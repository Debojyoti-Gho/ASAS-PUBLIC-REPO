import { ref, update, get } from 'firebase/database';
import { db } from './firebaseConfig';
import { generateTOTPSecret, generateTOTPQRCode, verifyTOTPToken } from './totpService';
import { generateDeviceFingerprint } from './deviceFingerprint';

/**
 * Compress and convert image to Base64
 * @param {File} file - Image file to convert
 * @param {number} maxWidth - Maximum width for compression
 * @param {number} maxHeight - Maximum height for compression
 * @param {number} quality - Image quality (0-1)
 * @returns {Promise<string>} Base64 encoded image
 */
export const imageToBase64 = (file, maxWidth = 800, maxHeight = 800, quality = 0.8) => {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file'));
      return;
    }

    // Check file size (limit to 5MB before compression)
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image size should be less than 5MB'));
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);
    
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Calculate new dimensions while maintaining aspect ratio
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to Base64 with compression
        const base64String = canvas.toDataURL('image/jpeg', quality);
        
        // Check if compressed size is reasonable (< 500KB in Base64)
        if (base64String.length > 500 * 1024 * 1.37) { // Base64 is ~37% larger
          reject(new Error('Image is too large even after compression. Please use a smaller image.'));
          return;
        }

        resolve(base64String);
      };

      img.onerror = () => {
        reject(new Error('Failed to load image'));
      };
    };

    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
  });
};

/**
 * Update teacher profile in Firebase
 * @param {string} uid - User ID
 * @param {Object} profileData - Profile data to update
 * @returns {Promise<Object>} Result object
 */
export const updateTeacherProfile = async (uid, profileData) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    const teacherRef = ref(db, `teachers/${uid}`);
    const updates = {
      profile: {
        ...profileData,
        updatedAt: new Date().toISOString()
      },
      updatedAt: new Date().toISOString()
    };

    await update(teacherRef, updates);
    
    return { 
      success: true, 
      message: 'Profile updated successfully',
      data: updates.profile
    };
  } catch (error) {
    console.error('Error updating profile:', error);
    return { 
      success: false, 
      message: error.message || 'Failed to update profile'
    };
  }
};

/**
 * Get teacher profile from Firebase
 * @param {string} uid - User ID
 * @returns {Promise<Object>} Profile data
 */
export const getTeacherProfile = async (uid) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);
    
    if (snapshot.exists()) {
      const data = snapshot.val();
      return {
        success: true,
        data: data.profile || {},
        email: data.email,
        deviceId: data.deviceId
      };
    } else {
      return {
        success: false,
        message: 'Profile not found',
        data: {}
      };
    }
  } catch (error) {
    console.error('Error getting profile:', error);
    return {
      success: false,
      message: error.message || 'Failed to get profile',
      data: {}
    };
  }
};

/**
 * Update profile image (Base64)
 * @param {string} uid - User ID
 * @param {File} imageFile - Image file to upload
 * @returns {Promise<Object>} Result object with Base64 string
 */
export const updateProfileImage = async (uid, imageFile) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    if (!imageFile) {
      throw new Error('Image file is required');
    }

    // Convert image to Base64
    const base64Image = await imageToBase64(imageFile);

    // Update profile with Base64 image
    const teacherRef = ref(db, `teachers/${uid}`);
    await update(teacherRef, {
      'profile/photoBase64': base64Image,
      'profile/photoUpdatedAt': new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: 'Profile image updated successfully',
      photoBase64: base64Image
    };
  } catch (error) {
    console.error('Error updating profile image:', error);
    return {
      success: false,
      message: error.message || 'Failed to update profile image'
    };
  }
};

/**
 * Remove profile image
 * @param {string} uid - User ID
 * @returns {Promise<Object>} Result object
 */
export const removeProfileImage = async (uid) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    const teacherRef = ref(db, `teachers/${uid}`);
    await update(teacherRef, {
      'profile/photoBase64': null,
      'profile/photoUpdatedAt': new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: 'Profile image removed successfully'
    };
  } catch (error) {
    console.error('Error removing profile image:', error);
    return {
      success: false,
      message: error.message || 'Failed to remove profile image'
    };
  }
};

