import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Camera, RefreshCw, CheckCircle, AlertCircle, History, Search, User, Shield, Info, Activity, Trash2, RotateCw, AlertTriangle } from 'lucide-react';
import * as faceapi from 'face-api.js';
import { db } from '../firebaseConfig';
import { ref, get, push, onValue, remove } from "firebase/database";
import { loadFaceModels } from '../faceRecognition';

const FaceAttendanceScanner = ({ isOpen, onClose, teacherUid, students }) => {
  const [isScanning, setIsScanning] = useState(false);
  const [status, setStatus] = useState('Initializing...');
  const [markedStudents, setMarkedStudents] = useState([]);
  const [scanHistory, setScanHistory] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState(null);
  const [processedUids, setProcessedUids] = useState(new Set());
  const [facingMode, setFacingMode] = useState('user'); // 'user' for front, 'environment' for back
  
  const videoRef = useRef(null);
  const scanIntervalRef = useRef(null);
  const faceMatcherRef = useRef(null);
  const streamRef = useRef(null);

  const findActiveSession = useCallback(() => {
    // Find a class that has an active session
    const sessionRef = ref(db, `activeAttendanceSessions/${teacherUid}`);
    onValue(sessionRef, (snapshot) => {
      if (snapshot.exists()) {
        const sessions = snapshot.val();
        // Take the first active session found
        const firstSessionId = Object.keys(sessions)[0];
        setActiveSession({
          id: firstSessionId,
          ...sessions[firstSessionId]
        });
      } else {
        setActiveSession(null);
      }
    });
  }, [teacherUid]);

  const startCamera = async (mode = facingMode) => {
    // Stop existing stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: mode,
          width: { ideal: 640 },
          height: { ideal: 480 }
        } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
      }
    } catch (err) {
      console.error('Camera error:', err);
      throw new Error('Camera access denied or not available');
    }
  };

  const switchCamera = async () => {
    const newMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(newMode);
    setStatus(`Switching to ${newMode === 'user' ? 'front' : 'back'} camera...`);
    await startCamera(newMode);
    setStatus('Scanning for faces...');
  };

  const markAttendance = useCallback(async (studentUid) => {
    if (!activeSession) return;
    
    const student = students.find(s => s.uid === studentUid);
    if (!student) return;

    try {
      const timestamp = new Date().toISOString();
      const attendanceRef = ref(db, `attendance/${studentUid}`);
      
      // Check if already marked for THIS specific class session today
      const today = new Date().toISOString().split('T')[0];
      const snapshot = await get(attendanceRef);
      let alreadyMarked = false;
      
      if (snapshot.exists()) {
        const data = snapshot.val();
        const records = Array.isArray(data) ? data : Object.values(data);
        alreadyMarked = records.some(r => 
          r.timestamp.startsWith(today) && 
          r.classId === activeSession.id && 
          (r.status === 'present' || r.status === 'P')
        );
      }

      if (!alreadyMarked) {
        const newRecord = {
          timestamp,
          status: 'present',
          classId: activeSession.id,
          subject: activeSession.subject,
          method: 'Face Recognition (Batch)',
          markedBy: teacherUid
        };

        const result = await push(attendanceRef, newRecord);
        const recordKey = result.key;
        
        // Add to audit trail
        const auditRef = ref(db, `auditTrail/${teacherUid}`);
        const auditResult = await push(auditRef, {
          timestamp,
          action: 'Attendance Marked (Face Scan)',
          studentName: student.fullName,
          studentUid,
          classId: activeSession.id,
          subject: activeSession.subject
        });
        const auditKey = auditResult.key;

        // Update local UI state
        setMarkedStudents(prev => [{
          ...student,
          markedAt: timestamp,
          recordKey,
          auditKey
        }, ...prev]);
        
        setScanHistory(prev => [{
          studentName: student.fullName,
          uid: studentUid,
          timestamp,
          status: 'Success'
        }, ...prev]);
        
        setProcessedUids(prev => new Set(prev).add(studentUid));
      }
    } catch (err) {
      console.error('Error marking attendance:', err);
      setScanHistory(prev => [{
        studentName: student.fullName,
        uid: studentUid,
        timestamp: new Date().toISOString(),
        status: 'Failed'
      }, ...prev]);
    }
  }, [activeSession, students, teacherUid]);
  
  const unmarkAttendance = useCallback(async (studentUid, recordKey, auditKey) => {
    try {
      // Remove from attendance
      const attendanceRef = ref(db, `attendance/${studentUid}/${recordKey}`);
      await remove(attendanceRef);
      
      // Remove from audit trail
      if (auditKey) {
        const auditRef = ref(db, `auditTrail/${teacherUid}/${auditKey}`);
        await remove(auditRef);
      }
      
      // Update local state
      setMarkedStudents(prev => prev.filter(s => s.recordKey !== recordKey));
      setProcessedUids(prev => {
        const next = new Set(prev);
        next.delete(studentUid);
        return next;
      });
      
      setScanHistory(prev => [{
        studentName: 'Correction',
        uid: studentUid,
        timestamp: new Date().toISOString(),
        status: 'Removed'
      }, ...prev]);
      
    } catch (err) {
      console.error('Error unmarking attendance:', err);
    }
  }, [teacherUid]);

  // Initialize models and face matcher
  useEffect(() => {
    if (isOpen) {
      const initialize = async () => {
        try {
          setStatus('Loading AI models...');
          await loadFaceModels();
          setModelsLoaded(true);
          
          setStatus('Preparing face database...');
          const labeledDescriptors = [];
          
          for (const student of students) {
            if (student.faceDescriptor) {
              // Convert object/array to Float32Array
              const descriptorValues = Object.values(student.faceDescriptor);
              const float32Array = new Float32Array(descriptorValues);
              labeledDescriptors.push(new faceapi.LabeledFaceDescriptors(
                student.uid,
                [float32Array]
              ));
            }
          }
          
          if (labeledDescriptors.length > 0) {
            faceMatcherRef.current = new faceapi.FaceMatcher(labeledDescriptors, 0.6);
          }
          
          setStatus('Identifying active class...');
          findActiveSession();
          
          await startCamera();
          setIsScanning(true);
          setStatus('Scanning for faces...');
        } catch (err) {
          console.error('Initialization error:', err);
          setError('Failed to initialize face scanner. Please ensure camera access is granted.');
        }
      };
      
      initialize();
    }
    
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
    };
  }, [isOpen, students, findActiveSession]);

  // Continuous scanning logic
  useEffect(() => {
    if (isScanning && modelsLoaded && videoRef.current) {
      const scan = async () => {
        if (!videoRef.current || videoRef.current.paused || videoRef.current.ended) return;

        try {
          const detections = await faceapi.detectAllFaces(
            videoRef.current,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 256, scoreThreshold: 0.2 })
          ).withFaceLandmarks().withFaceDescriptors();

          if (detections.length > 0 && faceMatcherRef.current) {
            for (const detection of detections) {
              const bestMatch = faceMatcherRef.current.findBestMatch(detection.descriptor);
              const studentUid = bestMatch.label;
              
              if (studentUid !== 'unknown' && !processedUids.has(studentUid)) {
                if (activeSession) {
                  // Mark attendance normally
                  await markAttendance(studentUid);
                } else {
                  // Just show recognition in history if no session
                  const student = students.find(s => s.uid === studentUid);
                  if (student) {
                    setScanHistory(prev => [{
                      studentName: student.fullName,
                      uid: studentUid,
                      timestamp: new Date().toISOString(),
                      status: 'No Session'
                    }, ...prev]);
                    setProcessedUids(prev => new Set(prev).add(studentUid));
                  }
                }
              }
            }
          }
        } catch (err) {
          console.warn('Scan frame error:', err);
        }
      };

      scanIntervalRef.current = setInterval(scan, 1000); // Scan every second
    } else {
      if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
    }
    
    return () => {
      if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
    };
  }, [isScanning, modelsLoaded, activeSession, processedUids, markAttendance, students]);

  const filteredMarkedStudents = markedStudents.filter(s => 
    s.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.enrollmentNo?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl flex flex-col md:flex-row h-auto max-h-[95vh] md:h-[90vh] overflow-y-auto md:overflow-hidden">
        {/* Left Side: Scanner */}
        <div className="flex-1 bg-gray-900 relative flex flex-col p-6 border-b md:border-b-0 md:border-r border-gray-800">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-3">
              <div className="bg-indigo-600 p-2 rounded-xl">
                <Camera className="text-white w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Face Scanner</h2>
                <p className="text-xs text-gray-400">Continuous Automatic Recognition</p>
              </div>
            </div>
            {!activeSession && (
              <div className="flex items-center gap-2 bg-red-500/20 text-red-400 px-3 py-1.5 rounded-full text-xs font-medium border border-red-500/30">
                <AlertCircle size={14} />
                No Active Class
              </div>
            )}
            {activeSession && (
              <div className="flex items-center gap-2 bg-green-500/20 text-green-400 px-3 py-1.5 rounded-full text-xs font-medium border border-green-500/30">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                Active: {activeSession.subject}
              </div>
            )}
          </div>

          {!activeSession && isScanning && (
            <div className="mb-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-3 flex items-center gap-3">
              <AlertTriangle size={18} className="text-yellow-500 shrink-0" />
              <p className="text-[11px] text-yellow-200/80 leading-tight">
                <span className="font-bold text-yellow-500 block mb-0.5">DETECTION ONLY MODE</span>
                No active class session found. Recognized students will be shown in the log but attendance will not be recorded in the database.
              </p>
            </div>
          )}

          <div className="flex-1 relative rounded-2xl overflow-hidden bg-black border border-gray-800 shadow-inner group aspect-video md:aspect-auto">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'mirror' : ''}`}
              style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : 'none' }}
            />
            
            {/* Camera Switcher Button */}
            <button
              onClick={switchCamera}
              className="absolute bottom-4 right-4 p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-lg transition-all z-10 flex items-center justify-center"
              title="Switch Camera"
            >
              <RotateCw size={20} />
            </button>
            
            {/* Overlay */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-0 border-[2px] border-indigo-500/30 m-8 rounded-3xl" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 border-2 border-indigo-500/50 rounded-full animate-[ping_3s_linear_infinite]" />
              
              {/* Scanning Line */}
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-indigo-500 to-transparent shadow-[0_0_15px_rgba(99,102,241,0.8)] animate-scan" />
            </div>

            {/* Loading/Error States */}
            {!isScanning && !error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/80 backdrop-blur-md text-white gap-4">
                <RefreshCw className="w-12 h-12 animate-spin text-indigo-500" />
                <p className="font-medium">{status}</p>
              </div>
            )}

            {error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/90 backdrop-blur-md text-white p-8 text-center gap-6">
                <div className="bg-red-500/20 p-4 rounded-full">
                  <AlertCircle className="w-12 h-12 text-red-500" />
                </div>
                <div>
                  <h3 className="text-xl font-bold mb-2">Scanner Error</h3>
                  <p className="text-gray-400 max-w-md">{error}</p>
                </div>
                <button 
                  onClick={() => window.location.reload()}
                  className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors font-medium"
                >
                  Retry Configuration
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 space-y-4">
            <div className="bg-gray-800/50 rounded-2xl p-4 border border-gray-700/50">
              <div className="flex items-center gap-3 mb-2">
                <Info className="text-indigo-400 w-4 h-4" />
                <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider">Instructions</span>
              </div>
              <p className="text-sm text-gray-400 leading-relaxed">
                Position students in front of the camera. The system will automatically detect and mark attendance. 
                Keep the scanning window open for continuous processing.
              </p>
            </div>
            
            <div className="flex items-center justify-between">
               <div className="flex items-center gap-2 text-xs text-gray-500">
                 <Shield className="w-3.5 h-3.5" />
                 Secure Biometric Verification
               </div>
               <div className="text-xs text-indigo-400 font-medium">
                 {processedUids.size} Unique Scans this session
               </div>
            </div>
          </div>
        </div>

        {/* Right Side: Results & History */}
        <div className="w-full md:w-[400px] flex flex-col bg-gray-50 shrink-0">
          <div className="p-6 border-b border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <CheckCircle className="text-green-500 w-5 h-5" />
                Marked Students
              </h3>
              <button 
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-400 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search scans..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-gray-100 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {filteredMarkedStudents.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-400 py-12">
                <div className="bg-gray-100 p-6 rounded-3xl mb-4">
                  <User className="w-10 h-10 opacity-20" />
                </div>
                <p className="text-sm font-medium">No students marked yet</p>
                <p className="text-xs">Waiting for detections...</p>
              </div>
            ) : (
              filteredMarkedStudents.map((student, idx) => (
                <div 
                  key={`${student.uid}-${idx}`}
                  className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4 animate-slide-in-right"
                >
                  <div className="relative">
                    <img 
                      src={student.profile?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(student.fullName)}&background=random`} 
                      alt="" 
                      className="w-12 h-12 rounded-xl object-cover"
                    />
                    <div className="absolute -bottom-1 -right-1 bg-green-500 border-2 border-white w-4 h-4 rounded-full flex items-center justify-center">
                      <CheckCircle className="text-white w-2.5 h-2.5" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-gray-900 truncate">{student.fullName}</h4>
                    <p className="text-xs text-gray-500 truncate">{student.enrollmentNo || 'No Enrollment'}</p>
                    <div className="flex items-center gap-1.5 mt-1 text-[10px] text-gray-400 font-medium">
                      <Activity size={10} className="text-indigo-400" />
                      {new Date(student.markedAt).toLocaleTimeString()}
                    </div>
                  </div>
                  <button
                    onClick={() => unmarkAttendance(student.uid, student.recordKey, student.auditKey)}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                    title="Remove scan"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Mini Audit Log */}
          <div className="bg-white border-t border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <History className="w-4 h-4 text-gray-400" />
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Live Audit Trail</h4>
            </div>
            <div className="space-y-3 max-h-40 overflow-y-auto">
              {scanHistory.slice(0, 10).map((item, idx) => (
                <div key={idx} className="flex items-start gap-3 text-[11px]">
                  <div className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                    item.status === 'Success' ? 'bg-green-500' : 
                    item.status === 'No Session' ? 'bg-yellow-500' :
                    item.status === 'Removed' ? 'bg-gray-400' : 'bg-red-500'
                  }`} />
                  <div className="flex-1">
                    <span className="font-bold text-gray-700">{item.studentName}</span>
                    <span className="text-gray-400"> - {
                      item.status === 'Success' ? 'Attendance marked' : 
                      item.status === 'No Session' ? 'Recognized (No active class)' :
                      item.status === 'Removed' ? 'Record removed' : 'Failed to mark'
                    }</span>
                    <p className="text-[10px] text-gray-400 mt-0.5">{new Date(item.timestamp).toLocaleTimeString()}</p>
                  </div>
                </div>
              ))}
              {scanHistory.length === 0 && (
                <p className="text-[11px] text-gray-400 italic">No activity yet...</p>
              )}
            </div>
          </div>
        </div>
      </div>
      
      <style>{`
        .mirror { transform: scaleX(-1); }
        @keyframes scan {
          0% { top: 0; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 100%; opacity: 0; }
        }
        .animate-scan {
          animation: scan 3s linear infinite;
        }
        @keyframes slide-in-right {
          from { transform: translateX(20px); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        .animate-slide-in-right {
          animation: slide-in-right 0.3s ease-out forwards;
        }
      `}</style>
    </div>
  );
};

export default FaceAttendanceScanner;
