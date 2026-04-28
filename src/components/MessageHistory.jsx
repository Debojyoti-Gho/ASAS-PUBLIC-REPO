import React, { useState, useEffect, useMemo } from 'react';
import { History, Edit3, Trash2, AlertTriangle, CheckCircle, Clock, Users, MessageCircle, X, Search, Calendar, Filter } from 'lucide-react';
import { ref, onValue, update, remove, get } from 'firebase/database';
import { auth, db } from '../firebaseConfig';

const MessageHistory = ({ teacherData }) => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingMessage, setEditingMessage] = useState(null);
  const [editData, setEditData] = useState({ title: '', content: '', priority: 'normal' });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
  const [updating, setUpdating] = useState(false);
  
  // Search and Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('all'); // all, today, week, month
  const [priorityFilter, setPriorityFilter] = useState('all'); // all, normal, high
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  useEffect(() => {
    if (!auth.currentUser) return;

    // Get all students' messages to find messages sent by this teacher
    const studentsRef = ref(db, 'users');
    const unsubscribe = onValue(studentsRef, async (studentsSnapshot) => {
      if (studentsSnapshot.exists()) {
        const studentsData = studentsSnapshot.val();
        const teacherMessages = [];
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        // Check each student's messages
        for (const [studentUid, studentData] of Object.entries(studentsData)) {
          const messagesRef = ref(db, `messages/${studentUid}`);
          const messagesSnapshot = await get(messagesRef);

          if (messagesSnapshot.exists()) {
            const studentMessages = messagesSnapshot.val();

            // Filter messages sent by this teacher within last 30 days
            Object.entries(studentMessages).forEach(([messageId, message]) => {
              if (message.senderUid === auth.currentUser.uid) {
                const messageDate = new Date(message.timestamp);
                if (messageDate >= thirtyDaysAgo) {
                  teacherMessages.push({
                    ...message,
                    id: messageId,
                    studentUid,
                    studentName: studentData.fullName || 'Unknown Student',
                    studentEmail: studentData.email
                  });
                }
              }
            });
          }
        }

        // Sort by timestamp (newest first)
        teacherMessages.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        setMessages(teacherMessages);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const filteredMessages = useMemo(() => {
    return messages.filter(message => {
      // Search query filter
      const searchLower = (searchQuery || "").toLowerCase();
      const matchesSearch = 
        (message.title || "").toLowerCase().includes(searchLower) ||
        (message.content || "").toLowerCase().includes(searchLower) ||
        (message.studentName || "").toLowerCase().includes(searchLower) ||
        (message.studentEmail || "").toLowerCase().includes(searchLower);

      if (!matchesSearch) return false;

      // Priority filter
      if (priorityFilter !== 'all' && message.priority !== priorityFilter) return false;

      // Date filter
      const messageDate = new Date(message.timestamp);
      const now = new Date();
      
      if (dateFilter === 'today') {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (messageDate < today) return false;
      } else if (dateFilter === 'week') {
        const weekAgo = new Date();
        weekAgo.setDate(now.getDate() - 7);
        if (messageDate < weekAgo) return false;
      } else if (dateFilter === 'month') {
        const monthAgo = new Date();
        monthAgo.setDate(now.getDate() - 30);
        if (messageDate < monthAgo) return false;
      } else if (dateFilter === 'custom') {
        if (customStartDate) {
          const start = new Date(customStartDate);
          start.setHours(0, 0, 0, 0);
          if (messageDate < start) return false;
        }
        if (customEndDate) {
          const end = new Date(customEndDate);
          end.setHours(23, 59, 59, 999);
          if (messageDate > end) return false;
        }
      }

      return true;
    });
  }, [messages, searchQuery, dateFilter, priorityFilter, customStartDate, customEndDate]);

  const handleEditMessage = (message) => {
    setEditingMessage(message);
    setEditData({
      title: message.title,
      content: message.content,
      priority: message.priority || 'normal'
    });
  };

  const handleUpdateMessage = async () => {
    if (!editingMessage || !editData.title.trim() || !editData.content.trim()) return;

    setUpdating(true);
    try {
      // 1. Update the message for the specific student
      const messageRef = ref(db, `messages/${editingMessage.studentUid}/${editingMessage.id}`);
      await update(messageRef, {
        title: editData.title.trim(),
        content: editData.content.trim(),
        priority: editData.priority,
        editedAt: new Date().toISOString(),
        editedBy: auth.currentUser.uid
      });

      // 2. Update linked public notification if it exists
      if (editingMessage.publicNotificationId) {
        const publicRef = ref(db, `publicNotifications/${editingMessage.publicNotificationId}`);
        await update(publicRef, {
          title: editData.title.trim(),
          content: editData.content.trim(),
          priority: editData.priority
        });
      }

      // Update local state
      setMessages(prevMessages =>
        prevMessages.map(msg =>
          msg.id === editingMessage.id && msg.studentUid === editingMessage.studentUid
            ? { ...msg, ...editData, editedAt: new Date().toISOString() }
            : msg
        )
      );

      setEditingMessage(null);
      setEditData({ title: '', content: '', priority: 'normal' });
    } catch (error) {
      console.error('Error updating message:', error);
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteMessage = async (message) => {
    setUpdating(true);
    try {
      // 1. Delete the message from the specific student's messages
      const messageRef = ref(db, `messages/${message.studentUid}/${message.id}`);
      await remove(messageRef);

      // 2. If it's a linked login screen notification, delete it too
      // We only delete broadcast notifications if the teacher explicitly deletes it here.
      // Since broadcasts are duplicated per student in this view, deleting one student's 
      // copy of a broadcast won't affect others unless we want it to.
      // For specific notifications, we definitely want to remove it from the login screen.
      if (message.publicNotificationId && !message.isPublicBroadcast) {
        const publicRef = ref(db, `publicNotifications/${message.publicNotificationId}`);
        await remove(publicRef);
      } else if (message.publicNotificationId && message.isPublicBroadcast) {
        // For broadcasts, we might want to keep it on the login screen until ALL students' copies are deleted,
        // but that's complex. For now, we'll only delete if it was a specific notification.
        // OR: if the teacher deletes it from history, maybe they intend to remove the broadcast?
        // Let's stick to specific for now as it's safer.
      }

      // Update local state
      setMessages(prevMessages =>
        prevMessages.filter(msg => !(msg.id === message.id && msg.studentUid === message.studentUid))
      );

      setShowDeleteConfirm(null);
    } catch (error) {
      console.error('Error deleting message:', error);
    } finally {
      setUpdating(false);
    }
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInHours = Math.floor((now - date) / (1000 * 60 * 60));

    if (diffInHours < 1) {
      const diffInMinutes = Math.floor((now - date) / (1000 * 60));
      return diffInMinutes <= 1 ? 'Just now' : `${diffInMinutes} mins ago`;
    } else if (diffInHours < 24) {
      return `${diffInHours} hours ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-center h-32">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
            <p className="text-sm text-gray-500">Loading message history...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
        <h2 className="text-lg font-bold text-gray-900 flex items-center">
          <History className="w-5 h-5 mr-2 text-indigo-600" />
          Message History (Last 30 Days)
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-1 rounded-full font-medium">
            {filteredMessages.length} of {messages.length} message{messages.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-gray-50 rounded-xl p-4 mb-6 border border-gray-100">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search title, content, student..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
            />
          </div>

          {/* Date Filter */}
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none appearance-none cursor-pointer"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="week">Past Week</option>
              <option value="month">Past Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Priority Filter */}
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none appearance-none cursor-pointer"
            >
              <option value="all">All Priorities</option>
              <option value="normal">Normal Priority</option>
              <option value="high">High Priority</option>
            </select>
          </div>

          {/* Clear Filters */}
          <button
            onClick={() => {
              setSearchQuery('');
              setDateFilter('all');
              setPriorityFilter('all');
              setCustomStartDate('');
              setCustomEndDate('');
            }}
            className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
          >
            <X className="w-4 h-4" />
            Clear Filters
          </button>
        </div>

        {/* Custom Date Range Inputs */}
        {dateFilter === 'custom' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-4 border-t border-gray-200">
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wider">Start Date</label>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wider">End Date</label>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {messages.length === 0 ? (
        <div className="text-center py-12">
          <History className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No messages sent</h3>
          <p className="text-gray-500 text-sm">Messages you send to students will appear here</p>
        </div>
      ) : filteredMessages.length === 0 ? (
        <div className="text-center py-12">
          <Search className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No results found</h3>
          <p className="text-gray-500 text-sm">Try adjusting your search or filters</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMessages.map((message) => (
            <div
              key={`${message.studentUid}-${message.id}`}
              className="border border-gray-200 rounded-xl p-4 hover:shadow-md transition-all"
            >
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span className="text-sm font-medium text-gray-900">{message.studentName}</span>
                    <span className="text-xs text-gray-500 break-all">({message.studentEmail})</span>
                    {message.priority === 'high' && (
                      <span className="flex items-center text-red-600 text-xs whitespace-nowrap">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        High Priority
                      </span>
                    )}
                  </div>
                  <h4 className="font-semibold text-gray-900 mb-1 break-words">{message.title}</h4>
                  <p className="text-sm text-gray-600 line-clamp-2 mb-2">{message.content}</p>
                  <div className="flex items-center text-xs text-gray-500 flex-wrap">
                    <Clock className="w-3 h-3 mr-1 flex-shrink-0" />
                    {formatTime(message.timestamp)}
                    {message.editedAt && (
                      <span className="ml-2 text-blue-600">• Edited {formatTime(message.editedAt)}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center space-x-2 justify-end lg:justify-start flex-shrink-0">
                  <button
                    onClick={() => handleEditMessage(message)}
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="Edit message"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setShowDeleteConfirm(message)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Delete message"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Message Modal */}
      {editingMessage && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-blue-600" />
                  Edit Message
                </h2>
                <button
                  onClick={() => setEditingMessage(null)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X className="w-6 h-6 text-gray-400" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto max-h-96">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Message Title *
                  </label>
                  <input
                    type="text"
                    value={editData.title}
                    onChange={(e) => setEditData({...editData, title: e.target.value})}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    maxLength={100}
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Message Content *
                  </label>
                  <textarea
                    value={editData.content}
                    onChange={(e) => setEditData({...editData, content: e.target.value})}
                    rows={6}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none"
                    maxLength={1000}
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-3">
                    Priority Level
                  </label>
                  <div className="flex gap-4">
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="editPriority"
                        value="normal"
                        checked={editData.priority === 'normal'}
                        onChange={(e) => setEditData({...editData, priority: e.target.value})}
                        className="mr-2"
                      />
                      <span className="text-sm text-gray-700">Normal</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="editPriority"
                        value="high"
                        checked={editData.priority === 'high'}
                        onChange={(e) => setEditData({...editData, priority: e.target.value})}
                        className="mr-2"
                      />
                      <span className="text-sm text-gray-700 flex items-center gap-1">
                        <AlertTriangle className="w-4 h-4 text-red-500" />
                        High Priority
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setEditingMessage(null)}
                  className="px-6 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                  disabled={updating}
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateMessage}
                  disabled={updating || !editData.title.trim() || !editData.content.trim()}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors font-medium flex items-center gap-2"
                >
                  {updating ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Updating...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      Update Message
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full">
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">Delete Message?</h3>
                <p className="text-sm text-gray-500">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-sm text-gray-700 mb-6">
              Are you sure you want to delete this message? It will be removed from the student's inbox.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => handleDeleteMessage(showDeleteConfirm)}
                disabled={updating}
                className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {updating ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </>
                )}
              </button>
              <button
                onClick={() => setShowDeleteConfirm(null)}
                disabled={updating}
                className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MessageHistory;