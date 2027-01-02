/* mod-draw2d.js – 2D sketch / drafting editor (lines, rectangles, circles, text, dimensions, mechanical symbols)
   Exports: PNG / Word / PDF as an A4 landscape sheet with title block; SVG and DXF (opens in AutoCAD / LibreCAD). Saves to device / GitHub. */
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
  const textCorners = (s) => { const w = s.s.length * s.h * 0.6, co = Math.cos(s.a || 0), si = Math.sin(s.a || 0); return [[0, 0], [w, 0], [w, s.h], [0, s.h]].map((p) => [s.x + p[0] * co - p[1] * si, s.y + p[0] * si + p[1] * co]); };
  const pictures = {};
  const picture = (src, onload) => { let p = pictures[src]; if (!p) { p = pictures[src] = new Image(); if (onload) p.onload = onload; p.src = src; } return p; };
  function bounds(shapes, defH, u) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    const add = (x, y) => { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); };
    if (u) { add(u.x, u.y); add(u.x + u.w, u.y + u.h); }
    shapes.forEach((s) => {
      if (s.t === 'line' || s.t === 'rect') { add(s.x1, s.y1); add(s.x2, s.y2); }
      else if (s.t === 'circle') { add(s.x - s.r, s.y - s.r); add(s.x + s.r, s.y + s.r); }
      else if (s.t === 'poly') s.pts.forEach((p) => add(p[0], p[1]));
      else if (s.t === 'text') textCorners(s).forEach((p) => add(p[0], p[1]));
      else if (s.t === 'dim') { const d = dimPrims(s, defH); d.lines.forEach((l) => { add(l[0], l[1]); add(l[2], l[3]); }); add(d.text.x, d.text.y); }
    });
    if (!isFinite(x1)) return { x1: 0, y1: 0, x2: 1000, y2: 700 };
    const m = (Math.max(x2 - x1, y2 - y1) || 100) * 0.06;
    return { x1: x1 - m, y1: y1 - m, x2: x2 + m, y2: y2 + m };
  }

  /* ---- box selection: is the shape wholly inside the box (window), or merely touched by it (crossing)? ---- */
  const segments = (s, defH) => {
    if (s.t === 'line') return [[s.x1, s.y1, s.x2, s.y2]];
    if (s.t === 'dim') return dimPrims(s, defH).lines;
    const pts = s.t === 'rect' ? [[s.x1, s.y1], [s.x2, s.y1], [s.x2, s.y2], [s.x1, s.y2]] : s.t === 'poly' ? s.pts : s.t === 'text' ? textCorners(s) : [];
    const closed = s.t !== 'poly' || s.closed;
    return pts.slice(0, closed ? pts.length : -1).map((a, i) => { const b = pts[(i + 1) % pts.length]; return [a[0], a[1], b[0], b[1]]; });
  };
  function segHitsBox([x1, y1, x2, y2], b) { // Liang–Barsky clipping
    let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
    return [[-dx, x1 - b.x1], [dx, b.x2 - x1], [-dy, y1 - b.y1], [dy, b.y2 - y1]].every(([p, q]) => {
      if (!p) return q >= 0;
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      return t0 <= t1;
    });
  }
  function inBox(s, b, crossing, defH) {
    const inside = (x, y) => x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2;
    if (s.t === 'circle') {
      if (!crossing) return inside(s.x - s.r, s.y - s.r) && inside(s.x + s.r, s.y + s.r);
      const near = Math.hypot(Math.max(b.x1 - s.x, 0, s.x - b.x2), Math.max(b.y1 - s.y, 0, s.y - b.y2));
      const far = Math.hypot(Math.max(s.x - b.x1, b.x2 - s.x), Math.max(s.y - b.y1, b.y2 - s.y));
      return near <= s.r && far >= s.r;
    }
    const sg = segments(s, defH), txt = s.t === 'dim' ? dimPrims(s, defH).text : null;
    if (!crossing) return sg.every((l) => inside(l[0], l[1]) && inside(l[2], l[3])) && (!txt || inside(txt.x, txt.y));
    return sg.some((l) => segHitsBox(l, b)) || !!(txt && inside(txt.x, txt.y));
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

  /* ---- medical oxygen (PSA / manifold) plant symbols – schematic, not equipment dimensions ---- */
  (function () {
    const L = (k, x1, y1, x2, y2) => ({ t: 'line', x1: x1 * k, y1: y1 * k, x2: x2 * k, y2: y2 * k });
    const R = (k, x1, y1, x2, y2) => ({ t: 'rect', x1: x1 * k, y1: y1 * k, x2: x2 * k, y2: y2 * k });
    const C = (k, x, y, r) => ({ t: 'circle', x: x * k, y: y * k, r: r * k });
    const P = (k, pts, closed) => ({ t: 'poly', closed: !!closed, pts: pts.map((p) => [p[0] * k, p[1] * k]) });
    const T = (k, s, x, y, hh) => ({ t: 'text', x: (x - s.length * hh * 0.31) * k, y: y * k, s, h: hh * k }); // centred on x
    /* vertical pressure vessel with dished ends */
    const vessel = (k, x, w, hh) => [P(k, [[x - w, -hh], [x - w, hh], [x - w * 0.6, hh + w * 0.45], [x, hh + w * 0.6], [x + w * 0.6, hh + w * 0.45], [x + w, hh], [x + w, -hh], [x + w * 0.6, -hh - w * 0.45], [x, -hh - w * 0.6], [x - w * 0.6, -hh - w * 0.45]], true)];
    const cylinder = (k, x) => [R(k, x - 0.3, -1.2, x + 0.3, 0.6), P(k, [[x - 0.3, 0.6], [x - 0.15, 0.85], [x + 0.15, 0.85], [x + 0.3, 0.6]]), R(k, x - 0.1, 0.85, x + 0.1, 1.05)];
    const inline = (k, a) => [L(k, -1.4, 0, -a, 0), L(k, a, 0, 1.4, 0)];
    const add = (key, name, fn) => { SYMS['o2_' + key] = ['O2: ' + name, fn]; };

    add('comp', 'Air compressor', (k) => [R(k, -2, -1.2, 2, 1.2), C(k, 0, 0, 0.9), L(k, -0.75, 0.5, 0.85, 0.3), L(k, -0.75, -0.5, 0.85, -0.3), T(k, 'COMPRESSOR', 0, -1.75, 0.4)]);
    add('airrec', 'Air receiver', (k) => [...vessel(k, 0, 0.8, 1.4), T(k, 'AIR', 0, 0.1, 0.4), T(k, 'RECEIVER', 0, -0.5, 0.25)]);
    add('dryer', 'Refrigerated air dryer', (k) => [R(k, -1.5, -1, 1.5, 1), L(k, -1.5, -1, 1.5, 1), T(k, 'DRYER', 0, -1.55, 0.4)]);
    add('filter', 'Air filter (pre / fine / carbon)', (k) => [P(k, [[0, 0.8], [0.8, 0], [0, -0.8], [-0.8, 0]], true), L(k, 0, 0.8, 0, -0.8), ...inline(k, 0.8), T(k, 'F', 0.35, -0.2, 0.4)]);
    add('psa', 'PSA oxygen generator (twin towers)', (k) => [...vessel(k, -1, 0.7, 1.4), ...vessel(k, 1, 0.7, 1.4), L(k, -1, 1.82, -1, 2.3), L(k, 1, 1.82, 1, 2.3), L(k, -1, 2.3, 1, 2.3), L(k, -1, -1.82, -1, -2.3), L(k, 1, -1.82, 1, -2.3), L(k, -1, -2.3, 1, -2.3), T(k, 'A', -1, -0.2, 0.5), T(k, 'B', 1, -0.2, 0.5), T(k, 'PSA O2 GENERATOR', 0, -2.9, 0.4)]);
    add('rec', 'Oxygen receiver', (k) => [...vessel(k, 0, 0.8, 1.4), T(k, 'O2', 0, 0.1, 0.45), T(k, 'RECEIVER', 0, -0.5, 0.25)]);
    add('booster', 'Oxygen booster compressor', (k) => [C(k, 0, 0, 1), P(k, [[-0.5, 0.6], [0.7, 0], [-0.5, -0.6]], true), ...inline(k, 1), T(k, 'BOOSTER', 0, -1.6, 0.4)]);
    add('cyl', 'Oxygen cylinder', (k) => [...cylinder(k, 0), T(k, 'O2', 0, -0.5, 0.3)]);
    add('manifold', 'Cylinder manifold (2 x 5)', (k) => {
      const o = [L(k, -5, 1.4, 5, 1.4), R(k, -0.5, 1.15, 0.5, 1.65), L(k, 0, 1.65, 0, 2.2)];
      [-4.6, -3.7, -2.8, -1.9, -1, 1, 1.9, 2.8, 3.7, 4.6].forEach((x) => o.push(...cylinder(k, x), L(k, x, 1.05, x, 1.4)));
      return [...o, T(k, 'BANK A', -2.8, -1.9, 0.45), T(k, 'BANK B', 2.8, -1.9, 0.45)];
    });
    add('lmo', 'Liquid oxygen (LMO) tank', (k) => [...vessel(k, 0, 1.2, 2), L(k, -0.9, -2.45, -1.2, -3.2), L(k, 0.9, -2.45, 1.2, -3.2), L(k, -1.5, -3.2, 1.5, -3.2), T(k, 'LMO', 0, 0, 0.6)]);
    add('vap', 'Ambient vaporiser', (k) => [R(k, -1.5, -1.2, 1.5, 1.2), P(k, [[-1.5, -0.8], [-1, -0.8], [-1, 0.8], [-0.5, 0.8], [-0.5, -0.8], [0, -0.8], [0, 0.8], [0.5, 0.8], [0.5, -0.8], [1, -0.8], [1, 0.8], [1.5, 0.8]]), T(k, 'VAPORISER', 0, -1.75, 0.4)]);
    add('prs', 'Pressure reducing station', (k) => [P(k, [[-0.7, 0.4], [0.7, -0.4], [0.7, 0.4], [-0.7, -0.4]], true), L(k, 0, 0, 0, 0.7), P(k, [[-0.45, 0.7], [-0.25, 1.05], [0.25, 1.05], [0.45, 0.7]], true), ...inline(k, 0.7), T(k, 'PRS', 0, -1, 0.4)]);
    add('nrv', 'Non-return valve', (k) => [P(k, [[-0.6, 0.45], [0.6, 0], [-0.6, -0.45]], true), L(k, 0.6, 0.5, 0.6, -0.5), L(k, -1.4, 0, -0.6, 0), L(k, 0.6, 0, 1.4, 0)]);
    add('prv', 'Safety relief valve', (k) => [P(k, [[0, 0], [-0.35, -0.7], [0.35, -0.7]], true), P(k, [[0, 0], [0.7, 0.35], [0.7, -0.35]], true), P(k, [[0, 0], [-0.2, 0.2], [0.2, 0.45], [-0.2, 0.7], [0.2, 0.95]]), T(k, 'SRV', 0, -1.25, 0.35)]);
    add('pg', 'Pressure gauge', (k) => [C(k, 0, 0.9, 0.5), L(k, 0, 0, 0, 0.4), T(k, 'PG', 0, 0.75, 0.35)]);
    add('flow', 'Flow meter', (k) => [C(k, 0, 0, 0.6), ...inline(k, 0.6), T(k, 'FM', 0, -0.17, 0.4)]);
    add('analyser', 'Oxygen analyser', (k) => [R(k, -0.9, 0.5, 0.9, 1.6), L(k, 0, 0, 0, 0.5), T(k, 'O2 %', 0, 0.85, 0.4)]);
    add('bact', 'Bacterial filter', (k) => [C(k, 0, 0, 0.7), L(k, -0.5, -0.5, 0.5, 0.5), ...inline(k, 0.7), T(k, 'BF', 0, -1.25, 0.4)]);
    add('avsu', 'Area valve service unit', (k) => [R(k, -1.1, -0.8, 1.1, 0.8), P(k, [[-0.5, 0.3], [0.5, -0.3], [0.5, 0.3], [-0.5, -0.3]], true), L(k, -1.4, 0, -0.5, 0), L(k, 0.5, 0, 1.4, 0), T(k, 'AVSU', 0, -1.35, 0.4)]);
    add('outlet', 'Oxygen outlet (terminal unit)', (k) => [C(k, 0, 0, 0.5), C(k, 0, 0, 0.15), L(k, 0, 0.5, 0, 1), T(k, 'O2', 0, -1, 0.35)]);
    add('panel', 'Control panel / alarm', (k) => [R(k, -1.2, -0.8, 1.2, 0.8), C(k, -0.6, 0.3, 0.18), C(k, 0, 0.3, 0.18), C(k, 0.6, 0.3, 0.18), T(k, 'PANEL', 0, -0.45, 0.4)]);
  })();

  /* ---------- drawing ---------- */
  const dashOf = (d, k) => (d === 'dash' ? [8 * k, 5 * k] : d === 'dashdot' ? [14 * k, 4 * k, 2 * k, 4 * k] : []);
  function drawScene(ctx, shapes, tx, o = {}) {
    const k = o.k || 1, z = tx.z, X = (x) => tx.ox + x * z, Y = (y) => tx.oy - y * z, defH = o.defH || 100;
    const tri = (p) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath(); ctx.fill(); };
    const text = (str, x, y, hh, ang, center) => { ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(-(ang || 0)); ctx.font = Math.max(3, hh * z) + 'px "JE Latin Modern", serif'; ctx.textAlign = center ? 'center' : 'left'; ctx.fillText(str, 0, 0); ctx.restore(); };
    for (const s of shapes) {
      ctx.save();
      const col = o.sel && o.sel.has(s) ? '#e91e63' : s.c || '#000';
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = (s.w || 1.5) * k * (o.sel && o.sel.has(s) ? 1.6 : 1); ctx.setLineDash(dashOf(s.d, k)); ctx.lineJoin = 'round';
      if (o.ghost) { ctx.strokeStyle = '#0b5cad'; ctx.fillStyle = '#0b5cad'; ctx.setLineDash([6 * k, 4 * k]); }
      if (s.t === 'line') { ctx.beginPath(); ctx.moveTo(X(s.x1), Y(s.y1)); ctx.lineTo(X(s.x2), Y(s.y2)); ctx.stroke(); }
      else if (s.t === 'rect') { ctx.beginPath(); ctx.rect(X(Math.min(s.x1, s.x2)), Y(Math.max(s.y1, s.y2)), Math.abs(s.x2 - s.x1) * z, Math.abs(s.y2 - s.y1) * z); ctx.stroke(); }
      else if (s.t === 'circle') { ctx.beginPath(); ctx.arc(X(s.x), Y(s.y), Math.max(0.5, s.r * z), 0, Math.PI * 2); ctx.stroke(); }
      else if (s.t === 'poly') { ctx.beginPath(); s.pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); if (s.closed) ctx.closePath(); ctx.stroke(); }
      else if (s.t === 'text') text(s.s, s.x, s.y, s.h, s.a, false);
      else if (s.t === 'dim') {
        const d = dimPrims(s, defH); ctx.setLineDash([]); ctx.lineWidth = 1 * k;
        d.lines.forEach((l) => { ctx.beginPath(); ctx.moveTo(X(l[0]), Y(l[1])); ctx.lineTo(X(l[2]), Y(l[3])); ctx.stroke(); });
        d.tris.forEach(tri); text(d.text.s, d.text.x, d.text.y, d.text.h, d.text.ang, true);
      }
      ctx.restore();
    }
  }
  function toSVG(S) {
    const u = S.underlay && S.underlay.print ? S.underlay : null, b = bounds(S.shapes, S.textSize, u), W = b.x2 - b.x1, H = b.y2 - b.y1, Y = (y) => -y;
    const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x1} ${-b.y2} ${W} ${H}" width="${W < 400 || W > 1600 ? 1600 : W}" style="background:#fff">`];
    if (u) o.push(`<image x="${u.x}" y="${Y(u.y + u.h)}" width="${u.w}" height="${u.h}" opacity="${u.op}" preserveAspectRatio="none" href="${u.src}"/>`);
    const st = (s) => `stroke="${s.c || '#000'}" stroke-width="${(s.w || 1.5) * (W / 900)}" fill="none"${s.d === 'dash' ? ` stroke-dasharray="${W / 100} ${W / 160}"` : s.d === 'dashdot' ? ` stroke-dasharray="${W / 70} ${W / 200} ${W / 400} ${W / 200}"` : ''}`;
    const txt = (t, x, y, hh, ang, c, mid) => `<text x="${x}" y="${Y(y)}" font-size="${hh}" font-family="JE Latin Modern, Latin Modern Roman, serif" fill="${c}" ${mid ? 'text-anchor="middle"' : ''} transform="rotate(${-(ang || 0) * 180 / Math.PI} ${x} ${Y(y)})">${String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
    S.shapes.forEach((s) => {
      if (s.t === 'line') o.push(`<line x1="${s.x1}" y1="${Y(s.y1)}" x2="${s.x2}" y2="${Y(s.y2)}" ${st(s)}/>`);
      else if (s.t === 'rect') o.push(`<rect x="${Math.min(s.x1, s.x2)}" y="${Y(Math.max(s.y1, s.y2))}" width="${Math.abs(s.x2 - s.x1)}" height="${Math.abs(s.y2 - s.y1)}" ${st(s)}/>`);
      else if (s.t === 'circle') o.push(`<circle cx="${s.x}" cy="${Y(s.y)}" r="${s.r}" ${st(s)}/>`);
      else if (s.t === 'poly') o.push(`<${s.closed ? 'polygon' : 'polyline'} points="${s.pts.map((p) => p[0] + ',' + Y(p[1])).join(' ')}" ${st(s)}/>`);
      else if (s.t === 'text') o.push(txt(s.s, s.x, s.y, s.h, s.a, s.c || '#000'));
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
      else if (s.t === 'text') text(s.s, s.x, s.y, s.h, s.a);
      else if (s.t === 'dim') { const d = dimPrims(s, S.textSize); d.lines.forEach((l) => line(l[0], l[1], l[2], l[3])); d.tris.forEach((t) => { line(t[0][0], t[0][1], t[1][0], t[1][1]); line(t[0][0], t[0][1], t[2][0], t[2][1]); }); text(d.text.s, d.text.x, d.text.y, d.text.h, d.text.ang); }
    });
    o.push('0', 'ENDSEC', '0', 'EOF'); return o.join('\n');
  }
  /* ---- A4 landscape sheet (297 x 210 mm) with a title block that can be typed freely ---- */
  const PXMM = 10; // canvas pixels per mm (254 dpi)
  const TB_CELLS = [['project', 'PROJECT'], ['title', 'TITLE'], ['scale', 'SCALE'], ['sheet', 'SHEET'], ['drawn', 'DRAWN BY'], ['checked', 'CHECKED BY'], ['date', 'DATE'], ['office', 'OFFICE']];
  const officeName = () => JE.settings.office.line2 || JE.settings.office.line1 || '';
  function tbCells(S) {
    const tb = S.tb || {}, labels = tb.labels || {};
    return TB_CELLS.map(([k, def]) => {
      let v = tb[k] || '';
      if (k === 'office' && !v) v = officeName();
      if (k === 'date') v = JE.dmy(v);
      if (k === 'scale' && v && S.unit) v += '   (units: ' + S.unit + ')';
      return [labels[k] ?? def, tb.hand ? '' : String(v)];
    });
  }
  /* wrap a value inside its cell, reducing the type size until the whole text fits */
  function cellText(ctx, text, x, y, w, hh) {
    let size = 40, lines;
    for (; size >= 14; size -= 2) {
      ctx.font = 'bold ' + size + 'px "JE Latin Modern", serif';
      lines = [''];
      text.split(/\s+/).filter(Boolean).forEach((word) => {
        const i = lines.length - 1, next = lines[i] ? lines[i] + ' ' + word : word;
        if (ctx.measureText(next).width <= w || !lines[i]) lines[i] = next; else lines.push(word);
      });
      if (lines.length * size * 1.15 <= hh && lines.every((l) => ctx.measureText(l).width <= w)) break;
    }
    size = Math.max(size, 14);
    lines.forEach((l, i) => ctx.fillText(l, x, y + size + i * size * 1.15, w));
  }
  function sheetCanvas(S) {
    const mm = (v) => v * PXMM, u = S.underlay && S.underlay.print ? S.underlay : null, b = bounds(S.shapes, S.textSize, u), bw = b.x2 - b.x1, bh = b.y2 - b.y1;
    const cv = document.createElement('canvas'); cv.width = mm(297); cv.height = mm(210);
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    const M = mm(8), TBH = mm(34), PAD = mm(3), W = cv.width - 2 * M, tbY = cv.height - M - TBH;
    const dW = W - 2 * PAD, dH = tbY - M - 2 * PAD, z = Math.min(dW / bw, dH / bh);
    const T = { ox: M + PAD + (dW - bw * z) / 2 - b.x1 * z, oy: M + PAD + (dH - bh * z) / 2 + b.y2 * z, z };
    ctx.save(); ctx.beginPath(); ctx.rect(M, M, W, tbY - M); ctx.clip();
    if (u) { const im = picture(u.src); if (im.complete && im.width) { ctx.globalAlpha = u.op; ctx.drawImage(im, T.ox + u.x * z, T.oy - (u.y + u.h) * z, u.w * z, u.h * z); ctx.globalAlpha = 1; } }
    drawScene(ctx, S.shapes, T, { k: 2.4, defH: S.textSize });
    ctx.restore();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.strokeRect(M, M, W, cv.height - 2 * M);
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(M, tbY); ctx.lineTo(M + W, tbY);
    const cw = W / 4, ch = TBH / 2;
    ctx.moveTo(M, tbY + ch); ctx.lineTo(M + W, tbY + ch);
    for (let i = 1; i < 4; i++) { ctx.moveTo(M + i * cw, tbY); ctx.lineTo(M + i * cw, tbY + TBH); }
    ctx.stroke(); ctx.textAlign = 'left';
    tbCells(S).forEach(([label, value], i) => {
      const x = M + (i % 4) * cw + mm(2), y = tbY + Math.floor(i / 4) * ch;
      ctx.fillStyle = '#555'; ctx.font = '24px "JE Latin Modern", serif'; ctx.fillText(label, x, y + mm(3.8), cw - mm(4));
      ctx.fillStyle = '#000'; cellText(ctx, value, x, y + mm(4.8), cw - mm(4), ch - mm(5.8));
    });
    return cv;
  }
  async function sheetDocx(S) {
    const X = window.docx;
    if (!X) throw new Error('Word export library not loaded (check internet connection and reload).');
    const bin = atob(sheetCanvas(S).toDataURL('image/png').split(',')[1]), data = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    const px = (mm) => Math.round((mm / 25.4) * 96);
    return X.Packer.toBlob(new X.Document({ sections: [{
      properties: { page: { size: { width: 11906, height: 16838, orientation: X.PageOrientation.LANDSCAPE }, margin: { top: 283, bottom: 283, left: 283, right: 283, header: 0, footer: 0 } } },
      children: [new X.Paragraph({ alignment: X.AlignmentType.CENTER, children: [new X.ImageRun({ data, transformation: { width: px(281), height: px((281 * 210) / 297) } })] })]
    }] }));
  }
  function sheetPDF(S, filename) {
    if (!window.jspdf) throw new Error('PDF library not loaded (check internet connection and reload).');
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
    pdf.addImage(sheetCanvas(S).toDataURL('image/png'), 'PNG', 0, 0, 297, 210, undefined, 'FAST');
    pdf.save(filename);
  }

  /* ---------- the editor page ---------- */
  const nice = (v) => { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return +((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p).toPrecision(1); };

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
    let tool = 'select', pts = [], cur = { x: 0, y: 0 }, drag = null, box = null, pan = null, symKey = 'valve', spaceDown = false;
    const sel = new Set();
    const deleteSel = () => { if (!sel.size) return JE.toast('Nothing is selected. Drag a box around the items first.'); push(); S.shapes = S.shapes.filter((s) => !sel.has(s)); sel.clear(); changed(); redraw(); };
    const undo = [], redo = [];
    const push = () => { undo.push(JSON.stringify(S.shapes)); while (undo.length > 100 || (undo.length > 3 && undo.reduce((a, x) => a + x.length, 0) > 3e7)) undo.shift(); redo.length = 0; };
    let saveT, warned = false, showSheet = () => {}; const changed = () => { showSheet(); clearTimeout(saveT); saveT = setTimeout(() => {
      if (!JE.store.setDraft('draw2d', { id, title, data: S, type: 'draw2d' }) && !warned) { warned = true; JE.toast('Drawing is too large to auto-save in this browser. Export DXF before leaving this page.', 'err'); }
    }, 400); };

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
      if (s.t === 'text') { const w = s.s.length * s.h * 0.6, co = Math.cos(s.a || 0), si = Math.sin(s.a || 0), lx = (p.x - s.x) * co + (p.y - s.y) * si, ly = (p.y - s.y) * co - (p.x - s.x) * si; return Math.hypot(Math.max(-lx, 0, lx - w), Math.max(-ly, 0, ly - s.h)); }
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
      const v = S.view, u = S.underlay;
      if (u) { const im = picture(u.src, () => redraw()); if (im.complete && im.width) { const o = toS(u.x, u.y + u.h); ctx.globalAlpha = u.op; ctx.drawImage(im, o.x, o.y, u.w * v.z, u.h * v.z); ctx.globalAlpha = 1; } }
      if (S.showGrid && S.grid > 0) {
        let step = S.grid; while (step * v.z < 10) step *= 5;
        const a = toW(0, hh), b = toW(w, 0); ctx.lineWidth = 1; ctx.strokeStyle = '#e6e9ee'; ctx.beginPath();
        for (let x = Math.floor(a.x / step) * step; x <= b.x; x += step) { const sx = toS(x, 0).x; ctx.moveTo(sx, 0); ctx.lineTo(sx, hh); }
        for (let y = Math.floor(a.y / step) * step; y <= b.y; y += step) { const sy = toS(0, y).y; ctx.moveTo(0, sy); ctx.lineTo(w, sy); }
        ctx.stroke(); ctx.strokeStyle = '#b8c2d0'; ctx.beginPath(); const o = toS(0, 0); ctx.moveTo(o.x, 0); ctx.lineTo(o.x, hh); ctx.moveTo(0, o.y); ctx.lineTo(w, o.y); ctx.stroke();
      }
      drawScene(ctx, S.shapes, v, { sel, defH: S.textSize });
      drawScene(ctx, preview(), v, { ghost: true, defH: S.textSize });
      if (box) {
        const a = toS(box.x1, box.y1), b = toS(box.x2, box.y2), crossing = box.x2 < box.x1;
        ctx.save(); ctx.strokeStyle = crossing ? '#2e7d32' : '#0b5cad'; ctx.fillStyle = crossing ? 'rgba(46,125,50,.10)' : 'rgba(11,92,173,.10)'; ctx.lineWidth = 1; ctx.setLineDash(crossing ? [6, 4] : []);
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.restore();
      }
      if (['line', 'rect', 'circle', 'dim', 'sym', 'text', 'calib'].includes(tool)) { const p = toS(cur.x, cur.y); ctx.strokeStyle = '#e67e22'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.stroke(); }
      let extra = ''; if (pts.length && cur) { const a = pts[pts.length - 1]; extra = `   |   length ${fmt(Math.hypot(cur.x - a.x, cur.y - a.y))} ${S.unit}`; }
      status.textContent = `x ${fmt(cur.x)}  y ${fmt(cur.y)} ${S.unit}${extra}   |   tool: ${tool}${sel.size ? '   |   ' + sel.size + ' selected' : ''}   |   ${hintFor()}`;
    }
    const hintFor = () => ({ select: 'drag a box to select (left→right: wholly inside, right→left: touching); Shift adds; Delete removes', pan: 'drag to pan; wheel to zoom', line: 'click points; Esc / right-click ends', rect: 'click two corners', circle: 'click centre, then a point on the circle', text: 'click to place text', dim: 'click two points, then the dimension-line position', sym: 'click to place symbol', erase: 'click an item to delete', calib: 'click the two ends of a known length on the background' }[tool]);

    /* ---- pointer handling ---- */
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId); const { px, py } = pos(e);
      if (e.button === 2) { pts = []; box = null; redraw(); return; }
      if (tool === 'pan' || e.button === 1 || spaceDown) { pan = { px, py, ox: S.view.ox, oy: S.view.oy }; return; }
      const raw = toW(px, py), ref = pts.length ? pts[pts.length - 1] : null, p = mkSnap(raw, ref); cur = p;
      if (tool === 'select') {
        const s = pick(raw), add = e.shiftKey || e.ctrlKey || e.metaKey;
        if (!s) { box = { x1: raw.x, y1: raw.y, x2: raw.x, y2: raw.y, add }; }
        else if (add) { if (!sel.delete(s)) sel.add(s); }
        else { if (!sel.has(s)) { sel.clear(); sel.add(s); } drag = { x: raw.x, y: raw.y, moved: false }; }
        redraw(); return;
      }
      if (tool === 'erase') { const s = pick(raw); if (s) { push(); S.shapes.splice(S.shapes.indexOf(s), 1); sel.delete(s); changed(); } redraw(); return; }
      if (tool === 'text') { const t = prompt('Text:'); if (t) { push(); S.shapes.push({ t: 'text', x: p.x, y: p.y, s: t, h: S.textSize, c: S.color }); changed(); } redraw(); return; }
      if (tool === 'sym') { push(); SYMS[symKey][1](S.symSize).forEach((s) => { const c = JSON.parse(JSON.stringify(s)); move(c, p.x, p.y); Object.assign(c, { c: S.color, w: S.lw }); if (c.t === 'text') c.c = S.color; S.shapes.push(c); }); changed(); redraw(); return; }
      if (tool === 'calib') {
        pts.push(mkSnap(raw));
        if (pts.length === 2) {
          const u = S.underlay, a = pts[0], meas = Math.hypot(pts[1].x - a.x, pts[1].y - a.y);
          const real = JE.num(prompt(`Real length between these two points (${S.unit}):`, ''));
          if (u && meas > 0 && real > 0) { const k = real / meas; u.x = a.x + (u.x - a.x) * k; u.y = a.y + (u.y - a.y) * k; u.w *= k; u.h *= k; const ext = Math.max(u.w, u.h); S.textSize = nice(ext / 80); S.symSize = nice(ext / 30); S.grid = nice(ext / 40); setTool('line'); fit(); refreshInputs(); changed(); JE.toast('Background is now to scale. Trace over it.', 'ok'); }
          pts = [];
        }
        redraw(); return;
      }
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
      if (box) { box.x2 = raw.x; box.y2 = raw.y; }
      if (drag && (raw.x !== drag.x || raw.y !== drag.y)) {
        if (!drag.moved) push();
        sel.forEach((s) => move(s, raw.x - drag.x, raw.y - drag.y)); drag = { x: raw.x, y: raw.y, moved: true };
      }
      redraw();
    });
    const endBox = () => {
      if (!box) return;
      const b = { x1: Math.min(box.x1, box.x2), y1: Math.min(box.y1, box.y2), x2: Math.max(box.x1, box.x2), y2: Math.max(box.y1, box.y2) };
      const crossing = box.x2 < box.x1, isBox = Math.max(b.x2 - b.x1, b.y2 - b.y1) * S.view.z > 4;
      if (!box.add) sel.clear();
      if (isBox) S.shapes.forEach((s) => { if (inBox(s, b, crossing, S.textSize)) sel.add(s); });
      box = null; redraw();
    };
    const up = (e) => { if (e.type === 'pointercancel') box = null; endBox(); if (drag && drag.moved) changed(); drag = null; if (pan) changed(); pan = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const { px, py } = pos(e), w0 = toW(px, py), f = e.deltaY < 0 ? 1.15 : 1 / 1.15; S.view.z = Math.max(1e-6, Math.min(1e6, S.view.z * f)); S.view.ox = px - w0.x * S.view.z; S.view.oy = py + w0.y * S.view.z; changed(); redraw(); }, { passive: false });
    JE._drawKey = (e) => {
      if (!cv.isConnected) return; if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName)) return;
      if (e.type === 'keydown') {
        if (e.key === ' ') spaceDown = true; shiftDown = e.shiftKey;
        if (e.key === 'Escape') { pts = []; box = null; sel.clear(); redraw(); }
        else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) { deleteSel(); e.preventDefault(); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { selectAll(); e.preventDefault(); }
        else if (e.ctrlKey && e.key.toLowerCase() === 'z') { doUndo(); e.preventDefault(); } else if (e.ctrlKey && e.key.toLowerCase() === 'y') { doRedo(); e.preventDefault(); }
      }
    };
    const selectAll = () => { setTool('select'); S.shapes.forEach((s) => sel.add(s)); redraw(); };
    window.addEventListener('keydown', JE._drawKey);
    window.addEventListener('keyup', (e) => { if (e.key === ' ') spaceDown = false; shiftDown = e.shiftKey; });
    const doUndo = () => { if (!undo.length) return; redo.push(JSON.stringify(S.shapes)); S.shapes = JSON.parse(undo.pop()); sel.clear(); changed(); redraw(); };
    const doRedo = () => { if (!redo.length) return; undo.push(JSON.stringify(S.shapes)); S.shapes = JSON.parse(redo.pop()); sel.clear(); changed(); redraw(); };
    const fit = () => { const b = bounds(S.shapes, S.textSize, S.underlay), z = Math.min(cv.cssW / (b.x2 - b.x1), cv.cssH / (b.y2 - b.y1)); S.view.z = z; S.view.ox = -b.x1 * z + (cv.cssW - (b.x2 - b.x1) * z) / 2; S.view.oy = b.y2 * z + (cv.cssH - (b.y2 - b.y1) * z) / 2; changed(); redraw(); };

    /* ---- toolbar ---- */
    const toolBtns = {};
    const TOOLS = [['select', '↖ Select'], ['pan', '✋ Pan'], ['line', '╱ Line'], ['rect', '▭ Rect'], ['circle', '◯ Circle'], ['text', 'A Text'], ['dim', '↔ Dim'], ['sym', '⚙ Symbol'], ['erase', '✕ Erase']];
    const setTool = (t) => { tool = t; pts = []; Object.entries(toolBtns).forEach(([k, b]) => b.classList.toggle('on', k === t)); redraw(); };
    TOOLS.forEach(([k, l]) => { toolBtns[k] = h('button', { class: 'btn sm' + (k === tool ? ' on' : ''), onclick: () => setTool(k) }, l); });
    const inputs = {};
    const numIn = (key, w, min) => (inputs[key] = h('input', { type: 'number', step: 'any', value: S[key], min: min || 0, oninput: (e) => { S[key] = JE.num(e.target.value) || S[key]; changed(); redraw(); } }));
    const refreshInputs = () => Object.entries(inputs).forEach(([k, i]) => (i.value = S[k]));
    const chk = (label, key) => h('label', null, h('input', { type: 'checkbox', checked: S[key], onchange: (e) => { S[key] = e.target.checked; changed(); redraw(); } }), label);
    const applySel = (k, v) => { S[k === 'c' ? 'color' : k === 'w' ? 'lw' : 'dash'] = v; if (sel.size) { sel.forEach((s) => (s[k] = v)); changed(); } redraw(); };
    const colorIn = h('input', { type: 'color', value: S.color, oninput: (e) => applySel('c', e.target.value) });
    const lwSel = JE.ui.select([['0.8', 'Thin'], ['1.5', 'Normal'], ['3', 'Thick'], ['5', 'Heavy (pipe)']], String(S.lw), (v) => applySel('w', +v));
    const dashSel = JE.ui.select([['solid', 'Solid'], ['dash', 'Dashed'], ['dashdot', 'Centre line']], S.dash, (v) => applySel('d', v));
    const symSel = JE.ui.select(Object.entries(SYMS).map(([k, v]) => [k, v[0]]), symKey, (v) => { symKey = v; setTool('sym'); });
    const tools1 = h('div', { class: 'tools' }, Object.values(toolBtns), h('span', { class: 'sep' }), h('button', { class: 'btn sm', onclick: selectAll }, '▣ Select all'), h('button', { class: 'btn sm danger', onclick: deleteSel }, '🗑 Delete selected'), h('button', { class: 'btn sm', onclick: doUndo }, '↶ Undo'), h('button', { class: 'btn sm', onclick: doRedo }, '↷ Redo'), h('button', { class: 'btn sm', onclick: fit }, '⛶ Fit'),
      h('button', { class: 'btn sm danger', onclick: () => { if (confirm('Delete everything on this drawing?')) { push(); S.shapes = []; sel.clear(); changed(); redraw(); } } }, 'Clear'));
    const tools2 = h('div', { class: 'tools' }, colorIn, lwSel, dashSel, h('span', { class: 'sep' }), h('label', null, 'Grid', numIn('grid', 60, 0)), chk('Show', 'showGrid'), chk('Snap grid', 'snap'), chk('Snap points', 'osnap'), chk('Ortho (Shift)', 'ortho'),
      h('span', { class: 'sep' }), h('label', null, 'Text ht', numIn('textSize', 60, 0)), h('label', null, 'Symbol', symSel), h('label', null, 'size', numIn('symSize', 60, 0)),
      h('label', null, 'Unit', inputs.unit = h('input', { type: 'text', value: S.unit, style: { width: '50px' }, oninput: (e) => { S.unit = e.target.value; changed(); redraw(); } })));
    /* ---- import existing drawings ---- */
    let mode = 'add';
    const guardImp = (fn) => async () => { try { await fn(); } catch (e) { console.error(e); JE.toast(e.message || String(e), 'err'); } };
    const afterImport = () => { changed(); refreshInputs(); redrawUnder(); fit(); };
    async function importFile(file) {
      const ext = file.name.split('.').pop().toLowerCase();
      if (ext === 'dwg') throw new Error('DWG cannot be read in a browser. In AutoCAD use “Save As → DXF”, or convert with the free ODA File Converter.');
      if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'pdf'].includes(ext)) {
        const img = ext === 'pdf' ? await JE.imp.pdf(file) : await JE.imp.image(file);
        if (!img) return;
        const w = (cv.cssW * 0.8) / S.view.z, hh = (w * img.ph) / img.pw, c = toW(cv.cssW / 2, cv.cssH / 2);
        S.underlay = { src: img.src, x: c.x - w / 2, y: c.y - hh / 2, w, h: hh, op: 0.6, print: true };
        afterImport(); setTool('calib');
        return JE.toast('Background added. Now click both ends of a known length to set the scale.', 'ok');
      }
      let r;
      if (ext === 'dxf') r = JE.imp.dxf(await JE.imp.readText(file));
      else if (ext === 'svg') r = JE.imp.svg(await JE.imp.readText(file));
      else if (ext === 'json') { const j = JSON.parse(await file.text()), d = j.data || j; if (!Array.isArray(d.shapes)) throw new Error('This JSON file is not a saved 2D drawing.'); push(); if (mode === 'replace') Object.assign(S, defaults(), d); else S.shapes.push(...d.shapes); afterImport(); return JE.toast('Drawing imported', 'ok'); }
      else throw new Error('Choose a DXF, SVG, image, PDF or saved JSON file.');
      if (!r.prims.length) throw new Error('Nothing drawable was found in this file.' + JE.imp.report(r));
      push();
      const fresh = mode === 'replace' || !S.shapes.length;
      if (fresh && r.unit) S.unit = r.unit;
      const factor = !fresh && JE.imp.METRES[r.unit] && JE.imp.METRES[S.unit] ? JE.imp.METRES[r.unit] / JE.imp.METRES[S.unit] : 1;
      const shapes = JE.imp.toShapes(r.prims, factor);
      if (mode === 'replace') { S.shapes = []; delete S.underlay; }
      S.shapes = S.shapes.concat(shapes);
      sel.clear(); pts = [];
      if (fresh) {
        const b = bounds(S.shapes, 0), ex = Math.max(b.x2 - b.x1, b.y2 - b.y1), th = shapes.filter((s) => s.t === 'text').map((s) => s.h).sort((a, c) => a - c);
        S.textSize = th.length ? th[th.length >> 1] : nice(ex / 80); S.symSize = nice(ex / 30); S.grid = nice(ex / 40);
      }
      afterImport(); setTool('select');
      JE.toast(`Imported ${shapes.length} items.` + (ext === 'svg' || !r.unit ? ` The file states no unit; treated as ${S.unit}.` : '') + JE.imp.report(r), 'ok');
    }
    const fileIn = h('input', { type: 'file', accept: '.dxf,.svg,.pdf,.png,.jpg,.jpeg,.webp,.bmp,.gif,.json,.dwg', style: { display: 'none' }, onchange: guardImp(async () => { const f = fileIn.files[0]; fileIn.value = ''; if (f) await importFile(f); }) });
    const underBox = h('span', { class: 'tools', style: { margin: 0 } });
    const redrawUnder = () => {
      underBox.replaceChildren();
      const u = S.underlay; if (!u) return;
      underBox.append(h('span', { class: 'sep' }), h('button', { class: 'btn sm', onclick: () => setTool('calib') }, '📏 Set scale'),
        h('label', null, 'Background', h('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: u.op, oninput: (e) => { u.op = +e.target.value; changed(); redraw(); } })),
        h('label', null, h('input', { type: 'checkbox', checked: u.print, onchange: (e) => { u.print = e.target.checked; changed(); } }), 'Print it'),
        h('button', { class: 'btn sm danger', onclick: () => { if (confirm('Remove the background picture?')) { delete S.underlay; if (tool === 'calib') setTool('select'); changed(); redrawUnder(); redraw(); } } }, 'Remove'));
    };
    const impRow = h('div', { class: 'tools' }, h('button', { class: 'btn sm pri', onclick: () => fileIn.click() }, '⬆ Import drawing'), fileIn,
      JE.ui.select([['add', 'Add to this drawing'], ['replace', 'Replace this drawing']], mode, (v) => { mode = v; }),
      h('span', { class: 'status' }, 'DXF · SVG · PDF / photo (trace over)'), underBox);
    redrawUnder();

    /* ---- title block: every heading and entry can be typed by hand ---- */
    const tbValues = {};
    const tbRow = ([k, def]) => {
      const label = h('input', { type: 'text', value: (S.tb.labels || {})[k] ?? def, 'aria-label': def + ' heading', oninput: (e) => { S.tb.labels = { ...S.tb.labels, [k]: e.target.value }; changed(); } });
      const value = (tbValues[k] = h('input', { type: k === 'date' ? 'date' : 'text', value: S.tb[k] || '', 'aria-label': def + ' entry', placeholder: k === 'office' ? officeName() : '', oninput: (e) => { S.tb[k] = e.target.value; changed(); } }));
      return h('div', { class: 'row2' }, h('div', { class: 'field' }, label), h('div', { class: 'field' }, value));
    };
    const sheetView = h('canvas', { class: 'sheetview' });
    let sheetT;
    showSheet = () => { clearTimeout(sheetT); sheetT = setTimeout(() => {
      const src = sheetCanvas(S); sheetView.width = 1188; sheetView.height = 840; sheetView.getContext('2d').drawImage(src, 0, 0, 1188, 840);
    }, 300); };
    const tbCard = h('details', { class: 'card', open: true }, h('summary', null, 'Title block: type your own headings and entries'),
      h('div', { class: 'row2' }, h('b', null, 'Heading'), h('b', null, 'Entry')), TB_CELLS.map(tbRow),
      h('div', { class: 'field chk' }, h('label', null, h('input', { type: 'checkbox', checked: !!S.tb.hand, onchange: (e) => { S.tb.hand = e.target.checked; changed(); } }), 'Print the entries blank, to fill in by pen')));
    const sheetCard = h('div', { class: 'card' }, h('b', null, 'Sheet preview (A4 landscape)'), sheetView);

    const name = () => JE.safeName(title || S.tb.title || 'drawing');
    const blobOf = (txt, type) => new Blob([txt], { type });
    const bar = JE.recBar({ type: 'draw2d', id: () => id, title: () => title, setTitle: (v) => { title = v; changed(); }, auto: () => '2D – ' + (S.tb.title || 'Sketch'), data: () => S,
      extra: [['⬇ PNG', () => sheetCanvas(S).toBlob((b) => JE.download(b, name() + '.png'))], ['⬇ SVG', () => JE.download(blobOf(toSVG(S), 'image/svg+xml'), name() + '.svg')], ['⬇ DXF', () => JE.download(blobOf(toDXF(S), 'application/dxf'), name() + '.dxf')],
        ['⬇ Word', async () => JE.download(await sheetDocx(S), name() + '.docx')], ['⬇ PDF', () => sheetPDF(S, name() + '.pdf')]] });

    const projRow = h('div', { class: 'tools' }, h('label', null, 'Project', JE.ui.select([['', '— fill title block from a project —'], ...JE.projects.list().map((p) => [p.id, JE.projects.label(p)])], '', (v) => {
      const p = JE.projects.get(v); if (!p) return; S.tb.project = p.name; tbValues.project.value = p.name; tbCard.open = true; changed(); })));

    el.append(h('h1', null, '2D Drawing / Sketch'), h('p', { class: 'sub' }, 'Draft layouts, pipe / duct routing and sketches to scale. Snap to grid or endpoints; dimensions measure automatically. Export DXF to continue in AutoCAD / LibreCAD.'), ...(JE.projects.list().length ? [projRow] : []), bar, impRow, tools1, tools2, wrap, status, tbCard, sheetCard);
    size(); setTool('select'); showSheet(); if (!rec && !S.shapes.length) { /* keep default view */ } else if (S.shapes.length && !(rec || JE.store.getDraft('draw2d'))) fit(); redraw();
    window.addEventListener('resize', () => { if (cv.isConnected) { size(); redraw(); } });
  }

  JE.register({ id: 'draw2d', title: '2D Drawing', icon: '✏️', group: 'Drawing', desc: 'Sketch layouts to scale with dimensions and mechanical symbols; export PNG / SVG / DXF / Word / PDF.', render });
  JE._draw2d = { dimPrims, bounds, toDXF, toSVG, SYMS, sheetCanvas, sheetDocx, sheetPDF };
})();
