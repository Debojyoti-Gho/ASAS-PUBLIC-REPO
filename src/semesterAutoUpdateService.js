import { ref, get, update, push } from 'firebase/database';
import { db } from './firebaseConfig';
import { getSemesterTimeline } from './profileService';

/**
 * Service for automatic semester and year updates based on teacher dashboard timeline settings
 * Implements logic: Max 8 semesters (4 years), stops after that
 * Pattern: Sequential progression (1->2->3->4->5->6->7->8), years increment every 2 semesters
 */

/**
 * Calculate the next semester and year based on current values
 * @param {number} currentSemester - Current semester number (1-8)
 * @param {number} currentYear - Current year number (1-4)
 * @returns {Object} Next semester and year values
 */
const calculateNextSemester = (currentSemester, currentYear) => {
  // Maximum limits
  const MAX_SEMESTERS = 8;
  const MAX_YEARS = 4;

  // Check if we've reached the maximum BEFORE calculating next
  // (Moving the shouldStop logic to only apply if we can't advance anymore)
  const isAtMax = currentSemester >= MAX_SEMESTERS && currentYear >= MAX_YEARS;
  
  if (isAtMax) {
    return { nextSemester: currentSemester, nextYear: currentYear, shouldStop: true };
  }

  let nextSemester = currentSemester;
  let nextYear = currentYear;

  // Determine if current semester is odd or even
  const isOdd = currentSemester % 2 === 1;

  if (isOdd) {
    // Odd semester -> Next even semester in same year
    nextSemester = currentSemester + 1;
  } else {
    // Even semester -> Next odd semester in next year
    nextSemester = currentSemester + 1;
    nextYear = currentYear + 1; // Increment year
  }

  // Ensure we don't exceed maximum limits
  if (nextSemester > MAX_SEMESTERS) {
    nextSemester = MAX_SEMESTERS;
  }
  if (nextYear > MAX_YEARS) {
    nextYear = MAX_YEARS;
  }

  return { nextSemester, nextYear, shouldStop: false };
};

/**
 * Parse semester string to extract number (handles "5th Semester", "5 Semester", "5")
 * @param {string} semesterString - Semester string from student profile
 * @returns {number} Semester number
 */
const parseSemesterString = (semesterString) => {
  if (!semesterString) return 1;
  
  const str = semesterString.toString().toLowerCase();
  // Extract number from formats like "5th Semester", "5 Semester", "5th"
  const match = str.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 1;
};

/**
 * Format semester number to display string
 * @param {number} semesterNumber - Semester number (1-8)
 * @returns {string} Formatted semester string
 */
const formatSemesterString = (semesterNumber) => {
  return semesterNumber.toString();
};

/**
 * Get all students who need semester updates based on current timeline
 * @param {Object} semesterTimeline - Semester timeline data
 * @returns {Promise<Array>} Array of students who need updates
 */
const getStudentsForUpdate = async (semesterTimeline) => {
  try {
    const studentsRef = ref(db, 'users');
    const snapshot = await get(studentsRef);

    if (!snapshot.exists()) return [];

    const studentsData = snapshot.val();
    const studentsToUpdate = [];
    const currentDate = new Date();
    const processedStudents = new Set(); // Track unique student UIDs

    // Process each student
    Object.entries(studentsData).forEach(([uid, student]) => {
      // Skip deleted students
      if (student.deleted) return;

      const currentSemester = parseSemesterString(student.yearSemester);
      const currentYear = parseInt(student.yearOfStudy) || 1;

      // Skip students who have reached maximum limits
      if (currentSemester >= 8 && currentYear >= 4) return;

      // Check if any semester in timeline has ended
      Object.entries(semesterTimeline.semesters || {}).forEach(([semesterKey, semesterData]) => {
        if (semesterData.endDate) {
          const endDate = new Date(semesterData.endDate);

          // If semester has ended and current date is after end date
          if (currentDate > endDate) {
            const { nextSemester, nextYear, shouldStop } = calculateNextSemester(currentSemester, currentYear);

            if (!shouldStop && !processedStudents.has(uid)) {
              studentsToUpdate.push({
                uid,
                currentSemester,
                currentYear,
                nextSemester,
                nextYear,
                semesterKey,
                endDate: semesterData.endDate
              });
              processedStudents.add(uid); // Mark this student as processed
            }
          }
        }
      });
    });

    return studentsToUpdate;
  } catch (error) {
    console.error('Error getting students for update:', error);
    return [];
  }
};

/**
 * Update a single student's semester and year
 * @param {Object} studentUpdate - Student update data
 * @returns {Promise<Object>} Update result
 */
