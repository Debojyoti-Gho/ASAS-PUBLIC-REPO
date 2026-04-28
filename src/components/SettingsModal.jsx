import React, { useState, useEffect, useRef } from 'react';
import {
  X, User, Mail, Phone, Building2, FileText, Camera, Trash2,
  Fingerprint, Shield, CheckCircle, AlertCircle, Loader, Save,
  Smartphone, Plus, Send, Calendar, RefreshCw, Lock, Unlock, Nfc, Sparkles, ShieldCheck, Clock, ChevronRight, Globe, AlertTriangle, Hand
} from 'lucide-react';
import { ref, get, update, set, onValue, push } from 'firebase/database';
import { db, auth } from '../firebaseConfig';
import { signOut, browserLocalPersistence, browserSessionPersistence, setPersistence } from 'firebase/auth';
import {
  updateTeacherProfile,
  updateProfileImage,
  removeProfileImage,
  getDefaultAvatar,
  saveFingerprintCredential,
  removeFingerprintCredential,
  getSemesterTimeline,
  updateSemesterTimeline,
  deleteSemesterTimeline,
  registerTOTP2FA,
  verifyAndEnableTOTP2FA,
  disableTOTP2FA,
  isTOTP2FAEnabled,
  trustDevice,
  isDeviceTrusted
} from '../profileService';
import { checkShortCodeAvailability, validateShortCodeFormat } from '../shortCodeService';
import {
  triggerAutomaticSemesterUpdates,
  checkSemesterEndDates,
  getSemesterProgressionPreview,
  manuallyTriggerSemesterUpdates,
  getSemesterUpdateHistory,
  revertSemesterUpdates
} from '../semesterAutoUpdateService';
import {
  registerFingerprint,
  isFingerprintAvailable
} from '../fingerprintAuth';
import {
  generateDeviceRegistrationToken
} from '../authService';
import {
  sendDeviceRegistrationEmail,
  sendTeacherSecurityNotificationEmail,
  sendRegistrationClosingEmails
} from '../emailService';
import SemesterProgressionPreview from './SemesterProgressionPreview';
import ModernProgressBar from './ModernProgressBar';
import SessionTimer from './SessionTimer';

