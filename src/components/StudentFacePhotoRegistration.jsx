import React, { useState, useEffect, useRef } from 'react';
import { Camera, CheckCircle, AlertCircle, Loader2, ShieldCheck, ArrowLeft, RefreshCw, Smartphone } from 'lucide-react';
import { loadFaceModels, captureFaceDescriptor, performBlinkDetectionWithVisualization } from '../faceRecognition';
import { verifyFacePhotoRegistrationToken } from '../authService';
import { db } from '../firebaseConfig';
import { ref, update } from "firebase/database";

const StudentFacePhotoRegistration = ({ token, isVisible = true, onComplete, onCancel }) => {
  const [status, setStatus] = useState('verifying'); // 'verifying', 'loading-models', 'ready', 'capturing', 'processing', 'success', 'error'
  const [message, setMessage] = useState('Verifying your registration link...');
  const [studentUid, setStudentUid] = useState(null);
  const [stream, setStream] = useState(null);
  const [verificationMessage, setVerificationMessage] = useState('');
  const [modelsLoaded, setModelsLoaded] = useState(false);
  
  const videoRef = useRef(null);

  useEffect(() => {
    const init = async () => {
      try {
        // 1. Verify the token
        if (!token) {
          setStatus('error');
          setMessage('Invalid or missing registration link.');
          return;
        }

        const result = await verifyFacePhotoRegistrationToken(token);
        if (result.success) {
          setStudentUid(result.studentUid);
          setStatus('loading-models');
          setMessage('Initializing secure face recognition models...');
          
          // 2. Load face models
          await loadFaceModels();
          setModelsLoaded(true);
          setStatus('ready');
          setMessage('Link verified. Please position your face in the camera.');
        } else {
          setStatus('error');
          setMessage(result.message || 'Failed to verify registration link. It may have expired.');
        }
      } catch (error) {
        console.error('Initialization error:', error);
        setStatus('error');
        setMessage('An error occurred during initialization.');
      }
    };

    init();
  }, [token]);

  // Auto-start camera when ready and visible
  useEffect(() => {
    if (status === 'ready' && isVisible && !stream) {
      const timer = setTimeout(() => {
        startCamera();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [status, isVisible, stream]);

  // Separate effect for camera cleanup
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  // Effect to handle video srcObject and play
  useEffect(() => {
    if (stream && videoRef.current && !videoRef.current.srcObject) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(e => console.error("Video play failed:", e));
    }
  }, [stream]);

  const startCamera = async () => {
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        } 
      });
      setStream(newStream);
    } catch (err) {
      console.error('Camera error:', err);
      setStatus('error');
      setMessage('Camera access denied. Please allow camera permissions and try again.');
    }
  };

  const handleCapture = async () => {
    if (!modelsLoaded || !videoRef.current) return;

    try {
      setStatus('capturing');
      setVerificationMessage('Capturing biometric data...');

      // 1. Capture Descriptor
      const descriptor = await captureFaceDescriptor(videoRef.current, (msg) => {
        setVerificationMessage(msg);
      });

      setStatus('processing');
      setVerificationMessage('Securing biometric profile...');

      // 2. Capture Base64 Image
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(videoRef.current, 0, 0);
      const capturedBase64 = canvas.toDataURL('image/jpeg', 0.8);

      // 3. Update Firebase
      const studentRef = ref(db, `users/${studentUid}`);
      await update(studentRef, {
        faceDescriptor: Array.from(descriptor),
        faceRegistrationImage: capturedBase64,
        faceDataUpdatedAt: new Date().toISOString(),
        faceDataUpdatedBy: 'student-remote',
        'biometrics/faceId': true,
        'lastBiometricUpdate': new Date().toISOString()
      });

      // Stop camera
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
        setStream(null);
      }

      setStatus('success');
      setMessage('Face photo registered successfully! You can now use face recognition to log in.');
      
      if (onComplete) {
        onComplete(studentUid);
      }
    } catch (error) {
      console.error('Capture error:', error);
      setVerificationMessage(error.message || 'Face capture failed.');
      setStatus('ready');
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-0 sm:p-6 max-w-md mx-auto w-full">
      <div className="w-full h-full sm:h-auto bg-white sm:rounded-[3rem] shadow-none sm:shadow-2xl overflow-hidden flex flex-col relative">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white relative">
          <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
          <div className="relative z-10 flex items-center justify-between mb-4">
            <button
              onClick={onCancel}
              className="p-2 hover:bg-white/20 rounded-xl backdrop-blur-md transition-all active:scale-95"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="text-center">
              <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Biometric Setup</span>
              <h1 className="text-xl font-bold tracking-tight">Face Registration</h1>
            </div>
            <div className="w-9"></div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 p-8 flex flex-col items-center justify-center text-center">
          {status === 'verifying' || status === 'loading-models' || status === 'processing' ? (
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center mb-6 animate-pulse">
                <Loader2 size={40} className="text-indigo-600 animate-spin" />
              </div>
              <p className="text-gray-600 font-medium">{message}</p>
              {verificationMessage && (
                <p className="text-xs text-indigo-500 mt-2 font-mono">{verificationMessage}</p>
              )}
            </div>
          ) : status === 'success' ? (
            <div className="flex flex-col items-center animate-in fade-in zoom-in duration-500">
              <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mb-6 shadow-lg shadow-green-100">
                <CheckCircle size={48} className="text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-gray-800 mb-2">Success!</h2>
              <p className="text-gray-600 mb-8">{message}</p>
              <button
                onClick={onCancel}
                className="w-full py-4 px-8 rounded-2xl font-bold text-white bg-green-600 hover:bg-green-700 shadow-lg shadow-green-200 transition-all flex items-center justify-center group"
              >
                Continue to Login
                <CheckCircle size={20} className="ml-2 group-hover:scale-110 transition-transform" />
              </button>
            </div>
          ) : status === 'error' ? (
            <div className="flex flex-col items-center animate-in fade-in zoom-in duration-500">
              <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-6">
                <AlertCircle size={40} className="text-red-600" />
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">Oops!</h2>
              <p className="text-red-600 mb-8">{message}</p>
              <button
                onClick={onCancel}
                className="w-full py-4 px-8 rounded-2xl font-bold text-gray-800 bg-gray-100 hover:bg-gray-200 transition-all"
              >
                Close
              </button>
            </div>
          ) : (
            <div className="w-full flex flex-col items-center">
              <div className="relative w-full aspect-square max-w-[280px] bg-gray-900 rounded-[2.5rem] overflow-hidden shadow-2xl mb-8 group">
                {!stream ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
                    <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-4 backdrop-blur-md">
                      <Camera size={32} className="text-white opacity-50" />
                    </div>
                    <p className="text-white/60 text-sm mb-6">Camera is currently inactive</p>
                    <button
                      onClick={startCamera}
                      className="px-6 py-3 bg-white text-gray-900 rounded-xl font-bold text-sm hover:bg-indigo-50 transition-all active:scale-95 flex items-center"
                    >
                      <RefreshCw size={16} className="mr-2" />
                      Start Camera
                    </button>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      muted
                      playsInline
                      onLoadedMetadata={() => {
                        videoRef.current.play().catch(e => console.error("Video play on metadata load failed:", e));
                      }}
                      onCanPlay={() => {
                        console.log("Video can play now");
                        videoRef.current.play().catch(e => console.error("Video play on canplay failed:", e));
                      }}
                      className="w-full h-full object-cover scale-x-[-1] min-h-[280px] block relative z-0"
                    />
                    {status === 'capturing' && (
                      <div className="absolute inset-0 bg-indigo-600/20 backdrop-blur-[2px] flex items-center justify-center z-20">
                        <Loader2 size={48} className="text-white animate-spin" />
                      </div>
                    )}
                    <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-30">
                       <div className="px-3 py-1 bg-black/40 backdrop-blur-md rounded-full border border-white/20">
                          <span className="text-[10px] text-white font-mono uppercase tracking-widest flex items-center">
                            <div className="w-1.5 h-1.5 bg-red-500 rounded-full mr-2 animate-pulse"></div>
                            Live Feed
                          </span>
                       </div>
                       <button 
                         onClick={() => {
                           if (stream) stream.getTracks().forEach(track => track.stop());
                           setStream(null);
                           setTimeout(() => startCamera(), 100);
                         }}
                         className="p-2 bg-black/40 backdrop-blur-md rounded-full border border-white/20 text-white hover:bg-black/60 transition-all"
                         title="Reset Camera"
                       >
                         <RefreshCw size={14} />
                       </button>
                    </div>
                  </>
                )}
                
                {/* Scanner Overlay */}
                <div className="absolute inset-0 border-[2px] border-white/20 rounded-[2.5rem] pointer-events-none"></div>
                <div className="absolute inset-8 border border-white/30 rounded-full border-dashed animate-[spin_10s_linear_infinite] pointer-events-none"></div>
              </div>

              <div className="mb-8">
                <p className="text-gray-600 text-sm font-medium mb-1">{message}</p>
                {verificationMessage && (
                  <p className="text-xs text-indigo-500 font-mono animate-pulse">{verificationMessage}</p>
                )}
              </div>

              {stream && status === 'ready' && (
                <button
                  onClick={handleCapture}
                  className="w-full py-4 px-8 rounded-2xl font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-lg shadow-indigo-200 transition-all flex items-center justify-center group"
                >
                  <Camera size={20} className="mr-2 group-hover:scale-110 transition-transform" />
                  Capture Photo
                </button>
              )}
              
              <div className="mt-8 p-4 bg-blue-50 rounded-2xl border border-blue-100 text-left w-full">
                <div className="flex items-start mb-2">
                  <ShieldCheck className="text-blue-600 mr-2 mt-0.5" size={18} />
                  <span className="text-sm font-semibold text-blue-800">Privacy First</span>
                </div>
                <p className="text-[11px] text-blue-700 leading-relaxed">
                  We use advanced face recognition technology to secure your account. Your biometric data is encrypted and stored securely in our private cloud.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 bg-gray-50 flex items-center justify-center text-gray-400 text-[10px] font-bold tracking-widest uppercase">
          <Smartphone size={12} className="mr-2" />
          <span>Secured by ASAS Biometric Shield</span>
        </div>
      </div>
    </div>
  );
};

export default StudentFacePhotoRegistration;
