import { ref, push, get, onValue, update, set } from 'firebase/database';
import { db } from './firebaseConfig';
import { sendNewGrievanceEmail, sendGrievanceResolutionEmail } from './emailService';

export const submitDispute = async (studentUid, studentName, periodData, dispute) => {
  try {
    const disputeRef = ref(db, 'attendanceDisputes');
    
    const disputeData = {
      studentUid,
      studentName,
      studentEmail: dispute.studentEmail,
      studentPhone: dispute.studentPhone || '',
      studentId: dispute.studentId || '',
      studentClass: dispute.studentClass || '',
      studentSection: dispute.studentSection || '',
      studentSemester: dispute.studentSemester || '',
      studentYear: dispute.studentYear || '',
      studentEnrollment: dispute.studentEnrollment || '',
      studentDepartment: dispute.studentDepartment || '',
      studentGroup: dispute.studentGroup || '',
      studentRollNo: dispute.studentRollNo || '',
      periodId: periodData.id,
      periodSubject: periodData.subject,
      periodDate: periodData.date,
      ...(periodData.periodNumber && { periodNumber: periodData.periodNumber }),
      ...(periodData.startTime && { periodTime: periodData.startTime }),
      periodTeacherUid: periodData.teacherUid,
      periodTeacherName: periodData.teacherName,
      reason: dispute.reason,
      attachments: dispute.attachments || [],
      attachmentNames: dispute.attachmentNames || [],
      audioData: dispute.audioData || null,
      timestamp: Date.now(),
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const newDisputeRef = await push(disputeRef, disputeData);

    // Send email to teacher
    if (disputeData.periodTeacherUid) {
      const teacherSnapshot = await get(ref(db, `teachers/${disputeData.periodTeacherUid}`));
      if (teacherSnapshot.exists()) {
        const teacherVal = teacherSnapshot.val();
        const teacherEmail = teacherVal.email;
        const teacherName = teacherVal.profile?.name || teacherVal.fullName || 'Teacher';
        
        if (teacherEmail) {
          sendNewGrievanceEmail({
            teacherEmail,
            teacherName,
            studentName: disputeData.studentName,
            subject: disputeData.periodSubject,
            reason: disputeData.reason
          });
        }
      }
    }

    return {
      success: true,
      disputeId: newDisputeRef.key,
      message: 'Dispute submitted successfully'
    };
  } catch (error) {
    console.error('Error submitting dispute:', error);
    return {
      success: false,
      message: 'Failed to submit dispute: ' + error.message
    };
  }
};

export const getStudentDisputes = async (studentUid) => {
  try {
    const disputesRef = ref(db, 'attendanceDisputes');
    const snapshot = await get(disputesRef);
    
    if (!snapshot.exists()) {
      return [];
    }

    const disputes = [];
    snapshot.forEach((child) => {
      const dispute = child.val();
      if (dispute.studentUid === studentUid && !dispute.archived) {
        disputes.push({
          id: child.key,
          ...dispute
        });
      }
    });

    return disputes.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    console.error('Error fetching student disputes:', error);
    return [];
  }
};

export const getTeacherDisputes = async (teacherUid) => {
  try {
    const disputesRef = ref(db, 'attendanceDisputes');
    const snapshot = await get(disputesRef);
    
    if (!snapshot.exists()) {
      return [];
    }

    const disputes = [];
    snapshot.forEach((child) => {
      const dispute = child.val();
      if (dispute.periodTeacherUid === teacherUid && !dispute.archived) {
        disputes.push({
          id: child.key,
          ...dispute
        });
      }
    });

    return disputes.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    console.error('Error fetching teacher disputes:', error);
    return [];
  }
};

export const listenToTeacherDisputes = (teacherUid, callback) => {
  try {
    const disputesRef = ref(db, 'attendanceDisputes');
    
    const unsubscribe = onValue(disputesRef, (snapshot) => {
      if (!snapshot.exists()) {
        callback([]);
        return;
      }

      const disputes = [];
      snapshot.forEach((child) => {
        const dispute = child.val();
        if (dispute.periodTeacherUid === teacherUid && !dispute.archived) {
          disputes.push({
            id: child.key,
            ...dispute
          });
        }
      });

      callback(disputes.sort((a, b) => b.timestamp - a.timestamp));
    });

    return unsubscribe;
  } catch (error) {
    console.error('Error setting up listener:', error);
    return () => {};
  }
};

export const updateDisputeStatus = async (disputeId, status, response = '', teacherName = '', teacherUid = '') => {
  try {
    const disputeRef = ref(db, `attendanceDisputes/${disputeId}`);
    
    await update(disputeRef, {
      status,
      response: response || null,
      updatedAt: new Date().toISOString(),
      resolvedAt: status === 'resolved' ? new Date().toISOString() : null
    });

    if (response && response.trim() && teacherUid) {
      await sendDisputeMessage(disputeId, teacherUid, teacherName, 'teacher', response, []);
    }

    // Send email to student
    if (status === 'resolved' || status === 'reviewed' || status === 'rejected') {
      const disputeSnapshot = await get(ref(db, `attendanceDisputes/${disputeId}`));
      if (disputeSnapshot.exists()) {
        const disputeVal = disputeSnapshot.val();
        if (disputeVal.studentEmail) {
          sendGrievanceResolutionEmail({
            studentEmail: disputeVal.studentEmail,
            studentName: disputeVal.studentName,
            subject: disputeVal.periodSubject,
            status,
            response
          });
        }
      }
    }

    return {
      success: true,
      message: 'Dispute status updated successfully'
    };
  } catch (error) {
    console.error('Error updating dispute status:', error);
    return {
      success: false,
      message: 'Failed to update dispute: ' + error.message
    };
  }
};

export const addDisputeResponse = async (disputeId, response, teacherName = '', teacherUid = '') => {
  try {
    const disputeRef = ref(db, `attendanceDisputes/${disputeId}`);
    
    await update(disputeRef, {
      response,
      status: 'reviewed', // Update status to reviewed when response is added
      updatedAt: new Date().toISOString()
    });

    // Always send as chat message when there's a valid response
    if (response && response.trim()) {
      const finalTeacherUid = teacherUid || 'teacher-system';
      const finalTeacherName = teacherName || 'Teacher';
      await sendDisputeMessage(disputeId, finalTeacherUid, finalTeacherName, 'teacher', response, []);

      // Send email to student
      const disputeSnapshot = await get(ref(db, `attendanceDisputes/${disputeId}`));
      if (disputeSnapshot.exists()) {
        const disputeVal = disputeSnapshot.val();
        if (disputeVal.studentEmail) {
          sendGrievanceResolutionEmail({
            studentEmail: disputeVal.studentEmail,
            studentName: disputeVal.studentName,
            subject: disputeVal.periodSubject,
            status: 'reviewed',
            response
          });
        }
      }
    }

    return {
      success: true,
      message: 'Response added successfully'
    };
  } catch (error) {
    console.error('Error adding response:', error);
    return {
      success: false,
      message: 'Failed to add response: ' + error.message
    };
  }
};

export const getDisputeDetails = async (disputeId) => {
  try {
    const disputeRef = ref(db, `attendanceDisputes/${disputeId}`);
    const snapshot = await get(disputeRef);
    
    if (!snapshot.exists()) {
      return null;
    }

    return {
      id: snapshot.key,
      ...snapshot.val()
    };
  } catch (error) {
    console.error('Error fetching dispute details:', error);
    return null;
  }
};

export const convertFileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64String = reader.result.split(',')[1];
      resolve({
        data: base64String,
        type: file.type,
        size: file.size,
        name: file.name
      });
    };
    reader.onerror = reject;
  });
};

