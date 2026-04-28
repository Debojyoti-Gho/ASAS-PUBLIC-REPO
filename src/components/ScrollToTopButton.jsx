import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUp, Rocket } from 'lucide-react';

const ScrollToTopButton = ({ visible = true }) => {
  const [isLaunching, setIsLaunching] = useState(false);
  const [showButton, setShowButton] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      // Check window scroll
      const windowScrolled = window.scrollY > 100;
      
      // Also check dashboard container scroll
      const dashboardContainer = document.querySelector('.dashboard-scroll-container');
      const containerScrolled = dashboardContainer && dashboardContainer.scrollTop > 100;
      
      setShowButton(windowScrolled || containerScrolled);
    };
    
    window.addEventListener('scroll', handleScroll, { passive: true });
    
    // Also listen to dashboard container scroll
    const dashboardContainer = document.querySelector('.dashboard-scroll-container');
    if (dashboardContainer) {
      dashboardContainer.addEventListener('scroll', handleScroll, { passive: true });
    }
    
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (dashboardContainer) {
        dashboardContainer.removeEventListener('scroll', handleScroll);
      }
    };
  }, []);

  const scrollToTop = () => {
    setIsLaunching(true);
    // Try to scroll dashboard container first, then window
    const dashboardContainer = document.querySelector('.dashboard-scroll-container');
    if (dashboardContainer) {
      dashboardContainer.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setTimeout(() => setIsLaunching(false), 1500);
  };

  if (!visible || !showButton) return null;

  return (
    <div className="fixed bottom-6 left-6 z-[9999] font-sans">
      <AnimatePresence>
        <motion.button
          onClick={scrollToTop}
          initial={{ opacity: 0, scale: 0.5, y: 100 }}
          animate={{
            opacity: 1,
            scale: 1,
            y: 0,
            ...(isLaunching ? {
              y: [0, -200, -1000],
              rotate: [0, 2, -2, 2, 0],
              scale: [1, 1.1, 0.8]
            } : {})
          }}
          exit={{ opacity: 0, scale: 0.5, y: 100 }}
          transition={isLaunching ? {
            duration: 1.2,
            ease: "easeIn"
          } : {
            duration: 0.3,
          }}
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          className={`relative flex items-center justify-center w-16 h-16 rounded-2xl shadow-2xl overflow-hidden group transition-all duration-300 border-2 ${
            isLaunching
              ? 'bg-gradient-to-t from-orange-600 to-amber-500 ring-4 ring-orange-500/30 border-orange-500'
              : 'bg-white border-slate-300 hover:border-indigo-500 hover:shadow-2xl'
          }`}
        >
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-600 to-purple-700 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>

          <div className="relative z-10 flex flex-col items-center justify-center">
            {isLaunching ? (
              <Rocket className="text-white fill-white animate-pulse" size={28} />
            ) : (
              <>
                <ArrowUp className="text-slate-700 group-hover:text-white transition-colors duration-300 mb-0.5" size={24} />
                <Rocket className="text-indigo-600 group-hover:text-indigo-200 transition-colors duration-300 opacity-50 group-hover:opacity-100" size={14} />
              </>
            )}
          </div>

          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-8 h-2 bg-indigo-500/20 blur-lg rounded-full group-hover:bg-indigo-500/50 transition-all"></div>
        </motion.button>

        {/* Fire Particles when launching */}
        <AnimatePresence>
          {isLaunching && (
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-24 h-24 pointer-events-none">
              {[...Array(8)].map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0.8, scale: 1, y: 0 }}
                  animate={{
                    opacity: 0,
                    scale: 2 + Math.random(),
                    y: 40 + Math.random() * 40,
                    x: (Math.random() - 0.5) * 30
                  }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="absolute bottom-0 left-1/2 w-4 h-4 bg-orange-400 rounded-full blur-md"
                />
              ))}
              {[...Array(6)].map((_, i) => (
                <motion.div
                  key={`fire-${i}`}
                  initial={{ opacity: 1, scale: 1, y: 0 }}
                  animate={{
                    opacity: 0,
                    scale: 1.5,
                    y: 30 + Math.random() * 20,
                    x: (Math.random() - 0.5) * 15
                  }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                  className="absolute bottom-0 left-1/2 w-3 h-3 bg-orange-500 rounded-full blur-sm"
                />
              ))}
              {[...Array(4)].map((_, i) => (
                <motion.div
                  key={`spark-${i}`}
                  initial={{ opacity: 1, scale: 1, y: 0 }}
                  animate={{
                    opacity: 0,
                    scale: 0.5,
                    y: 20 + Math.random() * 15,
                    x: (Math.random() - 0.5) * 20
                  }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  className="absolute bottom-0 left-1/2 w-2 h-2 bg-yellow-300 rounded-full"
                />
              ))}
            </div>
          )}
        </AnimatePresence>
      </AnimatePresence>
    </div>
  );
};

export default ScrollToTopButton;
