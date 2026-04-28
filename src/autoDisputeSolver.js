import { ref, get } from 'firebase/database';
import { db } from './firebaseConfig';
import { EVIDENCE_CONFIG, getRecommendedAction, generateDetailedResolutionReason } from './disputeResolverConfig';

export const solveDisputeAutomatically = async (dispute, studentUid) => {
  try {
    const evidence = {
      loginRecords: { found: false, confidenceScore: 0 },
      otherPeriodPresence: { found: false, confidenceScore: 0 },
      locationProof: { found: false, confidenceScore: 0 },
      onlineStatusProof: { found: false, confidenceScore: 0 },
      biometricProof: { found: false, confidenceScore: 0 },
      deviceFingerprint: { found: false, confidenceScore: 0 },
      entryExitRecords: { found: false, confidenceScore: 0 },
      timesheetRecords: { found: false, confidenceScore: 0 },
      videoEvidence: { found: false, confidenceScore: 0 },
      totalConfidenceScore: 0,
      maxConfidenceScore: 0,
      confidencePercentage: 0,
      canAutoResolve: false,
      proofSummary: []
    };

    const startOfDay = new Date(dispute.periodDate).setHours(0, 0, 0, 0);
    const endOfDay = new Date(dispute.periodDate).setHours(23, 59, 59, 999);

    evidence.maxConfidenceScore = EVIDENCE_CONFIG.maxTotalScore;

    evidence.loginRecords = await checkLoginRecords(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.loginRecords.confidenceScore || 0;

    evidence.otherPeriodPresence = await checkOtherPeriodPresence(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.otherPeriodPresence.confidenceScore || 0;

    evidence.locationProof = await checkLocationProof(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.locationProof.confidenceScore || 0;

    evidence.onlineStatusProof = await checkOnlineStatus(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.onlineStatusProof.confidenceScore || 0;

    evidence.biometricProof = await checkBiometricRecords(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.biometricProof.confidenceScore || 0;

    evidence.deviceFingerprint = await checkDeviceFingerprint(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.deviceFingerprint.confidenceScore || 0;

    evidence.entryExitRecords = await checkEntryExitRecords(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.entryExitRecords.confidenceScore || 0;

    evidence.timesheetRecords = await checkTimesheetRecords(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.timesheetRecords.confidenceScore || 0;

    evidence.videoEvidence = await checkVideoEvidence(studentUid, dispute, startOfDay, endOfDay);
    evidence.totalConfidenceScore += evidence.videoEvidence.confidenceScore || 0;

    evidence.confidencePercentage = Math.round((evidence.totalConfidenceScore / evidence.maxConfidenceScore) * 100);

    evidence.canAutoResolve = evidence.totalConfidenceScore >= EVIDENCE_CONFIG.autoResolveConfig.preferredThreshold;

    evidence.proofSummary = generateProofSummary(evidence);
    
    evidence.recommendedAction = getRecommendedAction(
      evidence.totalConfidenceScore,
      evidence.maxConfidenceScore,
      evidence.proofSummary.length
    );

    return evidence;
  } catch (error) {
    console.error('Error in auto dispute solver:', error);
    return {
      error: true,
      message: error.message,
      totalConfidenceScore: 0,
      confidencePercentage: 0,
      canAutoResolve: false,
      proofSummary: []
    };
  }
};

const checkLoginRecords = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const activityRef = ref(db, `activityLogs/${studentUid}`);
    const snapshot = await get(activityRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No login records found',
        records: []
      };
    }

    const activities = snapshot.val();
    const loginRecordsOnDay = [];

    Object.values(activities).forEach(activity => {
      if (activity.timestamp >= startOfDay && activity.timestamp <= endOfDay) {
        if (activity.type === 'login' || activity.action === 'login') {
          loginRecordsOnDay.push({
            timestamp: new Date(activity.timestamp).toISOString(),
            type: 'login',
            deviceInfo: activity.deviceInfo || 'Unknown'
          });
        }
      }
    });

    if (loginRecordsOnDay.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No login records on dispute date',
        records: []
      };
    }

    const periodStart = new Date(`${dispute.periodDate}T${getTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();
    const periodEnd = new Date(`${dispute.periodDate}T${getEndTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();

    const relevantLogins = loginRecordsOnDay.filter(login => {
      const loginTime = new Date(login.timestamp).getTime();
      return loginTime >= (periodStart - 30 * 60000) && loginTime <= (periodEnd + 30 * 60000);
    });

    if (relevantLogins.length > 0) {
      return {
        found: true,
        confidenceScore: 100,
        details: `Found ${relevantLogins.length} login record(s) during/near class time`,
        records: relevantLogins,
        strength: 'High'
      };
    }

    if (loginRecordsOnDay.length > 0) {
      return {
        found: true,
        confidenceScore: 50,
        details: `Found ${loginRecordsOnDay.length} login record(s) on the day but not near class time`,
        records: loginRecordsOnDay.slice(0, 3),
        strength: 'Moderate'
      };
    }

    return {
      found: false,
      confidenceScore: 0,
      details: 'No relevant login records',
      records: []
    };
  } catch (error) {
    console.error('Error checking login records:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking login records',
      records: []
    };
  }
};

const checkOtherPeriodPresence = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const attendanceRef = ref(db, `attendance/${studentUid}`);
    const snapshot = await get(attendanceRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No attendance records found',
        records: []
      };
    }

    const attendanceData = snapshot.val();
    const otherPeriods = [];

    Object.entries(attendanceData).forEach(([periodId, attendanceRecord]) => {
      if (!attendanceRecord || !attendanceRecord.date) return;

      const recordDate = new Date(attendanceRecord.date).getTime();
      if (recordDate >= startOfDay && recordDate <= endOfDay) {
        if (periodId !== dispute.periodId && attendanceRecord.status === 'present') {
          otherPeriods.push({
            periodId,
            subject: attendanceRecord.subject || 'Unknown',
            time: attendanceRecord.time || 'Unknown',
            date: attendanceRecord.date,
            status: 'present'
          });
        }
      }
    });

    if (otherPeriods.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'Not present in other periods on this day',
        records: []
      };
    }

    return {
      found: true,
      confidenceScore: 75,
      details: `Student was marked present in ${otherPeriods.length} other period(s) on the same day`,
      records: otherPeriods,
      strength: 'Medium-High'
    };
  } catch (error) {
    console.error('Error checking other period presence:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking attendance records',
      records: []
    };
  }
};

const checkLocationProof = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const locationRef = ref(db, `studentLocations/${studentUid}`);
    const snapshot = await get(locationRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No location tracking data found',
        records: []
      };
    }

    const locationData = snapshot.val();
    const locationRecords = [];

    Object.values(locationData).forEach(location => {
      if (location.timestamp >= startOfDay && location.timestamp <= endOfDay) {
        if (location.latitude && location.longitude) {
          locationRecords.push({
            timestamp: new Date(location.timestamp).toISOString(),
            latitude: location.latitude,
            longitude: location.longitude,
            accuracy: location.accuracy || 'Unknown'
          });
        }
      }
    });

    if (locationRecords.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No location data on dispute date',
        records: []
      };
    }

    const periodStart = new Date(`${dispute.periodDate}T${getTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();
    const periodEnd = new Date(`${dispute.periodDate}T${getEndTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();

    const relevantLocations = locationRecords.filter(loc => {
      const locTime = new Date(loc.timestamp).getTime();
      return locTime >= periodStart && locTime <= periodEnd;
    });

    if (relevantLocations.length > 0) {
      return {
        found: true,
        confidenceScore: 80,
        details: `Location data shows student was present during class time (${relevantLocations.length} location point(s))`,
        records: relevantLocations,
        strength: 'High'
      };
    }

    if (locationRecords.length > 0) {
      return {
        found: true,
        confidenceScore: 40,
        details: `Location tracking data exists on the day but not during class time`,
        records: locationRecords.slice(0, 3),
        strength: 'Low-Moderate'
      };
    }

    return {
      found: false,
      confidenceScore: 0,
      details: 'No relevant location data',
      records: []
    };
  } catch (error) {
    console.error('Error checking location proof:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking location data',
      records: []
    };
  }
};

