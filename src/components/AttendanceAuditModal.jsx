import React, { useState, useEffect } from 'react';
import {
  X, CheckCircle, AlertCircle, Clock, Loader, TrendingUp,
  Users, Zap, BarChart3, RotateCcw, History
} from 'lucide-react';
import { ref, get, update, set, push } from 'firebase/database';
import { db } from '../firebaseConfig';

const AttendanceAuditModal = ({ isOpen, onClose, students, teacherData, todayClasses }) => {
  const [auditInProgress, setAuditInProgress] = useState(false);
  const [auditResults, setAuditResults] = useState(null);
  const [currentStudentIndex, setCurrentStudentIndex] = useState(0);
  const [studentsProcessed, setStudentsProcessed] = useState(0);
  const [auditStats, setAuditStats] = useState({
    totalStudents: 0,
    studentsAudited: 0,
    absencesMarked: 0,
    periodsChecked: 0,
    studentsWithUnmarkedPeriods: 0
  });
  const [statusMessage, setStatusMessage] = useState('');
  const [detailedResults, setDetailedResults] = useState([]);
  const [auditHistory, setAuditHistory] = useState([]);
  const [revertingAudit, setRevertingAudit] = useState(false);
  const [lastAuditData, setLastAuditData] = useState(null);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  // Load audit history on component mount
  useEffect(() => {
    if (isOpen && teacherData) {
      loadAuditHistory();
    }
  }, [isOpen, teacherData]);

  if (!isOpen) return null;

  const loadAuditHistory = async () => {
    try {
      const auditHistoryRef = ref(db, `auditHistory/${teacherData.uid}`);
      const snapshot = await get(auditHistoryRef);
      if (snapshot.exists()) {
        const data = snapshot.val();
        const historyArray = Object.entries(data)
          .map(([key, value]) => ({ id: key, ...value }))
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
          .slice(0, 5); // Show last 5 audits
        setAuditHistory(historyArray);
        if (historyArray.length > 0) {
          setLastAuditData(historyArray[0]);
        }
      }
    } catch (error) {
      console.error('Error loading audit history:', error);
    }
  };

  // Check if a period has actually ended
  const hasPeriodEnded = (period, dateString) => {
    const now = new Date();
    const selected = new Date(dateString);
    
    // Normalize dates for comparison
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    selected.setHours(0, 0, 0, 0);
    
    // If selected date is in the past, all periods have ended
    if (selected < today) return true;
    // If selected date is in the future, no periods have ended
    if (selected > today) return false;

    // If it's today, compare with current time
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTimeInMinutes = currentHour * 60 + currentMinute;

    const [endHour, endMin] = period.endTime.trim().split(':').map(Number);
    const periodEndTimeInMinutes = endHour * 60 + endMin;

    return currentTimeInMinutes >= periodEndTimeInMinutes;
  };

  // Format period time display
  const formatPeriodTime = (period) => {
    if (period.startTime && period.endTime) {
      return `${period.startTime} - ${period.endTime}`;
    }
    return 'Time not available';
  };

  const getStudentTodaySchedule = async (student, dateString) => {
    try {
      const targetDate = new Date(dateString);
      const todayDay = targetDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

      const routinesRef = ref(db, 'weeklyRoutines');
      const routinesSnap = await get(routinesRef);

      if (!routinesSnap.exists()) {
        console.log('No weekly routines found in database');
        return [];
      }

      const routinesData = routinesSnap.val();
      const studentSchedule = [];

      // Normalize student semester - extract just the number
      const rawSemester = (student.yearSemester || student.semester || '').toString().trim();
      let normalizedSemester = rawSemester;
      
      // Extract number from various formats like "Semester 3", "3rd Semester", "3", etc.
      const semesterMatch = rawSemester.match(/(\d+)/);
      if (semesterMatch) {
        normalizedSemester = semesterMatch[1];
      }
      
      const normalizedSection = (student.section || '').toString().trim().toUpperCase();
      
      // Normalize student year
      const rawYear = String(student.yearOfStudy || student.year || '').trim();
      let normalizedYear = rawYear;
      const yearMatch = rawYear.match(/(\d+)/);
      if (yearMatch) {
        normalizedYear = yearMatch[1];
      }

      // Normalize student course/department
      const normalizedCourse = (student.course || student.department || '').toString().trim().toUpperCase();

      console.log(`Student ${student.fullName}: year="${normalizedYear}", semester="${normalizedSemester}", section="${normalizedSection}", course="${normalizedCourse}", day="${todayDay}" (Date: ${dateString})`);

      Object.entries(routinesData).forEach(([routineId, routine]) => {
        const schedule = routine.schedule || {};
        const periods = routine.periods || [];
        const config = routine.config || {};
        
        // Normalize routine config semester
        const routineSemester = (config.semester || '').toString().trim();
        let normalizedRoutineSemester = routineSemester;
        const routineSemMatch = routineSemester.match(/(\d+)/);
        if (routineSemMatch) {
          normalizedRoutineSemester = routineSemMatch[1];
        }
        
        const normalizedRoutineSection = (config.section || '').toString().trim().toUpperCase();

        // Normalize routine config year
        const routineYear = (config.year || '').toString().trim();
        let normalizedRoutineYear = routineYear;
        const routineYearMatch = routineYear.match(/(\d+)/);
        if (routineYearMatch) {
          normalizedRoutineYear = routineYearMatch[1];
        }

        // Normalize routine config course/department
        const normalizedRoutineCourse = (config.course || config.department || config.stream || '').toString().trim().toUpperCase();

        // Check if this routine matches the student
        const semesterMatches = normalizedSemester === normalizedRoutineSemester;
        const sectionMatches = normalizedSection === normalizedRoutineSection;
        const yearMatches = !normalizedYear || !normalizedRoutineYear || normalizedYear === normalizedRoutineYear;
        // Course match is optional if one is missing, but if both present they must match
        const courseMatches = !normalizedCourse || !normalizedRoutineCourse || normalizedCourse === normalizedRoutineCourse || normalizedRoutineCourse.includes(normalizedCourse) || normalizedCourse.includes(normalizedRoutineCourse);

        if (schedule[todayDay] && semesterMatches && sectionMatches && yearMatches && courseMatches) {
          console.log(`Found matching routine for ${student.fullName}: ${routineId}`);
          
          Object.entries(schedule[todayDay]).forEach(([periodNum, cellData]) => {
            if (cellData && (cellData.subject || cellData.isLab || cellData.isElective)) {
              const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
              if (periodInfo) {
                // Handle lab or elective classes with groups
                if ((cellData.isLab || cellData.isElective) && cellData.groupSubjects && student.group) {
                  // Handle both "C2" and "2" formats for group number
                  const normalizedGroup = student.group.startsWith('C') ? student.group : `C${student.group}`;
                  const subject = cellData.groupSubjects[normalizedGroup];
                  const teacher = cellData.groupTeachers?.[normalizedGroup] || cellData.teacher;
                  const room = cellData.groupRooms?.[normalizedGroup] || cellData.roomNumber || 'TBA';
                  
                  if (subject) {
                    studentSchedule.push({
                      id: `${routineId}-${periodNum}-${normalizedGroup}`,
                      subject: subject,
                      startTime: periodInfo.startTime,
                      endTime: periodInfo.endTime,
                      periodNumber: periodInfo.periodNumber,
                      routineId: routineId,
                      config: routine.config,
                      roomNumber: room,
                      teacher: teacher,
                      labNumber: cellData.labNumber,
                      groupNumber: student.group,
                      isLab: !!cellData.isLab,
                      isElective: !!cellData.isElective,
                      isGroupSpecific: true
                    });
                  }
                } else if ((cellData.isLab || cellData.isElective) && cellData.subject) {
                  // Lab/Elective class without group-specific assignment
                  studentSchedule.push({
                    id: `${routineId}-${periodNum}`,
                    subject: cellData.subject,
                    startTime: periodInfo.startTime,
                    endTime: periodInfo.endTime,
                    periodNumber: periodInfo.periodNumber,
                    routineId: routineId,
                    config: routine.config,
                    roomNumber: cellData.roomNumber || 'TBA',
                    teacher: cellData.teacher,
                    labNumber: cellData.labNumber,
                    groupNumber: student.group || cellData.groupNumber,
                    isLab: !!cellData.isLab,
                    isElective: !!cellData.isElective,
                    isGroupSpecific: false
                  });
                } else if (cellData.subject) {
                  // Regular class
                  studentSchedule.push({
                    id: `${routineId}-${periodNum}`,
                    subject: cellData.subject,
                    startTime: periodInfo.startTime,
                    endTime: periodInfo.endTime,
                    periodNumber: periodInfo.periodNumber,
                    routineId: routineId,
                    config: routine.config,
                    roomNumber: cellData.roomNumber || 'TBA',
                    teacher: cellData.teacher,
                    labNumber: cellData.labNumber,
                    groupNumber: cellData.groupNumber,
                    isLab: false,
                    isElective: false
                  });
                }
              }
            }
          });
        }
      });

      console.log(`Found ${studentSchedule.length} classes for ${student.fullName} on ${todayDay}`);
      studentSchedule.sort((a, b) => a.startTime.localeCompare(b.startTime));
      return studentSchedule;
    } catch (error) {
      console.error(`Error getting schedule for student ${student.uid}:`, error);
      return [];
    }
  };

  const getLocalDateString = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const generateSessionId = (session, customDate = null) => {
    if (!session) return 'unknown';
    const dateStr = customDate ? getLocalDateString(new Date(customDate)) : getLocalDateString();
    
    if (session.id) {
      if (session.isSpecialEvent && session.periodNumber) {
        return `${session.id}_P${session.periodNumber}_${dateStr}`;
      }
      return `${session.id}_${dateStr}`;
    }

    // Normalize subject
    const subject = session.subject || '';
    
    // Normalize startTime to HH:mm format
    let startTime = session.startTime || '';
    if (startTime.includes('T')) {
      const date = new Date(startTime);
      startTime = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    } else if (!startTime && session.time) {
      startTime = session.time.split('-')[0].trim();
    }
    
    // Normalize room/location
    const room = session.roomNumber || session.location || 'TBA';
    
    return `${subject}_${startTime}_${room}_${dateStr}`;
  };

  const performAudit = async () => {
    setAuditInProgress(true);
    setDetailedResults([]);
    setStudentsProcessed(0);
    setCurrentStudentIndex(0);

    const results = {
      totalStudents: students.length,
      studentsAudited: 0,
      absencesMarked: 0,
      periodsChecked: 0,
      studentsWithUnmarkedPeriods: 0,
      periodsProcessed: [],
      details: []
    };

    const auditDate = new Date(selectedDate);
    const auditDateStart = new Date(auditDate.getFullYear(), auditDate.getMonth(), auditDate.getDate());
    const auditDateEnd = new Date(auditDateStart.getTime() + 24 * 60 * 60 * 1000);

    try {
      for (let i = 0; i < students.length; i++) {
        const student = students[i];
        setCurrentStudentIndex(i);
        setStatusMessage(`Auditing ${student.fullName}...`);

        try {
          const studentSchedule = await getStudentTodaySchedule(student, selectedDate);
          results.periodsChecked += studentSchedule.length;

          if (studentSchedule.length === 0) {
            setDetailedResults(prev => [...prev, {
              student: student.fullName,
              status: 'no-schedule',
              message: `No classes scheduled for ${selectedDate}`,
              periodsChecked: 0,
              absencesMarked: 0
            }]);
            continue;
          }

          const attendanceRef = ref(db, `attendance/${student.uid}`);
          const attendanceSnap = await get(attendanceRef);

          let attendanceData = [];
          if (attendanceSnap.exists()) {
            const data = attendanceSnap.val();
            attendanceData = Array.isArray(data) ? data : Object.values(data);
          }

          let absencesMarked = 0;
          const unmarkedPeriods = [];
          const processedPeriods = [];
          const studentUpdates = {};

          for (const period of studentSchedule) {
            // Only process periods that have actually ended
            if (!hasPeriodEnded(period, selectedDate)) {
              processedPeriods.push({
                ...period,
                status: 'future',
                message: 'Period not yet ended - skipped'
              });
              continue;
            }

            const currentSessionId = generateSessionId(period, selectedDate);

            const isPeriodMarked = attendanceData.some(record => {
              const recordDate = new Date(record.timestamp);
              const isTargetDay = recordDate >= auditDateStart && recordDate < auditDateEnd;
              
              const isPresentStatus = record.status === 'present' || record.status === 'P';
              const sessionIdMatch = record.sessionId && record.sessionId === currentSessionId;
              const periodMatch = record.periodNumber && period.periodNumber && String(record.periodNumber) === String(period.periodNumber);
              
              const normalizeSubject = (s) => (s || '').toString().toLowerCase().replace(/^special event:\s*/, '').trim();
              const subjectMatch = normalizeSubject(record.subject) === normalizeSubject(period.subject);

              return isTargetDay && isPresentStatus && (sessionIdMatch || (periodMatch && subjectMatch));
            });

            // Check if absent record already exists for this period to prevent duplicates
            const hasAbsentRecord = attendanceData.some(record => {
              const recordDate = new Date(record.timestamp);
              const isTargetDay = recordDate >= auditDateStart && recordDate < auditDateEnd;
              
              const isAbsentStatus = record.status === 'absent' || record.status === 'A';
              const sessionIdMatch = record.sessionId && record.sessionId === currentSessionId;
              const periodMatch = record.periodNumber && period.periodNumber && String(record.periodNumber) === String(period.periodNumber);
              
              const normalizeSubject = (s) => (s || '').toString().toLowerCase().replace(/^special event:\s*/, '').trim();
              const subjectMatch = normalizeSubject(record.subject) === normalizeSubject(period.subject);
              
              return isTargetDay && isAbsentStatus && (sessionIdMatch || (periodMatch && subjectMatch));
            });

            processedPeriods.push({
              ...period,
              status: isPeriodMarked ? 'marked' : 'unmarked',
              timeDisplay: formatPeriodTime(period)
            });

            if (!isPeriodMarked && !hasAbsentRecord) {
              unmarkedPeriods.push({
                subject: period.subject,
                period: period.periodNumber,
                time: formatPeriodTime(period),
                startTime: period.startTime,
                endTime: period.endTime
              });

              const teacherName = period.teacher || teacherData?.profile?.name || teacherData?.fullName || teacherData?.name || 'Unknown Teacher';
              const roomNumber = period.roomNumber || 'TBA';

              // Create a timestamp for the specific date and period end time
              const [hour, minute] = period.endTime.trim().split(':').map(Number);
              const recordTimestamp = new Date(auditDateStart);
              recordTimestamp.setHours(hour, minute, 0, 0);

              const newAttendanceRecord = {
                sessionId: currentSessionId,
                status: 'absent',
                timestamp: recordTimestamp.toISOString(),
                subject: period.subject,
                periodNumber: period.periodNumber,
                startTime: period.startTime,
                endTime: period.endTime,
                markedBy: 'system',
                reason: `Auto-marked by audit for ${selectedDate}`,
                period: `${period.startTime} - ${period.endTime}`,
                teacherName: teacherName,
                location: roomNumber,
                roomNumber: roomNumber,
                teacherUid: teacherData?.uid,
                semester: period.config?.semester || student.semester || student.yearSemester || 'N/A',
                section: period.config?.section || student.section || 'N/A'
              };

              const updateKey = `${Date.now()}-audit-${period.periodNumber}-${absencesMarked}`;
              studentUpdates[updateKey] = newAttendanceRecord;
              absencesMarked++;
            }
          }

          // Apply all updates for this student in one batch
          if (Object.keys(studentUpdates).length > 0) {
            await update(attendanceRef, studentUpdates);
          }

          results.periodsProcessed.push(...processedPeriods);

          if (unmarkedPeriods.length > 0) {
            results.studentsWithUnmarkedPeriods++;
            results.absencesMarked += absencesMarked;

            setDetailedResults(prev => [...prev, {
              student: student.fullName,
              status: 'audited',
              periodsChecked: studentSchedule.length,
              absencesMarked: absencesMarked,
              unmarkedPeriods: unmarkedPeriods,
              processedPeriods: processedPeriods
            }]);
          } else {
            setDetailedResults(prev => [...prev, {
              student: student.fullName,
              status: 'complete',
              message: 'All ended periods marked',
              periodsChecked: studentSchedule.length,
              absencesMarked: 0,
              processedPeriods: processedPeriods
            }]);
          }

          results.studentsAudited++;
        } catch (studentError) {
          console.error(`Error auditing student ${student.uid}:`, studentError);
          setDetailedResults(prev => [...prev, {
            student: student.fullName,
            status: 'error',
            message: 'Error during audit'
          }]);
        }

        setStudentsProcessed(i + 1);
        setAuditStats({
          totalStudents: results.totalStudents,
          studentsAudited: results.studentsAudited,
          absencesMarked: results.absencesMarked,
          periodsChecked: results.periodsChecked,
          studentsWithUnmarkedPeriods: results.studentsWithUnmarkedPeriods
        });
      }

      // Save audit history
      const auditRecord = {
        timestamp: new Date().toISOString(),
        auditDate: selectedDate,
        teacherUid: teacherData.uid,
        results: results,
        details: detailedResults,
        periodsProcessed: results.periodsProcessed
      };

      const auditHistoryRef = ref(db, `auditHistory/${teacherData.uid}`);
      await push(auditHistoryRef, auditRecord);
      
      results.details = detailedResults;
      setAuditResults(results);
      setLastAuditData(auditRecord);
      setStatusMessage('Audit completed successfully!');
      await loadAuditHistory(); // Refresh history
    } catch (error) {
      console.error('Audit error:', error);
      setStatusMessage(`Audit error: ${error.message}`);
      setAuditResults({
        ...results,
        error: error.message
      });
    } finally {
      setAuditInProgress(false);
    }
  };

  const revertLastAudit = async () => {
    if (!lastAuditData) {
      alert('No audit data found to revert');
      return;
    }

    const confirmRevert = window.confirm(
      `Are you sure you want to revert the audit from ${new Date(lastAuditData.timestamp).toLocaleString()}?\n\nThis will delete ${lastAuditData.results.absencesMarked} absence records that were marked during this audit.`
    );

    if (!confirmRevert) return;

    setRevertingAudit(true);
    setStatusMessage('Reverting last audit...');

    try {
      const auditRecords = lastAuditData.results.details;
      let revertedCount = 0;

      for (const studentResult of auditRecords) {
        if (studentResult.status === 'audited' && studentResult.unmarkedPeriods) {
          const student = students.find(s => s.fullName === studentResult.student);
          if (!student) continue;

          const attendanceRef = ref(db, `attendance/${student.uid}`);
          const attendanceSnap = await get(attendanceRef);

          if (attendanceSnap.exists()) {
            const attendanceData = attendanceSnap.val();
            const attendanceArray = Array.isArray(attendanceData) 
              ? attendanceData 
              : Object.values(attendanceData);

            // Remove audit-marked records
            const filteredAttendance = attendanceArray.filter(record => {
              // Keep records that were not marked by this audit
              if (record.markedBy === 'system' && record.reason?.includes('Auto-marked by audit')) {
                // Check if this record matches any of the unmarked periods from the audit
                const matchingPeriod = studentResult.unmarkedPeriods.find(period => 
                  record.subject === period.subject && 
                  record.periodNumber === period.period
                );
                return !matchingPeriod; // Remove if it matches
              }
              return true; // Keep all other records
            });

            await set(attendanceRef, filteredAttendance);
            revertedCount++;
          }
        }
      }

      // Remove the audit record from history
      const auditHistoryRef = ref(db, `auditHistory/${teacherData.uid}/${lastAuditData.id}`);
      await set(auditHistoryRef, null);

      setStatusMessage(`Audit reverted successfully! ${revertedCount} student records updated.`);
      await loadAuditHistory(); // Refresh history
      setLastAuditData(null);
      
      // Show success message briefly then close
      setTimeout(() => {
        handleClose();
      }, 2000);

    } catch (error) {
      console.error('Error reverting audit:', error);
      setStatusMessage(`Error reverting audit: ${error.message}`);
    } finally {
      setRevertingAudit(false);
    }
  };

  const handleClose = () => {
    if (!auditInProgress && !revertingAudit) {
      setAuditResults(null);
      setDetailedResults([]);
      onClose();
    }
  };

  const progressPercentage = students.length > 0 ? (studentsProcessed / students.length) * 100 : 0;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-4 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <BarChart3 size={24} />
            <div>
              <h2 className="text-xl font-bold">Attendance Audit</h2>
              <p className="text-blue-100 text-xs">Verify and auto-mark unmarked periods</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={auditInProgress}
            className="hover:bg-white hover:bg-opacity-20 p-1 rounded-lg transition disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar">
          {!auditInProgress && !auditResults && !revertingAudit && (
            <div className="space-y-4">
              {/* Audit History Section - More Compact */}
              {auditHistory.length > 0 && (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <History size={16} className="text-gray-600" />
                    <h3 className="text-sm font-semibold text-gray-800">Recent Audits</h3>
                  </div>
                  <div className="space-y-1">
                    {auditHistory.slice(0, 2).map((audit) => (
                      <div key={audit.id} className="flex justify-between items-center text-xs">
                        <span className="text-gray-600">
                          {new Date(audit.timestamp).toLocaleDateString()} {new Date(audit.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="text-gray-800 font-medium">
                          {audit.absencesMarked} marked
                        </span>
                      </div>
                    ))}
                  </div>
                  
                  {lastAuditData && (
                    <div className="mt-2 pt-2 border-t border-gray-200">
                      <button
                        onClick={revertLastAudit}
                        className="w-full flex items-center justify-center gap-2 px-3 py-1.5 bg-red-50 text-red-700 border border-red-100 rounded-md hover:bg-red-100 transition-colors text-xs font-medium"
                      >
                        <RotateCcw size={14} />
                        Revert Last Audit
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Main Audit Info - More Compact */}
              <div className="bg-blue-50 border border-blue-100 rounded-lg p-3">
                <div className="flex items-start gap-2 text-xs">
                  <AlertCircle size={16} className="text-blue-600 flex-shrink-0" />
                  <div>
                    <p className="text-gray-700 font-semibold mb-1">Smart Audit Guide</p>
                    <p className="text-gray-600 leading-relaxed">
                      Checks {students.length} students for unmarked periods on the selected date and marks <strong>ended</strong> classes as absent.
                    </p>
                  </div>
                </div>
              </div>

              {/* Date Selection Section - More Compact */}
              <div className="bg-white border border-gray-200 rounded-lg p-3 shadow-sm">
                <label className="text-xs font-semibold text-gray-700 mb-1.5 flex items-center gap-2">
                  <Clock size={14} className="text-blue-600" />
                  Audit Date
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    max={new Date().toISOString().split('T')[0]}
                    className="flex-1 px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-1 focus:ring-blue-500 outline-none transition"
                  />
                  <div className="bg-blue-50 text-blue-700 px-2 py-1.5 rounded-md text-xs font-medium border border-blue-100 whitespace-nowrap">
                    {new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'short' })}
                  </div>
                </div>
              </div>

              <button
                onClick={performAudit}
                className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white py-2.5 rounded-lg font-semibold hover:shadow-md transition transform hover:scale-[1.02] flex items-center justify-center gap-2 text-sm"
              >
                <Zap size={18} />
                Start Smart Audit
              </button>
            </div>
          )}

          {(auditInProgress || revertingAudit) && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-sm">
                  <h3 className="font-semibold text-gray-800">
                    {revertingAudit ? 'Reverting Audit' : 'Progress'}
                  </h3>
                  <span className="font-bold text-purple-600">
                    {revertingAudit ? 'Reverting...' : `${studentsProcessed}/${students.length}`}
                  </span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden border border-gray-200">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      revertingAudit 
                        ? 'bg-gradient-to-r from-red-500 to-pink-500' 
                        : 'bg-gradient-to-r from-blue-500 to-purple-500'
                    }`}
                    style={{ width: revertingAudit ? '100%' : `${progressPercentage}%` }}
                  ></div>
                </div>
                <p className="text-[10px] text-gray-500 text-center italic">
                  {revertingAudit ? 'Removing records...' : `${Math.round(progressPercentage)}% complete`}
                </p>
              </div>

              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <div className="flex items-center gap-2">
                  {revertingAudit ? (
                    <RotateCcw size={16} className="animate-spin text-red-600" />
                  ) : (
                    <Loader size={16} className="animate-spin text-purple-600" />
                  )}
                  <p className="text-sm font-medium text-gray-800">{statusMessage}</p>
                </div>
              </div>

              {!revertingAudit && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-blue-50 rounded-lg p-2.5 border border-blue-100">
                    <p className="text-[10px] text-gray-600 mb-0.5 uppercase tracking-wider font-semibold">Periods Checked</p>
                    <p className="text-xl font-bold text-blue-600">{auditStats.periodsChecked}</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-2.5 border border-green-100">
                    <p className="text-[10px] text-gray-600 mb-0.5 uppercase tracking-wider font-semibold">Absences Marked</p>
                    <p className="text-xl font-bold text-green-600">{auditStats.absencesMarked}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {auditResults && (
            <div className="space-y-4">
              <div className="bg-green-50 border border-green-100 rounded-lg p-3 flex items-start gap-2.5">
                <CheckCircle size={20} className="text-green-600 flex-shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-green-800">Audit Completed</h3>
                  <p className="text-xs text-green-700">
                    {auditResults.studentsAudited} audited • {auditResults.absencesMarked} marked
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div className="bg-blue-50 rounded-lg p-2 border border-blue-100">
                  <p className="text-[9px] text-gray-600 mb-0.5 font-semibold">Total</p>
                  <p className="text-lg font-bold text-blue-600">{auditResults.totalStudents}</p>
                </div>
                <div className="bg-green-50 rounded-lg p-2 border border-green-100">
                  <p className="text-[9px] text-gray-600 mb-0.5 font-semibold">Audited</p>
                  <p className="text-lg font-bold text-green-600">{auditResults.studentsAudited}</p>
                </div>
                <div className="bg-orange-50 rounded-lg p-2 border border-orange-100">
                  <p className="text-[9px] text-gray-600 mb-0.5 font-semibold">Unmarked</p>
                  <p className="text-lg font-bold text-orange-600">{auditResults.studentsWithUnmarkedPeriods}</p>
                </div>
                <div className="bg-purple-50 rounded-lg p-2 border border-purple-100">
                  <p className="text-[9px] text-gray-600 mb-0.5 font-semibold">Marked</p>
                  <p className="text-lg font-bold text-purple-600">{auditResults.absencesMarked}</p>
                </div>
              </div>

              {detailedResults.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                    <Clock size={14} />
                    Audit Details
                  </h3>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                    {detailedResults.map((result, idx) => (
                      <div
                        key={idx}
                        className={`p-2 rounded border text-xs ${
                          result.status === 'audited'
                            ? 'bg-orange-50 border-orange-100'
                            : result.status === 'error'
                              ? 'bg-red-50 border-red-100'
                              : 'bg-green-50 border-green-100'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex-1">
                            <p className="font-bold text-gray-800">{result.student}</p>
                            {result.status === 'audited' && (
                              <p className="text-[10px] text-orange-700 font-medium">
                                Marked {result.absencesMarked} periods as absent
                              </p>
                            )}
                            {result.status === 'complete' && (
                              <p className="text-[10px] text-green-700">All periods marked</p>
                            )}
                          </div>
                          <span className="text-[10px] text-gray-500 bg-white bg-opacity-50 px-1.5 py-0.5 rounded">
                            {result.periodsChecked} p
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={handleClose}
                className="w-full bg-gray-800 text-white py-2 rounded-lg font-semibold hover:bg-gray-900 transition text-sm shadow-sm"
              >
                Close Report
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AttendanceAuditModal;
