import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, Send, Paperclip, Mic, AlertCircle, CheckCircle, Loader, MessageCircle, Image as ImageIcon, FileText, Music, ArrowLeft, Archive, ArchiveRestore, Trash2, CheckSquare, Square } from 'lucide-react';
import { submitDispute, convertFileToBase64, getStudentDisputes, sendDisputeMessage, listenToDisputeMessages, archiveDispute, getArchivedDisputes, listenToArchivedDisputes, deleteOldestArchivedRecords, bulkArchiveDisputes, archiveResolvedDisputes, deleteDispute, bulkDeleteDisputes } from '../disputeService';
import { auth } from '../firebaseConfig';

const ChatSupportModal = ({ isOpen, onClose, studentData, attendanceHistory, teacherUid, teacherName }) => {
   const [selectedAbsencePeriod, setSelectedAbsencePeriod] = useState(null);
   const [disputeReason, setDisputeReason] = useState('');
   const [attachments, setAttachments] = useState([]);
   const [isRecording, setIsRecording] = useState(false);
   const [recordedAudio, setRecordedAudio] = useState(null);
   const [isSubmitting, setIsSubmitting] = useState(false);
   const [submitMessage, setSubmitMessage] = useState({ type: '', text: '' });
   const [previewFile, setPreviewFile] = useState(null);
   const [activeTab, setActiveTab] = useState('new');
   const [existingDisputes, setExistingDisputes] = useState([]);
   const [archivedDisputes, setArchivedDisputes] = useState([]);
   const [selectedDispute, setSelectedDispute] = useState(null);
   const [loadingDisputes, setLoadingDisputes] = useState(false);
   const [loadingArchived, setLoadingArchived] = useState(false);
   const [selectedArchivedItems, setSelectedArchivedItems] = useState([]);
   const [isDeletingOldest, setIsDeletingOldest] = useState(false);
   const [showAbsenceList, setShowAbsenceList] = useState(false);
   const [messages, setMessages] = useState([]);
   const [messageInput, setMessageInput] = useState('');
   const [sendingMessage, setSendingMessage] = useState(false);
   const [showChat, setShowChat] = useState(false);
   const [chatAttachments, setChatAttachments] = useState([]);
   const [previewingAttachment, setPreviewingAttachment] = useState(null);
   const [selectedDisputeItems, setSelectedDisputeItems] = useState([]);
   const [isBulkArchiving, setIsBulkArchiving] = useState(false);
   const [isAutoArchiving, setIsAutoArchiving] = useState(false);
   const [isDeleting, setIsDeleting] = useState(false);
   const [isBulkDeleting, setIsBulkDeleting] = useState(false);
   const fileInputRef = useRef(null);
   const chatFileInputRef = useRef(null);
   const mediaRecorderRef = useRef(null);
   const audioChunksRef = useRef([]);
   const messagesEndRef = useRef(null);
   const messageUnsubscribeRef = useRef(null);

   const loadExistingDisputes = useCallback(async () => {
     setLoadingDisputes(true);
     try {
       const disputes = await getStudentDisputes(studentData.uid);
       setExistingDisputes(disputes);
     } catch (err) {
       console.error('Error loading disputes:', err);
     } finally {
       setLoadingDisputes(false);
     }
   }, [studentData?.uid]);

   const loadArchivedDisputes = useCallback(async () => {
     setLoadingArchived(true);
     try {
       const disputes = await getArchivedDisputes(studentData.uid, 'student');
       setArchivedDisputes(disputes);
     } catch (err) {
       console.error('Error loading archived disputes:', err);
     } finally {
       setLoadingArchived(false);
     }
   }, [studentData?.uid]);

   useEffect(() => {
     if (isOpen && studentData?.uid) {
       loadExistingDisputes();
       loadArchivedDisputes();
     }
   }, [isOpen, studentData?.uid, loadExistingDisputes, loadArchivedDisputes]);

   useEffect(() => {
     if (selectedDispute?.id) {
       const unsubscribe = listenToDisputeMessages(selectedDispute.id, (msgs) => {
         setMessages(msgs);
       });
       messageUnsubscribeRef.current = unsubscribe;
       return () => {
         if (messageUnsubscribeRef.current) {
           messageUnsubscribeRef.current();
         }
       };
     }
   }, [selectedDispute?.id]);

   useEffect(() => {
     if (messagesEndRef.current) {
       messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
     }
   }, [messages]);

   const getAbsentPeriods = () => {
    if (!attendanceHistory) return [];
    return attendanceHistory.filter(record => record.status === 'absent');
  };

  const absentPeriods = getAbsentPeriods();

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files);
    const maxFileSize = 10 * 1024 * 1024;

    for (const file of files) {
      if (file.size > maxFileSize) {
        setSubmitMessage({
          type: 'error',
          text: `File ${file.name} is too large. Maximum 10MB allowed.`
        });
        continue;
      }

      try {
        const base64File = await convertFileToBase64(file);
        setAttachments(prev => [...prev, base64File]);
      } catch (error) {
        setSubmitMessage({
          type: 'error',
          text: 'Error processing file: ' + error.message
        });
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const base64Audio = reader.result.split(',')[1];
          setRecordedAudio({
            data: base64Audio,
            type: 'audio/webm',
            duration: Math.round(audioChunksRef.current.length / 1000),
            size: audioBlob.size
          });
        };
        reader.readAsDataURL(audioBlob);
        
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      setSubmitMessage({
        type: 'error',
        text: 'Microphone access denied or unavailable'
      });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const previewAttachment = (attachment) => {
    setPreviewFile(attachment);
  };

  const selectAbsencePeriod = (period) => {
    setSelectedAbsencePeriod(period);
  };

  const handleChatFileSelect = async (e) => {
    const files = Array.from(e.target.files);
    const maxFileSize = 10 * 1024 * 1024;

    for (const file of files) {
      if (file.size > maxFileSize) {
        setSubmitMessage({
          type: 'error',
          text: `File ${file.name} is too large. Maximum 10MB allowed.`
        });
        continue;
      }

      try {
        const base64File = await convertFileToBase64(file);
        setChatAttachments(prev => [...prev, base64File]);
      } catch (error) {
        setSubmitMessage({
          type: 'error',
          text: 'Error processing file: ' + error.message
        });
      }
    }

    if (chatFileInputRef.current) {
      chatFileInputRef.current.value = '';
    }
  };

  const removeChatAttachment = (index) => {
    setChatAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSendMessage = async () => {
    if ((!messageInput.trim() && chatAttachments.length === 0) || !selectedDispute?.id) return;

    setSendingMessage(true);
    try {
      const currentUser = auth.currentUser;
      const result = await sendDisputeMessage(
        selectedDispute.id,
        currentUser?.uid,
        studentData?.fullName || studentData?.name || 'Student',
        'student',
        messageInput.trim(),
        chatAttachments
      );

      if (result.success) {
        setMessageInput('');
        setChatAttachments([]);
      } else {
        console.error('Failed to send message:', result.message);
      }
    } catch (err) {
      console.error('Error sending message:', err);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleArchiveDispute = async (disputeId) => {
    try {
      const result = await archiveDispute(disputeId, true);
      if (result.success) {
        // Remove from existing disputes and add to archived
        const disputeToArchive = existingDisputes.find(d => d.id === disputeId);
        if (disputeToArchive) {
          setExistingDisputes(prev => prev.filter(d => d.id !== disputeId));
          setArchivedDisputes(prev => [disputeToArchive, ...prev]);
        }
        if (selectedDispute?.id === disputeId) {
          setSelectedDispute(null);
          setMessages([]);
        }
      }
    } catch (error) {
      console.error('Error archiving dispute:', error);
    }
  };

  const handleUnarchiveDispute = async (disputeId) => {
    try {
      const result = await archiveDispute(disputeId, false);
      if (result.success) {
        // Remove from archived and add to existing
        const disputeToUnarchive = archivedDisputes.find(d => d.id === disputeId);
        if (disputeToUnarchive) {
          setArchivedDisputes(prev => prev.filter(d => d.id !== disputeId));
          setExistingDisputes(prev => [disputeToUnarchive, ...prev]);
        }
      }
    } catch (error) {
      console.error('Error unarchiving dispute:', error);
    }
  };

  const handleDeleteOldestArchived = async () => {
    setIsDeletingOldest(true);
    try {
      const result = await deleteOldestArchivedRecords(studentData.uid, 'student', 30);
      if (result.success) {
        // Reload archived disputes
        await loadArchivedDisputes();
        setSelectedArchivedItems([]);
      } else {
        console.error('Failed to delete oldest records:', result.message);
      }
    } catch (error) {
      console.error('Error deleting oldest records:', error);
    } finally {
      setIsDeletingOldest(false);
    }
  };

  const toggleArchivedSelection = (disputeId) => {
    setSelectedArchivedItems(prev =>
      prev.includes(disputeId)
        ? prev.filter(id => id !== disputeId)
        : [...prev, disputeId]
    );
  };

  const handleBulkArchive = async () => {
    if (selectedArchivedItems.length === 0) return;

    try {
      const promises = selectedArchivedItems.map(id => archiveDispute(id, false));
      await Promise.all(promises);

      // Update state
      const disputesToUnarchive = archivedDisputes.filter(d => selectedArchivedItems.includes(d.id));
      setArchivedDisputes(prev => prev.filter(d => !selectedArchivedItems.includes(d.id)));
      setExistingDisputes(prev => [...disputesToUnarchive, ...prev]);
      setSelectedArchivedItems([]);
    } catch (error) {
      console.error('Error bulk unarchiving:', error);
    }
  };

  const toggleDisputeSelection = (disputeId) => {
    setSelectedDisputeItems(prev =>
      prev.includes(disputeId)
        ? prev.filter(id => id !== disputeId)
        : [...prev, disputeId]
    );
  };

  const handleBulkArchiveDisputes = async () => {
    if (selectedDisputeItems.length === 0) return;

    setIsBulkArchiving(true);
    try {
      const result = await bulkArchiveDisputes(selectedDisputeItems);
      if (result.success) {
        // Remove from existing disputes
        setExistingDisputes(prev => prev.filter(d => !selectedDisputeItems.includes(d.id)));
        setSelectedDisputeItems([]);
        if (selectedDispute && selectedDisputeItems.includes(selectedDispute.id)) {
          setSelectedDispute(null);
          setMessages([]);
        }
      }
    } catch (error) {
      console.error('Error bulk archiving disputes:', error);
    } finally {
      setIsBulkArchiving(false);
    }
  };

  const handleAutoArchiveResolved = async () => {
    setIsAutoArchiving(true);
    try {
      const result = await archiveResolvedDisputes(existingDisputes);
      if (result.success && result.count > 0) {
        setSubmitMessage({ type: 'success', text: `Auto-archived ${result.count} resolved dispute(s)` });
        setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
        await loadExistingDisputes();
      } else if (result.success && result.count === 0) {
        setSubmitMessage({ type: 'info', text: 'No resolved disputes to archive' });
        setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
      } else {
        setSubmitMessage({ type: 'error', text: result.message });
        setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      console.error('Error auto-archiving resolved disputes:', error);
      setSubmitMessage({ type: 'error', text: 'Error archiving disputes' });
      setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
    } finally {
      setIsAutoArchiving(false);
    }
  };

  const handleDeleteDispute = async (disputeId) => {
    if (!window.confirm('Are you sure you want to delete this dispute? This action cannot be undone.')) {
      return;
    }

    setIsDeleting(true);
    try {
      const result = await deleteDispute(disputeId);
      if (result.success) {
        setSubmitMessage({ type: 'success', text: 'Dispute deleted successfully' });
        setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
        await loadExistingDisputes();
        if (selectedDispute?.id === disputeId) {
          setSelectedDispute(null);
          setMessages([]);
        }
      } else {
        setSubmitMessage({ type: 'error', text: result.message });
        setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      console.error('Error deleting dispute:', error);
      setSubmitMessage({ type: 'error', text: 'Error deleting dispute' });
      setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleBulkDeleteDisputes = async () => {
    if (selectedDisputeItems.length === 0) return;
    
    if (!window.confirm(`Delete ${selectedDisputeItems.length} dispute(s)? This action cannot be undone.`)) {
      return;
    }

    setIsBulkDeleting(true);
    try {
      const result = await bulkDeleteDisputes(selectedDisputeItems);
      if (result.success) {
        setSubmitMessage({ type: 'success', text: `Deleted ${selectedDisputeItems.length} dispute(s)` });
        setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
        setExistingDisputes(prev => prev.filter(d => !selectedDisputeItems.includes(d.id)));
        setSelectedDisputeItems([]);
        if (selectedDispute && selectedDisputeItems.includes(selectedDispute.id)) {
          setSelectedDispute(null);
          setMessages([]);
        }
      } else {
        setSubmitMessage({ type: 'error', text: result.message });
        setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      console.error('Error bulk deleting disputes:', error);
      setSubmitMessage({ type: 'error', text: 'Error deleting disputes' });
      setTimeout(() => setSubmitMessage({ type: '', text: '' }), 3000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleSubmitDispute = async () => {
    if (!selectedAbsencePeriod) {
      setSubmitMessage({ type: 'error', text: 'Please select an absence period' });
      return;
    }

    const existingDispute = existingDisputes.find(d => 
      (d.periodId === selectedAbsencePeriod.sessionId || d.periodId === selectedAbsencePeriod.id) &&
      d.periodDate === (selectedAbsencePeriod.timestamp || selectedAbsencePeriod.date)
    );

    if (existingDispute) {
      setSubmitMessage({ 
        type: 'error', 
        text: 'You have already submitted a dispute for this absence. View it in the History tab.' 
      });
      return;
    }

    if (!disputeReason.trim()) {
      setSubmitMessage({ type: 'error', text: 'Please provide a reason for your dispute' });
      return;
    }

    if (disputeReason.trim().length < 10) {
      setSubmitMessage({ type: 'error', text: 'Reason must be at least 10 characters' });
      return;
    }

    setIsSubmitting(true);
    setSubmitMessage({ type: '', text: '' });

    try {
      const result = await submitDispute(
        studentData.uid,
        studentData.fullName || studentData.name || 'Unknown Student',
        {
          id: selectedAbsencePeriod.sessionId || selectedAbsencePeriod.id,
          subject: selectedAbsencePeriod.subject,
          date: selectedAbsencePeriod.timestamp || new Date().toISOString(),
          teacherUid: selectedAbsencePeriod.teacherUid || teacherUid,
          teacherName: selectedAbsencePeriod.teacherName || teacherName || 'Unknown Teacher'
        },
        {
          studentEmail: studentData.email || '',
          studentPhone: studentData.phone || '',
          studentId: studentData.enrollmentNo || studentData.studentId || '',
          studentClass: studentData.course || studentData.class || '',
          studentDepartment: studentData.department || '',
          studentSection: studentData.section || '',
          studentSemester: studentData.yearSemester || studentData.semester || '',
          studentYear: studentData.yearOfStudy || studentData.year || '',
          studentEnrollment: studentData.enrollmentNo || '',
          studentGroup: studentData.group || '',
          studentRollNo: studentData.rollNo || '',
          reason: disputeReason,
          attachments: attachments.map(a => ({ data: a.data, type: a.type, size: a.size })),
          attachmentNames: attachments.map(a => a.name),
          audioData: recordedAudio ? { data: recordedAudio.data, type: recordedAudio.type } : null
        }
      );

      if (result.success) {
        setSubmitMessage({
          type: 'success',
          text: 'Dispute submitted successfully! You will receive a response within 24 hours.'
        });

        setTimeout(() => {
          resetForm();
          onClose();
        }, 2000);
      } else {
        setSubmitMessage({
          type: 'error',
          text: 'Failed to submit dispute. Please try again.'
        });
      }
    } catch (error) {
      setSubmitMessage({
        type: 'error',
        text: 'Error submitting dispute: ' + error.message
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setSelectedAbsencePeriod(null);
    setDisputeReason('');
    setAttachments([]);
    setRecordedAudio(null);
    setSubmitMessage({ type: '', text: '' });
  };

  if (!isOpen) return null;

  const getFileIcon = (type) => {
    if (type.startsWith('image/')) return <ImageIcon size={16} className="text-blue-500" />;
    if (type === 'application/pdf') return <FileText size={16} className="text-red-500" />;
    if (type.startsWith('audio/')) return <Music size={16} className="text-purple-500" />;
    return <Paperclip size={16} className="text-gray-500" />;
  };

  const getThumbnail = (attachment) => {
    if (attachment.type.startsWith('image/')) {
      return `data:${attachment.type};base64,${attachment.data}`;
    }
    return null;
  };

  return (
    <div className={`fixed inset-0 z-50 transition-opacity ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
      {/* Overlay */}
      <div 
        className="absolute inset-0 bg-black bg-opacity-40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Bottom Sheet */}
      <div className="fixed bottom-0 left-0 right-0 bg-white rounded-t-3xl shadow-2xl max-w-2xl mx-auto w-full max-h-[95vh] flex flex-col animate-in slide-in-from-bottom">
        {/* Handle Bar */}
        <div className="flex justify-center pt-2 pb-1">
          <div className="w-12 h-1 bg-gray-300 rounded-full"></div>
        </div>

        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Attendance Support</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition"
          >
            <X size={24} />
          </button>
        </div>

        {/* Tabs */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 pt-2 flex gap-1">
          <button
            onClick={() => setActiveTab('new')}
            className={`px-4 py-3 font-medium text-sm transition-colors border-b-2 ${
              activeTab === 'new'
                ? 'text-blue-600 border-blue-600'
                : 'text-gray-600 border-transparent hover:text-gray-900'
            }`}
          >
            New Dispute
          </button>
          <button
            onClick={() => setActiveTab('existing')}
            className={`px-4 py-3 font-medium text-sm transition-colors border-b-2 ${
              activeTab === 'existing'
                ? 'text-blue-600 border-blue-600'
                : 'text-gray-600 border-transparent hover:text-gray-900'
            }`}
          >
            History ({existingDisputes.length})
          </button>
          <button
            onClick={() => setActiveTab('archive')}
            className={`px-4 py-3 font-medium text-sm transition-colors border-b-2 ${
              activeTab === 'archive'
                ? 'text-blue-600 border-blue-600'
                : 'text-gray-600 border-transparent hover:text-gray-900'
            }`}
          >
            Archive ({archivedDisputes.length})
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {activeTab === 'new' ? (
            <div className="p-6 space-y-6 pb-32">
              {/* Select Absence */}
              <div className="space-y-3">
                <label className="block text-sm font-semibold text-gray-900">
                  Which class were you absent from?
                </label>
                {absentPeriods.length > 0 ? (
                  <div className="space-y-2">
                    {selectedAbsencePeriod && (
                      <div className="p-4 bg-blue-50 border border-blue-300 rounded-xl flex items-start justify-between">
                        <div className="flex-1">
                          <div className="font-semibold text-gray-900">{selectedAbsencePeriod.subject}</div>
                          <div className="text-sm text-gray-600 mt-1">
                            {selectedAbsencePeriod.period || selectedAbsencePeriod.time} • {new Date(selectedAbsencePeriod.timestamp).toLocaleDateString()}
                          </div>
                        </div>
                        <button
                          onClick={() => setShowAbsenceList(!showAbsenceList)}
                          className="text-blue-600 hover:text-blue-700 font-medium text-sm"
                        >
                          Change
                        </button>
                      </div>
                    )}
                    
                    {(showAbsenceList || !selectedAbsencePeriod) && (
                      <div className="space-y-2">
                        {absentPeriods.map((period) => (
                          <button
                            key={period.id}
                            onClick={() => {
                              selectAbsencePeriod(period);
                              setShowAbsenceList(false);
                            }}
                            className={`w-full text-left p-4 rounded-xl border-2 transition ${
                              selectedAbsencePeriod?.id === period.id
                                ? 'border-blue-600 bg-blue-50'
                                : 'border-gray-200 bg-white hover:border-blue-300'
                            }`}
                          >
                            <div className="font-semibold text-gray-900">{period.subject}</div>
                            <div className="text-sm text-gray-600 mt-1">
                              {period.period || period.time} • {new Date(period.timestamp).toLocaleDateString()}
                            </div>
                            {period.location && (
                              <div className="text-xs text-gray-500 mt-1">📍 {period.location}</div>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 bg-gray-100 rounded-xl text-gray-600 text-sm text-center py-6">
                    No absence records to dispute
                  </div>
                )}
              </div>

              {/* Reason */}
              {selectedAbsencePeriod && (
                <>
                  <div className="space-y-3">
                    <label className="block text-sm font-semibold text-gray-900">
                      What's your explanation?
                    </label>
                    <textarea
                      value={disputeReason}
                      onChange={(e) => setDisputeReason(e.target.value)}
                      placeholder="Explain why you believe this absence is incorrect..."
                      className="w-full p-4 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                      rows={4}
                      maxLength={1000}
                    />
                    <div className="text-right text-xs text-gray-500">
                      {disputeReason.length}/1000
                    </div>
                  </div>

                  {/* File Preview Section */}
                  {attachments.length > 0 && (
                    <div className="space-y-3">
                      <label className="block text-sm font-semibold text-gray-900">
                        Attached evidence ({attachments.length})
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        {attachments.map((attachment, idx) => {
                          const thumbnail = getThumbnail(attachment);
                          return (
                            <div
                              key={idx}
                              className="relative group rounded-xl overflow-hidden border border-gray-200 bg-gray-50 h-32 cursor-pointer hover:shadow-md transition"
                              onClick={() => previewAttachment(attachment)}
                            >
                              {thumbnail ? (
                                <img
                                  src={thumbnail}
                                  alt={attachment.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center bg-gray-100 gap-2">
                                  {getFileIcon(attachment.type)}
                                  <span className="text-xs text-gray-700 text-center px-2 line-clamp-2">
                                    {attachment.name}
                                  </span>
                                </div>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeAttachment(idx);
                                }}
                                className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {recordedAudio && (
                    <div className="space-y-3">
                      <label className="block text-sm font-semibold text-gray-900">
                        🎙️ Audio explanation
                      </label>
                      <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                        <audio
                          src={`data:${recordedAudio.type};base64,${recordedAudio.data}`}
                          controls
                          className="w-full"
                        />
                        <button
                          onClick={() => setRecordedAudio(null)}
                          className="mt-3 text-sm text-red-600 hover:text-red-700 font-medium"
                        >
                          Remove Recording
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex gap-2">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 hover:bg-gray-200 rounded-xl transition font-medium"
                      disabled={isSubmitting}
                    >
                      <Paperclip size={18} />
                      Add File
                    </button>
                    <button
                      onClick={isRecording ? stopRecording : startRecording}
                      className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl transition font-medium ${
                        isRecording
                          ? 'bg-red-500 hover:bg-red-600 text-white'
                          : 'bg-gray-100 hover:bg-gray-200'
                      }`}
                      disabled={isSubmitting}
                    >
                      <Mic size={18} />
                      {isRecording ? 'Stop' : 'Record'}
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    onChange={handleFileSelect}
                    className="hidden"
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.xlsx,.xls"
                  />

                  {/* Status Message */}
                  {submitMessage.text && (
                    <div
                      className={`p-4 rounded-xl flex gap-3 items-start ${
                        submitMessage.type === 'error'
                          ? 'bg-red-50 border border-red-200'
                          : 'bg-green-50 border border-green-200'
                      }`}
                    >
                      {submitMessage.type === 'error' ? (
                        <AlertCircle size={20} className="text-red-600 flex-shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle size={20} className="text-green-600 flex-shrink-0 mt-0.5" />
                      )}
                      <p
                        className={
                          submitMessage.type === 'error' ? 'text-red-800 text-sm' : 'text-green-800 text-sm'
                        }
                      >
                        {submitMessage.text}
                      </p>
                    </div>
                  )}

                  {/* Submit Button - Fixed at bottom */}
                  <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-6 max-w-2xl mx-auto">
                    <button
                      onClick={handleSubmitDispute}
                      disabled={isSubmitting || !disputeReason.trim()}
                      className={`w-full px-4 py-3 rounded-xl transition font-semibold flex items-center justify-center gap-2 ${
                        isSubmitting || !disputeReason.trim()
                          ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader size={18} className="animate-spin" />
                          Submitting...
                        </>
                      ) : (
                        <>
                          <Send size={18} />
                          Submit Dispute
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* History Tab */
            <div className="flex flex-col h-full">
              {selectedDispute && !showChat ? (
                /* Dispute Detail View */
                <div className="p-6 space-y-4 pb-20 overflow-y-auto">
                  <button
                    onClick={() => {
                      setSelectedDispute(null);
                      setMessages([]);
                    }}
                    className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-medium mb-4"
                  >
                    <ArrowLeft size={18} />
                    Back to Disputes
                  </button>

                  <div className="bg-white border-2 border-blue-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-gray-900">{selectedDispute.periodSubject}</h3>
                        <p className="text-sm text-gray-600 mt-1">
                          {new Date(selectedDispute.periodDate).toLocaleDateString()} • {selectedDispute.periodTeacherName}
                        </p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                        selectedDispute.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                        selectedDispute.status === 'resolved' ? 'bg-green-100 text-green-800' :
                        'bg-red-100 text-red-800'
                      }`}>
                        {selectedDispute.status}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-600 mb-1">Your explanation:</p>
                      <p className="text-sm text-gray-700">{selectedDispute.reason}</p>
                    </div>
                    {selectedDispute.response && (
                      <div className="border-t pt-3">
                        <div className="flex items-center gap-2 mb-2">
                          <CheckCircle size={16} className="text-green-600" />
                          <p className="text-xs font-semibold text-green-800">Teacher's Response</p>
                        </div>
                        <div className="bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-200 rounded-xl p-4">
                          <p className="text-sm text-green-900 leading-relaxed">{selectedDispute.response}</p>
                          <div className="mt-2 text-xs text-green-700">
                            Response from: {selectedDispute.periodTeacherName}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowChat(true)}
                      className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition font-medium flex items-center justify-center gap-2"
                    >
                      <MessageCircle size={18} />
                      Continue Chat with Teacher
                    </button>
                    <button
                      onClick={() => handleArchiveDispute(selectedDispute.id)}
                      className="px-4 py-3 bg-gray-600 text-white rounded-xl hover:bg-gray-700 transition font-medium flex items-center justify-center gap-2"
                    >
                      <Archive size={18} />
                      Archive
                    </button>
                  </div>
                </div>
              ) : selectedDispute && showChat ? (
                /* Chat View */
                <div className="flex flex-col h-full">
                  {/* Chat Header */}
                  <div className="border-b border-gray-200 p-4 bg-blue-50">
                    <button
                      onClick={() => setShowChat(false)}
                      className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-medium mb-3"
                    >
                      <ArrowLeft size={18} />
                      Back
                    </button>
                    <div>
                      <h3 className="font-semibold text-gray-900">{selectedDispute.periodSubject}</h3>
                      <p className="text-sm text-gray-600">{selectedDispute.periodTeacherName}</p>
                    </div>
                  </div>

                  {/* Messages List */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50">
                    {messages.length === 0 ? (
                      <div className="text-center text-gray-500 py-8">
                        <MessageCircle size={32} className="mx-auto mb-2 text-gray-300" />
                        <p className="text-sm">No messages yet. Start a conversation!</p>
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const isCurrentUser = msg.senderId === auth.currentUser?.uid;
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isCurrentUser ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-xs ${
                                isCurrentUser
                                  ? 'bg-blue-600 text-white rounded-br-none'
                                  : 'bg-white text-gray-900 border border-gray-200 rounded-bl-none'
                              } px-4 py-2 rounded-xl`}
                            >
                              {!isCurrentUser && (
                                <p className="text-xs font-semibold mb-1 opacity-75">{msg.senderName}</p>
                              )}
                              {msg.message && (
                                <p className="text-sm">{msg.message}</p>
                              )}
                              
                              {/* Attachments Preview */}
                              {msg.attachments && msg.attachments.length > 0 && (
                                <div className="mt-2 space-y-2">
                                  {msg.attachments.map((att, idx) => {
                                    const thumbnail = att.type.startsWith('image/') ? `data:${att.type};base64,${att.data}` : null;
                                    return (
                                      <button
                                        key={idx}
                                        onClick={() => setPreviewingAttachment(att)}
                                        className="block w-full text-left"
                                      >
                                        {thumbnail ? (
                                          <img
                                            src={thumbnail}
                                            alt={att.name}
                                            className="max-w-full h-auto rounded-lg cursor-pointer hover:opacity-80 transition"
                                          />
                                        ) : (
                                          <div className="bg-gray-200 bg-opacity-30 p-2 rounded-lg flex items-center gap-2 cursor-pointer hover:bg-opacity-50 transition">
                                            {att.type === 'application/pdf' ? (
                                              <FileText size={16} />
                                            ) : att.type.startsWith('audio/') ? (
                                              <Music size={16} />
                                            ) : (
                                              <Paperclip size={16} />
                                            )}
                                            <span className="text-xs truncate">{att.name}</span>
                                          </div>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <p className={`text-xs mt-2 ${isCurrentUser ? 'text-blue-100' : 'text-gray-500'}`}>
                                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Message Input */}
                  <div className="border-t border-gray-200 bg-white space-y-2">
                    {/* Chat Attachments Preview */}
                    {chatAttachments.length > 0 && (
                      <div className="px-4 pt-3 border-b border-gray-200">
                        <div className="grid grid-cols-2 gap-2">
                          {chatAttachments.map((att, idx) => {
                            const thumbnail = att.type.startsWith('image/') ? `data:${att.type};base64,${att.data}` : null;
                            return (
                              <div
                                key={idx}
                                className="relative group rounded-lg overflow-hidden border border-gray-200 bg-gray-50 h-20"
                              >
                                {thumbnail ? (
                                  <img
                                    src={thumbnail}
                                    alt={att.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center bg-gray-100 gap-1">
                                    {getFileIcon(att.type)}
                                    <span className="text-xs text-gray-600 text-center px-1 line-clamp-1">
                                      {att.name}
                                    </span>
                                  </div>
                                )}
                                <button
                                  onClick={() => removeChatAttachment(idx)}
                                  className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="p-4 space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={messageInput}
                          onChange={(e) => setMessageInput(e.target.value)}
                          onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                          placeholder="Type your message..."
                          className="flex-1 px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          disabled={sendingMessage}
                        />
                        <button
                          onClick={() => chatFileInputRef.current?.click()}
                          className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-xl transition"
                          disabled={sendingMessage}
                        >
                          <Paperclip size={18} className="text-gray-600" />
                        </button>
                        <button
                          onClick={handleSendMessage}
                          disabled={(!messageInput.trim() && chatAttachments.length === 0) || sendingMessage}
                          className={`px-4 py-2 rounded-xl transition flex items-center gap-2 font-medium ${
                            (!messageInput.trim() && chatAttachments.length === 0) || sendingMessage
                              ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                              : 'bg-blue-600 text-white hover:bg-blue-700'
                          }`}
                        >
                          {sendingMessage ? (
                            <Loader size={18} className="animate-spin" />
                          ) : (
                            <Send size={18} />
                          )}
                        </button>
                      </div>
                    </div>

                    <input
                      ref={chatFileInputRef}
                      type="file"
                      multiple
                      onChange={handleChatFileSelect}
                      className="hidden"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.xlsx,.xls,.mp3,.wav,.webm"
                    />
                  </div>
                </div>
              ) : activeTab === 'archive' ? (
                /* Archive Tab */
                <div className="flex flex-col h-full">
                  {/* Archive Header with Actions */}
                  <div className="p-4 border-b border-gray-200 bg-gray-50">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <Archive size={20} className="text-gray-600" />
                        <h3 className="font-semibold text-gray-900">Archived Disputes</h3>
                      </div>
                      <div className="flex gap-2 flex-wrap flex-shrink-0">
                        {selectedArchivedItems.length > 0 && (
                          <>
                            <button
                              onClick={handleBulkArchive}
                              className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition flex items-center gap-1"
                            >
                              <ArchiveRestore size={14} />
                              Unarchive ({selectedArchivedItems.length})
                            </button>
                            <button
                              onClick={handleBulkDeleteDisputes}
                              disabled={isBulkDeleting}
                              className={`px-3 py-1.5 text-sm rounded-lg transition flex items-center gap-1 ${
                                isBulkDeleting
                                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                  : 'bg-red-600 text-white hover:bg-red-700'
                              }`}
                            >
                              {isBulkDeleting ? (
                                <Loader size={14} className="animate-spin" />
                              ) : (
                                <Trash2 size={14} />
                              )}
                              Delete ({selectedArchivedItems.length})
                            </button>
                          </>
                        )}
                        <button
                          onClick={handleDeleteOldestArchived}
                          disabled={isDeletingOldest || archivedDisputes.length < 30}
                          className={`px-3 py-1.5 text-sm rounded-lg transition flex items-center gap-1 ${
                            isDeletingOldest || archivedDisputes.length < 30
                              ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                              : 'bg-red-600 text-white hover:bg-red-700'
                          }`}
                        >
                          {isDeletingOldest ? (
                            <Loader size={14} className="animate-spin" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                          Delete Oldest 30
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Archive Content */}
                  {loadingArchived ? (
                    <div className="text-center py-12">
                      <Loader size={24} className="animate-spin mx-auto mb-2" />
                      <p className="text-gray-600">Loading archived disputes...</p>
                    </div>
                  ) : archivedDisputes.length > 0 ? (
                    <div className="p-6 space-y-3 overflow-y-auto pb-20">
                      {archivedDisputes.map((dispute) => (
                        <div
                          key={dispute.id}
                          className={`p-4 rounded-xl border-2 transition ${
                            selectedArchivedItems.includes(dispute.id)
                              ? 'border-blue-600 bg-blue-50'
                              : 'border-gray-200 bg-white hover:border-blue-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 flex-1">
                              <button
                                onClick={() => toggleArchivedSelection(dispute.id)}
                                className="text-blue-600 hover:text-blue-700"
                              >
                                {selectedArchivedItems.includes(dispute.id) ? (
                                  <CheckSquare size={20} />
                                ) : (
                                  <Square size={20} />
                                )}
                              </button>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2">
                                  <h3 className="font-semibold text-gray-900">{dispute.periodSubject}</h3>
                                  <span className={`px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${
                                    dispute.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                    dispute.status === 'resolved' ? 'bg-green-100 text-green-800' :
                                    'bg-red-100 text-red-800'
                                  }`}>
                                    {dispute.status}
                                  </span>
                                </div>
                                <p className="text-sm text-gray-600">
                                  {new Date(dispute.periodDate).toLocaleDateString()} • {dispute.periodTeacherName}
                                </p>
                                <p className="text-sm text-gray-700 mt-1 line-clamp-1">{dispute.reason}</p>
                                <p className="text-xs text-gray-500 mt-1">
                                  Archived: {new Date(dispute.archivedAt || dispute.timestamp).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <button
                                onClick={() => handleUnarchiveDispute(dispute.id)}
                                className="p-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition"
                                title="Unarchive"
                              >
                                <ArchiveRestore size={18} />
                              </button>
                              <button
                                onClick={() => handleDeleteDispute(dispute.id)}
                                disabled={isDeleting}
                                className="p-2 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition"
                                title="Delete"
                              >
                                <Trash2 size={18} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12">
                      <Archive size={48} className="mx-auto text-gray-300 mb-3" />
                      <p className="text-gray-600 font-medium">No archived disputes</p>
                      <p className="text-sm text-gray-500 mt-1">Archived disputes will appear here</p>
                    </div>
                  )}
                </div>
              ) : loadingDisputes ? (
                <div className="text-center py-12">
                  <Loader size={24} className="animate-spin mx-auto mb-2" />
                  <p className="text-gray-600">Loading disputes...</p>
                </div>
              ) : existingDisputes.length > 0 ? (
                <div className="flex flex-col h-full">
                  {/* Header with Actions */}
                  <div className="p-4 border-b border-gray-200 bg-gray-50">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <MessageCircle size={20} className="text-gray-600" />
                        <h3 className="font-semibold text-gray-900">Active Disputes ({existingDisputes.length})</h3>
                      </div>
                      <div className="flex gap-2 flex-wrap flex-shrink-0">
                        {selectedDisputeItems.length > 0 && (
                          <>
                            <button
                              onClick={handleBulkArchiveDisputes}
                              disabled={isBulkArchiving}
                              className={`px-3 py-1.5 text-sm rounded-lg transition flex items-center gap-1 ${
                                isBulkArchiving
                                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                  : 'bg-blue-600 text-white hover:bg-blue-700'
                              }`}
                            >
                              {isBulkArchiving ? (
                                <Loader size={14} className="animate-spin" />
                              ) : (
                                <Archive size={14} />
                              )}
                              Archive ({selectedDisputeItems.length})
                            </button>
                            <button
                              onClick={handleBulkDeleteDisputes}
                              disabled={isBulkDeleting}
                              className={`px-3 py-1.5 text-sm rounded-lg transition flex items-center gap-1 ${
                                isBulkDeleting
                                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                  : 'bg-red-600 text-white hover:bg-red-700'
                              }`}
                            >
                              {isBulkDeleting ? (
                                <Loader size={14} className="animate-spin" />
                              ) : (
                                <Trash2 size={14} />
                              )}
                              Delete ({selectedDisputeItems.length})
                            </button>
                          </>
                        )}
                        <button
                          onClick={handleAutoArchiveResolved}
                          disabled={isAutoArchiving || !existingDisputes.some(d => d.status === 'resolved')}
                          className={`px-3 py-1.5 text-sm rounded-lg transition flex items-center gap-1 ${
                            isAutoArchiving || !existingDisputes.some(d => d.status === 'resolved')
                              ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                              : 'bg-green-600 text-white hover:bg-green-700'
                          }`}
                        >
                          {isAutoArchiving ? (
                            <Loader size={14} className="animate-spin" />
                          ) : (
                            <Archive size={14} />
                          )}
                          Archive Resolved
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Disputes List */}
                  <div className="p-6 space-y-3 overflow-y-auto pb-20">
                    {existingDisputes.map((dispute) => (
                      <div
                        key={dispute.id}
                        className={`p-4 rounded-xl border-2 transition ${
                          selectedDisputeItems.includes(dispute.id)
                            ? 'border-blue-600 bg-blue-50'
                            : 'border-gray-200 bg-white hover:border-blue-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 flex-1">
                            <button
                              onClick={() => toggleDisputeSelection(dispute.id)}
                              className="text-blue-600 hover:text-blue-700 flex-shrink-0"
                            >
                              {selectedDisputeItems.includes(dispute.id) ? (
                                <CheckSquare size={20} />
                              ) : (
                                <Square size={20} />
                              )}
                            </button>
                            <button
                              onClick={() => {
                                setSelectedDispute(dispute);
                                setShowChat(false);
                                setMessages([]);
                              }}
                              className="flex-1 text-left"
                            >
                              <div className="flex items-center gap-2 mb-2">
                                <h3 className="font-semibold text-gray-900">{dispute.periodSubject}</h3>
                                <span className={`px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${
                                  dispute.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                  dispute.status === 'resolved' ? 'bg-green-100 text-green-800' :
                                  'bg-red-100 text-red-800'
                                }`}>
                                  {dispute.status}
                                </span>
                                {dispute.response && (
                                  <span className="px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap bg-green-100 text-green-800">
                                    ✓ Responded
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-gray-600">
                                {new Date(dispute.periodDate).toLocaleDateString()} • {dispute.periodTeacherName}
                              </p>
                              <p className="text-sm text-gray-700 mt-1 line-clamp-1">{dispute.reason}</p>
                              {dispute.response && (
                                <p className="text-xs text-green-700 mt-1 line-clamp-1">
                                  💬 Teacher has responded
                                </p>
                              )}
                            </button>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteDispute(dispute.id);
                              }}
                              disabled={isDeleting}
                              className="p-2 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition"
                              title="Delete"
                            >
                              <Trash2 size={18} />
                            </button>
                            <div className="flex flex-col items-center gap-1">
                              {dispute.response && <CheckCircle size={16} className="text-green-600" />}
                              <MessageCircle size={18} className="text-gray-400" />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-12">
                  <MessageCircle size={48} className="mx-auto mb-4 text-gray-300" />
                  <p className="text-gray-600 font-medium">No disputes yet</p>
                  <p className="text-sm text-gray-500 mt-1">Submit your first dispute in the New Dispute tab</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Preview Modal */}
      {(previewFile || previewingAttachment) && (
        <div className="fixed inset-0 bg-black bg-opacity-75 z-60 flex items-center justify-center p-4" onClick={() => {
          setPreviewFile(null);
          setPreviewingAttachment(null);
        }}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center p-4 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 truncate">
                {(previewFile || previewingAttachment)?.name}
              </h3>
              <button
                onClick={() => {
                  setPreviewFile(null);
                  setPreviewingAttachment(null);
                }}
                className="p-2 hover:bg-gray-100 rounded-full transition"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 max-h-[75vh] overflow-auto flex items-center justify-center bg-gray-50">
              {(previewFile || previewingAttachment)?.type.startsWith('image/') ? (
                <img
                  src={`data:${(previewFile || previewingAttachment)?.type};base64,${(previewFile || previewingAttachment)?.data}`}
                  alt={(previewFile || previewingAttachment)?.name}
                  className="max-w-full h-auto rounded-lg"
                />
              ) : (previewFile || previewingAttachment)?.type === 'application/pdf' ? (
                <iframe
                  src={`data:${(previewFile || previewingAttachment)?.type};base64,${(previewFile || previewingAttachment)?.data}`}
                  className="w-full h-[600px]"
                  title={(previewFile || previewingAttachment)?.name}
                />
              ) : (
                <div className="text-center text-gray-500 py-12">
                  <FileText size={48} className="mx-auto mb-3 text-gray-400" />
                  <p className="font-medium">Preview not available</p>
                  <p className="text-sm mt-1">File type not supported for preview</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatSupportModal;