const updateStudentSemester = async (studentUpdate) => {
  try {
    const { uid, nextSemester, nextYear } = studentUpdate;
    
    const studentRef = ref(db, `users/${uid}`);
    const updateData = {
      yearSemester: formatSemesterString(nextSemester),
      yearOfStudy: nextYear.toString(),
      semesterUpdatedAt: new Date().toISOString(),
      semesterUpdatedBy: 'system',
      updatedAt: new Date().toISOString()
    };

    await update(studentRef, updateData);

    // Log the update activity
    const activityRef = push(ref(db, 'activities'));
    await update(activityRef, {
      type: 'semester_update',
      subType: 'automatic',
      userType: 'student',
      userUid: uid,
      timestamp: new Date().toISOString(),
      details: {
        previousSemester: studentUpdate.currentSemester,
        newSemester: nextSemester,
        previousYear: studentUpdate.currentYear,
        newYear: nextYear,
        trigger: studentUpdate.semesterKey,
        endDate: studentUpdate.endDate
      }
    });

    return {
      success: true,
      uid,
      newSemester: nextSemester,
      newYear: nextYear
    };
  } catch (error) {
    console.error(`Error updating student ${studentUpdate.uid}:`, error);
    return {
      success: false,
      uid: studentUpdate.uid,
      error: error.message
    };
  }
};

/**
 * Main function to trigger automatic semester updates
 * @param {string} triggeredBy - Who triggered this update (for logging)
 * @returns {Promise<Object>} Result object with update summary
 */
export const triggerAutomaticSemesterUpdates = async (triggeredBy = 'manual') => {
  try {
    console.log('Starting automatic semester update check...');

    // Get current semester timeline
    const timelineResult = await getSemesterTimeline();
    if (!timelineResult.success) {
      throw new Error('Failed to get semester timeline');
    }

    const semesterTimeline = timelineResult.data;
    
    // Get students who need updates
    const studentsToUpdate = await getStudentsForUpdate(semesterTimeline);
    
    if (studentsToUpdate.length === 0) {
      console.log('No students need semester updates at this time');
      return {
        success: true,
        message: 'No students need updates',
        updatedStudents: 0,
        skippedStudents: 0
      };
    }

    console.log(`Found ${studentsToUpdate.length} students needing semester updates`);

    // Update each student
    const updateResults = await Promise.all(
      studentsToUpdate.map(studentUpdate => updateStudentSemester(studentUpdate))
    );

    const successfulUpdates = updateResults.filter(result => result.success);
    const failedUpdates = updateResults.filter(result => !result.success);

    console.log(`Semester update completed: ${successfulUpdates.length} updated, ${failedUpdates.length} failed`);

    // Log the overall update activity
    const activityRef = push(ref(db, 'activities'));
    await update(activityRef, {
      type: 'semester_update_batch',
      subType: 'automatic',
      userType: 'system',
      timestamp: new Date().toISOString(),
      details: {
        triggeredBy,
        totalStudents: studentsToUpdate.length,
        successfulUpdates: successfulUpdates.length,
        failedUpdates: failedUpdates.length,
        updatedStudents: successfulUpdates.map(s => ({
          uid: s.uid,
          newSemester: s.newSemester,
          newYear: s.newYear
        })),
        failedStudents: failedUpdates.map(f => ({
          uid: f.uid,
          error: f.error
        }))
      }
    });

    return {
      success: true,
      message: `Automatic semester update completed`,
      updatedStudents: successfulUpdates.length,
      skippedStudents: studentsToUpdate.length - successfulUpdates.length,
      failedStudents: failedUpdates.length,
      details: {
        successfulUpdates,
        failedUpdates
      }
    };

  } catch (error) {
    console.error('Error in automatic semester updates:', error);
    
    // Log the error
    const activityRef = push(ref(db, 'activities'));
    await update(activityRef, {
      type: 'semester_update_error',
      subType: 'automatic',
      userType: 'system',
      timestamp: new Date().toISOString(),
      details: {
        triggeredBy,
        error: error.message
      }
    });

    return {
      success: false,
      message: error.message || 'Failed to complete automatic semester updates',
      updatedStudents: 0,
      skippedStudents: 0,
      failedStudents: 0
    };
  }
};

/**
 * Check if any semester has ended and needs processing
 * @returns {Promise<Object>} Check result
 */
