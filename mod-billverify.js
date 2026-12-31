/* mod-billverify.js – Bill Verification certificate (as per office sample) */
(function () {
  const JE = window.JE, h = JE.h, n = JE.num;

  const DOCS = ['Original tax invoice', 'Delivery challan / supply order', 'Installation & commissioning report', 'Warranty / guarantee certificate', 'Test / inspection report', 'GST registration details on invoice', 'Entry in stock / dead-stock register'];

  function defaults() {
    return {
      invoiceNo: '', invoiceDate: '', amount: '', work: '', orderType: 'Allotment Order / GeM Contract', orderNo: '', orderDate: '',
      firm: '', place: '', mbook: '', mbookPages: '', jobReg: '', jobRegPages: '',
      oldParts: false, oldMode: '', oldItem: '', retIndent: '', retDate: '',
      payment: 'Payments may be made to the firm as per payment clauses mentioned in the order.',
      extra: '', checks: {}, showHeader: false, basic: '', gst: '18',
      prevOn: false, prevAmt: '', inclOn: false, inclAmt: '', startOn: false, startDate: '', compOn: false, compDate: '',
      ccOn: false, ccNo: '', ccReleased: '', cc: []
    };
  }
  function sample() {
    return Object.assign(defaults(), {
      invoiceNo: 'XYZ', invoiceDate: '2022-12-09', amount: '120000', work: 'Supply, Installation, Testing and Commissioning of Convetor',
      firm: 'ABC Private Limited', place: 'Srinagar', oldParts: true
    });
  }

  /* ---------- running (CC) bills ---------- */
  const CC_NAMES = Array.from({ length: 12 }, (_, i) => 'CC-' + (i + 1));
  const ccIndex = (v) => { const m = /^CC-(\d+)$/.exec(v || ''); return m ? +m[1] : 0; };
  const filled = (r) => r.bill || r.date || n(r.verified) || n(r.released);
  /* bills before the present one: the present CC (and any later one) is never counted twice */
  const earlier = (s) => (s.cc || []).filter((r) => filled(r) && r.no !== s.ccNo && !(ccIndex(s.ccNo) && ccIndex(r.no) > ccIndex(s.ccNo)))
    .sort((a, b) => ccIndex(a.no) - ccIndex(b.no));
  const total = (rows, k) => JE.r2(rows.reduce((a, r) => a + n(r[k]), 0));
  /* a typed figure wins; otherwise worked out from the CC table and the invoice amount ('' = leave a blank line) */
  function cumulative(s) {
    const rows = earlier(s);
    const autoPrev = rows.some((r) => n(r.verified)) ? total(rows, 'verified') : ccIndex(s.ccNo) === 1 ? 0 : '';
    const prev = String(s.prevAmt ?? '').trim() !== '' ? n(s.prevAmt) : autoPrev;
    const autoIncl = prev !== '' && n(s.amount) ? JE.r2(prev + n(s.amount)) : '';
    const incl = String(s.inclAmt ?? '').trim() !== '' ? n(s.inclAmt) : autoIncl;
    return { rows, autoPrev, prev, autoIncl, incl };
  }
  const money = (v) => (v === '' ? 'Rs _______________' : `Rs ${JE.plainAmt(v)}/- (${JE.rupeesInWords(v)})`);

  function runningBlocks(s) {
    const b = [], c = cumulative(s);
    if (s.ccOn) {
      if (s.ccNo) b.push({ t: 'p', text: `Present bill: ${s.ccNo}` + (n(s.ccReleased) ? `   |   Amount released against this bill: Rs ${JE.plainAmt(n(s.ccReleased))}/-` : ''), bold: true });
      if (c.rows.length) {
        const amt = (v) => (n(v) ? JE.inr(n(v)) : '');
        b.push({ t: 'p', text: 'Details of previous bills:', after: 0.5 }, { t: 'table', head: ['CC No.', 'Invoice / Bill No.', 'Date', 'Amount verified (Rs)', 'Amount released (Rs)'], widths: [12, 26, 18, 22, 22], align: ['c', 'l', 'c', 'r', 'r'],
          rows: [...c.rows.map((r) => [r.no, r.bill || '', JE.dmy(r.date), amt(r.verified), amt(r.released)]),
            ['', { text: 'Total', bold: true }, '', { text: JE.inr(total(c.rows, 'verified')), bold: true }, { text: JE.inr(total(c.rows, 'released')), bold: true }]] });
      }
    }
    if (s.prevOn) b.push({ t: 'p', text: 'Amount verified till previous bill: ' + money(c.prev) });
    if (s.inclOn) b.push({ t: 'p', text: 'Amount verified including present bill: ' + money(c.incl) });
    const dates = [s.startOn && 'Date of Start: ' + (s.startDate ? JE.dmy(s.startDate) : '_______________'), s.compOn && 'Date of Completion: ' + (s.compDate ? JE.dmy(s.compDate) : '_______________')].filter(Boolean);
    if (dates.length) b.push({ t: 'p', text: dates.join('          ') });
    return b;
  }

  /* store this bill (and the earlier ones typed here) against the project, for the next verification */
  function recordInProject(s) {
    const p = JE.projects.get(s.projectId);
    if (!p) return JE.toast('First choose the project above and press “Fill form” (or “Save to Projects”).', 'err');
    if (!s.ccNo) return JE.toast('Select which CC the present bill is', 'err');
    const map = new Map((p.ccs || []).map((r) => [r.no, r]));
    (s.cc || []).filter((r) => filled(r) && r.no !== s.ccNo).forEach((r) => map.set(r.no, { ...r }));
    if (map.has(s.ccNo) && !confirm(s.ccNo + ' is already recorded for this project. Replace it?')) return;
    map.set(s.ccNo, { no: s.ccNo, bill: s.invoiceNo, date: s.invoiceDate, verified: s.amount, released: s.ccReleased });
    const upd = { ...p, ccs: [...map.values()].sort((a, b) => ccIndex(a.no) - ccIndex(b.no)) };
    JE.projects.put(upd, { startDate: s.startDate, compDate: s.compDate });
    JE.projects.save(upd);
    JE.toast(`${s.ccNo} saved to the project`, 'ok');
  }

  /* '' on records saved before the choice existed: fall back to the old tick-box */
  const oldMode = (s) => s.oldMode || (s.oldParts ? 'returned' : 'omit');

  function buildDoc(s) {
    const amt = n(s.amount);
    const L = (v, w) => JE.blank(v, w);
    const para1 = `Verified Invoice No. ${L(s.invoiceNo, 10)} Dated ${s.invoiceDate ? JE.dmy(s.invoiceDate) : '__-__-____'} for an amount of Rs ${amt ? JE.plainAmt(amt) : '________'}/- (${amt ? JE.rupeesInWords(amt) : 'Rupees ____________ Only'}) on account of ${L(s.work, 30)} vide ${s.orderType} No. ${L(s.orderNo, 15)} Dated ${s.orderDate ? JE.dmy(s.orderDate) : '___________'} in favour of M/S ${L(s.firm, 20)}${s.place ? ' ' + s.place : ''}.`;
    const b = [];
    if (s.showHeader) b.push(...JE.officeHeader(), { t: 'sp' });
    b.push({ t: 'h', text: 'BILL VERIFICATION', size: 13, underline: true }, { t: 'sp', n: 0.6 });
    b.push({ t: 'p', text: para1, align: 'justify' });
    b.push({ t: 'p', text: 'Certified that work was executed by the firm as per the specification, Terms and conditions mentioned in the above contract order.', align: 'justify' });
    const docs = DOCS.filter((d) => s.checks[d]);
    if (docs.length) b.push({ t: 'p', text: 'Documents verified: ' + docs.join('; ') + '.', align: 'justify' });
    b.push({ t: 'p', text: `Entered in M-Book No. ${L(s.mbook, 17)} at pages nos. ${L(s.mbookPages, 15)}` });
    b.push({ t: 'p', text: `Entered in Job Register No. ${L(s.jobReg, 17)} at page nos. ${L(s.jobRegPages, 12)}` });
    if (oldMode(s) === 'na') b.push({ t: 'p', text: 'Return of old parts to stores is not applicable as the work is new.', align: 'justify' });
    if (oldMode(s) === 'returned') b.push({ t: 'p', text: `Old parts against Item No. ${L(s.oldItem, 15)} of the allotment order have been returned to stores vide return Indent No. ${L(s.retIndent, 10)} Dated ${s.retDate ? JE.dmy(s.retDate) : '_______________'}`, align: 'justify' });
    b.push(...runningBlocks(s));
    if (s.extra.trim()) b.push({ t: 'p', text: s.extra.trim(), align: 'justify' });
    b.push({ t: 'p', text: s.payment, align: 'justify' });
    b.push({ t: 'sig', names: JE.signNames(3) });
    return { blocks: b };
  }

  function form(el, s, update, rebuild) {
    if (!s.cc) s.cc = [];
    s.oldMode = oldMode(s);
    const f = JE.ui.bind(s, update, rebuild);
    const chk = h('div', null, DOCS.map((d) => h('div', { class: 'field chk' }, h('label', null, h('input', { type: 'checkbox', checked: !!s.checks[d], onchange: (e) => { s.checks[d] = e.target.checked; update(); } }), d))));
    const arith = h('div', { class: 'msg' });
    const showArith = () => {
      const base = n(s.basic), g = n(s.gst), tot = JE.r2(base * (1 + g / 100));
      if (!base) { arith.textContent = 'Arithmetic check: enter basic amount and GST % to cross-check the invoice total.'; arith.className = 'msg'; return; }
      const diff = JE.r2(tot - n(s.amount));
      const ok = Math.abs(diff) <= 1;
      arith.className = 'msg ' + (ok ? 'ok' : 'err');
      arith.textContent = `Basic ${JE.inr(base)} + GST ${g}% = ₹ ${JE.inr(tot)}  → ${ok ? 'matches invoice amount ✓' : 'DIFFERS from invoice amount by ₹ ' + JE.inr(Math.abs(diff)) + ' ✗'}`;
    };
    const note = h('div');
    let showRunning = () => {};
    const upd = () => { showArith(); showRunning(); update(); };
    const f2 = JE.ui.bind(s, upd, rebuild);
    showArith();
    /* tick a box to print that line; its fields appear under it */
    const tick = (label, key) => f2.chk(label, key, { rebuild: true });
    const prevIn = s.prevOn ? f2.num('Rs (blank = total of previous CCs)', 'prevAmt') : null;
    const inclIn = s.inclOn ? f2.num('Rs (blank = previous + this invoice)', 'inclAmt') : null;
    showRunning = () => {
      const c = cumulative(s);
      if (prevIn) prevIn.querySelector('input').placeholder = c.autoPrev === '' ? '' : 'Auto: ' + JE.inr(c.autoPrev);
      if (inclIn) inclIn.querySelector('input').placeholder = c.autoIncl === '' ? '' : 'Auto: ' + JE.inr(c.autoIncl);
      const p = JE.projects.get(s.projectId), allot = p ? n(p.amount) : 0, warn = [];
      if (allot && c.incl !== '' && c.incl > allot && (s.inclOn || s.ccOn)) warn.push(`Verified amount including this bill (₹ ${JE.inr(c.incl)}) exceeds the allotted amount (₹ ${JE.inr(allot)}).`);
      if (s.startOn && s.compOn && s.startDate && s.compDate && s.compDate < s.startDate) warn.push('Date of Completion is before Date of Start.');
      note.replaceChildren(...warn.map((w) => h('div', { class: 'msg err' }, w)));
    };
    showRunning();
    const running = h('div', { class: 'card' }, h('b', null, 'Running bill details (tick what to print)'),
      tick('Amount verified till previous bill', 'prevOn'), prevIn,
      tick('Amount verified including present bill', 'inclOn'), inclIn,
      tick('Date of Start', 'startOn'), s.startOn ? f2.date('Start date (blank = fill by hand)', 'startDate') : null,
      tick('Date of Completion', 'compOn'), s.compOn ? f2.date('Completion date (blank = fill by hand)', 'compDate') : null,
      tick('CC bills (CC-1, CC-2 …) and amounts released', 'ccOn'),
      s.ccOn ? h('div', null,
        h('div', { class: 'row2' }, f2.sel('Present bill is', 'ccNo', [['', '— select —'], ...CC_NAMES, 'Final bill']), f2.num('Amount released against present bill (₹)', 'ccReleased')),
        h('div', { class: 'hint', style: { fontSize: '12px', color: '#6b7686' } }, 'Previous bills (CC-1 onwards):'),
        JE.ui.grid({ rows: s.cc, update: upd, addLabel: '+ Add previous CC', newRow: () => ({ no: CC_NAMES[s.cc.length] || 'CC-12', bill: '', date: '', verified: '', released: '' }),
          cols: [{ k: 'no', label: 'CC', type: 'select', opts: CC_NAMES.map((x) => [x, x]), w: '17%' }, { k: 'bill', label: 'Invoice No.' }, { k: 'date', label: 'Date', type: 'date' }, { k: 'verified', label: 'Verified ₹', type: 'number' }, { k: 'released', label: 'Released ₹', type: 'number' }] }),
        h('button', { class: 'btn sm pri', onclick: () => recordInProject(s) }, '💾 Save this CC to project')) : null,
      note);

    el.append(
      JE.projects.picker('billverify', s, rebuild),
      workdonePicker(s, rebuild),
      h('div', { class: 'card' },
        h('button', { class: 'btn sm', onclick: () => { if (confirm('Fill the form with the sample values?')) { Object.assign(s, sample()); rebuild(); } } }, 'Load sample'),
        h('div', { class: 'row2' }, f2.text('Invoice No.', 'invoiceNo'), f2.date('Invoice date', 'invoiceDate')),
        f2.num('Invoice amount (₹)', 'amount', { hint: 'Words are generated automatically in the Indian system (Lakh / Crore).' }),
        f2.area('On account of (work / supply)', 'work', { rows: 2 }),
        h('div', { class: 'row3' }, f2.sel('Order type', 'orderType', [...new Set(['Allotment Order / GeM Contract', 'Allotment Order', 'GeM Contract', 'Supply Order', 'Work Order', 'Purchase Order', s.orderType].filter(Boolean))]),
          f2.text('Order / Contract No.', 'orderNo'), f2.date('Order date', 'orderDate')),
        h('div', { class: 'row2' }, f2.text('Firm name (after M/S)', 'firm'), f2.text('Place', 'place'))),
      running,
      h('div', { class: 'card' }, h('b', null, 'Records'),
        h('div', { class: 'row2' }, f2.text('M-Book No.', 'mbook'), f2.text('M-Book page nos.', 'mbookPages')),
        h('div', { class: 'row2' }, f2.text('Job Register No.', 'jobReg'), f2.text('Job Register page nos.', 'jobRegPages')),
        f2.sel('Old parts', 'oldMode', [['omit', 'Do not mention'], ['na', 'Not applicable – work is new'], ['returned', 'Returned to stores vide Return Indent']], { rebuild: true }),
        s.oldMode === 'returned' ? h('div', { class: 'row3' }, f2.text('Item No. of order', 'oldItem'), f2.text('Return Indent No.', 'retIndent'), f2.date('Indent date', 'retDate')) : null),
      h('div', { class: 'card' }, h('b', null, 'Invoice arithmetic check (optional)'),
        h('div', { class: 'row2' }, f2.num('Basic amount before GST (₹)', 'basic'), f2.num('GST %', 'gst')), arith),
      h('div', { class: 'card' }, h('b', null, 'Optional: documents verified'), chk,
        f2.area('Payment clause', 'payment', { rows: 2 }), f2.area('Any additional remark / certificate line', 'extra', { rows: 2 }),
        f2.chk('Print office header on top', 'showHeader')));
  }

  /* ---------- from a Work Done Estimate ---------- */
  function applyWorkdone(s, wd) {
    const w = Object.assign(JE.workdone.defaults(), wd), c = JE.workdone.calc(w);
    const p = JE.projects.get(w.projectId);
    if (p) { billProject.apply(s, p); s.projectId = p.id; }
    else if (s.projectId) { Object.assign(s, { projectId: '', ccFrom: '', cc: [], ccOn: false, ccNo: '', ccReleased: '', prevAmt: '', inclAmt: '' }); }
    const clean = (v) => String(v || '').trim().replace(/\.+$/, '');
    Object.assign(s, {
      invoiceNo: w.billNo, invoiceDate: w.date, amount: c.rows.length ? String(c.rounded) : '',
      work: clean(w.purpose) || clean(String(w.subject).replace(/^\s*work\s*done\s*estimate\s*(on account of)?\s*/i, '')),
      /* basic + GST cross-check only holds when nothing is deducted after GST */
      basic: c.rate && !c.after.length ? String(c.taxable) : '', gst: c.rate ? String(c.rate) : s.gst
    });
    const agency = String(w.agency || '').trim().replace(/^M\/?s\.?\s+/i, '');
    if (!p) Object.assign(s, { firm: agency, place: '', orderNo: '', orderDate: '' });
    /* "<type> No. <number> Dated dd-mm-yyyy" */
    const ref = String(w.orderRef || '').trim();
    const m = /^(.*?)\s*\bNo\b\.?\s*:?\s*(.+?)(?:\s+Dated:?\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}))?\.?$/i.exec(ref);
    if (m) Object.assign(s, { orderType: m[1].trim() || s.orderType, orderNo: m[2], orderDate: m[3] ? `${m[5]}-${m[4].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '' });
    else if (ref) s.orderNo = ref;
    return c;
  }
  const notice = (c) => JE.toast(c.after.length
    ? 'Filled. The amount is the net after TDS / penalty / recoveries: change it if the invoice figure is different.'
    : 'Filled from the Work Done Estimate. Check the invoice number and add M-Book / Job Register entries.', c.after.length ? 'err' : 'ok');

  JE.billFromWorkdone = function (wd) {
    const d = JE.store.getDraft('billverify');
    if (d && d.data && !confirm('This replaces the unsaved draft in “Bill Verification”. Continue? (Use “Save here” there first if you need it.)')) return;
    const data = defaults(), c = applyWorkdone(data, wd), id = JE.uid();
    JE.go('billverify', { id, type: 'billverify', title: '', schema: JE.schema, data });
    JE.store.setDraft('billverify', { id, title: '', data, type: 'billverify' });
    notice(c);
  };

  /* pick a saved (or the unsaved, current) Work Done Estimate from inside Bill Verification */
  function workdonePicker(s, rebuild) {
    const draft = JE.store.getDraft('workdone');
    const list = JE.store.list().filter((m) => m.type === 'workdone').map((m) => [m.id, m.title]);
    if (draft && draft.data) list.unshift(['draft', 'Current unsaved Work Done Estimate' + (draft.data.billNo ? ' (Bill ' + draft.data.billNo + ')' : '')]);
    let chosen = list.length ? list[0][0] : '';
    const sel = JE.ui.select(list.length ? list : [['', '— no Work Done Estimate on this device yet —']], chosen, (v) => { chosen = v; });
    return h('div', { class: 'card projpick' }, h('b', null, '🧾 From Work Done Estimate'),
      h('div', { class: 'bar' }, sel, h('button', { class: 'btn sm pri', onclick: () => {
        const rec = chosen === 'draft' ? draft : JE.store.get(chosen);
        if (!rec) return JE.toast('Make or save a Work Done Estimate first', 'err');
        const c = applyWorkdone(s, rec.data); rebuild(); notice(c);
      } }, 'Convert')));
  }

  const billProject = {
    title: 'Bill Verification', defaults,
    apply: (s, p) => {
      if (p.ccs && p.ccs.length) {
        s.cc = JE.clone(p.ccs);
        const next = 'CC-' + (Math.max(0, ...s.cc.map((r) => ccIndex(r.no))) + 1);
        Object.assign(s, { ccOn: true, prevOn: true, inclOn: true, ccNo: next, ccReleased: '', prevAmt: '', inclAmt: '' });
      } else if (s.ccFrom && s.ccFrom !== p.id) Object.assign(s, { cc: [], ccNo: '', ccReleased: '', prevAmt: '', inclAmt: '' });
      s.ccFrom = p.id;
      if (p.startDate) s.startOn = true;
      if (p.compDate) s.compOn = true;
      JE.projects.put(s, { startDate: p.startDate, compDate: p.compDate });
      JE.projects.put(s, { work: p.name, orderType: p.orderType, orderNo: p.allotNo, orderDate: p.allotDate, firm: (p.firm || '').replace(/^\s*M\/?s\.?\s+/i, ''), place: p.place,
      mbook: p.mbook, mbookPages: p.mbookPages, jobReg: p.jobReg, jobRegPages: p.jobRegPages });
    },
    extract: (s) => ({ name: s.work, orderType: s.orderType, allotNo: s.orderNo, allotDate: s.orderDate, firm: s.firm, place: s.place, mbook: s.mbook, mbookPages: s.mbookPages, jobReg: s.jobReg, jobRegPages: s.jobRegPages })
  };
  JE.projects.link('billverify', billProject);

  JE.register({
    id: 'billverify', title: 'Bill Verification', icon: '✅', group: 'Documents',
    desc: 'Certificate for verified invoices: M-Book / Job Register entries, old-parts return, payment clause.',
    render(el, rec) {
      JE.editor(el, { type: 'billverify', title: 'Bill Verification', sub: 'Generates the verification certificate in the office format.', defaults, form, doc: buildDoc,
        autoTitle: (s) => 'Bill Verification – ' + (s.firm || 'firm') + ' ' + (s.invoiceNo || '') }, rec);
    }
  });
})();
