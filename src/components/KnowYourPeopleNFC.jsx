import React, { useState, useEffect, useRef } from 'react';
import {
  Nfc, X, Mail, Phone, MapPin, BookOpen, User, Building2,
  Calendar, Award, Zap, Type, Users
} from 'lucide-react';
import { ref, get } from 'firebase/database';
import { db } from '../firebaseConfig';
import { scanNfcTag, isNfcSupported } from '../nfcService';

const KnowYourPeopleNFC = ({ loginScreenOpen = false }) => {
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const nfcScannerRef = useRef(null);
  const nfcTimeoutRef = useRef(null);
  const loadedRef = useRef(false);
  
  const nfcSupported = isNfcSupported();
  const nfcActive = loginScreenOpen && nfcSupported;

  useEffect(() => {
    if (nfcActive && !loadedRef.current) {
      loadedRef.current = true;
      
      const loadAllUsers = async () => {
        try {
          const usersArray = [];
          
          const usersRef = ref(db, 'users');
          const usersSnapshot = await get(usersRef);
          
          if (usersSnapshot.exists()) {
            const usersData = usersSnapshot.val();
            Object.entries(usersData).forEach(([uid, userData]) => {
              const isTeacher = userData.role === 'teacher' || userData.userType === 'teacher';
              usersArray.push({
                uid,
                ...userData,
                userType: isTeacher ? 'teacher' : 'student'
              });
            });
          }
          
          const teachersRef = ref(db, 'teachers');
          const teachersSnapshot = await get(teachersRef);
          
          if (teachersSnapshot.exists()) {
            const teachersData = teachersSnapshot.val();
            Object.entries(teachersData).forEach(([uid, teacherData]) => {
              usersArray.push({
                uid,
                ...teacherData,
                userType: 'teacher'
              });
            });
          }
          
          setAllUsers(usersArray);
          console.log(`✅ Loaded ${usersArray.length} total users (students + teachers)`);
        } catch (error) {
          console.error('Error loading users:', error);
        }
      };
      
      loadAllUsers();
    } else if (!nfcActive) {
      loadedRef.current = false;
    }
  }, [nfcActive]);

  useEffect(() => {
    if (!nfcActive || !nfcSupported || allUsers.length === 0) return;

    const startNfcScanning = async () => {
      try {
        nfcScannerRef.current = await scanNfcTag(
          async (reading) => {
            const { serialNumber } = reading;
            const scannedSerialNumber = serialNumber ? serialNumber.replace(/:/g, '').toUpperCase() : '';
            
            const matchedUser = allUsers.find(user => {
              const nfcData = user.nfcCard || user.nfcCardId;
              
              if (!nfcData || nfcData === '') {
                return false;
              }

              let registeredChipSerialNumber = '';
              let registeredCardId = '';

              if (typeof nfcData === 'string') {
                const normalized = nfcData.replace(/:/g, '').toUpperCase();
                if (normalized) {
                  registeredCardId = normalized;
                }
              } else if (typeof nfcData === 'object' && nfcData !== null) {
                if (nfcData.cardId) {
                  registeredCardId = (nfcData.cardId || '').replace(/:/g, '').toUpperCase();
                }
                if (nfcData.chipSerialNumber) {
                  registeredChipSerialNumber = (nfcData.chipSerialNumber || '').replace(/:/g, '').toUpperCase();
                }
              }

              return (registeredChipSerialNumber && registeredChipSerialNumber === scannedSerialNumber) || 
                     (registeredCardId && registeredCardId === scannedSerialNumber);
            });

            if (matchedUser) {
              console.log('✅ Matched User Data:', {
                name: matchedUser.fullName || matchedUser.profile?.name,
                type: matchedUser.userType,
                keys: Object.keys(matchedUser)
              });
              setSelectedPerson(matchedUser);
              setShowDetailsModal(true);
              
              if (nfcTimeoutRef.current) {
                clearTimeout(nfcTimeoutRef.current);
              }
              
              nfcTimeoutRef.current = setTimeout(() => {
                setShowDetailsModal(false);
                setSelectedPerson(null);
              }, 30000);
            }
          },
          (error) => {
            console.error('NFC scanning error:', error);
          }
        );
      } catch (error) {
        console.error('Failed to start NFC scanning:', error);
      }
    };

    startNfcScanning();

    return () => {
      if (nfcScannerRef.current && typeof nfcScannerRef.current === 'function') {
        nfcScannerRef.current();
      }
      if (nfcTimeoutRef.current) {
        clearTimeout(nfcTimeoutRef.current);
      }
    };
  }, [nfcActive, nfcSupported, allUsers]);

  if (!isNfcSupported() || !loginScreenOpen) {
    return null;
  }

  return (
    <>
      <style>{`
        @keyframes scan-line {
          0%, 100% { top: 0; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 100%; opacity: 0; }
        }
        .animate-scan-line {
          animation: scan-line 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        @keyframes pulse-nfc {
          0%, 100% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.7); }
          50% { box-shadow: 0 0 0 10px rgba(99, 102, 241, 0); }
        }
        .animate-pulse-nfc {
          animation: pulse-nfc 2s infinite;
        }
      `}</style>

      <div className="mt-8 space-y-4">
        {/* Header */}
        <div className="flex items-center space-x-2 px-1">
          <div className="p-2 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-lg">
            <Nfc size={18} className="text-white" />
          </div>
          <h3 className="text-sm font-bold text-gray-800">Know Your People</h3>
          {nfcActive && (
            <div className="flex items-center space-x-1 ml-auto">
              <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
              <span className="text-xs text-emerald-600 font-medium">NFC Active</span>
            </div>
          )}
        </div>

        {/* Main NFC Tap Card - CLOSED/READY STATE */}
        <div className="relative">
          <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 p-8 shadow-xl border border-indigo-500/50">
            {/* Background animation */}
            <div className="absolute inset-0 bg-white/10 animate-scan-line rounded-2xl"></div>
            
            {/* Content */}
            <div className="relative z-10 flex flex-col items-center justify-center text-center space-y-6 py-8">
              {/* Animated NFC Icon */}
              <div className="relative">
                <div className="w-20 h-20 rounded-full bg-white/20 backdrop-blur flex items-center justify-center animate-pulse-nfc">
                  <Nfc size={40} className="text-white" />
                </div>
                <div className="absolute inset-0 rounded-full border-2 border-white/30 animate-spin" style={{ animationDuration: '3s' }}></div>
              </div>

              {/* Text */}
              <div>
                <h4 className="text-xl font-bold text-white mb-2">Tap NFC Card to Reveal</h4>
                <p className="text-indigo-100 text-sm leading-relaxed max-w-xs">
                  Hold your NFC-enabled card near your device to instantly view complete profile information
                </p>
              </div>

              {/* Status Badge */}
              <div className="flex items-center space-x-2 bg-white/20 backdrop-blur px-4 py-2 rounded-full border border-white/30">
                <div className="w-2 h-2 bg-green-300 rounded-full animate-pulse"></div>
                <span className="text-sm font-medium text-white">
                  {nfcActive ? 'Listening for NFC...' : 'Initializing...'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Helpful Text */}
        <div className="text-center text-xs text-gray-600">
          <p>📱 NFC scanning is active • Only profiles of tapped cards will be displayed</p>
        </div>
      </div>

      {/* Detail Modal */}
      {showDetailsModal && selectedPerson && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom-4 duration-300">
            {/* Header */}
            <div className={`sticky top-0 p-6 bg-gradient-to-r ${
              selectedPerson?.userType === 'teacher' 
                ? 'from-purple-500 to-pink-500' 
                : 'from-blue-500 to-cyan-500'
            } text-white flex items-center justify-between rounded-t-3xl`}>
              <div className="flex items-center space-x-3 flex-1">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                  selectedPerson?.userType === 'teacher'
                    ? 'bg-white/20'
                    : 'bg-white/20'
                } text-lg font-bold`}>
                  {(selectedPerson?.fullName || selectedPerson?.profile?.name)?.charAt(0) || '?'}
                </div>
                <div>
                  <h2 className="font-bold text-lg">{selectedPerson?.fullName || selectedPerson?.profile?.name || 'Unknown'}</h2>
                  <p className="text-sm opacity-90 capitalize">{selectedPerson?.userType}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowDetailsModal(false);
                  setSelectedPerson(null);
                }}
                className="p-2 hover:bg-white/20 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              {/* Email */}
              {(selectedPerson?.email || selectedPerson?.profile?.email) && (
                <div className="flex items-start space-x-3 p-3 bg-blue-50 rounded-xl border border-blue-100">
                  <Mail size={18} className="text-blue-600 mt-1 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-gray-600 uppercase tracking-wide">Email</p>
                    <p className="font-semibold text-gray-800 break-all">{selectedPerson?.email || selectedPerson?.profile?.email}</p>
                  </div>
                </div>
              )}

              {/* Phone */}
              {(selectedPerson?.phone || selectedPerson?.profile?.phone) && (
                <div className="flex items-start space-x-3 p-3 bg-green-50 rounded-xl border border-green-100">
                  <Phone size={18} className="text-green-600 mt-1 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-gray-600 uppercase tracking-wide">Phone</p>
                    <p className="font-semibold text-gray-800">{selectedPerson?.phone || selectedPerson?.profile?.phone}</p>
                  </div>
                </div>
              )}

              {/* Address */}
              {(selectedPerson?.address || selectedPerson?.profile?.bio) && (
                <div className="flex items-start space-x-3 p-3 bg-orange-50 rounded-xl border border-orange-100">
                  <MapPin size={18} className="text-orange-600 mt-1 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-gray-600 uppercase tracking-wide">{selectedPerson?.address ? 'Address' : 'Bio'}</p>
                    <p className="font-semibold text-gray-800">{selectedPerson?.address || selectedPerson?.profile?.bio}</p>
                  </div>
                </div>
              )}

              {/* Student-specific fields */}
              {selectedPerson?.userType === 'student' && (
                <>
                  {selectedPerson?.enrollmentNo && (
                    <div className="flex items-start space-x-3 p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                      <Award size={18} className="text-indigo-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Enrollment No</p>
                        <p className="font-semibold text-gray-800">{selectedPerson.enrollmentNo}</p>
                      </div>
                    </div>
                  )}

                  {selectedPerson?.rollNo && (
                    <div className="flex items-start space-x-3 p-3 bg-pink-50 rounded-xl border border-pink-100">
                      <User size={18} className="text-pink-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Roll No</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.rollNo}</p>
                      </div>
                    </div>
                  )}

                  {selectedPerson?.yearOfStudy && (
                    <div className="flex items-start space-x-3 p-3 bg-orange-50 rounded-xl border border-orange-100">
                      <Calendar size={18} className="text-orange-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Year of Study</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.yearOfStudy}</p>
                      </div>
                    </div>
                  )}

                  {(selectedPerson?.group || selectedPerson?.groupNumber) && (
                    <div className="flex items-start space-x-3 p-3 bg-lime-50 rounded-xl border border-lime-100">
                      <Users size={18} className="text-lime-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Group Number</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.group || selectedPerson?.groupNumber}</p>
                      </div>
                    </div>
                  )}

                  {selectedPerson?.department && (
                    <div className="flex items-start space-x-3 p-3 bg-purple-50 rounded-xl border border-purple-100">
                      <Building2 size={18} className="text-purple-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Department</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.department}</p>
                      </div>
                    </div>
                  )}

                  {(selectedPerson?.section || selectedPerson?.yearSemester) && (
                    <div className="flex items-start space-x-3 p-3 bg-cyan-50 rounded-xl border border-cyan-100">
                      <Calendar size={18} className="text-cyan-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Section/Semester</p>
                        <p className="font-semibold text-gray-800">
                          {selectedPerson?.section ? selectedPerson?.section : ''} {selectedPerson?.yearSemester ? `${selectedPerson?.section ? '- ' : ''}${selectedPerson?.yearSemester}` : ''}
                        </p>
                      </div>
                    </div>
                  )}

                  {selectedPerson?.course && (
                    <div className="flex items-start space-x-3 p-3 bg-yellow-50 rounded-xl border border-yellow-100">
                      <BookOpen size={18} className="text-yellow-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Course</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.course}</p>
                      </div>
                    </div>
                  )}

                  {selectedPerson?.parentName && (
                    <div className="flex items-start space-x-3 p-3 bg-red-50 rounded-xl border border-red-100">
                      <User size={18} className="text-red-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Parent/Guardian</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.parentName}</p>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Teacher-specific fields */}
              {selectedPerson?.userType === 'teacher' && (
                <>
                  {(selectedPerson?.department || selectedPerson?.profile?.department) && (
                    <div className="flex items-start space-x-3 p-3 bg-purple-50 rounded-xl border border-purple-100">
                      <Building2 size={18} className="text-purple-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Department</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.department || selectedPerson?.profile?.department}</p>
                      </div>
                    </div>
                  )}
                  
                  {selectedPerson?.qualification && (
                    <div className="flex items-start space-x-3 p-3 bg-teal-50 rounded-xl border border-teal-100">
                      <Award size={18} className="text-teal-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Qualification</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.qualification}</p>
                      </div>
                    </div>
                  )}
                  
                  {selectedPerson?.specialization && (
                    <div className="flex items-start space-x-3 p-3 bg-amber-50 rounded-xl border border-amber-100">
                      <BookOpen size={18} className="text-amber-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Specialization</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.specialization}</p>
                      </div>
                    </div>
                  )}

                  {selectedPerson?.profile?.shortCode && (
                    <div className="flex items-start space-x-3 p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                      <Type size={18} className="text-emerald-600 mt-1 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 uppercase tracking-wide">Short Code</p>
                        <p className="font-semibold text-gray-800">{selectedPerson?.profile?.shortCode}</p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="sticky bottom-0 p-4 bg-gray-50 border-t flex items-center justify-between rounded-b-3xl">
              <div className="flex items-center space-x-1">
                <Zap size={16} className="text-yellow-500" />
                <span className="text-xs text-gray-600 font-medium">NFC Verified</span>
              </div>
              <button
                onClick={() => {
                  setShowDetailsModal(false);
                  setSelectedPerson(null);
                }}
                className="px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-lg hover:shadow-lg transition-all text-sm font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default KnowYourPeopleNFC;
