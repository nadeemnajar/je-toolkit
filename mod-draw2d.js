/* mod-draw2d.js – 2D sketch / drafting editor (lines, rectangles, circles, text, dimensions, mechanical symbols)
   Exports: PNG sheet with title block, SVG, DXF (opens in AutoCAD / LibreCAD), Word, PDF. Saves to device / GitHub. */
(function () {
  const JE = window.JE, h = JE.h;

  /* ---------- shared save bar (also used by the 3D module) ---------- */
  JE.recBar = function (c) {
    const guard = (fn) => async () => { try { await fn(); } catch (e) { console.error(e); JE.toast(e.message || String(e), 'err'); } };
    const toRec = () => ({ id: c.id(), type: c.type, title: c.title() || c.auto(), schema: JE.schema, updated: new Date().toISOString(), data: c.data() });
    const titleIn = h('input', { class: 'title-in', placeholder: 'Name for saving (e.g. "Pump room layout")', value: c.title(), oninput: (e) => c.setTitle(e.target.value) });
    const btn = (l, cls, fn) => h('button', { class: 'btn ' + (cls || ''), onclick: guard(fn) }, l);
    return h('div', { class: 'bar' }, titleIn,
      btn('💾 Save here', '', () => { JE.store.save(toRec()); JE.toast('Saved on this device', 'ok'); }),
      btn('☁ Save to GitHub', 'pri', async () => { const r = toRec(); JE.store.save(r); JE.toast('Uploading to GitHub…'); await JE.gh.saveRecord(r); JE.toast('Saved to GitHub', 'ok'); }),
      ...(c.extra || []).map(([l, fn]) => btn(l, '', fn)),
      btn('＋ New', 'danger', () => { if (confirm('Start a new blank drawing? Unsaved changes will be lost.')) { JE.store.clearDraft(c.type); JE.go(c.type); JE.route(); } }));
  };
  JE.imgBlock = (canvas, maxH) => {
    let w = 170, hh = (170 * canvas.height) / canvas.width;
    if (hh > (maxH || 215)) { hh = maxH || 215; w = (hh * canvas.width) / canvas.height; }
    return { t: 'img', data: canvas.toDataURL('image/png'), w, h: hh };
  };

  /* ---------- geometry helpers ---------- */
  const fmt = (v) => String(Math.round(v * 100) / 100);
  const dSeg = (px, py, x1, y1, x2, y2) => {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
    let t = l ? ((px - x1) * dx + (py - y1) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  };
  function dimPrims(s, defH) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = Math.hypot(dx, dy) || 1e-9, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const o = (s.ox - s.x1) * nx + (s.oy - s.y1) * ny, ax = s.x1 + nx * o, ay = s.y1 + ny * o, bx = s.x2 + nx * o, by = s.y2 + ny * o;
    const th = s.h || defH, as = th * 0.8, ex = (Math.sign(o) || 1) * th * 0.4;
    const tri = (px, py, d) => [[px, py], [px + d * ux * as + nx * as * 0.25, py + d * uy * as + ny * as * 0.25], [px + d * ux * as - nx * as * 0.25, py + d * uy * as - ny * as * 0.25]];
    let ang = Math.atan2(uy, ux); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
    const mx = (ax + bx) / 2 - Math.sin(ang) * th * 0.45, my = (ay + by) / 2 + Math.cos(ang) * th * 0.45;
    return { lines: [[s.x1, s.y1, ax + nx * ex, ay + ny * ex], [s.x2, s.y2, bx + nx * ex, by + ny * ex], [ax, ay, bx, by]], tris: [tri(ax, ay, 1), tri(bx, by, -1)], text: { x: mx, y: my, ang, s: fmt(L), h: th } };
  }
  function bounds(shapes, defH) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    const add = (x, y) => { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); };
    shapes.forEach((s) => {
      if (s.t === 'line' || s.t === 'rect') { add(s.x1, s.y1); add(s.x2, s.y2); }
      else if (s.t === 'circle') { add(s.x - s.r, s.y - s.r); add(s.x + s.r, s.y + s.r); }
      else if (s.t === 'poly') s.pts.forEach((p) => add(p[0], p[1]));
      else if (s.t === 'text') { add(s.x, s.y); add(s.x + s.s.length * s.h * 0.6, s.y + s.h); }
      else if (s.t === 'dim') { const d = dimPrims(s, defH); d.lines.forEach((l) => { add(l[0], l[1]); add(l[2], l[3]); }); add(d.text.x, d.text.y); }
    });
    if (!isFinite(x1)) return { x1: 0, y1: 0, x2: 1000, y2: 700 };
    const m = Math.max(x2 - x1, y2 - y1, 100) * 0.06;
    return { x1: x1 - m, y1: y1 - m, x2: x2 + m, y2: y2 + m };
  }

  /* ---------- symbols (unit size 1, scaled by symbol size) ---------- */
  const SYMS = {
    valve: ['Gate / isolating valve', (k) => [{ t: 'poly', closed: true, pts: [[-1, -0.5], [1, 0.5], [1, -0.5], [-1, 0.5]].map((p) => [p[0] * k, p[1] * k]) }]],
    pump: ['Pump', (k) => [{ t: 'circle', x: 0, y: 0, r: k }, { t: 'poly', closed: true, pts: [[-0.6, 0.7], [0.9, 0], [-0.6, -0.7]].map((p) => [p[0] * k, p[1] * k]) }, { t: 'line', x1: -1.6 * k, y1: 0, x2: -k, y2: 0 }, { t: 'line', x1: k, y1: 0, x2: 1.6 * k, y2: 0 }]],
    sprinkler: ['Sprinkler head', (k) => [{ t: 'circle', x: 0, y: 0, r: 0.3 * k }, { t: 'line', x1: -0.6 * k, y1: 0, x2: 0.6 * k, y2: 0 }, { t: 'line', x1: 0, y1: -0.6 * k, x2: 0, y2: 0.6 * k }]],
    hydrant: ['Hydrant / landing valve', (k) => [{ t: 'circle', x: 0, y: 0, r: 0.7 * k }, { t: 'text', x: -0.3 * k, y: -0.3 * k, s: 'H', h: 0.8 * k }]],
    ahu: ['AHU', (k) => [{ t: 'rect', x1: -2 * k, y1: -k, x2: 2 * k, y2: k }, { t: 'line', x1: -2 * k, y1: -k, x2: 2 * k, y2: k }, { t: 'line', x1: -2 * k, y1: k, x2: 2 * k, y2: -k }, { t: 'text', x: -0.8 * k, y: -1.5 * k, s: 'AHU', h: 0.5 * k }]],
    idu: ['VRF / split indoor unit', (k) => [{ t: 'rect', x1: -1.5 * k, y1: -0.4 * k, x2: 1.5 * k, y2: 0.4 * k }, { t: 'text', x: -0.4 * k, y: -0.15 * k, s: 'IDU', h: 0.35 * k }]],
    odu: ['Outdoor unit (fan)', (k) => [{ t: 'rect', x1: -k, y1: -k, x2: k, y2: k }, { t: 'circle', x: 0, y: 0, r: 0.7 * k }, { t: 'line', x1: -0.7 * k, y1: 0, x2: 0.7 * k, y2: 0 }, { t: 'line', x1: 0, y1: -0.7 * k, x2: 0, y2: 0.7 * k }]],
    tank: ['Tank (plan)', (k) => [{ t: 'circle', x: 0, y: 0, r: 2 * k }, { t: 'text', x: -0.9 * k, y: -0.2 * k, s: 'TANK', h: 0.5 * k }]]
  };

  /* ---------- drawing ---------- */
  const dashOf = (d, k) => (d === 'dash' ? [8 * k, 5 * k] : d === 'dashdot' ? [14 * k, 4 * k, 2 * k, 4 * k] : []);
  function drawScene(ctx, shapes, tx, o = {}) {
    const k = o.k || 1, z = tx.z, X = (x) => tx.ox + x * z, Y = (y) => tx.oy - y * z, defH = o.defH || 100;
    const tri = (p) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath(); ctx.fill(); };
    const text = (str, x, y, hh, ang, center) => { ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(-(ang || 0)); ctx.font = Math.max(3, hh * z) + 'px Arial'; ctx.textAlign = center ? 'center' : 'left'; ctx.fillText(str, 0, 0); ctx.restore(); };
    for (const s of shapes) {
      ctx.save();
      const col = o.sel === s ? '#e91e63' : s.c || '#000';
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = (s.w || 1.5) * k * (o.sel === s ? 1.6 : 1); ctx.setLineDash(dashOf(s.d, k)); ctx.lineJoin = 'round';
      if (o.ghost) { ctx.strokeStyle = '#0b5cad'; ctx.fillStyle = '#0b5cad'; ctx.setLineDash([6 * k, 4 * k]); }
      if (s.t === 'line') { ctx.beginPath(); ctx.moveTo(X(s.x1), Y(s.y1)); ctx.lineTo(X(s.x2), Y(s.y2)); ctx.stroke(); }
      else if (s.t === 'rect') { ctx.beginPath(); ctx.rect(X(Math.min(s.x1, s.x2)), Y(Math.max(s.y1, s.y2)), Math.abs(s.x2 - s.x1) * z, Math.abs(s.y2 - s.y1) * z); ctx.stroke(); }
      else if (s.t === 'circle') { ctx.beginPath(); ctx.arc(X(s.x), Y(s.y), Math.max(0.5, s.r * z), 0, Math.PI * 2); ctx.stroke(); }
      else if (s.t === 'poly') { ctx.beginPath(); s.pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); if (s.closed) ctx.closePath(); ctx.stroke(); }
      else if (s.t === 'text') text(s.s, s.x, s.y, s.h, 0, false);
      else if (s.t === 'dim') {
        const d = dimPrims(s, defH); ctx.setLineDash([]); ctx.lineWidth = 1 * k;
        d.lines.forEach((l) => { ctx.beginPath(); ctx.moveTo(X(l[0]), Y(l[1])); ctx.lineTo(X(l[2]), Y(l[3])); ctx.stroke(); });
        d.tris.forEach(tri); text(d.text.s, d.text.x, d.text.y, d.text.h, d.text.ang, true);
      }
      ctx.restore();
    }
  }
  function toSVG(S) {
    const b = bounds(S.shapes, S.textSize), W = b.x2 - b.x1, H = b.y2 - b.y1, Y = (y) => -y;
    const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x1} ${-b.y2} ${W} ${H}" width="${Math.min(1600, W)}" style="background:#fff">`];
    const st = (s) => `stroke="${s.c || '#000'}" stroke-width="${(s.w || 1.5) * (W / 900)}" fill="none"${s.d === 'dash' ? ` stroke-dasharray="${W / 100} ${W / 160}"` : s.d === 'dashdot' ? ` stroke-dasharray="${W / 70} ${W / 200} ${W / 400} ${W / 200}"` : ''}`;
    const txt = (t, x, y, hh, ang, c, mid) => `<text x="${x}" y="${Y(y)}" font-size="${hh}" font-family="Arial" fill="${c}" ${mid ? 'text-anchor="middle"' : ''} transform="rotate(${-(ang || 0) * 180 / Math.PI} ${x} ${Y(y)})">${String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
    S.shapes.forEach((s) => {
      if (s.t === 'line') o.push(`<line x1="${s.x1}" y1="${Y(s.y1)}" x2="${s.x2}" y2="${Y(s.y2)}" ${st(s)}/>`);
      else if (s.t === 'rect') o.push(`<rect x="${Math.min(s.x1, s.x2)}" y="${Y(Math.max(s.y1, s.y2))}" width="${Math.abs(s.x2 - s.x1)}" height="${Math.abs(s.y2 - s.y1)}" ${st(s)}/>`);
      else if (s.t === 'circle') o.push(`<circle cx="${s.x}" cy="${Y(s.y)}" r="${s.r}" ${st(s)}/>`);
      else if (s.t === 'poly') o.push(`<${s.closed ? 'polygon' : 'polyline'} points="${s.pts.map((p) => p[0] + ',' + Y(p[1])).join(' ')}" ${st(s)}/>`);
      else if (s.t === 'text') o.push(txt(s.s, s.x, s.y, s.h, 0, s.c || '#000'));
      else if (s.t === 'dim') { const d = dimPrims(s, S.textSize); d.lines.forEach((l) => o.push(`<line x1="${l[0]}" y1="${Y(l[1])}" x2="${l[2]}" y2="${Y(l[3])}" ${st({ c: s.c, w: 1 })}/>`)); d.tris.forEach((t) => o.push(`<polygon points="${t.map((p) => p[0] + ',' + Y(p[1])).join(' ')}" fill="${s.c || '#000'}"/>`)); o.push(txt(d.text.s, d.text.x, d.text.y, d.text.h, d.text.ang, s.c || '#000', true)); }
    });
    o.push('</svg>'); return o.join('\n');
  }
  function toDXF(S) {
    const o = ['0', 'SECTION', '2', 'ENTITIES'], P = (a) => a.join('\n');
    const line = (x1, y1, x2, y2) => o.push(P(['0', 'LINE', '8', '0', '10', x1, '20', y1, '30', 0, '11', x2, '21', y2, '31', 0]));
    const text = (t, x, y, hh, ang) => o.push(P(['0', 'TEXT', '8', '0', '10', x, '20', y, '30', 0, '40', hh, '1', t, '50', (ang || 0) * 180 / Math.PI]));
    S.shapes.forEach((s) => {
      if (s.t === 'line') line(s.x1, s.y1, s.x2, s.y2);
      else if (s.t === 'rect') { line(s.x1, s.y1, s.x2, s.y1); line(s.x2, s.y1, s.x2, s.y2); line(s.x2, s.y2, s.x1, s.y2); line(s.x1, s.y2, s.x1, s.y1); }
      else if (s.t === 'circle') o.push(P(['0', 'CIRCLE', '8', '0', '10', s.x, '20', s.y, '30', 0, '40', s.r]));
      else if (s.t === 'poly') { const n = s.pts.length; for (let i = 0; i < (s.closed ? n : n - 1); i++) line(s.pts[i][0], s.pts[i][1], s.pts[(i + 1) % n][0], s.pts[(i + 1) % n][1]); }
      else if (s.t === 'text') text(s.s, s.x, s.y, s.h, 0);
      else if (s.t === 'dim') { const d = dimPrims(s, S.textSize); d.lines.forEach((l) => line(l[0], l[1], l[2], l[3])); d.tris.forEach((t) => { line(t[0][0], t[0][1], t[1][0], t[1][1]); line(t[0][0], t[0][1], t[2][0], t[2][1]); }); text(d.text.s, d.text.x, d.text.y, d.text.h, d.text.ang); }
    });
    o.push('0', 'ENDSEC', '0', 'EOF'); return o.join('\n');
  }
  function sheetCanvas(S) {
    const W = 2000, PAD = 40, TBH = 170, b = bounds(S.shapes, S.textSize), bw = b.x2 - b.x1, bh = b.y2 - b.y1;
    let dW = W - 2 * PAD, dH = Math.round((dW * bh) / bw);
    if (dH > 1300) { dH = 1300; dW = Math.round((dH * bw) / bh); }
    const H = dH + 2 * PAD + TBH, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeRect(12, 12, W - 24, H - 24);
    const z = dW / bw; drawScene(ctx, S.shapes, { ox: PAD + (W - 2 * PAD - dW) / 2 - b.x1 * z, oy: PAD + b.y2 * z, z }, { k: 1.6, defH: S.textSize });
    const y0 = H - PAD - TBH + 25, tb = S.tb || {}, cw = (W - 2 * PAD) / 4;
    ctx.lineWidth = 2; ctx.strokeRect(PAD, y0, W - 2 * PAD, TBH - 25); ctx.beginPath(); ctx.moveTo(PAD, y0 + (TBH - 25) / 2); ctx.lineTo(W - PAD, y0 + (TBH - 25) / 2); for (let i = 1; i < 4; i++) { ctx.moveTo(PAD + i * cw, y0); ctx.lineTo(PAD + i * cw, y0 + TBH - 25); } ctx.stroke();
    const cells = [['PROJECT', tb.project], ['TITLE', tb.title], ['SCALE', tb.scale + (S.unit ? '   (units: ' + S.unit + ')' : '')], ['SHEET', tb.sheet], ['DRAWN BY', tb.drawn], ['CHECKED BY', tb.checked], ['DATE', JE.dmy(tb.date)], ['OFFICE', JE.settings.office.line2 || JE.settings.office.line1]];
    cells.forEach((c, i) => { const cx = PAD + (i % 4) * cw + 10, cy = y0 + Math.floor(i / 4) * ((TBH - 25) / 2); ctx.fillStyle = '#666'; ctx.font = '16px Arial'; ctx.fillText(c[0], cx, cy + 22); ctx.fillStyle = '#000'; ctx.font = 'bold 22px Arial'; let t = String(c[1] || ''); while (ctx.measureText(t).width > cw - 20 && t.length > 3) t = t.slice(0, -2); ctx.fillText(t, cx, cy + 54); });
    return cv;
  }

  /* ---------- the editor page ---------- */
  function defaults() {
    return { shapes: [], view: { ox: 60, oy: 480, z: 0.2 }, grid: 500, unit: 'mm', snap: true, osnap: true, ortho: false, showGrid: true, textSize: 150, symSize: 400, color: '#000000', lw: 1.5, dash: 'solid',
      tb: { project: '', title: '', scale: 'NTS', sheet: '1 of 1', drawn: '', checked: '', date: JE.todayISO() } };
  }
  function render(el, rec) {
    if (JE._drawKey) window.removeEventListener('keydown', JE._drawKey);
    el.replaceChildren();
    let S, id, title = '';
    if (rec) { S = JE.clone(rec.data); id = rec.id; title = rec.title || ''; }
    else { const d = JE.store.getDraft('draw2d'); if (d && d.data) { S = d.data; id = d.id; title = d.title || ''; } else { S = defaults(); id = JE.uid(); } }
    S = Object.assign(defaults(), S); S.tb = Object.assign(defaults().tb, S.tb);
    let tool = 'select', pts = [], cur = { x: 0, y: 0 }, sel = null, drag = null, pan = null, symKey = 'valve', spaceDown = false;
    const undo = [], redo = [];
    const push = () => { undo.push(JSON.stringify(S.shapes)); if (undo.length > 100) undo.shift(); redo.length = 0; };
    let saveT; const changed = () => { clearTimeout(saveT); saveT = setTimeout(() => JE.store.setDraft('draw2d', { id, title, data: S, type: 'draw2d' }), 400); };

    const cv = h('canvas'), wrap = h('div', { class: 'cadwrap' }, cv), status = h('div', { class: 'status' }, '');
    const ctx = cv.getContext('2d');
    const size = () => { const w = Math.max(300, wrap.clientWidth || el.clientWidth - 4), hh = Math.max(380, Math.min(720, window.innerHeight - 300)), r = window.devicePixelRatio || 1; cv.style.width = w + 'px'; cv.style.height = hh + 'px'; cv.width = w * r; cv.height = hh * r; ctx.setTransform(r, 0, 0, r, 0, 0); cv.cssW = w; cv.cssH = hh; };
    const tx = () => S.view;
    const toW = (px, py) => ({ x: (px - S.view.ox) / S.view.z, y: (S.view.oy - py) / S.view.z });
    const toS = (x, y) => ({ x: S.view.ox + x * S.view.z, y: S.view.oy - y * S.view.z });
    const mkSnap = (p, ref) => {
      let q = { x: p.x, y: p.y };
      if (S.osnap) { const tol = 9 / S.view.z; let best = tol; S.shapes.forEach((s) => { const pp = s.t === 'line' || s.t === 'rect' ? [[s.x1, s.y1], [s.x2, s.y2]] : s.t === 'circle' ? [[s.x, s.y]] : s.t === 'poly' ? s.pts : s.t === 'text' ? [[s.x, s.y]] : []; pp.forEach((c) => { const d = Math.hypot(c[0] - p.x, c[1] - p.y); if (d < best) { best = d; q = { x: c[0], y: c[1] }; } }); }); if (best < tol) return q; }
      if (S.snap && S.grid > 0) q = { x: Math.round(q.x / S.grid) * S.grid, y: Math.round(q.y / S.grid) * S.grid };
      if (ref && (S.ortho || shiftDown)) { if (Math.abs(q.x - ref.x) > Math.abs(q.y - ref.y)) q.y = ref.y; else q.x = ref.x; }
      return q;
    };
    let shiftDown = false;
    const style = () => ({ c: S.color, w: S.lw, d: S.dash });
    const hit = (s, p) => {
      if (s.t === 'line') return dSeg(p.x, p.y, s.x1, s.y1, s.x2, s.y2);
      if (s.t === 'rect') { const a = [[s.x1, s.y1, s.x2, s.y1], [s.x2, s.y1, s.x2, s.y2], [s.x2, s.y2, s.x1, s.y2], [s.x1, s.y2, s.x1, s.y1]]; return Math.min(...a.map((l) => dSeg(p.x, p.y, ...l))); }
      if (s.t === 'circle') return Math.abs(Math.hypot(p.x - s.x, p.y - s.y) - s.r);
      if (s.t === 'poly') { let m = 1e18; const n = s.pts.length; for (let i = 0; i < (s.closed ? n : n - 1); i++) m = Math.min(m, dSeg(p.x, p.y, s.pts[i][0], s.pts[i][1], s.pts[(i + 1) % n][0], s.pts[(i + 1) % n][1])); return m; }
      if (s.t === 'text') { const w = s.s.length * s.h * 0.6; const dx = Math.max(s.x - p.x, 0, p.x - (s.x + w)), dy = Math.max(s.y - p.y, 0, p.y - (s.y + s.h)); return Math.hypot(dx, dy); }
      if (s.t === 'dim') { const d = dimPrims(s, S.textSize); return Math.min(...d.lines.map((l) => dSeg(p.x, p.y, ...l)), Math.hypot(p.x - d.text.x, p.y - d.text.y) * 0.6); }
      return 1e18;
    };
    const pick = (p) => { const tol = 8 / S.view.z; let best = tol, f = null; for (let i = S.shapes.length - 1; i >= 0; i--) { const d = hit(S.shapes[i], p); if (d < best) { best = d; f = S.shapes[i]; } } return f; };
    const move = (s, dx, dy) => {
      ['x', 'x1', 'x2', 'ox'].forEach((k) => { if (k in s) s[k] += dx; }); ['y', 'y1', 'y2', 'oy'].forEach((k) => { if (k in s) s[k] += dy; });
      if (s.pts) s.pts = s.pts.map((q) => [q[0] + dx, q[1] + dy]);
    };
    const preview = () => {
      if (!pts.length) return [];
      const a = pts[0], st = style();
      if (tool === 'line') return [{ t: 'line', x1: a.x, y1: a.y, x2: cur.x, y2: cur.y, ...st }];
      if (tool === 'rect') return [{ t: 'rect', x1: a.x, y1: a.y, x2: cur.x, y2: cur.y, ...st }];
      if (tool === 'circle') return [{ t: 'circle', x: a.x, y: a.y, r: Math.hypot(cur.x - a.x, cur.y - a.y), ...st }];
      if (tool === 'dim') return pts.length === 1 ? [{ t: 'line', x1: a.x, y1: a.y, x2: cur.x, y2: cur.y, c: '#0b5cad', w: 1, d: 'dash' }] : [{ t: 'dim', x1: a.x, y1: a.y, x2: pts[1].x, y2: pts[1].y, ox: cur.x, oy: cur.y, h: S.textSize, ...st }];
      return [];
    };
    function redraw() {
      const w = cv.cssW, hh = cv.cssH; ctx.clearRect(0, 0, w, hh); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, hh);
      const v = S.view;
      if (S.showGrid && S.grid > 0) {
        let step = S.grid; while (step * v.z < 10) step *= 5;
        const a = toW(0, hh), b = toW(w, 0); ctx.lineWidth = 1; ctx.strokeStyle = '#e6e9ee'; ctx.beginPath();
        for (let x = Math.floor(a.x / step) * step; x <= b.x; x += step) { const sx = toS(x, 0).x; ctx.moveTo(sx, 0); ctx.lineTo(sx, hh); }
        for (let y = Math.floor(a.y / step) * step; y <= b.y; y += step) { const sy = toS(0, y).y; ctx.moveTo(0, sy); ctx.lineTo(w, sy); }
        ctx.stroke(); ctx.strokeStyle = '#b8c2d0'; ctx.beginPath(); const o = toS(0, 0); ctx.moveTo(o.x, 0); ctx.lineTo(o.x, hh); ctx.moveTo(0, o.y); ctx.lineTo(w, o.y); ctx.stroke();
      }
      drawScene(ctx, S.shapes, v, { sel, defH: S.textSize });
      drawScene(ctx, preview(), v, { ghost: true, defH: S.textSize });
      if (['line', 'rect', 'circle', 'dim', 'sym', 'text'].includes(tool)) { const p = toS(cur.x, cur.y); ctx.strokeStyle = '#e67e22'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.stroke(); }
      let extra = ''; if (pts.length && cur) { const a = pts[pts.length - 1]; extra = `   |   length ${fmt(Math.hypot(cur.x - a.x, cur.y - a.y))} ${S.unit}`; }
      status.textContent = `x ${fmt(cur.x)}  y ${fmt(cur.y)} ${S.unit}${extra}   |   tool: ${tool}   |   ${hintFor()}`;
    }
    const hintFor = () => ({ select: 'click to select, drag to move, Delete to remove', pan: 'drag to pan; wheel to zoom', line: 'click points; Esc / right-click ends', rect: 'click two corners', circle: 'click centre, then a point on the circle', text: 'click to place text', dim: 'click two points, then the dimension-line position', sym: 'click to place symbol', erase: 'click an item to delete' }[tool]);

    /* ---- pointer handling ---- */
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId); const { px, py } = pos(e);
      if (e.button === 2) { pts = []; redraw(); return; }
      if (tool === 'pan' || e.button === 1 || spaceDown) { pan = { px, py, ox: S.view.ox, oy: S.view.oy }; return; }
      const raw = toW(px, py), ref = pts.length ? pts[pts.length - 1] : null, p = mkSnap(raw, ref); cur = p;
      if (tool === 'select') { sel = pick(raw); if (sel) { push(); drag = { x: raw.x, y: raw.y }; } redraw(); return; }
      if (tool === 'erase') { const s = pick(raw); if (s) { push(); S.shapes.splice(S.shapes.indexOf(s), 1); changed(); } redraw(); return; }
      if (tool === 'text') { const t = prompt('Text:'); if (t) { push(); S.shapes.push({ t: 'text', x: p.x, y: p.y, s: t, h: S.textSize, c: S.color }); changed(); } redraw(); return; }
      if (tool === 'sym') { push(); SYMS[symKey][1](S.symSize).forEach((s) => { const c = JSON.parse(JSON.stringify(s)); move(c, p.x, p.y); Object.assign(c, { c: S.color, w: S.lw }); if (c.t === 'text') c.c = S.color; S.shapes.push(c); }); changed(); redraw(); return; }
      pts.push(p);
      const st = style();
      if (tool === 'line' && pts.length === 2) { push(); S.shapes.push({ t: 'line', x1: pts[0].x, y1: pts[0].y, x2: p.x, y2: p.y, ...st }); pts = [p]; changed(); }
      else if (tool === 'rect' && pts.length === 2) { push(); S.shapes.push({ t: 'rect', x1: pts[0].x, y1: pts[0].y, x2: p.x, y2: p.y, ...st }); pts = []; changed(); }
      else if (tool === 'circle' && pts.length === 2) { const r = Math.hypot(p.x - pts[0].x, p.y - pts[0].y); if (r > 0) { push(); S.shapes.push({ t: 'circle', x: pts[0].x, y: pts[0].y, r, ...st }); changed(); } pts = []; }
      else if (tool === 'dim' && pts.length === 3) { push(); S.shapes.push({ t: 'dim', x1: pts[0].x, y1: pts[0].y, x2: pts[1].x, y2: pts[1].y, ox: p.x, oy: p.y, h: S.textSize, c: S.color }); pts = []; changed(); }
      redraw();
    });
    cv.addEventListener('pointermove', (e) => {
      const { px, py } = pos(e);
      if (pan) { S.view.ox = pan.ox + (px - pan.px); S.view.oy = pan.oy + (py - pan.py); redraw(); return; }
      const raw = toW(px, py); cur = mkSnap(raw, pts.length ? pts[pts.length - 1] : null);
      if (drag) { move(sel, raw.x - drag.x, raw.y - drag.y); drag = { x: raw.x, y: raw.y }; }
      redraw();
    });
    const up = () => { if (drag) changed(); drag = null; if (pan) changed(); pan = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const { px, py } = pos(e), w0 = toW(px, py), f = e.deltaY < 0 ? 1.15 : 1 / 1.15; S.view.z = Math.max(0.0005, Math.min(50, S.view.z * f)); S.view.ox = px - w0.x * S.view.z; S.view.oy = py + w0.y * S.view.z; changed(); redraw(); }, { passive: false });
    JE._drawKey = (e) => {
      if (!cv.isConnected) return; if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName)) return;
      if (e.type === 'keydown') {
        if (e.key === ' ') spaceDown = true; shiftDown = e.shiftKey;
        if (e.key === 'Escape') { pts = []; sel = null; redraw(); }
        else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { push(); S.shapes.splice(S.shapes.indexOf(sel), 1); sel = null; changed(); redraw(); e.preventDefault(); }
        else if (e.ctrlKey && e.key.toLowerCase() === 'z') { doUndo(); e.preventDefault(); } else if (e.ctrlKey && e.key.toLowerCase() === 'y') { doRedo(); e.preventDefault(); }
      }
    };
    window.addEventListener('keydown', JE._drawKey);
    window.addEventListener('keyup', (e) => { if (e.key === ' ') spaceDown = false; shiftDown = e.shiftKey; });
    const doUndo = () => { if (!undo.length) return; redo.push(JSON.stringify(S.shapes)); S.shapes = JSON.parse(undo.pop()); sel = null; changed(); redraw(); };
    const doRedo = () => { if (!redo.length) return; undo.push(JSON.stringify(S.shapes)); S.shapes = JSON.parse(redo.pop()); sel = null; changed(); redraw(); };
    const fit = () => { const b = bounds(S.shapes, S.textSize), z = Math.min(cv.cssW / (b.x2 - b.x1), cv.cssH / (b.y2 - b.y1)); S.view.z = z; S.view.ox = -b.x1 * z + (cv.cssW - (b.x2 - b.x1) * z) / 2; S.view.oy = b.y2 * z + (cv.cssH - (b.y2 - b.y1) * z) / 2; changed(); redraw(); };

    /* ---- toolbar ---- */
    const toolBtns = {};
    const TOOLS = [['select', '↖ Select'], ['pan', '✋ Pan'], ['line', '╱ Line'], ['rect', '▭ Rect'], ['circle', '◯ Circle'], ['text', 'A Text'], ['dim', '↔ Dim'], ['sym', '⚙ Symbol'], ['erase', '✕ Erase']];
    const setTool = (t) => { tool = t; pts = []; Object.entries(toolBtns).forEach(([k, b]) => b.classList.toggle('on', k === t)); redraw(); };
    TOOLS.forEach(([k, l]) => { toolBtns[k] = h('button', { class: 'btn sm' + (k === tool ? ' on' : ''), onclick: () => setTool(k) }, l); });
    const numIn = (key, w, min) => h('input', { type: 'number', value: S[key], min: min || 0, oninput: (e) => { S[key] = JE.num(e.target.value) || S[key]; changed(); redraw(); } });
    const chk = (label, key) => h('label', null, h('input', { type: 'checkbox', checked: S[key], onchange: (e) => { S[key] = e.target.checked; changed(); redraw(); } }), label);
    const applySel = (k, v) => { S[k === 'c' ? 'color' : k === 'w' ? 'lw' : 'dash'] = v; if (sel) { sel[k] = v; changed(); } redraw(); };
    const colorIn = h('input', { type: 'color', value: S.color, oninput: (e) => applySel('c', e.target.value) });
    const lwSel = JE.ui.select([['0.8', 'Thin'], ['1.5', 'Normal'], ['3', 'Thick'], ['5', 'Heavy (pipe)']], String(S.lw), (v) => applySel('w', +v));
    const dashSel = JE.ui.select([['solid', 'Solid'], ['dash', 'Dashed'], ['dashdot', 'Centre line']], S.dash, (v) => applySel('d', v));
    const symSel = JE.ui.select(Object.entries(SYMS).map(([k, v]) => [k, v[0]]), symKey, (v) => { symKey = v; setTool('sym'); });
    const tools1 = h('div', { class: 'tools' }, Object.values(toolBtns), h('span', { class: 'sep' }), h('button', { class: 'btn sm', onclick: doUndo }, '↶ Undo'), h('button', { class: 'btn sm', onclick: doRedo }, '↷ Redo'), h('button', { class: 'btn sm', onclick: fit }, '⛶ Fit'),
      h('button', { class: 'btn sm danger', onclick: () => { if (confirm('Delete everything on this drawing?')) { push(); S.shapes = []; sel = null; changed(); redraw(); } } }, 'Clear'));
    const tools2 = h('div', { class: 'tools' }, colorIn, lwSel, dashSel, h('span', { class: 'sep' }), h('label', null, 'Grid', numIn('grid', 60, 1)), chk('Show', 'showGrid'), chk('Snap grid', 'snap'), chk('Snap points', 'osnap'), chk('Ortho (Shift)', 'ortho'),
      h('span', { class: 'sep' }), h('label', null, 'Text ht', numIn('textSize', 60, 1)), h('label', null, 'Symbol', symSel), h('label', null, 'size', numIn('symSize', 60, 1)),
      h('label', null, 'Unit', h('input', { type: 'text', value: S.unit, style: { width: '50px' }, oninput: (e) => { S.unit = e.target.value; changed(); redraw(); } })));
    const tbIn = (k, l, type) => JE.ui.field(l, h('input', { type: type || 'text', value: S.tb[k] || '', oninput: (e) => { S.tb[k] = e.target.value; changed(); } }));
    const tbCard = h('details', { class: 'card' }, h('summary', null, 'Title block (printed on exports)'), h('div', { class: 'row3' }, tbIn('project', 'Project'), tbIn('title', 'Drawing title'), tbIn('scale', 'Scale (note)')), h('div', { class: 'row3' }, tbIn('drawn', 'Drawn by'), tbIn('checked', 'Checked by'), tbIn('date', 'Date', 'date')), tbIn('sheet', 'Sheet'));

    const name = () => JE.safeName(title || S.tb.title || 'drawing');
    const blobOf = (txt, type) => new Blob([txt], { type });
    const bar = JE.recBar({ type: 'draw2d', id: () => id, title: () => title, setTitle: (v) => { title = v; changed(); }, auto: () => '2D – ' + (S.tb.title || 'Sketch'), data: () => S,
      extra: [['⬇ PNG', () => sheetCanvas(S).toBlob((b) => JE.download(b, name() + '.png'))], ['⬇ SVG', () => JE.download(blobOf(toSVG(S), 'image/svg+xml'), name() + '.svg')], ['⬇ DXF', () => JE.download(blobOf(toDXF(S), 'application/dxf'), name() + '.dxf')],
        ['⬇ Word', async () => JE.download(await JE.doc.docx(sheetDoc()), name() + '.docx')], ['⬇ PDF', () => JE.doc.pdf(sheetDoc(), name() + '.pdf')]] });
    const sheetDoc = () => ({ blocks: [...JE.officeHeader(), { t: 'sp', n: 0.4 }, JE.imgBlock(sheetCanvas(S))] });

    el.append(h('h1', null, '2D Drawing / Sketch'), h('p', { class: 'sub' }, 'Draft layouts, pipe / duct routing and sketches to scale. Snap to grid or endpoints; dimensions measure automatically. Export DXF to continue in AutoCAD / LibreCAD.'), bar, tools1, tools2, wrap, status, tbCard);
    size(); setTool('select'); if (!rec && !S.shapes.length) { /* keep default view */ } else if (S.shapes.length && !(rec || JE.store.getDraft('draw2d'))) fit(); redraw();
    window.addEventListener('resize', () => { if (cv.isConnected) { size(); redraw(); } });
  }

  JE.register({ id: 'draw2d', title: '2D Drawing', icon: '✏️', group: 'Drawing', desc: 'Sketch layouts to scale with dimensions and mechanical symbols; export PNG / SVG / DXF / Word / PDF.', render });
  JE._draw2d = { dimPrims, bounds, toDXF, toSVG, SYMS };
})();
