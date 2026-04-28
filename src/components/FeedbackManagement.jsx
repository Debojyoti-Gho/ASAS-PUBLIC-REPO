import React, { useState, useEffect } from 'react';
import { 
  MessageCircle, Plus, Trash2, Edit3, Send, PieChart, 
  BarChart, Users, Clock, CheckCircle, AlertCircle, 
  Sparkles, ChevronRight, X, Mail, Layout, Save, 
  ChevronDown, TrendingUp, Activity, Star, List, Power, Download, Lock, UserPlus
} from 'lucide-react';
import { feedbackService } from '../feedbackService';
import { auth } from '../firebaseConfig';
import ModernProgressBar from './ModernProgressBar';
import { sendFeedbackNotification } from '../emailService';
import { generateFeedbackDescription } from '../groqService';

const FeedbackManagement = ({ students = [] }) => {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedForm, setSelectedForm] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [showResponsesModal, setShowResponsesModal] = useState(false);
  const [currentResponses, setCurrentResponses] = useState([]);
  const [loadingResponses, setLoadingResponses] = useState(false);
  const [isSendingNotifications, setIsSendingNotifications] = useState(false);
  const [notificationProgress, setNotificationProgress] = useState({ current: 0, total: 0 });
  const [showSingleResendModal, setShowSingleResendModal] = useState(false);
  const [singleResendEmail, setSingleResendEmail] = useState('');
  const [viewMode, setViewMode] = useState('individual'); // individual or summary

  // Form Creation State
  const initialFormState = {
    title: '',
    description: '',
    template: 'general',
    isAnonymous: true,
    active: true,
    frequency: 'weekly', // daily, weekly, monthly, always
    questions: [
      { id: Date.now(), type: 'rating', label: 'How would you rate today\'s session?', required: true },
      { id: Date.now() + 1, type: 'text', label: 'What was the most important thing you learned?', required: true }
    ]
  };
  const [newForm, setNewForm] = useState(initialFormState);

  const addQuestion = (type = 'text') => {
    setNewForm(prev => ({
      ...prev,
      questions: [
        ...prev.questions,
        { 
          id: Date.now(), 
          type, 
          label: '', 
          required: false,
          options: ['radio', 'checkbox', 'select', 'multiple_choice'].includes(type) ? ['Option 1'] : undefined
        }
      ]
    }));
  };

  const addOption = (questionId) => {
    setNewForm(prev => ({
      ...prev,
      questions: prev.questions.map(q => 
        q.id === questionId 
          ? { ...q, options: [...(q.options || []), `Option ${(q.options?.length || 0) + 1}`] } 
          : q
      )
    }));
  };

  const updateOption = (questionId, optionIndex, value) => {
    setNewForm(prev => ({
      ...prev,
      questions: prev.questions.map(q => 
        q.id === questionId 
          ? { ...q, options: q.options.map((opt, i) => i === optionIndex ? value : opt) } 
          : q
      )
    }));
  };

  const removeOption = (questionId, optionIndex) => {
    setNewForm(prev => ({
      ...prev,
      questions: prev.questions.map(q => 
        q.id === questionId 
          ? { ...q, options: q.options.filter((_, i) => i !== optionIndex) } 
          : q
      )
    }));
  };

  const removeQuestion = (id) => {
    setNewForm(prev => ({
      ...prev,
      questions: prev.questions.filter(q => q.id !== id)
    }));
  };

  const updateQuestion = (id, updates) => {
    setNewForm(prev => ({
      ...prev,
      questions: prev.questions.map(q => q.id === id ? { ...q, ...updates } : q)
    }));
  };

  const handleGenerateDescription = async () => {
    if (!newForm.title) {
      alert('Please enter a title first');
      return;
    }
    
    setIsGeneratingDescription(true);
    try {
      const aiDesc = await generateFeedbackDescription(newForm.title, newForm.template);
      setNewForm(prev => ({ ...prev, description: aiDesc }));
    } catch (error) {
      console.error('Error:', error);
      alert('Failed to generate description. Please try again.');
    } finally {
      setIsGeneratingDescription(false);
    }
  };

  const templates = {
    general: [
      { id: 1, type: 'rating', label: 'Overall Satisfaction', required: true },
      { id: 2, type: 'text', label: 'Key Takeaways', required: true },
      { id: 3, type: 'text', label: 'Additional Comments', required: false }
    ],
    technical: [
      { id: 1, type: 'rating', label: 'Technical Complexity', required: true },
      { id: 2, type: 'rating', label: 'Clarity of Concepts', required: true },
      { id: 3, type: 'text', label: 'Which part was hardest to understand?', required: true }
    ],
    engagement: [
      { id: 1, type: 'rating', label: 'How engaging was the session?', required: true },
      { id: 2, type: 'rating', label: 'Teacher-Student Interaction', required: true },
      { id: 3, type: 'text', label: 'One thing that kept you interested:', required: false }
    ],
    app_experience: [
      { id: 1, type: 'rating', label: 'App Performance & Speed', required: true },
      { id: 2, type: 'rating', label: 'Ease of Attendance Marking', required: true },
      { id: 3, type: 'text', label: 'What feature would you like to see added to the app?', required: true }
    ]
  };

  useEffect(() => {
    loadForms();
  }, []);

  const loadForms = async () => {
    setLoading(true);
    const data = await feedbackService.getAllForms();
    setForms(data);
    setLoading(false);
  };

  const handleToggleActive = async (form) => {
    const result = await feedbackService.updateForm(form.id, { active: !form.active });
    if (result.success) loadForms();
  };

  const handleResendNotifications = async (form) => {
    if (!students || students.length === 0) {
      alert('No students enrolled to notify.');
      return;
    }

    if (!window.confirm(`Are you sure you want to resend email notifications for "${form.title}" to all students?`)) {
      return;
    }

    setIsSendingNotifications(true);
    setNotificationProgress({ current: 0, total: students.length });
    let sentCount = 0;
    
    try {
      for (const student of students) {
        if (student.email) {
          await sendFeedbackNotification({
            email: student.email,
            studentName: student.name,
            formTitle: form.title,
            formDescription: form.description,
            formId: form.id,
            studentUid: student.uid || student.id
          });
          sentCount++;
          setNotificationProgress(prev => ({ ...prev, current: sentCount }));
        }
      }
      alert(`Successfully sent notifications to ${sentCount} students.`);
    } catch (error) {
      console.error('Error resending notifications:', error);
      alert('An error occurred while sending notifications.');
    } finally {
      setIsSendingNotifications(false);
    }
  };

  const handleSingleResend = async () => {
    if (!singleResendEmail || !selectedForm) return;
    
    setIsSendingNotifications(true);
    try {
      // Find student details if they exist in our list
      const student = students.find(s => s.email?.toLowerCase() === singleResendEmail.toLowerCase());
      
      const result = await sendFeedbackNotification({
        email: singleResendEmail,
        studentName: student?.name || 'Student',
        formTitle: selectedForm.title,
        formDescription: selectedForm.description,
        formId: selectedForm.id,
        studentUid: student?.uid || student?.id || 'guest'
      });

      if (result.success) {
        alert(`Notification sent successfully to ${singleResendEmail}`);
        setShowSingleResendModal(false);
        setSingleResendEmail('');
      } else {
        alert('Failed to send notification. Please try again.');
      }
    } catch (error) {
      console.error('Single resend error:', error);
      alert('An error occurred while sending the notification.');
    } finally {
      setIsSendingNotifications(false);
    }
  };

  const handleEditForm = (form) => {
    setNewForm(form);
    setIsEditing(true);
    setShowCreateModal(true);
  };

  const handleSaveForm = async () => {
    let result;
    if (isEditing) {
      result = await feedbackService.updateForm(newForm.id, newForm);
    } else {
      result = await feedbackService.createForm({
        ...newForm,
        creatorId: auth.currentUser?.uid,
        creatorName: auth.currentUser?.displayName || 'Teacher'
      });
    }
    
    if (result.success) {
      // Automatically send emails to all students if it's a NEW form
      if (!isEditing && students && students.length > 0) {
        students.forEach(student => {
          if (student.email) {
            sendFeedbackNotification({
              email: student.email,
              studentName: student.name,
              formTitle: newForm.title,
              formDescription: newForm.description,
              formId: result.formId, // Use result.formId for NEW forms
              studentUid: student.uid || student.id
            });
          }
        });
      }

      setShowCreateModal(false);
      setIsEditing(false);
      loadForms();
      setNewForm(initialFormState);
    }
  };

  const handleDeleteForm = async (id) => {
    if (window.confirm('Are you sure you want to delete this feedback form?')) {
      const result = await feedbackService.deleteForm(id);
      if (result.success) loadForms();
    }
  };

  const handleAnalyze = async (id) => {
    setIsAnalyzing(true);
    const result = await feedbackService.analyzeFeedback(id);
    setAnalytics(result);
    setIsAnalyzing(false);
  };

  const handleViewResponses = async (form) => {
    setSelectedForm(form);
    setShowResponsesModal(true);
    setLoadingResponses(true);
    setViewMode('individual');
    const responses = await feedbackService.getResponsesForForm(form.id);
    setCurrentResponses(responses);
    setLoadingResponses(false);
  };

  const getSummaryAnalytics = () => {
    if (!currentResponses.length || !selectedForm) return null;

    const summary = selectedForm.questions.map(q => {
      const answers = currentResponses.map(r => r.answers?.[q.id]).filter(a => a !== undefined);
      
      if (q.type === 'rating') {
        const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        answers.forEach(a => { if (counts[a] !== undefined) counts[a]++; });
        const avg = (answers.reduce((a, b) => a + b, 0) / (answers.length || 1)).toFixed(1);
        return { ...q, counts, avg, total: answers.length };
      }
      
      if (['radio', 'checkbox', 'select'].includes(q.type)) {
        const counts = {};
        q.options.forEach(opt => counts[opt] = 0);
        answers.forEach(a => {
          if (Array.isArray(a)) {
            a.forEach(val => { if (counts[val] !== undefined) counts[val]++; });
          } else {
            if (counts[a] !== undefined) counts[a]++;
          }
        });
        return { ...q, counts, total: answers.length };
      }

      return { ...q, total: answers.length };
    });

    return summary;
  };

  const handleExportCSV = () => {
    if (!currentResponses.length) return;
    
    // Header
    const headers = ['Student Name', 'Enrollment', 'Date', ...selectedForm.questions.map(q => q.label)];
    
    // Rows
    const rows = currentResponses.map(resp => [
      resp.studentName || 'Anonymous',
      resp.enrollment || 'N/A',
      new Date(resp.submittedAt).toLocaleString(),
      ...selectedForm.questions.map(q => {
        const ans = resp.answers?.[q.id];
        if (Array.isArray(ans)) return ans.join('; ');
        return ans || '';
      })
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${selectedForm.title}_responses.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-indigo-50">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-indigo-600" />
            Feedback Management
          </h2>
          <p className="text-gray-500 text-sm mt-1">Design, deploy and analyze student feedback with AI insights.</p>
        </div>
        <button 
          onClick={() => {
            setNewForm(initialFormState);
            setIsEditing(false);
            setShowCreateModal(true);
          }}
          className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-xl transition-all shadow-md shadow-indigo-100 font-medium"
        >
          <Plus className="w-5 h-5" />
          Create New Form
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Forms List */}
        <div className="lg:col-span-2 space-y-4">
          {isSendingNotifications && (
            <div className="bg-indigo-600 p-4 rounded-2xl text-white shadow-lg animate-in slide-in-from-top-4 duration-500 mb-6">
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/20 border-t-white"></div>
                  <span className="text-sm font-bold tracking-tight">Sending Notifications...</span>
                </div>
                <span className="text-xs font-black bg-white/20 px-2 py-0.5 rounded-lg">
                  {notificationProgress.current} / {notificationProgress.total}
                </span>
              </div>
              <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-white transition-all duration-300 ease-out"
                  style={{ width: `${(notificationProgress.current / notificationProgress.total) * 100}%` }}
                ></div>
              </div>
              <p className="text-[10px] text-indigo-100 mt-2 font-medium">Please don't close this tab until the process is complete.</p>
            </div>
          )}

          <h3 className="text-lg font-semibold text-gray-700 flex items-center gap-2 mb-2">
            <Layout className="w-5 h-5 text-indigo-500" />
            Active Feedback Forms
          </h3>
          
          {loading ? (
            <div className="flex items-center justify-center py-20 bg-white rounded-2xl border border-dashed border-gray-200">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
            </div>
          ) : forms.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-gray-200">
              <MessageCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No feedback forms created yet.</p>
            </div>
          ) : (
            forms.map(form => (
              <div 
                key={form.id}
                className={`group bg-white p-5 rounded-2xl border transition-all hover:shadow-lg ${selectedForm?.id === form.id ? 'border-indigo-500 shadow-indigo-50' : 'border-gray-100'}`}
                onClick={() => setSelectedForm(form)}
              >
                <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        form.active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                      }`}>
                        {form.active ? 'Active' : 'Inactive'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        form.template === 'technical' ? 'bg-amber-100 text-amber-700' : 
                        form.template === 'engagement' ? 'bg-emerald-100 text-emerald-700' : 
                        'bg-indigo-100 text-indigo-700'
                      }`}>
                        {form.template}
                      </span>
                      <span className="text-xs text-gray-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(form.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h4 className="font-bold text-gray-800 text-lg group-hover:text-indigo-600 transition-colors truncate">{form.title}</h4>
                    <p className="text-sm text-gray-500 line-clamp-2 mt-1">{form.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 sm:justify-end w-full sm:w-auto">
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleToggleActive(form); }}
                      className={`p-2 rounded-lg transition-colors ${form.active ? 'text-emerald-600 hover:bg-emerald-50' : 'text-gray-400 hover:bg-gray-50'}`}
                      title={form.active ? "Deactivate Form" : "Activate Form"}
                    >
                      <Power className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleResendNotifications(form); }}
                      disabled={isSendingNotifications}
                      className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors disabled:opacity-50"
                      title="Resend All Notifications"
                    >
                      <Mail className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); setSelectedForm(form); setShowSingleResendModal(true); }}
                      disabled={isSendingNotifications}
                      className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors disabled:opacity-50"
                      title="Send to Single Student"
                    >
                      <UserPlus className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleViewResponses(form); }}
                      className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                      title="View Responses"
                    >
                      <MessageCircle className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleEditForm(form); }}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      title="Edit Form"
                    >
                      <Edit3 className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleAnalyze(form.id); }}
                      className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                      title="AI Analysis"
                    >
                      <Sparkles className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleDeleteForm(form.id); }}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                
                <div className="mt-4 pt-4 border-t border-gray-50 flex items-center justify-between text-xs text-gray-400">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1">
                      <Users className="w-4 h-4 text-gray-300" />
                      {form.questions?.length || 0} Questions
                    </span>
                    <span className="flex items-center gap-1">
                      <Send className="w-4 h-4 text-gray-300" />
                      Automatic Email Active
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-400 group-hover:translate-x-1 transition-all" />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Sidebar / Analytics */}
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-indigo-600 to-violet-700 p-6 rounded-3xl text-white shadow-xl shadow-indigo-100 relative overflow-hidden">
            <Sparkles className="absolute top-[-10px] right-[-10px] w-24 h-24 text-white/10 rotate-12" />
            <h3 className="text-lg font-bold flex items-center gap-2 mb-4">
              <TrendingUp className="w-5 h-5" />
              AI Feedback Insights
            </h3>
            
            {isAnalyzing ? (
              <div className="space-y-4 py-4">
                <div className="flex items-center justify-between text-sm mb-1">
                  <span>Analyzing responses...</span>
                  <span>75%</span>
                </div>
                <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                  <div className="h-full bg-white w-3/4 animate-pulse"></div>
                </div>
                <p className="text-xs text-indigo-100 animate-pulse">Running sentiment analysis and pattern recognition...</p>
              </div>
            ) : analytics ? (
              <div className="space-y-4 max-h-[600px] overflow-y-auto custom-scrollbar pr-1">
                <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10 shadow-sm">
                  <div className="flex justify-between items-end mb-2">
                    <span className="text-[10px] text-indigo-100 uppercase font-black tracking-widest">Satisfaction Score</span>
                    <span className="text-3xl font-black leading-none">{analytics.satisfactionScore}%</span>
                  </div>
                  <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-1000 ${
                        analytics.satisfactionScore > 70 ? 'bg-emerald-400' : 
                        analytics.satisfactionScore > 40 ? 'bg-amber-400' : 'bg-rose-400'
                      }`}
                      style={{ width: `${analytics.satisfactionScore}%` }}
                    ></div>
                  </div>
                  <p className="text-[10px] text-indigo-100 mt-2 font-bold uppercase tracking-wider">
                    Sentiment: <span className="text-white">{analytics.sentiment}</span>
                  </p>
                </div>

                <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                  <p className="text-[10px] text-indigo-100 uppercase font-black tracking-widest mb-2">Executive Summary</p>
                  <p className="text-sm text-white/90 leading-relaxed italic">"{analytics.summary}"</p>
                </div>

                <div className="space-y-3">
                  <p className="text-[10px] text-indigo-100 uppercase font-black tracking-widest px-1">Key Themes</p>
                  <div className="flex flex-wrap gap-2">
                    {analytics.keyThemes?.map((theme, idx) => (
                      <span key={idx} className="px-3 py-1 bg-white/10 text-white text-[11px] font-bold rounded-full border border-white/5">
                        # {theme}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] text-indigo-100 uppercase font-black tracking-widest px-1">AI Suggestions</p>
                  {analytics.suggestions?.map((suggestion, idx) => (
                    <div key={idx} className="flex gap-2 text-xs bg-indigo-900/40 p-3 rounded-xl border border-white/5 group hover:bg-indigo-800/50 transition-all">
                      <Sparkles className="w-3 h-3 text-emerald-400 flex-shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                      <p className="text-indigo-50 font-medium leading-relaxed">{suggestion}</p>
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <button 
                    onClick={() => setAnalytics(null)}
                    className="w-full bg-white/10 hover:bg-rose-500/20 text-white text-[10px] font-black uppercase tracking-widest py-3 rounded-xl transition-all border border-white/5"
                  >
                    Clear Analytics
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-10">
                <Activity className="w-12 h-12 text-white/30 mx-auto mb-3" />
                <p className="text-indigo-100 text-sm">Select a form and click the sparkle icon to generate AI analytics.</p>
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
              <Mail className="w-5 h-5 text-indigo-500" />
              Email Integration
            </h3>
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                <div className="bg-white p-2 rounded-lg text-indigo-600 shadow-sm">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-700">Auto-Email Enabled</p>
                  <p className="text-[10px] text-gray-500">Sent to all enrolled students</p>
                </div>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">
                Whenever a new form is published, students will receive an automated email via Brevo with a direct link to the feedback dashboard.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Responses Modal */}
      {showResponsesModal && selectedForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in duration-300">
            <div className="bg-emerald-600 p-6 text-white flex justify-between items-center">
              <div>
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <MessageCircle className="w-6 h-6" />
                  Student Responses
                </h3>
                <div className="flex items-center gap-4 mt-2">
                  <button 
                    onClick={() => setViewMode('individual')}
                    className={`text-xs font-bold px-3 py-1 rounded-full transition-all ${viewMode === 'individual' ? 'bg-white text-emerald-600 shadow-lg' : 'bg-emerald-500 text-emerald-100 hover:bg-emerald-400'}`}
                  >
                    Individual Responses
                  </button>
                  <button 
                    onClick={() => setViewMode('summary')}
                    className={`text-xs font-bold px-3 py-1 rounded-full transition-all ${viewMode === 'summary' ? 'bg-white text-emerald-600 shadow-lg' : 'bg-emerald-500 text-emerald-100 hover:bg-emerald-400'}`}
                  >
                    Visual Summary
                  </button>
                </div>
              </div>
              <button 
                onClick={() => setShowResponsesModal(false)}
                className="p-2 hover:bg-white/20 rounded-full transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-8 max-h-[70vh] overflow-y-auto custom-scrollbar bg-gray-50/30">
              {loadingResponses ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-600"></div>
                  <p className="text-gray-500 font-medium">Loading responses...</p>
                </div>
              ) : currentResponses.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-gray-200">
                  <MessageCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">No responses submitted for this form yet.</p>
                </div>
              ) : viewMode === 'summary' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {getSummaryAnalytics().map((q, idx) => (
                    <div key={idx} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                      <div className="flex justify-between items-start mb-4">
                        <h4 className="font-bold text-gray-800 text-sm leading-snug">{q.label}</h4>
                        {q.type === 'rating' && (
                          <span className="bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-md text-[10px] font-black">
                            AVG: {q.avg}/5
                          </span>
                        )}
                      </div>

                      <div className="space-y-3">
                        {q.type === 'rating' ? (
                          [5, 4, 3, 2, 1].map(score => {
                            const count = q.counts[score] || 0;
                            const percentage = (count / (q.total || 1)) * 100;
                            return (
                              <div key={score} className="space-y-1">
                                <div className="flex justify-between text-[10px] font-bold text-gray-500">
                                  <span>{score} Stars</span>
                                  <span>{count} responses ({percentage.toFixed(0)}%)</span>
                                </div>
                                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                  <div 
                                    className="h-full bg-amber-400 rounded-full" 
                                    style={{ width: `${percentage}%` }}
                                  ></div>
                                </div>
                              </div>
                            );
                          })
                        ) : ['radio', 'checkbox', 'select'].includes(q.type) ? (
                          Object.entries(q.counts).map(([opt, count]) => {
                            const percentage = (count / (q.total || 1)) * 100;
                            return (
                              <div key={opt} className="space-y-1">
                                <div className="flex justify-between text-[10px] font-bold text-gray-500">
                                  <span className="truncate pr-4">{opt}</span>
                                  <span>{count} ({percentage.toFixed(0)}%)</span>
                                </div>
                                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                  <div 
                                    className="h-full bg-indigo-500 rounded-full" 
                                    style={{ width: `${percentage}%` }}
                                  ></div>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-gray-400 bg-gray-50 p-3 rounded-xl">
                            <MessageCircle className="w-4 h-4" />
                            <span>{q.total} text responses submitted</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-6">
                  {currentResponses.map((response, idx) => (
                    <div key={idx} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center font-bold">
                            {response.studentName?.charAt(0) || 'S'}
                          </div>
                          <div>
                            <h4 className="font-bold text-gray-800">{response.studentName || 'Anonymous Student'}</h4>
                            <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold">
                              Enrollment: {response.enrollment || 'N/A'} • {new Date(response.submittedAt).toLocaleString()}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                        {selectedForm.questions.map((q, qIdx) => (
                          <div key={qIdx} className="bg-gray-50 p-4 rounded-xl">
                            <p className="text-xs font-bold text-gray-400 uppercase mb-2 tracking-wide">{q.label}</p>
                            <div className="text-sm text-gray-700">
                              {q.type === 'rating' ? (
                                <div className="flex items-center gap-1">
                                  {[1, 2, 3, 4, 5].map(star => (
                                    <Star 
                                      key={star} 
                                      className={`w-4 h-4 ${star <= (response.answers?.[q.id] || 0) ? 'text-amber-400 fill-current' : 'text-gray-200'}`} 
                                    />
                                  ))}
                                  <span className="ml-2 font-bold text-gray-600">{response.answers?.[q.id]}/5</span>
                                </div>
                              ) : Array.isArray(response.answers?.[q.id]) ? (
                                <div className="flex flex-wrap gap-1">
                                  {response.answers[q.id].map((val, vIdx) => (
                                    <span key={vIdx} className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-md text-[10px] font-bold">
                                      {val}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <p className="italic leading-relaxed">"{response.answers?.[q.id] || 'No answer provided'}"</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-between items-center">
              <button 
                onClick={handleExportCSV}
                disabled={currentResponses.length === 0}
                className="flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50"
              >
                <Download className="w-5 h-5" />
                Export CSV
              </button>
              <button 
                onClick={() => setShowResponsesModal(false)}
                className="px-8 py-3 bg-white border border-gray-200 text-gray-600 font-bold rounded-xl hover:bg-gray-50 transition-all shadow-sm"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in duration-300">
            <div className="bg-indigo-600 p-6 text-white flex justify-between items-center">
              <div>
                <h3 className="text-xl font-bold flex items-center gap-2">
                  {isEditing ? <Edit3 className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
                  {isEditing ? 'Edit Feedback Form' : 'Design Feedback Form'}
                </h3>
                <p className="text-indigo-100 text-xs mt-1">
                  {isEditing ? 'Update your questions and settings' : 'Configure your questions and template'}
                </p>
              </div>
              <button 
                onClick={() => setShowCreateModal(false)}
                className="p-2 hover:bg-white/20 rounded-full transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 text-left">Form Title</label>
                  <input 
                    type="text"
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    placeholder="e.g., Weekly Feedback - OS Lab"
                    value={newForm.title}
                    onChange={(e) => setNewForm({...newForm, title: e.target.value})}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-center justify-between p-4 bg-indigo-50 rounded-xl border border-indigo-100">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${newForm.isAnonymous ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-600'}`}>
                        {newForm.isAnonymous ? <Lock className="w-5 h-5" /> : <Users className="w-5 h-5" />}
                      </div>
                      <div className="text-left">
                        <p className="text-sm font-bold text-gray-800">Anonymous</p>
                        <p className="text-[10px] text-gray-500">{newForm.isAnonymous ? 'Identity Hidden' : 'Names Visible'}</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setNewForm(prev => ({ ...prev, isAnonymous: !prev.isAnonymous }))}
                      className={`w-12 h-6 rounded-full p-1 transition-all ${newForm.isAnonymous ? 'bg-indigo-600' : 'bg-gray-300'}`}
                    >
                      <div className={`w-4 h-4 bg-white rounded-full transition-all ${newForm.isAnonymous ? 'translate-x-6' : 'translate-x-0'}`}></div>
                    </button>
                  </div>

                  <div className="p-4 bg-amber-50 rounded-xl border border-amber-100">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 bg-amber-600 text-white rounded-full flex items-center justify-center">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div className="text-left flex-1">
                        <p className="text-xs font-bold text-gray-800 uppercase tracking-widest">Frequency</p>
                      </div>
                    </div>
                    <select 
                      value={newForm.frequency}
                      onChange={(e) => setNewForm({...newForm, frequency: e.target.value})}
                      className="w-full bg-white border-none rounded-lg text-xs font-bold py-2 px-2 outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="always">Every Session (Always)</option>
                      <option value="hourly">Every Hour</option>
                      <option value="daily">Once Every Day</option>
                      <option value="weekly">Once Every Week</option>
                      <option value="monthly">Once Every Month</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest text-left">Description</label>
                    <button
                      onClick={handleGenerateDescription}
                      disabled={isGeneratingDescription || !newForm.title}
                      className="flex items-center gap-1.5 text-[10px] font-black text-indigo-600 hover:text-indigo-700 disabled:opacity-50 transition-all uppercase tracking-widest"
                    >
                      {isGeneratingDescription ? (
                        <div className="w-3 h-3 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      AI Auto-Generate
                    </button>
                  </div>
                  <textarea 
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all resize-none h-24"
                    placeholder="Tell students why this feedback is important..."
                    value={newForm.description}
                    onChange={(e) => setNewForm({...newForm, description: e.target.value})}
                  ></textarea>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest text-left">Custom Questions (Google Forms Style)</label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { type: 'text', icon: MessageCircle, label: 'Short' },
                        { type: 'paragraph', icon: List, label: 'Long' },
                        { type: 'radio', icon: CheckCircle, label: 'MCQ' },
                        { type: 'checkbox', icon: Layout, label: 'Check' },
                        { type: 'select', icon: ChevronDown, label: 'Drop' },
                        { type: 'rating', icon: Star, label: 'Rate' }
                      ].map(btn => (
                        <button 
                          key={btn.type}
                          onClick={() => addQuestion(btn.type)}
                          className="flex items-center gap-1 px-2 py-1 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition-colors text-[10px] font-bold uppercase"
                        >
                          <btn.icon className="w-3 h-3" />
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {newForm.questions.map((q, idx) => (
                      <div key={q.id} className="p-5 bg-white border border-gray-200 rounded-2xl shadow-sm space-y-4 animate-in slide-in-from-top-2 duration-300">
                        <div className="flex items-start gap-3">
                          <span className="w-6 h-6 bg-indigo-600 text-white rounded-lg flex items-center justify-center text-xs font-bold mt-1">{idx + 1}</span>
                          <div className="flex-1 space-y-3">
                            <div className="flex gap-2">
                              <input 
                                type="text"
                                className="flex-1 px-3 py-2 bg-gray-50 border-none rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-bold"
                                placeholder="Question Label..."
                                value={q.label}
                                onChange={(e) => updateQuestion(q.id, { label: e.target.value })}
                              />
                              <select 
                                value={q.type}
                                onChange={(e) => updateQuestion(q.id, { type: e.target.value })}
                                className="px-2 py-2 bg-gray-50 border-none rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                              >
                                <option value="text">Short Answer</option>
                                <option value="paragraph">Paragraph</option>
                                <option value="radio">Multiple Choice</option>
                                <option value="checkbox">Checkboxes</option>
                                <option value="select">Dropdown</option>
                                <option value="rating">Linear Scale (Rating)</option>
                              </select>
                              <button 
                                onClick={() => removeQuestion(q.id)}
                                className="p-2 text-gray-400 hover:text-red-500 transition-colors bg-gray-50 rounded-lg"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            {/* Options Editor for Choice-based questions */}
                            {['radio', 'checkbox', 'select'].includes(q.type) && (
                              <div className="pl-4 space-y-2 border-l-2 border-indigo-100">
                                {q.options?.map((opt, optIdx) => (
                                  <div key={optIdx} className="flex items-center gap-2">
                                    <div className={`w-3 h-3 rounded-full border border-gray-300 ${q.type === 'checkbox' ? 'rounded-sm' : ''}`}></div>
                                    <input 
                                      type="text"
                                      value={opt}
                                      onChange={(e) => updateOption(q.id, optIdx, e.target.value)}
                                      className="flex-1 px-2 py-1 bg-transparent border-b border-gray-100 focus:border-indigo-500 outline-none text-xs"
                                      placeholder={`Option ${optIdx + 1}`}
                                    />
                                    <button 
                                      onClick={() => removeOption(q.id, optIdx)}
                                      disabled={q.options.length <= 1}
                                      className="text-gray-300 hover:text-red-500 disabled:opacity-0 transition-all"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ))}
                                <button 
                                  onClick={() => addOption(q.id)}
                                  className="text-[10px] font-black text-indigo-600 hover:text-indigo-700 uppercase tracking-widest flex items-center gap-1 mt-2"
                                >
                                  <Plus className="w-3 h-3" />
                                  Add Option
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        <div className="flex items-center justify-end pt-2 border-t border-gray-50">
                          <label className="flex items-center gap-2 cursor-pointer group">
                            <span className="text-[10px] font-black text-gray-400 group-hover:text-indigo-600 transition-colors uppercase tracking-widest">Required</span>
                            <div 
                              onClick={() => updateQuestion(q.id, { required: !q.required })}
                              className={`w-8 h-4 rounded-full p-0.5 transition-all ${q.required ? 'bg-indigo-600' : 'bg-gray-200'}`}
                            >
                              <div className={`w-3 h-3 bg-white rounded-full transition-all ${q.required ? 'translate-x-4' : 'translate-x-0'}`}></div>
                            </div>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 text-left">Quick Templates</label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {Object.keys(templates).map(t => (
                      <button
                        key={t}
                        onClick={() => setNewForm({...newForm, template: t, questions: templates[t]})}
                        className={`p-3 rounded-xl border text-[10px] md:text-xs font-bold uppercase tracking-tighter md:tracking-normal transition-all ${
                          newForm.template === t 
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100' 
                            : 'bg-white border-gray-100 text-gray-600 hover:border-indigo-200'
                        }`}
                      >
                        {t.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
            </div>

            <div className="p-6 bg-gray-50 border-t border-gray-100 flex gap-3">
              <button 
                onClick={() => setShowCreateModal(false)}
                className="flex-1 px-6 py-3 bg-white border border-gray-200 text-gray-600 font-bold rounded-xl hover:bg-gray-50 transition-all"
              >
                Cancel
              </button>
              <button 
                onClick={handleSaveForm}
                disabled={!newForm.title}
                className="flex-1 px-6 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-indigo-100"
              >
                {isEditing ? 'Save Changes' : 'Publish & Send Emails'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Resend Modal */}
      {showSingleResendModal && selectedForm && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in duration-300">
            <div className="bg-indigo-600 p-6 text-white flex justify-between items-center">
              <div>
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <UserPlus className="w-6 h-6" />
                  Notify Single Student
                </h3>
                <p className="text-indigo-100 text-[10px] mt-1 uppercase tracking-widest font-bold">
                  Form: {selectedForm.title}
                </p>
              </div>
              <button 
                onClick={() => { setShowSingleResendModal(false); setSingleResendEmail(''); }}
                className="p-2 hover:bg-white/20 rounded-full transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-8 space-y-4">
              <div>
                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mb-2">Student Email Address</label>
                <input 
                  type="email"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all text-sm"
                  placeholder="e.g., student@example.com"
                  value={singleResendEmail}
                  onChange={(e) => setSingleResendEmail(e.target.value)}
                />
                <p className="text-[10px] text-gray-400 mt-2 italic leading-relaxed">
                  The system will automatically try to match this email with enrolled students to personalize the message.
                </p>
              </div>

              <button 
                onClick={handleSingleResend}
                disabled={!singleResendEmail || isSendingNotifications}
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 rounded-xl font-bold transition-all shadow-lg shadow-indigo-100 disabled:opacity-50"
              >
                {isSendingNotifications ? (
                  <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Send Notification
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FeedbackManagement;
