/* mod-damage.js – Damage Report (printed and submitted as hard copy) driven by AMC lists.
   AMC lists live in the "AMC lists" tab: add manually, or upload a .docx (rate-contract price schedule), .csv or .json.
   Each AMC list carries its title, firm, AMC / LOI no., office lines, signatories and the item / rate schedule. */
(function () {
  const JE = window.JE, h = JE.h, n = JE.num;
  const KEY = 'je.amcs';

  /* ---------------- AMC library ---------------- */
  const A = (JE.amc = {
    list() { let l = JE.store.json(KEY, null); if (!l) { l = JE.clone(JE.amcSamples || []); JE.store.setJson(KEY, l); } return l; },
    save(l) { JE.store.setJson(KEY, l); },
    get(id) { return this.list().find((a) => a.id === id); },
    blank() {
      return { id: JE.uid(), name: '', title: '', firm: '', amcNo: '', amcDate: '', reportPrefix: '', reportedBy: 'Junior Engineer', office1: JE.settings.office.line1, office2: JE.settings.office.line2,
        signers: 'J.E, AE, AEE', eeLine: 'Executive Engineer Mechanical and Hospital\nSKIMS/JVC, Srinagar', recommend: 'The work is of emergent nature and has been taken up for execution through standing AMC. It is requested that the action taken may kindly be confirmed.', items: [] };
    }
  });

  /* ---------------- importers ---------------- */
  const colMap = (head) => {
    const m = {}; head.forEach((c, i) => { const t = c.toLowerCase();
      if (m.no === undefined && /^(s\.?\s*no|sr\.?|sl\.?|item\s*no|no\.?)/.test(t)) m.no = i;
      else if (m.desc === undefined && /desc|particular|name of work|item|work/.test(t)) m.desc = i;
      else if (m.qty === undefined && /qty|quantity/.test(t)) m.qty = i;
      else if (m.unit === undefined && /unit|uom/.test(t)) m.unit = i;
      else if (m.rate === undefined && /rate|amount|price|cost/.test(t)) m.rate = i; });
    return m.desc !== undefined && (m.rate !== undefined || m.qty !== undefined) ? m : null;
  };
  function rowsToItems(rows) {
    const items = []; let parent = null, cnt = 0, auto = 0;
    rows.forEach((r) => {
      const get = (k) => (r[k] === undefined ? '' : String(r[k]).replace(/\u00a0/g, ' ').trim());
      const desc = get('desc'); if (!desc) return;
      const no = get('no').replace(/\.+$/, ''), isParent = (no && /^\d/.test(no)) || (!('no' in r) && !r.__sub);
      const it = { no: '', desc, qty: get('qty'), unit: get('unit'), rate: get('rate').replace(/,/g, ''), head: false };
      if (isParent) { parent = no || String(++auto); cnt = 0; it.no = parent; it.head = !it.qty && !it.rate; }
      else { cnt++; it.no = (parent || '0') + '.' + cnt; it.sub = true; }
      items.push(it);
    });
    return items;
  }
  async function parseDocx(file) {
    if (!window.JSZip) throw new Error('Reader library not loaded (internet needed).');
    const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
    const xml = await zip.file('word/document.xml').async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml'), W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const txt = (e) => [...e.getElementsByTagNameNS(W, 't')].map((t) => t.textContent).join('').replace(/\u00a0/g, ' ').trim();
    const kids = (e, name) => [...e.children].filter((c) => c.localName === name);
    const paras = [...doc.getElementsByTagNameNS(W, 'p')].map(txt).filter(Boolean);
    let items = [];
    for (const t of doc.getElementsByTagNameNS(W, 'tbl')) {
      const rows = kids(t, 'tr').map((r) => kids(r, 'tc').map(txt)); if (!rows.length) continue;
      const m = colMap(rows[0]); if (!m) continue;
      items = rowsToItems(rows.slice(1).map((r) => { const o = {}; Object.entries(m).forEach(([k, i]) => (o[k] = r[i])); if (m.no === undefined) delete o.no; return o; }));
      if (items.length) break;
    }
    const a = A.blank(), all = paras.join('\n');
    const pi = paras.findIndex((p) => /^price schedule/i.test(p));
    a.title = (pi >= 0 && paras[pi + 1]) || (paras.find((p) => /^(AMC|annual maintenance|rate contract)/i.test(p) && p.length < 200) || '');
    a.title = a.title.replace(/\s+/g, ' ').trim(); a.name = a.title;
    const fm = /M\/?s\.?\s+([A-Z][^,(]*?)(?:\s+a\s+Contractor|,|\()/i.exec(all); if (fm) a.firm = 'M/S ' + fm[1].trim();
    const nit = /e-?NIT No\.?\s*([^\s]+(?:\s*[A-Za-z0-9/ -]+?)?)\s+dated/i.exec(all); if (nit) a.note = 'e-NIT ' + nit[1].trim();
    a.items = items; return a;
  }
  const csvRows = (text) => { const out = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; } else cur += c; }
    if (cur || row.length) { row.push(cur); out.push(row); } return out.filter((r) => r.some((x) => x.trim())); };
  async function parseFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'docx') return parseDocx(file);
    if (ext === 'json') { const j = JSON.parse(await file.text()); const arr = Array.isArray(j) ? j : [j]; return arr.map((x) => Object.assign(A.blank(), x, { id: JE.uid() }))[0]; }
    if (ext === 'csv') {
      const rows = csvRows(await file.text()), m = colMap(rows[0]); if (!m) throw new Error('CSV needs a header row with description and rate / amount columns.');
      const a = A.blank(); a.name = a.title = file.name.replace(/\.csv$/i, '');
      a.items = rowsToItems(rows.slice(1).map((r) => { const o = {}; Object.entries(m).forEach(([k, i]) => (o[k] = r[i])); return o; })); return a;
    }
    throw new Error('Upload a .docx (price schedule table), .csv or .json file.');
  }

  /* ---------------- damage report ---------------- */
  const estText = (s) => { const v = n(s.est); return v > 0 && /^[\s\d.,]+$/.test(s.est || '') ? `Rs. ${JE.inr(v)}/- (${JE.rupeesInWords(v)})` : s.est || ''; };
  const itemLabel = (it) => `${it.no} ${it.desc}`.slice(0, 110);
  const itemTotal = (s) => JE.r2((s.items || []).reduce((a, r) => a + n(r.qty) * n(r.rate), 0));

  // an estimate row with the full wording from the AMC list (also repairs rows saved with a shortened description)
  const amcItem = (a, label) => a && a.items.find((x) => itemLabel(x) === label);
  function estRow(a, it) {
    const parent = it.sub && a.items.find((x) => !x.sub && x.no === String(it.no).split('.')[0]);
    return { no: it.no || '', group: parent ? parent.desc : '', desc: it.desc, unit: it.unit || '', qty: it.qty || '1', rate: it.rate || '' };
  }
  const estRows = (s) => (s.items || []).filter((r) => (r.desc || '').trim()).map((r) => {
    const a = A.get(s.amcId), it = amcItem(a, r.desc);
    return it ? { ...estRow(a, it), qty: r.qty, rate: r.rate, unit: r.unit } : r;
  });

  /* page 2 onwards: the estimate */
  function estimatePages(s, L, sg) {
    const rows = estRows(s); if (!rows.length) return [];
    const b = [{ t: 'page' }];
    [s.office1, ...L(s.office2)].filter(Boolean).forEach((x) => b.push({ t: 'h', text: x, size: 12, bold: false, underline: true, after: 0 }));
    b.push({ t: 'sp', n: 0.6 }, { t: 'h', text: 'Estimate', size: 12, underline: true }, { t: 'sp', n: 0.3 });
    b.push({ t: 'lr', left: 'NO . ' + (s.no || ''), right: 'Dated:- ' + JE.dmy(s.date) });
    if (s.work) b.push({ t: 'p', text: 'Name of work:- ' + s.work, bold: true });
    const ref = [s.title, s.agency, s.amcNo && 'AMC / LOI No. ' + s.amcNo, s.amcDate && 'Dated ' + JE.dmy(s.amcDate)].filter(Boolean).join(', ');
    if (ref) b.push({ t: 'p', text: 'Rates as per:- ' + ref });
    const C = (text, bold) => ({ text: String(text ?? ''), bold: !!bold });
    const body = []; let group = '';
    rows.forEach((r, i) => {
      if (r.group && r.group !== group) body.push(['', '', r.group, '', '', '', ''].map((x) => C(x)));
      group = r.group || '';
      const amt = JE.r2(n(r.qty) * n(r.rate));
      body.push([i + 1, r.no || '--', r.desc, r.unit, r.qty, n(r.rate) ? JE.inr(n(r.rate)) : '', amt ? JE.inr(amt) : ''].map((x) => C(x)));
    });
    const total = itemTotal(s);
    body.push(['', '', 'Total', '', '', '', JE.inr(total)].map((x) => C(x, true)));
    b.push({ t: 'table', head: ['S.No', 'AMC Item No.', 'Description of item', 'Unit', 'Qty', 'Rate (Rs.)', 'Amount (Rs.)'], widths: [7, 9, 42, 8, 7, 13, 14], align: ['c', 'c', 'l', 'c', 'c', 'r', 'r'], rows: body });
    if (total > 0) b.push({ t: 'p', text: 'Amount in words:- ' + JE.rupeesInWords(total), bold: true });
    if (sg.length) b.push({ t: 'sig', names: sg });
    if (s.eeLine) b.push({ t: 'sp', n: 0.6 }, { t: 'p', text: L(s.eeLine).join('\n'), bold: true, underline: true });
    return b;
  }

  function applyAmc(s, a, prev) {
    s.amcId = a.id; s.title = a.title || a.name; s.office1 = a.office1 || JE.settings.office.line1; s.office2 = a.office2 || JE.settings.office.line2; s.eeLine = a.eeLine || '';
    s.agency = a.firm || ''; s.amcNo = a.amcNo || ''; s.amcDate = a.amcDate || ''; s.reportedBy = a.reportedBy || ''; s.recommend = a.recommend || ''; s.signers = a.signers || 'J.E, AE, AEE';
    s.copyTo = s.agency ? s.agency + ' for information and necessary action.' : '';
    if (!s.no || (prev && s.no === prev.reportPrefix)) s.no = a.reportPrefix || '';
  }
  function defaults() {
    const s = { amcId: '', title: '', office1: '', office2: '', eeLine: '', no: '', date: '', work: '', equip: '', detail: '', cause: '', reportedOn: '', agency: '', amcNo: '', amcDate: '', est: '', items: [], reportedBy: '', recommend: '', copyTo: '', signers: '', showLogo: true };
    const a = A.list()[0]; if (a) applyAmc(s, a); return s;
  }
  function buildDoc(s) {
    const b = [], L = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
    if (s.showLogo && JE.emblem) b.push({ t: 'img', data: JE.emblem, w: 9, h: 14.4, frame: false });
    [s.office1, ...L(s.office2)].filter(Boolean).forEach((x, i) => b.push({ t: 'h', text: x, size: 12, bold: false, underline: true, after: 0 }));
    b.push({ t: 'sp', n: 0.6 }, { t: 'h', text: 'Damage Report', size: 12, underline: true }, { t: 'sp', n: 0.3 });
    b.push({ t: 'lr', left: 'NO . ' + (s.no || ''), right: 'Dated:- ' + JE.dmy(s.date) });
    const B = (x) => ({ text: x, bold: true });
    const rows = [
      ['1', B('Name of work:-  ' + (s.work || ''))], ['2', B('Name of Equipment Damaged/Location: - ' + (s.equip || ''))],
      ['3', B('Detail of Damage /repairs/replacement Required:- ' + (s.detail || ''))], ['4', B('Cause of Damage:-   ' + (s.cause || ''))],
      ['5', B('Date of Damage Reported upon:- ' + JE.dmy(s.reportedOn))], ['6', B('Name of proposed Agency/Firm ' + (s.agency || ''))],
      ['7', B('AMC No/LOI No. :- ' + (s.amcNo || '') + (s.amcDate ? ' Dated:-' + JE.dmy(s.amcDate) : ''))], ['8', B('Estimated Amount:- ' + estText(s.est || !itemTotal(s) ? s : { est: String(itemTotal(s)) }))],
      ['9', B('Reported by:- ' + (s.reportedBy || ''))], ['10', B('Recommendation for Execution: - ' + (s.recommend || ''))]];
    b.push({ t: 'table', head: ['S.No', s.title || 'AMC'], widths: [9, 91], align: ['c', 'l'], rows });
    const sg = String(s.signers || '').split(',').map((x) => x.trim()).filter(Boolean);
    if (sg.length) b.push({ t: 'sig', names: sg });
    if (s.eeLine) b.push({ t: 'sp', n: 0.6 }, { t: 'p', text: L(s.eeLine).join('\n'), bold: true, underline: true });
    const cc = L(s.copyTo);
    if (cc.length) { b.push({ t: 'p', text: 'Copy to:', bold: true, after: 0.5 }); cc.forEach((x, i) => b.push({ t: 'p', text: `${i + 1}. ${x}`, indent: 6, after: 0.5 })); }
    b.push(...estimatePages(s, L, sg));
    return { blocks: b };
  }
  function form(el, s, update, rebuild) {
    const f = JE.ui.bind(s, update, rebuild), lst = A.list();
    const cur = A.get(s.amcId), items = cur ? cur.items : [];
    const dl = h('datalist', { id: 'amc-items' }, items.map((it) => h('option', { value: itemLabel(it) })));
    const total = h('div', { class: 'msg ok' });
    const showTot = () => {
      const t = itemTotal(s), differs = t && s.est && n(s.est) !== t;
      total.className = differs ? 'msg err' : 'msg ok';
      total.textContent = 'Estimate total: Rs. ' + JE.inr(t) + (differs ? ' – differs from the amount typed under item 8. Clear that box to use this total.' : '');
    };
    const addSel = JE.ui.select([['', 'Add an item from the AMC list…'], ...items.map((it, i) => [String(i), itemLabel(it)]).filter(([i]) => !items[+i].head)], '', (v) => { if (v === '') return; s.items.push(estRow(cur, items[+v])); rebuild(); });
    const upd = () => { showTot(); update(); };
    showTot();
    const amcSel = JE.ui.select([['', '— none / manual —'], ...lst.map((a) => [a.id, a.name || a.title || 'Untitled AMC'])], s.amcId || '', (id) => { const prev = A.get(s.amcId), a = A.get(id); if (s.items.length && confirm('Remove the estimate items taken from the previous AMC list?')) s.items.length = 0; if (a) applyAmc(s, a, prev); else s.amcId = ''; rebuild(); });
    const insertSel = JE.ui.select([['', 'Insert description of an AMC item into “Name of work”…'], ...items.map((it, i) => [String(i), itemLabel(it)])], '', (v) => { if (v === '') return; const it = items[+v]; s.work = (s.work ? s.work + '\n' : '') + it.desc; rebuild(); });
    el.append(
      JE.projects.picker('damage', s, rebuild),
      h('div', { class: 'card' }, JE.ui.field('AMC list (defines title, firm, AMC no., signatories …)', amcSel, 'Manage or upload lists in the “AMC lists” tab above.'),
        f.area('Table heading (AMC title)', 'title', { rows: 2 }),
        h('div', { class: 'row2' }, f.text('Report No.', 'no'), f.date('Dated (leave blank to fill by hand)', 'date'))),
      h('div', { class: 'card' }, f.area('1. Name of work', 'work', { rows: 3 }), items.length ? JE.ui.field(null, insertSel) : null,
        f.area('2. Name of equipment damaged / location', 'equip', { rows: 2 }), f.area('3. Detail of damage / repairs / replacement required', 'detail', { rows: 3 }),
        f.area('4. Cause of damage', 'cause', { rows: 2 }), f.date('5. Date damage reported', 'reportedOn'),
        f.text('6. Proposed agency / firm', 'agency'), h('div', { class: 'row2' }, f.text('7. AMC / LOI No.', 'amcNo'), f.date('AMC / LOI date', 'amcDate'))),
      h('div', { class: 'card', oninput: () => setTimeout(showTot) }, h('b', null, 'Estimate (page 2 onwards)'), items.length ? JE.ui.field(null, addSel) : null, dl,
        JE.ui.grid({ rows: s.items, update: upd, addLabel: '+ Add item', newRow: () => ({ desc: '', unit: '', qty: '1', rate: '' }),
            cols: [{ k: 'desc', label: 'Item (type to search the AMC list)', type: 'textarea', rows: 2, list: 'amc-items', w: '48%', onChange: (r) => { const it = items.find((x) => itemLabel(x) === r.desc); if (it) { r.unit = it.unit; r.rate = it.rate; } } },
              { k: 'unit', label: 'Unit', w: '10%' }, { k: 'qty', label: 'Qty', type: 'number', w: '10%' }, { k: 'rate', label: 'Rate', type: 'number', w: '14%' }],
            calc: { label: 'Amount', f: (r) => (n(r.qty) * n(r.rate) ? JE.inr(n(r.qty) * n(r.rate)) : '') } }), total),
      h('div', { class: 'card' }, f.text('8. Estimated amount (blank = estimate total)', 'est')),
      h('div', { class: 'card' }, f.text('9. Reported by', 'reportedBy'), f.area('10. Recommendation for execution', 'recommend', { rows: 3 }),
        f.text('Signatories (comma separated, left → right)', 'signers'), f.area('Executive Engineer block', 'eeLine', { rows: 2 }), f.area('Copy to (one per line)', 'copyTo', { rows: 2 }),
        f.area('Office lines (below “Government of …”, one per line)', 'office2', { rows: 2 }), f.text('Government line', 'office1'), f.chk('Print State emblem', 'showLogo')));
  }

  JE.projects.link('damage', {
    title: 'Damage Report', defaults,
    apply: (s, p) => JE.projects.put(s, { work: p.name, equip: p.location, agency: JE.projects.firmName(p), amcNo: p.allotNo, amcDate: p.allotDate })
  });

  /* ---------------- AMC list manager ---------------- */
  function manager(box) {
    box.replaceChildren();
    const lists = A.list();
    const imp = h('input', { type: 'file', accept: '.docx,.csv,.json', style: { display: 'none' }, onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const a = await parseFile(f); a.name = a.name || a.title || f.name; JE.toast(`Read ${a.items.length} item(s). Please review and save.`, 'ok'); editAmc(box, a, true); } catch (err) { JE.toast(err.message, 'err'); } e.target.value = ''; } });
    const sync = (fn) => async () => { try { await fn(); } catch (e) { JE.toast(e.message, 'err'); } };
    box.append(h('p', { class: 'sub' }, 'Each AMC list holds the work items / rates and the details that go into the Damage Report. Upload the AMC document (Word price schedule, CSV or JSON) or enter a list by hand.'),
      h('div', { class: 'bar' }, h('button', { class: 'btn pri', onclick: () => imp.click() }, '⬆ Upload AMC list (.docx / .csv / .json)'), imp,
        h('button', { class: 'btn', onclick: () => editAmc(box, A.blank(), true) }, '＋ New AMC list'),
        h('button', { class: 'btn', onclick: sync(async () => { await JE.gh.putFile(JE.gh.path('library/amc-lists.json'), JSON.stringify(lists, null, 2), 'Update AMC lists'); JE.toast('AMC lists saved to GitHub', 'ok'); }) }, '☁ Save lists to GitHub'),
        h('button', { class: 'btn', onclick: sync(async () => { const f = await JE.gh.getFile(JE.gh.path('library/amc-lists.json')); if (!f) return JE.toast('No AMC lists on GitHub yet'); A.save(JSON.parse(f.text)); JE.toast('Loaded from GitHub', 'ok'); manager(box); }) }, '☁ Load lists from GitHub'),
        h('button', { class: 'btn', onclick: () => JE.download(new Blob([JSON.stringify(lists, null, 2)], { type: 'application/json' }), 'amc-lists.json') }, '⬇ Export JSON')),
      lists.length ? h('table', { class: 'list' }, h('tr', null, ['AMC list', 'Firm', 'AMC / LOI No.', 'Items', ''].map((x) => h('th', null, x))),
        lists.map((a) => h('tr', null, h('td', null, a.name || a.title), h('td', null, a.firm), h('td', null, a.amcNo), h('td', null, a.items.length),
          h('td', { style: { whiteSpace: 'nowrap' } }, h('button', { class: 'btn sm', onclick: () => editAmc(box, JE.clone(a), false) }, 'Edit'), ' ',
            h('button', { class: 'btn sm', onclick: () => { const c = JE.clone(a); c.id = JE.uid(); c.name += ' (copy)'; lists.push(c); A.save(lists); manager(box); } }, 'Duplicate'), ' ',
            h('button', { class: 'btn sm danger', onclick: () => { if (confirm('Delete this AMC list?')) { A.save(lists.filter((x) => x.id !== a.id)); manager(box); } } }, '✕'))))) : h('p', { class: 'sub' }, 'No AMC lists yet.'));
  }
  function editAmc(box, a, isNew) {
    box.replaceChildren();
    const f = JE.ui.bind(a, () => {}, null);
    box.append(h('a', { class: 'backlink', onclick: () => manager(box) }, '← Back to AMC lists'), h('h2', null, isNew ? 'New AMC list' : 'Edit AMC list'),
      h('div', { class: 'card' }, f.text('List name (shown in the selector)', 'name'), f.area('Title printed above the report table', 'title', { rows: 2 }),
        h('div', { class: 'row3' }, f.text('Firm / agency (e.g. M/S ABC Srinagar)', 'firm'), f.text('AMC / LOI No.', 'amcNo'), f.date('AMC / LOI date', 'amcDate')),
        h('div', { class: 'row2' }, f.text('Report No. prefix (e.g. MHSD-I/SKIMS/2026-27/)', 'reportPrefix'), f.text('“Reported by” default', 'reportedBy')),
        f.text('Government line', 'office1'), f.area('Office lines (one per line)', 'office2', { rows: 2 }),
        f.text('Signatories (comma separated)', 'signers'), f.area('Executive Engineer block', 'eeLine', { rows: 2 }), f.area('Default recommendation text', 'recommend', { rows: 3 })),
      h('div', { class: 'card' }, h('b', null, 'Items / rate schedule'), JE.ui.grid({ rows: a.items, update: () => {}, addLabel: '+ Add item', newRow: () => ({ no: '', desc: '', unit: '', qty: '1', rate: '' }),
        cols: [{ k: 'no', label: 'No.', w: '8%' }, { k: 'desc', label: 'Description', type: 'textarea', rows: 2, w: '50%' }, { k: 'unit', label: 'Unit', w: '10%' }, { k: 'qty', label: 'Qty', w: '8%' }, { k: 'rate', label: 'Rate', w: '12%' }] })),
      h('div', { class: 'bar' }, h('button', { class: 'btn pri', onclick: () => { const l = A.list(), i = l.findIndex((x) => x.id === a.id); if (!a.name) a.name = a.title || 'AMC list'; if (i >= 0) l[i] = a; else l.push(a); A.save(l); JE.toast('AMC list saved', 'ok'); manager(box); } }, 'Save AMC list'), h('button', { class: 'btn', onclick: () => manager(box) }, 'Cancel')));
  }

  /* ---------------- module ---------------- */
  JE.register({
    id: 'damage', title: 'Damage Report', icon: '🛠', group: 'Documents',
    desc: 'Printable Damage Report for work taken up through a standing AMC; upload any AMC list to build its form.',
    render(el, rec) {
      const tabs = h('div', { class: 'tools' }), box = h('div');
      const show = (w) => { [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.w === w));
        if (w === 'amc') { manager(box); return; }
        JE.editor(box, { type: 'damage', title: 'Damage Report', sub: 'Choose the AMC, fill the particulars, then download Word / PDF or print for the hard copy.', defaults, form, doc: buildDoc,
          autoTitle: (s) => 'Damage Report – ' + ((s.work || s.title || '').slice(0, 55)) }, w === 'rep' && rec ? rec : null); rec = null; };
      [['rep', 'Damage Report'], ['amc', 'AMC lists']].forEach(([w, l]) => tabs.append(h('button', { class: 'btn', 'data-w': w, onclick: () => show(w) }, l)));
      el.append(h('h1', null, 'Damage Report'), tabs, box); show('rep');
    }
  });
  JE.amc.parseFile = parseFile; JE.amc.rowsToItems = rowsToItems; JE._damage = { buildDoc, defaults };
})();