/**
 * Save fingerprint credential ID (supports multiple fingerprints)
 * @param {string} uid - User ID
 * @param {string} credentialId - Fingerprint credential ID
 * @param {string} deviceId - Device ID where fingerprint was registered
 * @returns {Promise<Object>} Result object
 */
export const saveFingerprintCredential = async (uid, credentialId, deviceId) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    if (!credentialId) {
      throw new Error('Credential ID is required');
    }

    let finalDeviceId = deviceId;
    if (!finalDeviceId) {
      finalDeviceId = await generateDeviceFingerprint();
    }

    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);
    const teacherData = snapshot.exists() ? snapshot.val() : {};

    // Initialize or get existing fingerprint credentials
    const fingerprintCredentials = teacherData.fingerprintCredentials || [];

    // Check if this credential already exists
    const existingIndex = fingerprintCredentials.findIndex(cred => cred.credentialId === credentialId);
    if (existingIndex >= 0) {
      return {
        success: false,
        message: 'This fingerprint is already registered'
      };
    }

    // Add new fingerprint credential
    fingerprintCredentials.push({
      credentialId,
      deviceId: finalDeviceId,
      registeredAt: new Date().toISOString()
    });

    await update(teacherRef, {
      fingerprintCredentials,
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: 'Fingerprint registered successfully',
      deviceId: finalDeviceId
    };
  } catch (error) {
    console.error('Error saving fingerprint credential:', error);
    return {
      success: false,
      message: error.message || 'Failed to save fingerprint credential'
    };
  }
};

/**
 * Remove fingerprint credential (supports multiple fingerprints)
 * @param {string} uid - User ID
 * @param {string} credentialId - Specific credential ID to remove (optional - removes all if not provided)
 * @returns {Promise<Object>} Result object
 */
export const removeFingerprintCredential = async (uid, credentialId = null) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);
    const teacherData = snapshot.exists() ? snapshot.val() : {};

    // Handle legacy single fingerprint credential
    if (teacherData.fingerprintCredentialId && !teacherData.fingerprintCredentials) {
      await update(teacherRef, {
        fingerprintCredentialId: null,
        fingerprintRegisteredAt: null,
        updatedAt: new Date().toISOString()
      });
      return {
        success: true,
        message: 'Fingerprint removed successfully'
      };
    }

    // Handle multiple fingerprint credentials
    const fingerprintCredentials = teacherData.fingerprintCredentials || [];

    if (credentialId) {
      // Remove specific credential
      const updatedCredentials = fingerprintCredentials.filter(cred => cred.credentialId !== credentialId);
      await update(teacherRef, {
        fingerprintCredentials: updatedCredentials,
        updatedAt: new Date().toISOString()
      });
    } else {
      // Remove all credentials
      await update(teacherRef, {
        fingerprintCredentials: [],
        updatedAt: new Date().toISOString()
      });
    }

    return {
      success: true,
      message: 'Fingerprint removed successfully'
    };
  } catch (error) {
    console.error('Error removing fingerprint credential:', error);
    return {
      success: false,
      message: error.message || 'Failed to remove fingerprint credential'
    };
  }
};

/**
 * Get default avatar based on name
 * @param {string} name - User name
 * @returns {string} SVG data URL for avatar
 */
export const getDefaultAvatar = (name = 'User') => {
  const initial = (name || 'U').charAt(0).toUpperCase();
  const colors = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
    '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B739', '#52B788'
  ];
  const colorIndex = initial.charCodeAt(0) % colors.length;
  const bgColor = colors[colorIndex];

  const svg = `
    <svg width="200" height="200" xmlns="http://www.w3.org/2000/svg">
      <rect width="200" height="200" fill="${bgColor}"/>
      <text x="50%" y="50%" font-size="80" font-family="Arial, sans-serif" 
            fill="white" text-anchor="middle" dominant-baseline="central" font-weight="bold">
        ${initial}
      </text>
    </svg>
  `;

  return `data:image/svg+xml;base64,${btoa(svg)}`;
};

/**
 * Set current device as trusted for a teacher
 * @param {string} uid - User ID
 * @param {boolean} trust - Whether to trust or untrust the current device
 * @returns {Promise<Object>} Result object
 */
