/* Scan & Discover: phone-first pages that poster QR codes open. Not in the main navigation, not indexed.
   General pages  /ask/<question>/          unbranded riddle pages (fellowship named from the bridge screen on)
   Gospel pages   /go/<campus>/<page>/       branded for a university (its name, colours, logo, fellowship)
   Every address can carry a source tag ?s=<campus>-<place> so each poster is counted on its own, and so
   the response screen can suggest the right fellowship. Content lives in content/scan/. */
(function (G) {
  'use strict';
  const U = G.util, esc = U.esc;

  /* Brand palette, paired for daylight contrast (every pair is 4.5:1 or better for body text). */
  const COLOURS = {
    red: { label: 'Fire red', bg: '#C90500', fg: '#FFFFFF', btn: '#FFFFFF', btnFg: '#A30400' },
    navy: { label: 'Army navy', bg: '#1B1464', fg: '#FFFFFF', btn: '#FFD35D', btnFg: '#1B1464' },
    yellow: { label: 'Glory yellow', bg: '#FFD35D', fg: '#1B1464', btn: '#1B1464', btnFg: '#FFFFFF' },
    blue: { label: 'Electric blue', bg: '#0064FF', fg: '#FFFFFF', btn: '#FFFFFF', btnFg: '#1B1464' },
    orange: { label: 'Flame orange', bg: '#FF420C', fg: '#120E3A', btn: '#120E3A', btnFg: '#FFFFFF' },
    deep: { label: 'Deep blue', bg: '#024AA4', fg: '#FFFFFF', btn: '#FFD35D', btnFg: '#1B1464' }
  };
  /* WCAG contrast */
  function lum(hex) {
    const h = String(hex || '').replace('#', ''); if (!/^[0-9a-f]{6}$/i.test(h)) return 0;
    return [0, 2, 4].map((i) => { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  const ink = (bg) => (contrast(bg, '#FFFFFF') >= contrast(bg, '#120E3A') ? '#FFFFFF' : '#120E3A');
  const okHex = (x) => /^#[0-9a-f]{6}$/i.test(String(x || '').trim());
  /* A campus theme: its own main colour and accent; text colours picked for contrast. */
  function campusColours(c) {
    const bg = okHex(c.colour) ? c.colour.trim() : COLOURS.navy.bg;
    const btn = okHex(c.accent) ? c.accent.trim() : (ink(bg) === '#FFFFFF' ? '#FFFFFF' : '#120E3A');
    return { bg, fg: ink(bg), btn, btnFg: ink(btn) };
  }
  function themeOf(q, campus) {
    if (q.kind === 'gospel' && campus) return campusColours(campus);
    return COLOURS[q.colour] || COLOURS.navy;
  }

  /* ---------- model ---------- */
  const STEPS = ['scan', 'reveal', 'bridge', 'g1', 'g2', 'g3', 'g4', 'respond'];
  function prepare(raw, m, opts) {
    raw = raw || {};
    const cfg = Object.assign({ endpoint: '', steps: [], prayer: '', consent: '', thanks: '', notYet: '' }, raw.settings || {});
    const questions = (raw.questions || []).filter((q) => q && q.slug && q.line && (!q.draft || (opts && opts.preview)))
      .map((q) => Object.assign({ kind: 'general' }, q)).sort((a, b) => a.slug.localeCompare(b.slug));
    const campuses = (raw.campuses || []).filter((c) => c && c.slug && (c.short || c.name)).map((c0) => {
      const c = Object.assign({}, c0);
      c.chapterObj = c.chapter ? m.chapterBySlug[c.chapter] || null : null;
      return c;
    }).sort((a, b) => a.slug.localeCompare(b.slug));
    return { cfg, questions, campuses, general: questions.filter((q) => q.kind !== 'gospel'), gospel: questions.filter((q) => q.kind === 'gospel') };
  }
  const askPath = (q) => '/ask/' + q.slug + '/';
  const goPath = (c, q) => '/go/' + c.slug + '/' + q.slug + '/';

  /* What the page script needs to suggest a fellowship: every campus theme + every chapter (small). */
  function meetLine(c) { return (c.meetings || []).filter((x) => x.title && x.day).slice(0, 3).map((x) => x.title + ': ' + x.day + 's' + (x.time ? ' ' + U.fmtTime(x.time) : '')).join(' · '); }
  function chapterBrief(ctx, c) {
    const v = c.venue || {};
    return { t: c.title, p: ctx.url(c.path), st: c.state || '', u: c.university || c.name || '', m: meetLine(c), v: v.name && !/to be confirmed/i.test(v.name) ? v.name : '', w: (c.contact && c.contact.whatsapp) || '' };
  }
  function siteData(ctx, S) {
    const m = ctx.m;
    const chapters = m.chapters.map((c) => Object.assign({ k: c.slug }, chapterBrief(ctx, c)));
    const campuses = {};
    S.campuses.forEach((c) => { campuses[c.slug] = { n: c.name || c.short, s: c.short || c.name, st: c.state || '', ch: c.chapterObj ? c.chapterObj.slug : '' }; });
    // chapters are campuses too, so a poster tagged lautech-... suggests GBMSF LAUTECH without a theme file
    m.chapters.forEach((c) => { if (!campuses[c.slug]) campuses[c.slug] = { n: c.name, s: c.shortName + (c.campus ? ' ' + c.campus : ''), st: c.state || '', ch: c.slug }; });
    const st = m.settings;
    return { chapters, campuses, nat: { wa: st.whatsapp || '', ph: st.phone || '', em: st.email || '' } };
  }

  /* ---------- page ---------- */
  const CSS = (t) => ':root{--tint:' + (t.fg === '#FFFFFF' || t.fg === '#ffffff' ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.3)') + ';--bg:' + t.bg + ';--fg:' + t.fg + ';--btn:' + t.btn + ';--btnfg:' + t.btnFg + ';--ink:#120E3A}' +
    '*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--fg);font:400 1.125rem/1.55 "Outfit Variable",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column}' +
    'a{color:inherit}main{flex:1;display:flex;flex-direction:column;width:100%;max-width:34rem;margin:0 auto;padding:max(1.25rem,env(safe-area-inset-top)) 1.25rem 1rem}' +
    '.top{display:flex;align-items:center;gap:.75rem;padding:.25rem 0 1rem;font-weight:700;font-size:.95rem;line-height:1.25}.top img{width:44px;height:44px;object-fit:contain;border-radius:10px;background:#fff;padding:3px}.top small{display:block;font-weight:500;opacity:.85}' +
    '.sc{flex:1;display:flex;flex-direction:column;justify-content:center;padding:1rem 0 1.5rem}.js .sc{display:none}.js .sc.on{display:flex}.nojs-sep{border:0;border-top:2px solid currentColor;opacity:.25;margin:2rem 0}.js .nojs-sep{display:none}' +
    'h1,h2{font-weight:800;letter-spacing:-.02em;margin:0 0 1rem;line-height:1.08}h1{font-size:clamp(2.25rem,10vw,3.4rem)}h2{font-size:clamp(1.9rem,8vw,2.6rem)}.kick{font-size:.85rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;opacity:.85;margin:0 0 .6rem}' +
    'p{margin:0 0 1rem}.lead{font-size:1.2rem}blockquote{margin:0 0 1.25rem;padding:1rem 1.1rem;border-left:5px solid var(--btn);background:var(--tint);border-radius:0 14px 14px 0;font-size:1.2rem;line-height:1.5}blockquote cite{display:block;margin-top:.5rem;font-style:normal;font-weight:700;font-size:1rem}' +
    '.bar{display:grid;gap:.75rem;margin-top:1.25rem}.b{display:flex;align-items:center;justify-content:center;min-height:56px;padding:.85rem 1.25rem;border-radius:16px;border:0;background:var(--btn);color:var(--btnfg);font:inherit;font-weight:700;font-size:1.15rem;text-align:center;text-decoration:none;cursor:pointer;width:100%;line-height:1.25}' +
    '.b2{background:transparent;color:var(--fg);box-shadow:inset 0 0 0 2px currentColor}.b:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid var(--fg);outline-offset:3px}' +
    '.hide{display:none!important}.rv{transition:opacity .5s ease,transform .5s ease}.rv.pre{opacity:0;transform:translateY(12px)}' +
    '.card{background:#fff;color:var(--ink);border-radius:20px;padding:1.25rem;margin:0 0 1rem}.card h3{margin:0 0 .5rem;font-size:1.25rem;line-height:1.2}.card p{font-size:1.05rem}.card .b{background:var(--ink);color:#fff}.card .b2{background:transparent;color:var(--ink)}' +
    '.who{font-size:1rem;background:var(--tint);border-radius:14px;padding:.8rem 1rem;margin:0 0 1.25rem}.choices{display:grid;gap:.75rem}[data-join]{margin-top:1.5rem}' +
    'label{display:block;font-weight:700;font-size:1rem;margin:.9rem 0 .35rem}.opt{font-weight:500;opacity:.75}input,textarea,select{width:100%;font:inherit;font-size:1.05rem;padding:.8rem .9rem;border:2px solid #c9c7dd;border-radius:12px;background:#fff;color:var(--ink)}textarea{min-height:7rem}' +
    '.consent{display:flex;gap:.7rem;align-items:flex-start;font-weight:500;font-size:.98rem;margin-top:1rem}.consent input{width:26px;height:26px;flex:none;margin:0}.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}.err{color:#B42318;font-weight:700;font-size:1rem}' +
    '.list{margin:.25rem 0 0;padding:0;list-style:none}.list li{padding:.6rem 0;border-top:1px solid #e3e2f0}.list a{font-weight:700}.small{font-size:.9rem;opacity:.85}' +
    'footer{padding:1rem 1.25rem max(1.25rem,env(safe-area-inset-bottom));text-align:center;font-size:.9rem;opacity:.9}footer a{font-weight:700}footer .fw{display:block;margin-bottom:.35rem}' +
    '@media (prefers-reduced-motion:reduce){.rv{transition:none}.rv.pre{opacity:1;transform:none}}';

  function verse(ref, text) { return text ? '<blockquote>' + esc(text) + '<cite>' + esc(ref) + ' (WEB)</cite></blockquote>' : ''; }

  function page(ctx, S, q, campus) {
    const m = ctx.m, s = m.settings, cfg = S.cfg;
    const t = themeOf(q, campus);
    const gospel = q.kind === 'gospel';
    const key = gospel ? 'go/' + campus.slug + '/' + q.slug : 'ask/' + q.slug;
    const steps = (cfg.steps || []).filter((x) => x && x.title).slice(0, 4);
    const ch = campus && campus.chapterObj;
    const fellowName = ch ? ch.title : (s.shortName || 'GBMSF');
    const topName = ch ? ch.title : (s.siteName || fellowName);
    const others = gospel ? [] : S.general.filter((x) => x.slug !== q.slug).map((x) => x.slug);
    const nextNoJs = others.length ? ctx.url('/ask/' + others[0] + '/') : '';
    const top = gospel ? '<header class="top">' + (campus.logo ? '<img src="' + esc(ctx.media(campus.logo)) + '" alt="">' : '') + '<span>' + esc(topName) + '<small>For students of ' + esc(campus.short || campus.name) + '</small></span></header>' : '';
    const sec = (id, inner, extra) => '<section class="sc' + (extra || '') + '" id="' + id + '" data-step="' + id + '" aria-labelledby="' + id + '-h">' + inner + '</section><hr class="nojs-sep">';
    let body = '';
    // 1-2: question + reveal
    body += sec('scan', (gospel ? '' : '') + '<h1 id="scan-h">' + esc(q.line) + '</h1>' +
      '<div class="bar" data-before><button class="b" type="button" data-reveal>Reveal</button></div>' +
      '<div class="rv" data-after>' + verse(q.verseRef, q.verseText) + (q.reveal ? '<p class="lead">' + esc(q.reveal) + '</p>' : '') +
      '<div class="bar"><a class="b" href="#bridge" data-go="bridge">' + esc(q.bridgeLabel || 'Go deeper') + '</a>' + (others.length ? '<a class="b b2" href="' + esc(nextNoJs) + '" data-more>Another question</a>' : '') + '</div></div>', ' on');
    // 3: bridge
    body += sec('bridge', '<p class="kick">' + esc(q.bridgeLabel || 'Go deeper') + '</p><h2 id="bridge-h">' + esc(q.bridgeText || '') + '</h2><div class="bar"><a class="b" href="#g1" data-go="g1">Keep going</a></div>');
    // 4: gospel path
    steps.forEach((st, i) => {
      const id = 'g' + (i + 1), next = i + 1 < steps.length ? 'g' + (i + 2) : 'respond';
      body += sec(id, '<p class="kick">' + (i + 1) + ' of ' + steps.length + '</p><h2 id="' + id + '-h">' + esc(st.title) + '</h2><p class="lead">' + esc(st.text) + '</p>' + verse(st.verseRef, st.verseText) +
        '<div class="bar"><a class="b" href="#' + next + '" data-go="' + next + '">' + esc(st.button || 'Next') + '</a></div>');
    });
    // 5: response
    const form = (kind) => '<form class="card hide" data-form="' + kind + '" novalidate>' +
      (kind === 'ask' ? '<label for="k-' + kind + '">I want to</label><select id="k-' + kind + '" name="kind"><option value="question">Ask a question</option><option value="prayer">Ask for prayer</option></select>' : '<input type="hidden" name="kind" value="' + kind + '">') +
      '<label for="msg-' + kind + '">' + ({ prayed: 'Anything you want to tell us?', follower: 'Anything you want to tell us?', ask: 'Your question or prayer request' }[kind]) + (kind === 'ask' ? '' : ' <span class="opt">(optional)</span>') + '</label><textarea id="msg-' + kind + '" name="message" maxlength="1500"></textarea>' +
      '<p class="small" style="margin:.9rem 0 0">Want a reply? Leave one way to reach you. All optional.</p>' +
      '<label for="n-' + kind + '">First name <span class="opt">(optional)</span></label><input id="n-' + kind + '" name="name" autocomplete="given-name" maxlength="60">' +
      '<label for="p-' + kind + '">WhatsApp or phone <span class="opt">(optional)</span></label><input id="p-' + kind + '" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="30">' +
      '<label for="e-' + kind + '">Email <span class="opt">(optional)</span></label><input id="e-' + kind + '" name="email" type="email" autocomplete="email" maxlength="100">' +
      '<label class="consent"><input type="checkbox" name="consent" value="yes"><span>' + esc(cfg.consent || 'You may contact me. The follow-up team keeps my details private.') + '</span></label>' +
      '<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<p class="err hide" role="alert"></p><div class="bar"><button class="b" type="submit">Send</button></div></form>';
    body += sec('respond', '<h2 id="respond-h">What will you do?</h2>' +
      '<p class="who"><b>From ' + esc(s.siteName || 'GBMSF') + '<span data-wch>' + (ch ? ', ' + esc(ch.title.replace(/^GBMSF /, '')) : '') + '</span>.</b> Anything you send goes only to our follow-up team.</p>' +
      '<div class="choices" data-choices>' +
      '<button class="b" type="button" data-choice="prayed">Receive Jesus</button>' +
      '<button class="b" type="button" data-choice="follower">I already follow Jesus</button>' +
      '<button class="b" type="button" data-choice="ask">Ask a question or ask for prayer</button>' +
      '<button class="b b2" type="button" data-choice="notyet">Not yet</button></div>' +
      '<div class="hide" data-panel="prayed"><div class="card"><h3>Pray this to God</h3><p>' + esc(cfg.prayer || '') + '</p><button class="b" type="button" data-open="prayed">I prayed this</button></div></div>' +
      form('prayed') + form('follower') + form('ask') +
      '<div class="card hide" data-panel="notyet"><p>' + esc(cfg.notYet || 'No pressure.') + '</p>' + (others.length ? '<a class="b" href="' + esc(nextNoJs) + '" data-more>Another question</a>' : '') + '</div>' +
      '<div class="card hide" data-panel="sent" tabindex="-1"><h3>Sent</h3><p>' + esc(cfg.thanks || 'Thank you.') + '</p></div>' +
      '<div class="card" data-join><h3>Join a fellowship</h3><div data-join-body><p>Find a GBMSF fellowship near you.</p><a class="b" href="' + ctx.url('/chapters/') + '">See our chapters</a></div></div>' +
      '<div class="bar"><button class="b b2 hide" type="button" data-back>Back to the choices</button></div>');

    const data = Object.assign(siteData(ctx, S), { key, ep: String(cfg.endpoint || '').trim(), more: others.map((x) => ctx.url('/ask/' + x + '/')), fixed: campus ? campus.slug : '', site: ctx.url('/'), name: s.shortName || 'GBMSF' });
    const foot = '<footer><span class="fw' + (gospel ? '' : ' hide') + '" data-fw>' + esc(cfg.footer || 'Scan & Discover') + ' · from <span data-fname>' + esc(fellowName) + '</span></span><a href="' + ctx.url('/') + '">' + esc(String(s.siteUrl || 'gbmsf.org').replace(/^https?:\/\//, '')) + '</a></footer>';
    const html = '<!doctype html><html lang="en-NG"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
      '<title>' + esc(q.line) + '</title><meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="' + t.bg + '"><meta name="referrer" content="no-referrer">' +
      '<link rel="icon" href="' + ctx.url('/favicon.svg') + '" type="image/svg+xml">' +
      '<link rel="preload" href="' + ctx.asset('fonts/outfit-latin-wght-normal.woff2') + '" as="font" type="font/woff2" crossorigin>' +
      '<style>@font-face{font-family:"Outfit Variable";font-style:normal;font-display:swap;font-weight:100 900;src:url(' + ctx.asset('fonts/outfit-latin-wght-normal.woff2') + ') format("woff2-variations")}' + CSS(t) + '</style>' +
      '<script>document.documentElement.className="js"</script>' + (ctx.previewScript || '') + '</head><body><main>' + top + body + '</main>' + foot +
      '<script>window.SD=' + JSON.stringify(data).replace(/</g, '\\u003c') + ';' + SCRIPT + '</script></body></html>';
    return { key, html, path: '/' + key + '/' };
  }

  /* Page behaviour: screens, reveal, "another question", fellowship suggestion, counting, the form. Plain ES5. */
  const SCRIPT = '(' + function () {
    var D = window.SD, doc = document, $ = function (s, r) { return (r || doc).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
    var qs = {}; location.search.replace(/^\?/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) qs[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
    var src = String(qs.s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
    var ss = { get: function (k) { try { return JSON.parse(sessionStorage.getItem('sd.' + k)); } catch (e) { return null; } }, set: function (k, v) { try { sessionStorage.setItem('sd.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
    /* campus from the page (gospel pages) or from the start of the source tag */
    var camp = D.fixed || '';
    if (!camp && src) Object.keys(D.campuses).sort(function (a, b) { return b.length - a.length; }).some(function (k) { if (src === k || src.indexOf(k + '-') === 0) { camp = k; return true; } return false; });
    var C = camp && D.campuses[camp];
    var chap = C && C.ch ? D.chapters.filter(function (c) { return c.k === C.ch; })[0] : null;
    if (chap) { $$('[data-fname]').forEach(function (e) { e.textContent = chap.t; }); var wch = $('[data-wch]'); if (wch) wch.textContent = ', ' + chap.t.replace(/^GBMSF /, ''); }
    /* counting: one ping per screen per visit, no cookies, no ids */
    var seen = ss.get('steps') || {};
    function count(step) {
      var k = D.key + '|' + step; if (seen[k] || !D.ep) return; seen[k] = 1; ss.set('steps', seen);
      var body = JSON.stringify({ t: 'step', page: D.key, s: src, campus: camp, step: step });
      try { if (navigator.sendBeacon && navigator.sendBeacon(D.ep, new Blob([body], { type: 'text/plain' }))) return; } catch (e) { /* fall through */ }
      try { fetch(D.ep, { method: 'POST', mode: 'no-cors', body: body, keepalive: true }); } catch (e) { /* offline */ }
    }
    count(qs.v ? 'next' : 'scan');
    /* "Another question": one not seen in this visit, then loop back */
    var visited = ss.get('seen') || []; if (visited.indexOf(location.pathname) < 0) { visited.push(location.pathname); ss.set('seen', visited); }
    function nextUrl() {
      var left = D.more.filter(function (u) { return visited.indexOf(u) < 0; });
      if (!left.length) { visited = [location.pathname]; ss.set('seen', visited); left = D.more; }
      var u = left[Math.floor(Math.random() * left.length)];
      return u + '?' + (src ? 's=' + encodeURIComponent(src) + '&' : '') + 'v=1';
    }
    $$('[data-more]').forEach(function (a) { a.addEventListener('click', function (e) { if (!D.more.length) return; e.preventDefault(); location.href = nextUrl(); }); });
    /* screens */
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function show(id, push) {
      var el = doc.getElementById(id); if (!el) return;
      $$('.sc').forEach(function (s) { s.classList.toggle('on', s === el); });
      if (id !== 'scan') { var fw = $('[data-fw]'); if (fw) fw.classList.remove('hide'); }
      window.scrollTo(0, 0);
      var hd = el.querySelector('h1,h2'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); }
      if (push) { try { history.pushState({ sd: id }, '', '#' + id); } catch (e) { /* preview */ } }
      count(id === 'scan' ? (revealed ? 'reveal' : 'scan') : id);
    }
    var revealed = false;
    var after = $('[data-after]'), before = $('[data-before]');
    after.classList.add('hide', 'pre');
    $('[data-reveal]').addEventListener('click', function () {
      revealed = true; before.classList.add('hide'); after.classList.remove('hide');
      if (reduce) after.classList.remove('pre'); else requestAnimationFrame(function () { requestAnimationFrame(function () { after.classList.remove('pre'); }); });
      var bq = after.querySelector('blockquote'); if (bq) { bq.setAttribute('tabindex', '-1'); bq.focus({ preventScroll: true }); }
      count('reveal');
    });
    $$('[data-go]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); show(a.getAttribute('data-go'), true); }); });
    window.addEventListener('popstate', function () { var id = (location.hash || '#scan').slice(1); show(doc.getElementById(id) ? id : 'scan', false); });
    if (location.hash && location.hash !== '#scan' && doc.getElementById(location.hash.slice(1))) { revealed = true; before.classList.add('hide'); after.classList.remove('hide', 'pre'); show(location.hash.slice(1), false); }
    /* fellowship suggestion */
    function esc(t) { var d = doc.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; }
    function chapterItem(c) { return '<li><a href="' + esc(c.p) + '">' + esc(c.t) + '</a><br><span class="small">' + esc(c.u) + (c.st ? ', ' + esc(c.st) : '') + '</span></li>'; }
    var jb = $('[data-join-body]');
    if (jb) {
      if (chap) {
        jb.innerHTML = '<p><b>' + esc(chap.t) + '</b> meets at ' + esc(C.s) + '.' + (chap.m ? '<br><span class="small">' + esc(chap.m) + '</span>' : '') + (chap.v ? '<br><span class="small">Venue: ' + esc(chap.v) + '</span>' : '') + '</p><a class="b" href="' + esc(chap.p) + '">Visit ' + esc(chap.t) + '</a>';
      } else {
        var near = C ? D.chapters.filter(function (c) { return c.st && c.st === C.st; }) : [];
        if (!near.length) near = D.chapters.slice(0, 3);
        jb.innerHTML = '<p>' + (C ? 'There is no ' + esc(D.name) + ' fellowship at ' + esc(C.s) + ' yet. Join a Bible-believing fellowship on your campus, and tell us: we will help you find one.' : 'Join a Bible-believing fellowship where you study. Tell us where you are and we will help you find one.') + '</p>' +
          (near.length ? '<p class="small" style="margin:0">' + (C && near[0].st === C.st ? 'GBMSF chapters in ' + esc(C.st) : 'Some GBMSF chapters') + '</p><ul class="list">' + near.slice(0, 4).map(chapterItem).join('') + '</ul>' : '') +
          '<div class="bar"><a class="b b2" href="' + esc(D.site) + 'chapters/">All chapters</a></div>';
      }
    }
    /* responses */
    var choices = $('[data-choices]'), back = $('[data-back]'), panels = $$('[data-panel],[data-form]');
    function reset() { panels.forEach(function (p) { p.classList.add('hide'); }); choices.classList.remove('hide'); back.classList.add('hide'); }
    function open(kind) {
      panels.forEach(function (p) { p.classList.add('hide'); }); choices.classList.add('hide'); back.classList.remove('hide');
      var p = $('[data-panel="' + kind + '"]') || $('[data-form="' + kind + '"]');
      if (!D.ep && p && p.tagName === 'FORM') { p = $('[data-panel="sent"]'); p.querySelector('h3').textContent = 'Talk to us'; p.querySelector('p').innerHTML = contactHtml(); }
      if (p) { p.classList.remove('hide'); var f = p.querySelector('h3,textarea,select,input:not([type=hidden])'); if (f) f.focus(); }
      count('choice-' + kind);
    }
    function contactHtml() { var w = (chap && chap.w) || D.nat.wa, ph = D.nat.ph, em = D.nat.em; return [w ? '<a href="https://wa.me/' + esc(String(w).replace(/[^0-9]/g, '')) + '">WhatsApp us</a>' : '', ph ? '<a href="tel:' + esc(ph) + '">' + esc(ph) + '</a>' : '', em ? '<a href="mailto:' + esc(em) + '">' + esc(em) + '</a>' : ''].filter(Boolean).join('<br>') || 'Visit <a href="' + esc(D.site) + 'contact/">our contact page</a>.'; }
    $$('[data-choice]').forEach(function (b) { b.addEventListener('click', function () { open(b.getAttribute('data-choice')); }); });
    $$('[data-open]').forEach(function (b) { b.addEventListener('click', function () { open(b.getAttribute('data-open')); }); });
    back.addEventListener('click', reset);
    var started = Date.now();
    $$('[data-form]').forEach(function (f) {
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = function (n) { var x = f.elements[n]; return x ? String(x.value || '').trim() : ''; };
        var err = f.querySelector('.err'), btn = f.querySelector('button[type=submit]');
        var contact = v('name') || v('phone') || v('email');
        var fail = function (msg) { err.textContent = msg; err.classList.remove('hide'); };
        err.classList.add('hide');
        if (f.getAttribute('data-form') === 'ask' && !v('message')) return fail('Please write your question or prayer request.');
        if ((v('phone') || v('email')) && !f.elements.consent.checked) return fail('Tick the box so we may contact you, or clear your contact details.');
        if (v('email') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email'))) return fail('That email does not look right.');
        btn.disabled = true; btn.textContent = 'Sending…';
        var body = JSON.stringify({ t: 'response', page: D.key, s: src, campus: camp, kind: v('kind'), message: v('message'), name: v('name'), phone: v('phone'), email: v('email'), consent: f.elements.consent.checked && contact ? 'yes' : 'no', website: v('website'), ms: Date.now() - started });
        fetch(D.ep, { method: 'POST', mode: 'no-cors', body: body }).then(function () {
          f.classList.add('hide'); back.classList.add('hide'); var s = $('[data-panel="sent"]'); s.classList.remove('hide'); s.focus(); count('sent-' + v('kind'));
        }).catch(function () { btn.disabled = false; btn.textContent = 'Send'; fail('Could not send. Check your data connection and try again.'); });
      });
    });
  }.toString() + ')();';

  function build(ctx, rawScan) {
    const S = prepare(rawScan, ctx.m, { preview: ctx.preview });
    const files = {}, list = [];
    S.general.forEach((q) => { const p = page(ctx, S, q, null); files[p.key + '/index.html'] = p.html; list.push(p.path); });
    S.campuses.forEach((c) => S.gospel.forEach((q) => { const p = page(ctx, S, q, c); files[p.key + '/index.html'] = p.html; list.push(p.path); }));
    return { files, paths: list, model: S };
  }

  G.scan = { build, prepare, COLOURS, contrast, campusColours, themeOf, askPath, goPath, STEPS };
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
