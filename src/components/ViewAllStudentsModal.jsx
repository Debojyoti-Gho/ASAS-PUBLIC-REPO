import React, { useState, useMemo } from 'react';
import {
  X, Search, User, Mail, Phone, Building2, FileText,
  Hash, BookOpen, Users, ChevronRight, Filter
} from 'lucide-react';

const ViewAllStudentsModal = ({ isOpen, onClose, students, onStudentClick }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('name-asc');

  const filteredAndSortedStudents = useMemo(() => {
    let filtered = students.filter(student => {
      const query = searchQuery.toLowerCase();
      return (
        (student.fullName || '').toLowerCase().includes(query) ||
        (student.email || '').toLowerCase().includes(query) ||
        (student.phone || '').toLowerCase().includes(query) ||
        (student.enrollmentNo || '').toLowerCase().includes(query) ||
        (student.department || '').toLowerCase().includes(query) ||
        (student.rollNo || '').toLowerCase().includes(query) ||
        (student.section || '').toLowerCase().includes(query) ||
        String(student.yearSemester || '').toLowerCase().includes(query)
      );
    });

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return (a.fullName || '').localeCompare(b.fullName || '');
        case 'name-desc':
          return (b.fullName || '').localeCompare(a.fullName || '');
        case 'enrollment':
          return (a.enrollmentNo || '').localeCompare(b.enrollmentNo || '');
        case 'department':
          return (a.department || '').localeCompare(b.department || '');
        default:
          return 0;
      }
    });

    return filtered;
  }, [students, searchQuery, sortBy]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[85vh] overflow-hidden animate-slideUp flex flex-col">
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-6 text-white flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-bold">All Students</h2>
                <p className="text-sm text-white/80 mt-1">{filteredAndSortedStudents.length} of {students.length} students</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto flex flex-col">
          <div className="flex-shrink-0 p-6 border-b border-gray-200 space-y-4 bg-gray-50">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, email, enrollment number, department..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all bg-white"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center space-x-2 flex-wrap gap-2">
              <Filter className="w-4 h-4 text-gray-500" />
              <button
                onClick={() => setSortBy('name-asc')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  sortBy === 'name-asc'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-gray-700 border border-gray-300 hover:border-indigo-400'
                }`}
              >
                Name (A-Z)
              </button>
              <button
                onClick={() => setSortBy('name-desc')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  sortBy === 'name-desc'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-gray-700 border border-gray-300 hover:border-indigo-400'
                }`}
              >
                Name (Z-A)
              </button>
              <button
                onClick={() => setSortBy('enrollment')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  sortBy === 'enrollment'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-gray-700 border border-gray-300 hover:border-indigo-400'
                }`}
              >
                Enrollment
              </button>
              <button
                onClick={() => setSortBy('department')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  sortBy === 'department'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-gray-700 border border-gray-300 hover:border-indigo-400'
                }`}
              >
                Department
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {filteredAndSortedStudents.length > 0 ? (
              filteredAndSortedStudents.map((student) => (
                <div
                  key={student.uid}
                  onClick={() => onStudentClick(student)}
                  className="p-4 bg-white rounded-lg border border-gray-200 hover:border-indigo-400 hover:shadow-lg hover:bg-indigo-50/50 transition-all duration-200 cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1">
                      <div className="w-12 h-12 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-full flex items-center justify-center flex-shrink-0 border-2 border-indigo-200 group-hover:border-indigo-400 transition-colors">
                        <User className="w-6 h-6 text-indigo-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-gray-900 group-hover:text-indigo-600 transition-colors">
                          {student.fullName || 'Unknown Student'}
                        </h3>
                        <div className="mt-2 space-y-1">
                          {student.email && (
                            <div className="flex items-center space-x-2 text-sm text-gray-600">
                              <Mail className="w-4 h-4 text-gray-400" />
                              <span className="truncate">{student.email}</span>
                            </div>
                          )}
                          {student.enrollmentNo && (
                            <div className="flex items-center space-x-2 text-sm text-gray-600">
                              <FileText className="w-4 h-4 text-gray-400" />
                              <span>{student.enrollmentNo}</span>
                            </div>
                          )}
                          <div className="flex items-center flex-wrap gap-2 mt-2">
                            {student.department && (
                              <span className="px-2 py-1 bg-blue-50 text-blue-700 text-xs font-medium rounded border border-blue-200">
                                {student.department}
                              </span>
                            )}
                            {student.yearSemester && (
                              <span className="px-2 py-1 bg-purple-50 text-purple-700 text-xs font-medium rounded border border-purple-200">
                                {student.yearSemester}
                              </span>
                            )}
                            {student.section && (
                              <span className="px-2 py-1 bg-green-50 text-green-700 text-xs font-medium rounded border border-green-200">
                                {student.section}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-indigo-600 transition-colors flex-shrink-0 mt-1" />
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                  <Search className="w-8 h-8 text-gray-400" />
                </div>
                <p className="text-gray-600 font-medium mb-1">No students found</p>
                <p className="text-sm text-gray-500">Try adjusting your search criteria</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ViewAllStudentsModal;
