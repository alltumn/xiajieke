/* 主应用：首页 / 课表 / 周数入口 / 时间范围 / 数据备份 */
(function (global) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var WARN_KEY = 'xjk_hide_warn_v1';
  var TUTOR_KEY = 'xjk_hide_tutorial_v1';
  var currentPage = 'home';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function getFlag(k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } }
  function setFlag(k) { try { localStorage.setItem(k, '1'); } catch (e) {} }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }

  /* ---------- 首页 ---------- */
  function fmtDur(min) {
    min = Math.max(0, Math.round(min));
    var h = Math.floor(min / 60), m = min % 60;
    if (h > 0) return h + '小时' + (m ? m + '分' : '');
    return m + '分钟';
  }
  function fmtDate(d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function railPct(min) { return Math.max(1, Math.min(99, min / 1440 * 100)); }
  function renderHeroRail(next, nowMin) {
    var now = $('heroNow'), dot = $('heroDot');
    if (now) now.style.left = railPct(nowMin) + '%';
    if (!dot) return;
    var show = !!(next && next.course && next.status !== 'tomorrow');
    dot.hidden = !show;
    if (show) dot.style.left = railPct(next.course.startMin) + '%';
  }

  function renderHome() {
    var data = Store.load();
    var now = new Date();
    var next = Engine.findNextCourse(now, data);
    var info = next.weekInfo;
    var nowMin = now.getHours() * 60 + now.getMinutes();

    $('chipWeek').textContent = info.inTerm
      ? '第' + info.week + '周 · ' + (info.isOdd ? '单周' : '双周')
      : '假期中';
    $('chipDay').textContent = Engine.WEEK_NAMES[Engine.dayOfWeek(now)];
    $('heroDate').textContent = fmtDate(now);

    var card = $('heroCard');
    card.className = 'hero-card';
    var title = $('heroTitle'), pill = $('heroStatus'), name = $('heroName'), time = $('heroTime'),
      place = $('heroPlace'), count = $('heroCount');
    function state(t, p) { if (title) title.textContent = t; if (pill) pill.textContent = p; }

    if (!info.inTerm) {
      card.classList.add('empty');
      state('假期中', '提醒');
      name.textContent = '好好休息';
      time.textContent = '';
      place.textContent = '';
      count.textContent = '在设置里检查开学日期';
      renderHeroRail(null, nowMin);
      return;
    }
    if (!next.course) {
      card.classList.add('empty');
      state('暂无课程', '提醒');
      name.textContent = '今天没有课';
      time.textContent = '';
      place.textContent = '';
      count.textContent = '可在「课表」页添加课程';
      renderHeroRail(null, nowMin);
      return;
    }

    var c = next.course;
    time.textContent = Engine.minToTime(c.startMin) + '–' + Engine.minToTime(c.endMin);
    place.textContent = c.location || '地点未填';
    name.textContent = Engine.displayName(c);

    if (next.status === 'ongoing') {
      card.classList.add('ongoing');
      state('正在上课', '课程');
      count.textContent = '距离下课 ' + fmtDur(c.endMin - next.nowMin);
    } else if (next.status === 'upcoming') {
      if (c.startMin - next.nowMin <= 30) card.classList.add('soon');
      state('下节课', '课程');
      count.textContent = '距离上课 ' + fmtDur(c.startMin - next.nowMin);
    } else {
      state(next.dayOffset === 1 ? '明天的课' : '接下来的课', '课程');
      count.textContent = Engine.minToTime(c.startMin) + ' 开始';
    }
    renderHeroRail(next, nowMin);
  }

  /* ---------- 顶部栏 / 页面切换 ---------- */
  function updateTutorial() {
    var tip = $('tutorialTip');
    if (tip) tip.hidden = !(currentPage === 'schedule' && !getFlag(TUTOR_KEY));
  }
  function layoutForWarn() {
    var warn = $('standaloneWarn'), main = $('main'), bar = document.querySelector('.topbar');
    if (!warn || !main) return;
    if (warn.hidden) {
      main.style.top = currentPage === 'home' ? '0px' : 'var(--topbar-h)';
      return;
    }
    var base = currentPage === 'home' ? 0 : ((bar && bar.offsetHeight) || 52);
    main.style.top = 'calc(' + base + 'px + ' + warn.offsetHeight + 'px)';
  }
  function switchPage(name) {
    currentPage = name;
    document.body.setAttribute('data-page', name);
    document.querySelectorAll('.page').forEach(function (p) { p.classList.toggle('active', p.id === 'page-' + name); });
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-page') === name); });
    updateTutorial();
    layoutForWarn();
    if (name === 'schedule' && global.Timeline) Timeline.render();
    if (name === 'home') renderHome();
    try { window.scrollTo && window.scrollTo(0, 0); } catch (e) {}
  }

  /* ---------- 弹层通用 ---------- */
  function openSheet(title, html) {
    $('sheetTitle').textContent = title;
    $('sheetBody').innerHTML = html;
    $('sheetMask').classList.add('show');
  }
  function closeSheet() { $('sheetMask').classList.remove('show'); }

  /* ---------- 首页第几周：点击直接改当前周 ---------- */
  function openWeekSheet() {
    var s = Store.load().settings;
    var info = Engine.weekInfoOf(new Date(), s);
    var html =
      '<div class="group-title">当前教学周</div>' +
      '<div class="setting-row"><label>周数（1–' + s.totalWeeks + '）' +
        '<input type="number" id="wkNum" min="1" max="' + s.totalWeeks + '" value="' + info.week + '"></label></div>' +
      '<button class="primary-btn" id="wkSave">保存当前周</button>' +
      '<button class="secondary-btn" id="wkAuto">按开学日期自动计算</button>' +
      '<p class="group-hint" style="margin-top:14px">改这里会同步更新首页的第几周、单双周，以及「下节课」本周筛选。学期总周数仍按原来的设置计算。</p>';
    openSheet('当前周数', html);

    $('wkSave').addEventListener('click', function () {
      var n = Number($('wkNum').value);
      if (!isFinite(n) || n < 1 || n > s.totalWeeks) { toast('请输入 1 到 ' + s.totalWeeks + ' 之间的周数'); return; }
      Store.update(function (d) { d.settings.weekOverride = Math.round(n); });
      closeSheet();
      renderHome();
      toast('已设为第' + Math.round(n) + '周');
    });
    $('wkAuto').addEventListener('click', function () {
      Store.update(function (d) { d.settings.weekOverride = 0; });
      closeSheet();
      renderHome();
      toast('已恢复自动计算');
    });
  }

  /* ---------- 第二页：时间范围（含前后留白） ---------- */
  function openRangeSheet() {
    var s = Store.load().settings;
    var html =
      '<div class="group-title">可编辑区间</div>' +
      '<div class="setting-row">' +
        '<label>开始时间<input type="time" id="rgStart" value="' + Engine.minToTime(s.dayStart) + '"></label>' +
        '<label>结束时间<input type="time" id="rgEnd" value="' + Engine.minToTime(s.dayEnd) + '"></label>' +
      '</div>' +
      '<div class="group-title">前后留白</div>' +
      '<div class="setting-row">' +
        '<label>起点前留白（分钟）<input type="number" id="rgBefore" min="0" max="180" value="' + s.padBefore + '"></label>' +
        '<label>终点后留白（分钟）<input type="number" id="rgAfter" min="0" max="180" value="' + s.padAfter + '"></label>' +
        '<label>留白区域<select id="rgShow">' +
          '<option value="1"' + (s.showPad ? ' selected' : '') + '>显示，方便编辑两端</option>' +
          '<option value="0"' + (!s.showPad ? ' selected' : '') + '>隐藏</option>' +
        '</select></label>' +
      '</div>' +
      '<button class="primary-btn" id="rgSave">保存时间范围</button>' +
      '<p class="group-hint" style="margin-top:14px">留白区域只能帮助你把课拖到更早或更晚，课程本身仍保存在起止时间之内。</p>';
    openSheet('时间范围', html);

    $('rgSave').addEventListener('click', function () {
      var ds = Engine.timeToMin($('rgStart').value);
      var de = Engine.timeToMin($('rgEnd').value);
      if (ds == null || de == null || de <= ds) { toast('时间范围不正确'); return; }
      var before = Math.max(0, Math.min(180, Number($('rgBefore').value) || 0));
      var after = Math.max(0, Math.min(180, Number($('rgAfter').value) || 0));
      Store.update(function (d) {
        d.settings.dayStart = ds;
        d.settings.dayEnd = de;
        d.settings.padBefore = before;
        d.settings.padAfter = after;
        d.settings.showPad = $('rgShow').value === '1';
      });
      closeSheet();
      if (global.Timeline) Timeline.clearDraft();
      if (global.Timeline) Timeline.render();
      toast('时间范围已保存');
    });
  }

  /* ---------- 课程编辑 / 新增 ---------- */
  function weeksOverlap(a, b) {
    return a === 'all' || b === 'all' || a === b;
  }
  function hasConflict(day, sp, ep, weeks, selfId) {
    return Store.load().courses.some(function (x) {
      if (selfId && x.id === selfId) return false;
      if (Number(x.day) !== day) return false;
      if (!weeksOverlap(x.weeks, weeks)) return false;
      return sp < x.endMin && ep > x.startMin;
    });
  }
  function openCourseSheet(course, day, startMin, endMin) {
    var data = Store.load();
    var s = data.settings;
    var isNew = !course;
    var d = day || (course ? course.day : (Engine.dayOfWeek(new Date()) <= s.days ? Engine.dayOfWeek(new Date()) : 1));
    var sm = isNew ? (startMin != null ? startMin : 480) : course.startMin;
    var em = isNew
      ? (endMin != null ? endMin : Math.min(s.dayEnd, sm + s.defaultDuration))
      : course.endMin;
    sm = Math.max(s.dayStart, Math.min(s.dayEnd - 15, sm));
    em = Math.max(sm + 15, Math.min(s.dayEnd, em));

    var weeks = isNew ? 'all' : (course.weeks && typeof course.weeks === 'object' ? 'all' : course.weeks);
    var color = isNew ? Store.COLORS[data.courses.length % Store.COLORS.length] : course.color;

    var dayOpts = '';
    for (var i = 1; i <= s.days; i++) {
      dayOpts += '<option value="' + i + '"' + (i === d ? ' selected' : '') + '>' + Engine.WEEK_NAMES[i] + '</option>';
    }
    var colorHtml = Store.COLORS.map(function (c) {
      return '<button class="color-dot' + (c === color ? ' active' : '') + '" data-color="' + c + '" style="background:' + c + '"></button>';
    }).join('');
    var weekBtns = [['all', '全'], ['odd', '单'], ['even', '双']].map(function (w) {
      return '<button data-weeks="' + w[0] + '" class="' + (weeks === w[0] ? 'active' : '') + '">' + w[1] + '</button>';
    }).join('');
    var majorOpts = Courses.MAJORS.map(function (m) {
      return '<option value="' + m.key + '"' + (m.key === s.major ? ' selected' : '') + '>' + m.label + '</option>';
    }).join('');

    var html =
      '<div class="form-row"><label>课程库分类（只影响下方联想）</label><select id="fMajor">' + majorOpts + '</select></div>' +
      '<div class="form-row"><label>课程名称</label>' +
        '<div class="input-suggest">' +
          '<input id="fName" value="' + esc(course ? course.name : '') + '" placeholder="输入课程名，或输入关键字从下方选择" autocomplete="off">' +
          '<div class="suggest-list" id="fSuggest"></div>' +
        '</div>' +
      '</div>' +
      '<div class="form-grid">' +
        '<div class="form-row"><label>星期</label><select id="fDay">' + dayOpts + '</select></div>' +
        '<div class="form-row"><label>周期</label><div class="seg" id="fWeeks">' + weekBtns + '</div></div>' +
        '<div class="form-row"><label>开始时间</label><input type="time" id="fStart" step="300" value="' + Engine.minToTime(sm) + '"></div>' +
        '<div class="form-row"><label>结束时间</label><input type="time" id="fEnd" step="300" value="' + Engine.minToTime(em) + '"></div>' +
      '</div>' +
      '<div class="form-row"><label>地点</label><input id="fLocation" value="' + esc(course ? course.location : '') + '" placeholder="教室 / 教学楼"></div>' +
      '<div class="form-row"><label>颜色</label><div class="color-row" id="fColors">' + colorHtml + '</div></div>' +
      '<button class="primary-btn" id="fSave">' + (isNew ? '添加课程' : '保存修改') + '</button>' +
      (isNew ? '' : '<div class="delete-link" id="fDelete">删除这节课</div>');

    openSheet(isNew ? '添加课程' : '编辑课程', html);

    var weeksVal = weeks, colorVal = color, majorVal = s.major;
    var pool = Courses.poolFor(majorVal);
    var suggest = $('fSuggest'), nameInput = $('fName');
    var matches = [], activeIdx = -1;

    function hideSuggest() {
      suggest.classList.remove('show');
      suggest.innerHTML = '';
      matches = [];
      activeIdx = -1;
    }
    function renderSuggest(q) {
      q = String(q || '').trim();
      if (!q) { hideSuggest(); return; }
      matches = Courses.match(q, pool, 8);
      activeIdx = -1;
      if (!matches.length) {
        suggest.innerHTML = '<div class="suggest-empty">没有匹配项，可直接保留你输入的名称</div>';
        suggest.classList.add('show');
        return;
      }
      suggest.innerHTML = matches.map(function (n, i) {
        return '<div class="suggest-item' + (i === activeIdx ? ' active' : '') + '" data-name="' + esc(n) + '">' + esc(n) + '</div>';
      }).join('');
      suggest.classList.add('show');
    }
    function moveActive(step) {
      if (!matches.length) return;
      activeIdx = (activeIdx + step + matches.length) % matches.length;
      suggest.querySelectorAll('.suggest-item').forEach(function (it, i) {
        it.classList.toggle('active', i === activeIdx);
      });
    }

    $('fMajor').addEventListener('change', function () {
      majorVal = this.value;
      Store.update(function (dd) { dd.settings.major = majorVal; });
      pool = Courses.poolFor(majorVal);
      if (nameInput.value.trim()) renderSuggest(nameInput.value); else hideSuggest();
    });
    $('fWeeks').addEventListener('click', function (e) {
      var b = e.target.closest('[data-weeks]');
      if (!b) return;
      weeksVal = b.getAttribute('data-weeks');
      $('fWeeks').querySelectorAll('button').forEach(function (x) { x.classList.toggle('active', x === b); });
    });
    $('fColors').addEventListener('click', function (e) {
      var b = e.target.closest('[data-color]');
      if (!b) return;
      colorVal = b.getAttribute('data-color');
      $('fColors').querySelectorAll('.color-dot').forEach(function (x) { x.classList.toggle('active', x === b); });
    });
    nameInput.addEventListener('input', function () { renderSuggest(this.value); });
    nameInput.addEventListener('focus', function () { if (this.value.trim()) renderSuggest(this.value); });
    nameInput.addEventListener('keydown', function (e) {
      if (!suggest.classList.contains('show') || !matches.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        nameInput.value = matches[activeIdx >= 0 ? activeIdx : 0];
        hideSuggest();
      } else if (e.key === 'Escape') { hideSuggest(); }
    });
    suggest.addEventListener('pointerdown', function (e) {
      var it = e.target.closest('.suggest-item');
      if (!it) return;
      e.preventDefault();
      nameInput.value = it.getAttribute('data-name');
      hideSuggest();
    });

    $('fSave').addEventListener('click', function () {
      var name = nameInput.value.trim();
      if (!name) { toast('请填写课程名称'); return; }
      var sp = Engine.timeToMin($('fStart').value);
      var ep = Engine.timeToMin($('fEnd').value);
      if (sp == null || ep == null) { toast('请填写时间'); return; }
      if (ep <= sp) { toast('结束时间需晚于开始时间'); return; }
      var dayVal = Number($('fDay').value);
      if (hasConflict(dayVal, sp, ep, weeksVal, course ? course.id : null)) {
        toast('这个时间段已有课程，请调整时间');
        return;
      }
      var patch = {
        name: name,
        day: dayVal,
        startMin: sp, endMin: ep,
        location: $('fLocation').value.trim(),
        teacher: course ? course.teacher : '',
        weeks: weeksVal, color: colorVal,
        locked: true
      };
      if (isNew) Store.addCourse(patch); else Store.updateCourse(course.id, patch);
      hideSuggest();
      closeSheet();
      if (global.Timeline) Timeline.clearDraft();
      renderHome();
      if (global.Timeline) Timeline.render();
      toast(isNew ? '已添加并锁定' : '已保存并锁定');
    });

    if (!isNew) {
      $('fDelete').addEventListener('click', function () {
        if (!confirm('确定删除这节课？')) return;
        Store.removeCourse(course.id);
        closeSheet();
        renderHome();
        if (global.Timeline) Timeline.render();
        toast('已删除');
      });
    }
  }

  /* ---------- 设置：仅数据备份 + 联系开发者 ---------- */
  function openSettings() {
    var html =
      '<div class="group-title">数据备份</div>' +
      '<button class="secondary-btn" id="setExport">导出密钥</button>' +
      '<button class="secondary-btn" id="setImport">导入密钥</button>' +
      '<p class="group-hint" style="margin-top:12px">密钥文件就是你课表的备份。换设备、换入口或清除数据前，请先导出保存；到新入口再用「导入密钥」恢复。</p>' +
      '<div class="group-title">联系开发者</div>' +
      '<a class="secondary-btn mail-btn" href="mailto:2515633656@qq.com">QQ邮箱 2515633656</a>' +
      '<p class="group-hint" style="margin-top:12px">' +
        '当前入口：' + (isStandalone() ? '主屏幕图标（独立存储）' : '浏览器') + '。所有数据只存本机，不上传服务器。' +
        (isIOS() && !isStandalone() ? '<b style="color:#b45309">你正在浏览器里，这里的课表不会出现在主屏幕图标中。</b> ' : '') +
      '</p>';
    openSheet('设置', html);

    $('setExport').addEventListener('click', function () {
      var text = JSON.stringify(Store.load(), null, 2);
      var blob = new Blob([text], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '下节课-密钥.txt';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      toast('已导出密钥');
    });

    $('setImport').addEventListener('click', function () {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,.txt,application/json,text/plain';
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            Store.importData(String(reader.result));
            if (global.Timeline) Timeline.clearDraft();
            closeSheet(); renderHome();
            if (global.Timeline) Timeline.render();
            toast('导入成功');
          } catch (e) { toast(e.message); }
        };
        reader.readAsText(f);
      });
      inp.click();
    });
  }

  /* ---------- 运行环境检测 ---------- */
  function isStandalone() {
    try {
      if (global.navigator && global.navigator.standalone === true) return true;
      if (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return false;
  }
  function isIOS() {
    var ua = (global.navigator && global.navigator.userAgent) || '';
    return /iPad|iPhone|iPod/.test(ua) ||
      (ua.indexOf('Mac') >= 0 && global.navigator && global.navigator.maxTouchPoints > 1);
  }
  function checkStandaloneWarn() {
    var warn = $('standaloneWarn');
    if (!warn) return;
    warn.hidden = getFlag(WARN_KEY) || !(isIOS() && !isStandalone());
    layoutForWarn();
  }

  /* ---------- 绑定 ---------- */
  function bind() {
    document.querySelectorAll('.tab').forEach(function (t) {
      t.addEventListener('click', function () { switchPage(t.getAttribute('data-page')); });
    });
    $('btnSettings').addEventListener('click', openSettings);
    $('sheetClose').addEventListener('click', closeSheet);
    $('sheetMask').addEventListener('click', function (e) { if (e.target === $('sheetMask')) closeSheet(); });
    $('chipWeek').addEventListener('click', openWeekSheet);
    on('btnRange', 'click', openRangeSheet);
    on('tutorialClose', 'click', function () { setFlag(TUTOR_KEY); updateTutorial(); });

    var swClose = $('swClose');
    if (swClose) swClose.addEventListener('click', function () {
      setFlag(WARN_KEY);
      $('standaloneWarn').hidden = true;
      layoutForWarn();
      toast('以后不再提示');
    });
    global.addEventListener && global.addEventListener('resize', layoutForWarn);
    if (global.Timeline) Timeline.bind();
  }
  function on(id, type, fn) {
    var el = $(id);
    if (el) el.addEventListener(type, fn);
  }

  function init() {
    document.body.setAttribute('data-page', currentPage);
    bind();
    checkStandaloneWarn();
    updateTutorial();
    renderHome();
    setInterval(renderHome, 30000);
  }

  global.App = {
    init: init,
    renderHome: renderHome,
    openCourseSheet: openCourseSheet,
    openSettings: openSettings,
    openWeekSheet: openWeekSheet,
    openRangeSheet: openRangeSheet,
    switchPage: switchPage,
    toast: toast
  };
})(window);

document.addEventListener('DOMContentLoaded', function () { window.App.init(); });
