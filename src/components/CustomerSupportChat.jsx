import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  MessageCircle, X, Send, User, Headset, AlertCircle, 
  ChevronRight, ShieldAlert, History as HistoryIcon,
  Maximize2, Minimize2, Paperclip, Smile, MoreHorizontal, ArrowLeft,
  CheckCircle2, Clock, LifeBuoy, PlusCircle, Star, Phone, ShieldCheck, Mail, Lock,
  Bot, Cpu, Sparkles
} from 'lucide-react';

// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';
import { ref, push, set, onValue, serverTimestamp, update, query, orderByChild, equalTo, get, limitToLast, endBefore, onChildAdded, startAt } from "firebase/database";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { auth, db, storage } from '../firebaseConfig';
import { sendChatMessage } from '../groqService';
import { sendSupportNotification, sendOTP, generateOTP, sendChatTranscriptEmail, sendPendingChatNotificationToTeachers } from '../emailService';
import CryptoJS from 'crypto-js';

const compressImage = (file) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.6));
      };
    };
  });
};

const getFileHash = (base64Data) => {
  return CryptoJS.SHA256(base64Data).toString();
};

const SupportFile = ({ fileHash, category, fileName, onZoom }) => {
  const [fileData, setFileData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!fileHash) return;
    const fileRef = ref(db, `support/file_store/${fileHash}`);
    get(fileRef).then((snapshot) => {
      if (snapshot.exists()) {
        setFileData(snapshot.val().data);
      }
      setLoading(false);
    }).catch(err => {
      console.error("Error fetching file:", err);
      setLoading(false);
    });
  }, [fileHash]);

  if (loading) return <div className="w-full h-20 bg-gray-100/10 animate-pulse rounded-xl flex items-center justify-center text-[10px] text-gray-400 font-bold uppercase tracking-widest">Loading...</div>;
  if (!fileData) return <div className="text-[10px] text-red-500 font-bold uppercase tracking-widest">File Missing</div>;

  if (category === 'image') {
    return (
      <div className="mb-2 rounded-xl overflow-hidden border border-white/20 shadow-lg cursor-zoom-in" onClick={() => onZoom?.(fileData)}>
        <img src={fileData} alt={fileName} className="w-full h-auto max-h-60 object-cover hover:scale-105 transition-transform duration-500" />
      </div>
    );
  }

  if (category === 'video') {
    return (
      <div className="mb-2 rounded-xl overflow-hidden border border-white/20 shadow-lg bg-black">
        <video src={fileData} controls className="w-full max-h-60" />
      </div>
    );
  }

  return (
    <a href={fileData} download={fileName} className="flex items-center gap-2 p-2 bg-black/10 rounded-lg hover:bg-black/20 transition-colors mb-2 text-inherit no-underline">
      <Paperclip className="w-4 h-4" />
      <span className="text-[10px] font-bold truncate max-w-[120px]">{fileName}</span>
    </a>
  );
};

