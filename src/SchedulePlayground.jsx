import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Calendar, X, Sparkles, Brain, Zap, ArrowRight, Clock, Users, MapPin, BookOpen, Plus, Save, Edit, Trash2, CheckCircle, AlertCircle, Download, FileText, FileSpreadsheet, Fingerprint, Shield, Smartphone, AlertTriangle, User, Search, RefreshCw, Zap as Bolt, Shield as ShieldCheck, Beaker, FlaskConical, Camera } from 'lucide-react';
import { db, auth } from './firebaseConfig';
import { ref, set, get, push, update, remove, onValue } from "firebase/database";
import { signInWithEmailAndPassword } from "firebase/auth";
import * as XLSX from 'xlsx';
import { isFingerprintAvailable, verifyFingerprint } from './fingerprintAuth';
import { generateDeviceFingerprint } from './deviceFingerprint';
import { sendRemoteVerificationEmail, sendEventInvitationEmail, sendRoutineUpdateEmailToTeachers } from './emailService';
import ScheduleAnalytics from './ScheduleAnalytics';
import scheduleClashDetection from './scheduleClashDetection';
import scheduleClashResolver from './scheduleClashResolver';
import ClashResolverPanel from './ClashResolverPanel';
import EventQRScanner from './components/EventQRScanner';
import ElectiveAssignmentSection from './components/ElectiveAssignmentSection';

