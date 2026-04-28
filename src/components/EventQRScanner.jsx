import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera, Shield, CheckCircle, AlertCircle, Clock, Search, RotateCcw } from 'lucide-react';
import CryptoJS from 'crypto-js';
import { db } from '../firebaseConfig';
import { ref, get, update, push } from 'firebase/database';

const QR_SECRET_KEY = 'ASAS_QR_SECURE_KEY_2026';

const EventQRScanner = ({ isOpen, onClose, event, teacherUid, isStandalone = false, bypassTimeCheck = false, setBypassTimeCheck }) => {
  console.log('EventQRScanner component rendered');
  const [scanResult, setScanResult] = useState(null);
  const [status, setStatus] = useState('READY'); // READY, PROCESSING, SUCCESS, ERROR, COOLDOWN
  const statusRef = useRef('READY');
  const [message, setMessage] = useState('');
  const [facingMode, setFacingMode] = useState('environment');
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const qrScannerRef = useRef(null);
  const cooldownTimerRef = useRef(null);
  const lastScannedRef = useRef({ text: '', timestamp: 0 });
  const isScanningRef = useRef(false);

  // Helper to update status and ref together
  const updateStatus = (newStatus) => {
    setStatus(newStatus);
    statusRef.current = newStatus;
  };

  useEffect(() => {
    console.log('BypassTimeCheck state changed:', bypassTimeCheck);
  }, [bypassTimeCheck]);

  // Cooldown timer effect
  useEffect(() => {
    if (cooldownRemaining > 0) {
      cooldownTimerRef.current = setInterval(() => {
        setCooldownRemaining(prev => {
          if (prev <= 1) {
            clearInterval(cooldownTimerRef.current);
            isScanningRef.current = false; // Reset the processing lock
            updateStatus('READY');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
      }
    };
  }, [cooldownRemaining]);

  // Cleanup cooldown timer on unmount
  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      // Reset state when opening
      isScanningRef.current = false;
      updateStatus('READY');
      setScanResult(null);
      setMessage('');
      setCooldownRemaining(0);
      
      const html5QrCode = new Html5Qrcode("qr-reader");
      qrScannerRef.current = html5QrCode;

      const config = { 
        fps: 10, 
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0
      };

      html5QrCode.start(
        { facingMode: facingMode },
        config,
        onScanSuccess,
        onScanFailure
      ).catch(err => {
        console.error("Failed to start scanner:", err);
      });
    }

    return () => {
      if (qrScannerRef.current && qrScannerRef.current.isScanning) {
        qrScannerRef.current.stop()
          .then(() => qrScannerRef.current.clear())
          .catch(err => console.error("Failed to stop scanner:", err));
      }
    };
  }, [isOpen, facingMode]);

  const toggleCamera = () => {
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
  };

  const onScanSuccess = async (decodedText) => {
    // 1. Immediate synchronous check and lock to prevent ANY race conditions
    if (isScanningRef.current || statusRef.current !== 'READY') return;
    isScanningRef.current = true;
    
    const now = Date.now();
    // Prevent same QR code scanned within 5 seconds even if lock was somehow bypassed
    if (lastScannedRef.current.text === decodedText && (now - lastScannedRef.current.timestamp) < 5000) {
      isScanningRef.current = false; // Release lock if it's just a duplicate
      return;
    }
    
    try {
      // 2. Update tracking and status
      lastScannedRef.current = { text: decodedText, timestamp: now };
      updateStatus('PROCESSING');

      // Decrypt the QR data
      const bytes = CryptoJS.AES.decrypt(decodedText, QR_SECRET_KEY);
      const decryptedData = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));

      if (decryptedData.type !== 'EVENT_ENTRY') {
        throw new Error('Invalid ticket type');
      }

      // If standalone, we need to fetch the event data first
      let currentEvent = event;
      if (isStandalone || !currentEvent) {
        const eventRef = ref(db, `specialEvents/${decryptedData.eventId}`);
        const eventSnap = await get(eventRef);
        if (!eventSnap.exists()) {
          throw new Error('Event not found or invalid QR code');
        }
        currentEvent = { id: decryptedData.eventId, ...eventSnap.val() };
      } else if (decryptedData.eventId !== currentEvent.id) {
        throw new Error('Invalid ticket for this event');
      }

      // Time window validation: 30 min before until end (unless bypassed)
      if (!bypassTimeCheck) {
        const checkNow = new Date();
        const eventStart = new Date(`${currentEvent.date}T${currentEvent.startTime}`);
        const eventEnd = new Date(`${currentEvent.date}T${currentEvent.endTime}`);
        const validFrom = new Date(eventStart.getTime() - 30 * 60 * 1000);

        if (checkNow < validFrom) {
          throw new Error(`Scanning opens 30 mins before event (${validFrom.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})})`);
        }
        if (checkNow > eventEnd) {
          throw new Error('This event has already ended. Scanning closed.');
        }
      }

      // Check if student is invited
      const studentUid = decryptedData.studentUid;
      const responsesRef = ref(db, `specialEvents/${currentEvent.id}/responses/${studentUid}`);
      const responseSnap = await get(responsesRef);
      const responseData = responseSnap.val();

      if (!responseData || (responseData.status !== 'accepted' && responseData.status !== 'joined' && responseData.status !== 'arrived')) {
        throw new Error('Student has not accepted the invitation for this event');
      }
      
      if (responseData.status === 'arrived') {
        const err = new Error('Pass already scanned. Student has already arrived.');
        err.isDuplicate = true; // Flag this to prevent logging to scanHistory
        throw err;
      }

      // Mark as scanned/arrived
      const timestamp = new Date().toISOString();
      const updates = {};
      updates[`specialEvents/${currentEvent.id}/responses/${studentUid}/scannedAt`] = timestamp;
      updates[`specialEvents/${currentEvent.id}/responses/${studentUid}/status`] = 'arrived';
      
      await update(ref(db), {
        ...updates,
        [`specialEvents/${currentEvent.id}/scanHistory/${push(ref(db, `specialEvents/${currentEvent.id}/scanHistory`)).key}`]: {
          studentUid,
          studentName: responseData.name || 'Unknown',
          timestamp,
          status: 'success'
        }
      });

      setScanResult(decryptedData);
      updateStatus('SUCCESS');
      setMessage(`${responseData.name || 'Student'} has arrived at ${currentEvent.title}. Attendance will be marked separately.`);
      
      // Show success for 3 seconds, then start cooldown
      setTimeout(() => {
        setScanResult(null);
        setMessage('');
        updateStatus('COOLDOWN');
        setCooldownRemaining(5); // Start 5-second cooldown
      }, 3000);

    } catch (err) {
      console.error('Scan processing error:', err);
      
      // Don't log to scanHistory if it's a duplicate scan or flagged as isDuplicate
      const isDuplicateScan = err.isDuplicate || 
                               (lastScannedRef.current.text === decodedText && 
                                (Date.now() - lastScannedRef.current.timestamp) < 5000 &&
                                err.message?.includes('already arrived'));
      
      updateStatus('ERROR');
      setMessage(err.message || 'Verification failed');
      
      // Only log failed scan attempt if it's not a duplicate scan
      if (!isDuplicateScan) {
        try {
          const bytes = CryptoJS.AES.decrypt(decodedText, QR_SECRET_KEY);
          const decryptedData = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
          if (decryptedData.eventId) {
            await push(ref(db, `specialEvents/${decryptedData.eventId}/scanHistory`), {
              timestamp: new Date().toISOString(),
              status: 'failed',
              error: err.message,
              raw: decodedText.slice(0, 20) + '...'
            });
          }
        } catch (logErr) {
          console.error('Failed to log error scan:', logErr);
        }
      }

      // Show error for 3 seconds, then start cooldown
      setTimeout(() => {
        updateStatus('COOLDOWN');
        setCooldownRemaining(5); // Start 5-second cooldown
      }, 3000);
    }
  };

  const onScanFailure = (error) => {
    // Failures are common while looking for QR, just ignore
  };

  if (!isOpen) return null;

  const content = (
    <div className="flex flex-col items-center">
      <div className="w-full aspect-square max-w-[300px] bg-black rounded-2xl overflow-hidden border-2 border-white/10 relative shadow-2xl">
        <div id="qr-reader" className="w-full h-full"></div>
        
        {status === 'PROCESSING' && (
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex flex-col items-center justify-center text-white z-10">
            <div className="w-12 h-12 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mb-4"></div>
            <p className="font-bold">Verifying Code...</p>
          </div>
        )}
        
        {status === 'SUCCESS' && (
          <div className="absolute inset-0 bg-emerald-500/80 backdrop-blur-md flex flex-col items-center justify-center text-white z-10 animate-in fade-in zoom-in duration-300">
            <CheckCircle size={64} className="mb-4 animate-bounce" />
            <p className="text-xl font-black">SUCCESS</p>
            <p className="text-sm mt-2 text-center px-4 opacity-90">{message}</p>
          </div>
        )}

        {status === 'ERROR' && (
          <div className="absolute inset-0 bg-red-500/80 backdrop-blur-md flex flex-col items-center justify-center text-white z-10 animate-in fade-in zoom-in duration-300">
            <AlertCircle size={64} className="mb-4" />
            <p className="text-xl font-black">DENIED</p>
            <p className="text-sm mt-2 text-center px-4 opacity-90">{message}</p>
          </div>
        )}

        {status === 'COOLDOWN' && (
          <div className="absolute inset-0 bg-blue-500/80 backdrop-blur-md flex flex-col items-center justify-center text-white z-10 animate-in fade-in zoom-in duration-300">
            <Clock size={64} className="mb-4 animate-pulse" />
            <p className="text-xl font-black">COOLDOWN</p>
            <p className="text-sm mt-2 text-center px-4 opacity-90">Please wait {cooldownRemaining} second{cooldownRemaining !== 1 ? 's' : ''} before scanning again</p>
          </div>
        )}
      </div>

      <div className="mt-8 w-full space-y-4">
        {/* Bypass Time Check Toggle */}
        <div className="flex items-center justify-between p-4 bg-amber-500/10 rounded-2xl border border-amber-500/20">
          <div className="flex items-center gap-3">
            <AlertCircle className="text-amber-400" size={20} />
            <div className="text-sm">
              <span className="text-amber-200 block text-[10px] uppercase font-black tracking-widest">Time Window Bypass</span>
              <span className="text-white font-bold">
                {bypassTimeCheck ? 'Bypassed - Scanning enabled anytime' : 'Enabled - Scanning only during valid window'}
              </span>
            </div>
          </div>
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const newState = !bypassTimeCheck;
              console.log('Toggle button clicked. Current state:', bypassTimeCheck, 'New state:', newState);
              setBypassTimeCheck(newState);
            }}
            className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 ${
              bypassTimeCheck ? 'bg-emerald-500' : 'bg-slate-600'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                bypassTimeCheck ? 'translate-x-8' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {!isStandalone && event && (
          <div className="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/10">
            <Clock className="text-white/40" size={20} />
            <div className="text-sm">
              <span className="text-white/40 block text-[10px] uppercase font-black tracking-widest">Scanning Window</span>
              <span className="text-white font-bold">
                {new Date(new Date(`${event.date}T${event.startTime}`).getTime() - 30 * 60 * 1000).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})} 
                {' — '} 
                {new Date(`${event.date}T${event.endTime}`).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}
              </span>
            </div>
          </div>
        )}

        <div className="p-4 bg-blue-500/10 rounded-2xl border border-blue-500/20 text-[11px] text-blue-200/70 leading-relaxed">
          <Shield className="inline-block mr-1 mb-1 text-blue-400" size={14} />
          <strong>Secure Verification:</strong> Only encrypted ASAS codes are valid. The scanner validates ticket authenticity, event ID, invitation status, and time windows.
        </div>
      </div>
    </div>
  );

  if (isStandalone) {
    return <div className="w-full">{content}</div>;
  }

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="relative w-full max-w-lg bg-slate-900 border border-white/20 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/20 rounded-xl text-blue-400">
              <Camera size={20} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Event Entry Scanner</h3>
              <p className="text-xs text-white/50">{event?.title || 'Standalone Mode'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={toggleCamera}
              className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/60 hover:text-white"
              title="Flip Camera"
            >
              <RotateCcw size={20} />
            </button>
            <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/60">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="p-6">
          {content}
        </div>
      </div>
    </div>
  );
};

export default EventQRScanner;
