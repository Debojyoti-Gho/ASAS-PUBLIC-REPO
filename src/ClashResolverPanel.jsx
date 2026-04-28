import React, { useState, useMemo, useEffect } from 'react';
import {
  AlertTriangle, ChevronDown, Check, Zap, Lightbulb,
  Maximize2, Minimize2, X, TrendingDown
} from 'lucide-react';
import scheduleClashResolver from './scheduleClashResolver';

const ClashResolverPanel = ({
  detectedClashes = [],
  weeklyRoutine = {},
  setWeeklyRoutine,
  routineConfig = {},
  generatedPeriods = [],
  teachers = [],
  onClose,
  position = { x: 0, y: 0 },
  onPositionChange,
  isDragging = false,
  onMouseDown,
  onTouchStart
}) => {
  const [expandedClash, setExpandedClash] = useState(null);
  const [selectedResolutions, setSelectedResolutions] = useState({});
  const [isExpanded, setIsExpanded] = useState(true);
  const [appliedCount, setAppliedCount] = useState(0);

  // Helper function to enhance clash data with span information
  const enhanceClashWithSpanInfo = (clash) => {
    if (!clash.conflictingClasses) return clash;
    
    const enhancedClasses = clash.conflictingClasses.map(cls => {
      const cellData = weeklyRoutine[cls.day]?.[cls.period];
      if (cellData) {
        return {
          ...cls,
          span: cellData.span || 1,
          spanStart: cellData.spanStart || true
        };
      }
      return cls;
    });
    
    return {
      ...clash,
      conflictingClasses: enhancedClasses
    };
  };

  const resolutionOptions = useMemo(() => {
    const options = {};
    detectedClashes.forEach((clash, idx) => {
      const clashId = `${clash.type}-${idx}`;
      // Use enhanced clash data with span information
      const enhancedClash = enhanceClashWithSpanInfo(clash);
      let clashOptions = scheduleClashResolver.generateResolutionOptions(
        enhancedClash,
        weeklyRoutine,
        routineConfig,
        generatedPeriods,
        []
      );
      
      // Enhance options with span information for spanned classes
      clashOptions = clashOptions.map(option => {
        if (option.action && option.action.type === 'update-schedule') {
          const { fromDay, fromPeriod } = option.action;
          const sourceCell = weeklyRoutine[fromDay]?.[fromPeriod];
          
          if (sourceCell) {
            let actualFromPeriod = fromPeriod;
            let actualSpan = sourceCell.span || 1;
            
            // If this is a spanned period but not the start, find the actual start
            if (!sourceCell.spanStart && sourceCell.span > 1) {
              for (let i = fromPeriod - 1; i >= 1; i--) {
                const prevCell = weeklyRoutine[fromDay]?.[i];
                if (prevCell?.spanStart && prevCell?.span === sourceCell.span) {
                  actualFromPeriod = i;
                  actualSpan = sourceCell.span;
                  break;
                }
              }
            }
            
            // Update the action with correct span information
            return {
              ...option,
              action: {
                ...option.action,
                fromPeriod: actualFromPeriod,
                span: actualSpan
              },
              description: option.description.replace(/\d+ periods?/, `${actualSpan} period${actualSpan > 1 ? 's' : ''}`)
            };
          }
        }
        return option;
      });
      
      options[clashId] = clashOptions;
    });
    return options;
  }, [detectedClashes, weeklyRoutine, routineConfig, generatedPeriods]);

  const stats = useMemo(() => {
    return {
      total: detectedClashes.length,
      critical: detectedClashes.filter(c => c.severity === 'critical').length,
      warning: detectedClashes.filter(c => c.severity === 'warning').length,
      teacher: detectedClashes.filter(c => c.type === 'teacher').length,
      room: detectedClashes.filter(c => c.type === 'room').length,
      resolvable: detectedClashes.filter((c, idx) => {
        const clashId = `${c.type}-${idx}`;
        return (resolutionOptions[clashId] || []).length > 0;
      }).length
    };
  }, [detectedClashes, resolutionOptions]);

  useEffect(() => {
    if (detectedClashes.length === 0 && isExpanded) {
      onClose();
    }
  }, [detectedClashes, isExpanded, onClose]);

  const applyResolution = (clashIdx, resolutionOption) => {
    try {
      const action = resolutionOption.action;
      const newSchedule = JSON.parse(JSON.stringify(weeklyRoutine));

      if (action.type === 'update-schedule') {
        // Find the actual start of the span if this period is part of a spanned class
        let actualFromPeriod = action.fromPeriod;
        let actualSpan = action.span || 1;
        
        // Check if this period is part of a span (not the starting period)
        const fromCellCheck = newSchedule[action.fromDay]?.[action.fromPeriod];
        if (fromCellCheck && !fromCellCheck.spanStart && fromCellCheck.span > 1) {
          // This is a spanned period but not the start - find the actual start
          for (let i = action.fromPeriod - 1; i >= 1; i--) {
            const prevCell = newSchedule[action.fromDay]?.[i];
            if (prevCell?.spanStart && prevCell?.span === fromCellCheck.span) {
              actualFromPeriod = i;
              actualSpan = fromCellCheck.span;
              break;
            }
          }
        } else if (fromCellCheck && fromCellCheck.spanStart) {
          // This is the start of a span
          actualSpan = fromCellCheck.span;
        }
        
        // Get the source cell data
        const fromCell = newSchedule[action.fromDay]?.[actualFromPeriod];
        if (fromCell) {
          if (!newSchedule[action.toDay]) newSchedule[action.toDay] = {};
          
          // Move the entire span to the new location
          for (let i = 0; i < actualSpan; i++) {
            const targetPeriod = action.toPeriod + i;
            newSchedule[action.toDay][targetPeriod] = {
              subject: fromCell.subject,
              teacher: fromCell.teacher,
              roomNumber: fromCell.roomNumber,
              labNumber: fromCell.labNumber,
              groupNumber: fromCell.groupNumber,
              span: actualSpan,
              spanStart: i === 0
            };
          }
          
          // Clear all spanned periods from source location
          for (let i = 0; i < actualSpan; i++) {
            const sourcePeriod = actualFromPeriod + i;
            if (newSchedule[action.fromDay][sourcePeriod]) {
              delete newSchedule[action.fromDay][sourcePeriod];
            }
          }
        }
      } else if (action.type === 'update-teacher') {
        // Handle teacher update for spanned classes
        let actualPeriod = action.period;
        let actualSpan = 1;
        
        // Check if this period is part of a span
        const cellCheck = newSchedule[action.day]?.[action.period];
        if (cellCheck && !cellCheck.spanStart && cellCheck.span > 1) {
          // Find the start of the span
          for (let i = action.period - 1; i >= 1; i--) {
            const prevCell = newSchedule[action.day]?.[i];
            if (prevCell?.spanStart && prevCell?.span === cellCheck.span) {
              actualPeriod = i;
              actualSpan = cellCheck.span;
              break;
            }
          }
        } else if (cellCheck && cellCheck.spanStart) {
          actualSpan = cellCheck.span;
        }
        
        // Update teacher for all periods in the span
        for (let i = 0; i < actualSpan; i++) {
          const periodToUpdate = actualPeriod + i;
          const cell = newSchedule[action.day]?.[periodToUpdate];
          if (cell) {
            cell.teacher = action.newTeacher;
          }
        }
      } else if (action.type === 'update-room') {
        // Handle room update for spanned classes
        let actualPeriod = action.period;
        let actualSpan = 1;
        
        // Check if this period is part of a span
        const cellCheck = newSchedule[action.day]?.[action.period];
        if (cellCheck && !cellCheck.spanStart && cellCheck.span > 1) {
          // Find the start of the span
          for (let i = action.period - 1; i >= 1; i--) {
            const prevCell = newSchedule[action.day]?.[i];
            if (prevCell?.spanStart && prevCell?.span === cellCheck.span) {
              actualPeriod = i;
              actualSpan = cellCheck.span;
              break;
            }
          }
        } else if (cellCheck && cellCheck.spanStart) {
          actualSpan = cellCheck.span;
        }
        
        // Update room for all periods in the span
        for (let i = 0; i < actualSpan; i++) {
          const periodToUpdate = actualPeriod + i;
          const cell = newSchedule[action.day]?.[periodToUpdate];
          if (cell) {
            if (action.newRoom.startsWith('Lab')) {
              cell.labNumber = action.newRoom.replace('Lab ', '');
              delete cell.roomNumber;
            } else {
              cell.roomNumber = action.newRoom;
              delete cell.labNumber;
            }
          }
        }
      }

      setWeeklyRoutine(newSchedule);
      setSelectedResolutions(prev => ({
        ...prev,
        [clashIdx]: true
      }));
      setAppliedCount(prev => prev + 1);
    } catch (error) {
      console.error('Error applying resolution:', error);
    }
  };

  const difficultyColor = {
    easy: 'bg-green-500/20 border-green-500/50 text-green-300',
    medium: 'bg-yellow-500/20 border-yellow-500/50 text-yellow-300',
    hard: 'bg-red-500/20 border-red-500/50 text-red-300'
  };

  const impactColor = {
    low: 'text-green-400',
    medium: 'text-yellow-400',
    high: 'text-red-400'
  };

  if (!isExpanded) {
    return (
      <div
        onClick={() => setIsExpanded(true)}
        className={`fixed z-50 bg-gradient-to-r from-red-900/90 to-orange-900/90 backdrop-blur-xl rounded-xl border border-red-500/50 p-4 cursor-pointer hover:border-red-500 transition-all shadow-2xl max-w-sm ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          zIndex: isDragging ? 9999 : 50
        }}
      >
        <div 
          className="cursor-grab active:cursor-grabbing"
          onMouseDown={onMouseDown}
          onTouchStart={onTouchStart}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative">
                <AlertTriangle className="w-6 h-6 text-red-400 animate-bounce" />
                <span className="absolute -top-2 -right-2 bg-red-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                  {detectedClashes.length}
                </span>
              </div>
              <div>
                <h3 className="font-bold text-white">Clash Resolver</h3>
                <p className="text-xs text-red-300">
                  {appliedCount} resolved • {stats.resolvable} solutions
                </p>
                <div className="text-xs text-white/50">(Drag me)</div>
              </div>
            </div>
            <Maximize2 className="w-4 h-4 text-white/60" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className={`fixed z-50 bg-gradient-to-br from-slate-900/95 via-slate-800/95 to-slate-900/95 backdrop-blur-xl rounded-2xl border border-red-500/30 shadow-2xl max-w-2xl max-h-[calc(100vh-220px)] overflow-hidden flex flex-col ${isDragging ? 'cursor-grabbing' : 'cursor-grab'} select-none`}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        zIndex: isDragging ? 9999 : 50
      }}
    >
      {/* Header */}
      <div 
        className="bg-gradient-to-r from-red-900/50 to-orange-900/50 border-b border-red-500/30 p-4 cursor-grab active:cursor-grabbing"
        onMouseDown={onMouseDown}
        onTouchStart={onTouchStart}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="relative">
              <AlertTriangle className="w-6 h-6 text-red-400 animate-pulse" />
              <span className="absolute -top-2 -right-2 bg-red-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {detectedClashes.length}
              </span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Clash Resolver</h2>
              <p className="text-xs text-red-300">Auto-analysis with resolution suggestions</p>
              <div className="text-xs text-white/50">(Drag me)</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsExpanded(false)}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <Minimize2 className="w-4 h-4 text-white/60" />
            </button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <X className="w-4 h-4 text-white/60" />
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-2 text-xs">
          <div className="bg-black/30 rounded p-2 border border-red-500/20">
            <p className="text-red-300 font-bold">{stats.total}</p>
            <p className="text-white/60">Total</p>
          </div>
          <div className="bg-black/30 rounded p-2 border border-yellow-500/20">
            <p className="text-yellow-300 font-bold">{stats.critical}</p>
            <p className="text-white/60">Critical</p>
          </div>
          <div className="bg-black/30 rounded p-2 border border-blue-500/20">
            <p className="text-blue-300 font-bold">{appliedCount}</p>
            <p className="text-white/60">Resolved</p>
          </div>
          <div className="bg-black/30 rounded p-2 border border-green-500/20">
            <p className="text-green-300 font-bold">{stats.resolvable}</p>
            <p className="text-white/60">Solutions</p>
          </div>
        </div>
      </div>

      {/* Clashes List */}
      <div className="flex-1 overflow-y-auto space-y-2 p-4">
        {detectedClashes.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-center">
            <Check className="w-12 h-12 text-green-400 mb-2" />
            <p className="text-white font-semibold">No Clashes Detected!</p>
            <p className="text-white/60 text-sm">Your schedule is conflict-free</p>
          </div>
        ) : (
          detectedClashes.map((clash, idx) => {
            const clashId = `${clash.type}-${idx}`;
            const options = resolutionOptions[clashId] || [];
            const isExpand = expandedClash === idx;
            const isResolved = selectedResolutions[idx];
            // Use enhanced clash data for display
            const enhancedClash = enhanceClashWithSpanInfo(clash);

            return (
              <div
                key={idx}
                className={`border rounded-lg overflow-hidden transition-all ${
                  isResolved
                    ? 'bg-green-900/20 border-green-500/30'
                    : enhancedClash.severity === 'critical'
                    ? 'bg-red-900/20 border-red-500/50'
                    : 'bg-yellow-900/20 border-yellow-500/30'
                }`}
              >
                {/* Clash Header */}
                <button
                  onClick={() => setExpandedClash(isExpand ? null : idx)}
                  className="w-full p-3 flex items-start gap-3 hover:bg-white/5 transition-colors text-left"
                >
                  <div className="mt-1">
                    {isResolved ? (
                      <Check className="w-5 h-5 text-green-400" />
                    ) : (
                      <AlertTriangle className={`w-5 h-5 ${
                        enhancedClash.severity === 'critical' ? 'text-red-400' : 'text-yellow-400'
                      }`} />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-semibold text-white flex-1">
                        {enhancedClash.type === 'teacher' && '🎓 Teacher Conflict'}
                        {enhancedClash.type === 'room' && '🏫 Room Conflict'}
                        {enhancedClash.type === 'cross-schedule' && '⚠️ Cross-Schedule Conflict'}
                      </h4>
                      <span className={`text-xs px-2 py-1 rounded ${
                        enhancedClash.severity === 'critical'
                          ? 'bg-red-500/20 text-red-300'
                          : 'bg-yellow-500/20 text-yellow-300'
                      }`}>
                        {enhancedClash.severity === 'critical' ? '🚨 Critical' : '⚠️ Warning'}
                      </span>
                    </div>
                    <p className="text-sm text-white/80">{enhancedClash.message}</p>
                  </div>

                  <ChevronDown
                    className={`w-5 h-5 text-white/40 transition-transform flex-shrink-0 ${
                      isExpand ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Clash Details */}
                {isExpand && (
                  <div className="border-t border-white/10 p-3 space-y-3 bg-black/20">
                    {/* Conflict Details */}
                    {enhancedClash.conflictingClasses && enhancedClash.conflictingClasses.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-white/70 uppercase tracking-wide">
                          Conflicting Classes
                        </p>
                        <div className="space-y-2">
                          {enhancedClash.conflictingClasses.map((cls, cidx) => (
                            <div key={cidx} className="bg-white/5 rounded p-2 border border-white/10">
                              <div className="text-sm font-medium text-white mb-1 flex items-center gap-2">
                                {cls.subject || 'Class'}
                                {cls.span && cls.span > 1 && (
                                  <span className="text-xs bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full border border-blue-500/30">
                                    Spans {cls.span} periods
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-xs text-white/70">
                                <div className="col-span-2">
                                  📅 {cls.day?.charAt(0)?.toUpperCase() + cls.day?.slice(1)} 
                                  {cls.span && cls.span > 1 
                                    ? ` Periods ${cls.period}-${cls.period + cls.span - 1}`
                                    : ` Period ${cls.period}`
                                  }
                                </div>
                                <div>🕐 {cls.time}</div>
                                {cls.teacher && <div>👨‍🏫 {cls.teacher}</div>}
                                {cls.room && <div>🏫 {cls.room}</div>}
                              </div>
                              {cls.span && cls.span > 1 && (
                                <div className="mt-2 text-xs text-blue-300 bg-blue-500/10 rounded p-1 border border-blue-500/20">
                                  ⚠️ This class occupies multiple consecutive periods and must be moved as a unit
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Suggestion */}
                    <div className="bg-blue-900/20 border border-blue-500/30 rounded p-2 flex gap-2">
                      <Lightbulb className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-blue-300">{enhancedClash.suggestion}</p>
                    </div>

                    {/* Resolution Options */}
                    {options.length > 0 && !isResolved && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-white/70 uppercase tracking-wide">
                          Resolution Options
                        </p>
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                          {options.map((option, oidx) => (
                            <button
                              key={oidx}
                              onClick={() => applyResolution(idx, option)}
                              className={`w-full text-left p-2 rounded border transition-all hover:border-opacity-100 ${difficultyColor[option.difficulty]}`}
                            >
                              <div className="flex items-start justify-between mb-1">
                                <span className="font-medium text-sm">{option.label}</span>
                                <span className="text-xs px-1.5 py-0.5 bg-white/10 rounded">
                                  {option.difficulty}
                                </span>
                              </div>
                              <p className="text-xs opacity-75 mb-1">{option.description}</p>
                              <div className="flex items-center justify-between">
                                {option.time && (
                                  <span className="text-xs opacity-60">⏰ {option.time}</span>
                                )}
                                <button
                                  className="text-xs flex items-center gap-1 px-2 py-0.5 bg-white/10 hover:bg-white/20 rounded transition-colors"
                                >
                                  <Zap className="w-3 h-3" />
                                  Apply
                                </button>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {isResolved && (
                      <div className="bg-green-900/20 border border-green-500/30 rounded p-2 flex items-center gap-2">
                        <Check className="w-4 h-4 text-green-400" />
                        <p className="text-sm text-green-300">✓ Clash resolved</p>
                      </div>
                    )}

                    {options.length === 0 && !isResolved && (
                      <div className="bg-white/5 border border-white/10 rounded p-2 text-center">
                        <p className="text-xs text-white/60">
                          No automatic solutions available. Manual intervention required.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      {detectedClashes.length > 0 && (
        <div className="border-t border-white/10 bg-black/30 p-3 flex items-center justify-between text-sm">
          <div className="text-white/70">
            {appliedCount > 0 && (
              <>
                <span className="text-green-400 font-semibold">{appliedCount} resolved</span>
                <span className="text-white/50"> • </span>
              </>
            )}
            <span>{stats.resolvable} solution{stats.resolvable !== 1 ? 's' : ''} available</span>
          </div>
          {appliedCount > 0 && (
            <div className="flex items-center gap-1 text-green-400">
              <TrendingDown className="w-4 h-4" />
              <span>Improving...</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ClashResolverPanel;