export const checkSemesterEndDates = async () => {
  try {
    const timelineResult = await getSemesterTimeline();
    if (!timelineResult.success) {
      throw new Error('Failed to get semester timeline');
    }

    const semesterTimeline = timelineResult.data;
    const currentDate = new Date();
    const endedSemesters = [];

    // Check each semester for end dates
    Object.entries(semesterTimeline.semesters || {}).forEach(([semesterKey, semesterData]) => {
      if (semesterData.endDate) {
        const endDate = new Date(semesterData.endDate);
        if (currentDate > endDate) {
          endedSemesters.push({
            key: semesterKey,
            name: semesterData.name || semesterKey,
            endDate: semesterData.endDate,
            daysOverdue: Math.floor((currentDate - endDate) / (1000 * 60 * 60 * 24))
          });
        }
      }
    });

    return {
      success: true,
      hasEndedSemesters: endedSemesters.length > 0,
      endedSemesters,
      currentDate: currentDate.toISOString()
    };

  } catch (error) {
    console.error('Error checking semester end dates:', error);
    return {
      success: false,
      hasEndedSemesters: false,
      endedSemesters: [],
      error: error.message
    };
  }
};

/**
 * Get next semester progression preview for a student
 * @param {string} currentSemesterString - Current semester string
 * @param {string} currentYearString - Current year string
 * @returns {Object} Preview of next progression
 */
export const getSemesterProgressionPreview = (currentSemesterString, currentYearString) => {
  const currentSemester = parseSemesterString(currentSemesterString);
  const currentYear = parseInt(currentYearString) || 1;

  const { nextSemester, nextYear, shouldStop } = calculateNextSemester(currentSemester, currentYear);

  return {
    current: {
      semester: currentSemester,
      year: currentYear,
      display: `${formatSemesterString(currentSemester)}, Year ${currentYear}`
    },
    next: shouldStop ? null : {
      semester: nextSemester,
      year: nextYear,
      display: `${formatSemesterString(nextSemester)}, Year ${nextYear}`
    },
    shouldStop,
    maxReached: currentSemester >= 8 && currentYear >= 4
  };
};

/**
 * Manual trigger function that can be called from UI
 * @returns {Promise<Object>} Manual trigger result
 */
export const manuallyTriggerSemesterUpdates = async () => {
  return await triggerAutomaticSemesterUpdates('manual');
};

/**
 * Get recent semester update history for revert functionality
 * @returns {Promise<Object>} History of semester updates
 */
export const getSemesterUpdateHistory = async () => {
  try {
    const activitiesRef = ref(db, 'activities');
    const snapshot = await get(activitiesRef);

    if (!snapshot.exists()) return { success: true, history: [] };

    const allActivities = snapshot.val();
    const activitiesArray = Array.isArray(allActivities)
      ? allActivities
      : Object.values(allActivities);

    // Filter for semester update activities and sort by timestamp (newest first)
    const semesterUpdates = activitiesArray
      .filter(activity =>
        activity.type === 'semester_update_batch' ||
        activity.type === 'semester_update'
      )
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Format the history for display
    const formattedHistory = semesterUpdates.map(activity => {
      if (activity.type === 'semester_update_batch') {
        return {
          id: activity.timestamp,
          type: 'batch',
          timestamp: activity.timestamp,
          triggeredBy: activity.details?.triggeredBy || 'system',
          updatedStudents: activity.details?.successfulUpdates || 0,
          failedStudents: activity.details?.failedUpdates || 0,
          totalStudents: activity.details?.totalStudents || 0,
          formattedDate: new Date(activity.timestamp).toLocaleString()
        };
      } else {
        return {
          id: activity.timestamp,
          type: 'individual',
          timestamp: activity.timestamp,
          studentUid: activity.userUid,
          previousSemester: activity.details?.previousSemester,
          newSemester: activity.details?.newSemester,
          previousYear: activity.details?.previousYear,
          newYear: activity.details?.newYear,
          formattedDate: new Date(activity.timestamp).toLocaleString()
        };
      }
    });

    return {
      success: true,
      history: formattedHistory,
      count: formattedHistory.length
    };

  } catch (error) {
    console.error('Error getting semester update history:', error);
    return {
      success: false,
      history: [],
      count: 0,
      error: error.message
    };
  }
};

/**
 * Revert semester updates based on a specific batch or individual update
 * @param {string} revertType - 'last_batch' or 'specific'
 * @param {Object} options - Options for revert
 * @returns {Promise<Object>} Revert result
 */
