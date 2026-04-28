import { ref, push, get } from 'firebase/database';
import { db } from './firebaseConfig';

export const recordLoginActivity = async (studentUid) => {
  try {
    const activityRef = ref(db, `activityLogs/${studentUid}`);
    
    const loginData = {
      type: 'login',
      action: 'login',
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      deviceInfo: getDeviceInfo(),
      ipAddress: await getClientIp(),
      userAgent: navigator.userAgent,
      screenResolution: `${window.innerWidth}x${window.innerHeight}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    };

    await push(activityRef, loginData);
    return { success: true, message: 'Login activity recorded' };
  } catch (error) {
    console.error('Error recording login activity:', error);
    return { success: false, message: error.message };
  }
};

export const recordBiometricAuthentication = async (studentUid, biometricType, success, confidence) => {
  try {
    const biometricRef = ref(db, `biometricAuth/${studentUid}`);
    
    const biometricData = {
      type: biometricType,
      method: biometricType,
      success: success,
      confidence: confidence || 0,
      accuracy: confidence || 0,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      deviceInfo: getDeviceInfo()
    };

    const newBioRef = await push(biometricRef, biometricData);
    return { 
      success: true, 
      message: 'Biometric record saved',
      recordId: newBioRef.key 
    };
  } catch (error) {
    console.error('Error recording biometric authentication:', error);
    return { success: false, message: error.message };
  }
};

export const recordDeviceFingerprint = async (studentUid, deviceId) => {
  try {
    const deviceRef = ref(db, `deviceFingerprints/${studentUid}`);
    
    const fingerprintData = {
      deviceId: deviceId,
      ipAddress: await getClientIp(),
      userAgent: navigator.userAgent,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      screenResolution: `${window.innerWidth}x${window.innerHeight}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      platform: navigator.platform,
      language: navigator.language,
      cookieEnabled: navigator.cookieEnabled,
      doNotTrack: navigator.doNotTrack
    };

    const newDeviceRef = await push(deviceRef, fingerprintData);
    return { 
      success: true, 
      message: 'Device fingerprint recorded',
      recordId: newDeviceRef.key 
    };
  } catch (error) {
    console.error('Error recording device fingerprint:', error);
    return { success: false, message: error.message };
  }
};

export const recordLocationData = async (studentUid, latitude, longitude, accuracy) => {
  try {
    const locationRef = ref(db, `studentLocations/${studentUid}`);
    
    const locationData = {
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      accuracy: parseFloat(accuracy) || 0,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      method: 'geolocation'
    };

    const newLocRef = await push(locationRef, locationData);
    return { 
      success: true, 
      message: 'Location recorded',
      recordId: newLocRef.key 
    };
  } catch (error) {
    console.error('Error recording location data:', error);
    return { success: false, message: error.message };
  }
};

export const recordOnlineStatus = async (studentUid, isOnline, platform) => {
  try {
    const onlineRef = ref(db, `userOnlineStatus/${studentUid}`);
    
    const statusData = {
      isOnline: isOnline,
      status: isOnline ? 'online' : 'offline',
      platform: platform || 'web',
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      deviceInfo: getDeviceInfo()
    };

    const newStatusRef = await push(onlineRef, statusData);
    return { 
      success: true, 
      message: 'Online status recorded',
      recordId: newStatusRef.key 
    };
  } catch (error) {
    console.error('Error recording online status:', error);
    return { success: false, message: error.message };
  }
};

export const recordAttendanceActivity = async (studentUid, periodData, status) => {
  try {
    const auditLogRef = ref(db, `attendanceAuditLogs/${studentUid}`);
    
    const attendanceData = {
      periodId: periodData.id,
      date: periodData.date,
      subject: periodData.subject,
      time: periodData.time,
      teacherName: periodData.teacherName,
      status: status,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      markedAt: new Date().toISOString(),
      deviceInfo: getDeviceInfo(),
      location: 'unknown'
    };

    const newAuditLogRef = await push(auditLogRef, attendanceData);
    return { 
      success: true, 
      message: 'Attendance recorded',
      recordId: newAuditLogRef.key 
    };
  } catch (error) {
    console.error('Error recording attendance:', error);
    return { success: false, message: error.message };
  }
};

export const recordEntryExitLog = async (studentUid, entryType, location, biometricUsed) => {
  try {
    const entryExitRef = ref(db, `entryExitLogs/${studentUid}`);
    
    const entryExitData = {
      type: entryType,
      location: location || 'Main Gate',
      biometric: biometricUsed || false,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      deviceInfo: getDeviceInfo(),
      gateSystem: 'RFID/Biometric'
    };

    const newEntryExitRef = await push(entryExitRef, entryExitData);
    return { 
      success: true, 
      message: 'Entry/Exit recorded',
      recordId: newEntryExitRef.key 
    };
  } catch (error) {
    console.error('Error recording entry/exit:', error);
    return { success: false, message: error.message };
  }
};

export const recordTimesheetActivity = async (studentUid, activity, location, verified) => {
  try {
    const timesheetRef = ref(db, `timesheets/${studentUid}`);
    
    const timesheetData = {
      activity: activity || 'Check-in',
      location: location || 'Campus',
      verified: verified || false,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      deviceInfo: getDeviceInfo()
    };

    const newTimesheetRef = await push(timesheetRef, timesheetData);
    return { 
      success: true, 
      message: 'Timesheet entry recorded',
      recordId: newTimesheetRef.key 
    };
  } catch (error) {
    console.error('Error recording timesheet:', error);
    return { success: false, message: error.message };
  }
};

export const recordVideoEvidence = async (studentUid, videoUrl, location, duration, processedMetadata) => {
  try {
    const videoRef = ref(db, `videoEvidence/${studentUid}`);
    
    const videoData = {
      url: videoUrl,
      location: location || 'Classroom',
      duration: parseFloat(duration) || 0,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      processed: processedMetadata ? true : false,
      metadata: processedMetadata || null,
      mimeType: 'video/webm'
    };

    const newVideoRef = await push(videoRef, videoData);
    return { 
      success: true, 
      message: 'Video evidence recorded',
      recordId: newVideoRef.key 
    };
  } catch (error) {
    console.error('Error recording video evidence:', error);
    return { success: false, message: error.message };
  }
};

export const recordBluetoothBeaconDetection = async (studentUid, beaconId, majorId, minorId, distance, rssi) => {
  try {
    const beaconRef = ref(db, `bluetoothBeacons/${studentUid}`);
    
    const beaconData = {
      beaconId: beaconId,
      majorId: majorId,
      minorId: minorId,
      distance: parseFloat(distance) || 0,
      rssi: parseInt(rssi) || 0,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      location: 'Classroom'
    };

    const newBeaconRef = await push(beaconRef, beaconData);
    return { 
      success: true, 
      message: 'Beacon detection recorded',
      recordId: newBeaconRef.key 
    };
  } catch (error) {
    console.error('Error recording beacon detection:', error);
    return { success: false, message: error.message };
  }
};

export const startContinuousLocationTracking = async (studentUid) => {
  if (!navigator.geolocation) {
    console.warn('Geolocation not available');
    return { success: false, message: 'Geolocation not available' };
  }

  const watchId = navigator.geolocation.watchPosition(
    async (position) => {
      const { latitude, longitude, accuracy } = position.coords;
      await recordLocationData(studentUid, latitude, longitude, accuracy);
    },
    (error) => {
      console.error('Geolocation error:', error);
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0
    }
  );

  return { 
    success: true, 
    message: 'Location tracking started',
    watchId 
  };
};

export const stopLocationTracking = (watchId) => {
  if (watchId) {
    navigator.geolocation.clearWatch(watchId);
    return { success: true, message: 'Location tracking stopped' };
  }
  return { success: false, message: 'Invalid watch ID' };
};

export const recordPageVisit = async (studentUid, pageName, duration) => {
  try {
    const pageVisitRef = ref(db, `pageVisits/${studentUid}`);
    
    const visitData = {
      page: pageName,
      duration: parseInt(duration) || 0,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      referrer: document.referrer
    };

    const newVisitRef = await push(pageVisitRef, visitData);
    return { 
      success: true, 
      message: 'Page visit recorded',
      recordId: newVisitRef.key 
    };
  } catch (error) {
    console.error('Error recording page visit:', error);
    return { success: false, message: error.message };
  }
};

export const recordSystemActivity = async (studentUid, activityType, details) => {
  try {
    const systemActivityRef = ref(db, `systemActivity/${studentUid}`);
    
    const activityData = {
      type: activityType,
      details: details,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      deviceInfo: getDeviceInfo(),
      userAgent: navigator.userAgent
    };

    const newActivityRef = await push(systemActivityRef, activityData);
    return { 
      success: true, 
      message: 'System activity recorded',
      recordId: newActivityRef.key 
    };
  } catch (error) {
    console.error('Error recording system activity:', error);
    return { success: false, message: error.message };
  }
};

const getDeviceInfo = () => {
  try {
    return {
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      language: navigator.language,
      cookieEnabled: navigator.cookieEnabled,
      onLine: navigator.onLine,
      screenWidth: window.innerWidth,
      screenHeight: window.innerHeight,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    return { error: 'Could not gather device info' };
  }
};

const getClientIp = async () => {
  try {
    const response = await fetch('https://api.ipify.org?format=json');
    const data = await response.json();
    return data.ip;
  } catch (error) {
    console.warn('Could not fetch IP address:', error);
    return 'unknown';
  }
};

export const getStudentEvidenceSummary = async (studentUid, periodDate) => {
  try {
    const dateString = new Date(periodDate).toISOString().split('T')[0];
    const startOfDay = new Date(`${dateString}T00:00:00`).getTime();
    const endOfDay = new Date(`${dateString}T23:59:59`).getTime();

    const summary = {
      loginRecords: 0,
      biometricRecords: 0,
      locationRecords: 0,
      onlineStatusRecords: 0,
      attendanceRecords: 0,
      entryExitRecords: 0,
      timesheetRecords: 0,
      videoRecords: 0,
      deviceRecords: 0,
      beaconRecords: 0,
      pageVisitRecords: 0,
      systemActivityRecords: 0,
      totalRecords: 0,
      lastActivity: null
    };

    const checkCollection = async (path) => {
      const ref_path = ref(db, path);
      const snapshot = await get(ref_path);
      if (snapshot.exists()) {
        const data = snapshot.val();
        const records = Object.values(data).filter(record => {
          const timestamp = record.timestamp || record.createdAt;
          const ts = typeof timestamp === 'string' ? new Date(timestamp).getTime() : timestamp;
          return ts >= startOfDay && ts <= endOfDay;
        });
        return records.length;
      }
      return 0;
    };

    summary.loginRecords = await checkCollection(`activityLogs/${studentUid}`);
    summary.biometricRecords = await checkCollection(`biometricAuth/${studentUid}`);
    summary.locationRecords = await checkCollection(`studentLocations/${studentUid}`);
    summary.onlineStatusRecords = await checkCollection(`userOnlineStatus/${studentUid}`);
    summary.attendanceRecords = await checkCollection(`attendance/${studentUid}`);
    summary.entryExitRecords = await checkCollection(`entryExitLogs/${studentUid}`);
    summary.timesheetRecords = await checkCollection(`timesheets/${studentUid}`);
    summary.videoRecords = await checkCollection(`videoEvidence/${studentUid}`);
    summary.deviceRecords = await checkCollection(`deviceFingerprints/${studentUid}`);
    summary.beaconRecords = await checkCollection(`bluetoothBeacons/${studentUid}`);
    summary.pageVisitRecords = await checkCollection(`pageVisits/${studentUid}`);
    summary.systemActivityRecords = await checkCollection(`systemActivity/${studentUid}`);

    summary.totalRecords = 
      summary.loginRecords + 
      summary.biometricRecords + 
      summary.locationRecords + 
      summary.onlineStatusRecords + 
      summary.attendanceRecords + 
      summary.entryExitRecords + 
      summary.timesheetRecords + 
      summary.videoRecords + 
      summary.deviceRecords +
      summary.beaconRecords +
      summary.pageVisitRecords +
      summary.systemActivityRecords;

    return { success: true, summary };
  } catch (error) {
    console.error('Error getting evidence summary:', error);
    return { success: false, message: error.message };
  }
};
