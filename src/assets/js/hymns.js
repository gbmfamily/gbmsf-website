/* ---------- Hymns of Grace: words come live from hymns.gbmfamily.org and are kept in this browser
   (index 1 day, a hymn 30 days, word search 7 days). This site stores hymn numbers only.
   If the hymns site can't be reached, hymn parts hide or show a link; the page never breaks. ---------- */
(function () {
  var d = document, body = d.body;
  var HOME = body.getAttribute('data-hymns');
  if (!HOME) return; // switched off in the console
  var SITE = 'https://hymns.gbmfamily.org', API = SITE + '/api', DAY = 864e5, KEY = 'gbm-hymns:';
  var app = d.querySelector('[data-hymns-app]');
  if (!app && !d.querySelector('[data-hotd], [data-hymn]')) return;

  /* ---- store ---- */
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(KEY + k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* full or private */ } }
  function fetchJson(url) {
    var ctl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    return fetch(url, { signal: ctl && ctl.signal, mode: 'cors' })
      .then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); },
        function (e) { clearTimeout(timer); throw e; });
  }
  var mem = {};
  /* Fresh copy: use it. Old copy: use it and refresh quietly. None: wait for the network. */
  function cached(k, url, ttl, shape) {
    if (mem[k]) return mem[k];
    var c = lsGet(k);
    var live = function () { return fetchJson(url).then(shape || function (x) { return x; }).then(function (v) { lsSet(k, { t: Date.now(), v: v }); return v; }); };
    var p;
    if (c && c.v && Date.now() - c.t < ttl) p = Promise.resolve(c.v);
    else if (c && c.v) { live().then(function (v) { mem[k] = Promise.resolve(v); }, function () {}); p = Promise.resolve(c.v); }
    else p = live();
    mem[k] = p; p.catch(function () { delete mem[k]; });
    return p;
  }
  var H = {
    index: function () { return cached('index', API + '/index.json', DAY, function (j) {
      return { updated: j.updated, count: j.count || j.hymns.length, list: j.hymns.map(function (h) {
        return { n: h.number, yo: (h.title && h.title.yo) || '', en: (h.title && h.title.en) || '', fyo: (h.first_line && h.first_line.yo) || '', fen: (h.first_line && h.first_line.en) || '', sec: h.section || '', url: h.url };
      }) };
    }); },
    sections: function () { return cached('sections', API + '/sections.json', 7 * DAY); },
    words: function () { return cached('words', API + '/search.json', 7 * DAY, function (j) { return j.hymns; }); },
    hymn: function (n) { return cached('h' + n, API + '/hymns/' + encodeURIComponent(n) + '.json', 30 * DAY); },
    today: function () { return cached('hotd', API + '/hymn-of-the-day.json', DAY / 24); }
  };
  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[’'‘`´]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  /* The refrain after every verse, as it is sung */
  function sung(h) {
    var st = h.stanzas || [], refrain = st.filter(function (s) { return s.type === 'refrain'; })[0], out = [];
    st.forEach(function (s, i) {
      out.push(s);
      var next = st[i + 1];
      if (refrain && s.type === 'verse' && !(next && next.type === 'refrain')) out.push(Object.assign({ _again: true }, refrain));
    });
    return out;
  }
  /* The hymns site decides the hymn of the day; this follows its rule exactly. */
  function hymnOfTheDay(s, now) {
    var today = (now || new Date()).toLocaleDateString('en-CA', { timeZone: s.timezone || 'Africa/Lagos' });
    var day = s.days && s.days[today];
    if (day && day.hymns && day.hymns.length) return { date: today, number: day.hymns[0], extra: day.hymns.slice(1), note: day.note || null };
    var ms = function (t) { var p = t.split('-'); return Date.UTC(+p[0], p[1] - 1, +p[2]); };
    var dd = Math.round((ms(today) - ms(s.fallback.epoch)) / DAY), c = s.fallback.count;
    return { date: today, number: ((dd * s.fallback.step) % c + c) % c + 1, extra: [], note: null };
  }

  /* ---- settings kept in this browser ---- */
  var lang = lsGet('lang') || body.getAttribute('data-hymn-lang') || 'en';
  var withRefrain = lsGet('refrain') !== false;
  var size = +(lsGet('size') || 0);
  var other = function () { return lang === 'en' ? 'yo' : 'en'; };
  var LANG = { yo: 'Yorùbá', en: 'English' };
  /* Service mode icon: a screen with expand corners */
  var SVC_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M9 9.5h6M9 12h6M9 14.5h4"/></svg>';
  var SEARCH_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var pick = function (o) { return o ? (o[lang] || o[other()] || '') : ''; };
  var hymnUrl = function (n) { return SITE + '/hymns/' + encodeURIComponent(n) + '/'; };
  var pageUrl = function (n) { return HOME + '#' + n; };
  var listeners = [];
  function setLang(l) {
    if (l !== 'yo' && l !== 'en') return;
    lang = l; lsSet('lang', l);
    d.querySelectorAll('[data-lang-set]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang-set') === lang)); });
    listeners.forEach(function (f) { f(); });
  }
  function langToggle() { return '<div class="lang-toggle" role="group" aria-label="Language">' + ['en', 'yo'].map(function (l) { return '<button type="button" data-lang-set="' + l + '" aria-pressed="' + (l === lang) + '">' + LANG[l] + '</button>'; }).join('') + '</div>'; }
  d.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-lang-set]'); if (b) setLang(b.getAttribute('data-lang-set')); });
  d.querySelectorAll('[data-lang-set]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang-set') === lang)); });

  /* ---- one hymn, as words ---- */
  function hymnHtml(h) {
    var o = other(), hasRefrain = (h.stanzas || []).some(function (s) { return s.type === 'refrain'; });
    var whole = !(h.title && h.title[lang]); // the whole hymn is not in this language yet: one note, not a tag on every verse
    var title = pick(h.title), alt = h.title && h.title[o] && h.title[o] !== title ? h.title[o] : '';
    var st = (withRefrain ? sung(h) : (h.stanzas || [])).map(function (s) {
      var lines = s[lang], miss = false;
      if (!lines || !lines.length) { lines = s[o]; miss = true; }
      if (!lines || !lines.length) return '';
      var ref = s.type === 'refrain';
      return '<div class="hymn-st' + (ref ? ' hymn-st--ref' : '') + (s._again ? ' hymn-st--again' : '') + '" lang="' + (miss ? o : lang) + '"><span class="hymn-st__n">' + (ref ? 'Refrain' : esc(s.number || '')) + '</span><p>' + lines.map(esc).join('<br>') + (miss && !whole ? ' <span class="hymn-st__miss">' + LANG[o] + '</span>' : '') + '</p></div>';
    }).join('');
    var meta = [pick(h.section), h.meter, h.author].filter(Boolean).map(esc).join(' · ');
    var noLang = !(h.title && h.title[lang]) ? '<p class="hymn__note">Not yet in ' + LANG[lang] + '. Showing ' + LANG[o] + '.</p>' : '';
    return '<header class="hymn__head"><span class="hymn__num"><small>Hymn</small><b>' + esc(h.number) + '</b></span><div><h2 class="hymn__title" lang="' + (h.title && h.title[lang] ? lang : o) + '">' + esc(title) + '</h2>' + (alt ? '<p class="hymn__alt">' + esc(alt) + '</p>' : '') + (meta ? '<p class="hymn__meta">' + meta + '</p>' : '') + '</div></header>' +
      (h.scripture && pick(h.scripture) ? '<p class="hymn__scripture">' + esc(pick(h.scripture)) + '</p>' : '') + noLang +
      '<div class="hymn__tools">' + langToggle() + (hasRefrain ? '<button type="button" class="tog" data-refrain aria-pressed="' + withRefrain + '" title="Sing the refrain after every verse"><span class="tog__x">Repeat refrain</span><span class="tog__s">Refrain</span></button>' : '') +
      '<span class="size-btns"><button type="button" data-size="-1" aria-label="Smaller text" title="Smaller text">A−</button><button type="button" data-size="1" aria-label="Bigger text" title="Bigger text">A+</button><button type="button" class="svc-open" data-svc="' + esc(h.number) + '" aria-label="Service mode: big print for singing" title="Service mode: big print for singing">' + SVC_ICON + '</button></span></div>' +
      '<div class="hymn__words" style="--hymn-size:' + size + '">' + st + '</div>' +
      (h._stale ? '' : '');
  }
  function failHtml(n, btn) { return '<p class="hymn__fail">Couldn\u2019t load hymn ' + esc(n) + ' right now.</p>' + (btn ? '<a class="btn btn--sm" href="' + hymnUrl(n) + '" target="_blank" rel="noopener">Open it on Hymns of Grace</a>' : ''); }
  d.addEventListener('click', function (e) {
    var r = e.target.closest && e.target.closest('[data-refrain]');
    if (r) { withRefrain = !withRefrain; lsSet('refrain', withRefrain); listeners.forEach(function (f) { f(); }); return; }
    var z = e.target.closest && e.target.closest('[data-size]');
    if (z) { size = Math.max(-1, Math.min(4, size + +z.getAttribute('data-size'))); lsSet('size', size); d.querySelectorAll('.hymn__words').forEach(function (w) { w.style.setProperty('--hymn-size', size); }); }
  });

  /* ---- Hymn of the day ---- */
  var hotds = Array.prototype.slice.call(d.querySelectorAll('[data-hotd]'));
  if (hotds.length) {
    var hotd = null, hotdHymn = null;
    var drawHotd = function () {
      if (!hotd || !hotdHymn) return;
      var h = hotdHymn, first = (h.stanzas || [])[0] || {}, lines = (first[lang] && first[lang].length ? first[lang] : first[other()]) || [];
      var alt = h.title && h.title[other()] && h.title[other()] !== pick(h.title) ? h.title[other()] : '';
      var html = '<div class="hotd__badge"><small>Hymn</small><b>' + esc(h.number) + '</b></div><div class="hotd__body"><div class="eyebrow">' + '<span class="hotd__flame"></span>Hymn of the day' + (hotd.note ? ' · ' + esc(hotd.note) : '') + '</div>' +
        '<h2 class="hotd__title">' + esc(pick(h.title)) + '</h2>' + (alt ? '<p class="hotd__alt">' + esc(alt) + '</p>' : '') +
        (lines.length ? '<p class="hotd__lines">' + lines.slice(0, 2).map(esc).join('<br>') + '</p>' : '') +
        '<div class="btn-row"><a class="btn" href="' + pageUrl(h.number) + '"' + (app ? '' : ' data-hymn="' + esc(h.number) + '"') + '>Sing it</a>' +
        (hotd.extra.length ? '<span class="hymn-row hymn-row--plain"><span class="hymn-row__label">Also</span>' + hotd.extra.map(function (n) { return '<a class="hymn-chip" href="' + pageUrl(n) + '"' + (app ? '' : ' data-hymn="' + esc(n) + '"') + '>' + esc(n) + '</a>'; }).join('') + '</span>' : '') +
        (app ? '' : '<a class="btn btn--ghost" href="' + HOME + '">All hymns</a>') + '</div></div>';
      hotds.forEach(function (el) {
        el.innerHTML = html; el.hidden = false;
        var sec = el.closest('[data-hotd-section]'); if (sec) sec.hidden = false;
      });
    };
    H.today().then(function (s) { hotd = hymnOfTheDay(s); return H.hymn(hotd.number); })
      .then(function (h) { hotdHymn = h; drawHotd(); listeners.push(drawHotd); })
      .catch(function () { /* hidden: never guess a different hymn from the other sites */ });
  }

  /* ---- Pop-up (every page except the Hymns page) ---- */
  var pop = null, popN = null, lastFocus = null;
  function drawPop() {
    if (!pop || pop.hidden || !popN) return;
    var n = popN, box = pop.querySelector('.hymn-pop__body');
    H.hymn(n).then(function (h) { if (popN === n) box.innerHTML = hymnHtml(h); }, function () { if (popN === n) box.innerHTML = failHtml(n); });
  }
  function openPop(n) {
    if (!pop) {
      pop = d.createElement('div'); pop.className = 'hymn-pop'; pop.hidden = true;
      pop.innerHTML = '<div class="hymn-pop__back" data-pop-close></div><div class="hymn-pop__card" role="dialog" aria-modal="true" aria-label="Hymn"><button type="button" class="hymn-pop__x" data-pop-close aria-label="Close">×</button><div class="hymn-pop__body"></div><div class="hymn-pop__foot"></div></div>';
      body.appendChild(pop);
      pop.addEventListener('click', function (e) { if (e.target.closest('[data-pop-close]')) closePop(); });
      listeners.push(drawPop);
    }
    lastFocus = d.activeElement; popN = n;
    pop.querySelector('.hymn-pop__body').innerHTML = '<p class="hymn__wait">Loading hymn ' + esc(n) + '…</p>';
    pop.querySelector('.hymn-pop__foot').innerHTML = '<a class="btn btn--sm" href="' + pageUrl(n) + '">Full page</a><a class="link-arrow" href="' + hymnUrl(n) + '" target="_blank" rel="noopener">Open on Hymns of Grace</a>';
    pop.hidden = false; body.classList.add('hymn-open');
    pop.querySelector('.hymn-pop__x').focus();
    drawPop();
  }
  function closePop() { if (!pop || pop.hidden) return; pop.hidden = true; popN = null; body.classList.remove('hymn-open'); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
  d.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-hymn]');
    if (!b || app || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); openPop(b.getAttribute('data-hymn'));
  });

  /* ---- Service mode: big print for singing in church. One stanza per screen, the refrain after every verse,
     swipe / arrows / keys to move, the screen kept awake. ---- */
  var svc = null;
  function service(n) {
    var st = { n: +n, i: 0, list: [], h: null, lang: lsGet('svc') || lang, lock: null, back: d.activeElement };
    if (svc) svc.close();
    var el = d.createElement('div'); el.className = 'svc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Service mode, hymn ' + st.n);
    var CHEV = function (dir) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7') + '"/></svg>'; };
    el.innerHTML = '<div class="svc__top"><span class="svc__num">' + st.n + '</span><div class="svc__tools"><div class="svc__seg" role="group" aria-label="Language">' +
      [['en', 'English'], ['yo', 'Yorùbá'], ['both', 'Both']].map(function (l) { return '<button type="button" data-svc-lang="' + l[0] + '">' + l[1] + '</button>'; }).join('') +
      '</div><button type="button" class="svc__btn" data-svc-size="-1" aria-label="Smaller text">A−</button><button type="button" class="svc__btn" data-svc-size="1" aria-label="Bigger text">A+</button>' +
      '<button type="button" class="svc__btn svc__x" aria-label="Close service mode"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></div>' +
      '<div class="svc__stage" aria-live="polite"><p class="svc__wait">Loading hymn ' + st.n + '…</p></div>' +
      '<div class="svc__bar"><button type="button" class="svc__btn svc__nav" data-svc-go="-1" aria-label="Previous stanza">' + CHEV(-1) + '</button><span class="svc__dots"></span><button type="button" class="svc__btn svc__nav" data-svc-go="1" aria-label="Next stanza">' + CHEV(1) + '</button></div>';
    body.appendChild(el); body.classList.add('svc-on');
    var stage = el.querySelector('.svc__stage'), dots = el.querySelector('.svc__dots');
    st.scale = +(lsGet('svcScale') || 1);
    function lines(s, l) { var x = s[l]; return x && x.length ? x : null; }
    function block(ls, l, tag) {
      return '<div class="svc__block" lang="' + l + '">' + (tag ? '<span class="svc__lang">' + LANG[l] + '</span>' : '') + ls.map(function (x) { return '<span class="svc__l">' + esc(x) + '</span>'; }).join('') + '</div>';
    }
    function draw() {
      el.querySelectorAll('[data-svc-lang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-svc-lang') === st.lang)); });
      if (!st.list.length) return;
      var s = st.list[st.i], en = lines(s, 'en'), yo = lines(s, 'yo'), html;
      if (st.lang === 'both' && en && yo) html = block(en, 'en', true) + '<hr class="svc__rule">' + block(yo, 'yo', true);
      else { var l = st.lang === 'yo' ? (yo ? 'yo' : 'en') : (en ? 'en' : 'yo'); html = block(l === 'en' ? en : yo, l, st.lang !== 'both' && l !== st.lang); }
      var two = st.lang === 'both' && en && yo && stage.clientWidth > 760 && stage.clientWidth > stage.clientHeight;
      var label = s.type === 'refrain' ? 'Refrain' : 'Verse ' + (s.number || '');
      stage.innerHTML = '<div class="svc__card' + (s.type === 'refrain' ? ' svc__card--ref' : '') + (two ? ' svc__card--two' : '') + '"><span class="svc__label">' + label + '</span><div class="svc__text">' + html + '</div></div>';
      fit();
      dots.innerHTML = st.list.map(function (x, i) { return '<i class="' + (i === st.i ? 'on' : '') + (x.type === 'refrain' ? ' r' : '') + '"></i>'; }).join('');
      dots.setAttribute('aria-label', (st.i + 1) + ' of ' + st.list.length);
      el.querySelector('[data-svc-go="-1"]').disabled = st.i === 0;
      el.querySelector('[data-svc-go="1"]').disabled = st.i === st.list.length - 1;
    }
    /* Type size: as large as fits with every line of the stanza on one line. If a line is too long for that
       (small phone, long Yorùbá line), keep a comfortable size and let lines wrap evenly, never leaving one word alone. */
    function fit() {
      var card = stage.firstChild, ls = card && card.querySelectorAll('.svc__l'); if (!ls || !ls.length) return;
      card.classList.remove('is-wrap'); card.style.fontSize = '100px';
      var two = card.classList.contains('svc__card--two'), W = stage.clientWidth * (window.innerWidth < 600 ? .94 : .86);
      var colW = two ? (W - 64) / 2 : W, widest = 0;
      ls.forEach(function (l) { widest = Math.max(widest, l.getBoundingClientRect().width); });
      var fitW = 100 * colW / widest, max = window.innerWidth < 600 ? 40 : 58, floor = window.innerWidth < 600 ? 22 : 26;
      var size = Math.min(fitW, max) * st.scale;
      if (size > fitW + .5 || size < floor) { card.classList.add('is-wrap'); size = Math.max(size, floor); }
      card.style.fontSize = size + 'px';
      while (size > 15 && card.scrollHeight > stage.clientHeight) { size -= 1; card.style.fontSize = size + 'px'; }
    }
    function go(k) { var j = Math.max(0, Math.min(st.list.length - 1, st.i + k)); if (j !== st.i) { st.i = j; draw(); } }
    function wake() {
      try { if ('wakeLock' in navigator && d.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function (l) { st.lock = l; }, function () {}); } catch (e) { /* not supported: fine */ }
    }
    function onVis() { if (d.visibilityState === 'visible' && svc) wake(); }
    function onKey(e) {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
      else if (/^(ArrowRight|ArrowDown|PageDown| |Enter)$/.test(e.key)) { e.preventDefault(); go(1); }
      else if (/^(ArrowLeft|ArrowUp|PageUp|Backspace)$/.test(e.key)) { e.preventDefault(); go(-1); }
    }
    function close() {
      d.removeEventListener('keydown', onKey, true); d.removeEventListener('visibilitychange', onVis); window.removeEventListener('resize', draw);
      try { if (st.lock) st.lock.release(); } catch (e) { /* ignore */ }
      try { if (d.fullscreenElement) d.exitFullscreen(); } catch (e) { /* ignore */ }
      el.remove(); body.classList.remove('svc-on'); svc = null;
      if (st.back && st.back.focus) st.back.focus();
    }
    svc = { close: close };
    d.addEventListener('keydown', onKey, true); d.addEventListener('visibilitychange', onVis); window.addEventListener('resize', draw);
    el.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('.svc__x')) return close();
      var l = t.closest('[data-svc-lang]'); if (l) { st.lang = l.getAttribute('data-svc-lang'); lsSet('svc', st.lang); return draw(); }
      var g = t.closest('[data-svc-go]'); if (g) return go(+g.getAttribute('data-svc-go'));
      var z = t.closest('[data-svc-size]'); if (z) { st.scale = Math.max(.7, Math.min(1.6, Math.round((st.scale + .15 * z.getAttribute('data-svc-size')) * 100) / 100)); lsSet('svcScale', st.scale); return fit(); }
      if (t.closest('.svc__stage')) go(e.clientX > window.innerWidth / 3 ? 1 : -1); // tap: right two thirds = next, left third = back
    });
    var x0 = null, y0 = 0;
    stage.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { e.preventDefault(); go(dx < 0 ? 1 : -1); }
    });
    try { if (el.requestFullscreen && window.matchMedia('(pointer: coarse)').matches) el.requestFullscreen().catch(function () {}); } catch (e) { /* ignore */ }
    wake();
    el.querySelector('.svc__x').focus();
    H.hymn(st.n).then(function (h) {
      if (svc === null) return;
      st.h = h; st.list = sung(h).filter(function (s) { return lines(s, 'en') || lines(s, 'yo'); });
      if (!st.list.length) throw new Error('empty');
      draw();
    }).catch(function () { stage.innerHTML = '<div class="svc__card svc__card--fail">' + failHtml(st.n, true) + '</div>'; });
    draw();
  }
  d.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-svc]'); if (b) { e.preventDefault(); service(b.getAttribute('data-svc')); } });

  /* ---- The Hymns page ---- */
  if (!app) return;
  var q = app.querySelector('[data-hymns-q]'), home = app.querySelector('[data-hymns-home]'), results = app.querySelector('[data-hymns-results]'),
    list = app.querySelector('[data-hymns-list]'), count = app.querySelector('[data-hymns-count]'), wordsBtn = app.querySelector('[data-hymns-words]'),
    reader = app.querySelector('[data-hymns-reader]'), down = app.querySelector('[data-hymns-down]'), secBox = app.querySelector('[data-hymns-sections]');
  var ix = null, words = null, section = null, wantWords = !!lsGet('words');
  function row(h) {
    var t = h[lang] || h[other()], alt = h[other()] && h[other()] !== t ? h[other()] : '';
    return '<li><a href="#' + h.n + '"><b>' + h.n + '</b><span><span class="hymn-list__t">' + esc(t) + '</span>' + (alt ? '<small>' + esc(alt) + '</small>' : '') + '</span></a></li>';
  }
  var bar = app.querySelector('.hymns__bar');
  /* Reading a hymn: no search bar over the words (the header has a search icon instead) */
  function show(which) { home.hidden = which !== 'home'; results.hidden = which !== 'results'; reader.hidden = which !== 'reader'; if (ix) bar.hidden = which === 'reader'; }
  function search() {
    if (!ix) return;
    var f = fold(q.value), out = [], label = '';
    wordsBtn.hidden = true;
    if (section) {
      out = ix.list.filter(function (h) { return h.n >= section.first && h.n <= section.last; });
      label = esc(section[lang] || section.en) + ' · ' + out.length + ' hymns <button type="button" class="chip" data-sec-clear>Clear</button>';
    } else if (!f) { show('home'); return; }
    else if (/^\d+$/.test(f)) {
      out = ix.list.filter(function (h) { return String(h.n).indexOf(f) === 0; }).slice(0, 30);
    } else {
      var hit = {}, toks = f.split(' ');
      var has = function (text) { for (var i = 0; i < toks.length; i++) if (text.indexOf(toks[i]) < 0) return false; return true; }; // every word, in any order
      out = ix.list.filter(function (h) { var ok = has(fold([h.yo, h.en, h.fyo, h.fen].join(' '))); if (ok) hit[h.n] = 1; return ok; });
      if (words && f.length > 1) {
        var extra = words.filter(function (w) { return !hit[w[0]] && has(w[1]); }).map(function (w) { return ix.list[w[0] - 1] && ix.list[w[0] - 1].n === w[0] ? ix.list[w[0] - 1] : ix.list.filter(function (h) { return h.n === w[0]; })[0]; }).filter(Boolean);
        out = out.concat(extra);
      } else if (f.length > 2) wordsBtn.hidden = false;
      out = out.slice(0, 60);
    }
    count.innerHTML = label || (out.length ? out.length + (out.length === 60 || out.length === 30 ? '+' : '') + ' found' : 'No hymn found.' + (wordsBtn.hidden ? '' : ' Try the words.'));
    list.innerHTML = out.map(row).join('');
    show('results');
  }
  function route() {
    var m = location.hash.match(/^#(\d{1,4})(\/service)?$/);
    if (m && m[2]) { history.replaceState(null, '', '#' + m[1]); service(m[1]); }
    if (!m) { reader.innerHTML = ''; search(); if (!ix) show('home'); return; }
    var n = +m[1]; show('reader');
    reader.innerHTML = '<p class="hymn__wait">Loading hymn ' + n + '…</p>';
    var max = ix ? ix.count : 683;
    var nav = '<nav class="hymn-nav"><span class="hymn-nav__l"><a href="#" data-hymns-back>← All hymns</a><a href="#" class="hymn-nav__ic" data-hymns-back data-hymns-find aria-label="Find a hymn" title="Find a hymn">' + SEARCH_ICON + '</a></span><span>' + (n > 1 ? '<a href="#' + (n - 1) + '" aria-label="Previous hymn">‹ ' + (n - 1) + '</a>' : '') + (n < max ? '<a href="#' + (n + 1) + '" aria-label="Next hymn">' + (n + 1) + ' ›</a>' : '') + '</span></nav>';
    var draw = function (h) {
      if (location.hash !== '#' + n) return;
      var share = 'https://wa.me/?text=' + encodeURIComponent(pick(h.title) + ' (Hymns of Grace ' + n + ') ' + (h.url || hymnUrl(n)));
      reader.innerHTML = nav + hymnHtml(h) + '<div class="hymn__end"><a class="btn btn--sm" href="' + esc(h.url || hymnUrl(n)) + '" target="_blank" rel="noopener">Open on Hymns of Grace</a><a class="btn btn--ghost btn--sm" href="' + share + '" target="_blank" rel="noopener">Share</a></div>';
      d.title = 'Hymn ' + n + ': ' + pick(h.title) + ' | GBMSF';
    };
    H.hymn(n).then(function (h) { draw(h); readerDraw = function () { draw(h); }; }, function () { if (location.hash === '#' + n) reader.innerHTML = nav + failHtml(n, true); });
    window.scrollTo(0, Math.max(0, app.getBoundingClientRect().top + window.scrollY - 90));
  }
  var readerDraw = null;
  listeners.push(function () { if (!reader.hidden && readerDraw) readerDraw(); else if (!results.hidden) search(); drawSections(); });
  app.addEventListener('click', function (e) {
    var bk = e.target.closest('[data-hymns-back]');
    if (bk) { e.preventDefault(); history.pushState(null, '', location.pathname + location.search); route(); if (bk.hasAttribute('data-hymns-find')) { q.select(); q.focus(); } window.scrollTo(0, Math.max(0, app.getBoundingClientRect().top + window.scrollY - 100)); return; }
    if (e.target.closest('[data-sec-clear]')) { section = null; search(); return; }
    var s = e.target.closest('[data-sec]');
    if (s && ix) { section = secs[+s.getAttribute('data-sec')]; q.value = ''; search(); window.scrollTo(0, Math.max(0, app.getBoundingClientRect().top + window.scrollY - 90)); }
  });
  wordsBtn.addEventListener('click', function () {
    wordsBtn.disabled = true; wordsBtn.textContent = 'Loading the words…';
    H.words().then(function (w) { words = w; wantWords = true; lsSet('words', true); search(); }, function () { wordsBtn.textContent = 'Couldn’t load. Try again'; })
      .then(function () { wordsBtn.disabled = false; if (words) wordsBtn.textContent = 'Search inside the words'; });
  });
  q.addEventListener('input', function () { section = null; if (/^#\d/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); readerDraw = null; search(); if (!q.value) show('home'); });
  q.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var f = fold(q.value); if (/^\d+$/.test(f)) { location.hash = '#' + (+f); } else { var a = list.querySelector('a'); if (a) location.hash = a.getAttribute('href'); }
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('popstate', route);
  var secs = [];
  function drawSections() {
    if (!secs.length) return;
    secBox.innerHTML = secs.map(function (s, i) { return '<button type="button" class="hymn-sec" data-sec="' + i + '"><b>' + esc(s.first) + '–' + esc(s.last) + '</b><span>' + esc(s[lang] || s.en || s.yo) + '</span></button>'; }).join('');
  }
  H.index().then(function (v) { ix = v; if (wantWords) H.words().then(function (w) { words = w; search(); }, function () {}); route(); })
    .catch(function () { if (!/^#\d/.test(location.hash)) { down.hidden = false; home.hidden = true; } app.querySelector('.hymns__bar').hidden = true; });
  H.sections().then(function (s) { secs = s || []; drawSections(); }, function () { secBox.innerHTML = '<p class="muted"><a href="' + SITE + '/hymns/" target="_blank" rel="noopener">All hymns on Hymns of Grace</a></p>'; });
  route();
})();
