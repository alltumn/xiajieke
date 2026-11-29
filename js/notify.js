/* 本地通知：课前提醒 */
(function (global) {
  'use strict';

  function supported() { return 'Notification' in window; }

  function requestPermission() {
    if (!supported()) return Promise.resolve('unsupported');
    if (Notification.permission === 'granted') return Promise.resolve('granted');
    if (Notification.permission === 'denied') return Promise.resolve('denied');
    return Notification.requestPermission();
  }

  function show(title, body, tag) {
    if (!supported() || Notification.permission !== 'granted') return false;
    try {
      var n = new Notification(title, { body: body, tag: tag || 'xjk', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' });
      n.onclick = function () { window.focus(); n.close(); };
      return true;
    } catch (e) {
      // 部分移动浏览器不允许 new Notification，退回 Service Worker
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'notify', title: title, body: body, tag: tag || 'xjk' });
        return true;
      }
      return false;
    }
  }

  // 检查即将开始的课程并发通知（页面打开时定时调用）
  var fired = {};
  function checkUpcoming() {
    var data = global.Store.load();
    var minutes = Number(data.settings.reminderMinutes) || 0;
    if (!minutes) return;
    var now = new Date();
    var list = global.Engine.todayCourses(now, data);
    list.forEach(function (item) {
      var diff = (item.start - now) / 60000;
      var key = global.Engine.fmtDate(now) + '_' + item.course.id;
      if (diff > 0 && diff <= minutes && !fired[key]) {
        fired[key] = true;
        show('即将上课：' + item.course.name,
          item.startLabel + ' 开始 · ' + (item.course.location || '地点未填') + '（还有 ' + Math.ceil(diff) + ' 分钟）',
          'class-' + item.course.id);
      }
    });
  }

  function startLoop() {
    checkUpcoming();
    setInterval(checkUpcoming, 60000);
  }

  global.Notifier = {
    supported: supported,
    requestPermission: requestPermission,
    show: show,
    checkUpcoming: checkUpcoming,
    startLoop: startLoop,
    test: function () { return show('下节课 · 通知测试', '提醒功能已开启，上课前会在这里通知你。', 'test'); }
  };
})(window);
