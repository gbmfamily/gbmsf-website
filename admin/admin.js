/* GBMSF Console: edit the website's content, preview it, and publish to GitHub. No installs needed. */
(function () {
  'use strict';
  var G = window.GBMSF, U = G.util, S = window.GBMSF_SCHEMAS;
  var CFG = Object.assign({}, window.GBMSF_CONSOLE_CONFIG || {});
  var LS = { get: function (k, d) { try { var v = localStorage.getItem('gbmsf.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem('gbmsf.' + k, JSON.stringify(v)); } catch (e) { toast('Your browser storage is full: publish soon so nothing is lost.', 'warn'); } }, del: function (k) { localStorage.removeItem('gbmsf.' + k); } };
  Object.assign(CFG, LS.get('repo', {}));

  var state = {
    token: LS.get('token', ''), demo: false,
    original: {},          // path -> text as on GitHub
    data: null,            // working copy
    media: {},             // repo path -> true (existing media files)
    pending: {},           // repo path -> { b64, dataUrl } new photos
    deleted: {},           // repo path -> true
    view: 'home', sub: null, sub2: null, headSha: null
  };

  /* ---------- tiny DOM helper ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat(Infinity).forEach(function (c) { if (c == null || c === false) return; el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
    return el;
  }
  var $app = document.getElementById('app');
  function toast(msg, kind) {
    var t = h('div', { class: 'toast toast--' + (kind || 'ok') }, msg);
    document.body.appendChild(t); setTimeout(function () { t.classList.add('out'); }, 3200); setTimeout(function () { t.remove(); }, 3800);
  }
  var icon = function (n) { return h('span', { class: 'ic', html: G.icons[n] || '' }); };

  /* ---------- GitHub ---------- */
  function api(method, path, body) {
    return fetch('https://api.github.com' + path, { method: method, headers: { Authorization: 'Bearer ' + state.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.message || ('GitHub said ' + r.status)); e.status = r.status; throw e; } return j; }); });
  }
  var repoPath = function () { return '/repos/' + CFG.owner + '/' + CFG.repo; };
  function b64ToUtf8(b64) { var bin = atob(b64.replace(/\n/g, '')); var bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); }

  function loadFromGitHub() {
    setBusy('Loading the website content from GitHub…');
    return api('GET', repoPath() + '/git/ref/heads/' + CFG.branch).catch(function (e) {
      if (e.status !== 409 && e.status !== 404) throw e;
      // Brand-new empty repository: make a first commit so there is something to build on.
      return api('PUT', repoPath() + '/contents/site-version.json', { message: 'Start GBMSF website', content: btoa(JSON.stringify({ version: '0.0.0', installed: [] }, null, 2) + '\n'), branch: CFG.branch })
        .then(function () { return api('GET', repoPath() + '/git/ref/heads/' + CFG.branch); });
    }).then(function (ref) {
      state.headSha = ref.object.sha;
      return api('GET', repoPath() + '/git/trees/' + ref.object.sha + '?recursive=1');
    }).then(function (tree) {
      state.tree = {};
      tree.tree.forEach(function (e) { if (e.type === 'blob') state.tree[e.path] = e.sha; });
      var want = tree.tree.filter(function (e) { return e.type === 'blob' && (/^content\/.*\.(json|md)$/.test(e.path) || e.path === 'site-version.json'); });
      state.media = {};
      tree.tree.forEach(function (e) { if (e.type === 'blob' && /^content\/media\//.test(e.path)) state.media[e.path] = true; });
      return Promise.all(want.map(function (e) { return api('GET', repoPath() + '/git/blobs/' + e.sha).then(function (b) { return [e.path, b64ToUtf8(b.content)]; }); }));
    }).then(function (pairs) {
      state.original = {}; pairs.forEach(function (p) { state.original[p[0]] = p[1]; });
      try { state.version = JSON.parse(state.original['site-version.json'] || '{}'); } catch (e) { state.version = {}; }
      delete state.original['site-version.json'];
      state.installed = !!state.original['content/settings.json'];
      state.data = parseAll(state.original); state.baseline = null;
      if (state.installed) restoreDraft(); else state.view = 'updates';
      if (state.installed && fixNames(state.data)) { state.nameFix = true; toast('Spelling fixed: UNILESHA. Press Publish to put it live.'); }
      if (state.installed && fixCampusNames(state.data)) { state.nameFix = true; toast('Chapter names and logos updated (e.g. GBMSF UNIOSUN Osogbo). Press Publish to put it live.'); }
      render();
    });
  }
  function parseAll(files) {
    var d = { settings: {}, about: {}, leadership: { coordinators: [], national: [] }, events: { events: [] }, chapters: {}, posts: {}, resources: {}, scan: { settings: {}, questions: {}, campuses: {} } };
    Object.keys(files).forEach(function (p) {
      var t = files[p], m;
      try {
        if (p === 'content/settings.json') d.settings = JSON.parse(t);
        else if (p === 'content/about.json') d.about = JSON.parse(t);
        else if (p === 'content/leadership.json') d.leadership = JSON.parse(t);
        else if (p === 'content/events.json') d.events = JSON.parse(t);
        else if ((m = p.match(/^content\/chapters\/(.+)\.json$/))) d.chapters[m[1]] = JSON.parse(t);
        else if ((m = p.match(/^content\/resources\/(.+)\.json$/))) d.resources[m[1]] = JSON.parse(t);
        else if (p === 'content/scan/scan.json') d.scan.settings = JSON.parse(t);
        else if ((m = p.match(/^content\/scan\/(questions|campuses)\/(.+)\.json$/))) d.scan[m[1]][m[2]] = JSON.parse(t);
        else if ((m = p.match(/^content\/posts\/(.+)\.md$/))) { var fm = U.parseFrontMatter(t); d.posts[m[1]] = Object.assign({}, fm.data, { body: fm.body.trim() }); }
      } catch (e) { toast('Could not read ' + p + ': ' + e.message, 'err'); }
    });
    Object.keys(d.chapters).forEach(function (k) { G.calendar.migrate(d.chapters[k]); });
    ((d.settings && d.settings.parentLinks) || []).forEach(function (l) { if (l && l.show == null) l.show = !/youth\./i.test(l.url || ''); });
    Object.keys(d.posts).forEach(function (k) { var q = d.posts[k]; if (!Array.isArray(q.authors) && (q.author || q.authorUnit)) q.authors = [{ name: q.author || '', role: q.authorUnit || '' }]; delete q.author; delete q.authorUnit; });
    return d;
  }
  /* Chapter-name spelling fixes (1.29.4): UNIILESHA → UNILESHA everywhere, incl. slugs. Old web addresses
     go into settings.redirects so links keep working. Runs on the live content; Publish saves it. */
  var NAME_FIXES = [[/uni{2}lesha/gi, function (w) { return w === w.toUpperCase() ? 'UNILESHA' : w.charAt(0) === 'U' ? 'Unilesha' : 'unilesha'; }]];
  function fixNames(d) {
    var n = 0, moved = [];
    var fix = function (v) { if (typeof v !== 'string' || /(^|\/)media\/|\.(jpe?g|png|webp|gif|svg|pdf|docx?)$/i.test(v)) return v; var o = v; NAME_FIXES.forEach(function (r) { v = v.replace(r[0], r[1]); }); if (v !== o) n++; return v; };
    var walk = function (o) { if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) o[i] = typeof o[i] === 'object' && o[i] ? walk(o[i]) : fix(o[i]); return o; } if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (k.charAt(0) !== '_' && k !== 'redirects') o[k] = typeof o[k] === 'object' && o[k] ? walk(o[k]) : fix(o[k]); }); return o; };
    var rekey = function (obj, pathOf) { Object.keys(obj || {}).forEach(function (k) { var k2 = fix(k); if (k2 !== k && !obj[k2]) { obj[k2] = obj[k]; delete obj[k]; if (pathOf) moved.push([pathOf(k), pathOf(k2)]); } }); };
    var evSlugs = ((d.events && d.events.events) || []).map(function (e) { return e && e.slug; });
    ['settings', 'about', 'leadership', 'events', 'chapters', 'posts', 'resources', 'scan'].forEach(function (k) { if (d[k]) walk(d[k]); });
    ((d.events && d.events.events) || []).forEach(function (e, i) { if (e && evSlugs[i] && e.slug !== evSlugs[i]) moved.push(['/events/' + evSlugs[i] + '/', '/events/' + e.slug + '/']); });
    rekey(d.chapters, function (s) { return '/' + s + '/'; });
    rekey(d.posts, function (s) { var p = d.posts[s] || d.posts[fix(s)]; return p && p.chapter && p.chapter !== 'national' ? null : '/blog/' + s + '/'; });
    rekey(d.resources, function (s) { return '/resources/' + s + '/'; });
    if (d.scan) { rekey(d.scan.campuses); rekey(d.scan.questions); }
    moved = moved.filter(function (m) { return m[0] && m[1]; });
    if (moved.length) {
      var list = Array.isArray(d.settings.redirects) ? d.settings.redirects : (d.settings.redirects = []);
      moved.forEach(function (m) { if (!list.some(function (r) { return r.from === m[0]; })) list.push({ from: m[0], to: m[1] }); });
    }
    return n + moved.length;
  }
  /* Campus chapter names (1.30.0, constitution 7.4.4): a chapter whose university has more than one campus is
     "GBMSF <short> <campus>". Updates the logo line ("UNIOSUN CHAPTER" → "UNIOSUN OSOGBO") and "GBMSF UNIOSUN"
     in that chapter's own text. Runs on the live content; Publish saves it. */
  function fixCampusNames(d) {
    var n = 0, ci = G.model.campusInfo(Object.keys(d.chapters || {}).map(function (k) { return Object.assign({ slug: k }, d.chapters[k]); }));
    Object.keys(d.chapters || {}).forEach(function (k) {
      var c = d.chapters[k], i = ci[k], campus = String(c.campus || '').trim();
      if (!i) return;
      /* 1.31.0: logo line drops CHAPTER / CELL ("LAUTECH CHAPTER" → "LAUTECH", "UNIOSUN OSOGBO") */
      var label = G.model.chapterLabel(c, i.uniShort, i.campus);
      if (label !== c.label) { c.label = label; n++; }
      if (!campus) return;
      var esc = function (x) { return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
      var re = new RegExp('GBMSF ' + esc(i.uniShort) + '(?! ' + esc(campus) + ')(?![A-Za-z0-9])( (Chapter|Cell)\\b)?', 'g');
      var walk = function (o) { Object.keys(o).forEach(function (key) { var v = o[key]; if (key === 'label' || key.charAt(0) === '_') return; if (typeof v === 'string') { var w = v.replace(re, 'GBMSF ' + i.uniShort + ' ' + campus); if (w !== v) { o[key] = w; n++; } } else if (v && typeof v === 'object') walk(v); }); };
      walk(c);
    });
    return n;
  }
  function serialize(d) {
    var out = {};
    var j = function (o) { return JSON.stringify(o, function (k, v) { return k.charAt(0) === '_' ? undefined : v; }, 2) + '\n'; };
    out['content/settings.json'] = j(d.settings);
    out['content/about.json'] = j(d.about);
    out['content/leadership.json'] = j(d.leadership);
    out['content/events.json'] = j(d.events);
    Object.keys(d.chapters).forEach(function (s) { out['content/chapters/' + s + '.json'] = j(d.chapters[s]); });
    Object.keys(d.resources || {}).forEach(function (s) { out['content/resources/' + s + '.json'] = j(d.resources[s]); });
    if (d.scan) { if (Object.keys(d.scan.settings || {}).length) out['content/scan/scan.json'] = j(d.scan.settings); ['questions', 'campuses'].forEach(function (k) { Object.keys(d.scan[k] || {}).forEach(function (s) { out['content/scan/' + k + '/' + s + '.json'] = j(d.scan[k][s]); }); }); }
    Object.keys(d.posts).forEach(function (s) {
      var p = d.posts[s], fm = {};
      // Every post field the console edits must be listed here, or it is lost on save.
      var writers = (Array.isArray(p.authors) ? p.authors : []).map(function (a) { var o = {}; if (a && a.name && String(a.name).trim()) o.name = String(a.name).trim(); if (a && a.role && String(a.role).trim()) o.role = String(a.role).trim(); return o; }).filter(function (a) { return a.name; });
      ['title', 'date', 'chapter', 'authors', 'summary', 'cover', 'tags', 'draft'].forEach(function (k) { var v = k === 'authors' ? writers : p[k]; if (v !== undefined && v !== '' && !(k === 'draft' && !v) && !((k === 'tags' || k === 'authors') && (!v || !v.length))) fm[k] = v; });
      out['content/posts/' + s + '.md'] = U.stringifyFrontMatter(fm, p.body);
    });
    return out;
  }
  function changes() {
    var now = serialize(state.data), list = [];
    if (!state.baseline) state.baseline = serialize(parseAll(state.original));
    Object.keys(now).forEach(function (p) { if (canon(p, now[p]) !== canon(p, state.baseline[p])) list.push({ path: p, kind: state.original[p] == null ? 'new' : 'edit', text: now[p] }); });
    Object.keys(state.original).forEach(function (p) { if (now[p] == null && /^content\/(chapters|posts|resources|scan\/questions|scan\/campuses)\//.test(p)) list.push({ path: p, kind: 'delete' }); });
    Object.keys(state.pending).forEach(function (p) { list.push({ path: p, kind: 'photo', b64: state.pending[p].b64 }); });
    return list;
  }
  /* A resource whose text changed gets today's date as "Last updated" (shown on the page and in the PDF). */
  function stampResources() {
    if (!state.baseline) state.baseline = serialize(parseAll(state.original));
    Object.keys(state.data.resources || {}).forEach(function (k) {
      var r = state.data.resources[k], was = state.baseline['content/resources/' + k + '.json'], old = {};
      try { old = was ? JSON.parse(was) : {}; } catch (e) { old = {}; }
      if ((r.body || '') !== (old.body || '') || (r.file || '') !== (old.file || '')) r.updated = today();
    });
  }
  function prune(v) {
    if (Array.isArray(v)) { var a = v.map(prune).filter(function (x) { return x !== undefined; }); return a.length ? a : undefined; }
    if (v && typeof v === 'object') { var o = {}, n = 0; Object.keys(v).sort().forEach(function (k) { if (k.charAt(0) === '_') return; var x = prune(v[k]); if (x !== undefined) { o[k] = x; n++; } }); return n ? o : undefined; }
    return v === '' || v === null || v === false ? undefined : v;
  }
  function canon(p, text) { if (text == null) return null; if (/\.json$/.test(p)) { try { return JSON.stringify(prune(JSON.parse(text)) || {}); } catch (e) { return text; } } return text; }
  function publish(message) {
    stampResources();
    var list = changes(); if (!list.length) { toast('Nothing to publish.'); return Promise.resolve(); }
    if (state.demo) { toast('This is the demo: connect to GitHub to publish.', 'warn'); return Promise.resolve(); }
    setBusy('Publishing ' + list.length + ' change' + (list.length > 1 ? 's' : '') + '…');
    var head;
    return api('GET', repoPath() + '/git/ref/heads/' + CFG.branch).then(function (ref) {
      head = ref.object.sha;
      return api('GET', repoPath() + '/git/commits/' + head);
    }).then(function (commit) {
      return Promise.all(list.map(function (c) {
        if (c.kind === 'delete') return Promise.resolve({ path: c.path, mode: '100644', type: 'blob', sha: null });
        var body = c.kind === 'photo' ? { content: c.b64, encoding: 'base64' } : { content: c.text, encoding: 'utf-8' };
        return api('POST', repoPath() + '/git/blobs', body).then(function (b) { return { path: c.path, mode: '100644', type: 'blob', sha: b.sha }; });
      })).then(function (entries) { return api('POST', repoPath() + '/git/trees', { base_tree: commit.tree.sha, tree: entries }); });
    }).then(function (tree) {
      return api('POST', repoPath() + '/git/commits', { message: message || 'Update website content', tree: tree.sha, parents: [head] });
    }).then(function (c) {
      return api('PATCH', repoPath() + '/git/refs/heads/' + CFG.branch, { sha: c.sha }).then(function () { return c; });
    }).then(function (c) {
      var now = serialize(state.data);
      state.original = {}; Object.keys(now).forEach(function (p) { state.original[p] = now[p]; }); state.baseline = null;
      Object.keys(state.pending).forEach(function (p) { state.media[p] = true; });
      state.pending = {}; state.headSha = c.sha; LS.del('draft');
      state.lastPublish = { at: new Date(), sha: c.sha };
      state.view = 'published'; render();
    }).catch(function (e) { render(); toast('Publishing failed: ' + e.message, 'err'); });
  }

  /* ---------- drafts (so a refresh never loses work) ---------- */
  var saveTimer;
  function markDirty() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { if (!state.demo) LS.set('draft', { base: state.headSha, data: state.data }); updateBadge(); }, 400);
    updateBadge();
  }
  function restoreDraft() {
    var d = LS.get('draft', null);
    if (d && d.data && !state.demo) { state.data = d.data; toast('Restored your unpublished changes.'); }
  }
  function updateBadge() {
    var n = changes().length, b = document.querySelector('[data-badge]');
    if (b) { b.textContent = n; b.hidden = !n; }
    var p = document.querySelector('[data-publish-btn]'); if (p) p.disabled = !n;
  }

  /* ---------- photos ---------- */
  function mediaUrl(v) {
    if (!v) return '';
    if (/^(https?:|data:)/.test(v)) return v;
    var repoP = 'content/' + v.replace(/^\/+/, '');
    if (state.pending[repoP]) return state.pending[repoP].dataUrl;
    if (state.demo) return new URL('../' + v, location.href).href;
    return 'https://raw.githubusercontent.com/' + CFG.owner + '/' + CFG.repo + '/' + CFG.branch + '/' + repoP;
  }
  /* Photos of people already on the site, so one upload can be reused across teams and offices */
  function normName(n) { return String(n || '').toLowerCase().replace(/^(pastor|pst\.?|dr\.?|rev\.?|mr\.?|mrs\.?|miss|bro\.?|sis\.?)\s+/g, '').replace(/[^a-z]+/g, ' ').trim(); }
  function peoplePhotos() {
    var out = [], d = state.data || {};
    var add = function (p, where) { if (p && p.photo && p.name) out.push({ name: p.name, photo: p.photo, where: where }); };
    ((d.leadership || {}).national || []).forEach(function (s) { (s.members || []).forEach(function (m) { add(m, (m.office || '') + ', National · ' + (s.session || '')); }); });
    ((d.leadership || {}).coordinators || []).forEach(function (c) { add(c, 'National Coordinator'); });
    Object.keys(d.chapters || {}).forEach(function (k) { var c = d.chapters[k]; (c.executives || []).forEach(function (s) { (s.members || []).forEach(function (m) { add(m, (m.office || '') + ', ' + (c.shortName || k) + ' · ' + (s.session || '')); }); }); });
    return out;
  }
  function choosePeoplePhoto(name) {
    return new Promise(function (res) {
      var want = normName(name), all = peoplePhotos(), seen = {};
      var list = all.filter(function (x) { if (seen[x.photo]) { seen[x.photo].where += '; ' + x.where; return false; } seen[x.photo] = x; return true; });
      list.sort(function (a, b) { return (normName(b.name) === want) - (normName(a.name) === want); });
      var close = function (v) { ov.remove(); res(v || null); };
      var q = h('input', { type: 'search', placeholder: 'Search by name', class: 'pick__q' });
      var grid = h('div', { class: 'pick__grid' });
      function draw() {
        var t = normName(q.value); grid.innerHTML = '';
        var shown = list.filter(function (x) { return !t || normName(x.name).indexOf(t) >= 0; });
        if (!shown.length) grid.appendChild(h('p', { class: 'muted' }, all.length ? 'No photo found for that name.' : 'No photos of people uploaded yet.'));
        shown.forEach(function (x) {
          grid.appendChild(h('button', { type: 'button', class: 'pick__item' + (want && normName(x.name) === want ? ' pick__item--match' : ''), onclick: function () { close(x.photo); } },
            h('img', { src: mediaUrl(x.photo), alt: '' }), h('b', null, x.name), h('small', null, x.where)));
        });
      }
      q.oninput = draw;
      var ov = h('div', { class: 'pick', onclick: function (e) { if (e.target === ov) close(); } },
        h('div', { class: 'pick__box' },
          h('div', { class: 'row' }, h('h2', { class: 'h3', style: { margin: 0, flex: 1 } }, 'Use a photo already on the site'), h('button', { type: 'button', class: 'btn-g', onclick: function () { close(); } }, 'Cancel')),
          h('p', { class: 'muted small' }, want ? 'Photos of "' + name + '" are shown first. Pick the one from the same academic session.' : 'Pick a photo to reuse.'),
          q, grid));
      document.body.appendChild(ov); draw();
    });
  }
  function pickPhoto(hint, ratio) {
    return new Promise(function (res) {
      var inp = h('input', { type: 'file', accept: 'image/*', style: 'position:fixed;left:-9999px' });
      document.body.appendChild(inp);
      inp.onchange = function () {
        var f = inp.files[0]; inp.remove(); if (!f) return res(null);
        var img = new Image(), rd = new FileReader();
        rd.onload = function () { img.src = rd.result; };
        img.onload = function () {
          var max = 1600, w = img.width, hh = img.height, s = Math.min(1, max / Math.max(w, hh));
          var c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(hh * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          var dataUrl = c.toDataURL('image/jpeg', 0.84);
          var name = U.slugify(hint || f.name.replace(/\.[^.]+$/, '')) || 'photo';
          var rel = 'media/' + new Date().getFullYear() + '/' + name + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
          state.pending['content/' + rel] = { b64: dataUrl.split(',')[1], dataUrl: dataUrl };
          if (c.width < 900) toast('That photo is quite small (' + c.width + 'px wide). A bigger one will look sharper.', 'warn');
          res(rel);
        };
        rd.readAsDataURL(f);
      };
      inp.click();
    });
  }

  /* ---------- form builder ---------- */
  function field(f, obj, ctx) {
    var v = obj[f.k];
    var set = function (val) { obj[f.k] = val; markDirty(); if (ctx && ctx.onChange) ctx.onChange(f.k, val); };
    var wrap = h('label', { class: 'field' + (f.half ? ' field--half' : '') + (f.t === 'bool' ? ' field--bool' : '') });
    var lab = h('span', { class: 'field__label' }, f.l, f.req ? h('b', { class: 'req' }, ' *') : null);
    var help = f.h ? h('span', { class: 'field__help' }, f.h) : null;
    var inp;
    switch (f.t) {
      case 'textarea': inp = h('textarea', { rows: 3, placeholder: f.ph || '', oninput: function (e) { set(e.target.value); } }); inp.value = v || ''; break;
      case 'markdown': return markdownField(f, obj, set, lab, help);
      case 'bool': inp = h('input', { type: 'checkbox', onchange: function (e) { set(e.target.checked); } }); inp.checked = !!v; return h('label', { class: 'field field--bool' }, inp, h('span', null, h('span', { class: 'field__label' }, f.l), help));
      case 'select': { var sopts = f.options.slice(); if (v && !sopts.some(function (o) { return o[0] === v; })) sopts.push([v, v]); inp = h('select', { onchange: function (e) { set(e.target.value); } }, sopts.map(function (o) { return h('option', { value: o[0] }, o[1]); })); inp.value = v || f.options[0][0]; break; }
      case 'university': {
        var ulist = universities(), ucur = v ? G.model.findUni(ulist, v) : (f.fill && obj.shortName ? G.model.findUni(ulist, obj.shortName) : null), ukey = function (u) { return f.store === 'name' ? u.name : u.short; };
        var uopts = function (cur) { var o = [['', '(not set)']].concat(ulist.map(function (u) { return [ukey(u), u.short + (u.name && u.name !== u.short ? ' · ' + u.name : '')]; })); if (cur && !G.model.findUni(ulist, cur)) o.push([cur, cur]); o.push(['__add', '+ Add a university…']); return o; };
        var fillOpts = function (sel, cur) { sel.innerHTML = ''; uopts(cur).forEach(function (o) { sel.appendChild(h('option', { value: o[0] }, o[1])); }); };
        var pick = function (u) { set(ukey(u)); if (f.fill) { if (!obj.shortName) obj.shortName = u.short; if (!obj.name) obj.name = u.name; if (!obj.state && u.state) obj.state = u.state; } };
        inp = h('select', { onchange: function (e) {
          var val = e.target.value;
          if (val === '__add') { var u = addUniversity(); if (u) { pick(u); ulist = universities(); fillOpts(e.target, ukey(u)); e.target.value = ukey(u); if (f.fill) render(); } else e.target.value = obj[f.k] || ''; return; }
          var u2 = G.model.findUni(ulist, val); if (u2) { pick(u2); if (f.fill) render(); } else set(val);
        } }, uopts(v).map(function (o) { return h('option', { value: o[0] }, o[1]); }));
        inp.value = ucur ? ukey(ucur) : (v || '');
        break;
      }
      case 'chapter': {
        var opts = (f.national ? [['national', 'GBMSF National']] : [['', '(none)']]).concat(Object.keys(state.data.chapters).map(function (s) { var c = state.data.chapters[s]; return [s, 'GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : '') ]; }));
        inp = h('select', { onchange: function (e) { set(e.target.value); } }, opts.map(function (o) { return h('option', { value: o[0] }, o[1]); })); inp.value = v || opts[0][0]; break;
      }
      case 'colour': {
        var sw = h('input', { type: 'color', class: 'swatch', oninput: function (e) { tx.value = e.target.value.toUpperCase(); set(tx.value); } });
        var tx = h('input', { type: 'text', placeholder: '#1B1464', maxlength: 7, oninput: function (e) { var val = e.target.value.trim(); set(val); if (/^#[0-9a-f]{6}$/i.test(val)) sw.value = val; } });
        tx.value = v || ''; sw.value = /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#1B1464';
        inp = h('span', { class: 'colour-in' }, sw, tx); break;
      }
      case 'date': inp = h('input', { type: 'date', onchange: function (e) { set(e.target.value); } }); inp.value = v || ''; break;
      case 'time': inp = h('input', { type: 'time', onchange: function (e) { set(e.target.value); } }); inp.value = v || ''; break;
      case 'number': inp = h('input', { type: 'number', step: 'any', oninput: function (e) { set(e.target.value === '' ? '' : +e.target.value); } }); inp.value = v == null ? '' : v; break;
      case 'tags': inp = h('input', { type: 'text', placeholder: f.ph || '', onchange: function (e) { set(e.target.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean)); } }); inp.value = (v || []).join(', '); break;
      case 'hymns': {
        var hprev = h('span', { class: 'hymn-prev' });
        var hshow = function (nums) { hymnTitles(nums, hprev); };
        inp = h('input', { type: 'text', inputmode: 'numeric', placeholder: f.ph || '', onchange: function (e) { var n = U.hymnNums(e.target.value); e.target.value = n.join(', '); if (n.length) set(n); else { delete obj[f.k]; markDirty(); if (ctx && ctx.onChange) ctx.onChange(f.k, n); } hshow(n); } });
        inp.value = U.hymnNums(v).join(', '); hshow(U.hymnNums(v));
        return h('label', { class: 'field' + (f.half ? ' field--half' : '') }, lab, inp, help, hprev);
      }
      case 'strings': return stringsField(f, obj, lab, help);
      case 'image': return imageField(f, obj, set, lab, help);
      case 'file': return fileField(f, obj, set, lab, help);
      case 'group': {
        obj[f.k] = obj[f.k] || {};
        return h('fieldset', { class: 'group' }, h('legend', null, f.l), help, h('div', { class: 'grid2' }, f.fields.map(function (g) { return field(g, obj[f.k], ctx); })));
      }
      case 'list': return listField(f, obj, ctx);
      case 'lockup': {
        /* Chapter logo: made from the short name (+ campus); the same logo goes on the site, social images and letterheads */
        var logoLabel = function (val) { return chapterLogoLabel(obj, val); };
        var prev = h('div', { class: 'lockup-prev', html: G.brand.chapterLockup(logoLabel(v), 'color') });
        var prevW = h('div', { class: 'lockup-prev lockup-prev--dark', html: G.brand.chapterLockup(logoLabel(v), 'reverse') });
        var dl = function (variant, kind) {
          return h('button', { type: 'button', class: 'btn-g', onclick: function () {
            var lbl = logoLabel(inp.value), svg = G.brand.chapterLockup(lbl, variant), name = 'GBMSF-' + lbl.replace(/\s+/g, '-') + '-logo' + (variant === 'reverse' ? '-white' : '');
            var save = function (blob, ext) { var a = h('a', { href: URL.createObjectURL(blob), download: name + ext }); document.body.appendChild(a); a.click(); a.remove(); };
            if (kind === 'svg') return save(new Blob([svg], { type: 'image/svg+xml' }), '.svg');
            var img = new Image(); img.onload = function () { var H = 600, cv = document.createElement('canvas'); cv.height = H; cv.width = Math.round(H * img.width / img.height); cv.getContext('2d').drawImage(img, 0, 0, cv.width, H); cv.toBlob(function (b) { save(b, '.png'); }, 'image/png'); };
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="2000" '));
          } }, (variant === 'reverse' ? 'White ' : '') + kind.toUpperCase());
        };
        inp = h('input', { type: 'text', placeholder: logoLabel(''), oninput: function (e) { var val = e.target.value.toUpperCase(); set(val); var l = logoLabel(val); prev.innerHTML = G.brand.chapterLockup(l, 'color'); prevW.innerHTML = G.brand.chapterLockup(l, 'reverse'); } }); inp.value = v || '';
        return h('div', { class: 'field' }, h('label', null, lab, inp), help, h('div', { class: 'grid2' }, prev, prevW), h('div', { class: 'row', style: { marginTop: '.5rem' } }, h('span', { class: 'muted small' }, 'Download:'), dl('color', 'svg'), dl('color', 'png'), dl('reverse', 'svg'), dl('reverse', 'png')));
      }
      case 'maplink': {
        inp = h('input', { type: 'url', placeholder: 'https://maps.app.goo.gl/… or https://www.google.com/maps/@7.51,4.52…', onchange: function (e) {
          var val = e.target.value.trim(); set(val);
          var c = U.coordsFromMapLink(val);
          if (c) { obj.lat = c.lat; obj.lng = c.lng; obj.approximate = false; markDirty(); toast('Map pin updated.'); render(); }
          else if (val) toast('Saved the link. Short links (maps.app.goo.gl) don\'t include the location: open the link, then copy the long address from the browser, or type the latitude and longitude below.', 'warn');
        } }); inp.value = v || ''; break;
      }
      default: inp = h('input', { type: f.t === 'url' ? 'url' : 'text', placeholder: f.ph || '', oninput: function (e) { set(e.target.value); } }); inp.value = v == null ? '' : v;
    }
    wrap.appendChild(lab); wrap.appendChild(inp); if (help) wrap.appendChild(help);
    return wrap;
  }
  /* Hymn titles beside the numbers, from hymns.gbmfamily.org (only to check the numbers; nothing is saved but the numbers). */
  var hymnIndexP = null;
  function hymnIndex() {
    if (hymnIndexP) return hymnIndexP;
    try { var c = JSON.parse(localStorage.getItem('gbm-hymns:console-index') || 'null'); if (c && Date.now() - c.t < 864e5) return (hymnIndexP = Promise.resolve(c.v)); } catch (e) { /* ignore */ }
    hymnIndexP = fetch('https://hymns.gbmfamily.org/api/index.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      var v = {}; (j.hymns || []).forEach(function (x) { v[x.number] = (x.title && (x.title.yo || x.title.en)) || ''; });
      try { localStorage.setItem('gbm-hymns:console-index', JSON.stringify({ t: Date.now(), v: v })); } catch (e) { /* full */ }
      return v;
    });
    hymnIndexP.catch(function () { hymnIndexP = null; });
    return hymnIndexP;
  }
  function hymnTitles(nums, el) {
    el.textContent = '';
    if (!nums.length) return;
    hymnIndex().then(function (ix) {
      el.textContent = '';
      nums.forEach(function (n) { el.appendChild(h('span', { class: 'hymn-prev__i' + (ix[n] ? '' : ' is-bad') }, n + (ix[n] ? ' · ' + ix[n] : ' · not in the hymn book'))); });
    }, function () { el.textContent = 'Couldn\u2019t check the titles (offline). The numbers are saved.'; });
  }
  function form(schema, obj, ctx) { return h('div', { class: 'form grid2' }, schema.map(function (f) { return field(f, obj, ctx); })); }
  /* A long form shown one tab at a time (sections come from GBMSF_SECTIONS). */
  function sectionsOf(name) {
    var secs = (window.GBMSF_SECTIONS || {})[name] || [], schema = S[name], used = {};
    secs.forEach(function (s) { s[1].forEach(function (k) { used[k] = 1; }); });
    var rest = schema.filter(function (f) { return !used[f.k]; }).map(function (f) { return f.k; });
    return rest.length ? secs.concat([['More', rest]]) : secs;
  }
  function sectionedForm(name, obj, ctx) {
    var secs = sectionsOf(name); state.secs = state.secs || {};
    var cur = secs.find(function (s) { return s[0] === state.secs[name]; }) || secs[0];
    var fields = S[name].filter(function (f) { return cur[1].indexOf(f.k) > -1; });
    var bar = h('div', { class: 'subnav', role: 'tablist' }, secs.map(function (s) {
      return h('button', { type: 'button', role: 'tab', class: s === cur ? 'is-on' : '', onclick: function () { state.secs[name] = s[0]; render(); var p = document.querySelector('.subnav'); if (p && p.getBoundingClientRect().top < 0) p.scrollIntoView(); } }, s[0]);
    }));
    var i = secs.indexOf(cur), next = secs[i + 1];
    return [bar, h('section', { class: 'panel' }, fields.length === 1 && /^(group|list)$/.test(fields[0].t) ? null : h('h2', { class: 'h3' }, cur[0]), form(fields, obj, ctx),
      next ? h('div', { class: 'row', style: 'margin-top:1rem' }, h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { state.secs[name] = next[0]; render(); document.querySelector('.subnav').scrollIntoView(); } }, 'Next: ' + next[0] + ' →')) : null)];
  }
  function openSection(name, label) { state.secs = state.secs || {}; state.secs[name] = label; }
  function stringsField(f, obj, lab, help) {
    obj[f.k] = obj[f.k] || [];
    var list = obj[f.k];
    var box = h('div', { class: 'strings' });
    function draw() {
      box.innerHTML = '';
      list.forEach(function (s, i) {
        var t = h('textarea', { rows: 2, oninput: function (e) { list[i] = e.target.value; markDirty(); } }); t.value = s;
        box.appendChild(h('div', { class: 'strings__row' }, t, h('button', { type: 'button', class: 'icon-btn', title: 'Remove', onclick: function () { list.splice(i, 1); markDirty(); draw(); } }, '✕')));
      });
      box.appendChild(h('button', { type: 'button', class: 'btn-s', onclick: function () { list.push(''); markDirty(); draw(); } }, '+ Add'));
    }
    draw();
    return h('div', { class: 'field' }, lab, help, box);
  }
  function imageField(f, obj, set, lab, help) {
    var shot = G.model.SHOTS[f.shot] || {};
    var box = h('div', { class: 'imgf' });
    function draw() {
      box.innerHTML = '';
      var v = obj[f.k];
      var thumb = v ? h('img', { src: mediaUrl(v), alt: '' }) : h('div', { class: 'imgf__ph' }, icon('camera'), h('small', null, shot.want || 'No photo yet'));
      box.appendChild(h('div', { class: 'imgf__thumb', style: { aspectRatio: String(f.ratio || 1.5) } }, thumb));
      box.appendChild(h('div', { class: 'imgf__actions' },
        h('button', { type: 'button', class: 'btn-s', onclick: function () { pickPhoto(obj.name || obj.title || f.k, f.ratio).then(function (rel) { if (rel) { set(rel); draw(); updateBadge(); } }); } }, v ? 'Change photo' : 'Upload photo'),
        /coordinator|executive|president/.test(f.shot || '') ? h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { choosePeoplePhoto(obj.name).then(function (rel) { if (rel) { set(rel); draw(); updateBadge(); } }); } }, 'Use a photo already on the site') : null,
        v ? h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { set(''); draw(); } }, 'Remove') : null,
        shot.size ? h('small', { class: 'muted' }, 'Best size: ' + shot.size) : null));
    }
    draw();
    return h('div', { class: 'field' }, lab, help, box);
  }
  function fileField(f, obj, set, lab, help) {
    var box = h('div', { class: 'filef' });
    function draw() {
      box.innerHTML = '';
      var v = obj[f.k];
      box.appendChild(h('div', { class: 'filef__name' }, icon('book'), v ? h('a', { href: mediaUrl(v), target: '_blank', rel: 'noopener' }, String(v).split('/').pop()) : h('span', { class: 'muted' }, 'No file yet')));
      box.appendChild(h('div', { class: 'imgf__actions' },
        h('button', { type: 'button', class: 'btn-s', onclick: function () { pickFile(obj.title || obj.edition || f.k).then(function (rel) { if (rel) { set(rel); draw(); updateBadge(); } }); } }, v ? 'Change file' : 'Upload file'),
        v ? h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { set(''); draw(); } }, 'Remove') : null));
    }
    draw();
    return h('div', { class: 'field' }, lab, help, box);
  }
  function b64OfBuffer(buf) { var b = new Uint8Array(buf), s = '', i; for (i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
  function pickFile(hint) {
    return new Promise(function (res) {
      var inp = h('input', { type: 'file', accept: '.pdf,.doc,.docx,application/pdf', style: 'position:fixed;left:-9999px' });
      document.body.appendChild(inp);
      inp.onchange = function () {
        var file = inp.files[0]; inp.remove(); if (!file) return res(null);
        if (file.size > 25 * 1024 * 1024) { toast('That file is over 25 MB. Please make it smaller first.', 'err'); return res(null); }
        var ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
        file.arrayBuffer().then(function (buf) {
          var rel = 'media/files/' + (U.slugify(hint) || 'file') + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
          var b64 = b64OfBuffer(buf);
          state.pending['content/' + rel] = { b64: b64, dataUrl: 'data:' + (file.type || 'application/octet-stream') + ';base64,' + b64 };
          res(rel);
        });
      };
      inp.click();
    });
  }
  /* ---------- Word (.docx) import: turns headings, bold, italics, lists and quotes into the console's text format ---------- */
  function unzipEntry(buf, name) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), i, eocd = -1;
    for (i = u8.length - 22; i >= 0 && i > u8.length - 70000; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return Promise.reject(new Error('This is not a Word (.docx) file.'));
    var n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true), dec = new TextDecoder();
    for (i = 0; i < n; i++) {
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      var nm = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      if (nm === name) {
        var start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u8.subarray(start, start + csize);
        if (method === 0) return Promise.resolve(dec.decode(data));
        if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('This browser cannot open Word files. Please use an up-to-date Chrome, Edge or Safari.'));
        return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      }
      p += 46 + nl + xl + cl;
    }
    return Promise.resolve(null);
  }
  function docxToMarkdown(buf) {
    return Promise.all([unzipEntry(buf, 'word/document.xml'), unzipEntry(buf, 'word/styles.xml')]).then(function (r) {
      if (!r[0]) throw new Error('Could not find the text inside this Word file.');
      var X = new DOMParser(), doc = X.parseFromString(r[0], 'application/xml'), W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      var names = {};
      if (r[1]) { var st = X.parseFromString(r[1], 'application/xml').getElementsByTagNameNS(W, 'style'); for (var i = 0; i < st.length; i++) { var nmEl = st[i].getElementsByTagNameNS(W, 'name')[0]; names[st[i].getAttributeNS(W, 'styleId')] = (nmEl ? nmEl.getAttributeNS(W, 'val') : '').toLowerCase(); } }
      var on = function (rp, tag) { var e = rp && rp.getElementsByTagNameNS(W, tag)[0]; if (!e) return false; var v = e.getAttributeNS(W, 'val'); return !(v === '0' || v === 'false' || v === 'none'); };
      var out = [], body = doc.getElementsByTagNameNS(W, 'body')[0], ps = body ? body.getElementsByTagNameNS(W, 'p') : [];
      for (var k = 0; k < ps.length; k++) {
        var pEl = ps[k], ppr = pEl.getElementsByTagNameNS(W, 'pPr')[0], sid = '';
        if (ppr) { var ps1 = ppr.getElementsByTagNameNS(W, 'pStyle')[0]; if (ps1) sid = ps1.getAttributeNS(W, 'val'); }
        var sname = names[sid] || sid.toLowerCase(), text = '', runs = pEl.getElementsByTagNameNS(W, 'r');
        for (var j = 0; j < runs.length; j++) {
          var rn = runs[j], rpr = rn.getElementsByTagNameNS(W, 'rPr')[0], t = '';
          for (var c = rn.firstChild; c; c = c.nextSibling) { if (c.localName === 't') t += c.textContent; else if (c.localName === 'tab') t += ' '; else if (c.localName === 'br') t += ' '; }
          if (!t) continue;
          var lead = t.match(/^\s*/)[0], trail = t.match(/\s*$/)[0], core = t.trim();
          if (core && on(rpr, 'b') && !/heading|title/.test(sname)) core = '**' + core + '**';
          if (core && on(rpr, 'i')) core = '*' + core + '*';
          text += lead + core + (core ? trail : '');
        }
        text = text.replace(/\*\*\*\*/g, '').replace(/\*\*\s*\*\*/g, ' ').replace(/\s+/g, ' ').trim();
        if (!text) continue;
        var plain = text.replace(/[*]/g, '');
        if (/^(title|heading 1|heading1)$/.test(sname)) out.push('# ' + plain);
        else if (/^(heading 2|heading2|subtitle)$/.test(sname)) out.push('## ' + plain);
        else if (/^heading ?[3-9]$/.test(sname)) out.push('### ' + plain);
        else if (/quote/.test(sname)) out.push('> ' + text);
        else if ((ppr && ppr.getElementsByTagNameNS(W, 'numPr')[0]) || /list/.test(sname)) out.push('- ' + text.replace(/^([-•●▪◦·]|\d+[.)])\s*/, ''));
        else out.push(text);
      }
      return out.join('\n\n').replace(/^(- .*)\n\n(?=- )/gm, '$1\n');
    });
  }
  function importWord(r) {
    return new Promise(function (res) {
      var inp = h('input', { type: 'file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', style: 'position:fixed;left:-9999px' });
      document.body.appendChild(inp);
      inp.onchange = function () {
        var file = inp.files[0]; inp.remove(); if (!file) return res(false);
        if (/\.doc$/i.test(file.name)) { toast('Please save it as .docx first (Word: File → Save As → Word Document).', 'warn'); return res(false); }
        file.arrayBuffer().then(docxToMarkdown).then(function (md) {
          if (String(r.body || '').trim() && !confirm('Replace the current text with the text from ' + file.name + '?')) return res(false);
          r.body = md; markDirty(); toast('Imported ' + file.name + '. Check the headings, then publish. Pictures are not imported: add them with the Photo button.'); res(true);
        }).catch(function (e) { toast(e.message || 'Could not read that file.', 'err'); res(false); });
      };
      inp.click();
    });
  }
  function newEdition(slug) {
    var r = state.data.resources[slug];
    var name = prompt('Name of the new edition (e.g. 2nd edition, 2027).\n\nThe current one is kept under "Earlier editions" so people can still download it.', ''); if (!name) return;
    var keep = function (file) { r.pastEditions = r.pastEditions || []; r.pastEditions.unshift({ edition: r.edition || 'Earlier edition', date: r.updated || '', file: file }); r.edition = name; r.updated = today(); markDirty(); render(); toast('New edition started. Make your changes, then publish.'); };
    if (!String(r.body || '').trim()) { if (r.file) { var old = r.file; r.file = ''; keep(old); toast('Now upload the file for ' + name + '.', 'warn'); } else { r.edition = name; markDirty(); render(); } return; }
    var url = String(state.data.settings.siteUrl || '').replace(/\/+$/, '') + '/resources/' + slug + '/' + slug + '.pdf';
    fetch(url, { cache: 'no-store' }).then(function (x) { if (!x.ok) throw new Error(); return x.arrayBuffer(); }).then(function (buf) {
      var rel = 'media/files/' + slug + '-' + (U.slugify(r.edition || 'earlier-edition')) + '-' + Math.random().toString(36).slice(2, 6) + '.pdf';
      var b64 = b64OfBuffer(buf); state.pending['content/' + rel] = { b64: b64, dataUrl: 'data:application/pdf;base64,' + b64 };
      keep(rel);
    }).catch(function () {
      if (confirm('Could not fetch the current PDF from the website (maybe it has never been published). Start the new edition without keeping a copy of the old one?')) { r.edition = name; r.updated = today(); markDirty(); render(); }
    });
  }
  function newResource() {
    var title = prompt('Title of the new resource (e.g. Workers\' Training Manual)'); if (!title) return;
    var slug = U.slugify(title); var n = 2; while (state.data.resources[slug]) slug = U.slugify(title) + '-' + n++;
    state.data.resources[slug] = { title: title, category: '', chapter: 'national', summary: '', edition: '', updated: today(), body: '', file: '', draft: true };
    markDirty(); go('resources', slug);
  }
  function resourcesView() {
    var rs = state.data.resources || (state.data.resources = {});
    if (state.sub && rs[state.sub]) {
      var r = rs[state.sub], slug = state.sub;
      var cats = h('datalist', { id: 'res-cats' }, ['Workers\' training', 'Discipleship', 'Bible study outlines', 'Prayer', 'Evangelism & missions'].concat(Object.keys(rs).map(function (k) { return rs[k].category; })).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).map(function (c) { return h('option', { value: c }); }));
      var formEl = form(S.resource, r);
      var catInput = formEl.querySelector && formEl.querySelectorAll('input[type=text]')[1]; if (catInput) catInput.setAttribute('list', 'res-cats');
      var colNames = Object.keys(rs).map(function (k) { return rs[k].collection; }).concat(((state.data.settings || {}).resourceCollections || []).map(function (c) { return c.name; })).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
      var cols = h('datalist', { id: 'res-cols' }, colNames.map(function (c) { return h('option', { value: c }); }));
      Array.prototype.forEach.call(formEl.querySelectorAll('input[type=text]'), function (inp) { if (inp.placeholder === 'Foundations of faith') inp.setAttribute('list', 'res-cols'); });
      return [head(r.title || 'Resource', 'Web address: /resources/' + slug + '/' + (String(r.body || '').trim() ? ' · The PDF is made automatically each time you publish.' : ''), [h('button', { class: 'btn-g', onclick: function () { go('resources'); } }, '← All resources'), h('button', { class: 'btn-g', onclick: function () { importWord(r).then(function (ok) { if (ok) render(); }); } }, 'Import from Word'), h('button', { class: 'btn-g', onclick: function () { newEdition(slug); } }, 'Start a new edition'), h('button', { class: 'btn-g', onclick: function () { preview(currentPreviewPath()); } }, 'Preview')]),
        r.draft ? h('div', { class: 'note' }, 'This is a draft, so it is not on the website yet. Untick "Draft" below when it is ready.') : null,
        cats, cols, h('section', { class: 'panel' }, formEl),
        h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Delete "' + r.title + '" from the website?')) { delete rs[slug]; markDirty(); go('resources'); } } }, 'Delete resource')];
    }
    var all = Object.keys(rs), sub = state.sub || '';
    var catsOf = function () { return all.map(function (k) { return rs[k].category; }).concat(((state.data.settings || {}).resourceCategories || []).map(function (c) { return c.name; })).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort(); };
    var colsOf = function () { return all.map(function (k) { return rs[k].collection; }).concat(((state.data.settings || {}).resourceCollections || []).map(function (c) { return c.name; })).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort(); };
    var top = [head('Resources', 'Manuals, discipleship guides and Bible study outlines. Write or import the text once: the website shows it as a page and makes a branded PDF to download.', [h('button', { class: 'btn-p', onclick: newResource }, '+ New resource')]),
      tabs([['', 'All resources'], ['groups', 'Categories & collections']], sub === 'groups' ? 'groups' : '', function (k) { go('resources', k); })];
    if (sub === 'groups') {
      var st = state.data.settings;
      return top.concat([h('section', { class: 'panel' }, h('p', { class: 'muted small', style: { marginTop: 0 } }, 'Categories group resources on the website (e.g. Discipleship, Workers\' training). Collections are smaller themed sets inside a category (e.g. "Foundations of faith"): each gets its own page.'), form(S.resourceGroups, st))]);
    }
    var rf = state.resFilter = state.resFilter || { q: '', cat: '', only: '', sel: {} };
    var listEl = h('div', { class: 'rows' }), bulk = h('div', { class: 'res-bulk' }), countEl = h('span', { class: 'muted small' });
    function match(k) { var r = rs[k], q = rf.q.toLowerCase(); if (rf.cat && r.category !== rf.cat) return false; if (rf.only === 'featured' && !r.featured) return false; if (rf.only === 'draft' && !r.draft) return false; return !q || [r.title, r.summary, r.category, r.collection, (r.tags || []).join(' ')].join(' ').toLowerCase().indexOf(q) > -1; }
    function selected() { return all.filter(function (k) { return rf.sel[k] && rs[k]; }); }
    function bulkSet(fn, msg) { var ks = selected(); ks.forEach(function (k) { fn(rs[k]); }); markDirty(); toast(msg.replace('N', ks.length)); draw(); }
    function draw() {
      var keys = all.filter(match).sort(function (a, b) { return String(rs[a].category || '').localeCompare(String(rs[b].category || '')) || String(rs[a].collection || '').localeCompare(String(rs[b].collection || '')) || String(rs[a].title).localeCompare(String(rs[b].title)); });
      listEl.innerHTML = '';
      keys.forEach(function (k) {
        var r = rs[k], cb = h('input', { type: 'checkbox', 'aria-label': 'Select ' + r.title, onchange: function (e) { rf.sel[k] = e.target.checked; drawBulk(); } }); cb.checked = !!rf.sel[k];
        listEl.appendChild(h('div', { class: 'res-row' }, cb, h('button', { class: 'rowitem', onclick: function () { go('resources', k); } },
          h('b', null, (r.featured ? '★ ' : '') + r.title),
          h('span', { class: 'muted' }, [(r.category || 'No category') + (r.collection ? ' › ' + r.collection : ''), r.edition, (r.tags || []).length ? (r.tags || []).join(', ') : '', r.chapter && r.chapter !== 'national' && state.data.chapters[r.chapter] ? 'GBMSF ' + state.data.chapters[r.chapter].shortName : 'National'].filter(Boolean).join(' · ')),
          r.draft ? h('span', { class: 'pill' }, 'Draft') : null)));
      });
      if (!keys.length) listEl.appendChild(h('div', { class: 'panel muted' }, all.length ? 'Nothing matches.' : 'No resources yet. Click "+ New resource" to add your first manual or study outline.'));
      countEl.textContent = keys.length + ' of ' + all.length;
      drawBulk();
    }
    function drawBulk() {
      var n = selected().length; bulk.innerHTML = '';
      if (!n) { bulk.style.display = 'none'; return; }
      bulk.style.display = '';
      bulk.appendChild(h('b', null, n + ' selected'));
      [['★ Feature', function () { bulkSet(function (r) { r.featured = true; }, 'Featured N resources.'); }],
        ['Unfeature', function () { bulkSet(function (r) { r.featured = false; }, 'N resources no longer featured.'); }],
        ['Set category…', function () { var v = prompt('Category for the selected resources (e.g. Discipleship):\n\nExisting: ' + catsOf().join(', ')); if (v != null && v.trim()) bulkSet(function (r) { r.category = v.trim(); }, 'Moved N resources.'); }],
        ['Set collection…', function () { var v = prompt('Collection for the selected resources (leave empty to take them out of a collection):\n\nExisting: ' + (colsOf().join(', ') || 'none yet')); if (v != null) bulkSet(function (r) { r.collection = v.trim(); if (!r.collection) delete r.collection; }, 'Updated N resources.'); }],
        ['Add topic…', function () { var v = prompt('Topic to add (e.g. Prayer):'); if (v && v.trim()) bulkSet(function (r) { r.tags = (r.tags || []).filter(function (t) { return t.toLowerCase() !== v.trim().toLowerCase(); }).concat([v.trim()]); }, 'Added the topic to N resources.'); }],
        ['Clear selection', function () { rf.sel = {}; draw(); }]].forEach(function (b) { bulk.appendChild(h('button', { class: 'btn-s', type: 'button', onclick: b[1] }, b[0])); });
    }
    var qIn = h('input', { type: 'search', placeholder: 'Search titles, topics, collections…', value: rf.q, oninput: function (e) { rf.q = e.target.value; draw(); } });
    var catSel = h('select', { onchange: function (e) { rf.cat = e.target.value; draw(); } }, [h('option', { value: '' }, 'All categories')].concat(catsOf().map(function (c) { return h('option', { value: c }, c); }))); catSel.value = rf.cat;
    var onlySel = h('select', { onchange: function (e) { rf.only = e.target.value; draw(); } }, h('option', { value: '' }, 'Everything'), h('option', { value: 'featured' }, 'Featured only'), h('option', { value: 'draft' }, 'Drafts only')); onlySel.value = rf.only;
    var allBox = h('input', { type: 'checkbox', 'aria-label': 'Select all shown', onchange: function (e) { all.filter(match).forEach(function (k) { rf.sel[k] = e.target.checked; }); draw(); } });
    draw();
    return top.concat([h('div', { class: 'res-filter' }, allBox, qIn, catSel, onlySel, countEl), bulk, listEl]);
  }
  function markdownField(f, obj, set, lab, help) {
    if (f.tall && window.GBMSF_EDITOR && !LS.get('rawEditor', false)) return visualField(f, obj, set, lab, help);
    return rawMarkdownField(f, obj, set, lab, help);
  }
  function visualField(f, obj, set, lab, help) {
    var prev = h('div', { class: 've-card__prev prose' });
    var meta = h('span', { class: 've-card__meta' });
    function refresh() {
      var md = obj[f.k] || '';
      prev.innerHTML = md.trim() ? U.markdown(md.slice(0, 2500), { media: mediaUrl }) : '<p style="color:#8a89a0">Nothing written yet.</p>';
      var words = U.stripHtml(U.markdown(md, {})).split(/\s+/).filter(Boolean).length;
      var secs = (md.match(/^# /gm) || []).length;
      meta.textContent = words.toLocaleString() + ' words' + (f.sections && secs ? ' · ' + secs + ' sections' : '');
    }
    function openEditor() {
      window.GBMSF_EDITOR.open({
        value: obj[f.k] || '', title: obj.title || '', kind: f.sections ? 'Resource' : 'Blog post', sections: !!f.sections,
        media: mediaUrl, pickPhoto: pickPhoto,
        preview: function () { preview(currentPreviewPath()); },
        onChange: function (md) { if (md !== (obj[f.k] || '')) set(md); },
        onClose: function () { refresh(); }
      });
    }
    refresh();
    return h('div', { class: 'field field--md' }, lab, help,
      h('div', { class: 've-card' }, prev,
        h('div', { class: 've-card__bar' },
          h('button', { type: 'button', class: 've-card__open', onclick: openEditor }, '✎ Open the editor'), meta,
          h('button', { type: 'button', class: 've-card__raw', title: 'For advanced users', onclick: function () { LS.set('rawEditor', true); render(); toast('Switched to the Markdown editor. Use "Visual editor" to switch back.'); } }, 'Use Markdown instead'))));
  }
  function rawMarkdownField(f, obj, set, lab, help) {
    var ta = h('textarea', { class: 'md' + (f.tall ? ' md--tall' : ''), rows: f.tall ? 18 : 6, oninput: function (e) { set(e.target.value); prev.innerHTML = U.markdown(e.target.value, { media: mediaUrl }); } });
    ta.value = obj[f.k] || '';
    var prev = h('div', { class: 'md-prev prose', html: U.markdown(ta.value, { media: mediaUrl }) });
    var wrapSel = function (a, b) { var s = ta.selectionStart, e = ta.selectionEnd, t = ta.value; ta.value = t.slice(0, s) + a + t.slice(s, e) + b + t.slice(e); ta.focus(); ta.selectionStart = s + a.length; ta.selectionEnd = e + a.length; set(ta.value); prev.innerHTML = U.markdown(ta.value, { media: mediaUrl }); };
    var line = function (p) { var s = ta.selectionStart, t = ta.value, ls = t.lastIndexOf('\n', s - 1) + 1; ta.value = t.slice(0, ls) + p + t.slice(ls); set(ta.value); prev.innerHTML = U.markdown(ta.value, { media: mediaUrl }); };
    var bar = h('div', { class: 'md-bar' },
      f.sections ? h('button', { type: 'button', onclick: function () { line('# '); }, title: 'New section (starts a new page in the PDF)' }, '§ Section') : null,
      h('button', { type: 'button', onclick: function () { line('## '); }, title: 'Heading' }, 'H'),
      h('button', { type: 'button', onclick: function () { wrapSel('**', '**'); }, title: 'Bold' }, h('b', null, 'B')),
      h('button', { type: 'button', onclick: function () { wrapSel('*', '*'); }, title: 'Italic' }, h('i', null, 'I')),
      h('button', { type: 'button', onclick: function () { line('- '); }, title: 'Bullet list' }, '• List'),
      h('button', { type: 'button', onclick: function () { line('> '); }, title: 'Quote / scripture' }, '❝ Quote'),
      h('button', { type: 'button', onclick: function () { var u = prompt('Paste the link address'); if (u) wrapSel('[', '](' + u + ')'); }, title: 'Link' }, '🔗 Link'),
      h('button', { type: 'button', onclick: function () { pickPhoto(obj.title || 'photo').then(function (rel) { if (rel) { wrapSel('\n![Photo description](' + rel + ')\n', ''); updateBadge(); } }); }, title: 'Photo' }, '📷 Photo'),
      h('button', { type: 'button', onclick: function () { var u = prompt('Paste a YouTube link'); if (u) wrapSel('\n' + u + '\n', ''); }, title: 'YouTube video' }, '▶ Video'),
      f.tall && window.GBMSF_EDITOR ? h('button', { type: 'button', onclick: function () { LS.set('rawEditor', false); render(); }, title: 'Back to the visual editor' }, '✎ Visual editor') : null);
    return h('div', { class: 'field field--md' }, lab, help, bar, h('div', { class: 'md-wrap' }, ta, prev));
  }
  function listField(f, obj, ctx) {
    obj[f.k] = obj[f.k] || [];
    var list = obj[f.k];
    var box = h('div', { class: 'list' });
    var open = obj['_open_' + f.k] = obj['_open_' + f.k] || {};
    function draw() {
      box.innerHTML = '';
      list.forEach(function (item, i) {
        var title = item[f.item] || '(untitled)';
        var sub = f.k === 'members' ? (item.name || 'Vacant: hidden on the site') : '';
        var det = h('details', { class: 'list__item', open: open[i] || null, ontoggle: function () { open[i] = det.open; } },
          h('summary', null, h('span', { class: 'list__title' }, title), sub ? h('span', { class: 'list__sub' + (item.name ? '' : ' is-empty') }, sub) : null,
            h('span', { class: 'list__tools' },
              h('button', { type: 'button', class: 'icon-btn', title: 'Move up', onclick: function (e) { e.preventDefault(); if (i > 0) { list.splice(i - 1, 0, list.splice(i, 1)[0]); markDirty(); draw(); } } }, '↑'),
              h('button', { type: 'button', class: 'icon-btn', title: 'Move down', onclick: function (e) { e.preventDefault(); if (i < list.length - 1) { list.splice(i + 1, 0, list.splice(i, 1)[0]); markDirty(); draw(); } } }, '↓'),
              h('button', { type: 'button', class: 'icon-btn icon-btn--danger', title: 'Remove', onclick: function (e) { e.preventDefault(); if (confirm('Remove "' + title + '"?')) { list.splice(i, 1); markDirty(); draw(); } } }, '✕'))),
          form(f.fields, item, { onChange: function () { var s = det.querySelector('.list__title'); if (s) s.textContent = item[f.item] || '(untitled)'; var sb = det.querySelector('.list__sub'); if (sb && f.k === 'members') { sb.textContent = item.name || 'Vacant: hidden on the site'; sb.classList.toggle('is-empty', !item.name); } } }));
        box.appendChild(det);
      });
      box.appendChild(h('button', { type: 'button', class: 'btn-s', onclick: function () { list.push({}); open[list.length - 1] = true; markDirty(); draw(); } }, (f.add || '+ Add ' + f.l.replace(/s$/, '').toLowerCase())));
    }
    draw();
    return h('div', { class: 'field field--list' }, h('span', { class: 'field__label' }, f.l), f.h ? h('span', { class: 'field__help' }, f.h) : null, box);
  }

  /* ---------- helpers for the content ---------- */
  var chapters = function () { return Object.keys(state.data.chapters).map(function (s) { return Object.assign({ _slug: s }, state.data.chapters[s]); }).sort(function (a, b) { return a.type === b.type ? (a.shortName + ' ' + (a.campus || '')).localeCompare(b.shortName + ' ' + (b.campus || '')) : a.type === 'campus' ? -1 : 1; }); };
  var today = function () { return U.lagosToday(); };
  function nextSundayAfter(date) { var d = U.parseDate(date || today()); d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); }
  function newSession(list) {
    var sorted = G.model.sortSessions(list);
    var last = sorted[0];
    var y = last ? U.sessionKey(last.session) + 1 : new Date().getFullYear();
    var name = prompt('New academic session', y + '/' + (y + 1)); if (!name) return;
    list.unshift({ session: name, current: false, startsOn: '', theme: '', groupPhoto: '', members: (last ? last.members : []).map(function (m) { return { group: m.group, office: m.office, name: '', photo: '', chapter: '', course: '', level: '' }; }).map(function (m) { Object.keys(m).forEach(function (k) { if (m[k] === undefined) delete m[k]; }); return m; }) });
    markDirty(); render(); toast('Added ' + name + ' as the incoming team. It stays hidden on the website: set "Takes office on" so it goes live by itself on that date, or tick "This is the current team" to show it now. The offices are copied from the last session.');
  }

  /* ---------- preview ---------- */
  function rawContent() {
    var d = state.data;
    return { settings: d.settings, about: d.about, leadership: d.leadership, events: d.events, chapters: Object.keys(d.chapters).map(function (s) { return Object.assign({ slug: s }, d.chapters[s]); }), resources: Object.keys(d.resources || {}).map(function (s) { return Object.assign({ slug: s }, d.resources[s]); }), scan: scanRaw(d), posts: Object.keys(d.posts).map(function (s) { var p = d.posts[s]; return { data: Object.assign({ slug: s }, p, { body: undefined }), body: p.body || '' }; }) };
  }
  function scanRaw(d) { var sc = d.scan || {}, list = function (k) { return Object.keys(sc[k] || {}).map(function (s) { return Object.assign({ slug: s }, sc[k][s]); }); }; return { settings: sc.settings || {}, questions: list('questions'), campuses: list('campuses') }; }
  /* The logo line for a chapter, as the site makes it: "UNIOSUN OSOGBO", "LAUTECH" */
  function chapterLogoLabel(c, label) {
    var list = Object.keys(state.data.chapters || {}).map(function (k) { return Object.assign({ slug: k }, state.data.chapters[k]); });
    var slug = c._slug || Object.keys(state.data.chapters || {}).filter(function (k) { return state.data.chapters[k] === c; })[0];
    var i = (slug && G.model.campusInfo(list)[slug]) || {};
    return G.model.chapterLabel(Object.assign({}, c, { label: label == null ? c.label : label }), i.uniShort || c.shortName, i.campus || String(c.campus || '').trim()) || 'GBMSF';
  }
  function chapterPath(slug) {
    var list = Object.keys(state.data.chapters || {}).map(function (k) { return Object.assign({ slug: k }, state.data.chapters[k]); });
    var ci = G.model.campusInfo(list)[slug];
    return ci ? ci.path : '/' + slug + '/';
  }
  function preview(path) {
    var link = document.querySelector('link[href*="tokens.css"]');
    var assetBase = link.href.replace(/\/css\/tokens\.css.*$/, '').replace(/\/assets$/, '');
    var res;
    try {
      res = G.buildSite(rawContent(), { pagesOnly: true, preview: true, assetBase: assetBase, inlineCss: G.pages.brandCss(), mediaResolver: function (src) { return mediaUrl(src); },
        previewScript: '<script>document.addEventListener("click",function(e){var a=e.target.closest("a");if(!a)return;var h=a.getAttribute("href")||"";if(a.target==="_blank"||h.charAt(0)==="#"||/^(mailto|tel|https?):/.test(h))return;e.preventDefault();parent.postMessage({gbmsfNav:h},"*");});<\/script>' });
    } catch (e) { toast('Preview failed: ' + e.message, 'err'); return; }
    var base = res.model.basePath;
    var key = (path || '/').replace(base, '') || '/';
    var file = key === '/' ? 'index.html' : key.replace(/^\//, '').replace(/\/?$/, '/') + 'index.html';
    var html = res.files[file] || res.files['404.html'];
    var modal = document.querySelector('.pv') || buildPreviewModal();
    modal.querySelector('iframe').srcdoc = html;
    modal.querySelector('.pv__url').textContent = res.model.settings.siteUrl + key;
    modal.hidden = false;
  }
  function buildPreviewModal() {
    var frame = h('iframe', { title: 'Preview' });
    var m = h('div', { class: 'pv', hidden: true },
      h('div', { class: 'pv__bar' }, h('b', null, 'Preview'), h('span', { class: 'pv__url' }),
        h('div', { class: 'seg' }, h('button', { type: 'button', class: 'is-on', onclick: function (e) { m.classList.remove('pv--phone'); e.target.classList.add('is-on'); e.target.nextSibling.classList.remove('is-on'); } }, 'Computer'), h('button', { type: 'button', onclick: function (e) { m.classList.add('pv--phone'); e.target.classList.add('is-on'); e.target.previousSibling.classList.remove('is-on'); } }, 'Phone')),
        h('button', { type: 'button', class: 'btn-s', onclick: function () { m.hidden = true; } }, 'Close preview')),
      h('div', { class: 'pv__stage' }, frame));
    document.body.appendChild(m);
    window.addEventListener('message', function (e) { if (e.data && e.data.gbmsfNav) preview(e.data.gbmsfNav); });
    return m;
  }

  /* ---------- update system ---------- */
  function bytesOf(f) {
    if (f.encoding === 'base64') { var bin = atob(f.content); var u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
    return new TextEncoder().encode(f.content);
  }
  function blobSha(bytes) {
    var head = new TextEncoder().encode('blob ' + bytes.length + '\0');
    var all = new Uint8Array(head.length + bytes.length); all.set(head); all.set(bytes, head.length);
    return crypto.subtle.digest('SHA-1', all).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  }
  function cmpVer(a, b) { a = String(a || '0').split('.').map(Number); b = String(b || '0').split('.').map(Number); for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); } return 0; }
  function download(name, text) { var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.appendChild(a); a.click(); a.remove(); }
  function downloadBackup() {
    var files = serialize(state.data);
    download('gbmsf-content-backup-' + today() + '.json', JSON.stringify({ format: 'gbmsf-backup', created: new Date().toISOString(), version: (state.version || {}).version || '', files: files, media: Object.keys(state.media || {}) }, null, 1));
    toast('Backup downloaded. You can send this file when you want changes made to the content.');
  }
  function readUpdateFile() {
    var inp = h('input', { type: 'file', accept: '.gbmsf,.json,application/json', style: 'position:fixed;left:-9999px' });
    document.body.appendChild(inp);
    inp.onchange = function () {
      var f = inp.files[0]; inp.remove(); if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var pkg; try { pkg = JSON.parse(rd.result); } catch (e) { toast('That file is not a GBMSF update file.', 'err'); return; }
        if (!pkg || pkg.format !== 'gbmsf-update' || !pkg.files) { toast('That file is not a GBMSF update file.', 'err'); return; }
        analyseUpdate(pkg);
      };
      rd.readAsText(f);
    };
    inp.click();
  }
  function analyseUpdate(pkg) {
    setBusy('Checking the update…');
    var paths = Object.keys(pkg.files);
    Promise.all(paths.map(function (p) {
      var f = pkg.files[p];
      return blobSha(bytesOf(f)).then(function (sha) {
        var cur = state.tree[p];
        var st = cur === undefined ? 'new' : cur === sha ? 'same' : (f.base && cur !== f.base ? 'conflict' : 'update');
        return { path: p, status: st, pick: st === 'new' || st === 'update' };
      });
    })).then(function (rows) {
      (pkg['delete'] || []).forEach(function (p) { if (state.tree[p]) rows.push({ path: p, status: 'delete', pick: true }); });
      state.update = { pkg: pkg, rows: rows };
      state.view = 'updates'; render();
    }).catch(function (e) { render(); toast('Could not read the update: ' + e.message, 'err'); });
  }
  function installUpdate() {
    var u = state.update; if (!u) return;
    var pick = u.rows.filter(function (r) { return r.pick; });
    var ver = Object.assign({ version: '0.0.0', installed: [] }, state.version || {});
    if (cmpVer(u.pkg.version, ver.version) > 0) ver.version = u.pkg.version;
    ver.installed = (ver.installed || []).concat([{ version: u.pkg.version, title: u.pkg.title, installedAt: new Date().toISOString(), files: pick.length }]);
    setBusy('Installing "' + (u.pkg.title || 'update') + '" (' + pick.length + ' files)…');
    var head;
    api('GET', repoPath() + '/git/ref/heads/' + CFG.branch).then(function (ref) {
      head = ref.object.sha; return api('GET', repoPath() + '/git/commits/' + head);
    }).then(function (commit) {
      var jobs = pick.map(function (r) {
        if (r.status === 'delete') return Promise.resolve({ path: r.path, mode: '100644', type: 'blob', sha: null });
        var f = u.pkg.files[r.path];
        return api('POST', repoPath() + '/git/blobs', { content: f.content, encoding: f.encoding === 'base64' ? 'base64' : 'utf-8' }).then(function (b) { return { path: r.path, mode: f.mode || '100644', type: 'blob', sha: b.sha }; });
      });
      jobs.push(api('POST', repoPath() + '/git/blobs', { content: JSON.stringify(ver, null, 2) + '\n', encoding: 'utf-8' }).then(function (b) { return { path: 'site-version.json', mode: '100644', type: 'blob', sha: b.sha }; }));
      return Promise.all(jobs).then(function (entries) { return api('POST', repoPath() + '/git/trees', { base_tree: commit.tree.sha, tree: entries }); });
    }).then(function (tree) {
      return api('POST', repoPath() + '/git/commits', { message: 'Install update ' + u.pkg.version + ': ' + (u.pkg.title || ''), tree: tree.sha, parents: [head] });
    }).then(function (c) { return api('PATCH', repoPath() + '/git/refs/heads/' + CFG.branch, { sha: c.sha }); })
      .then(function () { state.update = null; LS.del('draft'); return loadFromGitHub(); })
      .then(function () { state.view = 'published'; state.justInstalled = u.pkg; render(); })
      .catch(function (e) {
        render();
        toast(/workflow/i.test(e.message) ? 'GitHub refused to change the build settings file. Edit your access key and set "Workflows" to "Read and write", then try again.' : 'Install failed: ' + e.message, 'err');
      });
  }
  function updatesView() {
    var v = state.version || {};
    var pending = state.installed ? changes().length : 0;
    var u = state.update;
    var out = [head(state.installed ? 'Website updates' : 'Install the website', state.installed ? 'Installed version: ' + (v.version || 'unknown') + '. When we agree on changes, you\'ll get an update file (.gbmsf). Open it here and press Install.' : 'This repository is empty. Choose the install file (gbmsf-website-install-….gbmsf) to put the whole website in it.')];
    if (pending) out.push(h('div', { class: 'alert' }, 'You have ' + pending + ' unpublished change' + (pending > 1 ? 's' : '') + '. Publish or discard them before installing an update.', ' ', h('button', { class: 'btn-s', onclick: function () { go('publish'); } }, 'Go to Publish')));
    if (!u) {
      out.push(h('section', { class: 'panel' }, h('div', { class: 'row' },
        h('button', { class: 'btn-p', disabled: !!pending || state.demo, onclick: readUpdateFile }, state.installed ? 'Open an update file…' : 'Choose the install file…'),
        state.installed ? h('button', { class: 'btn-g', onclick: downloadBackup }, 'Download a copy of the content') : null),
        h('p', { class: 'muted small' }, 'Update files only change what they list, and you see every file before anything happens. Your own content edits are never overwritten without asking.')));
      if ((v.installed || []).length) out.push(h('section', { class: 'panel' }, h('h2', { class: 'h3' }, 'Installed updates'), h('ul', { class: 'changes' }, v.installed.slice().reverse().map(function (i) { return h('li', null, h('span', { class: 'pill' }, i.version), ' ', i.title || '', h('span', { class: 'muted small' }, ' · ' + String(i.installedAt || '').slice(0, 10))); }))));
      return out;
    }
    var p = u.pkg;
    var older = state.installed && !p.full && cmpVer(p.version, v.version) <= 0;
    var needs = p.requires && state.installed && cmpVer(v.version, p.requires) < 0;
    var label = { new: ['New', 'pill--g'], update: ['Update', ''], same: ['Already up to date', ''], conflict: ['You changed this since', 'pill--r'], delete: ['Remove', 'pill--r'] };
    out.push(h('section', { class: 'panel' },
      h('h2', { class: 'h3' }, (p.title || 'Update'), h('span', { class: 'pill pill--y' }, 'v' + p.version)),
      p.created ? h('p', { class: 'muted small' }, 'Made ' + String(p.created).slice(0, 10)) : null,
      p.notes ? h('div', { class: 'prose', html: U.markdown(p.notes) }) : null,
      older ? h('div', { class: 'alert' }, 'This update (v' + p.version + ') is not newer than what is installed (v' + v.version + '). You may already have it.') : null,
      needs ? h('div', { class: 'alert' }, 'This update needs version ' + p.requires + ' or later first. Install the earlier update files before this one.') : null,
      u.rows.some(function (r) { return r.status === 'conflict'; }) ? h('div', { class: 'alert' }, 'Some files were edited in the console after this update was made. They are unticked so your edits are kept. Tick them only if you want the update\'s version instead.') : null,
      h('ul', { class: 'changes' }, u.rows.map(function (r) {
        var cb = h('input', { type: 'checkbox', disabled: r.status === 'same' || null, onchange: function (e) { r.pick = e.target.checked; } }); cb.checked = r.pick;
        return h('li', null, h('label', { class: 'row' }, cb, h('span', { class: 'pill ' + label[r.status][1] }, label[r.status][0]), h('code', null, r.path)));
      })),
      h('div', { class: 'row' }, h('button', { class: 'btn-p', disabled: !!pending || !!needs, onclick: function () { if (!u.rows.some(function (r) { return r.pick; })) { toast('Nothing selected: everything is already up to date.'); return; } installUpdate(); } }, state.installed ? 'Install update' : 'Install the website'), h('button', { class: 'btn-g', onclick: function () { state.update = null; render(); } }, 'Cancel'))));
    return out;
  }

  /* ---------- screens ---------- */
  function setBusy(msg) { $app.innerHTML = ''; $app.appendChild(h('div', { class: 'boot' }, h('div', { class: 'spinner' }), msg)); }
  function go(view, sub, sub2) { state.view = view; state.sub = sub == null || sub === '' ? null : sub; state.sub2 = sub2 == null || sub2 === '' ? null : sub2; state.menu = false; render(); window.scrollTo(0, 0); }

  function connectScreen(err) {
    var tok = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off' });
    var owner = h('input', { type: 'text', value: CFG.owner }), repo = h('input', { type: 'text', value: CFG.repo }), branch = h('input', { type: 'text', value: CFG.branch });
    var tokenUrl = 'https://github.com/settings/personal-access-tokens/new';
    $app.innerHTML = '';
    $app.appendChild(h('div', { class: 'connect' },
      h('div', { class: 'connect__card' },
        h('div', { class: 'connect__logo', html: G.brand.horizontal('color') }),
        h('h1', null, 'GBMSF Console'),
        h('p', { class: 'muted' }, 'Edit the website, preview it, and publish. First time on this computer? Connect it to GitHub once (about 2 minutes).'),
        err ? h('div', { class: 'alert' }, err) : null,
        h('ol', { class: 'steps' },
          h('li', null, 'Sign in to GitHub with the account that manages the website, then ', h('a', { href: tokenUrl, target: '_blank', rel: 'noopener' }, 'open this page to create an access key'), '.'),
          h('li', null, 'Name it "GBMSF Console", set Expiration to 1 year, set Resource owner to ', h('b', null, CFG.owner), ', choose "Only select repositories" and pick ', h('b', null, CFG.repo), '.'),
          h('li', null, 'Under Repository permissions, set ', h('b', null, 'Contents'), ' and ', h('b', null, 'Workflows'), ' to ', h('b', null, 'Read and write'), '. Click Generate token and copy it.'),
          h('li', null, 'Paste it below. It stays only in this browser on this computer.')),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Access key (token)'), tok),
        h('details', { class: 'adv' }, h('summary', null, 'Repository settings'), h('div', { class: 'grid2' }, h('label', { class: 'field field--half' }, h('span', { class: 'field__label' }, 'Owner'), owner), h('label', { class: 'field field--half' }, h('span', { class: 'field__label' }, 'Repository'), repo), h('label', { class: 'field field--half' }, h('span', { class: 'field__label' }, 'Branch'), branch))),
        h('div', { class: 'row' },
          h('button', { class: 'btn-p', onclick: function () {
            state.token = tok.value.trim(); CFG.owner = owner.value.trim(); CFG.repo = repo.value.trim(); CFG.branch = branch.value.trim() || 'main';
            if (!state.token) { toast('Paste your access key first.', 'warn'); return; }
            setBusy('Checking your access…');
            api('GET', repoPath()).then(function (r) {
              if (r.permissions && !r.permissions.push) throw new Error('This key can read but not save. Set Contents to "Read and write".');
              LS.set('token', state.token); LS.set('repo', { owner: CFG.owner, repo: CFG.repo, branch: CFG.branch });
              return loadFromGitHub();
            }).catch(function (e) { state.token = ''; connectScreen(e.status === 401 ? 'That access key was not accepted. Copy it again and paste it.' : e.status === 404 ? 'Can\'t find ' + CFG.owner + '/' + CFG.repo + ' with this key. Check the repository was selected when creating the key.' : e.message); });
          } }, 'Connect'),
          window.GBMSF_SNAPSHOT ? h('button', { class: 'btn-g', onclick: function () { state.demo = true; state.installed = true; state.tree = {}; state.original = Object.assign({}, window.GBMSF_SNAPSHOT); state.data = parseAll(state.original); render(); } }, 'Look around first (demo)') : null))));
  }

  var NAV = [
    [null, [['home', 'Home', 'flame']]],
    ['Every week', [['calendar', 'Calendar', 'calendar'], ['blog', 'Blog', 'book']]],
    ['People', [['people', 'Leaders & executives', 'users']]],
    ['Fellowships', [['chapters', 'Chapters', 'pin'], ['universities', 'Universities', 'school']]],
    ['Library', [['resources', 'Resources', 'doc'], ['letters', 'Letterheads', 'mail']]],
    ['Outreach', [['scan', 'Scan & Discover', 'qr']]],
    ['Website', [['analytics', 'Analytics', 'chart'], ['site', 'Site & beliefs', 'link'], ['photos', 'Photo checklist', 'camera'], ['updates', 'Updates', 'download']]]
  ];
  /* ---------- Find anything: chapters, people, posts, events, resources, settings ---------- */
  function searchIndex() {
    var out = [], d = state.data, add = function (label, hint, fn, ic) { if (label) out.push({ label: String(label), hint: hint || '', go: fn, ic: ic || 'search' }); };
    NAV.forEach(function (g) { g[1].forEach(function (n) { add(n[1], 'Page', function () { go(n[0]); }, n[2] === 'flame' ? 'pin' : n[2]); }); });
    chapters().forEach(function (c) {
      var nm = c.shortName + (c.campus ? ' ' + c.campus : ''), slug = c._slug;
      add('GBMSF ' + nm, (c.name || '') + ' · chapter details', function () { go('chapters', slug); }, 'pin');
      add(nm + ' calendar', 'Semester, breaks, services, programmes', function () { go('calendar', slug); }, 'calendar');
      add(nm + ' executives', 'Teams by academic session', function () { go('people', slug); }, 'users');
      (sectionsOf('chapter')).forEach(function (sec) { add(nm + ': ' + sec[0], 'Chapter details', function () { openSection('chapter', sec[0]); go('chapters', slug); }, 'pin'); });
      (c.advisers || []).forEach(function (a) { add(a.name, ({ grand: 'Grand Patron', staff: 'Staff Adviser' }[a.role] || 'Patron') + ' · ' + nm, function () { openSection('chapter', 'Patrons & advisers'); go('chapters', slug); }, 'user'); });
      (c.executives || []).forEach(function (se) { (se.people || []).forEach(function (p) { add(p.name, (p.office || 'Executive') + ' · ' + nm + ' ' + (se.session || ''), function () { go('people', slug); }, 'user'); }); });
    });
    var L = d.leadership || {};
    (L.national || []).forEach(function (se) { (se.people || []).forEach(function (p) { add(p.name, (p.office || 'Executive') + ' · National ' + (se.session || ''), function () { go('people', 'national'); }, 'user'); }); });
    (L.coordinators || []).forEach(function (p) { add((p.title ? p.title + ' ' : '') + p.name, 'National Coordinator', function () { go('people', 'coordinators'); }, 'user'); });
    if (L.grandPatron && L.grandPatron.name) add((L.grandPatron.title ? L.grandPatron.title + ' ' : '') + L.grandPatron.name, 'National Grand Patron', function () { go('people', 'coordinators'); }, 'user');
    add('National Grand Patron', 'Leaders & executives', function () { go('people', 'coordinators'); }, 'user');
    Object.keys(d.posts || {}).forEach(function (k) { var p = d.posts[k]; add(p.title || k, 'Blog post' + (p.date ? ' · ' + p.date : ''), function () { go('blog', k); }, 'book'); });
    ((d.events && d.events.events) || []).forEach(function (e, i) { add(e.title, (e.chapter && e.chapter !== 'national' ? 'Programme' : 'National programme') + (e.date ? ' · ' + e.date : ''), function () { go('events', i); }, 'ticket'); });
    Object.keys(d.resources || {}).forEach(function (k) { var r = d.resources[k]; add(r.title || k, 'Resource' + (r.category ? ' · ' + r.category : ''), function () { go('resources', k); }, 'doc'); });
    var sd = d.scan || {}; Object.keys(sd.questions || {}).forEach(function (k) { var q = sd.questions[k]; add(q.line || k, 'Scan & Discover · ' + (q.kind === 'gospel' ? 'gospel page' : 'question'), function () { go('scan', 'q:' + k); }, 'qr'); });
    Object.keys(sd.campuses || {}).forEach(function (k) { var c = sd.campuses[k]; add((c.short || k) + ' campus theme', 'Scan & Discover · ' + (c.name || ''), function () { go('scan', 'c:' + k); }, 'qr'); });
    ['Posters', 'Statistics', 'Gospel path', 'Setup', 'WhatsApp numbers'].forEach(function (t) { add('Scan & Discover ' + t, 'Outreach', function () { go('scan', t === 'WhatsApp numbers' ? 'setup' : t.toLowerCase().split(' ')[0]); }, 'qr'); });
    ((d.settings && d.settings.universities) || []).forEach(function (u) { add(u.short + (u.name ? ' · ' + u.name : ''), 'University', function () { go('universities'); }, 'school'); });
    [['settings', 'Site settings'], ['about', 'About & Articles of Faith']].forEach(function (pair) {
      sectionsOf(pair[0]).forEach(function (sec) {
        add(sec[0], pair[1], function () { openSection(pair[0], sec[0]); go('site', pair[0]); }, 'link');
        S[pair[0]].filter(function (f) { return sec[1].indexOf(f.k) > -1; }).forEach(function (f) { add(f.l, pair[1] + ' › ' + sec[0], function () { openSection(pair[0], sec[0]); go('site', pair[0]); }, 'link'); });
      });
    });
    ((d.about && d.about.beliefs) || []).forEach(function (b) { add(b.title, 'Article of Faith', function () { openSection('about', 'Articles of Faith'); go('site', 'about'); }, 'book'); });
    return out;
  }
  function searchBox() {
    var input = h('input', { type: 'search', class: 'find__input', placeholder: 'Find anything…', 'aria-label': 'Find anything in the console', autocomplete: 'off' });
    var list = h('div', { class: 'find__list', hidden: true }), idx = null, hits = [], at = 0;
    function draw() {
      var q = input.value.trim().toLowerCase();
      if (!q) { list.hidden = true; return; }
      idx = idx || searchIndex();
      var words = q.split(/\s+/);
      hits = idx.filter(function (x) { var t = (x.label + ' ' + x.hint).toLowerCase(); return words.every(function (w) { return t.indexOf(w) > -1; }); })
        .sort(function (a, b) { return (a.label.toLowerCase().indexOf(q) === 0 ? 0 : 1) - (b.label.toLowerCase().indexOf(q) === 0 ? 0 : 1); }).slice(0, 12);
      at = Math.min(at, Math.max(0, hits.length - 1));
      list.innerHTML = '';
      if (!hits.length) list.appendChild(h('div', { class: 'find__none' }, 'Nothing found for "' + input.value.trim() + '"'));
      hits.forEach(function (x, i) { list.appendChild(h('button', { type: 'button', class: 'find__hit' + (i === at ? ' is-on' : ''), onmousedown: function (e) { e.preventDefault(); x.go(); } }, h('span', { class: 'ic', html: G.icons[x.ic] || G.icons.search }), h('span', null, h('b', null, x.label), h('small', null, x.hint)))); });
      var r = input.getBoundingClientRect(); list.style.top = (r.bottom + 6) + 'px'; list.style.left = r.left + 'px';
      list.hidden = false;
    }
    input.addEventListener('input', function () { at = 0; draw(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { at = Math.min(at + 1, hits.length - 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { at = Math.max(at - 1, 0); draw(); e.preventDefault(); }
      else if (e.key === 'Enter' && hits[at]) { hits[at].go(); }
      else if (e.key === 'Escape') { input.value = ''; draw(); input.blur(); }
    });
    input.addEventListener('blur', function () { setTimeout(function () { list.hidden = true; }, 150); });
    input.addEventListener('focus', function () { idx = null; if (input.value) draw(); });
    return h('div', { class: 'find' }, h('span', { class: 'find__ic', html: G.icons.search }), input, h('kbd', { class: 'find__kbd' }, '/'), list);
  }
  document.addEventListener('keydown', function (e) {
    var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { var f = document.querySelector('.find__input'); if (f) { e.preventDefault(); if (state.menu === false && window.innerWidth <= 860) { state.menu = true; render(); f = document.querySelector('.find__input'); } f.focus(); } }
  });

  function shell(main) {
    var n = changes().length;
    $app.innerHTML = '';
    $app.appendChild(h('div', { class: 'shell' + (state.menu ? ' menu-open' : '') },
      h('aside', { class: 'side' },
        h('div', { class: 'side__top' },
          h('a', { class: 'side__logo', href: '#', onclick: function (e) { e.preventDefault(); go('home'); }, html: G.brand.horizontal('reverse') }),
          n ? h('button', { class: 'btn-p side__pub', onclick: function () { go('publish'); } }, 'Publish ', h('span', { class: 'badge' }, String(n))) : null,
          h('button', { class: 'side__menu', 'aria-expanded': state.menu ? 'true' : 'false', onclick: function () { state.menu = !state.menu; render(); } }, h('span', { html: state.menu ? G.icons.close : G.icons.menu }), state.menu ? 'Close' : 'Menu')),
        h('div', { class: 'side__body' },
          searchBox(),
          h('nav', null, NAV.map(function (g) {
            return h('div', { class: 'side__grp' }, g[0] ? h('div', { class: 'side__label' }, g[0]) : null, g[1].map(function (x) { var f = function (e) { e.preventDefault(); go(x[0]); }; return h('a', { href: '#', class: state.view === x[0] ? 'is-on' : '', onclick: f }, h('span', { class: 'ic', html: x[2] === 'flame' ? G.brand.flame('currentColor') : G.icons[x[2]] }), x[1]); }));
          })),
          h('div', { class: 'side__foot' },
            h('button', { class: 'btn-p btn-block', 'data-publish-btn': true, disabled: !n, onclick: function () { go('publish'); } }, 'Publish changes ', h('span', { class: 'badge', 'data-badge': true, hidden: !n }, String(n))),
            h('button', { class: 'btn-g btn-block', onclick: function () { preview(currentPreviewPath()); } }, 'Preview website'),
            state.demo ? h('small', { class: 'demo-tag' }, 'Demo mode: changes are not saved') : h('small', { class: 'muted' }, CFG.owner + '/' + CFG.repo, ' · ', h('a', { href: '#', onclick: function (e) { e.preventDefault(); if (confirm('Disconnect this computer from GitHub?')) { LS.del('token'); location.reload(); } } }, 'Disconnect'))))),
      h('main', { class: 'main' }, main)));
  }
  function currentPreviewPath() {
    var v = state.view, s = state.sub;
    if (v === 'calendar') return s === 'national' ? '/events/' : s ? chapterPath(s) + 'services/' : '/events/';
    if (v === 'chapters' && s) return chapterPath(s);
    if (v === 'people') return s && s !== 'national' && s !== 'coordinators' ? chapterPath(s) + 'executives/' : '/leadership/';
    if (v === 'events') { var e = s != null && state.data.events.events[s]; return e ? '/events/' + (e.slug || U.slugify(e.title)) + '/' : '/events/'; }
    if (v === 'blog' && s) { var p = state.data.posts[s]; return p && p.chapter && p.chapter !== 'national' ? chapterPath(p.chapter) + 'blog/' + s + '/' : '/blog/' + s + '/'; }
    if (v === 'blog') return '/blog/';
    if (v === 'resources') { var r = s && state.data.resources[s]; return r ? '/resources/' + s + '/' : '/resources/'; }
    if (v === 'site') return '/about/';
    if (v === 'scan') return scanPreviewPath();
    return '/';
  }
  var head = function (title, sub, actions) { return h('header', { class: 'mhead' }, h('div', null, h('h1', null, title), sub ? h('p', { class: 'muted' }, sub) : null), actions ? h('div', { class: 'row' }, actions) : null); };
  var tabs = function (items, cur, onPick) {
    if (items.length > 8) {
      var sel = h('select', { class: 'tabs-select', onchange: function (e) { onPick(e.target.value); } }, items.map(function (it) { var o = h('option', { value: it[0] }, it[1]); if (it[0] === cur) o.selected = true; return o; }));
      return h('label', { class: 'tabs tabs--select' }, h('span', { class: 'muted small' }, 'Showing'), sel);
    }
    return h('div', { class: 'tabs' }, items.map(function (it) { return h('button', { type: 'button', class: it[0] === cur ? 'is-on' : '', onclick: function () { onPick(it[0]); } }, it[1]); })); };

  function homeView() {
    var t = today();
    var cards = chapters().map(function (c) {
      var cc = state.data.chapters[c._slug]; G.calendar.migrate(cc);
      var st = G.calendar.status(cc, t);
      var evs = allEvents().filter(function (e) { return e.chapter === c._slug || isNatEv(e); });
      var up = G.calendar.occurrences(cc, { from: t, to: U.addDays(t, 13), events: evs });
      var nx = up.filter(function (o) { return !o.cancelled; })[0];
      var noDetails = up.filter(function (o) { return o.kind === 'weekly' && !o.cancelled && /sunday|service/i.test(o.title) && !o.topic; }).length;
      return h('div', { class: 'card' },
        h('div', { class: 'card__top', html: G.brand.chapterLockup(chapterLogoLabel(c), 'color') }),
        st.onBreak ? h('p', { class: 'pill pill--y' }, 'On break' + (st.resume ? ' · back ' + U.fmtDate(st.resume, 'dm') : ''))
          : nx ? h('p', null, h('b', null, 'Next: '), U.fmtDate(nx.date, 'dm') + ' · ' + (nx.topic ? nx.title + ': ' + nx.topic : nx.title) + (nx.preacher ? ' · ' + nx.preacher : ''))
          : h('p', { class: 'pill pill--r' }, 'Nothing in the next 2 weeks'),
        noDetails ? h('p', { class: 'muted small' }, noDetails + ' service' + (noDetails === 1 ? '' : 's') + ' in the next 2 weeks without a topic') : null,
        h('div', { class: 'row' }, h('button', { class: 'btn-s', onclick: function () { go('calendar', c._slug); } }, 'Calendar'), h('button', { class: 'btn-s btn-s--ghost', onclick: function () { go('people', c._slug); } }, 'Executives')));
    });
    return [head('Welcome to the GBMSF Console', 'Make changes on the left, check them with Preview, then press Publish. The website updates about 2 minutes later.'),
      h('div', { class: 'quick' },
        h('button', { onclick: function () { go('calendar', chapters()[0] && chapters()[0]._slug); } }, icon('calendar'), h('b', null, 'Update the calendar'), h('small', null, 'Services, programmes, breaks')),
        h('button', { onclick: function () { newPost(); } }, icon('book'), h('b', null, 'Write a blog post'), h('small', null, 'News, testimonies, teachings')),
        h('button', { onclick: function () { newEvent(); } }, icon('ticket'), h('b', null, 'Add a national programme'), h('small', null, 'Shows on every chapter\'s calendar')),
        h('button', { onclick: function () { go('people', 'national'); } }, icon('users'), h('b', null, 'Update executives'), h('small', null, 'New academic session, photos'))),
      pendingPanel(),
      h('h2', { class: 'h2' }, 'This week across the chapters'), h('div', { class: 'cards' }, cards)];
  }
  /* Plain-language list of what has changed since the last publish. */
  function changeLabel(c) {
    var p = c.path, m;
    if (c.kind === 'photo') return 'New photo: ' + p.split('/').pop();
    if ((m = p.match(/^content\/chapters\/(.+)\.json$/))) { var ch = state.data.chapters[m[1]]; return 'Chapter: ' + (ch ? ch.shortName + (ch.campus ? ' ' + ch.campus : '') : m[1]) + ' (details, services or executives)'; }
    if ((m = p.match(/^content\/posts\/(.+)\.(json|md)$/))) { var po = state.data.posts[m[1]]; return 'Blog: ' + (po && po.title || m[1]); }
    if ((m = p.match(/^content\/resources\/(.+)\.json$/))) { var r = state.data.resources[m[1]]; return 'Resource: ' + (r && r.title || m[1]); }
    if ((m = p.match(/^content\/scan\/questions\/(.+)\.json$/))) { var sq = state.data.scan.questions[m[1]]; return 'Scan & Discover question: ' + (sq && sq.line || m[1]); }
    if ((m = p.match(/^content\/scan\/campuses\/(.+)\.json$/))) { var sc = state.data.scan.campuses[m[1]]; return 'Scan & Discover campus: ' + (sc && sc.short || m[1]); }
    if (p === 'content/scan/scan.json') return 'Scan & Discover: gospel path, response or setup';
    var names = { 'content/settings.json': 'Site settings or universities', 'content/about.json': 'About & Articles of Faith', 'content/leadership.json': 'National leaders & coordinators', 'content/events.json': 'Events' };
    return names[p] || p.replace(/^content\//, '');
  }
  function pendingPanel() {
    var list = changes(); if (!list.length) return null;
    return h('section', { class: 'panel pending' }, h('div', { class: 'row row--between' }, h('h2', { class: 'h3' }, 'Waiting to be published (' + list.length + ')'), h('button', { class: 'btn-p', onclick: function () { go('publish'); } }, 'Review & publish')),
      h('ul', { class: 'pending__list' }, list.slice(0, 8).map(function (c) { return h('li', null, h('span', { class: 'pill ' + (c.kind === 'delete' ? 'pill--r' : c.kind === 'new' ? 'pill--y' : '') }, c.kind === 'delete' ? 'Removed' : c.kind === 'new' ? 'New' : c.kind === 'photo' ? 'Photo' : 'Changed'), ' ', changeLabel(c)); })),
      list.length > 8 ? h('p', { class: 'muted small' }, 'and ' + (list.length - 8) + ' more') : null);
  }

  /* ---------- Reading spreadsheets (CSV) ---------- */
  function csvRows(text) {
    var rows = [], row = [], cell = '', q = false; text = String(text).replace(/^﻿/, '');
    var sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true; else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
  }
  function csvDate(v) {
    v = String(v || '').trim(); var m, mon = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    var out = function (y, mo, d) { y = +y; if (y < 100) y += 2000; if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate())) return ''; return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0'); };
    if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return out(m[1], +m[2], +m[3]);
    if ((m = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/))) return out(m[3], +m[2], +m[1]); // day first, as in Nigeria
    if ((m = v.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[a-z]*,?\s+(\d{2,4})$/))) return out(m[3], mon.indexOf(m[2].toLowerCase()) + 1, +m[1]);
    if ((m = v.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})$/))) return out(m[3], mon.indexOf(m[1].toLowerCase()) + 1, +m[2]);
    if ((m = v.match(/^(?:[A-Za-z]+,?\s+)(.+)$/))) return csvDate(m[1]); // "Sunday, 7 Dec 2026"
    if (/^\d{5}$/.test(v)) { var x = new Date(Date.UTC(1899, 11, 30) + (+v) * 864e5); return x.toISOString().slice(0, 10); } // Excel serial
    return '';
  }
  function csvTime(v) {
    v = String(v || '').trim().toLowerCase().replace(/\s+/g, ''); if (!v) return ''; var m = v.match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm)?$/); if (!m) return null;
    var hh = +m[1], mm = m[2] || '00'; if (m[3] === 'pm' && hh < 12) hh += 12; if (m[3] === 'am' && hh === 12) hh = 0; if (hh > 23 || +mm > 59) return null;
    return String(hh).padStart(2, '0') + ':' + mm;
  }
  /* ---------- Calendar: ONE place for every date (semesters, breaks, weekly programmes, single dates, one-off and national programmes) ---------- */
  var CALX = G.calendar;
  var CAL_HEAD = ['Date', 'Programme', 'Start', 'End', 'Topic', 'Preacher', 'Bible text', 'Hymns', 'Venue', 'Address', 'Note', 'Status', 'Reason'];
  var CAL_COLS = [['date', /^(date|day|sunday)$/], ['title', /^(programme|program|service|title|meeting|event|activity)$/], ['time', /^(time|start|starts|start time)$/], ['endTime', /^(end|ends|end time|finish|close)$/],
    ['topic', /^(topic|sermon|sermon title|theme|message)$/], ['preacher', /^(preacher|minister|speaker|ministering)$/], ['bibleText', /^(bible|bible text|text|scripture|passage)$/], ['hymns', /^(hymns?|hymn numbers?|songs?)$/],
    ['venue', /^(venue|place|location|hall)$/], ['address', /^(address|landmark)$/], ['notes', /^(note|notes|remark|remarks|comment)$/], ['status', /^(status|cancelled|canceled|holding)$/], ['reason', /^(reason|why)$/]];
  function allEvents() { state.data.events = state.data.events || {}; return state.data.events.events = state.data.events.events || []; }
  var isNatEv = function (e) { return !e.chapter || e.chapter === 'national'; };
  function eventsFor(slug, ownOnly) { return allEvents().filter(function (e) { return slug === 'national' ? isNatEv(e) : (e.chapter === slug || (!ownOnly && isNatEv(e))); }); }
  function eventSlug(title, self) {
    var base = U.slugify(title) || 'programme', s = base, n = 2;
    while (allEvents().some(function (e) { return e !== self && (e.slug || U.slugify(e.title)) === s; })) s = base + '-' + n++;
    return s;
  }
  function chapterName(slug) { var c = state.data.chapters[slug]; return c ? (c.shortName || slug.toUpperCase()) + (c.campus ? ' ' + c.campus : '') : 'National'; }
  function calRange(c, mode) {
    var t = today();
    if (mode === 'past') return { from: U.addDays(t, -400), to: U.addDays(t, -1) };
    if (mode === 'semester' && c) {
      var sem = CALX.semesterOf(c, t) || (c.semesters || []).filter(function (s) { return s && s.from > t && s.to; }).sort(function (a, b) { return a.from.localeCompare(b.from); })[0];
      if (sem) return { from: sem.from, to: sem.to, sem: sem };
    }
    return { from: t, to: c ? CALX.horizon(c, t) : U.addDays(t, 730) };
  }
  function calOcc(slug, c, r, ownOnly) { return CALX.occurrences(c || {}, { from: r.from, to: r.to, events: eventsFor(slug, ownOnly), withBreaks: !!c }); }
  /* Clashes: in a chapter, with its own dates and national programmes; on the National tab, with every chapter's dates. */
  function calClashes(slug, list, r) {
    var live = list.filter(function (o) { return !(o.off && !o.detail); });
    var out = {};
    var addAll = function (m, where) { Object.keys(m).forEach(function (k) { out[k] = (out[k] || []).concat(m[k].map(function (b) { return { o: b, where: where }; })); }); };
    if (slug !== 'national') { addAll(CALX.clashes(live), ''); return out; }
    Object.keys(state.data.chapters).forEach(function (s) {
      var c = state.data.chapters[s]; CALX.migrate(c);
      var theirs = CALX.occurrences(c, { from: r.from, to: r.to, events: eventsFor(s, true) });
      addAll(CALX.clashes(live, theirs), chapterName(s));
    });
    return out;
  }
  function clashText(arr) {
    return '⚠ Same time as ' + arr.slice(0, 3).map(function (x) { return (x.where ? x.where + ': ' : x.o.national ? 'national programme ' : '') + x.o.title + (x.o.time ? ' (' + U.fmtTimes(x.o.time, x.o.endTime) + ')' : ''); }).join('; ') + (arr.length > 3 ? ' and ' + (arr.length - 3) + ' more' : '') + '. You can keep both.';
  }
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function download(name, text) { var a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' })), download: name }); document.body.appendChild(a); a.click(); a.remove(); }
  function calTemplate(slug, c, filled) {
    var t = CAL_HEAD.join(',') + '\n';
    if (filled) {
      var r = calRange(c, 'semester');
      calOcc(slug, c, r, true).filter(function (o) { return !(o.off && !o.detail) && !(slug !== 'national' && o.national); }).forEach(function (o) {
        t += [o.date, o.title, o.time, o.endTime, o.topic, o.preacher, o.bibleText, (o.hymns || []).join(' '), o.kind === 'weekly' && o.venue === (o.meeting.venue || '') ? '' : o.venue, o.kind === 'weekly' && o.address === (o.meeting.address || '') ? '' : o.address, o.kind === 'weekly' ? o.notes : '', o.cancelled ? 'Cancelled' : '', o.reason].map(csvCell).join(',') + '\n';
      });
    }
    download((filled ? 'Calendar - ' : 'Calendar template - ') + chapterName(slug) + '.csv', t);
  }
  function parseCalCsv(text) {
    var rows = csvRows(text); if (rows.length < 2) return { error: 'The file has no rows under the headings.' };
    var headers = rows[0].map(function (x) { return String(x).trim().toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' '); });
    var map = headers.map(function (hd) { var c = CAL_COLS.filter(function (x) { return x[1].test(hd); })[0]; return c ? c[0] : null; });
    if (map.indexOf('date') < 0) return { error: 'There is no "Date" column. Use the template: ' + CAL_HEAD.join(', ') + '.' };
    var items = [];
    rows.slice(1).forEach(function (r, i) {
      if (!r.some(function (x) { return String(x || '').trim(); })) return;
      var s = { _row: i + 2 }, probs = [];
      map.forEach(function (k, j) { if (k) s[k] = String(r[j] == null ? '' : r[j]).trim(); });
      var d = csvDate(s.date); if (!d) probs.push('date "' + (s.date || '') + '" not understood'); s.date = d;
      ['time', 'endTime'].forEach(function (k) { if (s[k]) { var t = csvTime(s[k]); if (t === null) { probs.push((k === 'time' ? 'start' : 'end') + ' time "' + s[k] + '" not understood'); s[k] = ''; } else s[k] = t; } });
      s.cancelled = /cancel|not holding|^no$|^off$/i.test(s.status || '');
      s._probs = probs; items.push(s);
    });
    return { items: items };
  }
  /* What a row will do: a date of a weekly programme, or a one-off (new or existing) */
  function calTarget(slug, c, s) {
    var ci = function (a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); };
    if (slug !== 'national') {
      var m = (c.meetings || []).filter(function (x) { return s.title && ci(x.title, s.title); })[0] || (!s.title && s.date ? (c.meetings || []).filter(function (x) { return x.day === U.weekday(s.date); })[0] : null);
      if (m) return { kind: 'weekly', m: m, det: (c.dates || []).filter(function (x) { return x.meeting === m.id && x.date === s.date; })[0] };
      if (!s.title) return { kind: 'none' };
    }
    var e = eventsFor(slug, true).filter(function (x) { return x.date === s.date && ci(x.title, s.title); })[0];
    return { kind: 'event', e: e };
  }
  function applyCalRow(slug, c, s, tg) {
    var o = {}; ['topic', 'preacher', 'bibleText', 'notes', 'venue', 'address'].forEach(function (k) { if (s[k]) o[k] = s[k]; });
    var hy = U.hymnNums(s.hymns); if (hy.length) o.hymns = hy;
    if (tg.kind === 'weekly') {
      if (s.time && s.time !== tg.m.time) { o.time = s.time; if (s.endTime) o.endTime = s.endTime; } else if (s.endTime && s.endTime !== tg.m.endTime) o.endTime = s.endTime;
      if (s.cancelled) { o.cancelled = true; if (s.reason) o.reason = s.reason; }
      CALX.upsert(c, tg.m.id, s.date, o);
      return;
    }
    var e = tg.e;
    if (!e) { e = { title: s.title, chapter: slug, date: s.date, endDate: '', time: '', endTime: '', venue: '', address: '', summary: '', body: '' }; e.slug = eventSlug(s.title, e); allEvents().push(e); }
    ['time', 'endTime', 'venue', 'address'].forEach(function (k) { if (s[k]) e[k] = s[k]; });
    if (s.notes) e.summary = s.notes;
    if (hy.length) e.hymns = hy;
    if (s.cancelled) { e.cancelled = true; if (s.reason) e.cancelReason = s.reason; }
  }
  function calImportPanel(slug, c) {
    var imp = state.calImport; if (!imp || imp.slug !== slug) return null;
    var r = { from: '0000-01-01', to: '9999-12-31' };
    var rows = imp.items.map(function (s) {
      var tg = s._probs.length ? { kind: 'none' } : calTarget(slug, c, s);
      var probs = s._probs.slice(); if (tg.kind === 'none' && !probs.length) probs.push('no programme name, and no weekly programme on a ' + U.weekday(s.date));
      var what = probs.length ? '' : tg.kind === 'weekly' ? (tg.det ? 'Updates ' : 'Adds details to ') + tg.m.title : tg.e ? 'Updates this programme' : 'New one-off programme';
      var warn = '';
      if (!probs.length) {
        var me = { key: 'import-' + s._row, date: s.date, time: s.time || (tg.m && tg.m.time) || '', endTime: s.endTime || (tg.m && !s.time ? tg.m.endTime : '') || '', title: s.title, cancelled: s.cancelled };
        var ownKey = tg.kind === 'weekly' ? tg.m.id + '@' + s.date : tg.e ? 'event:' + (tg.e.slug || U.slugify(tg.e.title)) : '';
        var others = slug === 'national' ? [] : CALX.occurrences(c, { from: s.date, to: s.date, events: eventsFor(slug) }).filter(function (x) { return x.key !== ownKey; });
        var hit = CALX.clashes([me], others)[me.key] || [];
        if (slug === 'national') Object.keys(state.data.chapters).forEach(function (k) { var cc = state.data.chapters[k]; CALX.migrate(cc); (CALX.clashes([me], CALX.occurrences(cc, { from: s.date, to: s.date, events: eventsFor(k, true) }))[me.key] || []).forEach(function (b) { hit.push({ title: chapterName(k) + ': ' + b.title, time: b.time, endTime: b.endTime }); }); });
        if (hit.length) warn = '⚠ Same time as ' + hit.slice(0, 2).map(function (b) { return (b.national && slug !== 'national' ? 'national programme ' : '') + b.title; }).join('; ');
      }
      return { s: s, tg: tg, probs: probs, what: what, warn: warn };
    });
    var good = rows.filter(function (x) { return !x.probs.length; }), bad = rows.length - good.length, warns = good.filter(function (x) { return x.warn; }).length;
    return h('section', { class: 'panel svc-import' },
      h('h2', { class: 'h3' }, 'Check before adding: ' + imp.name),
      h('p', { class: 'muted small' }, good.length + ' row' + (good.length === 1 ? '' : 's') + ' ready.' + (bad ? ' ' + bad + ' row' + (bad === 1 ? '' : 's') + ' will be skipped (in red).' : '') + (warns ? ' ' + warns + ' row' + (warns === 1 ? '' : 's') + ' clash' + (warns === 1 ? 'es' : '') + ' with something already planned (⚠). You can still add ' + (warns === 1 ? 'it' : 'them') + '.' : '')),
      h('div', { class: 'svc-import__table' }, h('table', null, h('thead', null, h('tr', null, ['Row', 'Date', 'Time', 'Programme', 'Topic', 'Preacher', 'What happens'].map(function (x) { return h('th', null, x); }))),
        h('tbody', null, rows.map(function (x) { var s = x.s; return h('tr', { class: x.probs.length ? 'is-bad' : x.warn ? 'is-warn' : '' }, h('td', null, String(s._row)), h('td', null, s.date ? U.fmtDate(s.date, 'short') : '—'), h('td', null, s.time ? U.fmtTimes(s.time, s.endTime) : ''), h('td', null, s.title || (x.tg.m ? x.tg.m.title : '')), h('td', null, s.topic || ''), h('td', null, s.preacher || ''), h('td', null, x.probs.length ? x.probs.join('; ') : (s.cancelled ? 'Cancelled · ' : '') + x.what, x.warn ? h('div', { class: 'cal-clash' }, x.warn) : null)); })))),
      h('div', { class: 'row' },
        h('button', { class: 'btn-p', disabled: !good.length, onclick: function () {
          good.forEach(function (x) { applyCalRow(slug, c, x.s, x.tg); });
          state.calImport = null; markDirty(); toast('Added ' + good.length + ' row' + (good.length === 1 ? '' : 's') + ' to the calendar. Publish when ready.'); render();
        } }, (warns ? 'Add anyway: ' : 'Add ') + good.length + ' row' + (good.length === 1 ? '' : 's')),
        h('button', { class: 'btn-g', onclick: function () { state.calImport = null; render(); } }, 'Cancel')));
  }
  function pickCalCsv(slug) {
    var inp = h('input', { type: 'file', accept: '.csv,text/csv', style: { display: 'none' }, onchange: function () {
      var file = inp.files[0]; if (!file) return;
      var r = new FileReader(); r.onload = function () {
        var res = parseCalCsv(r.result); inp.remove();
        if (res.error) { toast(res.error, 'err'); return; }
        state.calImport = { slug: slug, name: file.name, items: res.items }; render();
      }; r.readAsText(file);
    } });
    document.body.appendChild(inp); inp.click();
  }
  /* Semesters and breaks: small rows of inputs */
  function rangeRows(list, cols, addLabel, blank) {
    var box = h('div', { class: 'cal-ranges' });
    list.forEach(function (it, i) {
      box.appendChild(h('div', { class: 'cal-range' }, cols.map(function (col) {
        var inp = h('input', { type: col[2] || 'text', placeholder: col[3] || '', oninput: function (e) { it[col[0]] = e.target.value; markDirty(); }, onchange: function () { render(); } }); inp.value = it[col[0]] || '';
        return h('label', { class: 'field' }, h('span', { class: 'field__label' }, col[1]), inp);
      }), h('button', { type: 'button', class: 'icon-btn icon-btn--danger', title: 'Remove', onclick: function () { list.splice(i, 1); markDirty(); render(); } }, '✕')));
    });
    box.appendChild(h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { list.push(Object.assign({}, blank)); markDirty(); render(); } }, addLabel));
    return box;
  }
  function calStatus(c) {
    var t = today(), st = CALX.status(c, t, CALX.periods(c)), sem = CALX.semesterOf(c, t);
    if (st.onBreak) return h('span', { class: 'pill pill--y' }, 'On break' + (st.reason ? ' (' + st.reason + ')' : '') + (st.resume ? ' · back ' + U.fmtDate(st.resume, 'dm') : (c.semesters || []).length ? ' · add next semester' : ''));
    if (sem) { var wk = Math.floor((U.parseDate(t) - U.parseDate(sem.from)) / 6048e5) + 1; return h('span', { class: 'pill pill--g' }, (sem.name || 'Semester') + ' · week ' + wk + ' · ends ' + U.fmtDate(sem.to, 'dm')); }
    return (c.semesters || []).length ? null : h('span', { class: 'pill' }, 'No semester dates: weekly programmes run every week');
  }
  /* One date in the list, and its editor when open */
  function calRow(slug, c, o, clash) {
    var open = state.calOpen === o.key, d = U.dateParts(o.date), isBreak = !!(o.off && !o.detail);
    var tags = [];
    if (isBreak) tags.push(['Break' + (o.off.reason ? ': ' + o.off.reason : ''), 'pill--y']);
    if (o.cancelled) tags.push(['Cancelled' + (o.reason ? ': ' + o.reason : ''), 'pill--r']);
    if (o.kind === 'event') tags.push([o.national ? 'National' : 'One-off', o.national ? 'pill--b' : '']);
    if (o.extra) tags.push(['Extra date', '']);
    if (o.changed && !o.cancelled) tags.push(['Changed', 'pill--y']);
    var line = [o.time ? U.fmtTimes(o.time, o.endTime) : '', o.endDate ? 'until ' + U.fmtDate(o.endDate, 'dm') : '', o.venue && (o.kind === 'event' || o.venue !== (o.meeting && o.meeting.venue)) ? (/^online$/i.test(o.venue) ? 'Online' : /^to be (announced|confirmed)$/i.test(o.venue) ? 'Venue to be announced' : 'At ' + o.venue) : '', o.preacher, o.hymns && o.hymns.length ? 'Hymns ' + o.hymns.join(', ') : ''].filter(Boolean).join(' · ');
    return h('div', { class: 'cal-row' + (open ? ' is-open' : '') + (o.cancelled ? ' is-x' : '') + (isBreak ? ' is-off' : '') + (clash ? ' is-clash' : '') },
      h('button', { type: 'button', class: 'cal-row__head', onclick: function () { state.calOpen = open ? null : o.key; render(); } },
        h('span', { class: 'cal-row__date' }, h('small', null, d.wd), h('b', null, String(d.d)), h('small', null, d.m)),
        h('span', { class: 'cal-row__main' }, h('b', null, o.topic ? o.title + ': ' + o.topic : o.title), line ? h('small', { class: 'muted' }, line) : null, clash ? h('small', { class: 'cal-clash' }, clashText(clash)) : null),
        h('span', { class: 'cal-row__tags' }, tags.map(function (t) { return h('span', { class: 'pill ' + t[1] }, t[0]); }))),
      open ? calEditor(slug, c, o, isBreak) : null);
  }
  function calEditor(slug, c, o, isBreak) {
    if (o.kind === 'event') {
      var e = o.event;
      if (slug !== 'national' && isNatEv(e)) return h('div', { class: 'cal-ed' }, h('p', { class: 'muted' }, 'This is a national programme, so it shows on every chapter\'s calendar. Change it on the National tab.'), h('button', { class: 'btn-s btn-s--ghost', onclick: function () { go('calendar', 'national'); state.calOpen = o.key; render(); } }, 'Open National'));
      return h('div', { class: 'cal-ed', onchange: function () { render(); } },
        form(S.eventQuick, e, { onChange: function (k) { if (k === 'title' && !e._slugLocked) e.slug = eventSlug(e.title, e); } }),
        h('div', { class: 'row' },
          h('button', { class: 'btn-s', onclick: function () { e._slugLocked = true; go('events', allEvents().indexOf(e)); } }, 'Flyer, registration & full page'),
          e.cancelled ? h('button', { class: 'btn-s btn-s--ghost', onclick: function () { delete e.cancelled; delete e.cancelReason; markDirty(); render(); } }, 'Restore (it is holding)')
            : h('button', { class: 'btn-s btn-s--ghost', onclick: function () { var why = prompt('Cancel "' + e.title + '"?\n\nIt stays on the website marked "Cancelled", so nobody turns up. Reason (optional):', ''); if (why === null) return; e.cancelled = true; if (why.trim()) e.cancelReason = why.trim(); markDirty(); render(); } }, 'Cancel it'),
          h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Delete "' + e.title + '" completely, with its page?\n\nTo tell people it is not holding, use "Cancel it" instead.')) { allEvents().splice(allEvents().indexOf(e), 1); state.calOpen = null; markDirty(); render(); } } }, 'Delete')));
    }
    var det = (c.dates || []).filter(function (x) { return x.meeting === o.meetingId && x.date === o.date; })[0];
    if (isBreak) return h('div', { class: 'cal-ed' }, h('p', { class: 'muted' }, 'No ' + o.programme + ' on this date because of the break.'), h('button', { class: 'btn-s', onclick: function () { CALX.upsert(c, o.meetingId, o.date, { notes: '' }).held = true; markDirty(); render(); } }, 'Hold it anyway on this date'));
    if (!det) { det = { meeting: o.meetingId, date: o.date }; c.dates.push(det); }
    var keys = Object.keys(det).filter(function (k) { return k !== 'meeting' && k !== 'date' && k.charAt(0) !== '_'; });
    return h('div', { class: 'cal-ed', onchange: function () { render(); } },
      h('p', { class: 'muted small' }, 'Only for ' + U.fmtDate(o.date, 'long') + '. Empty boxes use the usual ' + o.programme + ' details.'),
      form(S.calDate, det),
      h('div', { class: 'row' },
        det.cancelled ? h('button', { class: 'btn-s btn-s--ghost', onclick: function () { delete det.cancelled; delete det.reason; markDirty(); render(); } }, 'Restore (it is holding)')
          : h('button', { class: 'btn-s btn-s--ghost', onclick: function () { var why = prompt('Cancel ' + o.programme + ' on ' + U.fmtDate(o.date, 'long') + '?\n\nIt shows as "Cancelled" on the website and in people\'s calendars. Reason (optional):', ''); if (why === null) return; det.cancelled = true; if (why.trim()) det.reason = why.trim(); markDirty(); render(); } }, 'Cancel this date'),
        o.extra ? h('button', { class: 'btn-s btn-s--danger', onclick: function () { c.dates.splice(c.dates.indexOf(det), 1); state.calOpen = null; markDirty(); render(); } }, 'Remove this extra date')
          : keys.length ? h('button', { class: 'btn-s btn-s--ghost', onclick: function () { if (!confirm('Clear everything set for this date (topic, preacher, changes, cancellation)?')) return; c.dates.splice(c.dates.indexOf(det), 1); markDirty(); render(); } }, 'Clear this date') : null));
  }
  /* Add a date: an extra date of a weekly programme, or a one-off programme. Warns about clashes before adding. */
  function calAddPanel(slug, c) {
    var a = state.calAdd; if (!a || a.slug !== slug) return null;
    var opts = (slug === 'national' ? [] : (c.meetings || []).filter(function (m) { return m.title; }).map(function (m) { return [m.id, 'Extra date of ' + m.title]; })).concat([['__one', slug === 'national' ? 'A national programme' : 'A one-off programme (retreat, outreach, special service…)']]);
    if (!a.what) a.what = '__one';
    var warn = h('div', { class: 'cal-clash' });
    var check = function () {
      warn.textContent = '';
      if (!a.date) return;
      var m = a.what !== '__one' && (c.meetings || []).filter(function (x) { return x.id === a.what; })[0];
      var me = { key: 'new', date: a.date, endDate: a.endDate && a.endDate > a.date ? a.endDate : '', time: a.time || (m && m.time) || '', endTime: a.endTime || (m && !a.time ? m.endTime : '') || '' };
      var to = me.endDate || a.date, hits = [];
      if (slug !== 'national') (CALX.clashes([me], CALX.occurrences(c, { from: a.date, to: to, events: eventsFor(slug) }))['new'] || []).forEach(function (b) { hits.push({ o: b, where: '' }); });
      else Object.keys(state.data.chapters).forEach(function (k) { var cc = state.data.chapters[k]; CALX.migrate(cc); (CALX.clashes([me], CALX.occurrences(cc, { from: a.date, to: to, events: eventsFor(k, true) }))['new'] || []).forEach(function (b) { hits.push({ o: b, where: chapterName(k) }); }); });
      if (slug === 'national') (CALX.clashes([me], CALX.occurrences({}, { from: a.date, to: to, events: eventsFor('national') }))['new'] || []).forEach(function (b) { hits.push({ o: b, where: '' }); });
      if (hits.length) warn.textContent = clashText(hits);
      addBtn.textContent = hits.length ? 'Add anyway' : 'Add';
    };
    var inp = function (k, type, label, ph) { var i = h('input', { type: type, placeholder: ph || '', oninput: function (e) { a[k] = e.target.value; check(); } }); i.value = a[k] || ''; return h('label', { class: 'field' + (type === 'text' ? '' : ' field--half') }, h('span', { class: 'field__label' }, label), i); };
    var sel = h('select', { onchange: function (e) { a.what = e.target.value; render(); } }, opts.map(function (o) { return h('option', { value: o[0], selected: o[0] === a.what || null }, o[1]); }));
    var one = a.what === '__one';
    var addBtn = h('button', { class: 'btn-p', onclick: function () {
      if (!a.date) { toast('Choose a date.', 'warn'); return; }
      if (one) {
        if (!String(a.title || '').trim()) { toast('Give the programme a name.', 'warn'); return; }
        var e = { title: a.title.trim(), chapter: slug, date: a.date, endDate: a.endDate || '', time: a.time || '', endTime: a.endTime || '', venue: a.venue || '', address: '', summary: '', body: '' };
        e.slug = eventSlug(e.title, e); allEvents().push(e); state.calOpen = 'event:' + e.slug;
      } else {
        var f = {}; if (a.time) f.time = a.time; if (a.endTime) f.endTime = a.endTime; if (a.venue) f.venue = a.venue;
        var d = CALX.upsert(c, a.what, a.date, f); d.held = true; state.calOpen = a.what + '@' + a.date;
      }
      state.calAdd = null; markDirty(); toast('Added. Publish when ready.'); render();
    } }, 'Add');
    var panel = h('section', { class: 'panel cal-add' }, h('h2', { class: 'h3' }, 'Add a date'),
      h('div', { class: 'form grid2' }, h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'What'), sel),
        one ? inp('title', 'text', 'Name of the programme', 'e.g. Freshers\' welcome, Prayer retreat') : null,
        inp('date', 'date', one ? 'Date (first day)' : 'Date'), one ? inp('endDate', 'date', 'Last day (if more than one day)') : null,
        inp('time', 'time', 'Starts'), inp('endTime', 'time', 'Ends'), inp('venue', 'text', one ? 'Venue' : 'Venue, if different', '')),
      warn, h('div', { class: 'row' }, addBtn, h('button', { class: 'btn-g', onclick: function () { state.calAdd = null; render(); } }, 'Cancel')));
    check();
    return panel;
  }
  function calendarView() {
    var list = chapters();
    var slug = state.sub && (state.sub === 'national' || state.data.chapters[state.sub]) ? state.sub : (list[0] ? list[0]._slug : 'national');
    var nat = slug === 'national', c = nat ? null : state.data.chapters[slug];
    if (c) {
      CALX.migrate(c);
      c.dates = c.dates.filter(function (x) { return (state.calOpen === x.meeting + '@' + x.date) || Object.keys(x).some(function (k) { return k !== 'meeting' && k !== 'date' && k !== 'held' && k.charAt(0) !== '_' && x[k] !== '' && x[k] != null; }) || x.held; });
      c.dates.forEach(function (x) { Object.keys(x).forEach(function (k) { if (x[k] === '' && k !== 'meeting' && k !== 'date') delete x[k]; }); });
    }
    var mode = state.calMode || 'upcoming';
    var r = calRange(c, mode);
    var occ = calOcc(slug, c, r);
    if (mode === 'past') occ.reverse();
    var clashes = calClashes(slug, occ, r);
    var undated = eventsFor(slug, !nat).filter(function (e) { return !e.date; });
    var months = []; occ.forEach(function (o) { var k = o.date.slice(0, 7); var g = months[months.length - 1]; if (!g || g.k !== k) months.push(g = { k: k, rows: [] }); g.rows.push(calRow(slug, c, o, clashes[o.key])); });
    var nClash = occ.filter(function (o) { return clashes[o.key]; }).length;
    return [head('Calendar', 'Plan the whole semester at once, then change, cancel or add dates any time. National programmes show on every chapter\'s calendar.', [h('button', { class: 'btn-g', onclick: function () { preview(nat ? '/events/' : chapterPath(slug) + 'services/'); } }, 'Preview')]),
      tabs(list.map(function (x) { return [x._slug, x.shortName + (x.campus ? ' ' + x.campus : '')]; }).concat([['national', 'National']]), slug, function (s) { state.calOpen = null; state.calAdd = null; go('calendar', s); }),
      c ? h('section', { class: 'panel' }, h('div', { class: 'row row--between' }, h('h2', { class: 'h3' }, 'Semester & breaks'), calStatus(c)),
        h('p', { class: 'muted small' }, 'Weekly programmes run only inside a semester and never in a break. Between semesters the page says "On break, we resume on …" by itself.'),
        rangeRows(c.semesters, [['name', 'Semester', 'text', 'e.g. First semester 2026/27'], ['from', 'Starts', 'date'], ['to', 'Ends', 'date']], '+ Add a semester', { name: '', from: '', to: '' }),
        h('h3', { class: 'h4', style: { margin: '1.2rem 0 .4rem' } }, 'Breaks inside a semester'),
        rangeRows(c.breaks, [['from', 'From', 'date'], ['to', 'To (last day off)', 'date'], ['reason', 'Reason (shown on the site)', 'text', 'e.g. Exams, Mid-semester break']], '+ Add a break', { from: '', to: '', reason: '' })) : null,
      c ? h('section', { class: 'panel', onchange: function () { CALX.ensureIds(c); render(); } }, h('h2', { class: 'h3' }, 'Every week'), h('p', { class: 'muted small' }, 'Set each regular programme once. It fills every week of the semester below.'),
        form([{ k: 'meetings', t: 'list', l: 'Weekly programmes', item: 'title', add: '+ Add a weekly programme', fields: S.meeting }], c)) : null,
      h('section', { class: 'panel row row--between svc-csv' }, h('div', null, h('b', null, 'Plan many dates at once. '), h('span', { class: 'muted' }, 'Fill the spreadsheet in Excel or Google Sheets, save it as CSV, then import it. Dates like 7/12/2026 mean 7 December. Write "Cancelled" under Status to cancel a date.')),
        h('div', { class: 'row' }, h('button', { class: 'btn-p', onclick: function () { state.calAdd = { slug: slug }; render(); } }, '+ Add a date'),
          h('button', { class: 'btn-g', onclick: function () { calTemplate(slug, c, false); } }, 'Blank template'),
          h('button', { class: 'btn-g', onclick: function () { calTemplate(slug, c, true); } }, nat ? 'Upcoming as a spreadsheet' : 'This semester as a spreadsheet'),
          h('button', { class: 'btn-g', onclick: function () { pickCalCsv(slug); } }, 'Import spreadsheet (CSV)'))),
      calAddPanel(slug, c), calImportPanel(slug, c),
      h('section', { class: 'panel cal-list' },
        h('div', { class: 'row row--between' }, h('h2', { class: 'h3' }, nat ? 'National programmes' : 'Dates'),
          h('div', { class: 'cal-seg' }, [['upcoming', 'Coming up'], c ? ['semester', 'Whole semester'] : null, ['past', 'Past']].filter(Boolean).map(function (m) { return h('button', { type: 'button', class: m[0] === mode ? 'is-on' : '', onclick: function () { state.calMode = m[0]; state.calOpen = null; render(); } }, m[1]); }))),
        nClash ? h('p', { class: 'cal-clash' }, '⚠ ' + nClash + ' date' + (nClash === 1 ? '' : 's') + ' below clash with another programme' + (nat ? ' in a chapter' : '') + '. Both can go ahead; check it is intended.') : null,
        undated.length && mode !== 'past' ? h('div', { class: 'cal-undated' }, h('h3', { class: 'h4' }, 'No date yet'), undated.map(function (e) { return h('button', { class: 'rowitem', onclick: function () { e._slugLocked = true; go('events', allEvents().indexOf(e)); } }, h('b', null, e.title), h('span', { class: 'muted' }, 'Date to be announced')); })) : null,
        months.length ? months.map(function (g) { return h('div', { class: 'cal-month' }, h('h3', { class: 'h4' }, U.MONTHS[+g.k.slice(5) - 1] + ' ' + g.k.slice(0, 4)), g.rows); })
          : h('p', { class: 'muted' }, mode === 'past' ? 'Nothing in the past year.' : c && !(c.meetings || []).length ? 'Add a weekly programme above, or a one-off date.' : 'Nothing planned yet.'))];
  }
  function peopleView() {
    var sub = state.sub || 'national';
    var items = [['national', 'National executives'], ['coordinators', 'Grand Patron & Coordinators']].concat(chapters().map(function (c) { return [c._slug, c.shortName + (c.campus ? ' ' + c.campus : '')]; }));
    var L = state.data.leadership; L.national = L.national || []; L.coordinators = L.coordinators || [];
    var body;
    if (sub === 'coordinators') {
      body = [h('p', { class: 'muted' }, 'To add a new National Coordinator: add them, tick "Current", and enter the year the previous coordinator finished. The previous coordinator moves to "Previous National Coordinators" automatically.'),
        h('section', { class: 'panel' }, h('h2', { class: 'h3' }, 'National Grand Patron'), h('p', { class: 'muted' }, 'The General Overseer of Grace Bible Mission. Shown at the top of the Leadership page and the structure chart on the About page once a name is entered.'),
          form(S.grandPatron, (L.grandPatron = L.grandPatron || { title: '', name: '', photo: '' }))),
        h('section', { class: 'panel' }, field({ k: 'coordinatorIntro', t: 'textarea', l: 'About the office of National Coordinator' }, L)),
        L.coordinators.map(function (p, i) {
          return h('section', { class: 'panel' }, h('div', { class: 'row row--between' }, h('h2', { class: 'h3' }, (p.title ? p.title + ' ' : '') + (p.name || 'New coordinator'), p.current ? h('span', { class: 'pill pill--r' }, 'Current') : h('span', { class: 'pill' }, 'Previous')),
            h('button', { class: 'icon-btn icon-btn--danger', onclick: function () { if (confirm('Remove ' + (p.name || 'this coordinator') + '?')) { L.coordinators.splice(i, 1); markDirty(); render(); } } }, '✕')),
            form(S.coordinator, p, { onChange: function (k, v) { if (k === 'current' && v) { L.coordinators.forEach(function (o) { if (o !== p) o.current = false; }); markDirty(); render(); } } }));
        }),
        h('button', { class: 'btn-s', onclick: function () { L.coordinators.unshift({ title: 'Pastor', name: '', current: false, from: '', to: '', photo: '', bio: '', message: '' }); markDirty(); render(); } }, '+ Add a National Coordinator')];
    } else {
      var isNat = sub === 'national';
      var owner = isNat ? L : state.data.chapters[sub];
      var key = isNat ? 'national' : 'executives';
      owner[key] = owner[key] || [];
      var sessions = owner[key];
      sessions.sort(function (a, b) { return U.sessionKey(b.session) - U.sessionKey(a.session); });
      body = [h('div', { class: 'row row--between' }, h('p', { class: 'muted' }, 'Each academic session keeps its own page, so past teams stay on record. Empty names are treated as vacant offices and hidden.'),
        h('button', { class: 'btn-p', onclick: function () { newSession(sessions); } }, '+ Start new academic session')),
        sessions.map(function (s, i) {
          return h('details', { class: 'panel', open: i === 0 || null }, h('summary', { class: 'h3' }, s.session || 'Session', (function () { var t = U.lagosToday(); var cur = G.model.currentSession(sessions, t); if (G.model.isIncoming(s, sessions, t)) return h('span', { class: 'pill pill--y' }, s.startsOn ? 'Incoming · takes office ' + U.fmtDate(s.startsOn) : 'Incoming · hidden until you set a date'); return cur && cur.session === s.session ? h('span', { class: 'pill pill--r' }, 'Current') : null; })(), h('span', { class: 'muted small' }, ' · ' + (s.members || []).filter(function (m) { return m.name; }).length + ' named')),
            form(isNat ? S.nationalSession : S.execSession, s, { onChange: function (k, v) { if (k === 'current' && v) { sessions.forEach(function (o) { if (o !== s) o.current = false; }); markDirty(); render(); } } }),
            h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Delete the whole ' + s.session + ' session? This removes its archive page.')) { sessions.splice(i, 1); markDirty(); render(); } } }, 'Delete this session'));
        })];
    }
    return [head('Leaders & executives', null, [h('button', { class: 'btn-g', onclick: function () { preview(currentPreviewPath()); } }, 'Preview')]), tabs(items, sub, function (s) { go('people', s); }), body];
  }

  /* Full page of a one-off or national programme: flyer, registration, details */
  function eventsView() {
    var list = allEvents();
    var e = state.sub != null && list[+state.sub];
    if (!e) { state.view = 'calendar'; state.sub = 'national'; return calendarView(); }
    var back = isNatEv(e) ? 'national' : e.chapter;
    return [head(e.title || 'Programme', 'Web address: /events/' + (e.slug || U.slugify(e.title)) + '/', [h('button', { class: 'btn-g', onclick: function () { state.calOpen = 'event:' + (e.slug || U.slugify(e.title)); go('calendar', back); } }, '← Calendar'), h('button', { class: 'btn-g', onclick: function () { preview(currentPreviewPath()); } }, 'Preview')]),
      h('section', { class: 'panel' }, form(S.event, e, { onChange: function (k) { if (k === 'title' && !e._slugLocked) e.slug = eventSlug(e.title, e); } })),
      h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Delete "' + (e.title || 'this programme') + '" completely?\n\nTo tell people it is not holding, tick "Cancelled" instead.')) { list.splice(+state.sub, 1); markDirty(); go('calendar', back); } } }, 'Delete')];
  }
  function newEvent() { state.calAdd = { slug: 'national', what: '__one' }; go('calendar', 'national'); }

  function newPost() {
    var title = prompt('Title of the new post'); if (!title) return;
    var slug = U.slugify(title); var n = 2; while (state.data.posts[slug]) slug = U.slugify(title) + '-' + n++;
    state.data.posts[slug] = { title: title, date: today(), chapter: 'national', author: '', summary: '', cover: '', tags: [], body: '' };
    markDirty(); go('blog', slug);
  }
  function blogView() {
    var posts = state.data.posts;
    if (state.sub && posts[state.sub]) {
      var p = posts[state.sub];
      return [head(p.title || 'Post', null, [h('button', { class: 'btn-g', onclick: function () { go('blog'); } }, '← All posts'), h('button', { class: 'btn-g', onclick: function () { preview(currentPreviewPath()); } }, 'Preview')]),
        h('section', { class: 'panel' }, form(S.post, p)),
        h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Delete this post from the website?')) { delete posts[state.sub]; markDirty(); go('blog'); } } }, 'Delete post')];
    }
    var keys = Object.keys(posts).sort(function (a, b) { return String(posts[b].date).localeCompare(String(posts[a].date)); });
    return [head('Blog', 'Campus posts appear on that chapter\'s page and help people searching for fellowships on that campus find you.', [h('button', { class: 'btn-p', onclick: newPost }, '+ New post')]),
      h('div', { class: 'rows' }, keys.map(function (k) { var p = posts[k]; return h('button', { class: 'rowitem', onclick: function () { go('blog', k); } }, h('b', null, p.title), h('span', { class: 'muted' }, U.fmtDate(p.date, 'short') + ' · ' + (p.chapter && p.chapter !== 'national' ? p.chapter.toUpperCase() : 'National')), p.draft ? h('span', { class: 'pill' }, 'Draft') : p.date > today() ? h('span', { class: 'pill pill--y' }, 'Scheduled') : null); }))];
  }

  function chaptersView() {
    var list = chapters();
    if (state.sub && state.data.chapters[state.sub]) {
      var c = state.data.chapters[state.sub];
      return [head('GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : ''), 'Web address: ' + chapterPath(state.sub), [h('button', { class: 'btn-g', onclick: function () { go('chapters'); } }, '← All chapters'), h('button', { class: 'btn-g', onclick: function () { preview(chapterPath(state.sub)); } }, 'Preview')]),
        h('div', { class: 'row jump' }, h('span', { class: 'muted small' }, 'Also for this chapter:'),
          h('button', { class: 'btn-s btn-s--ghost', onclick: function () { go('calendar', state.sub); } }, icon('calendar'), ' Calendar'),
          h('button', { class: 'btn-s btn-s--ghost', onclick: function () { go('people', state.sub); } }, icon('users'), ' Executives')),
        sectionedForm('chapter', c),
        h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Remove GBMSF ' + c.shortName + ' from the website? Its page, services and executives will be deleted.')) { delete state.data.chapters[state.sub]; markDirty(); go('chapters'); } } }, 'Remove chapter')];
    }
    return [head('Chapters', 'Campus and cell fellowships. Each gets its own page, logo, map and executives.', [h('button', { class: 'btn-p', onclick: function () {
      var short = prompt('Short name of the institution (e.g. UNILAG)'); if (!short) return;
      var same = Object.keys(state.data.chapters).filter(function (k) { return U.slugify(state.data.chapters[k].shortName || k) === U.slugify(short); });
      var campus = '', slug = U.slugify(short);
      if (!same.length) { campus = (prompt('Does ' + short.toUpperCase() + ' have more than one campus? If yes, type this campus or town (e.g. Osogbo). If not, leave it empty.') || '').trim(); if (campus) slug = U.slugify(short + ' ' + campus); }
      else {
        campus = (prompt(short.toUpperCase() + ' already has a fellowship. Is this one on another campus of the same university?\n\nType the name of this new campus (e.g. Ikire), or Cancel.') || '').trim();
        if (!campus) return;
        slug = U.slugify(short + ' ' + campus);
        if (state.data.chapters[slug]) { toast('That campus already exists.', 'warn'); return; }
        same.forEach(function (k) { var o = state.data.chapters[k]; if (!String(o.campus || '').trim()) { var oc = (prompt('Which campus is the existing ' + (o.shortName || k) + ' fellowship on? (e.g. Osogbo)', '') || '').trim(); if (oc) o.campus = oc; } if (!o.university && o.name) o.university = String(o.name).split(',')[0].trim(); });
      }
      var cell = confirm('Is it a CELL fellowship?\n\nOK = Cell fellowship\nCancel = Campus fellowship');
      state.data.chapters[slug] = { slug: slug, type: cell ? 'cell' : 'campus', shortName: short.toUpperCase(), name: same.length && state.data.chapters[same[0]].university ? state.data.chapters[same[0]].university + ', ' + campus + ' Campus' : '', university: same.length ? (state.data.chapters[same[0]].university || '') : '', campus: campus, label: short.toUpperCase() + (campus ? ' ' + campus.toUpperCase() : ''), city: '', state: '', alsoKnownAs: [], tagline: '', intro: '', about: '', heroPhoto: '', venue: { name: '', address: '', lat: '', lng: '', approximate: true }, meetings: [{ title: cell ? 'Cell Meeting' : 'Sunday Worship Service', day: cell ? '' : 'Sunday', time: '' }], contact: {}, break: { active: false }, services: [], executives: [{ session: (new Date().getFullYear() - 1) + '/' + new Date().getFullYear(), current: true, members: (cell ? ['Cell Leader', 'Secretary', 'Treasurer'] : ['President', 'Vice-President', 'General Secretary']).map(function (o) { return { office: o, name: '', photo: '' }; }) }], faqs: [] };
      markDirty(); go('chapters', slug);
    } }, '+ Add chapter')]),
      chapterGroups(list)];
  }
  /* Chapters grouped by university: a university with several campuses gets a heading with its hub address (/uniosun/) */
  function chapterGroups(list) {
    var ci = G.model.campusInfo(list.map(function (c) { return Object.assign({ slug: c._slug }, c); })), groups = [], singles = [];
    var card = function (c) { var i = ci[c._slug] || {}; return h('button', { class: 'card card--btn', onclick: function () { go('chapters', c._slug); } }, h('div', { class: 'card__top', html: G.brand.chapterLockup(G.model.chapterLabel(c, i.uniShort || c.shortName, i.campus || ''), 'color') }), h('b', null, 'GBMSF ' + (i.shortName || c.shortName)), h('span', { class: 'muted' }, (c.type === 'cell' ? 'Cell' : 'Campus') + ' fellowship · ' + (i.path || chapterPath(c._slug)))); };
    list.forEach(function (c) { var i = ci[c._slug]; if (i && i.multi) { var g = groups.filter(function (x) { return x.slug === i.groupSlug; })[0]; if (!g) groups.push(g = { slug: i.groupSlug, short: i.uniShort, uni: c.university || String(c.name || '').split(',')[0], list: [] }); g.list.push(c); } else singles.push(c); });
    if (!groups.length) return h('div', { class: 'cards' }, list.map(card));
    return h('div', null, groups.map(function (g) { return h('div', { style: 'margin-bottom:1.5rem' }, h('h3', { style: 'margin:0 0 .25rem' }, g.short + ' · ' + g.uni), h('p', { class: 'muted', style: 'margin:0 0 .75rem' }, 'Home for all ' + g.short + ' fellowships: /' + g.slug + '/ · ' + g.list.length + (g.list.length === 1 ? ' campus' : ' campuses')), h('div', { class: 'cards' }, g.list.map(card))); }),
      singles.length ? h('div', null, h('h3', { style: 'margin:0 0 .75rem' }, 'Other chapters'), h('div', { class: 'cards' }, singles.map(card))) : null);
  }

  function siteView() {
    var sub = state.sub || 'settings';
    return [head('Site & beliefs', null, [h('button', { class: 'btn-g', onclick: function () { preview(sub === 'settings' ? '/' : '/about/'); } }, 'Preview')]),
      tabs([['settings', 'Site settings'], ['about', 'About & Articles of Faith']], sub, function (s) { go('site', s); }),
      sub === 'settings' ? sectionedForm('settings', state.data.settings) : sectionedForm('about', state.data.about)];
  }

  /* ---------- Scan & Discover (outreach pages, posters, statistics) ---------- */
  function scanData() { var d = state.data; d.scan = d.scan || {}; d.scan.settings = d.scan.settings || {}; d.scan.questions = d.scan.questions || {}; d.scan.campuses = d.scan.campuses || {}; return d.scan; }
  function siteHost() { return String(state.data.settings.siteUrl || 'https://gbmsf.org').replace(/\/+$/, ''); }
  function scanPreviewPath() {
    var sd = scanData(), s = state.sub || '', m;
    if ((m = s.match(/^q:(.+)$/))) { var q = sd.questions[m[1]]; if (q && q.kind === 'gospel') { var c = Object.keys(sd.campuses)[0]; return c ? '/go/' + c + '/' + m[1] + '/' : '/'; } return '/ask/' + m[1] + '/'; }
    if ((m = s.match(/^c:(.+)$/))) { var g = Object.keys(sd.questions).filter(function (k) { return sd.questions[k].kind === 'gospel'; })[0]; return g ? '/go/' + m[1] + '/' + g + '/' : '/'; }
    var first = Object.keys(sd.questions).filter(function (k) { return sd.questions[k].kind !== 'gospel'; })[0];
    return first ? '/ask/' + first + '/' : '/';
  }
  function scanTheme(q, campus) { return G.scan.themeOf(q || {}, campus || null); }
  function scanCampusOptions() {
    var sd = scanData(), out = [['', 'Any university (no campus)']];
    Object.keys(sd.campuses).sort().forEach(function (k) { var c = sd.campuses[k]; out.push([k, (c.short || k) + ' · campus theme']); });
    Object.keys(state.data.chapters || {}).sort().forEach(function (k) { if (!sd.campuses[k]) { var c = state.data.chapters[k]; out.push([k, 'GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : '') + ' · chapter']); } });
    return out;
  }
  function scanView() {
    var sd = scanData(), sub = state.sub || 'questions', m;
    var tabsEl = tabs([['questions', 'Questions'], ['path', 'Gospel path'], ['campuses', 'Campuses'], ['posters', 'Posters'], ['stats', 'Statistics'], ['setup', 'Setup']], sub.replace(/^q:.*/, 'questions').replace(/^c:.*/, 'campuses'), function (k) { go('scan', k); });
    var out = [head('Scan & Discover', 'Poster QR codes open a question, a verse and the gospel. Not in the website menu, not on Google.', [h('button', { class: 'btn-g', onclick: function () { preview(scanPreviewPath()); } }, 'Preview')]), tabsEl];
    var st0 = state.data.settings || {}, missing = [!(st0.evangelismWhatsapp || st0.whatsapp) && 'a national evangelism WhatsApp number', !st0.goatcounter && 'GoatCounter (for counting)'].filter(Boolean);
    if (missing.length && sub !== 'setup') out.push(h('div', { class: 'alert' }, 'Still needed: ' + missing.join(' and ') + '. ', h('a', { href: '#', onclick: function (e) { e.preventDefault(); go('scan', 'setup'); } }, 'Set it up')));
    if ((m = sub.match(/^q:(.+)$/)) && sd.questions[m[1]]) {
      var id = m[1], q = sd.questions[id];
      var url = q.kind === 'gospel' ? siteHost() + '/go/<campus>/' + id + '/' : siteHost() + '/ask/' + id + '/';
      out.push(h('section', { class: 'panel' }, h('p', { class: 'muted small', style: { marginTop: 0 } }, 'Address: ' + url), form(S.scanQuestion, q, { onChange: function () { renderSwatch(); } }), h('div', { class: 'sd-swatch' })));
      var renderSwatch = function () { var t = scanTheme(q, null), el = document.querySelector('.sd-swatch'); if (!el) return; el.style.background = t.bg; el.style.color = t.fg; el.textContent = q.kind === 'gospel' ? 'Gospel pages use each campus’s colours.' : q.line || 'Your question'; };
      setTimeout(renderSwatch, 0);
      out.push(h('div', { class: 'row' }, h('button', { class: 'btn-g', onclick: function () { go('scan', 'questions'); } }, '← All questions'), h('button', { class: 'btn-g', onclick: function () { preview(scanPreviewPath()); } }, 'Preview'), h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Delete "' + (q.line || id) + '"? Posters already printed for it will stop working.')) { delete sd.questions[id]; markDirty(); go('scan', 'questions'); } } }, 'Delete')));
      return out;
    }
    if ((m = sub.match(/^c:(.+)$/)) && sd.campuses[m[1]]) {
      var cid = m[1], c = sd.campuses[cid];
      out.push(h('section', { class: 'panel' }, h('p', { class: 'muted small', style: { marginTop: 0 } }, 'Poster tag starts with: ' + cid + '-  ·  Gospel pages: ' + siteHost() + '/go/' + cid + '/…'), form(S.scanCampus, c, {})));
      out.push(h('div', { class: 'row' }, h('button', { class: 'btn-g', onclick: function () { go('scan', 'campuses'); } }, '← All campuses'), h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Delete the ' + (c.short || cid) + ' campus theme?')) { delete sd.campuses[cid]; markDirty(); go('scan', 'campuses'); } } }, 'Delete')));
      return out;
    }
    if (sub === 'questions') {
      var keys = Object.keys(sd.questions).sort(function (a, b) { return (sd.questions[a].kind === 'gospel') - (sd.questions[b].kind === 'gospel') || a.localeCompare(b); });
      out.push(h('div', { class: 'row', style: { margin: '0 0 1rem' } }, h('button', { class: 'btn-p', onclick: function () { newScanQuestion(); } }, '+ New question')));
      out.push(h('div', { class: 'rows' }, keys.map(function (k) { var q = sd.questions[k], t = scanTheme(q, null); return h('button', { class: 'rowitem', onclick: function () { go('scan', 'q:' + k); } }, h('span', { class: 'sd-dot', style: { background: q.kind === 'gospel' ? 'linear-gradient(135deg,#1B1464,#FFD35D)' : t.bg } }), h('b', null, q.line || k), h('span', { class: 'muted' }, (q.kind === 'gospel' ? 'Gospel page · /go/…/' : '/ask/') + k + '/' + (q.verses && q.verses[0] ? ' · ' + q.verses[0].ref : q.verseRef ? ' · ' + q.verseRef : '')), q.draft ? h('span', { class: 'pill' }, 'Draft') : null); })));
      return out;
    }
    if (sub === 'campuses') {
      out.push(h('p', { class: 'muted' }, 'A campus theme is needed for gospel pages and for universities without a GBMSF fellowship. Chapters already count as campuses for poster tags.'));
      out.push(h('div', { class: 'row', style: { margin: '0 0 1rem' } }, h('button', { class: 'btn-p', onclick: function () { newScanCampus(); } }, '+ New campus')));
      out.push(h('div', { class: 'rows' }, Object.keys(sd.campuses).sort().map(function (k) { var c = sd.campuses[k], ch = c.chapter && state.data.chapters[c.chapter]; return h('button', { class: 'rowitem', onclick: function () { go('scan', 'c:' + k); } }, h('span', { class: 'sd-dot', style: { background: '#1B1464' } }), h('b', null, c.short || k), h('span', { class: 'muted' }, (c.name || '') + ' · ' + (ch ? 'GBMSF ' + ch.shortName : 'no fellowship yet'))); })));
      return out;
    }
    if (sub === 'path') { out.push(h('section', { class: 'panel' }, form(S.scanSettings, sd.settings))); return out; }
    if (sub === 'posters') return out.concat(postersPanel());
    if (sub === 'stats') return out.concat(statsPanel());
    if (sub === 'setup') return out.concat(setupPanel());
    return out;
  }
  function newScanQuestion() {
    var line = prompt('The question, as it goes on the poster (e.g. Tired of being tired?)'); if (!line) return;
    var sd = scanData(), base = U.slugify(line).split('-').slice(0, 3).join('-') || 'question';
    var id = prompt('Short address for it (letters and dashes). It becomes ' + siteHost() + '/ask/' + base + '/', base); if (!id) return;
    id = U.slugify(id); var n = 2, b = id; while (sd.questions[id]) id = b + '-' + n++;
    var used = Object.keys(sd.questions).map(function (k) { return sd.questions[k].colour; });
    var colour = ['red', 'navy', 'yellow', 'blue', 'orange', 'deep'].filter(function (c) { return used.indexOf(c) < 0; })[0] || 'navy';
    sd.questions[id] = { kind: 'general', line: line, need: '', colour: colour, verseRef: '', verseText: '', reveal: '', bridgeLabel: '', bridgeText: '', draft: true };
    markDirty(); go('scan', 'q:' + id);
  }
  function newScanCampus() {
    var short = prompt('Short name of the university (e.g. FUADSI, UNILAG)'); if (!short) return;
    var sd = scanData(), id = U.slugify(short), n = 2, b = id; while (sd.campuses[id] || (state.data.chapters[id] && !confirm('There is already a chapter called ' + id + '. Use the same tag for this campus theme?'))) id = b + '-' + n++;
    sd.campuses[id] = { short: short.toUpperCase(), name: '', city: '', state: '', chapter: state.data.chapters[id] ? id : '', colour: '#1B1464', accent: '#FFD35D', logo: '', note: '' };
    markDirty(); go('scan', 'c:' + id);
  }
  /* Posters: pick questions, a campus and the places; each place gets its own tag (?s=campus-place). */
  function postersPanel() {
    var sd = scanData(), P = window.GBMSF_POSTER, ps = state.posterSel = state.posterSel || { qs: {}, campus: '', places: '', size: 'A4' };
    var gen = Object.keys(sd.questions).filter(function (k) { return !sd.questions[k].draft; });
    if (!gen.length) return [h('div', { class: 'panel muted' }, 'Add a question first (and untick Draft).')];
    if (!Object.keys(ps.qs).length) gen.forEach(function (k) { if (sd.questions[k].kind !== 'gospel') ps.qs[k] = true; });
    var grid = h('div', { class: 'sd-grid' }), info = h('p', { class: 'muted small' });
    var notice = h('p', { class: 'sd-note', style: { display: 'none' } }, h('b', null, 'No campus picked: '), 'gospel posters use the national GBMSF version (full logo, "find a fellowship near you"). Pick a campus above to brand them for a chapter.');
    function list() {
      var camp = ps.campus, theme = camp && sd.campuses[camp];
      var places = ps.places.split(/\n|,/).map(function (x) { return x.trim(); }).filter(Boolean); if (!places.length) places = [''];
      var out = [];
      Object.keys(ps.qs).filter(function (k) { return ps.qs[k] && sd.questions[k]; }).forEach(function (k) {
        var q = sd.questions[k], gospel = q.kind === 'gospel';
        places.forEach(function (pl) {
          var tag = [camp, U.slugify(pl)].filter(Boolean).join('-').slice(0, 40).replace(/-+$/, '');
          var path = gospel ? '/go/' + (camp || 'all') + '/' + k + '/' : '/ask/' + k + '/';
          var ch = (theme && theme.chapter && state.data.chapters[theme.chapter]) || (!theme && camp && state.data.chapters[camp]);
          out.push({ id: k, place: pl, tag: tag, line: q.line, cta: 'Scan here', theme: scanTheme(q, theme && /^#[0-9a-f]{6}$/i.test(theme.colour || '') ? theme : null), url: siteHost() + path + (tag ? '?s=' + tag : ''), shortUrl: siteHost().replace(/^https?:\/\//, '') + path.replace(/\/$/, ''), size: ps.size,
            sub: q.sub || '', ref: ((q.verses || [])[0] || {}).ref || q.ref || '', colour: q.colour || '', variant: gen.indexOf(k),
            invite: gospel ? (ch ? 'You are welcome at GBMSF ' + ch.shortName + (ch.campus ? ' ' + ch.campus : '') + '.' : !camp ? 'You are welcome at GBMSF. Find a fellowship near you.' : '') : '',
            branded: gospel ? { logo: theme && theme.logo ? mediaUrl(theme.logo) : '', label: ch ? chapterLogoLabel(ch) : '', eyebrow: !camp ? 'For every student' : 'For students of ' + (theme ? theme.short || theme.name : ch.shortName + (ch.campus ? ' ' + ch.campus : '')) } : null });
        });
      });
      return out;
    }
    var busy = false;
    function withArt(fn) {
      if (busy) return; busy = true;
      var items = list(); if (!items.length) { busy = false; toast('Pick at least one question.', 'warn'); return; }
      P.loadFont().then(function () { return Promise.all(items.map(function (x) { return x.branded && x.branded.logo ? P.imageData(x.branded.logo).then(function (d) { x.branded.logo = d; return x; }) : x; })); })
        .then(function (items) { items.forEach(function (x) { x.svg = P.svg(x); }); return fn(items); })
        .catch(function (e) { toast(e.message || 'Something went wrong.', 'err'); }).then(function () { busy = false; });
    }
    function nameOf(x) { return x.id + (x.tag ? '_' + x.tag : ''); }
    function csv(items) { return 'question,place,tag,address\n' + items.map(function (x) { return [x.line, x.place, x.tag, x.url].map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n') + '\n'; }
    function save(blob, name) { var a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.appendChild(a); a.click(); a.remove(); }
    function batchName() { return 'Scan posters' + (ps.campus ? ' - ' + ps.campus.toUpperCase() : '') + ' - ' + ps.size; }
    function draw() {
      var items = list(); grid.innerHTML = '';
      info.textContent = items.length + ' poster' + (items.length === 1 ? '' : 's') + ' · ' + ps.size + (ps.campus && !sd.campuses[ps.campus] ? '' : '');
      var anyGospel = Object.keys(ps.qs).some(function (k) { return ps.qs[k] && sd.questions[k] && sd.questions[k].kind === 'gospel'; });
      notice.style.display = anyGospel && !ps.campus ? '' : 'none';
      P.loadFont().then(function () {
        items.slice(0, 24).forEach(function (x) { var it = Object.assign({}, x, { branded: x.branded ? Object.assign({}, x.branded) : null }); grid.appendChild(h('figure', { class: 'sd-poster' }, h('div', { class: 'sd-poster__art', html: P.svg(it) }), h('figcaption', null, h('b', null, x.tag || '(no tag)'), h('small', null, x.url)))); });
        if (items.length > 24) grid.appendChild(h('p', { class: 'muted' }, '+ ' + (items.length - 24) + ' more in the download'));
      });
    }
    var boxes = {}, selInfo = h('span', { class: 'muted small' });
    function selCount() { var n = gen.filter(function (k) { return ps.qs[k]; }).length; selInfo.textContent = n + ' of ' + gen.length + ' selected'; }
    function pick(fn) { gen.forEach(function (k) { ps.qs[k] = !!fn(sd.questions[k]); boxes[k].checked = ps.qs[k]; }); selCount(); draw(); }
    var quick = h('div', { class: 'sd-quick' },
      h('button', { type: 'button', class: 'btn-s', onclick: function () { pick(function () { return true; }); } }, 'Select all'),
      h('button', { type: 'button', class: 'btn-s', onclick: function () { pick(function () { return false; }); } }, 'Deselect all'),
      h('button', { type: 'button', class: 'btn-s', onclick: function () { pick(function (q) { return q.kind === 'gospel'; }); } }, 'Gospel pages only'),
      h('button', { type: 'button', class: 'btn-s', onclick: function () { pick(function (q) { return q.kind !== 'gospel'; }); } }, 'Riddles only'),
      selInfo);
    var qBox = h('div', { class: 'sd-checks' }, gen.map(function (k) { var q = sd.questions[k], cb = h('input', { type: 'checkbox', onchange: function (e) { ps.qs[k] = e.target.checked; selCount(); draw(); } }); cb.checked = !!ps.qs[k]; boxes[k] = cb; return h('label', { class: 'field--bool sd-check' }, cb, h('span', null, q.line, h('small', { class: 'muted' }, q.kind === 'gospel' ? ' (gospel page)' : ''))); }));
    selCount();
    var campSel = h('select', { onchange: function (e) { ps.campus = e.target.value; draw(); } }, scanCampusOptions().map(function (o) { return h('option', { value: o[0] }, o[1]); })); campSel.value = ps.campus;
    var sizeSel = h('select', { onchange: function (e) { ps.size = e.target.value; draw(); } }, Object.keys(P.SIZES).map(function (k) { return h('option', { value: k }, k + ' (' + P.SIZES[k][0] + ' × ' + P.SIZES[k][1] + ' mm)'); })); sizeSel.value = ps.size;
    var places = h('textarea', { rows: 4, placeholder: 'Hostel A\nLibrary\nCafeteria', oninput: function (e) { ps.places = e.target.value; clearTimeout(places._t); places._t = setTimeout(draw, 400); } }); places.value = ps.places;
    draw();
    return [h('section', { class: 'panel' },
      h('div', { class: 'form grid2' },
        h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Questions'), quick, qBox),
        h('label', { class: 'field field--half' }, h('span', { class: 'field__label' }, 'Campus'), campSel, h('span', { class: 'field__help' }, 'Picks the fellowship we suggest. Gospel posters always use the GBMSF brand look.')),
        h('label', { class: 'field field--half' }, h('span', { class: 'field__label' }, 'Paper size'), sizeSel),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Places (one per line)'), places, h('span', { class: 'field__help' }, 'Each place gets its own poster tag, so the statistics show which spot gets scanned. Leave empty for one poster per question.'))),
      notice, info,
      h('div', { class: 'row' },
        h('button', { class: 'btn-p', onclick: function () { withArt(function (items) { if (!P.print(items, ps.size)) toast('Allow pop-ups for this page to print.', 'err'); }); } }, 'Print / save as PDF'),
        h('button', { class: 'btn-g', onclick: function () { withArt(function (items) { toast('Making ' + items.length + ' PNG file' + (items.length > 1 ? 's' : '') + ' at 300 dpi…'); var files = {}; return items.reduce(function (pr, x) { return pr.then(function () { return P.png(x.svg, ps.size, 300).then(function (b) { files[nameOf(x) + '.png'] = b; }); }); }, Promise.resolve()).then(function () { files['poster-list.csv'] = csv(items); save(window.GBMSF_LETTERHEAD.zip(files), batchName() + ' (PNG).zip'); }); }); } }, 'PNG files (.zip)'),
        h('button', { class: 'btn-g', onclick: function () { withArt(function (items) { var files = {}; items.forEach(function (x) { files[nameOf(x) + '.svg'] = x.svg; }); files['poster-list.csv'] = csv(items); save(window.GBMSF_LETTERHEAD.zip(files), batchName() + ' (SVG).zip'); }); } }, 'SVG files (.zip)'),
        h('button', { class: 'btn-g', onclick: function () { withArt(function (items) { var files = {}; items.forEach(function (x) { files['qr_' + nameOf(x) + '.svg'] = G.qr.svg(x.url, { ecc: 'H', margin: 4 }); }); files['poster-list.csv'] = csv(items); save(window.GBMSF_LETTERHEAD.zip(files), batchName() + ' (QR codes).zip'); }); } }, 'QR codes only')),
      h('p', { class: 'muted small' }, 'Print in colour on A4 or larger. Test one poster with a phone before printing many.')),
      grid];
  }
  /* Statistics: GoatCounter (free, no cookies). Paths: /sd/poster/<tag> = scans per poster; /sd/<page>/<screen> = how far visitors got. */
  function gcHost() { var m = String((state.data.settings || {}).goatcounter || '').trim().toLowerCase().match(/^(?:https?:\/\/)?([a-z0-9-]+)(?:\.goatcounter\.com)?\/?/); return m ? 'https://' + m[1] + '.goatcounter.com' : ''; }
  /* ---------- Analytics (GoatCounter numbers as charts, with a printable report) ---------- */
  var anCache = {};
  function analyticsView() {
    var A = window.GBMSF_ANALYTICS, sub = state.sub || 'website', st = state.data.settings || {};
    if (!document.getElementById('an-css')) document.head.appendChild(h('style', { id: 'an-css', html: A.CSS }));
    var ap = state.anPeriod = state.anPeriod || { p: '30', from: '', to: '' };
    var key = LS.get(A.KEY, ''), gc = gcHost(), sample = state.demo || state.anSample;
    var out = [head('Analytics', 'Visits to the website and to the Scan & Discover pages. No cookies, no names.'),
      tabs([['website', 'Website'], ['scan', 'Scan & Discover'], ['setup', 'Setup']], sub, function (k) { go('analytics', k); })];
    if (sub === 'setup' || (!sample && (!gc || !key))) {
      var keyIn = h('input', { type: 'password', placeholder: 'Paste the API key here', autocomplete: 'off', value: key });
      out.push(h('section', { class: 'panel' },
        h('h2', { class: 'h3' }, 'Connect the numbers'),
        !gc ? h('p', null, 'First connect GoatCounter (the free counter) in ', h('a', { href: '#', onclick: function (e) { e.preventDefault(); go('scan', 'setup'); } }, 'Scan & Discover → Setup'), '.') : null,
        h('ol', { class: 'prose' },
          h('li', null, 'Open ', gc ? h('a', { href: gc + '/user/api', target: '_blank', rel: 'noopener' }, gc.replace('https://', '') + ' → API') : 'your GoatCounter site → your name (top right) → API', '.'),
          h('li', null, 'Press "New API key". Name it "Console". Tick only ', h('b', null, 'Read statistics'), '. Create.'),
          h('li', null, 'Copy the key and paste it below.')),
        h('div', { class: 'form grid2' }, h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'GoatCounter API key'), keyIn, h('span', { class: 'field__help' }, 'Kept on this computer only, like the GitHub key. It is never put on the website. Do this once on each computer.'))),
        h('div', { class: 'row' },
          h('button', { class: 'btn-p', disabled: !gc, onclick: function () { var v = keyIn.value.trim(); if (!v) { toast('Paste the key first.', 'warn'); return; } LS.set(A.KEY, v); state.anSample = false; anCache = {}; go('analytics', 'website'); } }, 'Save and show the numbers'),
          key ? h('button', { class: 'btn-g', onclick: function () { LS.del(A.KEY); anCache = {}; toast('Key removed from this computer.'); go('analytics', 'setup'); } }, 'Remove the key') : null,
          h('button', { class: 'btn-g', onclick: function () { state.anSample = true; go('analytics', 'website'); } }, 'See it with sample numbers'))));
      return out;
    }
    var perSel = h('select', { onchange: function (e) { ap.p = e.target.value; go('analytics', sub); } }, A.PERIODS.map(function (o) { return h('option', { value: o[0] }, o[1]); })); perSel.value = ap.p;
    var dates = ap.p === 'custom' ? [h('input', { type: 'date', value: ap.from, onchange: function (e) { ap.from = e.target.value; go('analytics', sub); } }), h('span', { class: 'muted' }, 'to'), h('input', { type: 'date', value: ap.to, onchange: function (e) { ap.to = e.target.value; go('analytics', sub); } })] : [];
    var R = A.range(ap.p, ap.from, ap.to), body = h('div', { class: 'an-body' }, h('p', { class: 'muted' }, 'Loading the numbers…'));
    var cacheKey = (sample ? 'sample|' : '') + R.start + '|' + R.end, html = '';
    var call = sample ? A.sampleCall() : function (path, params) { return A.api(gc, key, path, params); };
    var ctxA = {
      campusNames: function () { var o = {}, sd = scanData(); Object.keys(sd.campuses || {}).forEach(function (k) { o[k] = sd.campuses[k].short || k; }); Object.keys(state.data.chapters || {}).forEach(function (k) { var c = state.data.chapters[k]; if (!o[k]) o[k] = c.shortName + (c.campus ? ' ' + c.campus : ''); }); o.all = 'Any university'; return o; },
      stepTitles: function () { return ((scanData().settings || {}).steps || []).map(function (x) { return x && x.title; }); },
      questionLines: function () { var o = {}, sd = scanData(); Object.keys(sd.questions || {}).forEach(function (k) { o[k] = sd.questions[k].line; }); return o; }
    };
    var kind = sub === 'scan' ? 'Scan & Discover' : 'Website';
    out.push(h('div', { class: 'row an-controls' }, perSel, dates,
      h('span', { class: 'muted small' }, R.label),
      h('span', { style: { flex: '1' } }),
      h('button', { class: 'btn-g', onclick: function () { delete anCache[cacheKey]; go('analytics', sub); } }, 'Refresh'),
      h('button', { class: 'btn-p', onclick: function () { if (!html) { toast('Wait for the numbers to load.', 'warn'); return; } if (!A.print(kind, html, R, st.shortName || 'GBMSF')) toast('Allow pop-ups for this page to print.', 'err'); } }, 'Print report')));
    if (sample) out.push(h('div', { class: 'alert' }, h('b', null, 'Sample numbers. '), 'These are made up to show what the page looks like. ', state.demo ? '' : h('a', { href: '#', onclick: function (e) { e.preventDefault(); state.anSample = false; go('analytics', 'setup'); } }, 'Connect the real numbers')));
    out.push(body);
    (anCache[cacheKey] = anCache[cacheKey] || A.load(call, R)).then(function (res) {
      html = sub === 'scan' ? A.scanHtml(res, R, ctxA) : A.websiteHtml(res, R);
      body.innerHTML = html;
    }, function (e) { delete anCache[cacheKey]; body.innerHTML = ''; body.appendChild(h('div', { class: 'alert' }, e.message || 'Could not load the numbers.')); });
    return out;
  }
  function statsPanel() {
    return [h('section', { class: 'panel' }, h('p', { style: { marginTop: 0 } }, 'Scans, how far visitors got, what they chose and the best poster places are now on the Analytics page, with charts and a printable report.'),
      h('button', { class: 'btn-p', onclick: function () { go('analytics', 'scan'); } }, 'Open Scan & Discover analytics'))];
  }
  function setupPanel() {
    var st = state.data.settings;
    var chs = Object.keys(state.data.chapters || {}).sort();
    return [h('section', { class: 'panel' }, h('h2', { class: 'h3' }, '1. Evangelism WhatsApp numbers'),
      h('p', { class: 'muted small' }, 'Students tap a button and WhatsApp opens with their message ready, e.g. "I just prayed to receive Jesus (fuadsi-library)". The tag shows which poster they scanned.'),
      h('div', { class: 'form grid2' },
        field({ k: 'evangelismWhatsapp', t: 'text', l: 'National (universities without a chapter)', ph: st.whatsapp || '0803 123 4567', h: st.whatsapp ? 'Empty = the national WhatsApp ' + st.whatsapp : '' }, st),
        chs.map(function (k) { var c = state.data.chapters[k]; c.contact = c.contact || {}; return field({ k: 'evangelism', t: 'text', l: 'GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : ''), half: true, ph: c.contact.whatsapp || 'Empty = national', h: c.contact.whatsapp ? 'Empty = ' + c.contact.whatsapp : 'Empty = national number' }, c.contact); }))),
      h('section', { class: 'panel' }, h('h2', { class: 'h3' }, '2. Counting (GoatCounter, free)'),
        h('ol', { class: 'prose' },
          h('li', null, 'Go to goatcounter.com → Sign up. Choose a code, e.g. gbmsf. Confirm your email.'),
          h('li', null, 'Type the code below, then Publish.')),
        h('div', { class: 'form grid2' }, field({ k: 'goatcounter', t: 'text', l: 'GoatCounter code', ph: 'gbmsf', h: 'The same code also counts visits to the main website.' }, st))),
      h('p', { class: 'muted small' }, 'Test: scan one poster with your phone, tap through to the end and press a WhatsApp button.')];
  }
  /* ---------- letterheads ---------- */
  function lettersView() {
    var LH = window.GBMSF_LETTERHEAD;
    var units = LH.unitsFrom(state.data);
    var pend = changes().length;
    var out = [head('Letterheads', 'Official letterheads for the national team and every chapter, made from the contact details on the website. Download the Word file, type your letter, and print or send it as PDF.')];
    if (pend) out.push(h('div', { class: 'alert' }, 'Letterheads use the details as they are in the console now, including your ' + pend + ' unpublished change' + (pend > 1 ? 's' : '') + '.'));
    var grid = h('div', { class: 'lh-grid' });
    units.forEach(function (u) {
      var pic = h('div', { class: 'lh-card__pic' }, h('span', { class: 'muted small' }, 'Drawing…'));
      var busy = false;
      var art = LH.draw(u).then(function (a) { pic.innerHTML = ''; var pv = LH.preview(u, a); pv.className = 'lh-card__img'; pic.appendChild(pv); return a; }).catch(function (e) { pic.textContent = 'Could not draw: ' + e.message; throw e; });
      var name = 'GBMSF Letterhead - ' + (u.key === 'national' ? 'National' : u.title);
      grid.appendChild(h('article', { class: 'panel lh-card' }, pic,
        h('div', null, h('h2', { class: 'h3', style: { margin: '0 0 .3rem' } }, u.key === 'national' ? 'National' : 'GBMSF ' + u.title),
          u.missing.length ? h('p', { class: 'small', style: { color: '#b42318', margin: '0 0 .6rem' } }, 'No ' + u.missing.join(' or ') + ' yet. Add it under ' + (u.key === 'national' ? 'Site & beliefs' : 'Chapters → ' + u.title) + ' and it appears here.') : h('p', { class: 'muted small', style: { margin: '0 0 .6rem' } }, 'Ready'),
          h('div', { class: 'row' },
            h('button', { class: 'btn-p', onclick: function () { if (busy) return; busy = true; art.then(function (a) { var b = LH.docx(u, a); var el = h('a', { href: URL.createObjectURL(b), download: name + '.docx' }); document.body.appendChild(el); el.click(); el.remove(); toast('Downloaded "' + name + '.docx". Open it in Word, Google Docs or WPS.'); }).catch(function (e) { toast('Could not make the file: ' + e.message, 'err'); }).then(function () { busy = false; }); } }, 'Download Word (.docx)'),
            h('button', { class: 'btn-g', onclick: function () { art.then(function (a) { var b = LH.docx(u, a, { sample: true }); var el = h('a', { href: URL.createObjectURL(b), download: name + ' - SAMPLE (filled).docx' }); document.body.appendChild(el); el.click(); el.remove(); toast('Downloaded a filled sample letter. The name and signature are only for demonstration.'); }).catch(function (e) { toast('Could not make the file: ' + e.message, 'err'); }); } }, 'Download filled sample'),
            h('button', { class: 'btn-g', onclick: function () { art.then(function (a) { if (!LH.printBlank(u, a)) toast('Allow pop-ups for this page to print.', 'err'); }); } }, 'Print blank / save PDF')))));
    });
    out.push(grid);
    out.push(h('section', { class: 'panel' }, h('h2', { class: 'h3' }, 'Tips'), h('ul', { class: 'prose' },
      h('li', null, 'The logo, contact details, watermark and footer are locked in the page header and footer, so they repeat on every page and can’t be moved by accident.'),
      h('li', null, 'Write letters in the body. Change the reference number and date at the top.'),
      h('li', null, 'To send by email, use File → Save as / Download → PDF in Word or Google Docs.'),
      h('li', null, 'When a phone number or email changes, update it in the console, publish, and download the letterhead again.'))));
    return out;
  }
  function universities() { return G.model.uniList(state.data.settings, chapters()); }
  function addUniversity() {
    var short = prompt('Short name of the university, as students say it (for example UNILAG, FUOYE, OOU):');
    if (!short || !short.trim()) return null;
    var ex = G.model.findUni(universities(), short);
    if (ex) { toast(ex.short + ' is already on the list.'); return ex; }
    var name = prompt('Full name of ' + short.trim() + ' (for example University of Lagos):', '');
    if (name == null) return null;
    var u = { short: short.trim(), name: (name.trim() || short.trim()), state: '' };
    state.data.settings.universities = state.data.settings.universities || [];
    state.data.settings.universities.push(u);
    markDirty(); toast('Added ' + u.short + ' to the list of universities.');
    return u;
  }
  function universitiesView() {
    var saved = state.data.settings.universities = state.data.settings.universities || [];
    var fromChapters = universities().filter(function (u) { return u.hasFellowship && !G.model.findUni(saved, u.short) && !G.model.findUni(saved, u.name); });
    var used = {};
    var count = function (list) { (list || []).forEach(function (s) { (s.members || []).forEach(function (m) { if (m.university && m.name) { var u = G.model.findUni(universities(), m.university); var k = u ? u.short : m.university; used[k] = (used[k] || 0) + 1; } }); }); };
    count(state.data.leadership.national);
    return [head('Universities', 'One list used everywhere: pick from it for chapters and for national executives, so names are always written the same way. Universities with a GBMSF fellowship are added automatically.'),
      h('div', { class: 'card' },
        h('h3', null, 'Universities with a GBMSF fellowship'),
        h('p', { class: 'muted' }, 'These come from your chapters. To change one, edit the chapter.'),
        h('div', { class: 'rows' }, universities().filter(function (u) { return u.hasFellowship; }).map(function (u) { return h('div', { class: 'rowitem' }, h('span', { class: 'pill pill--g' }, 'Fellowship'), h('div', null, h('b', null, u.short), h('small', { class: 'muted block' }, u.name + (used[u.short] ? ' · ' + used[u.short] + ' national executive' + (used[u.short] === 1 ? '' : 's') : '')))); }))),
      h('div', { class: 'card' },
        h('h3', null, 'Other universities'),
        h('p', { class: 'muted' }, 'Add universities where a national executive studies, or where a fellowship may start. Use the arrows to reorder; the list is shown A to Z in the console.'),
        listField({ k: 'universities', l: 'Universities', item: 'short', fields: S.university }, state.data.settings, {}))];
  }
  function photosView() {
    var rows = [];
    var add = function (where, val, shot, goto) { rows.push({ where: where, val: val, shot: shot, goto: goto }); };
    var st = state.data.settings;
    add('Home page: main photo', st.homeHeroPhoto, 'home-hero', ['site', 'settings']);
    add('Home page: vision photo', st.homeStoryPhoto, 'home-story', ['site', 'settings']);
    (state.data.leadership.coordinators || []).forEach(function (p) { add('National Coordinator: ' + (p.name || '?'), p.photo, p.current ? 'coordinator' : 'past-coordinator', ['people', 'coordinators']); });
    (state.data.leadership.national || []).filter(function (s) { return s.current; }).forEach(function (s) { (s.members || []).filter(function (m) { return m.name; }).forEach(function (m) { add('National ' + s.session + ': ' + m.office + ' (' + m.name + ')', m.photo, 'executive', ['people', 'national']); }); });
    chapters().forEach(function (c) {
      add(c.shortName + ': main photo', c.heroPhoto, 'chapter-hero', ['chapters', c._slug]);
      add(c.shortName + ': venue entrance', c.venue && c.venue.photo, 'chapter-venue', ['chapters', c._slug]);
      (c.executives || []).filter(function (s) { return s.current; }).forEach(function (s) { (s.members || []).filter(function (m) { return m.name; }).forEach(function (m) { add(c.shortName + ' ' + s.session + ': ' + m.office + ' (' + m.name + ')', m.photo, 'executive', ['people', c._slug]); }); });
    });
    var done = rows.filter(function (r) { return r.val; }).length;
    return [head('Photo checklist', done + ' of ' + rows.length + ' photos added. Each slot says exactly what kind of picture works best there.'),
      h('div', { class: 'rows' }, rows.map(function (r) { var S2 = G.model.SHOTS[r.shot] || {}; return h('button', { class: 'rowitem rowitem--photo', onclick: function () { go(r.goto[0], r.goto[1]); } }, h('span', { class: 'pill ' + (r.val ? 'pill--g' : 'pill--r') }, r.val ? '✓ Added' : 'Needed'), h('div', null, h('b', null, r.where), h('small', { class: 'muted block' }, S2.want), h('small', { class: 'muted block' }, 'Size: ' + S2.size))); }))];
  }

  function publishView() {
    var list = changes();
    var msg = h('input', { type: 'text', placeholder: 'What changed? e.g. "Added December services for LAUTECH"' });
    var label = function (c) { var p = c.path.replace(/^content\//, ''); return { 'settings.json': 'Site settings', 'about.json': 'About & beliefs', 'leadership.json': 'Leaders & executives (national)', 'events.json': 'Events' }[p] || p.replace(/^chapters\/(.+)\.json$/, 'Chapter: $1').replace(/^posts\/(.+)\.md$/, 'Blog post: $1').replace(/^media\//, 'Photo: '); };
    return [head('Publish', 'Everything below goes live together. The website rebuilds in about 2 minutes.'),
      list.length ? h('section', { class: 'panel' }, h('ul', { class: 'changes' }, list.map(function (c) { return h('li', null, h('span', { class: 'pill ' + (c.kind === 'delete' ? 'pill--r' : c.kind === 'photo' ? 'pill--y' : '') }, { new: 'New', edit: 'Edited', delete: 'Removed', photo: 'Photo' }[c.kind]), ' ', label(c)); })),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Note (optional)'), msg),
        h('div', { class: 'row' }, h('button', { class: 'btn-p', onclick: function () { publish(msg.value.trim() || 'Update website content (GBMSF Console)'); } }, 'Publish now'), h('button', { class: 'btn-g', onclick: function () { preview('/'); } }, 'Preview first'),
          h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Throw away ALL unpublished changes?')) { state.data = parseAll(state.original); state.pending = {}; LS.del('draft'); render(); } } }, 'Discard all changes')))
        : h('p', { class: 'muted' }, 'No unpublished changes.')];
  }
  function publishedView() {
    var site = state.data.settings.siteUrl;
    var inst = state.justInstalled; state.justInstalled = null;
    return [head(inst ? 'Installed! 🔥' : 'Published! 🔥', inst ? '"' + (inst.title || 'Update') + '" (v' + inst.version + ') is now on GitHub. The website will rebuild in about 2 minutes.' : 'Your changes are saved on GitHub. The website will update in about 2 minutes.'),
      h('section', { class: 'panel' }, h('div', { class: 'row' }, h('a', { class: 'btn-p', href: site, target: '_blank', rel: 'noopener' }, 'Open the website'), h('a', { class: 'btn-g', href: 'https://github.com/' + CFG.owner + '/' + CFG.repo + '/actions', target: '_blank', rel: 'noopener' }, 'Watch the build'), h('button', { class: 'btn-g', onclick: function () { go('home'); } }, 'Back to the console')),
        h('p', { class: 'muted small' }, 'If the website hasn\'t changed after 5 minutes, open "Watch the build": a red ✕ means something needs fixing.')),
      inst && state.nameFix && changes().length ? h('div', { class: 'alert' }, h('b', null, 'One more step: '), 'press Publish to apply the chapter name updates. ', h('button', { class: 'btn-s', onclick: function () { go('publish'); } }, 'Go to Publish')) : null];
  }

  function render() {
    if (!state.data) return connectScreen();
    if (!state.installed && state.view !== 'published') state.view = 'updates';
    var views = { updates: updatesView, home: homeView, calendar: calendarView, services: calendarView, people: peopleView, events: eventsView, blog: blogView, resources: resourcesView, chapters: chaptersView, site: siteView, universities: universitiesView, photos: photosView, letters: lettersView, scan: scanView, analytics: analyticsView, publish: publishView, published: publishedView };
    shell((views[state.view] || homeView)());
    updateBadge();
  }

  window.addEventListener('beforeunload', function (e) { if (Object.keys(state.pending).length) { e.preventDefault(); e.returnValue = ''; } });

  // Start
  if (state.token) loadFromGitHub().catch(function (e) { connectScreen(e.status === 401 ? 'Your access key has expired or was removed. Create a new one and paste it below.' : 'Could not load from GitHub: ' + e.message); });
  else connectScreen();
})();
