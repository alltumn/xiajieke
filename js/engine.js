/* 时间引擎 v2：真实分钟制 */
(function (global) {
  'use strict';

  var WEEK_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];

  function dayOfWeek(d) { return d.getDay() || 7; }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function minToTime(min) {
    min = Math.max(0, Math.min(1439, Math.round(min)));
    return pad(Math.floor(min / 60)) + ':' + pad(min % 60);
  }

  function timeToMin(str) {
    if (!/^\d{1,2}:\d{2}$/.test(String(str || ''))) return null;
    var p = String(str).split(':');
    var h = Number(p[0]), m = Number(p[1]);
    if (h > 23 || m > 59) return null;
    return h * 60 + m;
  }

  function snapMin(min, snap) {
    snap = snap || 5;
    return Math.round(min / snap) * snap;
  }

  function weekType(w) {
    if (!w || w === 'all') return '全';
    if (w === 'odd') return '单';
    if (w === 'even') return '双';
    if (typeof w === 'object') {
      if (w.list) return '周';
      if (w.from != null || w.to != null) return '周';
    }
    return '全';
  }

  function displayName(course) {
    return String(course.name || '').replace(/\s*[（(](全|单|双|周)[）)]\s*$/, '') + '(' + weekType(course.weeks) + ')';
  }

  /* 当前周完全由用户手动指定（1–totalWeeks），不按开学日期自动计算 */
  function weekInfoOf(date, settings) {
    var s = settings || {};
    var total = clampWeek(s.totalWeeks, 30);
    var week = clampWeek(s.weekOverride, 1);
    return {
      week: week,
      isOdd: week % 2 === 1,
      inTerm: true,
      total: total
    };
  }
  function clampWeek(v, fb) {
    var n = Math.round(Number(v));
    if (!isFinite(n) || n < 1) return fb;
    return Math.min(30, n);
  }

  function weekMatches(weeks, weekNo) {
    if (!weeks || weeks === 'all') return true;
    if (weeks === 'odd') return weekNo % 2 === 1;
    if (weeks === 'even') return weekNo % 2 === 0;
    if (typeof weeks === 'object') {
      if (Array.isArray(weeks.list)) return weeks.list.indexOf(weekNo) >= 0;
      var f = weeks.from || 1, t = weeks.to || 99;
      return weekNo >= f && weekNo <= t;
    }
    return true;
  }

  function coursesOnDay(day, courses, opts) {
    opts = opts || {};
    var list = (courses || []).filter(function (c) { return Number(c.day) === day; });
    if (opts.filterWeek != null) {
      list = list.filter(function (c) { return weekMatches(c.weeks, opts.filterWeek); });
    }
    return list.sort(function (a, b) { return a.startMin - b.startMin || a.endMin - b.endMin; });
  }

  function findNextCourse(now, data) {
    var settings = data.settings || {};
    var info = weekInfoOf(now, settings);
    var nowMin = now.getHours() * 60 + now.getMinutes();
    var today = dayOfWeek(now);

    if (!info.inTerm) {
      return { status: 'holiday', course: null, weekInfo: info, nowMin: nowMin };
    }

    function searchDay(dayOffset) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
      var dow = dayOfWeek(d);
      var wInfo = weekInfoOf(d, settings);
      if (!wInfo.inTerm) return null;
      var list = coursesOnDay(dow, data.courses, { filterWeek: wInfo.week });
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (dayOffset === 0) {
          if (nowMin >= c.startMin && nowMin < c.endMin) {
            return { status: 'ongoing', course: c, dayOffset: 0, weekInfo: wInfo, nowMin: nowMin };
          }
          if (nowMin < c.startMin) {
            return { status: 'upcoming', course: c, dayOffset: 0, weekInfo: wInfo, nowMin: nowMin };
          }
        } else {
          return { status: 'tomorrow', course: c, dayOffset: dayOffset, weekInfo: wInfo, nowMin: nowMin };
        }
      }
      return null;
    }

    for (var k = 0; k <= 14; k++) {
      var found = searchDay(k);
      if (found) return found;
    }
    return { status: 'empty', course: null, weekInfo: info, nowMin: nowMin };
  }

  function minToY(min, dayStart, pxPerMin) {
    return (min - dayStart) * pxPerMin;
  }

  function yToMin(y, dayStart, pxPerMin, snap) {
    var raw = dayStart + y / pxPerMin;
    return snapMin(raw, snap);
  }

  global.Engine = {
    WEEK_NAMES: WEEK_NAMES,
    dayOfWeek: dayOfWeek,
    minToTime: minToTime,
    timeToMin: timeToMin,
    snapMin: snapMin,
    weekType: weekType,
    displayName: displayName,
    weekInfoOf: weekInfoOf,
    weekMatches: weekMatches,
    coursesOnDay: coursesOnDay,
    findNextCourse: findNextCourse,
    minToY: minToY,
    yToMin: yToMin
  };
})(window);
