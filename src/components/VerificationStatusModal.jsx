import React, { useState, useEffect } from 'react';
import { X, CheckCircle, XCircle, Smartphone, MapPin, Loader2, Shield, Fingerprint, Wifi, Signal } from 'lucide-react';

/**
 * VerificationStatusModal - A rich, animated modal for device and location verification
 * Provides detailed feedback with modern animations for both success and failure states
 * Shows only essential information - no sensitive details
 */
const VerificationStatusModal = ({
  isOpen,
  onClose,
  type, // 'device' or 'location'
  status, // 'pending' | 'scanning' | 'success' | 'failed'
  reason, // User-friendly reason for the result
  details, // Limited technical details (sanitized)
  onRetry,
  onSkip,
  canSkip
}) => {
  const [animationPhase, setAnimationPhase] = useState('idle');
  const [progress, setProgress] = useState(0);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShowDetails(false);
      if (status === 'scanning') {
        setAnimationPhase('scanning');
        setProgress(0);
        const interval = setInterval(() => {
          setProgress(prev => {
            if (prev >= 100) {
              clearInterval(interval);
              return 100;
            }
            return prev + Math.random() * 15;
          });
        }, 200);
        return () => clearInterval(interval);
      } else if (status === 'success') {
        setAnimationPhase('success');
        setProgress(100);
        setTimeout(() => setShowDetails(true), 500);
      } else if (status === 'failed') {
        setAnimationPhase('failed');
        setTimeout(() => setShowDetails(true), 300);
      }
    }
  }, [isOpen, status]);

  if (!isOpen) return null;

  const getIcon = () => {
    switch (status) {
      case 'scanning':
        return (
          <div className="relative">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin" />
              <Loader2 className="w-10 h-10 text-indigo-600 animate-pulse" />
            </div>
            <div className="absolute inset-0 w-20 h-20 rounded-full border-2 border-indigo-400 animate-ping opacity-25" />
          </div>
        );
      case 'success':
        return (
          <div className="relative">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-100 to-green-100 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-emerald-400 animate-pulse opacity-20" />
              <CheckCircle className="w-12 h-12 text-emerald-600" />
            </div>
            <div className="absolute inset-0 w-20 h-20">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="success-particle"
                  style={{
                    '--delay': `${i * 0.15}s`,
                    '--angle': `${i * 60}deg`
                  }}
                />
              ))}
            </div>
          </div>
        );
      case 'failed':
        return (
          <div className="relative">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-red-100 to-orange-100 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-red-400 animate-pulse opacity-20" />
              <XCircle className="w-12 h-12 text-red-600" />
            </div>
            <div className="absolute inset-0 w-20 h-20 rounded-full border-4 border-red-400 animate-error-pulse" />
          </div>
        );
      default:
        return (
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center">
            {type === 'device' ? (
              <Smartphone className="w-10 h-10 text-gray-400" />
            ) : (
              <MapPin className="w-10 h-10 text-gray-400" />
            )}
          </div>
        );
    }
  };

  const getTitle = () => {
    switch (status) {
      case 'scanning':
        return type === 'device' ? 'Verifying Device...' : 'Checking Location...';
      case 'success':
        return type === 'device' ? 'Device Verified' : 'Location Confirmed';
      case 'failed':
        return type === 'device' ? 'Device Verification Failed' : 'Location Verification Failed';
      default:
        return 'Verification Pending';
    }
  };

  const getSubtitle = () => {
    switch (status) {
      case 'scanning':
        return type === 'device' 
          ? 'Analyzing your device...' 
          : 'Acquiring GPS signal...';
      case 'success':
        return type === 'device'
          ? 'Your device is registered'
          : 'You are in the permitted area';
      case 'failed':
        return 'Please check the details below';
      default:
        return 'Waiting to start...';
    }
  };

  const getStatusColor = () => {
    switch (status) {
      case 'success':
        return 'from-emerald-500 to-green-600';
      case 'failed':
        return 'from-red-500 to-orange-600';
      case 'scanning':
        return 'from-indigo-500 to-purple-600';
      default:
        return 'from-gray-400 to-gray-500';
    }
  };

  // Sanitize details to show only safe, non-sensitive information
  const getSanitizedDetails = () => {
    if (!details) return [];
    
    const safeKeys = {
      'fingerprintMatch': 'Fingerprint',
      'registered': 'Registration',
      'withinRange': 'Position',
      'accuracy': 'GPS Quality',
      'distance': 'Distance'
    };
    
    return Object.entries(details)
      .filter(([key]) => safeKeys[key])
      .map(([key, value]) => ({
        label: safeKeys[key],
        value: value,
        isPositive: value === true || value === 'Matched' || value === 'Yes' || (typeof value === 'string' && value.includes('✓'))
      }))
      .filter(item => item.value !== undefined && item.value !== null);
  };

  const sanitizedDetails = getSanitizedDetails();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden animate-scale-in">
        {/* Gradient Header */}
        <div className={`h-28 bg-gradient-to-r ${getStatusColor()} flex items-center justify-center relative overflow-hidden`}>
          {/* Animated background */}
          <div className="absolute inset-0 opacity-10">
            <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIj48cGF0aCBkPSJNMzYgMzRjMC0yIDItNCAyLTRzMiAyIDIgNC0yIDQtMiA0LTItNC0yLTR6Ii8+PC9nPjwvZz48L3N2Zz4=')]" />
          </div>
          
          {/* Floating icons for scanning */}
          <div className="absolute inset-0 overflow-hidden opacity-20">
            {status === 'scanning' && [...Array(4)].map((_, i) => (
              <div
                key={i}
                className="floating-icon absolute"
                style={{
                  left: `${15 + i * 22}%`,
                  top: `${20 + (i % 2) * 30}%`,
                  animationDelay: `${i * 0.4}s`
                }}
              >
                {type === 'device' ? (
                  <Smartphone className="w-5 h-5 text-white" />
                ) : (
                  <MapPin className="w-5 h-5 text-white" />
                )}
              </div>
            ))}
          </div>

          {/* Icon */}
          <div className="relative z-10 transform scale-125">
            {getIcon()}
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {/* Title */}
          <div className="text-center mb-4">
            <h2 className={`text-xl font-bold ${
              status === 'success' ? 'text-emerald-600' :
              status === 'failed' ? 'text-red-600' :
              'text-gray-800'
            }`}>
              {getTitle()}
            </h2>
            <p className="text-sm text-gray-500 mt-1">{getSubtitle()}</p>
          </div>

          {/* Progress bar for scanning */}
          {status === 'scanning' && (
            <div className="mb-5">
              <div className="flex justify-between text-xs text-gray-500 mb-1">
                <span>Processing...</span>
                <span>{Math.min(Math.round(progress), 100)}%</span>
              </div>
              <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full"
                  style={{ width: `${Math.min(progress, 100)}%`, transition: 'width 0.3s ease' }}
                />
              </div>
            </div>
          )}

          {/* Simple Status Badges */}
          <div className="flex justify-center gap-2 mb-5">
            {type === 'device' ? (
              <>
                <div className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full ${
                  status === 'success' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                }`}>
                  <Shield className="w-3 h-3" />
                  <span>Secure</span>
                </div>
                <div className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full ${
                  details?.fingerprintMatch ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                }`}>
                  <Fingerprint className="w-3 h-3" />
                  <span>Verified</span>
                </div>
              </>
            ) : (
              <>
                <div className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full ${
                  status === 'success' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                }`}>
                  <Signal className="w-3 h-3" />
                  <span>GPS</span>
                </div>
                <div className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full ${
                  details?.withinRange ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                }`}>
                  <MapPin className="w-3 h-3" />
                  <span>{details?.withinRange ? 'In Range' : 'Checking...'}</span>
                </div>
              </>
            )}
          </div>

          {/* Reason Message */}
          {reason && (
            <div className={`mb-5 p-3 rounded-lg border ${
              status === 'success' 
                ? 'bg-emerald-50 border-emerald-200' 
                : 'bg-red-50 border-red-200'
            }`}>
              <div className="flex items-start gap-2">
                {status === 'success' ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
                )}
                <p className={`text-sm ${
                  status === 'success' ? 'text-emerald-700' : 'text-red-700'
                }`}>
                  {reason}
                </p>
              </div>
            </div>
          )}

          {/* Sanitized Technical Details */}
          {showDetails && sanitizedDetails.length > 0 && (
            <div className="mb-5 p-3 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-xs font-medium text-gray-500 mb-2">Technical Details</p>
              <div className="space-y-1.5">
                {sanitizedDetails.map((detail, index) => (
                  <div key={index} className="flex items-center justify-between text-xs">
                    <span className="text-gray-600">{detail.label}:</span>
                    <span className={`font-medium ${
                      detail.isPositive ? 'text-emerald-600' : 'text-gray-700'
                    }`}>
                      {typeof detail.value === 'boolean' 
                        ? (detail.value ? '✓ Yes' : '✗ No')
                        : detail.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            {status === 'failed' && onRetry && (
              <button
                onClick={onRetry}
                className="flex-1 px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-medium rounded-xl hover:from-indigo-600 hover:to-purple-700 transition-all"
              >
                <div className="flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4" />
                  Retry
                </div>
              </button>
            )}
            
            {status === 'failed' && canSkip && onSkip && (
              <button
                onClick={onSkip}
                className="flex-1 px-4 py-2.5 bg-gray-100 text-gray-700 font-medium rounded-xl hover:bg-gray-200 transition-all"
              >
                Skip
              </button>
            )}
            
            {status === 'success' && (
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 text-white font-medium rounded-xl hover:from-emerald-600 hover:to-green-700 transition-all"
              >
                Continue
              </button>
            )}
            
            {(status === 'scanning' || (status === 'pending')) && (
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2.5 bg-gray-100 text-gray-600 font-medium rounded-xl hover:bg-gray-200 transition-all"
              >
                {status === 'scanning' ? 'Cancel' : 'Close'}
              </button>
            )}
          </div>
        </div>

        {/* Bottom indicator */}
        <div className={`h-1 ${
          status === 'success' ? 'bg-emerald-500' :
          status === 'failed' ? 'bg-red-500' :
          'bg-indigo-500'
        }`} />
      </div>
    </div>
  );
};

export default VerificationStatusModal;
