import React, { useEffect, useState } from 'react';
import { Clock, LogOut } from 'lucide-react';

const InactivityWarningModal = ({ showWarning, secondsRemaining, onContinueSession }) => {
  const [displaySeconds, setDisplaySeconds] = useState(secondsRemaining || 0);

  useEffect(() => {
    // When warning is shown, start with the seconds remaining from prop
    if (showWarning && secondsRemaining) {
      setDisplaySeconds(secondsRemaining);
    }
  }, [showWarning, secondsRemaining]);

  // Countdown timer - decrements every second
  useEffect(() => {
    if (!showWarning || displaySeconds <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setDisplaySeconds(prev => {
        const newSeconds = prev - 1;
        return newSeconds > 0 ? newSeconds : 0;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [showWarning, displaySeconds]);

  if (!showWarning) {
    return null;
  }

  const minutes = Math.floor(displaySeconds / 60);
  const seconds = displaySeconds % 60;
  const percentage = (displaySeconds / 120) * 100;

  return (
    <div 
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 cursor-pointer" 
      onClick={onContinueSession}
    >
      <div className="bg-white rounded-xl shadow-2xl p-8 max-w-md w-full mx-4">
        <div className="flex justify-center mb-6">
          <div className="relative w-24 h-24">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="#e5e7eb"
                strokeWidth="3"
              />
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="#ef4444"
                strokeWidth="3"
                strokeDasharray={`${2.827 * percentage} ${282.7}`}
                strokeLinecap="round"
                className="transition-all duration-1000"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <Clock className="w-10 h-10 text-red-500 animate-pulse" />
            </div>
          </div>
        </div>

        <h2 className="text-2xl font-bold text-center text-gray-900 mb-2">
          Session Ending Soon
        </h2>

        <p className="text-center text-gray-600 mb-6">
          Due to inactivity, your session will expire in:
        </p>

        <div className="bg-gradient-to-r from-red-50 to-orange-50 rounded-lg p-6 mb-6 border-2 border-red-200">
          <div className="text-5xl font-bold text-center text-red-600 tabular-nums">
            {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
          </div>
          <p className="text-center text-gray-600 text-sm mt-2">
            minutes remaining
          </p>
        </div>

        <p className="text-center text-sm text-gray-500 mb-6">
          Click below to continue your session and reset the timer.
        </p>

        <button
          onClick={onContinueSession}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors duration-200 flex items-center justify-center gap-2"
        >
          <Clock className="w-5 h-5" />
          Continue Session
        </button>

        <p className="text-center text-xs text-gray-400 mt-4">
          You will be automatically logged out when the timer reaches zero.
        </p>
      </div>
    </div>
  );
};

export default InactivityWarningModal;
