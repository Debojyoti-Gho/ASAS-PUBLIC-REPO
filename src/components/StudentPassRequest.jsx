import React, { useState, useEffect } from 'react';
import { ref, push, get, update } from 'firebase/database';
import { auth, db } from '../firebaseConfig';
import { 
  Clock, MapPin, User, Calendar, AlertCircle, 
  CheckCircle, X, Trash2, Archive, Edit3, Send, Sparkles 
} from 'lucide-react';
import { generateAISuggestion } from '../groqService';

const StudentPassRequest = ({ studentData, onRequestSubmitted, studentSchedule = [] }) => {
  const [passRequests, setPassRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [formData, setFormData] = useState({
    selectedPeriod: '',
    reason: '',
    destination: '',
    returnTime: '',
    purpose: '',
    emergencyContact: '',
    additionalNotes: ''
  });

  const handleGenerateAIReason = async () => {
    if (!formData.destination || !formData.purpose) {
      alert('Please enter destination and purpose first');
      return;
    }
    
    setIsGenerating(true);
    try {
      const suggestion = await generateAISuggestion(formData, 'pass_reason');
      setFormData(prev => ({ ...prev, reason: suggestion }));
    } catch (error) {
      alert('AI generation failed. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [editingRequest, setEditingRequest] = useState(null);

  // Fetch existing pass requests
  useEffect(() => {
    if (!auth.currentUser) return;

    const fetchPassRequests = async () => {
      try {
        setLoading(true);
        const passRequestsRef = ref(db, `studentPassRequests/${auth.currentUser.uid}`);
        const snapshot = await get(passRequestsRef);

        if (snapshot.exists()) {
          const requests = Object.entries(snapshot.val()).map(([id, data]) => ({
            id,
            ...data
          }));
          // Sort by timestamp (newest first)
          requests.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
          setPassRequests(requests);
        } else {
          setPassRequests([]);
        }
      } catch (error) {
        console.error('Error fetching pass requests:', error);
        setError('Failed to load pass requests. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchPassRequests();
  }, [auth.currentUser]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const calculateDuration = () => {
    if (!formData.selectedPeriod || !formData.returnTime) return null;

    const selectedPeriodData = studentSchedule.find(period =>
      (period.id || `${period.subject}_${period.time}_${period.location}`) === formData.selectedPeriod
    );

    if (!selectedPeriodData) return null;

    try {
      const periodTime = selectedPeriodData.time;
      if (!periodTime) return null;

      let periodStartTime = '';
      if (periodTime.includes('-')) {
        periodStartTime = periodTime.split('-')[0].trim();
      } else {
        periodStartTime = periodTime;
      }

      const [periodHour, periodMin] = periodStartTime.split(':').map(Number);
      const [returnHour, returnMin] = formData.returnTime.split(':').map(Number);

      const periodStartDate = new Date();
      periodStartDate.setHours(periodHour, periodMin, 0);

      const returnDate = new Date();
      returnDate.setHours(returnHour, returnMin, 0);

      if (returnDate < periodStartDate) {
        returnDate.setDate(returnDate.getDate() + 1);
      }

      const diffMs = returnDate - periodStartDate;
      const diffMins = Math.floor(diffMs / 60000);
      const hours = Math.floor(diffMins / 60);
      const mins = diffMins % 60;

      if (hours === 0 && mins === 0) return null;

      return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    } catch (e) {
      return null;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!auth.currentUser) {
      setError('You must be logged in to submit a pass request');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      // Find the selected period details
      const selectedPeriodData = studentSchedule.find(period =>
        (period.id || `${period.subject}_${period.time}_${period.location}`) === formData.selectedPeriod
      );

      // Check if a request already exists for this period
      const existingRequests = passRequests.filter(req => 
        req.selectedPeriod === formData.selectedPeriod && 
        (req.status === 'pending' || req.status === 'approved')
      );

      if (existingRequests.length > 0) {
        setError('You already have a pending or approved request for this period');
        setSubmitting(false);
        return;
      }

      // Calculate expiration time
      const today = new Date();
      const [returnHour, returnMin] = formData.returnTime.split(':').map(Number);
      const expiresAt = new Date(today);
      expiresAt.setHours(returnHour, returnMin, 0, 0);

      const requestData = {
        studentId: auth.currentUser.uid,
        studentName: studentData?.fullName || 'Unknown Student',
        studentEmail: studentData?.email || auth.currentUser.email,
        studentEnrollment: studentData?.enrollmentNo || 'N/A',
        studentDepartment: studentData?.department || 'N/A',
        studentSection: studentData?.section || 'N/A',
        selectedPeriod: formData.selectedPeriod,
        periodDetails: selectedPeriodData ? {
          subject: selectedPeriodData.subject,
          time: selectedPeriodData.time,
          location: selectedPeriodData.location,
          teacher: selectedPeriodData.teacher,
          periodNumber: selectedPeriodData.periodNumber || 'N/A'
        } : null,
        reason: formData.reason,
        destination: formData.destination,
        returnTime: formData.returnTime,
        duration: calculateDuration(),
        purpose: formData.purpose,
        emergencyContact: formData.emergencyContact,
        additionalNotes: formData.additionalNotes,
        status: 'pending',
        timestamp: new Date().toISOString(),
        requestDate: new Date().toISOString().split('T')[0],
        requestTime: new Date().toLocaleTimeString(),
        expiresAt: expiresAt.toISOString(),
        teacherAction: null,
        teacherNotes: '',
        attendanceClaimed: false,
        archived: false
      };

      const passRequestsRef = ref(db, `studentPassRequests/${auth.currentUser.uid}`);
      const newRequestRef = await push(passRequestsRef, requestData);

      // Also add to teacher's pending requests
      const teacherPassRequestsRef = ref(db, `teacherPassRequests/pending`);
      await push(teacherPassRequestsRef, {
        ...requestData,
        requestId: newRequestRef.key,
        studentId: auth.currentUser.uid
      });

      setSuccess('Pass request submitted successfully!');
      setShowForm(false);
      setFormData({
        selectedPeriod: '',
        reason: '',
        destination: '',
        returnTime: '',
        purpose: '',
        emergencyContact: '',
        additionalNotes: ''
      });

      // Refresh the list
      const snapshot = await get(passRequestsRef);
      if (snapshot.exists()) {
        const requests = Object.entries(snapshot.val()).map(([id, data]) => ({
          id,
          ...data
        }));
        requests.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        setPassRequests(requests);
      }

      if (onRequestSubmitted) {
        onRequestSubmitted();
      }

    } catch (error) {
      console.error('Error submitting pass request:', error);
      setError('Failed to submit pass request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRequest = async (requestId) => {
    if (!window.confirm('Are you sure you want to delete this pass request?')) {
      return;
    }

    try {
      const passRequestRef = ref(db, `studentPassRequests/${auth.currentUser.uid}/${requestId}`);
      await update(passRequestRef, { archived: true });

      // Update local state
      setPassRequests(prev => prev.map(request =>
        request.id === requestId ? { ...request, archived: true } : request
      ));

      setSuccess('Pass request deleted successfully!');
    } catch (error) {
      console.error('Error deleting pass request:', error);
      setError('Failed to delete pass request. Please try again.');
    }
  };

  const handleEditRequest = (request) => {
    setEditingRequest(request);
    setShowForm(true);
    setFormData({
      selectedPeriod: request.selectedPeriod || '',
      reason: request.reason,
      destination: request.destination,
      returnTime: request.returnTime,
      purpose: request.purpose,
      emergencyContact: request.emergencyContact,
      additionalNotes: request.additionalNotes
    });
  };

  const handleUpdateRequest = async (e) => {
    e.preventDefault();
    if (!editingRequest) return;

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      // Find the selected period details
      const selectedPeriodData = studentSchedule.find(period =>
        (period.id || `${period.subject}_${period.time}_${period.location}`) === formData.selectedPeriod
      );

      // Calculate expiration time
      const today = new Date();
      const [returnHour, returnMin] = formData.returnTime.split(':').map(Number);
      const expiresAt = new Date(today);
      expiresAt.setHours(returnHour, returnMin, 0, 0);

      const updatedData = {
        selectedPeriod: formData.selectedPeriod,
        periodDetails: selectedPeriodData ? {
          subject: selectedPeriodData.subject,
          time: selectedPeriodData.time,
          location: selectedPeriodData.location,
          teacher: selectedPeriodData.teacher,
          periodNumber: selectedPeriodData.periodNumber || 'N/A'
        } : null,
        reason: formData.reason,
        destination: formData.destination,
        returnTime: formData.returnTime,
        duration: calculateDuration(),
        purpose: formData.purpose,
        emergencyContact: formData.emergencyContact,
        additionalNotes: formData.additionalNotes,
        expiresAt: expiresAt.toISOString(),
        updatedAt: new Date().toISOString()
      };

      const passRequestRef = ref(db, `studentPassRequests/${auth.currentUser.uid}/${editingRequest.id}`);
      await update(passRequestRef, updatedData);

      // Also update in teacher's pending requests if still pending
      if (editingRequest.status === 'pending') {
        const teacherPassRequestsRef = ref(db, `teacherPassRequests/pending`);
        const snapshot = await get(teacherPassRequestsRef);
        if (snapshot.exists()) {
          const allRequests = snapshot.val();
          for (const [key, request] of Object.entries(allRequests)) {
            if (request.requestId === editingRequest.id && request.studentId === auth.currentUser.uid) {
              const updateRef = ref(db, `teacherPassRequests/pending/${key}`);
              await update(updateRef, updatedData);
              break;
            }
          }
        }
      }

      setSuccess('Pass request updated successfully!');
      setShowForm(false);
      setEditingRequest(null);
      setFormData({
        selectedPeriod: '',
        reason: '',
        destination: '',
        returnTime: '',
        purpose: '',
        emergencyContact: '',
        additionalNotes: ''
      });

      // Refresh the list
      const snapshot = await get(ref(db, `studentPassRequests/${auth.currentUser.uid}`));
      if (snapshot.exists()) {
        const requests = Object.entries(snapshot.val()).map(([id, data]) => ({
          id,
          ...data
        }));
        requests.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        setPassRequests(requests);
      }

    } catch (error) {
      console.error('Error updating pass request:', error);
      setError('Failed to update pass request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      pending: { color: 'bg-yellow-100 text-yellow-800', text: 'Pending' },
      approved: { color: 'bg-green-100 text-green-800', text: 'Approved' },
      rejected: { color: 'bg-red-100 text-red-800', text: 'Rejected' },
      expired: { color: 'bg-gray-100 text-gray-800', text: 'Expired' }
    };

    return statusConfig[status] || { color: 'bg-gray-100 text-gray-800', text: status };
  };

  const isRequestEditable = (request) => {
    return request.status === 'pending' && !request.archived;
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-bold text-gray-900 flex items-center">
          <Send className="w-5 h-5 mr-2 text-indigo-600" />
          Student Pass Requests
        </h2>
        <button
          onClick={() => {
            setShowForm(!showForm);
            setEditingRequest(null);
            setFormData({
              selectedPeriod: '',
              reason: '',
              destination: '',
              duration: '15',
              returnTime: '',
              purpose: '',
              emergencyContact: '',
              additionalNotes: ''
            });
          }}
          className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium text-sm"
        >
          <Send className="w-4 h-4" />
          <span>{showForm ? 'Cancel' : 'Request Pass'}</span>
        </button>
      </div>

      {showForm && (
        <div className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <h3 className="font-semibold text-gray-900 mb-4">
            {editingRequest ? 'Edit Pass Request' : 'New Pass Request'}
          </h3>
          <form onSubmit={editingRequest ? handleUpdateRequest : handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Select Period
              </label>
              <select
                name="selectedPeriod"
                value={formData.selectedPeriod}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="">Select a period</option>
                {studentSchedule.filter(period => {
                  if (!period.endTime) return true;
                  try {
                    const endDateTime = new Date(period.endTime);
                    return new Date() < endDateTime;
                  } catch (e) {
                    return true;
                  }
                }).map((period, index) => (
                  <option key={period.id || index} value={period.id || `${period.subject}_${period.time}_${period.location}`}>
                    {period.subject} - {period.time} ({period.location})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Reason for Leave
                </label>
                <select
                  name="reason"
                  value={formData.reason}
                  onChange={handleInputChange}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  <option value="">Select reason</option>
                  <option value="medical">Medical Appointment</option>
                  <option value="personal">Personal Emergency</option>
                  <option value="academic">Academic Activity</option>
                  <option value="family">Family Matter</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Destination
                </label>
                <input
                  type="text"
                  name="destination"
                  value={formData.destination}
                  onChange={handleInputChange}
                  placeholder="Where are you going?"
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Expected Return Time
                </label>
                <input
                  type="time"
                  name="returnTime"
                  value={formData.returnTime}
                  onChange={handleInputChange}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Duration
                </label>
                <div className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 flex items-center">
                  <span className="text-gray-700">
                    {calculateDuration() || '—'}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-gray-700">
                  Additional Notes / Formal Reason
                </label>
                <button
                  type="button"
                  onClick={handleGenerateAIReason}
                  disabled={isGenerating || !formData.destination || !formData.purpose}
                  className="flex items-center gap-1.5 text-[10px] font-black text-indigo-600 hover:text-indigo-700 disabled:opacity-50 transition-all uppercase tracking-widest"
                >
                  {isGenerating ? (
                    <div className="w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  AI Formalize
                </button>
              </div>
              <textarea
                name="additionalNotes"
                value={formData.additionalNotes}
                onChange={handleInputChange}
                placeholder="Any other details for the teacher..."
                rows="2"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              ></textarea>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Emergency Contact
                </label>
                <input
                  type="tel"
                  name="emergencyContact"
                  value={formData.emergencyContact}
                  onChange={handleInputChange}
                  placeholder="Phone number"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Additional Notes
                </label>
                <input
                  type="text"
                  name="additionalNotes"
                  value={formData.additionalNotes}
                  onChange={handleInputChange}
                  placeholder="Any additional information"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingRequest(null);
                }}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>{editingRequest ? 'Update Request' : 'Submit Request'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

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
      ) : passRequests.length === 0 ? (
        <div className="text-center py-8">
          <Send className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-gray-500">No pass requests found</p>
          <p className="text-xs text-gray-400 mt-1">Your requests will appear here</p>
        </div>
      ) : (
        <div className="space-y-4">
          {passRequests
            .filter(request => !request.archived && request.status !== 'expired')
            .map((request) => (
              <div key={request.id} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <div className="w-8 h-8 bg-gradient-to-br from-indigo-400 to-indigo-600 rounded-full flex items-center justify-center shadow-md">
                        <span className="text-lg font-bold text-white">
                          {studentData?.fullName ? studentData.fullName.charAt(0).toUpperCase() : 'S'}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          {studentData?.fullName || 'Unknown Student'}
                        </p>
                        <p className="text-xs text-gray-500">
                          {new Date(request.timestamp).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="mb-3">
                      {request.periodDetails && (
                        <div className="bg-indigo-50 rounded-lg p-3 mb-3 border border-indigo-100">
                          <p className="text-xs text-indigo-600 font-medium mb-2">Selected Period:</p>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div><span className="font-medium">Subject:</span> {request.periodDetails.subject}</div>
                            <div><span className="font-medium">Time:</span> {request.periodDetails.time}</div>
                            <div><span className="font-medium">Location:</span> {request.periodDetails.location}</div>
                            {request.periodDetails.teacher && <div><span className="font-medium">Teacher:</span> {request.periodDetails.teacher}</div>}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-4">
                        <div className="flex items-center space-x-2">
                          <MapPin className="w-4 h-4 text-gray-400" />
                          <span className="text-sm text-gray-600">{request.destination}</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Calendar className="w-4 h-4 text-gray-400" />
                          <span className="text-sm text-gray-600">{request.returnTime}</span>
                        </div>
                        {request.duration && (
                          <div className="flex items-center space-x-2">
                            <Clock className="w-4 h-4 text-gray-400" />
                            <span className="text-sm text-gray-600">{request.duration}</span>
                          </div>
                        )}
                        <div className="col-span-2 flex items-center space-x-2">
                          <User className="w-4 h-4 text-gray-400" />
                          <span className="text-sm text-gray-600">{request.purpose}</span>
                        </div>
                      </div>
                    </div>

                    {request.additionalNotes && (
                      <div className="mt-2 p-2 bg-white rounded border border-gray-100">
                        <p className="text-xs text-gray-600 font-medium">Additional Notes:</p>
                        <p className="text-sm text-gray-700">{request.additionalNotes}</p>
                      </div>
                    )}

                    {request.teacherNotes && (
                      <div className="mt-2 p-2 bg-indigo-50 rounded border border-indigo-100">
                        <p className="text-xs text-indigo-600 font-medium">Teacher Notes:</p>
                        <p className="text-sm text-indigo-700">{request.teacherNotes}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end space-y-2 ml-4">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusBadge(request.status).color}`}>
                      {getStatusBadge(request.status).text}
                    </span>

                    {isRequestEditable(request) && (
                      <div className="flex space-x-1">
                        <button
                          onClick={() => handleEditRequest(request)}
                          className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteRequest(request.id)}
                          className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {request.attendanceClaimed && (
                      <div className="flex items-center space-x-1 p-1 bg-green-100 rounded text-xs text-green-700">
                        <CheckCircle className="w-3 h-3" />
                        <span>Attendance Claimed</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
};

export default StudentPassRequest;