/* 拍照识别：压缩图片 -> 调用多模态 API -> 解析为课程数组 */
(function (global) {
  'use strict';

  function compressImage(file, maxSize, quality) {
    return new Promise(function (resolve, reject) {
      maxSize = maxSize || 1280; quality = quality || 0.8;
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('读取图片失败')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('图片解析失败')); };
        img.onload = function () {
          var w = img.width, h = img.height;
          if (w > maxSize || h > maxSize) {
            var ratio = Math.min(maxSize / w, maxSize / h);
            w = Math.round(w * ratio); h = Math.round(h * ratio);
          }
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function buildPrompt() {
    return [
      '你是一个课表识别助手。请仔细识别图片中的课程表，输出严格的 JSON 数组，不要输出任何其他文字。',
      '每个元素格式：',
      '{"name":"课程名称","location":"上课地点","teacher":"老师姓名(没有就留空)","day":星期数字1到7(1=周一,7=周日),"startTime":"开始时间HH:MM","endTime":"结束时间HH:MM","weeks":"all或odd或even"}',
      '规则：',
      '1. day 必须是 1-7 的数字。',
      '2. startTime/endTime 用 24 小时制的 HH:MM，如 "08:00"、"09:40"。请在图片中找这节课对应的具体时间；若图片只标了"第1-2节"而没有时间，按常见作息估算：第1节08:00、第2节08:55、第3节10:00、第4节10:55、第5节14:00、第6节14:55、第7节16:00、第8节16:55、第9节19:00、第10节19:55。结束时间对应节次的结束（第1节08:45、第2节09:40，以此类推）。',
      '3. weeks: 每周都上填 "all"，只单周填 "odd"，只双周填 "even"，不能确定填 "all"。',
      '4. 地点识别不到就填空字符串。',
      '5. 只输出 JSON 数组，例如：[{"name":"高数","location":"教三101","teacher":"","day":1,"startTime":"08:00","endTime":"09:40","weeks":"all"}]',
      '6. 如果图片不是课表，输出空数组 []。'
    ].join('\n');
  }

  function timeToPeriod(timeStr, periods, fallback, isEnd) {
    if (!timeStr || !/^\d{1,2}:\d{2}$/.test(timeStr)) return fallback || 1;
    var mins = Number(timeStr.split(':')[0]) * 60 + Number(timeStr.split(':')[1]);
    var key = isEnd ? 'end' : 'start';
    for (var i = 0; i < periods.length; i++) {
      var p = periods[i][key].split(':');
      var pm = Number(p[0]) * 60 + Number(p[1]);
      if (Math.abs(mins - pm) <= 12) return i + 1; // 容忍识别误差
    }
    // 找最接近的节次
    var best = 1, bestDiff = Infinity;
    for (var j = 0; j < periods.length; j++) {
      var q = periods[j][key].split(':');
      var qm = Number(q[0]) * 60 + Number(q[1]);
      var diff = Math.abs(mins - qm);
      if (diff < bestDiff) { bestDiff = diff; best = j + 1; }
    }
    return best;
  }

  function parseCourses(text, periods) {
    var s = String(text || '').trim();
    var start = s.indexOf('['), end = s.lastIndexOf(']');
    if (start < 0 || end < 0) throw new Error('未找到 JSON 数组');
    var jsonStr = s.slice(start, end + 1);
    var arr = JSON.parse(jsonStr);
    if (!Array.isArray(arr)) throw new Error('识别结果不是数组');
    periods = periods || global.Store.DEFAULT_PERIODS;
    return arr.filter(function (c) { return c && c.name; }).map(function (c, i) {
      var day = Math.min(7, Math.max(1, parseInt(c.day, 10) || 1));
      var fbSp = Math.min(12, Math.max(1, parseInt(c.startPeriod, 10) || 1));
      var fbEp = Math.min(12, Math.max(fbSp, parseInt(c.endPeriod, 10) || fbSp));
      var sp = c.startTime ? timeToPeriod(c.startTime, periods, fbSp, false) : fbSp;
      var ep = c.endTime ? timeToPeriod(c.endTime, periods, fbEp, true) : fbEp;
      if (ep < sp) ep = sp;
      var weeks = c.weeks;
      if (weeks !== 'odd' && weeks !== 'even') weeks = 'all';
      return {
        id: 'scan' + Date.now() + '_' + i,
        name: String(c.name).trim(),
        location: String(c.location || '').trim(),
        teacher: String(c.teacher || '').trim(),
        day: day, startPeriod: sp, endPeriod: ep, weeks: weeks,
        color: global.Store.COLORS[i % global.Store.COLORS.length]
      };
    });
  }

  function recognize(file, settings) {
    return new Promise(function (resolve, reject) {
      if (!settings.apiUrl || !settings.apiKey) {
        reject(new Error('NO_API')); return;
      }
      compressImage(file).then(function (dataUrl) {
        var base64 = dataUrl.split(',')[1];
        var payload = {
          model: settings.apiModel || 'qwen-vl-max-latest',
          messages: [
            { role: 'user', content: [
              { type: 'text', text: buildPrompt() },
              { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + base64 } }
            ]}
          ],
          temperature: 0
        };
        return fetch(settings.apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + settings.apiKey
          },
          body: JSON.stringify(payload)
        });
      }).then(function (res) {
        if (!res.ok) throw new Error('API 请求失败 HTTP ' + res.status);
        return res.json();
      }).then(function (json) {
        var content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
        if (!content) throw new Error('API 返回为空');
        resolve(parseCourses(content, settings.periods));
      }).catch(reject);
    });
  }

  // 演示数据：无 API 时也能走通完整流程
  function demoCourses() {
    return [
      { id: 'demo1', name: '高等数学', location: '明理楼 B205', teacher: '张老师', day: 1, startPeriod: 1, endPeriod: 2, weeks: 'all', color: '#5b6cff' },
      { id: 'demo2', name: '大学英语', location: '文科楼 301', teacher: '李老师', day: 1, startPeriod: 3, endPeriod: 4, weeks: 'odd', color: '#ff7a59' },
      { id: 'demo3', name: '数据结构', location: '信息楼 402', teacher: '王老师', day: 2, startPeriod: 3, endPeriod: 4, weeks: 'all', color: '#22b07d' },
      { id: 'demo4', name: '体育', location: '操场', teacher: '', day: 3, startPeriod: 5, endPeriod: 6, weeks: 'all', color: '#9b6bff' },
      { id: 'demo5', name: '马克思主义基本原理', location: '思源楼 105', teacher: '赵老师', day: 4, startPeriod: 1, endPeriod: 2, weeks: 'even', color: '#0ea5b7' },
      { id: 'demo6', name: '计算机网络', location: '信息楼 305', teacher: '陈老师', day: 5, startPeriod: 3, endPeriod: 4, weeks: 'all', color: '#f5a623' }
    ];
  }

  global.Recognize = { recognize: recognize, demoCourses: demoCourses, parseCourses: parseCourses, compressImage: compressImage };
})(window);
