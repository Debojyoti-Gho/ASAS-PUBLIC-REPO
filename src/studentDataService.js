import { ref, get } from 'firebase/database';
import { db, auth } from './firebaseConfig';
import { signInWithEmailAndPassword } from 'firebase/auth';

export const getStudentFullData = async (studentUid) => {
  try {
    const studentRef = ref(db, `users/${studentUid}`);
    const snapshot = await get(studentRef);

    if (!snapshot.exists()) {
      return {
        success: false,
        message: 'Student not found',
        data: null
      };
    }

    const studentData = snapshot.val();
    return {
      success: true,
      data: studentData
    };
  } catch (error) {
    console.error('Error fetching student data:', error);
    return {
      success: false,
      message: error.message,
      data: null
    };
  }
};

export const getStudentAttendanceHistory = async (studentUid) => {
  try {
    const attendanceRef = ref(db, `attendance/${studentUid}`);
    const snapshot = await get(attendanceRef);

    if (!snapshot.exists()) {
      return {
        success: true,
        data: []
      };
    }

    const attendanceData = snapshot.val();
    const records = Array.isArray(attendanceData) ? attendanceData : Object.values(attendanceData || {});
    
    return {
      success: true,
      data: records,
      totalRecords: records.length,
      summary: calculateAttendanceSummary(records)
    };
  } catch (error) {
    console.error('Error fetching attendance history:', error);
    return {
      success: false,
      message: error.message,
      data: []
    };
  }
};

export const getStudentSchedule = async (studentUid) => {
  try {
    // First get student data to match routine
    const studentRef = ref(db, `users/${studentUid}`);
    const studentSnap = await get(studentRef);

    if (!studentSnap.exists()) {
      return {
        success: true,
        data: []
      };
    }

    const studentData = studentSnap.val();

    const routinesRef = ref(db, 'weeklyRoutines');
    const snapshot = await get(routinesRef);

    if (!snapshot.exists()) {
      return {
        success: true,
        data: []
      };
    }

    const routines = Object.entries(snapshot.val()).map(([id, data]) => ({
      id,
      ...data
    }));

    const matchingRoutine = routines.find(routine => {
      const config = routine.config || {};

      const yearMatch = config.year === studentData.yearOfStudy;
      const semesterMatch = config.semester === studentData.yearSemester;
      const sectionMatch = config.section === studentData.section;
      const courseMatch = config.course === studentData.course;
      const streamMatch = config.stream === studentData.department;

      let basicMatch = yearMatch && semesterMatch && sectionMatch && courseMatch && streamMatch;

      if (basicMatch && studentData.groupNumber) {
        const groupMatch = !config.groupNumber || config.groupNumber === studentData.groupNumber;
        return groupMatch;
      }

      return basicMatch;
    });

    if (matchingRoutine) {
      // Extract schedule data as array of classes
      const scheduleData = [];
      const schedule = matchingRoutine.schedule || {};

      Object.keys(schedule).forEach(day => {
        Object.keys(schedule[day]).forEach(period => {
          const cell = schedule[day][period];
          if (cell && cell.subject) {
            scheduleData.push({
              day,
              period: parseInt(period),
              subject: cell.subject,
              teacher: cell.teacher,
              room: cell.roomNumber,
              ...cell
            });
          }
        });
      });

      return {
        success: true,
        data: scheduleData
      };
    } else {
      return {
        success: true,
        data: []
      };
    }
  } catch (error) {
    console.error('Error fetching student schedule:', error);
    return {
      success: false,
      message: error.message,
      data: []
    };
  }
};

export const getStudentDisputes = async (studentUid) => {
  try {
    const disputesRef = ref(db, `disputes/student/${studentUid}`);
    const snapshot = await get(disputesRef);

    if (!snapshot.exists()) {
      return {
        success: true,
        data: []
      };
    }

    const disputeData = snapshot.val();
    const records = Array.isArray(disputeData) ? disputeData : Object.values(disputeData || {});
    
    return {
      success: true,
      data: records,
      totalDisputes: records.length,
      resolvedCount: records.filter(d => d.status === 'resolved').length,
      pendingCount: records.filter(d => d.status === 'pending').length
    };
  } catch (error) {
    console.error('Error fetching student disputes:', error);
    return {
      success: false,
      message: error.message,
      data: []
    };
  }
};

