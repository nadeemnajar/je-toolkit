/* mod-billverify.js – Bill Verification certificate (as per office sample) */
(function () {
  const JE = window.JE, h = JE.h, n = JE.num;

  const DOCS = ['Original tax invoice', 'Delivery challan / supply order', 'Installation & commissioning report', 'Warranty / guarantee certificate', 'Test / inspection report', 'GST registration details on invoice', 'Entry in stock / dead-stock register'];

  function defaults() {
    return {
      invoiceNo: '', invoiceDate: '', amount: '', work: '', orderType: 'Allotment Order / GeM Contract', orderNo: '', orderDate: '',
      firm: '', place: '', mbook: '', mbookPages: '', jobReg: '', jobRegPages: '',
      oldParts: false, oldItem: '', retIndent: '', retDate: '',
      payment: 'Payments may be made to the firm as per payment clauses mentioned in the order.',
      extra: '', checks: {}, showHeader: false, basic: '', gst: '18'
    };
  }
  function sample() {
    return Object.assign(defaults(), {
      invoiceNo: 'XYZ', invoiceDate: '2022-12-09', amount: '120000', work: 'Supply, Installation, Testing and Commissioning of Convetor',
      firm: 'ABC Private Limited', place: 'Srinagar', oldParts: true
    });
  }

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
    if (s.oldParts) b.push({ t: 'p', text: `Old parts against Item No. ${L(s.oldItem, 15)} of the allotment order have been returned to stores vide return Indent No. ${L(s.retIndent, 10)} Dated ${s.retDate ? JE.dmy(s.retDate) : '_______________'}`, align: 'justify' });
    if (s.extra.trim()) b.push({ t: 'p', text: s.extra.trim(), align: 'justify' });
    b.push({ t: 'p', text: s.payment, align: 'justify' });
    b.push({ t: 'sig', names: JE.signNames(3) });
    return { blocks: b };
  }

  function form(el, s, update, rebuild) {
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
    const upd = () => { showArith(); update(); };
    const f2 = JE.ui.bind(s, upd, rebuild);
    showArith();
    el.append(
      h('div', { class: 'card' },
        h('button', { class: 'btn sm', onclick: () => { if (confirm('Fill the form with the sample values?')) { Object.assign(s, sample()); rebuild(); } } }, 'Load sample'),
        h('div', { class: 'row2' }, f2.text('Invoice No.', 'invoiceNo'), f2.date('Invoice date', 'invoiceDate')),
        f2.num('Invoice amount (₹)', 'amount', { hint: 'Words are generated automatically in the Indian system (Lakh / Crore).' }),
        f2.area('On account of (work / supply)', 'work', { rows: 2 }),
        h('div', { class: 'row3' }, f2.sel('Order type', 'orderType', ['Allotment Order / GeM Contract', 'Allotment Order', 'GeM Contract', 'Supply Order', 'Work Order', 'Purchase Order']),
          f2.text('Order / Contract No.', 'orderNo'), f2.date('Order date', 'orderDate')),
        h('div', { class: 'row2' }, f2.text('Firm name (after M/S)', 'firm'), f2.text('Place', 'place'))),
      h('div', { class: 'card' }, h('b', null, 'Records'),
        h('div', { class: 'row2' }, f2.text('M-Book No.', 'mbook'), f2.text('M-Book page nos.', 'mbookPages')),
        h('div', { class: 'row2' }, f2.text('Job Register No.', 'jobReg'), f2.text('Job Register page nos.', 'jobRegPages')),
        f2.chk('Include “old parts returned to stores” line', 'oldParts', { rebuild: true }),
        s.oldParts ? h('div', { class: 'row3' }, f2.text('Item No. of order', 'oldItem'), f2.text('Return Indent No.', 'retIndent'), f2.date('Indent date', 'retDate')) : null),
      h('div', { class: 'card' }, h('b', null, 'Invoice arithmetic check (optional)'),
        h('div', { class: 'row2' }, f2.num('Basic amount before GST (₹)', 'basic'), f2.num('GST %', 'gst')), arith),
      h('div', { class: 'card' }, h('b', null, 'Optional: documents verified'), chk,
        f2.area('Payment clause', 'payment', { rows: 2 }), f2.area('Any additional remark / certificate line', 'extra', { rows: 2 }),
        f2.chk('Print office header on top', 'showHeader')));
  }

  JE.register({
    id: 'billverify', title: 'Bill Verification', icon: '✅', group: 'Documents',
    desc: 'Certificate for verified invoices: M-Book / Job Register entries, old-parts return, payment clause.',
    render(el, rec) {
      JE.editor(el, { type: 'billverify', title: 'Bill Verification', sub: 'Generates the verification certificate in the office format.', defaults, form, doc: buildDoc,
        autoTitle: (s) => 'Bill Verification – ' + (s.firm || 'firm') + ' ' + (s.invoiceNo || '') }, rec);
    }
  });
})();
