import React, { useState, useEffect } from 'react';
import { Fingerprint, CheckCircle, AlertCircle, Loader2, ShieldCheck, ArrowLeft } from 'lucide-react';
import { registerFingerprint, isFingerprintAvailable } from '../fingerprintAuth';
import { verifyFingerprintRegistrationToken } from '../authService';

const StudentFingerprintRegistration = ({ token, onComplete, onCancel }) => {
  const [status, setStatus] = useState('verifying'); // 'verifying', 'ready', 'registering', 'success', 'error'
  const [message, setMessage] = useState('Verifying your registration link...');
  const [studentUid, setStudentUid] = useState(null);
  const [isAvailable, setIsAvailable] = useState(false);

  useEffect(() => {
    const init = async () => {
      // 1. Check if biometrics are available on this device
      const available = await isFingerprintAvailable();
      setIsAvailable(available);

      if (!available) {
        setStatus('error');
        setMessage('Biometric authentication is not supported or enabled on this device or browser. Please use a device with a fingerprint sensor and a modern browser (Chrome, Edge, Safari).');
        return;
      }

      // 2. Verify the token
      if (!token) {
        setStatus('error');
        setMessage('Invalid or missing registration link.');
        return;
      }

      const result = await verifyFingerprintRegistrationToken(token);
      if (result.success) {
        setStudentUid(result.studentUid);
        setStatus('ready');
        setMessage('Your link is verified. You can now register your fingerprint.');
      } else {
        setStatus('error');
        setMessage(result.message || 'Failed to verify registration link. It may have expired.');
      }
    };

    init();
  }, [token]);

  const handleRegister = async () => {
    try {
      setStatus('registering');
      setMessage('Please follow your device\'s prompts to scan your fingerprint.');

      // We don't have the student's email/name easily here unless we fetch them
      // But for registration, it's just used for the prompt
      const credentialData = await registerFingerprint(studentUid, 'Student Biometrics', 'Student');
      
      if (credentialData) {
        setStatus('success');
        setMessage('Fingerprint registered successfully! Your biometric data is now securely linked to your profile.');
        
        // Pass the credential data back to the parent to save it to Firebase
        if (onComplete) {
          onComplete(studentUid, credentialData);
        }
      }
    } catch (error) {
      console.error('Registration error:', error);
      setStatus('error');
      setMessage(error.message || 'Fingerprint registration failed. Please try again.');
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-0 sm:p-6 max-w-md mx-auto w-full">
      <div className="w-full h-full sm:h-auto bg-white sm:rounded-3xl shadow-none sm:shadow-2xl p-8 border-0 sm:border border-gray-100 flex flex-col justify-center">
        {/* Header */}
        <div className="flex flex-col items-center mb-8">
          <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-4 ${
            status === 'success' ? 'bg-green-100 text-green-600' :
            status === 'error' ? 'bg-red-100 text-red-600' :
            'bg-indigo-100 text-indigo-600'
          }`}>
            {status === 'success' ? <CheckCircle size={40} /> :
             status === 'error' ? <AlertCircle size={40} /> :
             status === 'registering' ? <Loader2 size={40} className="animate-spin" /> :
             <Fingerprint size={40} />}
          </div>
          <h2 className="text-2xl font-bold text-gray-800 text-center">
            {status === 'success' ? 'Registration Complete' :
             status === 'error' ? 'Registration Failed' :
             status === 'verifying' ? 'Verifying Link' :
             status === 'registering' ? 'Scanning Fingerprint' :
             'Secure Fingerprint Setup'}
          </h2>
        </div>

        {/* Content */}
        <div className="mb-8 text-center">
          <p className={`text-base ${status === 'error' ? 'text-red-600' : 'text-gray-600'}`}>
            {message}
          </p>

          {status === 'ready' && (
            <div className="mt-6 p-4 bg-blue-50 rounded-2xl border border-blue-100 text-left">
              <div className="flex items-start mb-2">
                <ShieldCheck className="text-blue-600 mr-2 mt-0.5" size={18} />
                <span className="text-sm font-semibold text-blue-800">Security Note</span>
              </div>
              <p className="text-xs text-blue-700 leading-relaxed">
                Your biometric data never leaves this device. We only store a secure cryptographic key (Public Key) to verify your identity during future logins.
              </p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-3">
          {status === 'ready' && (
            <button
              onClick={handleRegister}
              className="w-full py-4 px-6 rounded-2xl font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1 active:scale-95 flex items-center justify-center"
            >
              <Fingerprint size={20} className="mr-2" />
              Register Fingerprint
            </button>
          )}

          {(status === 'error' || status === 'ready') && (
            <button
              onClick={onCancel}
              className="w-full py-3 px-6 rounded-2xl font-semibold text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-all flex items-center justify-center"
            >
              {status === 'error' ? 'Close' : 'Cancel'}
            </button>
          )}

          {status === 'success' && (
            <button
              onClick={onCancel}
              className="w-full py-4 px-6 rounded-2xl font-bold text-white bg-green-600 hover:bg-green-700 shadow-lg transition-all flex items-center justify-center"
            >
              Back to Login
            </button>
          )}
        </div>
      </div>

      <div className="mt-8 flex items-center text-gray-400 text-sm">
        <ShieldCheck size={14} className="mr-1" />
        <span>Secured by ASAS Biometric Shield</span>
      </div>
    </div>
  );
};

export default StudentFingerprintRegistration;