const checkOnlineStatus = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const onlineStatusRef = ref(db, `userOnlineStatus/${studentUid}`);
    const snapshot = await get(onlineStatusRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No online status data found',
        records: []
      };
    }

    const statusData = snapshot.val();
    const onlineRecords = [];

    Object.values(statusData).forEach(status => {
      if (status.timestamp >= startOfDay && status.timestamp <= endOfDay) {
        if (status.isOnline || status.status === 'online') {
          onlineRecords.push({
            timestamp: new Date(status.timestamp).toISOString(),
            status: 'online',
            platform: status.platform || 'Unknown'
          });
        }
      }
    });

    if (onlineRecords.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'Student was not online on dispute date',
        records: []
      };
    }

    const periodStart = new Date(`${dispute.periodDate}T${getTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();
    const periodEnd = new Date(`${dispute.periodDate}T${getEndTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();

    const relevantOnlineStatus = onlineRecords.filter(record => {
      const recordTime = new Date(record.timestamp).getTime();
      return recordTime >= periodStart && recordTime <= periodEnd;
    });

    if (relevantOnlineStatus.length > 0) {
      return {
        found: true,
        confidenceScore: 70,
        details: `Student was online during class time on ${relevantOnlineStatus.length} occurrence(s)`,
        records: relevantOnlineStatus,
        strength: 'High'
      };
    }

    if (onlineRecords.length > 0) {
      return {
        found: true,
        confidenceScore: 30,
        details: `Online activity recorded on the day but not during class time`,
        records: onlineRecords.slice(0, 3),
        strength: 'Low'
      };
    }

    return {
      found: false,
      confidenceScore: 0,
      details: 'No relevant online status data',
      records: []
    };
  } catch (error) {
    console.error('Error checking online status:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking online status',
      records: []
    };
  }
};

