import React, { useState, useRef, useEffect } from 'react';
import {
  Hand,
  AlertCircle,
  CheckCircle2,
  Loader,
  X,
  Eye,
  Zap,
} from 'lucide-react';
import { palmRecognition } from '../palmRecognitionService';
import { useTranslation } from 'react-i18next';

const StudentPalmRegistration = ({ onComplete, onCancel, userId }) => {
  const { t } = useTranslation();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [progress, setProgress] = useState({
    frameCount: 0,
    quality: 0,
    totalRequired: 0,
    message: '',
  });
  const [enrollmentResult, setEnrollmentResult] = useState(null);
  const [error, setError] = useState(null);
  const [metrics, setMetrics] = useState(null);

  useEffect(() => {
    return () => {
      palmRecognition.stopCamera();
    };
  }, []);

  const handleInitializeAndStart = async () => {
    try {
      setStatus('initializing');
      setError(null);

      await palmRecognition.loadMediaPipe();

      setStatus('starting_camera');

      await palmRecognition.initializeCamera(videoRef.current, canvasRef.current);

      setStatus('enrolling');
      setMetrics(palmRecognition.getMetrics());

      const enrollmentRecord = await palmRecognition.enrollPalm((progress) => {
        setProgress(progress);
      });

      setStatus('success');
      setEnrollmentResult(enrollmentRecord);

      if (onComplete) {
        onComplete(enrollmentRecord);
      }
    } catch (err) {
      console.error('Enrollment error:', err);
      setError(err.message || 'Enrollment failed. Please try again.');
      setStatus('error');
      palmRecognition.stopCamera();
    }
  };

  const handleRetry = () => {
    setStatus('idle');
    setProgress({ frameCount: 0, quality: 0, totalRequired: 0, message: '' });
    setError(null);
    setEnrollmentResult(null);
    handleInitializeAndStart();
  };

  const handleCancel = () => {
    palmRecognition.stopCamera();
    if (onCancel) {
      onCancel();
    }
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
                  <p className="font-semibold mb-1">Palm Recognition Enrollment</p>
                  <ul className="space-y-1 text-xs">
                    <li>• Ensure good lighting and clear view of your palm</li>
                    <li>• Keep your hand steady but natural</li>
                    <li>• Move your hand slowly during capture</li>
                    <li>• We'll capture 8 frames for best accuracy</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-blue-50 rounded-lg p-6 border border-purple-200">
              <div className="flex items-center justify-center mb-4">
                <Hand className="w-16 h-16 text-purple-600" />
              </div>
              <h3 className="text-center font-semibold text-gray-800 mb-2">
                Palm Biometric Enrollment
              </h3>
              <p className="text-center text-sm text-gray-600 mb-4">
                Enterprise-grade authentication using palm geometry and print patterns
              </p>

              {metrics && (
                <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
                  <div className="bg-white rounded p-2 text-center">
                    <div className="font-semibold text-purple-600">
                      {(metrics.FRR * 100).toFixed(1)}%
                    </div>
                    <div className="text-gray-600">False Reject Rate</div>
                  </div>
                  <div className="bg-white rounded p-2 text-center">
                    <div className="font-semibold text-purple-600">
                      {(metrics.FAR * 100).toFixed(3)}%
                    </div>
                    <div className="text-gray-600">False Accept Rate</div>
                  </div>
                  <div className="bg-white rounded p-2 text-center">
                    <div className="font-semibold text-blue-600">
                      {metrics.enrollmentFrames}
                    </div>
                    <div className="text-gray-600">Frames Captured</div>
                  </div>
                  <div className="bg-white rounded p-2 text-center">
                    <div className="font-semibold text-blue-600">
                      {metrics.qualityThresholdEnrollment || 35}%
                    </div>
                    <div className="text-gray-600">Min Quality</div>
                  </div>
                </div>
              )}

              <button
                onClick={handleInitializeAndStart}
                className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white py-3 rounded-lg font-semibold hover:from-purple-700 hover:to-blue-700 transition transform hover:scale-105"
              >
                <Zap className="w-4 h-4 inline mr-2" />
                Start Enrollment
              </button>
            </div>
          </div>
        );

      case 'initializing':
      case 'starting_camera':
      case 'enrolling':
        return (
          <div className="space-y-6">
            <div className="relative">
              <video
                ref={videoRef}
                className="w-full rounded-lg bg-black"
                style={{ aspectRatio: '16/9' }}
              />
              <canvas
                ref={canvasRef}
                className="hidden"
                width={1280}
                height={720}
              />

              {status === 'initializing' && (
                <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 rounded-lg">
                  <div className="text-center px-4">
                    <Loader className="w-8 h-8 animate-spin text-white mx-auto mb-2" />
                    <p className="text-white text-sm font-medium">Loading AI models...</p>
                    <p className="text-white/70 text-xs mt-2">Initializing MediaPipe Hand Detection</p>
                    <p className="text-white/50 text-xs mt-1">This may take 10-15 seconds on first load</p>
                  </div>
                </div>
              )}

              {status === 'starting_camera' && (
                <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 rounded-lg">
                  <div className="text-center px-4">
                    <Loader className="w-8 h-8 animate-spin text-white mx-auto mb-2" />
                    <p className="text-white text-sm font-medium">Starting camera...</p>
                    <p className="text-white/70 text-xs mt-2">Please allow camera access when prompted</p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="bg-gradient-to-r from-purple-100 to-blue-100 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Hand className="w-5 h-5 text-purple-600" />
                  <span className="font-semibold text-gray-800">
                    {progress.status === 'capturing'
                      ? `Frame ${progress.frameCount}/${progress.totalRequired}`
                      : progress.status === 'no_hand'
                      ? 'No hand detected'
                      : progress.status === 'liveness_check'
                      ? 'Liveness verification - Move your hand'
                      : 'Checking quality'}
                  </span>
                </div>

                {progress.status === 'liveness_check' && (
                  <div className="mb-3 text-xs bg-white/50 rounded p-2 text-purple-800">
                    💡 Tip: Move your palm slowly side-to-side or rotate it gently. This proves it's a real hand, not a photo.
                  </div>
                )}

                {progress.quality > 0 && (
                  <div className="mb-3">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-gray-700">Image Quality</span>
                      <span className="font-semibold text-purple-600">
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

                {progress.livenessScore > 0 && (
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-gray-700">Liveness Score</span>
                      <span className="font-semibold text-blue-600">
                        {(progress.livenessScore * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-300 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          progress.livenessScore >= 0.8
                            ? 'bg-green-500'
                            : progress.livenessScore >= 0.5
                            ? 'bg-yellow-500'
                            : 'bg-red-500'
                        }`}
                        style={{ width: `${progress.livenessScore * 100}%` }}
                      />
                    </div>
                  </div>
                )}

                <p className="text-sm text-gray-700 mt-3">{progress.message}</p>
              </div>

              {progress.frameCount > 0 && (
                <div className="flex justify-between text-xs text-gray-600">
                  <span>Progress: {progress.frameCount} frames</span>
                  <span>
                    {Math.round((progress.frameCount / progress.totalRequired) * 100)}%
                  </span>
                </div>
              )}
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
                  Palm enrollment successful!
                </p>
              </div>
            </div>

            {enrollmentResult && (
              <div className="bg-gradient-to-br from-green-50 to-blue-50 rounded-lg p-4 border border-green-200 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white rounded p-3 text-center">
                    <div className="text-2xl font-bold text-green-600">
                      {Math.round(enrollmentResult.quality)}%
                    </div>
                    <div className="text-xs text-gray-600">Enrollment Quality</div>
                  </div>
                  <div className="bg-white rounded p-3 text-center">
                    <div className="text-2xl font-bold text-blue-600">
                      {enrollmentResult.frames?.length}
                    </div>
                    <div className="text-xs text-gray-600">Frames Captured</div>
                  </div>
                  <div className="bg-white rounded p-3 text-center col-span-2">
                    <div className="text-2xl font-bold text-purple-600">
                      {(enrollmentResult.livenessScore * 100).toFixed(1)}%
                    </div>
                    <div className="text-xs text-gray-600">Liveness Verification</div>
                  </div>
                </div>

                <div className="bg-white rounded p-3 text-sm">
                  <p className="text-gray-700">
                    <span className="font-semibold">Date: </span>
                    {new Date(enrollmentResult.enrollmentDate).toLocaleString()}
                  </p>
                  <p className="text-gray-600 text-xs mt-2">
                    Your palm biometric has been securely enrolled and encrypted.
                    This will be used for fast and secure authentication.
                  </p>
                </div>
              </div>
            )}

            <button
              onClick={onCancel}
              className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
            >
              Continue to Login
            </button>
          </div>
        );

      case 'error':
        return (
          <div className="space-y-4">
            <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-red-700 font-semibold">Enrollment Failed</p>
                  <p className="text-red-600 text-sm mt-1">{error}</p>
                  
                  {error.includes('MediaPipe') && (
                    <div className="mt-3 bg-white/50 rounded p-2 text-xs text-red-700 space-y-1">
                      <p className="font-semibold">Troubleshooting:</p>
                      <ul className="list-disc list-inside">
                        <li>Check your internet connection</li>
                        <li>Try disabling ad blockers or VPN</li>
                        <li>Clear browser cache and try again</li>
                        <li>Use a different browser (Chrome, Firefox, Safari)</li>
                      </ul>
                    </div>
                  )}

                  {error.includes('camera') && (
                    <div className="mt-3 bg-white/50 rounded p-2 text-xs text-red-700 space-y-1">
                      <p className="font-semibold">Camera Issues:</p>
                      <ul className="list-disc list-inside">
                        <li>Allow camera permission in browser settings</li>
                        <li>Check if camera is in use by another app</li>
                        <li>Ensure good lighting conditions</li>
                        <li>Restart your browser and try again</li>
                      </ul>
                    </div>
                  )}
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
            <Hand className="w-5 h-5 text-purple-600" />
            <h2 className="font-bold text-gray-800">Palm Registration</h2>
          </div>
          {status !== 'enrolling' &&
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

export default StudentPalmRegistration;
