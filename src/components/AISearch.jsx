import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Sparkles, X, ArrowRight, User, BookOpen, Calendar, MessageCircle, Settings, Award, Archive, Smartphone, Scan, TrendingUp, ShieldAlert, Lock, Headset, AlertTriangle, Send, Loader2 } from 'lucide-react';
import { findRelevantTab } from '../groqService';

const AISearch = ({ isOpen, onClose, tabs, activeTab, onTabChange, searchData }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isAiSearching, setIsAiSearching] = useState(false);
  const [aiRecommendation, setAiRecommendation] = useState(null);
  const inputRef = useRef(null);
  const debounceTimer = useRef(null);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setAiRecommendation(null);
      return;
    }

    const q = query.toLowerCase();
    const newResults = [];

    // 1. Search Tabs (including keywords)
    tabs.forEach(tab => {
      const isMatch = tab.label.toLowerCase().includes(q) || 
                      (tab.keywords && tab.keywords.some(k => k.toLowerCase().includes(q)));
      
      if (isMatch) {
        newResults.push({
          type: 'tab',
          id: tab.id,
          label: tab.label,
          icon: tab.icon,
          category: 'Navigation'
        });
      }
    });

    // 2. Search Students
    if (searchData.students) {
      searchData.students.forEach(student => {
        if (student.name?.toLowerCase().includes(q) || student.enrollmentNo?.toLowerCase().includes(q)) {
          newResults.push({
            type: 'student',
            id: student.uid || student.enrollmentNo,
            label: student.name,
            subLabel: student.enrollmentNo,
            icon: User,
            category: 'Students',
            tabId: 'students'
          });
        }
      });
    }

    // 3. Search Classes/Schedule
    if (searchData.classes) {
      searchData.classes.forEach(cls => {
        if (cls.subject?.toLowerCase().includes(q) || cls.roomNumber?.toLowerCase().includes(q)) {
          newResults.push({
            type: 'class',
            id: cls.id || cls.subject,
            label: cls.subject,
            subLabel: `Room ${cls.roomNumber || cls.location} - ${cls.startTime || ''}`,
            icon: BookOpen,
            category: 'Classes',
            tabId: 'classes'
          });
        }
      });
    }

    // 4. Search Archive
    if (searchData.archivedStudents) {
      searchData.archivedStudents.forEach(student => {
        if (student.name?.toLowerCase().includes(q) || student.enrollmentNo?.toLowerCase().includes(q)) {
          newResults.push({
            type: 'archive',
            id: student.uid,
            label: student.name,
            subLabel: 'Archived',
            icon: Archive,
            category: 'Archived Students',
            tabId: 'archived'
          });
        }
      });
    }

    setResults(newResults.slice(0, 10));

    // AI Search Debounce
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    
    if (query.trim().length >= 3) {
      debounceTimer.current = setTimeout(async () => {
        setIsAiSearching(true);
        try {
          const tabId = await findRelevantTab(query, tabs);
          if (tabId) {
            const tab = tabs.find(t => t.id === tabId);
            if (tab) {
              setAiRecommendation({
                type: 'tab',
                id: tab.id,
                label: tab.label,
                icon: tab.icon,
                category: 'AI Recommended',
                isAi: true
              });
            }
          } else {
            setAiRecommendation(null);
          }
        } catch (error) {
          console.error('AI search failed:', error);
        } finally {
          setIsAiSearching(false);
        }
      }, 600);
    } else {
      setAiRecommendation(null);
    }

  }, [query, tabs, searchData]);

  // Combine results with AI recommendation at the top
  const finalResults = React.useMemo(() => {
    let combined = [...results];
    if (aiRecommendation) {
      // Avoid duplicate tabs
      combined = combined.filter(r => !(r.type === 'tab' && r.id === aiRecommendation.id));
      combined.unshift(aiRecommendation);
    }
    return combined;
  }, [results, aiRecommendation]);

  const handleSelect = (result) => {
    if (result.type === 'tab') {
      onTabChange(result.id);
    } else if (result.tabId) {
      onTabChange(result.tabId);
      // We could potentially pass the student/class info to the tab, 
      // but for now just switching tabs is the core requirement.
    }
    onClose();
    setQuery('');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-md z-[1000] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl bg-white dark:bg-gray-900 rounded-[2rem] shadow-2xl z-[1001] overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Perimeter Animated Line */}
              <div className="absolute inset-0 z-50 pointer-events-none">
                <div className="ai-perimeter-line"></div>
              </div>

              {/* Animated AI Gradient Background */}
              <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
                <div className="ai-gradient-bg opacity-20 dark:opacity-30"></div>
                <div className="ai-splash ai-splash-1"></div>
                <div className="ai-splash ai-splash-2"></div>
                <div className="absolute inset-0 bg-white/60 dark:bg-gray-900/60 backdrop-blur-[4px]"></div>
              </div>

              <div className="relative p-5 sm:p-6 flex flex-col h-full z-10">
                <div className={`flex items-center gap-3 ${query.trim() !== '' ? 'border-b border-gray-100 dark:border-gray-800 pb-4 mb-4' : ''}`}>
                  <div className="relative flex-shrink-0">
                    <div className="p-2.5 bg-indigo-100 dark:bg-indigo-900/50 rounded-xl ai-pulse-slow">
                      {isAiSearching ? (
                        <Loader2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 animate-spin" />
                      ) : (
                        <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                      )}
                    </div>
                  </div>
                  <input
                    ref={inputRef}
                    type="text"
                    placeholder="Ask AI to find anything..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="flex-1 bg-transparent text-lg sm:text-xl font-semibold outline-none text-gray-900 dark:text-white placeholder-gray-400"
                  />
                  <button 
                    onClick={onClose} 
                    className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-all hover:rotate-90 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {query.trim() !== '' && (
                  <div className="overflow-y-auto custom-scrollbar flex-1 pr-2 -mr-2">
                    {finalResults.length > 0 ? (
                      <div className="space-y-2 pb-4">
                        {finalResults.map((result, idx) => (
                          <motion.button
                            key={`${result.type}-${result.id}-${idx}`}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.05 }}
                            onClick={() => handleSelect(result)}
                            className={`w-full flex items-center justify-between p-4 rounded-[1.2rem] transition-all group border active:scale-[0.98] ${
                              result.isAi 
                                ? 'bg-indigo-50/80 dark:bg-indigo-900/20 border-indigo-200/50 dark:border-indigo-800/50 shadow-md shadow-indigo-500/10' 
                                : 'bg-white/40 dark:bg-gray-800/40 hover:bg-white dark:hover:bg-gray-800 border-gray-100/30 dark:border-gray-700/30 hover:shadow-lg hover:shadow-indigo-500/5'
                            }`}
                          >
                            <div className="flex items-center gap-4">
                              <div className={`p-3 rounded-xl transition-colors shadow-sm ${
                                result.isAi
                                  ? 'bg-white dark:bg-gray-800 text-indigo-600 dark:text-indigo-400'
                                  : 'bg-gray-100 dark:bg-gray-700 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400'
                              }`}>
                                <result.icon className="w-5 h-5" />
                              </div>
                              <div className="text-left">
                                <div className="font-bold text-gray-900 dark:text-white flex items-center gap-2 text-base">
                                  {result.label}
                                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-widest ${
                                    result.isAi
                                      ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white'
                                      : 'bg-indigo-100 dark:bg-indigo-900 text-indigo-600 dark:text-indigo-400'
                                  }`}>
                                    {result.category}
                                  </span>
                                </div>
                                {result.subLabel && (
                                  <div className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-0.5">{result.subLabel}</div>
                                )}
                              </div>
                            </div>
                            <ArrowRight className={`w-5 h-5 transition-all ${
                              result.isAi 
                                ? 'text-indigo-600 dark:text-indigo-400 translate-x-1' 
                                : 'text-gray-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-1'
                            }`} />
                          </motion.button>
                        ))}
                      </div>
                    ) : !isAiSearching && (
                      <div className="py-12 text-center">
                        <div className="w-16 h-16 bg-gray-50 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Search className="w-8 h-8 text-gray-300 dark:text-gray-600" />
                        </div>
                        <h4 className="text-lg font-bold text-gray-900 dark:text-white mb-1">No matches found</h4>
                        <p className="text-sm text-gray-500">Try searching for something else</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Siri-like Wave Animation at the bottom */}
                {query && (
                  <div className="mt-4 flex justify-center items-center gap-1.5 h-8 bg-gray-50/30 dark:bg-gray-800/20 rounded-full px-5 py-1.5 w-fit mx-auto border border-white/10">
                    {[...Array(8)].map((_, i) => (
                      <motion.div
                        key={i}
                        animate={{
                          height: [6, 20, 6],
                          backgroundColor: ["#6366f1", "#a855f7", "#ec4899", "#3b82f6", "#6366f1"]
                        }}
                        transition={{
                          duration: 1.5,
                          repeat: Infinity,
                          delay: i * 0.1,
                          ease: "easeInOut"
                        }}
                        className="w-1 rounded-full"
                      />
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>

          <style>{`
            .ai-perimeter-line {
              position: absolute;
              inset: 0;
              padding: 3px;
              border-radius: 2rem;
              -webkit-mask: 
                linear-gradient(#fff 0 0) content-box, 
                linear-gradient(#fff 0 0);
              -webkit-mask-composite: xor;
              mask-composite: exclude;
              overflow: hidden;
              z-index: 50;
              pointer-events: none;
            }

            .ai-perimeter-line::before {
              content: '';
              position: absolute;
              width: 200%;
              height: 200%;
              top: -50%;
              left: -50%;
              background: conic-gradient(
                #6366f1, #a855f7, #ec4899, #3b82f6, #6366f1
              );
              animation: rotateLine 4s linear infinite;
            }

            .ai-perimeter-line::after {
              content: '';
              position: absolute;
              inset: 0;
              background: inherit;
              filter: blur(8px);
              opacity: 0.5;
              border-radius: inherit;
              z-index: -1;
            }

            @keyframes rotateLine {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }

            @keyframes moveGradient {
              0% { background-position: 0% 50%; }
              100% { background-position: 200% 50%; }
            }

            .ai-gradient-bg {
              position: absolute;
              inset: -50%;
              background: conic-gradient(
                from 0deg at 50% 50%,
                #6366f1,
                #a855f7,
                #ec4899,
                #3b82f6,
                #6366f1
              );
              filter: blur(60px);
              animation: rotate 12s linear infinite;
            }

            .ai-splash {
              position: absolute;
              width: 300px;
              height: 300px;
              border-radius: 50%;
              filter: blur(80px);
              opacity: 0;
              animation: splashEffect 8s ease-in-out infinite;
            }

            .ai-splash-1 {
              background: #6366f1;
              top: -100px;
              left: -100px;
              animation-delay: 0s;
            }

            .ai-splash-2 {
              background: #ec4899;
              bottom: -100px;
              right: -100px;
              animation-delay: 4s;
            }

            @keyframes splashEffect {
              0%, 100% { transform: scale(1) translate(0, 0); opacity: 0; }
              25% { transform: scale(1.5) translate(20px, 20px); opacity: 0.4; }
              50% { transform: scale(1.2) translate(-20px, 40px); opacity: 0.2; }
              75% { transform: scale(1.8) translate(40px, -20px); opacity: 0.3; }
            }

            @keyframes rotate {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }

            .ai-pulse-slow {
              animation: ai-pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite;
            }

            @keyframes ai-pulse {
              0%, 100% { opacity: 1; transform: scale(1); }
              50% { opacity: 0.8; transform: scale(1.05); }
            }

            .custom-scrollbar::-webkit-scrollbar {
              width: 4px;
            }
            .custom-scrollbar::-webkit-scrollbar-track {
              background: transparent;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb {
              background: rgba(99, 102, 241, 0.2);
              border-radius: 10px;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb:hover {
              background: rgba(99, 102, 241, 0.4);
            }
          `}</style>
        </>
      )}
    </AnimatePresence>
  );
};

export default AISearch;
