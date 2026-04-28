import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, Calendar, CheckCircle, AlertCircle, Copy, ArrowRight, Clock, UserCheck, RefreshCw } from 'lucide-react';
import { ref, get, set } from "firebase/database";
import { db, auth } from '../firebaseConfig';

const ForgottenAttendanceModal = ({ onClose, students, teacherData }) => {
  const [loading, setLoading] = useState(true);
  const [missedClasses, setMissedClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(null);
  const [sourceClasses, setSourceClasses] = useState([]);
  const [selectedSourceClass, setSelectedSourceClass] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [view, setView] = useState('list');
  const [daysLookback, setDaysLookback] = useState(7);
  const [copyProgress, setCopyProgress] = useState(0);
  const [totalToMark, setTotalToMark] = useState(0);
  const [suggestedSource, setSuggestedSource] = useState(null);
  const isMountedRef = useRef(true);
  const loadingRef = useRef(false);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const teacherShortCode = teacherData?.profile?.shortCode;

  useEffect(() => {
    if (!teacherShortCode || loadingRef.current) return;
    loadMissedClasses();
  }, [daysLookback, teacherShortCode]);

  const loadMissedClasses = useCallback(async () => {
    if (!teacherShortCode || loadingRef.current) return;
    
    loadingRef.current = true;
    if (isMountedRef.current) setLoading(true);
    
    try {
      const routinesRef = ref(db, 'weeklyRoutines');
      const routinesSnapshot = await get(routinesRef);
      
      if (!routinesSnapshot.exists() || !isMountedRef.current) {
        if (isMountedRef.current) setLoading(false);
        return;
      }

      const routinesData = routinesSnapshot.val();
      const foundMissedClasses = [];
      const dates = [];
      
      for (let i = 0; i < daysLookback; i++) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        dates.push(d);
      }

      const allClasses = [];

      for (const date of dates) {
        const dayName = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        const dateString = date.toISOString().split('T')[0];

        Object.entries(routinesData).forEach(([routineId, routine]) => {
          const schedule = routine.schedule || {};
          const periods = routine.periods || [];
          
          if (schedule[dayName]) {
             Object.entries(schedule[dayName]).forEach(([periodNum, cellData]) => {
                if (!cellData) return;
                
                const addClass = (classInfo) => {
                    allClasses.push({
                        ...classInfo,
                        date: date,
                        dateString: dateString,
                        dayName: dayName,
                        timestamp: date.getTime()
                    });
                };

                const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
                if (!periodInfo) return;

                 if (cellData.isLab && cellData.groupTeachers) {
                    Object.entries(cellData.groupTeachers).forEach(([groupKey, groupTeacher]) => {
                        if (groupTeacher === teacherShortCode) {
                            addClass({
                                id: `${routineId}-${periodNum}-${groupKey}-${dateString}`,
                                subject: cellData.groupSubjects?.[groupKey] || '',
                                roomNumber: cellData.groupRooms?.[groupKey] || 'TBA',
                                groupNumber: groupKey.replace('C', ''),
                                startTime: periodInfo.startTime,
                                endTime: periodInfo.endTime,
                                periodNumber: periodInfo.periodNumber,
                                routineId: routineId,
                                config: routine.config,
                                isLab: true,
                                groupKey: groupKey
                            });
                        }
                    });
                 } else if (cellData.teacher === teacherShortCode) {
                    addClass({
                        id: `${routineId}-${periodNum}-${dateString}`,
                        subject: cellData.subject,
                        roomNumber: cellData.roomNumber || 'TBA',
                        groupNumber: cellData.groupNumber,
                        startTime: periodInfo.startTime,
                        endTime: periodInfo.endTime,
                        periodNumber: periodInfo.periodNumber,
                        routineId: routineId,
                        config: routine.config,
                        isLab: false
                    });
                 }
             });
          }
        });
      }

      const potentialMissed = [];
      
      for (const cls of allClasses) {
        const classStudents = students.filter(s => {
             const sSem = String(s.yearSemester || s.semester || '').replace(/\D/g, '');
             const cSem = String(cls.config?.semester || '').replace(/\D/g, '');
             const sSec = (s.section || '').trim();
             const cSec = (cls.config?.section || '').trim();
             const sDept = (s.department || '').trim();
             const cDept = (cls.config?.department || teacherData.profile.department || '').trim();
             
             return sSem === cSem && sSec === cSec && sDept === cDept;
        });

        if (classStudents.length === 0) continue;

        let markedCount = 0;
        const checkLimit = Math.min(classStudents.length, 3);
        
        for (let i = 0; i < checkLimit; i++) {
             const s = classStudents[i];
             const attRef = ref(db, `attendance/${s.uid}`);
             const attSnapshot = await get(attRef);
             
             if (attSnapshot.exists()) {
                 const records = Object.values(attSnapshot.val());
                 const isMarked = records.some(r => {
                     const rDate = new Date(r.timestamp);
                     const sameDate = rDate.toISOString().split('T')[0] === cls.dateString;
                     return sameDate && r.periodNumber === cls.periodNumber && r.subject === cls.subject;
                 });
                 if (isMarked) markedCount++;
             }
        }

        if (markedCount === 0) {
            potentialMissed.push({
                ...cls,
                studentCount: classStudents.length
            });
        }
      }

      if (isMountedRef.current) {
        setMissedClasses(potentialMissed.sort((a, b) => b.timestamp - a.timestamp));
      }

    } catch (error) {
      console.error("Error loading missed classes:", error);
    } finally {
      loadingRef.current = false;
      if (isMountedRef.current) setLoading(false);
    }
  }, [daysLookback, teacherShortCode, teacherData?.profile?.department, students]);

  const handleMarkClick = useCallback(async (cls) => {
    setSelectedClass(cls);
    setProcessing(true);
    setCopyProgress(0);
    setTotalToMark(0);
    setSuggestedSource(null);
    
    try {
        const classStudents = students.filter(s => {
             const sSem = String(s.yearSemester || s.semester || '').replace(/\D/g, '');
             const cSem = String(cls.config?.semester || '').replace(/\D/g, '');
             const sSec = (s.section || '').trim();
             const cSec = (cls.config?.section || '').trim();
             const sDept = (s.department || '').trim();
             const cDept = (cls.config?.department || teacherData.profile.department || '').trim();
             return sSem === cSem && sSec === cSec && sDept === cDept;
        });

        if (classStudents.length === 0) {
            alert("No students found for this class.");
            setProcessing(false);
            return;
        }

        const checkLimit = Math.min(classStudents.length, 3);
        const sourcesMap = new Map();
        
        for (let i = 0; i < checkLimit; i++) {
            const student = classStudents[i];
            const attRef = ref(db, `attendance/${student.uid}`);
            const attSnapshot = await get(attRef);
            
            if (attSnapshot.exists()) {
                const records = Object.values(attSnapshot.val());
                const limitDate = new Date();
                limitDate.setDate(limitDate.getDate() - 30);

                records.forEach(r => {
                    const rDate = new Date(r.timestamp);
                    if (rDate < limitDate) return;
                    
                    if (rDate.toISOString().split('T')[0] === cls.dateString && r.periodNumber === cls.periodNumber) return;

                    const sourceId = `${r.subject}-${r.periodNumber}-${rDate.toISOString().split('T')[0]}`;
                    if (!sourcesMap.has(sourceId)) {
                        sourcesMap.set(sourceId, {
                            id: sourceId,
                            subject: r.subject,
                            dateString: rDate.toLocaleDateString(),
                            actualDateString: rDate.toISOString().split('T')[0],
                            periodNumber: r.periodNumber,
                            timestamp: rDate.getTime(),
                            display: `${r.subject} - ${rDate.toLocaleDateString()} (Period ${r.periodNumber})`
                        });
                    }
                });
            }
        }
        
        const uniqueSources = Array.from(sourcesMap.values()).sort((a,b) => b.timestamp - a.timestamp);
        
        const targetTime = new Date(cls.date).getTime();
        let closest = null;
        let minDiff = Infinity;

        uniqueSources.forEach(s => {
            const diff = Math.abs(s.timestamp - targetTime);
            if (diff < minDiff) {
                minDiff = diff;
                closest = s;
            }
        });

        if (isMountedRef.current) {
            setSourceClasses(uniqueSources);
            if (closest) {
                setSuggestedSource(closest);
                setSelectedSourceClass(closest);
            }
            setView('mark');
        }
    } catch (e) {
        console.error(e);
    } finally {
        if (isMountedRef.current) setProcessing(false);
    }
  }, [students, teacherData.profile.department]);

  const executeCopyAttendance = useCallback(async () => {
    if (!selectedSourceClass || !selectedClass) return;
    setProcessing(true);
    setCopyProgress(0);

    try {
        const studentsToMark = students.filter(s => {
             const sSem = String(s.yearSemester || s.semester || '').replace(/\D/g, '');
             const cSem = String(selectedClass.config?.semester || '').replace(/\D/g, '');
             const sSec = (s.section || '').trim();
             const cSec = (selectedClass.config?.section || '').trim();
             const sDept = (s.department || '').trim();
             const cDept = (selectedClass.config?.department || teacherData.profile.department || '').trim();
             return sSem === cSem && sSec === cSec && sDept === cDept;
        });

        setTotalToMark(studentsToMark.length);
        let updatedCount = 0;
        
        for (let i = 0; i < studentsToMark.length; i++) {
            const student = studentsToMark[i];
            const attRef = ref(db, `attendance/${student.uid}`);
            const snapshot = await get(attRef);

            let existingRecords = [];
            if (snapshot.exists()) {
                existingRecords = Object.values(snapshot.val());
                const isAlreadyMarked = existingRecords.some(r => {
                    const rDate = new Date(r.timestamp);
                    return rDate.toISOString().split('T')[0] === selectedClass.dateString && 
                           r.periodNumber === selectedClass.periodNumber && 
                           r.subject === selectedClass.subject;
                });
                
                if (isAlreadyMarked) {
                    if (isMountedRef.current) setCopyProgress(i + 1);
                    continue;
                }
            }

            let sourceRecord = existingRecords.find(r => {
                const rDate = new Date(r.timestamp);
                return r.subject === selectedSourceClass.subject && 
                       r.periodNumber === selectedSourceClass.periodNumber &&
                       rDate.toISOString().split('T')[0] === selectedSourceClass.actualDateString;
            });
            
            const statusInSource = sourceRecord ? sourceRecord.status : 'absent'; 

            const newRecord = {
                timestamp: new Date(selectedClass.date).toISOString(),
                status: statusInSource,
                classId: selectedClass.id,
                subject: selectedClass.subject,
                semester: selectedClass.config?.semester,
                section: selectedClass.config?.section,
                teacherUid: auth.currentUser.uid,
                teacherName: teacherData?.profile?.name || auth.currentUser.email,
                markedBy: 'manual-copy',
                reason: `Copied from ${selectedSourceClass.display}`,
                periodNumber: selectedClass.periodNumber,
                startTime: selectedClass.startTime,
                endTime: selectedClass.endTime,
                location: selectedClass.roomNumber,
                roomNumber: selectedClass.roomNumber,
                period: `${selectedClass.startTime} - ${selectedClass.endTime}`
            };
            
            existingRecords.push(newRecord);
            await set(attRef, existingRecords);
            updatedCount++;
            if (isMountedRef.current) setCopyProgress(i + 1);
        }

        if (isMountedRef.current) {
            alert(`Successfully marked attendance for ${updatedCount} students.`);
            setMissedClasses(missedClasses.filter(c => c.id !== selectedClass.id));
            setView('list');
        }
    } catch (e) {
        console.error("Error copying attendance", e);
        alert("Failed to copy attendance.");
    } finally {
        if (isMountedRef.current) {
            setProcessing(false);
            setCopyProgress(0);
            setTotalToMark(0);
        }
    }
  }, [selectedSourceClass, selectedClass, students, teacherData.profile, missedClasses]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gradient-to-r from-purple-600 to-indigo-600 text-white">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Clock className="w-6 h-6" />
            Forgotten Attendance Manager
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-white/20 rounded-full transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
          {view === 'list' ? (
            <>
              <div className="flex justify-between items-center mb-6">
                <p className="text-gray-600">
                  Classes from the last {daysLookback} days that have no attendance marked.
                </p>
                 <button 
                    onClick={() => {
                      loadingRef.current = false;
                      loadMissedClasses();
                    }}
                    disabled={loading}
                    className="p-2 bg-white rounded-full shadow hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Refresh"
                >
                    <RefreshCw className={`w-4 h-4 text-gray-600 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {loading ? (
                <div className="flex flex-col items-center justify-center py-12">
                   <div className="w-12 h-12 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-4"></div>
                   <p className="text-gray-500">Scanning past schedules...</p>
                </div>
              ) : missedClasses.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                  <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900">All Caught Up!</h3>
                  <p className="text-gray-500">No missing attendance records found for the last {daysLookback} days.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {missedClasses.map((cls) => (
                    <div key={cls.id} className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow flex justify-between items-center">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
                                Missing
                            </span>
                            <h3 className="font-semibold text-gray-900">{cls.subject}</h3>
                        </div>
                        <div className="text-sm text-gray-500 flex items-center gap-4">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {cls.dateString}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {cls.startTime} - {cls.endTime}
                          </span>
                           <span className="flex items-center gap-1">
                            <UserCheck className="w-3 h-3" /> {cls.studentCount} Students
                          </span>
                        </div>
                        <div className="text-xs text-gray-400 mt-1">
                            {cls.config?.department} • Sem {cls.config?.semester} • Sec {cls.config?.section}
                        </div>
                      </div>
                      <button
                        onClick={() => handleMarkClick(cls)}
                        className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-2 font-medium text-sm"
                      >
                        <Copy className="w-4 h-4" />
                        Mark
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
               <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
                 <button onClick={() => setView('list')} className="hover:text-indigo-600">Back to List</button>
                 <ArrowRight className="w-3 h-3" />
                 <span className="text-gray-900 font-medium">Mark Attendance</span>
               </div>

               <h3 className="text-lg font-bold text-gray-900 mb-2">
                Marking for: {selectedClass?.subject}
               </h3>
               <p className="text-gray-500 text-sm mb-6">
                 {selectedClass?.dateString} • {selectedClass?.startTime} - {selectedClass?.endTime}
               </p>

               <div className="mb-6">
                 <label className="block text-sm font-medium text-gray-700 mb-2">
                   Copy attendance from past class:
                 </label>
                 {suggestedSource && (
                    <div className="mb-4 p-4 bg-indigo-50 border border-indigo-200 rounded-xl">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" />
                                Recommended Source
                            </span>
                        </div>
                        <p className="text-sm text-indigo-900 font-medium">
                            {suggestedSource.display}
                        </p>
                        <p className="text-xs text-indigo-600 mt-1">
                            This is the closest class with attendance records found for these students.
                        </p>
                    </div>
                 )}
                 {sourceClasses.length > 0 ? (
                    <div className="space-y-2 max-h-60 overflow-y-auto border border-gray-200 rounded-lg p-2">
                        {sourceClasses.map(src => (
                            <label key={src.id} className={`flex items-center p-3 rounded-lg border cursor-pointer transition-colors ${selectedSourceClass?.id === src.id ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                                <input 
                                    type="radio" 
                                    name="sourceClass" 
                                    className="w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                    checked={selectedSourceClass?.id === src.id}
                                    onChange={() => setSelectedSourceClass(src)}
                                />
                                <div className="ml-3 flex-1">
                                    <div className="flex justify-between items-start">
                                        <span className="block text-sm font-medium text-gray-900">{src.subject}</span>
                                        {suggestedSource?.id === src.id && (
                                            <span className="bg-green-100 text-green-700 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
                                                Suggested
                                            </span>
                                        )}
                                    </div>
                                    <span className="block text-xs text-gray-500">{src.dateString} • Period {src.periodNumber}</span>
                                </div>
                            </label>
                        ))}
                    </div>
                 ) : (
                    <p className="text-sm text-yellow-600 bg-yellow-50 p-3 rounded-lg flex items-center gap-2">
                        <AlertCircle className="w-4 h-4" />
                        No past attendance records found for these students to copy from.
                    </p>
                 )}
               </div>

               <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                 {processing && totalToMark > 0 && (
                    <div className="flex-1 mr-4">
                        <div className="flex justify-between text-xs text-gray-500 mb-1">
                            <span>Processing students...</span>
                            <span>{copyProgress} / {totalToMark}</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                            <div 
                                className="bg-indigo-600 h-2 rounded-full transition-all duration-300" 
                                style={{ width: `${(copyProgress / totalToMark) * 100}%` }}
                            ></div>
                        </div>
                    </div>
                 )}
                 <button 
                    onClick={() => setView('list')}
                    className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                    disabled={processing}
                 >
                    Cancel
                 </button>
                 <button
                    onClick={executeCopyAttendance}
                    disabled={!selectedSourceClass || processing}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                 >
                    {processing ? (
                        <>
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                            {totalToMark > 0 ? `${Math.round((copyProgress / totalToMark) * 100)}%` : 'Processing...'}
                        </>
                    ) : (
                        <>
                            <CheckCircle className="w-4 h-4" />
                            Confirm & Mark
                        </>
                    )}
                 </button>
               </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForgottenAttendanceModal;
