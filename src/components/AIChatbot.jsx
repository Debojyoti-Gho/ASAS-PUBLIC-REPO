import React, { useState, useRef, useEffect, useCallback } from 'react';
import { MessageCircle, X, Send, Download, Copy, Check, Loader, Lock, LogOut } from 'lucide-react';
import { sendChatMessage, validateChatMessage, generateQuickResponses } from '../groqService';
import { getStudentComprehensiveData, verifyStudentCredentials } from '../studentDataService';
import { auth } from '../firebaseConfig';
import { onAuthStateChanged } from 'firebase/auth';

const AIChatbot = ({ userContext = {} }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'initial',
      text: 'Hello! 👋 I\'m your AI Support Assistant. I can help with:\n- **General questions**: How attendance works, system features, troubleshooting\n- **Personal questions**: Your attendance, passes, routine, schedule (requires login)\n- **Teacher information**: Search for teachers by name or subject, view contact details and office hours\n\nAsk me anything! I\'ll ask for login only when needed for your personal data.',
      sender: 'bot',
      timestamp: new Date(),
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [quickSuggestions, setQuickSuggestions] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [studentData, setStudentData] = useState(null);
  const [authError, setAuthError] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [pendingMessage, setPendingMessage] = useState('');
  
  const [position, setPosition] = useState({ x: window.innerWidth - 80, y: window.innerHeight - 80 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  
  const messagesEndRef = useRef(null);
  const chatContainerRef = useRef(null);
  const chatBoxRef = useRef(null);

  useEffect(() => {
    const handleResize = () => {
      setPosition(prev => ({
        x: Math.min(prev.x, window.innerWidth - 80),
        y: Math.min(prev.y, window.innerHeight - 80)
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const checkAuthState = () => {
      if (!auth.currentUser) {
        setIsAuthenticated(false);
        setStudentData(null);
        setLoginEmail('');
        setLoginPassword('');
        setAuthError('');
      }
    };
    
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setIsAuthenticated(false);
        setStudentData(null);
      }
    });

    checkAuthState();
    return () => unsubscribe();
  }, []);

  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');

    try {
      const result = await verifyStudentCredentials(loginEmail, loginPassword);
      
      if (result.success) {
        const dataResult = await getStudentComprehensiveData(result.uid);
        
        if (dataResult.success) {
          setStudentData(dataResult);
          setIsAuthenticated(true);
          setShowLoginModal(false);
          setLoginEmail('');
          setLoginPassword('');
          
          const welcomeMsg = {
            id: `bot-${Date.now()}`,
            text: `Welcome, ${dataResult.profile?.fullName || dataResult.profile?.name || 'Student'}! ✅\n\nYou're now logged in. I have access to your records:\n- **Attendance**: ${dataResult.attendanceSummary?.percentage || 0}% (${dataResult.attendanceSummary?.present || 0}/${dataResult.attendanceSummary?.total || 0})\n- **Passes**: ${dataResult.passesSummary?.approved || 0} approved, ${dataResult.passesSummary?.pending || 0} pending\n- **Routine**: ${dataResult.routine ? '✅ Available' : 'Not set up yet'}\n- **Schedule**: ${dataResult.schedule?.length || 0} classes\n- **Teachers**: ${dataResult.teachers?.length || 0} faculty members\n- **Disputes**: ${dataResult.disputesSummary?.pending || 0} pending\n- **Leave Requests**: ${dataResult.leaveRequestsSummary?.pending || 0} pending\n\nYou can now ask about your passes, routine, teacher details, and more!`,
            sender: 'bot',
            timestamp: new Date(),
          };
          setMessages(prev => [...prev, welcomeMsg]);

          if (pendingMessage) {
            setTimeout(() => {
              sendAuthenticatedMessage(pendingMessage);
              setPendingMessage('');
            }, 800);
          }
        } else {
          setAuthError('Failed to load your data. Please try again.');
        }
      } else {
        setAuthError(result.message || 'Login failed. Please check your credentials.');
      }
    } catch (error) {
      setAuthError('An error occurred. Please try again.');
      console.error('Login error:', error);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setStudentData(null);
    setLoginEmail('');
    setLoginPassword('');
    setPendingMessage('');
    setAuthError('');
    setShowLoginModal(false);
  };

  const isPersonalDataQuestion = (message) => {
    const lowerMessage = message.toLowerCase().trim();

    const personalPatterns = [
      /\bmy\b.*?(attendance|record|score|percentage|status|profile|data|schedule|class|grade|leave|dispute|absence|presence|pass|email|id|information|detail|routine|teacher)/i,
      /\b(show|tell|check|get|what is|how.*?is|am i|do i have|what's|whats|who)\b.*?\b(my|me)\b/i,
      /\b(current|total)\b.*(attendance|class|pass|routine)/i,
      /\b(attendance|class|record|leave|dispute|pass|routine)\b.*(percentage|details|status|record)/i,
      /\b(absent|present)\b/i,
      /\b(when|how many|how much)\b.*(class|day|time|attendance|pass)/i,
      /\b(list|show|tell|get|view|what.*?)teacher/i,
      /\b(who|what)\b.*?\b(my|me)\b.*?\bteacher/i,
      /\b(class|course)\s+(routine|schedule)/i
    ];

    return personalPatterns.some(pattern => pattern.test(lowerMessage));
  };

  const generateQuickSuggestions = useCallback(async (userMessage) => {
    try {
      const suggestions = await generateQuickResponses(userMessage, {});
      setQuickSuggestions(suggestions || []);
    } catch (error) {
      console.error('Error generating suggestions:', error);
    }
  }, []);

  const buildContextData = () => {
    if (!isAuthenticated || !studentData) {
      return {
        userName: userContext.userName,
        userRole: userContext.userRole,
        isAuthenticated: false,
        dataAvailable: false,
        note: 'User is not authenticated'
      };
    }

    return {
      userName: studentData.profile?.fullName || studentData.profile?.name || 'Student',
      userRole: 'student',
      isAuthenticated: true,
      studentId: studentData.profile?.studentId,
      email: studentData.profile?.email,
      attendanceData: {
        totalClasses: studentData.attendanceSummary?.total,
        presentClasses: studentData.attendanceSummary?.present,
        absentClasses: studentData.attendanceSummary?.absent,
        attendancePercentage: studentData.attendanceSummary?.percentage
      },
      scheduleCount: studentData.schedule?.length,
      passesSummary: {
        total: studentData.passesSummary?.total,
        approved: studentData.passesSummary?.approved,
        pending: studentData.passesSummary?.pending,
        rejected: studentData.passesSummary?.rejected,
        expired: studentData.passesSummary?.expired
      },
      routineData: studentData.routine ? {
        classesPerWeek: studentData.routine.periods?.length || 0,
        year: studentData.profile?.yearOfStudy,
        semester: studentData.profile?.yearSemester,
        section: studentData.profile?.section,
        course: studentData.profile?.course
      } : null,
      teacherCount: studentData.teachers?.length || 0,
      teachers: studentData.teachers || [],
      disputesCount: studentData.disputesSummary?.total,
      pendingDisputes: studentData.disputesSummary?.pending,
      leaveRequestsCount: studentData.leaveRequestsSummary?.total,
      leaveRequestsPending: studentData.leaveRequestsSummary?.pending,
      dataAvailable: true
    };
  };

  const enrichResponseWithData = (message, userQuery) => {
    const lowerQuery = userQuery.toLowerCase();
    let enrichedMessage = message;

    if ((lowerQuery.includes('pass') || lowerQuery.includes('request')) && studentData?.passes?.length > 0) {
      if (studentData.passes.length > 0) {
        enrichedMessage += '\n\n**Your Pass Requests:**';
        studentData.passes.slice(0, 5).forEach((pass, idx) => {
          enrichedMessage += `\n${idx + 1}. **${pass.reason || 'Pass Request'}**\n   - Status: ${pass.status}\n   - Date: ${pass.timestamp ? new Date(pass.timestamp).toLocaleDateString() : 'N/A'}\n   - Expires: ${pass.expiresAt ? new Date(pass.expiresAt).toLocaleDateString() : 'N/A'}`;
        });
        if (studentData.passes.length > 5) {
          enrichedMessage += `\n... and ${studentData.passes.length - 5} more`;
        }
      }
    }

    if ((lowerQuery.includes('teacher') || lowerQuery.includes('staff')) && studentData?.teachers?.length > 0) {
      const searchTerm = userQuery.match(/teacher[s]?\s+(\w+)/i)?.[1] || '';
      let matchingTeachers = studentData.teachers;
      
      if (searchTerm) {
        matchingTeachers = studentData.teachers.filter(t =>
          (t.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
          (t.subject || "").toLowerCase().includes(searchTerm.toLowerCase())
        );
      }

      if (matchingTeachers.length > 0) {
        enrichedMessage += '\n\n**Teacher Information:**';
        matchingTeachers.slice(0, 3).forEach((teacher, idx) => {
          enrichedMessage += `\n${idx + 1}. **${teacher.name}**\n   - Subject: ${teacher.subject || 'N/A'}\n   - Email: ${teacher.email || 'N/A'}\n   - Phone: ${teacher.phone || 'N/A'}\n   - Office: ${teacher.office || 'N/A'}\n   - Hours: ${teacher.hours || 'N/A'}`;
        });
        if (matchingTeachers.length > 3) {
          enrichedMessage += `\n... and ${matchingTeachers.length - 3} more`;
        }
      }
    }

    if ((lowerQuery.includes('routine') || lowerQuery.includes('schedule')) && studentData?.routine) {
      enrichedMessage += '\n\n**Your Weekly Routine:**\n- Year: ' + (studentData.profile?.yearOfStudy || 'N/A');
      enrichedMessage += '\n- Semester: ' + (studentData.profile?.yearSemester || 'N/A');
      enrichedMessage += '\n- Section: ' + (studentData.profile?.section || 'N/A');
      enrichedMessage += '\n- Course: ' + (studentData.profile?.course || 'N/A');
      enrichedMessage += '\n\n*Use the routine viewer for detailed class timings and locations.*';
    }

    return enrichedMessage;
  };

  const sendAuthenticatedMessage = async (messageText) => {
    const userMessage = {
      id: `user-${Date.now()}`,
      text: messageText,
      sender: 'user',
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setQuickSuggestions([]);
    setIsLoading(true);

    try {
      const conversationMessages = messages
        .slice(-6)
        .concat(userMessage)
        .map(msg => ({
          role: msg.sender === 'user' ? 'user' : 'assistant',
          content: msg.text,
        }));

      const contextData = buildContextData();
      
      if (contextData.dataAvailable && !contextData.isAuthenticated) {
        throw new Error('Security violation: Cannot access student data without authentication');
      }

      const response = await sendChatMessage(conversationMessages, contextData);

      if (response.success) {
        let finalMessage = response.message;
        
        if (isAuthenticated) {
          finalMessage = enrichResponseWithData(response.message, messageText);
        }

        const botMessage = {
          id: `bot-${Date.now()}`,
          text: finalMessage,
          sender: 'bot',
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, botMessage]);
        await generateQuickSuggestions(messageText);
      } else {
        const errorMessage = {
          id: `error-${Date.now()}`,
          text: response.message || 'Sorry, I encountered an error. Please try again.',
          sender: 'bot',
          timestamp: new Date(),
          isError: true,
        };
        setMessages(prev => [...prev, errorMessage]);
      }
    } catch (error) {
      console.error('Chat error:', error);
      const errorMessage = {
        id: `error-${Date.now()}`,
        text: 'Unable to connect to the AI service. Please check your internet connection or try again later.',
        sender: 'bot',
        timestamp: new Date(),
        isError: true,
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (messageText) => {
    if (!messageText.trim()) return;

    const validation = validateChatMessage(messageText);
    if (!validation.valid) {
      alert(validation.error);
      return;
    }

    const isPersonalQuestion = isPersonalDataQuestion(messageText);

    if (isPersonalQuestion && !isAuthenticated) {
      setPendingMessage(messageText);
      setShowLoginModal(true);
      const promptMsg = {
        id: `bot-${Date.now()}`,
        text: '🔐 This question requires access to your personal data.\n\nPlease log in with your email and password to access your attendance records, schedule, and other personal information.',
        sender: 'bot',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, promptMsg]);
      
      setTimeout(() => {
        setShowLoginModal(true);
      }, 100);
      return;
    }

    await sendAuthenticatedMessage(messageText);
  };

  const handleQuickSuggestion = (suggestion) => {
    handleSendMessage(suggestion);
  };

  const exportChat = () => {
    const chatContent = messages
      .map(msg => {
        const sender = msg.sender === 'user' ? 'You' : 'AI Assistant';
        const time = msg.timestamp.toLocaleTimeString();
        return `[${time}] ${sender}: ${msg.text}`;
      })
      .join('\n\n');

    const element = document.createElement('a');
    element.setAttribute('href', `data:text/plain;charset=utf-8,${encodeURIComponent(chatContent)}`);
    element.setAttribute('download', `chat-export-${new Date().toISOString().slice(0, 10)}.txt`);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const copyToClipboard = (messageId, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(messageId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleMouseDown = (e) => {
    if (isOpen) return;
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    });
  };

  const handleMouseMove = useCallback((e) => {
    if (!isDragging) return;
    const newX = e.clientX - dragOffset.x;
    const newY = e.clientY - dragOffset.y;
    const maxX = window.innerWidth - 64;
    const maxY = window.innerHeight - 64;
    
    setPosition({
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY)),
    });
  }, [isDragging, dragOffset]);

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e) => {
    if (isOpen) return;
    const touch = e.touches[0];
    setIsDragging(true);
    setDragOffset({
      x: touch.clientX - position.x,
      y: touch.clientY - position.y,
    });
  };

  const handleTouchMove = useCallback((e) => {
    if (!isDragging) return;
    if (e.cancelable) e.preventDefault();
    
    const touch = e.touches[0];
    const newX = touch.clientX - dragOffset.x;
    const newY = touch.clientY - dragOffset.y;
    const maxX = window.innerWidth - 64;
    const maxY = window.innerHeight - 64;
    
    setPosition({
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY)),
    });
  }, [isDragging, dragOffset]);

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('touchend', handleTouchEnd);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('touchmove', handleTouchMove);
        window.removeEventListener('touchend', handleTouchEnd);
      };
    }
  }, [isDragging, handleMouseMove, handleTouchMove]);

  const formatInlineMarkdown = (text) => {
    const parts = [];
    let lastIndex = 0;
    const regex = /(\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.slice(lastIndex, match.index));
      }
      
      const matched = match[0];
      if (matched.startsWith('**') && matched.endsWith('**')) {
        parts.push(<strong key={`${lastIndex}-bold`}>{matched.slice(2, -2)}</strong>);
      } else if (matched.startsWith('*') && matched.endsWith('*')) {
        parts.push(<em key={`${lastIndex}-italic`}>{matched.slice(1, -1)}</em>);
      } else if (matched.startsWith('`') && matched.endsWith('`')) {
        parts.push(<code key={`${lastIndex}-code`} className="bg-gray-200 px-1 rounded text-xs font-mono">{matched.slice(1, -1)}</code>);
      }
      lastIndex = match.index + matched.length;
    }

    if (lastIndex < text.length) {
      parts.push(text.slice(lastIndex));
    }

    return parts.length === 0 ? text : parts;
  };

  const formatMarkdown = (text) => {
    const lines = text.split('\n');
    return lines.map((line, idx) => {
      if (line.startsWith('# ')) {
        return <h3 key={idx} className="text-lg font-bold mt-2 mb-1">{formatInlineMarkdown(line.slice(2))}</h3>;
      }
      if (line.startsWith('## ')) {
        return <h4 key={idx} className="text-md font-bold mt-1 mb-0.5">{formatInlineMarkdown(line.slice(3))}</h4>;
      }
      if (line.startsWith('- ')) {
        return <li key={idx} className="ml-4">{formatInlineMarkdown(line.slice(2))}</li>;
      }
      if (line.trim() === '') {
        return <br key={idx} />;
      }
      return <span key={idx}>{formatInlineMarkdown(line)}</span>;
    });
  };

  const renderMessage = (message) => {
    const isMarkdown = message.text.includes('#') || message.text.includes('**') || message.text.includes('-');
    
    if (isMarkdown && message.sender === 'bot') {
      return (
        <div className="text-sm leading-relaxed">
          {formatMarkdown(message.text)}
        </div>
      );
    }

    return (
      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
        {message.text}
      </p>
    );
  };

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
      )}

      <div 
        ref={chatBoxRef}
        className={`fixed z-50 ${isDragging ? '' : 'transition-all duration-300'} ${isOpen ? 'inset-0 sm:inset-auto sm:bottom-4 sm:right-4 sm:w-96 sm:h-[650px]' : 'w-14 h-14 sm:w-16 sm:h-16'}`}
        style={!isOpen ? { left: `${position.x}px`, top: `${position.y}px`, cursor: isDragging ? 'grabbing' : 'grab' } : {}}
      >
        {isOpen ? (
          <div className="h-full flex flex-col bg-white sm:rounded-lg rounded-none shadow-2xl border border-gray-200 overflow-hidden">
            <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-3 sm:p-4 flex items-center justify-between">
              <h2 className="font-bold text-base sm:text-lg flex items-center gap-2">
                <MessageCircle size={18} className="sm:w-5 sm:h-5" />
                AI Support
              </h2>
              <div className="flex gap-2">
                {!isAuthenticated ? (
                  <button
                    onClick={() => setShowLoginModal(true)}
                    className="p-1 hover:bg-white/20 rounded transition"
                    title="Login"
                  >
                    <Lock size={18} />
                  </button>
                ) : (
                  <button
                    onClick={handleLogout}
                    className="p-1 hover:bg-white/20 rounded transition"
                    title="Logout"
                  >
                    <LogOut size={18} />
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1 hover:bg-white/20 rounded transition"
                  aria-label="Close chat"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <>
                <div
                  ref={chatContainerRef}
                  className="flex-1 overflow-y-auto p-2 sm:p-4 space-y-2 sm:space-y-4 bg-gray-50"
                >
                  {messages.map(message => (
                    <div
                      key={message.id}
                      className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] sm:max-w-xs lg:max-w-md px-3 sm:px-4 py-2 sm:py-3 rounded-lg text-xs sm:text-sm ${
                          message.sender === 'user'
                            ? 'bg-indigo-600 text-white rounded-br-none'
                            : message.isError
                            ? 'bg-red-100 text-red-800 rounded-bl-none border border-red-200'
                            : 'bg-white text-gray-800 rounded-bl-none shadow-sm border border-gray-200'
                        }`}
                      >
                        {renderMessage(message)}
                        
                        {message.sender === 'bot' && (
                          <div className="flex gap-2 mt-2 text-xs">
                            <button
                              onClick={() => copyToClipboard(message.id, message.text)}
                              className={`flex items-center gap-1 transition ${
                                copiedId === message.id
                                  ? 'text-green-600'
                                  : 'text-gray-500 hover:text-gray-700'
                              }`}
                              title="Copy message"
                            >
                              {copiedId === message.id ? (
                                <>
                                  <Check size={14} /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy size={14} /> Copy
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="bg-white text-gray-800 px-4 py-3 rounded-lg rounded-bl-none shadow-sm border border-gray-200 flex items-center gap-2">
                        <Loader size={18} className="animate-spin text-indigo-600" />
                        <span className="text-sm">AI is thinking...</span>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {quickSuggestions.length > 0 && !isLoading && (
                  <div className="px-4 py-2 border-t border-gray-200 space-y-2">
                    <p className="text-xs text-gray-500">Quick suggestions:</p>
                    <div className="flex flex-wrap gap-2">
                      {quickSuggestions.map((suggestion, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleQuickSuggestion(suggestion)}
                          className="text-xs bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full hover:bg-indigo-100 transition border border-indigo-200"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-gray-200 p-2 sm:p-4 space-y-2 sm:space-y-3">
                  <div className="flex gap-1 sm:gap-2">
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyPress={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && input.trim()) {
                          handleSendMessage(input);
                        }
                      }}
                      placeholder="Ask..."
                      className="flex-1 border border-gray-300 rounded-lg px-2 sm:px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 min-w-0"
                      disabled={isLoading}
                    />
                    <button
                      onClick={() => handleSendMessage(input)}
                      disabled={isLoading || !input.trim()}
                      className="bg-indigo-600 text-white p-2 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition flex-shrink-0"
                      aria-label="Send message"
                    >
                      <Send size={16} className="sm:hidden" />
                      <Send size={18} className="hidden sm:block" />
                    </button>
                  </div>

                  <button
                    onClick={exportChat}
                    className="w-full flex items-center justify-center gap-1 sm:gap-2 text-xs bg-gray-200 hover:bg-gray-300 text-gray-700 px-2 sm:px-3 py-2 rounded transition"
                  >
                    <Download size={12} className="sm:hidden" />
                    <Download size={14} className="hidden sm:block" />
                    <span className="hidden sm:inline">Export Chat</span>
                    <span className="sm:hidden">Export</span>
                  </button>
                </div>
            </>

            {showLoginModal && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                <div className="bg-white rounded-lg p-6 w-full sm:w-80 shadow-2xl">
                  <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <Lock size={20} className="text-indigo-600" />
                    Login Required
                  </h3>
                  <form onSubmit={handleLogin} className="space-y-3">
                    <input
                      type="email"
                      placeholder="Email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      required
                    />
                    <input
                      type="password"
                      placeholder="Password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      required
                    />
                    {authError && (
                      <div className="text-red-600 text-xs bg-red-50 p-2 rounded border border-red-200">
                        {authError}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="flex-1 bg-indigo-600 text-white py-2 rounded-lg font-semibold hover:bg-indigo-700 disabled:opacity-50 transition flex items-center justify-center gap-2"
                      >
                        {authLoading ? (
                          <>
                            <Loader size={14} className="animate-spin" />
                            Logging in...
                          </>
                        ) : (
                          'Login'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowLoginModal(false);
                          setPendingMessage('');
                          setAuthError('');
                        }}
                        className="flex-1 bg-gray-300 text-gray-800 py-2 rounded-lg font-semibold hover:bg-gray-400 transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            onClick={() => setIsOpen(true)}
            className="w-full h-full rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg hover:shadow-xl hover:scale-110 transition-all flex items-center justify-center border-4 border-white select-none"
            aria-label="Open AI Chat"
            title="Open AI Support Assistant or drag to move"
          >
            <MessageCircle size={28} />
          </button>
        )}
      </div>
    </>
  );
};

export default AIChatbot;
