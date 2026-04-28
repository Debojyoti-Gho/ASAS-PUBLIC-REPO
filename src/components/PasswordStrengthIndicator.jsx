import React, { useMemo } from 'react';
import { Shield, Check, X } from 'lucide-react';
import { evaluatePasswordStrength, getStrengthProgress, getStrengthColorClasses } from '../passwordStrength';

const PasswordStrengthIndicator = ({ password, showFeedback = true, compact = false }) => {
  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const progress = getStrengthProgress(strength.score);
  const colors = getStrengthColorClasses(strength.level);

  if (compact) {
    return (
      <div className="flex items-center space-x-2">
        <div className={`w-2 h-2 rounded-full ${colors.progress}`}></div>
        <span className={`text-xs font-medium ${colors.text}`}>{strength.label}</span>
      </div>
    );
  }

  return (
    <div className={`p-4 rounded-xl border transition-all duration-300 ${colors.bg} ${colors.border}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <Shield size={16} className={colors.text} />
          <span className={`text-sm font-bold uppercase tracking-wider ${colors.text}`}>
            Password Strength
          </span>
        </div>
        <span className={`text-sm font-bold ${colors.text}`}>{strength.label}</span>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-gray-200 rounded-full h-2 mb-4 overflow-hidden">
        <div
          className={`h-full ${colors.progress} rounded-full transition-all duration-500 ease-out`}
          style={{ width: `${progress}%` }}
        ></div>
      </div>

      {/* Requirements Checklist */}
      {showFeedback && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
            Requirements
          </div>
          {Object.entries(strength.checks).map(([key, passed]) => {
            const labels = {
              length: 'At least 8 characters',
              uppercase: 'Uppercase letter (A-Z)',
              lowercase: 'Lowercase letter (a-z)',
              numbers: 'Number (0-9)',
              specialChars: 'Special character (!@#$%^&*)',
              noCommonPatterns: 'Not a common password'
            };

            return (
              <div key={key} className="flex items-center space-x-2 text-xs">
                {passed ? (
                  <Check size={12} className="text-green-600 flex-shrink-0" />
                ) : (
                  <X size={12} className="text-red-500 flex-shrink-0" />
                )}
                <span className={passed ? 'text-green-700' : 'text-red-600'}>
                  {labels[key]}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Feedback Messages */}
      {showFeedback && strength.feedback.length > 0 && (
        <div className="mt-4 p-3 bg-white/50 rounded-lg border border-gray-200">
          <div className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
            Suggestions
          </div>
          <ul className="text-xs text-gray-700 space-y-1">
            {strength.feedback.slice(0, 3).map((item, index) => (
              <li key={index} className="flex items-start space-x-2">
                <span className="text-gray-400 mt-0.5">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default PasswordStrengthIndicator;