import React, { useState, useEffect, useRef } from 'react';
import { X, MessageCircle, Download, AlertCircle, CheckCircle, FileText, Loader, Reply, ArrowLeft, Send, Archive, ArchiveRestore, Trash2, CheckSquare, Square, Zap, BarChart3, Activity, Search } from 'lucide-react';
import { listenToTeacherDisputes, updateDisputeStatus, addDisputeResponse, convertBase64ToBlob, sendDisputeMessage, listenToDisputeMessages, archiveDispute, listenToArchivedDisputes, deleteOldestArchivedRecords, bulkArchiveDisputes, archiveResolvedDisputes, deleteDispute, bulkDeleteDisputes } from '../disputeService';
import { solveDisputeAutomatically, generateDisputeResolution } from '../autoDisputeSolver';
import { getStudentEvidenceSummary } from '../evidenceRecordingService';
import { markStudentPresentFromDispute } from '../disputeService';
import { auth } from '../firebaseConfig';
import { sendGrievanceResolvedEmail } from '../emailService';
import { analyzeDisputeWithAI, generateAIResponse } from '../groqService';

const GrievanceRedressalSection = ({ teacherUid }) => {
  const [disputes, setDisputes] = useState([]);
  const [archivedDisputes, setArchivedDisputes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingArchived, setLoadingArchived] = useState(false);
  const [selectedDispute, setSelectedDispute] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [responseText, setResponseText] = useState('');
  const [isSubmittingResponse, setIsSubmittingResponse] = useState(false);
  const [responseMessage, setResponseMessage] = useState({ type: '', text: '' });
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatAttachments, setChatAttachments] = useState([]);
  const [previewingAttachment, setPreviewingAttachment] = useState(null);
  const [selectedArchivedItems, setSelectedArchivedItems] = useState([]);
  const [isDeletingOldest, setIsDeletingOldest] = useState(false);
  const [activeTab, setActiveTab] = useState('active');
  const [selectedDisputeItems, setSelectedDisputeItems] = useState([]);
  const [isBulkArchiving, setIsBulkArchiving] = useState(false);
  const [isAutoArchiving, setIsAutoArchiving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isAutoSolving, setIsAutoSolving] = useState(false);
  const [autoSolverEvidence, setAutoSolverEvidence] = useState(null);
  const [showEvidencePanel, setShowEvidencePanel] = useState(false);
  const [evidenceSummary, setEvidenceSummary] = useState(null);
  const [loadingEvidenceSummary, setLoadingEvidenceSummary] = useState(false);
  const [isMarkingPresent, setIsMarkingPresent] = useState(false);
  const [presentMessage, setPresentMessage] = useState({ type: '', text: '' });
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [isAnalyzingAI, setIsAnalyzingAI] = useState(false);
  const messagesEndRef = useRef(null);
  const messageUnsubscribeRef = useRef(null);
  const chatFileInputRef = useRef(null);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = listenToTeacherDisputes(teacherUid, (data) => {
      setDisputes(data);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [teacherUid]);

  useEffect(() => {
    setLoadingArchived(true);
    const unsubscribe = listenToArchivedDisputes(teacherUid, 'teacher', (data) => {
      setArchivedDisputes(data);
      setLoadingArchived(false);
    });

    return () => unsubscribe();
  }, [teacherUid]);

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
    const scrollToBottom = () => {
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }
    };
    
    if (messages.length > 0) {
      setTimeout(scrollToBottom, 100);
    }
  }, [messages]);

  useEffect(() => {
    if (selectedDispute?.studentUid && selectedDispute?.periodDate) {
      setLoadingEvidenceSummary(true);
      getStudentEvidenceSummary(selectedDispute.studentUid, selectedDispute.periodDate)
        .then(result => {
          if (result.success) {
            setEvidenceSummary(result.summary);
          }
        })
        .catch(err => console.error('Failed to fetch evidence summary:', err))
        .finally(() => setLoadingEvidenceSummary(false));
    }
  }, [selectedDispute]);

  const getFilteredAndSortedDisputes = () => {
    let filtered = disputes;

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = disputes.filter(d => {
        const searchFields = [
          d.studentName,
          d.studentEmail,
          d.studentPhone,
          d.studentId,
          d.studentEnrollment,
          d.studentClass,
          d.studentDepartment,
          d.studentSection,
          d.studentSemester,
          d.studentYear,
          d.studentGroup,
          d.studentRollNo,
          d.periodSubject,
          d.periodTeacherName,
          d.reason,
          d.status,
          new Date(d.timestamp).toLocaleDateString(),
          new Date(d.periodDate).toLocaleDateString()
        ].map(field => (field || '').toString().toLowerCase());

        return searchFields.some(field => field.includes(query));
      });
    }

    return filtered.sort((a, b) => b.timestamp - a.timestamp);
  };

  const handleStatusUpdate = async (disputeId, newStatus) => {
    try {
      const result = await updateDisputeStatus(disputeId, newStatus);
      if (result.success) {
        // Send elaborate email to student if resolved with UI feedback
        const dispute = disputes.find(d => d.id === disputeId) || selectedDispute;
        if (newStatus === 'resolved' && (dispute?.studentEmail || selectedDispute?.studentEmail)) {
          const studentEmail = dispute?.studentEmail || selectedDispute?.studentEmail;
          const studentName = dispute?.studentName || selectedDispute?.studentName;
          
          setResponseMessage({ type: 'success', text: 'Dispute status updated. Sending email notification...' });
          
          const emailResult = await sendGrievanceResolvedEmail(
            { email: studentEmail, name: studentName },
            dispute || selectedDispute,
            auth.currentUser?.displayName || 'Teacher'
          );
          
          if (emailResult.success) {
            setResponseMessage({ type: 'success', text: 'Status updated and email notification sent successfully!' });
          } else {
            console.error('Email failed:', emailResult.message);
            setResponseMessage({ type: 'success', text: `Status updated (Email failed: ${emailResult.message})` });
          }
          setTimeout(() => setResponseMessage({ type: '', text: '' }), 4000);
        }

        setDisputes(prev =>
          prev.map(d =>
            d.id === disputeId ? { ...d, status: newStatus } : d
          )
        );
        if (selectedDispute?.id === disputeId) {
          setSelectedDispute({ ...selectedDispute, status: newStatus });
        }
      }
    } catch (error) {
      console.error('Error updating status:', error);
    }
  };

  const handleSubmitResponse = async () => {
    if (!responseText.trim() || !selectedDispute) {
      setResponseMessage({ type: 'error', text: 'Please enter a response' });
      return;
    }

    setIsSubmittingResponse(true);
    try {
      const currentUser = auth.currentUser;
      const result = await addDisputeResponse(
        selectedDispute.id,
        responseText,
        currentUser?.displayName || 'Teacher',
        currentUser?.uid
      );
      if (result.success) {
        setDisputes(prev =>
          prev.map(d =>
            d.id === selectedDispute.id
              ? { ...d, response: responseText, status: 'reviewed' }
              : d
          )
        );
        setSelectedDispute({ ...selectedDispute, response: responseText, status: 'reviewed' });
        setResponseText('');
        setResponseMessage({ type: 'success', text: 'Response submitted successfully!' });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      setResponseMessage({ type: 'error', text: 'Error submitting response: ' + error.message });
    } finally {
      setIsSubmittingResponse(false);
    }
  };

  const downloadAttachment = (attachment, fileName) => {
    try {
      const blob = convertBase64ToBlob(attachment.data, attachment.type);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      console.error('Error downloading attachment:', error);
    }
  };

  const downloadAudio = (audioData) => {
    try {
      const blob = convertBase64ToBlob(audioData.data, audioData.type);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `audio-evidence-${Date.now()}.webm`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      console.error('Error downloading audio:', error);
    }
  };

  const handleChatFileSelect = async (e) => {
    const files = Array.from(e.target.files);
    const maxFileSize = 10 * 1024 * 1024;

    for (const file of files) {
      if (file.size > maxFileSize) {
        setResponseMessage({
          type: 'error',
          text: `File ${file.name} is too large. Maximum 10MB allowed.`
        });
        continue;
      }

      try {
        const reader = new FileReader();
        reader.onload = () => {
          const base64String = reader.result.split(',')[1];
          setChatAttachments(prev => [...prev, {
            data: base64String,
            type: file.type,
            size: file.size,
            name: file.name
          }]);
        };
        reader.readAsDataURL(file);
      } catch (error) {
        setResponseMessage({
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

  const getFileIcon = (type) => {
    if (type.startsWith('image/')) return '🖼️';
    if (type === 'application/pdf') return '📄';
    if (type.startsWith('audio/')) return '🎵';
    return '📎';
  };

  const handleSendMessage = async () => {
    if ((!messageInput.trim() && chatAttachments.length === 0) || !selectedDispute?.id) return;

    setSendingMessage(true);
    try {
      const currentUser = auth.currentUser;
      const result = await sendDisputeMessage(
        selectedDispute.id,
        currentUser?.uid,
        'Teacher',
        'teacher',
        messageInput.trim(),
        chatAttachments
      );

      if (result.success) {
        setMessageInput('');
        setChatAttachments([]);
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
        // Remove from active disputes
        setDisputes(prev => prev.filter(d => d.id !== disputeId));
        if (selectedDispute?.id === disputeId) {
          setSelectedDispute(null);
          setMessages([]);
          setShowChat(false);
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
        // Remove from archived disputes
        setArchivedDisputes(prev => prev.filter(d => d.id !== disputeId));
      }
    } catch (error) {
      console.error('Error unarchiving dispute:', error);
    }
  };

  const handleDeleteOldestArchived = async () => {
    setIsDeletingOldest(true);
    try {
      const result = await deleteOldestArchivedRecords(teacherUid, 'teacher', 30);
      if (result.success) {
        setSelectedArchivedItems([]);
      } else {
        setResponseMessage({ type: 'error', text: result.message });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      console.error('Error deleting oldest records:', error);
      setResponseMessage({ type: 'error', text: 'Error deleting records' });
      setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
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

  const handleBulkUnarchive = async () => {
    if (selectedArchivedItems.length === 0) return;

    try {
      const promises = selectedArchivedItems.map(id => archiveDispute(id, false));
      await Promise.all(promises);

      // Remove from archived disputes
      setArchivedDisputes(prev => prev.filter(d => !selectedArchivedItems.includes(d.id)));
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
        // Remove from active disputes
        setDisputes(prev => prev.filter(d => !selectedDisputeItems.includes(d.id)));
        setSelectedDisputeItems([]);
        if (selectedDispute && selectedDisputeItems.includes(selectedDispute.id)) {
          setSelectedDispute(null);
          setMessages([]);
          setShowChat(false);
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
      const result = await archiveResolvedDisputes(filteredDisputes);
      if (result.success && result.count > 0) {
        setResponseMessage({ type: 'success', text: `Auto-archived ${result.count} resolved dispute(s)` });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
      } else if (result.success && result.count === 0) {
        setResponseMessage({ type: 'info', text: 'No resolved disputes to archive' });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
      } else {
        setResponseMessage({ type: 'error', text: result.message });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      console.error('Error auto-archiving resolved disputes:', error);
      setResponseMessage({ type: 'error', text: 'Error archiving disputes' });
      setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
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
        setDisputes(prev => prev.filter(d => d.id !== disputeId));
        setResponseMessage({ type: 'success', text: 'Dispute deleted successfully' });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
        if (selectedDispute?.id === disputeId) {
          setSelectedDispute(null);
          setMessages([]);
          setShowChat(false);
        }
      } else {
        setResponseMessage({ type: 'error', text: result.message });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      console.error('Error deleting dispute:', error);
      setResponseMessage({ type: 'error', text: 'Error deleting dispute' });
      setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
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
        setDisputes(prev => prev.filter(d => !selectedDisputeItems.includes(d.id)));
        setResponseMessage({ type: 'success', text: `Deleted ${selectedDisputeItems.length} dispute(s)` });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
        setSelectedDisputeItems([]);
        if (selectedDispute && selectedDisputeItems.includes(selectedDispute.id)) {
          setSelectedDispute(null);
          setMessages([]);
          setShowChat(false);
        }
      } else {
        setResponseMessage({ type: 'error', text: result.message });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      console.error('Error bulk deleting disputes:', error);
      setResponseMessage({ type: 'error', text: 'Error deleting disputes' });
      setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleAutoSolveDispute = async () => {
    if (!selectedDispute) return;

    setIsAutoSolving(true);
    setIsAnalyzingAI(true);
    setAiAnalysis(null);
    try {
      const evidence = await solveDisputeAutomatically(selectedDispute, selectedDispute.studentUid);
      setAutoSolverEvidence(evidence);
      setShowEvidencePanel(true);

      // AI Analysis with Groq
      const analysis = await analyzeDisputeWithAI(selectedDispute, evidence);
      setAiAnalysis(analysis);

      if (analysis) {
        const aiDraft = await generateAIResponse(selectedDispute, analysis);
        if (aiDraft) setResponseText(aiDraft);
      }

      if (evidence.canAutoResolve && !evidence.error) {
        const resolution = generateDisputeResolution(selectedDispute, evidence);
        
        let autoResolutionMessage = `[AUTO-RESOLVED] ${resolution.resolutionReason}\n\nConfidence Score: ${resolution.confidencePercentage}%\n\nEvidence Found:\n${evidence.proofSummary.map(p => `- ${p.type}: ${p.message}`).join('\n')}`;
        
        if (analysis) {
          autoResolutionMessage += `\n\nAI SUMMARY: ${analysis.summary}\nAI RECOMMENDATION: ${analysis.recommendation}\nAI REASONING: ${analysis.reasoning}`;
        }
        
        await updateDisputeStatus(selectedDispute.id, 'resolved', autoResolutionMessage, 'Auto Dispute Solver', auth.currentUser?.uid);
        
        // Send elaborate email to student for auto-resolution with UI feedback
        if (selectedDispute.studentEmail) {
          setResponseMessage({ type: 'success', text: 'Dispute auto-resolved. Sending email notification...' });
          const emailResult = await sendGrievanceResolvedEmail(
            { email: selectedDispute.studentEmail, name: selectedDispute.studentName },
            selectedDispute,
            'Auto Dispute Solver'
          );
          
          if (emailResult.success) {
            setResponseMessage({ type: 'success', text: 'Dispute auto-resolved and email notification sent successfully!' });
          } else {
            console.error('Email failed:', emailResult.message);
            setResponseMessage({ type: 'success', text: `Dispute auto-resolved (Email notification failed: ${emailResult.message})` });
          }
        }
        
        setDisputes(prev =>
          prev.map(d =>
            d.id === selectedDispute.id 
              ? { ...d, status: 'resolved', response: autoResolutionMessage } 
              : d
          )
        );
        
        setSelectedDispute(prev => 
          prev ? { ...prev, status: 'resolved', response: autoResolutionMessage } : null
        );
        
        setResponseMessage({ 
          type: 'success', 
          text: `Dispute auto-resolved with ${resolution.confidencePercentage}% confidence!` 
        });
        setTimeout(() => setResponseMessage({ type: '', text: '' }), 4000);
      }
    } catch (error) {
      console.error('Error auto-solving dispute:', error);
      setResponseMessage({ 
        type: 'error', 
        text: 'Error analyzing dispute: ' + error.message 
      });
      setTimeout(() => setResponseMessage({ type: '', text: '' }), 3000);
    } finally {
      setIsAutoSolving(false);
      setIsAnalyzingAI(false);
    }
  };

  const handleMarkPresentFromDispute = async () => {
    if (!selectedDispute || !autoSolverEvidence) return;

    if (!window.confirm(`Mark ${selectedDispute.studentName} as present for ${selectedDispute.periodSubject} on ${new Date(selectedDispute.periodDate).toLocaleDateString()}?\n\nThis will replace the absent record for this period.`)) {
      return;
    }

    setIsMarkingPresent(true);
    setPresentMessage({ type: '', text: '' });
    try {
      const result = await markStudentPresentFromDispute(selectedDispute.studentUid, selectedDispute);
      
      if (result.success) {
        setPresentMessage({ 
          type: 'success', 
          text: `✓ Student marked as present. New attendance: ${result.attendancePercentage}%` 
        });
        
        await updateDisputeStatus(selectedDispute.id, 'resolved', `Student marked present based on evidence analysis.\n\nConfidence Score: ${autoSolverEvidence.confidencePercentage}%`, 'Teacher', auth.currentUser?.uid);
        
        // Send elaborate email to student with UI feedback
        if (selectedDispute.studentEmail) {
          setPresentMessage({ 
            type: 'success', 
            text: `✓ Student marked as present. Sending email notification...` 
          });
          const emailResult = await sendGrievanceResolvedEmail(
            { email: selectedDispute.studentEmail, name: selectedDispute.studentName },
            selectedDispute,
            auth.currentUser?.displayName || 'Teacher'
          );
          
          if (emailResult.success) {
            setPresentMessage({ 
              type: 'success', 
              text: `✓ Student marked as present and email notification sent successfully!` 
            });
          } else {
            console.error('Email failed:', emailResult.message);
            setPresentMessage({ 
              type: 'success', 
              text: `✓ Student marked as present (Email failed: ${emailResult.message})` 
            });
          }
        }
        
        setDisputes(prev =>
          prev.map(d =>
            d.id === selectedDispute.id 
              ? { ...d, status: 'resolved', markedPresent: true } 
              : d
          )
        );
        
        setSelectedDispute(prev => 
          prev ? { ...prev, status: 'resolved', markedPresent: true } : null
        );
        
        setTimeout(() => setPresentMessage({ type: '', text: '' }), 4000);
      } else {
        setPresentMessage({ 
          type: 'error', 
          text: result.message 
        });
        setTimeout(() => setPresentMessage({ type: '', text: '' }), 3000);
      }
    } catch (error) {
      console.error('Error marking student present:', error);
      setPresentMessage({ 
        type: 'error', 
        text: 'Error marking present: ' + error.message 
      });
      setTimeout(() => setPresentMessage({ type: '', text: '' }), 3000);
    } finally {
      setIsMarkingPresent(false);
    }
  };

  const filteredDisputes = getFilteredAndSortedDisputes();
  const statusColors = {
    pending: { bg: 'bg-yellow-50', text: 'text-yellow-800', badge: 'bg-yellow-100' },
    reviewed: { bg: 'bg-blue-50', text: 'text-blue-800', badge: 'bg-blue-100' },
    resolved: { bg: 'bg-green-50', text: 'text-green-800', badge: 'bg-green-100' }
  };

  return (
    <div className="flex flex-col h-full bg-gray-50 -m-4 sm:m-0 min-h-[calc(100vh-120px)]">
      {/* App-like Header */}
      {!selectedDispute && (
        <div className="bg-white border-b border-gray-200 sticky top-0 z-20 px-4 pt-4 pb-0 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-500 rounded-xl shadow-sm">
                <MessageCircle size={20} className="text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900 leading-tight">Grievance Redressal</h1>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-gray-500">Student Support Centre</p>
              </div>
            </div>
          </div>

          {/* Segmented Control Style Tabs */}
          <div className="flex p-1 bg-gray-100 rounded-xl mb-4">
            <button
              onClick={() => setActiveTab('active')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                activeTab === 'active'
                  ? 'bg-white text-amber-600 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Active ({disputes.length})
            </button>
            <button
              onClick={() => setActiveTab('archive')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                activeTab === 'archive'
                  ? 'bg-white text-amber-600 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Archive ({archivedDisputes.length})
            </button>
          </div>

          {/* Compact Search Bar */}
          {activeTab === 'active' && (
            <div className="relative mb-4">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search students, subjects, or IDs..."
                className="w-full pl-10 pr-10 py-2.5 bg-gray-100 border-none rounded-xl text-sm focus:ring-2 focus:ring-amber-500 transition-all"
              />
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Scrollable Content Area */}
      <div className={`flex-1 overflow-y-auto px-4 py-4 ${selectedDispute ? 'p-0' : ''}`}>
      {activeTab === 'archive' ? (
        /* Archive Tab */
        <div className="space-y-4">
          {/* Archive Header with Actions */}
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl gap-4">
            <div className="flex items-center gap-3">
              <Archive size={20} className="text-gray-600" />
              <h2 className="text-lg font-semibold text-gray-900">Archived Disputes</h2>
            </div>
            <div className="flex gap-2 flex-wrap flex-shrink-0">
              {selectedArchivedItems.length > 0 && (
                <>
                  <button
                    onClick={handleBulkUnarchive}
                    className="px-3 py-1.5 bg-amber-600 text-white text-sm rounded-lg hover:bg-amber-700 transition flex items-center gap-1"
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

          {/* Archive Content */}
          {loadingArchived ? (
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <Loader size={40} className="text-amber-600 animate-spin mx-auto mb-3" />
                <p className="text-gray-600">Loading archived disputes...</p>
              </div>
            </div>
          ) : archivedDisputes.length > 0 ? (
            <div className="space-y-4">
              {archivedDisputes.map((dispute) => (
                <div
                  key={dispute.id}
                  className={`relative p-4 rounded-2xl border transition-all ${
                    selectedArchivedItems.includes(dispute.id)
                      ? 'border-amber-500 bg-amber-50'
                      : 'border-white bg-white shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => toggleArchivedSelection(dispute.id)}
                      className="mt-1 text-amber-600 focus:outline-none"
                    >
                      {selectedArchivedItems.includes(dispute.id) ? (
                        <CheckSquare size={20} fill="currentColor" className="text-amber-500" />
                      ) : (
                        <Square size={20} className="text-gray-300" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start mb-1">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-gray-100 text-gray-500`}>
                          ARCHIVED
                        </span>
                        <span className="text-[10px] font-medium text-gray-400">
                          {new Date(dispute.archivedAt || dispute.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </span>
                      </div>

                      <h3 className="font-bold text-gray-900 text-base truncate mb-0.5">{dispute.studentName}</h3>
                      <p className="text-sm font-medium text-gray-500 truncate mb-2">{dispute.periodSubject}</p>
                      
                      <div className="flex items-center gap-2 text-[11px] text-gray-400">
                        <span>Original Date: {new Date(dispute.timestamp).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleUnarchiveDispute(dispute.id)}
                          className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition"
                          title="Restore"
                        >
                          <ArchiveRestore size={18} />
                        </button>
                        <button
                          onClick={() => handleDeleteDispute(dispute.id)}
                          disabled={isDeleting}
                          className="p-2 text-gray-300 hover:text-red-500 transition"
                          title="Delete"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-white rounded-2xl border border-gray-200">
              <Archive size={48} className="mx-auto text-gray-300 mb-3" />
              <p className="text-gray-600 font-medium">No archived disputes</p>
              <p className="text-gray-500 text-sm mt-1">Archived disputes will appear here</p>
            </div>
          )}
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <Loader size={40} className="text-amber-600 animate-spin mx-auto mb-3" />
            <p className="text-gray-600">Loading disputes...</p>
          </div>
        </div>
      ) : filteredDisputes.length > 0 ? (
        <>
          {!selectedDispute ? (
            /* Disputes List */
            <div className="space-y-4">
              {/* Header with Actions */}
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl gap-4">
                <div className="flex items-center gap-3 flex-shrink-0">
                  <MessageCircle size={20} className="text-gray-600" />
                  <h2 className="text-lg font-semibold text-gray-900">Active Disputes ({filteredDisputes.length})</h2>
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
                            : 'bg-amber-600 text-white hover:bg-amber-700'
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
                    disabled={isAutoArchiving || !filteredDisputes.some(d => d.status === 'resolved')}
                    className={`p-1.5 sm:px-3 sm:py-1.5 text-[10px] font-bold rounded-xl transition flex items-center gap-1.5 whitespace-nowrap ${
                      isAutoArchiving || !filteredDisputes.some(d => d.status === 'resolved')
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        : 'bg-green-100 text-green-700 hover:bg-green-200 active:scale-95 shadow-sm'
                    }`}
                    title="Archive All Resolved"
                  >
                    {isAutoArchiving ? (
                      <Loader size={14} className="animate-spin" />
                    ) : (
                      <Archive size={14} />
                    )}
                    <span className="hidden sm:inline">Arch. Res.</span>
                  </button>
                </div>
              </div>

              {/* Response Message */}
              {responseMessage.text && (
                <div
                  className={`p-4 rounded-xl flex gap-3 items-start ${
                    responseMessage.type === 'error'
                      ? 'bg-red-50 border border-red-200'
                      : responseMessage.type === 'success'
                      ? 'bg-green-50 border border-green-200'
                      : 'bg-blue-50 border border-blue-200'
                  }`}
                >
                  {responseMessage.type === 'error' ? (
                    <AlertCircle size={20} className="text-red-600 flex-shrink-0 mt-0.5" />
                  ) : responseMessage.type === 'success' ? (
                    <CheckCircle size={20} className="text-green-600 flex-shrink-0 mt-0.5" />
                  ) : (
                    <MessageCircle size={20} className="text-blue-600 flex-shrink-0 mt-0.5" />
                  )}
                  <p
                    className={
                      responseMessage.type === 'error'
                        ? 'text-red-800 text-sm'
                        : responseMessage.type === 'success'
                        ? 'text-green-800 text-sm'
                        : 'text-blue-800 text-sm'
                    }
                  >
                    {responseMessage.text}
                  </p>
                </div>
              )}

              {/* Disputes List */}
              <div className="space-y-4">
              {filteredDisputes.map((dispute) => (
                <div
                  key={dispute.id}
                  onClick={() => setSelectedDispute(dispute)}
                  className={`relative p-4 rounded-2xl border transition-all cursor-pointer active:scale-[0.98] ${
                    selectedDisputeItems.includes(dispute.id)
                      ? 'border-amber-500 bg-amber-50'
                      : 'border-white bg-white shadow-sm hover:shadow-md'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* Multi-select check */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleDisputeSelection(dispute.id);
                      }}
                      className="mt-1 text-amber-600 focus:outline-none"
                    >
                      {selectedDisputeItems.includes(dispute.id) ? (
                        <CheckSquare size={20} fill="currentColor" className="text-amber-500" />
                      ) : (
                        <Square size={20} className="text-gray-300" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start mb-1">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${statusColors[dispute.status]?.badge || 'bg-gray-100'} ${statusColors[dispute.status]?.text || 'text-gray-600'}`}>
                          {dispute.status}
                        </span>
                        <span className="text-[10px] font-medium text-gray-400">
                          {new Date(dispute.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </span>
                      </div>

                      <h3 className="font-bold text-gray-900 text-base truncate mb-0.5">{dispute.studentName}</h3>
                      <p className="text-sm font-medium text-gray-600 truncate mb-2">{dispute.periodSubject}</p>
                      
                      <div className="flex items-center gap-2 text-[11px] text-gray-400">
                        <span className="flex items-center gap-1">
                          <FileText size={12} />
                          {dispute.studentId || dispute.studentEnrollment || 'No ID'}
                        </span>
                        <span>•</span>
                        <span>{dispute.studentClass || 'No Class'}</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center text-amber-700 font-bold text-sm border-2 border-white shadow-sm">
                        {dispute.studentName?.charAt(0)?.toUpperCase()}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteDispute(dispute.id);
                        }}
                        disabled={isDeleting}
                        className="p-2 text-gray-300 hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              </div>
            </div>
          ) : (
            /* Dispute Details */
            <div className="fixed inset-0 z-50 bg-gray-50 flex flex-col sm:relative sm:inset-auto sm:h-auto sm:rounded-2xl sm:shadow-lg sm:overflow-hidden">
              {!showChat ? (
                <>
                  {/* Sticky Mobile Header */}
                  <div className="bg-white border-b border-gray-200 p-4 flex items-center gap-3 sticky top-0 z-30 shadow-sm">
                    <button
                      onClick={() => setSelectedDispute(null)}
                      className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                    >
                      <ArrowLeft size={20} className="text-gray-600" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <h2 className="text-lg font-bold text-gray-900 truncate">{selectedDispute.studentName}</h2>
                      <p className="text-xs text-gray-500 font-medium truncate">{selectedDispute.periodSubject}</p>
                    </div>
                    <button
                      onClick={() => handleArchiveDispute(selectedDispute.id)}
                      className="p-2 text-amber-600 hover:bg-amber-50 rounded-full transition-colors"
                    >
                      <Archive size={20} />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-6 pb-24 sm:pb-4">
                    {/* Status Badge & Info Card */}
                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                      <div className="flex justify-between items-center mb-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${statusColors[selectedDispute.status]?.badge} ${statusColors[selectedDispute.status]?.text}`}>
                          {selectedDispute.status}
                        </span>
                        <span className="text-xs text-gray-400">
                          ID: {selectedDispute.id.slice(0, 8)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-bold text-gray-400 mb-1">Student ID</p>
                          <p className="text-sm font-semibold text-gray-900 truncate">{selectedDispute.studentId || selectedDispute.studentEnrollment || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-bold text-gray-400 mb-1">Date</p>
                          <p className="text-sm font-semibold text-gray-900">{new Date(selectedDispute.timestamp).toLocaleDateString()}</p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-[10px] uppercase tracking-wider font-bold text-gray-400 mb-1">Subject</p>
                          <p className="text-sm font-semibold text-gray-900">{selectedDispute.periodSubject}</p>
                        </div>
                      </div>
                    </div>

                    {/* Reason Section */}
                    <div className="space-y-2">
                      <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 px-1">
                        <FileText size={16} className="text-amber-500" />
                        Dispute Reason
                      </h3>
                      <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
                        <p className="text-sm text-gray-700 leading-relaxed italic">
                          "{selectedDispute.reason || 'No reason provided'}"
                        </p>
                      </div>
                    </div>

                    {/* Evidence Section */}
                    {(selectedDispute.attachmentNames?.length > 0 || selectedDispute.audioData) && (
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 px-1">
                          <Download size={16} className="text-amber-500" />
                          Attached Evidence
                        </h3>
                        <div className="grid gap-2">
                          {selectedDispute.attachmentNames?.map((fileName, idx) => (
                            <button
                              key={idx}
                              onClick={() => downloadAttachment(selectedDispute.attachments[idx], fileName)}
                              className="flex items-center justify-between p-3 bg-white border border-gray-100 rounded-2xl shadow-sm hover:bg-gray-50 transition group"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="p-2 bg-gray-50 rounded-lg">
                                  <FileText size={18} className="text-gray-400" />
                                </div>
                                <span className="text-sm font-semibold text-gray-700 truncate">{fileName}</span>
                              </div>
                              <Download size={18} className="text-amber-500" />
                            </button>
                          ))}
                          {selectedDispute.audioData && (
                            <div className="p-3 bg-white border border-gray-100 rounded-2xl shadow-sm space-y-3">
                              <div className="flex items-center gap-2 mb-2">
                                <Activity size={16} className="text-amber-500" />
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Audio Evidence</span>
                              </div>
                              <audio
                                src={`data:${selectedDispute.audioData.type};base64,${selectedDispute.audioData.data}`}
                                controls
                                className="w-full h-10"
                              />
                              <button
                                onClick={() => downloadAudio(selectedDispute.audioData)}
                                className="w-full py-2 bg-gray-50 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-100 transition"
                              >
                                Download Audio File
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Status & Response Section */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 px-1">
                        <Activity size={16} className="text-amber-500" />
                        Dispute Status
                      </h3>
                      <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-600">Current Status</span>
                        <select
                          value={selectedDispute.status}
                          onChange={(e) => handleStatusUpdate(selectedDispute.id, e.target.value)}
                          className="bg-gray-50 border-none rounded-xl text-sm font-bold text-amber-600 focus:ring-2 focus:ring-amber-500 py-2 pl-3 pr-8"
                        >
                          <option value="pending">Pending</option>
                          <option value="reviewed">Reviewed</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </div>

                      {selectedDispute.response && (
                        <div className="bg-green-50 border border-green-100 rounded-2xl p-4 space-y-2">
                          <div className="flex items-center gap-2">
                            <CheckCircle size={16} className="text-green-600" />
                            <p className="text-xs font-bold text-green-800 uppercase tracking-wider">Official Response Sent</p>
                          </div>
                          <p className="text-sm text-green-900 leading-relaxed">{selectedDispute.response}</p>
                        </div>
                      )}
                    </div>

                    {/* Collected Evidence Summary */}
                    {evidenceSummary && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-gray-900 flex items-center justify-between px-1">
                          <span className="flex items-center gap-2">
                            <Activity size={16} className="text-blue-500" />
                            Daily Evidence Parameters
                          </span>
                          {loadingEvidenceSummary && <Loader size={14} className="animate-spin text-blue-500" />}
                        </h3>

                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                          {[
                            { label: 'Logins', val: evidenceSummary.loginRecords, color: 'bg-blue-50 text-blue-600', icon: <FileText size={12} /> },
                            { label: 'Biometrics', val: evidenceSummary.biometricRecords, color: 'bg-green-50 text-green-600', icon: <CheckCircle size={12} /> },
                            { label: 'Location', val: evidenceSummary.locationRecords, color: 'bg-purple-50 text-purple-600', icon: <Activity size={12} /> },
                            { label: 'Attendance', val: evidenceSummary.attendanceRecords, color: 'bg-amber-50 text-amber-600', icon: <FileText size={12} /> },
                            { label: 'Status', val: evidenceSummary.onlineStatusRecords, color: 'bg-indigo-50 text-indigo-600', icon: <Zap size={12} /> },
                            { label: 'Device ID', val: evidenceSummary.deviceRecords, color: 'bg-pink-50 text-pink-600', icon: <Activity size={12} /> },
                            { label: 'Entry/Exit', val: evidenceSummary.entryExitRecords, color: 'bg-teal-50 text-teal-600', icon: <ArrowLeft size={12} /> },
                            { label: 'Timesheets', val: evidenceSummary.timesheetRecords, color: 'bg-orange-50 text-orange-600', icon: <FileText size={12} /> },
                            { label: 'Videos', val: evidenceSummary.videoRecords, color: 'bg-red-50 text-red-600', icon: <Activity size={12} /> },
                            { label: 'Beacons', val: evidenceSummary.beaconRecords, color: 'bg-blue-50 text-blue-700', icon: <Zap size={12} /> },
                            { label: 'Pages', val: evidenceSummary.pageVisitRecords, color: 'bg-violet-50 text-violet-700', icon: <Activity size={12} /> },
                            { label: 'System', val: evidenceSummary.systemActivityRecords, color: 'bg-slate-50 text-slate-700', icon: <FileText size={12} /> }
                          ].map((item, i) => (
                            <div key={i} className={`p-2.5 rounded-2xl border border-black/5 shadow-sm transition-all hover:scale-[1.02] ${item.val > 0 ? item.color : 'bg-gray-50/50 text-gray-300 opacity-40'}`}>
                              <div className="flex items-center gap-1.5 mb-1">
                                {item.icon}
                                <p className="text-[9px] uppercase tracking-tighter font-black opacity-80 truncate">{item.label}</p>
                              </div>
                              <p className="text-xl font-black leading-none">{item.val || 0}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Auto Analyzer */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between px-1">
                        <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                          <Zap size={16} className="text-amber-500" />
                          Smart Analyzer
                        </h3>
                        <button
                          onClick={handleAutoSolveDispute}
                          disabled={isAutoSolving || selectedDispute.status === 'resolved'}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                            isAutoSolving || selectedDispute.status === 'resolved'
                              ? 'bg-gray-100 text-gray-400'
                              : 'bg-amber-500 text-white shadow-md'
                          }`}
                        >
                          {isAutoSolving ? 'Analyzing...' : 'Run Analysis'}
                        </button>
                      </div>

                      {(autoSolverEvidence || isAnalyzingAI) && showEvidencePanel && (
                        <div className={`p-4 rounded-2xl border shadow-sm space-y-4 ${
                          autoSolverEvidence?.canAutoResolve ? 'bg-green-50 border-green-100' : 'bg-blue-50 border-blue-100'
                        }`}>
                          <div className="flex justify-between items-start">
                            <div>
                              <p className={`text-xs font-bold uppercase tracking-wider ${autoSolverEvidence?.canAutoResolve ? 'text-green-700' : 'text-blue-700'}`}>
                                {autoSolverEvidence?.canAutoResolve ? 'Ready for Resolution' : 'Manual Review Suggested'}
                              </p>
                              <p className="text-xl font-black text-gray-900">{autoSolverEvidence?.confidencePercentage || 0}% Confidence</p>
                            </div>
                            <button onClick={() => setShowEvidencePanel(false)} className="text-gray-400">
                              <X size={16} />
                            </button>
                          </div>
                          
                          <div className="w-full bg-black/5 rounded-full h-2 overflow-hidden">
                            <div 
                              className={`h-full transition-all duration-1000 ${autoSolverEvidence?.canAutoResolve ? 'bg-green-500' : 'bg-blue-500'}`}
                              style={{ width: `${autoSolverEvidence?.confidencePercentage || 0}%` }}
                            />
                          </div>

                          {/* AI Analysis Result */}
                          {isAnalyzingAI ? (
                            <div className="py-4 flex flex-col items-center justify-center gap-3">
                              <Loader size={24} className="animate-spin text-amber-500" />
                              <p className="text-xs font-bold text-amber-600 animate-pulse">Groq AI is processing evidence...</p>
                            </div>
                          ) : aiAnalysis && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
                              <div className="bg-white/60 backdrop-blur-sm rounded-xl p-3 border border-white/40">
                                <p className="text-[10px] font-bold text-gray-400 uppercase mb-1 flex items-center gap-1">
                                  <Activity size={10} /> Case Summary
                                </p>
                                <p className="text-sm text-gray-800 leading-relaxed italic">"{aiAnalysis.summary}"</p>
                              </div>

                              <div className="grid grid-cols-2 gap-3">
                                <div className="bg-white/60 rounded-xl p-3 border border-white/40">
                                  <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">AI Recommendation</p>
                                  <p className={`text-sm font-black ${
                                    aiAnalysis.recommendation === 'MARK_PRESENT' ? 'text-green-600' : 
                                    aiAnalysis.recommendation === 'MAINTAIN_ABSENT' ? 'text-red-600' : 'text-amber-600'
                                  }`}>
                                    {aiAnalysis.recommendation?.replace('_', ' ') || 'N/A'}
                                  </p>
                                </div>
                                <div className="bg-white/60 rounded-xl p-3 border border-white/40">
                                  <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Risk Level</p>
                                  <p className={`text-sm font-black ${
                                    aiAnalysis.riskLevel === 'Low' ? 'text-green-600' : 
                                    aiAnalysis.riskLevel === 'High' ? 'text-red-600' : 'text-amber-600'
                                  }`}>
                                    {aiAnalysis.riskLevel || 'Unknown'}
                                  </p>
                                </div>
                              </div>

                              <div className="bg-white/60 rounded-xl p-3 border border-white/40">
                                <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Forensic Findings</p>
                                <div className="flex flex-wrap gap-1.5 mt-1">
                                  {aiAnalysis.forensicFindings?.map((finding, idx) => (
                                    <span key={idx} className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-bold rounded-full">
                                      • {finding}
                                    </span>
                                  ))}
                                </div>
                              </div>

                              <div className="bg-white/60 rounded-xl p-3 border border-white/40">
                                <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Detailed Reasoning</p>
                                <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">{aiAnalysis.reasoning}</p>
                              </div>

                              {aiAnalysis.evidenceAnalytics && (
                                <div className="bg-white/60 rounded-xl p-3 border border-white/40">
                                  <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Evidence Depth Analytics</p>
                                  {typeof aiAnalysis.evidenceAnalytics === 'string' ? (
                                    <p className="text-xs text-gray-600 leading-relaxed">{aiAnalysis.evidenceAnalytics}</p>
                                  ) : (
                                    <div className="space-y-1.5 mt-1">
                                      {Object.entries(aiAnalysis.evidenceAnalytics).map(([key, val], idx) => (
                                        <div key={idx} className="flex flex-col">
                                          <span className="text-[9px] font-black text-gray-500 uppercase tracking-tighter">{key}</span>
                                          <span className="text-xs text-gray-700 leading-tight">{String(val)}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {autoSolverEvidence?.totalConfidenceScore >= 150 && !selectedDispute.markedPresent && (
                            <button
                              onClick={handleMarkPresentFromDispute}
                              disabled={isMarkingPresent}
                              className="w-full py-3 bg-green-600 text-white rounded-xl font-bold text-sm shadow-md active:scale-95 transition-all flex items-center justify-center gap-2"
                            >
                              {isMarkingPresent ? <Loader size={18} className="animate-spin" /> : <CheckCircle size={18} />}
                              Mark as Present Now
                            </button>
                          )}

                          {presentMessage.text && (
                            <div className={`p-3 rounded-xl flex gap-2 items-center text-xs font-medium mt-3 ${
                              presentMessage.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
                            }`}>
                              {presentMessage.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle size={14} />}
                              {presentMessage.text}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                      <p className="text-[10px] text-gray-400 font-medium italic px-1">
                        The analyzer uses Groq AI (Llama 3.3) to cross-verify login records, biometric logs, location data, and online activity for high-precision decision making.
                      </p>

                    {/* Response Form */}
                    {!selectedDispute.response && (
                      <div id="response-form" className="pt-6 border-t border-gray-100 space-y-4">
                        <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 px-1">
                          <Reply size={16} className="text-amber-500" />
                          Send Official Response
                        </h3>
                        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm focus-within:ring-2 focus-within:ring-amber-500 transition-all">
                          <textarea
                            value={responseText}
                            onChange={(e) => setResponseText(e.target.value)}
                            placeholder="Type your official response here..."
                            className="w-full border-none focus:ring-0 p-0 text-sm resize-none min-h-[100px]"
                            maxLength={2000}
                          />
                          <div className="flex justify-between items-center mt-2 pt-2 border-t border-gray-50">
                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                              {responseText.length} / 2000
                            </span>
                            <button
                              onClick={handleSubmitResponse}
                              disabled={isSubmittingResponse || !responseText.trim()}
                              className={`px-6 py-2 rounded-xl font-bold text-sm transition-all ${
                                isSubmittingResponse || !responseText.trim()
                                  ? 'bg-gray-100 text-gray-300 cursor-not-allowed'
                                  : 'bg-amber-500 text-white shadow-md active:scale-95'
                              }`}
                            >
                              {isSubmittingResponse ? <Loader size={16} className="animate-spin" /> : 'Submit'}
                            </button>
                          </div>
                        </div>
                        {responseMessage.text && (
                          <div className={`p-3 rounded-xl flex gap-2 items-center text-xs font-medium ${
                            responseMessage.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
                          }`}>
                            {responseMessage.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle size={14} />}
                            {responseMessage.text}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Floating Action Buttons Area */}
                  <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/80 backdrop-blur-md border-t border-gray-100 flex gap-3 z-40 sm:relative sm:bg-transparent sm:backdrop-blur-none sm:border-none">
                    <button
                      onClick={() => setShowChat(true)}
                      className="flex-1 py-4 bg-amber-500 text-white rounded-2xl font-bold shadow-lg shadow-amber-200 flex items-center justify-center gap-2 active:scale-95 transition-all"
                    >
                      <MessageCircle size={20} />
                      Chat with Student
                    </button>
                    {!selectedDispute.response && (
                      <button
                        onClick={() => {
                          const el = document.getElementById('response-form');
                          el?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="p-4 bg-white text-amber-600 border border-amber-100 rounded-2xl font-bold shadow-sm active:scale-95 transition-all"
                      >
                        <Reply size={20} />
                      </button>
                    )}
                  </div>
                </>
              ) : (
                /* Chat View */
                <div className="flex flex-col h-full w-full bg-[#f0f2f5]">
                  {/* Chat Header */}
                  <div className="bg-white border-b border-gray-200 p-3 flex items-center gap-3 sticky top-0 z-30 shadow-sm">
                    <button
                      onClick={() => setShowChat(false)}
                      className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                    >
                      <ArrowLeft size={20} className="text-gray-600" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-base font-bold text-gray-900 truncate">{selectedDispute.studentName}</h3>
                      <p className="text-[10px] text-green-500 font-bold uppercase tracking-wider">Online Support</p>
                    </div>
                  </div>

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 flex flex-col">
                    {messages.length === 0 ? (
                      <div className="text-center text-gray-400 py-12 flex-1 flex flex-col items-center justify-center space-y-2">
                        <div className="p-4 bg-white rounded-full shadow-sm">
                          <MessageCircle size={32} className="text-gray-200" />
                        </div>
                        <p className="text-xs font-medium">Messages are end-to-end encrypted</p>
                      </div>
                    ) : (
                      <>
                        {messages.map((msg) => {
                          const isCurrentUser = msg.senderId === auth.currentUser?.uid;
                          return (
                            <div
                              key={msg.id}
                              className={`flex ${isCurrentUser ? 'justify-end' : 'justify-start'}`}
                            >
                              <div
                                className={`max-w-[85%] px-3 py-2 rounded-2xl shadow-sm relative ${
                                  isCurrentUser
                                    ? 'bg-[#dcf8c6] text-gray-800 rounded-tr-none'
                                    : 'bg-white text-gray-800 rounded-tl-none'
                                }`}
                              >
                                {!isCurrentUser && (
                                  <p className="text-[10px] font-bold text-amber-600 mb-0.5">{msg.senderName}</p>
                                )}
                                {msg.message && <p className="text-sm leading-relaxed">{msg.message}</p>}
                                
                                {msg.attachments && msg.attachments.length > 0 && (
                                  <div className="mt-2 grid gap-1">
                                    {msg.attachments.map((att, idx) => {
                                      const thumbnail = att.type.startsWith('image/') ? `data:${att.type};base64,${att.data}` : null;
                                      return (
                                        <button
                                          key={idx}
                                          onClick={() => setPreviewingAttachment(att)}
                                          className="block overflow-hidden rounded-lg border border-black/5"
                                        >
                                          {thumbnail ? (
                                            <img
                                              src={thumbnail}
                                              alt={att.name}
                                              className="w-full h-auto max-h-60 object-cover"
                                            />
                                          ) : (
                                            <div className="bg-black/5 p-2 flex items-center gap-2">
                                              <span className="text-lg">{getFileIcon(att.type)}</span>
                                              <span className="text-[10px] font-medium truncate">{att.name}</span>
                                            </div>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}

                                <div className="flex items-center justify-end gap-1 mt-1">
                                  <span className="text-[9px] text-gray-400">
                                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                  {isCurrentUser && <CheckCircle size={10} className="text-blue-400" />}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        <div ref={messagesEndRef} className="h-2" />
                      </>
                    )}
                  </div>

                  {/* Message Input */}
                  <div className="p-2 bg-white border-t border-gray-200">
                    {chatAttachments.length > 0 && (
                      <div className="flex gap-2 p-2 overflow-x-auto pb-3">
                        {chatAttachments.map((att, idx) => (
                          <div key={idx} className="relative flex-shrink-0 w-16 h-16 rounded-xl border border-gray-100 overflow-hidden bg-gray-50">
                            {att.type.startsWith('image/') ? (
                              <img src={`data:${att.type};base64,${att.data}`} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xl">
                                {getFileIcon(att.type)}
                              </div>
                            )}
                            <button
                              onClick={() => removeChatAttachment(idx)}
                              className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-0.5"
                            >
                              <X size={10} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2 px-2 py-1 bg-gray-100 rounded-3xl">
                      <button
                        onClick={() => chatFileInputRef.current?.click()}
                        className="p-2 text-gray-500 hover:text-amber-500 transition-colors"
                      >
                        <Download size={20} />
                      </button>
                      <input
                        type="text"
                        value={messageInput}
                        onChange={(e) => setMessageInput(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                        placeholder="Type a message..."
                        className="flex-1 bg-transparent border-none focus:ring-0 text-sm py-2"
                      />
                      <button
                        onClick={handleSendMessage}
                        disabled={sendingMessage || (!messageInput.trim() && chatAttachments.length === 0)}
                        className={`p-2 rounded-full transition-all ${
                          sendingMessage || (!messageInput.trim() && chatAttachments.length === 0)
                            ? 'text-gray-300'
                            : 'text-amber-500 active:scale-90'
                        }`}
                      >
                        {sendingMessage ? <Loader size={20} className="animate-spin" /> : <Send size={20} />}
                      </button>
                    </div>
                    <input
                      type="file"
                      ref={chatFileInputRef}
                      onChange={handleChatFileSelect}
                      className="hidden"
                      multiple
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-12 bg-white rounded-2xl border border-gray-200">
          <MessageCircle size={48} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-600 font-medium">No disputes found</p>
          <p className="text-gray-500 text-sm mt-1">
            {searchQuery
              ? `No disputes match "${searchQuery}"`
              : 'Students can submit disputes for absences they believe are incorrect'}
          </p>
        </div>
      )}
    </div>

      {/* Preview Modal */}
      {previewingAttachment && (
        <div className="fixed inset-0 bg-black bg-opacity-75 z-60 flex items-center justify-center p-4" onClick={() => setPreviewingAttachment(null)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center p-4 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 truncate">
                {previewingAttachment?.name}
              </h3>
              <button
                onClick={() => setPreviewingAttachment(null)}
                className="p-2 hover:bg-gray-100 rounded-full transition"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 max-h-[75vh] overflow-auto flex items-center justify-center bg-gray-50">
              {previewingAttachment?.type.startsWith('image/') ? (
                <img
                  src={`data:${previewingAttachment?.type};base64,${previewingAttachment?.data}`}
                  alt={previewingAttachment?.name}
                  className="max-w-full h-auto rounded-lg"
                />
              ) : previewingAttachment?.type === 'application/pdf' ? (
                <iframe
                  src={`data:${previewingAttachment?.type};base64,${previewingAttachment?.data}`}
                  className="w-full h-[600px]"
                  title={previewingAttachment?.name}
                />
              ) : (
                <div className="text-center text-gray-500">
                  <p className="text-sm">Preview not available for this file type</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GrievanceRedressalSection;