export const trustDevice = async (uid, trust = true) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    const deviceId = await generateDeviceFingerprint();
    const teacherRef = ref(db, `teachers/${uid}`);
    
    await update(teacherRef, {
      trustedDeviceId: trust ? deviceId : null,
      trustedDeviceAt: trust ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: trust ? 'This device is now trusted' : 'Device trust removed',
      deviceId: trust ? deviceId : null
    };
  } catch (error) {
    console.error('Error trusting device:', error);
    return {
      success: false,
      message: error.message || 'Failed to update device trust'
    };
  }
};

/**
 * Check if the current device is trusted for a teacher
 * @param {string} uid - User ID
 * @returns {Promise<boolean>} Whether device is trusted
 */
export const isDeviceTrusted = async (uid) => {
  try {
    if (!uid) return false;

    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);
    
    if (snapshot.exists()) {
      const data = snapshot.val();
      const currentDeviceId = await generateDeviceFingerprint();
      return data.trustedDeviceId === currentDeviceId;
    }
    return false;
  } catch (error) {
    console.error('Error checking device trust:', error);
    return false;
  }
};

/**
 * Get semester timeline (global settings)
 * @returns {Promise<Object>} Result object with semester data
 */
export const getSemesterTimeline = async () => {
  try {
    const settingsRef = ref(db, 'settings/semesterTimeline');
    const snapshot = await get(settingsRef);
    
    if (snapshot.exists()) {
      const data = snapshot.val();
      return {
        success: true,
        data: {
          semesters: data.semesters || {},
          updatedBy: data.updatedBy || null,
          updatedAt: data.updatedAt || null
        }
      };
    } else {
      return {
        success: true,
        data: {
          semesters: {},
          updatedBy: null,
          updatedAt: null
        }
      };
    }
  } catch (error) {
    console.error('Error getting semester timeline:', error);
    return {
      success: false,
      message: error.message || 'Failed to get semester timeline',
      data: {
        semesters: {},
        updatedBy: null,
        updatedAt: null
      }
    };
  }
};

/**
 * Update semester timeline (global settings - affects all teachers)
 * @param {Object} semesterData - Semester data containing semesters object with year/semesterType structure
 * @param {string} uid - Teacher UID who is updating
 * @returns {Promise<Object>} Result object
 */
export const updateSemesterTimeline = async (semesterData, uid) => {
  try {
    if (!semesterData.semesters || typeof semesterData.semesters !== 'object') {
      throw new Error('Semesters data is required');
    }

    // Validate each semester entry
    for (const [yearSemesterKey, semesterInfo] of Object.entries(semesterData.semesters)) {
      if (semesterInfo.startDate && semesterInfo.endDate) {
        const startDate = new Date(semesterInfo.startDate);
        const endDate = new Date(semesterInfo.endDate);

        if (endDate <= startDate) {
          throw new Error(`End date must be after start date for ${yearSemesterKey}`);
        }
      }
    }

    const settingsRef = ref(db, 'settings/semesterTimeline');
    const updates = {
      semesters: semesterData.semesters,
      updatedBy: uid,
      updatedAt: new Date().toISOString()
    };

    await update(settingsRef, updates);
    
    return { 
      success: true, 
      message: 'Semester timeline updated successfully',
      data: updates
    };
  } catch (error) {
    console.error('Error updating semester timeline:', error);
    return { 
      success: false, 
      message: error.message || 'Failed to update semester timeline'
    };
  }
};

/**
 * Delete semester timeline
 * @param {string} uid - Teacher UID who is deleting
 * @returns {Promise<Object>} Result object
 */
export const deleteSemesterTimeline = async (uid) => {
  try {
    const settingsRef = ref(db, 'settings/semesterTimeline');
    await update(settingsRef, {
      semesters: {},
      updatedBy: uid,
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: 'Semester timeline deleted successfully'
    };
  } catch (error) {
    console.error('Error deleting semester timeline:', error);
    return {
      success: false,
      message: error.message || 'Failed to delete semester timeline'
    };
  }
};

/**
 * Register TOTP 2FA for teacher
 * @param {string} uid - User ID
 * @param {string} email - Teacher email for QR code
 * @returns {Promise<Object>} Result object with secret and QR code
 */
export const registerTOTP2FA = async (uid, email) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    // Generate new TOTP secret
    const secret = generateTOTPSecret();

    // Generate QR code
    const qrCodeDataURL = await generateTOTPQRCode(secret, email);

    // Save to Firebase
    const teacherRef = ref(db, `teachers/${uid}`);
    await update(teacherRef, {
      totpSecret: secret,
      totpRegisteredAt: new Date().toISOString(),
      totpEnabled: false, // Will be enabled after verification
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: 'TOTP secret generated successfully',
      secret,
      qrCodeDataURL
    };
  } catch (error) {
    console.error('Error registering TOTP 2FA:', error);
    return {
      success: false,
      message: error.message || 'Failed to register TOTP 2FA'
    };
  }
};