export const convertBase64ToBlob = (base64String, mimeType) => {
  const byteCharacters = atob(base64String);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mimeType });
};

export const sendDisputeMessage = async (disputeId, senderId, senderName, senderType, message, attachments = []) => {
  try {
    const messagesRef = ref(db, `disputeMessages/${disputeId}`);
    
    const messageData = {
      senderId,
      senderName,
      senderType,
      message,
      attachments: attachments.length > 0 ? attachments : null,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
      read: false
    };

    const newMessageRef = await push(messagesRef, messageData);
    return {
      success: true,
      messageId: newMessageRef.key,
      message: 'Message sent successfully'
    };
  } catch (error) {
    console.error('Error sending message:', error);
    return {
      success: false,
      message: 'Failed to send message: ' + error.message
    };
  }
};

export const listenToDisputeMessages = (disputeId, callback) => {
  try {
    const messagesRef = ref(db, `disputeMessages/${disputeId}`);
    
    const unsubscribe = onValue(messagesRef, (snapshot) => {
      if (!snapshot.exists()) {
        callback([]);
        return;
      }

      const messages = [];
      snapshot.forEach((child) => {
        messages.push({
          id: child.key,
          ...child.val()
        });
      });

      callback(messages.sort((a, b) => a.timestamp - b.timestamp));
    });

    return unsubscribe;
  } catch (error) {
    console.error('Error listening to messages:', error);
    return () => {};
  }
};

