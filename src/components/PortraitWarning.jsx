import React from 'react';
import { createPortal } from 'react-dom';
import { Smartphone } from 'lucide-react';

const PortraitWarning = () => {
  return createPortal(
    <div 
      className="fixed inset-0 z-[9999] bg-slate-950 landscape:flex landscape:flex-col landscape:items-center landscape:justify-center text-white p-6 text-center hidden"
      style={{
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        margin: 0,
        padding: 0,
        width: '100vw',
        height: '100vh'
      }}
    >
      <div className="relative mb-10">
        <div className="absolute inset-0 bg-indigo-500 blur-3xl opacity-20 rounded-full animate-pulse"></div>
        <div className="relative z-10 bg-slate-900 p-6 rounded-full border border-slate-800 shadow-2xl">
            <Smartphone 
            size={64} 
            className="text-indigo-400 animate-[spin_3s_ease-in-out_infinite]" 
            />
        </div>
      </div>
      
      <h2 className="text-3xl font-bold mb-4 bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
        Portrait Mode Required
      </h2>
      
      <p className="text-slate-400 text-lg max-w-md leading-relaxed">
        Landscape mode is not allowed. Please rotate your device to portrait mode to access the dashboard.
      </p>
    </div>,
    document.body
  );
};

export default PortraitWarning;
