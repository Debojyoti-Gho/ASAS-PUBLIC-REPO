import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, BookOpen, Search, CheckCircle, AlertTriangle, 
  Trash2, Save, RefreshCw, User, X
} from 'lucide-react';
import { db } from '../firebaseConfig';
import { ref, get, update, onValue } from 'firebase/database';
import { sendElectiveAssignmentEmailToStudent } from '../emailService';

const ElectiveAssignmentSection = ({ students, teacherName }) => {
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudents, setSelectedStudents] = useState(new Set());
  const [selectedSubjects, setSelectedSubjects] = useState(new Set());
  
  const [existingAssignments, setExistingAssignments] = useState({});

  const stats = useMemo(() => {
    const assignedStudents = Object.keys(existingAssignments).length;
    const assignedSubjectsSet = new Set();
    Object.values(existingAssignments).forEach(data => {
      const electives = data.electives || (data.subject ? [{ subject: data.subject }] : []);
      electives.forEach(e => {
        if (e.subject) assignedSubjectsSet.add(e.subject);
      });
    });
    return {
      assignedStudents,
      assignedSubjects: assignedSubjectsSet.size
    };
  }, [existingAssignments]);

  useEffect(() => {
    fetchSubjects();
    fetchAssignments();
  }, []);

  const fetchSubjects = async () => {
    try {
      const subjectsRef = ref(db, 'subjects');
      const snapshot = await get(subjectsRef);
      if (snapshot.exists()) {
        const subjectsData = snapshot.val();
        const subjectsList = Object.entries(subjectsData)
          .map(([id, data]) => {
            if (typeof data === 'string') {
              return { id, name: data, type: 'regular' };
            }
            return { id, ...data };
          })
          .filter(s => s.type === 'elective');
        setSubjects(subjectsList);
      }
    } catch (error) {
      console.error('Error fetching subjects:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAssignments = () => {
    const assignmentsRef = ref(db, 'studentElectives');
    onValue(assignmentsRef, (snapshot) => {
      if (snapshot.exists()) {
        setExistingAssignments(snapshot.val());
      } else {
        setExistingAssignments({});
      }
    });
  };

  const filteredStudents = useMemo(() => {
    if (!students || !Array.isArray(students)) return [];
    return students.filter(student => {
      const name = student.fullName || student.name || (student.profile && (student.profile.fullName || student.profile.name)) || "";
      const id = student.enrollmentNo || student.regNo || (student.profile && (student.profile.enrollmentNo || student.profile.regNo)) || "";
      const dept = student.department || (student.profile && student.profile.department) || "";
      
      const query = searchQuery.toLowerCase();
      return name.toLowerCase().includes(query) || 
             id.toLowerCase().includes(query) || 
             dept.toLowerCase().includes(query);
    });
  }, [students, searchQuery]);

  const toggleStudentSelection = (uid) => {
    const newSelected = new Set(selectedStudents);
    if (newSelected.has(uid)) {
      newSelected.delete(uid);
    } else {
      newSelected.add(uid);
    }
    setSelectedStudents(newSelected);
  };

  const selectAllFiltered = () => {
    const newSelected = new Set(selectedStudents);
    filteredStudents.forEach(student => newSelected.add(student.uid));
    setSelectedStudents(newSelected);
  };

  const clearSelection = () => {
    setSelectedStudents(new Set());
  };

  const handleAssign = async () => {
    if (selectedStudents.size === 0) {
      setMessage({ type: 'error', text: 'Please select at least one student' });
      return;
    }
    if (selectedSubjects.size === 0) {
      setMessage({ type: 'error', text: 'Please select at least one subject' });
      return;
    }

    setSaving(true);
    setMessage({ type: '', text: '' });

    try {
      const updates = {};
      const assignmentTime = new Date().toISOString();
      const emailPromises = [];
      
      for (const uid of selectedStudents) {
        const student = students.find(s => s.uid === uid);
        
        // Get existing electives for this student
        const existingData = existingAssignments[uid];
        let electivesList = [];
        
        if (existingData && existingData.electives) {
          electivesList = [...existingData.electives];
        } else if (existingData && existingData.subject) {
          // Migrate old single subject format to new array format
          electivesList = [{
            subject: existingData.subject,
            assignedAt: existingData.assignedAt || assignmentTime
          }];
        }
        
        // Add new electives (avoid duplicates)
        const subjectsToAdd = Array.from(selectedSubjects).filter(
          subject => !electivesList.some(e => e.subject === subject)
        );
        
        subjectsToAdd.forEach(subject => {
          electivesList.push({
            subject: subject,
            assignedAt: assignmentTime
          });
        });
        
        const assignmentData = {
          electives: electivesList,
          updatedAt: assignmentTime
        };
        
        // Store electives array
        updates[`studentElectives/${uid}`] = assignmentData;
        updates[`users/${uid}/electiveSubject`] = assignmentData;

        // Send email to student if they have an email address
        if (student && student.email) {
          const subjectNames = subjectsToAdd.join(', ');
          emailPromises.push(
            sendElectiveAssignmentEmailToStudent({
              studentName: student.fullName || student.name || (student.profile && (student.profile.fullName || student.profile.name)),
              studentEmail: student.email,
              electiveSubject: subjectNames,
              department: student.department || (student.profile && student.profile.department),
              regNo: student.enrollmentNo || student.regNo || (student.profile && (student.profile.enrollmentNo || student.profile.regNo)),
              yearOfStudy: student.yearOfStudy || student.year || (student.profile && (student.profile.yearOfStudy || student.profile.year)),
              semester: student.yearSemester || student.semester || (student.profile && (student.profile.yearSemester || student.profile.semester)),
              teacherName: teacherName
            })
          );
        }
      }

      await update(ref(db), updates);
      
      // Send emails to all students
      const emailResults = await Promise.allSettled(emailPromises);
      const successfulEmails = emailResults.filter(r => r.status === 'fulfilled' && r.value.success).length;
      
      let successMessage = `Successfully assigned ${selectedSubjects.size} elective subject(s) to ${selectedStudents.size} student(s)`;
      if (successfulEmails > 0) {
        successMessage += `. ${successfulEmails} email(s) sent successfully.`;
      }
      
      setMessage({ type: 'success', text: successMessage });
      setSelectedStudents(new Set());
      setSelectedSubjects(new Set());
      
      setTimeout(() => setMessage({ type: '', text: '' }), 5000);
    } catch (error) {
      console.error('Error assigning elective:', error);
      setMessage({ type: 'error', text: 'Failed to assign elective' });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAssignment = async (uid, subjectToRemove = null) => {
    try {
      const updates = {};
      const existingData = existingAssignments[uid];
      
      if (subjectToRemove && existingData && existingData.electives) {
        // Remove specific elective from the list
        const updatedElectives = existingData.electives.filter(
          e => e.subject !== subjectToRemove
        );
        
        if (updatedElectives.length > 0) {
          // Update with remaining electives
          updates[`studentElectives/${uid}`] = {
            electives: updatedElectives,
            updatedAt: new Date().toISOString()
          };
          updates[`users/${uid}/electiveSubject`] = {
            electives: updatedElectives,
            updatedAt: new Date().toISOString()
          };
        } else {
          // No electives left, remove the entire record
          updates[`studentElectives/${uid}`] = null;
          updates[`users/${uid}/electiveSubject`] = null;
        }
      } else {
        // Remove all electives (backward compatibility)
        updates[`studentElectives/${uid}`] = null;
        updates[`users/${uid}/electiveSubject`] = null;
      }
      
      await update(ref(db), updates);
      setMessage({ type: 'success', text: subjectToRemove ? `Removed ${subjectToRemove} successfully` : 'Assignment removed successfully' });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error removing assignment:', error);
      setMessage({ type: 'error', text: 'Failed to remove assignment' });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header Card */}
      <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100 overflow-hidden relative">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50 rounded-full blur-3xl -mr-32 -mt-32 opacity-50" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">Elective Assignments</h2>
            <p className="text-gray-500 mt-2 font-medium text-sm md:text-base">Assign multiple elective subjects to students. Schedule (day, period, room, teacher) comes from the routine.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="bg-indigo-100 text-indigo-700 px-4 py-2 rounded-2xl text-sm font-bold flex items-center gap-2" title={`${selectedStudents.size} students currently selected`}>
              <Users size={16} />
              {stats.assignedStudents} / {students?.length || 0} Students Assigned
            </div>
            <div className="bg-emerald-100 text-emerald-700 px-4 py-2 rounded-2xl text-sm font-bold flex items-center gap-2" title={`${selectedSubjects.size} subjects currently selected`}>
              <BookOpen size={16} />
              {stats.assignedSubjects} / {subjects.length} Subjects Assigned
            </div>
          </div>
        </div>
      </div>

      {message.text && (
        <div className={`p-4 rounded-2xl flex items-center gap-3 animate-in zoom-in-95 duration-300 ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-red-50 text-red-700 border border-red-100'
        }`}>
          {message.type === 'success' ? <CheckCircle size={20} /> : <AlertTriangle size={20} />}
          <p className="font-semibold">{message.text}</p>
        </div>
      )}

      <div className="flex flex-col gap-8">
        {/* Top Section: Student Selection */}
        <div className="w-full space-y-6">
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-6 border-b border-gray-50 bg-gray-50/30">
              <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="relative w-full md:w-96">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="text"
                    placeholder="Search students by name, ID, or dept..."
                    className="w-full pl-12 pr-4 py-3 bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none text-gray-700"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="flex gap-2 w-full md:w-auto">
                  <button 
                    onClick={selectAllFiltered}
                    className="flex-1 md:flex-none px-4 py-2.5 bg-indigo-50 text-indigo-600 rounded-xl font-bold text-sm hover:bg-indigo-100 transition-colors"
                  >
                    Select All
                  </button>
                  <button 
                    onClick={clearSelection}
                    className="flex-1 md:flex-none px-4 py-2.5 bg-gray-50 text-gray-600 rounded-xl font-bold text-sm hover:bg-gray-100 transition-colors"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>

            <div className="max-h-[500px] overflow-y-auto overflow-x-auto border-t border-gray-50">
              {/* Desktop Table */}
              <table className="w-full hidden md:table">
                <thead>
                  <tr className="bg-gray-50/50">
                    <th className="px-6 py-4 text-left">
                      <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest">
                        <User size={14} />
                        Student
                      </div>
                    </th>
                    <th className="px-6 py-4 text-left">
                      <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest">
                        <BookOpen size={14} />
                        Department
                      </div>
                    </th>
                    <th className="px-6 py-4 text-right">
                      <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">Action</div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredStudents.length > 0 ? (
                    filteredStudents.map(student => (
                      <tr 
                        key={student.uid} 
                        className={`hover:bg-indigo-50/30 transition-colors cursor-pointer ${selectedStudents.has(student.uid) ? 'bg-indigo-50/50' : ''}`}
                        onClick={() => toggleStudentSelection(student.uid)}
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-4">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${selectedStudents.has(student.uid) ? 'bg-indigo-500 text-white' : 'bg-gray-100 text-gray-500'}`}>
                              {(student.fullName || student.name || (student.profile && (student.profile.fullName || student.profile.name)) || 'S').charAt(0)}
                            </div>
                            <div>
                              <div className="font-bold text-gray-900">{student.fullName || student.name || (student.profile && (student.profile.fullName || student.profile.name))}</div>
                              <div className="text-xs font-medium text-gray-500">{student.enrollmentNo || student.regNo || (student.profile && (student.profile.enrollmentNo || student.profile.regNo))}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col">
                            <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-lg text-xs font-bold w-fit">
                              {student.department || (student.profile && student.profile.department)}
                            </span>
                            <span className="text-[10px] text-gray-400 mt-1 font-bold uppercase tracking-tighter">
                              Year {student.yearOfStudy || student.year || (student.profile && (student.profile.yearOfStudy || student.profile.year)) || 'N/A'} / 
                              Sem {student.yearSemester || student.semester || (student.profile && (student.profile.yearSemester || student.profile.semester)) || 'N/A'}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className={`inline-flex items-center justify-center w-6 h-6 rounded-full border-2 transition-all ${
                            selectedStudents.has(student.uid) 
                              ? 'bg-indigo-500 border-indigo-500' 
                              : 'border-gray-200'
                          }`}>
                            {selectedStudents.has(student.uid) && <CheckCircle size={14} className="text-white" />}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="3" className="px-6 py-12 text-center text-gray-500 font-medium">
                        No students found matching your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Mobile List View */}
              <div className="md:hidden divide-y divide-gray-50">
                {filteredStudents.length > 0 ? (
                  filteredStudents.map(student => (
                    <div 
                      key={student.uid}
                      className={`p-4 flex items-center justify-between cursor-pointer transition-colors ${selectedStudents.has(student.uid) ? 'bg-indigo-50/50' : 'active:bg-gray-50'}`}
                      onClick={() => toggleStudentSelection(student.uid)}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${selectedStudents.has(student.uid) ? 'bg-indigo-500 text-white' : 'bg-gray-100 text-gray-500'}`}>
                          {(student.fullName || student.name || (student.profile && (student.profile.fullName || student.profile.name)) || 'S').charAt(0)}
                        </div>
                        <div>
                          <div className="font-bold text-gray-900 text-sm">{student.fullName || student.name || (student.profile && (student.profile.fullName || student.profile.name))}</div>
                          <div className="flex flex-col gap-0.5 mt-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-tight">{student.enrollmentNo || student.regNo || (student.profile && (student.profile.enrollmentNo || student.profile.regNo))}</span>
                              <span className="px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded text-[10px] font-bold uppercase">
                                {student.department || (student.profile && student.profile.department)}
                              </span>
                            </div>
                            <span className="text-[9px] text-gray-400 font-bold uppercase tracking-tight">
                              Year {student.yearOfStudy || student.year || (student.profile && (student.profile.yearOfStudy || student.profile.year)) || 'N/A'} / 
                              Sem {student.yearSemester || student.semester || (student.profile && (student.profile.yearSemester || student.profile.semester)) || 'N/A'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className={`inline-flex items-center justify-center w-6 h-6 rounded-full border-2 transition-all ${
                        selectedStudents.has(student.uid) 
                          ? 'bg-indigo-500 border-indigo-500' 
                          : 'border-gray-200'
                      }`}>
                        {selectedStudents.has(student.uid) && <CheckCircle size={14} className="text-white" />}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-12 text-center text-gray-500 font-medium">
                    No students found matching your search.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mid Section: Subject Selection Only */}
        <div className="w-full space-y-6">
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-8 space-y-6 md:space-y-8">
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <Save size={20} />
              </div>
              Select Elective Subject
            </h3>

            {/* Subject Selection Grid */}
            <div className="space-y-4">
              {subjects.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  {subjects.map(subject => (
                    <button
                      key={subject.id}
                      onClick={() => {
                        const newSelected = new Set(selectedSubjects);
                        if (newSelected.has(subject.name)) {
                          newSelected.delete(subject.name);
                        } else {
                          newSelected.add(subject.name);
                        }
                        setSelectedSubjects(newSelected);
                      }}
                      className={`p-4 rounded-3xl border-2 transition-all flex flex-col items-center justify-center gap-3 text-center group relative overflow-hidden ${
                        selectedSubjects.has(subject.name)
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-md ring-4 ring-indigo-500/10'
                          : 'border-gray-100 bg-white hover:border-indigo-200 text-gray-600 hover:shadow-sm'
                      }`}
                    >
                      {selectedSubjects.has(subject.name) && (
                        <div className="absolute top-2 right-2">
                          <CheckCircle size={16} className="text-indigo-600" />
                        </div>
                      )}
                      <div className={`p-3 rounded-2xl transition-colors ${
                        selectedSubjects.has(subject.name) ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-400 group-hover:bg-indigo-100 group-hover:text-indigo-500'
                      }`}>
                        <BookOpen size={20} />
                      </div>
                      <span className="font-bold text-xs md:text-sm leading-tight">{subject.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-8 border-2 border-dashed border-gray-100 rounded-3xl text-center">
                  <p className="text-gray-400 font-medium">No elective subjects available. Mark subjects as "Elective" in Subject Manager.</p>
                </div>
              )}
            </div>

            <button
              onClick={handleAssign}
              disabled={saving || selectedStudents.size === 0 || selectedSubjects.size === 0}
              className={`w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all shadow-lg active:scale-[0.98] ${
                saving || selectedStudents.size === 0 || selectedSubjects.size === 0
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed shadow-none'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-indigo-500/20'
              }`}
            >
              {saving ? (
                <>
                  <RefreshCw size={20} className="animate-spin" />
                  <span>Assigning...</span>
                </>
              ) : (
                <>
                  <CheckCircle size={20} />
                  <span>Assign {selectedSubjects.size} Elective{selectedSubjects.size !== 1 ? 's' : ''} to {selectedStudents.size} Student{selectedStudents.size !== 1 ? 's' : ''}</span>
                </>
              )}
            </button>

            <div className="bg-blue-50/50 rounded-2xl p-4 border border-blue-100 flex gap-3">
              <AlertTriangle className="text-blue-500 shrink-0" size={18} />
              <p className="text-xs text-blue-800 font-medium leading-relaxed">
                Students will see their elective class in their dashboard based on the routine schedule. The routine defines when and where each elective subject is taught.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Existing Assignments Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 md:p-8 border-b border-gray-50">
          <h3 className="text-xl md:text-2xl font-bold text-gray-900">Current Assignments</h3>
          <p className="text-gray-500 mt-1 font-medium text-sm md:text-base">Review and manage already assigned elective subjects</p>
        </div>
        <div className="overflow-x-auto">
          {/* Desktop Table View */}
          <table className="w-full hidden md:table">
            <thead>
              <tr className="bg-gray-50/50">
                <th className="px-6 py-4 text-left text-xs font-bold text-gray-400 uppercase tracking-widest">Student</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-gray-400 uppercase tracking-widest">Assigned Subject</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-gray-400 uppercase tracking-widest">Assigned On</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-gray-400 uppercase tracking-widest">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {Object.entries(existingAssignments).length > 0 ? (
                Object.entries(existingAssignments).map(([uid, data]) => {
                  const student = students.find(s => s.uid === uid);
                  if (!student) return null;
                  
                  // Handle both old single subject format and new array format
                  const electives = data.electives || (data.subject ? [{ subject: data.subject, assignedAt: data.assignedAt }] : []);
                  
                  return (
                    <tr key={uid} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-bold text-gray-900">{student.name}</div>
                        <div className="text-xs text-gray-500">{student.regNo || student.enrollmentNo}</div>
                      </td>
                      <td className="px-6 py-4">
                        {electives.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {electives.map((elective, index) => (
                              <div key={index} className="flex items-center gap-2 bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-bold">
                                <span>{elective.subject}</span>
                                <button
                                  onClick={() => handleRemoveAssignment(uid, elective.subject)}
                                  className="hover:text-red-500 transition-colors"
                                  title={`Remove ${elective.subject}`}
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-gray-400 italic">No electives assigned</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-xs font-medium text-gray-700">
                          {data.updatedAt ? new Date(data.updatedAt).toLocaleDateString() : 
                           (electives.length > 0 && electives[0].assignedAt ? new Date(electives[0].assignedAt).toLocaleDateString() : 'N/A')}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {electives.length > 0 && (
                          <button 
                            onClick={() => handleRemoveAssignment(uid)}
                            className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                            title="Remove All Electives"
                          >
                            <Trash2 size={18} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                }).filter(Boolean)
              ) : (
                <tr>
                  <td colSpan="4" className="px-6 py-12 text-center text-gray-400 font-medium italic">
                    No elective assignments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Mobile List View */}
          <div className="md:hidden divide-y divide-gray-50">
            {Object.entries(existingAssignments).length > 0 ? (
              Object.entries(existingAssignments).map(([uid, data]) => {
                const student = students.find(s => s.uid === uid);
                if (!student) return null;
                
                // Handle both old single subject format and new array format
                const electives = data.electives || (data.subject ? [{ subject: data.subject, assignedAt: data.assignedAt }] : []);
                
                return (
                  <div key={uid} className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-gray-900">{student.name}</div>
                      {electives.length > 0 && (
                        <button 
                          onClick={() => handleRemoveAssignment(uid)}
                          className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      <span className="text-xs text-gray-500 font-medium">Electives:</span>
                      {electives.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {electives.map((elective, index) => (
                            <div key={index} className="flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2 py-1 rounded-lg text-xs font-bold">
                              <span>{elective.subject}</span>
                              <button
                                onClick={() => handleRemoveAssignment(uid, elective.subject)}
                                className="hover:text-red-500 transition-colors ml-1"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-400 italic text-xs">No electives assigned</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-500">Last Updated:</span>
                      <span className="text-gray-700">
                        {data.updatedAt ? new Date(data.updatedAt).toLocaleDateString() : 
                         (electives.length > 0 && electives[0].assignedAt ? new Date(electives[0].assignedAt).toLocaleDateString() : 'N/A')}
                      </span>
                    </div>
                  </div>
                );
              }).filter(Boolean)
            ) : (
              <div className="p-12 text-center text-gray-400 font-medium italic">
                No elective assignments found.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ElectiveAssignmentSection;
