import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageCircle, User, Clock, CheckCircle, X, Send, 
  Headset, Filter, Search, ShieldAlert, ExternalLink,
  ChevronRight, Trash2, CheckSquare, Bell, LifeBuoy, ArrowLeft, RefreshCcw,
  Phone, Paperclip, LogOut, Mail, EyeOff
} from 'lucide-react';
import { ref, onValue, update, push, serverTimestamp, get, set } from "firebase/database";
import { auth, db } from '../firebaseConfig';
import { sendSupportNotification, sendChatTranscriptEmail } from '../emailService';
import CryptoJS from 'crypto-js';
import { motion, AnimatePresence } from 'framer-motion';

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
      <div className="mb-2 rounded-xl overflow-hidden border border-gray-100 shadow-sm cursor-zoom-in" onClick={() => onZoom?.(fileData)}>
        <img src={fileData} alt={fileName} className="w-full h-auto max-h-60 object-cover hover:scale-105 transition-transform duration-500" />
      </div>
    );
  }

  if (category === 'video') {
    return (
      <div className="mb-2 rounded-xl overflow-hidden border border-gray-100 shadow-sm bg-black">
        <video src={fileData} controls className="w-full max-h-60" />
      </div>
    );
  }

  return (
    <a href={fileData} download={fileName} className="flex items-center gap-2 p-2 mb-2 bg-gray-50 rounded-lg border border-gray-200 text-indigo-600 hover:bg-indigo-50 transition-colors no-underline">
      <ExternalLink className="w-4 h-4" />
      <span className="text-[10px] font-bold truncate">{fileName}</span>
    </a>
  );
};