/**
 * Verify and enable TOTP 2FA
 * @param {string} uid - User ID
 * @param {string} token - TOTP token to verify
 * @returns {Promise<Object>} Result object
 */
export const verifyAndEnableTOTP2FA = async (uid, token) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    if (!token || !/^\d{6}$/.test(token)) {
      throw new Error('Valid 6-digit TOTP token is required');
    }

    // Get teacher data
    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);

    if (!snapshot.exists()) {
      throw new Error('Teacher not found');
    }

    const teacherData = snapshot.val();
    const secret = teacherData.totpSecret;

    if (!secret) {
      throw new Error('TOTP not registered for this user');
    }

    // Verify the token
    const isValid = verifyTOTPToken(token, secret);

    if (!isValid) {
      return {
        success: false,
        message: 'Invalid TOTP token'
      };
    }

    // Enable 2FA
    await update(teacherRef, {
      totpEnabled: true,
      totpVerifiedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: 'TOTP 2FA enabled successfully'
    };
  } catch (error) {
    console.error('Error verifying TOTP 2FA:', error);
    return {
      success: false,
      message: error.message || 'Failed to verify TOTP 2FA'
    };
  }
};

/**
 * Verify TOTP token during login
 * @param {string} uid - User ID
 * @param {string} token - TOTP token to verify
 * @returns {Promise<Object>} Result object
 */
export const verifyTOTPLogin = async (uid, token) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    if (!token || !/^\d{6}$/.test(token)) {
      throw new Error('Valid 6-digit TOTP token is required');
    }

    // Get teacher data
    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);

    if (!snapshot.exists()) {
      throw new Error('Teacher not found');
    }

    const teacherData = snapshot.val();
    const secret = teacherData.totpSecret;
    const enabled = teacherData.totpEnabled;

    if (!enabled || !secret) {
      throw new Error('TOTP 2FA not enabled for this user');
    }

    // Verify the token
    const isValid = verifyTOTPToken(token, secret);

    if (!isValid) {
      return {
        success: false,
        message: 'Invalid TOTP token'
      };
    }

    return {
      success: true,
      message: 'TOTP verification successful'
    };
  } catch (error) {
    console.error('Error verifying TOTP login:', error);
    return {
      success: false,
      message: error.message || 'Failed to verify TOTP login'
    };
  }
};

/**
 * Disable TOTP 2FA
 * @param {string} uid - User ID
 * @returns {Promise<Object>} Result object
 */
export const disableTOTP2FA = async (uid) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    const teacherRef = ref(db, `teachers/${uid}`);
    await update(teacherRef, {
      totpSecret: null,
      totpEnabled: false,
      totpRegisteredAt: null,
      totpVerifiedAt: null,
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: 'TOTP 2FA disabled successfully'
    };
  } catch (error) {
    console.error('Error disabling TOTP 2FA:', error);
    return {
      success: false,
      message: error.message || 'Failed to disable TOTP 2FA'
    };
  }
};

/**
 * Check if TOTP 2FA is enabled for user
 * @param {string} uid - User ID
 * @returns {Promise<Object>} Result object with enabled status
 */
export const isTOTP2FAEnabled = async (uid) => {
  try {
    if (!uid) {
      throw new Error('User ID is required');
    }

    const teacherRef = ref(db, `teachers/${uid}`);
    const snapshot = await get(teacherRef);

    if (!snapshot.exists()) {
      return {
        success: true,
        enabled: false
      };
    }

    const teacherData = snapshot.val();
    return {
      success: true,
      enabled: teacherData.totpEnabled === true
    };
  } catch (error) {
    console.error('Error checking TOTP 2FA status:', error);
    return {
      success: false,
      message: error.message || 'Failed to check TOTP 2FA status',
      enabled: false
    };
  }
};
