import React, { useState, useEffect } from 'react';
import { AlertTriangle, AlertCircle, X, CloudRain, Flame, Users, Shield, Clock, MapPin, Sun, Wind } from 'lucide-react';
import { listenToUnfortunateEvents } from '../unfortunateEventService';

const UnfortunateEventAlert = () => {
  const [activeAlert, setActiveAlert] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [animationType, setAnimationType] = useState(null); // 'rain', 'heat', 'rally'

  useEffect(() => {
    const unsubscribe = listenToUnfortunateEvents((events) => {
      if (events && events.length > 0) {
        const now = Date.now();
        
        // Find the most recent active event (within validity period)
        const activeEvents = events.filter(event => {
          // Check if event has validUntil and current time is before it
          if (event.validUntil) {
            const validUntilTime = new Date(event.validUntil).getTime();
            return now < validUntilTime;
          }
          // Fallback: if no validUntil, use 1 hour from creation (backward compatibility)
          const oneHourAgo = Date.now() - (60 * 60 * 1000);
          return event.timestamp > oneHourAgo;
        });
        
        if (activeEvents.length > 0) {
          // Get the most recent active event
          const latestActiveEvent = activeEvents.sort((a, b) => b.timestamp - a.timestamp)[0];
          setActiveAlert(latestActiveEvent);
          setShowModal(true);
          determineAnimation(latestActiveEvent.description);
        } else {
          setActiveAlert(null);
          setAnimationType(null);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const determineAnimation = (description) => {
    const desc = description.toLowerCase();
    // Check heat first as it should take priority
    if (desc.includes('extreme heat') || desc.includes('heatwave') || desc.includes('fire') || desc.includes('very heat') || desc.includes('high temperature') || desc.includes('very hot') || desc.includes('heat')) {
      setAnimationType('heat');
    } else if (desc.includes('rain') || desc.includes('storm') || desc.includes('flooded') || desc.includes('flood')) {
      setAnimationType('rain');
    } else if (desc.includes('rally') || desc.includes('strike') || desc.includes('protest')) {
      setAnimationType('rally');
    } else {
      // General animation for unknown event types
      setAnimationType('general');
    }
  };

  const calculateTimeRemaining = (validUntilDate) => {
    try {
      const validUntilTime = new Date(validUntilDate).getTime();
      const now = Date.now();
      const difference = validUntilTime - now;
      
      if (difference <= 0) {
        return 'Expired';
      }
      
      const hours = Math.floor(difference / (1000 * 60 * 60));
      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      
      if (hours > 0) {
        return `${hours}h ${minutes}m remaining`;
      } else {
        return `${minutes}m remaining`;
      }
    } catch (error) {
      console.error('Error calculating time remaining:', error);
      return 'Unknown duration';
    }
  };

  const getSeverityStyles = (severity) => {
    switch (severity) {
      case 'high':
        return {
          bg: 'bg-red-600',
          text: 'text-white',
          accent: 'bg-red-700',
          border: 'border-red-400',
          icon: <AlertTriangle className="w-8 h-8 text-white animate-pulse" />
        };
      case 'medium':
        return {
          bg: 'bg-orange-500',
          text: 'text-white',
          accent: 'bg-orange-600',
          border: 'border-orange-300',
          icon: <AlertCircle className="w-8 h-8 text-white" />
        };
      default:
        return {
          bg: 'bg-blue-600',
          text: 'text-white',
          accent: 'bg-blue-700',
          border: 'border-blue-400',
          icon: <Shield className="w-8 h-8 text-white" />
        };
    }
  };

  if (!activeAlert && !animationType) return null;

  const styles = activeAlert ? getSeverityStyles(activeAlert.severity) : null;

  return (
    <>
      {/* Global Dashboard Animations */}
      {animationType === 'rain' && (
        <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
          {[...Array(50)].map((_, i) => (
            <div 
              key={i} 
              className="absolute bg-blue-400/30 w-[2px] h-[20px] rounded-full animate-fall"
              style={{
                left: `${Math.random() * 100}%`,
                top: `-${Math.random() * 100}%`,
                animationDuration: `${0.5 + Math.random() * 0.5}s`,
                animationDelay: `${Math.random() * 2}s`
              }}
            />
          ))}
          <style dangerouslySetInnerHTML={{ __html: `
            @keyframes fall {
              to { transform: translateY(100vh); }
            }
            .animate-fall {
              animation-name: fall;
              animation-timing-function: linear;
              animation-iteration-count: infinite;
            }
          `}} />
        </div>
      )}

      {animationType === 'heat' && (
        <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
          {/* Sun in top right corner */}
          <div className="absolute top-[-50px] right-[-50px] w-64 h-64 animate-spin-slow">
            <div className="w-full h-full rounded-full bg-gradient-to-br from-yellow-400 via-orange-500 to-red-500 animate-pulse shadow-2xl" style={{ boxShadow: '0 0 100px 50px rgba(255,165,0,0.5)' }} />
          </div>
          {/* Blazing winds */}
          {[...Array(15)].map((_, i) => (
            <div 
              key={i}
              className="absolute animate-blazing"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 3}s`,
                animationDuration: `${2 + Math.random() * 2}s`
              }}
            >
              <Wind className="w-8 h-8 text-orange-500/40" />
            </div>
          ))}
          {/* Heat overlay */}
          <div className="absolute inset-0 bg-gradient-to-b from-orange-500/20 via-yellow-500/10 to-transparent" />
          <style dangerouslySetInnerHTML={{ __html: `
            @keyframes spin-slow {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
            .animate-spin-slow {
              animation: spin-slow 20s infinite linear;
            }
            @keyframes blazing {
              0% { transform: translateX(-100px) scaleX(1); opacity: 0; }
              50% { opacity: 1; }
              100% { transform: translateX(100vw) scaleX(1); opacity: 0; }
            }
            .animate-blazing {
              animation: blazing 4s infinite ease-in-out;
            }
          `}} />
        </div>
      )}

      {animationType === 'rally' && (
        <div className="fixed bottom-0 left-0 right-0 pointer-events-none z-[9999] flex justify-around items-end overflow-hidden h-32">
          {[...Array(20)].map((_, i) => (
            <div 
              key={i}
              className="animate-bounce-slow"
              style={{
                animationDelay: `${Math.random() * 2}s`,
                marginBottom: `-${Math.random() * 20}px`
              }}
            >
              <Users className="w-12 h-12 text-gray-800/20" />
            </div>
          ))}
          <style dangerouslySetInnerHTML={{ __html: `
            @keyframes bounce-slow {
              0%, 100% { transform: translateY(0); }
              50% { transform: translateY(-20px); }
            }
            .animate-bounce-slow {
              animation: bounce-slow 2s infinite ease-in-out;
            }
          `}} />
        </div>
      )}

      {/* General animation for unknown event types */}
      {animationType === 'general' && (
        <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
          {/* Pulsing alert circles */}
          {[...Array(8)].map((_, i) => (
            <div 
              key={i}
              className="absolute animate-ping-slow"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 2}s`
              }}
            >
              <AlertCircle className="w-6 h-6 text-yellow-500/60" />
            </div>
          ))}
          {/* Background pulse */}
          <div className="absolute inset-0 bg-yellow-500/5 animate-pulse" />
          <style dangerouslySetInnerHTML={{ __html: `
            @keyframes ping-slow {
              0%, 100% { transform: scale(1); opacity: 1; }
              50% { transform: scale(1.5); opacity: 0.5; }
            }
            .animate-ping-slow {
              animation: ping-slow 2s infinite ease-in-out;
            }
          `}} />
        </div>
      )}

      {/* Modern Alert Modal */}
      {showModal && activeAlert && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className={`relative w-full max-w-lg ${styles.bg} rounded-[2rem] shadow-2xl overflow-hidden border-4 ${styles.border} transform transition-all animate-in zoom-in-95 duration-300`}>
            {/* Glossy overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent pointer-events-none"></div>
            
            <button 
              onClick={() => setShowModal(false)}
              className="absolute top-6 right-6 p-2 rounded-full bg-black/10 hover:bg-black/20 text-white transition-colors z-10"
            >
              <X className="w-6 h-6" />
            </button>

            <div className="p-8">
              <div className="flex items-center gap-6 mb-8">
                <div className={`${styles.accent} p-4 rounded-2xl shadow-inner`}>
                  {styles.icon}
                </div>
                <div>
                  <h2 className="text-3xl font-black text-white leading-tight uppercase tracking-tighter">
                    Emergency Alert
                  </h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-3 py-1 bg-white/20 rounded-full text-[10px] font-bold uppercase tracking-widest text-white">
                      Severity: {activeAlert.severity}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-md rounded-3xl p-6 border border-white/20 mb-8 shadow-xl">
                <h3 className="text-xl font-bold text-white mb-3">{activeAlert.title}</h3>
                <p className="text-white/90 leading-relaxed text-lg italic">
                  "{activeAlert.description}"
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center gap-3 bg-black/10 p-4 rounded-2xl">
                  <MapPin className="w-5 h-5 text-white/70" />
                  <div className="overflow-hidden">
                    <p className="text-[10px] uppercase font-bold text-white/50">Location</p>
                    <p className="text-sm font-bold text-white truncate">{activeAlert.location || 'Campus Wide'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-black/10 p-4 rounded-2xl">
                  <Clock className="w-5 h-5 text-white/70" />
                  <div className="overflow-hidden">
                    <p className="text-[10px] uppercase font-bold text-white/50">Reported At</p>
                    <p className="text-sm font-bold text-white">
                      {new Date(activeAlert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              </div>

             {/* Validity Countdown */}
             {activeAlert.validUntil && (
               <div className="mt-4 bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/20">
                 <div className="flex items-center justify-between">
                   <div className="flex items-center gap-2">
                     <Clock className="w-4 h-4 text-white/70" />
                     <p className="text-[10px] uppercase font-bold text-white/50">Alert Valid Until</p>
                   </div>
                   <div className="text-right">
                     <p className="text-sm font-bold text-white">
                       {new Date(activeAlert.validUntil).toLocaleString([], {
                         month: 'short',
                         day: 'numeric',
                         hour: '2-digit',
                         minute: '2-digit'
                       })}
                     </p>
                     <p className="text-xs text-white/80">
                       {calculateTimeRemaining(activeAlert.validUntil)}
                     </p>
                   </div>
                 </div>
               </div>
             )}

              <button 
                onClick={() => setShowModal(false)}
                className="w-full mt-8 bg-white text-gray-900 py-5 rounded-2xl font-black text-lg uppercase tracking-widest hover:bg-opacity-90 active:scale-95 transition-all shadow-xl"
              >
                Understood
              </button>
            </div>

            {/* Bottom pulsing bar */}
            <div className={`h-2 w-full ${styles.accent} animate-pulse`}></div>
          </div>
        </div>
      )}
    </>
  );
};

export default UnfortunateEventAlert;
