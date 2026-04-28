import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Search, Filter, Calendar, Clock, User, FileText,
  ChevronDown, Download, ZapOff, AlertCircle
} from 'lucide-react';
import { ref, query, orderByChild, onValue, get } from 'firebase/database';
import { db } from '../firebaseConfig';

const ActivityLogModal = ({ isOpen, onClose, teacherUid }) => {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [expandedActivity, setExpandedActivity] = useState(null);
  
  const [filters, setFilters] = useState({
    dateFrom: '',
    dateTo: '',
    activityType: 'all',
    status: 'all',
    userType: 'all',
    studentName: ''
  });

  useEffect(() => {
    if (!isOpen) return;
    loadActivities();
  }, [isOpen, teacherUid]);

  const loadActivities = async () => {
    setLoading(true);
    console.log('Starting activity loading...');
    try {
      const activitiesList = [];

      // Load activities from activities collection
      const activitiesRef = ref(db, 'activities');
      const activitiesSnapshot = await get(activitiesRef);
      console.log('Activities snapshot exists:', activitiesSnapshot.exists());

      if (activitiesSnapshot.exists()) {
        const activitiesData = activitiesSnapshot.val();
        console.log('Activities data loaded:', Object.keys(activitiesData).length, 'items');
        const activitiesFromCollection = Object.entries(activitiesData)
          .map(([id, data]) => ({
            id,
            ...data,
            source: 'activities'
          }));
        activitiesList.push(...activitiesFromCollection);
      }

      // Load attendance activities
      await loadAttendanceActivities(activitiesList);

    } catch (error) {
      console.error('Error loading activities:', error);
      setLoading(false);
    }
  };

  const loadAttendanceActivities = async (existingActivities) => {
    try {
      console.log('Loading attendance activities...');
      const attendanceRef = ref(db, 'attendance');
      const attendanceSnapshot = await get(attendanceRef);
      const attendanceActivities = [];

      console.log('Attendance snapshot exists:', attendanceSnapshot.exists());

      if (attendanceSnapshot.exists()) {
        const attendanceData = attendanceSnapshot.val();
        console.log('Attendance data loaded:', Object.keys(attendanceData).length, 'students');

        // Convert attendance records to activity format
        for (const [studentUid, studentRecords] of Object.entries(attendanceData)) {
          try {
            const recordsArray = Array.isArray(studentRecords)
              ? studentRecords
              : Object.values(studentRecords);

            console.log(`Processing student ${studentUid}: ${recordsArray.length} records`);

            // Get student name first
            const userSnapshot = await get(ref(db, `users/${studentUid}`));
            const studentName = userSnapshot.exists()
              ? (userSnapshot.val().fullName || userSnapshot.val().email || `Student ${studentUid}`)
              : `Student ${studentUid}`;

            recordsArray.forEach((record, index) => {
              // Create activity entry for each attendance record
              attendanceActivities.push({
                id: `${studentUid}_${record.timestamp}_${index}`,
                type: record.markedBy === 'system' ? 'system' : 'attendance',
                action: record.status === 'present' ? 'Marked Present' : 'Marked Absent',
                description: record.markedBy === 'system'
                  ? `Auto-marked as absent: ${record.reason || 'Period ended without attendance'}`
                  : `Manually marked attendance for ${record.subject || 'class'}`,
                timestamp: record.timestamp,
                status: record.status,
                studentName: studentName,
                subject: record.subject,
                classId: record.sessionId,
                location: record.location,
                markedBy: record.markedBy,
                isSystemGenerated: record.markedBy === 'system',
                source: 'attendance'
              });
            });
          } catch (error) {
            console.error(`Error processing attendance for student ${studentUid}:`, error);
          }
        }
      } else {
        console.log('No attendance data found');
      }

      console.log('Total attendance activities created:', attendanceActivities.length);
      console.log('Total existing activities:', existingActivities.length);

      // Merge and sort all activities
      const allActivities = [...existingActivities, ...attendanceActivities]
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      console.log('Total activities after merge:', allActivities.length);
      setActivities(allActivities);
      setLoading(false);

    } catch (error) {
      console.error('Error loading attendance activities:', error);
      setLoading(false);
    }
  };

  const filteredActivities = useMemo(() => {
    let result = [...activities];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(activity =>
        (activity.action?.toLowerCase().includes(query)) ||
        (activity.description?.toLowerCase().includes(query)) ||
        (activity.studentName?.toLowerCase().includes(query)) ||
        (activity.userName?.toLowerCase().includes(query)) ||
        (activity.teacherName?.toLowerCase().includes(query)) ||
        (activity.subject?.toLowerCase().includes(query)) ||
        (activity.classId?.toLowerCase().includes(query)) ||
        (activity.userEmail?.toLowerCase().includes(query))
      );
    }

    if (filters.dateFrom) {
      const dateFrom = new Date(filters.dateFrom);
      result = result.filter(activity => 
        new Date(activity.timestamp) >= dateFrom
      );
    }

    if (filters.dateTo) {
      const dateTo = new Date(filters.dateTo);
      dateTo.setHours(23, 59, 59, 999);
      result = result.filter(activity => 
        new Date(activity.timestamp) <= dateTo
      );
    }

    if (filters.activityType !== 'all') {
      result = result.filter(activity => activity.type === filters.activityType);
    }

    if (filters.status !== 'all') {
      result = result.filter(activity => activity.status === filters.status);
    }

    if (filters.userType !== 'all') {
      result = result.filter(activity => activity.userType === filters.userType);
    }

    if (filters.studentName.trim()) {
      result = result.filter(activity =>
        activity.studentName?.toLowerCase().includes(filters.studentName.toLowerCase())
      );
    }

    return result;
  }, [activities, searchQuery, filters]);

  const getActivityIcon = (type) => {
    const icons = {
      'attendance': '✓',
      'attendance_session': '📋',
      'profile_update': '👤',
      'authentication': '🔐',
      'student_management': '➕',
      'location_access': '📍',
      'biometric': '🔍',
      'system': '⚙️'
    };
    return icons[type] || '•';
  };

  const getActivityColor = (type) => {
    const colors = {
      'attendance': 'bg-green-50 border-green-200',
      'attendance_session': 'bg-blue-50 border-blue-200',
      'profile_update': 'bg-purple-50 border-purple-200',
      'authentication': 'bg-indigo-50 border-indigo-200',
      'student_management': 'bg-cyan-50 border-cyan-200',
      'location_access': 'bg-yellow-50 border-yellow-200',
      'biometric': 'bg-pink-50 border-pink-200',
      'system': 'bg-gray-50 border-gray-200'
    };
    return colors[type] || 'bg-gray-50 border-gray-200';
  };

  const getStatusBadgeColor = (status) => {
    if (status === 'present') return 'bg-green-100 text-green-800';
    if (status === 'absent') return 'bg-red-100 text-red-800';
    if (status === 'true') return 'bg-green-100 text-green-800';
    if (status === 'false') return 'bg-red-100 text-red-800';
    return 'bg-gray-100 text-gray-800';
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    return {
      date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      time: date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };
  };

  const exportActivities = () => {
    const csvContent = [
      ['Timestamp', 'Type', 'Action', 'Description', 'Student/User', 'Details'].join(','),
      ...filteredActivities.map(activity => [
        activity.timestamp,
        activity.type,
        activity.action || '',
        activity.description || '',
        activity.studentName || activity.userName || activity.userEmail || '',
        (activity.subject ? `Subject: ${activity.subject}` : '') + 
        (activity.classId ? ` | Class: ${activity.classId}` : '')
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `activity_log_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const clearFilters = () => {
    setSearchQuery('');
    setFilters({
      dateFrom: '',
      dateTo: '',
      activityType: 'all',
      status: 'all',
      userType: 'all',
      studentName: ''
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">Activity Log</h2>
            <p className="text-indigo-100 text-sm mt-1">Total activities: {filteredActivities.length}</p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:bg-indigo-700 p-2 rounded-lg transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Search and Filter Bar */}
        <div className="border-b border-gray-200 px-6 py-4 space-y-4 bg-gray-50">
          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name, email, subject, action, description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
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

          {/* Filter Toggle and Export */}
          <div className="flex gap-2">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg border transition-all ${
                showFilters
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'
              }`}
            >
              <Filter className="w-4 h-4" />
              <span>Filters</span>
            </button>
            <button
              onClick={exportActivities}
              className="flex items-center space-x-2 px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 transition-all"
            >
              <Download className="w-4 h-4" />
              <span>Export</span>
            </button>
          </div>

          {/* Filter Panel */}
          {showFilters && (
            <div className="border-t border-gray-200 pt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in">
              {/* Date From */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date From</label>
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              {/* Date To */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date To</label>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              {/* Activity Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Activity Type</label>
                <select
                  value={filters.activityType}
                  onChange={(e) => setFilters({ ...filters, activityType: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  <option value="all">All Types</option>
                  <option value="attendance">Attendance</option>
                  <option value="attendance_session">Attendance Session</option>
                  <option value="authentication">Authentication</option>
                  <option value="profile_update">Profile Update</option>
                  <option value="student_management">Student Management</option>
                  <option value="location_access">Location Access</option>
                  <option value="biometric">Biometric</option>
                  <option value="system">System</option>
                </select>
              </div>

              {/* Student Name Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Student Name</label>
                <input
                  type="text"
                  placeholder="Search student name..."
                  value={filters.studentName}
                  onChange={(e) => setFilters({ ...filters, studentName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              {/* Status Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                <select
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  <option value="all">All Status</option>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                </select>
              </div>

              {/* User Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">User Type</label>
                <select
                  value={filters.userType}
                  onChange={(e) => setFilters({ ...filters, userType: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  <option value="all">All User Types</option>
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              {/* Clear Filters */}
              <div className="flex items-end">
                <button
                  onClick={clearFilters}
                  className="w-full px-4 py-2 bg-red-50 text-red-700 rounded-lg hover:bg-red-100 transition-colors font-medium"
                >
                  Clear Filters
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Activities List */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-3"></div>
              <span className="text-gray-600">Loading activities...</span>
            </div>
          ) : filteredActivities.length === 0 ? (
            <div className="text-center py-8">
              <ZapOff className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600 font-medium">No activities found</p>
              <p className="text-sm text-gray-500 mt-1">Try adjusting your filters or search query</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredActivities.map((activity) => {
                const { date, time } = formatTimestamp(activity.timestamp);
                const isExpanded = expandedActivity === activity.id;
                
                return (
                  <div
                    key={activity.id}
                    className={`border border-gray-200 rounded-lg overflow-hidden transition-all ${getActivityColor(activity.type)}`}
                  >
                    <button
                      onClick={() => setExpandedActivity(isExpanded ? null : activity.id)}
                      className="w-full text-left p-4 hover:bg-opacity-75 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-3 flex-1">
                          <span className="text-2xl">{getActivityIcon(activity.type)}</span>
                          <div className="flex-1">
                            <div className="flex items-center space-x-2">
                              <p className="font-semibold text-gray-900">{activity.action}</p>
                              {activity.status && (
                                <span className={`text-xs px-2 py-1 rounded-full ${getStatusBadgeColor(activity.status)}`}>
                                  {activity.status}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-gray-600 mt-1">{activity.description}</p>
                            <div className="flex items-center space-x-4 mt-2 text-xs text-gray-500">
                              <div className="flex items-center space-x-1">
                                <Calendar className="w-3 h-3" />
                                <span>{date}</span>
                              </div>
                              <div className="flex items-center space-x-1">
                                <Clock className="w-3 h-3" />
                                <span>{time}</span>
                              </div>
                              {activity.studentName && (
                                <div className="flex items-center space-x-1">
                                  <User className="w-3 h-3" />
                                  <span>{activity.studentName}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-5 h-5 text-gray-500 transition-transform ${isExpanded ? 'transform rotate-180' : ''}`}
                        />
                      </div>
                    </button>

                    {/* Expanded Details */}
                    {isExpanded && (
                      <div className="border-t border-gray-200 border-opacity-50 px-4 py-3 bg-opacity-50 space-y-2">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                          {activity.studentName && (
                            <div>
                              <span className="font-medium text-gray-700">Student:</span>
                              <p className="text-gray-600">{activity.studentName}</p>
                            </div>
                          )}
                          {activity.teacherName && (
                            <div>
                              <span className="font-medium text-gray-700">Teacher:</span>
                              <p className="text-gray-600">{activity.teacherName}</p>
                            </div>
                          )}
                          {activity.subject && (
                            <div>
                              <span className="font-medium text-gray-700">Subject:</span>
                              <p className="text-gray-600">{activity.subject}</p>
                            </div>
                          )}
                          {activity.classId && (
                            <div>
                              <span className="font-medium text-gray-700">Class ID:</span>
                              <p className="text-gray-600">{activity.classId}</p>
                            </div>
                          )}
                          {activity.location && (
                            <div>
                              <span className="font-medium text-gray-700">Location:</span>
                              <p className="text-gray-600">{activity.location}</p>
                            </div>
                          )}
                          {activity.authMethod && (
                            <div>
                              <span className="font-medium text-gray-700">Auth Method:</span>
                              <p className="text-gray-600">{activity.authMethod}</p>
                            </div>
                          )}
                          {activity.biometricType && (
                            <div>
                              <span className="font-medium text-gray-700">Biometric Type:</span>
                              <p className="text-gray-600">{activity.biometricType}</p>
                            </div>
                          )}
                          <div>
                            <span className="font-medium text-gray-700">Type:</span>
                            <p className="text-gray-600 capitalize">{activity.type}</p>
                          </div>
                        </div>
                        {activity.changes && (
                          <div className="border-t border-gray-200 border-opacity-50 pt-2 mt-2">
                            <span className="font-medium text-gray-700">Changes:</span>
                            <pre className="text-xs bg-gray-100 p-2 rounded mt-1 overflow-auto max-h-32">
                              {JSON.stringify(activity.changes, null, 2)}
                            </pre>
                          </div>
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
  );
};

export default ActivityLogModal;