const CustomerSupportChat = ({ userContext = {} }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const [showProactivePopup, setShowProactivePopup] = useState(false);
  const [view, setView] = useState('auth'); // 'auth', 'otp', 'home', 'chat', 'history', 'ticket'
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [otp, setOtp] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [chatId, setChatId] = useState(null);
  const [agentName, setAgentName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState('bot'); // 'bot', 'queued', 'active', 'closed'
  const [onlineTeachersCount, setOnlineTeachersCount] = useState(0);
  const [chatHistory, setChatHistory] = useState([]);
  const [ticketHistory, setTicketHistory] = useState([]);
  const [activeTicketId, setActiveTicketId] = useState(null);
  const [ticketMessages, setTicketMessages] = useState([]);
  const [unreadTicketsCount, setUnreadTicketsCount] = useState(0);
  const [activeCallRequest, setActiveCallRequest] = useState(null);
  const [isRequestingCall, setIsRequestingCall] = useState(false);
  const [showTimeoutEscalation, setShowTimeoutEscalation] = useState(false);
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [isSurveySubmitted, setIsSurveySubmitted] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [oldestMessageTimestamp, setOldestMessageTimestamp] = useState(null);
  const [zoomedImage, setZoomedImage] = useState(null);
  const messagesPerPage = 20;
  
  // Ticket Form State
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');

  const messagesEndRef = useRef(null);
  const chatContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const timerRef = useRef(null);
  const notificationAudioRef = useRef(new Audio('https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3'));

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const getSafeEmailPath = (email) => {
    return email.replace(/[.$#[\]]/g, '_');
  };

  useEffect(() => {
    if (auth.currentUser?.email) {
      setEmail(auth.currentUser.email);
      setFullName(auth.currentUser.displayName || '');
      // Removed auto-authentication to ensure login screen shows
    }
    
    // Show proactive popup after a short delay on refresh
    const timer = setTimeout(() => {
      setShowProactivePopup(true);
      notificationAudioRef.current.play().catch(e => console.log("Audio play failed:", e));
    }, 2000);
    
    return () => clearTimeout(timer);
  }, []);

  // Auto-lookup name from email
  useEffect(() => {
    if (view === 'auth' && email && email.includes('@')) {
      const lookupUser = async () => {
        try {
          // Check users first
          const usersSnap = await get(ref(db, 'users'));
          if (usersSnap.exists()) {
            const users = usersSnap.val();
            const foundUser = Object.values(users).find(u => u.email?.toLowerCase() === email.toLowerCase());
            if (foundUser) {
              setFullName(foundUser.fullName || foundUser.name || '');
              return;
            }
          }

          // Check teachers if not found in users
          const teachersSnap = await get(ref(db, 'teachers'));
          if (teachersSnap.exists()) {
            const teachers = teachersSnap.val();
            const foundTeacher = Object.values(teachers).find(t => t.email?.toLowerCase() === email.toLowerCase());
            if (foundTeacher) {
              setFullName(foundTeacher.fullName || foundTeacher.name || '');
            }
          }
        } catch (error) {
          console.error("Lookup error:", error);
        }
      };

      const timer = setTimeout(lookupUser, 500); // Debounce lookup
      return () => clearTimeout(timer);
    }
  }, [email, view]);

  useEffect(() => {
    if (!isOpen) {
      setView('auth');
      setIsAuthenticated(false);
      setOtp('');
      setGeneratedOtp('');
    }
  }, [isOpen]);

  const handleSendOTP = async (e) => {
    e.preventDefault();
    if (!email || !email.includes('@')) return;
    
    setIsLoading(true);
    const newOtp = generateOTP();
    setGeneratedOtp(newOtp);
    
    const result = await sendOTP(email, newOtp);
    if (result.success) {
      setView('otp');
    } else {
      alert(result.message);
    }
    setIsLoading(false);
  };

  const handleVerifyOTP = (e) => {
    e.preventDefault();
    if (otp === generatedOtp) {
      setIsAuthenticated(true);
      setView('home');
    } else {
      alert("Invalid OTP code. Please try again.");
    }
  };

  useEffect(() => {
    if (isAuthenticated && email) {
      const safeEmail = getSafeEmailPath(email);
      
      // Chat History
      const historyRef = ref(db, `support/users/${safeEmail}/chats`);
      const unsubscribeHistory = onValue(historyRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          const history = Object.entries(data).map(([id, val]) => ({
            id,
            ...val
          })).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
          setChatHistory(history);
        }
      });

      // Ticket History & Unread Count
      const ticketsRef = ref(db, `support/users/${safeEmail}/tickets`);
      const unsubscribeTickets = onValue(ticketsRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          const history = Object.entries(data).map(([id, val]) => ({
            id,
            ...val
          })).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
          setTicketHistory(history);
          
          const unread = history.filter(t => t.unreadByStudent).length;
          setUnreadTicketsCount(unread);
        }
      });

      return () => {
        unsubscribeHistory();
        unsubscribeTickets();
      };
    }
  }, [isAuthenticated, email]);

  // Call Request Listener
  useEffect(() => {
    if (isAuthenticated && email) {
      const safeEmail = getSafeEmailPath(email);
      const callRequestRef = ref(db, `support/call_requests/${safeEmail}`);
      const unsubscribe = onValue(callRequestRef, (snapshot) => {
        const data = snapshot.val();
        setActiveCallRequest(data);
      });
      return () => unsubscribe();
    }
  }, [isAuthenticated, email]);

  const handleRequestCall = async () => {
    if (!email) return;
    setIsRequestingCall(true);
    const safeEmail = getSafeEmailPath(email);
    
    const requestData = {
      userId: auth.currentUser?.uid || 'guest',
      userName: fullName || auth.currentUser?.displayName || 'Student',
      email: email,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await set(ref(db, `support/call_requests/${safeEmail}`), requestData);
      // Also add to global queue for teachers to see easily
      await update(ref(db, `support/global_call_requests/${safeEmail}`), requestData);
    } catch (error) {
      console.error("Error requesting call:", error);
      alert("Failed to request call. Please try again.");
    } finally {
      setIsRequestingCall(false);
    }
  };

  const handleCancelCallRequest = async () => {
    const safeEmail = getSafeEmailPath(email);
    try {
      await set(ref(db, `support/call_requests/${safeEmail}`), null);
      await set(ref(db, `support/global_call_requests/${safeEmail}`), null);
    } catch (error) {
      console.error("Error cancelling call request:", error);
    }
  };

  useEffect(() => {
    if (activeTicketId) {
      const messagesRef = ref(db, `support/ticket_messages/${activeTicketId}`);
      const unsubscribe = onValue(messagesRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          const msgList = Object.entries(data).map(([id, val]) => ({
            id,
            ...val
          })).sort((a, b) => a.timestamp - b.timestamp);
          
          // Play sound for new agent messages if not the first load
          if (ticketMessages.length > 0 && msgList.length > ticketMessages.length) {
            const lastMsg = msgList[msgList.length - 1];
            if (lastMsg.type === 'agent') {
              notificationAudioRef.current.play().catch(e => console.log("Audio play failed:", e));
            }
          }

          setTicketMessages(msgList);

          // Mark ticket as read when viewing thread
          const safeEmail = getSafeEmailPath(email);
          update(ref(db, `support/users/${safeEmail}/tickets/${activeTicketId}`), { unreadByStudent: false });
          update(ref(db, `support/tickets/${activeTicketId}`), { unreadByStudent: false });
        } else {
          setTicketMessages([]);
        }
      });
      return () => unsubscribe();
    }
  }, [activeTicketId, email]);

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || (!chatId && !activeTicketId)) return;

    setIsUploading(true);
    
    // Determine file type
    let fileType = 'file';
    if (file.type.startsWith('image/')) fileType = 'image';
    else if (file.type.startsWith('video/')) fileType = 'video';

    try {
      let fileData;
      if (fileType === 'image') {
        fileData = await compressImage(file);
      } else {
        fileData = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.readAsDataURL(file);
        });
      }

      const hash = getFileHash(fileData);
      
      // Store in global file store (deduplication/hashed equality)
      await set(ref(db, `support/file_store/${hash}`), {
        data: fileData,
        mimeType: file.type,
        fileName: file.name,
        timestamp: serverTimestamp()
      });

      const messageData = {
        text: `📎 ${file.name}`,
        senderId: auth.currentUser?.uid || 'guest',
        senderName: fullName || auth.currentUser?.displayName || 'Student',
        type: 'user',
        fileHash: hash,
        fileName: file.name,
        fileMimeType: file.type,
        fileCategory: fileType,
        timestamp: serverTimestamp()
      };

      const targetPath = activeTicketId 
        ? `support/ticket_messages/${activeTicketId}`
        : `support/messages/${chatId}`;

      await push(ref(db, targetPath), messageData);
      
      // Also update user specific path
      const safeEmail = getSafeEmailPath(email);
      if (activeTicketId) {
        const updateData = {
          lastMessage: `📎 Attached ${fileType}: ${file.name}`,
          updatedAt: serverTimestamp(),
          unreadByTeacher: true
        };
        await update(ref(db, `support/tickets/${activeTicketId}`), updateData);
        await update(ref(db, `support/users/${safeEmail}/tickets/${activeTicketId}`), updateData);
      } else if (chatId) {
        await update(ref(db, `support/users/${safeEmail}/chats/${chatId}`), {
          lastMessage: `📎 Attached ${fileType}: ${file.name}`,
          updatedAt: serverTimestamp()
        });
      }

    } catch (error) {
      console.error("Upload error:", error);
      alert("Failed to upload file. Please try again.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const isFetchingMoreRef = useRef(false);
  useEffect(() => {
    isFetchingMoreRef.current = isFetchingMore;
  }, [isFetchingMore]);

  useEffect(() => {
    if ((view === 'chat' || view === 'ticket-chat') && !isFetchingMoreRef.current) {
      scrollToBottom();
    }
  }, [messages, ticketMessages, view, scrollToBottom]);

  // Online Teachers Count
  useEffect(() => {
    const presenceRef = ref(db, 'support/online_teachers');
    const unsubscribePresence = onValue(presenceRef, (snapshot) => {
      const data = snapshot.val();
      setOnlineTeachersCount(data ? Object.keys(data).length : 0);
    });
    return () => unsubscribePresence();
  }, []);


  // Timeout Logic for Queue
  useEffect(() => {
    if (status === 'queued' && !showTimeoutEscalation) {
      timerRef.current = setTimeout(() => {
        setShowTimeoutEscalation(true);
      }, 60000); // 1 minute
    } else if (status !== 'queued') {
      clearTimeout(timerRef.current);
      setShowTimeoutEscalation(false);
    }
    return () => clearTimeout(timerRef.current);
  }, [status, showTimeoutEscalation]);

  const loadMoreMessages = useCallback(async () => {
    if (!chatId || isFetchingMore || !hasMore || !oldestMessageTimestamp) return;

    setIsFetchingMore(true);
    const messagesRef = ref(db, `support/messages/${chatId}`);
    const topQuery = query(
      messagesRef,
      orderByChild('timestamp'),
      endBefore(oldestMessageTimestamp),
      limitToLast(messagesPerPage)
    );

    try {
      const snapshot = await get(topQuery);
      const data = snapshot.val();

      if (data) {
        const msgList = Object.entries(data).map(([id, val]) => ({
          id,
          ...val
        })).sort((a, b) => a.timestamp - b.timestamp);

        const olderMessages = msgList.map(m => ({
          id: m.id,
          text: m.text,
          sender: m.type === 'user' ? 'user' : m.type === 'system' ? 'system' : 'agent',
          timestamp: m.timestamp,
          fileHash: m.fileHash,
          fileName: m.fileName,
          fileUrl: m.fileUrl,
          fileCategory: m.fileCategory,
          fileMimeType: m.fileMimeType
        }));

        if (olderMessages.length < messagesPerPage) {
          setHasMore(false);
        }

        if (olderMessages.length > 0) {
          setOldestMessageTimestamp(olderMessages[0].timestamp);
          
          // Capture scroll height before prepending
          const scrollContainer = chatContainerRef.current;
          const previousScrollHeight = scrollContainer?.scrollHeight || 0;

          setMessages(prev => [...olderMessages, ...prev]);

          // Restore scroll position after React updates the DOM
          setTimeout(() => {
            if (scrollContainer) {
              scrollContainer.scrollTop = scrollContainer.scrollHeight - previousScrollHeight;
            }
          }, 0);
        }
      } else {
        setHasMore(false);
      }
    } catch (error) {
      console.error("Error loading more messages:", error);
    } finally {
      setIsFetchingMore(false);
    }
  }, [chatId, isFetchingMore, hasMore, oldestMessageTimestamp, messagesPerPage]);

  const handleScroll = useCallback(() => {
    if (chatContainerRef.current) {
      const { scrollTop } = chatContainerRef.current;
      if (scrollTop < 50 && hasMore && !isFetchingMore) {
        loadMoreMessages();
      }
    }
  }, [hasMore, isFetchingMore, loadMoreMessages]);

  useEffect(() => {
    const container = chatContainerRef.current;
    if (container) {
      container.addEventListener('scroll', handleScroll);
      return () => container.removeEventListener('scroll', handleScroll);
    }
  }, [handleScroll]);

  // Listen for active chat updates
  useEffect(() => {
    if (chatId && view === 'chat') {
      const chatRef = ref(db, `support/chats/${chatId}`);
      const unsubscribeChat = onValue(chatRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          if (data.status === 'active' && data.assignedTo) {
            setAgentName(data.agentName || 'Teacher');
            setStatus('active');
            setShowTimeoutEscalation(false);
          }
          if (data.status === 'closed') {
            setStatus('closed');
            // Automatically prompt for survey after a short delay to allow reading goodbye message
            if (view === 'chat') {
              setTimeout(() => {
                setView('survey');
              }, 3000);
            }
          }
        }
      });

      // Initial load
      const messagesRef = ref(db, `support/messages/${chatId}`);
      const initialQuery = query(messagesRef, limitToLast(messagesPerPage));
      
      get(initialQuery).then(snapshot => {
        const data = snapshot.val();
        if (data) {
          const msgList = Object.entries(data).map(([id, val]) => ({
            id,
            ...val
          })).sort((a, b) => a.timestamp - b.timestamp);
          
          const initialMessages = msgList.map(m => ({
            id: m.id,
            text: m.text,
            sender: m.type === 'user' ? 'user' : m.type === 'system' ? 'system' : 'agent',
            timestamp: m.timestamp,
            fileHash: m.fileHash,
            fileName: m.fileName,
            fileUrl: m.fileUrl,
            fileCategory: m.fileCategory,
            fileMimeType: m.fileMimeType
          }));

          setMessages(initialMessages);
          if (initialMessages.length > 0) {
            setOldestMessageTimestamp(initialMessages[0].timestamp);
            if (initialMessages.length < messagesPerPage) {
              setHasMore(false);
            }
          } else {
            setHasMore(false);
          }
        } else {
          setHasMore(false);
        }
      });

      // Listen for new messages only (added after initial load)
      const now = Date.now();
      const newMessagesQuery = query(messagesRef, orderByChild('timestamp'), startAt(now));
      const unsubscribeMessages = onChildAdded(newMessagesQuery, (snapshot) => {
        const m = snapshot.val();
        if (m) {
          setMessages(prev => {
            // Check if message already exists
            if (prev.some(existing => existing.id === snapshot.key)) return prev;
            
            const newMsg = {
              id: snapshot.key,
              text: m.text,
              sender: m.type === 'user' ? 'user' : m.type === 'system' ? 'system' : 'agent',
              timestamp: m.timestamp,
              fileHash: m.fileHash,
              fileName: m.fileName,
              fileUrl: m.fileUrl,
              fileCategory: m.fileCategory,
              fileMimeType: m.fileMimeType
            };

            // Play sound for new agent/system messages
            if (newMsg.sender !== 'user') {
              notificationAudioRef.current.play().catch(e => console.log("Audio play failed:", e));
            }

            return [...prev, newMsg];
          });
        }
      });

      return () => {
        unsubscribeChat();
        unsubscribeMessages();
      };
    }
  }, [chatId, view]);

  const startNewChat = () => {
    setChatId(null);
    setHasMore(false);
    setOldestMessageTimestamp(null);
    setMessages([
      {
        id: 'welcome',
        text: "Hello! I'm your Attendance System Assistant. How can I help you today?",
        sender: 'bot',
        timestamp: Date.now(),
      }
    ]);
    setStatus('bot');
    setView('chat');
  };

  const openExistingChat = (chat) => {
    setChatId(chat.id);
    setHasMore(true);
    setOldestMessageTimestamp(null);
    setStatus(chat.status);
    setAgentName(chat.agentName || '');
    setView('chat');
  };

  const handleStartHumanChat = async (type = 'support') => {
    setStatus('queued');
    setIsLoading(true);

    const newChatId = push(ref(db, 'support/chats')).key;
    setChatId(newChatId);
    setHasMore(false);
    setOldestMessageTimestamp(null);
    setMessages([]);

    const chatData = {
      userId: auth.currentUser?.uid || 'guest',
      userName: fullName || auth.currentUser?.displayName || 'Student',
      email: email,
      status: 'pending',
      issueType: type,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessage: "Requesting human agent...",
    };

    const safeEmail = getSafeEmailPath(email);
    await set(ref(db, `support/chats/${newChatId}`), chatData);
    await set(ref(db, `support/users/${safeEmail}/chats/${newChatId}`), chatData);
    
    await push(ref(db, `support/messages/${newChatId}`), {
      text: type === 'dispute' ? "User requested Dispute Redressal" : "User requested Human Support",
      type: 'system',
      timestamp: serverTimestamp()
    });

    // Notify all teachers about the new pending chat request
    try {
      await sendPendingChatNotificationToTeachers({
        chatId: newChatId,
        userName: fullName || auth.currentUser?.displayName || 'Student',
        userEmail: email,
        subject: type === 'dispute' ? 'Dispute Redressal Request' : 'Support Request',
        message: 'User is waiting for assistance',
        priority: type === 'dispute' ? 'urgent' : 'normal'
      });
    } catch (error) {
      console.error('Failed to send teacher notification:', error);
    }

    setIsLoading(false);
    setView('chat');
  };

  const createTicket = async (e) => {
    e?.preventDefault();
    if (!ticketSubject.trim() || !ticketDescription.trim()) return;

    setIsLoading(true);
    const ticketId = push(ref(db, 'support/tickets')).key;
    
    const ticketData = {
      id: ticketId,
      userId: auth.currentUser?.uid || 'guest',
      userName: fullName || auth.currentUser?.displayName || 'Student',
      email: email,
      subject: ticketSubject,
      description: ticketDescription, // Keep for legacy/overview
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessage: ticketDescription,
      lastUpdatedBy: 'student',
      unreadByTeacher: true,
      unreadByStudent: false
    };

    const initialMessage = {
      text: ticketDescription,
      senderId: auth.currentUser?.uid || 'guest',
      senderName: fullName || auth.currentUser?.displayName || 'Student',
      type: 'user',
      timestamp: serverTimestamp()
    };

    const safeEmail = getSafeEmailPath(email);
    
    // Save ticket metadata
    await set(ref(db, `support/tickets/${ticketId}`), ticketData);
    await set(ref(db, `support/users/${safeEmail}/tickets/${ticketId}`), ticketData);
    
    // Save initial message in thread
    await push(ref(db, `support/ticket_messages/${ticketId}`), initialMessage);
    
    // Send Email Notification to student
    if (email) {
      await sendSupportNotification({
        email: email,
        name: fullName || auth.currentUser?.displayName || 'Student',
        ticketId: ticketId.substring(0, 8),
        subject: ticketSubject,
        status: 'open',
        message: ticketDescription
      });
    }

    // Notify all teachers about the new ticket
    try {
      await sendPendingChatNotificationToTeachers({
        chatId: ticketId,
        userName: fullName || auth.currentUser?.displayName || 'Student',
        userEmail: email,
        subject: ticketSubject,
        message: ticketDescription,
        priority: 'high'
      });
    } catch (error) {
      console.error('Failed to send teacher notification for ticket:', error);
    }

    if (chatId) {
      await update(ref(db, `support/chats/${chatId}`), { status: 'closed' });
      await update(ref(db, `support/users/${safeEmail}/chats/${chatId}`), { status: 'closed' });
    }

    setTicketSubject('');
    setTicketDescription('');
    setIsLoading(false);
    setView('home');
    alert("Ticket created successfully! You can track progress in Support History.");
  };

  const closeUserChat = async () => {
    if (status === 'closed') return;
    
    // If it's just a bot chat, no need to confirm or update database
    if (status === 'bot') {
      setView('home');
      setChatId(null);
      return;
    }

    if (!window.confirm("Are you sure you want to end this chat session?")) return;

    if (chatId) {
      const safeEmail = getSafeEmailPath(email);
      
      // Send Goodbye Message
      await push(ref(db, `support/messages/${chatId}`), {
        text: "Thank you for reaching out! I'm ending this session. I'd appreciate your feedback on how I did.",
        senderId: auth.currentUser?.uid || 'guest',
        senderName: fullName || 'Student',
        type: 'user',
        timestamp: serverTimestamp()
      });

      const updateData = { status: 'closed', updatedAt: serverTimestamp() };
      await update(ref(db, `support/chats/${chatId}`), updateData);
      await update(ref(db, `support/users/${safeEmail}/chats/${chatId}`), updateData);
      
      await push(ref(db, `support/messages/${chatId}`), {
        text: "The chat session has been ended by the user.",
        type: 'system',
        timestamp: serverTimestamp()
      });

      // Send transcript email
      const chatMessages = messages.map(m => ({
        ...m,
        type: m.sender === 'user' ? 'user' : m.sender === 'bot' ? 'system' : 'agent',
        senderName: m.sender === 'user' ? (fullName || 'Student') : m.sender === 'bot' ? 'Assistant' : (agentName || 'Teacher')
      }));

      sendChatTranscriptEmail({
        email: email,
        name: fullName || 'Student',
        chatId: chatId,
        messages: chatMessages
      }).catch(err => console.error("Failed to send transcript:", err));
    }
    
    setStatus('closed');
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const currentInput = input;
    setInput('');

    if (status === 'bot') {
      const userMessage = { id: `user-${Date.now()}`, text: currentInput, sender: 'user', timestamp: Date.now() };
      setMessages(prev => [...prev, userMessage]);
      setIsLoading(true);
      try {
        const conversationMessages = messages.slice(-5).concat(userMessage).map(msg => ({
          role: msg.sender === 'user' ? 'user' : 'assistant',
          content: msg.text,
        }));
        const response = await sendChatMessage(conversationMessages, {
          userName: fullName || userContext.userName || auth.currentUser?.displayName || 'Student',
          isAuthenticated: !!auth.currentUser,
          studentName: userContext.studentName || fullName,
          userRole: userContext.userRole,
          attendancePercentage: userContext.attendancePercentage
        });
        if (response.success) {
          setMessages(prev => [...prev, { id: `bot-${Date.now()}`, text: response.message, sender: 'bot', timestamp: Date.now() }]);
        }
      } catch (error) { console.error("AI Error:", error); }
      finally { setIsLoading(false); }
    } else {
      await push(ref(db, `support/messages/${chatId}`), {
        text: currentInput,
        senderId: auth.currentUser?.uid || 'guest',
        senderName: fullName || auth.currentUser?.displayName || 'Student',
        type: 'user',
        timestamp: serverTimestamp()
      });
      await update(ref(db, `support/chats/${chatId}`), {
        lastMessage: currentInput,
        updatedAt: serverTimestamp()
      });
    }
  };

  const handleSendTicketReply = async (e) => {
    e?.preventDefault();
    if (!input.trim() || !activeTicketId) return;

    const currentInput = input;
    setInput('');

    const replyMessage = {
      text: currentInput,
      senderId: auth.currentUser?.uid || 'guest',
      senderName: fullName || auth.currentUser?.displayName || 'Student',
      type: 'user',
      timestamp: serverTimestamp()
    };

    const updateData = {
      updatedAt: serverTimestamp(),
      lastMessage: currentInput,
      lastUpdatedBy: 'student',
      unreadByTeacher: true,
      unreadByStudent: false
    };

    const safeEmail = getSafeEmailPath(email);
    
    // Push message to thread
    await push(ref(db, `support/ticket_messages/${activeTicketId}`), replyMessage);
    
    // Update ticket metadata
    await update(ref(db, `support/tickets/${activeTicketId}`), updateData);
    await update(ref(db, `support/users/${safeEmail}/tickets/${activeTicketId}`), updateData);
  };

  const submitSurvey = async () => {
    if (rating === 0) return;
    
    setIsLoading(true);
    await update(ref(db, `support/chats/${chatId}`), {
      rating,
      feedback,
      surveySubmittedAt: serverTimestamp()
    });
    
    setIsSurveySubmitted(true);
    setIsLoading(false);
    setTimeout(() => {
      setView('home');
      setChatId(null);
      setIsSurveySubmitted(false);
      setRating(0);
      setFeedback('');
    }, 2000);
  };

  const renderTicketThread = () => {
    const activeTicket = ticketHistory.find(t => t.id === activeTicketId);
    if (!activeTicket) return null;

    return (
      <div className="flex-1 flex flex-col bg-white overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-gray-100 bg-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => {
                setActiveTicketId(null);
                setView('history');
              }} 
              className="p-2 hover:bg-gray-100 rounded-full transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
            <div>
              <h3 className="font-bold text-gray-800 text-sm line-clamp-1">{activeTicket.subject}</h3>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest bg-gray-50 px-2 py-0.5 rounded-full">#{activeTicket.id.substring(0, 8)}</span>
                <span className={`text-[10px] font-bold uppercase ${activeTicket.status === 'resolved' ? 'text-green-500' : 'text-amber-500'}`}>{activeTicket.status}</span>
              </div>
            </div>
          </div>
          <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center">
            <LifeBuoy className="w-6 h-6" />
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50/50 no-scrollbar" ref={chatContainerRef}>
          {ticketMessages.map((msg, idx) => (
            <div key={msg.id || idx} className={`flex ${msg.type === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-3xl p-4 shadow-sm ${
                msg.type === 'user' ? 'bg-gradient-to-br from-indigo-600 to-violet-700 text-white rounded-tr-none' : 
                'bg-white text-gray-800 border border-gray-100 rounded-tl-none'
              }`}>
                {msg.fileHash && (
                  <SupportFile 
                    fileHash={msg.fileHash} 
                    category={msg.fileCategory} 
                    fileName={msg.fileName} 
                    onZoom={setZoomedImage}
                  />
                )}
                <p className="text-sm leading-relaxed font-medium">{msg.text}</p>
                <div className={`flex items-center gap-2 mt-2 opacity-50 text-[9px] font-bold uppercase ${msg.type === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <span>{msg.senderName}</span>
                  <span>•</span>
                  <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>
            </div>
          ))}
          {activeTicket.status === 'resolved' && (
            <div className="flex flex-col items-center py-6 px-4 bg-green-50 rounded-3xl border border-green-100 mx-2">
              <div className="w-10 h-10 bg-green-500 text-white rounded-full flex items-center justify-center mb-3 shadow-lg shadow-green-100">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-xs font-black uppercase tracking-widest text-green-700">Ticket Resolved</p>
              {activeTicket.response && (
                <div className="mt-2 text-center">
                  <p className="text-[11px] text-green-800 font-medium italic">"{activeTicket.response}"</p>
                </div>
              )}
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Reply Area */}
        {activeTicket.status === 'open' && (
          <div className="p-4 bg-white border-t border-gray-100 shrink-0">
            <form onSubmit={handleSendTicketReply} className="flex items-center gap-2 bg-gray-100 rounded-2xl px-4 py-2">
              <button 
                type="button" 
                onClick={() => fileInputRef.current?.click()}
                className="text-gray-400 hover:text-indigo-600 transition-colors"
                disabled={isUploading}
              >
                {isUploading ? <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" /> : <Paperclip className="w-5 h-5" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type a reply..."
                className="flex-1 bg-transparent border-none focus:ring-0 text-sm py-1 placeholder:text-gray-400"
              />
              <button type="submit" disabled={!input.trim()} className="text-indigo-600 disabled:text-gray-300 transition-colors">
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        )}
      </div>
    );
  };

  const renderSatisfactionSurvey = () => (
    <div className="flex-1 flex flex-col p-8 bg-white justify-center text-center">
      {!isSurveySubmitted ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-8"
        >
          <div className="w-20 h-20 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-emerald-100/50">
            <Star className="w-10 h-10" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-gray-900 mb-2">How did we do?</h2>
            <p className="text-gray-500 text-sm font-medium">Your feedback helps us improve Support Elite</p>
          </div>

          <div className="flex justify-center gap-2">
            {[1, 2, 3, 4, 5].map((num) => (
              <button
                key={num}
                onClick={() => setRating(num)}
                className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
                  rating >= num ? 'bg-amber-400 text-white shadow-lg shadow-amber-200 scale-110' : 'bg-gray-50 text-gray-300 hover:bg-gray-100'
                }`}
              >
                <Star className={`w-6 h-6 ${rating >= num ? 'fill-current' : ''}`} />
              </button>
            ))}
          </div>

          <textarea
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Any additional comments? (Optional)"
            className="w-full p-4 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-emerald-500/20 focus:bg-white transition-all resize-none h-32"
          />

          <button
            onClick={submitSurvey}
            disabled={rating === 0 || isLoading}
            className="w-full py-4 bg-gray-900 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-emerald-600 hover:-translate-y-1 transition-all shadow-xl disabled:opacity-50 disabled:translate-y-0"
          >
            {isLoading ? 'Submitting...' : 'Submit Feedback'}
          </button>
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-4"
        >
          <div className="w-20 h-20 bg-emerald-500 text-white rounded-full flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-emerald-200 animate-bounce">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-black text-gray-900">Thank You!</h2>
          <p className="text-gray-500 text-sm font-medium">We appreciate your honest feedback.</p>
        </motion.div>
      )}
    </div>
  );

  const renderAuthView = () => (
    <div className="flex-1 flex flex-col p-8 bg-white justify-center">
      <div className="text-center mb-10">
        <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-indigo-100/50 rotate-3 hover:rotate-0 transition-transform duration-500">
          <ShieldCheck className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-black text-gray-900 mb-2 tracking-tight">Support Access</h2>
        <p className="text-gray-500 text-sm font-medium">Enter your details to continue</p>
      </div>

      <form onSubmit={handleSendOTP} className="space-y-6">
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Mail className="w-5 h-5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
          </div>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="block w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 transition-all outline-none"
            placeholder="yourname@example.com"
          />
        </div>

        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <User className="w-5 h-5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
          </div>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="block w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 transition-all outline-none"
            placeholder="Your Full Name"
          />
        </div>
        
        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-4 bg-gray-900 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-indigo-600 hover:-translate-y-1 active:translate-y-0 transition-all shadow-xl shadow-gray-200 disabled:opacity-50 disabled:translate-y-0"
        >
          {isLoading ? 'Verifying...' : 'Continue to Support'}
        </button>
      </form>
      
      <p className="mt-8 text-[10px] text-center text-gray-400 font-bold uppercase tracking-widest leading-loose">
        Secure authentication powered by<br/>Advanced Attendance System
      </p>
    </div>
  );

  const renderOTPView = () => (
    <div className="flex-1 flex flex-col p-8 bg-white justify-center">
      <div className="text-center mb-10">
        <div className="w-20 h-20 bg-amber-50 text-amber-600 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-amber-100/50 -rotate-3 hover:rotate-0 transition-transform duration-500">
          <Lock className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-black text-gray-900 mb-2 tracking-tight">Verify Email</h2>
        <p className="text-gray-500 text-sm font-medium">We've sent a code to <span className="text-gray-900 font-bold">{email}</span></p>
      </div>

      <form onSubmit={handleVerifyOTP} className="space-y-6">
        <div className="flex justify-center gap-3">
          <input
            type="text"
            required
            maxLength={4}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
            className="block w-40 text-center py-4 bg-gray-50 border-2 border-transparent rounded-2xl text-3xl font-black tracking-[0.5em] focus:bg-white focus:border-amber-500 transition-all outline-none"
            placeholder="0000"
          />
        </div>
        
        <button
          type="submit"
          className="w-full py-4 bg-amber-500 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-amber-600 hover:-translate-y-1 active:translate-y-0 transition-all shadow-xl shadow-amber-100"
        >
          Verify & Enter
        </button>

        <button 
          type="button"
          onClick={() => setView('auth')}
          className="w-full text-xs font-bold text-gray-400 hover:text-gray-600 transition-colors uppercase tracking-widest"
        >
          Change Email Address
        </button>
      </form>
    </div>
  );

  const renderHome = () => (
    <div className="flex-1 flex flex-col p-4 bg-gray-50 overflow-y-auto no-scrollbar">
      {/* Welcome Header */}
      <div className="bg-gray-900 rounded-[2rem] p-6 text-white shadow-xl mb-6 relative overflow-hidden group">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/30 to-violet-600/30 group-hover:scale-110 transition-transform duration-700" />
        <h2 className="text-xl font-black mb-1 relative z-10">Hi {fullName?.split(' ')[0] || userContext.userName?.split(' ')[0] || auth.currentUser?.displayName?.split(' ')[0] || 'there'}!</h2>
        <p className="text-gray-400 text-xs font-bold uppercase tracking-widest relative z-10">How can we help you today?</p>
      </div>

      {/* Primary Support Options - Clearly Separated */}
      <div className="space-y-4 mb-8">
        {/* AI Support Option */}
        <button 
          onClick={startNewChat}
          className="w-full flex items-center gap-4 p-5 bg-white rounded-[1.5rem] border-2 border-transparent hover:border-indigo-500 shadow-sm hover:shadow-indigo-100 transition-all group text-left"
        >
          <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-all duration-300">
            <Bot className="w-8 h-8" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-0.5">
              <h4 className="text-sm font-black text-gray-900">AI Assistant</h4>
              <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-600 text-[8px] font-black uppercase rounded-md tracking-tighter">Instant</span>
            </div>
            <p className="text-[11px] text-gray-500 font-medium leading-tight">Get instant answers to general questions and system issues 24/7.</p>
          </div>
          <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-indigo-500 group-hover:translate-x-1 transition-all" />
        </button>

        {/* Human Agent Support Option */}
        <button 
          onClick={() => handleStartHumanChat('support')}
          className="w-full flex items-center gap-4 p-5 bg-white rounded-[1.5rem] border-2 border-transparent hover:border-violet-500 shadow-sm hover:shadow-violet-100 transition-all group text-left"
        >
          <div className="w-14 h-14 bg-violet-50 text-violet-600 rounded-2xl flex items-center justify-center shrink-0 group-hover:bg-violet-600 group-hover:text-white transition-all duration-300">
            <Headset className="w-8 h-8" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-0.5">
              <h4 className="text-sm font-black text-gray-900">Talk to Teacher</h4>
              <span className={`px-1.5 py-0.5 ${onlineTeachersCount > 0 ? 'bg-green-100 text-green-600' : 'bg-amber-100 text-amber-600'} text-[8px] font-black uppercase rounded-md tracking-tighter`}>
                {onlineTeachersCount > 0 ? 'Online' : 'Queued'}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 font-medium leading-tight">Connect with a real teacher for complex attendance or academic disputes.</p>
          </div>
          <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-violet-500 group-hover:translate-x-1 transition-all" />
        </button>
      </div>

      {/* Secondary Options Grid */}
      <div className="grid grid-cols-2 gap-3 mb-8">
        <button 
          onClick={() => setView('ticket')}
          className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl shadow-sm border border-gray-100 hover:border-amber-200 transition-all group relative"
        >
          <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center mb-2 group-hover:bg-amber-600 group-hover:text-white transition-all">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-black text-gray-700 uppercase tracking-tight">Open Ticket</span>
        </button>
        <button 
          onClick={() => setView('history')}
          className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl shadow-sm border border-gray-100 hover:border-emerald-200 transition-all group relative"
        >
          {unreadTicketsCount > 0 && (
            <div className="absolute top-2 right-2 w-5 h-5 bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white shadow-sm z-10 animate-bounce">
              {unreadTicketsCount}
            </div>
          )}
          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center mb-2 group-hover:bg-emerald-600 group-hover:text-white transition-all">
            <HistoryIcon className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-black text-gray-700 uppercase tracking-tight">Support History</span>
        </button>
      </div>

      {/* Call Support Section - Updated to Request Flow */}
      <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm mb-8 flex items-center justify-between group hover:border-indigo-200 transition-all">
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 ${activeCallRequest?.status === 'accepted' ? 'bg-green-50 text-green-600' : 'bg-indigo-50 text-indigo-600'} rounded-2xl flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-all duration-300`}>
            <Phone className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-xs font-black text-gray-800 uppercase tracking-tight">
              {activeCallRequest ? `Call ${activeCallRequest.status}` : 'Phone Support'}
            </h4>
            <p className="text-[10px] text-gray-500 font-bold italic">
              {activeCallRequest?.status === 'accepted' ? `Teacher ${activeCallRequest.agentName} is ready` : '9 AM - 6 PM (Mon-Sat)'}
            </p>
          </div>
        </div>
        
        {activeCallRequest ? (
          <div className="flex gap-2">
            {activeCallRequest.status === 'accepted' ? (
              <a 
                href="tel:6290268549"
                className="px-4 py-2 bg-green-600 text-white text-[10px] font-black rounded-xl hover:bg-green-700 transition-colors uppercase tracking-widest shadow-lg shadow-green-100"
              >
                Call Now
              </a>
            ) : (
              <button 
                onClick={handleCancelCallRequest}
                className="px-4 py-2 bg-red-50 text-red-600 text-[10px] font-black rounded-xl hover:bg-red-100 transition-colors uppercase tracking-widest"
              >
                Cancel
              </button>
            )}
          </div>
        ) : (
          <button 
            onClick={handleRequestCall}
            disabled={isRequestingCall}
            className="px-4 py-2 bg-gray-900 text-white text-[10px] font-black rounded-xl hover:bg-indigo-600 transition-colors uppercase tracking-widest shadow-lg shadow-gray-200 disabled:opacity-50"
          >
            {isRequestingCall ? 'Requesting...' : 'Request Call'}
          </button>
        )}
      </div>

      {/* Expanded FAQ Section */}
      <div className="flex-1 pb-6">
        <div className="flex items-center justify-between mb-4 px-1">
          <h3 className="text-xs font-black text-gray-900 uppercase tracking-widest flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" /> Knowledge Base
          </h3>
        </div>
        
        <div className="space-y-3">
          {[
            { 
              cat: "Registration & Login",
              items: [
                { q: "Problem with Face/Biometric login?", a: "Ensure you are in a well-lit area. If it still fails, use the 'Forgotten Attendance' option or contact your teacher for manual verification." },
                { q: "Cannot register a new device?", a: "Only one device can be active at a time. Go to 'Settings > Device Management' to remove your old device before adding a new one." },
                { q: "Account locked or invalid credentials?", a: "Your account locks after 5 failed attempts. Use the 'Forgot Password' link to reset access via your registered college email." }
              ]
            },
            {
              cat: "Attendance & Disputes",
              items: [
                { q: "How to correct attendance?", a: "Go to the 'Attendance' tab, find the specific record, and click 'Dispute'. Attach proof if available for faster resolution." },
                { q: "Forgot to mark attendance?", a: "Open the 'Forgotten Attendance' portal within 24 hours of the class to request a retrospective entry from your teacher." },
                { q: "Low attendance warning?", a: "If your attendance falls below 75%, you will receive an automated alert. Contact your HOD immediately to discuss mitigating circumstances." }
              ]
            },
            {
              cat: "System & Technical",
              items: [
                { q: "App not syncing data?", a: "Ensure you have a stable internet connection. Try pulling down to refresh or logout and login again to force a sync with the server." },
                { q: "Location verification failed?", a: "You must be within the specified geo-fenced campus area. Enable high-accuracy GPS and disable any VPN or location spoofing apps." }
              ]
            }
          ].map((cat, catIdx) => (
            <div key={catIdx} className="space-y-2">
              <h4 className="text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] ml-1 mt-4">{cat.cat}</h4>
              {cat.items.map((faq, idx) => (
                <details key={idx} className="bg-white rounded-2xl border border-gray-100 overflow-hidden group/faq transition-all hover:border-indigo-100 shadow-sm">
                  <summary className="p-4 text-[11px] font-bold text-gray-700 cursor-pointer hover:bg-gray-50 flex items-center justify-between list-none">
                    <span className="pr-4">{faq.q}</span>
                    <ChevronRight className="w-4 h-4 text-gray-300 group-open/faq:rotate-90 transition-transform shrink-0" />
                  </summary>
                  <div className="p-4 pt-0 text-[11px] text-gray-500 leading-relaxed bg-white border-t border-gray-50 font-medium">
                    {faq.a}
                  </div>
                </details>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderTicketForm = () => (
    <div className="flex-1 flex flex-col bg-white p-6 overflow-y-auto no-scrollbar">
      <div className="flex items-center gap-3 mb-8">
        <button onClick={() => setView('home')} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <h2 className="text-lg font-bold text-gray-800">Create Support Ticket</h2>
      </div>

      <div className="bg-amber-50 rounded-2xl p-4 border border-amber-100 mb-8 flex gap-3">
        <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center shrink-0">
          <LifeBuoy className="w-5 h-5" />
        </div>
        <div className="text-xs text-amber-700 leading-relaxed">
          <strong>Teacher busy?</strong> If you're facing issues connecting to an agent, create a ticket. Our team will review it and respond via email.
        </div>
      </div>

      <form onSubmit={createTicket} className="space-y-6">
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 ml-1">Issue Subject</label>
          <input 
            type="text"
            required
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            placeholder="e.g., Attendance Discrepancy for Feb 5"
            className="w-full p-4 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 ml-1">Details</label>
          <textarea 
            required
            rows={5}
            value={ticketDescription}
            onChange={(e) => setTicketDescription(e.target.value)}
            placeholder="Please describe your issue in detail..."
            className="w-full p-4 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all resize-none"
          />
        </div>
        <button 
          type="submit"
          disabled={isLoading}
          className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-[0.98] disabled:opacity-50"
        >
          {isLoading ? 'Creating Ticket...' : 'Submit Ticket'}
        </button>
      </form>
    </div>
  );

  return (
    <div className="fixed bottom-6 right-6 z-[9999] font-sans">
      <AnimatePresence>
        {!isOpen && (
          <>
            {showProactivePopup && (
              <motion.div
                initial={{ opacity: 0, scale: 0.5, y: 20, x: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
                exit={{ opacity: 0, scale: 0.5, y: 20, x: 20 }}
                className="absolute bottom-24 right-0 w-64 bg-white rounded-2xl shadow-[0_15px_40px_rgba(79,70,229,0.25)] border-2 border-indigo-100 p-4 mb-2 pointer-events-auto"
              >
                {/* Pointer arrow */}
                <div className="absolute -bottom-2 right-8 w-4 h-4 bg-white border-b-2 border-r-2 border-indigo-100 rotate-45" />
                
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowProactivePopup(false);
                  }}
                  className="absolute -top-2 -right-2 w-6 h-6 bg-gray-900 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-red-500 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>

                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="absolute inset-0 bg-indigo-500 rounded-xl animate-ping opacity-20" />
                    <div className="relative w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center">
                      <Headset className="w-5 h-5" />
                    </div>
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-gray-900 uppercase tracking-tight">Direct Support</h4>
                    <p className="text-[10px] text-gray-500 font-bold">Online & Ready to Help</p>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setIsOpen(true);
                    setShowProactivePopup(false);
                  }}
                  className="w-full mt-3 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-md shadow-indigo-100"
                >
                  Chat Now
                </motion.button>
              </motion.div>
            )}

            <motion.button
              drag
              dragConstraints={{ left: -window.innerWidth + 80, right: 0, top: -window.innerHeight + 80, bottom: 0 }}
              dragElastic={0.1}
              initial={{ scale: 0, opacity: 0, rotate: -180 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0, opacity: 0, rotate: 180 }}
              whileHover={{ scale: 1.1, y: -5 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setIsOpen(true)}
              className="w-14 h-14 bg-gradient-to-tr from-indigo-600 via-violet-600 to-fuchsia-600 rounded-2xl shadow-[0_15px_35px_rgba(79,70,229,0.3)] flex items-center justify-center text-white transition-all duration-300 group relative"
            >
              <div className="absolute inset-0 bg-white/20 rounded-2xl animate-pulse group-hover:hidden" />
              <div className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full border-2 border-white flex items-center justify-center text-[9px] font-black shadow-lg">1</div>
              <MessageCircle className="w-7 h-7 group-hover:scale-110 transition-transform duration-500" />
            </motion.button>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 100, scale: 0.8, filter: 'blur(20px)' }}
            animate={{ 
              opacity: 1, 
              y: 0, 
              scale: 1, 
              filter: 'blur(0px)',
              height: isMinimized ? '80px' : (isMobile ? '100%' : 'calc(100vh - 48px)'), 
              maxHeight: isMinimized ? '80px' : (isMobile ? '100%' : '750px'),
              width: isMobile ? '100%' : 'calc(100vw - 32px)',
              maxWidth: isMobile ? '100%' : '450px' 
            }}
            exit={{ opacity: 0, y: isMobile ? '100%' : 100, scale: isMobile ? 1 : 0.8, filter: 'blur(20px)' }}
            transition={{ type: "spring", damping: 25, stiffness: 120 }}
            className={`fixed md:absolute ${isMobile && !isMinimized ? 'inset-0' : 'bottom-0 right-0 md:bottom-0 md:right-0'} bg-white ${isMobile && !isMinimized ? 'rounded-none' : 'rounded-t-[3rem] md:rounded-[3rem]'} shadow-[0_40px_100px_rgba(0,0,0,0.15)] border border-gray-100 overflow-hidden flex flex-col z-[99999]`}
          >
            {/* Header */}
            <div className="bg-gray-900 text-white p-7 flex items-center justify-between shrink-0 relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-r from-indigo-600/20 to-violet-600/20 mix-blend-overlay" />
              <div className="flex items-center gap-4 relative">
                {view !== 'home' && view !== 'auth' && view !== 'otp' && (
                  <button onClick={() => setView('home')} className="p-2 hover:bg-white/10 rounded-2xl transition-all mr-1 group">
                    <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                  </button>
                )}
                <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/20 rotate-3 hover:rotate-0 transition-transform duration-500">
                  <Headset className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="font-black text-lg tracking-tight leading-none mb-1">
                    {view === 'chat' && status === 'active' ? agentName : "Support Elite"}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${onlineTeachersCount > 0 ? 'bg-green-400' : 'bg-amber-400'} opacity-75`}></span>
                      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${onlineTeachersCount > 0 ? 'bg-green-500' : 'bg-amber-500'}`}></span>
                    </span>
                    <p className="text-[11px] text-gray-400 uppercase tracking-[0.2em] font-black">
                      {onlineTeachersCount > 0 ? `${onlineTeachersCount} Teachers Live` : 'AI Intelligence Active'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {view === 'chat' && status !== 'closed' && (
                  <button 
                    onClick={closeUserChat}
                    className="px-3 py-1.5 bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all mr-2 border border-red-500/20 cursor-pointer relative z-[100001]"
                  >
                    End Chat
                  </button>
                )}
                <button onClick={() => setIsMinimized(!isMinimized)} className="p-2 hover:bg-white/10 rounded-xl transition-colors">
                  {isMinimized ? <Maximize2 className="w-4 h-4 text-gray-400" /> : <Minimize2 className="w-4 h-4 text-gray-400" />}
                </button>
                <button 
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsOpen(false);
                  }} 
                  className="p-2 hover:bg-white/10 rounded-xl transition-colors cursor-pointer relative z-[100001]"
                >
                  <X className="w-5 h-5 text-gray-400 hover:text-white" />
                </button>
              </div>
            </div>

            {!isMinimized && (
              <>
                {view === 'auth' && renderAuthView()}
                {view === 'otp' && renderOTPView()}
                {view === 'home' && renderHome()}
                {view === 'ticket' && renderTicketForm()}
                {view === 'ticket-chat' && renderTicketThread()}
                {view === 'survey' && renderSatisfactionSurvey()}
                {view === 'history' && (
                  <div className="flex-1 flex flex-col bg-gray-50 p-4 overflow-y-auto no-scrollbar">
                    <div className="flex items-center gap-3 mb-6">
                      <button onClick={() => setView('home')} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                        <ArrowLeft className="w-5 h-5 text-gray-600" />
                      </button>
                      <h2 className="text-lg font-bold text-gray-800">Support History</h2>
                    </div>

                    {ticketHistory.length > 0 && (
                      <div className="mb-6">
                        <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 ml-2">Active Tickets</h3>
                        <div className="space-y-3">
                          {ticketHistory.map(ticket => (
                            <button 
                              key={ticket.id} 
                              onClick={() => {
                                setActiveTicketId(ticket.id);
                                setView('ticket-chat');
                              }} 
                              className="w-full p-4 bg-white rounded-2xl border border-gray-100 hover:border-amber-200 transition-all text-left shadow-sm relative group"
                            >
                              {ticket.unreadByStudent && (
                                <div className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full border-2 border-white shadow-sm animate-pulse" />
                              )}
                              <div className="flex justify-between items-start mb-2">
                                <span className="text-[10px] font-bold text-amber-600 uppercase tracking-widest bg-amber-50 px-2 py-0.5 rounded-full">Ticket #{ticket.id.substring(0, 8)}</span>
                                <span className="text-[10px] text-gray-400">{new Date(ticket.updatedAt || ticket.createdAt).toLocaleString()}</span>
                              </div>
                              <p className="text-sm font-bold text-gray-800 mb-1 line-clamp-1">{ticket.subject}</p>
                              <p className="text-[11px] text-gray-500 line-clamp-1 italic">{ticket.lastMessage}</p>
                              <div className="flex items-center justify-between mt-3">
                                <span className={`text-[10px] font-bold uppercase ${ticket.status === 'resolved' ? 'text-green-500' : 'text-amber-500'}`}>{ticket.status}</span>
                                <span className="text-[10px] font-bold text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity">View Conversation →</span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 ml-2">Previous Chats</h3>
                      <div className="space-y-3">
                        {chatHistory.map(chat => (
                          <button key={chat.id} onClick={() => openExistingChat(chat)} className="w-full p-4 bg-white rounded-2xl border border-gray-100 hover:border-indigo-200 transition-all text-left shadow-sm">
                            <div className="flex justify-between items-start mb-2">
                              <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-2 py-0.5 rounded-full">{chat.issueType}</span>
                              <span className="text-[10px] text-gray-400">{new Date(chat.updatedAt || chat.createdAt).toLocaleString()}</span>
                            </div>
                            <p className="text-sm font-bold text-gray-800 mb-1 line-clamp-2">{chat.lastMessage}</p>
                            <div className="flex items-center gap-1 mt-2">
                              <span className={`text-[10px] font-bold uppercase ${chat.status === 'closed' ? 'text-gray-400' : 'text-green-500'}`}>{chat.status}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                {view === 'chat' && (
                  <>
                    {/* Chat UI */}
                    {showTimeoutEscalation && status === 'queued' && (
                      <div className="bg-amber-50 p-3 border-b border-amber-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-600" />
                          <p className="text-[10px] font-medium text-amber-800">All agents are currently busy. Create a ticket?</p>
                        </div>
                        <button 
                          onClick={() => setView('ticket')}
                          className="bg-amber-600 text-white text-[10px] px-3 py-1 rounded-full font-bold"
                        >
                          Create Ticket
                        </button>
                      </div>
                    )}
                    {status === 'active' && (
                      <div className="bg-green-50 border-b border-green-100 p-2 text-center">
                        <p className="text-[10px] font-bold text-green-700 uppercase tracking-widest">Connected with {agentName}</p>
                      </div>
                    )}
                    {status === 'closed' && (
                      <div className="bg-gray-100 border-b border-gray-200 p-3 flex items-center justify-between">
                        <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">This session has ended</p>
                        <button 
                          onClick={() => setView('survey')}
                          className="bg-indigo-600 text-white text-[10px] px-3 py-1 rounded-full font-bold shadow-sm"
                        >
                          Rate this Chat
                        </button>
                      </div>
                    )}
                    
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50/50 no-scrollbar" ref={chatContainerRef}>
                      {isFetchingMore && (
                        <div className="flex justify-center py-2">
                          <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                        </div>
                      )}
                      {!hasMore && messages.length > 5 && (
                        <div className="text-center py-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                          Beginning of conversation
                        </div>
                      )}
                      {messages.map((msg, idx) => (
                        <div key={msg.id || idx} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[85%] rounded-3xl p-4 shadow-sm relative group/msg ${
                            msg.sender === 'user' ? 'bg-gradient-to-br from-indigo-600 to-violet-700 text-white rounded-tr-none' : 
                            msg.sender === 'system' ? 'bg-gray-100 text-gray-400 text-[10px] uppercase font-black tracking-widest text-center w-full rounded-2xl py-2' :
                            'bg-white text-gray-800 border border-gray-100 rounded-tl-none'
                          }`}>
                            {msg.fileHash ? (
                              <SupportFile 
                                fileHash={msg.fileHash} 
                                category={msg.fileCategory} 
                                fileName={msg.fileName} 
                                onZoom={setZoomedImage}
                              />
                            ) : (
                              <>
                                {msg.fileCategory === 'image' && (
                                  <div className="mb-2 rounded-xl overflow-hidden border border-white/20 shadow-lg cursor-zoom-in" onClick={() => setZoomedImage(msg.fileUrl)}>
                                    <img src={msg.fileUrl} alt="uploaded" className="w-full h-auto max-h-60 object-cover hover:scale-105 transition-transform duration-500" />
                                  </div>
                                )}
                                {msg.fileCategory === 'video' && (
                                  <div className="mb-2 rounded-xl overflow-hidden border border-white/20 shadow-lg bg-black">
                                    <video src={msg.fileUrl} controls className="w-full max-h-60" />
                                  </div>
                                )}
                              </>
                            )}
                            <p className="text-sm leading-relaxed font-medium">{msg.text}</p>
                            <span className={`text-[9px] mt-2 block font-bold uppercase tracking-wider opacity-50`}>
                              {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      ))}
                      {isLoading && (
                        <div className="flex justify-start">
                          <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-none p-3 shadow-sm flex gap-1">
                            <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" />
                            <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                            <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:0.4s]" />
                          </div>
                        </div>
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    <div className="p-4 bg-white border-t border-gray-100 shrink-0">
                      {status === 'bot' && messages.length < 5 && (
                        <div className="flex flex-wrap gap-2 mb-4">
                          <button onClick={() => handleStartHumanChat('support')} className="px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-full text-[10px] font-bold border border-indigo-100 flex items-center gap-1"><Headset className="w-3 h-3" /> Agent</button>
                          <button onClick={() => handleStartHumanChat('dispute')} className="px-3 py-1.5 bg-red-50 text-red-700 rounded-full text-[10px] font-bold border border-red-100 flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> Dispute</button>
                        </div>
                      )}
                      <form onSubmit={handleSendMessage} className="flex items-center gap-2 bg-gray-100 rounded-2xl px-4 py-2">
                        <input 
                          type="file" 
                          ref={fileInputRef} 
                          onChange={handleFileUpload} 
                          className="hidden" 
                        />
                        <button 
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={status === 'closed' || status === 'bot' || isUploading}
                          className="text-gray-400 hover:text-indigo-600 transition-colors disabled:opacity-30"
                        >
                          {isUploading ? <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" /> : <Paperclip className="w-5 h-5" />}
                        </button>
                        <input
                          type="text"
                          value={input}
                          onChange={(e) => setInput(e.target.value)}
                          disabled={status === 'closed'}
                          placeholder={status === 'closed' ? "Chat Closed" : "Type a message..."}
                          className="flex-1 bg-transparent border-none focus:ring-0 text-sm py-1 placeholder:text-gray-400"
                        />
                        <button type="submit" disabled={!input.trim() || isLoading || status === 'closed'} className="text-indigo-600 disabled:text-gray-300">
                          <Send className="w-5 h-5" />
                        </button>
                      </form>
                    </div>
                  </>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {zoomedImage && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-black/90 flex items-center justify-center p-4 md:p-12 cursor-zoom-out"
            onClick={() => setZoomedImage(null)}
          >
            <motion.button
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="absolute top-4 right-4 md:top-8 md:right-8 bg-white/10 hover:bg-white/20 text-white p-2 md:p-3 rounded-full backdrop-blur-md transition-all"
              onClick={(e) => { e.stopPropagation(); setZoomedImage(null); }}
            >
              <X className="w-6 h-6 md:w-8 md:h-8" />
            </motion.button>
            <motion.img
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              src={zoomedImage}
              alt="Zoomed"
              className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .animate-spin-slow { animation: spin 3s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};

export default CustomerSupportChat;
