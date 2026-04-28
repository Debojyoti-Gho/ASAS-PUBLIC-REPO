export const EVIDENCE_CONFIG = {
  weights: {
    loginRecords: {
      maxScore: 100,
      duringClassTime: 100,
      onSameDay: 50,
      strength: {
        High: 'Critical authentication evidence during class',
        Moderate: 'System login activity on the day'
      }
    },
    otherPeriodPresence: {
      maxScore: 75,
      duringClassTime: 75,
      onSameDay: 50,
      strength: {
        'Medium-High': 'Student present in other classes on same day',
        Moderate: 'Attendance records available'
      }
    },
    locationProof: {
      maxScore: 80,
      duringClassTime: 80,
      onSameDay: 40,
      strength: {
        High: 'GPS location confirms campus presence during class',
        'Low-Moderate': 'Location data available but timing unclear'
      }
    },
    onlineStatusProof: {
      maxScore: 70,
      duringClassTime: 70,
      onSameDay: 30,
      strength: {
        High: 'Online platform activity during class time',
        Low: 'General online activity on the day'
      }
    },
    biometricProof: {
      maxScore: 90,
      duringClassTime: 90,
      onSameDay: 50,
      strength: {
        'Very High': 'Multiple biometric authentications (face, voice, fingerprint)',
        Moderate: 'Biometric records exist but outside class window'
      }
    },
    deviceFingerprint: {
      maxScore: 60,
      duringClassTime: 60,
      onSameDay: 30,
      strength: {
        'Medium-High': 'Known device accessed during class',
        'Low-Moderate': 'Device activity on the day'
      }
    },
    entryExitRecords: {
      maxScore: 85,
      duringClassTime: 85,
      onSameDay: 40,
      strength: {
        'Very High': 'Campus entry/exit during class time window',
        'Low-Moderate': 'Campus access records available'
      }
    },
    timesheetRecords: {
      maxScore: 75,
      duringClassTime: 75,
      onSameDay: 35,
      strength: {
        High: 'Timesheet log shows check-in during class',
        'Low-Moderate': 'Activity log available'
      }
    },
    videoEvidence: {
      maxScore: 95,
      duringClassTime: 95,
      onSameDay: 45,
      strength: {
        Critical: 'Video surveillance confirms presence in classroom',
        Moderate: 'Video footage available on campus'
      }
    }
  },

  confidenceThresholds: {
    autoResolve: 250,
    manualReviewRecommended: 150,
    lowConfidence: 100
  },

  maxTotalScore: 500,

  autoResolveConfig: {
    minEvidenceSources: 1,
    preferredThreshold: 250,
    absoluteThreshold: 200,
    requiresHighStrengthProof: false
  },

  timeWindows: {
    beforeClass: 60,
    afterClass: 60,
    withinClassTime: 0
  },

  resolutionMessages: {
    autoResolved: {
      confident: 'This dispute has been automatically resolved based on strong corroborating evidence found in system records.',
      moderate: 'This dispute has been resolved based on available evidence from campus and system records.',
      low: 'This dispute has been flagged for review. Limited evidence found but resolving based on available data.'
    },
    manualReview: {
      insufficient: 'Insufficient evidence to auto-resolve. Manual review recommended.',
      conflicting: 'Conflicting evidence found. Manual teacher review recommended.',
      partial: 'Partial evidence found. Teacher should review before finalizing.'
    },
    failedAnalysis: 'Unable to automatically analyze this dispute. Please review manually.'
  },

  evidenceDisplayPriority: [
    'videoEvidence',
    'biometricProof',
    'entryExitRecords',
    'loginRecords',
    'timesheetRecords',
    'otherPeriodPresence',
    'locationProof',
    'deviceFingerprint',
    'onlineStatusProof'
  ],

  strengthColorMap: {
    Critical: { bg: 'bg-red-100', text: 'text-red-800' },
    'Very High': { bg: 'bg-green-100', text: 'text-green-800' },
    High: { bg: 'bg-blue-100', text: 'text-blue-800' },
    'Medium-High': { bg: 'bg-yellow-100', text: 'text-yellow-800' },
    Moderate: { bg: 'bg-amber-100', text: 'text-amber-800' },
    'Low-Moderate': { bg: 'bg-orange-100', text: 'text-orange-800' },
    Low: { bg: 'bg-red-50', text: 'text-red-600' }
  }
};

export const calculateEvidenceStrengthScore = (strength) => {
  const strengthScores = {
    'Critical': 1.0,
    'Very High': 0.95,
    'High': 0.85,
    'Medium-High': 0.75,
    'Moderate': 0.65,
    'Low-Moderate': 0.45,
    'Low': 0.25
  };
  return strengthScores[strength] || 0.5;
};

export const getRecommendedAction = (totalScore, maxScore, proofCount) => {
  if (totalScore >= EVIDENCE_CONFIG.autoResolveConfig.preferredThreshold && proofCount >= 2) {
    return {
      action: 'AUTO_RESOLVE_CONFIDENT',
      message: 'Strong evidence found. Can be auto-resolved.',
      confidence: 'High'
    };
  }

  if (totalScore >= EVIDENCE_CONFIG.autoResolveConfig.absoluteThreshold && proofCount >= 1) {
    return {
      action: 'AUTO_RESOLVE_ACCEPTABLE',
      message: 'Evidence supports resolution.',
      confidence: 'Moderate'
    };
  }

  if (totalScore >= EVIDENCE_CONFIG.confidenceThresholds.manualReviewRecommended) {
    return {
      action: 'MANUAL_REVIEW',
      message: 'Some evidence found. Manual review recommended.',
      confidence: 'Low'
    };
  }

  return {
    action: 'MANUAL_REVIEW_REQUIRED',
    message: 'Insufficient evidence. Manual review required.',
    confidence: 'Very Low'
  };
};

export const generateDetailedResolutionReason = (dispute, evidence, action) => {
  const proofTypes = evidence.proofSummary
    .filter(p => p.found)
    .map(p => p.type)
    .join(', ');
  
  const confidence = evidence.confidencePercentage;

  const reasons = {
    AUTO_RESOLVE_CONFIDENT: `Automatically resolved with high confidence (${confidence}% confidence score). Multiple corroborating sources confirm student presence: ${proofTypes}. Evidence strength supports automatic mark as present.`,
    
    AUTO_RESOLVE_ACCEPTABLE: `Resolved based on available evidence (${confidence}% confidence score). System records show: ${proofTypes}. Evidence indicates likely presence during class time.`,
    
    MANUAL_REVIEW: `Pending teacher review (${confidence}% confidence score). Partial evidence found: ${proofTypes}. Recommendation: Teacher should manually verify and make final decision.`,
    
    MANUAL_REVIEW_REQUIRED: `Requires manual review. Insufficient evidence found in system records. No corroborating proof of presence during the disputed class period. Teacher must make determination based on student statement and other factors.`
  };

  return reasons[action] || reasons.MANUAL_REVIEW_REQUIRED;
};
