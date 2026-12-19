/* Service Worker：离线缓存，网络优先 */
var CACHE = 'xjk-v24';
var ASSETS = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/analytics.js', './js/store.js', './js/engine.js', './js/courses.js', './js/timeline.js', './js/app.js',
  './js/ocrAdapter.js', './js/ocrFeature.js',
  './js/ocr/gridDetector.js', './js/ocr/ocrEngine.js', './js/ocr/ppocrEngine.js', './js/ocr/timetableParser.js', './js/ocr/colorHash.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(ASSETS).catch(function () {});
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  // 网络优先：有网就拿最新版，断网才用缓存
  e.respondWith(
    fetch(e.request).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(e.request).then(function (cached) {
        return cached || caches.match('./index.html');
      });
    })
  );
});
