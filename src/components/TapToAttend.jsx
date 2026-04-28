import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Smartphone, X, CheckCircle, AlertCircle, RefreshCw, 
  BookOpen, Hash, ChevronDown, ChevronUp
} from 'lucide-react';
import { ref, get, update, push } from 'firebase/database';
import { auth, db } from '../firebaseConfig';

const TapToAttend = ({ tapToAttendEnabled, onClose }) => {
  const [isScanning, setIsScanning] = useState(false);
  const [scannedStudents, setScannedStudents] = useState([]);
  const [scanningMessage, setScanningMessage] = useState('Ready to scan NFC cards...');
  const [markingAttendanceFor, setMarkingAttendanceFor] = useState(null);
  const [attendanceStatus, setAttendanceStatus] = useState({});
  const ndefReaderRef = useRef(null);
  const [expandedIds, setExpandedIds] = useState({});
  const [confirmationModal, setConfirmationModal] = useState(null);
  const [fetchingClassFor, setFetchingClassFor] = useState(null);

  const isNfcSupported = () => {
    return typeof window !== 'undefined' && 'NDEFReader' in window;
  };

  const fetchStudentByNfcCard = async (cardId, chipSerialNumber) => {
    try {
      const normalizedCardId = cardId.trim();
      const cleanedChipSerial = chipSerialNumber.replace(/:/g, '').toUpperCase();
      
      const usersRef = ref(db, 'users');
      const snapshot = await get(usersRef);
      
      if (snapshot.exists()) {
        const usersData = snapshot.val();
        
        console.log('Searching for card - Message ID:', normalizedCardId, 'Chip Serial:', cleanedChipSerial);
        console.log('Total users in database:', Object.keys(usersData).length);
        
        for (const [uid, userData] of Object.entries(usersData)) {
          if (!userData) continue;
          
          const storedCardId = (userData.nfcCardId || userData.nfcCard?.cardId || '').trim();
          const userType = userData.userType || userData.role;
          
          if (storedCardId) {
            const cleanedStoredId = storedCardId.replace(/:/g, '').toUpperCase();
            const messageMatch = storedCardId === normalizedCardId;
            const chipMatch = cleanedStoredId === cleanedChipSerial;
            
            console.log(`User ${userData.fullName || uid}: stored="${storedCardId}" (cleaned="${cleanedStoredId}"), messageID="${normalizedCardId}" (match=${messageMatch}), chipSerial="${cleanedChipSerial}" (match=${chipMatch})`);
            
            if (messageMatch || chipMatch) {
              console.log('Found matching card! User:', userData.fullName, 'Type:', userType, 'MatchType:', messageMatch ? 'MESSAGE' : 'CHIP_SERIAL');
              
              if (userType === 'student' || userType === 'Student') {
                setScannedStudents(prevStudents => {
                  const isAlreadyScanned = prevStudents.some(s => s.uid === uid);
                  
                  if (isAlreadyScanned) {
                    setScanningMessage(`${userData.fullName} is already in the list.`);
                    return prevStudents;
                  }
                  
                  setScanningMessage(`✓ ${userData.fullName} added to attendance list`);
                  setExpandedIds(prev => ({ ...prev, [uid]: false }));
                  
                  return [...prevStudents, {
                    uid,
                    ...userData,
                    nfcCardId: normalizedCardId,
                    chipSerialNumber,
                    scannedAt: new Date().toISOString()
                  }];
                });
                return;
              } else {
                setScanningMessage(`Card found but not assigned to a student (Type: ${userType})`);
                return;
              }
            }
          }
        }
        
        console.log('Card not found in database. Checked all users.');
        setScanningMessage('Card not registered. Please register it first. Tip: Check browser console for debug info.');
      }
    } catch (error) {
      console.error('Error fetching student:', error);
      setScanningMessage('Error fetching student data. Try again.');
    }
  };

  const startContinuousNfcScanning = useCallback(async () => {
    if (!isNfcSupported()) {
      setScanningMessage('NFC is not supported on this device. Please use an NFC-enabled mobile device.');
      return;
    }

    setIsScanning(true);
    setScanningMessage('Waiting for NFC cards... Tap a card to add student');

    try {
      // eslint-disable-next-line no-undef
      const ndef = new NDEFReader();
      ndefReaderRef.current = ndef;
      
      await ndef.scan();

      ndef.addEventListener('reading', ({ serialNumber, message }) => {
        try {
          const chipSerialNumber = serialNumber ? serialNumber.replace(/:/g, '').toUpperCase() : '';
          
          const record = message.records[0];
          let cardId = '';
          
          console.log('NFC Read Event - Message Records:', message.records.length);
          console.log('Record type:', record.recordType);
          console.log('Record ID:', record.id);
          
          if (record.recordType === 'text') {
            const textDecoder = new TextDecoder(record.encoding);
            cardId = textDecoder.decode(record.data);
            console.log('Decoded as TEXT:', cardId);
          } else if (record.recordType === 'url') {
            const textDecoder = new TextDecoder();
            const url = textDecoder.decode(record.data);
            cardId = url || record.id;
            console.log('Decoded as URL:', cardId);
          } else {
            cardId = record.id || `nfc-${Date.now()}`;
            console.log('Using record.id or timestamp:', cardId);
          }

          console.log('Final Card ID to search:', cardId);
          
          if (cardId) {
            fetchStudentByNfcCard(cardId, chipSerialNumber);
            setScanningMessage('Card scanned! Fetching student data...');
          } else {
            setScanningMessage('Could not extract card ID from NFC data.');
          }
        } catch (error) {
          console.error('Error processing NFC reading:', error);
          setScanningMessage(`Error reading card: ${error.message}`);
        }
      });

      ndef.addEventListener('readingerror', () => {
        setScanningMessage('Error reading NFC card. Try again.');
      });

    } catch (error) {
      console.error('Error starting NFC scan:', error);
      setScanningMessage(`Scanning failed: ${error.message}`);
      setIsScanning(false);
    }
  }, []);

  const getOngoingClassForStudent = async (studentUid) => {
    try {
      console.log(`\n=== Checking ongoing class for student ${studentUid} ===`);
      
      const userRef = ref(db, `users/${studentUid}`);
      const userSnapshot = await get(userRef);
      
      if (!userSnapshot.exists()) {
        console.log('Student not found');
        return null;
      }

      const studentData = userSnapshot.val();
      console.log('Student data:', {
        fullName: studentData.fullName,
        year: studentData.yearOfStudy,
        semester: studentData.yearSemester,
        section: studentData.section,
        course: studentData.course,
        department: studentData.department,
        group: studentData.group
      });

      // Fetch special events first
      const eventsRef = ref(db, 'specialEvents');
      const eventsSnapshot = await get(eventsRef);
      const todayStr = getLocalDateString();
      
      if (eventsSnapshot.exists()) {
        const eventsData = eventsSnapshot.val();
        const now = new Date();
        const currentTimeMinutes = now.getHours() * 60 + now.getMinutes();

        for (const [eventId, event] of Object.entries(eventsData)) {
          if (event.date === todayStr) {
            const [startHour, startMin] = event.startTime.split(':').map(Number);
            const [endHour, endMin] = event.endTime.split(':').map(Number);
            const startMinutes = startHour * 60 + startMin;
            const endMinutes = endHour * 60 + endMin;

            if (currentTimeMinutes >= startMinutes && currentTimeMinutes < endMinutes) {
              // Check if student is invited
              const normalizedStudentGroup = studentData.group ? (studentData.group.startsWith('C') ? studentData.group : `C${studentData.group}`) : '';
              const isInvited = (event.invitedStudents && event.invitedStudents.includes(studentUid)) ||
                               (event.invitedGroups && event.invitedGroups.some(g => {
                                 const normalizedG = g.startsWith('C') ? g : `C${g}`;
                                 return normalizedG === normalizedStudentGroup || g === studentData.section;
                               }));
              
              if (isInvited) {
                console.log(`✓ Found ongoing special event: ${event.title}`);
                const startTimeObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), startHour, startMin);
                const endTimeObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHour, endMin);
                
                return {
                  classId: eventId,
                  className: event.title,
                  subject: event.title,
                  teacher: event.teacherShortCode || 'Special Event',
                  roomNumber: event.venue,
                  location: event.venue,
                  startTime: startTimeObj,
                  endTime: endTimeObj,
                  time: `${event.startTime} - ${event.endTime}`,
                  isSpecialEvent: true
                };
              }
            }
          }
        }
      }

      // Fetch elective assignments for student
      const electivesRef = ref(db, `users/${studentUid}/electiveSubjects`);
      const electivesSnapshot = await get(electivesRef);
      if (electivesSnapshot.exists()) {
        const electives = electivesSnapshot.val();
        const now = new Date();
        const dayName = daysOfWeek[now.getDay()];
        const currentTime = now.getHours() * 60 + now.getMinutes();
        
        const dayElectives = electives[dayName];
        if (dayElectives) {
          // We need period times to check which elective is ongoing
          const routinesRef = ref(db, 'weeklyRoutines');
          const routinesSnapshot = await get(routinesRef);
          if (routinesSnapshot.exists()) {
            const routines = routinesSnapshot.val();
            // Find any routine to get period timings (assuming periods are standardized)
            const someRoutine = Object.values(routines)[0];
            const periods = someRoutine.periods || [];
            
            for (const [periodNum, data] of Object.entries(dayElectives)) {
              const periodIdx = parseInt(periodNum) - 1;
              const periodInfo = periods[periodIdx];
              if (periodInfo) {
                const [startHour, startMin] = periodInfo.startTime.split(':').map(Number);
                const [endHour, endMin] = periodInfo.endTime.split(':').map(Number);
                const startMinutes = startHour * 60 + startMin;
                const endMinutes = endHour * 60 + endMin;
                
                if (currentTime >= startMinutes && currentTime < endMinutes) {
                  console.log(`✓ Found ongoing elective: ${data.subject}`);
                  const startTimeObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), startHour, startMin);
                  const endTimeObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHour, endMin);
                  
                  return {
                    classId: `elective-${studentUid}-${dayName}-${periodNum}`,
                    className: data.subject,
                    subject: data.subject,
                    teacher: data.teacherShortCode || data.teacher || 'Elective Teacher',
                    roomNumber: data.roomNumber || 'TBA',
                    location: data.roomNumber || 'TBA',
                    startTime: startTimeObj,
                    endTime: endTimeObj,
                    time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                    isElective: true,
                    periodNumber: parseInt(periodNum)
                  };
                }
              }
            }
          }
        }
      }

      const routinesRef = ref(db, 'weeklyRoutines');
      const routinesSnapshot = await get(routinesRef);
      
      if (!routinesSnapshot.exists()) {
        console.log('No routines found');
        return null;
      }

      const routines = routinesSnapshot.val();
      console.log(`Total routines in database: ${Object.keys(routines).length}`);

      let matchingRoutine = null;
      for (const [routineId, routine] of Object.entries(routines)) {
        const config = routine.config || {};
        
        const yearMatch = config.year === studentData.yearOfStudy;
        const semesterMatch = config.semester === studentData.yearSemester;
        const sectionMatch = config.section === studentData.section;
        const courseMatch = config.course === studentData.course;
        const streamMatch = config.stream === studentData.department;
        
        if (yearMatch && semesterMatch && sectionMatch && courseMatch && streamMatch) {
          console.log(`Found matching routine: ${routineId}`);
          matchingRoutine = routine;
          break;
        }
      }

      if (!matchingRoutine) {
        console.log('No matching routine found');
        return null;
      }

      const daysOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const now = new Date();
      const dayName = daysOfWeek[now.getDay()];
      const currentTime = now.getHours() * 60 + now.getMinutes();
      
      console.log(`Today is ${dayName}, current time: ${Math.floor(currentTime / 60)}:${String(currentTime % 60).padStart(2, '0')}`);

      const daySchedule = matchingRoutine.schedule?.[dayName];
      if (!daySchedule || typeof daySchedule !== 'object') {
        console.log(`No schedule for ${dayName}`);
        return null;
      }

      const periodInfoArray = matchingRoutine.periods || [];
      console.log(`Schedule for ${dayName} has periods:`, Object.keys(daySchedule));

      for (let periodIndex = 0; periodIndex < periodInfoArray.length; periodIndex++) {
        const periodNum = (periodIndex + 1).toString();
        const periodData = daySchedule[periodNum];
        if (!periodData) continue;

        const periodInfo = periodInfoArray[periodIndex];
        if (!periodInfo || !periodInfo.startTime || !periodInfo.endTime) continue;

        const [startHour, startMin] = periodInfo.startTime.split(':').map(Number);
        const [endHour, endMin] = periodInfo.endTime.split(':').map(Number);
        const startMinutes = startHour * 60 + startMin;
        const endMinutes = endHour * 60 + endMin;

        console.log(`Period ${periodIndex + 1}: ${periodInfo.startTime}-${periodInfo.endTime} (${startMinutes}-${endMinutes} mins)`);

        if (currentTime >= startMinutes && currentTime < endMinutes) {
          let subject = periodData.subject || '';
          let teacher = periodData.teacher || '';
          let room = periodData.roomNumber || '';

          if (periodData.isLab && studentData.group) {
            const studentGroup = studentData.group;
            const possibleGroupKeys = [
              `group${studentGroup}`,
              `Group${studentGroup}`,
              `g${studentGroup}`,
              `G${studentGroup}`,
              studentGroup.toString()
            ];

            for (const key of possibleGroupKeys) {
              if (periodData.groupSubjects?.[key]) {
                subject = periodData.groupSubjects[key];
                break;
              }
            }

            for (const key of possibleGroupKeys) {
              if (periodData.groupTeachers?.[key]) {
                teacher = periodData.groupTeachers[key];
                break;
              }
            }

            for (const key of possibleGroupKeys) {
              if (periodData.groupRooms?.[key]) {
                room = periodData.groupRooms[key];
                break;
              }
            }

            console.log(`Lab class detected, using group data for group: ${studentGroup}, subject: ${subject}`);
          }

          if (!subject || !teacher) {
            console.log(`Period ${periodIndex + 1} is empty (no subject or teacher), skipping`);
            continue;
          }

          const startTimeObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), startHour, startMin);
          const endTimeObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHour, endMin);
          const timeFormat = `${String(startHour).padStart(2, '0')}:${String(startMin).padStart(2, '0')} - ${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;
          
          console.log(`✓ Found ongoing class: ${subject}, teacher: ${teacher}, room: ${room}, time: ${timeFormat}`);

          return {
            classId: `${matchingRoutine.id}-${dayName}-${periodIndex}`,
            className: subject,
            subject,
            teacher,
            roomNumber: room,
            location: room,
            startTime: startTimeObj,
            endTime: endTimeObj,
            time: timeFormat,
            isLab: periodData.isLab || false,
            periodNumber: periodIndex + 1
          };
        }
      }

      console.log('No ongoing period found at current time');
      return null;
    } catch (error) {
      console.error('Error getting ongoing class:', error);
      return null;
    }
  };

  const markAttendance = async (studentUid, studentName) => {
    setFetchingClassFor(studentUid);
    
    try {
      const ongoingClass = await getOngoingClassForStudent(studentUid);
      
      if (!ongoingClass) {
        setFetchingClassFor(null);
        setAttendanceStatus(prev => ({
          ...prev,
          [studentUid]: { type: 'error', message: 'No ongoing class found for this student.' }
        }));
        setTimeout(() => {
          setAttendanceStatus(prev => ({
            ...prev,
            [studentUid]: null
          }));
        }, 3000);
        return;
      }

      setConfirmationModal({
        studentUid,
        studentName,
        classDetails: {
          name: ongoingClass.className || ongoingClass.subject || 'Unknown Class',
          teacher: ongoingClass.teacher || 'N/A',
          startTime: new Date(ongoingClass.startTime).toLocaleTimeString(),
          endTime: new Date(ongoingClass.endTime).toLocaleTimeString(),
          room: ongoingClass.roomNumber || ongoingClass.location || 'N/A'
        },
        ongoingClass
      });
      
      setFetchingClassFor(null);
    } catch (error) {
      console.error('Error fetching class details:', error);
      setFetchingClassFor(null);
      setAttendanceStatus(prev => ({
        ...prev,
        [studentUid]: { type: 'error', message: 'Failed to fetch class details. Try again.' }
      }));
    }
  };

  const getLocalDateString = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const generateSessionId = (classData) => {
    const dateStr = getLocalDateString();
    if (classData.classId) {
      // For special events that span multiple periods, include period number to allow distinct records
      if (classData.isSpecialEvent && classData.periodNumber) {
        return `${classData.classId}_P${classData.periodNumber}_${dateStr}`;
      }
      return `${classData.classId}_${dateStr}`;
    }
    return `${classData.className}_${classData.startTime}_${classData.location}_${dateStr}`;
  };

  const confirmMarkAttendance = async () => {
    if (!confirmationModal) return;
    
    const { studentUid, studentName, ongoingClass } = confirmationModal;
    setMarkingAttendanceFor(studentUid);
    
    try {
      const attendanceRef = ref(db, `attendance/${studentUid}`);
      const timestamp = new Date().toISOString();
      
      const sessionIdentifier = generateSessionId(ongoingClass);
      const sessionTeacherName = ongoingClass.teacher || 'Unknown Teacher';
      
      const attendanceData = {
        sessionId: sessionIdentifier,
        subject: ongoingClass.className || ongoingClass.subject || 'Unknown Class',
        status: 'present',
        timestamp,
        location: ongoingClass.location || ongoingClass.roomNumber || 'Unknown Location',
        roomNumber: ongoingClass.roomNumber || ongoingClass.location || 'N/A',
        markedAt: new Date().getTime(),
        period: ongoingClass.time || 'Unknown Period',
        periodNumber: ongoingClass.periodNumber || 'N/A',
        teacherUid: auth.currentUser.uid,
        teacherName: sessionTeacherName,
        reason: 'Marked via NFC tap (Special Event Support)',
        markedBy: 'nfc_tap'
      };
      
      console.log('NFC Attendance data to be stored:', attendanceData);
      
      // Check for existing records for the same period
      const attendanceSnap = await get(attendanceRef);
      let absentRecordKey = null;
      let presentRecordExists = false;
      let existingSessionIdMatch = false;
      
      if (attendanceSnap.exists()) {
        const attendanceRecords = attendanceSnap.val();
        const today = getLocalDateString();
        
        // PRIMARY: Check by sessionId first (most reliable)
        for (const [key, record] of Object.entries(attendanceRecords)) {
          const recordDateString = getLocalDateString(new Date(record.timestamp));
          
          if (record.sessionId === sessionIdentifier) {
            if (record.status === 'present') {
              presentRecordExists = true;
              existingSessionIdMatch = true;
              console.log('✅ Present record already exists (sessionId match)');
              break;
            } else if (record.status === 'absent') {
              absentRecordKey = key;
              existingSessionIdMatch = true;
              console.log('Found absent record to update (sessionId match):', key);
              break;
            }
          }
          
          // FALLBACK: Match by subject, period, location, and date
          const subjectMatch = record.subject === attendanceData.subject;
          const periodMatch = record.period === attendanceData.period;
          const locationMatch = (record.location === attendanceData.location) || (record.roomNumber === attendanceData.roomNumber);
          const todayMatch = recordDateString === today;
          
          if (subjectMatch && periodMatch && locationMatch && todayMatch) {
            if (record.status === 'present') {
              presentRecordExists = true;
              console.log('✅ Present record already exists (fallback match)');
              break;
            } else if (record.status === 'absent' && !absentRecordKey) {
              if (!existingSessionIdMatch) {
                absentRecordKey = key;
                console.log('Found absent record to update (fallback match):', key);
              }
            }
          }
        }
      }
      
      // Only add/update if no present record exists
      if (!presentRecordExists) {
        if (absentRecordKey) {
          console.log('Updating existing absent record to present for this period');
          await update(attendanceRef, {
            [absentRecordKey]: attendanceData
          });
        } else {
          console.log('Adding new present attendance record');
          await push(attendanceRef, attendanceData);
        }
      } else {
        setAttendanceStatus(prev => ({
          ...prev,
          [studentUid]: { type: 'info', message: 'Already marked as present.' }
        }));
        setMarkingAttendanceFor(null);
        setConfirmationModal(null);
        setTimeout(() => {
          setAttendanceStatus(prev => ({
            ...prev,
            [studentUid]: null
          }));
        }, 2000);
        return;
      }

      setAttendanceStatus(prev => ({
        ...prev,
        [studentUid]: { type: 'success', message: `✓ ${studentName} marked present!` }
      }));

      setConfirmationModal(null);
      setTimeout(() => {
        setAttendanceStatus(prev => ({
          ...prev,
          [studentUid]: null
        }));
      }, 2000);

    } catch (error) {
      console.error('Error marking attendance:', error);
      setAttendanceStatus(prev => ({
        ...prev,
        [studentUid]: { type: 'error', message: 'Failed to mark attendance. Try again.' }
      }));
    } finally {
      setMarkingAttendanceFor(null);
    }
  };

  const removeStudentFromList = (studentUid) => {
    setScannedStudents(prev => prev.filter(s => s.uid !== studentUid));
  };

  const toggleExpandStudent = (studentUid) => {
    setExpandedIds(prev => ({
      ...prev,
      [studentUid]: !prev[studentUid]
    }));
  };

  useEffect(() => {
    if (tapToAttendEnabled && !isScanning) {
      startContinuousNfcScanning();
    }

    return () => {
      const reader = ndefReaderRef.current;
      if (reader) {
        try {
          reader.stop();
        } catch (error) {
          console.error('Error stopping NFC reader:', error);
        }
      }
    };
  }, [tapToAttendEnabled, isScanning, startContinuousNfcScanning]);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-slideUp">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-600 to-blue-600 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Smartphone className="w-6 h-6 text-white" />
            <div>
              <h2 className="text-xl font-bold text-white">Tap to Attend</h2>
              <p className="text-purple-100 text-sm">NFC Card Scanning</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:bg-white/20 rounded-lg p-2 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Scanning Status */}
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center space-x-2 mb-2">
            {isScanning ? (
              <>
                <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
                <span className="text-sm font-semibold text-green-700">Scanning Active</span>
              </>
            ) : (
              <>
                <div className="w-3 h-3 bg-gray-400 rounded-full"></div>
                <span className="text-sm font-semibold text-gray-600">Scanning Inactive</span>
              </>
            )}
          </div>
          <p className="text-sm text-gray-700">{scanningMessage}</p>
        </div>

        {/* Student List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {scannedStudents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Smartphone size={48} className="text-gray-300 mb-4" />
              <p className="text-gray-500 text-lg">No students scanned yet</p>
              <p className="text-gray-400 text-sm mt-2">Tap NFC cards to add students</p>
            </div>
          ) : (
            scannedStudents.map(student => (
              <div
                key={student.uid}
                className="bg-white border border-gray-200 rounded-xl overflow-hidden hover:shadow-md transition-all animate-slideUp"
              >
                {/* Student Card Header */}
                <div className="p-4">
                  {/* Top Section - Student Info */}
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-start space-x-3 flex-1">
                      {/* Student Photo */}
                      <div className="flex-shrink-0">
                        <img
                          src={student.profilePhoto || 'https://via.placeholder.com/80'}
                          alt={student.fullName}
                          className="w-14 h-14 rounded-full object-cover border-2 border-purple-200"
                        />
                      </div>
                      
                      {/* Student Info */}
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-bold text-gray-900 mb-1">{student.fullName}</h3>
                        <div className="space-y-1 text-sm">
                          <div className="flex items-center space-x-2 text-gray-600">
                            <BookOpen size={16} />
                            <span>{student.section || 'N/A'}</span>
                          </div>
                          <div className="flex items-center space-x-2 text-gray-600">
                            <Hash size={16} />
                            <span>Roll: {student.rollNo || 'N/A'}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Expand Button */}
                    <button
                      onClick={() => toggleExpandStudent(student.uid)}
                      className="ml-2 text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
                    >
                      {expandedIds[student.uid] ? (
                        <ChevronUp size={20} />
                      ) : (
                        <ChevronDown size={20} />
                      )}
                    </button>
                  </div>

                  {/* Action Buttons - Full Width on Mobile */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => markAttendance(student.uid, student.fullName)}
                      disabled={markingAttendanceFor === student.uid || fetchingClassFor === student.uid}
                      className="px-3 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center space-x-1 text-xs sm:text-sm"
                    >
                      {fetchingClassFor === student.uid || markingAttendanceFor === student.uid ? (
                        <>
                          <RefreshCw size={14} className="animate-spin" />
                          <span className="hidden sm:inline">{fetchingClassFor === student.uid ? 'Fetching...' : 'Marking...'}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle size={14} />
                          <span className="hidden sm:inline">Mark Present</span>
                          <span className="sm:hidden">Mark</span>
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => removeStudentFromList(student.uid)}
                      disabled={markingAttendanceFor === student.uid}
                      className="px-3 py-2 bg-red-100 hover:bg-red-200 text-red-700 font-semibold rounded-lg transition-colors disabled:opacity-50 text-xs sm:text-sm"
                    >
                      Remove
                    </button>
                  </div>

                  {/* Status Message */}
                  {attendanceStatus[student.uid] && (
                    <div className={`mt-3 p-2 rounded-lg text-sm flex items-center space-x-2 animate-slideUp ${
                      attendanceStatus[student.uid].type === 'success' ? 'bg-green-50 text-green-700' :
                      attendanceStatus[student.uid].type === 'error' ? 'bg-red-50 text-red-700' :
                      'bg-blue-50 text-blue-700'
                    }`}>
                      {attendanceStatus[student.uid].type === 'success' && <CheckCircle size={16} />}
                      {attendanceStatus[student.uid].type === 'error' && <AlertCircle size={16} />}
                      <span>{attendanceStatus[student.uid].message}</span>
                    </div>
                  )}
                </div>

                {/* Expanded Profile Details */}
                {expandedIds[student.uid] && (
                  <div className="border-t border-gray-200 bg-gray-50 p-4 animate-slideDown">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Email</p>
                        <p className="text-gray-900 break-all">{student.email || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Phone</p>
                        <p className="text-gray-900">{student.phone || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Enrollment No</p>
                        <p className="text-gray-900">{student.enrollmentNo || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Department</p>
                        <p className="text-gray-900">{student.department || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Course</p>
                        <p className="text-gray-900">{student.course || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Semester</p>
                        <p className="text-gray-900">{student.yearSemester || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Year</p>
                        <p className="text-gray-900">{student.yearOfStudy || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Group</p>
                        <p className="text-gray-900">{student.group || 'N/A'}</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">NFC Card ID</p>
                        <p className="text-gray-900 font-mono text-xs break-all">{student.nfcCardId?.substring(0, 16)}...</p>
                      </div>
                      <div>
                        <p className="text-gray-500 font-semibold mb-1">Scanned At</p>
                        <p className="text-gray-900 text-xs">
                          {new Date(student.scannedAt).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Footer Stats */}
        <div className="border-t border-gray-200 bg-gray-50 px-6 py-3 flex items-center justify-between text-sm">
          <span className="text-gray-700 font-semibold">
            {scannedStudents.length} Student{scannedStudents.length !== 1 ? 's' : ''} Scanned
          </span>
          <button
            onClick={onClose}
            className="px-6 py-2 bg-gray-700 hover:bg-gray-800 text-white font-semibold rounded-lg transition-colors"
          >
            Close
          </button>
        </div>

        {/* Confirmation Modal */}
        {confirmationModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full animate-slideUp">
              {/* Modal Header */}
              <div className="bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-4">
                <h3 className="text-xl font-bold text-white">Confirm Attendance</h3>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4">
                <div>
                  <p className="text-sm text-gray-500 font-semibold mb-1">Student</p>
                  <p className="text-lg font-bold text-gray-900">{confirmationModal.studentName}</p>
                </div>

                <div className="border-t border-gray-200 pt-4">
                  <p className="text-sm text-gray-500 font-semibold mb-3">Class Details</p>
                  <div className="space-y-2 bg-blue-50 p-4 rounded-lg">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">Class:</span>
                      <span className="font-semibold text-gray-900">{confirmationModal.classDetails.name}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">Teacher:</span>
                      <span className="font-semibold text-gray-900">{confirmationModal.classDetails.teacher}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">Room:</span>
                      <span className="font-semibold text-gray-900">{confirmationModal.classDetails.room}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">Time:</span>
                      <span className="font-semibold text-gray-900 text-sm">
                        {confirmationModal.classDetails.startTime} - {confirmationModal.classDetails.endTime}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="border-t border-gray-200 px-6 py-4 flex gap-3 justify-end">
                <button
                  onClick={() => setConfirmationModal(null)}
                  className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmMarkAttendance}
                  disabled={markingAttendanceFor === confirmationModal.studentUid}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {markingAttendanceFor === confirmationModal.studentUid ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      <span>Marking...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle size={16} />
                      <span>Confirm & Mark</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Custom Animations */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeIn { animation: fadeIn 0.3s ease-out; }
        .animate-slideUp { animation: slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1); }
        .animate-slideDown { animation: slideDown 0.3s ease-out; }
      `}</style>
    </div>
  );
};

export default TapToAttend;
