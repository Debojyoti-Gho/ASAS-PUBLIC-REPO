import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { 
  AlertTriangle, User, Smartphone, Mail, Phone, Hash, 
  ShieldAlert, CheckCircle, XCircle, Search, Filter, 
  ChevronDown, ChevronUp, Fingerprint, Eye, Radio, Zap,
  Play, Clock, RefreshCw, Activity, Database,
  ShieldCheck, Timer, Globe, MapPin, Wind, ZapOff
} from 'lucide-react';
import { db } from '../firebaseConfig';
import { ref, get, child } from 'firebase/database';

const DiscrepancyResolver = ({ 
  students = [], 
  teacherAssignments = new Set(), 
  teacherData = null,
  onStudentClick = null
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastAnalyzed, setLastAnalyzed] = useState(null);
  const [manualDiscrepancies, setManualDiscrepancies] = useState([]);
  
  // Progress & Scanning State
  const [progress, setProgress] = useState(0);
  const [currentScanning, setCurrentScanning] = useState(null);
  const [scanMetrics, setScanMetrics] = useState({
    elapsed: 0,
    remaining: 0,
    startTime: null,
    totalToScan: 0,
    scannedCount: 0
  });

  const timerRef = useRef(null);

  // Identity Normalization Helper
  const normalizeIdentity = (str) => {
    if (!str) return '';
    return str.toLowerCase().replace(/[^a-z0-9]/g, '');
  };

  // Helper for dashboard-style normalization
  const normalizeForDashboard = (val) => {
    if (!val) return '';
    const match = String(val).match(/(\d+)/);
    return match ? match[1] : String(val).trim();
  };

  // Analysis Logic
  const runAnalysis = useCallback(async () => {
    if (students.length === 0) return;
    
    setIsAnalyzing(true);
    setProgress(0);
    setCurrentScanning('Initializing Scan Engine...');
    
    const startTime = Date.now();
    setScanMetrics({
      elapsed: 0,
      remaining: 0,
      startTime,
      totalToScan: students.length,
      scannedCount: 0
    });

    // Start timer for metrics
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      const elapsed = Math.round((Date.now() - startTime) / 1000);
      setScanMetrics(prev => ({
        ...prev,
        elapsed,
        remaining: prev.scannedCount > 0 
          ? Math.round((elapsed / prev.scannedCount) * (prev.totalToScan - prev.scannedCount))
          : 0
      }));
    }, 1000);

    const results = [];
    const deviceMap = new Map();
    const fingerprintMap = new Map();
    const enrollmentMap = new Map();
    const emailMap = new Map();
    const phoneMap = new Map();
    const faceMap = new Map();
    const voiceMap = new Map();
    const nfcMap = new Map();
    const identityAliasMap = new Map(); // New: For similar name patterns in emails
    const ipMap = new Map(); // New: Shared Network IPs
    const teleportationAlerts = []; // New: Impossible Travel
    const placeholderAlerts = []; // New: Fake Profiles
    const orphanAlerts = []; // New: Students not matching any routine
    
    // Deep Scan: Fetch each student profile one by one from Firebase
    const dbRef = ref(db);
    const scannedStudents = [];

    // Helper: Distance between coordinates (km)
    const getDistance = (lat1, lon1, lat2, lon2) => {
      const R = 6371;
      const dLat = (lat2 - lat1) * Math.PI / 180;
      const dLon = (lon2 - lon1) * Math.PI / 180;
      const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return R * c;
    };

    for (let i = 0; i < students.length; i++) {
      const studentStub = students[i];
      setCurrentScanning(`Scanning: ${studentStub.fullName || studentStub.email || studentStub.uid}`);
      
      try {
        // Fetch full user node data
        const snapshot = await get(child(dbRef, `users/${studentStub.uid}`));
        const student = snapshot.exists() ? { ...snapshot.val(), uid: studentStub.uid } : studentStub;
        scannedStudents.push(student);

        // Fetch Attendance History for deep analysis
        const historySnap = await get(child(dbRef, `attendance/${student.uid}`));
        const history = historySnap.exists() ? Object.values(historySnap.val()) : [];

        // 0. Placeholder & Format Validation
        const placeholderTerms = ['test', 'dummy', 'guest', 'demo', 'student', 'fake', 'trial'];
        const fullName = student.fullName || '';
        const fullNameLower = fullName.toLowerCase();
        
        // 0.1 Suspicious Name Detection
        if (placeholderTerms.some(term => fullNameLower.includes(term))) {
          placeholderAlerts.push({
            student,
            reason: `Suspicious Name Pattern: "${fullName}"`
          });
        }
        
        // 0.2 Name Integrity Check (Cannot be numbers)
        if (fullName.trim() && /^\d+$/.test(fullName.trim())) {
          placeholderAlerts.push({
            student,
            reason: `Invalid Identity: Name cannot be a number`,
            severity: 'high'
          });
        }

        // 0.3 Roll Number Validation (Maximum 3 digits)
        const rollNo = student.rollNo || student.rollNumber;
        if (rollNo && !/^\d{1,3}$/.test(String(rollNo).trim())) {
          placeholderAlerts.push({
            student,
            reason: `Invalid Roll Number: "${rollNo}" (Max 3 digits allowed)`,
            severity: 'high'
          });
        }

        // 0.4 Phone Number Validation (10 digits, optional +91)
        const phone = student.phone ? String(student.phone).replace(/[\s-]/g, '') : '';
        if (phone) {
          const isValidPhone = phone.startsWith('+91') 
            ? /^\+91\d{10}$/.test(phone) 
            : /^\d{10}$/.test(phone);
            
          if (!isValidPhone) {
            placeholderAlerts.push({
              student,
              reason: `Invalid Mobile Format: "${student.phone}" (10 digits required)`,
              severity: 'high'
            });
          }
        }

        // 0.5 Enrollment Number Validation (Exactly 14 digits)
        const enrollmentNo = student.enrollmentNo;
        if (enrollmentNo && !/^\d{14}$/.test(String(enrollmentNo).trim())) {
          placeholderAlerts.push({
            student,
            reason: `Invalid Enrollment: "${enrollmentNo}" (14 digits required)`,
            severity: 'high'
          });
        }

        // 0.6 Email Domain Validation (Must be @gmail.com or @iem.edu.in)
        const emailAddr = student.email || '';
        const allowedDomains = ['@gmail.com', '@iem.edu.in'];
        if (emailAddr && !allowedDomains.some(domain => emailAddr.toLowerCase().endsWith(domain))) {
          placeholderAlerts.push({
            student,
            reason: `Invalid Email Domain: "${emailAddr}" (Must be @gmail.com or @iem.edu.in)`,
            severity: 'high'
          });
        }

        // 0.1 Incomplete Profile Detection (Dashboard Filtering Check)
        const normSem = normalizeForDashboard(student.yearSemester || student.semester);
        const normSec = (student.section || '').trim();
        const normDept = (student.department || '').trim();

        if (!normSem || !normSec || !normDept) {
          const missing = [];
          if (!normSem) missing.push('Semester');
          if (!normSec) missing.push('Section');
          if (!normDept) missing.push('Department');
          
          placeholderAlerts.push({
            student,
            reason: `Dashboard Blocker: Missing ${missing.join(', ')}`,
            severity: 'high'
          });
        } else if (teacherAssignments && teacherAssignments.size > 0) {
          // 0.2 Orphan Check (Only if profile is complete but not matched to this teacher)
          // Strictly use yearOfStudy and yearSemester together for matching
          const normYear = normalizeForDashboard(student.yearOfStudy);
          const yssKey = `${normYear}-${normSem}-${normSec}`;
          
          const hasAssignment = Array.from(teacherAssignments).some(assignmentKey => {
            const [aYear, aSem, aSec] = assignmentKey.split('-');
            return `${aYear}-${aSem}-${aSec}` === yssKey;
          });

          if (!hasAssignment) {
            orphanAlerts.push({
              student,
              reason: `Orphaned Student: No matching teaching assignment for ${yssKey}`,
              severity: 'medium'
            });
          }
        }

        // 1. IP Network Collusion Tracking
        history.forEach(record => {
          if (record.ip && record.status === 'present') {
            const ipKey = record.ip;
            if (!ipMap.has(ipKey)) ipMap.set(ipKey, new Set());
            ipMap.get(ipKey).add(student.uid);
          }
        });

        // 2. Impossible Travel (Teleportation)
        if (history.length >= 2) {
          const sortedHistory = [...history].sort((a, b) => 
            new Date(a.timestamp || a.date).getTime() - new Date(b.timestamp || b.date).getTime()
          );

          for (let h = 0; h < sortedHistory.length - 1; h++) {
            const rec1 = sortedHistory[h];
            const rec2 = sortedHistory[h+1];
            
            if (rec1.latitude && rec1.longitude && rec2.latitude && rec2.longitude) {
              const dist = getDistance(rec1.latitude, rec1.longitude, rec2.latitude, rec2.longitude);
              const timeDiff = Math.abs(new Date(rec2.timestamp || rec2.date).getTime() - new Date(rec1.timestamp || rec1.date).getTime()) / (1000 * 3600); // hours
              
              if (timeDiff > 0 && dist > 1) { // more than 1km
                const speed = dist / timeDiff;
                if (speed > 500) { // Speed > 500km/h is highly suspicious for student travel
                  teleportationAlerts.push({
                    student,
                    reason: `Impossible Travel: ${speed.toFixed(0)}km/h detected between sessions`,
                    details: `${dist.toFixed(1)}km in ${Math.round(timeDiff * 60)} mins`
                  });
                  break; // Only flag once per student
                }
              }
            }
          }
        }

        // 3. Device ID
        if (student.deviceId) {
          if (!deviceMap.has(student.deviceId)) deviceMap.set(student.deviceId, []);
          deviceMap.get(student.deviceId).push(student);
        }

        // 1.1 Device Fingerprint
        if (student.deviceFingerprint) {
          if (!fingerprintMap.has(student.deviceFingerprint)) fingerprintMap.set(student.deviceFingerprint, []);
          fingerprintMap.get(student.deviceFingerprint).push(student);
        }

        // 2. Enrollment Number
        if (student.enrollmentNo) {
          if (!enrollmentMap.has(student.enrollmentNo)) enrollmentMap.set(student.enrollmentNo, []);
          enrollmentMap.get(student.enrollmentNo).push(student);
        }

        // 3. Email & Related Emails
        if (student.email) {
          const email = student.email.toLowerCase();
          // Normalize Gmail (remove dots) for strict shared email check
          const gmailNormalized = email.includes('@gmail.com') 
            ? email.split('@')[0].replace(/\./g, '') + '@gmail.com'
            : email;
            
          if (!emailMap.has(gmailNormalized)) emailMap.set(gmailNormalized, []);
          emailMap.get(gmailNormalized).push(student);

          // Advanced Identity Pattern Matching
          const nameId = normalizeIdentity(student.fullName);
          const emailLocal = normalizeIdentity(email.split('@')[0]);
          
          if (nameId && (emailLocal.includes(nameId) || nameId.includes(emailLocal))) {
            if (!identityAliasMap.has(nameId)) identityAliasMap.set(nameId, []);
            if (!identityAliasMap.get(nameId).some(s => s.uid === student.uid)) {
              identityAliasMap.get(nameId).push(student);
            }
          }
        }
        
        // Related Email Check (Alternative Email)
        if (student.alternativeEmail) {
          const altEmail = student.alternativeEmail.toLowerCase();
          const gmailNormalized = altEmail.includes('@gmail.com') 
            ? altEmail.split('@')[0].replace(/\./g, '') + '@gmail.com'
            : altEmail;

          if (!emailMap.has(gmailNormalized)) emailMap.set(gmailNormalized, []);
          if (!emailMap.get(gmailNormalized).some(s => s.uid === student.uid)) {
            emailMap.get(gmailNormalized).push(student);
          }
        }

        // Parent/Guardian Email Check (if applicable)
        if (student.parentEmail) {
          const pEmail = student.parentEmail.toLowerCase();
          if (!emailMap.has(pEmail)) emailMap.set(pEmail, []);
          if (!emailMap.get(pEmail).some(s => s.uid === student.uid)) {
            emailMap.get(pEmail).push(student);
          }
        }

        // 4. Phone
        if (student.phone) {
          if (!phoneMap.has(student.phone)) phoneMap.set(student.phone, []);
          phoneMap.get(student.phone).push(student);
        }

        // 5. Face Descriptor
        if (student.faceDescriptor) {
          const faceStr = JSON.stringify(student.faceDescriptor);
          if (!faceMap.has(faceStr)) faceMap.set(faceStr, []);
          faceMap.get(faceStr).push(student);
        }

        // 5.1 Voice Descriptor/Data
        if (student.voiceData || student.voiceDescriptor) {
          const voiceStr = JSON.stringify(student.voiceData || student.voiceDescriptor);
          if (!voiceMap.has(voiceStr)) voiceMap.set(voiceStr, []);
          voiceMap.get(voiceStr).push(student);
        }

        // 5.2 NFC Card ID
        const cardId = student.nfcCardId || student.nfcCard?.cardId || student.nfcCard;
        if (cardId && typeof cardId === 'string') {
          if (!nfcMap.has(cardId)) nfcMap.set(cardId, []);
          nfcMap.get(cardId).push(student);
        }

      } catch (error) {
        console.error(`Error scanning student ${studentStub.uid}:`, error);
      }

      const newProgress = Math.round(((i + 1) / students.length) * 100);
      setProgress(newProgress);
      setScanMetrics(prev => ({ ...prev, scannedCount: i + 1 }));
      
      // Artificial delay to make scan visible and professional
      await new Promise(resolve => setTimeout(resolve, 80));
    }

    setCurrentScanning('Analyzing Cross-Field Correlations...');
    
    const processMap = (map, type, label, icon) => {
      map.forEach((matches, value) => {
        if (matches.length > 1) {
          results.push({
            id: `${type}-${value}`,
            type,
            label,
            icon,
            value,
            students: matches,
            severity: matches.length > 2 ? 'high' : 'medium'
          });
        }
      });
    };

    processMap(deviceMap, 'device', 'Shared Device ID', Smartphone);
    processMap(fingerprintMap, 'device', 'Shared Device Fingerprint', Fingerprint);
    processMap(enrollmentMap, 'enrollment', 'Duplicate Enrollment Number', Hash);
    processMap(emailMap, 'email', 'Shared Email Address', Mail);
    processMap(identityAliasMap, 'email', 'Suspected Identity Alias (Name-Email Pattern Match)', User);
    processMap(phoneMap, 'phone', 'Shared Phone Number', Phone);
    processMap(faceMap, 'face', 'Identical Face Biometrics', Eye);
    processMap(voiceMap, 'face', 'Identical Voice Biometrics', Radio);
    processMap(nfcMap, 'enrollment', 'Shared NFC Card ID', Zap);

    // Deep Heuristic Processing
    ipMap.forEach((uids, ip) => {
      if (uids.size > 2) { // 3 or more students sharing same public IP
        const matches = scannedStudents.filter(s => uids.has(s.uid));
        results.push({
          id: `ip-collusion-${ip}`,
          type: 'device',
          label: 'Network Collusion (Shared Public IP)',
          icon: Globe,
          value: ip,
          students: matches,
          severity: matches.length > 5 ? 'high' : 'medium'
        });
      }
    });

    teleportationAlerts.forEach(alert => {
      results.push({
        id: `teleport-${alert.student.uid}`,
        type: 'face',
        label: 'Impossible Travel Detection',
        icon: Wind,
        value: alert.reason,
        students: [alert.student],
        details: alert.details,
        severity: 'high'
      });
    });

    placeholderAlerts.forEach(alert => {
      results.push({
        id: `placeholder-${alert.student.uid}-${alert.reason}`,
        type: 'enrollment',
        label: alert.reason.includes('Blocker') ? 'Profile Integrity Blocker' : 'Suspicious Profile Identity',
        icon: alert.reason.includes('Blocker') ? ShieldAlert : ZapOff,
        value: alert.reason,
        students: [alert.student],
        severity: alert.severity || 'medium'
      });
    });

    orphanAlerts.forEach(alert => {
      results.push({
        id: `orphan-${alert.student.uid}`,
        type: 'enrollment',
        label: 'Orphaned Student Identity',
        icon: User,
        value: alert.reason,
        students: [alert.student],
        severity: 'medium'
      });
    });

    const detectCrossFieldDuplicates = (map, label) => {
      map.forEach((matches) => {
        const uniqueEnrollments = new Set(matches.map(s => s.enrollmentNo).filter(Boolean));
        if (uniqueEnrollments.size > 1) {
          results.push({
            id: `cross-${label}-${Array.from(uniqueEnrollments).join('-')}`,
            type: 'all',
            label: `Suspected Identity Duplicate (${label})`,
            icon: ShieldAlert,
            value: `Shared by enrollments: ${Array.from(uniqueEnrollments).join(', ')}`,
            students: matches,
            severity: 'high'
          });
        }
      });
    };

    detectCrossFieldDuplicates(phoneMap, 'Phone');
    detectCrossFieldDuplicates(emailMap, 'Email');
    detectCrossFieldDuplicates(faceMap, 'Face Biometrics');

    const SIMILARITY_THRESHOLD = 0.1;
    const studentsWithFaces = scannedStudents.filter(s => s.faceDescriptor);
    for (let i = 0; i < studentsWithFaces.length; i++) {
      for (let j = i + 1; j < studentsWithFaces.length; j++) {
        const s1 = studentsWithFaces[i];
        const s2 = studentsWithFaces[j];
        if (JSON.stringify(s1.faceDescriptor) === JSON.stringify(s2.faceDescriptor)) continue;
        const d1 = Object.values(s1.faceDescriptor);
        const d2 = Object.values(s2.faceDescriptor);
        if (d1.length === d2.length) {
          const distance = Math.sqrt(d1.reduce((sum, val, idx) => sum + Math.pow(val - d2[idx], 2), 0));
          if (distance < SIMILARITY_THRESHOLD) {
            results.push({
              id: `face-sim-${s1.uid}-${s2.uid}`,
              type: 'face',
              label: 'Highly Similar Biometric Data',
              icon: ShieldAlert,
              value: `Distance: ${distance.toFixed(4)}`,
              students: [s1, s2],
              severity: 'high'
            });
          }
        }
      }
    }

    if (timerRef.current) clearInterval(timerRef.current);
    setManualDiscrepancies(results);
    setLastAnalyzed(new Date().toLocaleString());
    setIsAnalyzing(false);
    setProgress(100);
    setCurrentScanning(null);
  }, [students]);

  // Initial analysis on mount
  useEffect(() => {
    if (students.length > 0 && !lastAnalyzed) {
      runAnalysis();
    }
  }, [students, lastAnalyzed, runAnalysis]);

  const filteredDiscrepancies = useMemo(() => {
    return manualDiscrepancies.filter(d => {
      const matchesSearch = d.students.some(s => 
        s.fullName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.enrollmentNo?.toLowerCase().includes(searchQuery.toLowerCase())
      ) || d.value?.toString().toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType = filterType === 'all' || d.type === filterType;
      return matchesSearch && matchesType;
    });
  }, [manualDiscrepancies, searchQuery, filterType]);

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      case 'medium': return 'text-amber-600 bg-amber-50 border-amber-200';
      default: return 'text-blue-600 bg-blue-50 border-blue-200';
    }
  };

  const exportAuditReport = () => {
    if (manualDiscrepancies.length === 0) return;
    
    const csvContent = [
      ['Anomaly Type', 'Conflict Value', 'Severity', 'Student Name', 'Enrollment No', 'Department', 'Details'].join(','),
      ...manualDiscrepancies.flatMap(d => 
        d.students.map(s => [
          `"${d.label}"`,
          `"${d.value}"`,
          `"${d.severity.toUpperCase()}"`,
          `"${s.fullName || ''}"`,
          `"\t${s.enrollmentNo || ''}"`,
          `"${s.department || ''}"`,
          `"${d.details || ''}"`
        ].join(','))
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_audit_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center">
              <ShieldAlert className="w-8 h-8 mr-3 text-indigo-600" />
              Discrepancy Resolver
            </h2>
            <p className="text-gray-500 mt-1">Detect and resolve duplicate identities or shared hardware profiles</p>
          </div>
          
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-3">
              <button
                onClick={exportAuditReport}
                disabled={manualDiscrepancies.length === 0 || isAnalyzing}
                className="flex items-center px-4 py-3 rounded-xl font-bold text-indigo-600 bg-white border-2 border-indigo-600 hover:bg-indigo-50 transition-all active:scale-95 disabled:opacity-50"
                title="Export discrepancies to CSV"
              >
                <Database className="w-5 h-5 mr-2" />
                Export Audit Report
              </button>
              <button
                onClick={runAnalysis}
                disabled={isAnalyzing}
                className={`flex items-center px-6 py-3 rounded-xl font-bold text-white transition-all shadow-lg active:scale-95 ${
                  isAnalyzing ? 'bg-gray-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 hover:shadow-indigo-200'
                }`}
              >
                {isAnalyzing ? (
                  <RefreshCw className="w-5 h-5 mr-2 animate-spin" />
                ) : (
                  <Play className="w-5 h-5 mr-2 fill-current" />
                )}
                {isAnalyzing ? 'Analyzing System...' : 'Run Manual Analysis'}
              </button>
            </div>
            {lastAnalyzed && (
              <div className="flex items-center text-xs text-gray-400 font-medium">
                <Clock className="w-3 h-3 mr-1" />
                Last analyzed: {lastAnalyzed}
              </div>
            )}
          </div>
        </div>

        {/* Search & Filter Bar - New Line */}
        <div className="pt-6 border-t border-gray-100 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by student name, enrollment, or shared value (e.g. Device ID)..."
              className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-gray-700"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          
          <div className="relative">
            <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <select
              className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none appearance-none text-gray-700 font-medium"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="all">All Discrepancy Types</option>
              <option value="device">Hardware / Network Conflicts</option>
              <option value="enrollment">Enrollment / Identity Conflicts</option>
              <option value="email">Communication Conflicts</option>
              <option value="face">Biometric / Behavioral Conflicts</option>
            </select>
            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Analysis Progress - Professional Scan UI */}
      {isAnalyzing && (
        <div className="bg-white p-8 rounded-2xl border-2 border-indigo-100 shadow-xl space-y-6 animate-in fade-in zoom-in duration-300">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Activity className="w-8 h-8 animate-pulse" />
                </div>
                <div className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-white animate-ping" />
              </div>
              <div>
                <h3 className="text-xl font-black text-gray-900 flex items-center gap-2">
                  System Deep Scan
                  <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full animate-pulse">LIVE</span>
                </h3>
                <p className="text-gray-500 text-sm font-medium flex items-center gap-2">
                  <Database className="w-3.5 h-3.5" />
                  {currentScanning || 'Verifying integrity...'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-6">
              <div className="text-right">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Elapsed Time</p>
                <p className="text-lg font-black text-gray-900 flex items-center justify-end gap-1">
                  <Timer className="w-4 h-4 text-indigo-500" />
                  {Math.floor(scanMetrics.elapsed / 60)}:{(scanMetrics.elapsed % 60).toString().padStart(2, '0')}
                </p>
              </div>
              <div className="text-right border-l pl-6 border-gray-100">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Estimated End</p>
                <p className="text-lg font-black text-indigo-600">
                  {Math.floor(scanMetrics.remaining / 60)}:{(scanMetrics.remaining % 60).toString().padStart(2, '0')}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm font-black uppercase tracking-wider">
              <span className="text-indigo-600">Scan Progress</span>
              <span className="text-gray-900">{progress}% Complete</span>
            </div>
            <div className="h-4 w-full bg-gray-100 rounded-full overflow-hidden border border-gray-200">
              <div 
                className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 transition-all duration-500 ease-out shadow-[0_0_20px_rgba(99,102,241,0.4)]"
                style={{ width: `${progress}%` }}
              >
                <div className="w-full h-full opacity-30 bg-[linear-gradient(45deg,rgba(255,255,255,0.2)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.2)_50%,rgba(255,255,255,0.2)_75%,transparent_75%,transparent)] bg-[length:20px_20px] animate-[progress_1s_linear_infinite]" />
              </div>
            </div>
            <div className="flex items-center justify-between text-[10px] font-bold text-gray-400 uppercase tracking-tighter">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                Validating Multi-Biometric Tokens
              </span>
              <span>Processed {scanMetrics.scannedCount} / {scanMetrics.totalToScan} Student Profiles</span>
            </div>
          </div>

          <style>{`
            @keyframes progress {
              from { background-position: 0 0; }
              to { background-position: 20px 0; }
            }
          `}</style>
        </div>
      )}

      {/* Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Issues</p>
            <p className="text-2xl font-black text-gray-900">{manualDiscrepancies.length}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-red-100 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-red-50 rounded-xl text-red-600">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-red-400 uppercase tracking-wider">High Risk</p>
            <p className="text-2xl font-black text-red-700">
              {manualDiscrepancies.filter(d => d.severity === 'high').length}
            </p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-amber-100 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-amber-50 rounded-xl text-amber-600">
            <Filter className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-amber-400 uppercase tracking-wider">Medium Risk</p>
            <p className="text-2xl font-black text-amber-700">
              {manualDiscrepancies.filter(d => d.severity === 'medium').length}
            </p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-emerald-100 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Scope</p>
            <p className="text-2xl font-black text-emerald-700">{students.length} Profiles</p>
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="bg-gray-50/50 px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-700">Detected Anomalies</h3>
          <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-1 rounded-full font-bold">
            Showing {filteredDiscrepancies.length} entries
          </span>
        </div>
        <div className="divide-y divide-gray-100">
          {filteredDiscrepancies.length > 0 ? (
            filteredDiscrepancies.map((item) => (
              <div key={item.id} className="p-5 hover:bg-gray-50/80 transition-colors group">
                <div 
                  className="flex items-center justify-between cursor-pointer"
                  onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                >
                  <div className="flex items-center space-x-5">
                    <div className={`p-3 rounded-2xl border-2 transition-transform group-hover:scale-110 ${getSeverityColor(item.severity)} shadow-sm`}>
                      <item.icon className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-900 text-lg leading-tight">{item.label}</h3>
                      <div className="flex items-center mt-1 space-x-2">
                        <span className="text-xs font-bold text-gray-400 uppercase">
                          {item.id.startsWith('email-') && item.label.includes('Alias') ? 'Identity Pattern:' : 'Conflict Value:'}
                        </span>
                        <code className="text-sm font-mono bg-gray-100 px-2 py-0.5 rounded text-indigo-600 font-bold border border-gray-200">
                          {item.value}
                        </code>
                      </div>
                      {item.details && (
                        <div className="flex items-center mt-1 space-x-2">
                          <span className="text-xs font-bold text-gray-400 uppercase">Analysis Data:</span>
                          <span className="text-xs font-black text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-100 flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {item.details}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-6">
                    <div className="text-right hidden sm:block">
                      <p className="text-sm font-black text-gray-900">{item.students.length} Accounts</p>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Impact Depth</p>
                    </div>
                    <div className={`p-2 rounded-lg bg-gray-50 text-gray-400 transition-colors ${expandedId === item.id ? 'bg-indigo-50 text-indigo-600' : ''}`}>
                      {expandedId === item.id ? <ChevronUp className="w-6 h-6" /> : <ChevronDown className="w-6 h-6" />}
                    </div>
                  </div>
                </div>

                {expandedId === item.id && (
                  <div className="mt-6 pl-16 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {item.students.map((student) => (
                        <div key={student.uid} className="flex items-center p-4 border border-gray-200 rounded-2xl bg-white shadow-sm hover:border-indigo-200 hover:shadow-md transition-all">
                          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-black text-xl shadow-inner mr-4">
                            {student.fullName?.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-base font-black text-gray-900 truncate">{student.fullName}</p>
                            <p className="text-xs font-bold text-gray-400 truncate uppercase tracking-tight">
                              {student.enrollmentNo} • {student.department}
                            </p>
                            {/* Granular Detail Flags */}
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {student.email && (item.id.includes('email') || item.type === 'email') && (
                                <span className="text-[10px] bg-amber-50 text-amber-700 px-2 py-0.5 rounded-md border border-amber-100 flex items-center gap-1 font-bold">
                                  <Mail className="w-3 h-3" /> {student.email}
                                </span>
                              )}
                              {student.phone && item.id.includes('phone') && (
                                <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md border border-blue-100 flex items-center gap-1 font-bold">
                                  <Phone className="w-3 h-3" /> {student.phone}
                                </span>
                              )}
                              {(student.deviceId || student.deviceFingerprint) && item.type === 'device' && (
                                <span className="text-[10px] bg-purple-50 text-purple-700 px-2 py-0.5 rounded-md border border-purple-100 flex items-center gap-1 font-bold">
                                  <Smartphone className="w-3 h-3" /> 
                                  {(student.deviceId || student.deviceFingerprint).substring(0, 12)}...
                                </span>
                              )}
                              {item.id.includes('face') && (
                                <span className="text-[10px] bg-red-50 text-red-700 px-2 py-0.5 rounded-md border border-red-100 flex items-center gap-1 font-bold">
                                  <Fingerprint className="w-3 h-3" /> Biometric Signature
                                </span>
                              )}
                              {item.id.startsWith('teleport-') && (
                                <span className="text-[10px] bg-orange-50 text-orange-700 px-2 py-0.5 rounded-md border border-orange-100 flex items-center gap-1 font-bold">
                                  <Wind className="w-3 h-3" /> Spatiotemporal Anomaly
                                </span>
                              )}
                              {item.id.startsWith('ip-collusion-') && (
                                <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md border border-emerald-100 flex items-center gap-1 font-bold">
                                  <Globe className="w-3 h-3" /> Shared Node Access
                                </span>
                              )}
                              {item.id.startsWith('placeholder-') && item.value.includes('Blocker') && (
                                <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-md border border-red-200 flex items-center gap-1 font-black animate-pulse">
                                  <AlertTriangle className="w-3 h-3" /> Dashboard Filtering Blocker
                                </span>
                              )}
                              {item.id.startsWith('orphan-') && (
                                <span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-md border border-amber-200 flex items-center gap-1 font-black animate-pulse">
                                  <AlertTriangle className="w-3 h-3" /> Unassigned Identity
                                </span>
                              )}
                            </div>
                          </div>
                          <button 
                            className="p-2.5 text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors border border-transparent hover:border-indigo-100"
                            title="View Detailed Profile"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onStudentClick) onStudentClick(student);
                            }}
                          >
                            <User className="w-5 h-5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    
                    <div className="flex items-center gap-3 pt-3">
                      <button className="flex items-center px-4 py-2 bg-red-600 text-white text-xs font-black rounded-xl hover:bg-red-700 transition-all shadow-md hover:shadow-red-200 active:scale-95 uppercase tracking-wider">
                        <AlertTriangle className="w-4 h-4 mr-2" />
                        Flag All Profiles
                      </button>
                      <button className="flex items-center px-4 py-2 bg-white border-2 border-gray-200 text-gray-700 text-xs font-black rounded-xl hover:border-emerald-500 hover:text-emerald-600 transition-all active:scale-95 uppercase tracking-wider">
                        <CheckCircle className="w-4 h-4 mr-2 text-emerald-500" />
                        Mark as Legitimate
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="p-20 text-center">
              <div className="relative inline-flex mb-6">
                <div className="absolute inset-0 bg-emerald-400 rounded-full blur-2xl opacity-20 animate-pulse"></div>
                <div className="relative inline-flex items-center justify-center w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 shadow-inner">
                  <CheckCircle className="w-10 h-10" />
                </div>
              </div>
              <h3 className="text-xl font-black text-gray-900">System Clear</h3>
              <p className="text-gray-500 max-w-sm mx-auto mt-2">No data discrepancies found. All accounts have unique biometrics and hardware profiles.</p>
              
              {lastAnalyzed && (
                <div className="mt-10 max-w-2xl mx-auto border border-emerald-100 rounded-2xl bg-emerald-50/30 overflow-hidden">
                  <div className="bg-emerald-50 px-6 py-3 border-b border-emerald-100 flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-700 uppercase tracking-widest">Last Analysis Summary</span>
                    <span className="text-xs font-bold text-emerald-600">{lastAnalyzed}</span>
                  </div>
                  <div className="p-6 grid grid-cols-2 md:grid-cols-4 gap-4 text-left">
                    <div>
                      <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-tighter">Profiles Verified</p>
                      <p className="text-lg font-black text-gray-900">{students.length}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-tighter">Biometrics Scanned</p>
                      <p className="text-lg font-black text-gray-900">
                        {students.filter(s => s.faceDescriptor || s.voiceData).length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-tighter">Hardware Tokens</p>
                      <p className="text-lg font-black text-gray-900">
                        {students.filter(s => s.deviceId || s.deviceFingerprint).length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-tighter">Integrity Score</p>
                      <p className={`text-lg font-black ${
                        manualDiscrepancies.length > 10 ? 'text-red-600' : 
                        manualDiscrepancies.length > 0 ? 'text-amber-600' : 'text-emerald-600'
                      }`}>
                        {Math.max(0, 100 - (manualDiscrepancies.length * 2))}%
                      </p>
                    </div>
                  </div>
                  <div className="px-6 py-3 bg-white/50 text-[10px] font-medium text-gray-400 text-left border-t border-emerald-50">
                    Checked: Face IDs, Voice Prints, NFC Cards, Enrollment Numbers, Device Fingerprints, Shared Emails/Phones, Impossible Travel, Network Collusion, and Profile Integrity.
                  </div>
                </div>
              )}

              {!lastAnalyzed && (
                <button 
                  onClick={runAnalysis}
                  className="mt-6 px-6 py-2 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all"
                >
                  Start First Scan
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DiscrepancyResolver;
