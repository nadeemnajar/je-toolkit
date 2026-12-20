/* mod-tender.js – Tender document generator (J&K GeM format), embedded from tender-app.html.
   The generator keeps its own Word / PDF output; this wrapper adds Save to device / GitHub and re-opening of saved tenders. */
(function () {
  const JE = window.JE, h = JE.h;
  JE.register({
    id: 'tender', title: 'Tender Documents', icon: '📑', group: 'Documents',
    desc: 'J&K GeM short-term tender: ATC, Annexures A–C, Appendices I–VIII (operation / manpower or SITC). Word & PDF.',
    render(el, rec) {
      let id, title = '', state = null, t;
      if (rec) { id = rec.id; title = rec.title || ''; state = JE.clone(rec.data); }
      else { const d = JE.store.getDraft('tender'); if (d && d.data) { id = d.id; title = d.title || ''; state = d.data; } else id = JE.uid(); }
      const frame = h('iframe', { title: 'Tender generator', style: { width: '100%', border: '0', minHeight: '900px', background: 'transparent' } });
      if (JE._tenderMsg) window.removeEventListener('message', JE._tenderMsg);
      JE._tenderMsg = (e) => {
        if (e.source !== frame.contentWindow) return;
        const m = e.data || {};
        if (m.je === 'ready') { if (state) frame.contentWindow.postMessage({ je: 'set', state }, '*'); }
        else if (m.je === 'state') { state = m.state; clearTimeout(t); t = setTimeout(() => JE.store.setDraft('tender', { id, title, data: state, type: 'tender' }), 400); }
        else if (m.je === 'height') frame.style.height = Math.max(600, m.h + 30) + 'px';
      };
      window.addEventListener('message', JE._tenderMsg);
      const bar = JE.recBar({ type: 'tender', id: () => id, title: () => title, setTitle: (v) => { title = v; }, auto: () => 'Tender – ' + ((state && state.fields && state.fields.work) || 'untitled').slice(0, 60),
        data: () => { if (!state) throw new Error('The tender form is still loading – try again in a moment.'); return state; } });
      el.append(h('h1', null, 'Tender Documents'), h('p', { class: 'sub' }, 'Fill in the form, then use the buttons inside it to preview or download Word / PDF. “Save here” and “Save to GitHub” above store every field so you can reopen and edit the tender later.'), bar, frame);
      frame.src = 'tender-app.html';
    }
  });
})();
