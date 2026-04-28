import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as XLSX from 'xlsx';
import {
  User, Mail, BookOpen, Users, Calendar, BarChart3,
  Settings, LogOut, ChevronRight, Clock, MapPin,
  CheckCircle, AlertCircle, TrendingUp, Award, Search,
  X, Filter, SlidersHorizontal, ArrowUpDown, Download, Activity, MessageCircle,
  AlertTriangle, Send, Lock, Shield, ShieldCheck, ShieldOff, Smartphone, Zap, Radio, Eye, EyeOff, Camera, Scan, Trash2, RefreshCcw, RefreshCw, Fingerprint, UserPlus, Loader, Save, List, UserX, Archive, ShieldAlert, Bluetooth, Headset, Hand, FileSpreadsheet, Sparkles
} from 'lucide-react';

import { auth, db } from './firebaseConfig';
import { signOut } from "firebase/auth";
import { ref, get, onValue, update, set, push, remove, serverTimestamp } from "firebase/database";
import SettingsModal from './components/SettingsModal';
import StudentPalmRegistration from './components/StudentPalmRegistration';
import StudentProfileModal from './components/StudentProfileModal';
import AddStudentModal from './components/AddStudentModal';
import LocationPicker from './components/LocationPicker';
import ViewAllStudentsModal from './components/ViewAllStudentsModal';
import GroupAssignmentModal from './components/GroupAssignmentModal';
import { getDefaultAvatar } from './profileService';
import ActivityLogModal from './components/ActivityLogModal';
import AttendanceAuditModal from './components/AttendanceAuditModal';
import AttendanceArcadeDashboard from './AttendanceArcadeDashboard';
import ModernProgressBar from './components/ModernProgressBar';
import GrievanceRedressalSection from './components/GrievanceRedressalSection';
import LowAttendanceSection from './components/LowAttendanceSection';
import StudentPassManagement from './components/StudentPassManagement';
import MessageCreator from './components/MessageCreator';
import MessageHistory from './components/MessageHistory';
import SessionTimer from './components/SessionTimer';
import SessionConflictModal from './components/SessionConflictModal';
import TapToAttend from './components/TapToAttend';
import TeacherRoutineViewer from './components/TeacherRoutineViewer';
import PortraitWarning from './components/PortraitWarning';
import ForgottenAttendanceModal from './components/ForgottenAttendanceModal';
import UnfortunateEventReporting from './components/UnfortunateEventReporting';
import FaceAttendanceScanner from './components/FaceAttendanceScanner';
import EventQRScanner from './components/EventQRScanner';
import ElectiveAssignmentSection from './components/ElectiveAssignmentSection';
import DiscrepancyResolver from './components/DiscrepancyResolver';
import TeacherSupportDashboard from './components/TeacherSupportDashboard';
import FeedbackManagement from './components/FeedbackManagement';
import MentorAssignmentSection from './components/MentorAssignmentSection';
import { getAllGroups } from './groupUtils';
import { logAttendanceSessionActivity, logLogoutActivity } from './activityLogger';
import { sessionManager } from './sessionManagementService';

import AISearch from './components/AISearch';
import { generateDeviceFingerprint } from './deviceFingerprint';

const TABS = [
  { id: 'classes', label: 'Classes', icon: BookOpen, keywords: ['subject', 'timetable', 'lecture', 'teaching', 'period'] },
  { id: 'overview', label: 'Overview', icon: BarChart3, keywords: ['statistics', 'summary', 'data', 'analytics', 'dashboard'] },
  { id: 'attendance-arcade', label: 'Attendance Arcade Dashboard', icon: Award, keywords: ['gamification', 'rewards', 'badges', 'leaderboard', 'points'] },
  { id: 'students', label: 'Students', icon: Users, keywords: ['pupils', 'learners', 'classmates', 'enrollment', 'profiles'] },
  { id: 'schedule-playground', label: 'Schedule Playground', icon: Calendar, keywords: ['routine', 'planning', 'calendar', 'time management', 'slots'] },
  { id: 'student-security', label: 'Student Security', icon: Lock, keywords: ['protection', 'safety', 'access', 'privacy', 'biometrics'] },
  { id: 'auxiliary', label: 'Auxiliary', icon: Settings, keywords: ['settings', 'preferences', 'configuration', 'tools', 'extra'] },
  { id: 'customer-support', label: 'Support Chat', icon: Headset, keywords: ['help', 'assistance', 'contact', 'query', 'problem'] },
  { id: 'archived', label: 'Archived Students', icon: Archive, keywords: ['history', 'previous', 'records', 'past', 'deleted'] },
  { id: 'elective-assignment', label: 'Elective Assignment', icon: BookOpen, keywords: ['optional', 'choices', 'subjects', 'selection', 'preference'] },
  { id: 'mentor-assignment', label: 'Mentor Assignment', icon: Users, keywords: ['guidance', 'advisor', 'counselor', 'tutoring', 'allocation'] },
  { id: 'messages', label: 'Messages', icon: MessageCircle, keywords: ['chat', 'communication', 'inbox', 'notifications', 'announcements'] },
  { id: 'feedback', label: 'Feedback', icon: MessageCircle, keywords: ['reviews', 'ratings', 'suggestions', 'comments', 'survey'] },
  { id: 'low-attendance', label: 'Low Attendance', icon: AlertTriangle, keywords: ['warning', 'absenteeism', 'shortage', 'track', 'defaulters'] },
  { id: 'pass-management', label: 'Pass Management', icon: Send, keywords: ['gate', 'entry', 'exit', 'permission', 'slips'] },
  { id: 'grievance', label: 'Grievance Redressal', icon: MessageCircle, keywords: ['complaints', 'issues', 'resolving', 'disputes', 'appeals'] },
  { id: 'unfortunate-events', label: 'Unfortunate Events', icon: AlertTriangle, keywords: ['emergency', 'incidents', 'reporting', 'accidents', 'alerts'] },
  { id: 'registration-assistance', label: 'Registration Assistance', icon: UserPlus, keywords: ['enroll', 'signup', 'help', 'onboarding', 'process'] },
  { id: 'discrepancy-resolver', label: 'Discrepancy Resolver', icon: ShieldAlert, keywords: ['errors', 'fixing', 'mistakes', 'correction', 'matching'] },
  { id: 'tap-to-attend', label: 'Tap to Attend', icon: Smartphone, keywords: ['nfc', 'mobile', 'scanning', 'quick', 'biometric'] },
  { id: 'event-qr', label: 'Event QR Scanner', icon: Scan, keywords: ['code', 'scanner', 'entry', 'check-in', 'ticket'] },
  { id: 'reports', label: 'Reports', icon: TrendingUp, keywords: ['export', 'documents', 'excel', 'pdf', 'performance'] },
  // Settings Tabs (Virtual tabs for search)
  { id: 'settings-profile', label: 'Settings: Profile', icon: User, keywords: ['my account', 'personal info', 'bio', 'photo', 'expertise', 'phone', 'email'], isSettings: true, settingsTab: 'profile' },
  { id: 'settings-semester', label: 'Settings: Semester', icon: Calendar, keywords: ['timeline', 'dates', 'start date', 'end date', 'semester management'], isSettings: true, settingsTab: 'semester' },
  { id: 'settings-auto-updates', label: 'Settings: Auto Updates', icon: RefreshCw, keywords: ['automatic', 'sync', 'semester update', 'automation'], isSettings: true, settingsTab: 'auto-updates' },
  { id: 'settings-security', label: 'Settings: Security', icon: Shield, keywords: ['password', '2fa', 'totp', 'fingerprint', 'authentication', 'security alerts'], isSettings: true, settingsTab: 'security' },
  { id: 'settings-students', label: 'Settings: Students', icon: Lock, keywords: ['registration status', 'block registration', 'allow updates', 'student controls'], isSettings: true, settingsTab: 'students' },
  { id: 'settings-tap-to-attend', label: 'Settings: Tap to Attend', icon: Smartphone, keywords: ['nfc login', 'quick attendance', 'mobile attend'], isSettings: true, settingsTab: 'tap-to-attend' },
  { id: 'settings-zta', label: 'Settings: ZTA', icon: ShieldCheck, keywords: ['zero trust', 'device trust', 'trusted devices', 'hardware security', 'unregistered device', 'untrusted device', 'access blocked', 'security bypass', 'register this device'], isSettings: true, settingsTab: 'zta' },
  { id: 'settings-session', label: 'Settings: Session', icon: Clock, keywords: ['login session', 'timeout', 'stay logged in', 'session management'], isSettings: true, settingsTab: 'session' }
];

