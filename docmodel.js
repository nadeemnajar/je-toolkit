/* docmodel.js – one neutral document model rendered three ways: HTML preview, Word (.docx), PDF.
   doc = { blocks: [ ... ] }  block types:
     {t:'h', text, size, align, bold, underline}
     {t:'p', text, align, bold, italic, indent(mm), size, underline}
     {t:'lr', left, right}                      left/right text on one line
     {t:'table', head:[...], rows:[...], widths:[...], align:['l','c','r'..]}
         row = [cells...]  |  {label, value, bold}  (label spans all but last column)  |  {section:'text'}
     {t:'sig', names:['JE','AE','AEE']}      a name may have several lines (\n)
     doc.landscape = true gives an A4 landscape page; table.size = font size in pt
     {t:'img', data:dataURL(png), w:mm, h:mm}
     {t:'sp', n}                                 vertical space (lines)
*/
(function () {
  const JE = window.JE, h = JE.h;
  const D = (JE.doc = {});

  /* ---------------- HTML ---------------- */
  D.html = function (doc) {
    const root = h('div', { class: 'paper' + (doc.landscape ? ' land' : '') });
    for (const b of doc.blocks) {
      if (b.t === 'h') {
        root.append(h('div', { class: 'p-h', style: { textAlign: b.align || 'center', fontWeight: b.bold === false ? 'normal' : 'bold', fontSize: (b.size || 12) + 'pt', textDecoration: b.underline ? 'underline' : 'none' } }, b.text));
      } else if (b.t === 'p') {
        root.append(h('p', { class: 'p-p', style: { textAlign: b.align || 'left', fontWeight: b.bold ? 'bold' : 'normal', fontStyle: b.italic ? 'italic' : 'normal', marginLeft: (b.indent || 0) + 'mm', fontSize: b.size ? b.size + 'pt' : null, textDecoration: b.underline ? 'underline' : 'none' } }, b.text));
      } else if (b.t === 'lr') {
        root.append(h('div', { class: 'p-lr' }, h('span', null, b.left), h('span', null, b.right)));
      } else if (b.t === 'page') root.append(h('div', { class: 'p-break' }));
      else if (b.t === 'sp') {
        root.append(h('div', { style: { height: (b.n || 1) * 5 + 'mm' } }));
      } else if (b.t === 'sig') {
        root.append(h('div', { class: 'p-sig' }, b.names.map((n) => h('span', { style: { whiteSpace: 'pre-line', textAlign: /\n/.test(b.names.join('')) ? 'center' : null } }, n))));
      } else if (b.t === 'table') {
        root.append(tableHTML(b));
      } else if (b.t === 'img') {
        root.append(h('img', { src: b.data, style: { width: b.w + 'mm', maxWidth: '100%', display: 'block', margin: '4px auto 8px', border: b.frame === false ? null : '1px solid #999' } }));
      }
    }
    return root;
  };
  function tableHTML(b) {
    const n = (b.head || b.rows.find(Array.isArray) || []).length || 1;
    const w = b.widths || Array(n).fill(1), sum = w.reduce((a, c) => a + c, 0);
    const al = (i) => ({ l: 'left', c: 'center', r: 'right' }[(b.align || [])[i] || 'l']);
    const t = h('table', { class: 'p-t' + (b.plain ? ' plain' : ''), style: b.size ? { fontSize: b.size + 'pt' } : null });
    t.append(h('colgroup', null, w.map((x) => h('col', { style: { width: (x / sum) * 100 + '%' } }))));
    if (b.head) t.append(h('thead', null, h('tr', null, b.head.map((x) => h('th', null, x)))));
    const tb = h('tbody');
    for (const r of b.rows) {
      if (Array.isArray(r)) tb.append(h('tr', null, r.map((c, i) => h('td', { style: { textAlign: al(i), fontWeight: c && (b.plain ? c.bold === true : c.bold) ? 'bold' : null } }, c && c.text !== undefined ? c.text : c))));
      else if (r.section !== undefined) tb.append(h('tr', null, h('td', { colspan: n, class: 'sec' }, r.section)));
      else {
        const fw = r.bold === false ? 'normal' : 'bold';
        tb.append(h('tr', null, h('td', { colspan: Math.max(n - 1, 1), style: { textAlign: 'right', fontWeight: fw } }, r.label), h('td', { style: { textAlign: 'right', fontWeight: fw } }, r.value)));
      }
    }
    t.append(tb);
    return t;
  }

  /* ---------------- DOCX ---------------- */
  D.docx = async function (doc) {
    const X = window.docx;
    if (!X) throw new Error('Word export library not loaded (check internet connection and reload).');
    const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle, TabStopType, ShadingType, ImageRun } = X;
    const FONT = window.JELatex.family, MARG = doc.landscape ? 680 : 1134; // page margin in twips
    const FULL = (doc.landscape ? 16838 : 11906) - 2 * MARG; // text width
    const AL = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED };
    const runs = (text, o) => String(text ?? '').replace(/₹/g, 'Rs.').split('\n').map((line, i) => new TextRun({ text: line, break: i ? 1 : 0, bold: !!o.bold, italics: !!o.italic, underline: o.underline ? {} : undefined, size: Math.round((o.size || 11) * 2), font: FONT }));
    const para = (text, o = {}) => new Paragraph({
      alignment: AL[o.align || 'left'],
      spacing: { after: o.after ?? 120, before: o.before || 0 },
      indent: o.indent ? { left: Math.round(o.indent * 56.7) } : undefined,
      children: runs(text, o)
    });
    const kids = [];
    for (const b of doc.blocks) {
      if (b.t === 'h') kids.push(para(b.text, { align: b.align || 'center', bold: b.bold !== false, size: b.size || 12, underline: b.underline, after: 40 }));
      else if (b.t === 'p') kids.push(para(b.text, b));
      else if (b.t === 'page') kids.push(new X.Paragraph({ pageBreakBefore: true, spacing: { before: 0, after: 0 } }));
      else if (b.t === 'sp') kids.push(para('', { after: 120 * (b.n || 1) }));
      else if (b.t === 'lr') {
        kids.push(new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: FULL }], spacing: { before: 80, after: 120 },
          children: [new TextRun({ text: b.left, bold: true, font: FONT, size: 22 }), new TextRun({ text: '\t' + b.right, bold: true, font: FONT, size: 22 })] }));
      } else if (b.t === 'sig' && b.names.some((x) => x.includes('\n'))) {
        const cw = Math.floor(FULL / b.names.length), none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
        kids.push(para('', { before: 600, after: 0 }), new Table({ width: { size: cw * b.names.length, type: WidthType.DXA }, columnWidths: b.names.map(() => cw),
          borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
          rows: [new TableRow({ cantSplit: true, children: b.names.map((x) => new TableCell({ width: { size: cw, type: WidthType.DXA }, children: [para(x, { align: 'center', bold: true, after: 0 })] })) })] }));
      } else if (b.t === 'sig') {
        const nm = b.names, stops = [];
        for (let i = 1; i < nm.length; i++) stops.push({ type: i === nm.length - 1 ? TabStopType.RIGHT : TabStopType.CENTER, position: Math.round((FULL * i) / (nm.length - 1)) });
        kids.push(new Paragraph({ tabStops: stops, spacing: { before: 700, after: 120 },
          children: nm.map((n, i) => new TextRun({ text: (i ? '\t' : '') + n, bold: true, font: FONT, size: 22 })) }));
      } else if (b.t === 'img') {
        const bin = atob(b.data.split(',')[1]), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        kids.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new ImageRun({ data: u8, transformation: { width: Math.round(b.w * 3.78), height: Math.round(b.h * 3.78) } })] }));
      } else if (b.t === 'table') kids.push(tableDocx(b), para('', { after: 60 }));
    }
    function tableDocx(b) {
      const n = (b.head || b.rows.find(Array.isArray) || []).length || 1;
      const w = b.widths || Array(n).fill(1), sum = w.reduce((a, c) => a + c, 0);
      const dxa = w.map((x) => Math.round((FULL * x) / sum));
      const line = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
      const cell = (text, o) => new TableCell({
        children: [para(text && text.text !== undefined ? text.text : text, { align: o.align, bold: o.bold || !!(text && (b.plain ? text.bold === true : text.bold)), size: b.size || 10, after: 0 })],
        columnSpan: o.span, width: { size: o.width, type: WidthType.DXA },
        shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: 'auto' } : undefined,
        margins: { top: 40, bottom: 40, left: b.size ? 50 : 80, right: b.size ? 50 : 80 }
      });
      const al = (i) => ({ l: 'left', c: 'center', r: 'right' }[(b.align || [])[i] || 'l']);
      const rows = [];
      if (b.head) rows.push(new TableRow({ tableHeader: true, children: b.head.map((x, i) => cell(x, { align: 'center', bold: !b.plain, fill: b.plain ? undefined : 'E6E6E6', width: dxa[i] })) }));
      for (const r of b.rows) {
        if (Array.isArray(r)) rows.push(new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, { align: al(i), width: dxa[i] })) }));
        else if (r.section !== undefined) rows.push(new TableRow({ children: [cell(r.section, { span: n, bold: true, fill: 'F2F2F2', width: FULL })] }));
        else {
          const bold = r.bold !== false;
          rows.push(new TableRow({ cantSplit: true, children: [
            cell(r.label, { span: Math.max(n - 1, 1), align: 'right', bold, width: FULL - dxa[n - 1] }),
            cell(r.value, { align: 'right', bold, width: dxa[n - 1] })] }));
        }
      }
      return new Table({ width: { size: FULL, type: WidthType.DXA }, columnWidths: dxa, rows,
        borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line } });
    }
    const d = new Document({
      creator: 'JE Mechanical Toolkit',
      styles: { default: { document: { run: { font: FONT } } } },
      sections: [{ properties: { page: { size: { width: 11906, height: 16838, orientation: doc.landscape ? X.PageOrientation.LANDSCAPE : X.PageOrientation.PORTRAIT }, margin: { top: MARG, bottom: MARG, left: MARG, right: MARG } } }, children: kids }]
    });
    return window.JELatex.docx(await Packer.toBlob(d));
  };

  /* ---------------- PDF ---------------- */
  const clean = (s) => String(s ?? '')
    .replace(/₹/g, 'Rs.').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/²/g, '2').replace(/³/g, '3')
    .replace(/[→⇒]/g, '->').replace(/[√]/g, 'sqrt').replace(/[×]/g, 'x').replace(/[η]/g, 'eta').replace(/[Δ]/g, 'd').replace(/[ρ]/g, 'rho')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022]/g, '?');

  D.pdf = function (doc, filename) {
    if (!window.jspdf) throw new Error('PDF library not loaded (check internet connection and reload).');
    const land = !!doc.landscape, FONT = window.JELatex.family;
    const pdf = window.JELatex.pdf(new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: land ? 'landscape' : 'portrait' }));
    const M = land ? 12 : 20, W = (land ? 297 : 210) - 2 * M, BOT = (land ? 210 - 12 : 297 - 18);
    let y = M;
    const lh = (sz) => sz * 0.3528 * 1.28;
    const need = (hh) => { if (y + hh > BOT) { pdf.addPage(); y = M; } };
    const text = (str, o) => {
      const size = o.size || 11;
      pdf.setFont(FONT, (o.bold ? 'bold' : '') + (o.italic ? 'italic' : '') || 'normal');
      pdf.setFontSize(size);
      const ind = o.indent || 0;
      const lines = pdf.splitTextToSize(clean(str), W - ind);
      const step = lh(size);
      for (const ln of lines) {
        need(step);
        const al = o.align || 'left';
        if (al === 'center') pdf.text(ln, M + ind + (W - ind) / 2, y + step * 0.75, { align: 'center' });
        else if (al === 'right') pdf.text(ln, M + W, y + step * 0.75, { align: 'right' });
        else pdf.text(ln, M + ind, y + step * 0.75);
        if (o.underline) { const tw = pdf.getTextWidth(ln); const x0 = al === 'center' ? M + ind + (W - ind) / 2 - tw / 2 : al === 'right' ? M + W - tw : M + ind; pdf.line(x0, y + step * 0.85, x0 + tw, y + step * 0.85); }
        y += step;
      }
      y += o.after ?? 1.6;
    };
    for (const b of doc.blocks) {
      if (b.t === 'h') text(b.text, { align: b.align || 'center', bold: b.bold !== false, size: b.size || 12, underline: b.underline, after: 0.8 });
      else if (b.t === 'p') text(b.text, b);
      else if (b.t === 'page') { pdf.addPage(); y = M; }
      else if (b.t === 'sp') y += 5 * (b.n || 1);
      else if (b.t === 'lr') {
        need(8); pdf.setFont(FONT, 'bold'); pdf.setFontSize(11); y += 2;
        pdf.text(clean(b.left), M, y + 4); pdf.text(clean(b.right), M + W, y + 4, { align: 'right' }); y += 8;
      } else if (b.t === 'sig') {
        if (b.names.some((x) => x.includes('\n'))) {
          const cw = W / b.names.length;
          const cols = b.names.map((x) => { pdf.setFont(FONT, 'bold'); pdf.setFontSize(11); return pdf.splitTextToSize(clean(x), cw - 4); });
          const hh = Math.max(...cols.map((c) => c.length)) * lh(11);
          need(hh + 16); y += 14;
          cols.forEach((c, i) => c.forEach((ln, j) => pdf.text(ln, M + cw * (i + 0.5), y + j * lh(11), { align: 'center' })));
          y += hh; continue;
        }
        need(28); y += 18; pdf.setFont(FONT, 'bold'); pdf.setFontSize(11);
        const nm = b.names;
        nm.forEach((n, i) => {
          if (nm.length === 1 || i === nm.length - 1) pdf.text(clean(n), M + W, y, { align: 'right' });
          else if (i === 0) pdf.text(clean(n), M, y);
          else pdf.text(clean(n), M + (W * i) / (nm.length - 1), y, { align: 'center' });
        });
        y += 8;
      } else if (b.t === 'img') {
        need(b.h + 2); pdf.addImage(b.data, 'PNG', M + (W - b.w) / 2, y, b.w, b.h); y += b.h + 4;
      } else if (b.t === 'table') {
        const n = (b.head || b.rows.find(Array.isArray) || []).length || 1;
        const w = b.widths || Array(n).fill(1), sum = w.reduce((a, c) => a + c, 0);
        const al = (i) => ({ l: 'left', c: 'center', r: 'right' }[(b.align || [])[i] || 'l']);
        const body = b.rows.map((r) => {
          if (Array.isArray(r)) return r.map((c, i) => ({ content: clean(c && c.text !== undefined ? c.text : c), styles: { halign: al(i), fontStyle: c && (b.plain ? c.bold === true : c.bold) ? 'bold' : 'normal' } }));
          if (r.section !== undefined) return [{ content: clean(r.section), colSpan: n, styles: { fontStyle: 'bold', fillColor: [242, 242, 242] } }];
          const st = { halign: 'right', fontStyle: r.bold === false ? 'normal' : 'bold' };
          return [{ content: clean(r.label), colSpan: Math.max(n - 1, 1), styles: st }, { content: clean(r.value), styles: st }];
        });
        const cs = {}; w.forEach((x, i) => { cs[i] = { cellWidth: (W * x) / sum }; });
        pdf.autoTable({
          startY: y, margin: { left: M, right: M, bottom: 18 }, theme: 'grid',
          head: b.head ? [b.head.map(clean)] : undefined, body,
          styles: { font: FONT, fontSize: b.size || 10, cellPadding: b.size ? 1.1 : 1.8, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: 0, overflow: 'linebreak' },
          headStyles: { fillColor: b.plain ? [255, 255, 255] : [230, 230, 230], textColor: 0, fontStyle: b.plain ? 'normal' : 'bold', lineWidth: 0.2, lineColor: [0, 0, 0], halign: 'center' },
          columnStyles: cs
        });
        y = pdf.lastAutoTable.finalY + 4;
      }
    }
    pdf.save(filename);
  };
})();
