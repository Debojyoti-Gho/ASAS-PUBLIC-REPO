import { ref, push, set } from 'firebase/database';
import { db } from './firebaseConfig';

const cleanUndefinedValues = (obj) => {
  if (typeof obj !== 'object' || obj === null) return obj;
  
  if (Array.isArray(obj)) {
    return obj.map(cleanUndefinedValues).filter(v => v !== undefined);
  }
  
  const cleaned = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      if (typeof value === 'object' && value !== null) {
        cleaned[key] = cleanUndefinedValues(value);
      } else {
        cleaned[key] = value;
      }
    }
  }
  return cleaned;
};

export const logActivity = async (activity) => {
  try {
    const activitiesRef = ref(db, 'activities');
    const newActivityRef = push(activitiesRef);
    
    const activityData = cleanUndefinedValues({
      ...activity,
      timestamp: new Date().toISOString(),
      timestampMs: Date.now()
    });
    
    await set(newActivityRef, activityData);
    console.log('Activity logged:', activityData);
    return newActivityRef.key;
  } catch (error) {
    console.error('Error logging activity:', error);
    throw error;
  }
};

export const logAttendanceActivity = async ({
  studentUid,
  studentName,
  teacherUid,
  teacherName,
  classId,
  subject,
  status,
  location,
  authMethod
}) => {
  await logActivity({
    type: 'attendance',
    subType: 'attendance_marked',
    studentUid,
    studentName,
    teacherUid,
    teacherName,
    classId,
    subject,
    status,
    location,
    authMethod,
    action: `${studentName} marked ${status}`,
    description: `Student marked ${status} for ${subject} using ${authMethod}`
  });
};

export const logAttendanceSessionActivity = async ({
  teacherUid,
  teacherName,
  classId,
  subject,
  action,
  sessionData
}) => {
  await logActivity({
    type: 'attendance_session',
    subType: action === 'enabled' ? 'session_enabled' : 'session_disabled',
    teacherUid,
    teacherName,
    classId,
    subject,
    action: `Attendance ${action} for ${subject}`,
    description: `Attendance session ${action} for class ${classId}`,
    sessionData
  });
};

export const logProfileUpdateActivity = async ({
  userUid,
  userName,
  userType,
  changes
}) => {
  await logActivity({
    type: 'profile_update',
    userUid,
    userName,
    userType,
    changes,
    action: `${userType} profile updated`,
    description: `${userName} updated their profile`
  });
};

export const logLoginActivity = async ({
  userUid,
  userEmail,
  userType,
  deviceId
}) => {
  await logActivity({
    type: 'authentication',
    subType: 'login',
    userUid,
    userEmail,
    userType,
    deviceId,
    action: `${userType} logged in`,
    description: `${userEmail} logged in successfully`
  });
};

export const logLogoutActivity = async ({
  userUid,
  userEmail,
  userType
}) => {
  await logActivity({
    type: 'authentication',
    subType: 'logout',
    userUid,
    userEmail,
    userType,
    action: `${userType} logged out`,
    description: `${userEmail} logged out`
  });
};

export const logStudentAddedActivity = async ({
  teacherUid,
  teacherName,
  studentUid,
  studentName,
  studentEmail
}) => {
  await logActivity({
    type: 'student_management',
    subType: 'student_added',
    teacherUid,
    teacherName,
    studentUid,
    studentName,
    studentEmail,
    action: `Student added: ${studentName}`,
    description: `${teacherName} added new student ${studentName} (${studentEmail})`
  });
};

export const logLocationAccessActivity = async ({
  userUid,
  userName,
  userType,
  locationCoordinates,
  locationName,
  accessGranted
}) => {
  await logActivity({
    type: 'location_access',
    userUid,
    userName,
    userType,
    locationCoordinates,
    locationName,
    accessGranted,
    action: `Location ${accessGranted ? 'verified' : 'verification failed'}`,
    description: `${userName} location access ${accessGranted ? 'granted' : 'denied'} at ${locationName}`
  });
};

export const logBiometricActivity = async ({
  userUid,
  userName,
  biometricType,
  success,
  classId,
  subject
}) => {
  await logActivity({
    type: 'biometric',
    userUid,
    userName,
    biometricType,
    success,
    classId,
    subject,
    action: `${biometricType} ${success ? 'verified' : 'failed'}`,
    description: `${userName} ${biometricType} authentication ${success ? 'successful' : 'failed'} for ${subject}`
  });
};

export const logSystemActivity = async ({
  activityType,
  description,
  details
}) => {
  await logActivity({
    type: 'system',
    activityType,
    action: description,
    description,
    details
  });
};
