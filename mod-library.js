/* mod-library.js – your own rate / item library (autocompletes into Estimates) */
(function () {
  const JE = window.JE, h = JE.h;
  const KEY = 'je.library';
  JE.register({
    id: 'library', title: 'Rate Library', icon: '📚', group: 'Data', desc: 'Your own items & rates (SOR / GeM / market) for quick reuse in estimates.',
    render(el) {
      const rows = JE.store.json(KEY, []);
      const save = () => JE.store.setJson(KEY, rows);
      el.append(h('h1', null, 'Rate Library'), h('p', { class: 'sub' }, 'Items added here appear as suggestions in the Estimate description field; picking one fills unit and rate. Keep rate-source and date in the remark so you know how current it is.'));
      const grid = JE.ui.grid({ rows, update: save, addLabel: '+ Add item', newRow: () => ({ desc: '', unit: '', rate: '', note: '' }),
        cols: [{ k: 'desc', label: 'Item description', type: 'textarea', rows: 2, w: '45%' }, { k: 'unit', label: 'Unit', w: '9%' }, { k: 'rate', label: 'Rate ₹', type: 'number', w: '13%' }, { k: 'note', label: 'Source / date', w: '22%' }] });
      const imp = h('input', { type: 'file', accept: '.json', style: { display: 'none' }, onchange: async (e) => {
        try { const arr = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(arr)) throw new Error('Not a list'); rows.splice(0, rows.length, ...arr); save(); JE.route(); JE.toast('Imported', 'ok'); } catch (err) { JE.toast('Import failed: ' + err.message, 'err'); } } });
      el.append(h('div', { class: 'bar' },
        h('button', { class: 'btn pri', onclick: async () => { try { await JE.gh.putFile(JE.gh.path('library/rates.json'), JSON.stringify(rows, null, 2), 'Update rate library'); JE.toast('Library saved to GitHub', 'ok'); } catch (e) { JE.toast(e.message, 'err'); } } }, '☁ Save to GitHub'),
        h('button', { class: 'btn', onclick: async () => { try { const f = await JE.gh.getFile(JE.gh.path('library/rates.json')); if (!f) return JE.toast('No library on GitHub yet'); rows.splice(0, rows.length, ...JSON.parse(f.text)); save(); JE.route(); JE.toast('Library loaded from GitHub', 'ok'); } catch (e) { JE.toast(e.message, 'err'); } } }, '☁ Load from GitHub'),
        h('button', { class: 'btn', onclick: () => JE.download(new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }), 'rate-library.json') }, '⬇ Export JSON'),
        h('button', { class: 'btn', onclick: () => imp.click() }, '⬆ Import JSON'), imp), h('div', { class: 'card' }, grid));
    }
  });
})();
