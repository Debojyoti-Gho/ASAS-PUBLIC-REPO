import React, { useMemo, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShieldCheck, Sparkles, Fingerprint, ScanFace, 
  Cpu, Activity, Globe, Lock, Shield, Smartphone
} from 'lucide-react';

const SplashScreen = ({ isVisible }) => {
  const [startSequence, setStartSequence] = useState(false);

  useEffect(() => {
    if (isVisible) {
      const timer = setTimeout(() => setStartSequence(true), 100);
      return () => clearTimeout(timer);
    }
  }, [isVisible]);

  const particles = useMemo(() => {
    return Array.from({ length: 15 }).map((_, i) => ({
      id: i,
      size: Math.random() * 2 + 1,
      x: Math.random() * 100,
      y: Math.random() * 100,
      duration: Math.random() * 10 + 10,
    }));
  }, []);

  // Animation variants for staggered reveal
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 30, scale: 0.9, filter: 'blur(10px)' },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      filter: 'blur(0px)',
      transition: { 
        duration: 1.2, 
        ease: [0.16, 1, 0.3, 1],
      },
    },
  };

  const leftWordVariants = {
    hidden: { opacity: 0, x: -100, filter: 'blur(10px)' },
    visible: {
      opacity: 1,
      x: 0,
      filter: 'blur(0px)',
      transition: { duration: 1.2, ease: [0.16, 1, 0.3, 1] }
    }
  };

  const rightWordVariants = {
    hidden: { opacity: 0, x: 100, filter: 'blur(10px)' },
    visible: {
      opacity: 1,
      x: 0,
      filter: 'blur(0px)',
      transition: { duration: 1.2, ease: [0.16, 1, 0.3, 1] }
    }
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ 
            opacity: 0,
            scale: 1.05,
            filter: "blur(20px)",
            transition: { duration: 1.2, ease: [0.7, 0, 0.3, 1] }
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#020617] overflow-hidden"
        >
          {/* PREMIUM BACKGROUND ENGINE */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {/* Animated Ambient Orbs - Luxury Dynamic Movement */}
            <motion.div 
              animate={{ 
                scale: [1, 1.3, 1],
                opacity: [0.1, 0.2, 0.1],
                x: [-50, 50, -50],
                y: [-30, 30, -30],
              }}
              transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
              className="absolute -top-[20%] -left-[20%] w-[140%] h-[140%] bg-indigo-600/15 rounded-full blur-[150px] will-change-transform"
            />

            <motion.div 
              animate={{ 
                scale: [1, 1.2, 1],
                opacity: [0.05, 0.15, 0.05],
                x: [50, -50, 50],
                y: [30, -30, 30],
              }}
              transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
              className="absolute -bottom-[20%] -right-[20%] w-[140%] h-[140%] bg-purple-600/10 rounded-full blur-[150px] will-change-transform"
            />
            
            {/* Luxury Glass Sweep */}
            <motion.div
              animate={{ rotate: [0, 360] }}
              transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 opacity-[0.03]"
              style={{
                background: 'conic-gradient(from 0deg at 50% 50%, transparent 0%, rgba(255,255,255,0.5) 25%, transparent 50%, rgba(255,255,255,0.5) 75%, transparent 100%)',
              }}
            />

            {/* Moving Light Streaks */}
            <motion.div
              animate={{ translateX: ['-100%', '300%'] }}
              transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 opacity-[0.07] will-change-transform"
              style={{
                background: 'linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.3) 50%, transparent 70%)',
              }}
            />

            {/* Particle Field */}
            {particles.map((p) => (
              <motion.div
                key={p.id}
                animate={{ 
                  y: ['0vh', '100vh'],
                  opacity: [0, 0.3, 0],
                }}
                transition={{ duration: p.duration, repeat: Infinity, ease: "linear" }}
                className="absolute w-1 h-1 bg-indigo-400 rounded-full"
                style={{ 
                  left: `${p.x}%`, 
                  top: '-5%',
                  width: `${p.size}px`, 
                  height: `${p.size}px`,
                  boxShadow: '0 0 8px rgba(129, 140, 248, 0.6)'
                }}
              />
            ))}
          </div>

          <motion.div 
            variants={containerVariants}
            initial="hidden"
            animate={startSequence ? "visible" : "hidden"}
            className="relative flex flex-col items-center"
          >
            {/* ICON UNIT REVEAL */}
            <motion.div
              variants={itemVariants}
              className="relative mb-12 md:mb-20 scale-75 md:scale-100"
            >
              {/* Pulsing Aura */}
              <motion.div
                animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.4, 0.2] }}
                transition={{ duration: 5, repeat: Infinity }}
                className="absolute inset-0 bg-indigo-500/15 blur-[50px] rounded-full will-change-transform"
              />
              
              {/* Orbital Rings Reveal */}
              {[1, 2, 3].map((i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, rotate: i * 45, scale: 0.8 }}
                  animate={{ opacity: 1, rotate: i * 45 + 360, scale: 1 }}
                  transition={{ 
                    opacity: { delay: i * 0.2, duration: 1 },
                    rotate: { duration: 20 + i * 5, repeat: Infinity, ease: "linear" },
                    scale: { duration: 1.5, ease: "easeOut" }
                  }}
                  className="absolute border border-white/5 rounded-full will-change-transform"
                  style={{ inset: `-${i * 20}px` }}
                />
              ))}

              {/* Central Shield with Draw Effect Simulator */}
              <motion.div 
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                className="relative z-10 p-10 md:p-12 bg-gradient-to-b from-[#0f172a] to-[#020617] rounded-[3rem] md:rounded-[3.5rem] border border-white/10 shadow-2xl group"
              >
                {/* Internal Shimmer Sweep Wrapper */}
                <div className="absolute inset-0 overflow-hidden rounded-[3rem] md:rounded-[3.5rem] pointer-events-none">
                  <motion.div
                    animate={{ left: ['-100%', '200%'] }}
                    transition={{ duration: 3, repeat: Infinity, delay: 1 }}
                    className="absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/5 to-transparent skew-x-12 will-change-transform"
                  />
                </div>

                <motion.div
                  initial={{ pathLength: 0, opacity: 0, scale: 0.5 }}
                  animate={{ pathLength: 1, opacity: 1, scale: 1 }}
                  transition={{ duration: 2, ease: "easeInOut" }}
                >
                  <ShieldCheck className="w-20 h-20 md:w-28 md:h-28 text-indigo-400" strokeWidth={1} />
                </motion.div>
                
                {/* Satellite Modules Staggered Reveal from different directions - Moved outside shimmer wrapper for visibility */}
                <Module icon={ScanFace} pos="-top-4 -right-4 md:-top-6 md:-right-6" startPos={{ x: 80, y: -80 }} delay={1.2} color="text-indigo-300" />
                <Module icon={Fingerprint} pos="-bottom-4 -left-4 md:-bottom-6 md:-left-6" startPos={{ x: -80, y: 80 }} delay={1.4} color="text-purple-300" />
                <Module icon={Cpu} pos="top-1/2 -left-12 md:-left-16" startPos={{ x: -120, y: 0 }} delay={1.6} color="text-blue-300" />
                <Module icon={Activity} pos="top-1/2 -right-12 md:-right-16" startPos={{ x: 120, y: 0 }} delay={1.8} color="text-emerald-300" />
              </motion.div>
            </motion.div>

            {/* TEXT REVEAL ARCHITECTURE */}
            <div className="text-center px-6">
              <motion.div variants={itemVariants} className="overflow-hidden mb-2">
                <span className="text-indigo-400/60 text-[8px] md:text-[10px] uppercase tracking-[0.6em] md:tracking-[1em] font-black block translate-x-[0.3em] md:translate-x-[0.5em]">
                  Presence Engine V4.0
                </span>
              </motion.div>

              <h1 className="flex flex-col items-center font-black">
                {/* Advanced Student Line */}
                <div className="flex flex-wrap justify-center gap-x-3 md:gap-x-4 mb-1 md:mb-2">
                  <motion.span 
                    variants={leftWordVariants}
                    className="text-3xl md:text-6xl text-white tracking-tighter"
                  >
                    ADVANCED
                  </motion.span>
                  <motion.span 
                    variants={rightWordVariants}
                    className="text-3xl md:text-6xl text-indigo-500 tracking-tighter"
                  >
                    STUDENT
                  </motion.span>
                </div>

                {/* Attendance System Line with Mask Reveal */}
                <motion.div 
                  variants={itemVariants}
                  className="relative"
                >
                  <span className="text-2xl md:text-5xl bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-400 to-indigo-500 tracking-tightest">
                    ATTENDANCE SYSTEM
                  </span>
                  
                  {/* Glowing Underline Reveal */}
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ delay: 2.2, duration: 1.5, ease: "circOut" }}
                    className="absolute -bottom-2 md:-bottom-3 left-0 right-0 h-[2px] md:h-[3px] bg-gradient-to-r from-transparent via-indigo-500 to-transparent shadow-[0_0_20px_rgba(99,102,241,0.5)]"
                  />
                </motion.div>
              </h1>

              {/* STAGGERED STATUS TICKER */}
              <motion.div 
                variants={itemVariants}
                className="mt-12 md:mt-20 flex flex-col items-center"
              >
                <div className="flex space-x-6 md:space-x-10 mb-6">
                  <StatusItem icon={Shield} label="Core" delay={2.5} />
                  <StatusItem icon={Lock} label="Auth" delay={2.7} />
                  <StatusItem icon={Globe} label="Cloud" delay={2.9} />
                </div>

                {/* PROGRESS ENGINE */}
                <div className="relative w-64 md:w-80 h-[1px] bg-white/10 overflow-hidden">
                  <motion.div
                    initial={{ left: '-100%' }}
                    animate={{ left: '100%' }}
                    transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute inset-0 w-1/3 bg-gradient-to-r from-transparent via-indigo-500 to-transparent will-change-[left]"
                  />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: '100%' }}
                    transition={{ duration: 3.5, ease: "linear" }}
                    className="absolute inset-0 bg-indigo-500/30 will-change-[width]"
                  />
                </div>
              </motion.div>
            </div>

            {/* FOOTER NODE */}
            <motion.div
              variants={itemVariants}
              className="mt-12 md:mt-20 flex flex-col items-center space-y-3"
            >
              <div className="flex items-center space-x-3 opacity-40">
                <Smartphone className="w-3 h-3 text-white" />
                <span className="text-white text-[9px] font-bold tracking-[0.5em] uppercase">
                  Synchronizing Secure Session
                </span>
              </div>
              
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 3.5, duration: 1 }}
                className="flex items-center space-x-2"
              >
                <span className="text-[10px] text-indigo-300/50 font-medium tracking-wider">
                  Developed with passion by
                </span>
                <motion.span 
                  animate={{ 
                    color: ['#818cf8', '#c084fc', '#818cf8'],
                  }}
                  transition={{ duration: 4, repeat: Infinity }}
                  className="text-[11px] font-black text-indigo-400 tracking-[0.2em] uppercase"
                >
                  Prowhiz
                </motion.span>
              </motion.div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const Module = ({ icon: Icon, pos, startPos, delay, color }) => (
  <motion.div
    initial={{ 
      x: startPos?.x || 0, 
      y: startPos?.y || 0, 
      scale: 0.3, 
      opacity: 0, 
      rotate: -45 
    }}
    animate={{ 
      x: 0, 
      y: 0, 
      scale: 1, 
      opacity: 1, 
      rotate: 0 
    }}
    transition={{ 
      delay, 
      duration: 1.5, 
      type: "spring", 
      stiffness: 70,
      damping: 12
    }}
    className={`absolute ${pos} z-20 p-2 md:p-3 bg-[#1e293b]/95 backdrop-blur-3xl rounded-xl md:rounded-2xl border border-white/20 shadow-2xl will-change-transform`}
  >
    <motion.div
      animate={{ 
        y: [0, -5, 0],
        rotate: [0, 5, 0]
      }}
      transition={{ 
        duration: 4 + Math.random() * 2, 
        repeat: Infinity, 
        ease: "easeInOut",
        delay: delay + 1
      }}
    >
      <Icon className={`w-4 h-4 md:w-5 md:h-5 ${color}`} />
    </motion.div>
  </motion.div>
);

const StatusItem = ({ icon: Icon, label, delay }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    transition={{ delay, duration: 0.5 }}
    className="flex items-center space-x-1.5 md:space-x-2 will-change-opacity"
  >
    <div className="w-1 h-1 md:w-1.5 md:h-1.5 rounded-full bg-emerald-500 animate-pulse" />
    <span className="text-[8px] md:text-[10px] font-mono text-indigo-200/50 uppercase tracking-widest">{label}</span>
  </motion.div>
);

export default SplashScreen;
