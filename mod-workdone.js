/* mod-workdone.js – Work Done Estimate (as per office sample: fuel / supply / service bills) */
(function () {
  const JE = window.JE, h = JE.h, n = JE.num;

  function defaults() {
    return {
      subject: '', billNo: '', date: JE.todayISO(),
      items: [{ desc: '', qty: '', unit: '', rate: '' }],
      deds: [],                     // {label, mode:'perunit'|'pct'|'flat', value}
      rounding: true,
      gstMode: 'add', gstRate: '18', gstSplit: 'intra',
      purpose: '', goods: 'work', verb: 'executed', agency: '', orderRef: '', extra: '',
      reportAuto: true, reportText: '', closing: 'Submitted for further necessary action, please.', showHeader: true
    };
  }
  function sample() {
    return Object.assign(defaults(), {
      gstMode: 'none',   // petrol is outside GST
      subject: 'Work Done Estimate on account of Fuel (Petrol) issued to Inspection Vehicle of Mechanical and Hospital Division SKIMS/JVC Soura/Srinagar.',
      billNo: '1162', date: '2025-10-01',
      items: [{ desc: 'Issuance of POL Store (Petrol) for Inspection Vehicle (No. JK01AW-5111 Swift Dzire) of Mechanical and Hospital Division SKIMS/JVC Soura.', qty: '60', unit: 'Litre', rate: '100.34' }],
      deds: [{ label: 'Less Discount @ 25 Paise /Litre', mode: 'perunit', value: '0.25' }],
      purpose: 'Issuance of Fuel (Petrol) for Inspection Vehicle (No. JK01AW-5111 Swift Dzire) of Mechanical and Hospital Division SKIMS/JVC Soura',
      goods: 'fuel', verb: 'supplied', agency: 'M/S Nowshera Filling Station Nowshera Soura Srinagar',
      orderRef: 'Memorandum / Allotment Order No. MHD/SKIMS/JVC/3018-19 Dated 24-09-2024',
      extra: 'Pertinently, the vehicle has been hired under vide GEM Contract No. GEMC-511687712701187 Dated 07-12-2024.'
    });
  }

  /* Order of working: items → deductions before GST (discounts) → GST → deductions after GST (TDS, penalty, recoveries) → rounding.
     Records saved before GST was added have no gstMode, so they print exactly as before. */
  function calc(s) {
    const rows = s.items.filter((r) => (r.desc || '').trim() || n(r.qty) || n(r.rate));
    const gross = JE.r2(rows.reduce((a, r) => a + JE.r2(n(r.qty) * n(r.rate)), 0));
    const totQty = rows.reduce((a, r) => a + n(r.qty), 0);
    const work = (d, base) => ({ label: d.label, amt: JE.r2(d.mode === 'perunit' ? n(d.value) * totQty : d.mode === 'pct' ? (base * n(d.value)) / 100 : n(d.value)) });
    const sum = (l) => l.reduce((a, d) => a + d.amt, 0);

    const before = s.deds.filter((d) => d.stage !== 'after').map((d) => work(d, gross));
    const value = JE.r2(gross - sum(before));
    const mode = s.gstMode === 'add' || s.gstMode === 'incl' ? s.gstMode : 'none';
    const rate = mode === 'none' ? 0 : n(s.gstRate);
    const taxes = [];
    let taxable = value, gst = 0;
    if (rate > 0) {
      const tax = (base, r) => JE.r2((base * r) / 100);
      if (mode === 'add') {
        if (s.gstSplit === 'igst') taxes.push({ label: 'IGST', pct: rate, amt: tax(value, rate) });
        else ['CGST', 'SGST'].forEach((label) => taxes.push({ label, pct: rate / 2, amt: tax(value, rate / 2) }));
        gst = JE.r2(sum(taxes));
      } else {
        gst = JE.r2((value * rate) / (100 + rate));
        taxable = JE.r2(value - gst);
        if (s.gstSplit === 'igst') taxes.push({ label: 'IGST', pct: rate, amt: gst });
        else { const c = JE.r2(gst / 2); taxes.push({ label: 'CGST', pct: rate / 2, amt: c }, { label: 'SGST', pct: rate / 2, amt: JE.r2(gst - c) }); }
      }
    }
    const total = JE.r2(mode === 'add' ? value + gst : value);
    const after = s.deds.filter((d) => d.stage === 'after').map((d) => work(d, taxable)); // TDS etc. is worked on the value without GST
    const net = JE.r2(total - sum(after));
    const rounded = s.rounding ? Math.round(net) : net;
    return { rows, gross, before, value, mode, rate, taxable, taxes, gst, total, after, net, rounded };
  }

  function reportText(s, c) {
    return `The above work done estimate amounting to ₹${JE.inr(c.rounded)} (${JE.rupeesInWords(c.rounded)}) has been framed on account of ${s.purpose || '______________________'}. ` +
      (c.gst ? `The estimate ${c.mode === 'add' ? 'includes' : 'is inclusive of'} GST @ ${c.rate}% amounting to ₹${JE.inr(c.gst)}. ` : '') +
      `The ${s.goods || 'work'} has been ${s.verb} by the agency ${s.agency || '______________________'} as per the terms and conditions mentioned in ${s.orderRef || '______________________'}.` +
      (s.extra ? ' ' + s.extra : '');
  }

  function buildDoc(s) {
    const c = calc(s), b = [];
    if (s.showHeader) b.push(...JE.officeHeader(), { t: 'sp' });
    b.push({ t: 'p', text: 'Subject: ' + (s.subject || '______________________________'), bold: true, align: 'justify' });
    b.push({ t: 'lr', left: 'Bill No ' + (s.billNo || '______'), right: 'Dated: ' + JE.dmy(s.date) });
    const rows = c.rows.map((r, i) => [String(i + 1).padStart(2, '0') + '.', r.desc, `${r.qty} ${r.unit}`.trim(), n(r.rate) ? JE.inr(n(r.rate)) : '', JE.inr(JE.r2(n(r.qty) * n(r.rate)))]);
    const line = (label, amt) => rows.push({ label, value: JE.inr(amt), bold: false });
    c.before.forEach((d) => line(d.label, d.amt));
    if (c.taxes.length && c.mode === 'add') {
      line('Value before GST', c.value);
      c.taxes.forEach((t) => line(`Add: ${t.label} @ ${t.pct}%`, t.amt));
      line('Total including GST', c.total);
    } else if (c.taxes.length) {
      line('Value excluding GST', c.taxable);
      c.taxes.forEach((t) => line(`${t.label} @ ${t.pct}% (included in rates)`, t.amt));
      line('Total including GST', c.total);
    }
    c.after.forEach((d) => line(d.label, d.amt));
    if (s.rounding) {
      rows.push({ label: 'Net Amount', value: '₹ ' + JE.inr(c.net), bold: false });
      rows.push({ label: 'After Rounding Off', value: '₹ ' + JE.inr(c.rounded), bold: false });
    }
    rows.push({ label: `Total (${JE.rupeesInWords(c.rounded)})`, value: '₹ ' + JE.inr(c.rounded) });
    b.push({ t: 'table', head: ['S No.', 'Name of Work', 'Quantity', 'Rates (₹)', 'Amount (₹)'], widths: [6, 46, 12, 15, 21], align: ['c', 'l', 'c', 'r', 'r'], rows });
    b.push({ t: 'p', text: 'Report: ' + (s.reportAuto ? reportText(s, c) : s.reportText), align: 'justify' });
    if (s.closing) b.push({ t: 'p', text: s.closing });
    b.push({ t: 'sig', names: JE.signNames(3) });
    return { blocks: b };
  }

  function form(el, s, update, rebuild) {
    if (!s.gstMode) Object.assign(s, { gstMode: 'none', gstRate: '18', gstSplit: 'intra' });
    s.deds.forEach((d) => { if (!d.stage) d.stage = 'before'; });
    const sum = h('div', { class: 'msg ok' });
    const showSum = () => { const c = calc(s); sum.textContent = `Gross ₹ ${JE.inr(c.gross)}  |  GST ₹ ${JE.inr(c.gst)}  |  Net ₹ ${JE.inr(c.net)}  |  Final ₹ ${JE.inr(c.rounded)}`; };
    const upd = () => { showSum(); if (s.reportAuto && rep) rep.value = reportText(s, calc(s)); update(); };
    const f = JE.ui.bind(s, upd, rebuild);
    showSum();
    var rep = h('textarea', { rows: 6, value: s.reportAuto ? reportText(s, calc(s)) : s.reportText, disabled: s.reportAuto, oninput: (e) => { s.reportText = e.target.value; upd(); } });
    const autoChk = h('input', { type: 'checkbox', checked: s.reportAuto, onchange: (e) => { if (!e.target.checked) s.reportText = reportText(s, calc(s)); s.reportAuto = e.target.checked; rebuild(); } });
    el.append(
      JE.projects.picker('workdone', s, rebuild),
      h('div', { class: 'card' },
        h('button', { class: 'btn sm', onclick: () => { if (confirm('Fill the form with the sample (fuel bill) values?')) { Object.assign(s, sample()); rebuild(); } } }, 'Load sample'),
        f.area('Subject', 'subject', { rows: 3 }),
        h('div', { class: 'row3' }, f.text('Bill No.', 'billNo'), f.date('Date', 'date'), f.chk('Print office header', 'showHeader'))),
      h('div', { class: 'card' }, h('b', null, 'Items'),
        JE.ui.grid({ rows: s.items, update: upd, addLabel: '+ Add item', newRow: () => ({ desc: '', qty: '', unit: '', rate: '' }),
          cols: [{ k: 'desc', label: 'Name of work', type: 'textarea', rows: 3, w: '42%' }, { k: 'qty', label: 'Qty', type: 'number', w: '10%' }, { k: 'unit', label: 'Unit', w: '10%' }, { k: 'rate', label: 'Rate ₹', type: 'number', w: '14%' }],
          calc: { label: 'Amount ₹', f: (r) => JE.inr(JE.r2(n(r.qty) * n(r.rate))) } }),
        h('b', null, 'Deductions (discount, TDS, penalty …)'),
        JE.ui.grid({ rows: s.deds, update: upd, addLabel: '+ Add deduction', newRow: () => ({ label: 'Less Discount', stage: 'before', mode: 'flat', value: '' }),
          cols: [{ k: 'label', label: 'Label' }, { k: 'mode', label: 'Basis', type: 'select', opts: [['perunit', '₹ per unit × total qty'], ['pct', 'Percentage'], ['flat', 'Flat amount']], w: '22%' }, { k: 'stage', label: 'Applied', type: 'select', opts: [['before', 'Before GST'], ['after', 'After GST']], w: '24%' }, { k: 'value', label: 'Value', type: 'number', w: '12%' }] }),
        h('div', { class: 'hint', style: { fontSize: '12px', color: '#6b7686', marginBottom: '6px' } }, 'Before GST: discounts (percentage is of the item total). After GST: TDS, penalty, recoveries (percentage is of the value excluding GST).'),
        f.chk('Round off net amount to nearest rupee', 'rounding', { rebuild: true })),
      h('div', { class: 'card' }, h('b', null, 'GST'),
        h('div', { class: 'row3' },
          f.sel('GST treatment', 'gstMode', [['add', 'Add GST on top of rates'], ['incl', 'Rates already include GST'], ['none', 'No GST']]),
          f.num('GST rate %', 'gstRate'),
          f.sel('Tax type', 'gstSplit', [['intra', 'CGST + SGST'], ['igst', 'IGST (inter-state)']])),
        h('div', { class: 'hint', style: { fontSize: '12px', color: '#6b7686' } }, 'Check the rate applicable to the item. Petrol and diesel are outside GST: choose “No GST”.')),
      sum,
      h('div', { class: 'bar' }, h('button', { class: 'btn pri', onclick: () => JE.billFromWorkdone(s) }, '✅ Convert to Bill Verification')),
      h('div', { class: 'card' }, h('b', null, 'Report paragraph'),
        f.area('On account of (purpose)', 'purpose', { rows: 2 }),
        h('div', { class: 'row3' }, f.text('Item (e.g. fuel / material / work)', 'goods'), f.sel('Verb', 'verb', ['supplied', 'executed', 'carried out', 'provided']), f.text('Agency / firm', 'agency')),
        f.area('Terms reference (order / memorandum / contract)', 'orderRef', { rows: 2 }),
        f.area('Additional sentence (optional)', 'extra', { rows: 2 }),
        h('div', { class: 'field chk' }, h('label', null, autoChk, 'Auto-write report text (untick to edit manually)')),
        U(rep), f.text('Closing line', 'closing')));
    function U(x) { return JE.ui.field('Report text', x); }
  }

  /* figures and references handed over to Bill Verification */
  JE.workdone = { calc, defaults };

  JE.projects.link('workdone', {
    title: 'Work Done Estimate', defaults,
    apply: (s, p) => JE.projects.put(s, { subject: p.name ? 'Work Done Estimate on account of ' + p.name.replace(/\.\s*$/, '') + '.' : '', purpose: p.name,
      agency: [JE.projects.firmName(p), p.place].filter(Boolean).join(' '), orderRef: JE.projects.orderRef(p) }),
    extract: (s) => ({ name: s.purpose, firm: (s.agency || '').replace(/^\s*M\/?s\.?\s+/i, ''),
      allotNo: ((/No\.?\s*(.+?)\s+Dated/i.exec(s.orderRef || '')) || [])[1] || '',
      allotDate: (((/Dated\s+(\d{2})-(\d{2})-(\d{4})/i.exec(s.orderRef || '')) || []).slice(1).reverse().join('-')) })
  });

  JE.register({
    id: 'workdone', title: 'Work Done Estimate', icon: '🧾', group: 'Documents',
    desc: 'Work done estimate / bill with deductions, rounding, amount in words and report paragraph.',
    render(el, rec) {
      JE.editor(el, { type: 'workdone', title: 'Work Done Estimate', sub: 'Matches the office sample: subject, bill table, discount, rounding, report and signatures.', defaults, form, doc: buildDoc,
        autoTitle: (s) => 'Work Done Estimate – Bill ' + (s.billNo || '') + ' ' + (s.agency || '').slice(0, 30) }, rec);
    }
  });
})();
