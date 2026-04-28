import { db } from './firebaseConfig';
import { ref, set, update, remove, onValue, off, get, push } from 'firebase/database';

const CONNECTIONS_PATH = 'connections';
const REQUESTS_PATH = 'connectionRequests';

export const sendConnectionRequest = async (fromUserId, toUserId, fromUserData) => {
  try {
    const requestId = push(ref(db, REQUESTS_PATH)).key;
    const requestRef = ref(db, `${REQUESTS_PATH}/${requestId}`);
    
    await set(requestRef, {
      requestId,
      fromUserId,
      toUserId,
      fromUserData: {
        userId: fromUserId,
        fullName: fromUserData.fullName || 'Unknown',
        email: fromUserData.email || '',
        department: fromUserData.department || '',
        profilePicture: fromUserData.profilePicture || '',
        userType: fromUserData.userType || 'student'
      },
      status: 'pending',
      createdAt: Date.now(),
      expiresAt: Date.now() + 5 * 60 * 1000
    });
    
    return { success: true, requestId };
  } catch (error) {
    console.error('Failed to send connection request:', error);
    return { success: false, error: error.message };
  }
};

export const acceptConnectionRequest = async (requestId, fromUserId, toUserId, fromUserData) => {
  try {
    const connectionId = `${fromUserId}_${toUserId}_${Date.now()}`;
    
    const requestRef = ref(db, `${REQUESTS_PATH}/${requestId}`);
    await update(requestRef, {
      status: 'accepted',
      acceptedAt: Date.now()
    });
    
    const connectionRef = ref(db, `${CONNECTIONS_PATH}/${connectionId}`);
    await set(connectionRef, {
      connectionId,
      user1: fromUserId,
      user2: toUserId,
      user1Data: fromUserData || {},
      createdAt: Date.now(),
      lastMessageAt: null,
      status: 'connected',
      bluetoothConnected: false,
      bluetoothDevice: null
    });
    
    return { success: true, connectionId };
  } catch (error) {
    console.error('Failed to accept connection request:', error);
    return { success: false, error: error.message };
  }
};

export const rejectConnectionRequest = async (requestId) => {
  try {
    const requestRef = ref(db, `${REQUESTS_PATH}/${requestId}`);
    await update(requestRef, {
      status: 'rejected',
      rejectedAt: Date.now()
    });
    
    return { success: true };
  } catch (error) {
    console.error('Failed to reject connection request:', error);
    return { success: false, error: error.message };
  }
};

export const listenToConnectionRequests = (userId, callback) => {
  const requestsRef = ref(db, REQUESTS_PATH);
  
  const listener = onValue(requestsRef, (snapshot) => {
    const allRequests = snapshot.val() || {};
    const now = Date.now();
    const userRequests = Object.values(allRequests).filter(req => {
      if (!req || req.toUserId !== userId || req.status !== 'pending') return false;
      if (req.expiresAt && now > req.expiresAt) return false;
      return true;
    });
    
    callback(userRequests);
  });
  
  return () => off(requestsRef, listener);
};

export const listenToConnections = (userId, callback) => {
  const connectionsRef = ref(db, CONNECTIONS_PATH);
  
  const listener = onValue(connectionsRef, (snapshot) => {
    const allConnections = snapshot.val() || {};
    const userConnections = Object.values(allConnections).filter(
      conn => conn && (conn.user1 === userId || conn.user2 === userId)
    );
    
    callback(userConnections);
  });
  
  return () => off(connectionsRef, listener);
};

export const updateConnectionBluetooth = async (connectionId, bluetoothData) => {
  try {
    const connectionRef = ref(db, `${CONNECTIONS_PATH}/${connectionId}`);
    await update(connectionRef, {
      bluetoothConnected: bluetoothData.connected,
      bluetoothDevice: bluetoothData.deviceInfo || null,
      bluetoothConnectedAt: bluetoothData.connected ? Date.now() : null
    });
    
    return { success: true };
  } catch (error) {
    console.error('Failed to update connection Bluetooth:', error);
    return { success: false, error: error.message };
  }
};

export const getConnection = async (connectionId) => {
  try {
    const connectionRef = ref(db, `${CONNECTIONS_PATH}/${connectionId}`);
    const snapshot = await get(connectionRef);
    
    if (snapshot.exists()) {
      return { success: true, data: snapshot.val() };
    }
    
    return { success: false, error: 'Connection not found' };
  } catch (error) {
    console.error('Failed to get connection:', error);
    return { success: false, error: error.message };
  }
};

export const removeConnection = async (connectionId) => {
  try {
    const connectionRef = ref(db, `${CONNECTIONS_PATH}/${connectionId}`);
    await remove(connectionRef);
    
    return { success: true };
  } catch (error) {
    console.error('Failed to remove connection:', error);
    return { success: false, error: error.message };
  }
};
