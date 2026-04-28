export const scheduleClashDetection = {
  detectAllClashes: (schedule, config, periods, allSchedules = []) => {
    const clashes = [];
    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

    workingDays.forEach(day => {
      for (let period = 1; period <= config.numberOfPeriods; period++) {
        const cellData = schedule[day]?.[period];
        
        if (!cellData || !cellData.subject || !cellData.teacher) continue;

        const periodInfo = periods.find(p => p.periodNumber === period);
        if (!periodInfo) continue;

        const span = cellData.span || 1;

        clashes.push(
          ...scheduleClashDetection.detectTeacherClash(schedule, day, period, span, cellData, config, periods),
          ...scheduleClashDetection.detectRoomClash(schedule, day, period, span, cellData, config, periods),
          ...scheduleClashDetection.detectCrossScheduleClash(schedule, day, period, span, cellData, allSchedules, config, periods)
        );
      }
    });

    return scheduleClashDetection.deduplicateClashes(clashes);
  },

  detectTeacherClash: (schedule, day, period, span, cellData, config, periods) => {
    const clashes = [];
    const teacher = cellData.teacher;
    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
    const affectedPeriods = Array.from({ length: span }, (_, i) => period + i);

    affectedPeriods.forEach(affectedPeriod => {
      workingDays.forEach(otherDay => {
        for (let otherPeriod = 1; otherPeriod <= config.numberOfPeriods; otherPeriod++) {
          if (otherDay === day && otherPeriod >= affectedPeriod && otherPeriod < affectedPeriod + span) {
            continue;
          }

          const otherCell = schedule[otherDay]?.[otherPeriod];
          if (!otherCell || !otherCell.teacher || otherCell.teacher !== teacher) continue;

          const otherSpan = otherCell.span || 1;
          const otherAffected = Array.from({ length: otherSpan }, (_, i) => otherPeriod + i);

          const overlapDay = otherDay === day;
          const overlapPeriod = affectedPeriods.some(p => otherAffected.includes(p));

          if (overlapDay && overlapPeriod) {
            const periodInfo = periods.find(p => p.periodNumber === affectedPeriod);
            const otherPeriodInfo = periods.find(p => p.periodNumber === otherPeriod);

            clashes.push({
              type: 'teacher',
              severity: 'critical',
              teacher,
              conflictingClasses: [
                {
                  subject: cellData.subject,
                  day,
                  period: affectedPeriod,
                  time: periodInfo?.startTime,
                  room: cellData.roomNumber || cellData.labNumber || 'No Room',
                  span: span
                },
                {
                  subject: otherCell.subject,
                  day: otherDay,
                  period: otherPeriod,
                  time: otherPeriodInfo?.startTime,
                  room: otherCell.roomNumber || otherCell.labNumber || 'No Room',
                  span: otherSpan
                }
              ],
              message: `Teacher "${teacher}" assigned to multiple classes at same time`,
              suggestion: `Reassign one class to different period or different teacher`,
              location1: `${(day || "").charAt(0).toUpperCase() + (day || "").slice(1)} Period ${affectedPeriod}`,
              location2: `${(otherDay || "").charAt(0).toUpperCase() + (otherDay || "").slice(1)} Period ${otherPeriod}`
            });
          }
        }
      });
    });

    return clashes;
  },

  detectRoomClash: (schedule, day, period, span, cellData, config, periods) => {
    const clashes = [];
    const room = cellData.roomNumber || cellData.labNumber;
    if (!room) return clashes;

    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
    const affectedPeriods = Array.from({ length: span }, (_, i) => period + i);

    affectedPeriods.forEach(affectedPeriod => {
      workingDays.forEach(otherDay => {
        for (let otherPeriod = 1; otherPeriod <= config.numberOfPeriods; otherPeriod++) {
          const otherCell = schedule[otherDay]?.[otherPeriod];
          if (!otherCell || !otherCell.subject) continue;

          const otherRoom = otherCell.roomNumber || otherCell.labNumber;
          if (!otherRoom || otherRoom !== room) continue;

          const otherSpan = otherCell.span || 1;
          const otherAffected = Array.from({ length: otherSpan }, (_, i) => otherPeriod + i);

          const overlapDay = otherDay === day;
          const overlapPeriod = affectedPeriods.some(p => otherAffected.includes(p));

          if (overlapDay && overlapPeriod && !(otherDay === day && otherPeriod === period)) {
            const periodInfo = periods.find(p => p.periodNumber === affectedPeriod);
            const otherPeriodInfo = periods.find(p => p.periodNumber === otherPeriod);

            clashes.push({
              type: 'room',
              severity: 'critical',
              room,
              conflictingClasses: [
                {
                  subject: cellData.subject,
                  teacher: cellData.teacher,
                  day,
                  period: affectedPeriod,
                  time: periodInfo?.startTime,
                  span: span
                },
                {
                  subject: otherCell.subject,
                  teacher: otherCell.teacher,
                  day: otherDay,
                  period: otherPeriod,
                  time: otherPeriodInfo?.startTime,
                  span: otherSpan
                }
              ],
              message: `Room "${room}" double-booked at same time`,
              suggestion: `Assign different room or move one class to another period`,
              location1: `${(day || "").charAt(0).toUpperCase() + (day || "").slice(1)} Period ${affectedPeriod}`,
              location2: `${(otherDay || "").charAt(0).toUpperCase() + (otherDay || "").slice(1)} Period ${otherPeriod}`
            });
          }
        }
      });
    });

    return clashes;
  },

  detectCrossScheduleClash: (currentSchedule, currentDay, currentPeriod, span, currentCell, allSchedules = [], config, periods) => {
    const clashes = [];
    if (!currentCell.teacher) return clashes;

    const currentTeacher = currentCell.teacher;
    const currentPeriodInfo = periods.find(p => p.periodNumber === currentPeriod);
    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

    allSchedules.forEach(otherSchedule => {
      if (!otherSchedule.schedule || otherSchedule.id === config.id) return;

      const otherConfig = otherSchedule.config || {};
      const otherWorkingDays = otherConfig.workingDays || workingDays;

      otherWorkingDays.forEach(otherDay => {
        for (let otherPeriod = 1; otherPeriod <= (otherConfig.numberOfPeriods || 6); otherPeriod++) {
          const otherCell = otherSchedule.schedule[otherDay]?.[otherPeriod];
          if (!otherCell || !otherCell.teacher || otherCell.teacher !== currentTeacher) continue;

          const otherPeriodInfo = periods.find(p => p.periodNumber === otherPeriod);
          if (!otherPeriodInfo || !currentPeriodInfo) continue;

          const sameTimeSlot = scheduleClashDetection.timeOverlap(
            currentPeriodInfo.startTime,
            currentPeriodInfo.endTime,
            otherPeriodInfo.startTime,
            otherPeriodInfo.endTime
          );

          if (sameTimeSlot && currentDay === otherDay) {
            clashes.push({
              type: 'cross-schedule',
              severity: 'warning',
              teacher: currentTeacher,
              message: `Teacher "${currentTeacher}" has overlapping classes across schedules`,
              suggestion: `Reassign teacher or adjust timing in related schedule`,
              affectedSchedules: [
                { course: config.course, year: config.year, class: currentCell.subject },
                { course: otherConfig.course, year: otherConfig.year, class: otherCell.subject }
              ],
              time: currentPeriodInfo.startTime
            });
          }
        }
      });
    });

    return clashes;
  },

  detectTimeSlotAvailability: (schedule, day, period, span, config) => {
    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
    const affectedPeriods = Array.from({ length: span }, (_, i) => period + i);

    for (let p of affectedPeriods) {
      if (p > config.numberOfPeriods) {
        return {
          available: false,
          reason: `Period ${p} exceeds maximum periods (${config.numberOfPeriods})`
        };
      }

      const cell = schedule[day]?.[p];
      if (cell && cell.subject && cell.teacher) {
        return {
          available: false,
          reason: `Period ${p} on ${day} is already occupied`
        };
      }
    }

    return { available: true };
  },

  suggestAlternativePeriods: (schedule, teacher, day, span, config, periods) => {
    const suggestions = [];
    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

    for (let tryPeriod = 1; tryPeriod <= config.numberOfPeriods - span + 1; tryPeriod++) {
      const affectedPeriods = Array.from({ length: span }, (_, i) => tryPeriod + i);
      let available = true;

      affectedPeriods.forEach(p => {
        const cell = schedule[day]?.[p];
        if (cell && cell.subject && cell.teacher) {
          available = false;
        }
      });

      if (available) {
        const periodInfo = periods.find(pi => pi.periodNumber === tryPeriod);
        const endPeriodInfo = periods.find(pi => pi.periodNumber === tryPeriod + span - 1);

        suggestions.push({
          period: tryPeriod,
          day,
          time: periodInfo ? `${periodInfo.startTime} - ${endPeriodInfo?.endTime}` : 'N/A',
          availability: 'Free'
        });
      }
    }

    return suggestions.slice(0, 3);
  },

  validateTeacherExists: (teacher, allTeachers = []) => {
    return allTeachers.some(t => 
      t.shortCode?.toLowerCase() === teacher?.toLowerCase() ||
      t.name?.toLowerCase() === teacher?.toLowerCase()
    );
  },

  detectWeakPoints: (schedule, config, periods) => {
    const weakPoints = [];
    const workingDays = config.workingDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

    workingDays.forEach(day => {
      let emptyCount = 0;
      let totalSlots = config.numberOfPeriods;

      for (let period = 1; period <= config.numberOfPeriods; period++) {
        const cell = schedule[day]?.[period];
        if (!cell || !cell.subject || !cell.teacher) {
          emptyCount++;
        }
      }

      const utilizationPercent = Math.round(((totalSlots - emptyCount) / totalSlots) * 100);
      
      if (utilizationPercent < 50) {
        weakPoints.push({
          type: 'low-utilization',
          day,
          utilizationPercent,
          emptySlots: emptyCount,
          suggestion: `${day} has low utilization. Consider consolidating classes.`
        });
      }
    });

    return weakPoints;
  },

  timeOverlap: (start1, end1, start2, end2) => {
    const toMinutes = (time) => {
      const [h, m] = time.split(':').map(Number);
      return h * 60 + m;
    };

    const start1Min = toMinutes(start1);
    const end1Min = toMinutes(end1);
    const start2Min = toMinutes(start2);
    const end2Min = toMinutes(end2);

    return start1Min < end2Min && start2Min < end1Min;
  },

  deduplicateClashes: (clashes) => {
    const seen = new Set();
    return clashes.filter(clash => {
      const key = `${clash.type}-${clash.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  },

  getClashStats: (clashes) => {
    return {
      total: clashes.length,
      critical: clashes.filter(c => c.severity === 'critical').length,
      warning: clashes.filter(c => c.severity === 'warning').length,
      byType: {
        teacher: clashes.filter(c => c.type === 'teacher').length,
        room: clashes.filter(c => c.type === 'room').length,
        crossSchedule: clashes.filter(c => c.type === 'cross-schedule').length
      }
    };
  },

  formatClashMessage: (clash) => {
    switch (clash.type) {
      case 'teacher':
        return `🎓 ${clash.teacher} has time conflict`;
      case 'room':
        return `🏫 Room ${clash.room} is double-booked`;
      case 'cross-schedule':
        return `⚠️ Cross-schedule teacher conflict`;
      default:
        return clash.message;
    }
  }
};

export default scheduleClashDetection;