const getTimeFromPeriod = (periodTime) => {
  if (!periodTime) return '09:00';
  if (typeof periodTime === 'string' && periodTime.includes(':')) {
    return periodTime;
  }
  const hour = parseInt(periodTime) || 9;
  return `${String(hour).padStart(2, '0')}:00`;
};

const getEndTimeFromPeriod = (periodTime) => {
  const startHour = parseInt(getTimeFromPeriod(periodTime)) || 9;
  const endHour = startHour + 1;
  return `${String(endHour).padStart(2, '0')}:00`;
};

const checkBiometricRecords = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const biometricRef = ref(db, `biometricAuth/${studentUid}`);
    const snapshot = await get(biometricRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No biometric authentication records found',
        records: []
      };
    }

    const biometricData = snapshot.val();
    const biometricRecords = [];

    Object.values(biometricData).forEach(bio => {
      if (bio.timestamp >= startOfDay && bio.timestamp <= endOfDay) {
        const authType = bio.type || bio.method || 'Unknown';
        if (['face', 'voice', 'fingerprint'].some(t => authType.toLowerCase().includes(t))) {
          biometricRecords.push({
            timestamp: new Date(bio.timestamp).toISOString(),
            type: authType,
            confidence: bio.confidence || bio.accuracy || 0,
            success: bio.success !== false
          });
        }
      }
    });

    if (biometricRecords.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No biometric records on dispute date',
        records: []
      };
    }

    const periodStart = new Date(`${dispute.periodDate}T${getTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();
    const periodEnd = new Date(`${dispute.periodDate}T${getEndTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();

    const relevantBio = biometricRecords.filter(bio => {
      const bioTime = new Date(bio.timestamp).getTime();
      return bioTime >= (periodStart - 60 * 60000) && bioTime <= (periodEnd + 60 * 60000);
    });

    if (relevantBio.length > 0 && relevantBio.some(b => b.success)) {
      return {
        found: true,
        confidenceScore: 90,
        details: `Biometric authentication found: ${relevantBio.length} record(s) (${relevantBio.map(b => b.type).join(', ')})`,
        records: relevantBio,
        strength: 'Very High'
      };
    }

    if (biometricRecords.length > 0) {
      return {
        found: true,
        confidenceScore: 50,
        details: `Biometric records exist on the day but outside class time`,
        records: biometricRecords.slice(0, 3),
        strength: 'Moderate'
      };
    }

    return {
      found: false,
      confidenceScore: 0,
      details: 'No relevant biometric data',
      records: []
    };
  } catch (error) {
    console.error('Error checking biometric records:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking biometric records',
      records: []
    };
  }
};

