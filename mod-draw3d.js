/* mod-draw3d.js – basic 3D modeller (boxes, cylinders / tanks, pipes, spheres) using three.js, loaded on demand.
   Z is up. Units: metres. Box: x,y,z = minimum corner. Cylinder: x,y,z = centre of start face, extends along chosen axis. */
(function () {
  const JE = window.JE, h = JE.h;
  const load = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load 3D library (internet needed): ' + src)); document.head.append(s); });
  async function ensureThree() {
    if (!window.THREE) await load('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js');
    if (!window.THREE.OrbitControls) await load('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js');
  }
  const KINDS = { box: 'Box / room / duct', cyl: 'Cylinder / tank', pipe: 'Pipe (2 points)', sphere: 'Sphere' };
  const kindName = (o) => (o.kind === 'mesh' ? 'Imported' : KINDS[o.kind]);
  /* size and corner of an imported mesh after its scale, rotation and position */
  function extent(o) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], r = ((o.rz || 0) * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r), k = o.k || 1;
    for (let i = 0; i < o.v.length; i += 3) {
      const p = [(o.v[i] * co - o.v[i + 1] * si) * k + o.x, (o.v[i] * si + o.v[i + 1] * co) * k + o.y, o.v[i + 2] * k + o.z];
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
    }
    const f = (v) => Math.round(v * 100) / 100;
    return `${f(hi[0] - lo[0])} x ${f(hi[1] - lo[1])} x ${f(hi[2] - lo[2])} at (${f(lo[0])}, ${f(lo[1])}, ${f(lo[2])})`;
  }
  const mk = (kind, o) => Object.assign({ id: JE.uid(), kind, name: KINDS[kind], x: 0, y: 0, z: 0, a: 1, b: 1, c: 1, axis: 'z', x2: 3, y2: 0, z2: 0, color: '#4f81bd', op: 1 }, o);
  const PRESETS = {
    room: ['Room shell 6×4×3 m', () => [mk('box', { name: 'Room', a: 6, b: 4, c: 3, color: '#cfd8e6', op: 0.25 })]],
    tank: ['Water tank Ø2 × 3 m', () => [mk('cyl', { name: 'Tank', a: 2, b: 3, axis: 'z', color: '#5dade2' })]],
    pump: ['Pump set', () => [mk('box', { name: 'Base frame', a: 1.6, b: 0.6, c: 0.15, color: '#7f8c8d' }), mk('cyl', { name: 'Motor', x: 0.1, y: 0.3, z: 0.4, a: 0.35, b: 0.6, axis: 'x', color: '#2874a6' }), mk('cyl', { name: 'Pump casing', x: 0.8, y: 0.3, z: 0.4, a: 0.4, b: 0.4, axis: 'x', color: '#c0392b' })]],
    ahu: ['AHU 3×1.2×1.2 m', () => [mk('box', { name: 'AHU', a: 3, b: 1.2, c: 1.2, color: '#a9b7c6' })]]
  };

  function sceneObjs(THREE, objs) {
    const g = new THREE.Group();
    objs.forEach((o, idx) => {
      if (o.kind === 'mesh') {
        const place = (m) => { m.position.set(o.x, o.y, o.z); m.rotation.z = ((o.rz || 0) * Math.PI) / 180; m.scale.setScalar(o.k || 1); m.userData.idx = idx; g.add(m); return m; };
        const verts = (ix) => { const a = new Float32Array(ix.length * 3); ix.forEach((i, n) => a.set([o.v[i * 3], o.v[i * 3 + 1], o.v[i * 3 + 2]], n * 3)); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(a, 3)); return geo; };
        if (o.f.length) {
          const geo = verts(o.f); geo.computeVertexNormals();
          place(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: o.color, transparent: o.op < 1, opacity: o.op, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide, depthWrite: o.op >= 1 })));
          if (o.f.length < 90000) place(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: 0x222222 })));
        }
        const seg = []; (o.l || []).forEach((l) => { for (let i = 0; i + 1 < l.length; i++) seg.push(l[i], l[i + 1]); });
        if (seg.length) place(new THREE.LineSegments(verts(seg), new THREE.LineBasicMaterial({ color: o.color })));
        return;
      }
      let geo, pos = new THREE.Vector3(), quat = new THREE.Quaternion();
      const Y = new THREE.Vector3(0, 1, 0);
      if (o.kind === 'box') { geo = new THREE.BoxGeometry(o.a, o.b, o.c); pos.set(o.x + o.a / 2, o.y + o.b / 2, o.z + o.c / 2); }
      else if (o.kind === 'sphere') { geo = new THREE.SphereGeometry(o.a / 2, 24, 16); pos.set(o.x, o.y, o.z); }
      else {
        const p1 = new THREE.Vector3(o.x, o.y, o.z);
        const p2 = o.kind === 'pipe' ? new THREE.Vector3(o.x2, o.y2, o.z2) : p1.clone().add(new THREE.Vector3(o.axis === 'x' ? o.b : 0, o.axis === 'y' ? o.b : 0, o.axis === 'z' ? o.b : 0));
        const d = p2.clone().sub(p1), len = Math.max(d.length(), 0.001);
        geo = new THREE.CylinderGeometry(o.a / 2, o.a / 2, len, 28); pos.copy(p1).add(p2).multiplyScalar(0.5); quat.setFromUnitVectors(Y, d.length() ? d.normalize() : Y);
      }
      const mat = new THREE.MeshStandardMaterial({ color: o.color, transparent: o.op < 1, opacity: o.op, roughness: 0.6, metalness: 0.1, side: o.op < 1 ? THREE.DoubleSide : THREE.FrontSide, depthWrite: o.op >= 1 });
      const m = new THREE.Mesh(geo, mat); m.position.copy(pos); m.quaternion.copy(quat); m.userData.idx = idx; g.add(m);
      if (o.kind !== 'sphere') { const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: 0x222222 })); e.position.copy(pos); e.quaternion.copy(quat); g.add(e); }
    });
    return g;
  }

  function render(el, rec) {
    el.replaceChildren();
    let S, id, title = '';
    if (rec) { S = JE.clone(rec.data); id = rec.id; title = rec.title || ''; }
    else { const d = JE.store.getDraft('draw3d'); if (d && d.data) { S = d.data; id = d.id; title = d.title || ''; } else { S = { objs: [] }; id = JE.uid(); } }
    let selId = S.objs[0] && S.objs[0].id, saveT, warned = false;
    const changed = () => { clearTimeout(saveT); saveT = setTimeout(() => {
      if (!JE.store.setDraft('draw3d', { id, title, data: S, type: 'draw3d' }) && !warned) { warned = true; JE.toast('Model is too large to auto-save in this browser. Keep the original file.', 'err'); }
    }, 400); };
    const stage = h('div', { class: 'cadwrap', style: { height: '520px' } }), panel = h('div'), msg = h('div', { class: 'msg' }, 'Loading 3D engine…');
    let T, renderer, scene, camera, controls, group, grid, raf = 0;

    const rebuild = () => { if (!T) return; if (group) { scene.remove(group); group.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }); } group = sceneObjs(T, S.objs); scene.add(group); };
    const fit = (dir) => {
      if (!T) return; const box = new T.Box3().setFromObject(group); let c = new T.Vector3(0, 0, 0), r = 5;
      if (!box.isEmpty()) { c = box.getCenter(new T.Vector3()); r = Math.max(box.getSize(new T.Vector3()).length() / 2, 1); }
      const d = (dir || new T.Vector3(1, -1, 0.8)).clone().normalize().multiplyScalar(r * 2.4); camera.position.copy(c).add(d); camera.near = Math.max(0.01, r / 500); camera.far = Math.max(2000, r * 20); camera.updateProjectionMatrix(); controls.target.copy(c); controls.update();
    };
    const drawPanel = () => {
      panel.replaceChildren();
      const cur = S.objs.find((o) => o.id === selId);
      const add = (k) => { const o = mk(k); S.objs.push(o); selId = o.id; changed(); rebuild(); drawPanel(); };
      const num = (o, k, l) => JE.ui.field(l, h('input', { type: 'number', step: 'any', value: o[k], oninput: (e) => { o[k] = JE.num(e.target.value); changed(); rebuild(); } }));
      const fields = !cur ? [] : cur.kind === 'mesh' ? [['x', 'Move X'], ['y', 'Move Y'], ['z', 'Move Z'], ['k', 'Scale'], ['rz', 'Turn (degrees)']] : cur.kind === 'box' ? [['x', 'X'], ['y', 'Y'], ['z', 'Z (base)'], ['a', 'Length X'], ['b', 'Width Y'], ['c', 'Height Z']] : cur.kind === 'sphere' ? [['x', 'X'], ['y', 'Y'], ['z', 'Z'], ['a', 'Diameter']] : cur.kind === 'pipe' ? [['x', 'X1'], ['y', 'Y1'], ['z', 'Z1'], ['x2', 'X2'], ['y2', 'Y2'], ['z2', 'Z2'], ['a', 'Diameter']] : [['x', 'X'], ['y', 'Y'], ['z', 'Z (start)'], ['a', 'Diameter'], ['b', 'Length']];
      panel.append(h('div', { class: 'card' }, h('b', null, 'Add'), h('div', { class: 'tools', style: { marginTop: '6px' } }, Object.entries(KINDS).map(([k, l]) => h('button', { class: 'btn sm', onclick: () => add(k) }, '+ ' + l))),
        h('div', { class: 'tools' }, h('label', null, 'Preset'), JE.ui.select([['', 'Choose…'], ...Object.entries(PRESETS).map(([k, v]) => [k, v[0]])], '', (v) => { if (!v) return; const n = PRESETS[v][1](); S.objs.push(...n); selId = n[0].id; changed(); rebuild(); fit(); drawPanel(); }))),
      h('div', { class: 'card' }, h('b', null, 'Objects (' + S.objs.length + ')'), h('div', { class: 'objlist' }, S.objs.map((o) => h('div', { class: o.id === selId ? 'on' : '', onclick: () => { selId = o.id; drawPanel(); } }, o.name || o.kind))),
        S.objs.some((o) => o.kind === 'mesh') ? h('button', { class: 'btn sm danger', onclick: () => { if (confirm('Remove all imported items?')) { S.objs = S.objs.filter((o) => o.kind !== 'mesh'); selId = S.objs[0] && S.objs[0].id; changed(); rebuild(); fit(); drawPanel(); } } }, 'Remove all imported') : null,
        cur ? [JE.ui.field('Name', h('input', { value: cur.name, oninput: (e) => { cur.name = e.target.value; changed(); } })),
          cur.kind === 'cyl' ? JE.ui.field('Axis direction', JE.ui.select([['x', 'X'], ['y', 'Y'], ['z', 'Z (vertical)']], cur.axis, (v) => { cur.axis = v; changed(); rebuild(); })) : null,
          h('div', { class: 'row2' }, fields.map(([k, l]) => num(cur, k, l))),
          h('div', { class: 'row2' }, JE.ui.field('Colour', h('input', { type: 'color', value: cur.color, oninput: (e) => { cur.color = e.target.value; changed(); rebuild(); } })), num(cur, 'op', 'Opacity (0–1)')),
          h('div', { class: 'tools' }, h('button', { class: 'btn sm', onclick: () => { const c = JE.clone(cur); c.id = JE.uid(); c.name += ' copy'; c.x += 0.5; S.objs.push(c); selId = c.id; changed(); rebuild(); drawPanel(); } }, 'Duplicate'),
            h('button', { class: 'btn sm danger', onclick: () => { S.objs = S.objs.filter((o) => o.id !== cur.id); selId = S.objs[0] && S.objs[0].id; changed(); rebuild(); drawPanel(); } }, 'Delete'))] : h('p', { class: 'sub' }, 'Add an object to begin.')));
    };
    const shot = () => { renderer.render(scene, camera); return renderer.domElement; };
    const schedule = () => ({ t: 'table', head: ['S.No', 'Item', 'Type', 'Size / location (m)'], widths: [6, 30, 22, 42], align: ['c', 'l', 'l', 'l'],
      rows: S.objs.map((o, i) => [String(i + 1), o.name, kindName(o), o.kind === 'mesh' ? extent(o) : o.kind === 'box' ? `${o.a} x ${o.b} x ${o.c} at (${o.x}, ${o.y}, ${o.z})` : o.kind === 'sphere' ? `dia ${o.a} at (${o.x}, ${o.y}, ${o.z})` : o.kind === 'pipe' ? `dia ${o.a}, (${o.x}, ${o.y}, ${o.z}) to (${o.x2}, ${o.y2}, ${o.z2})` : `dia ${o.a} x ${o.b} long, axis ${o.axis.toUpperCase()}, from (${o.x}, ${o.y}, ${o.z})`]) });
    const modelDoc = () => { const cv = shot(), c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(cv, 0, 0);
      return { blocks: [...JE.officeHeader(), { t: 'sp', n: 0.4 }, { t: 'h', text: title || '3D MODEL VIEW', size: 13, underline: true }, JE.imgBlock(c, 150), { t: 'p', text: 'Schedule of objects (Z up, metres)', bold: true }, S.objs.length ? schedule() : { t: 'p', text: '' }] }; };
    const nm = () => JE.safeName(title || '3D_model');
    const bar = JE.recBar({ type: 'draw3d', id: () => id, title: () => title, setTitle: (v) => { title = v; changed(); }, auto: () => '3D model', data: () => S,
      extra: [['⬇ PNG', () => { shot().toBlob((b) => JE.download(b, nm() + '.png')); }], ['⬇ Word', async () => JE.download(await JE.doc.docx(modelDoc()), nm() + '.docx')], ['⬇ PDF', () => JE.doc.pdf(modelDoc(), nm() + '.pdf')]] });
    const views = h('div', { class: 'tools' }, [['Iso', [1, -1, 0.8]], ['Top', [0, 0.001, 1]], ['Front', [0, -1, 0.0]], ['Right', [1, 0, 0]]].map(([l, d]) => h('button', { class: 'btn sm', onclick: () => T && fit(new T.Vector3(...d)) }, l + ' view')), h('button', { class: 'btn sm', onclick: () => fit() }, 'Fit'), h('span', { class: 'status' }, 'Drag = rotate · right-drag = pan · wheel = zoom · click an object to select it'));
    /* ---- import existing models / drawings ---- */
    const imp = { unit: 'auto', yUp: false, wall: 3 };
    function addMeshes(meshes, unit, yUp, note) {
      if (!meshes.length) throw new Error('Nothing that can be shown in 3D was found.' + note);
      const info = JE.imp.normalise(meshes, unit, yUp);
      if (info.tris > 150000) throw new Error(`This model has ${Math.round(info.tris)} triangles, which is too heavy. Simplify or export fewer parts (limit 150,000).`);
      const added = meshes.map((m) => ({ ...mk('cyl'), ...m, id: JE.uid(), kind: 'mesh', x: 0, y: 0, z: 0, k: 1, rz: 0, op: 1 }));
      S.objs.push(...added); selId = added[0].id; changed(); rebuild(); fit(); drawPanel();
      JE.toast(`Imported ${info.size.join(' x ')} m (file units ${info.guessed ? 'guessed as ' : ''}${info.unit}). If the size is wrong, choose “File units” and import again.` + note, 'ok');
    }
    /* wall height is entered in metres; convert to the file's own units before raising */
    const wallIn = (unit, prims) => {
      if (!(imp.wall > 0)) return 0;
      let u = unit;
      if (!JE.imp.METRES[u]) { let lo = Infinity, hi = -Infinity; prims.forEach((p) => (p.pts || [[p.x, p.y]]).forEach((q) => { lo = Math.min(lo, q[0], q[1]); hi = Math.max(hi, q[0], q[1]); })); u = hi - lo > 200 ? 'mm' : 'm'; }
      return imp.wall / JE.imp.METRES[u];
    };
    async function importFile(file) {
      const ext = file.name.split('.').pop().toLowerCase(), chosen = imp.unit === 'auto' ? '' : imp.unit;
      if (ext === 'stl') return addMeshes(JE.imp.stl(await file.arrayBuffer()), chosen, imp.yUp, '');
      if (ext === 'obj') return addMeshes(JE.imp.obj(await JE.imp.readText(file)), chosen, imp.yUp, '');
      if (ext === 'dxf') { const r = JE.imp.dxf(await JE.imp.readText(file)), u = chosen || r.unit; return addMeshes(JE.imp.primMeshes(r.prims, wallIn(u, r.prims)), u, imp.yUp, JE.imp.report(r)); }
      throw new Error('3D import reads DXF, STL and OBJ. For DWG, SKP, STEP or IFC, export to one of these from the original program.');
    }
    function from2D() {
      const d = JE.store.getDraft('draw2d'), shapes = d && d.data && d.data.shapes;
      if (!shapes || !shapes.length) throw new Error('The 2D Drawing tab is empty. Draw or import a plan there first.');
      const prims = shapes.map((s) => (s.t === 'line' ? { k: 'line', pts: [[s.x1, s.y1, 0], [s.x2, s.y2, 0]], c: s.c } : s.t === 'rect' ? { k: 'line', closed: true, pts: [[s.x1, s.y1, 0], [s.x2, s.y1, 0], [s.x2, s.y2, 0], [s.x1, s.y2, 0]], c: s.c }
        : s.t === 'circle' ? { k: 'circle', x: s.x, y: s.y, z: 0, r: s.r, c: s.c } : s.t === 'poly' ? { k: 'line', closed: s.closed, pts: s.pts.map((p) => [p[0], p[1], 0]), c: s.c } : null)).filter(Boolean);
      const u = JE.imp.METRES[d.data.unit] ? d.data.unit : '';
      addMeshes(JE.imp.primMeshes(prims, wallIn(u, prims)), u, false, '');
    }
    const guardImp = (fn) => async () => { try { await fn(); } catch (e) { console.error(e); JE.toast(e.message || String(e), 'err'); } };
    const fileIn = h('input', { type: 'file', accept: '.dxf,.stl,.obj', style: { display: 'none' }, onchange: guardImp(async () => { const f = fileIn.files[0]; fileIn.value = ''; if (f) await importFile(f); }) });
    const impRow = h('div', { class: 'tools' }, h('button', { class: 'btn sm pri', onclick: () => fileIn.click() }, '⬆ Import DXF / STL / OBJ'), fileIn,
      h('button', { class: 'btn sm', onclick: guardImp(from2D) }, 'Bring in the 2D drawing'),
      h('label', null, 'File units', JE.ui.select([['auto', 'Auto'], ['mm', 'mm'], ['cm', 'cm'], ['m', 'm'], ['in', 'inch'], ['ft', 'feet']], imp.unit, (v) => { imp.unit = v; })),
      h('label', null, 'Raise flat plans to (m)', h('input', { type: 'number', step: 'any', min: 0, value: imp.wall, oninput: (e) => { imp.wall = JE.num(e.target.value); } })),
      h('label', null, h('input', { type: 'checkbox', onchange: (e) => { imp.yUp = e.target.checked; } }), 'File is Y-up'));

    el.append(h('h1', null, 'Basic 3D Model'), h('p', { class: 'sub' }, 'Block out rooms, plant rooms, tanks, pumps, AHUs and pipe runs in 3D. Z is vertical; units are metres.'), bar, impRow, msg, h('div', { class: 'd3grid' }, panel, h('div', null, views, stage)));
    drawPanel();

    ensureThree().then(() => {
      T = window.THREE; msg.remove();
      renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setClearColor(0xf4f6f9); stage.append(renderer.domElement);
      scene = new T.Scene(); camera = new T.PerspectiveCamera(45, 1, 0.1, 2000); camera.up.set(0, 0, 1);
      scene.add(new T.AmbientLight(0xffffff, 0.65)); const dl = new T.DirectionalLight(0xffffff, 0.8); dl.position.set(8, -6, 12); scene.add(dl);
      grid = new T.GridHelper(40, 40, 0x8899aa, 0xd0d6de); grid.rotation.x = Math.PI / 2; scene.add(grid); scene.add(new T.AxesHelper(2));
      controls = new T.OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
      const resize = () => { const w = stage.clientWidth || 600, hh = stage.clientHeight || 520; renderer.setSize(w, hh); camera.aspect = w / hh; camera.updateProjectionMatrix(); };
      resize(); window.addEventListener('resize', resize); rebuild(); fit();
      const ray = new T.Raycaster(), m = new T.Vector2(); let down = null;
      renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
      renderer.domElement.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const r = renderer.domElement.getBoundingClientRect(); m.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(m, camera); const hit = ray.intersectObjects(group.children.filter((c) => c.isMesh))[0]; if (hit) { selId = S.objs[hit.object.userData.idx].id; drawPanel(); } });
      const loop = () => { if (!stage.isConnected) { renderer.dispose(); return; } raf = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
      loop();
    }).catch((e) => { msg.className = 'msg err'; msg.textContent = e.message; });
  }

  JE.register({ id: 'draw3d', title: '3D Model', icon: '🧊', group: 'Drawing', desc: 'Block-model rooms, tanks, pumps, AHUs and pipe runs in 3D; export image / Word / PDF with object schedule.', render });
})();
