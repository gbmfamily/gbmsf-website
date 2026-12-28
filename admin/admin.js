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
      if (state.installed && fixNames(state.data)) { state.nameFix = true; toast('Spelling fixed: UNILESA. Press Publish to put it live.'); }
      if (state.installed && fixCampusNames(state.data)) { state.nameFix = true; toast('Chapter names and logos updated (e.g. GBMSF UNIOSUN Osogbo). Press Publish to put it live.'); }
      if (state.installed) { var np = setupPeople(state.data), nd = duplicates(state.data).length; if (np || nd) { state.nameFix = true; toast((np ? np + ' people now have one record each for all their roles. ' : '') + (nd ? nd + ' possible duplicate' + (nd > 1 ? 's' : '') + ' to review in Leaders › Possible duplicates. ' : '') + (np ? 'Press Publish to put it live.' : ''), nd ? 'warn' : 'ok'); } }
      render();
    });
  }
  function parseAll(files) {
    var d = { links: { links: [] }, settings: {}, about: {}, people: { people: [], notSame: [] }, leadership: { coordinators: [], national: [] }, events: { events: [] }, chapters: {}, posts: {}, resources: {}, scan: { settings: {}, questions: {}, campuses: {} } };
    Object.keys(files).forEach(function (p) {
      var t = files[p], m;
      try {
        if (p === 'content/settings.json') d.settings = JSON.parse(t);
        else if (p === 'content/about.json') d.about = JSON.parse(t);
        else if (p === 'content/leadership.json') d.leadership = JSON.parse(t);
        else if (p === 'content/people.json') d.people = JSON.parse(t);
        else if (p === 'content/events.json') d.events = JSON.parse(t);
        else if (p === 'content/links.json') d.links = JSON.parse(t);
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
  /* Chapter-name spelling fixes (1.37.1): UNIILESHA / UNILESHA → UNILESA, University of Ilesha → University of Ilesa,
     everywhere incl. slugs. Old web addresses go into settings.redirects so links keep working. Runs on the live
     content; Publish saves it. */
  var keepCase = function (to) { return function (w) { return w === w.toUpperCase() ? to.toUpperCase() : w.charAt(0) === w.charAt(0).toUpperCase() ? to.charAt(0).toUpperCase() + to.slice(1) : to; }; };
  var NAME_FIXES = [[/uni{1,2}lesha/gi, keepCase('unilesa')], [/ilesha/gi, keepCase('ilesa')]];
  var OLD_PATHS = { unilesa: ['uni' + 'ilesha', 'uni' + 'lesha'] };
  function fixNames(d) {
    var n = 0, moved = [];
    var fix = function (v) { if (typeof v !== 'string' || /(^|\/)media\/|\.(jpe?g|png|webp|gif|svg|pdf|docx?)$/i.test(v)) return v; var o = v; NAME_FIXES.forEach(function (r) { v = v.replace(r[0], r[1]); }); if (v !== o) n++; return v; };
    var walk = function (o) { if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) o[i] = typeof o[i] === 'object' && o[i] ? walk(o[i]) : fix(o[i]); return o; } if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (k.charAt(0) !== '_' && k !== 'redirects') o[k] = typeof o[k] === 'object' && o[k] ? walk(o[k]) : fix(o[k]); }); return o; };
    var rekey = function (obj, pathOf) { Object.keys(obj || {}).forEach(function (k) { var k2 = fix(k); if (k2 !== k && !obj[k2]) { obj[k2] = obj[k]; delete obj[k]; if (pathOf) moved.push([pathOf(k), pathOf(k2)]); } }); };
    var evSlugs = ((d.events && d.events.events) || []).map(function (e) { return e && e.slug; });
    ['settings', 'about', 'people', 'leadership', 'events', 'chapters', 'posts', 'resources', 'scan'].forEach(function (k) { if (d[k]) walk(d[k]); });
    ((d.events && d.events.events) || []).forEach(function (e, i) { if (e && evSlugs[i] && e.slug !== evSlugs[i]) moved.push(['/events/' + evSlugs[i] + '/', '/events/' + e.slug + '/']); });
    rekey(d.chapters, function (s) { return '/' + s + '/'; });
    rekey(d.posts, function (s) { var p = d.posts[s] || d.posts[fix(s)]; return p && p.chapter && p.chapter !== 'national' ? null : '/blog/' + s + '/'; });
    rekey(d.resources, function (s) { return '/resources/' + s + '/'; });
    if (d.scan) { rekey(d.scan.campuses); rekey(d.scan.questions); }
    Object.keys(OLD_PATHS).forEach(function (k) { if (d.chapters[k]) OLD_PATHS[k].forEach(function (f) { ['/', '/go/', '/brand/'].forEach(function (b) { moved.push([b + f + '/', b + k + '/']); }); }); });
    // A chapter's other names must not repeat its own short or full name.
    Object.keys(d.chapters).forEach(function (k) { var c = d.chapters[k]; if (!Array.isArray(c.alsoKnownAs)) return; var seen = {}; [c.shortName, c.name].forEach(function (x) { if (x) seen[String(x).toLowerCase()] = 1; }); var was = c.alsoKnownAs.length; c.alsoKnownAs = c.alsoKnownAs.filter(function (x) { var l = String(x).toLowerCase(); if (seen[l]) return false; seen[l] = 1; return true; }); if (c.alsoKnownAs.length !== was) n++; });
    moved = moved.filter(function (m) { return m[0] && m[1] && m[0] !== m[1]; });
    var list = Array.isArray(d.settings.redirects) ? d.settings.redirects : null;
    (list || []).forEach(function (r) { var t = r && r.to ? fix(r.to) : r && r.to; if (r && t !== r.to) { r.to = t; n++; } });
    if (moved.length) {
      list = list || (d.settings.redirects = []);
      moved.forEach(function (m) { if (!list.some(function (r) { return r.from === m[0]; })) { list.push({ from: m[0], to: m[1] }); n++; } });
    }
    return n;
  }
  /* Chapter web addresses (1.38.0). When a chapter's short name (or campus) changes, Publish moves its web address
     to match (e.g. /unilesha/ → /unilesa/), updates links and other mentions, and adds settings.redirects so old
     links, QR posters and search results forward to the new address. Any other chapter address change
     (e.g. a university gaining a second campus) gets redirects too. */
  var RESERVED = ['ask', '404', 'about', 'beliefs', 'leadership', 'contact', 'events', 'hymns', 'resources', 'blog', 'chapters', 'people', 'brand', 'go', 's', 'admin', 'assets', 'media', 'calendar', 'search', 'feed', 'privacy', 'universities', 'scan', 'link'];
  var isMediaish = function (v) { return /(^|\/)media\/|\.(jpe?g|png|webp|gif|svg|pdf|docx?)$/i.test(v); };
  var reEsc = function (x) { return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  function mapStrings(d, f) {
    var n = 0;
    var walk = function (o) { if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) { if (o[i] && typeof o[i] === 'object') walk(o[i]); else if (typeof o[i] === 'string' && !isMediaish(o[i])) { var v = f(o[i]); if (v !== o[i]) { o[i] = v; n++; } } } return; }
      Object.keys(o).forEach(function (k) { if (k.charAt(0) === '_' || k === 'redirects') return; var x = o[k]; if (x && typeof x === 'object') walk(x); else if (typeof x === 'string' && !isMediaish(x)) { var v = f(x); if (v !== x) { o[k] = v; n++; } } }); };
    ['settings', 'about', 'people', 'leadership', 'events', 'chapters', 'posts', 'resources', 'scan'].forEach(function (k) { if (d[k] && typeof d[k] === 'object') walk(d[k]); });
    return n;
  }
  /* Only a short-name change moves the address; the old short part is swapped for the new one (uniosun-ikire → newname-ikire). */
  function wantSlug(slug, b, c) {
    var o = U.slugify(b.shortName || ''), w = U.slugify(c.shortName || '');
    if (!w || o === w) return slug;
    return slug.indexOf(o) === 0 ? w + slug.slice(o.length) : suggestSlug(c);
  }
  function suggestSlug(c) { return U.slugify(String(c.shortName || '') + (String(c.campus || '').trim() ? ' ' + c.campus : '')); }
  function slugProblem(d, slug, self) {
    if (!slug) return 'Use letters and numbers.';
    if (RESERVED.indexOf(slug) >= 0) return '/' + slug + '/ is used by another part of the website.';
    if (d.chapters[slug] && slug !== self) return 'Another chapter already uses /' + slug + '/.';
    var ci = G.model.campusInfo(Object.keys(d.chapters).map(function (k) { return Object.assign({}, d.chapters[k], { slug: k }); }));
    if (Object.keys(ci).some(function (k) { return k !== self && ci[k].multi && ci[k].groupSlug === slug; })) return '/' + slug + '/ is a university home page.';
    return '';
  }
  function renameChapter(d, old, nu) {
    var c = d.chapters[old]; if (!c || old === nu || d.chapters[nu]) return false;
    delete d.chapters[old]; d.chapters[nu] = c; c.slug = nu;
    var fixRef = function (o) { if (Array.isArray(o)) o.forEach(fixRef); else if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (k.charAt(0) === '_') return; if (k === 'chapter' && o[k] === old) o[k] = nu; else if (o[k] && typeof o[k] === 'object') fixRef(o[k]); }); };
    ['people', 'leadership', 'events', 'posts', 'resources', 'scan'].forEach(function (k) { fixRef(d[k]); });
    if (d.scan && d.scan.campuses && d.scan.campuses[old] && !d.scan.campuses[nu]) { d.scan.campuses[nu] = d.scan.campuses[old]; delete d.scan.campuses[old]; }
    var r = d._renamed || (d._renamed = {}); Object.keys(r).forEach(function (k) { if (r[k] === old) r[k] = nu; }); r[old] = nu;
    if (state.view === 'chapters' && state.sub === old) state.sub = nu;
    return true;
  }
  function syncChapterAddresses(d) {
    if (!state.original || !state.original['content/settings.json']) return 0;
    var base = parseAll(state.original), n = 0;
    var cur = function (s) { var ren = d._renamed || {}, x = s, i = 0; while (ren[x] && i++ < 20) x = ren[x]; return x; };
    // 1. Short name or campus changed since the last publish → move the web address to match.
    Object.keys(base.chapters).forEach(function (s) {
      var ns = cur(s), c = d.chapters[ns], b = base.chapters[s]; if (!c) return;
      if (String(c.shortName || '') === String(b.shortName || '') && String(c.campus || '') === String(b.campus || '') && (!c.slug || U.slugify(c.slug) === ns)) return;
      var asked = U.slugify(c.slug || ''), want = asked && asked !== ns ? asked : wantSlug(s, b, c), oldShort = String(b.shortName || '').trim(), newShort = String(c.shortName || '').trim();
      if (want && want !== ns) { var prob = slugProblem(d, want, ns); if (!prob && renameChapter(d, ns, want)) n++; else if (asked === want) { c.slug = ns; toast('Web address not changed: ' + prob, 'warn'); } }
      c = d.chapters[cur(s)];
      var shared = Object.keys(d.chapters).some(function (k) { return String(d.chapters[k].shortName || '').trim() === oldShort; });
      if (oldShort.length >= 3 && newShort && oldShort !== newShort && !shared && !(c._shortFixed === oldShort + '>' + newShort)) {
        var re = new RegExp('(^|[^A-Za-z0-9])' + reEsc(oldShort) + '(?![A-Za-z0-9])', 'g');
        n += mapStrings(d, function (v) { return v.replace(re, function (m, a) { return a + newShort; }); });
        c._shortFixed = oldShort + '>' + newShort;
      }
    });
    // New chapters (never published): just use the typed web address.
    var baseNow = {}; Object.keys(base.chapters).forEach(function (s) { baseNow[cur(s)] = 1; });
    Object.keys(d.chapters).forEach(function (k) { if (baseNow[k]) return; var c = d.chapters[k], asked = U.slugify(c.slug || ''); if (!asked || asked === k) return; var prob = slugProblem(d, asked, k); if (!prob && renameChapter(d, k, asked)) n++; else { c.slug = k; toast('Web address not changed: ' + prob, 'warn'); } });
    // 2. Every chapter whose address changed: forward old → new (page, QR poster pages, logo page).
    var info = function (chs) { return G.model.campusInfo(Object.keys(chs).map(function (k) { return Object.assign({}, chs[k], { slug: k }); })); };
    var bi = info(base.chapters), ni = info(d.chapters), pairs = [], hubs = [];
    Object.keys(base.chapters).forEach(function (s) {
      var ns = cur(s); if (!d.chapters[ns] || !bi[s] || !ni[ns]) return;
      if (bi[s].path !== ni[ns].path) pairs.push([bi[s].path, ni[ns].path]);
      if (s !== ns) { pairs.push(['/go/' + s + '/', '/go/' + ns + '/']); pairs.push(['/brand/' + s + '/', '/brand/' + ns + '/']); }
      if (bi[s].multi && ni[ns].multi && bi[s].groupSlug !== ni[ns].groupSlug) hubs.push(['/' + bi[s].groupSlug + '/', '/' + ni[ns].groupSlug + '/']);
    });
    pairs = pairs.concat(hubs);
    // Links inside text follow the move.
    var host = String((d.settings && d.settings.siteUrl) || 'https://gbmsf.org').replace(/^https?:\/\//, '').replace(/\/+$/, '');
    pairs.forEach(function (pr) {
      if (pr[0].indexOf('/go/') === 0 || pr[0].indexOf('/brand/') === 0 || hubs.indexOf(pr) >= 0) return;
      var re = new RegExp('(^|[("\'\\s]|' + reEsc(host) + ')' + reEsc(pr[0]), 'g');
      n += mapStrings(d, function (v) { return v.replace(re, function (m, a) { return a + pr[1]; }); });
    });
    // 3. settings.redirects: add new ones, point older ones at the newest address, drop any that shadow a live address.
    var list = Array.isArray(d.settings.redirects) ? d.settings.redirects : [];
    var live = {}; Object.keys(ni).forEach(function (k) { live[ni[k].path] = 1; live['/go/' + k + '/'] = 1; live['/brand/' + k + '/'] = 1; if (ni[k].multi) live['/' + ni[k].groupSlug + '/'] = 1; });
    var before = JSON.stringify(list);
    pairs.forEach(function (pr) {
      if (pr[0] === pr[1]) return;
      list.forEach(function (r) { if (r && r.to && r.to.indexOf(pr[0]) === 0) r.to = pr[1] + r.to.slice(pr[0].length); });
      var ex = list.filter(function (r) { return r && r.from === pr[0]; })[0];
      if (ex) ex.to = pr[1]; else list.push({ from: pr[0], to: pr[1] });
    });
    list = list.filter(function (r) { return r && r.from && r.to && r.from !== r.to && !live[r.from]; });
    if (JSON.stringify(list) !== before) { d.settings.redirects = list; n++; }
    if (!list.length && d.settings.redirects && !d.settings.redirects.length) delete d.settings.redirects;
    return n;
  }
  /* Campus chapter names (1.30.0, constitution 7.4.4): a chapter whose university has more than one campus is
     "GBMSF <short> <campus>". Updates the logo line ("UNIOSUN CHAPTER" → "UNIOSUN OSOGBO") and "GBMSF UNIOSUN"
     in that chapter's own text. Runs on the live content; Publish saves it. */
  function fixCampusNames(d) {
    var n = 0, ci = G.model.campusInfo(Object.keys(d.chapters || {}).map(function (k) { return Object.assign({ slug: k }, d.chapters[k]); }));
    Object.keys(d.chapters || {}).forEach(function (k) {
      var c = d.chapters[k], i = ci[k], campus = String(c.campus || '').trim();
      if (!i) return;
      /* 1.36.0: logo line by fellowship type ("LAUTECH CHAPTER", "FUTA CELL", "UNIOSUN OSOGBO") */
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
    syncPeople(d);
    out['content/leadership.json'] = j(d.leadership);
    if ((d.people && d.people.people && d.people.people.length) || (state.original && state.original['content/people.json'] != null)) out['content/people.json'] = j(peopleData(d));
    out['content/events.json'] = j(d.events);
    if ((d.links && d.links.links && d.links.links.length) || (state.original && state.original['content/links.json'] != null)) out['content/links.json'] = j({ links: ((d.links && d.links.links) || []).filter(function (l) { return l && l.slug; }) });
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
    syncChapterAddresses(state.data);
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
    add((d.leadership || {}).grandPatron, 'National Grand Patron');
    ((d.people || {}).people || []).forEach(function (p) { [p.photo].concat(p.photos || []).forEach(function (v, i) { add({ name: p.name, photo: v }, i ? 'Earlier photo' : 'Latest photo'); }); });
    Object.keys(d.chapters || {}).forEach(function (k) { var c = d.chapters[k]; (c.executives || []).forEach(function (s) { (s.members || []).forEach(function (m) { add(m, (m.office || '') + ', ' + (c.shortName || k) + ' · ' + (s.session || '')); }); }); (c.advisers || []).forEach(function (a) { add(a, PP.adviserRole(a) + ', ' + (c.shortName || k)); }); });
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
        var opts = (f.national ? [['national', 'GBMSF National']] : [['', '(none)']]).concat(chapterOptions());
        if (v && !state.data.chapters[v] && v !== 'national') opts.push([v, v]);
        inp = h('select', { onchange: function (e) { set(e.target.value); } }, optionNodes(opts)); inp.value = v || opts[0][0]; break;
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
      case 'who': return whoField(f, obj, ctx);
      case 'strings': return stringsField(f, obj, lab, help);
      case 'image': if (f.fold && !v) return h('details', { class: 'field fold' }, h('summary', null, f.l), imageField(f, obj, set, h('span'), help)); return imageField(f, obj, set, lab, help);
      case 'file': return fileField(f, obj, set, lab, help);
      case 'group': {
        obj[f.k] = obj[f.k] || {};
        return h('fieldset', { class: 'group' }, h('legend', null, f.l), help, h('div', { class: 'grid2' }, f.fields.map(function (g) { return field(g, obj[f.k], ctx); })));
      }
      case 'list': return f.k === 'members' && f.compact ? teamField(f, obj, ctx) : listField(f, obj, ctx);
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
        /* Type, short name or campus changed on the same form: redraw the logo (1.36.0) */
        var redraw = function () { if (!document.body.contains(prev)) { if (prev._seen) document.removeEventListener('change', redraw); return; } prev._seen = 1; var l = logoLabel(inp.value); inp.placeholder = logoLabel(''); prev.innerHTML = G.brand.chapterLockup(l, 'color'); prevW.innerHTML = G.brand.chapterLockup(l, 'reverse'); };
        document.addEventListener('change', redraw);
        return h('div', { class: 'field' }, h('label', null, lab, inp), help, h('div', { class: 'grid2' }, prev, prevW), h('div', { class: 'row', style: { marginTop: '.5rem' } }, h('span', { class: 'muted small' }, 'Download:'), dl('color', 'svg'), dl('color', 'png'), dl('reverse', 'svg'), dl('reverse', 'png'), (function () { var sl = obj._slug || Object.keys(state.data.chapters || {}).filter(function (k) { return state.data.chapters[k] === obj; })[0]; return sl ? h('button', { type: 'button', class: 'btn-g', onclick: function () { state.printFor = sl; go('print'); } }, 'Print studio (flyers, banner, backdrop)') : null; })()),
          (function () { var slug = obj._slug || Object.keys(state.data.chapters || {}).filter(function (k) { return state.data.chapters[k] === obj; })[0]; if (!slug) return null; var url = String((state.data.settings || {}).siteUrl || 'https://gbmsf.org').replace(/\/+$/, '') + '/brand/' + slug + '/'; return h('p', { class: 'muted small', style: { marginTop: '.4rem' } }, 'For designers: all logo files are at ', h('a', { href: url, target: '_blank', rel: 'noopener' }, url.replace(/^https?:\/\//, '')), ' (updates by itself after you publish).'); })());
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
    var items = function () { return Object.keys(rs).map(function (k) { return { k: k, r: rs[k] }; }); };
    var byCat = function (a, b) { return String(a.r.category || '~').localeCompare(String(b.r.category || '~')) || String(a.r.collection || '').localeCompare(String(b.r.collection || '')) || (a.r.order || 999) - (b.r.order || 999) || String(a.r.title).localeCompare(String(b.r.title)); };
    var meta = function (r) { return [(r.category || 'No category') + (r.collection ? ' › ' + r.collection : ''), r.edition, (r.tags || []).join(', '), fromLabel(r.chapter)].filter(Boolean).join(' · '); };
    var open = function (x) { go('resources', x.k); };
    var bulkSet = function (fn, msg) { return function (xs) { xs.forEach(function (x) { fn(x.r); }); toast(msg.replace('N', xs.length)); }; };
    return top.concat([listKit({
      key: 'resources', noun: 'resources', items: items, id: function (x) { return x.k; },
      text: function (x) { var r = x.r; return [r.title, r.summary, r.category, r.collection, (r.tags || []).join(' '), r.edition, fromLabel(r.chapter)].join(' '); },
      placeholder: 'Search titles, topics, collections…',
      filters: [
        { k: 'cat', all: 'All categories', options: function () { return catsOf().map(function (c) { return [c, c]; }); }, test: function (x, v) { return x.r.category === v; } },
        { k: 'col', all: 'All collections', options: function () { return colsOf().map(function (c) { return [c, c]; }); }, test: function (x, v) { return x.r.collection === v; } },
        { k: 'from', all: 'From everyone', options: function () { return [['national', 'GBMSF National']].concat(chapterOptions()); }, test: function (x, v) { return (x.r.chapter || 'national') === v; } },
        { k: 'only', all: 'Everything', options: [['featured', 'Featured only'], ['draft', 'Drafts only']], test: function (x, v) { return v === 'featured' ? !!x.r.featured : !!x.r.draft; } }
      ],
      sorts: [['cat', 'By category', byCat], ['-cat', 'Category Z to A', cmpDesc(byCat), 1], ['title', 'Title A to Z', cmpText(function (x) { return x.r.title; })], ['-title', 'Title Z to A', cmpDesc(cmpText(function (x) { return x.r.title; })), 1],
        ['-upd', 'Recently updated', function (a, b) { return String(b.r.updated || '').localeCompare(String(a.r.updated || '')); }], ['upd', 'Least recently updated', function (a, b) { return String(a.r.updated || '').localeCompare(String(b.r.updated || '')); }, 1]],
      views: [['list', 'List', 'list'], ['table', 'Table', 'grid']],
      group: function (x) { return { k: x.r.category || '~', label: x.r.category || 'No category' }; }, groupLabel: 'By category', groupDefault: false, page: 40,
      bulk: [['★ Feature', bulkSet(function (r) { r.featured = true; }, 'Featured N resources.')],
        ['Unfeature', bulkSet(function (r) { r.featured = false; }, 'N resources no longer featured.')],
        ['Set category…', function (xs) { var v = prompt('Category for the selected resources (e.g. Discipleship):\n\nExisting: ' + catsOf().join(', ')); if (v == null || !v.trim()) return false; bulkSet(function (r) { r.category = v.trim(); }, 'Moved N resources.')(xs); }],
        ['Set collection…', function (xs) { var v = prompt('Collection for the selected resources (leave empty to take them out of a collection):\n\nExisting: ' + (colsOf().join(', ') || 'none yet')); if (v == null) return false; bulkSet(function (r) { r.collection = v.trim(); if (!r.collection) delete r.collection; }, 'Updated N resources.')(xs); }],
        ['Add topic…', function (xs) { var v = prompt('Topic to add (e.g. Prayer):'); if (!v || !v.trim()) return false; bulkSet(function (r) { r.tags = (r.tags || []).filter(function (t) { return t.toLowerCase() !== v.trim().toLowerCase(); }).concat([v.trim()]); }, 'Added the topic to N resources.')(xs); }]],
      empty: 'No resources yet.', none: h('span', { class: 'muted' }, 'Click "+ New resource" to add your first manual or study outline.'),
      render: function (view, list, kit) {
        if (view === 'table') return lkTable(list, [
          { l: 'Title', k: 'title', cell: function (x) { return h('b', { class: 'lk__title' }, (x.r.featured ? '★ ' : '') + x.r.title); } },
          { l: 'Category', k: 'cat', cell: function (x) { return (x.r.category || '') + (x.r.collection ? ' › ' + x.r.collection : ''); } },
          { l: 'From', cls: 'lk__hide-s', cell: function (x) { return fromLabel(x.r.chapter); } },
          { l: 'Updated', k: 'upd', cls: 'lk__hide-s', cell: function (x) { return x.r.updated ? U.fmtDate(x.r.updated, 'short') : ''; } },
          { l: 'Status', cell: function (x) { return x.r.draft ? h('span', { class: 'pill' }, 'Draft') : h('span', { class: 'pill pill--g' }, 'Live'); } }
        ], kit, open, function (x) { return x.r.draft ? 'is-dim' : ''; });
        return h('div', { class: 'rows' }, list.map(function (x) { var r = x.r; return h('div', { class: 'res-row' }, kit.check(x), h('button', { class: 'rowitem', onclick: function () { open(x); } }, h('b', null, (r.featured ? '★ ' : '') + r.title), h('span', { class: 'muted' }, meta(r)), r.draft ? h('span', { class: 'pill' }, 'Draft') : null)); }));
      }
    })]);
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
        var isAdv = f.k === 'advisers', titleOf = function () { return (isAdv ? PP.fullName(item) : item[f.item]) || (isAdv ? '(no one chosen yet)' : '(untitled)'); }, title = titleOf();
        var advNote = function (it) { return [PP.adviserRole(it), PP.ended(it) ? 'finished ' + it.to : ''].filter(Boolean).join(' · '); };
        var wayNote = function (it) { if (!it.url) return 'No link yet'; var vi = U.videoInfo(it.url); return !vi ? 'Not a web link' : vi.embed ? 'Plays on the page · ' + vi.site : 'Opens on ' + vi.site; };
        var sub = f.k === 'members' ? (item.name || 'Vacant: hidden on the site') : f.k === 'wayVideos' ? wayNote(item) : isAdv ? advNote(item) : '';
        var det = h('details', { class: 'list__item', open: open[i] || null, ontoggle: function () { open[i] = det.open; } },
          h('summary', null, h('span', { class: 'list__title' }, title), sub ? h('span', { class: 'list__sub' + (item.name ? '' : ' is-empty') }, sub) : null,
            h('span', { class: 'list__tools' },
              h('button', { type: 'button', class: 'icon-btn', title: 'Move up', onclick: function (e) { e.preventDefault(); if (i > 0) { list.splice(i - 1, 0, list.splice(i, 1)[0]); markDirty(); draw(); } } }, '↑'),
              h('button', { type: 'button', class: 'icon-btn', title: 'Move down', onclick: function (e) { e.preventDefault(); if (i < list.length - 1) { list.splice(i + 1, 0, list.splice(i, 1)[0]); markDirty(); draw(); } } }, '↓'),
              h('button', { type: 'button', class: 'icon-btn icon-btn--danger', title: 'Remove', onclick: function (e) { e.preventDefault(); if (confirm('Remove "' + title + '"?')) { list.splice(i, 1); markDirty(); draw(); } } }, '✕'))),
          form(f.fields, item, { onChange: function () { var s = det.querySelector('.list__title'); if (s) s.textContent = titleOf(); var sb = det.querySelector('.list__sub'); if (sb && f.k === 'members') { sb.textContent = item.name || 'Vacant: hidden on the site'; sb.classList.toggle('is-empty', !item.name); } if (sb && f.k === 'wayVideos') sb.textContent = wayNote(item); if (sb && isAdv) { sb.textContent = advNote(item); sb.classList.toggle('is-empty', !item.name); } } }));
        box.appendChild(det);
      });
      box.appendChild(h('button', { type: 'button', class: 'btn-s', onclick: function () { list.push({}); open[list.length - 1] = true; markDirty(); draw(); } }, (f.add || '+ Add ' + f.l.replace(/s$/, '').toLowerCase())));
    }
    draw();
    return h('div', { class: 'field field--list' }, h('span', { class: 'field__label' }, f.l), f.h ? h('span', { class: 'field__help' }, f.h) : null, box);
  }

  /* ---------- Lists that scale (1.33.0): search, filters, sort, views, groups, paging, bulk, remembered choices ---------- */
  var LKI = { grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>', list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>', photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="12" cy="10" r="3"/><path d="M6 19c1.5-3 3.5-4 6-4s4.5 1 6 4"/></svg>' };
  function pref(key, def) { var all = LS.get('prefs', {}); return all[key] == null ? def : all[key]; }
  function setPref(key, v) { var all = LS.get('prefs', {}); all[key] = v; LS.set('prefs', all); }
  /* opt: { key, items, id(item), text(item), placeholder, filters: [{ k, all, options: [[v, label]] or [[groupLabel, [[v,label]...]]], test(item, v) }],
     sorts: [[k, label, cmp]], views: [[k, label]], render(view, items, kit) -> node, group(item) -> { k, label, sub }, groupLabel,
     page: n, bulk: [[label, fn(items)]], empty, none, intro } */
  function listKit(opt) {
    state.lk = state.lk || {};
    var st = state.lk[opt.key] = state.lk[opt.key] || { q: '', f: {}, sel: {}, shown: 0 };
    (opt.filters || []).forEach(function (f) { if (st.f[f.k] == null) st.f[f.k] = f.def || ''; });
    var views = opt.views || [], sorts = opt.sorts || [];
    var view = pref(opt.key + '.view', views[0] && views[0][0]); if (!views.some(function (v) { return v[0] === view; })) view = views[0] && views[0][0];
    var sort = pref(opt.key + '.sort', sorts[0] && sorts[0][0]); if (!sorts.some(function (s) { return s[0] === sort; })) sort = sorts[0] && sorts[0][0];
    var grouped = opt.group ? pref(opt.key + '.grouped', opt.groupDefault !== false) : false;
    var closed = pref(opt.key + '.closed', {});
    var page = opt.page || 30;
    var body = h('div', { class: 'lk__body' }), bulkBar = h('div', { class: 'res-bulk lk__bulk', hidden: true }), count = h('span', { class: 'lk__count muted small', 'aria-live': 'polite' });
    var kit = { st: st, sort: function () { return sort; }, setSort: function (k) { if (k === sort) { k = k.charAt(0) === '-' ? k.slice(1) : '-' + k; if (!sorts.some(function (s) { return s[0] === k; })) return; } sort = k; setPref(opt.key + '.sort', k); sortSel.value = k; draw(); }, redraw: function () { draw(); }, check: check, selected: selected };
    function idOf(x) { return opt.id(x); }
    function match(x) {
      var q = st.q.trim().toLowerCase();
      if (q && !q.split(/\s+/).every(function (w) { return opt.text(x).toLowerCase().indexOf(w) > -1; })) return false;
      return (opt.filters || []).every(function (f) { var v = st.f[f.k]; return !v || f.test(x, v); });
    }
    function shown() {
      var s = sorts.filter(function (z) { return z[0] === sort; })[0];
      var list = opt.items().filter(match);
      if (s) list.sort(s[2]);
      return list;
    }
    function selected() { var all = opt.items(); return all.filter(function (x) { return st.sel[idOf(x)]; }); }
    function check(x) {
      if (!opt.bulk) return null;
      var cb = h('input', { type: 'checkbox', class: 'lk__cb', 'aria-label': 'Select', onclick: function (e) { e.stopPropagation(); }, onchange: function (e) { st.sel[idOf(x)] = e.target.checked; drawBulk(); } });
      cb.checked = !!st.sel[idOf(x)]; return cb;
    }
    function drawBulk() {
      if (!opt.bulk) return;
      var sel = selected(); bulkBar.innerHTML = '';
      bulkBar.hidden = !sel.length;
      if (!sel.length) return;
      bulkBar.appendChild(h('b', null, sel.length + ' selected'));
      opt.bulk.forEach(function (b) { bulkBar.appendChild(h('button', { type: 'button', class: 'btn-s', onclick: function () { var r = b[1](selected()); if (r !== false) { markDirty(); draw(); } } }, b[0])); });
      bulkBar.appendChild(h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { st.sel = {}; draw(); } }, 'Clear selection'));
    }
    function more(left, onMore) { return h('div', { class: 'lk__more' }, h('button', { type: 'button', class: 'btn-g', onclick: onMore }, 'Show ' + Math.min(left, page) + ' more'), h('span', { class: 'muted small' }, left + ' not shown yet')); }
    function draw() {
      var list = shown(), total = opt.items().length;
      body.innerHTML = '';
      count.textContent = list.length === total ? total + ' ' + (opt.noun || 'items') : list.length + ' of ' + total + ' ' + (opt.noun || 'items');
      var filtering = st.q.trim() || (opt.filters || []).some(function (f) { return st.f[f.k] && st.f[f.k] !== (f.def || ''); });
      clearBtn.hidden = !filtering;
      if (!list.length) {
        body.appendChild(h('div', { class: 'lk__empty' }, h('b', null, total ? 'Nothing matches.' : (opt.empty || 'Nothing here yet.')),
          total ? h('span', { class: 'muted' }, 'Try fewer words, or ', h('a', { href: '#', onclick: function (e) { e.preventDefault(); reset(); } }, 'clear the filters'), '.') : (opt.none || null)));
        drawBulk(); return;
      }
      if (grouped && opt.group) {
        var groups = [], by = {};
        list.forEach(function (x) { var g = opt.group(x); if (!by[g.k]) { by[g.k] = { k: g.k, label: g.label, sub: g.sub, items: [] }; groups.push(by[g.k]); } by[g.k].items.push(x); });
        if (opt.groupSort) groups.sort(opt.groupSort);
        var many = groups.length > 1;
        if (!many) { var g1 = groups[0], c1 = page, inner1 = h('div'); var fill1 = function () { inner1.innerHTML = ''; inner1.appendChild(opt.render(view, g1.items.slice(0, c1), kit)); if (g1.items.length > c1) inner1.appendChild(more(g1.items.length - c1, function () { c1 += page; fill1(); })); }; fill1(); body.appendChild(inner1); groups = []; }
        groups.forEach(function (g) {
          var isClosed = many && !filtering && !!closed[g.k];
          var cnt = g.shown || page;
          var inner = h('div', { class: 'lk__gbody' });
          var fill = function () { inner.innerHTML = ''; inner.appendChild(opt.render(view, g.items.slice(0, cnt), kit)); if (g.items.length > cnt) inner.appendChild(more(g.items.length - cnt, function () { cnt += page; fill(); })); };
          if (!isClosed) fill();
          body.appendChild(h('section', { class: 'lk__group' + (isClosed ? ' is-closed' : '') },
            h('button', { type: 'button', class: 'lk__ghead', 'aria-expanded': isClosed ? 'false' : 'true', onclick: function () { closed[g.k] = !isClosed; setPref(opt.key + '.closed', closed); draw(); } },
              h('span', { class: 'lk__chev' }, isClosed ? '▸' : '▾'), h('b', null, g.label), g.sub ? h('span', { class: 'muted small' }, g.sub) : null, h('span', { class: 'pill' }, String(g.items.length))),
            inner));
        });
        if (many) body.insertBefore(h('div', { class: 'lk__gtools' }, h('button', { type: 'button', class: 'linkbtn', onclick: function () { groups.forEach(function (g) { closed[g.k] = false; }); setPref(opt.key + '.closed', closed); draw(); } }, 'Open all'), ' · ', h('button', { type: 'button', class: 'linkbtn', onclick: function () { groups.forEach(function (g) { closed[g.k] = true; }); setPref(opt.key + '.closed', closed); draw(); } }, 'Fold all')), body.firstChild);
      } else {
        var n = Math.max(st.shown || 0, page);
        body.appendChild(opt.render(view, list.slice(0, n), kit));
        if (list.length > n) body.appendChild(more(list.length - n, function () { st.shown = n + page; draw(); }));
      }
      drawBulk();
    }
    function reset() { st.q = ''; qIn.value = ''; (opt.filters || []).forEach(function (f) { st.f[f.k] = f.def || ''; }); fSels.forEach(function (s, i) { s.value = st.f[opt.filters[i].k]; }); st.shown = 0; draw(); }
    var qIn = h('input', { type: 'search', class: 'lk__q', placeholder: opt.placeholder || 'Search…', 'aria-label': opt.placeholder || 'Search', oninput: function (e) { st.q = e.target.value; st.shown = 0; draw(); } }); qIn.value = st.q;
    var optionEls = function (options) { return options.map(function (o) { return Array.isArray(o[1]) ? h('optgroup', { label: o[0] }, o[1].map(function (x) { return h('option', { value: x[0] }, x[1]); })) : h('option', { value: o[0] }, o[1]); }); };
    var fSels = (opt.filters || []).map(function (f) {
      var s = h('select', { 'aria-label': f.all, onchange: function (e) { st.f[f.k] = e.target.value; st.shown = 0; draw(); } }, [h('option', { value: '' }, f.all)].concat(optionEls(typeof f.options === 'function' ? f.options() : f.options)));
      s.value = st.f[f.k]; if (s.value !== st.f[f.k]) { st.f[f.k] = ''; s.value = ''; } return s;
    });
    var sortSel = sorts.length > 1 ? h('select', { 'aria-label': 'Sort', class: 'lk__sort', onchange: function (e) { sort = e.target.value; setPref(opt.key + '.sort', sort); draw(); } }, sorts.filter(function (s) { return !s[3]; }).map(function (s) { return h('option', { value: s[0] }, s[1]); })) : h('span');
    if (sortSel.tagName === 'SELECT') { if (!sorts.filter(function (s) { return !s[3]; }).some(function (s) { return s[0] === sort; })) sortSel.appendChild(h('option', { value: sort, hidden: true }, (sorts.filter(function (s) { return s[0] === sort; })[0] || [])[1])); sortSel.value = sort; }
    var viewSeg = views.length > 1 ? h('div', { class: 'cal-seg lk__views', role: 'group', 'aria-label': 'View' }, views.map(function (v) { return h('button', { type: 'button', class: v[0] === view ? 'is-on' : '', 'aria-pressed': v[0] === view ? 'true' : 'false', onclick: function () { setPref(opt.key + '.view', v[0]); render(); } }, v[2] ? h('span', { class: 'ic', html: LKI[v[2]] || G.icons[v[2]] || '' }) : null, v[1]); })) : null;
    var groupBox = opt.group ? h('label', { class: 'lk__toggle' }, (function () { var c = h('input', { type: 'checkbox', onchange: function (e) { grouped = e.target.checked; setPref(opt.key + '.grouped', grouped); draw(); } }); c.checked = grouped; return c; })(), opt.groupLabel || 'Group') : null;
    var allBox = opt.bulk ? h('input', { type: 'checkbox', class: 'lk__cb', title: 'Select all shown', 'aria-label': 'Select all shown', onchange: function (e) { shown().forEach(function (x) { st.sel[idOf(x)] = e.target.checked; }); draw(); } }) : null;
    var clearBtn = h('button', { type: 'button', class: 'linkbtn', hidden: true, onclick: reset }, 'Clear filters');
    draw();
    var nOn = function () { return (opt.filters || []).filter(function (f) { return st.f[f.k] && st.f[f.k] !== (f.def || ''); }).length; };
    var bar = h('div', { class: 'lk__bar' + (st.optsOpen ? ' is-open' : '') });
    var fBtn = h('button', { type: 'button', class: 'btn-s btn-s--ghost lk__fbtn', 'aria-expanded': st.optsOpen ? 'true' : 'false', onclick: function () { st.optsOpen = !st.optsOpen; bar.classList.toggle('is-open', st.optsOpen); fBtn.setAttribute('aria-expanded', st.optsOpen ? 'true' : 'false'); } }, 'Filters' + (nOn() ? ' (' + nOn() + ')' : ''));
    [allBox, qIn, fBtn, h('div', { class: 'lk__opts' }, fSels, sortSel, groupBox, viewSeg), clearBtn, count].forEach(function (x) { if (x) bar.appendChild(x); });
    return h('div', { class: 'lk' }, bar, bulkBar, body);
  }
  /* Sortable table: cols [{ l, k (sort key or null), cls, cell(item) }] */
  function lkTable(items, cols, kit, onOpen, rowCls) {
    var cur = kit.sort(), desc = cur && cur.charAt(0) === '-', base = desc ? cur.slice(1) : cur;
    return h('div', { class: 'lk__tablewrap' }, h('table', { class: 'lk__table' },
      h('thead', null, h('tr', null, kit.check ? h('th', { class: 'lk__th-cb' }) : null, cols.map(function (c) {
        if (!c.k) return h('th', { class: c.cls || '' }, c.l);
        return h('th', { class: (c.cls || '') + ' is-sort' + (base === c.k ? ' is-on' : ''), 'aria-sort': base === c.k ? (desc ? 'descending' : 'ascending') : 'none' }, h('button', { type: 'button', onclick: function () { kit.setSort(base === c.k ? cur : c.k); } }, c.l, h('span', { class: 'lk__arrow' }, base === c.k ? (desc ? ' ↓' : ' ↑') : ' ↕')));
      }))),
      h('tbody', null, items.map(function (x) { return h('tr', { class: rowCls ? rowCls(x) : '', tabindex: 0, onclick: function () { onOpen(x); }, onkeydown: function (e) { if (e.key === 'Enter') onOpen(x); } }, kit.check ? h('td', { class: 'lk__td-cb' }, kit.check(x)) : null, cols.map(function (c) { return h('td', { class: c.cls || '', 'data-l': c.l }, c.cell(x)); })); }))));
  }
  var cmpText = function (f) { return function (a, b) { return String(f(a) || '').localeCompare(String(f(b) || ''), undefined, { numeric: true, sensitivity: 'base' }); }; };
  var cmpDesc = function (cmp) { return function (a, b) { return cmp(b, a); }; };
  /* Chapters as [university, [[slug, label]...]] groups for dropdowns, once there are many */
  function chapterOptions(prefix) {
    var list = chapters(), out = [];
    if (list.length <= 8) return list.map(function (c) { return [(prefix || '') + c._slug, 'GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : '')]; });
    var by = {};
    list.slice().sort(cmpText(function (c) { return c.shortName + ' ' + (c.campus || ''); })).forEach(function (c) { var u = c.shortName || '?'; if (!by[u]) { by[u] = []; out.push([u + (c.university ? ' · ' + c.university : ''), by[u]]); } by[u].push([(prefix || '') + c._slug, 'GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : '')]); });
    var singles = out.filter(function (g) { return g[1].length === 1; }), multi = out.filter(function (g) { return g[1].length > 1; });
    return multi.concat(singles.length ? [['One campus', singles.map(function (g) { return g[1][0]; })]] : []).sort(function (a, b) { return a[0] === 'One campus' ? 1 : b[0] === 'One campus' ? -1 : a[0].localeCompare(b[0]); });
  }
  function optionNodes(options) { return options.map(function (o) { return Array.isArray(o[1]) ? h('optgroup', { label: o[0] }, o[1].map(function (x) { return h('option', { value: x[0] }, x[1]); })) : h('option', { value: o[0] }, o[1]); }); }
  /* University filter options from the chapters */
  function uniOptions() { var seen = {}, out = []; chapters().forEach(function (c) { var k = c.shortName; if (k && !seen[k]) { seen[k] = 1; out.push([k, k + (c.university ? ' · ' + c.university : '')]); } }); return out.sort(cmpText(function (o) { return o[0]; })); }
  /* Health of a chapter, for badges and the "Needs attention" filter */
  function chapterHealth(c) {
    var t = today(), cc = state.data.chapters[c._slug || c.slug] || c, out = { badges: [], issues: 0 };
    var st = G.calendar.status(cc, t);
    var sess = cc.executives || [], cur = G.model.currentSession(sess, t), inc = sess.filter(function (s) { return G.model.isIncoming(s, sess, t); })[0];
    var mem = cur ? (cur.members || []) : [], named = mem.filter(function (m) { return m.name; }), withPhoto = named.filter(function (m) { return m.photo; });
    out.team = cur ? cur.session : ''; out.named = named.length; out.offices = mem.length; out.photos = withPhoto.length;
    out.onBreak = !!st.onBreak; out.resume = st.resume; out.kind = st.kind;
    var venueOk = cc.venue && cc.venue.name && !/to be confirmed/i.test(cc.venue.name);
    var ct = cc.contact || {}, contactOk = ct.phone || ct.whatsapp || ct.email || ct.instagram || ct.facebook;
    if (st.onBreak) out.badges.push([(st.kind === 'suspended' ? 'Suspended' : 'On break') + (st.resume ? ' · back ' + U.fmtDate(st.resume, 'dm') : ' · back TBA'), 'y']);
    if (!cur || !named.length) { out.badges.push(['No current team', 'r']); out.issues++; }
    else if (named.length < mem.length) out.badges.push([(mem.length - named.length) + ' vacant', '']);
    if (named.length && withPhoto.length < named.length) { out.badges.push([(named.length - withPhoto.length) + ' without photo', '']); }
    if (inc) out.badges.push(['Incoming ' + inc.session, 'b']);
    if (!venueOk) { out.badges.push(['No venue', 'r']); out.issues++; }
    if (!contactOk) { out.badges.push(['No contact', 'r']); out.issues++; }
    if (cc.featured) out.badges.push(['★ Featured', 'g']);
    out.venueOk = !!venueOk; out.contactOk = !!contactOk;
    return out;
  }
  function badges(list) { return h('span', { class: 'lk__badges' }, list.map(function (b) { return h('span', { class: 'pill' + (b[1] ? ' pill--' + b[1] : '') }, b[0]); })); }
  function chapterNm(c) { return c.shortName + (c.campus ? ' ' + c.campus : ''); }
  function uniGroup(c) { var multi = chapters().filter(function (x) { return x.shortName === c.shortName; }).length > 1; return multi ? { k: c.shortName, label: c.shortName, sub: (c.university || '') + ' · /' + U.slugify(c.shortName) + '/' } : { k: '~other', label: 'Other chapters', sub: 'One campus each' }; }
  /* Chapters at scale: cards or table, search, filters, status badges, grouped by university */
  function chaptersList() {
    var ci = G.model.campusInfo(chapters().map(function (c) { return Object.assign({ slug: c._slug }, c); }));
    var healthC = {}; var hl = function (c) { return healthC[c._slug] || (healthC[c._slug] = chapterHealth(c)); };
    var pathOf = function (c) { var i = ci[c._slug] || {}; return i.path || chapterPath(c._slug); };
    var open = function (c) { go('chapters', c._slug); };
    return listKit({
      key: 'chapters', noun: 'chapters', items: chapters, id: function (c) { return c._slug; },
      text: function (c) { return ['GBMSF', chapterNm(c), c.name, c.university, c.city, c.state, c.type === 'cell' ? 'cell' : 'campus', (c.alsoKnownAs || []).join(' '), c.venue && c.venue.name].join(' '); },
      placeholder: 'Search chapters, universities, towns…',
      filters: [
        { k: 'uni', all: 'All universities', options: uniOptions, test: function (c, v) { return c.shortName === v; } },
        { k: 'type', all: 'Campus and cell', options: [['campus', 'Campus fellowships'], ['cell', 'Cell fellowships']], test: function (c, v) { return (c.type || 'campus') === v; } },
        { k: 'state', all: 'All states', options: function () { return chapters().map(function (c) { return c.state; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort().map(function (s) { return [s, s]; }); }, test: function (c, v) { return c.state === v; } },
        { k: 'status', all: 'Any status', options: [['needs', 'Needs attention'], ['break', 'On break'], ['noteam', 'No current team'], ['nophoto', 'Photos missing'], ['incoming', 'Incoming team set'], ['novenue', 'No venue'], ['nocontact', 'No contact'], ['featured', 'Featured']],
          test: function (c, v) { var x = hl(c); return v === 'needs' ? x.issues > 0 : v === 'break' ? x.onBreak : v === 'noteam' ? !x.named : v === 'nophoto' ? x.photos < x.named : v === 'incoming' ? x.badges.some(function (b) { return /^Incoming/.test(b[0]); }) : v === 'novenue' ? !x.venueOk : v === 'nocontact' ? !x.contactOk : v === 'featured' ? !!c.featured : true; } }
      ],
      sorts: [['name', 'A to Z', cmpText(chapterNm)], ['-name', 'Z to A', cmpDesc(cmpText(chapterNm)), 1], ['uni', 'By university', cmpText(function (c) { return (c.university || c.shortName) + ' ' + chapterNm(c); }), 1], ['-uni', 'University Z to A', cmpDesc(cmpText(function (c) { return (c.university || c.shortName) + ' ' + chapterNm(c); })), 1],
        ['type', 'Campus first', cmpText(function (c) { return (c.type || 'campus') + chapterNm(c); }), 1], ['-type', 'Cell first', cmpDesc(cmpText(function (c) { return (c.type || 'campus') + chapterNm(c); })), 1],
        ['place', 'By town', cmpText(function (c) { return (c.state || '') + (c.city || '') + chapterNm(c); }), 1], ['-place', 'Town Z to A', cmpDesc(cmpText(function (c) { return (c.state || '') + (c.city || '') + chapterNm(c); })), 1],
        ['team', 'Team filled', function (a, b) { return hl(b).named - hl(a).named || chapterNm(a).localeCompare(chapterNm(b)); }, 1], ['-team', 'Team least filled', function (a, b) { return hl(a).named - hl(b).named || chapterNm(a).localeCompare(chapterNm(b)); }, 1],
        ['needs', 'Needs attention first', function (a, b) { return hl(b).issues - hl(a).issues || chapterNm(a).localeCompare(chapterNm(b)); }], ['-needs', 'Fewest issues first', function (a, b) { return hl(a).issues - hl(b).issues || chapterNm(a).localeCompare(chapterNm(b)); }, 1]],
      views: [['cards', 'Cards', 'grid'], ['table', 'Table', 'list']],
      group: uniGroup, groupLabel: 'By university', groupSort: function (a, b) { return (a.k === '~other') - (b.k === '~other') || a.label.localeCompare(b.label); }, page: 24,
      bulk: [['★ Feature', function (xs) { xs.forEach(function (c) { state.data.chapters[c._slug].featured = true; }); toast('Featured ' + xs.length + ' chapter' + (xs.length === 1 ? '' : 's') + ': always shown on the home page.'); }],
        ['Unfeature', function (xs) { xs.forEach(function (c) { delete state.data.chapters[c._slug].featured; }); toast(xs.length + ' no longer featured.'); }]],
      empty: 'No chapters yet.', none: h('span', { class: 'muted' }, 'Click "+ Add chapter" to add the first one.'),
      render: function (view, items, kit) {
        if (view === 'table') return lkTable(items, [
          { l: 'Chapter', k: 'name', cell: function (c) { return h('span', { class: 'lk__name' }, h('b', null, 'GBMSF ' + chapterNm(c)), h('small', { class: 'muted' }, pathOf(c))); } },
          { l: 'University', k: 'uni', cls: 'lk__hide-s', cell: function (c) { return c.university || c.name || ''; } },
          { l: 'Type', k: 'type', cell: function (c) { return c.type === 'cell' ? 'Cell' : 'Campus'; } },
          { l: 'Town', k: 'place', cls: 'lk__hide-s', cell: function (c) { return [c.city, c.state].filter(Boolean).join(', '); } },
          { l: 'Current team', k: 'team', cell: function (c) { var x = hl(c); return x.offices ? h('span', null, x.named + '/' + x.offices, h('small', { class: 'muted' }, ' · ' + x.photos + ' photo' + (x.photos === 1 ? '' : 's'))) : h('span', { class: 'muted' }, 'None'); } },
          { l: 'Status', k: 'needs', cell: function (c) { var b = hl(c).badges.filter(function (z) { return !/without photo|vacant/.test(z[0]); }); return b.length ? badges(b) : h('span', { class: 'pill pill--g' }, 'All set'); } }
        ], kit, open);
        return h('div', { class: 'cards lk__cards' }, items.map(function (c) {
          var x = hl(c);
          return h('div', { class: 'card card--btn lk__card', tabindex: 0, role: 'button', onclick: function () { open(c); }, onkeydown: function (e) { if (e.key === 'Enter') open(c); } },
            h('div', { class: 'lk__cardtop' }, h('div', { class: 'card__top', html: G.brand.chapterLockup(G.model.chapterLabel(c, (ci[c._slug] || {}).uniShort || c.shortName, (ci[c._slug] || {}).campus || ''), 'color') }), kit.check(c)),
            h('b', null, 'GBMSF ' + chapterNm(c)),
            h('span', { class: 'muted small' }, (c.type === 'cell' ? 'Cell' : 'Campus') + ' · ' + ([c.city, c.state].filter(Boolean).join(', ') || pathOf(c))),
            h('span', { class: 'small' }, x.offices ? 'Team ' + (x.team || '') + ': ' + x.named + ' of ' + x.offices + ' named' : 'No team yet'),
            badges(x.badges.filter(function (z) { return !/vacant/.test(z[0]); })),
            h('div', { class: 'row lk__cardact' },
              h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function (e) { e.stopPropagation(); go('calendar', c._slug); } }, 'Calendar'),
              h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function (e) { e.stopPropagation(); go('people', c._slug); } }, 'Executives')));
        }));
      }
    });
  }
  /* ---------- Executives as a photo grid (with a list toggle), one editor per person ---------- */
  function initials(n) { return String(n || '').replace(/^(pastor|pst\.?|dr\.?|rev\.?|mr\.?|mrs\.?|miss|bro\.?|sis\.?)\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
  function personPic(m) { return m.photo ? h('img', { src: mediaUrl(m.photo), alt: '', loading: 'lazy' }) : h('span', { class: 'pcard__ph' + (m.name ? '' : ' is-vacant') }, m.name ? initials(m.name) : '?'); }
  function personCard(m, sub, onOpen, extra) {
    return h('button', { type: 'button', class: 'pcard' + (m.name ? '' : ' pcard--vacant'), onclick: onOpen },
      h('span', { class: 'pcard__pic' }, personPic(m), m.name && !m.photo ? h('span', { class: 'pcard__flag' }, 'No photo') : null),
      h('span', { class: 'pcard__txt' }, h('b', null, m.name || 'Vacant'), h('span', { class: 'pcard__office' }, m.office || 'Office not set'), sub ? h('small', null, sub) : null), extra || null);
  }
  function teamViewSeg(onPick) {
    var v = pref('team.view', 'grid');
    return h('div', { class: 'cal-seg lk__views', role: 'group', 'aria-label': 'View' }, [['grid', 'Photos', 'photo'], ['list', 'List', 'list']].map(function (x) { return h('button', { type: 'button', class: x[0] === v ? 'is-on' : '', 'aria-pressed': x[0] === v ? 'true' : 'false', onclick: function () { setPref('team.view', x[0]); onPick(); } }, h('span', { class: 'ic', html: LKI[x[2]] }), x[1]); }));
  }
  function teamField(f, obj, ctx) {
    obj[f.k] = obj[f.k] || [];
    var list = obj[f.k], wrap = h('div', { class: 'field field--list team' });
    function draw() {
      wrap.innerHTML = '';
      var named = list.filter(function (m) { return m.name; }).length, pics = list.filter(function (m) { return m.name && m.photo; }).length;
      wrap.appendChild(h('div', { class: 'row row--between team__head' }, h('span', null, h('span', { class: 'field__label' }, f.l), h('span', { class: 'muted small' }, ' · ' + list.length + ' offices')), teamViewSeg(draw)));
      if (pref('team.view', 'grid') === 'list') { var lf = listField(f, obj, ctx); lf.removeChild(lf.firstChild); wrap.appendChild(lf); return; }
      wrap.appendChild(h('div', { class: 'pgrid' }, list.map(function (m, i) { var pr = personById(m.person), also = pr ? rowsOf(pr.id).filter(function (x) { return x.m !== m && x.s === obj; }).length : 0; return personCard(m, [m.level, pr ? pr.course : m.course, also ? 'also ' + also + ' more here' : ''].filter(Boolean).join(' · '), function () { editPerson(list, i, f.fields, draw); }, !m.person && m.name ? h('span', { class: 'pill pill--y pcard__when' }, 'Not linked') : null); }),
        h('button', { type: 'button', class: 'pcard pcard--add', onclick: function () { list.push({}); markDirty(); editPerson(list, list.length - 1, f.fields, draw); } }, h('span', { class: 'pcard__pic' }, h('span', { class: 'pcard__ph' }, '+')), h('span', { class: 'pcard__txt' }, h('b', null, 'Add an office')))));
    }
    draw();
    return wrap;
  }
  function editPerson(list, i, fields, done) {
    var ov, close = function () { ov.remove(); document.removeEventListener('keydown', esc); done(); };
    var esc = function (e) { if (e.key === 'Escape' && !document.querySelector('.pick:not(.pedit)')) close(); };
    function show() {
      var m = list[i]; if (!m) return close();
      var title = h('h2', { class: 'h3', style: { margin: 0, flex: 1 } }, (m.office || 'New office') + (m.name ? ': ' + m.name : ''));
      var box = h('div', { class: 'pick__box pedit__box' },
        h('div', { class: 'row' }, title, h('span', { class: 'muted small' }, (i + 1) + ' of ' + list.length), h('button', { type: 'button', class: 'btn-p', onclick: close }, 'Done')),
        form(fields, m, { onChange: function () { title.textContent = (m.office || 'New office') + (m.name ? ': ' + m.name : ''); }, redraw: function () { show(); } }),
        h('div', { class: 'row row--between pedit__foot' },
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'btn-g', disabled: i === 0 || null, onclick: function () { i--; show(); } }, '← Previous'),
            h('button', { type: 'button', class: 'btn-g', disabled: i >= list.length - 1 || null, onclick: function () { i++; show(); } }, 'Next →')),
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'btn-s btn-s--ghost', disabled: i === 0 || null, title: 'Show this office earlier on the team', onclick: function () { list.splice(i - 1, 0, list.splice(i, 1)[0]); i--; markDirty(); show(); } }, 'Move earlier'),
            h('button', { type: 'button', class: 'btn-s btn-s--ghost', disabled: i >= list.length - 1 || null, title: 'Show this office later on the team', onclick: function () { list.splice(i + 1, 0, list.splice(i, 1)[0]); i++; markDirty(); show(); } }, 'Move later'),
            h('button', { type: 'button', class: 'btn-s btn-s--danger', style: { marginTop: 0 }, onclick: function () { if (confirm('Remove "' + (m.office || 'this office') + '" from this team?')) { list.splice(i, 1); markDirty(); if (i >= list.length) i = list.length - 1; if (i < 0) close(); else show(); } } }, 'Remove'))));
      if (ov) ov.replaceChild(box, ov.firstChild); else { ov = h('div', { class: 'pick pedit', onclick: function (e) { if (e.target === ov) close(); } }, box); document.body.appendChild(ov); document.addEventListener('keydown', esc); }
      var first = box.querySelector('input[type=text]'); if (first && !m.office) first.focus();
    }
    show();
  }
  /* ---------- People records (1.35.0): one person, many roles ----------
     content/people.json holds each person once. An office row points to them with `person: id` and keeps a
     copy of the name and photo (synced here before every save). Same-name rows are never joined without
     the admin: they go on the "Possible duplicates" list. */
  var PP = G.people;
  function peopleData(d) { d = d || state.data; d.people = d.people || {}; d.people.people = d.people.people || []; d.people.notSame = d.people.notSame || []; return d.people; }
  function personById(id, d) { return id ? peopleData(d).people.filter(function (p) { return p.id === id; })[0] || null : null; }
  /* Every role: office rows in every team, then standing roles (1.55.0: patrons, advisers, mentors, coordinators).
     { m, i, s, sessions, owner, where, when }; standing ones also have kind, office, and s.session = their years. */
  function allRows(d) {
    d = d || state.data;
    var out = [], t = today(), L = d.leadership || {};
    var addTeam = function (owner, sessions, where) {
      var cur = G.model.currentSession(sessions || [], t);
      (sessions || []).forEach(function (s) {
        var when = G.model.isIncoming(s, sessions, t) ? 'incoming' : cur && cur.session === s.session ? 'current' : 'past';
        (s.members || []).forEach(function (m, i) { if (m) out.push({ m: m, i: i, s: s, sessions: sessions, when: when, where: where, owner: owner }); });
      });
    };
    addTeam('national', L.national, { slug: 'national', label: 'National', uni: '' });
    Object.keys(d.chapters || {}).forEach(function (k) { var c = d.chapters[k]; addTeam(k, c.executives, { slug: k, label: c.shortName + (c.campus ? ' ' + c.campus : ''), uni: c.shortName }); });
    var addStanding = function (kind, m, i, owner, where, office, now) {
      if (!m || !(m.person || String(m.name || '').trim())) return;
      out.push({ kind: kind, m: m, i: 1000 + i, s: { session: PP.years(m.from, m.to, now) }, sessions: [], when: now ? 'current' : 'past', where: where, owner: owner, office: office });
    };
    var nat = { slug: 'national', label: 'National', uni: '' };
    addStanding('grandPatron', L.grandPatron, 0, 'national', nat, 'National Grand Patron', true);
    (L.coordinators || []).forEach(function (m, i) { addStanding('coordinator', m, i + 1, 'national', nat, 'National Coordinator', !!m && (typeof m.current === 'boolean' ? m.current : !PP.ended(m))); });
    Object.keys(d.chapters || {}).forEach(function (k) {
      var c = d.chapters[k], w = { slug: k, label: c.shortName + (c.campus ? ' ' + c.campus : ''), uni: c.shortName };
      (c.advisers || []).forEach(function (m, i) { addStanding('adviser', m, i, k, w, PP.adviserRole(m), !PP.ended(m)); });
    });
    return out;
  }
  function officeOf(x) { return x.kind ? x.office : x.m.office || ''; }
  /* Newest first; a standing role held today comes before everything */
  function roleKey(x) { return x.kind && x.when === 'current' ? 9999 : x.kind ? U.sessionKey(x.m.to) || U.sessionKey(x.m.from) : U.sessionKey(x.s.session); }
  function roleText(x) { return [(officeOf(x) || '?') + ', ' + whereText(x), x.s.session].filter(Boolean).join(' '); }
  function openRole(x) {
    if (x.kind === 'adviser') { openSection('chapter', 'Patrons, advisers & mentors'); return go('chapters', x.owner); }
    if (x.kind) return go('people', 'coordinators');
    state.focusPerson = { owner: x.owner, session: x.s.session, i: x.i }; go('people', x.owner);
  }
  function rowsOf(id, d) { return allRows(d).filter(function (x) { return x.m.person === id; }); }
  function whereText(x) { return x.owner === 'national' ? 'National' + (!x.kind && x.m.group ? ' · ' + x.m.group : '') : 'GBMSF ' + x.where.label; }
  /* Keep each row's copy of name and photo in step with its person; details live on the person only */
  function syncPeople(d) {
    d = d || state.data;
    var P = peopleData(d), by = {}; P.people.forEach(function (p) { by[p.id] = p; });
    allRows(d).forEach(function (x) {
      var m = x.m, p = m.person && by[m.person];
      if (m.person && !p) { delete m.person; return; }
      if (!p) return;
      m.name = p.name || '';
      if (x.kind) { if (p.title) m.title = p.title; else delete m.title; }
      m.photo = m.sessionPhoto || p.photo || '';
      ['course', 'university', 'chapter'].forEach(function (k) { delete m[k]; });
      if (!m.sessionPhoto) delete m.sessionPhoto;
      if (!m.main) delete m.main;
    });
  }
  /* `standing` (adviser, coordinator, grandPatron): "Pastor Dr. Ada Obi" is saved as title "Pastor Dr." and name "Ada Obi" */
  /* Pictures at each stage (1.55.1): a finished role keeps the picture it had when the person's photo is changed.
     p.photos = their earlier photos, so any of them can be chosen for a role. */
  function photoChanged(p, old) {
    if (!old || old === p.photo) return [];
    p.photos = [old].concat(p.photos || []).filter(function (v, i, a) { return v && v !== p.photo && a.indexOf(v) === i; });
    var kept = rowsOf(p.id).filter(function (x) { return x.when === 'past' && !x.m.sessionPhoto; });
    kept.forEach(function (x) { x.m.sessionPhoto = old; });
    syncPeople(); markDirty();
    return kept;
  }
  function photosOf(p) {
    return [p.photo, p.pagePhoto].concat(p.photos || [], rowsOf(p.id).map(function (x) { return x.m.sessionPhoto; })).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
  }
  function rolePhoto(x, p, done) {
    choosePicture(p, { title: 'Picture: ' + (officeOf(x) || 'this role') + (x.s.session ? ', ' + x.s.session : ''), auto: p.photo, autoLabel: 'Latest photo', autoSub: 'Changes when their photo changes', chosen: x.m.sessionPhoto, set: function (v) { if (v) x.m.sessionPhoto = v; else delete x.m.sessionPhoto; }, done: done });
  }
  /* The main picture on their page (1.55.2): their latest role's picture, or one chosen here (p.pagePhoto). Same order as model.linkPeople. */
  function latestRolePhoto(p) {
    var rank = function (x) { return x.when !== 'current' ? 3 : x.kind && x.owner === 'national' ? 0 : !x.kind ? 1 : 2; };
    var r = rowsOf(p.id).filter(function (x) { return x.when !== 'incoming'; }).sort(function (a, b) { return rank(a) - rank(b) || roleKey(b) - roleKey(a) || (b.m.main ? 1 : 0) - (a.m.main ? 1 : 0) || (a.owner === 'national' ? -1 : 0) - (b.owner === 'national' ? -1 : 0) || a.i - b.i; })[0];
    return (r && r.m.sessionPhoto) || p.photo || '';
  }
  function pagePhotoRow(p, done) {
    var auto = latestRolePhoto(p);
    var open = function () { choosePicture(p, { title: 'Main picture on their page', auto: auto, autoLabel: 'Latest role', autoSub: 'Follows their latest role', chosen: p.pagePhoto, set: function (v) { if (v) p.pagePhoto = v; else delete p.pagePhoto; }, done: done }); };
    return h('div', { class: 'prole prole--page' }, h('span', { class: 'prole__star prole__star--none' }), h('button', { type: 'button', class: 'prole__pic', title: 'Main picture on their page', 'aria-label': 'Main picture on their page', onclick: open }, personPic({ name: p.name, photo: p.pagePhoto || auto })),
      h('button', { type: 'button', class: 'prole__go prole__go--page', onclick: open }, h('b', null, 'Main picture on their page'), h('small', null, p.pagePhoto ? 'Chosen by you. Tap to change' : 'From their latest role. Tap to choose another')));
  }
  function choosePicture(p, o) {
    var close = function () { ov.remove(); }, put = function (v) { o.set(v); syncPeople(); markDirty(); close(); o.done(); };
    var item = function (v, label, sub, on, pick) { return h('button', { type: 'button', class: 'pick__item' + (on ? ' pick__item--match' : ''), onclick: pick }, v ? h('img', { src: mediaUrl(v), alt: '' }) : h('span', { class: 'pcard__ph' }, initials(p.name)), h('b', null, label), h('small', null, sub)); };
    var ov = h('div', { class: 'pick', onclick: function (e) { if (e.target === ov) close(); } }, h('div', { class: 'pick__box' },
      h('div', { class: 'row' }, h('h2', { class: 'h3', style: { margin: 0, flex: 1 } }, o.title), h('button', { type: 'button', class: 'btn-g', onclick: close }, 'Cancel')),
      h('div', { class: 'pick__grid' }, item(o.auto, o.autoLabel, o.autoSub, !o.chosen, function () { put(''); }),
        photosOf(p).map(function (v) { return item(v, 'Keep this one', v === p.photo ? 'Stays, even if their photo changes' : 'Earlier photo', o.chosen === v, function () { put(v); }); })),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn-s', onclick: function () { pickPhoto(p.name, 0.8).then(function (rel) { if (rel) put(rel); }); } }, 'Upload another picture'),
        h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { choosePeoplePhoto(p.name).then(function (rel) { if (rel) put(rel); }); } }, 'Use a photo already on the site'))));
    document.body.appendChild(ov);
  }
  function newPerson(name, from, d, standing) {
    var P = peopleData(d), by = {}, t = standing ? PP.splitTitle(name) : null; P.people.forEach(function (p) { by[p.id] = p; });
    if (t) name = t.name;
    var p = { id: PP.newId(name, by), name: String(name || '').trim() };
    if (from) ['photo', 'course', 'university', 'chapter'].forEach(function (k) { if (from[k] && String(from[k]).trim()) p[k] = from[k]; });
    if (t && t.title) p.title = t.title;
    P.people.push(p);
    return p;
  }
  function linkRow(m, p, standing) {
    if (standing) {
      var own = m.name ? PP.splitTitle(m.name).title : '', row = String(m.title || '').trim();
      if (own && row.toLowerCase().slice(-own.length) === own.toLowerCase()) own = ''; // already in the title
      var full = [row, own].filter(Boolean).join(' ');
      if (full && (!p.title || (m.name && PP.key(m.name) === PP.key(p.name) && full.length > p.title.length))) p.title = full;
      if (standing === 'coordinator' && m.name && !m.slug) m.slug = U.slugify(m.name); // their web page keeps its address
      if (m.bio) { if (!p.bio) p.bio = m.bio; else if (p.bio.indexOf(m.bio) < 0) p.bio += '\n\n' + m.bio; }
      delete m.bio;
    }
    ['course', 'university', 'chapter'].forEach(function (k) { if (m[k] && !p[k]) p[k] = m[k]; });
    if (m.photo && !p.photo) p.photo = m.photo;
    else if (m.photo && p.photo && m.photo !== p.photo && !m.person) m.sessionPhoto = m.photo; // a different photo for that session stays with that session
    m.person = p.id; m.name = p.name;
  }
  /* Set up records for names that appear once (nothing joined). Names that look alike wait for review. */
  function setupPeople(d) {
    var P = peopleData(d), rows = allRows(d).filter(function (x) { return !x.m.person && String(x.m.name || '').trim(); }), n = 0;
    var bucket = {}, add = function (n, ref) { PP.blocks(n).forEach(function (b) { (bucket[b] = bucket[b] || []).push({ n: n, ref: ref }); }); };
    rows.forEach(function (x) { add(x.m.name, x); });
    P.people.forEach(function (p) { [p.name].concat(p.formerNames || []).forEach(function (n) { add(n, p); }); });
    rows.forEach(function (x) {
      var nm = x.m.name;
      var alike = PP.blocks(nm).some(function (b) { return (bucket[b] || []).some(function (o) { return o.ref !== x && PP.likeness(nm, o.n); }); });
      if (alike) return;
      var p = newPerson(nm, x.m, d, x.kind); linkRow(x.m, p, x.kind); n++;
    });
    if (n) syncPeople(d);
    return n;
  }
  /* Possible duplicates: groups of person records and not-yet-linked rows whose names look alike */
  function duplicates(d) {
    var P = peopleData(d), items = [];
    P.people.forEach(function (p) { items.push({ kind: 'person', p: p, name: p.name, names: [p.name].concat(p.formerNames || []), key: p.id }); });
    allRows(d).forEach(function (x) { if (!x.m.person && String(x.m.name || '').trim()) items.push({ kind: 'row', x: x, name: x.m.name, names: [x.m.name], key: 'row' }); });
    var not = {}; P.notSame.forEach(function (pr) { if (pr && pr.length === 2) { not[pr[0] + '|' + pr[1]] = 1; not[pr[1] + '|' + pr[0]] = 1; } });
    var sig = items.map(function (x) { return x.key + ':' + x.names.join('/'); }).join('|') + '#' + P.notSame.length;
    if (dupCache && dupCache.sig === sig && dupCache.d === d) return dupCache.out;
    var parent = items.map(function (x, i) { return i; }), find = function (i) { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    var how = {}, bucket = {}, pairs = {};
    items.forEach(function (x, i) { x.names.forEach(function (n) { PP.blocks(n).forEach(function (b) { (bucket[b] = bucket[b] || []).push(i); }); }); });
    Object.keys(bucket).forEach(function (b) { var l = bucket[b]; for (var u = 0; u < l.length; u++) for (var v = u + 1; v < l.length; v++) if (l[u] !== l[v]) pairs[Math.min(l[u], l[v]) + ',' + Math.max(l[u], l[v])] = 1; });
    Object.keys(pairs).forEach(function (pk) {
      var ij = pk.split(','), i = +ij[0], j = +ij[1];
      var a = items[i], b = items[j];
      if (a.kind === 'person' && b.kind === 'person' && not[a.key + '|' + b.key]) return;
      var l = ''; a.names.forEach(function (na) { b.names.forEach(function (nb) { var x = PP.likeness(na, nb); if (x === 'same' || (x && !l)) l = x; }); });
      if (!l) return;
      var ri = find(i), rj = find(j); if (ri !== rj) parent[rj] = ri;
      how[i + '|' + j] = l;
    });
    var groups = {};
    items.forEach(function (x, i) { var r = find(i); (groups[r] = groups[r] || []).push(x); });
    var out = Object.keys(groups).map(function (k) { return groups[k]; }).filter(function (g) { return g.length > 1; }).map(function (g) {
      var exact = g.every(function (x) { return PP.key(x.name) === PP.key(g[0].name); });
      return { items: g, exact: exact };
    });
    dupCache = { sig: sig, d: d, out: out };
    return out;
  }
  var dupCache = null;
  /* Join a group into one person. `keep` = the record whose details win (or null: the first with a photo) */
  function mergeGroup(group, keep, d) {
    d = d || state.data;
    var P = peopleData(d), recs = group.items.filter(function (x) { return x.kind === 'person'; }).map(function (x) { return x.p; });
    var target = keep || recs.filter(function (p) { return p.photo; })[0] || recs[0];
    if (!target) { var first = group.items.filter(function (x) { return x.m || x.x; })[0]; target = newPerson(first.x.m.name, first.x.m, d, first.x.kind); }
    group.items.forEach(function (x) {
      if (x.kind === 'row') { if (x.x.m.person !== target.id) linkRow(x.x.m, target, x.x.kind); return; }
      var p = x.p; if (p === target) return;
      if (p.bio && target.bio && target.bio.indexOf(p.bio) < 0) target.bio += '\n\n' + p.bio;
      if (p.photos || (p.photo && target.photo && p.photo !== target.photo)) target.photos = (target.photos || []).concat(p.photo || [], p.photos || []).filter(function (v, i, a) { return v && v !== target.photo && a.indexOf(v) === i; });
      ['title', 'photo', 'pagePhoto', 'course', 'university', 'chapter', 'bio', 'link'].forEach(function (k) { if (p[k] && !target[k]) target[k] = p[k]; });
      var fn = (target.formerNames || []).concat(p.formerNames || []); if (PP.key(p.name) !== PP.key(target.name)) fn.push(p.name);
      target.formerNames = fn.filter(function (v, i, a) { return v && a.indexOf(v) === i && PP.key(v) !== PP.key(target.name); }); if (!target.formerNames.length) delete target.formerNames;
      allRows(d).forEach(function (r) { if (r.m.person === p.id) { if (p.photo && p.photo !== target.photo && !r.m.sessionPhoto) r.m.sessionPhoto = p.photo; r.m.person = target.id; } });
      P.people.splice(P.people.indexOf(p), 1);
      P.notSame = P.notSame.map(function (pr) { return pr.map(function (id) { return id === p.id ? target.id : id; }); }).filter(function (pr) { return pr[0] !== pr[1]; });
    });
    syncPeople(d); markDirty();
    return target;
  }
  /* Different people with alike names: each gets their own record, remembered as not the same */
  function notSameGroup(group, d) {
    var P = peopleData(d), ids = [];
    group.items.forEach(function (x) {
      if (x.kind === 'person') { ids.push(x.p.id); return; }
      var p = newPerson(x.x.m.name, x.x.m, d, x.x.kind); linkRow(x.x.m, p, x.x.kind); ids.push(p.id);
    });
    for (var i = 0; i < ids.length; i++) for (var j = i + 1; j < ids.length; j++) P.notSame.push([ids[i], ids[j]]);
    syncPeople(d); markDirty();
  }
  /* People whose names match what is being typed, best first */
  function suggestPeople(q, skipId) {
    var t = String(q || '').trim(); if (t.length < 2) return [];
    return peopleData().people.filter(function (p) { return p.id !== skipId; }).map(function (p) {
      var names = [p.name].concat(p.formerNames || []), how = '';
      names.forEach(function (n) { var l = PP.likeness(t, n); if (l === 'same') how = 'same'; else if (!how && PP.typed(t, n)) how = 'typed'; else if (!how && l) how = 'close'; });
      return { p: p, how: how };
    }).filter(function (x) { return x.how; }).sort(function (a, b) { var o = { same: 0, typed: 1, close: 2 }; return o[a.how] - o[b.how] || a.p.name.localeCompare(b.p.name); }).slice(0, 6);
  }
  function rolesLine(id) {
    var rs = rowsOf(id).sort(function (a, b) { return roleKey(b) - roleKey(a); });
    if (!rs.length) return 'No roles yet';
    var r = rs[0]; return roleText(r) + (rs.length > 1 ? ' · +' + (rs.length - 1) + ' more' : '');
  }
  function personMini(p, sub, extra) {
    return h('div', { class: 'who__card' }, h('span', { class: 'who__pic' }, personPic(p)), h('span', { class: 'who__txt' }, h('b', null, PP.fullName(p) || 'No name'), h('small', null, sub || '')), extra || null);
  }
  /* The "Who holds this office?" field on an office row, and "Who is it?" on a standing role (f.standing) */
  function whoField(f, m, ctx) {
    var st = f.standing;
    var box = h('div', { class: 'field who' });
    var redraw = function () { syncPeople(); markDirty(); if (ctx && ctx.redraw) ctx.redraw(); else { draw(); if (ctx && ctx.onChange) ctx.onChange(f.k); } };
    function draw() {
      box.innerHTML = '';
      box.appendChild(h('span', { class: 'field__label' }, f.l));
      var p = personById(m.person);
      if (p) {
        var others = rowsOf(p.id).filter(function (x) { return x.m !== m; });
        box.appendChild(personMini(p, [[p.course, p.university].filter(Boolean).join(' · '), others.length ? 'Also ' + others.map(function (x) { return (officeOf(x) || '?') + (x.s.session && x.s.session !== (ctx && ctx.session) ? ' (' + x.s.session + ')' : ''); }).slice(0, 3).join(', ') + (others.length > 3 ? '…' : '') : ''].filter(Boolean).join(' · '),
          h('span', { class: 'row who__act' },
            h('button', { type: 'button', class: 'btn-s', onclick: function () { openPersonEditor(p.id, redraw); } }, 'Edit person'),
            h('button', { type: 'button', class: 'btn-g', onclick: function () { delete m.person; m.name = ''; m.photo = ''; delete m.sessionPhoto; delete m.main; if (st) { delete m.title; delete m.slug; } markDirty(); draw(); if (ctx && ctx.onChange) ctx.onChange(f.k); } }, 'Someone else'))));
        box.appendChild(h('span', { class: 'field__help' }, (st ? 'Title, photo and bio' : 'Photo, bio and details') + ' are saved once on the person and shared by all their roles.'));
        return;
      }
      if (String(m.name || '').trim()) { // an older row: name typed on the row, not linked yet
        var sug = suggestPeople(m.name);
        box.appendChild(personMini(m, 'Not linked to a person yet'));
        box.appendChild(h('div', { class: 'who__list' }, sug.map(function (x) {
          return h('button', { type: 'button', class: 'who__opt', onclick: function () { linkRow(m, x.p, st); redraw(); } }, h('b', null, 'Same as ' + x.p.name), h('small', null, (x.how === 'close' ? 'Similar name · ' : '') + rolesLine(x.p.id)));
        }), h('button', { type: 'button', class: 'who__opt who__opt--new', onclick: function () {
          var p2 = newPerson(m.name, m, null, st); linkRow(m, p2, st); redraw(); } }, h('b', null, sug.length ? 'A different person: make a new record' : 'Make a person record for ' + m.name))));
        return;
      }
      var q = h('input', { type: 'search', placeholder: 'Type their name…', autocomplete: 'off', class: 'who__q' });
      var list = h('div', { class: 'who__list' });
      var show = function () {
        list.innerHTML = ''; var t = q.value.trim(); if (t.length < 2) return;
        var sug = suggestPeople(t), same = sug.filter(function (x) { return x.how === 'same'; });
        sug.forEach(function (x) { list.appendChild(h('button', { type: 'button', class: 'who__opt', onclick: function () { linkRow(m, x.p, st); redraw(); } }, h('span', { class: 'who__pic who__pic--s' }, personPic(x.p)), h('span', null, h('b', null, x.p.name), h('small', null, (x.how === 'close' ? 'Similar name · ' : '') + rolesLine(x.p.id))), h('span', { class: 'pill pill--b' }, 'Use this person'))); });
        if (same.length) list.appendChild(h('p', { class: 'who__warn' }, 'Someone called ' + same[0].p.name + ' is already on record. Use them, unless this is a different person.'));
        list.appendChild(h('button', { type: 'button', class: 'who__opt who__opt--new', onclick: function () { var p3 = newPerson(t, null, null, st); linkRow(m, p3, st); redraw(); openPersonEditor(p3.id, redraw); } }, h('b', null, '+ New person called "' + t + '"')));
      };
      q.oninput = show;
      box.appendChild(q); box.appendChild(list);
      box.appendChild(h('span', { class: 'field__help' }, st ? 'Search first: a past executive is already on record. For someone new, type the name with title, e.g. Dr. Funmi Adeyemi.' : 'Leave empty if the office is vacant: it will not show on the website.'));
    }
    draw();
    return box;
  }
  /* One person: details once, every role they hold */
  function openPersonEditor(id, done) {
    var note = null, ov, close = function () { ov.remove(); document.removeEventListener('keydown', esc); syncPeople(); if (done) done(); };
    var esc = function (e) { if (e.key === 'Escape' && !document.querySelector('.pick:not(.pperson)')) close(); };
    function show() {
      var p = personById(id), lastPhoto = p && p.photo, top = ov ? ov.firstChild.scrollTop : 0, ovTop = ov ? ov.scrollTop : 0; if (!p) return close();
      var rows = rowsOf(id).sort(function (a, b) { return roleKey(b) - roleKey(a) || (a.owner === 'national' ? -1 : 0) - (b.owner === 'national' ? -1 : 0) || a.i - b.i; });
      var bySess = {}; rows.forEach(function (x) { if (!x.kind) (bySess[x.s.session] = bySess[x.s.session] || []).push(x); });
      var title = h('h2', { class: 'h3', style: { margin: 0, flex: 1 } }, p.name || 'New person');
      var roleRow = function (x) {
        var group = x.kind ? [] : bySess[x.s.session], isMain = x.m.main || (!group.some(function (y) { return y.m.main; }) && group[0] === x);
        return h('div', { class: 'prole' },
          group.length > 1 ? h('button', { type: 'button', class: 'prole__star' + (isMain ? ' is-on' : ''), title: isMain ? 'Main role this session' : 'Make this the main role this session', onclick: function () { group.forEach(function (y) { delete y.m.main; }); x.m.main = true; markDirty(); show(); } }, isMain ? '★' : '☆') : h('span', { class: 'prole__star prole__star--none' }),
          h('button', { type: 'button', class: 'prole__pic', title: 'Picture for this role', 'aria-label': 'Picture for ' + (officeOf(x) || 'this role'), onclick: function () { rolePhoto(x, p, show); } }, personPic({ name: p.name, photo: x.m.sessionPhoto || p.photo }), h('small', null, x.m.sessionPhoto ? 'Kept' : 'Latest')),
          h('button', { type: 'button', class: 'prole__go', onclick: function () { close(); openRole(x); } },
            h('span', { class: 'prole__ses' }, x.s.session || (x.when === 'current' ? 'Now' : 'Earlier')), h('b', null, officeOf(x) || 'Office not set'), h('small', null, whereText(x) + (x.when !== 'past' ? ' · ' + (x.when === 'current' ? 'current' : 'incoming') : ''))));
      };
      var schema = [
        { k: 'name', t: 'text', l: 'Full name', req: true, h: 'Changing it updates every team they are on.' },
        { k: 'title', t: 'text', l: 'Title (optional)', half: true, ph: 'e.g. Pastor, Dr.', h: 'Shown on their page, and wherever they serve as patron, adviser, mentor or coordinator.' },
        { k: 'photo', t: 'image', l: 'Latest photo', shot: 'executive', ratio: 0.8, h: 'Used for the roles they hold now. Finished roles keep the picture they had. To change one, tap its picture under Roles.' },
        { k: 'course', t: 'text', l: 'Course (optional)', half: true },
        { k: 'university', t: 'university', l: 'University (optional)', half: true },
        { k: 'chapter', t: 'chapter', l: 'Home chapter (optional)', half: true },
        { k: 'link', t: 'text', l: 'Public link (optional)', half: true, h: 'Only if they want it shown, e.g. their LinkedIn. No phone numbers.' },
        { k: 'bio', t: 'textarea', l: 'Bio (optional)', h: 'For their page on the website. One or two sentences is enough; leave an empty line to start a new paragraph.' },
        { k: 'formerNames', t: 'strings', l: 'Earlier names (optional)', h: 'Kept for searching in the console only. Not shown on the website.' }];
      var box = h('div', { class: 'pick__box pedit__box' },
        h('div', { class: 'row' }, title, h('span', { class: 'muted small' }, 'Web page: /people/' + p.id + '/'), h('button', { type: 'button', class: 'btn-p', onclick: close }, 'Done')),
        h('div', { class: 'proles' }, h('h3', { class: 'h4' }, 'Roles · ' + rows.length, Object.keys(bySess).some(function (k) { return bySess[k].length > 1; }) ? h('span', { class: 'muted small' }, '  ★ = main role, shown first on their card') : null), rows.length ? rows.map(roleRow) : h('p', { class: 'muted' }, 'No roles yet. Add them to an office on a team, or below.'),
          addRoleBox(p, show, close),
          rows.length ? pagePhotoRow(p, show) : null),
        note && note.length ? h('div', { class: 'notice-c' }, h('b', null, note.length === 1 ? '1 finished role keeps the earlier picture. ' : note.length + ' finished roles keep the earlier picture. '), h('button', { type: 'button', class: 'btn-s', onclick: function () { note.forEach(function (x) { delete x.m.sessionPhoto; }); note = null; syncPeople(); markDirty(); show(); } }, 'Use the new photo there too')) : null,
        h('h3', { class: 'h4', style: { margin: '.4rem 0 0' } }, 'Details'),
        form(schema, p, { onChange: function (k) { if (k === 'photo') { var kept = photoChanged(p, lastPhoto); if (kept.length) note = kept; show(); return; } if (k === 'name') title.textContent = p.name || 'New person'; } }),
        h('div', { class: 'row row--between pedit__foot' },
          h('button', { type: 'button', class: 'btn-g', onclick: function () { mergeInto(p, show); } }, 'Same person as someone else…'),
          rows.length ? h('span', { class: 'muted small' }, 'To remove a role, open it and choose "Someone else" or remove it.') :
            h('button', { type: 'button', class: 'btn-s btn-s--danger', style: { marginTop: 0 }, onclick: function () { if (confirm('Delete ' + (p.name || 'this person') + '? They have no roles.')) { var P = peopleData(); P.people.splice(P.people.indexOf(p), 1); P.notSame = P.notSame.filter(function (pr) { return pr.indexOf(p.id) < 0; }); markDirty(); close(); } } }, 'Delete person')));
      if (ov) ov.replaceChild(box, ov.firstChild); else { ov = h('div', { class: 'pick pedit pperson', onclick: function (e) { if (e.target === ov) close(); } }, box); document.body.appendChild(ov); document.addEventListener('keydown', esc); }
      box.scrollTop = top; ov.scrollTop = ovTop;
    }
    show();
  }
  /* Add a role from the person's side: pick a team, a session and an office (a vacant one, or a new one) */
  function addRoleBox(p, redraw, close) {
    var wrap = h('details', { class: 'prole-add' }, h('summary', null, '+ Add a role'));
    var teamSel = h('select', null, optionNodes([['national', 'National executives']].concat(chapterOptions())));
    var sessSel = h('select'), offSel = h('select'), newOff = h('input', { type: 'text', placeholder: 'Office, e.g. Welfare Secretary', hidden: true });
    var sessionsOf = function (o) { return o === 'national' ? (state.data.leadership.national || []) : ((state.data.chapters[o] || {}).executives || []); };
    var fillSess = function () { var ss = sessionsOf(teamSel.value).slice().sort(function (a, b) { return U.sessionKey(b.session) - U.sessionKey(a.session); }); sessSel.innerHTML = ''; ss.forEach(function (s, i) { sessSel.appendChild(h('option', { value: String(i) }, s.session || '(no name)')); }); sessSel._list = ss; sessSel.appendChild(h('option', { value: 'standing' }, teamSel.value === 'national' ? 'Coordinator or Grand Patron' : 'Patron, adviser or mentor')); fillOff(); };
    var standingOpts = function () { return teamSel.value !== 'national' ? [['mentor', 'Executive Mentor'], ['staff', 'Staff Adviser'], ['patron', 'Patron'], ['grand', 'Grand Patron (GBM pastor in the town)']] : [['coordinator', 'National Coordinator']].concat((state.data.leadership.grandPatron || {}).name ? [] : [['grandPatron', 'National Grand Patron']]); };
    var fillOff = function () { if (sessSel.value === 'standing') { offSel.innerHTML = ''; optionNodes(standingOpts()).forEach(function (o) { offSel.appendChild(o); }); newOff.hidden = true; return; } var s = (sessSel._list || [])[+sessSel.value]; offSel.innerHTML = ''; ((s && s.members) || []).forEach(function (m, i) { if (!m.person && !String(m.name || '').trim()) offSel.appendChild(h('option', { value: String(i) }, (m.office || 'Office') + ' (vacant)')); }); offSel.appendChild(h('option', { value: 'new' }, '+ A new office…')); newOff.hidden = offSel.value !== 'new'; };
    teamSel.onchange = fillSess; sessSel.onchange = fillOff; offSel.onchange = function () { newOff.hidden = offSel.value !== 'new'; };
    var addStandingRole = function () {
      var L = state.data.leadership, v = offSel.value, row;
      if (v === 'coordinator') { L.coordinators = L.coordinators || []; L.coordinators.unshift(row = { current: false, from: '', to: '', message: '' }); }
      else if (v === 'grandPatron') row = L.grandPatron = {};
      else { var c = state.data.chapters[teamSel.value]; c.advisers = c.advisers || []; c.advisers.push(row = { role: v }); }
      var kind = v === 'coordinator' || v === 'grandPatron' ? v : 'adviser';
      linkRow(row, p, kind); syncPeople(); markDirty();
      if (v === 'coordinator') { close(); go('people', 'coordinators'); toast('Added. Enter the years, and tick Current if they serve now.'); return; }
      toast('Added: ' + (v === 'grandPatron' ? 'National Grand Patron' : PP.adviserRole(row)) + '.'); redraw();
    };
    var add = h('button', { type: 'button', class: 'btn-s', onclick: function () {
      if (sessSel.value === 'standing') { addStandingRole(); return; }
      var s = (sessSel._list || [])[+sessSel.value]; if (!s) { toast('That team has no academic session yet. Start one in its Leaders page first.', 'warn'); return; }
      s.members = s.members || [];
      var m;
      if (offSel.value === 'new') { if (!newOff.value.trim()) { newOff.focus(); return; } m = { office: newOff.value.trim() }; if (teamSel.value === 'national') m.group = ''; s.members.push(m); }
      else m = s.members[+offSel.value];
      linkRow(m, p); syncPeople(); markDirty(); toast('Added: ' + m.office + ', ' + s.session + '.'); redraw();
    } }, 'Add role');
    wrap.appendChild(h('div', { class: 'row prole-add__row' }, teamSel, sessSel, offSel, newOff, add));
    fillSess();
    return wrap;
  }
  function mergeInto(p, redraw) {
    var name = prompt('Type the other person\'s name (the one to join into ' + p.name + '):'); if (!name) return;
    var sug = suggestPeople(name, p.id); if (!sug.length) { toast('No one by that name.', 'warn'); return; }
    var o = sug[0].p;
    if (!confirm('Join "' + o.name + '" (' + rolesLine(o.id) + ') into "' + p.name + '"?\n\nTheir roles move to ' + p.name + ' and the duplicate record is removed. You can still discard changes before publishing.')) return;
    mergeGroup({ items: [{ kind: 'person', p: p }, { kind: 'person', p: o }] }, p); redraw();
  }
  /* Review list: likely duplicates, joined only when the admin says so */
  function duplicatesView() {
    var groups = duplicates();
    var exact = groups.filter(function (g) { return g.exact; });
    var entry = function (x) {
      if (x.kind === 'person') { var rs = rowsOf(x.p.id); return personMini(x.p, rs.length ? rs.map(roleText).join(' · ') : 'No roles'); }
      return personMini(x.x.m, roleText(x.x) + ' · not linked yet');
    };
    var card = function (g) {
      var recs = g.items.filter(function (x) { return x.kind === 'person'; });
      var keep = null, keepSel = recs.length > 1 ? h('select', { onchange: function (e) { keep = recs[+e.target.value].p; } }, recs.map(function (x, i) { return h('option', { value: String(i) }, 'Keep name and photo of: ' + x.p.name + (x.p.photo ? ' (has photo)' : '')); })) : null;
      if (keepSel) keep = recs[0].p;
      var names = g.items.map(function (x) { return x.name; }).filter(function (v, i, a) { return a.indexOf(v) === i; }), keepName = names[0];
      if (!recs.length && names.length > 1) keepSel = h('select', { onchange: function (e) { keepName = e.target.value; } }, names.map(function (n) { return h('option', { value: n }, 'Spell the name: ' + n); }));
      return h('section', { class: 'panel dup' }, h('div', { class: 'row row--between' }, h('b', null, g.exact ? 'Same name' : 'Similar names'), h('span', { class: 'muted small' }, g.items.length + ' entries')),
        h('div', { class: 'dup__list' }, g.items.map(entry)), keepSel,
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn-p', onclick: function () { var t = mergeGroup(g, keep); if (!recs.length && keepName) keepName = g.items.some(function (x) { return x.kind === 'row' && x.x.kind && x.name === keepName; }) ? PP.splitTitle(keepName).name : keepName; if (!recs.length && keepName && t.name !== keepName) { t.formerNames = (t.formerNames || []).concat([t.name]); t.name = keepName; syncPeople(); } toast('Joined into ' + t.name + '. Publish to put it live.'); render(); } }, 'Same person: join'),
          h('button', { type: 'button', class: 'btn-g', onclick: function () { notSameGroup(g); toast('Kept apart. They won\'t be suggested again.'); render(); } }, 'Not the same')));
    };
    return [h('p', { class: 'muted' }, groups.length ? 'These names look alike. Join entries that are the same person, so their roles show together and their photo is shared. Nothing is joined until you say so.' : 'No possible duplicates. Everyone is one person on record.'),
      exact.length > 1 ? h('button', { class: 'btn-s', onclick: function () { if (!confirm('Join all ' + exact.length + ' groups with exactly the same name?\n\nCheck the list first: two different people can share a name.')) return; exact.forEach(function (g) { mergeGroup(g, null); }); toast(exact.length + ' groups joined. Publish to put it live.'); render(); } }, 'Join all ' + exact.length + ' exact matches') : null,
      groups.map(card)];
  }
  /* Everyone: each person once (with all their roles), plus offices not linked yet and vacant offices */
  function everyone() {
    var out = [], byP = {};
    allRows().forEach(function (x) {
      if (x.m.person && personById(x.m.person)) { var it = byP[x.m.person]; if (!it) out.push(it = byP[x.m.person] = { kind: 'person', p: personById(x.m.person), rows: [] }); it.rows.push(x); }
      else out.push({ kind: String(x.m.name || '').trim() ? 'row' : 'vacant', rows: [x], x: x });
    });
    peopleData().people.forEach(function (p) { if (!byP[p.id]) out.push({ kind: 'person', p: p, rows: [] }); });
    out.forEach(function (it) {
      it.rows.sort(function (a, b) { var o = { current: 0, incoming: 1, past: 2 }; return o[a.when] - o[b.when] || U.sessionKey(b.s.session) - U.sessionKey(a.s.session) || (a.m.main ? -1 : 0) - (b.m.main ? -1 : 0) || (a.owner === 'national' ? -1 : 0) - (b.owner === 'national' ? -1 : 0) || a.i - b.i; });
      it.top = it.rows[0] || null;
      it.name = it.kind === 'person' ? it.p.name : it.x.m.name || '';
      it.photo = it.kind === 'person' ? it.p.photo : it.x.m.photo;
      it.label = it.top ? (it.top.owner === 'national' ? 'National' : 'GBMSF ' + it.top.where.label) : 'No roles';
    });
    return out;
  }
  function everyoneView() {
    var all = null, items = function () { return all || (all = everyone()); };
    var sessOpts = function () { return allRows().filter(function (x) { return !x.kind; }).map(function (x) { return x.s.session; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort().reverse().map(function (s) { return [s, s]; }); };
    var open = function (it) {
      if (it.kind === 'person') return openPersonEditor(it.p.id, function () { all = null; render(); });
      openRole(it.x);
    };
    var any = function (it, fn) { return it.rows.some(fn); };
    var whenLabel = { current: 'Current', incoming: 'Incoming', past: 'Past' };
    var office = function (it) { return it.top ? officeOf(it.top) : ''; };
    var sub = function (it) { if (!it.top) return 'No roles yet'; var more = it.rows.length - 1; return it.label + (it.top.s.session ? ' · ' + it.top.s.session : '') + (more > 0 ? ' · +' + more + ' more role' + (more > 1 ? 's' : '') : '') + (it.kind === 'row' ? ' · not linked' : ''); };
    var dupN = duplicates().length;
    return [dupN ? h('div', { class: 'notice-c' }, h('b', null, dupN + ' possible duplicate' + (dupN > 1 ? 's' : '')), ' Some names look alike. ', h('button', { type: 'button', class: 'btn-s', onclick: function () { go('people', 'duplicates'); } }, 'Review')) : null, listKit({
      key: 'everyone', noun: 'people', items: items, id: function (it) { return it.kind === 'person' ? 'p:' + it.p.id : it.x.owner + '|' + it.x.s.session + '|' + it.x.i; },
      text: function (it) { return [it.name, it.kind === 'person' ? (it.p.formerNames || []).join(' ') : '', it.kind === 'person' ? [it.p.title, it.p.course, it.p.university].join(' ') : ''].concat(it.rows.map(function (x) { return [officeOf(x), x.m.group, x.where.label, x.where.uni, x.m.university, x.m.course, x.m.level, x.s.session].join(' '); })).join(' '); },
      placeholder: 'Search names, offices, courses…',
      filters: [
        { k: 'sess', all: 'All sessions', def: 'current', options: function () { return [['current', 'Serving now'], ['incoming', 'Incoming teams'], ['Academic session', sessOpts()]]; }, test: function (it, v) { return any(it, function (x) { return v === 'current' || v === 'incoming' ? x.when === v : x.s.session === v; }); } },
        { k: 'uni', all: 'All universities', options: uniOptions, test: function (it, v) { return any(it, function (x) { return x.where.uni === v; }); } },
        { k: 'ch', all: 'All chapters + national', options: function () { return [['national', 'National executives']].concat(chapterOptions()); }, test: function (it, v) { return any(it, function (x) { return x.owner === v; }); } },
        { k: 'show', all: 'People and vacant offices', def: 'named', options: [['named', 'People only'], ['nophoto', 'People with no photo'], ['photo', 'People with a photo'], ['multi', 'People with more than one role'], ['unlinked', 'Not linked to a person yet'], ['vacant', 'Vacant offices']],
          test: function (it, v) { var named = it.kind !== 'vacant'; return v === 'named' ? named : v === 'nophoto' ? named && !it.photo : v === 'photo' ? named && !!it.photo : v === 'multi' ? it.rows.length > 1 : v === 'unlinked' ? it.kind === 'row' : it.kind === 'vacant'; } }
      ],
      sorts: [['team', 'By chapter', function (a, b) { var ao = a.top ? a.top.owner : 'zz', bo = b.top ? b.top.owner : 'zz'; return (ao === 'national' ? -1 : 0) - (bo === 'national' ? -1 : 0) || a.label.localeCompare(b.label) || (a.top && b.top ? a.top.i - b.top.i : 0); }],
        ['name', 'Name A to Z', cmpText(function (it) { return it.name || '~'; })], ['-name', 'Name Z to A', cmpDesc(cmpText(function (it) { return it.name || ''; })), 1],
        ['office', 'Office', cmpText(office)], ['-office', 'Office Z to A', cmpDesc(cmpText(office)), 1],
        ['-team', 'Chapter Z to A', cmpDesc(cmpText(function (it) { return it.label; })), 1],
        ['sess', 'Newest session', function (a, b) { return (b.top ? U.sessionKey(b.top.s.session) : 0) - (a.top ? U.sessionKey(a.top.s.session) : 0) || a.label.localeCompare(b.label); }], ['-sess', 'Oldest session', function (a, b) { return (a.top ? U.sessionKey(a.top.s.session) : 0) - (b.top ? U.sessionKey(b.top.s.session) : 0) || a.label.localeCompare(b.label); }, 1]],
      views: [['grid', 'Photos', 'photo'], ['table', 'Table', 'list']],
      group: function (it) { return { k: it.top ? it.top.owner : 'none', label: it.label === 'National' ? 'National executives' : it.label, sub: '' }; }, groupLabel: 'By chapter', groupDefault: false, page: 48,
      empty: 'No one entered yet.',
      render: function (view, list, kit) {
        if (view === 'table') return lkTable(list, [
          { l: '', cls: 'lk__pic', cell: function (it) { return h('span', { class: 'lk__avatar' }, personPic({ name: it.name, photo: it.photo })); } },
          { l: 'Name', k: 'name', cell: function (it) { return it.name ? h('b', null, it.name) : h('i', { class: 'muted' }, 'Vacant'); } },
          { l: 'Office', k: 'office', cell: function (it) { return office(it) + (it.rows.length > 1 ? ' (+' + (it.rows.length - 1) + ')' : ''); } },
          { l: 'Chapter', k: 'team', cell: function (it) { return it.label; } },
          { l: 'Session', k: 'sess', cell: function (it) { return it.top ? h('span', null, it.top.s.session + ' ', it.top.when !== 'past' ? h('span', { class: 'pill' + (it.top.when === 'current' ? ' pill--r' : ' pill--y') }, whenLabel[it.top.when]) : null) : ''; } },
          { l: 'Course', cls: 'lk__hide-s', cell: function (it) { return it.kind === 'person' ? [it.top && it.top.m.level, it.p.course].filter(Boolean).join(' · ') : [it.x.m.level, it.x.m.course].filter(Boolean).join(' · '); } }
        ], kit, open);
        return h('div', { class: 'pgrid' }, list.map(function (it) { return personCard({ name: it.name, photo: it.photo, office: office(it) }, sub(it), function () { open(it); }, it.top && it.top.when === 'incoming' ? h('span', { class: 'pill pill--y pcard__when' }, 'Incoming') : it.rows.length > 1 ? h('span', { class: 'pill pcard__when' }, it.rows.length + ' roles') : null); }));
      }
    })];
  }

  /* ---------- Blog at scale ---------- */
  function postStatus(p) { return p.draft ? 'draft' : String(p.date || '') > today() ? 'scheduled' : 'live'; }
  function fromLabel(slug) { var c = slug && slug !== 'national' && state.data.chapters[slug]; return c ? 'GBMSF ' + chapterNm(c) : slug && slug !== 'national' ? slug.toUpperCase() : 'National'; }
  function writers(p) { return (p.authors || []).map(function (a) { return a.name; }).filter(Boolean).join(', '); }
  function tagsOf(v) { return Array.isArray(v) ? v : v ? String(v).replace(/^\[|\]$/g, '').split(',').map(function (t) { return t.trim().replace(/^"|"$/g, ''); }).filter(Boolean) : []; }
  function blogList() {
    var posts = state.data.posts;
    var items = function () { return Object.keys(posts).map(function (k) { return { k: k, p: posts[k] }; }); };
    var open = function (x) { go('blog', x.k); };
    var stPill = function (p) { var s = postStatus(p); return s === 'draft' ? h('span', { class: 'pill' }, 'Draft') : s === 'scheduled' ? h('span', { class: 'pill pill--y' }, 'Scheduled · ' + U.fmtDate(p.date, 'dm')) : h('span', { class: 'pill pill--g' }, 'Live'); };
    var byDate = function (a, b) { return String(b.p.date || '').localeCompare(String(a.p.date || '')) || String(a.p.title).localeCompare(String(b.p.title)); };
    return listKit({
      key: 'blog', noun: 'posts', items: items, id: function (x) { return x.k; },
      text: function (x) { var p = x.p; return [p.title, p.summary, tagsOf(p.tags).join(' '), writers(p), (p.authors || []).map(function (a) { return a.role; }).join(' '), fromLabel(p.chapter), p.date].join(' '); },
      placeholder: 'Search titles, writers, tags…',
      filters: [
        { k: 'from', all: 'From everyone', options: function () { return [['national', 'GBMSF National']].concat(chapterOptions()); }, test: function (x, v) { return (x.p.chapter || 'national') === v; } },
        { k: 'uni', all: 'All universities', options: uniOptions, test: function (x, v) { var c = state.data.chapters[x.p.chapter]; return !!c && c.shortName === v; } },
        { k: 'st', all: 'Any status', options: [['live', 'Live on the website'], ['scheduled', 'Scheduled'], ['draft', 'Drafts']], test: function (x, v) { return postStatus(x.p) === v; } },
        { k: 'year', all: 'Any year', options: function () { return items().map(function (x) { return String(x.p.date || '').slice(0, 4); }).filter(function (y, i, a) { return y && a.indexOf(y) === i; }).sort().reverse().map(function (y) { return [y, y]; }); }, test: function (x, v) { return String(x.p.date || '').slice(0, 4) === v; } },
        { k: 'tag', all: 'Any tag', options: function () { var t = {}; items().forEach(function (x) { tagsOf(x.p.tags).forEach(function (g) { t[g] = 1; }); }); return Object.keys(t).sort().map(function (g) { return [g, g]; }); }, test: function (x, v) { return tagsOf(x.p.tags).indexOf(v) > -1; } }
      ],
      sorts: [['-date', 'Newest first', byDate], ['date', 'Oldest first', cmpDesc(byDate)], ['title', 'Title A to Z', cmpText(function (x) { return x.p.title; })], ['-title', 'Title Z to A', cmpDesc(cmpText(function (x) { return x.p.title; })), 1],
        ['from', 'By chapter', function (a, b) { return fromLabel(a.p.chapter).localeCompare(fromLabel(b.p.chapter)) || byDate(a, b); }], ['-from', 'Chapter Z to A', function (a, b) { return fromLabel(b.p.chapter).localeCompare(fromLabel(a.p.chapter)) || byDate(a, b); }, 1],
        ['st', 'Drafts first', function (a, b) { var o = { draft: 0, scheduled: 1, live: 2 }; return o[postStatus(a.p)] - o[postStatus(b.p)] || byDate(a, b); }, 1], ['-st', 'Live first', function (a, b) { var o = { draft: 0, scheduled: 1, live: 2 }; return o[postStatus(b.p)] - o[postStatus(a.p)] || byDate(a, b); }, 1]],
      views: [['list', 'List', 'list'], ['table', 'Table', 'grid']],
      group: function (x) { var d = String(x.p.date || ''); return { k: d.slice(0, 7) || 'none', label: d ? U.MONTHS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : 'No date', sub: '' }; }, groupLabel: 'By month', groupDefault: false, page: 40,
      bulk: [
        ['Make draft', function (xs) { xs.forEach(function (x) { x.p.draft = true; }); toast(xs.length + ' post' + (xs.length === 1 ? '' : 's') + ' set as draft. Publish to take them off the website.'); }],
        ['Put live', function (xs) { xs.forEach(function (x) { delete x.p.draft; }); toast(xs.length + ' post' + (xs.length === 1 ? '' : 's') + ' will show after you publish (future dates wait for their day).'); }],
        ['Move to…', function (xs) { var opts = [['national', 'GBMSF National']].concat(chapters().map(function (c) { return [c._slug, 'GBMSF ' + chapterNm(c)]; })); var v = prompt('Move ' + xs.length + ' post(s) to which chapter? Type its short name, e.g. LAUTECH or UNIOSUN Osogbo, or National.'); if (!v) return false; var t = v.trim().toLowerCase().replace(/^gbmsf\s+/, ''); var hit = opts.filter(function (o) { return o[1].toLowerCase().replace(/^gbmsf\s+/, '') === t || o[0] === U.slugify(t); })[0]; if (!hit) { toast('No chapter called "' + v + '".', 'warn'); return false; } xs.forEach(function (x) { x.p.chapter = hit[0]; }); toast('Moved ' + xs.length + ' to ' + hit[1] + '.'); }],
        ['Add tag…', function (xs) { var v = prompt('Tag to add (e.g. Testimony):'); if (!v || !v.trim()) return false; xs.forEach(function (x) { x.p.tags = tagsOf(x.p.tags).filter(function (t) { return t.toLowerCase() !== v.trim().toLowerCase(); }).concat([v.trim()]); }); toast('Tag added to ' + xs.length + '.'); }]],
      empty: 'No posts yet.', none: h('span', { class: 'muted' }, 'Click "+ New post" to write the first one.'),
      render: function (view, list, kit) {
        if (view === 'table') return lkTable(list, [
          { l: 'Title', k: 'title', cell: function (x) { return h('b', { class: 'lk__title' }, x.p.title || x.k); } },
          { l: 'From', k: 'from', cell: function (x) { return fromLabel(x.p.chapter); } },
          { l: 'Date', k: 'date', cell: function (x) { return x.p.date ? U.fmtDate(x.p.date, 'short') : ''; } },
          { l: 'Writers', cls: 'lk__hide-s', cell: function (x) { return writers(x.p); } },
          { l: 'Status', k: 'st', cell: function (x) { return stPill(x.p); } }
        ], kit, open, function (x) { return x.p.draft ? 'is-dim' : ''; });
        return h('div', { class: 'rows' }, list.map(function (x) { var p = x.p;
          return h('div', { class: 'res-row' }, kit.check(x), h('button', { class: 'rowitem lk__post', onclick: function () { open(x); } },
            p.cover ? h('img', { class: 'lk__thumb', src: mediaUrl(p.cover), alt: '', loading: 'lazy' }) : h('span', { class: 'lk__thumb lk__thumb--none', html: G.icons.book }),
            h('span', { class: 'lk__postmain' }, h('b', null, p.title || x.k), h('span', { class: 'muted small' }, [U.fmtDate(p.date, 'short'), fromLabel(p.chapter), writers(p), tagsOf(p.tags).join(', ')].filter(Boolean).join(' · '))),
            stPill(p))); }));
      }
    });
  }
  /* ---------- All programmes (national and chapter one-off events) ---------- */
  function programmesList() {
    var t = today();
    var items = function () { return allEvents().map(function (e, i) { return { e: e, i: i }; }); };
    var when = function (e) { return !e.date ? 'tba' : (e.endDate || e.date) < t ? 'past' : 'upcoming'; };
    var open = function (x) { x.e._slugLocked = true; go('events', x.i); };
    var byDate = function (a, b) { return String(a.e.date || '9999').localeCompare(String(b.e.date || '9999')) || String(a.e.title).localeCompare(String(b.e.title)); };
    var stPill = function (e) { return e.cancelled ? h('span', { class: 'pill pill--r' }, 'Cancelled') : when(e) === 'tba' ? h('span', { class: 'pill pill--y' }, 'Date to be announced') : when(e) === 'past' ? h('span', { class: 'pill' }, 'Past') : h('span', { class: 'pill pill--g' }, 'Coming up'); };
    return listKit({
      key: 'programmes', noun: 'programmes', items: items, id: function (x) { return x.e.slug || x.e.title + '|' + x.e.date; },
      text: function (x) { var e = x.e; return [e.title, e.venue, e.summary, e.theme, fromLabel(isNatEv(e) ? 'national' : e.chapter), e.date].join(' '); },
      placeholder: 'Search programmes, venues…',
      filters: [
        { k: 'when', all: 'Any time', def: 'upcoming', options: [['upcoming', 'Coming up'], ['tba', 'No date yet'], ['past', 'Past']], test: function (x, v) { return when(x.e) === v; } },
        { k: 'from', all: 'National and chapters', options: function () { return [['national', 'National only']].concat(chapterOptions()); }, test: function (x, v) { return v === 'national' ? isNatEv(x.e) : x.e.chapter === v; } },
        { k: 'uni', all: 'All universities', options: uniOptions, test: function (x, v) { var c = state.data.chapters[x.e.chapter]; return !!c && c.shortName === v; } },
        { k: 'reg', all: 'Any', options: [['reg', 'With registration link'], ['cancelled', 'Cancelled']], test: function (x, v) { return v === 'reg' ? !!(x.e.registrationUrl) : !!x.e.cancelled; } }
      ],
      sorts: [['date', 'Soonest first', byDate], ['-date', 'Latest first', cmpDesc(byDate)], ['title', 'Title A to Z', cmpText(function (x) { return x.e.title; })], ['-title', 'Title Z to A', cmpDesc(cmpText(function (x) { return x.e.title; })), 1],
        ['from', 'By chapter', function (a, b) { return fromLabel(isNatEv(a.e) ? 'national' : a.e.chapter).localeCompare(fromLabel(isNatEv(b.e) ? 'national' : b.e.chapter)) || byDate(a, b); }], ['-from', 'Chapter Z to A', function (a, b) { return fromLabel(isNatEv(b.e) ? 'national' : b.e.chapter).localeCompare(fromLabel(isNatEv(a.e) ? 'national' : a.e.chapter)) || byDate(a, b); }, 1]],
      views: [['table', 'Table', 'list']],
      group: function (x) { var d = String(x.e.date || ''); return { k: d.slice(0, 7) || 'none', label: d ? U.MONTHS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : 'No date yet' }; }, groupLabel: 'By month', groupDefault: false, page: 50,
      empty: 'No programmes yet.', none: h('span', { class: 'muted' }, 'Use "+ Add a date" on a calendar to add one.'),
      render: function (view, list, kit) {
        return lkTable(list, [
          { l: 'Date', k: 'date', cell: function (x) { return x.e.date ? U.fmtDate(x.e.date, 'short') + (x.e.endDate && x.e.endDate !== x.e.date ? ' to ' + U.fmtDate(x.e.endDate, 'dm') : '') : 'TBA'; } },
          { l: 'Programme', k: 'title', cell: function (x) { return h('b', { class: 'lk__title' }, x.e.title || '(untitled)'); } },
          { l: 'From', k: 'from', cell: function (x) { return fromLabel(isNatEv(x.e) ? 'national' : x.e.chapter); } },
          { l: 'Venue', cls: 'lk__hide-s', cell: function (x) { return x.e.venue || ''; } },
          { l: 'Status', cell: function (x) { return stPill(x.e); } }
        ], kit, open, function (x) { return x.e.cancelled || when(x.e) === 'past' ? 'is-dim' : ''; });
      }
    });
  }
  /* ---------- Photo checklist at scale ---------- */
  function photoList(rows) {
    return listKit({
      key: 'photos', noun: 'photo slots', items: function () { return rows; }, id: function (r) { return r.where; },
      text: function (r) { return r.where + ' ' + (r.chapter || ''); }, placeholder: 'Search names, chapters…',
      filters: [
        { k: 'st', all: 'Added and needed', def: 'need', options: [['need', 'Still needed'], ['done', 'Added']], test: function (r, v) { return v === 'need' ? !r.val : !!r.val; } },
        { k: 'kind', all: 'All kinds', options: [['people', 'People'], ['places', 'Places and pages']], test: function (r, v) { return (r.shot === 'executive' || /coordinator/.test(r.shot)) === (v === 'people'); } },
        { k: 'uni', all: 'All universities', options: uniOptions, test: function (r, v) { return r.uni === v; } }
      ],
      sorts: [['where', 'Page order', function (a, b) { return a.n - b.n; }], ['name', 'A to Z', cmpText(function (r) { return r.where; })]],
      group: function (r) { return { k: r.chapter || 'National', label: r.chapter || 'National and home page' }; }, groupLabel: 'By chapter', groupDefault: true, page: 40,
      render: function (view, list) {
        return h('div', { class: 'rows' }, list.map(function (r) { var S2 = G.model.SHOTS[r.shot] || {}; return h('button', { class: 'rowitem rowitem--photo', onclick: function () { go(r.goto[0], r.goto[1]); } }, r.val ? h('img', { class: 'lk__thumb', src: mediaUrl(r.val), alt: '', loading: 'lazy' }) : h('span', { class: 'pill pill--r' }, 'Needed'), h('div', null, h('b', null, r.where), h('small', { class: 'muted block' }, S2.want), h('small', { class: 'muted block' }, S2.size ? 'Best size: ' + S2.size : ''))); }));
      }
    });
  }
  /* ---------- Home: chapters at a glance ---------- */
  function homeChapters() {
    var t = today(), info = {};
    var get = function (c) {
      if (info[c._slug]) return info[c._slug];
      var cc = state.data.chapters[c._slug]; G.calendar.migrate(cc);
      var evs = allEvents().filter(function (e) { return e.chapter === c._slug || isNatEv(e); });
      var up = G.calendar.occurrences(cc, { from: t, to: U.addDays(t, 13), events: evs });
      var x = { hl: chapterHealth(c), nx: up.filter(function (o) { return !o.cancelled; })[0], noDetails: up.filter(function (o) { return o.kind === 'weekly' && !o.cancelled && /sunday|service/i.test(o.title) && !o.topic; }).length };
      x.attn = x.hl.issues + (!x.nx && !x.hl.onBreak ? 1 : 0) + (x.noDetails ? 1 : 0);
      return (info[c._slug] = x);
    };
    var all = chapters(), cnt = { attn: 0, brk: 0, empty: 0, topic: 0 };
    all.forEach(function (c) { var x = get(c); if (x.attn) cnt.attn++; if (x.hl.onBreak) cnt.brk++; if (!x.nx && !x.hl.onBreak) cnt.empty++; if (x.noDetails) cnt.topic++; });
    var setF = function (v) { state.lk = state.lk || {}; var st = state.lk.home = state.lk.home || { q: '', f: {}, sel: {} }; st.f.st = v; st.shown = 0; render(); };
    var sum = all.length > 6 ? h('div', { class: 'home-sum' },
      h('button', { type: 'button', onclick: function () { setF(''); } }, h('b', null, String(all.length)), h('small', null, 'Chapters')),
      h('button', { type: 'button', class: cnt.attn ? 'is-warn' : '', onclick: function () { setF('attn'); } }, h('b', null, String(cnt.attn)), h('small', null, 'Need attention')),
      h('button', { type: 'button', class: cnt.empty ? 'is-warn' : '', onclick: function () { setF('empty'); } }, h('b', null, String(cnt.empty)), h('small', null, 'Nothing in 2 weeks')),
      h('button', { type: 'button', onclick: function () { setF('topic'); } }, h('b', null, String(cnt.topic)), h('small', null, 'Services without a topic')),
      h('button', { type: 'button', onclick: function () { setF('break'); } }, h('b', null, String(cnt.brk)), h('small', null, 'On break'))) : null;
    var card = function (c) {
      var x = get(c), st = x.hl, nx = x.nx;
      return h('div', { class: 'card' },
        h('div', { class: 'card__top', html: G.brand.chapterLockup(chapterLogoLabel(c), 'color') }),
        st.onBreak ? h('p', { class: 'pill ' + (st.kind === 'suspended' ? 'pill--r' : 'pill--y') }, (st.kind === 'suspended' ? 'Suspended' : 'On break') + (st.resume ? ' · back ' + U.fmtDate(st.resume, 'dm') : ' · back TBA'))
          : nx ? h('p', null, h('b', null, 'Next: '), U.fmtDate(nx.date, 'dm') + ' · ' + (nx.topic ? nx.title + ': ' + nx.topic : nx.title) + (nx.preacher ? ' · ' + nx.preacher : ''))
          : h('p', { class: 'pill pill--r' }, 'Nothing in the next 2 weeks'),
        x.noDetails ? h('p', { class: 'muted small' }, x.noDetails + ' service' + (x.noDetails === 1 ? '' : 's') + ' in the next 2 weeks without a topic') : null,
        badges(st.badges.filter(function (b) { return b[1] === 'r'; })),
        h('div', { class: 'row' }, h('button', { class: 'btn-s', onclick: function () { go('calendar', c._slug); } }, 'Calendar'), h('button', { class: 'btn-s btn-s--ghost', onclick: function () { go('people', c._slug); } }, 'Executives')));
    };
    if (all.length <= 6) return [h('h2', { class: 'h2' }, 'This week across the chapters'), h('div', { class: 'cards' }, all.map(card))];
    return [h('h2', { class: 'h2' }, 'This week across the chapters'), sum, listKit({
      key: 'home', noun: 'chapters', items: chapters, id: function (c) { return c._slug; },
      text: function (c) { return ['GBMSF', chapterNm(c), c.university, c.city].join(' '); }, placeholder: 'Find a chapter…',
      filters: [{ k: 'st', all: 'All chapters', options: [['attn', 'Need attention'], ['empty', 'Nothing in the next 2 weeks'], ['topic', 'Services without a topic'], ['break', 'On break']], test: function (c, v) { var x = get(c); return v === 'attn' ? x.attn > 0 : v === 'empty' ? !x.nx && !x.hl.onBreak : v === 'topic' ? x.noDetails > 0 : x.hl.onBreak; } },
        { k: 'uni', all: 'All universities', options: uniOptions, test: function (c, v) { return c.shortName === v; } }],
      sorts: [['attn', 'Needs attention first', function (a, b) { return get(b).attn - get(a).attn || chapterNm(a).localeCompare(chapterNm(b)); }], ['name', 'A to Z', cmpText(chapterNm)]],
      page: 9, render: function (v, list) { return h('div', { class: 'cards' }, list.map(card)); }
    })];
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
    syncPeople(d);
    return { links: d.links, settings: d.settings, about: d.about, leadership: d.leadership, people: d.people, events: d.events, chapters: Object.keys(d.chapters).map(function (s) { return Object.assign({ slug: s }, d.chapters[s]); }), resources: Object.keys(d.resources || {}).map(function (s) { return Object.assign({ slug: s }, d.resources[s]); }), scan: scanRaw(d), posts: Object.keys(d.posts).map(function (s) { var p = d.posts[s]; return { data: Object.assign({ slug: s }, p, { body: undefined }), body: p.body || '' }; }) };
  }
  function scanRaw(d) { var sc = d.scan || {}, list = function (k) { return Object.keys(sc[k] || {}).map(function (s) { return Object.assign({ slug: s }, sc[k][s]); }); }; return { settings: sc.settings || {}, questions: list('questions'), campuses: list('campuses') }; }
  /* The logo line for a chapter, as the site makes it: "LAUTECH CHAPTER", "FUTA CELL", "UNIOSUN OSOGBO" */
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
          window.GBMSF_SNAPSHOT ? h('button', { class: 'btn-g', onclick: function () { state.demo = true; state.installed = true; state.tree = {}; state.original = Object.assign({}, window.GBMSF_SNAPSHOT); state.data = parseAll(state.original); setupPeople(state.data); render(); } }, 'Look around first (demo)') : null))));
  }

  var NAV = [
    [null, [['home', 'Home', 'flame']]],
    ['Every week', [['calendar', 'Calendar', 'calendar'], ['blog', 'Blog', 'book']]],
    ['Chapters & people', [['chapters', 'Chapters', 'pin'], ['people', 'Leaders & executives', 'users'], ['universities', 'Universities', 'school']]],
    ['Make & print', [['print', 'Print studio', 'printer'], ['links', 'Short links', 'link'], ['scan', 'Scan & Discover', 'qr']]],
    ['Library', [['resources', 'Resources', 'doc']]],
    ['Website', [['site', 'Site & beliefs', 'link'], ['photos', 'Photo checklist', 'camera'], ['analytics', 'Analytics', 'chart'], ['updates', 'Updates', 'download']]]
  ];
  /* Print studio (1.41.0): everything the console makes for printing, in one place. Each opens its own page. */
  var MAKE = {
    progs: { name: 'Programme flyers', ic: 'ticket', size: 'WhatsApp + A4 · 4 templates', note: 'For any programme in the Calendar. QR opens the online link if there is one. Whole semester in one zip.' },
    cards: { name: 'First-timer cards', ic: 'user', size: 'A4 · 4 per page', note: 'Black and white. Name, phone, department, who invited them.' },
    signs: { name: 'Direction signs', ic: 'directions', size: 'A4 landscape', note: 'Black and white arrows to the venue. Right, left, straight on.' },
    rollup: { name: 'Roll-up banner', ic: 'banner', size: '85 × 200 cm', note: 'Stands at the gate or entrance. Weekly programmes, QR code.' },
    signpost: { name: 'Campus signposts', ic: 'directions', size: '4 × 4, 4 × 5 or 5 × 5 ft', note: 'Banners for points around campus: the venue, weekly programmes, QR code and an arrow.' },
    placards: { name: 'Evangelism placards', ic: 'placard', size: 'A3, A4, A2 or A5 · 5 colours', note: 'Boards to carry on outreach. Pick messages or type your own.', national: true },
    semester: { name: 'Semester programme', ic: 'calendar', size: 'A4', note: 'Every special date this semester on one page, from the Calendar.' },
    badges: { name: 'Name badges', ic: 'users', size: 'ID card holder · 2 sizes', note: 'Portrait cards for the team, with photo and office.', national: true },
    profile: { name: 'Profile pictures', ic: 'instagram', size: '1080 × 1080 · 3 colours', note: 'For WhatsApp, Instagram, Facebook, X, TikTok and YouTube. Fits the round crop.', national: true },
    certs: { name: 'Certificates', ic: 'doc', size: 'A4 landscape', note: 'Completion, service, participation, appreciation. Names stay on this computer.', national: true } };
  var PI = function (k) { var M = MAKE[k]; return { view: 'make', sub: k, name: M.name, ic: M.ic, size: M.size, note: M.note, chapter: true, national: M.national }; };
  var PRINT_ITEMS = [
    { group: 'Hand out', items: [
      { view: 'flyers', name: 'Venue flyers', ic: 'flyer', size: 'A4 · 4 or 6 per page', note: 'Black and white. Venue, weekly programmes, QR code.', chapter: true },
      PI('progs'), PI('cards')] },
    { group: 'Outreach', items: [PI('placards'),
      { view: 'scan', sub: 'posters', name: 'Scan & Discover posters', ic: 'qr', size: 'A4 / A3 posters', note: 'Gospel and riddle posters with a QR code.' }] },
    { group: 'Put up', items: [
      { view: 'banners', name: 'Wall banner', ic: 'banner', size: '5 × 7 ft', note: 'Welcome banner for the venue wall.', chapter: true },
      { view: 'backdrops', name: 'Backdrop', ic: 'frame', size: '8 × 8 ft · 5 templates', note: 'For a stage or a photo spot.', chapter: true },
      PI('signpost'), PI('rollup'), PI('signs'), PI('semester')] },
    { group: 'Team', items: [PI('badges'), PI('certs')] },
    { group: 'Office & online', items: [
      { view: 'letters', name: 'Letterheads', ic: 'mail', size: 'Word (.docx) · A4', note: 'Official letters for the national team and every chapter.' },
      PI('profile'),
      { view: 'links', name: 'Short links & QR codes', ic: 'link', size: 'gbmsf.org/link/…', note: 'Short links to forms and pages, with a share picture, a QR code and a visit count.' },
      { view: 'chapters', name: 'Logo files', ic: 'shield', size: 'SVG · PNG', note: 'The chapter logo, colour and white.', chapter: true }] }];
  var PRINT_VIEWS = { flyers: 1, banners: 1, backdrops: 1, letters: 1, make: 1 };
  /* ---------- Find anything: chapters, people, posts, events, resources, settings ---------- */
  function searchIndex() {
    var out = [], d = state.data, add = function (label, hint, fn, ic) { if (label) out.push({ label: String(label), hint: hint || '', go: fn, ic: ic || 'search' }); };
    NAV.forEach(function (g) { g[1].forEach(function (n) { add(n[1], 'Page', function () { go(n[0]); }, n[2] === 'flame' ? 'pin' : n[2]); }); });
    PRINT_ITEMS.forEach(function (g) { g.items.forEach(function (it) { if (it.view !== 'chapters') add(it.name, 'Print studio · ' + it.size, function () { if (it.view === 'make') go('make', it.sub, state.printFor); else go(it.view, it.sub); }, it.ic); }); });
    chapters().forEach(function (c) {
      var nm = c.shortName + (c.campus ? ' ' + c.campus : ''), slug = c._slug;
      add('GBMSF ' + nm, (c.name || '') + ' · chapter details', function () { go('chapters', slug); }, 'pin');
      add(nm + ' calendar', 'Semester, breaks, services, programmes', function () { go('calendar', slug); }, 'calendar');
      add(nm + ' executives', 'Teams by academic session', function () { go('people', slug); }, 'users');
      (sectionsOf('chapter')).forEach(function (sec) { add(nm + ': ' + sec[0], 'Chapter details', function () { openSection('chapter', sec[0]); go('chapters', slug); }, 'pin'); });
      (c.advisers || []).forEach(function (a) { if (a && a.name) add(PP.fullName(a), PP.adviserRole(a) + ' · ' + nm, function () { openSection('chapter', 'Patrons, advisers & mentors'); go('chapters', slug); }, 'user'); });
      (c.executives || []).forEach(function (se) { (se.members || se.people || []).forEach(function (p, i) { if (p.name) add(p.name, (p.office || 'Executive') + ' · ' + nm + ' ' + (se.session || ''), function () { state.focusPerson = { owner: slug, session: se.session, i: i }; go('people', slug); }, 'user'); }); });
    });
    var L = d.leadership || {};
    (L.national || []).forEach(function (se) { (se.members || se.people || []).forEach(function (p, i) { if (p.name) add(p.name, (p.office || 'Executive') + ' · National ' + (se.session || ''), function () { state.focusPerson = { owner: 'national', session: se.session, i: i }; go('people', 'national'); }, 'user'); }); });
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
        .map(function (x, i) { var l = x.label.toLowerCase(); x._r = (l.indexOf(q) === 0 ? 0 : (' ' + l).indexOf(' ' + words[0]) > -1 ? 1 : 2) * 100000 + (x.ic === 'user' ? 50000 : 0) + i; return x; })
        .sort(function (a, b) { return a._r - b._r; });
      var nPeople = hits.filter(function (x) { return x.ic === 'user'; }).length, nPosts = hits.filter(function (x) { return x.ic === 'book' && /^Blog/.test(x.hint); }).length, qv = input.value.trim();
      hits = hits.slice(0, 14);
      if (nPeople > 3) hits.push({ label: 'See all ' + nPeople + ' people matching "' + qv + '"', hint: 'Leaders & executives › Everyone', ic: 'users', go: function () { state.lk = state.lk || {}; state.lk.everyone = { q: qv, f: { sess: '' }, sel: {} }; go('people', 'everyone'); } });
      if (nPosts > 3) hits.push({ label: 'See all ' + nPosts + ' posts matching "' + qv + '"', hint: 'Blog', ic: 'book', go: function () { state.lk = state.lk || {}; state.lk.blog = { q: qv, f: {}, sel: {} }; go('blog'); } });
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
            return h('div', { class: 'side__grp' }, g[0] ? h('div', { class: 'side__label' }, g[0]) : null, g[1].map(function (x) { var f = function (e) { e.preventDefault(); go(x[0]); }; return h('a', { href: '#', class: state.view === x[0] || (x[0] === 'print' && PRINT_VIEWS[state.view]) ? 'is-on' : '', onclick: f }, h('span', { class: 'ic', html: x[2] === 'flame' ? G.brand.flame('currentColor') : G.icons[x[2]] }), x[1]); }));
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
    var flat = []; items.forEach(function (it) { if (Array.isArray(it[1])) flat = flat.concat(it[1]); else flat.push(it); });
    if (flat.length > 8) {
      var sel = h('select', { class: 'tabs-select', onchange: function (e) { onPick(e.target.value); } }, optionNodes(items)); sel.value = cur;
      var at = flat.map(function (x) { return x[0]; }).indexOf(cur);
      var step = function (d) { var n = flat[at + d]; return h('button', { type: 'button', class: 'icon-btn', title: n ? n[1] : '', disabled: !n || null, onclick: function () { onPick(n[0]); } }, d < 0 ? '‹' : '›'); };
      return h('div', { class: 'tabs tabs--select' }, h('span', { class: 'muted small' }, 'Showing'), sel, step(-1), step(1), h('span', { class: 'muted small' }, (at + 1) + ' of ' + flat.length));
    }
    items = flat;
    return h('div', { class: 'tabs' }, items.map(function (it) { return h('button', { type: 'button', class: it[0] === cur ? 'is-on' : '', onclick: function () { onPick(it[0]); } }, it[1]); })); };

  function homeView() {
    var t = today();
    return [head('Welcome to the GBMSF Console', 'Make changes on the left, check them with Preview, then press Publish. The website updates about 2 minutes later.'),
      h('div', { class: 'quick' },
        h('button', { onclick: function () { go('calendar', chapters()[0] && chapters()[0]._slug); } }, icon('calendar'), h('b', null, 'Update the calendar'), h('small', null, 'Services, programmes, breaks')),
        h('button', { onclick: function () { newPost(); } }, icon('book'), h('b', null, 'Write a blog post'), h('small', null, 'News, testimonies, teachings')),
        h('button', { onclick: function () { newEvent(); } }, icon('ticket'), h('b', null, 'Add a national programme'), h('small', null, 'Shows on every chapter\'s calendar')),
        h('button', { onclick: function () { go('people', 'national'); } }, icon('users'), h('b', null, 'Update executives'), h('small', null, 'New academic session, photos')),
        h('button', { onclick: function () { go('print'); } }, icon('printer'), h('b', null, 'Make something to print'), h('small', null, 'Flyers, banners, backdrops, letterheads'))),
      pendingPanel()].concat(homeChapters());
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
    var names = { 'content/links.json': 'Short links', 'content/settings.json': 'Site settings or universities', 'content/about.json': 'About & Articles of Faith', 'content/leadership.json': 'National leaders & coordinators', 'content/events.json': 'Events' };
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
      var sem = CALX.semesterOf(c, t) || CALX.nextSemester(c, t);
      if (sem) return { from: sem.from, to: sem.to || CALX.horizon(c, t), sem: sem };
    }
    return { from: t, to: c ? CALX.horizon(c, t) : U.addDays(t, 730) };
  }
  function calOcc(slug, c, r, ownOnly) { return CALX.occurrences(c || {}, { from: r.from, to: r.to, events: eventsFor(slug, ownOnly), withBreaks: !!c, today: today() }); }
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
      var dd = CALX.upsert(c, tg.m.id, s.date, o);
      if (!s.cancelled && CALX.offFor(c, tg.m, s.date)) dd.held = true; // listed in the spreadsheet: hold it even in a break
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
        var offp = tg.kind === 'weekly' && !s.cancelled && CALX.offFor(c, tg.m, s.date);
        if (offp) warn = (warn ? warn + '. ' : '⚠ ') + 'In a ' + (offp.kind === 'suspended' ? 'suspension' : offp.kind === 'paused' ? 'pause' : 'break') + ': it will be held anyway';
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
    var t = today(), st = CALX.status(c, t, CALX.periods(c)), sem = st.semester;
    if (st.onBreak) return h('span', { class: 'pill ' + (st.kind === 'suspended' ? 'pill--r' : 'pill--y') }, (st.kind === 'suspended' ? 'Suspended' : 'On break') + (st.reason ? ' (' + st.reason + ')' : '') + (st.resume ? ' · back ' + U.fmtDate(st.resume, 'dm') : st.kind === 'gap' ? ' · add next semester' : ' · back: not known yet'));
    if (sem) { var wk = Math.floor((U.parseDate(t) - U.parseDate(sem.from)) / 6048e5) + 1; return h('span', { class: 'pill pill--g' }, (sem.name || 'Semester') + ' · week ' + wk + ' · ends ' + (sem.to ? U.fmtDate(sem.to, 'dm') : 'TBA')); }
    return (c.semesters || []).length ? null : h('span', { class: 'pill' }, 'No semester dates: weekly programmes run every week');
  }
  /* Semester & breaks: plan one semester at a time. Only a name and a start date are needed; anything not known yet can wait. */
  function semPanel(slug, c) {
    var t = today(), per = CALX.periods(c), st = CALX.status(c, t, per), act = state.calSem && state.calSem.slug === slug ? state.calSem : null;
    var meets = (c.meetings || []).filter(function (m) { return m && m.id && m.title; });
    var open = function (kind, extra) { state.calSem = Object.assign({ slug: slug, kind: kind }, extra || {}); render(); };
    var cur = (c.breaks || []).filter(function (b) { return b && b.from && b.from <= t && !b.to; })[0] || (st.onBreak && st.kind !== 'gap' && per.filter(function (p) { return p.src && p.from <= t && (!p.to || p.to >= t); }).map(function (p) { return p.src; })[0]) || null;
    var warns = CALX.checks(c, t);
    return h('section', { class: 'panel' }, h('div', { class: 'row row--between' }, h('h2', { class: 'h3' }, 'Semester & breaks'), calStatus(c)),
      h('p', { class: 'muted small' }, 'Plan one semester at a time. Leave a date blank if it is not known: the site says "to be announced".'),
      h('div', { class: 'row' },
        h('button', { class: 'btn-p', onclick: function () { open('new', { name: '', from: '', to: '' }); } }, '+ Start a new semester'),
        cur ? h('button', { class: 'btn-s', onclick: function () { open('resume', { b: cur, back: cur.to ? U.addDays(cur.to, 1) : '', push: true }); } }, 'Set the resumption date')
          : h('button', { class: 'btn-s', onclick: function () { open('suspend', { from: t, reason: '', back: '', note: '', keep: [] }); } }, 'Suspend activities (strike, lockdown…)')),
      act ? semAction(c, act, meets, st) : null,
      warns.length ? h('ul', { class: 'cal-warns' }, warns.map(function (x) { return h('li', { class: x.level === 'warn' ? 'cal-clash' : 'muted small' }, (x.level === 'warn' ? '⚠ ' : '') + x.text); })) : null,
      h('h3', { class: 'h4', style: { margin: '1.2rem 0 .4rem' } }, 'Semesters'),
      rangeRows(c.semesters, [['name', 'Semester', 'text', 'e.g. First semester 2026/27'], ['from', 'Starts', 'date'], ['to', 'Ends (blank if not known)', 'date']], '+ Add a semester', { name: '', from: '', to: '' }),
      h('h3', { class: 'h4', style: { margin: '1.2rem 0 .4rem' } }, 'Breaks & suspensions'),
      breakRows(c, meets));
  }
  function semAction(c, a, meets, st) {
    var close = function () { state.calSem = null; render(); };
    var inp = function (k, type, label, ph) { var i = h('input', { type: type, placeholder: ph || '', oninput: function (e) { a[k] = e.target.value; } }); i.value = a[k] || ''; return h('label', { class: 'field' + (type === 'text' ? '' : ' field--half') }, h('span', { class: 'field__label' }, label), i); };
    if (a.kind === 'new') return h('div', { class: 'cal-add cal-sem' }, h('h3', { class: 'h4' }, 'Start a new semester'),
      h('div', { class: 'form grid2' }, inp('name', 'text', 'Name', 'e.g. Second semester 2026/27'), inp('from', 'date', 'Starts'), inp('to', 'date', 'Ends (optional)')),
      h('p', { class: 'muted small' }, 'No end date yet? Leave it blank and add it when the school announces it.'),
      h('div', { class: 'row' }, h('button', { class: 'btn-p', onclick: function () {
        if (!String(a.name || '').trim() || !a.from) { toast('Give the semester a name and a start date.', 'warn'); return; }
        if (a.to && a.to < a.from) toast('The end date is before the start. It is saved, but treated as not known until you fix it.', 'warn');
        c.semesters.push({ name: a.name.trim(), from: a.from, to: a.to || '' });
        c.semesters.sort(function (x, y) { return String(x.from || '9').localeCompare(String(y.from || '9')); });
        state.calSem = null; markDirty(); toast('Semester added. Publish when ready.'); render();
      } }, 'Add semester'), h('button', { class: 'btn-g', onclick: close }, 'Cancel')));
    if (a.kind === 'suspend') return h('div', { class: 'cal-add cal-sem' }, h('h3', { class: 'h4' }, 'Suspend activities'),
      h('div', { class: 'form grid2' }, inp('from', 'date', 'From'), inp('back', 'date', 'Back on (if known)'), inp('reason', 'text', 'Reason (shown on the site)', 'e.g. ASUU strike, Lockdown'), inp('note', 'text', 'Note (optional)', 'e.g. Sunday service holds online on Zoom')),
      keepBoxes(a, meets, 'Keep running anyway:'),
      h('p', { class: 'muted small' }, 'Weekly programmes stop from this date. Topics already planned are kept and come back when you set the resumption date.'),
      h('div', { class: 'row' }, h('button', { class: 'btn-p', onclick: function () {
        if (!a.from) { toast('Choose the date activities stop.', 'warn'); return; }
        var b = { kind: 'suspended', from: a.from, to: a.back ? U.addDays(a.back, -1) : '', reason: String(a.reason || '').trim() || 'Academic activities suspended' };
        if (String(a.note || '').trim()) b.note = a.note.trim(); if (a.keep && a.keep.length) b.keep = a.keep.slice();
        c.breaks.push(b); state.calSem = null; markDirty(); toast('Suspended. The site says "Resumption date to be announced" until you set one. Publish when ready.'); render();
      } }, 'Suspend'), h('button', { class: 'btn-g', onclick: close }, 'Cancel')));
    if (a.kind === 'resume') {
      var b = a.b, sem = CALX.semesterOf(c, b.from || today());
      var days = function () { return a.back && b.from ? Math.round((U.parseDate(a.back) - U.parseDate(b.from)) / 864e5) : 0; };
      var pushBox = sem && sem.to ? (function () { var cb = h('input', { type: 'checkbox', onchange: function (e) { a.push = e.target.checked; } }); cb.checked = !!a.push; return h('label', { class: 'field field--bool' }, cb, h('span', null, h('span', { class: 'field__label' }, 'Also move the end of ' + (sem.name || 'the semester') + ' (now ' + U.fmtDate(sem.to, 'dm') + ') later by the length of the ' + (b.kind === 'suspended' ? 'suspension' : 'break')))); })() : null;
      return h('div', { class: 'cal-add cal-sem' }, h('h3', { class: 'h4' }, 'Resumption date' + (b.reason ? ': ' + b.reason : '')),
        h('div', { class: 'form grid2' }, inp('back', 'date', 'Back on')), pushBox,
        h('p', { class: 'muted small' }, 'Changed again later? Just set the new date here or in the list below. Dates move by themselves.'),
        h('div', { class: 'row' }, h('button', { class: 'btn-p', onclick: function () {
          if (!a.back) { toast('Choose the day activities resume.', 'warn'); return; }
          if (b.from && a.back <= b.from) { toast('The resumption date must be after ' + U.fmtDate(b.from, 'dm') + '.', 'warn'); return; }
          var old = b.to ? U.addDays(b.to, 1) : '';
          b.to = U.addDays(a.back, -1);
          if (pushBox && a.push && sem.src) { var n = old ? Math.round((U.parseDate(a.back) - U.parseDate(old)) / 864e5) : days(); sem.src.to = U.addDays(sem.src.to, n); }
          state.calSem = null; markDirty(); toast('Back on ' + U.fmtDate(a.back, 'long') + '. Publish when ready.'); render();
        } }, 'Save'), h('button', { class: 'btn-g', onclick: close }, 'Cancel')));
    }
    return null;
  }
  function keepBoxes(obj, meets, label) {
    if (!meets.length) return null;
    var has = function (id) { return Array.isArray(obj.keep) && obj.keep.indexOf(id) >= 0; };
    return h('div', { class: 'cal-keep' }, h('span', { class: 'field__label' }, label), meets.map(function (m) {
      var cb = h('input', { type: 'checkbox', onchange: function (e) {
        var list = (Array.isArray(obj.keep) ? obj.keep : []).filter(function (x) { return x !== m.id; });
        if (e.target.checked) list.push(m.id);
        if (list.length) obj.keep = list; else delete obj.keep;
        markDirty();
      } });
      cb.checked = has(m.id); return h('label', { class: 'cal-keep__item' }, cb, m.title);
    }));
  }
  /* Breaks: "Back on" is the day programmes return (stored as the last day off, `to`). Blank = not known yet. */
  function breakRows(c, meets) {
    var box = h('div', { class: 'cal-ranges' });
    c.breaks.forEach(function (b, i) {
      if (!b) return;
      var field = function (label, el) { return h('label', { class: 'field' }, h('span', { class: 'field__label' }, label), el); };
      var kind = h('select', { onchange: function (e) { if (e.target.value === 'suspended') b.kind = 'suspended'; else delete b.kind; markDirty(); render(); } }, [['', 'Break'], ['suspended', 'Suspension']].map(function (o) { return h('option', { value: o[0], selected: (b.kind || '') === o[0] || null }, o[1]); }));
      var from = h('input', { type: 'date', oninput: function (e) { b.from = e.target.value; markDirty(); }, onchange: function () { render(); } }); from.value = b.from || '';
      var back = h('input', { type: 'date', oninput: function (e) { b.to = e.target.value ? U.addDays(e.target.value, -1) : ''; markDirty(); }, onchange: function () { render(); } }); back.value = b.to ? U.addDays(b.to, 1) : '';
      var why = h('input', { type: 'text', placeholder: b.kind === 'suspended' ? 'e.g. ASUU strike' : 'e.g. Exams, Mid-semester break', oninput: function (e) { b.reason = e.target.value; markDirty(); } }); why.value = b.reason || '';
      var note = h('input', { type: 'text', placeholder: 'e.g. Prayer meeting holds online', oninput: function (e) { if (e.target.value) b.note = e.target.value; else delete b.note; markDirty(); } }); note.value = b.note || '';
      box.appendChild(h('div', { class: 'cal-break' + (b.kind === 'suspended' ? ' is-x' : '') },
        h('div', { class: 'cal-range' }, field('Type', kind), field('From', from), field('Back on (blank if not known)', back), field('Reason (shown on the site)', why),
          h('button', { type: 'button', class: 'icon-btn icon-btn--danger', title: 'Remove', onclick: function () { c.breaks.splice(i, 1); markDirty(); render(); } }, '✕')),
        h('div', { class: 'cal-range' }, field('Note (optional)', note), keepBoxes(b, meets, 'Keep running:'))));
    });
    box.appendChild(h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { c.breaks.push({ from: '', to: '', reason: '' }); markDirty(); render(); } }, '+ Add a break'));
    return box;
  }
  /* One date in the list, and its editor when open */
  function calRow(slug, c, o, clash) {
    var open = state.calOpen === o.key, d = U.dateParts(o.date), isBreak = !!(o.off && !o.detail);
    var tags = [];
    if (isBreak) tags.push([(o.off.kind === 'suspended' ? 'Suspended' : o.off.kind === 'paused' ? 'Paused' : 'Break') + (o.off.reason ? ': ' + o.off.reason : ''), o.off.kind === 'suspended' ? 'pill--r' : 'pill--y']);
    if (isBreak && o.planned) tags.push(['Planned details kept', '']);
    if (o.during) tags.push(['Holds during the ' + (o.during.kind === 'suspended' ? 'suspension' : 'break'), 'pill--g']);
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
    if (isBreak) return h('div', { class: 'cal-ed' }, h('p', { class: 'muted' }, 'No ' + o.programme + ' on this date: ' + (o.off.kind === 'paused' ? 'it is paused (Every week).' : o.off.kind === 'suspended' ? 'activities are suspended.' : 'it is a break.') +
      (o.planned ? ' What was planned (' + [o.planned.topic, o.planned.preacher].filter(Boolean).join(', ') + ') is kept and shows again if the dates change.' : '')), h('button', { class: 'btn-s', onclick: function () { CALX.upsert(c, o.meetingId, o.date, { notes: '' }).held = true; markDirty(); render(); } }, 'Hold it anyway on this date'));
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
    var calTabs = function (cur) { return tabs([['all', 'All programmes (list)'], ['national', 'National']].concat(chapterOptions()), cur, function (s) { state.calOpen = null; state.calAdd = null; go('calendar', s); }); };
    if (state.sub === 'all') return [head('Calendar', 'Every national and chapter programme in one list. Pick a chapter above to plan its semester.', [h('button', { class: 'btn-p', onclick: newEvent }, '+ Add a national programme')]), calTabs('all'), programmesList()];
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
      list.length > 7 ? calTabs(slug) : tabs(list.map(function (x) { return [x._slug, x.shortName + (x.campus ? ' ' + x.campus : '')]; }).concat([['national', 'National'], ['all', 'All programmes']]), slug, function (s) { state.calOpen = null; state.calAdd = null; go('calendar', s); }),
      c ? semPanel(slug, c) : null,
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
    var nDup = duplicates().length;
    var items = [['everyone', 'Everyone (all chapters)'], ['national', 'National executives'], ['coordinators', 'Grand Patron & Coordinators']].concat(nDup || sub === 'duplicates' ? [['duplicates', 'Possible duplicates' + (nDup ? ' (' + nDup + ')' : '')]] : []).concat(chapterOptions());
    var L = state.data.leadership; L.national = L.national || []; L.coordinators = L.coordinators || [];
    var body;
    if (sub === 'everyone') {
      body = [h('p', { class: 'muted' }, 'Every leader in one place, each person once with all their roles. Tap a person to edit their details and see their roles.'), everyoneView()];
    } else if (sub === 'duplicates') {
      body = duplicatesView();
    } else if (sub === 'coordinators') {
      body = [h('p', { class: 'muted' }, 'To add a new National Coordinator: add them, choose the person (a past executive is already on record), tick "Current", and enter the year the previous coordinator finished. The previous coordinator moves to "Previous National Coordinators" automatically.'),
        h('section', { class: 'panel' }, h('h2', { class: 'h3' }, 'National Grand Patron'), h('p', { class: 'muted' }, 'The General Overseer of Grace Bible Mission. Shown at the top of the Leadership page and the structure chart on the About page once a person is chosen.'),
          form(S.grandPatron, (L.grandPatron = L.grandPatron || {}), { redraw: render })),
        h('section', { class: 'panel' }, field({ k: 'coordinatorIntro', t: 'textarea', l: 'About the office of National Coordinator' }, L)),
        L.coordinators.map(function (p, i) {
          return h('section', { class: 'panel' }, h('div', { class: 'row row--between' }, h('h2', { class: 'h3' }, (p.title ? p.title + ' ' : '') + (p.name || 'New coordinator'), p.current ? h('span', { class: 'pill pill--r' }, 'Current') : h('span', { class: 'pill' }, 'Previous')),
            h('button', { class: 'icon-btn icon-btn--danger', onclick: function () { if (confirm('Remove ' + (p.name || 'this coordinator') + '?')) { L.coordinators.splice(i, 1); markDirty(); render(); } } }, '✕')),
            form(S.coordinator, p, { redraw: render, onChange: function (k, v) { if (k === 'current' && v) { L.coordinators.forEach(function (o) { if (o !== p) o.current = false; }); markDirty(); render(); } } }));
        }),
        h('button', { class: 'btn-s', onclick: function () { L.coordinators.unshift({ title: 'Pastor', name: '', current: false, from: '', to: '', photo: '', message: '' }); markDirty(); render(); } }, '+ Add a National Coordinator')];
    } else {
      var isNat = sub === 'national';
      var owner = isNat ? L : state.data.chapters[sub];
      var key = isNat ? 'national' : 'executives';
      owner[key] = owner[key] || [];
      var sessions = owner[key];
      sessions.sort(function (a, b) { return U.sessionKey(b.session) - U.sessionKey(a.session); });
      body = [h('div', { class: 'row row--between' }, h('p', { class: 'muted' }, 'Each academic session keeps its own page, so past teams stay on record. Empty names are treated as vacant offices and hidden.'),
        h('button', { class: 'btn-p', onclick: function () { newSession(sessions); } }, '+ Start new academic session')),
        (function () {
          var fp = state.focusPerson && state.focusPerson.owner === sub ? state.focusPerson : null;
          if (fp) { state.focusPerson = null; var fs = sessions.filter(function (s) { return s.session === fp.session; })[0]; if (fs) setTimeout(function () { var mf = (isNat ? S.nationalSession : S.execSession).filter(function (f) { return f.k === 'members'; })[0]; editPerson(fs.members || [], fp.i, mf.fields, render); }, 60); }
          var tday = U.lagosToday(), cur = G.model.currentSession(sessions, tday);
          var keep = sessions.filter(function (s, i) { return i < 2 || G.model.isIncoming(s, sessions, tday) || (cur && cur.session === s.session) || (fp && fp.session === s.session); });
          var panel = function (s) { var i = sessions.indexOf(s); return h('details', { class: 'panel', open: (fp ? fp.session === s.session : (cur ? cur.session === s.session : i === 0)) || null }, h('summary', { class: 'h3' }, s.session || 'Session', (function () { var t = U.lagosToday(); var cur = G.model.currentSession(sessions, t); if (G.model.isIncoming(s, sessions, t)) return h('span', { class: 'pill pill--y' }, s.startsOn ? 'Incoming · takes office ' + U.fmtDate(s.startsOn) : 'Incoming · hidden until you set a date'); return cur && cur.session === s.session ? h('span', { class: 'pill pill--r' }, 'Current') : null; })(), h('span', { class: 'muted small' }, ' · ' + (s.members || []).filter(function (m) { return m.name; }).length + ' named · ' + (s.members || []).filter(function (m) { return m.name && m.photo; }).length + ' with photo')),
            (function () {
              var sch = isNat ? S.nationalSession : S.execSession, ctx = { onChange: function (k, v) { if (k === 'current' && v) { sessions.forEach(function (o) { if (o !== s) o.current = false; }); markDirty(); render(); } } };
              var team = sch.filter(function (f) { return f.k === 'members'; }), rest = sch.filter(function (f) { return f.k !== 'members'; });
              var setOpen = !s.session || (G.model.isIncoming(s, sessions, U.lagosToday()) && !s.startsOn);
              return [form(team, s, ctx), h('details', { class: 'sess-set', open: setOpen || null }, h('summary', null, 'Session settings', h('span', { class: 'muted small' }, ' · dates, current team, theme, group photo')), form(rest, s, ctx))];
            })(),
            h('button', { class: 'btn-s btn-s--danger', onclick: function () { if (confirm('Delete the whole ' + s.session + ' session? This removes its archive page.')) { sessions.splice(sessions.indexOf(s), 1); markDirty(); render(); } } }, 'Delete this session')); };
          var older = sessions.filter(function (s) { return keep.indexOf(s) < 0; });
          return keep.map(panel).concat(older.length ? [h('details', { class: 'panel lk__older', open: state.olderOpen === sub || null, ontoggle: function (e) { state.olderOpen = e.target.open ? sub : null; } }, h('summary', { class: 'h3' }, 'Earlier sessions', h('span', { class: 'pill' }, String(older.length)), h('span', { class: 'muted small' }, older.map(function (s) { return s.session; }).join(', '))), h('div', { class: 'lk__olderbody' }, older.map(panel)))] : []);
        })()];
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
    return [head('Blog', 'Campus posts appear on that chapter\'s page and help people searching for fellowships on that campus find you.', [h('button', { class: 'btn-p', onclick: newPost }, '+ New post')]),
      blogList()];
  }

  /* Shows where the chapter lives, and what happens to the address when its short name changes. */
  function addressNote(slug, c) {
    var b = null; try { b = state.original && state.original['content/chapters/' + slug + '.json'] ? JSON.parse(state.original['content/chapters/' + slug + '.json']) : null; } catch (e) { b = null; }
    var asked = U.slugify(c.slug || ''), changed = b && (String(b.shortName || '') !== String(c.shortName || '') || (asked && asked !== slug));
    var want = asked && asked !== slug ? asked : changed ? wantSlug(slug, b, c) : slug, prob = want && want !== slug ? slugProblem(state.data, want, slug) : '';
    if (!changed || !want || want === slug) return null;
    return h('div', { class: 'alert' }, prob ? 'The new short name would use the web address /' + want + '/, but ' + prob.charAt(0).toLowerCase() + prob.slice(1) + ' The address stays /' + slug + '/.' : 'When you publish, the web address moves to /' + want + '/ and old /' + slug + '/ links forward to it.');
  }
  function chaptersView() {
    var list = chapters();
    if (state.sub && state.data.chapters[state.sub]) {
      var c = state.data.chapters[state.sub];
      return [head('GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : ''), 'Web address: ' + chapterPath(state.sub), [h('button', { class: 'btn-g', onclick: function () { go('chapters'); } }, '← All chapters'), h('button', { class: 'btn-g', onclick: function () { preview(chapterPath(state.sub)); } }, 'Preview')]),
        h('div', { class: 'row jump' }, h('span', { class: 'muted small' }, 'Also for this chapter:'),
          h('button', { class: 'btn-s btn-s--ghost', onclick: function () { go('calendar', state.sub); } }, icon('calendar'), ' Calendar'),
          h('button', { class: 'btn-s btn-s--ghost', onclick: function () { go('people', state.sub); } }, icon('users'), ' Executives')),
        addressNote(state.sub, c),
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
      chaptersList()];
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
      h('li', null, 'Page 1 has the full letterhead. Later pages get a slim header (GBMSF mark, name and page number) and a thin footer with the web address. Both are locked in the header and footer, so they can’t be moved by accident.'),
      h('li', null, 'For a report or attachment after the letter, use Word’s styles: Title, Heading 1, 2 and 3, List Bullet, List Number, Quote, and the GBMSF Table style. Headings show in the Navigation pane. The filled sample shows them all.'),
      h('li', null, 'Write letters in the body. Change the reference number and date at the top.'),
      h('li', null, 'Print blank / save PDF gives two sheets: page 1 with the full letterhead and a continuation sheet for page 2 onwards. Print as many of each as you need.'),
      h('li', null, 'To send by email, use File → Save as / Download → PDF in Word or Google Docs.'),
      h('li', null, 'When a phone number or email changes, update it in the console, publish, and download the letterhead again.'))));
    return out;
  }
  /* ---------- wall banners (1.37.0): the approved 5 x 7 ft welcome banner for any chapter ---------- */
  function pickCrest(slug) {
    return new Promise(function (res) {
      var inp = h('input', { type: 'file', accept: 'image/*', style: 'position:fixed;left:-9999px' });
      document.body.appendChild(inp);
      inp.onchange = function () {
        var f = inp.files[0]; inp.remove(); if (!f) return res(null);
        var img = new Image(), rd = new FileReader();
        rd.onload = function () { img.src = rd.result; };
        img.onerror = function () { toast('That file is not a picture this browser can open. Use PNG or JPG.', 'err'); res(null); };
        img.onload = function () {
          var max = 1600, s = Math.min(1, max / Math.max(img.width, img.height));
          var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          var dataUrl = c.toDataURL('image/png'); /* PNG keeps a see-through background */
          var rel = 'media/crests/' + slug + '-' + Math.random().toString(36).slice(2, 7) + '.png';
          state.pending['content/' + rel] = { b64: dataUrl.split(',')[1], dataUrl: dataUrl };
          if (c.width < 600) toast('That logo is small (' + c.width + 'px). On a 5 ft banner it may look soft; a bigger one is better.', 'warn');
          res(rel);
        };
        rd.readAsDataURL(f);
      };
      inp.click();
    });
  }
  var bannerCache = {};
  function bannersView() {
    var B = window.GBMSF_BANNER, list = chapters();
    var out = [head('Wall banners', 'The 5 × 7 ft welcome banner in the approved design, for any chapter. Pick a chapter, check the picture, then download the print file.')];
    if (!list.length) return out.concat([h('section', { class: 'panel' }, h('p', null, 'Add a chapter first.'))]);
    var slug = state.sub && state.data.chapters[state.sub] ? state.sub : list[0]._slug, c = state.data.chapters[slug];
    var form = state.bannerForm = state.bannerForm && state.bannerForm.slug === slug ? state.bannerForm : { slug: slug };
    var o = B.dataFor(state.data, slug, { tagline: form.tagline, email: form.email });
    var KNOWN = { UNIOSUN: 'media/crests/uniosun.png' }; /* the university logo on the first banner */
    var crestRel = c.crest === 'none' ? '' : o.crest || KNOWN[String(c.shortName || '').toUpperCase()] || '';
    o.crestUrl = crestRel ? mediaUrl(crestRel) : '';
    var pend = changes().length;
    var sel = h('select', { onchange: function (e) { go('banners', e.target.value); } }, optionNodes(chapterOptions()));
    sel.value = slug;
    var pic = h('div', { class: 'bn-pic' }, h('span', { class: 'muted small' }, 'Drawing the banner…'));
    var status = h('p', { class: 'muted small bn-status' }, '');
    var key = JSON.stringify([o.label, o.name, o.url, o.email, o.tagline, o.tiles, crestRel]);
    var art = bannerCache[key] || (bannerCache = {}, bannerCache[key] = B.build(o));
    art.then(function (a) { return B.preview(a, 1000); }).then(function (cv) { pic.innerHTML = ''; cv.className = 'bn-img'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Banner preview for GBMSF ' + o.name); pic.appendChild(cv); })
      .catch(function (e) { pic.textContent = 'Could not draw the banner: ' + e.message; });
    var busy = false;
    function run(label, fn, ext) {
      if (busy) return; busy = true; status.textContent = label + '…';
      art.then(function (a) { return fn(a, function (i, n) { status.textContent = label + '… ' + Math.round(i / n * 100) + '%'; }); })
        .then(function (blob) { var el = h('a', { href: URL.createObjectURL(blob), download: o.file + ext }); document.body.appendChild(el); el.click(); el.remove(); status.textContent = 'Downloaded ' + o.file + ext + ' (' + (blob.size / 1048576).toFixed(1) + ' MB).'; })
        .catch(function (e) { status.textContent = ''; toast(e.message, 'err'); })
        .then(function () { busy = false; });
    }
    var warn = o.warn.slice();
    if (!o.tiles.length) warn.unshift('No weekly programmes yet. Add them in Calendar, then come back.');
    if (!o.email) warn.push('No chapter email. Add it under Chapters → ' + o.name + ' → Contact (or type one below).');
    if (!crestRel) warn.push('No university logo: the top-right circle is left out. Upload one below if you have it.');
    var crestBox = h('div', { class: 'row', style: { alignItems: 'center', gap: '.6rem' } },
      crestRel ? h('img', { src: mediaUrl(crestRel), alt: '', style: { width: '56px', height: '56px', objectFit: 'contain', borderRadius: '50%', background: '#fff', border: '1px solid var(--line, #ddd)' } }) : null,
      h('button', { type: 'button', class: 'btn-s', onclick: function () { pickCrest(slug).then(function (rel) { if (!rel) return; c.crest = rel; markDirty(); render(); }); } }, crestRel ? 'Change' : 'Upload university logo'),
      crestRel ? h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { c.crest = 'none'; markDirty(); render(); } }, 'Leave it out') : null);
    var tag = h('input', { type: 'text', value: o.tagline, onchange: function (e) { form.tagline = e.target.value; render(); } });
    var mail = h('input', { type: 'text', value: o.email, placeholder: 'e.g. ' + slug + '@gbmsf.org', onchange: function (e) { form.email = e.target.value.trim(); render(); } });
    var progs = o.tiles.length ? h('ul', { class: 'bn-progs' }, o.tiles.map(function (t) { return h('li', null, h('b', null, t.day.charAt(0) + t.day.slice(1).toLowerCase() + ': '), t.items.map(function (x) { return x[0] + ' ' + x[1]; }).join(' · ')); })) : null;
    out.push(h('div', { class: 'bn-wrap' },
      h('section', { class: 'panel bn-left' }, pic),
      h('section', { class: 'panel bn-right' },
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Chapter'), sel),
        pend ? h('p', { class: 'muted small' }, 'Uses the details as they are in the console now, including your ' + pend + ' unpublished change' + (pend > 1 ? 's' : '') + '.') : null,
        warn.length ? h('ul', { class: 'bn-warn' }, warn.map(function (w) { return h('li', null, w); })) : h('p', { class: 'bn-ok' }, 'Ready to print.'),
        h('h2', { class: 'h3' }, 'On the banner'),
        h('dl', { class: 'bn-dl' },
          h('dt', null, 'Logo'), h('dd', null, 'GBMSF ' + o.label),
          h('dt', null, 'Name'), h('dd', null, 'GBMSF ' + o.name),
          h('dt', null, 'Web + QR code'), h('dd', null, o.url.replace(/^https?:\/\//, '')),
          h('dt', null, 'Programmes'), h('dd', null, progs || 'None yet', h('button', { type: 'button', class: 'btn-s btn-s--ghost', style: { marginTop: '.3rem' }, onclick: function () { go('calendar', slug); } }, 'Change in Calendar'))),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'University logo (top right, optional)'), crestBox, h('span', { class: 'field__help' }, 'PNG with a see-through background looks best. Saved with the chapter, so Publish keeps it. Other campuses of the same university use it too.')),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Email on the banner'), mail),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Line under the name'), tag),
        h('h2', { class: 'h3' }, 'Download'),
        h('div', { class: 'row' },
          h('button', { class: 'btn-p', disabled: !o.tiles.length, onclick: function () { run('Making the print PDF', function (a, step) { return B.pdf(a, 150, step); }, '-PRINT.pdf'); } }, 'Print PDF (150 dpi)'),
          h('button', { class: 'btn-g', disabled: !o.tiles.length, onclick: function () { run('Making the JPG', function (a, step) { return B.jpg(a, 150, step).catch(function () { toast('Not enough memory for 150 dpi; making 100 dpi instead.', 'warn'); return B.jpg(a, 100, step); }); }, '-150dpi.jpg'); } }, 'JPG (150 dpi)'),
          h('button', { class: 'btn-g', onclick: function () { run('Making the picture', function (a) { return B.preview(a, 1600).then(function (cv) { return new Promise(function (r) { cv.toBlob(r, 'image/png'); }); }); }, '-preview.png'); } }, 'Preview PNG')),
        h('p', { class: 'muted small', style: { marginTop: '.5rem' } }, h('a', { href: '#', onclick: function (e) { e.preventDefault(); art.then(function (a) { if (!B.printWindow(a)) toast('Allow pop-ups for this page.', 'err'); }); } }, 'Vector PDF'), ': opens a print window; choose "Save as PDF" (Chrome or Edge), margins None, Background graphics on.'),
        status)));
    out.push(h('section', { class: 'panel' }, h('h2', { class: 'h3' }, 'Printing'), h('ul', { class: 'prose' },
      h('li', null, 'Size 5 × 7 ft (1.52 × 2.13 m), portrait. The files have 2 cm extra on every side for trimming (bleed): 1.56 × 2.17 m in all. Tell the printer "print at 5 × 7 ft, trim the 2 cm bleed".'),
      h('li', null, 'Most flex printers want the JPG or the print PDF. 150 dpi is plenty at this size.'),
      h('li', null, 'Flex banner, frontlit, 440 gsm or heavier, solvent / eco-solvent outdoor inks, matte. Hemmed edges with brass eyelets every 30–45 cm.'),
      h('li', null, 'Before paying for the print, open the preview on a computer and scan the QR code with a phone: it must open the chapter page.'),
      h('li', null, 'Use Chrome or Edge on a computer to make the files (about 20–40 seconds). Phones can show the picture but are too small to make the print file.'))));
    return out;
  }
  /* ---------- backdrops (1.39.0): a big square backdrop for any chapter, five templates ---------- */
  var backdropCache = {}, thumbCache = {};
  function backdropsView() {
    var B = window.GBMSF_BANNER, BD = window.GBMSF_BACKDROP, list = chapters();
    var out = [head('Backdrops', 'A big square backdrop for a wall, a stage or a photo spot. Pick a chapter and a template, then download the print file.')];
    if (!list.length) return out.concat([h('section', { class: 'panel' }, h('p', null, 'Add a chapter first.'))]);
    var slug = state.sub && state.data.chapters[state.sub] ? state.sub : list[0]._slug, c = state.data.chapters[slug];
    var form = state.backdropForm = state.backdropForm || { template: 'family', size: '8' };
    if (form.slug !== slug) { form.slug = slug; form.handle = ''; }
    var KNOWN = { UNIOSUN: 'media/crests/uniosun.png' };
    var withCrest = function (o) { var rel = c.crest === 'none' ? '' : o.crest || KNOWN[String(c.shortName || '').toUpperCase()] || ''; o.crestUrl = rel ? mediaUrl(rel) : ''; o.crestRel = rel; return o; };
    var o = withCrest(BD.dataFor(state.data, slug, form));
    var crestRel = o.crestRel;
    var sel = h('select', { onchange: function (e) { go('backdrops', e.target.value); } }, optionNodes(chapterOptions()));
    sel.value = slug;
    var pic = h('div', { class: 'bn-pic' }, h('span', { class: 'muted small' }, 'Drawing the backdrop…'));
    var status = h('p', { class: 'muted small bn-status' }, '');
    var base = [o.label, o.name, o.url, o.handle, o.place, crestRel];
    var key = JSON.stringify(base.concat([o.template]));
    var art = backdropCache[key] || (backdropCache[key] = B.build(o));
    art.then(function (a) { return B.preview(a, 1000); }).then(function (cv) { pic.innerHTML = ''; cv.className = 'bn-img'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Backdrop preview for GBMSF ' + o.name); pic.appendChild(cv); })
      .catch(function (e) { pic.textContent = 'Could not draw the backdrop: ' + e.message; });
    /* small pictures of every template, drawn one after another */
    var thumbs = BD.TEMPLATES.map(function (t) {
      var box = h('div', { class: 'bd-thumb' }, h('span', { class: 'muted small' }, '…'));
      return { t: t, box: box, btn: h('button', { type: 'button', class: 'bd-tpl', 'aria-pressed': String(t.key === o.template), onclick: function () { form.template = t.key; render(); } }, box, h('b', null, t.name), h('small', null, t.note)) };
    });
    art.catch(function () {}).then(function () {
      return thumbs.reduce(function (p, x) {
        return p.then(function () {
          var tk = JSON.stringify(base.concat([x.t.key]));
          var got = thumbCache[tk] || (thumbCache[tk] = (backdropCache[tk] || (backdropCache[tk] = B.build(withCrest(BD.dataFor(state.data, slug, { template: x.t.key, size: form.size, handle: form.handle }))))).then(function (a) { return B.preview(a, 240); }).then(function (cv) { return cv.toDataURL('image/jpeg', 0.85); }));
          return got.then(function (url) { x.box.innerHTML = ''; x.box.appendChild(h('img', { src: url, alt: '', style: { width: '100%', height: '100%', display: 'block' } })); }).catch(function () { x.box.textContent = ''; });
        });
      }, Promise.resolve());
    });
    var busy = false;
    function run(label, fn, ext) {
      if (busy) return; busy = true; status.textContent = label + '…';
      art.then(function (a) { a.opts.print = o.print; a.opts.file = o.file; return fn(a, function (i, n) { status.textContent = label + '… ' + Math.round(i / n * 100) + '%'; }); })
        .then(function (blob) { var el = h('a', { href: URL.createObjectURL(blob), download: o.file + ext }); document.body.appendChild(el); el.click(); el.remove(); status.textContent = 'Downloaded ' + o.file + ext + ' (' + (blob.size / 1048576).toFixed(1) + ' MB).'; })
        .catch(function (e) { status.textContent = ''; toast(e.message, 'err'); })
        .then(function () { busy = false; });
    }
    var warn = [];
    if (!crestRel) warn.push('No university logo: it is left out. Upload one below if you have it.');
    var crestBox = h('div', { class: 'row', style: { alignItems: 'center', gap: '.6rem' } },
      crestRel ? h('img', { src: mediaUrl(crestRel), alt: '', style: { width: '56px', height: '56px', objectFit: 'contain', borderRadius: '50%', background: '#fff', border: '1px solid var(--line, #ddd)' } }) : null,
      h('button', { type: 'button', class: 'btn-s', onclick: function () { pickCrest(slug).then(function (rel) { if (!rel) return; c.crest = rel; markDirty(); render(); }); } }, crestRel ? 'Change' : 'Upload university logo'),
      crestRel ? h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { c.crest = 'none'; markDirty(); render(); } }, 'Leave it out') : null);
    var sizes = h('div', { class: 'bd-sizes' }, BD.SIZES.map(function (s) { return h('button', { type: 'button', class: s.key === String(form.size || '8') ? 'btn-p' : 'btn-g', title: s.note, onclick: function () { form.size = s.key; render(); } }, s.label); }));
    var sizeNote = (BD.SIZES.filter(function (s) { return s.key === String(form.size || '8'); })[0] || BD.SIZES[0]).note;
    var handle = o.template === 'selfie' ? h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Social name on the post'), h('input', { type: 'text', value: o.handle, onchange: function (e) { form.handle = e.target.value.trim(); render(); } }), h('span', { class: 'field__help' }, 'From the chapter\'s Instagram, if set.')) : null;
    out.push(h('div', { class: 'bn-wrap' },
      h('section', { class: 'panel bn-left' }, pic),
      h('section', { class: 'panel bn-right' },
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Chapter'), sel),
        h('span', { class: 'field__label' }, 'Template'),
        h('div', { class: 'bd-tpls' }, thumbs.map(function (x) { return x.btn; })),
        h('span', { class: 'field__label' }, 'Size'), sizes, h('p', { class: 'muted small', style: { margin: '.3rem 0 .9rem' } }, sizeNote),
        warn.length ? h('ul', { class: 'bn-warn' }, warn.map(function (w) { return h('li', null, w); })) : h('p', { class: 'bn-ok' }, 'Ready to print.'),
        handle,
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'University logo (optional)'), crestBox, h('span', { class: 'field__help' }, 'Same logo as the wall banner. A big PNG looks best.')),
        h('h2', { class: 'h3' }, 'Download'),
        h('div', { class: 'row' },
          h('button', { class: 'btn-p', onclick: function () { run('Making the print PDF', function (a, step) { return B.pdf(a, 100, step); }, '-PRINT.pdf'); } }, 'Print PDF (100 dpi)'),
          h('button', { class: 'btn-g', onclick: function () { run('Making the JPG', function (a, step) { return B.jpg(a, 100, step).catch(function () { toast('Not enough memory; making 80 dpi instead.', 'warn'); return B.jpg(a, 80, step); }); }, '-100dpi.jpg'); } }, 'JPG (100 dpi)'),
          h('button', { class: 'btn-g', onclick: function () { run('Making the picture', function (a) { return B.preview(a, 1600).then(function (cv) { return new Promise(function (r) { cv.toBlob(r, 'image/png'); }); }); }, '-preview.png'); } }, 'Preview PNG')),
        h('p', { class: 'muted small', style: { marginTop: '.5rem' } }, h('a', { href: '#', onclick: function (e) { e.preventDefault(); art.then(function (a) { if (!B.printWindow(a)) toast('Allow pop-ups for this page.', 'err'); }); } }, 'Vector PDF'), ': opens a print window at 8 × 8 ft; choose "Save as PDF", margins None, Background graphics on.'),
        status)));
    out.push(h('section', { class: 'panel' }, h('h2', { class: 'h3' }, 'Printing'), h('ul', { class: 'prose' },
      h('li', null, 'Square, ' + o.print.ft + ' × ' + o.print.ft + ' ft, with ' + (o.print.BL / 10) + ' cm extra on every side for trimming. Tell the printer "print at ' + o.print.ft + ' × ' + o.print.ft + ' ft, trim the bleed".'),
      h('li', null, 'Indoor: flex or fabric on a pop-up or X-frame stand. Outdoor: 440 gsm flex with eyelets, or mesh flex if it is windy.'),
      h('li', null, 'People stand in front of it, so the main words are at the top. Hang it with the bottom near the floor.'),
      h('li', null, 'Use Chrome or Edge on a computer to make the files (up to a minute).'))));
    return out;
  }
  /* ---------- venue flyers (1.40.0): black-and-white handbills, 4 or 6 on an A4 page ---------- */
  var flyerCache = {};
  function flyersView() {
    var B = window.GBMSF_BANNER, F = window.GBMSF_FLYER, list = chapters();
    var out = [head('Venue flyers', 'Small black-and-white flyers with the venue and the weekly programmes, 4 or 6 on an A4 page. Print, photocopy, cut.')];
    if (!list.length) return out.concat([h('section', { class: 'panel' }, h('p', null, 'Add a chapter first.'))]);
    var slug = state.sub && state.data.chapters[state.sub] ? state.sub : list[0]._slug, c = state.data.chapters[slug];
    var form = state.flyerForm = state.flyerForm || { per: '4' };
    var o = F.dataFor(state.data, slug, form);
    var sel = h('select', { onchange: function (e) { go('flyers', e.target.value); } }, optionNodes(chapterOptions()));
    sel.value = slug;
    var pic = h('div', { class: 'bn-pic fy-pic' }, h('span', { class: 'muted small' }, 'Drawing the flyers…'));
    var status = h('p', { class: 'muted small bn-status' }, '');
    var key = JSON.stringify([o.label, o.name, o.url, o.email, o.tiles, o.venue, o.address, o.directions, o.per]);
    var art = flyerCache[key] || (flyerCache[key] = B.build(o));
    art.then(function (a) { return B.preview(a, 900); }).then(function (cv) { pic.innerHTML = ''; cv.className = 'bn-img'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Venue flyers for GBMSF ' + o.name + ', ' + o.per + ' per page'); pic.appendChild(cv); })
      .catch(function (e) { pic.textContent = 'Could not draw the flyers: ' + e.message; });
    var busy = false;
    function run(label, fn, ext) {
      if (busy) return; busy = true; status.textContent = label + '…';
      art.then(function (a) { return fn(a, function (i, n) { status.textContent = label + '… ' + Math.round(i / n * 100) + '%'; }); })
        .then(function (blob) { var el = h('a', { href: URL.createObjectURL(blob), download: o.file + ext }); document.body.appendChild(el); el.click(); el.remove(); status.textContent = 'Downloaded ' + o.file + ext + ' (' + (blob.size / 1048576).toFixed(1) + ' MB).'; })
        .catch(function (e) { status.textContent = ''; toast(e.message, 'err'); })
        .then(function () { busy = false; });
    }
    /* The venue is the chapter's own (Chapters → Venue & map), so the chapter page shows it too. */
    var v = function () { return c.venue = c.venue || {}; };
    var setV = function (k) { return function (e) { var val = e.target.value.trim(); if ((v()[k] || '') === val) return; v()[k] = val; markDirty(); render(); }; };
    var vName = String((c.venue || {}).name || '');
    var per = h('div', { class: 'bd-sizes' }, F.LAYOUTS.map(function (l) { return h('button', { type: 'button', class: l.key === String(form.per) ? 'btn-p' : 'btn-g', 'aria-pressed': String(l.key === String(form.per)), onclick: function () { form.per = l.key; render(); } }, l.label); }));
    var perNote = (F.LAYOUTS.filter(function (l) { return l.key === String(form.per); })[0] || F.LAYOUTS[0]).note;
    var progs = o.tiles.length ? h('ul', { class: 'bn-progs' }, o.tiles.map(function (t) { return h('li', null, h('b', null, t.day.charAt(0) + t.day.slice(1).toLowerCase() + ': '), t.items.map(function (x) { return x[0] + ' ' + x[1]; }).join(' · ')); })) : null;
    out.push(h('div', { class: 'bn-wrap' },
      h('section', { class: 'panel bn-left' }, pic),
      h('section', { class: 'panel bn-right' },
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Chapter'), sel),
        h('span', { class: 'field__label' }, 'Flyers on each A4 page'), per, h('p', { class: 'muted small', style: { margin: '.3rem 0 .9rem' } }, perNote),
        o.warn.length ? h('ul', { class: 'bn-warn' }, o.warn.map(function (w) { return h('li', null, w); })) : h('p', { class: 'bn-ok' }, 'Ready to print.'),
        h('h2', { class: 'h3' }, 'Venue'),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Venue name'), h('input', { type: 'text', value: o.venue ? vName : '', placeholder: 'e.g. Lecture Theatre 2, Faculty of Science', onchange: setV('name') })),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Address / landmark'), h('input', { type: 'text', value: String((c.venue || {}).address || ''), placeholder: o.address, onchange: setV('address') })),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Directions for first-timers'), h('textarea', { rows: 3, placeholder: 'e.g. Through the main gate, past the library. The building with the arches.', onchange: setV('directions') }, String((c.venue || {}).directions || '')),
          h('span', { class: 'field__help' }, 'Saved with the chapter, so the chapter page shows it too. Publish to keep it. Short is best.')),
        h('h2', { class: 'h3' }, 'Also on the flyer'),
        h('dl', { class: 'bn-dl' },
          h('dt', null, 'Logo'), h('dd', null, 'GBMSF ' + o.label),
          h('dt', null, 'QR code'), h('dd', null, o.url.replace(/^https?:\/\//, '')),
          h('dt', null, 'Email'), h('dd', null, o.email || '—'),
          h('dt', null, 'Programmes'), h('dd', null, progs || 'None yet', h('button', { type: 'button', class: 'btn-s btn-s--ghost', style: { marginTop: '.3rem' }, onclick: function () { go('calendar', slug); } }, 'Change in Calendar'))),
        h('h2', { class: 'h3' }, 'Download'),
        h('div', { class: 'row' },
          h('button', { class: 'btn-p', onclick: function () { run('Making the PDF', function (a, step) { return F.pdf(a, 600, step); }, '.pdf'); } }, 'Print PDF (A4)'),
          h('button', { class: 'btn-g', onclick: function () { run('Making the picture', function (a) { return B.preview(a, 1600).then(function (cv) { return new Promise(function (r) { cv.toBlob(r, 'image/png'); }); }); }, '-preview.png'); } }, 'Preview PNG')),
        h('p', { class: 'muted small', style: { marginTop: '.5rem' } }, h('a', { href: '#', onclick: function (e) { e.preventDefault(); art.then(function (a) { if (!B.printWindow(a)) toast('Allow pop-ups for this page.', 'err'); }); } }, 'Print now'), ': opens a print window. Paper A4, margins None, scale 100%.'),
        status)));
    out.push(h('section', { class: 'panel' }, h('h2', { class: 'h3' }, 'Printing'), h('ul', { class: 'prose' },
      h('li', null, 'Pure black on white, so it prints and photocopies cleanly on any printer. Print one page, then photocopy it.'),
      h('li', null, 'Print at 100% ("Actual size"), not "Fit to page", so the cut lines land in the right place.'),
      h('li', null, 'Cut along the dashed lines (a guillotine at a business centre is fastest). Each flyer has a white border, so a slightly off cut is fine.'),
      h('li', null, 'Scan the QR code on a printed copy before making many: it must open the chapter page.'))));
    return out;
  }
  /* ---------- Print studio (1.41.0) ---------- */
  /* ---------- Short links (1.47.0): gbmsf.org/link/<name>/ opens any page or form, with a share picture, a count and a QR code ---------- */
  function linkList() { var d = state.data; if (!d.links || !Array.isArray(d.links.links)) d.links = { links: [] }; return d.links.links; }
  function linkPrefix(ch) { return ch && ch !== 'national' ? ch + '-' : ''; }
  function siteBase() { return String((state.data.settings || {}).siteUrl || 'https://gbmsf.org').replace(/\/+$/, ''); }
  function linkUrl(l) { return siteBase() + '/link/' + l.slug + '/'; }
  function linkShort(l) { return siteBase().replace(/^https?:\/\//, '') + '/link/' + l.slug; }
  function linkProblem(l) {
    if (!l.slug || l.slug === linkPrefix(l.chapter)) return 'Give the link a name.';
    if (!G.model.linkSlugOk(l.slug)) return 'Use only small letters, numbers and dashes (no spaces), e.g. registration-form.';
    if (l.chapter && l.slug.indexOf(linkPrefix(l.chapter)) !== 0) return 'Chapter links start with ' + linkPrefix(l.chapter);
    if (!l.chapter) { var hit = chapters().filter(function (c) { return l.slug.indexOf(c._slug + '-') === 0; })[0]; if (hit) return 'Names starting with "' + hit._slug + '-" are kept for GBMSF ' + chapterNm(hit) + '. Pick that chapter under "For", or choose another name.'; }
    if (linkList().filter(function (x) { return x !== l && x.slug === l.slug; }).length) return 'Another link already uses this name.';
    if (!String(l.to || '').trim()) return 'Paste where the link should go.';
    if (!G.model.linkTarget(l.to, siteBase())) return 'Where it goes must be a web address (https://…) or a page of this site (/events/…).';
    return '';
  }
  function linkCardHtml(l) {
    var c = l.chapter ? state.data.chapters[l.chapter] : null;
    var lockup = c ? G.brand.chapterLockup(chapterLogoLabel(Object.assign({ _slug: l.chapter }, c)), 'reverse') : null;
    var kicker = l.kicker || (c ? 'GBMSF ' + chapterNm(c) : 'GBMSF');
    var tok = document.querySelector('link[href*="tokens.css"]');
    return G.pages.ogCard(G.pages.brandCss(), l.title || 'Title of the link', kicker, lockup).replace('<style>', (tok ? '<link rel="stylesheet" href="' + tok.href + '">' : '') + '<style>');
  }
  function linkQr(l, o) {
    var dark = o.black ? '#000000' : '#1B1464';
    return G.qr.svg(linkUrl(l), { ecc: 'M', margin: 4, dark: dark, light: '#FFFFFF', logo: o.icon ? (o.black ? G.brand.mark('navy').replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="#000"') : G.brand.mark('color')) : null });
  }
  function saveBlob(blob, name) { var a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.appendChild(a); a.click(); a.remove(); }
  function svgToPng(svg, px) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () { var c = document.createElement('canvas'); c.width = c.height = px; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, px, px); x.drawImage(img, 0, 0, px, px); c.toBlob(res, 'image/png'); };
      img.onerror = rej;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="' + px + '" height="' + px + '" '));
    });
  }
  function copyText(t) {
    var ok = function () { toast('Copied: ' + t); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { prompt('Copy this link:', t); });
    else prompt('Copy this link:', t);
  }
  function linksView() {
    var list = linkList();
    if (state.sub != null && list[+state.sub]) return linkEditor(list[+state.sub], +state.sub);
    state.linksFor = state.linksFor || 'all';
    var q = state.linksQ || '';
    var forOpts = [['all', 'All links'], ['national', 'GBMSF National']].concat(chapterOptions());
    var sel = h('select', { onchange: function (e) { state.linksFor = e.target.value; render(); } }, optionNodes(forOpts)); sel.value = state.linksFor;
    var search = h('input', { type: 'text', placeholder: 'Title, name or address', value: q, oninput: function (e) { state.linksQ = e.target.value; drawRows(); } });
    var rows = h('div', { class: 'rows' });
    function drawRows() {
      var s = (state.linksQ || '').toLowerCase();
      var shown = list.map(function (l, i) { return { l: l, i: i }; }).filter(function (x) {
        var f = state.linksFor;
        if (f === 'national' && x.l.chapter) return false;
        if (f !== 'all' && f !== 'national' && x.l.chapter !== f) return false;
        return !s || [x.l.slug, x.l.title, x.l.to].join(' ').toLowerCase().indexOf(s) >= 0;
      }).sort(function (a, b) { return String(b.l.created || '').localeCompare(String(a.l.created || '')) || a.l.slug.localeCompare(b.l.slug); });
      rows.innerHTML = '';
      if (!shown.length) rows.appendChild(h('p', { class: 'muted' }, list.length ? 'No links match.' : 'No links yet. Press "New link" to make the first one.'));
      shown.forEach(function (x) {
        var l = x.l, c = l.chapter ? state.data.chapters[l.chapter] : null, bad = linkProblem(l);
        rows.appendChild(h('button', { class: 'rowitem lk-row', onclick: function () { go('links', String(x.i)); } },
          h('div', { class: 'lk-row__main' }, h('b', null, l.title || l.slug || '(new link)'), h('small', { class: 'muted' }, linkShort(l) + '  →  ' + (String(l.to || '').replace(/^https?:\/\/(www\.)?/, '').slice(0, 60) || '?'))),
          h('span', { class: 'pill' + (c ? ' pill--b' : '') }, c ? 'GBMSF ' + chapterNm(c) : 'National'),
          l.off ? h('span', { class: 'pill pill--y' }, 'Switched off') : null,
          bad ? h('span', { class: 'pill pill--r' }, 'Needs fixing') : null));
      });
    }
    drawRows();
    var gc = gcHost();
    return [head('Short links', 'Short web addresses like ' + siteBase().replace(/^https?:\/\//, '') + '/link/registration that open any page or form. Each one has a share picture, a QR code, and counts how many people used it.',
      [h('button', { class: 'btn-p', onclick: function () {
        var ch = state.linksFor !== 'all' && state.linksFor !== 'national' ? state.linksFor : '';
        list.push({ slug: linkPrefix(ch), to: '', title: '', description: '', chapter: ch, created: today() });
        markDirty(); go('links', String(list.length - 1));
      } }, '+ New link')]),
      h('div', { class: 'card' },
        h('div', { class: 'row lk-tools' }, h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Show'), sel), h('label', { class: 'field', style: { flex: 1 } }, h('span', { class: 'field__label' }, 'Search'), search)),
        rows,
        h('p', { class: 'muted small', style: { marginTop: '1rem' } }, 'Chapter links always start with the chapter, e.g. ' + siteBase().replace(/^https?:\/\//, '') + '/link/uniosun-registration, so you can tell whose link it is. New links and changes work about 2 minutes after you Publish.' + (gc ? '' : ' To count visits, add your GoatCounter code in Scan & Discover → Setup.')))];
  }
  function linkEditor(l, idx) {
    var c0 = l.chapter || '';
    var prefixEl = h('span', { class: 'lk-prefix' });
    var rest = h('input', { type: 'text', placeholder: 'registration-form', autocapitalize: 'off', spellcheck: false, oninput: function (e) {
      var v = U.slugify(e.target.value.replace(/\s+/g, '-')); if (e.target.value.slice(-1) === '-') v += '-';
      l.slug = linkPrefix(l.chapter) + v.replace(/^-+/, ''); markDirty(); refresh();
    }, onchange: function () { l.slug = l.slug.replace(/-+$/, ''); setPrefix(); refresh(); } });
    var setPrefix = function () { prefixEl.textContent = siteBase().replace(/^https?:\/\//, '') + '/link/' + linkPrefix(l.chapter); rest.value = l.slug.slice(linkPrefix(l.chapter).length); };
    var forSel = h('select', { onchange: function (e) {
      var old = linkPrefix(l.chapter), r = l.slug.indexOf(old) === 0 ? l.slug.slice(old.length) : l.slug;
      l.chapter = e.target.value === 'national' ? '' : e.target.value; l.slug = linkPrefix(l.chapter) + r; markDirty(); setPrefix(); refresh(); drawCard();
    } }, optionNodes([['national', 'GBMSF National']].concat(chapterOptions())));
    forSel.value = c0 || 'national'; setPrefix();
    var msg = h('p', { class: 'lk-msg' });
    var shortBox = h('div', { class: 'lk-short' });
    var frame = h('iframe', { class: 'lk-card', title: 'Share picture preview', tabindex: '-1' });
    var cardWrap = h('div', { class: 'lk-cardwrap' }, frame);
    var fitCard = function () { frame.style.transform = 'scale(' + (cardWrap.clientWidth / 1200 || 0.4) + ')'; };
    if (window.ResizeObserver) new ResizeObserver(fitCard).observe(cardWrap); else setTimeout(fitCard, 50);
    var cardT;
    function drawCard() {
      clearTimeout(cardT);
      cardT = setTimeout(function () {
        if (l.image) { cardWrap.innerHTML = ''; cardWrap.appendChild(h('img', { src: mediaUrl(l.image), alt: 'Share picture', class: 'lk-cardimg' })); return; }
        if (!cardWrap.contains(frame)) { cardWrap.innerHTML = ''; cardWrap.appendChild(frame); }
        frame.srcdoc = linkCardHtml(l);
      }, 250);
    }
    var qrOpt = state.linkQr = state.linkQr || { icon: true, black: false };
    var qrBox = h('div', { class: 'lk-qr' });
    function drawQr() { qrBox.innerHTML = linkQr(l, qrOpt); }
    function refresh() {
      var bad = linkProblem(l);
      msg.textContent = bad; msg.style.display = bad ? '' : 'none';
      shortBox.textContent = linkShort(l);
      drawQr();
    }
    var f = function (k, t, lab, ph, help) { return field({ k: k, t: t, l: lab, ph: ph, h: help }, l, { onChange: function () { refresh(); drawCard(); } }); };
    var dlName = 'gbmsf-link-' + (l.slug || 'new') + '-qr';
    var gc = gcHost();
    refresh(); drawCard();
    return [head(l.title || 'New link', null, [h('button', { class: 'btn-g', onclick: function () { go('links'); } }, '← All links')]),
      h('div', { class: 'lk-grid' },
        h('div', { class: 'card' },
          h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'For'), forSel, h('span', { class: 'field__help' }, 'National, or the chapter that owns this link.')),
          h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Short address', h('b', { class: 'req' }, ' *')), h('div', { class: 'lk-slug' }, prefixEl, rest), h('span', { class: 'field__help' }, 'Small letters, numbers and dashes. Keep it short and easy to say.')),
          f('to', 'text', 'Goes to *', 'https://forms.gle/… or /events/convention/', 'A full web address (Google Form, WhatsApp group, YouTube…) or a page of this site. You can change it later: the short link and its QR code stay the same.'),
          f('title', 'text', 'Title', 'Register for the National Convention', 'Shown on the share picture and in WhatsApp or Facebook previews.'),
          f('description', 'textarea', 'Description', 'Three days of fire. Register before 31 January.', 'One or two lines under the title in link previews.'),
          f('kicker', 'text', 'Small line above the title', l.chapter ? 'GBMSF ' + chapterNm(state.data.chapters[l.chapter] || { shortName: '' }) : 'GBMSF', 'Optional. Leave empty to show the chapter (or GBMSF).'),
          field({ k: 'image', t: 'image', ratio: 1.905, fold: true, l: 'Use your own share picture (optional)', h: '1200 × 630 works best. Leave empty to use the picture made for you.' }, l, { onChange: function () { drawCard(); } }),
          f('off', 'bool', 'Switch this link off', '', 'People who open it are sent to the home page instead.'),
          msg,
          h('div', { class: 'row', style: { marginTop: '1rem' } },
            h('button', { class: 'btn-g', style: { color: 'var(--gb-red-deep, #B40500)' }, onclick: function () { if (!confirm('Delete the link ' + linkShort(l) + '? QR codes already printed for it will stop working.')) return; list.splice(idx, 1); markDirty(); go('links'); } }, 'Delete link'))),
        h('div', null,
          h('div', { class: 'card' },
            h('h3', null, 'Share it'),
            shortBox,
            h('div', { class: 'row' },
              h('button', { class: 'btn-p', onclick: function () { if (linkProblem(l)) return toast(linkProblem(l), 'err'); copyText(linkUrl(l).replace(/\/$/, '')); } }, 'Copy link'),
              h('button', { class: 'btn-g', onclick: function () { var t = G.model.linkTarget(l.to, siteBase()); if (t) window.open(t, '_blank', 'noopener'); else toast('Add where the link goes first.', 'err'); } }, 'Test where it goes'),
              gc && l.slug ? h('a', { class: 'btn-g', href: gc + '/?filter=' + encodeURIComponent('/link/' + l.slug + '/'), target: '_blank', rel: 'noopener' }, 'See visits') : null),
            h('p', { class: 'muted small' }, gc ? 'Visits are counted in GoatCounter under /link/' + (l.slug || '…') + '/.' : 'Add your GoatCounter code (Scan & Discover → Setup) to count visits.')),
          h('div', { class: 'card' },
            h('h3', null, 'Share picture'),
            cardWrap,
            h('p', { class: 'muted small' }, 'WhatsApp, Facebook and X show this when the link is shared. WhatsApp may keep an old picture for a while after a change.')),
          h('div', { class: 'card' },
            h('h3', null, 'QR code'),
            h('div', { class: 'lk-qrrow' }, qrBox,
              h('div', null,
                h('label', { class: 'field field--bool' }, h('input', { type: 'checkbox', checked: qrOpt.icon, onchange: function (e) { qrOpt.icon = e.target.checked; drawQr(); } }), h('span', null, 'GBMSF icon in the middle')),
                h('label', { class: 'field field--bool' }, h('input', { type: 'checkbox', checked: qrOpt.black, onchange: function (e) { qrOpt.black = e.target.checked; drawQr(); } }), h('span', null, 'Black (for black and white printing)')),
                h('div', { class: 'row' },
                  h('button', { class: 'btn-p', onclick: function () { if (linkProblem(l)) return toast(linkProblem(l), 'err'); saveBlob(new Blob([linkQr(l, qrOpt)], { type: 'image/svg+xml' }), dlName + '.svg'); } }, 'SVG (for designers)'),
                  h('button', { class: 'btn-g', onclick: function () { if (linkProblem(l)) return toast(linkProblem(l), 'err'); svgToPng(linkQr(l, qrOpt), 1200).then(function (b) { saveBlob(b, dlName + '.png'); }); } }, 'PNG 1200 px')),
                h('p', { class: 'muted small' }, 'The QR code opens the short link, so it keeps working if you change where the link goes. SVG stays sharp at any size; keep the white border around it.'))))))];
  }
  function printView() {
    var list = chapters();
    var out = [head('Print studio', 'Flyers, posters, badges, certificates, banners and more. Pick a chapter, then what to make.')];
    if (!list.length) return out.concat([h('section', { class: 'panel' }, h('p', null, 'Add a chapter first.'))]);
    var slug = state.printFor && state.data.chapters[state.printFor] ? state.printFor : list[0]._slug;
    var sel = h('select', { onchange: function (e) { state.printFor = e.target.value; render(); } }, optionNodes(chapterOptions()));
    sel.value = slug;
    var c = state.data.chapters[slug], nm = 'GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : '');
    var open = function (it) { if (it.view === 'chapters') { openSection('chapter', 'Basics'); go('chapters', slug); } else if (it.view === 'make') go('make', it.sub, slug); else go(it.view, it.chapter ? slug : it.sub); };
    out.push(h('section', { class: 'panel ps-for' }, h('label', { class: 'field', style: { margin: 0 } }, h('span', { class: 'field__label' }, 'Chapter'), sel)));
    PRINT_ITEMS.forEach(function (g) {
      out.push(h('h2', { class: 'h3 ps-grp' }, g.group));
      out.push(h('div', { class: 'ps-grid' }, g.items.map(function (it) {
        return h('button', { type: 'button', class: 'ps-card', onclick: function () { open(it); } },
          h('span', { class: 'ps-ic', html: G.icons[it.ic] || '' }),
          h('b', null, it.name), h('small', { class: 'ps-size' }, it.size), h('small', null, it.note),
          h('span', { class: 'ps-for-tag' }, it.national ? 'For ' + nm + ' or National' : it.chapter ? 'For ' + nm : it.view === 'letters' || it.view === 'links' ? 'National + every chapter' : 'All campuses'));
      })));
    });
    out.push(packsPanel(slug));
    return out;
  }
  /* ---------- Print kit items (1.42.0): posters, signs, cards, semester card, badges, certificates, roll-up ---------- */
  var CERT_COURSES = ['Foundational class', 'Workers’ training', 'Leadership training'];
  var mkPhotos = {};
  function mkForm(key, who) { state.mk = state.mk || {}; var k = key + '@' + who; return state.mk[k] = state.mk[k] || {}; }
  function mkWhoName(who) { if (who === 'national') return 'GBMSF National'; var c = state.data.chapters[who]; return c ? 'GBMSF ' + c.shortName + (c.campus ? ' ' + c.campus : '') : who; }
  function mkFile(who, what) { return mkWhoName(who).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + what; }
  function mkOcc(who) {
    var t = today(), c = state.data.chapters[who]; if (!c) return [];
    G.calendar.migrate(c);
    return G.calendar.occurrences(c, { from: t, to: U.addDays(t, 120), events: eventsFor(who), today: t }).filter(function (x) { return !x.cancelled; });
  }
  function mkOccLabel(x) { return U.fmtDate(x.date, 'short').replace(/, \d{4}$/, '') + ' · ' + U.weekday(x.date).slice(0, 3) + ' · ' + (x.topic ? x.topic + ' (' + x.title + ')' : x.title); }
  /* The current team, one entry per person (two offices = office + also) */
  function mkTeam(who) {
    var t = today(), L = state.data.leadership || {}, nat = who === 'national';
    var sess = nat ? (L.national || []) : ((state.data.chapters[who] || {}).executives || []);
    var cur = G.model.currentSession(sess, t) || sess[0];
    if (!cur) return { session: '', people: [] };
    var by = {}, out = [];
    (cur.members || cur.people || []).forEach(function (m) {
      var pr = personById(m.person), name = String((pr && pr.name) || m.name || '').trim(); if (!name) return;
      var k = m.person || name.toLowerCase(), e = by[k], photo = m.photo || (pr && pr.photo) || '';
      if (!e) { e = by[k] = { key: k, name: name, offices: [], photo: photo }; out.push(e); }
      if (m.office) { if (m.main) e.offices.unshift(m.office); else e.offices.push(m.office); }
      if (!e.photo) e.photo = photo;
    });
    var foot = (nat ? 'National Cabinet' : 'Executive') + (cur.session ? ' · ' + cur.session : '');
    var vp = function (x) { return x && x.length > 26 ? x.replace(/^Vice[- ]President,?\s*/i, 'VP, ') : x || ''; };
    out.forEach(function (e) { e.offices = e.offices.map(vp); e.office = e.offices[0] || ''; e.also = e.offices[1] || ''; e.foot = foot; });
    if (nat) (L.coordinators || []).filter(function (p) { return p.current && p.name; }).forEach(function (p) { out.push({ key: 'coord:' + p.name, name: (p.title ? p.title + ' ' : '') + p.name, office: 'National Coordinator', also: '', photo: p.photo || '', foot: 'GBMSF National' }); });
    return { session: cur.session || '', people: out, foot: foot };
  }
  function mkLines(s) { return String(s || '').split(/\n/).map(function (l) { return l.split('|').map(function (x) { return x.trim(); }); }).filter(function (p) { return p[0]; }); }
  function mkPhoto(url) {
    if (!url) return Promise.resolve('');
    var u = mediaUrl(url);
    if (mkPhotos[u] != null) return Promise.resolve(mkPhotos[u]);
    return window.GBMSF_PRINT.toData(u).then(function (d) { return (mkPhotos[u] = d || ''); }, function () { return (mkPhotos[u] = ''); });
  }
  /* Defaults for each item, filled once per chapter (editing a field keeps the edit) */
  function mkDefaults(key, who, f, o) {
    if (key === 'progs') {
      var oc = mkOcc(who), y = oc.filter(function (q) { return q.key + '|' + q.date === f.occ; })[0];
      if (!y && f.occ !== 'own') { y = oc[0]; if (y) f.occ = y.key + '|' + y.date; }
      if (y && f.filled !== f.occ) { f.filled = f.occ; Object.assign(f, progFromOcc(y, o), { photoUp: '' }); }
      if (!y && f.filled == null) { f.filled = 'own'; Object.assign(f, { tpl: 'navy', hook: 'Join us this Sunday!', title: 'Sunday Service', preacher: '', bibleText: '', date: '', timeText: '', venue: o.venue, link: '', photo: '' }); }
      f.rules = f.rules || { sunday: 'navy', other: 'yellow', event: 'white' };
    }
    if (key === 'signs' && f.venue == null) { f.venue = o.venue; f.bottom = window.GBMSF_PRINT.progLine(o); f.arrows = ['right', 'left', 'up']; }
    if (key === 'rollup' && f.tagline == null) f.tagline = 'Your campus family.';
    if (key === 'semester' && f.dates == null) {
      var c = state.data.chapters[who], t = today(), sem = G.calendar.semesterOf(c, t) || G.calendar.nextSemester(c, t);
      var from = sem ? sem.from : t, to = sem && sem.to ? sem.to : U.addDays(from, 120);
      var team = mkTeam(who);
      f.session = (team.session ? team.session + ' session' : '').toUpperCase();
      f.semester = sem && sem.name ? sem.name : 'This semester';
      G.calendar.migrate(c);
      f.dates = G.calendar.occurrences(c, { from: from < t ? t : from, to: to, events: eventsFor(who), today: t })
        .filter(function (x) { return !x.cancelled && (x.kind === 'event' || x.topic); }).slice(0, 14)
        .map(function (x) { return x.date + ' | ' + (x.topic || x.title) + ' | ' + U.fmtTime(x.time); }).join('\n');
    }
    if (key === 'badges' && f.size == null) { f.size = 'id'; f.off = {}; f.extra = ''; }
    if (key === 'certs' && f.type == null) {
      f.type = 'completion'; f.course = (state.data.settings.certCourses || CERT_COURSES)[0]; f.names = '';
      f.sign1 = who === 'national' ? 'National President' : 'President, ' + mkWhoName(who);
      f.sign2 = who === 'national' ? 'National Coordinator' : 'General Secretary';
      f.dateText = U.fmtDate(today());
    }
  }
  /* The pages for an item (Promise: photos load first) */
  function mkPages(key, who, f) {
    if (key === 'signpost') { var Ps = window.GBMSF_PRINT, os = Ps.base(state.data, who); if (f.size == null) { f.size = '4x4'; f.arrow = 'right'; f.venue = os.venue; f.address = os.address; f.lead = 'We meet at'; f.call = 'Join us!'; f.tagline = 'Your campus family.'; } if (f.crest == null) f.crest = 'show';
      /* university logo (1.48.2): the same one as the wall banner */
      var sc = state.data.chapters[who], sb = sc && window.GBMSF_BANNER ? window.GBMSF_BANNER.dataFor(state.data, who, {}) : {};
      var srel = f.crest !== 'show' || !sc || sc.crest === 'none' ? '' : sb.crest || ({ UNIOSUN: 'media/crests/uniosun.png' })[String(sc.shortName || '').toUpperCase()] || '';
      return (srel ? Ps.toData(mediaUrl(srel)).catch(function () { return ''; }) : Promise.resolve('')).then(function (d) { os.crestData = d || ''; return { o: os, pages: [Ps.signpost(os, f, f.size)] }; }); }
    if (key === 'placards') { var Pl = window.GBMSF_PRINT, opl = Pl.base(state.data, who); plDefaults(who, f); return Promise.resolve({ o: opl, count: plList(f).length, pages: Pl.placards(opl, plList(f), f) }); }
    if (key === 'profile') { var Pp = window.GBMSF_PRINT, op = Pp.base(state.data, who); return Promise.resolve({ o: op, pages: Pp.SOCIAL_PROFILES.map(function (x) { return Pp.socialProfile(op, x.key); }) }); }
    if (key === 'progs') { mkDefaults(key, who, f, window.GBMSF_PRINT.base(state.data, who)); return progPages(who, f); }
    var P = window.GBMSF_PRINT, o = P.base(state.data, who);
    mkDefaults(key, who, f, o);
    if (key === 'cards') return Promise.resolve({ o: o, pages: P.cards(o) });
    if (key === 'signs') return Promise.resolve({ o: o, pages: P.signs(o, f) });
    if (key === 'rollup') return Promise.resolve({ o: o, pages: P.rollup(o, f) });
    if (key === 'semester') {
      var dates = mkLines(f.dates).map(function (p) { var iso = /^\d{4}-\d\d-\d\d$/.test(p[0]); return { when: iso ? U.fmtDate(p[0], 'dm') : p[0], day: iso ? U.weekday(p[0]) : '', title: p[1] || '', time: p[2] || '' }; });
      return Promise.resolve({ o: o, pages: P.semester(o, { session: f.session, semester: f.semester, dates: dates }) });
    }
    if (key === 'badges') {
      var team = mkTeam(who), list = team.people.filter(function (p) { return !f.off[p.key]; });
      mkLines(f.extra).forEach(function (p) { list.push({ name: p[0], office: p[1] || '', also: p[2] || '', photo: '', foot: team.foot || mkWhoName(who) }); });
      var sample = !list.length; if (sample) list = [{ name: 'Your Name', office: 'Office', photo: '', foot: team.foot || mkWhoName(who) }];
      return Promise.all(list.map(function (p) { return mkPhoto(p.photo); })).then(function (ph) {
        return { o: o, count: sample ? 0 : list.length, pages: P.badges(o, list.map(function (p, i) { return { name: p.name, office: p.office, also: p.also, photoData: ph[i], foot: p.foot }; }), f.size) };
      });
    }
    if (key === 'certs') {
      var T = P.CERT_TYPES.filter(function (x) { return x.key === f.type; })[0] || P.CERT_TYPES[0];
      var people = mkLines(f.names).map(function (p) { return { name: p[0], what: p[1] || '' }; });
      var cf = { title: T.title, lead: T.lead, verse: T.verse, ref: T.ref, course: f.type === 'service' ? '' : f.course, sign1: f.sign1, sign2: f.sign2, dateText: f.dateText };
      return Promise.resolve({ o: o, count: people.length, pages: P.certs(o, cf, people) });
    }
    return Promise.reject(new Error('Unknown item'));
  }
  /* ---------- Evangelism placards (1.50.0): the wording is kept with the chapter (or National) so each fellowship has its own ---------- */
  function plHome(who) { return who === 'national' ? state.data.settings : state.data.chapters[who]; }
  function plDefaults(who, f) {
    if (f.text != null) return;
    var P = window.GBMSF_PRINT, home = plHome(who) || {};
    f.text = home.placards != null ? String(home.placards) : P.PLACARD_MESSAGES.slice(0, 4).map(function (x) { return x[0] + ' | ' + x[1]; }).join('\n');
    f.size = f.size || 'a3'; f.style = f.style || 'bold'; f.theme = f.theme || 'mix'; f.qr = f.qr || 'show';
  }
  function plList(f) { return mkLines(f.text).slice(0, 40).map(function (p) { return { text: p[0], ref: p[1] || '' }; }); }
  function plSave(who, f) { var home = plHome(who); if (!home) return; if (String(home.placards == null ? '' : home.placards) === f.text) return; home.placards = f.text; markDirty(); }
  /* ---------- Programme flyers (1.43.0) ---------- */
  function mkTitleless(n) { return String(n || '').replace(/^((pastor|pst|rev|reverend|dr|prof|mr|mrs|miss|ms|engr|elder|deacon|deaconess|bro|sis|barr)\.?\s+)+/i, '').trim().toLowerCase(); }
  function mkPhotoFor(name) {
    var k = mkTitleless(name); if (!k) return '';
    var p = peopleData().people.filter(function (x) { return x.photo && mkTitleless(x.name) === k; })[0];
    return p ? p.photo : '';
  }
  function progAuto(x) { return x.kind === 'event' ? 'white' : U.weekday(x.date) === 'Sunday' ? 'navy' : 'yellow'; }
  function progFromOcc(x, o, tpl) {
    var day = U.weekday(x.date), place = (/^(venue )?(to be )?(confirmed|announced|tba|tbc)\.?$/i.test(String(x.venue || '').trim()) ? '' : x.venue) || o.venue || '';
    return { tpl: tpl || progAuto(x), hook: x.kind === 'event' ? 'Don’t miss it!' : 'Join us this ' + day + '!', title: x.topic || x.title, preacher: x.preacher || '', bibleText: x.bibleText || '',
      date: x.date, timeText: U.fmtTimes(x.time, x.endTime).replace('–', ' – '), venue: place, link: x.link || '', photo: mkPhotoFor(x.preacher) };
  }
  function progPages(who, f) {
    var P = window.GBMSF_PRINT, o = P.base(state.data, who);
    return mkPhoto(f.photoUp || f.photo).then(function (ph) {
      var ff = Object.assign({}, f, { photoData: ph });
      return { o: o, pages: P.PROG_SIZES.map(function (s) { return P.progFlyer(o, ff, f.tpl, s.key); }) };
    });
  }
  function progSemester(who) {
    var c = state.data.chapters[who], t = today(); if (!c) return { list: [], to: t };
    var sem = G.calendar.semesterOf(c, t) || G.calendar.nextSemester(c, t), to = sem && sem.to ? sem.to : U.addDays(t, 120);
    G.calendar.migrate(c);
    return { sem: sem, to: to, list: G.calendar.occurrences(c, { from: t, to: to, events: eventsFor(who), today: t }).filter(function (x) { return !x.cancelled; }) };
  }
  function progBatch(who, rules, onlyTopic, say) {
    var P = window.GBMSF_PRINT, o = P.base(state.data, who), S = progSemester(who), files = [], i = 0;
    var list = S.list.filter(function (x) { return !onlyTopic || x.kind === 'event' || x.topic; });
    if (!list.length) return Promise.reject(new Error('No programmes in the Calendar for the rest of this semester.'));
    return list.reduce(function (pr, x) {
      return pr.then(function () {
        i++; say(i, list.length);
        var f = progFromOcc(x, o, x.kind === 'event' ? rules.event : U.weekday(x.date) === 'Sunday' ? rules.sunday : rules.other);
        if (f.tpl === 'red' && !f.photo) f.tpl = x.kind === 'event' ? 'white' : 'navy';
        var base = x.date + '-' + U.slugify(f.title).slice(0, 40);
        return mkPhoto(f.photo).then(function (ph) {
          var ff = Object.assign({}, f, { photoData: ph });
          return P.png(P.progFlyer(o, ff, f.tpl, 'square')).then(function (a) { files.push({ name: base + '-square.png', blob: a }); return P.png(P.progFlyer(o, ff, f.tpl, 'status')); })
            .then(function (a) { files.push({ name: base + '-status.png', blob: a }); });
        });
      });
    }, Promise.resolve()).then(function () { return P.zip(files); }).then(function (z) { return { zip: z, count: list.length }; });
  }
  function mkDownload(blob, name) { var el = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.appendChild(el); el.click(); el.remove(); }
  function makeView() {
    var P = window.GBMSF_PRINT, key = MAKE[state.sub] ? state.sub : 'progs', M = MAKE[key], list = chapters();
    var out = [head(M.name, M.note)];
    if (!list.length) return out.concat([h('section', { class: 'panel' }, h('p', null, 'Add a chapter first.'))]);
    var who = state.sub2 && (state.data.chapters[state.sub2] || (M.national && state.sub2 === 'national')) ? state.sub2 : (state.printFor && state.data.chapters[state.printFor] ? state.printFor : list[0]._slug);
    if (who !== 'national') state.printFor = who;
    var f = mkForm(key, who);
    var sel = h('select', { onchange: function (e) { go('make', key, e.target.value); } }, (M.national ? [h('option', { value: 'national' }, 'GBMSF National')] : []).concat(optionNodes(chapterOptions())));
    sel.value = who;
    var pics = h('div', { class: 'mk-pics' }, h('span', { class: 'muted small' }, 'Drawing…'));
    var info = h('p', { class: 'muted small', style: { margin: '.4rem 0 0' } }, '');
    var status = h('p', { class: 'muted small bn-status' }, '');
    var made = mkPages(key, who, f), busy = false;
    var stamp = state.mkStamp = (state.mkStamp || 0) + 1;
    made.then(function (r) {
      info.textContent = r.pages.length + (key === 'profile' ? ' pictures (shown as the round crop)' : r.pages.length === 1 ? ' page' : ' pages') + (key === 'badges' ? (r.count ? ' · ' + r.count + ' badges' : ' · sample only: tick or type names') : key === 'certs' ? ' · ' + (r.count || 'no') + ' names' : key === 'placards' ? ' · ' + r.count + ' placard' + (r.count === 1 ? '' : 's') + (r.pages.length > 4 ? ' · first 4 shown' : '') : '');
      var show = r.pages.slice(0, key === 'progs' || key === 'profile' ? 3 : key === 'placards' ? 4 : 2);
      return show.reduce(function (p, pg, i) { return p.then(function (arr) { return P.canvasOf(pg, pg.W > pg.H ? 900 : 640).then(function (cv) { arr.push(cv); return arr; }); }); }, Promise.resolve([])).then(function (cvs) {
        if (stamp !== state.mkStamp) return;
        pics.innerHTML = ''; cvs.forEach(function (cv, i) { cv.className = 'mk-img' + (key === 'profile' ? ' mk-round' : ''); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', M.name + ', page ' + (i + 1)); pics.appendChild(cv); });
      });
    }).catch(function (e) { pics.textContent = 'Could not draw this: ' + e.message; });
    function run(label, fn, name) {
      if (busy) return; busy = true; status.textContent = label + '…';
      made.then(function (r) { return fn(r, function (i, n) { status.textContent = label + '… ' + Math.round(i / n * 100) + '%'; }); })
        .then(function (blob) { mkDownload(blob, name); status.textContent = 'Downloaded ' + name + ' (' + (blob.size / 1048576).toFixed(1) + ' MB).'; })
        .catch(function (e) { status.textContent = ''; toast(e.message, 'err'); })
        .then(function () { busy = false; });
    }
    var set = function (k) { return function (e) { f[k] = e.target.value; render(); }; };
    var inp = function (label, k, ph, help) { return h('label', { class: 'field' }, h('span', { class: 'field__label' }, label), h('input', { type: 'text', value: f[k] || '', placeholder: ph || '', onchange: set(k) }), help ? h('span', { class: 'field__help' }, help) : null); };
    var area = function (label, k, rows, ph, help) { return h('label', { class: 'field' }, h('span', { class: 'field__label' }, label), h('textarea', { rows: rows, placeholder: ph || '', onchange: set(k) }, f[k] || ''), help ? h('span', { class: 'field__help' }, help) : null); };
    var pick = function (opts, k) { return h('div', { class: 'bd-sizes' }, opts.map(function (x) { return h('button', { type: 'button', class: x[0] === f[k] ? 'btn-p' : 'btn-g', 'aria-pressed': String(x[0] === f[k]), onclick: function () { f[k] = x[0]; render(); } }, x[1]); })); };
    var opts = [], dl = [], after = [], file = function (w) { return mkFile(who, w); };
    var pdfBtn = function (label, what, pick) { return h('button', { class: dl.length ? 'btn-g' : 'btn-p', onclick: function () { run('Making the PDF', function (r, step) { return P.pdf(pick ? pick(r.pages) : r.pages, mkWhoName(who) + ' ' + M.name, step); }, file(what) + '.pdf'); } }, label); };
    var pngBtn = function (label, what, i) { return h('button', { class: 'btn-g', onclick: function () { run('Making the picture', function (r) { return P.png(r.pages[i]); }, file(what) + '.png'); } }, label); };
    if (key === 'progs') {
      var occ = mkOcc(who);
      var os = h('select', { onchange: function (e) { f.occ = e.target.value; if (f.occ === 'own') f.filled = 'own'; render(); } },
        occ.slice(0, 60).map(function (x) { return h('option', { value: x.key + '|' + x.date }, mkOccLabel(x)); }).concat([h('option', { value: 'own' }, 'Type my own')]));
      os.value = f.occ || 'own';
      var tplPick = h('div', { class: 'bd-sizes' }, P.PROG_TEMPLATES.map(function (t) { return h('button', { type: 'button', class: t.key === f.tpl ? 'btn-p' : 'btn-g', 'aria-pressed': String(t.key === f.tpl), title: t.note, onclick: function () { f.tpl = t.key; render(); } }, t.label); }));
      var up = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: function (e) { var fl = e.target.files[0]; if (!fl) return; var rd = new FileReader(); rd.onload = function () { f.photoUp = rd.result; f.tpl = 'red'; render(); }; rd.readAsDataURL(fl); } });
      opts.push(h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Programme'), os, h('span', { class: 'field__help' }, occ.length ? 'From the Calendar, next 4 months. Picking one fills everything below.' : 'Nothing in the Calendar for the next 4 months. Type the details below.')),
        h('span', { class: 'field__label' }, 'Template'), tplPick, h('p', { class: 'muted small', style: { margin: '.3rem 0 .9rem' } }, (P.PROG_TEMPLATES.filter(function (t) { return t.key === f.tpl; })[0] || {}).note || ''),
        inp('Call line (biggest words)', 'hook', 'Join us this Sunday!'), inp('Topic or programme', 'title', 'Rooted & Built Up'),
        h('div', { class: 'grid2' }, inp('Speaker', 'preacher', 'Bro. Samuel Ige'), inp('Bible text', 'bibleText', 'Colossians 2:6–7')),
        h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Date'), h('input', { type: 'date', value: f.date || '', onchange: set('date') })), inp('Time', 'timeText', '9 – 11am')),
        inp('Venue', 'venue', o_venueHint(who)), inp('Online link (optional)', 'link', 'https://meet.google.com/…', 'With a link, the QR code opens it ("Join online"). Without, it opens the chapter page.'),
        f.tpl === 'red' ? h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Speaker’s photo'), h('div', { class: 'row' }, up, h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { up.click(); } }, f.photoUp || f.photo ? 'Change photo' : 'Choose a photo'), f.photoUp ? h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { f.photoUp = ''; render(); } }, 'Remove') : null),
          h('span', { class: 'field__help' }, f.photo && !f.photoUp ? 'Found in Leaders & executives.' : 'Only used on this computer. People in Leaders & executives are found by name.')) : null);
      dl.push(pngBtn('WhatsApp square', 'flyer-square', 0), pngBtn('WhatsApp status', 'flyer-status', 1), pdfBtn('A4 poster (PDF)', 'flyer-A4', function (p) { return [p[2]]; }),
        h('button', { class: 'btn-g', onclick: function () { run('Making all three', function (r, step) { return P.pdf([r.pages[2]], M.name, step).then(function (pd) { return Promise.all([P.png(r.pages[0]), P.png(r.pages[1])]).then(function (pn) { return P.zip([{ name: file('flyer-square.png'), blob: pn[0] }, { name: file('flyer-status.png'), blob: pn[1] }, { name: file('flyer-A4.pdf'), blob: pd }]); }); }); }, file('programme-flyer') + '.zip'); } }, 'All three (zip)'));
      var SB = progSemester(who), bst = h('p', { class: 'muted small bn-status' }, ''), ruleSel = function (k, label) {
        var sl = h('select', { onchange: function (e) { f.rules[k] = e.target.value; } }, P.PROG_TEMPLATES.map(function (t) { return h('option', { value: t.key }, t.label); })); sl.value = f.rules[k];
        return h('label', { class: 'field' }, h('span', { class: 'field__label' }, label), sl); };
      var only = h('input', { type: 'checkbox', checked: f.onlyTopic || null, onchange: function (e) { f.onlyTopic = e.target.checked; } });
      after.push(h('section', { class: 'panel' }, h('h2', { class: 'h3', style: { marginTop: 0 } }, 'Whole semester at once'),
        h('p', { class: 'muted small' }, SB.list.length + ' programmes in the Calendar from today to ' + (SB.sem && SB.sem.to ? 'the end of ' + (SB.sem.name || 'the semester') + ' (' + U.fmtDate(SB.to, 'short') + ')' : U.fmtDate(SB.to, 'short')) + '. One WhatsApp square and one status picture for each, in one zip. Add topics and speakers in the Calendar first.'),
        h('div', { class: 'grid2 mk-rules' }, ruleSel('sunday', 'Sundays'), ruleSel('other', 'Other weekly programmes'), ruleSel('event', 'Special programmes')),
        h('label', { class: 'mk-checks' }, h('span', null, only, ' Only dates with a topic, and special programmes')),
        h('button', { class: 'btn-p', onclick: function (e) { var btn = e.target; if (btn.disabled) return; btn.disabled = true;
          progBatch(who, f.rules, f.onlyTopic, function (i, n) { bst.textContent = 'Making ' + i + ' of ' + n + '…'; })
            .then(function (r) { var n = file('semester-flyers') + '.zip'; mkDownload(r.zip, n); bst.textContent = 'Downloaded ' + n + ': ' + r.count + ' programmes (' + (r.zip.size / 1048576).toFixed(1) + ' MB).'; })
            .catch(function (er) { bst.textContent = ''; toast(er.message, 'err'); }).then(function () { btn.disabled = false; }); } }, 'Download all (zip)'), bst));
    }
    if (key === 'profile') {
      opts.push(h('p', { class: 'muted small' }, 'Logo and name come from the chapter. Upload the one you like as the profile picture of every account, so people recognise the fellowship anywhere.'));
      P.SOCIAL_PROFILES.forEach(function (x, i) { dl.push(pngBtn(x.label, 'profile-' + x.key, i)); });
      dl.push(h('button', { class: 'btn-p', onclick: function () { run('Making the pictures', function (r) { return Promise.all(r.pages.map(function (pg) { return P.png(pg); })).then(function (bl) { return P.zip(bl.map(function (x, i) { return { name: file('profile-' + P.SOCIAL_PROFILES[i].key + '.png'), blob: x }; })); }); }, file('profile-pictures') + '.zip'); } }, 'All three (zip)'));
    }
    if (key === 'placards') {
      var PS = P.PLACARD_SIZES, cur = PS.filter(function (x) { return x.key === f.size; })[0] || PS[0];
      var lines = String(f.text || '').split('\n'), has = function (m) { return lines.some(function (l) { return l.split('|')[0].trim() === m[0]; }); };
      var plSet = function (t) { f.text = t; plSave(who, f); render(); };
      opts.push(h('span', { class: 'field__label' }, 'Size'), pick(PS.map(function (x) { return [x.key, x.label]; }), 'size'),
        h('p', { class: 'muted small', style: { margin: '.3rem 0 .9rem' } }, cur.size + '. ' + cur.note),
        h('span', { class: 'field__label' }, 'Look'), pick(P.PLACARD_STYLES.map(function (x) { return [x.key, x.label]; }), 'style'),
        h('span', { class: 'field__label', style: { display: 'block', marginTop: '.8rem' } }, 'Colour'), pick(P.PLACARD_THEMES.map(function (x) { return [x.key, x.label]; }), 'theme'),
        h('span', { class: 'field__label', style: { display: 'block', marginTop: '.8rem' } }, 'Web address and QR code at the bottom'), pick([['show', 'Show'], ['hide', 'Hide']], 'qr'),
        h('span', { class: 'field__label', style: { display: 'block', marginTop: '.8rem' } }, 'Messages: tap to add or remove'),
        h('div', { class: 'mk-chips', style: { marginTop: '.2rem' } }, P.PLACARD_MESSAGES.map(function (m) {
          var on = has(m);
          return h('button', { type: 'button', class: 'btn-s' + (on ? '' : ' btn-s--ghost'), 'aria-pressed': String(on), onclick: function () {
            var keep = lines.filter(function (l) { return l.trim() && l.split('|')[0].trim() !== m[0]; });
            plSet((on ? keep : keep.concat([m[0] + ' | ' + m[1]])).join('\n'));
          } }, m[0].replace(/ \/ /g, ' '));
        })),
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Placards (one per line)'),
          h('textarea', { rows: 8, placeholder: 'Jesus is / the way | John 14:6', onchange: function (e) { plSet(e.target.value); } }, f.text || ''),
          h('span', { class: 'field__help' }, 'Change any words. Message | Bible reference. Put " / " where a new line should start. Kept with ' + mkWhoName(who) + ': Publish to save it.')),
        h('button', { type: 'button', class: 'btn-s btn-s--ghost', style: { marginBottom: '.6rem' }, onclick: function () { plSet(P.PLACARD_MESSAGES.slice(0, 4).map(function (x) { return x[0] + ' | ' + x[1]; }).join('\n')); } }, 'Back to the first four'));
      dl.push(pdfBtn('Print PDF (' + cur.label + ')', 'placards-' + cur.key),
        h('button', { class: 'btn-g', onclick: function () { run('Making the pictures', function (r) { return r.pages.reduce(function (p, pg, i) { return p.then(function (a) { return P.png(pg, 1600).then(function (bl) { a.push({ name: file('placard-' + (i + 1) + '.png'), blob: bl }); return a; }); }); }, Promise.resolve([])).then(function (a) { return P.zip(a); }); }, file('placards') + '.zip'); } }, 'Pictures to share (zip)'));
    }
    if (key === 'signpost') {
      opts.push(h('span', { class: 'field__label' }, 'Size'), pick(P.SIGNPOSTS.map(function (x) { return [x.key, x.label]; }), 'size'),
        h('span', { class: 'field__label', style: { display: 'block', marginTop: '.8rem' } }, 'Arrow'), pick([['right', '→ Right'], ['left', '← Left'], ['ahead', '↑ Ahead'], ['none', 'No arrow']], 'arrow'),
        h('p', { class: 'muted small', style: { margin: '.3rem 0 .9rem' } }, 'Make one for each spot, with the arrow pointing to the venue from there. No arrow for the venue itself.'),
        who !== 'national' ? h('span', { class: 'field__label' }, 'University logo') : null, who !== 'national' ? pick([['show', 'Show'], ['hide', 'Hide']], 'crest') : null,
        who !== 'national' ? h('p', { class: 'muted small', style: { margin: '.3rem 0 .9rem' } }, 'The same logo as the wall banner. To add or change it, open Wall banner for this chapter.') : null,
        inp('Big call line', 'call', 'Join us!', 'Type your own, or tap one below. Put " / " between two lines.'),
        h('div', { class: 'mk-chips' }, [['Join us!', 'We meet at'], ['Worship with us!', 'We meet at'], ['New on campus? / Join us!', 'We meet at'], ['Come as you are. / You belong here.', 'Join us at'], ['You are welcome here!', 'We meet at'], ['', 'We meet at']].map(function (c) {
          return h('button', { type: 'button', class: 'btn-s' + (String(f.call || '') === c[0] ? '' : ' btn-s--ghost'), onclick: function () { f.call = c[0]; f.lead = c[1]; render(); } }, c[0] ? c[0].replace(' / ', ' ') : 'No big line');
        })),
        inp('Line above the venue', 'lead', 'We meet at'), inp('Venue', 'venue', o_venueHint(who)), inp('Landmark', 'address', 'Faculty of Science, beside the library'),
        f.size === '4x5' ? inp('Tagline (4 × 5 only)', 'tagline', 'Your campus family.') : null);
      dl.push(pdfBtn('Print PDF (' + String((P.SIGNPOSTS.filter(function (x) { return x.key === f.size; })[0] || {}).label).replace(' (tall)', '') + ')', 'signpost-' + f.size + (f.arrow && f.arrow !== 'none' ? '-' + f.arrow : '')));
    }
    if (key === 'signs') {
      var arrows = f.arrows || [];
      opts.push(h('span', { class: 'field__label' }, 'Arrows (one page each)'), h('div', { class: 'mk-checks' }, P.ARROWS.map(function (a) { return h('label', null, h('input', { type: 'checkbox', checked: arrows.indexOf(a[0]) > -1 || null, onchange: function (e) { f.arrows = P.ARROWS.map(function (x) { return x[0]; }).filter(function (k) { return k === a[0] ? e.target.checked : arrows.indexOf(k) > -1; }); render(); } }), ' ' + a[2]); })),
        inp('Venue', 'venue', 'e.g. Lecture Theatre 2'), inp('Bottom line', 'bottom', 'Sunday service 9am'));
      dl.push(pdfBtn('Print PDF (A4)', 'direction-signs'));
    }
    if (key === 'cards') { opts.push(h('p', { class: 'muted small' }, 'Nothing to fill in: the logo and QR code come from the chapter. Print one page, photocopy, cut into 4.')); dl.push(pdfBtn('Print PDF (A4)', 'first-timer-cards')); }
    if (key === 'rollup') { opts.push(inp('Tagline', 'tagline', 'Your campus family.')); dl.push(pdfBtn('Print PDF (85 × 200 cm)', 'roll-up-85x200cm')); }
    if (key === 'semester') {
      opts.push(h('div', { class: 'grid2' }, inp('Session', 'session', '2026/2027 SESSION'), inp('Semester', 'semester', 'First semester')),
        area('Dates', 'dates', 8, '2027-01-17 | Welcome Home Service | 9am', 'One per line: date | what | time. Filled from the Calendar (special programmes and dates with a topic). Up to 14. Left empty, the card gets lines to write on.'),
        h('button', { type: 'button', class: 'btn-s btn-s--ghost', style: { marginBottom: '.6rem' }, onclick: function () { f.dates = null; render(); } }, 'Fill again from the Calendar'));
      dl.push(pdfBtn('Print PDF (A4)', 'semester-programme'));
    }
    if (key === 'badges') {
      var team = mkTeam(who);
      opts.push(h('span', { class: 'field__label' }, 'Size'), pick(P.BADGES.map(function (b) { return [b.key, b.label + ' · ' + b.size]; }), 'size'),
        h('p', { class: 'muted small', style: { margin: '.3rem 0 .9rem' } }, (P.BADGES.filter(function (b) { return b.key === f.size; })[0] || P.BADGES[0]).note),
        h('span', { class: 'field__label' }, 'Current team' + (team.session ? ' (' + team.session + ')' : '')),
        team.people.length ? h('div', { class: 'mk-checks mk-team' }, team.people.map(function (p) { return h('label', null, h('input', { type: 'checkbox', checked: !f.off[p.key] || null, onchange: function (e) { if (e.target.checked) delete f.off[p.key]; else f.off[p.key] = 1; render(); } }), ' ', h('b', null, p.name), h('small', { class: 'muted' }, ' ' + p.office + (p.also ? ' + ' + p.also : ''))); }))
          : h('p', { class: 'muted small' }, 'No current team yet. Add it in Leaders & executives, or type names below.'),
        h('p', { class: 'muted small' }, 'Two offices: give the person one entry with both offices (★ marks the main one). Photos come from Leaders & executives.'),
        area('More badges (workers, guests)', 'extra', 4, 'Esther Bello | Worker | Ushering unit', 'One per line: name | office | second office. Only used on this computer: not saved, not published.'));
      dl.push(pdfBtn('Print PDF (A4)', 'badges-' + f.size));
    }
    if (key === 'certs') {
      var courses = state.data.settings.certCourses || CERT_COURSES;
      var cs = h('select', { onchange: function (e) { if (e.target.value === '+') { var n = prompt('Name of the course or programme:'); if (n && n.trim()) { state.data.settings.certCourses = courses.concat([n.trim()]); markDirty(); f.course = n.trim(); } } else f.course = e.target.value; render(); } },
        courses.map(function (c) { return h('option', { value: c }, c); }).concat([h('option', { value: '+' }, 'Add a course…')]));
      cs.value = courses.indexOf(f.course) > -1 ? f.course : courses[0]; if (courses.indexOf(f.course) < 0) f.course = courses[0];
      var team2 = mkTeam(who);
      opts.push(h('span', { class: 'field__label' }, 'Kind'), pick(P.CERT_TYPES.map(function (t) { return [t.key, t.label]; }), 'type'),
        f.type === 'service' ? h('p', { class: 'muted small', style: { margin: '.4rem 0 .9rem' } }, 'Each line: name | office and session, e.g. Grace Okon | General Secretary, 2025/2026.')
          : h('label', { class: 'field', style: { marginTop: '.6rem' } }, h('span', { class: 'field__label' }, f.type === 'appreciation' ? 'For' : 'Course or programme'), cs, h('span', { class: 'field__help' }, 'The list is saved with the site settings. Names are not.')),
        area('Names', 'names', 8, f.type === 'service' ? 'Grace Okon | General Secretary, 2025/2026' : 'One name per line', 'One certificate per name. Only used on this computer: never saved, never published.'),
        team2.people.length ? h('button', { type: 'button', class: 'btn-s btn-s--ghost', onclick: function () { f.names = team2.people.map(function (p) { return p.name + (f.type === 'service' ? ' | ' + p.office + (p.also ? ' and ' + p.also : '') + (team2.session ? ', ' + team2.session : '') : ''); }).join('\n'); render(); } }, 'Fill with the current team') : null,
        h('div', { class: 'grid2', style: { marginTop: '.8rem' } }, inp('Signature 1', 'sign1'), inp('Signature 2', 'sign2')), inp('Date', 'dateText'));
      dl.push(pdfBtn('Print PDF (A4)', 'certificates'));
    }
    if (key !== 'progs' && key !== 'profile') dl.push(pngBtn('Preview PNG', key + '-preview', 0));
    out.push(h('div', { class: 'bn-wrap' },
      h('section', { class: 'panel bn-left' }, pics, info),
      h('section', { class: 'panel bn-right' },
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, M.national ? 'From' : 'Chapter'), sel),
        opts, h('h2', { class: 'h3' }, 'Download'), h('div', { class: 'row' }, dl), status)));
    return out.concat(after);
  }
  function o_venueHint(who) { var c = state.data.chapters[who] || {}; return String((c.venue || {}).name || 'e.g. Lecture Theatre 2'); }
  /* ---------- Packs: several items in one zip ---------- */
  var PACKS = [
    { key: 'semester', name: 'New semester pack', note: 'Venue flyers, direction signs, first-timer cards and the semester programme.', items: ['flyers4', 'signs', 'cards', 'semester'] },
    { key: 'programme', name: 'Programme pack', note: 'Programme flyer as WhatsApp square, status picture and A4 poster.', items: ['progs'] },
    { key: 'freshers', name: 'Freshers’ week pack', note: 'Everything for welcoming new students: venue flyers, signs, cards, programme flyer and roll-up.', items: ['flyers6', 'signs', 'cards', 'progs', 'rollup'] },
    { key: 'team', name: 'Team pack', note: 'Name badges for the current team in both sizes.', items: ['badges-id', 'badges-large'] }];
  function runPack(pk, who, done) {
    var P = window.GBMSF_PRINT, files = [], nm = function (w, ext) { return mkFile(who, w) + ext; };
    var steps = pk.items.map(function (it) {
      return function (say) {
        if (/^flyers/.test(it)) {
          var F = window.GBMSF_FLYER, B = window.GBMSF_BANNER, o = F.dataFor(state.data, who, { per: it.slice(6) });
          say('Venue flyers'); return B.build(o).then(function (a) { return F.pdf(a, 600); }).then(function (bl) { files.push({ name: nm('venue-flyers-' + it.slice(6) + '-per-A4', '.pdf'), blob: bl }); });
        }
        var key = it.split('-')[0], f = Object.assign({}, mkForm(key, who));
        if (key === 'badges') { f.size = it.split('-')[1]; f.off = f.off || {}; }
        say(MAKE[key].name);
        return mkPages(key, who, f).then(function (r) {
          if (key === 'progs') return P.pdf([r.pages[2]], 'Programme flyer').then(function (pd) { files.push({ name: nm('programme-flyer-A4', '.pdf'), blob: pd }); return P.png(r.pages[0]); })
            .then(function (a) { files.push({ name: nm('programme-flyer-square', '.png'), blob: a }); return P.png(r.pages[1]); }).then(function (a) { files.push({ name: nm('programme-flyer-status', '.png'), blob: a }); });
          var what = { signs: 'direction-signs', cards: 'first-timer-cards', semester: 'semester-programme', rollup: 'roll-up-85x200cm', badges: 'badges-' + f.size }[key];
          return P.pdf(r.pages, MAKE[key].name).then(function (pd) { files.push({ name: nm(what, '.pdf'), blob: pd }); });
        });
      };
    });
    var i = 0;
    return steps.reduce(function (p, s) { return p.then(function () { i++; return s(function (what) { done(what + ' (' + i + ' of ' + steps.length + ')…'); }); }); }, Promise.resolve())
      .then(function () { return P.zip(files); });
  }
  function packsPanel(slug) {
    var status = h('p', { class: 'muted small bn-status' }, ''), busy = false;
    return h('section', { class: 'panel ps-packs-wrap' }, h('h2', { class: 'h3', style: { marginTop: 0 } }, 'Packs'), h('p', { class: 'muted small' }, 'Several things in one zip, for ' + mkWhoName(slug) + '. Each uses the words you last typed on its page.'),
      h('div', { class: 'ps-packs' }, PACKS.map(function (pk) {
        return h('div', { class: 'ps-pack' }, h('b', null, pk.name), h('small', null, pk.note), h('button', { type: 'button', class: 'btn-s', onclick: function () {
          if (busy) return; busy = true;
          runPack(pk, slug, function (t) { status.textContent = 'Making ' + t; })
            .then(function (z) { var n = mkFile(slug, pk.key + '-pack') + '.zip'; mkDownload(z, n); status.textContent = 'Downloaded ' + n + ' (' + (z.size / 1048576).toFixed(1) + ' MB).'; })
            .catch(function (e) { status.textContent = ''; toast(e.message, 'err'); }).then(function () { busy = false; });
        } }, 'Download zip'));
      })), status);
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
    var count = function (list) { (list || []).forEach(function (s) { (s.members || []).forEach(function (m) { var pr = personById(m.person), mu = pr ? pr.university : m.university; if (mu && m.name) { var u = G.model.findUni(universities(), mu); var k = u ? u.short : mu; used[k] = (used[k] || 0) + 1; } }); }); };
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
    var curCh = null, add = function (where, val, shot, goto) { rows.push({ n: rows.length, where: where, val: val, shot: shot, goto: goto, chapter: curCh ? 'GBMSF ' + chapterNm(curCh) : '', uni: curCh ? curCh.shortName : '' }); };
    var st = state.data.settings;
    add('Home page: main photo', st.homeHeroPhoto, 'home-hero', ['site', 'settings']);
    add('Home page: vision photo', st.homeStoryPhoto, 'home-story', ['site', 'settings']);
    (state.data.leadership.coordinators || []).forEach(function (p) { add('National Coordinator: ' + (p.name || '?'), p.photo, p.current ? 'coordinator' : 'past-coordinator', ['people', 'coordinators']); });
    (state.data.leadership.national || []).filter(function (s) { return s.current; }).forEach(function (s) { (s.members || []).filter(function (m) { return m.name; }).forEach(function (m) { add('National ' + s.session + ': ' + m.office + ' (' + m.name + ')', m.photo, 'executive', ['people', 'national']); }); });
    chapters().forEach(function (c) {
      curCh = c;
      add(chapterNm(c) + ': main photo', c.heroPhoto, 'chapter-hero', ['chapters', c._slug]);
      add(chapterNm(c) + ': venue entrance', c.venue && c.venue.photo, 'chapter-venue', ['chapters', c._slug]);
      (c.executives || []).filter(function (s) { return s.current; }).forEach(function (s) { (s.members || []).filter(function (m) { return m.name; }).forEach(function (m) { add(chapterNm(c) + ' ' + s.session + ': ' + m.office + ' (' + m.name + ')', m.photo, 'executive', ['people', c._slug]); }); });
    });
    var done = rows.filter(function (r) { return r.val; }).length;
    return [head('Photo checklist', done + ' of ' + rows.length + ' photos added. Each slot says exactly what kind of picture works best there.'),
      rows.length > 25 ? photoList(rows) : h('div', { class: 'rows' }, rows.map(function (r) { var S2 = G.model.SHOTS[r.shot] || {}; return h('button', { class: 'rowitem rowitem--photo', onclick: function () { go(r.goto[0], r.goto[1]); } }, h('span', { class: 'pill ' + (r.val ? 'pill--g' : 'pill--r') }, r.val ? '✓ Added' : 'Needed'), h('div', null, h('b', null, r.where), h('small', { class: 'muted block' }, S2.want), h('small', { class: 'muted block' }, 'Size: ' + S2.size))); }))];
  }

  function publishView() {
    syncChapterAddresses(state.data);
    var list = changes();
    var msg = h('input', { type: 'text', placeholder: 'What changed? e.g. "Added December services for LAUTECH"' });
    var label = function (c) { var p = c.path.replace(/^content\//, ''); return { 'settings.json': 'Site settings', 'about.json': 'About & beliefs', 'leadership.json': 'Leaders & executives (national)', 'events.json': 'Events', 'links.json': 'Short links' }[p] || p.replace(/^chapters\/(.+)\.json$/, 'Chapter: $1').replace(/^posts\/(.+)\.md$/, 'Blog post: $1').replace(/^media\//, 'Photo: '); };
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
    var views = { updates: updatesView, home: homeView, calendar: calendarView, services: calendarView, people: peopleView, events: eventsView, blog: blogView, resources: resourcesView, chapters: chaptersView, site: siteView, universities: universitiesView, photos: photosView, letters: lettersView, banners: bannersView, backdrops: backdropsView, flyers: flyersView, make: makeView, print: printView, scan: scanView, links: linksView, analytics: analyticsView, publish: publishView, published: publishedView };
    var main = (views[state.view] || homeView)();
    if (PRINT_VIEWS[state.view] && Array.isArray(main)) { if (state.sub && state.data.chapters[state.sub]) state.printFor = state.sub; main.unshift(h('a', { href: '#', class: 'crumb', onclick: function (e) { e.preventDefault(); go('print'); } }, '← Print studio')); }
    shell(main);
    updateBadge();
  }

  window.addEventListener('beforeunload', function (e) { if (Object.keys(state.pending).length) { e.preventDefault(); e.returnValue = ''; } });

  // Start
  if (state.token) loadFromGitHub().catch(function (e) { connectScreen(e.status === 401 ? 'Your access key has expired or was removed. Create a new one and paste it below.' : 'Could not load from GitHub: ' + e.message); });
  else connectScreen();
})();
