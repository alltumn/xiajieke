/* 浏览统计 · 51LA 网站统计（国内可直连，后台中文）
 * ------------------------------------------------------------------
 * 免费、后台在国内可直接打开、无需加速器；看 PV / UV / 来源 / 设备 / 地域。
 * 只统计"打开 App 一次"，不上传任何课表内容、周数或课程名。
 *
 * 配置步骤（只需做一次）：
 *   1. 打开 https://www.51.la/ 注册账号（手机号），登录后进入「网站统计 V6」。
 *   2. 应用管理 → 添加应用：名称随便填，域名填你的 GitHub Pages 域名
 *      （例如 你的用户名.github.io，不要带 https:// 和路径）。
 *   3. 添加后在「参数设置 → 统计代码 → 手动安装 → 获取 SDK 追踪代码」
 *      里复制 id（也叫 ck，一串以数字开头的字符）。
 *   4. 把下面 SITE_ID 变量填成这个 id，重新上传 js/analytics.js 覆盖即可。
 *
 * SITE_ID 留空（默认）→ 完全不加载统计脚本，本地调试不产生垃圾数据。
 * 51LA 会用 Cookie 做访客去重（仅统计用途），但不采集任何课表数据。
 */
(function () {
  'use strict';

  var SITE_ID = '3176729'; // ← 51LA 的应用 ID（id / ck）

  if (!SITE_ID) return;

  function init() {
    if (!window.LA || typeof window.LA.init !== 'function') return;
    window.LA.init({ id: SITE_ID, ck: SITE_ID });
  }

  if (window.LA && typeof window.LA.init === 'function') {
    init();
    return;
  }

  var s = document.createElement('script');
  s.charset = 'UTF-8';
  s.id = 'LA_COLLECT';
  s.src = 'https://sdk.51.la/js-sdk-pro.min.js';
  s.async = true;
  s.onload = init;
  document.head.appendChild(s);
})();