const checkDeviceFingerprint = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const deviceRef = ref(db, `deviceFingerprints/${studentUid}`);
    const snapshot = await get(deviceRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No device fingerprint data found',
        records: []
      };
    }

    const deviceData = snapshot.val();
    const deviceRecords = [];

    Object.values(deviceData).forEach(device => {
      if (device.timestamp >= startOfDay && device.timestamp <= endOfDay) {
        deviceRecords.push({
          timestamp: new Date(device.timestamp).toISOString(),
          deviceId: device.deviceId || 'Unknown',
          ipAddress: device.ipAddress || 'Unknown',
          userAgent: device.userAgent || 'Unknown'
        });
      }
    });

    if (deviceRecords.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No device activity on dispute date',
        records: []
      };
    }

    const periodStart = new Date(`${dispute.periodDate}T${getTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();
    const periodEnd = new Date(`${dispute.periodDate}T${getEndTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();

    const relevantDevices = deviceRecords.filter(dev => {
      const devTime = new Date(dev.timestamp).getTime();
      return devTime >= periodStart && devTime <= periodEnd;
    });

    if (relevantDevices.length > 0) {
      return {
        found: true,
        confidenceScore: 60,
        details: `Device activity detected during class time (${relevantDevices.length} access(es))`,
        records: relevantDevices,
        strength: 'Medium-High'
      };
    }

    if (deviceRecords.length > 0) {
      return {
        found: true,
        confidenceScore: 30,
        details: `Device accessed on the day but not during class time`,
        records: deviceRecords.slice(0, 3),
        strength: 'Low-Moderate'
      };
    }

    return {
      found: false,
      confidenceScore: 0,
      details: 'No relevant device data',
      records: []
    };
  } catch (error) {
    console.error('Error checking device fingerprint:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking device fingerprint',
      records: []
    };
  }
};

const checkEntryExitRecords = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const entryExitRef = ref(db, `entryExitLogs/${studentUid}`);
    const snapshot = await get(entryExitRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No entry/exit gate records found',
        records: []
      };
    }

    const entryExitData = snapshot.val();
    const records = [];

    Object.values(entryExitData).forEach(record => {
      if (record.timestamp >= startOfDay && record.timestamp <= endOfDay) {
        records.push({
          timestamp: new Date(record.timestamp).toISOString(),
          type: record.type || 'Unknown',
          location: record.location || 'Gate',
          biometric: record.biometric || false
        });
      }
    });

    if (records.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No entry/exit records on dispute date',
        records: []
      };
    }

    const periodStart = new Date(`${dispute.periodDate}T${getTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();
    const periodEnd = new Date(`${dispute.periodDate}T${getEndTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();

    const relevantRecords = records.filter(rec => {
      const recTime = new Date(rec.timestamp).getTime();
      return recTime >= (periodStart - 30 * 60000) && recTime <= (periodEnd + 30 * 60000);
    });

    if (relevantRecords.length > 0) {
      return {
        found: true,
        confidenceScore: 85,
        details: `Campus entry/exit detected: ${relevantRecords.length} record(s) during class time`,
        records: relevantRecords,
        strength: 'Very High'
      };
    }

    if (records.length > 0) {
      return {
        found: true,
        confidenceScore: 40,
        details: `Campus access on the day but not during class time`,
        records: records.slice(0, 3),
        strength: 'Low-Moderate'
      };
    }

    return {
      found: false,
      confidenceScore: 0,
      details: 'No relevant entry/exit data',
      records: []
    };
  } catch (error) {
    console.error('Error checking entry/exit records:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking entry/exit records',
      records: []
    };
  }
};

