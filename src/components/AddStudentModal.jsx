import React, { useState } from 'react';
import { X, User, Mail, Phone, Building2, FileText, Save, Loader } from 'lucide-react';
import { db } from '../firebaseConfig';
import { ref, set } from "firebase/database";

const AddStudentModal = ({ isOpen, onClose, onStudentAdded }) => {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  // Student form state
  const [studentForm, setStudentForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    department: '',
    course: '',
    yearOfStudy: '',
    semester: '',
    enrollmentNo: '',
    deviceId: ''
  });

  // Handle form input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setStudentForm(prev => ({ ...prev, [name]: value }));
  };

  // Handle form save
  const handleSaveStudent = async () => {
    // Validation
    if (!studentForm.fullName || !studentForm.email || !studentForm.enrollmentNo) {
      setMessage({ type: 'error', text: 'Please fill in all required fields (Name, Email, Enrollment Number)' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      // Generate a unique ID for the student
      const studentId = 'student_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);

      // Prepare student data
      const studentData = {
        uid: studentId,
        fullName: studentForm.fullName,
        email: studentForm.email,
        phone: studentForm.phone || '',
        department: studentForm.department || '',
        course: studentForm.course || '',
        yearOfStudy: studentForm.yearOfStudy || '',
        semester: studentForm.semester || '',
        enrollmentNo: studentForm.enrollmentNo,
        deviceId: studentForm.deviceId || '',
        role: 'student',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
        // Biometric fields will be added later by the student
      };

      // Save to Firebase
      const studentRef = ref(db, 'users/' + studentId);
      await set(studentRef, studentData);

      setMessage({ type: 'success', text: 'Student added successfully!' });

      // Reset form
      setStudentForm({
        fullName: '',
        email: '',
        phone: '',
        department: '',
        course: '',
        yearOfStudy: '',
        semester: '',
        enrollmentNo: '',
        deviceId: ''
      });

      // Notify parent component
      if (onStudentAdded) {
        onStudentAdded();
      }

      // Close modal after a delay
      setTimeout(() => {
        onClose();
        setMessage({ type: '', text: '' });
      }, 2000);

    } catch (error) {
      console.error('Error adding student:', error);
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden animate-slideUp">
        {/* Header */}
        <div className="bg-gradient-to-r from-green-600 to-blue-600 p-6 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold">Add New Student</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
          {/* Message Display */}
          {message.text && (
            <div className={`mb-4 p-4 rounded-lg flex items-center space-x-2 ${
              message.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
            }`}>
              {message.type === 'success' ? (
                <div className="w-5 h-5 text-green-600">✓</div>
              ) : (
                <div className="w-5 h-5 text-red-600">✕</div>
              )}
              <span className="text-sm font-medium">{message.text}</span>
            </div>
          )}

          <div className="space-y-6">
            {/* Form Fields */}
            <div className="space-y-4">
              {/* Full Name */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  <User className="w-4 h-4 inline mr-2" />
                  Full Name *
                </label>
                <input
                  type="text"
                  name="fullName"
                  value={studentForm.fullName}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                  placeholder="Enter student's full name"
                  required
                />
              </div>

              {/* Email */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  <Mail className="w-4 h-4 inline mr-2" />
                  Email *
                </label>
                <input
                  type="email"
                  name="email"
                  value={studentForm.email}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                  placeholder="Enter student's email"
                  required
                />
              </div>

              {/* Phone */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  <Phone className="w-4 h-4 inline mr-2" />
                  Phone Number
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={studentForm.phone}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                  placeholder="Enter student's phone number"
                />
              </div>

              {/* Department */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  <Building2 className="w-4 h-4 inline mr-2" />
                  Department
                </label>
                <input
                  type="text"
                  name="department"
                  value={studentForm.department}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                  placeholder="e.g., Computer Science"
                />
              </div>

              {/* Course */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Course
                </label>
                <input
                  type="text"
                  name="course"
                  value={studentForm.course}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                  placeholder="Enter course name"
                />
              </div>

              {/* Year of Study */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Year of Study
                </label>
                <select
                  name="yearOfStudy"
                  value={studentForm.yearOfStudy}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                >
                  <option value="">Select Year</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                  <option value="5">5</option>
                </select>
              </div>

              {/* Semester */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Semester
                </label>
                <select
                  name="semester"
                  value={studentForm.semester}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                >
                  <option value="">Select Semester</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                  <option value="5">5</option>
                  <option value="6">6</option>
                  <option value="7">7</option>
                  <option value="8">8</option>
                </select>
              </div>

              {/* Enrollment Number */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  <FileText className="w-4 h-4 inline mr-2" />
                  Enrollment Number *
                </label>
                <input
                  type="text"
                  name="enrollmentNo"
                  value={studentForm.enrollmentNo}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                  placeholder="Enter enrollment number"
                  required
                />
              </div>

              {/* Device ID */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Device ID (Optional)
                </label>
                <input
                  type="text"
                  name="deviceId"
                  value={studentForm.deviceId}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                  placeholder="Enter device ID if known"
                />
              </div>
            </div>

            {/* Save Button */}
            <button
              onClick={handleSaveStudent}
              disabled={loading}
              className="w-full py-3 bg-gradient-to-r from-green-600 to-blue-600 text-white font-semibold rounded-lg hover:from-green-700 hover:to-blue-700 transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
            >
              {loading ? (
                <>
                  <Loader className="w-5 h-5 animate-spin" />
                  <span>Adding Student...</span>
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  <span>Add Student</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fadeIn {
          animation: fadeIn 0.2s ease-out;
        }
        .animate-slideUp {
          animation: slideUp 0.3s ease-out;
        }
      `}</style>
    </div>
  );
};

export default AddStudentModal;