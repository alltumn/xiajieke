/* 时间轴编辑器 v4：双击编辑、单击滚动、双指微放大、草稿先行、锁定与冲突由保存层校验 */
(function (global) {
  'use strict';

  var BASE_PX = 1.2;              // 72px / 小时
  var PX_PER_MIN = BASE_PX;       // 受双指缩放影响，1.0 ~ 1.6 倍
  var state = {
    day: 1, view: 'edit', draft: null, suppressClick: false,
    zoom: 1, pinch: false,
    weekZoom: 1              // 周视图独立缩放：0.34（全览）~ 1.3
  };
  var WEEK_BASE = 1.2, WEEK_MIN = 0.34, WEEK_MAX = 1.3;
  var drag = null, lastTap = null;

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

  /* 第二页可编辑时间范围：核心区间 + 可隐藏的前后留白 */
  function viewRange(s) {
    var before = s.showPad ? (s.padBefore || 0) : 0;
    var after = s.showPad ? (s.padAfter || 0) : 0;
    return {
      start: Math.max(0, s.dayStart - before),
      end: Math.min(1440, s.dayEnd + after)
    };
  }
  function heightFor(s) {
    var r = viewRange(s);
    return (r.end - r.start) * PX_PER_MIN + 60;
  }
  function yFor(min, s) { return Engine.minToY(min, viewRange(s).start, PX_PER_MIN); }
  function minForY(y, s) {
    return Engine.snapMin(Engine.yToMin(y, viewRange(s).start, PX_PER_MIN, s.snap), s.snap);
  }

  function blockStyle(c, s) {
    return 'top:' + yFor(c.startMin, s) + 'px;height:' + Math.max(20, (c.endMin - c.startMin) * PX_PER_MIN) +
      'px;--course:' + esc(c.color) + ';--wash:' + esc(tint(c.color, .12)) +
      ';--tint:' + esc(tint(c.color, .24)) + ';';
  }
  function draftStyle(d, s) {
    return 'top:' + yFor(d.startMin, s) + 'px;height:' + Math.max(20, (d.endMin - d.startMin) * PX_PER_MIN) + 'px;';
  }
  function timeLabel(a, b, loc) {
    return '<strong>' + Engine.minToTime(a) + '</strong>–<strong>' + Engine.minToTime(b) + '</strong>' +
      (loc ? ' · ' + esc(loc) : '');
  }

  /* 5 分钟刻度一次性预渲染；留白区刻度更淡 */
  function tickMarkup(s) {
    var r = viewRange(s), ticks = '', axis = '';
    for (var m = r.start; m <= r.end; m += 5) {
      var y = Engine.minToY(m, r.start, PX_PER_MIN);
      var cls = m % 60 === 0 ? 'major' : (m % 30 === 0 ? 'mid' : 'minor');
      if (m < s.dayStart || m > s.dayEnd) cls += ' pad';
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

    var list = Engine.coursesOnDay(state.day, data.courses); // 同表显示，不过滤单双周
    var html = list.map(function (c) {
      return '<div class="tl-block ' + blockClass(c) + (c.locked ? ' locked' : '') +
        '" data-id="' + esc(c.id) + '" style="' + blockStyle(c, s) + '">' +
        (c.locked ? '' : '<div class="tl-handle top" data-h="start"></div>') +
        '<div class="tl-edge start"></div>' +
        '<div class="tb-body">' +
          '<div class="tb-name">' + esc(Engine.displayName(c)) + '</div>' +
          '<div class="tb-meta">' + timeLabel(c.startMin, c.endMin, c.location) + '</div>' +
        '</div>' +
        '<div class="tl-edge end"></div>' +
        (c.locked ? '' : '<div class="tl-handle bottom" data-h="end"></div>') +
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
      ? '<div class="tl-empty-hint">双击空白处划出时间段 · 双指以手指中心放大局部</div>' : '';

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
      html += '<button class="day-rail-btn' + (d === state.day ? ' active' : '') +
        (d === today ? ' today' : '') +
        '" data-day="' + d + '" type="button">' + Engine.WEEK_NAMES[d].replace('周', '') +
        (count ? '<span class="rail-count">' + count + '</span>' : '') + '</button>';
    }
    rail.innerHTML = html;
  }

  function weekPx() { return WEEK_BASE * state.weekZoom; }
  function weekColW() {
    return Math.round(clamp(132 * state.weekZoom, 42, 168));
  }
  function weekTimeW() { return Math.round(clamp(46 * state.weekZoom, 26, 60)); }

  /* 周视图：无论有没有课，整段时间范围都铺满刻度与空表格；缩放自如 */
  function renderWeekView() {
    var grid = $('weekGrid');
    if (!grid) return;
    var data = Store.load(), s = data.settings, r = viewRange(s);
    var wpx = weekPx(), cw = weekColW(), tw = weekTimeW();
    grid.innerHTML = '';
    grid.style.height = Math.round((r.end - r.start) * wpx + 34) + 'px';
    grid.style.setProperty('--wk-col-w', cw + 'px');
    grid.style.setProperty('--wk-time-w', tw + 'px');

    var timeCol = document.createElement('div');
    timeCol.className = 'week-time-col';
    var labels = '';
    for (var m = r.start; m <= r.end; m += 60) {
      labels += '<div class="wt" style="top:' + (Engine.minToY(m, r.start, wpx) + 34) + 'px">' +
        Engine.minToTime(m) + '</div>';
    }
    timeCol.innerHTML = labels;
    grid.appendChild(timeCol);

    var today = Engine.dayOfWeek(new Date());
    for (var d = 1; d <= s.days; d++) {
      var col = document.createElement('div');
      col.className = 'week-day-col';
      var lines = '';
      for (var mm = r.start; mm <= r.end; mm += 5) {
        var yy = Engine.minToY(mm, r.start, wpx) + 34;
        var op = mm % 60 === 0 ? '.9' : (mm % 30 === 0 ? '.6' : '.34');
        lines += '<div class="wk-tick" style="top:' + yy + 'px;opacity:' + op + '"></div>';
      }
      col.innerHTML = '<div class="week-day-head' + (d === today ? ' today' : '') + '">' +
        Engine.WEEK_NAMES[d] + '</div>' + lines;
      Engine.coursesOnDay(d, data.courses).forEach(function (c) {
        var b = document.createElement('div');
        b.className = 'wk-block ' + blockClass(c) + (c.locked ? ' locked' : '');
        b.style.cssText = 'top:' + (34 + Engine.minToY(c.startMin, r.start, wpx)) + 'px;height:' +
          Math.max(18, (c.endMin - c.startMin) * wpx) + 'px;--course:' + esc(c.color) +
          ';--wash:' + esc(tint(c.color, .12)) + ';--tint:' + esc(tint(c.color, .24)) + ';';
        b.title = Engine.displayName(c) + ' ' + Engine.minToTime(c.startMin) + '–' +
          Engine.minToTime(c.endMin) + (c.location ? ' · ' + c.location : '');
        b.innerHTML = '<b>' + esc(Engine.displayName(c)) + '</b>' +
          '<span class="wk-time">' + Engine.minToTime(c.startMin) + '–' + Engine.minToTime(c.endMin) + '</span>' +
          '<span class="wk-loc">' + esc(c.location || '地点未填') + '</span>';
        col.appendChild(b);
      });
      grid.appendChild(col);
    }
  }

  function applyWeekZoom(z, anchor) {
    var next = clamp(z, WEEK_MIN, WEEK_MAX);
    if (Math.abs(next - state.weekZoom) < .005) return;
    var scroller = $('weekScroll'), rect = scroller ? scroller.getBoundingClientRect() : null;
    var oldPx = weekPx();
    if (scroller && !anchor) {
      var cx = rect ? rect.left + scroller.clientWidth / 2 : 0;
      var cy = rect ? rect.top + scroller.clientHeight / 2 : 0;
      anchor = {
        min: Engine.yToMin(scroller.scrollTop + scroller.clientHeight / 2,
          viewRange(Store.load().settings).start, oldPx, Store.load().settings.snap),
        x: cx, y: cy
      };
    }
    state.weekZoom = next;
    renderWeekView();
    if (scroller && anchor) {
      var s = Store.load().settings;
      var localY = rect && anchor.y != null ? anchor.y - rect.top : 0;
      scroller.scrollTop = Math.max(0, Engine.minToY(anchor.min, viewRange(s).start, weekPx()) - localY);
    }
  }
  function weekFit() {
    var scroller = $('weekScroll');
    if (!scroller) return;
    var s = Store.load().settings, r = viewRange(s);
    var span = r.end - r.start;
    var h = scroller.clientHeight || 560;
    var z = clamp((h - 34) / (span * WEEK_BASE), WEEK_MIN, WEEK_MAX);
    // 若容器很宽，也把七列压进可视宽度
    var w = scroller.clientWidth || 360;
    var widthZ = clamp((w - weekTimeW()) / (s.days * 132), WEEK_MIN, WEEK_MAX);
    state.weekZoom = Math.min(z, widthZ);
    renderWeekView();
    if (global.App) App.toast('已全览整周');
  }
  function weekReset() {
    if (Math.abs(state.weekZoom - 1) < .01) return;
    state.weekZoom = 1;
    renderWeekView();
    var scroller = $('weekScroll');
    if (scroller) { scroller.scrollTop = 0; scroller.scrollLeft = 0; }
    if (global.App) App.toast('周视图已复位');
  }
  function previewWeekZoom(scale) {
    var grid = $('weekGrid');
    if (!grid) return;
    grid.classList.remove('elastic-release');
    grid.style.transformOrigin = '50% 0';
    grid.style.transform = 'scale(' + scale + ')';
  }
  function commitWeekZoom(scale) {
    var grid = $('weekGrid');
    if (grid) { grid.style.transform = ''; grid.style.transformOrigin = ''; }
    applyWeekZoom(state.weekZoom * scale);
  }
  function bindWeekPinch(scrollerId) {
    var scroller = $(scrollerId);
    if (!scroller || scroller.dataset.pinch) return;
    scroller.dataset.pinch = '1';
    var startDist = 1, active = false, ratio = 1;
    scroller.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 2) return;
      active = true;
      drag = null; lastTap = null;
      startDist = touchDist(e.touches[0], e.touches[1]) || 1;
      ratio = 1;
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    scroller.addEventListener('touchmove', function (e) {
      if (!active || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      var want = state.weekZoom * touchDist(e.touches[0], e.touches[1]) / startDist;
      ratio = clamp(want, WEEK_MIN, WEEK_MAX) / state.weekZoom;
      previewWeekZoom(ratio);
    }, { passive: false });
    function end(e) {
      if (!active || e.touches.length >= 2) return;
      active = false;
      if (Math.abs(ratio - 1) > .01) commitWeekZoom(ratio);
      else previewWeekZoom(1);
    }
    scroller.addEventListener('touchend', end, { passive: true });
    scroller.addEventListener('touchcancel', end, { passive: true });
  }

  function setView(view) {
    if (['edit', 'week'].indexOf(view) < 0) return;
    state.view = view;
    lastTap = null;
    var edit = $('editView'), week = $('weekView');
    if (edit) edit.style.display = view === 'edit' ? '' : 'none';
    if (week) week.style.display = view === 'week' ? '' : 'none';
    document.querySelectorAll('.mode-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === view);
    });
    if (view === 'edit') renderTimeline(); else renderWeekView();
  }

  function setDay(day) {
    var s = Store.load().settings;
    var d = clamp(Number(day) || 1, 1, s.days);
    if (d !== state.day) { state.draft = null; lastTap = null; }
    state.day = d;
    if (state.view === 'edit') renderTimeline(); else renderWeekView();
  }

  function jumpTo(min) {
    var el = $('timelineScroll');
    if (!el) return;
    el.scrollTop = Math.max(0, yFor(min, Store.load().settings) - 80);
  }

  function openDraft() {
    if (!state.draft || !global.App) return;
    var d = state.draft;
    App.openCourseSheet(null, d.day, d.startMin, d.endMin);
  }
  function clearDraft() {
    state.draft = null;
    lastTap = null;
    if (state.view === 'edit') renderTimeline();
  }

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

  /* ---------- 手势 ---------- */
  function pointerDown(e) {
    var tl = $('timeline');
    if (!tl || e.button > 0 || state.pinch) return;
    if (e.target.closest('.draft-enter')) return; // 交给 click 单次点击处理

    var s = Store.load().settings;
    var handle = e.target.closest('.tl-handle');
    var draftEl = e.target.closest('.tl-draft');
    var blockEl = e.target.closest('.tl-block');

    if (handle) {
      e.preventDefault();
      e.stopPropagation();
      var isDraft = !!draftEl;
      var id = blockEl ? blockEl.getAttribute('data-id') : null;
      var course = isDraft ? null : findCourse(id);
      if (!isDraft && (!course || course.locked)) return;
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

    // 其余区域：单击/拖动都交给系统滚动；只有双击才进入编辑
    drag = {
      type: blockEl ? 'courseTap' : (draftEl ? 'draftTap' : 'emptyTap'),
      id: blockEl ? blockEl.getAttribute('data-id') : null,
      target: e.target, startY: e.clientY, pointerId: e.pointerId, s: s, moved: false
    };
  }

  function applyDrag(dy) {
    if (!drag) return;
    var s = drag.s;
    var delta = Math.round(dy / PX_PER_MIN / s.snap) * s.snap;

    if (drag.type === 'draft') {
      if (!state.draft) return;
      var val = clamp(drag.orig + delta, s.dayStart, s.dayEnd);
      if (drag.which === 'start') val = Math.min(val, state.draft.endMin - 15);
      else val = Math.max(val, state.draft.startMin + 15);
      state.draft[drag.which === 'start' ? 'startMin' : 'endMin'] = val;
      updateDraftDom(s);
      return;
    }

    var c = findCourse(drag.id);
    if (!c || c.locked) return;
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
    if (Math.abs(dy) > 8) drag.moved = true;
    if (drag.type !== 'course' && drag.type !== 'draft') return;
    drag.lastDy = dy;
    if (drag.raf) return;
    drag.raf = global.requestAnimationFrame(function () {
      drag.raf = 0;
      applyDrag(drag.lastDy);
    });
  }

  function handleTap(d) {
    var now = Date.now();
    var isDouble = lastTap && now - lastTap.time < 340 &&
      Math.abs(d.startY - lastTap.y) < 26 && lastTap.kind === d.type;
    if (!isDouble) {
      lastTap = { time: now, y: d.startY, kind: d.type };
      return;
    }
    lastTap = null;

    if (d.type === 'emptyTap') {
      var tl = $('timeline');
      if (!tl) return;
      var rect = tl.getBoundingClientRect();
      var raw = minForY(d.startY - rect.top, d.s);
      var min = clamp(raw, d.s.dayStart, d.s.dayEnd);
      state.draft = {
        day: state.day,
        startMin: min,
        endMin: Math.min(d.s.dayEnd, min + d.s.defaultDuration)
      };
      renderTimeline();
      if (global.App) App.toast('已划出时间段，拖动三角标可微调');
      return;
    }

    if (d.type === 'courseTap') {
      var c = findCourse(d.id);
      if (!c) return;
      if (c.locked) {
        Store.updateCourse(c.id, { locked: false });
        renderTimeline();
        if (global.App) App.toast('已解锁，再次双击可编辑');
      } else if (global.App) {
        renderTimeline();
        App.openCourseSheet(c, c.day, c.startMin);
      }
      return;
    }

    if (d.type === 'draftTap') openDraft();
  }

  function pointerUp(e) {
    if (state.pinch) { drag = null; return; }
    if (!drag || e.pointerId !== drag.pointerId) return;
    var tl = $('timeline');

    if (e.type === 'pointercancel') {
      if (drag.type === 'course' || drag.type === 'draft') renderTimeline();
      drag = null;
      return;
    }

    if (drag.type === 'course' || drag.type === 'draft') {
      if (drag.raf) {
        global.cancelAnimationFrame && global.cancelAnimationFrame(drag.raf);
        applyDrag(drag.lastDy);
      }
      try { tl && tl.releasePointerCapture(e.pointerId); } catch (err) {}
      if (drag.type === 'course' && drag.pendingVal != null) {
        Store.updateCourse(drag.id, drag.which === 'start'
          ? { startMin: drag.pendingVal } : { endMin: drag.pendingVal });
      }
      var wasDrag = drag.moved;
      drag = null;
      renderTimeline();
      if (global.App) App.renderHome();
      if (wasDrag) {
        state.suppressClick = true;
        setTimeout(function () { state.suppressClick = false; }, 120);
      }
      return;
    }

    var tap = drag;
    drag = null;
    handleTap(tap);
  }

  function timelineClick(e) {
    if (state.suppressClick) return;
    if (e.target.closest('.draft-enter')) openDraft();
  }

  function dayRailClick(e) {
    var btn = e.target.closest('.day-rail-btn');
    if (!btn) return;
    setDay(Number(btn.getAttribute('data-day')));
  }

  function modeClick(e) {
    var b = e.target.closest('.mode-btn');
    if (b) setView(b.getAttribute('data-view'));
  }

  /* 边缘阻尼回弹 */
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
      if (!active || e.touches.length !== 1) return;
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

  /* 双指局部放大：触摸过程只改 transform（GPU 合成，不重绘 DOM），松手一次性重绘并校正滚动 */
  function touchDist(t0, t1) {
    var dx = t0.clientX - t1.clientX, dy = t0.clientY - t1.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function touchMidY(t0, t1) { return (t0.clientY + t1.clientY) / 2; }
  function setZoom(z, anchorMin, anchorClientY) {
    var s = Store.load().settings;
    var scroller = $('timelineScroll');
    var next = clamp(z, 1, 1.6);
    if (Math.abs(next - state.zoom) < .005) return;
    var rect = scroller ? scroller.getBoundingClientRect() : null;
    if (scroller && anchorMin == null) {
      anchorMin = Engine.yToMin(scroller.scrollTop + scroller.clientHeight / 2,
        viewRange(s).start, PX_PER_MIN, s.snap);
      anchorClientY = rect ? rect.top + scroller.clientHeight / 2 : scroller.clientHeight / 2;
    }
    state.zoom = next;
    PX_PER_MIN = BASE_PX * next;
    renderTimeline();
    if (scroller && anchorMin != null) {
      var localY = anchorClientY != null && rect ? anchorClientY - rect.top : 0;
      scroller.scrollTop = Math.max(0, yFor(anchorMin, s) - localY);
    }
  }
  function resetZoom() {
    if (state.zoom <= 1.01) return;
    setZoom(1);
    if (global.App) App.toast('已恢复原始比例');
  }
  function bindPinch(scrollerId) {
    var scroller = $(scrollerId);
    if (!scroller || scroller.dataset.pinch) return;
    scroller.dataset.pinch = '1';
    var startDist = 1, startZoom = 1, active = false, target = 1, midY = 0;

    function originFor() {
      var rect = scroller.getBoundingClientRect();
      return scroller.scrollTop + midY - (rect ? rect.top : 0);
    }
    function preview(scale) {
      var inner = $('timeline');
      if (!inner) return;
      inner.classList.remove('elastic-release');
      inner.style.transformOrigin = '50% ' + originFor() + 'px';
      inner.style.transform = 'scale(' + scale + ')';
    }

    scroller.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 2) return;
      active = true;
      state.pinch = true;
      drag = null;
      lastTap = null;
      startDist = touchDist(e.touches[0], e.touches[1]) || 1;
      startZoom = state.zoom;
      target = startZoom;
      midY = touchMidY(e.touches[0], e.touches[1]);
      preview(startZoom);
      if (e.cancelable) e.preventDefault();
    }, { passive: false });

    scroller.addEventListener('touchmove', function (e) {
      if (!active || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      midY = touchMidY(e.touches[0], e.touches[1]);
      target = clamp(startZoom * touchDist(e.touches[0], e.touches[1]) / startDist, 1, 1.6);
      preview(target); // 只做合成层变换，逐帧无痛
    }, { passive: false });

    function end(e) {
      if (!active || e.touches.length >= 2) return;
      active = false;
      var s = Store.load().settings;
      var rect = scroller.getBoundingClientRect();
      // 布局坐标仍是缩放前的比例，据此定位手指下的时刻
      var anchorMin = Engine.yToMin(originFor(), viewRange(s).start, PX_PER_MIN, s.snap);
      var inner = $('timeline');
      if (inner) { inner.style.transform = ''; inner.style.transformOrigin = ''; }
      state.pinch = false;
      setZoom(target, anchorMin, midY);
    }
    scroller.addEventListener('touchend', end, { passive: true });
    scroller.addEventListener('touchcancel', end, { passive: true });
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
    bindPinch('timelineScroll');
    bindWeekPinch('weekScroll');
    on('btnResetZoom', 'click', resetZoom);
    on('btnWeekFit', 'click', weekFit);
    on('btnWeekReset', 'click', weekReset);
  }

  global.Timeline = {
    bind: bind,
    render: function () {
      var s = Store.load().settings;
      if (state.day > s.days) state.day = s.days;
      if (state.view === 'edit') renderTimeline(); else renderWeekView();
    },
    setView: setView,
    setDay: setDay,
    jumpTo: jumpTo,
    clearDraft: clearDraft,
    openDraft: openDraft,
    renderTimeline: renderTimeline,
    renderWeekView: renderWeekView,
    state: state
  };
})(window);