export const getStudentLeaveRequests = async (studentUid) => {
  try {
    const requestsRef = ref(db, `leaveRequests/${studentUid}`);
    const snapshot = await get(requestsRef);

    if (!snapshot.exists()) {
      return {
        success: true,
        data: []
      };
    }

    const requestData = snapshot.val();
    const records = Array.isArray(requestData) ? requestData : Object.values(requestData || {});
    
    return {
      success: true,
      data: records,
      totalRequests: records.length,
      approvedCount: records.filter(r => r.status === 'approved').length,
      pendingCount: records.filter(r => r.status === 'pending').length,
      rejectedCount: records.filter(r => r.status === 'rejected').length
    };
  } catch (error) {
    console.error('Error fetching leave requests:', error);
    return {
      success: false,
      message: error.message,
      data: []
    };
  }
};

export const calculateAttendanceSummary = (attendanceRecords) => {
  if (!Array.isArray(attendanceRecords) || attendanceRecords.length === 0) {
    return {
      present: 0,
      absent: 0,
      total: 0,
      percentage: 0
    };
  }

  const present = attendanceRecords.filter(r => r.status === 'present').length;
  const absent = attendanceRecords.filter(r => r.status === 'absent').length;
  const total = attendanceRecords.length;
  const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

  return { present, absent, total, percentage };
};

export const verifyStudentCredentials = async (email, password) => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    return {
      success: true,
      uid: userCredential.user.uid,
      email: userCredential.user.email
    };
  } catch (error) {
    console.error('Authentication error:', error);
    return {
      success: false,
      message: 'Invalid email or password',
      error: error.code
    };
  }
};

export const getStudentPassRequests = async (studentUid) => {
  try {
    const passRef = ref(db, `studentPassRequests/${studentUid}`);
    const snapshot = await get(passRef);

    if (!snapshot.exists()) {
      return {
        success: true,
        data: []
      };
    }

    const passData = snapshot.val();
    const records = Array.isArray(passData) ? passData : Object.entries(passData || {}).map(([id, data]) => ({
      id,
      ...data
    }));
    
    return {
      success: true,
      data: records,
      totalPasses: records.length,
      approvedCount: records.filter(p => p.status === 'approved').length,
      pendingCount: records.filter(p => p.status === 'pending').length,
      rejectedCount: records.filter(p => p.status === 'rejected').length,
      expiredCount: records.filter(p => p.status === 'expired').length
    };
  } catch (error) {
    console.error('Error fetching student pass requests:', error);
    return {
      success: false,
      message: error.message,
      data: []
    };
  }
};

export const getStudentWeeklyRoutine = async (studentUid, studentData) => {
  try {
    if (!studentData) {
      return {
        success: false,
        message: 'Student data required',
        data: null
      };
    }

    const routinesRef = ref(db, 'weeklyRoutines');
    const snapshot = await get(routinesRef);
    
    if (!snapshot.exists()) {
      return {
        success: false,
        message: 'No routines available',
        data: null
      };
    }

    const routines = Object.entries(snapshot.val()).map(([id, data]) => ({
      id,
      ...data
    }));

    const matchingRoutine = routines.find(routine => {
      const config = routine.config || {};
      
      const yearMatch = config.year === studentData.yearOfStudy;
      const semesterMatch = config.semester === studentData.yearSemester;
      const sectionMatch = config.section === studentData.section;
      const courseMatch = config.course === studentData.course;
      const streamMatch = config.stream === studentData.department;
      
      let basicMatch = yearMatch && semesterMatch && sectionMatch && courseMatch && streamMatch;
      
      if (basicMatch && studentData.groupNumber) {
        const groupMatch = !config.groupNumber || config.groupNumber === studentData.groupNumber;
        return groupMatch;
      }
      
      return basicMatch;
    });

    if (matchingRoutine) {
      return {
        success: true,
        data: matchingRoutine
      };
    } else {
      return {
        success: false,
        message: 'No routine found for your year, semester, section, and course combination.',
        data: null
      };
    }
  } catch (error) {
    console.error('Error fetching student routine:', error);
    return {
      success: false,
      message: error.message,
      data: null
    };
  }
};

