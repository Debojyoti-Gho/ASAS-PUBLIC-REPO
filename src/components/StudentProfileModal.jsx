import React, { useState, useRef, useEffect } from 'react';
import {
  X, User, Mail, Phone, Building2, Hash, BookOpen, MapPin, Users,
  Calendar, Camera, Upload, Trash2, AlertTriangle, CheckCircle, RotateCcw,
  Edit3, Save, Mic, Fingerprint, Smartphone, RefreshCw, Eye, EyeOff, Lock,
  ChevronRight, TrendingUp, AlertCircle, Globe, ScanFace
} from 'lucide-react';
import { ref, update } from 'firebase/database';
import { db } from '../firebaseConfig';
import { loadFaceModels, captureFaceDescriptor, generateDescriptorFromImage } from '../faceRecognition';
import { registerVoice, isVoiceAvailable, cleanupAudio } from '../voiceAuth';
import { palmRecognition } from '../palmRecognitionService';
import StudentPalmRegistration from './StudentPalmRegistration';
import { generateDeviceFingerprint } from '../deviceFingerprint';
import { generateFingerprintRegistrationToken, generateFacePhotoRegistrationToken } from '../authService';
import { sendFingerprintRegistrationEmail, sendFacePhotoRegistrationEmail } from '../emailService';
import { updateIndividualStudentSemester, getSemesterProgressionPreview, revertSemesterUpdates, getSemesterUpdateHistory } from '../semesterAutoUpdateService';

const ProfileField = ({ icon: Icon, label, value, fieldKey, isEditing, context, editedFields, handleFieldChange, editable = true }) => (
  <div className="flex items-start space-x-4 p-4 rounded-xl hover:bg-gray-50 transition-all duration-300">
    <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-100 to-violet-100 flex items-center justify-center">
      <Icon size={20} className="text-indigo-600" />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{label}</p>
      {isEditing && context === 'teacher' && editable && fieldKey ? (
        <input
          type="text"
          value={editedFields[fieldKey] || ''}
          onChange={(e) => handleFieldChange(fieldKey, e.target.value)}
          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          placeholder={`Enter ${label.toLowerCase()}`}
        />
      ) : (
        <p className="text-sm font-medium text-gray-900 break-words">{value || 'Not provided'}</p>
      )}
    </div>
  </div>
);

