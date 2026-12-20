/* mod-home.js – landing page */
(function () {
  const JE = window.JE, h = JE.h;
  JE.register({
    id: 'home', title: 'Home', icon: '🏠', group: 'Start',
    render(el) {
      const g = JE.settings.github, linked = g.owner && g.repo && g.token;
      const recent = JE.store.list().slice(0, 6);
      const tools = JE.modules.filter((m) => ['Documents', 'Design'].includes(m.group));
      el.append(
        h('h1', null, 'JE Mechanical Toolkit'),
        h('p', { class: 'sub' }, 'Estimates, bill verification, work-done estimates and IS-based design calculations – exported as Word / PDF and saved to your own GitHub repository.'),
        linked ? null : h('div', { class: 'msg' }, 'GitHub is not connected yet – work is saved only on this device. ', h('a', { href: '#/settings' }, 'Connect in Settings →')),
        h('div', { class: 'cards' }, tools.map((m) => h('div', { class: 'card', onclick: () => JE.go(m.id) }, h('b', null, (m.icon || '') + ' ' + m.title), h('span', null, m.desc || '')))),
        h('h2', null, 'Recent work on this device'),
        recent.length ? h('table', { class: 'list' }, h('tr', null, h('th', null, 'Title'), h('th', null, 'Type'), h('th', null, 'Updated')),
          recent.map((m) => h('tr', null, h('td', null, h('a', { href: '#', onclick: (e) => { e.preventDefault(); JE.openRecord(m.id); } }, m.title)), h('td', null, m.type), h('td', null, new Date(m.updated).toLocaleString('en-IN')))))
          : h('p', { class: 'sub' }, 'Nothing saved yet.'),
        h('h2', null, 'Good to know'),
        h('div', { class: 'card' }, h('ul', { style: { margin: 0, paddingLeft: '18px' } },
          h('li', null, 'Every form auto-saves a draft on this device; “Save to GitHub” makes it retrievable from any computer after you enter the same token.'),
          h('li', null, 'Edit office name and signatory titles (JE / AE / AEE) once in Settings – they flow into every document.'),
          h('li', null, 'Calculators are preliminary aids; keep the IS / NBC clause references in your file and verify before use.'))));
    }
  });
  JE.openRecord = function (id) {
    const rec = JE.store.get(id);
    if (!rec) return JE.toast('Record not found on this device', 'err');
    JE.go(rec.type === 'design' ? 'design' : rec.type, rec);
  };
})();
