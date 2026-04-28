import React, { useState } from 'react';
import { ChevronRight, BookOpen, Users, Calendar, AlertCircle, CheckCircle } from 'lucide-react';
import { getSemesterProgressionPreview } from '../semesterAutoUpdateService';

const SemesterProgressionPreview = ({ students = [] }) => {
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Filter students based on search query
  const filteredStudents = students.filter(student =>
    student.fullName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    student.enrollmentNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    student.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleStudentSelect = (student) => {
    setSelectedStudent(student);
  };

  const preview = selectedStudent ? 
    getSemesterProgressionPreview(selectedStudent.yearSemester, selectedStudent.yearOfStudy) : null;

  const getSemesterColor = (semester) => {
    const colors = [
      'bg-blue-500', 'bg-green-500', 'bg-yellow-500', 'bg-red-500',
      'bg-purple-500', 'bg-pink-500', 'bg-indigo-500', 'bg-orange-500'
    ];
    return colors[semester - 1] || 'bg-gray-500';
  };

  const getSemesterType = (semester) => {
    return semester % 2 === 1 ? 'Odd' : 'Even';
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            Semester Progression Preview
          </h3>
          <p className="text-sm text-gray-600 mt-1">
            Preview automatic semester and year progression for students
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Student Selection */}
        <div>
          <h4 className="text-sm font-semibold text-gray-700 mb-3">Select Student</h4>
          
          {/* Search */}
          <div className="relative mb-4">
            <input
              type="text"
              placeholder="Search students..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm"
            />
            <Users className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          </div>

          {/* Student List */}
          <div className="space-y-2 max-h-64 overflow-y-auto border border-gray-200 rounded-lg">
            {filteredStudents.length === 0 ? (
              <div className="p-4 text-center text-sm text-gray-500">
                No students found
              </div>
            ) : (
              filteredStudents.map((student) => (
                <button
                  key={student.uid}
                  onClick={() => handleStudentSelect(student)}
                  className={`w-full p-3 text-left hover:bg-gray-50 transition-colors border-b border-gray-100 last:border-b-0 ${
                    selectedStudent?.uid === student.uid ? 'bg-indigo-50 border-indigo-200' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{student.fullName}</p>
                      <p className="text-xs text-gray-500">{student.enrollmentNo}</p>
                      <p className="text-xs text-gray-500">
                        {student.yearSemester} • Year {student.yearOfStudy}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Progression Preview */}
        <div>
          <h4 className="text-sm font-semibold text-gray-700 mb-3">Progression Preview</h4>
          
          {selectedStudent ? (
            <div className="space-y-4">
              {/* Current Status */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <div className="flex items-center gap-3 mb-3">
                  <div className={`w-12 h-12 rounded-full ${getSemesterColor(preview.current.semester)} flex items-center justify-center text-white font-bold text-lg`}>
                    {preview.current.semester}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-900">
                      {preview.current.display}
                    </p>
                    <p className="text-xs text-gray-500">
                      {getSemesterType(preview.current.semester)} Semester • Year {preview.current.year}
                    </p>
                  </div>
                </div>
                
                {preview.maxReached && (
                  <div className="flex items-center gap-2 text-orange-600 bg-orange-50 p-2 rounded">
                    <AlertCircle className="w-4 h-4" />
                    <span className="text-xs font-medium">Maximum semester/year reached</span>
                  </div>
                )}
              </div>

              {/* Next Progression */}
              {preview.next ? (
                <div className="border-2 border-dashed border-indigo-200 p-4 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <ChevronRight className="w-4 h-4 text-indigo-600" />
                    <span className="text-sm font-semibold text-indigo-900">Next Progression</span>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full ${getSemesterColor(preview.next.semester)} flex items-center justify-center text-white font-bold`}>
                      {preview.next.semester}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {preview.next.display}
                      </p>
                      <p className="text-xs text-gray-500">
                        {getSemesterType(preview.next.semester)} Semester • Year {preview.next.year}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-gray-100 p-4 rounded-lg">
                  <div className="flex items-center gap-2 text-gray-600">
                    <CheckCircle className="w-4 h-4" />
                    <span className="text-sm font-medium">
                      {preview.maxReached ? 
                        'Student has reached maximum semester/year (8 semesters, 4 years)' : 
                        'No further progression available'
                      }
                    </span>
                  </div>
                </div>
              )}

              {/* Progression Rules */}
              <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
                <h5 className="text-xs font-semibold text-blue-900 mb-2">Progression Rules</h5>
                <ul className="text-xs text-blue-800 space-y-1">
                  <li>• Sequential progression: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8</li>
                  <li>• Years increment every 2 semesters</li>
                  <li>• Maximum: 8 semesters (4 years total)</li>
                  <li>• Updates trigger when semester end dates pass</li>
                </ul>
              </div>

              {/* Student Info */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <h5 className="text-xs font-semibold text-gray-700 mb-2">Student Details</h5>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-gray-500">Enrollment:</span>
                    <p className="font-medium text-gray-900">{selectedStudent.enrollmentNo}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Department:</span>
                    <p className="font-medium text-gray-900">{selectedStudent.department || 'N/A'}</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <Users className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="text-sm">Select a student to see progression preview</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SemesterProgressionPreview;