const StudentProfileModal = ({ isOpen, onClose, student, context = 'student', onStudentUpdate, onStudentDelete }) => {
  const [profilePhoto, setProfilePhoto] = useState(student?.profilePhoto || null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showPhotoMenu, setShowPhotoMenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showDeleteStudentConfirm, setShowDeleteStudentConfirm] = useState(false);
  const [isDeletingStudent, setIsDeletingStudent] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const fileInputRef = useRef(null);
  
  // Teacher editing states
  const [isEditing, setIsEditing] = useState(false);
  const [editedFields, setEditedFields] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  // Fingerprint registration state
  const [isSendingFingerprintLink, setIsSendingFingerprintLink] = useState(false);
  const [isSendingFacePhotoLink, setIsSendingFacePhotoLink] = useState(false);
  
  // Face recapture states
  const [showFaceRecapture, setShowFaceRecapture] = useState(false);
  const [faceRecaptureStatus, setFaceRecaptureStatus] = useState('');
  const [isCapturingFace, setIsCapturingFace] = useState(false);
  const [isUploadingFaceImage, setIsUploadingFaceImage] = useState(false);
  const faceImageInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  
  // Voice recapture states
  const [showVoiceRecapture, setShowVoiceRecapture] = useState(false);
  const [voiceRecaptureStatus, setVoiceRecaptureStatus] = useState('');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  
  // Device ID states
  const [showDeviceIdEdit, setShowDeviceIdEdit] = useState(false);
  const [manualDeviceId, setManualDeviceId] = useState(student?.deviceId || '');
  const [isGeneratingDeviceId, setIsGeneratingDeviceId] = useState(false);

  // NFC Card states
  const [showNfcCardEdit, setShowNfcCardEdit] = useState(false);
  const [nfcCardId, setNfcCardId] = useState(student?.nfcCardId || '');
  const [nfcChipSerialNumber, setNfcChipSerialNumber] = useState(student?.nfcChipSerialNumber || '');
  const [isSavingNfcCard, setIsSavingNfcCard] = useState(false);
  const [isScanningNfc, setIsScanningNfc] = useState(false);
  const [nfcScanStatus, setNfcScanStatus] = useState('');
  const [pendingNfcCardSave, setPendingNfcCardSave] = useState(false);
  const [showChipSerialNumber, setShowChipSerialNumber] = useState(false);
  
  // Fingerprint toggle state
  const [fingerprintUpdateAllowed, setFingerprintUpdateAllowed] = useState(student?.fingerprintUpdateAllowed || false);
  const [isSavingFingerprintToggle, setIsSavingFingerprintToggle] = useState(false);
  const [groupUpdateAllowed, setGroupUpdateAllowed] = useState(student?.groupUpdateAllowed !== undefined ? student.groupUpdateAllowed : false);
  const [isSavingGroupToggle, setIsSavingGroupToggle] = useState(false);

  // NFC Card toggle state
  const [nfcCardUpdateAllowed, setNfcCardUpdateAllowed] = useState(student?.nfcCardUpdateAllowed !== undefined ? student.nfcCardUpdateAllowed : false);
  const [isSavingNfcCardToggle, setIsSavingNfcCardToggle] = useState(false);
  
  // Google Login state
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(student?.googleLoginEnabled || false);
  const [isSavingGoogleToggle, setIsSavingGoogleToggle] = useState(false);

  // Palm registration states
  const [showPalmRegistration, setShowPalmRegistration] = useState(false);
  const [palmRegistrationStatus, setPalmRegistrationStatus] = useState('');
  const [isPalmRegistering, setIsPalmRegistering] = useState(false);
  const [palmEnrollmentData, setPalmEnrollmentData] = useState(student?.palmBiometric || null);
  const [palmUpdateAllowed, setPalmUpdateAllowed] = useState(student?.palmUpdateAllowed || false);
  const [isSavingPalmToggle, setIsSavingPalmToggle] = useState(false);
  const palmVideoRef = useRef(null);
  const palmCanvasRef = useRef(null);
  
  // Semester update state
  const [isUpdatingSemester, setIsUpdatingSemester] = useState(false);
  const [semesterPreview, setSemesterPreview] = useState(null);
  const [semesterHistory, setSemesterHistory] = useState(null);
  const [isRevertingSemester, setIsRevertingSemester] = useState(false);
  
  // Initialize edited fields and semester preview when student changes
  useEffect(() => {
    if (student) {
      setEditedFields({
        fullName: student.fullName || '',
        email: student.email || '',
        phone: student.phone || '',
        address: student.address || '',
        enrollmentNo: student.enrollmentNo || '',
        rollNo: student.rollNo || '',
        department: student.department || '',
        section: student.section || '',
        course: student.course || '',
        yearOfStudy: student.yearOfStudy || '',
        yearSemester: student.yearSemester || '',
        parentName: student.parentName || '',
        parentPhone: student.parentPhone || '',
        group: student.group || ''
      });
      setManualDeviceId(student.deviceId || '');
      setGroupUpdateAllowed(student?.groupUpdateAllowed !== undefined ? student.groupUpdateAllowed : false);
      setNfcCardUpdateAllowed(student?.nfcCardUpdateAllowed !== undefined ? student.nfcCardUpdateAllowed : false);
      setGoogleLoginEnabled(student?.googleLoginEnabled || false);
      
      // Calculate semester progression preview
      const preview = getSemesterProgressionPreview(
        student.yearSemester || student.semester || '1', 
        student.yearOfStudy || '1'
      );
      setSemesterPreview(preview);
      
      // Load semester history for revert functionality
      loadSemesterHistory();
    }
  }, [student]);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      cleanupAudio();
    };
  }, []);

  if (!isOpen || !student) return null;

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
        const studentRef = ref(db, `users/${student.uid}`);
        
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
      const studentRef = ref(db, `users/${student.uid}`);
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

  // Handle field change for editing
  const handleFieldChange = (field, value) => {
    setEditedFields(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Save edited fields
  const handleSaveFields = async () => {
    setIsSaving(true);
    setMessage({ type: '', text: '' });

    try {
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        ...editedFields,
        updatedAt: new Date().toISOString(),
        updatedBy: 'teacher'
      });

      setMessage({ type: 'success', text: 'Student profile updated successfully!' });
      setIsEditing(false);
      
      // Notify parent component of update
      if (onStudentUpdate) {
        onStudentUpdate({ ...student, ...editedFields });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error saving fields:', error);
      setMessage({ type: 'error', text: 'Failed to save changes. Please try again.' });
    } finally {
      setIsSaving(false);
    }
  };

  // Face Recapture Functions
  const startFaceRecapture = async () => {
    setShowFaceRecapture(true);
    setFaceRecaptureStatus('Loading face recognition models...');
    
    try {
      await loadFaceModels();
      setFaceRecaptureStatus('Starting camera...');
      
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 640, height: 480 }
      });
      
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      
      setFaceRecaptureStatus('Position your face in the center and click "Capture Face"');
    } catch (error) {
      console.error('Error starting face recapture:', error);
      setFaceRecaptureStatus('Error: ' + error.message);
    }
  };

  const captureFace = async () => {
    if (!videoRef.current) return;
    
    setIsCapturingFace(true);
    setFaceRecaptureStatus('Capturing face data...');
    
    try {
      const faceDescriptor = await captureFaceDescriptor(videoRef.current, (progress) => {
        setFaceRecaptureStatus(progress);
      });
      
      // Save face data to database
      const studentRef = ref(db, `users/${student.uid}`);
      
      // Capture the face image for display in profile
      let capturedFaceImage = null;
      if (videoRef.current) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = videoRef.current.videoWidth;
          canvas.height = videoRef.current.videoHeight;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(videoRef.current, 0, 0);
          capturedFaceImage = canvas.toDataURL('image/jpeg', 0.8);
        } catch (imageErr) {
          console.warn('Failed to capture face image:', imageErr);
        }
      }

      const updates = {
        faceDescriptor: Array.from(faceDescriptor),
        faceRegistrationImage: capturedFaceImage,
        faceDataUpdatedAt: new Date().toISOString(),
        faceDataUpdatedBy: 'teacher'
      };

      await update(studentRef, updates);

      setMessage({ type: 'success', text: 'Face data recaptured successfully!' });
      closeFaceRecapture();

      // Notify parent component of the update
      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          ...updates
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error capturing face:', error);
      setFaceRecaptureStatus('Error: ' + error.message);
    } finally {
      setIsCapturingFace(false);
    }
  };

  const closeFaceRecapture = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setShowFaceRecapture(false);
    setFaceRecaptureStatus('');
  };

  const handleFaceImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Photo size must be less than 5MB' });
      return;
    }

    setIsUploadingFaceImage(true);
    setMessage({ type: 'info', text: 'Processing image for face verification...' });

    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Photo = reader.result;
        
        // Create an image element to process
        const img = new Image();
        img.src = base64Photo;
        img.onload = async () => {
          try {
            const descriptor = await generateDescriptorFromImage(img);
            
            // Save to database
            const studentRef = ref(db, `users/${student.uid}`);
            const faceDescriptorObj = Object.fromEntries(
              Array.from(descriptor).map((value, index) => [index.toString(), value])
            );
            
            const updates = {
              faceDescriptor: faceDescriptorObj,
              faceRegistrationImage: base64Photo,
              faceDataUpdatedAt: new Date().toISOString(),
              faceDataUpdatedBy: 'teacher_manual_upload'
            };

            await update(studentRef, updates);

            setMessage({ type: 'success', text: 'Student face image and verification data updated!' });
            
            if (onStudentUpdate) {
              onStudentUpdate({ ...student, ...updates });
            }

            setTimeout(() => {
              setMessage({ type: '', text: '' });
            }, 3000);
          } catch (err) {
            console.error('Error processing face image:', err);
            setMessage({ type: 'error', text: err.message || 'Failed to process face from image.' });
          } finally {
            setIsUploadingFaceImage(false);
          }
        };
        img.onerror = () => {
          setMessage({ type: 'error', text: 'Failed to load image.' });
          setIsUploadingFaceImage(false);
        };
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Error uploading face image:', error);
      setMessage({ type: 'error', text: 'Failed to upload image. Please try again.' });
      setIsUploadingFaceImage(false);
    }
  };

  const handleShareFacePhotoLink = async () => {
    if (!student?.email) {
      setMessage({ type: 'error', text: 'Student email not found.' });
      return;
    }

    setIsSendingFacePhotoLink(true);
    setMessage({ type: 'info', text: 'Generating secure link...' });

    try {
      const result = await generateFacePhotoRegistrationToken(student.uid);
      if (result.success) {
        const registrationLink = `${window.location.origin}/?action=face-photo-registration&token=${result.token}`;
        
        const emailResult = await sendFacePhotoRegistrationEmail({
          email: student.email,
          link: registrationLink,
          studentName: student.fullName,
          expiresAt: result.expiresAt
        });

        if (emailResult.success) {
          setMessage({ type: 'success', text: `Face photo upload link sent to ${student.email}` });
        } else {
          setMessage({ type: 'error', text: emailResult.message || 'Failed to send email.' });
        }
      } else {
        setMessage({ type: 'error', text: result.message || 'Failed to generate link.' });
      }
    } catch (error) {
      console.error('Error sharing face photo link:', error);
      setMessage({ type: 'error', text: 'An unexpected error occurred.' });
    } finally {
      setIsSendingFacePhotoLink(false);
      setTimeout(() => setMessage({ type: '', text: '' }), 5000);
    }
  };

  // Voice Recapture Functions
  const startVoiceRecapture = async () => {
    if (!isVoiceAvailable()) {
      setMessage({ type: 'error', text: 'Voice recording is not available on this device.' });
      return;
    }
    
    setShowVoiceRecapture(true);
    setVoiceRecaptureStatus('Click "Start Recording" and speak clearly for 3 seconds.');
  };

  const recordVoice = async () => {
    setIsRecordingVoice(true);
    setVoiceRecaptureStatus('Recording... Please speak clearly.');
    
    try {
      const voiceData = await registerVoice();
      
      // Save voice data to database
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        voiceData: voiceData,
        voiceDataUpdatedAt: new Date().toISOString(),
        voiceDataUpdatedBy: 'teacher'
      });
  
      setMessage({ type: 'success', text: 'Voice data recaptured successfully!' });
      closeVoiceRecapture();
  
      // Notify parent component of the update
      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          voiceData: voiceData,
          voiceDataUpdatedAt: new Date().toISOString(),
          voiceDataUpdatedBy: 'teacher'
        });
      }
  
      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error recording voice:', error);
      setVoiceRecaptureStatus('Error: ' + error.message);
    } finally {
      setIsRecordingVoice(false);
    }
  };

  const closeVoiceRecapture = () => {
    cleanupAudio();
    setShowVoiceRecapture(false);
    setVoiceRecaptureStatus('');
  };

  const startPalmRegistration = async () => {
    setShowPalmRegistration(true);
    setPalmRegistrationStatus('Initializing palm recognition...');
  };

  const handlePalmRegistration = async (enrollmentRecord) => {
    try {
      setIsPalmRegistering(true);
      setPalmRegistrationStatus('Saving palm biometric data...');

      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        palmBiometric: {
          templateData: enrollmentRecord.templateData,
          enrollmentDate: enrollmentRecord.enrollmentDate,
          enrollmentVersion: enrollmentRecord.enrollmentVersion,
          quality: enrollmentRecord.quality,
          livenessScore: enrollmentRecord.livenessScore,
        },
        'biometrics/palm': true,
        palmUpdatedAt: new Date().toISOString(),
        palmUpdatedBy: 'teacher'
      });

      setPalmEnrollmentData(enrollmentRecord);
      setMessage({ type: 'success', text: 'Palm biometric registered successfully!' });
      setShowPalmRegistration(false);

      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          palmBiometric: enrollmentRecord,
          biometrics: { ...student.biometrics, palm: true },
          palmUpdatedAt: new Date().toISOString(),
          palmUpdatedBy: 'teacher'
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error registering palm:', error);
      setMessage({ type: 'error', text: 'Failed to register palm biometric: ' + error.message });
    } finally {
      setIsPalmRegistering(false);
    }
  };

  const handleTogglePalmUpdate = async () => {
    setIsSavingPalmToggle(true);
    try {
      const newValue = !palmUpdateAllowed;
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        palmUpdateAllowed: newValue
      });

      setPalmUpdateAllowed(newValue);
      setMessage({ 
        type: 'success', 
        text: `Palm registration update ${newValue ? 'enabled' : 'disabled'} for student.` 
      });

      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          palmUpdateAllowed: newValue
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error toggling palm update:', error);
      setMessage({ type: 'error', text: 'Failed to update settings.' });
    } finally {
      setIsSavingPalmToggle(false);
    }
  };

  // Device ID Functions
  const handleDeviceIdChange = (e) => {
    setManualDeviceId(e.target.value);
  };

  const generateNewDeviceId = async () => {
    setIsGeneratingDeviceId(true);
    try {
      const newDeviceId = await generateDeviceFingerprint();
      setManualDeviceId(newDeviceId);
    } catch (error) {
      console.error('Error generating device ID:', error);
      setMessage({ type: 'error', text: 'Failed to generate device ID.' });
    } finally {
      setIsGeneratingDeviceId(false);
    }
  };

  const saveDeviceId = async () => {
    if (!manualDeviceId.trim()) {
      setMessage({ type: 'error', text: 'Device ID cannot be empty.' });
      return;
    }

    setIsSaving(true);
    try {
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        deviceId: manualDeviceId.trim(),
        deviceIdUpdatedAt: new Date().toISOString(),
        deviceIdUpdatedBy: 'teacher'
      });

      setMessage({ type: 'success', text: 'Device ID updated successfully!' });
      setShowDeviceIdEdit(false);

      // Notify parent component of the update
      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          deviceId: manualDeviceId.trim(),
          deviceIdUpdatedAt: new Date().toISOString(),
          deviceIdUpdatedBy: 'teacher'
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error saving device ID:', error);
      setMessage({ type: 'error', text: 'Failed to save device ID.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendFingerprintLink = async () => {
    if (!student?.email) {
      setMessage({ type: 'error', text: 'Student email is required to send registration link.' });
      return;
    }

    setIsSendingFingerprintLink(true);
    setMessage({ type: '', text: '' });

    try {
      // Generate registration token
      const tokenResult = await generateFingerprintRegistrationToken(student.uid);
      if (!tokenResult.success) {
        throw new Error(tokenResult.message);
      }

      // Create registration link
      const registrationLink = `${window.location.origin}/?action=register-fingerprint&token=${tokenResult.token}`;

      // Send email
      const emailResult = await sendFingerprintRegistrationEmail({
        email: student.email,
        link: registrationLink,
        studentName: student.fullName || 'Student',
        expiresAt: tokenResult.expiresAt
      });

      if (emailResult.success) {
        setMessage({ 
          type: 'success', 
          text: `Fingerprint registration link sent to ${student.email}!` 
        });
        
        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 5000);
      } else {
        throw new Error(emailResult.message);
      }
    } catch (error) {
      console.error('Error sending fingerprint link:', error);
      setMessage({ type: 'error', text: `Failed to send link: ${error.message}` });
    } finally {
      setIsSendingFingerprintLink(false);
    }
  };

  // NFC Card Functions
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
      setNfcScanStatus('Web NFC is not supported on this device/browser. Please use manual entry.');
      return;
    }

    setIsScanningNfc(true);
    setNfcScanStatus('Ready to scan... Bring the student\'s NFC card close to the device.');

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

  const saveNfcCardId = async () => {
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
      const studentRef = ref(db, `users/${student.uid}`);
      const nfcData = {
        cardId: nfcCardId.trim(),
        chipSerialNumber: nfcChipSerialNumber.trim(),
        registeredAt: new Date().toISOString(),
        registeredBy: 'teacher'
      };
      await update(studentRef, {
        nfcCard: nfcData,
        nfcCardId: nfcCardId.trim(),
        nfcChipSerialNumber: nfcChipSerialNumber.trim(),
        nfcCardIdUpdatedAt: new Date().toISOString(),
        nfcCardIdUpdatedBy: 'teacher'
      });

      setMessage({ type: 'success', text: 'NFC Card registered successfully! This specific chip is now linked to the student account.' });
      setPendingNfcCardSave(false);
      setShowNfcCardEdit(false);

      // Notify parent component of the update
      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          nfcCardId: nfcCardId.trim(),
          nfcChipSerialNumber: nfcChipSerialNumber.trim(),
          nfcCardIdUpdatedAt: new Date().toISOString(),
          nfcCardIdUpdatedBy: 'teacher'
        });
      }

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

  const removeNfcCardId = async () => {
    if (!window.confirm('Are you sure you want to remove this student\'s NFC card? This will unlink the chip from their account.')) {
      return;
    }

    setIsSavingNfcCard(true);
    try {
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        nfcCard: null,
        nfcCardId: null,
        nfcChipSerialNumber: null,
        nfcCardRemovedAt: new Date().toISOString()
      });

      setMessage({ type: 'success', text: 'NFC card removed successfully!' });
      setNfcCardId('');
      setNfcChipSerialNumber('');
      setShowNfcCardEdit(false);

      // Notify parent component of the update
      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          nfcCardId: null,
          nfcChipSerialNumber: null,
          nfcCardRemovedAt: new Date().toISOString()
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error removing NFC Card ID:', error);
      setMessage({ type: 'error', text: 'Failed to remove NFC Card.' });
    } finally {
      setIsSavingNfcCard(false);
    }
  };

  // Handle Fingerprint Update Toggle
  const handleToggleFingerprintUpdate = async () => {
    setIsSavingFingerprintToggle(true);
    setMessage({ type: '', text: '' });
    
    try {
      const newStatus = !fingerprintUpdateAllowed;
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        fingerprintUpdateAllowed: newStatus,
        fingerprintUpdateAllowedChangedAt: new Date().toISOString(),
        fingerprintUpdateAllowedChangedBy: 'teacher'
      });
      
      setFingerprintUpdateAllowed(newStatus);
      setMessage({ 
        type: 'success', 
        text: newStatus 
          ? 'Student can now update fingerprint from their device' 
          : 'Student fingerprint update has been disabled'
      });
      
      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          fingerprintUpdateAllowed: newStatus,
          fingerprintUpdateAllowedChangedAt: new Date().toISOString()
        });
      }
      
      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error updating fingerprint toggle:', error);
      setMessage({ type: 'error', text: 'Failed to update fingerprint setting. Please try again.' });
    } finally {
      setIsSavingFingerprintToggle(false);
    }
  };

  // Handle Group Update Toggle
  const handleToggleGroupUpdate = async () => {
    setIsSavingGroupToggle(true);
    setMessage({ type: '', text: '' });

    try {
      const newStatus = !groupUpdateAllowed;
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        groupUpdateAllowed: newStatus,
        groupUpdateAllowedChangedAt: new Date().toISOString(),
        groupUpdateAllowedChangedBy: 'teacher'
      });

      setGroupUpdateAllowed(newStatus);
      setMessage({
        type: 'success',
        text: newStatus
          ? 'Student can now update their group from their dashboard'
          : 'Student group update has been disabled'
      });

      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          groupUpdateAllowed: newStatus,
          groupUpdateAllowedChangedAt: new Date().toISOString()
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error updating group toggle:', error);
      setMessage({ type: 'error', text: 'Failed to update group setting. Please try again.' });
    } finally {
      setIsSavingGroupToggle(false);
    }
  };

  // Handle NFC Card Update Toggle
  const handleToggleNfcCardUpdate = async () => {
    setIsSavingNfcCardToggle(true);
    setMessage({ type: '', text: '' });

    try {
      const newStatus = !nfcCardUpdateAllowed;
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        nfcCardUpdateAllowed: newStatus,
        nfcCardUpdateAllowedChangedAt: new Date().toISOString(),
        nfcCardUpdateAllowedChangedBy: 'teacher'
      });

      setNfcCardUpdateAllowed(newStatus);
      setMessage({
        type: 'success',
        text: newStatus
          ? 'Student can now register their NFC card from their dashboard'
          : 'Student NFC card registration has been disabled'
      });

      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          nfcCardUpdateAllowed: newStatus,
          nfcCardUpdateAllowedChangedAt: new Date().toISOString()
        });
      }

      setTimeout(() => {
        setMessage({ type: '', text: '' });
      }, 3000);
    } catch (error) {
      console.error('Error updating NFC card toggle:', error);
      setMessage({ type: 'error', text: 'Failed to update NFC card setting. Please try again.' });
    } finally {
      setIsSavingNfcCardToggle(false);
    }
  };

  // Handle Google Login Toggle
  const handleToggleGoogleLogin = async () => {
    setIsSavingGoogleToggle(true);
    setMessage({ type: '', text: '' });

    try {
      const newStatus = !googleLoginEnabled;
      const userRef = ref(db, `users/${student.uid}`);
      await update(userRef, {
        googleLoginEnabled: newStatus,
        googleLoginEnabledChangedAt: new Date().toISOString(),
        googleLoginEnabledChangedBy: context
      });

      setGoogleLoginEnabled(newStatus);
      setMessage({
        type: 'success',
        text: newStatus
          ? 'Google Login has been activated for this account'
          : 'Google Login has been deactivated for this account'
      });

      if (onStudentUpdate) {
        onStudentUpdate({
          ...student,
          googleLoginEnabled: newStatus,
          googleLoginEnabledChangedAt: new Date().toISOString()
        });
      }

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

  // Handle Semester Update
  const handleUpdateSemester = async () => {
    if (!semesterPreview?.next) {
      setMessage({ type: 'error', text: 'Student has reached the maximum semester.' });
      return;
    }
    
    setIsUpdatingSemester(true);
    setMessage({ type: '', text: '' });
    
    try {
      const result = await updateIndividualStudentSemester(
        student.uid,
        student.yearSemester || student.semester || '1',
        student.yearOfStudy || '1'
      );
      
      if (result.success) {
        setMessage({ 
          type: 'success', 
          text: `Semester updated: ${result.previousSemester} (Year ${result.previousYear}) → ${result.newSemester} (Year ${result.newYear})`
        });
        
        // Update semester preview
        const newPreview = getSemesterProgressionPreview(
          result.newSemester.toString(),
          result.newYear.toString()
        );
        setSemesterPreview(newPreview);
        
        // Notify parent component of the update
        if (onStudentUpdate) {
          onStudentUpdate({
            ...student,
            yearSemester: result.newSemester.toString(),
            yearOfStudy: result.newYear.toString(),
            semesterUpdatedAt: new Date().toISOString()
          });
        }
        
        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 3000);
      } else {
        setMessage({ type: 'error', text: result.message || 'Failed to update semester' });
      }
    } catch (error) {
      console.error('Error updating semester:', error);
      setMessage({ type: 'error', text: 'Failed to update semester. Please try again.' });
    } finally {
      setIsUpdatingSemester(false);
    }
  };

  // Handle Semester Revert
  const handleRevertSemester = async () => {
    setIsRevertingSemester(true);
    setMessage({ type: '', text: '' });
    
    try {
      const currentSemester = parseInt(student.yearSemester || student.semester || '1');
      const result = await revertSemesterUpdates('specific', {
        studentUid: student.uid,
        previousSemester: currentSemester - 1,
        previousYear: parseInt(student.yearOfStudy || '1')
      });
      
      if (result.success) {
        setMessage({ 
          type: 'success', 
          text: `Semester reverted successfully for ${result.revertedStudents} student(s)`
        });
        
        // Update semester preview to show the reverted state
        const revertedPreview = getSemesterProgressionPreview(
          (currentSemester - 1).toString(),
          student.yearOfStudy || '1'
        );
        setSemesterPreview(revertedPreview);
        
        // Notify parent component of the update
        if (onStudentUpdate) {
          onStudentUpdate({
            ...student,
            yearSemester: (parseInt(student.yearSemester) - 1).toString(),
            yearOfStudy: student.yearOfStudy,
            semesterUpdatedAt: new Date().toISOString()
          });
        }
        
        setTimeout(() => {
          setMessage({ type: '', text: '' });
        }, 3000);
      } else {
        setMessage({ type: 'error', text: result.message || 'Failed to revert semester' });
      }
    } catch (error) {
      console.error('Error reverting semester:', error);
      setMessage({ type: 'error', text: 'Failed to revert semester. Please try again.' });
    } finally {
      setIsRevertingSemester(false);
    }
  };

  // Load semester history
  const loadSemesterHistory = async () => {
    try {
      const history = await getSemesterUpdateHistory();
      if (history.success) {
        setSemesterHistory(history.history);
      }
    } catch (error) {
      console.error('Error loading semester history:', error);
    }
  };

  // Delete Student Function
  const handleDeleteStudent = async () => {
    setIsDeletingStudent(true);
    try {
      const studentRef = ref(db, `users/${student.uid}`);
      // Instead of deleting, we mark as deleted for data integrity
      await update(studentRef, {
        deleted: true,
        deletedAt: new Date().toISOString(),
        deletedBy: 'teacher'
      });
      
      setMessage({ type: 'success', text: 'Student deleted successfully!' });
      setShowDeleteStudentConfirm(false);
      
      // Notify parent component
      if (onStudentDelete) {
        onStudentDelete(student.uid);
      }
      
      // Close modal after short delay
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (error) {
      console.error('Error deleting student:', error);
      setMessage({ type: 'error', text: 'Failed to delete student. Please try again.' });
    } finally {
      setIsDeletingStudent(false);
    }
  };

  const maskSensitiveData = (data) => {
    if (!data) return '';
    return '*'.repeat(data.length);
  };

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
              {context === 'teacher' ? 'Student Profile' : 'Your Profile'}
            </p>
            <h1 className="text-3xl font-bold">{student.fullName || 'Student'}</h1>
            <p className="text-sm text-white/80 mt-1">{student.email || 'No email'}</p>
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
                      alt={student.fullName}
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
                <ProfileField icon={User} label="Full Name" value={student.fullName} fieldKey="fullName" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={Mail} label="Email Address" value={student.email} fieldKey="email" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={Phone} label="Phone Number" value={student.phone} fieldKey="phone" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={MapPin} label="Address" value={student.address} fieldKey="address" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
              </div>
            </div>

            {/* Academic Information Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-violet-600 rounded-full mr-3"></div>
                Academic Information
              </h2>
              <div className="space-y-2">
                <ProfileField icon={Hash} label="Enrollment Number" value={student.enrollmentNo} fieldKey="enrollmentNo" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={Hash} label="Roll Number" value={student.rollNo} fieldKey="rollNo" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={Building2} label="Department" value={student.department} fieldKey="department" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={Building2} label="Section" value={student.section} fieldKey="section" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={Users} label="Group" value={student.group || 'Not assigned'} fieldKey="group" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={BookOpen} label="Course" value={student.course} fieldKey="course" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={BookOpen} label="Year of Study" value={student.yearOfStudy} fieldKey="yearOfStudy" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={BookOpen} label="Semester" value={student.yearSemester} fieldKey="yearSemester" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
              </div>
            </div>

            {/* Semester Update Section - Teacher Only */}
            {context === 'teacher' && (
              <div>
                <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                  <div className="w-1 h-6 bg-cyan-600 rounded-full mr-3"></div>
                  Semester Advancement
                </h2>
                <div className="bg-gradient-to-br from-cyan-50 to-blue-50 rounded-xl p-6 border border-cyan-200">
                  <div className="space-y-4">
                    {/* Current Semester Display */}
                    <div className="flex items-center space-x-4">
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Current Status</p>
                        <p className="text-lg font-bold text-gray-900">
                          {semesterPreview?.current?.display || 'N/A'}
                        </p>
                      </div>
                    </div>
                    
                    {/* Progression Arrow and Preview */}
                    {semesterPreview?.next ? (
                      <div className="flex items-center space-x-4 py-4 border-t border-cyan-200">
                        <div className="flex-1">
                          <p className="text-xs font-semibold text-cyan-600 uppercase tracking-wider mb-2">Next Progression</p>
                          <div className="flex items-center space-x-2">
                            <div className="px-3 py-2 bg-white rounded-lg border border-cyan-300">
                              <p className="text-sm font-semibold text-gray-900">{semesterPreview.current.display}</p>
                            </div>
                            <ChevronRight size={20} className="text-cyan-600" />
                            <div className="px-3 py-2 bg-cyan-100 rounded-lg border border-cyan-400">
                              <p className="text-sm font-semibold text-cyan-900">{semesterPreview.next.display}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center space-x-3 py-4 border-t border-cyan-200">
                        <AlertCircle size={20} className="text-amber-600 flex-shrink-0" />
                        <p className="text-sm font-medium text-amber-700">
                          Student has completed all semesters (Maximum: 8th Semester, 4th Year)
                        </p>
                      </div>
                    )}
                    
                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      {/* Advance Button */}
                      {semesterPreview?.next && (
                        <button
                          onClick={handleUpdateSemester}
                          disabled={isUpdatingSemester || semesterPreview?.maxReached}
                          className="flex-1 flex items-center justify-center space-x-2 px-4 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all transform hover:scale-105 active:scale-95"
                        >
                          {isUpdatingSemester ? (
                            <>
                              <RefreshCw size={18} className="animate-spin" />
                              <span>Advancing...</span>
                            </>
                          ) : (
                            <>
                              <TrendingUp size={18} />
                              <span>Advance</span>
                            </>
                          )}
                        </button>
                      )}
                      
                      {/* Revert Button - Show if student is not in first semester */}
                      {parseInt(student.yearSemester || student.semester || '1') > 1 && (
                        <button
                          onClick={handleRevertSemester}
                          disabled={isRevertingSemester}
                          className="flex-1 flex items-center justify-center space-x-2 px-4 py-3 bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-700 hover:to-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all transform hover:scale-105 active:scale-95"
                        >
                          {isRevertingSemester ? (
                            <>
                              <RefreshCw size={18} className="animate-spin" />
                              <span>Reverting...</span>
                            </>
                          ) : (
                            <>
                              <RotateCcw size={18} />
                              <span>Revert</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    
                    {/* Info about revert functionality */}
                    {parseInt(student.yearSemester || student.semester || '1') > 1 && (
                      <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                        <div className="flex items-start space-x-2">
                          <AlertTriangle size={16} className="text-orange-600 flex-shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-semibold text-orange-900 mb-1">Revert Functionality</p>
                            <p className="text-xs text-orange-800">
                              Revert will move the student back to the previous semester. This action can be used to correct accidental semester advances.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Family Information Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-pink-600 rounded-full mr-3"></div>
                Family Information
              </h2>
              <div className="space-y-2">
                <ProfileField icon={Users} label="Parent/Guardian Name" value={student.parentName} fieldKey="parentName" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
                <ProfileField icon={Phone} label="Parent Phone Number" value={student.parentPhone} fieldKey="parentPhone" isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} />
              </div>
            </div>

            {/* Account Information Section */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <div className="w-1 h-6 bg-emerald-600 rounded-full mr-3"></div>
                Account Information
              </h2>
              <div className="space-y-4">
                <ProfileField icon={Calendar} label="Account Created" value={student.createdAt ? new Date(student.createdAt).toLocaleDateString() : 'N/A'} isEditing={isEditing} context={context} editedFields={editedFields} handleFieldChange={handleFieldChange} editable={false} />
                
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

            {/* Biometric & Security Section - Teacher Only */}
            {context === 'teacher' && (
              <div>
                <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                  <div className="w-1 h-6 bg-orange-600 rounded-full mr-3"></div>
                  Biometric & Security Data
                </h2>
                <div className="space-y-4">
                  {/* Face Data */}
                  <div className="flex items-start justify-between p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-100 to-cyan-100 flex items-center justify-center">
                        <Camera size={20} className="text-blue-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Face Recognition Data</p>
                        <p className="text-xs text-gray-500">
                          {student.faceDescriptor ? 'Registered' : 'Not registered'}
                          {student.faceDataUpdatedAt && ` • Updated ${new Date(student.faceDataUpdatedAt).toLocaleDateString()}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col space-y-2">
                      <input
                        type="file"
                        ref={faceImageInputRef}
                        onChange={handleFaceImageUpload}
                        accept="image/*"
                        className="hidden"
                      />
                      <button
                        onClick={() => faceImageInputRef.current?.click()}
                        disabled={isUploadingFaceImage}
                        className="w-full px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
                      >
                        {isUploadingFaceImage ? (
                          <RefreshCw size={16} className="animate-spin" />
                        ) : (
                          <Upload size={16} />
                        )}
                        <span>{isUploadingFaceImage ? 'Processing...' : 'Upload Photo'}</span>
                      </button>
                      <button
                        onClick={startFaceRecapture}
                        className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center space-x-2"
                      >
                        <RefreshCw size={16} />
                        <span>Recapture</span>
                      </button>
                      <button
                        onClick={handleShareFacePhotoLink}
                        disabled={isSendingFacePhotoLink}
                        className="w-full px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
                      >
                        {isSendingFacePhotoLink ? (
                          <>
                            <RefreshCw size={16} className="animate-spin" />
                            <span>Sending...</span>
                          </>
                        ) : (
                          <>
                            <Mail size={16} />
                            <span>Share Photo Link</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Captured Registration Face Image Display */}
                  {student.faceRegistrationImage && (
                    <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-xl mt-2">
                      <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider mb-2">Captured Face (Registration)</p>
                      <div className="flex items-center space-x-4">
                        <div className="w-24 h-24 rounded-lg overflow-hidden border-2 border-blue-200 shadow-sm bg-white">
                          <img 
                            src={student.faceRegistrationImage} 
                            alt="Captured during registration" 
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1">
                          <p className="text-xs text-blue-600 italic">
                            This is the face data captured during registration for biometric verification.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Voice Data */}
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-100 to-pink-100 flex items-center justify-center">
                        <Mic size={20} className="text-purple-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Voice Authentication Data</p>
                        <p className="text-xs text-gray-500">
                          {student.voiceData ? 'Registered' : 'Not registered'}
                          {student.voiceDataUpdatedAt && ` • Updated ${new Date(student.voiceDataUpdatedAt).toLocaleDateString()}`}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={startVoiceRecapture}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2"
                    >
                      <RefreshCw size={16} />
                      <span>Recapture</span>
                    </button>
                  </div>

                  {/* Device ID */}
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
                        <Smartphone size={20} className="text-green-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Device ID</p>
                        <p className="text-xs text-gray-500 font-mono">
                          {student.deviceId || 'Not registered'}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setShowDeviceIdEdit(true)}
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2"
                    >
                      <Edit3 size={16} />
                      <span>Edit</span>
                    </button>
                  </div>

                  {/* NFC Card */}
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center">
                        <Smartphone size={20} className="text-blue-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">NFC Card</p>
                        <p className="text-xs text-gray-500 font-mono">
                          {student.nfcCardId || 'Not registered'}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setShowNfcCardEdit(true);
                        setNfcCardId(student.nfcCardId || '');
                        setNfcScanStatus('');
                        setIsScanningNfc(false);
                      }}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2"
                    >
                      <Edit3 size={16} />
                      <span>Edit</span>
                    </button>
                  </div>

                  {/* Fingerprint Status & Registration */}
                  <div className="flex flex-col space-y-3 p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-red-100 to-orange-100 flex items-center justify-center">
                          <Fingerprint size={20} className="text-red-600" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-900">Fingerprint Authentication</p>
                          <p className="text-xs text-gray-500">
                            {student.fingerprintCredential ? 'Registered' : 'Not registered'}
                            {(student.fingerprintUpdatedAt || student.fingerprintCredential?.createdAt) &&
                              ` • Updated ${new Date(student.fingerprintUpdatedAt || student.fingerprintCredential?.createdAt).toLocaleDateString()}`}
                          </p>
                        </div>
                      </div>
                      
                      <button
                        onClick={handleSendFingerprintLink}
                        disabled={isSendingFingerprintLink}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 disabled:opacity-50 shadow-sm"
                      >
                        {isSendingFingerprintLink ? (
                          <>
                            <RefreshCw size={14} className="animate-spin" />
                            <span>Sending...</span>
                          </>
                        ) : (
                          <>
                            <Mail size={14} />
                            <span>{student.fingerprintCredential ? 'Resend Link' : 'Send Link'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                      <div>
                        <p className="text-xs font-medium text-gray-700">Allow Student Update</p>
                        <p className="text-[10px] text-gray-500">Enable if student needs to register from their own device</p>
                      </div>
                      <button
                        onClick={handleToggleFingerprintUpdate}
                        disabled={isSavingFingerprintToggle}
                        className={`px-4 py-2 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 ${
                          fingerprintUpdateAllowed
                            ? 'bg-green-600 hover:bg-green-700'
                            : 'bg-gray-400 hover:bg-gray-500'
                        } disabled:opacity-50`}
                      >
                        <Lock size={14} />
                        <span>{fingerprintUpdateAllowed ? 'Allowed' : 'Blocked'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Palm Biometric Registration */}
                  <div className="flex flex-col space-y-3 p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-100 to-amber-100 flex items-center justify-center">
                          <ScanFace size={20} className="text-orange-600" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-900">Palm Biometric Authentication</p>
                          <p className="text-xs text-gray-500">
                            {palmEnrollmentData ? 'Registered' : 'Not registered'}
                            {palmEnrollmentData?.enrollmentDate && 
                              ` • Enrolled ${new Date(palmEnrollmentData.enrollmentDate).toLocaleDateString()}`}
                            {palmEnrollmentData?.quality && 
                              ` • Quality: ${Math.round(palmEnrollmentData.quality)}%`}
                          </p>
                        </div>
                      </div>
                      
                      <button
                        onClick={startPalmRegistration}
                        disabled={isPalmRegistering}
                        className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 disabled:opacity-50 shadow-sm"
                      >
                        {isPalmRegistering ? (
                          <>
                            <RefreshCw size={14} className="animate-spin" />
                            <span>Registering...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw size={14} />
                            <span>{palmEnrollmentData ? 'Re-register' : 'Register'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                      <div>
                        <p className="text-xs font-medium text-gray-700">Allow Student Update</p>
                        <p className="text-[10px] text-gray-500">Enable if student needs to register from their own device</p>
                      </div>
                      <button
                        onClick={handleTogglePalmUpdate}
                        disabled={isSavingPalmToggle}
                        className={`px-4 py-2 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 ${
                          palmUpdateAllowed
                            ? 'bg-green-600 hover:bg-green-700'
                            : 'bg-gray-400 hover:bg-gray-500'
                        } disabled:opacity-50`}
                      >
                        <Lock size={14} />
                        <span>{palmUpdateAllowed ? 'Allowed' : 'Blocked'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Group - Allow Update Toggle */}
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-100 to-cyan-100 flex items-center justify-center">
                        <Users size={20} className="text-blue-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Group Update</p>
                        <p className="text-xs text-gray-500">
                          {groupUpdateAllowed
                            ? 'Student can update group from their dashboard'
                            : 'Student group update is disabled'}
                          {student.group && ` • Current: ${student.group}`}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleToggleGroupUpdate}
                      disabled={isSavingGroupToggle}
                      className={`px-4 py-2 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 ${
                        groupUpdateAllowed
                          ? 'bg-green-600 hover:bg-green-700'
                          : 'bg-gray-400 hover:bg-gray-500'
                      } disabled:opacity-50`}
                    >
                      <Lock size={16} />
                      <span>{groupUpdateAllowed ? 'Allowed' : 'Blocked'}</span>
                    </button>
                  </div>

                  {/* NFC Card - Allow Update Toggle */}
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center">
                        <Smartphone size={20} className="text-indigo-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">NFC Card Registration</p>
                        <p className="text-xs text-gray-500">
                          {nfcCardUpdateAllowed
                            ? 'Student can register NFC card from their dashboard'
                            : 'Student NFC card registration is disabled'}
                          {student.nfcCardId && ` • Current: ${student.nfcCardId.substring(0, 8)}...`}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleToggleNfcCardUpdate}
                      disabled={isSavingNfcCardToggle}
                      className={`px-4 py-2 text-white text-sm font-medium rounded-lg transition-colors flex items-center space-x-2 ${
                        nfcCardUpdateAllowed
                          ? 'bg-green-600 hover:bg-green-700'
                          : 'bg-gray-400 hover:bg-gray-500'
                      } disabled:opacity-50`}
                    >
                      <Lock size={16} />
                      <span>{nfcCardUpdateAllowed ? 'Allowed' : 'Blocked'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Info badge */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start space-x-3">
              <AlertTriangle size={18} className="text-blue-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-blue-900 mb-1">Profile Information</p>
                <p className="text-xs text-blue-800">
                  {context === 'teacher' 
                    ? 'As a teacher, you can edit all student information including biometric data (face, voice, device ID). Use the toggle to allow/block fingerprint updates from the student\'s device.'
                    : 'You can only edit your profile photo. Other information can be updated by contacting your administrator.'
                  }
                </p>
              </div>
            </div>

            {/* Cancel Edit Button */}
            {isEditing && context === 'teacher' && (
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    setIsEditing(false);
                    // Reset edited fields to original values
                    setEditedFields({
                      fullName: student.fullName || '',
                      email: student.email || '',
                      phone: student.phone || '',
                      address: student.address || '',
                      enrollmentNo: student.enrollmentNo || '',
                      rollNo: student.rollNo || '',
                      department: student.department || '',
                      section: student.section || '',
                      course: student.course || '',
                      yearOfStudy: student.yearOfStudy || '',
                      yearSemester: student.yearSemester || '',
                      parentName: student.parentName || '',
                      parentPhone: student.parentPhone || '',
                      group: student.group || ''
                    });
                  }}
                  className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 font-medium rounded-lg transition-colors"
                >
                  Cancel Editing
                </button>
              </div>
            )}

            {/* Teacher Action Buttons - Bottom */}
            {context === 'teacher' && (
              <div className="flex items-center justify-between pt-6 border-t border-gray-200">
                <button
                  onClick={() => setShowDeleteStudentConfirm(true)}
                  className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl transition-all duration-300 flex items-center space-x-2 shadow-lg hover:shadow-xl active:scale-95"
                >
                  <Trash2 size={20} />
                  <span>Delete Student</span>
                </button>

                <button
                  onClick={() => {
                    if (isEditing) {
                      handleSaveFields();
                    } else {
                      setIsEditing(true);
                    }
                  }}
                  disabled={isSaving}
                  className={`px-6 py-3 font-semibold rounded-xl transition-all duration-300 flex items-center space-x-2 shadow-lg hover:shadow-xl active:scale-95 ${
                    isEditing
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  {isSaving ? (
                    <>
                      <RefreshCw size={20} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : isEditing ? (
                    <>
                      <Save size={20} />
                      <span>Save Changes</span>
                    </>
                  ) : (
                    <>
                      <Edit3 size={20} />
                      <span>Edit Profile</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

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

      {/* Face Recapture Modal */}
      {showFaceRecapture && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-lg w-full animate-slideUp">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                  <Camera size={24} className="text-blue-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Recapture Face Data</h3>
                  <p className="text-sm text-gray-500">For student: {student.fullName}</p>
                </div>
              </div>
              <button
                onClick={closeFaceRecapture}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <div className="mb-4">
              <div className="relative bg-black rounded-xl overflow-hidden aspect-video">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover transform scale-x-[-1]"
                />
                <div className="absolute inset-0 border-4 border-dashed border-white/30 m-8 rounded-xl pointer-events-none"></div>
              </div>
            </div>

            <div className="mb-4 p-3 bg-gray-50 rounded-lg">
              <p className="text-sm text-gray-700 text-center">{faceRecaptureStatus}</p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={captureFace}
                disabled={isCapturingFace}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {isCapturingFace ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    <span>Capturing...</span>
                  </>
                ) : (
                  <>
                    <Camera size={18} />
                    <span>Capture Face</span>
                  </>
                )}
              </button>
              <button
                onClick={closeFaceRecapture}
                disabled={isCapturingFace}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voice Recapture Modal */}
      {showVoiceRecapture && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full animate-slideUp">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center">
                  <Mic size={24} className="text-purple-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Recapture Voice Data</h3>
                  <p className="text-sm text-gray-500">For student: {student.fullName}</p>
                </div>
              </div>
              <button
                onClick={closeVoiceRecapture}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <div className="mb-4 p-6 bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl text-center">
              <div className={`w-20 h-20 mx-auto mb-4 rounded-full flex items-center justify-center ${
                isRecordingVoice ? 'bg-red-500 animate-pulse' : 'bg-purple-100'
              }`}>
                <Mic size={40} className={isRecordingVoice ? 'text-white' : 'text-purple-600'} />
              </div>
              <p className="text-sm text-gray-700">{voiceRecaptureStatus}</p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={recordVoice}
                disabled={isRecordingVoice}
                className="flex-1 px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {isRecordingVoice ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    <span>Recording...</span>
                  </>
                ) : (
                  <>
                    <Mic size={18} />
                    <span>Start Recording</span>
                  </>
                )}
              </button>
              <button
                onClick={closeVoiceRecapture}
                disabled={isRecordingVoice}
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
        <StudentPalmRegistration
          onComplete={handlePalmRegistration}
          onCancel={() => setShowPalmRegistration(false)}
          userId={student.uid}
        />
      )}

      {/* Device ID Edit Modal */}
      {showDeviceIdEdit && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full animate-slideUp">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                  <Smartphone size={24} className="text-green-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Edit Device ID</h3>
                  <p className="text-sm text-gray-500">For student: {student.fullName}</p>
                </div>
              </div>
              <button
                onClick={() => setShowDeviceIdEdit(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Device ID</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualDeviceId}
                  onChange={handleDeviceIdChange}
                  placeholder="Enter device ID manually"
                  className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 font-mono text-sm"
                />
                <button
                  onClick={generateNewDeviceId}
                  disabled={isGeneratingDeviceId}
                  className="px-3 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors disabled:opacity-50"
                  title="Generate new device ID"
                >
                  {isGeneratingDeviceId ? (
                    <RefreshCw size={18} className="animate-spin" />
                  ) : (
                    <RefreshCw size={18} />
                  )}
                </button>
              </div>
              <p className="mt-2 text-xs text-gray-500">
                You can enter a device ID manually or generate a new one based on the current device.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={saveDeviceId}
                disabled={isSaving || !manualDeviceId.trim()}
                className="flex-1 px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {isSaving ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save size={18} />
                    <span>Save Device ID</span>
                  </>
                )}
              </button>
              <button
                onClick={() => setShowDeviceIdEdit(false)}
                disabled={isSaving}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NFC Card Edit Modal */}
      {showNfcCardEdit && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full animate-slideUp max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                  <Smartphone size={24} className="text-blue-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Register NFC Card</h3>
                  <p className="text-sm text-gray-500">For: {student.fullName}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowNfcCardEdit(false);
                  setNfcScanStatus('');
                  setIsScanningNfc(false);
                }}
                disabled={isSavingNfcCard}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-900">
                Register the student's NFC card by scanning it or entering the ID manually. The chip serial number is unique and cannot be cloned. This will allow the student to use tap-to-attend functionality.
              </p>
            </div>

            {/* NFC Scanning Section */}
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
                      💡 <strong>Alternative:</strong> Enter the card ID manually below.
                    </p>
                  )}
                </div>
              )}
              <div className="mt-2 text-xs text-gray-500">
                <p>• Web NFC is supported on Android Chrome and some other mobile browsers</p>
                <p>• The chip serial number can only be captured via NFC scanning and cannot be entered manually</p>
              </div>
            </div>

            {nfcCardId && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  NFC Card ID <span className="text-green-600">(Scanned)</span>
                </label>
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-xs text-green-700 font-mono break-all">{nfcCardId}</p>
                  <p className="text-xs text-green-600 mt-2">Captured during NFC scan</p>
                </div>
              </div>
            )}

            {/* Chip Serial Number Display */}
            {nfcChipSerialNumber && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Chip Serial Number</label>
                  <button
                    onClick={() => setShowChipSerialNumber(!showChipSerialNumber)}
                    className="text-sm text-amber-600 hover:text-amber-800 transition-colors flex items-center space-x-1"
                  >
                    {showChipSerialNumber ? (
                      <>
                        <EyeOff size={16} />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <Eye size={16} />
                        <span>Show</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <p className="text-xs text-amber-600 font-mono break-all">{showChipSerialNumber ? nfcChipSerialNumber : maskSensitiveData(nfcChipSerialNumber)}</p>
                  <p className="text-xs text-amber-700 mt-2">This unique hardware identifier cannot be cloned and will be securely stored with the student account.</p>
                </div>
              </div>
            )}

            <div className="flex gap-3 flex-col sm:flex-row">
              <button
                onClick={saveNfcCardId}
                disabled={isSavingNfcCard || !nfcCardId.trim() || !nfcChipSerialNumber.trim()}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {isSavingNfcCard ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Smartphone size={18} />
                    <span>{student?.nfcCardId ? 'Update' : 'Save'} NFC Card</span>
                  </>
                )}
              </button>
              {student?.nfcCardId && (
                <button
                  onClick={removeNfcCardId}
                  disabled={isSavingNfcCard}
                  className="px-4 py-2.5 bg-red-100 hover:bg-red-200 text-red-700 font-semibold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center space-x-2"
                >
                  <Trash2 size={18} />
                  <span>Remove</span>
                </button>
              )}
              <button
                onClick={() => {
                  setShowNfcCardEdit(false);
                  setNfcScanStatus('');
                  setIsScanningNfc(false);
                }}
                disabled={isSavingNfcCard}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Student Confirmation Modal */}
      {showDeleteStudentConfirm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-60 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full animate-slideUp">
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                <AlertTriangle size={24} className="text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">Delete Student?</h3>
                <p className="text-sm text-gray-500">This action cannot be undone</p>
              </div>
            </div>

            <div className="mb-4 p-3 bg-red-50 rounded-lg border border-red-200">
              <p className="text-sm font-medium text-red-900">{student.fullName}</p>
              <p className="text-xs text-red-700">{student.email}</p>
              <p className="text-xs text-red-700">Roll No: {student.rollNo} | Enrollment: {student.enrollmentNo}</p>
            </div>

            <p className="text-sm text-gray-700 mb-6">
              Are you sure you want to delete this student? All their data including attendance records, biometric data, and profile information will be removed.
            </p>

            <div className="flex gap-3">
              <button
                onClick={handleDeleteStudent}
                disabled={isDeletingStudent}
                className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {isDeletingStudent ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={18} />
                    <span>Delete Student</span>
                  </>
                )}
              </button>
              <button
                onClick={() => setShowDeleteStudentConfirm(false)}
                disabled={isDeletingStudent}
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

export default StudentProfileModal;
