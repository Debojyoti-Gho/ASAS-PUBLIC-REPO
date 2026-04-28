import React, { useState, useEffect, useRef } from 'react';
import { Clock, AlertTriangle, LogOut } from 'lucide-react';
import { sessionManager } from '../sessionManagementService';

const SessionTimer = ({ onLogoutClick, showLogoutButton = true }) => {
  const [sessionDuration, setSessionDuration] = useState(0);
  const [timeUntilTimeout, setTimeUntilTimeout] = useState(0);
  const [showWarning, setShowWarning] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const timerRef = useRef(null);
  const warningUnsubRef = useRef(null);

  useEffect(() => {
    // Update session duration and timeout every second
    timerRef.current = setInterval(() => {
      const sessionInfo = sessionManager.getSessionInfo();
      setSessionDuration(sessionInfo.sessionDuration);
      setTimeUntilTimeout(sessionInfo.timeUntilTimeout);
    }, 1000);

    // Setup inactivity warning callback
    warningUnsubRef.current = sessionManager.setInactivityWarningCallback((show, seconds) => {
      setShowWarning(show);
      setSecondsRemaining(seconds);
    });

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (warningUnsubRef.current) warningUnsubRef.current();
    };
  }, []);

  const formatTime = (seconds) => {
    if (seconds === Infinity || seconds > 86400) return 'Unlimited';
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    }
    return `${minutes}m ${secs}s`;
  };

  const getTimeoutBarColor = () => {
    if (timeUntilTimeout === Infinity) return 'bg-green-500';
    const percentage = (timeUntilTimeout / (15 * 60 * 1000)) * 100;
    if (percentage > 50) return 'bg-green-500';
    if (percentage > 25) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  const getTimeoutTextColor = () => {
    if (timeUntilTimeout === Infinity) return 'text-green-600';
    const percentage = (timeUntilTimeout / (15 * 60 * 1000)) * 100;
    if (percentage > 50) return 'text-green-600';
    if (percentage > 25) return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <div className="session-timer-container">
      {/* Main Timer Display */}
      <div className="flex items-center gap-3 px-4 py-2 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-lg border border-indigo-200">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-indigo-600" />
          <div className="text-sm">
            <p className="text-xs text-gray-600 font-medium">Session Active</p>
            <p className="text-sm font-semibold text-indigo-700">{formatTime(sessionDuration)}</p>
          </div>
        </div>

        {/* Timeout indicator */}
        <div className="flex flex-col gap-1 flex-1 min-w-[120px]">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold ${getTimeoutTextColor()}`}>
              Timeout in: {formatTime(Math.ceil(timeUntilTimeout / 1000))}
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
            <div
              className={`h-full ${getTimeoutBarColor()} transition-all duration-300`}
              style={{
                width: `${timeUntilTimeout === Infinity ? 100 : Math.min(100, (timeUntilTimeout / (15 * 60 * 1000)) * 100)}%`
              }}
            />
          </div>
        </div>

        {/* Logout Button */}
        {showLogoutButton && (
          <button
            onClick={onLogoutClick}
            className="ml-2 p-2 hover:bg-indigo-100 rounded-lg transition-colors duration-200"
            title="Logout"
          >
            <LogOut className="h-4 w-4 text-indigo-600 hover:text-indigo-800" />
          </button>
        )}
      </div>

      {/* Inactivity Warning Modal */}
      {showWarning && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fadeIn" data-no-activity="true">
          <div className="bg-white rounded-lg shadow-2xl p-6 max-w-md mx-4 animate-scaleIn" data-no-activity="true">
            <div className="flex items-center gap-3 mb-4">
              <AlertTriangle className="h-6 w-6 text-red-500 animate-pulse" />
              <h3 className="text-lg font-bold text-gray-900">Session Expiring Soon</h3>
            </div>

            <p className="text-gray-700 mb-4">
              Your session will expire due to inactivity in{' '}
              <span className="font-bold text-red-600 text-lg">{secondsRemaining}</span> seconds.
            </p>

            <p className="text-sm text-gray-600 mb-6">
              Click anywhere on the page or interact with the application to extend your session.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowWarning(false);
                  sessionManager.recordActivity('USER_INTERACTION');
                }}
                className="flex-1 px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold rounded-lg transition-colors duration-200"
              >
                Continue Session
              </button>
              <button
                onClick={onLogoutClick}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors duration-200"
              >
                Logout Now
              </button>
            </div>
          </div>

          <style>{`
            @keyframes fadeIn {
              from { opacity: 0; }
              to { opacity: 1; }
            }
            @keyframes scaleIn {
              from {
                opacity: 0;
                transform: scale(0.95);
              }
              to {
                opacity: 1;
                transform: scale(1);
              }
            }
            .animate-fadeIn {
              animation: fadeIn 0.3s ease-out;
            }
            .animate-scaleIn {
              animation: scaleIn 0.3s cubic-bezier(0.16, 1, 0.3, 1);
            }
          `}</style>
        </div>
      )}

      <style>{`
        .session-timer-container {
          position: relative;
        }
      `}</style>
    </div>
  );
};

export default SessionTimer;