export const revertSemesterUpdates = async (revertType, options = {}) => {
  try {
    // Get current semester timeline for validation
    const timelineResult = await getSemesterTimeline();
    if (!timelineResult.success) {
      throw new Error('Failed to get semester timeline for validation');
    }

    let studentsToRevert = [];
    let batchDetails = null;

    if (revertType === 'last_batch') {
      // Find the most recent batch update
      const historyResult = await getSemesterUpdateHistory();
      if (!historyResult.success) {
        throw new Error('Failed to get update history');
      }

      const lastBatch = historyResult.history.find(activity =>
        activity.type === 'batch'
      );

      if (!lastBatch) {
        return {
          success: false,
          message: 'No batch updates found to revert',
          revertedStudents: 0
        };
      }

      // Get the batch details from activities
      const activitiesRef = ref(db, 'activities');
      const snapshot = await get(activitiesRef);
      const allActivities = snapshot.val();
      const activitiesArray = Array.isArray(allActivities)
        ? allActivities
        : Object.values(allActivities);

      const batchActivity = activitiesArray.find(activity =>
        activity.type === 'semester_update_batch' &&
        activity.timestamp === lastBatch.timestamp
      );

      if (batchActivity?.details?.updatedStudents) {
        studentsToRevert = batchActivity.details.updatedStudents;
        batchDetails = batchActivity.details;
      }

    } else if (revertType === 'specific' && options.studentUid) {
      // Revert a specific student's update
      studentsToRevert = [{
        uid: options.studentUid,
        previousSemester: options.previousSemester,
        previousYear: options.previousYear
      }];
    }

    if (studentsToRevert.length === 0) {
      return {
        success: false,
        message: 'No students found to revert',
        revertedStudents: 0
      };
    }

    // Perform the revert
    const revertResults = await Promise.all(
      studentsToRevert.map(student => {
        return updateStudentSemesterRevert(student);
      })
    );

    const successfulReverts = revertResults.filter(result => result.success);
    const failedReverts = revertResults.filter(result => !result.success);

    // Log the revert activity
    const activityRef = push(ref(db, 'activities'));
    await update(activityRef, {
      type: 'semester_update_revert',
      subType: 'manual',
      userType: 'system',
      timestamp: new Date().toISOString(),
      details: {
        revertType,
        revertedStudents: successfulReverts.length,
        failedReverts: failedReverts.length,
        originalBatch: batchDetails,
        revertedStudentsList: successfulReverts.map(s => ({
          uid: s.uid,
          revertedToSemester: s.revertedToSemester,
          revertedToYear: s.revertedToYear
        })),
        failedRevertsList: failedReverts.map(f => ({
          uid: f.uid,
          error: f.error
        }))
      }
    });

    return {
      success: true,
      message: `Successfully reverted ${successfulReverts.length} student(s)`,
      revertedStudents: successfulReverts.length,
      failedReverts: failedReverts.length,
      details: {
        successfulReverts,
        failedReverts
      }
    };

  } catch (error) {
    console.error('Error reverting semester updates:', error);

    // Log the error
    const activityRef = push(ref(db, 'activities'));
    await update(activityRef, {
      type: 'semester_update_revert_error',
      subType: 'manual',
      userType: 'system',
      timestamp: new Date().toISOString(),
      details: {
        revertType,
        error: error.message
      }
    });

    return {
      success: false,
      message: error.message || 'Failed to revert semester updates',
      revertedStudents: 0,
      failedReverts: 0
    };
  }
};

/**
 * Update an individual student's semester manually by calculating next semester
 * @param {string} studentUid - Student UID
 * @param {string} currentSemesterString - Current semester string
 * @param {string} currentYearString - Current year string
 * @returns {Promise<Object>} Update result
 */
export const updateIndividualStudentSemester = async (studentUid, currentSemesterString, currentYearString) => {
  try {
    // Validate studentUid
    if (!studentUid || studentUid === 'undefined' || studentUid === 'null') {
      console.error('Invalid student UID provided for semester update:', studentUid);
      return {
        success: false,
        message: 'Invalid student ID. Please refresh and try again.',
        studentUid
      };
    }

    // Verify student exists before updating
    const studentRef = ref(db, `users/${studentUid}`);
    const snapshot = await get(studentRef);
    
    if (!snapshot.exists()) {
      console.error('Student not found for semester update:', studentUid);
      return {
        success: false,
        message: 'Student record not found in the database.',
        studentUid
      };
    }

    const currentSemester = parseSemesterString(currentSemesterString);
    const currentYear = parseInt(currentYearString) || 1;
    
    const { nextSemester, nextYear, shouldStop } = calculateNextSemester(currentSemester, currentYear);
    
    if (shouldStop && currentSemester >= 8 && currentYear >= 4) {
      return {
        success: false,
        message: 'Student has already reached the maximum semester (8th Semester, 4th Year)',
        studentUid
      };
    }
    
    const updateData = {
      yearSemester: formatSemesterString(nextSemester),
      yearOfStudy: nextYear.toString(),
      semesterUpdatedAt: new Date().toISOString(),
      semesterUpdatedBy: 'teacher',
      updatedAt: new Date().toISOString()
    };

    await update(studentRef, updateData);

    // Log the update activity
    const activityRef = push(ref(db, 'activities'));
    await update(activityRef, {
      type: 'semester_update',
      subType: 'individual_manual',
      userType: 'student',
      userUid: studentUid,
      timestamp: new Date().toISOString(),
      details: {
        previousSemester: currentSemester,
        newSemester: nextSemester,
        previousYear: currentYear,
        newYear: nextYear,
        trigger: 'manual_individual_update'
      }
    });

    return {
      success: true,
      studentUid,
      previousSemester: currentSemester,
      previousYear: currentYear,
      newSemester: nextSemester,
      newYear: nextYear,
      message: `Student semester updated from ${currentSemester} (Year ${currentYear}) to ${nextSemester} (Year ${nextYear})`
    };
  } catch (error) {
    console.error(`Error updating student semester ${studentUid}:`, error);
    return {
      success: false,
      studentUid,
      message: error.message || 'Failed to update semester'
    };
  }
};

