/* 时间轴编辑器 v3：先划区间后录课、5 分钟预渲染刻度、左栏日期、表格双向切换、阻尼回弹 */
(function (global) {
  'use strict';

  var PX_PER_MIN = 1.2; // 72px / 小时，5 分钟 = 6px
  var state = { day: 1, view: 'edit', draft: null, suppressClick: false };
  var drag = null;

  function $(id) { return document.getElementById(id); }
  function on(id, type, fn) {
    var el = $(id);
    if (el) el.addEventListener(type, fn);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function tint(hex, alpha) {
    var h = String(hex || '#4d5f73').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }
  function blockClass(c) {
    return c.weeks === 'odd' ? 'odd' : (c.weeks === 'even' ? 'even' : '');
  }
  function heightFor(s) { return ((s.dayEnd - s.dayStart) / 60 * 72 + 60); }

  function blockStyle(c, s) {
    var top = Engine.minToY(c.startMin, s.dayStart, PX_PER_MIN);
    var h = Math.max(20, (c.endMin - c.startMin) * PX_PER_MIN);
    return 'top:' + top + 'px;height:' + h + 'px;--course:' + esc(c.color) + ';--tint:' + esc(tint(c.color, .13)) + ';';
  }
  function draftStyle(d, s) {
    var top = Engine.minToY(d.startMin, s.dayStart, PX_PER_MIN);
    var h = Math.max(20, (d.endMin - d.startMin) * PX_PER_MIN);
    return 'top:' + top + 'px;height:' + h + 'px;';
  }
  function timeLabel(a, b, loc) {
    return '<strong>' + Engine.minToTime(a) + '</strong>–<strong>' + Engine.minToTime(b) + '</strong>' +
      (loc ? ' · ' + esc(loc) : '');
  }

  /* 5 分钟刻度一次性预渲染：整点加粗并带节点，5/30 分钟淡化 */
  function tickMarkup(s) {
    var ticks = '', axis = '';
    for (var m = s.dayStart; m <= s.dayEnd; m += 5) {
      var y = Engine.minToY(m, s.dayStart, PX_PER_MIN);
      var cls = m % 60 === 0 ? 'major' : (m % 30 === 0 ? 'mid' : 'minor');
      ticks += '<div class="tl-tick ' + cls + '" style="top:' + y + 'px"></div>';
      if (m % 60 === 0) {
        axis += '<div class="tl-node" style="top:' + y + 'px"></div>';
        axis += '<div class="tl-hour-label" style="top:' + y + 'px">' + Engine.minToTime(m) + '</div>';
      }
    }
    return '<div class="tl-axis">' + axis + '</div><div class="tl-ticks">' + ticks + '</div>';
  }

  function renderTimeline() {
    var tl = $('timeline');
    if (!tl) return;
    var data = Store.load(), s = data.settings;
    tl.style.height = heightFor(s) + 'px';

    var list = Engine.coursesOnDay(state.day, data.courses); // 同表显示：不过滤单双周
    var html = list.map(function (c) {
      return '<div class="tl-block ' + blockClass(c) + '" data-id="' + esc(c.id) + '" style="' + blockStyle(c, s) + '">' +
        '<div class="tl-handle top" data-h="start"></div>' +
        '<div class="tl-edge start"></div>' +
        '<div class="tb-body">' +
          '<div class="tb-name">' + esc(Engine.displayName(c)) + '</div>' +
          '<div class="tb-meta">' + timeLabel(c.startMin, c.endMin, c.location) + '</div>' +
        '</div>' +
        '<div class="tl-edge end"></div>' +
        '<div class="tl-handle bottom" data-h="end"></div>' +
      '</div>';
    }).join('');

    var draftHtml = '';
    if (state.draft && state.draft.day === state.day) {
      var d = state.draft;
      draftHtml = '<div class="tl-draft" data-draft="1" style="' + draftStyle(d, s) + '">' +
        '<div class="tl-handle top" data-h="start"></div>' +
        '<div><div class="draft-label">已划定时间段</div><div class="draft-time">' +
          Engine.minToTime(d.startMin) + '–' + Engine.minToTime(d.endMin) + '</div></div>' +
        '<button class="draft-enter" type="button">录入课程</button>' +
        '<div class="tl-handle bottom" data-h="end"></div>' +
      '</div>';
    }

    var hint = (!list.length && !draftHtml)
      ? '<div class="tl-empty-hint">按住右侧空白处向下拖动，划出上课时间</div>' : '';

    tl.innerHTML = tickMarkup(s) + '<div class="tl-course-layer">' + hint + html + draftHtml + '</div>';
    renderDayRail();
  }

  function renderDayRail() {
    var rail = $('dayRail');
    if (!rail) return;
    var data = Store.load(), s = data.settings;
    var today = Engine.dayOfWeek(new Date());
    var html = '';
    for (var d = 1; d <= s.days; d++) {
      var count = Engine.coursesOnDay(d, data.courses).length;
      html += '<button class="day-rail-btn' + (d === state.day ? ' active' : '') + (d === today ? ' today' : '') +
        '" data-day="' + d + '" type="button">' + Engine.WEEK_NAMES[d].replace('周', '') +
        (count ? '<span class="rail-count">' + count + '</span>' : '') + '</button>';
    }
    html += '<button class="day-rail-add" data-act="add" type="button" aria-label="新增一天">+</button>';
    rail.innerHTML = html;
  }

  function renderTable() {
    var box = $('tableList');
    if (!box) return;
    var data = Store.load(), s = data.settings;
    var html = '';
    for (var d = 1; d <= s.days; d++) {
      var list = Engine.coursesOnDay(d, data.courses);
      var rows = list.map(function (c) {
        return '<div class="table-row" data-id="' + esc(c.id) + '">' +
          '<div class="table-time">' + Engine.minToTime(c.startMin) + '<br>' + Engine.minToTime(c.endMin) + '</div>' +
          '<div class="table-info"><div class="table-name">' + esc(Engine.displayName(c)) + '</div>' +
          '<div class="table-meta">' + esc(c.location || '地点未填') + '</div></div>' +
        '</div>';
      }).join('');
      if (!rows) rows = '<div class="table-empty">这一天还没有课程，切到时间轴拖一个时间段</div>';
      html += '<section class="table-section">' +
        '<div class="table-day"><h3>' + Engine.WEEK_NAMES[d] + '</h3>' +
        '<button type="button" data-table-day="' + d + '">在时间轴编辑</button></div>' + rows + '</section>';
    }
    box.innerHTML = html;
  }

  function renderWeekView() {
    var grid = $('weekGrid');
    if (!grid) return;
    var data = Store.load(), s = data.settings;
    grid.innerHTML = '';
    grid.style.height = ((s.dayEnd - s.dayStart) / 60 * 72 + 34) + 'px';

    var timeCol = document.createElement('div');
    timeCol.className = 'week-time-col';
    var labels = '';
    for (var m = s.dayStart; m <= s.dayEnd; m += 60) {
      var y = Engine.minToY(m, s.dayStart, PX_PER_MIN) + 34;
      labels += '<div class="wt" style="top:' + y + 'px">' + Engine.minToTime(m) + '</div>';
    }
    timeCol.innerHTML = labels;
    grid.appendChild(timeCol);

    var today = Engine.dayOfWeek(new Date());
    for (var d = 1; d <= s.days; d++) {
      var col = document.createElement('div');
      col.className = 'week-day-col';
      var lines = '';
      for (var mm = s.dayStart; mm <= s.dayEnd; mm += 5) {
        var yy = Engine.minToY(mm, s.dayStart, PX_PER_MIN) + 34;
        var op = mm % 60 === 0 ? '.9' : (mm % 30 === 0 ? '.6' : '.35');
        lines += '<div class="wk-tick" style="top:' + yy + 'px;opacity:' + op + '"></div>';
      }
      col.innerHTML = '<div class="week-day-head' + (d === today ? ' today' : '') + '">' + Engine.WEEK_NAMES[d] + '</div>' + lines;
      Engine.coursesOnDay(d, data.courses).forEach(function (c) {
        var b = document.createElement('div');
        b.className = 'wk-block ' + blockClass(c);
        b.style.cssText = 'top:' + (34 + Engine.minToY(c.startMin, s.dayStart, PX_PER_MIN)) + 'px;height:' +
          Math.max(18, (c.endMin - c.startMin) * PX_PER_MIN) + 'px;--course:' + esc(c.color) +
          ';--tint:' + esc(tint(c.color, .13)) + ';';
        b.innerHTML = '<b>' + esc(Engine.displayName(c)) + '</b><br>' + Engine.minToTime(c.startMin);
        col.appendChild(b);
      });
      grid.appendChild(col);
    }
  }

  function setView(view) {
    if (['edit', 'table', 'week'].indexOf(view) < 0) return;
    state.view = view;
    var edit = $('editView'), table = $('tableView'), week = $('weekView');
    if (edit) edit.style.display = view === 'edit' ? '' : 'none';
    if (table) table.style.display = view === 'table' ? '' : 'none';
    if (week) week.style.display = view === 'week' ? '' : 'none';
    document.querySelectorAll('.mode-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === view);
    });
    if (view === 'edit') renderTimeline();
    else if (view === 'table') renderTable();
    else renderWeekView();
  }

  function setDay(day) {
    var s = Store.load().settings;
    var d = clamp(Number(day) || 1, 1, s.days);
    if (d !== state.day && state.draft) state.draft = null;
    state.day = d;
    if (state.view === 'edit') renderTimeline();
    else if (state.view === 'table') renderTable();
  }

  function jumpTo(min) {
    var el = $('timelineScroll');
    if (!el) return;
    var s = Store.load().settings;
    var y = Engine.minToY(min, s.dayStart, PX_PER_MIN);
    el.scrollTop = Math.max(0, y - 80);
  }

  function openDraft() {
    if (!state.draft || !global.App) return;
    var d = state.draft;
    App.openCourseSheet(null, d.day, d.startMin, d.endMin);
  }
  function clearDraft() {
    state.draft = null;
    if (state.view === 'edit') renderTimeline();
  }

  /* ---------- 拖拽：先划区间，再录课程 ---------- */
  function findCourse(id) {
    var list = Store.load().courses;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function findBlock(id) {
    var nodes = document.querySelectorAll('.tl-block');
    for (var i = 0; i < nodes.length; i++) if (nodes[i].getAttribute('data-id') === id) return nodes[i];
    return null;
  }

  function pointerDown(e) {
    var tl = $('timeline');
    if (!tl || e.button > 0) return;
    var s = Store.load().settings;

    if (e.target.closest('.draft-enter')) return; // 交给 click 处理
    var handle = e.target.closest('.tl-handle');
    var draftEl = e.target.closest('.tl-draft');
    var blockEl = e.target.closest('.tl-block');

    if (handle) {
      e.preventDefault();
      e.stopPropagation();
      var isDraft = !!draftEl;
      var id = blockEl ? blockEl.getAttribute('data-id') : null;
      var course = isDraft ? null : findCourse(id);
      if (!isDraft && !course) return;
      var which = handle.getAttribute('data-h');
      var orig = which === 'start'
        ? (isDraft ? state.draft.startMin : course.startMin)
        : (isDraft ? state.draft.endMin : course.endMin);
      drag = {
        type: isDraft ? 'draft' : 'course', which: which, orig: orig,
        startY: e.clientY, lastDy: 0, pointerId: e.pointerId,
        id: id, s: s, moved: false, raf: 0, pendingVal: null
      };
      try { tl.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }

    if (blockEl || draftEl) return; // 点块由 click 打开录入

    // 空白处按下：开始划定新区间
    e.preventDefault();
    var rect = tl.getBoundingClientRect();
    var startMin = clamp(Engine.snapMin(Engine.yToMin(e.clientY - rect.top, s.dayStart, PX_PER_MIN, s.snap), s.snap), s.dayStart, s.dayEnd);
    drag = {
      type: 'create', startMin: startMin, startY: e.clientY, lastDy: 0,
      pointerId: e.pointerId, s: s, moved: false, raf: 0
    };
    state.draft = null;
    renderTimeline();
    try { tl.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function applyDrag(dy) {
    if (!drag) return;
    var s = drag.s;
    var delta = Math.round(dy / PX_PER_MIN / s.snap) * s.snap;

    if (drag.type === 'create') {
      var cur = clamp(drag.startMin + delta, s.dayStart, s.dayEnd);
      var a = Math.min(drag.startMin, cur), b = Math.max(drag.startMin, cur);
      if (b - a < 15) b = Math.min(s.dayEnd, a + 15);
      if (b - a < 15) a = Math.max(s.dayStart, b - 15);
      state.draft = { day: state.day, startMin: a, endMin: b };
      updateDraftDom(s);
      return;
    }

    if (drag.type === 'draft') {
      if (!state.draft) return;
      var val = clamp(drag.orig + delta, s.dayStart, s.dayEnd);
      if (drag.which === 'start') val = Math.min(val, state.draft.endMin - 15);
      else val = Math.max(val, state.draft.startMin + 15);
      state.draft[drag.which === 'start' ? 'startMin' : 'endMin'] = val;
      updateDraftDom(s);
      return;
    }

    // 已有课程的三角标：拖动时只改 DOM，松手才落盘，减少写入
    var c = findCourse(drag.id);
    if (!c) return;
    var v = clamp(drag.orig + delta, s.dayStart, s.dayEnd);
    if (drag.which === 'start') v = Math.min(v, c.endMin - 15);
    else v = Math.max(v, c.startMin + 15);
    drag.pendingVal = v;
    var tmp = Object.assign({}, c);
    tmp[drag.which === 'start' ? 'startMin' : 'endMin'] = v;
    var el = findBlock(drag.id);
    if (el) {
      el.style.cssText = blockStyle(tmp, s);
      var meta = el.querySelector('.tb-meta');
      if (meta) meta.innerHTML = timeLabel(tmp.startMin, tmp.endMin, tmp.location);
    }
  }

  function updateDraftDom(s) {
    var el = document.querySelector('.tl-draft');
    if (!el || !state.draft) return;
    el.style.cssText = draftStyle(state.draft, s);
    var t = el.querySelector('.draft-time');
    if (t) t.textContent = Engine.minToTime(state.draft.startMin) + '–' + Engine.minToTime(state.draft.endMin);
  }

  function pointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var dy = e.clientY - drag.startY;
    drag.lastDy = dy;
    if (Math.abs(dy) > 2) drag.moved = true;
    if (drag.raf) return;
    drag.raf = global.requestAnimationFrame(function () {
      drag.raf = 0;
      applyDrag(drag.lastDy);
    });
  }

  function pointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var tl = $('timeline');
    if (drag.raf) {
      global.cancelAnimationFrame && global.cancelAnimationFrame(drag.raf);
      applyDrag(drag.lastDy);
    }
    try { tl && tl.releasePointerCapture(e.pointerId); } catch (err) {}

    var s = drag.s;
    if (drag.type === 'create') {
      if (!drag.moved) {
        state.draft = {
          day: state.day,
          startMin: drag.startMin,
          endMin: Math.min(s.dayEnd, drag.startMin + s.defaultDuration)
        };
      }
      renderTimeline();
    } else if (drag.type === 'draft') {
      renderTimeline();
    } else {
      if (drag.pendingVal != null) {
        Store.updateCourse(drag.id, drag.which === 'start'
          ? { startMin: drag.pendingVal } : { endMin: drag.pendingVal });
      }
      renderTimeline();
      if (global.App) App.renderHome();
    }

    var wasDrag = drag.moved;
    drag = null;
    if (wasDrag) {
      state.suppressClick = true;
      setTimeout(function () { state.suppressClick = false; }, 120);
    }
  }

  function timelineClick(e) {
    if (state.suppressClick) return;
    if (e.target.closest('.draft-enter') || e.target.closest('.tl-draft')) {
      openDraft();
      return;
    }
    var block = e.target.closest('.tl-block');
    if (!block || e.target.closest('.tl-handle')) return;
    var c = findCourse(block.getAttribute('data-id'));
    if (c && global.App) App.openCourseSheet(c, c.day, c.startMin);
  }

  function tableClick(e) {
    var go = e.target.closest('[data-table-day]');
    if (go) {
      setDay(Number(go.getAttribute('data-table-day')));
      setView('edit');
      return;
    }
    var row = e.target.closest('.table-row');
    if (!row) return;
    var c = findCourse(row.getAttribute('data-id'));
    if (c && global.App) App.openCourseSheet(c, c.day, c.startMin);
  }

  function dayRailClick(e) {
    var add = e.target.closest('[data-act="add"]');
    if (add) {
      var d = Store.load();
      if (d.settings.days >= 7) {
        if (global.App) App.toast('已显示全部星期');
        return;
      }
      var next = d.settings.days + 1;
      Store.update(function (data) { data.settings.days = next; });
      state.day = next;
      state.draft = null;
      renderTimeline();
      renderTable();
      renderWeekView();
      if (global.App) App.toast('已新增' + Engine.WEEK_NAMES[next]);
      return;
    }
    var btn = e.target.closest('.day-rail-btn');
    if (btn) setDay(Number(btn.getAttribute('data-day')));
  }

  function modeClick(e) {
    var b = e.target.closest('.mode-btn');
    if (b) setView(b.getAttribute('data-view'));
  }

  /* 边缘阻尼回弹：只在触顶/触底时接管，正常滚动仍交给系统惯性 */
  function bindElastic(scrollerId, innerId) {
    var scroller = $(scrollerId), inner = $(innerId);
    if (!scroller || !inner || scroller.dataset.elastic) return;
    scroller.dataset.elastic = '1';
    var startY = 0, atTop = false, atBottom = false, active = false;

    scroller.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || e.target.closest('.tl-handle')) return;
      startY = e.touches[0].clientY;
      atTop = scroller.scrollTop <= 0;
      atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      active = true;
      inner.classList.remove('elastic-release');
    }, { passive: true });

    scroller.addEventListener('touchmove', function (e) {
      if (!active) return;
      var dy = e.touches[0].clientY - startY;
      var over = 0;
      if (atTop && dy > 0) over = Math.min(72, dy * .28);
      else if (atBottom && dy < 0) over = Math.max(-72, dy * .28);
      if (over !== 0) {
        if (e.cancelable) e.preventDefault();
        inner.style.transform = 'translate3d(0,' + over + 'px,0)';
      }
    }, { passive: false });

    function release() {
      if (!active) return;
      active = false;
      inner.classList.add('elastic-release');
      inner.style.transform = 'translate3d(0,0,0)';
      setTimeout(function () { inner.classList.remove('elastic-release'); }, 520);
    }
    scroller.addEventListener('touchend', release, { passive: true });
    scroller.addEventListener('touchcancel', release, { passive: true });
  }

  function bind() {
    var tl = $('timeline');
    if (tl) {
      tl.addEventListener('pointerdown', pointerDown);
      tl.addEventListener('pointermove', pointerMove);
      tl.addEventListener('pointerup', pointerUp);
      tl.addEventListener('pointercancel', pointerUp);
      tl.addEventListener('click', timelineClick);
    }
    on('dayRail', 'click', dayRailClick);
    on('modeSwitch', 'click', modeClick);
    on('tableList', 'click', tableClick);
    on('btnJumpNow', 'click', function () {
      var now = new Date();
      var min = now.getHours() * 60 + now.getMinutes();
      var inp = $('jumpTime');
      if (inp) inp.value = Engine.minToTime(Engine.snapMin(min, 5));
      jumpTo(min);
    });
    on('jumpTime', 'change', function () {
      var min = Engine.timeToMin(this.value);
      if (min != null) jumpTo(min);
    });
    bindElastic('timelineScroll', 'timeline');
    bindElastic('weekScroll', 'weekGrid');
  }

  global.Timeline = {
    bind: bind,
    render: function () {
      var s = Store.load().settings;
      if (state.day > s.days) state.day = s.days;
      if (state.view === 'edit') renderTimeline();
      else if (state.view === 'table') renderTable();
      else renderWeekView();
    },
    setView: setView,
    setDay: setDay,
    jumpTo: jumpTo,
    clearDraft: clearDraft,
    openDraft: openDraft,
    renderTimeline: renderTimeline,
    renderTable: renderTable,
    renderWeekView: renderWeekView,
    state: state
  };
})(window);
