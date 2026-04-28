export const scheduleClashResolver = {
  generateResolutionOptions: (clash, schedule, config, periods, allSchedules = []) => {
    const options = [];

    if (clash.type === 'teacher') {
      options.push(
        ...scheduleClashResolver.suggestAlternatePeriodsForTeacher(
          clash, schedule, config, periods
        ),
        ...scheduleClashResolver.suggestAlternateTeachersForClass(
          clash, schedule, config, periods
        )
      );
    } else if (clash.type === 'room') {
      options.push(
        ...scheduleClashResolver.suggestAlternatePeriodsForRoom(
          clash, schedule, config, periods
        ),
        ...scheduleClashResolver.suggestAlternateRoomsForClass(
          clash, schedule, config, periods
        )
      );
    } else if (clash.type === 'cross-schedule') {
      options.push({
        type: 'reassign-teacher',
        label: `Reassign teacher from conflicting schedule`,
        description: `Assign a different teacher to one of the conflicting classes`,
        difficulty: 'medium',
        impact: 'high'
      });
    }

    return options.sort((a, b) => {
      const priorityMap = { easy: 0, medium: 1, hard: 2 };
      return priorityMap[a.difficulty] - priorityMap[b.difficulty];
    });
  },

  suggestAlternatePeriodsForTeacher: (clash, schedule, config, periods) => {
    const suggestions = [];
    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
    const teacher = clash.teacher;
    const conflictingClass = clash.conflictingClasses[0];

    if (!conflictingClass) return suggestions;

    const classToMove = clash.conflictingClasses[0]; // Move first conflict
    const span = classToMove.span || 1; // Get actual span from conflicting class

    workingDays.forEach(day => {
      for (let period = 1; period <= config.numberOfPeriods - span + 1; period++) {
        const affectedPeriods = Array.from({ length: span }, (_, i) => period + i);
        let available = true;
        let hasTeacherConflict = false;

        affectedPeriods.forEach(p => {
          const cell = schedule[day]?.[p];
          if (cell && cell.subject && cell.teacher) {
            available = false;
            if (cell.teacher === teacher) {
              hasTeacherConflict = true;
            }
          }
        });

        if (available && !hasTeacherConflict) {
          const periodInfo = periods.find(pi => pi.periodNumber === period);
          const endPeriodInfo = periods.find(pi => pi.periodNumber === period + span - 1);

          suggestions.push({
            type: 'move-class-period',
            label: `Move to ${(day || "").charAt(0).toUpperCase() + (day || "").slice(1)} Period ${period}`,
            description: `Reschedule ${classToMove.subject} to ${periodInfo?.startTime}-${endPeriodInfo?.endTime}`,
            day,
            period,
            span,
            time: periodInfo ? `${periodInfo.startTime}-${endPeriodInfo?.endTime}` : 'N/A',
            difficulty: 'easy',
            impact: 'medium',
            conflictClass: classToMove,
            action: {
              type: 'update-schedule',
              fromDay: classToMove.day,
              fromPeriod: classToMove.period,
              toDay: day,
              toPeriod: period,
              cellData: {
                subject: classToMove.subject,
                teacher: teacher,
                roomNumber: classToMove.room
              }
            }
          });
        }
      }
    });

    return suggestions.slice(0, 5); // Return top 5 options
  },

  suggestAlternateTeachersForClass: (clash, schedule, config, periods, allTeachers = []) => {
    const suggestions = [];
    const conflictingClass = clash.conflictingClasses[0];

    if (!conflictingClass || !allTeachers || allTeachers.length === 0) {
      return suggestions;
    }

    const availableTeachers = allTeachers.filter(t => 
      (t.shortCode || "").toLowerCase() !== (clash.teacher || "").toLowerCase()
    );

    availableTeachers.slice(0, 5).forEach(teacher => {
      suggestions.push({
        type: 'assign-teacher',
        label: `Assign teacher ${teacher.shortCode}`,
        description: `Replace ${clash.teacher} with ${teacher.shortCode} for ${conflictingClass.subject}`,
        teacher: teacher.shortCode,
        difficulty: 'medium',
        impact: 'medium',
        conflictClass: conflictingClass,
        action: {
          type: 'update-teacher',
          day: conflictingClass.day,
          period: conflictingClass.period,
          newTeacher: teacher.shortCode,
          subject: conflictingClass.subject
        }
      });
    });

    return suggestions;
  },

  suggestAlternatePeriodsForRoom: (clash, schedule, config, periods) => {
    const suggestions = [];
    const room = clash.room;
    const conflictingClass = clash.conflictingClasses[0];

    if (!conflictingClass) return suggestions;

    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
    const span = conflictingClass.span || 1; // Get actual span from conflicting class

    workingDays.forEach(day => {
      for (let period = 1; period <= config.numberOfPeriods - span + 1; period++) {
        const affectedPeriods = Array.from({ length: span }, (_, i) => period + i);
        let available = true;
        let hasRoomConflict = false;

        affectedPeriods.forEach(p => {
          const cell = schedule[day]?.[p];
          if (cell && cell.subject) {
            available = false;
            const cellRoom = cell.roomNumber || cell.labNumber;
            if (cellRoom === room) {
              hasRoomConflict = true;
            }
          }
        });

        if (available && !hasRoomConflict) {
          const periodInfo = periods.find(pi => pi.periodNumber === period);
          const endPeriodInfo = periods.find(pi => pi.periodNumber === period + span - 1);

          suggestions.push({
            type: 'move-class-period',
            label: `Move to ${(day || "").charAt(0).toUpperCase() + (day || "").slice(1)} Period ${period}`,
            description: `Reschedule to ${periodInfo?.startTime}-${endPeriodInfo?.endTime}`,
            day,
            period,
            time: periodInfo ? `${periodInfo.startTime}-${endPeriodInfo?.endTime}` : 'N/A',
            difficulty: 'easy',
            impact: 'medium',
            conflictClass: conflictingClass,
            action: {
              type: 'update-schedule',
              fromDay: conflictingClass.day,
              fromPeriod: conflictingClass.period,
              toDay: day,
              toPeriod: period
            }
          });
        }
      }
    });

    return suggestions.slice(0, 5);
  },

  suggestAlternateRoomsForClass: (clash, schedule, config, periods) => {
    const suggestions = [];
    const conflictingClass = clash.conflictingClasses[0];

    if (!conflictingClass) return suggestions;

    const allRooms = new Set();
    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

    workingDays.forEach(day => {
      for (let p = 1; p <= config.numberOfPeriods; p++) {
        const cell = schedule[day]?.[p];
        if (cell && (cell.roomNumber || cell.labNumber)) {
          if (cell.roomNumber) allRooms.add(cell.roomNumber);
          if (cell.labNumber) allRooms.add(`Lab ${cell.labNumber}`);
        }
      }
    });

    const availableRooms = Array.from(allRooms).filter(room => room !== clash.room);

    availableRooms.slice(0, 5).forEach(room => {
      suggestions.push({
        type: 'assign-room',
        label: `Assign ${room}`,
        description: `Use ${room} instead of ${clash.room} for ${conflictingClass.subject}`,
        room,
        difficulty: 'easy',
        impact: 'low',
        conflictClass: conflictingClass,
        action: {
          type: 'update-room',
          day: conflictingClass.day,
          period: conflictingClass.period,
          newRoom: room,
          subject: conflictingClass.subject
        }
      });
    });

    return suggestions;
  },

  applyResolution: (resolution, schedule, setSchedule) => {
    if (!resolution || !resolution.action) return false;

    const action = resolution.action;

    switch (action.type) {
      case 'update-schedule':
        return scheduleClashResolver.applyScheduleUpdate(action, schedule, setSchedule);
      case 'update-teacher':
        return scheduleClashResolver.applyTeacherUpdate(action, schedule, setSchedule);
      case 'update-room':
        return scheduleClashResolver.applyRoomUpdate(action, schedule, setSchedule);
      default:
        return false;
    }
  },

  applyScheduleUpdate: (action, schedule, setSchedule) => {
    try {
      const newSchedule = JSON.parse(JSON.stringify(schedule));
      const fromCell = newSchedule[action.fromDay]?.[action.fromPeriod];

      if (!fromCell) return false;

      if (!newSchedule[action.toDay]) newSchedule[action.toDay] = {};

      newSchedule[action.toDay][action.toPeriod] = {
        ...action.cellData,
        spanStart: true,
        span: action.span || 1
      };

      delete newSchedule[action.fromDay][action.fromPeriod];

      setSchedule(newSchedule);
      return true;
    } catch (error) {
      console.error('Error applying schedule update:', error);
      return false;
    }
  },

  applyTeacherUpdate: (action, schedule, setSchedule) => {
    try {
      const newSchedule = JSON.parse(JSON.stringify(schedule));
      const cell = newSchedule[action.day]?.[action.period];

      if (!cell) return false;

      cell.teacher = action.newTeacher;
      setSchedule(newSchedule);
      return true;
    } catch (error) {
      console.error('Error applying teacher update:', error);
      return false;
    }
  },

  applyRoomUpdate: (action, schedule, setSchedule) => {
    try {
      const newSchedule = JSON.parse(JSON.stringify(schedule));
      const cell = newSchedule[action.day]?.[action.period];

      if (!cell) return false;

      if (action.room.startsWith('Lab')) {
        cell.labNumber = action.newRoom.replace('Lab ', '');
        delete cell.roomNumber;
      } else {
        cell.roomNumber = action.newRoom;
        delete cell.labNumber;
      }

      setSchedule(newSchedule);
      return true;
    } catch (error) {
      console.error('Error applying room update:', error);
      return false;
    }
  },

  getResolutionStats: (clashes, options) => {
    const stats = {
      totalClashes: clashes.length,
      resolvable: 0,
      suggestedOptions: 0,
      criticalClashes: 0
    };

    clashes.forEach(clash => {
      if (clash.severity === 'critical') stats.criticalClashes++;
      const clashOptions = options[clash.id] || [];
      if (clashOptions.length > 0) {
        stats.resolvable++;
        stats.suggestedOptions += clashOptions.length;
      }
    });

    return stats;
  },

  getResolutionPriority: (clash) => {
    if (clash.severity === 'critical' && clash.type === 'teacher') return 1;
    if (clash.severity === 'critical' && clash.type === 'room') return 2;
    if (clash.severity === 'critical') return 3;
    if (clash.type === 'teacher') return 4;
    if (clash.type === 'room') return 5;
    return 6;
  },

  batchResolveClashes: (clashes, resolutions) => {
    const results = {
      successful: 0,
      failed: 0,
      skipped: 0,
      details: []
    };

    clashes.forEach((clash, idx) => {
      const resolution = resolutions[idx];
      
      if (!resolution) {
        results.skipped++;
        results.details.push({
          clash: clash.message,
          status: 'skipped',
          reason: 'No resolution provided'
        });
        return;
      }

      if (scheduleClashResolver.isValidResolution(resolution)) {
        results.successful++;
        results.details.push({
          clash: clash.message,
          status: 'resolved',
          action: resolution.type
        });
      } else {
        results.failed++;
        results.details.push({
          clash: clash.message,
          status: 'failed',
          reason: 'Invalid resolution'
        });
      }
    });

    return results;
  },

  isValidResolution: (resolution) => {
    return resolution && 
           resolution.action && 
           (resolution.action.type === 'update-schedule' || 
            resolution.action.type === 'update-teacher' || 
            resolution.action.type === 'update-room');
  }
};

export default scheduleClashResolver;
