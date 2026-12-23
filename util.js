/* util.js – tiny helpers shared by every module */
(function () {
  const JE = (window.JE = window.JE || {});
  JE.version = '1.3.0';
  JE.schema = 1;           // bump when saved-data structure changes, then add a migration in JE.migrations
  JE.modules = [];
  JE.migrations = {};      // e.g. JE.migrations[1] = function(rec){ ...return rec upgraded to schema 2 }

  JE.h = function (tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  };

  JE.num = (v) => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return isFinite(n) ? n : 0; };
  JE.r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  JE.inr = (n, d = 2) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
  JE.clone = (o) => JSON.parse(JSON.stringify(o));
  JE.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  JE.todayISO = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  JE.dmy = (iso) => {
    if (!iso) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
  };
  JE.blank = (s, w = 15) => (s && String(s).trim() ? String(s).trim() : '_'.repeat(w));

  /* ---------- Indian number system in words ---------- */
  const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const b100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
  const b1000 = (n) => {
    const h = Math.floor(n / 100), r = n % 100;
    return (h ? ONES[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? b100(r) : '');
  };
  JE.words = function (n) {
    n = Math.floor(Math.abs(n));
    if (n === 0) return 'Zero';
    const cr = Math.floor(n / 1e7); n %= 1e7;
    const lk = Math.floor(n / 1e5); n %= 1e5;
    const th = Math.floor(n / 1e3); n %= 1e3;
    const parts = [];
    if (cr) parts.push(JE.words(cr) + ' Crore');
    if (lk) parts.push(b100(lk) + ' Lakh');
    if (th) parts.push(b100(th) + ' Thousand');
    if (n) parts.push((parts.length && n < 100 ? 'and ' : '') + b1000(n));
    return parts.join(' ');
  };
  JE.rupeesInWords = function (amount) {
    const a = Math.abs(Number(amount) || 0);
    const r = Math.floor(a + 1e-9);
    const p = Math.round((a - r) * 100);
    let s = 'Rupees ' + JE.words(r);
    if (p > 0) s += ', ' + JE.words(p) + ' Paise';
    return s + ' Only';
  };
  // plain amount like the office style: 120000 -> "120000", 6005.4 -> "6005.40"
  JE.plainAmt = (n) => (Math.abs(n - Math.round(n)) < 0.005 ? String(Math.round(n)) : Number(n).toFixed(2));

  /* ---------- download / toast ---------- */
  JE.download = function (blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  JE.toast = function (msg, kind) {
    const box = document.getElementById('toasts');
    if (!box) return alert(msg);
    const t = JE.h('div', { class: 'toast ' + (kind || '') }, msg);
    box.append(t);
    setTimeout(() => t.remove(), kind === 'err' ? 7000 : 3000);
  };
  JE.safeName = (s) => String(s || 'document').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 80) || 'document';
})();
