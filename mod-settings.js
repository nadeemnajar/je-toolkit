/* mod-settings.js – office details, signatories, GitHub connection, backup */
(function () {
  const JE = window.JE, h = JE.h;
  JE.register({
    id: 'settings', title: 'Settings', icon: '⚙', group: 'System', desc: 'Office header, signatories, GitHub.',
    render(el) {
      const S = JE.settings;
      const inp = (label, obj, key, o = {}) => JE.ui.field(label, h('input', { type: o.type || 'text', value: obj[key] ?? '', placeholder: o.ph || '', oninput: (e) => { obj[key] = e.target.value.trim(); JE.saveSettings(); } }), o.hint);
      const status = h('div', { class: 'msg', style: { display: 'none' } });
      const say = (t, cls) => { status.style.display = 'block'; status.className = 'msg ' + (cls || ''); status.textContent = t; };
      const imp = h('input', { type: 'file', accept: '.json', style: { display: 'none' }, onchange: async (e) => {
        try { JE.store.importAll(JSON.parse(await e.target.files[0].text())); JE.toast('Backup restored', 'ok'); } catch (err) { JE.toast('Restore failed: ' + err.message, 'err'); } } });
      el.append(h('h1', null, 'Settings'),
        h('div', { class: 'card' }, h('b', null, 'Office header (printed on documents)'),
          inp('Line 1', S.office, 'line1'), inp('Line 2', S.office, 'line2'), inp('Line 3 (optional)', S.office, 'line3')),
        h('div', { class: 'card' }, h('b', null, 'Signatories (left → right)'),
          h('div', { class: 'row3' }, inp('Left', S.sign, 's1'), inp('Centre', S.sign, 's2'), inp('Right', S.sign, 's3', { hint: 'e.g. AEE or AEE-II' }))),
        h('div', { class: 'card' }, h('b', null, 'GitHub storage'),
          h('ol', { style: { margin: '6px 0 10px', paddingLeft: '18px', color: '#4a5566', fontSize: '13px' } },
            h('li', null, 'Create a ', h('b', null, 'private'), ' repository on github.com (e.g. “je-work-data”). Tick “Add a README” so the branch exists.'),
            h('li', null, 'GitHub → Settings → Developer settings → Fine-grained tokens → generate a token for ', h('b', null, 'only that repository'), ' with permission “Contents: Read and write”.'),
            h('li', null, 'Paste owner, repository and token below. The token stays in this browser only (never uploaded).')),
          h('div', { class: 'row2' }, inp('Owner (user / organisation)', S.github, 'owner'), inp('Repository', S.github, 'repo')),
          h('div', { class: 'row2' }, inp('Branch', S.github, 'branch', { ph: 'main' }), inp('Folder inside repo', S.github, 'folder', { ph: 'je-toolkit-data' })),
          inp('Personal access token', S.github, 'token', { type: 'password', hint: 'Use a public computer? Clear it afterwards (empty the box). Anyone with this token can write to the repo.' }),
          h('button', { class: 'btn pri', onclick: async () => { try { say('Testing…'); say(await JE.gh.test(), 'ok'); } catch (e) { say(e.message, 'err'); } } }, 'Test connection'), status),
        h('div', { class: 'card' }, h('b', null, 'Backup of this device'),
          h('p', { class: 'sub' }, 'Exports all saved items, drafts and the rate library (not the GitHub token).'),
          h('button', { class: 'btn', onclick: () => JE.download(new Blob([JSON.stringify(JE.store.exportAll())], { type: 'application/json' }), 'je-toolkit-backup-' + JE.todayISO() + '.json') }, '⬇ Export backup'), ' ',
          h('button', { class: 'btn', onclick: () => imp.click() }, '⬆ Restore backup'), imp));
    }
  });
})();
