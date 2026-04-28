import React, { useState, useRef, useEffect } from 'react';
import {
  Hand,
  AlertCircle,
  CheckCircle2,
  Loader,
  X,
  BarChart3,
  Eye,
} from 'lucide-react';
import { palmRecognition } from '../palmRecognitionService';

const PalmVerificationModal = ({ enrollmentRecord, onSuccess, onCancel }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [progress, setProgress] = useState({
    frameCount: 0,
    matchScore: 0,
    quality: 0,
    message: '',
  });
  const [verificationResult, setVerificationResult] = useState(null);
  const [error, setError] = useState(null);
  const [attempts, setAttempts] = useState(0);
  const MAX_ATTEMPTS = 3;

  useEffect(() => {
    return () => {
      palmRecognition.stopCamera();
    };
  }, []);

  const handleInitializeAndStart = async () => {
    try {
      setStatus('initializing');
      setError(null);

      const loaded = await palmRecognition.loadMediaPipe();
      if (!loaded) {
        throw new Error('Failed to load MediaPipe. Please check your connection.');
      }

      setStatus('starting_camera');

      await palmRecognition.initializeCamera(videoRef.current, canvasRef.current);

      setStatus('verifying');

      const result = await palmRecognition.verifyPalm(
        enrollmentRecord,
        (progress) => {
          setProgress(progress);
        }
      );

      if (result.success) {
        setStatus('success');
        setVerificationResult(result);
      } else {
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);

        if (newAttempts >= MAX_ATTEMPTS) {
          setStatus('max_attempts_exceeded');
          setError(`Maximum ${MAX_ATTEMPTS} verification attempts exceeded`);
        } else {
          setStatus('verification_failed');
          setError(
            `${result.reason}. Attempt ${newAttempts}/${MAX_ATTEMPTS}`
          );
        }
        setVerificationResult(result);
      }
    } catch (err) {
      console.error('Verification error:', err);
      setError(err.message || 'Verification failed. Please try again.');
      setStatus('error');
      palmRecognition.stopCamera();
    }
  };

  const handleRetry = () => {
    setStatus('idle');
    setProgress({
      frameCount: 0,
      matchScore: 0,
      quality: 0,
      message: '',
    });
    setError(null);
    setVerificationResult(null);
    handleInitializeAndStart();
  };

  const handleCancel = () => {
    palmRecognition.stopCamera();
    if (onCancel) {
      onCancel();
    }
  };

  const getConfidenceColor = (score) => {
    if (score >= 0.85) return 'text-green-600';
    if (score >= 0.7) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getConfidenceLabel = (score) => {
    if (score >= 0.85) return 'High';
    if (score >= 0.7) return 'Medium';
    return 'Low';
  };

  const renderStatusContent = () => {
    switch (status) {
      case 'idle':
        return (
          <div className="space-y-6">
            <div className="bg-blue-50 border-l-4 border-blue-400 p-4 rounded">
              <div className="flex items-start gap-3">
                <Eye className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-blue-700">
                  <p className="font-semibold mb-1">Palm Verification</p>
                  <ul className="space-y-1 text-xs">
                    <li>• Show your palm clearly to the camera</li>
                    <li>• Ensure good lighting conditions</li>
                    <li>• Keep your hand steady but natural</li>
                    <li>• Verification takes about 20 seconds</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-blue-50 to-purple-50 rounded-lg p-6 border border-blue-200">
              <div className="flex items-center justify-center mb-4">
                <Hand className="w-16 h-16 text-blue-600 animate-bounce" />
              </div>
              <h3 className="text-center font-semibold text-gray-800 mb-2">
                Ready to Verify
              </h3>
              <p className="text-center text-sm text-gray-600 mb-4">
                Your palm will be matched against your enrollment record
              </p>

              <button
                onClick={handleInitializeAndStart}
                className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-purple-700 transition transform hover:scale-105"
              >
                Start Verification
              </button>

              {attempts > 0 && (
                <p className="text-xs text-gray-600 text-center mt-3">
                  Attempt {attempts + 1} of {MAX_ATTEMPTS}
                </p>
              )}
            </div>
          </div>
        );

      case 'initializing':
      case 'starting_camera':
      case 'verifying':
        return (
          <div className="space-y-6">
            <div className="relative">
              <video
                ref={videoRef}
                className="w-full rounded-lg bg-black absolute"
                style={{ aspectRatio: '16/9' }}
              />
              <canvas
                ref={canvasRef}
                className="w-full rounded-lg bg-black relative"
                style={{ aspectRatio: '16/9', display: 'block' }}
                width={1280}
                height={720}
              />

              {status === 'initializing' && (
                <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 rounded-lg">
                  <div className="text-center">
                    <Loader className="w-8 h-8 animate-spin text-white mx-auto mb-2" />
                    <p className="text-white text-sm">Loading AI models...</p>
                  </div>
                </div>
              )}

              {status === 'starting_camera' && (
                <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 rounded-lg">
                  <div className="text-center">
                    <Loader className="w-8 h-8 animate-spin text-white mx-auto mb-2" />
                    <p className="text-white text-sm">Starting camera...</p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="bg-gradient-to-r from-blue-100 to-purple-100 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="w-5 h-5 text-blue-600" />
                  <span className="font-semibold text-gray-800">
                    {progress.status === 'verifying'
                      ? `Frame ${progress.frameCount}/5`
                      : progress.status === 'no_hand'
                      ? 'Detecting hand...'
                      : progress.status === 'liveness_check'
                      ? 'Verifying liveness...'
                      : 'Analyzing quality...'}
                  </span>
                </div>

                {progress.status === 'liveness_check' && (
                  <div className="mb-3 text-xs bg-white/50 rounded p-2 text-blue-800">
                    💡 Move your hand naturally to match your registration. Side-to-side or slight rotation movements work best.
                  </div>
                )}

                {progress.matchScore > 0 && (
                  <div className="mb-3">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-gray-700">Match Score</span>
                      <span
                        className={`font-semibold ${getConfidenceColor(
                          progress.matchScore / 100
                        )}`}
                      >
                        {progress.matchScore}% ({getConfidenceLabel(progress.matchScore / 100)})
                      </span>
                    </div>
                    <div className="w-full bg-gray-300 rounded-full h-3 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          progress.matchScore >= 85
                            ? 'bg-green-500'
                            : progress.matchScore >= 70
                            ? 'bg-yellow-500'
                            : 'bg-red-500'
                        }`}
                        style={{ width: `${progress.matchScore}%` }}
                      />
                    </div>
                  </div>
                )}

                {progress.quality > 0 && (
                  <div className="mb-3">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-gray-700">Image Quality</span>
                      <span className="font-semibold text-blue-600">
                        {progress.quality}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-300 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          progress.quality >= 75
                            ? 'bg-green-500'
                            : progress.quality >= 50
                            ? 'bg-yellow-500'
                            : 'bg-red-500'
                        }`}
                        style={{ width: `${progress.quality}%` }}
                      />
                    </div>
                  </div>
                )}

                <p className="text-sm text-gray-700 mt-3">{progress.message}</p>
              </div>
            </div>
          </div>
        );

      case 'success':
        return (
          <div className="space-y-6">
            <div className="bg-green-50 border-l-4 border-green-400 p-4 rounded">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-green-600" />
                <p className="text-green-700 font-semibold">
                  Palm verification successful!
                </p>
              </div>
            </div>

            {verificationResult && (
              <div className="bg-gradient-to-br from-green-50 to-blue-50 rounded-lg p-4 border border-green-200 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white rounded p-3 text-center">
                    <div
                      className={`text-2xl font-bold ${getConfidenceColor(
                        verificationResult.matchScore
                      )}`}
                    >
                      {(verificationResult.matchScore * 100).toFixed(1)}%
                    </div>
                    <div className="text-xs text-gray-600">Match Score</div>
                  </div>
                  <div className="bg-white rounded p-3 text-center">
                    <div className="text-2xl font-bold text-green-600">
                      {verificationResult.quality}%
                    </div>
                    <div className="text-xs text-gray-600">Image Quality</div>
                  </div>
                  <div className="bg-white rounded p-3 text-center col-span-2">
                    <div className="text-2xl font-bold text-blue-600">
                      {(verificationResult.livenessScore * 100).toFixed(1)}%
                    </div>
                    <div className="text-xs text-gray-600">Liveness Verified</div>
                  </div>
                </div>

                <div className="bg-white rounded p-3 text-sm">
                  <p className="text-gray-700">
                    <span className="font-semibold">Verification completed in</span>{' '}
                    {verificationResult.frameNumber} frames
                  </p>
                  <p className="text-gray-600 text-xs mt-2">
                    Your identity has been verified using enterprise-grade biometric
                    authentication.
                  </p>
                </div>
              </div>
            )}

            <button
              onClick={() => {
                if (onSuccess) {
                  onSuccess(verificationResult);
                }
              }}
              className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition"
            >
              Continue
            </button>
          </div>
        );

      case 'verification_failed':
      case 'max_attempts_exceeded':
        return (
          <div className="space-y-4">
            <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-yellow-700 font-semibold">Verification Failed</p>
                  <p className="text-yellow-600 text-sm mt-1">{error}</p>
                </div>
              </div>
            </div>

            {verificationResult && (
              <div className="bg-gradient-to-br from-gray-50 to-blue-50 rounded-lg p-4 border border-gray-200">
                <h4 className="font-semibold text-gray-800 mb-3">Last Attempt Details</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white rounded p-2 text-center">
                    <div className="text-lg font-bold text-orange-600">
                      {(verificationResult.matchScore * 100).toFixed(1)}%
                    </div>
                    <div className="text-xs text-gray-600">Match Score</div>
                  </div>
                  <div className="bg-white rounded p-2 text-center">
                    <div className="text-lg font-bold text-gray-600">
                      {verificationResult.quality}%
                    </div>
                    <div className="text-xs text-gray-600">Quality</div>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {attempts < MAX_ATTEMPTS && (
                <button
                  onClick={handleRetry}
                  className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
                >
                  Try Again ({MAX_ATTEMPTS - attempts} attempts left)
                </button>
              )}
              <button
                onClick={handleCancel}
                className="w-full bg-gray-300 text-gray-800 py-3 rounded-lg font-semibold hover:bg-gray-400 transition"
              >
                Use Different Method
              </button>
            </div>
          </div>
        );

      case 'error':
        return (
          <div className="space-y-4">
            <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-red-700 font-semibold">Error</p>
                  <p className="text-red-600 text-sm mt-1">{error}</p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <button
                onClick={handleRetry}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
              >
                Try Again
              </button>
              <button
                onClick={handleCancel}
                className="w-full bg-gray-300 text-gray-800 py-3 rounded-lg font-semibold hover:bg-gray-400 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Hand className="w-5 h-5 text-blue-600" />
            <h2 className="font-bold text-gray-800">Palm Verification</h2>
          </div>
          {status !== 'verifying' &&
            status !== 'initializing' &&
            status !== 'starting_camera' && (
              <button
                onClick={handleCancel}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            )}
        </div>

        <div className="p-6">{renderStatusContent()}</div>
      </div>
    </div>
  );
};

export default PalmVerificationModal;
