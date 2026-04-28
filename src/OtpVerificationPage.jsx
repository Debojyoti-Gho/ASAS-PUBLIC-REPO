import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { verifyOTP, completeLogin, loginWithEmailPassword, checkDeviceFingerprintByEmail } from './authService';
import { isFingerprintAvailable, verifyFingerprint } from './fingerprintAuth';

const OtpVerificationPage = () => {
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [fingerprintAvailable, setFingerprintAvailable] = useState(false);
  const [fingerprintLoading, setFingerprintLoading] = useState(false);
  const [credentialIds, setCredentialIds] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    let interval;
    if (resendCooldown > 0) {
      interval = setInterval(() => {
        setResendCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendCooldown]);

  useEffect(() => {
    const checkFingerprintAvailability = async () => {
      try {
        // Get email from localStorage
        const email = localStorage.getItem('teacherEmail');
        if (!email) return;

        // Check if fingerprint is available on device
        const deviceAvailable = await isFingerprintAvailable();
        if (!deviceAvailable) return;

        // Check if teacher has fingerprint registered for this device
        const fingerprintResult = await checkDeviceFingerprintByEmail(email);
        if (fingerprintResult.success && fingerprintResult.hasFingerprint) {
          setFingerprintAvailable(true);
          setCredentialIds(fingerprintResult.credentialIds);
        }
      } catch (error) {
        console.error('Error checking fingerprint availability:', error);
      }
    };

    checkFingerprintAvailability();
  }, []);

  const handleOtpChange = (index, value) => {
    if (value.length > 1) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto-focus next input
    if (value && index < 5) {
      document.getElementById(`otp-${index + 1}`).focus();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const enteredOtp = otp.join('');
    if (enteredOtp.length !== 6) {
      setError('Please enter a 6-digit OTP');
      return;
    }

    setLoading(true);
    setError('');

    // Get email from localStorage or auth state
    const email = localStorage.getItem('teacherEmail') || 'teacher@example.com'; // Adjust as needed

    const result = await verifyOTP(email, enteredOtp);
    if (result.success) {
      const completeResult = await completeLogin();
      if (completeResult.success) {
        navigate('/dashboard');
      } else {
        setError(completeResult.message);
      }
    } else {
      setError(result.message);
    }
    setLoading(false);
  };

  const handleResendOtp = async () => {
    setResendLoading(true);
    setError('');

    const email = localStorage.getItem('teacherEmail') || 'teacher@example.com'; // Adjust as needed
    const password = localStorage.getItem('teacherPassword'); // Store temporarily

    if (email && password) {
      const result = await loginWithEmailPassword(email, password);
      if (result.success) {
        setResendCooldown(60); // 60 seconds cooldown
      } else {
        setError('Failed to resend OTP');
      }
    } else {
      setError('Unable to resend OTP. Please login again.');
    }
    setResendLoading(false);
  };

  const handleFingerprintLogin = async () => {
    setFingerprintLoading(true);
    setError('');

    try {
      // Verify fingerprint
      const fingerprintResult = await verifyFingerprint(credentialIds);

      if (fingerprintResult) {
        // Fingerprint verified, complete login
        const completeResult = await completeLogin();
        if (completeResult.success) {
          navigate('/dashboard');
        } else {
          setError(completeResult.message);
        }
      } else {
        setError('Fingerprint verification failed');
      }
    } catch (error) {
      setError(error.message || 'Fingerprint verification failed');
    }

    setFingerprintLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Verify OTP
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            Enter the 6-digit code sent to your email
          </p>
        </div>
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="flex justify-center space-x-2">
            {otp.map((digit, index) => (
              <input
                key={index}
                id={`otp-${index}`}
                type="tel"
                maxLength="1"
                className="w-12 h-12 text-center text-xl font-semibold border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={digit}
                onChange={(e) => handleOtpChange(index, e.target.value.replace(/[^0-9]/g, ''))}
              />
            ))}
          </div>

          {error && (
            <div className="text-red-600 text-sm text-center">
              {error}
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify OTP'}
            </button>
          </div>

          {fingerprintAvailable && (
            <div>
              <button
                type="button"
                onClick={handleFingerprintLogin}
                disabled={fingerprintLoading}
                className="group relative w-full flex justify-center py-2 px-4 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
              >
                {fingerprintLoading ? 'Verifying Fingerprint...' : 'Use Fingerprint to Login'}
              </button>
            </div>
          )}

          <div className="text-center">
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resendLoading || resendCooldown > 0}
              className="text-indigo-600 hover:text-indigo-500 disabled:text-gray-400"
            >
              {resendLoading ? 'Resending...' : resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default OtpVerificationPage;
