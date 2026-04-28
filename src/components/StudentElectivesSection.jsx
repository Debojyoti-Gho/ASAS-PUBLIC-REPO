import React, { useState, useEffect } from 'react';
import { BookOpen, Calendar, MapPin, User, ChevronRight, X, Info } from 'lucide-react';
import { db } from '../firebaseConfig';
import { ref, get, onValue } from 'firebase/database';

const StudentElectivesSection = ({ studentUid }) => {
  const [electives, setElectives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedElective, setSelectedElective] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  useEffect(() => {
    if (!studentUid) {
      setLoading(false);
      return;
    }

    const fetchElectives = () => {
      // Fetch from user's electiveSubject (singular - where teacher stores it)
      const userElectivesRef = ref(db, `users/${studentUid}/electiveSubject`);
      const unsubscribe = onValue(userElectivesRef, async (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          const electiveList = [];
          
          // Also fetch subject details
          const subjectsSnapshot = await get(ref(db, 'subjects'));
          const subjectsData = subjectsSnapshot.exists() ? subjectsSnapshot.val() : {};
          
          // Handle both new array format and old single subject format
          let electivesData = [];
          if (data.electives && Array.isArray(data.electives)) {
            // New format: array of electives
            electivesData = data.electives;
          } else if (data.subject) {
            // Old format: single subject
            electivesData = [{ subject: data.subject, assignedAt: data.assignedAt }];
          }
          
          // Get subject details for each elective
          for (const elective of electivesData) {
            let subjectDetails = {};
            for (const [subjectId, subjectData] of Object.entries(subjectsData)) {
              const subjectName = typeof subjectData === 'string' ? subjectData : subjectData.name;
              if (subjectName === elective.subject) {
                subjectDetails = {
                  id: subjectId,
                  ...subjectData
                };
                break;
              }
            }
            
            electiveList.push({
              ...elective,
              ...subjectDetails,
              displayDay: 'See Routine'
            });
          }
          
          setElectives(electiveList);
        } else {
          setElectives([]);
        }
        setLoading(false);
      });

      return () => unsubscribe();
    };

    fetchElectives();
  }, [studentUid]);

  const handleViewDetails = (elective) => {
    setSelectedElective(elective);
    setShowDetailModal(true);
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
        <div className="flex items-center justify-center h-32">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-bold text-gray-800 text-lg flex items-center">
          <BookOpen size={20} className="mr-2 text-indigo-600" />
          My Electives
        </h3>
        {electives.length > 0 && (
          <span className="text-xs font-bold text-gray-400 bg-gray-100 px-2 py-1 rounded-md">
            {electives.length} {electives.length === 1 ? 'Subject' : 'Subjects'}
          </span>
        )}
      </div>

      {/* Electives List */}
      {electives.length > 0 ? (
        <div className="space-y-4">
          {electives.map((elective, index) => (
            <div 
              key={index}
              className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl p-4 border border-indigo-100 hover:border-indigo-200 transition-all cursor-pointer group"
              onClick={() => handleViewDetails(elective)}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center">
                    <BookOpen size={20} className="text-indigo-600" />
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-800 text-sm">{elective.subject}</h4>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-gray-500 flex items-center gap-1">
                        <Calendar size={12} />
                        {elective.displayDay}
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} className="text-indigo-400 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center h-40 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
            <BookOpen size={24} className="text-gray-400" />
          </div>
          <p className="text-gray-500 font-medium">No electives assigned</p>
          <p className="text-gray-400 text-sm mt-1">Your elective subjects will appear here</p>
        </div>
      )}

      {/* Detail Modal */}
      {showDetailModal && selectedElective && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-indigo-500 to-purple-600 p-6 text-white">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <BookOpen size={20} />
                  Elective Details
                </h3>
                <button 
                  onClick={() => setShowDetailModal(false)}
                  className="p-2 bg-white/20 rounded-full hover:bg-white/30 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4">
              {/* Subject Name */}
              <div className="text-center pb-4 border-b border-gray-100">
                <h4 className="text-lg font-bold text-gray-800">{selectedElective.subject}</h4>
                <span className="inline-block mt-2 px-3 py-1 bg-indigo-100 text-indigo-600 rounded-full text-xs font-bold">
                  Elective Subject
                </span>
              </div>

              {/* Details Grid */}
              <div className="space-y-3">
                {/* Schedule Info */}
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                  <div className="p-2 bg-indigo-100 rounded-lg">
                    <Calendar size={18} className="text-indigo-600" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 font-medium uppercase">Schedule</p>
                    <p className="font-semibold text-gray-800">Check your routine for class schedule</p>
                  </div>
                </div>

                {/* Teacher */}
                {selectedElective.teacher && (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                    <div className="p-2 bg-emerald-100 rounded-lg">
                      <User size={18} className="text-emerald-600" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-medium uppercase">Teacher</p>
                      <p className="font-semibold text-gray-800">{selectedElective.teacher}</p>
                    </div>
                  </div>
                )}

                {/* Room */}
                {selectedElective.roomNumber && (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                    <div className="p-2 bg-amber-100 rounded-lg">
                      <MapPin size={18} className="text-amber-600" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-medium uppercase">Room</p>
                      <p className="font-semibold text-gray-800">{selectedElective.roomNumber}</p>
                    </div>
                  </div>
                )}

                {/* Assigned Date */}
                {selectedElective.assignedAt && (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <Info size={18} className="text-blue-600" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-medium uppercase">Assigned On</p>
                      <p className="font-semibold text-gray-800">
                        {new Date(selectedElective.assignedAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        })}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Close Button */}
              <button
                onClick={() => setShowDetailModal(false)}
                className="w-full py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition-colors mt-4"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentElectivesSection;
