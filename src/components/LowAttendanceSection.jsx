import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AlertCircle, TrendingDown, Filter, Download,
  Clock, TrendingUp, Award, AlertTriangle, CheckCircle,
  Send, Loader, Heart, Zap, FileCheck, CheckSquare, BarChart3
} from 'lucide-react';
import { ref, get } from 'firebase/database';
import { db } from '../firebaseConfig';
import ModernProgressBar from './ModernProgressBar';
import { sendCategorizedBulkEmails } from '../LowAttendanceBulkEmailService';
import { getDefaultAvatar } from '../profileService';
import StudentDocumentViewer from './StudentDocumentViewer';

const LowAttendanceSection = ({ students, teacherData }) => {
  const [lowAttendanceStudents, setLowAttendanceStudents] = useState([]);
  const [selectedStudents, setSelectedStudents] = useState(new Set());
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    attendanceMax: 75,
    category: 'all' // all, critical, warning, exam-ineligible
  });
  const [sendingEmails, setSendingEmails] = useState(false);
  const [emailSendStatus, setEmailSendStatus] = useState(null);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0, title: '', subtitle: '', isVisible: false });
  const [expandedStudent, setExpandedStudent] = useState(null);
  const [emailCategory, setEmailCategory] = useState('low-attendance'); // low-attendance, exam-ineligible, both

  const analyzeJustification = useCallback((records) => {
    const absent = records.filter(r => r.status !== 'present');
    
    const categories = {
      medical: { count: 0, weight: 0.9 },
      systemMarked: { count: 0, weight: 0.7 },
      approved: { count: 0, weight: 0.8 },
      improving: { count: 0, weight: 0.5 },
      other: { count: 0, weight: 0 }
    };

    const absenceReasons = {
      medical: [],
      systemMarked: [],
      approved: [],
      other: []
    };

    absent.forEach(r => {
      const reason = (r.reason || '').toLowerCase();
      
      if (['medical', 'hospital', 'health', 'sick', 'illness', 'doctor'].some(keyword => reason.includes(keyword))) {
        categories.medical.count++;
        absenceReasons.medical.push(r.reason);
      } else if (r.markedBy === 'system' || reason.includes('system') || reason.includes('auto')) {
        categories.systemMarked.count++;
        absenceReasons.systemMarked.push(r.reason);
      } else if (reason.includes('approved') || reason.includes('leave') || reason.includes('permission')) {
        categories.approved.count++;
        absenceReasons.approved.push(r.reason);
      } else {
        categories.other.count++;
        absenceReasons.other.push(r.reason);
      }
    });

    const totalJustified = categories.medical.count + categories.systemMarked.count + categories.approved.count;
    const justificationScore = absent.length > 0
      ? ((categories.medical.count * categories.medical.weight +
          categories.systemMarked.count * categories.systemMarked.weight +
          categories.approved.count * categories.approved.weight) / absent.length) * 100
      : 0;

    const effectiveAttended = records.filter(r => r.status === 'present').length;
    const effectiveTotal = Math.max(1, records.length - totalJustified);
    const effectivePercentage = effectiveTotal > 0 ? (effectiveAttended / effectiveTotal) * 100 : 0;

    return {
      justificationScore: Math.round(justificationScore),
      totalJustified,
      justifiedPercentage: absent.length > 0 ? Math.round((totalJustified / absent.length) * 100) : 0,
      effectivePercentage: records.length === totalJustified ? 0 : Math.round(effectivePercentage),
      effectiveTotal,
      categories,
      absenceReasons
    };
  }, []);

  const calculateStudentAnalytics = useCallback(async (student, attendanceData) => {
    const records = Object.values(attendanceData).flat();
    if (!records.length) {
      return {
        totalClasses: 0,
        attendedClasses: 0,
        attendancePercentage: 0,
        trend: 'stable',
        lastWeekPercentage: 0,
        regularity: 'poor',
        comparativePercentile: 0,
        examEligible: false,
        ineligibilityReason: 'Insufficient attendance',
        justification: {
          justificationScore: 0,
          totalJustified: 0,
          justifiedPercentage: 0,
          effectivePercentage: 0,
          effectiveTotal: 0,
          categories: {},
          absenceReasons: {}
        }
      };
    }

    const attended = records.filter(r => r.status === 'present').length;
    const total = records.length;
    const percentage = (attended / total) * 100;

    const justification = analyzeJustification(records);

    // Calculate last week's percentage
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const lastWeekRecords = records.filter(r => new Date(r.timestamp) > oneWeekAgo);
    const lastWeekAttended = lastWeekRecords.filter(r => r.status === 'present').length;
    const lastWeekPercentage = lastWeekRecords.length > 0 ? (lastWeekAttended / lastWeekRecords.length) * 100 : 0;

    // Determine trend
    let trend = 'stable';
    if (percentage === 0) {
      trend = 'critically-absent';
    } else if (lastWeekPercentage > percentage + 5) {
      trend = 'declining';
    } else if (lastWeekPercentage < percentage - 5) {
      trend = 'improving';
    }

    // Calculate regularity (consistency of attendance)
    const weeklyData = {};
    records.forEach(r => {
      const date = new Date(r.timestamp);
      const weekNum = Math.floor((date.getTime() - oneWeekAgo.getTime()) / (7 * 24 * 60 * 60 * 1000));
      const week = `week_${weekNum}`;
      if (!weeklyData[week]) weeklyData[week] = { present: 0, total: 0 };
      weeklyData[week].total++;
      if (r.status === 'present') weeklyData[week].present++;
    });

    const weeklyPercentages = Object.values(weeklyData).map(w => (w.present / w.total) * 100);
    const regularity = weeklyPercentages.length > 0
      ? Math.sqrt(weeklyPercentages.reduce((a, b) => a + Math.pow(b - percentage, 2), 0) / weeklyPercentages.length)
      : 0;

    let regularityLabel = regularity < 15 ? 'consistent' : regularity < 30 ? 'moderate' : 'irregular';
    if (percentage === 0) {
      regularityLabel = 'consistently-absent';
    }

    // Calculate comparative percentile
    const allAttendances = students
      .filter(s => s.uid !== student.uid)
      .map(s => s.attendancePercentage || 0);
    const percentile = allAttendances.filter(a => a < percentage).length / allAttendances.length;

    // Determine exam eligibility - Simple 75% rule (no justification override)
    const examEligible = percentage >= 75;
    let ineligibilityReason = '';

    if (percentage === 0) {
      ineligibilityReason = 'Critical: No attendance recorded - Not eligible for exam';
    } else if (percentage < 75) {
      ineligibilityReason = `Attendance ${Math.round(percentage)}% is below 75% requirement`;
    }

    return {
      totalClasses: total,
      attendedClasses: attended,
      attendancePercentage: Math.round(percentage),
      trend,
      lastWeekPercentage: Math.round(lastWeekPercentage),
      regularity: regularityLabel,
      regularityScore: Math.round(regularity),
      comparativePercentile: Math.round(percentile * 100),
      examEligible,
      ineligibilityReason,
      weeklyData,
      justification
    };
  }, [students, analyzeJustification]);

  const loadLowAttendanceStudents = useCallback(async () => {
    try {
      const attendanceRef = ref(db, 'attendance');
      const snapshot = await get(attendanceRef);
      const attendanceData = snapshot.val() || {};

      const enrichedStudents = [];
      const totalStudents = students.length;
      
      const shouldShowProgress = totalStudents > 20;
      if (shouldShowProgress) {
        setBulkProgress({
          current: 0,
          total: totalStudents,
          title: 'Analyzing Attendance',
          subtitle: `Processing records for ${totalStudents} students...`,
          isVisible: true
        });
      }

      for (let i = 0; i < totalStudents; i++) {
        const student = students[i];
        const studentAttendance = attendanceData[student.uid] || {};
        const analytics = await calculateStudentAnalytics(student, studentAttendance);
        enrichedStudents.push({
          ...student,
          analytics
        });
        
        if (shouldShowProgress) {
          setBulkProgress(prev => ({ ...prev, current: i + 1 }));
        }
      }

      const filtered = enrichedStudents.filter(s => s.analytics.attendancePercentage < 75);
      setLowAttendanceStudents(filtered);
      
      setBulkProgress(prev => ({ ...prev, isVisible: false }));
    } catch (error) {
      console.error('Error loading low attendance students:', error);
      setBulkProgress(prev => ({ ...prev, isVisible: false }));
    }
  }, [students, calculateStudentAnalytics]);

  useEffect(() => {
    loadLowAttendanceStudents();
  }, [loadLowAttendanceStudents]);

  const filteredStudents = useMemo(() => {
    return lowAttendanceStudents.filter(student => {
      const analytics = student.analytics;

      if (filters.category === 'critical') {
        return analytics.attendancePercentage < 65;
      } else if (filters.category === 'warning') {
        return analytics.attendancePercentage >= 65 && analytics.attendancePercentage < 75;
      } else if (filters.category === 'exam-ineligible') {
        return !analytics.examEligible;
      } else if (filters.category === 'recommended-allowed') {
        return analytics.attendancePercentage < 75 &&
               analytics.attendancePercentage > 0 &&
               analytics.justification &&
               analytics.justification.justificationScore >= 60;
      }
      return true;
    });
  }, [lowAttendanceStudents, filters]);

  const handleSelectAll = (checked) => {
    if (checked) {
      setSelectedStudents(new Set(filteredStudents.map(s => s.uid)));
    } else {
      setSelectedStudents(new Set());
    }
  };

  const handleSelectStudent = (uid, checked) => {
    const newSelected = new Set(selectedStudents);
    if (checked) {
      newSelected.add(uid);
    } else {
      newSelected.delete(uid);
    }
    setSelectedStudents(newSelected);
  };

  const handleSendEmails = async () => {
    if (selectedStudents.size === 0) {
      alert('Please select at least one student');
      return;
    }

    setSendingEmails(true);
    setEmailSendStatus({ status: 'sending', message: `Sending ${selectedStudents.size} emails...` });
    setBulkProgress({
      current: 0,
      total: selectedStudents.size,
      title: 'Sending Notifications',
      subtitle: `Delivering ${selectedStudents.size} attendance alerts...`,
      isVisible: true
    });

    try {
      const studentsToEmail = lowAttendanceStudents.filter(s => selectedStudents.has(s.uid));

      const results = await sendCategorizedBulkEmails(
        studentsToEmail,
        emailCategory,
        teacherData,
        (current, total) => {
          setBulkProgress(prev => ({ ...prev, current }));
        }
      );

      const successful = results.filter(r => r.success).length;
      const failed = results.filter(r => !r.success).length;

      setEmailSendStatus({
        status: 'complete',
        message: `Emails sent: ${successful} successful, ${failed} failed`,
        details: results
      });

      setSelectedStudents(new Set());
      setTimeout(() => setEmailSendStatus(null), 5000);
    } catch (error) {
      console.error('Error sending emails:', error);
      setEmailSendStatus({
        status: 'error',
        message: `Error: ${error.message}`
      });
    } finally {
      setSendingEmails(false);
    }
  };

  const downloadReport = () => {
    const data = filteredStudents.map(student => ({
      'Enrollment': student.enrollmentNo,
      'Name': student.fullName,
      'Email': student.email,
      'Attendance %': student.attendancePercentage,
      'Classes Attended': student.analytics.attendedClasses,
      'Total Classes': student.analytics.totalClasses,
      'Trend': student.analytics.trend,
      'Regularity': student.analytics.regularity,
      'Exam Eligible': student.analytics.examEligible ? 'Yes' : 'No',
      'Reason': student.analytics.ineligibilityReason || 'Eligible'
    }));

    const csv = [
      Object.keys(data[0]).join(','),
      ...data.map(row => Object.entries(row).map(([key, v]) => {
        // Add tab prefix to enrollment number to prevent scientific notation in Excel
        if (key === 'Enrollment') return `"\t${v}"`;
        return `"${v}"`;
      }).join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `low-attendance-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const stats = useMemo(() => {
    return {
      totalLowAttendance: lowAttendanceStudents.length,
      critical: lowAttendanceStudents.filter(s => s.analytics.attendancePercentage < 65).length,
      warning: lowAttendanceStudents.filter(s => s.analytics.attendancePercentage >= 65 && s.analytics.attendancePercentage < 75).length,
      examIneligible: lowAttendanceStudents.filter(s => !s.analytics.examEligible).length,
      recommendedAllowed: lowAttendanceStudents.filter(s =>
        s.analytics.attendancePercentage < 75 &&
        s.analytics.attendancePercentage > 0 &&
        s.analytics.justification &&
        s.analytics.justification.justificationScore >= 60
      ).length,
      averageAttendance: lowAttendanceStudents.length > 0
        ? Math.round(lowAttendanceStudents.reduce((sum, s) => sum + s.attendancePercentage, 0) / lowAttendanceStudents.length)
        : 0
    };
  }, [lowAttendanceStudents]);

  return (
    <div className="space-y-6">
      {/* Header Stats - Material Design Style */}
      <div className="space-y-3">
        {/* Total Low Attendance */}
        <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-red-600 mb-1 uppercase tracking-wide">Total</p>
              <p className="text-4xl font-bold text-red-700">{stats.totalLowAttendance}</p>
              <p className="text-xs text-red-600 mt-1">Low Attendance</p>
            </div>
            <AlertTriangle className="w-10 h-10 text-red-400 opacity-70" />
          </div>
        </div>

        {/* Critical */}
        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-orange-600 mb-1 uppercase tracking-wide">Critical</p>
              <p className="text-4xl font-bold text-orange-700">{stats.critical}</p>
              <p className="text-xs text-orange-600 mt-1">&lt; 65% Attendance</p>
            </div>
            <AlertCircle className="w-10 h-10 text-orange-400 opacity-70" />
          </div>
        </div>

        {/* Warning */}
        <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-yellow-600 mb-1 uppercase tracking-wide">Warning</p>
              <p className="text-4xl font-bold text-yellow-700">{stats.warning}</p>
              <p className="text-xs text-yellow-600 mt-1">65-75% Attendance</p>
            </div>
            <TrendingDown className="w-10 h-10 text-yellow-400 opacity-70" />
          </div>
        </div>

        {/* Exam Ineligible */}
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-purple-600 mb-1 uppercase tracking-wide">Ineligible</p>
              <p className="text-4xl font-bold text-purple-700">{stats.examIneligible}</p>
              <p className="text-xs text-purple-600 mt-1">For Exam</p>
            </div>
            <Award className="w-10 h-10 text-purple-400 opacity-70" />
          </div>
        </div>

        {/* Recommended for Consideration */}
        <div className="bg-gradient-to-br from-blue-50 to-cyan-100 rounded-2xl p-5 shadow-sm border-2 border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-blue-600 mb-1 uppercase tracking-wide">Recommended</p>
              <p className="text-4xl font-bold text-blue-700">{stats.recommendedAllowed}</p>
              <p className="text-xs text-blue-600 mt-1">For Consideration</p>
            </div>
            <div className="text-3xl">💡</div>
          </div>
        </div>

        {/* Average Attendance */}
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-blue-600 mb-1 uppercase tracking-wide">Average</p>
              <p className="text-4xl font-bold text-blue-700">{stats.averageAttendance}%</p>
              <p className="text-xs text-blue-600 mt-1">Overall</p>
            </div>
            <TrendingUp className="w-10 h-10 text-blue-400 opacity-70" />
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-3">
        <div className="space-y-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
          </button>
          <button
            onClick={downloadReport}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export Report</span>
          </button>
        </div>

        {selectedStudents.size > 0 && (
          <div className="space-y-2 p-4 bg-indigo-50 border border-indigo-200 rounded-lg">
            <p className="text-sm font-medium text-gray-600">{selectedStudents.size} students selected</p>
            <select
              value={emailCategory}
              onChange={(e) => setEmailCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            >
              <option value="low-attendance">Low Attendance Warning</option>
              <option value="exam-ineligible">Exam Ineligibility Notice</option>
              <option value="both">Both (Detailed Summary)</option>
            </select>
            <button
              onClick={handleSendEmails}
              disabled={sendingEmails}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {sendingEmails ? <Loader className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Send Emails</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Filter by Category</label>
            <select
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              <option value="all">All Students</option>
              <option value="critical">Critical (&lt;65%)</option>
              <option value="warning">Warning (65-75%)</option>
              <option value="exam-ineligible">Exam Ineligible</option>
              <option value="recommended-allowed">Recommended for Consideration</option>
            </select>
          </div>
        </div>
      )}

      {/* Email Status Message */}
      {emailSendStatus && (
        <div className={`p-4 rounded-lg border ${
          emailSendStatus.status === 'error'
            ? 'bg-red-50 border-red-200 text-red-800'
            : emailSendStatus.status === 'sending'
            ? 'bg-blue-50 border-blue-200 text-blue-800'
            : 'bg-green-50 border-green-200 text-green-800'
        }`}>
          <p className="font-medium">{emailSendStatus.message}</p>
        </div>
      )}

      {/* Student List */}
      <div className="space-y-3">
        {filteredStudents.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <CheckCircle className="w-12 h-12 mx-auto mb-2 text-green-500 opacity-50" />
            <p>No students matching the selected criteria</p>
          </div>
        ) : (
          <>
            {/* Select All Checkbox */}
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedStudents.size === filteredStudents.length && filteredStudents.length > 0}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="w-5 h-5 rounded"
                />
                <span className="text-sm font-medium text-gray-600">
                  Select All ({filteredStudents.length})
                </span>
              </label>
            </div>

            {/* Students */}
            {filteredStudents.map((student) => (
              <div
                key={student.uid}
                className="bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow overflow-hidden"
              >
                {/* Main Card Content */}
                <div className="p-6 space-y-5">
                  {/* Checkbox - Top Right */}
                  <div className="flex justify-end">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedStudents.has(student.uid)}
                        onChange={(e) => handleSelectStudent(student.uid, e.target.checked)}
                        className="w-5 h-5 rounded"
                      />
                      <span className="text-xs text-gray-400 font-medium">Select</span>
                    </label>
                  </div>

                  {/* Avatar - Large and Centered */}
                  <div className="flex justify-center">
                    <img
                      src={student.profile?.photoBase64 || getDefaultAvatar(student.fullName || 'User')}
                      alt={student.fullName}
                      className="w-20 h-20 rounded-full object-cover shadow-sm"
                    />
                  </div>

                  {/* Name and Info - Centered */}
                  <div className="text-center space-y-1">
                    <p className="text-2xl font-bold text-gray-900">{student.fullName}</p>
                    <p className="text-sm text-gray-500">{student.enrollmentNo}</p>
                    <p className="text-xs text-gray-400">{student.email}</p>
                  </div>

                  {/* Attendance Percentage - Large & Prominent */}
                  <div className={`w-full text-center py-4 px-6 rounded-xl font-bold text-3xl ${
                    student.analytics.attendancePercentage < 65
                      ? 'bg-red-50 text-red-700'
                      : student.analytics.attendancePercentage < 75
                      ? 'bg-yellow-50 text-yellow-700'
                      : 'bg-green-50 text-green-700'
                  }`}>
                    {student.analytics.attendancePercentage}%
                  </div>

                  {/* Stats Grid - 2x2 */}
                  <div className="grid grid-cols-2 gap-3">
                    {/* Classes Attended */}
                    <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-4 text-center">
                      <Clock className="w-6 h-6 text-blue-600 mx-auto mb-2" />
                      <p className="text-xs text-blue-600 font-medium mb-1">Classes</p>
                      <p className="text-lg font-bold text-blue-900">{student.analytics.attendedClasses}</p>
                      <p className="text-xs text-blue-700">of {student.analytics.totalClasses}</p>
                    </div>

                    {/* Trend */}
                    <div className={`rounded-xl p-4 text-center bg-gradient-to-br ${
                      student.analytics.trend === 'improving' 
                        ? 'from-green-50 to-green-100' 
                        : student.analytics.trend === 'declining' 
                        ? 'from-red-50 to-red-100'
                        : student.analytics.trend === 'critically-absent'
                        ? 'from-red-50 to-red-100'
                        : 'from-gray-50 to-gray-100'
                    }`}>
                      {student.analytics.trend === 'improving' && <TrendingUp className="w-6 h-6 text-green-600 mx-auto mb-2" />}
                      {student.analytics.trend === 'declining' && <TrendingDown className="w-6 h-6 text-red-600 mx-auto mb-2" />}
                      {student.analytics.trend === 'critically-absent' && <AlertCircle className="w-6 h-6 text-red-600 mx-auto mb-2" />}
                      {student.analytics.trend === 'stable' && <Award className="w-6 h-6 text-gray-600 mx-auto mb-2" />}
                      <p className={`text-xs font-medium mb-1 ${
                        student.analytics.trend === 'improving' ? 'text-green-600' :
                        student.analytics.trend === 'declining' || student.analytics.trend === 'critically-absent' ? 'text-red-600' :
                        'text-gray-600'
                      }`}>Trend</p>
                      <p className={`text-lg font-bold capitalize ${
                        student.analytics.trend === 'improving' ? 'text-green-900' :
                        student.analytics.trend === 'declining' || student.analytics.trend === 'critically-absent' ? 'text-red-900' :
                        'text-gray-900'
                      }`}>{student.analytics.trend === 'critically-absent' ? 'Critical' : student.analytics.trend}</p>
                    </div>

                    {/* Regularity */}
                    <div className={`rounded-xl p-4 text-center bg-gradient-to-br ${
                      student.analytics.regularity === 'consistently-absent'
                        ? 'from-red-50 to-red-100'
                        : 'from-purple-50 to-purple-100'
                    }`}>
                      {student.analytics.regularity === 'consistently-absent' ? (
                        <AlertCircle className="w-6 h-6 text-red-600 mx-auto mb-2" />
                      ) : (
                        <Award className="w-6 h-6 text-purple-600 mx-auto mb-2" />
                      )}
                      <p className={`text-xs font-medium mb-1 ${
                        student.analytics.regularity === 'consistently-absent'
                          ? 'text-red-600'
                          : 'text-purple-600'
                      }`}>Pattern</p>
                      <p className={`text-lg font-bold capitalize ${
                        student.analytics.regularity === 'consistently-absent'
                          ? 'text-red-900'
                          : 'text-purple-900'
                      }`}>{student.analytics.regularity === 'consistently-absent' ? 'Absent' : student.analytics.regularity}</p>
                    </div>

                    {/* Exam Eligibility - Based on 75% rule only */}
                    <div className={`rounded-xl p-4 text-center bg-gradient-to-br ${
                      student.analytics.attendancePercentage >= 75
                        ? 'from-green-50 to-green-100' 
                        : 'from-red-50 to-red-100'
                    }`}>
                      {student.analytics.attendancePercentage >= 75 ? (
                        <CheckCircle className="w-6 h-6 text-green-600 mx-auto mb-2" />
                      ) : (
                        <AlertCircle className="w-6 h-6 text-red-600 mx-auto mb-2" />
                      )}
                      <p className={`text-xs font-medium mb-1 ${
                        student.analytics.attendancePercentage >= 75 ? 'text-green-600' : 'text-red-600'
                      }`}>Exam</p>
                      <p className={`text-sm font-bold ${
                        student.analytics.attendancePercentage >= 75 ? 'text-green-900' : 'text-red-900'
                      }`}>{student.analytics.attendancePercentage >= 75 ? 'Eligible' : 'Ineligible'}</p>
                    </div>
                  </div>

                  {/* Toggle Button */}
                  <button
                    onClick={() => setExpandedStudent(expandedStudent === student.uid ? null : student.uid)}
                    className="w-full py-3 px-4 rounded-xl text-indigo-600 font-semibold hover:bg-indigo-50 transition-colors text-sm"
                  >
                    {expandedStudent === student.uid ? '▼ Less Details' : '▶ More Details'}
                  </button>
                </div>

                {/* Expandable Details */}
                {expandedStudent === student.uid && (
                  <div className="border-t border-gray-100 bg-gray-50 p-6 space-y-4">
                    <h3 className="font-bold text-gray-900 text-sm">DETAILED ANALYTICS</h3>

                    {/* Detailed Stats Grid */}
                    <div className="grid grid-cols-1 gap-3">
                      <div className="bg-white rounded-xl p-4 shadow-xs">
                        <p className="text-xs text-gray-500 font-medium mb-1">Last Week Attendance</p>
                        <p className="text-3xl font-bold text-indigo-600">{student.analytics.lastWeekPercentage}%</p>
                      </div>
                      <div className="bg-white rounded-xl p-4 shadow-xs">
                        <p className="text-xs text-gray-500 font-medium mb-1">Consistency Score</p>
                        <p className="text-3xl font-bold text-indigo-600">{student.analytics.regularityScore}</p>
                      </div>
                      <div className="bg-white rounded-xl p-4 shadow-xs">
                        <p className="text-xs text-gray-500 font-medium mb-1">Percentile Rank</p>
                        <p className="text-3xl font-bold text-indigo-600">{student.analytics.comparativePercentile}%</p>
                      </div>
                    </div>

                    {/* Justification Analysis Section */}
                    {student.analytics.justification && student.analytics.justification.justificationScore > 0 && (
                      <div className="space-y-3">
                        <h3 className="font-bold text-gray-900 text-sm mt-6">JUSTIFICATION ANALYSIS</h3>
                        
                        {/* Justification Score Banner */}
                        <div className={`rounded-xl p-4 border-l-4 ${
                          student.analytics.justifiedEligibility
                            ? 'bg-green-50 border-green-500'
                            : 'bg-blue-50 border-blue-500'
                        }`}>
                          <div className="flex items-start justify-between">
                            <div>
                              <p className={`text-sm font-bold mb-1 ${
                                student.analytics.justifiedEligibility
                                  ? 'text-green-900'
                                  : 'text-blue-900'
                              }`}>
                                {student.analytics.justifiedEligibility ? '✓ Justified Eligibility' : 'Justification Score'}
                              </p>
                              <p className={`text-xs ${
                                student.analytics.justifiedEligibility
                                  ? 'text-green-700'
                                  : 'text-blue-700'
                              }`}>{student.analytics.justificationReason}</p>
                            </div>
                            <div className="text-right">
                              <p className={`text-2xl font-bold ${
                                student.analytics.justificationScore >= 70
                                  ? 'text-green-600'
                                  : student.analytics.justificationScore >= 50
                                  ? 'text-blue-600'
                                  : 'text-gray-600'
                              }`}>{student.analytics.justification.justificationScore}%</p>
                              <p className="text-xs text-gray-500">Score</p>
                            </div>
                          </div>
                        </div>

                        {/* Effective Attendance */}
                        {student.analytics.justification.effectiveTotal > 0 ? (
                          <div className="bg-white rounded-xl p-4 shadow-xs">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-xs text-gray-500 font-medium mb-1">Effective Attendance</p>
                                <p className="text-sm text-gray-600">{student.analytics.attendedClasses} attended / {student.analytics.justification.effectiveTotal} effective classes</p>
                              </div>
                              <p className="text-3xl font-bold text-blue-600">{student.analytics.justification.effectivePercentage}%</p>
                            </div>
                          </div>
                        ) : (
                          <div className="bg-orange-50 rounded-xl p-4 border border-orange-200">
                            <p className="text-xs text-orange-600 font-medium mb-1">⚠️ All Classes Justified</p>
                            <p className="text-sm text-orange-700">All {student.analytics.totalClasses} absences marked as justified. No effective classes to evaluate.</p>
                          </div>
                        )}

                        {/* Absence Categories Grid */}
                        <div className="grid grid-cols-2 gap-2">
                          {/* Medical */}
                          {student.analytics.justification.categories.medical.count > 0 && (
                            <div className="bg-red-50 rounded-lg p-3 border border-red-200">
                              <div className="flex items-center gap-2 mb-1">
                                <Heart className="w-4 h-4 text-red-600" />
                                <p className="text-xs font-bold text-red-900">Medical</p>
                              </div>
                              <p className="text-lg font-bold text-red-700">{student.analytics.justification.categories.medical.count}</p>
                              <p className="text-xs text-red-600">absences</p>
                            </div>
                          )}

                          {/* System Marked */}
                          {student.analytics.justification.categories.systemMarked.count > 0 && (
                            <div className="bg-orange-50 rounded-lg p-3 border border-orange-200">
                              <div className="flex items-center gap-2 mb-1">
                                <Zap className="w-4 h-4 text-orange-600" />
                                <p className="text-xs font-bold text-orange-900">System</p>
                              </div>
                              <p className="text-lg font-bold text-orange-700">{student.analytics.justification.categories.systemMarked.count}</p>
                              <p className="text-xs text-orange-600">auto-marked</p>
                            </div>
                          )}

                          {/* Approved Leave */}
                          {student.analytics.justification.categories.approved.count > 0 && (
                            <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                              <div className="flex items-center gap-2 mb-1">
                                <FileCheck className="w-4 h-4 text-green-600" />
                                <p className="text-xs font-bold text-green-900">Approved</p>
                              </div>
                              <p className="text-lg font-bold text-green-700">{student.analytics.justification.categories.approved.count}</p>
                              <p className="text-xs text-green-600">with approval</p>
                            </div>
                          )}

                          {/* Total Justified */}
                          <div className="bg-indigo-50 rounded-lg p-3 border border-indigo-200">
                            <div className="flex items-center gap-2 mb-1">
                              <CheckSquare className="w-4 h-4 text-indigo-600" />
                              <p className="text-xs font-bold text-indigo-900">Total</p>
                            </div>
                            <p className="text-lg font-bold text-indigo-700">{student.analytics.justification.totalJustified}</p>
                            <p className="text-xs text-indigo-600">{student.analytics.justification.justifiedPercentage}% justified</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Exam Eligibility Status - Based on 75% rule */}
                    <div className="space-y-3 mt-4">
                      {student.analytics.attendancePercentage >= 75 ? (
                        <div className="bg-green-50 rounded-xl p-4 border-l-4 border-green-500">
                          <p className="text-sm font-bold text-green-900 mb-1">✓ Exam Eligible</p>
                          <p className="text-sm text-green-700">Student meets 75% attendance requirement</p>
                        </div>
                      ) : (
                        <>
                          <div className="bg-red-50 rounded-xl p-4 border-l-4 border-red-500">
                            <p className="text-sm font-bold text-red-900 mb-1">⛔ Exam Ineligible</p>
                            <p className="text-sm text-red-700">Attendance {student.analytics.attendancePercentage}% is below 75% requirement</p>
                          </div>

                          {/* Recommendation Section */}
                          {student.analytics.justification && student.analytics.justification.justificationScore >= 60 && student.analytics.attendancePercentage > 0 && (
                            <div className="bg-blue-50 rounded-xl p-4 border-2 border-blue-300 border-dashed">
                              <div className="flex items-start gap-3">
                                <div className="pt-0.5">
                                  <div className="w-6 h-6 rounded-full bg-blue-200 flex items-center justify-center flex-shrink-0">
                                    <span className="text-sm font-bold text-blue-700">💡</span>
                                  </div>
                                </div>
                                <div className="flex-1">
                                  <p className="text-sm font-bold text-blue-900 mb-1">Recommendation: May Be Considered</p>
                                  <p className="text-sm text-blue-700 mb-2">
                                    Despite below-cutoff attendance, this student has strong documented justifications:
                                  </p>
                                  <ul className="text-xs text-blue-700 space-y-1 ml-3">
                                    {student.analytics.justification.categories.medical.count > 0 && (
                                      <li>• {student.analytics.justification.categories.medical.count} medical absence{student.analytics.justification.categories.medical.count !== 1 ? 's' : ''}</li>
                                    )}
                                    {student.analytics.justification.categories.systemMarked.count > 0 && (
                                      <li>• {student.analytics.justification.categories.systemMarked.count} system-marked absence{student.analytics.justification.categories.systemMarked.count !== 1 ? 's' : ''} (technical issues)</li>
                                    )}
                                    {student.analytics.justification.categories.approved.count > 0 && (
                                      <li>• {student.analytics.justification.categories.approved.count} approved leave{student.analytics.justification.categories.approved.count !== 1 ? 's' : ''}</li>
                                    )}
                                  </ul>
                                  <p className="text-xs text-blue-700 mt-2 font-semibold">
                                    Justification Score: {student.analytics.justification.justificationScore}% | Effective Attendance: {student.analytics.justification.effectivePercentage}%
                                  </p>
                                  <p className="text-xs text-blue-600 mt-2 italic">
                                    ℹ️ Final decision rests with academic administration. This is an analytical recommendation only.
                                  </p>

                                  {/* Supporting Documents */}
                                  <div className="mt-3 pt-3 border-t border-blue-300">
                                    <p className="text-xs text-blue-700 font-bold mb-2">📎 Supporting Documents</p>
                                    <StudentDocumentViewer studentUid={student.uid} studentName={student.fullName} />
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </>
        )}
      </div>

      <ModernProgressBar
        isVisible={bulkProgress.isVisible}
        progress={bulkProgress.current}
        total={bulkProgress.total}
        title={bulkProgress.title}
        subtitle={bulkProgress.subtitle}
        onComplete={() => setBulkProgress(prev => ({ ...prev, isVisible: false }))}
      />
    </div>
  );
};

export default LowAttendanceSection;
