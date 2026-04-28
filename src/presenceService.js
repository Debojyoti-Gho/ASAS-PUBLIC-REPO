import { db } from './firebaseConfig';
import { ref, set, remove, onValue, off, get } from 'firebase/database';

const PRESENCE_TIMEOUT = 15000;
const PRESENCE_PATH = 'devicePresence';
const MAX_DISTANCE = 50; // Increased range for navigation
const FACE_TO_FACE_RANGE = 50; // Increased range for navigation

let currentSessionId = null;
let presenceUpdater = null;
let presenceListener = null;
let currentUserData = null;
let currentPosition = { latitude: 0, longitude: 0, accuracy: 100 };

export const initPresence = async (userId, userType, onDiscoveryUpdate) => {
  currentSessionId = `${userId}_${Date.now()}`;
  
  try {
    const userRef = ref(db, `users/${userId}`);
    const snapshot = await get(userRef);
    if (snapshot.exists()) {
      currentUserData = snapshot.val();
    }
  } catch (error) {
    console.warn('Failed to fetch user data:', error);
  }
  
  const presenceRef = ref(db, `${PRESENCE_PATH}/${currentSessionId}`);
  
  const updatePresence = async () => {
    try {
      await getDeviceLocation();
      
      const presenceData = {
        userId,
        userType,
        fullName: currentUserData?.fullName || 'Unknown',
        email: currentUserData?.email || '',
        department: currentUserData?.department || '',
        semester: currentUserData?.semester || '',
        section: currentUserData?.section || '',
        profilePicture: currentUserData?.profilePicture || '',
        latitude: currentPosition.latitude,
        longitude: currentPosition.longitude,
        accuracy: currentPosition.accuracy,
        timestamp: Date.now(),
        sessionId: currentSessionId,
        userAgent: navigator.userAgent.substring(0, 100)
      };
      
      await set(presenceRef, presenceData);
    } catch (error) {
      console.warn('Failed to update presence:', error);
    }
  };
  
  await updatePresence();
  
  presenceUpdater = setInterval(updatePresence, 3000);
  
  const presencePath = ref(db, PRESENCE_PATH);
  
  const handleDiscovery = (snapshot) => {
    const allDevices = snapshot.val();
    
    if (!allDevices) {
      onDiscoveryUpdate([]);
      return;
    }
    
    const discoveredDevices = [];
    
    Object.entries(allDevices).forEach(([sessionId, deviceData]) => {
      if (sessionId === currentSessionId) return;
      if (!deviceData || !deviceData.timestamp) return;
      if (deviceData.userId === userId) return;
      
      const now = Date.now();
      if (now - deviceData.timestamp > PRESENCE_TIMEOUT) return;
      
      const distance = calculateDistance(deviceData);
      
      if (distance <= FACE_TO_FACE_RANGE) {
        discoveredDevices.push({
          sessionId,
          userId: deviceData.userId,
          userType: deviceData.userType,
          fullName: deviceData.fullName || 'Unknown',
          email: deviceData.email || '',
          department: deviceData.department || '',
          semester: deviceData.semester || '',
          section: deviceData.section || '',
          profilePicture: deviceData.profilePicture || '',
          distance,
          latitude: deviceData.latitude,
          longitude: deviceData.longitude,
          accuracy: deviceData.accuracy,
          timestamp: deviceData.timestamp,
          angle: calculateAngle(deviceData)
        });
      }
    });
    
    discoveredDevices.sort((a, b) => a.distance - b.distance);
    onDiscoveryUpdate(discoveredDevices);
  };
  
  presenceListener = onValue(presencePath, handleDiscovery, (error) => {
    console.error('Presence listener error:', error);
  });
};

export const stopPresence = () => {
  if (presenceUpdater) {
    clearInterval(presenceUpdater);
    presenceUpdater = null;
  }
  
  if (presenceListener && currentSessionId) {
    off(ref(db, PRESENCE_PATH), presenceListener);
    presenceListener = null;
  }
  
  if (currentSessionId) {
    const sessionRef = ref(db, `${PRESENCE_PATH}/${currentSessionId}`);
    remove(sessionRef).catch(error => {
      console.warn('Failed to remove presence:', error);
    });
    currentSessionId = null;
  }
  
  currentUserData = null;
};

const getDeviceLocation = () => {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve();
      return;
    }
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        currentPosition = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        };
        resolve();
      },
      () => {
        currentPosition = {
          latitude: 0,
          longitude: 0,
          accuracy: 100
        };
        resolve();
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 10000 }
    );
  });
};

const calculateDistance = (otherDevice) => {
  const toRad = (deg) => deg * (Math.PI / 180);
  const R = 6371000;
  
  const lat1 = currentPosition.latitude;
  const lon1 = currentPosition.longitude;
  const lat2 = otherDevice.latitude || 0;
  const lon2 = otherDevice.longitude || 0;
  
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;
  
  return Math.min(distance, MAX_DISTANCE);
};

const calculateAngle = (otherDevice) => {
  const lat1 = currentPosition.latitude * Math.PI / 180;
  const lat2 = otherDevice.latitude * Math.PI / 180;
  const dLon = (otherDevice.longitude - currentPosition.longitude) * Math.PI / 180;
  
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  
  let angle = Math.atan2(y, x) * 180 / Math.PI;
  return (angle + 360) % 360;
};

export const getCurrentSession = () => currentSessionId;
export const getCurrentUserData = () => currentUserData;
export const getCurrentPosition = () => currentPosition;