const checkTimesheetRecords = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const timesheetRef = ref(db, `timesheets/${studentUid}`);
    const snapshot = await get(timesheetRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No timesheet records found',
        records: []
      };
    }

    const timesheetData = snapshot.val();
    const records = [];

    Object.values(timesheetData).forEach(entry => {
      if (entry.timestamp >= startOfDay && entry.timestamp <= endOfDay) {
        records.push({
          timestamp: new Date(entry.timestamp).toISOString(),
          activity: entry.activity || 'Check-in',
          location: entry.location || 'Campus',
          verified: entry.verified || false
        });
      }
    });

    if (records.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No timesheet entries on dispute date',
        records: []
      };
    }

    const periodStart = new Date(`${dispute.periodDate}T${getTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();
    const periodEnd = new Date(`${dispute.periodDate}T${getEndTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();

    const relevantRecords = records.filter(rec => {
      const recTime = new Date(rec.timestamp).getTime();
      return recTime >= periodStart && recTime <= periodEnd;
    });

    if (relevantRecords.length > 0) {
      return {
        found: true,
        confidenceScore: 75,
        details: `Timesheet shows presence: ${relevantRecords.length} activity record(s)`,
        records: relevantRecords,
        strength: 'High'
      };
    }

    if (records.length > 0) {
      return {
        found: true,
        confidenceScore: 35,
        details: `Timesheet entries on the day but not during class time`,
        records: records.slice(0, 3),
        strength: 'Low-Moderate'
      };
    }

    return {
      found: false,
      confidenceScore: 0,
      details: 'No relevant timesheet data',
      records: []
    };
  } catch (error) {
    console.error('Error checking timesheet records:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking timesheet records',
      records: []
    };
  }
};

