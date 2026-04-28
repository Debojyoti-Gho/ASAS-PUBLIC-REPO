import React, { useState, useEffect } from 'react';
import { ref, get, update, remove, onValue, push, query, orderByChild, equalTo } from 'firebase/database';
import { auth, db } from '../firebaseConfig';
import { User, Clock, MapPin, CheckCircle, XCircle, AlertCircle, Search, Filter, ChevronDown, ChevronUp, Send, Calendar, X } from 'lucide-react';

const StudentPassManagement = () => {
  const [passRequests, setPassRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [activeTab, setActiveTab] = useState('pending');
  const [showDetails, setShowDetails] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({
    department: '',
    section: '',
    reason: ''
  });
  const [showFilters, setShowFilters] = useState(false);
  const [processingRequest, setProcessingRequest] = useState(null);
  const [teacherNotes, setTeacherNotes] = useState({});
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [sections, setSections] = useState([]);

  // Fetch pass requests
  useEffect(() => {
    const fetchPassRequests = async () => {
      try {
        setLoading(true);
        setError(null);

        // Fetch pending requests
        const pendingRef = ref(db, 'teacherPassRequests/pending');
        const approvedRef = ref(db, 'teacherPassRequests/approved');
        const rejectedRef = ref(db, 'teacherPassRequests/rejected');
        const expiredRef = ref(db, 'teacherPassRequests/expired');

        const [pendingSnap, approvedSnap, rejectedSnap, expiredSnap] = await Promise.all([
          get(pendingRef),
          get(approvedRef),
          get(rejectedRef),
          get(expiredRef)
        ]);

        const requests = [];

        // Process pending requests
        if (pendingSnap.exists()) {
          Object.entries(pendingSnap.val()).forEach(([id, data]) => {
            requests.push({
              id,
              ...data,
              status: 'pending',
              requestType: 'pending'
            });
          });
        }

        // Process approved requests
        if (approvedSnap.exists()) {
          Object.entries(approvedSnap.val()).forEach(([id, data]) => {
            requests.push({
              id,
              ...data,
              status: 'approved',
              requestType: 'approved'
            });
          });
        }

        // Process rejected requests
        if (rejectedSnap.exists()) {
          Object.entries(rejectedSnap.val()).forEach(([id, data]) => {
            requests.push({
              id,
              ...data,
              status: 'rejected',
              requestType: 'rejected'
            });
          });
        }

        // Process expired requests
        if (expiredSnap.exists()) {
          Object.entries(expiredSnap.val()).forEach(([id, data]) => {
            requests.push({
              id,
              ...data,
              status: 'expired',
              requestType: 'expired'
            });
          });
        }

        // Sort by timestamp (newest first)
        requests.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        setPassRequests(requests);

        // Extract unique departments and sections for filters
        const uniqueDepartments = [...new Set(requests.map(r => r.studentDepartment).filter(Boolean))];
        const uniqueSections = [...new Set(requests.map(r => r.studentSection).filter(Boolean))];

        setDepartments(uniqueDepartments);
        setSections(uniqueSections);

      } catch (error) {
        console.error('Error fetching pass requests:', error);
        setError('Failed to load pass requests. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchPassRequests();

    // Set up real-time listeners for all statuses
    const unsubscribers = [];
    const statuses = ['pending', 'approved', 'rejected', 'expired'];
    
    statuses.forEach(status => {
      const statusRef = ref(db, `teacherPassRequests/${status}`);
      const unsubscribe = onValue(statusRef, (snapshot) => {
        if (snapshot.exists()) {
          const statusRequests = Object.entries(snapshot.val()).map(([id, data]) => ({
            id,
            ...data,
            status: status,
            requestType: status
          }));

          setPassRequests(prev => {
            // Remove any existing requests with this status
            const filtered = prev.filter(r => r.status !== status);
            // Add new requests with this status
            const combined = [...filtered, ...statusRequests];
            // Sort by timestamp
            combined.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
            return combined;
          });
        } else {
          // If snapshot doesn't exist, remove all requests with this status
          setPassRequests(prev => prev.filter(r => r.status !== status));
        }
      });
      unsubscribers.push(unsubscribe);
    });

    return () => unsubscribers.forEach(unsub => unsub());
  }, []);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
  };

  const handleAction = async (request, action) => {
    if (!auth.currentUser) {
      setError('You must be logged in to perform this action');
      return;
    }

    setProcessingRequest(request.id);
    setError(null);
    setSuccess(null);

    try {
      const requestData = {
        teacherId: auth.currentUser.uid,
        teacherName: auth.currentUser.displayName || auth.currentUser.email,
        actionTimestamp: new Date().toISOString(),
        teacherNotes: teacherNotes[request.id] || ''
      };

      // Remove from current status
      const currentRef = ref(db, `teacherPassRequests/${request.requestType}/${request.id}`);
      await remove(currentRef);

      // Add to new status
      const newRef = ref(db, `teacherPassRequests/${action}`);
      const newRequestRef = await push(newRef, {
        ...request,
        status: action,
        requestType: action,
        ...requestData
      });

      // Update student's request status
      const studentRequestRef = ref(db, `studentPassRequests/${request.studentId}/${request.requestId}`);
      await update(studentRequestRef, {
        status: action,
        teacherAction: action,
        teacherId: auth.currentUser.uid,
        teacherName: auth.currentUser.displayName || auth.currentUser.email,
        teacherNotes: teacherNotes[request.id] || '',
        actionTimestamp: new Date().toISOString()
      });

      // Update local state
      setPassRequests(prev => prev.map(r =>
        r.id === request.id ? {
          ...r,
          status: action,
          requestType: action,
          ...requestData
        } : r
      ));

      setSuccess(`Request ${action} successfully!`);

      // Clear teacher notes for this request
      setTeacherNotes(prev => {
        const newNotes = {...prev};
        delete newNotes[request.id];
        return newNotes;
      });

    } catch (error) {
      console.error(`Error ${action} request:`, error);
      setError(`Failed to ${action} request. Please try again.`);
    } finally {
      setProcessingRequest(null);
    }
  };

  const handleClaimAttendance = async (request) => {
    if (!auth.currentUser) {
      setError('You must be logged in to perform this action');
      return;
    }

    setProcessingRequest(request.id);
    setError(null);
    setSuccess(null);

    try {
      // Get period details from the request
      const subject = request.periodDetails?.subject || request.subject || 'Unknown Subject';
      const time = request.periodDetails?.time || 'Unknown Period';
      const location = request.periodDetails?.location || request.destination || 'Unknown Location';
      const teacher = request.periodDetails?.teacher || 'Unknown Teacher';
      const timestamp = new Date().toISOString();

      // Generate sessionId similar to StudentDashboard
      const getLocalDateString = (date = null) => {
        const d = date ? new Date(date) : new Date();
        return d.toISOString().split('T')[0];
      };
      const dateStr = getLocalDateString(request.timestamp);
      const sessionIdentifier = `${subject}_${time}_${location}_${dateStr}`;

      // Create attendance record with all period information
      const attendanceData = {
        sessionId: sessionIdentifier,
        subject,
        status: 'present',
        timestamp,
        location,
        roomNumber: location,
        markedAt: new Date().getTime(),
        period: time,
        periodNumber: request.periodDetails?.periodNumber || request.periodNumber || 'N/A',
        teacherUid: '',
        teacherName: teacher,
        reason: 'Claimed from approved pass',
        markedBy: 'pass_claim',
        requestId: request.requestId,
        passApprovedTime: request.actionTimestamp
      };

      // Check for existing attendance record for this period
      const attendanceRef = ref(db, `attendance/${request.studentId}`);
      const attendanceSnap = await get(attendanceRef);
      let recordKey = null;
      let recordExists = false;

      if (attendanceSnap.exists()) {
        const attendanceRecords = attendanceSnap.val();
        
        // Find existing record by sessionId or period details
        for (const [key, record] of Object.entries(attendanceRecords)) {
          // Check by sessionId first
          if (record.sessionId === sessionIdentifier) {
            recordKey = key;
            recordExists = true;
            console.log('Found existing record with matching sessionId:', key);
            break;
          }
          
          // Fallback: check by subject, period, location, and date
          const recordDateString = getLocalDateString(new Date(record.timestamp));
          const subjectMatch = record.subject === subject;
          const periodMatch = record.period === time;
          const locationMatch = (record.location === location) || (record.roomNumber === location);
          const dateMatch = recordDateString === dateStr;
          
          if (subjectMatch && periodMatch && locationMatch && dateMatch) {
            recordKey = key;
            recordExists = true;
            console.log('Found existing record with matching period details:', key);
            break;
          }
        }
      }

      // Add or update attendance record
      if (recordExists && recordKey) {
        // Update existing record
        console.log('Updating existing attendance record:', recordKey);
        await update(attendanceRef, {
          [recordKey]: attendanceData
        });
      } else {
        // Create new record
        console.log('Creating new attendance record');
        await push(attendanceRef, attendanceData);
      }

      // Update the request to mark attendance as claimed
      const studentRequestRef = ref(db, `studentPassRequests/${request.studentId}/${request.requestId}`);
      await update(studentRequestRef, {
        attendanceClaimed: true,
        attendanceClaimedBy: auth.currentUser.uid,
        attendanceClaimedAt: new Date().toISOString(),
        attendanceClaimedName: auth.currentUser.displayName || auth.currentUser.email
      });

      // Also update in teacher's records if it's in approved status
      if (request.status === 'approved') {
        const approvedRef = ref(db, `teacherPassRequests/approved`);
        const snapshot = await get(approvedRef);
        if (snapshot.exists()) {
          const allRequests = snapshot.val();
          for (const [key, req] of Object.entries(allRequests)) {
            if (req.requestId === request.requestId && req.studentId === request.studentId) {
              const updateRef = ref(db, `teacherPassRequests/approved/${key}`);
              await update(updateRef, {
                attendanceClaimed: true,
                attendanceClaimedBy: auth.currentUser.uid,
                attendanceClaimedAt: new Date().toISOString(),
                attendanceClaimedName: auth.currentUser.displayName || auth.currentUser.email
              });
              break;
            }
          }
        }
      }

      // Update local state
      setPassRequests(prev => prev.map(r =>
        r.id === request.id ? {
          ...r,
          attendanceClaimed: true,
          attendanceClaimedBy: auth.currentUser.uid,
          attendanceClaimedAt: new Date().toISOString(),
          attendanceClaimedName: auth.currentUser.displayName || auth.currentUser.email
        } : r
      ));

      setSuccess('Attendance marked and claimed successfully!');

    } catch (error) {
      console.error('Error claiming attendance:', error);
      setError(`Failed to claim attendance: ${error.message}`);
    } finally {
      setProcessingRequest(null);
    }
  };

  // Check and auto-expire requests
  const checkAndExpireRequests = async () => {
    const now = new Date();
    const statuses = ['pending', 'approved', 'rejected'];
    
    // Fetch all requests from each status folder directly from DB
    for (const status of statuses) {
      try {
        const statusRef = ref(db, `teacherPassRequests/${status}`);
        const statusSnap = await get(statusRef);
        
        if (!statusSnap.exists()) continue;
        
        const requests = statusSnap.val();
        
        for (const [recordId, request] of Object.entries(requests)) {
          // Check if request has expired
          if (request.expiresAt) {
            const expirationTime = new Date(request.expiresAt);
            if (now > expirationTime) {
              try {
                console.log(`Attempting to expire request ${recordId} from ${status}`);
                
                // Check if already in expired folder
                const expiredRef = ref(db, `teacherPassRequests/expired`);
                const expiredSnap = await get(expiredRef);
                let alreadyExpired = false;
                
                if (expiredSnap.exists()) {
                  const expiredRequests = expiredSnap.val();
                  alreadyExpired = Object.values(expiredRequests).some(
                    req => req.requestId === request.requestId && req.studentId === request.studentId
                  );
                }

                if (!alreadyExpired) {
                  // Delete from current status folder
                  await remove(ref(db, `teacherPassRequests/${status}/${recordId}`)).catch(() => {
                    console.log(`Could not remove from ${status}/${recordId}`);
                  });

                  // Add to expired folder
                  await push(expiredRef, {
                    ...request,
                    status: 'expired',
                    requestType: 'expired',
                    expiredAt: new Date().toISOString()
                  });

                  // Update in student's records
                  const studentRequestRef = ref(db, `studentPassRequests/${request.studentId}/${request.requestId}`);
                  await update(studentRequestRef, {
                    status: 'expired',
                    requestType: 'expired',
                    expiredAt: new Date().toISOString()
                  });

                  console.log(`✅ Request ${recordId} moved to expired`);
                } else {
                  console.log(`⏭️ Request ${recordId} already expired`);
                }
              } catch (error) {
                console.error(`Error expiring ${recordId}:`, error);
              }
            }
          }
        }
      } catch (error) {
        console.error(`Error checking ${status} folder:`, error);
      }
    }
  };

  // Cleanup duplicate expired records and old records (6 months old)
  const cleanupOldRecords = async () => {
    try {
      const now = new Date();
      const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
      
      console.log('Running cleanup for records older than:', sixMonthsAgo.toISOString());
      
      // First, clean up duplicates in expired folder
      const expiredRef = ref(db, 'teacherPassRequests/expired');
      const expiredSnap = await get(expiredRef);
      
      if (expiredSnap.exists()) {
        const expiredRequests = expiredSnap.val();
        const seen = new Set();
        const duplicates = [];
        
        // Find duplicates (same studentId + requestId combo)
        for (const [key, req] of Object.entries(expiredRequests)) {
          const key_str = `${req.studentId}_${req.requestId}`;
          if (seen.has(key_str)) {
            duplicates.push(key); // Mark for deletion
          } else {
            seen.add(key_str);
          }
        }
        
        // Delete duplicate records
        for (const dupKey of duplicates) {
          try {
            await remove(ref(db, `teacherPassRequests/expired/${dupKey}`));
            console.log(`🗑️ Deleted duplicate expired record: ${dupKey}`);
          } catch (error) {
            console.error(`Error deleting duplicate ${dupKey}:`, error);
          }
        }
      }
      
      // Clean up records older than 6 months
      for (const request of passRequests) {
        try {
          const requestDate = new Date(request.timestamp);
          
          if (requestDate < sixMonthsAgo) {
            console.log(`Deleting old request: ${request.id} (Date: ${requestDate.toISOString()})`);
            
            // Delete from teacher's records
            const teacherRef = ref(db, `teacherPassRequests/${request.requestType}/${request.id}`);
            await remove(teacherRef).catch(() => {
              // Ignore if doesn't exist
            });
            
            // Delete from student's records
            const studentRef = ref(db, `studentPassRequests/${request.studentId}/${request.requestId}`);
            await remove(studentRef).catch(() => {
              // Ignore if doesn't exist
            });
            
            console.log(`Successfully deleted old request: ${request.id}`);
          }
        } catch (error) {
          console.error(`Error deleting old record ${request.id}:`, error);
        }
      }
    } catch (error) {
      console.error('Error in cleanup:', error);
    }
  };

  // Check for expirations and cleanup old records on initial load only
  useEffect(() => {
    // Run cleanup immediately on mount to fix any duplicates/expired in wrong folders
    console.log('🔧 Running emergency expiration check and cleanup on mount...');
    checkAndExpireRequests().then(() => {
      return cleanupOldRecords();
    }).then(() => {
      console.log('✅ Emergency cleanup completed');
    });
    
    // Set intervals for periodic checks, but don't depend on passRequests to avoid duplicate processing
    const cleanupInterval = setInterval(async () => {
      console.log('⏰ Running scheduled expiration check and cleanup...');
      await checkAndExpireRequests();
      await cleanupOldRecords();
    }, 3600000); // Check every hour
    
    return () => {
      clearInterval(cleanupInterval);
    };
  }, []); // Empty dependency array - run only once on mount
  
  // Filter out any requests that shouldn't be in their current status
  const validateAndFilterRequests = (requests, tabToCheck = null) => {
    const tab = tabToCheck || activeTab;
    return requests.filter(request => {
      // If it's marked as expired, only show it in expired tab
      if (request.status === 'expired') {
        return tab === 'expired' || tab === 'all';
      }
      
      // If request has expiresAt and it's past expiration, it shouldn't be here
      if (request.expiresAt) {
        const now = new Date();
        const expirationTime = new Date(request.expiresAt);
        if (now > expirationTime) {
          console.warn(`Found expired request ${request.id} in ${request.requestType} tab, filtering out`);
          return false;
        }
      }
      
      return true;
    });
  };

  const toggleDetails = (requestId) => {
    setShowDetails(prev => ({
      ...prev,
      [requestId]: !prev[requestId]
    }));
  };

  const handleTeacherNotesChange = (requestId, value) => {
    setTeacherNotes(prev => ({
      ...prev,
      [requestId]: value
    }));
  };

  const filteredRequests = validateAndFilterRequests(passRequests).filter(request => {
    // Filter by tab
    if (activeTab !== 'all' && request.status !== activeTab) {
      return false;
    }

    // Filter by search query
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      request.studentName.toLowerCase().includes(query) ||
      request.studentEmail.toLowerCase().includes(query) ||
      request.studentEnrollment.toLowerCase().includes(query) ||
      request.destination.toLowerCase().includes(query) ||
      request.purpose.toLowerCase().includes(query) ||
      request.reason.toLowerCase().includes(query);

    if (!matchesSearch) {
      return false;
    }

    // Filter by department
    if (filters.department && request.studentDepartment !== filters.department) {
      return false;
    }

    // Filter by section
    if (filters.section && request.studentSection !== filters.section) {
      return false;
    }

    // Filter by reason
    if (filters.reason && request.reason !== filters.reason) {
      return false;
    }

    return true;
  });

  const clearFilters = () => {
    setFilters({
      department: '',
      section: '',
      reason: ''
    });
    setSearchQuery('');
  };

  const hasActiveFilters = () => {
    return searchQuery !== '' ||
           filters.department !== '' ||
           filters.section !== '' ||
           filters.reason !== '';
  };

  const getStatusColor = (status) => {
    const colors = {
      pending: 'bg-yellow-100 text-yellow-800',
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
      expired: 'bg-gray-100 text-gray-800'
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6 w-full max-w-full overflow-hidden box-border" style={{maxWidth: '100vw', width: '100%', boxSizing: 'border-box'}}>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-bold text-gray-900 flex items-center">
          <User className="w-5 h-5 mr-2 text-indigo-600" />
          Student Pass Management
        </h2>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="flex overflow-x-auto gap-1 md:gap-2 pb-1">
          {['all', 'pending', 'approved', 'rejected', 'expired'].map((tab) => (
            <button
              key={tab}
              onClick={() => handleTabChange(tab)}
              className={`py-2 px-2 md:px-3 border-b-2 font-medium text-xs md:text-sm transition-colors whitespace-nowrap flex-shrink-0 ${
                activeTab === tab
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {(tab || "").charAt(0).toUpperCase() + (tab || "").slice(1)}
              <span className="ml-1 text-xs">({validateAndFilterRequests(passRequests, tab).filter(r => tab === 'all' || r.status === tab).length})</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Search and Filter Bar */}
      <div className="bg-gray-50 rounded-lg p-3 sm:p-4 mb-6 border border-gray-200 w-full overflow-hidden" style={{maxWidth: '100%'}}>
        <div className="flex flex-col gap-3 sm:gap-4">
          <div className="flex-1 relative min-w-0">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by student name, email, enrollment, destination, or purpose..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all text-sm"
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

          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center justify-center space-x-2 px-3 sm:px-4 py-2 rounded-lg border transition-all text-sm ${
                showFilters
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              <Filter className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="font-medium">Filters</span>
              {hasActiveFilters() && (
                <span className="bg-indigo-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  !
                </span>
              )}
            </button>

            {hasActiveFilters() && (
              <button
                onClick={clearFilters}
                className="flex items-center justify-center space-x-2 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors px-3 py-2"
              >
                <X className="w-4 h-4" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>

          {/* Filter Panel */}
          {showFilters && (
            <div className="border-t border-gray-200 pt-3 sm:pt-4 mt-3 sm:mt-4 animate-fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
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

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Section
                  </label>
                  <select
                    value={filters.section}
                    onChange={(e) => setFilters({...filters, section: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  >
                    <option value="">All Sections</option>
                    {sections.map(sec => (
                      <option key={sec} value={sec}>{sec}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Reason
                  </label>
                  <select
                    value={filters.reason}
                    onChange={(e) => setFilters({...filters, reason: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  >
                    <option value="">All Reasons</option>
                    <option value="medical">Medical Appointment</option>
                    <option value="personal">Personal Emergency</option>
                    <option value="academic">Academic Activity</option>
                    <option value="family">Family Matter</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 rounded-lg border border-red-200 flex items-center">
          <AlertCircle className="w-5 h-5 text-red-600 mr-2" />
          <span className="text-sm text-red-700">{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-green-50 rounded-lg border border-green-200 flex items-center">
          <CheckCircle className="w-5 h-5 text-green-600 mr-2" />
          <span className="text-sm text-green-700">{success}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-2"></div>
          <span className="text-sm text-gray-500">Loading pass requests...</span>
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="text-center py-8">
          <User className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-gray-500">No pass requests found</p>
          <p className="text-xs text-gray-400 mt-1">
            {activeTab === 'pending'
              ? 'No pending pass requests at the moment'
              : `No ${activeTab} pass requests found`}
          </p>
        </div>
      ) : (
        <div className="space-y-4 w-full">
          {filteredRequests.map((request) => (
            <div
              key={request.id}
              onClick={() => setSelectedRequest(request)}
              className="p-4 bg-white rounded-lg border border-gray-200 shadow-sm hover:shadow-md cursor-pointer transition-all hover:border-indigo-300"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center space-x-2 flex-1 min-w-0">
                  <div className="w-8 h-8 bg-gradient-to-br from-indigo-400 to-indigo-600 rounded-full flex items-center justify-center shadow-sm">
                    <span className="text-sm font-bold text-white">
                      {request.studentName ? request.studentName.charAt(0).toUpperCase() : 'S'}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900 truncate">{request.studentName}</p>
                    <p className="text-xs text-gray-500 truncate">{request.studentDepartment}</p>
                  </div>
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ml-2 ${getStatusColor(request.status)}`}>
                  {request.status.toUpperCase()}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-start space-x-2">
                  <MapPin className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                  <span className="text-sm text-gray-600 truncate">{request.destination}</span>
                </div>
                <div className="flex items-start space-x-2">
                  <Calendar className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                  <span className="text-sm text-gray-600">{request.returnTime}</span>
                </div>
                {request.duration && (
                  <div className="flex items-start space-x-2">
                    <Clock className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                    <span className="text-sm text-gray-600">{request.duration}</span>
                  </div>
                )}
              </div>

              {request.attendanceClaimed && (
                <div className="mt-3 p-2 bg-green-50 rounded border border-green-100 flex items-center space-x-1">
                  <CheckCircle className="w-4 h-4 text-green-600" />
                  <span className="text-xs text-green-700">Attendance Claimed</span>
                </div>
              )}

              <p className="mt-3 text-xs text-gray-500">Click to view details</p>
            </div>
          ))}
        </div>
      )}

      {selectedRequest && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-gradient-to-r from-indigo-500 to-indigo-600 px-6 py-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white flex items-center space-x-2">
                <User className="w-5 h-5" />
                <span>{selectedRequest.studentName}</span>
              </h2>
              <button
                onClick={() => setSelectedRequest(null)}
                className="text-white hover:bg-indigo-700 p-1 rounded transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Student Email</p>
                  <p className="text-sm text-gray-900 break-all">{selectedRequest.studentEmail}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Enrollment</p>
                  <p className="text-sm text-gray-900">{selectedRequest.studentEnrollment}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Department</p>
                  <p className="text-sm text-gray-900">{selectedRequest.studentDepartment}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Section</p>
                  <p className="text-sm text-gray-900">{selectedRequest.studentSection}</p>
                </div>
              </div>

              <div className="border-t pt-4">
                <h3 className="font-semibold text-gray-900 mb-4">Pass Details</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Destination</p>
                    <p className="text-sm text-gray-900">{selectedRequest.destination}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Return Time</p>
                    <p className="text-sm text-gray-900">{selectedRequest.returnTime}</p>
                  </div>
                  {selectedRequest.duration && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Duration</p>
                      <p className="text-sm text-gray-900">{selectedRequest.duration}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Reason</p>
                    <p className="text-sm text-gray-900 capitalize">{selectedRequest.reason}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-xs font-medium text-gray-500 mb-1">Purpose</p>
                    <p className="text-sm text-gray-900">{selectedRequest.purpose}</p>
                  </div>
                </div>
              </div>

              {selectedRequest.additionalNotes && (
                <div className="border-t pt-4">
                  <p className="text-xs font-medium text-gray-500 mb-2">Additional Notes</p>
                  <p className="text-sm text-gray-900 p-3 bg-gray-50 rounded">{selectedRequest.additionalNotes}</p>
                </div>
              )}

              {selectedRequest.teacherNotes && (
                <div className="border-t pt-4">
                  <p className="text-xs font-medium text-indigo-600 mb-2">Teacher Notes</p>
                  <p className="text-sm text-indigo-900 p-3 bg-indigo-50 rounded">{selectedRequest.teacherNotes}</p>
                </div>
              )}

              <div className="border-t pt-4">
                <h3 className="font-semibold text-gray-900 mb-4">Timestamps</h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Request Date</p>
                    <p className="text-gray-900">{new Date(selectedRequest.timestamp).toLocaleString()}</p>
                  </div>
                  {selectedRequest.actionTimestamp && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Action Time</p>
                      <p className="text-gray-900">{new Date(selectedRequest.actionTimestamp).toLocaleString()}</p>
                    </div>
                  )}
                  {selectedRequest.attendanceClaimedAt && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Attendance Claimed</p>
                      <p className="text-gray-900">{new Date(selectedRequest.attendanceClaimedAt).toLocaleString()}</p>
                    </div>
                  )}
                </div>
              </div>

              {selectedRequest.status === 'pending' && (
                <div className="border-t pt-4">
                  <textarea
                    placeholder="Add teacher notes..."
                    value={teacherNotes[selectedRequest.id] || ''}
                    onChange={(e) => handleTeacherNotesChange(selectedRequest.id, e.target.value)}
                    className="w-full p-3 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    rows="3"
                  />
                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={() => {
                        handleAction(selectedRequest, 'approved');
                        setSelectedRequest(null);
                      }}
                      disabled={processingRequest === selectedRequest.id}
                      className="flex items-center justify-center space-x-1 flex-1 px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {processingRequest === selectedRequest.id ? (
                        <div className="w-4 h-4 border border-white border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <CheckCircle className="w-4 h-4" />
                      )}
                      <span>Approve</span>
                    </button>
                    <button
                      onClick={() => {
                        handleAction(selectedRequest, 'rejected');
                        setSelectedRequest(null);
                      }}
                      disabled={processingRequest === selectedRequest.id}
                      className="flex items-center justify-center space-x-1 flex-1 px-4 py-2 bg-red-600 text-white hover:bg-red-700 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {processingRequest === selectedRequest.id ? (
                        <div className="w-4 h-4 border border-white border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <XCircle className="w-4 h-4" />
                      )}
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              )}

              {selectedRequest.status === 'approved' && !selectedRequest.attendanceClaimed && (
                <div className="border-t pt-4">
                  <button
                    onClick={() => {
                      handleClaimAttendance(selectedRequest);
                      setSelectedRequest(null);
                    }}
                    disabled={processingRequest === selectedRequest.id}
                    className="w-full flex items-center justify-center space-x-2 px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {processingRequest === selectedRequest.id ? (
                      <div className="w-4 h-4 border border-white border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <CheckCircle className="w-4 h-4" />
                    )}
                    <span>Claim Attendance</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentPassManagement;