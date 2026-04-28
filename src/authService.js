import { auth, db } from './firebaseConfig';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { ref, set, get, update } from 'firebase/database';
import { sendOTP } from './emailService';

export const googleProvider = new GoogleAuthProvider();

// Google Login
export const loginWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { success: true, user: result.user };
  } catch (error) {
    console.error('Google Login Error:', error);
    return { success: false, message: error.message };
  }
};

// Check if Google login is enabled for a user
export const checkGoogleLoginEnabled = async (uid, userType) => {
  try {
    const path = userType === 'teacher' ? `teachers/${uid}` : `users/${uid}`;
    const userRef = ref(db, path);
    const snapshot = await get(userRef);
    if (snapshot.exists()) {
      const userData = snapshot.val();
      return userData.googleLoginEnabled === true;
    }
    return false;
  } catch (error) {
    console.error('Error checking google login status:', error);
    return false;
  }
};

// Generate an OTP with specified number of digits (default 6)
export const generateOTP = (digits = 6) => {
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits) - 1;
  return Math.floor(min + Math.random() * (max - min + 1)).toString();
};

// Store OTP in Firebase with expiry (15 minutes)
export const storeOTP = async (email, otp) => {
  const otpRef = ref(db, `otps/${email.replace('.', '_')}`);
  const expiry = Date.now() + 15 * 60 * 1000; // 15 minutes
  await set(otpRef, { otp, expiry });
};

// Verify OTP from Firebase
export const verifyOTP = async (email, enteredOtp) => {
  const otpRef = ref(db, `otps/${email.replace('.', '_')}`);
  const snapshot = await get(otpRef);
  if (!snapshot.exists()) {
    return { success: false, message: 'OTP not found or expired' };
  }
  const { otp, expiry } = snapshot.val();
  if (Date.now() > expiry) {
    return { success: false, message: 'OTP expired' };
  }
  if (otp !== enteredOtp) {
    return { success: false, message: 'Invalid OTP' };
  }
  // Delete OTP after successful verification
  await set(otpRef, null);
  return { success: true };
};

// Generate or retrieve device ID
export const getDeviceId = () => {
  let deviceId = sessionStorage.getItem('teacherDeviceId');
  if (!deviceId) {
    // Check localStorage as backup for persistence
    deviceId = localStorage.getItem('teacherDeviceId');
    if (!deviceId) {
      deviceId = crypto.randomUUID();
    }
    // Save to both sessionStorage and localStorage
    sessionStorage.setItem('teacherDeviceId', deviceId);
    localStorage.setItem('teacherDeviceId', deviceId);
  }
  return deviceId;
};

// Save device ID to teacher's Firebase document
export const saveDeviceId = async (uid, deviceId) => {
  const teacherRef = ref(db, `teachers/${uid}`);
  const now = new Date().toISOString();
  
  // Get current teacher data
  const snapshot = await get(teacherRef);
  let currentData = {};
  if (snapshot.exists()) {
    currentData = snapshot.val();
  }
  
  // Handle devices array properly
  let devices = [];
  if (currentData.devices && Array.isArray(currentData.devices)) {
    devices = [...currentData.devices];
  } else if (currentData.deviceId) {
    devices = [currentData.deviceId];
  }
  
  // Add new device if not already present
  if (!devices.includes(deviceId)) {
    devices.push(deviceId);
  }
  
  await update(teacherRef, {
    devices,
    updatedAt: now
  });
};

// Check device ID match (supports multiple devices)
export const checkDeviceId = async (uid) => {
  let deviceId = localStorage.getItem('teacherDeviceId') || sessionStorage.getItem('teacherDeviceId');

  // Also check cookies as backup for mobile browsers
  if (!deviceId) {
    const cookies = document.cookie.split(';');
    for (let cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === 'teacherDeviceId') {
        deviceId = value;
        break;
      }
    }
  }

  console.log('Checking device ID:', {
    uid,
    deviceId,
    localStorage: localStorage.getItem('teacherDeviceId'),
    sessionStorage: sessionStorage.getItem('teacherDeviceId'),
    cookie: document.cookie.includes('teacherDeviceId')
  });

  const teacherRef = ref(db, `teachers/${uid}`);
  const snapshot = await get(teacherRef);
  if (!snapshot.exists()) {
    return { success: false, message: 'Teacher document not found' };
  }
  const teacherData = snapshot.val();
  console.log('Teacher data:', teacherData);

  // If no device ID found in storage, this is likely first login - generate and save one
  if (!deviceId) {
    console.log('No device ID found in storage, generating new one');
    
    // Generate a new device ID
    deviceId = crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c == 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
    
    // Store the generated device ID
    localStorage.setItem('teacherDeviceId', deviceId);
    sessionStorage.setItem('teacherDeviceId', deviceId);
    document.cookie = `teacherDeviceId=${deviceId}; path=/; max-age=31536000; SameSite=Strict`;
    
    console.log('Generated new device ID:', deviceId);
  }

  // Check if devices array exists (new format) or fallback to single deviceId
  const registeredDevices = teacherData.devices || (teacherData.deviceId ? [teacherData.deviceId] : []);
  console.log('Registered devices:', registeredDevices);

  if (registeredDevices.length === 0) {
    // First login, save device ID
    console.log('First login, saving device ID:', deviceId);
    await saveDeviceId(uid, deviceId);
    return { success: true };
  }

  if (!registeredDevices.includes(deviceId)) {
    console.log('Device not found in registered devices');
    return { success: false, message: 'This device is not registered for this account. Please contact admin.' };
  }

  console.log('Device verification successful');
  return { success: true };
};

// Login with email and password, then send OTP
export const loginWithEmailPassword = async (email, password) => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const otp = generateOTP();
    await storeOTP(email, otp);
    await sendOTP(email, otp);
    return { success: true, user: userCredential.user };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Send OTP for teacher verification (after device verification)
