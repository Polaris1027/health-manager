/* ============================================
 * utils.js —— 全局工具函数（命名空间：window.U）
 *  - DOM 工具 / 日期时间 / 文本 / 数学
 *  - 轻量 SVG 图表（折线 / 柱状）
 * ============================================ */
(function () {
  'use strict';

  const U = {};

  /** 生成短 ID */
  U.uid = function (prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  };

  /** querySelector / All 简写 */
  U.$  = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /** 创建元素：U.h('div', { class:'x', onclick:fn }, [child|'text']) */
  U.h = function (tag, attrs = {}, children = []) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === false || v == null) {/* skip */}
      else el.setAttribute(k, v === true ? '' : v);
    });
    (Array.isArray(children) ? children : [children]).forEach(c => {
      if (c == null || c === false) return;
      if (typeof c === 'string' || typeof c === 'number') el.appendChild(document.createTextNode(String(c)));
      else if (c instanceof Node) el.appendChild(c);
    });
    return el;
  };

  /** HTML 转义 */
  U.esc = function (str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  /* ——— 日期时间 ——— */

  U.fmtDate = function (d) {
    const date = (d instanceof Date) ? d : new Date(d);
    if (isNaN(date)) return '';
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  U.fmtDateCN = function (d) {
    const date = (d instanceof Date) ? d : new Date(d);
    if (isNaN(date)) return '';
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  };

  U.fmtTime = function (d) {
    const date = (d instanceof Date) ? d : new Date(d);
    if (isNaN(date)) return '';
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };

  U.relTime = function (d) {
    const date = (d instanceof Date) ? d : new Date(d);
    if (isNaN(date)) return '';
    const diff = Math.floor((date.getTime() - Date.now()) / 1000);
    const abs = Math.abs(diff);
    let val, unit;
    if (abs < 60)           { val = abs;                    unit = '秒'; }
    else if (abs < 3600)    { val = Math.floor(abs/60);     unit = '分钟'; }
    else if (abs < 86400)   { val = Math.floor(abs/3600);   unit = '小时'; }
    else if (abs < 86400*30){ val = Math.floor(abs/86400);  unit = '天'; }
    else if (abs < 86400*365){val = Math.floor(abs/2592000);unit = '个月'; }
    else                    { val = Math.floor(abs/31536000); unit = '年'; }
    return diff < 0 ? `${val}${unit}前` : `${val}${unit}后`;
  };

  U.diffDays = function (a, b) {
    const da = new Date(a); const db = new Date(b);
    da.setHours(0,0,0,0); db.setHours(0,0,0,0);
    return Math.round((da - db) / 86400000);
  };

  U.startOfToday = function () {
    const d = new Date(); d.setHours(0,0,0,0); return d;
  };

  U.addDays = function (d, n) {
    const r = new Date(d); r.setDate(r.getDate() + n); return r;
  };

  U.weekdayCN = function (d) {
    const w = ['日', '一', '二', '三', '四', '五', '六'];
    return '周' + w[(new Date(d)).getDay()];
  };

  U.monthCN = function (d) {
    const date = new Date(d);
    return `${date.getFullYear()}年${date.getMonth() + 1}月`;
  };

  U.greeting = function () {
    const h = new Date().getHours();
    if (h < 6)  return '夜深了，记得早点休息';
    if (h < 11) return '早上好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    if (h < 22) return '晚上好';
    return '夜深了';
  };

  U.parseHHmm = function (s) {
    if (!s) return [0, 0];
    const [h, m] = String(s).split(':').map(x => parseInt(x, 10) || 0);
    return [h, m];
  };

  U.combineDateTime = function (date, hhmm) {
    const d = new Date(date);
    const [h, m] = U.parseHHmm(hhmm);
    d.setHours(h, m, 0, 0);
    return d;
  };

  /** 判断 HH:mm 当前是否已过（相对于现在） */
  U.hhmmPast = function (hhmm) {
    return U.combineDateTime(new Date(), hhmm).getTime() <= Date.now();
  };

  /** 返回最近 N 天的日期字符串数组（含今天） */
  U.recentDays = function (n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push(U.fmtDate(U.addDays(new Date(), -i)));
    return out;
  };

  /* ——— 通用 ——— */

  U.debounce = function (fn, wait = 300) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  };

  U.clone = function (obj) {
    if (obj == null) return obj;
    if (typeof structuredClone === 'function') return structuredClone(obj);
    return JSON.parse(JSON.stringify(obj));
  };

  U.toNum = function (v, def = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : def;
  };

  U.clamp = function (v, min, max) {
    return Math.min(max, Math.max(min, v));
  };

  /** 数字百分比 */
  U.pct = function (n, d) {
    if (!d) return 0;
    return Math.round((n / d) * 100);
  };

  /** 下载 JSON 文件 */
  U.downloadJSON = function (filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 0);
  };

  /** 从 <input type="file"> 读 JSON */
  U.readFileAsJSON = function (file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => { try { resolve(JSON.parse(fr.result)); } catch (e) { reject(e); } };
      fr.onerror = () => reject(fr.error);
      fr.readAsText(file);
    });
  };

  /* ——— 轻量 SVG 图表 ——— */

  /**
   * 折线图：支持单线 / 双线（收缩压/舒张压）
   * @param {Object} cfg
   *   - labels:  string[] 横轴
   *   - series:  Array<{ name:string, data:number[], color?:string, dashed?:boolean }>
   *   - height:  number 默认 200
   *   - yMin/yMax: 可选，固定 Y 范围
   *   - unit:    string Y 轴单位（悬停显示）
   */
  U.lineChart = function (cfg) {
    const width = 600, height = cfg.height || 200;
    const pad = { t: 16, r: 16, b: 28, l: 36 };
    const innerW = width - pad.l - pad.r;
    const innerH = height - pad.t - pad.b;

    const labels = cfg.labels || [];
    const series = cfg.series || [];
    const allVals = series.flatMap(s => s.data.filter(v => Number.isFinite(v)));
    const yMin = (cfg.yMin != null) ? cfg.yMin : (allVals.length ? Math.min(...allVals) : 0);
    const yMaxRaw = (cfg.yMax != null) ? cfg.yMax : (allVals.length ? Math.max(...allVals) : 10);
    const pad10 = Math.max(1, (yMaxRaw - yMin) * 0.15);
    const yMax = yMaxRaw + pad10;
    const yLo = Math.max(0, yMin - pad10);

    const x = (i) => labels.length <= 1 ? pad.l + innerW / 2
                     : pad.l + (i * innerW) / (labels.length - 1);
    const y = (v) => pad.t + innerH - ((v - yLo) / (yMax - yLo || 1)) * innerH;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.width = '100%'; svg.style.height = '100%';
    svg.style.overflow = 'visible';

    // 网格 + Y 轴刻度（4 等分）
    const gridGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    for (let i = 0; i <= 4; i++) {
      const yy = pad.t + (innerH * i) / 4;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', pad.l); line.setAttribute('x2', width - pad.r);
      line.setAttribute('y1', yy); line.setAttribute('y2', yy);
      line.setAttribute('stroke', '#EFF3F0');
      line.setAttribute('stroke-width', '1');
      gridGroup.appendChild(line);

      const v = yMax - ((yMax - yLo) * i) / 4;
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', pad.l - 6); t.setAttribute('y', yy + 4);
      t.setAttribute('text-anchor', 'end');
      t.setAttribute('font-size', '10'); t.setAttribute('fill', '#9AA8A1');
      t.textContent = Math.round(v * 10) / 10;
      gridGroup.appendChild(t);
    }
    svg.appendChild(gridGroup);

    // X 轴标签（稀疏显示）
    labels.forEach((lb, i) => {
      const step = Math.max(1, Math.ceil(labels.length / 7));
      if (i % step !== 0 && i !== labels.length - 1) return;
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', x(i)); t.setAttribute('y', height - 8);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-size', '10'); t.setAttribute('fill', '#9AA8A1');
      t.textContent = lb;
      svg.appendChild(t);
    });

    // 画每条线
    const colors = ['#5BA888', '#FFB877', '#5AA9D6', '#E26A6A'];
    series.forEach((s, idx) => {
      const color = s.color || colors[idx % colors.length];
      const pts = s.data.map((v, i) => Number.isFinite(v) ? [x(i), y(v)] : null);

      // area
      const area = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const valid = pts.filter(Boolean);
      if (valid.length > 1) {
        const d = valid.map((p, i) => (i === 0 ? 'M' : 'L') + p[0] + ' ' + p[1]).join(' ');
        const ad = d + ` L ${valid[valid.length-1][0]} ${pad.t + innerH} L ${valid[0][0]} ${pad.t + innerH} Z`;
        area.setAttribute('d', ad);
        area.setAttribute('fill', color);
        area.setAttribute('fill-opacity', '0.08');
        svg.appendChild(area);
      }

      // line
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const d = valid.map((p, i) => (i === 0 ? 'M' : 'L') + p[0] + ' ' + p[1]).join(' ');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', '2.2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      if (s.dashed) path.setAttribute('stroke-dasharray', '4 4');
      svg.appendChild(path);

      // 点 + tooltip
      pts.forEach((p, i) => {
        if (!p) return;
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]);
        c.setAttribute('r', '3.5');
        c.setAttribute('fill', '#fff');
        c.setAttribute('stroke', color);
        c.setAttribute('stroke-width', '2');
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = `${s.name} ${labels[i]}：${s.data[i]}${cfg.unit || ''}`;
        c.appendChild(title);
        svg.appendChild(c);
      });
    });

    // 图例
    if (series.length > 1) {
      const lg = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      let lx = pad.l;
      series.forEach((s, idx) => {
        const color = s.color || colors[idx % colors.length];
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', lx + 6); dot.setAttribute('cy', pad.t - 6);
        dot.setAttribute('r', 4); dot.setAttribute('fill', color);
        lg.appendChild(dot);
        const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        t.setAttribute('x', lx + 16); t.setAttribute('y', pad.t - 2);
        t.setAttribute('font-size', '11'); t.setAttribute('fill', '#6B7A73');
        t.textContent = s.name;
        lg.appendChild(t);
        lx += (s.name.length * 7 + 30);
      });
      svg.appendChild(lg);
    }

    return svg;
  };

  window.U = U;
})();