// Reusable Autocomplete Input Component
const AutocompleteInput = ({ 
  value, 
  onChange, 
  options, 
  placeholder, 
  className,
  onSelect 
}) => {
  const [inputValue, setInputValue] = useState(value || '');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filteredOptions, setFilteredOptions] = useState([]);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const wrapperRef = useRef(null);

  useEffect(() => {
    setInputValue(value || '');
  }, [value]);

  useEffect(() => {
    if (inputValue && showSuggestions) {
      const filtered = options.filter(opt => 
        (opt.name || "").toLowerCase().includes((inputValue || "").toLowerCase())
      );
      setFilteredOptions(filtered);
      setHighlightedIndex(0);
    } else {
      setFilteredOptions([]);
    }
  }, [inputValue, options, showSuggestions]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInputChange = (e) => {
    const newValue = e.target.value;
    setInputValue(newValue);
    onChange(newValue);
    setShowSuggestions(true);
  };

  const handleSelect = (optionValue) => {
    setInputValue(optionValue);
    onChange(optionValue);
    if (onSelect) onSelect(optionValue);
    setShowSuggestions(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => 
        prev < filteredOptions.length - 1 ? prev + 1 : prev
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => prev > 0 ? prev - 1 : 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        handleSelect(filteredOptions[highlightedIndex].name);
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <input
        type="text"
        value={inputValue}
        onChange={handleInputChange}
        onFocus={() => setShowSuggestions(true)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={className}
      />
      {showSuggestions && filteredOptions.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-slate-800 border border-white/20 rounded-lg shadow-xl max-h-48 overflow-y-auto custom-scrollbar">
          {filteredOptions.map((option, index) => (
            <div
              key={option.id || index}
              onClick={() => handleSelect(option.name)}
              className={`px-3 py-2 text-sm cursor-pointer transition-colors ${
                index === highlightedIndex 
                  ? 'bg-blue-500/30 text-white' 
                  : 'text-white/80 hover:bg-white/10'
              }`}
            >
              {option.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const SchedulePlayground = () => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [view, setView] = useState('create'); // create, view, analytics, specialEvents

  // Special Events state
  const [specialEvents, setSpecialEvents] = useState([]);
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [newEvent, setNewEvent] = useState({
    title: '',
    description: '',
    venue: '',
    meetingLink: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '09:00',
    endTime: '11:00',
    allDay: false,
    invitedGroups: [],
    invitedStudents: [],
    collaborators: [],
    teacherShortCode: '',
    cancelRegularClasses: false
  });

  const [studentFilters, setStudentFilters] = useState({
    department: 'All',
    section: 'All',
    search: ''
  });

  const [activeAttendanceSessions, setActiveAttendanceSessions] = useState({});
  const [teacherData, setTeacherData] = useState(null);

  // Participant Management State
  const [showParticipantModal, setShowParticipantModal] = useState(false);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [selectedEventForParticipants, setSelectedEventForParticipants] = useState(null);
  const [eventQrBypassTimeCheck, setEventQrBypassTimeCheck] = useState(false);
  const [participantSearchQuery, setParticipantSearchQuery] = useState('');
  const [selectedParticipantIds, setSelectedParticipantIds] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [participantTab, setParticipantTab] = useState('all'); // all, accepted, declined, pending
  const [participantFilters, setParticipantFilters] = useState({
    department: '',
    year: '',
    semester: ''
  });

  // Dynamic participant filters
  const dynamicParticipantFilters = useMemo(() => {
    const departments = new Set();
    const years = new Set();
    const semesters = new Set();
    
    allStudents.forEach(student => {
      if (student.department && student.department !== 'N/A') departments.add(student.department);
      if (student.year && student.year !== 'N/A') years.add(String(student.year));
      if (student.semester && student.semester !== 'N/A') semesters.add(String(student.semester));
    });
    
    return {
      departments: Array.from(departments).sort(),
      years: Array.from(years).sort((a, b) => parseInt(a) - parseInt(b)),
      semesters: Array.from(semesters).sort((a, b) => parseInt(a) - parseInt(b))
    };
  }, [allStudents]);

  // Modal participant calculation for list and export
  const modalParticipants = useMemo(() => {
    if (!selectedEventForParticipants) return [];
    
    const responses = selectedEventForParticipants.responses || {};
    const invitedIds = selectedEventForParticipants.invitedStudents || [];
    let participants = [];
    
    if (participantTab === 'all') {
      const allParticipantIds = new Set([...invitedIds, ...Object.keys(responses)]);
      participants = Array.from(allParticipantIds).map(id => {
        const student = allStudents.find(s => s.uid === id);
        const status = responses[id]?.status || (invitedIds.includes(id) ? 'pending' : 'unknown');
        return {
          ...(student || {
            uid: id,
            name: `Unknown Student (${id.slice(0, 8)}...)`,
            department: 'N/A',
            regNo: 'N/A',
            year: 'N/A',
            semester: 'N/A'
          }),
          _status: status
        };
      });
    } else if (participantTab === 'history') {
      const history = selectedEventForParticipants.scanHistory || {};
      participants = Object.entries(history)
        .map(([historyKey, entry]) => {
          const student = allStudents.find(s => s.uid === entry.studentUid);
          // Replace colons with underscores to create valid Firebase keys
          const safeTimestamp = entry.timestamp?.replace(/:/g, '_') || Date.now();
          return {
            ...(student || {
              uid: entry.studentUid || `fail-${safeTimestamp}`,
              name: entry.studentName || (entry.status === 'failed' ? 'Failed Scan Attempt' : 'Unknown Student'),
              department: entry.error || 'N/A',
              regNo: 'N/A'
            }),
            _status: entry.status === 'success' ? 'attended' : 'declined',
            _timestamp: entry.timestamp,
            _error: entry.error,
            _historyKey: historyKey // Store the Firebase key for deletion
          };
        })
        .sort((a, b) => new Date(b._timestamp) - new Date(a._timestamp));
    } else if (participantTab === 'pending') {
      const respondedPendingIds = Object.entries(responses).filter(([, r]) => r.status === 'pending').map(([uid]) => uid);
      const noResponseIds = invitedIds.filter(id => !responses[id]);
      const pendingIds = Array.from(new Set([...respondedPendingIds, ...noResponseIds]));
      
      const existingParticipants = allStudents.filter(s => pendingIds.includes(s.uid)).map(s => ({...s, _status: 'pending'}));
      const missingIds = pendingIds.filter(id => !allStudents.find(s => s.uid === id));
      const placeholderParticipants = missingIds.map(id => ({
        uid: id,
        name: `Unknown Student (${id.slice(0, 8)}...)`,
        department: 'N/A',
        regNo: 'N/A',
        _status: 'pending'
      }));
      participants = [...existingParticipants, ...placeholderParticipants];
    } else {
      const targetIds = Object.entries(responses).filter(([, r]) => r.status === participantTab).map(([uid]) => uid);
      const existingParticipants = allStudents.filter(s => targetIds.includes(s.uid)).map(s => ({...s, _status: participantTab}));
      const missingIds = targetIds.filter(id => !allStudents.find(s => s.uid === id));
      const placeholderParticipants = missingIds.map(id => ({
        uid: id,
        name: `Unknown Student (${id.slice(0, 8)}...)`,
        department: 'N/A',
        regNo: 'N/A',
        _status: participantTab
      }));
      participants = [...existingParticipants, ...placeholderParticipants];
    }

    // Filter by attributes
    let filtered = participants;
    if (participantTab === 'all') {
      if (participantFilters.department) filtered = filtered.filter(s => s.department === participantFilters.department);
      if (participantFilters.year) filtered = filtered.filter(s => String(s.year) === participantFilters.year);
      if (participantFilters.semester) filtered = filtered.filter(s => String(s.semester) === participantFilters.semester);
    }

    // Filter by search query
    return filtered.filter(s => 
      (s.name || '').toLowerCase().includes(participantSearchQuery.toLowerCase()) ||
      (s.department || '').toLowerCase().includes(participantSearchQuery.toLowerCase()) ||
      (s.regNo || '').toLowerCase().includes(participantSearchQuery.toLowerCase())
    );
  }, [selectedEventForParticipants, participantTab, participantFilters, participantSearchQuery, allStudents]);

  useEffect(() => {
    const fetchTeacherData = async () => {
      if (auth.currentUser?.uid) {
        try {
          const teacherRef = ref(db, `teachers/${auth.currentUser.uid}`);
          const snapshot = await get(teacherRef);
          if (snapshot.exists()) {
            setTeacherData(snapshot.val());
          }
        } catch (error) {
          console.error('Error fetching teacher data:', error);
        }
      }
    };
    fetchTeacherData();
  }, []);

  useEffect(() => {
    const fetchStudents = async () => {
      setLoadingStudents(true);
      try {
        const usersRef = ref(db, 'users');
        const snapshot = await get(usersRef);
        if (snapshot.exists()) {
          const usersData = snapshot.val();
          const studentsList = Object.entries(usersData)
            .filter(([, user]) => user.userType === 'student' || user.role === 'student')
            .map(([uid, user]) => {
              const profile = user.profile || {};
              return {
                uid,
                ...user,
                // Flatten profile data for easy access with multiple fallback fields
                name: profile.name || user.fullName || user.name || user.email || 'Unknown Student',
                department: profile.department || user.department || user.stream || 'N/A',
                year: profile.year || user.year || user.yearOfStudy || 'N/A',
                semester: profile.semester || user.semester || 'N/A',
                section: profile.section || user.section || 'N/A',
                group: profile.group || user.group || null,
                regNo: profile.regNo || user.regNo || profile.enrollmentNo || user.enrollmentNo || 'N/A',
                enrollmentNo: profile.enrollmentNo || user.enrollmentNo || profile.regNo || user.regNo || 'N/A'
              };
            });
          setAllStudents(studentsList);
        }
      } catch (error) {
        console.error('Error fetching students:', error);
      } finally {
        setLoadingStudents(false);
      }
    };

    fetchStudents();
  }, []);

  useEffect(() => {
    if (showParticipantModal && selectedEventForParticipants && allStudents.length === 0) {
      const refetchStudents = async () => {
        setLoadingStudents(true);
        try {
          const usersRef = ref(db, 'users');
          const snapshot = await get(usersRef);
          if (snapshot.exists()) {
            const usersData = snapshot.val();
            const studentsList = Object.entries(usersData)
              .filter(([, user]) => user.userType === 'student' || user.role === 'student')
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
              });
            setAllStudents(studentsList);
          }
        } catch (error) {
          console.error('Error refetching students:', error);
        } finally {
          setLoadingStudents(false);
        }
      };
      refetchStudents();
    }
  }, [showParticipantModal, selectedEventForParticipants]);

  useEffect(() => {
    const eventsRef = ref(db, 'specialEvents');
    const unsubscribe = onValue(eventsRef, (snapshot) => {
      if (snapshot.exists()) {
        const events = Object.entries(snapshot.val()).map(([id, data]) => ({
          id,
          ...data
        }));
        setSpecialEvents(events);
      } else {
        setSpecialEvents([]);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (auth.currentUser) {
      const allSessionsRef = ref(db, 'activeAttendanceSessions');
      const unsubscribe = onValue(allSessionsRef, (snapshot) => {
        if (snapshot.exists()) {
          const allSessions = snapshot.val();
          const relevantSessions = {};
          
          // Flatten sessions from all teachers
          Object.entries(allSessions).forEach(([teacherId, sessions]) => {
            Object.entries(sessions).forEach(([sessionId, sessionData]) => {
              // If multiple teachers enable the same session, the last one wins in our local state
              // which is fine for just showing "Enabled" status
              relevantSessions[sessionId] = {
                ...sessionData,
                teacherId
              };
            });
          });
          
          setActiveAttendanceSessions(relevantSessions);
        } else {
          setActiveAttendanceSessions({});
        }
      });
      return () => unsubscribe();
    }
  }, []);

  const toggleEventAttendance = async (event) => {
    if (!auth.currentUser) return;

    const sessionId = event.id;
    const existingSession = activeAttendanceSessions[sessionId];
    
    try {
      if (existingSession) {
        // Only allow disabling if the current user is the one who enabled it 
        // OR the creator of the event
        if (existingSession.teacherId === auth.currentUser.uid || event.createdBy === auth.currentUser.uid) {
          await remove(ref(db, `activeAttendanceSessions/${existingSession.teacherId}/${sessionId}`));
          setSuccess(`Attendance for ${event.title} disabled.`);
        } else {
          setError('You can only disable attendance sessions that you enabled.');
        }
      } else {
        const sessionRef = ref(db, `activeAttendanceSessions/${auth.currentUser.uid}/${sessionId}`);
        await set(sessionRef, {
          sessionId: sessionId,
          subject: event.title,
          venue: event.venue,
          meetingLink: event.meetingLink || '',
          startTime: event.startTime,
          endTime: event.endTime,
          date: event.date,
          isSpecialEvent: true,
          periodNumber: 'Special',
          routineId: 'special_events',
          timestamp: new Date().toISOString()
        });
        setSuccess(`Attendance for ${event.title} enabled! Students can now mark their presence.`);
      }
      setTimeout(() => {
        setSuccess('');
        setError('');
      }, 3000);
    } catch (err) {
      console.error('Error toggling event attendance:', err);
      setError('Failed to update attendance status.');
    }
  };

  const handleReinviteParticipants = async (event, participantIds) => {
    if (!event || !participantIds.length) return;
    
    try {
      const updates = {};
      const now = new Date().toISOString();
      
      participantIds.forEach(uid => {
        // Reset response in event
        updates[`specialEvents/${event.id}/responses/${uid}`] = {
          status: 'pending',
          timestamp: now
        };
        
        // Update/Re-send notification
        const notificationData = {
          type: 'special_event_invite',
          eventId: event.id,
          title: event.title,
          message: event.description,
          venue: event.venue,
          startTime: event.startTime,
          endTime: event.endTime,
          meetingLink: event.meetingLink || '',
          date: event.date,
          status: 'pending',
          timestamp: now,
          reinvited: true
        };
        
        // Find existing notification to update or push new
        const notificationId = `reinvite_${event.id}_${Date.now()}_${uid}`;
        updates[`notifications/${uid}/${notificationId}`] = notificationData;
      });
      
      await update(ref(db), updates);
      setSuccess(`Re-invited ${participantIds.length} participant(s)`);
      setSelectedParticipantIds([]);
    } catch (error) {
      console.error('Error re-inviting participants:', error);
      setError('Failed to re-invite participants');
    }
  };

  const handleRemoveParticipants = async (event, participantIds, tab = 'all') => {
    if (!event || !participantIds.length || !window.confirm(`Are you sure you want to remove ${participantIds.length} participant(s)?`)) return;
    
    setLoading(true);
    try {
      const updates = {};
      
      // Check if we're removing from history tab
      if (tab === 'history') {
        // Remove from scanHistory using the history keys directly
        participantIds.forEach(historyKey => {
          updates[`specialEvents/${event.id}/scanHistory/${historyKey}`] = null;
        });
        
        await update(ref(db), updates);
        setSuccess(`Successfully removed ${participantIds.length} scan history entry(ies).`);
      } else {
        // Filter out invalid Firebase keys (containing ".", "#", "$", "/", "[", "]")
        const validParticipantIds = participantIds.filter(uid => {
          const invalidChars = /[.#$\/\[\]]/;
          return !invalidChars.test(uid);
        });

        if (validParticipantIds.length === 0) {
          setError('No valid participant IDs to remove');
          setLoading(false);
          return;
        }

        // Calculate final invitedStudents list
        let currentInvited = event.invitedStudents ? [...event.invitedStudents] : [];
        validParticipantIds.forEach(uid => {
          currentInvited = currentInvited.filter(id => id !== uid);
        });
        
        // Update invitedStudents list in the database
        updates[`specialEvents/${event.id}/invitedStudents`] = currentInvited;

        // Process each participant for thorough cleanup
        const cleanupPromises = validParticipantIds.map(async (uid) => {
          // 1. Remove from event responses
          updates[`specialEvents/${event.id}/responses/${uid}`] = null;
          
          // 2. Remove from acceptedStudents list (legacy path)
          updates[`specialEvents/${event.id}/acceptedStudents/${uid}`] = null;
          
          // 3. Remove from any attendance record for this event
          updates[`specialEvents/${event.id}/attendance/${uid}`] = null;
          
          // 4. Find and remove notifications for this event in the student's node
          // This is crucial because StudentDashboard relies on notifications to show special events
          try {
            const userNotifsRef = ref(db, `notifications/${uid}`);
            const snapshot = await get(userNotifsRef);
            if (snapshot.exists()) {
              const notifs = snapshot.val();
              Object.keys(notifs).forEach(notifId => {
                if (notifs[notifId].eventId === event.id) {
                  updates[`notifications/${uid}/${notifId}`] = null;
                }
              });
            }
          } catch (notifErr) {
            console.warn(`Could not fetch notifications for student ${uid}:`, notifErr);
          }
        });
        
        await Promise.all(cleanupPromises);
        
        // Apply all updates in a single transaction
        await update(ref(db), updates);
        
        setSuccess(`Successfully removed ${validParticipantIds.length} participant(s) and cleared all associated data.`);
      }
      
      setSelectedParticipantIds([]);
      
      // Refresh local state if necessary
      // If selectedEventForParticipants is part of a list that auto-updates, we're good
    } catch (error) {
      console.error('Error removing participants:', error);
      setError('Failed to remove participants and associated data');
    } finally {
      setLoading(false);
      setTimeout(() => setSuccess(''), 3000);
    }
  };

  const handleDownloadParticipants = (event, participants) => {
    if (!participants || !participants.length) {
      alert('No participant data to download');
      return;
    }

    const csvRows = [
      ['Name', 'Email', 'Registration Number', 'Department', 'Year', 'Semester', 'Status', 'Attended/Scanned At']
    ];

    participants.forEach(p => {
      csvRows.push([
        p.name || p.fullName || 'N/A',
        p.email || 'N/A',
        p.regNo || 'N/A',
        p.department || 'N/A',
        p.year || 'N/A',
        p.semester || 'N/A',
        p._status || 'N/A',
        p._timestamp || p.scannedAt || 'N/A'
      ]);
    });

    const csvContent = csvRows.map((row, rowIndex) => 
      row.map((cell, cellIndex) => {
        // Index 2 is Registration Number. Add tab prefix to data rows to prevent scientific notation in Excel.
        const value = String(cell).replace(/"/g, '""');
        if (rowIndex > 0 && cellIndex === 2) {
          return `"\t${value}"`;
        }
        return `"${value}"`;
      }).join(',')
    ).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `participants_${(event.title || '').replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClearScanHistory = async (event) => {
    if (!event) return;
    
    if (!window.confirm('Are you sure you want to clear all scan history for this event? This action cannot be undone.')) {
      return;
    }
    
    setLoading(true);
    try {
      await update(ref(db), {
        [`specialEvents/${event.id}/scanHistory`]: null
      });
      
      setSuccess('Successfully cleared scan history');
      setSelectedParticipantIds([]);
    } catch (error) {
      console.error('Error clearing scan history:', error);
      setError('Failed to clear scan history');
    } finally {
      setLoading(false);
      setTimeout(() => setSuccess(''), 3000);
    }
  };

  // Routine creation state
  const [routineConfig, setRoutineConfig] = useState({
    numberOfPeriods: 7,
    periodDuration: 50, // minutes
    schoolStartTime: '09:30',
    schoolEndTime: '16:10',
    breakDuration: 50, // minutes (lunch break)
    breakAfterPeriod: 4, // after which period the break occurs
    clusteredPeriods: 1, // periods that can be grouped together (up to 4)
    course: 'B.Tech',
    year: '1',
    stream: 'CSE',
    semester: '1',
    section: 'A',
    workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'] // Default to weekdays
  });

  // Ensure numeric values are properly handled
  const updateRoutineConfig = (updates) => {
    setRoutineConfig(prev => ({
      ...prev,
      ...updates,
      // Ensure numeric fields are numbers
      numberOfPeriods: typeof updates.numberOfPeriods === 'number' ? updates.numberOfPeriods : prev.numberOfPeriods,
      periodDuration: typeof updates.periodDuration === 'number' ? updates.periodDuration : prev.periodDuration,
      breakDuration: typeof updates.breakDuration === 'number' ? updates.breakDuration : prev.breakDuration,
      clusteredPeriods: typeof updates.clusteredPeriods === 'number' ? updates.clusteredPeriods : prev.clusteredPeriods
    }));
  };

  const [weeklyRoutine, setWeeklyRoutine] = useState({});
  const [generatedPeriods, setGeneratedPeriods] = useState([]);
  const [savedRoutines, setSavedRoutines] = useState([]);
  const [examRoutines, setExamRoutines] = useState([]);
  const [examRoutineData, setExamRoutineData] = useState({
    date: new Date().toISOString().split('T')[0],
    config: {
      year: '1',
      semester: '1',
      section: 'A',
      course: 'B.Tech'
    },
    exams: [
      { subject: '', teacher: '', room: '', startTime: '10:00', endTime: '13:00' }
    ]
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [detectedClashes, setDetectedClashes] = useState([]);
  const [clashStats, setClashStats] = useState({ total: 0, critical: 0, warning: 0 });
  const [showClashPanel, setShowClashPanel] = useState(true);
  const [autoDetectionEnabled, setAutoDetectionEnabled] = useState(true);
  const [showResolverPanel, setShowResolverPanel] = useState(false);
  const [editingCell, setEditingCell] = useState(null); // {day, period}
  const [editingRoutineId, setEditingRoutineId] = useState(null); // ID of routine being edited
  const [editingRoutineData, setEditingRoutineData] = useState(null); // Data of routine being edited inline
  const [cellData, setCellData] = useState({
    subject: '',
    teacher: '',
    roomNumber: '',
    labNumber: '',
    groupNumber: '',
    span: 1, // number of periods this class spans
    groupSubjects: {}, // {group1: subject1, group2: subject2} - for labs only
    groupTeachers: {}, // {group1: teacher1, group2: teacher2} - for labs only
    groupRooms: {}, // {group1: room1, group2: room2} - for labs only
    showGroupForms: false, // whether to show dynamic group forms
    isLab: false, // whether this period is a lab session
    isElective: false, // whether this period is an elective session
    electiveSubjects: [] // [{subject: 'Subject1', teacher: 'T1', room: 'R1'}, ...] - for electives only
  });
  const [showExportModal, setShowExportModal] = useState(false);
  const [excelBlob, setExcelBlob] = useState(null);
  const [googleTokenClient, setGoogleTokenClient] = useState(null);

  // Auto Routine Generation State
  const [showAutoGenerateModal, setShowAutoGenerateModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStatus, setGenerationStatus] = useState('');
  const [autoGenParams, setAutoGenParams] = useState({
    year: '1',
    semester: '1',
    department: 'CSE',
    section: 'A'
  });
  const [generatedRoutinePreview, setGeneratedRoutinePreview] = useState(null);

  // Authentication state for playground access
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authStep, setAuthStep] = useState('checking'); // 'checking', 'device', 'fingerprint', 'authenticated', 'denied'
  const [authError, setAuthError] = useState('');
  const [fingerprintAvailable, setFingerprintAvailable] = useState(false);
  const [fingerprintStatus, setFingerprintStatus] = useState(''); // 'verifying', 'success', 'failed'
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
    return window.location.hash.startsWith('#schedule-playground') && window.location.hash.includes('remoteSessionId');
  });
  const [mobileVerificationParams, setMobileVerificationParams] = useState({ sessionId: '', code: '' });
  const [mobileVerificationStatus, setMobileVerificationStatus] = useState('loading');
  const [mobileVerificationError, setMobileVerificationError] = useState('');
  const [mobileSessionData, setMobileSessionData] = useState(null);
  const [mobileFingerprintStatus, setMobileFingerprintStatus] = useState('idle');
  const [mobileFingerprintMessage, setMobileFingerprintMessage] = useState('');

  // Drag state for clash detection panel
  const [clashPanelPosition, setClashPanelPosition] = useState({ x: 0, y: 0 });
  const [isDraggingClashPanel, setIsDraggingClashPanel] = useState(false);
  const [dragOffsetClash, setDragOffsetClash] = useState({ x: 0, y: 0 });

  // Drag state for clash resolver panel
  const [resolverPanelPosition, setResolverPanelPosition] = useState({ x: 0, y: 0 });
  const [isDraggingResolverPanel, setIsDraggingResolverPanel] = useState(false);
  const [dragOffsetResolver, setDragOffsetResolver] = useState({ x: 0, y: 0 });

  const timeToMinutes = (timeStr) => {
    if (!timeStr) return 0;
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
  };

  // Weekly Special Events Memo
  const weekEvents = useMemo(() => {
    const eventsByDay = {};
    const startOfWeek = new Date(selectedDate);
    const day = startOfWeek.getDay();
    // Monday as start of week
    const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1); 
    startOfWeek.setDate(diff);
    
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    
    days.forEach((dayName, index) => {
      const date = new Date(startOfWeek);
      date.setDate(startOfWeek.getDate() + index);
      const dateStr = date.toISOString().split('T')[0];
      
      eventsByDay[dayName] = specialEvents.filter(e => {
        if (e.date !== dateStr) return false;
        
        // Only display special events in routine if they are active and user is organizer/collaborator
        const [endH, endM] = (e.endTime || '00:00').split(':').map(Number);
        const eventEnd = new Date(e.date);
        eventEnd.setHours(endH, endM, 0, 0);
        const isActive = eventEnd >= currentTime;
        
        const isAuthorized = auth.currentUser && (
          e.createdBy === auth.currentUser.uid || 
          (e.collaborators && e.collaborators.includes(auth.currentUser.uid))
        );
        
        return isActive && isAuthorized;
      });
    });
    
    return eventsByDay;
  }, [selectedDate, specialEvents, currentTime, auth.currentUser]);

  // Categorized Special Events (Active vs Finished)
  const categorizedEvents = useMemo(() => {
    const active = [];
    const finished = [];
    
    specialEvents.forEach(event => {
      // Create a date object for the event's end time
      const [endH, endM] = (event.endTime || '00:00').split(':').map(Number);
      const eventEnd = new Date(event.date);
      eventEnd.setHours(endH, endM, 0, 0);
      
      if (eventEnd < currentTime) {
        finished.push(event);
      } else {
        active.push(event);
      }
    });
    
    // Sort active by date and time (soonest first)
    active.sort((a, b) => {
      const dateA = new Date(`${a.date}T${a.startTime}`);
      const dateB = new Date(`${b.date}T${b.startTime}`);
      return dateA - dateB;
    });
    
    // Sort finished by date and time (most recent first)
    finished.sort((a, b) => {
      const dateA = new Date(`${a.date}T${a.endTime}`);
      const dateB = new Date(`${b.date}T${b.endTime}`);
      return dateB - dateA;
    });
    
    return { active, finished };
  }, [specialEvents, currentTime]);

  const renderEventCard = (event, isActiveSection) => {
    const isPast = !isActiveSection;
    
    // Check if event is ongoing based on current time
    let isOngoing = false;
    if (!isPast) {
      try {
        const [startH, startM] = (event.startTime || '00:00').split(':').map(Number);
        const [endH, endM] = (event.endTime || '00:00').split(':').map(Number);
        const eventStart = new Date(event.date);
        eventStart.setHours(startH, startM, 0, 0);
        const eventEnd = new Date(event.date);
        eventEnd.setHours(endH, endM, 0, 0);
        isOngoing = currentTime >= eventStart && currentTime <= eventEnd;
      } catch (e) {
        isOngoing = false;
      }
    }

    return (
      <div key={event.id} className={`group relative bg-white/10 border border-white/20 rounded-3xl p-6 hover:bg-white/15 transition-all duration-300 backdrop-blur-md ${isPast ? 'opacity-75' : ''}`}>
        <div className="flex justify-between items-start mb-4">
          <div className={`w-12 h-12 ${isPast ? 'bg-white/10' : 'bg-blue-500/20'} rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform`}>
            <Calendar className={`w-6 h-6 ${isPast ? 'text-white/40' : 'text-blue-400'}`} />
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                setEditingEvent(event);
                setNewEvent({
                  title: event.title || '',
                  description: event.description || '',
                  venue: event.venue || '',
                  meetingLink: event.meetingLink || '',
                  date: event.date || new Date().toISOString().split('T')[0],
                  startTime: event.startTime || '09:00',
                  endTime: event.endTime || '11:00',
                  allDay: event.allDay || false,
                  invitedGroups: event.invitedGroups || [],
                  invitedStudents: event.invitedStudents || [],
                  collaborators: event.collaborators || [],
                  teacherShortCode: event.teacherShortCode || '',
                  cancelRegularClasses: event.cancelRegularClasses || false
                });
                setShowEventModal(true);
              }}
              className="p-2 text-white/40 hover:text-blue-400 hover:bg-blue-400/10 rounded-xl transition-all"
              title="Edit Event"
            >
              <Edit className="w-5 h-5" />
            </button>
            <button
              onClick={async () => {
                if (window.confirm('Are you sure you want to delete this event?')) {
                  try {
                    await remove(ref(db, `specialEvents/${event.id}`));
                    // Update local state immediately
                    setSpecialEvents(prev => prev.filter(e => e.id !== event.id));
                    setSuccess('Event deleted successfully!');
                    setTimeout(() => setSuccess(''), 3000);
                  } catch (error) {
                    console.error('Error deleting event:', error);
                    setError('Failed to delete event. Please try again.');
                  }
                }
              }}
              className="p-2 text-white/40 hover:text-red-400 hover:bg-red-400/10 rounded-xl transition-all"
              title="Delete Event"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>

        <h3 className={`text-xl font-bold text-white mb-2 group-hover:text-blue-400 transition-colors ${isPast ? 'text-white/70' : ''}`}>
          {event.title}
        </h3>
        
        <p className="text-white/60 text-sm mb-4 line-clamp-2">
          {event.description}
        </p>

        <div className="space-y-2 mb-6">
          <div className="flex items-center text-sm text-white/70">
            <MapPin className="w-4 h-4 mr-2 text-blue-400" />
            {event.venue}
          </div>
          <div className="flex items-center text-sm text-white/70">
            <Clock className="w-4 h-4 mr-2 text-blue-400" />
            {event.date} • {event.startTime} - {event.endTime}
          </div>
          <div className="flex items-center text-sm text-white/70">
            <Users className="w-4 h-4 mr-2 text-blue-400" />
            {event.invitedGroups?.length || 0} Groups • {event.invitedStudents?.length || 0} Students
          </div>
          {event.meetingLink && (
            <div className="flex items-center text-sm text-blue-400 truncate">
              <Zap className="w-4 h-4 mr-2" />
              <a href={event.meetingLink} target="_blank" rel="noopener noreferrer" className="hover:underline">
                Meeting Link
              </a>
            </div>
          )}
        </div>

        <div className="flex flex-col space-y-3 mb-6">
          {(event.createdBy === auth.currentUser?.uid || (event.collaborators && event.collaborators.includes(auth.currentUser?.uid))) && (
            <button
              onClick={() => {
                setSelectedEventForParticipants(event);
                setShowParticipantModal(true);
                setSelectedParticipantIds([]);
                setParticipantSearchQuery('');
              }}
              className="w-full py-3 bg-white/5 border border-white/10 text-white hover:bg-white/10 rounded-xl font-bold flex items-center justify-center space-x-2 transition-all"
            >
              <Users className="w-4 h-4 text-blue-400" />
              <span>{isPast ? 'View Participants' : 'Manage Participants'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-white/10">
          <div className="text-xs text-white/40">
            Created {new Date(event.createdAt).toLocaleDateString()}
          </div>
          {isPast ? (
            <div className="px-3 py-1 bg-white/10 text-white/40 text-xs font-bold rounded-full">
              Finished
            </div>
          ) : (
            <div className={`px-3 py-1 ${isOngoing ? 'bg-green-500/20 text-green-400 animate-pulse' : 'bg-blue-500/20 text-blue-400'} text-xs font-bold rounded-full`}>
              {isOngoing ? 'Ongoing' : 'Upcoming'}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Initialize positions after component mounts
  useEffect(() => {
    // Set default positions (bottom-right for clash panel, top-right for resolver panel)
    setClashPanelPosition({ x: window.innerWidth - 384, y: window.innerHeight - 200 });
    setResolverPanelPosition({ x: window.innerWidth - 600, y: 180 });
  }, []);

  // Handle window resize to keep panels in bounds
  useEffect(() => {
    const handleResize = () => {
      setClashPanelPosition(prev => ({
        x: Math.min(Math.max(prev.x, 0), window.innerWidth - 384),
        y: Math.min(Math.max(prev.y, 0), window.innerHeight - 200)
      }));
      setResolverPanelPosition(prev => ({
        x: Math.min(Math.max(prev.x, 0), window.innerWidth - 600),
        y: Math.min(Math.max(prev.y, 0), window.innerHeight - 600)
      }));
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Drag event handlers for clash detection panel
  const handleClashPanelMouseDown = (e) => {
    setIsDraggingClashPanel(true);
    const rect = e.currentTarget.getBoundingClientRect();
    setDragOffsetClash({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
    e.preventDefault();
  };

  const handleClashPanelMouseMove = (e) => {
    if (!isDraggingClashPanel) return;
    
    const newX = e.clientX - dragOffsetClash.x;
    const newY = e.clientY - dragOffsetClash.y;
    
    // Keep panel within viewport bounds
    const maxX = window.innerWidth - 384; // panel width
    const maxY = window.innerHeight - 200; // panel height
    
    setClashPanelPosition({
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY))
    });
  };

  const handleClashPanelMouseUp = () => {
    setIsDraggingClashPanel(false);
  };

  // Touch event handlers for clash detection panel
  const handleClashPanelTouchStart = (e) => {
    setIsDraggingClashPanel(true);
    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    setDragOffsetClash({
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    });
    e.preventDefault();
  };

  const handleClashPanelTouchMove = (e) => {
    if (!isDraggingClashPanel) return;
    
    const touch = e.touches[0];
    const newX = touch.clientX - dragOffsetClash.x;
    const newY = touch.clientY - dragOffsetClash.y;
    
    // Keep panel within viewport bounds
    const maxX = window.innerWidth - 384; // panel width
    const maxY = window.innerHeight - 200; // panel height
    
    setClashPanelPosition({
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY))
    });
    e.preventDefault();
  };

  const handleClashPanelTouchEnd = () => {
    setIsDraggingClashPanel(false);
  };

  // Drag event handlers for clash resolver panel (will be passed as props)
  const handleResolverPanelMouseDown = (e) => {
    setIsDraggingResolverPanel(true);
    const rect = e.currentTarget.getBoundingClientRect();
    setDragOffsetResolver({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
    e.preventDefault();
  };

  const handleResolverPanelMouseMove = (e) => {
    if (!isDraggingResolverPanel) return;
    
    const newX = e.clientX - dragOffsetResolver.x;
    const newY = e.clientY - dragOffsetResolver.y;
    
    // Keep panel within viewport bounds
    const maxX = window.innerWidth - 600; // panel width
    const maxY = window.innerHeight - 600; // panel height
    
    setResolverPanelPosition({
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY))
    });
  };

  const handleResolverPanelMouseUp = () => {
    setIsDraggingResolverPanel(false);
  };

  // Touch event handlers for clash resolver panel
  const handleResolverPanelTouchStart = (e) => {
    setIsDraggingResolverPanel(true);
    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    setDragOffsetResolver({
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    });
    e.preventDefault();
  };

  const handleResolverPanelTouchMove = (e) => {
    if (!isDraggingResolverPanel) return;
    
    const touch = e.touches[0];
    const newX = touch.clientX - dragOffsetResolver.x;
    const newY = touch.clientY - dragOffsetResolver.y;
    
    // Keep panel within viewport bounds
    const maxX = window.innerWidth - 600; // panel width
    const maxY = window.innerHeight - 600; // panel height
    
    setResolverPanelPosition({
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY))
    });
    e.preventDefault();
  };

  const handleResolverPanelTouchEnd = () => {
    setIsDraggingResolverPanel(false);
  };

  // Add global mouse move/up listeners
  useEffect(() => {
    if (isDraggingClashPanel) {
      document.addEventListener('mousemove', handleClashPanelMouseMove);
      document.addEventListener('mouseup', handleClashPanelMouseUp);
      document.addEventListener('touchmove', handleClashPanelTouchMove);
      document.addEventListener('touchend', handleClashPanelTouchEnd);
      return () => {
        document.removeEventListener('mousemove', handleClashPanelMouseMove);
        document.removeEventListener('mouseup', handleClashPanelMouseUp);
        document.removeEventListener('touchmove', handleClashPanelTouchMove);
        document.removeEventListener('touchend', handleClashPanelTouchEnd);
      };
    }
  }, [isDraggingClashPanel, dragOffsetClash]);

  useEffect(() => {
    if (isDraggingResolverPanel) {
      document.addEventListener('mousemove', handleResolverPanelMouseMove);
      document.addEventListener('mouseup', handleResolverPanelMouseUp);
      document.addEventListener('touchmove', handleResolverPanelTouchMove);
      document.addEventListener('touchend', handleResolverPanelTouchEnd);
      return () => {
        document.removeEventListener('mousemove', handleResolverPanelMouseMove);
        document.removeEventListener('mouseup', handleResolverPanelMouseUp);
        document.removeEventListener('touchmove', handleResolverPanelTouchMove);
        document.removeEventListener('touchend', handleResolverPanelTouchEnd);
      };
    }
  }, [isDraggingResolverPanel, dragOffsetResolver]);

  // Teachers list for autocomplete
  const [teachers, setTeachers] = useState([]);
  const [teacherInputValue, setTeacherInputValue] = useState('');
  const [showTeacherSuggestions, setShowTeacherSuggestions] = useState(false);
  const [teacherValidationError, setTeacherValidationError] = useState('');
  const [inlineTeacherInputs, setInlineTeacherInputs] = useState({}); // For inline editing validation

  // Subjects and Rooms management
  const [subjects, setSubjects] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [newSubject, setNewSubject] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [showSubjectManager, setShowSubjectManager] = useState(false);
  const [showRoomManager, setShowRoomManager] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [roomSearch, setRoomSearch] = useState('');
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [editingRoomId, setEditingRoomId] = useState(null);
  const [editingSubjectValue, setEditingSubjectValue] = useState('');
  const [editingRoomValue, setEditingRoomValue] = useState('');

  // Available groups for dynamic selection
  const [availableGroups, setAvailableGroups] = useState([]);
  const [students, setStudents] = useState([]);

  const canShareRemoteLink = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Filter teachers based on input
  const filteredTeachers = teachers.filter(teacher =>
    (teacher.shortCode || "").toLowerCase().includes((teacherInputValue || "").toLowerCase()) ||
    (teacher.name || "").toLowerCase().includes((teacherInputValue || "").toLowerCase())
  );

  // Filter subjects and rooms based on search
  const filteredSubjects = subjects.filter(subject =>
    (subject.name || "").toLowerCase().includes((subjectSearch || "").toLowerCase())
  );

  const filteredRooms = rooms.filter(room =>
    (room.name || "").toLowerCase().includes((roomSearch || "").toLowerCase())
  );

  // Filtered students for Special Events modal
  const filteredStudents = useMemo(() => {
    return students.filter(student => {
      const matchesSearch = 
        (student.name || "").toLowerCase().includes((studentFilters.search || "").toLowerCase()) ||
        (student.email || "").toLowerCase().includes((studentFilters.search || "").toLowerCase()) ||
        (student.enrollmentNo && (student.enrollmentNo || "").toLowerCase().includes((studentFilters.search || "").toLowerCase()));
      
      const matchesDepartment = studentFilters.department === 'All' || student.department === studentFilters.department;
      const matchesSection = studentFilters.section === 'All' || student.section === studentFilters.section;
      
      return matchesSearch && matchesDepartment && matchesSection;
    });
  }, [students, studentFilters]);

  // Get unique departments and sections for filters
  const filterOptions = useMemo(() => {
    const departments = new Set(['All']);
    const sections = new Set(['All']);
    
    students.forEach(student => {
      if (student.department) departments.add(student.department);
      if (student.section) sections.add(student.section);
    });
    
    return {
      departments: Array.from(departments).sort(),
      sections: Array.from(sections).sort()
    };
  }, [students]);

  // Validate teacher shortcode
  const validateTeacher = (shortcode) => {
    if (!shortcode || shortcode.trim() === '') {
      setTeacherValidationError('');
      return true;
    }
    
    const teacherExists = teachers.some(teacher => 
      (teacher.shortCode || "").toLowerCase() === shortcode.trim().toLowerCase()
    );
    
    if (!teacherExists) {
      setTeacherValidationError('Invalid teacher shortcode');
      return false;
    }
    
    setTeacherValidationError('');
    return true;
  };

  // Handle teacher input change (for main editing)
  const handleTeacherInputChange = (value, onChange) => {
    setTeacherInputValue(value);
    setShowTeacherSuggestions(true);
    onChange(value);
    
    // Real-time validation
    validateTeacher(value);
  };

  // Handle teacher selection
  const handleTeacherSelect = (teacher, onChange) => {
    setTeacherInputValue(teacher.shortCode);
    setShowTeacherSuggestions(false);
    setTeacherValidationError('');
    onChange(teacher.shortCode);
  };

  // Handle inline teacher input change
  const handleInlineTeacherInputChange = (value, day, period, updateFunc, groupSuffix = '') => {
    const key = `${day}-${period}${groupSuffix ? `-${groupSuffix}` : ''}`;
    setInlineTeacherInputs(prev => ({
      ...prev,
      [key]: value
    }));
    updateFunc(value);

    // Real-time validation for inline editing
    if (value && value.trim() !== '') {
      const teacherExists = teachers.some(teacher =>
        (teacher.shortCode || "").toLowerCase() === value.trim().toLowerCase()
      );
      if (!teacherExists) {
        setError(`Teacher with shortcode "${value}" does not exist. Please select a valid teacher.`);
      } else {
        setError(''); // Clear error if valid
      }
    } else {
      setError(''); // Clear error if empty
    }
  };

  // Fetch teachers for autocomplete with real-time listener
  useEffect(() => {
    const teachersRef = ref(db, 'teachers');
    const unsubscribe = onValue(teachersRef, (snapshot) => {
      if (snapshot.exists()) {
        const teachersData = snapshot.val();
        const teachersList = Object.entries(teachersData)
          .map(([uid, data]) => {
            const profile = data.profile || {};
            return {
              uid,
              profile, // Keep profile object for expertise matching
              shortCode: profile.shortCode || data.shortCode || uid.substring(0, 5).toUpperCase(),
              name: profile.name || data.name || data.email || 'Unknown Teacher',
              email: data.email || profile.email || '',
              expertise: profile.expertise || data.expertise || '' // Also flatten expertise for easier access
            };
          })
          .filter(teacher => teacher.shortCode.trim() !== '');
        setTeachers(teachersList);
      }
    }, (error) => {
      console.error('Error listening to teachers:', error);
    });

    return () => unsubscribe();
  }, []);

  // Fetch subjects
  const fetchSubjects = async () => {
    try {
      const subjectsRef = ref(db, 'subjects');
      const snapshot = await get(subjectsRef);
      if (snapshot.exists()) {
        const subjectsData = snapshot.val();
        const subjectsList = Object.entries(subjectsData).map(([id, data]) => {
          // Compatibility check for both old string format and new object format
          if (typeof data === 'string') {
            return { id, name: data, type: 'regular' };
          }
          return { id, ...data };
        });
        setSubjects(subjectsList);
      } else {
        setSubjects([]);
      }
    } catch (error) {
      console.error('Error fetching subjects:', error);
    }
  };

  // Fetch rooms
  const fetchRooms = async () => {
    try {
      const roomsRef = ref(db, 'rooms');
      const snapshot = await get(roomsRef);
      if (snapshot.exists()) {
        const roomsData = snapshot.val();
        const roomsList = Object.entries(roomsData).map(([id, data]) => {
          // Compatibility check for both old string format and new object format
          if (typeof data === 'string') {
            return { id, name: data, type: 'regular' };
          }
          return { id, ...data };
        });
        setRooms(roomsList);
      } else {
        setRooms([]);
      }
    } catch (error) {
      console.error('Error fetching rooms:', error);
    }
  };

  // Add Subject
  const addSubject = async () => {
    if (!newSubject.trim()) return;
    
    // Duplicate check
    if (subjects.some(s => (s.name || "").toLowerCase() === newSubject.trim().toLowerCase())) {
      setError(`Subject "${newSubject}" already exists!`);
      return;
    }

    try {
      const subjectsRef = ref(db, 'subjects');
      const newSubjectRef = push(subjectsRef);
      await set(newSubjectRef, {
        name: newSubject.trim(),
        type: 'regular'
      });
      setNewSubject('');
      fetchSubjects();
      setSuccess('Subject added successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error adding subject:', error);
      setError('Failed to add subject');
    }
  };

  const toggleSubjectType = async (id, currentType) => {
    try {
      const subjectRef = ref(db, `subjects/${id}`);
      const subjectToUpdate = subjects.find(s => s.id === id);
      const newType = currentType === 'elective' ? 'regular' : 'elective';
      await update(subjectRef, { 
        type: newType,
        name: subjectToUpdate?.name || ''
      });
      fetchSubjects();
      setSuccess(`Subject marked as ${newType === 'elective' ? 'Elective' : 'Regular'}`);
      setTimeout(() => setSuccess(''), 2000);
    } catch (error) {
      console.error('Error toggling subject type:', error);
      setError('Failed to update subject type');
    }
  };

  // Delete Subject
  const deleteSubject = async (id) => {
    try {
      const subjectRef = ref(db, `subjects/${id}`);
      await remove(subjectRef);
      fetchSubjects();
      setSuccess('Subject deleted successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error deleting subject:', error);
      setError('Failed to delete subject');
    }
  };

  // Add Room
  const addRoom = async () => {
    if (!newRoom.trim()) return;

    // Duplicate check
    if (rooms.some(r => (r.name || "").toLowerCase() === newRoom.trim().toLowerCase())) {
      setError(`Room "${newRoom}" already exists!`);
      return;
    }

    try {
      const roomsRef = ref(db, 'rooms');
      const newRoomRef = push(roomsRef);
      await set(newRoomRef, {
        name: newRoom.trim(),
        type: 'regular'
      });
      setNewRoom('');
      fetchRooms();
      setSuccess('Room added successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error adding room:', error);
      setError('Failed to add room');
    }
  };

  const toggleRoomType = async (id, currentType) => {
    try {
      const roomRef = ref(db, `rooms/${id}`);
      const roomToUpdate = rooms.find(r => r.id === id);
      const newType = currentType === 'lab' ? 'regular' : 'lab';
      await update(roomRef, { 
        type: newType,
        name: roomToUpdate?.name || ''
      });
      fetchRooms();
      setSuccess(`Room marked as ${newType === 'lab' ? 'Laboratory' : 'Regular Class'}`);
      setTimeout(() => setSuccess(''), 2000);
    } catch (error) {
      console.error('Error toggling room type:', error);
      setError('Failed to update room type');
    }
  };

  // Delete Room
  const deleteRoom = async (id) => {
    try {
      const roomRef = ref(db, `rooms/${id}`);
      await remove(roomRef);
      fetchRooms();
      setSuccess('Room deleted successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error deleting room:', error);
      setError('Failed to delete room');
    }
  };

  // Update Subject
  const updateSubject = async (id, newName) => {
    if (!newName.trim()) return;

    // Duplicate check
    if (subjects.some(s => s.id !== id && (s.name || "").toLowerCase() === newName.trim().toLowerCase())) {
      setError(`Subject "${newName}" already exists!`);
      return;
    }

    try {
      const subjectRef = ref(db, `subjects/${id}`);
      const subjectToUpdate = subjects.find(s => s.id === id);
      await update(subjectRef, { 
        name: newName.trim(),
        type: subjectToUpdate?.type || 'regular'
      });
      fetchSubjects();
      setSuccess('Subject updated successfully');
      setEditingSubjectId(null);
      setEditingSubjectValue('');
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error updating subject:', error);
      setError('Failed to update subject');
    }
  };

  // Update Room
  const updateRoom = async (id, newName) => {
    if (!newName.trim()) return;

    // Duplicate check
    if (rooms.some(r => r.id !== id && (r.name || "").toLowerCase() === newName.trim().toLowerCase())) {
      setError(`Room "${newName}" already exists!`);
      return;
    }

    try {
      const roomRef = ref(db, `rooms/${id}`);
      const roomToUpdate = rooms.find(r => r.id === id);
      await update(roomRef, { 
        name: newName.trim(),
        type: roomToUpdate?.type || 'regular'
      });
      fetchRooms();
      setSuccess('Room updated successfully');
      setEditingRoomId(null);
      setEditingRoomValue('');
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error updating room:', error);
      setError('Failed to update room');
    }
  };

  // Fetch students and available groups dynamically
  const fetchAvailableGroups = async () => {
    try {
      // Fetch students
      const studentsRef = ref(db, 'users');
      const studentsSnapshot = await get(studentsRef);
      const studentsList = [];
      
      if (studentsSnapshot.exists()) {
        const studentsData = studentsSnapshot.val();
        Object.entries(studentsData).forEach(([uid, data]) => {
          if (data.userType === 'student' || data.role === 'student') {
            const profile = data.profile || {};
            studentsList.push({
              uid,
              ...data,
              // Flatten profile data for easy access with multiple fallback fields
              name: profile.name || data.fullName || data.name || data.email || 'Unknown Student',
              email: data.email || 'No Email',
              department: profile.department || data.department || data.stream || data.course || 'N/A',
              year: profile.year || data.year || data.yearOfStudy || profile.yearOfStudy || 'N/A',
              semester: profile.semester || data.semester || profile.sem || 'N/A',
              section: profile.section || data.section || 'N/A',
              group: profile.group || data.group || null,
              regNo: profile.regNo || data.regNo || profile.enrollmentNo || data.enrollmentNo || 'N/A',
              enrollmentNo: profile.enrollmentNo || data.enrollmentNo || profile.regNo || data.regNo || 'N/A'
            });
          }
        });
      }
      setStudents(studentsList);

      // Extract unique groups from students
      const groups = new Set();
      studentsList.forEach(student => {
        if (student.group) {
          groups.add(student.group);
        }
      });

      // Also extract groups from existing routines
      savedRoutines.forEach(routine => {
        Object.values(routine.schedule || {}).forEach(dayData => {
          Object.values(dayData || {}).forEach(periodData => {
            if (periodData.groupNumber) {
              periodData.groupNumber.split(',').forEach(group => {
                groups.add(`C${group.trim()}`);
              });
            }
          });
        });
      });

      // Convert to sorted array
      const sortedGroups = Array.from(groups).sort((a, b) => {
        // Extract numbers from group names for proper sorting
        const numA = parseInt(String(a || '').replace(/\D/g, '')) || 0;
        const numB = parseInt(String(b || '').replace(/\D/g, '')) || 0;
        return numA - numB;
      });

      // If no groups found, create default groups
      if (sortedGroups.length === 0) {
        const defaultGroups = [];
        for (let i = 1; i <= 10; i++) {
          defaultGroups.push(`C${i}`);
        }
        setAvailableGroups(defaultGroups);
      } else {
        setAvailableGroups(sortedGroups);
      }
    } catch (error) {
      console.error('Error fetching available groups:', error);
      // Fallback to default groups if fetch fails
      const defaultGroups = [];
      for (let i = 1; i <= 10; i++) {
        defaultGroups.push(`C${i}`);
      }
      setAvailableGroups(defaultGroups);
    }
  };

  const remoteStepStatus = useMemo(() => {
    const deviceStatus = deviceVerificationStatus === 'success' ? 'done' : deviceVerificationStatus === 'verifying' ? 'active' : deviceVerificationStatus === 'failed' ? 'failed' : 'pending';
    const emailStatus = remoteEmailStatus === 'sent' ? 'done' : remoteEmailStatus === 'sending' ? 'active' : remoteEmailStatus === 'failed' ? 'failed' : 'pending';
    const phoneStatus = remoteVerificationStatus === 'verified'
      ? 'done'
      : (remoteVerificationStatus === 'pending' || remoteVerificationStatus === 'link_sent')
        ? 'active'
        : remoteVerificationStatus === 'failed'
          ? 'failed'
          : 'pending';
    return [
      {
        label: 'Step 1 • Device verification',
        status: deviceStatus,
        description: 'Confirming registered hardware fingerprint'
      },
      {
        label: teacherContactEmail ? `Step 2 • Emailing ${teacherContactEmail}` : 'Step 2 • Emailing registered address',
        status: emailStatus,
        description: 'Secure verification link sent automatically'
      },
      {
        label: 'Step 3 • Phone fingerprint approval',
        status: phoneStatus,
        description: 'Approve on your trusted phone to continue'
      }
    ];
  }, [deviceVerificationStatus, remoteEmailStatus, remoteVerificationStatus, teacherContactEmail]);

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({
    year: '',
    semester: '',
    section: '',
    workingDays: [],
    status: ''
  });

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Load saved routines on component mount
  useEffect(() => {
    loadSavedRoutines();
    loadExamRoutines();
    fetchSubjects();
    fetchRooms();
    fetchAvailableGroups();
  }, []);

  // Check authentication on component mount
  useEffect(() => {
    checkAuthentication();
  }, []);

  // Load initial bypass state from Firebase
  useEffect(() => {
    const currentUid = auth.currentUser?.uid;
    if (currentUid) {
      const bypassRef = ref(db, `teachers/${currentUid}/qrScannerSettings/bypassTimeCheck`);
      get(bypassRef).then(snapshot => {
        if (snapshot.exists()) {
          setEventQrBypassTimeCheck(snapshot.val());
        }
      }).catch(error => {
        console.error('Error loading bypass state:', error);
      });

      // Listen for real-time updates
      const unsubscribe = onValue(bypassRef, (snapshot) => {
        if (snapshot.exists()) {
          setEventQrBypassTimeCheck(snapshot.val());
        }
      });

      return () => unsubscribe();
    }
  }, [auth.currentUser?.uid]);

  // Update bypass state in Firebase
  const handleBypassToggle = (newState) => {
    const currentUid = auth.currentUser?.uid;
    if (currentUid) {
      const bypassRef = ref(db, `teachers/${currentUid}/qrScannerSettings/bypassTimeCheck`);
      set(bypassRef, newState)
        .then(() => {
          console.log('Bypass state updated to:', newState);
          setEventQrBypassTimeCheck(newState);
        })
        .catch(error => {
          console.error('Error updating bypass state:', error);
        });
    } else {
      // If no currentUid (offline mode), just update local state
      setEventQrBypassTimeCheck(newState);
    }
  };

  useEffect(() => {
    if (window.location.hash.startsWith('#schedule-playground')) {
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

  // Load Google API
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || clientId === 'your-google-client-id-here') {
      console.warn('Google Client ID not set. Google Drive and Sheets integration will not work.');
      return;
    }

    const loadGapi = () => {
      if (!window.google || !window.gapi) {
        console.warn('Google APIs not yet loaded, retrying...');
        setTimeout(loadGapi, 500);
        return;
      }

      // Initialize Google Identity Services
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (response) => {
          if (response.access_token) {
            window.gapi.client.setToken({ access_token: response.access_token });
            console.log('Google API authenticated');
          }
        }
      });
      setGoogleTokenClient(tokenClient);

      // Load GAPI
      window.gapi.load('client', () => {
        window.gapi.client.init({
          apiKey: import.meta.env.VITE_GOOGLE_API_KEY || '',
          discoveryDocs: ['https://www.googleapis.com/discovery/v1/apis/drive/v3/rest']
        }).then(() => {
          console.log('Google API initialized');
        }).catch((error) => {
          console.error('Error initializing Google API:', error);
        });
      });
    };

    if (window.google && window.gapi) {
      loadGapi();
    } else {
      window.addEventListener('load', loadGapi);
    }
   }, []);


   // Filtered routines for search and filters
   const filteredRoutines = useMemo(() => {
     return savedRoutines.filter(routine => {
       // Check filters
       if (filters.year && routine.config.year !== filters.year) return false;
       if (filters.semester && routine.config.semester !== filters.semester) return false;
       if (filters.section && routine.config.section !== filters.section) return false;
       if (filters.workingDays.length > 0 && !filters.workingDays.every(day => routine.config.workingDays.includes(day))) return false;
       if (filters.status && routine.status !== filters.status) return false;

       // Check search query
       if (searchQuery) {
         const query = searchQuery.toLowerCase();
         // Check routine config
         const configStr = JSON.stringify(routine.config).toLowerCase();
         if (configStr.includes(query)) return true;

         // Check periods and schedule
         for (const day of routine.config.workingDays) {
           for (const periodNum in routine.schedule[day]) {
             const cell = routine.schedule[day][periodNum];
             if (cell) {
               const cellStr = JSON.stringify(cell).toLowerCase();
               if (cellStr.includes(query)) return true;
             }
           }
         }
         return false;
       }
       return true;
     });
   }, [savedRoutines, searchQuery, filters]);


   // Auto-generate periods when relevant data changes
  useEffect(() => {
    if ((routineConfig.schoolStartTime || '09:00') && (routineConfig.schoolEndTime || '15:00') && (routineConfig.numberOfPeriods || 6) > 0) {
      generatePeriodSchedule();
      initializeWeeklyRoutine();
    }
  }, [routineConfig.schoolStartTime, routineConfig.schoolEndTime, routineConfig.numberOfPeriods, routineConfig.periodDuration, routineConfig.breakDuration, routineConfig.workingDays]);

  useEffect(() => {
    if (autoDetectionEnabled && generatedPeriods.length > 0 && Object.keys(weeklyRoutine).length > 0) {
      const clashes = scheduleClashDetection.detectAllClashes(
        weeklyRoutine,
        routineConfig,
        generatedPeriods,
        savedRoutines
      );
      setDetectedClashes(clashes);
      setClashStats(scheduleClashDetection.getClashStats(clashes));
    }
  }, [weeklyRoutine, routineConfig, generatedPeriods, savedRoutines, autoDetectionEnabled]);

  // Refetch available groups when savedRoutines changes
  useEffect(() => {
    if (savedRoutines.length > 0) {
      fetchAvailableGroups();
    }
  }, [savedRoutines]);

  // Generate period schedule based on school timings
  const generatePeriodSchedule = () => {
    try {
      const periods = [];
      const startTimeStr = routineConfig.schoolStartTime || '09:00';
      const periodDuration = (routineConfig.periodDuration || 45) * 60 * 1000; // Convert to milliseconds
      const breakDuration = (routineConfig.breakDuration || 60) * 60 * 1000;
      const breakAfterPeriod = routineConfig.breakAfterPeriod || 3;
      const numPeriods = routineConfig.numberOfPeriods || 6;

      const startTime = new Date(`2000-01-01T${startTimeStr}:00`);
      let currentTime = new Date(startTime);

      for (let i = 1; i <= numPeriods; i++) {
        const periodStart = new Date(currentTime);
        const periodEnd = new Date(currentTime.getTime() + periodDuration);

        periods.push({
          periodNumber: i,
          startTime: periodStart.toTimeString().slice(0, 5),
          endTime: periodEnd.toTimeString().slice(0, 5),
          subject: '',
          teacher: '',
          room: '',
          lab: '',
          group: ''
        });

        // Add break only after the specified period
        if (i === breakAfterPeriod && i < numPeriods) {
          currentTime = new Date(periodEnd.getTime() + breakDuration);
        } else if (i < numPeriods) {
          currentTime = new Date(periodEnd);
        }
      }

      setGeneratedPeriods(periods);
    } catch (error) {
      console.error('Error generating period schedule:', error);
      setError('Error generating schedule. Please check your configuration.');
    }
  };

  // Load saved weekly routines and special events from Firebase
  const loadSavedRoutines = async () => {
    try {
      const routinesRef = ref(db, 'weeklyRoutines');
      const snapshot = await get(routinesRef);
      if (snapshot.exists()) {
        const routines = Object.entries(snapshot.val()).map(([id, data]) => ({
          id,
          ...data
        }));
        setSavedRoutines(routines);
      }
    } catch (error) {
      console.error('Error loading routines:', error);
      setError('Failed to load saved routines');
    }
  };

  const loadExamRoutines = async () => {
    try {
      const examRef = ref(db, 'examRoutines');
      const snapshot = await get(examRef);
      if (snapshot.exists()) {
        const routines = Object.entries(snapshot.val()).map(([id, data]) => ({
          id,
          ...data
        }));
        setExamRoutines(routines);
      } else {
        setExamRoutines([]);
      }
    } catch (error) {
      console.error('Error loading exam routines:', error);
    }
  };

  const saveExamRoutine = async () => {
    if (examRoutineData.exams.some(e => !e.subject || !e.teacher || !e.room)) {
      setError('Please fill in all fields for each exam slot');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const examRef = ref(db, 'examRoutines');
      const newExamRef = push(examRef);
      await set(newExamRef, {
        ...examRoutineData,
        createdAt: new Date().toISOString(),
        createdBy: auth.currentUser?.uid || 'teacher'
      });
      
      setSuccess('Exam routine saved successfully!');
      setExamRoutineData({
        date: new Date().toISOString().split('T')[0],
        config: { year: '1', semester: '1', section: 'A', course: 'B.Tech' },
        exams: [{ subject: '', teacher: '', room: '', startTime: '10:00', endTime: '13:00' }]
      });
      loadExamRoutines();
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error saving exam routine:', error);
      setError('Failed to save exam routine');
    } finally {
      setLoading(false);
    }
  };

  const deleteExamRoutine = async (id) => {
    if (!window.confirm('Are you sure you want to delete this exam routine?')) return;
    
    try {
      await remove(ref(db, `examRoutines/${id}`));
      setSuccess('Exam routine deleted successfully');
      loadExamRoutines();
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error deleting exam routine:', error);
      setError('Failed to delete exam routine');
    }
  };

  // Save weekly routine to Firebase
  const saveWeeklyRoutine = async () => {
    // Check if at least one period has data
    let hasData = false;
    Object.values(weeklyRoutine).forEach(dayData => {
      Object.values(dayData).forEach(periodData => {
        if (periodData.subject || periodData.teacher || periodData.isLab || periodData.groupNumber || periodData.isElective || (periodData.electiveSubjects && periodData.electiveSubjects.length > 0)) {
          hasData = true;
        }
      });
    });

    if (!hasData) {
      setError('Please assign at least one subject, teacher, lab session, or elective to create a routine');
      return;
    }

    // Validate all teacher assignments
    const invalidTeachers = [];
    Object.values(weeklyRoutine).forEach(dayData => {
      Object.values(dayData).forEach(periodData => {
        // Check main teacher
        if (periodData.teacher && periodData.teacher.trim() !== '') {
          const teacherExists = teachers.some(teacher =>
            (teacher.shortCode || "").toLowerCase() === (periodData.teacher || "").trim().toLowerCase()
          );

          if (!teacherExists && !invalidTeachers.includes(periodData.teacher.trim())) {
            invalidTeachers.push(periodData.teacher.trim());
          }
        }
        // Check group teachers
        if (periodData.groupTeachers) {
          Object.values(periodData.groupTeachers).forEach(teacherShortcode => {
            if (teacherShortcode && teacherShortcode.trim() !== '') {
              const teacherExists = teachers.some(teacher =>
                (teacher.shortCode || "").toLowerCase() === (teacherShortcode || "").trim().toLowerCase()
              );

              if (!teacherExists && !invalidTeachers.includes(teacherShortcode.trim())) {
                invalidTeachers.push(teacherShortcode.trim());
              }
            }
          });
        }
        // Check elective teachers
        if (periodData.electiveSubjects && periodData.electiveSubjects.length > 0) {
          periodData.electiveSubjects.forEach(elective => {
            if (elective.teacher && elective.teacher.trim() !== '') {
              const teacherExists = teachers.some(teacher =>
                (teacher.shortCode || "").toLowerCase() === (elective.teacher || "").trim().toLowerCase()
              );

              if (!teacherExists && !invalidTeachers.includes(elective.teacher.trim())) {
                invalidTeachers.push(elective.teacher.trim());
              }
            }
          });
        }
      });
    });

    if (invalidTeachers.length > 0) {
      setError(`The following teacher shortcodes do not exist: ${invalidTeachers.join(', ')}. Please fix these before saving.`);
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const routineToSave = {
        config: routineConfig,
        schedule: weeklyRoutine,
        periods: generatedPeriods,
        status: 'finalized', // Mark as finalized
        createdAt: editingRoutineId ? undefined : new Date().toISOString(), // Keep original createdAt when updating
        updatedAt: new Date().toISOString(),
        createdBy: 'teacher' // In a real app, this would be the current user
      };

      if (editingRoutineId) {
        // Update existing routine - Send email notification to all teachers
        await update(ref(db, `weeklyRoutines/${editingRoutineId}`), routineToSave);
        setSuccess('Weekly routine updated successfully! Dispatching emails...');
        
        // Send routine update email to all teachers during updates
        if (teachers && teachers.length > 0) {
          sendRoutineUpdateEmailToTeachers(routineToSave, teachers).then(result => {
            if (result.success) {
              setSuccess(prev => `Weekly routine updated and notifications sent to ${result.sent} faculty members.`);
            }
          }).catch(err => {
            console.error("Email dispatch failed:", err);
          });
        }
      } else {
        // Create new routine - Send email only during creation
        const routineRef = push(ref(db, 'weeklyRoutines'));
        routineToSave.createdAt = new Date().toISOString();
        await set(routineRef, routineToSave);
        setSuccess('Weekly routine saved successfully! Dispatching emails...');
        
        // Send routine update email to all teachers ONLY during creation
        if (teachers && teachers.length > 0) {
          sendRoutineUpdateEmailToTeachers(routineToSave, teachers).then(result => {
            if (result.success) {
              setSuccess(prev => `Weekly routine saved and official notifications sent to ${result.sent} faculty members.`);
            }
          }).catch(err => {
            console.error("Email dispatch failed:", err);
          });
        }
      }

      loadSavedRoutines(); // Refresh the list

      // Reset form and exit edit mode
      setRoutineConfig({
        numberOfPeriods: 6,
        periodDuration: 45,
        schoolStartTime: '09:00',
        schoolEndTime: '15:00',
        breakDuration: 60,
        breakAfterPeriod: 3,
        clusteredPeriods: 1,
        course: '',
        year: '1',
        stream: '',
        semester: '1',
        section: 'A',
        workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
      });
      setWeeklyRoutine({});
      setGeneratedPeriods([]);
      setEditingRoutineId(null);

    } catch (error) {
      console.error('Error saving routine:', error);
      setError('Failed to save routine. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Save routine as draft
  const saveAsDraft = async () => {
    // Check if at least one period has data OR config is filled
    let hasData = false;
    Object.values(weeklyRoutine).forEach(dayData => {
      Object.values(dayData).forEach(periodData => {
        if (periodData.subject || periodData.teacher || periodData.isLab || periodData.groupNumber || periodData.isElective || (periodData.electiveSubjects && periodData.electiveSubjects.length > 0)) {
          hasData = true;
        }
      });
    });

    // Allow saving draft even without schedule data if config is filled
    const hasConfig = routineConfig.course || routineConfig.year || routineConfig.semester || routineConfig.section;

    if (!hasData && !hasConfig) {
      setError('Please fill in at least the basic configuration or add some schedule data to save as draft');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const routineToSave = {
        config: routineConfig,
        schedule: weeklyRoutine,
        periods: generatedPeriods,
        status: 'draft', // Mark as draft
        createdAt: editingRoutineId ? undefined : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: 'teacher'
      };

      if (editingRoutineId) {
        // Update existing draft
        await update(ref(db, `weeklyRoutines/${editingRoutineId}`), routineToSave);
        setSuccess('Draft updated successfully!');
      } else {
        // Create new draft
        const routineRef = push(ref(db, 'weeklyRoutines'));
        routineToSave.createdAt = new Date().toISOString();
        await set(routineRef, routineToSave);
        setSuccess('Routine saved as draft! You can continue editing it later.');
      }

      loadSavedRoutines(); // Refresh the list

      // Reset form and exit edit mode
      setRoutineConfig({
        numberOfPeriods: 6,
        periodDuration: 45,
        schoolStartTime: '09:00',
        schoolEndTime: '15:00',
        breakDuration: 60,
        breakAfterPeriod: 3,
        clusteredPeriods: 1,
        course: '',
        year: '1',
        stream: '',
        semester: '1',
        section: 'A',
        workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
      });
      setWeeklyRoutine({});
      setGeneratedPeriods([]);
      setEditingRoutineId(null);

    } catch (error) {
      console.error('Error saving draft:', error);
      setError('Failed to save draft. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Finalize a draft routine
  const finalizeDraft = async (routineId) => {
    if (!confirm('Are you sure you want to finalize this draft? This will send notifications to all teachers.')) return;

    try {
      const routine = savedRoutines.find(r => r.id === routineId);
      if (!routine) {
        setError('Draft not found');
        return;
      }

      // Validate all teacher assignments before finalizing
      const invalidTeachers = [];
      Object.values(routine.schedule || {}).forEach(dayData => {
        Object.values(dayData || {}).forEach(periodData => {
          // Check main teacher
          if (periodData.teacher && periodData.teacher.trim() !== '') {
            const teacherExists = teachers.some(teacher =>
              (teacher.shortCode || "").toLowerCase() === (periodData.teacher || "").trim().toLowerCase()
            );

            if (!teacherExists && !invalidTeachers.includes(periodData.teacher.trim())) {
              invalidTeachers.push(periodData.teacher.trim());
            }
          }
          // Check group teachers
          if (periodData.groupTeachers) {
            Object.values(periodData.groupTeachers).forEach(teacherShortcode => {
              if (teacherShortcode && teacherShortcode.trim() !== '') {
                const teacherExists = teachers.some(teacher =>
                  (teacher.shortCode || "").toLowerCase() === (teacherShortcode || "").trim().toLowerCase()
                );

                if (!teacherExists && !invalidTeachers.includes(teacherShortcode.trim())) {
                  invalidTeachers.push(teacherShortcode.trim());
                }
              }
            });
          }
          // Check elective teachers
          if (periodData.electiveSubjects && periodData.electiveSubjects.length > 0) {
            periodData.electiveSubjects.forEach(elective => {
              if (elective.teacher && elective.teacher.trim() !== '') {
                const teacherExists = teachers.some(teacher =>
                  (teacher.shortCode || "").toLowerCase() === (elective.teacher || "").trim().toLowerCase()
                );

                if (!teacherExists && !invalidTeachers.includes(elective.teacher.trim())) {
                  invalidTeachers.push(elective.teacher.trim());
                }
              }
            });
          }
        });
      });

      if (invalidTeachers.length > 0) {
        setError(`Cannot finalize: The following teacher shortcodes do not exist: ${invalidTeachers.join(', ')}. Please edit the draft and fix these first.`);
        return;
      }

      setLoading(true);
      setError('');
      setSuccess('');

      await update(ref(db, `weeklyRoutines/${routineId}`), {
        status: 'finalized',
        updatedAt: new Date().toISOString()
      });

      setSuccess('Draft finalized successfully! Dispatching emails...');

      // Send routine update email to all teachers
      if (teachers && teachers.length > 0) {
        sendRoutineUpdateEmailToTeachers(routine, teachers).then(result => {
          if (result.success) {
            setSuccess(prev => `Draft finalized and notifications sent to ${result.sent} faculty members.`);
          }
        }).catch(err => {
          console.error("Email dispatch failed:", err);
        });
      }

      loadSavedRoutines(); // Refresh the list

    } catch (error) {
      console.error('Error finalizing draft:', error);
      setError('Failed to finalize draft. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Save Special Event to Firebase and send notifications
  const saveSpecialEvent = async () => {
    if (!newEvent.title || !newEvent.date || !newEvent.startTime || !newEvent.endTime) {
      setError('Please fill in all required fields');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const eventToSave = {
        ...newEvent,
        ...(editingEvent ? {} : { createdAt: new Date().toISOString() }),
        updatedAt: new Date().toISOString(),
        createdBy: auth.currentUser ? auth.currentUser.uid : 'teacher'
      };

      let eventId;
      if (editingEvent) {
        // Update existing event
        await update(ref(db, `specialEvents/${editingEvent.id}`), eventToSave);
        eventId = editingEvent.id;
        setSuccess('Event updated successfully!');
      } else {
        // Create new event
        const eventRef = push(ref(db, 'specialEvents'));
        await set(eventRef, eventToSave);
        eventId = eventRef.key;
        setSuccess('Special event created and invitations sent!');
      }

      // Determine which students to notify
      const studentsToNotify = new Set();
      
      if (newEvent.invitedGroups && newEvent.invitedGroups.length > 0) {
        students.forEach(student => {
          // Check if student's group or section matches invited groups
          const normalizedStudentGroup = student.group ? (student.group.startsWith('C') ? student.group : `C${student.group}`) : '';
          const matchesGroup = newEvent.invitedGroups.some(g => {
            const normalizedInvitedGroup = g.startsWith('C') ? g : `C${g}`;
            return normalizedInvitedGroup === normalizedStudentGroup;
          });
          
          if (matchesGroup || newEvent.invitedGroups.includes(student.section)) {
            studentsToNotify.add(student.uid);
          }
        });
      }
      
      if (newEvent.invitedStudents && newEvent.invitedStudents.length > 0) {
        newEvent.invitedStudents.forEach(uid => studentsToNotify.add(uid));
      }

      // Create or update notifications for each student
      const notificationsPromises = Array.from(studentsToNotify).map(async (studentUid) => {
        try {
          const student = students.find(s => s.uid === studentUid);
          
          // Check for existing notification for this event to avoid duplicates
          const userNotifsRef = ref(db, `notifications/${studentUid}`);
          const snapshot = await get(userNotifsRef);
          
          let existingNotifId = null;
          if (snapshot.exists()) {
            const notifs = snapshot.val();
            existingNotifId = Object.keys(notifs).find(key => notifs[key].eventId === eventId);
          }

          const notificationData = {
            type: 'special_event_invite',
            eventId: eventId,
            title: `Special Event: ${newEvent.title}`,
            message: `You are invited to a special event: ${newEvent.description || 'No description'} at ${newEvent.venue} on ${newEvent.date}.`,
            venue: newEvent.venue,
            date: newEvent.date,
            startTime: newEvent.startTime,
            endTime: newEvent.endTime,
            meetingLink: newEvent.meetingLink || '',
            updatedAt: new Date().toISOString()
          };

          const notificationId = existingNotifId || push(ref(db, `notifications/${studentUid}`)).key;

          // Send automated invitation email if student has email
          if (student && student.email && student.email !== 'No Email') {
            sendEventInvitationEmail({
              email: student.email,
              studentName: student.name || 'Student',
              eventTitle: newEvent.title,
              eventDate: newEvent.date,
              eventTime: `${newEvent.startTime} - ${newEvent.endTime}`,
              venue: newEvent.venue,
              organizer: 'Event Management Team', // Could be dynamic if needed
              message: newEvent.description,
              eventId: eventId,
              studentUid: studentUid,
              notificationId: notificationId
            }).catch(emailErr => console.error('Failed to send invitation email:', emailErr));
          }

          if (existingNotifId) {
            // Update existing notification instead of creating a new one
            return update(ref(db, `notifications/${studentUid}/${notificationId}`), {
              ...notificationData,
              isUpdated: true
            });
          } else {
            // Create new notification
            return set(ref(db, `notifications/${studentUid}/${notificationId}`), {
              ...notificationData,
              status: 'pending',
              timestamp: new Date().toISOString()
            });
          }
        } catch (err) {
          console.error(`Error notifying student ${studentUid}:`, err);
        }
      });

      await Promise.all(notificationsPromises);

      setShowEventModal(false);
      setNewEvent({
        title: '',
        description: '',
        venue: '',
        meetingLink: '',
        date: new Date().toISOString().split('T')[0],
        startTime: '09:00',
        endTime: '11:00',
        allDay: false,
        invitedGroups: [],
        invitedStudents: [],
        collaborators: [],
        teacherShortCode: ''
      });
      setEditingEvent(null);
      loadSavedRoutines(); // Refresh events list
    } catch (error) {
      console.error('Error saving special event:', error);
      setError('Failed to save special event. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Initialize weekly routine structure
  const initializeWeeklyRoutine = () => {
    const newWeeklyRoutine = {};
    routineConfig.workingDays.forEach(day => {
      newWeeklyRoutine[day] = {};
      for (let i = 1; i <= routineConfig.numberOfPeriods; i++) {
        newWeeklyRoutine[day][i] = {
          subject: '',
          teacher: '',
          roomNumber: '',
          labNumber: '',
          groupNumber: '',
          isLab: false
        };
      }
    });
    setWeeklyRoutine(newWeeklyRoutine);
  };

  // Function to check if a teacher is busy at a certain time
  const isTeacherBusy = (teacherShortCode, day, period, currentGroupTeachers = [], currentRoutine = null) => {
    if (!teacherShortCode) return false;
    
    // Check if busy in current parallel group assignments
    if (currentGroupTeachers.includes(teacherShortCode)) return true;

    // Check if busy in current routine (for auto-generation cycle)
    if (currentRoutine && 
        currentRoutine[day] && 
        currentRoutine[day][period]) {
      const periodData = currentRoutine[day][period];
      const isBusy = periodData.teacher === teacherShortCode || 
             (periodData.groupTeachers && Object.values(periodData.groupTeachers).includes(teacherShortCode));
      if (isBusy) return true;
    }

    return savedRoutines.some(routine => {
      // Ignore the routine we are currently editing to avoid false collisions
      if (editingRoutineId && routine.id === editingRoutineId) return false;

      // Compatibility check for both 'schedule' and 'weeklyRoutine' property names
      const routineData = routine.schedule || routine.weeklyRoutine;
      
      if (routineData && routineData[day]) {
        // Handle both array-based and object-based period storage
        const dayData = routineData[day];
        const periodData = Array.isArray(dayData) ? dayData[period] : dayData[period];
        
        if (periodData) {
          return periodData.teacher === teacherShortCode || 
                 (periodData.groupTeachers && Object.values(periodData.groupTeachers).includes(teacherShortCode));
        }
      }
      return false;
    });
  };

  const isRoomBusy = (roomName, day, period, currentGroupRooms = [], currentRoutine = null) => {
    if (!roomName) return false;

    // Check if busy in current parallel group assignments
    if (currentGroupRooms.includes(roomName)) return true;

    // Check if busy in current routine (for auto-generation cycle)
    if (currentRoutine && 
        currentRoutine[day] && 
        currentRoutine[day][period]) {
      const periodData = currentRoutine[day][period];
      const isBusy = periodData.roomNumber === roomName || 
             periodData.labNumber === roomName ||
             (periodData.groupRooms && Object.values(periodData.groupRooms).includes(roomName));
      if (isBusy) return true;
    }

    return savedRoutines.some(routine => {
      // Ignore the routine we are currently editing to avoid false collisions
      if (editingRoutineId && routine.id === editingRoutineId) return false;

      // Compatibility check for both 'schedule' and 'weeklyRoutine' property names
      const routineData = routine.schedule || routine.weeklyRoutine;

      if (routineData && routineData[day]) {
        // Handle both array-based and object-based period storage
        const dayData = routineData[day];
        const periodData = Array.isArray(dayData) ? dayData[period] : dayData[period];

        if (periodData) {
          return periodData.roomNumber === roomName || 
                 periodData.labNumber === roomName ||
                 (periodData.groupRooms && Object.values(periodData.groupRooms).includes(roomName));
        }
      }
      return false;
    });
  };

  const getTeacherLoad = (teacherShortCode, currentRoutine = null) => {
    let load = 0;
    
    // Check saved routines
    savedRoutines.forEach(routine => {
      const routineData = routine.schedule || routine.weeklyRoutine;
      if (!routineData) return;
      
      Object.values(routineData).forEach(dayPeriods => {
        // dayPeriods could be an object or an array (with null at index 0)
        const periods = Array.isArray(dayPeriods) ? dayPeriods.filter(p => p !== null) : Object.values(dayPeriods);
        
        periods.forEach(period => {
          if (period.teacher === teacherShortCode) {
            load += (period.span || 1);
          } else if (period.groupTeachers && Object.values(period.groupTeachers).includes(teacherShortCode)) {
            load += (period.span || 1);
          }
        });
      });
    });

    // Check current routine being built (for auto-generation load balancing)
    if (currentRoutine) {
      Object.values(currentRoutine).forEach(dayPeriods => {
        Object.values(dayPeriods).forEach(period => {
          if (period.teacher === teacherShortCode) {
            load += (period.span || 1);
          } else if (period.groupTeachers && Object.values(period.groupTeachers).includes(teacherShortCode)) {
            load += (period.span || 1);
          }
        });
      });
    }

    return load;
  };

  // Function to find best teacher for a subject
  const findBestTeacher = (subjectName, day, period, duration = 1, excludeTeachers = [], currentRoutine = null) => {
    if (!subjectName) return '';
    
    // 1. Filter teachers by expertise
    const potentialTeachers = teachers.filter(t => {
      if (!t.profile?.expertise) return false;
      
      const target = subjectName.toLowerCase();
      // Use both flattened expertise and profile expertise for maximum compatibility
      const expertiseString = t.expertise || t.profile.expertise || '';
      const expertises = expertiseString.split(',').map(s => s.trim().toLowerCase());
      
      return expertises.some(e => {
        // Direct match or partial string match
        if (e.includes(target) || target.includes(e)) return true;
        
        // Word-based fuzzy matching (handles typos like "SOFTWRE" vs "SOFTWARE")
        const eWords = e.split(/\s+/).filter(w => w.length > 2);
        const tWords = target.split(/\s+/).filter(w => w.length > 2);
        
        if (eWords.length === 0 || tWords.length === 0) return false;
        
        const matches = tWords.filter(tw => 
          eWords.some(ew => ew.includes(tw) || tw.includes(ew))
        );
        
        // If 50% or more significant words match (partially), consider it a match
        return (matches.length / tWords.length) >= 0.5;
      });
    });
    
    // 2. Sort potential teachers by current load to balance assignments
    // Factor in both saved routines and the routine currently being generated
    const sortedTeachers = potentialTeachers
      .map(t => ({ 
        ...t, 
        currentLoad: getTeacherLoad(t.shortCode, currentRoutine),
        // Prioritize teachers from same department if subject name contains department code (e.g., "CSE")
        deptMatch: t.profile?.department && subjectName.toUpperCase().includes(t.profile.department.toUpperCase())
      }))
      .sort((a, b) => {
        // Primary sort: Load balancing
        if (a.currentLoad !== b.currentLoad) return a.currentLoad - b.currentLoad;
        // Secondary sort: Department match
        if (a.deptMatch && !b.deptMatch) return -1;
        if (!a.deptMatch && b.deptMatch) return 1;
        return 0;
      });
    
    for (const teacher of sortedTeachers) {
      if (excludeTeachers.includes(teacher.shortCode)) continue;
      
      let isAvailable = true;
      for (let i = 0; i < duration; i++) {
        if (isTeacherBusy(teacher.shortCode, day, period + i, [], currentRoutine)) {
          isAvailable = false;
          break;
        }
      }
      if (isAvailable) {
        return teacher.shortCode;
      }
    }
    
    return '';
  };

  const getTeacherName = (shortCode) => {
    if (!shortCode) return '';
    const teacher = teachers.find(t => t.shortCode?.toLowerCase() === shortCode.toLowerCase());
    return teacher ? teacher.name : shortCode;
  };

  const retryTeacherAllocation = () => {
    const routineToUpdate = generatedRoutinePreview || weeklyRoutine;
    if (!routineToUpdate || Object.keys(routineToUpdate).length === 0) {
      setError('No routine available to allocate teachers.');
      return;
    }

    const newRoutine = JSON.parse(JSON.stringify(routineToUpdate));
    let allocationCount = 0;
    const workingDays = routineConfig.workingDays;
    const numPeriods = routineConfig.numberOfPeriods;

    workingDays.forEach(day => {
      for (let p = 1; p <= numPeriods; p++) {
        const period = newRoutine[day]?.[p];
        if (!period || !period.subject) continue;

        if (period.isLab && period.groupTeachers) {
          // Retry for lab groups
          Object.keys(period.groupTeachers).forEach(groupName => {
            if (!period.groupTeachers[groupName]) {
              const subject = period.groupSubjects?.[groupName] || period.subject;
              const excludeTeachers = Object.values(period.groupTeachers).filter(t => t);
              const teacher = findBestTeacher(subject, day, p, period.span || 1, excludeTeachers, newRoutine);
              if (teacher) {
                period.groupTeachers[groupName] = teacher;
                if (groupName === Object.keys(period.groupTeachers)[0]) {
                  period.teacher = teacher;
                }
                allocationCount++;
              }
            }
          });
        } else if (!period.teacher) {
          // Retry for regular subjects
          const teacher = findBestTeacher(period.subject, day, p, period.span || 1, [], newRoutine);
          if (teacher) {
            period.teacher = teacher;
            allocationCount++;
          }
        }
      }
    });

    if (allocationCount > 0) {
      if (generatedRoutinePreview) {
        setGeneratedRoutinePreview(newRoutine);
      } else {
        setWeeklyRoutine(newRoutine);
      }
      setSuccess(`Successfully allocated ${allocationCount} missing teachers!`);
    } else {
      setError('Could not find any available teachers for the empty slots.');
    }
  };

  const generateAutoRoutine = async () => {
    setIsGenerating(true);
    setGenerationProgress(10);
    setGenerationStatus('Fetching available resources...');
    
    try {
      // 1. Prepare data
      const availableSubjects = subjects.filter(s => s.name);
      const availableTeachers = teachers;
      const availableRooms = rooms;
      const currentGroups = availableGroups.length > 0 ? availableGroups : ['C1', 'C2']; // Fallback
      
      setGenerationProgress(20);
      setGenerationStatus('Analyzing subject distribution...');
      
      // Separate labs from regular subjects
      const labs = availableSubjects.filter(s => 
        (s.name || "").toLowerCase().includes('lab') || 
        (s.name || "").toLowerCase().includes('practical')
      );
      const regularSubjects = availableSubjects.filter(s => !labs.includes(s));
      
      // 2. Initialize temporary routine structure
      const newRoutine = {};
      const workingDays = routineConfig.workingDays;
      const numPeriods = routineConfig.numberOfPeriods;
      
      workingDays.forEach(day => {
        newRoutine[day] = {};
        for (let i = 1; i <= numPeriods; i++) {
          newRoutine[day][i] = {
            subject: '',
            teacher: '',
            roomNumber: '',
            labNumber: '',
            groupNumber: '',
            isLab: false,
            span: 1,
            groupSubjects: {},
            groupTeachers: {},
            groupRooms: {}
          };
        }
      });
      
      setGenerationProgress(40);
      setGenerationStatus('Detecting potential collisions...');

      // 3. Schedule Labs first (3 days per week, 2 periods per day)
      setGenerationProgress(60);
      setGenerationStatus('Scheduling lab sessions...');
      
      let globalLabIndex = 0;
      // Select 3 days for labs (spread them out if possible)
      const labDays = workingDays.filter((_, idx) => idx % 2 === 0).slice(0, 3);
      if (labDays.length < 3 && workingDays.length > 0) {
        // Fallback to first 3 days if filtering didn't get enough
        workingDays.slice(0, 3).forEach(d => {
          if (!labDays.includes(d)) labDays.push(d);
        });
      }

      labDays.forEach(day => {
        // Limit to 2 lab subjects per day for rotation
        const labsForToday = labs.slice(globalLabIndex, globalLabIndex + 2);
        if (labsForToday.length === 0) return;

        // Try to place labs in periods 1 or 5 (span 2)
        const possibleSlots = [1, 5, 2, 6, 3].filter(p => p + 1 <= numPeriods);
        let placedToday = 0;

        for (const startPeriod of possibleSlots) {
          if (placedToday >= 1) break; // Each day can be only two periods lab (1 session)
          
          if (!newRoutine[day][startPeriod].subject && 
              !newRoutine[day][startPeriod + 1].subject) {
            
            const groupAssignments = {};
            const groupTeachers = {};
            const groupRooms = {};
            
            currentGroups.forEach((groupName, idx) => {
              const labForGroup = labsForToday[(idx + globalLabIndex) % labsForToday.length];
              const teacher = findBestTeacher(labForGroup.name, day, startPeriod, 2, Object.values(groupTeachers), newRoutine);
              
              const labRoomObj = availableRooms.find(r => 
                r.type === 'lab' &&
                !isRoomBusy(r.name, day, startPeriod, Object.values(groupRooms), newRoutine) &&
                !isRoomBusy(r.name, day, startPeriod + 1, Object.values(groupRooms), newRoutine)
              );
              
              const labRoom = labRoomObj ? labRoomObj.name : (availableRooms[idx] ? availableRooms[idx].name : `Room ${idx + 101}`);

              groupAssignments[groupName] = labForGroup.name;
              groupTeachers[groupName] = teacher;
              groupRooms[groupName] = labRoom;
            });

            [startPeriod, startPeriod + 1].forEach(p => {
              newRoutine[day][p] = {
                subject: labsForToday.length > 1 ? `Parallel Labs (${labsForToday.map(l => l.name).join(', ')})` : labsForToday[0].name,
                teacher: groupTeachers[currentGroups[0]],
                roomNumber: '',
                labNumber: groupRooms[currentGroups[0]],
                isLab: true,
                span: 2,
                spanStart: p === startPeriod,
                groupNumber: currentGroups.map(g => String(g || '').replace('C', '')).join(','),
                groupSubjects: groupAssignments,
                groupTeachers: groupTeachers,
                groupRooms: groupRooms
              };
            });
            
            placedToday++;
          }
        }
        globalLabIndex = (globalLabIndex + placedToday * 2) % labs.length;
      });

      // 4. Schedule Regular Subjects
      setGenerationProgress(80);
      setGenerationStatus('Balancing regular classes...');
      
      // Flatten existing assignments to count used slots
      let usedSlotsCount = 0;
      workingDays.forEach(day => {
        for (let p = 1; p <= numPeriods; p++) {
          if (newRoutine[day][p].subject) usedSlotsCount++;
        }
      });

      const totalSlots = workingDays.length * numPeriods;
      const availableSlotsCount = totalSlots - usedSlotsCount;
      const targetsPerSubject = Math.max(1, Math.ceil(availableSlotsCount / (regularSubjects.length || 1)));
      
      let subjectPool = [];
      regularSubjects.forEach(s => {
        for (let i = 0; i < targetsPerSubject; i++) {
          subjectPool.push(s);
        }
      });
      
      // Shuffle subject pool
      subjectPool = subjectPool.sort(() => Math.random() - 0.5);
      
      let poolIndex = 0;
      workingDays.forEach(day => {
        for (let p = 1; p <= numPeriods; p++) {
          if (newRoutine[day][p].subject) continue;
          
          if (poolIndex < subjectPool.length) {
            // Try to pick a subject that hasn't appeared more than twice today
            let subject;
            let searchIdx = poolIndex;
            let found = false;
            
            while (searchIdx < subjectPool.length && !found) {
              const potSub = subjectPool[searchIdx];
              const countToday = Object.values(newRoutine[day]).filter(period => period.subject === potSub.name).length;
              if (countToday < 2) {
                subject = potSub;
                // Swap to current poolIndex
                if (searchIdx !== poolIndex) {
                  [subjectPool[poolIndex], subjectPool[searchIdx]] = [subjectPool[searchIdx], subjectPool[poolIndex]];
                }
                found = true;
              }
              searchIdx++;
            }
            
            if (!found) subject = subjectPool[poolIndex];

            const teacher = findBestTeacher(subject.name, day, p, 1, [], newRoutine);
            
            // Find an available regular room
            const roomObj = availableRooms.find(r => 
              r.type !== 'lab' && 
              !isRoomBusy(r.name, day, p, [], newRoutine)
            ) || availableRooms.find(r => r.type !== 'lab' && !isRoomBusy(r.name, day, p, [], newRoutine));
            
            const availableRoom = roomObj ? roomObj.name : '';
            
            newRoutine[day][p] = {
              subject: subject.name,
              teacher: teacher,
              roomNumber: availableRoom,
              isLab: false,
              span: 1,
              groupNumber: '',
              groupSubjects: {},
              groupTeachers: {},
              groupRooms: {}
            };
            poolIndex++;
          }
        }
      });

      setGenerationProgress(100);
      setGenerationStatus('Generation complete!');
      setGeneratedRoutinePreview(newRoutine);
      
      // Delay to show 100% progress
      setTimeout(() => {
        setIsGenerating(false);
      }, 1000);
      
    } catch (error) {
      console.error('Error generating routine:', error);
      setError('Generation failed: ' + error.message);
      setIsGenerating(false);
    }
  };

  const applyGeneratedRoutine = () => {
    if (generatedRoutinePreview) {
      setWeeklyRoutine(generatedRoutinePreview);
      setGeneratedRoutinePreview(null);
      setShowAutoGenerateModal(false);
      setSuccess('Auto-generated routine applied to the editor!');
    }
  };

  // Handle cell editing
  const startEditingCell = (day, period) => {
    setEditingCell({ day, period });
    // No need to set cellData for inline editing
  };

  const saveCellData = () => {
    if (!editingCell) return;

    const { day, period } = editingCell;
    const span = Math.min(cellData.span || 1, routineConfig.clusteredPeriods);

    // Validate teacher shortcode exists
    if (cellData.teacher && cellData.teacher.trim() !== '') {
      const teacherExists = teachers.some(teacher =>
        teacher.shortCode.toLowerCase() === cellData.teacher.trim().toLowerCase()
      );

      if (!teacherExists) {
        setError(`Teacher with shortcode "${cellData.teacher}" does not exist. Please select a valid teacher from the list.`);
        return;
      }
    }

    // Validate group-specific teachers if they exist
    if (cellData.groupTeachers) {
      Object.entries(cellData.groupTeachers).forEach(([groupName, teacherShortcode]) => {
        if (teacherShortcode && teacherShortcode.trim() !== '') {
          const teacherExists = teachers.some(teacher =>
            teacher.shortCode.toLowerCase() === teacherShortcode.trim().toLowerCase()
          );

          if (!teacherExists) {
            setError(`Teacher with shortcode "${teacherShortcode}" does not exist for group ${groupName}. Please select a valid teacher.`);
            return;
          }
        }
      });
    }

    // Ensure groupSubjects is properly defined
    let groupSubjects = cellData.groupSubjects || {};

    // If groups are selected, ensure groupSubjects is properly initialized
    if (cellData.groupNumber) {
      const selectedGroups = cellData.groupNumber.split(',').filter(g => g.trim());
      const currentGroupNames = Object.keys(groupSubjects);

      // Add empty subjects for newly selected groups
      selectedGroups.forEach(groupNum => {
        const groupName = `C${groupNum.trim()}`;
        if (!groupSubjects[groupName]) {
          groupSubjects[groupName] = '';
        }
      });

      // Remove subjects for deselected groups
      currentGroupNames.forEach(groupName => {
        if (!selectedGroups.includes(String(groupName || '').replace('C', ''))) {
          delete groupSubjects[groupName];
        }
      });
    }

    setWeeklyRoutine(prev => {
      const newRoutine = { ...prev };
      if (!newRoutine[day]) newRoutine[day] = {};

      // Clear any existing assignments in the span range
      for (let i = 0; i < span; i++) {
        const targetPeriod = period + i;
        if (targetPeriod <= routineConfig.numberOfPeriods) {
          newRoutine[day][targetPeriod] = {
            subject: cellData.subject,
            teacher: cellData.teacher,
            roomNumber: cellData.roomNumber,
            labNumber: cellData.labNumber,
            groupNumber: cellData.groupNumber,
            span: span,
            spanStart: i === 0, // marks the starting period of the span
            groupSubjects: groupSubjects,
            groupTeachers: cellData.groupTeachers || {},
            groupRooms: cellData.groupRooms || {},
            isLab: cellData.isLab || false,
            isElective: cellData.isElective || false
          };
        }
      }

      return newRoutine;
    });

    setEditingCell(null);
    setError(''); // Clear any previous errors
    setCellData({
      subject: '',
      teacher: '',
      roomNumber: '',
      labNumber: '',
      groupNumber: '',
      span: 1,
      groupSubjects: {},
      isLab: false,
      isElective: false
    });
    
    // Clear teacher input state
    setTeacherInputValue('');
    setTeacherValidationError('');
  };

  const cancelEditing = () => {
    setEditingCell(null);
    setCellData({
      subject: '',
      teacher: '',
      roomNumber: '',
      labNumber: '',
      groupNumber: '',
      span: 1,
      groupSubjects: {},
      groupTeachers: {},
      groupRooms: {},
      showGroupForms: false,
      isLab: false,
      isElective: false
    });
  };

  // Function to clear cell data
  const clearCellData = (day, period) => {
    setWeeklyRoutine(prev => {
      const newRoutine = { ...prev };
      if (!newRoutine[day]) return newRoutine;
      
      // Find the span information for this cell
      const cellData = newRoutine[day][period];
      if (!cellData) return newRoutine;
      
      const span = cellData.span || 1;
      const isSpanStart = cellData.spanStart !== false; // Default to true if not specified
      
      // If this is the start of a span, clear all cells in the span
      if (isSpanStart) {
        for (let i = 0; i < span; i++) {
          const targetPeriod = period + i;
          if (targetPeriod <= routineConfig.numberOfPeriods) {
            newRoutine[day][targetPeriod] = {
              subject: '',
              teacher: '',
              roomNumber: '',
              labNumber: '',
              groupNumber: '',
              span: 1,
              spanStart: true,
              groupSubjects: {},
              groupTeachers: {},
              groupRooms: {},
              isLab: false,
              isElective: false,
              electiveSubjects: [],
              justCleared: true // Add flag for visual feedback
            };
          }
        }
      } else {
        // If this is not the start of a span, just clear this single cell
        newRoutine[day][period] = {
          subject: '',
          teacher: '',
          roomNumber: '',
          labNumber: '',
          groupNumber: '',
          span: 1,
          spanStart: true,
          groupSubjects: {},
          groupTeachers: {},
          groupRooms: {},
          isLab: false,
          isElective: false,
          justCleared: true // Add flag for visual feedback
        };
      }
      
      return newRoutine;
    });
    
    // Clear any inline teacher input state
    setInlineTeacherInputs(prev => {
      const newInputs = { ...prev };
      delete newInputs[`${day}-${period}`];
      return newInputs;
    });
    
    setSuccess('Cell data cleared successfully');
    setTimeout(() => setSuccess(''), 3000);
    
    // Remove the justCleared flag after a short delay for visual feedback
    setTimeout(() => {
      setWeeklyRoutine(prev => {
        const newRoutine = { ...prev };
        if (!newRoutine[day]) return newRoutine;
        
        const cellData = newRoutine[day][period];
        if (cellData && cellData.justCleared) {
          const span = cellData.span || 1;
          const isSpanStart = cellData.spanStart !== false;
          
          if (isSpanStart) {
            for (let i = 0; i < span; i++) {
              const targetPeriod = period + i;
              if (targetPeriod <= routineConfig.numberOfPeriods && newRoutine[day][targetPeriod]) {
                const { justCleared, ...rest } = newRoutine[day][targetPeriod];
                newRoutine[day][targetPeriod] = rest;
              }
            }
          } else {
            const { justCleared, ...rest } = newRoutine[day][period];
            newRoutine[day][period] = rest;
          }
        }
        
        return newRoutine;
      });
    }, 2000); // Remove flag after 2 seconds
  };

  // Function to clear cell data in edit mode
  const clearEditingCellData = (day, period) => {
    setEditingRoutineData(prev => {
      const newSchedule = { ...prev.schedule };
      const config = prev.config;
      
      if (!newSchedule[day]) return prev;
      
      const cellData = newSchedule[day][period];
      if (!cellData) return prev;
      
      const span = cellData.span || 1;
      const isSpanStart = cellData.spanStart !== false; // Default to true if not specified
      
      // If this is the start of a span, clear all cells in the span
      if (isSpanStart) {
        for (let i = 0; i < span; i++) {
          const targetPeriod = period + i;
          if (targetPeriod <= (config.numberOfPeriods || 6)) {
            newSchedule[day][targetPeriod] = {
              subject: '',
              teacher: '',
              roomNumber: '',
              labNumber: '',
              groupNumber: '',
              span: 1,
              spanStart: true,
              groupSubjects: {},
              groupTeachers: {},
              groupRooms: {},
              isLab: false,
              justCleared: true // Add flag for visual feedback
            };
          }
        }
      } else {
        // If this is not the start of a span, just clear this single cell
        newSchedule[day][period] = {
          subject: '',
          teacher: '',
          roomNumber: '',
          labNumber: '',
          groupNumber: '',
          span: 1,
          spanStart: true,
          groupSubjects: {},
          groupTeachers: {},
          groupRooms: {},
          isLab: false,
          justCleared: true // Add flag for visual feedback
        };
      }
      
      return {
        ...prev,
        schedule: newSchedule
      };
    });
    
    // Clear any inline teacher input state
    setInlineTeacherInputs(prev => {
      const newInputs = { ...prev };
      delete newInputs[`${day}-${period}`];
      return newInputs;
    });
    
    setSuccess('Cell data cleared successfully');
    setTimeout(() => setSuccess(''), 3000);
    
    // Remove the justCleared flag after a short delay for visual feedback
    setTimeout(() => {
      setEditingRoutineData(prev => {
        const newSchedule = { ...prev.schedule };
        const config = prev.config;
        
        if (!newSchedule[day]) return prev;
        
        const cellData = newSchedule[day][period];
        if (cellData && cellData.justCleared) {
          const span = cellData.span || 1;
          const isSpanStart = cellData.spanStart !== false;
          
          if (isSpanStart) {
            for (let i = 0; i < span; i++) {
              const targetPeriod = period + i;
              if (targetPeriod <= (config.numberOfPeriods || 6) && newSchedule[day][targetPeriod]) {
                const { justCleared, ...rest } = newSchedule[day][targetPeriod];
                newSchedule[day][targetPeriod] = rest;
              }
            }
          } else {
            const { justCleared, ...rest } = newSchedule[day][period];
            newSchedule[day][period] = rest;
          }
        }
        
        return {
          ...prev,
          schedule: newSchedule
        };
      });
    }, 2000); // Remove flag after 2 seconds
  };

  // Edit weekly routine inline
  const editRoutine = (routine) => {
    // Regenerate periods based on current config to ensure they're up to date
    const freshPeriods = regenerateEditingPeriods(routine.config);

    setEditingRoutineId(routine.id);
    setEditingRoutineData({
      ...routine,
      config: { ...routine.config },
      schedule: { ...routine.schedule },
      periods: freshPeriods
    });
  };

  // Cancel inline editing
  const cancelInlineEdit = () => {
    setEditingRoutineId(null);
    setEditingRoutineData(null);
  };

  // Save inline edits
  const saveInlineEdit = async () => {
    if (!editingRoutineData) return;

    // Validate all teacher assignments
    const invalidTeachers = [];
    Object.values(editingRoutineData.schedule || {}).forEach(dayData => {
      Object.values(dayData || {}).forEach(periodData => {
        // Check main teacher
        if (periodData.teacher && periodData.teacher.trim() !== '') {
          const teacherExists = teachers.some(teacher =>
            (teacher.shortCode || "").toLowerCase() === (periodData.teacher || "").trim().toLowerCase()
          );

          if (!teacherExists && !invalidTeachers.includes(periodData.teacher.trim())) {
            invalidTeachers.push(periodData.teacher.trim());
          }
        }
        // Check group teachers
        if (periodData.groupTeachers) {
          Object.values(periodData.groupTeachers).forEach(teacherShortcode => {
            if (teacherShortcode && teacherShortcode.trim() !== '') {
              const teacherExists = teachers.some(teacher =>
                (teacher.shortCode || "").toLowerCase() === (teacherShortcode || "").trim().toLowerCase()
              );

              if (!teacherExists && !invalidTeachers.includes(teacherShortcode.trim())) {
                invalidTeachers.push(teacherShortcode.trim());
              }
            }
          });
        }
        // Check elective teachers
        if (periodData.electiveSubjects && periodData.electiveSubjects.length > 0) {
          periodData.electiveSubjects.forEach(elective => {
            if (elective.teacher && elective.teacher.trim() !== '') {
              const teacherExists = teachers.some(teacher =>
                (teacher.shortCode || "").toLowerCase() === (elective.teacher || "").trim().toLowerCase()
              );

              if (!teacherExists && !invalidTeachers.includes(elective.teacher.trim())) {
                invalidTeachers.push(elective.teacher.trim());
              }
            }
          });
        }
      });
    });

    if (invalidTeachers.length > 0) {
      setError(`The following teacher shortcodes do not exist: ${invalidTeachers.join(', ')}. Please fix these before saving.`);
      return;
    }

    try {
      await update(ref(db, `weeklyRoutines/${editingRoutineId}`), {
        ...editingRoutineData,
        updatedAt: new Date().toISOString()
      });
      setSuccess('Weekly routine updated successfully! Dispatching emails...');
      setError('');
      
      // Send routine update email to all teachers during inline updates
      if (teachers && teachers.length > 0) {
        sendRoutineUpdateEmailToTeachers(editingRoutineData, teachers).then(result => {
          if (result.success) {
            setSuccess(prev => `Weekly routine updated and notifications sent to ${result.sent} faculty members.`);
          }
        }).catch(err => {
          console.error("Email dispatch failed:", err);
        });
      }
      
      loadSavedRoutines();
      setEditingRoutineId(null);
      setEditingRoutineData(null);
    } catch (error) {
      console.error('Error updating routine:', error);
      setError('Failed to update routine');
    }
  };

  // Regenerate periods for editing data
  const regenerateEditingPeriods = (config) => {
    const periods = [];
    const startTimeStr = config.schoolStartTime || '09:00';
    const periodDuration = (config.periodDuration || 45) * 60 * 1000;
    const breakDuration = (config.breakDuration || 60) * 60 * 1000;
    const breakAfterPeriod = config.breakAfterPeriod || 3;
    const numPeriods = config.numberOfPeriods || 6;

    const startTime = new Date(`2000-01-01T${startTimeStr}:00`);
    let currentTime = new Date(startTime);

    for (let i = 1; i <= numPeriods; i++) {
      const periodStart = new Date(currentTime);
      const periodEnd = new Date(currentTime.getTime() + periodDuration);

      periods.push({
        periodNumber: i,
        startTime: periodStart.toTimeString().slice(0, 5),
        endTime: periodEnd.toTimeString().slice(0, 5),
        subject: '',
        teacher: '',
        room: '',
        lab: '',
        group: ''
      });

      // Add break only after the specified period
      if (i === breakAfterPeriod && i < numPeriods) {
        currentTime = new Date(periodEnd.getTime() + breakDuration);
      } else if (i < numPeriods) {
        currentTime = new Date(periodEnd);
      }
    }

    return periods;
  };

  // Update editing routine config
  const updateEditingConfig = (updates) => {
    setEditingRoutineData(prev => {
      const newConfig = { ...prev.config, ...updates };

      // Always regenerate periods when config changes (simplified approach)
      const newPeriods = regenerateEditingPeriods(newConfig);

      // Adjust schedule if number of periods changed
      let newSchedule = { ...prev.schedule };
      if (updates.numberOfPeriods) {
        const oldPeriods = prev.config.numberOfPeriods || 6;
        const newPeriodCount = updates.numberOfPeriods;

        // For each working day, adjust the schedule
        (newConfig.workingDays || prev.config.workingDays || []).forEach(day => {
          if (!newSchedule[day]) newSchedule[day] = {};

          if (newPeriodCount > oldPeriods) {
            // Add new periods
            for (let i = oldPeriods + 1; i <= newPeriodCount; i++) {
              newSchedule[day][i] = {
                subject: '',
                teacher: '',
                roomNumber: '',
                labNumber: '',
                groupNumber: '',
                span: 1,
                spanStart: true,
                isLab: false
              };
            }
          } else if (newPeriodCount < oldPeriods) {
            // Remove excess periods
            for (let i = newPeriodCount + 1; i <= oldPeriods; i++) {
              delete newSchedule[day][i];
            }
          }
        });
      }

      // Adjust schedule if working days changed
      if (updates.workingDays) {
        const newWorkingDays = updates.workingDays;
        const oldWorkingDays = prev.config.workingDays || [];

        // Remove days that are no longer working days
        oldWorkingDays.forEach(day => {
          if (!newWorkingDays.includes(day)) {
            delete newSchedule[day];
          }
        });

        // Add new working days
        newWorkingDays.forEach(day => {
          if (!oldWorkingDays.includes(day)) {
            newSchedule[day] = {};
            for (let i = 1; i <= (newConfig.numberOfPeriods || 6); i++) {
              newSchedule[day][i] = {
                subject: '',
                teacher: '',
                roomNumber: '',
                labNumber: '',
                groupNumber: '',
                span: 1,
                spanStart: true,
                isLab: false
              };
            }
          }
        });
      }

      return {
        ...prev,
        config: newConfig,
        periods: newPeriods,
        schedule: newSchedule
      };
    });
  };

  // Update editing routine schedule
  const updateEditingSchedule = (day, period, data) => {
    // Validate teacher shortcode exists - ONLY if not an elective (electives have their own teachers)
    if (!data.isElective && data.teacher && data.teacher.trim() !== '') {
      const teacherExists = teachers.some(teacher => 
        (teacher.shortCode || "").toLowerCase() === data.teacher.trim().toLowerCase()
      );
      
      if (!teacherExists) {
        setError(`Teacher with shortcode "${data.teacher}" does not exist. Please select a valid teacher from the list.`);
        return;
      }
    }

    setEditingRoutineData(prev => {
      const newSchedule = { ...prev.schedule };
      const config = prev.config;
      const currentCellData = prev.schedule[day]?.[period] || {};
      const currentSpan = currentCellData.span || 1;

      if (!newSchedule[day]) newSchedule[day] = {};

      // If this is part of a span (not the starting period), find the starting period
      let startPeriod = period;
      let spanLength = currentSpan;
      if (!currentCellData.spanStart && currentSpan > 1) {
        // Find the starting period of this span
        for (let i = period - 1; i >= 1; i--) {
          const prevCell = prev.schedule[day]?.[i];
          if (prevCell?.spanStart && prevCell?.span === currentSpan) {
            startPeriod = i;
            break;
          }
        }
      } else if (currentCellData.spanStart) {
        startPeriod = period;
        spanLength = currentCellData.span || 1;
      }

      // Handle span changes
      if (data.span && data.span !== currentSpan) {
        // Span is being changed - clear and reset the entire range
        const newSpan = Math.min(data.span, config.clusteredPeriods || 1);

        // Clear the old span range
        for (let i = 0; i < currentSpan; i++) {
          const targetPeriod = startPeriod + i;
          if (targetPeriod <= (config.numberOfPeriods || 6)) {
            newSchedule[day][targetPeriod] = {
              subject: '',
              teacher: '',
              roomNumber: '',
              labNumber: '',
              groupNumber: '',
              span: 1,
              spanStart: true
            };
          }
        }

        // Set the new span range
        for (let i = 0; i < newSpan; i++) {
          const targetPeriod = startPeriod + i;
          if (targetPeriod <= (config.numberOfPeriods || 6)) {
            newSchedule[day][targetPeriod] = {
              ...data,
              span: newSpan,
              spanStart: i === 0
            };
          }
        }
      } else {
        // Normal field update - update all cells in the current span
        for (let i = 0; i < spanLength; i++) {
          const targetPeriod = startPeriod + i;
          if (targetPeriod <= (config.numberOfPeriods || 6)) {
            newSchedule[day][targetPeriod] = {
              ...data,
              span: spanLength,
              spanStart: i === 0
            };
          }
        }
      }

      // Clear error if validation passes
      setError('');

      return {
        ...prev,
        schedule: newSchedule
      };
    });
  };
const updateCreatingSchedule = (day, period, data) => {
  // Validate teacher shortcode exists - ONLY if not an elective
  if (!data.isElective && data.teacher && data.teacher.trim() !== '') {
    const teacherExists = teachers.some(teacher => 
      (teacher.shortCode || "").toLowerCase() === data.teacher.trim().toLowerCase()
    );
    
    if (!teacherExists) {
      setError(`Teacher with shortcode "${data.teacher}" does not exist. Please select a valid teacher from the list.`);
      return;
    }
  }

  // Validate group-specific teachers if they exist
  if (data.groupTeachers && !data.isElective) {
    Object.entries(data.groupTeachers).forEach(([groupName, teacherShortcode]) => {
      if (teacherShortcode && teacherShortcode.trim() !== '') {
        const teacherExists = teachers.some(teacher =>
          (teacher.shortCode || "").toLowerCase() === teacherShortcode.trim().toLowerCase()
        );

        if (!teacherExists) {
          setError(`Teacher with shortcode "${teacherShortcode}" does not exist for group ${groupName}. Please select a valid teacher.`);
          return;
        }
      }
    });
  }

  setWeeklyRoutine(prev => {
    const newRoutine = { ...prev };
    const config = routineConfig;
    const currentCellData = prev[day]?.[period] || {};
    const currentSpan = currentCellData.span || 1;

    if (!newRoutine[day]) newRoutine[day] = {};

    // If this is part of a span (not the starting period), find the starting period
    let startPeriod = period;
    let spanLength = currentSpan;
    if (!currentCellData.spanStart && currentSpan > 1) {
      // Find the starting period of this span
      for (let i = period - 1; i >= 1; i--) {
        const prevCell = prev[day]?.[i];
        if (prevCell?.spanStart && prevCell?.span === currentSpan) {
          startPeriod = i;
          break;
        }
      }
    } else if (currentCellData.spanStart) {
      startPeriod = period;
      spanLength = currentCellData.span || 1;
    }

    // Handle span changes
    if (data.span && data.span !== currentSpan) {
      // Span is being changed - clear and reset the entire range
      const newSpan = Math.min(data.span, config.clusteredPeriods || 1);

      // Clear the old span range
      for (let i = 0; i < currentSpan; i++) {
        const targetPeriod = startPeriod + i;
        if (targetPeriod <= (config.numberOfPeriods || 6)) {
          newRoutine[day][targetPeriod] = {
            subject: '',
            teacher: '',
            roomNumber: '',
            labNumber: '',
            groupNumber: '',
            span: 1,
            spanStart: true
          };
        }
      }

      // Set the new span range
      for (let i = 0; i < newSpan; i++) {
        const targetPeriod = startPeriod + i;
        if (targetPeriod <= (config.numberOfPeriods || 6)) {
          newRoutine[day][targetPeriod] = {
            ...data,
            span: newSpan,
            spanStart: i === 0
          };
        }
      }
    } else {
      // Normal field update - update all cells in the current span
      for (let i = 0; i < spanLength; i++) {
        const targetPeriod = startPeriod + i;
        if (targetPeriod <= (config.numberOfPeriods || 6)) {
          newRoutine[day][targetPeriod] = {
            ...data,
            span: spanLength,
            spanStart: i === 0
          };
        }
      }
    }

    // Clear error if validation passes
    setError('');

    return newRoutine;
  });
};

  const copyColumnToNext = (sourceDay) => {
    const workingDays = routineConfig.workingDays;
    const sourceDayIndex = workingDays.indexOf(sourceDay);
    
    if (sourceDayIndex === -1 || sourceDayIndex === workingDays.length - 1) {
      setError('Cannot copy the last day or invalid day selected');
      return;
    }
  
    const targetDay = workingDays[sourceDayIndex + 1];
    
    setWeeklyRoutine(prev => {
      const newRoutine = { ...prev };
      
      if (!newRoutine[sourceDay]) {
        setError('Source day has no schedule to copy');
        return prev;
      }
  
      if (!newRoutine[targetDay]) {
        newRoutine[targetDay] = {};
      }
  
      const sourceData = newRoutine[sourceDay];
      Object.keys(sourceData).forEach(periodKey => {
        newRoutine[targetDay][periodKey] = {
          ...sourceData[periodKey]
        };
      });
  
      setSuccess(`Schedule copied from ${sourceDay} to ${targetDay} successfully!`);
      return newRoutine;
    });
  };

  // Copy column function for editing routine
  const copyEditingColumnToNext = (sourceDay) => {
    if (!editingRoutineData) return;
    
    const workingDays = editingRoutineData.config.workingDays;
    const sourceDayIndex = workingDays.indexOf(sourceDay);
    
    if (sourceDayIndex === -1 || sourceDayIndex === workingDays.length - 1) {
      setError('Cannot copy the last day or invalid day selected');
      return;
    }
  
    const targetDay = workingDays[sourceDayIndex + 1];
    
    setEditingRoutineData(prev => {
      const newRoutine = { ...prev };
      
      if (!newRoutine.schedule[sourceDay]) {
        setError('Source day has no schedule to copy');
        return prev;
      }
  
      if (!newRoutine.schedule[targetDay]) {
        newRoutine.schedule[targetDay] = {};
      }
  
      const sourceData = newRoutine.schedule[sourceDay];
      Object.keys(sourceData).forEach(periodKey => {
        newRoutine.schedule[targetDay][periodKey] = {
          ...sourceData[periodKey]
        };
      });
  
      setSuccess(`Schedule copied from ${sourceDay} to ${targetDay} successfully!`);
      return newRoutine;
    });
  };

  // Delete weekly routine
  const deleteRoutine = async (routineId) => {
    if (!confirm('Are you sure you want to delete this weekly routine?')) return;

    try {
      await remove(ref(db, `weeklyRoutines/${routineId}`));
      setSuccess('Weekly routine deleted successfully!');
      loadSavedRoutines();
    } catch (error) {
      console.error('Error deleting routine:', error);
      setError('Failed to delete routine');
    }
  };

  // Export all routines to CSV
  const exportAllToCSV = () => {
    if (savedRoutines.length === 0) {
      setError('No routines to export');
      return;
    }

    const csvData = [];

    // Add header
    csvData.push(['Routine ID', 'Course', 'Year', 'Stream', 'Semester', 'Section', 'Periods', 'Duration', 'Start Time', 'End Time', 'Break Duration', 'Break After', 'Working Days', 'Day', 'Period', 'Time', 'Subject', 'Teacher', 'Room', 'Lab', 'Group', 'Is Lab', 'Group Subjects']);

    savedRoutines.forEach(routine => {
      const config = routine.config;
      const periods = routine.periods || [];
      const schedule = routine.schedule || {};

      config.workingDays.forEach(day => {
        periods.forEach(period => {
          const cellData = schedule[day]?.[period.periodNumber] || {};
          const groupSubjects = cellData.groupSubjects && Object.keys(cellData.groupSubjects).length > 0 
            ? Object.entries(cellData.groupSubjects)
                .filter(([group, subject]) => subject && subject.trim() !== '')
                .map(([group, subject]) => `${group}: ${subject}`)
                .join(', ')
            : '';
          csvData.push([
            routine.id,
            config.course || '',
            config.year || '',
            config.stream || '',
            config.semester || '',
            config.section || '',
            config.numberOfPeriods || '',
            config.periodDuration || '',
            config.schoolStartTime || '',
            config.schoolEndTime || '',
            config.breakDuration || '',
            config.breakAfterPeriod || '',
            config.workingDays.join(', '),
            day,
            period.periodNumber,
            `${period.startTime} - ${period.endTime}`,
            cellData.subject || '',
            cellData.teacher || '',
            cellData.roomNumber || '',
            cellData.labNumber || '',
            cellData.groupNumber || '',
            cellData.isLab ? 'Yes' : 'No',
            groupSubjects
          ]);
        });
      });
    });

    const csvContent = csvData.map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `all_routines_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export all routines to Excel
  const exportAllToExcel = () => {
    if (savedRoutines.length === 0) {
      setError('No routines to export');
      return;
    }

    const workbook = XLSX.utils.book_new();

    savedRoutines.forEach(routine => {
      const config = routine.config;
      const periods = routine.periods || [];
      const schedule = routine.schedule || {};

      const worksheetData = [];

      // Add header
      worksheetData.push(['Day', 'Period', 'Time', 'Subject', 'Teacher', 'Room', 'Lab', 'Group', 'Is Lab', 'Group Subjects']);

      config.workingDays.forEach(day => {
        periods.forEach(period => {
          const cellData = schedule[day]?.[period.periodNumber] || {};
          const groupSubjects = cellData.groupSubjects && Object.keys(cellData.groupSubjects).length > 0 
            ? Object.entries(cellData.groupSubjects)
                .filter(([group, subject]) => subject && subject.trim() !== '')
                .map(([group, subject]) => `${group}: ${subject}`)
                .join(', ')
            : '';
          worksheetData.push([
            day,
            period.periodNumber,
            `${period.startTime} - ${period.endTime}`,
            cellData.subject || '',
            cellData.teacher || '',
            cellData.roomNumber || '',
            cellData.labNumber || '',
            cellData.groupNumber || '',
            cellData.isLab ? 'Yes' : 'No',
            groupSubjects
          ]);
        });
      });

      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      XLSX.utils.book_append_sheet(workbook, worksheet, `${config.course ? config.course + '_' : ''}${config.year}Y${config.stream ? '_' + config.stream : ''}_${config.semester}S_${config.section}`);
    });

    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    setExcelBlob(blob);
    setShowExportModal(true);
  };

  // Handle export modal actions
  const downloadExcel = () => {
    if (!excelBlob) return;
    const url = URL.createObjectURL(excelBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `all_routines_${new Date().toISOString().split('T')[0]}.xlsx`;
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setShowExportModal(false);
  };

  const openInGoogleSheets = async () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || clientId === 'your-google-client-id-here' || !excelBlob || !googleTokenClient) {
      // Fallback: download and open create page
      downloadExcel();
      window.open('https://docs.google.com/spreadsheets/create', '_blank');
      setShowExportModal(false);
      return;
    }

    try {
      // Request access token using Google Identity Services
      const response = await new Promise((resolve, reject) => {
        googleTokenClient.callback = (response) => {
          if (response.error) {
            reject(response);
          } else {
            resolve(response);
          }
        };
        googleTokenClient.requestAccessToken();
      });

      const fileMetadata = {
        name: `all_routines_${new Date().toISOString().split('T')[0]}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      };

      const form = new FormData();
      form.append('metadata', new Blob([JSON.stringify(fileMetadata)], { type: 'application/json' }));
      form.append('file', excelBlob);

      const uploadResponse = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${response.access_token}`
        },
        body: form
      });

      if (!uploadResponse.ok) {
        throw new Error('Upload failed');
      }

      const file = await uploadResponse.json();
      const sheetsUrl = `https://docs.google.com/spreadsheets/d/${file.id}/edit`;
      window.open(sheetsUrl, '_blank');
    } catch (error) {
      console.error('Error uploading to Google Drive:', error);
      // Fallback
      downloadExcel();
      window.open('https://docs.google.com/spreadsheets/create', '_blank');
    }
    setShowExportModal(false);
  };

  const saveToGoogleDrive = async () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || clientId === 'your-google-client-id-here' || !excelBlob || !googleTokenClient) {
      // Fallback: download and open Drive
      downloadExcel();
      window.open('https://drive.google.com', '_blank');
      setShowExportModal(false);
      return;
    }

    try {
      // Request access token using Google Identity Services
      const response = await new Promise((resolve, reject) => {
        googleTokenClient.callback = (response) => {
          if (response.error) {
            reject(response);
          } else {
            resolve(response);
          }
        };
        googleTokenClient.requestAccessToken();
      });

      const fileMetadata = {
        name: `all_routines_${new Date().toISOString().split('T')[0]}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      };

      const form = new FormData();
      form.append('metadata', new Blob([JSON.stringify(fileMetadata)], { type: 'application/json' }));
      form.append('file', excelBlob);

      const uploadResponse = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${response.access_token}`
        },
        body: form
      });

      if (!uploadResponse.ok) {
        throw new Error('Upload failed');
      }

      alert('File saved to Google Drive successfully!');
      window.open('https://drive.google.com', '_blank');
    } catch (error) {
      console.error('Error saving to Google Drive:', error);
      // Fallback
      downloadExcel();
      window.open('https://drive.google.com', '_blank');
    }
    setShowExportModal(false);
  };

  const openInMSExcel = () => {
    downloadExcel(); // Download and let the system open it with default app
  };

  const stopRemoteVerificationListener = () => {
    if (remoteVerificationListenerRef.current) {
      remoteVerificationListenerRef.current();
      remoteVerificationListenerRef.current = null;
    }
  };

  const completePlaygroundAuthentication = () => {
    setIsAuthenticated(true);
    setAuthStep('authenticated');
    sessionStorage.removeItem('schedulePlaygroundAuth');
    stopRemoteVerificationListener();
  };

  const startRemoteVerificationListener = (sessionId) => {
    stopRemoteVerificationListener();
    const sessionRef = ref(db, `remoteFingerprintSessions/${sessionId}`);
    const unsubscribe = onValue(sessionRef, (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.val();
      if (data.status === 'verified') {
        setRemoteVerificationStatus('verified');
        setRemoteVerificationInfo('Verified via mobile fingerprint. Launching playground...');
        setRemoteVerificationSession(null);
        remove(sessionRef);
        completePlaygroundAuthentication();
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

      const authTokenStr = sessionStorage.getItem('schedulePlaygroundAuth');
      if (!authTokenStr) {
        throw new Error('Authentication session expired. Please reopen the playground from the dashboard.');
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
      // Check for both legacy single fingerprint and new multiple fingerprints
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
      const verificationLink = `${window.location.origin}#schedule-playground?remoteSessionId=${sessionId}&code=${handshakeCode}`;

      // Get the first available fingerprint credential ID for remote verification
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
      // For mobile verification, use any available fingerprint on the device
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
        title: 'Schedule Playground Verification',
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

  // Authentication functions for playground access
  const checkAuthentication = async () => {
    try {
      setAuthStep('checking');
      setAuthError('');
      setDeviceVerificationStatus('idle');
      setCanProceedToFingerprint(false);

      const authTokenStr = sessionStorage.getItem('schedulePlaygroundAuth');
      if (!authTokenStr) {
        setAuthStep('denied');
        setAuthError('Access denied. This playground can only be opened from the Teacher Dashboard.');
        return;
      }

      const authToken = JSON.parse(authTokenStr);

      if (Date.now() > authToken.expiresAt) {
        sessionStorage.removeItem('schedulePlaygroundAuth');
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
            console.log('✅ Trusted device detected. Bypassing playground security.');
            setIsAuthenticated(true);
            setAuthStep('authenticated');
            return;
          }
        }
      } catch (trustError) {
        console.error('Error checking trusted device:', trustError);
      }

      // First check against token's fingerprint (fast path)
      let isVerified = authToken.teacherDeviceFingerprint && currentDeviceFingerprint === authToken.teacherDeviceFingerprint;
      
      // If not matched, check against teacher's registered devices in database
      if (!isVerified) {
        try {
          const teacherRef = ref(db, `teachers/${authToken.teacherId}`);
          const snapshot = await get(teacherRef);
          if (snapshot.exists()) {
            const teacherData = snapshot.val();
            const registeredDevices = teacherData.devices || (teacherData.deviceFingerprint ? [teacherData.deviceFingerprint] : []);
            if (registeredDevices.includes(currentDeviceFingerprint)) {
              isVerified = true;
            }
          }
        } catch (dbError) {
          console.error('Error verifying device against database:', dbError);
        }
      }

      if (!isVerified) {
        setDeviceVerificationStatus('failed');
        setAuthStep('denied');
        setAuthError('Device verification failed. This playground must be accessed from a registered teacher device.');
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
      // Get auth token to find teacher's fingerprint credential
      const authTokenStr = sessionStorage.getItem('schedulePlaygroundAuth');
      if (!authTokenStr) {
        throw new Error('Authentication session expired. Please reopen the playground from the dashboard.');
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

      // Get teacher data by UID
      const teacherRef = ref(db, 'teachers/' + authToken.teacherId);
      const teacherSnap = await get(teacherRef);

      if (!teacherSnap.exists()) {
        throw new Error('Teacher profile not found. Please complete your profile setup in the Teacher Dashboard first.');
      }

      const teacherData = teacherSnap.val();
      const currentDeviceFingerprint = await generateDeviceFingerprint();

      // Collect all available fingerprint credential IDs, prioritizing current device
      const currentDeviceCredentials = [];
      const otherDeviceCredentials = [];
      
      // Check for legacy single fingerprint
      if (teacherData.fingerprintCredentialId) {
        otherDeviceCredentials.push(teacherData.fingerprintCredentialId);
      }
      
      // Check for multiple fingerprints
      if (teacherData.fingerprintCredentials && teacherData.fingerprintCredentials.length > 0) {
        teacherData.fingerprintCredentials.forEach(cred => {
          if (cred.credentialId) {
            if (cred.deviceId === currentDeviceFingerprint) {
              currentDeviceCredentials.push(cred.credentialId);
            } else {
              otherDeviceCredentials.push(cred.credentialId);
            }
          }
        });
      }

      // Prioritize current device credentials
      const fingerprintCredentialIds = [...currentDeviceCredentials, ...otherDeviceCredentials];

      // If no credentials found at all, we might want to allow discovery mode if user has some enrolled
      // but if the list is empty, it means they never enrolled biometrics anywhere.
      if (fingerprintCredentialIds.length === 0) {
        throw new Error('No fingerprint registered. Please enroll your biometric data in Settings first.');
      }

      // Verify fingerprint using any available credential
      // verifyFingerprint now handles the multi-credential check more efficiently
      await verifyFingerprint(fingerprintCredentialIds);

      setFingerprintStatus('success');
      setFingerprintMessage('Fingerprint verified successfully!');
      completePlaygroundAuthentication();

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
      const authTokenStr = sessionStorage.getItem('schedulePlaygroundAuth');
      if (!authTokenStr) {
        throw new Error('Authentication session expired. Please reopen the playground from the dashboard.');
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
      completePlaygroundAuthentication();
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

  // Export all routines to PDF
  const exportAllToPDF = () => {
    if (savedRoutines.length === 0) {
      setError('No routines to export');
      return;
    }

    // For now, create a simple text-based PDF
    // In a real app, you'd use a library like jspdf or react-pdf
    let pdfContent = 'ALL WEEKLY ROUTINES\n\n';

    savedRoutines.forEach((routine, index) => {
      const config = routine.config;
      pdfContent += `${index + 1}. ${config.course ? config.course + ' - ' : ''}${config.year} Year${config.stream ? ' (' + config.stream + ')' : ''}, ${config.semester} Semester, Section ${config.section}\n`;
      pdfContent += `Periods: ${config.numberOfPeriods}, Duration: ${config.periodDuration}min, Time: ${config.schoolStartTime} - ${config.schoolEndTime}\n`;
      pdfContent += `Break: ${config.breakDuration}min after period ${config.breakAfterPeriod}\n`;
      pdfContent += `Working Days: ${config.workingDays.join(', ')}\n\n`;

      const periods = routine.periods || [];
      const schedule = routine.schedule || {};

      config.workingDays.forEach(day => {
        pdfContent += `${day.toUpperCase()}:\n`;
        periods.forEach(period => {
          const cellData = schedule[day]?.[period.periodNumber] || {};
          pdfContent += `  Period ${period.periodNumber} (${period.startTime}-${period.endTime}): `;
          if (cellData.subject) {
            pdfContent += `${cellData.subject} - ${cellData.teacher || 'N/A'} - Room ${cellData.roomNumber || 'N/A'}`;
            if (cellData.labNumber) pdfContent += ` - Lab ${cellData.labNumber}`;
            if (cellData.groupNumber) pdfContent += ` - Group ${cellData.groupNumber}`;
          } else {
            pdfContent += 'Empty';
          }
          pdfContent += '\n';
        });
        pdfContent += '\n';
      });
      pdfContent += '\n' + '='.repeat(50) + '\n\n';
    });

    const blob = new Blob([pdfContent], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `all_routines_${new Date().toISOString().split('T')[0]}.txt`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Note: This creates a text file with .txt extension
    // For proper PDF export, you'd need to install and use a library like:
    // npm install jspdf jspdf-autotable
    // Then use jsPDF and autoTable for formatted PDF generation
  };

  const features = [
    {
      icon: Brain,
      title: "AI-Powered Scheduling",
      description: "Intelligent conflict resolution and optimal time allocation",
      color: "from-purple-500 to-pink-500"
    },
    {
      icon: Zap,
      title: "Real-time Collaboration",
      description: "Live updates and instant synchronization across devices",
      color: "from-blue-500 to-cyan-500"
    },
    {
      icon: Sparkles,
      title: "Smart Analytics",
      description: "Advanced insights and predictive scheduling patterns",
      color: "from-emerald-500 to-teal-500"
    }
  ];

  const scheduleData = [
    {
      time: "09:00 AM",
      subject: "Data Structures",
      room: "Hall A-101",
      students: 45,
      status: "active"
    },
    {
      time: "11:30 AM",
      subject: "Computer Networks",
      room: "Lab 2",
      students: 32,
      status: "upcoming"
    },
    {
      time: "02:00 PM",
      subject: "Database Systems",
      room: "Hall B-203",
      students: 38,
      status: "scheduled"
    }
  ];

  if (mobileVerificationMode) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Smartphone className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold mb-2">Mobile Fingerprint Verification</h1>
            <p className="text-white/70 text-sm">Use your phone biometric sensor to unlock the Schedule Playground on your desktop.</p>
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
                <p className="text-white/70 text-sm">Return to your desktop browser to continue to the Schedule Playground.</p>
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

          <p className="text-center text-xs text-white/60 mt-6">Need help? Re-open the Schedule Playground from your desktop to generate a fresh link.</p>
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
              <Shield className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold mb-2">Schedule Playground Access</h1>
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
                    <Shield className="w-8 h-8 text-white" />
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
                    className="w-full mt-6 py-3 px-6 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 transition-all duration-300"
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
                  {remoteStepStatus.map((step) => {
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
                <p className="text-white/70 text-sm mb-6">Please verify your identity to access the playground</p>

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
                  <ShieldCheck className="w-8 h-8 text-white" />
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
              This playground is secured with advanced authentication. Access is only granted to authorized teachers from the main dashboard.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const getCellClashes = (day, period) => {
    return detectedClashes.filter(clash => {
      if (clash.type === 'teacher') {
        return clash.conflictingClasses?.some(cc => cc.day === day && cc.period === period);
      } else if (clash.type === 'room') {
        return clash.conflictingClasses?.some(cc => cc.day === day && cc.period === period);
      }
      return false;
    });
  };

  const ClashDetectionPanel = () => (
    <div 
      className={`fixed max-w-md z-40 ${isDraggingClashPanel ? 'cursor-grabbing' : 'cursor-grab'} select-none`}
      style={{
        left: `${clashPanelPosition.x}px`,
        top: `${clashPanelPosition.y}px`,
        zIndex: isDraggingClashPanel ? 9999 : 40
      }}
    >
      {detectedClashes.length > 0 && (
        <div className="bg-gradient-to-br from-red-900/90 to-orange-900/90 backdrop-blur-xl rounded-2xl border border-red-500/50 p-4 shadow-2xl">
          <div 
            className="flex items-center justify-between mb-3 cursor-grab active:cursor-grabbing"
            onMouseDown={handleClashPanelMouseDown}
            onTouchStart={handleClashPanelTouchStart}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-400 animate-pulse" />
              <h3 className="font-bold text-lg">Clash Detection</h3>
              <div className="text-xs text-white/50 ml-2">(Drag me)</div>
            </div>
            <button
              onClick={() => setShowClashPanel(!showClashPanel)}
              className="text-white/60 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2 mb-4">
            <div className="flex justify-between text-sm">
              <span>Total Clashes:</span>
              <span className="font-bold text-red-300">{clashStats.total}</span>
            </div>
            {clashStats.critical > 0 && (
              <div className="flex justify-between text-sm text-red-300">
                <span>🚨 Critical:</span>
                <span className="font-bold">{clashStats.critical}</span>
              </div>
            )}
            {clashStats.warning > 0 && (
              <div className="flex justify-between text-sm text-yellow-300">
                <span>⚠️ Warning:</span>
                <span className="font-bold">{clashStats.warning}</span>
              </div>
            )}
          </div>

          {showClashPanel && detectedClashes.length > 0 && (
            <div className="max-h-64 overflow-y-auto space-y-2 mb-3 bg-black/20 rounded-lg p-3">
              {detectedClashes.slice(0, 5).map((clash, idx) => (
                <div key={idx} className="text-sm border-l-2 border-red-500 pl-3 py-1">
                  <p className="font-medium text-red-200">{scheduleClashDetection.formatClashMessage(clash)}</p>
                  <p className="text-white/70 text-xs mt-1">{clash.message}</p>
                  <p className="text-blue-300 text-xs mt-1">💡 {clash.suggestion}</p>
                </div>
              ))}
              {detectedClashes.length > 5 && (
                <p className="text-xs text-white/60 pt-2">
                  +{detectedClashes.length - 5} more clashes...
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2 flex-wrap">
            <label className="flex items-center gap-2 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={autoDetectionEnabled}
                onChange={(e) => setAutoDetectionEnabled(e.target.checked)}
                className="rounded"
              />
              <span>Auto-detect</span>
            </label>
            {detectedClashes.length > 0 && (
              <button
                onClick={() => setShowResolverPanel(true)}
                className="ml-auto px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded-lg transition-all flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" />
                Analyze & Resolve
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900 text-white overflow-hidden flex flex-col">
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
              <Calendar className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Schedule Playground</h1>
              <p className="text-sm text-white/70">AI-Powered Classroom Management</p>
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

      {/* Navigation */}
      <div className="relative z-10 px-6 py-4 border-b border-white/10">
        <div className="flex space-x-1 bg-white/5 rounded-lg p-1">
          {[
            { id: 'create', label: 'Create Routine', icon: Plus },
            { id: 'view', label: 'View Routines', icon: Calendar },
            { id: 'examRoutine', label: 'Exam Routine', icon: Shield },
            { id: 'specialEvents', label: 'Special Events', icon: Sparkles },
            { id: 'analytics', label: 'Analytics', icon: Brain },
            { id: 'electives', label: 'Elective Assignments', icon: BookOpen },
            { id: 'qrScanner', label: 'QR Scanner', icon: Camera }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setView(tab.id)}
              className={`flex items-center space-x-2 px-4 py-2 rounded-md transition-all ${
                view === tab.id
                  ? 'bg-white text-slate-900 shadow-lg'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              <span className="font-medium">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 p-6 overflow-y-auto">
        {view === 'create' && (
          <div className="space-y-8">
            {/* Header */}
            <div className="text-center py-8">
              <h2 className="text-4xl font-bold mb-4 bg-gradient-to-r from-white to-blue-200 bg-clip-text text-transparent">
                Create Weekly Routine
              </h2>
              <p className="text-xl text-white/70 max-w-2xl mx-auto">
                Design comprehensive weekly schedules with individual period assignments.
              </p>
              <div className="mt-8 flex justify-center">
                <button
                  onClick={() => setShowAutoGenerateModal(true)}
                  className="group relative px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl font-bold text-white shadow-xl hover:shadow-blue-500/25 transition-all transform hover:-translate-y-1 flex items-center gap-3 overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 transform translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
                  <Sparkles className="w-6 h-6 animate-pulse" />
                  <span>One-Button Auto Routine Generation</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>

            {/* Success/Error Messages */}
            {error && (
              <div className="bg-red-500/20 border border-red-500/30 rounded-2xl p-4 flex items-center space-x-3">
                <AlertCircle className="w-6 h-6 text-red-400 flex-shrink-0" />
                <p className="text-red-200">{error}</p>
              </div>
            )}

            {success && (
              <div className="bg-green-500/20 border border-green-500/30 rounded-2xl p-4 flex items-center space-x-3">
                <CheckCircle className="w-6 h-6 text-green-400 flex-shrink-0" />
                <p className="text-green-200">{success}</p>
              </div>
            )}

            {/* Subjects and Rooms Management */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Subjects Manager */}
              <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-bold text-white flex items-center">
                    <BookOpen className="w-5 h-5 mr-2 text-blue-400" />
                    Subjects
                  </h3>
                  <button
                    onClick={() => setShowSubjectManager(!showSubjectManager)}
                    className="text-xs bg-white/10 hover:bg-white/20 text-white px-2 py-1 rounded transition-colors"
                  >
                    {showSubjectManager ? 'Hide' : 'Manage'}
                  </button>
                </div>
                
                {showSubjectManager && (
                  <div className="space-y-4">
                    <div className="flex space-x-2">
                      <input
                        type="text"
                        value={newSubject}
                        onChange={(e) => setNewSubject(e.target.value)}
                        placeholder="Add new subject..."
                        className="flex-1 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        onKeyDown={(e) => e.key === 'Enter' && addSubject()}
                      />
                      <button
                        onClick={addSubject}
                        className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-2 rounded-lg transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex space-x-2 mb-4">
                      <input
                        type="text"
                        value={subjectSearch}
                        onChange={(e) => setSubjectSearch(e.target.value)}
                        placeholder="Search subjects..."
                        className="flex-1 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                      />
                    </div>
                    
                    <div className="max-h-40 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                      {filteredSubjects.length === 0 ? (
                        <p className="text-white/40 text-sm text-center py-2">
                          {subjects.length === 0 ? 'No subjects added yet' : 'No subjects match your search'}
                        </p>
                      ) : (
                        filteredSubjects.map(subject => (
                          <div key={subject.id} className="bg-white/5 p-2 rounded border border-white/10 group">
                            {editingSubjectId === subject.id ? (
                              <div className="flex items-center space-x-2">
                                <input
                                  value={editingSubjectValue}
                                  onChange={(e) => setEditingSubjectValue(e.target.value)}
                                  className="flex-1 px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      updateSubject(editingSubjectId, editingSubjectValue);
                                    }
                                    if (e.key === 'Escape') {
                                      setEditingSubjectId(null);
                                      setEditingSubjectValue('');
                                    }
                                  }}
                                  autoFocus
                                />
                                <button onClick={() => updateSubject(editingSubjectId, editingSubjectValue)} className="text-green-400 hover:text-green-300">
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                                <button onClick={() => { setEditingSubjectId(null); setEditingSubjectValue(''); }} className="text-gray-400 hover:text-gray-300">
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                  {subject.type === 'elective' ? (
                                    <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                                  ) : (
                                    <BookOpen className="w-3.5 h-3.5 text-white/40" />
                                  )}
                                  <span className={`text-sm ${subject.type === 'elective' ? 'text-blue-300 font-medium' : 'text-white/90'}`}>
                                    {subject.name}
                                    {subject.type === 'elective' && <span className="ml-2 text-[10px] uppercase bg-blue-500/20 px-1.5 py-0.5 rounded border border-blue-500/30">Elective</span>}
                                  </span>
                                </div>
                                <div className="flex space-x-1">
                                  <button
                                    onClick={() => toggleSubjectType(subject.id, subject.type)}
                                    title={subject.type === 'elective' ? "Mark as Regular Subject" : "Mark as Elective"}
                                    className={`${subject.type === 'elective' ? 'text-blue-400 opacity-100' : 'text-white/30 opacity-0 group-hover:opacity-100'} hover:text-blue-300 transition-all p-1`}
                                  >
                                    <Sparkles className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => { setEditingSubjectId(subject.id); setEditingSubjectValue(subject.name); }}
                                    className="text-blue-400 hover:text-blue-300 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                                  >
                                    <Edit className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => deleteSubject(subject.id)}
                                    className="text-red-400 hover:text-red-300 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
                {!showSubjectManager && (
                   <p className="text-white/60 text-sm">{subjects.length} subjects available</p>
                )}
              </div>

              {/* Rooms Manager */}
              <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-bold text-white flex items-center">
                    <MapPin className="w-5 h-5 mr-2 text-purple-400" />
                    Rooms
                  </h3>
                  <button
                    onClick={() => setShowRoomManager(!showRoomManager)}
                    className="text-xs bg-white/10 hover:bg-white/20 text-white px-2 py-1 rounded transition-colors"
                  >
                    {showRoomManager ? 'Hide' : 'Manage'}
                  </button>
                </div>
                
                {showRoomManager && (
                  <div className="space-y-4">
                    <div className="flex space-x-2">
                      <input
                        type="text"
                        value={newRoom}
                        onChange={(e) => setNewRoom(e.target.value)}
                        placeholder="Add new room..."
                        className="flex-1 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm"
                        onKeyDown={(e) => e.key === 'Enter' && addRoom()}
                      />
                      <button
                        onClick={addRoom}
                        className="bg-purple-500 hover:bg-purple-600 text-white px-3 py-2 rounded-lg transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex space-x-2 mb-4">
                      <input
                        type="text"
                        value={roomSearch}
                        onChange={(e) => setRoomSearch(e.target.value)}
                        placeholder="Search rooms..."
                        className="flex-1 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm"
                      />
                    </div>
                    
                    <div className="max-h-40 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                      {filteredRooms.length === 0 ? (
                        <p className="text-white/40 text-sm text-center py-2">
                          {rooms.length === 0 ? 'No rooms added yet' : 'No rooms match your search'}
                        </p>
                      ) : (
                        filteredRooms.map(room => (
                          <div key={room.id} className="bg-white/5 p-2 rounded border border-white/10 group">
                            {editingRoomId === room.id ? (
                              <div className="flex items-center space-x-2">
                                <input
                                  value={editingRoomValue}
                                  onChange={(e) => setEditingRoomValue(e.target.value)}
                                  className="flex-1 px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-purple-500"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      updateRoom(editingRoomId, editingRoomValue);
                                    }
                                    if (e.key === 'Escape') {
                                      setEditingRoomId(null);
                                      setEditingRoomValue('');
                                    }
                                  }}
                                  autoFocus
                                />
                                <button onClick={() => updateRoom(editingRoomId, editingRoomValue)} className="text-green-400 hover:text-green-300">
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                                <button onClick={() => { setEditingRoomId(null); setEditingRoomValue(''); }} className="text-gray-400 hover:text-gray-300">
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                  {room.type === 'lab' ? (
                                    <FlaskConical className="w-3.5 h-3.5 text-purple-400" />
                                  ) : (
                                    <MapPin className="w-3.5 h-3.5 text-white/40" />
                                  )}
                                  <span className={`text-sm ${room.type === 'lab' ? 'text-purple-300 font-medium' : 'text-white/90'}`}>
                                    {room.name}
                                    {room.type === 'lab' && <span className="ml-2 text-[10px] uppercase bg-purple-500/20 px-1.5 py-0.5 rounded border border-purple-500/30">Lab</span>}
                                  </span>
                                </div>
                                <div className="flex space-x-1">
                                  <button
                                    onClick={() => toggleRoomType(room.id, room.type)}
                                    title={room.type === 'lab' ? "Mark as Regular Room" : "Reserve for Lab"}
                                    className={`${room.type === 'lab' ? 'text-purple-400 opacity-100' : 'text-white/30 opacity-0 group-hover:opacity-100'} hover:text-purple-300 transition-all p-1`}
                                  >
                                    <Beaker className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => { setEditingRoomId(room.id); setEditingRoomValue(room.name); }}
                                    className="text-purple-400 hover:text-purple-300 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                                  >
                                    <Edit className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => deleteRoom(room.id)}
                                    className="text-red-400 hover:text-red-300 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
                {!showRoomManager && (
                   <p className="text-white/60 text-sm">{rooms.length} rooms available</p>
                )}
              </div>
            </div>

            {/* Routine Configuration */}
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-8 border border-white/20">
              <h3 className="text-2xl font-bold mb-6 text-white">Basic Configuration</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Number of Periods</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={routineConfig.numberOfPeriods || 6}
                    onChange={(e) => updateRoutineConfig({ numberOfPeriods: parseInt(e.target.value) || 6 })}
                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Period Duration (min)</label>
                  <input
                    type="number"
                    min="15"
                    max="120"
                    value={routineConfig.periodDuration || 45}
                    onChange={(e) => updateRoutineConfig({ periodDuration: parseInt(e.target.value) || 45 })}
                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Start Time</label>
                  <input
                    type="time"
                    value={routineConfig.schoolStartTime || '09:00'}
                    onChange={(e) => updateRoutineConfig({ schoolStartTime: e.target.value })}
                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">End Time</label>
                  <input
                    type="time"
                    value={routineConfig.schoolEndTime || '15:00'}
                    onChange={(e) => updateRoutineConfig({ schoolEndTime: e.target.value })}
                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Break Duration (min)</label>
                  <input
                    type="number"
                    min="5"
                    max="120"
                    value={routineConfig.breakDuration || 60}
                    onChange={(e) => updateRoutineConfig({ breakDuration: parseInt(e.target.value) || 60 })}
                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Break After Period</label>
                  <select
                    value={routineConfig.breakAfterPeriod || 3}
                    onChange={(e) => updateRoutineConfig({ breakAfterPeriod: parseInt(e.target.value) || 3 })}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    {Array.from({length: routineConfig.numberOfPeriods || 6}, (_, i) => i + 1).map(period => (
                      <option key={period} value={period} className="bg-slate-800 text-white">After Period {period}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Clustered Periods (Max 4)</label>
                  <input
                    type="number"
                    min="1"
                    max="4"
                    value={routineConfig.clusteredPeriods || 1}
                    onChange={(e) => updateRoutineConfig({ clusteredPeriods: parseInt(e.target.value) || 1 })}
                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <p className="text-xs text-white/60 mt-1">Periods that can be grouped together (e.g., lab sessions)</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Course</label>
                  <input
                    type="text"
                    value={routineConfig.course || ''}
                    onChange={(e) => updateRoutineConfig({ course: e.target.value })}
                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter course name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Year</label>
                  <select
                    value={routineConfig.year || '1'}
                    onChange={(e) => updateRoutineConfig({ year: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    {Array.from({length: 8}, (_, i) => (i + 1).toString()).map(year => (
                      <option key={year} value={year} className="bg-slate-800 text-white">{year}{year === '1' ? 'st' : year === '2' ? 'nd' : year === '3' ? 'rd' : 'th'} Year</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Stream</label>
                  <input
                    type="text"
                    value={routineConfig.stream || ''}
                    onChange={(e) => updateRoutineConfig({ stream: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter stream name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Semester</label>
                  <select
                    value={routineConfig.semester || '1'}
                    onChange={(e) => updateRoutineConfig({ semester: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    {Array.from({length: 8}, (_, i) => (i + 1).toString()).map(semester => (
                      <option key={semester} value={semester} className="bg-slate-800 text-white">{semester}{semester === '1' ? 'st' : semester === '2' ? 'nd' : semester === '3' ? 'rd' : 'th'} Semester</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Section</label>
                  <select
                    value={routineConfig.section || 'A'}
                    onChange={(e) => updateRoutineConfig({ section: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    {['A', 'B', 'C', 'D', 'E', 'F'].map(section => (
                      <option key={section} value={section} className="bg-slate-800 text-white">Section {section}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Working Days</label>
                  <div className="space-y-2">
                    {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map(day => (
                      <label key={day} className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          checked={routineConfig.workingDays.includes(day)}
                          onChange={(e) => {
                            const newDays = e.target.checked
                              ? [...(routineConfig.workingDays || []), day]
                              : (routineConfig.workingDays || []).filter(d => d !== day);
                            updateRoutineConfig({ workingDays: newDays });
                          }}
                          className="rounded border-white/20 bg-white/10 text-blue-500 focus:ring-blue-500"
                        />
                        <span className="text-sm text-white/90 capitalize">{day}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Weekly Timetable */}
            {generatedPeriods.length > 0 && (
              <div className="bg-white/10 backdrop-blur-md rounded-2xl p-8 border border-white/20">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-2xl font-bold text-white">Weekly Timetable</h3>
                    <p className="text-white/70">Click on any period cell to assign subjects, teachers, and resources</p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <button
                      onClick={retryTeacherAllocation}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400 hover:bg-blue-500/20 text-sm font-medium transition-all"
                      title="Retry allocating teachers for empty slots"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Retry Allocation
                    </button>
                    <div className="text-right">
                      <p className="text-xs text-white/60">Available Groups</p>
                      <p className="text-sm font-medium text-blue-300">{availableGroups.length} groups</p>
                    </div>
                    <button
                      onClick={fetchAvailableGroups}
                      className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm transition-colors"
                      title="Refresh available groups"
                    >
                      <Users className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Lab Subjects Feature Guide */}
                <div className="mb-6 p-4 bg-gradient-to-r from-blue-500/20 to-purple-500/20 rounded-xl border border-blue-400/30">
                  <div className="flex items-start space-x-3">
                    <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                      <BookOpen className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h4 className="text-lg font-semibold text-white mb-2">🎯 Multiple Lab Subjects Feature</h4>
                      <div className="space-y-2 text-sm text-white/80">
                        <p>✅ <strong>Single Subject:</strong> Assign one subject to all selected groups</p>
                        <p>🔄 <strong>Multiple Subjects:</strong> Select multiple groups, then assign different subjects to each group within the same lab period</p>
                        <p>💡 <strong>Smart Display:</strong> The timetable shows group-specific subjects when they exist, otherwise shows the main subject</p>
                        <div className="mt-3 p-2 bg-blue-500/10 rounded border border-blue-400/20">
                          <p className="text-xs text-blue-200">
                            <strong>Example:</strong> Lab Period 3 - Physics Lab | Groups: C1, C2, C3<br/>
                            • C1: "Mechanics Lab"<br/>
                            • C2: "Optics Lab"<br/>
                            • C3: "Electronics Lab"
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                
                {availableGroups.length > 0 && (
                  <div className="mb-4 p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                    <p className="text-xs text-blue-300 font-medium mb-1">Available Groups:</p>
                    <div className="flex flex-wrap gap-1">
                      {availableGroups.map(group => (
                        <span key={group} className="px-2 py-1 bg-blue-500/20 text-blue-200 rounded text-xs">
                          {group}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs text-blue-300/70 mt-2">
                      Groups are fetched dynamically from student assignments and existing routines
                    </p>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr>
                        <th className="p-4 text-left text-white font-bold border-b border-white/20">Period</th>
                        <th className="p-4 text-left text-white font-bold border-b border-white/20">Time</th>
                        {routineConfig.workingDays.map((day, index) => (
                          <th key={day} className="p-4 text-center text-white font-bold border-b border-white/20 capitalize min-w-[200px]">
                            <div className="flex items-center justify-between">
                              <span>{day}</span>
                              {index < routineConfig.workingDays.length - 1 && (
                                <button
                                  onClick={() => copyColumnToNext(day)}
                                  title={`Copy ${day} schedule to ${routineConfig.workingDays[index + 1]}`}
                                  className="ml-2 px-2 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-xs transition-colors flex items-center space-x-1"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                  <span>Copy</span>
                                </button>
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {generatedPeriods.map((period, periodIndex) => (
                        <tr key={periodIndex} className="border-b border-white/10">
                          <td className="p-4 text-white font-medium">
                            Period {period.periodNumber}
                          </td>
                          <td className="p-4 text-white/70 text-sm">
                            {period.startTime} - {period.endTime}
                          </td>
                          {routineConfig.workingDays.map(day => {
                            const cellData = weeklyRoutine[day]?.[period.periodNumber];
                            const isEditing = editingCell?.day === day && editingCell?.period === period.periodNumber;

                            // Check if this period is part of a span but not the starting period
                            const isSpanned = cellData && !cellData.spanStart && cellData.span > 1;
                            const canEdit = !isSpanned;

                            return (
                              <td key={day} className="p-2">
                                {canEdit ? (
                                  <div className={`rounded p-2 space-y-1 transition-all ${
                                    cellData?.justCleared
                                      ? 'bg-yellow-500/20 border-2 border-yellow-500/50 animate-pulse'
                                      : cellData?.isLab
                                        ? 'bg-purple-500/20 border-2 border-purple-500/40 shadow-sm shadow-purple-500/10'
                                        : cellData?.isElective
                                          ? 'bg-amber-500/20 border-2 border-amber-500/40 shadow-sm shadow-amber-500/10'
                                          : cellData?.subject || cellData?.groupNumber
                                            ? 'bg-green-500/20 border-2 border-green-500/30'
                                            : 'bg-white/10'
                                  }`}>
                                    {/* Lab Period Checkbox */}
                                    <div className="flex items-center space-x-2 mb-2">
                                      <input
                                        type="checkbox"
                                        id={`isLab-${day}-${period.periodNumber}`}
                                        checked={cellData?.isLab || false}
                                        onChange={(e) => updateCreatingSchedule(day, period.periodNumber, {
                                          ...cellData,
                                          isLab: e.target.checked,
                                          isElective: e.target.checked ? false : cellData?.isElective
                                        })}
                                        className="rounded border-white/20 bg-white/10 text-blue-500 focus:ring-blue-500"
                                      />
                                      <label htmlFor={`isLab-${day}-${period.periodNumber}`} className="text-xs text-white/70">
                                        Is this period a lab?
                                      </label>
                                    </div>

                                    {/* Elective Period Checkbox */}
                                    <div className="flex items-center space-x-2 mb-2">
                                      <input
                                        type="checkbox"
                                        id={`isElective-${day}-${period.periodNumber}`}
                                        checked={cellData?.isElective || false}
                                        onChange={(e) => {
                                          const isChecked = e.target.checked;
                                          updateCreatingSchedule(day, period.periodNumber, {
                                            ...cellData,
                                            isElective: isChecked,
                                            isLab: isChecked ? false : cellData?.isLab,
                                            // When switching to elective, clear main subject/teacher to avoid validation conflicts
                                            // and initialize electiveSubjects if it doesn't exist
                                            subject: isChecked ? '' : cellData?.subject,
                                            teacher: isChecked ? '' : cellData?.teacher,
                                            roomNumber: isChecked ? '' : cellData?.roomNumber,
                                            electiveSubjects: (isChecked && !cellData?.electiveSubjects) ? [] : cellData?.electiveSubjects
                                          });
                                        }}
                                        className="rounded border-white/20 bg-white/10 text-green-500 focus:ring-green-500"
                                      />
                                      <label htmlFor={`isElective-${day}-${period.periodNumber}`} className="text-xs text-white/70">
                                        Is this an elective period?
                                      </label>
                                    </div>

                                    {/* Main Subject, Teacher, Room - Only show if not a lab and not elective */}
                                    {!cellData?.isLab && !cellData?.isElective && (
                                      <>
                                        <AutocompleteInput
                                          value={cellData?.subject || ''}
                                          onChange={(value) => updateCreatingSchedule(day, period.periodNumber, {
                                            ...cellData,
                                            subject: value
                                          })}
                                          options={subjects}
                                          placeholder="Subject"
                                          className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                        />
                                        {/* Professional Inline Teacher Input with Autocomplete */}
                                        <div className="relative">
                                          <div className="relative">
                                            <AutocompleteInput
                                              value={inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || ''}
                                              onChange={(value) => handleInlineTeacherInputChange(
                                                value,
                                                day,
                                                period.periodNumber,
                                                (val) => updateCreatingSchedule(day, period.periodNumber, {
                                                  ...cellData,
                                                  teacher: val
                                                })
                                              )}
                                              options={teachers.map(t => ({ id: t.uid, name: t.shortCode }))}
                                              placeholder="Enter teacher shortcode"
                                              className="w-full px-2 py-1 pr-8 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                            />
                                            <div className="absolute right-2 top-1/2 transform -translate-y-1/2 z-10 flex items-center gap-1">
                                              {cellData?.subject && !cellData?.teacher && (
                                                <button
                                                  onClick={() => {
                                                    const bestTeacher = findBestTeacher(cellData.subject, day, period.periodNumber, cellData.span || 1, Object.values(cellData.groupTeachers || {}));
                                                    if (bestTeacher) {
                                                      updateCreatingSchedule(day, period.periodNumber, {
                                                        ...cellData,
                                                        teacher: bestTeacher
                                                      });
                                                    }
                                                  }}
                                                  title="Auto-assign teacher based on expertise"
                                                  className="p-1 hover:bg-blue-500/20 rounded-full text-blue-400 transition-all hover:scale-110"
                                                >
                                                  <Bolt className="w-3 h-3" />
                                                </button>
                                              )}
                                              {(inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher) && (
                                                <div className={`w-3 h-3 rounded-full ${
                                                  teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || '').toLowerCase())
                                                    ? 'bg-green-400'
                                                    : 'bg-red-400'
                                                }`}></div>
                                              )}
                                            </div>
                                          </div>

                                          {/* Inline Validation Message */}
                                          {(inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher) && (
                                            <p className={`text-xs mt-1 flex items-center ${
                                              teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || '').toLowerCase())
                                                ? 'text-green-300'
                                                : 'text-red-300'
                                            }`}>
                                              <div className={`w-2 h-2 rounded-full mr-1 ${
                                                teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || '').toLowerCase())
                                                  ? 'bg-green-400'
                                                  : 'bg-red-400'
                                              }`}></div>
                                              {teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || '').toLowerCase())
                                                ? 'Valid teacher'
                                                : 'Invalid teacher'
                                              }
                                            </p>
                                          )}
                                        </div>

                                        <AutocompleteInput
                                          value={cellData?.roomNumber || ''}
                                          onChange={(value) => updateCreatingSchedule(day, period.periodNumber, {
                                            ...cellData,
                                            roomNumber: value
                                          })}
                                          options={rooms}
                                          placeholder="Room"
                                          className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                        />
                                        <input
                                          type="text"
                                          placeholder="Lab Number"
                                          value={cellData?.labNumber || ''}
                                          onChange={(e) => updateCreatingSchedule(day, period.periodNumber, {
                                            ...cellData,
                                            labNumber: e.target.value
                                          })}
                                          className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                        />
                                      </>
                                    )}

                                    {/* Enhanced Group Selection - Only show for lab periods */}
                                    {cellData?.isLab && (
                                      <div className="space-y-3">
                                        <div>
                                          <label className="block text-xs text-white/70 mb-1">
                                            <div className="flex items-center space-x-1">
                                              <Users className="w-3 h-3" />
                                              <span>Group Numbers (for Labs)</span>
                                            </div>
                                          </label>
                                        <select
                                          multiple
                                          value={cellData?.groupNumber ? cellData.groupNumber.split(',') : []}
                                          onChange={(e) => {
                                            const selectedGroups = Array.from(e.target.selectedOptions, option => option.value);
                                            updateCreatingSchedule(day, period.periodNumber, {
                                              ...cellData,
                                              groupNumber: selectedGroups.join(',')
                                            });
                                          }}
                                          className="w-full px-2 py-1 bg-slate-800 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500 h-20"
                                          size={Math.min(availableGroups.length, 4)}
                                        >
                                          {availableGroups.map(group => (
                                            <option key={group} value={String(group || '').replace('C', '')} className="bg-slate-800 text-white">
                                              {group}
                                            </option>
                                          ))}
                                        </select>
                                        <div className="flex items-center justify-between mt-1">
                                          <p className="text-xs text-white/60">Select multiple groups for lab sessions</p>
                                          <div className="flex space-x-2">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                // Select all groups
                                                const allGroups = availableGroups.map(g => String(g || '').replace('C', ''));
                                                updateCreatingSchedule(day, period.periodNumber, {
                                                  ...cellData,
                                                  groupNumber: allGroups.join(',')
                                                });
                                              }}
                                              className="text-xs text-blue-300 hover:text-blue-100 underline cursor-pointer px-2 py-1 rounded hover:bg-blue-500/20 transition-colors"
                                              title="Select all available groups"
                                            >
                                              Select All
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                // For inline editing, we'll show the lab subjects section
                                                // This is handled automatically when groups are selected
                                              }}
                                              className="text-xs text-green-300 hover:text-green-100 underline cursor-pointer px-2 py-1 rounded hover:bg-green-500/20 transition-colors"
                                              title="Group-specific forms will appear automatically when groups are selected"
                                            >
                                              Group Forms Active
                                            </button>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Enhanced Lab/Elective Subjects Assignment - Inline Editing */}
                                      {cellData?.groupNumber && cellData.groupNumber.split(',').filter(g => g.trim()).length > 0 && (
                                        <div className="mt-2 p-2 rounded border bg-blue-500/10 border-blue-400/30">
                                          <div className="flex items-center space-x-1 mb-2">
                                            <BookOpen className="w-3 h-3 text-blue-300" />
                                            <label className="text-xs font-medium text-blue-200">
                                              Lab Group Details
                                            </label>
                                            <span className="text-xs text-blue-300 bg-blue-500/20 px-1 py-0.5 rounded">
                                              {cellData.groupNumber.split(',').filter(g => g.trim()).length} groups
                                            </span>
                                          </div>

                                          <div className="space-y-2 max-h-48 overflow-y-auto">
                                            {cellData.groupNumber.split(',').filter(g => g.trim()).map(groupNum => {
                                              const groupName = `C${groupNum.trim()}`;
                                              const currentSubject = cellData.groupSubjects?.[groupName] || '';
                                              const currentTeacher = cellData.groupTeachers?.[groupName] || '';
                                              const currentRoom = cellData.groupRooms?.[groupName] || '';
                                              return (
                                                <div key={groupName} className="bg-white/5 rounded p-2 border border-blue-400/20">
                                                  <div className="flex items-center space-x-1 mb-2">
                                                    <div className="w-4 h-4 bg-blue-400 text-white rounded-full flex items-center justify-center text-[10px] font-bold">
                                                      {groupNum.trim()}
                                                    </div>
                                                    <label className="text-xs font-semibold text-white/80">{groupName}</label>
                                                  </div>
                                                  <div className="space-y-2">
                                                    <AutocompleteInput
                                                      value={currentSubject}
                                                      onChange={(value) => {
                                                        const newGroupSubjects = {
                                                          ...cellData.groupSubjects,
                                                          [groupName]: value
                                                        };
                                                        updateCreatingSchedule(day, period.periodNumber, {
                                                          ...cellData,
                                                          groupSubjects: newGroupSubjects
                                                        });
                                                      }}
                                                      options={subjects}
                                                      placeholder="Select Subject"
                                                      className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                    />
                                                    {/* Group Teacher Input with Autocomplete */}
                                                    <div className="relative">
                                                      <AutocompleteInput
                                                        value={inlineTeacherInputs[`${day}-${period.periodNumber}-${groupName}-teacher`] || currentTeacher}
                                                        onChange={(value) => handleInlineTeacherInputChange(
                                                          value,
                                                          day,
                                                          period.periodNumber,
                                                          (val) => {
                                                            const newGroupTeachers = {
                                                              ...cellData.groupTeachers,
                                                              [groupName]: val
                                                            };
                                                            updateCreatingSchedule(day, period.periodNumber, {
                                                              ...cellData,
                                                              groupTeachers: newGroupTeachers
                                                            });
                                                          },
                                                          `${groupName}-teacher`
                                                        )}
                                                        options={teachers.map(t => ({ id: t.uid, name: t.shortCode }))}
                                                        placeholder={`Teacher for ${groupName}`}
                                                        className="w-full px-2 py-1 pr-8 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                      />
                                                      <div className="absolute right-2 top-1/2 transform -translate-y-1/2 z-10 flex items-center gap-1">
                                                        {currentSubject && !currentTeacher && (
                                                          <button
                                                            onClick={() => {
                                                              const otherGroupTeachers = Object.entries(cellData.groupTeachers || {})
                                                                .filter(([name]) => name !== groupName)
                                                                .map(([, t]) => t);
                                                              const bestTeacher = findBestTeacher(currentSubject, day, period.periodNumber, 1, otherGroupTeachers);
                                                              if (bestTeacher) {
                                                                const newGroupTeachers = {
                                                                  ...cellData.groupTeachers,
                                                                  [groupName]: bestTeacher
                                                                };
                                                                updateCreatingSchedule(day, period.periodNumber, {
                                                                  ...cellData,
                                                                  groupTeachers: newGroupTeachers
                                                                });
                                                              }
                                                            }}
                                                            title="Auto-assign teacher based on expertise"
                                                            className="p-1 hover:bg-blue-500/20 rounded-full text-blue-400 transition-all hover:scale-110"
                                                          >
                                                            <Bolt className="w-3 h-3" />
                                                          </button>
                                                        )}
                                                        {(inlineTeacherInputs[`${day}-${period.periodNumber}-${groupName}-teacher`] || currentTeacher) && (
                                                          <div className={`w-3 h-3 rounded-full ${
                                                            teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}-${groupName}-teacher`] || currentTeacher || '').toLowerCase())
                                                              ? 'bg-green-400'
                                                              : 'bg-red-400'
                                                          }`}></div>
                                                        )}
                                                      </div>
                                                    </div>
                                                    <AutocompleteInput
                                                      value={currentRoom}
                                                      onChange={(value) => {
                                                        const newGroupRooms = {
                                                          ...cellData.groupRooms,
                                                          [groupName]: value
                                                        };
                                                        updateCreatingSchedule(day, period.periodNumber, {
                                                          ...cellData,
                                                          groupRooms: newGroupRooms
                                                        });
                                                      }}
                                                      options={rooms}
                                                      placeholder="Select Room"
                                                      className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                    />
                                                  </div>
                                                </div>
                                              );
                                            })}
                                          </div>

                                          <div className="mt-1 p-1 rounded text-xs bg-blue-500/20 text-blue-200">
                                            <strong>Tip:</strong> Leave fields blank to use main values, or enter specific details for each group
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                    )}

                                    {/* Elective Subjects - Multiple subjects without group selection */}
                                    {cellData?.isElective && (
                                      <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                          <label className="block text-xs text-white/70">
                                            <div className="flex items-center space-x-1">
                                              <BookOpen className="w-3 h-3" />
                                              <span>Elective Subjects</span>
                                            </div>
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const newElectiveSubjects = [...(cellData?.electiveSubjects || []), { subject: '', teacher: '', room: '' }];
                                              updateCreatingSchedule(day, period.periodNumber, {
                                                ...cellData,
                                                electiveSubjects: newElectiveSubjects
                                              });
                                            }}
                                            className="text-xs text-green-300 hover:text-green-100 underline cursor-pointer px-2 py-1 rounded hover:bg-green-500/20 transition-colors flex items-center gap-1"
                                          >
                                            <Plus className="w-3 h-3" />
                                            Add Elective Subject
                                          </button>
                                        </div>

                                        {cellData?.electiveSubjects && cellData?.electiveSubjects.length > 0 ? (
                                          <div className="space-y-2 max-h-48 overflow-y-auto">
                                            {cellData?.electiveSubjects.map((elective, index) => (
                                              <div key={index} className="bg-green-500/10 rounded p-2 border border-green-400/30">
                                                <div className="flex items-center justify-between mb-2">
                                                  <div className="flex items-center space-x-1">
                                                    <div className="w-4 h-4 bg-green-400 text-white rounded-full flex items-center justify-center text-[10px] font-bold">
                                                      {index + 1}
                                                    </div>
                                                    <label className="text-xs font-semibold text-green-200">Elective {index + 1}</label>
                                                  </div>
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      const newElectiveSubjects = cellData?.electiveSubjects.filter((_, i) => i !== index);
                                                      updateCreatingSchedule(day, period.periodNumber, {
                                                        ...cellData,
                                                        electiveSubjects: newElectiveSubjects
                                                      });
                                                    }}
                                                    className="text-red-400 hover:text-red-300 transition-colors"
                                                    title="Remove this elective"
                                                  >
                                                    <Trash2 className="w-3 h-3" />
                                                  </button>
                                                </div>
                                                <div className="space-y-2">
                                                  <AutocompleteInput
                                                    value={elective.subject || ''}
                                                    onChange={(value) => {
                                                      const newElectiveSubjects = [...cellData?.electiveSubjects];
                                                      newElectiveSubjects[index] = { ...newElectiveSubjects[index], subject: value };
                                                      updateCreatingSchedule(day, period.periodNumber, {
                                                        ...cellData,
                                                        electiveSubjects: newElectiveSubjects
                                                      });
                                                    }}
                                                    options={subjects}
                                                    placeholder="Select Subject"
                                                    className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-green-500"
                                                  />
                                                  <div className="relative">
                                                    <AutocompleteInput
                                                      value={inlineTeacherInputs[`${day}-${period.periodNumber}-elective-${index}-teacher`] || elective.teacher || ''}
                                                      onChange={(value) => handleInlineTeacherInputChange(
                                                        value,
                                                        day,
                                                        period.periodNumber,
                                                        (val) => {
                                                          const newElectiveSubjects = [...cellData?.electiveSubjects];
                                                          newElectiveSubjects[index] = { ...newElectiveSubjects[index], teacher: val };
                                                          updateCreatingSchedule(day, period.periodNumber, {
                                                            ...cellData,
                                                            electiveSubjects: newElectiveSubjects
                                                          });
                                                        },
                                                        `elective-${index}-teacher`
                                                      )}
                                                      options={teachers.map(t => ({ id: t.uid, name: t.shortCode }))}
                                                      placeholder="Teacher Shortcode"
                                                      className="w-full px-2 py-1 pr-8 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-green-500"
                                                    />
                                                    <div className="absolute right-2 top-1/2 transform -translate-y-1/2 z-10 flex items-center gap-1">
                                                      {elective.subject && !elective.teacher && (
                                                        <button
                                                          onClick={() => {
                                                            const bestTeacher = findBestTeacher(elective.subject, day, period.periodNumber, 1, []);
                                                            if (bestTeacher) {
                                                              const newElectiveSubjects = [...cellData?.electiveSubjects];
                                                              newElectiveSubjects[index] = { ...newElectiveSubjects[index], teacher: bestTeacher };
                                                              updateCreatingSchedule(day, period.periodNumber, {
                                                                ...cellData,
                                                                electiveSubjects: newElectiveSubjects
                                                              });
                                                            }
                                                          }}
                                                          title="Auto-assign teacher based on expertise"
                                                          className="p-1 hover:bg-green-500/20 rounded-full text-green-400 transition-all hover:scale-110"
                                                        >
                                                          <Bolt className="w-3 h-3" />
                                                        </button>
                                                      )}
                                                      {(inlineTeacherInputs[`${day}-${period.periodNumber}-elective-${index}-teacher`] || elective.teacher) && (
                                                        <div className={`w-3 h-3 rounded-full ${
                                                          teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}-elective-${index}-teacher`] || elective.teacher || '').toLowerCase())
                                                            ? 'bg-green-400'
                                                            : 'bg-red-400'
                                                        }`}></div>
                                                      )}
                                                    </div>
                                                  </div>
                                                  <AutocompleteInput
                                                    value={elective.room || ''}
                                                    onChange={(value) => {
                                                      const newElectiveSubjects = [...cellData?.electiveSubjects];
                                                      newElectiveSubjects[index] = { ...newElectiveSubjects[index], room: value };
                                                      updateCreatingSchedule(day, period.periodNumber, {
                                                        ...cellData,
                                                        electiveSubjects: newElectiveSubjects
                                                      });
                                                    }}
                                                    options={rooms}
                                                    placeholder="Room"
                                                    className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-green-500"
                                                  />
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        ) : (
                                          <div className="p-3 border-2 border-dashed border-green-400/30 rounded-lg text-center">
                                            <p className="text-xs text-green-300">No elective subjects added yet. Click "Add Elective Subject" to add one or more electives.</p>
                                          </div>
                                        )}

                                        <div className="mt-1 p-1 rounded text-xs bg-green-500/20 text-green-200">
                                          <strong>Tip:</strong> Add multiple elective subjects. Students will see only their assigned elective in their dashboard.
                                        </div>
                                      </div>
                                    )}
                                    <div className="flex items-center space-x-2">
                                      <label className="text-xs text-white/70">Span:</label>
                                      <select
                                        value={cellData?.span || 1}
                                        onChange={(e) => updateCreatingSchedule(day, period.periodNumber, {
                                          ...cellData,
                                          span: parseInt(e.target.value) || 1
                                        })}
                                        className="px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                                      >
                                        {Array.from({length: (routineConfig.clusteredPeriods || 1)}, (_, i) => i + 1).map(num => (
                                          <option key={num} value={num} className="bg-slate-800 text-white">{num} period{num > 1 ? 's' : ''}</option>
                                        ))}
                                      </select>
                                    </div>
                                    {/* Clear Cell Button for Create Mode */}
                                    <button
                                      onClick={() => clearCellData(day, period.periodNumber)}
                                      className="mt-2 w-full px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-xs transition-colors flex items-center justify-center"
                                      title="Clear this cell"
                                    >
                                      <Trash2 className="w-3 h-3 mr-1" />
                                      <span>Clear Cell</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="bg-blue-500/10 border border-blue-500/20 rounded p-2 text-center">
                                    <div className="text-xs text-blue-300">Part of span</div>
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Save/Cancel Buttons */}
            <div className="flex justify-center space-x-4">
              {editingRoutineId && (
                <button
                  onClick={() => {
                    setEditingRoutineId(null);
                    setRoutineConfig({
                      numberOfPeriods: 6,
                      periodDuration: 45,
                      schoolStartTime: '09:00',
                      schoolEndTime: '15:00',
                      breakDuration: 60,
                      breakAfterPeriod: 3,
                      clusteredPeriods: 1,
                      course: '',
                      year: '1',
                      stream: '',
                      semester: '1',
                      section: 'A',
                      workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
                    });
                    setWeeklyRoutine({});
                    setGeneratedPeriods([]);
                    setView('view');
                  }}
                  className="flex items-center space-x-3 px-6 py-4 rounded-2xl font-bold text-white shadow-xl bg-gradient-to-r from-gray-500 to-gray-600 hover:shadow-gray-500/30 hover:translate-y-[-2px] active:scale-[0.98] transition-all duration-300"
                >
                  <X className="w-5 h-5" />
                  <span>Cancel Edit</span>
                </button>
              )}
              <button
                onClick={saveAsDraft}
                disabled={loading}
                className={`flex items-center space-x-3 px-8 py-4 rounded-2xl font-bold text-white shadow-xl transition-all duration-300 ${
                  loading
                    ? 'bg-gray-500 cursor-not-allowed'
                    : 'bg-gradient-to-r from-amber-500 to-orange-600 hover:shadow-amber-500/30 hover:translate-y-[-2px] active:scale-[0.98]'
                }`}
                title="Save as draft to continue editing later without sending notifications"
              >
                {loading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-5 h-5" />
                    <span>Save as Draft</span>
                  </>
                )}
              </button>
              <button
                onClick={saveWeeklyRoutine}
                disabled={loading}
                className={`flex items-center space-x-3 px-8 py-4 rounded-2xl font-bold text-white shadow-xl transition-all duration-300 ${
                  loading
                    ? 'bg-gray-500 cursor-not-allowed'
                    : 'bg-gradient-to-r from-green-500 to-emerald-600 hover:shadow-green-500/30 hover:translate-y-[-2px] active:scale-[0.98]'
                }`}
                title="Save and finalize routine to send notifications to all teachers"
              >
                {loading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-5 h-5" />
                    <span>{editingRoutineId ? 'Update Weekly Routine' : 'Save Weekly Routine'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {view === 'view' && (
          <div className="space-y-8">
            <div className="text-center py-8">
              <h2 className="text-4xl font-bold mb-4 bg-gradient-to-r from-white to-blue-200 bg-clip-text text-transparent">
                Weekly Routines
              </h2>
              <p className="text-xl text-white/70 max-w-2xl mx-auto">
                View and manage all your created weekly class routines.
              </p>
              <div className="flex justify-center gap-6 mt-4">
                <div className="flex items-center gap-2 text-amber-400">
                  <Save className="w-4 h-4" />
                  <span className="text-sm font-medium">
                    {savedRoutines.filter(r => r.status === 'draft').length} Drafts
                  </span>
                </div>
                <div className="flex items-center gap-2 text-green-400">
                  <CheckCircle className="w-4 h-4" />
                  <span className="text-sm font-medium">
                    {savedRoutines.filter(r => r.status === 'finalized').length} Finalized
                  </span>
                </div>
              </div>
            </div>

            {/* Search and Filter UI */}
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 mb-6">
              <h3 className="text-xl font-bold mb-4 text-white">Search & Filter Routines</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Search</label>
                  <input
                    type="text"
                    placeholder="Search anything..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Status</label>
                  <select
                    value={filters.status}
                    onChange={(e) => setFilters(prev => ({...prev, status: e.target.value}))}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="" className="bg-slate-800 text-white">All Status</option>
                    <option value="draft" className="bg-slate-800 text-white">Drafts Only</option>
                    <option value="finalized" className="bg-slate-800 text-white">Finalized Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Year</label>
                  <select
                    value={filters.year}
                    onChange={(e) => setFilters(prev => ({...prev, year: e.target.value}))}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="" className="bg-slate-800 text-white">All Years</option>
                    {Array.from({length: 8}, (_, i) => (i + 1).toString()).map(year => (
                      <option key={year} value={year} className="bg-slate-800 text-white">{year}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Semester</label>
                  <select
                    value={filters.semester}
                    onChange={(e) => setFilters(prev => ({...prev, semester: e.target.value}))}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="" className="bg-slate-800 text-white">All Semesters</option>
                    {Array.from({length: 8}, (_, i) => (i + 1).toString()).map(sem => (
                      <option key={sem} value={sem} className="bg-slate-800 text-white">{sem}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-2">Section</label>
                  <select
                    value={filters.section}
                    onChange={(e) => setFilters(prev => ({...prev, section: e.target.value}))}
                    className="w-full px-4 py-3 bg-slate-900 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="" className="bg-slate-800 text-white">All Sections</option>
                    {['A', 'B', 'C', 'D', 'E', 'F'].map(section => (
                      <option key={section} value={section} className="bg-slate-800 text-white">{section}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mb-4">
                <label className="block text-sm font-medium text-white/90 mb-2">Working Days (Select multiple)</label>
                <div className="flex flex-wrap gap-2">
                  {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map(day => (
                    <label key={day} className="flex items-center space-x-2 bg-white/10 px-3 py-2 rounded-lg">
                      <input
                        type="checkbox"
                        checked={filters.workingDays.includes(day)}
                        onChange={(e) => {
                          const newDays = e.target.checked
                            ? [...filters.workingDays, day]
                            : filters.workingDays.filter(d => d !== day);
                          setFilters(prev => ({...prev, workingDays: newDays}));
                        }}
                        className="rounded border-white/20 bg-white/10 text-blue-500 focus:ring-blue-500"
                      />
                      <span className="text-sm text-white/90 capitalize">{day}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setFilters({ year: '', semester: '', section: '', workingDays: [], status: '' });
                  }}
                  className="px-6 py-3 bg-gray-600 text-white rounded-xl hover:bg-gray-700 transition-all duration-300"
                >
                  Clear All Filters
                </button>
              </div>
            </div>

            {/* Export Options */}
            {savedRoutines.length > 0 && (
              <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
                <h3 className="text-2xl font-bold mb-4 text-white">Export All Routines</h3>
                <p className="text-white/70 mb-6">Download all your weekly routines in different formats</p>
                <div className="flex flex-wrap gap-4 justify-center">
                  <button
                    onClick={exportAllToCSV}
                    className="flex items-center space-x-3 px-6 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-all duration-300 shadow-lg hover:shadow-xl"
                  >
                    <FileText className="w-5 h-5" />
                    <span>Export as CSV</span>
                  </button>
                  <button
                    onClick={exportAllToExcel}
                    className="flex items-center space-x-3 px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all duration-300 shadow-lg hover:shadow-xl"
                  >
                    <FileSpreadsheet className="w-5 h-5" />
                    <span>Export as Excel</span>
                  </button>
                  <button
                    onClick={exportAllToPDF}
                    className="flex items-center space-x-3 px-6 py-3 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-all duration-300 shadow-lg hover:shadow-xl"
                  >
                    <Download className="w-5 h-5" />
                    <span>Export as PDF</span>
                  </button>
                </div>
                <p className="text-xs text-white/50 mt-4 text-center">
                  Note: Excel and PDF exports use simplified formats. For advanced features, consider using dedicated libraries.
                </p>
              </div>
            )}

            {filteredRoutines.length === 0 ? (
              savedRoutines.length === 0 ? (
                <div className="text-center py-20">
                  <Calendar className="w-24 h-24 text-white/30 mx-auto mb-6" />
                  <h3 className="text-2xl font-bold mb-4">No Routines Created</h3>
                  <p className="text-white/70">Create your first weekly routine using the Create Routine tab.</p>
                </div>
              ) : (
                <div className="text-center py-20">
                  <Calendar className="w-24 h-24 text-white/30 mx-auto mb-6" />
                  <h3 className="text-2xl font-bold mb-4">No Routines Match Your Search</h3>
                  <p className="text-white/70">Try adjusting your search query or filters.</p>
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setFilters({ year: '', semester: '', section: '', workingDays: [], status: '' });
                    }}
                    className="mt-4 px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all duration-300"
                  >
                    Clear Filters
                  </button>
                </div>
              )
            ) : (
              <div className="space-y-6">
                {filteredRoutines.map((routine) => {
                  const isEditing = editingRoutineId === routine.id;
                  const currentData = isEditing ? editingRoutineData : routine;
                  
                  // Calculate prepended and appended slots for special events outside school hours
                  const schoolStartMinutes = timeToMinutes(currentData.config.schoolStartTime);
                  const schoolEndMinutes = timeToMinutes(currentData.config.schoolEndTime);
                  const routinePrependedSlots = [];
                  const routineAppendedSlots = [];
                  
                  Object.entries(weekEvents).forEach(([, events]) => {
                    events.forEach(event => {
                      const eventStartMinutes = timeToMinutes(event.startTime);
                      const eventEndMinutes = timeToMinutes(event.endTime);
                      
                      // Prepend if starts before school
                      if (eventStartMinutes < schoolStartMinutes) {
                        const timeKey = `${event.startTime}-${currentData.config.schoolStartTime}`;
                        if (!routinePrependedSlots.find(s => s.timeKey === timeKey)) {
                          routinePrependedSlots.push({
                            startTime: event.startTime,
                            endTime: currentData.config.schoolStartTime,
                            timeKey: timeKey,
                            isPrepended: true
                          });
                        }
                      }
                      
                      // Append if ends after school
                      if (eventEndMinutes > schoolEndMinutes) {
                        const timeKey = `${currentData.config.schoolEndTime}-${event.endTime}`;
                        if (!routineAppendedSlots.find(s => s.timeKey === timeKey)) {
                          routineAppendedSlots.push({
                            startTime: currentData.config.schoolEndTime,
                            endTime: event.endTime,
                            timeKey: timeKey,
                            isAppended: true
                          });
                        }
                      }
                    });
                  });
                  routinePrependedSlots.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
                  routineAppendedSlots.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

                  return (
                    <div key={routine.id} className={`bg-white/10 backdrop-blur-md rounded-2xl border transition-all duration-300 ${
                      isEditing 
                        ? 'border-blue-400 shadow-lg shadow-blue-500/20' 
                        : routine.status === 'draft'
                          ? 'border-amber-500/50 shadow-lg shadow-amber-500/10'
                          : 'border-white/20'
                    }`}>
                      {isEditing ? (
                        // Inline Editing Mode
                        <div className="p-6">
                          <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                              <h3 className="text-2xl font-bold text-white">Edit Weekly Routine</h3>
                              {routine.status === 'draft' && (
                                <span className="px-3 py-1 bg-amber-500/20 text-amber-400 text-xs font-bold rounded-full border border-amber-500/30 flex items-center gap-1">
                                  <Save className="w-3 h-3" />
                                  DRAFT
                                </span>
                              )}
                            </div>
                            <div className="flex items-center space-x-3">
                              <button
                                onClick={saveInlineEdit}
                                className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                              >
                                <CheckCircle className="w-4 h-4" />
                                <span>Save Changes</span>
                              </button>
                              <button
                                onClick={cancelInlineEdit}
                                className="flex items-center space-x-2 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
                              >
                                <X className="w-4 h-4" />
                                <span>Cancel</span>
                              </button>
                            </div>
                          </div>

                          {/* Configuration Editing */}
                          <div className="bg-white/5 rounded-xl p-4 mb-6">
                            <h4 className="text-lg font-semibold text-white mb-4">Basic Configuration</h4>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Periods</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="12"
                                  value={currentData.config.numberOfPeriods || 6}
                                  onChange={(e) => updateEditingConfig({ numberOfPeriods: parseInt(e.target.value) || 6 })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Duration (min)</label>
                                <input
                                  type="number"
                                  min="15"
                                  max="120"
                                  value={currentData.config.periodDuration || 45}
                                  onChange={(e) => updateEditingConfig({ periodDuration: parseInt(e.target.value) || 45 })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Start Time</label>
                                <input
                                  type="time"
                                  value={currentData.config.schoolStartTime || '09:00'}
                                  onChange={(e) => updateEditingConfig({ schoolStartTime: e.target.value })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">End Time</label>
                                <input
                                  type="time"
                                  value={currentData.config.schoolEndTime || '15:00'}
                                  onChange={(e) => updateEditingConfig({ schoolEndTime: e.target.value })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Break Duration (min)</label>
                                <input
                                  type="number"
                                  min="5"
                                  max="120"
                                  value={currentData.config.breakDuration || 60}
                                  onChange={(e) => updateEditingConfig({ breakDuration: parseInt(e.target.value) || 60 })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Break After Period</label>
                                <select
                                  value={currentData.config.breakAfterPeriod || 3}
                                  onChange={(e) => updateEditingConfig({ breakAfterPeriod: parseInt(e.target.value) || 3 })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                  {Array.from({length: currentData.config.numberOfPeriods || 6}, (_, i) => i + 1).map(period => (
                                    <option key={period} value={period} className="bg-slate-800 text-white">After Period {period}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Clustered</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="4"
                                  value={currentData.config.clusteredPeriods || 1}
                                  onChange={(e) => updateEditingConfig({ clusteredPeriods: parseInt(e.target.value) || 1 })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Course</label>
                                <input
                                  type="text"
                                  value={currentData.config.course || ''}
                                  onChange={(e) => updateEditingConfig({ course: e.target.value })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                  placeholder="Enter course name"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Year</label>
                                <select
                                  value={currentData.config.year || '1'}
                                  onChange={(e) => updateEditingConfig({ year: e.target.value })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                  {Array.from({length: 8}, (_, i) => (i + 1).toString()).map(year => (
                                    <option key={year} value={year} className="bg-slate-800 text-white">{year} Year</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Stream</label>
                                <input
                                  type="text"
                                  value={currentData.config.stream || ''}
                                  onChange={(e) => updateEditingConfig({ stream: e.target.value })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                  placeholder="Enter stream name"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Semester</label>
                                <select
                                  value={currentData.config.semester || '1'}
                                  onChange={(e) => updateEditingConfig({ semester: e.target.value })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                  {Array.from({length: 8}, (_, i) => (i + 1).toString()).map(semester => (
                                    <option key={semester} value={semester} className="bg-slate-800 text-white">{semester} Semester</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-white/90 mb-2">Section</label>
                                <select
                                  value={currentData.config.section || 'A'}
                                  onChange={(e) => updateEditingConfig({ section: e.target.value })}
                                  className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                  {['A', 'B', 'C', 'D', 'E', 'F'].map(section => (
                                    <option key={section} value={section} className="bg-slate-800 text-white">Section {section}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <div className="mt-4">
                              <label className="block text-sm font-medium text-white/90 mb-2">Working Days</label>
                              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map(day => (
                                  <label key={day} className="flex items-center space-x-2 bg-white/10 px-3 py-2 rounded-lg">
                                    <input
                                      type="checkbox"
                                      checked={(currentData.config.workingDays || []).includes(day)}
                                      onChange={(e) => {
                                        const newDays = e.target.checked
                                          ? [...(currentData.config.workingDays || []), day]
                                          : (currentData.config.workingDays || []).filter(d => d !== day);
                                        updateEditingConfig({ workingDays: newDays });
                                      }}
                                      className="rounded border-white/20 bg-white/10 text-blue-500 focus:ring-blue-500"
                                    />
                                    <span className="text-sm text-white/90 capitalize">{day}</span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Schedule Editing */}
                          <div className="bg-white/5 rounded-xl p-4">
                            <h4 className="text-lg font-semibold text-white mb-4">Weekly Schedule</h4>
                            <div className="overflow-x-auto">
                              <table className="w-full border-collapse">
                                <thead>
                                  <tr>
                                    <th className="p-2 text-left text-white font-bold border-b border-white/20">Period</th>
                                    <th className="p-2 text-left text-white font-bold border-b border-white/20">Time</th>
                                    {(currentData.config.workingDays || []).map((day, index) => (
                                      <th key={day} className="p-2 text-center text-white font-bold border-b border-white/20 capitalize min-w-[180px]">
                                        <div className="flex items-center justify-between">
                                          <span>{day}</span>
                                          {index < (currentData.config.workingDays || []).length - 1 && (
                                            <button
                                              onClick={() => copyEditingColumnToNext(day)}
                                              title={`Copy ${day} schedule to ${(currentData.config.workingDays || [])[index + 1]}`}
                                              className="ml-2 px-2 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-xs transition-colors flex items-center space-x-1"
                                            >
                                              <ArrowRight className="w-3 h-3" />
                                              <span>Copy</span>
                                            </button>
                                          )}
                                        </div>
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {(currentData.periods || []).map((period, periodIndex) => (
                                    <tr key={periodIndex} className="border-b border-white/10">
                                      <td className="p-2 text-white font-medium text-sm">
                                        Period {period.periodNumber}
                                      </td>
                                      <td className="p-2 text-white/70 text-xs">
                                        {period.startTime} - {period.endTime}
                                      </td>
                                      {(currentData.config.workingDays || []).map(day => {
                                        const cellData = currentData.schedule[day]?.[period.periodNumber];
                                        const isSpanned = cellData && !cellData.spanStart && cellData.span > 1;
                                        const canEdit = !isSpanned;

                                        const cellClashes = getCellClashes(day, period.periodNumber);
                                        const hasClash = cellClashes.length > 0;

                                        return (
                                          <td key={day} className="p-1">
                                            {canEdit ? (
                                              <div className={`rounded p-2 space-y-1 transition-all ${
                                                cellData?.justCleared
                                                  ? 'bg-yellow-500/20 border-2 border-yellow-500/50 animate-pulse'
                                                  : hasClash
                                                    ? 'bg-red-900/30 border-2 border-red-500/80 ring-2 ring-red-500/50'
                                                    : 'bg-white/10'
                                              }`}>
                                                {hasClash && (
                                                  <div className="bg-red-500/20 border border-red-500/50 rounded p-1 flex items-center gap-1">
                                                    <AlertTriangle className="w-3 h-3 text-red-400" />
                                                    <span className="text-xs text-red-300 font-medium">
                                                      {cellClashes[0]?.type === 'teacher' ? '🎓 Teacher conflict' : '🏫 Room conflict'}
                                                    </span>
                                                  </div>
                                                )}
                                                {/* Lab Period Checkbox */}
                                                <div className="flex items-center space-x-2 mb-2">
                                                  <input
                                                    type="checkbox"
                                                    id={`edit-isLab-${day}-${period.periodNumber}`}
                                                    checked={cellData?.isLab || false}
                                                    onChange={(e) => updateEditingSchedule(day, period.periodNumber, {
                                                      ...cellData,
                                                      isLab: e.target.checked,
                                                      isElective: e.target.checked ? false : cellData?.isElective
                                                    })}
                                                    className="rounded border-white/20 bg-white/10 text-blue-500 focus:ring-blue-500"
                                                  />
                                                  <label htmlFor={`edit-isLab-${day}-${period.periodNumber}`} className="text-xs text-white/70">
                                                    Is this period a lab?
                                                  </label>
                                                </div>

                                                {/* Elective Period Checkbox */}
                                                <div className="flex items-center space-x-2 mb-2">
                                                  <input
                                                    type="checkbox"
                                                    id={`edit-isElective-${day}-${period.periodNumber}`}
                                                    checked={cellData?.isElective || false}
                                                    onChange={(e) => {
                                                      const isChecked = e.target.checked;
                                                      updateEditingSchedule(day, period.periodNumber, {
                                                        ...cellData,
                                                        isElective: isChecked,
                                                        isLab: isChecked ? false : cellData?.isLab,
                                                        // Clear main fields and initialize electiveSubjects
                                                        subject: isChecked ? '' : cellData?.subject,
                                                        teacher: isChecked ? '' : cellData?.teacher,
                                                        roomNumber: isChecked ? '' : cellData?.roomNumber,
                                                        electiveSubjects: (isChecked && !cellData?.electiveSubjects) ? [] : cellData?.electiveSubjects
                                                      });
                                                    }}
                                                    className="rounded border-white/20 bg-white/10 text-green-500 focus:ring-green-500"
                                                  />
                                                  <label htmlFor={`edit-isElective-${day}-${period.periodNumber}`} className="text-xs text-white/70">
                                                    Is this an elective period?
                                                  </label>
                                                </div>

                                                {/* Main Subject, Teacher, Room - Only show if not a lab and not elective */}
                                                {!cellData?.isLab && !cellData?.isElective && (
                                                  <>
                                                    <AutocompleteInput
                                                      value={cellData?.subject || ''}
                                                      onChange={(value) => updateEditingSchedule(day, period.periodNumber, {
                                                        ...cellData,
                                                        subject: value
                                                      })}
                                                      options={subjects}
                                                      placeholder="Subject"
                                                      className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                    />
                                                {/* Professional Inline Teacher Input with Autocomplete */}
                                                <div className="relative">
                                                  <div className="relative">
                                                    <AutocompleteInput
                                                      value={inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || ''}
                                                      onChange={(value) => handleInlineTeacherInputChange(
                                                        value,
                                                        day,
                                                        period.periodNumber,
                                                        (val) => updateEditingSchedule(day, period.periodNumber, {
                                                          ...cellData,
                                                          teacher: val
                                                        })
                                                      )}
                                                      options={teachers.map(t => ({ id: t.uid, name: t.shortCode }))}
                                                      placeholder="Enter teacher shortcode"
                                                      className="w-full px-2 py-1 pr-8 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                    />
                                                    <div className="absolute right-2 top-1/2 transform -translate-y-1/2 z-10">
                                                      {(inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher) && (
                                                        <div className={`w-3 h-3 rounded-full ${
                                                          teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || '').toLowerCase())
                                                            ? 'bg-green-400'
                                                            : 'bg-red-400'
                                                        }`}></div>
                                                      )}
                                                    </div>
                                                  </div>

                                                  {/* Inline Validation Message */}
                                                  {(inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher) && (
                                                    <p className={`text-xs mt-1 flex items-center ${
                                                      teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || '').toLowerCase())
                                                        ? 'text-green-300'
                                                        : 'text-red-300'
                                                    }`}>
                                                      <div className={`w-2 h-2 rounded-full mr-1 ${
                                                        teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || '').toLowerCase())
                                                          ? 'bg-green-400'
                                                          : 'bg-red-400'
                                                      }`}></div>
                                                      {teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}`] || cellData?.teacher || '').toLowerCase())
                                                        ? 'Valid teacher'
                                                        : 'Invalid teacher'
                                                      }
                                                    </p>
                                                  )}
                                                </div>

                                                <AutocompleteInput
                                                  value={cellData?.roomNumber || ''}
                                                  onChange={(value) => updateEditingSchedule(day, period.periodNumber, {
                                                    ...cellData,
                                                    roomNumber: value
                                                  })}
                                                  options={rooms}
                                                  placeholder="Room"
                                                  className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                />
                                                <input
                                                  type="text"
                                                  placeholder="Lab Number"
                                                  value={cellData?.labNumber || ''}
                                                  onChange={(e) => updateEditingSchedule(day, period.periodNumber, {
                                                    ...cellData,
                                                    labNumber: e.target.value
                                                  })}
                                                  className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                />
                                                  </>
                                                )}

                                                {/* Enhanced Group Selection - Only show for lab periods */}
                                                {cellData?.isLab && (
                                                  <div className="space-y-3">
                                                  <div>
                                                    <label className="block text-xs text-white/70 mb-1">
                                                      <div className="flex items-center space-x-1">
                                                        <Users className="w-3 h-3" />
                                                        <span>Group Numbers (for Labs)</span>
                                                      </div>
                                                    </label>
                                                    <select
                                                      multiple
                                                      value={cellData?.groupNumber ? cellData.groupNumber.split(',') : []}
                                                      onChange={(e) => {
                                                        const selectedGroups = Array.from(e.target.selectedOptions, option => option.value);
                                                        updateEditingSchedule(day, period.periodNumber, {
                                                          ...cellData,
                                                          groupNumber: selectedGroups.join(',')
                                                        });
                                                      }}
                                                      className="w-full px-2 py-1 bg-slate-800 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500 h-20"
                                                      size={Math.min(availableGroups.length, 4)}
                                                    >
                                                      {availableGroups.map(group => (
                                                      <option key={group} value={String(group || '').replace('C', '')} className="bg-slate-800 text-white">
                                                          {group}
                                                        </option>
                                                      ))}
                                                    </select>
                                                    <div className="flex items-center justify-between mt-1">
                                                      <p className="text-xs text-white/60">Select multiple groups for lab sessions</p>
                                                      <div className="flex space-x-2">
                                                        <button
                                                          type="button"
                                                          onClick={(e) => {
                                                            e.preventDefault();
                                                            e.stopPropagation();
                                                            // Select all groups
                                                            const allGroups = availableGroups.map(g => String(g || '').replace('C', ''));
                                                            updateEditingSchedule(day, period.periodNumber, {
                                                              ...cellData,
                                                              groupNumber: allGroups.join(',')
                                                            });
                                                          }}
                                                          className="text-xs text-blue-300 hover:text-blue-100 underline cursor-pointer px-2 py-1 rounded hover:bg-blue-500/20 transition-colors"
                                                          title="Select all available groups"
                                                        >
                                                          Select All
                                                        </button>
                                                        <button
                                                          type="button"
                                                          onClick={(e) => {
                                                            e.preventDefault();
                                                            e.stopPropagation();
                                                            // For inline editing, we'll show the lab subjects section
                                                            // This is handled automatically when groups are selected
                                                          }}
                                                          className="text-xs text-green-300 hover:text-green-100 underline cursor-pointer px-2 py-1 rounded hover:bg-green-500/20 transition-colors"
                                                          title="Group-specific forms will appear automatically when groups are selected"
                                                        >
                                                          Group Forms Active
                                                        </button>
                                                      </div>
                                                    </div>
                                                  </div>
                                                  
                                                  {/* Enhanced Lab/Elective Subjects Assignment - Inline Editing */}
                                                  {cellData?.groupNumber && cellData.groupNumber.split(',').filter(g => g.trim()).length > 0 && (
                                                    <div className="mt-2 p-2 rounded border bg-blue-500/10 border-blue-400/30">
                                                      <div className="flex items-center space-x-1 mb-2">
                                                        <BookOpen className="w-3 h-3 text-blue-300" />
                                                        <label className="text-xs font-medium text-blue-200">
                                                          Lab Subjects by Group
                                                        </label>
                                                        <span className="text-xs text-blue-300 bg-blue-500/20 px-1 py-0.5 rounded">
                                                          {cellData.groupNumber.split(',').filter(g => g.trim()).length} groups
                                                        </span>
                                                      </div>
                                                      
                                                      <div className="space-y-2 max-h-32 overflow-y-auto">
                                                        {cellData.groupNumber.split(',').filter(g => g.trim()).map(groupNum => {
                                                          const groupName = `C${groupNum.trim()}`;
                                                          const currentSubject = cellData.groupSubjects?.[groupName] || '';
                                                          return (
                                                            <div key={groupName} className="bg-white/5 rounded p-2 border border-blue-400/20">
                                                              <div className="flex items-center space-x-1 mb-1">
                                                                <div className="w-4 h-4 bg-blue-400 text-white rounded-full flex items-center justify-center text-[10px] font-bold">
                                                                  {groupNum.trim()}
                                                                </div>
                                                                <label className="text-xs font-semibold text-white/80">{groupName}</label>
                                                              </div>
                                                              <AutocompleteInput
                                                                value={currentSubject}
                                                                onChange={(value) => {
                                                                  const newGroupSubjects = {
                                                                    ...cellData.groupSubjects,
                                                                    [groupName]: value
                                                                  };
                                                                  updateEditingSchedule(day, period.periodNumber, {
                                                                    ...cellData,
                                                                    groupSubjects: newGroupSubjects
                                                                  });
                                                                }}
                                                                options={subjects}
                                                                placeholder="Select Subject"
                                                                className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                              />
                                                              {/* Group Teacher Input with Autocomplete */}
                                                              <div className="relative">
                                                                <AutocompleteInput
                                                                  value={inlineTeacherInputs[`${day}-${period.periodNumber}-${groupName}-teacher`] || cellData.groupTeachers?.[groupName] || ''}
                                                                  onChange={(value) => handleInlineTeacherInputChange(
                                                                    value,
                                                                    day,
                                                                    period.periodNumber,
                                                                    (val) => {
                                                                      const newGroupTeachers = {
                                                                        ...cellData.groupTeachers,
                                                                        [groupName]: val
                                                                      };
                                                                      updateEditingSchedule(day, period.periodNumber, {
                                                                        ...cellData,
                                                                        groupTeachers: newGroupTeachers
                                                                      });
                                                                    },
                                                                    `${groupName}-teacher`
                                                                  )}
                                                                  options={teachers.map(t => ({ id: t.uid, name: t.shortCode }))}
                                                                  placeholder={`Teacher for ${groupName}`}
                                                                  className="w-full px-2 py-1 pr-8 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                                />
                                                                <div className="absolute right-2 top-1/2 transform -translate-y-1/2 z-10">
                                                                  {(inlineTeacherInputs[`${day}-${period.periodNumber}-${groupName}-teacher`] || cellData.groupTeachers?.[groupName]) && (
                                                                    <div className={`w-3 h-3 rounded-full ${
                                                                      teachers.some(t => t.shortCode.toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}-${groupName}-teacher`] || cellData.groupTeachers?.[groupName] || '').toLowerCase())
                                                                        ? 'bg-green-400'
                                                                        : 'bg-red-400'
                                                                    }`}></div>
                                                                  )}
                                                                </div>
                                                              </div>
                                                              <AutocompleteInput
                                                                value={cellData.groupRooms?.[groupName] || ''}
                                                                onChange={(value) => {
                                                                  const newGroupRooms = {
                                                                    ...cellData.groupRooms,
                                                                    [groupName]: value
                                                                  };
                                                                  updateEditingSchedule(day, period.periodNumber, {
                                                                    ...cellData,
                                                                    groupRooms: newGroupRooms
                                                                  });
                                                                }}
                                                                options={rooms}
                                                                placeholder="Select Room"
                                                                className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                              />
                                                            </div>
                                                          );
                                                        })}
                                                      </div>
                                                      
                                                      <div className="mt-1 p-1 bg-blue-500/20 rounded text-xs text-blue-200">
                                                        <strong>Tip:</strong> Leave blank to use main subject, or enter specific subjects for each group
                                                      </div>
                                                    </div>
                                                  )}
                                                </div>
                                                )}

                                                {/* Elective Subjects - Multiple subjects without group selection */}
                                                {cellData?.isElective && (
                                                  <div className="space-y-3">
                                                    <div className="flex items-center justify-between">
                                                      <label className="block text-xs text-white/70">
                                                        <div className="flex items-center space-x-1">
                                                          <BookOpen className="w-3 h-3" />
                                                          <span>Elective Subjects</span>
                                                        </div>
                                                      </label>
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          const newElectiveSubjects = [...(cellData?.electiveSubjects || []), { subject: '', teacher: '', room: '' }];
                                                          updateEditingSchedule(day, period.periodNumber, {
                                                            ...cellData,
                                                            electiveSubjects: newElectiveSubjects
                                                          });
                                                        }}
                                                        className="text-xs text-green-300 hover:text-green-100 underline cursor-pointer px-2 py-1 rounded hover:bg-green-500/20 transition-colors flex items-center gap-1"
                                                      >
                                                        <Plus className="w-3 h-3" />
                                                        Add Elective Subject
                                                      </button>
                                                    </div>

                                                    {cellData?.electiveSubjects && cellData?.electiveSubjects.length > 0 ? (
                                                      <div className="space-y-2 max-h-48 overflow-y-auto">
                                                        {cellData?.electiveSubjects.map((elective, index) => (
                                                          <div key={index} className="bg-green-500/10 rounded p-2 border border-green-400/30">
                                                            <div className="flex items-center justify-between mb-2">
                                                              <div className="flex items-center space-x-1">
                                                                <div className="w-4 h-4 bg-green-400 text-white rounded-full flex items-center justify-center text-[10px] font-bold">
                                                                      {index + 1}
                                                                </div>
                                                                <label className="text-xs font-semibold text-green-200">Elective {index + 1}</label>
                                                              </div>
                                                              <button
                                                                type="button"
                                                                onClick={() => {
                                                                  const newElectiveSubjects = cellData?.electiveSubjects.filter((_, i) => i !== index);
                                                                  updateEditingSchedule(day, period.periodNumber, {
                                                                    ...cellData,
                                                                    electiveSubjects: newElectiveSubjects
                                                                  });
                                                                }}
                                                                className="text-red-400 hover:text-red-300 transition-colors"
                                                                title="Remove this elective"
                                                              >
                                                                <Trash2 className="w-3 h-3" />
                                                              </button>
                                                            </div>
                                                            <div className="space-y-2">
                                                              <AutocompleteInput
                                                                value={elective.subject || ''}
                                                                onChange={(value) => {
                                                                  const newElectiveSubjects = [...cellData?.electiveSubjects];
                                                                  newElectiveSubjects[index] = { ...newElectiveSubjects[index], subject: value };
                                                                  updateEditingSchedule(day, period.periodNumber, {
                                                                    ...cellData,
                                                                    electiveSubjects: newElectiveSubjects
                                                                  });
                                                                }}
                                                                options={subjects}
                                                                placeholder="Select Subject"
                                                                className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-green-500"
                                                              />
                                                              <div className="relative">
                                                                <AutocompleteInput
                                                                  value={inlineTeacherInputs[`${day}-${period.periodNumber}-elective-${index}-teacher`] || elective.teacher || ''}
                                                                  onChange={(value) => handleInlineTeacherInputChange(
                                                                    value,
                                                                    day,
                                                                    period.periodNumber,
                                                                    (val) => {
                                                                      const newElectiveSubjects = [...cellData?.electiveSubjects];
                                                                      newElectiveSubjects[index] = { ...newElectiveSubjects[index], teacher: val };
                                                                      updateEditingSchedule(day, period.periodNumber, {
                                                                        ...cellData,
                                                                        electiveSubjects: newElectiveSubjects
                                                                      });
                                                                    },
                                                                    `elective-${index}-teacher`
                                                                  )}
                                                                  options={teachers.map(t => ({ id: t.uid, name: t.shortCode }))}
                                                                  placeholder="Teacher Shortcode"
                                                                  className="w-full px-2 py-1 pr-8 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-green-500"
                                                                />
                                                                <div className="absolute right-2 top-1/2 transform -translate-y-1/2 z-10 flex items-center gap-1">
                                                                  {elective.subject && !elective.teacher && (
                                                                    <button
                                                                      onClick={() => {
                                                                        const bestTeacher = findBestTeacher(elective.subject, day, period.periodNumber, 1, []);
                                                                        if (bestTeacher) {
                                                                          const newElectiveSubjects = [...cellData?.electiveSubjects];
                                                                          newElectiveSubjects[index] = { ...newElectiveSubjects[index], teacher: bestTeacher };
                                                                          updateEditingSchedule(day, period.periodNumber, {
                                                                            ...cellData,
                                                                            electiveSubjects: newElectiveSubjects
                                                                          });
                                                                        }
                                                                      }}
                                                                      title="Auto-assign teacher based on expertise"
                                                                      className="p-1 hover:bg-green-500/20 rounded-full text-green-400 transition-all hover:scale-110"
                                                                    >
                                                                      <Bolt className="w-3 h-3" />
                                                                    </button>
                                                                  )}
                                                                  {(inlineTeacherInputs[`${day}-${period.periodNumber}-elective-${index}-teacher`] || elective.teacher) && (
                                                                    <div className={`w-3 h-3 rounded-full ${
                                                                      teachers.some(t => (t.shortCode || "").toLowerCase() === (inlineTeacherInputs[`${day}-${period.periodNumber}-elective-${index}-teacher`] || elective.teacher || '').toLowerCase())
                                                                        ? 'bg-green-400'
                                                                        : 'bg-red-400'
                                                                    }`}></div>
                                                                  )}
                                                                </div>
                                                              </div>
                                                              <AutocompleteInput
                                                                value={elective.room || ''}
                                                                onChange={(value) => {
                                                                  const newElectiveSubjects = [...cellData?.electiveSubjects];
                                                                  newElectiveSubjects[index] = { ...newElectiveSubjects[index], room: value };
                                                                  updateEditingSchedule(day, period.periodNumber, {
                                                                    ...cellData,
                                                                    electiveSubjects: newElectiveSubjects
                                                                  });
                                                                }}
                                                                options={rooms}
                                                                placeholder="Room"
                                                                className="w-full px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs placeholder-white/50 focus:outline-none focus:ring-1 focus:ring-green-500"
                                                              />
                                                            </div>
                                                          </div>
                                                        ))}
                                                      </div>
                                                    ) : (
                                                      <div className="p-3 border-2 border-dashed border-green-400/30 rounded-lg text-center">
                                                        <p className="text-xs text-green-300">No elective subjects added yet. Click "Add Elective Subject" to add one or more electives.</p>
                                                      </div>
                                                    )}

                                                    <div className="mt-1 p-1 rounded text-xs bg-green-500/20 text-green-200">
                                                      <strong>Tip:</strong> Add multiple elective subjects. Students will see only their assigned elective in their dashboard.
                                                    </div>
                                                  </div>
                                                )}
                                                <div className="flex items-center space-x-2">
                                                  <label className="text-xs text-white/70">Span:</label>
                                                  <select
                                                    value={cellData?.span || 1}
                                                    onChange={(e) => updateEditingSchedule(day, period.periodNumber, {
                                                      ...cellData,
                                                      span: parseInt(e.target.value) || 1
                                                    })}
                                                    className="px-2 py-1 bg-white/20 border border-white/30 rounded text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                  >
                                                    {Array.from({length: (currentData.config.clusteredPeriods || 1)}, (_, i) => i + 1).map(num => (
                                                      <option key={num} value={num} className="bg-slate-800 text-white">{num} period{num > 1 ? 's' : ''}</option>
                                                    ))}
                                                  </select>
                                                </div>
                                                {/* Clear Cell Button */}
                                                <button
                                                  onClick={() => clearEditingCellData(day, period.periodNumber)}
                                                  className="mt-2 w-full px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-xs transition-colors flex items-center justify-center"
                                                  title="Clear this cell"
                                                >
                                                  <Trash2 className="w-3 h-3 mr-1" />
                                                  <span>Clear Cell</span>
                                                </button>
                                              </div>
                                            ) : (
                                              <div className="bg-blue-500/10 border border-blue-500/20 rounded p-2 text-center">
                                                <div className="text-xs text-blue-300">Part of span</div>
                                              </div>
                                            )}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      ) : (
                        // Normal View Mode
                        <div className="p-6">
                          <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
                            <div>
                              <div className="flex items-center gap-3 mb-2">
                                <h3 className="text-2xl font-bold text-white">
                                  {routine.config.course && `${routine.config.course} - `}{routine.config.year} Year{routine.config.stream && ` (${routine.config.stream})`}, {routine.config.semester} Semester, Section {routine.config.section}
                                </h3>
                                {routine.status === 'draft' && (
                                  <span className="px-3 py-1 bg-amber-500/20 text-amber-400 text-xs font-bold rounded-full border border-amber-500/30 flex items-center gap-1">
                                    <Save className="w-3 h-3" />
                                    DRAFT
                                  </span>
                                )}
                              </div>
                              <p className="text-white/70 mt-1">
                                {routine.config.numberOfPeriods} periods • {routine.config.periodDuration}min each • {routine.config.schoolStartTime} - {routine.config.schoolEndTime}
                              </p>
                              {routine.status === 'draft' && (
                                <p className="text-amber-400/80 text-sm mt-2 flex items-center gap-1">
                                  <AlertCircle className="w-4 h-4" />
                                  This is a draft. Finalize it to send notifications to teachers.
                                </p>
                              )}
                            </div>
                            
                            <div className="flex items-center space-x-4 bg-white/5 p-2 rounded-2xl border border-white/10">
                              <div className="flex items-center space-x-2 px-3 border-r border-white/10">
                                <Calendar className="w-5 h-5 text-blue-400" />
                                <input 
                                  type="date" 
                                  value={selectedDate.toISOString().split('T')[0]}
                                  onChange={(e) => setSelectedDate(new Date(e.target.value))}
                                  className="bg-transparent text-white text-sm focus:outline-none cursor-pointer"
                                />
                              </div>
                              <div className="flex items-center space-x-2">
                                {routine.status === 'draft' && (
                                  <button
                                    onClick={() => finalizeDraft(routine.id)}
                                    disabled={loading}
                                    className="p-2 text-green-400 hover:text-green-300 hover:bg-green-500/20 rounded-lg transition-colors"
                                    title="Finalize Draft"
                                  >
                                    <CheckCircle className="w-5 h-5" />
                                  </button>
                                )}
                                <button
                                  onClick={() => editRoutine(routine)}
                                  className="p-2 text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 rounded-lg transition-colors"
                                  title="Edit Routine"
                                >
                                  <Edit className="w-5 h-5" />
                                </button>
                                <button
                                  onClick={() => deleteRoutine(routine.id)}
                                  className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded-lg transition-colors"
                                  title="Delete Routine"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Weekly Timetable Display */}
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse">
                              <thead>
                                <tr>
                                  <th className="p-3 text-left text-white font-bold border-b border-white/20">Period</th>
                                  <th className="p-3 text-left text-white font-bold border-b border-white/20">Time</th>
                                  {routine.config.workingDays.map(day => (
                                    <th key={day} className="p-3 text-center text-white font-bold border-b border-white/20 capitalize min-w-[150px]">
                                      {day}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {[...routinePrependedSlots, ...(routine.periods || []), ...routineAppendedSlots].map((period, periodIndex) => (
                                  <tr key={periodIndex} className="border-b border-white/10">
                                    <td className="p-3 text-white font-medium">
                                      {period.isPrepended || period.isAppended ? (
                                        <span className="text-blue-400 font-bold flex items-center text-xs">
                                          <Plus className="w-3 h-3 mr-1" /> Extra Session
                                        </span>
                                      ) : (
                                        `Period ${period.periodNumber}`
                                      )}
                                    </td>
                                    <td className="p-3 text-white/70 text-sm">
                                      {period.startTime} - {period.endTime}
                                    </td>
                                    {routine.config.workingDays.map(day => {
                                      const cellData = (period.isPrepended || period.isAppended) ? null : routine.schedule[day]?.[period.periodNumber];
                                      
                                      // Check for special events on this day that overlap with this period
                                      const dayEvents = weekEvents[day] || [];
                                      const periodStartMin = timeToMinutes(period.startTime);
                                      const periodEndMin = timeToMinutes(period.endTime);
                                      
                                      const overlappingEvent = dayEvents.find(event => {
                                        const eventStartMin = timeToMinutes(event.startTime);
                                        const eventEndMin = timeToMinutes(event.endTime);
                                        return periodStartMin < eventEndMin && periodEndMin > eventStartMin;
                                      });

                                      const isSpanned = cellData && !cellData.spanStart && cellData.span > 1;

                                      // If this cell is part of a span but not the starting cell, find the starting cell data
                                      let displayData = cellData;
                                      if (isSpanned && !period.isPrepended && !period.isAppended) {
                                        // Find the starting cell of this span
                                        for (let i = period.periodNumber - 1; i >= 1; i--) {
                                          const prevCell = routine.schedule[day]?.[i];
                                          if (prevCell?.spanStart && prevCell?.span === cellData.span) {
                                            displayData = prevCell;
                                            break;
                                          }
                                        }
                                      }

                                      // If there's an overlapping special event, it takes precedence
                                      if (overlappingEvent) {
                                        displayData = {
                                          subject: overlappingEvent.title,
                                          teacher: overlappingEvent.teacherShortCode || 'Special Event',
                                          roomNumber: overlappingEvent.venue,
                                          isSpecialEvent: true,
                                          description: overlappingEvent.description
                                        };
                                      }

                                      return (
                                        <td key={day} className="p-2">
                                          <div className={`min-h-[60px] rounded-lg p-2 text-center transition-all ${
                                            displayData?.isSpecialEvent
                                              ? 'bg-blue-500/30 border-2 border-blue-400/50 shadow-lg shadow-blue-500/10'
                                              : displayData?.isLab
                                                ? 'bg-purple-500/25 border-2 border-purple-400/40 shadow-lg shadow-purple-500/10'
                                                : displayData?.isElective
                                                  ? 'bg-indigo-500/25 border-2 border-indigo-400/40 shadow-lg shadow-indigo-500/10'
                                                  : displayData?.subject
                                                    ? 'bg-green-500/20 border border-green-500/30'
                                                    : 'bg-white/5 border border-white/10'
                                          }`}>
                                            {displayData?.subject || displayData?.isLab || displayData?.groupNumber || displayData?.isElective ? (
                                              <div>
                                                {displayData.isSpecialEvent ? (
                                                  <div className="flex items-center justify-center space-x-1 mb-1">
                                                    <Sparkles className="w-3 h-3 text-yellow-400" />
                                                    <div className="font-bold text-blue-300 text-[10px] uppercase tracking-wider">Special Event</div>
                                                  </div>
                                                ) : displayData.isLab ? (
                                                  <div className="font-bold text-purple-300 text-xs flex items-center justify-center gap-1">
                                                    <Beaker className="w-3 h-3" />
                                                    Lab Session
                                                  </div>
                                                ) : displayData.isElective ? (
                                                  <div className="font-bold text-indigo-300 text-xs flex items-center justify-center gap-1">
                                                    <Sparkles className="w-3 h-3" />
                                                    Elective Session
                                                  </div>
                                                ) : (
                                                  <div className={`font-bold text-xs ${displayData.isSpecialEvent ? 'text-blue-200' : 'text-white'}`}>
                                                    {displayData.subject}
                                                  </div>
                                                )}
                                                
                                                {displayData.isSpecialEvent && !displayData.isLab && (
                                                   <div className="font-bold text-blue-100 text-xs mt-1">{displayData.subject}</div>
                                                )}

                                                {!displayData.isLab && !displayData.isElective && (
                                                  <>
                                                    <div className={`text-xs mt-1 font-medium ${displayData.isSpecialEvent ? 'text-blue-200' : 'text-white'}`}>
                                                      {getTeacherName(displayData.teacher)}
                                                    </div>
                                                    {displayData.teacher && (
                                                      <div className="text-[10px] text-white/40 mb-1">({displayData.teacher})</div>
                                                    )}
                                                    <div className={`text-xs ${displayData.isSpecialEvent ? 'text-blue-200/60' : 'text-white/60'}`}>
                                                      Room {displayData.roomNumber}
                                                    </div>
                                                  </>
                                                )}

                                                {displayData.isElective && displayData.electiveSubjects && displayData.electiveSubjects.length > 0 && (
                                                  <div className="mt-2 space-y-1">
                                                    {displayData.electiveSubjects.map((elective, idx) => (
                                                      <div key={idx} className="bg-green-500/10 rounded p-1 border border-green-400/20">
                                                        <div className="text-[10px] text-green-200 font-bold uppercase">Option {idx + 1}</div>
                                                        <div className="text-xs text-green-100 font-medium">{elective.subject || 'No Subject'}</div>
                                                        <div className="text-[10px] text-green-200/70 italic">
                                                          {getTeacherName(elective.teacher)} {elective.teacher && `(${elective.teacher})`}
                                                        </div>
                                                        <div className="text-[10px] text-green-200/70">Room {elective.room || 'N/A'}</div>
                                                      </div>
                                                    ))}
                                                  </div>
                                                )}

                                                {displayData.groupNumber && (
                                                  <div className="text-xs text-blue-300 mt-1">
                                                    <div className="flex items-center justify-center space-x-1 mb-1">
                                                      <Users className="w-3 h-3" />
                                                      <span>{displayData.groupNumber.split(',').map(g => `C${g.trim()}`).join(', ')}</span>
                                                    </div>
                                                    {displayData.isLab && (
                                                      <div className="mt-1 space-y-1">
                                                        {displayData.groupNumber.split(',').filter(g => g.trim()).map(groupNum => {
                                                          const groupName = `C${groupNum.trim()}`;
                                                          const subject = displayData.groupSubjects?.[groupName] || displayData.subject || '';
                                                          const teacher = displayData.groupTeachers?.[groupName] || displayData.teacher || '';
                                                          const room = displayData.groupRooms?.[groupName] || displayData.roomNumber || '';
                                                          return (
                                                            <div key={groupName} className="bg-blue-500/10 rounded p-1 border border-blue-400/20">
                                                              <div className="text-xs text-blue-200 font-medium">{groupName}:</div>
                                                              <div className="text-xs text-blue-100">📚 {subject || 'No subject'}</div>
                                                              <div className="text-xs text-blue-100">
                                                                👨‍🏫 {getTeacherName(teacher)} {teacher && <span className="text-[10px] opacity-60">({teacher})</span>}
                                                              </div>
                                                              <div className="text-xs text-blue-100">🏫 Room {room || 'N/A'}</div>
                                                            </div>
                                                          );
                                                        })}
                                                      </div>
                                                    )}
                                                    {!displayData.isLab && displayData.groupSubjects && Object.keys(displayData.groupSubjects).filter(key => displayData.groupSubjects[key] && displayData.groupSubjects[key].trim() !== '').length > 0 ? (
                                                      <div className="mt-1 p-1 bg-green-500/10 rounded border border-green-400/20">
                                                        <div className="text-xs text-green-300 font-medium mb-0.5">📚 Different subjects:</div>
                                                        {Object.entries(displayData.groupSubjects)
                                                          .filter(([group, subject]) => subject && subject.trim() !== '')
                                                          .slice(0, 3) // Show max 3 to avoid overflow
                                                          .map(([group, subject]) => (
                                                            <div key={group} className="text-xs text-green-200">
                                                              <span className="font-medium">{group}:</span> {subject}
                                                            </div>
                                                          ))}
                                                        {Object.entries(displayData.groupSubjects).filter(([group, subject]) => subject && subject.trim() !== '').length > 3 && (
                                                          <div className="text-xs text-green-200">...and more</div>
                                                        )}
                                                      </div>
                                                    ) : !displayData.isLab && (
                                                      <div className="text-xs text-blue-200 mt-1">
                                                        💡 All groups share main subject
                                                      </div>
                                                    )}
                                                  </div>
                                                )}
                                                {displayData.span > 1 && !isSpanned && (
                                                  <div className="text-xs text-blue-300 mt-1">({displayData.span} periods)</div>
                                                )}
                                                {isSpanned && (
                                                  <div className="text-xs text-blue-300 mt-1">Continued</div>
                                                )}
                                              </div>
                                            ) : (
                                              <div className="text-white/40 text-xs">
                                                Empty
                                              </div>
                                            )}
                                          </div>
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {view === 'examRoutine' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-bold text-white flex items-center">
                  <Shield className="w-8 h-8 mr-3 text-blue-400" />
                  Exam Routine Management
                </h2>
                <p className="text-white/60">Create and manage exam schedules that override regular classes</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Creation Form */}
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-white/10 backdrop-blur-md rounded-3xl p-6 border border-white/20 shadow-xl">
                  <h3 className="text-xl font-bold text-white mb-6 flex items-center">
                    <Plus className="w-5 h-5 mr-2 text-blue-400" />
                    Create Exam Routine
                  </h3>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-white/70 mb-2">Exam Date</label>
                      <input
                        type="date"
                        value={examRoutineData.date}
                        onChange={(e) => setExamRoutineData(prev => ({ ...prev, date: e.target.value }))}
                        className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-white/70 mb-2">Year</label>
                        <select
                          value={examRoutineData.config.year}
                          onChange={(e) => setExamRoutineData(prev => ({ ...prev, config: { ...prev.config, year: e.target.value } }))}
                          className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                        >
                          {['1', '2', '3', '4'].map(y => <option key={y} value={y} className="bg-slate-800">{y}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-white/70 mb-2">Semester</label>
                        <select
                          value={examRoutineData.config.semester}
                          onChange={(e) => setExamRoutineData(prev => ({ ...prev, config: { ...prev.config, semester: e.target.value } }))}
                          className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                        >
                          {['1', '2', '3', '4', '5', '6', '7', '8'].map(s => <option key={s} value={s} className="bg-slate-800">{s}</option>)}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-white/70 mb-2">Section</label>
                        <select
                          value={examRoutineData.config.section}
                          onChange={(e) => setExamRoutineData(prev => ({ ...prev, config: { ...prev.config, section: e.target.value } }))}
                          className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                        >
                          {['A', 'B', 'C', 'D'].map(s => <option key={s} value={s} className="bg-slate-800">{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-white/70 mb-2">Course</label>
                        <select
                          value={examRoutineData.config.course}
                          onChange={(e) => setExamRoutineData(prev => ({ ...prev, config: { ...prev.config, course: e.target.value } }))}
                          className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                        >
                          {['B.Tech', 'M.Tech', 'BCA', 'MCA'].map(c => <option key={c} value={c} className="bg-slate-800">{c}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-white/80 uppercase tracking-wider">Exam Slots</h4>
                      <button
                        onClick={() => setExamRoutineData(prev => ({
                          ...prev,
                          exams: [...prev.exams, { subject: '', teacher: '', room: '', startTime: '10:00', endTime: '13:00' }]
                        }))}
                        className="p-2 bg-blue-500/20 text-blue-400 rounded-lg hover:bg-blue-500/30 transition-all"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                      {examRoutineData.exams.map((exam, index) => (
                        <div key={index} className="p-4 bg-white/5 border border-white/10 rounded-2xl space-y-3 relative group">
                          {examRoutineData.exams.length > 1 && (
                            <button
                              onClick={() => setExamRoutineData(prev => ({
                                ...prev,
                                exams: prev.exams.filter((_, i) => i !== index)
                              }))}
                              className="absolute top-2 right-2 p-1 text-white/30 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          
                          <AutocompleteInput
                            value={exam.subject}
                            onChange={(val) => {
                              const newExams = [...examRoutineData.exams];
                              newExams[index].subject = val;
                              setExamRoutineData(prev => ({ ...prev, exams: newExams }));
                            }}
                            options={subjects}
                            placeholder="Subject Name"
                            className="w-full px-3 py-2 bg-slate-800/50 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />

                          <div className="grid grid-cols-2 gap-2">
                            <AutocompleteInput
                              value={exam.teacher}
                              onChange={(val) => {
                                const newExams = [...examRoutineData.exams];
                                newExams[index].teacher = val;
                                setExamRoutineData(prev => ({ ...prev, exams: newExams }));
                              }}
                              options={teachers.map(t => ({ name: t.shortCode, id: t.uid }))}
                              placeholder="Teacher (Shortcode)"
                              className="w-full px-3 py-2 bg-slate-800/50 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                            <AutocompleteInput
                              value={exam.room}
                              onChange={(val) => {
                                const newExams = [...examRoutineData.exams];
                                newExams[index].room = val;
                                setExamRoutineData(prev => ({ ...prev, exams: newExams }));
                              }}
                              options={rooms}
                              placeholder="Room"
                              className="w-full px-3 py-2 bg-slate-800/50 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="flex items-center space-x-2 bg-slate-800/50 border border-white/10 rounded-lg px-2 py-1">
                              <Clock className="w-3 h-3 text-white/40" />
                              <input
                                type="time"
                                value={exam.startTime}
                                onChange={(e) => {
                                  const newExams = [...examRoutineData.exams];
                                  newExams[index].startTime = e.target.value;
                                  setExamRoutineData(prev => ({ ...prev, exams: newExams }));
                                }}
                                className="bg-transparent text-white text-xs focus:outline-none w-full"
                              />
                            </div>
                            <div className="flex items-center space-x-2 bg-slate-800/50 border border-white/10 rounded-lg px-2 py-1">
                              <Clock className="w-3 h-3 text-white/40" />
                              <input
                                type="time"
                                value={exam.endTime}
                                onChange={(e) => {
                                  const newExams = [...examRoutineData.exams];
                                  newExams[index].endTime = e.target.value;
                                  setExamRoutineData(prev => ({ ...prev, exams: newExams }));
                                }}
                                className="bg-transparent text-white text-xs focus:outline-none w-full"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={saveExamRoutine}
                    disabled={loading}
                    className="w-full mt-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-2xl shadow-lg shadow-blue-500/20 transition-all flex items-center justify-center space-x-2 active:scale-[0.98] disabled:opacity-50"
                  >
                    {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                    <span>Save Exam Routine</span>
                  </button>
                </div>
              </div>

              {/* Exam Routines List */}
              <div className="lg:col-span-2 space-y-6">
                <div className="bg-white/10 backdrop-blur-md rounded-3xl p-8 border border-white/20 shadow-xl min-h-[600px]">
                  <h3 className="text-2xl font-bold text-white mb-8 flex items-center">
                    <Calendar className="w-6 h-6 mr-3 text-purple-400" />
                    Scheduled Exam Routines
                  </h3>

                  {examRoutines.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center opacity-50">
                      <div className="w-24 h-24 bg-white/5 rounded-full flex items-center justify-center mb-6">
                        <Shield className="w-12 h-12 text-white/20" />
                      </div>
                      <h4 className="text-xl font-medium text-white">No Exam Routines Found</h4>
                      <p className="text-white/60 max-w-xs mt-2">Create your first exam routine to see it listed here.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {examRoutines.sort((a, b) => new Date(a.date) - new Date(b.date)).map((routine) => (
                        <div key={routine.id} className="group bg-white/5 hover:bg-white/10 border border-white/10 hover:border-blue-500/50 rounded-3xl p-6 transition-all duration-300 relative">
                          <button
                            onClick={() => deleteExamRoutine(routine.id)}
                            className="absolute top-4 right-4 p-2 text-white/20 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>

                          <div className="flex items-center space-x-4 mb-4">
                            <div className="w-12 h-12 bg-blue-500/20 rounded-2xl flex items-center justify-center">
                              <Calendar className="w-6 h-6 text-blue-400" />
                            </div>
                            <div>
                              <div className="text-lg font-bold text-white">
                                {new Date(routine.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                              </div>
                              <div className="text-sm text-white/50">
                                Year {routine.config.year} • Sem {routine.config.semester} • Sec {routine.config.section}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-3">
                            {routine.exams.map((exam, idx) => (
                              <div key={idx} className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5">
                                <div className="flex-1">
                                  <div className="text-sm font-bold text-white truncate">{exam.subject}</div>
                                  <div className="text-xs text-white/40">{exam.teacher} • Room {exam.room}</div>
                                </div>
                                <div className="text-right">
                                  <div className="text-xs font-medium text-blue-400">{exam.startTime}</div>
                                  <div className="text-xs text-white/20">{exam.endTime}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {view === 'specialEvents' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-bold text-white flex items-center">
                  <Sparkles className="w-8 h-8 mr-3 text-yellow-400" />
                  Special Events Management
                </h2>
                <p className="text-white/60">Schedule one-time events, workshops, or guest lectures</p>
              </div>
              <button
                onClick={() => setShowEventModal(true)}
                className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl shadow-lg shadow-blue-500/20 transition-all active:scale-95"
              >
                <Plus className="w-5 h-5" />
                <span className="font-bold">Create Special Event</span>
              </button>
            </div>

            {/* Events List */}
            <div className="space-y-12">
              {/* Active & Upcoming Events */}
              <div className="space-y-6">
                <h3 className="text-xl font-bold text-white flex items-center">
                  <div className="w-2 h-2 bg-green-500 rounded-full mr-3 animate-pulse"></div>
                  Upcoming & Ongoing Events
                  <span className="ml-3 px-2 py-0.5 bg-green-500/20 text-green-400 text-xs rounded-full">
                    {categorizedEvents.active.length}
                  </span>
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {categorizedEvents.active.length === 0 ? (
                    <div className="col-span-full py-20 text-center bg-white/5 border border-white/10 rounded-3xl backdrop-blur-sm">
                      <div className="w-20 h-20 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Calendar className="w-10 h-10 text-white/30" />
                      </div>
                      <h3 className="text-xl font-bold text-white mb-2">No Upcoming Events</h3>
                      <p className="text-white/50 max-w-sm mx-auto">
                        There are no upcoming or ongoing special events at the moment.
                      </p>
                    </div>
                  ) : (
                    categorizedEvents.active.map((event) => renderEventCard(event, true))
                  )}
                </div>
              </div>

              {/* Finished & Expired Events */}
              {categorizedEvents.finished.length > 0 && (
                <div className="space-y-6 pt-12 border-t border-white/10">
                  <h3 className="text-xl font-bold text-white/60 flex items-center">
                    <Clock className="w-5 h-5 mr-3 text-white/30" />
                    Completed & Expired Events
                    <span className="ml-3 px-2 py-0.5 bg-white/10 text-white/40 text-xs rounded-full">
                      {categorizedEvents.finished.length}
                    </span>
                  </h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {categorizedEvents.finished.map((event) => renderEventCard(event, false))}
                  </div>
                </div>
              )}
            </div>

            {/* Event Creation Modal */}
            {showEventModal && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                <div 
                  className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm"
                  onClick={() => setShowEventModal(false)}
                ></div>
                
                <div className="relative w-full max-w-2xl bg-slate-800 border border-white/20 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="px-8 py-6 border-b border-white/10 flex items-center justify-between bg-white/5">
                    <h3 className="text-2xl font-bold text-white">{editingEvent ? 'Edit Special Event' : 'Create Special Event'}</h3>
                    <button
                      onClick={() => {
                        setShowEventModal(false);
                        setEditingEvent(null);
                        setNewEvent({
                          title: '',
                          description: '',
                          venue: '',
                          meetingLink: '',
                          date: new Date().toISOString().split('T')[0],
                          startTime: '09:00',
                          endTime: '11:00',
                          allDay: false,
                          invitedGroups: [],
                          invitedStudents: [],
                          collaborators: [],
                          teacherShortCode: '',
                          cancelRegularClasses: false
                        });
                      }}
                      className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/60 hover:text-white"
                    >
                      <X className="w-6 h-6" />
                    </button>
                  </div>
                  
                  <div className="p-8 max-h-[70vh] overflow-y-auto custom-scrollbar">
                    <div className="space-y-6">
                      {/* Basic Info */}
                      <div className="grid grid-cols-1 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-white/60 mb-2">Event Title *</label>
                          <input
                            type="text"
                            value={newEvent.title}
                            onChange={(e) => setNewEvent({...newEvent, title: e.target.value})}
                            placeholder="e.g. Guest Lecture on Quantum Computing"
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                          />
                        </div>
                        
                        <div>
                          <label className="block text-sm font-medium text-white/60 mb-2">Description</label>
                          <textarea
                            value={newEvent.description}
                            onChange={(e) => setNewEvent({...newEvent, description: e.target.value})}
                            placeholder="Provide details about the event..."
                            rows={3}
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                          />
                        </div>
                      </div>

                      {/* Venue, Meeting Link and Date */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-white/60 mb-2">Venue / Platform *</label>
                          <div className="relative">
                            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                            <input
                              type="text"
                              value={newEvent.venue}
                              onChange={(e) => setNewEvent({...newEvent, venue: e.target.value})}
                              placeholder="Auditorium, Google Meet, Zoom, etc."
                              className="w-full pl-10 pr-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-white/60 mb-2">Meeting Link (for online events)</label>
                          <div className="relative">
                            <Zap className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                            <input
                              type="url"
                              value={newEvent.meetingLink}
                              onChange={(e) => setNewEvent({...newEvent, meetingLink: e.target.value})}
                              placeholder="https://meet.google.com/..."
                              className="w-full pl-10 pr-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                            />
                          </div>
                        </div>
                        
                        <div>
                          <label className="block text-sm font-medium text-white/60 mb-2">Date *</label>
                          <input
                            type="date"
                            value={newEvent.date}
                            onChange={(e) => setNewEvent({...newEvent, date: e.target.value})}
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                          />
                        </div>
                      </div>

                      {/* Time */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-white/60 mb-2">Start Time *</label>
                          <input
                            type="time"
                            value={newEvent.startTime}
                            onChange={(e) => setNewEvent({...newEvent, startTime: e.target.value})}
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                          />
                        </div>
                        
                        <div>
                          <label className="block text-sm font-medium text-white/60 mb-2">End Time *</label>
                          <input
                            type="time"
                            value={newEvent.endTime}
                            onChange={(e) => setNewEvent({...newEvent, endTime: e.target.value})}
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                          />
                        </div>
                      </div>

                      {/* Event Type / Options */}
                      <div className="p-4 bg-white/5 border border-white/10 rounded-2xl space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="text-sm font-bold text-white">Cancel Regular Classes</h4>
                            <p className="text-xs text-white/50">If enabled, students will only see this event and no other classes for the day.</p>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newEvent.cancelRegularClasses}
                              onChange={(e) => setNewEvent({...newEvent, cancelRegularClasses: e.target.checked})}
                              className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                          </label>
                        </div>
                      </div>

                      {/* Invitations */}
                      <div className="space-y-6 pt-4 border-t border-white/10">
                        <div>
                          <label className="text-sm font-medium text-white/60 mb-3 flex items-center justify-between">
                            <span>Invite Groups</span>
                            <div className="flex items-center space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (newEvent.invitedGroups.length === availableGroups.length) {
                                    setNewEvent({...newEvent, invitedGroups: []});
                                  } else {
                                    setNewEvent({...newEvent, invitedGroups: [...availableGroups]});
                                  }
                                }}
                                className="text-[10px] px-2 py-1 bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded hover:bg-blue-500/30 transition-all"
                              >
                                {newEvent.invitedGroups.length === availableGroups.length ? 'Deselect All' : 'Select All Groups'}
                              </button>
                            </div>
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {availableGroups.map(group => (
                              <button
                                key={group}
                                type="button"
                                onClick={() => {
                                  const updated = newEvent.invitedGroups.includes(group)
                                    ? newEvent.invitedGroups.filter(g => g !== group)
                                    : [...newEvent.invitedGroups, group];
                                  setNewEvent({...newEvent, invitedGroups: updated});
                                }}
                                className={`px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                                  newEvent.invitedGroups.includes(group)
                                    ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20'
                                    : 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                {group}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="text-sm font-medium text-white/60 mb-3 flex items-center justify-between">
                            <span>Invite Individual Students</span>
                            <div className="flex items-center space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const allFilteredIds = filteredStudents.map(s => s.uid);
                                  const currentInvited = new Set(newEvent.invitedStudents);
                                  allFilteredIds.forEach(id => currentInvited.add(id));
                                  setNewEvent({...newEvent, invitedStudents: Array.from(currentInvited)});
                                }}
                                className="text-[10px] px-2 py-1 bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded hover:bg-blue-500/30 transition-all"
                              >
                                Select All Filtered
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setNewEvent({...newEvent, invitedStudents: []});
                                }}
                                className="text-[10px] px-2 py-1 bg-red-500/20 text-red-400 border border-red-500/30 rounded hover:bg-red-500/30 transition-all"
                              >
                                Clear All
                              </button>
                            </div>
                          </label>

                          {/* Student Filters */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                            <div>
                              <label className="block text-[10px] text-white/40 uppercase mb-1">Department</label>
                              <select
                                value={studentFilters.department}
                                onChange={(e) => setStudentFilters({...studentFilters, department: e.target.value})}
                                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                              >
                                {filterOptions.departments.map(dept => (
                                  <option key={dept} value={dept} className="bg-slate-800">{dept}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] text-white/40 uppercase mb-1">Section</label>
                              <select
                                value={studentFilters.section}
                                onChange={(e) => setStudentFilters({...studentFilters, section: e.target.value})}
                                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                              >
                                {filterOptions.sections.map(sec => (
                                  <option key={sec} value={sec} className="bg-slate-800">{sec}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] text-white/40 uppercase mb-1">Search</label>
                              <div className="relative">
                                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-white/40" />
                                <input
                                  type="text"
                                  placeholder="Name, Email, Roll..."
                                  value={studentFilters.search}
                                  onChange={(e) => setStudentFilters({...studentFilters, search: e.target.value})}
                                  className="w-full pl-7 pr-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="max-h-48 overflow-y-auto custom-scrollbar bg-white/5 rounded-xl border border-white/10 p-2">
                            {filteredStudents.length === 0 ? (
                              <p className="text-center py-8 text-white/40 text-xs">No students match your filters</p>
                            ) : (
                              filteredStudents.map(student => (
                                <div 
                                  key={student.uid}
                                  className="flex items-center justify-between p-2 hover:bg-white/5 rounded-lg transition-colors cursor-pointer group"
                                  onClick={() => {
                                    const updated = newEvent.invitedStudents.includes(student.uid)
                                      ? newEvent.invitedStudents.filter(id => id !== student.uid)
                                      : [...newEvent.invitedStudents, student.uid];
                                    setNewEvent({...newEvent, invitedStudents: updated});
                                  }}
                                >
                                  <div className="flex items-center">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-3 ${
                                      newEvent.invitedStudents.includes(student.uid) ? 'bg-blue-500 text-white' : 'bg-white/10 text-white/60'
                                    }`}>
                                      <User className="w-4 h-4" />
                                    </div>
                                    <div>
                                      <div className="text-sm font-medium text-white">{student.name}</div>
                                      <div className="text-[10px] text-white/40 leading-tight">
                                        {student.email}<br/>
                                        <span className="text-blue-400/60">{student.department} • {student.section}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                                    newEvent.invitedStudents.includes(student.uid) ? 'bg-blue-500 border-blue-500' : 'border-white/20'
                                  }`}>
                                    {newEvent.invitedStudents.includes(student.uid) && <CheckCircle className="w-3 h-3 text-white" />}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                          <div className="mt-2 text-[10px] text-white/40 px-1">
                            {newEvent.invitedStudents.length} students selected in total
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-white/60 mb-3">Add Collaborators (Teachers)</label>
                          <div className="max-h-40 overflow-y-auto custom-scrollbar bg-white/5 rounded-xl border border-white/10 p-2">
                            {teachers.length === 0 ? (
                              <p className="text-center py-4 text-white/40 text-xs">No teachers available</p>
                            ) : (
                              teachers
                                .filter(t => t.uid !== auth.currentUser?.uid) // Don't show self
                                .map(teacher => (
                                <div 
                                  key={teacher.uid}
                                  className="flex items-center justify-between p-2 hover:bg-white/5 rounded-lg transition-colors cursor-pointer group"
                                  onClick={() => {
                                    const updated = newEvent.collaborators.includes(teacher.uid)
                                      ? newEvent.collaborators.filter(id => id !== teacher.uid)
                                      : [...newEvent.collaborators, teacher.uid];
                                    setNewEvent({...newEvent, collaborators: updated});
                                  }}
                                >
                                  <div className="flex items-center">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-3 ${
                                      newEvent.collaborators.includes(teacher.uid) ? 'bg-indigo-500 text-white' : 'bg-white/10 text-white/60'
                                    }`}>
                                      <BookOpen className="w-4 h-4" />
                                    </div>
                                    <div>
                                      <div className="text-sm font-medium text-white">{teacher.name}</div>
                                      <div className="text-xs text-white/40">{teacher.shortCode}</div>
                                    </div>
                                  </div>
                                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                                    newEvent.collaborators.includes(teacher.uid) ? 'bg-indigo-500 border-indigo-500' : 'border-white/20'
                                  }`}>
                                    {newEvent.collaborators.includes(teacher.uid) && <CheckCircle className="w-3 h-3 text-white" />}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="p-8 bg-white/5 border-t border-white/10 flex items-center justify-end space-x-4">
                    <button
                      onClick={() => setShowEventModal(false)}
                      className="px-6 py-3 text-white/60 hover:text-white transition-colors font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveSpecialEvent}
                      disabled={loading}
                      className="flex items-center space-x-2 px-8 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl shadow-lg shadow-blue-500/20 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loading ? (
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      ) : (
                        <>
                          <Save className="w-5 h-5" />
                          <span className="font-bold">{editingEvent ? 'Update Event' : 'Save and Send Invites'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {view === 'analytics' && (
          <ScheduleAnalytics savedRoutines={savedRoutines} routines={weeklyRoutine} />
        )}

        {view === 'electives' && (
          <ElectiveAssignmentSection 
            students={allStudents} 
            teacherName={teacherData?.profile?.name || teacherData?.fullName || teacherData?.name}
          />
        )}

        {view === 'qrScanner' && (
          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-8 border border-white/20">
            <div className="max-w-4xl mx-auto">
              <div className="text-center mb-8">
                <h3 className="text-3xl font-bold text-white mb-2 flex items-center justify-center">
                  <Camera className="w-8 h-8 mr-3 text-blue-400" />
                  Event & Routine QR Scanner
                </h3>
                <p className="text-white/60">Scan student entry passes or routine verification codes</p>
              </div>

              <div className="bg-black/40 rounded-3xl p-6 border border-white/10 shadow-2xl overflow-hidden min-h-[500px] flex flex-col items-center justify-center relative">
                <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.3)_0,transparent_70%)]"></div>
                
                <div className="relative z-10 w-full max-w-xl">
                  <EventQRScanner
                    isOpen={true}
                    onClose={() => setView('view')}
                    event={null} // Global scanner mode
                    teacherUid={auth.currentUser?.uid}
                    isStandalone={true}
                    bypassTimeCheck={eventQrBypassTimeCheck}
                    setBypassTimeCheck={handleBypassToggle}
                  />
                </div>
              </div>

              <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-white/5 rounded-xl border border-white/10">
                  <h4 className="text-white font-bold mb-2 flex items-center">
                    <Shield className="w-4 h-4 mr-2 text-green-400" />
                    Security Features
                  </h4>
                  <p className="text-sm text-white/50">Supports encrypted ASAS QR codes with anti-spoofing protection and real-time verification.</p>
                </div>
                <div className="p-4 bg-white/5 rounded-xl border border-white/10">
                  <h4 className="text-white font-bold mb-2 flex items-center">
                    <Zap className="w-4 h-4 mr-2 text-yellow-400" />
                    Universal Scanning
                  </h4>
                  <p className="text-sm text-white/50">Automatically detects if the scanned code is for a Special Event or a Regular Class routine.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-8 border border-white/20 max-w-md w-full mx-4">
            <h3 className="text-2xl font-bold text-white mb-6 text-center">Export Options</h3>
            <p className="text-white/70 mb-6 text-center">Choose how you want to handle your Excel file</p>
            <div className="space-y-4">
              <button
                onClick={downloadExcel}
                className="w-full flex items-center justify-center space-x-3 px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                <Download className="w-5 h-5" />
                <span>Download Excel File</span>
              </button>
              <button
                onClick={saveToGoogleDrive}
                className="w-full flex items-center justify-center space-x-3 px-6 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                <FileSpreadsheet className="w-5 h-5" />
                <span>Save to Google Drive</span>
              </button>
              <button
                onClick={openInGoogleSheets}
                className="w-full flex items-center justify-center space-x-3 px-6 py-3 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                <FileText className="w-5 h-5" />
                <span>Open with Google Sheets</span>
              </button>
              <button
                onClick={openInMSExcel}
                className="w-full flex items-center justify-center space-x-3 px-6 py-3 bg-purple-600 text-white rounded-xl hover:bg-purple-700 transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                <FileSpreadsheet className="w-5 h-5" />
                <span>Open with MS Excel</span>
              </button>
            </div>
            <button
              onClick={() => setShowExportModal(false)}
              className="w-full mt-6 px-6 py-3 bg-gray-600 text-white rounded-xl hover:bg-gray-700 transition-all duration-300"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Participant Management Modal */}
      {showParticipantModal && selectedEventForParticipants && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div 
            className="absolute inset-0 bg-slate-900/90 backdrop-blur-md"
            onClick={() => setShowParticipantModal(false)}
          ></div>
          
          <div className="relative w-full max-w-4xl bg-slate-800 border border-white/20 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            <div className="px-8 py-6 border-b border-white/10 flex items-center justify-between bg-white/5">
              <div>
                <h3 className="text-2xl font-bold text-white">Manage Participants</h3>
                <p className="text-white/50 text-sm mt-1">{selectedEventForParticipants.title}</p>
              </div>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => handleDownloadParticipants(selectedEventForParticipants, modalParticipants)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/60 hover:text-white"
                  title="Download CSV"
                >
                  <Download size={20} />
                </button>
                <button
                  onClick={() => setShowQRScanner(true)}
                  className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl font-bold shadow-lg shadow-blue-500/20 transition-all active:scale-95"
                >
                  <Camera className="w-4 h-4" />
                  <span>Scan QR Code</span>
                </button>
                <button
                  onClick={() => setShowParticipantModal(false)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/60 hover:text-white"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Modal Sub-navigation and Search */}
            <div className="px-8 py-4 bg-white/5 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex space-x-1 bg-black/20 p-1 rounded-xl overflow-x-auto">
                {['all', 'accepted', 'declined', 'pending', 'history'].map((tab) => {
                  const responses = selectedEventForParticipants.responses || {};
                  let actualCount = 0;
                  
                  if (tab === 'all') {
                    actualCount = (selectedEventForParticipants.invitedStudents || []).length;
                  } else if (tab === 'pending') {
                    const count = Object.values(responses).filter(r => r.status === tab).length;
                    actualCount = count + (selectedEventForParticipants.invitedStudents || []).filter(id => !responses[id]).length;
                  } else if (tab === 'history') {
                    actualCount = Object.keys(selectedEventForParticipants.scanHistory || {}).length;
                  } else {
                    actualCount = Object.values(responses).filter(r => r.status === tab).length;
                  }

                  return (
                    <button
                      key={tab}
                      onClick={() => {
                        setParticipantTab(tab);
                        setSelectedParticipantIds([]);
                        setParticipantFilters({ department: '', year: '', semester: '' });
                      }}
                      className={`px-4 py-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                        participantTab === tab
                          ? 'bg-blue-600 text-white shadow-lg'
                          : 'text-white/50 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {tab === 'all' ? 'All' : tab === 'history' ? 'Scan History' : (tab ? tab.charAt(0).toUpperCase() + tab.slice(1) : '')} ({actualCount})
                    </button>
                  );
                })}
              </div>

              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                <input
                  type="text"
                  placeholder="Search by name or department..."
                  value={participantSearchQuery}
                  onChange={(e) => setParticipantSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm"
                />
              </div>
            </div>

            {/* Filters Section - Show for 'All' tab */}
            {participantTab === 'all' && (
              <div className="px-8 py-4 bg-white/5 border-b border-white/10">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-bold text-white/60 block mb-2">Department</label>
                    <select
                      value={participantFilters.department}
                      onChange={(e) => setParticipantFilters(prev => ({...prev, department: e.target.value}))}
                      className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm text-white hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">All Departments</option>
                      {dynamicParticipantFilters.departments.map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div>
                    <label className="text-xs font-bold text-white/60 block mb-2">Year</label>
                    <select
                      value={participantFilters.year}
                      onChange={(e) => setParticipantFilters(prev => ({...prev, year: e.target.value}))}
                      className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm text-white hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">All Years</option>
                      {dynamicParticipantFilters.years.map(year => (
                        <option key={year} value={year}>{year === '1' ? '1st Year' : year === '2' ? '2nd Year' : year === '3' ? '3rd Year' : `${year}th Year`}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div>
                    <label className="text-xs font-bold text-white/60 block mb-2">Semester</label>
                    <select
                      value={participantFilters.semester}
                      onChange={(e) => setParticipantFilters(prev => ({...prev, semester: e.target.value}))}
                      className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm text-white hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">All Semesters</option>
                      {dynamicParticipantFilters.semesters.map(sem => (
                        <option key={sem} value={sem}>{sem === '1' ? '1st' : sem === '2' ? '2nd' : sem === '3' ? '3rd' : `${sem}th`}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Participants List */}
            <div className="flex-1 overflow-y-auto p-8 custom-scrollbar flex flex-col">
              {loadingStudents ? (
                <div className="flex flex-col items-center justify-center py-20 text-white/30">
                  <div className="w-10 h-10 border-3 border-white/20 border-t-blue-500 rounded-full animate-spin mb-4"></div>
                  <p className="text-lg font-medium">Loading participants...</p>
                </div>
              ) : modalParticipants.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-white/30">
                  <Users className="w-16 h-16 mb-4 opacity-20" />
                  <p className="text-lg font-medium">
                    {participantSearchQuery ? `No ${participantTab} participants match your search` : `No ${participantTab} participants found`}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Bulk Actions Header */}
                  <div className="flex items-center justify-between mb-4 bg-white/5 p-3 rounded-xl border border-white/10">
                    <div className="flex items-center space-x-3">
                      <input
                        type="checkbox"
                        checked={selectedParticipantIds.length === modalParticipants.length && modalParticipants.length > 0}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedParticipantIds(modalParticipants.map(p => p._historyKey || p.uid));
                          } else {
                            setSelectedParticipantIds([]);
                          }
                        }}
                        className="w-4 h-4 rounded border-white/20 bg-white/10 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm font-bold text-white">Select All ({modalParticipants.length})</span>
                    </div>
                    
                    {selectedParticipantIds.length > 0 && (
                      <div className="flex items-center space-x-2 animate-in fade-in slide-in-from-right-4 duration-200">
                        <span className="text-xs text-white/60 mr-2">{selectedParticipantIds.length} selected</span>
                        {participantTab === 'declined' && (
                          <button
                            onClick={() => handleReinviteParticipants(selectedEventForParticipants, selectedParticipantIds)}
                            className="px-3 py-1.5 bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-lg text-xs font-bold hover:bg-blue-500/30 transition-all"
                          >
                            Re-invite Selected
                          </button>
                        )}
                        <button
                          onClick={() => handleRemoveParticipants(selectedEventForParticipants, selectedParticipantIds, participantTab)}
                          className="px-3 py-1.5 bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg text-xs font-bold hover:bg-red-500/30 transition-all"
                        >
                          Remove Selected
                        </button>
                      </div>
                    )}
                    
                    {participantTab === 'history' && (
                      <button
                        onClick={() => handleClearScanHistory(selectedEventForParticipants)}
                        className="px-3 py-1.5 bg-orange-500/20 text-orange-400 border border-orange-500/30 rounded-lg text-xs font-bold hover:bg-orange-500/30 transition-all"
                      >
                        Clear History
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {modalParticipants.map(participant => {
                      const badgeStyles = {
                        pending: 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
                        accepted: 'bg-green-500/20 text-green-400 border border-green-500/30',
                        declined: 'bg-red-500/20 text-red-400 border border-red-500/30',
                        unknown: 'bg-gray-500/20 text-gray-400 border border-gray-500/30',
                        attended: 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                      };
                      return (
                        <div 
                          key={participant._historyKey || participant.uid}
                          className={`p-4 rounded-2xl border transition-all flex flex-col space-y-3 ${
                            selectedParticipantIds.includes(participant._historyKey || participant.uid)
                              ? 'bg-blue-600/20 border-blue-500/50 shadow-lg shadow-blue-500/10'
                              : 'bg-white/5 border-white/10 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center space-x-3">
                            <input
                              type="checkbox"
                              checked={selectedParticipantIds.includes(participant._historyKey || participant.uid)}
                              onChange={() => {
                                const participantId = participant._historyKey || participant.uid;
                                setSelectedParticipantIds(prev => 
                                  prev.includes(participantId)
                                    ? prev.filter(id => id !== participantId)
                                    : [...prev, participantId]
                                );
                              }}
                              className="w-4 h-4 rounded border-white/20 bg-white/10 text-blue-600 focus:ring-blue-500"
                            />
                            
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                              {participant.name?.charAt(0)}
                            </div>
                            
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold text-white truncate">{participant.name}</p>
                              <p className="text-[10px] text-white/50 truncate">
                                {participant.department} • {participant.regNo}
                              </p>
                              {participant._timestamp && (
                                <p className="text-[9px] text-blue-400 font-medium mt-0.5">
                                  {participant._status === 'attended' ? 'Scanned at:' : 'Timestamp:'} {new Date(participant._timestamp).toLocaleTimeString()}
                                </p>
                              )}
                              {participant._error && (
                                <p className="text-[9px] text-red-400 font-medium mt-0.5">
                                  Error: {participant._error}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize ${badgeStyles[participant._status || 'unknown']}`}>
                              {participant._status === 'unknown' ? 'No Response' : participant._status}
                            </span>
                            
                            <div className="flex space-x-1">
                              {(participantTab === 'declined' || participantTab === 'all') && participant._status === 'declined' && (
                                <button
                                  onClick={() => handleReinviteParticipants(selectedEventForParticipants, [participant.uid])}
                                  className="p-2 text-blue-400 hover:bg-blue-400/10 rounded-lg transition-colors"
                                  title="Re-invite"
                                >
                                  <RefreshCw className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => handleRemoveParticipants(selectedEventForParticipants, [participant._historyKey || participant.uid], participantTab)}
                                className="p-2 text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                                title="Remove"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            
            <div className="px-8 py-6 border-t border-white/10 bg-white/5 flex justify-end">
              <button
                onClick={() => setShowParticipantModal(false)}
                className="px-6 py-2 bg-white/10 text-white rounded-xl font-bold hover:bg-white/20 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Event QR Scanner */}
      {showQRScanner && selectedEventForParticipants && (
        <EventQRScanner
          isOpen={showQRScanner}
          onClose={() => setShowQRScanner(false)}
          event={selectedEventForParticipants}
          teacherUid={auth.currentUser?.uid}
          bypassTimeCheck={eventQrBypassTimeCheck}
          setBypassTimeCheck={handleBypassToggle}
        />
      )}

      {/* Clash Detection Panel */}
      <ClashDetectionPanel />

      {/* Clash Resolver Panel */}
      {showResolverPanel && (
        <ClashResolverPanel
          detectedClashes={detectedClashes}
          weeklyRoutine={weeklyRoutine}
          setWeeklyRoutine={setWeeklyRoutine}
          routineConfig={routineConfig}
          generatedPeriods={generatedPeriods}
          teachers={teachers}
          onClose={() => setShowResolverPanel(false)}
          position={resolverPanelPosition}
          onPositionChange={setResolverPanelPosition}
          isDragging={isDraggingResolverPanel}
          onMouseDown={handleResolverPanelMouseDown}
          onTouchStart={handleResolverPanelTouchStart}
        />
      )}

      {/* Footer */}
      <div className="relative z-10 p-6 border-t border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-gradient-to-r from-purple-500 to-pink-500 rounded-lg flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm text-white/70">Powered by Advanced AI</span>
          </div>
          <div className="text-xs text-white/50">
            Schedule Playground v2.0
          </div>
        </div>
      </div>

      {/* Auto Routine Generation Modal */}
      {showAutoGenerateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xl animate-in fade-in duration-300">
          <div className="relative w-full max-w-4xl bg-slate-800/90 border border-white/20 rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            {/* Modal Header */}
            <div className="p-8 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-blue-600/20 to-indigo-600/20">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-500 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-white">Auto Routine Generator</h3>
                  <p className="text-white/60">AI-optimized schedule creation</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  if (!isGenerating) {
                    setShowAutoGenerateModal(false);
                    setGeneratedRoutinePreview(null);
                  }
                }}
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
              >
                <X className="w-6 h-6 text-white/70" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-8 space-y-8">
              {!generatedRoutinePreview && !isGenerating ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-white/70 mb-2 uppercase tracking-wider">Target Group</label>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs text-white/40 block mb-1">Year</label>
                          <select 
                            value={autoGenParams.year}
                            onChange={(e) => setAutoGenParams({...autoGenParams, year: e.target.value})}
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="1">1st Year</option>
                            <option value="2">2nd Year</option>
                            <option value="3">3rd Year</option>
                            <option value="4">4th Year</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-xs text-white/40 block mb-1">Semester</label>
                          <select 
                            value={autoGenParams.semester}
                            onChange={(e) => setAutoGenParams({...autoGenParams, semester: e.target.value})}
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            {[1,2,3,4,5,6,7,8].map(s => <option key={s} value={String(s)}>{s}th Sem</option>)}
                          </select>
                        </div>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs text-white/40 block mb-1 uppercase tracking-wider">Department</label>
                        <select 
                          value={autoGenParams.department}
                          onChange={(e) => setAutoGenParams({...autoGenParams, department: e.target.value})}
                          className="w-full px-4 py-3 bg-slate-900 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="CSE" className="bg-slate-800 text-white">CSE</option>
                          <option value="ECE" className="bg-slate-800 text-white">ECE</option>
                          <option value="ME" className="bg-slate-800 text-white">ME</option>
                          <option value="EE" className="bg-slate-800 text-white">EE</option>
                          <option value="CE" className="bg-slate-800 text-white">CE</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-white/40 block mb-1 uppercase tracking-wider">Section</label>
                        <select 
                          value={autoGenParams.section}
                          onChange={(e) => setAutoGenParams({...autoGenParams, section: e.target.value})}
                          className="w-full px-4 py-3 bg-slate-900 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="A" className="bg-slate-800 text-white">Section A</option>
                          <option value="B" className="bg-slate-800 text-white">Section B</option>
                          <option value="C" className="bg-slate-800 text-white">Section C</option>
                        </select>
                      </div>
                    </div>

                    <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl">
                      <div className="flex gap-3">
                        <AlertTriangle className="w-5 h-5 text-blue-400 shrink-0" />
                        <p className="text-xs text-blue-200/70 leading-relaxed">
                          The generator will automatically balance subjects, assign available teachers based on expertise, and handle lab session spans. Existing schedules will be considered to avoid teacher collisions.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center p-8 bg-white/5 rounded-[24px] border border-white/10">
                    <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center mb-6 shadow-2xl shadow-blue-500/20">
                      <Zap className="w-12 h-12 text-white" />
                    </div>
                    <h4 className="text-xl font-bold text-white mb-2 text-center">Ready to Generate?</h4>
                    <p className="text-sm text-white/40 text-center mb-8">
                      Our algorithm will produce the most optimum routine with proper balance.
                    </p>
                    <button
                      onClick={generateAutoRoutine}
                      className="w-full py-4 bg-white text-slate-900 rounded-2xl font-bold hover:bg-blue-50 transition-all flex items-center justify-center gap-2"
                    >
                      <span>Start Generation</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ) : isGenerating ? (
                <div className="py-20 flex flex-col items-center justify-center space-y-8">
                  <div className="relative">
                    <div className="w-32 h-32 border-4 border-white/10 rounded-full"></div>
                    <div 
                      className="absolute top-0 left-0 w-32 h-32 border-4 border-blue-500 rounded-full border-t-transparent animate-spin"
                      style={{ borderRightColor: 'transparent' }}
                    ></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-2xl font-bold text-white">{generationProgress}%</span>
                    </div>
                  </div>
                  <div className="text-center space-y-2">
                    <h4 className="text-xl font-bold text-white animate-pulse">{generationStatus}</h4>
                    <p className="text-white/40 text-sm">Please wait while we optimize the schedule...</p>
                  </div>
                  <div className="w-full max-w-md bg-white/10 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-blue-500 h-full transition-all duration-500"
                      style={{ width: `${generationProgress}%` }}
                    ></div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xl font-bold text-white flex items-center gap-2">
                      <CheckCircle className="w-6 h-6 text-green-500" />
                      Routine Generated Successfully
                    </h4>
                    <div className="flex items-center gap-3">
                      <button 
                        onClick={retryTeacherAllocation}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400 hover:bg-blue-500/20 text-sm font-medium transition-all"
                        title="Retry allocating teachers for empty slots"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Retry Allocation
                      </button>
                      <button 
                        onClick={() => setGeneratedRoutinePreview(null)}
                        className="text-sm text-blue-400 hover:text-blue-300 font-medium"
                      >
                        Reset and Tweak
                      </button>
                    </div>
                  </div>

                  <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden max-h-[400px] overflow-y-auto custom-scrollbar p-4">
                    <div className="grid grid-cols-5 gap-4">
                      {routineConfig.workingDays.map(day => (
                        <div key={day} className="space-y-3">
                          <h5 className="text-center text-xs font-bold text-white/60 uppercase tracking-widest pb-2 border-b border-white/10">{day}</h5>
                          {Object.entries(generatedRoutinePreview[day] || {}).map(([period, data]) => (
                            <div 
                              key={period} 
                              className={`p-2 rounded-lg text-[10px] border ${
                                data.isLab 
                                  ? 'bg-purple-500/20 border-purple-500/40' 
                                  : data.isElective
                                    ? 'bg-indigo-500/20 border-indigo-500/40'
                                    : data.subject 
                                      ? 'bg-green-500/20 border-green-500/30' 
                                      : 'bg-white/5 border-white/5 opacity-40'
                              }`}
                            >
                              <div className="font-bold text-white truncate">{data.subject || 'Free'}</div>
                              <div className="text-white/40 truncate">
                                {data.teacher ? getTeacherName(data.teacher) : (data.subject ? 'No Teacher' : '-')}
                              </div>
                              {data.roomNumber && <div className="text-[8px] text-white/30 truncate">Room {data.roomNumber}</div>}
                              {data.labNumber && <div className="text-[8px] text-white/30 truncate">Lab {data.labNumber}</div>}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <button
                      onClick={() => setShowAutoGenerateModal(false)}
                      className="flex-1 py-4 border border-white/10 hover:bg-white/5 rounded-2xl font-bold text-white transition-all"
                    >
                      Discard
                    </button>
                    <button
                      onClick={applyGeneratedRoutine}
                      className="flex-[2] py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-2xl font-bold text-white shadow-xl shadow-blue-500/20 transition-all flex items-center justify-center gap-2"
                    >
                      <Save className="w-5 h-5" />
                      <span>Apply to Editor</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SchedulePlayground;