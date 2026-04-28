import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Hammer, Wrench, Settings, Coffee, Sparkles, Rocket, 
    Ghost, Stars, Moon, Sun, Cloud, MousePointer2, 
    Zap, Heart, Shield, Terminal, Boxes, Cpu, ShieldCheck
} from 'lucide-react';

const MaintenancePage = ({ onAdminAccess, endTime }) => {
    const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
    const [currentStep, setCurrentStep] = useState(0);
    const [timeLeft, setTimeLeft] = useState(null);
    const [bgElements, setBgElements] = useState([]);
    const [stars, setStars] = useState([]);
    const [collectedGems, setCollectedGems] = useState(0);
    const [storyProgress, setStoryProgress] = useState(0);
    const [particles, setParticles] = useState([]);
    const containerRef = useRef(null);

    const steps = [
        {
            title: "The Great Transformation",
            story: "Our digital architects have discovered a hidden realm of pure efficiency. We're currently weaving its essence into our code.",
            description: "Restructuring the cosmic fabric of the application.",
            icon: <Sparkles className="w-16 h-16 text-yellow-400" />,
            color: "from-yellow-400/20 to-orange-500/20",
            accent: "text-yellow-400"
        },
        {
            title: "Pixel Polishing Ritual",
            story: "Every pixel is being hand-polished by our expert UI sprites to ensure they glow with absolute perfection.",
            description: "Refining visual clarity and interface harmony.",
            icon: <Hammer className="w-16 h-16 text-blue-400" />,
            color: "from-blue-400/20 to-indigo-500/20",
            accent: "text-blue-400"
        },
        {
            title: "Igniting the Core",
            story: "We're fueling the main database engines with high-octane innovation. Stability levels are reaching 99.99%.",
            description: "Optimizing backend throughput and response times.",
            icon: <Zap className="w-16 h-16 text-purple-400" />,
            color: "from-purple-400/20 to-pink-500/20",
            accent: "text-purple-400"
        },
        {
            title: "The Final Sync",
            story: "The stars are aligning. We're performing the final handshake between our servers and the future.",
            description: "Deploying latest security patches and features.",
            icon: <Rocket className="w-16 h-16 text-emerald-400" />,
            color: "from-emerald-400/20 to-teal-500/20",
            accent: "text-emerald-400"
        }
    ];

    useEffect(() => {
        if (!endTime) return;

        const updateTimer = () => {
            const now = Date.now();
            const difference = endTime - now;

            if (difference <= 0) {
                setTimeLeft({ h: '00', m: '00', s: '00' });
                return;
            }

            const h = Math.floor(difference / (1000 * 60 * 60));
            const m = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
            const s = Math.floor((difference % (1000 * 60)) / 1000);

            setTimeLeft({
                h: h.toString().padStart(2, '0'),
                m: m.toString().padStart(2, '0'),
                s: s.toString().padStart(2, '0')
            });
        };

        updateTimer();
        const timer = setInterval(updateTimer, 1000);
        return () => clearInterval(timer);
    }, [endTime]);

    useEffect(() => {
        const isMobile = window.innerWidth < 768;
        const elements = [...Array(isMobile ? 8 : 15)].map((_, i) => ({
            id: i,
            x: [Math.random() * window.innerWidth, Math.random() * window.innerWidth],
            y: [Math.random() * window.innerHeight, Math.random() * window.innerHeight],
            scale: [1, 1.8, 1],
            opacity: [0.05, 0.15, 0.05],
            duration: 15 + Math.random() * 25,
            width: Math.random() * (isMobile ? 200 : 400) + 100,
            height: Math.random() * (isMobile ? 200 : 400) + 100,
            rotate: [0, 180, 360]
        }));
        setBgElements(elements);

        const starElements = [...Array(isMobile ? 30 : 60)].map((_, i) => ({
            id: i,
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            size: Math.random() * 2 + 1,
            duration: 2 + Math.random() * 4,
            delay: Math.random() * 5
        }));
        setStars(starElements);

        const particleElements = [...Array(isMobile ? 3 : 5)].map((_, i) => ({
            id: i,
            initialX: Math.random() * window.innerWidth,
            initialY: Math.random() * window.innerHeight,
            animateX: [null, Math.random() * window.innerWidth, Math.random() * window.innerWidth],
            animateY: [null, Math.random() * window.innerHeight, Math.random() * window.innerHeight],
            duration: 10 + Math.random() * 10
        }));
        setParticles(particleElements);

        const interval = setInterval(() => {
            setCurrentStep((prev) => (prev + 1) % steps.length);
        }, 8000);
        return () => clearInterval(interval);
    }, []);

    const lastMove = useRef(0);
    const handleMouseMove = (e) => {
        const now = Date.now();
        if (now - lastMove.current < 32) return; // ~30fps throttle
        lastMove.current = now;

        const { clientX, clientY } = e;
        setMousePos({ x: clientX, y: clientY });
        
        // Dynamic story progress based on mouse movement
        setStoryProgress(prev => Math.min(prev + 0.05, 100));
    };

    const handleGemClick = () => {
        setCollectedGems(prev => prev + 1);
    };

    return (
        <div 
            ref={containerRef}
            className="fixed inset-0 z-[9999] bg-[#020617] text-white flex flex-col items-center justify-center overflow-hidden select-none font-sans"
            onMouseMove={handleMouseMove}
        >
            {/* Ambient Background Audio Hint (Visual Only) */}
            <style>
                {`
                    .glow-text {
                        text-shadow: 0 0 10px rgba(16, 185, 129, 0.5), 0 0 20px rgba(16, 185, 129, 0.3);
                    }
                `}
            </style>
            <div className="absolute top-8 left-8 flex items-center gap-2 opacity-30 text-xs tracking-[0.2em] font-light">
                <div className="flex gap-1 items-end h-3">
                    <motion.div animate={{ height: [4, 12, 6, 10, 4] }} transition={{ repeat: Infinity, duration: 1.2 }} className="w-0.5 bg-blue-400" />
                    <motion.div animate={{ height: [8, 4, 10, 6, 8] }} transition={{ repeat: Infinity, duration: 1.5 }} className="w-0.5 bg-blue-400" />
                    <motion.div animate={{ height: [6, 10, 4, 12, 6] }} transition={{ repeat: Infinity, duration: 1.0 }} className="w-0.5 bg-blue-400" />
                </div>
                <span>AMBIENT FREQUENCY: OPTIMIZING</span>
            </div>

            {/* Animated Background Blobs */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.1 }}
                    className="absolute inset-0 flex items-center justify-center select-none"
                >
                    <h1 className="text-[20vw] font-black tracking-tighter text-white leading-none opacity-20 pointer-events-none" style={{ WebkitTextStroke: '2px rgba(255,255,255,0.5)', color: 'transparent' }}>
                        MAINTENANCE
                    </h1>
                </motion.div>
                <motion.div 
                    animate={{ 
                        x: [0, -10, 10, 0],
                        opacity: [0.03, 0.06, 0.03]
                    }}
                    transition={{ duration: 0.5, repeat: Infinity, repeatType: "mirror" }}
                    className="absolute inset-0 flex items-center justify-center select-none mix-blend-overlay"
                >
                    <h1 className="text-[25vw] font-black tracking-tighter text-blue-500 leading-none opacity-20 pointer-events-none uppercase">
                        MAINTENANCE
                    </h1>
                </motion.div>
                {bgElements.map((el) => (
                    <motion.div
                        key={el.id}
                        className="absolute rounded-full blur-[60px] md:blur-[120px]"
                        style={{
                            width: el.width,
                            height: el.height,
                            background: `radial-gradient(circle, rgba(59, 130, 246, 0.1) 0%, transparent 70%)`
                        }}
                        animate={{
                            x: el.x,
                            y: el.y,
                            scale: el.scale,
                            rotate: el.rotate
                        }}
                        transition={{
                            duration: el.duration,
                            repeat: Infinity,
                            ease: "linear"
                        }}
                    />
                ))}
            </div>

            {/* Parallax Stars */}
            <div className="absolute inset-0 pointer-events-none">
                {stars.map((star) => (
                    <motion.div
                        key={star.id}
                        className="absolute bg-white rounded-full"
                        style={{
                            left: star.left,
                            top: star.top,
                            width: star.size,
                            height: star.size,
                            boxShadow: '0 0 10px rgba(255, 255, 255, 0.5)'
                        }}
                        animate={{
                            opacity: [0.2, 0.8, 0.2],
                            scale: [1, 1.5, 1],
                            x: (mousePos.x - window.innerWidth / 2) * (star.size * 0.01),
                            y: (mousePos.y - window.innerHeight / 2) * (star.size * 0.01),
                        }}
                        transition={{
                            opacity: { duration: star.duration, repeat: Infinity, delay: star.delay },
                            scale: { duration: star.duration, repeat: Infinity, delay: star.delay },
                            x: { type: 'spring', damping: 50, stiffness: 100 },
                            y: { type: 'spring', damping: 50, stiffness: 100 }
                        }}
                    />
                ))}
            </div>

            {/* Interactive Cursor Light */}
            <motion.div 
                className="fixed w-[500px] h-[500px] bg-blue-600/5 rounded-full blur-[120px] pointer-events-none z-0"
                animate={{
                    x: mousePos.x - 250,
                    y: mousePos.y - 250
                }}
                transition={{ type: 'spring', damping: 40, stiffness: 150, mass: 0.8 }}
            />

            {/* Main Interactive Story Content */}
            <div className="relative z-10 w-full max-w-6xl px-6 flex flex-col items-center">
                
                <motion.div
                    initial={{ opacity: 0, y: -50 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-4 text-blue-500 font-mono text-sm tracking-[0.5em] font-bold uppercase"
                >
                    System Status: Upgrading
                </motion.div>

                <div className="relative mb-6 md:mb-8 group overflow-hidden">
                    <motion.div
                        animate={{ x: [-1, 1, -1], opacity: [0.2, 0.4, 0.2] }}
                        transition={{ duration: 0.5, repeat: Infinity }}
                        className="absolute inset-0 text-red-500 font-black text-5xl md:text-9xl blur-[1px] md:blur-[2px] opacity-30 select-none pointer-events-none translate-x-0.5"
                    >
                        MAINTENANCE
                    </motion.div>
                    <motion.div
                        animate={{ x: [1, -1, 1], opacity: [0.2, 0.4, 0.2] }}
                        transition={{ duration: 0.7, repeat: Infinity }}
                        className="absolute inset-0 text-cyan-500 font-black text-5xl md:text-9xl blur-[1px] md:blur-[2px] opacity-30 select-none pointer-events-none -translate-x-0.5"
                    >
                        MAINTENANCE
                    </motion.div>
                    <h1 className="relative text-5xl md:text-9xl font-black tracking-tighter text-white leading-none z-10 drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]">
                        MAINTENANCE
                        <motion.div 
                            animate={{ top: ['0%', '100%', '0%'] }}
                            transition={{ duration: 5, repeat: Infinity, ease: "linear" }}
                            className="absolute left-0 right-0 h-[1px] md:h-[2px] bg-blue-400 shadow-[0_0_10px_#60a5fa] z-20 opacity-50"
                        />
                    </h1>
                </div>

                {/* Floating Central Icon */}
                <motion.div
                    initial={{ scale: 0, rotate: -20 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', damping: 15, stiffness: 100 }}
                    className="relative mb-8 md:mb-12 group cursor-pointer"
                    whileHover={{ scale: 1.05 }}
                    onClick={handleGemClick}
                >
                    <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full scale-150 animate-pulse" />
                    <div className="relative p-6 md:p-8 bg-white/5 backdrop-blur-2xl rounded-full border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.3)] overflow-hidden">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={currentStep}
                                initial={{ opacity: 0, scale: 0.5, rotate: 45 }}
                                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                                exit={{ opacity: 0, scale: 1.5, rotate: -45 }}
                                transition={{ type: 'spring', damping: 12 }}
                            >
                                {React.cloneElement(steps[currentStep].icon, { className: "w-10 h-10 md:w-16 md:h-16 " + steps[currentStep].accent })}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </motion.div>

                {/* Story Text */}
                <div className="text-center max-w-2xl mb-8 md:mb-12 min-h-[140px] md:min-h-[180px] flex flex-col items-center">
                    <motion.h2 
                        key={`title-${currentStep}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="text-xl md:text-4xl font-bold mb-3 md:mb-4 tracking-tight px-4"
                    >
                        <span className={`bg-gradient-to-r ${steps[currentStep].color} bg-clip-text text-transparent`}>
                            {steps[currentStep].title}
                        </span>
                    </motion.h2>

                    <AnimatePresence mode="wait">
                        <motion.div
                            key={currentStep}
                            initial={{ opacity: 0, filter: 'blur(10px)' }}
                            animate={{ opacity: 1, filter: 'blur(0px)' }}
                            exit={{ opacity: 0, filter: 'blur(10px)' }}
                            transition={{ duration: 0.8 }}
                            className="space-y-4 px-6"
                        >
                            <p className="text-base md:text-xl font-medium text-slate-300 leading-relaxed">
                                {steps[currentStep].story}
                            </p>
                        </motion.div>
                    </AnimatePresence>
                </div>

                {/* Futuristic Countdown Timer */}
                {timeLeft && (
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="mb-8 md:mb-12 relative scale-90 md:scale-100"
                    >
                        <div className="absolute -inset-4 bg-emerald-500/10 blur-2xl rounded-full animate-pulse" />
                        <div className="relative flex items-center gap-3 md:gap-4 bg-black/40 backdrop-blur-3xl border border-emerald-500/30 px-6 md:px-8 py-3 md:py-4 rounded-2xl shadow-[0_0_30px_rgba(16,185,129,0.1)]">
                            <div className="flex flex-col items-center">
                                <span className="text-2xl md:text-3xl font-mono font-black text-emerald-400 tracking-tighter glow-text">
                                    {timeLeft.h}
                                </span>
                                <span className="text-[8px] md:text-[10px] font-bold text-emerald-500/50 uppercase tracking-[0.2em]">Hours</span>
                            </div>
                            <div className="text-xl md:text-2xl font-mono text-emerald-500/30 animate-pulse">:</div>
                            <div className="flex flex-col items-center">
                                <span className="text-2xl md:text-3xl font-mono font-black text-emerald-400 tracking-tighter glow-text">
                                    {timeLeft.m}
                                </span>
                                <span className="text-[8px] md:text-[10px] font-bold text-emerald-500/50 uppercase tracking-[0.2em]">Mins</span>
                            </div>
                            <div className="text-xl md:text-2xl font-mono text-emerald-500/30 animate-pulse">:</div>
                            <div className="flex flex-col items-center">
                                <span className="text-2xl md:text-3xl font-mono font-black text-emerald-400 tracking-tighter glow-text">
                                    {timeLeft.s}
                                </span>
                                <span className="text-[8px] md:text-[10px] font-bold text-emerald-500/50 uppercase tracking-[0.2em]">Secs</span>
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* Rich Progress Section */}
                <div className="w-full max-w-md space-y-6 md:space-y-8 px-6">
                    {/* Step Indicators */}
                    <div className="flex gap-2 md:gap-4 justify-center">
                        {steps.map((step, i) => (
                            <motion.div
                                key={i}
                                className={`relative h-1.5 md:h-2 rounded-full cursor-pointer overflow-hidden bg-white/5 transition-all duration-500 ${
                                    i === currentStep ? 'w-16 md:w-32' : 'w-6 md:w-10'
                                }`}
                                onClick={() => setCurrentStep(i)}
                            >
                                <motion.div 
                                    className={`absolute inset-0 bg-gradient-to-r ${step.color}`}
                                    initial={{ x: '-100%' }}
                                    animate={{ x: i === currentStep ? '0%' : i < currentStep ? '0%' : '-100%' }}
                                    transition={{ duration: 0.5 }}
                                />
                            </motion.div>
                        ))}
                    </div>

                    {/* Interactive Stats */}
                    <div className="grid grid-cols-3 gap-3 md:gap-6 pt-6 md:pt-8 border-t border-white/5">
                        <div className="text-center space-y-1">
                            <div className="flex justify-center mb-1 md:mb-2"><Boxes className="w-3 h-3 md:w-4 md:h-4 text-blue-400 opacity-50" /></div>
                            <div className="text-[8px] md:text-xs text-slate-500 font-bold tracking-widest uppercase">Innovation</div>
                            <div className="text-base md:text-xl font-mono text-blue-400">{collectedGems}</div>
                        </div>
                        <div className="text-center space-y-1">
                            <div className="flex justify-center mb-1 md:mb-2"><Terminal className="w-3 h-3 md:w-4 md:h-4 text-purple-400 opacity-50" /></div>
                            <div className="text-[8px] md:text-xs text-slate-500 font-bold tracking-widest uppercase">System Flux</div>
                            <div className="text-base md:text-xl font-mono text-purple-400">{Math.floor(storyProgress)}%</div>
                        </div>
                        <div className="text-center space-y-1">
                            <div className="flex justify-center mb-1 md:mb-2"><Cpu className="w-3 h-3 md:w-4 md:h-4 text-emerald-400 opacity-50" /></div>
                            <div className="text-[8px] md:text-xs text-slate-500 font-bold tracking-widest uppercase">ETA</div>
                            <div className="text-base md:text-xl font-mono text-emerald-400">
                                {timeLeft ? `${timeLeft.h}:${timeLeft.m}` : 'Soon'}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Staff Access Button - Centered and Prominent */}
            <motion.div
                className="absolute bottom-10 left-1/2 transform -translate-x-1/2 z-50"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.5, duration: 0.5 }}
            >
                <button
                    onClick={onAdminAccess}
                    className="group relative px-6 py-3 bg-gradient-to-r from-blue-500/20 to-purple-500/20 hover:from-blue-500/30 hover:to-purple-500/30 backdrop-blur-md border border-white/20 hover:border-white/40 rounded-full text-xs tracking-[0.3em] font-bold text-white/70 hover:text-white transition-all shadow-[0_0_30px_rgba(59,130,246,0.3)] hover:shadow-[0_0_50px_rgba(59,130,246,0.5)]"
                >
                    <span className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-500/10 to-purple-500/10 animate-pulse" />
                    <ShieldCheck className="w-4 h-4 inline-block mr-2 group-hover:text-blue-400 transition-colors" />
                    STAFF ACCESS
                </button>
            </motion.div>

            <motion.div 
                className="absolute bottom-6 md:bottom-10 left-6 md:left-10 hidden sm:flex flex-col gap-2 scale-90 md:scale-100"
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 5, repeat: Infinity }}
            >
                <div className="flex items-center gap-3 text-white/20">
                    <Coffee className="w-4 h-4" />
                    <span className="text-[10px] tracking-[0.3em] font-light italic">BREWING EXCELLENCE...</span>
                </div>
            </motion.div>

            {/* Custom Interactive Elements (Floating Particles) */}
            {particles.map((p) => (
                <motion.div
                    key={`particle-${p.id}`}
                    className="absolute w-2 h-2 rounded-full bg-blue-400/30 blur-sm pointer-events-auto cursor-crosshair"
                    initial={{ 
                        x: p.initialX, 
                        y: p.initialY 
                    }}
                    animate={{
                        x: p.animateX,
                        y: p.animateY,
                        opacity: [0, 0.5, 0]
                    }}
                    transition={{
                        duration: p.duration,
                        repeat: Infinity,
                    }}
                    whileHover={{ scale: 3, backgroundColor: 'rgba(59, 130, 246, 0.8)' }}
                    onClick={handleGemClick}
                />
            ))}

            <style dangerouslySetInnerHTML={{ __html: `
                @keyframes orbit {
                    from { transform: rotate(0deg) translateX(100px) rotate(0deg); }
                    to { transform: rotate(360deg) translateX(100px) rotate(-360deg); }
                }
                .cursor-glow {
                    mix-blend-mode: soft-light;
                }
            `}} />
        </div>
    );
};

export default MaintenancePage;
