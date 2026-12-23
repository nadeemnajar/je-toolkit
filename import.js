/* import.js – readers for existing drawings. Everything stays in the browser.
   2D: DXF (ASCII), SVG, image / PDF (as a background to trace over)
   3D: STL (binary / ASCII), OBJ, DXF (3D faces and meshes; flat plans can be raised into walls)
   DWG is a closed Autodesk format and is not read: save it as DXF first. */
(function () {
  const JE = window.JE;
  const I = (JE.imp = {});
  const MAX_ITEMS = 60000;

  /* ================= DXF ================= */
  const UNIT = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };
  I.METRES = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 };

  const hex = (n) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');
  function aci(i) { // AutoCAD colour index, darkened where it would vanish on white paper
    const base = { 1: '#e00000', 2: '#a08a00', 3: '#008a20', 4: '#008b9a', 5: '#0030d0', 6: '#b000b0', 7: '#000000', 8: '#707070', 9: '#909090' };
    if (base[i]) return base[i];
    if (i >= 250) return '#404040';
    if (i < 10 || i > 249) return '#000000';
    const hue = Math.floor((i - 10) / 10) * 15, l = [42, 42, 34, 34, 28, 28, 22, 22, 18, 18][i % 10];
    const a = 0.85 * Math.min(l, 100 - l) / 100, f = (k) => { const x = (k + hue / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)))); };
    return hex((f(0) << 16) | (f(8) << 8) | f(4));
  }

  const clean = (s) => String(s || '')
    .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, c) => String.fromCharCode(parseInt(c, 16)))
    .replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '');
  const cleanM = (s) => clean(s)
    .replace(/\\\\/g, '\u0001').replace(/\\P/g, '\n').replace(/\\~/g, ' ')
    .replace(/\\S([^;^#/]*)[\^#/]([^;]*);/g, '$1/$2')
    .replace(/\\[ACcFfHQTWp][^;]*;/g, '').replace(/\\[LlOoKk]/g, '').replace(/\\([{}])/g, '\u0002$1')
    .replace(/(^|[^\u0002])[{}]/g, '$1').replace(/(^|[^\u0002])[{}]/g, '$1').replace(/\u0002/g, '').replace(/\u0001/g, '\\');

  /* affine transform: x' = a x + c y + e ; y' = b x + d y + f ; z' = s z + t */
  const ID = [1, 0, 0, 1, 0, 0, 1, 0];
  const mul = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5], p[6] * q[6], p[6] * q[7] + p[7]];
  const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5], m[6] * (p[2] || 0) + m[7]];

  function arcPts(cx, cy, z, r, a0, sweep) {
    const n = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 24))), out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (sweep * i) / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]); }
    return out;
  }
  function bulgePts(verts, closed, z) { // [{x,y,z,b}] -> points, expanding arc segments
    const out = [], n = verts.length;
    for (let i = 0; i < n; i++) {
      const p = verts[i], q = verts[(i + 1) % n];
      out.push([p.x, p.y, p.z ?? z]);
      if (!p.b || (!closed && i === n - 1)) continue;
      const th = 4 * Math.atan(p.b), dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy);
      if (!L) continue;
      const d = L / 2 / Math.tan(th / 2), cx = (p.x + q.x) / 2 - (dy / L) * d, cy = (p.y + q.y) / 2 + (dx / L) * d;
      const pts = arcPts(cx, cy, p.z ?? z, Math.hypot(p.x - cx, p.y - cy), Math.atan2(p.y - cy, p.x - cx), th);
      pts.slice(1, -1).forEach((v) => out.push(v));
    }
    return out;
  }
  function spline(deg, knots, ctrl, w) {
    const n = ctrl.length;
    if (n < 2 || knots.length < n + deg + 1) return ctrl;
    const out = [], lo = knots[deg], hi = knots[n], steps = Math.min(400, n * 8);
    for (let s = 0; s <= steps; s++) {
      const t = lo + ((hi - lo) * s) / steps;
      let k = deg; while (k < n - 1 && t >= knots[k + 1]) k++;
      const d = [];
      for (let j = 0; j <= deg; j++) { const i = j + k - deg, wi = w[i] ?? 1; d.push([ctrl[i][0] * wi, ctrl[i][1] * wi, ctrl[i][2] * wi, wi]); }
      for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
        const i = j + k - deg, den = knots[i + deg - r + 1] - knots[i], a = den ? (t - knots[i]) / den : 0;
        d[j] = d[j].map((v, c) => (1 - a) * d[j - 1][c] + a * v);
      }
      out.push([d[deg][0] / d[deg][3], d[deg][1] / d[deg][3], d[deg][2] / d[deg][3]]);
    }
    return out;
  }

  /* one DXF entity = { type, p: [[code, value]...], sub: [vertices] } */
  const get = (e, c, d) => { const x = e.p.find((q) => q[0] === c); return x ? x[1] : d; };
  const num = (e, c, d = 0) => { const v = parseFloat(get(e, c)); return isFinite(v) ? v : d; };
  const all = (e, c) => e.p.filter((q) => q[0] === c).map((q) => parseFloat(q[1]) || 0);
  const pt = (e, c = 10) => [num(e, c), num(e, c + 10), num(e, c + 20)];
  function points(e, c) { // repeated 10/20/30 groups
    const out = [];
    e.p.forEach(([code, v]) => { if (code === c) out.push([parseFloat(v) || 0, 0, 0]); else if (out.length && code === c + 10) out[out.length - 1][1] = parseFloat(v) || 0; else if (out.length && code === c + 20) out[out.length - 1][2] = parseFloat(v) || 0; });
    return out;
  }

  function readDXF(text) {
    if (/^AutoCAD Binary DXF/.test(text)) throw new Error('This is a binary DXF. In AutoCAD use “Save As → DXF” with the ASCII option.');
    if (/^AC10\d\d/.test(text)) throw new Error('This is a DWG file. Open it in AutoCAD (or the free ODA File Converter) and save it as DXF.');
    const L = text.split(/\r\n|\r|\n/), ents = [];
    for (let i = 0; i + 1 < L.length; i += 2) {
      const code = parseInt(L[i], 10), val = L[i + 1];
      if (code === 0) ents.push({ type: val.trim(), p: [] }); else if (ents.length) ents[ents.length - 1].p.push([code, val]);
    }
    if (!ents.some((e) => e.type === 'SECTION')) throw new Error('Not a readable DXF file.');
    const layers = {}, blocks = {}, model = [];
    let section = '', block = null, owner = null, insunits = 0;
    for (const e of ents) {
      if (e.type === 'SECTION') {
        section = (get(e, 2) || '').trim();
        if (section === 'HEADER') { const k = e.p.findIndex((q) => q[0] === 9 && q[1].trim() === '$INSUNITS'); if (k >= 0 && e.p[k + 1]) insunits = parseInt(e.p[k + 1][1], 10) || 0; }
        continue;
      }
      if (e.type === 'ENDSEC') { section = ''; owner = null; continue; }
      if (section === 'TABLES' && e.type === 'LAYER') { const c = num(e, 62, 7); layers[clean(get(e, 2, '0'))] = { color: get(e, 420) !== undefined ? hex(+get(e, 420)) : aci(Math.abs(c)), off: c < 0 || (num(e, 70) & 1) === 1 }; continue; }
      if (section === 'BLOCKS') {
        if (e.type === 'BLOCK') { block = { base: pt(e), list: [] }; blocks[get(e, 2, '')] = block; owner = null; continue; }
        if (e.type === 'ENDBLK') { block = null; continue; }
      }
      const list = section === 'ENTITIES' ? model : section === 'BLOCKS' && block ? block.list : null;
      if (!list) continue;
      if (e.type === 'VERTEX') { if (owner) owner.sub.push(e); continue; }
      if (e.type === 'SEQEND') { owner = null; continue; }
      if (e.type === 'POLYLINE') { e.sub = []; owner = e; }
      list.push(e);
    }
    return { layers, blocks, model, unit: UNIT[insunits] || '' };
  }

  /* -> { prims: [{k:'line'|'face'|'circle'|'text', ...}], unit, skipped:{type:count}, truncated } */
  I.dxf = function (text) {
    const d = readDXF(text), prims = [], skipped = {};
    let truncated = false;
    const full = () => prims.length >= MAX_ITEMS && (truncated = true);
    const skip = (t) => { skipped[t] = (skipped[t] || 0) + 1; };

    function walk(list, m, inherit, depth) {
      for (const e of list) {
        if (full()) return;
        if (num(e, 67) === 1) continue; // paper space
        let layer = clean(get(e, 8, '0'));
        if (layer === '0' && inherit) layer = inherit.layer;
        const ly = d.layers[layer];
        if (ly && ly.off) { skip('hidden-layer item'); continue; }
        const ci = num(e, 62, 256);
        const c = get(e, 420) !== undefined ? hex(+get(e, 420)) : ci === 0 ? (inherit ? inherit.c : '#000000') : ci === 256 ? (ly ? ly.color : '#000000') : aci(ci);
        const meta = { layer, c };
        const mirrored = num(e, 230, 1) < 0;
        const ocs = mirrored ? mul(m, [-1, 0, 0, 1, 0, 0, 1, 0]) : m; // entities drawn "from below"
        const line = (pts, closed, mm) => { if (pts.length > 1) prims.push({ k: 'line', pts: pts.map((p) => ap(mm || m, p)), closed: !!closed, ...meta }); };
        const face = (pts) => { if (pts.length > 2) prims.push({ k: 'face', pts: pts.map((p) => ap(m, p)), ...meta }); };
        const circle = (cx, cy, z, r, mm) => {
          const sx = Math.hypot(mm[0], mm[1]), sy = Math.hypot(mm[2], mm[3]);
          if (Math.abs(sx - sy) < 1e-6 * sx && Math.abs(mm[0] * mm[2] + mm[1] * mm[3]) < 1e-6 * sx * sy) { const p = ap(mm, [cx, cy, z]); prims.push({ k: 'circle', x: p[0], y: p[1], z: p[2], r: r * sx, ...meta }); }
          else line(arcPts(cx, cy, z, r, 0, Math.PI * 2).slice(0, -1), true, mm); // stretched block -> ellipse
        };
        const text = (s, p, hh, deg, align, mm) => { // align: {h:0 left 1 centre 2 right, v: 0 base 1 bottom 2 middle 3 top}
          if (!s.trim() || !(hh > 0)) return;
          const a = (deg * Math.PI) / 180, u = [Math.cos(a), Math.sin(a)];
          const q = ap(mm, p), q2 = ap(mm, [p[0] + u[0], p[1] + u[1], p[2]]), k = Math.hypot(q2[0] - q[0], q2[1] - q[1]) || 1;
          let ang = Math.atan2(q2[1] - q[1], q2[0] - q[0]);
          const h2 = hh * k, w = s.length * h2 * 0.55, up = align.v === 3 ? -h2 : align.v === 2 ? -h2 / 2 : 0, along = align.h === 1 ? -w / 2 : align.h === 2 ? -w : 0;
          if (mm[0] * mm[3] - mm[1] * mm[2] < 0 && (ang > Math.PI / 2 + 1e-6 || ang < -Math.PI / 2 - 1e-6)) ang += Math.PI; // mirrored text stays readable
          prims.push({ k: 'text', s, x: q[0] + Math.cos(ang) * along - Math.sin(ang) * up, y: q[1] + Math.sin(ang) * along + Math.cos(ang) * up, z: q[2], h: h2, a: ang, ...meta });
        };

        switch (e.type) {
          case 'LINE': line([pt(e, 10), pt(e, 11)]); break;
          case 'LWPOLYLINE': {
            const z = num(e, 38), verts = [];
            e.p.forEach(([code, v]) => { if (code === 10) verts.push({ x: parseFloat(v) || 0, y: 0, z, b: 0 }); else if (verts.length && code === 20) verts[verts.length - 1].y = parseFloat(v) || 0; else if (verts.length && code === 42) verts[verts.length - 1].b = parseFloat(v) || 0; });
            const closed = (num(e, 70) & 1) === 1;
            line(bulgePts(verts, closed, z), closed, ocs); break;
          }
          case 'POLYLINE': {
            const f = num(e, 70);
            if (f & 64) { // polyface mesh
              const V = e.sub.filter((v) => num(v, 70) & 64).map((v) => pt(v));
              e.sub.filter((v) => !(num(v, 70) & 64)).forEach((v) => face([71, 72, 73, 74].map((c2) => Math.abs(num(v, c2))).filter(Boolean).map((i) => V[i - 1]).filter(Boolean)));
            } else if (f & 16) { // M x N mesh
              const M = num(e, 71), N = num(e, 72), V = e.sub.map((v) => pt(v));
              for (let i = 0; i < M - 1; i++) for (let j = 0; j < N - 1; j++) face([V[i * N + j], V[i * N + j + 1], V[(i + 1) * N + j + 1], V[(i + 1) * N + j]].filter(Boolean));
            } else {
              const z = num(e, 30), is3d = (f & 8) !== 0;
              const verts = e.sub.filter((v) => !(num(v, 70) & 16)).map((v) => ({ x: num(v, 10), y: num(v, 20), z: is3d ? num(v, 30) : z, b: num(v, 42) }));
              line(bulgePts(verts, (f & 1) === 1, z), (f & 1) === 1, is3d ? m : ocs);
            }
            break;
          }
          case 'CIRCLE': circle(num(e, 10), num(e, 20), num(e, 30), num(e, 40), ocs); break;
          case 'ARC': {
            const a0 = (num(e, 50) * Math.PI) / 180; let sw = (num(e, 51) * Math.PI) / 180 - a0; while (sw <= 0) sw += Math.PI * 2;
            line(arcPts(num(e, 10), num(e, 20), num(e, 30), num(e, 40), a0, sw), false, ocs); break;
          }
          case 'ELLIPSE': {
            const C = pt(e), A = pt(e, 11), r = num(e, 40, 1), sign = mirrored ? -1 : 1, t0 = num(e, 41); let sw = num(e, 42, Math.PI * 2) - t0; while (sw <= 1e-9) sw += Math.PI * 2;
            const n = Math.max(8, Math.ceil(sw / (Math.PI / 24))), pts = [];
            for (let i = 0; i <= n; i++) { const t = t0 + (sw * i) / n, co = Math.cos(t), si = Math.sin(t) * r * sign; pts.push([C[0] + A[0] * co - A[1] * si, C[1] + A[1] * co + A[0] * si, C[2]]); }
            line(pts); break;
          }
          case 'SPLINE': {
            const ctrl = points(e, 10), fit = points(e, 11);
            line(ctrl.length ? spline(num(e, 71, 3), all(e, 40), ctrl, all(e, 41)) : fit, (num(e, 70) & 1) === 1 && !ctrl.length); break;
          }
          case 'LEADER': line(points(e, 10)); break;
          case 'TEXT': case 'ATTRIB': {
            const hj = num(e, 72), vj = num(e, e.type === 'ATTRIB' ? 74 : 73), aligned = (hj || vj) && get(e, 11) !== undefined && hj !== 3 && hj !== 5;
            text(clean(get(e, 1, '')), aligned ? pt(e, 11) : pt(e), num(e, 40), num(e, 50), aligned ? { h: hj === 4 ? 1 : hj, v: hj === 4 ? 2 : vj } : { h: 0, v: 0 }, ocs); break;
          }
          case 'MTEXT': {
            const s = cleanM(e.p.filter((q) => q[0] === 3).map((q) => q[1]).join('') + get(e, 1, ''));
            const at = num(e, 71, 1) - 1, hh = num(e, 40), dir = get(e, 11) !== undefined;
            const deg = dir ? (Math.atan2(num(e, 21), num(e, 11)) * 180) / Math.PI : num(e, 50);
            const rows = s.split('\n'), step = hh * 1.6, a = (deg * Math.PI) / 180, vert = Math.floor(at / 3), P = pt(e);
            const first = vert === 0 ? -hh : vert === 1 ? ((rows.length - 1) * step) / 2 - hh / 2 : (rows.length - 1) * step;
            rows.forEach((row, i) => { const dy = first - i * step; text(row, [P[0] - Math.sin(a) * dy, P[1] + Math.cos(a) * dy, P[2]], hh, deg, { h: at % 3, v: 0 }, m); });
            break;
          }
          case 'SOLID': case 'TRACE': { const q = [pt(e, 10), pt(e, 11), pt(e, 13), pt(e, 12)]; face(e.p.some((x) => x[0] === 13) ? q : [q[0], q[1], q[3]]); if (mirrored) prims[prims.length - 1].pts = q.map((p) => ap(ocs, p)); break; }
          case '3DFACE': { const q = [pt(e, 10), pt(e, 11), pt(e, 12), pt(e, 13)]; if (q[2].join() === q[3].join()) q.pop(); face(q); break; }
          case 'INSERT': case 'DIMENSION': {
            const name = get(e, 2, ''), b = d.blocks[name];
            if (!b || depth > 8) { skip(e.type); break; }
            if (e.type === 'DIMENSION') { walk(b.list, m, meta, depth + 1); break; } // the dimension's drawn picture
            const P = pt(e), sx = num(e, 41, 1), sy = num(e, 42, 1), sz = num(e, 43, 1), r = (num(e, 50) * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r);
            const cols = Math.min(100, Math.max(1, num(e, 70, 1))), rows = Math.min(100, Math.max(1, num(e, 71, 1)));
            for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
              const ox = i * num(e, 44), oy = j * num(e, 45);
              const T = [co * sx, si * sx, -si * sy, co * sy, P[0] + co * ox - si * oy, P[1] + si * ox + co * oy, sz, P[2]];
              walk(b.list, mul(mul(ocs, T), [1, 0, 0, 1, -b.base[0], -b.base[1], 1, -b.base[2]]), meta, depth + 1);
            }
            break;
          }
          case 'ATTDEF': case 'POINT': case 'VIEWPORT': break;
          default: skip(e.type);
        }
      }
    }
    walk(d.model, ID, null, 0);
    return { prims, unit: d.unit, skipped, truncated };
  };

  /* primitives -> shapes of the 2D editor (factor converts units) */
  I.toShapes = function (prims, factor = 1) {
    const r = (v) => Math.round(v * factor * 10000) / 10000;
    return prims.map((p) => {
      const st = { c: p.c || '#000000', w: 1, d: 'solid' };
      if (p.k === 'circle') return { t: 'circle', x: r(p.x), y: r(p.y), r: r(p.r), ...st };
      if (p.k === 'text') return { t: 'text', x: r(p.x), y: r(p.y), s: p.s, h: r(p.h), a: Math.round(p.a * 10000) / 10000, c: st.c };
      const q = p.pts.map((v) => [r(v[0]), r(v[1])]);
      if (p.k === 'line' && q.length === 2) return { t: 'line', x1: q[0][0], y1: q[0][1], x2: q[1][0], y2: q[1][1], ...st };
      return { t: 'poly', closed: p.k === 'face' || !!p.closed, pts: q, ...st };
    });
  };

  /* ================= SVG ================= */
  const SVG_OK = ['svg', 'g', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'path', 'text'];
  const ATTR_OK = ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'd', 'points', 'width', 'height', 'transform', 'font-size', 'text-anchor', 'stroke', 'fill', 'viewBox'];
  I.svg = function (source) {
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
    if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') throw new Error('Not a readable SVG file.');
    const NS = 'http://www.w3.org/2000/svg', skipped = {};
    // rebuild from a safe list of elements / attributes, so that nothing in the file can run
    const copy = (n) => {
      if (!SVG_OK.includes(n.localName)) { if (!['defs', 'title', 'desc', 'metadata', 'style', 'namedview'].includes(n.localName)) skipped[n.localName] = (skipped[n.localName] || 0) + 1; return null; }
      const e = document.createElementNS(NS, n.localName);
      ATTR_OK.forEach((a) => { const v = n.getAttribute(a); if (v !== null && !/url\s*\(/i.test(v)) e.setAttribute(a, v); });
      if (n.getAttribute('style')) n.getAttribute('style').split(';').forEach((kv) => { const [k, v] = kv.split(':').map((x) => (x || '').trim()); if (['stroke', 'fill', 'font-size'].includes(k) && v && !/url\s*\(/i.test(v)) e.setAttribute(k, v); });
      if (n.localName === 'text') e.textContent = n.textContent;
      else [...n.children].forEach((c) => { const x = copy(c); if (x) e.append(x); });
      return e;
    };
    const root = copy(doc.documentElement);
    root.removeAttribute('viewBox'); root.removeAttribute('transform'); root.setAttribute('width', '1000'); root.setAttribute('height', '1000');
    const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:-99999px;top:0;width:1000px;height:1000px;overflow:hidden';
    box.append(root); document.body.append(box);
    const prims = [];
    try {
      const inv = root.getScreenCTM().inverse();
      const hexCol = (v) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(v || ''); if (!m) return null; const [a, b, c] = [+m[1], +m[2], +m[3]]; return a > 235 && b > 235 && c > 235 ? '#000000' : hex((a << 16) | (b << 8) | c); };
      root.querySelectorAll('line,polyline,polygon,rect,circle,ellipse,path,text').forEach((el) => {
        if (prims.length >= MAX_ITEMS) return;
        const sm = el.getScreenCTM(); if (!sm) return;
        const M = inv.multiply(sm), T = (x, y) => [M.a * x + M.c * y + M.e, -(M.b * x + M.d * y + M.f), 0];
        const cs = getComputedStyle(el), c = hexCol(cs.stroke) || hexCol(cs.fill) || '#000000';
        const line = (pts, closed) => { if (pts.length > 1) prims.push({ k: 'line', pts, closed, c }); };
        const A = (k) => (el[k] && el[k].baseVal ? el[k].baseVal.value : 0);
        const n = el.localName;
        if (n === 'line') line([T(A('x1'), A('y1')), T(A('x2'), A('y2'))]);
        else if (n === 'polyline' || n === 'polygon') line([...el.points].map((p) => T(p.x, p.y)), n === 'polygon');
        else if (n === 'rect') { const x = A('x'), y = A('y'), w = A('width'), hh = A('height'); line([T(x, y), T(x + w, y), T(x + w, y + hh), T(x, y + hh)], true); }
        else if (n === 'text') {
          const s = el.textContent.trim(); if (!s) return;
          const x = el.x.baseVal.length ? el.x.baseVal[0].value : 0, y = el.y.baseVal.length ? el.y.baseVal[0].value : 0, size = parseFloat(cs.fontSize) || 16;
          const p = T(x, y), q = T(x + 1, y), k = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, a = Math.atan2(q[1] - p[1], q[0] - p[0]);
          const w = s.length * size * k * 0.55, off = cs.textAnchor === 'middle' ? w / 2 : cs.textAnchor === 'end' ? w : 0;
          prims.push({ k: 'text', s, x: p[0] - Math.cos(a) * off, y: p[1] - Math.sin(a) * off, h: size * k, a, c: hexCol(cs.fill) || '#000000' });
        } else { // circle, ellipse, path: follow the outline
          const len = el.getTotalLength(); if (!(len > 0)) return;
          if (n === 'circle' && Math.abs(Math.hypot(M.a, M.b) - Math.hypot(M.c, M.d)) < 1e-6) { const p = T(A('cx'), A('cy')); prims.push({ k: 'circle', x: p[0], y: p[1], r: A('r') * Math.hypot(M.a, M.b), c }); return; }
          const steps = Math.max(8, Math.min(600, Math.ceil(len / 3))), step = len / steps;
          let run = [], last = null;
          for (let i = 0; i <= steps; i++) {
            const p = el.getPointAtLength(i * step);
            if (last && Math.hypot(p.x - last.x, p.y - last.y) > step * 1.5) { line(run); run = []; } // jump = new sub-path
            run.push(T(p.x, p.y)); last = p;
          }
          line(run);
        }
      });
    } finally { box.remove(); }
    return { prims, unit: '', skipped, truncated: prims.length >= MAX_ITEMS };
  };

  /* ================= image / PDF background ================= */
  const script = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load the PDF reader (internet needed).')); document.head.append(s); });
  function toJpeg(source, w, h) {
    const k = Math.min(1, 2000 / Math.max(w, h)), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(source, 0, 0, cv.width, cv.height);
    return { src: cv.toDataURL('image/jpeg', 0.8), pw: cv.width, ph: cv.height };
  }
  I.image = (file) => new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { res(toJpeg(im, im.naturalWidth, im.naturalHeight)); URL.revokeObjectURL(url); };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not open this image.')); };
    im.src = url;
  });
  I.pdf = async function (file) {
    const BASE = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    if (!window.pdfjsLib) await script(BASE + 'pdf.min.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.js';
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    let no = 1;
    if (pdf.numPages > 1) { no = parseInt(prompt(`This PDF has ${pdf.numPages} pages. Which page is the drawing?`, '1'), 10); if (!(no >= 1 && no <= pdf.numPages)) return null; }
    const page = await pdf.getPage(no), v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 2000 / Math.max(v1.width, v1.height) });
    const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    return toJpeg(cv, cv.width, cv.height);
  };

  I.readText = async (file) => {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
  };
  I.report = (r) => {
    const s = Object.entries(r.skipped || {}).map(([k, v]) => `${v} ${k}`).join(', ');
    return (s ? ' Not imported: ' + s + '.' : '') + (r.truncated ? ' File is very large: only part of it was read.' : '');
  };

  /* ================= 3D meshes =================
     A mesh is { name, color, v:[x,y,z…], f:[i,j,k…], l:[[i,j,…]…] } */
  function builder(name, color) {
    const m = { name, color, v: [], f: [], l: [] }, seen = new Map();
    const add = (p) => {
      const key = p[0] + ',' + p[1] + ',' + p[2];
      let i = seen.get(key);
      if (i === undefined) { i = m.v.length / 3; m.v.push(p[0], p[1], p[2]); seen.set(key, i); }
      return i;
    };
    return { m, tri: (a, b, c) => m.f.push(add(a), add(b), add(c)), line: (pts) => m.l.push(pts.map(add)) };
  }
  I.stl = function (buf) {
    const dv = new DataView(buf), B = builder('STL model', '#8aa0b8');
    const count = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    if (count > 0 && 84 + count * 50 === buf.byteLength) {
      for (let i = 0; i < count; i++) { const o = 84 + i * 50 + 12, p = (k) => [0, 4, 8].map((d) => dv.getFloat32(o + k * 12 + d, true)); B.tri(p(0), p(1), p(2)); }
    } else {
      const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, text = new TextDecoder().decode(buf), pts = [];
      let g; while ((g = re.exec(text))) pts.push([+g[1], +g[2], +g[3]]);
      for (let i = 0; i + 2 < pts.length; i += 3) B.tri(pts[i], pts[i + 1], pts[i + 2]);
    }
    if (!B.m.f.length) throw new Error('No triangles found: is this a valid STL file?');
    return [B.m];
  };
  I.obj = function (text) {
    const V = [], parts = new Map();
    let name = 'OBJ model';
    const part = () => { if (!parts.has(name)) parts.set(name, builder(name, '#8aa0b8')); return parts.get(name); };
    text.split(/\r?\n/).forEach((line) => {
      const t = line.trim().split(/\s+/), idx = (s) => { const i = parseInt(s, 10); return V[i < 0 ? V.length + i : i - 1]; };
      if (t[0] === 'v') V.push([+t[1], +t[2], +t[3]]);
      else if (t[0] === 'o' || t[0] === 'g') { if (parts.size < 80) name = t.slice(1).join(' ') || name; }
      else if (t[0] === 'f') { const p = t.slice(1).map(idx).filter(Boolean); for (let i = 1; i + 1 < p.length; i++) part().tri(p[0], p[i], p[i + 1]); }
      else if (t[0] === 'l') { const p = t.slice(1).map(idx).filter(Boolean); if (p.length > 1) part().line(p); }
    });
    const out = [...parts.values()].map((b) => b.m).filter((m) => m.f.length || m.l.length);
    if (!out.length) throw new Error('No faces found in this OBJ file.');
    return out;
  };
  /* primitives (from DXF or the 2D editor) -> one mesh per layer. wall > 0 raises flat linework to that height (same units) */
  I.primMeshes = function (prims, wall) {
    const parts = new Map();
    prims.forEach((p) => {
      if (p.k === 'text') return;
      const name = p.layer || '2D plan';
      if (!parts.has(name)) parts.set(name, builder(name, !p.c || p.c === '#000000' ? '#7f8c9b' : p.c));
      const B = parts.get(name);
      let pts = p.pts, closed = p.closed;
      if (p.k === 'circle') { pts = arcPts(p.x, p.y, p.z || 0, p.r, 0, Math.PI * 2).slice(0, -1); closed = true; }
      if (p.k === 'face') { for (let i = 1; i + 1 < pts.length; i++) B.tri(pts[0], pts[i], pts[i + 1]); return; }
      const loop = closed ? [...pts, pts[0]] : pts;
      const flat = loop.every((q) => Math.abs((q[2] || 0) - (loop[0][2] || 0)) < 1e-9);
      if (wall > 0 && flat) for (let i = 0; i + 1 < loop.length; i++) {
        const a = [loop[i][0], loop[i][1], loop[i][2] || 0], b = [loop[i + 1][0], loop[i + 1][1], loop[i + 1][2] || 0], c = [b[0], b[1], b[2] + wall], d = [a[0], a[1], a[2] + wall];
        B.tri(a, b, c); B.tri(a, c, d);
      } else B.line(loop.map((q) => [q[0], q[1], q[2] || 0]));
    });
    return [...parts.values()].map((b) => b.m).filter((m) => m.f.length || m.l.length);
  };
  /* scale to metres, optionally turn Y-up into Z-up, and move the model to start at the origin */
  I.normalise = function (meshes, unit, yUp) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    meshes.forEach((m) => {
      for (let i = 0; i < m.v.length; i += 3) {
        if (yUp) { const y = m.v[i + 1]; m.v[i + 1] = -m.v[i + 2]; m.v[i + 2] = y; }
        for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], m.v[i + a]); hi[a] = Math.max(hi[a], m.v[i + a]); }
      }
    });
    const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    const guessed = !I.METRES[unit];
    const u = guessed ? (ext > 200 ? 'mm' : 'm') : unit, k = I.METRES[u];
    meshes.forEach((m) => { m.v = m.v.map((v, i) => Math.round((v - lo[i % 3]) * k * 10000) / 10000); });
    return { unit: u, guessed, size: [0, 1, 2].map((a) => Math.round((hi[a] - lo[a]) * k * 100) / 100), tris: meshes.reduce((a, m) => a + m.f.length / 3, 0) };
  };
})();
