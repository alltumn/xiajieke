/* 时间引擎：教学周、单双周、下节课计算 */
(function (global) {
  'use strict';

  function parseDate(s) {
    if (!s) return null;
    var p = String(s).split('-');
    if (p.length !== 3) return null;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(d) {
    var y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function mondayOf(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var w = x.getDay() || 7;
    x.setDate(x.getDate() - (w - 1));
    return x;
  }

  function addDays(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }

  // 返回当前教学周信息 {week, isOdd, inSemester, startDate, totalWeeks}
  function getWeekInfo(date, settings) {
    var now = date || new Date();
    var start = parseDate(settings.semesterStart) || mondayOf(now);
    var diffDays = Math.floor((mondayOf(now) - start) / 86400000);
    var week = Math.floor(diffDays / 7) + 1;
    var total = Number(settings.totalWeeks) || 20;
    return {
      week: week,
      isOdd: week % 2 === 1,
      inSemester: week >= 1 && week <= total,
      totalWeeks: total,
      startDate: start,
      diffDays: diffDays
    };
  }

  function weekMatches(weeks, weekNo) {
    if (!weeks || weeks === 'all') return true;
    if (weeks === 'odd') return weekNo % 2 === 1;
    if (weeks === 'even') return weekNo % 2 === 0;
    if (Array.isArray(weeks.list)) return weeks.list.indexOf(weekNo) >= 0;
    if (weeks.from != null && weeks.to != null) return weekNo >= weeks.from && weekNo <= weeks.to;
    return true;
  }

  // 该星期(1=周一..7=周日)在某教学周的课，按开始时间排序
  function coursesOnDay(day, weekNo, courses) {
    return courses.filter(function (c) {
      return c.day === day && weekMatches(c.weeks, weekNo);
    }).sort(function (a, b) { return a.startPeriod - b.startPeriod; });
  }

  function periodTime(periods, n) {
    var p = periods[n - 1];
    return p || periods[periods.length - 1] || { start: '00:00', end: '00:00' };
  }

  function timeToMinutes(s) {
    var p = String(s).split(':');
    return Number(p[0]) * 60 + Number(p[1] || 0);
  }

  function courseDateTime(date, periods, startPeriod, endPeriod) {
    var sp = periodTime(periods, startPeriod), ep = periodTime(periods, endPeriod);
    var start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0);
    start.setMinutes(timeToMinutes(sp.start));
    var end = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0);
    end.setMinutes(timeToMinutes(ep.end));
    return { start: start, end: end, startLabel: sp.start, endLabel: ep.end };
  }

  // 时间为主的展示文本，如 "08:00–09:40"
  function periodText(periods, startPeriod, endPeriod) {
    var sp = periodTime(periods, startPeriod);
    var ep = periodTime(periods, endPeriod);
    return sp.start + '–' + ep.end;
  }

  // 节次小标注，如 "第1-2节" / "第1节"
  function periodNote(startPeriod, endPeriod) {
    return startPeriod === endPeriod ? ('第' + startPeriod + '节') : ('第' + startPeriod + '-' + endPeriod + '节');
  }

  // 单个节次的选项文本，如 "08:00–08:45（第1节）"
  function periodOption(periods, n) {
    var p = periodTime(periods, n);
    return p.start + '–' + p.end + '（第' + n + '节）';
  }

  function dayOfWeek(d) { return d.getDay() || 7; }

  function weekLabel(weeks) {
    if (!weeks || weeks === 'all') return '每周';
    if (weeks === 'odd') return '单周';
    if (weeks === 'even') return '双周';
    if (Array.isArray(weeks.list)) return '指定周';
    if (weeks.from != null && weeks.to != null) return weeks.from + '-' + weeks.to + '周';
    return '每周';
  }

  function describeWeek(weekNo, isOdd) {
    return '第 ' + weekNo + ' 周 · ' + (isOdd ? '单周' : '双周');
  }

  // 核心：找"当前正在进行"或"接下来最近"的一节课
  // 返回 {status:'ongoing'|'upcoming'|'none'|'holiday', course, dayDate, weekNo, start, end, startLabel, endLabel, targetDay}
  function findNextCourse(now, data) {
    var settings = data.settings, courses = data.courses;
    var info = getWeekInfo(now, settings);
    if (!info.inSemester) return { status: 'holiday', weekNo: info.week, info: info };

    var total = info.totalWeeks;
    for (var offset = 0; offset <= 14; offset++) {
      var date = addDays(now, offset);
      var w = getWeekInfo(date, settings);
      if (!w.inSemester || w.week > total) continue;
      var day = dayOfWeek(date);
      var list = coursesOnDay(day, w.week, courses);
      if (!list.length) continue;

      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        var t = courseDateTime(date, settings.periods, c.startPeriod, c.endPeriod);
        if (offset === 0 && now >= t.start && now < t.end) {
          return {
            status: 'ongoing', course: c, weekNo: w.week, dayDate: date, targetDay: day,
            start: t.start, end: t.end, startLabel: t.startLabel, endLabel: t.endLabel, info: info
          };
        }
        if (t.start > now) {
          return {
            status: 'upcoming', course: c, weekNo: w.week, dayDate: date, targetDay: day,
            start: t.start, end: t.end, startLabel: t.startLabel, endLabel: t.endLabel, info: info,
            isTomorrow: offset === 1, dayOffset: offset
          };
        }
      }
    }
    return { status: 'none', weekNo: info.week, info: info };
  }

  function todayCourses(now, data) {
    var info = getWeekInfo(now, data.settings);
    if (!info.inSemester) return [];
    var list = coursesOnDay(dayOfWeek(now), info.week, data.courses);
    return list.map(function (c) {
      var t = courseDateTime(now, data.settings.periods, c.startPeriod, c.endPeriod);
      return { course: c, start: t.start, end: t.end, startLabel: t.startLabel, endLabel: t.endLabel };
    });
  }

  function formatCountdown(ms) {
    if (ms <= 0) return '0 分钟';
    var totalMin = Math.floor(ms / 60000);
    var h = Math.floor(totalMin / 60), m = totalMin % 60;
    if (h > 0) return h + ' 小时 ' + m + ' 分钟';
    return m + ' 分钟';
  }

  function formatProgress(now, start, end) {
    if (now <= start) return 0;
    if (now >= end) return 100;
    return Math.round((now - start) / (end - start) * 100);
  }

  global.Engine = {
    parseDate: parseDate, fmtDate: fmtDate, mondayOf: mondayOf, addDays: addDays,
    getWeekInfo: getWeekInfo, weekMatches: weekMatches, coursesOnDay: coursesOnDay,
    courseDateTime: courseDateTime, periodText: periodText, periodNote: periodNote, periodOption: periodOption,
    dayOfWeek: dayOfWeek, weekLabel: weekLabel,
    describeWeek: describeWeek, findNextCourse: findNextCourse, todayCourses: todayCourses,
    formatCountdown: formatCountdown, formatProgress: formatProgress
  };
})(window);