export const getDisputeMessages = async (disputeId) => {
  try {
    const messagesRef = ref(db, `disputeMessages/${disputeId}`);
    const snapshot = await get(messagesRef);

    if (!snapshot.exists()) {
      return [];
    }

    const messages = [];
    snapshot.forEach((child) => {
      messages.push({
        id: child.key,
        ...child.val()
      });
    });

    return messages.sort((a, b) => a.timestamp - b.timestamp);
  } catch (error) {
    console.error('Error fetching messages:', error);
    return [];
  }
};

export const archiveDispute = async (disputeId, archived = true) => {
  try {
    const disputeRef = ref(db, `attendanceDisputes/${disputeId}`);

    await update(disputeRef, {
      archived,
      archivedAt: archived ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      message: archived ? 'Dispute archived successfully' : 'Dispute unarchived successfully'
    };
  } catch (error) {
    console.error('Error archiving dispute:', error);
    return {
      success: false,
      message: 'Failed to archive dispute: ' + error.message
    };
  }
};

export const getArchivedDisputes = async (userUid, userType = 'student') => {
  try {
    const disputesRef = ref(db, 'attendanceDisputes');
    const snapshot = await get(disputesRef);

    if (!snapshot.exists()) {
      return [];
    }

    const disputes = [];
    snapshot.forEach((child) => {
      const dispute = child.val();
      const isArchived = dispute.archived === true;
      const isUserDispute = userType === 'student'
        ? dispute.studentUid === userUid
        : dispute.periodTeacherUid === userUid;

      if (isArchived && isUserDispute) {
        disputes.push({
          id: child.key,
          ...dispute
        });
      }
    });

    return disputes.sort((a, b) => (b.archivedAt || b.timestamp) - (a.archivedAt || a.timestamp));
  } catch (error) {
    console.error('Error fetching archived disputes:', error);
    return [];
  }
};

export const listenToArchivedDisputes = (userUid, userType = 'student', callback) => {
  try {
    const disputesRef = ref(db, 'attendanceDisputes');

    const unsubscribe = onValue(disputesRef, (snapshot) => {
      if (!snapshot.exists()) {
        callback([]);
        return;
      }

      const disputes = [];
      snapshot.forEach((child) => {
        const dispute = child.val();
        const isArchived = dispute.archived === true;
        const isUserDispute = userType === 'student'
          ? dispute.studentUid === userUid
          : dispute.periodTeacherUid === userUid;

        if (isArchived && isUserDispute) {
          disputes.push({
            id: child.key,
            ...dispute
          });
        }
      });

      callback(disputes.sort((a, b) => (b.archivedAt || b.timestamp) - (a.archivedAt || a.timestamp)));
    });

    return unsubscribe;
  } catch (error) {
    console.error('Error setting up archived disputes listener:', error);
    return () => {};
  }
};

export const deleteOldestArchivedRecords = async (userUid, userType = 'student', count = 30) => {
  try {
    const archivedDisputes = await getArchivedDisputes(userUid, userType);

    if (archivedDisputes.length <= count) {
      return {
        success: false,
        message: `Only ${archivedDisputes.length} archived records found. Cannot delete ${count} records.`
      };
    }

    // Sort by archived date (oldest first)
    const sortedDisputes = archivedDisputes.sort((a, b) =>
      (a.archivedAt || a.timestamp) - (b.archivedAt || b.timestamp)
    );

    const disputesToDelete = sortedDisputes.slice(0, count);
    const deletePromises = disputesToDelete.map(async (dispute) => {
      // Delete the dispute
      const disputeRef = ref(db, `attendanceDisputes/${dispute.id}`);
      await set(disputeRef, null);

      // Delete associated messages
      const messagesRef = ref(db, `disputeMessages/${dispute.id}`);
      await set(messagesRef, null);
    });

    await Promise.all(deletePromises);

    return {
      success: true,
      message: `Successfully deleted ${count} oldest archived records`
    };
  } catch (error) {
    console.error('Error deleting oldest archived records:', error);
    return {
      success: false,
      message: 'Failed to delete records: ' + error.message
    };
  }
};

export const bulkArchiveDisputes = async (disputeIds) => {
  try {
    const archivePromises = disputeIds.map(async (disputeId) => {
      const disputeRef = ref(db, `attendanceDisputes/${disputeId}`);
      await update(disputeRef, {
        archived: true,
        archivedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    });

    await Promise.all(archivePromises);

    return {
      success: true,
      message: `Successfully archived ${disputeIds.length} dispute(s)`
    };
  } catch (error) {
    console.error('Error bulk archiving disputes:', error);
    return {
      success: false,
      message: 'Failed to archive disputes: ' + error.message
    };
  }
};

export const archiveResolvedDisputes = async (disputes) => {
  try {
    const resolvedDisputes = disputes.filter(d => d.status === 'resolved' && !d.archived);
    
    if (resolvedDisputes.length === 0) {
      return {
        success: true,
        message: 'No resolved disputes to archive',
        count: 0
      };
    }

    const archivePromises = resolvedDisputes.map(async (dispute) => {
      const disputeRef = ref(db, `attendanceDisputes/${dispute.id}`);
      await update(disputeRef, {
        archived: true,
        archivedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    });

    await Promise.all(archivePromises);

    return {
      success: true,
      message: `Successfully archived ${resolvedDisputes.length} resolved dispute(s)`,
      count: resolvedDisputes.length
    };
  } catch (error) {
    console.error('Error archiving resolved disputes:', error);
    return {
      success: false,
      message: 'Failed to archive resolved disputes: ' + error.message,
      count: 0
    };
  }
};

export const deleteDispute = async (disputeId) => {
  try {
    const disputeRef = ref(db, `attendanceDisputes/${disputeId}`);
    await set(disputeRef, null);

    const messagesRef = ref(db, `disputeMessages/${disputeId}`);
    await set(messagesRef, null);

    return {
      success: true,
      message: 'Dispute deleted successfully'
    };
  } catch (error) {
    console.error('Error deleting dispute:', error);
    return {
      success: false,
      message: 'Failed to delete dispute: ' + error.message
    };
  }
};

export const bulkDeleteDisputes = async (disputeIds) => {
  try {
    const deletePromises = disputeIds.map(async (disputeId) => {
      const disputeRef = ref(db, `attendanceDisputes/${disputeId}`);
      await set(disputeRef, null);

      const messagesRef = ref(db, `disputeMessages/${disputeId}`);
      await set(messagesRef, null);
    });

    await Promise.all(deletePromises);

    return {
      success: true,
      message: `Successfully deleted ${disputeIds.length} dispute(s)`
    };
  } catch (error) {
    console.error('Error bulk deleting disputes:', error);
    return {
      success: false,
      message: 'Failed to delete disputes: ' + error.message
    };
  }
};

export const markStudentPresentFromDispute = async (studentUid, dispute) => {
  try {
    const attendanceRef = ref(db, `attendance/${studentUid}`);
    const attendanceSnap = await get(attendanceRef);

    if (!attendanceSnap.exists()) {
      return {
        success: false,
        message: 'No attendance records found for this student'
      };
    }

    const attendanceData = attendanceSnap.val();
    const attendanceArray = Array.isArray(attendanceData)
      ? attendanceData
      : Object.values(attendanceData);

    const disputeDateObj = new Date(dispute.periodDate);
    const disputeDateStart = new Date(disputeDateObj.getFullYear(), disputeDateObj.getMonth(), disputeDateObj.getDate(), 0, 0, 0, 0).getTime();
    const disputeDateEnd = new Date(disputeDateObj.getFullYear(), disputeDateObj.getMonth(), disputeDateObj.getDate(), 23, 59, 59, 999).getTime();

    const normalizeSubject = (subject) => (subject || '').trim().toUpperCase();
    const disputeSubjectNorm = normalizeSubject(dispute.periodSubject);

    let foundRecord = false;
    let matchingIndex = -1;

    for (let i = 0; i < attendanceArray.length; i++) {
      const record = attendanceArray[i];
      const recordDate = new Date(record.timestamp || record.date).getTime();
      const isCorrectDate = recordDate >= disputeDateStart && recordDate <= disputeDateEnd;
      const isCorrectSubject = normalizeSubject(record.subject) === disputeSubjectNorm;
      const isAbsent = record.status === 'absent' || record.status === 'A';

      let periodMatch = false;
      if (dispute.periodNumber !== undefined && dispute.periodNumber !== null) {
        if (record.periodNumber === dispute.periodNumber) {
          periodMatch = true;
        }
      } else if (dispute.periodTime) {
        if (record.period === dispute.periodTime || record.period === `${dispute.periodTime}`) {
          periodMatch = true;
        }
      } else {
        periodMatch = true;
      }

      if (isCorrectDate && isCorrectSubject && isAbsent && periodMatch) {
        foundRecord = true;
        matchingIndex = i;
        break;
      }
    }

    if (!foundRecord || matchingIndex === -1) {
      console.error('No matching absent record found. Dispute:', {
        periodDate: dispute.periodDate,
        periodSubject: dispute.periodSubject,
        periodNumber: dispute.periodNumber,
        periodTime: dispute.periodTime
      });
      console.error('Attendance records:', attendanceArray.map(r => ({
        timestamp: r.timestamp,
        subject: r.subject,
        status: r.status,
        periodNumber: r.periodNumber,
        period: r.period
      })));
      return {
        success: false,
        message: 'Could not find matching absent record for this dispute period'
      };
    }

    const updatedAttendance = attendanceArray.map((record, index) => {
      if (index === matchingIndex) {
        return {
          ...record,
          status: 'present',
          markedPresent: true,
          markedPresentAt: new Date().toISOString(),
          reason: `Marked present from dispute resolution (Dispute ID: ${dispute.id || 'N/A'})`,
          markedBy: 'system',
          updatedAt: new Date().toISOString()
        };
      }
      return record;
    });

    await set(attendanceRef, updatedAttendance);

    const presentCount = updatedAttendance.filter(record =>
      record.status === 'present' || record.status === 'P'
    ).length;
    const attendancePercentage = Math.round((presentCount / updatedAttendance.length) * 100);

    const userRef = ref(db, `users/${studentUid}`);
    await update(userRef, { attendancePercentage });

    return {
      success: true,
      message: 'Student marked as present successfully',
      attendancePercentage
    };
  } catch (error) {
    console.error('Error marking student present from dispute:', error);
    return {
      success: false,
      message: 'Failed to mark student present: ' + error.message
    };
  }
};
