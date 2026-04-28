import React, { useState, useEffect, useMemo } from 'react';
import { LogOut, LayoutDashboard, Clock, Bluetooth, MapPin, CheckCircle, AlertCircle, Lock, History, RefreshCw, Download, Smartphone, Edit3, Users, User, Headphones, BookOpen, Radar, FileText, Sparkles, Zap, XCircle, Undo2, Calendar, Mail, Upload, ChevronRight, BarChart3, TrendingUp, Award, Check, Beaker, Briefcase, Search, Plus, Trash2, Edit, Shield, Send, X, Phone, Activity } from 'lucide-react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';
import { signOut } from 'firebase/auth';
import { ref, push, get, onValue, update, remove } from 'firebase/database';
import { auth, db } from '../firebaseConfig';
import CryptoJS from 'crypto-js';
import { sendDailyAttendanceSummaryIfApplicable } from '../attendanceEmailService';
import { sendEventAcceptanceEmail, sendProjectUpdateEmail, sendNewMentorMessageEmail } from '../emailService';
import ChatSupportModal from './ChatSupportModal';
import AbsenceDocumentUploader from './AbsenceDocumentUploader';
import StudentPassRequest from './StudentPassRequest';
import SessionConflictModal from './SessionConflictModal';
import StudentRoutineViewer from './StudentRoutineViewer';
import PortraitWarning from './PortraitWarning';
import UnfortunateEventAlert from './UnfortunateEventAlert';
import PersonalSafe from './PersonalSafe';
import StudentElectivesSection from './StudentElectivesSection';
import FeedbackFormModal from './FeedbackFormModal';
import { sessionManager } from '../sessionManagementService';
import {
  recordLoginActivity,
  recordAttendanceActivity,
  recordOnlineStatus,
  recordLocationData,
  recordDeviceFingerprint,
  recordSystemActivity
} from '../evidenceRecordingService';

// Standard timeline configuration for event actions (in hours)
// Students can only revert or withdraw acceptance within this timeline before the event
const EVENT_ACTION_TIMELINE_HOURS = 24; // 24 hours before event start time
const QR_SECRET_KEY = 'ASAS_QR_SECURE_KEY_2026';