const SettingsModal = ({ isOpen, onClose, teacherData, onProfileUpdate, students = [], setView, onLogout, onPalmRegistration, activeTab: externalActiveTab, onTabChange }) => {
  const [activeTab, setActiveTab] = useState('profile');

  useEffect(() => {
    if (externalActiveTab) {
      setActiveTab(externalActiveTab);
    }
  }, [externalActiveTab]);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    if (onTabChange) {
      onTabChange(tabId);
    }
  };
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [fingerprintAvailable, setFingerprintAvailable] = useState(false);
  const [fingerprintRegistered, setFingerprintRegistered] = useState(false);
  const [shortCodeValidation, setShortCodeValidation] = useState({
    checked: false,
    available: true,
    message: '',
    suggestions: []
  });

  // TOTP 2FA states
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSecret, setTotpSecret] = useState(null);
  const [totpQRCode, setTotpQRCode] = useState(null);
  const [showTotpSetup, setShowTotpSetup] = useState(false);
  const [totpVerificationCode, setTotpVerificationCode] = useState('');

  // Session Management State
  const [sessionManagementEnabled, setSessionManagementEnabled] = useState(true);

  // Tap to Attend State
  const [tapToAttendEnabled, setTapToAttendEnabled] = useState(false);

  // Trust This Device State
  const [isTrusted, setIsTrusted] = useState(false);
  const [showTrustConfirm, setShowTrustConfirm] = useState(false);

  // Google Login State
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(false);
  const [googleLoginBypassEnabled, setGoogleLoginBypassEnabled] = useState(false);
  const [isSavingGoogleToggle, setIsSavingGoogleToggle] = useState(false);

  // Teacher Login Bypass States
  const [teacherDeviceCheckEnabled, setTeacherDeviceCheckEnabled] = useState(true);
  const [teacherFingerprintCheckEnabled, setTeacherFingerprintCheckEnabled] = useState(true);
  const [teacherOtpCheckEnabled, setTeacherOtpCheckEnabled] = useState(true);

  // System-wide Teacher Security States (Admin only)
  const [systemTeacherDeviceCheckEnabled, setSystemTeacherDeviceCheckEnabled] = useState(true);
  const [systemTeacherFingerprintCheckEnabled, setSystemTeacherFingerprintCheckEnabled] = useState(true);
  const [systemTeacherOtpCheckEnabled, setSystemTeacherOtpCheckEnabled] = useState(true);
  
  const [maintenanceModeEnabled, setMaintenanceModeEnabled] = useState(false);
  const [maintenanceDuration, setMaintenanceDuration] = useState(30);
  const [maintenanceEndTime, setMaintenanceEndTime] = useState(null);
  
  // Maintenance Mode Settings (Admin only)
  const [maintenanceSettings, setMaintenanceSettings] = useState({
    allowAllTeachers: false,
    allowedStudents: [],
    allowedStudentEmails: []
  });
  const [showMaintenanceSettings, setShowMaintenanceSettings] = useState(false);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedStudentEmails, setSelectedStudentEmails] = useState([]);
  const [addingStudentEmail, setAddingStudentEmail] = useState('');

  // NFC Login Only State
  const [nfcLoginOnly, setNfcLoginOnly] = useState(false);

  // Student Registration States
  const [registrationDisabled, setRegistrationDisabled] = useState(false);
  const [registrationDuration, setRegistrationDuration] = useState(60); // Default 60 minutes
  const [registrationEndTime, setRegistrationEndTime] = useState(null);

  // Portrait Warning State
  const [portraitWarningEnabled, setPortraitWarningEnabled] = useState(true);

  const fileInputRef = useRef(null);

  // Profile form state
   const [profileForm, setProfileForm] = useState({
     name: '',
     email: '',
     phone: '',
     department: '',
     bio: '',
     expertise: '',
     shortCode: '',
     photoBase64: ''
   });

  // Semester timeline state
  const [semesterForm, setSemesterForm] = useState({
    semesters: {} // { '2024-odd': { startDate: '', endDate: '', name: '' }, '2024-even': { ... } }
  });
  const [loadingSemester, setLoadingSemester] = useState(false);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear().toString());

  // Automatic semester update states
  const [autoUpdateState, setAutoUpdateState] = useState({
    checkingUpdates: false,
    triggeringUpdates: false,
    lastCheckResult: null,
    endedSemesters: [],
    hasEndedSemesters: false,
    updateResult: null
  });

  // Update history states
  const [historyState, setHistoryState] = useState({
    loadingHistory: false,
    history: [],
    reverting: false,
    revertResult: null
  });

  // Bulk group update state
  const [bulkGroupUpdateState, setBulkGroupUpdateState] = useState({
    isProcessing: false,
    result: null
  });

  // Bulk NFC card update state
  const [bulkNfcCardUpdateState, setBulkNfcCardUpdateState] = useState({
    isProcessing: false,
    result: null
  });

  // Email Progress State
  const [emailProgress, setEmailProgress] = useState({
    isVisible: false,
    progress: 0,
    total: 0,
    title: 'Sending Emails',
    subtitle: ''
  });

  // Teacher NFC card state
  const [teacherNfcCardId, setTeacherNfcCardId] = useState('');
  const [teacherNfcChipSerialNumber, setTeacherNfcChipSerialNumber] = useState('');
  const [teacherNfcCardRegistered, setTeacherNfcCardRegistered] = useState(false);
  const [pendingNfcCardSave, setPendingNfcCardSave] = useState(false);

  // Teacher palm biometric state
  const [teacherPalmEnrollmentData, setTeacherPalmEnrollmentData] = useState(null);
  const [palmUpdateAllowed, setPalmUpdateAllowed] = useState(false);

  // Available subjects for expertise selection
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [showSubjectDropdown, setShowSubjectDropdown] = useState(false);
  const dropdownRef = useRef(null);

  // Helper to send security notification email
  const sendSecurityAlert = async (settingName, newValue, actionDetails = '') => {
    if (!teacherData?.email) return;
    try {
      await sendTeacherSecurityNotificationEmail({
        email: teacherData.email,
        teacherName: teacherData.profile?.name || 'Teacher',
        settingName,
        newValue: newValue ? 'ENABLED / ACTIVE' : 'DISABLED / INACTIVE',
        actionDetails,
        deviceId: localStorage.getItem('deviceId') || 'Unknown Device',
        location: 'Teacher Dashboard Settings'
      });
    } catch (error) {
      console.error('Error sending security alert email:', error);
    }
  };

  // Check device trust status
  useEffect(() => {
    const checkTrustStatus = async () => {
      if (teacherData?.uid) {
        const trusted = await isDeviceTrusted(teacherData.uid);
        setIsTrusted(trusted);
      }
    };
    if (isOpen && teacherData) {
      checkTrustStatus();
    }
  }, [isOpen, teacherData]);

  // Check student registration status
  useEffect(() => {
    if (isOpen) {
      const regDisabledRef = ref(db, 'settings/registrationDisabled');
      const regEndTimeRef = ref(db, 'settings/registrationEndTime');
      const regDurationRef = ref(db, 'settings/registrationDuration');
      
      const unsubDisabled = onValue(regDisabledRef, (snapshot) => {
        setRegistrationDisabled(snapshot.val() === true);
      });
      
      const unsubEndTime = onValue(regEndTimeRef, (snapshot) => {
        setRegistrationEndTime(snapshot.val());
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
    }
  }, [isOpen]);

  // Load profile data when modal opens
  useEffect(() => {
    if (isOpen && teacherData) {
      setProfileForm({
        name: teacherData.profile?.name || '',
        email: teacherData.email || '',
        phone: teacherData.profile?.phone || '',
        department: teacherData.profile?.department || '',
        bio: teacherData.profile?.bio || '',
        expertise: teacherData.profile?.expertise || '',
        shortCode: teacherData.profile?.shortCode || '',
        photoBase64: teacherData.profile?.photoBase64 || ''
      });
      // Check for fingerprints (support both legacy and new format)
      const hasFingerprints = (teacherData.fingerprintCredentials && teacherData.fingerprintCredentials.length > 0) ||
                             !!teacherData.fingerprintCredentialId;
      setFingerprintRegistered(hasFingerprints);
    }
  }, [isOpen, teacherData]);

  // Check fingerprint availability
  useEffect(() => {
    const checkFingerprint = async () => {
      const available = await isFingerprintAvailable();
      setFingerprintAvailable(available);
    };
    if (isOpen) {
      checkFingerprint();
    }
  }, [isOpen]);

  // Check TOTP 2FA status
  useEffect(() => {
    const checkTOTPStatus = async () => {
      if (teacherData?.uid) {
        const result = await isTOTP2FAEnabled(teacherData.uid);
        if (result.success) {
          setTotpEnabled(result.enabled);
        }
      }
    };
    if (isOpen && teacherData) {
      checkTOTPStatus();
    }
  }, [isOpen, teacherData]);

  // Load teacher palm biometric data
  useEffect(() => {
    if (isOpen && teacherData?.uid) {
      const teacherRef = ref(db, `teachers/${teacherData.uid}`);
      const unsubscribe = onValue(teacherRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          if (data.palmBiometric) {
            setTeacherPalmEnrollmentData(data.palmBiometric);
            setPalmUpdateAllowed(data.palmUpdateAllowed || false);
          } else {
            setTeacherPalmEnrollmentData(null);
          }
        }
      });
      return () => unsubscribe();
    }
  }, [isOpen, teacherData]);

  // Check session management status
  useEffect(() => {
    if (isOpen) {
      const settingsRef = ref(db, 'settings/sessionManagementEnabled');
      const unsubscribe = onValue(settingsRef, (snapshot) => {
        const val = snapshot.val();
        setSessionManagementEnabled(val !== false);
      });
      return () => unsubscribe();
    }
  }, [isOpen]);

  // Check Google login status
  useEffect(() => {
    if (isOpen && teacherData?.uid) {
      const teacherRef = ref(db, `teachers/${teacherData.uid}`);
      const unsubscribe = onValue(teacherRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          setGoogleLoginEnabled(data.googleLoginEnabled === true);
          setGoogleLoginBypassEnabled(data.googleLoginBypassEnabled === true);
        }
      });
      return () => unsubscribe();
    }
  }, [isOpen, teacherData?.uid]);

  // Check tap to attend status
  useEffect(() => {
    if (isOpen && teacherData?.uid) {
      const tapToAttendRef = ref(db, `teachers/${teacherData.uid}/settings/tapToAttendEnabled`);
      const unsubscribe = onValue(tapToAttendRef, (snapshot) => {
        const val = snapshot.val();
        setTapToAttendEnabled(val === true);
      });
      return () => unsubscribe();
    }
  }, [isOpen, teacherData?.uid]);

  // Check NFC login only status
  useEffect(() => {
    if (isOpen && teacherData?.uid) {
      const nfcLoginOnlyRef = ref(db, `teachers/${teacherData.uid}/settings/nfcLoginOnly`);
      const unsubscribe = onValue(nfcLoginOnlyRef, (snapshot) => {
        const val = snapshot.val();
        setNfcLoginOnly(val === true);
      });
      return () => unsubscribe();
    }
  }, [isOpen, teacherData?.uid]);

  // Check portrait warning status
  useEffect(() => {
    if (isOpen && teacherData?.uid) {
      const portraitRef = ref(db, `teachers/${teacherData.uid}/settings/portraitWarningEnabled`);
      const unsubscribe = onValue(portraitRef, (snapshot) => {
        const val = snapshot.val();
        setPortraitWarningEnabled(val !== false);
      });
      return () => unsubscribe();
    }
  }, [isOpen, teacherData?.uid]);

  // Load system-wide teacher login bypass settings (Admin only)
  useEffect(() => {
    if (isOpen && teacherData?.role === 'admin') {
      const settingsRef = ref(db, 'settings/teachers');
      const unsubscribe = onValue(settingsRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          setSystemTeacherDeviceCheckEnabled(data.globalDeviceCheckEnabled !== false);
          setSystemTeacherFingerprintCheckEnabled(data.globalFingerprintCheckEnabled !== false);
          setSystemTeacherOtpCheckEnabled(data.globalOtpCheckEnabled !== false);
        }
      });
      return () => unsubscribe();
    }
  }, [isOpen, teacherData?.role]);

  // Load Maintenance Mode state (Admin only)
  useEffect(() => {
    if (isOpen && teacherData?.role === 'admin') {
      const maintenanceRef = ref(db, 'settings/maintenanceMode');
      const endTimeRef = ref(db, 'settings/maintenanceEndTime');
      const settingsRef = ref(db, 'settings/maintenanceModeSettings');

      const unsubMode = onValue(maintenanceRef, (snapshot) => {
        setMaintenanceModeEnabled(snapshot.val() === true);
      });

      const unsubEndTime = onValue(endTimeRef, (snapshot) => {
        setMaintenanceEndTime(snapshot.val());
      });

      const unsubSettings = onValue(settingsRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          setMaintenanceSettings({
            allowAllTeachers: data.allowAllTeachers || false,
            allowedStudents: data.allowedStudents || [],
            allowedStudentEmails: data.allowedStudentEmails || []
          });
          setSelectedStudentEmails(data.allowedStudentEmails || []);
        } else {
          setMaintenanceSettings({
            allowAllTeachers: false,
            allowedStudents: [],
            allowedStudentEmails: []
          });
          setSelectedStudentEmails([]);
        }
      });

      return () => {
        unsubMode();
        unsubEndTime();
        unsubSettings();
      };
    }
  }, [isOpen, teacherData?.role]);

  const handleToggleRegistration = async () => {
    try {
      setLoading(true);
      const newState = !registrationDisabled;
      const endTime = newState ? Date.now() + (registrationDuration * 60 * 1000) : null;

      const updates = {
        'settings/registrationDisabled': newState,
        'settings/registrationEndTime': endTime,
        'settings/registrationDuration': registrationDuration
      };

      await update(ref(db), updates);

      // Log activity
      const activityRef = ref(db, 'systemLogs');
      await push(activityRef, {
        action: 'TOGGLE_REGISTRATION_TIMER',
        disabled: newState,
        endTime: endTime,
        timestamp: Date.now(),
        teacherId: teacherData.uid,
        teacherName: teacherData.profile?.name || 'Teacher'
      });

      // Automatically send professional emails to all students if registration is being scheduled to close
      if (newState && students.length > 0) {
        setEmailProgress({
          isVisible: true,
          progress: 0,
          total: students.length,
          title: 'Sending Final Call Emails',
          subtitle: `Notifying ${students.length} students about registration closing...`
        });

        sendRegistrationClosingEmails(
          students, 
          teacherData, 
          registrationDuration,
          (progress, total) => {
            setEmailProgress(prev => ({
              ...prev,
              progress,
              total,
              subtitle: `Processed ${progress} of ${total} students...`
            }));
          }
        )
          .then(results => {
            console.log('Registration closing emails results:', results);
            setMessage({
              type: 'success',
              text: `Timer activated and emails sent to ${results.sent} students.`
            });
            // Keep the progress bar visible for a moment if completed successfully
            // The ModernProgressBar usually has a "Continue" button when progress === total
          })
          .catch(err => {
            console.error('Failed to send registration closing emails:', err);
            setEmailProgress(prev => ({
              ...prev,
              isError: true,
              subtitle: 'An error occurred while sending emails.'
            }));
          });
      } else {
        setMessage({
          type: 'success',
          text: `Student registration timer ${newState ? 'activated' : 'deactivated'} successfully.`
        });
      }
    } catch (error) {
      console.error("Error toggling registration:", error);
      setMessage({ type: 'error', text: 'Failed to update registration settings.' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleMaintenanceMode = async () => {
    try {
      setLoading(true);
      const newState = !maintenanceModeEnabled;

      const updates = {
        'settings/maintenanceMode': newState,
      };

      if (newState) {
        updates['settings/maintenanceEndTime'] = Date.now() + (maintenanceDuration * 60 * 1000);
      } else {
        updates['settings/maintenanceEndTime'] = null;
      }

      await update(ref(db), updates);

      // Save maintenance mode settings
      const settingsUpdates = {
        allowAllTeachers: maintenanceSettings.allowAllTeachers,
        allowedStudents: maintenanceSettings.allowedStudents,
        allowedStudentEmails: selectedStudentEmails
      };
      await update(ref(db, 'settings/maintenanceModeSettings'), settingsUpdates);

      // Log activity
      const activityRef = ref(db, 'systemLogs');
      await push(activityRef, {
        action: 'TOGGLE_MAINTENANCE_MODE',
        enabled: newState,
        timestamp: Date.now(),
        adminId: teacherData.uid,
        adminName: teacherData.profile?.name || 'Admin',
        settings: settingsUpdates
      });

      setMessage({
        type: 'success',
        text: `Maintenance mode ${newState ? 'enabled' : 'disabled'} successfully.`
      });
    } catch (error) {
      console.error("Error toggling maintenance mode:", error);
      setMessage({ type: 'error', text: 'Failed to toggle maintenance mode.' });
    } finally {
      setLoading(false);
    }
  };

  // Handle adding student email to allowed list
  const handleAddStudentEmail = async () => {
    if (!addingStudentEmail.trim()) return;

    const normalizedEmail = addingStudentEmail.toLowerCase().trim();
    if (selectedStudentEmails.includes(normalizedEmail)) {
      setMessage({ type: 'error', text: 'This email is already in the allowed list.' });
      return;
    }

    try {
      const newEmails = [...selectedStudentEmails, normalizedEmail];
      setSelectedStudentEmails(newEmails);
      setAddingStudentEmail('');
      setMessage({ type: 'success', text: 'Student email added. Click Save to confirm changes.' });
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to add student email.' });
    }
  };

  // Handle removing student email from allowed list
  const handleRemoveStudentEmail = (email) => {
    const newEmails = selectedStudentEmails.filter(e => e !== email);
    setSelectedStudentEmails(newEmails);
    setMessage({ type: 'success', text: 'Student email removed. Click Save to confirm changes.' });
  };

  // Toggle allow all teachers
  const handleToggleAllowAllTeachers = async () => {
    const newValue = !maintenanceSettings.allowAllTeachers;
    setMaintenanceSettings(prev => ({ ...prev, allowAllTeachers: newValue }));
    setMessage({ type: 'success', text: `All teachers ${newValue ? 'allowed' : 'not allowed'}. Click Save to confirm.` });
  };

  // Save maintenance settings
  const handleSaveMaintenanceSettings = async () => {
    try {
      setLoading(true);
      const settingsUpdates = {
        allowAllTeachers: maintenanceSettings.allowAllTeachers,
        allowedStudents: maintenanceSettings.allowedStudents,
        allowedStudentEmails: selectedStudentEmails
      };
      await update(ref(db, 'settings/maintenanceModeSettings'), settingsUpdates);
      setMaintenanceSettings(settingsUpdates);
      setMessage({ type: 'success', text: 'Maintenance settings saved successfully.' });
    } catch (error) {
      console.error('Error saving maintenance settings:', error);
      setMessage({ type: 'error', text: 'Failed to save maintenance settings.' });
    } finally {
      setLoading(false);
    }
  };

  // Load teacher NFC card data
  useEffect(() => {
    if (isOpen && teacherData?.uid) {
      const teacherNfcRef = ref(db, `teachers/${teacherData.uid}/nfcCard`);
      const unsubscribe = onValue(teacherNfcRef, (snapshot) => {
        if (snapshot.exists()) {
          const nfcCardData = snapshot.val();
          // Support both old format (string) and new format (object)
          if (typeof nfcCardData === 'string') {
            setTeacherNfcCardId(nfcCardData);
            setTeacherNfcChipSerialNumber('');
            setTeacherNfcCardRegistered(true);
          } else {
            setTeacherNfcCardId(nfcCardData.cardId || '');
            setTeacherNfcChipSerialNumber(nfcCardData.chipSerialNumber || '');
            setTeacherNfcCardRegistered(!!nfcCardData.cardId);
          }
        } else {
          setTeacherNfcCardId('');
          setTeacherNfcChipSerialNumber('');
          setTeacherNfcCardRegistered(false);
        }
      });
      return () => unsubscribe();
    }
  }, [isOpen, teacherData?.uid]);

  // Load semester timeline when modal opens
  useEffect(() => {
    if (isOpen) {
      loadSemesterData();
      loadAvailableSubjects();
    }
  }, [isOpen]);

  const loadAvailableSubjects = async () => {
    try {
      const subjectsRef = ref(db, 'subjects');
      const snapshot = await get(subjectsRef);
      if (snapshot.exists()) {
        const subjectsData = snapshot.val();
        const subjectsList = Object.entries(subjectsData).map(([id, name]) => ({
          id,
          name: typeof name === 'string' ? name : name.name
        }));
        setAvailableSubjects(subjectsList);
      }
    } catch (error) {
      console.error('Error loading subjects:', error);
    }
  };

  const loadSemesterData = async () => {
    try {
      const result = await getSemesterTimeline();
      if (result.success && result.data) {
        // Convert the new semesters structure to form format
        const semesters = result.data.semesters || {};
        const formSemesters = {};
        
        Object.entries(semesters).forEach(([key, semester]) => {
          formSemesters[key] = {
            startDate: semester.startDate ? new Date(semester.startDate).toISOString().split('T')[0] : '',
            endDate: semester.endDate ? new Date(semester.endDate).toISOString().split('T')[0] : '',
            name: semester.name || ''
          };
        });
        
        setSemesterForm({
          semesters: formSemesters
        });
      }
    } catch {
      console.error('Error loading semester data');
    }
  };

  // Handle form input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setProfileForm(prev => ({ ...prev, [name]: value }));
    
    // Validate short code format when it changes
    if (name === 'shortCode') {
      validateShortCodeOnChange(value);
    }
  };

  // Validate short code format and availability when it changes
  const validateShortCodeOnChange = async (shortCode) => {
    // Reset validation state
    setShortCodeValidation({
      checked: false,
      available: true,
      message: '',
      suggestions: []
    });

    // Skip validation if short code is empty
    if (!shortCode || !shortCode.trim()) {
      return;
    }

    // Validate format first
    const formatValidation = validateShortCodeFormat(shortCode);
    
    if (!formatValidation.valid) {
      setShortCodeValidation({
        checked: true,
        available: false,
        message: formatValidation.message,
        suggestions: []
      });
      return;
    }

    // Check availability if format is valid
    if (teacherData?.uid) {
      const availability = await checkShortCodeAvailability(shortCode, teacherData.uid);
      setShortCodeValidation({
        checked: true,
        available: availability.available,
        message: availability.available ? 'Short code is available' : availability.message,
        suggestions: availability.available ? [] : availability.suggestions
      });
    }
  };

  // Handle semester form changes
  const handleSemesterChange = (e) => {
    const { name, value } = e.target;
    if (name.startsWith('semester-')) {
      // Handle nested semester changes
      const [action, year, semesterType, field] = name.split('-');
      const semesterKey = `${year}-${semesterType}`;
      
      setSemesterForm(prev => ({
        ...prev,
        semesters: {
          ...prev.semesters,
          [semesterKey]: {
            ...prev.semesters[semesterKey],
            [field]: value
          }
        }
      }));
    } else {
      setSemesterForm(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleToggleExpertise = (subjectName) => {
    setProfileForm(prev => {
      const currentExpertise = prev.expertise ? prev.expertise.split(',').map(s => s.trim()).filter(s => s !== '') : [];
      let newExpertise;
      if (currentExpertise.includes(subjectName)) {
        newExpertise = currentExpertise.filter(s => s !== subjectName);
      } else {
        newExpertise = [...currentExpertise, subjectName];
      }
      return { ...prev, expertise: newExpertise.join(', ') };
    });
  };

  const handleTrustToggle = async () => {
    if (!isTrusted) {
      setShowTrustConfirm(true);
      return;
    }

    setLoading(true);
    const result = await trustDevice(teacherData.uid, false);
    setLoading(false);

    if (result.success) {
      setIsTrusted(false);
      sendSecurityAlert('Trust This Device (Zero Trust)', false, 'Device has been untrusted - secondary security checks will be required');
      setMessage({ type: 'success', text: result.message });
    } else {
      setMessage({ type: 'error', text: result.message });
    }
  };

  const confirmTrust = async () => {
    setLoading(true);
    setShowTrustConfirm(false);
    const result = await trustDevice(teacherData.uid, true);
    setLoading(false);

    if (result.success) {
      setIsTrusted(true);
      sendSecurityAlert('Trust This Device (Zero Trust)', true, 'Device has been trusted - secondary security checks will be bypassed on this specific hardware');
      setMessage({ type: 'success', text: result.message });
    } else {
      setMessage({ type: 'error', text: result.message });
    }
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowSubjectDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handle semester save
  const handleSaveSemester = async () => {
    // Check if at least one semester has both dates filled
    const hasValidSemester = Object.values(semesterForm.semesters).some(
      semester => semester.startDate && semester.endDate
    );

    if (!hasValidSemester) {
      setMessage({ type: 'error', text: 'Please set at least one semester with both start and end dates' });
      return;
    }

    setLoadingSemester(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await updateSemesterTimeline(semesterForm, teacherData.uid);
      if (result.success) {
        setMessage({ type: 'success', text: 'Semester timeline updated successfully! All teachers will see this update.' });
        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 3000);
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoadingSemester(false);
    }
  };

  // Handle semester delete
  const handleDeleteSemester = async () => {
    if (!window.confirm('Are you sure you want to delete the semester timeline? All teachers will see this update.')) {
      return;
    }

    setLoadingSemester(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await deleteSemesterTimeline(teacherData.uid);
      if (result.success) {
        setSemesterForm({
          semesters: {}
        });
        setMessage({ type: 'success', text: 'Semester timeline deleted successfully!' });
        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 3000);
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoadingSemester(false);
    }
  };

  // Handle automatic semester update check
  const handleCheckSemesterUpdates = async () => {
    setAutoUpdateState(prev => ({ ...prev, checkingUpdates: true, message: { type: '', text: '' } }));
    setMessage({ type: '', text: '' });

    try {
      const result = await checkSemesterEndDates();
      if (result.success) {
        setAutoUpdateState(prev => ({
          ...prev,
          checkingUpdates: false,
          hasEndedSemesters: result.hasEndedSemesters,
          endedSemesters: result.endedSemesters,
          lastCheckResult: result
        }));
        
        if (result.hasEndedSemesters) {
          setMessage({ 
            type: 'success', 
            text: `Found ${result.endedSemesters.length} ended semester(s) that may need processing.` 
          });
        } else {
          setMessage({ 
            type: 'success', 
            text: 'No ended semesters found. All students are up to date.' 
          });
        }
      } else {
        setMessage({ type: 'error', text: result.error || 'Failed to check semester updates' });
        setAutoUpdateState(prev => ({ ...prev, checkingUpdates: false }));
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
      setAutoUpdateState(prev => ({ ...prev, checkingUpdates: false }));
    }
  };

  // Handle manual trigger of automatic semester updates
  const handleTriggerSemesterUpdates = async () => {
    setAutoUpdateState(prev => ({ ...prev, triggeringUpdates: true, message: { type: '', text: '' } }));
    setMessage({ type: '', text: '' });

    try {
      const result = await manuallyTriggerSemesterUpdates();
      if (result.success) {
        setAutoUpdateState(prev => ({
          ...prev,
          triggeringUpdates: false,
          updateResult: result
        }));

        if (result.updatedStudents > 0) {
          setMessage({
            type: 'success',
            text: `Successfully updated ${result.updatedStudents} student(s). ${result.failedStudents > 0 ? `${result.failedStudents} failed.` : ''}`
          });
        } else {
          setMessage({
            type: 'success',
            text: result.message || 'No students needed updates at this time.'
          });
        }
      } else {
        setMessage({ type: 'error', text: result.message || 'Failed to trigger semester updates' });
        setAutoUpdateState(prev => ({ ...prev, triggeringUpdates: false }));
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
      setAutoUpdateState(prev => ({ ...prev, triggeringUpdates: false }));
    }
  };

  // Handle loading update history
  const handleLoadUpdateHistory = async () => {
    setHistoryState(prev => ({ ...prev, loadingHistory: true, message: { type: '', text: '' } }));
    setMessage({ type: '', text: '' });

    try {
      const result = await getSemesterUpdateHistory();
      if (result.success) {
        setHistoryState(prev => ({
          ...prev,
          loadingHistory: false,
          history: result.history
        }));

        if (result.count > 0) {
          setMessage({
            type: 'success',
            text: `Found ${result.count} semester update record(s)`
          });
        } else {
          setMessage({
            type: 'info',
            text: 'No semester update history found'
          });
        }
      } else {
        setMessage({ type: 'error', text: result.error || 'Failed to load update history' });
        setHistoryState(prev => ({ ...prev, loadingHistory: false }));
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
      setHistoryState(prev => ({ ...prev, loadingHistory: false }));
    }
  };

  // Handle reverting semester updates
  const handleRevertUpdates = async (revertType, options = {}) => {
    if (!window.confirm('Are you sure you want to revert these semester updates? This action cannot be undone.')) {
      return;
    }

    setHistoryState(prev => ({ ...prev, reverting: true, message: { type: '', text: '' } }));
    setMessage({ type: '', text: '' });

    try {
      const result = await revertSemesterUpdates(revertType, options);
      if (result.success) {
        setHistoryState(prev => ({
          ...prev,
          reverting: false,
          revertResult: result
        }));

        setMessage({
          type: 'success',
          text: `Successfully reverted ${result.revertedStudents} student(s)`
        });

        // Refresh history after revert
        setTimeout(() => {
          handleLoadUpdateHistory();
        }, 2000);

      } else {
        setMessage({ type: 'error', text: result.message || 'Failed to revert updates' });
        setHistoryState(prev => ({ ...prev, reverting: false }));
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
      setHistoryState(prev => ({ ...prev, reverting: false }));
    }
  };

  // Add new semester entry
  const addNewSemester = (year, semesterType) => {
    const semesterKey = `${year}-${semesterType}`;
    setSemesterForm(prev => ({
      ...prev,
      semesters: {
        ...prev.semesters,
        [semesterKey]: {
          startDate: '',
          endDate: '',
          name: `${year} ${(semesterType || "").charAt(0).toUpperCase() + (semesterType || "").slice(1)} Semester`
        }
      }
    }));
  };

  // Handle bulk block/unblock group updates for all students
  const handleBulkGroupUpdate = async (shouldBlock) => {
    const action = shouldBlock ? 'block' : 'unblock';
    const message = shouldBlock
      ? 'Block group updates for all students'
      : 'Allow group updates for all students';

    if (!window.confirm(`Are you sure you want to ${action} group updates for ${students.length} student(s)? This action cannot be easily undone.`)) {
      return;
    }

    setBulkGroupUpdateState(prev => ({ ...prev, isProcessing: true }));
    setMessage({ type: '', text: '' });

    let successCount = 0;
    let failureCount = 0;
    const failures = [];

    try {
      for (const student of students) {
        try {
          const studentRef = ref(db, `users/${student.uid}`);
          await update(studentRef, {
            groupUpdateAllowed: !shouldBlock,
            groupUpdateAllowedChangedAt: new Date().toISOString(),
            groupUpdateAllowedChangedBy: 'teacher-bulk'
          });
          successCount++;
        } catch (error) {
          failureCount++;
          failures.push(`${student.name || student.uid}: ${error.message}`);
        }
      }

      setBulkGroupUpdateState(prev => ({
        ...prev,
        isProcessing: false,
        result: {
          successCount,
          failureCount,
          totalCount: students.length,
          action: action
        }
      }));

      if (failureCount === 0) {
        setMessage({
          type: 'success',
          text: `Successfully ${action}ed group updates for all ${successCount} student(s)`
        });
      } else {
        setMessage({
          type: 'success',
          text: `${action}ed group updates for ${successCount} student(s). ${failureCount} failed.`
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 5000);
    } catch (error) {
      console.error('Error in bulk group update:', error);
      setMessage({ type: 'error', text: 'An error occurred during bulk update. Please try again.' });
      setBulkGroupUpdateState(prev => ({ ...prev, isProcessing: false }));
    }
  };

  // Handle bulk block/unblock NFC card updates for all students
  const handleBulkNfcCardUpdate = async (shouldBlock) => {
    const action = shouldBlock ? 'block' : 'unblock';
    const message = shouldBlock
      ? 'Block NFC card registration for all students'
      : 'Allow NFC card registration for all students';

    if (!window.confirm(`Are you sure you want to ${action} NFC card registration for ${students.length} student(s)? This action cannot be easily undone.`)) {
      return;
    }

    setBulkNfcCardUpdateState(prev => ({ ...prev, isProcessing: true }));
    setMessage({ type: '', text: '' });

    let successCount = 0;
    let failureCount = 0;
    const failures = [];

    try {
      for (const student of students) {
        try {
          const studentRef = ref(db, `users/${student.uid}`);
          await update(studentRef, {
            nfcCardUpdateAllowed: !shouldBlock,
            nfcCardUpdateAllowedChangedAt: new Date().toISOString(),
            nfcCardUpdateAllowedChangedBy: 'teacher-bulk'
          });
          successCount++;
        } catch (error) {
          failureCount++;
          failures.push(`${student.name || student.uid}: ${error.message}`);
        }
      }

      setBulkNfcCardUpdateState(prev => ({
        ...prev,
        isProcessing: false,
        result: {
          successCount,
          failureCount,
          totalCount: students.length,
          action: action
        }
      }));

      if (failureCount === 0) {
        setMessage({
          type: 'success',
          text: `Successfully ${action}ed NFC card registration for all ${successCount} student(s)`
        });
      } else {
        setMessage({
          type: 'success',
          text: `${action}ed NFC card registration for ${successCount} student(s). ${failureCount} failed.`
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 5000);
    } catch (error) {
      console.error('Error in bulk NFC card update:', error);
      setMessage({ type: 'error', text: 'An error occurred during bulk update. Please try again.' });
      setBulkNfcCardUpdateState(prev => ({ ...prev, isProcessing: false }));
    }
  };

  // Remove semester entry
  const removeSemester = (year, semesterType) => {
    const semesterKey = `${year}-${semesterType}`;
    setSemesterForm(prev => {
      const newSemesters = { ...prev.semesters };
      delete newSemesters[semesterKey];
      return {
        ...prev,
        semesters: newSemesters
      };
    });
  };

  // Handle image upload
  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await updateProfileImage(teacherData.uid, file);
      if (result.success) {
        setProfileForm(prev => ({ ...prev, photoBase64: result.photoBase64 }));
        setMessage({ type: 'success', text: 'Profile image updated successfully!' });
        if (onProfileUpdate) {
          onProfileUpdate({ ...teacherData, profile: { ...teacherData.profile, photoBase64: result.photoBase64 } });
        }
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle image removal
  const handleRemoveImage = async () => {
    if (!window.confirm('Are you sure you want to remove your profile image?')) return;

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await removeProfileImage(teacherData.uid);
      if (result.success) {
        setProfileForm(prev => ({ ...prev, photoBase64: '' }));
        setMessage({ type: 'success', text: 'Profile image removed successfully!' });
        if (onProfileUpdate) {
          onProfileUpdate({ ...teacherData, profile: { ...teacherData.profile, photoBase64: '' } });
        }
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle profile save
  const handleSaveProfile = async () => {
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      // Validate short code before saving
      const shortCode = profileForm.shortCode.trim();
      
      if (shortCode) {
        // Check format validation
        const formatValidation = validateShortCodeFormat(shortCode);
        
        if (!formatValidation.valid) {
          setMessage({ type: 'error', text: formatValidation.message });
          setLoading(false);
          return;
        }

        // Check availability
        const availability = await checkShortCodeAvailability(shortCode, teacherData.uid);
        
        if (!availability.available) {
          setMessage({ type: 'error', text: availability.message });
          setLoading(false);
          return;
        }
      }

      const profileData = {
        name: profileForm.name,
        phone: profileForm.phone,
        department: profileForm.department,
        bio: profileForm.bio,
        expertise: profileForm.expertise,
        shortCode: profileForm.shortCode,
        photoBase64: profileForm.photoBase64
      };

      const result = await updateTeacherProfile(teacherData.uid, profileData);
      if (result.success) {
        setMessage({ type: 'success', text: 'Profile updated successfully!' });
        if (onProfileUpdate) {
          onProfileUpdate({ ...teacherData, profile: result.data });
        }
        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 3000);
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle fingerprint registration
  const handleRegisterFingerprint = async () => {
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const credential = await registerFingerprint(
        teacherData.uid,
        teacherData.email,
        profileForm.name || 'Teacher'
      );

      if (credential) {
        // Get current device ID using the same logic as display
        const currentDeviceId = getCurrentDeviceId();

        const result = await saveFingerprintCredential(teacherData.uid, credential.id, currentDeviceId);
        if (result.success) {
          setFingerprintRegistered(true);
          sendSecurityAlert('Fingerprint Authentication', true, `New fingerprint registered from device: ${currentDeviceId}`);
          setMessage({ type: 'success', text: 'Fingerprint registered successfully!' });
          if (onProfileUpdate) {
            // Refresh teacher data to get updated fingerprint credentials
            const updatedData = { ...teacherData };
            const fingerprintCredentials = teacherData.fingerprintCredentials || [];
            const usedDeviceId = result.deviceId || currentDeviceId;
            fingerprintCredentials.push({
              credentialId: credential.id,
              deviceId: usedDeviceId,
              registeredAt: new Date().toISOString()
            });
            updatedData.fingerprintCredentials = fingerprintCredentials;
            onProfileUpdate(updatedData);
          }
        } else {
          setMessage({ type: 'error', text: result.message });
        }
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle fingerprint removal
  const handleRemoveFingerprint = async (credentialId = null) => {
    const confirmMessage = credentialId
      ? 'Are you sure you want to remove this fingerprint?'
      : 'Are you sure you want to remove all fingerprint authentication?';

    if (!window.confirm(confirmMessage)) return;

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await removeFingerprintCredential(teacherData.uid, credentialId);
      if (result.success) {
        setFingerprintRegistered(false);
        sendSecurityAlert('Fingerprint Authentication', false, credentialId ? `Specific fingerprint removed (ID: ${credentialId})` : 'All registered fingerprints removed');
        setMessage({ type: 'success', text: 'Fingerprint removed successfully!' });
        if (onProfileUpdate) {
          // Refresh teacher data to get updated fingerprint credentials
          const updatedData = { ...teacherData };
          if (credentialId) {
            // Remove specific credential
            const fingerprintCredentials = teacherData.fingerprintCredentials || [];
            updatedData.fingerprintCredentials = fingerprintCredentials.filter(
              cred => cred.credentialId !== credentialId
            );
          } else {
            // Remove all credentials
            updatedData.fingerprintCredentials = [];
            updatedData.fingerprintCredentialId = null;
          }
          onProfileUpdate(updatedData);
        }
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle add second device
  const handleAddSecondDevice = async () => {
    if (teacherData?.devices && teacherData.devices.length >= 2) {
      setMessage({ type: 'error', text: 'Maximum of 2 devices allowed per teacher account.' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      // Generate registration token
      const tokenResult = await generateDeviceRegistrationToken(teacherData.uid);
      if (!tokenResult.success) {
        setMessage({ type: 'error', text: tokenResult.message });
        return;
      }

      // Create registration link
      const registrationLink = `${window.location.origin}/register-device?token=${tokenResult.token}`;

      // Send email
      const emailResult = await sendDeviceRegistrationEmail({
        email: teacherData.email,
        link: registrationLink,
        token: tokenResult.token,
        expiresAt: tokenResult.expiresAt,
        teacherName: teacherData.profile?.name || 'Teacher'
      });

      if (emailResult.success) {
        sendSecurityAlert('Device Management', true, 'A secure registration link for a second device has been sent to your email');
        setMessage({
          type: 'success',
          text: 'Registration link sent to your email! Open it on your second device within 10 minutes.'
        });
      } else {
        setMessage({ type: 'error', text: emailResult.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to send registration email. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  // Handle remove device
  const handleRemoveDevice = async (deviceId) => {
    if (!window.confirm(`Are you sure you want to remove this device (${deviceId.slice(0, 8)}...${deviceId.slice(-4)})? This action cannot be undone.`)) {
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const teacherRef = ref(db, `teachers/${teacherData.uid}`);
      const snapshot = await get(teacherRef);

      if (!snapshot.exists()) {
        setMessage({ type: 'error', text: 'Teacher data not found.' });
        return;
      }

      const teacherDataFromDB = snapshot.val();
      const devices = teacherDataFromDB.devices || [];

      // Remove the device
      const updatedDevices = devices.filter(id => id !== deviceId);

      await update(teacherRef, {
        devices: updatedDevices,
        updatedAt: new Date().toISOString()
      });

      sendSecurityAlert('Device Management', false, `A registered device (${deviceId.slice(0, 8)}...) has been removed from your account`);

      setMessage({ type: 'success', text: 'Device removed successfully!' });

      // Update local state
      if (onProfileUpdate) {
        onProfileUpdate({ ...teacherData, devices: updatedDevices });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error removing device:', error);
      setMessage({ type: 'error', text: 'Failed to remove device. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  // Handle palm biometric registration
  const handleStartPalmRegistration = async () => {
    if (onPalmRegistration) {
      onPalmRegistration();
    }
    setMessage({ type: 'info', text: 'Starting palm biometric registration. A verification modal will appear.' });
    setTimeout(() => {
      setMessage({ type: '', text: '' });
    }, 3000);
  };

  // Handle palm biometric deletion
  const handleDeletePalmBiometric = async () => {
    if (!window.confirm('Are you sure you want to delete your registered palm biometric? You can re-register anytime.')) {
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const teacherRef = ref(db, `teachers/${teacherData.uid}`);
      await update(teacherRef, {
        palmBiometric: null,
        'biometrics/palm': false,
        updatedAt: Date.now()
      });

      setTeacherPalmEnrollmentData(null);
      sendSecurityAlert('Palm Biometric Authentication', false, 'Your registered palm biometric has been deleted');
      setMessage({ type: 'success', text: 'Palm biometric successfully deleted!' });

      if (onProfileUpdate) {
        const updatedData = { ...teacherData };
        updatedData.palmBiometric = null;
        if (!updatedData.biometrics) updatedData.biometrics = {};
        updatedData.biometrics.palm = false;
        onProfileUpdate(updatedData);
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error deleting palm biometric:', error);
      setMessage({ type: 'error', text: 'Failed to delete palm biometric. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  // Handle TOTP 2FA setup
  const handleSetupTOTP2FA = async () => {
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await registerTOTP2FA(teacherData.uid, teacherData.email);
      if (result.success) {
        setTotpSecret(result.secret);
        setTotpQRCode(result.qrCodeDataURL);
        setShowTotpSetup(true);
        setMessage({ type: 'success', text: 'TOTP secret generated! Scan the QR code with your authenticator app.' });
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle TOTP verification and enable
  const handleVerifyTOTP2FA = async () => {
    if (!totpVerificationCode || totpVerificationCode.length !== 6) {
      setMessage({ type: 'error', text: 'Please enter a valid 6-digit code.' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await verifyAndEnableTOTP2FA(teacherData.uid, totpVerificationCode);
      if (result.success) {
        setTotpEnabled(true);
        sendSecurityAlert('Two-Factor Authentication (2FA)', true, 'TOTP authenticator app enabled');
        setShowTotpSetup(false);
        setTotpSecret(null);
        setTotpQRCode(null);
        setTotpVerificationCode('');
        setMessage({ type: 'success', text: 'Two-factor authentication enabled successfully!' });
        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 3000);
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle disable TOTP 2FA
  const handleDisableTOTP2FA = async () => {
    if (!window.confirm('Are you sure you want to disable two-factor authentication? This will make your account less secure.')) {
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await disableTOTP2FA(teacherData.uid);
      if (result.success) {
        setTotpEnabled(false);
        sendSecurityAlert('Two-Factor Authentication (2FA)', false, 'Two-factor authentication has been manually disabled');
        setShowTotpSetup(false);
        setTotpSecret(null);
        setTotpQRCode(null);
        setTotpVerificationCode('');
        setMessage({ type: 'success', text: 'Two-factor authentication disabled successfully!' });
        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 3000);
      } else {
        setMessage({ type: 'error', text: result.message });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle cancel TOTP setup
  const handleCancelTOTPSetup = () => {
    setShowTotpSetup(false);
    setTotpSecret(null);
    setTotpQRCode(null);
    setTotpVerificationCode('');
    setMessage({ type: '', text: '' });
  };

  // Handle toggle session management
  const handleToggleSessionManagement = async () => {
    const newValue = !sessionManagementEnabled;
    const confirmMsg = newValue
      ? 'Are you sure you want to enable session management? This will enforce session limits and timeouts for all users.'
      : 'Are you sure you want to disable session management? This will allow unlimited concurrent sessions and disable timeouts for all users.';

    if (!window.confirm(confirmMsg)) return;

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      await set(ref(db, 'settings/sessionManagementEnabled'), newValue);
      sendSecurityAlert('System Session Management', newValue, 'Global setting updated by administrator');
      setMessage({
        type: 'success',
        text: `Session management ${newValue ? 'enabled' : 'disabled'} successfully!`
      });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle toggle tap to attend
  const handleToggleTapToAttend = async () => {
    const newValue = !tapToAttendEnabled;
    const confirmMsg = newValue
      ? 'Are you sure you want to enable Tap to Attend? This will allow NFC card tapping to mark attendance on NFC-enabled mobile devices.'
      : 'Are you sure you want to disable Tap to Attend? NFC card tapping will no longer mark attendance.';

    if (!window.confirm(confirmMsg)) return;

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const tapToAttendRef = ref(db, `teachers/${teacherData.uid}/settings/tapToAttendEnabled`);
      await set(tapToAttendRef, newValue);
      setTapToAttendEnabled(newValue);
      sendSecurityAlert('Tap to Attend', newValue, 'Teacher dashboard feature toggle for NFC-based attendance');
      setMessage({
        type: 'success',
        text: `Tap to Attend ${newValue ? 'enabled' : 'disabled'} successfully!`
      });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle toggle NFC login only
  const handleToggleNfcLoginOnly = async () => {
    const newValue = !nfcLoginOnly;
    const confirmMsg = newValue
      ? 'Are you sure you want to enable NFC Login Only? You will be able to login directly by scanning your NFC card without following the usual login steps.'
      : 'Are you sure you want to disable NFC Login Only? You will need to follow the usual login steps.';

    if (!window.confirm(confirmMsg)) return;

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const nfcLoginOnlyRef = ref(db, `teachers/${teacherData.uid}/settings/nfcLoginOnly`);
      await set(nfcLoginOnlyRef, newValue);
      sendSecurityAlert('NFC Login Only', newValue, 'Teacher-specific direct login bypass toggle');
      setMessage({
        type: 'success',
        text: `NFC Login Only ${newValue ? 'enabled' : 'disabled'} successfully!`
      });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePortraitWarning = async () => {
    if (!teacherData?.uid) return;
    setLoading(true);
    try {
      const newValue = !portraitWarningEnabled;
      const portraitRef = ref(db, `teachers/${teacherData.uid}/settings/portraitWarningEnabled`);
      await set(portraitRef, newValue);
      setPortraitWarningEnabled(newValue);
      setMessage({ type: 'success', text: `Portrait Warning ${newValue ? 'enabled' : 'disabled'} successfully!` });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error toggling Portrait Warning:', error);
      setMessage({ type: 'error', text: 'Failed to update Portrait Warning setting' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleGoogleLogin = async () => {
    if (!teacherData?.uid) return;
    setIsSavingGoogleToggle(true);
    try {
      const newStatus = !googleLoginEnabled;
      await update(ref(db, `teachers/${teacherData.uid}`), {
        googleLoginEnabled: newStatus,
        googleLoginEnabledChangedAt: new Date().toISOString()
      });
      setGoogleLoginEnabled(newStatus);
      setMessage({ 
        type: 'success', 
        text: `Google Login ${newStatus ? 'activated' : 'deactivated'} as an alternative` 
      });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error toggling Google Login:', error);
      setMessage({ type: 'error', text: 'Failed to update Google Login setting' });
    } finally {
      setIsSavingGoogleToggle(false);
    }
  };

  const handleToggleGoogleLoginBypass = async () => {
    if (!teacherData?.uid) return;
    setIsSavingGoogleToggle(true);
    try {
      const newStatus = !googleLoginBypassEnabled;
      await update(ref(db, `teachers/${teacherData.uid}`), {
        googleLoginBypassEnabled: newStatus,
        googleLoginBypassEnabledChangedAt: new Date().toISOString()
      });
      setGoogleLoginBypassEnabled(newStatus);
      setMessage({ 
        type: 'success', 
        text: `Security bypass for Google Login ${newStatus ? 'enabled' : 'disabled'}` 
      });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error toggling Google Login bypass:', error);
      setMessage({ type: 'error', text: 'Failed to update security bypass setting' });
    } finally {
      setIsSavingGoogleToggle(false);
    }
  };

  const handleToggleTeacherDeviceCheck = async () => {
    if (!teacherData?.uid) return;
    setLoading(true);
    try {
      const newValue = !teacherDeviceCheckEnabled;
      const settingsRef = ref(db, `teachers/${teacherData.uid}/settings/globalDeviceCheckEnabled`);
      await set(settingsRef, newValue);
      setTeacherDeviceCheckEnabled(newValue);
      sendSecurityAlert('Device ID Check (Bypass)', newValue, 'Personal login verification requirement');
      setMessage({ type: 'success', text: `Device check ${newValue ? 'enabled' : 'disabled (bypassed)'} successfully!` });
    } catch (error) {
      console.error('Error updating device check status:', error);
      setMessage({ type: 'error', text: 'Failed to update security setting' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleTeacherFingerprintCheck = async () => {
    if (!teacherData?.uid) return;
    setLoading(true);
    try {
      const newValue = !teacherFingerprintCheckEnabled;
      const settingsRef = ref(db, `teachers/${teacherData.uid}/settings/globalFingerprintCheckEnabled`);
      await set(settingsRef, newValue);
      setTeacherFingerprintCheckEnabled(newValue);
      sendSecurityAlert('Fingerprint Check (Bypass)', newValue, 'Personal login verification requirement');
      setMessage({ type: 'success', text: `Fingerprint check ${newValue ? 'enabled' : 'disabled (bypassed)'} successfully!` });
    } catch (error) {
      console.error('Error updating fingerprint check status:', error);
      setMessage({ type: 'error', text: 'Failed to update security setting' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleTeacherOtpCheck = async () => {
    if (!teacherData?.uid) return;
    setLoading(true);
    try {
      const newValue = !teacherOtpCheckEnabled;
      const settingsRef = ref(db, `teachers/${teacherData.uid}/settings/globalOtpCheckEnabled`);
      await set(settingsRef, newValue);
      setTeacherOtpCheckEnabled(newValue);
      sendSecurityAlert('OTP Verification (Bypass)', newValue, 'Personal login verification requirement');
      setMessage({ type: 'success', text: `OTP check ${newValue ? 'enabled' : 'disabled (bypassed)'} successfully!` });
    } catch (error) {
      console.error('Error updating OTP check status:', error);
      setMessage({ type: 'error', text: 'Failed to update security setting' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSystemTeacherDeviceCheck = async () => {
    if (teacherData?.role !== 'admin') return;
    setLoading(true);
    try {
      const newValue = !systemTeacherDeviceCheckEnabled;
      const settingsRef = ref(db, 'settings/teachers/globalDeviceCheckEnabled');
      await set(settingsRef, newValue);
      setSystemTeacherDeviceCheckEnabled(newValue);
      sendSecurityAlert('System-wide Device Check', newValue, 'Global teacher login verification requirement');
      setMessage({ type: 'success', text: `System-wide device check ${newValue ? 'enabled' : 'disabled'} for all teachers!` });
    } catch (error) {
      console.error('Error updating system device check:', error);
      setMessage({ type: 'error', text: 'Failed to update system-wide setting' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSystemTeacherFingerprintCheck = async () => {
    if (teacherData?.role !== 'admin') return;
    setLoading(true);
    try {
      const newValue = !systemTeacherFingerprintCheckEnabled;
      const settingsRef = ref(db, 'settings/teachers/globalFingerprintCheckEnabled');
      await set(settingsRef, newValue);
      setSystemTeacherFingerprintCheckEnabled(newValue);
      sendSecurityAlert('System-wide Fingerprint Check', newValue, 'Global teacher login verification requirement');
      setMessage({ type: 'success', text: `System-wide fingerprint check ${newValue ? 'enabled' : 'disabled'} for all teachers!` });
    } catch (error) {
      console.error('Error updating system fingerprint check:', error);
      setMessage({ type: 'error', text: 'Failed to update system-wide setting' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSystemTeacherOtpCheck = async () => {
    if (teacherData?.role !== 'admin') return;
    setLoading(true);
    try {
      const newValue = !systemTeacherOtpCheckEnabled;
      const settingsRef = ref(db, 'settings/teachers/globalOtpCheckEnabled');
      await set(settingsRef, newValue);
      setSystemTeacherOtpCheckEnabled(newValue);
      sendSecurityAlert('System-wide OTP Verification', newValue, 'Global teacher login verification requirement');
      setMessage({ type: 'success', text: `System-wide OTP verification ${newValue ? 'enabled' : 'disabled'} for all teachers!` });
    } catch (error) {
      console.error('Error updating system OTP check:', error);
      setMessage({ type: 'error', text: 'Failed to update system-wide setting' });
    } finally {
      setLoading(false);
    }
  };

  // Handle teacher NFC card scanning
  const handleScanTeacherNfcCard = async () => {
    if (!('NDEFReader' in window)) {
      setMessage({ type: 'error', text: 'NFC is not supported on this device or browser.' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const ndef = new NDEFReader();
      await ndef.scan();

      ndef.addEventListener('reading', ({ serialNumber, message }) => {
        // Capture the unique chip serial number (hardware-based, cannot be cloned)
        const chipSerialNumber = serialNumber ? serialNumber.replace(/:/g, '').toUpperCase() : '';
        
        // Extract the NFC card ID from the message
        const record = message.records[0];
        let nfcCardId = '';
        
        if (record.recordType === 'text') {
          const textDecoder = new TextDecoder(record.encoding);
          nfcCardId = textDecoder.decode(record.data);
        } else if (record.recordType === 'url') {
          const textDecoder = new TextDecoder();
          const url = textDecoder.decode(record.data);
          nfcCardId = url || record.id;
        } else {
          nfcCardId = record.id || `nfc-${Date.now()}`;
        }
        
        // Store both the card ID and the chip serial number
        setTeacherNfcCardId(nfcCardId);
        setTeacherNfcChipSerialNumber(chipSerialNumber);
        setPendingNfcCardSave(true);
        setMessage({ 
          type: 'success', 
          text: 'NFC chip detected! Click "Save NFC Card" to register it. This chip cannot be cloned.' 
        });
        setLoading(false);
      });

      ndef.addEventListener('readingerror', () => {
        setMessage({ type: 'error', text: 'Failed to read NFC card. Please try again.' });
        setLoading(false);
      });

      // Timeout after 30 seconds
      setTimeout(() => {
        ndef.stop();
        if (loading) {
          setMessage({ type: 'error', text: 'NFC scan timed out. Please try again.' });
          setLoading(false);
        }
      }, 30000);

    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to start NFC scan. Make sure NFC is enabled on your device.' });
      setLoading(false);
    }
  };

  // Handle save teacher NFC card
  const handleSaveTeacherNfcCard = async () => {
    if (!teacherNfcCardId.trim()) {
      setMessage({ type: 'error', text: 'Please scan an NFC card to register.' });
      return;
    }

    if (!teacherNfcChipSerialNumber.trim()) {
      setMessage({ type: 'error', text: 'Could not capture chip serial number. Please scan again.' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const teacherNfcRef = ref(db, `teachers/${teacherData.uid}/nfcCard`);
      const nfcData = {
        cardId: teacherNfcCardId.trim(),
        chipSerialNumber: teacherNfcChipSerialNumber.trim(),
        registeredAt: new Date().toISOString(),
        registeredBy: 'teacher'
      };
      await set(teacherNfcRef, nfcData);
      setTeacherNfcCardRegistered(true);
      setPendingNfcCardSave(false);
      sendSecurityAlert('NFC Access Card', true, `Hardware card registered (Chip Serial: ${teacherNfcChipSerialNumber})`);
      setMessage({ type: 'success', text: 'NFC access card registered successfully! This specific chip is now linked to your account.' });
      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to save NFC card. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  // Handle remove teacher NFC card
  const handleRemoveTeacherNfcCard = async () => {
    if (!window.confirm('Are you sure you want to remove your NFC access card? This will unlink the chip from your account.')) {
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const teacherNfcRef = ref(db, `teachers/${teacherData.uid}/nfcCard`);
      await set(teacherNfcRef, null);
      setTeacherNfcCardId('');
      setTeacherNfcChipSerialNumber('');
      setTeacherNfcCardRegistered(false);
      setPendingNfcCardSave(false);
      sendSecurityAlert('NFC Access Card', false, 'Hardware card unregistered/removed from account');
      setMessage({ type: 'success', text: 'NFC access card removed successfully!' });
      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to remove NFC card. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const displayImage = profileForm.photoBase64 || auth.currentUser?.photoURL || getDefaultAvatar(profileForm.name || 'User');

  // Get current device ID from sessionStorage or teacherData
  const getCurrentDeviceId = () => {
    // First try sessionStorage
    const sessionDeviceId = sessionStorage.getItem('teacherDeviceId');
    if (sessionDeviceId) {
      return sessionDeviceId;
    }
    
    // Fall back to teacherData
    return teacherData?.deviceId;
  };

  const currentDeviceId = getCurrentDeviceId();

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-fadeIn">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden animate-slideUp mx-2 sm:mx-0">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-4 sm:p-6 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              Settings
              {teacherData?.role === 'admin' && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/20 text-white border border-white/30 backdrop-blur-sm animate-pulse">
                  <Shield className="w-3 h-3 mr-1" />
                  Admin
                </span>
              )}
            </h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 bg-gray-50 overflow-x-auto">
          <button
            onClick={() => handleTabChange('profile')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'profile'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <User className="w-4 h-4" />
              <span>Profile</span>
            </div>
          </button>
          <button
            onClick={() => handleTabChange('semester')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'semester'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <Calendar className="w-4 h-4" />
              <span>Semester</span>
            </div>
          </button>
          <button
            onClick={() => handleTabChange('auto-updates')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'auto-updates'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <RefreshCw className="w-4 h-4" />
              <span>Auto Updates</span>
            </div>
          </button>
          <button
            onClick={() => handleTabChange('history')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'history'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <Calendar className="w-4 h-4" />
              <span>Update History</span>
            </div>
          </button>
          <button
            onClick={() => handleTabChange('security')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'security'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <Shield className="w-4 h-4" />
              <span>Security</span>
            </div>
          </button>
          <button
            onClick={() => handleTabChange('students')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'students'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <Lock className="w-4 h-4" />
              <span>Students</span>
            </div>
          </button>
          <button
            onClick={() => handleTabChange('tap-to-attend')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'tap-to-attend'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <Smartphone className="w-4 h-4" />
              <span>Tap to Attend</span>
            </div>
          </button>
          <button
            onClick={() => handleTabChange('zta')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'zta'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <ShieldCheck className="w-4 h-4" />
              <span>ZTA</span>
            </div>
          </button>
          <button
            onClick={() => handleTabChange('session')}
            className={`flex-1 px-6 py-4 font-semibold transition-all whitespace-nowrap ${
              activeTab === 'session'
                ? 'text-indigo-600 border-b-2 border-indigo-600 bg-white'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center justify-center space-x-2">
              <Clock className="w-4 h-4" />
              <span>Session</span>
            </div>
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
          {/* Message Display */}
          {message.text && (
            <div className={`mb-4 p-4 rounded-lg flex items-center space-x-2 ${
              message.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
            }`}>
              {message.type === 'success' ? (
                <CheckCircle className="w-5 h-5" />
              ) : (
                <AlertCircle className="w-5 h-5" />
              )}
              <span className="text-sm font-medium">{message.text}</span>
            </div>
          )}

          {/* Profile Tab */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              {/* Profile Image */}
              <div className="flex flex-col items-center space-y-4 flex-shrink-0">
                <div className="relative group flex-shrink-0">
                  <img
                    src={displayImage}
                    alt="Profile"
                    className="w-32 h-32 rounded-full object-cover border-4 border-indigo-100 shadow-lg flex-shrink-0"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-0 right-0 p-2 bg-indigo-600 text-white rounded-full shadow-lg hover:bg-indigo-700 transition-all transform hover:scale-110"
                    disabled={loading}
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </div>
                {profileForm.photoBase64 && (
                  <button
                    onClick={handleRemoveImage}
                    className="text-sm text-red-600 hover:text-red-800 font-medium flex items-center space-x-1"
                    disabled={loading}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Remove Image</span>
                  </button>
                )}
              </div>

              {/* Form Fields */}
              <div className="space-y-4">
                {/* Name */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    <User className="w-4 h-4 inline mr-2" />
                    Full Name
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={profileForm.name}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                    placeholder="Enter your full name"
                  />
                </div>

                {/* Email (Read-only) */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    <Mail className="w-4 h-4 inline mr-2" />
                    Email
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={profileForm.email}
                    readOnly
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-600 cursor-not-allowed"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    <Phone className="w-4 h-4 inline mr-2" />
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={profileForm.phone}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                    placeholder="Enter your phone number"
                  />
                </div>

                {/* Department */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    <Building2 className="w-4 h-4 inline mr-2" />
                    Department
                  </label>
                  <input
                    type="text"
                    name="department"
                    value={profileForm.department}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                    placeholder="e.g., Computer Science"
                  />
                </div>

                {/* Bio */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    <FileText className="w-4 h-4 inline mr-2" />
                    Bio
                  </label>
                  <textarea
                    name="bio"
                    value={profileForm.bio}
                    onChange={handleInputChange}
                    rows={4}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all resize-none"
                    placeholder="Tell us about yourself..."
                  />
                </div>

                {/* Expertise/Subjects Taught */}
                <div className="relative" ref={dropdownRef}>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    <Sparkles className="w-4 h-4 inline mr-2" />
                    Expertise / Subjects Taught
                  </label>
                  
                  <div 
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-transparent transition-all cursor-pointer bg-white"
                    onClick={() => setShowSubjectDropdown(!showSubjectDropdown)}
                  >
                    <div className="flex flex-wrap gap-2 min-h-[24px]">
                      {profileForm.expertise ? (
                        profileForm.expertise.split(',').map(s => s.trim()).filter(s => s !== '').map((subject, idx) => (
                          <span 
                            key={idx}
                            className="bg-indigo-100 text-indigo-700 px-2 py-1 rounded-md text-xs font-medium flex items-center"
                          >
                            {subject}
                            <X 
                              className="w-3 h-3 ml-1 cursor-pointer hover:text-indigo-900" 
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleExpertise(subject);
                              }}
                            />
                          </span>
                        ))
                      ) : (
                        <span className="text-gray-400 text-sm">Select subjects taught...</span>
                      )}
                    </div>
                  </div>

                  {showSubjectDropdown && (
                    <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                      {availableSubjects.length > 0 ? (
                        availableSubjects.map((subject) => {
                          const isSelected = profileForm.expertise?.split(',').map(s => s.trim()).includes(subject.name);
                          return (
                            <div
                              key={subject.id}
                              className={`px-4 py-2 text-sm cursor-pointer hover:bg-indigo-50 flex items-center justify-between ${isSelected ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-700'}`}
                              onClick={() => handleToggleExpertise(subject.name)}
                            >
                              <span>{subject.name}</span>
                              {isSelected && <CheckCircle className="w-4 h-4 text-indigo-600" />}
                            </div>
                          );
                        })
                      ) : (
                        <div className="px-4 py-3 text-sm text-gray-500 italic">No subjects found in Schedule Playground</div>
                      )}
                    </div>
                  )}
                </div>

                {/* Short Code */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    <FileText className="w-4 h-4 inline mr-2" />
                    Short Code
                  </label>
                  <input
                    type="text"
                    name="shortCode"
                    value={profileForm.shortCode}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                    placeholder="Enter a short code (e.g., ABC123)"
                    maxLength="20"
                  />
                  
                  {/* Short Code Validation Feedback */}
                  {shortCodeValidation.checked && (
                    <div className={`mt-2 p-3 rounded-lg text-sm ${
                      shortCodeValidation.available
                        ? 'bg-green-50 text-green-800 border border-green-200'
                        : 'bg-red-50 text-red-800 border border-red-200'
                    }`}>
                      <div className="flex items-start space-x-2">
                        {shortCodeValidation.available ? (
                          <CheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
                        )}
                        <div>
                          <p className="font-medium">{shortCodeValidation.message}</p>
                          
                          {/* Show suggestions if short code is not available */}
                          {!shortCodeValidation.available && shortCodeValidation.suggestions.length > 0 && (
                            <div className="mt-2">
                              <p className="text-xs font-semibold mb-1">Suggested alternatives:</p>
                              <div className="flex flex-wrap gap-2">
                                {shortCodeValidation.suggestions.map((suggestion, index) => (
                                  <button
                                    key={index}
                                    onClick={() => {
                                      setProfileForm(prev => ({ ...prev, shortCode: suggestion }));
                                      // Re-validate with the new suggestion
                                      validateShortCodeOnChange(suggestion);
                                    }}
                                    className="text-xs bg-white border border-indigo-200 text-indigo-700 px-2 py-1 rounded hover:bg-indigo-50 transition-colors cursor-pointer"
                                  >
                                    {suggestion}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* NFC Access Card Registration */}
              <div className="bg-gradient-to-br from-purple-50 to-indigo-50 p-6 rounded-xl border border-purple-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-purple-100 rounded-lg">
                    <Smartphone className="w-8 h-8 text-purple-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      NFC Access Card Registration
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Register your NFC access card for quick identification and access control. This card can be used with NFC-enabled devices for secure authentication.
                    </p>

                    {/* Current NFC Card Status */}
                    {teacherNfcCardRegistered ? (
                      <div className="mb-4">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">Registered NFC Card</h4>
                        <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <CheckCircle className="w-4 h-4 text-green-600" />
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm text-green-800 block">NFC Card Registered</span>
                                  <span className="inline-block px-2 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded">Active</span>
                                </div>
                                <span className="text-xs text-green-600 font-mono">
                                  {'●●●●●●●●●●●●●●●●'}
                                </span>
                              </div>
                            </div>
                            <button
                              onClick={handleRemoveTeacherNfcCard}
                              disabled={loading}
                              className="text-red-600 hover:text-red-800 p-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mb-4">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">Register New NFC Card</h4>
                        <div className="space-y-3">
                          <button
                            onClick={handleScanTeacherNfcCard}
                            disabled={loading}
                            className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-semibold rounded-lg hover:from-purple-700 hover:to-indigo-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                          >
                            {loading ? (
                              <>
                                <Loader className="w-5 h-5 animate-spin" />
                                <span>Scanning...</span>
                              </>
                            ) : (
                              <>
                                <Smartphone className="w-5 h-5" />
                                <span>Scan NFC Card</span>
                              </>
                            )}
                          </button>
                          
                          {pendingNfcCardSave && (
                            <button
                              onClick={handleSaveTeacherNfcCard}
                              disabled={loading}
                              className="w-full py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white font-semibold rounded-lg hover:from-green-700 hover:to-emerald-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                            >
                              {loading ? (
                                <>
                                  <Loader className="w-5 h-5 animate-spin" />
                                  <span>Saving...</span>
                                </>
                              ) : (
                                <>
                                  <Save className="w-5 h-5" />
                                  <span>Save NFC Card</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Information */}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <div className="flex items-start space-x-2">
                        <CheckCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-blue-800">How it works</p>
                          <ul className="text-xs text-blue-700 mt-1 space-y-1">
                            <li>• Tap "Scan NFC Card" to automatically read your card</li>
                            <li>• Your NFC card can be used for secure access and identification</li>
                            <li>• Card data is stored securely and hidden with dots for security</li>
                            <li>• Card can be removed anytime by clicking the trash icon</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Google Authentication Alternative */}
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-6 rounded-xl border border-blue-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <Globe className="w-8 h-8 text-blue-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Google Authentication
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Activate Google Login as a modern alternative to your email and password. Once activated, you can use your Google account to sign in securely.
                    </p>

                    <div className="bg-white/70 p-4 rounded-lg border border-blue-200">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-semibold text-gray-900">Enable Google Login</h4>
                          <p className="text-xs text-gray-600 mt-1">
                            {googleLoginEnabled 
                              ? 'Active: You can login with Google' 
                              : 'Inactive: Traditional email/password only'}
                          </p>
                        </div>
                        <button
                          onClick={handleToggleGoogleLogin}
                          disabled={isSavingGoogleToggle}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                            googleLoginEnabled ? 'bg-indigo-600' : 'bg-gray-400'
                          } disabled:opacity-50`}
                        >
                          <span
                            className={`${
                              googleLoginEnabled ? 'translate-x-6' : 'translate-x-1'
                            } inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ease-in-out`}
                          />
                        </button>
                      </div>

                      {googleLoginEnabled && (
                        <div className="mt-4 pt-4 border-t border-blue-100 flex items-center justify-between">
                          <div className="pr-4">
                            <h4 className="text-sm font-semibold text-gray-900">Bypass Additional Verification</h4>
                            <p className="text-[10px] text-gray-500 mt-1">
                              When enabled, Google Login will skip biometric and OTP checks (Device Verification still required).
                            </p>
                          </div>
                          <button
                            onClick={handleToggleGoogleLoginBypass}
                            disabled={isSavingGoogleToggle}
                            className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                              googleLoginBypassEnabled ? 'bg-amber-500' : 'bg-gray-300'
                            } disabled:opacity-50 flex-shrink-0`}
                          >
                            <span
                              className={`${
                                googleLoginBypassEnabled ? 'translate-x-5' : 'translate-x-1'
                              } inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-200 ease-in-out`}
                            />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Save Button */}
              <button
                onClick={handleSaveProfile}
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-lg hover:from-indigo-700 hover:to-purple-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {loading ? (
                  <>
                    <Loader className="w-5 h-5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-5 h-5" />
                    <span>Save Profile</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Semester Tab */}
          {activeTab === 'semester' && (
            <div className="space-y-6">
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-6 rounded-xl border border-blue-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <Calendar className="w-8 h-8 text-blue-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Multiple Semester Timeline
                    </h3>
                    <p className="text-sm text-gray-600 mb-6">
                      Set semester start and end dates for both odd and even semesters in each year. This timeline will be visible to all teachers and help organize the academic calendar. Any changes will be reflected across all teacher profiles.
                    </p>

                    {/* Year Selection */}
                    <div className="mb-6">
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Academic Year
                      </label>
                      <select
                        value={currentYear}
                        onChange={(e) => setCurrentYear(e.target.value)}
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      >
                        <option value={(new Date().getFullYear() - 1).toString()}>{new Date().getFullYear() - 1}</option>
                        <option value={new Date().getFullYear().toString()}>{new Date().getFullYear()}</option>
                        <option value={(new Date().getFullYear() + 1).toString()}>{new Date().getFullYear() + 1}</option>
                        <option value={(new Date().getFullYear() + 2).toString()}>{new Date().getFullYear() + 2}</option>
                      </select>
                    </div>

                    {/* Semester Entries */}
                    <div className="space-y-6">
                      {/* Odd Semester */}
                      <div className="bg-white p-4 rounded-lg border border-gray-200">
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="text-md font-semibold text-gray-900">
                            {currentYear} Odd Semester
                          </h4>
                          {!semesterForm.semesters[`${currentYear}-odd`] && (
                            <button
                              onClick={() => addNewSemester(currentYear, 'odd')}
                              className="text-blue-600 hover:text-blue-800 text-sm font-medium flex items-center space-x-1"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>

                        {semesterForm.semesters[`${currentYear}-odd`] && (
                          <div className="space-y-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                Semester Name
                              </label>
                              <input
                                type="text"
                                name={`semester-${currentYear}-odd-name`}
                                value={semesterForm.semesters[`${currentYear}-odd`]?.name || ''}
                                onChange={handleSemesterChange}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                placeholder="e.g., Odd Semester 2024"
                              />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  <Calendar className="w-4 h-4 inline mr-2" />
                                  Start Date
                                </label>
                                <input
                                  type="date"
                                  name={`semester-${currentYear}-odd-startDate`}
                                  value={semesterForm.semesters[`${currentYear}-odd`]?.startDate || ''}
                                  onChange={handleSemesterChange}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  <Calendar className="w-4 h-4 inline mr-2" />
                                  End Date
                                </label>
                                <input
                                  type="date"
                                  name={`semester-${currentYear}-odd-endDate`}
                                  value={semesterForm.semesters[`${currentYear}-odd`]?.endDate || ''}
                                  onChange={handleSemesterChange}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end">
                              <button
                                onClick={() => removeSemester(currentYear, 'odd')}
                                className="text-red-600 hover:text-red-800 text-sm font-medium flex items-center space-x-1"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Even Semester */}
                      <div className="bg-white p-4 rounded-lg border border-gray-200">
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="text-md font-semibold text-gray-900">
                            {currentYear} Even Semester
                          </h4>
                          {!semesterForm.semesters[`${currentYear}-even`] && (
                            <button
                              onClick={() => addNewSemester(currentYear, 'even')}
                              className="text-blue-600 hover:text-blue-800 text-sm font-medium flex items-center space-x-1"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>

                        {semesterForm.semesters[`${currentYear}-even`] && (
                          <div className="space-y-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                Semester Name
                              </label>
                              <input
                                type="text"
                                name={`semester-${currentYear}-even-name`}
                                value={semesterForm.semesters[`${currentYear}-even`]?.name || ''}
                                onChange={handleSemesterChange}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                placeholder="e.g., Even Semester 2024"
                              />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  <Calendar className="w-4 h-4 inline mr-2" />
                                  Start Date
                                </label>
                                <input
                                  type="date"
                                  name={`semester-${currentYear}-even-startDate`}
                                  value={semesterForm.semesters[`${currentYear}-even`]?.startDate || ''}
                                  onChange={handleSemesterChange}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  <Calendar className="w-4 h-4 inline mr-2" />
                                  End Date
                                </label>
                                <input
                                  type="date"
                                  name={`semester-${currentYear}-even-endDate`}
                                  value={semesterForm.semesters[`${currentYear}-even`]?.endDate || ''}
                                  onChange={handleSemesterChange}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end">
                              <button
                                onClick={() => removeSemester(currentYear, 'even')}
                                className="text-red-600 hover:text-red-800 text-sm font-medium flex items-center space-x-1"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Summary of all semesters */}
                    {Object.keys(semesterForm.semesters).length > 0 && (
                      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">Configured Semesters</h4>
                        <div className="space-y-2">
                          {Object.entries(semesterForm.semesters).map(([key, semester]) => (
                            <div key={key} className="text-sm text-gray-700">
                              <span className="font-medium">{semester.name || key}:</span>
                              {semester.startDate && semester.endDate ? (
                                <span className="ml-2">
                                  {new Date(semester.startDate).toLocaleDateString()} - {new Date(semester.endDate).toLocaleDateString()}
                                  {' '}({Math.ceil((new Date(semester.endDate) - new Date(semester.startDate)) / (1000 * 60 * 60 * 24))} days)
                                </span>
                              ) : (
                                <span className="ml-2 text-orange-600">Incomplete</span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex gap-3 mt-6">
                      <button
                        onClick={handleSaveSemester}
                        disabled={loadingSemester}
                        className="flex-1 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                      >
                        {loadingSemester ? (
                          <>
                            <Loader className="w-5 h-5 animate-spin" />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-5 h-5" />
                            <span>Save Timeline</span>
                          </>
                        )}
                      </button>

                      {Object.keys(semesterForm.semesters).length > 0 && (
                        <button
                          onClick={handleDeleteSemester}
                          disabled={loadingSemester}
                          className="px-4 py-3 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                        >
                          {loadingSemester ? (
                            <>
                              <Loader className="w-5 h-5 animate-spin" />
                              <span>Deleting...</span>
                            </>
                          ) : (
                            <>
                              <Trash2 className="w-5 h-5" />
                              <span>Clear All</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Info Message */}
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4 mt-4">
                      <div className="flex items-start space-x-2">
                        <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-green-800">Global Setting</p>
                          <p className="text-xs text-green-700 mt-1">
                            This semester timeline is shared across all teachers. When you update it, all teachers will see the changes immediately.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Auto Updates Tab */}
          {activeTab === 'auto-updates' && (
            <div className="space-y-6">
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 p-6 rounded-xl border border-green-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-green-100 rounded-lg">
                    <RefreshCw className="w-8 h-8 text-green-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Automatic Semester & Year Updates
                    </h3>
                    <p className="text-sm text-gray-600 mb-6">
                      Automatically update student semester and year based on the semester timeline. When semesters end, students will progress to the next semester following the pattern: Odd → Even → Next Year (Odd), up to 8 semesters (4 years) maximum.
                    </p>

                    {/* Status Display */}
                    <div className="bg-white/70 p-4 rounded-lg border border-green-200 mb-6">
                      <h4 className="text-sm font-semibold text-gray-900 mb-3">Current Status</h4>
                      {autoUpdateState.lastCheckResult ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-700">Ended Semesters Found:</span>
                            <span className={`text-sm font-semibold ${
                              autoUpdateState.hasEndedSemesters ? 'text-orange-600' : 'text-green-600'
                            }`}>
                              {autoUpdateState.endedSemesters.length}
                            </span>
                          </div>
                          {autoUpdateState.hasEndedSemesters && (
                            <div className="mt-3 space-y-1">
                              <p className="text-xs font-medium text-gray-600">Ended Semesters:</p>
                              {autoUpdateState.endedSemesters.map((semester, index) => (
                                <div key={index} className="text-xs text-gray-600 bg-orange-50 p-2 rounded">
                                  <span className="font-medium">{semester.name}</span> - 
                                  Ended: {new Date(semester.endDate).toLocaleDateString()} 
                                  ({semester.daysOverdue} days ago)
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-sm text-gray-500">No recent check performed</p>
                      )}
                    </div>

                    {/* Update Results */}
                    {autoUpdateState.updateResult && (
                      <div className="bg-white/70 p-4 rounded-lg border border-blue-200 mb-6">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">Last Update Results</h4>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="text-center">
                            <div className="text-2xl font-bold text-green-600">
                              {autoUpdateState.updateResult.updatedStudents}
                            </div>
                            <div className="text-xs text-gray-600">Students Updated</div>
                          </div>
                          <div className="text-center">
                            <div className="text-2xl font-bold text-orange-600">
                              {autoUpdateState.updateResult.failedStudents}
                            </div>
                            <div className="text-xs text-gray-600">Updates Failed</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <button
                        onClick={handleCheckSemesterUpdates}
                        disabled={autoUpdateState.checkingUpdates}
                        className="flex-1 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                      >
                        {autoUpdateState.checkingUpdates ? (
                          <>
                            <Loader className="w-5 h-5 animate-spin" />
                            <span>Checking...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle className="w-5 h-5" />
                            <span>Check for Updates</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={handleTriggerSemesterUpdates}
                        disabled={autoUpdateState.triggeringUpdates || autoUpdateState.checkingUpdates}
                        className="flex-1 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white font-semibold rounded-lg hover:from-green-700 hover:to-emerald-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                      >
                        {autoUpdateState.triggeringUpdates ? (
                          <>
                            <Loader className="w-5 h-5 animate-spin" />
                            <span>Updating...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-5 h-5" />
                            <span>Run Updates</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Info Messages */}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-4">
                      <div className="flex items-start space-x-2">
                        <CheckCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-blue-800">How it works</p>
                          <ul className="text-xs text-blue-700 mt-1 space-y-1">
                            <li>• Students progress automatically when semesters end</li>
                            <li>• Pattern: Sequential progression (1 → 2 → 3 → 4 → 5 → 6 → 7 → 8)</li>
                            <li>• Years increment every 2 semesters</li>
                            <li>• Maximum: 8 semesters (4 years), then updates stop</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Semester Progression Preview */}
              <SemesterProgressionPreview students={students || []} />
            </div>
          )}

          {/* History Tab */}
          {activeTab === 'history' && (
            <div className="space-y-6">
              <div className="bg-gradient-to-br from-purple-50 to-indigo-50 p-6 rounded-xl border border-purple-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-purple-100 rounded-lg">
                    <Calendar className="w-8 h-8 text-purple-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Semester Update History & Revert
                    </h3>
                    <p className="text-sm text-gray-600 mb-6">
                      View the history of all semester updates and revert updates if needed. This allows you to undo mistaken updates and restore previous semester/year values.
                    </p>

                    {/* Load History Button */}
                    <div className="mb-6">
                      <button
                        onClick={handleLoadUpdateHistory}
                        disabled={historyState.loadingHistory}
                        className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-semibold rounded-lg hover:from-purple-700 hover:to-indigo-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                      >
                        {historyState.loadingHistory ? (
                          <>
                            <Loader className="w-5 h-5 animate-spin" />
                            <span>Loading History...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-5 h-5" />
                            <span>Load Update History</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* History Display */}
                    {historyState.history.length > 0 ? (
                      <div className="space-y-4">
                        {/* Batch Updates */}
                        {historyState.history.filter(item => item.type === 'batch').length > 0 && (
                          <div className="bg-white/70 p-4 rounded-lg border border-purple-200">
                            <h4 className="text-sm font-semibold text-gray-900 mb-3">Batch Updates</h4>
                            <div className="space-y-3">
                              {historyState.history.filter(item => item.type === 'batch').map((item, index) => (
                                <div key={index} className="bg-purple-50 p-3 rounded-lg border border-purple-200">
                                  <div className="flex items-center justify-between mb-2">
                                    <div>
                                      <p className="text-sm font-medium text-purple-900">
                                        {item.triggeredBy === 'manual' ? 'Manual Update' : 'Automatic Update'}
                                      </p>
                                      <p className="text-xs text-purple-600">{item.formattedDate}</p>
                                    </div>
                                    <div className="text-right">
                                      <p className="text-sm font-bold text-green-600">{item.updatedStudents} updated</p>
                                      <p className="text-xs text-orange-600">{item.failedStudents} failed</p>
                                    </div>
                                  </div>
                                  <div className="flex justify-end">
                                    <button
                                      onClick={() => handleRevertUpdates('last_batch')}
                                      disabled={historyState.reverting}
                                      className="text-red-600 hover:text-red-800 text-sm font-medium flex items-center space-x-1"
                                    >
                                      <AlertCircle className="w-4 h-4" />
                                      <span>Revert This Batch</span>
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Individual Updates */}
                        {historyState.history.filter(item => item.type === 'individual').length > 0 && (
                          <div className="bg-white/70 p-4 rounded-lg border border-purple-200">
                            <h4 className="text-sm font-semibold text-gray-900 mb-3">Individual Updates</h4>
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                              {historyState.history.filter(item => item.type === 'individual').map((item, index) => (
                                <div key={index} className="bg-purple-50 p-3 rounded-lg border border-purple-200 text-sm">
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <p className="font-medium text-purple-900">Student Update</p>
                                      <p className="text-xs text-purple-600">{item.formattedDate}</p>
                                      <p className="text-xs text-purple-500 mt-1">
                                        {item.previousSemester} → {item.newSemester} |
                                        Year {item.previousYear} → {item.newYear}
                                      </p>
                                    </div>
                                    <button
                                      onClick={() => handleRevertUpdates('specific', {
                                        studentUid: item.studentUid,
                                        previousSemester: item.previousSemester,
                                        previousYear: item.previousYear
                                      })}
                                      disabled={historyState.reverting}
                                      className="text-red-600 hover:text-red-800 p-1"
                                      title="Revert this update"
                                    >
                                      <AlertCircle className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      !historyState.loadingHistory && (
                        <div className="bg-white/70 p-6 rounded-lg border border-purple-200 text-center">
                          <Calendar className="w-12 h-12 text-purple-200 mx-auto mb-3" />
                          <p className="text-sm text-purple-600">No update history available</p>
                          <p className="text-xs text-purple-500 mt-1">Click "Load Update History" to fetch records</p>
                        </div>
                      )
                    )}

                    {/* Revert Results */}
                    {historyState.revertResult && (
                      <div className="bg-white/70 p-4 rounded-lg border border-green-200 mt-4">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">Revert Results</h4>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="text-center">
                            <div className="text-2xl font-bold text-green-600">
                              {historyState.revertResult.revertedStudents}
                            </div>
                            <div className="text-xs text-gray-600">Students Reverted</div>
                          </div>
                          <div className="text-center">
                            <div className="text-2xl font-bold text-orange-600">
                              {historyState.revertResult.failedReverts}
                            </div>
                            <div className="text-xs text-gray-600">Reverts Failed</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Info Messages */}
                    <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 mt-4">
                      <div className="flex items-start space-x-2">
                        <CheckCircle className="w-5 h-5 text-purple-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-purple-800">How Revert Works</p>
                          <ul className="text-xs text-purple-700 mt-1 space-y-1">
                            <li>• View all past semester updates in chronological order</li>
                            <li>• Revert entire batch updates or individual student updates</li>
                            <li>• Reverted students return to their previous semester/year</li>
                            <li>• All revert actions are logged for audit purposes</li>
                            <li>• You can revert multiple times if needed</li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* Warning Message */}
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mt-2">
                      <div className="flex items-start space-x-2">
                        <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-yellow-800">Important Note</p>
                          <p className="text-xs text-yellow-700 mt-1">
                            Reverting semester updates will immediately change students back to their previous semester and year values.
                            This action cannot be undone. Make sure to verify the updates before reverting.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Security Tab */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              {/* Global Admin Security Controls (System Administrator Only) */}
              {teacherData?.role === 'admin' && (
                <div className="bg-gradient-to-br from-purple-900 to-indigo-900 p-8 rounded-2xl border border-indigo-500/30 shadow-2xl relative overflow-hidden group">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-32 -mt-32 blur-3xl group-hover:bg-white/10 transition-all duration-700"></div>
                  <div className="absolute bottom-0 left-0 w-48 h-48 bg-purple-500/10 rounded-full -ml-24 -mb-24 blur-3xl"></div>
                  
                  <div className="relative z-10">
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center space-x-4">
                        <div className="p-3.5 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 shadow-xl">
                          <Shield className="w-8 h-8 text-indigo-300" />
                        </div>
                        <div>
                          <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                            Global Admin Controls
                            <span className="bg-indigo-500/30 text-indigo-200 text-[10px] px-2 py-0.5 rounded-full border border-indigo-400/30 uppercase tracking-widest font-bold">System Master</span>
                          </h3>
                          <p className="text-indigo-200/70 text-sm font-medium mt-0.5">Override security protocols for all teachers globally</p>
                        </div>
                      </div>
                      <div className="hidden sm:block">
                        <Sparkles className="w-6 h-6 text-indigo-400/50 animate-pulse" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                      {/* Global Device Check */}
                      <div className="bg-white/5 backdrop-blur-xl p-5 rounded-2xl border border-white/10 hover:border-white/20 transition-all group/item">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300">
                              <Smartphone size={18} />
                            </div>
                            <h4 className="text-sm font-bold text-white tracking-wide">Global Device ID Check</h4>
                          </div>
                          <button
                            onClick={handleToggleSystemTeacherDeviceCheck}
                            disabled={loading}
                            className={`relative inline-flex h-6 w-12 items-center rounded-full transition-all duration-500 focus:outline-none ring-offset-2 ring-offset-indigo-900 focus:ring-2 focus:ring-indigo-400 ${
                              systemTeacherDeviceCheckEnabled ? 'bg-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.5)]' : 'bg-white/10'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-300 shadow-lg ${
                                systemTeacherDeviceCheckEnabled ? 'translate-x-7' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                        <p className="text-xs text-indigo-200/50 leading-relaxed pl-10">
                          {systemTeacherDeviceCheckEnabled 
                            ? 'Mandatory: All teachers must use registered devices' 
                            : 'Bypassed: Device verification disabled for all staff'}
                        </p>
                      </div>

                      {/* Global Fingerprint Check */}
                      <div className="bg-white/5 backdrop-blur-xl p-5 rounded-2xl border border-white/10 hover:border-white/20 transition-all group/item">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-purple-500/20 text-purple-300">
                              <Fingerprint size={18} />
                            </div>
                            <h4 className="text-sm font-bold text-white tracking-wide">Global Fingerprint Check</h4>
                          </div>
                          <button
                            onClick={handleToggleSystemTeacherFingerprintCheck}
                            disabled={loading}
                            className={`relative inline-flex h-6 w-12 items-center rounded-full transition-all duration-500 focus:outline-none ring-offset-2 ring-offset-indigo-900 focus:ring-2 focus:ring-purple-400 ${
                              systemTeacherFingerprintCheckEnabled ? 'bg-purple-500 shadow-[0_0_15px_rgba(168,85,247,0.5)]' : 'bg-white/10'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-300 shadow-lg ${
                                systemTeacherFingerprintCheckEnabled ? 'translate-x-7' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                        <p className="text-xs text-purple-200/50 leading-relaxed pl-10">
                          {systemTeacherFingerprintCheckEnabled 
                            ? 'Mandatory: Biometric authentication enforced system-wide' 
                            : 'Bypassed: Fingerprint verification disabled for all staff'}
                        </p>
                      </div>

                      {/* Global OTP Check */}
                      <div className="bg-white/5 backdrop-blur-xl p-5 rounded-2xl border border-white/10 hover:border-white/20 transition-all group/item">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300">
                              <Lock size={18} />
                            </div>
                            <h4 className="text-sm font-bold text-white tracking-wide">Global OTP Verification</h4>
                          </div>
                          <button
                            onClick={handleToggleSystemTeacherOtpCheck}
                            disabled={loading}
                            className={`relative inline-flex h-6 w-12 items-center rounded-full transition-all duration-500 focus:outline-none ring-offset-2 ring-offset-indigo-900 focus:ring-2 focus:ring-emerald-400 ${
                              systemTeacherOtpCheckEnabled ? 'bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.5)]' : 'bg-white/10'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-300 shadow-lg ${
                                systemTeacherOtpCheckEnabled ? 'translate-x-7' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                        <p className="text-xs text-emerald-200/50 leading-relaxed pl-10">
                          {systemTeacherOtpCheckEnabled 
                            ? 'Mandatory: 2FA / Email OTP required for all staff' 
                            : 'Bypassed: OTP verification disabled for all staff'}
                        </p>
                      </div>

                      {/* SYSTEM MAINTENANCE MODE */}
                      <div className="bg-white/10 backdrop-blur-xl p-6 rounded-2xl border-2 border-red-500/30 hover:border-red-500/50 transition-all group/item mt-2 shadow-[0_0_20px_rgba(239,68,68,0.1)]">
                        <div className="flex flex-col gap-6">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className={`p-2.5 rounded-xl ${maintenanceModeEnabled ? 'bg-red-500 animate-pulse' : 'bg-red-500/20'} text-white`}>
                                <ShieldCheck size={22} className={maintenanceModeEnabled ? 'animate-bounce' : ''} />
                              </div>
                              <div>
                                <h4 className="text-md font-black text-white tracking-wider flex items-center gap-2">
                                  SYSTEM MAINTENANCE
                                  {maintenanceModeEnabled && (
                                    <span className="bg-red-600 text-[8px] px-1.5 py-0.5 rounded text-white font-bold animate-pulse">LIVE</span>
                                  )}
                                </h4>
                                <p className="text-[10px] text-red-300/70 font-bold uppercase tracking-widest mt-0.5">Critical System Access Control</p>
                              </div>
                            </div>
                            <div className="hidden sm:block">
                                <Sparkles size={16} className="text-red-400/30 animate-pulse" />
                            </div>
                          </div>

                          <div className="flex flex-col gap-3 bg-black/30 p-4 rounded-xl border border-white/5">
                            {!maintenanceModeEnabled && (
                              <div className="flex items-center justify-between bg-white/5 px-3 py-2 rounded-lg border border-white/10">
                                <div className="flex items-center gap-2">
                                  <Clock size={14} className="text-red-400" />
                                  <span className="text-[10px] text-white/40 font-bold uppercase tracking-widest">Duration</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    value={maintenanceDuration}
                                    onChange={(e) => setMaintenanceDuration(Math.max(1, parseInt(e.target.value) || 0))}
                                    className="w-12 bg-transparent text-white text-xs font-bold focus:outline-none text-center"
                                  />
                                  <span className="text-[10px] text-white/40 font-bold uppercase tracking-tighter">MINS</span>
                                </div>
                              </div>
                            )}

                            <div className="flex items-center justify-between bg-white/5 px-3 py-2 rounded-lg border border-white/10">
                              <p className="text-[10px] text-white/40 font-bold uppercase tracking-widest">
                                {maintenanceModeEnabled ? 'DEACTIVATE MAINTENANCE' : 'ACTIVATE MAINTENANCE'}
                              </p>
                              <button
                                onClick={handleToggleMaintenanceMode}
                                disabled={loading}
                                className={`relative inline-flex h-8 w-16 items-center rounded-full transition-all duration-700 focus:outline-none ring-offset-4 ring-offset-indigo-950 focus:ring-4 focus:ring-red-500 ${
                                  maintenanceModeEnabled ? 'bg-red-600 shadow-[0_0_25px_rgba(239,68,68,0.6)] scale-110' : 'bg-white/10'
                                }`}
                              >
                                <span
                                  className={`inline-block h-6 w-6 transform rounded-full bg-white transition-all duration-500 shadow-xl ${
                                    maintenanceModeEnabled ? 'translate-x-9 rotate-180' : 'translate-x-1'
                                  }`}
                                >
                                    {maintenanceModeEnabled ? (
                                        <X size={14} className="text-red-600 mx-auto mt-1" />
                                    ) : (
                                        <CheckCircle size={14} className="text-slate-400 mx-auto mt-1" />
                                    )}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Maintenance Mode Access Settings */}
                        <div className="mt-4">
                          <button
                            onClick={() => setShowMaintenanceSettings(!showMaintenanceSettings)}
                            className="w-full flex items-center justify-between bg-black/20 p-3 rounded-xl border border-white/5 hover:bg-black/30 transition-colors"
                          >
                            <span className="text-[11px] text-white/80 font-bold uppercase tracking-widest">
                              Access Settings
                            </span>
                            <ChevronRight size={14} className={`text-white/50 transition-transform ${showMaintenanceSettings ? 'rotate-90' : ''}`} />
                          </button>

                          {showMaintenanceSettings && (
                            <div className="mt-3 space-y-4 bg-black/20 p-4 rounded-xl border border-white/5">
                              {/* Allow All Teachers Toggle */}
                              <div className="flex items-center justify-between">
                                <div>
                                  <p className="text-[10px] text-white/80 font-bold uppercase tracking-widest">Allow All Teachers</p>
                                  <p className="text-[9px] text-white/40 mt-1">All teachers can login during maintenance</p>
                                </div>
                                <button
                                  onClick={handleToggleAllowAllTeachers}
                                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 ${
                                    maintenanceSettings.allowAllTeachers ? 'bg-green-600' : 'bg-white/20'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                      maintenanceSettings.allowAllTeachers ? 'translate-x-6' : 'translate-x-1'
                                    }`}
                                  />
                                </button>
                              </div>

                              {/* Add Student Email */}
                              <div className="space-y-2">
                                <p className="text-[10px] text-white/80 font-bold uppercase tracking-widest">Allowed Students</p>
                                <p className="text-[9px] text-white/40">Add student emails to allow them during maintenance</p>
                                <div className="flex gap-2">
                                  <input
                                    type="email"
                                    value={addingStudentEmail}
                                    onChange={(e) => setAddingStudentEmail(e.target.value)}
                                    placeholder="student@college.edu"
                                    className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[10px] text-white placeholder-white/30 focus:outline-none focus:border-red-500/50"
                                  />
                                  <button
                                    onClick={handleAddStudentEmail}
                                    className="px-3 py-2 bg-green-600/20 hover:bg-green-600/30 text-green-400 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-colors"
                                  >
                                    Add
                                  </button>
                                </div>
                              </div>

                              {/* Selected Student Emails List */}
                              {selectedStudentEmails.length > 0 && (
                                <div className="space-y-2">
                                  <p className="text-[10px] text-white/60 font-bold uppercase tracking-widest">
                                    {selectedStudentEmails.length} student(s) allowed
                                  </p>
                                  <div className="max-h-32 overflow-y-auto space-y-1">
                                    {selectedStudentEmails.map((email) => (
                                      <div key={email} className="flex items-center justify-between bg-white/5 px-3 py-1.5 rounded-lg">
                                        <span className="text-[9px] text-white/70 truncate">{email}</span>
                                        <button
                                          onClick={() => handleRemoveStudentEmail(email)}
                                          className="text-red-400 hover:text-red-300"
                                        >
                                          <X size={12} />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Save Settings Button */}
                              <button
                                onClick={handleSaveMaintenanceSettings}
                                disabled={loading}
                                className="w-full py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2"
                              >
                                <Save size={12} />
                                Save Settings
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mt-4 flex items-start gap-3 bg-black/20 p-3 rounded-xl border border-white/5">
                            <AlertCircle size={14} className="text-red-400 mt-0.5 shrink-0" />
                            <p className="text-[11px] text-red-200/60 leading-relaxed italic">
                              {maintenanceModeEnabled
                                ? `WARNING: System is locked. ${maintenanceSettings.allowAllTeachers ? 'All teachers' : 'Only admins'} can access. ${selectedStudentEmails.length > 0 ? `${selectedStudentEmails.length} student(s) allowed.` : 'Students cannot access.'}`
                                : 'Application is currently accessible to all users. Enable this to perform system updates or database migration safely.'}
                            </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* System Security Section */}
              <div className="bg-gradient-to-br from-red-50 to-orange-50 p-6 rounded-xl border border-red-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-red-100 rounded-lg">
                    <Shield className="w-8 h-8 text-red-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      System Security Settings
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Manage global security settings for the entire application.
                    </p>

                    <div className="bg-white/70 p-4 rounded-lg border border-red-200">
                      <div className="mb-3">
                        <h4 className="text-sm font-semibold text-gray-900">Session Management System</h4>
                        <p className="text-xs text-gray-600 mt-1">
                          {sessionManagementEnabled 
                            ? 'Active: Enforcing session limits and timeouts' 
                            : 'Inactive: Unlimited sessions, no timeouts'}
                        </p>
                      </div>
                      <button
                        onClick={handleToggleSessionManagement}
                        disabled={loading}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 ${
                          sessionManagementEnabled ? 'bg-red-600' : 'bg-gray-400'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            sessionManagementEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="bg-white/70 p-4 rounded-lg border border-red-200 mt-4">
                      <div className="mb-3">
                        <h4 className="text-sm font-semibold text-gray-900">Portrait Warning System</h4>
                        <p className="text-xs text-gray-600 mt-1">
                          {portraitWarningEnabled 
                            ? 'Enabled: Showing warning when in portrait mode' 
                            : 'Disabled: Portrait mode warning hidden'}
                        </p>
                      </div>
                      <button
                        onClick={handleTogglePortraitWarning}
                        disabled={loading}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 ${
                          portraitWarningEnabled ? 'bg-amber-500' : 'bg-gray-400'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            portraitWarningEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Login Steps Bypass Section */}
              <div className="bg-gradient-to-br from-amber-50 to-orange-50 p-6 rounded-xl border border-amber-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-amber-100 rounded-lg">
                    <Unlock className="w-8 h-8 text-amber-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Login Steps Bypass (Teacher Only)
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Choose which verification steps to bypass for your teacher login.
                    </p>

                    <div className="grid grid-cols-1 gap-4">
                      {/* Device Check Bypass */}
                      <div className="bg-white/70 p-4 rounded-lg border border-amber-200">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-sm font-semibold text-gray-900">Device ID Check</h4>
                          <button
                            onClick={handleToggleTeacherDeviceCheck}
                            disabled={loading}
                            className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 ${
                              teacherDeviceCheckEnabled ? 'bg-green-600' : 'bg-gray-400'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                teacherDeviceCheckEnabled ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                        <p className="text-[10px] text-gray-500">
                          {teacherDeviceCheckEnabled 
                            ? 'Required: Device verification on login' 
                            : 'Bypassed: No device check needed'}
                        </p>
                      </div>

                      {/* Fingerprint Check Bypass */}
                      <div className="bg-white/70 p-4 rounded-lg border border-amber-200">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-sm font-semibold text-gray-900">Fingerprint Check</h4>
                          <button
                            onClick={handleToggleTeacherFingerprintCheck}
                            disabled={loading}
                            className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 ${
                              teacherFingerprintCheckEnabled ? 'bg-green-600' : 'bg-gray-400'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                teacherFingerprintCheckEnabled ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                        <p className="text-[10px] text-gray-500">
                          {teacherFingerprintCheckEnabled 
                            ? 'Required: Biometric auth on login' 
                            : 'Bypassed: No fingerprint check'}
                        </p>
                      </div>

                      {/* OTP Check Bypass */}
                      <div className="bg-white/70 p-4 rounded-lg border border-amber-200">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-sm font-semibold text-gray-900">OTP Verification</h4>
                          <button
                            onClick={handleToggleTeacherOtpCheck}
                            disabled={loading}
                            className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 ${
                              teacherOtpCheckEnabled ? 'bg-green-600' : 'bg-gray-400'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                teacherOtpCheckEnabled ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                        <p className="text-[10px] text-gray-500">
                          {teacherOtpCheckEnabled 
                            ? 'Required: Email OTP on login' 
                            : 'Bypassed: No OTP verification'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Fingerprint Section */}
              <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-6 rounded-xl border border-indigo-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-indigo-100 rounded-lg">
                    <Fingerprint className="w-8 h-8 text-indigo-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Fingerprint Authentication
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Add an extra layer of security by registering your fingerprint for quick and secure authentication.
                    </p>

                    {/* Registered Fingerprints */}
                    {fingerprintRegistered && (
                      <div className="mb-4">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">Registered Fingerprints</h4>
                        <div className="space-y-2">
                          {/* Handle legacy single fingerprint */}
                          {teacherData.fingerprintCredentialId && !teacherData.fingerprintCredentials && (
                            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                  <CheckCircle className="w-4 h-4 text-green-600" />
                                  <span className="text-sm text-green-800">Fingerprint registered</span>
                                </div>
                                <button
                                  onClick={() => handleRemoveFingerprint()}
                                  disabled={loading}
                                  className="text-red-600 hover:text-red-800 p-1"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Handle multiple fingerprints */}
                          {teacherData.fingerprintCredentials && teacherData.fingerprintCredentials.map((cred, index) => (
                            <div key={index} className="bg-green-50 border border-green-200 rounded-lg p-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                  <CheckCircle className="w-4 h-4 text-green-600" />
                                  <div>
                                    <span className="text-sm text-green-800 block">Fingerprint {index + 1}</span>
                                    <span className="text-xs text-green-600">
                                      Device: {cred.deviceId ? `${cred.deviceId.slice(0, 8)}...${cred.deviceId.slice(-4)}` : 'Unknown'}
                                    </span>
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleRemoveFingerprint(cred.credentialId)}
                                  disabled={loading}
                                  className="text-red-600 hover:text-red-800 p-1"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Availability Status */}
                    {!fingerprintAvailable ? (
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center space-x-2 text-yellow-800">
                          <AlertCircle className="w-5 h-5" />
                          <span className="text-sm font-medium">
                            Fingerprint authentication is not available on this device or browser.
                          </span>
                        </div>
                      </div>
                    ) : !fingerprintRegistered ? (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center space-x-2 text-blue-800">
                          <AlertCircle className="w-5 h-5" />
                          <span className="text-sm font-medium">
                            No fingerprint registered yet
                          </span>
                        </div>
                      </div>
                    ) : null}

                    {/* Action Buttons */}
                    {fingerprintAvailable && (
                      <div className="flex space-x-3">
                        <button
                          onClick={handleRegisterFingerprint}
                          disabled={loading}
                          className="flex-1 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-lg hover:from-indigo-700 hover:to-purple-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                        >
                          {loading ? (
                            <>
                              <Loader className="w-5 h-5 animate-spin" />
                              <span>Registering...</span>
                            </>
                          ) : (
                            <>
                              <Fingerprint className="w-5 h-5" />
                              <span>Add Fingerprint</span>
                            </>
                          )}
                        </button>

                        {fingerprintRegistered && (
                          <button
                            onClick={() => handleRemoveFingerprint()}
                            disabled={loading}
                            className="px-4 py-3 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                          >
                            {loading ? (
                              <>
                                <Loader className="w-5 h-5 animate-spin" />
                                <span>Removing...</span>
                              </>
                            ) : (
                              <>
                                <Trash2 className="w-5 h-5" />
                                <span>Remove All</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Palm Biometric Section */}
              <div className="bg-gradient-to-br from-orange-50 to-amber-50 p-6 rounded-xl border border-orange-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-orange-100 rounded-lg">
                    <Hand className="w-8 h-8 text-orange-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Palm Biometric Authentication
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Secure your account with advanced palm vein recognition technology.
                    </p>

                    {/* Palm Registration Status */}
                    {teacherPalmEnrollmentData && (
                      <div className="mb-4">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">Registered Palm Biometric</h4>
                        <div className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <CheckCircle className="w-5 h-5 text-green-600" />
                              <span className="text-sm text-green-800 font-semibold">Palm biometric registered</span>
                            </div>
                          </div>
                          <div className="text-xs text-green-700 space-y-1">
                            {teacherPalmEnrollmentData.enrollmentDate && (
                              <p>📅 <strong>Enrolled:</strong> {new Date(teacherPalmEnrollmentData.enrollmentDate).toLocaleDateString()}</p>
                            )}
                            {teacherPalmEnrollmentData.quality && (
                              <p>✓ <strong>Quality Score:</strong> {Math.round(teacherPalmEnrollmentData.quality)}%</p>
                            )}
                            {teacherPalmEnrollmentData.livenessScore && (
                              <p>👁️ <strong>Liveness:</strong> {(teacherPalmEnrollmentData.livenessScore * 100).toFixed(1)}%</p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* No Palm Registered Message */}
                    {!teacherPalmEnrollmentData && (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                        <div className="flex items-start space-x-2 text-blue-800">
                          <AlertCircle className="w-5 h-5 mt-0.5" />
                          <span className="text-sm font-medium">
                            No palm biometric registered yet
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex space-x-3">
                      <button
                        onClick={handleStartPalmRegistration}
                        disabled={loading}
                        className="flex-1 py-3 bg-gradient-to-r from-orange-600 to-amber-600 text-white font-semibold rounded-lg hover:from-orange-700 hover:to-amber-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                      >
                        {teacherPalmEnrollmentData ? (
                          <>
                            <RefreshCw className="w-5 h-5" />
                            <span>Re-register Palm</span>
                          </>
                        ) : (
                          <>
                            <Hand className="w-5 h-5" />
                            <span>Register Palm</span>
                          </>
                        )}
                      </button>

                      {teacherPalmEnrollmentData && (
                        <button
                          onClick={handleDeletePalmBiometric}
                          disabled={loading}
                          className="px-4 py-3 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                        >
                          {loading ? (
                            <>
                              <Loader className="w-5 h-5 animate-spin" />
                              <span>Deleting...</span>
                            </>
                          ) : (
                            <>
                              <Trash2 className="w-5 h-5" />
                              <span>Delete</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Device Management Section */}
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-6 rounded-xl border border-blue-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <Smartphone className="w-8 h-8 text-blue-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Device Management
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Register additional devices for convenient access to your teacher dashboard.
                    </p>

                    {/* Current Device */}
                    <div className="bg-white/70 p-4 rounded-lg border border-blue-200 mb-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold text-gray-900">Current Device</p>
                          <p className="text-xs text-gray-500 font-mono">
                            {currentDeviceId ? `${currentDeviceId.slice(0, 8)}...${currentDeviceId.slice(-4)}` : 'Not registered'}
                          </p>
                          {teacherData?.deviceFingerprint && (
                            <p className="text-xs text-green-600 mt-1">
                              Fingerprint: {teacherData.deviceFingerprint}
                            </p>
                          )}
                        </div>
                        <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                      </div>
                    </div>

                    {/* Registered Devices */}
                    {teacherData?.devices && teacherData.devices.length > 1 && (
                      <div className="space-y-2 mb-4">
                        <p className="text-sm font-semibold text-gray-900">Additional Devices</p>
                        {teacherData.devices.slice(1).map((deviceId, index) => (
                          <div key={index} className="bg-white/70 p-3 rounded-lg border border-blue-200">
                            <div className="flex items-center justify-between">
                              <p className="text-xs text-gray-500 font-mono">
                                {`${deviceId.slice(0, 8)}...${deviceId.slice(-4)}`}
                              </p>
                              <div className="flex items-center space-x-2">
                                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                                <button
                                  onClick={() => handleRemoveDevice(deviceId)}
                                  disabled={loading}
                                  className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                                  title="Remove this device"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Add Second Device */}
                    <button
                      onClick={handleAddSecondDevice}
                      disabled={loading}
                      className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                    >
                      {loading ? (
                        <>
                          <Loader className="w-5 h-5 animate-spin" />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-5 h-5" />
                          <span>Add Second Device</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Two-Factor Authentication Section */}
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 p-6 rounded-xl border border-green-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-green-100 rounded-lg">
                    <Shield className="w-8 h-8 text-green-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Two-Factor Authentication (2FA)
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Add an extra layer of security with Microsoft Authenticator or similar TOTP apps.
                    </p>

                    {/* TOTP Status */}
                    {totpEnabled ? (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center space-x-2 text-green-800">
                          <CheckCircle className="w-5 h-5" />
                          <span className="text-sm font-medium">Two-factor authentication is enabled</span>
                        </div>
                      </div>
                    ) : showTotpSetup ? (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center space-x-2 text-blue-800 mb-4">
                          <Smartphone className="w-5 h-5" />
                          <span className="text-sm font-medium">Set up Microsoft Authenticator</span>
                        </div>

                        {/* QR Code Display */}
                        {totpQRCode && (
                          <div className="text-center mb-4">
                            <p className="text-sm text-gray-600 mb-2">Scan this QR code with your authenticator app:</p>
                            <div className="flex justify-center">
                              <img
                                src={totpQRCode}
                                alt="TOTP QR Code"
                                className="w-48 h-48 sm:w-56 sm:h-56 border border-gray-300 rounded-lg object-contain"
                              />
                            </div>
                            <p className="text-xs text-gray-500 mt-2 break-all">
                              Can't scan? Manual entry code: <br />
                              <code className="bg-gray-100 px-2 py-1 rounded text-xs font-mono mt-1 block sm:inline-block">
                                {totpSecret}
                              </code>
                            </p>
                          </div>
                        )}

                        {/* Verification Input */}
                        <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Enter the 6-digit code from your authenticator app:
                            </label>
                            <input
                              type="tel"
                              value={totpVerificationCode}
                              onChange={(e) => setTotpVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all text-center text-2xl font-mono tracking-widest"
                              placeholder="000000"
                              maxLength="6"
                            />
                          </div>

                          <div className="flex flex-col sm:flex-row gap-3">
                            <button
                              onClick={handleVerifyTOTP2FA}
                              disabled={loading || totpVerificationCode.length !== 6}
                              className="flex-1 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white font-semibold rounded-lg hover:from-green-700 hover:to-emerald-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                            >
                              {loading ? (
                                <>
                                  <Loader className="w-5 h-5 animate-spin" />
                                  <span>Verifying...</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle className="w-5 h-5" />
                                  <span>Enable 2FA</span>
                                </>
                              )}
                            </button>

                            <button
                              onClick={handleCancelTOTPSetup}
                              disabled={loading}
                              className="py-3 px-4 bg-gray-600 text-white font-semibold rounded-lg hover:bg-gray-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center space-x-2 text-yellow-800">
                          <AlertCircle className="w-5 h-5" />
                          <span className="text-sm font-medium">Two-factor authentication is not enabled</span>
                        </div>
                      </div>
                    )}

                    {/* Action Buttons */}
                    {!showTotpSetup && (
                      <div className="flex flex-col sm:flex-row gap-3">
                        {!totpEnabled ? (
                          <button
                            onClick={handleSetupTOTP2FA}
                            disabled={loading}
                            className="flex-1 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white font-semibold rounded-lg hover:from-green-700 hover:to-emerald-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                          >
                            {loading ? (
                              <>
                                <Loader className="w-5 h-5 animate-spin" />
                                <span>Setting up...</span>
                              </>
                            ) : (
                              <>
                                <Smartphone className="w-5 h-5" />
                                <span>Enable 2FA</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            onClick={handleDisableTOTP2FA}
                            disabled={loading}
                            className="flex-1 py-3 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                          >
                            {loading ? (
                              <>
                                <Loader className="w-5 h-5 animate-spin" />
                                <span>Disabling...</span>
                              </>
                            ) : (
                              <>
                                <Shield className="w-5 h-5" />
                                <span>Disable 2FA</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* NFC Login Only Section */}
              <div className="bg-gradient-to-br from-purple-50 to-indigo-50 p-6 rounded-xl border border-purple-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-purple-100 rounded-lg">
                    <Nfc className="w-8 h-8 text-purple-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      NFC Login Only
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Enable this option to login directly by scanning your NFC card without following the usual login steps. Your NFC card must be registered first.
                    </p>

                    {/* NFC Login Only Status */}
                    {nfcLoginOnly ? (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center space-x-2 text-green-800">
                          <CheckCircle className="w-5 h-5" />
                          <span className="text-sm font-medium">NFC Login Only is enabled</span>
                        </div>
                      </div>
                    ) : !teacherNfcCardRegistered ? (
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center space-x-2 text-yellow-800">
                          <AlertCircle className="w-5 h-5" />
                          <span className="text-sm font-medium">
                            Please register an NFC card first before enabling NFC Login Only
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center space-x-2 text-blue-800">
                          <AlertCircle className="w-5 h-5" />
                          <span className="text-sm font-medium">NFC Login Only is disabled</span>
                        </div>
                      </div>
                    )}

                    {/* Toggle Button */}
                    <button
                      onClick={handleToggleNfcLoginOnly}
                      disabled={loading || !teacherNfcCardRegistered}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 ${
                        nfcLoginOnly ? 'bg-purple-600' : 'bg-gray-400'
                      } ${!teacherNfcCardRegistered ? 'opacity-50 cursor-not-allowed' : ''}`}
                      title={!teacherNfcCardRegistered ? 'Please register an NFC card first' : ''}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          nfcLoginOnly ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>

                    {/* Information */}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-4">
                      <div className="flex items-start space-x-2">
                        <CheckCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-blue-800">Benefits</p>
                          <ul className="text-xs text-blue-700 mt-1 space-y-1">
                            <li>• Skip the regular login steps and login with a single NFC tap</li>
                            <li>• Faster access to the teacher dashboard</li>
                            <li>• Secure authentication using your registered NFC card</li>
                            <li>• Can be disabled anytime in settings</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Security Tips */}
              <div className="bg-gray-50 p-6 rounded-xl border border-gray-200">
                <h4 className="font-semibold text-gray-900 mb-3">Security Tips</h4>
                <ul className="space-y-2 text-sm text-gray-600">
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                    <span>Use fingerprint authentication for faster and more secure login</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                    <span>Use two-factor authentication for maximum security</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                    <span>Your fingerprint data is stored securely on your device</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                    <span>You can remove authentication methods at any time</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                    <span>Register up to 2 devices for convenient access</span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Students Tab */}
          {activeTab === 'students' && (
            <div className="space-y-6">
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center space-x-2">
                  <Lock className="w-5 h-5 text-indigo-600" />
                  <span>Student Group Updates Management</span>
                </h3>
                <p className="text-gray-600 text-sm mb-6">
                  Manage group update permissions for all {students.length} student(s). These controls allow you to block or allow all students from updating their group assignments at once.
                </p>

                {bulkGroupUpdateState.result && (
                  <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm text-blue-800">
                      <span className="font-semibold">Last action:</span> {bulkGroupUpdateState.result.action}ed group updates
                      for {bulkGroupUpdateState.result.successCount} student(s)
                      {bulkGroupUpdateState.result.failureCount > 0 && ` (${bulkGroupUpdateState.result.failureCount} failed)`}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button
                    onClick={() => handleBulkGroupUpdate(true)}
                    disabled={bulkGroupUpdateState.isProcessing || students.length === 0}
                    className="py-3 px-4 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all transform hover:scale-[1.02] flex items-center justify-center space-x-2"
                  >
                    {bulkGroupUpdateState.isProcessing ? (
                      <>
                        <Loader className="w-5 h-5 animate-spin" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-5 h-5" />
                        <span>Block All Students</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleBulkGroupUpdate(false)}
                    disabled={bulkGroupUpdateState.isProcessing || students.length === 0}
                    className="py-3 px-4 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all transform hover:scale-[1.02] flex items-center justify-center space-x-2"
                  >
                    {bulkGroupUpdateState.isProcessing ? (
                      <>
                        <Loader className="w-5 h-5 animate-spin" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-5 h-5" />
                        <span>Allow All Students</span>
                      </>
                    )}
                  </button>
                </div>

                {students.length === 0 && (
                  <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <p className="text-sm text-yellow-800 flex items-center space-x-2">
                      <AlertCircle className="w-4 h-4" />
                      <span>No students available to manage</span>
                    </p>
                  </div>
                )}
              </div>

              <div className="bg-gray-50 p-6 rounded-xl border border-gray-200">
                <h4 className="font-semibold text-gray-900 mb-3">Important Information</h4>
                <ul className="space-y-2 text-sm text-gray-600">
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>Blocking prevents students from changing their assigned group</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>This action applies to all {students.length} student(s) at once</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>Changes take effect immediately for all students</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>You can still manage individual students from the main dashboard</span>
                  </li>
                </ul>
              </div>

              {/* Student Registration Timer Control */}
              <div className="bg-orange-50 border border-orange-200 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                    <Clock className="w-5 h-5 text-orange-600" />
                    <span>Student Registration Timer</span>
                  </h3>
                  <div className="flex items-center space-x-2">
                    <span className={`text-xs font-bold px-2 py-1 rounded-full ${registrationDisabled ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'}`}>
                      {registrationDisabled ? 'TIMER ACTIVE' : 'OPEN REGISTRATION'}
                    </span>
                  </div>
                </div>
                
                <p className="text-gray-600 text-sm mb-6">
                  Deactivate student registration with a countdown timer. Once the timer expires, students will no longer be able to register new accounts.
                </p>

                <div className="space-y-4">
                  {!registrationDisabled ? (
                    <div className="flex flex-col space-y-3">
                      <div className="flex items-center space-x-4">
                        <div className="flex-1">
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Timer Duration (Minutes)</label>
                          <input
                            type="number"
                            value={registrationDuration}
                            onChange={(e) => setRegistrationDuration(Math.max(1, parseInt(e.target.value) || 0))}
                            className="w-full p-3 bg-white border border-orange-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
                            placeholder="60"
                          />
                        </div>
                        <div className="pt-5">
                          <button
                            onClick={handleToggleRegistration}
                            disabled={loading}
                            className="h-[50px] px-6 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-orange-200 flex items-center space-x-2"
                          >
                            <Lock className="w-5 h-5" />
                            <span>Activate Timer</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-orange-600 font-medium italic">
                        * Activating will start the countdown immediately on the login page.
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 bg-white border border-orange-100 rounded-xl">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-gray-800">Registration Ends At:</p>
                          <p className="text-xs text-gray-500">{registrationEndTime ? new Date(registrationEndTime).toLocaleString() : 'N/A'}</p>
                        </div>
                        <button
                          onClick={handleToggleRegistration}
                          disabled={loading}
                          className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg transition-all flex items-center space-x-2"
                        >
                          <Unlock className="w-4 h-4" />
                          <span>Stop Timer & Open</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* NFC Card Registration Management */}
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center space-x-2">
                  <Smartphone className="w-5 h-5 text-purple-600" />
                  <span>NFC Card Registration Management</span>
                </h3>
                <p className="text-gray-600 text-sm mb-6">
                  Manage NFC card registration permissions for all {students.length} student(s). These controls allow you to block or allow all students from registering their NFC cards for tap-to-attend functionality at once.
                </p>

                {bulkNfcCardUpdateState.result && (
                  <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm text-blue-800">
                      <span className="font-semibold">Last action:</span> {bulkNfcCardUpdateState.result.action}ed NFC card registration
                      for {bulkNfcCardUpdateState.result.successCount} student(s)
                      {bulkNfcCardUpdateState.result.failureCount > 0 && ` (${bulkNfcCardUpdateState.result.failureCount} failed)`}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button
                    onClick={() => handleBulkNfcCardUpdate(true)}
                    disabled={bulkNfcCardUpdateState.isProcessing || students.length === 0}
                    className="py-3 px-4 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all transform hover:scale-[1.02] flex items-center justify-center space-x-2"
                  >
                    {bulkNfcCardUpdateState.isProcessing ? (
                      <>
                        <Loader className="w-5 h-5 animate-spin" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-5 h-5" />
                        <span>Block All Students</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleBulkNfcCardUpdate(false)}
                    disabled={bulkNfcCardUpdateState.isProcessing || students.length === 0}
                    className="py-3 px-4 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all transform hover:scale-[1.02] flex items-center justify-center space-x-2"
                  >
                    {bulkNfcCardUpdateState.isProcessing ? (
                      <>
                        <Loader className="w-5 h-5 animate-spin" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-5 h-5" />
                        <span>Allow All Students</span>
                      </>
                    )}
                  </button>
                </div>

                {students.length === 0 && (
                  <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <p className="text-sm text-yellow-800 flex items-center space-x-2">
                      <AlertCircle className="w-4 h-4" />
                      <span>No students available to manage</span>
                    </p>
                  </div>
                )}
              </div>

              <div className="bg-gray-50 p-6 rounded-xl border border-gray-200">
                <h4 className="font-semibold text-gray-900 mb-3">NFC Card Registration Information</h4>
                <ul className="space-y-2 text-sm text-gray-600">
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-purple-600 mt-0.5 flex-shrink-0" />
                    <span>Blocking prevents students from registering their NFC cards for tap-to-attend</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-purple-600 mt-0.5 flex-shrink-0" />
                    <span>This action applies to all {students.length} student(s) at once</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-purple-600 mt-0.5 flex-shrink-0" />
                    <span>Changes take effect immediately for all students</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-purple-600 mt-0.5 flex-shrink-0" />
                    <span>You can still manage individual students from the main dashboard</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-purple-600 mt-0.5 flex-shrink-0" />
                    <span>Students need NFC-enabled devices and the teacher mobile app to use this feature</span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Tap to Attend Tab */}
          {activeTab === 'tap-to-attend' && (
            <div className="space-y-6">
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 p-6 rounded-xl border border-green-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-green-100 rounded-lg">
                    <Smartphone className="w-8 h-8 text-green-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Tap to Attend
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Enable NFC card tapping to mark student attendance. When enabled, tapping an NFC card on an NFC-enabled mobile device will automatically mark attendance for the corresponding student.
                    </p>

                    {/* Status Display */}
                    <div className="bg-white/70 p-4 rounded-lg border border-green-200 mb-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-semibold text-gray-900">NFC Attendance Status</h4>
                          <p className="text-xs text-gray-600 mt-1">
                            {tapToAttendEnabled
                              ? 'Enabled: NFC card tapping will mark attendance'
                              : 'Disabled: NFC card tapping is not active'}
                          </p>
                        </div>
                        <div className={`w-3 h-3 rounded-full ${tapToAttendEnabled ? 'bg-green-500' : 'bg-gray-400'}`}></div>
                      </div>
                    </div>

                    {/* Toggle Button */}
                    <button
                      onClick={handleToggleTapToAttend}
                      disabled={loading}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 ${
                        tapToAttendEnabled ? 'bg-green-600' : 'bg-gray-400'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          tapToAttendEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Instructions */}
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-6">
                <h4 className="font-semibold text-blue-900 mb-3">How it works</h4>
                <ul className="space-y-2 text-sm text-blue-700">
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>Enable this feature to allow NFC card tapping for attendance marking</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>Students must have NFC cards assigned to their profiles</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>Use NFC-enabled mobile devices to tap cards and mark attendance</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>Attendance is marked automatically when a valid NFC card is detected</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                    <span>This feature works with the teacher mobile app for on-the-go attendance</span>
                  </li>
                </ul>
              </div>

              {/* Requirements */}
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6">
                <h4 className="font-semibold text-yellow-900 mb-3">Requirements</h4>
                <ul className="space-y-2 text-sm text-yellow-700">
                  <li className="flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <span>NFC-enabled mobile device</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <span>Students must have NFC cards assigned</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <span>Teacher mobile app installed and configured</span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* ZTA Tab */}
          {activeTab === 'zta' && (
            <div className="space-y-6">
              <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-6 rounded-xl border border-indigo-100">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-indigo-100 rounded-lg">
                    <ShieldCheck className="w-8 h-8 text-indigo-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Zero Trust Architecture (ZTA)
                    </h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Manage advanced device security and trust settings. "Trust this device" allows you to bypass secondary security checks. "Stay signed in" keeps you authenticated across browser sessions. {teacherData?.role === 'admin' && 'Admins can control the system-wide setting for all teachers.'}
                    </p>

                    {/* Trust This Device Section */}
                    <div className="bg-white/70 p-4 rounded-lg border border-indigo-200 mb-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-semibold text-gray-900">Trust This Device</h4>
                          <p className="text-xs text-gray-600 mt-1">
                            {isTrusted
                              ? 'This device is currently trusted. 2FA/Biometric checks will be bypassed.'
                              : 'This device is not trusted. Standard security checks apply.'}
                          </p>
                        </div>
                        <button
                          onClick={handleTrustToggle}
                          disabled={loading}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                            isTrusted ? 'bg-indigo-600' : 'bg-gray-400'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              isTrusted ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                  </div>
                </div>
              </div>

              {/* Security Warning */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
                <div className="flex items-center space-x-2 text-amber-900 mb-3">
                  <AlertCircle className="w-5 h-5" />
                  <h4 className="font-semibold">Security Note</h4>
                </div>
                <p className="text-sm text-amber-700 leading-relaxed">
                  Only trust devices that you own and control. Trusting a device allows anyone with your email and password to access your dashboard directly from this hardware without further verification.
                </p>
              </div>
            </div>
          )}

          {/* Session Tab */}
          {activeTab === 'session' && (
            <div className="space-y-6">
              <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-6 rounded-xl border border-indigo-100">
                <div className="flex items-start space-x-4 mb-6">
                  <div className="p-3 bg-indigo-100 rounded-lg">
                    <Clock className="w-8 h-8 text-indigo-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      Session Management
                    </h3>
                    <p className="text-sm text-gray-600">
                      Monitor your current session duration and security status. You can see how much time is remaining before an automatic timeout occurs.
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-indigo-100 shadow-sm">
                  <SessionTimer 
                    onLogoutClick={onLogout} 
                    showLogoutButton={true} 
                  />
                </div>

                <div className="mt-6 p-4 bg-amber-50 rounded-lg border border-amber-200">
                  <div className="flex items-start space-x-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-bold text-amber-900">Security Note</h4>
                      <p className="text-xs text-amber-800 mt-1">
                        For your protection, sessions are automatically terminated after 15 minutes of inactivity. Ensure you save your work regularly.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Trust Confirmation Modal */}
      {showTrustConfirm && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-slideUp">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <ShieldCheck className="w-8 h-8 text-indigo-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">Trust This Device?</h3>
              <p className="text-gray-600 mb-6">
                This will allow you to login directly without additional security checks on this device. Only proceed if this is your private and secure device.
              </p>
              <div className="flex space-x-3">
                <button
                  onClick={() => setShowTrustConfirm(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmTrust}
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium"
                >
                  Confirm Trust
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Email Progress Bar */}
      <ModernProgressBar
        isVisible={emailProgress.isVisible}
        progress={emailProgress.progress}
        total={emailProgress.total}
        title={emailProgress.title}
        subtitle={emailProgress.subtitle}
        isError={emailProgress.isError}
        onComplete={() => setEmailProgress(prev => ({ ...prev, isVisible: false }))}
      />

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { 
            opacity: 0;
            transform: translateY(20px);
          }
          to { 
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fadeIn {
          animation: fadeIn 0.2s ease-out;
        }
        .animate-slideUp {
          animation: slideUp 0.3s ease-out;
        }
      `}</style>
    </div>
  );
};

export default SettingsModal;
