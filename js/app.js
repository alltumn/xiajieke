/* 主应用：渲染、交互、弹层 */
(function (global) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var Store = global.Store, Engine = global.Engine, Recognize = global.Recognize, Notifier = global.Notifier;

  var WEEK_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  var currentPage = 'home';
  var scheduleWeek = null;   // 课表页显示的周次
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
    if (name === 'settings') fillSettings();
    if (window.scrollTo) window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () { switchPage(tab.dataset.page); });
  });
  $('btnSettings').addEventListener('click', function () { switchPage('settings'); });
  $('btnGoSchedule').addEventListener('click', function () { switchPage('schedule'); });

  /* ---------- 首页渲染 ---------- */
  function renderHome() {
    var now = new Date();
    var data = Store.load();
    var info = Engine.getWeekInfo(now, data.settings);

    $('weekBadge').textContent = info.inSemester ? ('第' + info.week + '周 · ' + (info.isOdd ? '单' : '双')) : '假期';
    $('dateLine').textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + WEEK_NAMES[Engine.dayOfWeek(now)] +
      (info.inSemester ? ' · 第 ' + info.week + ' 周（' + (info.isOdd ? '单周' : '双周') + '）' : ' · 假期中');

    var next = Engine.findNextCourse(now, data);
    var card = $('heroCard');
    card.classList.remove('idle', 'ongoing');

    if (next.status === 'holiday') {
      card.classList.add('idle');
      $('heroLabel').textContent = '假期中';
      $('heroWeek').textContent = '';
      $('heroName').textContent = '好好休息';
      $('heroPlace').textContent = '开学后可查看课表';
      $('heroTime').textContent = '—';
      $('heroPeriodNote').textContent = '';
      $('heroCount').textContent = '记得在设置里检查开学日期';
      $('heroProgress').style.width = '0%';
    } else if (next.status === 'none') {
      card.classList.add('idle');
      $('heroLabel').textContent = '暂无课程';
      $('heroWeek').textContent = Engine.describeWeek(info.week, info.isOdd);
      $('heroName').textContent = '本学期课已上完';
      $('heroPlace').textContent = '';
      $('heroTime').textContent = '—';
      $('heroPeriodNote').textContent = '';
      $('heroCount').textContent = '可在课表页添加课程';
      $('heroProgress').style.width = '0%';
    } else {
      var c = next.course;
      if (next.status === 'ongoing') {
        card.classList.add('ongoing');
        $('heroLabel').textContent = '正在上课';
      } else {
        $('heroLabel').textContent = next.isTomorrow ? '明天的下一节' : (next.dayOffset > 1 ? '接下来的课' : '下节课');
      }
      $('heroWeek').textContent = Engine.describeWeek(next.weekNo, next.weekNo % 2 === 1) + ' · ' + WEEK_NAMES[next.targetDay];
      $('heroName').textContent = c.name;
      $('heroPlace').textContent = c.location || '地点未填';
      $('heroTime').textContent = next.startLabel + '–' + next.endLabel;
      $('heroPeriodNote').textContent = Engine.periodNote(c.startPeriod, c.endPeriod);

      if (next.status === 'ongoing') {
        var remain = Math.max(0, Math.round((next.end - now) / 60000));
        $('heroCount').innerHTML = '距离下课还有 <b>' + remain + '</b> 分钟';
        $('heroProgress').style.width = Engine.formatProgress(now, next.start, next.end) + '%';
      } else {
        $('heroCount').innerHTML = '距离上课还有 <b>' + Engine.formatCountdown(next.start - now).replace(' ', ' ') + '</b>';
        $('heroProgress').style.width = '0%';
      }
    }

    renderTodayList(now, data);
  }

  function renderTodayList(now, data) {
    var list = Engine.todayCourses(now, data);
    var html = '';
    if (!list.length) {
      html = '<div class="empty">今天没有课，享受自由时间 ✦</div>';
    } else {
      list.forEach(function (item) {
        var c = item.course;
        var state = now < item.start ? 'upcoming' : (now >= item.start && now < item.end ? 'now' : 'past');
        var flag = state === 'now' ? '进行中' : (state === 'past' ? '已结束' : Engine.weekLabel(c.weeks));
        html += '<div class="today-item ' + (state === 'now' ? 'now' : (state === 'past' ? 'past' : '')) + '">' +
          '<div class="ti-time">' + item.startLabel + '<br>' + item.endLabel + '</div>' +
          '<div class="ti-main"><b>' + esc(c.name) + '</b><small>' + esc(c.location || '地点未填') +
          (c.teacher ? ' · ' + esc(c.teacher) : '') + '</small></div>' +
          '<span class="ti-flag">' + flag + '</span>' +
        '</div>';
      });
    }
    $('todayList').innerHTML = html;
  }

  /* ---------- 课表页渲染 ---------- */
  function renderSchedule() {
    var data = Store.load();
    var nowInfo = Engine.getWeekInfo(new Date(), data.settings);
    var total = nowInfo.totalWeeks;
    if (scheduleWeek == null) scheduleWeek = nowInfo.inSemester ? nowInfo.week : 1;
    scheduleWeek = Math.max(1, Math.min(total, scheduleWeek));
    var isOdd = scheduleWeek % 2 === 1;

    $('scheduleTitle').textContent = '第 ' + scheduleWeek + ' 周 · ' + (isOdd ? '单周' : '双周');

    // 星期标签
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
        pager.scrollTo({ left: (scheduleDay - 1) * pager.clientWidth, behavior: 'smooth' });
      });
    });

    // 每一天的列
    var pagerHtml = '';
    for (var day = 1; day <= 7; day++) {
      var list = Engine.coursesOnDay(day, scheduleWeek, data.courses);
      var body = '';
      if (!list.length) {
        body = '<div class="empty">没有课</div>';
      } else {
        list.forEach(function (c) {
          var t = Engine.periodText(data.settings.periods, c.startPeriod, c.endPeriod);
          var note = Engine.periodNote(c.startPeriod, c.endPeriod);
          body += '<div class="course-card" style="border-left-color:' + esc(c.color) + '" data-id="' + esc(c.id) + '">' +
            '<div class="cc-period"><b>' + esc(t) + '</b><small>' + esc(note) + '</small></div>' +
            '<div class="cc-body"><b>' + esc(c.name) + '</b><small>' + esc(c.location || '地点未填') +
            (c.teacher ? ' · ' + esc(c.teacher) : '') + ' · ' + Engine.weekLabel(c.weeks) + '</small></div>' +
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
        var id = btn.dataset.del;
        if (confirm('删除这节课？')) { Store.removeCourse(id); renderSchedule(); renderHome(); toast('已删除'); }
      });
    });
    $('dayPager').querySelectorAll('.course-card').forEach(function (card) {
      card.addEventListener('click', function () { openCourseSheet(card.dataset.id); });
    });

    // 滑动同步标签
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
    // 初次定位
    setTimeout(function () { pager.scrollLeft = (scheduleDay - 1) * pager.clientWidth; }, 0);
  }

  $('btnPrevWeek').addEventListener('click', function () { scheduleWeek--; renderSchedule(); });
  $('btnNextWeek').addEventListener('click', function () { scheduleWeek++; renderSchedule(); });
  $('btnThisWeek').addEventListener('click', function () {
    var info = Engine.getWeekInfo(new Date(), Store.load().settings);
    scheduleWeek = info.inSemester ? info.week : 1;
    scheduleDay = Engine.dayOfWeek(new Date());
    renderSchedule();
  });

  /* ---------- 课程编辑 ---------- */
  function openCourseSheet(id) {
    var data = Store.load();
    var c = id ? data.courses.find(function (x) { return x.id === id; }) : null;
    var isNew = !c;
    c = c || { name: '', location: '', teacher: '', day: 1, startPeriod: 1, endPeriod: 2, weeks: 'all', color: Store.COLORS[0] };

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
        if (ep < sp) { toast('结束节次不能早于开始节次'); return; }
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
  $('btnEditToday').addEventListener('click', function () { switchPage('schedule'); });

  /* ---------- 节次时间编辑 ---------- */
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
          closeSheet(); renderHome(); renderSchedule(); toast('节次时间已保存');
        });
      });
    }
    render();
  }

  /* ---------- 拍照识别 ---------- */
  $('btnScan').addEventListener('click', function () {
    var html =
      '<p class="group-hint">拍下课表或选择图片，自动识别课程。识别后可逐条修改再导入。</p>' +
      '<label class="scan-area" for="scanFile"><b>＋ 拍照 / 选择图片</b><br><span id="scanTip">支持课程表照片、截图</span></label>' +
      '<input type="file" id="scanFile" accept="image/*" capture="environment">' +
      '<div id="scanPreview"></div>' +
      '<div id="scanResult"></div>' +
      '<button class="secondary-btn" id="btnDemo">没有配置 API？用演示数据体验</button>';

    openSheet('拍照识别课表', html, function (body) {
      var fileInput = body.querySelector('#scanFile');
      var resultBox = body.querySelector('#scanResult');
      var previewBox = body.querySelector('#scanPreview');

      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        resultBox.innerHTML = '';
        var reader = new FileReader();
        reader.onload = function () {
          previewBox.innerHTML = '<img class="scan-preview" src="' + reader.result + '">';
        };
        reader.readAsDataURL(file);
        var settings = Store.load().settings;
        if (!settings.apiUrl || !settings.apiKey) {
          resultBox.innerHTML = '<p class="group-hint">未配置 API，请在设置里填写，或点下方按钮用演示数据体验。</p>';
          return;
        }
        resultBox.innerHTML = '<p class="group-hint">正在识别中，请稍候…</p>';
        Recognize.recognize(file, settings).then(function (courses) {
          showScanResult(courses, resultBox);
        }).catch(function (err) {
          resultBox.innerHTML = '<p class="group-hint">识别失败：' + esc(err.message) + '<br>可手动添加课程。</p>';
        });
      });

      body.querySelector('#btnDemo').addEventListener('click', function () {
        showScanResult(Recognize.demoCourses(), resultBox);
      });
    });
  });

  function showScanResult(courses, box) {
    if (!courses.length) {
      box.innerHTML = '<p class="group-hint">没有识别到课程，请换一张更清晰的课表照片。</p>';
      return;
    }
    var periods = Store.load().settings.periods;
    function timeSelect(field, selected) {
      var opts = '';
      for (var n = 1; n <= periods.length; n++) {
        opts += '<option value="' + n + '"' + (n === selected ? ' selected' : '') + '>' + esc(Engine.periodOption(periods, n)) + '</option>';
      }
      return '<select data-f="' + field + '">' + opts + '</select>';
    }
    var html = '<div class="section-title"><span>识别结果（可直接修改）</span></div>';
    courses.forEach(function (c, i) {
      html += '<div class="result-item" data-i="' + i + '">' +
        '<b>' + esc(c.name) + '</b>' +
        '<div class="ri-grid">' +
          '<label>星期 <select data-f="day">' +
            [1,2,3,4,5,6,7].map(function (d) { return '<option value="' + d + '"' + (d === c.day ? ' selected' : '') + '>' + WEEK_NAMES[d] + '</option>'; }).join('') +
          '</select></label>' +
          '<label>地点 <input data-f="location" value="' + esc(c.location) + '"></label>' +
          '<label>开始时间 ' + timeSelect('startPeriod', c.startPeriod) + '</label>' +
          '<label>结束时间 ' + timeSelect('endPeriod', c.endPeriod) + '</label>' +
        '</div></div>';
    });
    html += '<button class="primary-btn" id="btnImportScan">导入这 ' + courses.length + ' 节课</button>';
    html += '<button class="secondary-btn" id="btnReplaceScan">清空现有课表并导入</button>';
    box.innerHTML = html;

    box.querySelector('#btnImportScan').addEventListener('click', function () {
      var out = collectScanResult(box, courses);
      out.forEach(function (c) { Store.addCourse(c); });
      closeSheet(); renderHome(); renderSchedule(); toast('已导入 ' + out.length + ' 节课');
    });
    box.querySelector('#btnReplaceScan').addEventListener('click', function () {
      if (!confirm('这会清空现有课表，确定吗？')) return;
      var out = collectScanResult(box, courses);
      Store.clearCourses();
      out.forEach(function (c) { Store.addCourse(c); });
      closeSheet(); renderHome(); renderSchedule(); toast('已替换为 ' + out.length + ' 节课');
    });
  }

  function collectScanResult(box, courses) {
    return Array.prototype.map.call(box.querySelectorAll('.result-item'), function (item, i) {
      var c = Object.assign({}, courses[i]);
      item.querySelectorAll('[data-f]').forEach(function (input) {
        var f = input.dataset.f;
        c[f] = (f === 'day' || f === 'startPeriod' || f === 'endPeriod') ? Number(input.value) : input.value;
      });
      c.id = Store.newId();
      return c;
    });
  }

  /* ---------- 设置页 ---------- */
  function fillSettings() {
    var s = Store.load().settings;
    $('setSemesterStart').value = s.semesterStart || '';
    $('setTotalWeeks').value = s.totalWeeks;
    $('setReminder').value = String(s.reminderMinutes);
    $('setApiUrl').value = s.apiUrl || '';
    $('setApiKey').value = s.apiKey || '';
    $('setApiModel').value = s.apiModel || '';
  }

  function bindSettings() {
    $('setSemesterStart').addEventListener('change', function (e) {
      Store.update(function (d) { d.settings.semesterStart = e.target.value; });
      scheduleWeek = null; renderHome(); toast('学期起始已更新');
    });
    $('setTotalWeeks').addEventListener('change', function (e) {
      Store.update(function (d) { d.settings.totalWeeks = Math.max(1, Number(e.target.value) || 20); });
      renderHome(); toast('已保存');
    });
    $('setReminder').addEventListener('change', function (e) {
      Store.update(function (d) { d.settings.reminderMinutes = Number(e.target.value); });
      if (Number(e.target.value) > 0) {
        Notifier.requestPermission().then(function (p) {
          toast(p === 'granted' ? '通知已开启' : '通知未授权，请在浏览器设置中开启');
        });
      }
      toast('已保存');
    });
    $('btnEditPeriods').addEventListener('click', openPeriodsSheet);
    $('btnFillQwen').addEventListener('click', function () {
      $('setApiUrl').value = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
      $('setApiModel').value = 'qwen-vl-max-latest';
      ['setApiUrl', 'setApiKey', 'setApiModel'].forEach(function (id) { $(id).dispatchEvent(new Event('change')); });
      toast('地址已填入，再粘贴你的 DashScope Key 即可');
    });
    ['setApiUrl', 'setApiKey', 'setApiModel'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        Store.update(function (d) {
          d.settings.apiUrl = $('setApiUrl').value.trim();
          d.settings.apiKey = $('setApiKey').value.trim();
          d.settings.apiModel = $('setApiModel').value.trim();
        });
        toast('API 配置已保存');
      });
    });
    $('btnNotifyTest').addEventListener('click', function () {
      Notifier.requestPermission().then(function (p) {
        if (p === 'granted') {
          Notifier.test() ? toast('测试通知已发送') : toast('当前浏览器不支持后台通知');
        } else {
          toast('通知权限未授予');
        }
      });
    });
    $('btnExport').addEventListener('click', function () {
      var text = JSON.stringify(Store.load(), null, 2);
      var blob = new Blob([text], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '下节课-课表-' + Engine.fmtDate(new Date()) + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
      toast('已导出');
    });
    $('btnReset').addEventListener('click', function () {
      if (!confirm('确定清空所有课程和设置？此操作不可恢复。')) return;
      Store.resetAll(); scheduleWeek = null; fillSettings(); renderHome(); toast('已清空');
    });
  }

  /* ---------- 启动 ---------- */
  function tick() { renderHome(); }
  function init() {
    switchPage('home');
    renderHome();
    bindSettings();
    setInterval(tick, 30000);

    // 通知循环
    Notifier.startLoop();

    // 跨天自动刷新课表周
    setInterval(function () {
      var info = Engine.getWeekInfo(new Date(), Store.load().settings);
      if (currentPage === 'schedule' && info.week !== scheduleWeek) renderSchedule();
    }, 60000);

    // 注册 Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('SW 注册失败', e); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
