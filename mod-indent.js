/* mod-indent.js – Return Indent: list of un-serviceable / obsolete items (as per office sample, A4 landscape) */
(function () {
  const JE = window.JE, h = JE.h, n = JE.num;

  const CERT = 'Certified that the items listed above, being condemned, are beyond economical repairs.';
  const item = () => ({ desc: '', qty: '01', rate: '', bought: '', installed: '', location: '', warranty: 'Nil', list: '--', service: '', repairs: 'Nil', reason: 'Damaged', custodian: 'M&HSD-1st', remarks: '--' });
  const defaults = () => ({
    line1: 'GOVERNMENT OF JAMMU AND KASHMIR',
    line2: 'DEPARTMENT OF MECHANICAL AND HOSPITALS ENGINEERING',
    line3: 'OFFICE OF THE ASSISTANT EXECUTIVE ENGINEER SD-Ist, SKIMS SOURA SRINAGAR',
    title: 'Detailed List of Un-serviceable/Non-repairable/Obsolete items of the department of Mechanical & Hospitals Engineering SD-1st',
    date: JE.todayISO(), cert: CERT, incharge: 'Signature of Incharge',
    sig1: 'J.E (Mechanical)', sig2: 'A.E (Mechanical)', sig3: 'Assistant Executive Engineer\nMechanical and Hospitals SD-1st SKIMS',
    items: [item()]
  });
  const sample = () => ({
    ...defaults(), date: '2023-06-01',
    items: [
      { ...item(), desc: 'PCB for Indoor Unit to 02 TR Split type AC at Radio Immunology Lab', rate: '7000', bought: '2017', installed: '2017', location: 'Immunology Lab, SKIMS Soura' },
      { ...item(), desc: 'Overload relay to 275 ltrs deep freezer at Central Kitchen, SKIMS Soura', rate: '620', bought: '2010', installed: '2010', location: 'Central Kitchen, SKIMS', custodian: 'M&HSD' }
    ]
  });

  const money = (v) => JE.plainAmt(v) + '/-';
  const total = (r) => JE.r2(n(r.qty) * n(r.rate));
  // years in service = year of the indent minus year of installation, unless typed by hand
  const service = (r, date) => {
    if (r.service) return r.service;
    const y = /(19|20)\d\d/.exec(r.installed || ''), now = +String(date).slice(0, 4);
    if (!y || !now || now < +y[0]) return '--';
    const d = now - +y[0];
    return String(d).padStart(2, '0') + (d === 1 ? ' year' : ' years');
  };

  function buildDoc(s) {
    const rows = s.items.filter((r) => (r.desc || '').trim() || n(r.rate));
    const head = ['S.No', 'Description with Cat./Code No. & model', 'Qty', 'Cost per Unit', 'Total Cost', 'Date of Purchase', 'Date of Installation', 'Location', 'Warranty', 'Prescribed list of item', 'Service rendered in years', 'Repairs made from time to time & total amount thereof', 'Reasons of condemnation whether u/s or obsolete or damage or beyond repairs', 'Name of custodian', 'Remarks'];
    const body = rows.map((r, i) => [(i + 1) + '.', r.desc, r.qty, n(r.rate) ? money(n(r.rate)) : '', n(r.rate) ? money(total(r)) : '',
      r.bought, r.installed, r.location, r.warranty, r.list, service(r, s.date), r.repairs, r.reason, r.custodian, r.remarks].map((v) => String(v || '--')));
    const b = [s.line1, s.line2, s.line3].filter(Boolean).map((text) => ({ t: 'h', text, size: 12, bold: false, underline: true }));
    b.push({ t: 'sp' }, { t: 'h', text: s.title, size: 12, bold: false, underline: true }, { t: 'sp' });
    b.push({ t: 'table', size: 8.5, plain: true, head, widths: [659, 1412, 565, 694, 718, 902, 1170, 1224, 942, 1036, 942, 847, 1411, 1158, 900], align: Array(15).fill('c'), rows: body });
    b.push({ t: 'p', text: 'Total Cost :- Rs ' + money(JE.r2(rows.reduce((a, r) => a + total(r), 0))), bold: true, indent: 10 });
    const cert = s.cert ?? CERT; // indents saved earlier have no certificate field
    if (cert.trim()) b.push({ t: 'h', text: 'CERTIFICATE', size: 11, underline: true }, { t: 'p', text: cert, align: 'justify' });
    if (s.incharge) b.push({ t: 'sp' }, { t: 'p', text: s.incharge });
    b.push({ t: 'sig', names: [s.sig1, s.sig2, s.sig3].filter(Boolean) });
    return { landscape: true, blocks: b };
  }

  function form(el, s, update, rebuild) {
    if (s.cert === undefined) s.cert = CERT;
    const f = JE.ui.bind(s, update, rebuild);
    const cards = s.items.map((r, i) => {
      const g = JE.ui.bind(r, update, rebuild);
      const move = (d) => { const j = i + d; if (j < 0 || j >= s.items.length) return; [s.items[i], s.items[j]] = [s.items[j], s.items[i]]; rebuild(); };
      return h('div', { class: 'card' },
        h('div', { class: 'bar' }, h('b', null, 'Item ' + (i + 1)),
          h('button', { class: 'btn sm', onclick: () => move(-1) }, '↑'), h('button', { class: 'btn sm', onclick: () => move(1) }, '↓'),
          h('button', { class: 'btn sm danger', onclick: () => { s.items.splice(i, 1); rebuild(); } }, '✕ Remove')),
        g.area('Description with Cat./Code No. & model', 'desc', { rows: 2 }),
        h('div', { class: 'row3' }, g.num('Qty', 'qty'), g.num('Cost per unit ₹', 'rate'), g.text('Location', 'location')),
        h('div', { class: 'row3' }, g.text('Date / year of purchase', 'bought'), g.text('Date / year of installation', 'installed'), g.text('Service rendered', 'service', { ph: 'auto' })),
        h('div', { class: 'row3' }, g.text('Warranty', 'warranty'), g.text('Prescribed list of item', 'list'), g.text('Repairs made & amount', 'repairs')),
        h('div', { class: 'row3' }, g.text('Reason of condemnation', 'reason'), g.text('Name of custodian', 'custodian'), g.text('Remarks', 'remarks')));
    });
    el.append(
      h('div', { class: 'card' },
        h('button', { class: 'btn sm', onclick: () => { if (confirm('Fill the form with the sample values?')) { Object.assign(s, sample()); rebuild(); } } }, 'Load sample'),
        f.text('Heading line 1', 'line1'), f.text('Heading line 2', 'line2'), f.text('Heading line 3', 'line3'),
        f.area('Title of list', 'title', { rows: 2 }), f.date('Date of indent (used for years of service; not printed)', 'date')),
      ...cards,
      h('button', { class: 'btn pri', onclick: () => { s.items.push(item()); rebuild(); } }, '+ Add item'),
      h('div', { class: 'card', style: { marginTop: '14px' } }, h('b', null, 'Signatures'), f.area('Certificate (clear the box to leave it out)', 'cert', { rows: 2 }), f.text('Line above signatures', 'incharge'),
        h('div', { class: 'row3' }, f.area('Left', 'sig1', { rows: 2 }), f.area('Centre', 'sig2', { rows: 2 }), f.area('Right', 'sig3', { rows: 2 }))));
  }

  JE.register({
    id: 'indent', title: 'Return Indent', icon: '↩', group: 'Documents',
    desc: 'List of un-serviceable / obsolete items returned to store. A4 landscape, Word & PDF.',
    render(el, rec) {
      JE.editor(el, { type: 'indent', title: 'Return Indent', defaults, form, doc: buildDoc, autoTitle: (s) => 'Return Indent ' + JE.dmy(s.date) }, rec);
    }
  });
})();