const TeacherDashboard = ({ setView, infoMessage }) => {
  const effectiveUid = auth.currentUser?.uid;
  const effectiveEmail = auth.currentUser?.email;
  const isNfcOnlyLogin = false; // NFC auto-login/persistence disabled

  const [teacherData, setTeacherData] = useState(null);
  const [students, setStudents] = useState([]);
  const [allStudents, setAllStudents] = useState([]); // Store all students for View All Students Modal
  const [archivedStudents, setArchivedStudents] = useState([]);
  
  // Today's classes state
  const [todayClasses, setTodayClasses] = useState([]);
  const [teachingAssignments, setTeachingAssignments] = useState(new Set());
  const [todayEvents, setTodayEvents] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [classSearchQuery, setClassSearchQuery] = useState('');

  // Attendance session state
  const [activeAttendanceSessions, setActiveAttendanceSessions] = useState({});
  const [allActiveSessions, setAllActiveSessions] = useState({});
  const [attendanceToggling, setAttendanceToggling] = useState({});

  // Real-time attendance data state
  const [realTimeAttendance, setRealTimeAttendance] = useState({
    presentToday: 0,
    absentToday: 0,
    averageAttendance: 0,
    recentActivities: []
  });
  const [loadingAttendanceData, setLoadingAttendanceData] = useState(false);
  const [lastAttendanceUpdate, setLastAttendanceUpdate] = useState(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportProgress, setReportProgress] = useState(0);
  const [reportStatus, setReportStatus] = useState('');

  // Student Security Control States
  const [securitySelectedStudents, setSecuritySelectedStudents] = useState({});
  const [securitySettings, setSecuritySettings] = useState({});
  const [securityLoading, setSecurityLoading] = useState(false);
  const [securitySaving, setSecuritySaving] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0, title: '', subtitle: '', isVisible: false, isError: false });
  const [securitySearchQuery, setSecuritySearchQuery] = useState('');

  // Registration Assistance States
  const [regAssistEnrollment, setRegAssistEnrollment] = useState('');
  const [regAssistLoading, setRegAssistLoading] = useState(false);
  const [regAssistFaceMatchBypass, setRegAssistFaceMatchBypass] = useState(false);
  const [regAssistFingerprintBypass, setRegAssistFingerprintBypass] = useState(false);
  const [regAssistFaceRegistrationBypass, setRegAssistFaceRegistrationBypass] = useState(false);
  const [globalRegAssistFaceMatchBypass, setGlobalRegAssistFaceMatchBypass] = useState(false);
  const [globalRegAssistFingerprintBypass, setGlobalRegAssistFingerprintBypass] = useState(false);
  const [globalRegAssistFaceRegistrationBypass, setGlobalRegAssistFaceRegistrationBypass] = useState(false);
  const [globalRegAssistLoading, setGlobalRegAssistLoading] = useState(false);
  const [regAssistSaving, setRegAssistSaving] = useState(false);
  const [regAssistFound, setRegAssistFound] = useState(false); // Whether enrollment has assistance settings
  const [regAssistAssistanceList, setRegAssistAssistanceList] = useState([]); // List of all assisted enrollments
  const [showAssistanceList, setShowAssistanceList] = useState(false); // Toggle to show/hide list

  const [showSessionConflictModal, setShowSessionConflictModal] = useState(false);
  const [sessionConflictInfo, setSessionConflictInfo] = useState(null);
  const [handlingSessionConflict, setHandlingSessionConflict] = useState(false);
  const [attendanceStats, setAttendanceStats] = useState({
    totalStudents: 0,
    presentToday: 0,
    absentToday: 0,
    averageAttendance: 0
  });
  const [showLogoutAnimation, setShowLogoutAnimation] = useState(false);
  const [logoutStep, setLogoutStep] = useState(0); // 0: initial, 1: animating, 2: goodbye, 3: logging out
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsActiveTab, setSettingsActiveTab] = useState('profile');
  const [showTeacherPalmRegistration, setShowTeacherPalmRegistration] = useState(false);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [showViewAllStudentsModal, setShowViewAllStudentsModal] = useState(false);
  const [showGroupAssignmentModal, setShowGroupAssignmentModal] = useState(false);
  const [showActivityLogModal, setShowActivityLogModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [groupSelectedStudents, setGroupSelectedStudents] = useState({});
  const [showTapToAttendModal, setShowTapToAttendModal] = useState(false);
  const [tapToAttendEnabled, setTapToAttendEnabled] = useState(false);
  const [portraitWarningEnabled, setPortraitWarningEnabled] = useState(true);
  const [showRoutineViewer, setShowRoutineViewer] = useState(false);
  const [showForgottenAttendanceModal, setShowForgottenAttendanceModal] = useState(false);
  const [showFaceScanner, setShowFaceScanner] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [activeTab, setActiveTab] = useState('classes');
  const [eventQrBypassTimeCheck, setEventQrBypassTimeCheck] = useState(false);
  const [activeStat, setActiveStat] = useState('students');
  const [isAutoSwiping, setIsAutoSwiping] = useState(true);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isAISearchOpen, setIsAISearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [archivedSearchQuery, setArchivedSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    department: '',
    attendanceMin: 0,
    attendanceMax: 100,
    dateFrom: '',
    dateTo: '',
    status: 'all',
    group: '',
    rollFrom: '',
    rollTo: '',
    faceId: 'all',
    fingerprint: 'all',
    voiceId: 'all',
    deviceId: 'all',
    nfcCard: 'all'
  });
  const [sortBy, setSortBy] = useState('name-asc'); // name-asc, name-desc, enrollment, department, attendance

  const [requiredLocation, setRequiredLocation] = useState({ lat: null, lng: null });
  const [roomBluetoothDevices, setRoomBluetoothDevices] = useState({}); // { roomName: { name: "", id: "" }, ... }
  const [sharedRoomDevices, setSharedRoomDevices] = useState({}); // Devices from other teachers
  const [autoDetectingRoom, setAutoDetectingRoom] = useState(null); // null or roomName
  const [teacherRooms, setTeacherRooms] = useState([]); // All rooms the teacher teaches in
  const [routineRooms, setRoutineRooms] = useState(new Set());
  const [allRoutineRooms, setAllRoutineRooms] = useState(new Set());
  const [eventRooms, setEventRooms] = useState(new Set());
  const tabRefs = useRef({});
  const statRefs = useRef({});
  const isManualStatSelection = useRef(false);

  const searchData = useMemo(() => ({
    students: allStudents,
    classes: todayClasses,
    archivedStudents: archivedStudents,
  }), [allStudents, todayClasses, archivedStudents]);

  // Auto-scroll navigation menu to active tab
  useEffect(() => {
    if (tabRefs.current[activeTab]) {
      tabRefs.current[activeTab].scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center'
      });
    }
  }, [activeTab]);

  // Only scroll stat picker to active stat on manual selection
  useEffect(() => {
    if (isManualStatSelection.current && statRefs.current[activeStat]) {
      statRefs.current[activeStat].scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center'
      });
      isManualStatSelection.current = false;
    }
  }, [activeStat]);

  // Auto-swipe stats every 2.5 seconds
  useEffect(() => {
    if (!isAutoSwiping) return;

    const statsOrder = ['students', 'present', 'absent', 'attendance', 'classes'];
    const interval = setInterval(() => {
      setActiveStat((current) => {
        const currentIndex = statsOrder.indexOf(current);
        const nextIndex = (currentIndex + 1) % statsOrder.length;
        return statsOrder[nextIndex];
      });
    }, 2500);

    return () => clearInterval(interval);
  }, [isAutoSwiping]);

  const handleSwipe = useCallback((event, info) => {
    const swipeThreshold = 50;
    const currentIndex = TABS.findIndex(t => t.id === activeTab);
    if (info.offset.x > swipeThreshold && currentIndex > 0) {
      setActiveTab(TABS[currentIndex - 1].id);
    } else if (info.offset.x < -swipeThreshold && currentIndex < TABS.length - 1) {
      setActiveTab(TABS[currentIndex + 1].id);
    }
  }, [activeTab]);

  useEffect(() => {
    if (effectiveUid && teacherData) {
      const presenceRef = ref(db, `support/online_teachers/${effectiveUid}`);
      set(presenceRef, {
        name: teacherData?.profile?.name || 'Teacher',
        lastActive: serverTimestamp()
      });

      // Cleanup on unmount or logout
      return () => {
        remove(presenceRef);
      };
    }
  }, [effectiveUid, teacherData]);

  // Load initial bypass state from Firebase
  useEffect(() => {
    if (effectiveUid) {
      const bypassRef = ref(db, `teachers/${effectiveUid}/qrScannerSettings/bypassTimeCheck`);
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

      // Load archived students
      const archivedRef = ref(db, 'archivedStudents');
      const unsubscribeArchived = onValue(archivedRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          setArchivedStudents(Object.entries(data).map(([uid, val]) => ({
            uid,
            ...val
          })));
        } else {
          setArchivedStudents([]);
        }
      });

      return () => {
        unsubscribe();
        unsubscribeArchived();
      };
    }
  }, [effectiveUid]);

  // Update bypass state in Firebase
  const handleBypassToggle = (newState) => {
    if (effectiveUid) {
      const bypassRef = ref(db, `teachers/${effectiveUid}/qrScannerSettings/bypassTimeCheck`);
      set(bypassRef, newState)
        .then(() => {
          console.log('Bypass state updated to:', newState);
          setEventQrBypassTimeCheck(newState);
        })
        .catch(error => {
          console.error('Error updating bypass state:', error);
        });
    } else {
      // If no effectiveUid (offline mode), just update local state
      setEventQrBypassTimeCheck(newState);
    }
  };
  
  // Helper function to get local date string in YYYY-MM-DD format
  const getLocalDateString = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getResponsiveFontSize = (name = '') => {
    const length = name.length;
    if (length <= 10) return 'text-sm sm:text-lg';
    if (length <= 15) return 'text-xs sm:text-base';
    if (length <= 20) return 'text-[10px] sm:text-sm';
    return 'text-[8px] sm:text-xs';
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
      // Handle ISO string format
      const date = new Date(startTime);
      startTime = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    } else if (!startTime && session.time) {
      // Fallback to parsing time range string (e.g. "09:00 - 10:00")
      startTime = session.time.split('-')[0].trim();
    }
    
    // Normalize room/location
    const room = session.roomNumber || session.location || 'TBA';
    
    // Standard format: Subject_StartTime_Room_Date
    return `${subject}_${startTime}_${room}_${dateStr}`;
  };
  
  // Load all registration assistance entries on mount
  useEffect(() => {
    const loadAssistanceList = async () => {
      try {
        const assistanceRef = ref(db, 'registrationAssistance');
        const snapshot = await get(assistanceRef);
        if (snapshot.exists()) {
          const data = snapshot.val();
          const list = Object.entries(data).map(([enrollment, settings]) => ({
            enrollment,
            ...settings
          }));
          setRegAssistAssistanceList(list.filter(item => item.enrollment !== 'global_settings'));
          
          if (data.global_settings) {
            setGlobalRegAssistFaceMatchBypass(data.global_settings.faceMatchBypass || false);
            setGlobalRegAssistFingerprintBypass(data.global_settings.fingerprintBypass || false);
            setGlobalRegAssistFaceRegistrationBypass(data.global_settings.faceRegistrationBypass || false);
          }
        }
      } catch (error) {
        console.error('Error loading assistance list:', error);
      }
    };
    
    loadAssistanceList();
  }, []);

  // Update global registration assistance settings
  const handleGlobalRegAssistToggle = async (type, newValue) => {
    setGlobalRegAssistLoading(true);
    try {
      const globalSettingsRef = ref(db, 'registrationAssistance/global_settings');
      
      const updateData = {
        updatedAt: new Date().toISOString(),
        updatedBy: effectiveUid
      };
      
      if (type === 'faceMatch') {
        updateData.faceMatchBypass = newValue;
        setGlobalRegAssistFaceMatchBypass(newValue);
      } else if (type === 'fingerprint') {
        updateData.fingerprintBypass = newValue;
        setGlobalRegAssistFingerprintBypass(newValue);
      } else if (type === 'faceRegistration') {
        updateData.faceRegistrationBypass = newValue;
        setGlobalRegAssistFaceRegistrationBypass(newValue);
      }
      
      await update(globalSettingsRef, updateData);
    } catch (error) {
      console.error('Error updating global registration assistance:', error);
      alert('Failed to update global settings. Please try again.');
    } finally {
      setGlobalRegAssistLoading(false);
    }
  };
  
  useEffect(() => {
    loadTeacherData();
    loadAllStudents(); // Load all students for View All Students Modal
  }, []);

  useEffect(() => {
    const combinedRooms = new Set([...routineRooms, ...eventRooms]);
    setTeacherRooms(Array.from(combinedRooms).sort());
  }, [routineRooms, eventRooms]);

  // Reload students when teacher data or today's classes change
  useEffect(() => {
    if (teacherData) {
      loadStudents();
    }
  }, [teacherData, todayClasses, teachingAssignments]);

  // Load today's classes when teacher data is available
  useEffect(() => {
    if (teacherData?.profile?.shortCode) {
      loadTodayClasses();
    }
  }, [teacherData]);

  // Monitor active attendance sessions
  useEffect(() => {
    if (effectiveUid) {
      const attendanceSessionsRef = ref(db, `activeAttendanceSessions/${effectiveUid}`);
      onValue(attendanceSessionsRef, (snapshot) => {
        if (snapshot.exists()) {
          setActiveAttendanceSessions(snapshot.val());
        } else {
          setActiveAttendanceSessions({});
        }
      });
    }
  }, []);

  // Monitor ALL attendance sessions to show collaborators' active sessions
  useEffect(() => {
    const allSessionsRef = ref(db, 'activeAttendanceSessions');
    const unsubscribe = onValue(allSessionsRef, (snapshot) => {
      if (snapshot.exists()) {
        setAllActiveSessions(snapshot.val());
      } else {
        setAllActiveSessions({});
      }
    });
    return () => unsubscribe();
  }, []);

  // Monitor for session conflicts (simultaneous sessions) with aggressive checking
  useEffect(() => {
    if (!effectiveUid) return;

    console.log('🔍 Setting up session conflict monitor for teacher dashboard');

    const checkSessionConflict = async () => {
      try {
        const conflictInfo = await sessionManager.getConflictingSessionInfo();
        if (conflictInfo) {
          console.warn('⚠️ SESSION CONFLICT DETECTED IN DASHBOARD:', conflictInfo);
          setSessionConflictInfo(conflictInfo);
          setShowSessionConflictModal(true);
        }
      } catch (error) {
        console.error('Error checking session conflict:', error);
      }
    };

    // Check initially
    console.log('📋 Initial conflict check...');
    checkSessionConflict();

    // Set up periodic checking (every 3 seconds for faster detection)
    const interval = setInterval(() => {
      console.log('🔄 Periodic session conflict check...');
      checkSessionConflict();
    }, 3000);

    // Also set callback for immediate notification
    const originalCallback = sessionManager.conflictCallback;
    sessionManager.setConflictCallback((info) => {
      console.warn('🔔 Conflict callback triggered with info:', info);
      if (info) {
        setSessionConflictInfo(info);
        setShowSessionConflictModal(true);
      }
    });

    return () => {
      console.log('🧹 Cleaning up session conflict monitor');
      clearInterval(interval);
      // Restore original callback
      if (originalCallback) {
        sessionManager.setConflictCallback(originalCallback);
      }
    };
  }, []);

  // Search for registration assistance by enrollment number
  const searchRegAssistEnrollment = async () => {
    if (!regAssistEnrollment.trim()) {
      alert('Please enter an enrollment number');
      return;
    }

    setRegAssistLoading(true);
    try {
      const normalizedEnrollment = regAssistEnrollment.trim().toLowerCase();
      const assistanceRef = ref(db, `registrationAssistance/${normalizedEnrollment}`);
      const snapshot = await get(assistanceRef);
      
      if (snapshot.exists()) {
        const settings = snapshot.val();
        setRegAssistFaceMatchBypass(settings.faceMatchBypass || false);
        setRegAssistFingerprintBypass(settings.fingerprintBypass || false);
        setRegAssistFaceRegistrationBypass(settings.faceRegistrationBypass || false);
        setRegAssistFound(true);
      } else {
        // No existing assistance settings - start fresh
        setRegAssistFaceMatchBypass(false);
        setRegAssistFingerprintBypass(false);
        setRegAssistFaceRegistrationBypass(false);
        setRegAssistFound(false);
      }
    } catch (error) {
      console.error('Error checking registration assistance:', error);
      alert('Error checking enrollment. Please try again.');
    } finally {
      setRegAssistLoading(false);
    }
  };

  // Save registration assistance settings
  const saveRegAssistSettings = async () => {
    if (!regAssistEnrollment.trim()) {
      alert('Please enter an enrollment number');
      return;
    }
    
    setRegAssistSaving(true);
    try {
      const normalizedEnrollment = regAssistEnrollment.trim().toLowerCase();
      const assistanceRef = ref(db, `registrationAssistance/${normalizedEnrollment}`);
      
      await set(assistanceRef, {
        faceMatchBypass: regAssistFaceMatchBypass,
        fingerprintBypass: regAssistFingerprintBypass,
        faceRegistrationBypass: regAssistFaceRegistrationBypass,
        createdBy: effectiveUid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      
      // Refresh the assistance list
      const allAssistanceRef = ref(db, 'registrationAssistance');
      const snapshot = await get(allAssistanceRef);
      if (snapshot.exists()) {
        const data = snapshot.val();
        const list = Object.entries(data).map(([enrollment, settings]) => ({
          enrollment,
          ...settings
        }));
        setRegAssistAssistanceList(list);
      }
      
      setRegAssistFound(true);
      alert(`Registration assistance saved for enrollment: ${regAssistEnrollment}`);
    } catch (error) {
      console.error('Error saving settings:', error);
      alert('Failed to save settings. Please try again.');
    } finally {
      setRegAssistSaving(false);
    }
  };

  // Delete registration assistance entry
  const deleteRegAssistEntry = async (enrollmentToDelete) => {
    if (!window.confirm(`Delete registration assistance for enrollment: ${enrollmentToDelete}?`)) {
      return;
    }
    
    try {
      const assistanceRef = ref(db, `registrationAssistance/${enrollmentToDelete.toLowerCase()}`);
      await remove(assistanceRef);
      
      // Refresh the list
      setRegAssistAssistanceList(prev => prev.filter(item => item.enrollment !== enrollmentToDelete.toLowerCase()));
      
      // If currently viewing this enrollment, clear it
      if (regAssistEnrollment.toLowerCase() === enrollmentToDelete.toLowerCase()) {
        clearRegAssist();
      }
      
      alert('Registration assistance deleted');
    } catch (error) {
      console.error('Error deleting assistance:', error);
      alert('Failed to delete. Please try again.');
    }
  };

  // Clear registration assistance form
  const clearRegAssist = () => {
    setRegAssistEnrollment('');
    setRegAssistFound(false);
    setRegAssistFaceMatchBypass(false);
    setRegAssistFingerprintBypass(false);
  };

  // Load shared room configurations from other teachers
  useEffect(() => {
    if (!effectiveUid) return;

    const teachersRef = ref(db, 'teachers');
    
    const unsubscribe = onValue(teachersRef, (snapshot) => {
      if (snapshot.exists()) {
        const allTeachers = snapshot.val();
        const sharedDevices = {};
        
        // Iterate through all teachers
        Object.entries(allTeachers).forEach(([uid, teacher]) => {
          // Skip current teacher
          if (uid === effectiveUid) return;
          
          if (teacher.roomBluetoothDevices) {
            Object.entries(teacher.roomBluetoothDevices).forEach(([roomKey, device]) => {
              // Check if we already have a device for this room
              const existingDevice = sharedDevices[roomKey];
              
              // If we haven't found a device for this room yet, or if this one is newer
              const isNewer = device.updatedAt && (!existingDevice?.updatedAt || new Date(device.updatedAt) > new Date(existingDevice.updatedAt));
              
              if (!existingDevice || isNewer) {
                sharedDevices[roomKey] = {
                  ...device,
                  sharedFrom: teacher.profile?.name || 'Another Teacher',
                  sharedFromUid: uid,
                  isEditable: false // Only the original teacher can edit
                };
              }
            });
          }
        });
        
        console.log('Loaded shared room devices (Real-time):', sharedDevices);
        setSharedRoomDevices(sharedDevices);
      }
    }, (error) => {
      console.error('Error loading shared devices:', error);
    });

    return () => unsubscribe();
  }, []);

  // Reload real-time attendance data when students or active sessions change
  useEffect(() => {
    if (students.length > 0) {
      loadRealTimeAttendanceData(students);
    }
  }, [students, activeAttendanceSessions, todayClasses]);

  // Load existing security settings when students are selected
  useEffect(() => {
    const loadSecuritySettings = async () => {
      const selectedUids = Object.keys(securitySelectedStudents).filter(uid => securitySelectedStudents[uid]);
      
      if (selectedUids.length === 0) {
        setSecuritySettings({});
        return;
      }

      try {
        // Fetch security settings for the first selected student
        const firstUid = selectedUids[0];
        const userRef = ref(db, `users/${firstUid}/securitySettings`);
        const snapshot = await get(userRef);

        if (snapshot.exists()) {
          const settings = snapshot.val();
          setSecuritySettings({
            password: settings.allowPasswordBypass || false,
            device: settings.allowDeviceBypass || false,
            location: settings.allowLocationBypass || false,
            face: settings.allowFaceBypass || false,
            voice: settings.allowVoiceBypass || false,
            fingerprint: settings.allowFingerprintBypass || false,
            biometric: settings.allowBiometricBypass || false,
            bluetooth: settings.bleBypassAllRooms || settings.allowBluetoothBypass || false,
            bleBypassAllRooms: settings.bleBypassAllRooms || settings.allowBluetoothBypass || false,
            bleBypassRooms: settings.bleBypassRooms || {}
          });
        } else {
          setSecuritySettings({});
        }
      } catch (error) {
        console.error('Error loading security settings:', error);
        setSecuritySettings({});
      }
    };

    loadSecuritySettings();
  }, [securitySelectedStudents]);

  // Set up periodic refresh of attendance data every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      if (students.length > 0) {
        loadRealTimeAttendanceData(students);
        // Also refresh daily attendance percentages
        students.forEach(async (student) => {
          const dailyPercentage = await calculateDailyAttendancePercentage(student);
          setStudents(prevStudents =>
            prevStudents.map(s =>
              s.uid === student.uid ? { ...s, attendancePercentage: dailyPercentage } : s
            )
          );
        });
      }
    }, 30000); // Refresh every 30 seconds

    return () => clearInterval(interval);
  }, [students]);

  // Monitor attendance changes in real-time for instant updates
  useEffect(() => {
    if (!students.length || !todayClasses.length) return;

    console.log('Setting up attendance change listener...');
    const attendanceRef = ref(db, 'attendance');
    const unsubscribe = onValue(attendanceRef, () => {
      console.log('Attendance data changed, refreshing present today count and daily percentages...');
      // Trigger immediate refresh when attendance changes
      loadRealTimeAttendanceData(students);
      // Also update daily attendance percentages for all students
      students.forEach(async (student) => {
        const dailyPercentage = await calculateDailyAttendancePercentage(student);
        setStudents(prevStudents =>
          prevStudents.map(s =>
            s.uid === student.uid ? { ...s, attendancePercentage: dailyPercentage } : s
          )
        );
      });
    });

    return () => unsubscribe();
  }, [students.length, todayClasses.length]);

  // Load global location settings
  useEffect(() => {
    const globalLocationRef = ref(db, 'settings/globalLocation');
    const unsubscribe = onValue(globalLocationRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        setRequiredLocation({
          lat: data.lat,
          lng: data.lng
        });
      }
    });
    return () => unsubscribe();
  }, []);

  const loadTeacherData = () => {
    if (effectiveUid) {
      const teacherRef = ref(db, 'teachers/' + effectiveUid);
      // Use onValue for real-time updates
      onValue(teacherRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          // Check if device ID exists in sessionStorage and merge it
          const sessionDeviceId = sessionStorage.getItem('teacherDeviceId');
          if (sessionDeviceId && !data.deviceId) {
            data.deviceId = sessionDeviceId;
          }
          // Add uid to data
          data.uid = effectiveUid;

          // Load saved room-based Bluetooth devices in real-time
          if (data.roomBluetoothDevices && typeof data.roomBluetoothDevices === 'object') {
            setRoomBluetoothDevices(data.roomBluetoothDevices);
          } else {
            setRoomBluetoothDevices({});
          }

          // Check tap to attend status
          if (data.settings?.tapToAttendEnabled === true) {
            setTapToAttendEnabled(true);
          } else {
            setTapToAttendEnabled(false);
          }

          // Check portrait warning status
          if (data.settings?.portraitWarningEnabled === false) {
            setPortraitWarningEnabled(false);
          } else {
            setPortraitWarningEnabled(true);
          }

          setTeacherData(data);
        } else {
          // If no data in Firebase, try to get from sessionStorage
          const sessionDeviceId = sessionStorage.getItem('teacherDeviceId');
          if (sessionDeviceId) {
            setTeacherData({
              deviceId: sessionDeviceId,
              uid: effectiveUid,
              email: effectiveEmail
            });
          }
        }
      });
    }
  };

  const handleProfileUpdate = (updatedData) => {
    setTeacherData(updatedData);
  };

  const handleStudentUpdate = (updatedStudent) => {
    setStudents(prevStudents =>
      prevStudents.map(student =>
        student.uid === updatedStudent.uid ? { ...student, ...updatedStudent } : student
      )
    );
    setSelectedStudent(prev => prev && prev.uid === updatedStudent.uid ? { ...prev, ...updatedStudent } : prev);
  };

  // Handle student deletion - moves to archived node instead of just marking
  const handleStudentDelete = async (studentUid) => {
    if (!window.confirm('Are you sure you want to archive this student? They will be moved to the Archived Students tab.')) return;
    
    try {
      const studentRef = ref(db, `users/${studentUid}`);
      const snapshot = await get(studentRef);
      
      if (!snapshot.exists()) {
        alert('Student not found in active records.');
        return;
      }

      const studentData = snapshot.val();
      
      // Move to archivedStudents node
      await set(ref(db, `archivedStudents/${studentUid}`), {
        ...studentData,
        archivedAt: new Date().toISOString(),
        archivedBy: effectiveUid || 'teacher'
      });
      
      // Remove from users node
      await remove(studentRef);
      
      // Update local state
      setStudents(prevStudents => prevStudents.filter(student => student.uid !== studentUid));
      setAllStudents(prevStudents => prevStudents.filter(student => student.uid !== studentUid));
      setSelectedStudent(null);
      
      alert('Student moved to archive successfully.');
    } catch (error) {
      console.error('Error archiving student:', error);
      alert('Failed to archive student. Please try again.');
    }
  };

  const handleRestoreStudent = async (studentUid) => {
    if (!window.confirm('Restore this student to active status?')) return;
    
    try {
      const archivedRef = ref(db, `archivedStudents/${studentUid}`);
      const snapshot = await get(archivedRef);
      
      if (!snapshot.exists()) {
        alert('Archived student not found.');
        return;
      }

      const archivedData = snapshot.val();
      const { archivedAt: _archivedAt, archivedBy: _archivedBy, deleted: _deleted, deletedAt: _deletedAt, deletedBy: _deletedBy, ...studentData } = archivedData;
      
      // Move back to users node
      await set(ref(db, `users/${studentUid}`), studentData);
      
      // Remove from archivedStudents node
      await remove(archivedRef);
      
      alert('Student restored successfully.');
    } catch (error) {
      console.error('Error restoring student:', error);
      alert('Failed to restore student. Please try again.');
    }
  };

  const handlePermanentDeleteStudent = async (studentUid) => {
    const confirmation = window.confirm('WARNING: This action is permanent and cannot be undone. Are you sure you want to permanently delete this student from the archive?');
    if (!confirmation) return;

    // Second confirmation for "auth and all" as requested
    const secondConfirmation = window.prompt('Type DELETE to confirm permanent removal:');
    if (secondConfirmation !== 'DELETE') {
      alert('Action cancelled. Confirmation text did not match.');
      return;
    }
    
    try {
      await remove(ref(db, `archivedStudents/${studentUid}`));
      alert('Student permanently deleted from system.');
    } catch (error) {
      console.error('Error permanently deleting student:', error);
      alert('Failed to delete student permanently.');
    }
  };

  // Get teacher's teaching assignments with all parameters (department, year, semester, section)
  const getTeacherTeachingAssignments = useCallback(() => {
    return teachingAssignments;
  }, [teachingAssignments]);

  const loadStudents = () => {
    const studentsRef = ref(db, 'users');
    onValue(studentsRef, (snapshot) => {
      if (snapshot.exists()) {
        const studentsData = snapshot.val();
        const teacherAssignments = getTeacherTeachingAssignments();
        const isTeacherWithAssignments = teacherData?.profile?.shortCode && teacherAssignments.size > 0;
        
        // Collect all UIDs of students in elective classes for this teacher
        const electiveStudentUids = new Set();
        todayClasses.forEach(c => {
          if (c.isElective && c.studentUids) {
            c.studentUids.forEach(uid => electiveStudentUids.add(uid));
          }
        });

        let filteredCount = 0;
        const studentsList = Object.entries(studentsData)
          .filter(([uid, data]) => !data.deleted) // Filter out deleted students
          .map(([uid, data]) => {
          // Check for today's electives for this student
          const today = new Date();
          const todayDay = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
          const studentElectives = data.electiveSubjects?.[todayDay] || null;
          
          return {
            uid,
            ...data,
            todayElectives: studentElectives,
            isAssignedToOtherElective: studentElectives && Object.entries(studentElectives).some(([p, d]) => d.teacher !== teacherData?.profile?.shortCode),
            // We'll calculate daily attendance percentage below
            attendancePercentage: 0, // Placeholder, will be updated
            lastActivity: data.lastActivity || new Date().toISOString(),
            status: data.status || 'active'
          };
        }).filter(student => {
          // Always include students specifically assigned to this teacher's electives
          if (electiveStudentUids.has(student.uid)) return true;

          // If teacher has specific teaching assignments, filter students accordingly
          if (isTeacherWithAssignments) {
            // Helper for normalization
            const normalize = (val) => {
              if (!val) return '';
              const match = String(val).match(/(\d+)/);
              return match ? match[1] : String(val).trim();
            };

            // Normalize student semester
            const rawSemester = String(student.yearSemester || student.semester || '').trim();
            const normalizedSemester = normalize(rawSemester);
            
            // Normalize section (trim whitespace)
            const normalizedSection = (student.section || '').trim();
            
            // Normalize department (trim whitespace)
            const normalizedDepartment = (student.department || '').trim();
            
            // Normalize student year - strictly use yearOfStudy and yearSemester together
            const rawYear = String(student.yearOfStudy || '').trim();
            const normalizedYear = normalize(rawYear);
            
            if (!normalizedSemester || !normalizedSection || !normalizedDepartment) {
              if (normalizedSemester || normalizedSection || normalizedDepartment) {
                console.warn(`Student ${student.fullName || student.uid} filtered out due to incomplete profile:`, {
                  semester: normalizedSemester,
                  section: normalizedSection,
                  department: normalizedDepartment
                });
              }
              filteredCount++;
              return false;
            }
            
            const studentKey = `${normalizedYear}-${normalizedSemester}-${normalizedSection}-${normalizedDepartment}`;
            
            // Flexible matching: Match if studentKey exists OR if a key with same Year-Sem-Section exists
            const yssKey = `${normalizedYear}-${normalizedSemester}-${normalizedSection}`;
            const hasAssignment = Array.from(teacherAssignments).some(assignmentKey => {
              const [aYear, aSem, aSec, aDept] = assignmentKey.split('-');
              const aYss = `${aYear}-${aSem}-${aSec}`;
              
              // If Year-Sem-Section matches, and either departments match or it's a known cross-dept class
              return aYss === yssKey;
            });

            if (!hasAssignment) filteredCount++;
            return hasAssignment;
          }
          
          // If teacher has no specific assignments, show all students (existing behavior)
          return true;
        });
        
        setStudents(studentsList);
        
        // Update individual student daily attendance percentages
        studentsList.forEach(async (student) => {
          const dailyPercentage = await calculateDailyAttendancePercentage(student);
          // Update local state with calculated daily percentage
          setStudents(prevStudents =>
            prevStudents.map(s =>
              s.uid === student.uid ? { ...s, attendancePercentage: dailyPercentage } : s
            )
          );
        });
        
        // Load real attendance data for these students
        loadRealTimeAttendanceData(studentsList);
        
        setAttendanceStats({
          totalStudents: studentsList.length,
          filteredCount,
          presentToday: 0, // Will be updated by loadRealTimeAttendanceData
          absentToday: 0, // Will be updated by loadRealTimeAttendanceData
          averageAttendance: 0 // Will be updated by loadRealTimeAttendanceData
        });
      }
    });
  };

  // Load ALL students from database without any filtering (for View All Students Modal)
  const loadAllStudents = () => {
    const studentsRef = ref(db, 'users');
    onValue(studentsRef, (snapshot) => {
      if (snapshot.exists()) {
        const studentsData = snapshot.val();
        
        const allStudentsList = Object.entries(studentsData)
          .filter(([uid, data]) => !data.deleted) // Filter out deleted students
          .map(([uid, data]) => ({
          uid,
          ...data,
          // We'll calculate daily attendance percentage below
          attendancePercentage: 0, // Placeholder, will be updated
          lastActivity: data.lastActivity || new Date().toISOString(),
          status: data.status || 'active'
        }));
        
        setAllStudents(allStudentsList);
        
        // Update individual student daily attendance percentages
        allStudentsList.forEach(async (student) => {
          const dailyPercentage = await calculateDailyAttendancePercentage(student);
          // Update allStudents state with calculated daily percentage
          setAllStudents(prevStudents =>
            prevStudents.map(s =>
              s.uid === student.uid ? { ...s, attendancePercentage: dailyPercentage } : s
            )
          );
        });
      }
    });
  };

  const loadTodayClasses = () => {
    if (!teacherData?.profile?.shortCode && !effectiveUid) return;

    setLoadingClasses(true);
    const routinesRef = ref(db, 'weeklyRoutines');
    const examRoutinesRef = ref(db, 'examRoutines');
    const eventsRef = ref(db, 'specialEvents');

    // Load Exam Routines
    onValue(examRoutinesRef, (examSnapshot) => {
      const examRoutinesData = examSnapshot.exists() ? examSnapshot.val() : {};
      const todayStr = getLocalDateString();
      const teacherShortCode = teacherData?.profile?.shortCode;
      const examClasses = [];

      Object.entries(examRoutinesData).forEach(([examRoutineId, routine]) => {
        if (routine.date === todayStr) {
          routine.exams.forEach((exam, index) => {
            if (exam.teacher === teacherShortCode) {
              examClasses.push({
                id: `exam-${examRoutineId}-${index}`,
                subject: `EXAM: ${exam.subject}`,
                roomNumber: exam.room || 'TBA',
                startTime: exam.startTime,
                endTime: exam.endTime,
                periodNumber: 'Exam',
                routineId: examRoutineId,
                config: routine.config,
                isExam: true,
                isLab: false
              });
            }
          });
        }
      });

      // Load Weekly Routines
      onValue(routinesRef, (snapshot) => {
      if (snapshot.exists()) {
        const routinesData = snapshot.val();
        const today = new Date();
        const todayDay = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

        const classes = [...examClasses];
        const routineRooms = new Set();
        const allRoutineRoomsSet = new Set();
        const assignmentsSet = new Set();

        // Check if any students in the exam have regular classes that should be overridden
        const examConfigs = examClasses.map(e => ({
          year: String(e.config.year),
          semester: String(e.config.semester),
          section: String(e.config.section),
          course: String(e.config.course)
        }));

        Object.entries(routinesData).forEach(([routineId, routine]) => {
          const config = routine.config || {};
          const isOverriddenByExam = examConfigs.some(ec => 
            String(config.year) === ec.year && 
            String(config.semester) === ec.semester && 
            String(config.section) === ec.section && 
            (!config.course || String(config.course) === ec.course)
          );

          if (isOverriddenByExam) return; // Skip regular routine if there's an exam for this group

          const schedule = routine.schedule || {};
          const periods = routine.periods || [];

          // Collect ALL rooms from ALL routines for the global list
          Object.values(schedule).forEach(daySchedule => {
            if (!daySchedule) return;
            Object.values(daySchedule).forEach(cellData => {
              if (!cellData) return;
              if (cellData.roomNumber && cellData.roomNumber !== 'TBA') {
                allRoutineRoomsSet.add(cellData.roomNumber);
              }
              if (cellData.groupRooms) {
                Object.values(cellData.groupRooms).forEach(rm => {
                  if (rm && rm !== 'TBA') allRoutineRoomsSet.add(rm);
                });
              }
            });
          });

          if (teacherShortCode) {
            // Iterate over all days to find teacher's rooms and assignments
            Object.values(schedule).forEach(daySchedule => {
              if (!daySchedule) return;
              Object.values(daySchedule).forEach(cellData => {
                if (!cellData) return;

                let isTeacherAssigned = false;
                if (cellData.isElective) {
                  // Check new electiveSubjects array format
                  if (cellData.electiveSubjects && Array.isArray(cellData.electiveSubjects)) {
                    cellData.electiveSubjects.forEach(elective => {
                      if (String(elective.teacher || "").trim().toLowerCase() === String(teacherShortCode || "").trim().toLowerCase()) {
                        isTeacherAssigned = true;
                        if (elective.room && elective.room !== 'TBA') routineRooms.add(elective.room);
                      }
                    });
                  }
                  
                  // Check legacy groupTeachers format
                  if (!isTeacherAssigned && cellData.groupTeachers) {
                    Object.entries(cellData.groupTeachers).forEach(([groupKey, groupTeacher]) => {
                      if (String(groupTeacher || "").trim().toLowerCase() === String(teacherShortCode || "").trim().toLowerCase()) {
                        isTeacherAssigned = true;
                        const room = cellData.groupRooms?.[groupKey];
                        if (room && room !== 'TBA') routineRooms.add(room);
                      }
                    });
                  }
                } else if (cellData.isLab && cellData.groupTeachers) {
                  Object.entries(cellData.groupTeachers).forEach(([groupKey, groupTeacher]) => {
                    if (groupTeacher === teacherShortCode) {
                      isTeacherAssigned = true;
                      const room = cellData.groupRooms?.[groupKey];
                      if (room && room !== 'TBA') routineRooms.add(room);
                    }
                  });
                } else if (cellData.teacher === teacherShortCode) {
                  isTeacherAssigned = true;
                  const room = cellData.roomNumber;
                  if (room && room !== 'TBA') routineRooms.add(room);
                }

                if (isTeacherAssigned && routine.config) {
                  const { year, semester, section, department, stream, course } = routine.config;
                  const teacherDepartment = teacherData.profile.department;
                  // Try to find the most likely department field from routine config
                  const classDepartment = stream || course || department || teacherDepartment || 'NO_DEPT';
                  
                  // Normalize for consistency
                  const normalize = (val) => {
                    if (!val) return '';
                    const match = String(val).match(/(\d+)/);
                    return match ? match[1] : String(val).trim();
                  };
                  
                  const normYear = normalize(year);
                  const normSem = normalize(semester);
                  const normSec = String(section || '').trim();
                  const normDept = String(classDepartment || '').trim();
                  
                  // Primary key for matching students (Year-Semester-Section)
                  // Department is included for display but we will match primarily on Y-S-S
                  const key = `${normYear}-${normSem}-${normSec}-${normDept}`;
                  assignmentsSet.add(key);
                  console.log('Added assignment to set:', key);
                }
              });
            });

            // Check if today has classes for this routine
            if (schedule[todayDay]) {
              Object.entries(schedule[todayDay]).forEach(([periodNum, cellData]) => {
                if (!cellData) return;
                
                const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
                if (!periodInfo) return;
                
                if (cellData.isElective) {
                  let found = false;
                  // Check new electiveSubjects array format
                  if (cellData.electiveSubjects && Array.isArray(cellData.electiveSubjects)) {
                    cellData.electiveSubjects.forEach((elective, idx) => {
                      if (String(elective.teacher || "").trim().toLowerCase() === String(teacherShortCode || "").trim().toLowerCase()) {
                        classes.push({
                          id: `${routineId}-${periodNum}-elective-${idx}`,
                          subject: elective.subject,
                          roomNumber: elective.room || 'TBA',
                          groupNumber: 'Elective',
                          startTime: periodInfo.startTime,
                          endTime: periodInfo.endTime,
                          periodNumber: periodInfo.periodNumber,
                          routineId: routineId,
                          config: routine.config,
                          isElective: true,
                          isGroupClass: true // Electives are essentially group-like
                        });
                        found = true;
                      }
                    });
                  }
                  
                  // Check legacy format if not found
                  if (!found && cellData.groupTeachers) {
                    Object.entries(cellData.groupTeachers).forEach(([groupKey, groupTeacher]) => {
                      if (String(groupTeacher || "").trim().toLowerCase() === String(teacherShortCode || "").trim().toLowerCase()) {
                        classes.push({
                          id: `${routineId}-${periodNum}-${groupKey}`,
                          subject: cellData.groupSubjects?.[groupKey] || '',
                          roomNumber: cellData.groupRooms?.[groupKey] || 'TBA',
                          groupNumber: String(groupKey || '').replace('C', ''),
                          startTime: periodInfo.startTime,
                          endTime: periodInfo.endTime,
                          periodNumber: periodInfo.periodNumber,
                          routineId: routineId,
                          config: routine.config,
                          isElective: true,
                          isGroupClass: true
                        });
                        found = true;
                      }
                    });
                  }
                  
                  // Final check for single teacher format
                  if (!found && cellData.teacher && String(cellData.teacher || "").trim().toLowerCase() === String(teacherShortCode || "").trim().toLowerCase() && cellData.subject) {
                    classes.push({
                      id: `${routineId}-${periodNum}`,
                      subject: cellData.subject,
                      roomNumber: cellData.roomNumber || 'TBA',
                      groupNumber: cellData.groupNumber,
                      startTime: periodInfo.startTime,
                      endTime: periodInfo.endTime,
                      periodNumber: periodInfo.periodNumber,
                      routineId: routineId,
                      config: routine.config,
                      isElective: true,
                      isGroupClass: false
                    });
                  }
                } else if (cellData.isLab && cellData.groupTeachers) {
                  Object.entries(cellData.groupTeachers).forEach(([groupKey, groupTeacher]) => {
                    if (groupTeacher === teacherShortCode) {
                      classes.push({
                        id: `${routineId}-${periodNum}-${groupKey}`,
                        subject: cellData.groupSubjects?.[groupKey] || '',
                        roomNumber: cellData.groupRooms?.[groupKey] || 'TBA',
                        labNumber: cellData.labNumber,
                        groupNumber: String(groupKey || '').replace('C', ''),
                        startTime: periodInfo.startTime,
                        endTime: periodInfo.endTime,
                        periodNumber: periodInfo.periodNumber,
                        routineId: routineId,
                        config: routine.config,
                        isLab: true,
                        isGroupClass: true
                      });
                    }
                  });
                } else if (cellData.teacher === teacherShortCode && cellData.subject) {
                  classes.push({
                    id: `${routineId}-${periodNum}`,
                    subject: cellData.subject,
                    roomNumber: cellData.roomNumber || 'TBA',
                    labNumber: cellData.labNumber,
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
          }
        });

        classes.sort((a, b) => a.startTime.localeCompare(b.startTime));
        setTodayClasses(classes);
        setTeachingAssignments(assignmentsSet);
        setRoutineRooms(routineRooms);
        setAllRoutineRooms(allRoutineRoomsSet);
      } else {
        setTodayClasses([]);
        setTeachingAssignments(new Set());
        setRoutineRooms(new Set());
        setAllRoutineRooms(new Set());
      }
      setLoadingClasses(false);
    });
    });

    // Load Special Events
    onValue(eventsRef, (snapshot) => {
      if (snapshot.exists()) {
        const eventsData = snapshot.val();
        const todayStr = getLocalDateString();
        const events = [];
        const rooms = new Set();
        const allEventRoomsSet = new Set();

        Object.entries(eventsData).forEach(([eventId, event]) => {
          // Collect ALL event rooms for the global list (if event is for today or future)
          // Actually, let's stick to today's events or any configured event venue
          if (event.venue && event.venue !== 'TBA') {
            allEventRoomsSet.add(event.venue);
          }

          // Check if event is for today
          if (event.date === todayStr) {
            // Check if teacher is creator or collaborator
            const isCreator = event.createdBy === effectiveUid;
            const isCollaborator = event.collaborators && event.collaborators.includes(effectiveUid);

            if (isCreator || isCollaborator) {
              events.push({
                id: eventId,
                subject: event.title,
                description: event.description,
                roomNumber: event.venue || 'TBA',
                startTime: event.startTime,
                endTime: event.endTime,
                periodNumber: 'Event',
                isEvent: true,
                invitedGroups: event.invitedGroups || [],
                invitedStudents: event.invitedStudents || [],
                config: {
                  year: 'Special',
                  semester: 'Event',
                  section: 'All'
                }
              });
              if (event.venue && event.venue !== 'TBA') {
                rooms.add(event.venue);
              }
            }
          }
        });

        events.sort((a, b) => a.startTime.localeCompare(b.startTime));
        setTodayEvents(events);
        setEventRooms(rooms);
        // We can merge allEventRooms into allRoutineRooms or handle it separately
        setAllRoutineRooms(prev => {
          const newSet = new Set(prev);
          allEventRoomsSet.forEach(r => newSet.add(r));
          return newSet;
        });
      } else {
        setTodayEvents([]);
        setEventRooms(new Set());
      }
    });

    // Load Elective Classes
    const teacherShortCode = teacherData?.profile?.shortCode;
    if (teacherShortCode) {
      const today = new Date();
      const todayDay = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
      const electivesRef = ref(db, `teacherElectiveAssignments/${teacherShortCode}/${todayDay}`);
      
      onValue(electivesRef, (snapshot) => {
        if (snapshot.exists()) {
          const electivesData = snapshot.val(); // { period: { uid: data } }
          const electiveClasses = [];
          
          Object.entries(electivesData).forEach(([periodNum, studentsData]) => {
            // Get data from the first student to get class details (subject, room)
            const firstStudentUid = Object.keys(studentsData)[0];
            const classData = studentsData[firstStudentUid];
            
            // Find period info from any routine or use default
            // In a real app, we might want a global periods config
            const startTime = `${8 + parseInt(periodNum)}:00`; // Dummy start time
            const endTime = `${9 + parseInt(periodNum)}:00`;   // Dummy end time
            
            electiveClasses.push({
              id: `elective-${teacherShortCode}-${todayDay}-${periodNum}`,
              subject: classData.subject,
              roomNumber: classData.roomNumber || 'TBA',
              startTime: classData.startTime || startTime, // We should probably store these
              endTime: classData.endTime || endTime,
              periodNumber: parseInt(periodNum),
              isElective: true,
              studentUids: Object.keys(studentsData),
              config: {
                year: 'Elective',
                semester: 'Subject',
                section: 'Multiple'
              }
            });
          });

          // Merge with todayClasses
          setTodayClasses(prev => {
            const nonElective = prev.filter(c => !c.isElective);
            const combined = [...nonElective, ...electiveClasses];
            return combined.sort((a, b) => a.startTime.localeCompare(b.startTime));
          });
        }
      });
    }
  };

  // Load real-time attendance data for present today, average attendance, and recent activities
  const loadRealTimeAttendanceData = async (studentsList) => {
    const wasLoading = loadingAttendanceData;
    setLoadingAttendanceData(true);
    
    try {
      // Calculate present today from active attendance sessions
      const presentTodayCount = await calculatePresentToday(studentsList);

      // Calculate absent today from attendance records
      const absentTodayCount = await calculateAbsentToday(studentsList);

      // Calculate average attendance from historical data
      const averageAttendance = await calculateAverageAttendance(studentsList);

      // Load recent activities
      const recentActivities = await loadRecentActivities(studentsList);

      setRealTimeAttendance({
        presentToday: presentTodayCount,
        absentToday: absentTodayCount,
        averageAttendance: averageAttendance,
        recentActivities: recentActivities
      });

      // Update attendance stats
      setAttendanceStats(prev => ({
        ...prev,
        presentToday: presentTodayCount,
        absentToday: absentTodayCount,
        averageAttendance: averageAttendance
      }));
      
      // Update last attendance update timestamp if we have new data
      if (!wasLoading || presentTodayCount !== realTimeAttendance.presentToday) {
        setLastAttendanceUpdate(new Date());
        console.log('Attendance data updated:', {
          presentToday: presentTodayCount,
          previousPresentToday: realTimeAttendance.presentToday,
          change: presentTodayCount - realTimeAttendance.presentToday
        });
      }
      
    } catch (error) {
      console.error('Error loading real-time attendance data:', error);
    } finally {
      setLoadingAttendanceData(false);
    }
  };

  // Calculate present today count from attendance records
  const calculatePresentToday = async (studentsList) => {
    if (!studentsList.length) return 0;

    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
    const presentStudents = new Set();

    console.log('Calculating present today for students:', studentsList.length);
    console.log('Today range:', todayStart.toISOString(), 'to', todayEnd.toISOString());

    // Fetch all attendance data
    const attendanceRef = ref(db, `attendance`);
    const attendanceSnap = await get(attendanceRef);

    if (attendanceSnap.exists()) {
      const attendanceData = attendanceSnap.val();

      // Check each student's attendance records
      for (const student of studentsList) {
        const studentAttendance = attendanceData[student.uid];
        if (!studentAttendance) continue;

        // Convert to array if it's an object
        const attendanceArray = Array.isArray(studentAttendance)
          ? studentAttendance
          : Object.values(studentAttendance);

        // Check if student has any present record today
        const hasPresentToday = attendanceArray.some(record => {
          const recordDate = new Date(record.timestamp);
          const isToday = recordDate >= todayStart && recordDate < todayEnd;
          const isPresent = record.status === 'present' || record.status === 'P';

          console.log(`Student ${student.fullName} record:`, {
            recordTimestamp: record.timestamp,
            recordDate: recordDate.toISOString(),
            isToday,
            isPresent,
            status: record.status
          });

          return isToday && isPresent;
        });

        if (hasPresentToday) {
          presentStudents.add(student.uid);
        }
      }
    }

    const presentCount = presentStudents.size;
    console.log(`Total unique students present today: ${presentCount}`);
    return presentCount;
  };

  // Calculate absent today count from attendance records
  const calculateAbsentToday = async (studentsList) => {
    if (!studentsList.length) return 0;

    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
    const absentStudents = new Set();

    console.log('Calculating absent today for students:', studentsList.length);
    console.log('Today range:', todayStart.toISOString(), 'to', todayEnd.toISOString());

    // Fetch all attendance data
    const attendanceRef = ref(db, `attendance`);
    const attendanceSnap = await get(attendanceRef);

    if (attendanceSnap.exists()) {
      const attendanceData = attendanceSnap.val();

      // Check each student's attendance records
      for (const student of studentsList) {
        const studentAttendance = attendanceData[student.uid];
        if (!studentAttendance) continue;

        // Convert to array if it's an object
        const attendanceArray = Array.isArray(studentAttendance)
          ? studentAttendance
          : Object.values(studentAttendance);

        let hasPresentToday = false;
        let hasAbsentToday = false;

        // Check today's records for this student
        for (const record of attendanceArray) {
          const recordDate = new Date(record.timestamp);
          const isToday = recordDate >= todayStart && recordDate < todayEnd;

          if (isToday) {
            const isPresent = record.status === 'present' || record.status === 'P';
            const isAbsent = record.status === 'absent' || record.status === 'A';

            if (isPresent) hasPresentToday = true;
            if (isAbsent) hasAbsentToday = true;
          }
        }

        // Count as absent only if they have absent records but no present records today
        if (hasAbsentToday && !hasPresentToday) {
          absentStudents.add(student.uid);
        }

        console.log(`Student ${student.fullName}: hasPresentToday=${hasPresentToday}, hasAbsentToday=${hasAbsentToday}, counted as absent=${hasAbsentToday && !hasPresentToday}`);
      }
    }

    const absentCount = absentStudents.size;
    console.log(`Total unique students absent today: ${absentCount}`);
    return absentCount;
  };

  // Calculate daily attendance percentage for a student (classes attended today / classes scheduled today)
  const handleDownloadTodayReport = async () => {
    if (students.length === 0) {
      alert("No students found to generate report.");
      return;
    }

    setIsGeneratingReport(true);
    setReportProgress(5);
    setReportStatus("Initializing today's report engine...");
    
    try {
      await new Promise(resolve => setTimeout(resolve, 800));

      const today = new Date();
      const dateStr = today.toLocaleDateString('en-GB'); // DD/MM/YYYY
      const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
      
      // 1. Sort students
      const sortedStudents = [...students].sort((a, b) => {
        const rollA = parseInt(a.rollNo || 0);
        const rollB = parseInt(b.rollNo || 0);
        return rollA - rollB;
      });

      setReportStatus(`Fetching schedules and attendance for ${sortedStudents.length} students...`);
      setReportProgress(10);

      // 2. Data structures
      const studentAttendanceMap = {};
      const studentScheduleMap = {};
      const allPeriods = new Set();

      for (let i = 0; i < sortedStudents.length; i++) {
        const student = sortedStudents[i];
        
        if (i % 5 === 0 || i === sortedStudents.length - 1) {
          const progress = 10 + Math.round((i / sortedStudents.length) * 70);
          setReportProgress(progress);
          setReportStatus(`Processing: ${student.fullName || student.name || 'Student'} (${i + 1}/${sortedStudents.length})...`);
          await new Promise(resolve => setTimeout(resolve, 10));
        }

        // Get student's schedule
        const studentSchedule = await getStudentTodaySchedule(student);
        studentScheduleMap[student.uid] = studentSchedule;
        
        // Register periods from schedule
        studentSchedule.forEach(session => {
          if (session.periodNumber) allPeriods.add(session.periodNumber);
        });

        // Get attendance records
        const attendanceRef = ref(db, `attendance/${student.uid}`);
        const snapshot = await get(attendanceRef);
        
        studentAttendanceMap[student.uid] = {};
        
        if (snapshot.exists()) {
          const data = snapshot.val();
          const attendanceArray = Array.isArray(data) ? data : Object.values(data);
          
          attendanceArray.forEach(record => {
            const recordDate = new Date(record.timestamp);
            if (recordDate >= todayStart && recordDate < todayEnd) {
              const period = record.periodNumber || record.period || 'Unknown';
              // 1 for present, 0 for absent
              const status = (record.status === 'present' || record.status === 'P') ? 1 : 0;
              studentAttendanceMap[student.uid][period] = status;
              if (period !== 'Unknown') allPeriods.add(period);
            }
          });
        }
      }

      setReportStatus('Formatting Excel register style...');
      setReportProgress(85);

      const sortedPeriods = Array.from(allPeriods).sort((a, b) => {
        const numA = parseInt(a) || 0;
        const numB = parseInt(b) || 0;
        return numA - numB;
      });

      const firstStudent = sortedStudents[0] || {};
      const dept = firstStudent.department || 'N/A';
      const sec = firstStudent.section || 'N/A';
      const batch = firstStudent.batch || firstStudent.year || 'N/A';

      const rows = [];
      rows.push([]); // Spacer row

      // Title Row
      const title = `Attendance Register (Today) - ${dateStr} - Dept of ${dept} Sec ${sec} (${batch})`;
      const titleRow = [null, title, null, null, null, null];
      rows.push(titleRow);

      // Header Row
      const headerRow = [
        'Enrollment Number', 'Course', 'Degree', 'Name', 'Sec', 'CollegeNo.'
      ];
      
      // Add columns for today's date and periods
      titleRow.push(dateStr);
      headerRow.push('Total Present');
      
      sortedPeriods.forEach(p => {
        titleRow.push(null);
        headerRow.push(`${p}${isNaN(p) ? '' : (p == 1 ? 'st' : p == 2 ? 'nd' : p == 3 ? 'rd' : 'th')} Period`);
      });

      rows.push(headerRow);

      // Add Student Data Rows
      sortedStudents.forEach(student => {
        const studentRow = [
          student.enrollmentNo || student.enrollmentNumber || 'N/A',
          student.department || 'N/A',
          student.course || 'B.Tech',
          (student.fullName || student.name || 'Unknown').toUpperCase(),
          student.section || 'N/A',
          student.rollNo || 'N/A'
        ];

        let dayPresent = 0;
        const periodValues = sortedPeriods.map(p => {
          const status = studentAttendanceMap[student.uid][p];
          if (status !== undefined) {
            if (status === 1) dayPresent++;
            return status === 1 ? 'P' : 'A';
          }
          
          // Check if it was scheduled for this student
          const isScheduled = studentScheduleMap[student.uid].some(s => s.periodNumber === p);
          if (isScheduled) return 'A'; // Scheduled but no record = Absent
          
          return '-'; // Not scheduled/off-period
        });

        studentRow.push(dayPresent);
        studentRow.push(...periodValues);
        rows.push(studentRow);
      });

      const worksheet = XLSX.utils.aoa_to_sheet(rows);
      
      // Apply Merges (Register format style)
      const dateBlockSize = 1 + sortedPeriods.length;
      worksheet['!merges'] = [
        { s: { r: 1, c: 1 }, e: { r: 1, c: 5 } }, // Title Part
        { s: { r: 1, c: 6 }, e: { r: 1, c: 6 + dateBlockSize - 1 } } // Date/Period block title
      ];

      // Set column widths
      const colWidths = [
        { wch: 22 }, { wch: 12 }, { wch: 12 }, { wch: 30 }, { wch: 8 }, { wch: 15 }
      ];
      for (let i = 6; i < headerRow.length; i++) {
        colWidths.push({ wch: 12 });
      }
      worksheet['!cols'] = colWidths;

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Today's Attendance");

      setReportProgress(95);
      setReportStatus('Finalizing workbook...');
      await new Promise(resolve => setTimeout(resolve, 400));

      const fileName = `Daily_Attendance_${dept}_${sec}_${today.toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(workbook, fileName);

      setReportStatus('Success! Download started.');
      setReportProgress(100);
      
      setTimeout(() => setIsGeneratingReport(false), 1500);

    } catch (error) {
      console.error("Error generating today's report:", error);
      alert("Failed to generate report. Please try again.");
      setIsGeneratingReport(false);
    }
  };

  const calculateDailyAttendancePercentage = async (student) => {
    try {
      // Get today's date range
      const today = new Date();
      const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

      // Get student's scheduled classes for today
      const studentSchedule = await getStudentTodaySchedule(student);
      const scheduledClassesCount = studentSchedule.length;

      if (scheduledClassesCount === 0) {
        return 0; // No classes scheduled today
      }

      // Get attendance records for today
      const attendanceRef = ref(db, `attendance/${student.uid}`);
      const attendanceSnap = await get(attendanceRef);

      let attendedClassesCount = 0;

      if (attendanceSnap.exists()) {
        const attendanceData = attendanceSnap.val();
        const attendanceArray = Array.isArray(attendanceData)
          ? attendanceData
          : Object.values(attendanceData);

        // Count classes attended today
        attendedClassesCount = attendanceArray.filter(record => {
          const recordDate = new Date(record.timestamp);
          const isToday = recordDate >= todayStart && recordDate < todayEnd;
          const isPresent = record.status === 'present' || record.status === 'P';
          return isToday && isPresent;
        }).length;
      }

      const dailyPercentage = Math.round((attendedClassesCount / scheduledClassesCount) * 100);
      console.log(`Daily attendance for ${student.fullName}: ${attendedClassesCount}/${scheduledClassesCount} = ${dailyPercentage}%`);
      return dailyPercentage;
    } catch (error) {
      console.error(`Error calculating daily attendance for student ${student.uid}:`, error);
      return 0;
    }
  };

  // Get student's schedule for today
  const getStudentTodaySchedule = async (student) => {
    try {
      // Get today's day
      const today = new Date();
      const todayDay = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

      // Get weekly routines
      const routinesRef = ref(db, 'weeklyRoutines');
      const routinesSnap = await get(routinesRef);

      if (!routinesSnap.exists()) return [];

      const routinesData = routinesSnap.val();
      let studentSchedule = [];

      Object.entries(routinesData).forEach(([routineId, routine]) => {
        const schedule = routine.schedule || {};
        const periods = routine.periods || [];

        // Check if today has classes for this routine
        if (schedule[todayDay]) {
          Object.entries(schedule[todayDay]).forEach(([periodNum, cellData]) => {
            if (!cellData) return;
            
            // Check if this class is for the student's semester/section
            const rawSemester = String(student.yearSemester || student.semester || '').trim();
            let normalizedSemester = rawSemester;

            // Extract just the number from formats like "5th Semester", "5 Semester", "5th"
            if (rawSemester.toLowerCase().includes('semester')) {
              const match = rawSemester.match(/(\d+)/);
              if (match) {
                normalizedSemester = match[1];
              }
            }

            const normalizedSection = (student.section || '').trim();

            if (normalizedSemester && normalizedSection) {
              const studentKey = `${normalizedSemester}-${normalizedSection}`;
              const classKey = `${routine.config?.semester || ''}-${routine.config?.section || ''}`;

              if (studentKey === classKey) {
                const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
                if (!periodInfo) return;
                
                // Handle lab classes with groups
                if (cellData.isLab && cellData.groupSubjects && student.group) {
                  // Handle both "C2" and "2" formats for group number
                  const normalizedGroup = student.group.startsWith('C') ? student.group : `C${student.group}`;
                  const subject = cellData.groupSubjects[normalizedGroup];
                  
                  if (subject) {
                    studentSchedule.push({
                      id: `${routineId}-${periodNum}`,
                      subject: subject,
                      startTime: periodInfo.startTime,
                      endTime: periodInfo.endTime,
                      periodNumber: periodInfo.periodNumber,
                      routineId: routineId,
                      config: routine.config,
                      isLab: true,
                      groupNumber: student.group
                    });
                  }
                } else if (cellData.subject) {
                  // Regular (non-lab) class
                  studentSchedule.push({
                    id: `${routineId}-${periodNum}`,
                    subject: cellData.subject,
                    startTime: periodInfo.startTime,
                    endTime: periodInfo.endTime,
                    periodNumber: periodInfo.periodNumber,
                    routineId: routineId,
                    config: routine.config,
                    isLab: false
                  });
                }
              }
            }
          });
        }
      });

      // Fetch special events
      const eventsRef = ref(db, 'specialEvents');
      const eventsSnap = await get(eventsRef);
      let todaySpecialEvents = [];
      
      if (eventsSnap.exists()) {
        const eventsData = eventsSnap.val();
        const todayStr = getLocalDateString();
        
        Object.entries(eventsData).forEach(([eventId, event]) => {
          if (event.date === todayStr) {
            const normalizedStudentGroup = student.group ? (student.group.startsWith('C') ? student.group : `C${student.group}`) : '';
            const isInvited = (event.invitedStudents && event.invitedStudents.includes(student.uid || student.id)) ||
                             (event.invitedGroups && event.invitedGroups.some(g => {
                               const normalizedG = g.startsWith('C') ? g : `C${g}`;
                               return normalizedG === normalizedStudentGroup || g === student.section;
                             }));
            
            if (isInvited) {
              todaySpecialEvents.push({ ...event, id: eventId });
            }
          }
        });
      }

      // Apply replacement and prepending logic
      let extraSlots = [];
      if (todaySpecialEvents.length > 0) {
        studentSchedule.sort((a, b) => a.startTime.localeCompare(b.startTime));
        
        todaySpecialEvents.forEach(event => {
          if (studentSchedule.length > 0 && event.startTime < studentSchedule[0].startTime) {
            extraSlots.push({
              id: `${event.id}-pre`,
              subject: event.title,
              startTime: event.startTime,
              endTime: studentSchedule[0].startTime,
              isSpecialEvent: true,
              isPrepended: true,
              location: event.venue
            });
          } else if (studentSchedule.length === 0) {
             extraSlots.push({
                id: event.id,
                subject: event.title,
                startTime: event.startTime,
                endTime: event.endTime,
                isSpecialEvent: true,
                location: event.venue
             });
          }
        });

        studentSchedule = studentSchedule.map(period => {
          const overlappingEvent = todaySpecialEvents.find(event => 
            period.startTime < event.endTime && period.endTime > event.startTime
          );
          if (overlappingEvent) {
            return {
              ...period,
              subject: overlappingEvent.title,
              isSpecialEvent: true,
              originalSubject: period.subject,
              location: overlappingEvent.venue || period.location
            };
          }
          return period;
        });
      }

      // Combine and sort
      const finalSchedule = [...studentSchedule, ...extraSlots];
      finalSchedule.sort((a, b) => a.startTime.localeCompare(b.startTime));
      return finalSchedule;
    } catch (error) {
      console.error(`Error getting schedule for student ${student.uid}:`, error);
      return [];
    }
  };

  // Calculate individual student attendance percentage and update database (keeping for backward compatibility)
  const calculateAndUpdateStudentAttendancePercentage = async (student) => {
    try {
      const attendanceRef = ref(db, `attendance/${student.uid}`);
      const attendanceSnap = await get(attendanceRef);

      let attendancePercentage = 0;

      if (attendanceSnap.exists()) {
        const attendanceData = attendanceSnap.val();
        const attendanceArray = Array.isArray(attendanceData)
          ? attendanceData
          : Object.values(attendanceData);

        if (attendanceArray.length > 0) {
          const presentCount = attendanceArray.filter(record =>
            record.status === 'present' || record.status === 'P'
          ).length;
          attendancePercentage = Math.round((presentCount / attendanceArray.length) * 100);
        }
      }

      // Update the student's attendance percentage in the database
      if (attendancePercentage !== (student.attendancePercentage || 0)) {
        const userRef = ref(db, `users/${student.uid}`);
        await update(userRef, { attendancePercentage });
        console.log(`Updated attendance percentage for ${student.fullName}: ${attendancePercentage}%`);
      }

      return attendancePercentage;
    } catch (error) {
      console.error(`Error calculating attendance for student ${student.uid}:`, error);
      return student.attendancePercentage || 0;
    }
  };

  // Calculate average attendance from historical data (last 30 days)
  const calculateAverageAttendance = async (studentsList) => {
    if (!studentsList.length) return 0;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    let totalAttendance = 0;
    let validStudentsCount = 0;

    for (const student of studentsList) {
      try {
        const attendanceRef = ref(db, `attendance/${student.uid}`);
        const attendanceSnap = await get(attendanceRef);

        let attendancePercentage = 0; // Default to 0% for students with no records

        if (attendanceSnap.exists()) {
          const attendanceData = attendanceSnap.val();
          const attendanceArray = Array.isArray(attendanceData)
            ? attendanceData
            : Object.values(attendanceData);

          // Filter records from last 30 days
          const recentRecords = attendanceArray.filter(record => {
            const recordDate = new Date(record.timestamp);
            return recordDate >= thirtyDaysAgo;
          });

          if (recentRecords.length > 0) {
            const presentCount = recentRecords.filter(record => 
              record.status === 'present' || record.status === 'P'
            ).length;
            attendancePercentage = Math.round((presentCount / recentRecords.length) * 100);
          } else if (attendanceArray.length > 0) {
            // If no recent records but there are historical records, calculate from all available data
            const presentCount = attendanceArray.filter(record => 
              record.status === 'present' || record.status === 'P'
            ).length;
            attendancePercentage = Math.round((presentCount / attendanceArray.length) * 100);
          }
          // If no recent records, attendancePercentage remains 0
        }
        // If no attendance data at all, attendancePercentage is 0

        totalAttendance += attendancePercentage;
        validStudentsCount++;
      } catch (error) {
        console.error(`Error calculating attendance for student ${student.uid}:`, error);
        // On error, count as 0% attendance
        totalAttendance += 0;
        validStudentsCount++;
      }
    }

    // Only calculate average if we have valid data
    return validStudentsCount > 0 ? Math.round(totalAttendance / validStudentsCount) : 0;
  };

  // Load recent activities from attendance logs and teacher activities
  const loadRecentActivities = async (studentsList) => {
    const activities = [];
    const today = new Date().toDateString();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayString = yesterday.toDateString();

    // Get recent activities from attendance records
    for (const student of studentsList.slice(0, 20)) { // Limit to first 20 students for performance
      try {
        const attendanceRef = ref(db, `attendance/${student.uid}`);
        const attendanceSnap = await get(attendanceRef);

        if (attendanceSnap.exists()) {
          const attendanceData = attendanceSnap.val();
          const attendanceEntries = Array.isArray(attendanceData)
            ? attendanceData.map((record, index) => [index.toString(), record])
            : Object.entries(attendanceData);

          // Get records from today and yesterday
          const recentRecords = attendanceEntries
            .filter(([, record]) => {
              const recordDate = new Date(record.timestamp).toDateString();
              return recordDate === today || recordDate === yesterdayString;
            })
            .sort((a, b) => new Date(b[1].timestamp) - new Date(a[1].timestamp))
            .slice(0, 3); // Get max 3 recent records per student

          recentRecords.forEach(([id, record]) => {
            const recordDate = new Date(record.timestamp);
            const timeDiff = Math.floor((new Date() - recordDate) / (1000 * 60)); // minutes

            let timeAgo;
            if (timeDiff < 60) {
              timeAgo = `${timeDiff} mins ago`;
            } else if (timeDiff < 1440) { // less than 24 hours
              timeAgo = `${Math.floor(timeDiff / 60)} hours ago`;
            } else {
              timeAgo = `${Math.floor(timeDiff / 1440)} days ago`;
            }

            activities.push({
              student: student.fullName || 'Unknown Student',
              uid: student.uid,
              recordKey: id,
              type: 'attendance',
              action: record.status === 'present' ? 'Marked Present' : 'Marked Absent',
              time: timeAgo,
              status: record.status === 'present' ? 'present' : 'absent',
              timestamp: record.timestamp
            });
          });
        }
      } catch (error) {
        console.error(`Error loading activities for student ${student.uid}:`, error);
      }
    }

    // Get recent teacher activities (login/logout)
    try {
      const activitiesRef = ref(db, 'activities');
      const activitiesSnap = await get(activitiesRef);

      if (activitiesSnap.exists()) {
        const allActivities = activitiesSnap.val();
        const activitiesEntries = Array.isArray(allActivities)
          ? allActivities.map((activity, index) => [index.toString(), activity])
          : Object.entries(allActivities);

        // Filter for teacher authentication activities from today and yesterday
        const recentTeacherActivities = activitiesEntries
          .filter(([, activity]) => {
            const activityDate = new Date(activity.timestamp).toDateString();
            return (activityDate === today || activityDate === yesterdayString) &&
                   activity.type === 'authentication' &&
                   activity.userType === 'teacher' &&
                   activity.userUid === effectiveUid;
          })
          .sort((a, b) => new Date(b[1].timestamp) - new Date(a[1].timestamp))
          .slice(0, 5); // Get max 5 recent teacher activities

        recentTeacherActivities.forEach(([id, activity]) => {
          const activityDate = new Date(activity.timestamp);
          const timeDiff = Math.floor((new Date() - activityDate) / (1000 * 60)); // minutes

          let timeAgo;
          if (timeDiff < 60) {
            timeAgo = `${timeDiff} mins ago`;
          } else if (timeDiff < 1440) { // less than 24 hours
            timeAgo = `${Math.floor(timeDiff / 60)} hours ago`;
          } else {
            timeAgo = `${Math.floor(timeDiff / 1440)} days ago`;
          }

          activities.push({
            student: 'Teacher',
            uid: effectiveUid,
            recordKey: id,
            type: 'activity',
            action: activity.subType === 'login' ? 'Logged In' : 'Logged Out',
            time: timeAgo,
            status: activity.subType === 'login' ? 'login' : 'logout',
            timestamp: activity.timestamp
          });
        });
      }
    } catch (error) {
      console.error('Error loading teacher activities:', error);
    }

    // Sort by timestamp and return latest 10 activities
    return activities
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 10);
  };

  const deleteActivity = async (activity) => {
    if (!window.confirm('Are you sure you want to delete this activity record?')) return;

    try {
      if (activity.type === 'attendance') {
        const recordRef = ref(db, `attendance/${activity.uid}/${activity.recordKey}`);
        await remove(recordRef);
      } else {
        const activityRef = ref(db, `activities/${activity.recordKey}`);
        await remove(activityRef);
      }
      
      // Refresh activities
      loadRealTimeAttendanceData(students);
    } catch (error) {
      console.error('Error deleting activity:', error);
      alert('Failed to delete activity record');
    }
  };

  // Helper function to find all routine periods that overlap with a special event
  const getStudentPeriodsForEvent = (student, routinesData, eventData) => {
    try {
      if (!eventData.startTime || !eventData.endTime) return [];

      // Normalize student semester
      const rawSemester = String(student.yearSemester || student.semester || '').trim();
      let studentSemester = rawSemester;
      if (rawSemester.toLowerCase().includes('semester')) {
        const match = rawSemester.match(/(\d+)/);
        if (match) studentSemester = match[1];
      }
      const studentSection = (student.section || '').trim();

      // Find the routine that matches this student's config
      const matchingRoutine = Object.values(routinesData).find(r => {
        return r.config && 
               String(r.config.semester) === String(studentSemester) && 
               String(r.config.section) === String(studentSection);
      });

      if (matchingRoutine && matchingRoutine.periods) {
        const [esH, esM] = eventData.startTime.split(':').map(Number);
        const [eeH, eeM] = eventData.endTime.split(':').map(Number);
        const esTotal = esH * 60 + esM;
        const eeTotal = eeH * 60 + eeM;

        return matchingRoutine.periods.filter(p => {
          if (!p.startTime || !p.endTime) return false;
          const [sH, sM] = p.startTime.split(':').map(Number);
          const [eH, eM] = p.endTime.split(':').map(Number);
          const sTotal = sH * 60 + sM;
          const eTotal = eH * 60 + eM;
          
          // Overlap logic: period starts before event ends AND period ends after event starts
          return sTotal < eeTotal && eTotal > esTotal;
        }).map(p => ({
          startTime: p.startTime,
          endTime: p.endTime,
          periodNumber: p.periodNumber
        }));
      }
    } catch (error) {
      console.error('Error in getStudentPeriodsForEvent:', error);
    }
    return [];
  };

  // Mark students as absent if they haven't marked attendance for the class
  const markAbsentStudentsForClass = async (classData) => {
    try {
      console.log('Marking absent students for class:', classData);

      setBulkProgress({
        current: 0,
        total: 0,
        title: 'Closing Attendance Session',
        subtitle: 'Preparing to sync attendance records...',
        isVisible: true
      });

      // Get today's date range
      const today = new Date();
      const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

      // Get all students and routines
      const [studentsSnap, routinesSnap] = await Promise.all([
        get(ref(db, 'users')),
        get(ref(db, 'weeklyRoutines'))
      ]);

      if (!studentsSnap.exists()) {
        setBulkProgress(prev => ({ ...prev, isVisible: false }));
        return;
      }
      const allStudents = studentsSnap.val();
      const routinesData = routinesSnap.exists() ? routinesSnap.val() : {};

      // Filter students for this class based on semester/section
      const classSemester = classData.config?.semester;
      const classSection = classData.config?.section;

      if (!classData.isEvent && (!classSemester || !classSection)) {
        console.log('No semester/section config for class, skipping absent marking');
        setBulkProgress(prev => ({ ...prev, isVisible: false }));
        return;
      }

      const classStudents = Object.entries(allStudents).filter(([uid, student]) => {
        // Handle special events
        if (classData.isEvent) {
          // Check if student is explicitly invited
          if (classData.invitedStudents && classData.invitedStudents.includes(uid)) {
            return true;
          }
          // Check if student's group or section matches invited groups
          if (classData.invitedGroups && classData.invitedGroups.length > 0) {
            const normalizedStudentGroup = student.group ? (student.group.startsWith('C') ? student.group : `C${student.group}`) : '';
            const matchesGroup = classData.invitedGroups.some(g => {
              const normalizedInvitedGroup = g.startsWith('C') ? g : `C${g}`;
              return normalizedInvitedGroup === normalizedStudentGroup;
            });
            
            if (matchesGroup || classData.invitedGroups.includes(student.section)) {
              return true;
            }
          }
          return false;
        }

        // Normalize student semester
        const rawSemester = String(student.yearSemester || student.semester || '').trim();
        let normalizedSemester = rawSemester;
        if (rawSemester.toLowerCase().includes('semester')) {
          const match = rawSemester.match(/(\d+)/);
          if (match) normalizedSemester = match[1];
        }

        // Normalize section
        const normalizedSection = (student.section || '').trim();

        // Check semester and section match
        if (normalizedSemester !== classSemester || normalizedSection !== classSection) {
          return false;
        }

        // For lab classes with groups
        if (classData.isGroupClass && classData.groupNumber && classData.groupNumber !== 'Elective') {
          const normalizedClassGroup = classData.groupNumber.startsWith('C') ? classData.groupNumber : `C${classData.groupNumber}`;
          const normalizedStudentGroup = (student.group || '').startsWith('C') ? (student.group || '') : `C${student.group || ''}`;
          return normalizedStudentGroup === normalizedClassGroup;
        }

        // For elective classes
        if (classData.isElective) {
          const studentElectiveData = student.electiveSubject;
          if (!studentElectiveData) return false;

          let studentElectiveList = [];
          if (studentElectiveData.electives && Array.isArray(studentElectiveData.electives)) {
            studentElectiveList = studentElectiveData.electives.map(e => String(e.subject || "").trim().toLowerCase());
          } else if (studentElectiveData.subject) {
            studentElectiveList = [String(studentElectiveData.subject || "").trim().toLowerCase()];
          }

          const classSubject = String(classData.subject || "").trim().toLowerCase();
          return studentElectiveList.includes(classSubject);
        }

        return true;
      });

      console.log(`Found ${classStudents.length} students for class ${classSemester}-${classSection}`);

      setBulkProgress(prev => ({
        ...prev,
        total: classStudents.length,
        subtitle: `Syncing attendance for ${classStudents.length} students...`
      }));

      // Check each student's attendance for today
      let processedCount = 0;
      for (const [studentUid, student] of classStudents) {
        processedCount++;
        if (processedCount % 5 === 0 || processedCount === classStudents.length) {
          setBulkProgress(prev => ({
            ...prev,
            current: processedCount,
            subtitle: `Processed ${processedCount} of ${classStudents.length} students...`
          }));
        }
        // For special events, determine all relevant periods based on this student's specific routine
        let periodsToMark = [];
        
        if (classData.isEvent) {
          periodsToMark = getStudentPeriodsForEvent(student, routinesData, classData);
          // Fallback: if no routine periods found (e.g. event outside normal hours), still mark once as "Event"
          if (periodsToMark.length === 0) {
            periodsToMark.push({
              startTime: classData.startTime,
              endTime: classData.endTime,
              periodNumber: classData.periodNumber || 'Event'
            });
          }
        } else {
          periodsToMark.push({
            startTime: classData.startTime,
            endTime: classData.endTime,
            periodNumber: classData.periodNumber
          });
        }

        const attendanceRef = ref(db, `attendance/${studentUid}`);
        const attendanceSnap = await get(attendanceRef);

        let existingAttendance = [];
        if (attendanceSnap.exists()) {
          const attendanceData = attendanceSnap.val();
          existingAttendance = Array.isArray(attendanceData)
            ? attendanceData
            : Object.values(attendanceData);
        }

        let modified = false;

        for (const period of periodsToMark) {
          const effectiveStartTime = period.startTime;
          const effectiveEndTime = period.endTime;
          const effectivePeriodNumber = period.periodNumber;

          // Helper function to normalize subject for comparison
          // This handles both cases: "Special Event: Event Title" and "Event Title"
          const normalizeSubject = (subject) => {
            if (!subject) return '';
            // Remove "Special Event: " prefix if present for comparison
            return subject.replace(/^Special Event:\s*/, '');
          };

          // Check if student has any record for this subject today (present or absent)
          const hasAttendanceForThisClass = existingAttendance.some(record => {
            const recordDate = new Date(record.timestamp);
            const isToday = recordDate >= todayStart && recordDate < todayEnd;
            // Normalize both subjects for comparison to handle "Special Event: " prefix
            const normalizedRecordSubject = normalizeSubject(record.subject);
            const normalizedClassSubject = normalizeSubject(classData.subject);
            const subjectMatch = normalizedRecordSubject === normalizedClassSubject;
            // For events, they might have been marked present for the broad event OR the specific period
            const periodMatch = record.periodNumber === effectivePeriodNumber || record.periodNumber === 'Event' || record.periodNumber === 'SE';

            return isToday && subjectMatch && periodMatch && (record.status === 'present' || record.status === 'P');
          });

          // Check if absent record already exists for THIS specific class/period
          const hasAbsentForThisClass = existingAttendance.some(record => {
            const recordDate = new Date(record.timestamp);
            const isToday = recordDate >= todayStart && recordDate < todayEnd;
            // Normalize both subjects for comparison to handle "Special Event: " prefix
            const normalizedRecordSubject = normalizeSubject(record.subject);
            const normalizedClassSubject = normalizeSubject(classData.subject);
            const subjectMatch = normalizedRecordSubject === normalizedClassSubject;
            const periodMatch = record.periodNumber === effectivePeriodNumber;
            return isToday && record.status === 'absent' && subjectMatch && periodMatch;
          });

          // If no attendance marked for this class today AND no absent record already exists, mark as absent
          if (!hasAttendanceForThisClass && !hasAbsentForThisClass) {
            const effectiveSubject = classData.isEvent ? `Special Event: ${classData.subject}` : classData.subject;
            
            // Create a temporary session object to generate the same ID as student dashboard
            const tempSession = {
              id: classData.id,
              subject: effectiveSubject,
              startTime: effectiveStartTime,
              roomNumber: classData.roomNumber || 'TBA',
              isSpecialEvent: classData.isEvent,
              periodNumber: effectivePeriodNumber
            };
            
            const absentRecord = {
              timestamp: new Date().toISOString(),
              sessionId: generateSessionId(tempSession),
              status: 'absent',
              classId: classData.id,
              subject: effectiveSubject,
              semester: classData.isEvent ? 'Event' : classSemester,
              section: classData.isEvent ? 'All' : classSection,
              teacherUid: effectiveUid,
              teacherName: teacherData?.profile?.name || effectiveEmail,
              markedBy: 'system',
              reason: 'Class ended without attendance marked',
              periodNumber: effectivePeriodNumber,
              startTime: effectiveStartTime,
              endTime: effectiveEndTime,
              location: classData.roomNumber || 'TBA',
              roomNumber: classData.roomNumber || 'TBA',
              period: `${effectiveStartTime} - ${effectiveEndTime}`,
              isSpecialEvent: classData.isEvent || false
            };

            // Add the absent record
            existingAttendance.push(absentRecord);
            modified = true;
            console.log(`Marked student ${student.fullName || student.email} as absent for class ${classData.subject} (${effectivePeriodNumber})`);
          }
        }

        // Save back to database if any changes were made
        if (modified) {
          await set(attendanceRef, existingAttendance);
        }
      }

      setBulkProgress(prev => ({
        ...prev,
        current: classStudents.length,
        subtitle: 'Attendance synchronization complete!'
      }));

    } catch (error) {
      console.error('Error marking absent students for class:', error);
      setBulkProgress(prev => ({
        ...prev,
        title: 'Sync Error',
        subtitle: 'An error occurred while closing the session.',
        isVisible: true,
        isError: true
      }));
    }
  };

  const isClassOngoing = (classData) => {
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTimeInMinutes = currentHour * 60 + currentMinute;

    const [startHour, startMin] = classData.startTime.trim().split(':').map(Number);
    const [endHour, endMin] = classData.endTime.trim().split(':').map(Number);

    const classStartTimeInMinutes = startHour * 60 + startMin;
    const classEndTimeInMinutes = endHour * 60 + endMin;

    return currentTimeInMinutes >= classStartTimeInMinutes && currentTimeInMinutes <= classEndTimeInMinutes;
  };

  const getClassHighlightStatus = (classData) => {
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTimeInMinutes = currentHour * 60 + currentMinute;

    const [startHour, startMin] = classData.startTime.trim().split(':').map(Number);
    const [endHour, endMin] = classData.endTime.trim().split(':').map(Number);

    const classStartTimeInMinutes = startHour * 60 + startMin;
    const classEndTimeInMinutes = endHour * 60 + endMin;

    if (currentTimeInMinutes >= classStartTimeInMinutes && currentTimeInMinutes <= classEndTimeInMinutes) {
      return 'current';
    }

    const futureClasses = filteredClasses.filter(c => {
      const [cStartHour, cStartMin] = c.startTime.trim().split(':').map(Number);
      const cStartTimeInMinutes = cStartHour * 60 + cStartMin;
      return cStartTimeInMinutes > currentTimeInMinutes;
    });

    if (futureClasses.length > 0) {
      const nextClass = futureClasses.reduce((prev, current) => {
        const [pStartHour, pStartMin] = prev.startTime.trim().split(':').map(Number);
        const [cStartHour, cStartMin] = current.startTime.trim().split(':').map(Number);
        const pStartTimeInMinutes = pStartHour * 60 + pStartMin;
        const cStartTimeInMinutes = cStartHour * 60 + cStartMin;
        return cStartTimeInMinutes < pStartTimeInMinutes ? current : prev;
      });

      if (nextClass.id === classData.id) {
        return 'next';
      }
    }

    return 'none';
  };

  const isSessionActiveGlobally = useCallback((classId) => {
    if (activeAttendanceSessions[classId]) return true;
    for (const teacherId in allActiveSessions) {
      if (allActiveSessions[teacherId][classId]) {
        return true;
      }
    }
    return false;
  }, [activeAttendanceSessions, allActiveSessions]);

  const handleToggleAttendance = async (classData) => {
    if (!effectiveUid) return;

    const classId = classData.id;
    setAttendanceToggling(prev => ({ ...prev, [classId]: true }));

    try {
      const isCurrentlyActive = activeAttendanceSessions[classId];
      const sessionRef = ref(db, `activeAttendanceSessions/${effectiveUid}/${classId}`);

      if (isCurrentlyActive) {
        // Disable attendance - mark absent students
        await set(sessionRef, null);

        // Mark students as absent if they haven't marked attendance for this class
        await markAbsentStudentsForClass(classData);

        // Log activity
        await logAttendanceSessionActivity({
          teacherUid: effectiveUid,
          teacherName: teacherData?.profile?.name || effectiveEmail,
          classId: classData.id,
          subject: classData.subject,
          action: 'disabled'
        });
        // Update local state immediately
        setActiveAttendanceSessions(prev => {
          const updated = { ...prev };
          delete updated[classId];
          return updated;
        });
      } else {
        // Enable attendance
        const sessionData = {
          classId,
          subject: classData.subject,
          section: classData.config?.section || 'N/A',
          year: classData.config?.year || 'N/A',
          semester: classData.config?.semester || 'N/A',
          periodNumber: classData.periodNumber || 'Special',
          startTime: classData.startTime,
          endTime: classData.endTime,
          enabledAt: new Date().toISOString(),
          enabledBy: effectiveUid,
          routineId: classData.routineId || (classData.isEvent ? 'special_events' : 'N/A'),
          isSpecialEvent: classData.isEvent || false
        };
        await set(sessionRef, sessionData);
        console.log('Attendance session created:', sessionData);
        // Log activity
        await logAttendanceSessionActivity({
          teacherUid: effectiveUid,
          teacherName: teacherData?.profile?.name || effectiveEmail,
          classId: classData.id,
          subject: classData.subject,
          action: 'enabled',
          sessionData
        });
        // Update local state immediately
        setActiveAttendanceSessions(prev => ({
          ...prev,
          [classId]: sessionData
        }));
      }
    } catch (error) {
      console.error('Error toggling attendance:', error);
      // Revert local state on error
      setActiveAttendanceSessions(prev => ({ ...prev })); // Trigger re-render
    } finally {
      setAttendanceToggling(prev => ({ ...prev, [classId]: false }));
    }
  };

  // Filter and Search Logic
  const filteredAndSortedStudents = useMemo(() => {
    let result = [...students];

    // Apply search filter - Extended to search across all student profile fields
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(student => 
        // Basic Information
        (student.fullName?.toLowerCase().includes(query)) ||
        (student.email?.toLowerCase().includes(query)) ||
        (student.enrollmentNo?.toLowerCase().includes(query)) ||
        (student.phone?.toLowerCase().includes(query)) ||
        (student.department?.toLowerCase().includes(query)) ||
        
        // Academic Information
        (student.rollNo?.toLowerCase().includes(query)) ||
        (student.section?.toLowerCase().includes(query)) ||
        (String(student.yearSemester || '').toLowerCase().includes(query)) ||
        
        // Personal Information
        (student.address?.toLowerCase().includes(query)) ||
        (student.parentName?.toLowerCase().includes(query)) ||
        (student.parentPhone?.toLowerCase().includes(query)) ||
        
        // System Information
        (student.deviceId?.toLowerCase().includes(query)) ||
        (student.uid?.toLowerCase().includes(query)) ||
        (student.status?.toLowerCase().includes(query)) ||
        
        // Attendance (search by percentage as string)
        (student.attendancePercentage?.toString().includes(query))
      );
    }

    // Apply department filter
    if (filters.department) {
      result = result.filter(student => 
        student.department?.toLowerCase() === filters.department.toLowerCase()
      );
    }

    // Apply attendance filter
    result = result.filter(student => {
      const attendance = student.attendancePercentage || 0;
      return attendance >= filters.attendanceMin && attendance <= filters.attendanceMax;
    });

    // Apply date range filter
    if (filters.dateFrom) {
      result = result.filter(student => {
        const studentDate = new Date(student.lastActivity || student.createdAt || Date.now());
        return studentDate >= new Date(filters.dateFrom);
      });
    }
    if (filters.dateTo) {
      result = result.filter(student => {
        const studentDate = new Date(student.lastActivity || student.createdAt || Date.now());
        return studentDate <= new Date(filters.dateTo);
      });
    }

    // Apply status filter
    if (filters.status !== 'all') {
      result = result.filter(student => student.status === filters.status);
    }

    // Apply group filter
    if (filters.group) {
      result = result.filter(student => 
        student.group?.toLowerCase() === filters.group.toLowerCase()
      );
    }

    // Apply roll number range filter
    if (filters.rollFrom || filters.rollTo) {
      result = result.filter(student => {
        const roll = parseInt(student.rollNo);
        if (isNaN(roll)) return false;
        const from = filters.rollFrom ? parseInt(filters.rollFrom) : -Infinity;
        const to = filters.rollTo ? parseInt(filters.rollTo) : Infinity;
        return roll >= from && roll <= to;
      });
    }

    // Apply Face ID filter
    if (filters.faceId !== 'all') {
      result = result.filter(student => {
        const isRegistered = student.biometrics?.faceId === true || !!student.faceDescriptor;
        return filters.faceId === 'registered' ? isRegistered : !isRegistered;
      });
    }

    // Apply Fingerprint filter
    if (filters.fingerprint !== 'all') {
      result = result.filter(student => {
        const isRegistered = student.biometrics?.fingerprint === true || !!student.fingerprintCredential;
        return filters.fingerprint === 'registered' ? isRegistered : !isRegistered;
      });
    }

    // Apply Voice ID filter
    if (filters.voiceId !== 'all') {
      result = result.filter(student => {
        const isRegistered = student.biometrics?.voiceId === true || !!student.voiceData;
        return filters.voiceId === 'registered' ? isRegistered : !isRegistered;
      });
    }

    // Apply Device ID filter
    if (filters.deviceId !== 'all') {
      result = result.filter(student => {
        const isRegistered = !!student.deviceId;
        return filters.deviceId === 'registered' ? isRegistered : !isRegistered;
      });
    }

    // Apply NFC Card filter
    if (filters.nfcCard !== 'all') {
      result = result.filter(student => {
        const isRegistered = !!student.nfcCardId || !!student.nfcCard;
        return filters.nfcCard === 'registered' ? isRegistered : !isRegistered;
      });
    }

    // Apply sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return (a.fullName || '').localeCompare(b.fullName || '');
        case 'name-desc':
          return (b.fullName || '').localeCompare(a.fullName || '');
        case 'enrollment-asc':
        case 'enrollment':
          return (a.enrollmentNo || '').localeCompare(b.enrollmentNo || '', undefined, { numeric: true, sensitivity: 'base' });
        case 'enrollment-desc':
          return (b.enrollmentNo || '').localeCompare(a.enrollmentNo || '', undefined, { numeric: true, sensitivity: 'base' });
        case 'department':
          return (a.department || '').localeCompare(b.department || '');
        case 'attendance-high':
        case 'attendance':
          return (b.attendancePercentage || 0) - (a.attendancePercentage || 0);
        case 'attendance-low':
          return (a.attendancePercentage || 0) - (b.attendancePercentage || 0);
        case 'reg-newest':
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        case 'reg-oldest':
          return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
        default:
          return 0;
      }
    });

    return result;
  }, [students, searchQuery, filters, sortBy]);

  const filteredArchivedStudents = useMemo(() => {
    let result = [...archivedStudents];
    if (archivedSearchQuery.trim()) {
      const query = archivedSearchQuery.toLowerCase();
      result = result.filter(student => 
        (student.fullName?.toLowerCase().includes(query)) ||
        (student.profile?.name?.toLowerCase().includes(query)) ||
        (student.email?.toLowerCase().includes(query)) ||
        (student.enrollmentNo?.toLowerCase().includes(query)) ||
        (student.profile?.studentId?.toLowerCase().includes(query)) ||
        (student.uid?.toLowerCase().includes(query))
      );
    }
    return result;
  }, [archivedStudents, archivedSearchQuery]);

  // Filter classes based on search query
  const filteredClasses = useMemo(() => {
    let result = [...todayClasses, ...todayEvents];

    if (classSearchQuery.trim()) {
      const query = classSearchQuery.toLowerCase();
      result = result.filter(class_ =>
        (class_.subject?.toLowerCase().includes(query)) ||
        (class_.roomNumber?.toLowerCase().includes(query)) ||
        (class_.labNumber?.toLowerCase().includes(query)) ||
        (class_.groupNumber?.toString().toLowerCase().includes(query)) ||
        (class_.startTime?.toLowerCase().includes(query)) ||
        (class_.endTime?.toLowerCase().includes(query)) ||
        (class_.periodNumber?.toString().includes(query)) ||
        (class_.routineId?.toLowerCase().includes(query)) ||
        (class_.config?.year?.toString().includes(query)) ||
        (class_.config?.semester?.toLowerCase().includes(query)) ||
        (class_.config?.section?.toLowerCase().includes(query)) ||
        (class_.description?.toLowerCase().includes(query))
      );
    }

    return result.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [todayClasses, todayEvents, classSearchQuery]);

  // Get unique departments for filter dropdown
  const departments = useMemo(() => {
    const depts = new Set(students.map(s => s.department).filter(Boolean));
    return Array.from(depts).sort();
  }, [students]);

  // Get teacher's current teaching assignments for display
  const teacherDisplayInfo = useMemo(() => {
    if (!teacherData?.profile?.shortCode) {
      return { 
        isFiltered: false, 
        message: "No short code set - showing all students",
        assignments: []
      };
    }
    
    const assignments = getTeacherTeachingAssignments();
    const teacherDept = (teacherData?.profile?.department || '').trim();
    const assignmentList = Array.from(assignments).map(key => {
      const [year, semester, section, department] = key.split('-');
      return { year, semester, section, department };
    });
    
    if (assignmentList.length === 0) {
      return { 
        isFiltered: true, 
        message: "No classes assigned in routine - showing all students",
        assignments: []
      };
    }
    
    // Check if there are any cross-department assignments
    const hasCrossDept = assignmentList.some(a => a.department && a.department !== teacherDept && a.department !== 'NO_DEPT');
    
    let message = "Showing students from your assigned classes:";
    if (hasCrossDept) {
      message = "Showing students from your teaching assignments (including cross-department):";
    }
    
    return { 
      isFiltered: true, 
      message: message,
      assignments: assignmentList
    };
  }, [teacherData?.profile?.shortCode, getTeacherTeachingAssignments]);

  // Clear all filters
  const clearFilters = () => {
    setSearchQuery('');
    setFilters({
      department: '',
      attendanceMin: 0,
      attendanceMax: 100,
      dateFrom: '',
      dateTo: '',
      status: 'all',
      faceId: 'all',
      fingerprint: 'all',
      voiceId: 'all',
      deviceId: 'all',
      nfcCard: 'all'
    });
    setSortBy('name-asc');
  };

  // Check if any filters are active
  const hasActiveFilters = useMemo(() => {
    return searchQuery.trim() !== '' ||
           filters.department !== '' ||
           filters.attendanceMin !== 0 ||
           filters.attendanceMax !== 100 ||
           filters.dateFrom !== '' ||
           filters.dateTo !== '' ||
           filters.status !== 'all' ||
           filters.group !== '' ||
           filters.rollFrom !== '' ||
           filters.rollTo !== '' ||
           filters.faceId !== 'all' ||
           filters.fingerprint !== 'all' ||
           filters.voiceId !== 'all' ||
           filters.deviceId !== 'all' ||
           filters.nfcCard !== 'all' ||
           sortBy !== 'name-asc';
  }, [searchQuery, filters, sortBy]);

  // Export filtered students
  const exportFilteredStudents = () => {
    const csvContent = [
      ['Name', 'Email', 'Enrollment No', 'Department', 'Daily Attendance %', 'Status'].join(','),
      ...filteredAndSortedStudents.map(s =>
        [
          `"${s.fullName || ''}"`,
          `"${s.email || ''}"`,
          `"\t${s.enrollmentNo || ''}"`, // Added \t to prevent scientific notation in Excel
          `"${s.department || ''}"`,
          `"${s.attendancePercentage || 0}"`,
          `"${s.status || ''}"`
        ].join(',')
      )
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `students_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  // Handle session conflict actions
  const handleCloseOtherSession = async () => {
    setHandlingSessionConflict(true);
    try {
      const result = await sessionManager.closeOtherSession();
      if (result.success) {
        setShowSessionConflictModal(false);
        setSessionConflictInfo(null);
      } else {
        alert(`Failed to close other session: ${result.message}`);
      }
    } catch (error) {
      console.error('Error closing other session:', error);
      alert('An error occurred while closing the other session.');
    } finally {
      setHandlingSessionConflict(false);
    }
  };

  const handleContinueHere = async () => {
    setHandlingSessionConflict(true);
    try {
      const result = await sessionManager.closeCurrentSessionKeepOther();
      if (result.success) {
        setShowSessionConflictModal(false);
        setSessionConflictInfo(null);
        // Logout the current user (keep other)
        await signOut(auth);
        setView('login');
      } else {
        alert(`Failed: ${result.message}`);
      }
    } catch (error) {
      console.error('Error in continue here action:', error);
      alert('An error occurred.');
    } finally {
      setHandlingSessionConflict(false);
    }
  };

  const handleCloseAllSessions = async () => {
    setHandlingSessionConflict(true);
    try {
      const result = await sessionManager.closeAllSessions();
      if (result.success) {
        setShowSessionConflictModal(false);
        setSessionConflictInfo(null);
        // Logout the current user
        await signOut(auth);
        setView('login');
      } else {
        alert(`Failed to close all sessions: ${result.message}`);
      }
    } catch (error) {
      console.error('Error closing all sessions:', error);
      alert('An error occurred while closing all sessions.');
    } finally {
      setHandlingSessionConflict(false);
    }
  };

  // Function to mask email for privacy
  const maskEmail = (email) => {
    if (!email) return '';
    const [localPart, domain] = email.split('@');
    if (localPart.length <= 5) return email; // Don't mask very short emails

    const visibleStart = localPart.substring(0, 2);
    const visibleEnd = localPart.substring(localPart.length - 1);
    const maskedMiddle = '*'.repeat(2); // Show 2 masked characters

    return `${visibleStart}${maskedMiddle}${visibleEnd}@${domain}`;
  };

  const handleLogout = async () => {
    setShowLogoutAnimation(true);
    setLogoutStep(1); // Start animation

    // Step 1: Icon animation (1 second)
    setTimeout(() => {
      setLogoutStep(2); // Show goodbye message
    }, 800);

    // Step 2: Goodbye message (1.5 seconds)
    setTimeout(() => {
      setLogoutStep(3); // Start actual logout
    }, 2300);

    // Step 3: Actual logout
    setTimeout(async () => {
      try {
        // Capture user data before any async operations
        const userUid = effectiveUid;
        const userEmail = effectiveEmail;

        // Log teacher logout activity
        if (userUid && userEmail) {
          try {
            await logLogoutActivity({
              userUid,
              userEmail,
              userType: 'teacher'
            });
          } catch (logError) {
            console.error('Error logging teacher logout activity:', logError);
          }
        }

        if (userUid) {
          await sessionManager.endSession('USER_LOGOUT');
        }

        // Clear NFC session data if any
        sessionStorage.removeItem('nfcVerifiedTeacherUid');
        sessionStorage.removeItem('nfcVerifiedTeacherEmail');

        await signOut(auth);
        // Reset states
        setShowLogoutAnimation(false);
        setLogoutStep(0);
        // Return to login screen
        setView('login');
      } catch (error) {
        console.error('Logout error:', error);
        setShowLogoutAnimation(false);
        setLogoutStep(0);
      }
    }, 2800);
  };

  const handleSetLocation = async () => {
    if (!requiredLocation.lat || !requiredLocation.lng) {
      alert('Please select a location on the map.');
      return;
    }
    try {
      const globalLocationRef = ref(db, 'settings/globalLocation');
      await set(globalLocationRef, {
        lat: requiredLocation.lat,
        lng: requiredLocation.lng,
        updatedBy: effectiveUid,
        updatedAt: new Date().toISOString()
      });
      alert('Global college location saved successfully.');
    } catch (error) {
      console.error('Error saving global location:', error);
      alert('Failed to save global location. Please try again.');
    }
  };

  const handleLocationSelect = (coordinates) => {
    setRequiredLocation(coordinates);
  };

  const handleAutoDetectBluetooth = async (roomName) => {
    // Allow auto-detection for any teacher if no device exists for this room yet
    const deviceData = getDeviceForRoom(roomName);
    if (deviceData && !deviceData.isEditable) {
      alert('You cannot auto-detect devices for this room. Only the teacher who originally added this device can modify it.');
      return;
    }

    setAutoDetectingRoom(roomName);
    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          // Eddystone service UUID
          '0000feaa-0000-1000-8000-00805f9b34fb',
          // iBeacon service UUID (if available)
          '0000aaaa-0000-1000-8000-00805f9b34fb'
        ]
      });

      if (device) {
        const deviceName = device.name || 'Unknown Beacon';
        const deviceId = device.id;
        const sanitizedKey = sanitizeRoomKey(roomName);

        const timestamp = new Date().toISOString();

        setRoomBluetoothDevices(prev => ({
          ...prev,
          [sanitizedKey]: { name: deviceName, id: deviceId, updatedAt: timestamp }
        }));

        const teacherRef = ref(db, `teachers/${effectiveUid}`);
        const updatedDevices = {
          ...roomBluetoothDevices,
          [sanitizedKey]: { name: deviceName, id: deviceId, updatedAt: timestamp }
        };
        await update(teacherRef, { roomBluetoothDevices: updatedDevices });
        alert(`Bluetooth beacon "${deviceName}" saved for room "${roomName}" successfully.`);
      }
    } catch (error) {
      console.error('Error detecting Bluetooth device:', error);
      if (error.name === 'NotFoundError') {
        alert('No Bluetooth devices were found. Make sure your beacon is powered on and in pairing mode.');
      } else if (error.name === 'NotAllowedError') {
        alert('Bluetooth permission was denied. Please allow Bluetooth access and try again.');
      } else {
        alert('Failed to detect Bluetooth device. Please try manual entry instead.');
      }
    } finally {
      setAutoDetectingRoom(null);
    }
  };

  const handleManualBluetoothSave = async (roomName, deviceName, deviceId) => {
    if (!deviceName.trim() || !deviceId.trim()) {
      alert('Please enter both Bluetooth device name and device ID.');
      return;
    }

    // Allow saving if no device exists for this room yet, or if it's the owner's device
    const deviceData = getDeviceForRoom(roomName);
    if (deviceData && !deviceData.isEditable) {
      alert('You cannot save changes to this device. Only the teacher who originally added this device can modify it.');
      return;
    }

    try {
      const sanitizedKey = sanitizeRoomKey(roomName);

      console.log('=== SAVING BLUETOOTH DEVICE ===');
      console.log('Room name from schedule:', roomName);
      console.log('Sanitized key:', sanitizedKey);
      console.log('Device name:', deviceName);
      console.log('Device ID:', deviceId);

      const timestamp = new Date().toISOString();

      setRoomBluetoothDevices(prev => ({
        ...prev,
        [sanitizedKey]: {
          name: deviceName.trim(),
          id: deviceId.trim(),
          scheduleRoomName: roomName,
          updatedAt: timestamp
        }
      }));

      const teacherRef = ref(db, `teachers/${effectiveUid}`);
      const updatedDevices = {
        ...roomBluetoothDevices,
        [sanitizedKey]: {
          name: deviceName.trim(),
          id: deviceId.trim(),
          scheduleRoomName: roomName,
          updatedAt: timestamp
        }
      };
      await update(teacherRef, {
        roomBluetoothDevices: updatedDevices,
        lastBluetoothUpdate: new Date().toISOString()
      });
      alert(`Bluetooth beacon information saved for room "${roomName}" successfully.`);
    } catch (error) {
      console.error('Error saving Bluetooth device:', error);
      alert('Failed to save Bluetooth device. Please try again.');
    }
  };

  const sanitizeRoomKey = (roomName) => {
    return String(roomName).toUpperCase().replace(/[.\-\s#$\/\[\]]+/g, '_').replace(/^_|_$/g, '');
  };

  const getDeviceForRoom = (roomName) => {
    const key = sanitizeRoomKey(roomName);
    // Check own devices first
    if (roomBluetoothDevices[key]) return { ...roomBluetoothDevices[key], isEditable: true };
    
    // Check shared devices
    if (sharedRoomDevices[key]) return sharedRoomDevices[key];
    
    // Fallback: check for case-insensitive match in own devices
    const matchingKey = Object.keys(roomBluetoothDevices).find(k => k.toUpperCase() === key);
    if (matchingKey) return { ...roomBluetoothDevices[matchingKey], isEditable: true };

    // Fallback: check for case-insensitive match in shared devices
    const matchingSharedKey = Object.keys(sharedRoomDevices).find(k => k.toUpperCase() === key);
    return matchingSharedKey ? sharedRoomDevices[matchingSharedKey] : null;
  };

  const handleBluetoothDeviceChange = (roomName, value) => {
    const key = sanitizeRoomKey(roomName);
    setRoomBluetoothDevices(prev => {
      const existingData = getDeviceForRoom(roomName) || {};
      return {
        ...prev,
        [key]: { ...existingData, name: value }
      };
    });
  };

  const handleBluetoothDeviceIdChange = (roomName, value) => {
    const key = sanitizeRoomKey(roomName);
    setRoomBluetoothDevices(prev => {
      const existingData = getDeviceForRoom(roomName) || {};
      return {
        ...prev,
        [key]: { ...existingData, id: value }
      };
    });
  };

  const getUniqueRooms = () => {
    const combinedRooms = new Set(teacherRooms);
    
    // Add rooms from all routines/events that have a BLE beacon configured
    // irrespective of whether the current teacher teaches there
    allRoutineRooms.forEach(room => {
      if (getDeviceForRoom(room)) {
        combinedRooms.add(room);
      }
    });
    
    return Array.from(combinedRooms).sort();
  };

  const StatCard = ({ icon: Icon, title, value, subtitle, color = "blue" }) => (
    <div className={`w-full bg-gradient-to-br from-${color}-50 to-${color}-100 p-6 rounded-2xl border border-${color}-200 shadow-sm`}>
      <div className={`w-12 h-12 bg-${color}-100 rounded-xl flex items-center justify-center mb-4`}>
        <Icon className={`w-6 h-6 text-${color}-600`} />
      </div>
      <h3 className="text-2xl font-bold text-gray-800 mb-1">{value}</h3>
      <p className="text-sm font-semibold text-gray-600 mb-1">{title}</p>
      {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
    </div>
  );

  return (
    <div className="h-screen bg-gray-50 flex flex-col">
      {/* Auto Login Info Message */}
      {infoMessage && (
        <div className="bg-indigo-600 text-white px-6 py-2 text-center text-xs font-bold tracking-wide animate-pulse z-10">
          <span className="flex items-center justify-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            {infoMessage}
          </span>
        </div>
      )}
      {/* Custom animations */}
      <style>{`
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in {
          animation: fade-in 0.5s ease-out;
        }
        @keyframes rotate-gear {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .hover-rotate:hover {
          animation: rotate-gear 0.6s ease-in-out;
        }
        @keyframes logout-pulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.1); opacity: 0.8; }
        }
        .animate-logout-pulse {
          animation: logout-pulse 1.5s ease-in-out infinite;
        }
        @keyframes shimmer {
          100% { transform: translateX(100%); }
        }
        .animate-shimmer {
          animation: shimmer 1.5s infinite;
        }
      `}</style>
      <div className="sticky top-0 z-50">
        {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center space-x-2">
              {/* AI Search Button */}
              <button
                onClick={() => setIsAISearchOpen(true)}
                className="p-2 bg-gradient-to-tr from-indigo-50 to-purple-50 text-indigo-600 rounded-lg hover:from-indigo-100 hover:to-purple-100 transition-all duration-300 hover:scale-105 hover:shadow-lg group relative overflow-hidden"
                title="AI Search"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:animate-shimmer" />
                <Sparkles className="w-5 h-5 transition-transform duration-300 group-hover:rotate-12" />
              </button>

              {/* Settings Button */}
              <button
                onClick={() => setShowSettingsModal(true)}
                className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition-all duration-300 hover:scale-105 hover:shadow-lg group"
                title="Settings"
              >
                <Settings className="w-5 h-5 transition-transform duration-300 hover-rotate" />
              </button>

              {/* Logout Button */}
              <div className="relative">
              {!showLogoutAnimation ? (
                <button
                  onClick={handleLogout}
                  className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-all duration-300 hover:scale-105 hover:shadow-lg"
                  title="Logout"
                >
                  <LogOut className="w-5 h-5 transition-transform duration-300 hover:rotate-12" />
                </button>
              ) : (
                <div className="p-2 bg-red-50 text-red-600 rounded-lg flex items-center justify-center min-w-[120px]">
                  {logoutStep === 1 && (
                    <div className="animate-fade-in flex flex-col items-center">
                      <div className="relative">
                        <LogOut className="w-5 h-5 animate-spin" />
                        <div className="absolute inset-0 w-5 h-5 border-2 border-red-400 border-t-transparent rounded-full animate-spin"></div>
                      </div>
                      <span className="text-xs mt-1 text-red-600">Logging out...</span>
                    </div>
                  )}
                  {logoutStep === 2 && (
                    <div className="animate-fade-in flex flex-col items-center">
                      <div className="w-8 h-8 bg-gradient-to-r from-red-400 to-pink-400 rounded-full flex items-center justify-center animate-logout-pulse">
                        <LogOut className="w-5 h-5 text-white" />
                      </div>
                      <span className="text-xs mt-1 text-red-600 font-medium">Goodbye!</span>
                    </div>
                  )}
                  {logoutStep === 3 && (
                    <div className="animate-fade-in flex flex-col items-center">
                      <div className="w-5 h-5 border-2 border-red-400 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs mt-1 text-red-600">Signing out...</span>
                    </div>
                  )}
                </div>
              )}
              </div>
            </div>
            <div className="flex items-center space-x-3 sm:space-x-4 min-w-0 flex-1">
              {/* Profile Image */}
              <div className="relative flex-shrink-0">
                <img
                  src={teacherData?.profile?.photoBase64 || teacherData?.profile?.photoURL || auth.currentUser?.photoURL || getDefaultAvatar(teacherData?.profile?.name || teacherData?.email || 'User')}
                  alt="Profile"
                  className="w-10 h-10 sm:w-12 sm:h-12 rounded-full object-cover border-2 border-indigo-200 shadow-sm flex-shrink-0"
                />
                <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 sm:w-4 sm:h-4 bg-green-500 rounded-full border-2 border-white"></div>
              </div>
              <div className="group relative min-w-0 flex-1">
                <h1 className={`${getResponsiveFontSize(teacherData?.profile?.name || 'Teacher')} font-bold text-gray-900 flex items-center gap-2 cursor-help truncate`}>
                  Welcome, {teacherData?.profile?.name || 'Teacher'}
                </h1>
                <div className="absolute left-0 top-full mt-1 bg-white border border-gray-200 p-4 rounded-2xl shadow-2xl z-50 opacity-0 group-hover:opacity-100 transition-all pointer-events-none group-hover:pointer-events-auto min-w-[240px]">
                  <p className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 mb-3">Teacher Profile</p>
                  
                  <div className="space-y-2.5">
                    <p className="text-xs text-gray-600 flex items-center gap-2.5">
                      <div className="w-5 h-5 rounded-md bg-blue-50 flex items-center justify-center">
                        <Mail className="w-3 h-3 text-blue-600" />
                      </div>
                      <span className="truncate">{maskEmail(teacherData?.email)}</span>
                    </p>

                    {teacherData?.profile?.phone && (
                      <p className="text-xs text-gray-600 flex items-center gap-2.5">
                        <div className="w-5 h-5 rounded-md bg-green-50 flex items-center justify-center">
                          <Smartphone className="w-3 h-3 text-green-600" />
                        </div>
                        {teacherData.profile.phone}
                      </p>
                    )}

                    {teacherData?.profile?.department && (
                      <p className="text-xs text-gray-600 flex items-center gap-2.5">
                        <div className="w-5 h-5 rounded-md bg-purple-50 flex items-center justify-center">
                          <BookOpen className="w-3 h-3 text-purple-600" />
                        </div>
                        {teacherData.profile.department}
                      </p>
                    )}

                    <p className="text-xs text-gray-600 flex items-center gap-2.5">
                      <div className="w-5 h-5 rounded-md bg-amber-50 flex items-center justify-center">
                        <Zap className="w-3 h-3 text-amber-600" />
                      </div>
                      <span>
                        Devices: {
                          teacherData?.devices 
                            ? (Array.isArray(teacherData.devices) ? teacherData.devices.length : Object.keys(teacherData.devices).length)
                            : (teacherData?.deviceId ? 1 : 0)
                        } registered
                      </span>
                    </p>

                    {teacherData?.lastLogin && (
                      <p className="text-[10px] text-gray-400 mt-2 italic flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        Last active: {new Date(teacherData.lastLogin).toLocaleDateString()}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                    {teacherData?.role === 'admin' ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                        <Shield className="w-2.5 h-2.5 mr-1" />
                        Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                        <User className="w-2.5 h-2.5 mr-1" />
                        Teacher
                      </span>
                    )}
                    
                    <button 
                      onClick={() => setShowSettingsModal(true)}
                      className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                    >
                      Settings <ChevronRight className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        teacherData={teacherData}
        onProfileUpdate={handleProfileUpdate}
        students={students}
        activeTab={settingsActiveTab}
        onTabChange={setSettingsActiveTab}
        setView={setView}
        onLogout={handleLogout}
        onPalmRegistration={() => setShowTeacherPalmRegistration(true)}
      />

      <AISearch
        isOpen={isAISearchOpen}
        onClose={() => setIsAISearchOpen(false)}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={(tabId) => {
          const tab = TABS.find(t => t.id === tabId);
          if (tab && tab.isSettings) {
            setSettingsActiveTab(tab.settingsTab);
            setShowSettingsModal(true);
          } else {
            setActiveTab(tabId);
          }
        }}
        searchData={searchData}
      />

      {showTeacherPalmRegistration && (
        <StudentPalmRegistration
          onComplete={async (enrollmentRecord) => {
            try {
              const teacherRef = ref(db, `teachers/${auth.currentUser?.uid}`);
              await update(teacherRef, {
                palmBiometric: {
                  templateData: enrollmentRecord.templateData,
                  enrollmentDate: enrollmentRecord.enrollmentDate,
                  enrollmentVersion: enrollmentRecord.enrollmentVersion,
                  quality: enrollmentRecord.quality,
                  livenessScore: enrollmentRecord.livenessScore,
                },
                'biometrics/palm': true,
                updatedAt: Date.now()
              });
              setShowTeacherPalmRegistration(false);
            } catch (error) {
              console.error('Error saving palm biometric:', error);
            }
          }}
          onCancel={() => setShowTeacherPalmRegistration(false)}
          userId={auth.currentUser?.uid}
        />
      )}

      <StudentProfileModal
        isOpen={showStudentModal}
        onClose={() => setShowStudentModal(false)}
        student={selectedStudent}
        context="teacher"
        onStudentUpdate={handleStudentUpdate}
        onStudentDelete={handleStudentDelete}
      />

      <AddStudentModal
        isOpen={showAddStudentModal}
        onClose={() => setShowAddStudentModal(false)}
        onStudentAdded={() => {
          // Refresh the student list with current filtering
          if (teacherData) {
            loadStudents();
          }
        }}
      />

      <FaceAttendanceScanner
        isOpen={showFaceScanner}
        onClose={() => setShowFaceScanner(false)}
        teacherUid={effectiveUid}
        todayClasses={todayClasses}
        students={students}
      />

      <ViewAllStudentsModal
        isOpen={showViewAllStudentsModal}
        onClose={() => setShowViewAllStudentsModal(false)}
        students={allStudents}
        onStudentClick={(student) => {
          setSelectedStudent(student);
          setShowStudentModal(true);
          setShowViewAllStudentsModal(false);
        }}
      />

      <GroupAssignmentModal
        isOpen={showGroupAssignmentModal}
        onClose={() => {
          setShowGroupAssignmentModal(false);
          setGroupSelectedStudents({}); // Clear selection when modal closes
        }}
        students={students}
        selectedStudentsUids={Object.keys(groupSelectedStudents).filter(uid => groupSelectedStudents[uid])}
        teacherName={teacherData?.profile?.name || 'Teacher'}
        onStudentsUpdated={(updatedStudents) => {
          setStudents(updatedStudents);
        }}
      />

      <ActivityLogModal
        isOpen={showActivityLogModal}
        onClose={() => setShowActivityLogModal(false)}
        teacherUid={effectiveUid}
      />

      <AttendanceAuditModal
        isOpen={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        students={students}
        teacherData={teacherData}
        todayClasses={todayClasses}
      />

      {/* Sync Student Exam Marks Coming Soon Modal */}
      {showSyncModal && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-300">
            <div className="bg-gradient-to-br from-blue-600 to-cyan-500 p-8 text-center relative overflow-hidden">
              <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
              <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/2 w-24 h-24 bg-cyan-400/20 rounded-full blur-xl" />
              
              <div className="relative inline-flex items-center justify-center w-20 h-20 bg-white/20 backdrop-blur-md rounded-2xl mb-4 border border-white/30 animate-pulse">
                <RefreshCcw size={40} className="text-white" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-2">Syncing Student Exam Marks...</h3>
              <p className="text-blue-100 text-sm font-medium uppercase tracking-widest">Coming Soon</p>
            </div>
            
            <div className="p-8">
              <div className="space-y-4 mb-8 text-center">
                <p className="text-gray-600 leading-relaxed">
                  We're building a powerful synchronization engine that will automatically reconcile
                  student exam marks across all your devices and offline caches.
                </p>
                <div className="flex items-center justify-center gap-3">
                  <div className="flex -space-x-2">
                    {[1,2,3].map(i => (
                      <div key={i} className={`w-8 h-8 rounded-full border-2 border-white bg-blue-${100 * i} flex items-center justify-center`}>
                        <div className="w-1.5 h-1.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.2}s` }} />
                      </div>
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-3 py-1 rounded-full">
                    Development in progress
                  </span>
                </div>
              </div>
              
              <button
                onClick={() => setShowSyncModal(false)}
                className="w-full py-4 bg-gray-900 text-white rounded-2xl font-bold hover:bg-gray-800 transition-all shadow-lg active:scale-[0.98]"
              >
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Menu */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-20 backdrop-blur-md bg-white/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center space-x-6 overflow-x-auto no-scrollbar py-2">
            {TABS.filter(tab => !tab.isSettings).map((tab) => (
              <button
                key={tab.id}
                ref={el => tabRefs.current[tab.id] = el}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center space-x-2 py-3 px-3 rounded-xl font-medium text-sm transition-all whitespace-nowrap group ${
                  activeTab === tab.id
                    ? 'text-indigo-600 bg-indigo-50/50'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
              >
                <tab.icon className={`w-4 h-4 ${activeTab === tab.id ? 'text-indigo-600' : 'text-gray-400 group-hover:text-gray-600'}`} />
                <span className="whitespace-nowrap">{tab.label}</span>
                {activeTab === tab.id && (
                  <motion.div
                    layoutId="activeTabIndicator"
                    className="absolute -bottom-2 left-3 right-3 h-1 bg-indigo-500 rounded-t-full"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      </div>

      <div className="h-[calc(100vh-140px)] w-full max-w-full overflow-hidden relative">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={handleSwipe}
            className="h-full w-full max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-32 overflow-y-auto overflow-x-hidden"
          >
            {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Filtering Diagnostic Banner */}
            {attendanceStats.filteredCount > 0 && (
              <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-2xl shadow-sm animate-fade-in">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <AlertTriangle className="h-5 w-5 text-amber-400" />
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-amber-700 font-bold">
                      Diagnostic Alert: {attendanceStats.filteredCount} students are hidden from your current view.
                    </p>
                    <p className="text-xs text-amber-600 mt-1">
                      These students either have incomplete profiles (missing Department/Section), do not match your teaching assignments, or belong to elective groups not currently active. 
                      Use the <button onClick={() => setActiveTab('discrepancy-resolver')} className="underline font-bold hover:text-amber-800">Discrepancy Resolver</button> to identify and fix them.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Interactive Stats Picker */}
            <div 
              className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden"
              onMouseEnter={() => setIsAutoSwiping(false)}
              onMouseLeave={() => setIsAutoSwiping(true)}
              onTouchStart={() => setIsAutoSwiping(false)}
              onTouchEnd={() => setIsAutoSwiping(true)}
            >
              <div className="flex overflow-x-auto no-scrollbar border-b border-gray-50 bg-gray-50/50">
                {[
                  { id: 'students', icon: Users, label: 'Students', color: 'blue' },
                  { id: 'present', icon: CheckCircle, label: 'Present', color: 'green' },
                  { id: 'absent', icon: AlertCircle, label: 'Absent', color: 'red' },
                  { id: 'attendance', icon: TrendingUp, label: 'Attendance', color: 'purple' },
                  { id: 'classes', icon: Award, label: 'Classes', color: 'orange' }
                ].map((stat) => (
                  <button
                    key={stat.id}
                    ref={el => statRefs.current[stat.id] = el}
                    onClick={() => {
                      isManualStatSelection.current = true;
                      setActiveStat(stat.id);
                    }}
                    className={`flex-1 min-w-[100px] py-4 px-2 flex flex-col items-center gap-1 transition-all relative ${
                      activeStat === stat.id 
                        ? `text-${stat.color}-600 bg-white` 
                        : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100/50'
                    }`}
                  >
                    <stat.icon className={`w-5 h-5 ${activeStat === stat.id ? `text-${stat.color}-600` : 'text-gray-400'}`} />
                    <span className="text-[10px] font-bold uppercase tracking-wider">{stat.label}</span>
                    {activeStat === stat.id && (
                      <motion.div 
                        layoutId="activeStatTab"
                        className={`absolute bottom-0 left-0 right-0 h-1 bg-${stat.color}-500`}
                      />
                    )}
                    {activeStat === stat.id && isAutoSwiping && (
                      <motion.div 
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 2.5, ease: "linear" }}
                        className={`absolute top-0 left-0 right-0 h-0.5 bg-${stat.color}-500 origin-left`}
                      />
                    )}
                  </button>
                ))}
              </div>

              <div className="p-4 sm:p-8">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStat}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="w-full flex gap-4 overflow-hidden"
                  >
                    {/* First Card - The Active Stat */}
                    <div className="flex-1 min-w-0">
                      {activeStat === 'students' && (
                        <StatCard
                          icon={Users}
                          title={teacherDisplayInfo.isFiltered && teacherDisplayInfo.assignments.length > 0 ? "My Students" : "Total Students"}
                          value={students.length}
                          subtitle={teacherDisplayInfo.isFiltered && teacherDisplayInfo.assignments.length > 0 ? "In your classes" : "Enrolled in system"}
                          color="blue"
                        />
                      )}
                      {activeStat === 'present' && (
                        <div className="relative h-full">
                          <button
                            onClick={() => loadRealTimeAttendanceData(students)}
                            className="absolute top-2 right-2 p-2 text-green-600 hover:bg-green-50 rounded-xl transition-all z-10"
                            title="Refresh Present Today"
                            disabled={loadingAttendanceData}
                          >
                            <RefreshCcw className={`w-4 h-4 sm:w-5 sm:h-5 ${loadingAttendanceData ? 'animate-spin' : ''}`} />
                          </button>
                          <StatCard
                            icon={CheckCircle}
                            title="Present Today"
                            value={loadingAttendanceData ? '...' : realTimeAttendance.presentToday}
                            subtitle={`${students.length > 0 && !loadingAttendanceData ? Math.round((realTimeAttendance.presentToday / students.length) * 100) : 0}% of total students`}
                            color="green"
                          />
                        </div>
                      )}
                      {activeStat === 'absent' && (
                        <StatCard
                          icon={AlertCircle}
                          title="Absent Today"
                          value={loadingAttendanceData ? '...' : realTimeAttendance.absentToday}
                          subtitle={`${students.length > 0 && !loadingAttendanceData ? Math.round((realTimeAttendance.absentToday / students.length) * 100) : 0}% of total students`}
                          color="red"
                        />
                      )}
                      {activeStat === 'attendance' && (
                        <StatCard
                          icon={TrendingUp}
                          title="Average Attendance"
                          value={loadingAttendanceData ? '...' : `${realTimeAttendance.averageAttendance}%`}
                          subtitle="Last 30 days"
                          color="purple"
                        />
                      )}
                      {activeStat === 'classes' && (
                        <StatCard
                          icon={Award}
                          title="Classes Today"
                          value={todayClasses.length}
                          subtitle="Scheduled sessions"
                          color="orange"
                        />
                      )}
                    </div>

                    {/* Second Card - The Next Stat in Loop */}
                    <div className="flex-1 min-w-0">
                      {(() => {
                        const statsOrder = ['students', 'present', 'absent', 'attendance', 'classes'];
                        const currentIndex = statsOrder.indexOf(activeStat);
                        const nextStat = statsOrder[(currentIndex + 1) % statsOrder.length];
                        
                        if (nextStat === 'students') return (
                          <StatCard
                            icon={Users}
                            title={teacherDisplayInfo.isFiltered && teacherDisplayInfo.assignments.length > 0 ? "My Students" : "Total Students"}
                            value={students.length}
                            subtitle={teacherDisplayInfo.isFiltered && teacherDisplayInfo.assignments.length > 0 ? "In your classes" : "Enrolled in system"}
                            color="blue"
                          />
                        );
                        if (nextStat === 'present') return (
                          <div className="relative h-full">
                            <button
                              onClick={() => loadRealTimeAttendanceData(students)}
                              className="absolute top-2 right-2 p-2 text-green-600 hover:bg-green-50 rounded-xl transition-all z-10"
                              title="Refresh"
                              disabled={loadingAttendanceData}
                            >
                              <RefreshCcw className={`w-4 h-4 sm:w-5 sm:h-5 ${loadingAttendanceData ? 'animate-spin' : ''}`} />
                            </button>
                            <StatCard
                              icon={CheckCircle}
                              title="Present Today"
                              value={loadingAttendanceData ? '...' : realTimeAttendance.presentToday}
                              subtitle={`${Math.round((realTimeAttendance.presentToday / (students.length || 1)) * 100)}%`}
                              color="green"
                            />
                          </div>
                        );
                        if (nextStat === 'absent') return (
                          <StatCard
                            icon={AlertCircle}
                            title="Absent Today"
                            value={loadingAttendanceData ? '...' : realTimeAttendance.absentToday}
                            subtitle={`${Math.round((realTimeAttendance.absentToday / (students.length || 1)) * 100)}%`}
                            color="red"
                          />
                        );
                        if (nextStat === 'attendance') return (
                          <StatCard
                            icon={TrendingUp}
                            title="Avg Attendance"
                            value={loadingAttendanceData ? '...' : `${realTimeAttendance.averageAttendance}%`}
                            subtitle="Last 30 days"
                            color="purple"
                          />
                        );
                        if (nextStat === 'classes') return (
                          <StatCard
                            icon={Award}
                            title="Classes Today"
                            value={todayClasses.length}
                            subtitle="Today's schedule"
                            color="orange"
                          />
                        );
                        return null;
                      })()}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* More Actions Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowMoreMenu(!showMoreMenu)}
                className="w-full flex items-center justify-between p-6 bg-white rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center group-hover:bg-indigo-100 transition-colors">
                    <SlidersHorizontal className="w-6 h-6 text-indigo-600" />
                  </div>
                  <div className="text-left">
                    <h3 className="text-lg font-bold text-gray-900">More Actions</h3>
                    <p className="text-sm text-gray-500">Reports, student database, and more</p>
                  </div>
                </div>
                <motion.div
                  animate={{ rotate: showMoreMenu ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <ArrowUpDown className="w-5 h-5 text-gray-400" />
                </motion.div>
              </button>

              <AnimatePresence>
                {showMoreMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    className="absolute top-full left-0 right-0 mt-3 z-10 bg-white rounded-3xl border border-gray-100 shadow-2xl overflow-hidden p-3 space-y-2"
                  >
                    <button
                      onClick={() => {
                        loadAllStudents();
                        setShowViewAllStudentsModal(true);
                        setShowMoreMenu(false);
                      }}
                      className="w-full flex items-center gap-4 p-4 hover:bg-indigo-50 rounded-2xl transition-colors text-left group"
                    >
                      <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600 group-hover:bg-indigo-200 transition-colors">
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-gray-900">View All Students</h4>
                        <p className="text-xs text-gray-500">Browse the entire student database</p>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        handleDownloadTodayReport();
                        setShowMoreMenu(false);
                      }}
                      disabled={isGeneratingReport}
                      className="w-full flex items-center gap-4 p-4 hover:bg-emerald-50 rounded-2xl transition-colors text-left group disabled:opacity-50"
                    >
                      <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center text-emerald-600 group-hover:bg-emerald-200 transition-colors">
                        {isGeneratingReport ? <Loader className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
                      </div>
                      <div>
                        <h4 className="font-bold text-gray-900">Download Today's Report</h4>
                        <p className="text-xs text-gray-500">Export student attendance to Excel</p>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setShowRoutineViewer(true);
                        setShowMoreMenu(false);
                      }}
                      className="w-full flex items-center gap-4 p-4 hover:bg-cyan-50 rounded-2xl transition-colors text-left group"
                    >
                      <div className="w-10 h-10 bg-cyan-100 rounded-xl flex items-center justify-center text-cyan-600 group-hover:bg-cyan-200 transition-colors">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-gray-900">View Weekly Routine</h4>
                        <p className="text-xs text-gray-500">Check your full schedule for the week</p>
                      </div>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

              {/* Recent Activity */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-lg font-bold text-gray-900">Recent Activity</h2>
                  <div className="flex items-center space-x-3">
                    <button 
                      onClick={() => loadRealTimeAttendanceData(students)}
                      className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                      disabled={loadingAttendanceData}
                    >
                      {loadingAttendanceData ? 'Refreshing...' : 'Refresh'}
                    </button>
                    <button
                      onClick={() => setShowActivityLogModal(true)}
                      className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium text-sm"
                    >
                      <Activity className="w-4 h-4" />
                      <span>View All</span>
                    </button>
                  </div>
                </div>
                {loadingAttendanceData ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-2"></div>
                    <span className="text-sm text-gray-500">Loading activities...</span>
                  </div>
                ) : realTimeAttendance.recentActivities.length === 0 ? (
                  <div className="text-center py-8">
                    <Clock className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-sm text-gray-500">No recent activities found</p>
                    <p className="text-xs text-gray-400 mt-1">Activities will appear here when students mark attendance</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {realTimeAttendance.recentActivities.map((activity, index) => (
                      <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-center space-x-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                            activity.status === 'present' ? 'bg-green-100' :
                            activity.status === 'late' ? 'bg-yellow-100' :
                            activity.status === 'absent' ? 'bg-red-100' : 'bg-blue-100'
                          }`}>
                            {activity.status === 'present' ? <CheckCircle className="w-4 h-4 text-green-600" /> :
                             activity.status === 'late' ? <Clock className="w-4 h-4 text-yellow-600" /> :
                             activity.status === 'absent' ? <AlertCircle className="w-4 h-4 text-red-600" /> :
                             <MapPin className="w-4 h-4 text-blue-600" />}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-900">{activity.student}</p>
                            <p className="text-xs text-gray-500">{activity.action}</p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-3">
                          <span className="text-xs text-gray-400">{activity.time}</span>
                          <button
                            onClick={() => deleteActivity(activity)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                            title="Delete activity"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
          </div>
        )}

        {/* Messages Tab */}
        {activeTab === 'messages' && (
          <div className="space-y-6">
            <MessageCreator teacherData={teacherData} students={students} />

            {/* Message History Section */}
            <MessageHistory teacherData={teacherData} />
          </div>
        )}

        {/* Students Tab */}
        {activeTab === 'students' && (
          <div className="space-y-6">
            {/* Search and Filter Bar */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <div className="flex flex-col gap-4">
                {/* Search and Group Filter Row */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-3 relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search by name, email, roll no, enrollment, department..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Users className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <select
                      value={filters.group}
                      onChange={(e) => setFilters({...filters, group: e.target.value})}
                      className="w-full pl-10 pr-8 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 appearance-none bg-white transition-all cursor-pointer text-sm font-medium"
                    >
                      <option value="">All Groups</option>
                      {getAllGroups(students).map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                      <ChevronRight className="w-4 h-4 text-gray-400 rotate-90" />
                    </div>
                  </div>
                </div>

                {/* Quick Actions Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2 w-full">
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`w-full flex items-center justify-center space-x-2 px-4 py-3 rounded-lg border transition-all ${
                      showFilters
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <SlidersHorizontal className="w-5 h-5" />
                    <span className="font-medium">Filters</span>
                    {hasActiveFilters && (
                      <span className="bg-indigo-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                        !
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setShowFaceScanner(true)}
                    className="w-full px-4 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium flex items-center justify-center gap-2"
                  >
                    <Scan className="w-5 h-5" />
                    Mark Student by Face
                  </button>
                  <button
                    onClick={() => setShowSyncModal(true)}
                    className="w-full px-4 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-lg hover:shadow-lg transition-all font-medium flex items-center justify-center gap-2"
                  >
                    <RefreshCcw size={18} />
                    Sync All Student Exam Marks
                  </button>
                  <button
                    onClick={() => setShowGroupAssignmentModal(true)}
                    className="w-full px-4 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg hover:shadow-lg transition-all font-medium flex items-center justify-center gap-2"
                  >
                    <Users size={18} />
                    Manage Groups
                  </button>
                  <button
                    onClick={() => setShowAuditModal(true)}
                    className="w-full px-4 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg hover:shadow-lg transition-all font-medium flex items-center justify-center gap-2"
                  >
                    <BarChart3 size={18} />
                    Audit Attendance
                  </button>
                  <button
                    onClick={() => setShowForgottenAttendanceModal(true)}
                    className="w-full px-4 py-3 bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-lg hover:shadow-lg transition-all font-medium flex items-center justify-center gap-2"
                  >
                    <Clock size={18} />
                    Missed Classes
                  </button>
                </div>
              </div>

              {/* Filter Panel */}
              {showFilters && (
                <div className="border-t border-gray-200 pt-4 mt-4 animate-fade-in">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Department Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Department
                      </label>
                      <select
                        value={filters.department}
                        onChange={(e) => setFilters({...filters, department: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="">All Departments</option>
                        {departments.map(dept => (
                          <option key={dept} value={dept}>{dept}</option>
                        ))}
                      </select>
                    </div>

                    {/* Status Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Status
                      </label>
                      <select
                        value={filters.status}
                        onChange={(e) => setFilters({...filters, status: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="all">All Status</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>

                    {/* Group Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Group
                      </label>
                      <select
                        value={filters.group}
                        onChange={(e) => setFilters({...filters, group: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="">All Groups</option>
                        {getAllGroups(students).map(g => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>

                    {/* Roll Range Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Roll Number Range
                      </label>
                      <div className="flex items-center space-x-2">
                        <input
                          type="number"
                          placeholder="From"
                          value={filters.rollFrom}
                          onChange={(e) => setFilters({...filters, rollFrom: e.target.value})}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                        />
                        <span className="text-gray-400">-</span>
                        <input
                          type="number"
                          placeholder="To"
                          value={filters.rollTo}
                          onChange={(e) => setFilters({...filters, rollTo: e.target.value})}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                        />
                      </div>
                    </div>

                    {/* Sort By */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Sort By
                      </label>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all hover:border-indigo-300 cursor-pointer"
                      >
                        <optgroup label="Name">
                          <option value="name-asc">Name (A-Z)</option>
                          <option value="name-desc">Name (Z-A)</option>
                        </optgroup>
                        <optgroup label="Enrollment">
                          <option value="enrollment-asc">Enrollment (0-9)</option>
                          <option value="enrollment-desc">Enrollment (9-0)</option>
                        </optgroup>
                        <optgroup label="Attendance">
                          <option value="attendance-high">Attendance (High to Low)</option>
                          <option value="attendance-low">Attendance (Low to High)</option>
                        </optgroup>
                        <optgroup label="System">
                          <option value="department">Department</option>
                          <option value="reg-newest">Registration (Newest First)</option>
                          <option value="reg-oldest">Registration (Oldest First)</option>
                        </optgroup>
                      </select>
                    </div>

                    {/* Face ID Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Face ID Registration
                      </label>
                      <select
                        value={filters.faceId}
                        onChange={(e) => setFilters({...filters, faceId: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="all">All</option>
                        <option value="registered">Registered</option>
                        <option value="not-registered">Not Registered</option>
                      </select>
                    </div>

                    {/* Fingerprint Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Fingerprint Registration
                      </label>
                      <select
                        value={filters.fingerprint}
                        onChange={(e) => setFilters({...filters, fingerprint: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="all">All</option>
                        <option value="registered">Registered</option>
                        <option value="not-registered">Not Registered</option>
                      </select>
                    </div>

                    {/* Voice ID Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Voice ID Registration
                      </label>
                      <select
                        value={filters.voiceId}
                        onChange={(e) => setFilters({...filters, voiceId: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="all">All</option>
                        <option value="registered">Registered</option>
                        <option value="not-registered">Not Registered</option>
                      </select>
                    </div>

                    {/* Device ID Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Device ID Status
                      </label>
                      <select
                        value={filters.deviceId}
                        onChange={(e) => setFilters({...filters, deviceId: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="all">All</option>
                        <option value="registered">Registered</option>
                        <option value="not-registered">Not Registered</option>
                      </select>
                    </div>

                    {/* NFC Card Filter */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        NFC Card Status
                      </label>
                      <select
                        value={filters.nfcCard}
                        onChange={(e) => setFilters({...filters, nfcCard: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        <option value="all">All</option>
                        <option value="registered">Registered</option>
                        <option value="not-registered">Not Registered</option>
                      </select>
                    </div>

                    {/* Attendance Range */}
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Attendance Range: {filters.attendanceMin}% - {filters.attendanceMax}%
                      </label>
                      <div className="flex items-center space-x-4">
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={filters.attendanceMin}
                          onChange={(e) => setFilters({...filters, attendanceMin: parseInt(e.target.value)})}
                          className="flex-1"
                        />
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={filters.attendanceMax}
                          onChange={(e) => setFilters({...filters, attendanceMax: parseInt(e.target.value)})}
                          className="flex-1"
                        />
                      </div>
                    </div>

                    {/* Date Range */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Date From
                      </label>
                      <input
                        type="date"
                        value={filters.dateFrom}
                        onChange={(e) => setFilters({...filters, dateFrom: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Date To
                      </label>
                      <input
                        type="date"
                        value={filters.dateTo}
                        onChange={(e) => setFilters({...filters, dateTo: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  {/* Clear Filters Button */}
                  {hasActiveFilters && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={clearFilters}
                        className="flex items-center space-x-2 px-4 py-2 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <X className="w-4 h-4" />
                        <span>Clear All Filters</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Active Filter Chips */}
              {hasActiveFilters && (
                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-gray-200">
                  {searchQuery && (
                    <div className="flex items-center space-x-1 bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-sm">
                      <span>Search: "{searchQuery}"</span>
                      <button onClick={() => setSearchQuery('')} className="hover:bg-indigo-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {filters.department && (
                    <div className="flex items-center space-x-1 bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm">
                      <span>Dept: {filters.department}</span>
                      <button onClick={() => setFilters({...filters, department: ''})} className="hover:bg-blue-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {filters.status !== 'all' && (
                    <div className="flex items-center space-x-1 bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm">
                      <span>Status: {filters.status}</span>
                      <button onClick={() => setFilters({...filters, status: 'all'})} className="hover:bg-green-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {filters.group && (
                    <div className="flex items-center space-x-1 bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-sm">
                      <span>Group: {filters.group}</span>
                      <button onClick={() => setFilters({...filters, group: ''})} className="hover:bg-indigo-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {(filters.rollFrom || filters.rollTo) && (
                    <div className="flex items-center space-x-1 bg-violet-100 text-violet-700 px-3 py-1 rounded-full text-sm">
                      <span>Roll: {filters.rollFrom || '1'} - {filters.rollTo || 'Max'}</span>
                      <button onClick={() => setFilters({...filters, rollFrom: '', rollTo: ''})} className="hover:bg-violet-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {(filters.attendanceMin !== 0 || filters.attendanceMax !== 100) && (
                    <div className="flex items-center space-x-1 bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-sm">
                      <span>Attendance: {filters.attendanceMin}%-{filters.attendanceMax}%</span>
                      <button onClick={() => setFilters({...filters, attendanceMin: 0, attendanceMax: 100})} className="hover:bg-purple-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {(filters.dateFrom || filters.dateTo) && (
                    <div className="flex items-center space-x-1 bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-sm">
                      <span>Date: {filters.dateFrom || 'Start'} to {filters.dateTo || 'End'}</span>
                      <button onClick={() => setFilters({...filters, dateFrom: '', dateTo: ''})} className="hover:bg-orange-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {filters.faceId !== 'all' && (
                    <div className="flex items-center space-x-1 bg-cyan-100 text-cyan-700 px-3 py-1 rounded-full text-sm">
                      <span>Face ID: {filters.faceId === 'registered' ? 'Registered' : 'Not Registered'}</span>
                      <button onClick={() => setFilters({...filters, faceId: 'all'})} className="hover:bg-cyan-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {filters.fingerprint !== 'all' && (
                    <div className="flex items-center space-x-1 bg-teal-100 text-teal-700 px-3 py-1 rounded-full text-sm">
                      <span>Fingerprint: {filters.fingerprint === 'registered' ? 'Registered' : 'Not Registered'}</span>
                      <button onClick={() => setFilters({...filters, fingerprint: 'all'})} className="hover:bg-teal-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {filters.voiceId !== 'all' && (
                    <div className="flex items-center space-x-1 bg-rose-100 text-rose-700 px-3 py-1 rounded-full text-sm">
                      <span>Voice ID: {filters.voiceId === 'registered' ? 'Registered' : 'Not Registered'}</span>
                      <button onClick={() => setFilters({...filters, voiceId: 'all'})} className="hover:bg-rose-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {filters.deviceId !== 'all' && (
                    <div className="flex items-center space-x-1 bg-slate-100 text-slate-700 px-3 py-1 rounded-full text-sm">
                      <span>Device ID: {filters.deviceId === 'registered' ? 'Registered' : 'Not Registered'}</span>
                      <button onClick={() => setFilters({...filters, deviceId: 'all'})} className="hover:bg-slate-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {filters.nfcCard !== 'all' && (
                    <div className="flex items-center space-x-1 bg-amber-100 text-amber-700 px-3 py-1 rounded-full text-sm">
                      <span>NFC Card: {filters.nfcCard === 'registered' ? 'Registered' : 'Not Registered'}</span>
                      <button onClick={() => setFilters({...filters, nfcCard: 'all'})} className="hover:bg-amber-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Students List */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    Students List
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    Showing {filteredAndSortedStudents.length} of {students.length} students
                  </p>
                  <div className="flex items-center space-x-4 mt-4">
                    <button
                      onClick={() => {
                        const allSelected = filteredAndSortedStudents.every(s => groupSelectedStudents[s.uid]);
                        const newSelection = { ...groupSelectedStudents };
                        filteredAndSortedStudents.forEach(s => {
                          newSelection[s.uid] = !allSelected;
                        });
                        setGroupSelectedStudents(newSelection);
                      }}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      {filteredAndSortedStudents.every(s => groupSelectedStudents[s.uid]) ? 'Deselect All visible' : 'Select All visible'}
                    </button>
                    {Object.values(groupSelectedStudents).some(v => v) && (
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-medium text-gray-600 bg-gray-100 px-3 py-1.5 rounded-lg">
                          {Object.values(groupSelectedStudents).filter(v => v).length} Selected
                        </span>
                        <button
                          onClick={() => setShowGroupAssignmentModal(true)}
                          className="text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg transition-colors flex items-center space-x-1 shadow-sm"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Manage Groups</span>
                        </button>
                        <button
                          onClick={async () => {
                            const selectedUids = Object.keys(groupSelectedStudents).filter(uid => groupSelectedStudents[uid]);
                            const selectedCount = selectedUids.length;
                            
                            if (window.confirm(`Are you sure you want to delete ${selectedCount} selected student(s)? This action cannot be undone.`)) {
                              setBulkProgress({
                                current: 0,
                                total: selectedCount,
                                title: 'Deleting Students',
                                subtitle: `Permanently removing ${selectedCount} records...`,
                                isVisible: true
                              });

                              try {
                                let completed = 0;
                                for (const uid of selectedUids) {
                                  await handleStudentDelete(uid);
                                  completed++;
                                  setBulkProgress(prev => ({ ...prev, current: completed }));
                                }
                                setGroupSelectedStudents({});
                              } catch (error) {
                                console.error('Error in bulk deletion:', error);
                                alert('An error occurred during bulk deletion. Some records may not have been removed.');
                                setBulkProgress(prev => ({ ...prev, isVisible: false }));
                              }
                            }
                          }}
                          className="text-xs font-semibold text-white bg-red-600 hover:bg-red-700 px-3 py-1.5 rounded-lg transition-colors flex items-center space-x-1 shadow-sm"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Selected</span>
                        </button>
                      </div>
                    )}
                  </div>
                  {teacherDisplayInfo.isFiltered && (
                    <div className="mt-2">
                      <p className="text-sm text-indigo-600 font-medium">
                        {teacherDisplayInfo.message}
                      </p>
                      {teacherDisplayInfo.assignments.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2">
                          {teacherDisplayInfo.assignments.map((assignment, index) => (
                            <span 
                              key={index}
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800"
                            >
                              {assignment.year} Year, {assignment.semester} Semester, Section {assignment.section}, {assignment.department}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <button
                  onClick={exportFilteredStudents}
                  className="flex items-center space-x-2 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Results</span>
                </button>
              </div>

              {filteredAndSortedStudents.length === 0 ? (
                <div className="text-center py-12">
                  <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    {teacherDisplayInfo.isFiltered && teacherDisplayInfo.assignments.length > 0 
                      ? 'No students in your assigned classes' 
                      : 'No students found'}
                  </h3>
                  <p className="text-gray-500 mb-4">
                    {teacherDisplayInfo.isFiltered && teacherDisplayInfo.assignments.length > 0 
                      ? `No students are enrolled in your assigned classes: ${teacherDisplayInfo.assignments.map(a => `${a.year} Year, ${a.semester} Semester, Section ${a.section}, ${a.department}`).join('; ')}`
                      : hasActiveFilters 
                        ? 'Try adjusting your search or filters' 
                        : 'No students have been added yet'}
                  </p>
                  {hasActiveFilters && (
                    <button
                      onClick={clearFilters}
                      className="text-indigo-600 hover:text-indigo-800 font-medium"
                    >
                      Clear all filters
                    </button>
                  )}
                  {teacherDisplayInfo.isFiltered && teacherDisplayInfo.assignments.length === 0 && !teacherData?.profile?.shortCode && (
                    <button
                      onClick={() => setShowSettingsModal(true)}
                      className="text-indigo-600 hover:text-indigo-800 font-medium"
                    >
                      Set Short Code
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredAndSortedStudents.map((student) => (
                    <div 
                      key={student.uid} 
                      className={`flex flex-col p-4 rounded-lg cursor-pointer transition-all hover:shadow-md border ${
                        groupSelectedStudents[student.uid] ? 'bg-indigo-50 border-indigo-200' : 'bg-gray-50 border-transparent hover:bg-gray-100'
                      }`}
                      onClick={() => { setSelectedStudent(student); setShowStudentModal(true); }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-4 flex-1">
                          <div 
                            className="flex items-center justify-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={groupSelectedStudents[student.uid] || false}
                              onChange={(e) => {
                                setGroupSelectedStudents(prev => ({
                                  ...prev,
                                  [student.uid]: e.target.checked
                                }));
                              }}
                              className="w-5 h-5 text-indigo-600 rounded-lg border-gray-300 focus:ring-indigo-500 transition-all cursor-pointer"
                            />
                          </div>
                          <div className="w-12 h-12 bg-gradient-to-br from-indigo-400 to-indigo-600 rounded-full flex items-center justify-center shadow-md flex-shrink-0">
                            <span className="text-lg font-bold text-white">
                              {student.fullName ? student.fullName.charAt(0).toUpperCase() : 'S'}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-gray-900 truncate">{student.fullName || 'Unknown Student'}</p>
                              {student.rollNo && (
                                <span className="text-[10px] font-bold bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded border border-indigo-100 uppercase">
                                  Roll: {student.rollNo}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 truncate">{student.email}</p>
                            <div className="flex items-center space-x-2 mt-1 flex-wrap">
                              <span className="text-xs text-gray-400">{student.enrollmentNo || 'N/A'}</span>
                              <span className="text-xs text-gray-300">•</span>
                              <span className="text-xs text-gray-400">Y: {student.yearOfStudy || '?'}, S: {student.yearSemester || '?'}</span>
                              <span className="text-xs text-gray-300">•</span>
                              <span className="text-xs text-gray-400">{student.department || 'N/A'}</span>
                              {student.group && (
                                <>
                                  <span className="text-xs text-gray-300">•</span>
                                  <span className="text-xs text-indigo-600 font-medium">{student.group}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
                      </div>
                      <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-200">
                        <div className="flex items-center space-x-2">
                          <div className={`w-2 h-2 rounded-full ${
                            student.status === 'active' ? 'bg-green-500' : 'bg-gray-400'
                          }`}></div>
                          <span className="text-xs text-gray-500 capitalize">{student.status || 'active'}</span>
                        </div>
                        <div className="flex items-center space-x-1">
                          <BarChart3 className="w-3 h-3 text-gray-400" />
                          <span className={`text-sm font-semibold ${
                            student.attendancePercentage >= 75 ? 'text-green-600' :
                            student.attendancePercentage >= 50 ? 'text-yellow-600' : 'text-red-600'
                          }`}>
                            {student.attendancePercentage || 0}% Today
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Archived Students Tab */}
        {activeTab === 'archived' && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-6 border-b border-gray-200 bg-gray-50/50 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Archived Students</h2>
                  <p className="text-sm text-gray-500">Manage students who have been removed from the active list</p>
                </div>
                <div className="bg-white px-4 py-2 rounded-lg border border-gray-200 flex items-center space-x-2">
                  <Archive className="w-5 h-5 text-indigo-500" />
                  <span className="font-semibold text-gray-700">{archivedStudents.length}</span>
                  <span className="text-gray-500 text-sm">Students Archived</span>
                </div>
              </div>

              {/* Dynamic Search Bar */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search archived students by name, email, student ID, or UID..."
                  value={archivedSearchQuery}
                  onChange={(e) => setArchivedSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all bg-white"
                />
                {archivedSearchQuery && (
                  <button
                    onClick={() => setArchivedSearchQuery('')}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              {archivedStudents.length === 0 ? (
                <div className="p-12 text-center">
                  <Archive className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900">No Archived Students</h3>
                  <p className="text-gray-500">Students you delete from the main list will appear here.</p>
                </div>
              ) : filteredArchivedStudents.length === 0 ? (
                <div className="p-12 text-center">
                  <Search className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900">No Results Found</h3>
                  <p className="text-gray-500">No archived students match your search query "{archivedSearchQuery}".</p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Student</th>
                      <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Archived Info</th>
                      <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filteredArchivedStudents.map((student) => (
                      <tr key={student.uid} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold overflow-hidden">
                              {student.profile?.profilePicture ? (
                                <img src={student.profile.profilePicture} alt="" className="w-full h-full object-cover" />
                              ) : (
                                student.profile?.name?.charAt(0) || 'S'
                              )}
                            </div>
                            <div>
                              <div className="text-sm font-bold text-gray-900">{student.profile?.name || 'Unknown Student'}</div>
                              <div className="text-xs text-gray-500">{student.profile?.studentId || student.uid}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">
                            Archived on: {student.archivedAt ? new Date(student.archivedAt).toLocaleDateString() : 'Unknown'}
                          </div>
                          <div className="text-xs text-gray-500">
                            By: {student.archivedBy || 'Unknown'}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right space-x-2">
                          <button
                            onClick={() => handleRestoreStudent(student.uid)}
                            className="inline-flex items-center px-3 py-1.5 bg-green-50 text-green-700 hover:bg-green-100 rounded-lg text-sm font-medium transition-colors"
                          >
                            <RefreshCcw className="w-4 h-4 mr-1.5" />
                            Restore
                          </button>
                          <button
                            onClick={() => handlePermanentDeleteStudent(student.uid)}
                            className="inline-flex items-center px-3 py-1.5 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-sm font-medium transition-colors"
                          >
                            <Trash2 className="w-4 h-4 mr-1.5" />
                            Permanent Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Elective Assignment Tab */}
        {activeTab === 'elective-assignment' && (
          <ElectiveAssignmentSection 
            students={allStudents} 
            teacherName={teacherData?.profile?.name}
          />
        )}

        {/* Mentor Assignment Tab */}
        {activeTab === 'mentor-assignment' && (
          <MentorAssignmentSection 
            students={allStudents} 
          />
        )}

        {/* Feedback Tab */}
        {activeTab === 'feedback' && (
          <FeedbackManagement students={students} />
        )}

        {/* Low Attendance Tab */}
        {activeTab === 'low-attendance' && (
          <div>
            <LowAttendanceSection students={students} teacherData={teacherData} />
          </div>
        )}

        {/* Pass Management Tab */}
        {activeTab === 'pass-management' && (
          <div>
            <StudentPassManagement />
          </div>
        )}

        {/* Grievance Redressal Tab */}
        {activeTab === 'grievance' && (
          <div>
            <GrievanceRedressalSection teacherUid={effectiveUid} />
          </div>
        )}

        {/* Customer Support Chat Tab */}
        {activeTab === 'customer-support' && (
          <TeacherSupportDashboard teacherName={teacherData?.profile?.name} />
        )}

        {/* Unfortunate Event Reporting Tab */}
        {activeTab === 'unfortunate-events' && (
          <UnfortunateEventReporting 
            teacherUid={effectiveUid} 
            teacherName={teacherData?.profile?.name || 'Teacher'} 
          />
        )}

        {/* Classes Tab */}
        {activeTab === 'classes' && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-gray-900">Today's Classes</h2>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setShowAuditModal(true)}
                  className="flex items-center gap-2 text-sm text-emerald-600 hover:text-emerald-800 font-medium bg-emerald-50 px-3 py-1.5 rounded-lg transition-colors"
                >
                  <Activity className="w-4 h-4" />
                  Attendance Audit
                </button>
                <button
                  onClick={() => setActiveTab('schedule-playground')}
                  className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                >
                  Open Schedule Playground
                </button>
              </div>
            </div>

            {/* Search Bar for Classes */}
            <div className="mb-6">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search classes by subject, room, time, group, period, year, semester, section..."
                  value={classSearchQuery}
                  onChange={(e) => setClassSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                />
                {classSearchQuery && (
                  <button
                    onClick={() => setClassSearchQuery('')}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>
            </div>

            {loadingClasses ? (
              <div className="text-center py-12">
                <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-600">Loading today's classes...</p>
              </div>
            ) : filteredClasses.length === 0 ? (
              <div className="text-center py-12">
                <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {todayClasses.length === 0 ? "No Classes Today" : "No Classes Match Your Search"}
                </h3>
                <p className="text-gray-500 mb-4">
                  {todayClasses.length === 0 ?
                    (!teacherData?.profile?.shortCode
                      ? "Please set a short code in your profile settings to view your classes."
                      : "You don't have any classes scheduled for today."
                    ) : "Try adjusting your search query."
                  }
                </p>
                {todayClasses.length === 0 && !teacherData?.profile?.shortCode && (
                  <button
                    onClick={() => setShowSettingsModal(true)}
                    className="text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    Set Short Code
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <style>{`
                  @keyframes pulse-glow {
                    0%, 100% {
                      box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.7);
                    }
                    50% {
                      box-shadow: 0 0 0 8px rgba(34, 197, 94, 0);
                    }
                  }

                  @keyframes slide-highlight {
                    0% {
                      background-position: 200% center;
                    }
                    100% {
                      background-position: -200% center;
                    }
                  }

                  .class-current {
                    background: linear-gradient(
                      90deg,
                      #dcfce7,
                      #86efac,
                      #4ade80,
                      #86efac,
                      #dcfce7
                    ) !important;
                    background-size: 200% 100% !important;
                    border-color: #22c55e !important;
                    animation: slide-highlight 3s ease-in-out infinite, pulse-glow 2s infinite !important;
                    box-shadow: 0 0 20px rgba(34, 197, 94, 0.3) !important;
                  }

                  @keyframes gentle-pulse {
                    0%, 100% {
                      box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.7);
                    }
                    50% {
                      box-shadow: 0 0 0 8px rgba(59, 130, 246, 0);
                    }
                  }

                  @keyframes border-pulse {
                    0%, 100% {
                      border-color: #3b82f6;
                      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
                    }
                    50% {
                      border-color: #1e40af;
                      background: linear-gradient(135deg, #bfdbfe, #93c5fd);
                    }
                  }

                  .class-next {
                    border-color: #3b82f6 !important;
                    animation: border-pulse 2s ease-in-out infinite, gentle-pulse 2s infinite !important;
                    background: linear-gradient(135deg, #dbeafe, #bfdbfe) !important;
                  }
                `}</style>
                {filteredClasses.map((class_) => {
                  const highlightStatus = getClassHighlightStatus(class_);
                  return (
                  <div 
                    key={class_.id} 
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border transition-all gap-4 ${
                      highlightStatus === 'current'
                        ? 'class-current'
                        : highlightStatus === 'next'
                        ? 'class-next'
                        : 'bg-gradient-to-r from-indigo-50 to-blue-50 border-indigo-100'
                    }`}
                  >
                    <div className="flex items-center space-x-4 min-w-0 flex-1">
                      <div className={`w-12 h-12 rounded-xl flex-shrink-0 flex items-center justify-center ${
                        highlightStatus === 'current'
                          ? 'bg-green-100'
                          : highlightStatus === 'next'
                          ? 'bg-blue-100'
                          : 'bg-indigo-100'
                      }`}>
                        <BookOpen className={`w-6 h-6 ${
                          highlightStatus === 'current'
                            ? 'text-green-600'
                            : highlightStatus === 'next'
                            ? 'text-blue-600'
                            : 'text-indigo-600'
                        }`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-gray-900 flex flex-wrap items-center gap-1">
                          {class_.subject}
                          {class_.isLab && (
                            <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[10px] font-bold rounded uppercase">Lab</span>
                          )}
                          {class_.isEvent && (
                            <span className="px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[10px] font-bold rounded uppercase">Event</span>
                          )}
                          {class_.isElective && (
                            <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded uppercase">Elective</span>
                          )}
                        </h3>
                        <p className="text-sm text-gray-600">
                          {class_.startTime} - {class_.endTime} •
                          {class_.labNumber ? ` Lab ${class_.labNumber}` :
                           class_.roomNumber ? ` Room ${class_.roomNumber}` : ' TBA'}
                          {class_.groupNumber && !class_.isEvent && ` • Group ${class_.groupNumber}`}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {class_.isEvent ? (
                            class_.description || 'Special Event'
                          ) : (
                            `${class_.config.year} Year • ${class_.config.semester} Semester • Section ${class_.config.section}`
                          )}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          {highlightStatus === 'current' && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-500 text-white text-xs font-bold rounded-full animate-pulse">
                              <span className="w-2 h-2 bg-white rounded-full"></span>
                              ONGOING
                            </span>
                          )}
                          {highlightStatus === 'next' && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-500 text-white text-xs font-bold rounded-full">
                              <span className="w-2 h-2 bg-white rounded-full"></span>
                              NEXT
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 flex-shrink-0">
                      <p className="text-sm font-medium text-gray-900">
                        {class_.isEvent ? 'Special Event' : `Period ${class_.periodNumber}`}
                      </p>
                      <button
                        onClick={() => handleToggleAttendance(class_)}
                        disabled={!isClassOngoing(class_) || attendanceToggling[class_.id]}
                        className={`text-xs font-medium px-4 py-2 rounded-lg transition-all whitespace-nowrap min-w-[140px] ${
                          !isClassOngoing(class_)
                            ? 'text-gray-400 bg-gray-100 cursor-not-allowed'
                            : isSessionActiveGlobally(class_.id)
                            ? 'text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm'
                            : 'text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm'
                        }`}
                      >
                        {attendanceToggling[class_.id] ? (
                          <span className="inline-flex items-center">
                            <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin mr-2"></span>
                            Updating...
                          </span>
                        ) : isSessionActiveGlobally(class_.id) ? (
                          'Attendance Active'
                        ) : (
                          'Take Attendance'
                        )}
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Auxiliary Tab */}
        {activeTab === 'auxiliary' && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-6">Auxiliary Actions</h2>
            
            {/* Shared Device Info */}
            {Object.keys(sharedRoomDevices).length > 0 && (
              <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0">
                    <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-semibold text-blue-900 mb-1">Shared Room Beacons</h3>
                    <p className="text-sm text-blue-700">
                      Some rooms show beacons shared by other teachers. You can add the first beacon to any room, but can only edit beacons that you originally added.
                      Shared beacons are marked as "Read-only" and display the teacher who added them.
                    </p>
                  </div>
                </div>
              </div>
            )}
            <div className="space-y-6">
              {/* Set Required Location */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Set Required Location</h3>
                <LocationPicker
                  onLocationSelect={handleLocationSelect}
                  initialLocation={requiredLocation.lat && requiredLocation.lng ? [requiredLocation.lat, requiredLocation.lng] : null}
                />
                <div className="mt-4 flex justify-end">
                  <button
                    onClick={handleSetLocation}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium"
                  >
                    Save Location
                  </button>
                </div>
              </div>

              {/* Bluetooth Device Configuration per Room */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Configure Bluetooth Devices by Room</h3>
                {getUniqueRooms().length === 0 ? (
                  <div className="text-sm text-gray-500 bg-gray-50 p-4 rounded-lg border border-gray-200">
                    <p>No rooms found in your schedule. Rooms with scheduled classes will appear here.</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {getUniqueRooms().map((roomName) => {
                      const deviceData = getDeviceForRoom(roomName);
                      return (
                        <div key={roomName} className="bg-gray-50 rounded-lg p-5 border border-gray-200">
                          <h4 className="text-md font-semibold text-gray-900 mb-4 flex items-center gap-2">
                            <span className="inline-flex items-center justify-center w-8 h-8 bg-indigo-100 text-indigo-600 rounded-full text-sm font-bold">
                              {roomName}
                            </span>
                            Room {roomName}
                            {deviceData?.sharedFrom && (
                              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                Shared by {deviceData.sharedFrom}
                              </span>
                            )}
                            {!deviceData?.isEditable && (
                              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                                Read-only
                              </span>
                            )}
                          </h4>
                          <div className="space-y-3 mb-4">
                            <input
                              type="text"
                              placeholder="Enter Bluetooth beacon name"
                              value={deviceData?.name || ''}
                              onChange={(e) => handleBluetoothDeviceChange(roomName, e.target.value)}
                              className={`w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent ${(deviceData && !deviceData.isEditable) ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                              disabled={deviceData && !deviceData.isEditable}
                            />
                            <input
                              type="text"
                              placeholder="Enter Bluetooth beacon ID (unique identifier)"
                              value={deviceData?.id || ''}
                              onChange={(e) => handleBluetoothDeviceIdChange(roomName, e.target.value)}
                              className={`w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent ${(deviceData && !deviceData.isEditable) ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                              disabled={deviceData && !deviceData.isEditable}
                            />
                          </div>
                          <div className="flex flex-col sm:flex-row gap-3">
                            <button
                              onClick={() => handleAutoDetectBluetooth(roomName)}
                              disabled={autoDetectingRoom === roomName || (deviceData && !deviceData.isEditable)}
                              className={`flex-1 px-4 py-2 ${
                                autoDetectingRoom === roomName || (deviceData && !deviceData.isEditable) ? 'bg-gray-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700'
                              } text-white rounded-lg transition-colors font-medium`}
                            >
                              {autoDetectingRoom === roomName ? 'Detecting...' : (deviceData && !deviceData.isEditable) ? 'Cannot Auto-Detect' : 'Auto-Detect Beacon'}
                            </button>
                            <button
                              onClick={() => handleManualBluetoothSave(roomName, deviceData?.name || '', deviceData?.id || '')}
                              disabled={deviceData && !deviceData.isEditable}
                              className={`flex-1 px-4 py-2 ${(deviceData && !deviceData.isEditable) ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'} text-white rounded-lg transition-colors font-medium`}
                            >
                              {(deviceData && !deviceData.isEditable) ? 'Cannot Save (Read-only)' : 'Save Beacon'}
                            </button>
                          </div>
                          {deviceData?.name && deviceData?.id && (
                            <div className={`text-sm p-3 rounded-lg border mt-4 ${
                              deviceData.sharedFrom
                                ? 'text-blue-600 bg-blue-50 border-blue-200'
                                : 'text-green-600 bg-green-50 border-green-200'
                            }`}>
                              <p className="font-medium">
                                {deviceData.sharedFrom
                                  ? `Configured by ${deviceData.sharedFrom}:`
                                  : 'Configured Device:'}
                              </p>
                              <p>Name: {deviceData.name}</p>
                              <p>ID: {deviceData.id}</p>
                              {deviceData && !deviceData.isEditable && (
                                  <p className="text-xs text-gray-500 mt-1">
                                    Note: This beacon was added by another teacher. Only the original teacher can modify it.
                                  </p>
                                )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Reports Tab */}
        {activeTab === 'reports' && (
          <div className="space-y-8">
            {/* Report Type Selection & Filters */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <h2 className="text-lg font-bold text-gray-900">Advanced Analytics & Reports</h2>
                <div className="flex gap-3">
                  <button
                    onClick={exportFilteredStudents}
                    className="flex items-center gap-2 px-4 py-2 bg-green-50 text-green-700 hover:bg-green-100 rounded-lg transition-colors font-medium text-sm"
                  >
                    <Download className="w-4 h-4" />
                    Export CSV
                  </button>
                </div>
              </div>
            </div>

            {/* Key Metrics Grid */}
            <div className="grid grid-cols-1 gap-6">
              {/* Overall Attendance Rate */}
              <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl border border-blue-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-gray-700">Overall Attendance</h3>
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-3xl font-bold text-blue-600 mb-2">
                  {loadingAttendanceData ? '--' : `${realTimeAttendance.averageAttendance}%`}
                </p>
                <p className="text-xs text-gray-600">
                  {students.length > 0 ? `${students.length} students tracked` : 'No students to track'}
                </p>
              </div>

              {/* Present Today */}
              <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-2xl border border-green-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-gray-700">Present Today</h3>
                  <CheckCircle className="w-4 h-4 text-green-600" />
                </div>
                <p className="text-3xl font-bold text-green-600 mb-2">
                  {loadingAttendanceData ? '--' : realTimeAttendance.presentToday}
                </p>
                <p className="text-xs text-gray-600">
                  {students.length > 0 && !loadingAttendanceData 
                    ? `${Math.round((realTimeAttendance.presentToday / students.length) * 100)}% attendance rate` 
                    : 'Calculating...'}
                </p>
              </div>

              {/* At Risk Students */}
              <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-2xl border border-red-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-gray-700">At Risk (&lt;60%)</h3>
                  <AlertCircle className="w-4 h-4 text-red-600" />
                </div>
                <p className="text-3xl font-bold text-red-600 mb-2">
                  {loadingAttendanceData ? '--' : students.filter(s => (s.attendancePercentage || 0) < 60).length}
                </p>
                <p className="text-xs text-gray-600">
                  {students.length > 0 
                    ? `${Math.round((students.filter(s => (s.attendancePercentage || 0) < 60).length / students.length) * 100)}% of total students` 
                    : 'No data'}
                </p>
              </div>

              {/* Good Performers */}
              <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-2xl border border-purple-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-gray-700">{"Good Attendance (>85%)"}</h3>
                  <Award className="w-4 h-4 text-purple-600" />
                </div>
                <p className="text-3xl font-bold text-purple-600 mb-2">
                  {loadingAttendanceData ? '--' : students.filter(s => (s.attendancePercentage || 0) > 85).length}
                </p>
                <p className="text-xs text-gray-600">
                  {students.length > 0 
                    ? `${Math.round((students.filter(s => (s.attendancePercentage || 0) > 85).length / students.length) * 100)}% of total students` 
                    : 'No data'}
                </p>
              </div>
            </div>

            {/* Attendance Distribution Chart */}
            <div className="grid grid-cols-1 gap-6">
              <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-bold text-gray-900 mb-6">Attendance Distribution</h2>
                {loadingAttendanceData ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-2"></div>
                    <span className="text-sm text-gray-500">Loading analysis...</span>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Excellent (>90%) */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 bg-emerald-500 rounded-full"></div>
                          <span className="text-sm font-medium text-gray-700">{"Excellent (>90%)"}</span>
                        </div>
                        <span className="text-sm font-bold text-emerald-600">
                          {students.filter(s => (s.attendancePercentage || 0) > 90).length}
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
                          style={{
                            width: `${students.length > 0 ? (students.filter(s => (s.attendancePercentage || 0) > 90).length / students.length) * 100 : 0}%`
                          }}
                        ></div>
                      </div>
                    </div>

                    {/* Good (75-90%) */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                          <span className="text-sm font-medium text-gray-700">Good (75-90%)</span>
                        </div>
                        <span className="text-sm font-bold text-blue-600">
                          {students.filter(s => {
                            const att = s.attendancePercentage || 0;
                            return att >= 75 && att <= 90;
                          }).length}
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                          style={{
                            width: `${students.length > 0 ? (students.filter(s => {
                              const att = s.attendancePercentage || 0;
                              return att >= 75 && att <= 90;
                            }).length / students.length) * 100 : 0}%`
                          }}
                        ></div>
                      </div>
                    </div>

                    {/* Average (60-75%) */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                          <span className="text-sm font-medium text-gray-700">Average (60-75%)</span>
                        </div>
                        <span className="text-sm font-bold text-yellow-600">
                          {students.filter(s => {
                            const att = s.attendancePercentage || 0;
                            return att >= 60 && att < 75;
                          }).length}
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-yellow-500 h-2 rounded-full transition-all duration-500"
                          style={{
                            width: `${students.length > 0 ? (students.filter(s => {
                              const att = s.attendancePercentage || 0;
                              return att >= 60 && att < 75;
                            }).length / students.length) * 100 : 0}%`
                          }}
                        ></div>
                      </div>
                    </div>

                    {/* Poor (less than 60%) */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                          <span className="text-sm font-medium text-gray-700">{"Poor (<60%)"}</span>
                        </div>
                        <span className="text-sm font-bold text-red-600">
                          {students.filter(s => (s.attendancePercentage || 0) < 60).length}
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-red-500 h-2 rounded-full transition-all duration-500"
                          style={{
                            width: `${students.length > 0 ? (students.filter(s => (s.attendancePercentage || 0) < 60).length / students.length) * 100 : 0}%`
                          }}
                        ></div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Class Performance Summary */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-bold text-gray-900 mb-6">Today's Classes</h2>
                {todayClasses.length === 0 ? (
                  <div className="text-center py-8">
                    <BookOpen className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-sm text-gray-500">No classes scheduled</p>
                  </div>
                ) : loadingAttendanceData ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-2"></div>
                    <span className="text-sm text-gray-500">Loading...</span>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-64 overflow-y-auto">
                    {todayClasses.map((class_) => {
                      const classAttendance = realTimeAttendance.presentToday > 0 && students.length > 0 
                        ? Math.round((realTimeAttendance.presentToday / students.length) * 100)
                        : 0;
                      
                      return (
                        <div key={class_.id} className="pb-3 border-b border-gray-100 last:border-0">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex-1">
                              <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                                {class_.subject}
                                {class_.isLab && (
                                  <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[8px] font-black rounded uppercase align-middle">Lab</span>
                                )}
                              </p>
                              <p className="text-xs text-gray-500">{class_.startTime} - {class_.endTime}</p>
                            </div>
                            <span className={`text-xs font-bold px-2 py-1 rounded-full ${
                              classAttendance >= 85 ? 'bg-green-100 text-green-700' :
                              classAttendance >= 75 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'
                            }`}>
                              {classAttendance}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Top Performers & At-Risk Students */}
            <div className="grid grid-cols-1 gap-6">
              {/* Top Performers */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <Award className="w-5 h-5 text-purple-600" />
                    Top Performers
                  </h2>
                  <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded-full font-medium">
                    Top 5
                  </span>
                </div>
                {loadingAttendanceData ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-2"></div>
                    <span className="text-sm text-gray-500">Loading...</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {[...students]
                      .sort((a, b) => (b.attendancePercentage || 0) - (a.attendancePercentage || 0))
                      .slice(0, 5)
                      .map((student, idx) => (
                        <div key={student.uid} className="flex items-center justify-between pb-3 border-b border-gray-100 last:border-0">
                          <div className="flex items-center gap-3">
                            <div className="w-6 h-6 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center text-xs font-bold">
                              {idx + 1}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="text-sm font-medium text-gray-900">{student.fullName}</p>
                                {student.rollNo && (
                                  <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1 rounded uppercase">
                                    {student.rollNo}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500">{student.enrollmentNo}</p>
                            </div>
                          </div>
                          <span className="text-sm font-bold text-purple-600">
                            {student.attendancePercentage || 0}%
                          </span>
                        </div>
                      ))}
                    {students.filter(s => (s.attendancePercentage || 0) > 85).length === 0 && (
                      <p className="text-center py-6 text-sm text-gray-500">No top performers yet</p>
                    )}
                  </div>
                )}
              </div>

              {/* At-Risk Students */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-red-600" />
                    Attention Required
                  </h2>
                  <span className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded-full font-medium">
                    &lt;60%
                  </span>
                </div>
                {loadingAttendanceData ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-2"></div>
                    <span className="text-sm text-gray-500">Loading...</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {[...students]
                      .filter(s => (s.attendancePercentage || 0) < 60)
                      .sort((a, b) => (a.attendancePercentage || 0) - (b.attendancePercentage || 0))
                      .slice(0, 5)
                      .map((student) => (
                        <div key={student.uid} className="flex items-center justify-between pb-3 border-b border-gray-100 last:border-0">
                          <div className="flex items-center gap-3">
                            <div className="w-6 h-6 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xs">
                              ⚠
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="text-sm font-medium text-gray-900">{student.fullName}</p>
                                {student.rollNo && (
                                  <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1 rounded uppercase">
                                    {student.rollNo}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500">{student.enrollmentNo}</p>
                            </div>
                          </div>
                          <span className="text-sm font-bold text-red-600">
                            {student.attendancePercentage || 0}%
                          </span>
                        </div>
                      ))}
                    {students.filter(s => (s.attendancePercentage || 0) < 60).length === 0 && (
                      <p className="text-center py-6 text-sm text-green-600 font-medium">✓ All students have good attendance!</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Detailed Student Report */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                <h2 className="text-lg font-bold text-gray-900">Detailed Student Report</h2>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className="flex items-center gap-2 px-3 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg transition-colors text-sm font-medium"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    {showFilters ? 'Hide' : 'Show'} Filters
                  </button>
                </div>
              </div>

              {/* Filters */}
              {showFilters && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 pb-6 border-b border-gray-200">
                  {/* Search */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-2 block">Search</label>
                    <input
                      type="text"
                      placeholder="Name, email, enrollment..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Department Filter */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-2 block">Department</label>
                    <select
                      value={filters.department}
                      onChange={(e) => setFilters({...filters, department: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">All Departments</option>
                      {departments.map((dept) => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>

                  {/* Attendance Range */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-2 block">Min Attendance %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={filters.attendanceMin}
                      onChange={(e) => setFilters({...filters, attendanceMin: parseInt(e.target.value) || 0})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Max Attendance */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-2 block">Max Attendance %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={filters.attendanceMax}
                      onChange={(e) => setFilters({...filters, attendanceMax: parseInt(e.target.value) || 100})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Sort By */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-2 block">Sort By</label>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="name-asc">Name (A-Z)</option>
                      <option value="name-desc">Name (Z-A)</option>
                      <option value="attendance">Attendance (High to Low)</option>
                      <option value="enrollment">Enrollment No</option>
                      <option value="department">Department</option>
                    </select>
                  </div>

                  {/* Status Filter */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-2 block">Status</label>
                    <select
                      value={filters.status}
                      onChange={(e) => setFilters({...filters, status: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="all">All</option>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>

                  {/* Clear Filters */}
                  {hasActiveFilters && (
                    <div className="flex items-end">
                      <button
                        onClick={clearFilters}
                        className="w-full px-3 py-2 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg transition-colors text-sm font-medium"
                      >
                        Clear Filters
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Student List */}
              <div className="space-y-3">
                {filteredAndSortedStudents.length === 0 ? (
                  <div className="text-center py-8 text-sm text-gray-500">
                    No students found matching your criteria
                  </div>
                ) : (
                  filteredAndSortedStudents.map((student) => (
                    <div key={student.uid} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-all hover:shadow-md">
                      <div className="flex items-center gap-3 mb-3 sm:mb-0">
                        <img
                          src={student.profile?.photoBase64 || getDefaultAvatar(student.fullName || 'User')}
                          alt={student.fullName}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-gray-900">{student.fullName}</p>
                            {student.rollNo && (
                              <span className="text-[10px] font-bold bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded border border-indigo-100 uppercase">
                                Roll: {student.rollNo}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500">{student.email}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-gray-400">{student.enrollmentNo || 'N/A'}</span>
                          <span className="text-xs text-gray-300">•</span>
                          <span className="text-xs text-gray-400">{student.department || 'N/A'}</span>
                          {student.group && (
                            <>
                              <span className="text-xs text-gray-300">•</span>
                              <span className="text-xs text-indigo-600 font-medium">{student.group}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold" style={{
                          backgroundColor: (student.attendancePercentage || 0) > 85 ? 'rgb(220, 252, 231)' :
                                          (student.attendancePercentage || 0) >= 75 ? 'rgb(254, 252, 232)' :
                                          (student.attendancePercentage || 0) >= 60 ? 'rgb(254, 241, 242)' :
                                          'rgb(254, 226, 226)',
                          color: (student.attendancePercentage || 0) > 85 ? 'rgb(34, 197, 94)' :
                                 (student.attendancePercentage || 0) >= 75 ? 'rgb(202, 138, 4)' :
                                 (student.attendancePercentage || 0) >= 60 ? 'rgb(225, 29, 72)' :
                                 'rgb(220, 38, 38)'
                        }}>
                          {student.attendancePercentage || 0}%
                        </div>
                        <span className={`text-xs font-semibold px-2 py-1 rounded-full ${
                          student.status === 'active'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}>
                          {student.status === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </div>
                    </div>
                  ))
                )}
              </div>

              {/* Pagination Info */}
              <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
                <p>
                  Showing <span className="font-semibold">{filteredAndSortedStudents.length}</span> of{' '}
                  <span className="font-semibold">{students.length}</span> students
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Schedule Playground Tab */}
        {activeTab === 'schedule-playground' && (
          <div className="space-y-8">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 text-center">
              <style>{`
                @keyframes float {
                  0%, 100% { transform: translateY(0px); }
                  50% { transform: translateY(-10px); }
                }
                .animate-float {
                  animation: float 3s ease-in-out infinite;
                }
                @keyframes glow {
                  0%, 100% { box-shadow: 0 0 20px rgba(99, 102, 241, 0.3); }
                  50% { box-shadow: 0 0 30px rgba(99, 102, 241, 0.6); }
                }
                .animate-glow {
                  animation: glow 2s ease-in-out infinite;
                }
              `}</style>
              <div className="animate-float">
                <Calendar className="w-20 h-20 text-indigo-600 mx-auto mb-6 animate-glow" />
              </div>
              <h2 className="text-3xl font-bold text-gray-900 mb-4 animate-fade-in">Schedule Playground</h2>
              <p className="text-lg text-gray-600 mb-6 animate-fade-in" style={{ animationDelay: '0.2s' }}>
                Experience our innovative scheduling tools designed for modern classrooms.
              </p>
              <div className="space-y-4 animate-fade-in" style={{ animationDelay: '0.4s' }}>
                <div className="flex items-center justify-center space-x-2 text-sm text-gray-500">
                  <span>✨</span>
                  <span>Modern Interface</span>
                  <span>•</span>
                  <span>Real-time Collaboration</span>
                  <span>•</span>
                  <span>Smart Scheduling</span>
                  <span>✨</span>
                </div>
                <p className="text-sm text-gray-500">Available on desktop devices only</p>
                <button
                  onClick={async () => {
                    if (window.innerWidth >= 768) {
                      // Generate temporary auth token for playground access
                      const currentFingerprint = await generateDeviceFingerprint();
                      
                      // Verify if current device is registered
                      const registeredDevices = teacherData?.devices || (teacherData?.deviceFingerprint ? [teacherData.deviceFingerprint] : []);
                      const isRegistered = registeredDevices.includes(currentFingerprint);
                      
                      const token = {
                        teacherId: effectiveUid,
                        teacherDeviceFingerprint: isRegistered ? currentFingerprint : (teacherData?.deviceFingerprint || ''),
                        timestamp: Date.now(),
                        nonce: Math.random().toString(36).substring(2, 15),
                        expiresAt: Date.now() + (5 * 60 * 1000) // 5 minutes
                      };
                      sessionStorage.setItem('schedulePlaygroundAuth', JSON.stringify(token));

                      window.open(window.location.href.split('#')[0] + '#schedule-playground', '_blank');
                    } else {
                      alert('Schedule Playground is only available on desktop devices.');
                    }
                  }}
                  className="px-8 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 transition-all duration-300 font-semibold text-lg shadow-lg hover:shadow-xl transform hover:scale-105"
                >
                  Open Playground
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tap to Attend Tab */}
        {activeTab === 'tap-to-attend' && (
          <div className="space-y-8">
            <style>{`
              @keyframes float-nfc {
                0%, 100% { transform: translateY(0) rotateZ(0deg); }
                50% { transform: translateY(-15px) rotateZ(2deg); }
              }
              .animate-float-nfc { animation: float-nfc 3.5s ease-in-out infinite; }
              
              @keyframes glow-pulse {
                0%, 100% { box-shadow: 0 0 20px rgba(34, 197, 94, 0.3), 0 0 40px rgba(34, 197, 94, 0.1); }
                50% { box-shadow: 0 0 40px rgba(34, 197, 94, 0.6), 0 0 60px rgba(34, 197, 94, 0.3); }
              }
              .animate-glow-pulse { animation: glow-pulse 2s ease-in-out infinite; }
              
              @keyframes bounce-phone {
                0%, 100% { transform: scale(1); }
                50% { transform: scale(1.08); }
              }
              .animate-bounce-phone { animation: bounce-phone 2s ease-in-out infinite; }
              
              @keyframes spin-slow {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
              }
              .animate-spin-slow { animation: spin-slow 8s linear infinite; }
              
              @keyframes lock-shake {
                0%, 100% { transform: translateX(0); }
                25% { transform: translateX(-3px); }
                75% { transform: translateX(3px); }
              }
              .animate-lock-shake { animation: lock-shake 0.5s ease-in-out; }
              
              @keyframes slide-up {
                from { opacity: 0; transform: translateY(20px); }
                to { opacity: 1; transform: translateY(0); }
              }
              .animate-slide-up { animation: slide-up 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
              
              .disabled-opacity { opacity: 0.4; }
              .enabled-opacity { opacity: 1; }
            `}</style>

            {tapToAttendEnabled ? (
              <div className="space-y-8">
                {/* Header Info Card */}
                <div className="bg-gradient-to-br from-green-50 via-emerald-50 to-cyan-50 rounded-3xl border-2 border-green-200 p-8 shadow-lg overflow-hidden relative">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-green-200 rounded-full opacity-20 -mr-10 -mt-10"></div>
                  <div className="absolute bottom-0 left-0 w-24 h-24 bg-cyan-200 rounded-full opacity-15 -ml-8 -mb-8"></div>
                  
                  <div className="relative z-10 flex items-start space-x-6">
                    <div className="flex-shrink-0">
                      <div className="w-16 h-16 bg-gradient-to-br from-green-400 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg transform animate-bounce-phone">
                        <Smartphone className="w-8 h-8 text-white" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <h3 className="text-2xl font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent mb-2">Tap to Attend Ready</h3>
                      <p className="text-gray-700 mb-4 font-medium">NFC-Powered Attendance System</p>
                      <p className="text-gray-600 mb-4 text-sm leading-relaxed">
                        Seamlessly mark student attendance by tapping their NFC-enabled cards. The system automatically detects the ongoing class and updates records in real-time.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="flex items-center space-x-2 bg-white/60 backdrop-blur px-3 py-2 rounded-lg border border-white/80">
                          <div className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse"></div>
                          <span className="text-xs font-semibold text-gray-700">Instant Marking</span>
                        </div>
                        <div className="flex items-center space-x-2 bg-white/60 backdrop-blur px-3 py-2 rounded-lg border border-white/80">
                          <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-pulse"></div>
                          <span className="text-xs font-semibold text-gray-700">Auto Detection</span>
                        </div>
                        <div className="flex items-center space-x-2 bg-white/60 backdrop-blur px-3 py-2 rounded-lg border border-white/80">
                          <div className="w-2.5 h-2.5 bg-purple-500 rounded-full animate-pulse"></div>
                          <span className="text-xs font-semibold text-gray-700">Real-time Sync</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Animated Phone Icon */}
                <div className="flex justify-center py-8">
                  <div className="relative">
                    <div className="w-28 h-28 bg-gradient-to-br from-green-400 via-emerald-500 to-cyan-600 rounded-[2.5rem] flex items-center justify-center shadow-2xl animate-float-nfc transform">
                      <Smartphone className="w-14 h-14 text-white animate-bounce-phone" />
                    </div>
                    <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-yellow-400 rounded-full flex items-center justify-center shadow-lg animate-pulse">
                      <div className="w-5 h-5 bg-yellow-600 rounded-full animate-spin-slow opacity-40"></div>
                    </div>
                    <div className="absolute -top-2 -left-2 w-8 h-8 bg-blue-400 rounded-full shadow-md animate-pulse"></div>
                  </div>
                </div>

                <div className="text-center space-y-3">
                  <h4 className="text-xl font-bold text-gray-900">Ready to Scan</h4>
                  <p className="text-gray-500 max-w-md mx-auto">Please bring a student card near the back of this device to mark attendance.</p>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-gray-200 p-12 text-center shadow-sm">
                <div className="w-20 h-20 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-6 text-gray-400">
                  <Smartphone className="w-10 h-10" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900 mb-3">Tap to Attend is Disabled</h3>
                <p className="text-gray-600 max-w-md mx-auto mb-8">
                  Enable NFC-based attendance in your settings to use this feature. This allows for quick, contact-less marking during classes.
                </p>
                <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-100 inline-flex items-center space-x-3 text-left">
                  <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-600">
                    <Settings className="w-5 h-5" />
                  </div>
                  <p className="text-sm text-indigo-900">
                    Go to <span className="font-semibold text-gray-700">Access Settings</span> to enable Tap to Attend and start marking attendance with NFC cards
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Event QR Scanner Tab */}
        {activeTab === 'event-qr' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 rounded-3xl p-8 shadow-2xl relative overflow-hidden border border-white/20">
              <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32 blur-3xl"></div>
              <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-400/10 rounded-full -ml-32 -mb-32 blur-3xl"></div>
              
              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/30 shadow-xl">
                      <Scan size={32} className="text-white" />
                    </div>
                    <div>
                      <h2 className="text-3xl font-black text-white tracking-tight">Event QR Scanner</h2>
                      <p className="text-blue-100/80 font-medium">Verify event entries instantly with encrypted codes</p>
                    </div>
                  </div>
                  
                  <div className="flex flex-wrap gap-3">
                    <div className="bg-white/10 backdrop-blur-md border border-white/20 px-4 py-2 rounded-full flex items-center gap-2">
                      <Shield size={14} className="text-blue-300" />
                      <span className="text-xs font-bold text-white uppercase tracking-wider">Secure Verification</span>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md border border-white/20 px-4 py-2 rounded-full flex items-center gap-2">
                      <CheckCircle size={14} className="text-emerald-400" />
                      <span className="text-xs font-bold text-white uppercase tracking-wider">Real-time Attendance</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white/5 backdrop-blur-xl border border-white/10 p-6 rounded-3xl md:max-w-xs">
                  <p className="text-blue-100/70 text-sm leading-relaxed mb-4">
                    Point your camera at a student's digital ticket or printed pass to verify their entry and mark attendance for special events.
                  </p>
                  <div className="flex items-center gap-3 p-3 bg-blue-500/20 rounded-2xl border border-blue-500/30">
                    <Camera size={20} className="text-blue-300" />
                    <span className="text-xs font-bold text-white">Scanner Active</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="max-w-2xl mx-auto w-full bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl shadow-indigo-500/10 border border-gray-100 dark:border-white/5 overflow-hidden">
              <div className="p-8">
                <EventQRScanner 
                  isOpen={activeTab === 'event-qr'} 
                  onClose={() => {}} 
                  isStandalone={true}
                  teacherUid={effectiveUid}
                  bypassTimeCheck={eventQrBypassTimeCheck}
                  setBypassTimeCheck={handleBypassToggle}
                />
              </div>
            </div>
          </div>
        )}
        {/* Student Security Control Tab */}
        {activeTab === 'student-security' && (
          <div className="space-y-8">
            <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl border border-indigo-200 p-6 shadow-sm">
              <div className="flex items-center space-x-3 mb-2">
                <Shield className="w-6 h-6 text-indigo-600" />
                <h2 className="text-2xl font-bold text-gray-900">Student Security Control</h2>
              </div>
              <p className="text-gray-600">Manage and restrict login step bypassing for selected students to ensure enhanced security.</p>
            </div>

            {/* Search and Selection Controls */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                <div className="flex-1 w-full">
                  <input
                    type="text"
                    placeholder="Search students by name, email, or enrollment..."
                    value={securitySearchQuery}
                    onChange={(e) => setSecuritySearchQuery(e.target.value)}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  onClick={() => {
                    const allSelected = Object.values(securitySelectedStudents).every(v => v);
                    const newSelection = {};
                    students.forEach(s => {
                      newSelection[s.uid] = !allSelected;
                    });
                    setSecuritySelectedStudents(newSelection);
                  }}
                  className="px-6 py-3 bg-indigo-100 hover:bg-indigo-200 text-indigo-700 rounded-xl font-medium transition-colors whitespace-nowrap"
                >
                  {Object.values(securitySelectedStudents).every(v => v) ? 'Deselect All' : 'Select All'}
                </button>
              </div>

              {/* Student List */}
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {students
                  .filter(s => {
                    const query = securitySearchQuery.toLowerCase();
                    return s.fullName?.toLowerCase().includes(query) ||
                      s.email?.toLowerCase().includes(query) ||
                      s.enrollmentNo?.toLowerCase().includes(query);
                  })
                  .map((student) => (
                    <div key={student.uid} className="flex items-center space-x-3 p-3 hover:bg-gray-50 rounded-lg border border-transparent hover:border-gray-200 transition-colors">
                      <input
                        type="checkbox"
                        checked={securitySelectedStudents[student.uid] || false}
                        onChange={(e) => {
                          setSecuritySelectedStudents(prev => ({
                            ...prev,
                            [student.uid]: e.target.checked
                          }));
                        }}
                        className="w-5 h-5 text-indigo-600 rounded focus:ring-2 focus:ring-indigo-500"
                      />
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">{student.fullName}</p>
                        <p className="text-sm text-gray-500">{student.email} • {student.enrollmentNo}</p>
                      </div>
                    </div>
                  ))}
                {students.filter(s => {
                  const query = securitySearchQuery.toLowerCase();
                  return s.fullName?.toLowerCase().includes(query) ||
                    s.email?.toLowerCase().includes(query) ||
                    s.enrollmentNo?.toLowerCase().includes(query);
                }).length === 0 && (
                  <p className="text-center text-gray-500 py-6">No students found</p>
                )}
              </div>
            </div>

            {/* Security Settings */}
            {Object.values(securitySelectedStudents).some(v => v) && (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center space-x-2">
                  <Lock className="w-5 h-5 text-indigo-600" />
                  <span>Security Settings for Selected Students</span>
                </h3>

                {(() => {
                  const selectedUids = Object.keys(securitySelectedStudents).filter(uid => securitySelectedStudents[uid]);
                  const selectedStudentObjects = students.filter(s => selectedUids.includes(s.uid));
                  return (
                    <div className="mb-6 p-4 bg-indigo-50 border border-indigo-200 rounded-xl">
                      <p className="text-sm text-indigo-900 mb-2">
                        <strong>Selected {selectedUids.length} student(s):</strong>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {selectedStudentObjects.map(student => (
                          <span key={student.uid} className="inline-block bg-indigo-100 text-indigo-800 text-xs px-3 py-1 rounded-full">
                            {student.fullName} ({student.enrollmentNo})
                          </span>
                        ))}
                      </div>
                      {selectedUids.length > 1 && (
                        <p className="text-xs text-indigo-700 mt-2">
                          <em>Showing settings from: {selectedStudentObjects[0]?.fullName}</em>
                        </p>
                      )}
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                  {[
                    { id: 'password', label: 'Password Step', description: 'Email & Password verification', icon: '🔐' },
                    { id: 'device', label: 'Device Step', description: 'Device registration verification', icon: '📱' },
                    { id: 'location', label: 'Location Step', description: 'Location verification', icon: '📍' },
                    { id: 'face', label: 'Face ID Step', description: 'Facial biometric auth', icon: '👤' },
                    { id: 'voice', label: 'Voice ID Step', description: 'Voice biometric auth', icon: '🎤' },
                    { id: 'fingerprint', label: 'Fingerprint Step', description: 'Fingerprint biometric auth', icon: '☝️' },
                    { id: 'biometric', label: 'Whole Biometric', description: 'Skip entire biometric step', icon: '🧬' },
                    { id: 'bluetooth', label: 'Bluetooth Step', description: 'Bypass for ALL rooms', icon: '📡' }
                  ].map(step => (
                    <div key={step.id} className="bg-gradient-to-br from-gray-50 to-white border border-gray-200 rounded-xl p-4">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{step.label}</p>
                          <p className="text-xs text-gray-500 mt-1">{step.description}</p>
                        </div>
                        <span className="text-xl">{step.icon}</span>
                      </div>
                      <label className="flex items-center space-x-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={securitySettings[step.id] || false}
                          onChange={(e) => {
                            setSecuritySettings(prev => {
                              const newSettings = {
                                ...prev,
                                [step.id]: e.target.checked
                              };
                              // Keep bluetooth and bleBypassAllRooms in sync
                              if (step.id === 'bluetooth') {
                                newSettings.bleBypassAllRooms = e.target.checked;
                              }
                              return newSettings;
                            });
                          }}
                          className="w-4 h-4 text-green-600 rounded focus:ring-2 focus:ring-green-500"
                        />
                        <span className="text-sm font-medium text-gray-700">Allow Bypass</span>
                      </label>
                    </div>
                  ))}
                </div>

                {/* Advanced Bluetooth Bypass Settings */}
                <div className="mb-6 p-5 bg-blue-50/50 border border-blue-100 rounded-2xl">
                  <div className="flex items-center space-x-2 mb-4">
                    <Bluetooth className="w-5 h-5 text-blue-600" />
                    <h4 className="font-bold text-gray-900">Advanced Bluetooth Bypass</h4>
                  </div>

                  <div className="space-y-4">
                    <label className="flex items-center space-x-3 p-3 bg-white border border-blue-200 rounded-xl cursor-pointer hover:bg-blue-50 transition-colors">
                      <input
                        type="checkbox"
                        checked={securitySettings.bleBypassAllRooms || false}
                        onChange={(e) => {
                          setSecuritySettings(prev => ({
                            ...prev,
                            bleBypassAllRooms: e.target.checked,
                            bluetooth: e.target.checked
                          }));
                        }}
                        className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                      />
                      <div>
                        <p className="font-semibold text-gray-900">Bypass for ALL Rooms</p>
                        <p className="text-xs text-gray-500">Students won't need BLE verification in any classroom</p>
                      </div>
                    </label>

                    {!securitySettings.bleBypassAllRooms && (
                      <div className="space-y-3">
                        <p className="text-sm font-semibold text-gray-700 ml-1">Or bypass for specific rooms:</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                          {getUniqueRooms().length > 0 ? (
                            getUniqueRooms().map(room => (
                              <label key={room} className="flex items-center space-x-2 p-2 bg-white border border-gray-200 rounded-lg cursor-pointer hover:border-blue-300 transition-colors">
                                <input
                                  type="checkbox"
                                  checked={securitySettings.bleBypassRooms?.[room] || false}
                                  onChange={(e) => {
                                    setSecuritySettings(prev => ({
                                      ...prev,
                                      bleBypassRooms: {
                                        ...(prev.bleBypassRooms || {}),
                                        [room]: e.target.checked
                                      }
                                    }));
                                  }}
                                  className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                                />
                                <span className="text-sm text-gray-700 truncate">{room}</span>
                              </label>
                            ))
                          ) : (
                            <p className="text-xs text-gray-500 italic col-span-full py-2">No rooms with configured beacons found</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
                  <p className="text-sm text-blue-900 mb-2">
                    <strong>Note:</strong> When "Allow Bypass" is enabled for a step, selected students can skip that login step. All steps are mandatory by default.
                  </p>
                  <p className="text-xs text-blue-800">
                    • Checkboxes show the existing settings from the first selected student
                    • Changes will be applied to ALL selected students
                    • Uncheck to remove bypass permissions
                  </p>
                </div>

                <button
                  onClick={async () => {
                    const selectedStudentUids = Object.keys(securitySelectedStudents).filter(uid => securitySelectedStudents[uid]);
                    if (selectedStudentUids.length === 0) return;

                    setSecuritySaving(true);
                    setBulkProgress({ 
                      current: 0, 
                      total: selectedStudentUids.length, 
                      title: 'Updating Security', 
                      subtitle: `Applying settings to ${selectedStudentUids.length} students...`,
                      isVisible: true 
                    });

                    try {
                      let completed = 0;
                      for (const uid of selectedStudentUids) {
                        const securityRef = ref(db, `users/${uid}/securitySettings`);
                        const updateData = {
                          allowPasswordBypass: securitySettings.password || false,
                          allowDeviceBypass: securitySettings.device || false,
                          allowLocationBypass: securitySettings.location || false,
                          allowFaceBypass: securitySettings.face || false,
                          allowVoiceBypass: securitySettings.voice || false,
                          allowFingerprintBypass: securitySettings.fingerprint || false,
                          allowBiometricBypass: securitySettings.biometric || false,
                          allowBluetoothBypass: securitySettings.bluetooth || false,
                          bleBypassAllRooms: securitySettings.bleBypassAllRooms || false,
                          bleBypassRooms: securitySettings.bleBypassRooms || {},
                          lastUpdatedBy: effectiveUid,
                          lastUpdatedAt: new Date().toISOString()
                        };

                        await update(securityRef, updateData).catch(() => {
                          // If update fails, try set instead
                          return set(securityRef, updateData);
                        });
                        
                        completed++;
                        setBulkProgress(prev => ({ ...prev, current: completed }));
                      }

                      // We don't alert here anymore, the Progress Bar has a continue button
                      setSecuritySelectedStudents({});
                      setSecuritySettings({});
                    } catch (error) {
                      console.error('Error saving security settings:', error);
                      alert('Error saving security settings. Please try again.');
                      setBulkProgress(prev => ({ ...prev, isVisible: false }));
                    } finally {
                      setSecuritySaving(false);
                    }
                  }}
                  disabled={securitySaving}
                  className="w-full px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:from-gray-400 disabled:to-gray-400 text-white rounded-xl font-semibold transition-all disabled:opacity-50"
                >
                  {securitySaving ? 'Saving...' : 'Save Security Settings'}
                </button>
              </div>
            )}

            {/* Info Section */}
            {Object.values(securitySelectedStudents).every(v => !v) && (
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 text-center">
                <Shield className="w-12 h-12 text-blue-600 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-blue-900 mb-2">Select Students to Manage Security</h3>
                <p className="text-sm text-blue-700">Choose one or more students from the list above to configure their login security restrictions.</p>
              </div>
            )}
          </div>
        )}

        {/* Registration Assistance Tab */}
        {activeTab === 'registration-assistance' && (
          <div className="space-y-8">
            <div className="bg-gradient-to-r from-teal-50 to-cyan-50 rounded-2xl border border-teal-200 p-6 shadow-sm">
              <div className="flex items-center space-x-3 mb-2">
                <UserPlus className="w-6 h-6 text-teal-600" />
                <h2 className="text-2xl font-bold text-gray-900">Registration Assistance</h2>
              </div>
              <p className="text-gray-600">Enable biometric bypass for students having trouble during registration. You can enable it globally for all students or for specific enrollment numbers.</p>
            </div>

            {/* Global Settings Section */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
                  <Zap className="w-5 h-5 text-amber-600" />
                  <span>Global Bypass Settings</span>
                </h3>
                {globalRegAssistLoading && <Loader className="w-5 h-5 text-teal-600 animate-spin" />}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={`p-4 rounded-xl border transition-all ${globalRegAssistFaceMatchBypass ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-200'}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${globalRegAssistFaceMatchBypass ? 'bg-amber-100' : 'bg-gray-100'}`}>
                        <Camera className={`w-5 h-5 ${globalRegAssistFaceMatchBypass ? 'text-amber-600' : 'text-gray-600'}`} />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">Global Face Match Bypass</p>
                        <p className="text-xs text-gray-500">Allow ANY student to bypass face check</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleGlobalRegAssistToggle('faceMatch', !globalRegAssistFaceMatchBypass)}
                      disabled={globalRegAssistLoading}
                      className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none ${
                        globalRegAssistFaceMatchBypass ? 'bg-amber-500' : 'bg-gray-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                          globalRegAssistFaceMatchBypass ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className={`p-4 rounded-xl border transition-all ${globalRegAssistFingerprintBypass ? 'bg-indigo-50 border-indigo-200' : 'bg-gray-50 border-gray-200'}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${globalRegAssistFingerprintBypass ? 'bg-indigo-100' : 'bg-gray-100'}`}>
                        <Fingerprint className={`w-5 h-5 ${globalRegAssistFingerprintBypass ? 'text-indigo-600' : 'text-gray-600'}`} />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">Global Fingerprint Bypass</p>
                        <p className="text-xs text-gray-500">Allow ANY student to bypass fingerprint</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleGlobalRegAssistToggle('fingerprint', !globalRegAssistFingerprintBypass)}
                      disabled={globalRegAssistLoading}
                      className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none ${
                        globalRegAssistFingerprintBypass ? 'bg-indigo-500' : 'bg-gray-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                          globalRegAssistFingerprintBypass ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className={`p-4 rounded-xl border transition-all ${globalRegAssistFaceRegistrationBypass ? 'bg-rose-50 border-rose-200' : 'bg-gray-50 border-gray-200'}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${globalRegAssistFaceRegistrationBypass ? 'bg-rose-100' : 'bg-gray-100'}`}>
                        <UserX className={`w-5 h-5 ${globalRegAssistFaceRegistrationBypass ? 'text-rose-600' : 'text-gray-600'}`} />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">Global Face Registration Bypass</p>
                        <p className="text-xs text-gray-500">Allow ANY student to skip face registration</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleGlobalRegAssistToggle('faceRegistration', !globalRegAssistFaceRegistrationBypass)}
                      disabled={globalRegAssistLoading}
                      className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none ${
                        globalRegAssistFaceRegistrationBypass ? 'bg-rose-500' : 'bg-gray-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                          globalRegAssistFaceRegistrationBypass ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {(globalRegAssistFaceMatchBypass || globalRegAssistFingerprintBypass || globalRegAssistFaceRegistrationBypass) && (
                <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start space-x-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-amber-800">
                    <span className="font-bold uppercase mr-1">Warning:</span>
                    Global bypass is currently active. This reduces registration security for all students.
                  </p>
                </div>
              )}
            </div>

            {/* Enrollment Input Section */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center space-x-2">
                <Search className="w-5 h-5 text-teal-600" />
                <span>Enter Enrollment Number</span>
              </h3>
              
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Enrollment Number</label>
                <input
                  type="text"
                  placeholder="e.g., EN2024001"
                  value={regAssistEnrollment}
                  onChange={(e) => setRegAssistEnrollment(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <p className="text-xs text-gray-500 mt-1">Enter the enrollment number that the student will use during registration</p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={searchRegAssistEnrollment}
                  disabled={regAssistLoading || !regAssistEnrollment.trim()}
                  className="px-6 py-3 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 disabled:from-gray-400 disabled:to-gray-400 text-white rounded-xl font-semibold transition-all disabled:opacity-50 flex items-center space-x-2"
                >
                  {regAssistLoading ? (
                    <>
                      <Loader className="w-5 h-5 animate-spin" />
                      <span>Checking...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-5 h-5" />
                      <span>Check / Create</span>
                    </>
                  )}
                </button>
                <button
                  onClick={clearRegAssist}
                  className="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-all"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Bypass Settings Section */}
            {regAssistEnrollment.trim() && (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
                <div className="flex items-center space-x-3 mb-6">
                  <div className="p-3 bg-gradient-to-br from-amber-100 to-orange-100 rounded-xl">
                    <Shield className="w-6 h-6 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">Configure Bypass Settings</h3>
                    <p className="text-sm text-gray-500">Enrollment: <span className="font-mono font-semibold text-teal-600">{regAssistEnrollment}</span></p>
                  </div>
                </div>

                {regAssistFound && (
                  <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                    <p className="text-sm text-green-700 flex items-center">
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Existing assistance settings found for this enrollment
                    </p>
                  </div>
                )}

                {/* Face Match Bypass Control */}
                <div className="mb-4 p-4 bg-gray-50 rounded-xl border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-amber-100 rounded-lg">
                        <Camera className="w-5 h-5 text-amber-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">Bypass Face Match Check</p>
                        <p className="text-sm text-gray-500">Allow student to register even if face matches existing student</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className={`text-sm font-medium ${regAssistFaceMatchBypass ? 'text-amber-600' : 'text-green-600'}`}>
                        {regAssistFaceMatchBypass ? 'Bypassed' : 'Normal'}
                      </span>
                      <button
                        onClick={() => setRegAssistFaceMatchBypass(!regAssistFaceMatchBypass)}
                        className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 ${
                          regAssistFaceMatchBypass ? 'bg-amber-500' : 'bg-green-500'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                            regAssistFaceMatchBypass ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Fingerprint Bypass Control */}
                <div className="mb-4 p-4 bg-gray-50 rounded-xl border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-indigo-100 rounded-lg">
                        <Fingerprint className="w-5 h-5 text-indigo-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">Bypass Fingerprint Registration</p>
                        <p className="text-sm text-gray-500">Allow student to complete registration without fingerprint</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className={`text-sm font-medium ${regAssistFingerprintBypass ? 'text-amber-600' : 'text-green-600'}`}>
                        {regAssistFingerprintBypass ? 'Bypassed' : 'Required'}
                      </span>
                      <button
                        onClick={() => setRegAssistFingerprintBypass(!regAssistFingerprintBypass)}
                        className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                          regAssistFingerprintBypass ? 'bg-amber-500' : 'bg-green-500'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                            regAssistFingerprintBypass ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Face Registration Bypass Control */}
                <div className="mb-6 p-4 bg-gray-50 rounded-xl border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-rose-100 rounded-lg">
                        <UserX className="w-5 h-5 text-rose-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">Bypass Face Registration</p>
                        <p className="text-sm text-gray-500">Allow student to complete registration without face ID</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className={`text-sm font-medium ${regAssistFaceRegistrationBypass ? 'text-amber-600' : 'text-green-600'}`}>
                        {regAssistFaceRegistrationBypass ? 'Bypassed' : 'Required'}
                      </span>
                      <button
                        onClick={() => setRegAssistFaceRegistrationBypass(!regAssistFaceRegistrationBypass)}
                        className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 ${
                          regAssistFaceRegistrationBypass ? 'bg-amber-500' : 'bg-green-500'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                            regAssistFaceRegistrationBypass ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Save Button */}
                <button
                  onClick={saveRegAssistSettings}
                  disabled={regAssistSaving}
                  className="w-full px-6 py-3 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 disabled:from-gray-400 disabled:to-gray-400 text-white rounded-xl font-semibold transition-all disabled:opacity-50 flex items-center justify-center space-x-2"
                >
                  {regAssistSaving ? (
                    <>
                      <Loader className="w-5 h-5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-5 h-5" />
                      <span>Save Assistance Settings</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Assistance List Section */}
            {regAssistAssistanceList.length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
                    <List className="w-5 h-5 text-teal-600" />
                    <span>Active Registration Assistance</span>
                  </h3>
                  <button
                    onClick={() => setShowAssistanceList(!showAssistanceList)}
                    className="text-sm text-teal-600 hover:text-teal-700 font-medium"
                  >
                    {showAssistanceList ? 'Hide' : 'Show'} ({regAssistAssistanceList.length})
                  </button>
                </div>

                {showAssistanceList && (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {regAssistAssistanceList.map((item) => (
                      <div key={item.enrollment} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div>
                          <p className="font-medium text-gray-900 font-mono">{item.enrollment}</p>
                          <div className="flex items-center space-x-3 text-xs text-gray-500 mt-1">
                            {item.faceMatchBypass && (
                              <span className="flex items-center text-amber-600">
                                <Camera className="w-3 h-3 mr-1" />
                                Face Bypass
                              </span>
                            )}
                            {item.fingerprintBypass && (
                              <span className="flex items-center text-indigo-600">
                                <Fingerprint className="w-3 h-3 mr-1" />
                                Fingerprint Bypass
                              </span>
                            )}
                            {item.faceRegistrationBypass && (
                              <span className="flex items-center text-rose-600">
                                <UserX className="w-3 h-3 mr-1" />
                                Face Reg Bypass
                              </span>
                            )}
                            {!item.faceMatchBypass && !item.fingerprintBypass && !item.faceRegistrationBypass && (
                              <span className="text-gray-400">No bypasses enabled</span>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => deleteRegAssistEntry(item.enrollment)}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete assistance"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Info Section */}
            {!regAssistEnrollment.trim() && regAssistAssistanceList.length === 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 text-center">
                <UserPlus className="w-12 h-12 text-blue-600 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-blue-900 mb-2">Help Students with Registration Issues</h3>
                <p className="text-sm text-blue-700 mb-4">Enter a student's enrollment number to enable bypass options for:</p>
                <div className="space-y-2 text-left max-w-md mx-auto">
                  <div className="flex items-center space-x-2 text-sm text-blue-800">
                    <Camera className="w-4 h-4" />
                    <span>Face ID matching issues (siblings, twins)</span>
                  </div>
                  <div className="flex items-center space-x-2 text-sm text-blue-800">
                    <Fingerprint className="w-4 h-4" />
                    <span>Devices without fingerprint sensors</span>
                  </div>
                  <div className="flex items-center space-x-2 text-sm text-blue-800">
                    <RefreshCcw className="w-4 h-4" />
                    <span>Re-registration scenarios</span>
                  </div>
                </div>
                <p className="text-xs text-blue-600 mt-4">
                  When a student enters this enrollment number during registration, the bypass settings will automatically apply.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Discrepancy Resolver Tab */}
        {activeTab === 'discrepancy-resolver' && (
          <DiscrepancyResolver 
            students={allStudents} 
            teacherAssignments={getTeacherTeachingAssignments()}
            teacherData={teacherData}
            onStudentClick={(student) => {
              setSelectedStudent(student);
              setShowStudentModal(true);
            }}
          />
        )}

        {/* Attendance Arcade Dashboard Tab */}
        {activeTab === 'attendance-arcade' && (
          <div className="space-y-8">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 text-center">
              <style>{`
                @keyframes float {
                  0%, 100% { transform: translateY(0px); }
                  50% { transform: translateY(-10px); }
                }
                .animate-float {
                  animation: float 3s ease-in-out infinite;
                }
                @keyframes glow {
                  0%, 100% { box-shadow: 0 0 20px rgba(168, 85, 247, 0.3); }
                  50% { box-shadow: 0 0 30px rgba(168, 85, 247, 0.6); }
                }
                .animate-glow {
                  animation: glow 2s ease-in-out infinite;
                }
              `}</style>
              <div className="animate-float">
                <Award className="w-20 h-20 text-purple-600 mx-auto mb-6 animate-glow" />
              </div>
              <h2 className="text-3xl font-bold text-gray-900 mb-4 animate-fade-in">Attendance Arcade Dashboard</h2>
              <p className="text-lg text-gray-600 mb-6 animate-fade-in" style={{ animationDelay: '0.2s' }}>
                Challenge yourself with our interactive attendance marking games designed for modern educators.
              </p>
              <div className="space-y-4 animate-fade-in" style={{ animationDelay: '0.4s' }}>
                <div className="flex items-center justify-center space-x-2 text-sm text-gray-500">
                  <span>🎮</span>
                  <span>Speed Challenges</span>
                  <span>•</span>
                  <span>Accuracy Tests</span>
                  <span>•</span>
                  <span>Competitive Leaderboards</span>
                  <span>🎮</span>
                </div>
                <p className="text-sm text-gray-500">Available on desktop devices only</p>
                <button
                  onClick={() => {
                    if (window.innerWidth >= 768) {
                      // Generate temporary auth token for arcade access
                      const token = {
                        teacherId: effectiveUid,
                        teacherName: teacherData?.profile?.name || teacherData?.fullName || teacherData?.name || 'Teacher',
                        teacherDeviceFingerprint: teacherData?.deviceFingerprint,
                        timestamp: Date.now(),
                        nonce: Math.random().toString(36).substring(2, 15),
                        expiresAt: Date.now() + (5 * 60 * 1000) // 5 minutes
                      };
                      sessionStorage.setItem('attendanceArcadeAuth', JSON.stringify(token));

                      // Open in new tab like Schedule Playground
                      window.open(window.location.href.split('#')[0] + '#attendance-arcade', '_blank');
                    } else {
                      alert('Attendance Arcade Dashboard is only available on desktop devices.');
                    }
                  }}
                  className="px-8 py-4 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white rounded-xl hover:shadow-2xl transition-all duration-300 transform hover:scale-105 p-6 border border-purple-400/30 group"
                >
                  Open Arcade Dashboard
                </button>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  </div>

      {/* Session Conflict Modal */}
      <SessionConflictModal
        isOpen={showSessionConflictModal}
        onCloseOther={handleCloseOtherSession}
        onContinueHere={handleContinueHere}
        onCloseAll={handleCloseAllSessions}
        conflictInfo={sessionConflictInfo}
        isLoading={handlingSessionConflict}
      />

      {/* Tap to Attend Modal */}
      {showTapToAttendModal && (
        <TapToAttend
          tapToAttendEnabled={tapToAttendEnabled}
          onClose={() => setShowTapToAttendModal(false)}
          teacherData={teacherData}
          students={allStudents}
        />
      )}

      {/* Forgotten Attendance Modal */}
      {showForgottenAttendanceModal && (
        <ForgottenAttendanceModal
          onClose={() => setShowForgottenAttendanceModal(false)}
          students={allStudents}
          teacherData={teacherData}
        />
      )}

      {/* Teacher Routine Viewer */}
      <TeacherRoutineViewer
        isOpen={showRoutineViewer}
        onClose={() => setShowRoutineViewer(false)}
        teacherData={teacherData}
      />

      {!showRoutineViewer && portraitWarningEnabled && <PortraitWarning />}

      <ModernProgressBar
        isVisible={bulkProgress.isVisible}
        progress={bulkProgress.current}
        total={bulkProgress.total}
        title={bulkProgress.title}
        subtitle={bulkProgress.subtitle}
        isError={bulkProgress.isError}
        onComplete={() => setBulkProgress(prev => ({ ...prev, isVisible: false, isError: false }))}
      />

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
    </div>
  );
};

export default TeacherDashboard;
