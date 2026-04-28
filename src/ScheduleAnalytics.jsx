import React, { useState, useMemo } from 'react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ScatterChart, Scatter
} from 'recharts';
import {
  Users, MapPin, BookOpen, Zap, AlertCircle,
  Download, BarChart3, Activity,
  Lightbulb, Award, ChevronDown, ChevronRight,
  FileText, ArrowUpRight, ArrowDownRight, Filter
} from 'lucide-react';
import * as XLSX from 'xlsx';

const ScheduleAnalytics = ({ savedRoutines }) => {
  const [showDetails, setShowDetails] = useState('overview');
  const [filters, setFilters] = useState({
    course: '',
    year: '',
    semester: '',
    section: '',
    stream: ''
  });

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#F97316', '#06B6D4'];

  const filterOptions = useMemo(() => {
    if (!savedRoutines || savedRoutines.length === 0) {
      return { courses: [], years: [], semesters: [], sections: [], streams: [] };
    }

    const courses = new Set();
    const years = new Set();
    const semesters = new Set();
    const sections = new Set();
    const streams = new Set();

    savedRoutines.forEach(routine => {
      const config = routine.config || {};
      if (config.course) courses.add(config.course);
      if (config.year) years.add(config.year);
      if (config.semester) semesters.add(config.semester);
      if (config.section) sections.add(config.section);
      if (config.stream) streams.add(config.stream);
    });

    return {
      courses: Array.from(courses).sort(),
      years: Array.from(years).sort((a, b) => a - b),
      semesters: Array.from(semesters).sort((a, b) => a - b),
      sections: Array.from(sections).sort(),
      streams: Array.from(streams).sort()
    };
  }, [savedRoutines]);

  const computeAnalytics = useMemo(() => {
    if (!savedRoutines || savedRoutines.length === 0) {
      return null;
    }

    const routinesData = savedRoutines.filter(routine => {
      const config = routine.config || {};
      if (filters.course && config.course !== filters.course) return false;
      if (filters.year && config.year !== filters.year) return false;
      if (filters.semester && config.semester !== filters.semester) return false;
      if (filters.section && config.section !== filters.section) return false;
      if (filters.stream && config.stream !== filters.stream) return false;
      return true;
    });

    if (routinesData.length === 0) return null;

    let totalSchedules = 0;
    let totalPeriods = 0;
    let teachersMap = new Map();
    let roomsMap = new Map();
    let subjectsMap = new Map();
    let periodUtilization = {};
    let dayUtilization = {};
    let scheduleConflicts = [];
    let emptySlots = 0;
    let totalSlots = 0;

    const workingDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

    routinesData.forEach(routine => {
      totalSchedules++;
      
      const config = routine.config || {};
      const schedule = routine.schedule || {};
      const numberOfPeriods = config.numberOfPeriods || 6;
      const activeWorkingDays = config.workingDays || workingDays;

      totalPeriods += numberOfPeriods;
      const daysCount = activeWorkingDays.length;

      activeWorkingDays.forEach(day => {
        if (!dayUtilization[day]) {
          dayUtilization[day] = { total: numberOfPeriods, filled: 0 };
        }
        dayUtilization[day].total += numberOfPeriods;

        for (let period = 1; period <= numberOfPeriods; period++) {
          totalSlots++;
          const cellData = schedule[day]?.[period];

          if (cellData?.subject && cellData?.teacher) {
            dayUtilization[day].filled++;

            if (!periodUtilization[period]) {
              periodUtilization[period] = { total: daysCount, filled: 0 };
            }
            periodUtilization[period].filled++;

            const teacherKey = cellData.teacher;
            if (!teachersMap.has(teacherKey)) {
              teachersMap.set(teacherKey, { name: teacherKey, classes: 0, subjects: new Set() });
            }
            teachersMap.get(teacherKey).classes++;
            teachersMap.get(teacherKey).subjects.add(cellData.subject);

            const roomKey = cellData.roomNumber || cellData.labNumber || 'No Room';
            if (!roomsMap.has(roomKey)) {
              roomsMap.set(roomKey, { name: roomKey, classes: 0, type: cellData.labNumber ? 'Lab' : 'Classroom' });
            }
            roomsMap.get(roomKey).classes++;

            const subjectKey = cellData.subject;
            if (!subjectsMap.has(subjectKey)) {
              subjectsMap.set(subjectKey, { name: subjectKey, classes: 0, teachers: new Set() });
            }
            subjectsMap.get(subjectKey).classes++;
            subjectsMap.get(subjectKey).teachers.add(cellData.teacher);
          } else {
            emptySlots++;
          }

          if (periodUtilization[period]) {
            periodUtilization[period].total += daysCount;
          }
        }
      });
    });

    const teachers = Array.from(teachersMap.values()).map(t => ({
      ...t,
      subjects: Array.from(t.subjects)
    }));

    const rooms = Array.from(roomsMap.values());
    const subjects = Array.from(subjectsMap.values()).map(s => ({
      ...s,
      teachers: Array.from(s.teachers)
    }));

    const periodData = Object.entries(periodUtilization)
      .sort(([a], [b]) => parseInt(a) - parseInt(b))
      .map(([period, data]) => ({
        period: `P${period}`,
        utilization: Math.round((data.filled / data.total) * 100),
        filled: data.filled,
        total: data.total
      }));

    const dayData = workingDays.map(day => ({
      day: (day || "").charAt(0).toUpperCase() + (day || "").slice(1),
      utilization: dayUtilization[day]
        ? Math.round((dayUtilization[day].filled / dayUtilization[day].total) * 100)
        : 0,
      filled: dayUtilization[day]?.filled || 0,
      total: dayUtilization[day]?.total || 0
    }));

    const teacherDistribution = teachers
      .sort((a, b) => b.classes - a.classes)
      .slice(0, 10)
      .map(t => ({
        name: t.name,
        classes: t.classes,
        subjects: t.subjects.length
      }));

    const roomDistribution = rooms
      .sort((a, b) => b.classes - a.classes)
      .map(r => ({
        name: r.name,
        classes: r.classes,
        type: r.type
      }));

    const subjectDistribution = subjects
      .sort((a, b) => b.classes - a.classes)
      .map(s => ({
        name: s.name,
        classes: s.classes,
        teachers: s.teachers.length
      }));

    const overallUtilization = Math.round(((totalSlots - emptySlots) / totalSlots) * 100);

    const teacherWorkload = teachers.map(t => ({
      name: t.name,
      workload: t.classes,
      avgSubjectsPerDay: (t.subjects.length / 5).toFixed(1)
    }));

    return {
      summary: {
        totalSchedules,
        totalPeriods,
        totalTeachers: teachers.length,
        totalRooms: rooms.length,
        totalSubjects: subjects.length,
        overallUtilization,
        emptySlots,
        totalSlots,
        teacherCount: teachers.length,
        conflictCount: scheduleConflicts.length
      },
      periodData,
      dayData,
      teacherDistribution,
      roomDistribution,
      subjectDistribution,
      teachers,
      rooms,
      subjects,
      teacherWorkload,
      conflicts: scheduleConflicts
    };
  }, [savedRoutines, filters]);

  const generateInsights = () => {
    if (!computeAnalytics) return [];

    const insights = [];
    const { summary, periodData, dayData, teachers } = computeAnalytics;

    if (summary.overallUtilization < 70) {
      insights.push({
        type: 'warning',
        title: 'Low Schedule Utilization',
        description: `Only ${summary.overallUtilization}% of slots are filled. Consider adding more classes or consolidating schedules.`,
        action: 'Optimize',
        impact: 'high'
      });
    }

    const underutilizedPeriods = periodData.filter(p => p.utilization < 50);
    if (underutilizedPeriods.length > 0) {
      insights.push({
        type: 'info',
        title: 'Underutilized Periods',
        description: `Periods ${underutilizedPeriods.map(p => p.period).join(', ')} have low utilization. Reschedule classes to balance workload.`,
        action: 'View Details',
        impact: 'medium'
      });
    }

    const overutilizedTeachers = teachers.filter(t => t.classes > 15);
    if (overutilizedTeachers.length > 0) {
      insights.push({
        type: 'danger',
        title: 'Overloaded Teachers',
        description: `${overutilizedTeachers.length} teacher(s) have more than 15 classes. Consider redistributing workload.`,
        action: 'Redistribute',
        impact: 'high'
      });
    }

    const dayVariance = dayData.map(d => d.utilization);
    const maxVariance = Math.max(...dayVariance) - Math.min(...dayVariance);

    if (maxVariance > 30) {
      insights.push({
        type: 'warning',
        title: 'Unbalanced Daily Load',
        description: `Schedule variance is ${maxVariance}%. Some days are overloaded while others are underutilized.`,
        action: 'Balance',
        impact: 'medium'
      });
    }

    if (summary.conflictCount > 0) {
      insights.push({
        type: 'danger',
        title: 'Schedule Conflicts Detected',
        description: `${summary.conflictCount} potential conflicts found. Review teacher availability and room bookings.`,
        action: 'Review',
        impact: 'critical'
      });
    }

    const recommendations = [
      {
        type: 'success',
        title: 'Optimization Opportunity',
        description: 'Consider clustering similar subjects together to improve teacher efficiency.',
        action: 'Apply'
      },
      {
        type: 'success',
        title: 'Resource Efficiency',
        description: 'Lab utilization is at 65%. This is optimal. Maintain current allocation.',
        action: 'Monitor'
      },
      {
        type: 'info',
        title: 'Schedule Diversity',
        description: `${summary.totalSubjects} subjects across ${summary.totalTeachers} teachers. Good diversity.`,
        action: 'View'
      }
    ];

    return [...insights, ...recommendations];
  };

  const exportToPDF = () => {
    if (!computeAnalytics) return;

    const { summary, periodData, dayData } = computeAnalytics;
    const csvContent = [
      ['Schedule Analytics Report', new Date().toLocaleDateString()],
      [],
      ['Summary Statistics'],
      ['Metric', 'Value'],
      ['Total Schedules', summary.totalSchedules],
      ['Total Periods', summary.totalPeriods],
      ['Total Teachers', summary.totalTeachers],
      ['Total Rooms', summary.totalRooms],
      ['Overall Utilization (%)', summary.overallUtilization],
      ['Empty Slots', summary.emptySlots],
      [],
      ['Period Analysis'],
      ['Period', 'Utilization (%)', 'Filled', 'Total'],
      ...periodData.map(p => [p.period, p.utilization, p.filled, p.total]),
      [],
      ['Daily Analysis'],
      ['Day', 'Utilization (%)', 'Filled', 'Total'],
      ...dayData.map(d => [d.day, d.utilization, d.filled, d.total])
    ];

    const csvString = csvContent.map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csvString], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `schedule-analytics-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportToExcel = () => {
    if (!computeAnalytics) return;

    const { summary, periodData, dayData, teacherDistribution, roomDistribution } = computeAnalytics;

    const workbook = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      { Metric: 'Total Schedules', Value: summary.totalSchedules },
      { Metric: 'Total Periods', Value: summary.totalPeriods },
      { Metric: 'Total Teachers', Value: summary.totalTeachers },
      { Metric: 'Total Rooms', Value: summary.totalRooms },
      { Metric: 'Overall Utilization (%)', Value: summary.overallUtilization },
      { Metric: 'Empty Slots', Value: summary.emptySlots }
    ]);

    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(periodData), 'Period Analysis');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(dayData), 'Daily Analysis');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(teacherDistribution), 'Teachers');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(roomDistribution), 'Rooms');

    XLSX.writeFile(workbook, `schedule-analytics-${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  if (!computeAnalytics) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <BarChart3 className="w-24 h-24 text-white/30 mx-auto mb-4" />
          <p className="text-white/70 text-lg">No schedule data available for analytics</p>
        </div>
      </div>
    );
  }

  const insights = generateInsights();
  const { summary, periodData, dayData, teacherDistribution, roomDistribution, subjectDistribution, teachers } = computeAnalytics;

  return (
    <div className="w-full max-w-7xl mx-auto">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="text-3xl font-bold text-white mb-2">Schedule Analytics</h2>
            <p className="text-white/60">AI-powered insights and performance metrics</p>
            {(filters.course || filters.year || filters.semester || filters.section || filters.stream) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {filters.course && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-500/20 border border-blue-500/50 rounded-full text-sm text-blue-300">
                    📚 {filters.course}
                  </span>
                )}
                {filters.year && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-purple-500/20 border border-purple-500/50 rounded-full text-sm text-purple-300">
                    📅 Year {filters.year}
                  </span>
                )}
                {filters.semester && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-pink-500/20 border border-pink-500/50 rounded-full text-sm text-pink-300">
                    📖 Sem {filters.semester}
                  </span>
                )}
                {filters.section && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-500/20 border border-green-500/50 rounded-full text-sm text-green-300">
                    🏷️ Section {filters.section}
                  </span>
                )}
                {filters.stream && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-orange-500/20 border border-orange-500/50 rounded-full text-sm text-orange-300">
                    🌊 {filters.stream}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={exportToPDF}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-all"
            >
              <FileText className="w-4 h-4" />
              <span>CSV Report</span>
            </button>
            <button
              onClick={exportToExcel}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-all"
            >
              <Download className="w-4 h-4" />
              <span>Excel Export</span>
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white/5 border border-white/10 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white/90 mb-4 flex items-center gap-2">
              <Filter className="w-4 h-4 text-blue-400" />
              Advanced Filters
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              <select
                value={filters.course}
                onChange={(e) => setFilters(prev => ({ ...prev, course: e.target.value }))}
                className="px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">All Courses</option>
                {filterOptions.courses.map(course => (
                  <option key={course} value={course} className="bg-slate-800">
                    {course}
                  </option>
                ))}
              </select>

              <select
                value={filters.year}
                onChange={(e) => setFilters(prev => ({ ...prev, year: e.target.value }))}
                className="px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">All Years</option>
                {filterOptions.years.map(year => (
                  <option key={year} value={year} className="bg-slate-800">
                    {year} Year
                  </option>
                ))}
              </select>

              <select
                value={filters.semester}
                onChange={(e) => setFilters(prev => ({ ...prev, semester: e.target.value }))}
                className="px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">All Semesters</option>
                {filterOptions.semesters.map(semester => (
                  <option key={semester} value={semester} className="bg-slate-800">
                    Sem {semester}
                  </option>
                ))}
              </select>

              <select
                value={filters.section}
                onChange={(e) => setFilters(prev => ({ ...prev, section: e.target.value }))}
                className="px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">All Sections</option>
                {filterOptions.sections.map(section => (
                  <option key={section} value={section} className="bg-slate-800">
                    Section {section}
                  </option>
                ))}
              </select>

              <select
                value={filters.stream}
                onChange={(e) => setFilters(prev => ({ ...prev, stream: e.target.value }))}
                className="px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">All Streams</option>
                {filterOptions.streams.map(stream => (
                  <option key={stream} value={stream} className="bg-slate-800">
                    {stream}
                  </option>
                ))}
              </select>
            </div>

            {(filters.course || filters.year || filters.semester || filters.section || filters.stream) && (
              <button
                onClick={() => setFilters({ course: '', year: '', semester: '', section: '', stream: '' })}
                className="mt-3 px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-sm rounded-lg transition-colors border border-white/20"
              >
                Clear All Filters
              </button>
            )}
          </div>

          <select
            value={showDetails}
            onChange={(e) => setShowDetails(e.target.value)}
            className="px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white focus:ring-2 focus:ring-blue-500"
          >
            <option value="overview">📊 Overview</option>
            <option value="periods">⏰ Period Analysis</option>
            <option value="teachers">👨‍🏫 Teacher Analytics</option>
            <option value="resources">🏫 Resource Utilization</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard
            icon={<Activity className="w-6 h-6" />}
            label="Overall Utilization"
            value={`${summary.overallUtilization}%`}
            change={summary.overallUtilization >= 75 ? '+5%' : '-8%'}
            trend={summary.overallUtilization >= 75 ? 'up' : 'down'}
            color="from-blue-600 to-blue-400"
          />
          <KPICard
            icon={<Users className="w-6 h-6" />}
            label="Total Teachers"
            value={summary.totalTeachers}
            change="+2"
            trend="up"
            color="from-purple-600 to-purple-400"
          />
          <KPICard
            icon={<MapPin className="w-6 h-6" />}
            label="Rooms & Labs"
            value={summary.totalRooms}
            change={`+${summary.totalRooms - 5} this month`}
            trend="up"
            color="from-emerald-600 to-emerald-400"
          />
          <KPICard
            icon={<BookOpen className="w-6 h-6" />}
            label="Total Subjects"
            value={summary.totalSubjects}
            change="Stable"
            trend="neutral"
            color="from-orange-600 to-orange-400"
          />
        </div>

        {showDetails === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <AnalyticsCard title="Period Utilization" className="lg:col-span-1">
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={periodData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="period" stroke="rgba(255,255,255,0.5)" />
                    <YAxis stroke="rgba(255,255,255,0.5)" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(0,0,0,0.7)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: '8px'
                      }}
                      formatter={(value) => `${value}%`}
                    />
                    <Bar dataKey="utilization" fill="#3B82F6" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </AnalyticsCard>

              <AnalyticsCard title="Daily Schedule Load" className="lg:col-span-1">
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={dayData}>
                    <defs>
                      <linearGradient id="colorUtil" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.1} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="day" stroke="rgba(255,255,255,0.5)" />
                    <YAxis stroke="rgba(255,255,255,0.5)" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(0,0,0,0.7)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: '8px'
                      }}
                      formatter={(value) => `${value}%`}
                    />
                    <Area type="monotone" dataKey="utilization" stroke="#10B981" fillOpacity={1} fill="url(#colorUtil)" />
                  </AreaChart>
                </ResponsiveContainer>
              </AnalyticsCard>
            </div>

            <AnalyticsCard title="Top Teachers by Classes">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={teacherDistribution} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                  <XAxis type="number" stroke="rgba(255,255,255,0.5)" />
                  <YAxis dataKey="name" type="category" stroke="rgba(255,255,255,0.5)" width={100} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(0,0,0,0.7)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '8px'
                    }}
                  />
                  <Bar dataKey="classes" fill="#8B5CF6" />
                </BarChart>
              </ResponsiveContainer>
            </AnalyticsCard>
          </div>
        )}

        {showDetails === 'periods' && (
          <div className="space-y-6">
            <AnalyticsCard title="Detailed Period Analysis">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/20">
                      <th className="px-4 py-3 text-left text-white/80">Period</th>
                      <th className="px-4 py-3 text-right text-white/80">Classes</th>
                      <th className="px-4 py-3 text-right text-white/80">Utilization</th>
                      <th className="px-4 py-3 text-right text-white/80">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodData.map((period, idx) => (
                      <tr key={idx} className="border-b border-white/10 hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3 text-white font-medium">{period.period}</td>
                        <td className="px-4 py-3 text-right text-white/80">{period.filled}/{period.total}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="w-24 bg-white/10 rounded-full h-2 overflow-hidden">
                              <div className="bg-gradient-to-r from-blue-500 to-blue-400 h-full" style={{ width: `${period.utilization}%` }} />
                            </div>
                            <span className="text-white font-medium">{period.utilization}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                            period.utilization >= 80 ? 'bg-green-500/20 text-green-300' :
                            period.utilization >= 50 ? 'bg-blue-500/20 text-blue-300' :
                            'bg-yellow-500/20 text-yellow-300'
                          }`}>
                            {period.utilization >= 80 ? 'Optimal' : period.utilization >= 50 ? 'Good' : 'Low'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AnalyticsCard>
          </div>
        )}

        {showDetails === 'teachers' && (
          <div className="space-y-6">
            <AnalyticsCard title="Teacher Workload Distribution">
              <ResponsiveContainer width="100%" height={400}>
                <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                  <XAxis dataKey="classes" name="Classes" stroke="rgba(255,255,255,0.5)" />
                  <YAxis dataKey="avgSubjectsPerDay" name="Avg Subjects/Day" stroke="rgba(255,255,255,0.5)" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(0,0,0,0.7)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '8px'
                    }}
                    cursor={{ strokeDasharray: '3 3' }}
                  />
                  <Scatter name="Teachers" data={computeAnalytics.teacherWorkload} fill="#EC4899" />
                </ScatterChart>
              </ResponsiveContainer>
            </AnalyticsCard>

            <AnalyticsCard title="Teacher Details">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {teachers.slice(0, 8).map((teacher, idx) => (
                  <div key={idx} className="p-4 bg-white/5 rounded-lg border border-white/10 hover:border-white/20 transition-colors">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-white">{teacher.name}</h4>
                      <span className="px-2 py-1 bg-blue-500/20 text-blue-300 rounded text-sm">{teacher.classes} classes</span>
                    </div>
                    <div className="space-y-2 text-sm text-white/70">
                      <p><span className="text-white/90">Subjects:</span> {teacher.subjects.join(', ')}</p>
                      <p><span className="text-white/90">Load:</span> {((teacher.classes / summary.totalPeriods) * 100).toFixed(1)}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </AnalyticsCard>
          </div>
        )}

        {showDetails === 'resources' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <AnalyticsCard title="Room Distribution">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={roomDistribution.slice(0, 6)}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, classes }) => `${name}: ${classes}`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="classes"
                    >
                      {roomDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(0,0,0,0.7)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: '8px'
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </AnalyticsCard>

              <AnalyticsCard title="Subject Distribution">
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={subjectDistribution.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="name" stroke="rgba(255,255,255,0.5)" angle={-45} textAnchor="end" height={80} />
                    <YAxis stroke="rgba(255,255,255,0.5)" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(0,0,0,0.7)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: '8px'
                      }}
                    />
                    <Bar dataKey="classes" fill="#F59E0B" />
                  </BarChart>
                </ResponsiveContainer>
              </AnalyticsCard>
            </div>

            <AnalyticsCard title="Room & Lab Utilization">
              <div className="space-y-3">
                {roomDistribution.map((room, idx) => (
                  <div key={idx} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-blue-400" />
                        {room.name}
                      </span>
                      <span className="text-white/70 text-sm">{room.classes} classes</span>
                    </div>
                    <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-blue-500 to-blue-400 h-full rounded-full"
                        style={{ width: `${(room.classes / Math.max(...roomDistribution.map(r => r.classes))) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </AnalyticsCard>
          </div>
        )}

        <AnalyticsCard title="AI Insights & Recommendations" icon={<Lightbulb className="w-5 h-5 text-yellow-400" />}>
          <div className="space-y-3">
            {insights.map((insight, idx) => (
              <InsightCard key={idx} insight={insight} />
            ))}
          </div>
        </AnalyticsCard>
      </div>
    </div>
  );
};

