import React, { useState } from 'react';
import { AlertTriangle, Smartphone, Clock, X } from 'lucide-react';

const SessionConflictModal = ({
  isOpen,
  onCloseOther,
  onContinueHere,
  onCloseAll,
  conflictInfo,
  isLoading = false
}) => {
  const [selectedAction, setSelectedAction] = useState(null);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[9999] animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md mx-4 overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="bg-gradient-to-r from-red-500 to-orange-500 px-6 py-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-6 w-6 text-white animate-bounce" />
            <h2 className="text-lg font-bold text-white">Duplicate Session Detected</h2>
          </div>
        </div>

        {/* Content */}
        <div className="px-6 py-6 space-y-4">
          <p className="text-gray-700 font-medium">
            Your account is logged in on another device.
          </p>

          {conflictInfo && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-3">
                <Smartphone className="h-5 w-5 text-amber-600" />
                <div className="flex-1">
                  <p className="text-xs text-gray-600">Other Session</p>
                  <p className="text-sm font-semibold text-gray-800">
                    {conflictInfo.deviceId || 'Unknown Device'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Clock className="h-5 w-5 text-amber-600" />
                <div className="flex-1">
                  <p className="text-xs text-gray-600">Active Since</p>
                  <p className="text-sm font-semibold text-gray-800">
                    {conflictInfo.startTime
                      ? new Date(conflictInfo.startTime).toLocaleString()
                      : 'Unknown'}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-xs text-red-700 font-medium">
              ⚠️ For security reasons, only one session per account is allowed at a time.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="bg-gray-50 px-6 py-4 space-y-3 border-t border-gray-200">
          <button
            onClick={() => {
              setSelectedAction('closeOther');
              onCloseOther();
            }}
            disabled={isLoading}
            className="w-full px-4 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors duration-200 flex items-center justify-center gap-2"
          >
            {selectedAction === 'closeOther' && isLoading ? (
              <>
                <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Closing...
              </>
            ) : (
              <>
                <X className="h-4 w-4" />
                Close Other Session
              </>
            )}
          </button>

          <button
            onClick={() => {
              setSelectedAction('continueHere');
              onContinueHere();
            }}
            disabled={isLoading}
            className="w-full px-4 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors duration-200 flex items-center justify-center gap-2"
          >
            {selectedAction === 'continueHere' && isLoading ? (
              <>
                <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Continuing...
              </>
            ) : (
              <>
                <Smartphone className="h-4 w-4" />
                Continue Here
              </>
            )}
          </button>

          <button
            onClick={() => {
              setSelectedAction('closeAll');
              onCloseAll();
            }}
            disabled={isLoading}
            className="w-full px-4 py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors duration-200 flex items-center justify-center gap-2"
          >
            {selectedAction === 'closeAll' && isLoading ? (
              <>
                <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Closing All...
              </>
            ) : (
              <>
                <X className="h-4 w-4" />
                Close All Sessions
              </>
            )}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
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
  );
};

export default SessionConflictModal;
