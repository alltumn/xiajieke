/* 时间轴编辑器：单轴编辑、竖滑、三角标拖拽、周视图 */
(function (global) {
  'use strict';

  var PX_PER_MIN = 1.2; // 72px/小时，5分钟=6px
  var state = { day: 1, view: 'edit', editing: null };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function tint(hex, alpha) {
    var h = String(hex || '#5b6cff').replace('#', '');
    if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
    var r = parseInt(h.slice(0,2),16), g = parseInt(h.slice(2,4),16), b = parseInt(h.slice(4,6),16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function blockClass(c) {
    if (c.weeks === 'odd') return 'odd';
    if (c.weeks === 'even') return 'even';
    return '';
  }

  function blockStyle(c, settings) {
    var top = Engine.minToY(c.startMin, settings.dayStart, PX_PER_MIN);
    var height = Math.max(20, (c.endMin - c.startMin) * PX_PER_MIN);
    return 'top:' + top + 'px;height:' + height + 'px;border-left-color:' + esc(c.color) + ';--tint:' + esc(c.color) + ';';
  }

  function buildHourLines(container, settings, cls) {
    var html = '';
    for (var m = settings.dayStart; m <= settings.dayEnd; m += 60) {
      var y = Engine.minToY(m, settings.dayStart, PX_PER_MIN);
      html += '<div class="' + cls + '" style="height:72px"></div>';
    }
    container.insertAdjacentHTML('afterbegin', html);
    // 时间标签
    var labels = '';
    for (var mm = settings.dayStart; mm <= settings.dayEnd; mm += 60) {
      var yy = Engine.minToY(mm, settings.dayStart, PX_PER_MIN);
      labels += '<div class="' + (cls === 'tl-hour' ? 'tl-hour-label' : 'wt') + '" style="top:' + yy + 'px">' + Engine.minToTime(mm) + '</div>';
    }
    var labelBox = document.createElement('div');
    labelBox.style.cssText = 'position:absolute;left:0;top:0;right:0;height:100%;pointer-events:none';
    labelBox.innerHTML = labels;
    container.appendChild(labelBox);
  }

  function renderTimeline() {
    var data = Store.load();
    var s = data.settings;
    var tl = $('timeline');
    if (!tl) return;
    tl.innerHTML = '';
    tl.style.height = ((s.dayEnd - s.dayStart) / 60 * 72 + 60) + 'px';

    buildHourLines(tl, s, 'tl-hour');

    var list = Engine.coursesOnDay(state.day, data.courses); // 同表显示：不过滤周次
    list.forEach(function (c) {
      var el = document.createElement('div');
      el.className = 'tl-block ' + blockClass(c);
      el.setAttribute('data-id', c.id);
      el.style.cssText = blockStyle(c, s);
      el.innerHTML =
        '<div class="tl-handle top" data-h="start"></div>' +
        '<div class="tb-name">' + esc(Engine.displayName(c)) + '</div>' +
        '<div class="tb-meta">' + Engine.minToTime(c.startMin) + '–' + Engine.minToTime(c.endMin) +
        (c.location ? ' · ' + esc(c.location) : '') + '</div>' +
        '<div class="tl-handle bottom" data-h="end"></div>';
      tl.appendChild(el);
    });

    var add = document.createElement('div');
    add.className = 'tl-add';
    add.style.cssText = 'top:' + (Engine.minToY(540, s.dayStart, PX_PER_MIN)) + 'px;display:none';
    add.textContent = '+ 添加课程';
    tl.appendChild(add);

    bindTimelineEvents(tl, s);
    renderDayTabs();
  }

  function renderDayTabs() {
    var data = Store.load();
    var today = Engine.dayOfWeek(new Date());
    var tabs = $('dayTabs');
    if (!tabs) return;
    var html = '';
    for (var d = 1; d <= data.settings.days; d++) {
      html += '<button class="day-tab' + (d === state.day ? ' active' : '') + (d === today ? ' today' : '') +
        '" data-day="' + d + '">' + Engine.WEEK_NAMES[d] + '</button>';
    }
    tabs.innerHTML = html;
  }

  function bindTimelineEvents(tl, s) {
    // 双击空白新增
    tl.addEventListener('dblclick', function (e) {
      if (e.target.closest('.tl-block') || e.target.closest('.tl-add')) return;
      var rect = tl.getBoundingClientRect();
      var y = e.clientY - rect.top;
      var min = Engine.snapMin(Engine.yToMin(y, s.dayStart, PX_PER_MIN, 1), s.snap);
      min = Math.min(s.dayEnd - 10, Math.max(s.dayStart, min));
      if (global.App) App.openCourseSheet(null, state.day, min);
    });

    // 点击课程块编辑 / 三角标拖拽
    tl.querySelectorAll('.tl-block').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target.classList.contains('tl-handle')) return;
        var id = el.getAttribute('data-id');
        var c = Store.load().courses.find(function (x) { return x.id === id; });
        if (c && global.App) App.openCourseSheet(c, state.day, c.startMin);
      });

      el.querySelectorAll('.tl-handle').forEach(function (h) {
        h.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          e.stopPropagation();
          var id = el.getAttribute('data-id');
          var which = h.getAttribute('data-h');
          var c = Store.load().courses.find(function (x) { return x.id === id; });
          if (!c) return;
          h.setPointerCapture(e.pointerId);
          var startY = e.clientY;
          var orig = which === 'start' ? c.startMin : c.endMin;

          function move(ev) {
            var dy = ev.clientY - startY;
            var delta = Math.round(dy / PX_PER_MIN / s.snap) * s.snap;
            var val = orig + delta;
            if (which === 'start') {
              val = Math.min(c.endMin - 15, Math.max(s.dayStart, val));
              Store.updateCourse(id, { startMin: val });
            } else {
              val = Math.max(c.startMin + 15, Math.min(s.dayEnd, val));
              Store.updateCourse(id, { endMin: val });
            }
            var fresh = Store.load().courses.find(function (x) { return x.id === id; });
            if (fresh) el.style.cssText = blockStyle(fresh, s);
            var meta = el.querySelector('.tb-meta');
            if (meta && fresh) {
              meta.textContent = Engine.minToTime(fresh.startMin) + '–' + Engine.minToTime(fresh.endMin) +
                (fresh.location ? ' · ' + fresh.location : '');
            }
          }
          function up(ev) {
            h.removeEventListener('pointermove', move);
            h.removeEventListener('pointerup', up);
            h.removeEventListener('pointercancel', up);
            if (global.App) App.renderHome();
          }
          h.addEventListener('pointermove', move);
          h.addEventListener('pointerup', up);
          h.addEventListener('pointercancel', up);
        });
      });
    });
  }

  function renderWeekView() {
    var data = Store.load();
    var s = data.settings;
    var grid = $('weekGrid');
    if (!grid) return;
    grid.innerHTML = '';
    grid.style.height = ((s.dayEnd - s.dayStart) / 60 * 72 + 36) + 'px';

    var timeCol = document.createElement('div');
    timeCol.className = 'week-time-col';
    var tHtml = '';
    for (var m = s.dayStart; m <= s.dayEnd; m += 60) {
      var y = Engine.minToY(m, s.dayStart, PX_PER_MIN) + 36;
      tHtml += '<div class="wt" style="top:' + y + 'px">' + Engine.minToTime(m) + '</div>';
    }
    timeCol.innerHTML = tHtml;
    grid.appendChild(timeCol);

    var today = Engine.dayOfWeek(new Date());
    for (var d = 1; d <= s.days; d++) {
      var col = document.createElement('div');
      col.className = 'week-day-col';
      var head = '<div class="week-day-head' + (d === today ? ' today' : '') + '">' + Engine.WEEK_NAMES[d] + '</div>';
      var lines = '';
      for (var mm = s.dayStart; mm <= s.dayEnd; mm += 60) {
        lines += '<div class="wk-hour"></div>';
      }
      col.innerHTML = head + lines;
      var list = Engine.coursesOnDay(d, data.courses); // 同表显示
      list.forEach(function (c) {
        var b = document.createElement('div');
        b.className = 'wk-block ' + blockClass(c);
        b.style.cssText = 'top:' + (36 + Engine.minToY(c.startMin, s.dayStart, PX_PER_MIN)) + 'px;height:' +
          Math.max(18, (c.endMin - c.startMin) * PX_PER_MIN) + 'px;border-left-color:' + esc(c.color) +
          ';--tint:' + esc(c.color) + ';background-color:' + (blockClass(c) ? 'transparent' : tint(c.color, .14)) + ';';
        b.innerHTML = esc(Engine.displayName(c)) + '<br>' + Engine.minToTime(c.startMin);
        col.appendChild(b);
      });
      grid.appendChild(col);
    }
  }

  function jumpTo(min) {
    var s = Store.load().settings;
    var el = $('timelineScroll');
    if (!el) return;
    var y = Engine.minToY(min, s.dayStart, PX_PER_MIN);
    el.scrollTop = Math.max(0, y - 80);
  }

  function bind() {
    $('dayTabs').addEventListener('click', function (e) {
      var t = e.target.closest('.day-tab');
      if (!t) return;
      state.day = Number(t.getAttribute('data-day'));
      renderTimeline();
    });

    $('btnJumpNow').addEventListener('click', function () {
      var now = new Date();
      var min = now.getHours() * 60 + now.getMinutes();
      $('jumpTime').value = Engine.minToTime(Engine.snapMin(min, 5));
      jumpTo(min);
    });

    $('jumpTime').addEventListener('change', function () {
      var min = Engine.timeToMin(this.value);
      if (min != null) jumpTo(min);
    });

    $('modeSwitch').addEventListener('click', function (e) {
      var b = e.target.closest('.mode-btn');
      if (!b) return;
      state.view = b.getAttribute('data-view');
      $('editView').style.display = state.view === 'edit' ? '' : 'none';
      $('weekView').style.display = state.view === 'week' ? '' : 'none';
      document.querySelectorAll('.mode-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
      if (state.view === 'week') renderWeekView(); else renderTimeline();
    });
  }

  global.Timeline = {
    bind: bind,
    render: function () {
      var s = Store.load().settings;
      if (state.day > s.days) state.day = s.days;
      renderTimeline();
      if (state.view === 'week') renderWeekView();
    },
    jumpTo: jumpTo,
    renderTimeline: renderTimeline,
    renderWeekView: renderWeekView,
    state: state
  };
})(window);
