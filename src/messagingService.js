import { db } from './firebaseConfig';
import { ref, push, set, update, remove, onValue, off, get } from 'firebase/database';

const MESSAGES_PATH = 'messages';

export const sendMessage = async (connectionId, fromUserId, toUserId, content, type = 'text', metadata = {}) => {
  try {
    if (!toUserId || !fromUserId || !connectionId) {
      return { success: false, error: 'Missing required fields: toUserId, fromUserId, or connectionId' };
    }

    const messageId = push(ref(db, `${MESSAGES_PATH}/${connectionId}`)).key;
    const messageRef = ref(db, `${MESSAGES_PATH}/${connectionId}/${messageId}`);
    
    const messageData = {
      messageId,
      fromUserId,
      toUserId,
      content,
      type,
      metadata,
      timestamp: Date.now(),
      delivered: false,
      read: false
    };
    
    await set(messageRef, messageData);
    
    await update(ref(db, `connections/${connectionId}`), {
      lastMessageAt: Date.now(),
      lastMessagePreview: type === 'file' ? `📎 ${metadata.fileName}` : content
    });
    
    return { success: true, messageId, messageData };
  } catch (error) {
    console.error('Failed to send message:', error);
    return { success: false, error: error.message };
  }
};

export const listenToMessages = (connectionId, callback) => {
  const messagesRef = ref(db, `${MESSAGES_PATH}/${connectionId}`);
  
  const listener = onValue(messagesRef, (snapshot) => {
    const messages = snapshot.val() || {};
    const messagesList = Object.values(messages).sort((a, b) => a.timestamp - b.timestamp);
    callback(messagesList);
  });
  
  return () => off(messagesRef, listener);
};

export const markMessageAsRead = async (connectionId, messageId) => {
  try {
    const messageRef = ref(db, `${MESSAGES_PATH}/${connectionId}/${messageId}`);
    await update(messageRef, {
      read: true,
      readAt: Date.now()
    });
    
    return { success: true };
  } catch (error) {
    console.error('Failed to mark message as read:', error);
    return { success: false, error: error.message };
  }
};

export const markMessageAsDelivered = async (connectionId, messageId) => {
  try {
    const messageRef = ref(db, `${MESSAGES_PATH}/${connectionId}/${messageId}`);
    await update(messageRef, {
      delivered: true,
      deliveredAt: Date.now()
    });
    
    return { success: true };
  } catch (error) {
    console.error('Failed to mark message as delivered:', error);
    return { success: false, error: error.message };
  }
};

export const deleteMessage = async (connectionId, messageId) => {
  try {
    const messageRef = ref(db, `${MESSAGES_PATH}/${connectionId}/${messageId}`);
    await remove(messageRef);
    
    return { success: true };
  } catch (error) {
    console.error('Failed to delete message:', error);
    return { success: false, error: error.message };
  }
};

export const getMessages = async (connectionId, limit = 50) => {
  try {
    const messagesRef = ref(db, `${MESSAGES_PATH}/${connectionId}`);
    const snapshot = await get(messagesRef);
    
    if (snapshot.exists()) {
      const messages = Object.values(snapshot.val());
      return {
        success: true,
        messages: messages.slice(-limit).sort((a, b) => a.timestamp - b.timestamp)
      };
    }
    
    return { success: true, messages: [] };
  } catch (error) {
    console.error('Failed to get messages:', error);
    return { success: false, error: error.message, messages: [] };
  }
};

export const createFileTransferRequest = async (connectionId, fromUserId, toUserId, fileData) => {
  try {
    const transferId = push(ref(db, 'fileTransfers')).key;
    const transferRef = ref(db, `fileTransfers/${transferId}`);
    
    await set(transferRef, {
      transferId,
      connectionId,
      fromUserId,
      toUserId,
      fileName: fileData.name,
      fileSize: fileData.size,
      fileType: fileData.type,
      status: 'pending',
      progress: 0,
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000
    });
    
    return { success: true, transferId };
  } catch (error) {
    console.error('Failed to create file transfer:', error);
    return { success: false, error: error.message };
  }
};

export const updateFileTransferProgress = async (transferId, progress, status = 'transferring') => {
  try {
    const transferRef = ref(db, `fileTransfers/${transferId}`);
    await update(transferRef, {
      progress,
      status,
      lastUpdated: Date.now()
    });
    
    return { success: true };
  } catch (error) {
    console.error('Failed to update file transfer:', error);
    return { success: false, error: error.message };
  }
};

export const listenToFileTransfers = (connectionId, callback) => {
  const transfersRef = ref(db, 'fileTransfers');
  
  const listener = onValue(transfersRef, (snapshot) => {
    const allTransfers = snapshot.val() || {};
    const connectionTransfers = Object.values(allTransfers).filter(
      t => t && t.connectionId === connectionId
    );
    
    callback(connectionTransfers);
  });
  
  return () => off(transfersRef, listener);
};
