import React, { useState, useEffect } from 'react';
import { ScanFace, Fingerprint, Eye, Smartphone, CheckCircle, AlertCircle, ChevronRight, Loader2 } from 'lucide-react';

const BiometricOptionsPage = ({ onContinue, userType = 'student' }) => {
  const [selectedOption, setSelectedOption] = useState(null);
  const [showComingSoon, setShowComingSoon] = useState(false);
  const [animationComplete, setAnimationComplete] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  
  // Animation states
  const [palmAnimation, setPalmAnimation] = useState('initial');
  const [irisAnimation, setIrisAnimation] = useState('initial');
  
  useEffect(() => {
    // Start animations after component mounts
    const timer = setTimeout(() => {
      setPalmAnimation('animate');
      setTimeout(() => {
        setIrisAnimation('animate');
        setTimeout(() => {
          setAnimationComplete(true);
        }, 1000);
      }, 500);
    }, 500);
    
    return () => clearTimeout(timer);
  }, []);
  
  const handleOptionClick = (option) => {
    setSelectedOption(option);
    if (option === 'palm') {
      // Palm is disabled
      return;
    } else if (option === 'iris') {
      // Iris is the active option - proceed directly
      handleContinue();
    }
  };
  
  const handleContinue = async () => {
    setIsTransitioning(true);
    setShowComingSoon(false);
    if (onContinue) {
      await onContinue();
    }
    setIsTransitioning(false);
  };
  
  // Show loading state during transition to prevent flash
  if (isTransitioning) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center">
        <div className="mb-8">
          <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center mx-auto mb-6 shadow-2xl animate-pulse">
            <Loader2 size={48} className="text-white animate-spin" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-4">Processing...</h2>
          <p className="text-gray-600">Setting up your secure access</p>
        </div>
      </div>
    );
  }
  
  const getTagline = () => {
    const taglines = [
      'Next-generation biometric authentication',
      'Secure identity verification at your fingertips',
      'Cutting-edge technology for seamless access',
      'The future of authentication is here',
      'Your identity, your security, our priority'
    ];
    return taglines[Math.floor(Math.random() * taglines.length)];
  };
  
  if (showComingSoon) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center">
        <div className="mb-8">
          <div className={`w-24 h-24 rounded-full bg-gradient-to-tr ${selectedOption === 'palm' ? 'from-orange-400 to-red-500' : 'from-purple-400 to-blue-500'} flex items-center justify-center mx-auto mb-6 shadow-2xl animate-bounce`}>
            {selectedOption === 'palm' ? (
              <ScanFace size={48} className="text-white" />
            ) : (
              <Eye size={48} className="text-white" />
            )}
          </div>
          <h2 className="text-3xl font-bold text-gray-800 mb-4">Coming Soon!</h2>
          <p className="text-gray-600 mb-2">
            {selectedOption === 'palm' ? 'Palm Scanning' : 'Iris Recognition'} 
            <span className="text-indigo-600 font-semibold">
              {selectedOption === 'palm' ? 'PalmPrint ID' : 'IrisGuard'}
            </span>
          </p>
          <p className="text-sm text-gray-500 mb-8">{getTagline()}</p>
        </div>
        
        <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl p-6 border border-indigo-100 shadow-lg w-full max-w-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center">
              <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center mr-3">
                <Smartphone size={20} className="text-indigo-600" />
              </div>
              <div>
                <h3 className="font-bold text-gray-800">Mobile Integration</h3>
                <p className="text-xs text-gray-500">Seamless device authentication</p>
              </div>
            </div>
            <CheckCircle className="text-green-500" size={20} />
          </div>
          
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Biometric Security</span>
              <CheckCircle className="text-green-500" size={16} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Encrypted Data</span>
              <CheckCircle className="text-green-500" size={16} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Real-time Verification</span>
              <CheckCircle className="text-green-500" size={16} />
            </div>
          </div>
        </div>
        
        <button
          onClick={handleContinue}
          className="mt-8 w-full max-w-sm py-4 px-8 rounded-2xl font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-xl hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1 active:scale-95 flex items-center justify-center"
        >
          <span>Continue to Next Step</span>
          <ChevronRight size={20} className="ml-2" />
        </button>
      </div>
    );
  }
  
  return (
    <div className="flex flex-col items-center justify-center h-full p-8">
      <div className="text-center mb-10">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">Biometric Authentication</h1>
        <p className="text-gray-600 mb-1">Choose your preferred verification method</p>
        <p className="text-sm text-indigo-600 font-medium">Enhanced security for {userType} access</p>
      </div>
      
      <div className="grid grid-cols-2 gap-6 w-full max-w-sm mb-8">
        {/* Palm Scanning Option - DISABLED */}
        <div
          className={`relative p-6 rounded-2xl border-2 border-gray-300 cursor-not-allowed transition-all duration-300 overflow-hidden opacity-50 ${palmAnimation === 'initial' ? 'opacity-0 translate-y-4' : palmAnimation === 'animate' ? 'opacity-50 translate-y-0' : ''}`}
        >
          <div className="absolute inset-0 bg-gradient-to-br from-gray-100 to-gray-200 transform -skew-y-12 -translate-x-4"></div>
          <div className="relative z-10">
            <div className="w-16 h-16 bg-gradient-to-tr from-gray-400 to-gray-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg">
              <ScanFace size={32} className="text-white" />
            </div>
            <h3 className="font-bold text-gray-600 text-center mb-2">Palm Scanning</h3>
            <p className="text-xs text-gray-500 text-center">
              Coming soon
            </p>
          </div>
          <div className="absolute inset-0 bg-black/10 rounded-2xl flex items-center justify-center">
            <span className="text-xs font-bold text-gray-600 bg-white/80 px-3 py-1 rounded-full">DISABLED</span>
          </div>
        </div>
        
        {/* Iris Recognition Option - ACTIVE */}
        <div
          className={`relative p-6 rounded-2xl border-2 border-purple-400 cursor-pointer transition-all duration-300 overflow-hidden bg-gradient-to-br from-purple-50 to-blue-50 ${irisAnimation === 'initial' ? 'opacity-0 translate-y-4' : irisAnimation === 'animate' ? 'opacity-100 translate-y-0' : ''} hover:shadow-xl hover:-translate-y-1 ring-2 ring-purple-300`}
          onClick={() => handleOptionClick('iris')}
        >
          <div className="absolute inset-0 bg-gradient-to-br from-purple-100 to-blue-100 transform skew-y-12 translate-x-4"></div>
          <div className="relative z-10">
            <div className="w-16 h-16 bg-gradient-to-tr from-purple-400 to-blue-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg transform hover:scale-110 transition-transform">
              <Eye size={32} className="text-white" />
            </div>
            <h3 className="font-bold text-gray-800 text-center mb-2">Iris Recognition</h3>
            <p className="text-xs text-gray-600 text-center">
              Advanced iris pattern analysis for maximum security
            </p>
          </div>
          <div className={`absolute -bottom-2 -left-2 w-16 h-16 bg-blue-200 rounded-full opacity-20 ${irisAnimation === 'animate' ? 'animate-pulse' : ''}`}></div>
          <div className="absolute top-2 right-2 bg-green-500 text-white px-2 py-1 rounded-full text-xs font-bold">ACTIVE</div>
        </div>
      </div>
      
      {/* Security Features Section */}
      <div className="bg-white/60 backdrop-blur-md rounded-2xl p-6 border border-gray-100 shadow-lg w-full max-w-sm">
        <div className="flex items-center mb-4">
          <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center mr-3">
            <Fingerprint size={16} className="text-indigo-600" />
          </div>
          <h3 className="font-bold text-gray-800">Security Features</h3>
        </div>
        
        <div className="space-y-3">
          <div className="flex items-center">
            <CheckCircle className="text-green-500 mr-3" size={16} />
            <span className="text-sm text-gray-600">Multi-factor authentication</span>
          </div>
          <div className="flex items-center">
            <CheckCircle className="text-green-500 mr-3" size={16} />
            <span className="text-sm text-gray-600">End-to-end encryption</span>
          </div>
          <div className="flex items-center">
            <CheckCircle className="text-green-500 mr-3" size={16} />
            <span className="text-sm text-gray-600">Real-time fraud detection</span>
          </div>
        </div>
      </div>
      
      {/* Tagline */}
      <div className="mt-8 text-center">
        <p className="text-sm text-gray-500 italic">
          "{getTagline()}"
        </p>
      </div>
      
      {/* Animation Status */}
      {!animationComplete && (
        <div className="mt-6 text-center">
          <div className="inline-flex items-center px-4 py-2 bg-indigo-50 text-indigo-700 rounded-full text-sm font-medium">
            <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mr-2"></div>
            <span>Loading biometric options...</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default BiometricOptionsPage;