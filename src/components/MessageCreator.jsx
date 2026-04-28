import React, { useState, useMemo } from 'react';
import { 
  Send, MessageCircle, Users, AlertTriangle, 
  CheckCircle, X, Search, SlidersHorizontal, Sparkles
} from 'lucide-react';
import { ref, push } from 'firebase/database';
import { auth, db } from '../firebaseConfig';
import { sendTeacherMessageEmail } from '../emailService';
import ModernProgressBar from './ModernProgressBar';
import { generateAISuggestion } from '../groqService';

const MessageCreator = ({ teacherData, students, initialSelectedStudent = null }) => {
  const [showModal, setShowModal] = useState(initialSelectedStudent ? true : false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [messageData, setMessageData] = useState({
    title: '',
    content: '',
    priority: 'normal', // normal, high
    recipients: initialSelectedStudent ? 'specific' : 'all', // all, specific
    showInLoginScreen: false
  });

  const handleGenerateAIContent = async () => {
    if (!messageData.title) {
      alert('Please enter a message title first');
      return;
    }
    
    setIsGenerating(true);
    try {
      const suggestion = await generateAISuggestion(messageData, 'message_content');
      setMessageData(prev => ({ ...prev, content: suggestion }));
    } catch (error) {
      alert('AI generation failed. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };
  const [selectedStudents, setSelectedStudents] = useState(initialSelectedStudent ? [initialSelectedStudent] : []);
  const [sending, setSending] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0, title: '', subtitle: '', isVisible: false });
  const [sendResult, setSendResult] = useState(null);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [showAdvancedSearch, setShowAdvancedSearch] = useState(false);
  const [searchFilters, setSearchFilters] = useState({
    department: '',
    year: '',
    semester: '',
    section: ''
  });

  const filteredStudents = useMemo(() => {
    if (!students) return [];
    
    return students.filter(student => {
      // Basic Search (Name, Email, Enrollment)
      const query = studentSearchQuery.toLowerCase();
      const matchesSearch = 
        (student.fullName || '').toLowerCase().includes(query) ||
        (student.email || '').toLowerCase().includes(query) ||
        (student.enrollmentNo || student.regNo || '').toLowerCase().includes(query);
      
      if (!matchesSearch) return false;

      // Advanced Filters
      if (searchFilters.department && student.department !== searchFilters.department) return false;
      
      const studentYear = student.yearOfStudy || student.year || (student.profile && (student.profile.yearOfStudy || student.profile.year));
      if (searchFilters.year && String(studentYear) !== String(searchFilters.year)) return false;

      const studentSemester = student.yearSemester || student.semester || (student.profile && (student.profile.yearSemester || student.profile.semester));
      if (searchFilters.semester && String(studentSemester) !== String(searchFilters.semester)) return false;

      if (searchFilters.section && student.section !== searchFilters.section) return false;

      return true;
    });
  }, [students, studentSearchQuery, searchFilters]);

  const departments = useMemo(() => {
    const depts = new Set();
    students?.forEach(s => {
      if (s.department) depts.add(s.department);
    });
    return Array.from(depts).sort();
  }, [students]);

  const years = useMemo(() => {
    const yrs = new Set();
    students?.forEach(s => {
      const y = s.yearOfStudy || s.year || (s.profile && (s.profile.yearOfStudy || s.profile.year));
      if (y) yrs.add(String(y));
    });
    return Array.from(yrs).sort();
  }, [students]);

  const semesters = useMemo(() => {
    const sems = new Set();
    students?.forEach(s => {
      const sm = s.yearSemester || s.semester || (s.profile && (s.profile.yearSemester || s.profile.semester));
      if (sm) sems.add(String(sm));
    });
    return Array.from(sems).sort();
  }, [students]);

  const sections = useMemo(() => {
    const secs = new Set();
    students?.forEach(s => {
      if (s.section) secs.add(s.section);
    });
    return Array.from(secs).sort();
  }, [students]);

  const selectAllFiltered = () => {
    setSelectedStudents(prev => {
      const newSelected = [...prev];
      filteredStudents.forEach(student => {
        if (!newSelected.some(s => s.uid === student.uid)) {
          newSelected.push(student);
        }
      });
      return newSelected;
    });
  };

  const handleSendMessage = async () => {
    if (!auth.currentUser || !messageData.title.trim() || !messageData.content.trim()) {
      return;
    }

    setSending(true);
    setSendResult(null);

    try {
      const timestamp = new Date().toISOString();
      const teacherName = teacherData?.profile?.name || teacherData?.fullName || auth.currentUser.email;

      // Determine recipients
      let recipients = [];
      if (messageData.recipients === 'all') {
        recipients = students.map(student => ({
          uid: student.uid,
          name: student.fullName,
          email: student.email,
          deviceId: student.deviceId
        }));
      } else {
        recipients = selectedStudents.map(student => ({
          uid: student.uid,
          name: student.fullName,
          email: student.email,
          deviceId: student.deviceId
        }));
      }

      // 1. Handle Login Screen Notifications FIRST to get their IDs
      let globalPublicId = null;
      let specificPublicIds = {}; // studentUid -> publicNotificationKey

      const totalSteps = recipients.length * (messageData.showInLoginScreen ? 2 : 1);
      setBulkProgress({
        current: 0,
        total: totalSteps,
        title: 'Sending Messages',
        subtitle: `Delivering to ${recipients.length} students...`,
        isVisible: true
      });

      let completedSteps = 0;

      if (messageData.showInLoginScreen) {
        const publicNotificationRef = ref(db, 'publicNotifications');
        
        if (messageData.recipients === 'all') {
          const newPublicRef = await push(publicNotificationRef, {
            id: `pub_${Date.now()}`,
            title: messageData.title.trim(),
            content: messageData.content.trim(),
            priority: messageData.priority,
            senderName: teacherName,
            timestamp,
            target: 'all'
          });
          globalPublicId = newPublicRef.key;
          // For 'all', we count it as one big step or mark all as done
          completedSteps += recipients.length;
          setBulkProgress(prev => ({ ...prev, current: completedSteps }));
        } else {
          for (const recipient of recipients) {
            if (recipient.deviceId) {
              const newPublicRef = await push(publicNotificationRef, {
                id: `pub_${Date.now()}_${recipient.uid}`,
                title: messageData.title.trim(),
                content: messageData.content.trim(),
                priority: messageData.priority,
                senderName: teacherName,
                timestamp,
                target: 'specific',
                deviceId: recipient.deviceId,
                recipientUid: recipient.uid
              });
              specificPublicIds[recipient.uid] = newPublicRef.key;
            }
            completedSteps++;
            setBulkProgress(prev => ({ ...prev, current: completedSteps }));
          }
        }
      }

      // 2. Send private message to each recipient with linked public notification ID
      for (const recipient of recipients) {
        const message = {
          id: `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          title: messageData.title.trim(),
          content: messageData.content.trim(),
          priority: messageData.priority,
          senderUid: auth.currentUser.uid,
          senderName: teacherName,
          timestamp,
          read: false,
          publicNotificationId: globalPublicId || specificPublicIds[recipient.uid] || null,
          isPublicBroadcast: messageData.recipients === 'all' && messageData.showInLoginScreen
        };

        const messageRef = ref(db, `messages/${recipient.uid}`);
        await push(messageRef, message);
        
        // Send email to student
        if (recipient.email) {
          sendTeacherMessageEmail({
            studentEmail: recipient.email,
            studentName: recipient.name || 'Student',
            teacherName: teacherName,
            title: messageData.title.trim(),
            content: messageData.content.trim()
          });
        }

        completedSteps++;
        setBulkProgress(prev => ({ ...prev, current: completedSteps }));
      }

      setSendResult({
        success: true,
        message: `Message sent successfully to ${recipients.length} student${recipients.length !== 1 ? 's' : ''}!`
      });

      // Reset form
      setMessageData({
        title: '',
        content: '',
        priority: 'normal',
        recipients: 'all'
      });
      setSelectedStudents([]);

      // Close modal after success
      setTimeout(() => {
        setShowModal(false);
        setSendResult(null);
      }, 2000);

    } catch (error) {
      console.error('Error sending message:', error);
      setSendResult({
        success: false,
        message: 'Failed to send message. Please try again.'
      });
    } finally {
      setSending(false);
    }
  };

  const handleStudentSelection = (student) => {
    setSelectedStudents(prev => {
      const isSelected = prev.some(s => s.uid === student.uid);
      if (isSelected) {
        return prev.filter(s => s.uid !== student.uid);
      } else {
        return [...prev, student];
      }
    });
  };

  const selectAllStudents = () => {
    setSelectedStudents(students);
  };

  const clearSelection = () => {
    setSelectedStudents([]);
  };

  return (
    <>
      {/* Trigger Button */}
      <button
        onClick={() => setShowModal(true)}
        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300 transform hover:scale-105 p-6 border border-blue-400/30 group"
      >
        <div className="flex items-center justify-center gap-4">
          <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center group-hover:bg-white/30 transition-all duration-300">
            <MessageCircle className="w-6 h-6 group-hover:scale-110 transition-transform duration-300" />
          </div>
          <div className="flex-1 text-left">
            <h3 className="text-lg font-bold group-hover:text-white/95 transition-colors">Send Message</h3>
            <p className="text-sm text-white/80 group-hover:text-white/90 transition-colors">Communicate with your students</p>
          </div>
          <Send className="w-6 h-6 group-hover:translate-x-1 transition-transform duration-300" />
        </div>
      </button>

      {/* Message Creation Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                  <MessageCircle className="w-6 h-6 text-blue-600" />
                  Create Message
                </h2>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X className="w-6 h-6 text-gray-400" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto max-h-96">
              <div className="space-y-6">
                {/* Message Title */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Message Title *
                  </label>
                  <input
                    type="text"
                    value={messageData.title}
                    onChange={(e) => setMessageData({...messageData, title: e.target.value})}
                    placeholder="Enter message title"
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    maxLength={100}
                  />
                  <p className="text-xs text-gray-500 mt-1">{messageData.title.length}/100 characters</p>
                </div>

                {/* Message Content */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-semibold text-gray-700">
                      Message Content *
                    </label>
                    <button
                      onClick={handleGenerateAIContent}
                      disabled={isGenerating || !messageData.title}
                      className="flex items-center gap-1.5 text-[10px] font-black text-indigo-600 hover:text-indigo-700 disabled:opacity-50 transition-all uppercase tracking-widest"
                    >
                      {isGenerating ? (
                        <div className="w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      AI Draft Message
                    </button>
                  </div>
                  <textarea
                    value={messageData.content}
                    onChange={(e) => setMessageData({...messageData, content: e.target.value})}
                    placeholder="Enter your message..."
                    rows={6}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none"
                    maxLength={1000}
                  />
                  <p className="text-xs text-gray-500 mt-1">{messageData.content.length}/1000 characters</p>
                </div>

                {/* Priority Level */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-3">
                    Priority Level
                  </label>
                  <div className="flex gap-4">
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="priority"
                        value="normal"
                        checked={messageData.priority === 'normal'}
                        onChange={(e) => setMessageData({...messageData, priority: e.target.value})}
                        className="mr-2"
                      />
                      <span className="text-sm text-gray-700">Normal</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="priority"
                        value="high"
                        checked={messageData.priority === 'high'}
                        onChange={(e) => setMessageData({...messageData, priority: e.target.value})}
                        className="mr-2"
                      />
                      <span className="text-sm text-gray-700 flex items-center gap-1">
                        <AlertTriangle className="w-4 h-4 text-red-500" />
                        High Priority
                      </span>
                    </label>
                  </div>
                </div>

                {/* Recipients Selection */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-3">
                    Recipients
                  </label>
                  <div className="space-y-3">
                    <div className="flex gap-4">
                      <label className="flex items-center">
                        <input
                          type="radio"
                          name="recipients"
                          value="all"
                          checked={messageData.recipients === 'all'}
                          onChange={(e) => setMessageData({...messageData, recipients: e.target.value})}
                          className="mr-2"
                        />
                        <span className="text-sm text-gray-700">All Students ({students.length})</span>
                      </label>
                      <label className="flex items-center">
                        <input
                          type="radio"
                          name="recipients"
                          value="specific"
                          checked={messageData.recipients === 'specific'}
                          onChange={(e) => setMessageData({...messageData, recipients: e.target.value})}
                          className="mr-2"
                        />
                        <span className="text-sm text-gray-700">Select Specific Students</span>
                      </label>
                    </div>

                    {messageData.recipients === 'specific' && (
                      <div className="border border-gray-200 rounded-xl p-4 bg-gray-50 space-y-4">
                        <div className="flex flex-col md:flex-row gap-2">
                          <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                              type="text"
                              value={studentSearchQuery}
                              onChange={(e) => setStudentSearchQuery(e.target.value)}
                              placeholder="Search by name, email, enrollment..."
                              className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            />
                          </div>
                          <button
                            onClick={() => setShowAdvancedSearch(!showAdvancedSearch)}
                            className={`px-3 py-2 rounded-lg border flex items-center gap-2 text-sm font-medium transition-all ${
                              showAdvancedSearch 
                                ? 'bg-blue-50 border-blue-200 text-blue-700' 
                                : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            <SlidersHorizontal className="w-4 h-4" />
                            Filters
                          </button>
                        </div>

                        {showAdvancedSearch && (
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 animate-in slide-in-from-top-2 duration-200">
                            <select
                              value={searchFilters.department}
                              onChange={(e) => setSearchFilters({...searchFilters, department: e.target.value})}
                              className="px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="">All Depts</option>
                              {departments.map(dept => <option key={dept} value={dept}>{dept}</option>)}
                            </select>
                            <select
                              value={searchFilters.year}
                              onChange={(e) => setSearchFilters({...searchFilters, year: e.target.value})}
                              className="px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="">All Years</option>
                              {years.map(yr => <option key={yr} value={yr}>Year {yr}</option>)}
                            </select>
                            <select
                              value={searchFilters.semester}
                              onChange={(e) => setSearchFilters({...searchFilters, semester: e.target.value})}
                              className="px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="">All Sems</option>
                              {semesters.map(sem => <option key={sem} value={sem}>Sem {sem}</option>)}
                            </select>
                            <select
                              value={searchFilters.section}
                              onChange={(e) => setSearchFilters({...searchFilters, section: e.target.value})}
                              className="px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="">All Secs</option>
                              {sections.map(sec => <option key={sec} value={sec}>Sec {sec}</option>)}
                            </select>
                          </div>
                        )}

                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-gray-700">
                            Selected: {selectedStudents.length} / {students.length}
                          </span>
                          <div className="flex gap-2">
                            <button
                              onClick={selectAllFiltered}
                              className="text-xs bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg hover:bg-blue-200 transition-colors font-bold"
                            >
                              Select Filtered ({filteredStudents.length})
                            </button>
                            <button
                              onClick={clearSelection}
                              className="text-xs bg-gray-100 text-gray-700 px-3 py-1.5 rounded-lg hover:bg-gray-200 transition-colors font-bold"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                        <div className="max-h-48 overflow-y-auto space-y-1 border-t border-gray-200 pt-2">
                          {filteredStudents.length > 0 ? (
                            filteredStudents.map((student) => (
                              <label key={student.uid} className="flex items-center p-2 hover:bg-white rounded-lg cursor-pointer transition-colors group">
                                <input
                                  type="checkbox"
                                  checked={selectedStudents.some(s => s.uid === student.uid)}
                                  onChange={() => handleStudentSelection(student)}
                                  className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                                />
                                <div className="flex items-center gap-3 ml-3 flex-1">
                                  <div className="w-8 h-8 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center shrink-0">
                                    <span className="text-xs font-bold text-white">
                                      {student.fullName ? student.fullName.charAt(0).toUpperCase() : 'S'}
                                    </span>
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-bold text-gray-900 truncate">{student.fullName}</p>
                                    <div className="flex items-center gap-2 overflow-hidden">
                                      <p className="text-[10px] text-gray-500 truncate">{student.email}</p>
                                      {student.department && (
                                        <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded text-[9px] font-bold shrink-0">
                                          {student.department}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </label>
                            ))
                          ) : (
                            <div className="py-8 text-center">
                              <Search className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                              <p className="text-sm text-gray-500 font-medium">No students found matching filters</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Login Screen Notification Option */}
                <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <div className="pt-0.5">
                      <input
                        type="checkbox"
                        checked={messageData.showInLoginScreen}
                        onChange={(e) => setMessageData({...messageData, showInLoginScreen: e.target.checked})}
                        className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <span className="block text-sm font-bold text-blue-900">Show as Login Screen Notification</span>
                      <span className="block text-xs text-blue-700 mt-1">
                        This message will appear on the first screen (before login) for the targeted student(s).
                        {messageData.recipients === 'specific' && " Only students with registered devices will see this."}
                      </span>
                    </div>
                  </label>
                </div>

                {/* Send Result */}
                {sendResult && (
                  <div className={`p-4 rounded-xl flex items-center space-x-2 ${
                    sendResult.success
                      ? 'bg-green-50 border border-green-200'
                      : 'bg-red-50 border border-red-200'
                  }`}>
                    {sendResult.success ? (
                      <CheckCircle className="w-5 h-5 text-green-600" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-red-600" />
                    )}
                    <span className={`text-sm font-medium ${
                      sendResult.success ? 'text-green-800' : 'text-red-800'
                    }`}>
                      {sendResult.message}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-6 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                  disabled={sending}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendMessage}
                  disabled={sending || !messageData.title.trim() || !messageData.content.trim() ||
                           (messageData.recipients === 'specific' && selectedStudents.length === 0)}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors font-medium flex items-center gap-2"
                >
                  {sending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Send Message
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ModernProgressBar
        isVisible={bulkProgress.isVisible}
        progress={bulkProgress.current}
        total={bulkProgress.total}
        title={bulkProgress.title}
        subtitle={bulkProgress.subtitle}
        onComplete={() => setBulkProgress(prev => ({ ...prev, isVisible: false }))}
      />
    </>
  );
};

export default MessageCreator;