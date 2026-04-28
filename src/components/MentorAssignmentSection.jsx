import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as XLSX from 'xlsx';
import { 
  Users, UserPlus, Search, Trash2, Edit3, CheckCircle, 
  AlertCircle, FileSpreadsheet, Download, Filter, 
  ChevronRight, X, User, Shield, Info, MoreVertical,
  ArrowUpDown, RefreshCw, BarChart3, Star, Target,
  Calendar, Clock, Briefcase, MessageCircle, Send, Reply, Power, Activity, TrendingUp, Award
} from 'lucide-react';
import { ref, onValue, update, set, remove, push } from 'firebase/database';
import { db, auth } from '../firebaseConfig';
import MessageCreator from './MessageCreator';
import { sendMentorAllocationEmail, sendMentorshipSessionEmail, sendMentorshipAttendanceActivationEmail } from '../emailService';

const MentorAssignmentSection = ({ students = [] }) => {
  const [mentors, setMentors] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('my-mentees'); // my-mentees, unassigned, inbox
  const [searchQuery, setSearchQuery] = useState('');
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [viewDetailsStudent, setViewDetailsStudent] = useState(null);
  const [importLogs, setImportLogs] = useState([]);
  const [showImportLogs, setShowImportLogs] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    title: 'Mentorship Training Session',
    date: new Date().toISOString().split('T')[0],
    startTime: '10:00',
    endTime: '11:00'
  });
  const [sessions, setSessions] = useState({});
  const [projects, setProjects] = useState({});
  const [projectTimelines, setProjectTimelines] = useState({});
  const [mentorMessages, setMentorMessages] = useState([]);
  const [teacherData, setTeacherData] = useState(null);

  // Fetch teacher data
  useEffect(() => {
    if (!auth.currentUser?.uid) return;
    const teacherRef = ref(db, `teachers/${auth.currentUser.uid}`);
    const unsub = onValue(teacherRef, (snapshot) => {
      if (snapshot.exists()) {
        setTeacherData(snapshot.val());
      }
    });

    // Fetch mentor messages
    const messagesRef = ref(db, `mentorMessages/${auth.currentUser.uid}`);
    const unsubMessages = onValue(messagesRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        setMentorMessages(Object.entries(data).map(([id, val]) => ({
          id,
          ...val
        })).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)));
      } else {
        setMentorMessages([]);
      }
    });

    return () => {
      unsub();
      unsubMessages();
    };
  }, []);

  // Scroll lock when modal is open
  useEffect(() => {
    const isModalOpen = showAssignModal || showScheduleModal || viewDetailsStudent || showImportLogs || showMessageModal;
    if (isModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [showAssignModal, showScheduleModal, viewDetailsStudent, showImportLogs, showMessageModal]);

  // Fetch mentors (all teachers), current assignments, sessions and projects
  useEffect(() => {
    const mentorsRef = ref(db, 'teachers');
    const assignmentsRef = ref(db, 'mentorAssignments');
    const sessionsRef = ref(db, 'mentorshipSessions');
    const projectsRef = ref(db, 'studentProjects');
    const timelinesRef = ref(db, 'projectTimelines');

    const unsubMentors = onValue(mentorsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const mentorsList = Object.entries(data).map(([uid, val]) => ({
          uid,
          name: val.profile?.name || val.email || 'Unknown Teacher',
          email: val.email,
          department: val.profile?.department || 'General',
          profilePicture: val.profile?.profilePicture
        }));
        setMentors(mentorsList);
      }
    });

    const unsubAssignments = onValue(assignmentsRef, (snapshot) => {
      if (snapshot.exists()) {
        setAssignments(snapshot.val());
      } else {
        setAssignments({});
      }
    });

    const unsubSessions = onValue(sessionsRef, (snapshot) => {
      if (snapshot.exists()) {
        setSessions(snapshot.val());
      } else {
        setSessions({});
      }
      setLoading(false);
    });

    const unsubProjects = onValue(projectsRef, (snapshot) => {
      if (snapshot.exists()) {
        setProjects(snapshot.val());
      } else {
        setProjects({});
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
      unsubMentors();
      unsubAssignments();
      unsubSessions();
      unsubProjects();
      unsubTimelines();
    };
  }, []);

  // Statistics
  const stats = useMemo(() => {
    const total = students.length;
    const assigned = Object.keys(assignments).length;
    const unassigned = total - assigned;
    const mentorCount = mentors.length;
    
    return {
      total,
      assigned,
      unassigned,
      mentorCount,
      percentage: total > 0 ? Math.round((assigned / total) * 100) : 0
    };
  }, [students, assignments, mentors]);

  // Filtered students
  const filteredStudents = useMemo(() => {
    const currentTeacherUid = auth.currentUser?.uid;
    
    return students.filter(student => {
      const matchesSearch = 
        student.fullName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        student.enrollmentNo?.toLowerCase().includes(searchQuery.toLowerCase());
      
      if (!matchesSearch) return false;

      const assignment = assignments[student.uid];
      const isAssignedToMe = assignment?.teacherUid === currentTeacherUid;
      const isUnassigned = !assignment;

      if (activeTab === 'my-mentees') return isAssignedToMe;
      if (activeTab === 'unassigned') return isUnassigned;
      
      return true; // fallback for other tabs
    });
  }, [students, searchQuery, activeTab, assignments]);

  // Performance Analysis for Detailed View
  const studentAnalysis = useMemo(() => {
    if (!viewDetailsStudent) return null;
    const uid = viewDetailsStudent.uid;
    
    const studentSessions = sessions[uid] ? Object.values(sessions[uid]) : [];
    const totalSessions = studentSessions.length;
    const attendedSessions = studentSessions.filter(s => s.attendanceMarked).length;
    const sessionScore = totalSessions > 0 ? (attendedSessions / totalSessions) * 100 : 0;

    const studentProjects = projects[uid] ? Object.values(projects[uid]) : [];
    const totalProjects = studentProjects.length;
    const completedProjects = studentProjects.filter(p => p.status === 'completed').length;
    const ongoingProjects = studentProjects.filter(p => p.status === 'ongoing').length;
    const projectScore = totalProjects > 0 ? ((completedProjects * 1 + ongoingProjects * 0.5) / totalProjects) * 100 : 0;

    const timelines = projectTimelines[uid] || {};
    const totalUpdates = Object.values(timelines).reduce((acc, curr) => {
      const approvedCount = Object.values(curr).filter(event => event.approved !== false).length;
      return acc + approvedCount;
    }, 0);
    const activityScore = Math.min(100, (totalUpdates / (totalProjects || 1)) * 20);

    const totalScore = Math.round((sessionScore * 0.4) + (projectScore * 0.4) + (activityScore * 0.2));

    return {
      totalScore,
      sessionScore: Math.round(sessionScore),
      projectScore: Math.round(projectScore),
      activityScore: Math.round(activityScore),
      reasons: [
        { label: 'Sessions', value: `${attendedSessions}/${totalSessions}`, score: Math.round(sessionScore), color: 'text-indigo-600', bg: 'bg-indigo-50' },
        { label: 'Projects', value: `${completedProjects}/${totalProjects}`, score: Math.round(projectScore), color: 'text-blue-600', bg: 'bg-blue-50' },
        { label: 'Updates', value: totalUpdates, score: Math.round(activityScore), color: 'text-emerald-600', bg: 'bg-emerald-50' }
      ]
    };
  }, [viewDetailsStudent, sessions, projects, projectTimelines]);

  const handleManualAssign = async (studentUid, teacherUid) => {
    setIsProcessing(true);
    try {
      const student = students.find(s => s.uid === studentUid);
      const mentor = mentors.find(m => m.uid === teacherUid);

      const assignmentRef = ref(db, `mentorAssignments/${studentUid}`);
      await set(assignmentRef, {
        teacherUid,
        assignedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      // Send email notification
      if (student?.email && mentor?.email) {
        sendMentorAllocationEmail({
          studentEmail: student.email,
          studentName: student.fullName,
          mentorName: mentor.name,
          mentorEmail: mentor.email,
          mentorPhone: mentor.phone || '',
          mentorDepartment: mentor.department || ''
        });
      }

      setShowAssignModal(false);
      setSelectedStudent(null);
    } catch (error) {
      console.error('Error assigning mentor:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteAssignment = async (studentUid) => {
    if (!window.confirm('Are you sure you want to remove this mentor assignment?')) return;
    
    setIsProcessing(true);
    try {
      const assignmentRef = ref(db, `mentorAssignments/${studentUid}`);
      await remove(assignmentRef);
    } catch (error) {
      console.error('Error deleting assignment:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleScheduleSession = async () => {
    if (!selectedStudent || !sessionForm.title) return;
    setIsProcessing(true);
    try {
      const sessionId = Date.now();
      const sessionRef = ref(db, `mentorshipSessions/${selectedStudent.uid}/${sessionId}`);
      await set(sessionRef, {
        ...sessionForm,
        attendanceEnabled: false,
        createdAt: new Date().toISOString()
      });

      // Send session scheduled email
      if (selectedStudent.email) {
        sendMentorshipSessionEmail({
          studentEmail: selectedStudent.email,
          studentName: selectedStudent.fullName,
          sessionTitle: sessionForm.title,
          date: sessionForm.date,
          startTime: sessionForm.startTime,
          endTime: sessionForm.endTime,
          mentorName: teacherData?.profile?.name || auth.currentUser?.email || 'Mentor'
        });
      }

      setShowScheduleModal(false);
      setSessionForm({
        title: 'Mentorship Training Session',
        date: new Date().toISOString().split('T')[0],
        startTime: '10:00',
        endTime: '11:00'
      });
    } catch (error) {
      console.error('Error scheduling session:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleAttendanceActivation = async (studentUid, sessionId, currentStatus) => {
    try {
      const sessionRef = ref(db, `mentorshipSessions/${studentUid}/${sessionId}`);
      const newStatus = !currentStatus;
      await update(sessionRef, {
        attendanceEnabled: newStatus
      });

      // If activated, send email to student
      if (newStatus) {
        const student = students.find(s => s.uid === studentUid);
        const session = sessions[studentUid][sessionId];
        if (student?.email) {
          sendMentorshipAttendanceActivationEmail({
            studentEmail: student.email,
            studentName: student.fullName,
            sessionTitle: session.title,
            mentorName: teacherData?.profile?.name || 'Mentor'
          });
        }
      }
    } catch (error) {
      console.error('Error toggling attendance activation:', error);
    }
  };

  const handleDeleteSession = async (studentUid, sessionId) => {
    if (!window.confirm('Are you sure you want to delete this session?')) return;
    try {
      await remove(ref(db, `mentorshipSessions/${studentUid}/${sessionId}`));
    } catch (error) {
      console.error('Error deleting session:', error);
    }
  };

  const handleApproveTimelineEvent = async (studentUid, projectId, eventId, approved = true) => {
    try {
      const eventRef = ref(db, `projectTimelines/${studentUid}/${projectId}/${eventId}`);
      await update(eventRef, {
        approved,
        approvedAt: new Date().toISOString(),
        approvedBy: auth.currentUser.uid
      });
      
      // Optionally notify student
      alert(`Update ${approved ? 'approved' : 'rejected'} successfully!`);
    } catch (error) {
      console.error('Error approving timeline event:', error);
      alert('Failed to update approval status.');
    }
  };

  const handleExcelImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        
        // Get headers to validate structure
        const headers = XLSX.utils.sheet_to_json(ws, { header: 1 })[0];
        const expectedHeaders = ['Sl', 'SubjectName', 'Sec', 'CollegeNo.', 'Lab Group', 'CurEmail', 'Mentor Name'];
        
        const isValidStructure = expectedHeaders.every((header, index) => headers[index] === header) && headers.length === expectedHeaders.length;

        if (!isValidStructure) {
          setImportLogs([{ 
            status: 'error', 
            message: `Invalid Excel structure. Expected exactly: ${expectedHeaders.join(', ')} in that specific order.` 
          }]);
          setShowImportLogs(true);
          return;
        }

        const data = XLSX.utils.sheet_to_json(ws);
        processImport(data);
      } catch (error) {
        console.error('Import error:', error);
        setImportLogs([{ status: 'error', message: 'Failed to read Excel file' }]);
        setShowImportLogs(true);
      }
    };
    reader.readAsBinaryString(file);
    // Reset file input
    e.target.value = '';
  };

  const processImport = async (data) => {
    setIsProcessing(true);
    const logs = [];
    const updates = {};
    let successCount = 0;

    for (const row of data) {
      const enrollment = row['CollegeNo.'];
      const mentorName = row['Mentor Name'];

      if (!enrollment || !mentorName) {
        logs.push({ status: 'error', message: `Missing CollegeNo. or Mentor Name in row: ${JSON.stringify(row)}` });
        continue;
      }

      const student = students.find(s => s.enrollmentNo === enrollment.toString());
      // Finding mentor by name (case-insensitive)
      const mentor = mentors.find(m => m.name?.toLowerCase() === mentorName.toString().toLowerCase());

      if (student && mentor) {
        updates[`mentorAssignments/${student.uid}`] = {
          teacherUid: mentor.uid,
          assignedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        successCount++;
        logs.push({ status: 'success', message: `Assigned ${mentor.name} to ${student.fullName}` });

        // Trigger individual emails for import as well
        if (student.email && mentor.email) {
          sendMentorAllocationEmail({
            studentEmail: student.email,
            studentName: student.fullName,
            mentorName: mentor.name,
            mentorEmail: mentor.email,
            mentorPhone: mentor.phone || '',
            mentorDepartment: mentor.department || ''
          });
        }
      } else {
        if (!student) logs.push({ status: 'error', message: `Student not found with CollegeNo.: ${enrollment}` });
        if (!mentor) logs.push({ status: 'error', message: `Mentor not found with Name: ${mentorName}` });
      }
    }

    if (Object.keys(updates).length > 0) {
      try {
        await update(ref(db), updates);
        logs.push({ status: 'info', message: `Successfully processed ${successCount} assignments.` });
      } catch (error) {
        logs.push({ status: 'error', message: `Database update failed: ${error.message}` });
      }
    }

    setImportLogs(logs);
    setShowImportLogs(true);
    setIsProcessing(false);
  };

  const downloadSampleExcel = () => {
    const sampleData = [
      { 
        'Sl': 1, 
        'SubjectName': 'Computer Science', 
        'Sec': 'A', 
        'CollegeNo.': '2021CSE001', 
        'Lab Group': 'G1', 
        'CurEmail': 'B.Tech - student1@example.com', 
        'Mentor Name': 'Dr. John Smith' 
      },
      { 
        'Sl': 2, 
        'SubjectName': 'Information Technology', 
        'Sec': 'B', 
        'CollegeNo.': '2021IT045', 
        'Lab Group': 'G2', 
        'CurEmail': 'B.Tech - student2@example.com', 
        'Mentor Name': 'Prof. Jane Doe' 
      }
    ];
    
    // Create worksheet with specific column order
    const worksheet = XLSX.utils.json_to_sheet(sampleData, { 
      header: ['Sl', 'SubjectName', 'Sec', 'CollegeNo.', 'Lab Group', 'CurEmail', 'Mentor Name'] 
    });
    
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "MentorAssignment");
    XLSX.writeFile(workbook, "mentor_assignment_template.xlsx");
  };

  const handleExportMentorshipData = () => {
    if (!auth.currentUser?.uid) return;
    const currentTeacherUid = auth.currentUser.uid;
    
    // Filter mentees assigned to this teacher
    const mentees = students.filter(s => assignments[s.uid]?.teacherUid === currentTeacherUid);
    
    if (mentees.length === 0) {
      alert("No mentees assigned to you for export.");
      return;
    }

    const overviewData = [];
    const sessionsData = [];
    const projectsData = [];
    const timelinesData = [];

    mentees.forEach(student => {
      // 1. Overview & Scores
      const uid = student.uid;
      const studentSessions = sessions[uid] ? Object.values(sessions[uid]) : [];
      const totalSessions = studentSessions.length;
      const attendedSessions = studentSessions.filter(s => s.attendanceMarked).length;
      
      const studentProjects = projects[uid] ? Object.values(projects[uid]) : [];
      const totalProjects = studentProjects.length;
      const completedProjects = studentProjects.filter(p => p.status === 'completed').length;

      const timelines = projectTimelines[uid] || {};
      const totalUpdates = Object.values(timelines).reduce((acc, curr) => acc + Object.keys(curr).length, 0);
      const approvedUpdates = Object.values(timelines).reduce((acc, curr) => {
        return acc + Object.values(curr).filter(event => event.approved !== false).length;
      }, 0);

      // Score calculation
      const sessionScore = totalSessions > 0 ? (attendedSessions / totalSessions) * 100 : 0;
      const projectScore = totalProjects > 0 ? ((completedProjects * 1 + (totalProjects - completedProjects) * 0.5) / totalProjects) * 100 : 0;
      const activityScore = Math.min(100, (approvedUpdates / (totalProjects || 1)) * 20);
      const totalScore = Math.round((sessionScore * 0.4) + (projectScore * 0.4) + (activityScore * 0.2));

      overviewData.push({
        'Student Name': student.fullName || 'N/A',
        'Enrollment No': student.enrollmentNo || 'N/A',
        'Email': student.email || 'N/A',
        'Department': student.department || 'N/A',
        'Year/Semester': `${student.yearOfStudy || 'N/A'} / ${student.yearSemester || 'N/A'}`,
        'Section': student.section || 'N/A',
        'Mentor Score': totalScore,
        'Attendance Score': Math.round(sessionScore),
        'Project Score': Math.round(projectScore),
        'Activity Score': Math.round(activityScore),
        'Total Sessions': totalSessions,
        'Sessions Attended': attendedSessions,
        'Total Projects': totalProjects,
        'Projects Completed': completedProjects,
        'Total Timeline Updates': totalUpdates,
        'Approved Updates': approvedUpdates
      });

      // 2. Mentorship Sessions Detail
      studentSessions.forEach(session => {
        sessionsData.push({
          'Student': student.fullName,
          'Enrollment': student.enrollmentNo,
          'Session Title': session.title,
          'Date': session.date,
          'Time': `${session.startTime} - ${session.endTime}`,
          'Status': session.attendanceMarked ? 'Marked' : 'Absent/Pending',
          'Marked At': session.attendanceMarkedAt ? new Date(session.attendanceMarkedAt).toLocaleString() : 'N/A'
        });
      });

      // 3. Projects Detail
      studentProjects.forEach(project => {
        projectsData.push({
          'Student': student.fullName,
          'Enrollment': student.enrollmentNo,
          'Project Title': project.title,
          'Status': project.status,
          'Description': project.description,
          'Start Date': project.startDate,
          'End Date': project.endDate || 'Ongoing',
          'Last Updated': project.updatedAt ? new Date(project.updatedAt).toLocaleString() : 'N/A'
        });

        // 4. Timelines Detail
        if (timelines[project.id]) {
          Object.values(timelines[project.id]).forEach(event => {
            timelinesData.push({
              'Student': student.fullName,
              'Project': project.title,
              'Update Type': event.updateType,
              'Description': event.description,
              'Status at Update': event.status,
              'Approval Status': event.approved === false ? 'Pending' : 'Approved/Verified',
              'Approved By': event.approvedBy || 'System/Auto',
              'Timestamp': new Date(event.timestamp).toLocaleString()
            });
          });
        }
      });
    });

    const workbook = XLSX.utils.book_new();
    
    // Overview Sheet
    const wsOverview = XLSX.utils.json_to_sheet(overviewData);
    XLSX.utils.book_append_sheet(workbook, wsOverview, "Mentees Overview");

    // Sessions Sheet
    if (sessionsData.length > 0) {
      const wsSessions = XLSX.utils.json_to_sheet(sessionsData);
      XLSX.utils.book_append_sheet(workbook, wsSessions, "Mentorship Sessions");
    }

    // Projects Sheet
    if (projectsData.length > 0) {
      const wsProjects = XLSX.utils.json_to_sheet(projectsData);
      XLSX.utils.book_append_sheet(workbook, wsProjects, "Projects");
    }

    // Timelines Sheet
    if (timelinesData.length > 0) {
      const wsTimelines = XLSX.utils.json_to_sheet(timelinesData);
      XLSX.utils.book_append_sheet(workbook, wsTimelines, "Project Timelines");
    }

    XLSX.writeFile(workbook, `Mentorship_Report_${teacherData?.profile?.name || 'Mentor'}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <RefreshCw className="w-10 h-10 text-indigo-600 animate-spin mb-4" />
        <p className="text-gray-500 font-medium">Loading mentor assignments...</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8">
      {/* Header & Stats */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black text-gray-900 flex items-center">
            <Users className="mr-3 text-indigo-600" size={32} />
            Mentor Assignment
          </h2>
          <p className="text-gray-500 mt-1 font-medium">Manage and track student-mentor relationships</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button 
            onClick={handleExportMentorshipData}
            className="flex items-center gap-2 px-6 py-2 bg-emerald-600 rounded-xl text-sm font-black uppercase tracking-widest text-white hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 mr-2"
          >
            <Download size={16} /> Download Report
          </button>
          <button 
            onClick={downloadSampleExcel}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-700 hover:bg-gray-50 transition-all shadow-sm"
          >
            <Download size={16} /> Sample Excel
          </button>
          <label className="flex items-center gap-2 px-4 py-2 bg-indigo-600 rounded-xl text-sm font-bold text-white hover:bg-indigo-700 transition-all shadow-lg cursor-pointer">
            <FileSpreadsheet size={16} /> Import Excel
            <input type="file" accept=".xlsx, .xls" className="hidden" onChange={handleExcelImport} disabled={isProcessing} />
          </label>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 md:gap-4 bg-gray-100/50 p-2 rounded-2xl w-full md:w-fit">
        <button 
          onClick={() => setActiveTab('my-mentees')}
          className={`flex-1 md:flex-none px-4 md:px-6 py-2.5 rounded-xl text-[10px] md:text-sm font-black uppercase tracking-widest transition-all ${
            activeTab === 'my-mentees' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          My Mentees
        </button>
        <button 
          onClick={() => setActiveTab('unassigned')}
          className={`flex-1 md:flex-none px-4 md:px-6 py-2.5 rounded-xl text-[10px] md:text-sm font-black uppercase tracking-widest transition-all ${
            activeTab === 'unassigned' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          Unassigned Students
        </button>
        <button 
          onClick={() => setActiveTab('inbox')}
          className={`flex-1 md:flex-none px-4 md:px-6 py-2.5 rounded-xl text-[10px] md:text-sm font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${
            activeTab === 'inbox' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          Mentees Inbox
          {mentorMessages.filter(m => !m.read).length > 0 && (
            <span className="w-5 h-5 bg-indigo-600 text-white text-[10px] flex items-center justify-center rounded-full shrink-0">
              {mentorMessages.filter(m => !m.read).length}
            </span>
          )}
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Students', value: stats.total, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Assigned', value: stats.assigned, icon: CheckCircle, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          { label: 'Unassigned', value: stats.unassigned, icon: AlertCircle, color: 'text-amber-600', bg: 'bg-amber-50' },
          { label: 'Available Mentors', value: stats.mentorCount, icon: Shield, color: 'text-purple-600', bg: 'bg-purple-50' },
        ].map((stat, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className={`${stat.bg} p-6 rounded-3xl border border-white shadow-sm`}
          >
            <div className="flex items-center justify-between mb-2">
              <stat.icon className={stat.color} size={24} />
              {i === 1 && (
                <span className="text-xs font-black bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full">
                  {stats.percentage}%
                </span>
              )}
            </div>
            <p className="text-2xl font-black text-gray-900">{stat.value}</p>
            <p className="text-sm font-bold text-gray-500 uppercase tracking-wider">{stat.label}</p>
          </motion.div>
        ))}
      </div>

      {activeTab !== 'inbox' ? (
        <>
          {/* Search & Filter Bar */}
          <div className="bg-white p-4 rounded-3xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-4 items-center">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="text" 
                placeholder={`Search ${activeTab === 'my-mentees' ? 'my mentees' : 'unassigned students'}...`} 
                className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-medium"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex gap-2 w-full md:w-auto">
              <button className="p-3 bg-gray-50 rounded-2xl text-gray-500 hover:text-indigo-600 transition-colors">
                <Filter size={20} />
              </button>
            </div>
          </div>

          {/* Students Grid */}
          <div className="max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <AnimatePresence mode='popLayout'>
                {filteredStudents.map((student) => {
                  const assignment = assignments[student.uid];
                  const mentor = assignment ? mentors.find(m => m.uid === assignment.teacherUid) : null;
                  
                  return (
                    <motion.div
                      key={student.uid}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm hover:shadow-xl transition-all duration-300 group overflow-hidden"
                    >
                      <div className="p-6">
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex items-center gap-4">
                            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center overflow-hidden border-2 border-white shadow-inner">
                              {student.profilePicture ? (
                                <img src={student.profilePicture} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <User className="text-gray-400" size={24} />
                              )}
                            </div>
                            <div>
                              <h4 className="font-black text-gray-900 leading-tight">{student.fullName}</h4>
                              <p className="text-xs font-bold text-gray-400 uppercase tracking-tighter">{student.enrollmentNo}</p>
                            </div>
                          </div>
                          <button 
                            onClick={() => setViewDetailsStudent(student)}
                            className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                          >
                            <MoreVertical size={18} />
                          </button>
                        </div>

                        <div className="bg-gray-50 rounded-3xl p-4 border border-gray-100/50">
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Assigned Mentor</p>
                          {mentor ? (
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center overflow-hidden">
                                  {mentor.profilePicture ? (
                                    <img src={mentor.profilePicture} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <Shield className="text-indigo-600" size={18} />
                                  )}
                                </div>
                                <div>
                                  <p className="text-sm font-bold text-gray-800">{mentor.name}</p>
                                  <p className="text-[10px] font-medium text-gray-500">{mentor.department}</p>
                                </div>
                              </div>
                              <div className="flex gap-1">
                                <button 
                                  onClick={() => { setSelectedStudent(student); setShowScheduleModal(true); }}
                                  className="p-2 text-indigo-600 hover:bg-indigo-100 rounded-lg transition-colors"
                                  title="Schedule Session"
                                >
                                  <Calendar size={14} />
                                </button>
                                <button 
                                  onClick={() => { setSelectedStudent(student); setShowAssignModal(true); }}
                                  className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button 
                                  onClick={() => handleDeleteAssignment(student.uid)}
                                  className="p-2 text-rose-600 hover:bg-rose-100 rounded-lg transition-colors"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button 
                              onClick={() => { setSelectedStudent(student); setShowAssignModal(true); }}
                              className="w-full py-3 bg-white border-2 border-dashed border-gray-200 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold text-gray-400 hover:border-indigo-300 hover:text-indigo-600 transition-all group/btn"
                            >
                              <UserPlus size={16} className="group-hover/btn:scale-110 transition-transform" />
                              Assign Mentor
                            </button>
                          )}
                        </div>
                      </div>
                      
                      <div className="px-6 py-4 bg-gray-50/50 border-t border-gray-50 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full ${mentor ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">
                            {mentor ? 'Protected' : 'Awaiting Mentor'}
                          </span>
                        </div>
                        <button 
                          onClick={() => setViewDetailsStudent(student)}
                          className="text-[10px] font-black text-indigo-600 uppercase tracking-widest flex items-center gap-1 hover:gap-2 transition-all"
                        >
                          Details <ChevronRight size={12} />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>

          {/* Empty State */}
          {filteredStudents.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 bg-white rounded-[3rem] border-2 border-dashed border-gray-100">
              <div className="w-20 h-20 bg-gray-50 rounded-3xl flex items-center justify-center mb-4">
                <Search size={32} className="text-gray-300" />
              </div>
              <h3 className="text-xl font-black text-gray-900">No students found</h3>
              <p className="text-gray-500 font-medium">Try adjusting your search or filter</p>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-black text-gray-900">Mentees Messages</h3>
            <button 
              onClick={() => {
                mentorMessages.forEach(m => {
                  if (!m.read) update(ref(db, `mentorMessages/${auth.currentUser.uid}/${m.id}`), { read: true });
                });
              }}
              className="text-xs font-bold text-indigo-600 hover:underline"
            >
              Mark all as read
            </button>
          </div>

          <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
            {mentorMessages.length > 0 ? (
              mentorMessages.map((msg) => (
                <div key={msg.id} className={`p-4 md:p-6 rounded-[2rem] border transition-all ${msg.read ? 'bg-white border-gray-100' : 'bg-indigo-50/30 border-indigo-100 shadow-sm'}`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-white border border-gray-100 flex items-center justify-center font-black text-indigo-600 shadow-sm shrink-0">
                        {msg.studentName.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-gray-900 leading-tight truncate">
                          {msg.studentName}
                          {!msg.read && <span className="ml-2 w-2 h-2 bg-indigo-600 rounded-full inline-block" />}
                        </h4>
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-tighter truncate">{msg.studentEnrollment}</p>
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{new Date(msg.timestamp).toLocaleDateString()}</p>
                      <p className="text-[10px] font-bold text-gray-500">{new Date(msg.timestamp).toLocaleTimeString()}</p>
                    </div>
                  </div>
                  <div className="bg-white/50 rounded-2xl p-4 border border-gray-100/50 mb-4">
                    <p className="text-sm font-black text-gray-900 mb-2">{msg.title}</p>
                    <p className="text-sm text-gray-600 leading-relaxed">{msg.content}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {!msg.read && (
                      <button 
                        onClick={() => update(ref(db, `mentorMessages/${auth.currentUser.uid}/${msg.id}`), { read: true })}
                        className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-[10px] font-black uppercase tracking-widest text-gray-600 hover:bg-gray-50"
                      >
                        Mark Read
                      </button>
                    )}
                    <button 
                      onClick={() => {
                        const student = students.find(s => s.uid === msg.studentUid);
                        if (student) {
                          setSelectedStudent(student);
                          setShowMessageModal(true);
                        }
                      }}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-700 shadow-lg shadow-indigo-100 flex items-center gap-2"
                    >
                      <Reply size={12} /> Reply
                    </button>
                    <button 
                      onClick={() => remove(ref(db, `mentorMessages/${auth.currentUser.uid}/${msg.id}`))}
                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-20 bg-white rounded-[3rem] border-2 border-dashed border-gray-100">
                <MessageCircle size={48} className="mx-auto text-gray-200 mb-4" />
                <h4 className="text-xl font-black text-gray-900 mb-2">Inbox Empty</h4>
                <p className="text-gray-500 font-medium">No messages from your mentees yet.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Assignment Modal */}
      <AnimatePresence>
        {showAssignModal && (
          <div className="fixed inset-0 z-[1010] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAssignModal(false)}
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
                  <h3 className="text-2xl font-black text-gray-900">Assign Mentor</h3>
                  <button onClick={() => setShowAssignModal(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
                    <X size={24} className="text-gray-400" />
                  </button>
                </div>

                <div className="flex items-center gap-4 p-4 bg-indigo-50 rounded-3xl border border-indigo-100 mb-8">
                  <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center overflow-hidden border border-indigo-200">
                    {selectedStudent?.profilePicture ? <img src={selectedStudent.profilePicture} alt="" /> : <User className="text-indigo-600" />}
                  </div>
                  <div>
                    <p className="text-xs font-black text-indigo-400 uppercase tracking-widest">Assigning for</p>
                    <p className="font-bold text-indigo-900">{selectedStudent?.fullName}</p>
                  </div>
                </div>

                <div className="space-y-4 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar">
                  <p className="text-sm font-black text-gray-400 uppercase tracking-widest">Available Teachers</p>
                  {mentors.map(mentor => (
                    <button
                      key={mentor.uid}
                      onClick={() => handleManualAssign(selectedStudent.uid, mentor.uid)}
                      disabled={isProcessing}
                      className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-white hover:shadow-lg border border-transparent hover:border-indigo-100 rounded-3xl transition-all group"
                    >
                      <div className="flex items-center gap-4 text-left">
                        <div className="w-12 h-12 rounded-2xl bg-white border border-gray-200 flex items-center justify-center overflow-hidden group-hover:border-indigo-300 transition-colors">
                          {mentor.profilePicture ? <img src={mentor.profilePicture} alt="" className="w-full h-full object-cover" /> : <Shield className="text-gray-400" />}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{mentor.name}</p>
                          <p className="text-xs font-medium text-gray-500">{mentor.department}</p>
                        </div>
                      </div>
                      <ChevronRight className="text-gray-300 group-hover:text-indigo-600 transition-colors" size={20} />
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Schedule Session Modal */}
      <AnimatePresence>
        {showScheduleModal && (
          <div className="fixed inset-0 z-[1020] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowScheduleModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-2xl font-black text-gray-900">Schedule Session</h3>
                  <button onClick={() => setShowScheduleModal(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
                    <X size={24} className="text-gray-400" />
                  </button>
                </div>

                <div className="space-y-6">
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Session Title</label>
                    <input 
                      type="text"
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                      value={sessionForm.title}
                      onChange={(e) => setSessionForm({...sessionForm, title: e.target.value})}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Date</label>
                      <input 
                        type="date"
                        className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                        value={sessionForm.date}
                        onChange={(e) => setSessionForm({...sessionForm, date: e.target.value})}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Start Time</label>
                        <input 
                          type="time"
                          className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                          value={sessionForm.startTime}
                          onChange={(e) => setSessionForm({...sessionForm, startTime: e.target.value})}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">End Time</label>
                        <input 
                          type="time"
                          className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                          value={sessionForm.endTime}
                          onChange={(e) => setSessionForm({...sessionForm, endTime: e.target.value})}
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleScheduleSession}
                    disabled={isProcessing}
                    className="w-full py-4 bg-indigo-600 text-white rounded-3xl font-black uppercase tracking-widest hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 disabled:opacity-50"
                  >
                    {isProcessing ? 'Scheduling...' : 'Confirm Schedule'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Details Modal */}
      <AnimatePresence>
        {viewDetailsStudent && (
          <div className="fixed inset-0 z-[1000] bg-white overflow-hidden">
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="absolute inset-0 flex flex-col bg-gray-50/50"
              style={{ willChange: "transform" }}
            >
              {/* Immersive Header */}
              <div className="relative h-40 bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-800 shrink-0">
                
                {/* Header Top Bar */}
                <div className="relative z-10 flex items-center justify-between px-6 pt-6 md:pt-8">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-white/20 backdrop-blur-md rounded-xl flex items-center justify-center border border-white/20">
                      <User className="text-white" size={18} />
                    </div>
                    <div>
                      <p className="text-white/60 text-[9px] font-black uppercase tracking-[0.2em] leading-none mb-1">Mentor Console</p>
                      <p className="text-white text-xs font-bold">Student Profile Details</p>
                    </div>
                  </div>
                  
                  <button 
                    onClick={() => setViewDetailsStudent(null)}
                    className="group p-2.5 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-xl text-white transition-all border border-white/10 flex items-center gap-2"
                  >
                    <span className="text-[9px] font-black uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-all hidden md:block">Close Portal</span>
                    <X size={18} />
                  </button>
                </div>

                {/* Overlapping Content Background Area */}
                <div className="absolute -bottom-1 left-0 right-0 h-10 bg-gray-50/50 rounded-t-[2.5rem]" />
              </div>
              
              <div className="flex-1 overflow-y-auto custom-scrollbar px-5 md:px-10 pb-16 -mt-14 relative z-20">
                <div className="max-w-6xl mx-auto w-full">
                  {/* Student Hero Card */}
                  <div className="bg-white rounded-[2.5rem] p-6 md:p-8 shadow-xl shadow-gray-200/50 border border-gray-100/50 mb-6">
                    <div className="flex flex-col md:flex-row items-center md:items-end gap-6">
                      <div className="relative group">
                        <div className="w-32 h-32 rounded-[2.5rem] bg-white p-2 shadow-2xl relative z-10">
                          <div className="w-full h-full rounded-[2rem] bg-indigo-50 flex items-center justify-center overflow-hidden border border-indigo-50">
                            {viewDetailsStudent.profilePicture ? (
                              <img src={viewDetailsStudent.profilePicture} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <User size={48} className="text-indigo-200" />
                            )}
                          </div>
                        </div>
                        <div className="absolute inset-0 bg-indigo-600/10 blur-3xl rounded-full scale-75 -z-10" />
                      </div>
                      
                      <div className="flex-1 text-center md:text-left pb-2">
                        <h3 className="text-3xl md:text-4xl font-black text-gray-900 leading-tight tracking-tight mb-3">
                          {viewDetailsStudent.fullName}
                        </h3>
                        <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                          <div className="px-5 py-2 bg-indigo-600 text-white font-black uppercase tracking-[0.15em] text-[9px] rounded-xl shadow-lg shadow-indigo-100">
                            {viewDetailsStudent.enrollmentNo}
                          </div>
                          {viewDetailsStudent.email && (
                            <div className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-gray-500 font-bold text-[10px] rounded-xl border border-gray-100">
                              <MessageCircle size={12} className="text-indigo-400" />
                              {viewDetailsStudent.email}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Performance Grid */}
                  {studentAnalysis && (
                    <div className="mb-8 p-6 md:p-10 bg-white rounded-[3rem] border border-gray-100 shadow-xl shadow-gray-100/30 relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-50/50 rounded-full -mr-40 -mt-40 blur-3xl -z-10" />
                      
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-10">
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-100">
                            <TrendingUp className="text-white" size={28} />
                          </div>
                          <div>
                            <h4 className="text-xl font-black text-gray-900 uppercase tracking-tighter">Academic Health</h4>
                            <p className="text-indigo-600 font-bold text-[10px] uppercase tracking-[0.1em]">Verified Assessment Summary</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4 bg-indigo-50/50 p-5 rounded-[1.5rem] border border-indigo-100/50">
                          <span className="text-6xl font-black text-indigo-600 leading-none">{studentAnalysis.totalScore}</span>
                          <div className="flex flex-col">
                            <span className="text-lg font-bold text-indigo-300">/ 100</span>
                            <span className="text-[9px] font-black text-indigo-400 uppercase tracking-widest">Aggregate</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                        {studentAnalysis.reasons.map((r, i) => (
                          <div key={i} className="group bg-gray-50/50 p-6 rounded-[2rem] border border-gray-100 hover:bg-white hover:border-indigo-100 hover:shadow-xl transition-all duration-500">
                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-2">{r.label}</p>
                            <p className={`text-xl font-black ${r.color}`}>{r.value}</p>
                            <div className="w-full h-2.5 bg-gray-200/50 rounded-full mt-5 overflow-hidden">
                              <div 
                                className={`h-full transition-all duration-1000 ease-out ${r.color.replace('text-', 'bg-')}`} 
                                style={{ width: `${r.score}%` }} 
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left Column - Stats & Info */}
                    <div className="lg:col-span-4 space-y-6">
                      {/* Attendance Card */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-6 bg-emerald-50/50 rounded-[2rem] border border-emerald-100 flex flex-col justify-between shadow-sm group">
                          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center border border-emerald-100 shadow-sm mb-4">
                            <BarChart3 className="text-emerald-600" size={20} />
                          </div>
                          <div>
                            <p className="text-[9px] font-black text-emerald-800 uppercase tracking-widest mb-0.5">Attendance</p>
                            <p className="text-xl font-black text-emerald-900">
                              {viewDetailsStudent.attendancePercentage !== undefined 
                                ? `${Math.round(viewDetailsStudent.attendancePercentage)}%` 
                                : 'N/A'}
                            </p>
                          </div>
                        </div>
                        <div className="p-6 bg-blue-50/50 rounded-[2rem] border border-blue-100 flex flex-col justify-between shadow-sm group">
                          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center border border-blue-100 shadow-sm mb-4">
                            <Target className="text-blue-600" size={20} />
                          </div>
                          <div>
                            <p className="text-[9px] font-black text-blue-800 uppercase tracking-widest mb-0.5">Grade</p>
                            <p className="text-xl font-black text-blue-900">
                              {viewDetailsStudent.attendancePercentage !== undefined 
                                ? (viewDetailsStudent.attendancePercentage >= 90 ? 'A+' :
                                   viewDetailsStudent.attendancePercentage >= 80 ? 'A' :
                                   viewDetailsStudent.attendancePercentage >= 70 ? 'B' :
                                   viewDetailsStudent.attendancePercentage >= 60 ? 'C' : 'D')
                                : 'N/A'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Mentor Card */}
                      <div className="p-6 bg-white rounded-[2.5rem] border border-gray-100 shadow-xl shadow-gray-100/20">
                        <h4 className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-5 flex items-center gap-2">
                          <Shield size={14} className="text-indigo-400" /> Professional Mentor
                        </h4>
                        {assignments[viewDetailsStudent.uid] ? (
                          <div className="space-y-5">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-[1rem] bg-indigo-50 border border-indigo-100 flex items-center justify-center overflow-hidden p-0.5">
                                {mentors.find(m => m.uid === assignments[viewDetailsStudent.uid].teacherUid)?.profilePicture ? (
                                  <img src={mentors.find(m => m.uid === assignments[viewDetailsStudent.uid].teacherUid).profilePicture} alt="" className="w-full h-full object-cover rounded-[0.8rem]" />
                                ) : (
                                  <Shield className="text-indigo-600" size={20} />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-black text-gray-900 text-sm truncate">{mentors.find(m => m.uid === assignments[viewDetailsStudent.uid].teacherUid)?.name}</p>
                                <p className="text-[9px] font-black text-indigo-600 uppercase tracking-widest truncate">{mentors.find(m => m.uid === assignments[viewDetailsStudent.uid].teacherUid)?.department}</p>
                              </div>
                            </div>
                            <div className="pt-5 border-t border-gray-50 flex items-center justify-between">
                              <div className="text-center flex-1">
                                <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Assigned</p>
                                <p className="text-[10px] font-bold text-gray-700">{new Date(assignments[viewDetailsStudent.uid].assignedAt).toLocaleDateString()}</p>
                              </div>
                              <div className="w-px h-6 bg-gray-100" />
                              <div className="text-center flex-1">
                                <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Updated</p>
                                <p className="text-[10px] font-bold text-gray-700">{new Date(assignments[viewDetailsStudent.uid].updatedAt).toLocaleDateString()}</p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-4">
                            <p className="text-[10px] font-bold text-gray-400 mb-4 italic">Assignment Pending</p>
                            <button 
                              onClick={() => { setSelectedStudent(viewDetailsStudent); setViewDetailsStudent(null); setShowAssignModal(true); }}
                              className="w-full py-3 bg-indigo-600 text-white rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-100"
                            >
                              Assign Mentor Now
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Messaging */}
                      <button 
                        onClick={() => { setSelectedStudent(viewDetailsStudent); setShowMessageModal(true); }}
                        className="w-full p-6 bg-gray-900 text-white rounded-[2rem] hover:bg-black transition-all shadow-2xl group relative overflow-hidden"
                      >
                        <div className="relative z-10 flex items-center gap-4">
                          <div className="w-12 h-12 bg-white/10 rounded-[1.25rem] flex items-center justify-center group-hover:scale-110 transition-transform border border-white/10">
                            <MessageCircle size={24} />
                          </div>
                          <div className="text-left">
                            <p className="text-[9px] font-black uppercase tracking-widest text-white/50 mb-0.5">Instant Connect</p>
                            <p className="text-sm font-black tracking-tight">Direct Message</p>
                          </div>
                        </div>
                      </button>
                    </div>

                    {/* Right Column - Sessions & Projects */}
                    <div className="lg:col-span-8 space-y-6">
                      {/* Sessions Panel */}
                      <div className="bg-white rounded-[3rem] border border-gray-100 shadow-xl shadow-gray-100/20 overflow-hidden">
                        <div className="px-6 py-6 border-b border-gray-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center border border-indigo-100 shadow-sm">
                              <Calendar size={20} className="text-indigo-600" />
                            </div>
                            <div>
                              <h4 className="text-base font-black text-gray-900 tracking-tight">Mentorship Sessions</h4>
                              <p className="text-[9px] font-black text-indigo-400 uppercase tracking-widest">Training & Interactions</p>
                            </div>
                          </div>
                          <button 
                            onClick={() => { setSelectedStudent(viewDetailsStudent); setShowScheduleModal(true); }}
                            className="px-5 py-2.5 bg-indigo-600 text-white text-[9px] font-black uppercase tracking-widest rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
                          >
                            + New Session
                          </button>
                        </div>
                        
                        <div className="p-6">
                          <div className="space-y-4 max-h-[350px] overflow-y-auto pr-2 custom-scrollbar">
                            {sessions[viewDetailsStudent.uid] ? (
                              Object.entries(sessions[viewDetailsStudent.uid])
                                .sort((a, b) => new Date(b[1].date) - new Date(a[1].date))
                                .map(([id, session]) => (
                                  <div key={id} className="p-5 bg-gray-50/50 rounded-[1.75rem] border border-gray-100 flex items-center justify-between group hover:bg-white hover:shadow-xl hover:scale-[1.01] transition-all duration-500">
                                    <div className="flex items-center gap-4">
                                      <div className={`w-12 h-12 rounded-[1.25rem] flex items-center justify-center shadow-inner ${session.attendanceMarked ? 'bg-emerald-100 text-emerald-600' : 'bg-indigo-50 text-indigo-400'}`}>
                                        <Clock size={24} />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2.5 mb-1">
                                          <p className="font-black text-gray-800 text-sm leading-none truncate">{session.title}</p>
                                          {session.attendanceMarked && (
                                            <span className="flex items-center gap-1 text-[7px] font-black bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full uppercase tracking-widest shrink-0">
                                              Verified
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-3">
                                          <span className="flex items-center gap-1.5 text-[9px] text-gray-500 font-bold uppercase tracking-widest">
                                            <Calendar size={10} className="text-indigo-300" /> {session.date}
                                          </span>
                                          <span className="flex items-center gap-1.5 text-[9px] text-gray-500 font-bold uppercase tracking-widest">
                                            <Clock size={10} className="text-indigo-300" /> {session.startTime}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                      <button 
                                        onClick={() => handleToggleAttendanceActivation(viewDetailsStudent.uid, id, session.attendanceEnabled)}
                                        className={`px-4 py-2 rounded-xl transition-all flex items-center gap-2 text-[9px] font-black uppercase tracking-widest ${
                                          session.attendanceEnabled 
                                            ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-100' 
                                            : 'bg-white text-gray-400 border border-gray-100 hover:border-indigo-100'
                                        }`}
                                      >
                                        <Power size={12} />
                                        {session.attendanceEnabled ? 'Active' : 'Inactive'}
                                      </button>
                                      <button 
                                        onClick={() => handleDeleteSession(viewDetailsStudent.uid, id)}
                                        className="p-2 text-gray-300 hover:text-rose-500 transition-all"
                                      >
                                        <Trash2 size={18} />
                                      </button>
                                    </div>
                                  </div>
                                ))
                            ) : (
                              <div className="text-center py-16 bg-gray-50 rounded-[2rem] border-2 border-dashed border-gray-100">
                                <Calendar className="mx-auto text-gray-200 mb-4" size={40} />
                                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">No sessions scheduled yet</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Project Portfolio */}
                      <div className="bg-white rounded-[3rem] border border-gray-100 shadow-xl shadow-gray-100/20 overflow-hidden">
                        <div className="px-6 py-6 border-b border-gray-50">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100 shadow-sm">
                              <Briefcase size={20} className="text-blue-600" />
                            </div>
                            <div>
                              <h4 className="text-lg font-black text-gray-900 tracking-tight">Portfolio Tracker</h4>
                              <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest">Applied Learning & Projects</p>
                            </div>
                          </div>
                        </div>
                        
                        <div className="p-6">
                          <div className="space-y-6">
                            {projects[viewDetailsStudent.uid] ? (
                              Object.entries(projects[viewDetailsStudent.uid])
                                .sort((a, b) => new Date(b[1].updatedAt) - new Date(a[1].updatedAt))
                                .map(([id, project]) => (
                                  <div key={id} className="p-6 md:p-8 bg-gray-50/50 rounded-[2.5rem] border border-gray-100 relative group overflow-hidden">
                                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-6 mb-8">
                                      <div className="flex-1">
                                        <div className="flex items-center gap-3 mb-3">
                                          <span className={`px-3 py-1 rounded-full text-[7px] font-black uppercase tracking-widest shadow-sm ${
                                            project.status === 'completed' ? 'bg-emerald-600 text-white' :
                                            project.status === 'ongoing' ? 'bg-indigo-600 text-white' :
                                            'bg-amber-500 text-white'
                                          }`}>
                                            {project.status}
                                          </span>
                                          <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest bg-white px-2.5 py-1 rounded-full border border-gray-100">
                                            {project.startDate} — {project.endDate || 'Active'}
                                          </div>
                                        </div>
                                        <h5 className="text-2xl font-black text-gray-900 mb-3 tracking-tight group-hover:text-indigo-600 transition-colors">{project.title}</h5>
                                        <p className="text-sm text-gray-500 font-medium leading-relaxed max-w-2xl">{project.description}</p>
                                      </div>
                                    </div>
                                    
                                    <div className="relative z-10 pt-8 border-t border-gray-200/50">
                                      <h6 className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-6 flex items-center gap-2">
                                        <Activity size={14} className="text-indigo-400" />
                                        Activity & Verification Timeline
                                      </h6>
                                      
                                      <div className="space-y-6">
                                        {projectTimelines[viewDetailsStudent.uid]?.[id] ? (
                                          Object.entries(projectTimelines[viewDetailsStudent.uid][id])
                                            .sort((a, b) => new Date(b[1].timestamp) - new Date(a[1].timestamp))
                                            .map(([tid, event]) => (
                                              <div key={tid} className="relative pl-8 border-l-4 border-indigo-100 pb-2 group/event">
                                                <div className="absolute -left-[10px] top-0 w-4 h-4 rounded-full bg-white border-4 border-indigo-600 shadow-lg" />
                                                
                                                <div className="bg-white p-5 md:p-6 rounded-[2rem] border border-gray-100 shadow-xl shadow-gray-200/10 transition-all duration-500">
                                                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
                                                    <div className="flex items-center gap-3">
                                                      <p className="text-xs font-black text-gray-900 uppercase tracking-widest">
                                                        {event.updateType === 'milestone' ? 'Milestone Update' : 'Project ' + event.updateType}
                                                      </p>
                                                      {event.approved === false ? (
                                                        <span className="px-2 py-0.5 bg-amber-50 text-amber-600 rounded-md text-[7px] font-black uppercase tracking-widest border border-amber-100">
                                                          Pending
                                                        </span>
                                                      ) : (
                                                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-md text-[7px] font-black uppercase tracking-widest border border-emerald-100">
                                                          Verified
                                                        </span>
                                                      )}
                                                    </div>
                                                    <span className="text-[9px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">
                                                      {new Date(event.timestamp).toLocaleDateString()}
                                                    </span>
                                                  </div>
                                                  
                                                  <p className="text-sm text-gray-600 leading-relaxed mb-6 italic">
                                                    "{event.description || (event.status === 'completed' ? 'Project marked as completed.' : 'Status updated to: ' + event.status)}"
                                                  </p>
                                                  
                                                  {event.approved === false && (
                                                    <div className="flex items-center gap-3">
                                                      <button 
                                                        onClick={() => handleApproveTimelineEvent(viewDetailsStudent.uid, id, tid, true)}
                                                        className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-100 flex items-center gap-2"
                                                      >
                                                        <CheckCircle size={14} /> Approve Progress
                                                      </button>
                                                      <button 
                                                        onClick={() => handleApproveTimelineEvent(viewDetailsStudent.uid, id, tid, false)}
                                                        className="px-6 py-2.5 bg-white text-rose-600 border border-rose-100 rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-rose-50 transition-all flex items-center gap-2"
                                                      >
                                                        <Trash2 size={14} /> Reject
                                                      </button>
                                                    </div>
                                                  )}
                                                </div>
                                              </div>
                                            ))
                                        ) : (
                                          <div className="py-10 text-center bg-white rounded-[2rem] border border-dashed border-gray-200">
                                            <p className="text-[10px] font-bold text-gray-400 italic">No activity logs recorded yet</p>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                ))
                            ) : (
                              <div className="text-center py-16 bg-gray-50 rounded-[2.5rem] border-2 border-dashed border-gray-200">
                                <Briefcase className="mx-auto text-gray-200 mb-6" size={48} />
                                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">No active project portfolio</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}

      </AnimatePresence>

      {/* Import Logs Modal */}
      <AnimatePresence>
        {showImportLogs && (
          <div className="fixed inset-0 z-[1030] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowImportLogs(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="relative w-full max-w-xl bg-white rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-black text-gray-900">Import Results</h3>
                  <button onClick={() => setShowImportLogs(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
                    <X size={20} className="text-gray-400" />
                  </button>
                </div>
                <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
                  {importLogs.map((log, i) => (
                    <div key={i} className={`p-3 rounded-2xl text-xs font-bold border ${
                      log.status === 'success' ? 'bg-emerald-50 border-emerald-100 text-emerald-700' :
                      log.status === 'error' ? 'bg-rose-50 border-rose-100 text-rose-700' :
                      'bg-blue-50 border-blue-100 text-blue-700'
                    }`}>
                      {log.message}
                    </div>
                  ))}
                </div>
                <button 
                  onClick={() => setShowImportLogs(false)}
                  className="w-full mt-6 py-4 bg-gray-900 text-white rounded-2xl font-bold hover:bg-gray-800 transition-all shadow-lg"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Message Modal */}
      <AnimatePresence>
        {showMessageModal && selectedStudent && (
          <div className="fixed inset-0 z-[1040] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowMessageModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <div className="relative w-full max-w-4xl z-10">
              <MessageCreator 
                teacherData={teacherData} 
                students={students} 
                initialSelectedStudent={selectedStudent} 
              />
              <button 
                onClick={() => setShowMessageModal(false)}
                className="absolute top-6 right-6 p-2 hover:bg-gray-100 rounded-xl transition-colors z-[60]"
              >
                <X size={24} className="text-gray-400" />
              </button>
            </div>
          </div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e2e8f0;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #cbd5e1;
        }
      `}</style>
    </div>
  );
};

export default MentorAssignmentSection;
