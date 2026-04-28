import React, { useState, useEffect } from 'react';
import {
  Smartphone, CheckCircle, AlertCircle, Loader, ArrowLeft,
  Shield, Fingerprint, Lock, Clock
} from 'lucide-react';
import { generateDeviceFingerprint } from './deviceFingerprint';
import { verifyDeviceRegistrationToken, registerSecondDevice } from './authService';

const DeviceRegistrationPage = ({ setView }) => {
  const [step, setStep] = useState(0); // 0: loading, 1: verifying token, 2: generating device, 3: registering, 4: success, 5: error
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [token, setToken] = useState('');
  const [teacherUid, setTeacherUid] = useState('');

  useEffect(() => {
    // Get token from URL
    const urlParams = new URLSearchParams(window.location.search);
    const tokenParam = urlParams.get('token');

    if (!tokenParam) {
      setError('Invalid registration link. No token provided.');
      setStep(5);
      return;
    }

    setToken(tokenParam);
    setStep(1);
  }, []);

  useEffect(() => {
    if (step === 1 && token) {
      verifyToken();
    } else if (step === 2) {
      generateDevice();
    } else if (step === 3 && deviceId && teacherUid) {
      registerDevice();
    }
  }, [step, token, deviceId, teacherUid]);

  const verifyToken = async () => {
    try {
      setProgress(25);
      const result = await verifyDeviceRegistrationToken(token);

      if (!result.success) {
        setError(result.message);
        setStep(5);
        return;
      }

      setTeacherUid(result.teacherUid);
      setProgress(50);
      setStep(2);
    } catch (err) {
      console.error('Token verification error:', err);
      setError('Failed to verify registration token.');
      setStep(5);
    }
  };

  const generateDevice = async () => {
    try {
      setProgress(75);
      const fingerprint = await generateDeviceFingerprint();
      setDeviceId(fingerprint);
      setProgress(90);
      setStep(3);
    } catch (err) {
      console.error('Device generation error:', err);
      setError('Failed to generate device fingerprint.');
      setStep(5);
    }
  };

  const registerDevice = async () => {
    try {
      console.log('Registering device:', { teacherUid, deviceId });
      const result = await registerSecondDevice(teacherUid, deviceId);
      console.log('Registration result:', result);

      if (!result.success) {
        setError(result.message);
        setStep(5);
        return;
      }

      setProgress(100);
      setStep(4);

      // Store device ID in localStorage (more persistent on mobile)
      localStorage.setItem('teacherDeviceId', deviceId);
      sessionStorage.setItem('teacherDeviceId', deviceId);

      // Also try to store in cookies as backup for mobile browsers
      document.cookie = `teacherDeviceId=${deviceId}; path=/; max-age=31536000; SameSite=Strict`;

      console.log('Device ID stored in storage:', deviceId);

      // Auto-redirect after success
      setTimeout(() => {
        setView('login');
      }, 3000);
    } catch (err) {
      console.error('Device registration error:', err);
      setError('Failed to register device.');
      setStep(5);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <div className="space-y-6">
            <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto animate-pulse">
              <Loader size={32} className="text-indigo-600 animate-spin" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-2">Loading...</h2>
              <p className="text-sm text-gray-500">Initializing device registration</p>
            </div>
          </div>
        );

      case 1:
        return (
          <div className="space-y-6">
            <div className="relative w-20 h-20 mx-auto">
              <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center animate-spin">
                <Shield size={32} className="text-blue-600" />
              </div>
              <div className="absolute inset-0 w-20 h-20 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-2">Verifying Link</h2>
              <p className="text-sm text-gray-500">Checking registration token validity...</p>
              <div className="mt-4 bg-gray-200 rounded-full h-2">
                <div className="bg-blue-500 h-2 rounded-full transition-all duration-500" style={{ width: `${progress}%` }}></div>
              </div>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="relative w-20 h-20 mx-auto">
              <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center animate-pulse">
                <Fingerprint size={32} className="text-purple-600" />
              </div>
              <div className="absolute inset-0 w-20 h-20 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-2">Generating Device ID</h2>
              <p className="text-sm text-gray-500">Creating unique device fingerprint...</p>
              <div className="mt-4 bg-gray-200 rounded-full h-2">
                <div className="bg-purple-500 h-2 rounded-full transition-all duration-500" style={{ width: `${progress}%` }}></div>
              </div>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div className="relative w-20 h-20 mx-auto">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center animate-pulse">
                <Lock size={32} className="text-green-600" />
              </div>
              <div className="absolute inset-0 w-20 h-20 border-4 border-green-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-2">Registering Device</h2>
              <p className="text-sm text-gray-500">Saving device to your account...</p>
              <div className="mt-4 bg-gray-200 rounded-full h-2">
                <div className="bg-green-500 h-2 rounded-full transition-all duration-500" style={{ width: `${progress}%` }}></div>
              </div>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle size={32} className="text-emerald-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-2">Device Registered!</h2>
              <p className="text-sm text-gray-500 mb-4">Your second device has been successfully registered.</p>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                <div className="flex items-center mb-2">
                  <CheckCircle size={16} className="text-emerald-600 mr-2" />
                  <span className="text-sm font-semibold text-emerald-800">Registration Complete</span>
                </div>
                <p className="text-xs text-emerald-600">
                  Device ID: <span className="font-mono">{deviceId.slice(0, 8)}...{deviceId.slice(-4)}</span>
                </p>
                <p className="text-xs text-emerald-600 mt-1">
                  You can now use this device to access your teacher dashboard.
                </p>
              </div>
              <p className="text-xs text-gray-400 mt-4">Redirecting to login in 3 seconds...</p>
            </div>
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto">
              <AlertCircle size={32} className="text-red-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-2">Registration Failed</h2>
              <p className="text-sm text-gray-500 mb-4">{error}</p>
              <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                <div className="flex items-center">
                  <AlertCircle size={16} className="text-red-600 mr-2" />
                  <span className="text-sm font-medium text-red-800">Error Details</span>
                </div>
                <p className="text-xs text-red-600 mt-2">{error}</p>
              </div>
            </div>
            <button
              onClick={() => setView('login')}
              className="w-full py-3 px-6 rounded-xl font-semibold text-white bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 transition-all duration-300 shadow-lg hover:shadow-xl active:scale-95"
            >
              Back to Login
            </button>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex items-center justify-center p-6">
      <div className="glass-card w-full max-w-md rounded-[3rem] overflow-hidden h-[600px] flex flex-col relative transition-all duration-500">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 pt-10 text-white rounded-b-[2.5rem] shadow-2xl z-10 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
          <div className="relative z-10 flex items-center justify-between mb-6">
            <button
              onClick={() => setView('login')}
              className="p-2 hover:bg-white/20 rounded-xl backdrop-blur-md transition-all active:scale-95"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="text-center">
              <span className="text-[10px] font-bold tracking-[0.2em] uppercase opacity-70 mb-1 block">Device Registration</span>
              <h1 className="text-xl font-bold tracking-tight">Add Second Device</h1>
            </div>
            <div className="w-9"></div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 p-8 overflow-y-auto no-scrollbar">
          <div className="text-center slide-enter">
            {renderStep()}
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 pt-2 bg-gradient-to-t from-white via-white to-white/0">
          <div className="text-center">
            <div className="flex items-center justify-center space-x-2 text-xs text-gray-400">
              <Shield size={12} />
              <span>Secure Device Registration</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeviceRegistrationPage;