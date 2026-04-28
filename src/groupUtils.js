// Group utility functions for student group assignment
import { ref, update } from "firebase/database";

/**
 * Auto-assign students into groups (C1, C2, C3...)
 * @param {Array} students - Array of student objects
 * @param {number} groupSize - Number of students per group (default: 20)
 * @returns {Object} - Object with group assignments { studentId: group }
 */
export const autoAssignGroups = (students, groupSize = 20) => {
  if (!students || students.length === 0) {
    return {};
  }

  // Sort students by enrollment number or name for consistent grouping
  const sortedStudents = [...students].sort((a, b) => {
    // First try to sort by enrollment number
    if (a.enrollmentNo && b.enrollmentNo) {
      return a.enrollmentNo.localeCompare(b.enrollmentNo);
    }
    // Fallback to name
    return (a.fullName || '').localeCompare(b.fullName || '');
  });

  const assignments = {};

  // Assign students to groups
  sortedStudents.forEach((student, index) => {
    const groupNumber = Math.floor(index / groupSize) + 1;
    assignments[student.uid] = `C${groupNumber}`;
  });

  return assignments;
};

/**
 * Get students by group
 * @param {Array} students - Array of student objects
 * @param {string} group - Group identifier (e.g., 'C1')
 * @returns {Array} - Array of students in the specified group
 */
export const getStudentsByGroup = (students, group) => {
  if (!students || !group) return [];

  return students.filter(student => student.group === group);
};

/**
 * Get all groups from students
 * @param {Array} students - Array of student objects
 * @returns {Array} - Array of unique group identifiers
 */
export const getAllGroups = (students) => {
  if (!students) return [];

  const groups = new Set();
  students.forEach(student => {
    if (student.group) {
      groups.add(student.group);
    }
  });

  return Array.from(groups).sort();
};

/**
 * Update student groups in database
 * @param {Object} db - Firebase database reference
 * @param {Array} students - Array of student objects
 * @param {number} groupSize - Number of students per group
 * @returns {Promise<Object>} - Result of the operation
 */
export const updateStudentGroups = async (db, students, groupSize = 20) => {
  if (!db || !students || students.length === 0) {
    return { success: false, message: 'Invalid parameters' };
  }

  try {
    const assignments = autoAssignGroups(students, groupSize);

    // Update each student's group
    for (const [studentId, group] of Object.entries(assignments)) {
      const studentRef = ref(db, `users/${studentId}`);
      await update(studentRef, {
        group: group,
        groupUpdatedAt: new Date().toISOString(),
        groupUpdatedBy: 'teacher'
      });
    }

    return {
      success: true,
      message: `Successfully assigned ${Object.keys(assignments).length} students to groups`,
      assignments: assignments
    };
  } catch (error) {
    console.error('Error updating student groups:', error);
    return {
      success: false,
      message: `Failed to update student groups: ${error.message}`
    };
  }
};

/**
 * Reset all student groups
 * @param {Object} db - Firebase database reference
 * @param {Array} students - Array of student objects
 * @returns {Promise<Object>} - Result of the operation
 */
export const resetStudentGroups = async (db, students) => {
  if (!db || !students || students.length === 0) {
    return { success: false, message: 'Invalid parameters' };
  }

  try {
    for (const student of students) {
      const studentRef = ref(db, `users/${student.uid}`);
      await update(studentRef, {
        group: null,
        groupUpdatedAt: new Date().toISOString(),
        groupUpdatedBy: 'teacher'
      });
    }

    return {
      success: true,
      message: `Successfully reset groups for ${students.length} students`
    };
  } catch (error) {
    console.error('Error resetting student groups:', error);
    return {
      success: false,
      message: `Failed to reset student groups: ${error.message}`
    };
  }
};

/**
 * Get group statistics
 * @param {Array} students - Array of student objects
 * @returns {Object} - Statistics about groups
 */
export const getGroupStats = (students) => {
  if (!students) return { totalGroups: 0, studentsPerGroup: {}, totalStudents: 0 };

  const stats = { totalGroups: 0, studentsPerGroup: {}, totalStudents: 0 };
  const groupCounts = {};

  students.forEach(student => {
    if (student.group) {
      if (!groupCounts[student.group]) {
        groupCounts[student.group] = 0;
        stats.totalGroups++;
      }
      groupCounts[student.group]++;
      stats.totalStudents++;
    }
  });

  stats.studentsPerGroup = groupCounts;
  return stats;
};