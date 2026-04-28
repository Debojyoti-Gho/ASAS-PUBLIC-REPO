import React, { useState, useEffect, useRef } from 'react';
import { MessageCircle, Clock, User, AlertCircle, CheckCircle, Trash2, AlertTriangle } from 'lucide-react';
import { ref, onValue, update, remove } from 'firebase/database';
import { auth, db } from '../firebaseConfig';

const MessageCentre = ({ onUnreadCountChange }) => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [swipingMessage, setSwipingMessage] = useState(null);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
  
  const swipeStartXRef = useRef(0);

  useEffect(() => {
    if (!auth.currentUser) return;

    const messagesRef = ref(db, `messages/${auth.currentUser.uid}`);
    const unsubscribe = onValue(messagesRef, async (snapshot) => {
      if (snapshot.exists()) {
        const messagesData = snapshot.val();
        let messagesArray = Object.entries(messagesData).map(([id, message]) => ({
          ...message,
          id
        })).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        // Limit to maximum 5 messages - delete oldest ones if exceeded
        if (messagesArray.length > 5) {
          const messagesToDelete = messagesArray.slice(5); // Get messages beyond the 5th (oldest)
          const deletePromises = messagesToDelete.map(async (message) => {
            const messageRef = ref(db, `messages/${auth.currentUser.uid}/${message.id}`);
            await remove(messageRef);
          });
          await Promise.all(deletePromises);

          // Update the array to only include the 5 most recent messages
          messagesArray = messagesArray.slice(0, 5);
        }

        setMessages(messagesArray);

        // Calculate unread count and notify parent
        const unreadCount = messagesArray.filter(msg => !msg.read).length;
        if (onUnreadCountChange) {
          onUnreadCountChange(unreadCount);
        }
      } else {
        setMessages([]);
        if (onUnreadCountChange) {
          onUnreadCountChange(0);
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [onUnreadCountChange]);

  const markAsRead = async (messageId) => {
    if (!auth.currentUser) return;

    try {
      const messageRef = ref(db, `messages/${auth.currentUser.uid}/${messageId}`);
      await update(messageRef, { read: true });
      
      // Optimistically update local state
      setMessages(prevMessages =>
        prevMessages.map(msg =>
          msg.id === messageId ? { ...msg, read: true } : msg
        )
      );
      
      // Recalculate and notify parent of new unread count
      setMessages(prevMessages => {
        const newUnreadCount = prevMessages.filter(msg => !msg.read).length;
        if (onUnreadCountChange) {
          onUnreadCountChange(newUnreadCount);
        }
        return prevMessages;
      });
    } catch (error) {
      console.error('Error marking message as read:', error);
    }
  };

  const deleteMessage = async (message) => {
    if (!auth.currentUser || !message) return;

    const messageId = message.id;

    // Optimistically update local state and notify parent
    setMessages(prevMessages => {
      const newMessages = prevMessages.filter(msg => msg.id !== messageId);
      const newUnreadCount = newMessages.filter(msg => !msg.read).length;
      if (onUnreadCountChange) {
        onUnreadCountChange(newUnreadCount);
      }
      return newMessages;
    });
    setShowDeleteConfirm(null);

    try {
      // 1. Delete the private message
      const messageRef = ref(db, `messages/${auth.currentUser.uid}/${messageId}`);
      await remove(messageRef);

      // 2. If it's a linked login screen notification (specific to this student), delete it too
      if (message.publicNotificationId && !message.isPublicBroadcast) {
        const publicRef = ref(db, `publicNotifications/${message.publicNotificationId}`);
        await remove(publicRef);
      }
    } catch (error) {
      console.error('Error deleting message:', error);
      // If delete failed, the onValue listener will update the state and unread count
    }
  };

  // Swipe handling functions
  const handleStart = (e, messageId, isTouch = true) => {
    const clientX = isTouch ? e.touches[0].clientX : e.clientX;
    swipeStartXRef.current = clientX;
    setSwipingMessage(messageId);
    setSwipeOffset(0);
  };

  const handleMove = (e, isTouch = true) => {
    if (!swipingMessage) return;

    try {
      const clientX = isTouch ? e.touches[0].clientX : e.clientX;
      const deltaX = clientX - swipeStartXRef.current;
      const maxSwipe = 100; // Maximum swipe distance

      if (deltaX > 0) { // Only allow right swipe
        setSwipeOffset(Math.min(deltaX, maxSwipe));
      }
    } catch (error) {
      console.error('Error in handleMove:', error);
    }
  };

  const handleEnd = () => {
    try {
      if (!swipingMessage) return;

      const threshold = 50; // Minimum swipe distance to trigger delete

      if (swipeOffset > threshold) {
        setShowDeleteConfirm(messages.find(m => m.id === swipingMessage));
      }

      setSwipingMessage(null);
      setSwipeOffset(0);
      swipeStartXRef.current = 0;
    } catch (error) {
      console.error('Error in handleEnd:', error);
    }
  };

  const handleTouchStart = (e, messageId) => handleStart(e, messageId, true);
  const handleTouchMove = (e) => handleMove(e, true);
  const handleTouchEnd = () => handleEnd();

  const handleMouseDown = (e, messageId) => handleStart(e, messageId, false);
  const handleMouseMove = (e) => handleMove(e, false);
  const handleMouseUp = () => handleEnd();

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

  const unreadCount = messages.filter(msg => !msg.read).length;

  if (loading) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex items-center justify-center h-32">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
            <p className="text-sm text-gray-500">Loading messages...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-bold text-gray-800 text-lg flex items-center">
          <MessageCircle size={20} className="mr-2 text-indigo-600" />
          Message Centre
        </h3>
      </div>

      {messages.length === 0 ? (
        <div className="text-center py-12">
          <MessageCircle size={48} className="text-gray-300 mx-auto mb-4" />
          <h4 className="text-lg font-semibold text-gray-900 mb-2">No messages yet</h4>
          <p className="text-gray-500 text-sm">Messages from your teachers will appear here</p>
        </div>
      ) : (
        <div className="space-y-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className="relative overflow-hidden rounded-xl"
              onTouchStart={(e) => handleTouchStart(e, message.id)}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onMouseDown={(e) => handleMouseDown(e, message.id)}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
            >
              {/* Delete action background */}
              <div className="absolute left-0 top-0 bottom-0 w-20 bg-red-500 flex items-center justify-center cursor-pointer" onClick={() => setShowDeleteConfirm(message)}>
                <Trash2 className="w-5 h-5 text-white" />
              </div>

              {/* Message content */}
              <div
                className={`p-4 border cursor-pointer transition-all hover:shadow-md ${
                  !message.read
                    ? 'bg-indigo-50 border-indigo-200 hover:bg-indigo-100'
                    : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                }`}
                style={{
                  transform: swipingMessage === message.id ? `translateX(${swipeOffset}px)` : 'translateX(0)',
                  transition: swipingMessage === message.id ? 'none' : 'transform 0.3s ease-out'
                }}
                onClick={() => {
                  if (swipeOffset === 0) { // Only open if not swiping
                    setSelectedMessage(message);
                    if (!message.read) {
                      markAsRead(message.id);
                    }
                  }
                }}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <User size={16} className="text-gray-400" />
                      <span className="text-sm font-medium text-gray-900">{message.senderName}</span>
                      {!message.read && (
                        <div className="w-2 h-2 bg-indigo-500 rounded-full"></div>
                      )}
                    </div>
                    <h4 className="font-semibold text-gray-900 mb-1">{message.title}</h4>
                    <p className="text-sm text-gray-600 line-clamp-2">{message.content}</p>
                    <div className="flex items-center mt-2 text-xs text-gray-500">
                      <Clock size={12} className="mr-1" />
                      {formatTime(message.timestamp)}
                      {message.priority === 'high' && (
                        <span className="ml-2 flex items-center text-red-600">
                          <AlertCircle size={12} className="mr-1" />
                          High Priority
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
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
              Are you sure you want to delete this message? It will be permanently removed from your inbox.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => deleteMessage(showDeleteConfirm)}
                className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors flex items-center justify-center space-x-2"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
              <button
                onClick={() => setShowDeleteConfirm(null)}
                className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Message Detail Modal */}
      {selectedMessage && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[80vh] overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-900">{selectedMessage.title}</h2>
                <button
                  onClick={() => setSelectedMessage(null)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <AlertCircle size={20} className="text-gray-400" />
                </button>
              </div>
              <div className="flex items-center space-x-4 mt-4">
                <div className="flex items-center space-x-2">
                  <User size={16} className="text-gray-400" />
                  <span className="text-sm font-medium text-gray-700">{selectedMessage.senderName}</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Clock size={16} className="text-gray-400" />
                  <span className="text-sm text-gray-500">{new Date(selectedMessage.timestamp).toLocaleString()}</span>
                </div>
                {selectedMessage.priority === 'high' && (
                  <span className="flex items-center text-red-600 text-sm font-medium">
                    <AlertCircle size={14} className="mr-1" />
                    High Priority
                  </span>
                )}
              </div>
            </div>
            <div className="p-6 overflow-y-auto max-h-96">
              <p className="text-gray-700 whitespace-pre-wrap">{selectedMessage.content}</p>
            </div>
            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <button
                onClick={() => setSelectedMessage(null)}
                className="w-full bg-indigo-600 text-white py-2 px-4 rounded-lg hover:bg-indigo-700 transition-colors font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MessageCentre;