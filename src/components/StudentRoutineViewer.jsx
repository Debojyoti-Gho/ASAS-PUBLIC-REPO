import React, { useState, useEffect } from 'react';
import { Smartphone, Rotate3D, BookOpen, Users, Clock, MapPin, ArrowLeft } from 'lucide-react';
import { ref, get } from 'firebase/database';
import { db, auth } from '../firebaseConfig';
import { createPortal } from 'react-dom';

const ANIMATIONS_CSS = `
  @keyframes slideInFromBottom {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes fadeInScale {
    from {
      opacity: 0;
      transform: scale(0.95);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  @keyframes tiltPrompt {
    0%, 100% {
      transform: rotateZ(-5deg);
    }
    50% {
      transform: rotateZ(5deg);
    }
  }

  @keyframes glow {
    0%, 100% {
      box-shadow: 0 0 20px rgba(79, 70, 229, 0.3);
    }
    50% {
      box-shadow: 0 0 40px rgba(79, 70, 229, 0.6);
    }
  }

  .routine-viewer-slide {
    animation: slideInFromBottom 0.6s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .routine-viewer-fade {
    animation: fadeInScale 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .routine-tilt-animation {
    animation: tiltPrompt 2s ease-in-out infinite;
  }

  .routine-glow {
    animation: glow 2s ease-in-out infinite;
  }
`;

const StudentRoutineViewer = ({ 
  isOpen, 
  onClose, 
  regData 
}) => {
  const [weeklyRoutine, setWeeklyRoutine] = useState(null);
  const [electiveSubjects, setElectiveSubjects] = useState({});
  const [studentElectiveSubjects, setStudentElectiveSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isLandscape, setIsLandscape] = useState(window.innerHeight < window.innerWidth);
  const [showInitialPrompt, setShowInitialPrompt] = useState(true);
  const [hasUserResponded, setHasUserResponded] = useState(false);

  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const dayLabels = {
    monday: 'Monday',
    tuesday: 'Tuesday',
    wednesday: 'Wednesday',
    thursday: 'Thursday',
    friday: 'Friday',
    saturday: 'Saturday',
    sunday: 'Sunday'
  };

  useEffect(() => {
    if (!isOpen) return;

    const styleElement = document.createElement('style');
    styleElement.textContent = ANIMATIONS_CSS;
    styleElement.setAttribute('data-routine-viewer', 'true');
    document.head.appendChild(styleElement);

    return () => {
      const existing = document.querySelector('style[data-routine-viewer="true"]');
      if (existing) existing.remove();
    };
  }, [isOpen]);

  useEffect(() => {
    const handleOrientationChange = () => {
      setIsLandscape(window.innerHeight < window.innerWidth);
    };

    window.addEventListener('orientationchange', handleOrientationChange);
    window.addEventListener('resize', handleOrientationChange);
    
    return () => {
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.removeEventListener('resize', handleOrientationChange);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setShowInitialPrompt(true);
      setHasUserResponded(false);
      fetchStudentRoutine();
      
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } else {
      if (screen.orientation && screen.orientation.unlock) {
        screen.orientation.unlock();
      }
    }
  }, [isOpen, regData]);

  useEffect(() => {
    if (isLandscape && !hasUserResponded) {
      setShowInitialPrompt(false);
    }
  }, [isLandscape, hasUserResponded]);

  const fetchStudentRoutine = async () => {
    setLoading(true);
    setError('');
    try {
      const routinesRef = ref(db, 'weeklyRoutines');
      const snapshot = await get(routinesRef);
      
      const studentUid = regData?.uid || auth.currentUser?.uid;
      
      // Fetch elective subjects for the current student
      if (studentUid) {
        const electivesRef = ref(db, `users/${studentUid}/electiveSubject`);
        const electivesSnap = await get(electivesRef);
        if (electivesSnap.exists()) {
          const data = electivesSnap.val();
          let subjectsList = [];
          if (data.electives && Array.isArray(data.electives)) {
            subjectsList = data.electives.map(e => e.subject).filter(Boolean);
          } else if (data.subject) {
            subjectsList = [data.subject];
          }
          setStudentElectiveSubjects(subjectsList);
        } else {
          setStudentElectiveSubjects([]);
        }
        // Also fetch legacy format for backward compatibility
        const legacyElectivesRef = ref(db, `users/${studentUid}/electiveSubjects`);
        const legacyElectivesSnap = await get(legacyElectivesRef);
        if (legacyElectivesSnap.exists()) {
          setElectiveSubjects(legacyElectivesSnap.val());
        } else {
          setElectiveSubjects({});
        }
      }

      if (snapshot.exists()) {
        const routines = Object.entries(snapshot.val()).map(([id, data]) => ({
          id,
          ...data
        }));

        const matchingRoutine = routines.find(routine => {
          const config = routine.config || {};
          
          const yearMatch = config.year === regData.yearOfStudy;
          const semesterMatch = config.semester === regData.yearSemester;
          const sectionMatch = config.section === regData.section;
          const courseMatch = config.course === regData.course;
          const streamMatch = config.stream === regData.department;
          
          let basicMatch = yearMatch && semesterMatch && sectionMatch && courseMatch && streamMatch;
          
          if (basicMatch && regData.groupNumber) {
            const groupMatch = !config.groupNumber || config.groupNumber === regData.groupNumber;
            return groupMatch;
          }
          
          return basicMatch;
        });

        if (matchingRoutine) {
          setWeeklyRoutine(matchingRoutine);
        } else {
          setError('No routine found for your year, semester, section, and course combination.');
        }
      } else {
        setError('No routines available.');
      }
    } catch (err) {
      console.error('Error fetching routine:', err);
      setError('Failed to load routine. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleInitialPromptDismiss = () => {
    setShowInitialPrompt(false);
    setHasUserResponded(true);
  };

  const handleClose = () => {
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('portrait-primary').then(() => {
        setTimeout(() => {
          onClose();
        }, 100);
      }).catch(() => {
        onClose();
      });
    } else {
      onClose();
    }
  };

  return createPortal(
    <div className={`fixed inset-0 z-50 overflow-hidden ${
      isLandscape ? 'bg-gray-900' : 'bg-black'
    } transition-all duration-500`}
    style={{
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      margin: 0,
      padding: 0
    }}>


      {showInitialPrompt && (
        <div className={`absolute inset-0 bg-gradient-to-b from-black/80 to-black/60 backdrop-blur-sm flex flex-col items-center justify-center z-30 transition-opacity duration-700 routine-viewer-fade ${
          isLandscape ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}>
          <div className="animate-bounce mb-8 routine-tilt-animation">
            <Smartphone size={80} className="text-white/90" strokeWidth={1.5} />
          </div>
          
          <h2 className="text-3xl font-bold text-white mb-4 text-center px-6">
            Tilt Your Device
          </h2>
          
          <p className="text-lg text-gray-200 mb-8 text-center px-6 max-w-sm">
            Rotate your phone to landscape for the best viewing experience
          </p>

          <div className="animate-pulse mb-12 routine-glow">
            <Rotate3D size={60} className="text-blue-400" strokeWidth={1.5} />
          </div>

          <div className="flex gap-4">
            <button
              onClick={handleInitialPromptDismiss}
              className="px-6 py-3 bg-white/20 text-white font-semibold rounded-lg hover:bg-white/30 transition-all backdrop-blur-sm hover:scale-105"
            >
              Skip
            </button>
            <button
              onClick={handleInitialPromptDismiss}
              className="px-6 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-all hover:scale-105 routine-glow"
            >
              Waiting...
            </button>
          </div>
        </div>
      )}

      <div className={`w-full h-full transition-all duration-500 ${
        isLandscape ? 'flex flex-col' : 'flex items-center justify-center'
      }`}>
        {isLandscape && (
          <div className="w-full h-full flex flex-col bg-gray-900 routine-viewer-slide">
            <div className="bg-gradient-to-r from-indigo-700 to-purple-700 text-white px-4 py-2 flex items-center gap-3 routine-glow flex-shrink-0">
              <BookOpen size={20} />
              <div className="flex-1">
                <h2 className="text-sm font-bold leading-tight">Weekly Routine</h2>
                <div className="text-xs text-indigo-200 flex flex-wrap gap-2">
                  <span>Year {regData.yearOfStudy}</span>
                  {regData.yearSemester && <span>•</span>}
                  {regData.yearSemester && <span>Sem {regData.yearSemester}</span>}
                  <span>•</span>
                  <span>{regData.section}</span>
                  <span>•</span>
                  <span>{regData.course}</span>
                  {regData.department && (
                    <>
                      <span>•</span>
                      <span>{regData.department}</span>
                    </>
                  )}
                  {(regData.group || regData.groupNumber) && (
                    <>
                      <span>•</span>
                      <span>G{regData.group || regData.groupNumber}</span>
                    </>
                  )}
                </div>
              </div>
              <button
                onClick={handleClose}
                className="p-2 hover:bg-white/20 rounded-lg transition-all hover:scale-110 active:scale-95"
                title="Back to dashboard"
              >
                <ArrowLeft size={20} />
              </button>
            </div>

            {loading ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center">
                  <div className="w-16 h-16 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                  <p className="text-gray-300">Loading...</p>
                </div>
              </div>
            ) : error ? (
              <div className="flex-1 flex items-center justify-center">
                <p className="text-gray-300 text-sm text-center px-4">{error}</p>
              </div>
            ) : weeklyRoutine ? (
              <SimpleRoutineGrid
                weeklyRoutine={weeklyRoutine}
                daysOfWeek={daysOfWeek}
                dayLabels={dayLabels}
                regData={regData}
                electiveSubjects={electiveSubjects}
                studentElectiveSubjects={studentElectiveSubjects}
              />
            ) : null}
          </div>
        )}

        {!isLandscape && !showInitialPrompt && (
          <div className="text-center text-white routine-viewer-fade">
            <Rotate3D size={64} className="mx-auto mb-6 text-blue-400 animate-pulse routine-tilt-animation" />
            <h2 className="text-3xl font-bold mb-4">Tilt Your Device</h2>
            <p className="text-gray-300 mb-12 max-w-sm px-6 text-lg">
              Rotate to landscape mode to view your complete weekly routine
            </p>
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6 max-w-sm mx-auto border border-white/20">
              <p className="text-sm text-gray-200 mb-3">Your routine is ready!</p>
              <p className="text-xs text-gray-400">📱 Turn your phone sideways →</p>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

const SimpleRoutineGrid = ({ weeklyRoutine, daysOfWeek, dayLabels, regData, electiveSubjects, studentElectiveSubjects }) => {
  const periods = weeklyRoutine.periods || [];
  const schedule = weeklyRoutine.schedule || {};

  const getElectiveInfoForStudent = (periodData) => {
    if (!regData || !periodData) return { subject: null, teacher: null, room: null };
    
    // Check new format first
    if (periodData.electiveSubjects && Array.isArray(periodData.electiveSubjects)) {
      // If student has elective subjects assigned, check if any match this period's electives
      if (studentElectiveSubjects && studentElectiveSubjects.length > 0) {
        for (const studentSub of studentElectiveSubjects) {
          const matched = periodData.electiveSubjects.find(e => 
            String(e.subject || "").trim().toLowerCase() === String(studentSub || "").trim().toLowerCase()
          );
          if (matched) {
            return {
              subject: matched.subject,
              teacher: matched.teacher,
              room: matched.room
            };
          }
        }
      }
      
      // If no match but we have electives, show the first one or a generic message?
      // For now, if no match, we fall back to other checks
    }

    const { groupSubjects, groupTeachers, groupRooms } = periodData;
    const studentGroup = regData.groupNumber || regData.group;
    if (!studentGroup) {
      // If no group and no studentElectiveSubjects match, just return the first elective if available
      if (periodData.electiveSubjects && periodData.electiveSubjects.length > 0) {
        return {
          subject: periodData.electiveSubjects[0].subject,
          teacher: periodData.electiveSubjects[0].teacher,
          room: periodData.electiveSubjects[0].room
        };
      }
      return { subject: null, teacher: null, room: null };
    }

    const normalizedGroup = studentGroup.toString().startsWith('C') ? studentGroup.toString() : `C${studentGroup}`;
    
    // Extract number from group (e.g., "GC7" -> "7")
    const groupNumberMatch = studentGroup.toString().match(/\d+/);
    const groupNum = groupNumberMatch ? groupNumberMatch[0] : null;

    const possibleGroupKeys = [
      studentGroup.toString(),
      normalizedGroup,
      `group${studentGroup}`,
      `Group${studentGroup}`,
      `g${studentGroup}`,
      `G${studentGroup}`,
    ];

    if (groupNum) {
      // Add numeric-only keys and common variations
      const variations = [
        groupNum,
        `G${groupNum}`,
        `g${groupNum}`,
        `Group ${groupNum}`,
        `group ${groupNum}`,
        `Group${groupNum}`,
        `group${groupNum}`
      ];
      variations.forEach(v => {
        if (!possibleGroupKeys.includes(v)) {
          possibleGroupKeys.push(v);
        }
      });
    }

    let subject = null;
    let teacher = null;
    let room = null;

    for (const key of possibleGroupKeys) {
      if (groupSubjects && groupSubjects[key]) {
        subject = groupSubjects[key];
        break;
      }
    }

    for (const key of possibleGroupKeys) {
      if (groupTeachers && groupTeachers[key]) {
        teacher = groupTeachers[key];
        break;
      }
    }

    for (const key of possibleGroupKeys) {
      if (groupRooms && groupRooms[key]) {
        room = groupRooms[key];
        break;
      }
    }

    return { subject, teacher, room };
  };

  const getLabInfoForStudent = (groupSubjects, groupTeachers, groupRooms) => {
    if (!regData) return { subject: null, teacher: null, room: null };
    
    const studentGroup = regData.groupNumber || regData.group;
    if (!studentGroup) return { subject: null, teacher: null, room: null };

    const normalizedGroup = studentGroup.toString().startsWith('C') ? studentGroup.toString() : `C${studentGroup}`;
    
    // Extract number from group (e.g., "GC7" -> "7")
    const groupNumberMatch = studentGroup.toString().match(/\d+/);
    const groupNum = groupNumberMatch ? groupNumberMatch[0] : null;

    const possibleGroupKeys = [
      studentGroup.toString(),
      normalizedGroup,
      `group${studentGroup}`,
      `Group${studentGroup}`,
      `g${studentGroup}`,
      `G${studentGroup}`,
    ];

    if (groupNum) {
      // Add numeric-only keys and common variations
      const variations = [
        groupNum,
        `G${groupNum}`,
        `g${groupNum}`,
        `Group ${groupNum}`,
        `group ${groupNum}`,
        `Group${groupNum}`,
        `group${groupNum}`
      ];
      variations.forEach(v => {
        if (!possibleGroupKeys.includes(v)) {
          possibleGroupKeys.push(v);
        }
      });
    }

    let subject = null;
    let teacher = null;
    let room = null;

    for (const key of possibleGroupKeys) {
      if (groupSubjects && groupSubjects[key]) {
        subject = groupSubjects[key];
        break;
      }
    }

    for (const key of possibleGroupKeys) {
      if (groupTeachers && groupTeachers[key]) {
        teacher = groupTeachers[key];
        break;
      }
    }

    for (const key of possibleGroupKeys) {
      if (groupRooms && groupRooms[key]) {
        room = groupRooms[key];
        break;
      }
    }

    return { subject, teacher, room };
  };

  return (
    <div className="flex-1 overflow-auto">
      <table className="w-full border-collapse bg-gray-900 text-xs">
        <thead>
          <tr className="sticky top-0 z-20">
            <th className="border border-gray-700 bg-gray-800 px-2 py-1 text-left font-semibold text-gray-100 w-24 min-w-24">Time</th>
            {daysOfWeek.map(day => (
              <th key={day} className="border border-gray-700 bg-gray-800 px-1 py-1 text-center font-semibold text-gray-100 min-w-[100px]">
                {dayLabels[day].substring(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((period, periodIndex) => {
            const periodNum = (periodIndex + 1).toString();
            const timeDisplay = period.startTime && period.endTime 
              ? `${period.startTime}-${period.endTime}`
              : period.time || `P${periodNum}`;

            return (
              <tr key={periodIndex} className="hover:bg-gray-800/40 transition-colors">
                <td className="border border-gray-700 bg-gray-750 px-2 py-1 text-xs font-semibold text-gray-300 sticky left-0 z-10 w-24 min-w-24">
                  {timeDisplay}
                </td>
                {daysOfWeek.map(day => {
                  const daySchedule = schedule[day] || {};
                  const periodData = daySchedule[periodNum] || {};
                  
                  // Check for elective override (legacy)
                  const electiveOverride = electiveSubjects?.[day]?.[periodNum];
                  
                  let displaySubject = periodData.subject;
                  let displayTeacher = periodData.teacher;
                  let displayRoom = periodData.roomNumber;
                  let isElective = !!electiveOverride || periodData.isElective;
                  let isStudentElective = false;
                  
                  if (periodData.isElective) {
                    // Handle elective classes - check for new electiveSubjects array first
                    if (studentElectiveSubjects && studentElectiveSubjects.length > 0 && periodData.electiveSubjects && periodData.electiveSubjects.length > 0) {
                      // Find which elective matches any of the student's assigned elective subjects
                      for (const studentSub of studentElectiveSubjects) {
                        const matched = periodData.electiveSubjects.find(e => 
                          String(e.subject || "").trim().toLowerCase() === String(studentSub || "").trim().toLowerCase()
                        );
                        if (matched) {
                          displaySubject = matched.subject;
                          displayTeacher = matched.teacher || periodData.teacher;
                          displayRoom = matched.room || periodData.roomNumber;
                          isStudentElective = true;
                          break;
                        }
                      }
                    }
                    // Fallback to legacy groupSubjects for backward compatibility
                    if (!isStudentElective && studentElectiveSubjects && studentElectiveSubjects.length > 0 && periodData.groupSubjects) {
                      // Find which group has any of the student's elective subjects
                      for (const studentSub of studentElectiveSubjects) {
                        for (const [groupKey, subjectName] of Object.entries(periodData.groupSubjects)) {
                          if (String(subjectName || "").trim().toLowerCase() === String(studentSub || "").trim().toLowerCase()) {
                            displaySubject = subjectName;
                            displayTeacher = periodData.groupTeachers?.[groupKey] || periodData.teacher;
                            displayRoom = periodData.groupRooms?.[groupKey] || periodData.roomNumber;
                            isStudentElective = true;
                            break;
                          }
                        }
                        if (isStudentElective) break;
                      }
                    }
                    // If no match found but period is elective, show as elective period
                    if (!isStudentElective) {
                      const electiveInfo = getElectiveInfoForStudent(periodData);
                      if (electiveInfo.subject) {
                        displaySubject = electiveInfo.subject;
                      }
                      if (electiveInfo.teacher) {
                        displayTeacher = electiveInfo.teacher;
                      }
                      if (electiveInfo.room) {
                        displayRoom = electiveInfo.room;
                      }
                    }
                  } else if (periodData.isLab) {
                    const labInfo = getLabInfoForStudent(periodData.groupSubjects, periodData.groupTeachers, periodData.groupRooms);
                    if (labInfo.subject) {
                      displaySubject = labInfo.subject;
                    }
                    if (labInfo.teacher) {
                      displayTeacher = labInfo.teacher;
                    }
                    if (labInfo.room) {
                      displayRoom = labInfo.room;
                    }
                  } else if (periodData.groupSubjects) {
                    // Handle non-lab, non-elective group split classes
                    const groupInfo = getLabInfoForStudent(periodData.groupSubjects, periodData.groupTeachers, periodData.groupRooms);
                    if (groupInfo.subject) {
                      displaySubject = groupInfo.subject;
                      displayTeacher = groupInfo.teacher || displayTeacher;
                      displayRoom = groupInfo.room || displayRoom;
                    }
                  }

                  // Apply elective override if it exists (legacy)
                  if (electiveOverride) {
                    displaySubject = electiveOverride.subject;
                    displayTeacher = electiveOverride.teacherShortCode || electiveOverride.teacher || displayTeacher;
                    displayRoom = electiveOverride.roomNumber || displayRoom;
                  }
                  
                  const hasContent = displaySubject || displayTeacher || displayRoom;
                  
                  return (
                    <td
                      key={`${day}-${periodIndex}`}
                      className="border border-gray-700 p-0.5 min-w-[100px] h-20 align-middle"
                    >
                      {hasContent ? (
                        <div className={`border rounded p-1 h-full flex flex-col justify-center text-center text-white ${
                          periodData.isLab
                            ? 'bg-purple-900/90 border-purple-500'
                            : isElective
                              ? 'bg-indigo-900/90 border-indigo-500'
                              : 'bg-gradient-to-br from-emerald-900/80 to-teal-900/80 border-emerald-600'
                        }`}>
                          {isElective && <p className="text-[10px] font-bold mb-0.5 text-indigo-300">{periodData.isElective ? '⭐ ELECTIVE' : 'ELECTIVE'}</p>}
                          {periodData.isLab && !isElective && <p className="text-xs font-bold mb-1">🔬 LAB</p>}
                          {displaySubject && <p className="text-xs font-bold leading-tight mb-0.5">{displaySubject}</p>}
                          {displayTeacher && (
                            <p className="text-xs leading-tight truncate px-1">{displayTeacher}</p>
                          )}
                          {displayRoom && (
                            <p className="text-xs leading-tight text-yellow-300">Room {displayRoom}</p>
                          )}
                        </div>
                      ) : (
                        <div className="text-gray-600 h-full flex items-center justify-center text-sm">—</div>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default StudentRoutineViewer;