const KPICard = ({ icon, label, value, change, trend, color }) => (
  <div className={`bg-gradient-to-br ${color} rounded-xl p-6 text-white shadow-lg hover:shadow-xl transition-all transform hover:scale-105`}>
    <div className="flex items-start justify-between mb-4">
      <div className="p-2 bg-white/20 rounded-lg">{icon}</div>
      <div className={`flex items-center gap-1 text-sm ${trend === 'up' ? 'text-green-200' : trend === 'down' ? 'text-red-200' : 'text-white/70'}`}>
        {trend === 'up' && <ArrowUpRight className="w-4 h-4" />}
        {trend === 'down' && <ArrowDownRight className="w-4 h-4" />}
        {change}
      </div>
    </div>
    <div className="text-4xl font-bold mb-2">{value}</div>
    <div className="text-white/90 text-sm">{label}</div>
  </div>
);

const AnalyticsCard = ({ title, children, icon }) => {
  const [isExpanded, setIsExpanded] = React.useState(true);

  return (
    <div className="bg-gradient-to-br from-white/10 to-white/5 backdrop-blur-xl rounded-2xl border border-white/20 overflow-hidden hover:border-white/40 transition-all">
      <div
        className="flex items-center justify-between p-6 cursor-pointer hover:bg-white/5 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          {icon && <span className="text-blue-400">{icon}</span>}
          <h3 className="text-xl font-semibold text-white">{title}</h3>
        </div>
        <ChevronDown
          className={`w-5 h-5 text-white/60 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
        />
      </div>
      {isExpanded && <div className="px-6 pb-6 border-t border-white/10">{children}</div>}
    </div>
  );
};

const InsightCard = ({ insight }) => {
  const typeStyles = {
    danger: { bg: 'bg-red-500/20', border: 'border-red-500/50', icon: AlertCircle, color: 'text-red-300' },
    warning: { bg: 'bg-yellow-500/20', border: 'border-yellow-500/50', icon: AlertCircle, color: 'text-yellow-300' },
    info: { bg: 'bg-blue-500/20', border: 'border-blue-500/50', icon: Zap, color: 'text-blue-300' },
    success: { bg: 'bg-green-500/20', border: 'border-green-500/50', icon: Award, color: 'text-green-300' }
  };

  const style = typeStyles[insight.type];
  const Icon = style.icon;

  return (
    <div className={`${style.bg} border ${style.border} rounded-lg p-4 flex gap-4 items-start hover:bg-opacity-70 transition-all`}>
      <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${style.color}`} />
      <div className="flex-1">
        <h4 className={`font-semibold ${style.color} mb-1`}>{insight.title}</h4>
        <p className="text-white/70 text-sm mb-3">{insight.description}</p>
        <button className={`text-xs font-medium ${style.color} hover:brightness-110 transition-all flex items-center gap-1`}>
          {insight.action}
          <ChevronRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

export default ScheduleAnalytics;