export const getTeacherDetails = async (teacherName = null, teacherId = null) => {
  try {
    const usersRef = ref(db, 'users');
    const snapshot = await get(usersRef);

    if (!snapshot.exists()) {
      return {
        success: false,
        message: 'No users found',
        data: null
      };
    }

    const allUsers = snapshot.val();
    const teachers = [];

    for (const [uid, userData] of Object.entries(allUsers)) {
      if (userData.role === 'teacher') {
        teachers.push({
          uid,
          name: userData.name || userData.fullName || '',
          email: userData.email || '',
          phone: userData.phone || '',
          subject: userData.subject || userData.subjects || '',
          department: userData.department || '',
          office: userData.office || userData.officeLocation || '',
          hours: userData.officeHours || '',
          bio: userData.bio || userData.biography || '',
          ...userData
        });
      }
    }

    if (teacherName) {
      const filtered = teachers.filter(t => 
        t.name.toLowerCase().includes(teacherName.toLowerCase()) ||
        (t.subject && t.subject.toLowerCase().includes(teacherName.toLowerCase()))
      );
      return {
        success: filtered.length > 0,
        data: filtered.length === 1 ? filtered[0] : filtered,
        count: filtered.length
      };
    }

    if (teacherId) {
      const teacher = teachers.find(t => t.uid === teacherId);
      return {
        success: !!teacher,
        data: teacher || null
      };
    }

    return {
      success: true,
      data: teachers,
      count: teachers.length
    };
  } catch (error) {
    console.error('Error fetching teacher details:', error);
    return {
      success: false,
      message: error.message,
      data: null
    };
  }
};

export const getComprehensiveTeacherList = async () => {
  try {
    const teachersRef = ref(db, 'teachers');
    const snapshot = await get(teachersRef);

    if (!snapshot.exists()) {
      return {
        success: false,
        message: 'No teachers found',
        data: []
      };
    }

    const allTeachers = snapshot.val();
    const teachers = Object.entries(allTeachers).map(([uid, userData]) => ({
      uid,
      name: userData.name || userData.fullName || '',
      email: userData.email || '',
      phone: userData.phone || '',
      subject: userData.subject || userData.subjects || '',
      department: userData.department || '',
      office: userData.office || userData.officeLocation || '',
      hours: userData.officeHours || '',
      bio: userData.bio || userData.biography || ''
    }));

    return {
      success: true,
      data: teachers,
      count: teachers.length
    };
  } catch (error) {
    console.error('Error fetching teacher list:', error);
    return {
      success: false,
      message: error.message,
      data: []
    };
  }
};

export const getStudentComprehensiveData = async (studentUid) => {
  try {
    const [profile, attendance, schedule, disputes, leaveRequests, passes, teachers] = await Promise.all([
      getStudentFullData(studentUid),
      getStudentAttendanceHistory(studentUid),
      getStudentSchedule(studentUid),
      getStudentDisputes(studentUid),
      getStudentLeaveRequests(studentUid),
      getStudentPassRequests(studentUid),
      getComprehensiveTeacherList()
    ]);

    let routine = null;
    if (profile.success && profile.data) {
      routine = await getStudentWeeklyRoutine(studentUid, profile.data);
    }

    return {
      success: profile.success && attendance.success,
      profile: profile.data || {},
      attendance: attendance.data || [],
      attendanceSummary: attendance.summary || {},
      schedule: schedule.data || [],
      disputes: disputes.data || [],
      disputesSummary: {
        total: disputes.totalDisputes || 0,
        resolved: disputes.resolvedCount || 0,
        pending: disputes.pendingCount || 0
      },
      leaveRequests: leaveRequests.data || [],
      leaveRequestsSummary: {
        total: leaveRequests.totalRequests || 0,
        approved: leaveRequests.approvedCount || 0,
        pending: leaveRequests.pendingCount || 0,
        rejected: leaveRequests.rejectedCount || 0
      },
      passes: passes.data || [],
      passesSummary: {
        total: passes.totalPasses || 0,
        approved: passes.approvedCount || 0,
        pending: passes.pendingCount || 0,
        rejected: passes.rejectedCount || 0,
        expired: passes.expiredCount || 0
      },
      routine: routine?.data || null,
      teachers: teachers.data || []
    };
  } catch (error) {
    console.error('Error fetching comprehensive student data:', error);
    return {
      success: false,
      message: error.message,
      profile: {},
      attendance: [],
      schedule: [],
      disputes: [],
      leaveRequests: [],
      passes: [],
      routine: null,
      teachers: []
    };
  }
};
