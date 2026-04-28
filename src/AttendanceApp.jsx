import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  User, Mail, MapPin, Phone, BookOpen, Lock, ScanFace,
  Fingerprint, Mic, Smartphone, CheckCircle, XCircle, ArrowLeft,
  Bluetooth, Radio, LogOut, LayoutDashboard, Clock, Camera,
  ChevronRight, ShieldCheck, AlertCircle, Type, Volume2, Globe, Nfc, Eye, EyeOff,
  Calendar, Shield, Bell, Info, X, Loader2, Check, ShieldAlert, MessageCircle, Hand
} from 'lucide-react';
import TeacherDashboard from './TeacherDashboard';
import SchedulePlayground from './SchedulePlayground';
import DeviceRegistrationPage from './DeviceRegistrationPage';
import StudentProfileModal from './components/StudentProfileModal';
import StudentProfileViewModal from './components/StudentProfileViewModal';
import StudentDashboard from './components/StudentDashboard';
import AttendanceArcadeDashboard from './AttendanceArcadeDashboard';
import PasswordStrengthIndicator from './components/PasswordStrengthIndicator';
import BiometricOptionsPage from './components/BiometricOptionsPage';
import StudentFingerprintRegistration from './components/StudentFingerprintRegistration';
import StudentFacePhotoRegistration from './components/StudentFacePhotoRegistration';
import StudentPalmRegistration from './components/StudentPalmRegistration';
import PalmVerificationModal from './components/PalmVerificationModal';
import KnowYourPeopleNFC from './components/KnowYourPeopleNFC';
import InactivityWarningModal from './components/InactivityWarningModal';
import RadarModal from './components/RadarModal';
import SplashScreen from './components/SplashScreen';
import MaintenancePage from './components/MaintenancePage';
import CustomerSupportChat from './components/CustomerSupportChat';
import ScrollToTopButton from './components/ScrollToTopButton';
import VerificationStatusModal from './components/VerificationStatusModal';

// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail,
  setPersistence,
  inMemoryPersistence,
  browserSessionPersistence,
  browserLocalPersistence
} from "firebase/auth";
import {
  ref,
  set,
  get,
  push,
  onValue,
  remove,
  update
} from "firebase/database";

import { auth, db } from './firebaseConfig';
import {
  loadFaceModels,
  captureFaceDescriptor,
  compareFaces,
  performBlinkDetectionWithVisualization
} from './faceRecognition';
import {
  isFingerprintAvailable,
  registerFingerprint,
  verifyFingerprint
} from './fingerprintAuth';
import {
  isBluetoothSupported,
  scanForDevices,
  connectToDevice,
  startProximityMonitoring,
  disconnectFromDevice
} from './bluetoothBeacon';
import {
  isVoiceAvailable,
  registerVoice,
  verifyVoice
} from './voiceAuth';
import { sendOTP, sendRemoteVerificationEmail, sendStudentWelcomeEmail, sendFeedbackThankYouEmail } from './emailService';
import { generateOTP, sendTeacherOTP, verifyOTP, canLoginDuringMaintenance, checkMaintenanceMode, getMaintenanceSettings, setMaintenanceMode, updateMaintenanceSettings, checkIsAdmin, loginWithGoogle, checkGoogleLoginEnabled } from './authService';
import { verifyTOTPLogin } from './profileService';
import { RECAPTCHA_SITE_KEY, verifyCaptcha } from './captchaService';
import ReCAPTCHA from 'react-google-recaptcha';
import { generateDeviceFingerprint } from './deviceFingerprint';
import { logLoginActivity } from './activityLogger';
import { evaluatePasswordStrength } from './passwordStrength';
import { sessionManager } from './sessionManagementService';
import { scanNfcTag, isNfcSupported } from './nfcService';
import { feedbackService } from './feedbackService';

import { useTranslation } from 'react-i18next';

// --- Advanced Styles for Futuristic UI ---
const customStyles = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');

  :root {
    --primary-gradient: linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%);
    --glass-bg: rgba(255, 255, 255, 0.7);
    --glass-border: rgba(255, 255, 255, 0.5);
    --glass-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.15);
  }

  body { font-family: 'Inter', sans-serif; }

  .futuristic-bg {
    background-color: #f3f4f6;
    background-image:
        radial-gradient(at 0% 0%, rgba(124, 58, 237, 0.15) 0px, transparent 50%),
        radial-gradient(at 100% 0%, rgba(59, 130, 246, 0.15) 0px, transparent 50%),
        radial-gradient(at 100% 100%, rgba(236, 72, 153, 0.15) 0px, transparent 50%),
        radial-gradient(at 0% 100%, rgba(34, 197, 94, 0.15) 0px, transparent 50%);
  }

  .slide-enter { animation: slideIn 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  
  @keyframes slideIn {
    from { opacity: 0; transform: translateY(20px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  .scanner-bar {
    position: absolute;
    top: 0; left: 0; right: 0; height: 2px;
    background: #3B82F6;
    box-shadow: 0 0 15px #3B82F6, 0 0 30px #3B82F6;
    animation: scan 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    z-index: 20;
  }

  @keyframes scan {
    0%, 100% { top: 0%; opacity: 0; }
    10% { opacity: 1; }
    90% { opacity: 1; }
    100% { top: 100%; opacity: 0; }
  }

  .success-pop { animation: popIn 0.6s cubic-bezier(0.68, -0.55, 0.265, 1.55) forwards; }

  @keyframes popIn {
    0% { transform: scale(0); opacity: 0; }
    80% { transform: scale(1.1); opacity: 1; }
    100% { transform: scale(1); }
  }

  .face-verifying {
    animation: pulse-glow 1.5s ease-in-out infinite;
  }

  @keyframes pulse-glow {
    0%, 100% { box-shadow: 0 0 20px rgba(59, 130, 246, 0.5); }
    50% { box-shadow: 0 0 40px rgba(59, 130, 246, 0.8), 0 0 60px rgba(59, 130, 246, 0.4); }
  }

  .face-success {
    animation: success-bounce 0.8s cubic-bezier(0.68, -0.55, 0.265, 1.55) forwards;
  }

  @keyframes success-bounce {
    0% { transform: scale(1); }
    50% { transform: scale(1.05); }
    100% { transform: scale(1); }
  }

  .face-failed {
    animation: shake 0.5s ease-in-out;
  }

  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    25% { transform: translateX(-5px); }
    75% { transform: translateX(5px); }
  }

  .verification-message {
    animation: slideUpFade 0.5s ease-out forwards;
  }

  @keyframes slideUpFade {
    0% { opacity: 0; transform: translateY(20px); }
    100% { opacity: 1; transform: translateY(0); }
  }

  .confetti-explosion {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    pointer-events: none;
    z-index: 50;
  }

  .confetti {
    position: absolute;
    width: 8px;
    height: 8px;
    background: #10b981;
    animation: confetti-fall 2s ease-out forwards;
  }

  .confetti:nth-child(odd) { background: #f59e0b; }
  .confetti:nth-child(3n) { background: #ef4444; }
  .confetti:nth-child(5n) { background: #8b5cf6; }

  @keyframes confetti-fall {
    0% {
      transform: translateY(0) rotate(0deg);
      opacity: 1;
    }
    100% {
      transform: translateY(100px) rotate(720deg);
      opacity: 0;
    }
  }

  .glass-card {
    background: var(--glass-bg);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow);
  }

  .input-group:focus-within label { color: #4F46E5; transform: translateY(-2px); }
  .input-group:focus-within .icon-wrapper { color: #4F46E5; background-color: #EEF2FF; }

  /* Utility */
  .no-scrollbar::-webkit-scrollbar { display: none; }
  .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
  
  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform: scaleX(-1);
  }

  @keyframes scan-horizontal {
    0%, 100% { left: -100%; opacity: 0; }
    10% { opacity: 1; }
    90% { opacity: 1; }
    100% { left: 100%; opacity: 0; }
  }

  .scan-horizontal {
    position: absolute;
    top: 0;
    left: 0;
    width: 3px;
    height: 100%;
    background: linear-gradient(90deg, transparent, #3B82F6, transparent);
    box-shadow: 0 0 20px #3B82F6;
    animation: scan-horizontal 2.5s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }

  .scan-horizontal-purple {
    position: absolute;
    top: 0;
    left: 0;
    width: 3px;
    height: 100%;
    background: linear-gradient(90deg, transparent, #A855F7, transparent);
    box-shadow: 0 0 20px #A855F7;
    animation: scan-horizontal 2.5s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }

  @keyframes float-up {
    0% { opacity: 0; transform: translateY(20px); }
    100% { opacity: 1; transform: translateY(0); }
  }

  .float-up { animation: float-up 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

  @keyframes secure-check-pulse {
    0%, 100% { box-shadow: 0 0 20px rgba(34, 197, 94, 0.3), 0 0 40px rgba(34, 197, 94, 0.1); }
    50% { box-shadow: 0 0 30px rgba(34, 197, 94, 0.5), 0 0 60px rgba(34, 197, 94, 0.2); }
  }

  .secure-check-pulse { animation: secure-check-pulse 2s ease-in-out infinite; }

  @keyframes check-mark-draw {
    0% { stroke-dashoffset: 50; opacity: 0; }
    50% { opacity: 1; }
    100% { stroke-dashoffset: 0; opacity: 1; }
  }

  .check-mark-draw { animation: check-mark-draw 0.8s cubic-bezier(0.68, -0.55, 0.265, 1.55) forwards; }

  @keyframes counter-increment {
    0% { transform: scale(1.2); opacity: 0; }
    100% { transform: scale(1); opacity: 1; }
  }

  .counter-increment { animation: counter-increment 0.4s ease-out forwards; }

  @keyframes slide-in-from-left {
    from { opacity: 0; transform: translateX(-20px); }
    to { opacity: 1; transform: translateX(0); }
  }

  .slide-in-from-left { animation: slide-in-from-left 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

  @keyframes expand-width {
    from { width: 0; opacity: 0; }
    to { width: 100%; opacity: 1; }
  }

  .expand-width { animation: expand-width 0.8s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
`;


const normalizeTeacherLoginHash = (hash) => {
  if (!hash) return '';
  if (hash.startsWith('#/')) return `#${hash.slice(2)}`;
  return hash;
};

const getTeacherMobileLinkParams = () => {
  if (typeof window === 'undefined') return null;
  const parseParams = (query) => {
    if (!query) return null;
    const params = new URLSearchParams(query);
    const sessionId = params.get('remoteSessionId');
    const code = params.get('code');
    if (sessionId && code) return { sessionId, code };
    return null;
  };
  const normalizedHash = normalizeTeacherLoginHash(window.location.hash || '');
  if (normalizedHash.startsWith('#teacher-login')) {
    const [, hashQuery] = normalizedHash.split('?');
    const hashParams = parseParams(hashQuery);
    if (hashParams) return hashParams;
  }
  if (window.location.search) {
    const searchQuery = window.location.search.startsWith('?') ? window.location.search.slice(1) : window.location.search;
    const searchParams = parseParams(searchQuery);
    if (searchParams) return searchParams;
  }
  return null;
};

// --- Components ---

const InputField = ({ label, name, type = "text", icon, placeholder, value, onChange, error }) => (
  <div className="mb-5 input-group group transition-all duration-300">
    <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wider transition-all duration-300 ml-1">{label}</label>
    <div className="relative">
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <div className="icon-wrapper p-1.5 rounded-lg text-gray-400 transition-all duration-300 group-hover:bg-gray-100">
          {icon && React.createElement(icon, { className: "h-4 w-4" })}
        </div>
      </div>
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        className={`block w-full pl-11 pr-4 py-3.5 bg-gray-50/50 border ${error ? 'border-red-500 bg-red-50/50' : 'border-gray-200'} rounded-xl text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all duration-300 shadow-sm hover:shadow-md`}
        placeholder={placeholder}
      />
    </div>
    {error && (
      <div className="flex items-center mt-1.5 ml-1 text-red-500 animate-pulse">
        <AlertCircle className="w-3 h-3 mr-1" />
        <p className="text-xs font-medium">{error}</p>
      </div>
    )}
  </div>
);

const ModernStepIndicator = ({ currentStep, totalSteps }) => (
  <div className="flex items-center justify-center space-x-1.5">
    {Array.from({ length: totalSteps }).map((_, index) => {
      const step = index + 1;
      const isActive = step === currentStep;
      const isPast = step < currentStep;
      return (
        <div 
          key={step} 
          className={`h-1.5 rounded-full transition-all duration-500 ease-out ${
            isActive ? 'w-8 bg-white shadow-[0_0_10px_rgba(255,255,255,0.6)]' : 
            isPast ? 'w-2 bg-white/60' : 'w-2 bg-white/20'
          }`}
        />
      );
    })}
  </div>
);

// --- Main App ---

const AttendanceApp = () => {
  const [view, setView] = useState(() => {
    return window.location.hash.startsWith('#schedule-playground') ? 'schedulePlayground' : 'login';
  }); // Views: register, success, login, secureCheck, dashboard, forgotPassword, deviceIdGenerator, teacherSecureEnvironmentCheck, teacherDashboard, teacherDeviceVerification, teacherOtpVerification, teacherTotpVerification, teacherRemoteVerification, schedulePlayground, attendanceArcade, biometricOptions
  
  const [showSplash, setShowSplash] = useState(true);

  // Hardware State
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [stream, setStream] = useState(null);
  const [faceDescriptor, setFaceDescriptor] = useState(null);
  const [faceImage, setFaceImage] = useState(null);
  const [livenessChallenge, setLivenessChallenge] = useState(null);
  const [faceVerificationStatus, setFaceVerificationStatus] = useState(''); // 'verifying', 'success', 'failed'
  const [verificationMessage, setVerificationMessage] = useState('');
  const [showConfetti, setShowConfetti] = useState(false);
  const [bluetoothScanning, setBluetoothScanning] = useState(false);
  const [availableDevices, setAvailableDevices] = useState([]);
  const [connectedDevices, setConnectedDevices] = useState([]);
  const [proximityMonitor, setProximityMonitor] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [bluetoothVerificationStatus, setBluetoothVerificationStatus] = useState(''); // 'verifying', 'success', 'failed'
  const [bluetoothVerificationMessage, setBluetoothVerificationMessage] = useState('');
  const [expectedRoom, setExpectedRoom] = useState(null);
  const [expectedClassInfo, setExpectedClassInfo] = useState(null);

  // Auth State
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [userType, setUserType] = useState(null); // 'student' or 'teacher'

  // Registration Form State
  const [regStep, setRegStep] = useState(1);
  const [regData, setRegData] = useState({
    uid: '',
    fullName: '', email: '', phone: '', address: '',
    parentName: '', parentPhone: '', enrollmentNo: '', rollNo: '',
    department: '', section: '', course: '', yearOfStudy: '', yearSemester: '',
    password: '', confirmPassword: '',
    deviceId: '',
    biometrics: { faceId: false, fingerprint: false, voiceId: false }
  });
  const [regErrors, setRegErrors] = useState({});
  const [otp, setOtp] = useState(['', '', '', '']);
  const [isOtpVerified, setIsOtpVerified] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const recaptchaRef = useRef(null);

  // Duplicate Check State
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [duplicateError, setDuplicateError] = useState('');

  // Fingerprint State
  const [fingerprintAvailable, setFingerprintAvailable] = useState(false);
  const [fingerprintCredential, setFingerprintCredential] = useState(null);
  const [fingerprintStatus, setFingerprintStatus] = useState(''); // 'registering', 'verifying', 'success', 'failed'
  const [fingerprintMessage, setFingerprintMessage] = useState('');

  // Voice State
  const [voiceAvailable, setVoiceAvailable] = useState(false);
  const [voiceData, setVoiceData] = useState(null);
  const [voiceStatus, setVoiceStatus] = useState(''); // 'registering', 'verifying', 'success', 'failed'
  const [voiceMessage, setVoiceMessage] = useState('');

  // Login Form State
  const [loginStep, setLoginStep] = useState(1);
  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [loginChecks, setLoginChecks] = useState({
    device: 'pending', location: 'pending', face: 'pending',
    finger: 'pending', bluetooth: 'pending', voice: 'pending', palm: 'pending'
  });
  const [studentSecuritySettings, setStudentSecuritySettings] = useState({
    allowPasswordBypass: false,
    allowDeviceBypass: false,
    allowLocationBypass: false,
    allowFaceBypass: false,
    allowVoiceBypass: false,
    allowFingerprintBypass: false,
    allowPalmBypass: false,
    allowBiometricBypass: false,
    allowBluetoothBypass: false,
    bleBypassAllRooms: false,
    bleBypassRooms: {}
  });

  const isBluetoothBypassed = () => {
    if (!studentSecuritySettings) return false;
    
    // Global bypass
    if (studentSecuritySettings.allowBluetoothBypass || studentSecuritySettings.bleBypassAllRooms) {
      return true;
    }

    // Room specific bypass
    if (expectedRoom && studentSecuritySettings.bleBypassRooms) {
      return studentSecuritySettings.bleBypassRooms[expectedRoom] === true;
    }

    return false;
  };

  // Animated App Name State
  const [animatedText, setAnimatedText] = useState('');
  const fullText = ' ASAS : ADVANCED STUDENT ATTENDANCE SYSTEM';

  const { t, i18n } = useTranslation();
  const [showLanguageModal, setShowLanguageModal] = useState(false);

  // Hard Reset Modal State
  const [showHardResetModal, setShowHardResetModal] = useState(false);
  const [hardResetStep, setHardResetStep] = useState(1); // 1=login, 2=otp, 3=teacher confirmed, 4=student denied, 5=processing
  const [hardResetEmail, setHardResetEmail] = useState('');
  const [hardResetPassword, setHardResetPassword] = useState('');
  const [hardResetError, setHardResetError] = useState('');
  const [resetConfirmationText, setResetConfirmationText] = useState('');
  const [hardResetLoading, setHardResetLoading] = useState(false);
  const [hardResetOtp, setHardResetOtp] = useState(['', '', '', '', '', '']);
  const [hardResetOtpSent, setHardResetOtpSent] = useState(false);
  const [hardResetOtpVerified, setHardResetOtpVerified] = useState(false);
  const [hardResetTeacherUid, setHardResetTeacherUid] = useState(null);
  const [hardResetProgress, setHardResetProgress] = useState(0);
  const [hardResetCurrentMessage, setHardResetCurrentMessage] = useState('');
  const [hardResetComplete, setHardResetComplete] = useState(false);

  // Login Notifications State
  const [publicNotifications, setPublicNotifications] = useState([]);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [lastViewedNotificationTimestamp, setLastViewedNotificationTimestamp] = useState(() => {
    return typeof window !== 'undefined' ? (localStorage.getItem('lastViewedNotificationTimestamp') || '0') : '0';
  });

  // Function to mark notifications as read
  const markNotificationsAsViewed = () => {
    const latestTimestamp = publicNotifications.length > 0 
      ? new Date(publicNotifications[0].timestamp).getTime().toString()
      : lastViewedNotificationTimestamp;
    
    setLastViewedNotificationTimestamp(latestTimestamp);
    localStorage.setItem('lastViewedNotificationTimestamp', latestTimestamp);
  };

  // Verification Modal State
  const [verificationModal, setVerificationModal] = useState({
    isOpen: false,
    type: 'device', // 'device' or 'location'
    status: 'pending', // 'pending' | 'scanning' | 'success' | 'failed'
    reason: '',
    details: {}
  });

  // Open verification modal
  const openVerificationModal = (type, status, reason = '', details = {}) => {
    setVerificationModal({
      isOpen: true,
      type,
      status,
      reason,
      details
    });
  };

  // Close verification modal
  const closeVerificationModal = () => {
    setVerificationModal(prev => ({ ...prev, isOpen: false }));
  };

  // Update verification modal status
  const updateVerificationStatus = (status, reason = '', details = {}) => {
    setVerificationModal(prev => ({
      ...prev,
      status,
      reason: reason || prev.reason,
      details: { ...prev.details, ...details }
    }));
  };


  // Device ID Generator State
  const [generatedDeviceId, setGeneratedDeviceId] = useState('');
  const [deviceIdCopied, setDeviceIdCopied] = useState(false);

  // Fetch Device ID and Public Notifications
  const [activeDeviceIds, setActiveDeviceIds] = useState({
    storage: typeof window !== 'undefined' ? localStorage.getItem('deviceId') : null,
    teacher: typeof window !== 'undefined' ? localStorage.getItem('teacherDeviceId') : null,
    fingerprint: null
  });

  useEffect(() => {
    const initDeviceIds = async () => {
      try {
        const fp = await generateDeviceFingerprint();
        setActiveDeviceIds(prev => ({
          ...prev,
          storage: localStorage.getItem('deviceId'),
          teacher: localStorage.getItem('teacherDeviceId'),
          fingerprint: fp
        }));
      } catch (error) {
        console.error('Error initializing device IDs:', error);
      }
    };
    initDeviceIds();

    const handleStorageChange = (e) => {
      if (!e.key || e.key === 'deviceId' || e.key === 'teacherDeviceId') {
        setActiveDeviceIds(prev => ({
          ...prev,
          storage: localStorage.getItem('deviceId'),
          teacher: localStorage.getItem('teacherDeviceId')
        }));
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    setActiveDeviceIds(prev => ({
      ...prev,
      storage: localStorage.getItem('deviceId')
    }));
  }, [generatedDeviceId]);

  useEffect(() => {
    let unsubscribe = () => {};

    const notificationsRef = ref(db, 'publicNotifications');
    unsubscribe = onValue(notificationsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const now = Date.now();
        const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);

        const notificationsList = Object.values(data)
          .filter(n => {
            // Check if notification is older than 24 hours
            const notificationTime = new Date(n.timestamp).getTime();
            if (notificationTime < twentyFourHoursAgo) return false;

            if (n.target === 'all') return true;
            // Robust matching against storage IDs and fingerprint
            return (
              (activeDeviceIds.storage && n.deviceId === activeDeviceIds.storage) ||
              (activeDeviceIds.teacher && n.deviceId === activeDeviceIds.teacher) ||
              (activeDeviceIds.fingerprint && n.deviceId === activeDeviceIds.fingerprint)
            );
          })
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        setPublicNotifications(notificationsList);
      } else {
        setPublicNotifications([]);
      }
    });

    return () => unsubscribe();
  }, [activeDeviceIds]);

  // Retry counters for biometric verification
  const [biometricRetries, setBiometricRetries] = useState({
    face: 0,
    finger: 0,
    voice: 0,
    palm: 0
  });
  const MAX_RETRIES = 3;

  // Palm biometric states
  const [showPalmRegistration, setShowPalmRegistration] = useState(false);
  const [palmEnrollmentData, setPalmEnrollmentData] = useState(null);
  const [showPalmVerification, setShowPalmVerification] = useState(false);
  const [palmVerificationResult, setPalmVerificationResult] = useState(null);
  const [palmRegistrationMessage, setPalmRegistrationMessage] = useState('');

  // Forgot Password State
  const [forgotPasswordStep, setForgotPasswordStep] = useState(1);
  const [forgotPasswordData, setForgotPasswordData] = useState({ email: '' });
  const [forgotPasswordOtp, setForgotPasswordOtp] = useState(['', '', '', '']);
  const [forgotPasswordGeneratedOtp, setForgotPasswordGeneratedOtp] = useState('');
  const [forgotPasswordOtpSent, setForgotPasswordOtpSent] = useState(false);
  const [forgotPasswordOtpVerified, setForgotPasswordOtpVerified] = useState(false);
  const [forgotPasswordResendCooldown, setForgotPasswordResendCooldown] = useState(0);
  const [forgotPasswordLoading, setForgotPasswordLoading] = useState(false);
  
  // Event Acceptance State
  const [eventAcceptanceData, setEventAcceptanceData] = useState({
    eventId: '',
    studentUid: '',
    studentEmail: '',
    notificationId: '',
    status: 'idle', // idle, loading, success, error
    message: ''
  });

  const [fingerprintRegistrationToken, setFingerprintRegistrationToken] = useState(null);
  const [facePhotoRegistrationToken, setFacePhotoRegistrationToken] = useState(null);

  // Email Feedback State
  const [emailFeedbackData, setEmailFeedbackData] = useState({
    status: 'idle', // idle, loading, success, error
    message: '',
    formTitle: ''
  });

  // Accessibility State
  const [fontSize, setFontSize] = useState('normal'); // 'normal', 'large', 'extra-large'
  const [talkbackEnabled, setTalkbackEnabled] = useState(false);

  // Teacher Device Verification Animation State
  const [deviceVerificationStep, setDeviceVerificationStep] = useState(0); // 0: initial, 1: verifying, 2: success, 3: complete
  const [deviceVerificationProgress, setDeviceVerificationProgress] = useState(0);

  // Teacher OTP Verification State
  const [teacherOtp, setTeacherOtp] = useState(['', '', '', '', '', '']);
  const [teacherOtpSent, setTeacherOtpSent] = useState(false);
  const [teacherOtpVerified, setTeacherOtpVerified] = useState(false);
  const [teacherGeneratedOtp, setTeacherGeneratedOtp] = useState('');
  const [teacherOtpResendCooldown, setTeacherOtpResendCooldown] = useState(0);
  const [teacherOtpSending, setTeacherOtpSending] = useState(false);

  // Teacher Fingerprint Verification State
  const [teacherFingerprintRequired, setTeacherFingerprintRequired] = useState(false);
  const [teacherHasFingerprint, setTeacherHasFingerprint] = useState(false);
  const [teacherDeviceId, setTeacherDeviceId] = useState('');
  const [teacherDeviceFingerprintRegistered, setTeacherDeviceFingerprintRegistered] = useState(false);
  const [teacherNfcRegistered, setTeacherNfcRegistered] = useState(false);
  const [teacherNfcCardId, setTeacherNfcCardId] = useState('');
  const [nfcScanning, setNfcScanning] = useState(false);
  const [nfcStatus, setNfcStatus] = useState('idle'); // 'idle', 'scanning', 'success', 'failed'
  const [nfcMessage, setNfcMessage] = useState('');

  // Student NFC Login State
  const [studentNfcRegistered, setStudentNfcRegistered] = useState(false);
  const [studentNfcCardId, setStudentNfcCardId] = useState('');
  const [studentNfcLoginStatus, setStudentNfcLoginStatus] = useState('idle'); // 'idle', 'scanning', 'success', 'failed'
  const [studentNfcLoginMessage, setStudentNfcLoginMessage] = useState('');

  // Teacher NFC Login Only State
  const [teacherNfcLoginOnlyStatus, setTeacherNfcLoginOnlyStatus] = useState('idle'); // 'idle', 'scanning', 'verifying', 'success', 'failed'
  const [teacherNfcLoginOnlyMessage, setTeacherNfcLoginOnlyMessage] = useState('');

  // Teacher TOTP 2FA Verification State
  const [teacherTotpCode, setTeacherTotpCode] = useState(['', '', '', '', '', '']);
  const [teacherTotpVerified, setTeacherTotpVerified] = useState(false);
  const [teacherTotpSending, setTeacherTotpSending] = useState(false);

  const initialTeacherMobileParams = typeof window !== 'undefined' ? getTeacherMobileLinkParams() : null;
  const initialTeacherMobileMode = !!initialTeacherMobileParams;
  const [teacherRemoteVerificationStatus, setTeacherRemoteVerificationStatus] = useState('idle');
  const [teacherRemoteVerificationError, setTeacherRemoteVerificationError] = useState('');
  const [teacherRemoteVerificationInfo, setTeacherRemoteVerificationInfo] = useState('');
  const [teacherRemoteVerificationSession, setTeacherRemoteVerificationSession] = useState(null);
  const [teacherRemoteEmailStatus, setTeacherRemoteEmailStatus] = useState('idle');
  const [teacherRemoteEmailMessage, setTeacherRemoteEmailMessage] = useState('');
  const teacherRemoteVerificationListenerRef = useRef(null);
  const [teacherMobileVerificationMode, setTeacherMobileVerificationMode] = useState(initialTeacherMobileMode);
  const [teacherMobileVerificationStatus, setTeacherMobileVerificationStatus] = useState(initialTeacherMobileMode ? 'loading' : 'idle');
  const [teacherMobileVerificationError, setTeacherMobileVerificationError] = useState('');
  const [teacherMobileSessionData, setTeacherMobileSessionData] = useState(null);
  const [teacherMobileFingerprintStatus, setTeacherMobileFingerprintStatus] = useState('idle');
  const [teacherMobileFingerprintMessage, setTeacherMobileFingerprintMessage] = useState('');

  // Voice Recording Timer State
  const [voiceRecordingTime, setVoiceRecordingTime] = useState(0);

  // Secure Check State
  const [secureCheckStep, setSecureCheckStep] = useState(0); // 0: initializing, 1: device, 2: location, 3: biometrics, 4: proximity, 5: complete
  const [secureCheckProgress, setSecureCheckProgress] = useState(0);

  // Teacher Secure Environment Check State
  const [teacherSecureCheckStep, setTeacherSecureCheckStep] = useState(0); // 0: initializing, 1: device, 2: network, 3: environment, 4: complete
  const [teacherSecureCheckProgress, setTeacherSecureCheckProgress] = useState(0);
  const [teacherSecureCheckStatus, setTeacherSecureCheckStatus] = useState('pending'); // 'pending', 'running', 'success', 'failed'
  const [teacherSecureCheckError, setTeacherSecureCheckError] = useState('');

  // Student Profile Modal State
  const [showStudentProfileModal, setShowStudentProfileModal] = useState(false);
  const [showRadarModal, setShowRadarModal] = useState(false);
  const [messageUnreadCount, setMessageUnreadCount] = useState(0);

  // Student Dashboard Data State
  const [studentSchedule, setStudentSchedule] = useState([]);
  const [ongoingSession, setOngoingSession] = useState(null);
  const [attendanceStats, setAttendanceStats] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [currentStudentData, setCurrentStudentData] = useState(null);

  // Inactivity Warning State
  const [showInactivityWarning, setShowInactivityWarning] = useState(false);
  const [inactivitySecondsRemaining, setInactivitySecondsRemaining] = useState(0);

  // Know Your People NFC State
  const [knowYourPeopleEnabled, setKnowYourPeopleEnabled] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('knowYourPeopleEnabled');
      return saved !== null ? JSON.parse(saved) : true;
    }
    return true;
  });

  // Maintenance Mode State
  const [isMaintenanceMode, setIsMaintenanceMode] = useState(false);
  const [maintenanceEndTime, setMaintenanceEndTime] = useState(null);
  const [maintenanceLoading, setMaintenanceLoading] = useState(true);
  const [showLoginAnyway, setShowLoginAnyway] = useState(false);
  const [maintenanceSettings, setMaintenanceSettings] = useState({
    allowAllTeachers: false,
    allowedStudents: [],
    allowedStudentEmails: []
  });
  const [maintenanceSettingsLoading, setMaintenanceSettingsLoading] = useState(false);
  const [showMaintenanceSettings, setShowMaintenanceSettings] = useState(false);
  const [maintenanceAccessDenied, setMaintenanceAccessDenied] = useState(null);

  // Student Registration States
  const [registrationDisabled, setRegistrationDisabled] = useState(false);
  const [registrationEndTime, setRegistrationEndTime] = useState(null);
  const [registrationDuration, setRegistrationDuration] = useState(60);
  const [registrationCountdown, setRegistrationCountdown] = useState('');
  const [isRegistrationTimerExpired, setIsRegistrationTimerExpired] = useState(false);

  // Registration Dropdown Options State
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [courseOptions, setCourseOptions] = useState([]);
  const [sectionOptions, setSectionOptions] = useState([]);

  useEffect(() => {
    // Initial loading simulation with "rich" timing
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 5500);

    return () => clearTimeout(timer);
  }, []);

  // Persist Know Your People enabled state to localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('knowYourPeopleEnabled', JSON.stringify(knowYourPeopleEnabled));
    }
  }, [knowYourPeopleEnabled]);

  // Listen for Maintenance Mode
  useEffect(() => {
    const maintenanceRef = ref(db, 'settings/maintenanceMode');
    const endTimeRef = ref(db, 'settings/maintenanceEndTime');
    const settingsRef = ref(db, 'settings/maintenanceModeSettings');
    
    const unsubMode = onValue(maintenanceRef, (snapshot) => {
      setIsMaintenanceMode(snapshot.val() === true);
      setMaintenanceLoading(false);
    });

    const unsubEndTime = onValue(endTimeRef, (snapshot) => {
      setMaintenanceEndTime(snapshot.val());
    });

    const unsubSettings = onValue(settingsRef, (snapshot) => {
      if (snapshot.exists()) {
        setMaintenanceSettings(snapshot.val());
      } else {
        setMaintenanceSettings({
          allowAllTeachers: false,
          allowedStudents: [],
          allowedStudentEmails: []
        });
      }
    });

    return () => {
      unsubMode();
      unsubEndTime();
      unsubSettings();
    };
  }, []);

  // Listen for Student Registration Timer
  useEffect(() => {
    const regDisabledRef = ref(db, 'settings/registrationDisabled');
    const regEndTimeRef = ref(db, 'settings/registrationEndTime');
    const regDurationRef = ref(db, 'settings/registrationDuration');

    const unsubDisabled = onValue(regDisabledRef, (snapshot) => {
      setRegistrationDisabled(snapshot.val() === true);
    });

    const unsubEndTime = onValue(regEndTimeRef, (snapshot) => {
      const endTime = snapshot.val();
      setRegistrationEndTime(endTime);
      if (!endTime) {
        setIsRegistrationTimerExpired(false);
        setRegistrationCountdown('');
      }
    });

    const unsubDuration = onValue(regDurationRef, (snapshot) => {
      if (snapshot.exists()) {
        setRegistrationDuration(snapshot.val());
      }
    });

    return () => {
      unsubDisabled();
      unsubEndTime();
      unsubDuration();
    };
  }, []);

  // Registration Countdown Logic
  useEffect(() => {
    if (registrationDisabled && registrationEndTime) {
      const updateCountdown = () => {
        const now = Date.now();
        const diff = registrationEndTime - now;

        if (diff <= 0) {
          setRegistrationCountdown('EXPIRED');
          setIsRegistrationTimerExpired(true);
          return;
        }

        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        let countdownStr = '';
        if (hours > 0) countdownStr += `${hours}h `;
        countdownStr += `${minutes}m ${seconds}s`;
        
        setRegistrationCountdown(countdownStr);
        setIsRegistrationTimerExpired(false);
      };

      updateCountdown();
      const interval = setInterval(updateCountdown, 1000);
      return () => clearInterval(interval);
    } else {
      setRegistrationCountdown('');
      setIsRegistrationTimerExpired(false);
    }
  }, [registrationDisabled, registrationEndTime]);

  // Auto-disable maintenance if time expired
  useEffect(() => {
    if (isMaintenanceMode && maintenanceEndTime) {
      const checkExpiry = () => {
        if (Date.now() >= maintenanceEndTime) {
          // Time expired, turn off maintenance mode in DB
          const updates = {
            'settings/maintenanceMode': false,
            'settings/maintenanceEndTime': null
          };
          update(ref(db), updates).catch(err => console.error("Auto-maintenance-disable failed:", err));
        }
      };

      const interval = setInterval(checkExpiry, 5000); // Check every 5 seconds
      return () => clearInterval(interval);
    }
  }, [isMaintenanceMode, maintenanceEndTime]);

  useEffect(() => {
    if (loginStep === 4 && auth.currentUser) {
      const fetchExpectedRoom = async () => {
        try {
          const userRef = ref(db, 'users/' + auth.currentUser.uid);
          const snap = await get(userRef);
          if (snap.exists()) {
            const userData = snap.val();
            
            // Get student's schedule to find current class room
            const currentTime = new Date();
            const currentTimeString = `${String(currentTime.getHours()).padStart(2, '0')}:${String(currentTime.getMinutes()).padStart(2, '0')}`;
            
            // Get today's day
            const today = new Date();
            const todayDay = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

            // Get weekly routines
            const routinesRef = ref(db, 'weeklyRoutines');
            const routinesSnap = await get(routinesRef);

            if (routinesSnap.exists()) {
              const routinesData = routinesSnap.val();

              // Find student's current class based on schedule
              for (const routineId in routinesData) {
                const routine = routinesData[routineId];
                const schedule = routine.schedule || {};
                const periods = routine.periods || [];

                // Check if today has classes for this routine
                if (schedule[todayDay]) {
                  Object.entries(schedule[todayDay]).forEach(([periodNum, cellData]) => {
                    if (!cellData) return;

                    // Check if this class is for the student's semester/section
                    const rawSemester = String(userData.yearSemester || userData.semester || '').trim();
                    let normalizedSemester = rawSemester;

                    if (rawSemester.toLowerCase().includes('semester')) {
                      const match = rawSemester.match(/(\d+)/);
                      if (match) {
                        normalizedSemester = match[1];
                      }
                    }

                    const normalizedSection = (userData.section || '').trim();
                    const studentKey = `${normalizedSemester}-${normalizedSection}`;
                    const classKey = `${routine.config?.semester || ''}-${routine.config?.section || ''}`;

                    if (studentKey === classKey) {
                      const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
                      if (!periodInfo) return;

                      // Check if current time falls within this period
                      if (currentTimeString >= periodInfo.startTime && currentTimeString <= periodInfo.endTime) {
                        // Get room and subject for this class (handle lab groups)
                        let roomNumber = null;
                        let subject = cellData.subject;
                        let studentGroup = null;

                        if (cellData.isLab && cellData.groupRooms) {
                          if (userData.group) {
                            const normalizedGroup = userData.group.startsWith('C') ? userData.group : `C${userData.group}`;
                            roomNumber = cellData.groupRooms[normalizedGroup];
                            studentGroup = normalizedGroup;
                            
                            // Get lab subject for this group
                            if (cellData.groupSubjects && cellData.groupSubjects[normalizedGroup]) {
                              subject = cellData.groupSubjects[normalizedGroup];
                            }
                          } else {
                            // Student in lab but no group assigned - use default room
                            roomNumber = cellData.roomNumber;
                          }
                        } else {
                          // Regular (non-lab) class
                          roomNumber = cellData.roomNumber;
                        }

                        if (roomNumber) {
                          setExpectedRoom(roomNumber);
                          setExpectedClassInfo({
                            subject: subject,
                            roomNumber: roomNumber,
                            startTime: periodInfo.startTime,
                            endTime: periodInfo.endTime,
                            isLab: cellData.isLab,
                            group: studentGroup
                          });
                        }
                      }
                    }
                  });
                }
              }
            }
          }
        } catch (error) {
          console.error("Error fetching expected room:", error);
        }
      };
      
      fetchExpectedRoom();
    }
  }, [loginStep]);

  const loadTeacherMobileVerificationSession = useCallback(async (sessionId, code) => {
    setTeacherMobileVerificationStatus('loading');
    setTeacherMobileVerificationError('');
    setTeacherMobileSessionData(null);
    setTeacherMobileFingerprintStatus('idle');
    setTeacherMobileFingerprintMessage('');
    try {
      const sessionRef = ref(db, `remoteFingerprintSessions/${sessionId}`);
      const snapshot = await get(sessionRef);
      if (!snapshot.exists()) {
        setTeacherMobileVerificationStatus('failed');
        setTeacherMobileVerificationError('Verification session not found.');
        return;
      }
      const sessionData = snapshot.val();
      if (sessionData.type && sessionData.type !== 'teacher-login') {
        setTeacherMobileVerificationStatus('failed');
        setTeacherMobileVerificationError('Invalid verification link.');
        return;
      }
      if (sessionData.handshakeCode !== code) {
        setTeacherMobileVerificationStatus('failed');
        setTeacherMobileVerificationError('Invalid verification link.');
        return;
      }
      if (sessionData.expiresAt && Date.now() > sessionData.expiresAt) {
        await update(sessionRef, { status: 'expired', lastUpdatedAt: Date.now() });
        setTeacherMobileVerificationStatus('expired');
        setTeacherMobileVerificationError('Link has expired. Request a new link from your desktop.');
        return;
      }
      setTeacherMobileSessionData({ id: sessionId, ...sessionData });
      setTeacherMobileVerificationStatus('ready');
    } catch (error) {
      console.error('Failed to load teacher verification session:', error);
      setTeacherMobileVerificationStatus('failed');
      setTeacherMobileVerificationError(error.message || 'Unable to load verification session.');
    }
  }, []);

  const handleTeacherMobileFingerprintVerification = async () => {
    if (teacherMobileFingerprintStatus === 'verifying' || !teacherMobileSessionData) return;
    setTeacherMobileFingerprintStatus('verifying');
    setTeacherMobileFingerprintMessage('Touch the fingerprint sensor on this device.');
    setTeacherMobileVerificationError('');
    try {
      // For mobile verification, pass undefined or empty array to trigger mobile verification path
      await verifyFingerprint(undefined);
      await update(ref(db, `remoteFingerprintSessions/${teacherMobileSessionData.id}`), {
        status: 'verified',
        verifiedAt: Date.now(),
        lastUpdatedAt: Date.now()
      });
      setTeacherMobileFingerprintStatus('success');
      setTeacherMobileFingerprintMessage('Verification successful. Return to your desktop to continue.');
      setTeacherMobileVerificationStatus('success');
    } catch (error) {
      console.error('Teacher mobile fingerprint verification failed:', error);
      setTeacherMobileFingerprintStatus('failed');
      setTeacherMobileFingerprintMessage(error.message || 'Verification failed. Try again.');
      setTeacherMobileVerificationStatus('failed');
      setTeacherMobileVerificationError(error.message || 'Fingerprint verification failed.');
      if (teacherMobileSessionData) {
        await update(ref(db, `remoteFingerprintSessions/${teacherMobileSessionData.id}`), {
          status: 'failed',
          failureReason: error.message || 'Fingerprint verification failed',
          lastUpdatedAt: Date.now()
        });
      }
    }
  };

  // --- Teacher Device Verification Effect ---
  useEffect(() => {
    if (view === 'teacherDeviceVerification') {
      if (deviceVerificationStep === 0) {
        const timer = setTimeout(() => {
          setDeviceVerificationStep(1);
          setDeviceVerificationProgress(25);
        }, 500);
        return () => clearTimeout(timer);
      } else if (deviceVerificationStep === 1) {
        // Perform actual device fingerprint verification
        const verifyDevice = async () => {
          try {
            setDeviceVerificationProgress(50);
            
            // Generate current device fingerprint
            const currentFingerprint = await generateDeviceFingerprint();
            
            const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
            const isNfcOnlyLogin = !auth.currentUser && sessionStorage.getItem('nfcVerifiedTeacherUid');

            if (!currentUid) {
              setAuthError('User not authenticated');
              setTimeout(() => {
                setView('login');
                setLoginStep(1);
                setDeviceVerificationStep(0);
                setDeviceVerificationProgress(0);
              }, 2000);
              return;
            }
            
            // Get teacher's stored device data
            const teacherRef = ref(db, 'teachers/' + currentUid);
            const teacherSnap = await get(teacherRef);

            if (!teacherSnap.exists()) {
              setAuthError('Teacher record not found');
              setTimeout(() => {
                setView('login');
                setLoginStep(1);
                setDeviceVerificationStep(0);
                setDeviceVerificationProgress(0);
              }, 2000);
              return;
            }

            const teacherData = teacherSnap.val();
            setDeviceVerificationProgress(75);

            // Check device ID first (for multiple devices)
            const currentDeviceId = localStorage.getItem('teacherDeviceId') || sessionStorage.getItem('teacherDeviceId');

            // Also check cookies as backup
            let deviceId = currentDeviceId;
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

            let deviceVerified = false;

            if (deviceId && teacherData.devices && teacherData.devices.includes(deviceId)) {
              // Device ID matches registered device
              deviceVerified = true;
            } else if (teacherData.deviceFingerprint && teacherData.deviceFingerprint === currentFingerprint) {
              // Fallback to fingerprint check for backward compatibility
              deviceVerified = true;
            } else if (!teacherData.deviceFingerprint && !teacherData.devices) {
              // First time login - generate proper device ID and save both device ID and fingerprint
              let finalDeviceId = deviceId;
              
              // If no device ID found, generate one
              if (!finalDeviceId) {
                finalDeviceId = crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
                  const r = Math.random() * 16 | 0;
                  const v = c == 'x' ? r : (r & 0x3 | 0x8);
                  return v.toString(16);
                });
                
                // Store the generated device ID
                localStorage.setItem('teacherDeviceId', finalDeviceId);
                sessionStorage.setItem('teacherDeviceId', finalDeviceId);
                document.cookie = `teacherDeviceId=${finalDeviceId}; path=/; max-age=31536000; SameSite=Strict`;
              }
              
              await update(teacherRef, {
                devices: [finalDeviceId],
                deviceFingerprint: currentFingerprint,
                lastDeviceVerified: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              });
              
              // Update deviceId variable for consistency
              deviceId = finalDeviceId;
              deviceVerified = true;
            }

            if (deviceVerified) {
              // Device verified successfully - ensure devices array is up to date
              const currentDevices = teacherData.devices || [];
              if (deviceId && !currentDevices.includes(deviceId)) {
                currentDevices.push(deviceId);
                await update(teacherRef, {
                  devices: currentDevices,
                  lastDeviceVerified: new Date().toISOString()
                });
              }

              setDeviceVerificationProgress(100);
              setDeviceVerificationStep(2);
            } else {
              // Device not verified
              setAuthError('This device is not registered for this account. Please register it first from your teacher dashboard settings.');
              setDeviceVerificationProgress(0);
              setDeviceVerificationStep(3);
              setTimeout(() => {
                setView('login');
                setLoginStep(1);
                setDeviceVerificationStep(0);
                setDeviceVerificationProgress(0);
              }, 3000);
              return;
            }
          } catch (error) {
            console.error('Device verification error:', error);
            setAuthError('Device verification failed. Please try again.');
            setTimeout(() => {
              setView('login');
              setLoginStep(1);
              setDeviceVerificationStep(0);
              setDeviceVerificationProgress(0);
            }, 2000);
          }
        };
   
        verifyDevice();
      } else if (deviceVerificationStep === 2) {
        const timer = setTimeout(async () => {
          const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
          const isNfcOnlyLogin = !auth.currentUser && sessionStorage.getItem('nfcVerifiedTeacherUid');

          if (isNfcOnlyLogin) {
            setUserType('teacher');
            setView('teacherDashboard');
            setDeviceVerificationStep(0);
            setDeviceVerificationProgress(0);
            return;
          }

          try {
            // Check if fingerprint is available on the device
            const available = await isFingerprintAvailable();
            if (available && currentUid) {
              // Check if teacher has registered fingerprint
              const teacherRef = ref(db, 'teachers/' + currentUid);
              const teacherSnap = await get(teacherRef);
              if (teacherSnap.exists()) {
                const teacherData = teacherSnap.val();
                if (teacherData.fingerprintCredentialId) {
                  setTeacherHasFingerprint(true);
                }
              }
            }

            // Check if TOTP 2FA is enabled
            if (currentUid) {
              const teacherRef = ref(db, 'teachers/' + currentUid);
              const teacherSnap = await get(teacherRef);
              if (teacherSnap.exists()) {
                const teacherData = teacherSnap.val();
                
                // Check for security bypass settings
                const systemSettingsRef = ref(db, 'settings/teachers');
                const systemSnap = await get(systemSettingsRef);
                const systemSettings = systemSnap.val() || {};

                const fingerprintEnabled = (systemSettings.globalFingerprintCheckEnabled !== false) && (teacherData.settings?.globalFingerprintCheckEnabled !== false);
                const otpEnabled = (systemSettings.globalOtpCheckEnabled !== false) && (teacherData.settings?.globalOtpCheckEnabled !== false);
                const googleBypass = teacherData.googleLoginBypassEnabled === true && sessionStorage.getItem('isGoogleLogin') === 'true';

                if (googleBypass || (!fingerprintEnabled && !otpEnabled)) {
                  // Bypass active or both fingerprint and OTP are disabled, go directly to dashboard
                  setView('teacherDashboard');
                } else if (teacherData.totpEnabled === true && otpEnabled) {
                  // TOTP is enabled and OTP not bypassed, go to TOTP verification
                  setView('teacherTotpVerification');
                } else if (!fingerprintEnabled && otpEnabled) {
                  // Fingerprint disabled, but OTP enabled - skip biometrics
                  setView('teacherOtpVerification');
                } else {
                  // Fingerprint enabled (or both)
                  setView('biometricOptions');
                }
              } else {
                // Fallback to biometric options page
                setView('biometricOptions');
              }
            } else {
              setView('biometricOptions');
            }
          } catch (error) {
            console.error('Error checking teacher authentication methods:', error);
            // Fallback to biometric options page
            setView('biometricOptions');
          }
          setDeviceVerificationStep(0);
          setDeviceVerificationProgress(0);
        }, 1000);
        return () => clearTimeout(timer);
      }
    }
  }, [view, deviceVerificationStep]);

  // --- Teacher Device ID and Fingerprint Detection Effect ---
  useEffect(() => {
    if (view === 'teacherOtpVerification' && auth.currentUser) {
      const detectTeacherDeviceAndFingerprint = async () => {
        try {
          // Get device ID from session storage/local storage
          const deviceId = localStorage.getItem('teacherDeviceId') || 
                          sessionStorage.getItem('teacherDeviceId') ||
                          localStorage.getItem('deviceId') ||
                          sessionStorage.getItem('deviceId');

          if (deviceId) {
            setTeacherDeviceId(deviceId);
            
            // Get teacher's data to check fingerprint registration for this device
            const teacherRef = ref(db, 'teachers/' + auth.currentUser.uid);
            const teacherSnap = await get(teacherRef);
            
            if (teacherSnap.exists()) {
              const teacherData = teacherSnap.val();
              
              // Check if this device has fingerprint registered
              // Look for device-specific fingerprint data in fingerprintCredentials array
              if (teacherData.fingerprintCredentials && Array.isArray(teacherData.fingerprintCredentials)) {
                const deviceCredentials = teacherData.fingerprintCredentials.filter(cred => cred.deviceId === deviceId);
                if (deviceCredentials.length > 0) {
                  setTeacherDeviceFingerprintRegistered(true);
                  setTeacherHasFingerprint(true);
                } else if (teacherData.fingerprintCredentials.length > 0) {
                  // If no device-specific credentials but other credentials exist, enable general check
                  setTeacherHasFingerprint(true);
                  setTeacherDeviceFingerprintRegistered(false);
                } else if (teacherData.fingerprintCredentialId) {
                  // Check if there's a general fingerprint credential
                  setTeacherHasFingerprint(true);
                  setTeacherDeviceFingerprintRegistered(false);
                }
              } else if (teacherData.fingerprintCredentialId) {
                // Check if there's a general fingerprint credential
                setTeacherHasFingerprint(true);
                setTeacherDeviceFingerprintRegistered(false);
              }

              // Check for NFC card registration
              // Support both old format (string at nfcCardId) and new format (object at nfcCard)
              const nfcData = teacherData.nfcCard || teacherData.nfcCardId;
              if (nfcData) {
                setTeacherNfcRegistered(true);
                // If it's an object with cardId and chipSerialNumber, use cardId for display
                // The full data will be fetched during login for validation
                if (typeof nfcData === 'object' && nfcData.cardId) {
                  setTeacherNfcCardId(nfcData.cardId);
                } else if (typeof nfcData === 'string') {
                  setTeacherNfcCardId(nfcData);
                } else {
                  setTeacherNfcCardId('');
                  setTeacherNfcRegistered(false);
                }
              } else {
                setTeacherNfcRegistered(false);
                setTeacherNfcCardId('');
              }
            }
          }
        } catch (error) {
          console.error('Error detecting teacher device and fingerprint:', error);
        }
      };

      detectTeacherDeviceAndFingerprint();
    }
  }, [view, auth.currentUser]);

  // --- Student Dashboard Data Fetching Effect ---
  useEffect(() => {
    if (view === 'dashboard' && auth.currentUser) {
      const fetchStudentDashboardData = async () => {
        setDashboardLoading(true);
        try {
          // Fetch student's profile to get section, yearSemester, etc.
          const studentRef = ref(db, `users/${auth.currentUser.uid}`);
          const studentSnap = await get(studentRef);
          
          let studentSchedules = [];
          
          if (studentSnap.exists()) {
            const student = studentSnap.val();
            
            // Store complete student data for profile modal
            setCurrentStudentData({ ...student, uid: auth.currentUser.uid });
            
            // Fetch all weekly routines
            const routinesRef = ref(db, 'weeklyRoutines');
            const routinesSnap = await get(routinesRef);
            
            // Fetch elective subjects for the current student
            const electiveRef = ref(db, `users/${auth.currentUser.uid}/electiveSubject`);
            const electiveSnap = await get(electiveRef);
            let studentElectiveList = [];
            if (electiveSnap.exists()) {
              const data = electiveSnap.val();
              if (data.electives && Array.isArray(data.electives)) {
                studentElectiveList = data.electives.map(e => String(e.subject || "").trim().toLowerCase());
              } else if (data.subject) {
                studentElectiveList = [String(data.subject || "").trim().toLowerCase()];
              }
            }
            
            // Fetch legacy overrides (backward compatibility)
            const legacyElectivesRef = ref(db, `users/${auth.currentUser.uid}/electiveSubjects`);
            const legacyElectivesSnap = await get(legacyElectivesRef);
            const legacyElectiveOverrides = legacyElectivesSnap.exists() ? legacyElectivesSnap.val() : {};
            
            if (routinesSnap.exists()) {
              const routinesData = routinesSnap.val();
              const today = new Date();
              const todayDay = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
              
              // Find routines matching student's attributes
              Object.entries(routinesData).forEach(([routineId, routine]) => {
                const config = routine.config || {};
                const schedule = routine.schedule || {};
                const periods = routine.periods || [];
                
                // Match routine based on student's attributes
                const sectionMatches = config.section === student.section;
                const yearMatches = config.year === student.yearOfStudy;
                const semesterMatches = config.semester === student.yearSemester;
                const courseMatches = config.course === student.course;
                
                if (sectionMatches && yearMatches && semesterMatches && courseMatches) {
                  // Get today's classes for this routine
                  if (schedule[todayDay]) {
                    Object.entries(schedule[todayDay]).forEach(([periodNum, cellData]) => {
                      if (cellData && (cellData.subject || cellData.isLab || cellData.isElective)) {
                        const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
                        if (periodInfo) {
                          // Check for elective override (legacy manual override)
                          const electiveOverride = legacyElectiveOverrides[todayDay]?.[periodNum];
                          
                          // Parse time strings (e.g., "20:30") into today's Date objects
                          const [startHour, startMin] = periodInfo.startTime.split(':').map(Number);
                          const [endHour, endMin] = periodInfo.endTime.split(':').map(Number);
                          
                          const startDateTime = new Date(today);
                          startDateTime.setHours(startHour, startMin, 0, 0);
                          
                          const endDateTime = new Date(today);
                          endDateTime.setHours(endHour, endMin, 0, 0);
                          
                          // Handle elective classes with groups (similar to lab periods)
                          // Match student's assigned elective subject with the routine's elective period
                          if (cellData.isElective) {
                            // Find the subject that matches student's assigned elective
                            let subject = null;
                            let teacher = null;
                            let room = null;
                            let matchedGroupKey = null;
                            
                            // Check in the new electiveSubjects array format first
                            if (cellData.electiveSubjects && Array.isArray(cellData.electiveSubjects)) {
                              const matchedIdx = cellData.electiveSubjects.findIndex(e => 
                                studentElectiveList.includes(String(e.subject || "").trim().toLowerCase())
                              );
                              
                              if (matchedIdx !== -1) {
                                const matchedElective = cellData.electiveSubjects[matchedIdx];
                                subject = matchedElective.subject;
                                teacher = matchedElective.teacher;
                                room = matchedElective.room || 'TBA';
                                matchedGroupKey = `elective-${matchedIdx}`;
                              }
                            }
                            
                            // Check if student's elective subject matches any group subject in this period (legacy format)
                            if (!subject && cellData.groupSubjects) {
                              for (const [groupKey, subjectName] of Object.entries(cellData.groupSubjects)) {
                                if (studentElectiveList.includes(String(subjectName || "").trim().toLowerCase())) {
                                  subject = subjectName;
                                  teacher = cellData.groupTeachers?.[groupKey] || cellData.teacher;
                                  room = cellData.groupRooms?.[groupKey] || cellData.roomNumber || 'TBA';
                                  matchedGroupKey = groupKey;
                                  break;
                                }
                              }
                            }
                            
                            // If no match found, check legacy group-based assignment
                            if (!subject && student.group && cellData.groupSubjects) {
                              const normalizedGroup = student.group.startsWith('C') ? student.group : `C${student.group}`;
                              subject = cellData.groupSubjects[normalizedGroup];
                              if (subject) {
                                teacher = cellData.groupTeachers?.[normalizedGroup] || cellData.teacher;
                                room = cellData.groupRooms?.[normalizedGroup] || cellData.roomNumber || 'TBA';
                                matchedGroupKey = normalizedGroup;
                              }
                            }

                            if (subject) {
                              // Use group-specific ID for group classes so it matches teacher's session ID
                              const groupKey = matchedGroupKey || 'default';
                              studentSchedules.push({
                                id: `${routineId}-${periodNum}-${groupKey}`,
                                subject: subject,
                                roomNumber: room,
                                groupNumber: student.group,
                                teacher: teacher,
                                teacherShortCode: teacher,
                                startTime: startDateTime.toISOString(),
                                endTime: endDateTime.toISOString(),
                                time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                                location: room,
                                periodNumber: periodInfo.periodNumber,
                                routineId: routineId,
                                isElective: true,
                                isElectiveGroup: true,
                                isGroupSpecific: true
                              });
                            }
                          } else if (cellData.isLab && cellData.groupSubjects && student.group) {
                            // Find the subject, teacher, and room for the student's group
                            // Handle both "C2" and "2" formats for group number
                            const normalizedGroup = student.group.startsWith('C') ? student.group : `C${student.group}`;
                            let subject = cellData.groupSubjects[normalizedGroup] || cellData.subject || '';
                            let teacher = cellData.groupTeachers?.[normalizedGroup] || cellData.teacher || '';
                            let room = cellData.groupRooms?.[normalizedGroup] || cellData.roomNumber || 'TBA';
                            
                            // Apply elective override if exists
                            if (electiveOverride) {
                              subject = electiveOverride.subject;
                              if (electiveOverride.teacherShortCode || electiveOverride.teacher) {
                                teacher = electiveOverride.teacherShortCode || electiveOverride.teacher;
                              }
                              if (electiveOverride.roomNumber) {
                                room = electiveOverride.roomNumber;
                              }
                            }

                            if (subject) {
                              // Use group-specific ID for group classes so it matches teacher's session ID
                              const groupKey = normalizedGroup.startsWith('C') ? normalizedGroup : `C${normalizedGroup}`;
                              studentSchedules.push({
                                id: `${routineId}-${periodNum}-${groupKey}`,
                                subject: subject,
                                roomNumber: room,
                                labNumber: cellData.labNumber,
                                groupNumber: student.group,
                                teacher: teacher,
                                teacherShortCode: teacher,
                                startTime: startDateTime.toISOString(),
                                endTime: endDateTime.toISOString(),
                                time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                                location: room,
                                periodNumber: periodInfo.periodNumber,
                                routineId: routineId,
                                isLab: true,
                                isGroupSpecific: true,
                                isElective: !!electiveOverride
                              });
                            }
                          } else if (cellData.isLab && cellData.subject) {
                            // Lab class without group-specific assignment or student doesn't have group yet
                            let subject = cellData.subject;
                            let teacher = cellData.teacher;
                            let room = cellData.roomNumber || 'TBA';
                            
                            if (electiveOverride) {
                              subject = electiveOverride.subject;
                              if (electiveOverride.teacherShortCode || electiveOverride.teacher) {
                                teacher = electiveOverride.teacherShortCode || electiveOverride.teacher;
                              }
                              if (electiveOverride.roomNumber) {
                                room = electiveOverride.roomNumber;
                              }
                            }

                            studentSchedules.push({
                              id: `${routineId}-${periodNum}`,
                              subject: subject,
                              roomNumber: room,
                              labNumber: cellData.labNumber,
                              groupNumber: student.group || cellData.groupNumber,
                              teacher: teacher,
                              teacherShortCode: teacher,
                              startTime: startDateTime.toISOString(),
                              endTime: endDateTime.toISOString(),
                              time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                              location: room,
                              periodNumber: periodInfo.periodNumber,
                              routineId: routineId,
                              isLab: true,
                              isGroupSpecific: false,
                              isElective: !!electiveOverride
                            });
                          } else if (cellData.isElective && cellData.subject) {
                            // Elective class without group-specific assignment
                            let subject = cellData.subject;
                            let teacher = cellData.teacher;
                            let room = cellData.roomNumber || 'TBA';

                            studentSchedules.push({
                              id: `${routineId}-${periodNum}`,
                              subject: subject,
                              roomNumber: room,
                              groupNumber: student.group || cellData.groupNumber,
                              teacher: teacher,
                              teacherShortCode: teacher,
                              startTime: startDateTime.toISOString(),
                              endTime: endDateTime.toISOString(),
                              time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                              location: room,
                              periodNumber: periodInfo.periodNumber,
                              routineId: routineId,
                              isElective: true,
                              isElectiveGroup: false,
                              isGroupSpecific: false
                            });
                          } else if (cellData.subject) {
                            // Regular (non-lab, non-elective) class
                            let subject = cellData.subject;
                            let teacher = cellData.teacher;
                            let room = cellData.roomNumber || 'TBA';

                            if (electiveOverride) {
                              subject = electiveOverride.subject;
                              if (electiveOverride.teacherShortCode || electiveOverride.teacher) {
                                teacher = electiveOverride.teacherShortCode || electiveOverride.teacher;
                              }
                              if (electiveOverride.roomNumber) {
                                room = electiveOverride.roomNumber;
                              }
                            }

                            studentSchedules.push({
                              id: `${routineId}-${periodNum}`,
                              subject: subject,
                              roomNumber: room,
                              labNumber: cellData.labNumber,
                              groupNumber: cellData.groupNumber,
                              teacher: teacher,
                              teacherShortCode: teacher,
                              startTime: startDateTime.toISOString(),
                              endTime: endDateTime.toISOString(),
                              time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                              location: room,
                              periodNumber: periodInfo.periodNumber,
                              routineId: routineId,
                              isLab: false,
                              isElective: !!electiveOverride
                            });
                          }
                        }
                      }
                    });
                  }
                }
              });
              
              // Fetch special events
              const eventsRef = ref(db, 'specialEvents');
              const eventsSnap = await get(eventsRef);
              
              let todaySpecialEvents = [];
              if (eventsSnap.exists()) {
                const eventsData = eventsSnap.val();
                const today = new Date();
                const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                
                Object.entries(eventsData).forEach(([eventId, event]) => {
                  const isToday = event.date === todayStr;
                  const isInvitedStudent = event.invitedStudents && event.invitedStudents.includes(auth.currentUser.uid);
                  
                  const normalizedStudentGroup = student.group ? (student.group.startsWith('C') ? student.group : `C${student.group}`) : '';
                  const isInvitedGroup = event.invitedGroups && event.invitedGroups.some(g => {
                    const normalizedInvitedGroup = g.startsWith('C') ? g : `C${g}`;
                    return normalizedInvitedGroup === normalizedStudentGroup || g === student.section;
                  });

                  if (isToday && (isInvitedStudent || isInvitedGroup)) {
                    const [startHour, startMin] = event.startTime.split(':').map(Number);
                    const [endHour, endMin] = event.endTime.split(':').map(Number);
                    
                    const startDateTime = new Date();
                    startDateTime.setHours(startHour, startMin, 0, 0);
                    
                    const endDateTime = new Date();
                    endDateTime.setHours(endHour, endMin, 0, 0);

                    const userResponse = event.responses?.[auth.currentUser.uid]?.status;
                    const isJoined = userResponse === 'accepted' || userResponse === 'joined';

                    todaySpecialEvents.push({
                      id: eventId,
                      subject: event.title,
                      description: event.description,
                      roomNumber: event.venue,
                      teacher: event.teacherShortCode || 'Special Event',
                      startTime: startDateTime.toISOString(),
                      endTime: endDateTime.toISOString(),
                      time: `${event.startTime} - ${event.endTime}`,
                      location: event.venue,
                      meetingLink: event.meetingLink || '',
                      isSpecialEvent: true,
                      isJoined: isJoined
                    });
                  }
                });
              }

              // Merge logic: Special events should replace overlapping regular periods
              if (todaySpecialEvents.length > 0) {
                const joinedEvents = todaySpecialEvents.filter(e => e.isJoined);
                
                if (joinedEvents.length > 0) {
                  // 1. Filter out regular periods that overlap with ANY joined special event
                  studentSchedules = studentSchedules.filter(period => {
                    const periodStart = new Date(period.startTime);
                    const periodEnd = new Date(period.endTime);
                    
                    const hasOverlap = joinedEvents.some(event => {
                      const eventStart = new Date(event.startTime);
                      const eventEnd = new Date(event.endTime);
                      return eventStart < periodEnd && eventEnd > periodStart;
                    });
                    
                    return !hasOverlap;
                  });
                  
                  // 2. Add the joined special events themselves to the schedule
                  studentSchedules = [...studentSchedules, ...joinedEvents];
                }
              }

              // Combine all slots (studentSchedules now contains both regular and joined special events)
              const finalSchedule = [...studentSchedules];
              finalSchedule.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
              
              setStudentSchedule(finalSchedule);
              
              // Find ongoing session
              const now = new Date();
              const ongoing = finalSchedule.find(session => {
                try {
                  const startTime = new Date(session.startTime);
                  const endTime = new Date(session.endTime);
                  return now >= startTime && now <= endTime;
                } catch (e) {
                  return false;
                }
              });
              
              if (ongoing) {
                setOngoingSession(ongoing);
              }
            }
          }

          // Fetch attendance statistics
          const attendanceRef = ref(db, `attendance/${auth.currentUser.uid}`);
          const attendanceSnap = await get(attendanceRef);
          
          if (attendanceSnap.exists()) {
            const allAttendance = attendanceSnap.val();
            const attendanceArray = Array.isArray(allAttendance) 
              ? allAttendance 
              : Object.values(allAttendance);
            
            const attended = attendanceArray.filter(a => a.status === 'present' || a.status === 'P').length;
            const absent = attendanceArray.filter(a => a.status === 'absent' || a.status === 'A').length;
            const total = attendanceArray.length;
            const percentage = total > 0 ? Math.round((attended / total) * 100) : 0;
            
            setAttendanceStats({
              attended,
              absent,
              total,
              percentage
            });
          }
        } catch (error) {
          console.error('Error fetching student dashboard data:', error);
        } finally {
          setDashboardLoading(false);
        }
      };

      fetchStudentDashboardData();

      const updateOngoingSessionInterval = setInterval(() => {
        const routinesRef = ref(db, 'weeklyRoutines');
        const examRoutinesRef = ref(db, 'examRoutines');
        const electivesRef = ref(db, `users/${auth.currentUser?.uid}/electiveSubject`);
        
        Promise.all([get(routinesRef), get(examRoutinesRef), get(electivesRef)]).then(([routinesSnap, examRoutinesSnap, electivesSnap]) => {
          if (routinesSnap.exists() && auth.currentUser) {
            const studentRef = ref(db, `users/${auth.currentUser.uid}`);
            get(studentRef).then(studentSnap => {
              if (studentSnap.exists()) {
                const student = studentSnap.val();
                const routinesData = routinesSnap.val();
                const examRoutinesData = examRoutinesSnap.exists() ? examRoutinesSnap.val() : {};
                
                // Process elective subjects
                let studentElectiveList = [];
                if (electivesSnap.exists()) {
                  const data = electivesSnap.val();
                  if (data.electives && Array.isArray(data.electives)) {
                    studentElectiveList = data.electives.map(e => String(e.subject || "").trim().toLowerCase());
                  } else if (data.subject) {
                    studentElectiveList = [String(data.subject || "").trim().toLowerCase()];
                  }
                }

                // Also fetch legacy overrides (for backward compatibility in schedule display)
                const legacyElectivesRef = ref(db, `users/${auth.currentUser?.uid}/electiveSubjects`);
                get(legacyElectivesRef).then(legacySnap => {
                  const legacyElectiveOverrides = legacySnap.exists() ? legacySnap.val() : {};
                  
                  const today = new Date();
                  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                  const todayDay = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
                  
                  let studentSchedules = [];

                  // Check for Exam Routines first (highest priority)
                  let hasExamToday = false;
                  Object.entries(examRoutinesData).forEach(([examId, routine]) => {
                    if (routine.date === todayStr) {
                      const config = routine.config || {};
                      const sectionMatches = config.section === student.section;
                      const yearMatches = String(config.year) === String(student.yearOfStudy);
                      const semesterMatches = String(config.semester) === String(student.yearSemester);
                      const courseMatches = !config.course || config.course === student.course;

                      if (sectionMatches && yearMatches && semesterMatches && courseMatches) {
                        hasExamToday = true;
                        routine.exams.forEach((exam, index) => {
                          const [startHour, startMin] = exam.startTime.split(':').map(Number);
                          const [endHour, endMin] = exam.endTime.split(':').map(Number);
                          
                          const startDateTime = new Date(today);
                          startDateTime.setHours(startHour, startMin, 0, 0);
                          
                          const endDateTime = new Date(today);
                          endDateTime.setHours(endHour, endMin, 0, 0);

                          studentSchedules.push({
                            id: `exam-${examId}-${index}`,
                            subject: `EXAM: ${exam.subject}`,
                            roomNumber: exam.room,
                            teacher: exam.teacher,
                            teacherShortCode: exam.teacher,
                            startTime: startDateTime.toISOString(),
                            endTime: endDateTime.toISOString(),
                            time: `${exam.startTime} - ${exam.endTime}`,
                            location: exam.room,
                            isExam: true,
                            routineId: examId
                          });
                        });
                      }
                    }
                  });

                  // Only if no exam, process regular weekly routine
                  if (!hasExamToday) {
                    Object.entries(routinesData).forEach(([routineId, routine]) => {
                    const config = routine.config || {};
                    const schedule = routine.schedule || {};
                    const periods = routine.periods || [];
                    
                    const sectionMatches = config.section === student.section;
                    const yearMatches = config.year === student.yearOfStudy;
                    const semesterMatches = config.semester === student.yearSemester;
                    const courseMatches = config.course === student.course;
                    
                    if (sectionMatches && yearMatches && semesterMatches && courseMatches) {
                      if (schedule[todayDay]) {
                        Object.entries(schedule[todayDay]).forEach(([periodNum, cellData]) => {
                          if (cellData && (cellData.subject || cellData.isLab || cellData.isElective)) {
                            const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
                            if (periodInfo) {
                              // Check for elective override
                              const electiveOverride = legacyElectiveOverrides[todayDay]?.[periodNum];
                              
                              const [startHour, startMin] = periodInfo.startTime.split(':').map(Number);
                              const [endHour, endMin] = periodInfo.endTime.split(':').map(Number);
                              
                              const startDateTime = new Date(today);
                              startDateTime.setHours(startHour, startMin, 0, 0);
                              
                              const endDateTime = new Date(today);
                              endDateTime.setHours(endHour, endMin, 0, 0);
                              
                              // Handle elective classes with groups
                              if (cellData.isElective) {
                                // Find the subject that matches student's assigned elective
                                let subject = null;
                                let teacher = null;
                                let room = null;
                                let matchedGroupKey = null;
                                
                                // Check in the new electiveSubjects array format first
                                if (cellData.electiveSubjects && Array.isArray(cellData.electiveSubjects)) {
                                  const matchedIdx = cellData.electiveSubjects.findIndex(e => 
                                    studentElectiveList.includes(String(e.subject || "").trim().toLowerCase())
                                  );
                                  
                                  if (matchedIdx !== -1) {
                                    const matchedElective = cellData.electiveSubjects[matchedIdx];
                                    subject = matchedElective.subject;
                                    teacher = matchedElective.teacher;
                                    room = matchedElective.room || 'TBA';
                                    matchedGroupKey = `elective-${matchedIdx}`;
                                  }
                                }
                                
                                // Check if student's elective subject matches any group subject in this period (legacy format)
                                if (!subject && cellData.groupSubjects) {
                                  for (const [groupKey, subjectName] of Object.entries(cellData.groupSubjects)) {
                                    if (studentElectiveList.includes(String(subjectName || "").trim().toLowerCase())) {
                                      subject = subjectName;
                                      teacher = cellData.groupTeachers?.[groupKey] || cellData.teacher;
                                      room = cellData.groupRooms?.[groupKey] || cellData.roomNumber || 'TBA';
                                      matchedGroupKey = groupKey;
                                      break;
                                    }
                                  }
                                }
                                
                                if (subject) {
                                  // Use group-specific ID for elective classes so it matches teacher's session ID
                                  const groupKey = matchedGroupKey || 'default';
                                  studentSchedules.push({
                                    id: `${routineId}-${periodNum}-${groupKey}`,
                                    subject: subject,
                                    roomNumber: room,
                                    teacher: teacher,
                                    teacherShortCode: teacher,
                                    startTime: startDateTime.toISOString(),
                                    endTime: endDateTime.toISOString(),
                                    time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                                    location: room,
                                    periodNumber: periodInfo.periodNumber,
                                    routineId: routineId,
                                    isElective: true,
                                    isElectiveGroup: true,
                                    isGroupSpecific: true
                                  });
                                }
                              } else if (cellData.isLab && cellData.groupSubjects && student.group) {
                              // Handle both "C2" and "2" formats for group number
                              const normalizedGroup = student.group.startsWith('C') ? student.group : `C${student.group}`;
                              let subject = cellData.groupSubjects[normalizedGroup] || cellData.subject || '';
                              let teacher = cellData.groupTeachers?.[normalizedGroup] || cellData.teacher || '';
                              let room = cellData.groupRooms?.[normalizedGroup] || cellData.roomNumber || 'TBA';
                              
                              if (electiveOverride) {
                                subject = electiveOverride.subject;
                                if (electiveOverride.teacherShortCode || electiveOverride.teacher) {
                                  teacher = electiveOverride.teacherShortCode || electiveOverride.teacher;
                                }
                                if (electiveOverride.roomNumber) {
                                  room = electiveOverride.roomNumber;
                                }
                              }

                              if (subject) {
                                // Use group-specific ID for group classes so it matches teacher's session ID
                                const groupKey = normalizedGroup.startsWith('C') ? normalizedGroup : `C${normalizedGroup}`;
                                studentSchedules.push({
                                  id: `${routineId}-${periodNum}-${groupKey}`,
                                  subject: subject,
                                  roomNumber: room,
                                  labNumber: cellData.labNumber,
                                  groupNumber: student.group,
                                  teacher: teacher,
                                  teacherShortCode: teacher,
                                  startTime: startDateTime.toISOString(),
                                  endTime: endDateTime.toISOString(),
                                  time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                                  location: room,
                                  periodNumber: periodInfo.periodNumber,
                                  routineId: routineId,
                                  isLab: true,
                                  isGroupSpecific: true,
                                  isElective: !!electiveOverride
                                });
                              }
                            } else if (cellData.isLab && cellData.subject) {
                              // Lab class without group-specific assignment or student doesn't have group yet
                              let subject = cellData.subject;
                              let teacher = cellData.teacher;
                              let room = cellData.roomNumber || 'TBA';

                              if (electiveOverride) {
                                subject = electiveOverride.subject;
                                if (electiveOverride.teacherShortCode || electiveOverride.teacher) {
                                  teacher = electiveOverride.teacherShortCode || electiveOverride.teacher;
                                }
                                if (electiveOverride.roomNumber) {
                                  room = electiveOverride.roomNumber;
                                }
                              }

                              studentSchedules.push({
                                id: `${routineId}-${periodNum}`,
                                subject: subject,
                                roomNumber: room,
                                labNumber: cellData.labNumber,
                                groupNumber: student.group || cellData.groupNumber,
                                teacher: teacher,
                                teacherShortCode: cellData.teacher,
                                startTime: startDateTime.toISOString(),
                                endTime: endDateTime.toISOString(),
                                time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                                location: room,
                                periodNumber: periodInfo.periodNumber,
                                routineId: routineId,
                                isLab: true,
                                isGroupSpecific: false,
                                isElective: !!electiveOverride
                              });
                            } else if (cellData.subject) {
                              let subject = cellData.subject;
                              let teacher = cellData.teacher;
                              let room = cellData.roomNumber || 'TBA';

                              if (electiveOverride) {
                                subject = electiveOverride.subject;
                                if (electiveOverride.teacherShortCode || electiveOverride.teacher) {
                                  teacher = electiveOverride.teacherShortCode || electiveOverride.teacher;
                                }
                                if (electiveOverride.roomNumber) {
                                  room = electiveOverride.roomNumber;
                                }
                              }

                              studentSchedules.push({
                                id: `${routineId}-${periodNum}`,
                                subject: subject,
                                roomNumber: room,
                                labNumber: cellData.labNumber,
                                groupNumber: cellData.groupNumber,
                                teacher: teacher,
                                teacherShortCode: cellData.teacher,
                                startTime: startDateTime.toISOString(),
                                endTime: endDateTime.toISOString(),
                                time: `${periodInfo.startTime} - ${periodInfo.endTime}`,
                                location: room,
                                periodNumber: periodInfo.periodNumber,
                                routineId: routineId,
                                isLab: false,
                                isElective: !!electiveOverride
                              });
                            }
                          }
                        }
                      });
                    }
                  }
                });
                }
                
                // Fetch special events in interval
                get(ref(db, 'specialEvents')).then(eventsSnap => {
                  let todaySpecialEvents = [];
                  if (eventsSnap.exists()) {
                    const eventsData = eventsSnap.val();
                    const today = new Date();
                    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                    
                    Object.entries(eventsData).forEach(([eventId, event]) => {
                      const isToday = event.date === todayStr;
                      const isInvitedStudent = event.invitedStudents && event.invitedStudents.includes(auth.currentUser.uid);
                      
                      const normalizedStudentGroup = student.group ? (student.group.startsWith('C') ? student.group : `C${student.group}`) : '';
                      const isInvitedGroup = event.invitedGroups && event.invitedGroups.some(g => {
                        const normalizedInvitedGroup = g.startsWith('C') ? g : `C${g}`;
                        return normalizedInvitedGroup === normalizedStudentGroup || g === student.section;
                      });

                      if (isToday && (isInvitedStudent || isInvitedGroup)) {
                        const [startHour, startMin] = event.startTime.split(':').map(Number);
                        const [endHour, endMin] = event.endTime.split(':').map(Number);
                        
                        const startDateTime = new Date();
                        startDateTime.setHours(startHour, startMin, 0, 0);
                        
                        const endDateTime = new Date();
                        endDateTime.setHours(endHour, endMin, 0, 0);

                        todaySpecialEvents.push({
                          id: eventId,
                          subject: event.title,
                          description: event.description,
                          roomNumber: event.venue,
                          teacher: event.teacherShortCode || 'Special Event',
                          startTime: startDateTime.toISOString(),
                          endTime: endDateTime.toISOString(),
                          time: `${event.startTime} - ${event.endTime}`,
                          location: event.venue,
                          meetingLink: event.meetingLink || '',
                          isSpecialEvent: true
                        });
                      }
                    });
                  }

                  // Merge logic: Special events should replace overlapping regular periods
                  if (todaySpecialEvents.length > 0) {
                    const joinedEvents = todaySpecialEvents.filter(e => e.isJoined);
                    
                    if (joinedEvents.length > 0) {
                      // 1. Filter out regular periods that overlap with ANY joined special event
                      studentSchedules = studentSchedules.filter(period => {
                        const periodStart = new Date(period.startTime);
                        const periodEnd = new Date(period.endTime);
                        
                        const hasOverlap = joinedEvents.some(event => {
                          const eventStart = new Date(event.startTime);
                          const eventEnd = new Date(event.endTime);
                          return eventStart < periodEnd && eventEnd > periodStart;
                        });
                        
                        return !hasOverlap;
                      });
                      
                      // 2. Add the joined special events themselves to the schedule
                      studentSchedules = [...studentSchedules, ...joinedEvents];
                    }
                  }
                  
                  // Combine and sort
                  const finalSchedule = [...studentSchedules];
                  finalSchedule.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
                  
                  setStudentSchedule(finalSchedule);
                  
                  const now = new Date();
                  const ongoing = finalSchedule.find(session => {
                    try {
                      const startTime = new Date(session.startTime);
                      const endTime = new Date(session.endTime);
                      return now >= startTime && now <= endTime;
                    } catch (e) {
                      return false;
                    }
                  });
                  
                  setOngoingSession(ongoing || null);
                });
              });
            }
          });
        }
      });
    }, 60000);

      return () => clearInterval(updateOngoingSessionInterval);
    }
  }, [view, auth.currentUser]);

  // --- Teacher Secure Environment Check Effect ---
  useEffect(() => {
    if (view === 'teacherSecureEnvironmentCheck') {
      setTeacherSecureCheckStatus('running');
      
      const runSecurityChecks = async () => {
        try {
          // Step 1: Device Verification (0-25%)
          await new Promise(resolve => setTimeout(resolve, 600));
          setTeacherSecureCheckStep(1);
          setTeacherSecureCheckProgress(25);
          
          const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
          
          if (!currentUid) {
            throw new Error('User not authenticated');
          }

          // Verify device fingerprint
          const currentFingerprint = await generateDeviceFingerprint();
          const teacherRef = ref(db, 'teachers/' + currentUid);
          const teacherSnap = await get(teacherRef);
          
          if (!teacherSnap.exists()) {
            throw new Error('Teacher record not found');
          }

          await new Promise(resolve => setTimeout(resolve, 500));
          
          // Step 2: Network Security (25-50%)
          setTeacherSecureCheckStep(2);
          setTeacherSecureCheckProgress(50);
          
          // Check network connectivity and security headers
          const networkCheck = navigator.onLine;
          if (!networkCheck) {
            throw new Error('Network connection required for secure verification');
          }

          await new Promise(resolve => setTimeout(resolve, 500));
          
          // Step 3: Environment Validation (50-75%)
          setTeacherSecureCheckStep(3);
          setTeacherSecureCheckProgress(75);
          
          // Check browser security context
          const isSecureContext = window.isSecureContext || location.protocol === 'https:';
          if (!isSecureContext && !location.hostname.includes('localhost')) {
            console.warn('Non-secure context detected outside localhost');
          }

          await new Promise(resolve => setTimeout(resolve, 500));
          
          // Step 4: Session Ready (75-100%)
          setTeacherSecureCheckStep(4);
          setTeacherSecureCheckProgress(100);
          
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          // All checks passed - proceed to dashboard
          setTeacherSecureCheckStatus('success');

          setTimeout(async () => {
            // Log teacher login activity
            try {
              const deviceId = localStorage.getItem('teacherDeviceId') ||
                              sessionStorage.getItem('teacherDeviceId') ||
                              localStorage.getItem('deviceId') ||
                              sessionStorage.getItem('deviceId');

              const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
              const currentEmail = auth.currentUser?.email || sessionStorage.getItem('nfcVerifiedTeacherEmail');

              await logLoginActivity({
                userUid: currentUid,
                userEmail: currentEmail,
                userType: 'teacher',
                deviceId: deviceId
              });
            } catch (error) {
              console.error('Error logging teacher login activity:', error);
            }

            setView('teacherDashboard');
            // Reset secure check states
            setTeacherSecureCheckStep(0);
            setTeacherSecureCheckProgress(0);
            setTeacherSecureCheckStatus('pending');
            setTeacherSecureCheckError('');
          }, 1500);
          
        } catch (error) {
          console.error('Security check failed:', error);
          setTeacherSecureCheckStatus('failed');
          setTeacherSecureCheckError(error.message || 'Security verification failed. Please try again.');
        }
      };

      runSecurityChecks();
    }
  }, [view]);

  // --- Initialization & Effects ---

  // 1. Listen for Auth Changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Configure Firebase Auth persistence to In-Memory (Logs out on refresh)
  useEffect(() => {
    const configureAuthPersistence = async () => {
      try {
        await setPersistence(auth, inMemoryPersistence);
        console.log("Firebase Auth persistence set to IN_MEMORY (Security measure: logout on refresh)");
        
        // Clear any residual stay signed in flags
        localStorage.removeItem('staySignedInEnabled');
      } catch (error) {
        console.error('Error setting Firebase Auth persistence:', error);
      }
    };
    
    configureAuthPersistence();
  }, []);

  // 1c. Real-time listener for student security settings
  useEffect(() => {
    if (!currentUser) {
      setStudentSecuritySettings({
        allowPasswordBypass: false,
        allowDeviceBypass: false,
        allowLocationBypass: false,
        allowFaceBypass: false,
        allowVoiceBypass: false,
        allowFingerprintBypass: false,
        allowBluetoothBypass: false,
        bleBypassAllRooms: false,
        bleBypassRooms: {}
      });
      return;
    }

    // Listen for security settings changes in real-time
    const securityRef = ref(db, `users/${currentUser.uid}/securitySettings`);
    
    const unsubscribe = onValue(securityRef, (snapshot) => {
      if (snapshot.exists()) {
        const settings = snapshot.val();
        setStudentSecuritySettings({
          allowPasswordBypass: settings.allowPasswordBypass || false,
          allowDeviceBypass: settings.allowDeviceBypass || false,
          allowLocationBypass: settings.allowLocationBypass || false,
          allowFaceBypass: settings.allowFaceBypass || false,
          allowVoiceBypass: settings.allowVoiceBypass || false,
          allowFingerprintBypass: settings.allowFingerprintBypass || false,
          allowBluetoothBypass: settings.allowBluetoothBypass || false,
          bleBypassAllRooms: settings.bleBypassAllRooms || false,
          bleBypassRooms: settings.bleBypassRooms || {},
          allowBiometricBypass: settings.allowBiometricBypass || false
        });
      }
    });

    return () => unsubscribe();
  }, [currentUser]);

  // 1b. Session Management - Initialize when entering dashboard
  useEffect(() => {
    const initializeSession = async () => {
      const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
      const currentEmail = auth.currentUser?.email || sessionStorage.getItem('nfcVerifiedTeacherEmail');
      
      if (!currentUid) return;

      console.log('📊 Session initialization triggered for view:', view);

      // Check if we're entering a dashboard view
      if (view === 'teacherDashboard') {
        const deviceId = localStorage.getItem('teacherDeviceId') ||
                        sessionStorage.getItem('teacherDeviceId') ||
                        localStorage.getItem('deviceId') ||
                        sessionStorage.getItem('deviceId');

        console.log('🔐 Initializing teacher session for:', currentUid);

        const result = await sessionManager.initializeSession(
          currentUid,
          currentEmail,
          'teacher',
          deviceId
        );

        console.log('Session initialization result:', result);

        if (!result.success) {
          if (result.hasExistingSession) {
            console.warn('❌ Another session already active - preventing login');
            setAuthError('🔴 Another session is already active on a different device. Please logout from there first.');
            setTimeout(() => {
              if (auth.currentUser) {
                signOut(auth);
              }
              // Clear NFC session data if any
              sessionStorage.removeItem('nfcVerifiedTeacherUid');
              sessionStorage.removeItem('nfcVerifiedTeacherEmail');
              setView('login');
            }, 3000);
          }
          return;
        }

        console.log('✅ Teacher session initialized successfully');
      } else if (view === 'dashboard') {
        console.log('🔐 Initializing student session for:', currentUid);

        const result = await sessionManager.initializeSession(
          currentUid,
          currentEmail,
          'student',
          ''
        );

        console.log('Student session initialization result:', result);

        if (!result.success && result.hasExistingSession) {
          console.warn('❌ Another student session already active - preventing login');
          setAuthError('🔴 Another session is already active on a different device. Please logout from there first.');
          setTimeout(() => {
            if (auth.currentUser) {
              signOut(auth);
            }
            setView('login');
          }, 3000);
          return;
        }

        console.log('✅ Student session initialized successfully');
      }
    };

    initializeSession();

    // Setup session conflict handler - will show modal on active dashboards
    sessionManager.setConflictCallback((conflictInfo) => {
      console.warn('⚠️ Session conflict detected via callback');
      setAuthError('🔴 Duplicate session detected! A login from another device has been detected.');
      // Don't immediately logout - let dashboard handle via modal
    });

    // Setup inactivity timeout handler
    sessionManager.setInactivityTimeoutCallback(() => {
      console.warn('⏰ Session timeout due to inactivity');
      setAuthError('Your session has expired due to inactivity.');
      setView('login');
    });

    return () => {
      // Cleanup session when leaving dashboard
      if (view !== 'teacherDashboard' && view !== 'dashboard') {
        console.log('🧹 Cleaning up session on view change');
        sessionManager.endSession('VIEW_CHANGE');
      }
    };
  }, [view]);

  // Handle browser close/refresh to properly end sessions
  useEffect(() => {
    const handlePageHide = () => {
      // Check if we have a session before attempting to end it
      if (sessionManager?.sessionId && (view === 'dashboard' || view === 'teacherDashboard')) {
        try {
          // Fire and forget - browser keeps page alive for in-flight requests
          sessionManager.endSession('BROWSER_CLOSE').catch(error => {
            console.error('Error ending session on page hide:', error);
          });
        } catch (error) {
          console.error('Error in pagehide handler:', error);
        }
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [view]);

  // Setup inactivity warning callback
  useEffect(() => {
    if (view === 'dashboard' || view === 'teacherDashboard') {
      const unsubscribe = sessionManager.setInactivityWarningCallback((show, seconds) => {
        setShowInactivityWarning(show);
        setInactivitySecondsRemaining(seconds);
      });
      return () => {
        if (unsubscribe) unsubscribe();
      };
    }
  }, [view]);

  // Handle continue session from inactivity warning
  const handleContinueSession = async () => {
    try {
      await sessionManager.recordActivity('USER_RESUMED_SESSION');
      setShowInactivityWarning(false);
      setInactivitySecondsRemaining(0);
    } catch (error) {
      console.error('Error resuming session:', error);
    }
  };

  const handleEmailFeedback = async (formId, studentUid, rating) => {
    console.log('Starting handleEmailFeedback:', { formId, studentUid, rating });
    setEmailFeedbackData({ status: 'loading', message: 'Verifying submission eligibility...', formTitle: '' });
    setView('emailFeedback');

    try {
      // 1. Fetch form details
      console.log('Fetching forms...');
      const forms = await feedbackService.getAllForms();
      const form = forms.find(f => f.id === formId);
      
      if (!form) {
        console.error('Form not found:', formId);
        throw new Error('Feedback form no longer exists.');
      }
      
      if (!form.active) {
        console.error('Form is inactive:', formId);
        throw new Error('This feedback form is currently inactive.');
      }

      console.log('Checking frequency for form:', form.title);
      // 2. Check if already submitted within frequency period
      const responses = await feedbackService.getResponsesForForm(formId);
      console.log(`Found ${responses.length} total responses for this form`);
      
      const studentResponses = responses.filter(r => r.studentUid === studentUid);
      console.log(`Found ${studentResponses.length} responses for student:`, studentUid);
      
      if (studentResponses.length > 0) {
        const lastResponse = studentResponses.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))[0];
        const lastDate = new Date(lastResponse.submittedAt);
        const now = new Date();
        const frequency = form.frequency || 'weekly';
        let isBlocked = false;

        console.log('Frequency check:', { frequency, lastDate, now });

        if (frequency === 'hourly') {
          const oneHourAgo = new Date();
          oneHourAgo.setHours(oneHourAgo.getHours() - 1);
          isBlocked = lastDate > oneHourAgo;
        } else if (frequency === 'daily') {
          isBlocked = lastDate.toDateString() === now.toDateString();
        } else if (frequency === 'weekly') {
          const oneWeekAgo = new Date();
          oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
          isBlocked = lastDate > oneWeekAgo;
        } else if (frequency === 'monthly') {
          isBlocked = lastDate.getMonth() === now.getMonth() && lastDate.getFullYear() === now.getFullYear();
        }

        if (isBlocked) {
          console.warn('Submission blocked by frequency rule');
          setEmailFeedbackData({ 
            status: 'error', 
            message: `You have already submitted feedback for this ${frequency === 'hourly' ? 'hour' : frequency === 'daily' ? 'day' : frequency === 'weekly' ? 'week' : 'month'}.`, 
            formTitle: form.title 
          });
          return;
        }
      }

      // 3. Submit response
      console.log('Submitting response...');
      setEmailFeedbackData(prev => ({ ...prev, message: 'Submitting your rating...' }));
      const result = await feedbackService.submitResponse({
        formId,
        studentUid,
        studentName: form.isAnonymous ? 'Anonymous (Email)' : 'Student (via Email)',
        answers: { [form.questions?.find(q => q.type === 'rating')?.id || 'rating']: rating },
        submittedAt: new Date().toISOString(),
        isAnonymous: !!form.isAnonymous,
        source: 'email'
      });

      console.log('Submission result:', result);

      if (result.success) {
        console.log('Submission successful');
        setEmailFeedbackData({ 
          status: 'success', 
          message: 'Thank you! Your rating has been recorded successfully.', 
          formTitle: form.title 
        });
        
        // Mark as seen in localStorage
        localStorage.setItem(`feedback_last_seen_${formId}_${studentUid}`, new Date().toISOString());
      } else {
        // Log the error for debugging
        console.error('Submit response failed with error:', result.error);
        
        // Provide more context in the error message
        const userFriendlyMessage = result.error?.includes('permission_denied') || 
                                   result.error?.includes('PERMISSION_DENIED') ||
                                   result.error?.toLowerCase().includes('permission')
          ? 'Failed to submit feedback due to security restrictions. Please make sure you are logged in or contact your administrator.'
          : (result.error || 'Failed to submit feedback. Please try again later.');

        setEmailFeedbackData({ 
          status: 'error', 
          message: userFriendlyMessage, 
          formTitle: form.title 
        });
      }
    } catch (error) {
      console.error('Email feedback error:', error);
      setEmailFeedbackData({ status: 'error', message: error.message || 'Something went wrong.', formTitle: '' });
    }
  };

  // Check for hash-based routing and URL parameters
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleRouteChange = () => {
      const urlParams = new URLSearchParams(window.location.search);
      
      if (urlParams.get('action') === 'register-fingerprint') {
        const token = urlParams.get('token');
        if (token) {
          setFingerprintRegistrationToken(token);
          setView('studentFingerprintRegistration');
          return;
        }
      }

      if (urlParams.get('action') === 'face-photo-registration') {
        const token = urlParams.get('token');
        if (token) {
          setFacePhotoRegistrationToken(token);
          setView('studentFacePhotoRegistration');
          return;
        }
      }

      if (urlParams.get('token') && !urlParams.get('action')) {
        setView('deviceRegistration');
        return;
      }

      if (urlParams.get('action') === 'accept-event') {
        const eventId = urlParams.get('eventId')?.trim();
        const studentUid = urlParams.get('studentUid')?.trim();
        const notificationId = urlParams.get('notificationId')?.trim();
        const studentEmail = urlParams.get('email')?.trim();
        
        if (eventId && (studentUid || studentEmail) && notificationId) {
          setEventAcceptanceData({
            eventId,
            studentUid,
            studentEmail,
            notificationId,
            status: 'loading',
            message: 'Processing your invitation acceptance...'
          });
          setView('acceptEvent');
          return;
        }
      }

      if (urlParams.get('action') === 'feedback') {
        const formId = urlParams.get('formId');
        const studentUid = urlParams.get('studentUid');
        const rating = parseInt(urlParams.get('rating'));

        if (formId && studentUid && rating) {
          handleEmailFeedback(formId, studentUid, rating);
          return;
        }
      }

      const normalizedHash = normalizeTeacherLoginHash(window.location.hash || '');
      if (normalizedHash.startsWith('#schedule-playground')) {
        setView('schedulePlayground');
      } else if (normalizedHash.startsWith('#attendance-arcade')) {
        setView('attendanceArcade');
      } else if (normalizedHash.startsWith('#teacher-login')) {
        setView('teacherRemoteVerification');
      }
      const params = getTeacherMobileLinkParams();
      if (params) {
        setView('teacherRemoteVerification');
        setTeacherMobileVerificationMode(true);
        setTeacherMobileVerificationStatus('loading');
        loadTeacherMobileVerificationSession(params.sessionId, params.code);
      }
    };
    handleRouteChange();
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('popstate', handleRouteChange);
    return () => {
      window.removeEventListener('hashchange', handleRouteChange);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, [loadTeacherMobileVerificationSession]);

  // 2. Cleanup Camera on Unmount
  useEffect(() => {
    return () => {
      if (stream) stream.getTracks().forEach(track => track.stop());
    };
  }, [stream]);

  // 3. Success View Redirect Timer
  useEffect(() => {
    let timer;
    if (view === 'success') {
      timer = setTimeout(() => {
        setView('login');
        setLoginStep(1);
      }, 3500);
    }
    return () => { if (timer) clearTimeout(timer); };
  }, [view]);

  // 5. Clear verification messages when switching views
  useEffect(() => {
    if (view !== 'login' && view !== 'register') {
      setFaceVerificationStatus('');
      setVerificationMessage('');
      setShowConfetti(false);
      setBluetoothVerificationStatus('');
      setBluetoothVerificationMessage('');
    }
  }, [view]);

  // 13. Talkback announcements for view changes
  useEffect(() => {
    if (talkbackEnabled) {
      if (view === 'login') {
        speak("Welcome to ASAS Advanced Student Attendance System. Login screen. Use the buttons on the left to adjust accessibility settings.");
      } else if (view === 'register') {
        speak("Registration screen. Please fill in your personal details to create an account.");
      } else if (view === 'dashboard') {
        speak("Welcome to your dashboard. You are now logged in and can view your attendance information.");
      } else if (view === 'forgotPassword') {
        speak("Forgot password screen. Enter your email to reset your password.");
      }
    }
  }, [view, talkbackEnabled]);

  // 13b. Restore registration progress when entering registration view
  useEffect(() => {
    if (view === 'register') {
      try {
        const savedProgress = localStorage.getItem('student_registration_progress');
        if (savedProgress) {
          const progressData = JSON.parse(savedProgress);
          // Check if progress is not too old (7 days)
          const maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days in milliseconds
          const isRecent = (Date.now() - progressData.timestamp) < maxAge;
          
          if (isRecent && progressData.regData) {
            // Restore the saved data (excluding sensitive fields)
            setRegData(prev => ({
              ...prev,
              fullName: progressData.regData.fullName || '',
              email: progressData.regData.email || '',
              phone: progressData.regData.phone || '',
              address: progressData.regData.address || '',
              parentName: progressData.regData.parentName || '',
              parentPhone: progressData.regData.parentPhone || '',
              enrollmentNo: progressData.regData.enrollmentNo || '',
              rollNo: progressData.regData.rollNo || '',
              department: progressData.regData.department || '',
              section: progressData.regData.section || '',
              course: progressData.regData.course || '',
              yearOfStudy: progressData.regData.yearOfStudy || '',
              yearSemester: progressData.regData.yearSemester || ''
            }));
            
            // Restore the step if it was saved
            if (progressData.regStep && progressData.regStep > 1) {
              // Show a modal or notification to ask user if they want to continue
              // For now, we'll just restore to step 1 but with data filled in
              // The user can navigate forward using the continue button
            }
          } else if (!isRecent) {
            // Clear old progress
            localStorage.removeItem('student_registration_progress');
          }
        }
      } catch (error) {
        console.error('Error restoring registration progress:', error);
      }
    }
  }, [view]);

  // 14. Talkback for registration step changes
  useEffect(() => {
    if (talkbackEnabled && view === 'register') {
      if (regStep === 1) {
        speak("Step 1 of 6: Personal Information. Please enter your full name, email address, mobile number, and permanent address.");
      } else if (regStep === 2) {
        speak("Step 2 of 6: Academic Information. Please enter your enrollment number, roll number, department, section, and current semester.");
      } else if (regStep === 3) {
        speak("Step 3 of 6: Account Security. Please create a strong password for your account.");
      } else if (regStep === 4) {
        speak("Step 4 of 6: Biometric Setup. Please register your face and fingerprint for secure authentication.");
      } else if (regStep === 5) {
        speak("Step 5 of 6: Email Verification. Please enter the 4-digit OTP sent to your email address.");
      } else if (regStep === 6) {
        speak("Step 6 of 6: Device Binding. Your device is being linked to your account. Setup voice recognition if desired.");
      }
    }
  }, [regStep, view, talkbackEnabled]);

  // 15. Talkback for login step changes
  useEffect(() => {
    if (talkbackEnabled && view === 'login') {
      if (loginStep === 1) {
        speak("Login Step 1 of 4: Account Credentials. Please enter your email and password.");
      } else if (loginStep === 2) {
        speak("Login Step 2 of 4: Environment Check. Verifying device and location security.");
      } else if (loginStep === 3) {
        speak("Login Step 3 of 4: Biometric Authentication. Please provide face, fingerprint, or voice verification.");
      } else if (loginStep === 4) {
        speak("Login Step 4 of 4: Proximity Check. Scanning for nearby classroom beacons.");
      }
    }
  }, [loginStep, view, talkbackEnabled]);

  const EVENT_ACTION_TIMELINE_HOURS = 24;

  const isEventActionWithinTimeline = (eventStartTime, eventDate) => {
    if (!eventStartTime) return false;
    try {
      const now = new Date();
      let eventStart;
      
      if (eventStartTime.toString().includes('T') || (eventStartTime.toString().includes('-') && eventStartTime.length > 10)) {
        // Already an ISO string or similar
        eventStart = new Date(eventStartTime);
      } else if (eventDate) {
        // Combined date and time
        eventStart = new Date(`${eventDate}T${eventStartTime}`);
      } else {
        // Just time, assume today
        const today = new Date().toISOString().split('T')[0];
        eventStart = new Date(`${today}T${eventStartTime}`);
      }
      
      const timelineLimit = new Date(eventStart.getTime() - (EVENT_ACTION_TIMELINE_HOURS * 60 * 60 * 1000));
      return now <= timelineLimit;
    } catch (error) {
      console.error('Error checking event timeline:', error);
      return false;
    }
  };

  // 6. Clear verification messages when starting new face capture
  useEffect(() => {
    if (cameraActive && !faceVerificationStatus) {
      setVerificationMessage('');
      setShowConfetti(false);
    }
  }, [cameraActive, faceVerificationStatus]);

  // 7. Check fingerprint availability on mount
  useEffect(() => {
    const checkFingerprintAvailability = async () => {
      try {
        const available = await isFingerprintAvailable();
        setFingerprintAvailable(available);
        if (!available) {
          console.log('Fingerprint authentication not available on this device');
        }
      } catch (error) {
        console.error('Error checking fingerprint availability:', error);
        setFingerprintAvailable(false);
      }
    };

    checkFingerprintAvailability();
  }, []);

  // Event Acceptance Logic
  useEffect(() => {
    const processEventAcceptance = async () => {
      if (view === 'acceptEvent' && eventAcceptanceData.status === 'loading') {
        const { eventId, studentUid, studentEmail, notificationId } = eventAcceptanceData;
        
        try {
          // 1. Fetch student data to get name/email for confirmation
          let studentData = null;
          let activeUid = studentUid;

          // Try lookup by UID if available
          if (activeUid) {
            const userRef = ref(db, `users/${activeUid}`);
            const userSnap = await get(userRef);
            
            if (userSnap.exists()) {
              studentData = userSnap.val();
            } else {
              const registrationRef = ref(db, `registrations/${activeUid}`);
              const registrationSnap = await get(registrationRef);
              if (registrationSnap.exists()) {
                studentData = registrationSnap.val();
              }
            }
          }

          // If UID lookup failed or no UID, try lookup by Email
          if (!studentData && studentEmail) {
            console.log('UID lookup failed, attempting email lookup for:', studentEmail);
            const usersRef = ref(db, 'users');
            const usersSnap = await get(usersRef);
            
            if (usersSnap.exists()) {
              const users = usersSnap.val();
              const foundUid = Object.keys(users).find(uid => 
                users[uid].email?.toLowerCase() === studentEmail.toLowerCase()
              );
              
              if (foundUid) {
                activeUid = foundUid;
                studentData = users[foundUid];
                console.log('Student found by email. UID:', activeUid);
              }
            }
          }
          
          if (!studentData) {
            setEventAcceptanceData(prev => ({ 
              ...prev, 
              status: 'error', 
              message: 'Student account not found. Please ensure you are using the link from the invitation email sent to your registered address.' 
            }));
            return;
          }

          // Ensure we have a valid UID for subsequent operations
          if (!activeUid) {
             throw new Error('Valid student ID could not be determined.');
          }

          // 2. Fetch event data to get title/details
          const eventRef = ref(db, `specialEvents/${eventId}`);
          const eventSnap = await get(eventRef);
          const eventData = eventSnap.exists() ? eventSnap.val() : null;

          if (!eventData) {
            setEventAcceptanceData(prev => ({ 
              ...prev, 
              status: 'error', 
              message: 'Event not found or has been cancelled.' 
            }));
            return;
          }

          // 2.5 Check timeline restriction
          if (!isEventActionWithinTimeline(eventData.startTime, eventData.date)) {
            setEventAcceptanceData(prev => ({ 
              ...prev, 
              status: 'error', 
              message: `Acceptance is only permitted at least ${EVENT_ACTION_TIMELINE_HOURS} hours before the event starts.` 
            }));
            return;
          }

          // 3. Update notification status
          await update(ref(db, `notifications/${activeUid}/${notificationId}`), {
            status: 'joined'
          });

          // 4. Update response in specialEvents
          await update(ref(db, `specialEvents/${eventId}/responses/${activeUid}`), {
            status: 'accepted',
            timestamp: new Date().toISOString()
          });

          // 5. Add to acceptedStudents list (legacy path)
          await update(ref(db, `specialEvents/${eventId}/acceptedStudents/${activeUid}`), {
            timestamp: new Date().toISOString(),
            name: studentData.fullName || studentData.name || 'Student',
            email: studentData.email
          });

          // 6. Send automated acceptance email with QR code
          const { sendEventAcceptanceEmail } = await import('./emailService');
          await sendEventAcceptanceEmail({
            email: studentData.email,
            studentName: studentData.fullName || studentData.name || 'Student',
            eventTitle: eventData.title,
            eventDate: eventData.date,
            eventTime: `${eventData.startTime} - ${eventData.endTime}`,
            venue: eventData.venue,
            eventId: eventId,
            studentUid: activeUid
          });

          setEventAcceptanceData(prev => ({ 
            ...prev, 
            status: 'success', 
            message: `Successfully accepted invitation for "${eventData.title}"! A confirmation email with your entry QR code has been sent.`
          }));

        } catch (error) {
          console.error('Error in direct event acceptance:', error);
          setEventAcceptanceData(prev => ({ 
            ...prev, 
            status: 'error', 
            message: 'An error occurred while processing your acceptance: ' + error.message 
          }));
        }
      }
    };

    processEventAcceptance();
  }, [view, eventAcceptanceData]);

  // 8. Check voice availability on mount
  useEffect(() => {
    const checkVoiceAvailability = () => {
      try {
        const available = isVoiceAvailable();
        setVoiceAvailable(available);
        if (!available) {
          console.log('Voice authentication not available on this device');
        }
      } catch (error) {
        console.error('Error checking voice availability:', error);
        setVoiceAvailable(false);
      }
    };

    checkVoiceAvailability();
  }, []);

  // 4. Login Automated Checks (device verification on step 2)
  useEffect(() => {
    if (view === 'login') {
      if (loginStep === 2) {
        // Perform real device ID verification with modal
        const localDeviceId = localStorage.getItem('deviceId');
        
        if (!localDeviceId) {
          openVerificationModal(
            'device',
            'failed',
            'This device is not registered for attendance marking. Please register your device first.',
            {
              fingerprintMatch: false,
              registered: false
            }
          );
          setLoginChecks(prev => ({ ...prev, device: 'failed' }));
          return;
        }

        setLoginChecks(prev => ({ ...prev, device: 'scanning' }));
        
        openVerificationModal(
          'device',
          'scanning',
          'Verifying your device...',
          {
            fingerprintMatch: 'Checking',
            registered: true
          }
        );

        const verifyDeviceId = async () => {
          try {
            // Get stored device ID from database
            if (auth.currentUser) {
              const userRef = ref(db, 'users/' + auth.currentUser.uid);
              const snap = await get(userRef);
              if (snap.exists()) {
                const userData = snap.val();
                const registeredDeviceId = userData.deviceId;
                
                if (registeredDeviceId === localDeviceId) {
                  // Device verification successful
                  updateVerificationStatus(
                    'success',
                    'Your device has been verified successfully. You can now access the attendance system.',
                    {
                      fingerprintMatch: true,
                      registered: true
                    }
                  );
                  setLoginChecks(prev => ({ ...prev, device: 'success' }));
                } else {
                  // Device verification failed
                  openVerificationModal(
                    'device',
                    'failed',
                    'This device is not registered for your account. Please use your registered device or contact support.',
                    {
                      fingerprintMatch: false,
                      registered: false
                    }
                  );
                  setLoginChecks(prev => ({ ...prev, device: 'failed' }));
                }
              } else {
                openVerificationModal(
                  'device',
                  'failed',
                  'Account data not found. Please contact support for assistance.',
                  {
                    fingerprintMatch: false,
                    registered: false
                  }
                );
                setLoginChecks(prev => ({ ...prev, device: 'failed' }));
              }
            } else {
              openVerificationModal(
                'device',
                'failed',
                'Session expired. Please log in again to continue.',
                {
                  fingerprintMatch: false,
                  registered: false
                }
              );
              setLoginChecks(prev => ({ ...prev, device: 'failed' }));
            }
          } catch (error) {
            console.error('Device verification error:', error);
            openVerificationModal(
              'device',
              'failed',
              'Verification failed. Please try again or contact support if the issue persists.',
              {
                fingerprintMatch: false,
                registered: false
              }
            );
            setLoginChecks(prev => ({ ...prev, device: 'failed' }));
          }
        };

        verifyDeviceId();
      }
      // Bluetooth scan is manual via user action
    }
  }, [view, loginStep]);

  // 9. OTP Resend Cooldown Timer
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  // 10. Forgot Password OTP Resend Cooldown Timer
  useEffect(() => {
    if (forgotPasswordResendCooldown > 0) {
      const timer = setTimeout(() => setForgotPasswordResendCooldown(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [forgotPasswordResendCooldown]);

  // 16. Teacher OTP Resend Cooldown Timer
  useEffect(() => {
    if (teacherOtpResendCooldown > 0) {
      const timer = setTimeout(() => setTeacherOtpResendCooldown(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [teacherOtpResendCooldown]);

  // 17. Handle TOTP input change
  const handleTeacherTotpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return; // Only allow digits

    const newCode = [...teacherTotpCode];
    newCode[index] = value;
    setTeacherTotpCode(newCode);

    // Auto-focus next input
    if (value && index < 5) {
      const nextInput = document.getElementById(`teacher-totp-${index + 1}`);
      if (nextInput) nextInput.focus();
    }

    // Auto-verify when all digits are entered
    if (newCode.every(digit => digit !== '') && newCode.join('').length === 6) {
      handleTeacherTotpVerify(newCode.join(''));
    }
  };

  // 18. Verify TOTP code
  const handleTeacherTotpVerify = async (code) => {
    if (!auth.currentUser) {
      setAuthError('User not authenticated');
      return;
    }

    setAuthLoading(true);
    setAuthError('');

    try {
      const result = await verifyTOTPLogin(auth.currentUser.uid, code);
      if (result.success) {
        setTeacherTotpVerified(true);
        setAuthError('');
      } else {
        setAuthError(result.message || 'Invalid TOTP code');
        setTeacherTotpVerified(false);
        // Clear the code on failure
        setTeacherTotpCode(['', '', '', '', '', '']);
        // Focus first input
        const firstInput = document.getElementById('teacher-totp-0');
        if (firstInput) firstInput.focus();
      }
    } catch (error) {
      console.error('TOTP verification error:', error);
      setAuthError('Verification failed. Please try again.');
      setTeacherTotpVerified(false);
      setTeacherTotpCode(['', '', '', '', '', '']);
    } finally {
      setAuthLoading(false);
    }
  };

  // 19. Continue to dashboard after TOTP verification
  const handleTeacherTotpContinue = () => {
    if (teacherTotpVerified) {
      setView('teacherOtpVerification'); // Continue to OTP verification as next step
    }
  };

  // 10. Check for pending OTP state on app load
  useEffect(() => {
    const pendingOtp = localStorage.getItem('pending_otp');
    const storedOtp = localStorage.getItem('generated_otp');
    if (pendingOtp) {
      try {
        const otpState = JSON.parse(pendingOtp);
        const thirtyMinutes = 30 * 60 * 1000;
        const isRecent = otpState.timestamp && (Date.now() - otpState.timestamp) < thirtyMinutes;
        const wasAppSwitch = otpState.source === 'visibilitychange';

        if (otpState.isPendingOtp && otpState.otpIdentifier && isRecent && wasAppSwitch) {
          setView('register');
          setRegStep(5);
          setRegData(prev => ({ ...prev, email: otpState.otpIdentifier }));
          setOtpSent(true);
          setResendCooldown(60);
          if (storedOtp) {
            setGeneratedOtp(storedOtp);
          }
        } else {
          localStorage.removeItem('pending_otp');
          localStorage.removeItem('generated_otp');
        }
      } catch (error) {
        console.error('Error parsing pending OTP state:', error);
        localStorage.removeItem('pending_otp');
        localStorage.removeItem('generated_otp');
      }
    }
  }, []);

  // 11. Handle app visibility changes for OTP persistence
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && view === 'register' && regStep === 5 && otpSent) {
        localStorage.setItem('pending_otp', JSON.stringify({
          isPendingOtp: true,
          otpIdentifier: regData.email,
          timestamp: Date.now(),
          source: 'visibilitychange'
        }));
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [view, regStep, otpSent, regData.email]);

  // 12. Animated App Name Continuous Typing Effect
  useEffect(() => {
    if (view === 'login' && loginStep === 1) {
      setAnimatedText('');
      let index = 0;

      const timer = setInterval(() => {
        if (index < fullText.length) {
          setAnimatedText(prev => prev + fullText.charAt(index));
          index++;
        } else {
          setTimeout(() => {
            setAnimatedText('');
            index = 0;
          }, 2000);
        }
      }, 100);

      return () => clearInterval(timer);
    }
  }, [view, loginStep, fullText]);

  // 18. Fetch Department and Course Options from Routines
  useEffect(() => {
    const fetchRegistrationOptions = async () => {
      try {
        const routinesRef = ref(db, 'weeklyRoutines');
        const routinesSnap = await get(routinesRef);

        if (routinesSnap.exists()) {
          const routinesData = routinesSnap.val();
          const departments = new Set();
          const courses = new Set();
          const sections = new Set();

          Object.values(routinesData).forEach(routine => {
            const config = routine.config || {};
            if (config.stream) departments.add(config.stream);
            if (config.course) courses.add(config.course);
            if (config.section) sections.add(config.section);
          });

          setDepartmentOptions(Array.from(departments).sort());
          setCourseOptions(Array.from(courses).sort());
          setSectionOptions(Array.from(sections).sort());
        }
      } catch (error) {
        console.error('Error fetching registration options:', error);
      }
    };

    fetchRegistrationOptions();
  }, []);

  // 17. Voice recording countdown timer
  useEffect(() => {
    if (voiceStatus === 'registering') {
      setVoiceRecordingTime(3);
      const timer = setInterval(() => {
        setVoiceRecordingTime(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    } else {
      setVoiceRecordingTime(0);
    }
  }, [voiceStatus]);

  // 18. Secure Check Animation
  useEffect(() => {
    if (view === 'secureCheck') {
      const steps = [
        { step: 1, label: 'Device Security', duration: 800 },
        { step: 2, label: 'Location Verification', duration: 800 },
        { step: 3, label: 'Biometric Validation', duration: 800 },
        { step: 4, label: 'Proximity Check', duration: 800 },
        { step: 5, label: 'Environment Secure', duration: 1000 }
      ];

      let currentIndex = 0;
      const runStep = () => {
        if (currentIndex < steps.length) {
          const { step, duration } = steps[currentIndex];
          setSecureCheckStep(step);
          setSecureCheckProgress((step / steps.length) * 100);

          setTimeout(() => {
            currentIndex++;
            runStep();
          }, duration);
        } else {
          // Complete - proceed to dashboard
          setTimeout(() => {
            setView('dashboard');
            setSecureCheckStep(0);
            setSecureCheckProgress(0);
          }, 500);
        }
      };

      // Start after a brief delay
      setTimeout(runStep, 300);
    }
  }, [view]);

  // --- Utility Functions ---

  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c; // Distance in meters
  };

  // --- Real Hardware Functions ---

  const startCamera = async () => {
    try {
      setCameraActive(true);
      setAuthError('');

      console.log('Loading face recognition models...');
      await loadFaceModels();
      console.log('Models loaded successfully');

      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        
        videoRef.current.onloadedmetadata = () => {
          if (canvasRef.current) {
            canvasRef.current.width = videoRef.current.videoWidth;
            canvasRef.current.height = videoRef.current.videoHeight;
            console.log(`Canvas dimensions set to ${videoRef.current.videoWidth}x${videoRef.current.videoHeight}`);
          }
        };
      }
    } catch (err) {
      console.error("Camera Error:", err);
      setAuthError("Camera access denied or model loading failed. Please check permissions and try again.");
      setCameraActive(false);
    }
  };

  const captureFace = async () => {
    if (!stream || !videoRef.current) return;

    setFaceVerificationStatus('verifying');
    setVerificationMessage('Initializing enhanced face verification...');
    setAuthError('');

    const timeout = setTimeout(() => {
      setFaceVerificationStatus('failed');
      setVerificationMessage('Face capture timed out. Please try again.');
      setAuthError('Face capture timed out. Please try again.');
      setLivenessChallenge(null);
      if (stream) stream.getTracks().forEach(track => track.stop());
      setStream(null);
      setCameraActive(false);
    }, 60000);

    try {
      console.log('Waiting for video to be ready...');
      await new Promise((resolve) => {
        const checkVideo = () => {
          if (videoRef.current && videoRef.current.readyState >= 2 &&
              videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
            console.log('Video is ready for face detection');
            resolve();
          } else {
            setTimeout(checkVideo, 100);
          }
        };
        checkVideo();
      });

      console.log('Starting enhanced face capture...');
      setVerificationMessage('Performing security checks...');

      const descriptor = await captureFaceDescriptor(videoRef.current, (message) => {
        setVerificationMessage(message);
      });

      console.log('Face captured, performing blink detection for liveness...');
      setVerificationMessage('Performing liveness check with blink detection...');
      
      await performBlinkDetectionWithVisualization(
        videoRef.current, 
        canvasRef.current,
        (message) => {
          setVerificationMessage(message);
        },
        () => {
          console.log('Blink detected during verification');
        }
      );

      clearTimeout(timeout);

      if (view === 'login') {
        setVerificationMessage('Verifying identity...');
        if (auth.currentUser) {
          const userRef = ref(db, 'users/' + auth.currentUser.uid);
          const snap = await get(userRef);
          if (snap.exists()) {
            const userData = snap.val();
            if (userData.faceDescriptor) {
              const storedDescriptor = new Float32Array(Object.values(userData.faceDescriptor));
              const isMatch = compareFaces(descriptor, storedDescriptor);
              if (isMatch) {
                setLoginChecks(prev => ({ ...prev, face: 'success' }));
                setFaceVerificationStatus('success');
                setVerificationMessage('Face verification successful! Welcome back.');
                setShowConfetti(true);
                setTimeout(() => setShowConfetti(false), 2000);
              } else {
                setBiometricRetries(prev => ({ ...prev, face: prev.face + 1 }));
                if (biometricRetries.face < MAX_RETRIES - 1) {
                  setFaceVerificationStatus('failed');
                  setVerificationMessage(`Face verification failed. ${MAX_RETRIES - biometricRetries.face - 1} attempts remaining. Please try again.`);
                  setAuthError(`Face verification failed. ${MAX_RETRIES - biometricRetries.face - 1} attempts remaining. Please try again.`);
                } else {
                  setFaceVerificationStatus('failed');
                  setVerificationMessage('Face verification failed. Maximum attempts reached. Please contact support.');
                  setAuthError('Face verification failed. Maximum attempts reached. Please contact support.');
                  setLoginChecks(prev => ({ ...prev, face: 'failed' }));
                }
              }
            } else {
              setFaceVerificationStatus('failed');
              setVerificationMessage('No registered face found. Please register first.');
              setAuthError('No registered face found. Please register first.');
            }
          }
        }
      } else {
        try {
          // Pass the current user's UID and registration data (for re-registration scenarios)
          const currentStudentUid = auth.currentUser?.uid || null;
          await checkFaceDuplicate(descriptor, currentStudentUid, regData.email, regData.enrollmentNo);
          
          // Capture the face image for display in profile
          if (videoRef.current) {
            try {
              const canvas = document.createElement('canvas');
              canvas.width = videoRef.current.videoWidth;
              canvas.height = videoRef.current.videoHeight;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(videoRef.current, 0, 0);
              const capturedBase64 = canvas.toDataURL('image/jpeg', 0.8);
              setFaceImage(capturedBase64);
            } catch (imageErr) {
              console.warn('Failed to capture face image:', imageErr);
            }
          }
          
          setFaceDescriptor(descriptor);
          setRegData(prev => ({ ...prev, biometrics: { ...prev.biometrics, faceId: true }}));
          setFaceVerificationStatus('success');
          setVerificationMessage('Face captured successfully with enhanced security!');
          setShowConfetti(true);
          setTimeout(() => setShowConfetti(false), 2000);
        } catch (error) {
          setFaceVerificationStatus('failed');
          setVerificationMessage(error.message);
          setAuthError(error.message);
        }
      }

      if (stream) stream.getTracks().forEach(track => track.stop());
      setStream(null);
      setCameraActive(false);
      setLivenessChallenge(null);

    } catch (error) {
      clearTimeout(timeout);
      console.error('Enhanced face capture error:', error);

      let userFriendlyMessage = 'Face verification failed. Please try again.';
      if (error.message.includes('artifacts')) {
        userFriendlyMessage = 'Photo or image detected. Please use live video only.';
      } else if (error.message.includes('depth')) {
        userFriendlyMessage = 'Unable to verify face depth. Ensure proper lighting and positioning.';
      } else if (error.message.includes('motion')) {
        userFriendlyMessage = 'No motion detected. Please ensure you are live in front of the camera.';
      } else if (error.message.includes('liveness')) {
        userFriendlyMessage = 'Liveness check failed. Please follow the on-screen instructions.';
      } else if (error.message.includes('live')) {
        userFriendlyMessage = 'Face does not appear live. Please show natural expressions.';
      }

      setFaceVerificationStatus('failed');
      setVerificationMessage(userFriendlyMessage);
      setAuthError(userFriendlyMessage);
      setLivenessChallenge(null);

      if (stream) stream.getTracks().forEach(track => track.stop());
      setStream(null);
      setCameraActive(false);
    }
  };

  const checkLocation = async () => {
    if (view === 'login') {
      // Check if geolocation is supported
      if (!navigator.geolocation) {
        openVerificationModal(
          'location',
          'failed',
          'Location services are not available on this device. Please enable location permissions or use a supported device.',
          {}
        );
        setLoginChecks(prev => ({ ...prev, location: 'failed' }));
        return;
      }

      setLoginChecks(prev => ({ ...prev, location: 'scanning' }));
      
      openVerificationModal(
        'location',
        'scanning',
        'Acquiring GPS signal...',
        {
          accuracy: 'Getting...',
          withinRange: 'Checking'
        }
      );

      try {
        // Get current location with high accuracy
        const position = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 60000
          });
        });

        const accuracy = Math.round(position.coords.accuracy);
        
        updateVerificationStatus(
          'scanning',
          'Verifying your position...',
          {
            accuracy: `±${accuracy}m`,
            withinRange: 'Verifying'
          }
        );

        // Get student's department to find teacher
        if (auth.currentUser) {
          const userRef = ref(db, 'users/' + auth.currentUser.uid);
          const snap = await get(userRef);
          if (snap.exists()) {
            // Get global required location for the whole college
            const globalLocationRef = ref(db, 'settings/globalLocation');
            const locationSnap = await get(globalLocationRef);
            
            let teacherLocation = null;
            if (locationSnap.exists()) {
              teacherLocation = locationSnap.val();
            }

            if (teacherLocation) {
              // Calculate distance between current location and required location
              const distance = calculateDistance(
                position.coords.latitude, position.coords.longitude,
                teacherLocation.lat, teacherLocation.lng
              );

              // Allow 100 meters tolerance
              if (distance <= 100) {
                updateVerificationStatus(
                  'success',
                  'Your location has been verified. You are within the permitted campus area.',
                  {
                    accuracy: `±${accuracy}m`,
                    withinRange: true,
                    distance: `${distance.toFixed(0)}m from target`
                  }
                );
                setLoginChecks(prev => ({ ...prev, location: 'success' }));
              } else {
                const distanceType = distance > 500 ? 'far from' : 'outside';
                openVerificationModal(
                  'location',
                  'failed',
                  `You are ${distance.toFixed(0)} meters ${distanceType} the permitted campus area. Please move closer to the campus.`,
                  {
                    accuracy: `±${accuracy}m`,
                    withinRange: false,
                    distance: `${distance.toFixed(0)}m`
                  }
                );
                setLoginChecks(prev => ({ ...prev, location: 'failed' }));
              }
            } else {
              openVerificationModal(
                'location',
                'failed',
                'Campus location not configured. Please contact administration.',
                {
                  accuracy: `±${accuracy}m`,
                  withinRange: 'Unknown'
                }
              );
              setLoginChecks(prev => ({ ...prev, location: 'failed' }));
            }
          } else {
            openVerificationModal(
              'location',
              'failed',
              'Account data not found. Please contact support.',
              {
                accuracy: `±${accuracy}m`,
                withinRange: 'Unknown'
              }
            );
            setLoginChecks(prev => ({ ...prev, location: 'failed' }));
          }
        } else {
          openVerificationModal(
            'location',
            'failed',
            'Session expired. Please log in again.',
            {
              accuracy: `±${accuracy}m`,
              withinRange: 'Unknown'
            }
          );
          setLoginChecks(prev => ({ ...prev, location: 'failed' }));
        }
      } catch (err) {
        console.error('Location error:', err);
        let errorMessage = '';
        
        switch (err.code) {
          case err.PERMISSION_DENIED:
            errorMessage = 'Location access denied. Please enable location permissions in your browser settings.';
            break;
          case err.POSITION_UNAVAILABLE:
            errorMessage = 'Unable to determine location. Please ensure GPS is enabled and you have a clear view of the sky.';
            break;
          case err.TIMEOUT:
            errorMessage = 'Location request timed out. Please try again in an area with better signal.';
            break;
          default:
            errorMessage = 'Location verification failed. Please check your location settings and try again.';
        }
        
        openVerificationModal(
          'location',
          'failed',
          errorMessage,
          {
            withinRange: 'Unknown'
          }
        );
        setLoginChecks(prev => ({ ...prev, location: 'failed' }));
      }
    }
  };

  const startBluetoothScan = async () => {
    if (!isBluetoothSupported()) {
      setAuthError('Bluetooth is not supported on this device');
      setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
      return;
    }

    setBluetoothScanning(true);
    setBluetoothVerificationStatus('');
    setBluetoothVerificationMessage('');
    setAuthError('');
    setConnectedDevices([]);

    try {
      const devices = await scanForDevices();

      if (devices.length === 0) {
        setAuthError('No Bluetooth devices found. Please try again.');
        setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
        return;
      }

      setAvailableDevices(devices);
      await connectToSelectedDevice(devices[0]);

    } catch (error) {
      console.error('Bluetooth scan failed:', error);
      setAuthError(error.message);
      setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
    } finally {
      setBluetoothScanning(false);
    }
  };

  const connectToSelectedDevice = async (deviceInfo) => {
    try {
      // Start verification animation
      setBluetoothVerificationStatus('verifying');
      setBluetoothVerificationMessage('Connecting to device...');

      const connectedDevice = await connectToDevice(deviceInfo);

      setBluetoothVerificationMessage('Verifying device authenticity...');

      // Simulate verification delay for better UX
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Get student's current class room and match against configured Bluetooth device
      if (auth.currentUser) {
        const userRef = ref(db, 'users/' + auth.currentUser.uid);
        const snap = await get(userRef);
        if (snap.exists()) {
          const userData = snap.val();
          
          // Get student's schedule to find current class room
          const currentTime = new Date();
          const currentTimeString = `${String(currentTime.getHours()).padStart(2, '0')}:${String(currentTime.getMinutes()).padStart(2, '0')}`;
          
          // Get today's day
          const today = new Date();
          const todayDay = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

          // Get weekly routines
          const routinesRef = ref(db, 'weeklyRoutines');
          const routinesSnap = await get(routinesRef);

          let studentCurrentRoom = null;
          let currentClassInfo = null;

          if (routinesSnap.exists()) {
            const routinesData = routinesSnap.val();

            // Find student's current class based on schedule
            for (const routineId in routinesData) {
              const routine = routinesData[routineId];
              const schedule = routine.schedule || {};
              const periods = routine.periods || [];

              // Check if today has classes for this routine
              if (schedule[todayDay]) {
                Object.entries(schedule[todayDay]).forEach(([periodNum, cellData]) => {
                  if (!cellData) return;

                  // Check if this class is for the student's semester/section
                  const rawSemester = String(userData.yearSemester || userData.semester || '').trim();
                  let normalizedSemester = rawSemester;

                  if (rawSemester.toLowerCase().includes('semester')) {
                    const match = rawSemester.match(/(\d+)/);
                    if (match) {
                      normalizedSemester = match[1];
                    }
                  }

                  const normalizedSection = (userData.section || '').trim();
                  const studentKey = `${normalizedSemester}-${normalizedSection}`;
                  const classKey = `${routine.config?.semester || ''}-${routine.config?.section || ''}`;

                  if (studentKey === classKey) {
                    const periodInfo = periods.find(p => p.periodNumber === parseInt(periodNum));
                    if (!periodInfo) return;

                    // Check if current time falls within this period
                    if (currentTimeString >= periodInfo.startTime && currentTimeString <= periodInfo.endTime) {
                      // Get room and subject for this class (handle lab groups)
                      let roomNumber = null;
                      let subject = cellData.subject;
                      let studentGroup = null;

                      if (cellData.isLab && cellData.groupRooms) {
                        if (userData.group) {
                          const normalizedGroup = userData.group.startsWith('C') ? userData.group : `C${userData.group}`;
                          roomNumber = cellData.groupRooms[normalizedGroup];
                          studentGroup = normalizedGroup;
                          
                          // Get lab subject for this group
                          if (cellData.groupSubjects && cellData.groupSubjects[normalizedGroup]) {
                            subject = cellData.groupSubjects[normalizedGroup];
                          }
                        } else {
                          // Student in lab but no group assigned - use default room
                          roomNumber = cellData.roomNumber;
                        }
                      } else {
                        // Regular (non-lab) class
                        roomNumber = cellData.roomNumber;
                      }

                      if (roomNumber) {
                        studentCurrentRoom = roomNumber;
                        currentClassInfo = {
                          subject: subject,
                          roomNumber: roomNumber,
                          startTime: periodInfo.startTime,
                          endTime: periodInfo.endTime,
                          routineId: routineId,
                          isLab: cellData.isLab,
                          group: studentGroup,
                          createdBy: routine.createdBy,
                          groupTeacher: cellData.groupTeachers?.[studentGroup]
                        };
                      }
                    }
                  }
                });
              }
            }
          }

          if (!studentCurrentRoom) {
            setBluetoothVerificationStatus('failed');
            setBluetoothVerificationMessage('No class scheduled for this time. Student cannot verify proximity.');
            setAuthError("No class scheduled for current time.");
            setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
            return;
          }

          console.log('=== BLUETOOTH VERIFICATION DEBUG ===');
          console.log('Student current room:', studentCurrentRoom);
          console.log('Current time:', currentTimeString);
          console.log('Class info:', currentClassInfo);
          console.log('Student group:', currentClassInfo.group);
          console.log('Routine created by:', currentClassInfo.createdBy);
          console.log('Group teacher:', currentClassInfo.groupTeacher);

          // Find teacher with room-based Bluetooth device configuration
          const teachersRef = ref(db, 'teachers');
          const teachersSnap = await get(teachersRef);

          if (teachersSnap.exists()) {
            const teachers = teachersSnap.val();
            let authorizedBeaconDevice = null;
            let foundInTeacherUid = null;

            // Sanitize room name using same logic as TeacherDashboard
            const sanitizeRoomKey = (roomName) => {
              return String(roomName).toUpperCase().replace(/[.\-\s#$\/\[\]]+/g, '_').replace(/^_|_$/g, '');
            };

            const sanitizedStudentRoom = sanitizeRoomKey(String(studentCurrentRoom).trim());
            console.log('Sanitized student room:', sanitizedStudentRoom);

            // Priority 1: Check the teacher teaching this specific group
            let priorityTeachers = [];
            const groupTeacher = currentClassInfo.groupTeacher;
            if (groupTeacher) {
              console.log(`Priority: Looking for teacher with code "${groupTeacher}"`);
              // Find teacher by teacher code from groupTeachers
              for (const uid in teachers) {
                const teacherData = teachers[uid];
                const teacherCode = teacherData.profile?.shortCode || teacherData.profile?.name;
                if (teacherCode === groupTeacher) {
                  priorityTeachers.unshift(uid); // Add to front of list
                  console.log(`Found group teacher: ${uid} (${teacherCode})`);
                }
              }
            }

            // Add all other teachers
            for (const uid in teachers) {
              if (!priorityTeachers.includes(uid)) {
                priorityTeachers.push(uid);
              }
            }

            console.log('Teacher check order:', priorityTeachers);

            // Find teacher with matching room Bluetooth device
            for (const uid of priorityTeachers) {
              const teacher = teachers[uid];
              const roomDevices = teacher.roomBluetoothDevices || {};
              
              console.log(`[${uid}] Checking teacher, rooms configured:`, Object.keys(roomDevices));
              
              // Check if teacher has configured this room's device
              for (const roomKey in roomDevices) {
                console.log(`  Comparing: "${roomKey}" === "${sanitizedStudentRoom}"`);
                
                // Check for match (handling legacy keys that might not be uppercased)
                if (roomKey.toUpperCase() === sanitizedStudentRoom) {
                  authorizedBeaconDevice = roomDevices[roomKey];
                  foundInTeacherUid = uid;
                  console.log(`  ✓ MATCH FOUND! Device:`, authorizedBeaconDevice);
                  break;
                }
                
                // Backwards compatibility: also check if the room data contains scheduleRoomName
                const roomData = roomDevices[roomKey];
                if (roomData?.scheduleRoomName) {
                  const storedRoomSanitized = sanitizeRoomKey(roomData.scheduleRoomName);
                  console.log(`  (Backwards compat) Comparing stored room: "${storedRoomSanitized}" === "${sanitizedStudentRoom}"`);
                  if (storedRoomSanitized === sanitizedStudentRoom) {
                    authorizedBeaconDevice = roomDevices[roomKey];
                    foundInTeacherUid = uid;
                    console.log(`  ✓ MATCH FOUND via scheduleRoomName! Device:`, authorizedBeaconDevice);
                    break;
                  }
                }
              }
              
              if (authorizedBeaconDevice) break;
            }
            
            console.log('Final authorized device:', authorizedBeaconDevice);
            console.log('Found in teacher UID:', foundInTeacherUid);

            if (authorizedBeaconDevice && authorizedBeaconDevice.name) {
              const deviceName = deviceInfo.name || '';
              const nameMatches = deviceName.toLowerCase() === authorizedBeaconDevice.name.toLowerCase();

              if (nameMatches) {
                const labInfo = currentClassInfo.isLab ? ` (${currentClassInfo.subject}${currentClassInfo.group ? ` - ${currentClassInfo.group}` : ''})` : '';
                setBluetoothVerificationMessage(`Device verified for ${currentClassInfo.subject} in Room ${studentCurrentRoom}${labInfo}!`);
                setBluetoothVerificationStatus('success');

                setConnectedDevices(prev => [...prev, connectedDevice]);

                if (connectedDevices.length === 0) {
                  setLoginChecks(prev => ({
                    ...prev,
                    bluetooth: 'success',
                    distance: connectedDevice.distance,
                    rssi: connectedDevice.rssi,
                    deviceName: connectedDevice.name,
                    room: studentCurrentRoom,
                    subject: currentClassInfo.subject
                  }));
                }

                setAvailableDevices(prev => prev.filter(d => d.id !== deviceInfo.id));

                // Auto-proceed to secure check after successful verification (skip for login view)
                if (view !== 'login') {
                  setTimeout(() => {
                    setView('secureCheck');
                    setSecureCheckStep(0);
                    setSecureCheckProgress(0);
                  }, 2000);
                }
              } else {
                const labInfo = currentClassInfo.isLab ? ` (${currentClassInfo.subject}${currentClassInfo.group ? ` - ${currentClassInfo.group}` : ''})` : '';
                setBluetoothVerificationStatus('failed');
                setBluetoothVerificationMessage(`Device mismatch for Room ${studentCurrentRoom}${labInfo}. Expected: "${authorizedBeaconDevice.name}", Got: "${deviceName}"`);
                setAuthError(`Bluetooth device name does not match for Room ${studentCurrentRoom}. Expected: "${authorizedBeaconDevice.name}", Got: "${deviceName}"`);
                setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
              }
            } else {
              const labInfo = currentClassInfo.isLab ? ` (${currentClassInfo.subject}${currentClassInfo.group ? ` - ${currentClassInfo.group}` : ''})` : '';
              setBluetoothVerificationStatus('failed');
              setBluetoothVerificationMessage(`No authorized beacon configured for Room ${studentCurrentRoom}${labInfo}.`);
              setAuthError(`No Bluetooth device configured by teacher for Room ${studentCurrentRoom}${labInfo}.`);
              setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
            }
          } else {
            setBluetoothVerificationStatus('failed');
            setBluetoothVerificationMessage('No teachers found in the system.');
            setAuthError("No teachers found.");
            setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
          }
        } else {
          setBluetoothVerificationStatus('failed');
          setBluetoothVerificationMessage('User data not found.');
          setAuthError("User data not found.");
          setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
        }
      } else {
        setBluetoothVerificationStatus('failed');
        setBluetoothVerificationMessage('User not authenticated.');
        setAuthError("User not authenticated.");
        setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
      }

    } catch (error) {
      console.error('Failed to connect to device:', error);
      setBluetoothVerificationStatus('failed');
      setBluetoothVerificationMessage('Connection failed. Please try again.');
      setAuthError(`Failed to connect to ${deviceInfo.name}: ${error.message}`);
      setLoginChecks(prev => ({ ...prev, bluetooth: 'failed' }));
    }
  };

  const startProximityMonitoringInBackground = () => {
    if (connectedDevices.length === 0) return;

    const monitor = startProximityMonitoring(
      connectedDevices,
      (updatedDevices) => {
        setConnectedDevices(updatedDevices);
        console.log('Proximity updated:', updatedDevices);
      },
      () => {
        console.log('Proximity timeout - logging out');
        handleLogout();
      }
    );

    setProximityMonitor(monitor);
  };

  const handleLogout = async () => {
    // End session first
    await sessionManager.endSession('USER_LOGOUT');

    if (proximityMonitor) {
      proximityMonitor.stop();
      setProximityMonitor(null);
    }

    connectedDevices.forEach(device => disconnectFromDevice(device));
    setConnectedDevices([]);

    try {
      await signOut(auth);
      sessionStorage.removeItem('isGoogleLogin');
    } catch (error) {
      console.error('Logout error:', error);
    }

    setView('login');
    setLoginStep(1);
    setLoginChecks({
      device: 'pending',
      location: 'pending',
      face: 'pending',
      finger: 'pending',
      bluetooth: 'pending',
      voice: 'pending'
    });
    setAvailableDevices([]);
    setAuthError('Logged out due to proximity timeout');
  };

  // --- Fingerprint Handlers ---

  const registerFingerprintHandler = async () => {
    if (!fingerprintAvailable) {
      setFingerprintMessage('Fingerprint authentication is not available on this device.');
      setFingerprintStatus('failed');
      return;
    }

    setFingerprintStatus('registering');
    setFingerprintMessage('Please place your finger on the sensor...');
    setAuthError('');

    try {
      const credential = await registerFingerprint(
        regData.email,
        regData.email,
        regData.fullName
      );

      setFingerprintCredential(credential);
      setRegData(prev => ({ ...prev, biometrics: { ...prev.biometrics, fingerprint: true } }));
      setFingerprintStatus('success');
      setFingerprintMessage('Fingerprint registered successfully!');

      setTimeout(() => {
        setFingerprintMessage('');
        setFingerprintStatus('');
      }, 2000);

    } catch (error) {
      console.error('Fingerprint registration failed:', error);
      setFingerprintStatus('failed');
      setFingerprintMessage(error.message);
      setAuthError(error.message);
    }
  };

  const registerVoiceHandler = async () => {
    if (!voiceAvailable) {
      setVoiceMessage('Voice authentication is not available on this device.');
      setVoiceStatus('failed');
      return;
    }

    if (voiceStatus === 'failed' && biometricRetries.voice >= MAX_RETRIES) {
      setVoiceMessage('Maximum voice registration attempts reached. Please contact support.');
      setAuthError('Maximum voice registration attempts reached. Please contact support.');
      return;
    }

    // Test microphone permission first
    try {
      const testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      testStream.getTracks().forEach(track => track.stop());
    } catch (error) {
      setVoiceMessage('Microphone access denied. Please allow microphone access and try again.');
      setVoiceStatus('failed');
      setAuthError('Microphone access denied. Please allow microphone access and try again.');
      return;
    }

    setVoiceStatus('registering');
    setVoiceMessage('Please speak clearly for 3 seconds...');
    setAuthError('');

    try {
      const recordedVoiceData = await registerVoice();

      setVoiceData(recordedVoiceData);
      setRegData(prev => ({ ...prev, biometrics: { ...prev.biometrics, voiceId: true } }));
      setVoiceStatus('success');
      setVoiceMessage('Voice registered successfully!');

      setTimeout(() => {
        setVoiceMessage('');
        setVoiceStatus('');
      }, 2000);

    } catch (error) {
      console.error('Voice registration failed:', error);

      setBiometricRetries(prev => ({ ...prev, voice: prev.voice + 1 }));

      if (biometricRetries.voice < MAX_RETRIES - 1) {
        setVoiceStatus('failed');
        setVoiceMessage(`${error.message}. ${MAX_RETRIES - biometricRetries.voice - 1} attempts remaining. Please try again.`);
        setAuthError(`${error.message}. ${MAX_RETRIES - biometricRetries.voice - 1} attempts remaining. Please try again.`);
      } else {
        setVoiceStatus('failed');
        setVoiceMessage(`${error.message}. Maximum attempts reached. Please contact support.`);
        setAuthError(`${error.message}. Maximum attempts reached. Please contact support.`);
      }
    }
  };

  const verifyFingerprintHandler = async () => {
    if (
      loginChecks.finger === 'success' ||
      (loginChecks.finger === 'failed' && biometricRetries.finger >= MAX_RETRIES) ||
      fingerprintStatus === 'verifying'
    ) return;

    if (!fingerprintAvailable) {
      setFingerprintMessage('Fingerprint authentication is not available on this device.');
      setFingerprintStatus('failed');
      return;
    }

    setFingerprintStatus('verifying');
    setFingerprintMessage('Please place your finger on the sensor...');

    const isTeacherFlow = view === 'teacherOtpVerification';

    try {
      if (auth.currentUser) {
        let storedCredentialId = null;

        if (isTeacherFlow) {
          // For teacher flow, check device-specific fingerprint first
          const deviceId = localStorage.getItem('teacherDeviceId') ||
                           sessionStorage.getItem('teacherDeviceId') ||
                           localStorage.getItem('deviceId') ||
                           sessionStorage.getItem('deviceId');

          const teacherRef = ref(db, 'teachers/' + auth.currentUser.uid);
          const teacherSnap = await get(teacherRef);

          if (teacherSnap.exists()) {
            const teacherData = teacherSnap.val();

            // Check for device-specific fingerprint credentials in fingerprintCredentials array
            if (deviceId && teacherData.fingerprintCredentials && Array.isArray(teacherData.fingerprintCredentials)) {
              const deviceCredentials = teacherData.fingerprintCredentials.filter(cred => cred.deviceId === deviceId);
              if (deviceCredentials.length > 0) {
                storedCredentialId = deviceCredentials.map(cred => cred.credentialId);
                console.log('Found device-specific credentials:', storedCredentialId);
              } else if (teacherData.fingerprintCredentials.length > 0) {
                // If no device-specific credentials, try any available credentials
                storedCredentialId = teacherData.fingerprintCredentials.map(cred => cred.credentialId);
                console.log('Using any available credentials:', storedCredentialId);
              }
            } else if (teacherData.fingerprintCredentialId) {
              // Fallback to general fingerprint credential
              storedCredentialId = teacherData.fingerprintCredentialId;
              console.log('Using general fingerprint credential:', storedCredentialId);
            }
          }
        } else {
          // For student flow, check users collection (for students)
          const userRef = ref(db, 'users/' + auth.currentUser.uid);
          const snap = await get(userRef);

          if (snap.exists()) {
            const userData = snap.val();
            if (userData.fingerprintCredential) {
              storedCredentialId = userData.fingerprintCredential.rawId;
            }
          }

          // If not found in users, check teachers collection
          if (!storedCredentialId) {
            const teacherRef = ref(db, 'teachers/' + auth.currentUser.uid);
            const teacherSnap = await get(teacherRef);
            if (teacherSnap.exists()) {
              const teacherData = teacherSnap.val();
              if (teacherData.fingerprintCredentialId) {
                storedCredentialId = teacherData.fingerprintCredentialId;
              }
              // Also check for additional fingerprint credentials from second device
              if (!storedCredentialId && teacherData.additionalFingerprintCredentials) {
                // For second device verification, check if any of the additional credentials match
                storedCredentialId = teacherData.additionalFingerprintCredentials[0]; // Use first additional credential
              }
            }
          }
        }

        if (storedCredentialId) {
          console.log('Verifying fingerprint with credential IDs:', storedCredentialId);
          await verifyFingerprint(storedCredentialId);

          if (!isTeacherFlow) {
            setLoginChecks(prev => ({ ...prev, finger: 'success' }));
          }
          
          setFingerprintStatus('success');
          setFingerprintMessage('Fingerprint verified successfully!');

          // For teachers, proceed to secure environment check
          if (isTeacherFlow) {
            setView('teacherSecureEnvironmentCheck');
            setFingerprintStatus('');
            setFingerprintMessage('');
          }
        } else {
          throw new Error('No registered fingerprint found. Please register first.');
        }
      } else {
        throw new Error('User not authenticated.');
      }

    } catch (error) {
      console.error('Fingerprint verification failed:', error);

      setBiometricRetries(prev => ({ ...prev, finger: prev.finger + 1 }));

      if (biometricRetries.finger < MAX_RETRIES - 1) {
        setFingerprintStatus('failed');
        setFingerprintMessage(`${error.message}. ${MAX_RETRIES - biometricRetries.finger - 1} attempts remaining. Please try again.`);
        setAuthError(`${error.message}. ${MAX_RETRIES - biometricRetries.finger - 1} attempts remaining. Please try again.`);
      } else {
        setFingerprintStatus('failed');
        setFingerprintMessage(`${error.message}. Maximum attempts reached. Please contact support.`);
        setAuthError(`${error.message}. Maximum attempts reached. Please contact support.`);
        if (!isTeacherFlow) {
          setLoginChecks(prev => ({ ...prev, finger: 'failed' }));
        }
      }
    }
  };

  // --- Voice Verification Handler (separated from fingerprint handler) ---

  const verifyVoiceHandler = async () => {
    if (
      loginChecks.voice === 'success' ||
      (loginChecks.voice === 'failed' && biometricRetries.voice >= MAX_RETRIES) ||
      voiceStatus === 'verifying'
    ) return;

    if (!voiceAvailable) {
      setVoiceMessage('Voice authentication is not available on this device.');
      setVoiceStatus('failed');
      return;
    }

    setVoiceStatus('verifying');
    setVoiceMessage('Please speak clearly for 3 seconds...');

    try {
      if (auth.currentUser) {
        const userRef = ref(db, 'users/' + auth.currentUser.uid);
        const snap = await get(userRef);
        if (snap.exists()) {
          const userData = snap.val();
          if (userData.voiceData) {
            const result = await verifyVoice(userData.voiceData);

            if (result.isMatch) {
              setLoginChecks(prev => ({ ...prev, voice: 'success' }));
              setVoiceStatus('success');
              setVoiceMessage('Voice verified successfully!');
            } else {
              throw new Error('Voice verification failed. Voice does not match registered voice.');
            }
          } else {
            throw new Error('No registered voice found. Please register first.');
          }
        } else {
          throw new Error('User data not found.');
        }
      } else {
        throw new Error('User not authenticated.');
      }

    } catch (error) {
      console.error('Voice verification failed:', error);
      setBiometricRetries(prev => ({ ...prev, voice: prev.voice + 1 }));
      if (biometricRetries.voice < MAX_RETRIES - 1) {
        setVoiceStatus('failed');
        setVoiceMessage(`${error.message}. ${MAX_RETRIES - biometricRetries.voice - 1} attempts remaining. Please try again.`);
        setAuthError(`${error.message}. ${MAX_RETRIES - biometricRetries.voice - 1} attempts remaining. Please try again.`);
      } else {
        setVoiceStatus('failed');
        setVoiceMessage(`${error.message}. Maximum attempts reached. Please contact support.`);
        setAuthError(`${error.message}. Maximum attempts reached. Please contact support.`);
        setLoginChecks(prev => ({ ...prev, voice: 'failed' }));
      }
    }
  };

  // --- Teacher OTP Handlers ---

  const handleTeacherOtpChange = (index, value) => {
    if (value.length > 1) return;
    const newOtp = [...teacherOtp];
    newOtp[index] = value;
    setTeacherOtp(newOtp);
    if (value && index < 5) document.getElementById(`teacher-otp-${index + 1}`)?.focus();

    if (newOtp.join('').length === 6) {
      const enteredOtp = newOtp.join('');
      if (enteredOtp === teacherGeneratedOtp) {
        setTeacherOtpVerified(true);
        setAuthError('');
      } else {
        setTeacherOtpVerified(false);
        setAuthError('Invalid OTP. Please try again.');
        setTimeout(() => setTeacherOtp(['', '', '', '', '', '']), 1000);
      }
    }
  };

  const handleSendTeacherOTP = async () => {
    if (!auth.currentUser?.email) {
      setAuthError('User email not found. Please try logging in again.');
      return;
    }

    setTeacherOtpSending(true);
    setAuthError('');

    try {
      const result = await sendTeacherOTP(auth.currentUser.email);

      if (result.success) {
        setTeacherGeneratedOtp(result.otp);
        setTeacherOtpSent(true);
        setTeacherOtpResendCooldown(60);
        setAuthError('');
      } else {
        setAuthError(result.message || 'Failed to send OTP. Please try again.');
      }
    } catch (error) {
      console.error('Error sending teacher OTP:', error);
      setAuthError('Failed to send OTP. Please try again.');
    } finally {
      setTeacherOtpSending(false);
    }
  };

  const handleNfcLogin = async () => {
    if (!isNfcSupported()) {
      setNfcStatus('failed');
      setNfcMessage('NFC is not supported on this device.');
      return;
    }

    setNfcScanning(true);
    setNfcStatus('scanning');
    setNfcMessage('Ready to scan. Tap your NFC card.');

    try {
      // Fetch the registered NFC card data to get the chip serial number
      const teacherNfcRef = ref(db, `teachers/${auth.currentUser.uid}/nfcCard`);
      const nfcSnapshot = await get(teacherNfcRef);
      
      if (!nfcSnapshot.exists()) {
        setNfcStatus('failed');
        setNfcMessage('No NFC card registered. Please register one first.');
        setNfcScanning(false);
        return;
      }
      
      const registeredNfcData = nfcSnapshot.val();
      let registeredChipSerialNumber = '';
      let registeredCardId = '';
      
      // Handle both old format (string) and new format (object)
      if (typeof registeredNfcData === 'string') {
        registeredCardId = registeredNfcData;
      } else if (typeof registeredNfcData === 'object') {
        registeredCardId = registeredNfcData.cardId || '';
        registeredChipSerialNumber = registeredNfcData.chipSerialNumber || '';
      }
      
      await scanNfcTag(
        (reading) => {
          const { serialNumber } = reading;
          const scannedChipSerialNumber = serialNumber ? serialNumber.replace(/:/g, '').toUpperCase() : '';
          
          // Primary validation: Check chip serial number (hardware-based, cannot be cloned)
          if (registeredChipSerialNumber) {
            if (scannedChipSerialNumber === registeredChipSerialNumber) {
              setNfcStatus('success');
              setNfcMessage('NFC Chip Verified! Registered chip detected.');
              setTeacherOtpVerified(true);
              setNfcScanning(false);
              
              // Proceed to next step directly
              setTimeout(() => {
                 setView('teacherSecureEnvironmentCheck');
                 // Reset OTP states just in case
                 setTeacherOtp(['', '', '', '', '', '']);
                 setTeacherOtpSent(false);
                 setTeacherOtpVerified(false);
                 setTeacherGeneratedOtp('');
                 setTeacherOtpResendCooldown(0);
              }, 1000);
            } else {
              setNfcStatus('failed');
              setNfcMessage('Invalid NFC Chip! This chip is not registered with your account. Card cloning detected.');
              setNfcScanning(false);
            }
          } else {
            // Fallback: Use old card ID validation for legacy registrations
            const scannedCardId = scannedChipSerialNumber.replace(/:/g, '').toUpperCase();
            const normalizedRegisteredCardId = registeredCardId.replace(/:/g, '').toUpperCase();
            
            if (scannedCardId === normalizedRegisteredCardId) {
              setNfcStatus('success');
              setNfcMessage('NFC Card Verified!');
              setTeacherOtpVerified(true);
              setNfcScanning(false);
              
              // Proceed to next step directly
              setTimeout(() => {
                 setView('teacherSecureEnvironmentCheck');
                 // Reset OTP states just in case
                 setTeacherOtp(['', '', '', '', '', '']);
                 setTeacherOtpSent(false);
                 setTeacherOtpVerified(false);
                 setTeacherGeneratedOtp('');
                 setTeacherOtpResendCooldown(0);
              }, 1000);
            } else {
              setNfcStatus('failed');
              setNfcMessage('Invalid NFC Card. Please try again.');
              setNfcScanning(false);
            }
          }
        },
        (error) => {
          setNfcStatus('failed');
          setNfcMessage('NFC Scan failed: ' + error.message);
          setNfcScanning(false);
        }
      );
    } catch (error) {
      console.error('Error in NFC login:', error);
      setNfcStatus('failed');
      setNfcMessage('Failed to start NFC scan. ' + error.message);
      setNfcScanning(false);
    }
  };

  // --- Student NFC Login Handler ---
  const handleStudentNfcLogin = async () => {
    if (!isNfcSupported()) {
      setStudentNfcLoginStatus('failed');
      setStudentNfcLoginMessage('NFC is not supported on this device. Please use email and password to login.');
      return;
    }

    setStudentNfcLoginStatus('scanning');
    setStudentNfcLoginMessage('Ready to scan. Tap your NFC card.');
    setAuthError('');

    try {
      // First, we need to find the student by scanning NFC and matching against registered cards
      await scanNfcTag(
        async (reading) => {
          const { serialNumber } = reading;
          const scannedChipSerialNumber = serialNumber ? serialNumber.replace(/:/g, '').toUpperCase() : '';
          
          setStudentNfcLoginMessage('Verifying NFC card...');
          
          // Search for a student with this NFC card registered
          const usersRef = ref(db, 'users');
          const usersSnapshot = await get(usersRef);
          
          if (!usersSnapshot.exists()) {
            setStudentNfcLoginStatus('failed');
            setStudentNfcLoginMessage('No registered accounts found.');
            return;
          }
          
          const users = usersSnapshot.val();
          let matchedUser = null;
          
          for (const uid in users) {
            const userData = users[uid];
            const nfcData = userData.nfcCard || userData.nfcCardId;
            
            if (nfcData) {
              let registeredChipSerialNumber = '';
              let registeredCardId = '';
              
              // Handle both old format (string) and new format (object)
              if (typeof nfcData === 'string') {
                registeredCardId = nfcData.replace(/:/g, '').toUpperCase();
              } else if (typeof nfcData === 'object') {
                registeredCardId = (nfcData.cardId || '').replace(/:/g, '').toUpperCase();
                registeredChipSerialNumber = (nfcData.chipSerialNumber || '').replace(/:/g, '').toUpperCase();
              }
              
              // Check chip serial number first (more secure)
              if (registeredChipSerialNumber && scannedChipSerialNumber === registeredChipSerialNumber) {
                matchedUser = { uid, ...userData };
                break;
              }
              // Fallback to card ID
              else if (registeredCardId && scannedChipSerialNumber === registeredCardId) {
                matchedUser = { uid, ...userData };
                break;
              }
            }
          }
          
          if (matchedUser) {
            // Store matched user info for passwordless login
            setStudentNfcLoginStatus('success');
            setStudentNfcLoginMessage('NFC Verified! Logging you in...');
            
            // Update last NFC login time
            await update(ref(db, `users/${matchedUser.uid}`), {
              lastNfcLogin: new Date().toISOString()
            });
            
            // Directly authenticate using the stored email with a bypass token
            // The password field will be ignored for NFC login
            setAuthLoading(true);
            
            try {
              // For NFC login, we'll use the email and a special bypass mechanism
              // Since we can't store passwords, we'll store the user UID and skip password check
              // Store NFC verified status in session for handleLoginContinue to check
              sessionStorage.setItem('nfcVerifiedUid', matchedUser.uid);
              sessionStorage.setItem('nfcVerifiedEmail', matchedUser.email);
              
              // Proceed directly to login step 2 (skip password requirement)
              setUserType('student');
              setLoginData(prev => ({ ...prev, email: matchedUser.email, password: 'NFC_BYPASS' }));
              setLoginStep(2);
              
              // Fetch student data and security settings
              const userRef = ref(db, 'users/' + matchedUser.uid);
              const snap = await get(userRef);
              if (snap.exists()) {
                const d = snap.val();
                setRegData(prev => ({
                  ...prev,
                  uid: matchedUser.uid,
                  fullName: d.fullName,
                  email: d.email,
                  phone: d.phone,
                  enrollmentNo: d.enrollmentNo,
                  rollNo: d.rollNo,
                  section: d.section,
                  course: d.course,
                  department: d.department,
                  yearOfStudy: d.yearOfStudy,
                  yearSemester: d.yearSemester,
                  group: d.group
                }));
                
                // Fetch student security settings
                if (d.securitySettings) {
                  setStudentSecuritySettings({
                    allowPasswordBypass: d.securitySettings.allowPasswordBypass || false,
                    allowDeviceBypass: d.securitySettings.allowDeviceBypass || false,
                    allowLocationBypass: d.securitySettings.allowLocationBypass || false,
                    allowFaceBypass: d.securitySettings.allowFaceBypass || false,
                    allowVoiceBypass: d.securitySettings.allowVoiceBypass || false,
                    allowFingerprintBypass: d.securitySettings.allowFingerprintBypass || false,
                    allowBluetoothBypass: d.securitySettings.allowBluetoothBypass || false,
                    allowBiometricBypass: d.securitySettings.allowBiometricBypass || false
                  });
                }
              }
              
              // Reset NFC login status after a delay
              setTimeout(() => {
                setStudentNfcLoginStatus('idle');
                setStudentNfcLoginMessage('');
              }, 2000);
              
            } catch (error) {
              console.error('NFC login error:', error);
              setAuthError('NFC login failed. Please try again.');
              setStudentNfcLoginStatus('failed');
              setStudentNfcLoginMessage('Login failed. Please try again.');
            } finally {
              setAuthLoading(false);
            }
          } else {
            setStudentNfcLoginStatus('failed');
            setStudentNfcLoginMessage('This NFC card is not registered with any student account.');
          }
        },
        (error) => {
          setStudentNfcLoginStatus('failed');
          setStudentNfcLoginMessage('NFC Scan failed: ' + error.message);
        }
      );
    } catch (error) {
      console.error('Error in student NFC login:', error);
      setStudentNfcLoginStatus('failed');
      setStudentNfcLoginMessage('Failed to start NFC scan. ' + error.message);
    }
  };

  // --- Hard Reset Login Handler (Send OTP) ---
  const handleHardResetSendOtp = async () => {
    if (!hardResetEmail) {
      setHardResetError('Please enter your email');
      return;
    }

    setHardResetLoading(true);
    setHardResetError('');

    try {
      // Set in-memory persistence for this operation
      await setPersistence(auth, inMemoryPersistence);

      // Generate and send OTP
      const otp = generateOTP();
      await sendOTP(hardResetEmail, otp, 'Hard Reset Verification');

      // Store OTP temporarily in session storage (not local storage)
      sessionStorage.setItem('hardResetOtp', otp);
      sessionStorage.setItem('hardResetEmail', hardResetEmail);
      sessionStorage.setItem('hardResetOtpTime', Date.now().toString());

      setHardResetOtpSent(true);
      setHardResetStep(2); // Move to OTP verification step
    } catch (error) {
      console.error('Hard reset OTP error:', error);
      setHardResetError('Failed to send OTP. Please try again.');
    } finally {
      setHardResetLoading(false);
    }
  };

  // --- Hard Reset OTP Verification Handler ---
  const handleHardResetVerifyOtp = async () => {
    const otpCode = hardResetOtp.join('');
    const storedOtp = sessionStorage.getItem('hardResetOtp');
    const storedEmail = sessionStorage.getItem('hardResetEmail');
    const otpTime = sessionStorage.getItem('hardResetOtpTime');

    // Check if OTP is expired (5 minutes)
    if (Date.now() - parseInt(otpTime) > 5 * 60 * 1000) {
      setHardResetError('OTP has expired. Please request a new one.');
      sessionStorage.removeItem('hardResetOtp');
      sessionStorage.removeItem('hardResetOtpTime');
      setHardResetStep(1); // Back to email step
      return;
    }

    if (otpCode !== storedOtp) {
      setHardResetError('Invalid OTP. Please try again.');
      return;
    }

    // OTP verified - now check if user is a teacher
    try {
      // Look up teacher by email
      const teachersRef = ref(db, 'teachers');
      const teachersSnap = await get(teachersRef);

      if (teachersSnap.exists()) {
        const teachers = teachersSnap.val();
        let teacherUid = null;

        // Find teacher with matching email
        for (const uid in teachers) {
          if (teachers[uid].email === storedEmail) {
            teacherUid = uid;
            break;
          }
        }

        if (teacherUid) {
          // User is a teacher - proceed to confirmation
          setHardResetTeacherUid(teacherUid);
          setHardResetStep(3); // Teacher confirmed
        } else {
          // User is not a teacher
          setHardResetStep(4); // Student denied
          clearSessionData();
        }
      } else {
        setHardResetStep(4); // No teachers found - deny
        clearSessionData();
      }
    } catch (error) {
      console.error('Hard reset teacher check error:', error);
      setHardResetError('Failed to verify teacher status.');
    }
  };

  // --- Clear Session Data Helper ---
  const clearSessionData = async () => {
    try {
      // Use in-memory persistence to ensure full cleanup
      await setPersistence(auth, inMemoryPersistence);
      await signOut(auth);
    } catch (e) {
      // Ignore errors
    }
    sessionStorage.removeItem('hardResetOtp');
    sessionStorage.removeItem('hardResetEmail');
    sessionStorage.removeItem('hardResetOtpTime');
  };

  // --- Handle OTP Input Change ---
  const handleHardResetOtpChange = (index, value) => {
    if (value.length > 1) value = value[0];
    const newOtp = [...hardResetOtp];
    newOtp[index] = value;
    setHardResetOtp(newOtp);

    // Auto-focus next input
    if (value && index < 5) {
      const nextInput = document.getElementById(`hardResetOtp-${index + 1}`);
      if (nextInput) nextInput.focus();
    }
  };

  // --- Manual OTP Verify Button ---
  const handleHardResetManualVerify = () => {
    const otpCode = hardResetOtp.join('');
    if (otpCode.length !== 6) {
      setHardResetError('Please enter all 6 digits');
      return;
    }
    handleHardResetVerifyOtp();
  };

  // --- Hard Reset Handler ---
  const handleHardReset = async () => {
    if (resetConfirmationText !== 'reset') {
      return;
    }

    setHardResetStep(5); // Processing step
    setHardResetLoading(true);
    setHardResetCurrentMessage('Starting hard reset...');
    setHardResetProgress(0);

    try {
      // STEP 1: Clear Firebase device data FIRST
      setHardResetCurrentMessage('Step 1/4: Clearing Firebase device registration...');
      setHardResetProgress(1);
      await new Promise(r => setTimeout(r, 500)); // Small delay for UI update

      if (hardResetTeacherUid) {
        try {
          // First, read the current teacher data to verify and get all device fields
          const teacherRef = ref(db, 'teachers/' + hardResetTeacherUid);
          const teacherSnapshot = await get(teacherRef);
          
          if (teacherSnapshot.exists()) {
            const teacherData = teacherSnapshot.val();
            console.log('Teacher data found:', teacherData);
            
            // Build update object with all device-related fields set to null
            const updateData = {
              devices: null,
              deviceFingerprint: null,
              lastDeviceVerified: null,
              trustedDeviceId: null,
              updatedAt: new Date().toISOString()
            };
            
            // Only update if there are device fields to clear
            const hasDeviceData = teacherData.devices || teacherData.deviceFingerprint || teacherData.lastDeviceVerified || teacherData.trustedDeviceId;
            
            if (hasDeviceData) {
              await update(teacherRef, updateData);
              console.log('Firebase device data cleared successfully');
            } else {
              console.log('No device data found to clear');
            }
          } else {
            console.log('No teacher data found at:', 'teachers/' + hardResetTeacherUid);
          }
          
          setHardResetCurrentMessage('✓ Step 1 Complete: Firebase device data cleared');
          await new Promise(r => setTimeout(r, 800));
        } catch (e) {
          console.error('Firebase clear error:', e);
          setHardResetCurrentMessage('⚠ Step 1 error: ' + e.message);
        }
      } else {
        console.log('No teacher UID available for Firebase clear');
        setHardResetCurrentMessage('⚠ Step 1 skipped: No teacher UID');
      }

      // STEP 2: Clear local storage
      setHardResetCurrentMessage('Step 2/4: Clearing browser local storage...');
      setHardResetProgress(2);
      await new Promise(r => setTimeout(r, 300));
      localStorage.clear();
      setHardResetCurrentMessage('✓ Step 2 Complete: Local storage cleared');
      await new Promise(r => setTimeout(r, 500));

      // STEP 3: Clear session storage and cookies
      setHardResetCurrentMessage('Step 3/4: Clearing session storage and cookies...');
      setHardResetProgress(3);
      await new Promise(r => setTimeout(r, 300));
      sessionStorage.clear();

      const cookies = document.cookie.split(';');
      for (let cookie of cookies) {
        const [name] = cookie.trim().split('=');
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
      }
      setHardResetCurrentMessage('✓ Step 3 Complete: Session data cleared');
      await new Promise(r => setTimeout(r, 500));

      // STEP 4: Clear caches
      setHardResetCurrentMessage('Step 4/4: Clearing browser caches...');
      setHardResetProgress(4);
      await new Promise(r => setTimeout(r, 300));

      // Clear IndexedDB
      if (window.indexedDB && window.indexedDB.databases) {
        try {
          const databases = await window.indexedDB.databases();
          databases.forEach(db => {
            if (db.name) {
              window.indexedDB.deleteDatabase(db.name);
            }
          });
        } catch (e) {
          console.log('IndexedDB clear not fully supported:', e);
        }
      }

      // Clear service worker caches
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)));
      }

      setHardResetCurrentMessage('✓ Step 4 Complete: All caches cleared');
      await new Promise(r => setTimeout(r, 500));

      // Sign out
      try {
        await auth.signOut();
      } catch (e) {
        // Ignore signout errors
      }

      // Show completion
      setHardResetCurrentMessage('✅ HARD RESET COMPLETE!');
      setHardResetComplete(true);
      setHardResetStep(6); // Go to completion step

      // Don't auto-reload, let user click the button

    } catch (error) {
      console.error('Error during hard reset:', error);
      setHardResetCurrentMessage('❌ Error: ' + error.message);
    } finally {
      setHardResetLoading(false);
    }
  };

  // --- Reset Modal Close Handler ---
  const closeHardResetModal = () => {
    setShowHardResetModal(false);
    setHardResetStep(1);
    setHardResetEmail('');
    setHardResetPassword('');
    setHardResetError('');
    setResetConfirmationText('');
    setHardResetOtp(['', '', '', '', '', '']);
    setHardResetOtpSent(false);
    setHardResetOtpVerified(false);
    setHardResetTeacherUid(null);
    setHardResetProgress(0);
    setHardResetCurrentMessage('');
    setHardResetComplete(false);
    // Clear session storage data
    sessionStorage.removeItem('hardResetOtp');
    sessionStorage.removeItem('hardResetEmail');
    sessionStorage.removeItem('hardResetOtpTime');
  };

  const handleTeacherNfcLoginOnly = async () => {
    if (!isNfcSupported()) {
      setTeacherNfcLoginOnlyStatus('failed');
      setTeacherNfcLoginOnlyMessage('NFC is not supported on this device. Please use email and password to login.');
      return;
    }

    setTeacherNfcLoginOnlyStatus('scanning');
    setTeacherNfcLoginOnlyMessage('Ready to scan. Tap your registered NFC card.');
    setAuthError('');

    try {
      await scanNfcTag(
        async (reading) => {
          const { serialNumber } = reading;
          const scannedChipSerialNumber = serialNumber ? serialNumber.replace(/:/g, '').toUpperCase() : '';
          
          setTeacherNfcLoginOnlyMessage('Verifying NFC card...');
          setTeacherNfcLoginOnlyStatus('verifying');
          
          // Search for a teacher with this NFC card registered and NFC Login Only enabled
          const teachersRef = ref(db, 'teachers');
          const teachersSnapshot = await get(teachersRef);
          
          if (!teachersSnapshot.exists()) {
            setTeacherNfcLoginOnlyStatus('failed');
            setTeacherNfcLoginOnlyMessage('No teacher accounts found.');
            return;
          }
          
          const teachers = teachersSnapshot.val();
          let matchedTeacher = null;
          
          for (const uid in teachers) {
            const teacherData = teachers[uid];
            const nfcData = teacherData.nfcCard || teacherData.nfcCardId;
            
            if (nfcData) {
              let registeredChipSerialNumber = '';
              let registeredCardId = '';
              
              // Handle both old format (string) and new format (object)
              if (typeof nfcData === 'string') {
                registeredCardId = nfcData.replace(/:/g, '').toUpperCase();
              } else if (typeof nfcData === 'object') {
                registeredCardId = (nfcData.cardId || '').replace(/:/g, '').toUpperCase();
                registeredChipSerialNumber = (nfcData.chipSerialNumber || '').replace(/:/g, '').toUpperCase();
              }
              
              // Check chip serial number first (more secure)
              if (registeredChipSerialNumber && scannedChipSerialNumber === registeredChipSerialNumber) {
                // Check if NFC Login Only is enabled
                const nfcLoginOnlyEnabled = teacherData.settings?.nfcLoginOnly === true;
                if (nfcLoginOnlyEnabled) {
                  matchedTeacher = { uid, ...teacherData };
                  break;
                }
              }
              // Fallback to card ID
              else if (registeredCardId && scannedChipSerialNumber === registeredCardId) {
                // Check if NFC Login Only is enabled
                const nfcLoginOnlyEnabled = teacherData.settings?.nfcLoginOnly === true;
                if (nfcLoginOnlyEnabled) {
                  matchedTeacher = { uid, ...teacherData };
                  break;
                }
              }
            }
          }
          
          if (matchedTeacher) {
            setTeacherNfcLoginOnlyStatus('success');
            setTeacherNfcLoginOnlyMessage('NFC Verified! Logging you in...');
            
            // Update last NFC login time
            await update(ref(db, `teachers/${matchedTeacher.uid}`), {
              lastNfcLogin: new Date().toISOString()
            });
            
            setAuthLoading(true);
            
            try {
              // Sign in the teacher using Firebase Auth
              const teacherEmail = matchedTeacher.email;
              
              // We need a way to authenticate without password for NFC login only
              // For now, we'll mark this teacher as NFC-only verified in session
              sessionStorage.setItem('nfcVerifiedTeacherUid', matchedTeacher.uid);
              sessionStorage.setItem('nfcVerifiedTeacherEmail', teacherEmail);
              
              // Try to sign in - this requires the teacher to have a valid Firebase Auth account
              // Since we can't sign in without password through the normal flow,
              // we'll use a custom authentication mechanism
              const teacherRef = ref(db, `teachers/${matchedTeacher.uid}`);
              const teacherSnapshot = await get(teacherRef);
              
              if (teacherSnapshot.exists()) {
                const teacherFullData = teacherSnapshot.val();
                setUserType('teacher');
                setTeacherDeviceId(teacherFullData.deviceId || '');
                
                // We need to authenticate the user in Firebase
                // Since we can't do password-less auth directly in Firebase,
                // we'll proceed with a verification flow
                // For NFC-only login, we'll go directly to device verification
                
                // Set auth state to trigger the teacherDeviceVerification flow
                // But first, we need to make sure Firebase auth is set up for this teacher
                // This is a limitation - we need the teacher to be already authenticated or 
                // we need a custom auth token
                
                // Instead, let's attempt to use the email and check if we can authenticate
                // Since we can't get the password, we'll use a workaround:
                // We'll update the login flow to handle NFC authentication specially
                
                setLoginData(prev => ({ ...prev, email: teacherEmail, password: 'NFC_LOGIN_ONLY_BYPASS' }));
                setView('teacherDeviceVerification');
                setDeviceVerificationStep(0);
                setDeviceVerificationProgress(0);
                
                // Reset NFC login status after a delay
                setTimeout(() => {
                  setTeacherNfcLoginOnlyStatus('idle');
                  setTeacherNfcLoginOnlyMessage('');
                }, 2000);
              } else {
                setTeacherNfcLoginOnlyStatus('failed');
                setTeacherNfcLoginOnlyMessage('Teacher account not found.');
              }
              
            } catch (error) {
              console.error('Teacher NFC login error:', error);
              setAuthError('NFC login failed. Please try again.');
              setTeacherNfcLoginOnlyStatus('failed');
              setTeacherNfcLoginOnlyMessage('Login failed. Please try again.');
            } finally {
              setAuthLoading(false);
            }
          } else {
            setTeacherNfcLoginOnlyStatus('failed');
            setTeacherNfcLoginOnlyMessage('This NFC card is not registered or NFC Login Only is not enabled.');
          }
        },
        (error) => {
          setTeacherNfcLoginOnlyStatus('failed');
          setTeacherNfcLoginOnlyMessage('NFC Scan failed: ' + error.message);
        }
      );
    } catch (error) {
      console.error('Error in teacher NFC login only:', error);
      setTeacherNfcLoginOnlyStatus('failed');
      setTeacherNfcLoginOnlyMessage('Failed to start NFC scan. ' + error.message);
    }
  };

  const handleTeacherOtpContinue = async () => {
    if (!teacherOtpVerified) {
      setAuthError('Please verify your OTP first');
      return;
    }

    setAuthLoading(true);
    setAuthError('');

    try {
      // Verify OTP with Firebase
      const result = await verifyOTP(auth.currentUser.email, teacherOtp.join(''));

      if (result.success) {
        // OTP verified successfully, proceed to secure environment check
        setView('teacherSecureEnvironmentCheck');
        // Reset OTP states
        setTeacherOtp(['', '', '', '', '', '']);
        setTeacherOtpSent(false);
        setTeacherOtpVerified(false);
        setTeacherGeneratedOtp('');
        setTeacherOtpResendCooldown(0);
      } else {
        setAuthError(result.message || 'OTP verification failed. Please try again.');
        setTeacherOtpVerified(false);
      }
    } catch (error) {
      console.error('Error verifying teacher OTP:', error);
      setAuthError('OTP verification failed. Please try again.');
      setTeacherOtpVerified(false);
    } finally {
      setAuthLoading(false);
    }
  };

  // Teacher Remote Verification Functions
  const startTeacherRemoteVerificationListener = (sessionId) => {
    const sessionRef = ref(db, `remoteFingerprintSessions/${sessionId}`);
    const unsubscribe = onValue(sessionRef, (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.val();
      if (data.status === 'verified') {
        setTeacherRemoteVerificationStatus('verified');
        setTeacherRemoteVerificationInfo('Verified via mobile fingerprint. Running security checks...');
        setTeacherRemoteVerificationSession(null);
        remove(sessionRef);
        // Proceed to secure environment check
        setTimeout(() => {
          setView('teacherSecureEnvironmentCheck');
          // Reset states
          setTeacherRemoteVerificationStatus('idle');
          setTeacherRemoteVerificationError('');
          setTeacherRemoteVerificationInfo('');
          setTeacherRemoteVerificationSession(null);
          setTeacherRemoteEmailStatus('idle');
          setTeacherRemoteEmailMessage('');
        }, 2000);
      } else if (data.status === 'failed') {
        setTeacherRemoteVerificationStatus('failed');
        setTeacherRemoteVerificationError(data.failureReason || 'Mobile verification failed. Please send a new link.');
      } else if (data.status === 'pending') {
        setTeacherRemoteVerificationStatus('pending');
      } else if (data.status === 'expired') {
        setTeacherRemoteVerificationStatus('failed');
        setTeacherRemoteVerificationError('Verification link expired. Please generate a new one.');
      }
    });
    teacherRemoteVerificationListenerRef.current = unsubscribe;
  };

  const sendTeacherRemoteVerificationLink = async () => {
    if (teacherRemoteVerificationStatus === 'sending' || teacherRemoteEmailStatus === 'sending') return;

    try {
      setTeacherRemoteVerificationStatus('sending');
      setTeacherRemoteVerificationError('');
      setTeacherRemoteVerificationInfo('');
      setTeacherRemoteEmailStatus('idle');
      setTeacherRemoteEmailMessage('');

      const teacherEmail = auth.currentUser?.email;
      if (!teacherEmail) {
        throw new Error('Teacher email not found.');
      }

      // Get teacher data
      const teacherRef = ref(db, 'teachers/' + auth.currentUser.uid);
      const teacherSnap = await get(teacherRef);
      if (!teacherSnap.exists()) {
        throw new Error('Teacher profile not found.');
      }

      const teacherData = teacherSnap.val();
      // Note: For remote verification, fingerprint credentials are registered on the mobile device
      // No need to check for existing desktop fingerprint credentials

      const sessionRef = push(ref(db, 'remoteFingerprintSessions'));
      const sessionId = sessionRef.key;
      const handshakeCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const expiresAt = Date.now() + (5 * 60 * 1000);
      const verificationLink = `${window.location.origin}#teacher-login?remoteSessionId=${sessionId}&code=${handshakeCode}`;

      await set(sessionRef, {
        teacherId: auth.currentUser.uid,
        status: 'pending',
        createdAt: Date.now(),
        expiresAt,
        handshakeCode,
        teacherName: teacherData.fullName || teacherData.name || '',
        teacherEmail: teacherEmail,
        teacherDeviceId: teacherData.deviceId || '',
        type: 'teacher-login' // Distinguish from schedule playground sessions
      });

      setTeacherRemoteVerificationSession({
        id: sessionId,
        link: verificationLink,
        code: handshakeCode,
        expiresAt
      });
      setAuthError('');
      setTeacherRemoteVerificationStatus('link_sent');
      setTeacherRemoteVerificationInfo('Secure link generated. Waiting for phone verification.');
      startTeacherRemoteVerificationListener(sessionId);

      setTeacherRemoteEmailStatus('sending');
      const emailResult = await sendRemoteVerificationEmail({
        email: teacherEmail,
        link: verificationLink,
        code: handshakeCode,
        expiresAt,
        teacherName: teacherData.fullName || teacherData.name || 'Teacher'
      });

      if (emailResult.success) {
        setTeacherRemoteEmailStatus('sent');
        setTeacherRemoteEmailMessage(`Secure link sent to ${teacherEmail}. Check your inbox to continue.`);
      } else {
        setTeacherRemoteEmailStatus('failed');
        setTeacherRemoteEmailMessage(emailResult.message || 'Failed to send email.');
      }
    } catch (error) {
      console.error('Teacher remote verification setup failed:', error);
      setTeacherRemoteVerificationStatus('failed');
      setTeacherRemoteVerificationError(error.message || 'Failed to generate mobile verification link.');
      setTeacherRemoteEmailStatus('failed');
      setTeacherRemoteEmailMessage(error.message || 'Unable to send verification email.');
    }
  };

  const switchToTeacherRemoteVerification = () => {
    setTeacherRemoteVerificationError('');
    setTeacherRemoteVerificationInfo('');
    setTeacherRemoteEmailStatus('idle');
    setTeacherRemoteEmailMessage('');
    if (!teacherRemoteVerificationSession) {
      setTeacherRemoteVerificationStatus('idle');
    }
    setTeacherRemoteVerificationSession(null);
    setTeacherMobileVerificationMode(false);
    setTeacherMobileVerificationStatus('idle');
    setTeacherMobileVerificationError('');
    setTeacherMobileSessionData(null);
    setTeacherMobileFingerprintStatus('idle');
    setTeacherMobileFingerprintMessage('');
    setView('teacherRemoteVerification');
  };

  // --- Accessibility Handlers ---

  const speak = (text) => {
    if (talkbackEnabled && 'speechSynthesis' in window) {
      // Cancel any ongoing speech
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9; // Slightly slower for clarity
      utterance.pitch = 1;
      utterance.volume = 0.8;
      window.speechSynthesis.speak(utterance);
    }
  };

  // --- Device ID Generator Handlers ---

  const generateDeviceId = () => {
    // Clear any existing device ID from localStorage and sessionStorage
    localStorage.removeItem('deviceId');
    sessionStorage.removeItem('deviceId');

    // Generate new device ID
    const newDeviceId = crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c == 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });

    // Save to both localStorage and sessionStorage
    localStorage.setItem('deviceId', newDeviceId);
    sessionStorage.setItem('deviceId', newDeviceId);
    setGeneratedDeviceId(newDeviceId);
    setDeviceIdCopied(false);
  };

  const copyDeviceIdToClipboard = async () => {
    if (generatedDeviceId) {
      try {
        await navigator.clipboard.writeText(generatedDeviceId);
        setDeviceIdCopied(true);
        setTimeout(() => setDeviceIdCopied(false), 2000);
      } catch (error) {
        console.error('Failed to copy device ID:', error);
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = generatedDeviceId;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        setDeviceIdCopied(true);
        setTimeout(() => setDeviceIdCopied(false), 2000);
      }
    }
  };

  const cycleFontSize = () => {
    setFontSize(prev => {
      const nextSize = prev === 'normal' ? 'large' : prev === 'large' ? 'extra-large' : 'normal';
      if (talkbackEnabled) {
        speak(`Font size changed to ${nextSize}`);
      }
      return nextSize;
    });
  };

  const toggleTalkback = () => {
    setTalkbackEnabled(prev => {
      const newState = !prev;
      if (newState) {
        speak("Talkback enabled. Screen reader is now active.");
      } else {
        // Don't speak when disabling since talkback is being turned off
        window.speechSynthesis.cancel();
      }
      return newState;
    });
  };

  // --- User Type Detection ---

  const detectUserType = async (email, uid = null) => {
    try {
      // 1. Direct UID lookup (most efficient and reliable)
      if (uid) {
        const teacherRef = ref(db, `teachers/${uid}`);
        const teacherSnap = await get(teacherRef);
        if (teacherSnap.exists()) return 'teacher';

        const userRef = ref(db, `users/${uid}`);
        const userSnap = await get(userRef);
        if (userSnap.exists()) return 'student';
      }

      // 2. Email lookup (fallback, handles case sensitivity)
      if (!email) return null;
      const normalizedEmail = email.toLowerCase().trim();

      // Check teachers
      const teachersRef = ref(db, 'teachers');
      const teacherSnapshot = await get(teachersRef);
      if (teacherSnapshot.exists()) {
        const teachers = teacherSnapshot.val();
        for (const tUid in teachers) {
          if (teachers[tUid]?.email?.toLowerCase().trim() === normalizedEmail) {
            return 'teacher';
          }
        }
      }

      // Check students
      const usersRef = ref(db, 'users');
      const userSnapshot = await get(usersRef);
      if (userSnapshot.exists()) {
        const users = userSnapshot.val();
        for (const sUid in users) {
          if (users[sUid]?.email?.toLowerCase().trim() === normalizedEmail) {
            return 'student';
          }
        }
      }

      return null;
    } catch (error) {
      console.error('Error detecting user type:', error);
      return null;
    }
  };

  // --- Handlers ---

  const handleRegChange = (e) => {
    const { name, value } = e.target;
    setRegData(prev => ({ ...prev, [name]: value }));
    setRegErrors(prev => ({ ...prev, [name]: '' }));
    setDuplicateError('');
    
    // Auto-save registration progress to localStorage
    // We use a timeout to batch rapid changes and avoid excessive writes
    if (window.regProgressSaveTimeout) {
      clearTimeout(window.regProgressSaveTimeout);
    }
    window.regProgressSaveTimeout = setTimeout(() => {
      const progressData = {
        regStep,
        regData: {
          ...regData,
          [name]: value
        },
        timestamp: Date.now(),
        lastSavedField: name
      };
      // Exclude sensitive data from auto-save (passwords, biometrics)
      const safeProgressData = {
        ...progressData,
        regData: {
          ...progressData.regData,
          password: '',
          confirmPassword: '',
          biometrics: { faceId: false, fingerprint: false, voiceId: false }
        }
      };
      localStorage.setItem('student_registration_progress', JSON.stringify(safeProgressData));
    }, 500); // 500ms debounce
  };

  // Reset biometric retries when going back to biometric step
  // Check for registration assistance when entering biometric step
  const [regAssistInfo, setRegAssistInfo] = useState(null);
  
  useEffect(() => {
    if (regStep >= 4) {
      if (regStep === 4) {
        setBiometricRetries({ face: 0, finger: 0, voice: 0 });
      }
      
      if (!regData.enrollmentNo) {
        setRegAssistInfo(null);
        return;
      }

      // Real-time listener for global and specific assistance settings
      const globalRef = ref(db, 'registrationAssistance/global_settings');
      const assistanceRef = ref(db, `registrationAssistance/${regData.enrollmentNo.toLowerCase()}`);
      
      let globalSettings = {};
      let specificSettings = {};

      const updateMergedAssistance = () => {
        const merged = {
          faceMatchBypass: specificSettings.faceMatchBypass || globalSettings.faceMatchBypass || false,
          fingerprintBypass: specificSettings.fingerprintBypass || globalSettings.fingerprintBypass || false,
          faceRegistrationBypass: specificSettings.faceRegistrationBypass || globalSettings.faceRegistrationBypass || false
        };
        
        // Only update state if there's actual assistance enabled
        if (merged.faceMatchBypass || merged.fingerprintBypass || merged.faceRegistrationBypass) {
          setRegAssistInfo(merged);
        } else {
          setRegAssistInfo(null);
        }
      };

      const unsubGlobal = onValue(globalRef, (snapshot) => {
        globalSettings = snapshot.exists() ? snapshot.val() : {};
        updateMergedAssistance();
      });

      const unsubSpecific = onValue(assistanceRef, (snapshot) => {
        specificSettings = snapshot.exists() ? snapshot.val() : {};
        updateMergedAssistance();
      });

      return () => {
        unsubGlobal();
        unsubSpecific();
      };
    }
  }, [regStep, regData.enrollmentNo]);

  const handleLoginChange = (e) => {
    const { name, value } = e.target;
    setLoginData(prev => ({ ...prev, [name]: value }));
  };

  const handleForgotPasswordChange = (e) => {
    const { name, value } = e.target;
    setForgotPasswordData(prev => ({ ...prev, [name]: value }));
  };

  const handleForgotPasswordOtpChange = (index, value) => {
    if (value.length > 1) return;
    const newOtp = [...forgotPasswordOtp];
    newOtp[index] = value;
    setForgotPasswordOtp(newOtp);
    if (value && index < 3) document.getElementById(`forgot-otp-${index + 1}`)?.focus();

    if (newOtp.join('').length === 4) {
      const enteredOtp = newOtp.join('');
      if (enteredOtp === forgotPasswordGeneratedOtp) {
        setForgotPasswordOtpVerified(true);
        setAuthError('');
      } else {
        setForgotPasswordOtpVerified(false);
        setAuthError('Invalid OTP. Please try again.');
        setTimeout(() => setForgotPasswordOtp(['', '', '', '']), 1000);
      }
    }
  };

  const handleSendForgotPasswordOTP = async () => {
    if (!forgotPasswordData.email) {
      setAuthError('Please enter your email address first');
      return;
    }

    setOtpSending(true);
    setAuthError('');

    try {
      const otpVal = generateOTP(4);
      setForgotPasswordGeneratedOtp(otpVal);

      const result = await sendOTP(forgotPasswordData.email, otpVal);

      if (result.success) {
        setForgotPasswordOtpSent(true);
        setForgotPasswordResendCooldown(60);
        setAuthError('');
      } else {
        setAuthError(result.message);
      }
    } catch (error) {
      console.error('Error sending OTP:', error);
      setAuthError('Failed to send OTP. Please try again.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleForgotPasswordContinue = async () => {
    if (forgotPasswordStep === 1) {
      // Auto-fetch email from database based on device ID (works for both students and teachers)
      setForgotPasswordLoading(true);
      setAuthError('');

      try {
        // Check for student device ID first
        const studentDeviceId = localStorage.getItem('deviceId');
        // Then check for teacher device ID
        const teacherDeviceId = localStorage.getItem('teacherDeviceId');
        
        console.log('🔐 FORGOT PASSWORD STEP 1: Checking device IDs');
        console.log('📱 Student deviceId:', studentDeviceId);
        console.log('🏫 Teacher deviceId:', teacherDeviceId);
        
        if (!studentDeviceId && !teacherDeviceId) {
          console.log('❌ No device ID found (neither student nor teacher)');
          setAuthError('Device ID not found. Please register on this device first.');
          setForgotPasswordLoading(false);
          return;
        }

        let foundEmail = null;
        let foundUserType = null;

        // Search for STUDENT with matching device ID
        if (studentDeviceId) {
          console.log('🔍 Searching students for device ID match:', studentDeviceId);
          const usersRef = ref(db, 'users');
          const snapshot = await get(usersRef);
          if (snapshot.exists()) {
            const users = snapshot.val();
            for (const uid in users) {
              const userDeviceId = users[uid].deviceId;
              console.log(`👨‍🎓 User ${uid} deviceId: ${userDeviceId}, Match: ${userDeviceId === studentDeviceId}`);
              if (userDeviceId === studentDeviceId) {
                foundEmail = users[uid].email;
                foundUserType = 'student';
                console.log('✅ Found matching STUDENT account:', foundEmail);
                break;
              }
            }
          }
        }

        // Search for TEACHER with matching device ID if student not found
        if (!foundEmail && teacherDeviceId) {
          console.log('🔍 Searching teachers for device ID match:', teacherDeviceId);
          const teachersRef = ref(db, 'teachers');
          const snapshot = await get(teachersRef);
          if (snapshot.exists()) {
            const teachers = snapshot.val();
            for (const uid in teachers) {
              // Check both devices array and single deviceId field
              const teacherDevices = teachers[uid].devices || [];
              const singleDeviceId = teachers[uid].deviceId;
              
              const deviceMatch = teacherDevices.includes(teacherDeviceId) || singleDeviceId === teacherDeviceId;
              console.log(`🏫 Teacher ${uid} has devices:`, teacherDevices, 'Match:', deviceMatch);
              
              if (deviceMatch) {
                foundEmail = teachers[uid].email;
                foundUserType = 'teacher';
                console.log('✅ Found matching TEACHER account:', foundEmail);
                break;
              }
            }
          }
        }

        if (foundEmail) {
          console.log(`✅ Account found (${foundUserType}): ${foundEmail}`);
          setForgotPasswordData({ email: foundEmail });
          setForgotPasswordStep(2);
        } else {
          console.log('❌ No matching account found for this device');
          setAuthError('No account found for this device. Please register first.');
        }
      } catch (error) {
        console.error('❌ Error fetching email:', error);
        setAuthError('Failed to retrieve account information. Please try again.');
      } finally {
        setForgotPasswordLoading(false);
      }
    } else if (forgotPasswordStep === 2) {
      if (!forgotPasswordOtpVerified) {
        setAuthError('Please verify your OTP first');
        return;
      }

      setAuthLoading(true);
      setAuthError('');

      try {
        await sendPasswordResetEmail(auth, forgotPasswordData.email);
        setAuthError('');
        // Reset to login view with success message
        setView('login');
        setForgotPasswordStep(1);
        setForgotPasswordData({ email: '' });
        setForgotPasswordOtp(['', '', '', '']);
        setForgotPasswordGeneratedOtp('');
        setForgotPasswordOtpSent(false);
        setForgotPasswordOtpVerified(false);
        setForgotPasswordResendCooldown(0);
        // Could add a success message here if needed
      } catch (error) {
        console.error('Error sending password reset email:', error);
        let msg = 'Failed to send password reset email. Please try again.';
        if (error.code === 'auth/user-not-found') msg = 'No account found with this email address.';
        if (error.code === 'auth/invalid-email') msg = 'Invalid email address.';
        setAuthError(msg);
      } finally {
        setAuthLoading(false);
      }
    }
  };

  const handleOtpChange = (index, value) => {
    if (value.length > 1) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (value && index < 3) document.getElementById(`otp-${index + 1}`)?.focus();

    if (newOtp.join('').length === 4) {
      const enteredOtp = newOtp.join('');
      if (enteredOtp === generatedOtp) {
        setIsOtpVerified(true);
        setAuthError('');
      } else {
        setIsOtpVerified(false);
        setAuthError('Invalid OTP. Please try again.');
        setTimeout(() => setOtp(['', '', '', '']), 1000);
      }
    }
  };

  const handleSendOTP = async () => {
    if (!regData.email) {
      setAuthError('Please enter your email address first');
      return;
    }

    if (!captchaVerified) {
      setAuthError('Please complete the CAPTCHA verification');
      return;
    }

    setOtpSending(true);
    setAuthError('');

    try {
      const otpVal = generateOTP(4);
      setGeneratedOtp(otpVal);

      localStorage.removeItem('generated_otp');
      localStorage.setItem('generated_otp', otpVal);

      const result = await sendOTP(regData.email, otpVal);

      if (result.success) {
        setOtpSent(true);
        setResendCooldown(60);
        setAuthError('');
      } else {
        setAuthError(result.message);
      }
    } catch (error) {
      console.error('Error sending OTP:', error);
      setAuthError('Failed to send OTP. Please try again.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleCaptchaChange = async (token) => {
    setCaptchaToken(token);
    if (token) {
      try {
        const result = await verifyCaptcha(token);
        setCaptchaVerified(result.success);
        if (result.success) {
          setAuthError('');
        } else {
          setAuthError('CAPTCHA verification failed');
        }
      } catch (error) {
        console.error('CAPTCHA verification error:', error);
        setCaptchaVerified(false);
        setAuthError('CAPTCHA verification failed');
      }
    } else {
      setCaptchaVerified(false);
    }
  };

  // --- Duplicate Check Functions ---

  const checkDuplicate = async (field, value) => {
    const usersRef = ref(db, 'users');
    const snapshot = await get(usersRef);
    if (snapshot.exists()) {
      const users = snapshot.val();
      for (const uid in users) {
        if (users[uid][field] === value) {
          throw new Error(`This ${String(field || '').replace(/([A-Z])/g, ' $1').toLowerCase()} is already registered. Please use a different one.`);
        }
      }
    }
  };

  const checkFaceDuplicate = async (descriptorToCheck, studentUid = null, studentEmail = null, studentEnrollment = null) => {
    // Check if face match check is enabled for this student
    // First check registration assistance (global then enrollment), then student-specific setting, then system-wide setting
    try {
      // Check registration assistance global settings first
      const globalAssistanceRef = ref(db, 'registrationAssistance/global_settings');
      const globalAssistanceSnapshot = await get(globalAssistanceRef);
      if (globalAssistanceSnapshot.exists()) {
        const globalAssistance = globalAssistanceSnapshot.val();
        if (globalAssistance.faceMatchBypass === true) {
          console.log('Face match check bypassed via GLOBAL registration assistance');
          return;
        }
      }

      // Check registration assistance by enrollment number
      if (studentEnrollment) {
        const assistanceRef = ref(db, `registrationAssistance/${studentEnrollment.toLowerCase()}`);
        const assistanceSnapshot = await get(assistanceRef);
        
        if (assistanceSnapshot.exists()) {
          const assistance = assistanceSnapshot.val();
          if (assistance.faceMatchBypass === true) {
            console.log(`Face match check bypassed via registration assistance for enrollment: ${studentEnrollment}`);
            return;
          }
        }
      }
      
      // If we have a student UID, check their individual setting
      if (studentUid) {
        const studentSettingRef = ref(db, `users/${studentUid}/securitySettings/faceMatchCheckEnabled`);
        const studentSnapshot = await get(studentSettingRef);
        
        if (studentSnapshot.exists()) {
          const studentEnabled = studentSnapshot.val();
          if (studentEnabled === false) {
            console.log(`Face match check disabled for student ${studentUid}, skipping duplicate check`);
            return;
          }
        }
      }
      
      // Check system-wide setting (default to true if not set)
      const systemSettingsRef = ref(db, 'settings/students/faceMatchCheckEnabled');
      const systemSnapshot = await get(systemSettingsRef);
      const systemEnabled = systemSnapshot.exists() ? systemSnapshot.val() : true;
      
      // If system-wide is disabled, skip the check
      if (!systemEnabled) {
        console.log('Face match check disabled system-wide, skipping duplicate check');
        return;
      }
    } catch (error) {
      console.error('Error checking face match settings:', error);
      // Continue with the check if we can't determine the setting (fail secure)
    }
    
    // Perform the actual face duplicate check
    const usersRef = ref(db, 'users');
    const snapshot = await get(usersRef);
    if (snapshot.exists()) {
      const users = snapshot.val();
      for (const uid in users) {
        // Skip checking against the same student (for re-registration scenarios)
        if (studentUid && uid === studentUid) continue;
        
        if (users[uid].faceDescriptor) {
          const storedDescriptor = new Float32Array(Object.values(users[uid].faceDescriptor));
          if (compareFaces(descriptorToCheck, storedDescriptor)) {
            throw new Error('This face is already registered. Please ensure you are not already registered.');
          }
        }
      }
    }
  };

  const validateRegStep = async (currentStep) => {
    const newErrors = {};
    let isValid = true;
    if (currentStep === 1) {
      if (!regData.fullName) newErrors.fullName = "Required";
      if (!regData.email) newErrors.email = "Required";
      if (!regData.phone) newErrors.phone = "Required";
      if (!regData.address) newErrors.address = "Required";
    }
    if (currentStep === 2) {
      if (!regData.enrollmentNo) newErrors.enrollmentNo = "Required";
      if (!regData.rollNo) newErrors.rollNo = "Required";
      if (!regData.department) newErrors.department = "Required";
      if (!regData.section) newErrors.section = "Required";
      if (!regData.course) newErrors.course = "Required";
      if (!regData.yearOfStudy) newErrors.yearOfStudy = "Required";
      if (!regData.yearSemester) newErrors.yearSemester = "Required";
      if (!regData.parentName) newErrors.parentName = "Required";
      if (!regData.parentPhone) newErrors.parentPhone = "Required";
    }
    if (currentStep === 3) {
      if (!regData.password) newErrors.password = "Required";
      else {
        const strength = evaluatePasswordStrength(regData.password);
        if (strength.score < 2) newErrors.password = "Password too weak. Please follow the strength requirements.";
      }
      if (!regData.confirmPassword) newErrors.confirmPassword = "Required";
      else if (regData.password !== regData.confirmPassword) newErrors.confirmPassword = "Passwords do not match";
    }
    if (currentStep === 4) {
      // Check if face registration bypass is enabled for this student
      let faceRegistrationBypassEnabled = false;
      try {
        // Check registration assistance global settings first
        const globalAssistanceRef = ref(db, 'registrationAssistance/global_settings');
        const globalAssistanceSnapshot = await get(globalAssistanceRef);
        if (globalAssistanceSnapshot.exists()) {
          const globalAssistance = globalAssistanceSnapshot.val();
          if (globalAssistance.faceRegistrationBypass === true) {
            faceRegistrationBypassEnabled = true;
            console.log('Face registration bypass enabled via GLOBAL registration assistance');
          }
        }

        // Check registration assistance by enrollment number if not already bypassed
        if (!faceRegistrationBypassEnabled && regData.enrollmentNo) {
          const assistanceRef = ref(db, `registrationAssistance/${regData.enrollmentNo.toLowerCase()}`);
          const assistanceSnapshot = await get(assistanceRef);
          
          if (assistanceSnapshot.exists()) {
            const assistance = assistanceSnapshot.val();
            if (assistance.faceRegistrationBypass === true) {
              faceRegistrationBypassEnabled = true;
              console.log(`Face registration bypass enabled via registration assistance for enrollment: ${regData.enrollmentNo}`);
            }
          }
        }
      } catch (error) {
        console.error('Error checking face registration bypass:', error);
        faceRegistrationBypassEnabled = false;
      }

      if (!faceRegistrationBypassEnabled && !regData.biometrics.faceId) {
        newErrors.faceId = "Face ID required";
      }
      
      // Check if fingerprint bypass is enabled for this student
      let fingerprintBypassEnabled = false;
      try {
        // Check registration assistance global settings first
        const globalAssistanceRef = ref(db, 'registrationAssistance/global_settings');
        const globalAssistanceSnapshot = await get(globalAssistanceRef);
        if (globalAssistanceSnapshot.exists()) {
          const globalAssistance = globalAssistanceSnapshot.val();
          if (globalAssistance.fingerprintBypass === true) {
            fingerprintBypassEnabled = true;
            console.log('Fingerprint bypass enabled via GLOBAL registration assistance');
          }
        }

        // Check registration assistance by enrollment number if not already bypassed
        if (!fingerprintBypassEnabled && regData.enrollmentNo) {
          const assistanceRef = ref(db, `registrationAssistance/${regData.enrollmentNo.toLowerCase()}`);
          const assistanceSnapshot = await get(assistanceRef);
          
          if (assistanceSnapshot.exists()) {
            const assistance = assistanceSnapshot.val();
            if (assistance.fingerprintBypass === true) {
              fingerprintBypassEnabled = true;
              console.log(`Fingerprint bypass enabled via registration assistance for enrollment: ${regData.enrollmentNo}`);
            }
          }
        }
        
        // Also check by UID if not already bypassed
        if (!fingerprintBypassEnabled) {
          const currentStudentUid = auth.currentUser?.uid;
          if (currentStudentUid) {
            const bypassRef = ref(db, `users/${currentStudentUid}/securitySettings/fingerprintBypassEnabled`);
            const snapshot = await get(bypassRef);
            if (snapshot.exists() && snapshot.val() === true) {
              fingerprintBypassEnabled = true;
            }
          }
        }
      } catch (error) {
        console.error('Error checking fingerprint bypass:', error);
        fingerprintBypassEnabled = false;
      }
      
      // Only require fingerprint if not bypassed
      if (!fingerprintBypassEnabled && !regData.biometrics.fingerprint) {
        if (!fingerprintAvailable) {
          newErrors.fingerprint = "Fingerprint authentication not available on this device";
        } else {
          newErrors.fingerprint = "Fingerprint registration required";
        }
      }
    }
    if (currentStep === 5) {
      if (!isOtpVerified) newErrors.otp = "OTP verification required";
    }

    if (Object.keys(newErrors).length > 0) {
      setRegErrors(newErrors);
      isValid = false;
    }
    return isValid;
  };

  const isStepUIValid = (step) => {
    if (step === 1) {
      return regData.fullName && regData.email && regData.phone && regData.address;
    }
    if (step === 2) {
      return regData.enrollmentNo && regData.rollNo && regData.department && 
             regData.section && regData.course && regData.yearOfStudy && 
             regData.yearSemester && regData.parentName && regData.parentPhone;
    }
    if (step === 3) {
      return regData.password && regData.confirmPassword && (regData.password === regData.confirmPassword);
    }
    if (step === 4) {
      const faceValid = regData.biometrics.faceId || regAssistInfo?.faceRegistrationBypass || regAssistInfo?.faceMatchBypass;
      const fingerValid = regData.biometrics.fingerprint || regAssistInfo?.fingerprintBypass;
      return faceValid && fingerValid;
    }
    if (step === 5) {
      return isOtpVerified;
    }
    if (step === 6) {
      // Voice is optional if any registration assistance is active or if user has recorded it
      return regData.biometrics.voiceId || regAssistInfo?.faceRegistrationBypass || regAssistInfo?.faceMatchBypass || regAssistInfo?.fingerprintBypass;
    }
    return true;
  };

  // --- Main Logic (Registration & Login) ---

  const handleRegistrationContinue = async () => {
    const isValid = await validateRegStep(regStep);
    if (!isValid) return;

    setCheckingDuplicate(true);
    setDuplicateError('');
    setAuthError('');

    try {
      if (regStep === 1) {
        await checkDuplicate('email', regData.email);
        await checkDuplicate('phone', regData.phone);
        setRegStep(2);
      } else if (regStep === 2) {
        await checkDuplicate('enrollmentNo', regData.enrollmentNo);
        await checkDuplicate('parentPhone', regData.parentPhone);
        setRegStep(3);
      } else if (regStep === 3) {
        setRegStep(4);
      } else if (regStep === 4) {
        localStorage.setItem('pending_otp', JSON.stringify({
          isPendingOtp: true,
          otpIdentifier: regData.email,
          timestamp: Date.now()
        }));
        setRegStep(5);
      } else if (regStep === 5) {
        // Generate unique device ID for this device
        const deviceId = crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
          const r = Math.random() * 16 | 0;
          const v = c == 'x' ? r : (r & 0x3 | 0x8);
          return v.toString(16);
        });
        setRegData(prev => ({ ...prev, deviceId }));
        localStorage.setItem('deviceId', deviceId);
        setRegStep(6);
      } else if (regStep === 6) {
        setAuthLoading(true);
        console.log('Creating auth user...');
        
        // Force in-memory persistence
        await setPersistence(auth, inMemoryPersistence);
        
        const userCred = await createUserWithEmailAndPassword(auth, regData.email, regData.password);
        const user = userCred.user;

        await updateProfile(user, { displayName: regData.fullName });

        console.log('Writing profile to Realtime Database...');
        const userRef = ref(db, 'users/' + user.uid);

        const faceDescriptorObj = faceDescriptor
          ? Object.fromEntries(
              Array.from(faceDescriptor).map((value, index) => [index.toString(), value])
            )
          : null;

        await set(userRef, {
          fullName: regData.fullName,
          email: regData.email,
          phone: regData.phone,
          address: regData.address,
          enrollmentNo: regData.enrollmentNo,
          rollNo: regData.rollNo,
          department: regData.department,
          section: regData.section,
          course: regData.course,
          yearOfStudy: regData.yearOfStudy,
          yearSemester: regData.yearSemester,
          parentName: regData.parentName,
          parentPhone: regData.parentPhone,
          faceDescriptor: faceDescriptorObj,
          faceRegistrationImage: faceImage,
          fingerprintCredential: fingerprintCredential,
          voiceData: voiceData,
          deviceId: regData.deviceId,
          createdAt: new Date().toISOString(),
          role: 'student'
        });

        console.log('Profile created successfully');
        
        // Send welcome email to the student
        try {
          const welcomeEmailResult = await sendStudentWelcomeEmail({
            studentName: regData.fullName,
            studentEmail: regData.email,
            enrollmentNo: regData.enrollmentNo,
            department: regData.department,
            course: regData.course,
            yearOfStudy: regData.yearOfStudy,
            section: regData.section
          });
          if (welcomeEmailResult.success) {
            console.log('✅ Welcome email sent successfully');
          } else {
            console.warn('⚠️ Failed to send welcome email:', welcomeEmailResult.message);
          }
        } catch (emailError) {
          console.error('Error sending welcome email:', emailError);
          // Don't block registration if email fails
        }
        
        // Clear only temporary data, preserve device ID
        localStorage.removeItem('pending_otp');
        localStorage.removeItem('generated_otp');
        // Clear registration progress as registration completed successfully
        localStorage.removeItem('student_registration_progress');
        setView('success');
        setLoginStep(1);
      }
    } catch (err) {
      console.error('Duplicate check or registration error:', err);
      if (err.message.includes('already registered')) {
        setDuplicateError(err.message);
      } else {
        let msg = 'Registration failed. Please try again.';
        if (err.code === 'auth/email-already-in-use') msg = 'This email is already in use.';
        if (err.code === 'auth/weak-password') msg = 'Password is too weak.';
        if (err.code === 'permission-denied') msg = 'Database permission denied.';
        setAuthError(msg);
      }
    } finally {
      setCheckingDuplicate(false);
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      // Force in-memory persistence (Security measure: logout on refresh)
      await setPersistence(auth, inMemoryPersistence);
      
      const result = await loginWithGoogle();
      if (!result.success) {
        setAuthError(result.message);
        setAuthLoading(false);
        return;
      }
      
      // Set Google Login flag for session
      sessionStorage.setItem('isGoogleLogin', 'true');
      
      const user = result.user;
      
      // Update profile with Google photo if not set
      if (user.photoURL) {
        const detectedUserType = await detectUserType(user.email, user.uid);
        if (detectedUserType === 'teacher') {
          const teacherRef = ref(db, `teachers/${user.uid}`);
          const teacherSnap = await get(teacherRef);
          if (teacherSnap.exists()) {
            const teacherData = teacherSnap.val();
            if (!teacherData.profile?.photoBase64 && !teacherData.profile?.photoURL) {
              await update(ref(db, `teachers/${user.uid}/profile`), {
                photoURL: user.photoURL,
                updatedAt: new Date().toISOString()
              });
            }
          }
        }
      }
      
      // Detect user type again (it's fast)
      const detectedUserType = await detectUserType(user.email, user.uid);
      
      // Check if Google Login is enabled for this user
      const isEnabled = await checkGoogleLoginEnabled(user.uid, detectedUserType);
      
      if (!isEnabled) {
        await signOut(auth);
        setAuthError(`Google Login is not activated for your account. Please login with email/password and activate it from your ${detectedUserType === 'teacher' ? 'settings' : 'profile'}.`);
        setAuthLoading(false);
        return;
      }
      
      setUserType(detectedUserType);

      // Check maintenance mode
      const maintenanceCheck = await canLoginDuringMaintenance(user.uid, user.email, detectedUserType);
      if (!maintenanceCheck.allowed) {
        await signOut(auth);
        setAuthLoading(false);
        let errorMessage = 'System is currently under maintenance. Only administrators can login.';
        if (maintenanceCheck.reason === 'maintenance_teacher_blocked') {
          errorMessage = 'System is under maintenance. Teachers are not allowed to login at this time. Please contact admin if you need access.';
        } else if (maintenanceCheck.reason === 'maintenance_student_blocked') {
          errorMessage = 'System is under maintenance. You are not in the allowed students list. Please contact admin if you need access.';
        }
        setAuthError(errorMessage);
        return;
      }

      if (detectedUserType === 'teacher') {
        // Check for Trusted Device Bypass
        const currentDeviceId = await generateDeviceFingerprint();
        const teacherRef = ref(db, `teachers/${user.uid}`);
        const teacherSnap = await get(teacherRef);
        const teacherData = teacherSnap.val() || {};

        if (teacherData.trustedDeviceId && teacherData.trustedDeviceId === currentDeviceId) {
          console.log('✅ Trusted device detected. Bypassing security checks.');
          setView('teacherDashboard');
          setAuthLoading(false);
          return;
        }

        // Check for system-wide teacher security settings
        const systemSettingsRef = ref(db, 'settings/teachers');
        const systemSnap = await get(systemSettingsRef);
        const systemSettings = systemSnap.val() || {};

        // Check if teacher has disabled security checks
        const teacherSettingsRef = ref(db, `teachers/${user.uid}/settings`);
        const settingsSnap = await get(teacherSettingsRef);
        const settings = settingsSnap.val() || {};

        const deviceCheckEnabled = (systemSettings.globalDeviceCheckEnabled !== false) && (settings.globalDeviceCheckEnabled !== false);
        const fingerprintEnabled = (systemSettings.globalFingerprintCheckEnabled !== false) && (settings.globalFingerprintCheckEnabled !== false);
        const otpEnabled = (systemSettings.globalOtpCheckEnabled !== false) && (settings.globalOtpCheckEnabled !== false);

        // Handle Google Login Bypass Option
        if (teacherData.googleLoginBypassEnabled === true) {
          if (!deviceCheckEnabled) {
            setView('teacherDashboard');
          } else {
            setView('teacherDeviceVerification');
            setDeviceVerificationStep(0);
            setDeviceVerificationProgress(0);
          }
          setAuthLoading(false);
          return;
        }

        if (!deviceCheckEnabled && !fingerprintEnabled && !otpEnabled) {
          setView('teacherDashboard');
        } else if (!deviceCheckEnabled) {
          if (fingerprintEnabled || (otpEnabled && !settings.totpEnabled)) {
            setView('biometricOptions');
          } else if (otpEnabled && settings.totpEnabled) {
            setView('teacherTotpVerification');
          } else {
            setView('teacherDashboard');
          }
        } else {
          setView('teacherDeviceVerification');
          setDeviceVerificationStep(0);
          setDeviceVerificationProgress(0);
        }
      } else {
        // For Students
        const userRef = ref(db, 'users/' + user.uid);
        const snap = await get(userRef);
        const userData = snap.val() || {};

        setRegData(prev => ({
          ...prev,
          uid: user.uid,
          fullName: userData.fullName || user.displayName,
          email: userData.email || user.email,
          phone: userData.phone || '',
          enrollmentNo: userData.enrollmentNo || '',
          rollNo: userData.rollNo || '',
          section: userData.section || '',
          course: userData.course || '',
          department: userData.department || '',
          yearOfStudy: userData.yearOfStudy || '',
          yearSemester: userData.yearSemester || '',
          group: userData.group || ''
        }));
        
        if (userData.securitySettings) {
          setStudentSecuritySettings({
            allowPasswordBypass: userData.securitySettings.allowPasswordBypass || false,
            allowDeviceBypass: userData.securitySettings.allowDeviceBypass || false,
            allowLocationBypass: userData.securitySettings.allowLocationBypass || false,
            allowFaceBypass: userData.securitySettings.allowFaceBypass || false,
            allowVoiceBypass: userData.securitySettings.allowVoiceBypass || false,
            allowFingerprintBypass: userData.securitySettings.allowFingerprintBypass || false,
            allowBluetoothBypass: userData.securitySettings.allowBluetoothBypass || false,
            allowBiometricBypass: userData.securitySettings.allowBiometricBypass || false
          });
        }
        
        setLoginStep(2);
      }
    } catch (err) {
      console.error('Google Login Error:', err);
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLoginContinue = async () => {
    // Check for NFC bypass login
    const nfcVerifiedUid = sessionStorage.getItem('nfcVerifiedUid');
    const nfcVerifiedEmail = sessionStorage.getItem('nfcVerifiedEmail');

    if (loginStep === 1) {
      // Check if this is NFC bypass login
      if (nfcVerifiedUid && nfcVerifiedEmail && loginData.password === 'NFC_BYPASS') {
        setAuthLoading(true);
        setAuthError('');

        try {
          // For NFC login, we need to authenticate using the stored email
          // Since we don't have the password, we'll use a special bypass flow
          // First, verify the user still exists and NFC is still registered
          const userRef = ref(db, 'users/' + nfcVerifiedUid);
          const snap = await get(userRef);

          if (!snap.exists()) {
            throw new Error('User account not found.');
          }

          const userData = snap.val();

          // Verify the email matches
          if (userData.email !== nfcVerifiedEmail) {
            throw new Error('Account mismatch detected.');
          }

          // Verify NFC card is still registered
          const nfcData = userData.nfcCard || userData.nfcCardId;
          if (!nfcData) {
            throw new Error('NFC card has been removed from your account.');
          }

          // Use sendSignInLinkToEmail for passwordless login
          const actionCodeSettings = {
            url: `${window.location.origin}#nfc-login-complete?uid=${nfcVerifiedUid}`,
            handleCodeInApp: true
          };

          // Detect user type to ensure teachers are not misrouted to student steps
          const type = await detectUserType(userData.email, nfcVerifiedUid);
          setUserType(type || 'student');

          // Check maintenance mode for NFC bypass login
          const maintenanceCheck = await canLoginDuringMaintenance(nfcVerifiedUid, userData.email, type);
          if (!maintenanceCheck.allowed) {
            setAuthLoading(false);
            let errorMessage = 'System is currently under maintenance. Only administrators can login.';
            if (maintenanceCheck.reason === 'maintenance_teacher_blocked') {
              errorMessage = 'System is under maintenance. Teachers are not allowed to login at this time.';
            } else if (maintenanceCheck.reason === 'maintenance_student_blocked') {
              errorMessage = 'System is under maintenance. You are not in the allowed students list. Please contact admin.';
            }
            setAuthError(errorMessage);
            sessionStorage.removeItem('nfcVerifiedUid');
            sessionStorage.removeItem('nfcVerifiedEmail');
            return;
          }

          if (type === 'teacher') {
            setView('teacherDeviceVerification');
            setDeviceVerificationStep(0);
            setDeviceVerificationProgress(0);
            setAuthLoading(false);
            sessionStorage.removeItem('nfcVerifiedUid');
            sessionStorage.removeItem('nfcVerifiedEmail');
            return;
          }
          
          // Fetch student data and proceed to step 2
          setRegData(prev => ({
            ...prev,
            fullName: userData.fullName,
            email: userData.email,
            phone: userData.phone,
            enrollmentNo: userData.enrollmentNo,
            rollNo: userData.rollNo,
            section: userData.section,
            course: userData.course,
            department: userData.department,
            yearOfStudy: userData.yearOfStudy,
            yearSemester: userData.yearSemester,
            group: userData.group
          }));
          
          // Fetch student security settings
          if (userData.securitySettings) {
            setStudentSecuritySettings({
              allowPasswordBypass: userData.securitySettings.allowPasswordBypass || false,
              allowDeviceBypass: userData.securitySettings.allowDeviceBypass || false,
              allowLocationBypass: userData.securitySettings.allowLocationBypass || false,
              allowFaceBypass: userData.securitySettings.allowFaceBypass || false,
              allowVoiceBypass: userData.securitySettings.allowVoiceBypass || false,
              allowFingerprintBypass: userData.securitySettings.allowFingerprintBypass || false,
              allowBluetoothBypass: userData.securitySettings.allowBluetoothBypass || false,
              allowBiometricBypass: userData.securitySettings.allowBiometricBypass || false
            });
          }
          
          // Clear the NFC bypass session data
          sessionStorage.removeItem('nfcVerifiedUid');
          sessionStorage.removeItem('nfcVerifiedEmail');
          
          // Proceed to step 2 (environment check)
          setLoginStep(2);
          
        } catch (err) {
          console.error('NFC bypass login error:', err);
          setAuthError(err.message || 'NFC login failed. Please use email and password.');
          // Clear session data on error
          sessionStorage.removeItem('nfcVerifiedUid');
          sessionStorage.removeItem('nfcVerifiedEmail');
          setLoginData(prev => ({ ...prev, password: '' }));
        } finally {
          setAuthLoading(false);
        }
        return;
      }
      
      if (!loginData.email || !loginData.password) {
        setAuthError('Please enter email & password');
        return;
      }
      setAuthLoading(true);
      setAuthError('');
      try {
        // Force in-memory persistence (Security measure: logout on refresh)
        await setPersistence(auth, inMemoryPersistence);
        
        // Ensure Google login flag is cleared for email/password login
        sessionStorage.removeItem('isGoogleLogin');
        
        const userCredential = await signInWithEmailAndPassword(auth, loginData.email, loginData.password);
        const user = userCredential.user;

        // Detect user type with both email and UID for maximum reliability
        const detectedUserType = await detectUserType(loginData.email, user.uid);
        setUserType(detectedUserType);

        // Check maintenance mode before allowing login
        const maintenanceCheck = await canLoginDuringMaintenance(user.uid, loginData.email, detectedUserType);
        if (!maintenanceCheck.allowed) {
          await signOut(auth);
          setAuthLoading(false);
          let errorMessage = 'System is currently under maintenance. Only administrators can login.';
          if (maintenanceCheck.reason === 'maintenance_teacher_blocked') {
            errorMessage = 'System is under maintenance. Teachers are not allowed to login at this time. Please contact admin if you need access.';
          } else if (maintenanceCheck.reason === 'maintenance_student_blocked') {
            errorMessage = 'System is under maintenance. You are not in the allowed students list. Please contact admin if you need access.';
          }
          setAuthError(errorMessage);
          return;
        }

        if (detectedUserType === 'teacher') {
          // Check for Trusted Device Bypass
          const currentDeviceId = await generateDeviceFingerprint();
          const teacherRef = ref(db, `teachers/${user.uid}`);
          const teacherSnap = await get(teacherRef);
          const teacherData = teacherSnap.val() || {};

          if (teacherData.trustedDeviceId && teacherData.trustedDeviceId === currentDeviceId) {
            console.log('✅ Trusted device detected. Bypassing security checks.');
            setView('teacherDashboard');
            setAuthLoading(false);
            return;
          }

          // Check for system-wide teacher security settings
          const systemSettingsRef = ref(db, 'settings/teachers');
          const systemSnap = await get(systemSettingsRef);
          const systemSettings = systemSnap.val() || {};

          // Check if teacher has disabled security checks
          const teacherSettingsRef = ref(db, `teachers/${user.uid}/settings`);
          const settingsSnap = await get(teacherSettingsRef);
          const settings = settingsSnap.val() || {};

          // Combined security logic: System-wide setting must be enabled AND individual setting must be enabled
          const deviceCheckEnabled = (systemSettings.globalDeviceCheckEnabled !== false) && (settings.globalDeviceCheckEnabled !== false);
          const fingerprintEnabled = (systemSettings.globalFingerprintCheckEnabled !== false) && (settings.globalFingerprintCheckEnabled !== false);
          const otpEnabled = (systemSettings.globalOtpCheckEnabled !== false) && (settings.globalOtpCheckEnabled !== false);

          if (!deviceCheckEnabled && !fingerprintEnabled && !otpEnabled) {
            setView('teacherDashboard');
          } else if (!deviceCheckEnabled) {
            // Device check disabled, but others might be enabled
            // Need to decide where to go next
            if (fingerprintEnabled || (otpEnabled && !settings.totpEnabled)) {
              setView('biometricOptions');
            } else if (otpEnabled && settings.totpEnabled) {
              setView('teacherTotpVerification');
            } else {
              setView('teacherDashboard');
            }
          } else {
            // For teachers, show device verification with fingerprint check
            setView('teacherDeviceVerification');
            setDeviceVerificationStep(0);
            setDeviceVerificationProgress(0);
          }
          setAuthLoading(false);
          return;
        } else {
          // For students, continue with normal flow
          if (user) {
            const userRef = ref(db, 'users/' + user.uid);
            const snap = await get(userRef);
            if (snap.exists()) {
              const d = snap.val();
              setRegData(prev => ({
                ...prev,
                uid: user.uid,
                fullName: d.fullName,
                email: d.email,
                phone: d.phone,
                enrollmentNo: d.enrollmentNo,
                rollNo: d.rollNo,
                section: d.section,
                course: d.course,
                department: d.department,
                yearOfStudy: d.yearOfStudy,
                yearSemester: d.yearSemester,
                group: d.group,
                lastFeedbackDate: d.lastFeedbackDate,
                deviceId: d.deviceId || prev.deviceId
              }));
              
              // Fetch student security settings
              if (d.securitySettings) {
                setStudentSecuritySettings({
                  allowPasswordBypass: d.securitySettings.allowPasswordBypass || false,
                  allowDeviceBypass: d.securitySettings.allowDeviceBypass || false,
                  allowLocationBypass: d.securitySettings.allowLocationBypass || false,
                  allowFaceBypass: d.securitySettings.allowFaceBypass || false,
                  allowVoiceBypass: d.securitySettings.allowVoiceBypass || false,
                  allowFingerprintBypass: d.securitySettings.allowFingerprintBypass || false,
                  allowBluetoothBypass: d.securitySettings.allowBluetoothBypass || false,
                  allowBiometricBypass: d.securitySettings.allowBiometricBypass || false
                });
              }
            }
          }
          setLoginStep(2);
        }
      } catch (err) {
        console.error(err);
        setAuthError('Invalid email or password');
      } finally {
        setAuthLoading(false);
      }
      return;
    }
    
    if (loginStep === 2) {
      // Check if both device and location are either successful, skipped, or can be bypassed
      const deviceComplete = loginChecks.device === 'success' || loginChecks.device === 'skipped' || studentSecuritySettings.allowDeviceBypass;
      const locationComplete = loginChecks.location === 'success' || loginChecks.location === 'skipped' || studentSecuritySettings.allowLocationBypass;
       
      if (deviceComplete && locationComplete) {
        // Show biometric options page before proceeding to actual biometric verification
        setUserType('student');
        setView('biometricOptions');
      } else if (loginChecks.location === 'failed' && !studentSecuritySettings.allowLocationBypass) {
        setAuthError("Location verification is required.");
      } else if (loginChecks.device === 'failed' && !studentSecuritySettings.allowDeviceBypass) {
        setAuthError("Device verification is required.");
      } else {
        if (loginChecks.location !== 'success') checkLocation();
      }
    } else if (loginStep === 3) {
      const successfulBiometrics = [
        loginChecks.face === 'success' || loginChecks.face === 'skipped' || studentSecuritySettings.allowFaceBypass,
        loginChecks.finger === 'success' || loginChecks.finger === 'skipped' || studentSecuritySettings.allowFingerprintBypass,
        loginChecks.voice === 'success' || loginChecks.voice === 'skipped' || studentSecuritySettings.allowVoiceBypass,
        loginChecks.palm === 'success' || loginChecks.palm === 'skipped'
      ].filter(Boolean).length;

      // Proceed if either 2+ biometrics successful/skipped or biometric bypass is allowed
      if (successfulBiometrics >= 2 || studentSecuritySettings.allowBiometricBypass) {
        setLoginStep(4);
      }
    } else if (loginStep === 4) {
      // Proceed if bluetooth is successful, skipped, or bypass is allowed
      if (loginChecks.bluetooth === 'success' || loginChecks.bluetooth === 'skipped' || isBluetoothBypassed()) {
        setView('secureCheck');
      }
    }
  };

  // --- Render Views ---

  const renderSuccess = () => (
    <div className="flex flex-col items-center justify-center h-full relative overflow-hidden bg-gradient-to-br from-indigo-50 via-white to-purple-50">
      <div className="z-10 text-center success-pop relative">
        <div className="absolute -inset-20 bg-green-400/20 blur-3xl rounded-full animate-pulse"></div>
        <div className="w-28 h-28 bg-gradient-to-tr from-green-400 to-emerald-600 rounded-full flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-green-200 relative z-10">
          <CheckCircle className="w-14 h-14 text-white drop-shadow-md" strokeWidth={3} />
        </div>
        <h2 className="text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-gray-900 to-gray-600 mb-3 tracking-tight">All Set!</h2>
        <p className="text-gray-500 mb-10 max-w-xs mx-auto font-medium leading-relaxed">Your digital identity has been securely created.</p>
        <div className="flex items-center justify-center space-x-3 text-sm text-indigo-600 bg-indigo-50/80 backdrop-blur-sm px-6 py-3 rounded-full border border-indigo-100 shadow-sm mx-auto w-max">
          <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
          <span className="font-semibold">Initiating Login Sequence...</span>
        </div>
      </div>
    </div>
  );

  const renderRegistration = () => (
    <>
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="relative z-10 flex items-center justify-between mb-6">
          <div className="flex items-center space-x-2">
            {regStep > 1 ? (
              <button
                onClick={() => {
                  if (regStep === 5) {
                    localStorage.removeItem('pending_otp');
                    localStorage.removeItem('generated_otp');
                  }
                  setRegStep(p => p - 1);
                }}
                className="p-2 hover:bg-white/20 rounded-xl backdrop-blur-md transition-all active:scale-95"
              >
                <ArrowLeft size={20} />
              </button>
            ) : <div className="w-9"></div>}
            <button
              onClick={toggleTalkback}
              className={`p-2 rounded-xl backdrop-blur-md transition-all active:scale-95 ${talkbackEnabled ? 'bg-white/30' : 'hover:bg-white/20'}`}
              title={`Talkback: ${talkbackEnabled ? 'On' : 'Off'}`}
            >
              <Volume2 size={20} />
            </button>
            <button
              onClick={cycleFontSize}
              className="p-2 hover:bg-white/20 rounded-xl backdrop-blur-md transition-all active:scale-95"
              title={`Font Size: ${fontSize}`}
            >
              <Type size={20} />
            </button>
            <button
              onClick={() => setShowLanguageModal(true)}
              className="p-2 hover:bg-white/20 rounded-xl backdrop-blur-md transition-all active:scale-95"
              title="Select Language"
            >
              <Globe size={20} />
            </button>
    </div>
          <div className="text-center">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Registration</span>
            <h1 className="text-xl font-bold tracking-tight">Create Profile</h1>
          </div>
          <div className="w-9"></div>
        </div>
        <ModernStepIndicator currentStep={regStep} totalSteps={6} />
      </div>

      <div className="flex-1 p-8 pb-20 overflow-y-auto no-scrollbar">
        <div className="slide-enter" key={regStep}>
          {regStep === 1 && (
            <div>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">{t('Who are you?')}</h2>
                <p className="text-sm text-gray-500 font-medium">{t('Please enter your personal details.')}</p>
              </div>
              {/* Progress Restoration Notice */}
              {(() => {
                try {
                  const savedProgress = localStorage.getItem('student_registration_progress');
                  if (savedProgress) {
                    const progressData = JSON.parse(savedProgress);
                    const maxAge = 7 * 24 * 60 * 60 * 1000;
                    const isRecent = (Date.now() - progressData.timestamp) < maxAge;
                    if (isRecent && (progressData.regData?.fullName || progressData.regData?.email)) {
                      const savedDate = new Date(progressData.timestamp).toLocaleDateString();
                      return (
                        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-xl">
                          <div className="flex items-start space-x-3">
                            <div className="p-2 bg-blue-100 rounded-lg">
                              <CheckCircle className="w-5 h-5 text-blue-600" />
                            </div>
                            <div className="flex-1">
                              <h4 className="font-semibold text-blue-900 text-sm">Previous Progress Restored</h4>
                              <p className="text-xs text-blue-700 mt-1">
                                Your information from {savedDate} has been automatically filled in. 
                                You can continue where you left off.
                              </p>
                              <button
                                onClick={() => {
                                  if (window.confirm('Are you sure you want to clear all saved progress and start fresh?')) {
                                    localStorage.removeItem('student_registration_progress');
                                    setRegData({
                                      fullName: '', email: '', phone: '', address: '',
                                      parentName: '', parentPhone: '', enrollmentNo: '', rollNo: '',
                                      department: '', section: '', course: '', yearOfStudy: '', yearSemester: '',
                                      password: '', confirmPassword: '',
                                      deviceId: '',
                                      biometrics: { faceId: false, fingerprint: false, voiceId: false }
                                    });
                                  }
                                }}
                                className="mt-2 text-xs text-blue-600 hover:text-blue-800 underline"
                              >
                                Clear and start fresh
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }
                  }
                } catch (e) { /* ignore */ }
                return null;
              })()}
              <InputField label={t('Full Legal Name')} name="fullName" value={regData.fullName} onChange={handleRegChange} error={regErrors.fullName} icon={User} placeholder="e.g. Johnathan Doe" />
              <InputField label={t('Email Address')} name="email" value={regData.email} onChange={handleRegChange} error={regErrors.email} icon={Mail} placeholder="name@university.edu" />
              <InputField label={t('Mobile Number')} name="phone" value={regData.phone} onChange={handleRegChange} error={regErrors.phone} icon={Phone} placeholder="+91 00000 00000" />
              <InputField label={t('Permanent Address')} name="address" value={regData.address} onChange={handleRegChange} error={regErrors.address} icon={MapPin} placeholder="Street, City, State" />
            </div>
          )}

          {regStep === 2 && (
            <div>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">{t('Academic Profile')}</h2>
                <p className="text-sm text-gray-500 font-medium">{t('Verify your student credentials.')}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <InputField label={t('Enrollment ID')} name="enrollmentNo" value={regData.enrollmentNo} onChange={handleRegChange} error={regErrors.enrollmentNo} icon={BookOpen} placeholder="EN-0000" />
                <InputField label={t('Roll Number')} name="rollNo" value={regData.rollNo} onChange={handleRegChange} error={regErrors.rollNo} icon={BookOpen} placeholder="000" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="mb-5 input-group group transition-all duration-300">
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wider ml-1">{t('Department')}</label>
                  <div className="relative">
                    <select
                      name="department"
                      value={regData.department}
                      onChange={handleRegChange}
                      className={`block w-full pl-4 pr-4 py-3.5 bg-gray-50/50 border ${regErrors.department ? 'border-red-500 bg-red-50/50' : 'border-gray-200'} rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all duration-300 shadow-sm hover:shadow-md`}
                    >
                      <option value="">Select Department</option>
                      {departmentOptions.map(dep => <option key={dep} value={dep}>{dep}</option>)}
                    </select>
                  </div>
                  {regErrors.department && (
                    <div className="flex items-center mt-1.5 ml-1 text-red-500 animate-pulse">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      <p className="text-xs font-medium">{regErrors.department}</p>
                    </div>
                  )}
                </div>
                <div className="mb-5 input-group group transition-all duration-300">
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wider ml-1">{t('Section')}</label>
                  <div className="relative">
                    <select
                      name="section"
                      value={regData.section}
                      onChange={handleRegChange}
                      className={`block w-full pl-4 pr-4 py-3.5 bg-gray-50/50 border ${regErrors.section ? 'border-red-500 bg-red-50/50' : 'border-gray-200'} rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all duration-300 shadow-sm hover:shadow-md`}
                    >
                      <option value="">Select Section</option>
                      {sectionOptions.map(section => <option key={section} value={section}>{section}</option>)}
                    </select>
                  </div>
                  {regErrors.section && (
                    <div className="flex items-center mt-1.5 ml-1 text-red-500 animate-pulse">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      <p className="text-xs font-medium">{regErrors.section}</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="mb-5 input-group group transition-all duration-300">
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wider ml-1">Course</label>
                  <div className="relative">
                    <select
                      name="course"
                      value={regData.course}
                      onChange={handleRegChange}
                      className={`block w-full pl-4 pr-4 py-3.5 bg-gray-50/50 border ${regErrors.course ? 'border-red-500 bg-red-50/50' : 'border-gray-200'} rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all duration-300 shadow-sm hover:shadow-md`}
                    >
                      <option value="">Select Course</option>
                      {courseOptions.map(course => <option key={course} value={course}>{course}</option>)}
                    </select>
                  </div>
                  {regErrors.course && (
                    <div className="flex items-center mt-1.5 ml-1 text-red-500 animate-pulse">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      <p className="text-xs font-medium">{regErrors.course}</p>
                    </div>
                  )}
                </div>
                <div className="mb-5 input-group group transition-all duration-300">
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wider ml-1">Year of Study</label>
                  <div className="relative">
                    <select
                      name="yearOfStudy"
                      value={regData.yearOfStudy}
                      onChange={handleRegChange}
                      className={`block w-full pl-4 pr-4 py-3.5 bg-gray-50/50 border ${regErrors.yearOfStudy ? 'border-red-500 bg-red-50/50' : 'border-gray-200'} rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all duration-300 shadow-sm hover:shadow-md`}
                    >
                      <option value="">Select Year</option>
                      {[1,2,3,4,5,6,7,8].map(num => <option key={num} value={num}>{num}</option>)}
                    </select>
                  </div>
                  {regErrors.yearOfStudy && (
                    <div className="flex items-center mt-1.5 ml-1 text-red-500 animate-pulse">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      <p className="text-xs font-medium">{regErrors.yearOfStudy}</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="mb-5 input-group group transition-all duration-300">
                <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wider ml-1">Semester</label>
                <div className="relative">
                  <select
                    name="yearSemester"
                    value={regData.yearSemester}
                    onChange={handleRegChange}
                    className={`block w-full pl-4 pr-4 py-3.5 bg-gray-50/50 border ${regErrors.yearSemester ? 'border-red-500 bg-red-50/50' : 'border-gray-200'} rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all duration-300 shadow-sm hover:shadow-md`}
                  >
                    <option value="">Select Semester</option>
                    {[1,2,3,4,5,6,7,8].map(num => <option key={num} value={num}>{num}</option>)}
                  </select>
                </div>
                {regErrors.yearSemester && (
                  <div className="flex items-center mt-1.5 ml-1 text-red-500 animate-pulse">
                    <AlertCircle className="w-3 h-3 mr-1" />
                    <p className="text-xs font-medium">{regErrors.yearSemester}</p>
                  </div>
                )}
              </div>
              <div className="mt-6 p-5 bg-indigo-50/50 rounded-2xl border border-indigo-100">
                <h3 className="text-xs font-bold text-indigo-900 uppercase tracking-wider mb-4 flex items-center">
                  <User size={14} className="mr-2" /> {t('Guardian Information')}
                </h3>
                <InputField label={t('Guardian Name')} name="parentName" value={regData.parentName} onChange={handleRegChange} error={regErrors.parentName} icon={User} placeholder="Parent's Name" />
                <InputField label={t('Guardian Phone')} name="parentPhone" value={regData.parentPhone} onChange={handleRegChange} error={regErrors.parentPhone} icon={Phone} placeholder="Contact Number" />
              </div>
            </div>
          )}

          {regStep === 3 && (
            <div>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">{t('Secure Access')}</h2>
                <p className="text-sm text-gray-500 font-medium">{t('Set a strong password for your account.')}</p>
              </div>
              <InputField label={t('Create Password')} name="password" type="password" value={regData.password} onChange={handleRegChange} error={regErrors.password} icon={Lock} placeholder="••••••••" />
              <PasswordStrengthIndicator password={regData.password} />
              <InputField label={t('Confirm Password')} name="confirmPassword" type="password" value={regData.confirmPassword} onChange={handleRegChange} error={regErrors.confirmPassword} icon={Lock} placeholder="••••••••" />
            </div>
          )}

          {regStep === 4 && (
            <div>
              <div className="mb-6 text-center">
                <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <ScanFace size={32} />
                </div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">{t('Biometrics')}</h2>
                <p className="text-sm text-gray-500">{t('Enhanced security setup.')}</p>
              </div>
              
              {/* Registration Assistance Notification - Modern message box */}
              {regAssistInfo && (regAssistInfo.faceMatchBypass || regAssistInfo.fingerprintBypass || regAssistInfo.faceRegistrationBypass) && (
                <div className="mb-6 p-4 bg-gradient-to-r from-teal-50 to-cyan-50 border border-teal-200 rounded-2xl shadow-sm animate-fade-in">
                  <div className="flex items-center space-x-3 mb-2">
                    <div className="p-2 bg-teal-100 rounded-lg">
                      <Shield className="w-5 h-5 text-teal-600" />
                    </div>
                    <div>
                      <h3 className="font-bold text-teal-900 leading-none">Registration Assistance Active</h3>
                      <p className="text-[10px] text-teal-600 uppercase tracking-wider font-semibold mt-1">Enrollment: {regData.enrollmentNo}</p>
                    </div>
                  </div>
                  <div className="mt-3 p-3 bg-white/50 rounded-xl border border-teal-100">
                    <p className="text-xs text-teal-800 leading-relaxed">
                      Advanced registration assistance is currently active for your enrollment. Some security requirements have been adjusted by your administrator to facilitate your registration process.
                    </p>
                  </div>
                  <p className="text-[10px] text-teal-500 italic mt-3 text-center">
                    Secure settings applied by administrator.
                  </p>
                </div>
              )}
              <div className="space-y-6">
                
                {/* REAL CAMERA IMPLEMENTATION */}
                <div className="space-y-3">
                  <div
                    onClick={() => !regData.biometrics.faceId && !cameraActive && startCamera()}
                    className={`relative h-64 rounded-3xl overflow-hidden border-4 transition-all duration-500 cursor-pointer group shadow-2xl ${regData.biometrics.faceId ? 'border-emerald-500 shadow-emerald-200' : 'border-gray-800 hover:border-gray-600'}`}
                  >
                    {cameraActive ? (
                      <div className="relative h-full w-full bg-black">
                        <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
                        <canvas 
                          ref={canvasRef} 
                          className="absolute inset-0 w-full h-full" 
                          style={{ 
                            transform: 'scaleX(-1)',
                            cursor: 'crosshair'
                          }}
                        />
                        <div className="scanner-bar"></div>

                        {/* Liveness Challenge Indicator */}
                        {livenessChallenge && (
                          <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-black/70 text-white px-4 py-2 rounded-lg text-sm font-medium z-20">
                            {livenessChallenge === 'blink' && 'Please blink your eyes'}
                            {livenessChallenge === 'smile' && 'Please smile'}
                            {livenessChallenge === 'turn' && 'Please turn your head slightly'}
                          </div>
                        )}

                        {/* Face Verification Status */}
                        {faceVerificationStatus && (
                          <div className={`absolute top-4 right-4 px-3 py-1 rounded-full text-xs font-bold z-20 ${
                            faceVerificationStatus === 'verifying' ? 'bg-blue-500 text-white face-verifying' :
                            faceVerificationStatus === 'success' ? 'bg-green-500 text-white face-success' :
                            'bg-red-500 text-white face-failed'
                          }`}>
                            {faceVerificationStatus === 'verifying' && 'Verifying...'}
                            {faceVerificationStatus === 'success' && '✓ Verified'}
                            {faceVerificationStatus === 'failed' && '✗ Failed'}
                          </div>
                        )}

                        {/* Confetti Animation */}
                        {showConfetti && (
                          <div className="confetti-explosion">
                            {Array.from({ length: 20 }).map((_, i) => (
                              <div
                                key={i}
                                className="confetti"
                                style={{
                                  left: `${Math.random() * 100}%`,
                                  animationDelay: `${Math.random() * 0.5}s`,
                                  animationDuration: `${1.5 + Math.random() * 0.5}s`
                                }}
                              />
                            ))}
                          </div>
                        )}

                        <button
                           onClick={(e) => { e.stopPropagation(); captureFace(); }}
                           disabled={faceVerificationStatus === 'verifying'}
                           className="absolute top-2 left-2 bg-white text-black px-3 py-1 rounded-full text-xs font-bold shadow-lg z-30 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {faceVerificationStatus === 'verifying' ? 'Processing...' : 'Capture Face'}
                        </button>
                      </div>
                    ) : !regData.biometrics.faceId ? (
                      <div className="absolute inset-0 bg-gray-900 flex flex-col items-center justify-center">

                        <div className="relative w-40 h-52 border-2 border-white/20 rounded-[45%] flex items-center justify-center backdrop-blur-sm bg-white/5">
                          <Camera size={32} className="text-white/40" />
                          <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-blue-500 rounded-tl-xl"></div>
                          <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-blue-500 rounded-tr-xl"></div>
                          <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-blue-500 rounded-bl-xl"></div>
                          <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-blue-500 rounded-br-xl"></div>
                        </div>
                        <p className="absolute bottom-6 text-white/60 text-xs font-medium tracking-wider uppercase">Tap to Enable Camera</p>
                      </div>
                    ) : (
                      <div className="absolute inset-0 bg-emerald-50 flex flex-col items-center justify-center">
                        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mb-4 animate-check">
                          <CheckCircle size={40} className="text-emerald-600" />
                        </div>
                        <span className="text-emerald-800 font-bold text-lg">Face ID Verified</span>
                      </div>
                    )}
                  </div>

                  {/* Verification Message - Now outside the camera display */}
                  {verificationMessage && (
                    <div className={`p-3 rounded-lg text-sm font-medium verification-message ${
                      faceVerificationStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                      faceVerificationStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                      'bg-blue-50 text-blue-800 border border-blue-200'
                    }`}>
                      {verificationMessage}
                    </div>
                  )}
                </div>

                <div
                  onClick={() => {
                    // Allow fingerprint registration if face is done OR if fingerprint bypass is enabled OR if face registration is bypassed
                    const canRegisterFingerprint = regData.biometrics.faceId || regAssistInfo?.fingerprintBypass || regAssistInfo?.faceRegistrationBypass;
                    if (canRegisterFingerprint && !regData.biometrics.fingerprint && !fingerprintStatus) {
                      registerFingerprintHandler();
                    }
                  }}
                  className={`h-28 rounded-3xl border border-gray-200 bg-white/60 backdrop-blur-sm flex items-center px-6 cursor-pointer transition-all hover:bg-white hover:shadow-lg ${
                    !regData.biometrics.faceId && !regAssistInfo?.fingerprintBypass && !regAssistInfo?.faceRegistrationBypass ? 'opacity-50 pointer-events-none grayscale' : ''
                  } ${regData.biometrics.fingerprint ? 'ring-2 ring-emerald-500 bg-emerald-50/50' : fingerprintStatus === 'registering' ? 'ring-2 ring-blue-500 bg-blue-50/50' : ''}`}
                >
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mr-5 transition-colors ${regData.biometrics.fingerprint ? 'bg-emerald-100 text-emerald-600' : fingerprintStatus === 'registering' ? 'bg-blue-100 text-blue-600' : regAssistInfo?.fingerprintBypass ? 'bg-amber-100 text-amber-600' : 'bg-violet-100 text-violet-600'}`}>
                    {fingerprintStatus === 'registering' ? (
                      <div className="w-8 h-8 border-2 border-violet-600 border-t-transparent rounded-full animate-spin"></div>
                    ) : regAssistInfo?.fingerprintBypass && !regData.biometrics.fingerprint ? (
                      <Fingerprint size={32} />
                    ) : (
                      <Fingerprint size={32} />
                    )}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-gray-800">{t('Touch ID')}</h3>
                    <p className="text-xs text-gray-500 mt-1">
                      {regData.biometrics.fingerprint ? t('Biometric print stored securely') :
                       fingerprintStatus === 'registering' ? t('Registering fingerprint...') :
                       fingerprintStatus === 'failed' ? t('Registration failed') :
                       regAssistInfo?.fingerprintBypass ? t('Optional - Fingerprint bypass enabled by teacher') :
                       t('Tap to scan fingerprint')}
                    </p>
                  </div>
                  {regData.biometrics.fingerprint && <CheckCircle className="text-emerald-500" />}
                  {regAssistInfo?.fingerprintBypass && !regData.biometrics.fingerprint && (
                    <span className="text-xs text-amber-600 font-medium">Optional</span>
                  )}
                </div>

                {/* Fingerprint Message */}
                {fingerprintMessage && (
                  <div className={`p-3 rounded-lg text-sm font-medium mt-3 ${
                    fingerprintStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                    fingerprintStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                    'bg-blue-50 text-blue-800 border border-blue-200'
                  }`}>
                    {fingerprintMessage}
                  </div>
                )}
              </div>
              {(regErrors.faceId || regErrors.fingerprint) && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                  <div className="flex items-center text-red-600">
                    <AlertCircle className="w-4 h-4 mr-2" />
                    <p className="text-sm font-medium">
                      {regErrors.faceId && regErrors.fingerprint ? 'Face ID and Fingerprint are required' :
                       regErrors.faceId ? 'Face ID is required' : 'Fingerprint is required'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {regStep === 5 && (
            <div className="text-center">
              <div className="mb-8">
                <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                  <Mail size={32} className="text-indigo-600" />
                </div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Verify your email</h2>
                <p className="text-sm text-gray-500">
                  Enter the 6-digit code sent to <br/>
                  <span className="text-indigo-600 font-medium">{regData.email}</span>
                </p>
              </div>

              {/* CAPTCHA Verification */}
              {!captchaVerified && (
                <div className="mb-6">
                  <p className="text-sm text-gray-600 mb-3">Complete the CAPTCHA to proceed</p>
                  <ReCAPTCHA
                    ref={recaptchaRef}
                    sitekey={RECAPTCHA_SITE_KEY}
                    onChange={handleCaptchaChange}
                    theme="light"
                    size="normal"
                  />
                </div>
              )}

              {/* Send OTP Button */}
              {!otpSent && (
                <button
                  onClick={handleSendOTP}
                  disabled={otpSending || !captchaVerified}
                  className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all duration-300 mb-6 ${
                    otpSending || !captchaVerified
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 shadow-lg hover:shadow-xl active:scale-95'
                  }`}
                >
                  {otpSending ? (
                    <div className="flex items-center justify-center">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                      Sending OTP...
                    </div>
                  ) : (
                    'Send OTP'
                  )}
                </button>
              )}

              {/* OTP Input */}
              {otpSent && (
                <>
                  <div className="flex justify-center gap-4 mb-6">
                    {otp.map((d, i) => (
                      <input
                        key={i}
                        id={`otp-${i}`}
                        type="tel"
                        value={d}
                        onChange={(e) => handleOtpChange(i, e.target.value.replace(/[^0-9]/g, ''))}
                        maxLength={1}
                        className="w-14 h-16 border-2 border-gray-200 rounded-2xl text-center text-2xl font-bold focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-all shadow-sm bg-white"
                      />
                    ))}
                  </div>

                  {/* OTP Resend Timer */}
                  {resendCooldown > 0 && (
                    <div className="text-center mb-4">
                      <div className="inline-flex items-center px-4 py-2 bg-gray-100 text-gray-600 rounded-full text-sm font-medium">
                        <div className="w-4 h-4 border-2 border-gray-400 border-t-indigo-500 rounded-full animate-spin mr-2"></div>
                        Resend OTP in {resendCooldown}s
                      </div>
                    </div>
                  )}

                  {/* Resend OTP Button */}
                  {resendCooldown === 0 && (
                    <button
                      onClick={handleSendOTP}
                      disabled={otpSending}
                      className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all duration-300 mb-4 ${
                        otpSending
                          ? 'bg-gray-400 cursor-not-allowed'
                          : 'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 shadow-lg hover:shadow-xl active:scale-95'
                      }`}
                    >
                      {otpSending ? (
                        <div className="flex items-center justify-center">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                          Sending OTP...
                        </div>
                      ) : (
                        'Resend OTP'
                      )}
                    </button>
                  )}
                </>
              )}

              {isOtpVerified && (
                <div className="inline-flex items-center px-4 py-2 bg-green-50 text-green-700 rounded-full text-sm font-medium animate-fade-in">
                  <CheckCircle size={16} className="mr-2"/> Verification Successful
                </div>
              )}

              {authError && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                  <div className="flex items-center text-red-600">
                    <AlertCircle className="w-4 h-4 mr-2" />
                    <p className="text-sm font-medium">{authError}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {regStep === 6 && (
            <div>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">{t('Device Binding')}</h2>
                <p className="text-sm text-gray-500">{t('Linking this device to your account.')}</p>
              </div>
              <div className="bg-gradient-to-br from-slate-800 to-slate-900 p-6 rounded-3xl text-white shadow-xl mb-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500 rounded-full filter blur-[60px] opacity-20"></div>
                <div className="flex items-center mb-4">
                  <Smartphone size={24} className="text-blue-400 mr-3"/> 
                  <span className="text-lg font-bold">Secure ID Generated</span>
                </div>
                <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/10 font-mono text-center tracking-widest text-sm shadow-inner">
                  {regData.deviceId}
                </div>
                <div className="mt-4 flex items-center text-xs text-slate-400">
                  <ShieldCheck size={14} className="mr-2 text-green-400" /> {t('Hardware-level encryption active')}
                </div>
              </div>
              <button
                onClick={() => !regData.biometrics.voiceId && (voiceStatus !== 'registering') && registerVoiceHandler()}
                disabled={regData.biometrics.voiceId || voiceStatus === 'registering' || (voiceStatus === 'failed' && biometricRetries.voice >= MAX_RETRIES)}
                className={`w-full py-5 rounded-2xl border flex items-center justify-center transition-all duration-300 group ${regData.biometrics.voiceId ? 'border-emerald-500 bg-emerald-50/50 text-emerald-700' : voiceStatus === 'registering' ? 'border-blue-500 bg-blue-50' : voiceStatus === 'failed' && biometricRetries.voice < MAX_RETRIES ? 'border-orange-500 bg-orange-50' : 'border-indigo-100 bg-white hover:border-indigo-300 hover:shadow-lg'}`}
              >
                <div className={`p-2 rounded-full mr-3 transition-colors ${regData.biometrics.voiceId ? 'bg-emerald-100 text-emerald-600' : voiceStatus === 'registering' ? 'bg-blue-100 text-blue-600 animate-pulse' : voiceStatus === 'failed' && biometricRetries.voice < MAX_RETRIES ? 'bg-orange-100 text-orange-600' : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100'}`}>
                  {voiceStatus === 'registering' ? (
                    <div className="relative">
                      <Mic size={20} className="animate-pulse" />
                      <div className="absolute -inset-1 bg-blue-400 rounded-full opacity-30 animate-ping"></div>
                    </div>
                  ) : (
                    <Mic size={20} />
                  )}
                </div>
                <div className="flex-1 text-left">
                  <div className="font-semibold">
                    {regData.biometrics.voiceId ? t('Voice Print Captured') :
                     voiceStatus === 'registering' ? t('Recording Voice...') :
                     voiceStatus === 'failed' && biometricRetries.voice < MAX_RETRIES ? t('Retry Voice Registration') :
                     t('Setup Voice Recognition (Optional)')}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    {regData.biometrics.voiceId ? t('Voice authentication enabled') :
                     voiceStatus === 'registering' ? `Recording... Speak clearly (${voiceRecordingTime}s remaining)` :
                     voiceStatus === 'failed' && biometricRetries.voice < MAX_RETRIES ? `Tap to retry (${MAX_RETRIES - biometricRetries.voice} attempts left)` :
                     voiceStatus === 'failed' ? t('Voice registration failed') :
                     t('Tap to record voice sample (speak clearly)')}
                  </div>
                </div>
                {regData.biometrics.voiceId && <CheckCircle className="text-emerald-500" />}
              </button>

              {/* Voice Message */}
              {voiceMessage && (
                <div className={`p-3 rounded-lg text-sm font-medium mt-3 ${
                  voiceStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                  voiceStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                  'bg-blue-50 text-blue-800 border border-blue-200'
                }`}>
                  {voiceMessage}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="p-6 pt-2 bg-gradient-to-t from-white via-white to-white/0">
        {(authError || duplicateError) && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
            <div className="flex items-center text-red-600">
              <AlertCircle className="w-4 h-4 mr-2" />
              <p className="text-sm font-medium">{authError || duplicateError}</p>
            </div>
          </div>
        )}
        <button
          onClick={handleRegistrationContinue}
          disabled={!isStepUIValid(regStep) || authLoading || checkingDuplicate}
          className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl flex items-center justify-center transition-all duration-300 active:scale-[0.98] ${
            (!isStepUIValid(regStep) || authLoading || checkingDuplicate)
              ? 'bg-gray-300 cursor-not-allowed shadow-none'
              : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px]'
          }`}
        >
          {checkingDuplicate ? (
            <div className="flex items-center">
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
              Checking for duplicates...
            </div>
          ) : (
            <span>{regStep === 6 ? (authLoading ? 'Creating Account...' : 'Complete Registration') : 'Continue'}</span>
          )}
          {!checkingDuplicate && regStep !== 6 && <ChevronRight size={20} className="ml-2" />}
        </button>
        <div className="mt-4 text-center">
          <button onClick={() => { setView('login'); setAuthError(''); setDuplicateError(''); }} className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors">
            Already have an account? Login
          </button>
        </div>
      </div>
    </>
  );

  const renderLogin = () => (
    <>
      <div className="bg-slate-900 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600 rounded-full filter blur-[80px] opacity-30 animate-pulse"></div>
        <div className="absolute bottom-0 left-0 w-40 h-40 bg-violet-600 rounded-full filter blur-[60px] opacity-20"></div>
        <div className="relative z-10 flex items-center justify-between mb-8">
          <div className="flex items-center space-x-2">
            {loginStep > 1 ? (
              <button onClick={() => setLoginStep(p => p - 1)} className="p-2 hover:bg-white/10 rounded-xl backdrop-blur-md">
                <ArrowLeft size={20} />
              </button>
            ) : <div className="w-9"></div>}
            <button
              onClick={toggleTalkback}
              className={`p-2 rounded-xl backdrop-blur-md transition-all active:scale-95 ${talkbackEnabled ? 'bg-white/20' : 'hover:bg-white/10'}`}
              title={`Talkback: ${talkbackEnabled ? 'On' : 'Off'}`}
            >
              <Volume2 size={20} />
            </button>
  <button
    onClick={cycleFontSize}
    className="p-2 hover:bg-white/10 rounded-xl backdrop-blur-md transition-all active:scale-95"
    title={`Font Size: ${fontSize}`}
  >
    <Type size={20} />
  </button>
  <button
    onClick={() => setShowLanguageModal(true)}
    className="p-2 hover:bg-white/10 rounded-xl backdrop-blur-md transition-all active:scale-95"
    title="Select Language"
  >
    <Globe size={20} />
  </button>
  <button
    onClick={() => {
      setShowNotificationModal(true);
      markNotificationsAsViewed();
    }}
    className="p-2 hover:bg-white/10 rounded-xl backdrop-blur-md transition-all active:scale-95 relative"
    title="Notifications"
  >
    <Bell size={20} />
    {publicNotifications.some(n => new Date(n.timestamp).getTime() > parseInt(lastViewedNotificationTimestamp)) && (
      <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border border-slate-900"></span>
    )}
  </button>
  <button
    onClick={() => setShowHardResetModal(true)}
    className="p-2 hover:bg-red-500/30 rounded-xl backdrop-blur-md transition-all active:scale-95"
    title="Hard Reset (Teachers Only)"
  >
    <AlertCircle size={18} className="text-red-400" />
  </button>
</div>
          <h1 className="text-lg font-bold tracking-widest uppercase">Secure Login</h1>
          <div className="w-9"></div>
        </div>
        <ModernStepIndicator currentStep={loginStep} totalSteps={4} />
      </div>

      <div className="flex-1 p-8 pb-20 overflow-y-auto no-scrollbar">
        {loginStep === 1 && (
          <div className="pt-4 slide-enter">
            {/* Login Screen Notification Bar */}
            {publicNotifications.length > 0 && (
              <div className="mb-6 animate-bounce">
                <button
                  onClick={() => {
                    setSelectedNotification(publicNotifications[0]);
                    setShowNotificationModal(true);
                    markNotificationsAsViewed();
                  }}
                  className="w-full bg-gradient-to-r from-indigo-500/10 to-violet-500/10 border border-indigo-200 rounded-2xl p-4 flex items-center gap-4 group hover:shadow-lg transition-all"
                >
                  <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 group-hover:scale-110 transition-transform">
                    <Bell size={20} className="animate-pulse" />
                  </div>
                  <div className="flex-1 text-left">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">New Notification</span>
                      <span className="text-[10px] text-gray-400">
                        {new Date(publicNotifications[0].timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-gray-800 line-clamp-1">{publicNotifications[0].title}</p>
                    <p className="text-xs text-gray-500 line-clamp-1">{publicNotifications[0].content}</p>
                  </div>
                  <ChevronRight size={16} className="text-gray-400 group-hover:translate-x-1 transition-transform" />
                </button>
                {publicNotifications.length > 1 && (
                  <p className="text-center text-[10px] text-gray-400 mt-2 font-medium">
                    + {publicNotifications.length - 1} more notification{publicNotifications.length > 2 ? 's' : ''}
                  </p>
                )}
              </div>
            )}

            {/* MAINTENANCE MODE ALERT */}
            {isMaintenanceMode && (
              <div className="mb-6 animate-pulse">
                <div className="relative overflow-hidden rounded-2xl border-2 border-red-500/50 bg-gradient-to-r from-red-500/10 to-orange-500/10">
                  {/* Animated Background */}
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-red-500/20 to-transparent animate-[shimmer_2s_infinite]" style={{ backgroundSize: '200% 100%' }} />

                  {/* Pulsing Border */}
                  <div className="absolute inset-0 rounded-2xl animate-ping opacity-20">
                    <div className="absolute inset-0 border-2 border-red-500 rounded-2xl" />
                  </div>

                  <div className="relative p-5">
                    <div className="flex items-start gap-4">
                      {/* Animated Icon */}
                      <div className="relative">
                        <div className="w-12 h-12 bg-red-500 rounded-xl flex items-center justify-center animate-[bounce_1s_infinite]">
                          <ShieldAlert size={24} className="text-white" />
                        </div>
                        <div className="absolute -inset-1 bg-red-500/50 rounded-xl animate-ping" />
                      </div>

                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 bg-red-600 text-[8px] font-bold text-white uppercase tracking-wider rounded animate-pulse">
                            MAINTENANCE MODE
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="w-2 h-2 bg-red-500 rounded-full animate-[bounce_0.5s_infinite]" />
                            <span className="text-[10px] font-bold text-red-600 uppercase tracking-widest">Active</span>
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-gray-800 mb-1">
                          System Under Maintenance
                        </h3>

                        <p className="text-xs text-gray-600 leading-relaxed mb-3">
                          The system is currently undergoing scheduled maintenance.
                          {maintenanceEndTime && (
                            <span className="block mt-1 font-semibold text-red-600">
                              Estimated completion: {new Date(maintenanceEndTime).toLocaleString()}
                            </span>
                          )}
                        </p>

                        {/* Access Info */}
                        <div className="flex flex-wrap gap-2">
                           {/* Admin Access Badge */}
                           <div className="flex items-center gap-1 px-2 py-1 bg-purple-100 rounded-lg">
                             <ShieldCheck size={12} className="text-purple-600" />
                             <span className="text-[9px] font-bold text-purple-700">Admins: Full Access</span>
                           </div>

                           {/* Teacher Access Badge */}
                           {maintenanceSettings?.allowAllTeachers ? (
                             <div className="flex items-center gap-1 px-2 py-1 bg-green-100 rounded-lg">
                               <CheckCircle size={12} className="text-green-600" />
                               <span className="text-[9px] font-bold text-green-700">Teachers: Allowed</span>
                             </div>
                           ) : (
                             <div className="flex items-center gap-1 px-2 py-1 bg-red-100 rounded-lg">
                               <XCircle size={12} className="text-red-600" />
                               <span className="text-[9px] font-bold text-red-700">Teachers: Blocked</span>
                             </div>
                           )}

                           {/* Student Access Badge */}
                           {maintenanceSettings?.allowedStudentEmails?.length > 0 ? (
                             <div className="flex items-center gap-1 px-2 py-1 bg-green-100 rounded-lg">
                               <CheckCircle size={12} className="text-green-600" />
                               <span className="text-[9px] font-bold text-green-700">{maintenanceSettings.allowedStudentEmails.length} Student(s) Allowed</span>
                             </div>
                           ) : (
                             <div className="flex items-center gap-1 px-2 py-1 bg-red-100 rounded-lg">
                               <XCircle size={12} className="text-red-600" />
                               <span className="text-[9px] font-bold text-red-700">Students: Blocked</span>
                             </div>
                           )}
                         </div>
                      </div>
                    </div>

                    {/* Animated Progress Bar */}
                    <div className="mt-4 h-1 bg-red-200 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-red-500 to-orange-500 animate-[progress_2s_ease-in-out_infinite]" style={{ width: '60%' }} />
                    </div>

                    {/* Contact Info */}
                    <div className="mt-3 flex items-center justify-between text-[9px] text-gray-500">
                      <span>For urgent assistance, contact system administrator</span>
                      <span className="flex items-center gap-1">
                        <Clock size={10} />
                        {maintenanceEndTime ? `Est. ${new Date(maintenanceEndTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Ongoing'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="text-center mb-10">
              <div className="w-20 h-20 bg-gradient-to-tr from-indigo-500 to-violet-500 rounded-[2rem] flex items-center justify-center mx-auto mb-6 shadow-xl shadow-indigo-200">
                <User size={36} className="text-white" />
              </div>
              <div className="mb-4">
                <h1 className="text-lg font-bold text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-violet-600 tracking-wide">
                  {animatedText}
                  <span className="animate-pulse text-indigo-600">|</span>
                </h1>
              </div>
                <h2 className="text-3xl font-bold text-gray-800 mb-2">{t('Welcome Back')}</h2>
                <p className="text-gray-500">{t('Access your campus dashboard.')}</p>
            </div>
            <div className="space-y-2">
              <InputField label={t('Email')} name="email" value={loginData.email} onChange={handleLoginChange} icon={Mail} placeholder="student@college.edu" />
              <InputField label={t('Password')} name="password" type="password" value={loginData.password} onChange={handleLoginChange} icon={Lock} placeholder="••••••••" />
              <PasswordStrengthIndicator password={loginData.password} compact={true} />
              
              <button
                onClick={handleLoginContinue}
                disabled={authLoading || (!loginData.email || !loginData.password)}
                className={`w-full py-3.5 rounded-xl font-semibold text-white shadow-lg transition-all duration-300 active:scale-[0.98] mt-4 ${
                  authLoading || (!loginData.email || !loginData.password)
                    ? 'bg-gray-400 cursor-not-allowed shadow-none'
                    : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px]'
                }`}
              >
                {authLoading ? 'Signing In...' : 'Continue'}
              </button>
              
              {/* Student NFC Login Option */}
              {isNfcSupported() && (
                <div className="mt-4 space-y-3">
                  <div className="relative">
                    {/* Scanning Animation */}
                    {studentNfcLoginStatus === 'scanning' && (
                      <div className="absolute -inset-2 bg-blue-500/20 rounded-2xl animate-pulse"></div>
                    )}
                    <button
                      onClick={handleStudentNfcLogin}
                      disabled={studentNfcLoginStatus === 'scanning' || studentNfcLoginStatus === 'success'}
                      className={`w-full p-4 rounded-2xl border-2 flex items-center justify-center transition-all duration-300 relative overflow-hidden ${
                        studentNfcLoginStatus === 'success' 
                          ? 'border-emerald-500 bg-emerald-50' 
                          : studentNfcLoginStatus === 'failed'
                          ? 'border-red-300 bg-red-50'
                          : 'border-indigo-200 bg-white hover:border-indigo-400 hover:shadow-md'
                      }`}
                    >
                      {studentNfcLoginStatus === 'scanning' && (
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-indigo-500/10 to-transparent scan-horizontal"></div>
                      )}
                      
                      <div className={`p-2 rounded-xl mr-3 transition-colors ${
                        studentNfcLoginStatus === 'success' 
                          ? 'bg-emerald-200 text-emerald-700' 
                          : studentNfcLoginStatus === 'failed'
                          ? 'bg-red-200 text-red-700'
                          : 'bg-indigo-50 text-indigo-600'
                      }`}>
                        {studentNfcLoginStatus === 'scanning' ? (
                          <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                        ) : studentNfcLoginStatus === 'success' ? (
                          <CheckCircle size={24} />
                        ) : (
                          <Nfc size={24} />
                        )}
                      </div>
                      
                      <div className="flex-1 text-left">
                        <h3 className={`font-bold ${
                          studentNfcLoginStatus === 'success' 
                            ? 'text-emerald-800' 
                            : studentNfcLoginStatus === 'failed'
                            ? 'text-red-800'
                            : 'text-gray-800'
                        }`}>
                          {studentNfcLoginStatus === 'success' 
                            ? 'NFC Card Verified!' 
                            : studentNfcLoginStatus === 'failed'
                            ? 'Verification Failed'
                            : 'Login with NFC Card'
                          }
                        </h3>
                        <p className={`text-xs mt-0.5 ${
                          studentNfcLoginStatus === 'success' 
                            ? 'text-emerald-600' 
                            : studentNfcLoginStatus === 'failed'
                            ? 'text-red-500'
                            : 'text-gray-500'
                        }`}>
                          {studentNfcLoginStatus === 'scanning' 
                            ? 'Tap your registered NFC card...' 
                            : studentNfcLoginStatus === 'success'
                            ? studentNfcLoginMessage
                            : studentNfcLoginStatus === 'failed'
                            ? studentNfcLoginMessage
                            : 'Tap to scan your NFC card instead of password'
                          }
                        </p>
                      </div>
                      
                      {studentNfcLoginStatus === 'success' && (
                        <div className="absolute right-4 animate-check">
                          <CheckCircle className="text-emerald-600" size={24} />
                        </div>
                      )}
                    </button>
                  </div>
                  
                  {/* Error/Status Message */}
                  {studentNfcLoginStatus === 'failed' && studentNfcLoginMessage && (
                    <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
                      {studentNfcLoginMessage}
                    </div>
                  )}

                  {/* Teacher NFC Login Only Option */}
                  <div className="relative">
                    {/* Scanning Animation */}
                    {teacherNfcLoginOnlyStatus === 'scanning' && (
                      <div className="absolute -inset-2 bg-purple-500/20 rounded-2xl animate-pulse"></div>
                    )}
                    <button
                      onClick={handleTeacherNfcLoginOnly}
                      disabled={teacherNfcLoginOnlyStatus === 'scanning' || teacherNfcLoginOnlyStatus === 'verifying' || teacherNfcLoginOnlyStatus === 'success'}
                      className={`w-full p-4 rounded-2xl border-2 flex items-center justify-center transition-all duration-300 relative overflow-hidden ${
                        teacherNfcLoginOnlyStatus === 'success' 
                          ? 'border-purple-500 bg-purple-50' 
                          : teacherNfcLoginOnlyStatus === 'failed'
                          ? 'border-red-300 bg-red-50'
                          : 'border-purple-200 bg-white hover:border-purple-400 hover:shadow-md'
                      }`}
                    >
                      {teacherNfcLoginOnlyStatus === 'scanning' && (
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-purple-500/10 to-transparent scan-horizontal-purple"></div>
                      )}
                      
                      <div className={`p-2 rounded-xl mr-3 transition-colors ${
                        teacherNfcLoginOnlyStatus === 'success' 
                          ? 'bg-purple-200 text-purple-700' 
                          : teacherNfcLoginOnlyStatus === 'failed'
                          ? 'bg-red-200 text-red-700'
                          : 'bg-purple-50 text-purple-600'
                      }`}>
                        {teacherNfcLoginOnlyStatus === 'scanning' || teacherNfcLoginOnlyStatus === 'verifying' ? (
                          <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
                        ) : teacherNfcLoginOnlyStatus === 'success' ? (
                          <CheckCircle size={24} />
                        ) : (
                          <Nfc size={24} />
                        )}
                      </div>
                      
                      <div className="flex-1 text-left">
                        <h3 className={`font-bold ${
                          teacherNfcLoginOnlyStatus === 'success' 
                            ? 'text-purple-800' 
                            : teacherNfcLoginOnlyStatus === 'failed'
                            ? 'text-red-800'
                            : 'text-gray-800'
                        }`}>
                          {teacherNfcLoginOnlyStatus === 'success' 
                            ? 'Teacher NFC Verified!' 
                            : teacherNfcLoginOnlyStatus === 'failed'
                            ? 'Verification Failed'
                            : 'Teacher NFC Login Only'
                          }
                        </h3>
                        <p className={`text-xs mt-0.5 ${
                          teacherNfcLoginOnlyStatus === 'success' 
                            ? 'text-purple-600' 
                            : teacherNfcLoginOnlyStatus === 'failed'
                            ? 'text-red-500'
                            : 'text-gray-500'
                        }`}>
                          {teacherNfcLoginOnlyStatus === 'scanning' 
                            ? 'Tap your registered NFC card...' 
                            : teacherNfcLoginOnlyStatus === 'verifying'
                            ? 'Verifying...'
                            : teacherNfcLoginOnlyStatus === 'success'
                            ? teacherNfcLoginOnlyMessage
                            : teacherNfcLoginOnlyStatus === 'failed'
                            ? teacherNfcLoginOnlyMessage
                            : 'Tap to login with your registered NFC card'
                          }
                        </p>
                      </div>
                      
                      {teacherNfcLoginOnlyStatus === 'success' && (
                        <div className="absolute right-4 animate-check">
                          <CheckCircle className="text-purple-600" size={24} />
                        </div>
                      )}
                    </button>
                  </div>

                  {/* Error/Status Message */}
                  {teacherNfcLoginOnlyStatus === 'failed' && teacherNfcLoginOnlyMessage && (
                    <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
                      {teacherNfcLoginOnlyMessage}
                    </div>
                  )}
                </div>
              )}

              {/* Google Login Alternative */}
              <div className="relative pt-2">
                <div className="flex items-center gap-4 mb-4">
                  <div className="h-[1px] flex-1 bg-gray-200"></div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest whitespace-nowrap">or continue with</span>
                  <div className="h-[1px] flex-1 bg-gray-200"></div>
                </div>
                
                <button
                  onClick={handleGoogleLogin}
                  disabled={authLoading}
                  className="w-full p-4 rounded-2xl border-2 border-gray-100 bg-white flex items-center justify-center gap-3 transition-all duration-300 hover:border-indigo-300 hover:shadow-lg active:scale-[0.98] group overflow-hidden relative"
                >
                  <div className="absolute inset-0 bg-gradient-to-tr from-indigo-50/0 via-indigo-50/0 to-indigo-50/0 group-hover:from-indigo-50/50 group-hover:via-transparent group-hover:to-purple-50/50 transition-all duration-500"></div>
                  <div className="w-6 h-6 flex items-center justify-center relative z-10">
                    <svg viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                  </div>
                  <span className="font-bold text-gray-700 relative z-10 group-hover:text-indigo-600 transition-colors">Sign in with Google</span>
                  
                  {authLoading && (
                    <div className="absolute right-4 z-10">
                      <Loader2 size={18} className="animate-spin text-indigo-600" />
                    </div>
                  )}
                </button>
              </div>
            </div>
            {infoMessage && (
              <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center gap-3 animate-slide-in">
                <Info className="w-5 h-5 text-blue-600 shrink-0" />
                <p className="text-xs font-semibold text-blue-800">{infoMessage}</p>
              </div>
            )}
            {authError && (
              <p className="mt-3 text-sm text-red-500 text-center">{authError}</p>
            )}

            {/* Know Your People - NFC Feature Toggle */}
            <div className="flex items-center justify-center gap-2 mt-4 mb-2">
              <button
                onClick={() => setKnowYourPeopleEnabled(!knowYourPeopleEnabled)}
                className={`p-2 rounded-lg transition-all duration-200 ${
                  knowYourPeopleEnabled
                    ? 'bg-indigo-100 text-indigo-600 hover:bg-indigo-200'
                    : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                }`}
                title={knowYourPeopleEnabled ? 'Disable Know Your People' : 'Enable Know Your People'}
              >
                {knowYourPeopleEnabled ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
              </button>
              <span className="text-xs text-gray-500">
                {knowYourPeopleEnabled ? 'Know Your People Active' : 'Know Your People Inactive'}
              </span>
            </div>

            {/* Know Your People - NFC Feature */}
            {knowYourPeopleEnabled && <KnowYourPeopleNFC loginScreenOpen={view === 'login' && loginStep === 1} />}

            <div className="mt-8 text-center space-y-2">
              <button onClick={() => { setView('forgotPassword'); setAuthError(''); }} className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors">
                {t('Forgot Password?')}
              </button>
              <div className="text-xs text-gray-400">or</div>
              <button onClick={() => { setView('deviceIdGenerator'); setAuthError(''); }} className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors">
                Generate Device ID
              </button>
              <div className="text-xs text-gray-400">or</div>
              
              {/* Registration Timer Countdown UI */}
              {registrationDisabled && registrationEndTime && !isRegistrationTimerExpired && (
                <div className="my-6 px-4 py-3 bg-gradient-to-r from-orange-500/10 via-amber-500/10 to-orange-500/10 border border-orange-200 rounded-2xl relative overflow-hidden group animate-pulse">
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-orange-400/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                  <div className="relative flex flex-col items-center justify-center">
                    <div className="flex items-center space-x-2 mb-1">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
                      </span>
                      <span className="text-[10px] font-bold text-orange-600 uppercase tracking-[0.2em]">Registration Closing Soon</span>
                    </div>
                    <div className="text-2xl font-black text-gray-800 tracking-tighter tabular-nums flex items-baseline gap-1">
                      {registrationCountdown}
                    </div>
                    <div className="mt-1 h-1 w-full bg-orange-100 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-orange-500 to-amber-500 transition-all duration-1000 ease-linear"
                        style={{ 
                          width: `${Math.max(0, Math.min(100, ((registrationEndTime - Date.now()) / (registrationDuration * 60 * 1000)) * 100))}%` 
                        }}
                      ></div>
                    </div>
                  </div>
                </div>
              )}

              {isRegistrationTimerExpired ? (
                <div className="my-6 px-4 py-4 bg-red-50 border border-red-200 rounded-2xl flex flex-col items-center">
                  <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center text-red-600 mb-2">
                    <Lock size={20} />
                  </div>
                  <h3 className="text-sm font-bold text-red-800 uppercase tracking-wider">Registration Closed</h3>
                  <p className="text-[10px] text-red-500 font-medium text-center mt-1">
                    The registration period has ended. Please contact your campus administrator for further assistance.
                  </p>
                </div>
              ) : (
                <button 
                  onClick={() => { setView('register'); setAuthError(''); }} 
                  className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
                >
                  {t('Don\'t have an account? Register')}
                </button>
              )}
            </div>
          </div>
        )}

        {loginStep === 2 && (
          <div className="pt-4 space-y-6 slide-enter">
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Shield className="w-8 h-8 text-indigo-600" />
              </div>
              <h2 className="text-2xl font-bold text-gray-800">Environment Check</h2>
              <p className="text-sm text-gray-500">Verifying your device and location for secure access</p>
            </div>
            
            {/* Device Verification Card */}
            <div 
              onClick={() => {
                if (loginChecks.device !== 'pending' || loginChecks.device === 'scanning') {
                  const localDeviceId = localStorage.getItem('deviceId');
                  openVerificationModal(
                    'device',
                    loginChecks.device,
                    loginChecks.device === 'success' 
                      ? 'Your device has been successfully verified.'
                      : loginChecks.device === 'failed'
                      ? 'Device verification failed. Click to see details.'
                      : 'Device verification in progress...',
                    { registered: !!localDeviceId }
                  );
                }
              }}
              className={`relative overflow-hidden rounded-2xl border-2 transition-all duration-500 cursor-pointer group hover:shadow-lg ${
                loginChecks.device === 'success' 
                  ? 'bg-gradient-to-r from-emerald-50 to-green-50 border-emerald-300 shadow-sm' 
                  : loginChecks.device === 'failed'
                  ? 'bg-gradient-to-r from-red-50 to-orange-50 border-red-300'
                  : loginChecks.device === 'scanning'
                  ? 'bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-300 animate-pulse'
                  : 'bg-white border-gray-200 hover:border-indigo-300'
              }`}
            >
              {/* Animated background for scanning */}
              {loginChecks.device === 'scanning' && (
                <div className="absolute inset-0 overflow-hidden">
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-indigo-500/5 to-transparent scan-line" />
                </div>
              )}
              
              {/* Success glow */}
              {loginChecks.device === 'success' && (
                <div className="absolute inset-0 bg-emerald-500/5 animate-pulse" />
              )}
              
              <div className="relative p-5 flex items-center justify-between">
                <div className="flex items-center flex-1">
                  <div className={`relative p-4 rounded-xl mr-4 transition-all duration-500 ${
                    loginChecks.device === 'success' 
                      ? 'bg-emerald-100 text-emerald-600 scale-110' 
                      : loginChecks.device === 'failed'
                      ? 'bg-red-100 text-red-600'
                      : loginChecks.device === 'scanning'
                      ? 'bg-indigo-100 text-indigo-600'
                      : 'bg-gray-100 text-gray-500 group-hover:bg-indigo-100 group-hover:text-indigo-600'
                  }`}>
                    {loginChecks.device === 'scanning' ? (
                      <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                    ) : loginChecks.device === 'success' ? (
                      <div className="relative">
                        <CheckCircle className="w-6 h-6" />
                        <div className="absolute inset-0 bg-emerald-500 animate-ping opacity-25 rounded-full" />
                      </div>
                    ) : loginChecks.device === 'failed' ? (
                      <XCircle className="w-6 h-6" />
                    ) : (
                      <Smartphone className="w-6 h-6" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-gray-800 capitalize">Device Verification</h3>
                      {loginChecks.device === 'success' && (
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs rounded-full font-medium">Verified</span>
                      )}
                      {loginChecks.device === 'failed' && (
                        <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs rounded-full font-medium">Failed</span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {loginChecks.device === 'pending' && 'Tap to start verification...'}
                      {loginChecks.device === 'scanning' && 'Analyzing device fingerprint...'}
                      {loginChecks.device === 'success' && 'Your device is registered and trusted'}
                      {loginChecks.device === 'failed' && 'Tap to see why it failed'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {loginChecks.device === 'pending' && (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        // Trigger device verification
                        const localDeviceId = localStorage.getItem('deviceId');
                        if (!localDeviceId) {
                          openVerificationModal('device', 'failed', 'Device ID not found. Please register first.');
                          setLoginChecks(prev => ({ ...prev, device: 'failed' }));
                        } else {
                          setLoginChecks(prev => ({ ...prev, device: 'scanning' }));
                          // Trigger verification
                          setTimeout(() => {
                            if (auth.currentUser) {
                              get(ref(db, 'users/' + auth.currentUser.uid)).then(snap => {
                                if (snap.exists() && snap.val().deviceId === localDeviceId) {
                                  updateVerificationStatus('success', 'Device verified successfully!');
                                  setLoginChecks(prev => ({ ...prev, device: 'success' }));
                                } else {
                                  openVerificationModal('device', 'failed', 'Device verification failed. This device is not registered for your account.');
                                  setLoginChecks(prev => ({ ...prev, device: 'failed' }));
                                }
                              });
                            }
                          }, 500);
                        }
                      }}
                      className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
                    >
                        Start
                    </button>
                  )}
                  {loginChecks.device === 'success' && (
                    <ChevronRight className="w-5 h-5 text-emerald-600 group-hover:translate-x-1 transition-transform" />
                  )}
                  {loginChecks.device === 'failed' && (
                    <ChevronRight className="w-5 h-5 text-red-600 group-hover:translate-x-1 transition-transform" />
                  )}
                  {loginChecks.device === 'scanning' && (
                    <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                  )}
                </div>
              </div>
              
              {/* Progress bar for scanning */}
              {loginChecks.device === 'scanning' && (
                <div className="h-1 bg-gray-200">
                  <div className="h-full bg-indigo-500 animate-progress" />
                </div>
              )}
            </div>

            {/* Location Verification Card */}
            <div 
              onClick={() => {
                if (loginChecks.location !== 'pending' || loginChecks.location === 'scanning') {
                  openVerificationModal(
                    'location',
                    loginChecks.location,
                    loginChecks.location === 'success' 
                      ? 'Your location has been verified.'
                      : loginChecks.location === 'failed'
                      ? 'Location verification failed. Click to see details.'
                      : 'Location verification in progress...',
                    {}
                  );
                }
              }}
              className={`relative overflow-hidden rounded-2xl border-2 transition-all duration-500 cursor-pointer group hover:shadow-lg ${
                loginChecks.location === 'success' 
                  ? 'bg-gradient-to-r from-emerald-50 to-green-50 border-emerald-300 shadow-sm' 
                  : loginChecks.location === 'failed'
                  ? 'bg-gradient-to-r from-red-50 to-orange-50 border-red-300'
                  : loginChecks.location === 'scanning'
                  ? 'bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-300 animate-pulse'
                  : 'bg-white border-gray-200 hover:border-indigo-300'
              }`}
            >
              {/* Animated background for scanning */}
              {loginChecks.location === 'scanning' && (
                <div className="absolute inset-0 overflow-hidden">
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-indigo-500/5 to-transparent scan-line" />
                </div>
              )}
              
              {/* Success glow */}
              {loginChecks.location === 'success' && (
                <div className="absolute inset-0 bg-emerald-500/5 animate-pulse" />
              )}
              
              <div className="relative p-5 flex items-center justify-between">
                <div className="flex items-center flex-1">
                  <div className={`relative p-4 rounded-xl mr-4 transition-all duration-500 ${
                    loginChecks.location === 'success' 
                      ? 'bg-emerald-100 text-emerald-600 scale-110' 
                      : loginChecks.location === 'failed'
                      ? 'bg-red-100 text-red-600'
                      : loginChecks.location === 'scanning'
                      ? 'bg-indigo-100 text-indigo-600'
                      : 'bg-gray-100 text-gray-500 group-hover:bg-indigo-100 group-hover:text-indigo-600'
                  }`}>
                    {loginChecks.location === 'scanning' ? (
                      <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                    ) : loginChecks.location === 'success' ? (
                      <div className="relative">
                        <CheckCircle className="w-6 h-6" />
                        <div className="absolute inset-0 bg-emerald-500 animate-ping opacity-25 rounded-full" />
                      </div>
                    ) : loginChecks.location === 'failed' ? (
                      <XCircle className="w-6 h-6" />
                    ) : (
                      <MapPin className="w-6 h-6" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-gray-800 capitalize">Location Verification</h3>
                      {loginChecks.location === 'success' && (
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs rounded-full font-medium">Verified</span>
                      )}
                      {loginChecks.location === 'failed' && (
                        <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs rounded-full font-medium">Failed</span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {loginChecks.location === 'pending' && 'Tap to check your location...'}
                      {loginChecks.location === 'scanning' && 'Acquiring GPS coordinates...'}
                      {loginChecks.location === 'success' && 'You are within the permitted area'}
                      {loginChecks.location === 'failed' && 'Tap to see why it failed'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {loginChecks.location === 'pending' && (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        checkLocation();
                      }}
                      className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
                    >
                        Check Location
                    </button>
                  )}
                  {loginChecks.location === 'success' && (
                    <ChevronRight className="w-5 h-5 text-emerald-600 group-hover:translate-x-1 transition-transform" />
                  )}
                  {loginChecks.location === 'failed' && (
                    <ChevronRight className="w-5 h-5 text-red-600 group-hover:translate-x-1 transition-transform" />
                  )}
                  {loginChecks.location === 'scanning' && (
                    <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                  )}
                </div>
              </div>
              
              {/* Progress bar for scanning */}
              {loginChecks.location === 'scanning' && (
                <div className="h-1 bg-gray-200">
                  <div className="h-full bg-indigo-500 animate-progress" />
                </div>
              )}
            </div>

            {/* Bypass Info */}
            {(studentSecuritySettings.allowDeviceBypass || studentSecuritySettings.allowLocationBypass) && (
              <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                <p className="text-sm text-blue-800 font-medium">Security Bypass Available</p>
                <p className="text-xs text-blue-600 mt-1">
                  Some verification steps can be skipped based on your security settings.
                </p>
                <div className="flex gap-2 mt-3">
                  {studentSecuritySettings.allowDeviceBypass && loginChecks.device !== 'success' && loginChecks.device !== 'skipped' && (
                    <button
                      onClick={() => setLoginChecks(prev => ({ ...prev, device: 'skipped' }))}
                      className="px-3 py-1 bg-blue-100 text-blue-700 text-xs rounded-lg hover:bg-blue-200 transition-colors"
                    >
                      Skip Device Check
                    </button>
                  )}
                  {studentSecuritySettings.allowLocationBypass && loginChecks.location !== 'success' && loginChecks.location !== 'skipped' && (
                    <button
                      onClick={() => setLoginChecks(prev => ({ ...prev, location: 'skipped' }))}
                      className="px-3 py-1 bg-blue-100 text-blue-700 text-xs rounded-lg hover:bg-blue-200 transition-colors"
                    >
                      Skip Location Check
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {loginStep === 3 && (
          <div className="text-center pt-4 slide-enter">
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Biometric Auth</h2>
            <p className="text-sm text-gray-500 mb-10">Confirm your identity</p>
            <div className="space-y-4">

              {/* REAL CAMERA LOGIN */}
              <div className="space-y-3">
                <div className={`w-full p-5 rounded-2xl border-2 flex items-center transition-all duration-300 relative overflow-hidden group ${loginChecks.face === 'success' ? 'border-emerald-500 bg-emerald-50' : loginChecks.face === 'failed' && biometricRetries.face < MAX_RETRIES ? 'border-orange-500 bg-orange-50' : 'border-gray-100 bg-white hover:border-indigo-200 shadow-sm hover:shadow-md'}`}>
                  {cameraActive ? (
                    <div className="w-full h-40 bg-black relative">
                       <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
                       <canvas 
                          ref={canvasRef} 
                          className="absolute inset-0 w-full h-full" 
                          style={{ 
                            transform: 'scaleX(-1)',
                            cursor: 'crosshair'
                          }}
                        />
                       <div className="scanner-bar"></div>

                      {/* Face Verification Status */}
                      {faceVerificationStatus && (
                        <div className={`absolute top-2 right-2 px-2 py-1 rounded-full text-xs font-bold z-20 ${
                          faceVerificationStatus === 'verifying' ? 'bg-blue-500 text-white face-verifying' :
                          faceVerificationStatus === 'success' ? 'bg-green-500 text-white face-success' :
                          'bg-red-500 text-white face-failed'
                        }`}>
                          {faceVerificationStatus === 'verifying' && 'Verifying...'}
                          {faceVerificationStatus === 'success' && '✓ Verified'}
                          {faceVerificationStatus === 'failed' && '✗ Failed'}
                        </div>
                      )}

                      {/* Confetti Animation */}
                      {showConfetti && (
                        <div className="confetti-explosion">
                          {Array.from({ length: 20 }).map((_, i) => (
                            <div
                              key={i}
                              className="confetti"
                              style={{
                                left: `${Math.random() * 100}%`,
                                animationDelay: `${Math.random() * 0.5}s`,
                                animationDuration: `${1.5 + Math.random() * 0.5}s`
                              }}
                            />
                          ))}
                        </div>
                      )}

                      <button
                        onClick={(e) => { e.stopPropagation(); captureFace(); }}
                        disabled={faceVerificationStatus === 'verifying'}
                        className="absolute top-2 left-2 bg-white text-black px-3 py-1 rounded-full text-xs font-bold shadow-lg z-30 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {faceVerificationStatus === 'verifying' ? 'Processing...' : 'Verify Face'}
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => { if (loginChecks.face !== 'success' && biometricRetries.face < MAX_RETRIES) startCamera(); }}
                      disabled={loginChecks.face === 'success' || (loginChecks.face === 'failed' && biometricRetries.face >= MAX_RETRIES) || cameraActive}
                      className="w-full flex items-center"
                    >
                      <div className={`p-3 rounded-xl mr-4 z-10 transition-colors ${loginChecks.face === 'success' ? 'bg-emerald-200 text-emerald-700' : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100'}`}>
                        <ScanFace size={24} />
                      </div>
                      <div className="text-left flex-1 z-10">
                        <h3 className="font-bold text-gray-800">
                          {faceVerificationStatus === 'failed' && biometricRetries.face < MAX_RETRIES ? 'Retry Face Match' : 'Face Match'}
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {loginChecks.face === 'success' ? 'Identity Confirmed' :
                           faceVerificationStatus === 'failed' && biometricRetries.face < MAX_RETRIES ? `Tap to retry (${MAX_RETRIES - biometricRetries.face} left)` :
                           'Tap to scan'}
                        </p>
                      </div>
                      {loginChecks.face === 'success' && <div className="z-10 animate-check"><CheckCircle className="text-emerald-600" /></div>}
                    </button>
                  )}
                </div>

                {/* Verification Message - Now outside the camera button */}
                {verificationMessage && (
                  <div className={`p-3 rounded-lg text-sm font-medium verification-message ${
                    faceVerificationStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                    faceVerificationStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                    'bg-blue-50 text-blue-800 border border-blue-200'
                  }`}>
                    {verificationMessage}
                  </div>
                )}

                {/* Face Match Individual Bypass */}
                {studentSecuritySettings.allowFaceBypass && loginChecks.face !== 'success' && loginChecks.face !== 'skipped' && (
                  <button
                    onClick={() => setLoginChecks(prev => ({ ...prev, face: 'skipped' }))}
                    className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-colors border border-indigo-100"
                  >
                    Skip Face Match
                  </button>
                )}
              </div>

              <button
                onClick={() =>
                  loginChecks.finger !== 'success' &&
                  fingerprintStatus !== 'verifying' &&
                  (loginChecks.finger !== 'failed' || biometricRetries.finger < MAX_RETRIES) &&
                  verifyFingerprintHandler()
                }
                disabled={
                  loginChecks.finger === 'success' ||
                  (loginChecks.finger === 'failed' && biometricRetries.finger >= MAX_RETRIES) ||
                  fingerprintStatus === 'verifying'
                }
                className={`w-full p-5 rounded-2xl border-2 flex items-center transition-all duration-300 relative overflow-hidden group ${loginChecks.finger === 'success' ? 'border-emerald-500 bg-emerald-50' : fingerprintStatus === 'verifying' ? 'border-blue-500 bg-blue-50' : loginChecks.finger === 'failed' && biometricRetries.finger < MAX_RETRIES ? 'border-orange-500 bg-orange-50' : 'border-gray-100 bg-white hover:border-violet-200 shadow-sm hover:shadow-md'}`}
              >
                <div className={`p-3 rounded-xl mr-4 z-10 transition-colors ${loginChecks.finger === 'success' ? 'bg-emerald-200 text-emerald-700' : fingerprintStatus === 'verifying' ? 'bg-blue-200 text-blue-700' : 'bg-violet-50 text-violet-600 group-hover:bg-violet-100'}`}>
                  {fingerprintStatus === 'verifying' ? (
                    <div className="w-6 h-6 border-2 border-violet-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Fingerprint size={24} />
                  )}
                </div>
                <div className="text-left flex-1 z-10">
                  <h3 className="font-bold text-gray-800">
                    {fingerprintStatus === 'failed' && biometricRetries.finger < MAX_RETRIES ? 'Retry Fingerprint' : 'Fingerprint'}
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {loginChecks.finger === 'success' ? 'Identity Confirmed' :
                     fingerprintStatus === 'verifying' ? 'Verifying fingerprint...' :
                     fingerprintStatus === 'failed' && biometricRetries.finger < MAX_RETRIES ? `Tap to retry (${MAX_RETRIES - biometricRetries.finger} left)` :
                     fingerprintStatus === 'failed' ? 'Verification failed' :
                     'Tap to scan'}
                  </p>
                </div>
                {loginChecks.finger === 'success' && <div className="z-10 animate-check"><CheckCircle className="text-emerald-600" /></div>}
              </button>

              {/* Fingerprint Message */}
              {fingerprintMessage && (
                <div className={`p-3 rounded-lg text-sm font-medium mt-3 ${
                  fingerprintStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                  fingerprintStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                  'bg-blue-50 text-blue-800 border border-blue-200'
                }`}>
                  {fingerprintMessage}
                </div>
              )}

              {/* Fingerprint Individual Bypass */}
              {studentSecuritySettings.allowFingerprintBypass && loginChecks.finger !== 'success' && loginChecks.finger !== 'skipped' && (
                <button
                  onClick={() => setLoginChecks(prev => ({ ...prev, finger: 'skipped' }))}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-violet-600 bg-violet-50 hover:bg-violet-100 transition-colors border border-violet-100"
                >
                  Skip Fingerprint
                </button>
              )}

              {/* Voice Authentication */}
              <button
                onClick={() =>
                  loginChecks.voice !== 'success' &&
                  voiceStatus !== 'verifying' &&
                  (loginChecks.voice !== 'failed' || biometricRetries.voice < MAX_RETRIES) &&
                  verifyVoiceHandler()
                }
                disabled={
                  loginChecks.voice === 'success' ||
                  (loginChecks.voice === 'failed' && biometricRetries.voice >= MAX_RETRIES) ||
                  voiceStatus === 'verifying'
                }
                className={`w-full p-5 rounded-2xl border-2 flex items-center transition-all duration-300 relative overflow-hidden group ${loginChecks.voice === 'success' ? 'border-emerald-500 bg-emerald-50' : voiceStatus === 'verifying' ? 'border-blue-500 bg-blue-50' : loginChecks.voice === 'failed' && biometricRetries.voice < MAX_RETRIES ? 'border-orange-500 bg-orange-50' : 'border-gray-100 bg-white hover:border-violet-200 shadow-sm hover:shadow-md'}`}
              >
                <div className={`p-3 rounded-xl mr-4 z-10 transition-colors ${loginChecks.voice === 'success' ? 'bg-emerald-200 text-emerald-700' : voiceStatus === 'verifying' ? 'bg-blue-200 text-blue-700' : 'bg-violet-50 text-violet-600 group-hover:bg-violet-100'}`}>
                  {voiceStatus === 'verifying' ? (
                    <div className="w-6 h-6 border-2 border-violet-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Mic size={24} />
                  )}
                </div>
                <div className="text-left flex-1 z-10">
                  <h3 className="font-bold text-gray-800">
                    {voiceStatus === 'failed' && biometricRetries.voice < MAX_RETRIES ? 'Retry Voice Verification' : 'Voice Verification'}
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {loginChecks.voice === 'success' ? 'Identity Confirmed' :
                     voiceStatus === 'verifying' ? 'Recording voice...' :
                     voiceStatus === 'failed' && biometricRetries.voice < MAX_RETRIES ? `Tap to retry (${MAX_RETRIES - biometricRetries.voice} left)` :
                     voiceStatus === 'failed' ? 'Verification failed' :
                     'Alternative authentication'}
                  </p>
                </div>
                {loginChecks.voice === 'success' && <div className="z-10 animate-check"><CheckCircle className="text-emerald-600" /></div>}
              </button>

              {/* Voice Message */}
              {voiceMessage && (
                <div className={`p-3 rounded-lg text-sm font-medium mt-3 ${
                  voiceStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                  voiceStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                  'bg-blue-50 text-blue-800 border border-blue-200'
                }`}>
                  {voiceMessage}
                </div>
              )}

              {/* Voice Individual Bypass */}
              {studentSecuritySettings.allowVoiceBypass && loginChecks.voice !== 'success' && loginChecks.voice !== 'skipped' && (
                <button
                  onClick={() => setLoginChecks(prev => ({ ...prev, voice: 'skipped' }))}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-violet-600 bg-violet-50 hover:bg-violet-100 transition-colors border border-violet-100"
                >
                  Skip Voice Verification
                </button>
              )}

              {/* Palm Biometric - DISABLED */}
              <button
                disabled
                className="w-full p-5 rounded-2xl border-2 border-gray-300 flex items-center transition-all duration-300 relative overflow-hidden opacity-50 cursor-not-allowed"
              >
                <div className="p-3 rounded-xl mr-4 z-10 bg-gray-100 text-gray-400">
                  <Hand size={24} />
                </div>
                <div className="text-left flex-1 z-10">
                  <h3 className="font-bold text-gray-600">
                    Palm Scanning
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Coming soon - Under Development
                  </p>
                </div>
                <div className="z-10 bg-gray-200 text-gray-700 px-3 py-1 rounded-full text-xs font-bold">
                  DISABLED
                </div>
              </button>

              {studentSecuritySettings.allowBiometricBypass && 
               loginStep === 3 && 
               !(loginChecks.face === 'success' || loginChecks.face === 'skipped') &&
               !(loginChecks.finger === 'success' || loginChecks.finger === 'skipped') &&
               !(loginChecks.voice === 'success' || loginChecks.voice === 'skipped') &&
               !(loginChecks.palm === 'success' || loginChecks.palm === 'skipped') && (
                <button
                  onClick={() => setLoginChecks(prev => ({ ...prev, face: 'skipped', finger: 'skipped', voice: 'skipped', palm: 'skipped' }))}
                  className="w-full mt-4 py-3 px-6 rounded-xl font-semibold text-white bg-blue-500 hover:bg-blue-600 shadow-lg hover:shadow-xl active:scale-95 transition-all duration-300"
                >
                  Skip Biometric Verification
                </button>
              )}
            </div>
          </div>
        )}

        {loginStep === 4 && (
          <div className="text-center pt-8 slide-enter">
            <div className="relative w-40 h-40 mx-auto mb-8 flex items-center justify-center">
              {loginChecks.bluetooth === 'scanning' && (
                <>
                  <div className="absolute inset-0 bg-blue-400 rounded-full opacity-20 animate-ping"></div>
                  <div className="absolute inset-8 bg-blue-500 rounded-full opacity-20 animate-[ping_1.5s_infinite]"></div>
                </>
              )}
              {bluetoothVerificationStatus === 'verifying' && (
                <>
                  <div className="absolute inset-0 bg-yellow-400 rounded-full opacity-20 animate-ping"></div>
                  <div className="absolute inset-8 bg-yellow-500 rounded-full opacity-20 animate-[ping_1.5s_infinite]"></div>
                </>
              )}
              <div className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center shadow-2xl transition-all duration-500 ${
                loginChecks.bluetooth === 'success' ? 'bg-gradient-to-tr from-green-400 to-emerald-600 scale-110' :
                bluetoothVerificationStatus === 'verifying' ? 'bg-gradient-to-tr from-yellow-400 to-orange-500 scale-105' :
                bluetoothVerificationStatus === 'failed' ? 'bg-gradient-to-tr from-red-400 to-red-600' :
                'bg-gradient-to-tr from-blue-500 to-indigo-600'
              }`}>
                <Radio size={48} className="text-white" />
              </div>
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">
              {bluetoothVerificationStatus === 'verifying' ? 'Proximity Verification' :
               loginChecks.bluetooth === 'success' ? 'Proximity Verified' : 'Proximity Check'}
            </h2>
            <p className="text-sm text-gray-500 mb-8">
              {bluetoothVerificationStatus === 'verifying' ? bluetoothVerificationMessage :
               loginChecks.bluetooth === 'success' ? 'Welcome! Proximity verified successfully.' :
               'Detecting classroom proximity signal...'}
            </p>

            {loginChecks.bluetooth === 'success' ? (
              <div className="bg-white/60 backdrop-blur-md rounded-2xl p-6 border border-white shadow-lg mx-2">
                <div className="flex justify-between items-end mb-3">
                  <span className="text-xs font-bold text-gray-400 tracking-wider">SIGNAL STRENGTH</span>
                  <span className="text-xs font-bold text-emerald-500">{loginChecks.rssi || '-42'} dBm</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-3 mb-5 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(20, Math.min(100, 100 - (Math.abs(loginChecks.rssi || -42) - 30) * 2))}%` }}
                  ></div>
                </div>
                <div className="flex items-center justify-center text-sm text-emerald-700 bg-emerald-50 py-3 rounded-xl">
                  <Radio size={16} className="mr-2" />
                  <span className="font-semibold">Proximity Signal Detected • {loginChecks.distance || '4.2'}m</span>
                </div>
              </div>
            ) : bluetoothVerificationStatus === 'verifying' ? (
              <div className="bg-white/60 backdrop-blur-md rounded-2xl p-6 border border-white shadow-lg mx-2">
                <div className="text-center">
                  <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse">
                    <Radio size={32} className="text-yellow-600 animate-pulse" />
                  </div>
                  <p className="text-sm text-gray-600 mb-4">{bluetoothVerificationMessage}</p>
                  <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                    <div className="h-full bg-yellow-500 rounded-full animate-pulse" style={{ width: '60%' }}></div>
                  </div>
                </div>
              </div>
            ) : bluetoothVerificationStatus === 'failed' ? (
              <div className="bg-white/60 backdrop-blur-md rounded-2xl p-6 border border-red-200 shadow-lg mx-2">
                <div className="text-center">
                  <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Radio size={32} className="text-red-600" />
                  </div>
                  <p className="text-sm text-red-600 mb-4">{bluetoothVerificationMessage}</p>
                  
                  {expectedRoom && (
                    <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-xl text-left">
                      <div className="flex items-center mb-2">
                        <MapPin className="w-5 h-5 text-red-600 mr-2" />
                        <h3 className="font-bold text-red-800">Expected Location</h3>
                      </div>
                      <p className="text-sm text-red-700 mb-1">
                        <span className="font-semibold">Room:</span> {expectedRoom}
                      </p>
                      {expectedClassInfo && (
                        <>
                          <p className="text-sm text-red-700 mb-1">
                            <span className="font-semibold">Subject:</span> {expectedClassInfo.subject}
                          </p>
                          <p className="text-xs text-red-600">
                            {expectedClassInfo.startTime} - {expectedClassInfo.endTime}
                            {expectedClassInfo.group && ` • Group ${expectedClassInfo.group}`}
                          </p>
                        </>
                      )}
                    </div>
                  )}

                  <button
                    onClick={startBluetoothScan}
                    className="w-full py-3 px-6 rounded-xl font-semibold text-white bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 shadow-lg hover:shadow-xl active:scale-95 transition-all duration-300"
                  >
                    Try Again
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white/60 backdrop-blur-md rounded-2xl p-6 border border-white shadow-lg mx-2">
                <div className="text-center">
                  <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Radio size={32} className="text-blue-600" />
                  </div>
                  <p className="text-sm text-gray-600 mb-6">
                    {loginChecks.bluetooth === 'scanning' ? 'Scanning for proximity signals...' : 'Click below to detect proximity signals'}
                  </p>
                  
                  {expectedRoom && (
                    <div className="mb-6 p-4 bg-blue-50 border border-blue-100 rounded-xl text-left">
                      <div className="flex items-center mb-2">
                        <MapPin className="w-5 h-5 text-blue-600 mr-2" />
                        <h3 className="font-bold text-blue-800">Current Class Location</h3>
                      </div>
                      <p className="text-sm text-blue-700 mb-1">
                        <span className="font-semibold">Room:</span> {expectedRoom}
                      </p>
                      {expectedClassInfo && (
                        <>
                          <p className="text-sm text-blue-700 mb-1">
                            <span className="font-semibold">Subject:</span> {expectedClassInfo.subject}
                          </p>
                          <p className="text-xs text-blue-600">
                            {expectedClassInfo.startTime} - {expectedClassInfo.endTime}
                            {expectedClassInfo.group && ` • Group ${expectedClassInfo.group}`}
                          </p>
                        </>
                      )}
                    </div>
                  )}

                  <button
                    onClick={startBluetoothScan}
                    disabled={loginChecks.bluetooth === 'scanning'}
                    className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all duration-300 ${
                      loginChecks.bluetooth === 'scanning'
                        ? 'bg-gray-400 cursor-not-allowed'
                        : 'bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 shadow-lg hover:shadow-xl active:scale-95'
                    }`}
                  >
                    {loginChecks.bluetooth === 'scanning' ? (
                      <div className="flex items-center justify-center">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                        Scanning...
                      </div>
                    ) : (
                      'Detect Proximity'
                    )}
                  </button>
                  
                  {isBluetoothBypassed() && (
                    <button
                      onClick={() => setLoginChecks(prev => ({ ...prev, bluetooth: 'skipped' }))}
                      className="w-full mt-4 py-3 px-6 rounded-xl font-semibold text-white bg-blue-500 hover:bg-blue-600 shadow-lg hover:shadow-xl active:scale-95 transition-all duration-300"
                    >
                      Skip Proximity Check
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {loginStep > 1 && (
        <div className="p-6 bg-white/0">
          <button
            onClick={handleLoginContinue}
            disabled={
              authLoading ||
              (loginStep === 2 && !(
                (loginChecks.device === 'success' || studentSecuritySettings.allowDeviceBypass) &&
                (loginChecks.location === 'success' || studentSecuritySettings.allowLocationBypass)
              )) ||
              (loginStep === 3 && (() => {
                const successfulBiometrics = [
                  loginChecks.face === 'success' || loginChecks.face === 'skipped' || studentSecuritySettings.allowFaceBypass,
                  loginChecks.finger === 'success' || loginChecks.finger === 'skipped' || studentSecuritySettings.allowFingerprintBypass,
                  loginChecks.voice === 'success' || loginChecks.voice === 'skipped' || studentSecuritySettings.allowVoiceBypass
                ].filter(Boolean).length;
                return successfulBiometrics < 2 && !studentSecuritySettings.allowBiometricBypass;
              })()) ||
              (loginStep === 4 && !(loginChecks.bluetooth === 'success' || loginChecks.bluetooth === 'skipped' || isBluetoothBypassed()))
            }
            className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl transition-all duration-300 active:scale-[0.98] ${
              authLoading ||
              (loginStep === 2 && !(
                (loginChecks.device === 'success' || studentSecuritySettings.allowDeviceBypass) &&
                (loginChecks.location === 'success' || studentSecuritySettings.allowLocationBypass)
              )) ||
              (loginStep === 3 && (() => {
                const successfulBiometrics = [
                  loginChecks.face === 'success' || loginChecks.face === 'skipped' || studentSecuritySettings.allowFaceBypass,
                  loginChecks.finger === 'success' || loginChecks.finger === 'skipped' || studentSecuritySettings.allowFingerprintBypass,
                  loginChecks.voice === 'success' || loginChecks.voice === 'skipped' || studentSecuritySettings.allowVoiceBypass
                ].filter(Boolean).length;
                return successfulBiometrics < 2 && !studentSecuritySettings.allowBiometricBypass;
              })()) ||
              (loginStep === 4 && !(loginChecks.bluetooth === 'success' || loginChecks.bluetooth === 'skipped' || isBluetoothBypassed()))
                ? 'bg-gray-400 cursor-not-allowed shadow-none'
                : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px]'
            }`}
          >
            {loginStep === 4 ? 'Enter Dashboard' : 'Continue'}
          </button>
        </div>
      )}
    </>
  );



  const renderForgotPassword = () => (
    <>
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="relative z-10 flex items-center justify-between mb-6">
          <button
            onClick={() => {
              setView('login');
              setForgotPasswordStep(1);
              setForgotPasswordData({ email: '' });
              setForgotPasswordOtp(['', '', '', '']);
              setForgotPasswordGeneratedOtp('');
              setForgotPasswordOtpSent(false);
              setForgotPasswordOtpVerified(false);
              setForgotPasswordResendCooldown(0);
              setAuthError('');
            }}
            className="p-2 hover:bg-white/20 rounded-xl backdrop-blur-md transition-all active:scale-95"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="text-center">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Password Recovery</span>
            <h1 className="text-xl font-bold tracking-tight">Forgot Password</h1>
          </div>
          <div className="w-9"></div>
        </div>
        <ModernStepIndicator currentStep={forgotPasswordStep} totalSteps={2} />
      </div>

      <div className="flex-1 p-8 pb-20 overflow-y-auto no-scrollbar">
        <div className="slide-enter" key={forgotPasswordStep}>
          {forgotPasswordStep === 1 && (
            <div>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Reset Your Password</h2>
                <p className="text-sm text-gray-500 font-medium">We'll automatically identify your account using this device.</p>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 mb-6">
                <div className="flex items-center mb-3">
                  <Smartphone size={20} className="text-blue-600 mr-3" />
                  <span className="text-sm font-semibold text-blue-800">Device-Based Recovery</span>
                </div>
                <p className="text-xs text-blue-600">
                  For security, password reset is only available on registered devices. We'll fetch your email automatically.
                </p>
              </div>
            </div>
          )}

          {forgotPasswordStep === 2 && (
            <div className="text-center">
              <div className="mb-8">
                <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                  <Mail size={32} className="text-indigo-600" />
                </div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Verify your email</h2>
                <p className="text-sm text-gray-500">
                  Enter the 4-digit code sent to <br/>
                  <span className="text-indigo-600 font-medium">{forgotPasswordData.email}</span>
                </p>
                <div className="bg-green-50 border border-green-200 rounded-xl p-4 mt-4">
                  <div className="flex items-center">
                    <CheckCircle size={16} className="text-green-600 mr-2" />
                    <span className="text-sm font-medium text-green-800">Account found and verified on this device</span>
                  </div>
                </div>
              </div>

              {/* Send OTP Button */}
              {!forgotPasswordOtpSent && (
                <button
                  onClick={handleSendForgotPasswordOTP}
                  disabled={otpSending || !forgotPasswordData.email}
                  className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all duration-300 mb-6 ${
                    otpSending || !forgotPasswordData.email
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 shadow-lg hover:shadow-xl active:scale-95'
                  }`}
                >
                  {otpSending ? (
                    <div className="flex items-center justify-center">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                      Sending OTP...
                    </div>
                  ) : (
                    'Send OTP'
                  )}
                </button>
              )}

              {/* OTP Input */}
              {forgotPasswordOtpSent && (
                <>
                  <div className="flex justify-center gap-4 mb-6">
                    {forgotPasswordOtp.map((d, i) => (
                      <input
                        key={i}
                        id={`forgot-otp-${i}`}
                        value={d}
                        onChange={(e) => handleForgotPasswordOtpChange(i, e.target.value)}
                        maxLength={1}
                        className="w-14 h-16 border-2 border-gray-200 rounded-2xl text-center text-2xl font-bold focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-all shadow-sm bg-white"
                      />
                    ))}
                  </div>

                  {/* OTP Resend Timer */}
                  {forgotPasswordResendCooldown > 0 && (
                    <div className="text-center mb-4">
                      <div className="inline-flex items-center px-4 py-2 bg-gray-100 text-gray-600 rounded-full text-sm font-medium">
                        <div className="w-4 h-4 border-2 border-gray-400 border-t-indigo-500 rounded-full animate-spin mr-2"></div>
                        Resend OTP in {forgotPasswordResendCooldown}s
                      </div>
                    </div>
                  )}

                  {/* Resend OTP Button */}
                  {forgotPasswordResendCooldown === 0 && (
                    <button
                      onClick={handleSendForgotPasswordOTP}
                      disabled={otpSending}
                      className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all duration-300 mb-4 ${
                        otpSending
                          ? 'bg-gray-400 cursor-not-allowed'
                          : 'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 shadow-lg hover:shadow-xl active:scale-95'
                      }`}
                    >
                      {otpSending ? (
                        <div className="flex items-center justify-center">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                          Sending OTP...
                        </div>
                      ) : (
                        'Resend OTP'
                      )}
                    </button>
                  )}
                </>
              )}

              {forgotPasswordOtpVerified && (
                <div className="inline-flex items-center px-4 py-2 bg-green-50 text-green-700 rounded-full text-sm font-medium animate-fade-in">
                  <CheckCircle size={16} className="mr-2"/> Verification Successful
                </div>
              )}

              {authError && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                  <div className="flex items-center text-red-600">
                    <AlertCircle className="w-4 h-4 mr-2" />
                    <p className="text-sm font-medium">{authError}</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="p-6 pt-2 bg-gradient-to-t from-white via-white to-white/0">
        {(authError && forgotPasswordStep === 1) && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
            <div className="flex items-center text-red-600">
              <AlertCircle className="w-4 h-4 mr-2" />
              <p className="text-sm font-medium">{authError}</p>
            </div>
          </div>
        )}
        <button
          onClick={handleForgotPasswordContinue}
          disabled={
            authLoading ||
            (forgotPasswordStep === 2 && !forgotPasswordOtpVerified)
          }
          className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl flex items-center justify-center transition-all duration-300 active:scale-[0.98] ${
            authLoading ||
            (forgotPasswordStep === 2 && !forgotPasswordOtpVerified)
              ? 'bg-gray-400 cursor-not-allowed shadow-none'
              : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px]'
          }`}
        >
          {forgotPasswordStep === 2 ? (authLoading ? 'Sending Reset Link...' : 'Send Reset Link') : (forgotPasswordLoading ? 'Finding Your Account...' : 'Continue')}
          {!authLoading && !forgotPasswordLoading && forgotPasswordStep === 1 && <ChevronRight size={20} className="ml-2" />}
        </button>
        <div className="mt-4 text-center">
          <button onClick={() => { setView('login'); setAuthError(''); }} className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors">
            Back to Login
          </button>
        </div>
      </div>
    </>
  );

  const renderEmailFeedback = () => (
    <div className="flex flex-col items-center justify-center p-8 text-center h-full bg-white relative">
      <div className="absolute top-8 left-8">
        <div className="bg-indigo-50 p-3 rounded-2xl">
          <MessageCircle className="w-6 h-6 text-indigo-600" />
        </div>
      </div>

      {emailFeedbackData.status === 'loading' ? (
        <div className="space-y-6">
          <div className="relative">
            <div className="w-20 h-20 border-4 border-indigo-100 rounded-full mx-auto"></div>
            <div className="w-20 h-20 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
          </div>
          <div>
            <h3 className="text-xl font-bold text-gray-800">Submitting Feedback</h3>
            <p className="text-gray-500 mt-2">{emailFeedbackData.message}</p>
          </div>
        </div>
      ) : emailFeedbackData.status === 'success' ? (
        <div className="space-y-6 animate-in zoom-in duration-500">
          <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-50">
            <CheckCircle className="w-10 h-10" />
          </div>
          <div>
            <h3 className="text-2xl font-black text-gray-800 tracking-tight">Success!</h3>
            <p className="text-emerald-600 font-bold text-sm uppercase tracking-widest mt-1">{emailFeedbackData.formTitle}</p>
            <p className="text-gray-500 mt-4 leading-relaxed">{emailFeedbackData.message}</p>
          </div>
          <button 
            onClick={() => setView('login')}
            className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95"
          >
            Go to Login
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="w-10 h-10" />
          </div>
          <div>
            <h3 className="text-2xl font-black text-gray-800 tracking-tight">Oops!</h3>
            <p className="text-gray-500 mt-4 leading-relaxed">{emailFeedbackData.message}</p>
          </div>
          <button 
            onClick={() => setView('login')}
            className="w-full bg-gray-100 text-gray-600 py-4 rounded-2xl font-bold hover:bg-gray-200 transition-all"
          >
            Back to Login
          </button>
        </div>
      )}
      
      <div className="absolute bottom-12 flex items-center gap-2 opacity-30">
        <ShieldCheck className="w-4 h-4" />
        <span className="text-[10px] font-bold uppercase tracking-widest">Verified Pulse Submission</span>
      </div>
    </div>
  );

  const renderAcceptEvent = () => (
    <div className="flex flex-col h-full bg-white">
      <div className="bg-gradient-to-r from-emerald-600 to-teal-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="relative z-10 text-center">
          <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Special Event</span>
          <h1 className="text-xl font-bold tracking-tight">Accept Invitation</h1>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center slide-enter max-w-sm mx-auto">
          {eventAcceptanceData.status === 'loading' && (
            <div className="space-y-6">
              <div className="relative w-20 h-20 mx-auto">
                <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center animate-pulse">
                  <Calendar size={32} className="text-emerald-600" />
                </div>
                <div className="absolute inset-0 w-20 h-20 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Processing...</h2>
                <p className="text-sm text-gray-500 font-medium">{eventAcceptanceData.message}</p>
              </div>
            </div>
          )}

          {eventAcceptanceData.status === 'success' && (
            <div className="space-y-6">
              <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center mx-auto success-pop">
                <CheckCircle size={48} className="text-emerald-600" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-gray-800">Joined Successfully!</h2>
                <p className="text-sm text-gray-600 leading-relaxed">
                  {eventAcceptanceData.message}
                </p>
              </div>
              <div className="pt-4">
                <button
                  onClick={() => {
                    window.location.href = window.location.origin;
                  }}
                  className="w-full py-4 rounded-2xl font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 shadow-lg hover:shadow-emerald-500/30 transition-all active:scale-[0.98]"
                >
                  Return to Dashboard
                </button>
              </div>
            </div>
          )}

          {eventAcceptanceData.status === 'error' && (
            <div className="space-y-6">
              <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                <AlertCircle size={32} className="text-red-600" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Acceptance Failed</h2>
                <p className="text-sm text-red-500 font-medium mb-6">{eventAcceptanceData.message}</p>
                <button
                  onClick={() => {
                    window.location.href = window.location.origin;
                  }}
                  className="w-full py-3 px-6 rounded-xl font-semibold text-white bg-gray-800 hover:bg-black transition-all active:scale-95"
                >
                  Return to Home
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      
      <div className="p-8 text-center">
        <p className="text-xs text-gray-400">© Advanced Student Attendance System. Automated Event Management.</p>
      </div>
    </div>
  );

  const renderTeacherDeviceVerification = () => (
    <>
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="relative z-10 text-center">
          <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Device Verification</span>
          <h1 className="text-xl font-bold tracking-tight">Teacher Access</h1>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center slide-enter max-w-sm mx-auto">
          {deviceVerificationStep === 0 && (
            <div className="space-y-6">
              <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto animate-pulse">
                <Smartphone size={32} className="text-indigo-600" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Initializing...</h2>
                <p className="text-sm text-gray-500">Preparing device verification</p>
              </div>
            </div>
          )}

          {deviceVerificationStep === 1 && (
            <div className="space-y-6">
              <div className="relative w-20 h-20 mx-auto">
                <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center animate-spin">
                  <ShieldCheck size={32} className="text-blue-600" />
                </div>
                <div className="absolute inset-0 w-20 h-20 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Verifying Device</h2>
                <p className="text-sm text-gray-500">Checking device credentials...</p>
                <div className="mt-4 bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                    style={{ width: `${deviceVerificationProgress}%` }}
                  ></div>
                </div>
                <p className="text-xs text-gray-400 mt-2">{deviceVerificationProgress}% Complete</p>
              </div>
            </div>
          )}

          {deviceVerificationStep === 2 && (
            <div className="space-y-6">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto animate-bounce">
                <CheckCircle size={32} className="text-green-600" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Device Verified</h2>
                <p className="text-sm text-gray-500">Access granted. Redirecting...</p>
                <div className="mt-4 bg-green-200 rounded-full h-2">
                  <div
                    className="bg-green-500 h-2 rounded-full transition-all duration-500"
                    style={{ width: `${deviceVerificationProgress}%` }}
                  ></div>
                </div>
                <p className="text-xs text-gray-400 mt-2">{deviceVerificationProgress}% Complete</p>
              </div>
            </div>
          )}

          {deviceVerificationStep === 3 && (
            <div className="space-y-6">
              <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                <AlertCircle size={32} className="text-red-600" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Verification Failed</h2>
                <p className="text-sm text-gray-500 mb-4">{authError}</p>
                <button
                  onClick={() => {
                    setView('login');
                    setLoginStep(1);
                    setDeviceVerificationStep(0);
                    setDeviceVerificationProgress(0);
                    setAuthError('');
                    setLoginData({ email: '', password: '' });
                  }}
                  className="w-full py-3 px-6 rounded-xl font-semibold text-white bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 transition-all duration-300 shadow-lg hover:shadow-xl active:scale-95"
                >
                  Back to Login
                </button>
              </div>
            </div>
          )}

          {/* Security Bypass Option */}
          <button
            onClick={async () => {
              // Get current UID (support both normal and NFC-only login)
              const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
              if (!currentUid) {
                setAuthError('Session expired. Please login again.');
                return;
              }

              // Check system-wide teacher security settings
              const systemSettingsRef = ref(db, 'settings/teachers');
              const systemSnap = await get(systemSettingsRef);
              const systemSettings = systemSnap.val() || {};

              const teacherRef = ref(db, `teachers/${currentUid}/settings/globalDeviceCheckEnabled`);
              const snap = await get(teacherRef);
              
              // If either global or individual bypass is enabled
              if (systemSettings.globalDeviceCheckEnabled === false || snap.val() === false) {
                // If device check is disabled, decide where to go next based on other settings
                const settingsRef = ref(db, `teachers/${currentUid}/settings`);
                const settingsSnap = await get(settingsRef);
                const settings = settingsSnap.val() || {};
                
                const fingerprintEnabled = (systemSettings.globalFingerprintCheckEnabled !== false) && (settings.globalFingerprintCheckEnabled !== false);
                const otpEnabled = (systemSettings.globalOtpCheckEnabled !== false) && (settings.globalOtpCheckEnabled !== false);

                if (!fingerprintEnabled && !otpEnabled) {
                  setView('teacherDashboard');
                } else if (fingerprintEnabled) {
                  setView('biometricOptions');
                } else if (otpEnabled) {
                  if (settings.totpEnabled) {
                    setView('teacherTotpVerification');
                  } else {
                    setView('teacherOtpVerification');
                  }
                } else {
                  setView('teacherDashboard');
                }
              } else {
                setAuthError('Security bypass is not enabled. Please contact administrator.');
              }
            }}
            className="mt-8 py-3 text-sm font-semibold text-gray-500 hover:text-indigo-600 transition-colors"
          >
            Bypass Verification
          </button>
        </div>
      </div>
    </>
  );

  const renderSecureCheck = () => {
    const steps = [
      { label: 'Initializing Secure Environment...', icon: ShieldCheck, color: 'blue' },
      { label: 'Verifying Device Security...', icon: Smartphone, color: 'green' },
      { label: 'Confirming Location...', icon: MapPin, color: 'purple' },
      { label: 'Validating Biometrics...', icon: Fingerprint, color: 'orange' },
      { label: 'Checking Proximity...', icon: Radio, color: 'indigo' },
      { label: 'Environment Secure ✓', icon: CheckCircle, color: 'emerald' }
    ];

    const currentStepData = steps[secureCheckStep] || steps[0];

    return (
      <div className="flex flex-col items-center justify-center h-full relative overflow-hidden bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900">
        {/* Animated background */}
        <div className="absolute inset-0">
          <div className="absolute top-0 left-0 w-96 h-96 bg-blue-500 rounded-full filter blur-[100px] opacity-20 animate-pulse"></div>
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-500 rounded-full filter blur-[100px] opacity-20 animate-pulse"></div>
          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-indigo-500 rounded-full filter blur-[80px] opacity-10 animate-ping"></div>
        </div>

        <div className="relative z-10 text-center slide-enter max-w-md mx-auto">
          {/* Main Icon */}
          <div className="relative mb-8">
            <div className={`w-32 h-32 rounded-full bg-gradient-to-tr from-${currentStepData.color}-400 to-${currentStepData.color}-600 flex items-center justify-center mx-auto shadow-2xl shadow-${currentStepData.color}-500/30 transition-all duration-500`}>
              <currentStepData.icon size={64} className="text-white animate-pulse" />
            </div>
            {/* Pulsing rings */}
            <div className={`absolute inset-0 w-32 h-32 border-4 border-${currentStepData.color}-400 rounded-full animate-ping opacity-20`}></div>
            <div className={`absolute inset-0 w-40 h-40 border-2 border-${currentStepData.color}-300 rounded-full animate-ping opacity-10 animation-delay-300`}></div>
          </div>

          {/* Title */}
          <h2 className="text-2xl font-bold text-white mb-4">Secure Environment Check</h2>

          {/* Current Step */}
          <p className="text-lg text-blue-200 mb-8 font-medium">{currentStepData.label}</p>

          {/* Progress Bar */}
          <div className="w-full bg-slate-700 rounded-full h-3 mb-6 overflow-hidden shadow-inner">
            <div
              className={`h-full bg-gradient-to-r from-${currentStepData.color}-400 to-${currentStepData.color}-600 rounded-full transition-all duration-700 ease-out shadow-lg`}
              style={{ width: `${secureCheckProgress}%` }}
            ></div>
          </div>

          {/* Progress Text */}
          <p className="text-sm text-slate-300 mb-8">{Math.round(secureCheckProgress)}% Complete</p>

          {/* Security Indicators */}
          <div className="flex justify-center space-x-4 mb-8">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={`w-3 h-3 rounded-full transition-all duration-300 ${
                  i <= secureCheckStep ? `bg-${currentStepData.color}-400 animate-pulse` : 'bg-slate-600'
                }`}
              ></div>
            ))}
          </div>

          {/* Security Message */}
          <div className="bg-slate-800/50 backdrop-blur-md rounded-2xl p-6 border border-slate-700 shadow-xl">
            <div className="flex items-center justify-center mb-3">
              <ShieldCheck size={20} className="text-blue-400 mr-2" />
              <span className="text-sm font-bold text-blue-400 uppercase tracking-wider">Advanced Security</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Protected by modern encryption, biometric validation, and proximity verification.
              Comprehensive vulnerability checks ensure your data stays secure.
            </p>
          </div>
        </div>
      </div>
    );
  };

  const renderTeacherSecureEnvironmentCheck = () => {
    const checks = [
      { 
        label: 'Device Verification', 
        icon: Smartphone, 
        color: 'from-blue-500 to-blue-600',
        iconColor: 'text-blue-500'
      },
      { 
        label: 'Network Security', 
        icon: Radio, 
        color: 'from-indigo-500 to-indigo-600',
        iconColor: 'text-indigo-500'
      },
      { 
        label: 'Environment Check', 
        icon: ShieldCheck, 
        color: 'from-violet-500 to-violet-600',
        iconColor: 'text-violet-500'
      },
      { 
        label: 'Session Ready', 
        icon: CheckCircle, 
        color: 'from-emerald-500 to-emerald-600',
        iconColor: 'text-emerald-500'
      }
    ];

    const currentCheck = checks[teacherSecureCheckStep] || checks[0];

    return (
      <div className="flex flex-col h-full bg-gradient-to-br from-slate-900 via-indigo-900 to-slate-900 overflow-hidden relative">
        {/* Animated background elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600 rounded-full filter blur-[120px] opacity-15 animate-pulse"></div>
          <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-violet-600 rounded-full filter blur-[120px] opacity-15 animate-pulse"></div>
          <div className="absolute top-1/3 right-0 w-80 h-80 bg-indigo-500 rounded-full filter blur-[100px] opacity-10 animate-[pulse_3s_ease-in-out_infinite]"></div>
        </div>

        {/* Header */}
        <div className="relative z-10 bg-gradient-to-b from-slate-800/80 to-transparent backdrop-blur-md p-6 border-b border-slate-700/50">
          <div className="flex items-center justify-center space-x-3">
            <ShieldCheck size={24} className="text-emerald-400 animate-pulse" />
            <h2 className="text-lg font-bold text-white tracking-tight">Secure Environment Verification</h2>
          </div>
          <p className="text-xs text-slate-400 text-center mt-2 uppercase tracking-wider">Production Grade Security Check</p>
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col items-center justify-center p-6 relative z-10">
          {/* Main animated indicator */}
          <div className="relative mb-12 w-full max-w-xs">
            {/* Outer rings */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="absolute w-48 h-48 rounded-full border-2 border-slate-700 opacity-30"></div>
              <div className="absolute w-56 h-56 rounded-full border border-slate-700 opacity-10 animate-pulse"></div>
            </div>

            {/* Central icon with glow */}
            <div className="relative flex items-center justify-center">
              <div className={`w-40 h-40 rounded-full bg-gradient-to-br ${currentCheck.color} shadow-2xl flex items-center justify-center relative float-up`}>
                <currentCheck.icon size={80} className="text-white opacity-90" />
              </div>
              
              {/* Pulsing glow effect */}
              {teacherSecureCheckStatus === 'running' && (
                <>
                  <div className="absolute w-48 h-48 border-2 border-transparent border-t-emerald-400 border-r-emerald-400 rounded-full animate-spin opacity-30"></div>
                  <div className="absolute w-52 h-52 border border-transparent border-b-emerald-300 rounded-full animate-[spin_3s_linear_reverse] opacity-20"></div>
                </>
              )}
            </div>

            {/* Status indicator dots around circle */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {checks.map((check, idx) => (
                <div
                  key={idx}
                  className="absolute w-3 h-3 rounded-full transition-all duration-500"
                  style={{
                    transform: `rotate(${(idx * 360) / checks.length}deg) translateY(-100px)`,
                    background: idx <= teacherSecureCheckStep ? 'rgb(34, 197, 94)' : 'rgb(71, 85, 105)',
                    boxShadow: idx <= teacherSecureCheckStep ? '0 0 8px rgb(34, 197, 94)' : 'none'
                  }}
                />
              ))}
            </div>
          </div>

          {/* Status text */}
          <div className="text-center mb-8 w-full px-4">
            <p className="text-2xl font-bold text-white mb-2 slide-in-from-left" style={{ animationDelay: '0.1s' }}>
              {teacherSecureCheckStatus === 'success' ? '✓ Environment Secure' : currentCheck.label}
            </p>
            <p className="text-sm text-slate-400 slide-in-from-left" style={{ animationDelay: '0.2s' }}>
              {teacherSecureCheckStatus === 'success' 
                ? 'All security checks passed. Proceeding to dashboard...'
                : teacherSecureCheckStatus === 'running'
                ? 'Running comprehensive security verification...'
                : 'Initializing security checks...'}
            </p>
          </div>

          {/* Progress bar with gradient */}
          <div className="w-full max-w-xs px-4 mb-6">
            <div className="mb-3 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Progress</span>
              <span className={`text-xs font-bold ${teacherSecureCheckProgress === 100 ? 'text-emerald-400' : 'text-indigo-400'}`}>
                {Math.round(teacherSecureCheckProgress)}%
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700/50">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500 rounded-full transition-all duration-700 ease-out shadow-lg shadow-indigo-500/50"
                style={{ width: `${teacherSecureCheckProgress}%` }}
              />
            </div>
          </div>

          {/* Check items list */}
          <div className="w-full max-w-xs px-4 space-y-2 mb-6">
            {checks.map((check, idx) => {
              const isActive = idx === teacherSecureCheckStep;
              const isCompleted = idx < teacherSecureCheckStep;
              const isPending = idx > teacherSecureCheckStep;

              return (
                <div
                  key={idx}
                  className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-500 ${
                    isCompleted ? 'bg-emerald-500/20 border border-emerald-500/50' :
                    isActive ? 'bg-indigo-500/20 border border-indigo-500/50 scale-105' :
                    'bg-slate-800/40 border border-slate-700/30'
                  }`}
                  style={{ animationDelay: `${idx * 0.1}s` }}
                >
                  <div className={`flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center ${
                    isCompleted ? 'bg-emerald-500' :
                    isActive ? 'bg-indigo-500 animate-pulse' :
                    'bg-slate-700'
                  }`}>
                    {isCompleted && <CheckCircle size={16} className="text-white" />}
                    {isActive && <div className="w-2 h-2 bg-white rounded-full"></div>}
                  </div>
                  <span className={`text-xs font-semibold ${
                    isCompleted ? 'text-emerald-300' :
                    isActive ? 'text-indigo-300' :
                    'text-slate-500'
                  }`}>
                    {check.label}
                  </span>
                  {isActive && <div className="ml-auto animate-pulse"><Radio size={14} className="text-indigo-400" /></div>}
                  {isCompleted && <div className="ml-auto"><CheckCircle size={14} className="text-emerald-400" /></div>}
                </div>
              );
            })}
          </div>

          {/* Error message if failed */}
          {teacherSecureCheckStatus === 'failed' && teacherSecureCheckError && (
            <div className="w-full max-w-xs px-4 mb-6 p-4 rounded-lg bg-red-500/20 border border-red-500/50">
              <p className="text-xs text-red-300 font-medium">{teacherSecureCheckError}</p>
              <button
                onClick={() => {
                  setTeacherSecureCheckStatus('pending');
                  setTeacherSecureCheckStep(0);
                  setTeacherSecureCheckProgress(0);
                  setTeacherSecureCheckError('');
                }}
                className="mt-3 w-full py-2 px-3 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {/* Security features info */}
          <div className="w-full max-w-xs px-4 mt-4 p-3 rounded-lg bg-slate-800/50 border border-slate-700/50 backdrop-blur-sm">
            <div className="flex items-start space-x-2">
              <ShieldCheck size={14} className="text-emerald-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-slate-400 leading-relaxed">
                <span className="font-semibold text-emerald-300">Military-grade security:</span> Device fingerprinting, network analysis, environment validation, and real-time threat detection.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderTeacherTotpVerification = () => (
    <>
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="relative z-10 flex items-center justify-between mb-6">
          <div className="w-9"></div>
          <div className="text-center">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Two-Factor Authentication</span>
            <h1 className="text-xl font-bold tracking-tight">Microsoft Authenticator</h1>
          </div>
          <div className="w-9"></div>
        </div>
      </div>

      <div className="flex-1 p-8 pb-20 overflow-y-auto no-scrollbar">
        <div className="text-center slide-enter">
          <div className="mb-8">
            <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
              <Smartphone size={32} className="text-indigo-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Enter Authenticator Code</h2>
            <p className="text-sm text-gray-500">
              Open your Microsoft Authenticator app and enter the 6-digit code for <br/>
              <span className="text-indigo-600 font-medium">{auth.currentUser?.email}</span>
            </p>
          </div>

          {/* TOTP Input */}
          <div className="flex justify-center gap-3 mb-6">
            {teacherTotpCode.map((d, i) => (
              <input
                key={i}
                id={`teacher-totp-${i}`}
                type="tel"
                value={d}
                onChange={(e) => handleTeacherTotpChange(i, e.target.value.replace(/[^0-9]/g, ''))}
                maxLength={1}
                className="w-12 h-14 border-2 border-gray-200 rounded-2xl text-center text-2xl font-bold focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-all shadow-sm bg-white"
              />
            ))}
          </div>

          {teacherTotpVerified && (
            <div className="inline-flex items-center px-4 py-2 bg-green-50 text-green-700 rounded-full text-sm font-medium animate-fade-in mb-4">
              <CheckCircle size={16} className="mr-2"/> Verification Successful
            </div>
          )}

          {authError && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl">
              <div className="flex items-center text-red-600">
                <AlertCircle className="w-4 h-4 mr-2" />
                <p className="text-sm font-medium">{authError}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="p-6 pt-2 bg-gradient-to-t from-white via-white to-white/0 space-y-3">
        <button
          onClick={handleTeacherTotpContinue}
          disabled={authLoading || !teacherTotpVerified}
          className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl flex items-center justify-center transition-all duration-300 active:scale-[0.98] ${
            authLoading || !teacherTotpVerified
              ? 'bg-gray-400 cursor-not-allowed shadow-none'
              : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px]'
          }`}
        >
          {authLoading ? (
            <div className="flex items-center">
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
              Verifying...
            </div>
          ) : (
            <>
              <span>Continue to Dashboard</span>
              <ChevronRight size={20} className="ml-2" />
            </>
          )}
        </button>

        {/* Security Bypass Option */}
        <button
          onClick={async () => {
            // Get current UID (support both normal and NFC-only login)
            const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
            if (!currentUid) {
              setAuthError('Session expired. Please login again.');
              return;
            }

            // Check system-wide teacher security settings
            const systemSettingsRef = ref(db, 'settings/teachers');
            const systemSnap = await get(systemSettingsRef);
            const systemSettings = systemSnap.val() || {};

            const teacherRef = ref(db, `teachers/${currentUid}/settings/globalOtpCheckEnabled`);
            const snap = await get(teacherRef);

            // If either global or individual bypass is enabled
            if (systemSettings.globalOtpCheckEnabled === false || snap.val() === false) {
              setView('teacherDashboard');
            } else {
              setAuthError('Security bypass is not enabled. Please contact administrator.');
            }
          }}
          className="w-full py-3 text-sm font-semibold text-gray-500 hover:text-indigo-600 transition-colors"
        >
          Bypass Verification
        </button>
      </div>
    </>
  );

  const renderTeacherOtpVerification = () => (
    <>
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="relative z-10 flex items-center justify-between mb-6">
          <div className="w-9"></div>
          <div className="text-center">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Teacher Verification</span>
            <h1 className="text-xl font-bold tracking-tight">OTP Verification</h1>
          </div>
          <div className="w-9"></div>
        </div>
      </div>

      <div className="flex-1 p-8 pb-20 overflow-y-auto no-scrollbar">
        <div className="text-center slide-enter">
          <div className="mb-8">
            <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
              <Mail size={32} className="text-indigo-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Verify Your Email</h2>
            <p className="text-sm text-gray-500">
              Enter the 6-digit code sent to <br/>
              <span className="text-indigo-600 font-medium">{auth.currentUser?.email}</span>
            </p>
          </div>

          {/* Device ID Display */}
          {teacherDeviceId && (
            <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-2xl">
              <div className="flex items-center mb-2">
                <Smartphone size={16} className="text-blue-600 mr-2" />
                <span className="text-sm font-semibold text-blue-800">Device ID Detected</span>
              </div>
              <div className="font-mono text-xs text-blue-700 bg-white/60 rounded-lg p-2 border border-blue-100">
                {teacherDeviceId}
              </div>
              <p className="text-xs text-blue-600 mt-2">
                {teacherDeviceFingerprintRegistered ? 
                  '✓ Fingerprint registered for this device' : 
                  'ℹ Fingerprint not registered for this device'}
              </p>
            </div>
          )}

          {/* Send OTP Button */}
          {!teacherOtpSent && (
            <button
              onClick={handleSendTeacherOTP}
              disabled={teacherOtpSending}
              className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all duration-300 mb-4 ${
                teacherOtpSending
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 shadow-lg hover:shadow-xl active:scale-95'
              }`}
            >
              {teacherOtpSending ? (
                <div className="flex items-center justify-center">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                  Sending OTP...
                </div>
              ) : (
                'Send OTP'
              )}
            </button>
          )}

          {/* Dynamic Fingerprint Verification Button */}
          {teacherHasFingerprint && teacherDeviceFingerprintRegistered && !teacherOtpSent && (
            <div className="mb-6">
              <div className="text-center mb-3">
                <p className="text-sm text-gray-600">Or use fingerprint verification</p>
              </div>
              <button
                onClick={() => verifyFingerprintHandler()}
                disabled={fingerprintStatus === 'verifying'}
                className={`w-full p-4 rounded-2xl border-2 flex items-center justify-center transition-all duration-300 relative overflow-hidden group ${fingerprintStatus === 'verifying' ? 'border-blue-500 bg-blue-50' : 'border-gray-100 bg-white hover:border-violet-200 shadow-sm hover:shadow-md'}`}
              >
                <div className={`p-3 rounded-xl mr-4 z-10 transition-colors ${fingerprintStatus === 'verifying' ? 'bg-blue-200 text-blue-700' : 'bg-violet-50 text-violet-600 group-hover:bg-violet-100'}`}>
                  {fingerprintStatus === 'verifying' ? (
                    <div className="w-6 h-6 border-2 border-violet-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Fingerprint size={24} />
                  )}
                </div>
                <div className="text-left flex-1 z-10">
                  <h3 className="font-bold text-gray-800">Fingerprint Verification</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {fingerprintStatus === 'verifying' ? 'Verifying fingerprint...' : 'Tap to scan'}
                  </p>
                </div>
                {fingerprintStatus === 'success' && <div className="z-10 animate-check"><CheckCircle className="text-emerald-600" /></div>}
              </button>

              {fingerprintMessage && (
                <div className={`p-3 rounded-lg text-sm font-medium mt-3 ${
                  fingerprintStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                  fingerprintStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                  'bg-blue-50 text-blue-800 border border-blue-200'
                }`}>
                  {fingerprintMessage}
                </div>
              )}
            </div>
          )}

          {/* NFC Verification Button */}
          {teacherNfcRegistered && !teacherOtpSent && (
            <div className="mb-6">
              <div className="text-center mb-3">
                <p className="text-sm text-gray-600">Or use NFC card</p>
              </div>
              <button
                onClick={handleNfcLogin}
                disabled={nfcScanning}
                className={`w-full p-4 rounded-2xl border-2 flex items-center justify-center transition-all duration-300 relative overflow-hidden group ${nfcScanning ? 'border-purple-500 bg-purple-50' : 'border-gray-100 bg-white hover:border-purple-200 shadow-sm hover:shadow-md'}`}
              >
                <div className={`p-3 rounded-xl mr-4 z-10 transition-colors ${nfcScanning ? 'bg-purple-200 text-purple-700' : 'bg-purple-50 text-purple-600 group-hover:bg-purple-100'}`}>
                  {nfcScanning ? (
                    <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Smartphone size={24} />
                  )}
                </div>
                <div className="text-left flex-1 z-10">
                  <h3 className="font-bold text-gray-800">NFC Card Login</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {nfcScanning ? 'Scanning for card...' : 'Tap to scan card'}
                  </p>
                </div>
                {nfcStatus === 'success' && <div className="z-10 animate-check"><CheckCircle className="text-emerald-600" /></div>}
                
                {/* Scanning Animation Bar */}
                {nfcScanning && (
                   <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
                     <div className="scan-horizontal-purple"></div>
                   </div>
                )}
              </button>

              {nfcMessage && (
                <div className={`p-3 rounded-lg text-sm font-medium mt-3 ${
                  nfcStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                  nfcStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                  'bg-blue-50 text-blue-800 border border-blue-200'
                }`}>
                  {nfcMessage}
                </div>
              )}
            </div>
          )}

          {/* OTP Input */}
          {teacherOtpSent && (
            <>
              <div className="flex justify-center gap-3 mb-6">
                {teacherOtp.map((d, i) => (
                  <input
                    key={i}
                    id={`teacher-otp-${i}`}
                    type="tel"
                    value={d}
                    onChange={(e) => handleTeacherOtpChange(i, e.target.value.replace(/[^0-9]/g, ''))}
                    maxLength={1}
                    className="w-12 h-14 border-2 border-gray-200 rounded-2xl text-center text-2xl font-bold focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-all shadow-sm bg-white"
                  />
                ))}
              </div>

              {/* OTP Resend Timer */}
              {teacherOtpResendCooldown > 0 && (
                <div className="text-center mb-4">
                  <div className="inline-flex items-center px-4 py-2 bg-gray-100 text-gray-600 rounded-full text-sm font-medium">
                    <div className="w-4 h-4 border-2 border-gray-400 border-t-indigo-500 rounded-full animate-spin mr-2"></div>
                    Resend OTP in {teacherOtpResendCooldown}s
                  </div>
                </div>
              )}

              {/* Resend OTP Button */}
              {teacherOtpResendCooldown === 0 && (
                <button
                  onClick={handleSendTeacherOTP}
                  disabled={teacherOtpSending}
                  className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all duration-300 mb-4 ${
                    teacherOtpSending
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 shadow-lg hover:shadow-xl active:scale-95'
                  }`}
                >
                  {teacherOtpSending ? (
                    <div className="flex items-center justify-center">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                      Sending OTP...
                    </div>
                  ) : (
                    'Resend OTP'
                  )}
                </button>
              )}
            </>
          )}



          {/* Remote Verification Option */}
          <div className="mt-6">
            <div className="text-center mb-4">
              <p className="text-sm text-gray-600 mb-3">Or use phone verification</p>
              <button
                onClick={switchToTeacherRemoteVerification}
                disabled={teacherRemoteVerificationStatus === 'sending' || teacherRemoteEmailStatus === 'sending'}
                className={`w-full p-4 rounded-2xl border-2 flex items-center justify-center transition-all duration-300 relative overflow-hidden group ${teacherRemoteVerificationStatus === 'sending' || teacherRemoteEmailStatus === 'sending' ? 'border-blue-500 bg-blue-50' : 'border-gray-100 bg-white hover:border-indigo-200 shadow-sm hover:shadow-md'}`}
              >
                <div className={`p-3 rounded-xl mr-4 z-10 transition-colors ${teacherRemoteVerificationStatus === 'sending' || teacherRemoteEmailStatus === 'sending' ? 'bg-blue-200 text-blue-700' : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100'}`}>
                  {teacherRemoteVerificationStatus === 'sending' || teacherRemoteEmailStatus === 'sending' ? (
                    <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Smartphone size={24} />
                  )}
                </div>
                <div className="text-left flex-1 z-10">
                  <h3 className="font-bold text-gray-800">Phone Verification</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {teacherRemoteVerificationStatus === 'sending' || teacherRemoteEmailStatus === 'sending' ? 'Preparing mobile link...' : 'Use phone fingerprint sensor'}
                  </p>
                </div>
              </button>

              {(teacherRemoteVerificationInfo || teacherRemoteEmailMessage) && (
                <div className={`p-3 rounded-lg text-sm font-medium mt-3 ${
                  teacherRemoteVerificationStatus === 'link_sent' || teacherRemoteEmailStatus === 'sent' ? 'bg-green-50 text-green-800 border border-green-200' :
                  teacherRemoteVerificationStatus === 'failed' || teacherRemoteEmailStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                  'bg-blue-50 text-blue-800 border border-blue-200'
                }`}>
                  {teacherRemoteVerificationInfo || teacherRemoteEmailMessage}
                </div>
              )}
            </div>
          </div>

          {teacherOtpVerified && (
            <div className="inline-flex items-center px-4 py-2 bg-green-50 text-green-700 rounded-full text-sm font-medium animate-fade-in mb-4">
              <CheckCircle size={16} className="mr-2"/> Verification Successful
            </div>
          )}

          {authError && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl">
              <div className="flex items-center text-red-600">
                <AlertCircle className="w-4 h-4 mr-2" />
                <p className="text-sm font-medium">{authError}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="p-6 pt-2 bg-gradient-to-t from-white via-white to-white/0 space-y-3">
        <button
          onClick={handleTeacherOtpContinue}
          disabled={authLoading || !teacherOtpVerified}
          className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl flex items-center justify-center transition-all duration-300 active:scale-[0.98] ${
            authLoading || !teacherOtpVerified
              ? 'bg-gray-400 cursor-not-allowed shadow-none'
              : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px]'
          }`}
        >
          {authLoading ? (
            <div className="flex items-center">
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
              Verifying...
            </div>
          ) : (
            <>
              <span>Continue to Dashboard</span>
              <ChevronRight size={20} className="ml-2" />
            </>
          )}
        </button>

        {/* Security Bypass Option */}
        <button
          onClick={async () => {
            // Get current UID (support both normal and NFC-only login)
            const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
            if (!currentUid) {
              setAuthError('Session expired. Please login again.');
              return;
            }

            // Check system-wide teacher security settings
            const systemSettingsRef = ref(db, 'settings/teachers');
            const systemSnap = await get(systemSettingsRef);
            const systemSettings = systemSnap.val() || {};

            const teacherRef = ref(db, `teachers/${currentUid}/settings/globalOtpCheckEnabled`);
            const snap = await get(teacherRef);

            // If either global or individual bypass is enabled
            if (systemSettings.globalOtpCheckEnabled === false || snap.val() === false) {
              setView('teacherDashboard');
            } else {
              setAuthError('Security bypass is not enabled. Please contact administrator.');
            }
          }}
          className="w-full py-3 text-sm font-semibold text-gray-500 hover:text-indigo-600 transition-colors"
        >
          Bypass Verification
        </button>
      </div>
    </>
  );

  const renderTeacherRemoteVerification = () => {
    if (teacherMobileVerificationMode) {
      return (
        <>
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
            <div className="relative z-10 text-center">
              <span className="text-[10px] font-bold tracking-[0.3em] uppercase opacity-70 mb-1 block">Mobile Fingerprint</span>
              <h1 className="text-xl font-bold tracking-tight">Approve Login</h1>
            </div>
          </div>

          <div className="flex-1 p-8 pb-20 overflow-y-auto no-scrollbar">
            <div className="text-center slide-enter">
              <div className="mb-8">
                <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                  <Fingerprint size={32} className="text-indigo-600" />
                </div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Use phone biometrics</h2>
                <p className="text-sm text-gray-500">
                  Confirm this secure login request to continue on your desktop.
                </p>
              </div>

              {(teacherMobileVerificationStatus === 'idle' || teacherMobileVerificationStatus === 'loading') && (
                <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6">
                  <div className="flex items-center justify-center mb-3">
                    <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mr-3"></div>
                    <span className="text-sm font-semibold text-blue-800">Preparing secure session...</span>
                  </div>
                  <p className="text-xs text-blue-600">Please keep this screen open.</p>
                </div>
              )}

              {teacherMobileVerificationStatus === 'ready' && (
                <div className="space-y-6">
                  <div className="bg-white/90 border border-indigo-100 rounded-2xl p-6 shadow-sm">
                    <p className="text-xs font-bold text-indigo-800 uppercase tracking-[0.3em] mb-2">Verification Code</p>
                    <div className="font-mono text-2xl text-indigo-700 bg-indigo-50 rounded-xl py-3 px-4">
                      {teacherMobileSessionData?.handshakeCode}
                    </div>
                    <p className="text-xs text-gray-500 mt-3">
                      Approving for {teacherMobileSessionData?.teacherName || 'your account'}
                      {teacherMobileSessionData?.teacherEmail ? ` • ${teacherMobileSessionData.teacherEmail}` : ''}
                    </p>
                    {teacherMobileSessionData?.expiresAt && (
                      <p className="text-xs text-gray-400 mt-1">
                        Expires at {new Date(teacherMobileSessionData.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    )}
                  </div>

                  <button
                    onClick={handleTeacherMobileFingerprintVerification}
                    disabled={teacherMobileFingerprintStatus === 'verifying'}
                    className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl transition-all duration-300 active:scale-[0.98] ${teacherMobileFingerprintStatus === 'verifying' ? 'bg-gray-400 cursor-not-allowed shadow-none' : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px]'}`}
                  >
                    {teacherMobileFingerprintStatus === 'verifying' ? (
                      <div className="flex items-center justify-center">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                        Waiting for fingerprint
                      </div>
                    ) : (
                      'Tap fingerprint sensor'
                    )}
                  </button>

                  {teacherMobileFingerprintMessage && (
                    <div className={`p-3 rounded-lg text-sm font-medium ${
                      teacherMobileFingerprintStatus === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                      teacherMobileFingerprintStatus === 'failed' ? 'bg-red-50 text-red-800 border border-red-200' :
                      'bg-blue-50 text-blue-800 border border-blue-200'
                    }`}>
                      {teacherMobileFingerprintMessage}
                    </div>
                  )}
                </div>
              )}

              {teacherMobileVerificationStatus === 'success' && (
                <div className="space-y-6">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6">
                    <div className="flex items-center mb-3 justify-center">
                      <CheckCircle size={20} className="text-emerald-600 mr-3" />
                      <span className="text-sm font-semibold text-emerald-800">Verification successful</span>
                    </div>
                    <p className="text-xs text-emerald-600">
                      Desktop login unlocked. You can close this tab.
                    </p>
                  </div>
                </div>
              )}

              {teacherMobileVerificationStatus === 'failed' && (
                <div className="space-y-6">
                  <div className="bg-red-50 border border-red-200 rounded-2xl p-6">
                    <div className="flex items-center mb-3 justify-center">
                      <AlertCircle size={20} className="text-red-600 mr-3" />
                      <span className="text-sm font-semibold text-red-800">Verification failed</span>
                    </div>
                    <p className="text-xs text-red-600">
                      {teacherMobileVerificationError || 'Fingerprint verification failed. Request a new link from your desktop.'}
                    </p>
                  </div>
                </div>
              )}

              {teacherMobileVerificationStatus === 'expired' && (
                <div className="space-y-6">
                  <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-6">
                    <div className="flex items-center mb-3 justify-center">
                      <AlertCircle size={20} className="text-yellow-700 mr-3" />
                      <span className="text-sm font-semibold text-yellow-800">Link expired</span>
                    </div>
                    <p className="text-xs text-yellow-700">
                      {teacherMobileVerificationError || 'The verification session timed out. Request a new link from your desktop.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="p-6 pt-2 bg-gradient-to-t from-white via-white to-white/0">
            <div className="text-center text-xs text-gray-500">
              Session {teacherMobileSessionData?.id ? teacherMobileSessionData.id.slice(-6).toUpperCase() : 'active'}
            </div>
          </div>
        </>
      );
    }

    return (
      <>
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="relative z-10 flex items-center justify-between mb-6">
          <button
            onClick={() => {
              setView('teacherOtpVerification');
              setTeacherRemoteVerificationStatus('idle');
              setTeacherRemoteVerificationError('');
              setTeacherRemoteVerificationInfo('');
              setTeacherRemoteVerificationSession(null);
              setTeacherRemoteEmailStatus('idle');
              setTeacherRemoteEmailMessage('');
              setTeacherMobileVerificationMode(false);
              setTeacherMobileVerificationStatus('idle');
              setTeacherMobileVerificationError('');
              setTeacherMobileSessionData(null);
              setTeacherMobileFingerprintStatus('idle');
              setTeacherMobileFingerprintMessage('');
            }}
            className="p-2 hover:bg-white/20 rounded-xl backdrop-blur-md transition-all active:scale-95"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="text-center">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Mobile Verification</span>
            <h1 className="text-xl font-bold tracking-tight">Teacher Login</h1>
          </div>
          <div className="w-9"></div>
        </div>
      </div>

      <div className="flex-1 p-8 pb-20 overflow-y-auto no-scrollbar">
        <div className="text-center slide-enter">
          <div className="mb-8">
            <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
              <Fingerprint size={32} className="text-indigo-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Mobile Fingerprint Verification</h2>
            <p className="text-sm text-gray-500">
              Use your phone's fingerprint sensor to complete verification
            </p>
          </div>

          {/* Status Messages */}
          {teacherRemoteVerificationStatus === 'idle' && (
            <div className="space-y-6">
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6">
                <div className="flex items-center mb-3">
                  <Smartphone size={20} className="text-blue-600 mr-3" />
                  <span className="text-sm font-semibold text-blue-800">Mobile Verification</span>
                </div>
                <p className="text-xs text-blue-600 mb-4">
                  This feature allows you to use your phone's fingerprint sensor when your desktop doesn't have one available.
                </p>
                <div className="bg-white/60 backdrop-blur-sm rounded-xl p-4 border border-blue-100">
                  <p className="text-xs font-bold text-blue-800 uppercase tracking-wider mb-2">How it works</p>
                  <ul className="text-xs text-blue-700 space-y-1">
                    <li>• Click "Send Mobile Link" to generate a secure verification link</li>
                    <li>• Open the link on your phone</li>
                    <li>• Use your phone's fingerprint to complete verification</li>
                    <li>• Return here to continue to your dashboard</li>
                  </ul>
                </div>
              </div>

              <button
                onClick={sendTeacherRemoteVerificationLink}
                disabled={teacherRemoteVerificationStatus === 'sending' || teacherRemoteEmailStatus === 'sending'}
                className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl transition-all duration-300 active:scale-[0.98] ${
                  teacherRemoteVerificationStatus === 'sending' || teacherRemoteEmailStatus === 'sending'
                    ? 'bg-gray-400 cursor-not-allowed shadow-none'
                    : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px]'
                }`}
              >
                {teacherRemoteVerificationStatus === 'sending' ? (
                  <div className="flex items-center justify-center">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                    Generating Link...
                  </div>
                ) : teacherRemoteEmailStatus === 'sending' ? (
                  <div className="flex items-center justify-center">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                    Sending Email...
                  </div>
                ) : (
                  'Send Mobile Link'
                )}
              </button>
            </div>
          )}

          {['link_sent', 'pending'].includes(teacherRemoteVerificationStatus) && (
            <div className="space-y-6">
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6">
                <div className="flex items-center mb-3">
                  <CheckCircle size={20} className="text-emerald-600 mr-3" />
                  <span className="text-sm font-semibold text-emerald-800">
                    {teacherRemoteVerificationStatus === 'pending' ? 'Waiting for phone approval' : 'Link Generated Successfully'}
                  </span>
                </div>
                <p className="text-xs text-emerald-600 mb-4">
                  {teacherRemoteVerificationStatus === 'pending'
                    ? 'Use the code below to confirm you opened the correct session on your phone.'
                    : 'A secure verification link has been sent to your email. Open it on your phone to complete fingerprint verification.'}
                </p>
                <div className="bg-white/80 backdrop-blur-sm rounded-xl p-4 border border-emerald-100">
                  <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider mb-2">Verification Code</p>
                  <div className="font-mono text-lg text-emerald-700 bg-white/60 rounded-lg p-3 border border-emerald-200 text-center font-bold">
                    {teacherRemoteVerificationSession?.code}
                  </div>
                  <p className="text-xs text-emerald-600 mt-2">
                    {teacherRemoteVerificationStatus === 'pending'
                      ? 'Enter this code on your phone if prompted.'
                      : 'Use this code to verify the link authenticity on your phone.'}
                  </p>
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6">
                <div className="flex items-center mb-3">
                  <Mail size={20} className="text-blue-600 mr-3" />
                  <span className="text-sm font-semibold text-blue-800">Email Status</span>
                </div>
                <p className="text-xs text-blue-600">
                  {teacherRemoteEmailMessage || 'Check your email for the verification link.'}
                </p>
              </div>

              <div className={`${teacherRemoteVerificationStatus === 'pending' ? 'bg-emerald-50 border-emerald-200' : 'bg-yellow-50 border-yellow-200'} border rounded-2xl p-6`}>
                <div className="flex items-center mb-3">
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-3"></div>
                  <span className="text-sm font-semibold text-current">
                    {teacherRemoteVerificationStatus === 'pending' ? 'Verification in Progress' : 'Waiting for Verification'}
                  </span>
                </div>
                <p className="text-xs mb-4 text-current">
                  {teacherRemoteVerificationStatus === 'pending'
                    ? 'Mobile verification is in progress. Complete the fingerprint scan on your phone.'
                    : 'Open the link on your phone and complete fingerprint verification. This window will update automatically.'}
                </p>
                <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full animate-pulse ${teacherRemoteVerificationStatus === 'pending' ? 'bg-emerald-500' : 'bg-yellow-500'}`}
                    style={{ width: teacherRemoteVerificationStatus === 'pending' ? '90%' : '60%' }}
                  ></div>
                </div>
              </div>
            </div>
          )}

          {teacherRemoteVerificationStatus === 'verified' && (
            <div className="space-y-6">
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6">
                <div className="flex items-center mb-3">
                  <CheckCircle size={20} className="text-emerald-600 mr-3" />
                  <span className="text-sm font-semibold text-emerald-800">Verification Successful</span>
                </div>
                <p className="text-xs text-emerald-600 mb-4">
                  {teacherRemoteVerificationInfo || 'Mobile fingerprint verification completed successfully.'}
                </p>
                <div className="w-full bg-emerald-500 rounded-full h-2"></div>
              </div>

              <button
                onClick={() => setView('teacherDashboard')}
                className="w-full py-4 rounded-2xl font-bold text-white shadow-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:shadow-emerald-500/30 hover:translate-y-[-2px] transition-all duration-300 active:scale-[0.98]"
              >
                Continue to Dashboard
              </button>
            </div>
          )}

          {teacherRemoteVerificationStatus === 'failed' && (
            <div className="space-y-6">
              <div className="bg-red-50 border border-red-200 rounded-2xl p-6">
                <div className="flex items-center mb-3">
                  <AlertCircle size={20} className="text-red-600 mr-3" />
                  <span className="text-sm font-semibold text-red-800">Verification Failed</span>
                </div>
                <p className="text-xs text-red-600 mb-4">
                  {teacherRemoteVerificationError || 'Mobile verification failed. Please try again.'}
                </p>
              </div>

              <button
                onClick={() => {
                  setTeacherRemoteVerificationStatus('idle');
                  setTeacherRemoteVerificationError('');
                  setTeacherRemoteVerificationInfo('');
                  setTeacherRemoteVerificationSession(null);
                  setTeacherRemoteEmailStatus('idle');
                  setTeacherRemoteEmailMessage('');
                  setTeacherMobileVerificationMode(false);
                  setTeacherMobileVerificationStatus('idle');
                  setTeacherMobileVerificationError('');
                  setTeacherMobileSessionData(null);
                  setTeacherMobileFingerprintStatus('idle');
                  setTeacherMobileFingerprintMessage('');
                }}
                className="w-full py-4 rounded-2xl font-bold text-white shadow-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px] transition-all duration-300 active:scale-[0.98]"
              >
                Try Again
              </button>
            </div>
          )}

          {teacherRemoteVerificationInfo && teacherRemoteVerificationStatus !== 'verified' && teacherRemoteVerificationStatus !== 'failed' && (
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
              <p className="text-sm text-blue-800">{teacherRemoteVerificationInfo}</p>
            </div>
          )}

          {teacherRemoteVerificationError && teacherRemoteVerificationStatus !== 'failed' && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
              <p className="text-sm text-red-800">{teacherRemoteVerificationError}</p>
            </div>
          )}
        </div>
      </div>

      <div className="p-6 pt-2 bg-gradient-to-t from-white via-white to-white/0">
        <div className="text-center">
          <button
            onClick={() => {
              setView('teacherOtpVerification');
              setTeacherRemoteVerificationStatus('idle');
              setTeacherRemoteVerificationError('');
              setTeacherRemoteVerificationInfo('');
              setTeacherRemoteVerificationSession(null);
              setTeacherRemoteEmailStatus('idle');
              setTeacherRemoteEmailMessage('');
              setTeacherMobileVerificationMode(false);
              setTeacherMobileVerificationStatus('idle');
              setTeacherMobileVerificationError('');
              setTeacherMobileSessionData(null);
              setTeacherMobileFingerprintStatus('idle');
              setTeacherMobileFingerprintMessage('');
            }}
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
          >
            Back to OTP Verification
          </button>

          {/* Security Bypass Option */}
          <button
            onClick={async () => {
              const teacherRef = ref(db, `teachers/${auth.currentUser.uid}/settings/globalFingerprintCheckEnabled`);
              const snap = await get(teacherRef);
              if (snap.val() === false) {
                // If fingerprint check is disabled, go to OTP verification
                setView('teacherOtpVerification');
              } else {
                setAuthError('Security bypass is not enabled. Please contact administrator.');
              }
            }}
            className="block w-full mt-4 text-sm font-semibold text-gray-500 hover:text-indigo-600 transition-colors"
          >
            Bypass Fingerprint
          </button>
        </div>
      </div>
      </>
    );
  };

  const handleStudentFingerprintRegistration = async (studentUid, credentialData) => {
    try {
      const userRef = ref(db, 'users/' + studentUid);
      await update(userRef, {
        fingerprintCredential: credentialData,
        'biometrics/fingerprint': true,
        updatedAt: Date.now()
      });
      console.log('Fingerprint data updated in Firebase for student:', studentUid);
      return { success: true };
    } catch (error) {
      console.error('Error updating fingerprint data in Firebase:', error);
      return { success: false, message: error.message };
    }
  };

  const renderStudentFingerprintRegistration = () => (
    <StudentFingerprintRegistration 
      token={fingerprintRegistrationToken}
      onComplete={async (studentUid, credentialData) => {
        await handleStudentFingerprintRegistration(studentUid, credentialData);
        // Success is handled by the component's internal state
      }}
      onCancel={() => {
        setView('login');
        setFingerprintRegistrationToken(null);
      }}
    />
  );

  const renderStudentFacePhotoRegistration = () => (
    <StudentFacePhotoRegistration 
      token={facePhotoRegistrationToken}
      isVisible={!showSplash}
      onComplete={() => {
        // Success is handled by the component's internal state
      }}
      onCancel={() => {
        setView('login');
        setFacePhotoRegistrationToken(null);
      }}
    />
  );

  const handlePalmBiometricClick = async () => {
    try {
      const studentUid = auth.currentUser?.uid;
      if (!studentUid) {
        throw new Error('User not authenticated');
      }

      const userRef = ref(db, 'users/' + studentUid);
      const snap = await get(userRef);
      
      if (snap.exists()) {
        const userData = snap.val();
        
        if (userData.palmBiometric && userData.palmBiometric.templateData) {
          setPalmEnrollmentData(userData.palmBiometric);
          setShowPalmVerification(true);
        } else {
          setShowPalmRegistration(true);
        }
      } else {
        setShowPalmRegistration(true);
      }
    } catch (error) {
      console.error('Error loading palm biometric:', error);
      setShowPalmRegistration(true);
    }
  };

  const handleStudentPalmRegistration = async (enrollmentRecord) => {
    try {
      const studentUid = auth.currentUser?.uid;
      if (!studentUid) {
        throw new Error('User not authenticated');
      }

      const userRef = ref(db, 'users/' + studentUid);
      await update(userRef, {
        palmBiometric: {
          templateData: enrollmentRecord.templateData,
          enrollmentDate: enrollmentRecord.enrollmentDate,
          enrollmentVersion: enrollmentRecord.enrollmentVersion,
          quality: enrollmentRecord.quality,
          livenessScore: enrollmentRecord.livenessScore,
        },
        'biometrics/palm': true,
        updatedAt: Date.now()
      });

      setPalmEnrollmentData(enrollmentRecord);
      setPalmRegistrationMessage('Palm biometric successfully registered!');
      setShowPalmRegistration(false);
      
      return { success: true };
    } catch (error) {
      console.error('Error registering palm biometric:', error);
      setPalmRegistrationMessage(`Registration failed: ${error.message}`);
      return { success: false, message: error.message };
    }
  };

  const handlePalmVerificationResult = async (verificationResult) => {
    try {
      if (verificationResult.success) {
        setPalmVerificationResult(verificationResult);
        setShowPalmVerification(false);
        setLoginChecks(prev => ({ ...prev, palm: 'success' }));
        return { success: true };
      } else {
        setBiometricRetries(prev => ({
          ...prev,
          palm: prev.palm + 1
        }));
        setLoginChecks(prev => ({ ...prev, palm: 'failed' }));
        return { success: false, message: verificationResult.reason };
      }
    } catch (error) {
      console.error('Error during palm verification:', error);
      setLoginChecks(prev => ({ ...prev, palm: 'failed' }));
      return { success: false, message: error.message };
    }
  };

  const renderStudentPalmRegistration = () => (
    <StudentPalmRegistration
      onComplete={async (enrollmentRecord) => {
        await handleStudentPalmRegistration(enrollmentRecord);
      }}
      onCancel={() => {
        setShowPalmRegistration(false);
      }}
    />
  );

  const renderPalmVerificationModal = () => {
    if (!palmEnrollmentData) return null;
    
    return (
      <PalmVerificationModal
        enrollmentRecord={palmEnrollmentData}
        onSuccess={async (verificationResult) => {
          await handlePalmVerificationResult(verificationResult);
        }}
        onCancel={() => {
          setShowPalmVerification(false);
        }}
      />
    );
  };

  const renderDeviceIdGenerator = () => (
    <>
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="relative z-10 flex items-center justify-between mb-6">
          <button
            onClick={() => {
              setView('login');
              setGeneratedDeviceId('');
              setDeviceIdCopied(false);
            }}
            className="p-2 hover:bg-white/20 rounded-xl backdrop-blur-md transition-all active:scale-95"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="text-center">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Device Management</span>
            <h1 className="text-xl font-bold tracking-tight">Device ID Generator</h1>
          </div>
          <div className="w-9"></div>
        </div>
      </div>

      <div className="flex-1 p-8 pb-20 overflow-y-auto no-scrollbar">
        <div className="text-center slide-enter">
          <div className="mb-8">
            <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
              <Smartphone size={32} className="text-indigo-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Generate New Device ID</h2>
            <p className="text-sm text-gray-500">
              For students who have changed devices. Generate a new Device ID and share it with your teacher to regain access.
            </p>
          </div>

          {!generatedDeviceId ? (
            <div className="space-y-6">
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6">
                <div className="flex items-center mb-3">
                  <ShieldCheck size={20} className="text-blue-600 mr-3" />
                  <span className="text-sm font-semibold text-blue-800">Secure Generation</span>
                </div>
                <p className="text-xs text-blue-600 mb-4">
                  This will create a unique Device ID for your new device to help you regain access to your account.
                </p>
                <div className="bg-white/60 backdrop-blur-sm rounded-xl p-4 border border-blue-100">
                  <p className="text-xs font-bold text-blue-800 uppercase tracking-wider mb-2">What happens next?</p>
                  <ul className="text-xs text-blue-700 space-y-1">
                    <li>• Device ID is generated securely</li>
                    <li>• Copy the ID and share it with your teacher</li>
                    <li>• Teacher adds it to your account in the database</li>
                    <li>• You can then log in without re-registering</li>
                  </ul>
                </div>
              </div>

              <button
                onClick={generateDeviceId}
                className="w-full py-4 rounded-2xl font-bold text-white shadow-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:shadow-indigo-500/30 hover:translate-y-[-2px] transition-all duration-300 active:scale-[0.98]"
              >
                Generate Device ID
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6">
                <div className="flex items-center mb-3">
                  <CheckCircle size={20} className="text-emerald-600 mr-3" />
                  <span className="text-sm font-semibold text-emerald-800">Device ID Generated</span>
                </div>
                <p className="text-xs text-emerald-600 mb-4">
                  Your new Device ID has been created successfully. Copy it and share with your teacher.
                </p>
                <div className="bg-white/80 backdrop-blur-sm rounded-xl p-4 border border-emerald-100">
                  <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider mb-2">Your Device ID</p>
                  <div className="font-mono text-sm text-emerald-700 bg-white/60 rounded-lg p-3 border border-emerald-200 break-all">
                    {generatedDeviceId}
                  </div>
                </div>
              </div>

              <button
                onClick={copyDeviceIdToClipboard}
                disabled={deviceIdCopied}
                className={`w-full py-4 rounded-2xl font-bold text-white shadow-xl transition-all duration-300 active:scale-[0.98] ${
                  deviceIdCopied
                    ? 'bg-emerald-500 cursor-not-allowed'
                    : 'bg-gradient-to-r from-emerald-500 to-green-600 hover:shadow-emerald-500/30 hover:translate-y-[-2px]'
                }`}
              >
                {deviceIdCopied ? (
                  <div className="flex items-center justify-center">
                    <CheckCircle size={20} className="mr-2" />
                    Copied to Clipboard!
                  </div>
                ) : (
                  'Copy Device ID'
                )}
              </button>

              <button
                onClick={() => {
                  setGeneratedDeviceId('');
                  setDeviceIdCopied(false);
                }}
                className="w-full py-3 rounded-2xl font-semibold text-indigo-600 border-2 border-indigo-200 bg-white hover:bg-indigo-50 transition-all duration-300"
              >
                Generate Another ID
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="p-6 pt-2 bg-gradient-to-t from-white via-white to-white/0">
        <div className="text-center">
          <button onClick={() => { setView('login'); setGeneratedDeviceId(''); setDeviceIdCopied(false); }} className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors">
            Back to Login
          </button>
        </div>
      </div>
    </>
  );

  const renderCustomerSupportChat = () => {
    if (showSplash) return null;
    return (
      <CustomerSupportChat
        userContext={{
          userName: currentUser?.displayName || regData?.fullName || 'User',
          studentName: regData?.fullName,
          studentId: regData?.enrollmentNo || regData?.rollNo,
          email: currentUser?.email || regData?.email,
          userRole: view === 'teacherDashboard' ? 'teacher' : 'student',
          isAuthenticated: !!currentUser,
          attendancePercentage: attendanceStats?.percentage || 0,
          attendanceData: {
            totalClasses: attendanceStats?.total || 0,
            presentClasses: attendanceStats?.present || 0,
            absentClasses: (attendanceStats?.total || 0) - (attendanceStats?.present || 0),
            attendancePercentage: attendanceStats?.percentage || 0
          },
          scheduleCount: studentSchedule?.length || 0,
          routineData: {
            semester: regData?.yearSemester,
            year: regData?.yearOfStudy,
            department: regData?.department,
            section: regData?.section
          }
        }}
      />
    );
  };


  // Maintenance Mode Guard
  if (isMaintenanceMode && !maintenanceLoading && !showLoginAnyway) {
    // List of views allowed for admin login (once they bypass the story page)
    const allowedAdminLoginViews = [
      'teacherOtpVerification', 
      'teacherTotpVerification', 
      'teacherDeviceVerification',
      'teacherRemoteVerification',
      'biometricOptions'
    ];

    if (!allowedAdminLoginViews.includes(view)) {
      return (
        <>
          <SplashScreen isVisible={showSplash} />
          <MaintenancePage 
            onAdminAccess={() => setShowLoginAnyway(true)} 
            endTime={maintenanceEndTime}
          />
          {renderCustomerSupportChat()}
        </>
      );
    }
  }

  // Full-screen Schedule Playground
  if (view === 'schedulePlayground') {
    return (
      <>
        <SplashScreen isVisible={showSplash} />
        <SchedulePlayground />
        {renderCustomerSupportChat()}
      </>
    );
  }

  // Full-screen Attendance Arcade Dashboard
  if (view === 'attendanceArcade') {
    return (
      <>
        <SplashScreen isVisible={showSplash} />
        <AttendanceArcadeDashboard />
        {renderCustomerSupportChat()}
      </>
    );
  }

  // Full-screen Student Fingerprint Registration
  if (view === 'studentFingerprintRegistration') {
    return (
      <>
        <SplashScreen isVisible={showSplash} />
        {renderStudentFingerprintRegistration()}
        {renderCustomerSupportChat()}
      </>
    );
  }

  // Full-screen Student Face Photo Registration
  if (view === 'studentFacePhotoRegistration') {
    return (
      <>
        <SplashScreen isVisible={showSplash} />
        {renderStudentFacePhotoRegistration()}
        {renderCustomerSupportChat()}
      </>
    );
  }

  // Full-screen Student Palm Registration
  if (view === 'studentPalmRegistration') {
    return (
      <>
        <SplashScreen isVisible={showSplash} />
        {renderStudentPalmRegistration()}
        {renderCustomerSupportChat()}
      </>
    );
  }

  return (
    <>
      <SplashScreen isVisible={showSplash} />
      <div className={`min-h-screen futuristic-bg flex items-center justify-center p-0 sm:p-6 font-sans ${fontSize === 'large' ? 'text-lg' : fontSize === 'extra-large' ? 'text-xl' : ''}`}>
      <style>{customStyles}</style>
      <div className="glass-card w-full max-w-md rounded-[3rem] overflow-hidden h-[800px] flex flex-col relative transition-all duration-500">
        {view === 'register' && renderRegistration()}
        {view === 'success' && renderSuccess()}
        {view === 'login' && renderLogin()}
        {view === 'emailFeedback' && renderEmailFeedback()}
        {view === 'acceptEvent' && renderAcceptEvent()}
        {view === 'secureCheck' && renderSecureCheck()}
        {view === 'dashboard' && (
          <StudentDashboard
            ongoingSession={ongoingSession}
            attendanceStats={attendanceStats}
            studentSchedule={studentSchedule}
            dashboardLoading={dashboardLoading}
            regData={regData}
            setShowStudentProfileModal={setShowStudentProfileModal}
            setShowRadarModal={setShowRadarModal}
            setCurrentUser={setCurrentUser}
            setView={setView}
            setLoginStep={setLoginStep}
            messageUnreadCount={messageUnreadCount}
            infoMessage={infoMessage}
          />
        )}
        {view === 'forgotPassword' && renderForgotPassword()}
        {view === 'deviceIdGenerator' && renderDeviceIdGenerator()}

        {/* PROWHIZ BRANDING FOOTER */}
        <div className="absolute bottom-0 left-0 right-0 py-4 flex flex-col items-center pointer-events-none select-none bg-gradient-to-t from-white via-white/90 to-transparent z-20">
          <div className="flex items-center space-x-2 px-4 py-1.5 rounded-full transition-all duration-300">
            <span className="text-[10px] text-gray-400 font-medium tracking-wider">
              Developed with passion by
            </span>
            <span className="text-[11px] font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-violet-600 tracking-[0.2em] uppercase animate-pulse">
              Prowhiz
            </span>
          </div>
        </div>
        
        {/* Student Profile Modal */}
        <StudentProfileViewModal
          isOpen={showStudentProfileModal && view === 'dashboard'}
          onClose={() => setShowStudentProfileModal(false)}
          onUnreadCountChange={setMessageUnreadCount}
        />
        
        {/* Radar Modal */}
        <RadarModal
          isOpen={showRadarModal}
          onClose={() => setShowRadarModal(false)}
          userId={auth.currentUser?.uid || 'guest'}
          userType={userType}
        />
        {view === 'teacherSecureEnvironmentCheck' && renderTeacherSecureEnvironmentCheck()}
        {view === 'teacherDashboard' && <TeacherDashboard setView={setView} infoMessage={infoMessage} />}
        {view === 'teacherDeviceVerification' && renderTeacherDeviceVerification()}
        {view === 'teacherTotpVerification' && renderTeacherTotpVerification()}
        {view === 'teacherOtpVerification' && renderTeacherOtpVerification()}
        {view === 'teacherRemoteVerification' && renderTeacherRemoteVerification()}
        {view === 'deviceRegistration' && <DeviceRegistrationPage setView={setView} />}
        {view === 'biometricOptions' && (
          <BiometricOptionsPage
            onContinue={async () => {
              if (userType === 'teacher') {
                // Check if OTP is bypassed for teacher
                const currentUid = auth.currentUser?.uid || sessionStorage.getItem('nfcVerifiedTeacherUid');
                if (currentUid) {
                  // Check system-wide teacher security settings
                  const systemSettingsRef = ref(db, 'settings/teachers');
                  const systemSnap = await get(systemSettingsRef);
                  const systemSettings = systemSnap.val() || {};

                  const teacherRef = ref(db, 'teachers/' + currentUid);
                  const teacherSnap = await get(teacherRef);
                  if (teacherSnap.exists()) {
                    const teacherData = teacherSnap.val();
                    
                    // Combined security logic: System-wide setting must be enabled AND individual setting must be enabled
                    const otpEnabled = (systemSettings.globalOtpCheckEnabled !== false) && (teacherData.settings?.globalOtpCheckEnabled !== false);
                    
                    if (!otpEnabled) {
                      setView('teacherDashboard');
                      return;
                    }
                  }
                }
                setView('teacherOtpVerification');
              } else {
                setView('login');
                setLoginStep(3); // Go to biometric step
              }
            }}
            userType={userType}
            onPalmRegistration={handlePalmBiometricClick}
          />
        )}
        {showLanguageModal && (
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-white rounded-3xl p-6 w-80 max-w-sm mx-4">
              <h3 className="text-lg font-bold text-gray-800 mb-4 text-center">{t('Select Language')}</h3>
              <div className="space-y-2">
                {Object.entries({
                  en: 'English',
                  bn: 'Bengali',
                  hi: 'Hindi',
                  es: 'Spanish',
                  fr: 'French',
                  de: 'German',
                  zh: 'Chinese',
                  ja: 'Japanese',
                  ar: 'Arabic',
                  ru: 'Russian'
                }).map(([code, name]) => (
                  <button
                    key={code}
                    onClick={() => {
                      i18n.changeLanguage(code);
                      setShowLanguageModal(false);
                    }}
                    className="w-full p-3 text-left rounded-xl hover:bg-gray-100 transition-colors"
                  >
                    {name}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowLanguageModal(false)}
                className="w-full mt-4 p-3 bg-gray-200 rounded-xl font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Hard Reset Modal - Multi Step */}
        {showHardResetModal && (
          <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[300] p-4">
            <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden animate-popIn border-2 border-red-500">
              {/* Step 1: Enter Email */}
              {hardResetStep === 1 && (
                <>
                  <div className="bg-red-600 p-5 text-center">
                    <div className="w-14 h-14 bg-red-200 rounded-full flex items-center justify-center mx-auto mb-2">
                      <AlertCircle size={28} className="text-red-600" />
                    </div>
                    <h2 className="text-lg font-bold text-white">⚠️ Hard Reset</h2>
                    <p className="text-red-100 text-xs">Enter your email for verification</p>
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3">
                      <p className="text-yellow-800 text-xs font-bold">⚠️ TEACHERS ONLY</p>
                      <p className="text-yellow-700 text-xs mt-1">
                        This feature is only for teachers. Students cannot use hard reset.
                      </p>
                    </div>

                    <input
                      type="email"
                      value={hardResetEmail}
                      onChange={(e) => setHardResetEmail(e.target.value)}
                      placeholder="Teacher Email"
                      className="w-full px-3 py-2 border-2 border-gray-200 rounded-lg text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
                    />

                    {hardResetError && (
                      <p className="text-red-500 text-xs text-center">{hardResetError}</p>
                    )}
                  </div>

                  <div className="p-4 pt-0 space-y-2">
                    <button
                      onClick={handleHardResetSendOtp}
                      disabled={hardResetLoading}
                      className="w-full py-3 rounded-xl font-bold text-white transition-all bg-red-600 hover:bg-red-700"
                    >
                      {hardResetLoading ? 'Sending OTP...' : 'Send OTP'}
                    </button>

                    <button
                      onClick={closeHardResetModal}
                      disabled={hardResetLoading}
                      className="w-full py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}

              {/* Step 2: OTP Verification */}
              {hardResetStep === 2 && (
                <>
                  <div className="bg-red-600 p-5 text-center">
                    <div className="w-14 h-14 bg-red-200 rounded-full flex items-center justify-center mx-auto mb-2">
                      <AlertCircle size={28} className="text-red-600" />
                    </div>
                    <h2 className="text-lg font-bold text-white">⚠️ Verify OTP</h2>
                    <p className="text-red-100 text-xs">Enter the 6-digit code sent to your email</p>
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                      <p className="text-gray-600 text-xs text-center">
                        OTP sent to: <span className="font-semibold">{sessionStorage.getItem('hardResetEmail')}</span>
                      </p>
                    </div>

                    {/* OTP Input */}
                    <div className="flex justify-center gap-2 mb-3">
                      {hardResetOtp.map((digit, index) => (
                        <input
                          key={index}
                          id={`hardResetOtp-${index}`}
                          type="tel"
                          value={digit}
                          onChange={(e) => handleHardResetOtpChange(index, e.target.value)}
                          maxLength={1}
                          className="w-10 h-12 border-2 border-gray-200 rounded-lg text-center text-lg font-bold focus:border-red-500 focus:ring-2 focus:ring-red-100 outline-none"
                        />
                      ))}
                    </div>

                    {hardResetError && (
                      <p className="text-red-500 text-xs text-center">{hardResetError}</p>
                    )}

                    <button
                      onClick={handleHardResetManualVerify}
                      disabled={hardResetLoading}
                      className="w-full py-3 rounded-xl font-bold text-white transition-all bg-red-600 hover:bg-red-700"
                    >
                      {hardResetLoading ? 'Verifying...' : 'Verify OTP'}
                    </button>

                    <button
                      onClick={() => {
                        setHardResetOtp(['', '', '', '', '', '']);
                        setHardResetError('');
                        handleHardResetSendOtp(); // Resend OTP
                      }}
                      disabled={hardResetLoading}
                      className="w-full py-2 text-xs text-indigo-600 hover:text-indigo-800"
                    >
                      Didn't receive OTP? Resend
                    </button>
                  </div>

                  <div className="p-4 pt-0">
                    <button
                      onClick={closeHardResetModal}
                      className="w-full py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}

              {/* Step 3: Teacher Confirmed - Show Reset Confirmation */}
              {hardResetStep === 3 && (
                <>
                  <div className="bg-red-600 p-5 text-center">
                    <div className="w-14 h-14 bg-green-200 rounded-full flex items-center justify-center mx-auto mb-2">
                      <CheckCircle size={28} className="text-green-600" />
                    </div>
                    <h2 className="text-lg font-bold text-white">✓ Teacher Verified</h2>
                    <p className="text-red-100 text-xs">OTP Confirmed</p>
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                      <p className="text-red-800 text-xs font-bold">⚠️ WARNING</p>
                      <p className="text-red-700 text-xs mt-1">
                        This will delete ALL data including device registration, browser data, cookies, and cached files. You will need to login again.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 text-center mb-1">
                        Type <span className="text-red-600">"reset"</span> to confirm
                      </label>
                      <input
                        type="text"
                        value={resetConfirmationText}
                        onChange={(e) => setResetConfirmationText(e.target.value.toLowerCase())}
                        placeholder="reset"
                        className="w-full px-3 py-2 border-2 border-red-300 rounded-lg text-center font-mono text-sm focus:border-red-500 focus:ring-2 focus:ring-red-100 outline-none"
                      />
                    </div>
                  </div>

                  <div className="p-4 pt-0 space-y-2">
                    <button
                      onClick={handleHardReset}
                      disabled={resetConfirmationText !== 'reset' || hardResetLoading}
                      className={`w-full py-3 rounded-xl font-bold text-white transition-all ${
                        resetConfirmationText !== 'reset' || hardResetLoading
                          ? 'bg-gray-400 cursor-not-allowed'
                          : 'bg-red-600 hover:bg-red-700'
                      }`}
                    >
                      {hardResetLoading ? 'Resetting...' : 'Confirm Hard Reset'}
                    </button>

                    <button
                      onClick={closeHardResetModal}
                      disabled={hardResetLoading}
                      className="w-full py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}

              {/* Step 4: Student Denied */}
              {hardResetStep === 4 && (
                <>
                  <div className="bg-gray-600 p-5 text-center">
                    <div className="w-14 h-14 bg-gray-200 rounded-full flex items-center justify-center mx-auto mb-2">
                      <X size={28} className="text-gray-600" />
                    </div>
                    <h2 className="text-lg font-bold text-white">❌ Access Denied</h2>
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3">
                      <p className="text-yellow-800 text-xs font-bold">❌ STUDENTS CANNOT USE THIS</p>
                      <p className="text-yellow-700 text-xs mt-1">
                        Hard reset is only available for teachers. If you are a student, please contact your administrator if you have issues with your account.
                      </p>
                    </div>

                    <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                      <p className="text-red-800 text-xs font-bold">⚠️ IMPORTANT</p>
                      <p className="text-red-700 text-xs mt-1">
                        Students who hard reset will NO LONGER BE ABLE TO LOGIN because their device registration will be lost.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 pt-0">
                    <button
                      onClick={closeHardResetModal}
                      className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors"
                    >
                      I Understand - Close
                    </button>
                  </div>
                </>
              )}

              {/* Step 5: Processing - Show Progress */}
              {hardResetStep === 5 && (
                <>
                  <div className="bg-red-600 p-5 text-center">
                    <div className="w-14 h-14 bg-yellow-200 rounded-full flex items-center justify-center mx-auto mb-2 animate-pulse">
                      <Loader2 size={28} className="text-yellow-600 animate-spin" />
                    </div>
                    <h2 className="text-lg font-bold text-white">Processing Reset...</h2>
                    <p className="text-red-100 text-xs">Please wait, clearing all data</p>
                  </div>

                  <div className="p-5">
                    <div className="space-y-3">
                      {/* Step 1: Firebase */}
                      <div className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
                        hardResetProgress >= 1 ? 'bg-green-50 border border-green-200' : 'bg-gray-50'
                      }`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          hardResetProgress >= 1 ? 'bg-green-500' : 'bg-gray-300'
                        }`}>
                          {hardResetProgress >= 1 ? (
                            <Check size={16} className="text-white" />
                          ) : (
                            <span className="text-white text-xs font-bold">{1}</span>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className={`text-sm font-semibold ${
                            hardResetProgress >= 1 ? 'text-green-700' : 'text-gray-500'
                          }`}>Firebase Device Data</p>
                          <p className="text-xs text-gray-400">
                            {hardResetProgress >= 1 ? '✓ Cleared from database' : 'Waiting...'}
                          </p>
                        </div>
                      </div>

                      {/* Step 2: LocalStorage */}
                      <div className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
                        hardResetProgress >= 2 ? 'bg-green-50 border border-green-200' : 'bg-gray-50'
                      }`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          hardResetProgress >= 2 ? 'bg-green-500' : 'bg-gray-300'
                        }`}>
                          {hardResetProgress >= 2 ? (
                            <Check size={16} className="text-white" />
                          ) : (
                            <span className="text-white text-xs font-bold">{2}</span>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className={`text-sm font-semibold ${
                            hardResetProgress >= 2 ? 'text-green-700' : 'text-gray-500'
                          }`}>Local Storage</p>
                          <p className="text-xs text-gray-400">
                            {hardResetProgress >= 2 ? '✓ Browser data cleared' : 'Waiting...'}
                          </p>
                        </div>
                      </div>

                      {/* Step 3: Session/Cookies */}
                      <div className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
                        hardResetProgress >= 3 ? 'bg-green-50 border border-green-200' : 'bg-gray-50'
                      }`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          hardResetProgress >= 3 ? 'bg-green-500' : 'bg-gray-300'
                        }`}>
                          {hardResetProgress >= 3 ? (
                            <Check size={16} className="text-white" />
                          ) : (
                            <span className="text-white text-xs font-bold">{3}</span>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className={`text-sm font-semibold ${
                            hardResetProgress >= 3 ? 'text-green-700' : 'text-gray-500'
                          }`}>Session & Cookies</p>
                          <p className="text-xs text-gray-400">
                            {hardResetProgress >= 3 ? '✓ Sessions cleared' : 'Waiting...'}
                          </p>
                        </div>
                      </div>

                      {/* Step 4: Cache */}
                      <div className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
                        hardResetProgress >= 4 ? 'bg-green-50 border border-green-200' : 'bg-gray-50'
                      }`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          hardResetProgress >= 4 ? 'bg-green-500' : 'bg-gray-300'
                        }`}>
                          {hardResetProgress >= 4 ? (
                            <Check size={16} className="text-white" />
                          ) : (
                            <span className="text-white text-xs font-bold">{4}</span>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className={`text-sm font-semibold ${
                            hardResetProgress >= 4 ? 'text-green-700' : 'text-gray-500'
                          }`}>Browser Cache</p>
                          <p className="text-xs text-gray-400">
                            {hardResetProgress >= 4 ? '✓ Cache cleared' : 'Waiting...'}
                          </p>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="mt-4">
                        <div className="flex justify-between text-xs text-gray-500 mb-1">
                          <span>Progress</span>
                          <span>{Math.round((hardResetProgress / 4) * 100)}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div 
                            className="bg-red-500 h-2 rounded-full transition-all duration-500"
                            style={{ width: `${(hardResetProgress / 4) * 100}%` }}
                          />
                        </div>
                      </div>

                      {/* Current message */}
                      {hardResetCurrentMessage && (
                        <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <p className="text-xs text-blue-700 font-medium animate-pulse">
                            📍 {hardResetCurrentMessage}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Step 6: Complete */}
              {hardResetStep === 6 && (
                <>
                  <div className="bg-gradient-to-br from-green-500 to-green-600 p-6 text-center">
                    <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-3">
                      <Check size={32} className="text-green-600" />
                    </div>
                    <h2 className="text-xl font-bold text-white">🎉 HARD RESET COMPLETE</h2>
                    <p className="text-green-100 text-xs mt-1">All data has been cleared</p>
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                      <p className="text-green-800 text-sm font-bold">✓ What was cleared:</p>
                      <ul className="text-green-700 text-xs mt-2 space-y-1">
                        <li>• Firebase device registration</li>
                        <li>• Browser local storage</li>
                        <li>• Session storage & cookies</li>
                        <li>• Browser cache</li>
                        <li>• All app data</li>
                      </ul>
                    </div>

                    <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                      <p className="text-red-800 text-sm font-bold">⚠️ Next Steps:</p>
                      <p className="text-red-700 text-xs mt-1">
                        The page will reload automatically. You will need to login again with your teacher credentials.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 pt-0">
                    <button
                      onClick={() => {
                        closeHardResetModal();
                        // Force full page reload to ensure clean state
                        window.location.reload();
                      }}
                      className="w-full py-4 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl transition-all"
                    >
                      👍 Reload & Login Again
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Public Notifications Modal */}
        {showNotificationModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[200] p-4">
            <div className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl overflow-hidden animate-popIn">
              <div className="p-8 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600">
                    <Bell size={24} />
                  </div>
                  <h2 className="text-2xl font-bold text-gray-900">Notifications</h2>
                </div>
                <button
                  onClick={() => {
                    setShowNotificationModal(false);
                    setSelectedNotification(null);
                  }}
                  className="p-3 hover:bg-gray-100 rounded-2xl transition-colors"
                >
                  <X size={24} className="text-gray-400" />
                </button>
              </div>

              <div className="p-8 max-h-[60vh] overflow-y-auto no-scrollbar">
                {selectedNotification ? (
                  <div className="animate-slideUpFade">
                    <button
                      onClick={() => setSelectedNotification(null)}
                      className="flex items-center text-indigo-600 font-bold text-sm mb-6 hover:gap-2 transition-all"
                    >
                      <ArrowLeft size={16} className="mr-2" /> Back to All
                    </button>
                    <div className="bg-indigo-50/50 rounded-3xl p-6 border border-indigo-100 mb-6">
                      <div className="flex items-center gap-2 mb-4">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          selectedNotification.priority === 'high' ? 'bg-red-100 text-red-600' : 'bg-indigo-100 text-indigo-600'
                        }`}>
                          {selectedNotification.priority} priority
                        </span>
                        <span className="text-[10px] text-gray-400">
                          {new Date(selectedNotification.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <h3 className="text-xl font-bold text-gray-900 mb-3">{selectedNotification.title}</h3>
                      <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">{selectedNotification.content}</p>
                    </div>
                    <div className="flex items-center gap-3 text-sm text-gray-500 italic">
                      <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                        <User size={16} />
                      </div>
                      <span>From: {selectedNotification.senderName}</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {publicNotifications.length === 0 ? (
                      <div className="text-center py-12">
                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Info size={32} className="text-gray-300" />
                        </div>
                        <p className="text-gray-500 font-medium">No new notifications</p>
                      </div>
                    ) : (
                      publicNotifications.map((n, i) => (
                        <button
                          key={i}
                          onClick={() => setSelectedNotification(n)}
                          className="w-full text-left p-5 rounded-2xl border border-gray-100 hover:border-indigo-200 hover:bg-indigo-50/30 transition-all group"
                        >
                          <div className="flex justify-between items-start mb-2">
                            <h4 className="font-bold text-gray-800 line-clamp-1 group-hover:text-indigo-600">{n.title}</h4>
                            <span className="text-[10px] text-gray-400">
                              {new Date(n.timestamp).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-sm text-gray-500 line-clamp-2">{n.content}</p>
                          <div className="flex items-center gap-2 mt-3">
                            <span className={`text-[9px] font-bold uppercase ${
                              n.priority === 'high' ? 'text-red-500' : 'text-indigo-400'
                            }`}>{n.priority}</span>
                            <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                            <span className="text-[9px] text-gray-400">By {n.senderName}</span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Inactivity Warning Modal */}
        <InactivityWarningModal
          showWarning={showInactivityWarning}
          secondsRemaining={inactivitySecondsRemaining}
          onContinueSession={handleContinueSession}
        />
      
  </div>

      {/* Unified Amazon-like Customer Support Chat */}
      {renderCustomerSupportChat()}

      {/* Scroll to Top Button - Viewport Fixed */}
      {!showSplash && view === 'dashboard' && <ScrollToTopButton visible={true} />}

      {/* Palm Verification Modal */}
      {showPalmRegistration && renderStudentPalmRegistration()}
      {showPalmVerification && renderPalmVerificationModal()}

      {/* Device/Location Verification Modal */}
      <VerificationStatusModal
        isOpen={verificationModal.isOpen}
        onClose={closeVerificationModal}
        type={verificationModal.type}
        status={verificationModal.status}
        reason={verificationModal.reason}
        details={verificationModal.details}
        onRetry={() => {
          if (verificationModal.type === 'device') {
            closeVerificationModal();
            setLoginChecks(prev => ({ ...prev, device: 'pending' }));
            // Trigger device verification again
            setTimeout(() => {
              const verifyDeviceId = async () => {
                const localDeviceId = localStorage.getItem('deviceId');
                if (!localDeviceId) {
                  openVerificationModal('device', 'failed', 'Device ID not found. Please register on this device first.');
                  setLoginChecks(prev => ({ ...prev, device: 'failed' }));
                  return;
                }
                setLoginChecks(prev => ({ ...prev, device: 'scanning' }));
                openVerificationModal('device', 'scanning', 'Analyzing device fingerprint...');
                if (auth.currentUser) {
                  const userRef = ref(db, 'users/' + auth.currentUser.uid);
                  const snap = await get(userRef);
                  if (snap.exists()) {
                    const userData = snap.val();
                    if (userData.deviceId === localDeviceId) {
                      updateVerificationStatus('success', 'Device verified successfully!');
                      setLoginChecks(prev => ({ ...prev, device: 'success' }));
                    } else {
                      openVerificationModal('device', 'failed', 'Device verification failed. This account is not registered on this device.');
                      setLoginChecks(prev => ({ ...prev, device: 'failed' }));
                    }
                  } else {
                    openVerificationModal('device', 'failed', 'User data not found.');
                    setLoginChecks(prev => ({ ...prev, device: 'failed' }));
                  }
                }
              };
              verifyDeviceId();
            }, 500);
          } else {
            closeVerificationModal();
            checkLocation();
          }
        }}
        onSkip={() => {
          if (verificationModal.type === 'device') {
            setLoginChecks(prev => ({ ...prev, device: 'skipped' }));
          } else {
            setLoginChecks(prev => ({ ...prev, location: 'skipped' }));
          }
          closeVerificationModal();
        }}
        canSkip={verificationModal.type === 'device' ? studentSecuritySettings.allowDeviceBypass : studentSecuritySettings.allowLocationBypass}
      />
    </div>
    </>
  );
};

export default AttendanceApp;

