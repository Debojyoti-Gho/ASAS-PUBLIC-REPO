// Professional password strength evaluation utility
export const evaluatePasswordStrength = (password) => {
  if (!password) {
    return {
      score: 0,
      level: 'empty',
      label: 'No password',
      color: 'gray',
      feedback: [],
      checks: {
        length: false,
        uppercase: false,
        lowercase: false,
        numbers: false,
        specialChars: false,
        noCommonPatterns: false
      }
    };
  }

  const checks = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    numbers: /\d/.test(password),
    specialChars: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password),
    noCommonPatterns: !/(123456|password|qwerty|abc123|admin|letmein|welcome|monkey|dragon|passw0rd)/i.test(password)
  };

  // Calculate score based on checks (0-5 scale)
  let score = 0;
  if (checks.length) score += 1;
  if (checks.uppercase) score += 1;
  if (checks.lowercase) score += 1;
  if (checks.numbers) score += 1;
  if (checks.specialChars) score += 1;
  if (checks.noCommonPatterns) score += 0.5; // Bonus for avoiding common patterns

  // Determine level and color
  let level, label, color;
  if (score < 2) {
    level = 'weak';
    label = 'Weak';
    color = 'red';
  } else if (score < 3.5) {
    level = 'fair';
    label = 'Fair';
    color = 'yellow';
  } else if (score < 4.5) {
    level = 'good';
    label = 'Good';
    color = 'blue';
  } else {
    level = 'strong';
    label = 'Strong';
    color = 'green';
  }

  // Generate feedback
  const feedback = [];
  if (!checks.length) {
    feedback.push('Use at least 8 characters');
  }
  if (!checks.uppercase) {
    feedback.push('Add uppercase letters (A-Z)');
  }
  if (!checks.lowercase) {
    feedback.push('Add lowercase letters (a-z)');
  }
  if (!checks.numbers) {
    feedback.push('Include numbers (0-9)');
  }
  if (!checks.specialChars) {
    feedback.push('Add special characters (!@#$%^&*)');
  }
  if (!checks.noCommonPatterns) {
    feedback.push('Avoid common passwords like "password123"');
  }

  return {
    score,
    level,
    label,
    color,
    feedback,
    checks
  };
};

// Get progress bar width based on score
export const getStrengthProgress = (score) => {
  return Math.min((score / 5) * 100, 100);
};

// Get color classes for UI
export const getStrengthColorClasses = (level) => {
  const colors = {
    empty: {
      bg: 'bg-gray-200',
      text: 'text-gray-500',
      border: 'border-gray-200',
      progress: 'bg-gray-300'
    },
    weak: {
      bg: 'bg-red-50',
      text: 'text-red-700',
      border: 'border-red-200',
      progress: 'bg-red-500'
    },
    fair: {
      bg: 'bg-yellow-50',
      text: 'text-yellow-700',
      border: 'border-yellow-200',
      progress: 'bg-yellow-500'
    },
    good: {
      bg: 'bg-blue-50',
      text: 'text-blue-700',
      border: 'border-blue-200',
      progress: 'bg-blue-500'
    },
    strong: {
      bg: 'bg-green-50',
      text: 'text-green-700',
      border: 'border-green-200',
      progress: 'bg-green-500'
    }
  };
  return colors[level] || colors.empty;
};