/**
 * Update a single student's semester and year back to previous values (revert)
 * @param {Object} studentRevert - Student revert data
 * @returns {Promise<Object>} Revert result
 */
const updateStudentSemesterRevert = async (studentRevert) => {
  try {
    const { uid } = studentRevert;
    
    // Get previous semester/year - could be from batch data or need to calculate from current
    let previousSemester = studentRevert.previousSemester;
    let previousYear = studentRevert.previousYear;
    
    // If previous values not provided, we need to look them up from individual activity logs
    // or calculate backwards from the newSemester/newYear values
    if (previousSemester === undefined || previousYear === undefined) {
      // Try to find the individual update activity for this student
      const activitiesRef = ref(db, 'activities');
      const snapshot = await get(activitiesRef);
      
      if (snapshot.exists()) {
        const allActivities = snapshot.val();
        const activitiesArray = Array.isArray(allActivities)
          ? allActivities
          : Object.values(allActivities);
        
        // Find the most recent semester_update for this student
        const studentActivity = activitiesArray
          .filter(activity => 
            activity.type === 'semester_update' && 
            activity.userUid === uid &&
            activity.details?.previousSemester !== undefined
          )
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0];
        
        if (studentActivity?.details) {
          previousSemester = studentActivity.details.previousSemester;
          previousYear = studentActivity.details.previousYear;
        }
      }
      
      // If still not found, calculate backwards from newSemester/newYear
      if (previousSemester === undefined || previousYear === undefined) {
        const newSemester = studentRevert.newSemester;
        const newYear = studentRevert.newYear;
        
        if (newSemester !== undefined && newYear !== undefined) {
          // Calculate previous values (reverse of calculateNextSemester logic)
          if (newSemester % 2 === 0) {
            // Even semester came from odd semester in same year
            previousSemester = newSemester - 1;
            previousYear = newYear;
          } else {
            // Odd semester came from even semester in previous year
            previousSemester = newSemester - 1;
            previousYear = newYear - 1;
          }
          
          // Ensure minimum values
          if (previousSemester < 1) previousSemester = 1;
          if (previousYear < 1) previousYear = 1;
        } else {
          throw new Error(`Cannot determine previous semester/year for student ${uid}`);
        }
      }
    }

    const studentRef = ref(db, `users/${uid}`);
    const updateData = {
      yearSemester: formatSemesterString(previousSemester),
      yearOfStudy: previousYear.toString(),
      semesterUpdatedAt: new Date().toISOString(),
      semesterUpdatedBy: 'system_revert',
      updatedAt: new Date().toISOString()
    };

    await update(studentRef, updateData);

    // Log the revert activity
    const activityRef = push(ref(db, 'activities'));
    await update(activityRef, {
      type: 'semester_update',
      subType: 'revert',
      userType: 'student',
      userUid: uid,
      timestamp: new Date().toISOString(),
      details: {
        revertedFromSemester: studentRevert.newSemester,
        revertedToSemester: previousSemester,
        revertedFromYear: studentRevert.newYear,
        revertedToYear: previousYear,
        trigger: 'manual_revert'
      }
    });

    return {
      success: true,
      uid,
      revertedToSemester: previousSemester,
      revertedToYear: previousYear
    };
  } catch (error) {
    console.error(`Error reverting student ${studentRevert.uid}:`, error);
    return {
      success: false,
      uid: studentRevert.uid,
      error: error.message
    };
  }
};