import React, { useState, useEffect, useMemo } from 'react';
import { X, Users, RefreshCw, CheckCircle, AlertTriangle, Plus, Trash2, Mail, UserPlus, Search, Filter, Download } from 'lucide-react';
import { ref, update } from 'firebase/database';
import { db } from '../firebaseConfig';
import ModernProgressBar from './ModernProgressBar';
import { autoAssignGroups, getGroupStats, getAllGroups } from '../groupUtils';
import { sendGroupAssignmentEmail } from '../emailService';
import * as XLSX from 'xlsx';

const GroupAssignmentModal = ({ isOpen, onClose, students, onStudentsUpdated, teacherName, selectedStudentsUids = [] }) => {
  const [groupSize, setGroupSize] = useState(20);
  const [isAssigning, setIsAssigning] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isProcessingManual, setIsProcessingManual] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0, title: '', subtitle: '', isVisible: false });
  const [message, setMessage] = useState({ type: '', text: '' });
  const [groupStats, setGroupStats] = useState(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedGroupForManual, setSelectedGroupForManual] = useState('');
  const [availableGroups, setAvailableGroups] = useState([]);
  const [sendEmails, setSendEmails] = useState(true);
  
  // Internal selection state
  const [internalSelection, setInternalSelection] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [rollFrom, setRollFrom] = useState('');
  const [rollTo, setRollTo] = useState('');
  const [filterGroup, setFilterGroup] = useState('all');

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const initialSelection = {};
      (selectedStudentsUids || []).forEach(uid => {
        initialSelection[uid] = true;
      });
      setInternalSelection(initialSelection);
    }
  }, [isOpen]);

  useEffect(() => {
    if (students) {
      const groups = getAllGroups(students);
      setAvailableGroups(groups);
      const stats = getGroupStats(students);
      setGroupStats(stats);
    }
  }, [students]);

  // Filtered students for the internal list
  const filteredStudents = useMemo(() => {
    if (!students) return [];
    return students.filter(student => {
      const matchesSearch = 
        (student.fullName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (student.enrollmentNo || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (student.email || '').toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesRoll = (() => {
        if (!rollFrom && !rollTo) return true;
        const roll = parseInt(student.rollNo);
        if (isNaN(roll)) return false;
        
        const from = rollFrom ? parseInt(rollFrom) : -Infinity;
        const to = rollTo ? parseInt(rollTo) : Infinity;
        
        return roll >= from && roll <= to;
      })();

      const matchesGroup = filterGroup === 'all' || 
        (filterGroup === 'unassigned' && !student.group) ||
        (student.group === filterGroup);
        
      return matchesSearch && matchesRoll && matchesGroup;
    });
  }, [students, searchTerm, rollFrom, rollTo, filterGroup]);

  if (!isOpen) return null;

  const handleExportToExcel = () => {
    if (!students || students.length === 0) {
      setMessage({ type: 'error', text: 'No student data to export' });
      return;
    }

    try {
      const exportData = students.map(student => ({
        'Full Name': student.fullName || 'N/A',
        'Enrollment No': student.enrollmentNo || 'N/A',
        'Roll No': student.rollNo || 'N/A',
        'Email': student.email || 'N/A',
        'Department': student.department || 'N/A',
        'Year': student.yearOfStudy || student.year || 'N/A',
        'Semester': student.yearSemester || student.semester || 'N/A',
        'Group': student.group || 'Unassigned',
        'Last Updated': student.groupUpdatedAt ? new Date(student.groupUpdatedAt).toLocaleString() : 'N/A'
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Group Assignments');

      // Set column widths for better readability
      const wscols = [
        { wch: 25 }, // Full Name
        { wch: 15 }, // Enrollment No
        { wch: 10 }, // Roll No
        { wch: 25 }, // Email
        { wch: 15 }, // Department
        { wch: 10 }, // Year
        { wch: 10 }, // Semester
        { wch: 15 }, // Group
        { wch: 20 }  // Last Updated
      ];
      worksheet['!cols'] = wscols;

      XLSX.writeFile(workbook, `Group_Assignments_${new Date().toISOString().split('T')[0]}.xlsx`);
      setMessage({ type: 'success', text: 'Excel report downloaded successfully' });
    } catch (error) {
      console.error('Error exporting to Excel:', error);
      setMessage({ type: 'error', text: 'Failed to generate Excel report' });
    }
  };

  const handleGroupSizeChange = (e) => {
    setGroupSize(parseInt(e.target.value) || 1);
  };

  const notifyAndSync = async (updatedStudents, successText) => {
    setMessage({ type: 'success', text: successText });
    if (onStudentsUpdated) {
      onStudentsUpdated(updatedStudents);
    }
    const stats = getGroupStats(updatedStudents);
    setGroupStats(stats);
    setAvailableGroups(getAllGroups(updatedStudents));
    
    setTimeout(() => {
      setMessage({ type: '', text: '' });
    }, 5000);
  };

  const handleAutoAssignGroups = async () => {
    if (!students || students.length === 0) {
      setMessage({ type: 'error', text: 'No students available to assign groups' });
      return;
    }

    if (!window.confirm(`This will automatically re-assign ALL ${students.length} students to groups of ${groupSize}. Continue?`)) {
      return;
    }

    setIsAssigning(true);
    setMessage({ type: '', text: '' });
    setBulkProgress({
      current: 0,
      total: students.length,
      title: 'Auto-Assigning Groups',
      subtitle: `Organizing ${students.length} students into groups of ${groupSize}...`,
      isVisible: true
    });

    try {
      const result = await autoAssignGroups(students, groupSize);
      let completed = 0;

      for (const [studentId, group] of Object.entries(result)) {
        const studentRef = ref(db, `users/${studentId}`);
        await update(studentRef, {
          group: group,
          groupUpdatedAt: new Date().toISOString(),
          groupUpdatedBy: 'teacher'
        });

        if (sendEmails) {
          const student = students.find(s => s.uid === studentId);
          if (student && student.email) {
            await sendGroupAssignmentEmail({
              studentName: student.fullName || 'Student',
              studentEmail: student.email,
              groupName: group,
              teacherName: teacherName
            });
          }
        }
        
        completed++;
        setBulkProgress(prev => ({ ...prev, current: completed }));
      }

      const updatedStudents = students.map(student => ({
        ...student,
        group: result[student.uid]
      }));

      await notifyAndSync(updatedStudents, `Successfully auto-assigned ${students.length} students`);
    } catch (error) {
      console.error('Error auto-assigning groups:', error);
      setMessage({ type: 'error', text: `Failed to assign groups: ${error.message}` });
    } finally {
      setIsAssigning(false);
    }
  };

  const handleManualAssign = async () => {
    const selectedUids = Object.keys(internalSelection).filter(uid => internalSelection[uid]);
    
    if (selectedUids.length === 0) {
      setMessage({ type: 'error', text: 'Please select students from the list below' });
      return;
    }
    if (!selectedGroupForManual && !newGroupName) {
      setMessage({ type: 'error', text: 'Please select an existing group or enter a new group name' });
      return;
    }

    const groupToAssign = newGroupName.trim() || selectedGroupForManual;
    setIsProcessingManual(true);
    setMessage({ type: '', text: '' });
    setBulkProgress({
      current: 0,
      total: selectedUids.length,
      title: 'Manual Assignment',
      subtitle: `Moving ${selectedUids.length} students to group ${groupToAssign}...`,
      isVisible: true
    });

    try {
      const updatedStudents = [...students];
      let completed = 0;

      for (const uid of selectedUids) {
        const studentRef = ref(db, `users/${uid}`);
        await update(studentRef, {
          group: groupToAssign,
          groupUpdatedAt: new Date().toISOString(),
          groupUpdatedBy: 'teacher'
        });

        const studentIdx = updatedStudents.findIndex(s => s.uid === uid);
        if (studentIdx !== -1) {
          updatedStudents[studentIdx] = { ...updatedStudents[studentIdx], group: groupToAssign };
          
          if (sendEmails && updatedStudents[studentIdx].email) {
            await sendGroupAssignmentEmail({
              studentName: updatedStudents[studentIdx].fullName || 'Student',
              studentEmail: updatedStudents[studentIdx].email,
              groupName: groupToAssign,
              teacherName: teacherName
            });
          }
        }
        
        completed++;
        setBulkProgress(prev => ({ ...prev, current: completed }));
      }

      setNewGroupName('');
      setInternalSelection({});
      await notifyAndSync(updatedStudents, `Successfully assigned ${selectedUids.length} students to group ${groupToAssign}`);
    } catch (error) {
      console.error('Error manual assigning groups:', error);
      setMessage({ type: 'error', text: `Failed to assign group: ${error.message}` });
    } finally {
      setIsProcessingManual(false);
    }
  };

  const handleDeleteGroup = async (groupName) => {
    if (!window.confirm(`Are you sure you want to delete group ${groupName}? This will remove all students from this group.`)) {
      return;
    }

    const studentsInGroup = students.filter(s => s.group === groupName);
    setIsProcessingManual(true);
    setBulkProgress({
      current: 0,
      total: studentsInGroup.length,
      title: 'Deleting Group',
      subtitle: `Removing ${studentsInGroup.length} students from group ${groupName}...`,
      isVisible: true
    });

    try {
      let completed = 0;
      for (const student of studentsInGroup) {
        const studentRef = ref(db, `users/${student.uid}`);
        await update(studentRef, {
          group: null,
          groupUpdatedAt: new Date().toISOString(),
          groupUpdatedBy: 'teacher'
        });
        completed++;
        setBulkProgress(prev => ({ ...prev, current: completed }));
      }

      const updatedStudents = students.map(s => 
        s.group === groupName ? { ...s, group: null } : s
      );

      await notifyAndSync(updatedStudents, `Group ${groupName} deleted successfully`);
    } catch (error) {
      console.error('Error deleting group:', error);
      setMessage({ type: 'error', text: `Failed to delete group: ${error.message}` });
    } finally {
      setIsProcessingManual(false);
    }
  };

  const handleResetGroups = async () => {
    if (!window.confirm('This will REMOVE all students from their current groups. Continue?')) {
      return;
    }

    setIsResetting(true);
    setMessage({ type: '', text: '' });
    setBulkProgress({
      current: 0,
      total: students.length,
      title: 'Resetting All Groups',
      subtitle: `Clearing group assignments for ${students.length} students...`,
      isVisible: true
    });

    try {
      let completed = 0;
      for (const student of students) {
        const studentRef = ref(db, `users/${student.uid}`);
        await update(studentRef, {
          group: null,
          groupUpdatedAt: new Date().toISOString(),
          groupUpdatedBy: 'teacher'
        });
        completed++;
        setBulkProgress(prev => ({ ...prev, current: completed }));
      }

      const updatedStudents = students.map(student => ({
        ...student,
        group: null
      }));

      await notifyAndSync(updatedStudents, `Successfully reset all student groups`);
    } catch (error) {
      console.error('Error resetting groups:', error);
      setMessage({ type: 'error', text: `Failed to reset groups: ${error.message}` });
    } finally {
      setIsResetting(false);
    }
  };

  const currentStats = groupStats || getGroupStats(students);
  const selectedCount = Object.values(internalSelection).filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose} />

      <div className="relative bg-white rounded-[2rem] shadow-2xl w-full max-w-3xl max-h-[80vh] h-auto overflow-hidden animate-slideUp border border-white/20 flex flex-col">
        {/* Header Section - Fixed at top */}
        <div className="bg-gradient-to-br from-indigo-600 via-purple-600 to-violet-700 p-5 text-white relative overflow-hidden flex-shrink-0">
          <div className="absolute top-0 right-0 w-48 h-48 bg-white/10 rounded-full -mr-24 -mt-24 blur-3xl" />
          <div className="relative z-10 flex justify-between items-start">
            <div>
              <div className="flex items-center space-x-2 mb-1">
                <div className="p-1 bg-white/20 rounded-lg backdrop-blur-md">
                  <Users className="w-3.5 h-3.5 text-white" />
                </div>
                <span className="text-[9px] font-bold tracking-[0.2em] uppercase opacity-80">Management Portal</span>
              </div>
              <h1 className="text-xl font-black tracking-tight">Student Groups</h1>
              <p className="text-indigo-100/80 text-[10px] mt-0.5">Configure lab divisions and manual assignments</p>
            </div>
            <button onClick={onClose} className="p-1.5 bg-white/10 hover:bg-white/20 rounded-xl transition-all border border-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message Banner - Fixed below header */}
        {message.text && (
          <div className={`px-6 py-2 flex items-center space-x-3 animate-slideDown flex-shrink-0 ${
            message.type === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
          }`}>
            {message.type === 'success' ? <CheckCircle className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            <p className="text-[10px] font-bold">{message.text}</p>
          </div>
        )}

        {/* Scrollable Content Container */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5">
          <div className="space-y-6">
            
            {/* 1. Statistics Overview */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-3">
                  <div className="w-1.5 h-6 bg-indigo-600 rounded-full" />
                  <h2 className="text-lg font-black text-gray-900">Current Groups</h2>
                  <button
                    onClick={handleExportToExcel}
                    className="flex items-center space-x-1.5 px-3 py-1 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded-lg transition-all border border-emerald-100 group"
                    title="Export all group assignments to Excel"
                  >
                    <Download className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-black uppercase tracking-wider">Excel Report</span>
                  </button>
                </div>
                <div className="flex items-center space-x-4">
                  <div className="text-right">
                    <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Students</p>
                    <p className="text-base font-black text-indigo-600 leading-none">{currentStats.totalStudents}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Groups</p>
                    <p className="text-base font-black text-purple-600 leading-none">{currentStats.totalGroups}</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-gray-50/50 rounded-2xl border border-gray-100 p-4">
                {currentStats.totalGroups === 0 ? (
                  <div className="text-center py-2">
                    <p className="text-gray-400 text-xs font-medium italic">No groups assigned yet</p>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(currentStats.studentsPerGroup).map(([group, count]) => (
                      <div key={group} className="flex items-center bg-white border border-gray-200 px-3 py-1.5 rounded-xl shadow-sm hover:shadow-md transition-all group">
                        <div className="mr-2">
                          <p className="font-black text-indigo-600 text-sm leading-none">{group}</p>
                        </div>
                        <div className="h-4 w-px bg-gray-100 mr-2" />
                        <div className="mr-2">
                          <p className="font-black text-gray-900 text-xs leading-none">{count}</p>
                        </div>
                        <button 
                          onClick={() => handleDeleteGroup(group)}
                          className="p-1 text-gray-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* 2. Manual Student Selection List */}
            <section>
              <div className="flex flex-col gap-3 mb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-1.5 h-6 bg-emerald-500 rounded-full" />
                    <h2 className="text-lg font-black text-gray-900">Select Students</h2>
                  </div>
                  <div className="bg-emerald-500 text-white px-2.5 py-1 rounded-full text-[9px] font-black">
                    {selectedCount} Selected
                  </div>
                </div>
                
                <div className="flex flex-wrap items-center gap-2 bg-gray-50/50 p-3 rounded-2xl border border-gray-100">
                  <div className="flex-1 min-w-[150px] relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                    <input 
                      type="text" 
                      placeholder="Search name, email..." 
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 pr-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 w-full"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 px-2 bg-white border border-gray-200 rounded-xl py-1">
                    <span className="text-[9px] font-black text-gray-400 uppercase">Roll Range:</span>
                    <input 
                      type="number" 
                      placeholder="From" 
                      value={rollFrom}
                      onChange={(e) => setRollFrom(e.target.value)}
                      className="w-14 px-2 py-0.5 bg-gray-50 rounded text-[10px] focus:ring-1 focus:ring-emerald-500 outline-none text-center font-bold"
                    />
                    <span className="text-[10px] text-gray-300">-</span>
                    <input 
                      type="number" 
                      placeholder="To" 
                      value={rollTo}
                      onChange={(e) => setRollTo(e.target.value)}
                      className="w-14 px-2 py-0.5 bg-gray-50 rounded text-[10px] focus:ring-1 focus:ring-emerald-500 outline-none text-center font-bold"
                    />
                  </div>
                  <select 
                    value={filterGroup}
                    onChange={(e) => setFilterGroup(e.target.value)}
                    className="py-1.5 px-3 bg-white border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 cursor-pointer min-w-[100px]"
                  >
                    <option value="all">All Groups</option>
                    <option value="unassigned">Unassigned</option>
                    {availableGroups.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
              </div>

              <div className="border border-gray-100 rounded-2xl overflow-hidden bg-white shadow-sm">
                <div className="max-h-56 overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-gray-50 z-20">
                      <tr>
                        <th className="px-5 py-2.5">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded border-gray-300 text-emerald-500 focus:ring-emerald-500"
                            checked={filteredStudents.length > 0 && filteredStudents.every(s => internalSelection[s.uid])}
                            onChange={(e) => {
                              const newSel = { ...internalSelection };
                              filteredStudents.forEach(s => newSel[s.uid] = e.target.checked);
                              setInternalSelection(newSel);
                            }}
                          />
                        </th>
                        <th className="px-5 py-2.5 text-[9px] font-black text-gray-400 uppercase tracking-widest">Student Details</th>
                        <th className="px-5 py-2.5 text-[9px] font-black text-gray-400 uppercase tracking-widest text-center">Group</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {filteredStudents.map(student => (
                        <tr 
                          key={student.uid} 
                          className={`hover:bg-emerald-50/30 transition-colors cursor-pointer ${internalSelection[student.uid] ? 'bg-emerald-50/50' : ''}`}
                          onClick={() => setInternalSelection(prev => ({ ...prev, [student.uid]: !prev[student.uid] }))}
                        >
                          <td className="px-5 py-3" onClick={e => e.stopPropagation()}>
                            <input 
                              type="checkbox" 
                              className="w-4 h-4 rounded border-gray-300 text-emerald-500 focus:ring-emerald-500"
                              checked={internalSelection[student.uid] || false}
                              onChange={(e) => setInternalSelection(prev => ({ ...prev, [student.uid]: e.target.checked }))}
                            />
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2 mb-0.5">
                              <p className="font-bold text-gray-900 text-xs leading-none">{student.fullName}</p>
                              {student.rollNo && (
                                <span className="text-[8px] font-bold bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded-full border border-indigo-100 uppercase">
                                  {student.rollNo}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-gray-400 font-medium truncate max-w-[200px]">{student.enrollmentNo || student.email}</p>
                          </td>
                          <td className="px-5 py-3 text-center">
                            {student.group ? (
                              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-[9px] font-black uppercase">
                                {student.group}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-gray-50 text-gray-400 rounded-full text-[9px] font-black uppercase italic">
                                None
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredStudents.length === 0 && (
                        <tr>
                          <td colSpan="3" className="px-5 py-8 text-center">
                            <Users className="w-8 h-8 text-gray-100 mx-auto mb-2" />
                            <p className="text-gray-400 text-xs font-medium">No students found</p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* 3. Assignment Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-gray-100">
              
              {/* Manual Assignment Column */}
              <div className="space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="w-1 h-5 bg-emerald-500 rounded-full" />
                  <h3 className="font-black text-gray-900 uppercase tracking-tighter text-xs">Assign Selected</h3>
                </div>
                
                <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold text-emerald-800 uppercase tracking-wider">Target Group</span>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <select
                        value={selectedGroupForManual}
                        onChange={(e) => { setSelectedGroupForManual(e.target.value); setNewGroupName(''); }}
                        className="flex-1 px-3 py-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-xs"
                      >
                        <option value="">Existing...</option>
                        {availableGroups.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>

                      <input
                        type="text"
                        placeholder="New..."
                        value={newGroupName}
                        onChange={(e) => { setNewGroupName(e.target.value); setSelectedGroupForManual(''); }}
                        className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-xs"
                      />
                    </div>

                    <button
                      onClick={handleManualAssign}
                      disabled={isProcessingManual || (!selectedGroupForManual && !newGroupName) || selectedCount === 0}
                      className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-black transition-all disabled:opacity-50 flex items-center justify-center space-x-2 shadow-lg shadow-emerald-200 uppercase tracking-widest text-[9px]"
                    >
                      {isProcessingManual ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>Apply Assignment</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Automatic Assignment Column */}
              <div className="space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="w-1 h-5 bg-indigo-600 rounded-full" />
                  <h3 className="font-black text-gray-900 uppercase tracking-tighter text-xs">Smart Auto-Divide</h3>
                </div>

                <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-4 space-y-4">
                  <div className="flex items-center space-x-3">
                    <input
                      type="number"
                      value={groupSize}
                      onChange={handleGroupSizeChange}
                      className="w-16 px-3 py-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-black text-sm text-center text-indigo-600"
                    />
                    <p className="text-[9px] text-indigo-700 font-medium leading-tight">Students per division</p>
                  </div>

                  <button
                    onClick={handleAutoAssignGroups}
                    disabled={isAssigning}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black transition-all disabled:opacity-50 flex items-center justify-center space-x-2 shadow-lg shadow-indigo-200 uppercase tracking-widest text-[9px]"
                  >
                    {isAssigning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Users className="w-3.5 h-3.5" />}
                    <span>Run Smart Division</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-100 pb-2">
              <div className="flex items-center bg-gray-50 px-4 py-2 rounded-xl border border-gray-100">
                <Mail className="w-3.5 h-3.5 text-gray-400 mr-2" />
                <span className="text-[9px] font-bold text-gray-600 uppercase tracking-wider mr-4">Notify</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={sendEmails} onChange={(e) => setSendEmails(e.target.checked)} className="sr-only peer" />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
              
              <button
                onClick={handleResetGroups}
                disabled={isResetting}
                className="px-6 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-[9px] font-black uppercase tracking-[0.2em] transition-all flex items-center space-x-2 border border-rose-100"
              >
                <RefreshCw size={12} className={isResetting ? 'animate-spin' : ''} />
                <span>Reset All</span>
              </button>
            </div>

          </div>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(30px); scale: 0.98; } to { opacity: 1; transform: translateY(0); scale: 1; } }
        @keyframes slideDown { from { transform: translateY(-100%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .animate-fadeIn { animation: fadeIn 0.3s ease-out; }
        .animate-slideUp { animation: slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1); }
        .animate-slideDown { animation: slideDown 0.3s ease-out; }
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #E2E8F0; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #CBD5E1; }
      `}</style>

      <ModernProgressBar
        isVisible={bulkProgress.isVisible}
        progress={bulkProgress.current}
        total={bulkProgress.total}
        title={bulkProgress.title}
        subtitle={bulkProgress.subtitle}
        onComplete={() => setBulkProgress(prev => ({ ...prev, isVisible: false }))}
      />
    </div>
  );
};

export default GroupAssignmentModal;
