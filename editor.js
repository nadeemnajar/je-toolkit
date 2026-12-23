/* editor.js – router, form helpers, and the shared "editor" (form + live preview + save + export) */
(function () {
  const JE = window.JE, h = JE.h;

  /* ---------------- module registry & router ---------------- */
  // JE.register({ id, title, icon, group, desc, render(el, record|null) })
  JE.register = (m) => JE.modules.push(m);
  JE.pending = null;
  JE.go = function (id, rec) {
    JE.pending = rec || null;
    if (location.hash === '#/' + id) JE.route(); else location.hash = '#/' + id;
  };
  JE.route = function () {
    const id = (location.hash || '#/home').slice(2) || 'home';
    const m = JE.modules.find((x) => x.id === id) || JE.modules[0];
    const rec = JE.pending; JE.pending = null;
    const main = document.getElementById('main');
    main.replaceChildren();
    document.querySelectorAll('#side a').forEach((a) => a.classList.toggle('on', a.dataset.id === m.id));
    document.getElementById('side').classList.remove('open');
    try { m.render(main, rec); } catch (e) { console.error(e); main.append(h('div', { class: 'msg err' }, 'Error: ' + e.message)); }
    window.scrollTo(0, 0);
  };
  JE.start = function () {
    const side = document.getElementById('side');
    side.append(h('div', { class: 'brand' }, 'JE Mechanical Toolkit', h('small', null, 'v' + JE.version + ' · works offline-first')));
    const order = ['Start', 'Documents', 'Design', 'Drawing', 'Data', 'System'];
    order.forEach((g) => {
      const ms = JE.modules.filter((m) => (m.group || 'Start') === g && !m.hidden);
      if (!ms.length) return;
      side.append(h('div', { class: 'grp' }, g));
      ms.forEach((m) => side.append(h('a', { href: '#/' + m.id, 'data-id': m.id }, (m.icon || '•') + '  ' + m.title)));
    });
    document.getElementById('burger').onclick = () => side.classList.toggle('open');
    window.addEventListener('hashchange', JE.route);
    JE.route();
  };

  /* ---------------- form helpers ---------------- */
  const U = (JE.ui = {});
  U.field = (label, input, hint, cls) => h('div', { class: 'field ' + (cls || '') }, label ? h('label', null, label) : null, input, hint ? h('div', { class: 'hint' }, hint) : null);
  U.select = (options, value, onchange) => {
    const s = h('select', { onchange: (e) => onchange(e.target.value) },
      options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v }, l); }));
    s.value = value;
    if (s.value !== String(value) && options.length) s.selectedIndex = 0;
    return s;
  };
  // bind(state, update, rebuild) -> small factory for inputs that write into state
  U.bind = function (state, update, rebuild) {
    const mk = (label, key, attrs, o = {}, tag = 'input') => U.field(label,
      h(tag, { ...attrs, value: state[key] ?? '', oninput: (e) => { state[key] = e.target.value; update(); } }), o.hint);
    return {
      text: (l, k, o = {}) => mk(l, k, { type: 'text', placeholder: o.ph, list: o.list }, o),
      num: (l, k, o = {}) => mk(l, k, { type: 'number', step: o.step || 'any', placeholder: o.ph }, o),
      date: (l, k, o = {}) => mk(l, k, { type: 'date' }, o),
      area: (l, k, o = {}) => mk(l, k, { rows: o.rows || 3, placeholder: o.ph }, o, 'textarea'),
      sel: (l, k, opts, o = {}) => U.field(l, U.select(opts, state[k] ?? '', (v) => { state[k] = v; update(); if (o.rebuild && rebuild) rebuild(); if (o.onchange) o.onchange(v); }), o.hint),
      chk: (l, k, o = {}) => U.field(null, h('label', null, h('input', { type: 'checkbox', checked: !!state[k], onchange: (e) => { state[k] = e.target.checked; update(); if (o.rebuild && rebuild) rebuild(); } }), l), o.hint, 'chk')
    };
  };
  // editable table of rows
  U.grid = function ({ rows, cols, update, newRow, calc, addLabel }) {
    const wrap = h('div', { class: 'gridwrap' });
    const table = h('table', { class: 'grid' });
    function build() {
      table.replaceChildren();
      table.append(h('thead', null, h('tr', null, h('th', null, '#'),
        cols.map((c) => h('th', { style: c.w ? { width: c.w } : null }, c.label)), calc ? h('th', null, calc.label) : null, h('th', null, ''))));
      const tb = h('tbody');
      rows.forEach((r, i) => {
        const cc = calc ? h('td', { class: 'calc' }) : null;
        const refresh = () => { if (cc) cc.textContent = calc.f(r); };
        const move = (d) => { const j = i + d; if (j < 0 || j >= rows.length) return; [rows[i], rows[j]] = [rows[j], rows[i]]; build(); update(); };
        const tr = h('tr', null, h('td', { class: 'idx' }, i + 1),
          cols.map((c) => {
            const a = { value: r[c.k] ?? '', placeholder: c.ph || '', oninput: (e) => { r[c.k] = e.target.value; refresh(); update(); }, onchange: c.onChange ? () => { c.onChange(r); build(); update(); } : null };
            let inp;
            if (c.type === 'select') inp = U.select(c.opts, r[c.k] ?? c.opts[0][0] ?? c.opts[0], (v) => { r[c.k] = v; refresh(); update(); });
            else if (c.type === 'textarea') inp = h('textarea', { ...a, rows: c.rows || 2 });
            else inp = h('input', { ...a, type: c.type || 'text', step: c.type === 'number' ? 'any' : null, list: c.list || null });
            if (c.type === 'select' && r[c.k] === undefined) r[c.k] = inp.value;
            return h('td', null, inp);
          }), cc,
          h('td', { class: 'act' }, h('button', { class: 'ico', title: 'Up', onclick: () => move(-1) }, '↑'), h('button', { class: 'ico', title: 'Down', onclick: () => move(1) }, '↓'),
            h('button', { class: 'ico', title: 'Delete row', onclick: () => { rows.splice(i, 1); build(); update(); } }, '✕')));
        refresh(); tb.append(tr);
      });
      table.append(tb);
    }
    build();
    wrap.append(table, h('button', { class: 'btn sm', onclick: () => { rows.push(newRow()); build(); update(); } }, addLabel || '+ Add row'));
    return wrap;
  };

  /* ---------------- calculation-result renderer (used by design tools) ---------------- */
  U.results = function (res) {
    const box = h('div', { class: 'res' });
    if (!res) return box;
    if (res.rows && res.rows.length) {
      box.append(h('table', null, res.rows.map((r) => h('tr', { class: r[3] ? 'em' : '' }, h('td', null, r[0]), h('td', { class: 'v' }, r[1]), h('td', null, r[2] || '')))));
    }
    (res.tables || []).forEach((t) => {
      box.append(h('h4', null, t.title));
      box.append(h('table', null, h('tr', null, t.head.map((x) => h('th', null, x))), t.rows.map((r) => h('tr', null, r.map((c) => h('td', null, c))))));
    });
    (res.warn || []).forEach((w) => box.append(h('div', { class: 'warn' }, '⚠ ' + w)));
    (res.notes || []).forEach((w) => box.append(h('div', { class: 'note' }, w)));
    return box;
  };

  /* ---------------- shared editor ----------------
     cfg: { type, moduleId, title, defaults(), form(formEl,state,update,rebuild), doc(state), autoTitle(state), draftKey, back() }
  */
  JE.editor = function (el, cfg, rec) {
    el.replaceChildren();
    const draftKey = cfg.draftKey || cfg.type;
    let state, id, title, restored = false;
    if (rec) { rec = JE.migrate(JE.clone(rec)); state = rec.data; id = rec.id; title = rec.title || ''; }
    else {
      const d = JE.store.getDraft(draftKey);
      if (d && d.data) { state = d.data; id = d.id; title = d.title || ''; restored = true; }
      else { state = cfg.defaults(); id = JE.uid(); title = ''; }
    }
    const previewEl = h('div', { class: 'preview' });
    const formEl = h('div', { class: 'form' });
    let timer;
    const toRec = () => ({ id, type: cfg.type, title: title || (cfg.autoTitle && cfg.autoTitle(state)) || cfg.title, schema: JE.schema, updated: new Date().toISOString(), data: state });
    const refresh = () => {
      try { previewEl.replaceChildren(JE.doc.html(cfg.doc(state))); } catch (e) { previewEl.replaceChildren(h('div', { class: 'msg err' }, 'Preview error: ' + e.message)); console.error(e); }
    };
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { refresh(); JE.store.setDraft(draftKey, { id, title, data: state, type: cfg.type }); }, 150);
    };
    const rebuild = () => { formEl.replaceChildren(); cfg.form(formEl, state, update, rebuild); update(); };
    const fname = () => JE.safeName(title || (cfg.autoTitle && cfg.autoTitle(state)) || cfg.title);

    const titleIn = h('input', { class: 'title-in', placeholder: 'Name for saving (e.g. "VRF – Ward 5 SKIMS")', value: title, oninput: (e) => { title = e.target.value; update(); } });
    const btn = (label, cls, fn) => h('button', { class: 'btn ' + (cls || ''), onclick: fn }, label);
    const guard = (fn) => async () => { try { await fn(); } catch (e) { console.error(e); JE.toast(e.message || String(e), 'err'); } };

    const bar = h('div', { class: 'bar' }, titleIn,
      btn('💾 Save here', '', guard(() => { const r = toRec(); JE.store.save(r); JE.toast('Saved on this device', 'ok'); })),
      btn('☁ Save to GitHub', 'pri', guard(async () => { const r = toRec(); JE.store.save(r); JE.toast('Uploading to GitHub…'); await JE.gh.saveRecord(r); JE.toast('Saved to GitHub', 'ok'); })),
      btn('⬇ Word', '', guard(async () => { JE.download(await JE.doc.docx(cfg.doc(state)), fname() + '.docx'); })),
      btn('⬇ PDF', '', guard(() => JE.doc.pdf(cfg.doc(state), fname() + '.pdf'))),
      btn('🖨 Print', '', () => window.print()),
      btn('＋ New', 'danger', () => { if (confirm('Start a new blank one? (Unsaved changes on this screen will be lost.)')) { JE.store.clearDraft(draftKey); JE.editor(el, cfg, null); } }));

    el.append(...[
      cfg.back ? h('a', { class: 'backlink', onclick: cfg.back }, '← Back') : null,
      h('h1', null, cfg.title), cfg.sub ? h('p', { class: 'sub' }, cfg.sub) : null,
      restored ? h('div', { class: 'msg' }, 'Restored your last unsaved draft. Use “＋ New” for a blank form.') : null,
      bar, h('div', { class: 'split' }, formEl, previewEl)].filter(Boolean));
    cfg.form(formEl, state, update, rebuild);
    refresh();
  };
})();
