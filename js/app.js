/* 主应用：两页（下节课 / 课表）+ 设置弹层 + 课程手动录入 */
(function (global) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var Store = global.Store, Engine = global.Engine;

  var WEEK_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  var MODE_LABEL = { all: '每周', odd: '单周', even: '双周' };

  var currentPage = 'home';
  var entryMode = 'all';     // 录入/显示模式：all | odd | even
  var scheduleDay = 1;       // 当前选中的星期

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  /* ---------- 弹层 ---------- */
  function openSheet(title, html, onReady) {
    $('sheetTitle').textContent = title;
    $('sheetBody').innerHTML = html;
    $('sheetMask').classList.add('show');
    $('sheet').classList.add('show');
    if (onReady) onReady($('sheetBody'));
  }
  function closeSheet() {
    $('sheetMask').classList.remove('show');
    $('sheet').classList.remove('show');
  }
  $('sheetClose').addEventListener('click', closeSheet);
  $('sheetMask').addEventListener('click', closeSheet);

  /* ---------- 页面切换 ---------- */
  function switchPage(name) {
    currentPage = name;
    document.querySelectorAll('.page').forEach(function (p) { p.classList.remove('active'); });
    $('page-' + name).classList.add('active');
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.page === name);
    });
    if (name === 'schedule') renderSchedule();
    if (window.scrollTo) window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () { switchPage(tab.dataset.page); });
  });
  $('btnGoSchedule').addEventListener('click', function () { switchPage('schedule'); });
  $('btnSettings').addEventListener('click', openSettingsSheet);

  /* ---------- 首页：下节课 ---------- */
  function renderHome() {
    var now = new Date();
    var data = Store.load();
    var info = Engine.getWeekInfo(now, data.settings);

    // 顶部两个醒目信息：单双周 + 星期几
    $('chipWeek').textContent = info.inSemester
      ? '第 ' + info.week + ' 周 · ' + (info.isOdd ? '单周' : '双周')
      : '假期中';
    $('chipWeek').classList.toggle('alt', !info.inSemester || !info.isOdd);
    $('chipDay').textContent = WEEK_NAMES[Engine.dayOfWeek(now)];

    var next = Engine.findNextCourse(now, data);
    var card = $('heroCard');
    card.classList.remove('idle', 'ongoing');

    if (next.status === 'holiday') {
      card.classList.add('idle');
      $('heroLabel').textContent = '假期中';
      $('heroTarget').textContent = '';
      $('heroName').textContent = '好好休息';
      $('heroPlace').textContent = '开学后就能看到下节课';
      $('heroTime').textContent = '—';
      $('heroPeriodNote').textContent = '';
      $('heroCount').textContent = '如需调整，去设置里改开学日期';
      $('heroProgress').style.width = '0%';
    } else if (next.status === 'none') {
      card.classList.add('idle');
      $('heroLabel').textContent = '暂无课程';
      $('heroTarget').textContent = '';
      $('heroName').textContent = '当前没有课';
      $('heroPlace').textContent = '去课表页添加课程吧';
      $('heroTime').textContent = '—';
      $('heroPeriodNote').textContent = '';
      $('heroCount').textContent = '';
      $('heroProgress').style.width = '0%';
    } else {
      var c = next.course;
      if (next.status === 'ongoing') {
        card.classList.add('ongoing');
        $('heroLabel').textContent = '正在上课';
      } else {
        $('heroLabel').textContent = next.isTomorrow ? '明天的下一节' : (next.dayOffset > 1 ? '接下来的课' : '下节课');
      }
      $('heroTarget').textContent = WEEK_NAMES[next.targetDay];
      $('heroName').textContent = c.name;
      $('heroPlace').textContent = c.location || '地点未填';
      $('heroTime').textContent = next.startLabel + '–' + next.endLabel;
      $('heroPeriodNote').textContent = Engine.periodNote(c.startPeriod, c.endPeriod);

      if (next.status === 'ongoing') {
        var remain = Math.max(0, Math.round((next.end - now) / 60000));
        $('heroCount').innerHTML = '距离下课还有 <b>' + remain + '</b> 分钟';
        $('heroProgress').style.width = Engine.formatProgress(now, next.start, next.end) + '%';
      } else {
        $('heroCount').innerHTML = '距离上课还有 <b>' + Engine.formatCountdown(next.start - now) + '</b>';
        $('heroProgress').style.width = '0%';
      }
    }
  }

  /* ---------- 课表页 ---------- */
  function renderSchedule() {
    var data = Store.load();
    var info = Engine.getWeekInfo(new Date(), data.settings);
    var weekNo = info.inSemester ? info.week : 1;
    $('scheduleTitle').textContent = '第 ' + weekNo + ' 周' + (info.inSemester ? '' : '（假期预览）');

    // 模式按钮状态
    document.querySelectorAll('.mode-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.mode === entryMode);
    });
    $('modeHint').textContent = entryMode === 'all'
      ? '全部课程总览。点 + 添加每周都上的课。'
      : MODE_LABEL[entryMode] + '课表：显示每周课和' + MODE_LABEL[entryMode] + '课。点 + 添加的课默认归入' + MODE_LABEL[entryMode] + '。';

    var tabsHtml = '';
    for (var d = 1; d <= 7; d++) {
      var today = Engine.dayOfWeek(new Date()) === d;
      tabsHtml += '<button class="day-tab' + (d === scheduleDay ? ' active' : '') + (today ? ' today' : '') + '" data-day="' + d + '">' +
        '<b>' + WEEK_NAMES[d] + '</b></button>';
    }
    $('dayTabs').innerHTML = tabsHtml;
    $('dayTabs').querySelectorAll('.day-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        scheduleDay = Number(btn.dataset.day);
        renderSchedule();
        var pager = $('dayPager');
        if (pager.scrollTo) pager.scrollTo({ left: (scheduleDay - 1) * pager.clientWidth, behavior: 'smooth' });
        else pager.scrollLeft = (scheduleDay - 1) * pager.clientWidth;
      });
    });

    // 课表页是"录入视图"：按模式过滤，不受真实周次影响
    // 每周=全部课程；单周=每周课+单周课；双周=每周课+双周课
    var pagerHtml = '';
    for (var day = 1; day <= 7; day++) {
      var list = data.courses.filter(function (c) {
        if (c.day !== day) return false;
        if (entryMode === 'all') return true;
        if (c.weeks === 'all') return true;
        if (c.weeks === entryMode) return true;
        // 指定周范围/列表：看该模式代表周是否命中
        var sampleWeek = entryMode === 'odd' ? 1 : 2;
        return Engine.weekMatches(c.weeks, sampleWeek);
      }).sort(function (a, b) { return a.startPeriod - b.startPeriod; });
      var body = '';
      if (!list.length) {
        body = '<div class="empty">暂无课程<br><small>点右下角 + 添加</small></div>';
      } else {
        list.forEach(function (c) {
          var t = Engine.periodText(data.settings.periods, c.startPeriod, c.endPeriod);
          var note = Engine.periodNote(c.startPeriod, c.endPeriod);
          var modeTag = c.weeks === 'all' ? '' : '<span class="mode-tag">' + Engine.weekLabel(c.weeks) + '</span>';
          body += '<div class="course-card" style="border-left-color:' + esc(c.color) + '" data-id="' + esc(c.id) + '">' +
            '<div class="cc-period"><b>' + esc(t) + '</b><small>' + esc(note) + '</small></div>' +
            '<div class="cc-body"><b>' + esc(c.name) + modeTag + '</b><small>' + esc(c.location || '地点未填') +
            (c.teacher ? ' · ' + esc(c.teacher) : '') + '</small></div>' +
            '<button class="cc-del" data-del="' + esc(c.id) + '">×</button>' +
          '</div>';
        });
      }
      pagerHtml += '<div class="day-col"><div class="day-label">' + WEEK_NAMES[day] +
        (day === scheduleDay ? ' · 当前' : '') + '</div>' + body + '</div>';
    }
    $('dayPager').innerHTML = pagerHtml;

    $('dayPager').querySelectorAll('.cc-del').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (confirm('删除这节课？')) { Store.removeCourse(btn.dataset.del); renderSchedule(); renderHome(); toast('已删除'); }
      });
    });
    $('dayPager').querySelectorAll('.course-card').forEach(function (card) {
      card.addEventListener('click', function () { openCourseSheet(card.dataset.id); });
    });

    var pager = $('dayPager');
    pager.onscroll = function () {
      var idx = Math.round(pager.scrollLeft / pager.clientWidth) + 1;
      if (idx !== scheduleDay && idx >= 1 && idx <= 7) {
        scheduleDay = idx;
        $('dayTabs').querySelectorAll('.day-tab').forEach(function (b, i) {
          b.classList.toggle('active', i + 1 === idx);
        });
      }
    };
    setTimeout(function () { pager.scrollLeft = (scheduleDay - 1) * pager.clientWidth; }, 0);
  }

  // 模式切换：既是显示过滤，也是新增课程的默认周次类型
  $('modeSwitch').addEventListener('click', function (e) {
    var btn = e.target.closest('.mode-btn');
    if (!btn) return;
    entryMode = btn.dataset.mode;
    renderSchedule();
  });

  /* ---------- 课程录入 / 编辑 ---------- */
  function openCourseSheet(id) {
    var data = Store.load();
    var c = id ? data.courses.find(function (x) { return x.id === id; }) : null;
    var isNew = !c;
    var defaultWeeks = entryMode === 'all' ? 'all' : entryMode;
    c = c || { name: '', location: '', teacher: '', day: scheduleDay, startPeriod: 1, endPeriod: 2, weeks: defaultWeeks, color: Store.COLORS[0] };

    var periodOpts = '';
    for (var i = 1; i <= data.settings.periods.length; i++) {
      periodOpts += '<option value="' + i + '"' + (i === c.startPeriod ? ' selected' : '') + '>' + esc(Engine.periodOption(data.settings.periods, i)) + '</option>';
    }
    var endOpts = '';
    for (var j = 1; j <= data.settings.periods.length; j++) {
      endOpts += '<option value="' + j + '"' + (j === c.endPeriod ? ' selected' : '') + '>' + esc(Engine.periodOption(data.settings.periods, j)) + '</option>';
    }
    var dayOpts = '';
    for (var d = 1; d <= 7; d++) {
      dayOpts += '<option value="' + d + '"' + (d === c.day ? ' selected' : '') + '>' + WEEK_NAMES[d] + '</option>';
    }
    var weeksOpts = [['all', '每周'], ['odd', '单周'], ['even', '双周']].map(function (o) {
      return '<button type="button" class="chip' + (c.weeks === o[0] ? ' active' : '') + '" data-weeks="' + o[0] + '">' + o[1] + '</button>';
    }).join('');
    var colorDots = Store.COLORS.map(function (col) {
      return '<button type="button" class="color-dot' + (col === c.color ? ' active' : '') + '" data-color="' + col + '" style="background:' + col + '"></button>';
    }).join('');

    var html =
      '<div class="form-row"><label>课程名称</label><input id="fName" value="' + esc(c.name) + '" placeholder="如：高等数学"></div>' +
      '<div class="form-grid">' +
        '<div class="form-row"><label>星期</label><select id="fDay">' + dayOpts + '</select></div>' +
        '<div class="form-row"><label>周次类型</label><select id="fWeeksMode"><option value="simple">单双周 / 每周</option><option value="range">指定周范围</option></select></div>' +
      '</div>' +
      '<div class="form-row" id="rangeRow" style="display:none"><label>周范围（如 1 到 16）</label><div class="form-grid"><input id="fFrom" type="number" min="1" max="30" placeholder="1"><input id="fTo" type="number" min="1" max="30" placeholder="16"></div></div>' +
      '<div class="form-grid">' +
        '<div class="form-row"><label>开始时间</label><select id="fStart">' + periodOpts + '</select></div>' +
        '<div class="form-row"><label>结束时间</label><select id="fEnd">' + endOpts + '</select></div>' +
      '</div>' +
      '<div class="form-row"><label>上课地点</label><input id="fLocation" value="' + esc(c.location) + '" placeholder="如：明理楼 B205"></div>' +
      '<div class="form-row"><label>老师（可选）</label><input id="fTeacher" value="' + esc(c.teacher) + '" placeholder="老师姓名"></div>' +
      '<div class="form-row"><label>周次</label><div class="chip-row">' + weeksOpts + '</div></div>' +
      '<div class="form-row"><label>颜色</label><div class="color-row">' + colorDots + '</div></div>' +
      '<button class="primary-btn" id="fSave">保存</button>' +
      (isNew ? '' : '<div class="danger-text" id="fDelete">删除这节课</div>');

    openSheet(isNew ? '添加课程' : '编辑课程', html, function (body) {
      var weeksVal = c.weeks;
      var colorVal = c.color;
      var isRange = typeof c.weeks === 'object' && c.weeks.from != null;

      body.querySelector('#fWeeksMode').value = isRange ? 'range' : 'simple';
      if (isRange) {
        body.querySelector('#rangeRow').style.display = 'block';
        body.querySelector('#fFrom').value = c.weeks.from;
        body.querySelector('#fTo').value = c.weeks.to;
        body.querySelectorAll('.chip').forEach(function (b) { b.classList.remove('active'); });
      }
      body.querySelector('#fWeeksMode').addEventListener('change', function (e) {
        body.querySelector('#rangeRow').style.display = e.target.value === 'range' ? 'block' : 'none';
      });
      body.querySelectorAll('.chip').forEach(function (b) {
        b.addEventListener('click', function () {
          weeksVal = b.dataset.weeks;
          body.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
        });
      });
      body.querySelectorAll('.color-dot').forEach(function (b) {
        b.addEventListener('click', function () {
          colorVal = b.dataset.color;
          body.querySelectorAll('.color-dot').forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
        });
      });

      body.querySelector('#fSave').addEventListener('click', function () {
        var name = body.querySelector('#fName').value.trim();
        if (!name) { toast('请填写课程名称'); return; }
        var sp = Number(body.querySelector('#fStart').value);
        var ep = Number(body.querySelector('#fEnd').value);
        if (ep < sp) { toast('结束时间不能早于开始时间'); return; }
        var mode = body.querySelector('#fWeeksMode').value;
        var weeks = mode === 'range'
          ? { from: Number(body.querySelector('#fFrom').value) || 1, to: Number(body.querySelector('#fTo').value) || 20 }
          : weeksVal;
        var patch = {
          name: name,
          day: Number(body.querySelector('#fDay').value),
          startPeriod: sp, endPeriod: ep,
          location: body.querySelector('#fLocation').value.trim(),
          teacher: body.querySelector('#fTeacher').value.trim(),
          weeks: weeks, color: colorVal
        };
        if (isNew) Store.addCourse(patch); else Store.updateCourse(id, patch);
        closeSheet(); renderSchedule(); renderHome(); toast(isNew ? '已添加' : '已保存');
      });

      var del = body.querySelector('#fDelete');
      if (del) del.addEventListener('click', function () {
        if (confirm('确定删除这节课？')) {
          Store.removeCourse(id); closeSheet(); renderSchedule(); renderHome(); toast('已删除');
        }
      });
    });
  }
  $('btnAddCourse').addEventListener('click', function () { openCourseSheet(null); });

  /* ---------- 设置弹层 ---------- */
  function openSettingsSheet() {
    var s = Store.load().settings;
    var html =
      '<div class="settings-group">' +
        '<div class="group-title">学期设置</div>' +
        '<div class="setting-row"><div><b>开学第一周周一</b><small>用于计算周次和单双周</small></div><input type="date" id="setSemesterStart" value="' + esc(s.semesterStart || '') + '"></div>' +
        '<div class="setting-row"><div><b>学期总周数</b><small>超过后首页显示假期</small></div><input type="number" id="setTotalWeeks" min="1" max="30" value="' + esc(s.totalWeeks) + '"></div>' +
      '</div>' +
      '<div class="settings-group">' +
        '<div class="group-title">节次时间</div>' +
        '<div class="setting-row"><div><b>每节课的起止时间</b><small>默认 11 节，按学校作息改</small></div><button class="text-btn" id="btnEditPeriods">编辑</button></div>' +
      '</div>' +
      '<div class="settings-group">' +
        '<div class="group-title">数据</div>' +
        '<button class="wide-btn" id="btnExport">导出课表 JSON</button>' +
        '<button class="wide-btn danger" id="btnReset">清空所有数据</button>' +
        '<p class="group-hint">所有数据只保存在你的手机本地，不上传服务器。</p>' +
      '</div>';

    openSheet('设置', html, function (body) {
      body.querySelector('#setSemesterStart').addEventListener('change', function (e) {
        Store.update(function (d) { d.settings.semesterStart = e.target.value; });
        renderHome(); toast('开学日期已更新');
      });
      body.querySelector('#setTotalWeeks').addEventListener('change', function (e) {
        Store.update(function (d) { d.settings.totalWeeks = Math.max(1, Number(e.target.value) || 20); });
        renderHome(); toast('已保存');
      });
      body.querySelector('#btnEditPeriods').addEventListener('click', openPeriodsSheet);
      body.querySelector('#btnExport').addEventListener('click', function () {
        var text = JSON.stringify(Store.load(), null, 2);
        var blob = new Blob([text], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '下节课-课表-' + Engine.fmtDate(new Date()) + '.json';
        a.click();
        URL.revokeObjectURL(a.href);
        toast('已导出');
      });
      body.querySelector('#btnReset').addEventListener('click', function () {
        if (!confirm('确定清空所有课程和设置？此操作不可恢复。')) return;
        Store.resetAll(); closeSheet(); renderHome(); toast('已清空');
      });
    });
  }

  function openPeriodsSheet() {
    var periods = Store.load().settings.periods.slice();
    function render() {
      var html = '<p class="group-hint">按学校作息修改每节课的起止时间，时间为主，节次只是小标注。</p>';
      periods.forEach(function (p, i) {
        html += '<div class="form-row"><label>第 ' + (i + 1) + ' 节</label>' +
          '<div class="form-grid">' +
            '<input type="time" data-p="' + i + '" data-k="start" value="' + esc(p.start) + '">' +
            '<input type="time" data-p="' + i + '" data-k="end" value="' + esc(p.end) + '">' +
          '</div></div>';
      });
      html += '<button class="secondary-btn" id="btnAddPeriod">＋ 增加一节</button>' +
              (periods.length > 1 ? '<button class="secondary-btn" id="btnRemovePeriod">－ 删除最后一节</button>' : '') +
              '<button class="primary-btn" id="btnSavePeriods">保存</button>';
      openSheet('节次时间', html, function (body) {
        body.querySelectorAll('[data-p]').forEach(function (inp) {
          inp.addEventListener('change', function () {
            periods[Number(inp.dataset.p)][inp.dataset.k] = inp.value;
          });
        });
        body.querySelector('#btnAddPeriod').addEventListener('click', function () {
          periods.push({ start: '22:00', end: '22:45' }); render();
        });
        var rm = body.querySelector('#btnRemovePeriod');
        if (rm) rm.addEventListener('click', function () { periods.pop(); render(); });
        body.querySelector('#btnSavePeriods').addEventListener('click', function () {
          var bad = periods.some(function (p) { return !p.start || !p.end || p.end <= p.start; });
          if (bad) { toast('时间格式或先后顺序有误'); return; }
          Store.update(function (d) { d.settings.periods = periods; });
          closeSheet(); renderHome(); toast('节次时间已保存');
        });
      });
    }
    render();
  }

  /* ---------- 启动 ---------- */
  function init() {
    switchPage('home');
    renderHome();
    setInterval(renderHome, 30000);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('SW 注册失败', e); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
