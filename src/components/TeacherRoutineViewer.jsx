import React, { useState, useEffect, useCallback } from 'react';
import { Smartphone, Rotate3D, BookOpen, ArrowLeft, Users, MapPin } from 'lucide-react';
import { ref, get } from 'firebase/database';
import { db } from '../firebaseConfig';
import { createPortal } from 'react-dom';

const ANIMATIONS_CSS = `
  @keyframes slideInFromBottom {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes fadeInScale {
    from {
      opacity: 0;
      transform: scale(0.95);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  @keyframes tiltPrompt {
    0%, 100% {
      transform: rotateZ(-5deg);
    }
    50% {
      transform: rotateZ(5deg);
    }
  }

  @keyframes glow {
    0%, 100% {
      box-shadow: 0 0 20px rgba(79, 70, 229, 0.3);
    }
    50% {
      box-shadow: 0 0 40px rgba(79, 70, 229, 0.6);
    }
  }

  .routine-viewer-slide {
    animation: slideInFromBottom 0.6s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .routine-viewer-fade {
    animation: fadeInScale 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .routine-tilt-animation {
    animation: tiltPrompt 2s ease-in-out infinite;
  }

  .routine-glow {
    animation: glow 2s ease-in-out infinite;
  }
`;

const TeacherRoutineViewer = ({ 
  isOpen, 
  onClose, 
  teacherData 
}) => {
  const [routines, setRoutines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isLandscape, setIsLandscape] = useState(window.innerHeight < window.innerWidth);
  const [showInitialPrompt, setShowInitialPrompt] = useState(true);
  const [hasUserResponded, setHasUserResponded] = useState(false);

  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const dayLabels = {
    monday: 'Monday',
    tuesday: 'Tuesday',
    wednesday: 'Wednesday',
    thursday: 'Thursday',
    friday: 'Friday',
    saturday: 'Saturday',
    sunday: 'Sunday'
  };

  useEffect(() => {
    if (!isOpen) return;

    const styleElement = document.createElement('style');
    styleElement.textContent = ANIMATIONS_CSS;
    styleElement.setAttribute('data-routine-viewer', 'true');
    document.head.appendChild(styleElement);

    return () => {
      const existing = document.querySelector('style[data-routine-viewer="true"]');
      if (existing) existing.remove();
    };
  }, [isOpen]);

  useEffect(() => {
    const handleOrientationChange = () => {
      setIsLandscape(window.innerHeight < window.innerWidth);
    };

    window.addEventListener('orientationchange', handleOrientationChange);
    window.addEventListener('resize', handleOrientationChange);
    
    return () => {
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.removeEventListener('resize', handleOrientationChange);
    };
  }, []);

  const fetchTeacherRoutines = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const routinesRef = ref(db, 'weeklyRoutines');
      const snapshot = await get(routinesRef);
      
      if (snapshot.exists()) {
        const allRoutines = Object.entries(snapshot.val()).map(([id, data]) => ({
          id,
          ...data
        }));

        const teacherShortCode = teacherData?.profile?.shortCode;
        if (!teacherShortCode) {
          setError('Teacher short code not found.');
          return;
        }

        const filteredRoutines = allRoutines.filter(routine => {
          const schedule = routine.schedule || {};
          
          for (const daySchedule of Object.values(schedule)) {
            if (!daySchedule) continue;
            
            for (const cellData of Object.values(daySchedule)) {
              if (!cellData) continue;
              
              const isTeacherMatch = (shortcode) => 
                String(shortcode || "").trim().toLowerCase() === String(teacherShortCode || "").trim().toLowerCase();

              if (cellData.isElective) {
                // Check new electiveSubjects array
                if (cellData.electiveSubjects && Array.isArray(cellData.electiveSubjects)) {
                  if (cellData.electiveSubjects.some(e => isTeacherMatch(e.teacher))) {
                    return true;
                  }
                }
                // Check legacy groupTeachers
                if (cellData.groupTeachers) {
                  if (Object.values(cellData.groupTeachers).some(t => isTeacherMatch(t))) {
                    return true;
                  }
                }
              }
              
              if (cellData.isLab && cellData.groupTeachers) {
                for (const groupTeacher of Object.values(cellData.groupTeachers)) {
                  if (isTeacherMatch(groupTeacher)) {
                    return true;
                  }
                }
              } else if (isTeacherMatch(cellData.teacher)) {
                return true;
              }
            }
          }
          
          return false;
        });

        if (filteredRoutines.length > 0) {
          setRoutines(filteredRoutines);
        } else {
          setError('No routines found for your teaching assignments.');
        }
      } else {
        setError('No routines available.');
      }
    } catch (err) {
      console.error('Error fetching routines:', err);
      setError('Failed to load routines. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [teacherData?.profile?.shortCode]);

  useEffect(() => {
    if (isOpen) {
      setShowInitialPrompt(true);
      setHasUserResponded(false);
      fetchTeacherRoutines();
      
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } else {
      if (screen.orientation && screen.orientation.unlock) {
        screen.orientation.unlock();
      }
    }
  }, [isOpen, fetchTeacherRoutines]);

  useEffect(() => {
    if (isLandscape && !hasUserResponded) {
      setShowInitialPrompt(false);
    }
  }, [isLandscape, hasUserResponded]);

  if (!isOpen) return null;

  const handleInitialPromptDismiss = () => {
    setShowInitialPrompt(false);
    setHasUserResponded(true);
  };

  const handleClose = () => {
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('portrait-primary').then(() => {
        setTimeout(() => {
          onClose();
        }, 100);
      }).catch(() => {
        onClose();
      });
    } else {
      onClose();
    }
  };

  return createPortal(
    <div className={`fixed inset-0 z-50 overflow-hidden ${
      isLandscape ? 'bg-gray-900' : 'bg-black'
    } transition-all duration-500`}
    style={{
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      margin: 0,
      padding: 0
    }}>

      {showInitialPrompt && (
        <div className={`absolute inset-0 bg-gradient-to-b from-black/80 to-black/60 backdrop-blur-sm flex flex-col items-center justify-center z-30 transition-opacity duration-700 routine-viewer-fade ${
          isLandscape ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}>
          <div className="animate-bounce mb-8 routine-tilt-animation">
            <Smartphone size={80} className="text-white/90" strokeWidth={1.5} />
          </div>
          
          <h2 className="text-3xl font-bold text-white mb-4 text-center px-6">
            Tilt Your Device
          </h2>
          
          <p className="text-lg text-gray-200 mb-8 text-center px-6 max-w-sm">
            Rotate your phone to landscape for the best viewing experience
          </p>

          <div className="animate-pulse mb-12 routine-glow">
            <Rotate3D size={60} className="text-blue-400" strokeWidth={1.5} />
          </div>

          <div className="flex gap-4">
            <button
              onClick={handleInitialPromptDismiss}
              className="px-6 py-3 bg-white/20 text-white font-semibold rounded-lg hover:bg-white/30 transition-all backdrop-blur-sm hover:scale-105"
            >
              Skip
            </button>
            <button
              onClick={handleInitialPromptDismiss}
              className="px-6 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-all hover:scale-105 routine-glow"
            >
              Waiting...
            </button>
          </div>
        </div>
      )}

      <div className={`w-full h-full transition-all duration-500 ${
        isLandscape ? 'flex flex-col' : 'flex items-center justify-center'
      }`}>
        {isLandscape && (
          <div className="w-full h-full flex flex-col bg-gray-900 routine-viewer-slide">
            <div className="bg-gradient-to-r from-emerald-700 to-teal-700 text-white px-4 py-2 flex items-center gap-3 routine-glow flex-shrink-0">
              <BookOpen size={20} />
              <div className="flex-1">
                <h2 className="text-sm font-bold leading-tight">Weekly Teaching Schedule</h2>
                <div className="text-xs text-emerald-200 flex flex-wrap gap-2">
                  {routines.length > 0 && (
                    <>
                      <span>{routines.length} Routine{routines.length !== 1 ? 's' : ''}</span>
                      {teacherData?.profile?.name && (
                        <>
                          <span>•</span>
                          <span>{teacherData.profile.name}</span>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
              <button
                onClick={handleClose}
                className="p-2 hover:bg-white/20 rounded-lg transition-all hover:scale-110 active:scale-95"
                title="Back to dashboard"
              >
                <ArrowLeft size={20} />
              </button>
            </div>

            {loading ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center">
                  <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                  <p className="text-gray-300">Loading routines...</p>
                </div>
              </div>
            ) : error ? (
              <div className="flex-1 flex items-center justify-center">
                <p className="text-gray-300 text-sm text-center px-4">{error}</p>
              </div>
            ) : routines.length > 0 ? (
              <TeacherRoutineGrid routines={routines} daysOfWeek={daysOfWeek} dayLabels={dayLabels} teacherShortCode={teacherData?.profile?.shortCode} />
            ) : null}
          </div>
        )}

        {!isLandscape && !showInitialPrompt && (
          <div className="text-center text-white routine-viewer-fade">
            <Rotate3D size={64} className="mx-auto mb-6 text-blue-400 animate-pulse routine-tilt-animation" />
            <h2 className="text-3xl font-bold mb-4">Tilt Your Device</h2>
            <p className="text-gray-300 mb-12 max-w-sm px-6 text-lg">
              Rotate to landscape mode to view your complete teaching schedule
            </p>
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6 max-w-sm mx-auto border border-white/20">
              <p className="text-sm text-gray-200 mb-3">Your schedule is ready!</p>
              <p className="text-xs text-gray-400">📱 Turn your phone sideways →</p>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

const TeacherRoutineGrid = ({ routines, daysOfWeek, dayLabels, teacherShortCode }) => {
  const [selectedRoutineIndex, setSelectedRoutineIndex] = useState(0);
  const [detailModal, setDetailModal] = useState({ isOpen: false, data: null });
  
  const routine = routines[selectedRoutineIndex];
  const periods = routine.periods || [];
  const schedule = routine.schedule || {};

  const handleCellClick = (periodData, periodInfo, day) => {
    const isTeacherMatch = (shortcode) => 
      String(shortcode || "").trim().toLowerCase() === String(teacherShortCode || "").trim().toLowerCase();

    const matches = [];
    
    if (periodData.isElective) {
      if (periodData.electiveSubjects && Array.isArray(periodData.electiveSubjects)) {
        periodData.electiveSubjects.forEach(e => {
          if (isTeacherMatch(e.teacher)) {
            matches.push({ type: 'Elective', subject: e.subject, teacher: e.teacher, room: e.room });
          }
        });
      }
      if (periodData.groupTeachers) {
        Object.entries(periodData.groupTeachers).forEach(([groupKey, groupTeacher]) => {
          if (isTeacherMatch(groupTeacher)) {
            matches.push({ 
              type: 'Elective', 
              subject: periodData.groupSubjects?.[groupKey] || periodData.subject, 
              teacher: groupTeacher, 
              room: periodData.groupRooms?.[groupKey] || periodData.roomNumber,
              group: groupKey.replace('C', 'G')
            });
          }
        });
      }
      if (matches.length === 0 && isTeacherMatch(periodData.teacher)) {
        matches.push({ type: 'Elective', subject: periodData.subject, teacher: periodData.teacher, room: periodData.roomNumber });
      }
    } else if (periodData.isLab && periodData.groupTeachers) {
      Object.entries(periodData.groupTeachers).forEach(([groupKey, groupTeacher]) => {
        if (isTeacherMatch(groupTeacher)) {
          matches.push({ 
            type: 'Lab', 
            subject: periodData.groupSubjects?.[groupKey] || periodData.subject, 
            teacher: groupTeacher, 
            room: periodData.groupRooms?.[groupKey] || periodData.labNumber,
            group: groupKey.replace('C', 'G')
          });
        }
      });
    } else if (isTeacherMatch(periodData.teacher)) {
      matches.push({ type: 'Regular', subject: periodData.subject, teacher: periodData.teacher, room: periodData.roomNumber });
    }

    if (matches.length > 0) {
      setDetailModal({
        isOpen: true,
        data: {
          matches,
          periodInfo,
          day: dayLabels[day],
          config: routine.config
        }
      });
    }
  };

  return (
    <div className="flex-1 overflow-auto flex flex-col relative">
      {routines.length > 1 && (
        <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 border-b border-gray-700 flex-shrink-0">
          <span className="text-sm text-gray-300">Routine:</span>
          <select 
            value={selectedRoutineIndex} 
            onChange={(e) => setSelectedRoutineIndex(Number(e.target.value))}
            className="text-xs px-2 py-1 bg-gray-700 text-white rounded border border-gray-600 hover:border-emerald-500 transition-colors"
          >
            {routines.map((r, idx) => {
              const cfg = r.config || {};
              const label = `${cfg.year || '?'} Year, Sem ${cfg.semester || '?'} - ${cfg.section || '?'} (${cfg.department || '?'})`;
              return <option key={idx} value={idx}>{label}</option>;
            })}
          </select>
        </div>
      )}

      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse bg-gray-900 text-xs">
          <thead>
            <tr className="sticky top-0 z-20">
              <th className="border border-gray-700 bg-gray-800 px-2 py-1 text-left font-semibold text-gray-100 w-24 min-w-24">Time</th>
              {daysOfWeek.map(day => (
                <th key={day} className="border border-gray-700 bg-gray-800 px-1 py-1 text-center font-semibold text-gray-100 min-w-[120px]">
                  {dayLabels[day].substring(0, 3)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {periods.map((period, periodIndex) => {
              const periodNum = (periodIndex + 1).toString();
              const timeDisplay = period.startTime && period.endTime 
                ? `${period.startTime}-${period.endTime}`
                : period.time || `P${periodNum}`;

              return (
                <tr key={periodIndex} className="hover:bg-gray-800/40 transition-colors">
                  <td className="border border-gray-700 bg-gray-750 px-2 py-1 text-xs font-semibold text-gray-300 sticky left-0 z-10 w-24 min-w-24">
                    {timeDisplay}
                  </td>
                  {daysOfWeek.map(day => {
                    const daySchedule = schedule[day] || {};
                    const periodData = daySchedule[periodNum] || {};
                    
                    let hasTeacherClass = false;
                    let displaySubject = '';
                    let displayGroup = '';
                    let displayRoom = '';

                    const isTeacherMatch = (shortcode) => 
                      String(shortcode || "").trim().toLowerCase() === String(teacherShortCode || "").trim().toLowerCase();

                    const isElective = periodData.isElective || false;
                    if (isElective) {
                      // Check for elective subjects (new format)
                      if (periodData.electiveSubjects && periodData.electiveSubjects.length > 0) {
                        const electiveForTeacher = periodData.electiveSubjects.find(e => isTeacherMatch(e.teacher));
                        if (electiveForTeacher) {
                          hasTeacherClass = true;
                          displaySubject = electiveForTeacher.subject || '';
                          displayRoom = electiveForTeacher.room || '';
                        }
                      }
                      // Fallback to group teachers for electives (backward compatibility)
                      if (!hasTeacherClass && periodData.groupTeachers) {
                        const groupsForTeacher = Object.keys(periodData.groupTeachers).filter(key => isTeacherMatch(periodData.groupTeachers[key]));
                        if (groupsForTeacher.length > 0) {
                          hasTeacherClass = true;
                          const firstGroup = groupsForTeacher[0];
                          displaySubject = periodData.groupSubjects?.[firstGroup] || periodData.subject || '';
                          displayRoom = periodData.groupRooms?.[firstGroup] || periodData.roomNumber || '';
                        }
                      }
                      // Final fallback to single teacher format
                      if (!hasTeacherClass && isTeacherMatch(periodData.teacher)) {
                        hasTeacherClass = true;
                        displaySubject = periodData.subject || '';
                        displayRoom = periodData.roomNumber || '';
                      }
                    } else if (periodData.isLab && periodData.groupTeachers) {
                      const groupKeys = Object.keys(periodData.groupTeachers);
                      const groupsForTeacher = groupKeys.filter(key => isTeacherMatch(periodData.groupTeachers[key]));
                      
                      if (groupsForTeacher.length > 0) {
                        hasTeacherClass = true;
                        const firstGroup = groupsForTeacher[0];
                        displaySubject = periodData.groupSubjects?.[firstGroup] || periodData.subject || '';
                        displayGroup = firstGroup.replace('C', 'G');
                        displayRoom = periodData.groupRooms?.[firstGroup] || periodData.labNumber || '';
                        
                        if (groupsForTeacher.length > 1) {
                          displayGroup += ` +${groupsForTeacher.length - 1}`;
                        }
                      }
                    } else if (isTeacherMatch(periodData.teacher)) {
                      hasTeacherClass = true;
                      displaySubject = periodData.subject || '';
                      displayRoom = periodData.roomNumber || '';
                    }

                    return (
                      <td
                        key={`${day}-${periodIndex}`}
                        className={`border border-gray-700 p-0.5 min-w-[120px] h-20 align-middle ${hasTeacherClass ? 'cursor-pointer active:scale-[0.98] transition-transform' : ''}`}
                        onClick={() => hasTeacherClass && handleCellClick(periodData, period, day)}
                      >
                        {hasTeacherClass ? (
                          <div className={`border rounded p-1 h-full flex flex-col justify-center text-center text-white ${
                            periodData.isLab 
                              ? 'bg-purple-900/90 border-purple-500 hover:bg-purple-800' 
                              : isElective
                                ? 'bg-indigo-900/90 border-indigo-500 hover:bg-indigo-800'
                                : 'bg-gradient-to-br from-emerald-900/80 to-teal-900/80 border-emerald-600 hover:from-emerald-800 hover:to-teal-800'
                          }`}>
                            {periodData.isLab && <p className="text-xs font-bold mb-1">🔬 LAB</p>}
                            {isElective && <p className="text-[10px] font-bold mb-1 text-indigo-300">⭐ ELECTIVE</p>}
                            
                            {/* If it's lab or elective, we might have multiple. If just one, show it. */}
                            {(isElective || periodData.isLab) ? (
                              <div className="flex flex-col items-center">
                                <p className="text-xs font-bold leading-tight mb-0.5">
                                  {isElective ? 'Elective Session' : 'Lab Session'}
                                </p>
                                <span className="text-[9px] bg-white/20 px-1 rounded">Click for details</span>
                              </div>
                            ) : (
                              <>
                                {displaySubject && <p className="text-xs font-bold leading-tight mb-0.5">{displaySubject}</p>}
                                {displayGroup && (
                                  <p className="text-xs leading-tight text-blue-300 mb-0.5">{displayGroup}</p>
                                )}
                                {displayRoom && (
                                  <p className="text-xs leading-tight text-yellow-300">{displayRoom}</p>
                                )}
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="text-gray-600 h-full flex items-center justify-center text-sm">—</div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Routine Detail Modal */}
      {detailModal.isOpen && detailModal.data && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-gray-800 border border-gray-700 rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-gray-700 to-gray-800 px-4 py-3 border-b border-gray-600 flex items-center justify-between">
              <div>
                <h3 className="text-white font-bold">{detailModal.data.day} • {detailModal.data.periodInfo.startTime} - {detailModal.data.periodInfo.endTime}</h3>
                <p className="text-xs text-gray-400">
                  {detailModal.data.config.year} Year • Sem {detailModal.data.config.semester} • Sec {detailModal.data.config.section}
                </p>
              </div>
              <button 
                onClick={() => setDetailModal({ isOpen: false, data: null })}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
              {detailModal.data.matches.map((match, idx) => (
                <div key={idx} className={`p-3 rounded-lg border ${
                  match.type === 'Lab' 
                    ? 'bg-purple-900/30 border-purple-500/50' 
                    : match.type === 'Elective'
                      ? 'bg-indigo-900/30 border-indigo-500/50'
                      : 'bg-emerald-900/30 border-emerald-500/50'
                }`}>
                  <div className="flex justify-between items-start mb-2">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                      match.type === 'Lab' 
                        ? 'bg-purple-500 text-white' 
                        : match.type === 'Elective'
                          ? 'bg-indigo-500 text-white'
                          : 'bg-emerald-500 text-white'
                    }`}>
                      {match.type}
                    </span>
                    {match.group && (
                      <span className="text-[10px] font-bold text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/30">
                        Group {match.group}
                      </span>
                    )}
                  </div>
                  
                  <h4 className="text-white font-bold text-sm mb-1">{match.subject}</h4>
                  
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    <div className="flex items-center gap-2 text-xs text-gray-300">
                      <Users className="w-3 h-3 text-gray-500" />
                      <span>{match.teacher}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-300">
                      <MapPin className="w-3 h-3 text-gray-500" />
                      <span>Room {match.room || 'TBA'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="bg-gray-750 px-4 py-3 flex justify-end border-t border-gray-700">
              <button 
                onClick={() => setDetailModal({ isOpen: false, data: null })}
                className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherRoutineViewer;
