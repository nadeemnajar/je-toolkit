/* mod-estimate.js – Estimates for HVAC, VRF, Lifts, Fire-fighting, new systems, repairs, maintenance, AMC / CMC */
(function () {
  const JE = window.JE, h = JE.h, n = JE.num;

  function lib() { return JE.store.json('je.library', []); }

  function defaults() {
    return {
      category: 'hvac', allotNo: '', allotDate: '', name: '', location: '', refNo: '', date: JE.todayISO(), purpose: '',
      items: [{ desc: '', unit: '', qty: '', rate: '' }],
      charges: [{ label: 'GST', pct: '18' }],
      terms: '', roundOff: true, showHeader: true
    };
  }
  const lineAmt = (r) => JE.r2(n(r.qty) * n(r.rate));
  function totals(s) {
    const sub = JE.r2(s.items.reduce((a, r) => a + lineAmt(r), 0));
    const ch = s.charges.map((c) => ({ label: c.label, pct: n(c.pct), amt: JE.r2((sub * n(c.pct)) / 100) }));
    const total = JE.r2(sub + ch.reduce((a, c) => a + c.amt, 0));
    const rounded = s.roundOff ? Math.round(total) : total;
    return { sub, ch, total, rounded };
  }

  function buildDoc(s) {
    const t = totals(s), tpl = JE.templates[s.category];
    const items = s.items.filter((r) => (r.desc || '').trim() || n(r.qty) || n(r.rate));
    const rows = items.map((r, i) => [String(i + 1), r.desc, r.unit, r.qty === '' ? '' : String(r.qty), n(r.rate) ? JE.inr(n(r.rate)) : '', lineAmt(r) ? JE.inr(lineAmt(r)) : '']);
    rows.push({ label: 'Sub Total (₹)', value: JE.inr(t.sub) });
    t.ch.forEach((c) => rows.push({ label: `Add: ${c.label} @ ${c.pct}%`, value: JE.inr(c.amt), bold: false }));
    rows.push({ label: 'Grand Total (₹)', value: JE.inr(t.total) });
    if (s.roundOff) rows.push({ label: 'Say / Rounded Off (₹)', value: JE.inr(t.rounded) });
    const b = [];
    if (s.showHeader) b.push(...JE.officeHeader(), { t: 'sp' });
    b.push({ t: 'h', text: 'ESTIMATE', size: 14, underline: true }, { t: 'sp', n: 0.5 });
    b.push({ t: 'p', text: 'Name of Work: ' + (s.name || '______________________________'), bold: true });
    if (s.location) b.push({ t: 'p', text: 'Location: ' + s.location });
    if (s.allotNo) b.push({ t: 'p', text: 'Allotment / Order No.: ' + s.allotNo + (s.allotDate ? '   Dated: ' + JE.dmy(s.allotDate) : '') });
    b.push({ t: 'lr', left: s.refNo ? 'Ref No: ' + s.refNo : 'Ref No: ____________', right: 'Dated: ' + JE.dmy(s.date) });
    if (s.purpose) b.push({ t: 'p', text: s.purpose, align: 'justify' });
    b.push({ t: 'table', head: ['S.No', 'Description of Item', 'Unit', 'Qty', 'Rate (₹)', 'Amount (₹)'], widths: [5, 47, 8, 8, 14, 16], align: ['c', 'l', 'c', 'r', 'r', 'r'], rows });
    b.push({ t: 'p', text: `Total estimated cost: ₹ ${JE.inr(t.rounded)} (${JE.rupeesInWords(t.rounded)})`, bold: true });
    const terms = (s.terms || '').split('\n').map((x) => x.trim()).filter(Boolean);
    if (terms.length) {
      b.push({ t: 'p', text: 'Terms & Conditions:', bold: true, after: 0.5 });
      terms.forEach((x, i) => b.push({ t: 'p', text: `${i + 1}. ${x}`, indent: 4, align: 'justify', after: 0.5 }));
    }
    b.push({ t: 'p', text: 'Submitted for technical sanction / further necessary action, please.' });
    b.push({ t: 'sig', names: JE.signNames(3) });
    return { blocks: b };
  }

  function form(el, s, update, rebuild) {
    const f = JE.ui.bind(s, update, rebuild);
    const catOpts = Object.entries(JE.templates).map(([k, v]) => [k, v.label]);
    const dl = h('datalist', { id: 'rate-lib' }, lib().map((x) => h('option', { value: x.desc })));
    const loadTpl = () => {
      const tpl = JE.templates[s.category];
      if (s.items.some((r) => r.desc.trim()) && !confirm('Replace the current item list with the template items?')) return;
      s.items = tpl.items.map(([d, u]) => ({ desc: d, unit: u, qty: '', rate: '' }));
      s.terms = tpl.terms.join('\n');
      rebuild();
    };
    const total = h('div', { class: 'msg ok' });
    const showTotal = () => { const t = totals(s); total.textContent = `Sub total ₹ ${JE.inr(t.sub)}   |   Grand total ₹ ${JE.inr(t.total)}${s.roundOff ? '   |   Rounded ₹ ' + JE.inr(t.rounded, 0) : ''}`; };
    const upd = () => { showTotal(); update(); };
    showTotal();
    el.append(
      JE.projects.picker('estimate', s, rebuild),
      h('div', { class: 'card' },
        f.sel('Type of work', 'category', catOpts),
        h('button', { class: 'btn sm', onclick: loadTpl }, '⤓ Load template items & terms for this type'),
        h('div', { class: 'hint', style: { margin: '4px 0 8px', color: '#6b7686', fontSize: '12px' } }, 'Template gives item wording only – you enter quantities and rates (from SOR / GeM / market).'),
        f.area('Name of work', 'name', { rows: 2 }),
        h('div', { class: 'row2' }, f.text('Location / Building', 'location'), f.text('Ref / File No.', 'refNo')),
        h('div', { class: 'row2' }, f.text('Allotment / order No. (if any)', 'allotNo'), f.date('Allotment date', 'allotDate')),
        h('div', { class: 'row2' }, f.date('Date', 'date'), f.chk('Print office header', 'showHeader')),
        f.area('Introductory note (optional)', 'purpose', { rows: 2 })),
      h('div', { class: 'card' }, h('b', null, 'Items'), dl,
        JE.ui.grid({
          rows: s.items, update: upd, addLabel: '+ Add item',
          newRow: () => ({ desc: '', unit: '', qty: '', rate: '' }),
          cols: [
            { k: 'desc', label: 'Description', type: 'textarea', rows: 3, list: 'rate-lib', w: '44%', onChange: (r) => { const m = lib().find((x) => x.desc === r.desc); if (m) { if (!r.unit) r.unit = m.unit; if (!r.rate) r.rate = m.rate; } } },
            { k: 'unit', label: 'Unit', w: '10%' }, { k: 'qty', label: 'Qty', type: 'number', w: '10%' }, { k: 'rate', label: 'Rate ₹', type: 'number', w: '14%' }],
          calc: { label: 'Amount ₹', f: (r) => (lineAmt(r) ? JE.inr(lineAmt(r)) : '') }
        })),
      h('div', { class: 'card' }, h('b', null, 'Additions (GST, cess, contingencies …) – applied on Sub Total'),
        JE.ui.grid({ rows: s.charges, update: upd, addLabel: '+ Add charge', newRow: () => ({ label: '', pct: '' }),
          cols: [{ k: 'label', label: 'Charge', list: 'charge-presets' }, { k: 'pct', label: '% ', type: 'number', w: '90px', ph: '%' }] }),
        h('datalist', { id: 'charge-presets' }, JE.chargePresets.map((p) => h('option', { value: p[0] }, p[1] + '%'))),
        h('div', { class: 'hint', style: { fontSize: '12px', color: '#6b7686' } }, 'Presets: ' + JE.chargePresets.map((p) => p[0] + ' ' + p[1] + '%').join(', ') + '. Verify current rates for your department.'),
        f.chk('Round off grand total to nearest rupee', 'roundOff')),
      total,
      h('div', { class: 'card' }, f.area('Terms & conditions (one per line)', 'terms', { rows: 5 })));
  }

  JE.projects.link('estimate', {
    title: 'Estimate', defaults,
    apply: (s, p) => JE.projects.put(s, { name: p.name, location: p.location, allotNo: p.allotNo, allotDate: p.allotDate }),
    extract: (s) => ({ name: s.name, location: s.location, allotNo: s.allotNo, allotDate: s.allotDate })
  });

  JE.register({
    id: 'estimate', title: 'Estimates', icon: '📐', group: 'Documents',
    desc: 'HVAC, VRV/VRF, lifts, sprinkler & hydrant systems, new works, repairs, maintenance, AMC / CMC.',
    render(el, rec) {
      JE.editor(el, {
        type: 'estimate', title: 'Estimate', sub: 'Pick the type of work, load the template, enter quantities and rates.',
        defaults, form, doc: buildDoc, autoTitle: (s) => 'Estimate – ' + (s.name || JE.templates[s.category].label).slice(0, 60)
      }, rec);
    }
  });
})();
