/* 数据层：localStorage 持久化 */
(function (global) {
  'use strict';

  var KEY = 'xjk_scheduler_v1';

  // 默认节次时间（可自定义）
  var DEFAULT_PERIODS = [
    { start: '08:00', end: '08:45' },
    { start: '08:55', end: '09:40' },
    { start: '10:00', end: '10:45' },
    { start: '10:55', end: '11:40' },
    { start: '14:00', end: '14:45' },
    { start: '14:55', end: '15:40' },
    { start: '16:00', end: '16:45' },
    { start: '16:55', end: '17:40' },
    { start: '19:00', end: '19:45' },
    { start: '19:55', end: '20:40' },
    { start: '20:50', end: '21:35' }
  ];

  var COLORS = ['#5b6cff', '#ff7a59', '#22b07d', '#9b6bff', '#ef5b9c', '#0ea5b7', '#f5a623', '#64748b'];

  function defaultData() {
    return {
      settings: {
        semesterStart: '',      // 第一周周一日期 YYYY-MM-DD，空则按本周一起算
        totalWeeks: 20,
        reminderMinutes: 30,
        periods: DEFAULT_PERIODS.slice(),
        apiUrl: '',
        apiKey: '',
        apiModel: ''
      },
      courses: []
    };
  }

  var cache = null;

  function load() {
    if (cache) return cache;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        cache = normalize(parsed);
        return cache;
      }
    } catch (e) { /* 损坏数据则回退默认 */ }
    cache = defaultData();
    return cache;
  }

  function normalize(d) {
    var base = defaultData();
    if (!d || typeof d !== 'object') return base;
    var out = {
      settings: Object.assign({}, base.settings, d.settings || {}),
      courses: Array.isArray(d.courses) ? d.courses : []
    };
    if (!Array.isArray(out.settings.periods) || !out.settings.periods.length) {
      out.settings.periods = DEFAULT_PERIODS.slice();
    }
    out.courses = out.courses.filter(function (c) { return c && c.name; }).map(function (c, i) {
      return {
        id: c.id || ('c' + Date.now() + '_' + i),
        name: String(c.name),
        location: c.location || '',
        teacher: c.teacher || '',
        day: Math.min(7, Math.max(1, Number(c.day) || 1)),
        startPeriod: Math.min(12, Math.max(1, Number(c.startPeriod) || 1)),
        endPeriod: Math.min(12, Math.max(1, Number(c.endPeriod) || Number(c.startPeriod) || 1)),
        weeks: normalizeWeeks(c.weeks),
        color: c.color || COLORS[i % COLORS.length]
      };
    });
    return out;
  }

  // weeks 形态：'all' | 'odd' | 'even' | {from,to} | {list:[1,3,5]}
  function normalizeWeeks(w) {
    if (!w) return 'all';
    if (w === 'all' || w === 'odd' || w === 'even') return w;
    if (typeof w === 'object') {
      if (Array.isArray(w.list)) return { list: w.list.map(Number) };
      if (w.from != null && w.to != null) return { from: Number(w.from), to: Number(w.to) };
    }
    return 'all';
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(load())); }
    catch (e) { console.warn('保存失败', e); }
  }

  function update(fn) { var d = load(); fn(d); save(); return d; }

  function addCourse(course) {
    return update(function (d) { d.courses.push(Object.assign({ id: 'c' + Date.now() + Math.floor(Math.random() * 1000) }, course)); });
  }
  function updateCourse(id, patch) {
    return update(function (d) {
      var i = d.courses.findIndex(function (c) { return c.id === id; });
      if (i >= 0) d.courses[i] = Object.assign({}, d.courses[i], patch);
    });
  }
  function removeCourse(id) {
    return update(function (d) { d.courses = d.courses.filter(function (c) { return c.id !== id; }); });
  }
  function clearCourses() { return update(function (d) { d.courses = []; }); }
  function resetAll() { cache = null; localStorage.removeItem(KEY); return load(); }

  global.Store = {
    KEY: KEY,
    COLORS: COLORS,
    DEFAULT_PERIODS: DEFAULT_PERIODS,
    load: load,
    save: save,
    update: update,
    addCourse: addCourse,
    updateCourse: updateCourse,
    removeCourse: removeCourse,
    clearCourses: clearCourses,
    resetAll: resetAll,
    newId: function () { return 'c' + Date.now() + Math.floor(Math.random() * 1000); }
  };
})(window);
