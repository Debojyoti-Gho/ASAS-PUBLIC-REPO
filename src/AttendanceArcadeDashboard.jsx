import React, { useState, useEffect, useRef } from 'react';
import { Award, X, Sparkles, Brain, Zap, ArrowRight, Clock, Users, MapPin, BookOpen, Plus, Save, Edit, Trash2, CheckCircle, AlertCircle, Download, FileText, FileSpreadsheet, Fingerprint, Shield, Smartphone, Target, Trophy, Gamepad2, Calendar as CalendarIcon, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { db, auth } from './firebaseConfig';
import { ref, set, get, push, update, remove, onValue } from "firebase/database";
import { signInWithEmailAndPassword } from "firebase/auth";
import { isFingerprintAvailable, verifyFingerprint } from './fingerprintAuth';
import { generateDeviceFingerprint } from './deviceFingerprint';
import { sendRemoteVerificationEmail, sendAttendanceViewNotification, sendAttendanceUpdateNotification } from './emailService';
import * as XLSX from 'xlsx';
// import html2pdf from 'html2pdf';

const AttendanceArcadeDashboard = () => {
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authStep, setAuthStep] = useState('checking');
  const [authError, setAuthError] = useState('');
  const [fingerprintAvailable, setFingerprintAvailable] = useState(false);
  const [fingerprintStatus, setFingerprintStatus] = useState('');
  const [fingerprintMessage, setFingerprintMessage] = useState('');
  const [password, setPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState('idle'); // 'idle', 'verifying', 'success', 'failed'
  const [passwordError, setPasswordError] = useState('');
  const [deviceVerificationStatus, setDeviceVerificationStatus] = useState('idle');
  const [canProceedToFingerprint, setCanProceedToFingerprint] = useState(false);
  const [remoteVerificationStatus, setRemoteVerificationStatus] = useState('idle');
  const [remoteVerificationError, setRemoteVerificationError] = useState('');
  const [remoteVerificationInfo, setRemoteVerificationInfo] = useState('');
  const [remoteVerificationSession, setRemoteVerificationSession] = useState(null);
  const [remoteEmailStatus, setRemoteEmailStatus] = useState('idle');
  const [remoteEmailMessage, setRemoteEmailMessage] = useState('');
  const [teacherContactEmail, setTeacherContactEmail] = useState('');
  const remoteVerificationListenerRef = useRef(null);
  const [mobileVerificationMode, setMobileVerificationMode] = useState(() => {
    return window.location.hash.startsWith('#attendance-arcade') && window.location.hash.includes('remoteSessionId');
  });
  const [mobileVerificationParams, setMobileVerificationParams] = useState({ sessionId: '', code: '' });
  const [mobileVerificationStatus, setMobileVerificationStatus] = useState('loading');
  const [mobileVerificationError, setMobileVerificationError] = useState('');
  const [mobileSessionData, setMobileSessionData] = useState(null);
  const [mobileFingerprintStatus, setMobileFingerprintStatus] = useState('idle');
  const [mobileFingerprintMessage, setMobileFingerprintMessage] = useState('');

  // Calendar and attendance state
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedStudent, setSelectedStudent] = useState('');
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [students, setStudents] = useState([]);
  const [attendanceData, setAttendanceData] = useState({});
  const [loading, setLoading] = useState(true);
  const [attendanceLoading, setAttendanceLoading] = useState(false);

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [presentTodayOnly, setPresentTodayOnly] = useState(false);
  const [studentsPresentToday, setStudentsPresentToday] = useState(new Set());
  const [filters, setFilters] = useState({
    course: '',
    stream: '',
    semester: '',
    section: '',
    year: '',
    department: '',
    enrollmentNumber: ''
  });
  const [showStudentDropdown, setShowStudentDropdown] = useState(false);
  
  // Modal state for detailed day view
  const [showDayModal, setShowDayModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedDateDetails, setSelectedDateDetails] = useState(null);
  
  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [savingEditData, setSavingEditData] = useState(false);
  
  // One-touch attendance marking state
  const [oneTouchMode, setOneTouchMode] = useState(false);
  const [savingOneTouchData, setSavingOneTouchData] = useState(false);
  const [markingProgress, setMarkingProgress] = useState(0);
  const [isMarking, setIsMarking] = useState(false);
  const [markingStatus, setMarkingStatus] = useState('');

  // Report generation progress state
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportProgress, setReportProgress] = useState(0);
  const [reportStatus, setReportStatus] = useState('');

  const handleSelectStudent = async (student) => {
    const isSelected = selectedStudents.includes(student.uid);
    let newSelectedStudents;
    
    if (isSelected) {
      newSelectedStudents = selectedStudents.filter(id => id !== student.uid);
      if (selectedStudent === student.uid) {
        if (newSelectedStudents.length > 0) {
          setSelectedStudent(newSelectedStudents[newSelectedStudents.length - 1]);
        }
      }
    } else {
      newSelectedStudents = [...selectedStudents, student.uid];
      setSelectedStudent(student.uid);
    }
    
    setSelectedStudents(newSelectedStudents);
    
    // If selecting (not deselecting), trigger notification
    if (!isSelected) {
      // Get current teacher info from session or Firebase
      let teacherName = 'A Teacher';
      try {
        const authTokenStr = sessionStorage.getItem('attendanceArcadeAuth');
        if (authTokenStr) {
          const authToken = JSON.parse(authTokenStr);
          if (authToken.teacherName) {
            teacherName = authToken.teacherName;
          } else if (authToken.teacherId) {
            const teacherRef = ref(db, `teachers/${authToken.teacherId}`);
            const snapshot = await get(teacherRef);
            if (snapshot.exists()) {
              const teacherData = snapshot.val();
              teacherName = teacherData.fullName || teacherData.name || teacherData.profile?.name || 'A Teacher';
            }
          }
        }
      } catch (e) {
        console.error('Error fetching teacher name for notification:', e);
      }

      // Trigger security notification email
      if (student.email) {
        sendAttendanceViewNotification({
          studentEmail: student.email,
          studentName: student.fullName || student.name || 'Student',
          teacherName: teacherName,
          viewTime: new Date().toLocaleString()
        });
      }
    }
  };

  const canShareRemoteLink = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Check authentication on component mount
  useEffect(() => {
    checkAuthentication();
  }, []);

  useEffect(() => {
    if (window.location.hash.startsWith('#attendance-arcade')) {
      const [, queryString] = window.location.hash.split('?');
      if (queryString) {
        const params = new URLSearchParams(queryString);
        const sessionId = params.get('remoteSessionId');
        const code = params.get('code');
        if (sessionId && code) {
          setMobileVerificationMode(true);
          setMobileVerificationParams({ sessionId, code });
          loadMobileVerificationSession(sessionId, code);
        }
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (remoteVerificationListenerRef.current) {
        remoteVerificationListenerRef.current();
        remoteVerificationListenerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (
      authStep === 'remote' &&
      remoteVerificationStatus === 'idle' &&
      !remoteVerificationSession &&
      remoteEmailStatus !== 'sending'
    ) {
      sendRemoteVerificationLink();
    }
  }, [authStep, remoteVerificationStatus, remoteVerificationSession, remoteEmailStatus, sendRemoteVerificationLink]);

  // Load students and attendance data when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      loadStudents();
    }
  }, [isAuthenticated]);

  // Load attendance data when selected student or year changes
  useEffect(() => {
    if (selectedStudent && isAuthenticated) {
      loadAttendanceData();
    }
  }, [selectedStudent, selectedYear, isAuthenticated]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!event.target.closest('.student-search-container')) {
        setShowStudentDropdown(false);
      }
      if (!event.target.closest('.filters-container')) {
        setShowFilters(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);



  // Get attendance status for a specific date
  const getAttendanceStatus = (date) => {
    if (!selectedStudent || !attendanceData[selectedStudent]) {
      return null;
    }
    
    // Create date strings in YYYY-MM-DD format for comparison (avoid timezone issues)
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const studentAttendance = attendanceData[selectedStudent];
    
    // Find all attendance records for this date
    const dayRecords = [];
    for (const record of studentAttendance) {
      const recordDate = new Date(record.timestamp);
      const recordDateString = `${recordDate.getFullYear()}-${String(recordDate.getMonth() + 1).padStart(2, '0')}-${String(recordDate.getDate()).padStart(2, '0')}`;
      
      if (recordDateString === dateString) {
        dayRecords.push(record);
      }
    }
    
    if (dayRecords.length === 0) {
      return null; // No record found for this date
    }
    
    // Priority logic: Present > Absent
    // If ANY record shows "present", the day is green
    const hasPresent = dayRecords.some(record => record.status === 'present' || record.status === 'P');
    if (hasPresent) {
      return 'present';
    }
    
    // If NO present records but has absent records, the day is red
    const hasAbsent = dayRecords.some(record => record.status === 'absent' || record.status === 'A');
    if (hasAbsent) {
      return 'absent';
    }
    
    return null;
  };

  // Get detailed attendance information for a specific date
  const getDateDetails = (date) => {
    if (!selectedStudent || !attendanceData[selectedStudent]) {
      return null;
    }
    
    // Create date string for comparison
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const studentAttendance = attendanceData[selectedStudent];
    
    // Find all attendance records for this date
    const dayRecords = [];
    for (const record of studentAttendance) {
      const recordDate = new Date(record.timestamp);
      const recordDateString = `${recordDate.getFullYear()}-${String(recordDate.getMonth() + 1).padStart(2, '0')}-${String(recordDate.getDate()).padStart(2, '0')}`;
      
      if (recordDateString === dateString) {
        dayRecords.push(record);
      }
    }
    
    if (dayRecords.length === 0) {
      return {
        date: date,
        dateString: dateString,
        hasRecords: false,
        records: [],
        presentCount: 0,
        absentCount: 0,
        totalCount: 0,
        percentage: 0,
        overallStatus: 'no-records'
      };
    }
    
    // Calculate statistics
    const presentCount = dayRecords.filter(record => record.status === 'present' || record.status === 'P').length;
    const absentCount = dayRecords.filter(record => record.status === 'absent' || record.status === 'A').length;
    const totalCount = dayRecords.length;
    const percentage = Math.round((presentCount / totalCount) * 100);
    
    // Determine overall status
    const overallStatus = presentCount > 0 ? 'present' : 'absent';
    
    return {
      date: date,
      dateString: dateString,
      hasRecords: true,
      records: dayRecords.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)), // Sort by time
      presentCount,
      absentCount,
      totalCount,
      percentage,
      overallStatus
    };
  };

  // Get student's schedule for a specific date
  const getStudentScheduleForDate = async (date, studentUid) => {
    try {
      const today = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
      const routinesRef = ref(db, 'weeklyRoutines');
      const routinesSnap = await get(routinesRef);

      if (!routinesSnap.exists()) return [];

      const routinesData = routinesSnap.val();
      const studentData = students.find(s => s.uid === studentUid);
      if (!studentData) return [];

      const studentSchedule = [];
      const rawSemester = String(studentData.yearSemester || studentData.semester || '').trim();
      let normalizedSemester = rawSemester;

      if (rawSemester.toLowerCase().includes('semester')) {
        const match = rawSemester.match(/(\d+)/);
        if (match) {
          normalizedSemester = match[1];
        }
      }

      const normalizedSection = (studentData.section || '').trim();

      Object.entries(routinesData).forEach(([routineId, routine]) => {
        const schedule = routine.schedule || {};
        const periods = routine.periods || [];

        if (schedule[today]) {
          Object.entries(schedule[today]).forEach(([periodNum, cellData]) => {
            if (cellData && (cellData.subject || cellData.isLab)) {
              const studentKey = `${normalizedSemester}-${normalizedSection}`;
              const classKey = `${routine.config?.semester || ''}-${routine.config?.section || ''}`;

              if (studentKey === classKey) {
                const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
                if (periodInfo) {
                  // Handle lab classes with groups
                  if (cellData.isLab && cellData.groupSubjects && studentData.group) {
                    // Handle both "C2" and "2" formats for group number
                    const normalizedGroup = studentData.group.startsWith('C') ? studentData.group : `C${studentData.group}`;
                    const subject = cellData.groupSubjects[normalizedGroup];
                    const teacher = cellData.groupTeachers?.[normalizedGroup] || cellData.teacher;
                    const room = cellData.groupRooms?.[normalizedGroup] || cellData.roomNumber || 'TBA';
                    
                    if (subject) {
                      studentSchedule.push({
                        id: `${routineId}-${periodNum}`,
                        subject: subject,
                        startTime: periodInfo.startTime,
                        endTime: periodInfo.endTime,
                        periodNumber: periodInfo.periodNumber,
                        period: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                        routineId: routineId,
                        roomNumber: room,
                        teacher: teacher || 'TBA',
                        labNumber: cellData.labNumber,
                        groupNumber: studentData.group,
                        isLab: true,
                        isGroupSpecific: true
                      });
                    }
                  } else if (cellData.isLab && cellData.subject) {
                    // Lab class without group-specific assignment
                    studentSchedule.push({
                      id: `${routineId}-${periodNum}`,
                      subject: cellData.subject,
                      startTime: periodInfo.startTime,
                      endTime: periodInfo.endTime,
                      periodNumber: periodInfo.periodNumber,
                      period: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                      routineId: routineId,
                      roomNumber: cellData.roomNumber || 'TBA',
                      teacher: cellData.teacher || 'TBA',
                      labNumber: cellData.labNumber,
                      groupNumber: studentData.group || cellData.groupNumber,
                      isLab: true,
                      isGroupSpecific: false
                    });
                  } else if (cellData.subject) {
                    // Regular (non-lab) class
                    studentSchedule.push({
                      id: `${routineId}-${periodNum}`,
                      subject: cellData.subject,
                      startTime: periodInfo.startTime,
                      endTime: periodInfo.endTime,
                      periodNumber: periodInfo.periodNumber,
                      period: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                      routineId: routineId,
                      roomNumber: cellData.roomNumber || 'TBA',
                      teacher: cellData.teacher || 'TBA',
                      labNumber: cellData.labNumber,
                      groupNumber: cellData.groupNumber,
                      isLab: false
                    });
                  }
                }
              }
            }
          });
        }
      });

      // Fetch special events for this date
      const specialEventsRef = ref(db, 'specialEvents');
      const specialEventsSnap = await get(specialEventsRef);
      
      if (specialEventsSnap.exists()) {
        const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const allSpecialEvents = specialEventsSnap.val();
        
        const relevantSpecialEvents = Object.entries(allSpecialEvents)
          .map(([id, data]) => ({ id, ...data }))
          .filter(event => {
            if (event.date !== dateStr) return false;
            
            // Check if student is invited
            const isGroupInvited = event.invitedGroups && studentData.group && event.invitedGroups.includes(studentData.group);
            const isStudentInvited = event.invitedStudents && event.invitedStudents.includes(studentUid);
            const isCollaborator = event.collaborators && event.collaborators.includes(studentUid);
            const isCreator = event.createdBy === studentUid;
            
            return isGroupInvited || isStudentInvited || isCollaborator || isCreator;
          });

        if (relevantSpecialEvents.length > 0) {
          // Check if any event cancels regular classes
          const shouldCancelRegularClasses = relevantSpecialEvents.some(e => e.cancelRegularClasses);
          
          if (shouldCancelRegularClasses) {
            // Clear regular schedule if specified
            studentSchedule.length = 0;
          }
          
          relevantSpecialEvents.forEach(event => {
            studentSchedule.push({
              id: `special-event-${event.id}`,
              subject: `Special Event: ${event.title}`,
              startTime: event.startTime,
              endTime: event.endTime,
              periodNumber: 'SE',
              period: `${event.startTime} - ${event.endTime}`,
              routineId: 'special_events',
              roomNumber: event.venue || 'TBA',
              teacher: event.organizer || 'TBA',
              isLab: false,
              isSpecialEvent: true,
              eventId: event.id
            });
          });
        }
      }

      return studentSchedule.sort((a, b) => {
        if (!a.startTime || !b.startTime) return 0;
        return a.startTime.localeCompare(b.startTime);
      });
    } catch (error) {
      console.error('Error getting student schedule:', error);
      return [];
    }
  };

  // Handle clicking on a calendar day
  const handleDayClick = (date) => {
    if (oneTouchMode) {
      handleOneTouchMarking(date);
    } else {
      setSelectedDate(date);
      const details = getDateDetails(date);
      setSelectedDateDetails(details);
      setShowDayModal(true);
    }
  };

  // One-touch attendance marking for a specific period across multiple students
  const handlePeriodOneTouchMarking = async (date, periodInfo, targetStatus) => {
    if (selectedStudents.length === 0 || savingOneTouchData) return;

    setSavingOneTouchData(true);
    setIsMarking(true);
    setMarkingProgress(0);
    
    try {
      const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dateEnd = new Date(dateStart.getTime() + 24 * 60 * 60 * 1000);

      const totalStudents = selectedStudents.length;
      let completedCount = 0;

      for (const studentUid of selectedStudents) {
        setMarkingStatus(`Marking ${targetStatus || 'clear'} for ${periodInfo.subject} - student ${completedCount + 1} of ${totalStudents}...`);
        
        const attendanceRef = ref(db, `attendance/${studentUid}`);
        const attendanceSnapshot = await get(attendanceRef);
        const allRecords = attendanceSnapshot.val() || {};
        
        // Find existing record for this period
        let foundRecordKey = null;
        for (const [key, record] of Object.entries(allRecords)) {
          const recordDate = new Date(record.timestamp);
          const isToday = recordDate >= dateStart && recordDate < dateEnd;
          // Match by subject and period number (or period time string)
          if (isToday && 
              (record.subject === periodInfo.subject || record.periodNumber === periodInfo.periodNumber)) {
            foundRecordKey = key;
            break;
          }
        }

        if (targetStatus === null) {
          // Clear record if it exists
          if (foundRecordKey) {
            await update(attendanceRef, { [foundRecordKey]: null });
          }
        } else {
          // Update existing or create new
          const reasonMessage = targetStatus === 'present' 
            ? `Attendance marked present for period ${periodInfo.periodNumber} via arcade period multi-marking`
            : `Attendance marked absent for period ${periodInfo.periodNumber} via arcade period multi-marking`;

          const newRecord = {
            status: targetStatus,
            timestamp: new Date().toISOString(),
            subject: periodInfo.subject,
            period: periodInfo.period,
            periodNumber: periodInfo.periodNumber,
            location: periodInfo.location || periodInfo.roomNumber || 'TBA',
            roomNumber: periodInfo.roomNumber || periodInfo.location || 'TBA',
            teacher: periodInfo.teacher || 'TBA',
            teacherName: periodInfo.teacher || 'TBA',
            markedBy: 'teacher',
            markedAt: new Date().getTime(),
            reason: reasonMessage
          };

          if (foundRecordKey) {
            await update(attendanceRef, { [foundRecordKey]: { ...allRecords[foundRecordKey], ...newRecord } });
          } else {
            // If no record, try to get full period info from schedule if not provided
            let fullPeriodInfo = periodInfo;
            if (!periodInfo.period) {
              const schedule = await getStudentScheduleForDate(date, studentUid);
              const match = schedule.find(p => p.subject === periodInfo.subject || p.periodNumber === periodInfo.periodNumber);
              if (match) fullPeriodInfo = match;
            }
            
            await push(attendanceRef, {
              ...newRecord,
              period: fullPeriodInfo.period || newRecord.period,
              location: fullPeriodInfo.roomNumber || newRecord.location,
              roomNumber: fullPeriodInfo.roomNumber || newRecord.roomNumber
            });
          }
        }

        completedCount++;
        setMarkingProgress(Math.round((completedCount / totalStudents) * 100));
      }

      // Refresh data
      await loadAttendanceData();
      const updatedDetails = getDateDetails(date);
      setSelectedDateDetails(updatedDetails);
      
      setMarkingStatus('Done!');
      setTimeout(() => setIsMarking(false), 800);

    } catch (error) {
      console.error('Error in period multi-marking:', error);
      setMarkingStatus('Error occurred');
      setTimeout(() => setIsMarking(false), 2000);
    } finally {
      setSavingOneTouchData(false);
    }
  };

  // One-touch attendance marking handler
  const handleOneTouchMarking = async (date) => {
    if (selectedStudents.length === 0 || savingOneTouchData) return;

    setSavingOneTouchData(true);
    setIsMarking(true);
    setMarkingProgress(0);
    
    try {
      // Determine the next status based on the "primary" selected student (the one being viewed)
      // or the first one in the list if none is active
      const currentStatus = getAttendanceStatus(date); // This uses selectedStudent
      
      let newStatus = 'present';
      if (currentStatus === 'present') {
        newStatus = 'absent';
      } else if (currentStatus === 'absent') {
        newStatus = null;
      }

      const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dateEnd = new Date(dateStart.getTime() + 24 * 60 * 60 * 1000);

      const totalStudents = selectedStudents.length;
      let completedCount = 0;

      for (const studentUid of selectedStudents) {
        setMarkingStatus(`Marking ${newStatus || 'clear'} for student ${completedCount + 1} of ${totalStudents}...`);
        
        const attendanceRef = ref(db, `attendance/${studentUid}`);
        
        if (newStatus === null) {
          // Delete all records for this date
          const attendanceSnapshot = await get(attendanceRef);
          if (attendanceSnapshot.exists()) {
            const allRecords = attendanceSnapshot.val();
            const updates = {};
            
            for (const [key, record] of Object.entries(allRecords)) {
              const recordDate = new Date(record.timestamp);
              const isToday = recordDate >= dateStart && recordDate < dateEnd;
              if (isToday) {
                updates[key] = null;
              }
            }
            if (Object.keys(updates).length > 0) {
              await update(attendanceRef, updates);
            }
          }
        } else {
          // Get student's schedule for this date
          const schedule = await getStudentScheduleForDate(date, studentUid);
          const attendanceSnapshot = await get(attendanceRef);
          const allRecords = attendanceSnapshot.val() || {};
          
          if (schedule.length > 0) {
            // Update/create records for each period in the schedule
            for (const period of schedule) {
              let foundRecordKey = null;
              for (const [key, record] of Object.entries(allRecords)) {
                const recordDate = new Date(record.timestamp);
                const isToday = recordDate >= dateStart && recordDate < dateEnd;
                if (isToday && record.subject === period.subject && record.periodNumber === period.periodNumber) {
                  foundRecordKey = key;
                  break;
                }
              }

              const reasonMessage = newStatus === 'present' 
                ? 'Attendance marked present via arcade multi-student one-touch marking'
                : 'Attendance marked absent via arcade multi-student one-touch marking';

              const newRecord = {
                status: newStatus,
                timestamp: new Date().toISOString(),
                subject: period.subject,
                period: period.period,
                periodNumber: period.periodNumber,
                location: period.roomNumber || 'TBA',
                roomNumber: period.roomNumber || 'TBA',
                teacher: period.teacher || 'TBA',
                teacherName: period.teacher || 'TBA',
                markedBy: 'teacher',
                markedAt: new Date().getTime(),
                reason: reasonMessage
              };

              if (foundRecordKey) {
                await update(attendanceRef, { [foundRecordKey]: { ...allRecords[foundRecordKey], ...newRecord } });
              } else {
                await push(attendanceRef, newRecord);
              }
            }
          } else {
            // If no schedule found, create a general record for the day?
            // Existing logic didn't do this, but for multi-marking it might be needed.
            // Keeping it same as original: if no schedule, no marking.
          }
        }

        completedCount++;
        setMarkingProgress(Math.round((completedCount / totalStudents) * 100));
      }

      // Refresh attendance data
      await loadAttendanceData();
      setMarkingStatus('Done!');
      setTimeout(() => setIsMarking(false), 1000);

    } catch (error) {
      console.error('Error in multi-student marking:', error);
      setMarkingStatus('Error occurred during marking');
      setTimeout(() => setIsMarking(false), 2000);
    } finally {
      setSavingOneTouchData(false);
    }
  };

  // Handle saving edited record
  const handleSaveEditedRecord = async () => {
    if (!editingRecord || !selectedStudent || savingEditData) return;

    setSavingEditData(true);
    try {
      // Find the record key in Firebase
      const attendanceRef = ref(db, `attendance/${selectedStudent}`);
      const snapshot = await get(attendanceRef);
      
      if (!snapshot.exists()) {
        console.error('No attendance records found');
        return;
      }

      const allRecords = snapshot.val();
      let recordKey = null;

      // Find the key of the record we're editing by matching its properties
      for (const [key, record] of Object.entries(allRecords)) {
        if (
          record.subject === editingRecord.subject &&
          record.period === editingRecord.period &&
          record.periodNumber === editingRecord.periodNumber &&
          record.timestamp === editingRecord.timestamp
        ) {
          recordKey = key;
          break;
        }
      }

      if (!recordKey) {
        console.error('Record not found in database');
        return;
      }

      // Prepare updated record data
      const updatedRecord = {
        ...editingRecord,
        subject: editFormData.subject,
        period: editFormData.period,
        periodNumber: editFormData.periodNumber,
        location: editFormData.location,
        roomNumber: editFormData.location,
        teacher: editFormData.teacher,
        teacherName: editFormData.teacher,
        status: editFormData.status,
        reason: editFormData.reason,
        updatedAt: new Date().toISOString(),
        updatedBy: 'arcade'
      };

      // Update the record in Firebase
      await update(attendanceRef, {
        [recordKey]: updatedRecord
      });

      // Refresh attendance data to update the calendar
      await loadAttendanceData();

      // Close the edit modal
      setShowEditModal(false);

      // Trigger notification email for modification
      const student = students.find(s => s.uid === selectedStudent);
      if (student && student.email) {
        // Get current teacher info from session
        let teacherName = 'A Teacher';
        try {
          const authTokenStr = sessionStorage.getItem('attendanceArcadeAuth');
          if (authTokenStr) {
            const authToken = JSON.parse(authTokenStr);
            if (authToken.teacherName) {
              teacherName = authToken.teacherName;
            } else if (authToken.teacherId) {
              const teacherRef = ref(db, `teachers/${authToken.teacherId}`);
              const teacherSnap = await get(teacherRef);
              if (teacherSnap.exists()) {
                const teacherData = teacherSnap.val();
                teacherName = teacherData.fullName || teacherData.name || teacherData.profile?.name || 'A Teacher';
              }
            }
          }
        } catch (e) {
          console.error('Error fetching teacher name for update notification:', e);
        }

        sendAttendanceUpdateNotification({
          studentEmail: student.email,
          studentName: student.fullName || student.name || 'Student',
          teacherName: teacherName,
          date: new Date(editingRecord.timestamp).toLocaleDateString(),
          oldStatus: editingRecord.status,
          newStatus: editFormData.status,
          reason: editFormData.reason
        });
      }

      setEditingRecord(null);
      setEditFormData({});

      console.log('Record updated successfully');
    } catch (error) {
      console.error('Error saving edited record:', error);
    } finally {
      setSavingEditData(false);
    }
  };

  // Load all students from the database
  const checkPresentTodayForAllStudents = async (studentsList) => {
    if (!studentsList || studentsList.length === 0) return;

    try {
      const today = new Date();
      const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
      const presentSet = new Set();

      const attendanceRef = ref(db, 'attendance');
      const snapshot = await get(attendanceRef);

      if (snapshot.exists()) {
        const attendanceData = snapshot.val();
        
        studentsList.forEach(student => {
          const studentAttendance = attendanceData[student.uid];
          if (studentAttendance) {
            const records = Array.isArray(studentAttendance) 
              ? studentAttendance 
              : Object.values(studentAttendance);
            
            const isPresentToday = records.some(record => {
              const recordDate = new Date(record.timestamp);
              const isToday = recordDate >= todayStart && recordDate < todayEnd;
              const isPresent = record.status === 'present' || record.status === 'P';
              return isToday && isPresent;
            });

            if (isPresentToday) {
              presentSet.add(student.uid);
            }
          }
        });
      }
      setStudentsPresentToday(presentSet);
    } catch (error) {
      console.error('Error checking present today for all students:', error);
    }
  };

  const loadStudents = async () => {
    try {
      setLoading(true);
      const usersRef = ref(db, 'users');
      const snapshot = await get(usersRef);
      
      if (snapshot.exists()) {
        const usersData = snapshot.val();
        const studentsList = Object.entries(usersData)
          .filter(([_, user]) => user.userType === 'student' || user.role === 'student')
          .map(([uid, user]) => {
            const profile = user.profile || {};
            return {
              uid,
              ...user,
              // Flatten profile data for easy access with multiple fallback fields
              name: profile.name || user.fullName || user.name || user.email || 'Unknown Student',
              department: profile.department || user.department || user.stream || user.course || 'N/A',
              year: profile.year || user.year || user.yearOfStudy || profile.yearOfStudy || 'N/A',
              semester: profile.semester || user.semester || profile.sem || user.sem || 'N/A',
              section: profile.section || user.section || 'N/A',
              group: profile.group || user.group || null,
              regNo: profile.regNo || user.regNo || profile.enrollmentNo || user.enrollmentNo || 'N/A',
              enrollmentNo: profile.enrollmentNo || user.enrollmentNo || profile.regNo || user.regNo || 'N/A'
            };
          })
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        
        setStudents(studentsList);
        
        // Check today's attendance status for all students for filtering
        checkPresentTodayForAllStudents(studentsList);
        
        // Auto-select first student if none selected
        if (studentsList.length > 0 && !selectedStudent) {
          handleSelectStudent(studentsList[0]);
        }
      } else {
        setStudents([]);
      }
    } catch (error) {
      console.error('Error loading students:', error);
    } finally {
      setLoading(false);
    }
  };

  // Load attendance data for the selected student and year
  const loadAttendanceData = async () => {
    if (!selectedStudent) return;
    
    try {
      setAttendanceLoading(true);
      const attendanceRef = ref(db, `attendance/${selectedStudent}`);
      const snapshot = await get(attendanceRef);
      
      if (snapshot.exists()) {
        const data = snapshot.val();
        const attendanceArray = Array.isArray(data) ? data : Object.values(data);
        
        // Filter attendance records for the selected year
        const yearStart = new Date(selectedYear, 0, 1);
        const yearEnd = new Date(selectedYear, 11, 31, 23, 59, 59);
        
        const yearAttendance = attendanceArray.filter(record => {
          const recordDate = new Date(record.timestamp);
          return recordDate >= yearStart && recordDate <= yearEnd;
        });
        
        setAttendanceData(prev => ({
          ...prev,
          [selectedStudent]: yearAttendance
        }));
      } else {
        setAttendanceData(prev => ({
          ...prev,
          [selectedStudent]: []
        }));
      }
    } catch (error) {
      console.error('Error loading attendance data:', error);
    } finally {
      setAttendanceLoading(false);
    }
  };

  // Get month name
  const getMonthName = (monthIndex) => {
    return new Date(2024, monthIndex).toLocaleString('default', { month: 'long' });
  };

  // Get attendance statistics for the selected student and year
  const getAttendanceStats = () => {
    if (!selectedStudent || !attendanceData[selectedStudent]) {
      return { present: 0, absent: 0, total: 0, percentage: 0 };
    }

    const records = attendanceData[selectedStudent];
    const present = records.filter(r => r.status === 'present' || r.status === 'P').length;
    const absent = records.filter(r => r.status === 'absent' || r.status === 'A').length;
    const total = records.length;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

    return { present, absent, total, percentage };
  };

  // Filter students based on search query and filters
  const getFilteredStudents = () => {
    return students.filter(student => {
      // Search query filter (name, email, enrollment number)
      const searchMatch = !searchQuery ||
        (student.fullName || student.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (student.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (student.enrollmentNo || student.enrollmentNumber || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (student.uid || '').toLowerCase().includes(searchQuery.toLowerCase());

      // Advanced filters (using correct field names from your database)
      const courseMatch = !filters.course || (student.course || '').toLowerCase().includes(filters.course.toLowerCase());
      const streamMatch = !filters.stream || (student.stream || '').toLowerCase().includes(filters.stream.toLowerCase());
      const semesterMatch = !filters.semester || String(student.yearSemester || student.semester || '').toLowerCase().includes(filters.semester.toLowerCase());
      const sectionMatch = !filters.section || (student.section || '').toLowerCase().includes(filters.section.toLowerCase());
      const yearMatch = !filters.year || (student.yearOfStudy || student.year || '').toLowerCase().includes(filters.year.toLowerCase());
      const departmentMatch = !filters.department || (student.department || '').toLowerCase().includes(filters.department.toLowerCase());
      const enrollmentMatch = !filters.enrollmentNumber || (student.enrollmentNo || student.enrollmentNumber || '').toLowerCase().includes(filters.enrollmentNumber.toLowerCase());

      // Filter by students present today if enabled
      const presentTodayMatch = !presentTodayOnly || studentsPresentToday.has(student.uid);

      return searchMatch && courseMatch && streamMatch && semesterMatch && sectionMatch && yearMatch && departmentMatch && enrollmentMatch && presentTodayMatch;
    });
  };

  // Get unique values for filter dropdowns (with field mapping)
  const getFilterOptions = (field) => {
    let mappedField = field;
    
    // Map filter field names to actual database field names
    switch (field) {
      case 'semester':
        mappedField = 'yearSemester';
        break;
      case 'year':
        mappedField = 'yearOfStudy';
        break;
      default:
        mappedField = field;
    }
    
    const values = students.map(student => student[mappedField] || student[field]).filter(Boolean);
    return [...new Set(values)].sort();
  };

  // Clear all filters
  const clearFilters = () => {
    setSearchQuery('');
    setPresentTodayOnly(false);
    setFilters({
      course: '',
      stream: '',
      semester: '',
      section: '',
      year: '',
      department: '',
      enrollmentNumber: ''
    });
  };

  // Prepare attendance data for export
  const getStudentAttendanceForExport = () => {
    if (!selectedStudent || !attendanceData[selectedStudent]) {
      return [];
    }
    
    const student = students.find(s => s.uid === selectedStudent);
    const records = attendanceData[selectedStudent];
    
    return records.map(record => ({
      // Student Profile Information (using correct field names from your database)
      studentName: student?.fullName || student?.name || 'Unknown',
      studentId: selectedStudent,
      email: student?.email || 'N/A',
      enrollmentNumber: student?.enrollmentNo || student?.enrollmentNumber || 'N/A',
      course: student?.department || 'N/A', // Mapping Course column to Department
      degree: student?.course || 'B.Tech', // Mapping Degree column to Course field
      semester: student?.yearSemester || student?.semester || 'N/A', // Correct field: yearSemester
      section: student?.section || 'N/A',
      year: student?.yearOfStudy || student?.year || 'N/A', // Correct field: yearOfStudy
      department: student?.department || 'N/A',
      rollNumber: student?.rollNo || 'N/A', // Additional field from your data
      
      // Attendance Record Details
      date: new Date(record.timestamp).toLocaleDateString('en-US'),
      time: new Date(record.timestamp).toLocaleTimeString('en-US', { hour12: false }),
      subject: record.subject || 'N/A',
      period: record.period || 'N/A',
      periodNumber: record.periodNumber || 'N/A',
      location: record.location || record.roomNumber || 'N/A',
      status: record.status ? record.status.charAt(0).toUpperCase() + record.status.slice(1) : 'Unknown',
      
      // Teacher Information (enhanced to get from Firebase teachers node)
      markedBy: record.markedBy === 'system' ? 'System' : 'Teacher',
      teacherName: record.teacherName || 'N/A',
      teacherUid: record.teacherUid || 'N/A',
      
      // Additional Details
      reason: record.reason || 'N/A',
      timestamp: new Date(record.timestamp).toISOString()
    }));
  };

  // Download as CSV
  const downloadAsCSV = () => {
    const records = getStudentAttendanceForExport();
    if (records.length === 0) {
      alert('No attendance records found for export');
      return;
    }

    const student = students.find(s => s.uid === selectedStudent);
    const headers = [
      // Student Profile Information
      'Student Name', 'Student ID', 'Email', 'Enrollment Number', 'Roll Number',
      'Course', 'Semester', 'Section', 'Year', 'Department',
      
      // Attendance Details
      'Date', 'Time', 'Subject', 'Period', 'Period Number', 'Location',
      'Status', 'Reason',
      
      // Teacher Information
      'Marked By', 'Teacher Name', 'Teacher UID',
      
      // System Information
      'Timestamp'
    ];
    
    const csvContent = [
      headers.join(','),
      ...records.map(record => 
        [
          // Student Profile Information
          record.studentName,
          record.studentId,
          record.email,
          `\t${record.enrollmentNumber}`, // Added \t to prevent scientific notation in Excel
          record.rollNumber,
          record.course,
          record.semester,
          record.section,
          record.year,
          record.department,
          
          // Attendance Details
          record.date,
          record.time,
          record.subject,
          record.period,
          record.periodNumber,
          record.location,
          record.status,
          record.reason,
          
          // Teacher Information
          record.markedBy,
          record.teacherName,
          record.teacherUid,
          
          // System Information
          record.timestamp
        ].map(field => `"${String(field).replace(/"/g, '""')}"`).join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `attendance_${student?.fullName || 'student'}_${selectedYear}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Download as Excel
  const downloadAsExcel = () => {
    const records = getStudentAttendanceForExport();
    if (records.length === 0) {
      alert('No attendance records found for export');
      return;
    }

    const student = students.find(s => s.uid === selectedStudent);
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(records);
    
    // Set column widths for better readability
    worksheet['!cols'] = [
      // Student Profile Information
      { wch: 25 }, // Student Name
      { wch: 15 }, // Student ID
      { wch: 30 }, // Email
      { wch: 20 }, // Enrollment Number
      { wch: 12 }, // Roll Number
      { wch: 15 }, // Course
      { wch: 10 }, // Semester
      { wch: 10 }, // Section
      { wch: 10 }, // Year
      { wch: 20 }, // Department
      
      // Attendance Details
      { wch: 12 }, // Date
      { wch: 10 }, // Time
      { wch: 20 }, // Subject
      { wch: 15 }, // Period
      { wch: 12 }, // Period Number
      { wch: 15 }, // Location
      { wch: 10 }, // Status
      { wch: 30 }, // Reason
      
      // Teacher Information
      { wch: 12 }, // Marked By
      { wch: 25 }, // Teacher Name
      { wch: 15 }, // Teacher UID
      
      // System Information
      { wch: 20 }  // Timestamp
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance');
    XLSX.writeFile(workbook, `attendance_${student?.fullName || 'student'}_${selectedYear}.xlsx`);
  };

  // Download as PDF
  const downloadAsPDF = () => {
    const records = getStudentAttendanceForExport();
    if (records.length === 0) {
      alert('No attendance records found for export');
      return;
    }

    const student = students.find(s => s.uid === selectedStudent);
    const stats = getAttendanceStats();

    // Create a new window for printing
    const printWindow = window.open('', '_blank');
    
    // Create HTML content for printing
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Comprehensive Attendance Report - ${student?.fullName || 'Student'}</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            margin: 20px;
            background: white;
            font-size: 12px;
          }
          .header {
            text-align: center;
            color: #4B0082;
            margin-bottom: 30px;
          }
          .profile-section {
            margin-bottom: 20px;
            padding: 15px;
            background-color: #f8f9fa;
            border-radius: 8px;
            border: 1px solid #ddd;
          }
          .profile-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
          }
          .stats {
            margin-bottom: 20px;
            padding: 15px;
            background-color: #e3f2fd;
            border-radius: 8px;
            border: 1px solid #2196f3;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
            font-size: 10px;
          }
          th {
            background-color: #4B0082;
            color: white;
            padding: 8px;
            text-align: left;
            border: 1px solid #ddd;
            font-size: 9px;
          }
          td {
            border: 1px solid #ddd;
            padding: 6px;
            font-size: 9px;
          }
          .present {
            background-color: #d4edda;
          }
          .absent {
            background-color: #f8d7da;
          }
          .teacher-info {
            background-color: #fff3cd;
          }
          .footer {
            margin-top: 30px;
            text-align: center;
            font-size: 10px;
            color: #666;
          }
          @media print {
            body { margin: 10px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Comprehensive Attendance Report</h1>
          <h3>${student?.fullName || 'Unknown Student'}</h3>
        </div>
        
        <!-- Student Profile Section -->
        <div class="profile-section">
          <h3>Student Profile Information</h3>
          <div class="profile-grid">
            <div><strong>Student ID:</strong> ${selectedStudent}</div>
            <div><strong>Email:</strong> ${student?.email || 'N/A'}</div>
            <div><strong>Enrollment Number:</strong> ${student?.enrollmentNo || student?.enrollmentNumber || 'N/A'}</div>
            <div><strong>Roll Number:</strong> ${student?.rollNo || 'N/A'}</div>
            <div><strong>Course:</strong> ${student?.course || 'N/A'}</div>
            <div><strong>Semester:</strong> ${student?.yearSemester || student?.semester || 'N/A'}</div>
            <div><strong>Section:</strong> ${student?.section || 'N/A'}</div>
            <div><strong>Year:</strong> ${student?.yearOfStudy || student?.year || 'N/A'}</div>
            <div><strong>Department:</strong> ${student?.department || 'N/A'}</div>
          </div>
        </div>

        <!-- Attendance Statistics -->
        <div class="stats">
          <h3>Attendance Statistics (${selectedYear})</h3>
          <p><strong>Total Records:</strong> ${records.length} | 
             <strong>Present:</strong> ${stats.present} | 
             <strong>Absent:</strong> ${stats.absent} | 
             <strong>Attendance Percentage:</strong> ${stats.percentage}%</p>
        </div>

        <!-- Detailed Attendance Records -->
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Time</th>
              <th>Subject</th>
              <th>Period</th>
              <th>Location</th>
              <th>Status</th>
              <th>Teacher</th>
              <th>Marked By</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            ${records.map(record => `
              <tr class="${record.status === 'Present' ? 'present' : 'absent'}">
                <td>${record.date}</td>
                <td>${record.time}</td>
                <td>${record.subject}</td>
                <td>${record.period} ${record.periodNumber !== 'N/A' ? `(${record.periodNumber})` : ''}</td>
                <td>${record.location}</td>
                <td style="font-weight: bold;">${record.status}</td>
                <td class="teacher-info">${record.teacherName}</td>
                <td>${record.markedBy}</td>
                <td>${record.reason}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <!-- Teacher Summary -->
        <div class="profile-section" style="margin-top: 20px;">
          <h3>Teacher Attendance Summary</h3>
          ${(() => {
            const teacherSummary = records.reduce((acc, record) => {
              const teacher = record.teacherName || 'Unknown';
              if (!acc[teacher]) {
                acc[teacher] = { present: 0, absent: 0, total: 0 };
              }
              acc[teacher].total++;
              if (record.status === 'Present') acc[teacher].present++;
              else acc[teacher].absent++;
              return acc;
            }, {});
            
            return Object.entries(teacherSummary).map(([teacher, stats]) => 
              `<div style="margin: 5px 0; padding: 5px; background: #f0f0f0; border-radius: 3px;">
                <strong>${teacher}:</strong> ${stats.present} Present, ${stats.absent} Absent (${Math.round((stats.present/stats.total)*100)}% attendance)
              </div>`
            ).join('');
          })()}
        </div>

        <div class="footer">
          <p>Generated on ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}</p>
          <p>Attendance Arcade Dashboard - Comprehensive Report</p>
        </div>

        <div class="no-print" style="margin-top: 20px; text-align: center;">
          <button onclick="window.print()" style="padding: 10px 20px; background: #4B0082; color: white; border: none; border-radius: 5px; cursor: pointer;">
            Print PDF
          </button>
          <button onclick="window.close()" style="padding: 10px 20px; margin-left: 10px; background: #666; color: white; border: none; border-radius: 5px; cursor: pointer;">
            Close
          </button>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    
    // Auto-open print dialog after content loads
    printWindow.onload = function() {
      setTimeout(() => {
        printWindow.print();
      }, 500);
    };
  };

  // Download comprehensive class report
  const downloadClassReport = async () => {
    try {
      setIsGeneratingReport(true);
      setReportProgress(5);
      setReportStatus('Initializing report engine...');
      
      await new Promise(resolve => setTimeout(resolve, 800));

      // 1. Sort students by roll number (CollegeNo)
      const sortedStudents = [...students].sort((a, b) => {
        const rollA = parseInt(a.rollNo || 0);
        const rollB = parseInt(b.rollNo || 0);
        return rollA - rollB;
      });

      if (sortedStudents.length === 0) {
        alert('No students found in the database');
        setIsGeneratingReport(false);
        return;
      }

      setReportStatus(`Fetching records for ${sortedStudents.length} students...`);
      setReportProgress(10);

      // 2. Data structure to hold attendance: { studentUid: { date: { period: status } } }
      const studentAttendanceMap = {};
      const allDates = new Set();
      const allPeriods = new Set();

      for (let i = 0; i < sortedStudents.length; i++) {
        const student = sortedStudents[i];
        
        if (i % 5 === 0 || i === sortedStudents.length - 1) {
          const progress = 10 + Math.round((i / sortedStudents.length) * 60);
          setReportProgress(progress);
          setReportStatus(`Analyzing data: ${student.fullName || student.name || 'Student'} (${i + 1}/${sortedStudents.length})...`);
          await new Promise(resolve => setTimeout(resolve, 10));
        }

        const studentAttendanceRef = ref(db, `attendance/${student.uid}`);
        const snapshot = await get(studentAttendanceRef);
        
        studentAttendanceMap[student.uid] = {};
        
        if (snapshot.exists()) {
          const data = snapshot.val();
          const attendanceArray = Array.isArray(data) ? data : Object.values(data);
          
          const yearStart = new Date(selectedYear, 0, 1);
          const yearEnd = new Date(selectedYear, 11, 31, 23, 59, 59);
          
          attendanceArray.forEach(record => {
            const recordDate = new Date(record.timestamp);
            if (recordDate >= yearStart && recordDate <= yearEnd) {
              const dateStr = recordDate.toLocaleDateString('en-GB'); // DD/MM/YYYY
              const period = record.periodNumber || record.period || 'Unknown';
              
              if (!studentAttendanceMap[student.uid][dateStr]) {
                studentAttendanceMap[student.uid][dateStr] = {};
              }
              
              // 1 for present, 0 for absent
              const status = (record.status === 'present' || record.status === 'P') ? 1 : 0;
              studentAttendanceMap[student.uid][dateStr][period] = status;
              
              allDates.add(dateStr);
              allPeriods.add(period);
            }
          });
        }
      }

      setReportStatus('Compiling register format by month...');
      setReportProgress(80);

      // 3. Sort dates and periods
      const sortedDates = Array.from(allDates).sort((a, b) => {
        const [dayA, monthA, yearA] = a.split('/').map(Number);
        const [dayB, monthB, yearB] = b.split('/').map(Number);
        return new Date(yearA, monthA - 1, dayA) - new Date(yearB, monthB - 1, dayB);
      });
      
      const sortedPeriods = Array.from(allPeriods).sort((a, b) => {
        const numA = parseInt(a) || 0;
        const numB = parseInt(b) || 0;
        return numA - numB;
      });

      // 4. Group dates by month
      const datesByMonth = {};
      sortedDates.forEach(date => {
        const [day, month, year] = date.split('/').map(Number);
        const monthName = new Date(year, month - 1, 1).toLocaleString('default', { month: 'long' });
        if (!datesByMonth[monthName]) datesByMonth[monthName] = [];
        datesByMonth[monthName].push(date);
      });

      const workbook = XLSX.utils.book_new();
      const firstStudent = sortedStudents[0] || {};
      const dept = firstStudent.department || 'N/A';
      const sec = firstStudent.section || 'N/A';
      const batch = firstStudent.yearOfStudy || firstStudent.year || 'N/A';

      // 5. Create a sheet for each month
      Object.entries(datesByMonth).forEach(([monthName, monthDates]) => {
        const rows = [];
        
        // Row 1: Spacer
        rows.push([]);

        // Row 2: Main Header
        const title = `Attendance Register - ${monthName} ${selectedYear} - Dept of ${dept} Sec ${sec} (${batch})`;
        const titleRow = [null, title, null, null, null, null];
        rows.push(titleRow);

        // Row 3: Column Headers
        const headerRow3 = [
          'Enrollment Number', 'Course', 'Degree', 'Name', 'Sec', 'CollegeNo.'
        ];
        
        monthDates.forEach(date => {
          titleRow.push(date);
          headerRow3.push('Total Attendance');
          sortedPeriods.forEach(p => {
            titleRow.push(null);
            headerRow3.push(`${p}${isNaN(p) ? '' : (p == 1 ? 'st' : p == 2 ? 'nd' : p == 3 ? 'rd' : 'th')} Period`);
          });
        });
        
        titleRow.push('Month Summary');
        titleRow.push(null);
        headerRow3.push('Present');
        headerRow3.push('%');

        rows.push(headerRow3);

        // 6. Add Student Data Rows
        sortedStudents.forEach(student => {
          const studentRow = [
            student.enrollmentNo || student.enrollmentNumber || 'N/A',
            student.department || 'N/A', // Mapping Course column to Department (e.g., CSE(AI))
            student.course || 'B.Tech',   // Mapping Degree column to Course field
            (student.fullName || student.name || 'Unknown').toUpperCase(),
            student.section || 'N/A',
            student.rollNo || 'N/A'
          ];

          let monthPresent = 0;
          let monthPossible = 0;

          monthDates.forEach(date => {
            const attendance = studentAttendanceMap[student.uid][date] || {};
            let dayPresent = 0;

            const periodValues = sortedPeriods.map(p => {
              const status = attendance[p];
              if (status !== undefined) {
                if (status === 1) {
                  dayPresent++;
                  monthPresent++;
                }
                monthPossible++;
                return status;
              }
              return '';
            });

            studentRow.push(dayPresent);
            studentRow.push(...periodValues);
          });

          studentRow.push(monthPresent);
          const percentage = monthPossible > 0 ? Math.round((monthPresent / monthPossible) * 100) : 0;
          studentRow.push(`${percentage}%`);

          rows.push(studentRow);
        });

        const worksheet = XLSX.utils.aoa_to_sheet(rows);
        
        // Apply Merges
        const merges = [];
        merges.push({ s: { r: 1, c: 1 }, e: { r: 1, c: 5 } }); // Title
        
        let currentCol = 6;
        monthDates.forEach(date => {
          const dateBlockSize = 1 + sortedPeriods.length;
          merges.push({ s: { r: 1, c: currentCol }, e: { r: 1, c: currentCol + dateBlockSize - 1 } });
          currentCol += dateBlockSize;
        });
        merges.push({ s: { r: 1, c: currentCol }, e: { r: 1, c: currentCol + 1 } }); // Summary

        worksheet['!merges'] = merges;

        // Set column widths
        const colWidths = [
          { wch: 20 }, { wch: 10 }, { wch: 10 }, { wch: 25 }, { wch: 8 }, { wch: 12 }
        ];
        for (let i = 6; i < headerRow3.length; i++) {
          colWidths.push({ wch: 10 });
        }
        worksheet['!cols'] = colWidths;

        XLSX.utils.book_append_sheet(workbook, worksheet, monthName);
      });

      // 7. Add a Cumulative Summary Sheet
      setReportStatus('Generating cumulative summary...');
      const summaryRows = [
        [],
        [null, `Cumulative Attendance Summary (${sortedDates.length > 0 ? `From ${sortedDates[0]} to ${sortedDates[sortedDates.length - 1]}` : `Upto ${new Date().toLocaleDateString('en-GB')}`}) - Dept of ${dept} Sec ${sec} (${batch})`],
        ['Enrollment Number', 'Name', 'CollegeNo.', 'Course', 'Degree', 'Total Classes', 'Present', 'Absent', 'Percentage (%)']
      ];

      sortedStudents.forEach(student => {
        let yearPresent = 0;
        let yearPossible = 0;

        sortedDates.forEach(date => {
          const attendance = studentAttendanceMap[student.uid][date] || {};
          Object.values(attendance).forEach(status => {
            yearPossible++;
            if (status === 1) yearPresent++;
          });
        });

        summaryRows.push([
          student.enrollmentNo || student.enrollmentNumber || 'N/A',
          (student.fullName || student.name || 'Unknown').toUpperCase(),
          student.rollNo || 'N/A',
          student.department || 'N/A', // Corrected mapping: Course -> Dept
          student.course || 'B.Tech',   // Corrected mapping: Degree -> Course
          yearPossible,
          yearPresent,
          yearPossible - yearPresent,
          yearPossible > 0 ? `${Math.round((yearPresent / yearPossible) * 100)}%` : '0%'
        ]);
      });

      const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
      // Merge title across all summary columns
      summarySheet['!merges'] = [{ s: { r: 1, c: 1 }, e: { r: 1, c: 8 } }];
      summarySheet['!cols'] = [
        { wch: 20 }, { wch: 25 }, { wch: 12 }, { wch: 15 }, { wch: 15 }, 
        { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 15 }
      ];
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Cumulative Summary');
      
      setReportProgress(95);
      setReportStatus('Finalizing Excel file...');
      await new Promise(resolve => setTimeout(resolve, 400));

      const fileName = `attendance_register_${dept}_${sec}_${selectedYear}.xlsx`;
      XLSX.writeFile(workbook, fileName);
      
      setReportStatus('Success! Download started.');
      setReportProgress(100);
      
      setTimeout(() => setIsGeneratingReport(false), 1500);
      
    } catch (error) {
      console.error('Error generating class report:', error);
      alert('Error generating class report. Please try again.');
      setIsGeneratingReport(false);
    }
  };

  const downloadIndividualAttendanceReport = async () => {
    try {
      if (!selectedStudent) {
        alert('Please select a student first');
        return;
      }

      setIsGeneratingReport(true);
      setReportProgress(10);
      setReportStatus('Fetching individual records...');
      
      // Artificial delay for smooth transition
      await new Promise(resolve => setTimeout(resolve, 800));

      const records = getStudentAttendanceForExport();
      if (records.length === 0) {
        alert('No attendance records found for this student');
        setIsGeneratingReport(false);
        return;
      }

      setReportStatus('Compiling datasets and generating workbook...');
      setReportProgress(50);
      await new Promise(resolve => setTimeout(resolve, 600));

      const student = students.find(s => s.uid === selectedStudent);
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.json_to_sheet(records);
      
      // Set column widths
      worksheet['!cols'] = [
        { wch: 25 }, { wch: 15 }, { wch: 30 }, { wch: 20 }, { wch: 12 }, 
        { wch: 15 }, { wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, 
        { wch: 12 }, { wch: 10 }, { wch: 20 }, { wch: 15 }, { wch: 12 }, 
        { wch: 15 }, { wch: 10 }, { wch: 30 }, { wch: 12 }, { wch: 25 }, 
        { wch: 15 }, { wch: 20 }
      ];

      XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance_Records');
      
      setReportStatus('Generating statistical analysis...');
      setReportProgress(80);
      await new Promise(resolve => setTimeout(resolve, 500));

      // Add analysis sheet
      const stats = getAttendanceStats();
      const analysisData = [{
        studentName: student?.fullName || student?.name || 'Unknown',
        studentId: selectedStudent,
        totalClasses: stats.total,
        presentCount: stats.present,
        absentCount: stats.absent,
        attendancePercentage: `${stats.percentage}%`,
        course: student?.department || 'N/A', // Mapping Course column to Department
        degree: student?.course || 'B.Tech',  // Mapping Degree column to Course field
        department: student?.department || 'N/A',
        semester: student?.yearSemester || student?.semester || 'N/A',
        section: student?.section || 'N/A',
        analysisDate: new Date().toLocaleDateString()
      }];

      const analysisSheet = XLSX.utils.json_to_sheet(analysisData);
      analysisSheet['!cols'] = [
        { wch: 25 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, 
        { wch: 20 }, { wch: 15 }, { wch: 20 }, { wch: 15 }, { wch: 10 }, { wch: 15 }
      ];
      
      XLSX.utils.book_append_sheet(workbook, analysisSheet, 'Analysis');
      
      setReportStatus('Finalizing report...');
      setReportProgress(95);
      await new Promise(resolve => setTimeout(resolve, 400));

      const fileName = `attendance_report_${student?.fullName || 'student'}_${selectedYear}.xlsx`;
      XLSX.writeFile(workbook, fileName);
      
      setReportStatus('Success! Download started.');
      setReportProgress(100);
      
      // Close modal after success
      setTimeout(() => {
        setIsGeneratingReport(false);
      }, 1500);
      
    } catch (error) {
      console.error('Error generating individual report:', error);
      alert('Error generating individual report. Please try again.');
      setIsGeneratingReport(false);
    }
  };

  // Get teacher name from Firebase teachers node
  const getTeacherName = async (teacherUid) => {
    try {
      if (!teacherUid) return 'N/A';
      
      const teacherRef = ref(db, `teachers/${teacherUid}`);
      const snapshot = await get(teacherRef);
      
      if (snapshot.exists()) {
        const teacherData = snapshot.val();
        return teacherData.profile?.name || teacherData.fullName || teacherData.name || 'Unknown Teacher';
      }
      
      return 'Unknown Teacher';
    } catch (error) {
      console.error('Error fetching teacher name:', error);
      return 'Unknown Teacher';
    }
  };

  // Generate class summary statistics
  const generateClassSummary = (students, records) => {
    return students.map(student => {
      const studentRecords = records.filter(r => r.studentId === student.uid);
      const present = studentRecords.filter(r => r.status === 'Present').length;
      const absent = studentRecords.filter(r => r.status === 'Absent').length;
      const total = studentRecords.length;
      const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
      
      return {
        studentName: student.fullName || student.name || 'Unknown',
        studentId: student.uid,
        totalRecords: total,
        present: present,
        absent: absent,
        attendancePercentage: `${percentage}%`,
        course: student.course || 'N/A',
        department: student.department || 'N/A',
        semester: student.yearSemester || student.semester || 'N/A' // Use correct field name
      };
    });
  };

  // Authentication functions (keeping existing authentication logic)
  const checkAuthentication = async () => {
    try {
      setAuthStep('checking');
      setAuthError('');
      setDeviceVerificationStatus('idle');
      setCanProceedToFingerprint(false);

      const authTokenStr = sessionStorage.getItem('attendanceArcadeAuth');
      if (!authTokenStr) {
        setAuthStep('denied');
        setAuthError('Access denied. This arcade can only be opened from the Teacher Dashboard.');
        return;
      }

      const authToken = JSON.parse(authTokenStr);

      if (Date.now() > authToken.expiresAt) {
        sessionStorage.removeItem('attendanceArcadeAuth');
        setAuthStep('denied');
        setAuthError('Access token expired. Please reopen from Teacher Dashboard.');
        return;
      }

      if (!authToken.teacherId) {
        setAuthStep('denied');
        setAuthError('Invalid authentication token. Please reopen from Teacher Dashboard.');
        return;
      }

      setAuthStep('device');
      setDeviceVerificationStatus('verifying');

      const currentDeviceFingerprint = await generateDeviceFingerprint();
      
      // Check for Trusted Device Bypass
      try {
        const teacherRef = ref(db, `teachers/${authToken.teacherId}`);
        const snapshot = await get(teacherRef);
        if (snapshot.exists()) {
          const teacherData = snapshot.val();
          if (teacherData.trustedDeviceId && teacherData.trustedDeviceId === currentDeviceFingerprint) {
            console.log('✅ Trusted device detected. Bypassing arcade security.');
            setIsAuthenticated(true);
            setAuthStep('authenticated');
            return;
          }
        }
      } catch (trustError) {
        console.error('Error checking trusted device:', trustError);
      }

      if (!authToken.teacherDeviceFingerprint || currentDeviceFingerprint !== authToken.teacherDeviceFingerprint) {
        setDeviceVerificationStatus('failed');
        setAuthStep('denied');
        setAuthError('Device verification failed. This arcade must be accessed from the device used for teacher login.');
        return;
      }

      const fpAvailable = await isFingerprintAvailable();
      setFingerprintAvailable(fpAvailable);

      if (!fpAvailable) {
        setDeviceVerificationStatus('success');
        setRemoteVerificationStatus('idle');
        setRemoteVerificationError('');
        setRemoteVerificationInfo('');
        setRemoteVerificationSession(null);
        setRemoteEmailStatus('idle');
        setRemoteEmailMessage('');
        setTeacherContactEmail('');
        setAuthStep('remote');
        return;
      }

      setDeviceVerificationStatus('success');
      setCanProceedToFingerprint(true);

    } catch (error) {
      console.error('Authentication check failed:', error);
      setDeviceVerificationStatus('failed');
      setAuthStep('denied');
      setAuthError('Authentication failed. Please try again.');
    }
  };

  const proceedToFingerprintVerification = () => {
    if (!fingerprintAvailable) {
      setAuthError('Fingerprint authentication is not available on this device.');
      return;
    }
    setAuthError('');
    setCanProceedToFingerprint(false);
    setAuthStep('fingerprint');
  };

  const handleFingerprintVerification = async () => {
    if (fingerprintStatus === 'verifying') return;

    setFingerprintStatus('verifying');
    setFingerprintMessage('Please place your finger on the sensor...');
    setAuthError('');

    try {
      const authTokenStr = sessionStorage.getItem('attendanceArcadeAuth');
      if (!authTokenStr) {
        throw new Error('Authentication session expired. Please reopen the arcade from the dashboard.');
      }

      let authToken;
      try {
        authToken = JSON.parse(authTokenStr);
      } catch {
        throw new Error('Invalid authentication token. Please reopen from Teacher Dashboard.');
      }

      if (!authToken.teacherId) {
        throw new Error('Invalid authentication token. Please reopen from Teacher Dashboard.');
      }

      const teacherRef = ref(db, 'teachers/' + authToken.teacherId);
      const teacherSnap = await get(teacherRef);

      if (!teacherSnap.exists()) {
        throw new Error('Teacher profile not found. Please complete your profile setup in the Teacher Dashboard first.');
      }

      const teacherData = teacherSnap.val();

      const fingerprintCredentialIds = [];
      if (teacherData.fingerprintCredentialId) {
        fingerprintCredentialIds.push(teacherData.fingerprintCredentialId);
      }
      if (teacherData.fingerprintCredentials && teacherData.fingerprintCredentials.length > 0) {
        teacherData.fingerprintCredentials.forEach(cred => {
          if (cred.credentialId) {
            fingerprintCredentialIds.push(cred.credentialId);
          }
        });
      }

      if (fingerprintCredentialIds.length === 0) {
        throw new Error('No fingerprint registered. Please enroll your biometric data first.');
      }

      await verifyFingerprint(fingerprintCredentialIds);

      setFingerprintStatus('success');
      setFingerprintMessage('Fingerprint verified successfully!');
      completeArcadeAuthentication();

      setTimeout(() => {
        setFingerprintMessage('');
        setFingerprintStatus('');
      }, 2000);

    } catch (error) {
      console.error('Fingerprint verification failed:', error);
      setFingerprintStatus('failed');
      setFingerprintMessage(error.message || 'Fingerprint verification failed');
      setAuthError(error.message || 'Fingerprint verification failed');
    }
  };

  const handlePasswordVerification = async (e) => {
    if (e) e.preventDefault();
    if (passwordStatus === 'verifying') return;
    if (!password) {
      setPasswordError('Please enter your password');
      return;
    }

    setPasswordStatus('verifying');
    setPasswordError('');

    try {
      const authTokenStr = sessionStorage.getItem('attendanceArcadeAuth');
      if (!authTokenStr) {
        throw new Error('Authentication session expired. Please reopen the arcade from the dashboard.');
      }

      let authToken;
      try {
        authToken = JSON.parse(authTokenStr);
      } catch {
        throw new Error('Invalid authentication token.');
      }

      // Get teacher data to get their email
      const teacherRef = ref(db, 'teachers/' + authToken.teacherId);
      const teacherSnap = await get(teacherRef);

      if (!teacherSnap.exists()) {
        throw new Error('Teacher profile not found.');
      }

      const teacherData = teacherSnap.val();
      const email = teacherData.email;

      if (!email) {
        throw new Error('Teacher email not found. Please complete your profile.');
      }

      // Verify password by signing in
      await signInWithEmailAndPassword(auth, email, password);

      setPasswordStatus('success');
      completeArcadeAuthentication();
    } catch (error) {
      console.error('Password verification failed:', error);
      setPasswordStatus('failed');
      setPasswordError(error.message || 'Invalid password. Please try again.');
    }
  };

  const switchToPasswordAuth = () => {
    setAuthStep('password');
    setPassword('');
    setPasswordError('');
    setPasswordStatus('idle');
  };

  const switchToFingerprintAuth = () => {
    setAuthStep('fingerprint');
    setFingerprintStatus('idle');
    setFingerprintMessage('');
  };

  const completeArcadeAuthentication = () => {
    setIsAuthenticated(true);
    setAuthStep('authenticated');
    sessionStorage.removeItem('attendanceArcadeAuth');
    stopRemoteVerificationListener();
  };

  const stopRemoteVerificationListener = () => {
    if (remoteVerificationListenerRef.current) {
      remoteVerificationListenerRef.current();
      remoteVerificationListenerRef.current = null;
    }
  };

  const startRemoteVerificationListener = (sessionId) => {
    stopRemoteVerificationListener();
    const sessionRef = ref(db, `remoteFingerprintSessions/${sessionId}`);
    const unsubscribe = onValue(sessionRef, (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.val();
      if (data.status === 'verified') {
        setRemoteVerificationStatus('verified');
        setRemoteVerificationInfo('Verified via mobile fingerprint. Launching arcade...');
        setRemoteVerificationSession(null);
        remove(sessionRef);
        completeArcadeAuthentication();
      } else if (data.status === 'failed') {
        setRemoteVerificationStatus('failed');
        setRemoteVerificationError(data.failureReason || 'Mobile verification failed. Please send a new link.');
      } else if (data.status === 'pending') {
        setRemoteVerificationStatus('pending');
      } else if (data.status === 'expired') {
        setRemoteVerificationStatus('failed');
        setRemoteVerificationError('Verification link expired. Please generate a new one.');
      }
    });
    remoteVerificationListenerRef.current = unsubscribe;
  };

  async function sendRemoteVerificationLink() {
    if (remoteVerificationStatus === 'sending' || remoteEmailStatus === 'sending') return;

    try {
      setRemoteVerificationStatus('sending');
      setRemoteVerificationError('');
      setRemoteVerificationInfo('');
      setRemoteEmailStatus('idle');
      setRemoteEmailMessage('');

      const authTokenStr = sessionStorage.getItem('attendanceArcadeAuth');
      if (!authTokenStr) {
        throw new Error('Authentication session expired. Please reopen the arcade from the dashboard.');
      }

      const authToken = JSON.parse(authTokenStr);

      if (!authToken.teacherId) {
        throw new Error('Invalid authentication token. Please reopen from Teacher Dashboard.');
      }

      const teacherRef = ref(db, 'teachers/' + authToken.teacherId);
      let teacherSnap = await get(teacherRef);

      if (!teacherSnap.exists()) {
        console.warn('Teacher record not found in database. Attempting to initialize... Teacher ID:', authToken.teacherId);

        try {
          await set(teacherRef, {
            uid: authToken.teacherId,
            email: auth.currentUser?.email || '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            deviceFingerprint: authToken.teacherDeviceFingerprint || ''
          });

          teacherSnap = await get(teacherRef);
          console.log('Teacher record initialized successfully');
        } catch (initError) {
          console.error('Failed to initialize teacher record:', initError);
          throw new Error('Unable to access teacher profile. Please log in through the Teacher Dashboard to complete your setup.');
        }
      }

      if (!teacherSnap.exists()) {
        throw new Error('Teacher profile not found.');
      }

      const teacherData = teacherSnap.val();
      const hasFingerprints = (teacherData.fingerprintCredentials && teacherData.fingerprintCredentials.length > 0) ||
                              !!teacherData.fingerprintCredentialId;
      if (!hasFingerprints) {
        throw new Error('No fingerprint credential registered. Please enroll biometrics first.');
      }

      const teacherEmail = teacherData.email || teacherData.contactEmail || '';
      if (!teacherEmail) {
        throw new Error('No email address linked to this teacher account.');
      }
      setTeacherContactEmail(teacherEmail);

      const sessionRef = push(ref(db, 'remoteFingerprintSessions'));
      const sessionId = sessionRef.key;
      const handshakeCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const expiresAt = Date.now() + (5 * 60 * 1000);
      const verificationLink = `${window.location.origin}#attendance-arcade?remoteSessionId=${sessionId}&code=${handshakeCode}`;

      let fingerprintCredentialId = teacherData.fingerprintCredentialId;
      if (!fingerprintCredentialId && teacherData.fingerprintCredentials && teacherData.fingerprintCredentials.length > 0) {
        fingerprintCredentialId = teacherData.fingerprintCredentials[0].credentialId;
      }

      await set(sessionRef, {
        teacherId: authToken.teacherId,
        fingerprintCredentialId: fingerprintCredentialId,
        status: 'pending',
        createdAt: Date.now(),
        expiresAt,
        handshakeCode,
        teacherName: teacherData.fullName || teacherData.name || '',
        teacherEmail: teacherEmail,
        teacherDeviceId: teacherData.deviceId || ''
      });

      setRemoteVerificationSession({
        id: sessionId,
        link: verificationLink,
        code: handshakeCode,
        expiresAt
      });
      setAuthError('');
      setRemoteVerificationStatus('link_sent');
      setRemoteVerificationInfo('Secure link generated. Waiting for phone verification.');
      startRemoteVerificationListener(sessionId);

      setRemoteEmailStatus('sending');
      const emailResult = await sendRemoteVerificationEmail({
        email: teacherEmail,
        link: verificationLink,
        code: handshakeCode,
        expiresAt,
        teacherName: teacherData.fullName || teacherData.name || 'Teacher'
      });

      if (emailResult.success) {
        setRemoteEmailStatus('sent');
        setRemoteEmailMessage(`Secure link sent to ${teacherEmail}. Check your inbox to continue.`);
      } else {
        setRemoteEmailStatus('failed');
        setRemoteEmailMessage(emailResult.message || 'Failed to send email.');
      }
    } catch (error) {
      console.error('Remote verification setup failed:', error);
      setRemoteVerificationStatus('failed');
      setRemoteVerificationError(error.message || 'Failed to generate mobile verification link.');
      setRemoteEmailStatus('failed');
      setRemoteEmailMessage(error.message || 'Unable to send verification email.');
    }
  }

  const copyRemoteVerificationLink = async () => {
    if (!remoteVerificationSession?.link || !navigator.clipboard) {
      setRemoteVerificationError('Clipboard not available. Please copy the link manually.');
      return;
    }
    try {
      await navigator.clipboard.writeText(remoteVerificationSession.link);
      setRemoteVerificationInfo('Link copied to clipboard. Send it to your phone to continue.');
    } catch (error) {
      console.error('Copy failed:', error);
      setRemoteVerificationError('Unable to copy link. Please copy it manually.');
    }
  };

  const loadMobileVerificationSession = async (sessionId, code) => {
    setMobileVerificationStatus('loading');
    setMobileVerificationError('');
    try {
      const sessionRef = ref(db, `remoteFingerprintSessions/${sessionId}`);
      const snapshot = await get(sessionRef);
      if (!snapshot.exists()) {
        setMobileVerificationStatus('failed');
        setMobileVerificationError('Verification session not found.');
        return;
      }

      const sessionData = snapshot.val();
      if (sessionData.handshakeCode !== code) {
        setMobileVerificationStatus('failed');
        setMobileVerificationError('Invalid verification link.');
        return;
      }

      if (sessionData.expiresAt && Date.now() > sessionData.expiresAt) {
        await update(sessionRef, { status: 'expired', lastUpdatedAt: Date.now() });
        setMobileVerificationStatus('expired');
        setMobileVerificationError('Link has expired. Request a new link from your desktop.');
        return;
      }

      setMobileSessionData({ id: sessionId, ...sessionData });
      setMobileVerificationStatus('ready');
    } catch (error) {
      console.error('Failed to load verification session:', error);
      setMobileVerificationStatus('failed');
      setMobileVerificationError(error.message || 'Unable to load verification session.');
    }
  };

  const handleMobileFingerprintVerification = async () => {
    if (mobileFingerprintStatus === 'verifying' || !mobileSessionData) return;

    setMobileFingerprintStatus('verifying');
    setMobileFingerprintMessage('Touch the fingerprint sensor on your phone.');
    try {
      await verifyFingerprint();
      await update(ref(db, `remoteFingerprintSessions/${mobileSessionData.id}`), {
        status: 'verified',
        verifiedAt: Date.now(),
        lastUpdatedAt: Date.now()
      });
      setMobileFingerprintStatus('success');
      setMobileFingerprintMessage('Verification successful. You can return to your desktop.');
      setMobileVerificationStatus('success');
    } catch (error) {
      console.error('Mobile fingerprint verification failed:', error);
      setMobileFingerprintStatus('failed');
      setMobileFingerprintMessage(error.message || 'Verification failed. Try again.');
      await update(ref(db, `remoteFingerprintSessions/${mobileSessionData.id}`), {
        status: 'failed',
        failureReason: error.message || 'Fingerprint verification failed',
        lastUpdatedAt: Date.now()
      });
    }
  };

  const openShareSheetForRemoteLink = async () => {
    if (!remoteVerificationSession?.link) return;
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: 'Attendance Arcade Verification',
        text: 'Use this secure link on your phone to verify with fingerprint.',
        url: remoteVerificationSession.link
      });
    } catch (error) {
      console.warn('Share cancelled or not available:', error);
    }
  };

  const switchToRemoteVerification = () => {
    setRemoteVerificationError('');
    setRemoteVerificationInfo('');
    setRemoteEmailStatus('idle');
    setRemoteEmailMessage('');
    setTeacherContactEmail('');
    if (!remoteVerificationSession) {
      setRemoteVerificationStatus('idle');
    }
    setRemoteVerificationSession(null);
    setAuthStep('remote');
  };

  if (mobileVerificationMode) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Award className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold mb-2">Mobile Fingerprint Verification</h1>
            <p className="text-white/70 text-sm">Use your phone biometric sensor to unlock the Attendance Arcade on your desktop.</p>
          </div>

          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
            {mobileVerificationStatus === 'loading' && (
              <div className="text-center">
                <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <h3 className="text-lg font-semibold mb-2">Loading Secure Session</h3>
                <p className="text-white/70 text-sm">Please wait while we prepare your verification session...</p>
              </div>
            )}

            {mobileVerificationStatus === 'ready' && (
              <div>
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 mb-6">
                  <p className="text-sm text-white/60">Session Code</p>
                  <p className="text-2xl font-mono text-white tracking-widest mt-1">{mobileVerificationParams.code}</p>
                  <p className="text-xs text-white/50 mt-2">Ensure this code matches the one displayed on your desktop.</p>
                </div>

                <button
                  onClick={handleMobileFingerprintVerification}
                  disabled={mobileFingerprintStatus === 'verifying'}
                  className={`w-full py-4 rounded-xl font-semibold flex items-center justify-center space-x-2 transition-all duration-300 ${
                    mobileFingerprintStatus === 'verifying'
                      ? 'bg-white/10 text-white/70'
                      : 'bg-gradient-to-r from-blue-500 to-purple-500 text-white hover:from-blue-600 hover:to-purple-600 shadow-lg'
                  }`}
                >
                  {mobileFingerprintStatus === 'verifying' ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Fingerprint className="w-5 h-5" />
                  )}
                  <span>{mobileFingerprintStatus === 'verifying' ? 'Verifying...' : 'Verify Fingerprint'}</span>
                </button>

                {mobileFingerprintMessage && (
                  <div className={`mt-4 p-3 rounded-lg text-sm font-medium ${
                    mobileFingerprintStatus === 'success'
                      ? 'bg-green-500/10 text-green-200 border border-green-500/30'
                      : mobileFingerprintStatus === 'failed'
                        ? 'bg-red-500/10 text-red-200 border border-red-500/30'
                        : 'bg-blue-500/10 text-blue-100 border border-blue-500/30'
                  }`}>
                    {mobileFingerprintMessage}
                  </div>
                )}
              </div>
            )}

            {mobileVerificationStatus === 'success' && (
              <div className="text-center">
                <div className="w-16 h-16 bg-green-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-lg font-semibold mb-2 text-green-200">Verification Complete</h3>
                <p className="text-white/70 text-sm">Return to your desktop browser to continue to the Attendance Arcade.</p>
              </div>
            )}

            {(mobileVerificationStatus === 'failed' || mobileVerificationStatus === 'expired') && (
              <div className="text-center">
                <div className="w-16 h-16 bg-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <X className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-lg font-semibold mb-2 text-red-300">{mobileVerificationStatus === 'expired' ? 'Link Expired' : 'Verification Unavailable'}</h3>
                <p className="text-white/70 text-sm">{mobileVerificationError || 'This verification link is no longer valid. Request a new one from your desktop.'}</p>
              </div>
            )}

            {mobileVerificationStatus === 'failed' && !mobileVerificationError && (
              <p className="text-center text-xs text-white/60 mt-4">Something went wrong. Request a new verification link from your desktop.</p>
            )}
          </div>

          <p className="text-center text-xs text-white/60 mt-6">Need help? Re-open the Attendance Arcade from your desktop to generate a fresh link.</p>
        </div>
      </div>
    );
  }

  // Show authentication screen if not authenticated
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-r from-purple-500 to-pink-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Award className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold mb-2">Attendance Arcade Access</h1>
            <p className="text-white/70">Secure authentication required</p>
          </div>

          {/* Authentication Steps */}
          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
            {authStep === 'checking' && (
              <div className="text-center">
                <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <h3 className="text-lg font-semibold mb-2">Verifying Access</h3>
                <p className="text-white/70 text-sm">Checking authentication token...</p>
              </div>
            )}

            {authStep === 'device' && (
              <div className="text-center">
                <div className="relative w-24 h-24 mx-auto mb-6">
                  <div className="absolute inset-0 rounded-full border-4 border-blue-500/30 animate-ping"></div>
                  <div className="absolute inset-3 rounded-full border-4 border-purple-500 border-t-transparent animate-spin"></div>
                  <div className="absolute inset-6 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 flex items-center justify-center">
                    <Award className="w-8 h-8 text-white" />
                  </div>
                </div>
                <h3 className="text-lg font-semibold mb-2">Device Verification</h3>
                <p className="text-white/70 text-sm mb-4">Confirming that this device is registered for teacher access</p>
                <div
                  className={`p-3 rounded-xl text-sm font-medium border ${
                    deviceVerificationStatus === 'success'
                      ? 'bg-green-500/10 border-green-500/30 text-green-200'
                      : deviceVerificationStatus === 'failed'
                        ? 'bg-red-500/10 border-red-500/30 text-red-200'
                        : 'bg-blue-500/10 border-blue-500/30 text-blue-100'
                  }`}
                >
                  {deviceVerificationStatus === 'success' && 'Device verified. Preparing biometric authentication...'}
                  {deviceVerificationStatus === 'failed' && 'Device verification failed. Please reopen from the registered device.'}
                  {deviceVerificationStatus === 'verifying' && 'Validating registered hardware fingerprint...'}
                  {deviceVerificationStatus === 'idle' && 'Initializing device verification...'}
                </div>

                {deviceVerificationStatus === 'success' && canProceedToFingerprint && (
                  <button
                    onClick={proceedToFingerprintVerification}
                    className="w-full mt-6 py-3 px-6 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-500 transition-all duration-300"
                  >
                    Continue to Biometric Verification
                  </button>
                )}
              </div>
            )}

            {authStep === 'remote' && (
              <div>
                <div className="text-center mb-6">
                  <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-indigo-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <Smartphone className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">Verify on Your Phone</h3>
                  <p className="text-white/70 text-sm">No fingerprint sensor detected on this device. We automatically email a secure link to your registered address using your verified device ID.</p>
                  <p className="text-xs text-white/50 mt-2">Email: {teacherContactEmail || 'Registered teacher email on file'}</p>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      label: 'Step 1 • Device verification',
                      status: deviceVerificationStatus === 'success' ? 'done' : deviceVerificationStatus === 'verifying' ? 'active' : deviceVerificationStatus === 'failed' ? 'failed' : 'pending',
                      description: 'Confirming registered hardware fingerprint'
                    },
                    {
                      label: 'Step 2 • Emailing registered address',
                      status: remoteEmailStatus === 'sent' ? 'done' : remoteEmailStatus === 'sending' ? 'active' : remoteEmailStatus === 'failed' ? 'failed' : 'pending',
                      description: 'Secure verification link sent automatically'
                    },
                    {
                      label: 'Step 3 • Phone fingerprint approval',
                      status: remoteVerificationStatus === 'verified'
                        ? 'done'
                        : (remoteVerificationStatus === 'pending' || remoteVerificationStatus === 'link_sent')
                          ? 'active'
                          : remoteVerificationStatus === 'failed'
                            ? 'failed'
                            : 'pending',
                      description: 'Approve on your trusted phone to continue'
                    }
                  ].map((step) => {
                    const borderClass = step.status === 'done'
                      ? 'border-green-400/40 bg-green-500/5'
                      : step.status === 'active'
                        ? 'border-blue-400/40 bg-blue-500/5'
                        : step.status === 'failed'
                          ? 'border-red-400/40 bg-red-500/5'
                          : 'border-white/10 bg-white/5';
                    const dotClass = step.status === 'done'
                      ? 'bg-green-400'
                      : step.status === 'active'
                        ? 'bg-blue-400'
                        : step.status === 'failed'
                          ? 'bg-red-400'
                          : 'bg-white/20';
                    return (
                      <div key={step.label} className={`flex items-start space-x-3 p-3 rounded-xl border ${borderClass}`}>
                        <div className={`w-3 h-3 rounded-full mt-1 ${dotClass}`}></div>
                        <div>
                          <p className="text-sm font-semibold text-white">{step.label}</p>
                          <p className="text-xs text-white/60">{step.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={sendRemoteVerificationLink}
                  disabled={remoteVerificationStatus === 'sending' || remoteEmailStatus === 'sending'}
                  className={`w-full mt-6 py-3 px-6 rounded-xl font-semibold flex items-center justify-center space-x-2 transition-all duration-300 ${
                    remoteVerificationStatus === 'sending' || remoteEmailStatus === 'sending'
                      ? 'bg-white/10 text-white/70'
                      : 'bg-gradient-to-r from-blue-500 to-purple-500 text-white hover:from-blue-600 hover:to-purple-600 shadow-lg'
                  }`}
                >
                  {remoteVerificationStatus === 'sending' || remoteEmailStatus === 'sending' ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  <span>{remoteVerificationStatus === 'sending' || remoteEmailStatus === 'sending' ? 'Sending secure email...' : 'Resend link via email'}</span>
                </button>

                {remoteEmailMessage && (
                  <div className={`mt-3 p-3 rounded-lg text-xs font-semibold ${
                    remoteEmailStatus === 'failed'
                      ? 'bg-red-500/10 text-red-200 border border-red-500/30'
                      : 'bg-emerald-500/10 text-emerald-200 border border-emerald-500/30'
                  }`}>
                    {remoteEmailMessage}
                  </div>
                )}

                <div className="mt-4 p-3 rounded-lg text-sm font-medium bg-white/5 border border-white/10">
                  {remoteVerificationStatus === 'idle' && 'Preparing your secure verification session...'}
                  {remoteVerificationStatus === 'link_sent' && 'Email sent. Open the link on your phone and complete fingerprint verification.'}
                  {remoteVerificationStatus === 'pending' && 'Waiting for phone fingerprint confirmation...'}
                  {remoteVerificationStatus === 'verified' && 'Phone verification complete. Redirecting you automatically.'}
                  {remoteVerificationStatus === 'failed' && (remoteVerificationError || 'Something went wrong. Try sending a new link.')}
                </div>

                {remoteVerificationError && remoteVerificationStatus !== 'failed' && (
                  <p className="text-xs text-red-300 mt-2">{remoteVerificationError}</p>
                )}

                {remoteVerificationSession && (
                  <div className="mt-4 space-y-4">
                    <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                      <p className="text-xs text-white/60 mb-2">Backup link (optional)</p>
                      <div className="flex items-center space-x-2 bg-black/30 rounded-lg px-3 py-2 text-xs">
                        <span className="truncate">{remoteVerificationSession.link}</span>
                        <button onClick={copyRemoteVerificationLink} className="text-blue-200 text-xs font-semibold">Copy</button>
                      </div>
                      <p className="text-[11px] text-white/40 mt-2">Session code: <span className="font-mono tracking-wider text-white/80">{remoteVerificationSession.code}</span> · Expires in 5 minutes</p>
                      <div className="flex space-x-2 mt-3">
                        <button
                          onClick={copyRemoteVerificationLink}
                          className="flex-1 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20"
                        >
                          Copy backup link
                        </button>
                        <button
                          onClick={openShareSheetForRemoteLink}
                          disabled={!canShareRemoteLink}
                          className={`flex-1 py-2 rounded-lg text-xs font-semibold ${canShareRemoteLink ? 'bg-white/10 hover:bg-white/20' : 'bg-white/5 text-white/40 cursor-not-allowed'}`}
                        >
                          Share
                        </button>
                      </div>
                    </div>

                    {remoteVerificationInfo && (
                      <div className="p-3 rounded-lg text-xs font-semibold bg-blue-500/10 border border-blue-500/30 text-blue-100">
                        {remoteVerificationInfo}
                      </div>
                    )}
                  </div>
                )}

                <button
                  onClick={proceedToFingerprintVerification}
                  className="w-full mt-6 py-3 px-6 rounded-xl font-semibold text-white/70 hover:text-white border border-white/20"
                >
                  Try Desktop Fingerprint Instead
                </button>
              </div>
            )}

            {authStep === 'fingerprint' && (
              <div className="text-center">
                <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Fingerprint className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-lg font-semibold mb-2">Fingerprint Verification</h3>
                <p className="text-white/70 text-sm mb-6">Please verify your identity to access the arcade</p>

                <button
                  onClick={handleFingerprintVerification}
                  disabled={fingerprintStatus === 'verifying'}
                  className={`w-full p-4 rounded-xl border-2 flex items-center justify-center transition-all duration-300 ${
                    fingerprintStatus === 'verifying'
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-100 bg-white hover:border-violet-200 shadow-sm hover:shadow-md'
                  }`}
                >
                  <div className={`p-2 rounded-lg mr-3 transition-colors ${
                    fingerprintStatus === 'verifying' ? 'bg-blue-200 text-blue-700' : 'bg-violet-50 text-violet-600'
                  }`}>
                    {fingerprintStatus === 'verifying' ? (
                      <div className="w-5 h-5 border-2 border-violet-600 border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <Fingerprint size={20} />
                    )}
                  </div>
                  <div className="text-left flex-1">
                    <h4 className="font-bold text-gray-800">
                      {fingerprintStatus === 'verifying' ? 'Verifying...' : 'Verify Fingerprint'}
                    </h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {fingerprintStatus === 'verifying' ? 'Please wait...' : 'Tap to scan'}
                    </p>
                  </div>
                  {fingerprintStatus === 'success' && <CheckCircle className="text-emerald-600" />}
                </button>

                {fingerprintMessage && (
                  <div className={`p-3 rounded-lg text-sm font-medium mt-4 ${
                    fingerprintStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                    fingerprintStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                    'bg-blue-50 text-blue-800 border border-blue-200'
                  }`}>
                    {fingerprintMessage}
                  </div>
                )}

                <div className="flex flex-col gap-3 mt-4">
                  <button
                    onClick={switchToRemoteVerification}
                    className="text-xs font-semibold text-blue-100 hover:text-white underline-offset-4"
                  >
                    Use phone verification instead
                  </button>
                  <button
                    onClick={switchToPasswordAuth}
                    className="text-xs font-semibold text-blue-100 hover:text-white underline-offset-4"
                  >
                    Use password verification instead
                  </button>
                </div>
              </div>
            )}

            {authStep === 'password' && (
              <div className="text-center">
                <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Shield className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-lg font-semibold mb-2">Password Verification</h3>
                <p className="text-white/70 text-sm mb-6">Enter your account password to proceed</p>

                <form onSubmit={handlePasswordVerification} className="space-y-4">
                  <div className="relative">
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                      autoFocus
                    />
                  </div>

                  {passwordError && (
                    <div className="p-3 rounded-lg text-xs font-medium bg-red-500/10 border border-red-500/30 text-red-200">
                      {passwordError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={passwordStatus === 'verifying'}
                    className="w-full py-3 px-6 rounded-xl font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 shadow-lg shadow-blue-500/25"
                  >
                    {passwordStatus === 'verifying' ? (
                      <div className="flex items-center justify-center">
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                        Verifying...
                      </div>
                    ) : (
                      'Verify Password'
                    )}
                  </button>
                </form>

                <div className="flex flex-col gap-3 mt-4">
                  <button
                    onClick={switchToFingerprintAuth}
                    className="text-xs font-semibold text-blue-100 hover:text-white underline-offset-4"
                  >
                    Back to fingerprint
                  </button>
                </div>
              </div>
            )}

            {authStep === 'denied' && (
              <div className="text-center">
                <div className="w-16 h-16 bg-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <X className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-lg font-semibold mb-2 text-red-400">Access Denied</h3>
                <p className="text-white/70 text-sm mb-6">{authError}</p>
                <button
                  onClick={() => window.close()}
                  className="w-full py-3 px-6 rounded-xl font-semibold text-white bg-red-600 hover:bg-red-700 transition-all duration-300"
                >
                  Close Window
                </button>
              </div>
            )}
          </div>

          {/* Security Notice */}
          <div className="mt-6 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl">
            <div className="flex items-center mb-2">
              <Shield size={16} className="text-yellow-400 mr-2" />
              <span className="text-sm font-semibold text-yellow-400">Security Notice</span>
            </div>
            <p className="text-xs text-yellow-200">
              This arcade is secured with advanced authentication. Access is only granted to authorized teachers from the main dashboard.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const attendanceStats = getAttendanceStats();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900 text-white overflow-y-auto overflow-x-hidden">
      {/* Report Progress Modal */}
      {isGeneratingReport && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" />
          <div className="relative bg-white/10 border border-white/20 rounded-3xl p-8 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="flex flex-col items-center text-center">
              <div className="w-20 h-20 mb-6 relative">
                <div className="absolute inset-0 border-4 border-purple-500/20 rounded-full" />
                <div 
                  className="absolute inset-0 border-4 border-purple-500 rounded-full border-t-transparent animate-spin" 
                  style={{ animationDuration: '2s' }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <FileSpreadsheet className="w-8 h-8 text-purple-400" />
                </div>
              </div>
              
              <h3 className="text-xl font-bold text-white mb-2">Generating Report</h3>
              <p className="text-white/60 text-sm mb-8 min-h-[40px] italic">
                {reportStatus}
              </p>
              
              <div className="w-full bg-white/10 rounded-full h-3 mb-4 overflow-hidden shadow-inner border border-white/5">
                <div 
                  className="h-full bg-gradient-to-r from-purple-500 via-indigo-500 to-purple-500 rounded-full transition-all duration-500 ease-out relative"
                  style={{ width: `${reportProgress}%` }}
                >
                  <div className="absolute inset-0 bg-white/20 animate-pulse" />
                </div>
              </div>
              
              <div className="flex justify-between w-full px-1">
                <span className="text-xs font-medium text-white/40 uppercase tracking-wider">Progress</span>
                <span className="text-xs font-bold text-purple-400">{reportProgress}%</span>
              </div>
              
              <div className="mt-8 pt-6 border-t border-white/10 w-full">
                <div className="flex items-center justify-center space-x-2">
                  <Sparkles className="w-4 h-4 text-yellow-400 animate-pulse" />
                  <span className="text-xs text-white/50 font-medium">Please do not close the dashboard</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Marking Progress Modal */}
      {isMarking && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" />
          <div className="relative bg-white/10 border border-white/20 rounded-3xl p-8 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="flex flex-col items-center text-center">
              <div className="w-20 h-20 mb-6 relative">
                <div className="absolute inset-0 border-4 border-green-500/20 rounded-full" />
                <div 
                  className="absolute inset-0 border-4 border-green-500 rounded-full border-t-transparent animate-spin" 
                  style={{ animationDuration: '1.5s' }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Zap className="w-8 h-8 text-green-400" />
                </div>
              </div>
              
              <h3 className="text-xl font-bold text-white mb-2">Marking Attendance</h3>
              <p className="text-white/60 text-sm mb-8 min-h-[40px] italic">
                {markingStatus}
              </p>
              
              <div className="w-full bg-white/10 rounded-full h-3 mb-4 overflow-hidden shadow-inner border border-white/5">
                <div 
                  className="h-full bg-gradient-to-r from-green-500 via-emerald-500 to-green-500 rounded-full transition-all duration-500 ease-out relative"
                  style={{ width: `${markingProgress}%` }}
                >
                  <div className="absolute inset-0 bg-white/20 animate-pulse" />
                </div>
              </div>
              
              <div className="flex justify-between w-full px-1">
                <span className="text-xs font-medium text-white/40 uppercase tracking-wider">Progress</span>
                <span className="text-xs font-bold text-green-400">{markingProgress}%</span>
              </div>
              
              <div className="mt-8 pt-6 border-t border-white/10 w-full">
                <div className="flex items-center justify-center space-x-2">
                  <Shield className="w-4 h-4 text-blue-400 animate-pulse" />
                  <span className="text-xs text-white/50 font-medium">Updating secure records...</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Animated Background */}
      <div className="absolute inset-0">
        <div className="absolute top-0 left-0 w-96 h-96 bg-purple-500 rounded-full filter blur-[120px] opacity-20 animate-pulse"></div>
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-blue-500 rounded-full filter blur-[120px] opacity-20 animate-pulse"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-indigo-500 rounded-full filter blur-[100px] opacity-10 animate-ping"></div>
      </div>

      {/* Header */}
      <div className="relative z-10 p-6 border-b border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-xl flex items-center justify-center">
              <CalendarIcon className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Attendance Arcade Dashboard</h1>
              <p className="text-sm text-white/70">Year-long attendance calendar view</p>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-right">
              <div className="text-sm font-medium">{currentTime.toLocaleDateString()}</div>
              <div className="text-xs text-white/60">{currentTime.toLocaleTimeString('en-US', { hour12: false })}</div>
            </div>
            <button
              onClick={() => window.close()}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="relative z-30 p-6 border-b border-white/10">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Year Navigation (Left) */}
          <div className="flex items-center space-x-4 order-2 md:order-1">
            <button
              onClick={() => setSelectedYear(selectedYear - 1)}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="text-center min-w-[80px]">
              <h2 className="text-2xl font-bold">{selectedYear}</h2>
              <p className="text-[10px] text-white/40 uppercase tracking-tighter">Academic Year</p>
            </div>
            <button
              onClick={() => setSelectedYear(selectedYear + 1)}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Student Selection with Advanced Search & Filters (Center) */}
          <div className="flex-1 flex justify-center order-1 md:order-2 w-full">
            <div className="relative student-search-container w-full max-w-xl">
              <div className="flex flex-col items-center">
                <div className="flex items-center space-x-3 mb-2">
                  <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center border border-purple-500/30">
                    <Users className="w-4 h-4 text-purple-400" />
                  </div>
                  <span className="text-sm font-bold text-white/90">Find Students</span>
                </div>
                
                {/* Search Input */}
                <div className="relative w-full group">
                  <input
                    type="text"
                    placeholder="Search name, email, enrollment, section..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => setShowStudentDropdown(true)}
                    className="w-full bg-white/5 hover:bg-white/10 focus:bg-white/10 border border-white/10 hover:border-purple-500/50 focus:border-purple-500 rounded-2xl px-5 py-3 pr-12 text-white placeholder-white/30 focus:outline-none focus:ring-4 focus:ring-purple-500/10 transition-all duration-300 text-center text-lg shadow-2xl"
                    disabled={loading}
                  />
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`absolute right-3 top-1/2 transform -translate-y-1/2 p-2 rounded-xl transition-all duration-300 ${
                      showFilters ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/50' : 'text-white/40 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <SlidersHorizontal className="w-5 h-5" />
                  </button>
                </div>

                {/* Selected Student Display */}
                {selectedStudents.length > 0 && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2 max-w-full">
                    {selectedStudents.map(id => {
                      const student = students.find(s => s.uid === id);
                      if (!student) return null;
                      return (
                        <div key={id} className="bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/30 rounded-xl px-3 py-1.5 flex items-center space-x-2 animate-in fade-in zoom-in-95 duration-300 group">
                          <span className="text-xs font-medium text-purple-200">
                            {student.fullName || student.name || 'Unknown'}
                          </span>
                          <button
                            onClick={() => {
                              setSelectedStudents(selectedStudents.filter(sid => sid !== id));
                              if (selectedStudent === id) {
                                const remaining = selectedStudents.filter(sid => sid !== id);
                                setSelectedStudent(remaining.length > 0 ? remaining[remaining.length - 1] : '');
                              }
                            }}
                            className="text-purple-400 hover:text-white transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                    {selectedStudents.length > 1 && (
                      <button
                        onClick={() => {
                          setSelectedStudents([]);
                          setSelectedStudent('');
                        }}
                        className="text-xs font-bold text-red-400 hover:text-red-300 px-3 py-1.5 border border-red-500/30 rounded-xl bg-red-500/10 hover:bg-red-500/20 transition-all duration-300"
                      >
                        Clear {selectedStudents.length}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Advanced Filters Panel - Adjust position for centered search */}
              {showFilters && (
                <div className="absolute top-full left-1/2 transform -translate-x-1/2 mt-4 bg-slate-900/95 backdrop-blur-2xl rounded-2xl border border-white/10 p-5 min-w-[500px] z-[70] filters-container shadow-2xl animate-in slide-in-from-top-2 duration-300">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-2">
                      <SlidersHorizontal className="w-4 h-4 text-purple-400" />
                      <h4 className="text-sm font-bold text-white">Filter Search</h4>
                    </div>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() => setPresentTodayOnly(!presentTodayOnly)}
                        className={`flex items-center space-x-2 px-3 py-1.5 rounded-lg border transition-all text-[10px] font-bold uppercase tracking-wider ${
                          presentTodayOnly 
                            ? 'bg-green-500/20 border-green-500/50 text-green-400' 
                            : 'bg-white/5 border-white/10 text-white/40 hover:bg-white/10'
                        }`}
                      >
                        <CheckCircle className={`w-3.5 h-3.5 ${presentTodayOnly ? 'text-green-400' : 'text-white/20'}`} />
                        <span>Present Today</span>
                      </button>
                      <button
                        onClick={clearFilters}
                        className="text-xs font-semibold text-purple-400 hover:text-purple-300 transition-colors"
                      >
                        Reset All
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-white/40 uppercase ml-1">Course</label>
                      <select
                        value={filters.course}
                        onChange={(e) => setFilters({...filters, course: e.target.value})}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                      >
                        <option value="" className="bg-slate-900">All Courses</option>
                        {getFilterOptions('course').map(course => (
                          <option key={course} value={course} className="bg-slate-900">{course}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-white/40 uppercase ml-1">Stream</label>
                      <select
                        value={filters.stream}
                        onChange={(e) => setFilters({...filters, stream: e.target.value})}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                      >
                        <option value="" className="bg-slate-900">All Streams</option>
                        {getFilterOptions('stream').map(stream => (
                          <option key={stream} value={stream} className="bg-slate-900">{stream}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-white/40 uppercase ml-1">Semester</label>
                      <select
                        value={filters.semester}
                        onChange={(e) => setFilters({...filters, semester: e.target.value})}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                      >
                        <option value="" className="bg-slate-900">All Semesters</option>
                        {getFilterOptions('semester').map(semester => (
                          <option key={semester} value={semester} className="bg-slate-900">{semester}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-white/40 uppercase ml-1">Section</label>
                      <select
                        value={filters.section}
                        onChange={(e) => setFilters({...filters, section: e.target.value})}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                      >
                        <option value="" className="bg-slate-900">All Sections</option>
                        {getFilterOptions('section').map(section => (
                          <option key={section} value={section} className="bg-slate-900">{section}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-white/40 uppercase ml-1">Year</label>
                      <select
                        value={filters.year}
                        onChange={(e) => setFilters({...filters, year: e.target.value})}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                      >
                        <option value="" className="bg-slate-900">All Years</option>
                        {getFilterOptions('year').map(year => (
                          <option key={year} value={year} className="bg-slate-900">{year}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-white/40 uppercase ml-1">Department</label>
                      <select
                        value={filters.department}
                        onChange={(e) => setFilters({...filters, department: e.target.value})}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                      >
                        <option value="" className="bg-slate-900">All Departments</option>
                        {getFilterOptions('department').map(dept => (
                          <option key={dept} value={dept} className="bg-slate-900">{dept}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-white/5">
                    <label className="text-[10px] font-bold text-white/40 uppercase ml-1 block mb-1">Enrollment ID</label>
                    <input
                      type="text"
                      placeholder="Search by specific ID..."
                      value={filters.enrollmentNumber}
                      onChange={(e) => setFilters({...filters, enrollmentNumber: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>
              )}

              {/* Student Dropdown - Centered */}
              {showStudentDropdown && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-slate-900/95 backdrop-blur-2xl rounded-2xl border border-white/10 max-h-[400px] overflow-y-auto z-[60] shadow-2xl animate-in slide-in-from-top-2 duration-300">
                  <div className="sticky top-0 bg-slate-900 p-3 border-b border-white/5 flex justify-between items-center z-10">
                    <span className="text-xs font-bold text-white/40 px-2 uppercase tracking-widest">{getFilteredStudents().length} Records Found</span>
                    <div className="flex space-x-2">
                      <button 
                        onClick={() => {
                          const filtered = getFilteredStudents();
                          const filteredIds = filtered.map(s => s.uid);
                          const newSelection = Array.from(new Set([...selectedStudents, ...filteredIds]));
                          setSelectedStudents(newSelection);
                          if (filteredIds.length > 0) {
                            setSelectedStudent(filteredIds[filteredIds.length - 1]);
                          }
                        }}
                        className="text-[10px] font-bold bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 px-3 py-1.5 rounded-lg border border-purple-500/20 transition-all"
                      >
                        Select All
                      </button>
                      <button 
                        onClick={() => {
                          const filteredIds = getFilteredStudents().map(s => s.uid);
                          const newSelection = selectedStudents.filter(id => !filteredIds.includes(id));
                          setSelectedStudents(newSelection);
                          if (newSelection.length > 0) {
                            setSelectedStudent(newSelection[newSelection.length - 1]);
                          }
                        }}
                        className="text-[10px] font-bold bg-red-500/10 hover:bg-red-500/20 text-red-400 px-3 py-1.5 rounded-lg border border-red-500/20 transition-all"
                      >
                        Clear Filtered
                      </button>
                    </div>
                  </div>
                  {getFilteredStudents().length === 0 ? (
                    <div className="p-8 text-center">
                      <Users className="w-12 h-12 text-white/10 mx-auto mb-3" />
                      <p className="text-white/40 text-sm">No matching students found</p>
                    </div>
                  ) : (
                    getFilteredStudents().map((student) => (
                      <div
                        key={student.uid}
                        onClick={() => {
                          handleSelectStudent(student);
                        }}
                        className={`p-4 hover:bg-white/5 cursor-pointer border-b border-white/5 last:border-b-0 transition-all group ${
                          selectedStudents.includes(student.uid) ? 'bg-purple-500/5' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-all duration-300 ${
                              selectedStudents.includes(student.uid) 
                                ? 'bg-purple-500 border-purple-400 text-white' 
                                : 'bg-white/5 border-white/10 text-white/40 group-hover:border-purple-500/50 group-hover:text-purple-400'
                            }`}>
                              <span className="text-sm font-bold">{(student.fullName || student.name || '?')[0]}</span>
                            </div>
                            <div>
                              <div className="text-white font-bold group-hover:text-purple-400 transition-colors">
                                {student.fullName || student.name || 'Unknown Name'}
                              </div>
                              <div className="text-white/40 text-xs flex items-center space-x-2">
                                <span className="truncate max-w-[150px]">{student.email || student.uid}</span>
                                {student.enrollmentNo && (
                                  <>
                                    <span className="w-1 h-1 rounded-full bg-white/20"></span>
                                    <span>{student.enrollmentNo}</span>
                                  </>
                                )}
                              </div>
                              <div className="text-purple-400/50 text-[10px] mt-1 font-medium uppercase tracking-tighter">
                                {[student.course, student.yearSemester || student.semester, student.section].filter(Boolean).join(' • ')}
                              </div>
                            </div>
                          </div>
                          {selectedStudents.includes(student.uid) ? (
                            <div className="w-6 h-6 bg-green-500 rounded-full flex items-center justify-center shadow-lg shadow-green-500/30">
                              <CheckCircle className="w-4 h-4 text-white" />
                            </div>
                          ) : (
                            <div className="w-6 h-6 rounded-full border border-white/10 group-hover:border-purple-500/30 transition-all"></div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* One-Touch Attendance Toggle (Right) */}
          <div className="order-3 md:order-3">
            {selectedStudents.length > 0 && (
              <div className="flex items-center space-x-3 px-5 py-3 bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 shadow-xl group hover:border-purple-500/30 transition-all duration-300">
                <button
                  onClick={() => setOneTouchMode(!oneTouchMode)}
                  disabled={savingOneTouchData}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-all duration-500 ${
                    oneTouchMode 
                      ? 'bg-gradient-to-r from-green-500 to-emerald-500 shadow-lg shadow-green-500/20' 
                      : 'bg-white/10'
                  } ${savingOneTouchData ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xl transition-transform duration-500 ease-spring ${
                    oneTouchMode ? 'translate-x-6' : 'translate-x-1'
                  }`} />
                </button>
                <div className="flex flex-col">
                  <span className={`text-xs font-bold transition-colors duration-300 ${oneTouchMode ? 'text-green-400' : 'text-white/70'}`}>
                    {oneTouchMode ? 'ONE-TOUCH ON' : 'ONE-TOUCH OFF'}
                  </span>
                  <span className="text-[9px] font-bold text-white/30 uppercase tracking-widest">
                    {selectedStudents.length} {selectedStudents.length === 1 ? 'Student' : 'Students'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
        
        {/* Helper text for oneTouchMode */}
        {oneTouchMode && (
          <div className="mt-4 flex justify-center animate-in slide-in-from-bottom-2 duration-300">
            <div className="bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-2 flex items-center space-x-2">
              <Sparkles size={14} className="text-green-400" />
              <span className="text-xs font-medium text-green-300">
                Mode active: Click any calendar date to mark all {selectedStudents.length} students instantly
              </span>
            </div>
          </div>
        )}

        {/* Global Export Buttons */}
        <div className="mt-6 space-y-4">
          <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
            <div className="flex items-center space-x-3 mb-3">
              <Download className="w-5 h-5 text-purple-400" />
              <span className="text-sm font-semibold text-white">Class Statistics</span>
            </div>
            <button
              onClick={downloadClassReport}
              className="w-full flex items-center justify-center space-x-2 px-4 py-2 bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/50 rounded-lg transition-colors text-purple-300 hover:text-purple-200 text-sm font-medium"
            >
              <Users className="w-4 h-4" />
              <span>Download Class Report (Excel)</span>
            </button>
          </div>
        </div>

        {/* Attendance Statistics */}
        {selectedStudent && (
          <div className="space-y-4 mt-6">
            <div className="grid grid-cols-4 gap-4">
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-2 mb-2">
                  <CheckCircle className="w-5 h-5 text-green-400" />
                  <span className="text-sm font-medium text-green-200">Present</span>
                </div>
                <div className="text-2xl font-bold text-white">{attendanceStats.present}</div>
              </div>
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-2 mb-2">
                  <X className="w-5 h-5 text-red-400" />
                  <span className="text-sm font-medium text-red-200">Absent</span>
                </div>
                <div className="text-2xl font-bold text-white">{attendanceStats.absent}</div>
              </div>
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-2 mb-2">
                  <Target className="w-5 h-5 text-blue-400" />
                  <span className="text-sm font-medium text-blue-200">Total</span>
                </div>
                <div className="text-2xl font-bold text-white">{attendanceStats.total}</div>
              </div>
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-2 mb-2">
                  <Trophy className="w-5 h-5 text-yellow-400" />
                  <span className="text-sm font-medium text-yellow-200">Attendance %</span>
                </div>
                <div className="text-2xl font-bold text-white">{attendanceStats.percentage}%</div>
              </div>
            </div>

            {/* Download Buttons */}
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
              <div className="flex items-center space-x-3 mb-3">
                <Download className="w-5 h-5 text-purple-400" />
                <span className="text-sm font-semibold text-white">Export Attendance Record</span>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={downloadAsCSV}
                  className="flex items-center space-x-2 px-4 py-2 bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/50 rounded-lg transition-colors text-blue-300 hover:text-blue-200 text-sm font-medium"
                >
                  <FileText className="w-4 h-4" />
                  <span>Download CSV</span>
                </button>
                <button
                  onClick={downloadAsExcel}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-500/20 hover:bg-green-500/30 border border-green-500/50 rounded-lg transition-colors text-green-300 hover:text-green-200 text-sm font-medium"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Download Excel</span>
                </button>
                <button
                  onClick={downloadAsPDF}
                  className="flex items-center space-x-2 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/50 rounded-lg transition-colors text-red-300 hover:text-red-200 text-sm font-medium"
                >
                  <FileText className="w-4 h-4" />
                  <span>Download PDF</span>
                </button>
                <button
                  onClick={downloadIndividualAttendanceReport}
                  className="flex items-center space-x-2 px-4 py-2 bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/50 rounded-lg transition-colors text-purple-300 hover:text-purple-200 text-sm font-medium"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Attendance Report</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Calendar */}
      <div className="relative z-10 flex-1 p-6 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-white/70">Loading students...</p>
            </div>
          </div>
        ) : !selectedStudent ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <Users className="w-16 h-16 text-white/30 mx-auto mb-4" />
              <h3 className="text-xl font-bold mb-2">Select a Student</h3>
              <p className="text-white/70">Choose a student from the dropdown above to view their attendance calendar.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Calendar Grid - 4 rows, 3 columns for 12 months */}
            <div className="grid grid-cols-3 gap-6">
              {Array.from({ length: 12 }, (_, monthIndex) => {
                const monthStart = new Date(selectedYear, monthIndex, 1);
                const monthEnd = new Date(selectedYear, monthIndex + 1, 0);
                const firstDayOfWeek = monthStart.getDay();
                const daysInMonth = monthEnd.getDate();
                
                // Generate days for this month
                const monthDays = [];
                
                // Add empty cells for days before the first day of the month
                for (let i = 0; i < firstDayOfWeek; i++) {
                  monthDays.push({ date: null, isCurrentMonth: false });
                }
                
                // Add all days of the month
                for (let day = 1; day <= daysInMonth; day++) {
                  const date = new Date(selectedYear, monthIndex, day);
                  monthDays.push({ date, isCurrentMonth: true });
                }
                
                return (
                  <div key={monthIndex} className="bg-white/5 backdrop-blur-sm rounded-xl border border-white/10 p-4">
                    {/* Month Header */}
                    <div className="text-center mb-4">
                      <h3 className="text-lg font-bold text-white">{getMonthName(monthIndex)}</h3>
                    </div>
                    
                    {/* Day Headers */}
                    <div className="grid grid-cols-7 gap-1 mb-2">
                      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day) => (
                        <div key={day} className="text-center text-xs font-medium text-white/60 py-1">
                          {day}
                        </div>
                      ))}
                    </div>
                    
                    {/* Calendar Days */}
                    <div className="grid grid-cols-7 gap-1">
                      {monthDays.map((dayData, dayIndex) => {
                        if (!dayData.date) {
                          return <div key={dayIndex} className="aspect-square"></div>;
                        }
                        
                        const status = getAttendanceStatus(dayData.date);
                        const isToday = dayData.date.toDateString() === new Date().toDateString();
                        
                        let bgColor = 'bg-white/5';
                        let borderColor = 'border-white/10';
                        let textColor = 'text-white/60';
                        
                        if (status === 'present') {
                          bgColor = 'bg-green-500';
                          borderColor = 'border-green-400';
                          textColor = 'text-white';
                        } else if (status === 'absent') {
                          bgColor = 'bg-red-500';
                          borderColor = 'border-red-400';
                          textColor = 'text-white';
                        } else {
                          bgColor = 'bg-white/10';
                          borderColor = 'border-white/20';
                          textColor = 'text-white';
                        }

                        if (isToday) {
                          bgColor = 'bg-purple-500';
                          borderColor = 'border-purple-300';
                          textColor = 'text-white';
                        }
                        
                        return (
                          <div
                            key={dayIndex}
                            onClick={() => handleDayClick(dayData.date)}
                            className={`
                              aspect-square rounded-md border flex items-center justify-center text-xs font-medium transition-all duration-200 cursor-pointer relative
                              ${oneTouchMode ? 'hover:scale-125 hover:shadow-lg hover:shadow-white/30 active:scale-95' : 'hover:scale-110'}
                              ${bgColor} ${borderColor} ${textColor}
                              ${oneTouchMode && savingOneTouchData ? 'opacity-50' : ''}
                            `}
                            title={oneTouchMode 
                              ? `Click to cycle: Present → Absent → Clear (${dayData.date.toDateString()})`
                              : `${dayData.date.toDateString()} - ${status ? status.charAt(0).toUpperCase() + status.slice(1) : 'No record'} (Click for details)`
                            }
                          >
                            {dayData.date.getDate()}
                            {oneTouchMode && status && (
                              <div className="absolute inset-0 flex items-center justify-center">
                                {status === 'present' && <span className="text-green-300 text-lg font-bold">✓</span>}
                                {status === 'absent' && <span className="text-red-300 text-lg font-bold">✗</span>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
              <h3 className="text-sm font-semibold mb-3">Legend</h3>
              <div className="flex flex-wrap gap-6">
                <div className="flex items-center space-x-2">
                  <div className="w-6 h-6 rounded bg-green-500 border border-green-400"></div>
                  <span className="text-sm text-white/80">Present</span>
                </div>
                <div className="flex items-center space-x-2">
                  <div className="w-6 h-6 rounded bg-red-500 border border-red-400"></div>
                  <span className="text-sm text-white/80">Absent</span>
                </div>
                <div className="flex items-center space-x-2">
                  <div className="w-6 h-6 rounded bg-white/10 border border-white/20"></div>
                  <span className="text-sm text-white/80">No Record</span>
                </div>
                <div className="flex items-center space-x-2">
                  <div className="w-6 h-6 rounded bg-purple-500 border border-purple-300"></div>
                  <span className="text-sm text-white/80">Today</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {attendanceLoading && selectedStudent && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
              <div className="flex items-center space-x-3">
                <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
                <span className="text-white">Loading attendance data...</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="relative z-10 p-6 border-t border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-gradient-to-r from-purple-500 to-pink-500 rounded-lg flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm text-white/70">Interactive Calendar Dashboard</span>
          </div>
          <div className="text-xs text-white/50">
            Attendance Arcade v2.0
          </div>
        </div>
      </div>

      {/* Detailed Day Modal */}
      {showDayModal && selectedDate && selectedDateDetails && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <div className="flex-1">
                <h2 className="text-xl font-bold text-white">
                  {selectedDate.toLocaleDateString('en-US', { 
                    weekday: 'long', 
                    year: 'numeric', 
                    month: 'long', 
                    day: 'numeric' 
                  })}
                </h2>
                <div className="flex items-center space-x-2 mt-1">
                  <p className="text-white/70 text-sm">
                    {students.find(s => s.uid === selectedStudent)?.fullName || students.find(s => s.uid === selectedStudent)?.name || 'Student'} - Detailed Attendance
                  </p>
                  {selectedStudents.length > 0 && (
                    <span className="bg-purple-500/30 text-purple-200 text-[10px] px-2 py-0.5 rounded-full border border-purple-500/50">
                      {selectedStudents.length} Students Selected
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setShowDayModal(false)}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-white" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6">
              {!selectedDateDetails.hasRecords ? (
                // No records case
                <div className="text-center py-8">
                  <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CalendarIcon className="w-8 h-8 text-white/60" />
                  </div>
                  <h3 className="text-lg font-semibold text-white mb-2">No Attendance Records</h3>
                  <p className="text-white/70">No attendance was marked for this day.</p>
                </div>
              ) : (
                // Has records case
                <div className="space-y-6">
                  {/* Summary Statistics */}
                  <div className="grid grid-cols-4 gap-4">
                    <div className="bg-green-500/20 rounded-xl p-4 border border-green-500/30">
                      <div className="flex items-center space-x-2 mb-2">
                        <CheckCircle className="w-5 h-5 text-green-400" />
                        <span className="text-sm font-medium text-green-200">Present</span>
                      </div>
                      <div className="text-2xl font-bold text-white">{selectedDateDetails.presentCount}</div>
                    </div>
                    <div className="bg-red-500/20 rounded-xl p-4 border border-red-500/30">
                      <div className="flex items-center space-x-2 mb-2">
                        <X className="w-5 h-5 text-red-400" />
                        <span className="text-sm font-medium text-red-200">Absent</span>
                      </div>
                      <div className="text-2xl font-bold text-white">{selectedDateDetails.absentCount}</div>
                    </div>
                    <div className="bg-blue-500/20 rounded-xl p-4 border border-blue-500/30">
                      <div className="flex items-center space-x-2 mb-2">
                        <Target className="w-5 h-5 text-blue-400" />
                        <span className="text-sm font-medium text-blue-200">Total</span>
                      </div>
                      <div className="text-2xl font-bold text-white">{selectedDateDetails.totalCount}</div>
                    </div>
                    <div className="bg-purple-500/20 rounded-xl p-4 border border-purple-500/30">
                      <div className="flex items-center space-x-2 mb-2">
                        <Trophy className="w-5 h-5 text-purple-400" />
                        <span className="text-sm font-medium text-purple-200">Attendance %</span>
                      </div>
                      <div className="text-2xl font-bold text-white">{selectedDateDetails.percentage}%</div>
                    </div>
                  </div>

                  {/* Period Details */}
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-4">Period Details</h3>
                    <div className="space-y-3">
                      {selectedDateDetails.records.map((record, index) => (
                        <div
                          key={index}
                          className={`p-4 rounded-xl border ${
                            (record.status === 'present' || record.status === 'P') 
                              ? 'bg-green-500/10 border-green-500/30' 
                              : 'bg-red-500/10 border-red-500/30'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              <div className={`w-3 h-3 rounded-full ${
                                (record.status === 'present' || record.status === 'P') ? 'bg-green-400' : 'bg-red-400'
                              }`}></div>
                              <div>
                                <h4 className="font-semibold text-white">
                                  {record.subject || 'Unknown Subject'}
                                </h4>
                                <p className="text-sm text-white/70">
                                  Period: {record.period || 'Unknown Period'}
                                  {record.periodNumber && record.periodNumber !== 'N/A' && ` • Period #${record.periodNumber}`}
                                </p>
                                <p className="text-sm text-white/60">
                                  Room: {record.location || record.roomNumber || 'N/A'}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-col items-end space-y-2">
                              <div className="flex items-center space-x-1">
                                <div className={`px-3 py-1 rounded-full text-xs font-bold ${
                                  (record.status === 'present' || record.status === 'P') 
                                    ? 'bg-green-500 text-white' 
                                    : 'bg-red-500 text-white'
                                }`}>
                                  {(record.status === 'P' ? 'PRESENT' : record.status === 'A' ? 'ABSENT' : record.status.toUpperCase())}
                                </div>
                              </div>
                              
                              {/* One-Touch Period Marking Controls */}
                              {selectedStudents.length > 0 && (
                                <div className="flex items-center bg-white/5 rounded-lg border border-white/10 p-0.5 mt-1">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handlePeriodOneTouchMarking(selectedDate, record, 'present');
                                    }}
                                    disabled={savingOneTouchData}
                                    title={`Mark Present for all ${selectedStudents.length} students`}
                                    className="p-1.5 hover:bg-green-500/20 text-green-400 rounded transition-colors"
                                  >
                                    <CheckCircle size={14} />
                                  </button>
                                  <div className="w-[1px] h-3 bg-white/10 mx-0.5"></div>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handlePeriodOneTouchMarking(selectedDate, record, 'absent');
                                    }}
                                    disabled={savingOneTouchData}
                                    title={`Mark Absent for all ${selectedStudents.length} students`}
                                    className="p-1.5 hover:bg-red-500/20 text-red-400 rounded transition-colors"
                                  >
                                    <X size={14} />
                                  </button>
                                  <div className="w-[1px] h-3 bg-white/10 mx-0.5"></div>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handlePeriodOneTouchMarking(selectedDate, record, null);
                                    }}
                                    disabled={savingOneTouchData}
                                    title={`Clear records for all ${selectedStudents.length} students`}
                                    className="p-1.5 hover:bg-white/20 text-white/50 rounded transition-colors"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              )}

                              <p className="text-xs text-white/60 mt-1">
                                {new Date(record.timestamp).toLocaleTimeString('en-US', { 
                                  hour12: false,
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </p>
                            </div>
                          </div>
                          
                          {record.reason && (
                            <div className="mt-2 pt-2 border-t border-white/10">
                              <p className="text-sm text-white/70">
                                <span className="font-medium">Reason:</span> {record.reason}
                              </p>
                            </div>
                          )}
                          
                          {record.markedBy && (
                            <div className="mt-1 flex items-center justify-between">
                              <p className="text-xs text-white/60">
                                Marked by: {record.markedBy === 'system' ? 'System' : 'Teacher'} {record.teacherName && record.teacherName !== 'N/A' ? `(${record.teacherName})` : ''}
                              </p>
                              <button
                                onClick={() => {
                                  setEditingRecord(record);
                                  setEditFormData({
                                    subject: record.subject || '',
                                    period: record.period || '',
                                    periodNumber: record.periodNumber || '',
                                    location: record.location || record.roomNumber || '',
                                    status: record.status || 'present',
                                    reason: record.reason || '',
                                    teacher: record.teacher || record.teacherName || ''
                                  });
                                  setShowEditModal(true);
                                }}
                                className="flex items-center space-x-1 px-3 py-1 bg-blue-500 hover:bg-blue-600 rounded text-xs font-semibold text-white transition-colors"
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Overall Day Assessment */}
                  <div className={`p-4 rounded-xl border ${
                    selectedDateDetails.overallStatus === 'present'
                      ? 'bg-green-500/20 border-green-500/30'
                      : 'bg-red-500/20 border-red-500/30'
                  }`}>
                    <h4 className="font-semibold text-white mb-2">Day Summary</h4>
                    <p className="text-white/80">
                      {selectedDateDetails.presentCount > 0 
                        ? `Student attended ${selectedDateDetails.presentCount} out of ${selectedDateDetails.totalCount} classes (${selectedDateDetails.percentage}% attendance rate).`
                        : `Student was absent for all ${selectedDateDetails.totalCount} scheduled classes.`
                      }
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Record Modal */}
      {showEditModal && editingRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 max-w-md w-full">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <div>
                <h2 className="text-xl font-bold text-white">Edit Attendance Record</h2>
                <p className="text-white/70 text-sm">Modify record details</p>
              </div>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditingRecord(null);
                  setEditFormData({});
                }}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-white" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4">
              {/* Subject */}
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">Subject</label>
                <input
                  type="text"
                  value={editFormData.subject}
                  onChange={(e) => setEditFormData({...editFormData, subject: e.target.value})}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter subject"
                />
              </div>

              {/* Period */}
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">Period Time</label>
                <input
                  type="text"
                  value={editFormData.period}
                  onChange={(e) => setEditFormData({...editFormData, period: e.target.value})}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., 09:00 - 10:00"
                />
              </div>

              {/* Period Number */}
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">Period Number</label>
                <input
                  type="text"
                  value={editFormData.periodNumber}
                  onChange={(e) => setEditFormData({...editFormData, periodNumber: e.target.value})}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., 1"
                />
              </div>

              {/* Location/Room */}
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">Location/Room</label>
                <input
                  type="text"
                  value={editFormData.location}
                  onChange={(e) => setEditFormData({...editFormData, location: e.target.value})}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., Room 101"
                />
              </div>

              {/* Teacher */}
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">Teacher</label>
                <input
                  type="text"
                  value={editFormData.teacher}
                  onChange={(e) => setEditFormData({...editFormData, teacher: e.target.value})}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter teacher name"
                />
              </div>

              {/* Status */}
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">Status</label>
                <select
                  value={editFormData.status}
                  onChange={(e) => setEditFormData({...editFormData, status: e.target.value})}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="present" className="bg-slate-800">Present</option>
                  <option value="absent" className="bg-slate-800">Absent</option>
                </select>
              </div>

              {/* Reason */}
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">Reason (Optional)</label>
                <textarea
                  value={editFormData.reason}
                  onChange={(e) => setEditFormData({...editFormData, reason: e.target.value})}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  placeholder="Enter reason if any"
                  rows="3"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center space-x-3 p-6 border-t border-white/10">
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditingRecord(null);
                  setEditFormData({});
                }}
                disabled={savingEditData}
                className="flex-1 px-4 py-2 rounded-lg border border-white/20 text-white font-medium hover:bg-white/10 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveEditedRecord()}
                disabled={savingEditData}
                className="flex-1 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-50 flex items-center justify-center space-x-2"
              >
                {savingEditData ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AttendanceArcadeDashboard;