const TeacherSupportDashboard = ({ teacherName }) => {
  const [chats, setChats] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [callRequests, setCallRequests] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [activeTicketId, setActiveTicketId] = useState(null);
  const [activeTab, setActiveTab] = useState('chats'); // 'chats', 'tickets', 'calls'
  const [messages, setMessages] = useState([]);
  const [ticketMessages, setTicketMessages] = useState([]);
  const [input, setInput] = useState('');
  const [ticketResponse, setTicketResponse] = useState('');
  const [filter, setFilter] = useState('pending'); // 'pending', 'my-active', 'closed'
  const [ticketFilter, setTicketFilter] = useState('open'); // 'open', 'resolved'
  const [callFilter, setCallFilter] = useState('pending'); // 'pending', 'active'
  const [search, setSearch] = useState('');
  const [showMobileList, setShowMobileList] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [zoomedImage, setZoomedImage] = useState(null);
  const notificationAudioRef = useRef(new Audio('https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3'));

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const chatsRef = ref(db, 'support/chats');
    const unsubscribe = onValue(chatsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const chatList = Object.entries(data).map(([id, val]) => ({
          id,
          ...val
        })).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
        setChats(chatList);
      } else {
        setChats([]);
      }
    });

    const ticketsRef = ref(db, 'support/tickets');
    const unsubscribeTickets = onValue(ticketsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const ticketList = Object.entries(data).map(([id, val]) => ({
          id,
          ...val
        })).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
        setTickets(ticketList);
      } else {
        setTickets([]);
      }
    });

    const callsRef = ref(db, 'support/global_call_requests');
    const unsubscribeCalls = onValue(callsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const callList = Object.entries(data).map(([id, val]) => ({
          id, // safeEmail
          ...val
        })).sort((a, b) => b.createdAt - a.createdAt);
        setCallRequests(callList);
      } else {
        setCallRequests([]);
      }
    });

    return () => {
      unsubscribe();
      unsubscribeTickets();
      unsubscribeCalls();
    };
  }, []);

  useEffect(() => {
    if (activeChatId) {
      const messagesRef = ref(db, `support/messages/${activeChatId}`);
      const unsubscribe = onValue(messagesRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          const msgList = Object.entries(data).map(([id, val]) => ({
            id,
            ...val
          })).sort((a, b) => a.timestamp - b.timestamp);
          
          if (messages.length > 0 && msgList.length > messages.length) {
            const lastNewMsg = msgList[msgList.length - 1];
            if (lastNewMsg.type === 'user') {
              notificationAudioRef.current.play().catch(e => console.log("Audio play failed:", e));
            }
          }

          setMessages(msgList);
        } else {
          setMessages([]);
        }
      });
      return () => unsubscribe();
    }
  }, [activeChatId]);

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
          
          if (ticketMessages.length > 0 && msgList.length > ticketMessages.length) {
            const lastNewMsg = msgList[msgList.length - 1];
            if (lastNewMsg.type === 'user') {
              notificationAudioRef.current.play().catch(e => console.log("Audio play failed:", e));
            }
          }

          setTicketMessages(msgList);
          
          // Mark as read by teacher when viewing
          update(ref(db, `support/tickets/${activeTicketId}`), { unreadByTeacher: false });
          const ticket = tickets.find(t => t.id === activeTicketId);
          if (ticket?.email) {
            const safeEmail = ticket.email.replace(/[.$#[\]]/g, '_');
            update(ref(db, `support/users/${safeEmail}/tickets/${activeTicketId}`), { unreadByTeacher: false });
          }
        } else {
          setTicketMessages([]);
        }
      });
      return () => unsubscribe();
    }
  }, [activeTicketId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const joinChat = async (chatId) => {
    const chat = chats.find(c => c.id === chatId);
    const chatRef = ref(db, `support/chats/${chatId}`);
    const updateData = {
      status: 'active',
      assignedTo: auth.currentUser.uid,
      agentName: teacherName || auth.currentUser.displayName || 'Teacher',
      agentDisjoined: false,
      disjoinedAt: null,
      disjoinedBy: null,
      updatedAt: serverTimestamp()
    };
    
    await update(chatRef, updateData);
    
    if (chat?.email) {
      const safeEmail = chat.email.replace(/[.$#[\]]/g, '_');
      await update(ref(db, `support/users/${safeEmail}/chats/${chatId}`), updateData);
    }
    
    await push(ref(db, `support/messages/${chatId}`), {
      text: `${teacherName || 'Teacher'} has joined the chat.`,
      type: 'system',
      timestamp: serverTimestamp()
    });

    // Send elaborate automated greeting after agent joins
    await push(ref(db, `support/messages/${chatId}`), {
      text: `Hello ${chat?.userName || 'there'}! Thank you for reaching out to our support team. I'm ${teacherName || 'your support agent'} and I'm here to assist you with any questions or concerns you may have. Please describe your issue in detail, and I'll do my best to resolve it for you as quickly as possible. I'm committed to providing you with the best possible support experience.`,
      senderId: auth.currentUser.uid,
      senderName: teacherName || 'Teacher',
      type: 'agent',
      timestamp: serverTimestamp()
    });

    setActiveChatId(chatId);
  };

  const closeChat = async (chatId) => {
    const chat = chats.find(c => c.id === chatId);
    const chatRef = ref(db, `support/chats/${chatId}`);
    
    // Send Goodbye Message first
    await push(ref(db, `support/messages/${chatId}`), {
      text: "I hope I was able to help you today! I'm closing this chat now. Please take a moment to rate our session. Have a great day!",
      senderId: auth.currentUser.uid,
      senderName: teacherName || 'Teacher',
      type: 'agent',
      timestamp: serverTimestamp()
    });

    const updateData = {
      status: 'closed',
      updatedAt: serverTimestamp()
    };

    await update(chatRef, updateData);
    
    if (chat?.email) {
      const safeEmail = chat.email.replace(/[.$#[\]]/g, '_');
      await update(ref(db, `support/users/${safeEmail}/chats/${chatId}`), updateData);
    }
    
    await push(ref(db, `support/messages/${chatId}`), {
      text: "The chat session has ended.",
      type: 'system',
      timestamp: serverTimestamp()
    });

    // Send full transcript email
    if (chat?.email) {
      const chatMessages = [...messages, {
        text: "The chat session has ended.",
        type: 'system',
        timestamp: Date.now(),
        senderName: 'System'
      }];
      
      sendChatTranscriptEmail({
        email: chat.email,
        name: chat.userName,
        chatId: chatId,
        messages: chatMessages
      }).catch(err => console.error("Failed to send transcript:", err));
    }

    if (activeChatId === chatId) {
      setActiveChatId(null);
    }
  };

  const reviveChat = async (chatId) => {
    const chat = chats.find(c => c.id === chatId);
    const chatRef = ref(db, `support/chats/${chatId}`);
    
    const updateData = {
      status: 'active',
      updatedAt: serverTimestamp()
    };

    await update(chatRef, updateData);
    
    if (chat?.email) {
      const safeEmail = chat.email.replace(/[.$#[\]]/g, '_');
      await update(ref(db, `support/users/${safeEmail}/chats/${chatId}`), updateData);
    }
    
    await push(ref(db, `support/messages/${chatId}`), {
      text: "This chat has been revived by the teacher.",
      type: 'system',
      timestamp: serverTimestamp()
    });
  };

  // Disjoin chat - teacher leaves the chat, agent name hidden, messages deleted for agent
  const disjoinChat = async (chatId) => {
    if (!window.confirm("Are you sure you want to disjoin this chat? Your messages will be deleted and your name will be hidden from the chat history.")) return;
    
    const chat = chats.find(c => c.id === chatId);
    const chatRef = ref(db, `support/chats/${chatId}`);
    
    // Delete all agent messages from this chat
    const agentMessages = messages.filter(msg => msg.type === 'agent' && msg.senderId === auth.currentUser.uid);
    for (const msg of agentMessages) {
      await set(ref(db, `support/messages/${chatId}/${msg.id}`), null);
    }
    
    // Also delete system messages that reveal agent joined (e.g., "Debojyoti Ghosh has joined the chat")
    const agentNameLower = (teacherName || auth.currentUser?.displayName || '').toLowerCase();
    const joinSystemMessages = messages.filter(msg => 
      msg.type === 'system' && 
      msg.text?.toLowerCase().includes('has joined the chat') &&
      msg.text?.toLowerCase().includes(agentNameLower)
    );
    for (const msg of joinSystemMessages) {
      await set(ref(db, `support/messages/${chatId}/${msg.id}`), null);
    }
    
    // Update chat to hide agent name and clear assignment
    const updateData = {
      assignedTo: null,
      agentName: null,
      agentDisjoined: true,
      disjoinedAt: serverTimestamp(),
      disjoinedBy: auth.currentUser.uid,
      status: 'pending',
      updatedAt: serverTimestamp()
    };
    
    await update(chatRef, updateData);
    
    if (chat?.email) {
      const safeEmail = chat.email.replace(/[.$#[\]]/g, '_');
      await update(ref(db, `support/users/${safeEmail}/chats/${chatId}`), updateData);
    }
    
    // Send system notification
    await push(ref(db, `support/messages/${chatId}`), {
      text: "The support agent has disjoined the chat. Another agent will join you shortly.",
      type: 'system',
      timestamp: serverTimestamp()
    });
    
    setActiveChatId(null);
  };

  // Delete message - removes message for everyone
  const deleteMessage = async (chatId, messageId) => {
    if (!window.confirm("Delete this message for everyone?")) return;
    
    try {
      await set(ref(db, `support/messages/${chatId}/${messageId}`), null);
    } catch (error) {
      console.error("Error deleting message:", error);
      alert("Failed to delete message");
    }
  };

  // Intimate user via email about latest response
  const intimateUser = async (chatId) => {
    const chat = chats.find(c => c.id === chatId);
    if (!chat?.email) {
      alert("No email address available for this user");
      return;
    }
    
    try {
      // Get the latest agent message
      const latestAgentMsg = [...messages].reverse().find(msg => msg.type === 'agent');
      
      if (latestAgentMsg) {
        await sendSupportNotification({
          email: chat.email,
          name: chat.userName,
          ticketId: chatId.substring(0, 8),
          subject: 'New Response to Your Support Chat',
          status: 'active',
          message: latestAgentMsg.text,
          isAgentResponse: true
        });
        alert("User has been notified via email!");
      } else {
        alert("No response message found to notify user about.");
      }
    } catch (error) {
      console.error("Error sending notification:", error);
      alert("Failed to send notification");
    }
  };

  const rejectChat = async (chatId) => {
    if (!window.confirm("Are you sure you want to reject this chat request?")) return;
    
    const chat = chats.find(c => c.id === chatId);
    const chatRef = ref(db, `support/chats/${chatId}`);
    const updateData = {
      status: 'closed',
      updatedAt: serverTimestamp()
    };

    await update(chatRef, updateData);
    
    if (chat?.email) {
      const safeEmail = chat.email.replace(/[.$#[\]]/g, '_');
      await update(ref(db, `support/users/${safeEmail}/chats/${chatId}`), updateData);
    }
    
    await push(ref(db, `support/messages/${chatId}`), {
      text: "The chat request was declined by the teacher.",
      type: 'system',
      timestamp: serverTimestamp()
    });
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim() || !activeChatId) return;

    await push(ref(db, `support/messages/${activeChatId}`), {
      text: input,
      senderId: auth.currentUser.uid,
      senderName: teacherName || 'Teacher',
      type: 'agent',
      timestamp: serverTimestamp()
    });

    await update(ref(db, `support/chats/${activeChatId}`), {
      lastMessage: input,
      updatedAt: serverTimestamp()
    });

    setInput('');
  };

  const handleReplyToTicket = async (ticketId) => {
    if (!ticketResponse.trim()) return;

    const ticket = tickets.find(t => t.id === ticketId);
    if (!ticket) return;

    const replyMessage = {
      text: ticketResponse,
      senderId: auth.currentUser.uid,
      senderName: teacherName || auth.currentUser.displayName || 'Teacher',
      type: 'agent',
      timestamp: serverTimestamp()
    };

    const updateData = {
      updatedAt: serverTimestamp(),
      lastMessage: ticketResponse,
      lastUpdatedBy: 'agent',
      unreadByStudent: true,
      unreadByTeacher: false
    };

    // Save message to thread
    await push(ref(db, `support/ticket_messages/${ticketId}`), replyMessage);
    
    // Update ticket metadata
    await update(ref(db, `support/tickets/${ticketId}`), updateData);
    if (ticket.email) {
      const safeEmail = ticket.email.replace(/[.$#[\]]/g, '_');
      await update(ref(db, `support/users/${safeEmail}/tickets/${ticketId}`), updateData);
    }

    setTicketResponse('');
    alert("Reply sent to student!");
  };

  const handleResolveTicket = async (ticketId) => {
    if (!ticketResponse.trim()) return;

    const ticket = tickets.find(t => t.id === ticketId);
    if (!ticket) return;

    const resolutionMessage = {
      text: `RESOLUTION: ${ticketResponse}`,
      senderId: auth.currentUser.uid,
      senderName: teacherName || auth.currentUser.displayName || 'Teacher',
      type: 'agent',
      timestamp: serverTimestamp()
    };

    const updateData = {
      status: 'resolved',
      response: ticketResponse,
      resolvedBy: auth.currentUser.uid,
      resolvedByName: teacherName || auth.currentUser.displayName || 'Teacher',
      updatedAt: serverTimestamp(),
      lastMessage: `Resolved: ${ticketResponse}`,
      lastUpdatedBy: 'agent',
      unreadByStudent: true
    };

    // Save resolution message to thread
    await push(ref(db, `support/ticket_messages/${ticketId}`), resolutionMessage);

    await update(ref(db, `support/tickets/${ticketId}`), updateData);

    // Send Email Notification and update user path
    if (ticket.email) {
      const safeEmail = ticket.email.replace(/[.$#[\]]/g, '_');
      try {
        await update(ref(db, `support/users/${safeEmail}/tickets/${ticketId}`), updateData);
      } catch (e) {
        console.error("Error updating user ticket path:", e);
      }

      await sendSupportNotification({
        email: ticket.email,
        name: ticket.userName,
        ticketId: ticketId.substring(0, 8),
        subject: ticket.subject,
        status: 'resolved',
        message: ticketResponse,
        isAgentResponse: true
      });
    }

    setTicketResponse('');
    setActiveTicketId(null);
    alert("Ticket resolved and student notified via email!");
  };

  const handleAcceptCall = async (requestId) => {
    const updateData = {
      status: 'accepted',
      assignedTo: auth.currentUser.uid,
      agentName: teacherName || auth.currentUser.displayName || 'Teacher',
      updatedAt: serverTimestamp()
    };
    
    // Update both global and user-specific path
    await update(ref(db, `support/call_requests/${requestId}`), updateData);
    await update(ref(db, `support/global_call_requests/${requestId}`), updateData);
  };

  const handleCompleteCall = async (requestId) => {
    // Just remove from global and user path once done
    await set(ref(db, `support/call_requests/${requestId}`), null);
    await set(ref(db, `support/global_call_requests/${requestId}`), null);
  };

  const handleRejectCall = async (requestId) => {
    if (!window.confirm("Reject this call request?")) return;
    await set(ref(db, `support/call_requests/${requestId}`), null);
    await set(ref(db, `support/global_call_requests/${requestId}`), null);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || (!activeChatId && !activeTicketId)) return;

    setIsUploading(true);
    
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
      
      await set(ref(db, `support/file_store/${hash}`), {
        data: fileData,
        mimeType: file.type,
        fileName: file.name,
        timestamp: serverTimestamp()
      });

      const messageData = {
        text: `📎 Attached ${fileType}: ${file.name}`,
        senderId: auth.currentUser.uid,
        senderName: teacherName || 'Teacher',
        type: 'agent',
        fileHash: hash,
        fileName: file.name,
        fileMimeType: file.type,
        fileCategory: fileType,
        timestamp: serverTimestamp()
      };

      if (activeChatId) {
        await push(ref(db, `support/messages/${activeChatId}`), messageData);
        await update(ref(db, `support/chats/${activeChatId}`), {
          lastMessage: `📎 Attached ${fileType}: ${file.name}`,
          updatedAt: serverTimestamp()
        });
      } else if (activeTicketId) {
        await push(ref(db, `support/ticket_messages/${activeTicketId}`), messageData);
        await update(ref(db, `support/tickets/${activeTicketId}`), {
          lastMessage: `📎 Attached ${fileType}: ${file.name}`,
          updatedAt: serverTimestamp(),
          unreadByStudent: true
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

  const filteredChats = chats.filter(chat => {
    const matchesSearch = (chat.userName || '').toLowerCase().includes(search.toLowerCase()) || 
                         (chat.lastMessage || '').toLowerCase().includes(search.toLowerCase());
    
    if (filter === 'pending') return chat.status === 'pending' && matchesSearch;
    if (filter === 'my-active') return chat.status === 'active' && chat.assignedTo === auth.currentUser.uid && matchesSearch;
    if (filter === 'closed') return chat.status === 'closed' && matchesSearch;
    return matchesSearch;
  });

  const filteredTickets = tickets.filter(ticket => {
    const matchesSearch = (ticket.userName || '').toLowerCase().includes(search.toLowerCase()) || 
                         (ticket.subject || '').toLowerCase().includes(search.toLowerCase()) ||
                         (ticket.description || '').toLowerCase().includes(search.toLowerCase());
    
    if (ticketFilter === 'open') return ticket.status === 'open' && matchesSearch;
    if (ticketFilter === 'resolved') return ticket.status === 'resolved' && matchesSearch;
    return matchesSearch;
  });

  const activeChat = chats.find(c => c.id === activeChatId);
  const activeTicket = tickets.find(t => t.id === activeTicketId);

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] md:h-[calc(100vh-200px)] bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-lg">
      {/* Top Header with Tabs */}
      <div className="bg-gray-50 border-b border-gray-200 px-2 md:px-4 flex items-center justify-between overflow-x-auto no-scrollbar">
        <div className="flex shrink-0">
          <button 
            onClick={() => { setActiveTab('chats'); setShowMobileList(true); }}
            className={`px-4 md:px-6 py-4 text-[10px] md:text-[11px] font-bold flex items-center gap-2 transition-all border-b-2 ${activeTab === 'chats' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
          >
            <MessageCircle className="w-4 h-4" /> <span className="hidden sm:inline">Live Support</span> Chats
            {chats.filter(c => c.status === 'pending').length > 0 && (
              <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.5 rounded-full">
                {chats.filter(c => c.status === 'pending').length}
              </span>
            )}
          </button>
          <button 
            onClick={() => { setActiveTab('tickets'); setShowMobileList(true); }}
            className={`px-4 md:px-6 py-4 text-[10px] md:text-[11px] font-bold flex items-center gap-2 transition-all border-b-2 ${activeTab === 'tickets' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
          >
            <LifeBuoy className="w-4 h-4" /> <span className="hidden sm:inline">Support</span> Tickets
            {tickets.filter(t => t.status === 'open').length > 0 && (
              <span className="bg-amber-500 text-white text-[9px] px-1.5 py-0.5 rounded-full">
                {tickets.filter(t => t.status === 'open').length}
              </span>
            )}
          </button>
          <button 
            onClick={() => { setActiveTab('calls'); setShowMobileList(true); }}
            className={`px-4 md:px-6 py-4 text-[10px] md:text-[11px] font-bold flex items-center gap-2 transition-all border-b-2 ${activeTab === 'calls' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
          >
            <Phone className="w-4 h-4" /> Calls
            {callRequests.filter(c => c.status === 'pending').length > 0 && (
              <span className="bg-green-500 text-white text-[9px] px-1.5 py-0.5 rounded-full">
                {callRequests.filter(c => c.status === 'pending').length}
              </span>
            )}
          </button>
        </div>
        <div className="hidden md:flex items-center gap-2 text-[10px] font-bold text-gray-400 pr-4">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          Support Console Active
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Sidebar */}
        <div className={`${showMobileList ? 'flex' : 'hidden'} md:flex w-full md:w-80 border-r border-gray-100 flex-col bg-gray-50/30`}>
          <div className="p-3 border-b border-gray-100 bg-white">
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input 
                  type="text" 
                  placeholder={`Search ${activeTab}...`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-gray-100 border-none rounded-xl text-[11px] focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              
              <div className="flex gap-1 overflow-x-auto no-scrollbar pb-1">
                {activeTab === 'chats' ? (
                  ['pending', 'my-active', 'closed'].map(f => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`flex-1 min-w-fit px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wider rounded-lg transition-all ${
                        filter === f 
                          ? 'bg-indigo-600 text-white shadow-md' 
                          : 'bg-white text-gray-500 hover:bg-gray-100 border border-gray-100'
                      }`}
                    >
                      {f.replace('-', ' ')}
                    </button>
                  ))
                ) : activeTab === 'tickets' ? (
                  ['open', 'resolved'].map(f => (
                    <button
                      key={f}
                      onClick={() => setTicketFilter(f)}
                      className={`flex-1 min-w-fit px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wider rounded-lg transition-all ${
                        ticketFilter === f 
                          ? 'bg-amber-600 text-white shadow-md' 
                          : 'bg-white text-gray-500 hover:bg-gray-100 border border-gray-100'
                      }`}
                    >
                      {f}
                    </button>
                  ))
                ) : (
                  ['pending', 'active'].map(f => (
                    <button
                      key={f}
                      onClick={() => setCallFilter(f)}
                      className={`flex-1 min-w-fit px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wider rounded-lg transition-all ${
                        callFilter === f 
                          ? 'bg-green-600 text-white shadow-md' 
                          : 'bg-white text-gray-500 hover:bg-gray-100 border border-gray-100'
                      }`}
                    >
                      {f}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5 no-scrollbar">
            {activeTab === 'chats' ? (
              filteredChats.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-40 text-gray-400 opacity-50">
                  <MessageCircle className="w-8 h-8 mb-2" />
                  <p className="text-xs">No chats found</p>
                </div>
              ) : (
                filteredChats.map(chat => (
                  <button
                    key={chat.id}
                    onClick={() => { 
                      setActiveChatId(chat.id); 
                      setActiveTicketId(null);
                      setShowMobileList(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl transition-all border ${
                      activeChatId === chat.id 
                        ? 'bg-white border-indigo-200 shadow-sm ring-1 ring-indigo-100' 
                        : 'bg-transparent border-transparent hover:bg-white hover:border-gray-200'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-0.5">
                      <span className={`text-[9px] font-bold ${chat.issueType === 'dispute' ? 'text-red-500' : 'text-indigo-500'}`}>
                        {chat.issueType === 'dispute' ? 'DISPUTE' : 'SUPPORT'}
                      </span>
                      <span className="text-[9px] text-gray-400">
                        {new Date(chat.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="font-bold text-gray-800 text-[11px] truncate">{chat.userName}</p>
                    <p className="text-[10px] text-gray-500 truncate mt-0.5">{chat.lastMessage || 'No messages yet'}</p>
                    
                    {chat.status === 'pending' && (
                      <div className="flex gap-1.5 mt-2">
                        <button 
                          onClick={(e) => { e.stopPropagation(); joinChat(chat.id); }}
                          className="flex-1 py-1.5 bg-indigo-600 text-white text-[9px] font-bold rounded-lg hover:bg-indigo-700 transition-colors uppercase"
                        >
                          Accept
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); rejectChat(chat.id); }}
                          className="flex-1 py-1.5 bg-red-50 text-red-600 text-[9px] font-bold rounded-lg hover:bg-red-100 transition-colors border border-red-100 uppercase"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </button>
                ))
              )
            ) : activeTab === 'tickets' ? (
              filteredTickets.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-40 text-gray-400 opacity-50">
                  <LifeBuoy className="w-8 h-8 mb-2" />
                  <p className="text-xs">No tickets found</p>
                </div>
              ) : (
                filteredTickets.map(ticket => (
                  <button
                    key={ticket.id}
                    onClick={() => { 
                      setActiveTicketId(ticket.id); 
                      setActiveChatId(null); 
                      setShowMobileList(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl transition-all border ${
                      activeTicketId === ticket.id 
                        ? 'bg-white border-amber-200 shadow-sm ring-1 ring-amber-100' 
                        : 'bg-transparent border-transparent hover:bg-white hover:border-gray-200'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-0.5">
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wider ${ticket.status === 'open' ? 'bg-amber-100 text-amber-600' : 'bg-green-100 text-green-600'}`}>
                        {ticket.status}
                      </span>
                      <span className="text-[9px] text-gray-400">
                        {new Date(ticket.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="font-bold text-gray-800 text-[11px] truncate">{ticket.subject}</p>
                    <p className="text-[10px] text-gray-500 truncate mt-0.5">From: {ticket.userName}</p>
                  </button>
                ))
              )
            ) : (
              (() => {
                const filteredCalls = callRequests.filter(call => {
                  const matchesSearch = (call.userName || '').toLowerCase().includes(search.toLowerCase()) || 
                                       (call.email || '').toLowerCase().includes(search.toLowerCase());
                  if (callFilter === 'pending') return call.status === 'pending' && matchesSearch;
                  if (callFilter === 'active') return (call.status === 'accepted' || call.status === 'active') && matchesSearch;
                  return matchesSearch;
                });

                return filteredCalls.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-40 text-gray-400 opacity-50">
                    <Phone className="w-8 h-8 mb-2" />
                    <p className="text-xs">No {callFilter} calls</p>
                  </div>
                ) : (
                  filteredCalls.map(call => (
                    <div
                      key={call.id}
                      className="w-full text-left p-2.5 rounded-xl transition-all border bg-white border-gray-100 shadow-sm"
                    >
                      <div className="flex justify-between items-start mb-0.5">
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wider ${call.status === 'pending' ? 'bg-green-100 text-green-600' : 'bg-indigo-100 text-indigo-600'}`}>
                          {call.status}
                        </span>
                        <span className="text-[9px] text-gray-400">
                          {new Date(call.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="font-bold text-gray-800 text-[11px] truncate">{call.userName}</p>
                      <p className="text-[9px] text-gray-500 truncate mt-0.5">{call.email}</p>
                      
                      <div className="flex gap-1.5 mt-2">
                        {call.status === 'pending' ? (
                          <>
                            <button 
                              onClick={() => handleAcceptCall(call.id)}
                              className="flex-1 py-1.5 bg-green-600 text-white text-[9px] font-bold rounded-lg hover:bg-green-700 transition-colors uppercase"
                            >
                              Accept
                            </button>
                            <button 
                              onClick={() => handleRejectCall(call.id)}
                              className="flex-1 py-1.5 bg-red-50 text-red-600 text-[9px] font-bold rounded-lg hover:bg-red-100 transition-colors border border-red-100 uppercase"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <button 
                            onClick={() => handleCompleteCall(call.id)}
                            className="flex-1 py-1.5 bg-indigo-600 text-white text-[9px] font-bold rounded-lg hover:bg-indigo-700 transition-colors uppercase"
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                );
              })()
            )}
          </div>
        </div>

        {/* Main Content Area */}
        <div className={`${!showMobileList ? 'flex' : 'hidden'} md:flex flex-1 flex-col bg-white w-full h-full`}>
          {activeTab === 'chats' && activeChatId && activeChat ? (
            <>
              <div className="p-2 md:p-3 border-b border-gray-100 flex items-center justify-between bg-white shrink-0">
                <div className="flex items-center gap-2 md:gap-3">
                  <button 
                    onClick={() => setShowMobileList(true)}
                    className="md:hidden p-1.5 hover:bg-gray-100 rounded-full transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4 text-gray-600" />
                  </button>
                  <div className={`w-7 h-7 md:w-9 md:h-9 rounded-full flex items-center justify-center ${activeChat.issueType === 'dispute' ? 'bg-red-100 text-red-600' : 'bg-indigo-100 text-indigo-600'}`}>
                    {activeChat.issueType === 'dispute' ? <ShieldAlert className="w-4 h-4 md:w-5 md:h-5" /> : <User className="w-4 h-4 md:w-5 md:h-5" />}
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-800 text-[11px] md:text-xs">{activeChat.userName}</h3>
                    <p className="text-[8px] md:text-[9px] text-gray-400">{activeChat.email}</p>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {activeChat.status === 'closed' ? (
                    <button 
                      onClick={() => reviveChat(activeChatId)}
                      className="px-2 md:px-2.5 py-1 text-indigo-600 border border-indigo-200 text-[8px] md:text-[9px] font-bold rounded-lg hover:bg-indigo-50 transition-colors flex items-center gap-1"
                      title="Reopen this chat"
                    >
                      <RefreshCcw className="w-3 h-3" /> <span className="hidden xs:inline">Revive Chat</span>
                    </button>
                  ) : (
                    <>
                      <button 
                        onClick={() => intimateUser(activeChatId)}
                        className="px-2 md:px-2.5 py-1 text-blue-600 border border-blue-200 text-[8px] md:text-[9px] font-bold rounded-lg hover:bg-blue-50 transition-colors flex items-center gap-1"
                        title="Send email notification to user"
                      >
                        <Mail className="w-3 h-3" /> <span className="hidden xs:inline">Intimate</span>
                      </button>
                      <button 
                        onClick={() => disjoinChat(activeChatId)}
                        className="px-2 md:px-2.5 py-1 text-orange-600 border border-orange-200 text-[8px] md:text-[9px] font-bold rounded-lg hover:bg-orange-50 transition-colors flex items-center gap-1"
                        title="Leave chat and delete your messages"
                      >
                        <LogOut className="w-3 h-3" /> <span className="hidden xs:inline">Disjoin</span>
                      </button>
                      <button 
                        onClick={() => closeChat(activeChatId)}
                        className="px-2 md:px-2.5 py-1 text-red-600 border border-red-200 text-[8px] md:text-[9px] font-bold rounded-lg hover:bg-red-50 transition-colors flex items-center gap-1"
                      >
                        <CheckSquare className="w-3 h-3" /> <span className="hidden xs:inline">Resolve</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-3 bg-gray-50/30 no-scrollbar">
                {messages.map((msg, idx) => (
                  <div 
                    key={msg.id || idx} 
                    className={`flex ${msg.type === 'agent' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`relative group max-w-[90%] md:max-w-[75%] rounded-xl p-2.5 shadow-sm ${
                      msg.type === 'agent' 
                        ? 'bg-indigo-600 text-white rounded-tr-none' 
                        : msg.type === 'system'
                          ? 'bg-gray-100 text-gray-500 text-[9px] uppercase tracking-widest font-bold text-center w-full rounded-lg py-1'
                          : 'bg-white text-gray-800 border border-gray-100 rounded-tl-none'
                    }`}>
                      {/* Delete button for teacher - only shows on hover */}
                      {msg.type === 'agent' && (
                        <button
                          onClick={() => deleteMessage(activeChatId, msg.id)}
                          className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-md hover:bg-red-600"
                          title="Delete message for everyone"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      )}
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
                            <div className="mb-2 rounded-lg overflow-hidden border border-gray-100 shadow-sm cursor-zoom-in" onClick={() => setZoomedImage(msg.fileUrl)}>
                              <img src={msg.fileUrl} alt="attachment" className="w-full h-auto max-h-48 object-cover hover:scale-105 transition-transform duration-500" />
                            </div>
                          )}
                          {msg.fileCategory === 'video' && (
                            <div className="mb-2 rounded-lg overflow-hidden border border-gray-100 shadow-sm bg-black">
                              <video src={msg.fileUrl} controls className="w-full max-h-48" />
                            </div>
                          )}
                          {msg.fileCategory === 'file' && (
                            <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 p-1.5 mb-2 bg-gray-50 rounded-lg border border-gray-200 text-indigo-600 hover:bg-indigo-50 transition-colors">
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span className="text-[10px] font-bold truncate">{msg.fileName || 'Download Attachment'}</span>
                            </a>
                          )}
                        </>
                      )}
                      <p className="text-[11px] leading-relaxed break-words">{msg.text}</p>
                      <span className={`text-[8px] mt-1 block opacity-60`}>
                        {msg.type === 'agent' && activeChat?.agentDisjoined ? (
                          <span className="flex items-center gap-1"><EyeOff className="w-2.5 h-2.5" />Hidden Agent</span>
                        ) : (
                          new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        )}
                      </span>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              <div className="p-2 md:p-3 border-t border-gray-100 bg-white shrink-0">
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileUpload} 
                  className="hidden" 
                />
                <form 
                  onSubmit={handleSendMessage} 
                  className="flex gap-2 items-end bg-gray-50 p-2 rounded-2xl border border-gray-100 focus-within:border-indigo-200 transition-all"
                >
                  <button 
                    type="button" 
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 text-gray-400 hover:text-indigo-600 transition-colors mb-0.5"
                    disabled={isUploading || activeChat.status === 'closed'}
                  >
                    {isUploading ? <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" /> : <Paperclip className="w-4 h-4" />}
                  </button>
                  <textarea 
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = 'auto';
                      e.target.style.height = e.target.scrollHeight + 'px';
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage(e);
                      }
                    }}
                    rows={1}
                    disabled={activeChat.status === 'closed'}
                    placeholder={activeChat.status === 'closed' ? "This chat is closed" : "Type a message..."}
                    className="flex-1 bg-transparent border-none focus:ring-0 text-[11px] py-2 px-1 resize-none min-h-[36px] max-h-32 custom-scrollbar"
                    style={{ height: 'auto' }}
                  />
                  <button 
                    type="submit"
                    disabled={!input.trim() || activeChat.status === 'closed'}
                    className="bg-indigo-600 text-white p-2.5 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-md shadow-indigo-100 mb-0.5"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </>
          ) : activeTab === 'tickets' && activeTicketId && activeTicket ? (
            <div className="flex-1 flex flex-col bg-white overflow-hidden">
              <div className="p-3 md:p-4 border-b border-gray-100 shrink-0">
                <div className="flex items-center gap-2 mb-3 md:hidden">
                  <button 
                    onClick={() => setShowMobileList(true)}
                    className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4 text-gray-600" />
                  </button>
                  <h3 className="font-bold text-gray-800 text-xs text-[10px]">Back to Tickets</h3>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-[11px] md:text-xs font-bold text-gray-800 truncate max-w-md">{activeTicket.subject}</h2>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[9px] text-gray-500 font-bold uppercase tracking-widest bg-gray-100 px-1.5 py-0.5 rounded-full">#{activeTicket.id.substring(0, 8)}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${activeTicket.status === 'open' ? 'bg-amber-100 text-amber-600' : 'bg-green-100 text-green-600'}`}>
                        {activeTicket.status}
                      </span>
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center gap-2.5 text-right">
                    <div>
                      <h4 className="font-bold text-gray-800 text-xs">{activeTicket.userName}</h4>
                      <p className="text-[9px] text-gray-400 font-medium">{activeTicket.email}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Ticket Message Thread */}
              <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-3 bg-gray-50/30 no-scrollbar">
                {ticketMessages.map((msg, idx) => (
                  <div 
                    key={msg.id || idx} 
                    className={`flex ${msg.type === 'agent' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[90%] md:max-w-[75%] rounded-xl p-3 shadow-sm ${
                      msg.type === 'agent' 
                        ? 'bg-indigo-600 text-white rounded-tr-none' 
                        : 'bg-white text-gray-800 border border-gray-100 rounded-tl-none'
                    }`}>
                      {msg.fileHash && (
                        <SupportFile 
                          fileHash={msg.fileHash} 
                          category={msg.fileCategory} 
                          fileName={msg.fileName} 
                          onZoom={setZoomedImage}
                        />
                      )}
                      <p className="text-[11px] leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>
                      <div className={`flex items-center gap-2 mt-1.5 opacity-60 text-[8px] font-bold uppercase ${msg.type === 'agent' ? 'justify-end' : 'justify-start'}`}>
                        <span>{msg.senderName}</span>
                        <span>•</span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>
                  </div>
                ))}
                {activeTicket.status === 'resolved' && (
                  <div className="flex flex-col items-center py-6 opacity-50">
                    <div className="w-10 h-10 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-2">
                      <CheckCircle className="w-5 h-5" />
                    </div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-green-600">Ticket Resolved</p>
                    <p className="text-[9px] text-gray-400 mt-1">Official Resolution: {activeTicket.response}</p>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {activeTicket.status === 'open' && (
                <div className="p-3 bg-white border-t border-gray-100 shrink-0">
                  <div className="max-w-4xl mx-auto space-y-3">
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleFileUpload} 
                      className="hidden" 
                    />
                    <div className="relative group">
                      <textarea 
                        value={ticketResponse}
                        onChange={(e) => setTicketResponse(e.target.value)}
                        placeholder="Type a reply or provide a final resolution..."
                        rows={2}
                        className="w-full p-3 bg-gray-50 border-none rounded-2xl text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all resize-none shadow-inner pr-10 custom-scrollbar"
                      />
                      <button 
                        type="button" 
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute right-3 top-3 p-1.5 text-gray-400 hover:text-indigo-600 transition-colors"
                        disabled={isUploading}
                      >
                        {isUploading ? <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" /> : <Paperclip className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button 
                        onClick={() => handleReplyToTicket(activeTicket.id)}
                        disabled={!ticketResponse.trim()}
                        className="flex-1 py-2 bg-white text-indigo-600 border border-indigo-600 rounded-lg text-[11px] font-bold hover:bg-indigo-50 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Send Reply
                      </button>
                      <button 
                        onClick={() => handleResolveTicket(activeTicket.id)}
                        disabled={!ticketResponse.trim()}
                        className="flex-1 py-2 bg-indigo-600 text-white border border-indigo-600 rounded-lg text-[11px] font-bold hover:bg-indigo-700 shadow-md shadow-indigo-100 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Resolve Ticket
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'calls' ? (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8 text-center bg-gray-50/20">
              <div className="w-16 h-16 bg-green-50 text-green-600 rounded-full flex items-center justify-center mb-3">
                <Phone className="w-8 h-8" />
              </div>
              <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Call Request Management</h3>
              <p className="max-w-xs mt-2 text-xs text-gray-500">
                Review and manage voice support requests from the sidebar. 
                Accepted calls will notify the student and allow them to initiate the call.
              </p>
            </div>
          ) : (
            <div className="hidden md:flex flex-1 flex-col items-center justify-center text-gray-400 p-8 text-center">
              <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-3">
                {activeTab === 'chats' ? <MessageCircle className="w-8 h-8" /> : <LifeBuoy className="w-8 h-8" />}
              </div>
              <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider">
                {activeTab === 'chats' ? 'Support Chat Console' : 'Ticket Management Console'}
              </h3>
              <p className="max-w-xs mt-2 text-xs">
                {activeTab === 'chats' 
                  ? 'Select a chat from the sidebar to start helping students.' 
                  : 'Select a ticket to review and provide an official response.'}
              </p>
            </div>
          )}
        </div>
      </div>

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
    </div>
  );
};

export default TeacherSupportDashboard;