const checkVideoEvidence = async (studentUid, dispute, startOfDay, endOfDay) => {
  try {
    const videoRef = ref(db, `videoEvidence/${studentUid}`);
    const snapshot = await get(videoRef);

    if (!snapshot.exists()) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No video evidence found',
        records: []
      };
    }

    const videoData = snapshot.val();
    const records = [];

    Object.values(videoData).forEach(video => {
      if (video.timestamp >= startOfDay && video.timestamp <= endOfDay) {
        records.push({
          timestamp: new Date(video.timestamp).toISOString(),
          location: video.location || 'Classroom',
          duration: video.duration || 0,
          url: video.url ? '***' : null,
          processed: video.processed || false
        });
      }
    });

    if (records.length === 0) {
      return {
        found: false,
        confidenceScore: 0,
        details: 'No video evidence on dispute date',
        records: []
      };
    }

    const periodStart = new Date(`${dispute.periodDate}T${getTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();
    const periodEnd = new Date(`${dispute.periodDate}T${getEndTimeFromPeriod(dispute.periodTime || '09:00')}`).getTime();

    const relevantVideos = records.filter(vid => {
      const vidTime = new Date(vid.timestamp).getTime();
      return vidTime >= periodStart && vidTime <= periodEnd;
    });

    if (relevantVideos.length > 0) {
      return {
        found: true,
        confidenceScore: 95,
        details: `Video evidence captured during class: ${relevantVideos.length} recording(s)`,
        records: relevantVideos,
        strength: 'Critical'
      };
    }

    if (records.length > 0) {
      return {
        found: true,
        confidenceScore: 45,
        details: `Video evidence on campus but not during class time`,
        records: records.slice(0, 3),
        strength: 'Moderate'
      };
    }

    return {
      found: false,
      confidenceScore: 0,
      details: 'No relevant video data',
      records: []
    };
  } catch (error) {
    console.error('Error checking video evidence:', error);
    return {
      error: true,
      confidenceScore: 0,
      details: 'Error checking video evidence',
      records: []
    };
  }
};

const generateProofSummary = (evidence) => {
  const summary = [];

  if (evidence.loginRecords?.found) {
    summary.push({
      type: 'Login Records',
      status: 'Found',
      strength: evidence.loginRecords.strength || 'Moderate',
      score: evidence.loginRecords.confidenceScore,
      message: evidence.loginRecords.details
    });
  }

  if (evidence.otherPeriodPresence?.found) {
    summary.push({
      type: 'Other Period Presence',
      status: 'Found',
      strength: evidence.otherPeriodPresence.strength || 'Moderate',
      score: evidence.otherPeriodPresence.confidenceScore,
      message: evidence.otherPeriodPresence.details
    });
  }

  if (evidence.locationProof?.found) {
    summary.push({
      type: 'Location Data',
      status: 'Found',
      strength: evidence.locationProof.strength || 'Moderate',
      score: evidence.locationProof.confidenceScore,
      message: evidence.locationProof.details
    });
  }

  if (evidence.onlineStatusProof?.found) {
    summary.push({
      type: 'Online Activity',
      status: 'Found',
      strength: evidence.onlineStatusProof.strength || 'Moderate',
      score: evidence.onlineStatusProof.confidenceScore,
      message: evidence.onlineStatusProof.details
    });
  }

  if (evidence.biometricProof?.found) {
    summary.push({
      type: 'Biometric Authentication',
      status: 'Found',
      strength: evidence.biometricProof.strength || 'Moderate',
      score: evidence.biometricProof.confidenceScore,
      message: evidence.biometricProof.details
    });
  }

  if (evidence.deviceFingerprint?.found) {
    summary.push({
      type: 'Device Activity',
      status: 'Found',
      strength: evidence.deviceFingerprint.strength || 'Moderate',
      score: evidence.deviceFingerprint.confidenceScore,
      message: evidence.deviceFingerprint.details
    });
  }

  if (evidence.entryExitRecords?.found) {
    summary.push({
      type: 'Entry/Exit Records',
      status: 'Found',
      strength: evidence.entryExitRecords.strength || 'Moderate',
      score: evidence.entryExitRecords.confidenceScore,
      message: evidence.entryExitRecords.details
    });
  }

  if (evidence.timesheetRecords?.found) {
    summary.push({
      type: 'Timesheet',
      status: 'Found',
      strength: evidence.timesheetRecords.strength || 'Moderate',
      score: evidence.timesheetRecords.confidenceScore,
      message: evidence.timesheetRecords.details
    });
  }

  if (evidence.videoEvidence?.found) {
    summary.push({
      type: 'Video Evidence',
      status: 'Found',
      strength: evidence.videoEvidence.strength || 'Moderate',
      score: evidence.videoEvidence.confidenceScore,
      message: evidence.videoEvidence.details
    });
  }

  return summary;
};

export const generateDisputeResolution = (dispute, evidence) => {
  if (evidence.error) {
    return {
      originalStatus: dispute.status,
      newStatus: 'reviewed',
      confidenceScore: 0,
      confidencePercentage: 0,
      autoResolved: false,
      evidenceCount: 0,
      recommendedAction: 'MANUAL_REVIEW_REQUIRED',
      resolutionReason: EVIDENCE_CONFIG.resolutionMessages.failedAnalysis,
      timestamp: new Date().toISOString(),
      error: true,
      errorMessage: evidence.message
    };
  }

  const action = evidence.recommendedAction?.action || 
    (evidence.canAutoResolve ? 'AUTO_RESOLVE_CONFIDENT' : 'MANUAL_REVIEW_REQUIRED');

  const resolution = {
    originalStatus: dispute.status,
    newStatus: evidence.canAutoResolve ? 'resolved' : 'reviewed',
    confidenceScore: evidence.totalConfidenceScore,
    maxConfidenceScore: evidence.maxConfidenceScore,
    confidencePercentage: evidence.confidencePercentage,
    autoResolved: evidence.canAutoResolve,
    evidenceCount: evidence.proofSummary.length,
    recommendedAction: evidence.recommendedAction || { action: 'MANUAL_REVIEW_REQUIRED' },
    resolutionReason: generateResolutionReason(dispute, evidence, action),
    timestamp: new Date().toISOString(),
    evidenceSummary: evidence.proofSummary.map(p => ({
      type: p.type,
      strength: p.strength,
      score: p.score,
      message: p.message
    }))
  };

  return resolution;
};

const generateResolutionReason = (dispute, evidence, action) => {
  if (evidence.error) {
    return EVIDENCE_CONFIG.resolutionMessages.failedAnalysis;
  }

  if (evidence.proofSummary.length === 0) {
    return EVIDENCE_CONFIG.resolutionMessages.manualReview.insufficient;
  }

  return generateDetailedResolutionReason(dispute, evidence, action);
};
