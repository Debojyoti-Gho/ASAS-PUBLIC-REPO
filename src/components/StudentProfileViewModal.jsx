import React, { useState, useRef, useEffect } from 'react';
import {
  X, User, Mail, Phone, Building2, Hash, BookOpen, MapPin, Users,
  Calendar, Camera, Upload, Trash2, AlertTriangle, CheckCircle, RotateCcw,
  Mic, Fingerprint, Smartphone, Eye, EyeOff, RefreshCw, MessageCircle, Lock, Globe, Hand
} from 'lucide-react';
import { ref, update, get } from 'firebase/database';
import { db } from '../firebaseConfig';
import { auth } from '../firebaseConfig';
import { registerFingerprint, isFingerprintAvailable } from '../fingerprintAuth';
import { saveFingerprintCredential } from '../profileService';
import { generateDeviceFingerprint } from '../deviceFingerprint';
import MessageCentre from './MessageCentre';
import StudentPalmRegistration from './StudentPalmRegistration';

const StudentProfileViewModal = ({ isOpen, onClose, onUnreadCountChange }) => {
  const [profilePhoto, setProfilePhoto] = useState(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showPhotoMenu, setShowPhotoMenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const fileInputRef = useRef(null);

  const [studentData, setStudentData] = useState(null);
  const [loading, setLoading] = useState(false);
  
  // Fingerprint registration states
  const [showFingerprintRegister, setShowFingerprintRegister] = useState(false);
  const [isFingerprintRegistering, setIsFingerprintRegistering] = useState(false);
  const [fingerprintStatus, setFingerprintStatus] = useState('');

  // NFC Card registration states
  const [showNfcCardRegister, setShowNfcCardRegister] = useState(false);
  const [nfcCardId, setNfcCardId] = useState(studentData?.nfcCardId || '');
  const [nfcChipSerialNumber, setNfcChipSerialNumber] = useState(studentData?.nfcChipSerialNumber || '');
  const [isSavingNfcCard, setIsSavingNfcCard] = useState(false);
  const [isScanningNfc, setIsScanningNfc] = useState(false);
  const [nfcScanStatus, setNfcScanStatus] = useState('');
  const [pendingNfcCardSave, setPendingNfcCardSave] = useState(false);

  // Google Login state
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(false);
  const [isSavingGoogleToggle, setIsSavingGoogleToggle] = useState(false);

  // Palm registration states
  const [showPalmRegistration, setShowPalmRegistration] = useState(false);

  // Fetch student data when modal opens
  useEffect(() => {
    if (isOpen && auth.currentUser) {
      fetchStudentData();
    }
  }, [isOpen]);

  const fetchStudentData = async () => {
    if (!auth.currentUser) return;

    setLoading(true);
    try {
      const userRef = ref(db, `users/${auth.currentUser.uid}`);
      const snapshot = await get(userRef);

      if (snapshot.exists()) {
        const data = snapshot.val();
        setStudentData(data);
        setProfilePhoto(data.profilePhoto || null);
        setGoogleLoginEnabled(data.googleLoginEnabled || false);
      }
    } catch (error) {
      console.error('Error fetching student data:', error);
      setMessage({ type: 'error', text: 'Failed to load profile data. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const handlePhotoUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Photo size must be less than 5MB' });
      return;
    }

    setIsUploadingPhoto(true);
    setMessage({ type: '', text: '' });

    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Photo = reader.result;
        const studentRef = ref(db, `users/${auth.currentUser.uid}`);

        await update(studentRef, {
          profilePhoto: base64Photo,
          profilePhotoUpdatedAt: new Date().toISOString()
        });

        setProfilePhoto(base64Photo);
        setMessage({ type: 'success', text: 'Profile photo updated successfully!' });
        setShowPhotoMenu(false);

        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 3000);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Error uploading photo:', error);
      setMessage({ type: 'error', text: 'Failed to upload photo. Please try again.' });
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDeletePhoto = async () => {
    setIsUploadingPhoto(true);
    setMessage({ type: '', text: '' });

    try {
      const studentRef = ref(db, `users/${auth.currentUser.uid}`);
      await update(studentRef, {
        profilePhoto: null,
        profilePhotoDeletedAt: new Date().toISOString()
      });

      setProfilePhoto(null);
      setMessage({ type: 'success', text: 'Profile photo deleted successfully!' });
      setShowDeleteConfirm(false);

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error deleting photo:', error);
      setMessage({ type: 'error', text: 'Failed to delete photo. Please try again.' });
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Fingerprint Registration Functions
  const registerMyFingerprint = async () => {
    if (!studentData?.fingerprintUpdateAllowed) {
      setFingerprintStatus('Your teacher has not allowed fingerprint updates. Please contact your teacher.');
      return;
    }

    setIsFingerprintRegistering(true);
    setFingerprintStatus('Checking fingerprint availability...');

    try {
      const available = await isFingerprintAvailable();
      if (!available) {
        setFingerprintStatus('Fingerprint authentication is not available on this device.');
        return;
      }

      setFingerprintStatus('Initializing fingerprint registration...');
      const credential = await registerFingerprint(
        auth.currentUser.uid,
        auth.currentUser.email,
        studentData?.fullName || 'Student'
      );

      if (credential) {
        const currentDeviceId = studentData?.deviceId || await generateDeviceFingerprint();
        const result = await saveFingerprintCredential(auth.currentUser.uid, credential.id, currentDeviceId);

        if (result.success) {
          setMessage({ type: 'success', text: 'Fingerprint registered successfully!' });
          setShowFingerprintRegister(false);

          // Update student data
          await fetchStudentData();

          setTimeout(() => {
            setMessage({ type: '', text: '' });
          }, 3000);
        } else {
          setFingerprintStatus('Error: ' + result.message);
        }
      }
    } catch (error) {
      console.error('Error registering fingerprint:', error);
      setFingerprintStatus('Error: ' + error.message);
    } finally {
      setIsFingerprintRegistering(false);
    }
  };

  // NFC Card Registration Functions
  const handleNfcCardChange = (e) => {
    setNfcCardId(e.target.value);
  };

  // Check if Web NFC API is available
  const isNfcSupported = () => {
    return 'NDEFReader' in window;
  };

  // Scan NFC card using Web NFC API
  const scanNfcCard = async () => {
    if (!isNfcSupported()) {
      setNfcScanStatus('Web NFC is not supported on this device/browser. Please use manual entry or the mobile app.');
      return;
    }

    if (!studentData?.nfcCardUpdateAllowed) {
      setNfcScanStatus('NFC card registration is blocked by your teacher.');
      return;
    }

    setIsScanningNfc(true);
    setNfcScanStatus('Ready to scan... Bring your NFC card close to the device.');

    try {
      const ndef = new NDEFReader();
      await ndef.scan();

      ndef.addEventListener("reading", ({ message, serialNumber }) => {
        // Capture the unique chip serial number (hardware-based, cannot be cloned)
        const chipSerialNumber = serialNumber ? serialNumber.replace(/:/g, '').toUpperCase() : '';

        // Extract the NFC card ID from the message
        const record = message.records[0];
        let cardId = '';

        if (record.recordType === 'text') {
          const textDecoder = new TextDecoder(record.encoding);
          cardId = textDecoder.decode(record.data);
        } else if (record.recordType === 'url') {
          const textDecoder = new TextDecoder();
          const url = textDecoder.decode(record.data);
          cardId = url || record.id;
        } else {
          cardId = record.id || `nfc-${Date.now()}`;
        }

        if (cardId) {
          setNfcCardId(cardId);
          setNfcChipSerialNumber(chipSerialNumber);
          setPendingNfcCardSave(true);
          setNfcScanStatus(`Card scanned successfully! Click "Save NFC Card" to register it. This chip cannot be cloned.`);
          setIsScanningNfc(false);
        } else {
          setNfcScanStatus('Card scanned but no valid ID found. Please try again or use manual entry.');
          setIsScanningNfc(false);
        }
      });

      ndef.addEventListener("readingerror", () => {
        setNfcScanStatus('Error reading card. Please try again.');
        setIsScanningNfc(false);
      });

      // Timeout after 30 seconds
      setTimeout(() => {
        ndef.stop();
        if (isScanningNfc) {
          setNfcScanStatus('NFC scan timed out. Please try again.');
          setIsScanningNfc(false);
        }
      }, 30000);

    } catch (error) {
      console.error('Error scanning NFC:', error);
      setNfcScanStatus(`Scanning failed: ${error.message}`);
      setIsScanningNfc(false);
    }
  };

  const saveMyNfcCardId = async () => {
    if (!nfcCardId.trim()) {
      setMessage({ type: 'error', text: 'NFC Card ID cannot be empty.' });
      return;
    }

    if (!nfcChipSerialNumber.trim()) {
      setMessage({ type: 'error', text: 'Could not capture chip serial number. Please scan again.' });
      return;
    }

    setIsSavingNfcCard(true);
    try {
      const studentRef = ref(db, `users/${auth.currentUser.uid}`);
      const nfcData = {
        cardId: nfcCardId.trim(),
        chipSerialNumber: nfcChipSerialNumber.trim(),
        registeredAt: new Date().toISOString(),
        registeredBy: 'student'
      };
      await update(studentRef, {
        nfcCard: nfcData,
        nfcCardId: nfcCardId.trim(),
        nfcChipSerialNumber: nfcChipSerialNumber.trim(),
        nfcCardIdUpdatedAt: new Date().toISOString(),
        nfcCardIdUpdatedBy: 'student'
      });

      setMessage({ type: 'success', text: 'NFC Card registered successfully! This specific chip is now linked to your account.' });
      setPendingNfcCardSave(false);
      setShowNfcCardRegister(false);

      // Update student data
      await fetchStudentData();

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error saving NFC Card ID:', error);
      setMessage({ type: 'error', text: 'Failed to save NFC Card ID.' });
    } finally {
      setIsSavingNfcCard(false);
    }
  };

  const removeMyNfcCard = async () => {
    if (!window.confirm('Are you sure you want to remove your NFC card? This will unlink the chip from your account.')) {
      return;
    }

    setIsSavingNfcCard(true);
    try {
      const studentRef = ref(db, `users/${auth.currentUser.uid}`);
      await update(studentRef, {
        nfcCard: null,
        nfcCardId: null,
        nfcChipSerialNumber: null,
        nfcCardRemovedAt: new Date().toISOString()
      });

      setMessage({ type: 'success', text: 'NFC card removed successfully!' });
      setNfcCardId('');
      setNfcChipSerialNumber('');
      setShowNfcCardRegister(false);

      // Update student data
      await fetchStudentData();

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error removing NFC card:', error);
      setMessage({ type: 'error', text: 'Failed to remove NFC card.' });
    } finally {
      setIsSavingNfcCard(false);
    }
  };

  // Handle Google Login Toggle
  const handleToggleGoogleLogin = async () => {
    if (!auth.currentUser) return;
    setIsSavingGoogleToggle(true);
    setMessage({ type: '', text: '' });

    try {
      const newStatus = !googleLoginEnabled;
      const userRef = ref(db, `users/${auth.currentUser.uid}`);
      await update(userRef, {
        googleLoginEnabled: newStatus,
        googleLoginEnabledChangedAt: new Date().toISOString(),
        googleLoginEnabledChangedBy: 'student'
      });

      setGoogleLoginEnabled(newStatus);
      setMessage({
        type: 'success',
        text: newStatus
          ? 'Google Login has been activated for your account'
          : 'Google Login has been deactivated for your account'
      });

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error updating Google Login toggle:', error);
      setMessage({ type: 'error', text: 'Failed to update Google Login setting. Please try again.' });
    } finally {
      setIsSavingGoogleToggle(false);
    }
  };

  const maskSensitiveData = (data) => {
    if (!data) return '';
    return '*'.repeat(data.length);
  };

  const ProfileField = ({ icon: Icon, label, value, editable = false }) => (
    <div className="flex items-start space-x-4 p-4 rounded-xl hover:bg-gray-50 transition-all duration-300">
      <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-100 to-violet-100 flex items-center justify-center">
        <Icon size={20} className="text-indigo-600" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{label}</p>
        <p className="text-sm font-medium text-gray-900 break-words">{value || 'Not provided'}</p>
      </div>
    </div>
  );

  const BiometricField = ({ icon: Icon, label, isRegistered, lastUpdated }) => (
    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
      <div className="flex items-center space-x-3">
        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-100 to-cyan-100 flex items-center justify-center">
          <Icon size={20} className="text-blue-600" />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-900">{label}</p>
          <p className="text-xs text-gray-500">
            {isRegistered ? 'Registered' : 'Not registered'}
            {lastUpdated && ` • Updated ${new Date(lastUpdated).toLocaleDateString()}`}
          </p>
        </div>
      </div>
      <div className={`px-3 py-1 rounded-full text-xs font-bold ${
        isRegistered ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
      }`}>
        {isRegistered ? '✓ Active' : '○ Inactive'}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
        <div className="relative bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden animate-slideUp flex items-center justify-center p-8">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
            <p className="text-sm text-gray-500">Loading profile...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden animate-slideUp">
        {/* Header with gradient background */}
        <div className="relative bg-gradient-to-br from-indigo-600 via-purple-600 to-violet-600 p-8 overflow-hidden">
          {/* Animated background elements */}
          <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full blur-2xl animate-pulse"></div>
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-white/5 rounded-full blur-xl animate-pulse" style={{ animationDelay: '0.5s' }}></div>

          {/* Header buttons */}
          <div className="absolute top-6 right-8 flex items-center space-x-2 z-10">
            <button
              onClick={onClose}
              className="p-2 bg-white/20 hover:bg-white/30 rounded-xl backdrop-blur-md transition-all"
              title="Close"
            >
              <X className="w-6 h-6 text-white" />
            </button>
          </div>

          {/* Header content */}
          <div className="relative z-10 text-center text-white">
            <p className="text-xs font-bold tracking-widest uppercase opacity-80 mb-2">
              Your Profile
            </p>
            <h1 className="text-3xl font-bold">{studentData?.fullName || 'Student'}</h1>
            <p className="text-sm text-white/80 mt-1">{studentData?.email || 'No email'}</p>
          </div>
        </div>

        {/* Message Banner */}
        {message.text && (
          <div className={`px-6 py-4 border-b ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}>
            <div className="flex items-center space-x-3">
              {message.type === 'success' ? (
                <CheckCircle size={20} className="text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertTriangle size={20} className="text-red-600 flex-shrink-0" />
              )}
              <p className="text-sm font-medium">{message.text}</p>
            </div>
          </div>
        )}

        {/* Content */}
        <div className="p-8 overflow-y-auto max-h-[calc(90vh-320px)]">
          <div className="space-y-8">
            {/* Profile Photo Section */}
            <div className="flex flex-col items-center">
              <div className="relative group mb-6">
                {/* Photo container */}
                <div className="w-32 h-32 rounded-2xl overflow-hidden border-4 border-indigo-100 shadow-lg bg-gradient-to-br from-indigo-100 to-violet-100 flex items-center justify-center relative">
                  {profilePhoto ? (
                    <img
                      src={profilePhoto}
                      alt={studentData?.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User size={64} className="text-indigo-400" />
                  )}

                  {/* Hover overlay */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                    <Camera size={32} className="text-white" />
                  </div>
                </div>

                {/* Photo actions button */}
                <button
                  onClick={() => setShowPhotoMenu(!showPhotoMenu)}
                  className="absolute bottom-0 right-0 w-10 h-10 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-lg flex items-center justify-center transition-all hover:scale-110 active:scale-95"
                >
                  <Camera size={18} />
                </button>

                {/* Photo menu */}
                {showPhotoMenu && (
                  <div className="absolute bottom-full right-0 mb-2 bg-white rounded-xl shadow-xl border border-gray-200 overflow-hidden animate-slideUp z-20">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingPhoto}
                      className="w-full flex items-center space-x-3 px-4 py-3 hover:bg-indigo-50 transition-colors disabled:opacity-50"
                    >
                      <Upload size={18} className="text-indigo-600" />
                      <span className="text-sm font-medium text-gray-700">{profilePhoto ? 'Update' : 'Upload'} Photo</span>
                    </button>
                    {profilePhoto && (
                      <button
                        onClick={() => {
                          setShowPhotoMenu(false);
                          setShowDeleteConfirm(true);
                        }}
                        disabled={isUploadingPhoto}
                        className="w-full flex items-center space-x-3 px-4 py-3 hover:bg-red-50 transition-colors border-t border-gray-200 disabled:opacity-50"
                      >
                        <Trash2 size={18} className="text-red-600" />
                        <span className="text-sm font-medium text-red-700">Delete Photo</span>
                      </button>
                    )}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  disabled={isUploadingPhoto}
                  className="hidden"
                />
              </div>

              <p className="text-xs text-gray-500 text-center">Click the camera icon to update your photo</p>
            </div>

            {/* Personal Information Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-indigo-600 rounded-full mr-3"></div>
                Personal Information
              </h2>
              <div className="space-y-2">
                <ProfileField icon={User} label="Full Name" value={studentData?.fullName} />
                <ProfileField icon={Mail} label="Email Address" value={studentData?.email} />
                <ProfileField icon={Phone} label="Phone Number" value={studentData?.phone} />
                <ProfileField icon={MapPin} label="Address" value={studentData?.address} />
              </div>
            </div>

            {/* Academic Information Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-violet-600 rounded-full mr-3"></div>
                Academic Information
              </h2>
              <div className="space-y-2">
                <ProfileField icon={Hash} label="Enrollment Number" value={studentData?.enrollmentNo} />
                <ProfileField icon={Hash} label="Roll Number" value={studentData?.rollNo} />
                <ProfileField icon={Building2} label="Department" value={studentData?.department} />
                <ProfileField icon={Building2} label="Section" value={studentData?.section} />
                <ProfileField icon={Users} label="Group" value={studentData?.group || 'Not assigned'} />
                <ProfileField icon={BookOpen} label="Course" value={studentData?.course} />
                <ProfileField icon={BookOpen} label="Year of Study" value={studentData?.yearOfStudy} />
                <ProfileField icon={BookOpen} label="Semester" value={studentData?.yearSemester} />
              </div>
            </div>

            {/* Family Information Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-pink-600 rounded-full mr-3"></div>
                Family Information
              </h2>
              <div className="space-y-2">
                <ProfileField icon={Users} label="Parent/Guardian Name" value={studentData?.parentName} />
                <ProfileField icon={Phone} label="Parent Phone Number" value={studentData?.parentPhone} />
              </div>
            </div>

            {/* Account Information Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-emerald-600 rounded-full mr-3"></div>
                Account Information
              </h2>
              <div className="space-y-4">
                <ProfileField icon={Calendar} label="Account Created" value={studentData?.createdAt ? new Date(studentData.createdAt).toLocaleDateString() : 'N/A'} />
                
                {/* Google Login Toggle */}
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-all duration-300">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center">
                      <Globe size={20} className="text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Google Authentication</p>
                      <p className="text-xs text-gray-500">
                        {googleLoginEnabled 
                          ? 'Google login is currently active as an alternative' 
                          : 'Activate Google login as an alternative to password'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleToggleGoogleLogin}
                    disabled={isSavingGoogleToggle}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                      googleLoginEnabled ? 'bg-indigo-600' : 'bg-gray-200'
                    } disabled:opacity-50`}
                  >
                    <span
                      className={`${
                        googleLoginEnabled ? 'translate-x-6' : 'translate-x-1'
                      } inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ease-in-out`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Dashboard Settings Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-purple-600 rounded-full mr-3"></div>
                Dashboard Settings
              </h2>
              <div className="space-y-2">
                <div className="flex items-center justify-between p-4 rounded-xl hover:bg-gray-50 transition-all duration-300">
                  <div className="flex items-center space-x-4">
                    <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-gradient-to-br from-purple-100 to-pink-100 flex items-center justify-center">
                      <Eye className="w-5 h-5 text-purple-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900">Portrait Warning</p>
                      <p className="text-xs text-gray-500">Show warning when device is in landscape mode</p>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const newValue = !(studentData?.settings?.portraitWarningEnabled !== false);
                      try {
                        const userRef = ref(db, `users/${auth.currentUser.uid}`);
                        await update(userRef, {
                          settings: {
                            ...studentData.settings,
                            portraitWarningEnabled: newValue
                          }
                        });
                        // Update local state
                        setStudentData(prev => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            portraitWarningEnabled: newValue
                          }
                        }));
                      } catch (error) {
                        console.error('Error updating portrait warning setting:', error);
                      }
                    }}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                      studentData?.settings?.portraitWarningEnabled !== false ? 'bg-indigo-600' : 'bg-gray-200'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        studentData?.settings?.portraitWarningEnabled !== false ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Message Centre Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-blue-600 rounded-full mr-3"></div>
                Message Centre
              </h2>
              <div className="bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-blue-200">
                <MessageCentre onUnreadCountChange={onUnreadCountChange} />
              </div>
            </div>

            {/* Biometric & Security Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-orange-600 rounded-full mr-3"></div>
                Biometric & Security Status
              </h2>
              <div className="space-y-4">
                {/* Face Recognition */}
                <BiometricField
                  icon={Camera}
                  label="Face Recognition Data"
                  isRegistered={!!studentData?.faceDescriptor}
                  lastUpdated={studentData?.faceDataUpdatedAt}
                />

                {/* Captured Registration Face Image Display */}
                {studentData?.faceRegistrationImage && (
                  <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-xl mt-2">
                    <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider mb-2">Captured Face (Registration)</p>
                    <div className="flex items-center space-x-4">
                      <div className="w-24 h-24 rounded-lg overflow-hidden border-2 border-blue-200 shadow-sm bg-white">
                        <img 
                          src={studentData.faceRegistrationImage} 
                          alt="Captured during registration" 
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1">
                        <p className="text-xs text-blue-600 italic">
                          This is the face data captured during your registration for biometric verification.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Voice Authentication */}
                <BiometricField
                  icon={Mic}
                  label="Voice Authentication Data"
                  isRegistered={!!studentData?.voiceData}
                  lastUpdated={studentData?.voiceDataUpdatedAt}
                />

                {/* Device ID */}
                <BiometricField
                  icon={Smartphone}
                  label="Device ID"
                  isRegistered={!!studentData?.deviceId}
                  lastUpdated={studentData?.deviceIdUpdatedAt}
                />

                {/* NFC Card */}
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center">
                      <Smartphone size={20} className="text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">NFC Card</p>
                      <p className="text-xs text-gray-500">
                        {studentData?.nfcCardUpdateAllowed
                          ? (studentData?.nfcCardId ? 'Registered' : 'Not registered')
                          : 'Registration blocked by teacher'}
                        {studentData?.nfcCardIdUpdatedAt && ` • Updated ${new Date(studentData.nfcCardIdUpdatedAt).toLocaleDateString()}`}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setShowNfcCardRegister(true);
                      setNfcCardId(studentData?.nfcCardId || '');
                      setNfcScanStatus('');
                      setIsScanningNfc(false);
                    }}
                    disabled={!studentData?.nfcCardUpdateAllowed}
                    className={`px-4 py-2 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 ${
                      studentData?.nfcCardUpdateAllowed
                        ? 'bg-blue-600 hover:bg-blue-700'
                        : 'bg-gray-400 cursor-not-allowed'
                    }`}
                  >
                    <RefreshCw size={16} />
                    <span>{studentData?.nfcCardUpdateAllowed ? (studentData?.nfcCardId ? 'Update' : 'Register') : 'Blocked'}</span>
                  </button>
                </div>

                {/* Fingerprint - Update with Permission Check */}
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-red-100 to-orange-100 flex items-center justify-center">
                      <Fingerprint size={20} className="text-red-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Fingerprint Data</p>
                      <p className="text-xs text-gray-500">
                        {studentData?.fingerprintUpdateAllowed 
                          ? 'Updates allowed' 
                          : 'Updates blocked by teacher'}
                        {(studentData?.fingerprintUpdatedAt || studentData?.fingerprintCredential?.createdAt) &&
                          ` • Updated ${new Date(studentData.fingerprintUpdatedAt || studentData.fingerprintCredential?.createdAt).toLocaleDateString()}`}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowFingerprintRegister(true)}
                    disabled={!studentData?.fingerprintUpdateAllowed}
                    className={`px-4 py-2 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 ${
                      studentData?.fingerprintUpdateAllowed
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-gray-400 cursor-not-allowed'
                    }`}
                  >
                    <RefreshCw size={16} />
                    <span>{studentData?.fingerprintUpdateAllowed ? 'Update' : 'Blocked'}</span>
                  </button>
                </div>

                {/* Palm Recognition - Update with Permission Check */}
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-100 to-pink-100 flex items-center justify-center">
                      <Hand size={20} className="text-purple-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Palm Recognition Data</p>
                      <p className="text-xs text-gray-500">
                        {studentData?.palmUpdateAllowed 
                          ? 'Updates allowed' 
                          : 'Updates blocked by teacher'}
                        {studentData?.palmBiometricUpdatedAt &&
                          ` • Updated ${new Date(studentData.palmBiometricUpdatedAt).toLocaleDateString()}`}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setShowPalmRegistration(true);
                    }}
                    disabled={!studentData?.palmUpdateAllowed}
                    className={`px-4 py-2 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 ${
                      studentData?.palmUpdateAllowed
                        ? 'bg-purple-600 hover:bg-purple-700'
                        : 'bg-gray-400 cursor-not-allowed'
                    }`}
                  >
                    <RefreshCw size={16} />
                    <span>{studentData?.palmUpdateAllowed ? 'Register' : 'Blocked'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Info badge */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start space-x-3">
              <AlertTriangle size={18} className="text-blue-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-blue-900 mb-1">Profile Information</p>
                <p className="text-xs text-blue-800">
                  You can only edit your profile photo. You can register or update your fingerprint if your teacher has allowed it. Contact your teacher if you need to update your fingerprint.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fingerprint Registration Modal */}
      {showFingerprintRegister && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full animate-slideUp">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                  <Fingerprint size={24} className="text-red-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Register Fingerprint</h3>
                  <p className="text-sm text-gray-500">For your account</p>
                </div>
              </div>
              <button
                onClick={() => setShowFingerprintRegister(false)}
                disabled={isFingerprintRegistering}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-900">
                Follow the fingerprint authentication prompt on this device. Position your finger on the biometric sensor when prompted.
              </p>
            </div>

            {fingerprintStatus && (
              <div className="mb-4 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <p className="text-sm text-gray-700 text-center">{fingerprintStatus}</p>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={registerMyFingerprint}
                disabled={isFingerprintRegistering}
                className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {isFingerprintRegistering ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    <span>Registering...</span>
                  </>
                ) : (
                  <>
                    <Fingerprint size={18} />
                    <span>Register Fingerprint</span>
                  </>
                )}
              </button>
              <button
                onClick={() => setShowFingerprintRegister(false)}
                disabled={isFingerprintRegistering}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NFC Card Registration Modal */}
      {showNfcCardRegister && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full animate-slideUp max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                  <Smartphone size={24} className="text-blue-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Register NFC Card</h3>
                  <p className="text-sm text-gray-500">For your account</p>
                </div>
              </div>
              <button
                onClick={() => setShowNfcCardRegister(false)}
                disabled={isSavingNfcCard}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-900">
                {studentData?.nfcCardUpdateAllowed
                  ? 'Register your NFC card by scanning it or entering the ID manually. This will allow your teacher to mark your attendance by tapping your card on their NFC-enabled mobile device. The chip serial number is unique and cannot be cloned.'
                  : 'NFC card registration has been disabled by your teacher. Please contact your teacher to enable this feature.'}
              </p>
            </div>

            {/* NFC Scanning Section */}
            {studentData?.nfcCardUpdateAllowed && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Scan NFC Card</label>
                <div className="flex gap-2 mb-2">
                  <button
                    onClick={scanNfcCard}
                    disabled={isScanningNfc}
                    className="flex-1 px-4 py-2.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors flex items-center justify-center space-x-2"
                  >
                    {isScanningNfc ? (
                      <>
                        <RefreshCw size={18} className="animate-spin" />
                        <span>Scanning...</span>
                      </>
                    ) : (
                      <>
                        <Smartphone size={18} />
                        <span>Tap to Scan Card</span>
                      </>
                    )}
                  </button>
                </div>
                {nfcScanStatus && (
                  <div className={`p-3 rounded-lg border text-sm ${
                    nfcScanStatus.includes('successfully') || nfcScanStatus.includes('cannot be cloned')
                      ? 'bg-green-50 border-green-200 text-green-800'
                      : nfcScanStatus.includes('Error') || nfcScanStatus.includes('failed') || nfcScanStatus.includes('not supported')
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-blue-50 border-blue-200 text-blue-800'
                  }`}>
                    <p>{nfcScanStatus}</p>
                    {!isNfcSupported() && (
                      <p className="mt-2 text-xs">
                        💡 <strong>Alternative:</strong> Use the teacher mobile app to scan your card, or enter the ID manually below.
                      </p>
                    )}
                  </div>
                )}
                <div className="mt-2 text-xs text-gray-500">
                  <p>• Web NFC is supported on Android Chrome and some other mobile browsers</p>
                  <p>• The chip serial number can only be captured via NFC scanning and cannot be entered manually</p>
                </div>
              </div>
            )}

            {nfcCardId && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  NFC Card ID <span className="text-green-600">(Scanned)</span>
                </label>
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-xs text-green-700 font-mono break-all">{maskSensitiveData(nfcCardId)}</p>
                  <p className="text-xs text-green-600 mt-2">Captured during NFC scan</p>
                </div>
              </div>
            )}

            {/* Chip Serial Number Display */}
            {nfcChipSerialNumber && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Chip Serial Number</label>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <p className="text-xs text-amber-600 font-mono break-all">{maskSensitiveData(nfcChipSerialNumber)}</p>
                  <p className="text-xs text-amber-700 mt-2">This unique hardware identifier cannot be cloned and will be securely stored with your account.</p>
                </div>
              </div>
            )}

            <div className="flex gap-3 flex-col sm:flex-row">
              <button
                onClick={saveMyNfcCardId}
                disabled={isSavingNfcCard || !nfcCardId.trim() || !nfcChipSerialNumber.trim() || !studentData?.nfcCardUpdateAllowed}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {isSavingNfcCard ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : !studentData?.nfcCardUpdateAllowed ? (
                  <>
                    <Lock size={18} />
                    <span>Blocked by Teacher</span>
                  </>
                ) : (
                  <>
                    <Smartphone size={18} />
                    <span>{studentData?.nfcCardId ? 'Update' : 'Save'} NFC Card</span>
                  </>
                )}
              </button>
              {studentData?.nfcCardId && (
                <button
                  onClick={removeMyNfcCard}
                  disabled={isSavingNfcCard}
                  className="px-4 py-2.5 bg-red-100 hover:bg-red-200 text-red-700 font-semibold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center space-x-2"
                >
                  <Trash2 size={18} />
                  <span>Remove</span>
                </button>
              )}
              <button
                onClick={() => setShowNfcCardRegister(false)}
                disabled={isSavingNfcCard}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Palm Registration Modal */}
      {showPalmRegistration && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full animate-slideUp max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center">
                  <Hand size={24} className="text-purple-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Register Palm</h3>
                  <p className="text-sm text-gray-500">For your account</p>
                </div>
              </div>
              <button
                onClick={() => setShowPalmRegistration(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-900">
                {studentData?.palmUpdateAllowed
                  ? 'Register your palm biometric for attendance marking. Follow the on-screen instructions and ensure good lighting.'
                  : 'Palm registration has been disabled by your teacher. Please contact your teacher to enable this feature.'}
              </p>
            </div>

            {studentData?.palmUpdateAllowed && !isPalmRegistering && (
              <StudentPalmRegistration
                userId={auth.currentUser?.uid}
                onComplete={async (enrollmentRecord) => {
                  try {
                    const studentRef = ref(db, `users/${auth.currentUser.uid}`);
                    await update(studentRef, {
                      palmBiometric: enrollmentRecord,
                      palmBiometricUpdatedAt: new Date().toISOString(),
                      palmBiometricUpdatedBy: 'student'
                    });

                    setMessage({ type: 'success', text: 'Palm registration successful!' });
                    setShowPalmRegistration(false);
                    await fetchStudentData();

                    setTimeout(() => {
                      setMessage({ type: '', text: '' });
                    }, 3000);
                  } catch (error) {
                    console.error('Error saving palm biometric:', error);
                    setPalmRegistrationStatus('Error: ' + error.message);
                  }
                }}
                onCancel={() => {
                  setShowPalmRegistration(false);
                }}
              />
            )}

            {!studentData?.palmUpdateAllowed && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg mb-4">
                <p className="text-sm text-red-800">
                  Your teacher has not allowed palm registration. Please contact your teacher to enable this feature.
                </p>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => setShowPalmRegistration(false)}
                className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Photo Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full animate-slideUp">
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                <AlertTriangle size={24} className="text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">Delete Profile Photo?</h3>
                <p className="text-sm text-gray-500">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-sm text-gray-700 mb-6">
              Are you sure you want to delete your profile photo? You can upload a new one anytime.
            </p>

            <div className="flex gap-3">
              <button
                onClick={handleDeletePhoto}
                disabled={isUploadingPhoto}
                className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUploadingPhoto ? 'Deleting...' : 'Delete'}
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isUploadingPhoto}
                className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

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
          animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }
      `}</style>
    </div>
  );
};

export default StudentProfileViewModal;