export const sendTeacherOTP = async (email) => {
  try {
    const otp = generateOTP();
    await storeOTP(email, otp);
    const result = await sendOTP(email, otp);
    if (result.success) {
      return { success: true, otp };
    } else {
      return { success: false, message: result.message };
    }
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Complete login after OTP verification
export const completeLogin = async () => {
  try {
    const result = await checkDeviceId(auth.currentUser.uid);
    if (!result.success) {
      await signOut(auth);
      return result;
    }
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

// Logout
export const logout = async () => {
  await signOut(auth);
  // Keep deviceId in localStorage for future logins
};

// Generate device registration token
export const generateDeviceRegistrationToken = async (teacherUid) => {
  try {
    const token = crypto.randomUUID();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    const tokenRef = ref(db, `deviceRegistrationTokens/${token}`);
    await set(tokenRef, {
      teacherUid,
      token,
      createdAt: Date.now(),
      expiresAt,
      used: false
    });

    return { success: true, token, expiresAt };
  } catch (error) {
    console.error('Error generating device registration token:', error);
    return { success: false, message: 'Failed to generate registration token' };
  }
};

// Generate student fingerprint registration token
export const generateFingerprintRegistrationToken = async (studentUid) => {
  try {
    const token = crypto.randomUUID();
    const expiresAt = Date.now() + 30 * 60 * 1000; // 30 minutes for student to open email and register

    const tokenRef = ref(db, `fingerprintRegistrationTokens/${token}`);
    await set(tokenRef, {
      studentUid,
      token,
      createdAt: Date.now(),
      expiresAt,
      used: false,
      type: 'fingerprint_registration'
    });

    return { success: true, token, expiresAt };
  } catch (error) {
    console.error('Error generating fingerprint registration token:', error);
    return { success: false, message: 'Failed to generate fingerprint registration token' };
  }
};

// Verify and consume student fingerprint registration token
export const verifyFingerprintRegistrationToken = async (token) => {
  try {
    const tokenRef = ref(db, `fingerprintRegistrationTokens/${token}`);
    const snapshot = await get(tokenRef);

    if (!snapshot.exists()) {
      return { success: false, message: 'Invalid registration token' };
    }

    const tokenData = snapshot.val();

    if (tokenData.used) {
      return { success: false, message: 'Registration token already used' };
    }

    if (Date.now() > tokenData.expiresAt) {
      return { success: false, message: 'Registration token expired' };
    }

    // Mark token as used
    await update(tokenRef, { used: true, usedAt: Date.now() });

    return { success: true, studentUid: tokenData.studentUid };
  } catch (error) {
    console.error('Error verifying fingerprint registration token:', error);
    return { success: false, message: 'Failed to verify registration token' };
  }
};

// Generate student face photo registration token
export const generateFacePhotoRegistrationToken = async (studentUid) => {
  try {
    const token = crypto.randomUUID();
    const expiresAt = Date.now() + 60 * 60 * 1000; // 60 minutes

    const tokenRef = ref(db, `facePhotoRegistrationTokens/${token}`);
    await set(tokenRef, {
      studentUid,
      token,
      createdAt: Date.now(),
      expiresAt,
      used: false,
      type: 'face_photo_registration'
    });

    return { success: true, token, expiresAt };
  } catch (error) {
    console.error('Error generating face photo registration token:', error);
    return { success: false, message: 'Failed to generate registration token' };
  }
};

// Verify and consume student face photo registration token
export const verifyFacePhotoRegistrationToken = async (token) => {
  try {
    const tokenRef = ref(db, `facePhotoRegistrationTokens/${token}`);
    const snapshot = await get(tokenRef);

    if (!snapshot.exists()) {
      return { success: false, message: 'Invalid registration token' };
    }

    const tokenData = snapshot.val();

    if (tokenData.used) {
      return { success: false, message: 'Registration token already used' };
    }

    if (Date.now() > tokenData.expiresAt) {
      return { success: false, message: 'Registration token expired' };
    }

    // Mark token as used
    await update(tokenRef, { used: true, usedAt: Date.now() });

    return { success: true, studentUid: tokenData.studentUid };
  } catch (error) {
    console.error('Error verifying face photo registration token:', error);
    return { success: false, message: 'Failed to verify registration token' };
  }
};

// Verify and consume device registration token
export const verifyDeviceRegistrationToken = async (token) => {
  try {
    const tokenRef = ref(db, `deviceRegistrationTokens/${token}`);
    const snapshot = await get(tokenRef);

    if (!snapshot.exists()) {
      return { success: false, message: 'Invalid registration token' };
    }

    const tokenData = snapshot.val();

    if (tokenData.used) {
      return { success: false, message: 'Registration token already used' };
    }

    if (Date.now() > tokenData.expiresAt) {
      return { success: false, message: 'Registration token expired' };
    }

    // Mark token as used
    await update(tokenRef, { used: true, usedAt: Date.now() });

    return { success: true, teacherUid: tokenData.teacherUid };
  } catch (error) {
    console.error('Error verifying device registration token:', error);
    return { success: false, message: 'Failed to verify registration token' };
  }
};

// Register second device for teacher
export const registerSecondDevice = async (teacherUid, deviceId) => {
  try {
    const teacherRef = ref(db, `teachers/${teacherUid}`);
    const snapshot = await get(teacherRef);

    if (!snapshot.exists()) {
      return { success: false, message: 'Teacher not found' };
    }

    const teacherData = snapshot.val();
    let devices = [];

    // Handle different device storage formats
    if (teacherData.devices && Array.isArray(teacherData.devices)) {
      devices = [...teacherData.devices];
    } else if (teacherData.deviceId) {
      devices = [teacherData.deviceId];
    }

    // Check if device already registered
    if (devices.includes(deviceId)) {
      return { success: false, message: 'Device already registered' };
    }

    // Add new device
    devices.push(deviceId);

    await update(teacherRef, {
      devices,
      updatedAt: new Date().toISOString()
    });

    return { success: true, devices };
  } catch (error) {
    console.error('Error registering second device:', error);
    return { success: false, message: 'Failed to register second device' };
  }
};

// Check device fingerprint by email (for login flow)
export const checkDeviceFingerprintByEmail = async (email) => {
  try {
    // Get device ID from storage
    let deviceId = localStorage.getItem('teacherDeviceId') || sessionStorage.getItem('teacherDeviceId');

    if (!deviceId) {
      return { success: false, hasFingerprint: false, message: 'No device ID found' };
    }

    // Find teacher by email
    const teachersRef = ref(db, 'teachers');
    const snapshot = await get(teachersRef);

    if (!snapshot.exists()) {
      return { success: false, hasFingerprint: false, message: 'No teachers found' };
    }

    const teachers = snapshot.val();
    let teacherUid = null;
    let teacherData = null;

    // Find teacher by email
    for (const [uid, data] of Object.entries(teachers)) {
      if (data.email === email) {
        teacherUid = uid;
        teacherData = data;
        break;
      }
    }

    if (!teacherData) {
      return { success: false, hasFingerprint: false, message: 'Teacher not found' };
    }

    // Check if teacher has fingerprint credentials for this device
    const fingerprintCredentials = teacherData.fingerprintCredentials || [];

    // Find credentials for current device
    const deviceCredentials = fingerprintCredentials.filter(cred => cred.deviceId === deviceId);

    if (deviceCredentials.length === 0) {
      return { success: true, hasFingerprint: false, message: 'No fingerprint registered for this device' };
    }

    // Extract credential IDs
    const credentialIds = deviceCredentials.map(cred => cred.credentialId).filter(id => id);

    return {
      success: true,
      hasFingerprint: true,
      credentialIds,
      teacherUid,
      message: 'Fingerprint available for this device'
    };

  } catch (error) {
    console.error('Error checking device fingerprint:', error);
    return { success: false, hasFingerprint: false, message: error.message };
  }
};

// Register device fingerprint
export const registerDeviceFingerprint = async (uid, deviceId, credentials) => {
  try {
    if (!uid || !credentials || !credentials.id) {
      return { success: false, message: 'User ID and credentials are required' };
    }

    if (!deviceId) {
      return { success: false, message: 'Device ID is required' };
    }

    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);

    if (!snapshot.exists()) {
      return { success: false, message: 'Teacher not found' };
    }

    const teacherData = snapshot.val();
    const fingerprintCredentials = teacherData.fingerprintCredentials || [];

    // Check if credentials already exist for this device
    const existingCredentials = fingerprintCredentials.filter(cred => cred.deviceId === deviceId);

    if (existingCredentials.length > 0) {
      // Update existing credentials
      const updatedCredentials = fingerprintCredentials.map(cred => {
        if (cred.deviceId === deviceId) {
          return {
            ...cred,
            credentialId: credentials.id,
            registeredAt: new Date().toISOString()
          };
        }
        return cred;
      });

      await update(teacherRef, {
        fingerprintCredentials: updatedCredentials,
        updatedAt: new Date().toISOString()
      });
    } else {
      // Add new credentials
      const newCredential = {
        credentialId: credentials.id,
        deviceId: deviceId,
        registeredAt: new Date().toISOString()
      };

      await update(teacherRef, {
        fingerprintCredentials: [...fingerprintCredentials, newCredential],
        updatedAt: new Date().toISOString()
      });
    }

    return { success: true };

  } catch (error) {
    console.error('Error registering device fingerprint:', error);
    return { success: false, message: error.message };
  }
};

// Auth state listener
export const onAuthStateChange = (callback) => {
  return onAuthStateChanged(auth, callback);
};

// --- Maintenance Mode Functions ---

// Check if system is in maintenance mode
export const checkMaintenanceMode = async () => {
  try {
    const maintenanceRef = ref(db, 'settings/maintenanceMode');
    const snapshot = await get(maintenanceRef);
    return snapshot.val() === true;
  } catch (error) {
    console.error('Error checking maintenance mode:', error);
    return false;
  }
};

// Get maintenance mode settings
export const getMaintenanceSettings = async () => {
  try {
    const settingsRef = ref(db, 'settings/maintenanceModeSettings');
    const snapshot = await get(settingsRef);
    return snapshot.exists() ? snapshot.val() : {
      allowAllTeachers: false,
      allowedStudents: [],
      allowedStudentEmails: []
    };
  } catch (error) {
    console.error('Error getting maintenance settings:', error);
    return {
      allowAllTeachers: false,
      allowedStudents: [],
      allowedStudentEmails: []
    };
  }
};

// Check if user is admin (has role='admin' in teachers collection)
export const checkIsAdmin = async (uid) => {
  try {
    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);
    if (snapshot.exists()) {
      const teacherData = snapshot.val();
      return teacherData.role === 'admin';
    }
    return false;
  } catch (error) {
    console.error('Error checking admin status:', error);
    return false;
  }
};

// Check if a teacher is allowed to login during maintenance mode
export const isTeacherAllowedDuringMaintenance = async (uid) => {
  try {
    const settings = await getMaintenanceSettings();
    
    // If all teachers are allowed
    if (settings.allowAllTeachers === true) {
      return true;
    }
    
    // Check if this specific teacher is in allowed list
    if (settings.allowedTeachers && Array.isArray(settings.allowedTeachers)) {
      return settings.allowedTeachers.includes(uid);
    }
    
    return false;
  } catch (error) {
    console.error('Error checking teacher maintenance access:', error);
    return false;
  }
};

// Check if a student is allowed to login during maintenance mode
export const isStudentAllowedDuringMaintenance = async (uid, email) => {
  try {
    const settings = await getMaintenanceSettings();
    
    // Check if student UID is in allowed list
    if (settings.allowedStudents && Array.isArray(settings.allowedStudents)) {
      if (settings.allowedStudents.includes(uid)) {
        return true;
      }
    }
    
    // Check if student email is in allowed list
    if (settings.allowedStudentEmails && Array.isArray(settings.allowedStudentEmails)) {
      const normalizedEmail = email?.toLowerCase().trim();
      if (normalizedEmail && settings.allowedStudentEmails.includes(normalizedEmail)) {
        return true;
      }
    }
    
    return false;
  } catch (error) {
    console.error('Error checking student maintenance access:', error);
    return false;
  }
};

// Check if user can login during maintenance mode
export const canLoginDuringMaintenance = async (uid, email, userType) => {
  try {
    const isMaintenance = await checkMaintenanceMode();
    
    // If not in maintenance mode, everyone can login
    if (!isMaintenance) {
      return { allowed: true, reason: null };
    }
    
    // Check if user is admin - admins always allowed
    const isAdmin = await checkIsAdmin(uid);
    if (isAdmin) {
      return { allowed: true, reason: 'admin' };
    }
    
    // For teachers
    if (userType === 'teacher') {
      const allowed = await isTeacherAllowedDuringMaintenance(uid);
      if (allowed) {
        return { allowed: true, reason: 'teacher_allowed' };
      }
      return { allowed: false, reason: 'maintenance_teacher_blocked' };
    }
    
    // For students
    if (userType === 'student') {
      const allowed = await isStudentAllowedDuringMaintenance(uid, email);
      if (allowed) {
        return { allowed: true, reason: 'student_allowed' };
      }
      return { allowed: false, reason: 'maintenance_student_blocked' };
    }
    
    // Unknown user type - block
    return { allowed: false, reason: 'maintenance_unknown_user' };
  } catch (error) {
    console.error('Error checking maintenance login access:', error);
    return { allowed: false, reason: 'maintenance_check_error' };
  }
};

// Set maintenance mode
export const setMaintenanceMode = async (enabled, endTime = null) => {
  try {
    const updates = {
      'settings/maintenanceMode': enabled,
      'settings/maintenanceEndTime': endTime
    };
    await update(ref(db), updates);
    return { success: true };
  } catch (error) {
    console.error('Error setting maintenance mode:', error);
    return { success: false, message: error.message };
  }
};

// Update maintenance mode settings
export const updateMaintenanceSettings = async (settings) => {
  try {
    const settingsRef = ref(db, 'settings/maintenanceModeSettings');
    await update(settingsRef, settings);
    return { success: true };
  } catch (error) {
    console.error('Error updating maintenance settings:', error);
    return { success: false, message: error.message };
  }
};
