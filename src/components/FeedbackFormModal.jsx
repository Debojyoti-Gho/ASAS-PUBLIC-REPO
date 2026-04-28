import React, { useState, useEffect } from 'react';
import { 
  X, Star, Send, MessageCircle, CheckCircle, 
  Sparkles, Award, TrendingUp, Heart
} from 'lucide-react';
import { feedbackService } from '../feedbackService';
import { auth } from '../firebaseConfig';
import { sendFeedbackThankYouEmail } from '../emailService';

const FeedbackFormModal = ({ isOpen, onClose, studentData }) => {
  const [forms, setForms] = useState([]);
  const [activeForm, setActiveForm] = useState(null);
  const [answers, setAnswers] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [shouldShow, setShouldShow] = useState(false);

  useEffect(() => {
    if (isOpen) {
      checkFeedbackEligibility();
    }
  }, [isOpen]);

  const checkFeedbackEligibility = async () => {
    // 1. Check Time Constraint: After 1:40 PM (13:40)
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const isAfterTime = (hours > 13) || (hours === 13 && minutes >= 40);

    if (!isAfterTime) {
      setShouldShow(false);
      return;
    }

    // 2. Load Active Forms
    const allForms = await feedbackService.getAllForms();
    const activeOnes = allForms.filter(f => f.active);
    
    if (activeOnes.length === 0) {
      setShouldShow(false);
      return;
    }

    // Pick the most recent active form
    const currentForm = activeOnes[0];
    setActiveForm(currentForm);
    setForms(activeOnes);

    // 3. Check Frequency
    const frequency = currentForm.frequency || 'weekly';
    
    // Check localStorage for last seen based on frequency
    const lastSeen = localStorage.getItem(`feedback_last_seen_${currentForm.id}_${auth.currentUser?.uid}`);
    if (lastSeen) {
      const lastDate = new Date(lastSeen);
      const now = new Date();
      let shouldBlock = false;

      if (frequency === 'hourly') {
        const oneHourAgo = new Date();
        oneHourAgo.setHours(oneHourAgo.getHours() - 1);
        shouldBlock = lastDate > oneHourAgo;
      } else if (frequency === 'daily') {
        shouldBlock = lastDate.toDateString() === now.toDateString();
      } else if (frequency === 'weekly') {
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
        shouldBlock = lastDate > oneWeekAgo;
      } else if (frequency === 'monthly') {
        shouldBlock = lastDate.getMonth() === now.getMonth() && lastDate.getFullYear() === now.getFullYear();
      } else if (frequency === 'always') {
        shouldBlock = false; // Always show
      }

      if (shouldBlock) {
        setShouldShow(false);
        return;
      }
    }

    // 4. Check if already submitted (from student profile data)
    const lastFeedbackDate = studentData?.lastFeedbackDate;
    if (lastFeedbackDate && frequency !== 'always') {
      const lastDate = new Date(lastFeedbackDate);
      const now = new Date();
      let alreadyDone = false;

      if (frequency === 'hourly') {
        const oneHourAgo = new Date();
        oneHourAgo.setHours(oneHourAgo.getHours() - 1);
        alreadyDone = lastDate > oneHourAgo;
      }
      else if (frequency === 'daily') alreadyDone = lastDate.toDateString() === now.toDateString();
      else if (frequency === 'weekly') {
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
        alreadyDone = lastDate > oneWeekAgo;
      }
      else if (frequency === 'monthly') alreadyDone = lastDate.getMonth() === now.getMonth() && lastDate.getFullYear() === now.getFullYear();
      
      if (alreadyDone) {
        setAlreadySubmitted(true);
        setShouldShow(false);
        return;
      }
    }

    setAlreadySubmitted(false);
    setShouldShow(true);
    
    // Mark as seen so it doesn't pop up again for the same form within the frequency period
    localStorage.setItem(`feedback_last_seen_${currentForm.id}_${auth.currentUser?.uid}`, new Date().toISOString());
  };

  const handleRating = (questionId, value) => {
    setAnswers({ ...answers, [questionId]: value });
  };

  const handleInputChange = (questionId, value) => {
    setAnswers({ ...answers, [questionId]: value });
  };

  const handleCheckboxChange = (questionId, option, checked) => {
    const current = answers[questionId] || [];
    const updated = checked 
      ? [...current, option]
      : current.filter(item => item !== option);
    setAnswers({ ...answers, [questionId]: updated });
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    const responseData = {
      formId: activeForm.id,
      studentUid: auth.currentUser?.uid,
      studentName: activeForm.isAnonymous ? 'Anonymous' : (studentData?.name || 'Unknown Student'),
      enrollment: activeForm.isAnonymous ? 'N/A' : (studentData?.enrollment || 'N/A'),
      answers,
      submittedAt: new Date().toISOString(),
      isAnonymous: activeForm.isAnonymous
    };

    const result = await feedbackService.submitResponse(responseData);
    if (result.success) {
      // Send Professional Thank You Email
      if (studentData?.email) {
        sendFeedbackThankYouEmail({
          email: studentData.email,
          studentName: studentData.name || 'Student',
          formTitle: activeForm.title
        });
      }

      setIsSuccess(true);
      setTimeout(() => {
        onClose();
        setIsSuccess(false);
      }, 3000);
    }
    setIsSubmitting(false);
  };

  if (!isOpen || !shouldShow) return null;

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-indigo-900/60 backdrop-blur-sm animate-in fade-in duration-500">
      <div className="bg-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in slide-in-from-bottom-10 duration-500 border-2 border-white/20">
        
        {alreadySubmitted ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-16 h-16 bg-indigo-50 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="w-8 h-8 text-indigo-500" />
            </div>
            <h2 className="text-2xl font-black text-gray-800 tracking-tight">Weekly Goal Met!</h2>
            <p className="text-gray-500 text-sm leading-relaxed">
              You have already marked your feedback for this week. Thank you for your consistent support! 🌟
            </p>
            <button 
              onClick={onClose}
              className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-bold shadow-lg hover:bg-indigo-700 transition-all text-sm"
            >
              Great, thanks!
            </button>
          </div>
        ) : isSuccess ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle className="w-8 h-8 text-emerald-500" />
            </div>
            <h2 className="text-2xl font-black text-gray-800">Feedback Received!</h2>
            <p className="text-gray-500 text-sm">Thank you for helping us improve your learning experience. You're awesome! 🚀</p>
            <div className="flex justify-center gap-2">
              {[1, 2, 3].map(i => (
                <Sparkles key={i} className={`w-4 h-4 text-amber-400 animate-pulse delay-${i*200}`} />
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="relative h-32 bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-6 text-white flex flex-col justify-end">
              <button 
                onClick={onClose}
                className="absolute top-4 right-4 p-1.5 hover:bg-white/20 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              
              <div className="relative z-10">
                <div className="flex items-center gap-2 mb-1">
                  <span className="bg-white/20 backdrop-blur-md px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border border-white/20">
                    Student Pulse
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border border-white/20 ${activeForm.isAnonymous ? 'bg-amber-400/20 text-amber-200' : 'bg-emerald-400/20 text-emerald-200'}`}>
                    {activeForm.isAnonymous ? 'Anonymous Mode' : 'Identity Visible'}
                  </span>
                  <Sparkles className="w-3 h-3 text-amber-300" />
                </div>
                <h2 className="text-xl font-black tracking-tight leading-tight">{activeForm.title}</h2>
                <p className="text-indigo-100/80 text-xs mt-0.5 font-medium line-clamp-1">{activeForm.description}</p>
              </div>
            </div>

            {/* Questions */}
            <div className="p-6 space-y-6 max-h-[50vh] overflow-y-auto custom-scrollbar bg-gray-50/50 overflow-x-hidden">
              {activeForm.questions.map((q, idx) => (
                <div key={idx} className="space-y-3 animate-in fade-in slide-in-from-left duration-500" style={{ animationDelay: `${idx * 150}ms` }}>
                  <div className="flex items-start gap-2">
                    <span className="w-6 h-6 bg-indigo-600 text-white rounded-lg flex items-center justify-center font-bold text-xs shadow-md shadow-indigo-100 flex-shrink-0">
                      {idx + 1}
                    </span>
                    <label className="text-base font-bold text-gray-800 leading-snug">
                      {q.label}
                      {q.required && <span className="text-rose-500 ml-0.5">*</span>}
                    </label>
                  </div>

                  {(() => {
                    switch (q.type) {
                      case 'rating':
                        return (
                          <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-gray-100 shadow-sm group">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                onClick={() => handleRating(q.id, star)}
                                className={`group/star relative p-0.5 transition-all duration-300 transform hover:scale-110 ${
                                  (answers[q.id] || 0) >= star ? 'text-amber-400' : 'text-gray-200'
                                }`}
                              >
                                <Star 
                                  className={`w-7 h-7 ${ (answers[q.id] || 0) >= star ? 'fill-current' : ''}`}
                                  strokeWidth={1.5}
                                />
                              </button>
                            ))}
                          </div>
                        );
                      case 'radio':
                        return (
                          <div className="space-y-2">
                            {q.options?.map((opt, oIdx) => (
                              <label key={oIdx} className="flex items-center gap-3 p-3 bg-white border border-gray-100 rounded-xl cursor-pointer hover:bg-indigo-50 transition-colors">
                                <input 
                                  type="radio" 
                                  name={`q_${q.id}`} 
                                  value={opt}
                                  checked={answers[q.id] === opt}
                                  onChange={(e) => handleInputChange(q.id, e.target.value)}
                                  className="w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                />
                                <span className="text-sm font-medium text-gray-700">{opt}</span>
                              </label>
                            ))}
                          </div>
                        );
                      case 'checkbox':
                        return (
                          <div className="space-y-2">
                            {q.options?.map((opt, oIdx) => (
                              <label key={oIdx} className="flex items-center gap-3 p-3 bg-white border border-gray-100 rounded-xl cursor-pointer hover:bg-indigo-50 transition-colors">
                                <input 
                                  type="checkbox" 
                                  value={opt}
                                  checked={(answers[q.id] || []).includes(opt)}
                                  onChange={(e) => handleCheckboxChange(q.id, opt, e.target.checked)}
                                  className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                                />
                                <span className="text-sm font-medium text-gray-700">{opt}</span>
                              </label>
                            ))}
                          </div>
                        );
                      case 'select':
                        return (
                          <select 
                            value={answers[q.id] || ''}
                            onChange={(e) => handleInputChange(q.id, e.target.value)}
                            className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all text-sm font-medium"
                          >
                            <option value="" disabled>Choose an option...</option>
                            {q.options?.map((opt, oIdx) => (
                              <option key={oIdx} value={opt}>{opt}</option>
                            ))}
                          </select>
                        );
                      case 'paragraph':
                        return (
                          <div className="relative">
                            <textarea
                              className="w-full px-4 py-3 bg-white border border-gray-100 rounded-2xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all resize-none h-24 text-sm text-gray-700 shadow-sm placeholder:text-gray-300"
                              placeholder="Your answer..."
                              value={answers[q.id] || ''}
                              onChange={(e) => handleInputChange(q.id, e.target.value)}
                            ></textarea>
                          </div>
                        );
                      case 'text':
                      default:
                        return (
                          <input 
                            type="text"
                            className="w-full px-4 py-3 bg-white border border-gray-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all text-sm font-medium shadow-sm placeholder:text-gray-300"
                            placeholder="Your answer..."
                            value={answers[q.id] || ''}
                            onChange={(e) => handleInputChange(q.id, e.target.value)}
                          />
                        );
                    }
                  })()}
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="p-6 bg-white border-t border-gray-100 flex items-center justify-between">
              <div className="flex -space-x-1.5">
                {[1, 2].map(i => (
                  <div key={i} className="w-6 h-6 rounded-full border-2 border-white bg-indigo-50 flex items-center justify-center text-[9px] font-bold text-indigo-400">
                    <Heart size={10} fill="currentColor" />
                  </div>
                ))}
                <span className="ml-2 text-[9px] font-bold text-gray-400 uppercase tracking-widest flex items-center pl-2">
                  Pulse
                </span>
              </div>
              
              <button 
                onClick={handleSubmit}
                disabled={isSubmitting || activeForm.questions.some(q => q.required && !answers[q.id])}
                className="group flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-black transition-all hover:bg-indigo-700 disabled:opacity-30 disabled:grayscale shadow-lg shadow-indigo-100 hover:shadow-indigo-200 active:scale-95 text-xs"
              >
                {isSubmitting ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    SUBMIT
                    <Send className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default FeedbackFormModal;