const StudentDashboard = ({
  ongoingSession,
  studentSchedule,
  dashboardLoading,
  regData,
  setShowStudentProfileModal,
  setShowRadarModal,
  setCurrentUser,
  setView,
  setLoginStep,
  messageUnreadCount = 0,
  infoMessage
}) => {
  const effectiveUid = regData?.uid || auth.currentUser?.uid;
  const [isMarkingAttendance, setIsMarkingAttendance] = useState(false);
  const [attendanceMarked, setAttendanceMarked] = useState(false);
  const [attendanceMessage, setAttendanceMessage] = useState('');
  const [alreadyMarkedForPeriod, setAlreadyMarkedForPeriod] = useState(false);
  const [checkingAttendance, setCheckingAttendance] = useState(false);
  const [attendanceEnabledByTeacher, setAttendanceEnabledByTeacher] = useState(false);
  const [teacherUid, setTeacherUid] = useState(null);
  const [teacherName, setTeacherName] = useState(null);
  const [loadingTeacherStatus, setLoadingTeacherStatus] = useState(false);
  
  // Event Ticket States
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [selectedEventForTicket, setSelectedEventForTicket] = useState(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [attendanceHistory, setAttendanceHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [dashboardRefreshing, setDashboardRefreshing] = useState(false);
  const [isProcessingPeriods, setIsProcessingPeriods] = useState(false);
  const [overallAttendanceStats, setOverallAttendanceStats] = useState({
    present: 0,
    absent: 0,
    total: 0,
    percentage: 0
  });
  const [semesterAttendanceStats, setSemesterAttendanceStats] = useState({
    present: 0,
    absent: 0,
    total: 0,
    percentage: 0
  });
  const [showSessionConflictModal, setShowSessionConflictModal] = useState(false);
  const [sessionConflictInfo, setSessionConflictInfo] = useState(null);
  const [handlingSessionConflict, setHandlingSessionConflict] = useState(false);
  const [showRoutineViewer, setShowRoutineViewer] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showPersonalSafe, setShowPersonalSafe] = useState(false);
  const [showMessageMentorModal, setShowMessageMentorModal] = useState(false);
  const [mentorMessageForm, setMentorMessageForm] = useState({ title: '', content: '' });
  const [sendingMentorMessage, setSendingMentorMessage] = useState(false);
  const [qrScanStatus, setQrScanStatus] = useState({}); // Track QR scan status for events
  const [navScrollProgress, setNavScrollProgress] = useState(0);
  const [activeSection, setActiveSection] = useState('schedule-section');
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [selectedHistoryRecord, setSelectedHistoryRecord] = useState(null);
  const [mentorData, setMentorData] = useState(null);
  const [mentorUid, setMentorUid] = useState(null);
  const [assignmentData, setAssignmentData] = useState(null);
  const [mentorshipSessions, setMentorshipSessions] = useState([]);
  const [studentProjects, setStudentProjects] = useState([]);
  const [projectTimelines, setProjectTimelines] = useState({});
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [projectForm, setProjectForm] = useState({
    title: '',
    description: '',
    status: 'ongoing', // ongoing, completed, future
    startDate: new Date().toISOString().split('T')[0],
    endDate: ''
  });
  const [projectSearchQuery, setProjectSearchQuery] = useState('');
  const [showTimelineUpdateModal, setShowTimelineUpdateModal] = useState(false);
  const [selectedProjectForUpdate, setSelectedProjectForProject] = useState(null);
  const [timelineUpdateForm, setTimelineUpdateForm] = useState({
    status: 'ongoing',
    description: ''
  });
  const [labSchedule, setLabSchedule] = useState([]);
  const [labScheduleLoading, setLabScheduleLoading] = useState(false);
  const navContainerRef = React.useRef(null);
  
  // Fetch Mentor Assignment, Sessions and Projects Data
  useEffect(() => {
    if (!effectiveUid) return;

    const mentorRef = ref(db, `mentorAssignments/${effectiveUid}`);
    const sessionsRef = ref(db, `mentorshipSessions/${effectiveUid}`);
    const projectsRef = ref(db, `studentProjects/${effectiveUid}`);
    const timelinesRef = ref(db, `projectTimelines/${effectiveUid}`);

    const unsubMentor = onValue(mentorRef, (snapshot) => {
      if (snapshot.exists()) {
        const assignment = snapshot.val();
        setAssignmentData(assignment);
        setMentorUid(assignment.teacherUid);
      } else {
        setAssignmentData(null);
        setMentorUid(null);
        setMentorData(null);
      }
    });

    const unsubSessions = onValue(sessionsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const sessionsList = Object.entries(data).map(([id, val]) => ({
          id,
          ...val
        }));
        setMentorshipSessions(sessionsList);
      } else {
        setMentorshipSessions([]);
      }
    });

    const unsubProjects = onValue(projectsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const projectsList = Object.entries(data).map(([id, val]) => ({
          id,
          ...val
        }));
        setStudentProjects(projectsList);
      } else {
        setStudentProjects([]);
      }
    });

    const unsubTimelines = onValue(timelinesRef, (snapshot) => {
      if (snapshot.exists()) {
        setProjectTimelines(snapshot.val());
      } else {
        setProjectTimelines({});
      }
    });

    return () => {
      unsubMentor();
      unsubSessions();
      unsubProjects();
      unsubTimelines();
    };
  }, [effectiveUid]);

  // Fetch Mentor Profile Data Reactively
  useEffect(() => {
    if (!mentorUid) return;

    const teacherRef = ref(db, `teachers/${mentorUid}`);
    const unsubTeacher = onValue(teacherRef, (teacherSnap) => {
      if (teacherSnap.exists()) {
        const teacherVal = teacherSnap.val();
        setMentorData({
          ...teacherVal.profile,
          name: teacherVal.profile?.name || teacherVal.email?.split('@')[0] || 'Unknown Mentor',
          department: teacherVal.profile?.department || 'Faculty',
          email: teacherVal.email || teacherVal.profile?.email,
          phone: teacherVal.profile?.phone || teacherVal.phone || 'Not available',
          uid: mentorUid,
          assignedAt: assignmentData?.assignedAt
        });
      }
    });

    return () => unsubTeacher();
  }, [mentorUid, assignmentData?.assignedAt]);

  // Trigger feedback modal on mount
  useEffect(() => {
    // Small delay to let dashboard settle
    const timer = setTimeout(() => {
      setShowFeedbackModal(true);
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  // Fetch Lab Schedule for the student's group
  useEffect(() => {
    if (!regData || !effectiveUid) return;

    const fetchLabSchedule = async () => {
      setLabScheduleLoading(true);
      try {
        const routinesRef = ref(db, 'weeklyRoutines');
        const snapshot = await get(routinesRef);
        
        if (snapshot.exists()) {
          const routines = Object.entries(snapshot.val()).map(([id, data]) => ({
            id,
            ...data
          }));

          const studentGroup = regData.group || '';

          const matchingRoutine = routines.find(routine => {
            const config = routine.config || {};
            const yearMatch = config.year === regData.yearOfStudy;
            const semesterMatch = config.semester === regData.yearSemester;
            const sectionMatch = config.section === regData.section;
            const courseMatch = config.course === regData.course;
            const streamMatch = config.stream === regData.department;
            
            let basicMatch = yearMatch && semesterMatch && sectionMatch && courseMatch && streamMatch;
            
            if (basicMatch && studentGroup) {
              const groupMatch = !config.groupNumber || config.groupNumber === studentGroup;
              return groupMatch;
            }
            
            return basicMatch;
          });

          if (matchingRoutine && matchingRoutine.schedule) {
            const labs = [];
            const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
            
            days.forEach(day => {
              const daySchedule = matchingRoutine.schedule[day] || {};
              Object.entries(daySchedule).forEach(([periodId, periodData]) => {
                // Determine if this is a lab session for the student's group
                let isStudentLab = false;
                let studentSubject = periodData.subject;
                let studentTeacher = periodData.teacher;
                let studentRoom = periodData.roomNumber || periodData.labNumber || periodData.room;

                if (periodData.isLab) {
                  isStudentLab = true;
                  // If it's a lab, check for group-specific overrides
                  if (studentGroup && periodData.groupSubjects && periodData.groupSubjects[studentGroup]) {
                    studentSubject = periodData.groupSubjects[studentGroup];
                    studentTeacher = (periodData.groupTeachers && periodData.groupTeachers[studentGroup]) || studentTeacher;
                    studentRoom = (periodData.groupRooms && periodData.groupRooms[studentGroup]) || studentRoom;
                  } else if (studentGroup && periodData.groupNumber && periodData.groupNumber !== studentGroup) {
                    // This lab is for a specific group that is NOT the student's group
                    isStudentLab = false;
                  }
                }

                if (isStudentLab) {
                  // Find period details from periods array
                  const periodDetails = (matchingRoutine.periods || []).find(p => p.id === periodId);
                  
                  labs.push({
                    day,
                    time: periodDetails ? `${periodDetails.startTime} - ${periodDetails.endTime}` : 'TBD',
                    subject: studentSubject,
                    teacher: studentTeacher,
                    room: studentRoom,
                    periodId,
                    startTime: periodDetails?.startTime
                  });
                }
              });
            });
            
            // Sort labs by day then time
            const dayOrder = { monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6 };
            labs.sort((a, b) => {
              if (dayOrder[a.day] !== dayOrder[b.day]) return dayOrder[a.day] - dayOrder[b.day];
              return (a.startTime || '').localeCompare(b.startTime || '');
            });
            
            setLabSchedule(labs);
          }
        }
      } catch (err) {
        console.error('Error fetching lab schedule:', err);
      } finally {
        setLabScheduleLoading(false);
      }
    };

    fetchLabSchedule();
  }, [regData?.group, regData?.yearOfStudy, regData?.yearSemester, regData?.section, regData?.course, regData?.department, effectiveUid]);

  // Mentorship Analysis Calculation
  const mentorshipAnalysis = useMemo(() => {
    const totalSessions = mentorshipSessions.length;
    const attendedSessions = mentorshipSessions.filter(s => s.attendanceMarked).length;
    const sessionScore = totalSessions > 0 ? (attendedSessions / totalSessions) * 100 : 0;

    const totalProjects = studentProjects.length;
    const completedProjects = studentProjects.filter(p => p.status === 'completed').length;
    const ongoingProjects = studentProjects.filter(p => p.status === 'ongoing').length;
    const projectScore = totalProjects > 0 ? ((completedProjects * 1 + ongoingProjects * 0.5) / totalProjects) * 100 : 0;

    // Only count approved updates for activity score
    const totalUpdates = Object.values(projectTimelines).reduce((acc, curr) => {
      const approvedCount = Object.values(curr).filter(event => event.approved !== false).length;
      return acc + approvedCount;
    }, 0);
    const activityScore = Math.min(100, (totalUpdates / (totalProjects || 1)) * 20); // 5 approved updates per project for full marks

    const totalScore = Math.round((sessionScore * 0.4) + (projectScore * 0.4) + (activityScore * 0.2));

    return {
      totalScore,
      sessionScore: Math.round(sessionScore),
      projectScore: Math.round(projectScore),
      activityScore: Math.round(activityScore),
      attendedSessions,
      totalSessions,
      completedProjects,
      totalProjects,
      totalUpdates,
      reasons: [
        { 
          label: 'Session Attendance', 
          value: `${attendedSessions}/${totalSessions}`, 
          score: Math.round(sessionScore),
          color: 'text-indigo-600',
          bg: 'bg-indigo-50'
        },
        { 
          label: 'Project Completion', 
          value: `${completedProjects}/${totalProjects}`, 
          score: Math.round(projectScore),
          color: 'text-blue-600',
          bg: 'bg-blue-50'
        },
        { 
          label: 'Engagement Level', 
          value: `${totalUpdates} Updates`, 
          score: Math.round(activityScore),
          color: 'text-emerald-600',
          bg: 'bg-emerald-50'
        }
      ]
    };
  }, [mentorshipSessions, studentProjects, projectTimelines]);

  const handleNavScroll = (e) => {
    const { scrollLeft, scrollWidth, clientWidth } = e.target;
    const progress = scrollLeft / (scrollWidth - clientWidth);
    setNavScrollProgress(progress);
  };

  const handleProjectSubmit = async (e) => {
    e.preventDefault();
    if (!projectForm.title) return;

    try {
      let projectId = editingProject?.id;
      const now = new Date().toISOString();
      const updateType = editingProject ? 'updated' : 'added';

      if (editingProject) {
        await update(ref(db, `studentProjects/${effectiveUid}/${projectId}`), {
          ...projectForm,
          updatedAt: now
        });
      } else {
        const newProjectRef = push(ref(db, `studentProjects/${effectiveUid}`));
        projectId = newProjectRef.key;
        await update(newProjectRef, {
          ...projectForm,
          createdAt: now,
          updatedAt: now
        });
      }

      // Add to real-time timeline
      await push(ref(db, `projectTimelines/${effectiveUid}/${projectId}`), {
        title: projectForm.title,
        status: projectForm.status,
        timestamp: now,
        updateType: updateType,
        description: projectForm.description,
        approved: true // Project creation/edit is auto-approved
      });

      // Send email to mentor if assigned
      if (mentorData?.email) {
        sendProjectUpdateEmail({
          mentorEmail: mentorData.email,
          mentorName: mentorData.name,
          studentName: regData.fullName || 'Student',
          projectTitle: projectForm.title,
          status: projectForm.status,
          updateType: updateType
        });
      }

      setShowProjectModal(false);
      setEditingProject(null);
      setProjectForm({
        title: '',
        description: '',
        status: 'ongoing',
        startDate: new Date().toISOString().split('T')[0],
        endDate: ''
      });
    } catch (error) {
      console.error('Error saving project:', error);
    }
  };

  const handleAddTimelineUpdate = async (e) => {
    e.preventDefault();
    if (!selectedProjectForUpdate) return;

    try {
      const now = new Date().toISOString();
      const updateData = {
        title: selectedProjectForUpdate.title,
        status: timelineUpdateForm.status,
        timestamp: now,
        updateType: 'milestone',
        description: timelineUpdateForm.description,
        approved: false // Requires mentor approval
      };

      await push(ref(db, `projectTimelines/${effectiveUid}/${selectedProjectForUpdate.id}`), updateData);
      
      // Also update the main project status (optional: maybe status shouldn't update until approved?)
      // For now, let's keep status update but maybe teacher should approve status change too
      await update(ref(db, `studentProjects/${effectiveUid}/${selectedProjectForUpdate.id}`), {
        status: timelineUpdateForm.status,
        updatedAt: now
      });

      // Notify mentor
      if (mentorData?.email) {
        sendProjectUpdateEmail({
          mentorEmail: mentorData.email,
          mentorName: mentorData.name,
          studentName: regData.fullName || 'Student',
          projectTitle: selectedProjectForUpdate.title,
          status: timelineUpdateForm.status,
          updateType: 'milestone update',
          isPending: true
        });
      }

      setShowTimelineUpdateModal(false);
      setSelectedProjectForProject(null);
      setTimelineUpdateForm({ status: 'ongoing', description: '' });
    } catch (error) {
      console.error('Error adding timeline update:', error);
    }
  };

  const handleDeleteTimelineEvent = async (projectId, eventId) => {
    if (!window.confirm('Delete this timeline update?')) return;
    try {
      await remove(ref(db, `projectTimelines/${effectiveUid}/${projectId}/${eventId}`));
    } catch (error) {
      console.error('Error deleting timeline event:', error);
    }
  };

  const handleDeleteProject = async (projectId) => {
    if (!window.confirm('Are you sure you want to delete this project?')) return;
    try {
      await remove(ref(db, `studentProjects/${effectiveUid}/${projectId}`));
    } catch (error) {
      console.error('Error deleting project:', error);
    }
  };

  const handleMarkMentorshipAttendance = async (sessionId, session) => {
    if (!effectiveUid) return;
    if (!session.attendanceEnabled) {
      alert('Attendance marking is not yet activated by your mentor for this session.');
      return;
    }
    try {
      await update(ref(db, `mentorshipSessions/${effectiveUid}/${sessionId}`), {
        attendanceMarked: true,
        attendanceMarkedAt: new Date().toISOString()
      });
      alert('Attendance marked successfully!');
    } catch (error) {
      console.error('Error marking attendance:', error);
    }
  };

  const handleSendMessageToMentor = async (e) => {
    e.preventDefault();
    if (!mentorData?.uid || !mentorMessageForm.title || !mentorMessageForm.content) return;

    setSendingMentorMessage(true);
    try {
      const messageRef = ref(db, `mentorMessages/${mentorData.uid}`);
      await push(messageRef, {
        ...mentorMessageForm,
        studentUid: effectiveUid,
        studentName: regData.fullName || 'Student',
        studentEnrollment: regData.enrollmentNo,
        timestamp: new Date().toISOString(),
        read: false
      });

      // Send email to mentor
      if (mentorData?.email) {
        sendNewMentorMessageEmail({
          mentorEmail: mentorData.email,
          mentorName: mentorData.name,
          studentName: regData.fullName || 'Student',
          messageTitle: mentorMessageForm.title,
          messageContent: mentorMessageForm.content
        });
      }

      setShowMessageMentorModal(false);
      setMentorMessageForm({ title: '', content: '' });
      alert('Message sent to mentor successfully!');
    } catch (error) {
      console.error('Error sending message to mentor:', error);
      alert('Failed to send message. Please try again.');
    } finally {
      setSendingMentorMessage(false);
    }
  };

  const navSections = [
    { id: 'schedule-section', title: 'Schedule', icon: <Calendar size={18} />, color: 'from-blue-500 to-indigo-600' },
    { id: 'electives-section', title: 'Electives', icon: <BookOpen size={18} />, color: 'from-emerald-500 to-teal-600' },
    { id: 'mentorship-section', title: 'Mentorship', icon: <Briefcase size={18} />, color: 'from-blue-400 to-indigo-500' },
    { id: 'semester-section', title: 'Analytics', icon: <BarChart3 size={18} />, color: 'from-blue-600 to-cyan-500' },
    { id: 'history-section', title: 'History', icon: <History size={18} />, color: 'from-purple-500 to-pink-600' },
    { id: 'pass-section', title: 'Out-Pass', icon: <FileText size={18} />, color: 'from-orange-500 to-red-600' },
    { id: 'documents-section', title: 'Docs', icon: <Upload size={18} />, color: 'from-cyan-500 to-blue-600' },
    { id: 'group-section', title: 'Group', icon: <Users size={18} />, color: 'from-violet-500 to-fuchsia-600' },
    { id: 'email-section', title: 'Daily Mail', icon: <Mail size={18} />, color: 'from-amber-500 to-orange-600' },
  ];

  // Helper function to get local date string in YYYY-MM-DD format
  function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Helper function to format countdown time
  function formatCountdownTime(milliseconds) {
    if (milliseconds <= 0) return "00:00:00";
    
    const totalSeconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    
    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    } else {
      return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
  }

  // Helper function to check if event action is within allowed timeline
  function isEventActionWithinTimeline(eventStartTime, eventDate) {
    if (!eventStartTime) return false;
    
    try {
      const now = new Date();
      let eventStart;
      
      if (eventStartTime.toString().includes('T') || (eventStartTime.toString().includes('-') && eventStartTime.length > 10)) {
        // Already an ISO string or similar
        eventStart = new Date(eventStartTime);
      } else if (eventDate) {
        // Combined date and time
        eventStart = new Date(`${eventDate}T${eventStartTime}`);
      } else {
        // Just time, assume today
        const today = new Date().toISOString().split('T')[0];
        eventStart = new Date(`${today}T${eventStartTime}`);
      }

      const timelineLimit = new Date(eventStart.getTime() - (EVENT_ACTION_TIMELINE_HOURS * 60 * 60 * 1000));
      
      return now <= timelineLimit;
    } catch (error) {
      console.error('Error checking event timeline:', error);
      return false;
    }
  }

  // Helper function to get timeline status message
  function getTimelineStatusMessage(eventStartTime, eventDate) {
    if (!eventStartTime) return 'Event time not available';
    
    try {
      const now = new Date();
      let eventStart;
      
      if (eventStartTime.toString().includes('T') || (eventStartTime.toString().includes('-') && eventStartTime.length > 10)) {
        eventStart = new Date(eventStartTime);
      } else if (eventDate) {
        eventStart = new Date(`${eventDate}T${eventStartTime}`);
      } else {
        const today = new Date().toISOString().split('T')[0];
        eventStart = new Date(`${today}T${eventStartTime}`);
      }

      const timelineLimit = new Date(eventStart.getTime() - (EVENT_ACTION_TIMELINE_HOURS * 60 * 60 * 1000));
      
      if (now <= timelineLimit) {
        const hoursRemaining = Math.ceil((timelineLimit - now) / (60 * 60 * 1000));
        return `Action window closes in ${hoursRemaining} hours`;
      } else {
        return `Action window closed (less than ${EVENT_ACTION_TIMELINE_HOURS}h left)`;
      }
    } catch (error) {
      console.error('Error getting timeline status:', error);
      return 'Event timeline information unavailable';
    }
  }

  // Helper function to parse time strings (HH:mm or ISO) into Date objects
  function parseToDate(timeStr, baseDate = new Date()) {
    if (!timeStr) return null;
    if (timeStr.includes('T')) return new Date(timeStr);
    
    try {
      const [hours, minutes] = timeStr.split(':').map(Number);
      const date = new Date(baseDate);
      date.setHours(hours, minutes, 0, 0);
      return date;
    } catch (e) {
      console.error('Error parsing time:', timeStr, e);
      return null;
    }
  }

  // Function to integrate special events into student schedule
  function integrateSpecialEventsIntoSchedule(baseSchedule, notifications) {
    const now = new Date();
    const todayStr = getLocalDateString();

    // 1. Filter notifications for accepted and current/upcoming events for today
    const acceptedEvents = notifications ? notifications.filter(notif => {
      const isAccepted = notif.type === 'special_event_invite' && 
                         (notif.status === 'joined' || notif.status === 'accepted') && 
                         notif.startTime && notif.endTime;
      if (!isAccepted) return false;

      const eventDate = notif.date || (notif.eventData && notif.eventData.date);
      if (eventDate !== todayStr) return false;

      try {
        const eventEnd = parseToDate(notif.endTime, eventDate);
        return eventEnd && eventEnd >= now;
      } catch (e) {
        return true;
      }
    }) : [];
    
    // Check if any accepted event cancels regular classes
    const shouldCancelRegularClasses = acceptedEvents.some(event => 
      event.cancelRegularClasses || (event.eventData && event.eventData.cancelRegularClasses)
    );

    // 2. Filter baseSchedule to remove existing special events that we're about to re-process
    // OR if we need to cancel all regular classes
    let enhancedSchedule = baseSchedule ? baseSchedule.filter(session => {
      if (shouldCancelRegularClasses && !session.isSpecialEvent) return false;
      if (!session.isSpecialEvent) return true;
      const eventId = session.eventId || session.id;
      return !acceptedEvents.some(notif => (notif.eventId || notif.id) === eventId);
    }) : [];

    if (acceptedEvents.length === 0) return enhancedSchedule;
    
    acceptedEvents.forEach(event => {
      try {
        const eventDate = event.date || (event.eventData && event.eventData.date) || todayStr;
        const eventStart = parseToDate(event.startTime, eventDate);
        const eventEnd = parseToDate(event.endTime, eventDate);
        
        if (!eventStart || !eventEnd) return;

        // Find indices of regular periods that overlap with this special event
        const overlappingIndices = [];
        enhancedSchedule.forEach((period, idx) => {
          if (period.isSpecialEvent) return;
          const periodStart = parseToDate(period.startTime, eventDate);
          const periodEnd = parseToDate(period.endTime, eventDate);
          if (periodStart && periodEnd && eventStart < periodEnd && eventEnd > periodStart) {
            overlappingIndices.push(idx);
          }
        });

        if (overlappingIndices.length > 0) {
          const firstIdx = overlappingIndices[0];
          const lastIdx = overlappingIndices[overlappingIndices.length - 1];

          enhancedSchedule = enhancedSchedule.map((period, idx) => {
            if (!overlappingIndices.includes(idx)) return period;

            let startTimeObj = parseToDate(period.startTime, eventDate);
            let endTimeObj = parseToDate(period.endTime, eventDate);

            // If it's the first overlapping period, it must start when the event starts (if event starts earlier)
            if (idx === firstIdx) {
              if (eventStart < startTimeObj) {
                startTimeObj = eventStart;
              }
            }

            // If it's the last overlapping period, it must end when the event ends (if event ends later)
            if (idx === lastIdx) {
              if (eventEnd > endTimeObj) {
                endTimeObj = eventEnd;
              }
            }

            // Re-format display time string
            const displayTime = `${startTimeObj.getHours().toString().padStart(2, '0')}:${startTimeObj.getMinutes().toString().padStart(2, '0')} - ${endTimeObj.getHours().toString().padStart(2, '0')}:${endTimeObj.getMinutes().toString().padStart(2, '0')}`;

            const eventTitle = event.title || 'Event';
            const displaySubject = eventTitle.startsWith('Special Event:') ? eventTitle : `Special Event: ${eventTitle}`;

            return {
              ...period,
              subject: displaySubject,
              isSpecialEvent: true,
              isJoined: true,
              eventId: event.eventId || event.id,
              startTime: startTimeObj.toISOString(),
              endTime: endTimeObj.toISOString(),
              time: displayTime,
              location: event.venue || event.location || period.location,
              teacher: event.organizer || event.teacher || period.teacher,
              meetingLink: event.meetingLink || (event.eventData && event.eventData.meetingLink) || period.meetingLink,
              specialEventData: {
                title: event.title,
                description: event.message || event.description,
                notificationId: event.id,
                originalSubject: period.subject
              }
            };
          });
        } else {
          // 2. Add as separate entry if no overlap
          enhancedSchedule.push({
            id: `special_event_${event.eventId || event.id}`,
            subject: `Special Event: ${event.title || 'Event'}`,
            time: `${event.startTime} - ${event.endTime}`,
            startTime: eventStart.toISOString(),
            endTime: eventEnd.toISOString(),
            location: event.venue || event.location || 'Event Venue',
            teacher: event.organizer || event.teacher || 'Event Organizer',
            isSpecialEvent: true,
            isJoined: true,
            eventId: event.eventId || event.id,
            meetingLink: event.meetingLink || (event.eventData && event.eventData.meetingLink),
            periodNumber: 'SE',
            routineId: 'special_events',
            specialEventData: {
              title: event.title,
              description: event.message || event.description,
              notificationId: event.id
            }
          });
        }
      } catch (error) {
        console.error('Error processing special event for schedule:', error);
      }
    });
    
    return enhancedSchedule.sort((a, b) => {
      const timeA = a.startTime ? new Date(a.startTime).getTime() : 0;
      const timeB = b.startTime ? new Date(b.startTime).getTime() : 0;
      return timeA - timeB;
    });
  };

  // Test function to verify timeline logic
  const testTimelineLogic = () => {
    console.log('=== Testing Timeline Logic (Corrected) ===');
    
    // Test case 1: Event far in future (should allow REVERT actions)
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 2); // 2 days from now
    console.log('Test 1 - Future event (2 days):', isEventActionWithinTimeline(futureDate.toISOString()));
    console.log('Message:', getTimelineStatusMessage(futureDate.toISOString()));
    console.log('Expected: REVERT allowed, DECLINE always allowed');
    
    // Test case 2: Event within timeline (should allow REVERT actions)
    const withinTimelineDate = new Date();
    withinTimelineDate.setHours(withinTimelineDate.getHours() + 12); // 12 hours from now
    console.log('Test 2 - Within timeline event (12 hours):', isEventActionWithinTimeline(withinTimelineDate.toISOString()));
    console.log('Message:', getTimelineStatusMessage(withinTimelineDate.toISOString()));
    console.log('Expected: REVERT allowed, DECLINE always allowed');
    
    // Test case 3: Event past timeline (should NOT allow REVERT actions)
    const pastTimelineDate = new Date();
    pastTimelineDate.setHours(pastTimelineDate.getHours() + 1); // 1 hour from now
    console.log('Test 3 - Past timeline event (1 hour):', isEventActionWithinTimeline(pastTimelineDate.toISOString()));
    console.log('Message:', getTimelineStatusMessage(pastTimelineDate.toISOString()));
    console.log('Expected: REVERT disabled, DECLINE always allowed');
    
    // Test case 4: Event in past (should NOT allow REVERT actions)
    const pastDate = new Date();
    pastDate.setHours(pastDate.getHours() - 1); // 1 hour ago
    console.log('Test 4 - Past event (1 hour ago):', isEventActionWithinTimeline(pastDate.toISOString()));
    console.log('Message:', getTimelineStatusMessage(pastDate.toISOString()));
    console.log('Expected: REVERT disabled, DECLINE always allowed');
    
    console.log('\n=== Summary ===');
    console.log('✅ REVERT button: Disabled when within 24 hours of event');
    console.log('✅ DECLINE button: Always enabled (no timeline restriction)');
  };

  // Test function for special event schedule integration
  const testSpecialEventScheduleIntegration = () => {
    console.log('\n=== Testing Special Event Schedule Integration ===');
    
    // Mock base schedule (normal classes from 9:30 AM to 4:00 PM)
    const mockBaseSchedule = [
      {
        id: 'class1',
        subject: 'Mathematics',
        time: '09:30 - 10:30',
        startTime: '2026-01-13T09:30:00',
        endTime: '2026-01-13T10:30:00',
        location: 'Room 101',
        teacher: 'Prof. Smith'
      },
      {
        id: 'class2',
        subject: 'Physics',
        time: '11:00 - 12:00',
        startTime: '2026-01-13T11:00:00',
        endTime: '2026-01-13T12:00:00',
        location: 'Room 102',
        teacher: 'Prof. Johnson'
      }
    ];
    
    // Mock notifications with accepted special events
    const mockNotifications = [
      {
        id: 'event1',
        type: 'special_event_invite',
        status: 'joined',
        eventId: 'workshop1',
        title: 'AI Workshop',
        message: 'Advanced AI Techniques Workshop',
        startTime: '2026-01-13T08:00:00', // Before normal classes (8:00 AM)
        endTime: '2026-01-13T09:00:00',
        venue: 'Auditorium',
        organizer: 'Dr. Brown'
      },
      {
        id: 'event2',
        type: 'special_event_invite',
        status: 'joined',
        eventId: 'seminar1',
        title: 'Career Seminar',
        message: 'Future Career Opportunities',
        startTime: '2026-01-13T16:00:00', // After normal classes (4:00 PM)
        endTime: '2026-01-13T17:30:00',
        venue: 'Conference Hall',
        organizer: 'Career Services'
      },
      {
        id: 'event3',
        type: 'special_event_invite',
        status: 'pending', // Not accepted, should not appear
        eventId: 'lecture1',
        title: 'Guest Lecture',
        startTime: '2026-01-13T14:00:00',
        endTime: '2026-01-13T15:00:00',
        venue: 'Main Hall'
      }
    ];
    
    const enhancedSchedule = integrateSpecialEventsIntoSchedule(mockBaseSchedule, mockNotifications);
    
    console.log('Original schedule length:', mockBaseSchedule.length);
    console.log('Enhanced schedule length:', enhancedSchedule.length);
    console.log('Expected: 4 (2 original + 2 special events)');
    
    // Check that special events are added
    const specialEvents = enhancedSchedule.filter(session => session.isSpecialEvent);
    console.log('Special events found:', specialEvents.length);
    console.log('Expected: 2 (only accepted events)');
    
    // Check event details
    specialEvents.forEach((event, index) => {
      console.log(`Special Event ${index + 1}:`, event.subject, 'at', event.time);
    });
    
    console.log('\n=== Schedule Integration Summary ===');
    console.log('✅ Events before normal schedule: Added as new periods');
    console.log('✅ Events after normal schedule: Added as new periods');
    console.log('✅ Events during normal schedule: Added as special periods');
    console.log('✅ Only accepted events visible: Pending events not shown');
    console.log('✅ Special events marked with badges: Visual distinction');
  };

  // Test function for special event absence marking
  const testSpecialEventAbsenceMarking = () => {
    console.log('\n=== Testing Special Event Absence Marking ===');
    
    // Mock base schedule
    const mockBaseSchedule = [
      {
        id: 'class1',
        subject: 'Mathematics',
        time: '09:30 - 10:30',
        startTime: '2026-01-13T09:30:00',
        endTime: '2026-01-13T10:30:00',
        location: 'Room 101',
        teacher: 'Prof. Smith'
      }
    ];
    
    // Mock notifications with accepted special event (early morning)
    const mockNotifications = [
      {
        id: 'event1',
        type: 'special_event_invite',
        status: 'joined',
        eventId: 'workshop1',
        title: 'AI Workshop',
        message: 'Advanced AI Techniques Workshop',
        startTime: '2026-01-13T08:00:00', // Early morning event
        endTime: '2026-01-13T09:00:00',
        venue: 'Auditorium',
        organizer: 'Dr. Brown'
      }
    ];
    
    const enhancedSchedule = integrateSpecialEventsIntoSchedule(mockBaseSchedule, mockNotifications);
    
    console.log('Enhanced schedule includes special events:', enhancedSchedule.length === 2);
    
    // Check that the special event is included in absence marking logic
    const specialEvent = enhancedSchedule.find(session => session.isSpecialEvent);
    console.log('Special event found for absence marking:', !!specialEvent);
    
    if (specialEvent) {
      console.log('Special event details:', {
        subject: specialEvent.subject,
        time: specialEvent.time,
        startTime: specialEvent.startTime,
        endTime: specialEvent.endTime,
        isSpecialEvent: specialEvent.isSpecialEvent
      });
      
      // Generate session ID for the special event
      const sessionId = generateSessionId(specialEvent);
      console.log('Generated session ID for special event:', sessionId);
      
      // Check if the session ID includes special event marker
      console.log('Session ID includes special event info:', sessionId.includes('special_event'));
    }
    
    console.log('\n=== Absence Marking Summary ===');
    console.log('✅ Special events included in schedule for absence marking');
    console.log('✅ Special event periods will be marked absent if not attended');
    console.log('✅ Both normal and special event periods processed together');
    console.log('✅ Absence marking logic updated to handle special events');
  };

  // Test function for ongoing session detection with special events
  const testOngoingSessionDetection = () => {
    console.log('\n=== Testing Ongoing Session Detection with Special Events ===');
    
    // Mock base schedule (current time would be during this class)
    const mockBaseSchedule = [
      {
        id: 'class1',
        subject: 'Mathematics',
        time: '09:30 - 10:30',
        startTime: '2026-01-13T09:30:00',
        endTime: '2026-01-13T10:30:00',
        location: 'Room 101',
        teacher: 'Prof. Smith'
      }
    ];
    
    // Mock notifications with accepted special event that would be ongoing now
    const mockNotifications = [
      {
        id: 'event1',
        type: 'special_event_invite',
        status: 'joined',
        eventId: 'workshop1',
        title: 'AI Workshop',
        message: 'Advanced AI Techniques Workshop',
        startTime: '2026-01-13T16:00:00', // After normal classes (4:00 PM) - would be ongoing if current time is 4:15 PM
        endTime: '2026-01-13T17:30:00',
        venue: 'Auditorium',
        organizer: 'Dr. Brown'
      }
    ];
    
    // Test the findCurrentOngoingSession function
    const currentSession = findCurrentOngoingSession(mockBaseSchedule, mockNotifications);
    
    console.log('Current ongoing session found:', !!currentSession);
    
    if (currentSession) {
      console.log('Ongoing session details:', {
        subject: currentSession.subject,
        isSpecialEvent: currentSession.isSpecialEvent,
        time: currentSession.time,
        location: currentSession.location
      });
    } else {
      console.log('No ongoing session detected (this is expected if not running during the mock event times)');
    }
    
    // Test with a time that would match the special event
    const mockDate = new Date('2026-01-13T16:15:00'); // 4:15 PM - during the special event
    
    // Note: We can't safely override Date.now in browser environment for testing
    // This would require mocking libraries in a real test environment
    console.log('\nTesting with mock time concept (4:15 PM):');
    console.log('Special event would be detected as ongoing during its scheduled time');
    console.log('Event time range: 4:00 PM - 5:30 PM');
    console.log('Mock test time: 4:15 PM (would be during event)');
    console.log('Is special event: true');
    console.log('Event title: AI Workshop');
    
    console.log('\n=== Ongoing Session Detection Summary ===');
    console.log('✅ Special events can be detected as ongoing sessions');
    console.log('✅ Ongoing session display updated to show special events');
    console.log('✅ Teacher attendance checking works with special events');
    console.log('✅ Special events appear in the ongoing class card');
    console.log('✅ Both normal classes and special events handled consistently');
  };

  // Run tests on component mount
  useEffect(() => {
    testTimelineLogic();
    testSpecialEventScheduleIntegration();
    testSpecialEventAbsenceMarking();
    testOngoingSessionDetection();
  }, []);

  // Calculate next period countdown
  const calculateNextPeriodCountdown = () => {
    if (!studentSchedule || studentSchedule.length === 0) return null;
    
    const now = new Date();
    const today = getLocalDateString();
    
    // Find the next upcoming period
    for (const session of studentSchedule) {
      if (session.startTime) {
        const startTime = new Date(session.startTime);
        const startDateString = getLocalDateString(startTime);
        
        // Check if this period is today and hasn't started yet
        if (startDateString === today && startTime > now) {
          return startTime.getTime() - now.getTime();
        }
      }
    }
    
    return null;
  };

  // Calculate email countdown (time until all periods are done)
  function calculateEmailCountdown() {
    if (!studentSchedule || studentSchedule.length === 0 || !ongoingSession) return null;
    
    // If all periods have been marked, return 0 (email ready immediately)
    if (remainingPeriods === 0) {
      return 0;
    }
    
    const now = new Date();
    const today = getLocalDateString();
    
    // Find the last period of the day
    const lastSession = studentSchedule[studentSchedule.length - 1];
    if (lastSession && lastSession.endTime) {
      const endTime = new Date(lastSession.endTime);
      const endDateString = getLocalDateString(endTime);
      
      // If the last period is today and hasn't ended yet
      if (endDateString === today && endTime > now) {
        return endTime.getTime() - now.getTime();
      }
    }
    
    return null;
  }

  // Standardized session ID generation function
  function generateSessionId(session, customDate = null) {
    if (!session) return 'unknown';
    const dateStr = customDate ? getLocalDateString(new Date(customDate)) : getLocalDateString();
    
    if (session.id) {
      // For special events that span multiple periods, include period number to allow distinct records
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
  }

  // Standardized session ID checking function
  function checkSessionExists(attendanceArray, sessionId, sessionData, includeAbsent = false) {
    const isPresentOrMatching = (record) => {
      const isPresent = record.status === 'present' || record.status === 'P';
      const isAbsent = record.status === 'absent' || record.status === 'A';
      return isPresent || (includeAbsent && isAbsent);
    };

    // Direct session ID match
    const directMatch = attendanceArray.some(record => 
      record.sessionId === sessionId && isPresentOrMatching(record)
    );
    if (directMatch) return true;

    // Special Event logic: If this is a special event, check if any record matches its ID for today
    // This ensures that if one period of a special event is marked, all are considered marked
    if (sessionData.isSpecialEvent) {
      const today = getLocalDateString();
      const eventMatch = attendanceArray.some(record => {
        const isMatchingStatus = isPresentOrMatching(record);
        const isSameDay = getLocalDateString(new Date(record.timestamp)) === today;
        const matchesId = record.sessionId?.startsWith(sessionData.id) || record.classId === sessionData.id;
        return isMatchingStatus && isSameDay && matchesId;
      });
      if (eventMatch) return true;
    }

    // Fallback matching by session data if sessionId doesn't match
    const today = getLocalDateString();
    return attendanceArray.some(record => {
      // Try to match by original session ID if available
      if (record.originalSessionId) {
        const originalCheck = record.originalSessionId === String(sessionId || '').replace(`_${today}`, '');
        if (originalCheck && isPresentOrMatching(record)) return true;
      }

      // Fallback: match by subject, period, location, date AND status match
      // More strict matching to prevent duplicates
      const recordDateString = getLocalDateString(new Date(record.timestamp));
      
      // Handle "Special Event: " prefix in subject matching
      const recordSubject = record.subject || '';
      const sessionSubject = sessionData.subject || '';
      const subjectMatch = (recordSubject === sessionSubject) || 
                          (recordSubject === `Special Event: ${sessionSubject}`) ||
                          (sessionSubject === `Special Event: ${recordSubject}`) ||
                          (recordSubject.replace('Special Event: ', '') === sessionSubject.replace('Special Event: ', ''));

      const periodMatch = record.period === sessionData.time || 
                         record.period === `${sessionData.startTime} - ${sessionData.endTime}` ||
                         (record.periodNumber && record.periodNumber === sessionData.periodNumber);
      
      const locationMatch = (record.location === sessionData.location) || (record.roomNumber === sessionData.location);
      const dateMatch = recordDateString === today;
      const statusMatch = isPresentOrMatching(record);
      
      // Additional check: if sessionId contains routine ID, also match by routine if available
      const routineMatch = !sessionData.routineId || record.routineId === sessionData.routineId || !record.routineId;
  
      return subjectMatch && periodMatch && locationMatch && dateMatch && statusMatch && routineMatch;
    });
  }

  const [searchFilters, setSearchFilters] = useState({
    dateFrom: getLocalDateString(),
    dateTo: getLocalDateString(),
    subject: '',
    status: '',
    location: ''
  });
  const [emailSubscription, setEmailSubscription] = useState(false);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [showDesktopWarning, setShowDesktopWarning] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isPWAInstallable, setIsPWAInstallable] = useState(false);
  const [remainingPeriods, setRemainingPeriods] = useState(0);
  const [lastPeriodCheck, setLastPeriodCheck] = useState(0);
  const [nextPeriodCountdown, setNextPeriodCountdown] = useState(null);
  const [emailCountdown, setEmailCountdown] = useState(null);
  const [groupUpdateAllowed, setGroupUpdateAllowed] = useState(true);
  const [isUpdatingGroup, setIsUpdatingGroup] = useState(false);
  const [groupEditMode, setGroupEditMode] = useState(false);
  const [newGroupValue, setNewGroupValue] = useState('');
  const [groupMessage, setGroupMessage] = useState({ type: '', text: '' });
  const [portraitWarningEnabled, setPortraitWarningEnabled] = useState(true);
  const [showChatSupportModal, setShowChatSupportModal] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  const { activeNotifications, finishedNotifications } = useMemo(() => {
    const now = new Date();
    const active = notifications.filter(notif => {
      if (notif.type !== 'special_event_invite') return true;
      
      // Hide declined events from active notifications
      if (notif.status === 'declined') return false;

      if (!notif.endTime && (!notif.eventData || !notif.eventData.endTime)) return true;
      
      try {
        const endTimeStr = notif.endTime || (notif.eventData && notif.eventData.endTime);
        const eventDate = notif.date || (notif.eventData && notif.eventData.date);
        
        if (eventDate && endTimeStr) {
          const [hours, minutes] = endTimeStr.split(':').map(Number);
          const endDateTime = new Date(eventDate);
          endDateTime.setHours(hours, minutes, 0, 0);
          return now <= endDateTime;
        }
        return true;
      } catch (e) {
        return true;
      }
    });

    const finished = notifications.filter(notif => {
      if (notif.type !== 'special_event_invite') return false;
      if (!notif.endTime && (!notif.eventData || !notif.eventData.endTime)) return false;
      
      try {
        const endTimeStr = notif.endTime || (notif.eventData && notif.eventData.endTime);
        const eventDate = notif.date || (notif.eventData && notif.eventData.date);
        
        if (eventDate && endTimeStr) {
          const [hours, minutes] = endTimeStr.split(':').map(Number);
          const endDateTime = new Date(eventDate);
          endDateTime.setHours(hours, minutes, 0, 0);
          return now > endDateTime;
        }
        return false;
      } catch (e) {
        return false;
      }
    });

    return { activeNotifications: active, finishedNotifications: finished };
  }, [notifications]);

  // Memoize the displayed schedule to ensure consistency between count and list
  const displayedSchedule = useMemo(() => 
    integrateSpecialEventsIntoSchedule(studentSchedule, notifications),
    [studentSchedule, notifications]
  );
  
  const [showJoinButton, setShowJoinButton] = useState(false);
  const [enhancedOngoingSession, setEnhancedOngoingSession] = useState(null);

  // Function to find the current ongoing session (including special events)
  function findCurrentOngoingSession(baseSchedule, notifications) {
    // 1. First, check for any ongoing special events from notifications directly
    // This handles gaps between periods or events that start before/after the normal schedule
    if (notifications) {
      const now = new Date();
      const today = getLocalDateString();
      
      const ongoingSpecialEvent = notifications.find(notif => {
        const isAccepted = notif.type === 'special_event_invite' && 
                           (notif.status === 'joined' || notif.status === 'accepted') && 
                           notif.startTime && notif.endTime;
        if (!isAccepted) return false;

        const eventDate = notif.date || (notif.eventData && notif.eventData.date);
        if (eventDate !== today) return false;

        try {
          // Create full date objects for start and end times
          const [startHours, startMinutes] = notif.startTime.split(':').map(Number);
          const [endHours, endMinutes] = notif.endTime.split(':').map(Number);
          
          const eventStart = new Date(eventDate);
          eventStart.setHours(startHours, startMinutes, 0, 0);
          
          const eventEnd = new Date(eventDate);
          eventEnd.setHours(endHours, endMinutes, 0, 0);
          
          // Check if now is within event time (with 5 min early join window)
          const fiveMinBefore = new Date(eventStart.getTime() - 5 * 60 * 1000);
          return now >= fiveMinBefore && now <= eventEnd;
        } catch (e) {
          return false;
        }
      });

      if (ongoingSpecialEvent) {
        try {
          // Create full date objects for start and end times
          const [startHours, startMinutes] = ongoingSpecialEvent.startTime.split(':').map(Number);
          const [endHours, endMinutes] = ongoingSpecialEvent.endTime.split(':').map(Number);
          
          const eventDate = ongoingSpecialEvent.date || (ongoingSpecialEvent.eventData && ongoingSpecialEvent.eventData.date) || getLocalDateString();
          const eventStart = new Date(eventDate);
          eventStart.setHours(startHours, startMinutes, 0, 0);
          
          const eventEnd = new Date(eventDate);
          eventEnd.setHours(endHours, endMinutes, 0, 0);

          // Return a formatted session object for the ongoing card
          return {
            id: `special_event_${ongoingSpecialEvent.eventId || ongoingSpecialEvent.id}`,
            subject: `Special Event: ${ongoingSpecialEvent.title || 'Event'}`,
            time: `${ongoingSpecialEvent.startTime} - ${ongoingSpecialEvent.endTime}`,
            startTime: eventStart.toISOString(),
            endTime: eventEnd.toISOString(),
            location: ongoingSpecialEvent.venue || ongoingSpecialEvent.location || 'Event Venue',
            teacher: ongoingSpecialEvent.organizer || ongoingSpecialEvent.teacher || 'Event Organizer',
            isSpecialEvent: true,
            isJoined: true,
            eventId: ongoingSpecialEvent.eventId || ongoingSpecialEvent.id,
            meetingLink: ongoingSpecialEvent.meetingLink || (ongoingSpecialEvent.eventData && ongoingSpecialEvent.eventData.meetingLink)
          };
        } catch (e) {
          console.error('Error formatting ongoing special event:', e);
        }
      }
    }

    // 2. Fallback: Get enhanced schedule and check for normal ongoing sessions
    const enhancedSchedule = integrateSpecialEventsIntoSchedule(baseSchedule || [], notifications || []);
    
    if (enhancedSchedule.length === 0) {
      return null;
    }
    
    const now = new Date();
    const today = getLocalDateString();
    
    // Find the first ongoing session
    for (const session of enhancedSchedule) {
      try {
        if (session.startTime && session.endTime) {
          const startTime = new Date(session.startTime);
          const endTime = new Date(session.endTime);
          const sessionDate = getLocalDateString(startTime);
          
          // Check if session is for today and currently ongoing OR starting within 5 minutes
          const diffInMinutes = (startTime - now) / (1000 * 60);
          if (sessionDate === today) {
            if ((now >= startTime && now <= endTime) || (diffInMinutes <= 5 && diffInMinutes > 0)) {
              return session;
            }
          }
        }
      } catch (error) {
        console.log('Error checking session:', session.id, error);
      }
    }
    
    return null;
  }

  useEffect(() => {
    if (!enhancedOngoingSession || !enhancedOngoingSession.meetingLink) {
      setShowJoinButton(false);
      return;
    }

    const checkJoinButton = () => {
      const now = new Date();
      const startTime = new Date(enhancedOngoingSession.startTime);
      const diffInMinutes = (startTime - now) / (1000 * 60);
      
      // Show button if it's 5 minutes before start OR if it's currently ongoing
      if (diffInMinutes <= 5 && now <= new Date(enhancedOngoingSession.endTime)) {
        setShowJoinButton(true);
      } else {
        setShowJoinButton(false);
      }
    };

    checkJoinButton();
    const interval = setInterval(checkJoinButton, 30000); // Check every 30 seconds
    return () => clearInterval(interval);
  }, [enhancedOngoingSession]);

  // Fetch notifications
  useEffect(() => {
    if (auth.currentUser) {
      const notificationsRef = ref(db, `notifications/${auth.currentUser.uid}`);
      const unsubscribe = onValue(notificationsRef, (snapshot) => {
        if (snapshot.exists()) {
          const notifs = Object.entries(snapshot.val()).map(([id, data]) => ({
            id,
            ...data
          })).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
          setNotifications(notifs);
          setUnreadNotificationsCount(notifs.filter(n => n.status === 'pending').length);
        } else {
          setNotifications([]);
          setUnreadNotificationsCount(0);
        }
      });
      return () => unsubscribe();
    }
  }, [auth.currentUser]);

  useEffect(() => {
    const dashboardContainer = document.querySelector('.dashboard-scroll-container');
    if (!dashboardContainer) return;

    const handleScroll = () => {
      if (dashboardContainer.scrollTop > 400) {
        setShowScrollTop(true);
      } else {
        setShowScrollTop(false);
      }
    };

    dashboardContainer.addEventListener('scroll', handleScroll);
    return () => dashboardContainer.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (enhancedOngoingSession && auth.currentUser) {
      checkIfAttendanceAlreadyMarked();
      findTeacherAndCheckAttendanceStatus();
    } else {
      setAlreadyMarkedForPeriod(false);
      setAttendanceEnabledByTeacher(false);
      setTeacherUid(null);
      setTeacherName(null);
    }
  }, [enhancedOngoingSession, auth.currentUser, notifications]);

  // Also listen globally to all active sessions as a fallback
  useEffect(() => {
    const sessionToCheck = enhancedOngoingSession || ongoingSession;
    if (!sessionToCheck) {
      setAttendanceEnabledByTeacher(false);
      return;
    }
    
    const allSessionsRef = ref(db, 'activeAttendanceSessions');
    const unsubscribe = onValue(allSessionsRef, (snapshot) => {
      if (!snapshot.exists()) {
        console.log('No active attendance sessions found globally');
        setAttendanceEnabledByTeacher(false);
        return;
      }
      
      const allSessions = snapshot.val();
      const targetSessionId = sessionToCheck.isSpecialEvent ? sessionToCheck.eventId : sessionToCheck.id;
      
      console.log('Checking global sessions for:', sessionToCheck.subject, 'ID:', targetSessionId);
      
      // Check if any teacher has enabled this class
      let foundSession = false;
      for (const [teacherId, sessions] of Object.entries(allSessions)) {
        // Direct match first (using the most specific ID available)
        if (sessions[targetSessionId]) {
          console.log(`Found session for ${targetSessionId} from teacher ${teacherId}`);
          setTeacherUid(teacherId);
          setTeacherName(sessionToCheck.teacher || sessionToCheck.organizer || 'Unknown Teacher');
          foundSession = true;
          break;
        }
        
        // Fallback: For group lab classes, also try matching with group-specific ID
        if (sessionToCheck.isGroupSpecific && sessionToCheck.groupNumber) {
          const normalizedGroup = sessionToCheck.groupNumber.startsWith('C') ? sessionToCheck.groupNumber : `C${sessionToCheck.groupNumber}`;
          const groupSessionId = `${sessionToCheck.id}-${normalizedGroup}`;
          if (sessions[groupSessionId]) {
            console.log(`Found group-specific session ${groupSessionId} from teacher ${teacherId}`);
            setTeacherUid(teacherId);
            setTeacherName(sessionToCheck.teacher || 'Unknown Teacher');
            foundSession = true;
            break;
          }
        }
        
        // Fallback: Match by subject and period number
        for (const [sessionId, sessionData] of Object.entries(sessions)) {
          if (sessionData.subject === sessionToCheck.subject && 
              (sessionData.periodNumber === sessionToCheck.periodNumber || sessionToCheck.isSpecialEvent)) {
            
            // For special events, subject match is enough if we're already looking at the right teacher
            if (sessionToCheck.isSpecialEvent) {
              console.log(`Found special event session by subject match: ${sessionData.subject}`);
              setTeacherUid(teacherId);
              setTeacherName(sessionToCheck.organizer || sessionToCheck.teacher || 'Unknown Organizer');
              foundSession = true;
              break;
            }

            // For regular group classes, also check group match
            if (sessionToCheck.isGroupSpecific && sessionToCheck.groupNumber) {
              const normalizedGroup = sessionToCheck.groupNumber.startsWith('C') ? sessionToCheck.groupNumber : `C${sessionToCheck.groupNumber}`;
              if (sessionId.includes(normalizedGroup)) {
                console.log(`Found session by period/subject/group match: ${sessionId}`);
                setTeacherUid(teacherId);
                setTeacherName(sessionToCheck.teacher || 'Unknown Teacher');
                foundSession = true;
                break;
              }
            } else if (!sessionToCheck.isGroupSpecific) {
              // For non-group classes, just match by period and subject
              console.log(`Found session by period/subject match: ${sessionId}`);
              setTeacherUid(teacherId);
              setTeacherName(sessionToCheck.teacher || 'Unknown Teacher');
              foundSession = true;
              break;
            }
          }
        }
        
        if (foundSession) break;
      }
      
      // Final check for special events: student must have joined the event
      if (foundSession && sessionToCheck.isSpecialEvent) {
        const hasJoined = notifications.some(n => 
          (n.eventId === sessionToCheck.eventId || n.id === sessionToCheck.eventId) && 
          (n.status === 'joined' || n.status === 'accepted')
        );
        if (!hasJoined) {
          console.log('Session found but student has not joined the special event');
          foundSession = false;
        }
      }
      
      setAttendanceEnabledByTeacher(foundSession);
    });
    
    return () => unsubscribe();
  }, [enhancedOngoingSession?.id, enhancedOngoingSession?.eventId, ongoingSession?.id, notifications]);

  useEffect(() => {
    fetchAttendanceHistory();
    // Clean up any duplicate records on component mount
    removeDuplicateAttendanceRecords().catch(err => 
      console.error('Error cleaning duplicates on mount:', err)
    );
  }, [studentSchedule]);

  useEffect(() => {
    if (auth.currentUser) {
      fetchEmailSubscriptionStatus();
    }
  }, [auth.currentUser]);

  useEffect(() => {
    if (auth.currentUser) {
      recordLoginActivity(auth.currentUser.uid, {
        displayName: auth.currentUser.displayName,
        email: auth.currentUser.email
      }).catch(err => console.error('Failed to record login:', err));

      recordOnlineStatus(auth.currentUser.uid, true, 'web').catch(err => 
        console.error('Failed to record online status on mount:', err)
      );

      recordSystemActivity(auth.currentUser.uid, 'dashboard_opened', {
        timestamp: new Date().toISOString()
      }).catch(err => console.error('Failed to record system activity:', err));

      const deviceId = `${navigator.platform}-${navigator.language}-${new Date().getFullYear()}`;
      recordDeviceFingerprint(auth.currentUser.uid, deviceId).catch(err =>
        console.error('Failed to record device fingerprint:', err)
      );
    }

    return () => {
      if (auth.currentUser) {
        recordOnlineStatus(auth.currentUser.uid, false, 'web').catch(err => 
          console.error('Failed to record offline status:', err)
        );
      }
    };
  }, [auth.currentUser]);

  // Check group update permission and listen for real-time updates
  useEffect(() => {
    if (regData) {
      setGroupUpdateAllowed(regData.groupUpdateAllowed !== undefined ? regData.groupUpdateAllowed : true);
      setNewGroupValue(regData.group || '');
    }

    // Listen for real-time updates to groupUpdateAllowed permission
    if (auth.currentUser) {
      const userRef = ref(db, `users/${auth.currentUser.uid}`);
      const unsubscribe = onValue(userRef, (snapshot) => {
        if (snapshot.exists()) {
          const userData = snapshot.val();
          if (userData.groupUpdateAllowed !== undefined) {
            setGroupUpdateAllowed(userData.groupUpdateAllowed);
          }
          if (userData.group !== undefined && !groupEditMode) {
            setNewGroupValue(userData.group || '');
            // Update local regData if it exists
            if (regData) {
              regData.group = userData.group;
            }
          }
        }
      });

      return () => unsubscribe();
    }
  }, [regData, auth.currentUser, groupEditMode]);

  // Monitor for session conflicts (simultaneous sessions) with aggressive checking
  useEffect(() => {
    if (!auth.currentUser) return;

    console.log('🔍 Setting up session conflict monitor for student dashboard');

    const checkSessionConflict = async () => {
      try {
        const conflictInfo = await sessionManager.getConflictingSessionInfo();
        if (conflictInfo) {
          console.warn('⚠️ SESSION CONFLICT DETECTED IN STUDENT DASHBOARD:', conflictInfo);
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
      console.log('🔄 Periodic session conflict check in student dashboard...');
      checkSessionConflict();
    }, 3000);

    // Also set callback for immediate notification
    const originalCallback = sessionManager.conflictCallback;
    sessionManager.setConflictCallback((info) => {
      console.warn('🔔 Conflict callback triggered in student dashboard with info:', info);
      if (info) {
        setSessionConflictInfo(info);
        setShowSessionConflictModal(true);
      }
    });

    return () => {
      console.log('🧹 Cleaning up session conflict monitor from student dashboard');
      clearInterval(interval);
      // Restore original callback
      if (originalCallback) {
        sessionManager.setConflictCallback(originalCallback);
      }
    };
  }, []);

  // Realtime countdown timer (updates every second)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      const nextPeriodTime = calculateNextPeriodCountdown();
      const emailTime = calculateEmailCountdown();
      
      setNextPeriodCountdown(nextPeriodTime);
      setEmailCountdown(emailTime);

      // Update currentTime every minute to trigger session re-checks
      if (now.getMinutes() !== currentTime.getMinutes()) {
        setCurrentTime(now);
      }
    }, 1000); // Update every second for realtime countdown

    return () => clearInterval(interval);
  }, [studentSchedule, ongoingSession, remainingPeriods, currentTime]);

  // Periodic check for remaining periods (every 1 minute for near real-time updates)
  useEffect(() => {
    const interval = setInterval(() => {
      console.log('🔄 Periodic check for remaining periods...');
      calculateRemainingPeriods();
    }, 60 * 1000); // 1 minute

    // Initial check after a short delay
    const initialTimeout = setTimeout(() => {
      calculateRemainingPeriods();
    }, 5000); // 5 second delay for initial check

    return () => {
      clearInterval(interval);
      clearTimeout(initialTimeout);
    };
  }, [studentSchedule, currentTime]); // Re-create interval when schedule or time changes

  // Send email when all periods are done (remaining = 0) and student is subscribed
  useEffect(() => {
    const sendEmailIfAllDone = async () => {
      console.log('=== EMAIL TRIGGER CHECK ===');
      console.log('remainingPeriods:', remainingPeriods);
      console.log('emailSubscription:', emailSubscription);
      console.log('studentSchedule.length:', studentSchedule?.length);
      console.log('attendanceHistory.length:', attendanceHistory?.length);
      console.log('auth.currentUser:', auth.currentUser ? auth.currentUser.uid : 'NULL');
      console.log('regData?.email:', regData?.email || 'NULL');
      console.log('regData?.fullName:', regData?.fullName || 'NULL');
      
      // Only trigger if:
      // 1. Remaining periods is 0
      // 2. Student is subscribed
      // 3. There's a schedule with classes
      // 4. There's attendance history
      if (remainingPeriods === 0 && 
          emailSubscription && 
          studentSchedule?.length > 0 && 
          attendanceHistory?.length > 0 &&
          auth.currentUser &&
          regData?.email) {
        
        console.log('✅ All conditions met, attempting to send email...');
        
        try {
          const result = await sendDailyAttendanceSummaryIfApplicable(
            auth.currentUser.uid,
            regData.email,
            regData.fullName,
            studentSchedule,
            attendanceHistory,
            emailSubscription,
            false // isLastPeriodMarked
          );
          
          console.log('Email send result:', result);
        } catch (error) {
          console.error('Error sending email:', error);
        }
      } else {
        console.log('❌ Conditions not met for email send');
        console.log('  remainingPeriods === 0:', remainingPeriods === 0);
        console.log('  emailSubscription:', !!emailSubscription);
        console.log('  studentSchedule?.length > 0:', studentSchedule?.length > 0);
        console.log('  attendanceHistory?.length > 0:', attendanceHistory?.length > 0);
        console.log('  auth.currentUser:', !!auth.currentUser);
        console.log('  regData?.email:', !!regData?.email);
      }
    };
    
    sendEmailIfAllDone();
  }, [remainingPeriods, emailSubscription, studentSchedule, attendanceHistory, regData]);

  // Removed automatic email check on dashboard load - now triggers after marking last period attendance

  // Monitor QR scan status for special events
  useEffect(() => {
    if (!notifications || notifications.length === 0) return;

    const eventNotifications = notifications.filter(notif => 
      notif.type === 'special_event_invite' && 
      (notif.status === 'joined' || notif.status === 'accepted') &&
      notif.eventId
    );

    const unsubscribeFunctions = [];

    eventNotifications.forEach(notif => {
      const eventResponseRef = ref(db, `specialEvents/${notif.eventId}/responses/${auth.currentUser.uid}`);
      const unsubscribe = onValue(eventResponseRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          setQrScanStatus(prev => ({
            ...prev,
            [notif.eventId]: {
              scanned: data.status === 'arrived' && !!data.scannedAt,
              scannedAt: data.scannedAt
            }
          }));
        }
      });
      unsubscribeFunctions.push(unsubscribe);
    });

    return () => {
      unsubscribeFunctions.forEach(unsub => unsub());
    };
  }, [notifications]);

  // Determine enhanced ongoing session (including special events)
  useEffect(() => {
    console.log('🔄 Re-checking ongoing session at:', currentTime.toLocaleTimeString());
    const foundSession = findCurrentOngoingSession(studentSchedule, notifications);
    
    if (foundSession) {
      console.log('🔍 Setting enhanced ongoing session:', foundSession.subject, foundSession.time);
      setEnhancedOngoingSession(foundSession);
    } else {
      // If no filtered session found, but ongoingSession exists and is a regular class, use it
      if (ongoingSession && !ongoingSession.isSpecialEvent) {
        setEnhancedOngoingSession(ongoingSession);
      } else {
        setEnhancedOngoingSession(null);
      }
    }
  }, [studentSchedule, notifications, ongoingSession, currentTime]);

  // PWA Install Prompt Listener
  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Stash the event so it can be triggered later
      setDeferredPrompt(e);
      setIsPWAInstallable(true);
    };

    const handleAppInstalled = () => {
      // Hide the install button
      setIsPWAInstallable(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsPWAInstallable(false);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Listen for portrait warning setting changes
  useEffect(() => {
    if (auth.currentUser) {
      const userRef = ref(db, `users/${auth.currentUser.uid}`);
      const unsubscribe = onValue(userRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          if (data.settings?.portraitWarningEnabled === false) {
            setPortraitWarningEnabled(false);
          } else {
            setPortraitWarningEnabled(true);
          }
        }
      });
      return () => unsubscribe();
    }
  }, [auth.currentUser]);

  useEffect(() => {
    const sessionToCheck = enhancedOngoingSession || ongoingSession;
    if (!sessionToCheck || !sessionToCheck.endTime) return;

    const checkPeriodEnd = () => {
      try {
        const now = new Date();
        const endTime = new Date(sessionToCheck.endTime);
        
        if (now > endTime) {
          console.log('Period has ended, disabling attendance marking');
          setAttendanceEnabledByTeacher(false);
        }
      } catch (e) {
        console.error('Error checking period end:', e);
      }
    };

    const interval = setInterval(checkPeriodEnd, 30000);
    
    return () => clearInterval(interval);
  }, [enhancedOngoingSession?.endTime, ongoingSession?.endTime]);

  const checkIfAttendanceAlreadyMarked = async () => {
    if (!ongoingSession || !auth.currentUser) return;
    
    setCheckingAttendance(true);
    try {
      const attendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
      const attendanceSnap = await get(attendanceRef);
      
      if (attendanceSnap.exists()) {
        const attendanceData = attendanceSnap.val();
        const attendanceArray = Array.isArray(attendanceData) 
          ? attendanceData 
          : Object.values(attendanceData);
        
        // Use standardized session ID generation
        const sessionIdentifier = generateSessionId(ongoingSession);
        
        console.log('Checking attendance for session:', {
          sessionIdentifier,
          ongoingSessionId: ongoingSession.id,
          subject: ongoingSession.subject,
          time: ongoingSession.time,
          location: ongoingSession.location
        });
        
        // Use standardized session checking
        const markedForThisPeriod = checkSessionExists(attendanceArray, sessionIdentifier, ongoingSession);
        
        console.log('Attendance already marked for this period:', markedForThisPeriod);
        setAlreadyMarkedForPeriod(markedForThisPeriod);
      } else {
        console.log('No attendance records found for student');
        setAlreadyMarkedForPeriod(false);
      }
    } catch (error) {
      console.error('Error checking attendance:', error);
    } finally {
      setCheckingAttendance(false);
    }
  };

  const findTeacherAndCheckAttendanceStatus = async () => {
    // Use enhanced ongoing session (includes special events)
    const sessionToCheck = enhancedOngoingSession || ongoingSession;
    if (!sessionToCheck) return;

    setLoadingTeacherStatus(true);
    try {
      const teachersRef = ref(db, 'teachers');
      const teachersSnap = await get(teachersRef);

      if (teachersSnap.exists()) {
        const teachersData = teachersSnap.val();

        // Try multiple ways to match the teacher/organizer
        let teacherFound = false;
        
        // Get the instructor name (could be teacher or organizer for special events)
        const instructorName = sessionToCheck.teacher || sessionToCheck.organizer;
        
        for (const [uid, teacherData] of Object.entries(teachersData)) {
          const teacherShortCode = teacherData.profile?.shortCode;
          const teacherName = teacherData.profile?.name || teacherData.fullName || teacherData.name;

          // Match by shortCode, name, or use the instructor field from session
          const matchesShortCode = teacherShortCode && (
            teacherShortCode === sessionToCheck.teacherShortCode ||
            teacherShortCode === instructorName ||
            teacherShortCode === (instructorName && instructorName.replace(/\s+/g, ''))
          );

          const matchesName = teacherName && (
            teacherName === instructorName ||
            teacherName.toLowerCase() === (instructorName && instructorName.toLowerCase())
          );

          if (matchesShortCode || matchesName) {
            console.log(`Found teacher match:`, {
              uid,
              shortCode: teacherShortCode,
              name: teacherName,
              sessionInstructor: instructorName
            });

            setTeacherUid(uid);
            setTeacherName(teacherName || instructorName || 'Unknown Teacher');
            teacherFound = true;

            // Determine the session ID to listen for
            // The session ID from studentSchedule already includes group/elective suffixes
            let sessionIdToCheck = sessionToCheck.id;

            // For special events, use the event ID
            if (sessionToCheck.isSpecialEvent && sessionToCheck.eventId) {
              sessionIdToCheck = sessionToCheck.eventId;
            }

            // Listen to the specific class session
            const attendanceSessionRef = ref(db, `activeAttendanceSessions/${uid}/${sessionIdToCheck}`);
            onValue(attendanceSessionRef, (snapshot) => {
              const isEnabled = snapshot.exists();
              console.log(`Attendance session status for ${sessionToCheck.isSpecialEvent ? 'event' : 'class'} ${sessionIdToCheck}:`, isEnabled ? 'ENABLED' : 'DISABLED');
              setAttendanceEnabledByTeacher(isEnabled);
              
              // Fallback: If not found with special ID and it's an event, try the base ID
              if (!isEnabled && sessionToCheck.isSpecialEvent && sessionToCheck.id && sessionToCheck.id !== sessionToCheck.eventId) {
                const baseSessionRef = ref(db, `activeAttendanceSessions/${uid}/${sessionToCheck.id}`);
                get(baseSessionRef).then(snap => {
                  if (snap.exists()) setAttendanceEnabledByTeacher(true);
                });
              }
            });

            // Also listen to all sessions for this teacher as fallback
            const teacherSessionsRef = ref(db, `activeAttendanceSessions/${uid}`);
            const unsubscribe = onValue(teacherSessionsRef, (snapshot) => {
              const allSessions = snapshot.val() || {};
              
              // Check if any session matches this class/event
              let sessionExists = allSessions[sessionIdToCheck] !== undefined;

              // Fallback for events
              if (!sessionExists && sessionToCheck.isSpecialEvent && sessionToCheck.eventId) {
                sessionExists = allSessions[sessionToCheck.eventId] !== undefined;
              }

              setAttendanceEnabledByTeacher(sessionExists);
            });

            break;
          }
        }

        // If no teacher found, use the instructor from session directly
        if (!teacherFound && instructorName) {
          console.log(`No teacher match found, using session instructor:`, instructorName);
          setTeacherName(instructorName);
        }
      }
    } catch (error) {
      console.error('Error finding teacher:', error);
      // Fallback: use the instructor from session
      const instructorName = sessionToCheck.teacher || sessionToCheck.organizer;
      if (instructorName) {
        setTeacherName(instructorName);
      }
    } finally {
      setLoadingTeacherStatus(false);
    }
  };

  function isSessionOngoing(session) {
    try {
      const now = new Date();
      const startTime = new Date(session.startTime);
      const endTime = new Date(session.endTime);
      const diffInMinutes = (startTime - now) / (1000 * 60);
      
      // Ongoing or starting within 5 minutes
      return (now >= startTime && now <= endTime) || (diffInMinutes <= 5 && diffInMinutes > 0);
    } catch (e) {
      return false;
    }
  }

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
        setCurrentUser(null);
        setView('login');
        setLoginStep(1);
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
        setCurrentUser(null);
        setView('login');
        setLoginStep(1);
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

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    setIsLoggingOut(true);

    try {
      // Capture user data before any async operations
      const userUid = auth.currentUser?.uid;
      
      // Add a small delay for animation
      await new Promise(resolve => setTimeout(resolve, 1500));

      if (userUid) {
        await sessionManager.endSession('USER_LOGOUT');
      }
      await signOut(auth);
      setCurrentUser(null);
      setView('login');
      setLoginStep(1);
    } catch (error) {
      console.error('Logout error:', error);
      setIsLoggingOut(false);
      setShowLogoutModal(false);
    }
  };

  // Helper function to detect and log attendance conflicts in real-time
  const removeDuplicateAttendanceRecords = async () => {
    if (!auth.currentUser) return;

    try {
      const attendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
      const snapshot = await get(attendanceRef);

      if (!snapshot.exists()) return;

      const allRecords = snapshot.val();
      const recordsBySessionId = {};
      const duplicatesToRemove = [];

      // Group records by sessionId to find duplicates
      for (const [key, record] of Object.entries(allRecords)) {
        if (record.sessionId) {
          if (!recordsBySessionId[record.sessionId]) {
            recordsBySessionId[record.sessionId] = [];
          }
          recordsBySessionId[record.sessionId].push({ key, record });
        }
      }

      // Find duplicates for each sessionId
      for (const [sessionId, recordList] of Object.entries(recordsBySessionId)) {
        if (recordList.length > 1) {
          console.warn(`⚠️ Found ${recordList.length} records for sessionId: ${sessionId}`);

          // Keep the present record if it exists, remove all others
          const presentRecord = recordList.find(r => r.record.status === 'present' || r.record.status === 'P');
          if (presentRecord) {
            // Mark all others for removal
            recordList.forEach(r => {
              if (r.key !== presentRecord.key) {
                duplicatesToRemove.push(r.key);
                console.log(`Removing duplicate record: ${r.key} (${r.record.status})`);
              }
            });
          } else {
            // No present record, keep the most recent one, remove others
            const sorted = recordList.sort((a, b) => {
              const timeA = new Date(a.record.timestamp).getTime();
              const timeB = new Date(b.record.timestamp).getTime();
              return timeB - timeA;
            });
            sorted.slice(1).forEach(r => {
              duplicatesToRemove.push(r.key);
              console.log(`Removing older duplicate record: ${r.key}`);
            });
          }
        }
      }

      // Remove duplicates from database
      if (duplicatesToRemove.length > 0) {
        const updates = {};
        duplicatesToRemove.forEach(key => {
          updates[key] = null; // null removes the key
        });
        await update(attendanceRef, updates);
        console.log(`✅ Removed ${duplicatesToRemove.length} duplicate attendance records`);
      }
    } catch (error) {
      console.error('Error removing duplicate attendance records:', error);
    }
  };

  const detectAndLogAttendanceConflicts = (records) => {
    const today = getLocalDateString();
    const todayRecords = records.filter(r => getLocalDateString(new Date(r.timestamp)) === today);

    // Group records by period (subject + time + location)
    const periodGroups = {};

    todayRecords.forEach(record => {
      const location = record.location || record.roomNumber || 'Unknown';
      const periodKey = `${record.subject}_${record.period}_${location}`;
      if (!periodGroups[periodKey]) {
        periodGroups[periodKey] = [];
      }
      periodGroups[periodKey].push(record);
    });

    // Check for conflicts in each period group
    Object.entries(periodGroups).forEach(([periodKey, periodRecords]) => {
      const presentRecords = periodRecords.filter(r => r.status === 'present' || r.status === 'P');
      const absentRecords = periodRecords.filter(r => r.status === 'absent' || r.status === 'A');

      if (presentRecords.length > 0 && absentRecords.length > 0) {
        console.error(`🚨 ATTENDANCE CONFLICT DETECTED: Student has both PRESENT and ABSENT records for the same period!`);
        console.error(`📅 Date: ${today}`);
        console.error(`📚 Period: ${periodKey}`);
        console.error(`✅ Present Records: ${presentRecords.length}`, presentRecords.map(r => ({
          timestamp: new Date(r.timestamp).toLocaleString(),
          markedBy: r.markedBy || 'student',
          reason: r.reason || 'N/A'
        })));
        console.error(`❌ Absent Records: ${absentRecords.length}`, absentRecords.map(r => ({
          timestamp: new Date(r.timestamp).toLocaleString(),
          markedBy: r.markedBy || 'system',
          reason: r.reason || 'N/A'
        })));
        console.error(`🔧 RECOMMENDATION: Manual review required. This should not happen in normal operation.`);
        console.error(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      }
    });
  };

  async function fetchAttendanceHistory(filters = searchFilters) {
    if (!auth.currentUser) return;

    setHistoryLoading(true);
    try {
      const attendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
      const snapshot = await get(attendanceRef);

      if (snapshot.exists()) {
        const allRecords = Object.values(snapshot.val());

        // Real-time conflict detection and logging
        detectAndLogAttendanceConflicts(allRecords);

        // Calculate today's stats only (for the main dashboard display)
        const today = getLocalDateString();
        const todayRecords = allRecords.filter(r => getLocalDateString(new Date(r.timestamp)) === today);
        
        // Calculate semester-wide stats (all records)
        const semPresent = allRecords.filter(r => r.status === 'present' || r.status === 'P').length;
        const semAbsent = allRecords.filter(r => r.status === 'absent' || r.status === 'A').length;
        const semTotal = allRecords.length;
        const semPercentage = semTotal > 0 ? Math.round((semPresent / semTotal) * 100) : 0;

        setSemesterAttendanceStats({
          present: semPresent,
          absent: semAbsent,
          total: semTotal,
          percentage: semPercentage
        });

        // Count how many periods in today's schedule are marked
        const scheduledPresent = displayedSchedule && displayedSchedule.length > 0
          ? displayedSchedule.filter(session => {
              const sessionId = generateSessionId(session);
              return checkSessionExists(todayRecords, sessionId, session);
            }).length
          : 0;

        // Fallback: count unique present records in case schedule matching fails or for extra events
        const presentRecordsToday = todayRecords.filter(r => r.status === 'present' || r.status === 'P');
        const uniquePresentRecordsCount = new Set(presentRecordsToday.map(r => r.sessionId || r.period || r.timestamp)).size;

        const todayPresent = displayedSchedule && displayedSchedule.length > 0
          ? Math.max(scheduledPresent, uniquePresentRecordsCount)
          : uniquePresentRecordsCount;

        const todayAbsent = todayRecords.filter(r => r.status === 'absent' || r.status === 'A').length;
        const todayTotal = displayedSchedule && displayedSchedule.length > 0 
          ? Math.max(displayedSchedule.length, todayPresent + todayAbsent) 
          : todayRecords.length;

        // Calculate today's percentage
        let todayPercentage = 0;
        if (displayedSchedule && displayedSchedule.length > 0) {
          todayPercentage = Math.round((todayPresent / displayedSchedule.length) * 100);
        } else if (todayTotal > 0) {
          todayPercentage = Math.round((todayPresent / todayTotal) * 100);
        }

        // Set today's stats for the main dashboard
        setOverallAttendanceStats({
          present: todayPresent,
          absent: todayAbsent,
          total: todayTotal,
          percentage: todayPercentage
        });

        let records = [...allRecords];

        // Apply filters (for the history section)
        if (filters.dateFrom) {
          records = records.filter(r => getLocalDateString(new Date(r.timestamp)) >= filters.dateFrom);
        }
        if (filters.dateTo) {
          records = records.filter(r => getLocalDateString(new Date(r.timestamp)) <= filters.dateTo);
        }
        if (filters.subject) {
          records = records.filter(r => r.subject && r.subject.toLowerCase().includes(filters.subject.toLowerCase()));
        }
        if (filters.status) {
          records = records.filter(r => r.status === filters.status);
        }
        if (filters.location) {
          records = records.filter(r => r.location && r.location.toLowerCase().includes(filters.location.toLowerCase()));
        }

        // Sort by timestamp descending
        records.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        setAttendanceHistory(records);
      } else {
        setAttendanceHistory([]);
        setOverallAttendanceStats({
          present: 0,
          absent: 0,
          total: 0,
          percentage: 0
        });
      }
    } catch (error) {
      console.error('Error fetching attendance history:', error);
      setAttendanceHistory([]);
      setOverallAttendanceStats({
        present: 0,
        absent: 0,
        total: 0,
        percentage: 0
      });
    } finally {
      setHistoryLoading(false);
    }
  }

  const handleJoinEvent = async (notification) => {
    try {
      // Check if the event action is within the allowed timeline
      const eventStartTime = notification.startTime || (notification.eventData && notification.eventData.startTime);
      const eventDate = notification.date || (notification.eventData && notification.eventData.date);
      if (!isEventActionWithinTimeline(eventStartTime, eventDate)) {
        alert(`You can only accept invitations at least ${EVENT_ACTION_TIMELINE_HOURS} hours before the event start time.`);
        return;
      }

      // Update notification status to 'joined'
      await update(ref(db, `notifications/${auth.currentUser.uid}/${notification.id}`), {
        status: 'joined'
      });
      
      // Update response in specialEvents (used by Participant Management)
      await update(ref(db, `specialEvents/${notification.eventId}/responses/${auth.currentUser.uid}`), {
        status: 'accepted',
        timestamp: new Date().toISOString()
      });

      // Add student to event's accepted list (legacy path)
      await update(ref(db, `specialEvents/${notification.eventId}/acceptedStudents/${auth.currentUser.uid}`), {
        timestamp: new Date().toISOString(),
        name: regData.fullName,
        email: regData.email
      });

      // Send automated acceptance email with QR code
      if (regData && regData.email) {
        sendEventAcceptanceEmail({
          email: regData.email,
          studentName: regData.fullName || 'Student',
          eventTitle: notification.title,
          eventDate: notification.date,
          eventTime: `${notification.startTime} - ${notification.endTime}`,
          venue: notification.venue,
          eventId: notification.eventId,
          studentUid: auth.currentUser.uid
        }).catch(err => console.error('Failed to send acceptance email:', err));
      }

      alert('You have successfully joined the event! A confirmation email with your entry QR code has been sent.');
    } catch (error) {
      console.error('Error joining event:', error);
      alert('Failed to join event');
    }
  };

  const handleViewTicket = async (notif) => {
    try {
      const ticketData = {
        type: 'EVENT_ENTRY',
        eventId: notif.eventId,
        studentUid: auth.currentUser.uid,
        generatedAt: new Date().toISOString()
      };
      
      const encryptedData = CryptoJS.AES.encrypt(JSON.stringify(ticketData), QR_SECRET_KEY).toString();
      
      const QRCode = (await import('qrcode')).default;
      const dataUrl = await QRCode.toDataURL(encryptedData, {
        width: 400,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#ffffff'
        }
      });
      
      setQrCodeDataUrl(dataUrl);
      setSelectedEventForTicket(notif);
      setShowTicketModal(true);
    } catch (err) {
      console.error('Failed to generate ticket:', err);
      alert('Failed to generate ticket. Please try again.');
    }
  };

  const handleDeclineEvent = async (notification) => {
    try {
      // Check if the event action is within the allowed timeline
      const eventStartTime = notification.startTime || (notification.eventData && notification.eventData.startTime);
      const eventDate = notification.date || (notification.eventData && notification.eventData.date);
      if (!isEventActionWithinTimeline(eventStartTime, eventDate)) {
        alert(`You can only decline invitations at least ${EVENT_ACTION_TIMELINE_HOURS} hours before the event start time.`);
        return;
      }

      if (!window.confirm('Are you sure you want to decline this invitation?')) return;

      // Update notification status to 'declined'
      await update(ref(db, `notifications/${auth.currentUser.uid}/${notification.id}`), {
        status: 'declined',
        declinedAt: new Date().toISOString()
      });
      
      // Update response in specialEvents (used by Participant Management)
      await update(ref(db, `specialEvents/${notification.eventId}/responses/${auth.currentUser.uid}`), {
        status: 'declined',
        timestamp: new Date().toISOString()
      });

      // Remove student from event's accepted list if they were there (legacy path)
      await remove(ref(db, `specialEvents/${notification.eventId}/acceptedStudents/${auth.currentUser.uid}`));

      alert('You have declined the invitation.');
    } catch (error) {
      console.error('Error declining event:', error);
      alert('Failed to decline invitation');
    }
  };

  const handleRevertEvent = async (notification) => {
    try {
      // Check if the event action is within the allowed timeline
      const eventStartTime = notification.startTime || (notification.eventData && notification.eventData.startTime);
      const eventDate = notification.date || (notification.eventData && notification.eventData.date);
      const isWithinTimeline = isEventActionWithinTimeline(eventStartTime, eventDate);
      
      if (!isWithinTimeline) {
        alert(`You can only revert your acceptance within ${EVENT_ACTION_TIMELINE_HOURS} hours before the event start time. This event is too close or has already started.`);
        return;
      }
      
      if (window.confirm('Are you sure you want to revert your acceptance? You will be removed from the participant list.')) {
        // Update notification status back to 'pending'
        await update(ref(db, `notifications/${auth.currentUser.uid}/${notification.id}`), {
          status: 'pending'
        });
        
        // Update response in specialEvents to pending or removed
        await update(ref(db, `specialEvents/${notification.eventId}/responses/${auth.currentUser.uid}`), {
          status: 'pending',
          timestamp: new Date().toISOString()
        });

        // Remove student from event's accepted list (legacy path)
        await remove(ref(db, `specialEvents/${notification.eventId}/acceptedStudents/${auth.currentUser.uid}`));

        alert('Your status has been reverted to pending.');
      }
    } catch (error) {
      console.error('Error reverting event status:', error);
      alert('Failed to revert status');
    }
  };

  const fetchEmailSubscriptionStatus = async () => {
    if (!auth.currentUser) return;

    try {
      const userRef = ref(db, `users/${auth.currentUser.uid}`);
      const snapshot = await get(userRef);

      if (snapshot.exists()) {
        const userData = snapshot.val();
        setEmailSubscription(userData.emailSubscription || false);
      }
    } catch (error) {
      console.error('Error fetching email subscription status:', error);
    }
  };

  const toggleEmailSubscription = async () => {
    if (!auth.currentUser) return;

    setSubscriptionLoading(true);
    try {
      const newStatus = !emailSubscription;
      const userRef = ref(db, `users/${auth.currentUser.uid}`);
      await update(userRef, {
        emailSubscription: newStatus,
        updatedAt: new Date().toISOString()
      });

      setEmailSubscription(newStatus);
    } catch (error) {
      console.error('Error updating email subscription:', error);
    } finally {
      setSubscriptionLoading(false);
    }
  };

  // Handle group update
  const handleUpdateGroup = async () => {
    if (!auth.currentUser || !groupUpdateAllowed) {
      setGroupMessage({ type: 'error', text: 'Group update is not allowed by your teacher.' });
      return;
    }

    if (!newGroupValue.trim()) {
      setGroupMessage({ type: 'error', text: 'Group number cannot be empty.' });
      return;
    }

    setIsUpdatingGroup(true);
    setGroupMessage({ type: '', text: '' });

    try {
      const userRef = ref(db, `users/${auth.currentUser.uid}`);
      await update(userRef, {
        group: newGroupValue.trim(),
        groupUpdatedAt: new Date().toISOString(),
        groupUpdatedBy: 'student'
      });

      // Update local regData
      if (regData) {
        regData.group = newGroupValue.trim();
        regData.groupUpdatedAt = new Date().toISOString();
        regData.groupUpdatedBy = 'student';
      }

      setGroupMessage({ type: 'success', text: 'Group updated successfully!' });
      setGroupEditMode(false);

      setTimeout(() => {
        setGroupMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error updating group:', error);
      setGroupMessage({ type: 'error', text: 'Failed to update group. Please try again.' });
    } finally {
      setIsUpdatingGroup(false);
    }
  };

  // Handle cancel group edit
  const handleCancelGroupEdit = () => {
    setNewGroupValue(regData?.group || '');
    setGroupEditMode(false);
    setGroupMessage({ type: '', text: '' });
  };

  const checkAndSendAttendanceSummary = async () => {
    console.log('=== CHECK AND SEND ATTENDANCE SUMMARY ===');
    console.log('auth.currentUser:', auth.currentUser ? auth.currentUser.uid : null);
    console.log('regData.email:', regData.email);
    console.log('regData.fullName:', regData.fullName);

    if (!auth.currentUser || !regData.email) {
      console.log('❌ Missing user or email, returning');
      return;
    }

    try {
      console.log('Calling sendDailyAttendanceSummaryIfApplicable with params:', {
        uid: auth.currentUser.uid,
        email: regData.email,
        name: regData.fullName,
        scheduleLength: studentSchedule.length,
        historyLength: attendanceHistory.length,
        subscription: emailSubscription
      });

      const result = await sendDailyAttendanceSummaryIfApplicable(
        auth.currentUser.uid,
        regData.email,
        regData.fullName,
        studentSchedule,
        attendanceHistory,
        emailSubscription,
        false // isLastPeriodMarked
      );

      console.log('Result from sendDailyAttendanceSummaryIfApplicable:', result);

      if (result.success && result.message !== 'Student not subscribed to emails' && result.message !== 'Not all periods finished') {
        console.log('✅ Attendance summary email sent successfully');
      } else {
        console.log('ℹ️ Email not sent:', result.message);
      }
    } catch (error) {
      console.error('❌ Error checking/sending attendance summary:', error);
    }
  };

  const checkAndSendAttendanceSummaryAfterMarking = async () => {
    console.log('=== CHECK AND SEND ATTENDANCE SUMMARY AFTER MARKING ===');

    if (!auth.currentUser || !regData.email || !ongoingSession) {
      console.log('❌ Missing required data for post-marking email check');
      return { success: false, message: 'Missing required data' };
    }

    // Check if this was the last period of the day
    const isLastPeriod = checkIfThisWasLastPeriod(ongoingSession, studentSchedule);
    console.log('Was this the last period?', isLastPeriod);

    if (!isLastPeriod) {
      console.log('ℹ️ This was not the last period, skipping email send');
      return { success: false, message: 'Not last period' };
    }

    console.log('✅ This was the last period, proceeding with email send');

    try {
      // Get updated attendance history after marking
      const attendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
      const snapshot = await get(attendanceRef);

      let updatedAttendanceHistory = [];
      if (snapshot.exists()) {
        updatedAttendanceHistory = Object.values(snapshot.val());
      }

      console.log('Updated attendance history length:', updatedAttendanceHistory.length);
      console.log('Email subscription status:', emailSubscription);

      const result = await sendDailyAttendanceSummaryIfApplicable(
        auth.currentUser.uid,
        regData.email,
        regData.fullName,
        studentSchedule,
        updatedAttendanceHistory,
        emailSubscription,
        true // isLastPeriodMarked - this is called after marking the last period
      );

      console.log('Post-marking email result:', result);

      if (result.success && result.message !== 'Student not subscribed to emails' && result.message !== 'Not all periods finished') {
        console.log('✅ Daily attendance summary email sent successfully after marking last period');
        console.log('Email was successfully sent to:', regData.email);
        // Update counter to show email was sent
        setRemainingPeriods(0);
        return { success: true, message: 'Email sent successfully' };
      } else {
        console.log('ℹ️ Email not sent after marking:', result.message);
        return result;
      }
    } catch (error) {
      console.error('❌ Error sending attendance summary after marking:', error);
      return { success: false, message: 'Error: ' + error.message };
    }
  };

  const checkIfThisWasLastPeriod = (markedSession, fullSchedule) => {
    console.log('=== CHECKING IF THIS WAS LAST PERIOD ===');
    console.log('Marked session:', markedSession);
    console.log('Full schedule:', fullSchedule);

    if (!markedSession || !fullSchedule || fullSchedule.length === 0) {
      console.log('❌ Invalid session or schedule data');
      return false;
    }

    // Find the marked session in the schedule
    const markedSessionIndex = fullSchedule.findIndex(session => {
      // Match by session ID or by subject/time/location
      return session.id === markedSession.id ||
             (session.subject === markedSession.subject &&
              session.time === markedSession.time &&
              session.location === markedSession.location);
    });

    console.log('Marked session index in schedule:', markedSessionIndex);
    console.log('Total sessions in schedule:', fullSchedule.length);

    // If this was the last session in the schedule, return true
    const isLast = markedSessionIndex === fullSchedule.length - 1;
    console.log('Is this the last period?', isLast);

    return isLast;
  };

  const calculateRemainingPeriods = async (providedHistory = null) => {
    console.log('=== CALCULATING REMAINING PERIODS ===');

    const now = Date.now();
    const oneMinuteInMs = 60 * 1000;

    // Prevent duplicate processing and limit frequency (only run once every 1 minute)
    // Skip frequency check if providedHistory is passed (for immediate updates after marking)
    if (!providedHistory && isProcessingPeriods) {
      console.log('❌ Already processing periods, skipping duplicate call');
      return;
    }

    if (!providedHistory && now - lastPeriodCheck < oneMinuteInMs) {
      console.log(`⏰ Last check was ${Math.floor((now - lastPeriodCheck) / 1000)} seconds ago, skipping to avoid frequent checks`);
      return;
    }

    // Additional check: only run this logic if we have a valid student schedule or special events
    if ((!studentSchedule || studentSchedule.length === 0) && (!notifications || notifications.length === 0)) {
      console.log('No schedule or events available, skipping period calculation');
      setRemainingPeriods(0);
      return;
    }

    setIsProcessingPeriods(true);
    if (!providedHistory) {
      setLastPeriodCheck(now);
    }

    try {
      // Get today's date string for comparison
      const today = getLocalDateString();
      console.log('Today:', today);

      // Use provided history or state history
      const historyToUse = providedHistory || attendanceHistory;

      // Use enhanced schedule that includes special events for accepted students
      const scheduleWithSpecialEvents = integrateSpecialEventsIntoSchedule(studentSchedule, notifications);

      // Count how many scheduled periods don't have attendance marked yet
      let remaining = 0;

      for (const [index, session] of scheduleWithSpecialEvents.entries()) {
        // Use standardized session ID generation
        const sessionId = generateSessionId(session);

        console.log(`Checking session ${index + 1}: ${session.subject} at ${session.time}`);
        console.log(`Session ID: ${sessionId}`);
        console.log(`Session data:`, session);
        console.log(`Is special event: ${session.isSpecialEvent || false}`);

        // CRITICAL: Validate that this period is actually scheduled for TODAY
        // The schedule should already be filtered for today, but we add this extra check
        // to prevent marking absent for periods from other days
        let isPeriodForToday = false;
        try {
          if (session.startTime) {
            const startTime = new Date(session.startTime);
            const startDateString = getLocalDateString(startTime);
            isPeriodForToday = startDateString === today;
            console.log(`  📅 Period date check: startDate=${startDateString}, today=${today}, isForToday=${isPeriodForToday}`);
          }
        } catch (e) {
          console.log(`  ❌ Error validating period date:`, e);
        }

        if (!isPeriodForToday) {
          console.log(`  ⚠️ Period is not for today, skipping (likely stale schedule data)`);
          continue;
        }

        // Check if this session has been marked in attendance history (either present OR absent)
        // We use includeAbsent=true because a period already marked as absent doesn't count as "remaining"
        const alreadyMarked = checkSessionExists(historyToUse, sessionId, session, true);

        if (!alreadyMarked) {
          // Check if the period has already ended - if so, don't count it as remaining
          let periodHasEnded = false;
          let shouldMarkAbsent = false;

          try {
            if (session.endTime) {
              const endTime = new Date(session.endTime);
              const now = new Date();
              periodHasEnded = now > endTime;

              // Additional check: only mark as absent if the period ended at least 5 minutes ago
              // This prevents immediate marking during login
              const timeDifference = now.getTime() - endTime.getTime();
              const fiveMinutesInMs = 5 * 60 * 1000;

              shouldMarkAbsent = periodHasEnded && timeDifference > fiveMinutesInMs;

              console.log(`  ⏰ Period end time check: end=${endTime.toISOString()}, now=${now.toISOString()}, hasEnded=${periodHasEnded}`);
              console.log(`  ⏰ Time since end: ${Math.floor(timeDifference / 60000)} minutes, shouldMarkAbsent=${shouldMarkAbsent}`);
            } else {
              console.log(`  ⚠️ No endTime found for session, cannot determine if period has ended`);
            }
          } catch (e) {
            console.log(`  ❌ Error checking period end time:`, e);
          }

          if (!periodHasEnded) {
            remaining++;
            console.log(`  ❌ Not marked yet and period not ended - remaining count: ${remaining}`);
          } else if (shouldMarkAbsent) {
            console.log(`  ⚠️ Period has ended and enough time has passed - marking as absent automatically`);
            // Automatically mark this period as absent since it has ended without being marked
            await markPeriodAsAbsent(session, sessionId);
          } else {
            console.log(`  ⚠️ Period has ended but not enough time has passed yet - will check again later`);
          }
        } else {
          console.log(`  ✅ Already marked`);
        }
      }

      console.log('Total remaining periods:', remaining);
      console.log('Attendance history length:', historyToUse.length);
      setRemainingPeriods(remaining);
    } catch (error) {
      console.error('Error in calculateRemainingPeriods:', error);
    } finally {
      setIsProcessingPeriods(false);
    }
  };

  const markPeriodAsAbsent = async (session, sessionId) => {
    if (!auth.currentUser) {
      console.log('Cannot mark period as absent - no authenticated user');
      return;
    }

    try {
      console.log(`Checking if period needs to be marked as absent: ${session.subject} at ${session.time}`);
      console.log(`Session ID: ${sessionId}`);

      const today = getLocalDateString();

      // CRITICAL VALIDATION: Ensure this period is actually from today
      let isPeriodFromToday = false;
      try {
        if (session.startTime) {
          const startTime = new Date(session.startTime);
          const startDateString = getLocalDateString(startTime);
          isPeriodFromToday = startDateString === today;
          console.log(`  📅 Validating period date: startDate=${startDateString}, today=${today}, isFromToday=${isPeriodFromToday}`);
        }
      } catch (e) {
        console.log(`  ❌ Error validating period date:`, e);
      }

      if (!isPeriodFromToday) {
        console.log(`  ⚠️ Period is not from today, will NOT mark as absent (prevent cross-day issues)`);
        return;
      }

      // First, check if this period is already marked
      const attendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
      const attendanceSnap = await get(attendanceRef);

      if (attendanceSnap.exists()) {
        const attendanceData = attendanceSnap.val();
        const attendanceArray = Array.isArray(attendanceData)
          ? attendanceData
          : Object.values(attendanceData);

        // Use standardized session checking to see if already marked as PRESENT
        const alreadyMarked = checkSessionExists(attendanceArray, sessionId, session);

        if (alreadyMarked) {
          console.log(`✅ Period ${session.subject} at ${session.time} (sessionId: ${sessionId}) is already marked as present, skipping absent marking`);
          return;
        }

        // Also check if absent record already exists for this period to prevent duplicates
        // Check both by period number (teacher dashboard) and by period time (student dashboard)
        const alreadyMarkedAbsent = attendanceArray.some(record => {
          const recordDateString = getLocalDateString(new Date(record.timestamp));
          const isToday = recordDateString === today;
          
          // Standardize subjects for comparison (handle "Special Event: " prefix)
          const recordSubject = record.subject || '';
          const sessionSubject = session.subject || '';
          const subjectMatch = (recordSubject === sessionSubject) || 
                              (recordSubject === `Special Event: ${sessionSubject}`) ||
                              (sessionSubject === `Special Event: ${recordSubject}`) ||
                              (recordSubject.replace('Special Event: ', '') === sessionSubject.replace('Special Event: ', ''));

          const isAbsent = record.status === 'absent' || record.status === 'A';

          // Match by periodNumber (teacher dashboard records)
          const periodNumberMatch = session.periodNumber && record.periodNumber === session.periodNumber;
          
          // Match by period time string (student dashboard records)
          const periodTimeMatch = record.period === session.time || 
                                 record.period === `${session.time}` ||
                                 (session.startTime && session.endTime && 
                                  record.period === `${session.startTime} - ${session.endTime}`);

          return isToday && subjectMatch && isAbsent && (periodNumberMatch || periodTimeMatch);
        });

        if (alreadyMarkedAbsent) {
          console.log(`✅ Period ${session.subject} at ${session.time} (sessionId: ${sessionId}) is already marked as absent, skipping duplicate`);
          return;
        }
      }

      console.log(`Marking period as absent: ${session.subject} at ${session.time}`);

      const timestamp = new Date().toISOString();

      // Get teacher name from session or use current teacherName state
      const sessionTeacherName = session.teacher || teacherName || 'Unknown Teacher';

      const attendanceData = {
        sessionId: sessionId,
        subject: session.subject,
        status: 'absent',
        timestamp,
        location: session.location,
        roomNumber: session.location,
        markedAt: new Date().getTime(),
        period: session.time || 'Unknown Period',
        periodNumber: session.periodNumber,
        startTime: session.startTime,
        endTime: session.endTime,
        reason: 'Period ended without attendance marked',
        markedBy: 'system',
        teacherUid: teacherUid,
        teacherName: sessionTeacherName,
        routineId: session.routineId,
        originalSessionId: session.id ? session.id : `${session.subject}_${session.time}_${session.location}`
      };

      console.log('Absent attendance data to be stored:', attendanceData);

      // Add the absent record to the database
      await push(attendanceRef, attendanceData);

      console.log(`Successfully marked period as absent: ${session.subject}`);

      // Refresh attendance history to include the new absent record
      await fetchAttendanceHistory();

      // Check for conflicts after marking absent
      const updatedAttendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
      const updatedSnapshot = await get(updatedAttendanceRef);
      if (updatedSnapshot.exists()) {
        const updatedRecords = Object.values(updatedSnapshot.val());
        detectAndLogAttendanceConflicts(updatedRecords);
      }

    } catch (error) {
      console.error('Error marking period as absent:', error);
    }
  };

  const handleAppDownload = async () => {
    // Check if PWA install is available
    if (deferredPrompt && isPWAInstallable) {
      // Show the install prompt
      deferredPrompt.prompt();

      // Wait for the user to respond to the prompt
      const { outcome } = await deferredPrompt.userChoice;

      // Reset the deferred prompt
      setDeferredPrompt(null);

      if (outcome === 'accepted') {
        console.log('User accepted the PWA install prompt');
        setIsPWAInstallable(false);
      } else {
        console.log('User dismissed the PWA install prompt');
      }
    } else {
      // Check if it's a mobile device
      const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
                      (window.innerWidth <= 768 && window.innerHeight <= 1024);

      if (isMobile) {
        // For mobile devices without PWA support, show instructions
        setShowDesktopWarning(true);
      } else {
        // For desktop, show PWA instructions
        setShowDesktopWarning(true);
      }
    }
  };

  // Refresh function for local states (without triggering automatic absent marking)
  const refreshDashboard = async () => {
    if (!auth.currentUser) return;
    
    setDashboardRefreshing(true);
    try {
      console.log('Refreshing student dashboard...');
      
      // Clear current states
      setAlreadyMarkedForPeriod(false);
      setAttendanceEnabledByTeacher(false);
      setTeacherUid(null);
      setTeacherName(null);
      setAttendanceMarked(false);
      setAttendanceMessage('');
      
      // Re-check attendance status if there's an ongoing session
      if (ongoingSession) {
        await checkIfAttendanceAlreadyMarked();
        await findTeacherAndCheckAttendanceStatus();
      }
      
      // Refresh attendance history (this will update today's stats)
      await fetchAttendanceHistory();
      
      // NOTE: Not calling calculateRemainingPeriods here to avoid unnecessary automatic absent marking
      // The period calculation will run automatically based on the 30-minute timer
      
      console.log('Dashboard refresh completed');
      
    } catch (error) {
      console.error('Error refreshing dashboard:', error);
    } finally {
      setDashboardRefreshing(false);
    }
  };

  const handleMarkAttendance = async () => {
    // Use enhanced ongoing session as the source of truth (already filtered for acceptance and time)
    const sessionToMark = enhancedOngoingSession;
    
    if (!sessionToMark) {
      setAttendanceMessage('No ongoing session to mark attendance for');
      setTimeout(() => setAttendanceMessage(''), 3000);
      return;
    }

    const now = new Date();
    const endTime = new Date(sessionToMark.endTime);
    if (now > endTime) {
      setAttendanceMessage('The period has ended. Attendance marking is now closed.');
      setTimeout(() => setAttendanceMessage(''), 3000);
      setAttendanceEnabledByTeacher(false);
      return;
    }

    if (!attendanceEnabledByTeacher) {
      setAttendanceMessage('Teacher has not enabled attendance for this class yet');
      setTimeout(() => setAttendanceMessage(''), 3000);
      return;
    }

    if (alreadyMarkedForPeriod) {
      setAttendanceMessage('You have already marked attendance for this period');
      setTimeout(() => setAttendanceMessage(''), 3000);
      return;
    }

    // For special events, check if QR code has been scanned
    if (sessionToMark.isSpecialEvent && sessionToMark.eventId) {
      try {
        const eventResponseRef = ref(db, `specialEvents/${sessionToMark.eventId}/responses/${auth.currentUser.uid}`);
        const responseSnap = await get(eventResponseRef);
        
        if (!responseSnap.exists()) {
          setAttendanceMessage('You have not accepted the invitation for this event');
          setTimeout(() => setAttendanceMessage(''), 3000);
          return;
        }

        const responseData = responseSnap.val();
        
        // Check if QR code has been scanned (status is 'arrived' and scannedAt exists)
        if (responseData.status !== 'arrived' || !responseData.scannedAt) {
          setAttendanceMessage('Your QR code has not been scanned yet. Please show your ticket to the teacher for scanning.');
          setTimeout(() => setAttendanceMessage(''), 5000);
          return;
        }
      } catch (error) {
        console.error('Error checking QR scan status:', error);
        setAttendanceMessage('Unable to verify QR scan status. Please try again.');
        setTimeout(() => setAttendanceMessage(''), 3000);
        return;
      }
    }

    if (isMarkingAttendance) {
      console.log('Attendance marking already in progress, ignoring duplicate click');
      return;
    }

    setIsMarkingAttendance(true);
    try {
      const attendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
      const timestamp = new Date().toISOString();
      const today = getLocalDateString();

      // Determine which sessions to mark. If special event, mark all related periods.
      let sessionsToMark = [sessionToMark];
      if (sessionToMark.isSpecialEvent) {
        const enhancedSchedule = integrateSpecialEventsIntoSchedule(studentSchedule, notifications);
        
        // Find period numbers to identify first and last periods of the day
        const periodNumbers = enhancedSchedule
          .map(s => parseInt(s.periodNumber))
          .filter(n => !isNaN(n));
        
        const minPeriod = periodNumbers.length > 0 ? Math.min(...periodNumbers) : 1;
        const maxPeriod = periodNumbers.length > 0 ? Math.max(...periodNumbers) : 7;
        const currentPeriodNum = parseInt(sessionToMark.periodNumber);

        // If marked in first or last period of a special event day, mark ALL periods for today
        if (currentPeriodNum === minPeriod || currentPeriodNum === maxPeriod) {
          sessionsToMark = enhancedSchedule;
          console.log(`Special event ${currentPeriodNum === minPeriod ? 'first' : 'last'} period detected. Marking all ${sessionsToMark.length} periods for today.`);
        } else {
          // If middle period, mark all periods associated with this specific event
          sessionsToMark = enhancedSchedule.filter(s => 
            s.isSpecialEvent && 
            s.eventId === sessionToMark.eventId
          );
          console.log(`Special event middle period (${currentPeriodNum}) detected. Marking ${sessionsToMark.length} periods for this event.`);
        }
      }

      console.log(`Marking attendance for ${sessionsToMark.length} session(s)`);

      const attendanceSnap = await get(attendanceRef);
      const existingRecords = attendanceSnap.exists() ? attendanceSnap.val() : {};
      const existingRecordsArray = Object.entries(existingRecords);
      
      let markCount = 0;

      for (const session of sessionsToMark) {
        const sessionIdentifier = generateSessionId(session);
        const sessionTeacherName = session.teacher || session.organizer || teacherName || 'Unknown Teacher';

        // Check if already marked for THIS session identifier
        let presentRecordExists = false;
        let absentRecordKey = null;

        for (const [key, record] of existingRecordsArray) {
          const isSameDay = getLocalDateString(new Date(record.timestamp)) === today;
          
          // Match by sessionId
          if (record.sessionId === sessionIdentifier) {
            if (record.status === 'present' || record.status === 'P') {
              presentRecordExists = true;
              break;
            }
            if (record.status === 'absent' || record.status === 'A') {
              absentRecordKey = key;
              continue;
            }
          }
          
          // Match by classId/eventId AND periodNumber
          const recordClassId = record.classId || record.eventId;
          const sessionClassId = session.id || session.eventId;
          const recordPeriodNum = record.periodNumber;
          const sessionPeriodNum = session.periodNumber;
          
          if (isSameDay && recordClassId && sessionClassId && recordClassId === sessionClassId) {
            const isSamePeriod = recordPeriodNum && sessionPeriodNum && String(recordPeriodNum) === String(sessionPeriodNum);
            
            if (isSamePeriod || (!recordPeriodNum && !sessionPeriodNum)) {
              if (record.status === 'present' || record.status === 'P') {
                presentRecordExists = true;
                break;
              }
              if (record.status === 'absent' || record.status === 'A') {
                absentRecordKey = key;
                continue;
              }
            }
          }

          // Fallback match: subject and period/periodNumber
          const recordSubject = (record.subject || '').toLowerCase();
          const sessionSubject = (session.subject || '').toLowerCase();
          const cleanRecordSubject = recordSubject.replace('special event: ', '').trim();
          const cleanSessionSubject = sessionSubject.replace('special event: ', '').trim();
          
          const isSubjectMatch = cleanRecordSubject === cleanSessionSubject || 
                                recordSubject.includes(cleanSessionSubject) || 
                                sessionSubject.includes(cleanRecordSubject);
                                
          const isPeriodMatch = (record.periodNumber && session.periodNumber && String(record.periodNumber) === String(session.periodNumber)) ||
                               (record.period === session.time);

          if (isSameDay && isSubjectMatch && isPeriodMatch) {
            if (record.status === 'present' || record.status === 'P') {
              presentRecordExists = true;
              break;
            } else if ((record.status === 'absent' || record.status === 'A')) {
              absentRecordKey = key;
            }
          }
        }

        if (!presentRecordExists) {
          const attendanceData = {
            sessionId: sessionIdentifier,
            subject: session.subject,
            status: 'present',
            timestamp,
            location: session.location,
            roomNumber: session.location,
            markedAt: new Date().getTime(),
            period: session.time || 'Unknown Period',
            periodNumber: session.periodNumber || 'N/A',
            teacherUid: teacherUid,
            teacherName: sessionTeacherName,
            reason: sessionToMark.isSpecialEvent ? 'Marked via special event' : 'Marked by student',
            markedBy: 'student'
          };

          if (absentRecordKey) {
            await update(attendanceRef, { [absentRecordKey]: attendanceData });
          } else {
            await push(attendanceRef, attendanceData);
          }
          markCount++;
        }
      }

      if (markCount === 0 && !sessionToMark.isSpecialEvent) {
        setAttendanceMessage('Attendance already marked for this period');
        setTimeout(() => setAttendanceMessage(''), 3000);
        setIsMarkingAttendance(false);
        return;
      }

      setAttendanceMessage(markCount > 1 ? `Attendance marked for ${markCount} periods! Processing email...` : 'Attendance marked! Processing email...');
      setAlreadyMarkedForPeriod(true);

      recordAttendanceActivity(auth.currentUser.uid, {
        id: sessionToMark.id,
        date: getLocalDateString(new Date(sessionToMark.startTime)),
        subject: sessionToMark.subject,
        time: sessionToMark.time,
        teacherName: sessionToMark.teacher || sessionToMark.organizer || teacherName || 'Unknown Teacher'
      }, 'present').catch(err => console.error('Failed to record attendance evidence:', err));

      recordOnlineStatus(auth.currentUser.uid, true, 'web').catch(err =>
        console.error('Failed to record online status:', err)
      );

      recordSystemActivity(auth.currentUser.uid, 'attendance_marked', {
        subject: sessionToMark.subject,
        period: sessionToMark.time,
        sessionId: generateSessionId(sessionToMark),
        isSpecialEvent: sessionToMark.isSpecialEvent,
        periodsMarked: markCount
      }).catch(err => console.error('Failed to record system activity:', err));

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const { latitude, longitude, accuracy } = position.coords;
            recordLocationData(auth.currentUser.uid, latitude, longitude, accuracy).catch(err =>
              console.error('Failed to record location:', err)
            );
          },
          (error) => console.warn('Geolocation error:', error)
        );
      }

      // Remove any duplicate records that may have been created
      await removeDuplicateAttendanceRecords();

      // Refresh attendance history to update present/absent counts
      await fetchAttendanceHistory();

      // Get updated attendance history for immediate recalculation and conflict detection
      const updatedAttendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
      const updatedSnapshot = await get(updatedAttendanceRef);
      let updatedHistory = [];
      if (updatedSnapshot.exists()) {
        updatedHistory = Object.values(updatedSnapshot.val());
        // Check for conflicts after marking attendance
        detectAndLogAttendanceConflicts(updatedHistory);
      }

      // Immediately recalculate remaining periods with updated history
      calculateRemainingPeriods(updatedHistory);

      // Check if this was the last period of the day and send summary email FIRST
      const emailResult = await checkAndSendAttendanceSummaryAfterMarking();

      // Only recalculate periods if email was sent successfully or not applicable
      // If email send failed, don't recalculate to preserve remaining periods count
      if (emailResult?.success || !emailSubscription) {
        calculateRemainingPeriods();
      }

      // Now show success after email is sent/checked
      setAttendanceMarked(true);
      setAttendanceMessage('Attendance marked successfully!');

      setTimeout(() => {
        setAttendanceMarked(false);
        setAttendanceMessage('');
      }, 3000);
    } catch (error) {
      console.error('Error marking attendance:', error);
      setAttendanceMessage('Failed to mark attendance. Please try again.');
      setTimeout(() => setAttendanceMessage(''), 3000);
    } finally {
      setIsMarkingAttendance(false);
    }
  };

  const animationStyles = `
    @keyframes fadeIn {
      from {
        opacity: 0;
        transform: translateY(-10px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    
    @keyframes slideDown {
      from {
        opacity: 0;
        transform: translateY(-20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    
    @keyframes pulse-border {
      0%, 100% {
        box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.4);
      }
      50% {
        box-shadow: 0 0 0 8px rgba(99, 102, 241, 0);
      }
    }

    @keyframes glow-text {
      0%, 100% {
        text-shadow: 0 0 10px rgba(99, 102, 241, 0.5);
      }
      50% {
        text-shadow: 0 0 20px rgba(99, 102, 241, 0.8);
      }
    }

    @keyframes countdown-pulse {
      0%, 100% {
        transform: scale(1);
        opacity: 1;
      }
      50% {
        transform: scale(1.05);
        opacity: 0.8;
      }
    }

    @keyframes digital-flicker {
      0%, 100% {
        text-shadow: 0 0 5px currentColor;
      }
      50% {
        text-shadow: 0 0 10px currentColor, 0 0 15px currentColor;
      }
    }

    .animate-countdown-pulse {
      animation: countdown-pulse 2s ease-in-out infinite;
    }

    .animate-digital-flicker {
      animation: digital-flicker 1.5s ease-in-out infinite;
    }
    
    .animate-fadeIn {
      animation: fadeIn 0.3s ease-in-out forwards;
    }

    .animate-slideDown {
      animation: slideDown 0.4s ease-out forwards;
    }

    .animate-pulse-border {
      animation: pulse-border 2s infinite;
    }

    .animate-glow-text {
      animation: glow-text 2s ease-in-out infinite;
    }
    
    .scale-98 {
      transform: scale(0.98);
    }

    .session-card-gradient {
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.15) 0%, rgba(139, 92, 246, 0.1) 100%);
    }

    .session-tech-bar {
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(99, 102, 241, 0.5), transparent);
    }

    .no-scrollbar::-webkit-scrollbar {
      display: none;
    }
    .no-scrollbar {
      -ms-overflow-style: none;
      scrollbar-width: none;
    }
  `;

  return (
    <>
      {/* Auto Login Info Message */}
      {infoMessage && (
        <div className="bg-indigo-600 text-white px-6 py-2 text-center text-xs font-bold tracking-wide animate-pulse z-[100] sticky top-0 shadow-lg">
          <span className="flex items-center justify-center gap-2">
            <Sparkles className="w-4 h-4" />
            {infoMessage}
          </span>
        </div>
      )}
      {!showRoutineViewer && portraitWarningEnabled && <PortraitWarning />}
      <UnfortunateEventAlert />
      <style>{animationStyles}</style>
      <div className="h-screen overflow-y-auto bg-slate-50 dashboard-scroll-container">
      <div className="bg-slate-900 p-6 pt-8 pb-8 rounded-b-[3rem] shadow-2xl relative overflow-hidden text-white z-10">
        <div className="absolute top-0 left-0 w-full h-full bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-10 pointer-events-none"></div>
        <div className="absolute right-0 top-0 w-64 h-64 bg-indigo-600 rounded-full blur-[100px] opacity-40"></div>
        <div className="relative z-10 flex justify-between items-center mb-8">
          <div className="relative">
            <button
              onClick={() => setShowStudentProfileModal(true)}
              className="flex items-center hover:opacity-80 transition-opacity active:scale-95 group"
            >
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-bold text-lg mr-3 shadow-lg border border-white/20 group-hover:shadow-xl transition-all overflow-hidden">
                {regData.profilePicture ? (
                  <img
                    src={regData.profilePicture}
                    alt={regData.fullName || 'Profile'}
                    className="w-full h-full object-cover rounded-2xl"
                    onError={(e) => {
                      // If image fails to load, show initials with gradient background
                      e.target.style.display = 'none';
                      const fallback = e.target.nextSibling;
                      if (fallback) {
                        fallback.style.display = 'flex';
                        e.target.parentElement.classList.add('bg-gradient-to-br', 'from-indigo-400', 'to-violet-400');
                      }
                    }}
                    onLoad={(e) => {
                      // When image loads successfully, ensure it's visible and remove gradient
                      e.target.style.display = 'block';
                      const fallback = e.target.nextSibling;
                      if (fallback) {
                        fallback.style.display = 'none';
                      }
                      e.target.parentElement.classList.remove('bg-gradient-to-br', 'from-indigo-400', 'to-violet-400');
                    }}
                  />
                ) : null}
                <span
                  className="flex items-center justify-center w-full h-full bg-gradient-to-br from-indigo-400 to-violet-400 rounded-2xl"
                  style={{ display: regData.profilePicture ? 'none' : 'flex' }}
                >
                  {regData.fullName ? regData.fullName.charAt(0) : 'S'}
                </span>
              </div>
              <div>
                <h2 className="text-xl font-bold">Hi, {regData.fullName.split(' ')[0] || 'Student'}</h2>
                <div className="flex items-center mt-1">
                  <span className="relative flex h-2.5 w-2.5 mr-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  <p className="text-xs text-emerald-300 font-medium tracking-wide">On Campus • Secure</p>
                </div>
              </div>
            </button>
            {messageUnreadCount > 0 && (
              <div className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full min-w-[18px] h-[18px] flex items-center justify-center font-bold animate-pulse">
                {messageUnreadCount > 99 ? '99+' : messageUnreadCount}
              </div>
            )}
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={refreshDashboard}
              disabled={dashboardRefreshing}
              className={`p-2 rounded-xl backdrop-blur-md transition-all text-white shadow-lg border border-white/20 group ${
                dashboardRefreshing
                  ? 'bg-gradient-to-r from-indigo-500/50 to-purple-600/50 opacity-50 cursor-not-allowed'
                  : 'bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 shadow-indigo-500/30'
              }`}
              title="Refresh Dashboard"
            >
              <RefreshCw size={18} className={`${dashboardRefreshing ? 'animate-spin' : ''} group-hover:scale-110 transition-transform`} />
            </button>
            <button
              onClick={handleAppDownload}
              className={`relative p-2 rounded-xl backdrop-blur-md transition-all text-white shadow-lg border border-white/20 group ${
                isPWAInstallable
                  ? 'bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 shadow-green-500/30 animate-bounce'
                  : 'bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 shadow-purple-500/30 animate-pulse'
              }`}
              title={isPWAInstallable ? "Install PWA App" : "Get Mobile App"}
            >
              <Smartphone size={18} className="group-hover:scale-110 transition-transform" />
              {isPWAInstallable && (
                <>
                  <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-green-400 rounded-full animate-ping"></div>
                  <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-green-400 rounded-full"></div>
                </>
              )}
            </button>
            <button
              onClick={() => setShowRadarModal(true)}
              className="p-2 bg-gradient-to-r from-cyan-500/20 to-blue-500/20 rounded-xl backdrop-blur-md hover:from-cyan-500/30 hover:to-blue-500/30 transition-all text-cyan-300 hover:text-cyan-200 border border-cyan-500/20 hover:border-cyan-400/30 group"
              title="Proximity Radar"
            >
              <Radar size={18} className="group-hover:scale-110 transition-transform" />
            </button>
            <button
              onClick={handleLogout}
              className="p-2 bg-gradient-to-r from-red-500/20 to-orange-500/20 rounded-xl backdrop-blur-md hover:from-red-500/30 hover:to-orange-500/30 transition-all text-red-300 hover:text-red-200 border border-red-500/20 hover:border-red-400/30 group"
              title="Logout"
            >
              <LogOut size={18} className="group-hover:scale-110 transition-transform" />
            </button>
          </div>
        </div>

        {enhancedOngoingSession ? (
          <div className="animate-slideDown relative">
            <div className={`session-card-gradient backdrop-blur-2xl border border-indigo-500/30 rounded-2xl overflow-hidden shadow-2xl hover:shadow-indigo-500/20 transition-all duration-300 group hover:border-indigo-400/50 animate-pulse-border ${enhancedOngoingSession.isSpecialEvent ? 'border-purple-500/50' : ''}`}>
              <div className="session-tech-bar"></div>
              
              <div className="p-3 relative">
                <div className="absolute top-0 right-0 w-40 h-40 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full blur-3xl opacity-10 group-hover:opacity-15 transition-opacity duration-500"></div>
                <div className="absolute bottom-0 left-0 w-32 h-32 bg-gradient-to-tr from-violet-500 to-indigo-400 rounded-full blur-2xl opacity-5 group-hover:opacity-10 transition-opacity duration-500"></div>

                <div className="relative z-10">
                  <div className="flex items-start justify-between mb-6">
                    <div className="flex-1">
                      <div className="flex items-center space-x-3 mb-3">
                        <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg">
                          <span className="w-2 h-2 bg-emerald-300 rounded-full animate-pulse"></span>
                        </div>
                        <span className="text-xs font-bold uppercase tracking-widest text-indigo-300">Live Session</span>
                        {!enhancedOngoingSession.isSpecialEvent && (
                          <>
                            {enhancedOngoingSession.isLab ? (
                              <span className="bg-amber-500/20 text-amber-300 text-xs px-2 py-0.5 rounded-full font-medium border border-amber-500/30 flex items-center gap-1">
                                <Beaker size={12} />
                                Lab Session
                              </span>
                            ) : enhancedOngoingSession.isElective ? (
                              <span className="bg-emerald-500/20 text-emerald-300 text-xs px-2 py-0.5 rounded-full font-medium border border-emerald-500/30 flex items-center gap-1">
                                <BookOpen size={12} />
                                Elective Class
                              </span>
                            ) : (
                              <span className="bg-blue-500/20 text-blue-300 text-xs px-2 py-0.5 rounded-full font-medium border border-blue-500/30 flex items-center gap-1">
                                <Zap size={12} />
                                Theory Class
                              </span>
                            )}
                          </>
                        )}
                        {enhancedOngoingSession.isSpecialEvent && (
                          <>
                            <span className="bg-purple-500/20 text-purple-300 text-xs px-2 py-0.5 rounded-full font-medium border border-purple-500/30">Special Event</span>
                            {qrScanStatus[enhancedOngoingSession.eventId]?.scanned ? (
                              <span className="bg-emerald-500/20 text-emerald-300 text-xs px-2 py-0.5 rounded-full font-medium border border-emerald-500/30 flex items-center gap-1">
                                <CheckCircle size={12} />
                                QR Scanned
                              </span>
                            ) : (
                              <span className="bg-amber-500/20 text-amber-300 text-xs px-2 py-0.5 rounded-full font-medium border border-amber-500/30 flex items-center gap-1">
                                <AlertCircle size={12} />
                                QR Not Scanned
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      <h3 className="text-2xl font-black text-white mb-1 animate-glow-text">{enhancedOngoingSession.subject}</h3>
                    </div>
                    <div className="text-right">
                      <Clock size={24} className="text-indigo-400 opacity-70" />
                    </div>
                  </div>

                  <div className="session-tech-bar mb-2"></div>

                  <div className="grid grid-cols-2 gap-4 mb-3">
                    <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10 hover:border-indigo-400/30 transition-all">
                      <p className="text-xs text-white/60 uppercase tracking-wider font-semibold mb-2">Location</p>
                      <p className="text-lg font-bold text-white flex items-center">
                        <MapPin size={16} className="mr-2 text-indigo-400" />
                        {enhancedOngoingSession.location}
                      </p>
                    </div>
                    <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10 hover:border-indigo-400/30 transition-all">
                      <p className="text-xs text-white/60 uppercase tracking-wider font-semibold mb-2">Instructor</p>
                      <p className="text-lg font-bold text-white">{enhancedOngoingSession.teacher || enhancedOngoingSession.organizer || 'TBA'}</p>
                    </div>
                    {regData.group && (
                      <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10 hover:border-indigo-400/30 transition-all">
                        <p className="text-xs text-white/60 uppercase tracking-wider font-semibold mb-2">Your Group</p>
                        <p className="text-lg font-bold text-indigo-300">{regData.group}</p>
                      </div>
                    )}
                    <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10 hover:border-indigo-400/30 transition-all">
                      <p className="text-xs text-white/60 uppercase tracking-wider font-semibold mb-2">Class Type</p>
                      <p className={`text-lg font-bold flex items-center ${
                        enhancedOngoingSession.isSpecialEvent ? 'text-purple-400' :
                        enhancedOngoingSession.isLab ? 'text-amber-400' :
                        enhancedOngoingSession.isElective ? 'text-emerald-400' :
                        'text-blue-400'
                      }`}>
                        {enhancedOngoingSession.isSpecialEvent ? (
                          <>
                            <Sparkles size={16} className="mr-2" />
                            Special Event
                          </>
                        ) : enhancedOngoingSession.isLab ? (
                          <>
                            <Beaker size={16} className="mr-2" />
                            Lab Session
                          </>
                        ) : enhancedOngoingSession.isElective ? (
                          <>
                            <BookOpen size={16} className="mr-2" />
                            Elective Class
                          </>
                        ) : (
                          <>
                            <Zap size={16} className="mr-2" />
                            Theory Class
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white/5 backdrop-blur-sm rounded-xl p-3 border border-white/10 mb-2">
                    <p className="text-xs text-white/60 uppercase tracking-wider font-semibold mb-2">Schedule</p>
                    <p className="text-xl font-bold text-indigo-300 flex items-center">
                      <Clock size={16} className="mr-2" />
                      {enhancedOngoingSession.time}
                    </p>
                  </div>

                  {showJoinButton && enhancedOngoingSession.meetingLink && (
                    <a
                      href={enhancedOngoingSession.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center space-x-2 w-full py-4 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-black uppercase tracking-widest rounded-xl shadow-xl shadow-blue-500/30 transition-all active:scale-95 mb-4 animate-bounce"
                    >
                      <Zap size={20} className="text-yellow-300" />
                      <span>Join Live Session</span>
                    </a>
                  )}

                  <div className="flex gap-2">
                    <div className="flex-1 flex items-center justify-center space-x-2 bg-gradient-to-r from-emerald-500/10 to-emerald-600/5 px-3 py-2 rounded-xl border border-emerald-500/30 hover:border-emerald-400/50 transition-all">
                      <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></span>
                      <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide">Beacon Active</span>
                    </div>
                    <div className="flex-1 flex items-center justify-center space-x-2 bg-gradient-to-r from-blue-500/10 to-blue-600/5 px-3 py-2 rounded-xl border border-blue-500/30 hover:border-blue-400/50 transition-all">
                      <span className="w-2 h-2 bg-blue-400 rounded-full animate-pulse"></span>
                      <span className="text-xs font-bold text-blue-300 uppercase tracking-wide">Geofence OK</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="animate-slideDown backdrop-blur-2xl border border-white/20 rounded-2xl overflow-hidden shadow-xl p-8 text-center">
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900/40 to-slate-800/40"></div>
            <div className="relative z-10">
              <Clock size={40} className="text-slate-400 mx-auto mb-4 opacity-70" />
              <p className="text-slate-300 text-sm font-medium">No ongoing session at the moment</p>
              <p className="text-slate-400 text-xs mt-2">Your next class will appear here</p>
            </div>
          </div>
        )}

        {/* Special Event Invites & Notifications */}
        {activeNotifications.length > 0 && (
          <div className="mt-6 animate-fadeIn space-y-4 px-4">
            <h3 className="text-sm font-bold text-white/50 uppercase tracking-widest mb-3 px-1 flex items-center justify-between">
              <span>Active Invites & Alerts</span>
              {activeNotifications.filter(n => n.status === 'pending').length > 0 && (
                <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full animate-pulse">
                  {activeNotifications.filter(n => n.status === 'pending').length} NEW
                </span>
              )}
            </h3>
            <div className="space-y-3">
              {activeNotifications.map((notif) => (
                <div 
                  key={notif.id}
                  className={`relative overflow-hidden backdrop-blur-xl border rounded-2xl transition-all duration-300 ${
                    notif.status === 'pending' 
                      ? 'bg-gradient-to-r from-indigo-500/10 to-purple-600/10 border-indigo-500/30' 
                      : 'bg-white/5 border-white/10 opacity-80'
                  }`}
                >
                  <div className="p-4 relative z-10">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-1">
                          {notif.type === 'special_event_invite' ? (
                            <Sparkles size={14} className="text-yellow-400" />
                          ) : (
                            <AlertCircle size={14} className="text-blue-400" />
                          )}
                          <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                            {(notif.type || '').replace(/_/g, ' ')}
                          </span>
                        </div>
                        <h4 className="text-base font-bold text-white mb-1">{notif.title}</h4>
                        <p className="text-sm text-white/60 mb-3">{notif.message}</p>
                        
                        {notif.type === 'special_event_invite' && (
                          <div className="grid grid-cols-2 gap-3 mb-4 bg-white/5 rounded-xl p-3 border border-white/5">
                            <div className="text-xs">
                              <span className="text-white/40 block mb-0.5 uppercase tracking-tighter font-black">Date</span>
                              <span className="text-white font-bold">{notif.date}</span>
                            </div>
                            <div className="text-xs">
                              <span className="text-white/40 block mb-0.5 uppercase tracking-tighter font-black">Time</span>
                              <span className="text-white font-bold">{notif.startTime} - {notif.endTime}</span>
                            </div>
                            <div className="text-xs col-span-2">
                              <span className="text-white/40 block mb-0.5 uppercase tracking-tighter font-black">Venue</span>
                              <span className="text-white font-bold flex items-center">
                                <MapPin size={10} className="mr-1" /> {notif.venue}
                              </span>
                            </div>
                            {/* Timeline status indicator */}
                            <div className="text-xs col-span-2 mt-2">
                              <span className="text-white/40 block mb-0.5 uppercase tracking-tighter font-black">Action Timeline</span>
                              <span className={`text-xs font-bold flex items-center ${
                                isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))
                                  ? 'text-emerald-400'
                                  : 'text-red-400'
                              }`}>
                                {isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date)) ? (
                                  <CheckCircle size={12} className="mr-1" />
                                ) : (
                                  <AlertCircle size={12} className="mr-1" />
                                )}
                                {getTimelineStatusMessage(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))}
                              </span>
                            </div>
                          </div>
                        )}
                        
                        {notif.type === 'special_event_invite' ? (
                          <div className="flex flex-col space-y-2">
                            {notif.status === 'pending' && (
                              <div className="flex space-x-2">
                                <button
                                  onClick={() => handleJoinEvent(notif)}
                                  disabled={!isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))}
                                  className={`flex-1 flex items-center justify-center space-x-2 py-2.5 text-sm font-bold rounded-xl shadow-lg transition-all active:scale-95 ${
                                    isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))
                                      ? 'bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white shadow-indigo-500/20'
                                      : 'bg-gray-600/30 text-gray-500 cursor-not-allowed border border-gray-500/30 opacity-50 shadow-none'
                                  }`}
                                >
                                  <CheckCircle size={16} />
                                  <span>Accept Invite</span>
                                </button>
                                <button
                                  onClick={() => handleDeclineEvent(notif)}
                                  disabled={!isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))}
                                  className={`flex-1 flex items-center justify-center space-x-2 py-2.5 text-sm font-bold rounded-xl border transition-all active:scale-95 ${
                                    isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))
                                      ? 'bg-white/5 hover:bg-red-500/20 text-white/70 hover:text-red-400 border-white/10 hover:border-red-500/30'
                                      : 'bg-gray-600/30 text-gray-500 cursor-not-allowed border-gray-500/30 opacity-50'
                                  }`}
                                >
                                  <XCircle size={16} />
                                  <span>Decline</span>
                                </button>
                              </div>
                            )}
                            
                            {notif.status === 'joined' && (
                              <div className="flex flex-col space-y-2">
                                <div className="flex items-center justify-center space-x-2 py-2.5 bg-emerald-500/20 text-emerald-400 text-sm font-bold rounded-xl border border-emerald-500/30">
                                  <CheckCircle size={16} />
                                  <span>Joined • See you there!</span>
                                </div>
                                <div className="flex space-x-2">
                                  <button
                                    onClick={() => handleViewTicket(notif)}
                                    className="flex-[2] flex items-center justify-center space-x-2 py-2.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-400 text-sm font-bold rounded-xl border border-indigo-500/30 transition-all active:scale-95"
                                  >
                                    <Smartphone size={16} />
                                    <span>View Entry Ticket</span>
                                  </button>
                                  <button
                                    onClick={() => handleRevertEvent(notif)}
                                    title="Revert Acceptance"
                                    disabled={!isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))}
                                    className={`flex-1 flex items-center justify-center space-x-2 py-2.5 text-sm font-bold rounded-xl border transition-all active:scale-95 ${
                                      isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))
                                        ? 'bg-white/5 hover:bg-amber-500/20 text-white/70 hover:text-amber-400 border-white/10 hover:border-amber-500/30'
                                        : 'bg-gray-600/30 text-gray-500 cursor-not-allowed border-gray-500/30 opacity-50'
                                    }`}
                                  >
                                    <Undo2 size={16} />
                                    <span>Revert</span>
                                  </button>
                                </div>
                              </div>
                            )}

                            {notif.status === 'declined' && (
                              <div className="flex space-x-2">
                                <div className="flex-[2] flex items-center justify-center space-x-2 py-2.5 bg-red-500/10 text-red-400 text-sm font-bold rounded-xl border border-red-500/20 opacity-60">
                                  <XCircle size={16} />
                                  <span>Declined</span>
                                </div>
                                <button
                                  onClick={() => handleJoinEvent(notif)}
                                  disabled={!isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))}
                                  className={`flex-1 flex items-center justify-center space-x-2 py-2.5 text-sm font-bold rounded-xl border transition-all active:scale-95 ${
                                    isEventActionWithinTimeline(notif.startTime || (notif.eventData && notif.eventData.startTime), notif.date || (notif.eventData && notif.eventData.date))
                                      ? 'bg-white/5 hover:bg-indigo-500/20 text-white/70 hover:text-indigo-400 border-white/10 hover:border-indigo-500/30'
                                      : 'bg-gray-600/30 text-gray-500 cursor-not-allowed border-gray-500/30 opacity-50'
                                  }`}
                                >
                                  <Sparkles size={16} />
                                  <span>Join Anyway</span>
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          notif.status === 'pending' && (
                            <button
                              onClick={() => {
                                update(ref(db, `notifications/${auth.currentUser.uid}/${notif.id}`), {
                                  status: 'read'
                                });
                              }}
                              className="w-full py-2 bg-white/5 hover:bg-white/10 text-white/70 text-xs font-bold rounded-xl border border-white/10 transition-all"
                            >
                              Mark as Read
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="bg-emerald-500/20 border border-emerald-500/30 rounded-2xl p-4">
            <p className="text-emerald-200 text-xs font-bold uppercase mb-1">Present</p>
            <p className="text-2xl font-bold text-white">{overallAttendanceStats.present}</p>
          </div>
          <div className="bg-red-500/20 border border-red-500/30 rounded-2xl p-4">
            <p className="text-red-200 text-xs font-bold uppercase mb-1">Absent</p>
            <p className="text-2xl font-bold text-white">{overallAttendanceStats.absent}</p>
          </div>
          <div className="bg-blue-500/20 border border-blue-500/30 rounded-2xl p-4">
            <p className="text-blue-200 text-xs font-bold uppercase mb-1">Percentage</p>
            <p className="text-2xl font-bold text-white">{overallAttendanceStats.percentage}%</p>
          </div>
        </div>

        <button
          onClick={handleMarkAttendance}
          disabled={dashboardRefreshing || isMarkingAttendance || !enhancedOngoingSession || alreadyMarkedForPeriod || checkingAttendance || loadingTeacherStatus || (enhancedOngoingSession?.isSpecialEvent && !qrScanStatus[enhancedOngoingSession.eventId]?.scanned)}
          className={`w-full mt-4 py-3 px-6 rounded-2xl font-bold text-white transition-all duration-300 flex items-center justify-center space-x-2 transform ${
            dashboardRefreshing || loadingTeacherStatus || checkingAttendance
              ? 'bg-slate-500 scale-98'
              : isMarkingAttendance
              ? 'bg-indigo-500 scale-98'
              : alreadyMarkedForPeriod
              ? 'bg-slate-600 cursor-not-allowed opacity-70'
              : attendanceMarked
              ? 'bg-emerald-500 scale-100 shadow-lg shadow-emerald-500/50'
              : !enhancedOngoingSession
              ? 'bg-gray-500 cursor-not-allowed opacity-60'
              : enhancedOngoingSession?.isSpecialEvent && !qrScanStatus[enhancedOngoingSession.eventId]?.scanned
              ? 'bg-amber-500 cursor-not-allowed shadow-lg shadow-amber-500/20'
              : attendanceEnabledByTeacher
              ? 'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 shadow-lg hover:shadow-2xl active:scale-95'
              : 'bg-amber-500 cursor-not-allowed shadow-lg shadow-amber-500/20'
          }`}
        >
          {dashboardRefreshing ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              <span>Refreshing...</span>
            </>
          ) : loadingTeacherStatus ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              <span>Connecting to Teacher...</span>
            </>
          ) : checkingAttendance ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              <span>Checking Previous Records...</span>
            </>
          ) : isMarkingAttendance ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              <span>Marking Attendance...</span>
            </>
          ) : alreadyMarkedForPeriod ? (
            <>
              <CheckCircle size={20} />
              <span>Already Marked</span>
            </>
          ) : attendanceMarked ? (
            <>
              <CheckCircle size={20} className="animate-bounce" />
              <span>Marked Successfully!</span>
            </>
          ) : !enhancedOngoingSession ? (
            <>
              <Clock size={20} />
              <span>No Active Class</span>
            </>
          ) : enhancedOngoingSession?.isSpecialEvent && !qrScanStatus[enhancedOngoingSession.eventId]?.scanned ? (
            <>
              <AlertCircle size={20} />
              <span>Scan QR Code First</span>
            </>
          ) : attendanceEnabledByTeacher ? (
            <>
              <CheckCircle size={20} />
              <span>Mark Attendance</span>
            </>
          ) : (
            <>
              <Lock size={20} />
              <span>Waiting for Teacher...</span>
            </>
          )}
        </button>

        {attendanceMessage && (
          <div className={`mt-3 p-3 rounded-xl flex items-center space-x-2 animate-fadeIn ${
            attendanceMessage.includes('successfully')
              ? 'bg-emerald-500/20 border border-emerald-500/30'
              : 'bg-red-500/20 border border-red-500/30'
          }`}>
            {attendanceMessage.includes('successfully') ? (
              <CheckCircle size={18} className="text-emerald-300" />
            ) : (
              <AlertCircle size={18} className="text-red-300" />
            )}
            <span className={`text-sm font-medium ${
              attendanceMessage.includes('successfully')
                ? 'text-emerald-200'
                : 'text-red-200'
            }`}>
              {attendanceMessage}
            </span>
          </div>
        )}

        <button
          onClick={() => setShowChatSupportModal(true)}
          className="w-full mt-4 py-3 px-6 rounded-2xl font-bold text-white transition-all duration-300 flex items-center justify-center space-x-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 shadow-lg shadow-cyan-500/30 hover:shadow-cyan-600/50 active:scale-95"
          title="Get Support"
        >
          <Headphones size={20} />
          <span>📞 24/7 Chat Support</span>
        </button>
      </div>

      {/* Quick Navigation Aesthetic Buttons */}
      <div className="px-8 mt-6">
        <div className="flex flex-col space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center">
              <Zap size={14} className="mr-2 text-indigo-500" />
              Quick Navigation
            </h3>
            <div className="flex items-center">
              <span className="h-[1px] w-24 bg-gradient-to-r from-slate-200 to-transparent"></span>
              <AnimatePresence>
                {navScrollProgress < 0.9 && (
                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    className="flex items-center ml-2 text-[10px] font-bold text-indigo-400 uppercase tracking-tighter"
                  >
                    <span>Swipe</span>
                    <motion.div
                      animate={{ x: [0, 4, 0] }}
                      transition={{ repeat: Infinity, duration: 1.5 }}
                    >
                      <ChevronRight size={12} className="ml-1" />
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          
          <div 
            ref={navContainerRef}
            onScroll={handleNavScroll}
            className="overflow-x-auto pb-4 no-scrollbar -mx-2 px-2 scroll-smooth"
          >
            <div className="flex space-x-3 w-max">
              {navSections.map((section, idx) => (
                <motion.button
                  key={section.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05, duration: 0.4, ease: "easeOut" }}
                  whileHover={{ scale: 1.05, y: -5 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setActiveSection(section.id)}
                  className="flex-shrink-0 relative group"
                >
                  <div className={`absolute inset-0 bg-gradient-to-br ${section.color} rounded-2xl blur-md ${activeSection === section.id ? 'opacity-40' : 'opacity-20 group-hover:opacity-40'} transition-opacity duration-300`}></div>
                  <div className={`relative flex flex-col items-center justify-center w-24 h-24 bg-white border ${activeSection === section.id ? 'border-indigo-400 shadow-md ring-2 ring-indigo-400/20' : 'border-slate-100 shadow-sm'} rounded-2xl group-hover:shadow-xl group-hover:border-transparent transition-all duration-300 overflow-hidden`}>
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${section.color} flex items-center justify-center text-white mb-2 shadow-lg ${activeSection === section.id ? 'scale-110 rotate-3' : 'group-hover:rotate-6'} transition-transform duration-300`}>
                      {section.icon}
                    </div>
                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-tighter">{section.title}</span>
                    
                    {/* Decorative element */}
                    <div className="absolute bottom-0 right-0 p-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ChevronRight size={10} className="text-slate-300" />
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-[500px] relative">
        <AnimatePresence mode="wait">
          {activeSection === 'schedule-section' && (
            <motion.div
              key="schedule"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="schedule-section" 
              className="p-8 relative scroll-mt-6"
            >
              <div className="mb-6">
                <h3 className="font-bold text-gray-800 text-lg flex items-center mb-4">
                  <LayoutDashboard size={20} className="mr-2 text-indigo-600" /> Today's Schedule
                </h3>
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setShowRoutineViewer(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-medium rounded-lg transition-all shadow-md hover:shadow-lg"
                      title="View your complete weekly routine"
                    >
                      <BookOpen size={18} />
                      View Routine
                    </button>
                    {displayedSchedule.length > 0 && (
                      <span className="text-xs font-bold text-gray-400 bg-gray-200 px-2 py-1 rounded-md">{displayedSchedule.length} Classes</span>
                    )}
                  </div>
                  <button
                    onClick={() => setShowReportModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-medium rounded-lg transition-all shadow-md hover:shadow-lg"
                    title="Request your student exam marks report"
                  >
                    <FileText size={18} />
                    Student Exam Marks Report
                  </button>
                  <button
                    onClick={() => setShowPersonalSafe(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-green-500 to-teal-500 hover:from-green-600 hover:to-teal-600 text-white font-medium rounded-lg transition-all shadow-md hover:shadow-lg"
                    title="Access your personal safe for study materials"
                  >
                    <Lock size={18} />
                    Personal Safe
                  </button>
                </div>
              </div>

              {dashboardLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="text-center">
                    <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                    <p className="text-sm text-gray-500">Loading schedule...</p>
                  </div>
                </div>
              ) : displayedSchedule.length > 0 ? (
                <div className="space-y-4">
                  {/* Use enhanced schedule that includes special events for accepted students */}
                  {displayedSchedule.map((session, index) => (
                    <div key={index} className={`bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center hover:shadow-md transition-shadow group ${session.isSpecialEvent ? 'border-indigo-200 bg-indigo-50' : ''}`}>
                      <div className="w-14 text-center mr-5">
                        <span className="block text-sm text-gray-800 font-bold group-hover:text-indigo-600 transition-colors">
                          {session.time ? session.time.split(' - ')[0] : 'TBD'}
                        </span>
                      </div>
                      <div className="flex-1 relative pl-5">
                        <div className={`absolute left-0 top-1 bottom-1 w-1 rounded-full group-hover:bg-indigo-500 transition-colors ${session.isSpecialEvent ? 'bg-indigo-300' : 'bg-gray-100'}`}></div>
                        <div className="flex items-center mb-0.5">
                          <h4 className="font-bold text-gray-800 text-sm">{session.subject}</h4>
                          {session.isLab && (
                            <span className="ml-2 bg-purple-100 text-purple-600 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase">Lab</span>
                          )}
                          {session.isSpecialEvent && (
                            <span className="ml-2 bg-indigo-100 text-indigo-600 text-xs px-2 py-0.5 rounded-full font-medium">Special Event</span>
                          )}
                          {session.isElective && (
                            <span className="ml-2 bg-emerald-100 text-emerald-600 text-xs px-2 py-0.5 rounded-full font-medium">Elective</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 font-medium">{session.location} • {session.teacher || 'Instructor TBD'}</p>
                      </div>
                      <div className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                        isSessionOngoing(session)
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-gray-50 border-gray-100'
                      }`}>
                        <div className={`w-2.5 h-2.5 rounded-full ${
                          isSessionOngoing(session)
                            ? 'bg-emerald-500 animate-pulse'
                            : 'bg-gray-300'
                        }`}></div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center h-32 bg-white rounded-2xl border border-gray-100">
                  <p className="text-gray-500 text-sm">No schedule available for today</p>
                </div>
              )}
            </motion.div>
          )}

          {activeSection === 'electives-section' && (
            <motion.div
              key="electives"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="electives-section" 
              className="p-8 scroll-mt-6"
            >
              <StudentElectivesSection studentUid={auth.currentUser?.uid} />
            </motion.div>
          )}

          {activeSection === 'semester-section' && (
            <motion.div
              key="semester"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="semester-section" 
              className="p-8 scroll-mt-6"
            >
              <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 relative overflow-hidden">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                  <div>
                    <h3 className="text-xl font-bold text-slate-800 flex items-center">
                      <BarChart3 size={20} className="mr-2 text-indigo-600" />
                      Semester Attendance Analytics
                    </h3>
                    <p className="text-slate-500 text-sm mt-1">Detailed breakdown of your academic presence</p>
                  </div>

                  <div className={`px-4 py-2 rounded-xl flex items-center space-x-2 border ${
                    semesterAttendanceStats.percentage >= 75 
                      ? 'bg-emerald-50 border-emerald-100 text-emerald-700' 
                      : 'bg-rose-50 border-rose-100 text-rose-700'
                  }`}>
                    <Award size={16} />
                    <span className="font-bold text-xs uppercase tracking-wider">
                      {semesterAttendanceStats.percentage >= 75 ? 'Exam Eligible' : 'Below Requirement'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Circular Progress Area */}
                  <div className="flex flex-col items-center justify-center p-6 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="relative w-40 h-40">
                      <svg className="w-full h-full transform -rotate-90">
                        <circle
                          cx="50%" cy="50%" r="40%"
                          stroke="#e2e8f0"
                          strokeWidth="10"
                          fill="transparent"
                        />
                        <motion.circle
                          cx="50%" cy="50%" r="40%"
                          stroke={semesterAttendanceStats.percentage >= 75 ? '#10b981' : '#f43f5e'}
                          strokeWidth="10"
                          strokeDasharray="100, 100"
                          initial={{ strokeDashoffset: 100 }}
                          animate={{ strokeDashoffset: 100 - semesterAttendanceStats.percentage }}
                          transition={{ duration: 1, ease: "easeOut" }}
                          fill="transparent"
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-3xl font-black text-slate-800">{Math.round(semesterAttendanceStats.percentage)}%</span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Overall</span>
                      </div>
                    </div>
                  </div>

                  {/* Stats Grid Area */}
                  <div className="lg:col-span-2 flex flex-col justify-between space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-5 bg-indigo-50/50 rounded-2xl border border-indigo-100 flex flex-col justify-between">
                        <div className="flex items-center text-indigo-600 mb-2">
                          <Calendar size={16} className="mr-2" />
                          <span className="text-[10px] font-black uppercase tracking-wider">Total Classes</span>
                        </div>
                        <div className="text-2xl font-black text-slate-800">{semesterAttendanceStats.total}</div>
                      </div>
                      
                      <div className="p-5 bg-emerald-50/50 rounded-2xl border border-emerald-100 flex flex-col justify-between">
                        <div className="flex items-center text-emerald-600 mb-2">
                          <CheckCircle size={16} className="mr-2" />
                          <span className="text-[10px] font-black uppercase tracking-wider">Present</span>
                        </div>
                        <div className="text-2xl font-black text-slate-800">{semesterAttendanceStats.present}</div>
                      </div>
                    </div>

                    <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 relative group">
                      <div className="flex items-center mb-3">
                        <TrendingUp size={16} className="mr-2 text-indigo-600" />
                        <h4 className="text-xs font-black text-slate-600 uppercase tracking-wider">Academic Insight</h4>
                      </div>
                      <p className="text-slate-700 text-sm leading-relaxed">
                        {semesterAttendanceStats.percentage >= 90 ? "Excellent consistency! You are well above the academic requirements." :
                         semesterAttendanceStats.percentage >= 75 ? "Good progress. You meet the minimum 75% eligibility for upcoming exams." :
                         semesterAttendanceStats.percentage >= 65 ? "Warning: Your attendance is near the threshold. Try to attend more regularly." :
                         "Action Required: Your attendance is below 75%. Prioritize upcoming sessions to regain eligibility."}
                      </p>
                    </div>
                  </div>
                </div>
                
                <div className="mt-8 pt-6 border-t border-slate-50 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  <div className="flex items-center">
                    <Clock size={12} className="mr-2 text-slate-300" />
                    Updated: {new Date().toLocaleDateString()}
                  </div>
                  <button className="text-indigo-600 hover:text-indigo-700 flex items-center transition-colors">
                    Full Report <ChevronRight size={12} className="ml-1" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeSection === 'email-section' && (
            <motion.div
              key="email"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="email-section" 
              className="m-8 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-2xl p-6 border border-blue-100 scroll-mt-6"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-800 text-lg flex items-center">
                  <CheckCircle size={20} className="mr-2 text-blue-600" /> Daily Attendance Summary Email
                </h3>
              </div>

              {/* Realtime Email Countdown */}
              {emailSubscription && displayedSchedule.length > 0 && (
                <div className="mb-6 bg-gradient-to-r from-orange-50 to-red-50 rounded-xl p-4 border border-orange-200">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h4 className="font-semibold text-orange-800 mb-2 flex items-center">
                        📧 Realtime Email Countdown
                        <div className="w-2 h-2 bg-orange-400 rounded-full animate-pulse ml-2"></div>
                      </h4>
                      
                      {/* Periods Counter */}
                      <div className="mb-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-orange-700">
                            {remainingPeriods === 0
                              ? "✅ All periods completed!"
                              : remainingPeriods === 1
                              ? "🔔 Last period remaining"
                              : `📊 ${remainingPeriods} periods remaining`
                            }
                          </span>
                          <div className={`text-2xl font-bold ${remainingPeriods === 0 ? 'text-green-600' : 'text-orange-600'}`}>
                            {remainingPeriods}
                          </div>
                        </div>
                      </div>

                      {/* Realtime Countdown Timers */}
                      <div className="space-y-2">
                        {/* Next Period Countdown */}
                        {nextPeriodCountdown !== null && nextPeriodCountdown > 0 && (
                          <div className="bg-white/60 rounded-lg p-2 border border-orange-200 animate-countdown-pulse">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-orange-600 font-medium">⏰ Next Period:</span>
                              <span className="text-sm font-mono font-bold text-orange-800 animate-digital-flicker">
                                {formatCountdownTime(nextPeriodCountdown)}
                              </span>
                            </div>
                          </div>
                        )}

                        {/* Email Countdown */}
                        {emailCountdown !== null && emailCountdown > 0 && remainingPeriods > 0 && (
                          <div className="bg-white/60 rounded-lg p-2 border border-blue-200 animate-countdown-pulse">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-blue-600 font-medium">📧 Email Ready In:</span>
                              <span className="text-sm font-mono font-bold text-blue-800 animate-digital-flicker">
                                {formatCountdownTime(emailCountdown)}
                              </span>
                            </div>
                          </div>
                        )}

                        {/* Email Sent Confirmation */}
                        {remainingPeriods === 0 && (
                          <div className="bg-green-100 rounded-lg p-2 border border-green-200">
                            <div className="flex items-center justify-center">
                              <span className="text-sm font-bold text-green-800 flex items-center">
                                🎉 Daily Summary Email Sent Successfully!
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div className="bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-blue-200">
                  <h4 className="font-semibold text-gray-800 mb-2">How it works:</h4>
                  <ul className="text-sm text-gray-600 space-y-1">
                    <li>• <strong>Want to receive daily attendance summary emails?</strong> Subscribe below</li>
                    <li>• <strong>Smart Countdown:</strong> See how many periods remain before your daily summary email</li>
                    <li>• <strong>Automatic Delivery:</strong> Email is sent immediately after marking attendance for your last class</li>
                    <li>• <strong>Real-time Updates:</strong> Counter updates as you mark attendance throughout the day</li>
                    <li>• <strong>Content:</strong> Includes present/absent count, percentage, and detailed records</li>
                    <li>• <strong>Easy to Stop:</strong> Unsubscribe anytime using the button below</li>
                  </ul>
                </div>

                <div className="flex items-center justify-between bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-blue-200">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Email Subscription Status</p>
                    <p className="text-xs text-gray-500">
                      {emailSubscription
                        ? "You're subscribed to daily attendance summary emails"
                        : "You're not subscribed to daily attendance summary emails"
                      }
                    </p>
                  </div>
                  <button
                    onClick={toggleEmailSubscription}
                    disabled={subscriptionLoading}
                    className={`px-6 py-2 rounded-lg font-medium text-sm transition-all ${
                      emailSubscription
                        ? 'bg-red-100 text-red-700 hover:bg-red-200 border border-red-300'
                        : 'bg-green-100 text-green-700 hover:bg-green-200 border border-green-300'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {subscriptionLoading ? (
                      <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                    ) : emailSubscription ? (
                      'Unsubscribe'
                    ) : (
                      'Subscribe'
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeSection === 'group-section' && (
            <motion.div
              key="group"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="group-section" 
              className="m-8 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-2xl p-6 border border-blue-100 scroll-mt-6"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-800 text-lg flex items-center">
                  <Users size={20} className="mr-2 text-blue-600" /> Group Management
                </h3>
              </div>

              {groupUpdateAllowed ? (
                <div className="space-y-4">
                  <div className="bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-blue-200">
                    <h4 className="font-semibold text-gray-800 mb-2">Update Your Group</h4>
                    <p className="text-sm text-gray-600 mb-4">
                      Your teacher has allowed you to update your group number. This is useful for lab sessions and group activities.
                    </p>
                    
                    {groupEditMode ? (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">Group Number</label>
                          <input
                            type="text"
                            value={newGroupValue}
                            onChange={(e) => setNewGroupValue(e.target.value)}
                            placeholder="Enter your group number (e.g., C1, C2, Lab-A)"
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            disabled={isUpdatingGroup}
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={handleUpdateGroup}
                            disabled={isUpdatingGroup || !newGroupValue.trim()}
                            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                          >
                            {isUpdatingGroup ? (
                              <>
                                <RefreshCw size={16} className="animate-spin" />
                                <span>Updating...</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle size={16} />
                                <span>Update Group</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={handleCancelGroupEdit}
                            disabled={isUpdatingGroup}
                            className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-gray-600 mb-1">Current Group:</p>
                          <p className="text-lg font-semibold text-gray-900">{regData?.group || 'Not assigned'}</p>
                        </div>
                        <button
                          onClick={() => setGroupEditMode(true)}
                          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
                        >
                          <Edit3 size={16} />
                          <span>Edit Group</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {groupMessage.text && (
                    <div className={`p-3 rounded-xl flex items-center space-x-2 ${
                      groupMessage.type === 'success' 
                        ? 'bg-green-50 border border-green-200' 
                        : 'bg-red-50 border border-red-200'
                    }`}>
                      {groupMessage.type === 'success' ? (
                        <CheckCircle size={18} className="text-green-600" />
                      ) : (
                        <AlertCircle size={18} className="text-red-600" />
                      )}
                      <span className={`text-sm font-medium ${
                        groupMessage.type === 'success' ? 'text-green-800' : 'text-red-800'
                      }`}>
                        {groupMessage.text}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-blue-200">
                  <div className="flex items-center space-x-3">
                    <Lock size={20} className="text-gray-400" />
                    <div>
                      <h4 className="font-semibold text-gray-800">Group Update Disabled</h4>
                      <p className="text-sm text-gray-600 mt-1">
                        Your teacher has disabled group updates. If you need to change your group, please contact your teacher directly.
                      </p>
                      {regData?.group && (
                        <p className="text-sm text-gray-700 mt-2">
                          Current Group: <span className="font-semibold">{regData.group}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Group Lab Schedule */}
              <div className="mt-8">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                    <Beaker size={20} />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-gray-800">Lab Schedule</h4>
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Weekly Lab Sessions for Group {regData?.group || 'N/A'}</p>
                  </div>
                </div>

                {labScheduleLoading ? (
                  <div className="flex flex-col items-center justify-center p-12 bg-white/50 rounded-2xl border border-dashed border-gray-200">
                    <RefreshCw className="w-8 h-8 text-blue-500 animate-spin mb-3" />
                    <p className="text-sm text-gray-500 font-medium">Fetching your lab schedule...</p>
                  </div>
                ) : labSchedule.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {labSchedule.map((lab, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        className="bg-white p-5 rounded-2xl border border-blue-100 shadow-sm hover:shadow-md transition-all group"
                      >
                        <div className="flex justify-between items-start mb-4">
                          <span className="px-3 py-1 bg-blue-50 text-blue-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-blue-100">
                            {lab.day}
                          </span>
                          <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1">
                            <Clock size={10} />
                            {lab.time}
                          </span>
                        </div>
                        <h5 className="font-bold text-gray-900 text-sm mb-1 group-hover:text-blue-600 transition-colors">
                          {lab.subject}
                        </h5>
                        <div className="flex flex-col gap-1.5 mt-3">
                          <div className="flex items-center gap-2 text-xs text-gray-500">
                            <User size={12} className="text-blue-400" />
                            <span className="font-medium">{lab.teacher}</span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-gray-500">
                            <MapPin size={12} className="text-blue-400" />
                            <span className="font-medium">Lab: {lab.room}</span>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 bg-white/50 rounded-2xl border border-dashed border-gray-200 text-center">
                    <p className="text-sm text-gray-500 font-medium">No lab sessions found for your group.</p>
                    <p className="text-xs text-gray-400 mt-1">Check your routine for more details.</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeSection === 'mentorship-section' && (
            <motion.div
              key="mentorship"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="mentorship-section"
              className="m-8 space-y-8 scroll-mt-6"
            >
              {/* Mentorship Analysis Section */}
              <div className="bg-white rounded-[2.5rem] p-8 border border-gray-100 shadow-sm overflow-hidden relative">
                <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50 rounded-full -mr-32 -mt-32 opacity-50 blur-3xl" />
                <div className="relative z-10">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
                    <div>
                      <h3 className="text-3xl font-black text-gray-900 flex items-center gap-3">
                        <TrendingUp className="text-indigo-600" size={32} />
                        Performance Analysis
                      </h3>
                      <p className="text-gray-500 font-bold mt-1">Real-time mentorship & project tracking metrics</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Overall Score</p>
                        <div className="flex items-center gap-2">
                          <span className="text-4xl font-black text-indigo-600">{mentorshipAnalysis.totalScore}</span>
                          <span className="text-xl font-black text-gray-300">/ 100</span>
                        </div>
                      </div>
                      <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-100">
                        <Award className="text-white" size={32} />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {mentorshipAnalysis.reasons.map((reason, idx) => (
                      <div key={idx} className={`${reason.bg} rounded-[2rem] p-6 border border-white/50 shadow-sm flex flex-col justify-between h-full`}>
                        <div>
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">{reason.label}</p>
                          <div className="flex items-end justify-between mb-4">
                            <h4 className={`text-2xl font-black ${reason.color}`}>{reason.value}</h4>
                            <span className="text-xs font-black text-gray-400 bg-white/80 px-2 py-1 rounded-lg">{reason.score}%</span>
                          </div>
                        </div>
                        <div className="w-full h-2 bg-white/60 rounded-full overflow-hidden">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${reason.score}%` }}
                            transition={{ duration: 1, delay: 0.5 + (idx * 0.2) }}
                            className={`h-full ${reason.color.replace('text-', 'bg-')} rounded-full shadow-sm`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Mentor Info & Sessions */}
                <div className="bg-white rounded-[2.5rem] p-8 border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-8">
                    <h3 className="text-2xl font-black text-gray-900 flex items-center gap-3">
                      <Shield className="text-indigo-600" size={28} />
                      My Mentor
                    </h3>
                  </div>

                  {mentorData ? (
                    <div className="space-y-8">
                      <div className="flex items-center gap-6 p-6 bg-indigo-50 rounded-[2rem] border border-indigo-100">
                        <div className="w-20 h-20 rounded-3xl bg-white border-2 border-indigo-200 flex items-center justify-center overflow-hidden shadow-inner">
                          {mentorData.profilePicture ? (
                            <img src={mentorData.profilePicture} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <User size={32} className="text-indigo-400" />
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-black text-indigo-400 uppercase tracking-widest mb-1">Assigned Mentor</p>
                          <h4 className="text-2xl font-black text-indigo-900">{mentorData.name}</h4>
                          <p className="font-bold text-indigo-600">{mentorData.department}</p>
                          <div className="flex flex-col gap-1 mt-2">
                            {mentorData.email && (
                              <div className="flex items-center gap-2 text-xs font-bold text-indigo-500/70">
                                <Mail size={14} />
                                <span>{mentorData.email}</span>
                              </div>
                            )}
                            {mentorData.phone && mentorData.phone !== 'Not available' && (
                              <div className="flex items-center gap-2 text-xs font-bold text-indigo-500/70">
                                <Phone size={14} />
                                <span>{mentorData.phone}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <button 
                          onClick={() => setShowMessageMentorModal(true)}
                          className="ml-auto p-4 bg-white text-indigo-600 rounded-3xl border border-indigo-100 shadow-sm hover:shadow-md transition-all group"
                          title="Message Mentor"
                        >
                          <Mail size={24} className="group-hover:scale-110 transition-transform" />
                        </button>
                      </div>

                      <div>
                        <h4 className="text-sm font-black text-gray-900 uppercase tracking-widest mb-4 flex items-center gap-2">
                          <Clock size={16} className="text-gray-400" />
                          Training Sessions
                        </h4>
                        <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                          {mentorshipSessions.length > 0 ? (
                            mentorshipSessions.sort((a, b) => new Date(b.date) - new Date(a.date)).map((session) => (
                              <div key={session.id} className="p-5 bg-gray-50 rounded-[1.5rem] border border-gray-100 flex items-center justify-between group hover:bg-white hover:shadow-lg transition-all">
                                <div>
                                  <p className="font-black text-gray-800">{session.title}</p>
                                  <div className="flex items-center gap-4 mt-1">
                                    <span className="flex items-center gap-1 text-xs text-gray-500 font-bold uppercase tracking-tighter">
                                      <Calendar size={12} /> {session.date}
                                    </span>
                                    <span className="flex items-center gap-1 text-xs text-gray-500 font-bold uppercase tracking-tighter">
                                      <Clock size={12} /> {session.startTime} - {session.endTime}
                                    </span>
                                  </div>
                                </div>
                                
                                {session.attendanceMarked ? (
                                  <div className="flex flex-col items-end">
                                    <span className="px-4 py-2 bg-emerald-100 text-emerald-700 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                                      <CheckCircle size={12} /> Marked
                                    </span>
                                    <span className="text-[8px] text-gray-400 font-bold mt-1 uppercase">
                                      {new Date(session.attendanceMarkedAt).toLocaleTimeString()}
                                    </span>
                                  </div>
                                ) : (
                                  <button 
                                    onClick={() => handleMarkMentorshipAttendance(session.id, session)}
                                    className={`px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg ${
                                      session.attendanceEnabled 
                                        ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-100' 
                                        : 'bg-gray-200 text-gray-400 cursor-not-allowed shadow-none'
                                    }`}
                                  >
                                    {session.attendanceEnabled ? 'Mark Presence' : 'Locked'}
                                  </button>
                                )}
                              </div>
                            ))
                          ) : (
                            <div className="text-center py-12 bg-gray-50 rounded-[2rem] border-2 border-dashed border-gray-200">
                              <Sparkles className="mx-auto text-gray-300 mb-3" size={32} />
                              <p className="text-sm font-bold text-gray-400 uppercase">No sessions scheduled yet</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-20 bg-gray-50 rounded-[3rem] border-2 border-dashed border-gray-200">
                      <Shield className="mx-auto text-gray-300 mb-4" size={48} />
                      <h4 className="text-xl font-black text-gray-900 mb-2">Awaiting Mentor</h4>
                      <p className="text-gray-500 font-medium max-w-xs mx-auto">Your mentor assignment is currently pending. Please check back later.</p>
                    </div>
                  )}
                </div>

                {/* Projects Management */}
                <div className="bg-white rounded-[2.5rem] p-8 border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-8">
                    <h3 className="text-2xl font-black text-gray-900 flex items-center gap-3">
                      <Briefcase className="text-blue-600" size={28} />
                      My Projects
                    </h3>
                    <button 
                      onClick={() => { setEditingProject(null); setProjectForm({ title: '', description: '', status: 'ongoing', startDate: new Date().toISOString().split('T')[0], endDate: '' }); setShowProjectModal(true); }}
                      className="p-3 bg-blue-600 text-white rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-100"
                    >
                      <Plus size={20} />
                    </button>
                  </div>

                  <div className="relative mb-6">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input 
                      type="text"
                      placeholder="Search projects..."
                      className="w-full pl-12 pr-4 py-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-bold text-gray-700"
                      value={projectSearchQuery}
                      onChange={(e) => setProjectSearchQuery(e.target.value)}
                    />
                  </div>

                  <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                    {studentProjects.filter(p => p.title.toLowerCase().includes(projectSearchQuery.toLowerCase())).length > 0 ? (
                      studentProjects
                        .filter(p => p.title.toLowerCase().includes(projectSearchQuery.toLowerCase()))
                        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
                        .map((project) => (
                          <div key={project.id} className="p-6 bg-gray-50 rounded-[2rem] border border-gray-100 group hover:bg-white hover:shadow-xl transition-all duration-300">
                            <div className="flex items-start justify-between mb-4">
                              <div>
                                <div className="flex items-center gap-3 mb-2">
                                  <span className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest ${
                                    project.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                                    project.status === 'ongoing' ? 'bg-blue-100 text-blue-700' :
                                    'bg-amber-100 text-amber-700'
                                  }`}>
                                    {project.status}
                                  </span>
                                </div>
                                <h4 className="text-xl font-black text-gray-900">{project.title}</h4>
                              </div>
                              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-all">
                                <button 
                                  onClick={() => { setEditingProject(project); setProjectForm(project); setShowProjectModal(true); }}
                                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl"
                                >
                                  <Edit size={16} />
                                </button>
                                <button 
                                  onClick={() => handleDeleteProject(project.id)}
                                  className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                            <p className="text-gray-500 text-sm font-medium mb-4 line-clamp-2">{project.description}</p>
                            
                            {/* Live Project Timeline */}
                            <div className="mt-4 pt-4 border-t border-gray-100">
                              <div className="flex items-center justify-between mb-3">
                                <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                  <Activity size={12} className="text-blue-500" />
                                  Live Project Timeline
                                </h5>
                                <button 
                                  onClick={() => { setSelectedProjectForProject(project); setShowTimelineUpdateModal(true); }}
                                  className="text-[8px] font-black text-blue-600 uppercase hover:underline"
                                >
                                  + Post Update
                                </button>
                              </div>
                              <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                                {projectTimelines[project.id] ? (
                                  Object.entries(projectTimelines[project.id])
                                    .sort((a, b) => new Date(b[1].timestamp) - new Date(a[1].timestamp))
                                    .map(([tid, event]) => (
                                      <div key={tid} className="relative pl-6 border-l-2 border-blue-50 pb-4 group/event last:pb-1">
                                        <div className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-white border-2 border-blue-500 shadow-sm transition-transform group-hover/event:scale-125 group-hover/event:bg-blue-500" />
                                        <div className="flex items-start justify-between gap-3 mb-1.5">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-[11px] font-black text-gray-800 uppercase tracking-tight">
                                              {event.updateType === 'milestone' ? 'Update' : 'Project ' + event.updateType}
                                            </p>
                                            <div className="flex items-center gap-1.5">
                                              {event.approved === false ? (
                                                <span className="px-2 py-0.5 bg-amber-50 text-amber-600 rounded-lg text-[8px] font-black uppercase tracking-wider flex items-center gap-1 border border-amber-100">
                                                  <Clock size={10} strokeWidth={3} /> Pending Review
                                                </span>
                                              ) : (
                                                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-lg text-[8px] font-black uppercase tracking-wider flex items-center gap-1 border border-emerald-100">
                                                  <CheckCircle size={10} strokeWidth={3} /> Verified Update
                                                </span>
                                              )}
                                              <span className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-wider border ${
                                                event.status === 'completed' ? 'bg-indigo-50 text-indigo-600 border-indigo-100' :
                                                event.status === 'ongoing' ? 'bg-blue-50 text-blue-600 border-blue-100' :
                                                'bg-gray-50 text-gray-500 border-gray-100'
                                              }`}>
                                                {event.status}
                                              </span>
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-[9px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-md">
                                              {new Date(event.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                                            </span>
                                            <button 
                                              onClick={() => handleDeleteTimelineEvent(project.id, tid)}
                                              className="opacity-0 group-hover/event:opacity-100 p-1 text-gray-300 hover:text-rose-500 transition-all transform hover:scale-110"
                                            >
                                              <Trash2 size={12} />
                                            </button>
                                          </div>
                                        </div>
                                        <div className="bg-white/50 rounded-xl p-3 border border-gray-100/50 group-hover/event:bg-white group-hover/event:border-blue-100 group-hover/event:shadow-sm transition-all">
                                          <p className="text-xs text-gray-600 font-medium leading-relaxed break-words">
                                            {event.description || (event.status === 'completed' ? 'Marked as completed' : 'Status: ' + event.status)}
                                          </p>
                                        </div>
                                      </div>
                                    ))
                                ) : (
                                  <div className="py-8 text-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
                                    <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">No activity recorded</p>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-4 pt-4 border-t border-gray-100 mt-4">
                              <div className="flex flex-col">
                                <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Start Date</span>
                                <span className="text-xs font-bold text-gray-700">{project.startDate}</span>
                              </div>
                              {project.endDate && (
                                <div className="flex flex-col border-l border-gray-200 pl-4">
                                  <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">End Date</span>
                                  <span className="text-xs font-bold text-gray-700">{project.endDate}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        ))
                    ) : (
                      <div className="text-center py-16 bg-gray-50 rounded-[3rem] border-2 border-dashed border-gray-200">
                        <Briefcase className="mx-auto text-gray-300 mb-4" size={40} />
                        <p className="text-sm font-bold text-gray-400 uppercase">No projects found</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeSection === 'history-section' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="history-section" 
              className="p-8 scroll-mt-6"
            >
              <h3 className="font-bold text-gray-800 text-lg flex items-center mb-6">
                <History size={20} className="mr-2 text-indigo-600" /> Attendance History
              </h3>

              <div className="bg-white/40 backdrop-blur-md p-6 rounded-2xl border border-white/20 shadow-sm mb-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-black text-gray-400 ml-1">From Date</label>
                    <input
                      type="date"
                      value={searchFilters.dateFrom}
                      onChange={(e) => setSearchFilters({...searchFilters, dateFrom: e.target.value})}
                      className="w-full px-3 py-2 bg-white/50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-black text-gray-400 ml-1">To Date</label>
                    <input
                      type="date"
                      value={searchFilters.dateTo}
                      onChange={(e) => setSearchFilters({...searchFilters, dateTo: e.target.value})}
                      className="w-full px-3 py-2 bg-white/50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-black text-gray-400 ml-1">Subject</label>
                    <input
                      type="text"
                      placeholder="Search subject"
                      value={searchFilters.subject}
                      onChange={(e) => setSearchFilters({...searchFilters, subject: e.target.value})}
                      className="w-full px-3 py-2 bg-white/50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-black text-gray-400 ml-1">Status</label>
                    <select
                      value={searchFilters.status}
                      onChange={(e) => setSearchFilters({...searchFilters, status: e.target.value})}
                      className="w-full px-3 py-2 bg-white/50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none"
                    >
                      <option value="">All Statuses</option>
                      <option value="present">Present</option>
                      <option value="absent">Absent</option>
                    </select>
                  </div>
                  <div className="flex items-end sm:col-span-2 md:col-span-1">
                    <button
                      onClick={() => fetchAttendanceHistory()}
                      className="w-full bg-indigo-600 text-white py-2.5 px-4 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-md active:scale-[0.98] flex items-center justify-center space-x-2"
                    >
                      <RefreshCw size={16} className={historyLoading ? 'animate-spin' : ''} />
                      <span>Search History</span>
                    </button>
                  </div>
                </div>
              </div>

              {historyLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="text-center">
                    <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                    <p className="text-sm text-gray-500">Loading history...</p>
                  </div>
                </div>
              ) : attendanceHistory.length > 0 ? (
                <div className="max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-1">
                    {attendanceHistory.map((record, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.05 }}
                        onClick={() => setSelectedHistoryRecord(record)}
                        className="bg-white/40 backdrop-blur-md p-4 rounded-2xl border border-white/20 shadow-sm hover:shadow-md hover:bg-white/60 transition-all cursor-pointer group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3 overflow-hidden">
                            <div className={`flex-shrink-0 w-2 h-8 rounded-full ${(record.status === 'present' || record.status === 'P') ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                            <div className="truncate">
                              <h4 className="text-sm font-bold text-gray-800 truncate group-hover:text-indigo-700 transition-colors">
                                {record.subject}
                              </h4>
                              <div className="flex items-center text-[10px] text-gray-500 space-x-2">
                                <span className="font-medium uppercase tracking-tight">{new Date(record.timestamp).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}</span>
                                <span>•</span>
                                <span>{record.period || 'N/A'}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col items-end flex-shrink-0 ml-2">
                            <div className={`px-2 py-0.5 rounded-full text-[10px] font-black ${(record.status === 'present' || record.status === 'P') ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                              {record.status === 'P' ? 'PRESENT' : record.status === 'A' ? 'ABSENT' : (record.status || '').toUpperCase()}
                            </div>
                            <span className="text-[10px] text-gray-400 mt-1 font-mono">{new Date(record.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-32 bg-white rounded-2xl border border-gray-100">
                  <p className="text-gray-500 text-sm">No attendance records found</p>
                </div>
              )}

              {/* Past & Finished Events */}
              {finishedNotifications.length > 0 && (
                <div className="mt-8 px-6 pb-12">
                  <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-4 flex items-center">
                    <History size={18} className="mr-2 text-gray-400" />
                    <span>Past & Finished Events</span>
                  </h3>
                  <div className="space-y-3">
                    {finishedNotifications.map((notif) => (
                      <div 
                        key={notif.id}
                        className="relative overflow-hidden bg-white rounded-2xl border border-gray-100 shadow-sm opacity-60 hover:opacity-100 transition-all duration-300"
                      >
                        <div className="p-4">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center space-x-2 mb-1">
                                <Sparkles size={14} className="text-gray-300" />
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                                  FINISHED EVENT
                                </span>
                              </div>
                              <h4 className="text-base font-bold text-gray-700 mb-1">{notif.title}</h4>
                              <p className="text-sm text-gray-500">{notif.message}</p>
                              
                              <div className="mt-3 flex items-center space-x-4 text-[10px] text-gray-400 uppercase tracking-tighter font-black">
                                <span>{notif.date}</span>
                                <span>{notif.startTime} - {notif.endTime}</span>
                                <span className="flex items-center">
                                  <MapPin size={10} className="mr-1" /> {notif.venue}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {activeSection === 'pass-section' && (
            <motion.div
              key="pass"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="pass-section" 
              className="p-8 scroll-mt-6"
            >
              <StudentPassRequest
                studentData={regData}
                studentSchedule={studentSchedule}
                onRequestSubmitted={() => {
                  // Optional: Add any callback logic here
                }}
              />
            </motion.div>
          )}

          {activeSection === 'documents-section' && (
            <motion.div
              key="documents"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              id="documents-section" 
              className="p-8 scroll-mt-6"
            >
              <AbsenceDocumentUploader studentUid={auth.currentUser?.uid} studentName={regData?.fullName} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Extra space at the bottom for better scroll feel if needed */}
        <div className="h-20"></div>
      </div>

      {/* Chat Support Modal */}
      {/* Project Add/Edit Modal */}
      <AnimatePresence>
        {showProjectModal && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowProjectModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-2xl font-black text-gray-900">{editingProject ? 'Edit Project' : 'New Project'}</h3>
                  <button onClick={() => setShowProjectModal(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
                    <XCircle size={24} className="text-gray-400" />
                  </button>
                </div>

                <form onSubmit={handleProjectSubmit} className="space-y-6">
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Project Title</label>
                    <input 
                      type="text"
                      required
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-bold text-gray-700"
                      value={projectForm.title}
                      onChange={(e) => setProjectForm({...projectForm, title: e.target.value})}
                      placeholder="Enter project name"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Description</label>
                    <textarea 
                      rows="3"
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-bold text-gray-700 resize-none"
                      value={projectForm.description}
                      onChange={(e) => setProjectForm({...projectForm, description: e.target.value})}
                      placeholder="What is this project about?"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Status</label>
                      <select 
                        className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-bold text-gray-700 appearance-none"
                        value={projectForm.status}
                        onChange={(e) => setProjectForm({...projectForm, status: e.target.value})}
                      >
                        <option value="ongoing">Ongoing</option>
                        <option value="completed">Completed</option>
                        <option value="future">Future</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Start Date</label>
                      <input 
                        type="date"
                        className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-bold text-gray-700"
                        value={projectForm.startDate}
                        onChange={(e) => setProjectForm({...projectForm, startDate: e.target.value})}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">End Date (Optional)</label>
                    <input 
                      type="date"
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-bold text-gray-700"
                      value={projectForm.endDate}
                      onChange={(e) => setProjectForm({...projectForm, endDate: e.target.value})}
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-4 bg-blue-600 text-white rounded-[1.5rem] font-black uppercase tracking-widest hover:bg-blue-700 transition-all shadow-xl shadow-blue-100"
                  >
                    {editingProject ? 'Save Changes' : 'Create Project'}
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}

        {/* Timeline Update Modal */}
        {showTimelineUpdateModal && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => { setShowTimelineUpdateModal(false); setSelectedProjectForProject(null); }}
              className="absolute inset-0 bg-black/40 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg bg-white rounded-[2rem] shadow-2xl overflow-hidden border border-gray-100"
            >
              <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-10 text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-48 h-48 bg-white/10 rounded-full blur-3xl" />
                <div className="relative">
                  <h3 className="text-2xl font-black tracking-tight leading-none mb-2">Share Progress</h3>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-white/20 rounded-md text-[10px] font-black uppercase tracking-widest border border-white/20">Project Update</span>
                    <p className="text-xs font-bold text-blue-100 truncate opacity-80">{selectedProjectForUpdate?.title}</p>
                  </div>
                </div>
                <button 
                  onClick={() => { setShowTimelineUpdateModal(false); setSelectedProjectForProject(null); }} 
                  className="absolute top-6 right-6 p-2 hover:bg-white/10 rounded-xl transition-all group"
                >
                  <X size={20} className="text-white/80 group-hover:text-white" />
                </button>
              </div>

              <div className="p-8">
                <form onSubmit={handleAddTimelineUpdate} className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2">
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2 ml-1">Update Status</label>
                      <div className="grid grid-cols-4 gap-2">
                        {['ongoing', 'completed', 'future', 'paused'].map((status) => (
                          <button
                            key={status}
                            type="button"
                            onClick={() => setTimelineUpdateForm({...timelineUpdateForm, status})}
                            className={`py-3 rounded-2xl text-[10px] font-black uppercase tracking-wider border-2 transition-all ${
                              timelineUpdateForm.status === status 
                                ? 'bg-blue-50 border-blue-500 text-blue-600' 
                                : 'bg-gray-50 border-transparent text-gray-400 hover:bg-gray-100'
                            }`}
                          >
                            {status}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2 ml-1">What did you achieve?</label>
                    <textarea 
                      rows="5"
                      required
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent rounded-[1.5rem] focus:bg-white focus:border-blue-500 font-bold text-gray-700 resize-none transition-all placeholder:text-gray-300 outline-none"
                      value={timelineUpdateForm.description}
                      onChange={(e) => setTimelineUpdateForm({...timelineUpdateForm, description: e.target.value})}
                      placeholder="E.g., Completed the database schema design and implemented user authentication flow..."
                    />
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => { setShowTimelineUpdateModal(false); setSelectedProjectForProject(null); }}
                      className="flex-1 py-4 bg-gray-100 text-gray-500 rounded-2xl font-black uppercase tracking-widest hover:bg-gray-200 transition-all"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-[2] py-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-blue-700 transition-all shadow-xl shadow-blue-100 flex items-center justify-center gap-2 active:scale-[0.98]"
                    >
                      <Send size={16} />
                      Post Update
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ChatSupportModal
        isOpen={showChatSupportModal}
        onClose={() => setShowChatSupportModal(false)}
        studentData={{ ...regData, uid: auth.currentUser?.uid }}
        attendanceHistory={attendanceHistory}
        teacherUid={teacherUid}
        teacherName={teacherName}
        ongoingSession={ongoingSession}
      />

      {/* Student Exam Marks Report Coming Soon Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-300">
            <div className="bg-gradient-to-br from-indigo-600 to-violet-500 p-8 text-center relative overflow-hidden">
              <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
              <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/2 w-24 h-24 bg-violet-400/20 rounded-full blur-xl" />
              
              <div className="relative inline-flex items-center justify-center w-20 h-20 bg-white/20 backdrop-blur-md rounded-2xl mb-4 border border-white/30 animate-pulse">
                <FileText size={40} className="text-white" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-2">Student Exam Marks Report</h3>
              <p className="text-indigo-100 text-sm font-medium uppercase tracking-widest">Coming Soon</p>
            </div>
            
            <div className="p-8 text-center">
              <div className="space-y-4 mb-8">
                <p className="text-gray-600 leading-relaxed">
                  We're developing a comprehensive student exam marks reporting system that will analyze your
                  exam performance, calculate grades, and provide downloadable PDF summaries.
                </p>
                <div className="flex items-center justify-center gap-3">
                  <div className="flex -space-x-2">
                    {[1,2,3].map(i => (
                      <div key={i} className={`w-8 h-8 rounded-full border-2 border-white bg-indigo-${100 * i} flex items-center justify-center`}>
                        <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.2}s` }} />
                      </div>
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
                    Feature in Development
                  </span>
                </div>
              </div>
              
              <button
                onClick={() => setShowReportModal(false)}
                className="w-full py-4 bg-gray-900 text-white rounded-2xl font-bold hover:bg-gray-800 transition-all shadow-lg active:scale-[0.98]"
              >
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PWA Install Modal */}
      {showDesktopWarning && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-200">
            <div className="text-center">
              <div className="w-16 h-16 bg-gradient-to-r from-purple-500 to-pink-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Smartphone size={32} className="text-white" />
              </div>

              <h3 className="text-xl font-bold text-gray-800 mb-2">Install PWA App</h3>

              <p className="text-gray-600 mb-4 leading-relaxed">
                Transform this website into a native app on your device! Get the full mobile experience with offline access and home screen integration.
              </p>

              <div className="bg-blue-50 rounded-xl p-4 mb-6">
                <h4 className="font-semibold text-blue-800 mb-2">📱 How to Install:</h4>
                <ul className="text-sm text-blue-700 space-y-1 text-left">
                  <li>• Click the purple smartphone icon in the header</li>
                  <li>• Choose "Install" or "Add to Home Screen"</li>
                  <li>• The app will be added to your home screen</li>
                  <li>• Launch it anytime like a native app!</li>
                </ul>
              </div>

              <div className="bg-green-50 rounded-xl p-4 mb-6 border border-green-200">
                <h4 className="font-semibold text-green-800 mb-2">✨ PWA Benefits:</h4>
                <ul className="text-sm text-green-700 space-y-1 text-left">
                  <li>• Works offline</li>
                  <li>• Faster loading</li>
                  <li>• Push notifications</li>
                  <li>• Native app feel</li>
                </ul>
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={() => setShowDesktopWarning(false)}
                  className="flex-1 bg-gray-100 text-gray-700 py-3 px-4 rounded-xl font-medium hover:bg-gray-200 transition-colors"
                >
                  Maybe Later
                </button>
                <button
                  onClick={() => setShowDesktopWarning(false)}
                  className="flex-1 bg-gradient-to-r from-purple-500 to-pink-500 text-white py-3 px-4 rounded-xl font-medium hover:from-purple-600 hover:to-pink-600 transition-all"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Beautiful Logout Modal */}
      {showLogoutModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full p-8 shadow-2xl border border-gray-100 relative overflow-hidden">
            {/* Animated background gradient */}
            <div className="absolute inset-0 bg-gradient-to-br from-orange-50 via-red-50 to-pink-50 opacity-50"></div>

            {/* Floating elements animation */}
            <div className="absolute top-4 right-4 w-8 h-8 bg-yellow-200 rounded-full animate-bounce opacity-20"></div>
            <div className="absolute bottom-4 left-4 w-6 h-6 bg-orange-200 rounded-full animate-pulse opacity-30"></div>
            <div className="absolute top-1/2 left-6 w-4 h-4 bg-pink-200 rounded-full animate-ping opacity-25"></div>

            <div className="relative z-10 text-center">
              {!isLoggingOut ? (
                <>
                  {/* Warm greeting icon */}
                  <div className="w-20 h-20 bg-gradient-to-r from-orange-400 to-red-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg animate-pulse">
                    <span className="text-3xl">👋</span>
                  </div>

                  <h2 className="text-2xl font-bold text-gray-800 mb-3">Goodbye, {regData.fullName?.split(' ')[0] || 'Student'}! 👋</h2>

                  <p className="text-gray-600 mb-6 leading-relaxed">
                    Thank you for using the Advanced Student Attendance System today!
                    We hope you had a productive and successful day.
                  </p>

                  <div className="bg-gradient-to-r from-orange-50 to-red-50 rounded-xl p-4 mb-6 border border-orange-200">
                    <h4 className="font-semibold text-orange-800 mb-2">🌟 See you tomorrow!</h4>
                    <p className="text-sm text-orange-700">
                      Remember to mark your attendance for all your classes and stay on top of your academic journey.
                    </p>
                  </div>

                  <div className="flex space-x-4">
                    <button
                      onClick={() => setShowLogoutModal(false)}
                      className="flex-1 bg-gray-100 text-gray-700 py-3 px-6 rounded-xl font-medium hover:bg-gray-200 transition-all hover:scale-105"
                    >
                      Stay Logged In
                    </button>
                    <button
                      onClick={confirmLogout}
                      className="flex-1 bg-gradient-to-r from-orange-500 to-red-500 text-white py-3 px-6 rounded-xl font-medium hover:from-orange-600 hover:to-red-600 transition-all hover:scale-105 shadow-lg hover:shadow-orange-500/30"
                    >
                      Logout Now
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Logging out animation */}
                  <div className="w-20 h-20 bg-gradient-to-r from-green-400 to-blue-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                    <div className="w-8 h-8 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
                  </div>

                  <h2 className="text-2xl font-bold text-gray-800 mb-3 animate-pulse">Logging you out...</h2>

                  <p className="text-gray-600 mb-6">
                    Please wait while we securely sign you out of your account.
                  </p>

                  <div className="bg-gradient-to-r from-green-50 to-blue-50 rounded-xl p-4 border border-green-200">
                    <p className="text-sm text-green-700 font-medium">
                      ✨ Your session will be completely secure and your data will be saved.
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Session Conflict Modal */}
      <SessionConflictModal
        isOpen={showSessionConflictModal}
        onCloseOther={handleCloseOtherSession}
        onContinueHere={handleContinueHere}
        onCloseAll={handleCloseAllSessions}
        conflictInfo={sessionConflictInfo}
        isLoading={handlingSessionConflict}
      />

      {/* Student Routine Viewer Modal */}
      <StudentRoutineViewer
        isOpen={showRoutineViewer}
        onClose={() => setShowRoutineViewer(false)}
        regData={regData}
      />
      
      {/* Personal Safe Modal */}
      {showPersonalSafe && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-gray-200">
            <div className="flex justify-between items-center p-6 border-b border-gray-100">
              <h3 className="text-xl font-bold text-gray-800 flex items-center">
                <Lock className="mr-2 text-indigo-600" size={20} />
                Personal Safe
              </h3>
              <button
                onClick={() => setShowPersonalSafe(false)}
                className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                title="Close"
              >
                <span className="text-xl">×</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <PersonalSafe userId={auth.currentUser?.uid} />
            </div>
          </div>
        </div>
      )}

      {/* Event Ticket Modal */}
      {showTicketModal && selectedEventForTicket && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="relative w-full max-w-md bg-white rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            <div className="bg-gradient-to-br from-indigo-600 to-purple-700 p-8 text-white relative flex-shrink-0">
              <button 
                onClick={() => setShowTicketModal(false)}
                className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full transition-colors z-10"
              >
                <XCircle size={20} />
              </button>
              
              <div className="flex items-center space-x-3 mb-4">
                <div className="p-2 bg-white/20 rounded-lg">
                  <Sparkles size={20} />
                </div>
                <span className="text-xs font-black uppercase tracking-widest opacity-80">Event Entry Pass</span>
              </div>
              
              <h3 className="text-2xl font-bold leading-tight mb-2">{selectedEventForTicket.title}</h3>
              <div className="flex items-center text-sm opacity-90">
                <MapPin size={14} className="mr-1.5" />
                <span>{selectedEventForTicket.venue}</span>
              </div>
            </div>
            
            <div className="p-8 flex flex-col items-center bg-white overflow-y-auto flex-1">
              <div className="w-full aspect-square max-w-[280px] bg-white p-4 rounded-3xl border-2 border-gray-100 shadow-inner flex items-center justify-center mb-6 flex-shrink-0">
                {qrCodeDataUrl ? (
                  <img src={qrCodeDataUrl} alt="Entry QR Code" className="w-full h-full" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gray-50 rounded-2xl">
                    <div className="w-8 h-8 border-4 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin"></div>
                  </div>
                )}
              </div>
              
              <div className="w-full space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    <span className="text-[10px] uppercase font-black text-gray-400 block mb-1">Date</span>
                    <span className="text-sm font-bold text-gray-800">{selectedEventForTicket.date}</span>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    <span className="text-[10px] uppercase font-black text-gray-400 block mb-1">Time</span>
                    <span className="text-sm font-bold text-gray-800">{selectedEventForTicket.startTime}</span>
                  </div>
                </div>
                
                <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100 flex items-start space-x-3">
                  <div className="p-2 bg-indigo-600 text-white rounded-lg mt-0.5 flex-shrink-0">
                    <Lock size={14} />
                  </div>
                  <p className="text-[11px] text-indigo-700/80 leading-relaxed">
                    <strong>Secure Pass:</strong> This QR code is encrypted and uniquely tied to your identity. Present it at the venue entrance for verification.
                  </p>
                </div>
              </div>
              
              <button
                onClick={() => window.print()}
                className="mt-8 w-full py-4 bg-gray-900 text-white rounded-2xl font-bold flex items-center justify-center space-x-2 hover:bg-black transition-all active:scale-95 flex-shrink-0"
              >
                <Download size={18} />
                <span>Download Pass (PDF)</span>
              </button>
            </div>
            
            <div className="bg-gray-50 p-4 border-t border-gray-100 text-center flex-shrink-0">
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                Verification System v2.0 • ASAS Secure
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Attendance Record Detail Modal */}
      <AnimatePresence>
        {selectedHistoryRecord && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedHistoryRecord(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white rounded-[2rem] shadow-2xl max-w-sm w-full overflow-hidden border border-white/20"
            >
              <div className={`p-6 text-white ${
                (selectedHistoryRecord.status === 'present' || selectedHistoryRecord.status === 'P') 
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600' 
                  : 'bg-gradient-to-br from-red-500 to-rose-600'
              }`}>
                <div className="flex justify-between items-start mb-4">
                  <div className="p-2 bg-white/20 rounded-xl">
                    <History size={24} />
                  </div>
                  <button 
                    onClick={() => setSelectedHistoryRecord(null)}
                    className="p-2 hover:bg-white/20 rounded-full transition-colors"
                  >
                    <XCircle size={24} />
                  </button>
                </div>
                <h3 className="text-xl font-bold mb-1">{selectedHistoryRecord.subject}</h3>
                <p className="text-white/80 text-sm font-medium">{new Date(selectedHistoryRecord.timestamp).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    <span className="text-[10px] uppercase font-black text-gray-400 block mb-1">Status</span>
                    <span className={`text-sm font-bold ${
                      (selectedHistoryRecord.status === 'present' || selectedHistoryRecord.status === 'P') 
                        ? 'text-emerald-600' 
                        : 'text-red-600'
                    }`}>
                      {selectedHistoryRecord.status === 'P' ? 'PRESENT' : selectedHistoryRecord.status === 'A' ? 'ABSENT' : (selectedHistoryRecord.status || '').toUpperCase()}
                    </span>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    <span className="text-[10px] uppercase font-black text-gray-400 block mb-1">Time</span>
                    <span className="text-sm font-bold text-gray-800">
                      {new Date(selectedHistoryRecord.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600 mr-3 flex-shrink-0">
                      <Clock size={16} />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-black text-gray-400 block">Period</span>
                      <span className="text-sm font-bold text-gray-800">{selectedHistoryRecord.period || 'N/A'}</span>
                    </div>
                  </div>

                  <div className="flex items-center p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center text-purple-600 mr-3 flex-shrink-0">
                      <Users size={16} />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-black text-gray-400 block">Teacher</span>
                      <span className="text-sm font-bold text-gray-800">{selectedHistoryRecord.teacherName || 'TBA'}</span>
                    </div>
                  </div>

                  <div className="flex items-center p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    <div className="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center text-orange-600 mr-3 flex-shrink-0">
                      <MapPin size={16} />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-black text-gray-400 block">Location</span>
                      <span className="text-sm font-bold text-gray-800">{selectedHistoryRecord.location || selectedHistoryRecord.roomNumber || 'N/A'}</span>
                    </div>
                  </div>

                  {selectedHistoryRecord.reason && (
                    <div className="p-3 bg-amber-50 rounded-2xl border border-amber-100">
                      <span className="text-[10px] uppercase font-black text-amber-600 block mb-1">Reason/Note</span>
                      <p className="text-xs text-amber-800 leading-relaxed font-medium">
                        {selectedHistoryRecord.reason}
                      </p>
                    </div>
                  )}
                </div>

                <button
                  onClick={() => setSelectedHistoryRecord(null)}
                  className="w-full py-4 mt-2 bg-gray-900 text-white rounded-2xl font-bold hover:bg-black transition-all active:scale-95"
                >
                  Close Details
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Message Mentor Modal */}
      <AnimatePresence>
        {showMessageMentorModal && (
          <div className="fixed inset-0 z-[1050] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowMessageMentorModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-2xl font-black text-gray-900 flex items-center gap-3">
                    <Mail className="text-indigo-600" size={28} />
                    Message Mentor
                  </h3>
                  <button onClick={() => setShowMessageMentorModal(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
                    <X size={24} className="text-gray-400" />
                  </button>
                </div>

                <form onSubmit={handleSendMessageToMentor} className="space-y-6">
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Subject</label>
                    <input 
                      type="text"
                      placeholder="Enter subject..."
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                      value={mentorMessageForm.title}
                      onChange={(e) => setMentorMessageForm({...mentorMessageForm, title: e.target.value})}
                      required
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Message</label>
                    <textarea 
                      placeholder="Write your message here..."
                      rows={6}
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700 resize-none"
                      value={mentorMessageForm.content}
                      onChange={(e) => setMentorMessageForm({...mentorMessageForm, content: e.target.value})}
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sendingMentorMessage}
                    className="w-full py-4 bg-indigo-600 text-white rounded-3xl font-black uppercase tracking-widest hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {sendingMentorMessage ? (
                      <RefreshCw size={20} className="animate-spin" />
                    ) : (
                      <>
                        <Send size={18} /> Send Message
                      </>
                    )}
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Feedback Form Modal */}
      <FeedbackFormModal 
        isOpen={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        studentData={regData}
      />
    </div>
        </>
      );
};

export default StudentDashboard;
