/* 数据层 v2：真实分钟制，localStorage 持久化 */
(function (global) {
  'use strict';

  var KEY = 'xjk_scheduler_v2';

  var COLORS = ['#5b6cff', '#ff7a59', '#22b07d', '#9b6bff', '#ef5b9c', '#0ea5b7', '#f5a623', '#64748b'];

  function defaultData() {
    return {
      settings: {
        semesterStart: '',   // 第一周周一 YYYY-MM-DD，空则按本周一起算
        totalWeeks: 20,
        days: 5,             // 5 | 6 | 7
        dayStart: 420,       // 07:00
        dayEnd: 1320,        // 22:00
        snap: 5,             // 吸附刻度（分钟）
        defaultDuration: 90, // 新课默认时长
        major: '',           // 课程库分类 key（在联想区选择）
        weekOverride: 0,     // 首页手动指定的当前周，0=按开学日期自动算
        padBefore: 60,       // 时间轴起点前留白（分钟）
        padAfter: 60,        // 时间轴终点后留白（分钟）
        showPad: true        // 是否显示前后留白
      },
      courses: []
    };
  }

  var cache = null;

  function load() {
    if (cache) return cache;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { cache = normalize(JSON.parse(raw)); return cache; }
    } catch (e) { /* 损坏则回退默认 */ }
    cache = defaultData();
    return cache;
  }

  function clampMin(v, lo, hi, fb) {
    var n = Number(v);
    if (!isFinite(n)) return fb;
    return Math.min(hi, Math.max(lo, Math.round(n)));
  }

  function normalizeWeeks(w) {
    if (!w) return 'all';
    if (w === 'all' || w === 'odd' || w === 'even') return w;
    if (typeof w === 'object') {
      if (Array.isArray(w.list)) return { list: w.list.map(Number) };
      if (w.from != null && w.to != null) return { from: Number(w.from), to: Number(w.to) };
    }
    return 'all';
  }

  function normalize(d) {
    var base = defaultData();
    if (!d || typeof d !== 'object') return base;
    var s = Object.assign({}, base.settings, d.settings || {});
    s.days = [5, 6, 7].indexOf(Number(s.days)) >= 0 ? Number(s.days) : 5;
    s.dayStart = clampMin(s.dayStart, 0, 1380, 420);
    s.dayEnd = clampMin(s.dayEnd, s.dayStart + 60, 1440, 1320);
    s.totalWeeks = clampMin(s.totalWeeks, 1, 60, 20);
    s.snap = [1, 5, 10, 15, 30].indexOf(Number(s.snap)) >= 0 ? Number(s.snap) : 5;
    s.defaultDuration = clampMin(s.defaultDuration, 10, 480, 90);
    s.weekOverride = clampMin(s.weekOverride, 0, 60, 0);
    s.padBefore = clampMin(s.padBefore, 0, 180, 60);
    s.padAfter = clampMin(s.padAfter, 0, 180, 60);
    s.showPad = s.showPad !== false;
    var courses = Array.isArray(d.courses) ? d.courses : [];
    return {
      settings: s,
      courses: courses.filter(function (c) { return c && (c.name || c.baseName); }).map(function (c, i) {
        var sp = Number(c.startMin);
        var ep = Number(c.endMin);
        if (!isFinite(sp)) { sp = 480; }
        if (!isFinite(ep) || ep <= sp) { ep = sp + s.defaultDuration; }
        return {
          id: c.id || ('c' + Date.now() + '_' + i),
          name: String(c.baseName || c.name).replace(/\s*[（(](全|单|双)[）)]\s*$/, ''),
          location: c.location || '',
          teacher: c.teacher || '',
          day: Math.min(7, Math.max(1, Number(c.day) || 1)),
          startMin: sp,
          endMin: ep,
          weeks: normalizeWeeks(c.weeks),
          color: c.color || COLORS[i % COLORS.length],
          locked: !!c.locked
        };
      })
    };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(load())); }
    catch (e) { console.warn('保存失败', e); }
  }

  function update(fn) { var d = load(); fn(d); save(); return d; }

  function newId() { return 'c' + Date.now() + Math.floor(Math.random() * 1000); }

  function addCourse(course) {
    return update(function (d) { d.courses.push(Object.assign({ id: newId() }, course)); });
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
  function importData(raw) {
    try {
      var obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
      cache = normalize(obj);
      save();
      return cache;
    } catch (e) { throw new Error('导入失败：格式不正确'); }
  }

  global.Store = {
    KEY: KEY,
    COLORS: COLORS,
    DEFAULT_SETTINGS: defaultData().settings,
    load: load, save: save, update: update,
    addCourse: addCourse, updateCourse: updateCourse, removeCourse: removeCourse,
    clearCourses: clearCourses, resetAll: resetAll, importData: importData,
    newId: newId
  };
})(window);
