/* 浏览统计 · Cloudflare Web Analytics
 * ------------------------------------------------------------------
 * 免费、无 Cookie、不采指纹、不存 PII；后台可看 PV / UV / 来源 / 国家 / 设备。
 * 只统计"打开 App 一次"，不上传任何课表内容、周数或课程名。
 *
 * 配置步骤（只需做一次）：
 *   1. 打开 https://dash.cloudflare.com/ → 左侧「Web Analytics」→「添加站点」
 *   2. 填入你的 GitHub Pages 网址，复制生成的 Token（一串十六进制字符）
 *   3. 把下面 TOKEN 变量填成你复制的 Token
 *   4. 重新上传 js/analytics.js 覆盖即可，网址不变
 *
 * TOKEN 留空时完全不统计：本地调试不产生垃圾数据，线上也需填了才生效。
 */
(function () {
  'use strict';

  var TOKEN = ''; // ← 在这里填入 Cloudflare Web Analytics Token

  if (!TOKEN) return;

  var beacon = document.createElement('script');
  beacon.defer = true;
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.setAttribute('data-cf-beacon', JSON.stringify({ token: TOKEN }));
  document.head.appendChild(beacon);
})();
