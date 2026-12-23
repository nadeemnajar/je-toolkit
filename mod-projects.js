/* mod-projects.js – register of works / projects (name, allotment no. + date, firm, records),
   re-used by Estimates, Work Done Estimate, Bill Verification, Damage Report and Drawings. */
(function () {
  const JE = window.JE, h = JE.h;
  const KEY = 'je.projects';
  const ORDER_TYPES = ['Allotment Order / GeM Contract', 'Allotment Order', 'GeM Contract', 'Supply Order', 'Work Order', 'Purchase Order'];
  const FIELDS = [ // key, label, input type
    ['name', 'Name of work / project', 'area'], ['allotNo', 'Allotment / order No.'], ['allotDate', 'Allotment / order date', 'date'],
    ['orderType', 'Order type', 'order'], ['firm', 'Firm / agency (without “M/S”)'], ['place', 'Firm’s place'], ['location', 'Location / building of work'],
    ['amount', 'Allotted amount ₹', 'number'], ['mbook', 'M-Book No.'], ['mbookPages', 'M-Book page nos.'], ['jobReg', 'Job Register No.'], ['jobRegPages', 'Job Register page nos.'],
    ['startDate', 'Date of start', 'date'], ['compDate', 'Date of completion', 'date'],
    ['remarks', 'Remarks', 'area']
  ];
  const blank = () => ({ ...FIELDS.reduce((o, f) => ((o[f[0]] = ''), o), {}), id: JE.uid(), orderType: 'Allotment Order' });

  /* ---------------- store (deleted items stay as markers so that sync does not bring them back) ---------------- */
  const P = (JE.projects = {
    raw: () => JE.store.json(KEY, []),
    list() { return this.raw().filter((p) => !p.deleted).sort((a, b) => (b.updated || '').localeCompare(a.updated || '')); },
    get(id) { return this.list().find((p) => p.id === id); },
    save(p) {
      const rec = { ...p, updated: new Date().toISOString() };
      JE.store.setJson(KEY, [...this.raw().filter((x) => x.id !== p.id), rec]);
      return rec;
    },
    remove(id) { JE.store.setJson(KEY, [...this.raw().filter((x) => x.id !== id), { id, deleted: true, updated: new Date().toISOString() }]); },
    merge(other) { // newest copy of each project wins
      const m = new Map(this.raw().map((p) => [p.id, p]));
      (other || []).forEach((p) => { if (p && p.id && (!m.has(p.id) || (p.updated || '') > (m.get(p.id).updated || ''))) m.set(p.id, p); });
      JE.store.setJson(KEY, [...m.values()]);
    },
    async sync() {
      const path = JE.gh.path('projects/projects.json');
      const f = await JE.gh.getFile(path);
      if (f) this.merge(JSON.parse(f.text));
      await JE.gh.putFile(path, JSON.stringify(this.raw(), null, 2), 'Update project register');
    },
    label: (p) => [p.name.replace(/\s+/g, ' ').slice(0, 70), p.allotNo ? '— ' + p.allotNo : '', p.allotDate ? 'dt. ' + JE.dmy(p.allotDate) : ''].filter(Boolean).join(' '),
    orderRef: (p) => (p.allotNo ? `${p.orderType || 'Allotment Order'} No. ${p.allotNo}${p.allotDate ? ' Dated ' + JE.dmy(p.allotDate) : ''}` : ''),
    firmName: (p) => (p.firm ? 'M/S ' + p.firm.replace(/^\s*M\/?s\.?\s+/i, '') : ''),
    /* copy only the values that exist, so a half-filled project never wipes what is typed in the form */
    put(target, values) { Object.entries(values).forEach(([k, v]) => { if (v !== '' && v !== undefined && v !== null) target[k] = v; }); }
  });

  /* ---------------- link with document modules ----------------
     cfg: { title, defaults(), apply(state, project), extract(state) -> partial project } */
  const targets = {};
  P.link = (type, cfg) => { targets[type] = cfg; };

  P.picker = function (type, s, rebuild) {
    const cfg = targets[type], list = P.list();
    let chosen = P.get(s.projectId) ? s.projectId : '';
    const sel = JE.ui.select([['', list.length ? '— choose a project —' : '— no projects yet: add them in the Projects tab —'], ...list.map((p) => [p.id, P.label(p)])], chosen, (v) => { chosen = v; });
    const fill = () => {
      const p = P.get(chosen);
      if (!p) return JE.toast('Choose a project first', 'err');
      s.projectId = p.id; cfg.apply(s, p); rebuild(); JE.toast('Filled from project', 'ok');
    };
    const add = () => {
      const got = cfg.extract(s);
      if (!(got.name || '').trim()) return JE.toast('Enter the name of work first', 'err');
      const same = P.list().find((p) => (got.allotNo ? p.allotNo === got.allotNo : p.name.trim() === got.name.trim()));
      if (same && !confirm('“' + P.label(same) + '” is already in Projects. Update it with the values from this form?')) return;
      const p = same ? { ...same } : blank();
      P.put(p, got); s.projectId = P.save(p).id; rebuild(); JE.toast(same ? 'Project updated' : 'Added to Projects', 'ok');
    };
    return h('div', { class: 'card projpick' }, h('b', null, '🗂 Project'),
      h('div', { class: 'bar' }, sel, h('button', { class: 'btn sm pri', onclick: fill }, 'Fill form'), cfg.extract ? h('button', { class: 'btn sm', onclick: add }, '＋ Save to Projects') : null));
  };

  /* start a new document of a given type, pre-filled from a project */
  function startFrom(type, p) {
    const cfg = targets[type];
    const d = JE.store.getDraft(type);
    if (d && d.data && !confirm('This replaces the unsaved draft in “' + cfg.title + '”. Continue? (Use “Save here” there first if you need it.)')) return;
    const data = cfg.defaults(); cfg.apply(data, p); data.projectId = p.id;
    JE.go(type, { id: JE.uid(), type, title: '', schema: JE.schema, data });
    JE.store.setDraft(type, { id: JE.uid(), title: '', data, type });
  }

  /* ---------------- CSV ---------------- */
  function parseCSV(text) {
    const out = []; let row = [], cur = '', q = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur || row.length) { row.push(cur); out.push(row); }
    return out.filter((r) => r.some((x) => x.trim()));
  }
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const toCSV = () => '\uFEFF' + [FIELDS.map((f) => f[1]), ...P.list().map((p) => FIELDS.map((f) => (f[2] === 'date' ? JE.dmy(p[f[0]]) : p[f[0]])))].map((r) => r.map(cell).join(',')).join('\r\n');
  const isoDate = (v) => {
    const s = String(v || '').trim();
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  };
  function importCSV(text) {
    const rows = parseCSV(text);
    if (rows.length < 2) throw new Error('The CSV has no data rows.');
    const norm = (t) => t.toLowerCase().replace(/[^a-z]/g, '');
    const map = rows[0].map((title) => {
      const t = norm(title);
      const exact = FIELDS.find((f) => norm(f[1]) === t || f[0].toLowerCase() === t);
      if (exact) return exact;
      const key = /mbook.*page/.test(t) ? 'mbookPages' : /mbook/.test(t) ? 'mbook' : /jobreg.*page/.test(t) ? 'jobRegPages' : /jobreg/.test(t) ? 'jobReg'
        : /(allot|order).*date|^date/.test(t) ? 'allotDate' : /(allot|order)/.test(t) ? 'allotNo' : /nameofwork|project|^work|^name/.test(t) ? 'name' : /firm|agency/.test(t) ? 'firm' : /amount|cost/.test(t) ? 'amount' : null;
      return FIELDS.find((f) => f[0] === key) || null;
    });
    if (!map.some((f) => f && f[0] === 'name')) throw new Error('The first row must have a “Name of work” column.');
    let added = 0, updated = 0, badDates = 0;
    rows.slice(1).forEach((r) => {
      const got = {};
      map.forEach((f, i) => {
        if (!f) return;
        const v = (r[i] || '').trim().replace(/^'(?=[=+\-@])/, '');
        if (f[2] === 'date') { got[f[0]] = isoDate(v); if (v && !got[f[0]]) badDates++; } else got[f[0]] = v;
      });
      if (!got.name) return;
      const same = P.list().find((p) => p.name === got.name && (p.allotNo || '') === (got.allotNo || ''));
      const p = same ? { ...same } : blank(); P.put(p, got); P.save(p); if (same) updated++; else added++;
    });
    return `${added} added, ${updated} updated` + (badDates ? `; ${badDates} date(s) not read (use dd-mm-yyyy)` : '');
  }

  /* ---------------- the Projects tab ---------------- */
  function render(el) {
    el.replaceChildren();
    let cur = blank(), q = '';
    const formBox = h('div'), listBox = h('div');
    const guard = (fn) => async () => { try { await fn(); } catch (e) { console.error(e); JE.toast(e.message || String(e), 'err'); } };

    const drawForm = () => {
      const f = JE.ui.bind(cur, () => {}, drawForm);
      const inp = ([k, l, type]) => (type === 'area' ? f.area(l, k, { rows: 2 }) : type === 'date' ? f.date(l, k) : type === 'number' ? f.num(l, k) : type === 'order' ? f.sel(l, k, ORDER_TYPES) : f.text(l, k));
      const by = (k) => inp(FIELDS.find((x) => x[0] === k));
      const editing = !!P.get(cur.id);
      formBox.replaceChildren(h('div', { class: 'card' }, h('b', null, editing ? 'Edit project' : 'Add a project'),
        by('name'), h('div', { class: 'row3' }, by('allotNo'), by('allotDate'), by('orderType')),
        h('div', { class: 'row3' }, by('firm'), by('place'), by('amount')), by('location'),
        h('details', null, h('summary', null, 'M-Book, Job Register, work dates and remarks'), h('div', { class: 'row2' }, by('startDate'), by('compDate')), h('div', { class: 'row2' }, by('mbook'), by('mbookPages')), h('div', { class: 'row2' }, by('jobReg'), by('jobRegPages')), by('remarks')),
        h('div', { class: 'bar', style: { marginTop: '10px', marginBottom: 0 } },
          h('button', { class: 'btn pri', onclick: () => {
            if (!cur.name.trim()) return JE.toast('Name of work is required', 'err');
            try { P.save(cur); } catch (e) { return JE.toast('Could not save: browser storage is full', 'err'); }
            JE.toast(editing ? 'Project updated' : 'Project added', 'ok'); cur = blank(); drawForm(); drawList();
          } }, editing ? 'Save changes' : 'Add project'),
          editing ? h('button', { class: 'btn', onclick: () => { cur = blank(); drawForm(); } }, 'Cancel') : null)));
    };
    const drawList = () => {
      const needle = q.toLowerCase();
      const list = P.list().filter((p) => !needle || FIELDS.some((f) => String(p[f[0]] || '').toLowerCase().includes(needle)) || JE.dmy(p.allotDate).includes(needle));
      if (!list.length) { listBox.replaceChildren(h('p', { class: 'sub' }, q ? 'No project matches.' : 'No projects yet.')); return; }
      listBox.replaceChildren(h('div', { class: 'gridwrap' }, h('table', { class: 'list' },
        h('tr', null, ['Name of work', 'Allotment No. / date', 'Firm', 'Amount ₹', 'Use in', ''].map((x) => h('th', null, x))),
        list.map((p) => h('tr', null,
          h('td', null, p.name, (p.ccs || []).length ? h('div', { class: 'sub', style: { margin: 0 } }, p.ccs.map((r) => r.no + (JE.num(r.released) ? ' released ₹ ' + JE.inr(JE.num(r.released)) : '')).join(' · ')) : null), h('td', null, p.allotNo || '—', h('br'), JE.dmy(p.allotDate)), h('td', null, p.firm), h('td', null, p.amount ? JE.inr(JE.num(p.amount)) : ''),
          h('td', null, h('div', { class: 'useins' }, Object.entries(targets).map(([type, t]) => h('button', { class: 'btn sm', onclick: () => startFrom(type, p) }, t.title)))),
          h('td', { style: { whiteSpace: 'nowrap' } },
            h('button', { class: 'btn sm', onclick: () => { cur = { ...blank(), ...p }; drawForm(); formBox.scrollIntoView({ behavior: 'smooth' }); } }, 'Edit'), ' ',
            h('button', { class: 'btn sm danger', title: 'Delete', onclick: () => { if (confirm('Delete project “' + P.label(p) + '”? Documents already made are not affected.')) { P.remove(p.id); if (cur.id === p.id) { cur = blank(); drawForm(); } drawList(); } } }, '✕')))))));
    };

    const file = h('input', { type: 'file', accept: '.csv', style: { display: 'none' }, onchange: guard(async () => {
      const f = file.files[0]; if (!f) return; file.value = '';
      JE.toast(importCSV(await f.text()), 'ok'); drawList();
    }) });
    el.append(h('h1', null, 'Projects / Works'),
      h('p', { class: 'sub' }, 'Enter each work once with its allotment number and date, then pull it into estimates, work done estimates, bill verification and damage reports.'),
      formBox,
      h('div', { class: 'bar' }, h('input', { class: 'title-in', placeholder: 'Search name, allotment no., firm, date…', oninput: (e) => { q = e.target.value; drawList(); } }),
        h('button', { class: 'btn pri', onclick: guard(async () => { JE.toast('Syncing…'); await P.sync(); drawList(); JE.toast('Projects synced with GitHub', 'ok'); }) }, '☁ Sync with GitHub'),
        h('button', { class: 'btn', onclick: () => file.click() }, '⬆ Import CSV'),
        h('button', { class: 'btn', onclick: () => JE.download(new Blob([toCSV()], { type: 'text/csv' }), 'projects-' + JE.todayISO() + '.csv') }, '⬇ Export CSV'), file),
      listBox);
    drawForm(); drawList();
  }

  JE.register({ id: 'projects', title: 'Projects', icon: '🗂', group: 'Start', desc: 'Works with allotment no. and date, re-used across documents.', render });
  JE._projects = { importCSV, toCSV };
})();
