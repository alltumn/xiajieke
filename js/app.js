/* 主应用：下节课 / 课表编辑 / 设置 / 课程编辑（输入框与联想合并） */
(function (global) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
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
    var status = $('heroStatus'), name = $('heroName'), time = $('heroTime'),
      place = $('heroPlace'), count = $('heroCount');

    if (!info.inTerm) {
      card.classList.add('empty');
      status.textContent = '假期中';
      name.textContent = '好好休息';
      time.textContent = '';
      place.textContent = '';
      count.textContent = '在设置里检查开学日期';
      renderHeroRail(null, nowMin);
      return;
    }
    if (!next.course) {
      card.classList.add('empty');
      status.textContent = '暂无课程';
      name.textContent = '今天没有课';
      time.textContent = '';
      place.textContent = '';
      count.textContent = '可在「课表」页添加课程';
      renderHeroRail(null, nowMin);
      return;
    }

    var c = next.course;
    var start = Engine.minToTime(c.startMin);
    var end = Engine.minToTime(c.endMin);
    time.textContent = start + '–' + end;
    place.textContent = c.location || '地点未填';
    name.textContent = Engine.displayName(c);

    if (next.status === 'ongoing') {
      card.classList.add('ongoing');
      status.textContent = '正在上课';
      count.textContent = '距离下课 ' + fmtDur(c.endMin - next.nowMin);
    } else if (next.status === 'upcoming') {
      if (c.startMin - next.nowMin <= 30) card.classList.add('soon');
      status.textContent = '下节课';
      count.textContent = '距离上课 ' + fmtDur(c.startMin - next.nowMin);
    } else {
      status.textContent = next.dayOffset === 1 ? '明天的课' : '接下来的课';
      count.textContent = start + ' 开始';
    }
    renderHeroRail(next, nowMin);
  }

  /* ---------- 页面切换 ---------- */
  function switchPage(name) {
    document.querySelectorAll('.page').forEach(function (p) { p.classList.toggle('active', p.id === 'page-' + name); });
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-page') === name); });
    if (name === 'schedule' && global.Timeline) Timeline.render();
    if (name === 'home') renderHome();
    try { window.scrollTo && window.scrollTo(0, 0); } catch (e) { /* 非浏览器环境忽略 */ }
  }

  /* ---------- 弹层通用 ---------- */
  function openSheet(title, html) {
    $('sheetTitle').textContent = title;
    $('sheetBody').innerHTML = html;
    $('sheetMask').classList.add('show');
  }
  function closeSheet() { $('sheetMask').classList.remove('show'); }

  /* ---------- 课程编辑 / 新增 ---------- */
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

    var html =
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

    var weeksVal = weeks;
    var colorVal = color;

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

    /* 课程名输入框本身即联想框：打字出候选，点选用候选，不点则保留自输文字 */
    var pool = Courses.poolFor(s.major);
    var suggest = $('fSuggest');
    var nameInput = $('fName');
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
      var patch = {
        name: name,
        day: Number($('fDay').value),
        startMin: sp, endMin: ep,
        location: $('fLocation').value.trim(),
        teacher: course ? course.teacher : '',
        weeks: weeksVal, color: colorVal
      };
      if (isNew) Store.addCourse(patch); else Store.updateCourse(course.id, patch);
      hideSuggest();
      closeSheet();
      if (global.Timeline) Timeline.clearDraft();
      renderHome();
      if (global.Timeline) Timeline.render();
      toast(isNew ? '已添加' : '已保存');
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

  /* ---------- 设置 ---------- */
  function openSettings() {
    var s = Store.load().settings;
    var majorOpts = Courses.MAJORS.map(function (m) {
      return '<option value="' + m.key + '"' + (m.key === s.major ? ' selected' : '') + '>' + m.label + '</option>';
    }).join('');
    var html =
      '<div class="group-title">学期设置</div>' +
      '<div class="setting-row">' +
        '<label>开学第一周周一<input type="date" id="setStart" value="' + esc(s.semesterStart) + '"></label>' +
        '<label>学期总周数<input type="number" id="setWeeks" min="1" max="60" value="' + s.totalWeeks + '"></label>' +
      '</div>' +
      '<div class="group-title">课表设置</div>' +
      '<div class="setting-row">' +
        '<label>每天显示星期数<select id="setDays"><option value="5"' + (s.days === 5 ? ' selected' : '') + '>周一至周五</option><option value="6"' + (s.days === 6 ? ' selected' : '') + '>周一至周六</option><option value="7"' + (s.days === 7 ? ' selected' : '') + '>周一至周日</option></select></label>' +
        '<label>时间范围<input type="time" id="setDayStart" value="' + Engine.minToTime(s.dayStart) + '"> 至 <input type="time" id="setDayEnd" value="' + Engine.minToTime(s.dayEnd) + '"></label>' +
        '<label>拖动吸附刻度<select id="setSnap"><option value="5"' + (s.snap === 5 ? ' selected' : '') + '>5分钟</option><option value="10"' + (s.snap === 10 ? ' selected' : '') + '>10分钟</option><option value="15"' + (s.snap === 15 ? ' selected' : '') + '>15分钟</option><option value="30"' + (s.snap === 30 ? ' selected' : '') + '>30分钟</option></select></label>' +
        '<label>新课默认时长（分钟）<input type="number" id="setDur" min="10" max="480" value="' + s.defaultDuration + '"></label>' +
        '<label>专业分类<select id="setMajor">' + majorOpts + '</select></label>' +
      '</div>' +
      '<button class="primary-btn" id="setSave">保存设置</button>' +
      '<div class="group-title">数据</div>' +
      '<button class="secondary-btn" id="setExport">导出课表 JSON</button>' +
      '<button class="secondary-btn" id="setImport">导入课表 JSON</button>' +
      '<button class="danger-btn" id="setClear">清空所有课程</button>' +
      '<p class="group-hint" style="margin-top:14px">' +
        '当前入口：' + (isStandalone() ? '主屏幕图标（独立存储）' : '浏览器') + '。所有数据只存本机，不上传服务器。' +
        (isIOS() && !isStandalone() ? '<b style="color:#b45309">你正在浏览器里，这里的课表不会出现在主屏幕图标中。</b> ' : '') +
        '换设备、清除浏览器数据或换入口都会丢失课表，建议定期用上方「导出课表 JSON」备份。' +
      '</p>';

    openSheet('设置', html);

    $('setSave').addEventListener('click', function () {
      var ds = Engine.timeToMin($('setDayStart').value);
      var de = Engine.timeToMin($('setDayEnd').value);
      if (ds == null || de == null || de <= ds) { toast('时间范围不正确'); return; }
      Store.update(function (d) {
        d.settings.semesterStart = $('setStart').value;
        d.settings.totalWeeks = Number($('setWeeks').value) || 20;
        d.settings.days = Number($('setDays').value);
        d.settings.dayStart = ds;
        d.settings.dayEnd = de;
        d.settings.snap = Number($('setSnap').value);
        d.settings.defaultDuration = Number($('setDur').value) || 90;
        d.settings.major = $('setMajor').value;
      });
      if (global.Timeline) Timeline.clearDraft();
      closeSheet();
      renderHome();
      if (global.Timeline) Timeline.render();
      toast('设置已保存');
    });

    $('setExport').addEventListener('click', function () {
      var text = JSON.stringify(Store.load(), null, 2);
      var blob = new Blob([text], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '下节课-课表.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      toast('已导出');
    });

    $('setImport').addEventListener('click', function () {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,application/json';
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

    $('setClear').addEventListener('click', function () {
      if (!confirm('确定清空所有课程？此操作不可撤销。')) return;
      Store.clearCourses();
      if (global.Timeline) Timeline.clearDraft();
      closeSheet(); renderHome();
      if (global.Timeline) Timeline.render();
      toast('已清空');
    });
  }

  /* ---------- 运行环境检测 ---------- */
  function isStandalone() {
    try {
      if (global.navigator && global.navigator.standalone === true) return true;
      if (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) { /* 老浏览器忽略 */ }
    return false;
  }
  function isIOS() {
    var ua = (global.navigator && global.navigator.userAgent) || '';
    return /iPad|iPhone|iPod/.test(ua) ||
      (ua.indexOf('Mac') >= 0 && global.navigator && global.navigator.maxTouchPoints > 1);
  }
  function layoutForWarn() {
    var warn = $('standaloneWarn');
    var main = $('main');
    if (!warn || !main) return;
    if (warn.hidden) { main.style.top = ''; return; }
    main.style.top = 'calc(var(--topbar-h) + ' + warn.offsetHeight + 'px)';
  }
  function checkStandaloneWarn() {
    var warn = $('standaloneWarn');
    if (!warn) return;
    warn.hidden = !(isIOS() && !isStandalone());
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

    var swClose = $('swClose');
    if (swClose) swClose.addEventListener('click', function () {
      $('standaloneWarn').hidden = true;
      layoutForWarn();
    });
    global.addEventListener && global.addEventListener('resize', layoutForWarn);

    if (global.Timeline) Timeline.bind();
  }

  function init() {
    bind();
    checkStandaloneWarn();
    renderHome();
    setInterval(renderHome, 30000);
  }

  global.App = {
    init: init,
    renderHome: renderHome,
    openCourseSheet: openCourseSheet,
    openSettings: openSettings,
    switchPage: switchPage,
    toast: toast
  };
})(window);

document.addEventListener('DOMContentLoaded', function () { window.App.init(); });
