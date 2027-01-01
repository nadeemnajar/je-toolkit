/* mod-saved.js – browse / reopen / delete saved work (this device + GitHub) */
(function () {
  const JE = window.JE, h = JE.h;
  const LABEL = { estimate: 'Estimate', billverify: 'Bill Verification', workdone: 'Work Done Estimate', design: 'Design calculation', damage: 'Damage Report', tender: 'Tender document', indent: 'Return Indent', draw2d: '2D drawing', draw3d: '3D model' };

  JE.register({
    id: 'saved', title: 'Saved Work', icon: '📂', group: 'Data', desc: 'Open, delete or sync saved items.',
    render(el) {
      let remote = null, q = '', ty = '';
      const body = h('div');
      const draw = () => {
        body.replaceChildren();
        const local = JE.store.list().map((m) => ({ ...m, where: 'device' }));
        const rem = (remote || []).map((m) => ({ ...m, where: 'github' }));
        const key = (m) => m.id;
        const merged = new Map();
        local.forEach((m) => merged.set(key(m), { ...m, local: true }));
        rem.forEach((m) => { const o = merged.get(key(m)); if (o) { o.remote = m; } else merged.set(key(m), { ...m, remote: m }); });
        const list = [...merged.values()].filter((m) => (!ty || m.type === ty) && (!q || (m.title || '').toLowerCase().includes(q.toLowerCase()))).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
        if (!list.length) { body.append(h('p', { class: 'sub' }, 'No items found.')); return; }
        body.append(h('table', { class: 'list' }, h('tr', null, ['Title', 'Type', 'Updated', 'Where', ''].map((x) => h('th', null, x))),
          list.map((m) => h('tr', null,
            h('td', null, m.title), h('td', null, LABEL[m.type] || m.type), h('td', null, m.updated ? new Date(m.updated).toLocaleString('en-IN') : ''),
            h('td', null, [m.local ? '💻' : '', m.remote ? '☁' : ''].join(' ')),
            h('td', { style: { whiteSpace: 'nowrap' } },
              h('button', { class: 'btn sm pri', onclick: async () => {
                try { let rec = m.local ? JE.store.get(m.id) : null; if (!rec) rec = await JE.gh.loadRecord(m.remote); JE.go(rec.type === 'design' ? 'design' : rec.type, rec); } catch (e) { JE.toast(e.message, 'err'); } } }, 'Open'), ' ',
              m.local && !m.remote ? h('button', { class: 'btn sm', title: 'Upload to GitHub', onclick: async () => { try { await JE.gh.saveRecord(JE.store.get(m.id)); JE.toast('Uploaded', 'ok'); await load(); } catch (e) { JE.toast(e.message, 'err'); } } }, '☁↑') : null, ' ',
              h('button', { class: 'btn sm danger', onclick: async () => {
                if (!confirm('Delete "' + m.title + '"' + (m.remote ? ' from GitHub as well' : '') + '?')) return;
                try { if (m.local) JE.store.remove(m.id); if (m.remote) await JE.gh.deleteRecord(m.remote); JE.toast('Deleted'); await load(true); } catch (e) { JE.toast(e.message, 'err'); } } }, '✕'))))));
      };
      const load = async (silent) => {
        try { remote = await JE.gh.readIndex(); if (!silent) JE.toast('GitHub list loaded', 'ok'); } catch (e) { if (!silent) JE.toast(e.message, 'err'); }
        draw();
      };
      const search = h('input', { class: 'title-in', placeholder: 'Search title…', oninput: (e) => { q = e.target.value; draw(); } });
      const typeSel = JE.ui.select([['', 'All types'], ...Object.entries(LABEL)], '', (v) => { ty = v; draw(); });
      el.append(h('h1', null, 'Saved Work'), h('p', { class: 'sub' }, 'Items saved on this device (💻) and in your GitHub repository (☁).'),
        h('div', { class: 'bar' }, search, typeSel, h('button', { class: 'btn pri', onclick: () => load(false) }, '☁ Load list from GitHub')), body);
      draw();
      if (JE.settings.github.token) load(true);
    }
  });
})();
