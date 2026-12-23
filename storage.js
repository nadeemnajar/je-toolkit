/* storage.js – settings, local records, and GitHub sync (GitHub REST "contents" API) */
(function () {
  const JE = window.JE;
  const LS = window.localStorage;
  const jget = (k, d) => { try { const v = LS.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const jset = (k, v) => LS.setItem(k, JSON.stringify(v));

  /* ---------------- settings ---------------- */
  JE.defaults = {
    office: {
      line1: 'Government of Jammu & Kashmir',
      line2: 'Office of the Assistant Executive Engineer, Mechanical & Hospital Sub Division-II SKIMS Soura',
      line3: ''
    },
    sign: { s1: 'JE', s2: 'AE', s3: 'AEE-II' },
    github: { owner: '', repo: '', branch: 'main', folder: 'je-toolkit-data', token: '' }
  };
  const merge = (a, b) => {
    const o = JE.clone(a);
    for (const k of Object.keys(b || {})) o[k] = (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) ? merge(o[k], b[k]) : b[k];
    return o;
  };
  JE.settings = merge(JE.defaults, jget('je.settings', {}));
  JE.saveSettings = () => jset('je.settings', JE.settings);

  JE.officeHeader = function () {
    const o = JE.settings.office, b = [];
    if (o.line1) b.push({ t: 'h', text: o.line1, size: 13 });
    if (o.line2) b.push({ t: 'h', text: o.line2, size: 11 });
    if (o.line3) b.push({ t: 'h', text: o.line3, size: 11 });
    return b;
  };
  JE.signNames = (n) => [JE.settings.sign.s1, JE.settings.sign.s2, JE.settings.sign.s3].filter(Boolean).slice(0, n || 3);

  /* ---------------- local store ---------------- */
  JE.store = {
    list() { return jget('je.idx', []).sort((a, b) => (b.updated || '').localeCompare(a.updated || '')); },
    get(id) { return jget('je.rec.' + id, null); },
    save(rec) {
      jset('je.rec.' + rec.id, rec);
      const idx = jget('je.idx', []).filter((m) => m.id !== rec.id);
      idx.push(meta(rec));
      jset('je.idx', idx);
    },
    remove(id) {
      LS.removeItem('je.rec.' + id);
      jset('je.idx', jget('je.idx', []).filter((m) => m.id !== id));
    },
    getDraft(key) { return jget('je.draft.' + key, null); },
    setDraft(key, d) { try { jset('je.draft.' + key, d); return true; } catch (e) { return false; /* quota */ } },
    clearDraft(key) { LS.removeItem('je.draft.' + key); },
    json(key, d) { return jget(key, d); },
    setJson(key, v) { jset(key, v); },
    exportAll() {
      const dump = {};
      for (let i = 0; i < LS.length; i++) { const k = LS.key(i); if (k.startsWith('je.') && k !== 'je.settings') dump[k] = LS.getItem(k); }
      return dump;
    },
    importAll(dump) { Object.entries(dump).forEach(([k, v]) => { if (k.startsWith('je.')) LS.setItem(k, v); }); }
  };
  const meta = (rec) => ({ id: rec.id, type: rec.type, title: rec.title, updated: rec.updated });
  JE.recMeta = meta;

  JE.migrate = function (rec) {
    let v = rec.schema || 1;
    while (v < JE.schema) { if (JE.migrations[v]) rec = JE.migrations[v](rec); v++; }
    rec.schema = JE.schema;
    return rec;
  };

  /* ---------------- GitHub ---------------- */
  const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
  const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));

  JE.gh = {
    cfg() {
      const g = JE.settings.github;
      if (!g.owner || !g.repo || !g.token) throw new Error('GitHub is not configured. Open Settings and fill owner, repository and token.');
      return g;
    },
    async api(path, method, body) {
      const g = this.cfg();
      let url = `https://api.github.com/repos/${encodeURIComponent(g.owner)}/${encodeURIComponent(g.repo)}/contents/` + path.split('/').map(encodeURIComponent).join('/');
      if (!method || method === 'GET') url += '?ref=' + encodeURIComponent(g.branch || 'main');
      const res = await fetch(url, {
        method: method || 'GET',
        headers: { Authorization: 'Bearer ' + g.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        body: body ? JSON.stringify(body) : undefined
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('GitHub ' + res.status + ': ' + (await res.text()).slice(0, 220));
      return res.json();
    },
    path(p) { return JE.settings.github.folder.replace(/^\/+|\/+$/g, '') + '/' + p; },
    async putFile(path, text, message) {
      const g = this.cfg();
      const ex = await this.api(path);
      const body = { message: message || 'Update ' + path, content: b64(text), branch: g.branch || 'main' };
      if (ex && ex.sha) body.sha = ex.sha;
      return this.api(path, 'PUT', body);
    },
    async getFile(path) {
      const f = await this.api(path);
      if (!f) return null;
      if (!f.content && f.size) { // over 1 MB the contents API sends no body: ask for the raw file
        const g = this.cfg();
        const url = `https://api.github.com/repos/${encodeURIComponent(g.owner)}/${encodeURIComponent(g.repo)}/contents/` + path.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(g.branch || 'main');
        const res = await fetch(url, { headers: { Authorization: 'Bearer ' + g.token, Accept: 'application/vnd.github.raw+json' } });
        if (!res.ok) throw new Error('GitHub ' + res.status + ' while downloading ' + path);
        return { sha: f.sha, text: await res.text() };
      }
      return { sha: f.sha, text: unb64(f.content || '') };
    },
    async readIndex() {
      const f = await this.getFile(this.path('index.json'));
      return f ? JSON.parse(f.text) : [];
    },
    async saveRecord(rec) {
      const p = this.path(`${rec.type}/${rec.id}.json`);
      await this.putFile(p, JSON.stringify(rec, null, 2), `Save ${rec.type}: ${rec.title}`);
      const idx = (await this.readIndex()).filter((m) => m.id !== rec.id);
      idx.push({ ...meta(rec), path: p });
      await this.putFile(this.path('index.json'), JSON.stringify(idx, null, 2), 'Update index');
    },
    async loadRecord(m) {
      const f = await this.getFile(m.path || this.path(`${m.type}/${m.id}.json`));
      if (!f) throw new Error('File not found in repository.');
      return JE.migrate(JSON.parse(f.text));
    },
    async deleteRecord(m) {
      const g = this.cfg();
      const p = m.path || this.path(`${m.type}/${m.id}.json`);
      const ex = await this.api(p);
      if (ex) await this.api(p, 'DELETE', { message: 'Delete ' + m.title, sha: ex.sha, branch: g.branch || 'main' });
      const idx = (await this.readIndex()).filter((x) => x.id !== m.id);
      await this.putFile(this.path('index.json'), JSON.stringify(idx, null, 2), 'Update index');
    },
    async test() {
      const g = this.cfg();
      const res = await fetch(`https://api.github.com/repos/${g.owner}/${g.repo}`, { headers: { Authorization: 'Bearer ' + g.token, Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error('GitHub ' + res.status + ' – check owner/repo/token.');
      const j = await res.json();
      return `Connected to ${j.full_name} (${j.private ? 'private' : 'PUBLIC'} repository)`;
    }
  };
})();
