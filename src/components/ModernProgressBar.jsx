import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle, Loader2 } from 'lucide-react';

const ModernProgressBar = ({ 
  progress, 
  total, 
  title = "Processing", 
  subtitle = "", 
  onComplete,
  isVisible = false,
  isError = false
}) => {
  const [startTime] = useState(() => Date.now());
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  
  useEffect(() => {
    if (isVisible && progress < total && !isError) {
      const interval = setInterval(() => {
        setCurrentTime(Date.now());
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isVisible, progress, total, isError]);

  const percentage = total > 0 ? Math.min(Math.round((progress / total) * 100), 100) : 0;

  // Calculate estimated time remaining
  let estimatedTimeRemaining = null;
  if (progress > 0 && progress < total && !isError) {
    const elapsedTime = currentTime - startTime;
    const timePerItem = elapsedTime / progress;
    const remainingItems = total - progress;
    estimatedTimeRemaining = Math.round((timePerItem * remainingItems) / 1000);
  } else if (progress === total || isError) {
    estimatedTimeRemaining = 0;
  }

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300">
      <div className={`bg-white/90 backdrop-blur-xl border border-white/50 shadow-2xl rounded-[2.5rem] p-8 w-full max-w-md transform animate-in slide-in-from-bottom-8 duration-500`}>
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <div className={`p-2 rounded-xl ${isError ? 'bg-red-100' : percentage === 100 ? 'bg-emerald-100' : 'bg-indigo-100'}`}>
              {isError ? (
                <CheckCircle className="w-6 h-6 text-red-600 rotate-45" />
              ) : percentage === 100 ? (
                <CheckCircle className="w-6 h-6 text-emerald-600" />
              ) : (
                <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
              )}
            </div>
            <div>
              <h3 className={`text-xl font-bold ${isError ? 'text-red-900' : 'text-gray-900'}`}>{title}</h3>
              <p className="text-sm text-gray-500">{subtitle}</p>
            </div>
          </div>
          <div className="text-right">
            <span className={`text-2xl font-black ${isError ? 'text-red-600' : 'text-indigo-600'}`}>{isError ? 'Error' : `${percentage}%`}</span>
          </div>
        </div>

        {/* Progress Track */}
        <div className="relative h-4 w-full bg-gray-100 rounded-full overflow-hidden mb-6 shadow-inner">
          <div 
            className={`absolute top-0 left-0 h-full transition-all duration-500 ease-out shadow-[0_0_15px_rgba(79,70,229,0.4)] ${
              isError 
                ? 'bg-red-500 shadow-red-200' 
                : 'bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500'
            }`}
            style={{ width: isError ? '100%' : `${percentage}%` }}
          />
          {!isError && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-pulse" />}
        </div>

        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center text-gray-600 font-medium">
            <Clock className={`w-4 h-4 mr-2 ${isError ? 'text-red-500' : 'text-indigo-500'}`} />
            {isError ? (
              <span className="text-red-600 font-bold uppercase tracking-wider">Failed</span>
            ) : percentage === 100 ? (
              <span className="text-emerald-600 font-bold uppercase tracking-wider">Completed</span>
            ) : estimatedTimeRemaining !== null ? (
              <span>~{estimatedTimeRemaining}s remaining</span>
            ) : (
              <span>Calculating...</span>
            )}
          </div>
          {!isError && (
            <div className="text-gray-500 font-semibold tracking-tighter">
              {progress} / {total} Students
            </div>
          )}
        </div>

        {(percentage === 100 || isError) && (
          <button
            onClick={onComplete}
            className={`w-full mt-8 py-4 text-white rounded-2xl font-bold shadow-lg transition-all transform hover:scale-[1.02] active:scale-[0.98] ${
              isError 
                ? 'bg-red-600 hover:bg-red-700 shadow-red-200' 
                : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'
            }`}
          >
            {isError ? 'Close' : 'Continue'}
          </button>
        )}
      </div>
    </div>
  );
};

export default ModernProgressBar;
