import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, Search, Clock, User, MessageCircle, 
  Send, History, Shield, Filter, Calendar, MapPin,
  ChevronRight, ChevronDown, Plus, Info, CheckCircle,
  Edit, Trash2
} from 'lucide-react';
import {
  submitUnfortunateEvent,
  listenToUnfortunateEvents,
  listenToEventAuditTrail,
  updateUnfortunateEvent,
  deleteUnfortunateEvent,
  extendEventValidity
} from '../unfortunateEventService';

const UnfortunateEventReporting = ({ teacherUid, teacherName }) => {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [editingEventId, setEditingEventId] = useState(null);
  const [auditTrail, setAuditTrail] = useState([]);
  const [showAuditTrail, setShowAuditTrail] = useState(false);
  const [extendingEventId, setExtendingEventId] = useState(null);
  const [extendingDays, setExtendingDays] = useState(1);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    severity: 'low',
    location: '',
    date: new Date().toISOString().split('T')[0],
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
    involvedParties: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    const unsubscribe = listenToUnfortunateEvents((data) => {
      setEvents(data);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let unsubscribeAudit = () => {};
    if (selectedEvent && showAuditTrail) {
      unsubscribeAudit = listenToEventAuditTrail(selectedEvent.id, (data) => {
        setAuditTrail(data);
      });
    }
    return () => unsubscribeAudit();
  }, [selectedEvent, showAuditTrail]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.description) {
      setMessage({ type: 'error', text: 'Please fill in required fields' });
      return;
    }

    setSubmitting(true);
    const actor = {
      uid: teacherUid,
      name: teacherName,
      role: 'teacher'
    };

    let result;
    if (editingEventId) {
      result = await updateUnfortunateEvent(editingEventId, formData, actor);
    } else {
      const eventPayload = {
        ...formData,
        reportedBy: actor
      };
      result = await submitUnfortunateEvent(eventPayload);
    }

    setSubmitting(false);

    if (result.success) {
      setMessage({ type: 'success', text: editingEventId ? 'Report updated successfully' : 'Report submitted successfully' });
      resetForm();
      setShowForm(false);
      setEditingEventId(null);
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } else {
      setMessage({ type: 'error', text: result.message });
    }
  };

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      severity: 'low',
      location: '',
      date: new Date().toISOString().split('T')[0],
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
      involvedParties: '',
    });
  };

  const handleEdit = (event) => {
    setFormData({
      title: event.title || '',
      description: event.description || '',
      severity: event.severity || 'low',
      location: event.location || '',
      date: event.date || new Date().toISOString().split('T')[0],
      time: event.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
      involvedParties: event.involvedParties || '',
    });
    setEditingEventId(event.id);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (eventId) => {
    if (window.confirm('Are you sure you want to delete this report? This action cannot be undone.')) {
      const result = await deleteUnfortunateEvent(eventId);
      if (result.success) {
        setMessage({ type: 'success', text: 'Report deleted successfully' });
        setTimeout(() => setMessage({ type: '', text: '' }), 3000);
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    }
  };

  const handleExtendValidity = async (eventId, days) => {
    const actor = {
      uid: teacherUid,
      name: teacherName,
      role: 'teacher'
    };

    const result = await extendEventValidity(eventId, days, actor);
    if (result.success) {
      setMessage({ type: 'success', text: `Report validity extended by ${days} day(s)` });
      setExtendingEventId(null);
      setExtendingDays(1);
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } else {
      setMessage({ type: 'error', text: result.message });
    }
  };

  const filteredEvents = events.filter(event => {
    const query = searchQuery.toLowerCase();
    return (
      event.title?.toLowerCase().includes(query) ||
      event.description?.toLowerCase().includes(query) ||
      event.location?.toLowerCase().includes(query) ||
      event.involvedParties?.toLowerCase().includes(query) ||
      event.reportedBy?.name?.toLowerCase().includes(query)
    );
  });

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'high': return 'bg-red-100 text-red-700 border-red-200';
      case 'medium': return 'bg-orange-100 text-orange-700 border-orange-200';
      default: return 'bg-blue-100 text-blue-700 border-blue-200';
    }
  };

  const getValidityStatus = (event) => {
    const now = new Date();
    // For backward compatibility, if no validUntil, assume 1 day from creation
    const validUntil = event.validUntil ? new Date(event.validUntil) : new Date(new Date(event.createdAt).getTime() + (24 * 60 * 60 * 1000));
    const timeDiff = validUntil - now;
    const daysLeft = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

    if (daysLeft < 0) {
      return { status: 'expired', color: 'bg-red-100 text-red-700 border-red-200', text: 'Expired' };
    } else if (daysLeft === 0) {
      return { status: 'expiring', color: 'bg-yellow-100 text-yellow-700 border-yellow-200', text: 'Expires today' };
    } else if (daysLeft <= 2) {
      return { status: 'expiring-soon', color: 'bg-orange-100 text-orange-700 border-orange-200', text: `${daysLeft} day(s) left` };
    } else {
      return { status: 'valid', color: 'bg-green-100 text-green-700 border-green-200', text: `${daysLeft} day(s) left` };
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Unfortunate Event Reporting</h2>
          <p className="text-sm text-gray-500">Submit and track reports for any unfortunate incidents or events.</p>
        </div>
        <button
          onClick={() => {
            if (showForm && editingEventId) {
              setEditingEventId(null);
              resetForm();
            }
            setShowForm(!showForm);
          }}
          className={`flex items-center justify-center space-x-2 px-6 py-2.5 rounded-xl font-semibold transition-all duration-200 ${
            showForm 
              ? 'bg-gray-100 text-gray-600 hover:bg-gray-200' 
              : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-200'
          }`}
        >
          {showForm ? <ChevronDown className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
          <span>{showForm ? 'Cancel Report' : (editingEventId ? 'Editing Report' : 'New Report')}</span>
        </button>
      </div>

      {message.text && (
        <div className={`p-4 rounded-xl border ${
          message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'
        } flex items-center space-x-3`}>
          {message.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          <span className="font-medium">{message.text}</span>
        </div>
      )}

      {showForm && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 animate-in fade-in slide-in-from-top-4 duration-300">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-700">Event Title <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  placeholder="Brief title of the event"
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-700">Severity Level</label>
                <select
                  name="severity"
                  value={formData.severity}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                >
                  <option value="low">Low - Minor incident</option>
                  <option value="medium">Medium - Action required</option>
                  <option value="high">High - Urgent / Critical</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-700">Location</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleInputChange}
                    placeholder="Where did it happen?"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">Date</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                    <input
                      type="date"
                      name="date"
                      value={formData.date}
                      onChange={handleInputChange}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">Time</label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                    <input
                      type="time"
                      name="time"
                      value={formData.time}
                      onChange={handleInputChange}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                    />
                  </div>
                </div>
              </div>
              <div className="md:col-span-2 space-y-2">
                <label className="text-sm font-semibold text-gray-700">Involved Parties</label>
                <input
                  type="text"
                  name="involvedParties"
                  value={formData.involvedParties}
                  onChange={handleInputChange}
                  placeholder="Names of students or staff involved"
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                />
              </div>
              <div className="md:col-span-2 space-y-2">
                <label className="text-sm font-semibold text-gray-700">Detailed Description <span className="text-red-500">*</span></label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows="4"
                  placeholder="Please provide full details of the event..."
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all resize-none"
                  required
                ></textarea>
              </div>
            </div>
            <div className="flex justify-end pt-4">
              <button
                type="submit"
                disabled={submitting}
                className="bg-indigo-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 disabled:opacity-50 flex items-center space-x-2"
              >
                {submitting ? <Loader className="w-5 h-5 animate-spin" /> : (editingEventId ? <CheckCircle className="w-5 h-5" /> : <Send className="w-5 h-5" />)}
                <span>{submitting ? (editingEventId ? 'Updating...' : 'Submitting...') : (editingEventId ? 'Update Report' : 'Submit Report')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* History Search Section */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-100 bg-gray-50/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <h3 className="font-bold text-gray-900 flex items-center space-x-2">
              <History className="w-5 h-5 text-indigo-600" />
              <span>Event History</span>
            </h3>
            <div className="relative max-w-md w-full">
              <Search className="absolute left-3 top-2.5 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search history by title, description, location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm transition-all"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-gray-500 font-medium">Loading history...</p>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="w-8 h-8 text-gray-400" />
              </div>
              <h4 className="text-lg font-bold text-gray-900">No reports found</h4>
              <p className="text-gray-500 max-w-xs mt-1">Try adjusting your search or report a new unfortunate event.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/50">
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Event Details</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Occurrence</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Severity</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Validity</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Reported By</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredEvents.map((event) => (
                  <React.Fragment key={event.id}>
                    <tr className={`hover:bg-gray-50/50 transition-colors ${selectedEvent?.id === event.id ? 'bg-indigo-50/30' : ''}`}>
                      <td className="px-6 py-5">
                        <div className="max-w-xs">
                          <p className="font-bold text-gray-900 truncate" title={event.title}>{event.title}</p>
                          <p className="text-xs text-gray-500 mt-1 line-clamp-2">{event.description}</p>
                          {event.location && (
                            <div className="flex items-center mt-2 text-xs text-gray-400">
                              <MapPin className="w-3 h-3 mr-1" />
                              {event.location}
                            </div>
                          )}
                          {/* Validity info in main row */}
                          <div className="flex items-center mt-2">
                            <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase border ${getValidityStatus(event).color} mr-2`}>
                              {getValidityStatus(event).text}
                            </span>
                            <button
                              onClick={() => setExtendingEventId(event.id)}
                              className="text-[9px] text-indigo-600 hover:text-indigo-800 font-medium hover:underline"
                            >
                              Extend
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5">
                        <div className="text-sm">
                          <div className="flex items-center font-medium text-gray-700">
                            <Calendar className="w-3.5 h-3.5 mr-1.5 text-gray-400" />
                            {event.date}
                          </div>
                          <div className="flex items-center text-gray-500 mt-1">
                            <Clock className="w-3.5 h-3.5 mr-1.5 text-gray-400" />
                            {event.time}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${getSeverityColor(event.severity)}`}>
                          {event.severity}
                        </span>
                      </td>
                      <td className="px-6 py-5">
                        <div className="flex flex-col items-center space-y-2">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${getValidityStatus(event).color}`}>
                            {getValidityStatus(event).text}
                          </span>
                          {extendingEventId === event.id ? (
                            <div className="flex items-center space-x-2">
                              <select
                                value={extendingDays}
                                onChange={(e) => setExtendingDays(parseInt(e.target.value))}
                                className="text-xs px-2 py-1 border border-gray-300 rounded"
                              >
                                <option value={1}>+1 day</option>
                                <option value={2}>+2 days</option>
                                <option value={3}>+3 days</option>
                                <option value={7}>+7 days</option>
                              </select>
                              <button
                                onClick={() => handleExtendValidity(event.id, extendingDays)}
                                className="px-2 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700"
                              >
                                Extend
                              </button>
                              <button
                                onClick={() => setExtendingEventId(null)}
                                className="px-2 py-1 bg-gray-600 text-white text-xs rounded hover:bg-gray-700"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setExtendingEventId(event.id)}
                              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium hover:underline"
                            >
                              Extend Validity
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-5">
                        <div className="flex items-center">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs mr-3">
                            {event.reportedBy?.name?.charAt(0) || 'U'}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{event.reportedBy?.name || 'Unknown'}</p>
                            <p className="text-[10px] text-gray-400 uppercase tracking-wider">{event.reportedBy?.role || 'Staff'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5">
                        <div className="flex items-center space-x-3">
                          <button
                            onClick={() => {
                              setSelectedEvent(selectedEvent?.id === event.id ? null : event);
                              setShowAuditTrail(false);
                            }}
                            className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                            title="View Details"
                          >
                            <Info className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedEvent(event);
                              setShowAuditTrail(true);
                            }}
                            className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                            title="Audit Trail"
                          >
                            <Shield className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => handleEdit(event)}
                            className="p-2 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all"
                            title="Edit Report"
                          >
                            <Edit className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => handleDelete(event.id)}
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                            title="Delete Report"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    
                    {/* Detailed View / Audit Trail Expanded Row */}
                    {(selectedEvent?.id === event.id) && (
                      <tr>
                        <td colSpan="6" className="px-8 py-6 bg-gray-50/80 border-t border-b border-gray-200/50">
                          <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                            {showAuditTrail ? (
                              <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                  <h4 className="font-bold text-gray-900 flex items-center">
                                    <Shield className="w-4 h-4 mr-2 text-indigo-600" />
                                    Audit History Trail
                                  </h4>
                                  <button onClick={() => setShowAuditTrail(false)} className="text-xs text-indigo-600 font-bold hover:underline">
                                    View Event Details
                                  </button>
                                </div>
                                <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2">
                                  {auditTrail.length === 0 ? (
                                    <p className="text-sm text-gray-500 py-4 italic">No audit history available yet.</p>
                                  ) : (
                                    auditTrail.map((entry, idx) => (
                                      <div key={idx} className="relative pl-6 pb-4 border-l-2 border-indigo-100 last:pb-0">
                                        <div className="absolute left-[-9px] top-0 w-4 h-4 rounded-full bg-white border-2 border-indigo-400 shadow-sm"></div>
                                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-1">
                                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${
                                            entry.action === 'SUBMITTED' ? 'bg-green-50 text-green-700 border-green-200' :
                                            entry.action === 'UPDATED' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                            entry.action === 'EXTENDED' ? 'bg-purple-50 text-purple-700 border-purple-200' :
                                            'bg-gray-100 text-gray-700 border-gray-200'
                                          }`}>
                                            {entry.action}
                                          </span>
                                          <span className="text-[10px] text-gray-400 font-medium">
                                            {new Date(entry.timestamp).toLocaleString()}
                                          </span>
                                        </div>
                                        <p className="text-sm text-gray-700 mt-1 font-medium">{entry.details}</p>
                                        <p className="text-xs text-gray-400 mt-1">Performed by: <span className="text-gray-600 font-semibold">{entry.actor?.name} ({entry.actor?.role})</span></p>
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-4">
                                  <div>
                                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Description</h4>
                                    <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{event.description}</p>
                                  </div>
                                  <div>
                                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Involved Parties</h4>
                                    <p className="text-sm text-gray-700 font-medium">{event.involvedParties || 'None listed'}</p>
                                  </div>
                                </div>
                                <div className="bg-white rounded-xl p-4 border border-gray-200 space-y-3 shadow-sm">
                                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Metadata</h4>
                                  <div className="flex justify-between items-center text-sm py-2 border-b border-gray-50">
                                    <span className="text-gray-500">Report ID</span>
                                    <span className="font-mono text-gray-700 text-xs">{event.id}</span>
                                  </div>
                                  <div className="flex justify-between items-center text-sm py-2 border-b border-gray-50">
                                    <span className="text-gray-500">Created At</span>
                                    <span className="text-gray-700">{new Date(event.createdAt).toLocaleString()}</span>
                                  </div>
                                  <div className="flex justify-between items-center text-sm py-2 border-b border-gray-50">
                                    <span className="text-gray-500">Last Updated</span>
                                    <span className="text-gray-700">{new Date(event.updatedAt).toLocaleString()}</span>
                                  </div>
                                  <div className="flex justify-between items-center text-sm py-2 border-b border-gray-50">
                                    <span className="text-gray-500">Valid Until</span>
                                    <span className="text-gray-700">{event.validUntil ? new Date(event.validUntil).toLocaleDateString() : new Date(new Date(event.createdAt).getTime() + (24 * 60 * 60 * 1000)).toLocaleDateString() + ' (default)'}</span>
                                  </div>
                                  <div className="flex justify-between items-center text-sm py-2">
                                    <span className="text-gray-500">Validity Days</span>
                                    <span className="text-gray-700">{event.validityDays || 1} day(s)</span>
                                  </div>
                                  <button 
                                    onClick={() => setShowAuditTrail(true)}
                                    className="w-full mt-4 flex items-center justify-center space-x-2 py-2 bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100 transition-colors text-xs font-bold"
                                  >
                                    <Shield className="w-3.5 h-3.5" />
                                    <span>View Complete Audit History</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

// Simple Loader component for the submit button
const Loader = ({ className }) => (
  <svg className={`animate-spin ${className}`} viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
  </svg>
);

export default UnfortunateEventReporting;
