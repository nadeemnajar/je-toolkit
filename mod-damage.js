/* mod-damage.js – Damage Report with its Estimate as ONE document (page 1 report, page 2 estimate).
   Names / headings are generic – nothing is taken from an AMC list. AMC lists (separate tab) are an optional helper:
   they can fill agency + AMC no. and suggest item rates. Upload a .docx price schedule, .csv or .json, or add by hand. */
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

  /* ---------------- damage report + its estimate (ONE record, ONE document) ----------------
     Page 1 = Damage Report, page 2 = Estimate for the same work. Report name / heading are generic and are never taken
     from an AMC list; an AMC list is only an optional helper (agency, AMC no., rate suggestions). */
  const estText = (s) => { const v = n(s.est); return v > 0 && /^[\s\d.,]+$/.test(s.est || '') ? `Rs. ${JE.inr(v)}/- (${JE.rupeesInWords(v)})` : s.est || ''; };
  const itemLabel = (it) => `${it.no} ${it.desc}`.slice(0, 110);
  const lib = () => JE.store.json('je.library', []);
  const lineAmt = (r) => JE.r2(n(r.qty) * n(r.rate));
  const filled = (r) => (r.desc || '').trim() || n(r.qty) || n(r.rate);
  function totals(s) {
    const sub = JE.r2((s.items || []).reduce((a, r) => a + lineAmt(r), 0));
    const ch = (s.charges || []).map((c) => ({ label: c.label, pct: n(c.pct), amt: JE.r2((sub * n(c.pct)) / 100) }));
    const total = JE.r2(sub + ch.reduce((a, c) => a + c.amt, 0));
    return { sub, ch, total, rounded: s.roundOff ? Math.round(total) : total };
  }
  const hasEst = (s) => !!s.withEst && (s.items || []).some(filled);
  const amountText = (s) => (s.estAuto && hasEst(s) && totals(s).rounded > 0 ? estText({ est: String(totals(s).rounded) }) : estText(s));

  // fills any missing field (also upgrades reports saved by the older, AMC-driven version)
  function fix(s) {
    const old = s.withEst === undefined;
    const d = { office1: JE.settings.office.line1, office2: JE.settings.office.line2, signers: 'J.E, AE, AEE', reportedBy: A.blank().reportedBy, eeLine: A.blank().eeLine, recommend: A.blank().recommend,
      items: [], charges: [{ label: 'GST', pct: '18' }], terms: '', roundOff: true, estNote: '', showLogo: true, copyTo: '', amcId: '' };
    Object.keys(d).forEach((k) => { if (s[k] === undefined) s[k] = d[k]; });
    if (old) { s.withEst = s.items.some(filled); s.estAuto = s.withEst && !String(s.est || '').trim(); }
    if (s.estAuto === undefined) s.estAuto = true;
    return s;
  }
  function defaults() { return fix({ no: '', date: '', work: '', equip: '', detail: '', cause: '', reportedOn: '', agency: '', amcNo: '', amcDate: '', est: '', withEst: true, estAuto: true }); }
  function applyAmcLite(s, a) {            // optional helper only – never touches the report heading / office / signatories
    s.amcId = a ? a.id : '';
    if (!a) return;
    s.agency = a.firm || s.agency; s.amcNo = a.amcNo || s.amcNo; s.amcDate = a.amcDate || s.amcDate;
    if (!s.copyTo && s.agency) s.copyTo = s.agency + ' for information and necessary action.';
  }

  const L = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
  function header(b, s) {
    if (s.showLogo && JE.emblem) b.push({ t: 'img', data: JE.emblem, w: 9, h: 14.4, frame: false });
    [s.office1, ...L(s.office2)].filter(Boolean).forEach((x) => b.push({ t: 'h', text: x, size: 12, bold: false, underline: true, after: 0 }));
  }
  const signers = (s) => String(s.signers || '').split(',').map((x) => x.trim()).filter(Boolean);

  function reportBlocks(b, s) {
    header(b, s);
    b.push({ t: 'sp', n: 0.6 }, { t: 'h', text: 'Damage Report', size: 12, underline: true }, { t: 'sp', n: 0.3 });
    b.push({ t: 'lr', left: 'NO . ' + (s.no || ''), right: 'Dated:- ' + JE.dmy(s.date) });
    const B = (x) => ({ text: x, bold: true });
    const rows = [
      ['1', B('Name of work:-  ' + (s.work || ''))], ['2', B('Name of Equipment Damaged/Location: - ' + (s.equip || ''))],
      ['3', B('Detail of Damage /repairs/replacement Required:- ' + (s.detail || ''))], ['4', B('Cause of Damage:-   ' + (s.cause || ''))],
      ['5', B('Date of Damage Reported upon:- ' + JE.dmy(s.reportedOn))], ['6', B('Name of proposed Agency/Firm ' + (s.agency || ''))],
      ['7', B('AMC No/LOI No. :- ' + (s.amcNo || '') + (s.amcDate ? ' Dated:-' + JE.dmy(s.amcDate) : ''))],
      ['8', B('Estimated Amount:- ' + amountText(s) + (hasEst(s) ? '  (estimate attached)' : ''))],
      ['9', B('Reported by:- ' + (s.reportedBy || ''))], ['10', B('Recommendation for Execution: - ' + (s.recommend || ''))]];
    b.push({ t: 'table', head: ['S.No', 'Particulars of Damage'], widths: [9, 91], align: ['c', 'l'], rows });
    const sg = signers(s); if (sg.length) b.push({ t: 'sig', names: sg });
    if (s.eeLine) b.push({ t: 'sp', n: 0.6 }, { t: 'p', text: L(s.eeLine).join('\n'), bold: true, underline: true });
    const cc = L(s.copyTo);
    if (cc.length) { b.push({ t: 'p', text: 'Copy to:', bold: true, after: 0.5 }); cc.forEach((x, i) => b.push({ t: 'p', text: `${i + 1}. ${x}`, indent: 6, after: 0.5 })); }
  }
  function estimateBlocks(b, s) {
    const t = totals(s), items = s.items.filter(filled);
    const rows = items.map((r, i) => [String(i + 1), r.desc, r.unit, r.qty === '' ? '' : String(r.qty), n(r.rate) ? JE.inr(n(r.rate)) : '', lineAmt(r) ? JE.inr(lineAmt(r)) : '']);
    rows.push({ label: 'Sub Total (₹)', value: JE.inr(t.sub) });
    t.ch.forEach((c) => rows.push({ label: `Add: ${c.label} @ ${c.pct}%`, value: JE.inr(c.amt), bold: false }));
    rows.push({ label: 'Grand Total (₹)', value: JE.inr(t.total) });
    if (s.roundOff) rows.push({ label: 'Say / Rounded Off (₹)', value: JE.inr(t.rounded) });
    header(b, s);
    b.push({ t: 'sp', n: 0.6 }, { t: 'h', text: 'ESTIMATE', size: 14, underline: true }, { t: 'sp', n: 0.5 });
    b.push({ t: 'p', text: 'Name of Work: ' + (s.work || '______________________________'), bold: true });
    if (s.equip) b.push({ t: 'p', text: 'Equipment / Location: ' + s.equip });
    b.push({ t: 'lr', left: 'Damage Report No: ' + (s.no || '____________'), right: 'Dated: ' + JE.dmy(s.date) });
    if (s.estNote) b.push({ t: 'p', text: s.estNote, align: 'justify' });
    b.push({ t: 'table', head: ['S.No', 'Description of Item', 'Unit', 'Qty', 'Rate (₹)', 'Amount (₹)'], widths: [5, 47, 8, 8, 14, 16], align: ['c', 'l', 'c', 'r', 'r', 'r'], rows });
    b.push({ t: 'p', text: `Total estimated cost: ₹ ${JE.inr(t.rounded)} (${JE.rupeesInWords(t.rounded)})`, bold: true });
    const terms = L(s.terms);
    if (terms.length) { b.push({ t: 'p', text: 'Terms & Conditions:', bold: true, after: 0.5 }); terms.forEach((x, i) => b.push({ t: 'p', text: `${i + 1}. ${x}`, indent: 4, align: 'justify', after: 0.5 })); }
    b.push({ t: 'p', text: 'Submitted for technical sanction / further necessary action, please.' });
    const sg = signers(s); if (sg.length) b.push({ t: 'sig', names: sg });
  }
  function buildDoc(s) {
    fix(s);
    const b = []; reportBlocks(b, s);
    if (hasEst(s)) { b.push({ t: 'pb' }); estimateBlocks(b, s); }
    return { blocks: b };
  }

  function form(el, s, update, rebuild) {
    fix(s);
    const f = JE.ui.bind(s, update, rebuild), lst = A.list();
    const cur = A.get(s.amcId), amcItems = cur ? cur.items : [];
    const dl = h('datalist', { id: 'dmg-items' }, [...lib().map((x) => h('option', { value: x.desc })), ...amcItems.map((it) => h('option', { value: itemLabel(it) }))]);
    const total = h('div', { class: 'msg ok' });
    const showTot = () => { const t = totals(s); total.textContent = `Sub total ₹ ${JE.inr(t.sub)}   |   Grand total ₹ ${JE.inr(t.total)}${s.roundOff ? '   |   Rounded ₹ ' + JE.inr(t.rounded, 0) : ''}`; };
    const upd = () => { showTot(); update(); };
    showTot();
    const amcSel = JE.ui.select([['', '— none —'], ...lst.map((a) => [a.id, a.name || a.title || 'Untitled AMC'])], s.amcId || '', (id) => { applyAmcLite(s, A.get(id)); rebuild(); });
    const insertSel = JE.ui.select([['', 'Insert description of an AMC item into “Name of work”…'], ...amcItems.map((it, i) => [String(i), itemLabel(it)])], '', (v) => { if (v === '') return; s.work = (s.work ? s.work + '\n' : '') + amcItems[+v].desc; rebuild(); });
    const tplSel = JE.ui.select([['', 'Load item wording from a template…'], ...Object.entries(JE.templates || {}).map(([k, v]) => [k, v.label])], '', (k) => {
      if (!k) return; const t = JE.templates[k];
      if (s.items.some((r) => (r.desc || '').trim()) && !confirm('Replace the current estimate items with the template items?')) return rebuild();
      s.items = t.items.map(([d, u]) => ({ desc: d, unit: u, qty: '', rate: '' })); if (!s.terms) s.terms = t.terms.join('\n'); rebuild(); });
    el.append(
      h('div', { class: 'card' }, h('div', { class: 'row2' }, f.text('Report No.', 'no'), f.date('Dated (leave blank to fill by hand)', 'date')),
        f.chk('Add the estimate for this damage as page 2 of the same document', 'withEst', { rebuild: true })),
      h('div', { class: 'card' }, f.area('1. Name of work', 'work', { rows: 3 }), amcItems.length ? JE.ui.field(null, insertSel) : null,
        f.area('2. Name of equipment damaged / location', 'equip', { rows: 2 }), f.area('3. Detail of damage / repairs / replacement required', 'detail', { rows: 3 }),
        f.area('4. Cause of damage', 'cause', { rows: 2 }), f.date('5. Date damage reported', 'reportedOn'),
        f.text('6. Proposed agency / firm', 'agency'), h('div', { class: 'row2' }, f.text('7. AMC / LOI No.', 'amcNo'), f.date('AMC / LOI date', 'amcDate')),
        JE.ui.field('Optional: fill agency & AMC no. from an AMC list', amcSel, 'Only fills items 6–7 (and rate suggestions below). It never changes the report heading or name.')),
      s.withEst ? h('div', { class: 'card' }, h('b', null, '8. Estimate (printed on page 2)'), JE.ui.field(null, tplSel), dl,
        JE.ui.grid({ rows: s.items, update: upd, addLabel: '+ Add item', newRow: () => ({ desc: '', unit: '', qty: '', rate: '' }),
          cols: [{ k: 'desc', label: 'Description (type to search Rate Library' + (amcItems.length ? ' / AMC items' : '') + ')', type: 'textarea', rows: 3, list: 'dmg-items', w: '44%',
            onChange: (r) => { const m = lib().find((x) => x.desc === r.desc), it = amcItems.find((x) => itemLabel(x) === r.desc);
              if (m) { if (!r.unit) r.unit = m.unit; if (!r.rate) r.rate = m.rate; } else if (it) { r.desc = it.desc; r.unit = it.unit; r.rate = it.rate; } } },
            { k: 'unit', label: 'Unit', w: '10%' }, { k: 'qty', label: 'Qty', type: 'number', w: '10%' }, { k: 'rate', label: 'Rate ₹', type: 'number', w: '14%' }],
          calc: { label: 'Amount ₹', f: (r) => (lineAmt(r) ? JE.inr(lineAmt(r)) : '') } }),
        h('b', { style: { display: 'block', marginTop: '10px' } }, 'Additions (GST, cess, contingencies …) – on Sub Total'),
        JE.ui.grid({ rows: s.charges, update: upd, addLabel: '+ Add charge', newRow: () => ({ label: '', pct: '' }), cols: [{ k: 'label', label: 'Charge', list: 'dmg-charges' }, { k: 'pct', label: '% ', type: 'number', w: '90px', ph: '%' }] }),
        h('datalist', { id: 'dmg-charges' }, (JE.chargePresets || []).map((p) => h('option', { value: p[0] }, p[1] + '%'))),
        f.chk('Round off grand total to nearest rupee', 'roundOff'), total,
        f.chk('Use this estimate total as item 8 “Estimated Amount” of the report', 'estAuto', { rebuild: true }),
        s.estAuto ? null : f.text('Estimated amount for item 8 (number → printed with words; or any text)', 'est'),
        f.area('Note above the estimate table (optional)', 'estNote', { rows: 2 }), f.area('Terms & conditions (one per line)', 'terms', { rows: 4 }))
        : h('div', { class: 'card' }, f.text('8. Estimated amount (number → printed with words; or any text; blank to fill by hand)', 'est')),
      h('div', { class: 'card' }, f.text('9. Reported by', 'reportedBy'), f.area('10. Recommendation for execution', 'recommend', { rows: 3 }),
        f.text('Signatories (comma separated, left → right)', 'signers'), f.area('Executive Engineer block', 'eeLine', { rows: 2 }), f.area('Copy to (one per line)', 'copyTo', { rows: 2 }),
        f.area('Office lines (below “Government of …”, one per line)', 'office2', { rows: 2 }), f.text('Government line', 'office1'), f.chk('Print State emblem', 'showLogo')));
  }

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
    id: 'damage', title: 'Damage Report & Estimate', icon: '🛠', group: 'Documents',
    desc: 'Damage Report with its estimate on page 2 – one record, one Word / PDF file. AMC lists are optional.',
    render(el, rec) {
      const tabs = h('div', { class: 'tools' }), box = h('div');
      const show = (w) => { [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.w === w));
        if (w === 'amc') { manager(box); return; }
        JE.editor(box, { type: 'damage', title: 'Damage Report & Estimate', sub: 'Fill the damage particulars and the estimate; Word / PDF / Print give one file – report first, estimate on the next page.', defaults, form, doc: buildDoc,
          autoTitle: (s) => 'Damage Report – ' + (L(s.equip)[0] || L(s.work)[0] || 'untitled').slice(0, 55) + (s.no ? ' (' + s.no + ')' : '') }, w === 'rep' && rec ? rec : null); rec = null; };
      [['rep', 'Damage Report & Estimate'], ['amc', 'AMC lists (optional)']].forEach(([w, l]) => tabs.append(h('button', { class: 'btn', 'data-w': w, onclick: () => show(w) }, l)));
      el.append(h('h1', null, 'Damage Report & Estimate'), tabs, box); show('rep');
    }
  });
  JE.amc.parseFile = parseFile; JE.amc.rowsToItems = rowsToItems; JE._damage = { buildDoc, defaults, totals };
})();
