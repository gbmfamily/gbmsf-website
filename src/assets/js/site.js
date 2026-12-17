/* GBMSF site behaviour: menu, reveal-on-scroll, maps, and the date checks that keep
   services and events current even between rebuilds. */
(function () {
  'use strict';
  var d = document;
  // Today's date in Nigeria (UTC+1) as YYYY-MM-DD
  var now = new Date(Date.now() + 60 * 60000);
  var today = now.toISOString().slice(0, 10);

  /* Mobile menu */
  var menu = d.getElementById('mobile-menu');
  var openBtn = d.querySelector('[data-menu-open]');
  function setMenu(open) {
    if (!menu) return;
    menu.classList.toggle('is-open', open);
    d.body.style.overflow = open ? 'hidden' : '';
    if (openBtn) openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (openBtn) openBtn.addEventListener('click', function () { setMenu(true); });
  d.querySelectorAll('[data-menu-close]').forEach(function (b) { b.addEventListener('click', function () { setMenu(false); }); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  // close desktop dropdown when clicking elsewhere
  window.addEventListener('scroll', function () { d.querySelectorAll('.nav details[open]').forEach(function (x) { x.removeAttribute('open'); }); }, { passive: true });
  d.addEventListener('click', function (e) { d.querySelectorAll('.nav details[open]').forEach(function (x) { if (!x.contains(e.target)) x.removeAttribute('open'); }); });

  /* Reveal on scroll */
  var rev = d.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -40px 0px' });
    rev.forEach(function (el) { io.observe(el); });
  } else rev.forEach(function (el) { el.classList.add('is-in'); });

  /* Featured chapters: show a different set on every visit (chapters marked "always feature" stay) */
  d.querySelectorAll('[data-rotate]').forEach(function (box) {
    var n = +box.getAttribute('data-rotate') || 6;
    var items = Array.prototype.slice.call(box.querySelectorAll(':scope > [data-r]'));
    if (items.length <= n) return;
    var end = items[items.length - 1].nextSibling;
    var pins = items.filter(function (x) { return x.hasAttribute('data-pin'); });
    var rest = items.filter(function (x) { return !x.hasAttribute('data-pin'); });
    for (var i = rest.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
    pins.concat(rest).forEach(function (el, k) { el.hidden = k >= n; box.insertBefore(el, end); });
  });

  /* Resources page: search, category filter, sort and "show more" for long lists. Works on a static page, no server. */
  var rt = d.querySelector('[data-res-tools]');
  if (rt) (function () {
    var input = rt.querySelector('[data-res-q]'), sortSel = rt.querySelector('[data-res-sort]'), countEl = rt.querySelector('[data-res-count]');
    var list = d.querySelector('[data-res-list]'), feat = d.querySelector('[data-res-featured]'), none = d.querySelector('[data-res-none]');
    var chips = Array.prototype.slice.call(rt.querySelectorAll('[data-res-cat]')), cat = '';
    var grids = Array.prototype.slice.call(list.querySelectorAll('.grid'));
    grids.forEach(function (g) { Array.prototype.slice.call(g.children).forEach(function (c, i) { c.setAttribute('data-i', i); }); });
    var norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ''); };
    function apply(push) {
      var v = norm(input.value.trim()), words = v.split(/\s+/).filter(Boolean), filtering = !!(words.length || cat), shown = 0, seen = {};
      grids.forEach(function (g) {
        var cards = Array.prototype.slice.call(g.children), mode = sortSel ? sortSel.value : '';
        cards.sort(function (a, b) { return mode === 'new' ? String(b.getAttribute('data-date')).localeCompare(a.getAttribute('data-date')) : mode === 'az' ? a.getAttribute('data-title').localeCompare(b.getAttribute('data-title')) : a.getAttribute('data-i') - b.getAttribute('data-i'); }).forEach(function (c) { g.appendChild(c); });
        var lim = !filtering && g.hasAttribute('data-more') ? +g.getAttribute('data-more') : 1e9, n = 0;
        cards.forEach(function (c) {
          var s = norm(c.getAttribute('data-s')), ok = (!cat || c.getAttribute('data-cat') === cat) && words.every(function (w) { return s.indexOf(w) > -1; });
          c.hidden = !ok || (ok && n >= lim && !g._open); if (ok) { n++; if (!seen[c.getAttribute('href')]) { seen[c.getAttribute('href')] = 1; shown++; } }
        });
        var btn = g._btn;
        if (!filtering && n > lim && !g._open) { if (!btn) { btn = g._btn = d.createElement('div'); btn.className = 'res-more'; btn.innerHTML = '<button type="button" class="btn btn--ghost"></button>'; btn.firstChild.addEventListener('click', function () { g._open = true; apply(); }); g.parentNode.insertBefore(btn, g.nextSibling); } btn.hidden = false; btn.firstChild.textContent = 'Show all ' + n; }
        else if (btn) btn.hidden = true;
      });
      Array.prototype.slice.call(list.querySelectorAll('[data-res-group]')).reverse().forEach(function (gr) { gr.hidden = !gr.querySelector('.res-card:not([hidden])'); });
      if (feat) feat.hidden = filtering;
      if (none) none.hidden = shown > 0;
      if (countEl) countEl.textContent = filtering ? shown + (shown === 1 ? ' result' : ' results') : shown + ' resources';
      if (push) { try { var u = new URL(location.href); if (input.value.trim()) u.searchParams.set('q', input.value.trim()); else u.searchParams.delete('q'); if (cat) u.searchParams.set('cat', cat); else u.searchParams.delete('cat'); history.replaceState(null, '', u); } catch (e) { /* old browser */ } }
    }
    function setCat(c) { cat = c; chips.forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-res-cat') === c)); }); }
    chips.forEach(function (x) { x.addEventListener('click', function () { setCat(x.getAttribute('data-res-cat')); apply(true); }); });
    var t; input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { apply(true); }, 120); });
    if (sortSel) sortSel.addEventListener('change', function () { apply(); });
    try { var p = new URL(location.href).searchParams; if (p.get('q')) input.value = p.get('q'); if (p.get('cat')) setCat(p.get('cat')); } catch (e) { /* old browser */ }
    apply();
  })();

  /* Chapters page: search box */
  var q = d.querySelector('[data-search]');
  if (q) q.addEventListener('input', function () {
    var v = q.value.trim().toLowerCase(), any = false;
    d.querySelectorAll('[data-search-list]').forEach(function (list) {
      var shown = 0;
      list.querySelectorAll('[data-q]').forEach(function (c) { var ok = !v || v.split(/\s+/).every(function (w) { return c.getAttribute('data-q').indexOf(w) > -1; }); c.hidden = !ok; if (ok) shown++; });
      list.hidden = !shown;
      var h = list.previousElementSibling; while (h && !h.hasAttribute('data-group')) h = h.previousElementSibling;
      if (h) { h.hidden = !shown; if (h.nextElementSibling && h.nextElementSibling.tagName === 'P') h.nextElementSibling.hidden = !shown; }
      if (shown) any = true;
    });
    var none = d.querySelector('[data-search-none]'); if (none) none.hidden = any;
  });

  /* "Show all" buttons for long lists */
  d.querySelectorAll('[data-show-more]').forEach(function (b) {
    b.addEventListener('click', function () { b.parentNode.querySelectorAll('[data-more]').forEach(function (x) { x.hidden = false; }); b.remove(); });
  });

  /* Maps load on tap (saves data on mobile) */
  d.querySelectorAll('[data-map-src]').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = d.createElement('iframe');
      f.src = b.getAttribute('data-map-src'); f.title = 'Map'; f.loading = 'lazy';
      b.parentNode.replaceChild(f, b);
    });
  });

  /* 1.51.0 directions videos play in place on tap */
  d.querySelectorAll('[data-video-src]').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = d.createElement('iframe');
      f.src = b.getAttribute('data-video-src'); f.title = b.getAttribute('data-video-title') || 'Video';
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
      b.parentNode.classList.add('is-playing'); b.parentNode.replaceChild(f, b);
    });
  });

  /* Calendar: the break notice that covers today, drop past dates, promote the next one */
  d.querySelectorAll('[data-break]').forEach(function (bn) {
    var f = bn.getAttribute('data-from'), t = bn.getAttribute('data-to');
    bn.hidden = !((!f || f <= today) && (!t || t >= today));
  });
  var cards = Array.prototype.slice.call(d.querySelectorAll('.next-service[data-date]'));
  if (cards.length) {
    var shown = false;
    cards.forEach(function (c) {
      var past = (c.getAttribute('data-end') || c.getAttribute('data-date')) < today;
      c.hidden = past || shown;
      if (!past && !shown) {
        shown = true;
        var li = d.querySelector('[data-upcoming] .service[data-key="' + c.getAttribute('data-key') + '"]');
        if (li) li.setAttribute('data-promoted', '');
      }
    });
    if (!shown) { var host = cards[0].parentNode; var e = d.createElement('div'); e.className = 'empty'; e.textContent = 'Dates will be posted soon.'; host.insertBefore(e, cards[0]); }
  }
  d.querySelectorAll('[data-upcoming]').forEach(function (ul) {
    var lim = +ul.getAttribute('data-limit') || 0, n = 0;
    ul.querySelectorAll('.service[data-date]').forEach(function (li) {
      var hide = (li.getAttribute('data-end') || li.getAttribute('data-date')) < today || li.hasAttribute('data-promoted');
      if (!hide && lim) { n++; if (n > lim) hide = true; }
      li.hidden = hide;
    });
    var box = ul.closest('[data-month]'); if (box) box.hidden = !ul.querySelector('.service:not([hidden])');
  });

  /* Calendar page: show the next few weeks, then "Show more" adds the same again */
  d.querySelectorAll('[data-cal-weeks]').forEach(function (cal) {
    var step = (+cal.getAttribute('data-cal-weeks') || 4) * 7, until = today, more = cal.querySelector('.cal-more'), left;
    var plus = function (iso, n) { var x = new Date(iso + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
    var later = Array.prototype.filter.call(cal.querySelectorAll('.service[data-date]'), function (li) { return !li.hidden; });
    function show() {
      var goal = (left === undefined ? 0 : later.length - left) + 3;
      do {
        until = plus(until, step); left = 0;
        later.forEach(function (li) { var h = li.getAttribute('data-date') > until; li.hidden = h; if (h) left++; });
      } while (later.length - left < Math.min(goal, later.length) && left);
      cal.querySelectorAll('[data-month]').forEach(function (box) { box.hidden = !box.querySelector('.service:not([hidden])') && !!box.querySelector('.service'); });
      if (more) more.hidden = !left;
    }
    show();
    var btn = cal.querySelector('[data-cal-more]'); if (btn) btn.addEventListener('click', show);
  });

  /* Events: hide ones that have ended */
  d.querySelectorAll('[data-events] [data-end]').forEach(function (c) { var end = c.getAttribute('data-end'); if (end && end < today) c.hidden = true; });
  /* 1.52.0 home "Coming up": a spare card fills in when one has ended since the last build; no cards left = no section */
  d.querySelectorAll('[data-home-next]').forEach(function (sec) {
    var spare = sec.querySelector('[data-spare]'), shown = sec.querySelectorAll('[data-events] > .card:not([hidden]):not([data-spare])').length;
    if (spare && shown < 3 && !(spare.getAttribute('data-end') && spare.getAttribute('data-end') < today)) spare.hidden = false;
    if (!sec.querySelector('[data-events] > .card:not([hidden])')) sec.hidden = true;
  });
  d.querySelectorAll('[data-reg][data-deadline]').forEach(function (a) { var dl = a.getAttribute('data-deadline'); if (dl && dl < today) { a.textContent = 'Registration closed'; a.removeAttribute('href'); a.classList.add('btn--ghost'); } });

  /* Blog filter */
  var filter = d.querySelector('[data-filter]');
  if (filter) filter.addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]'); if (!b) return;
    var f = b.getAttribute('data-f');
    filter.querySelectorAll('[data-f]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    d.querySelectorAll('[data-posts] [data-chapter]').forEach(function (c) { c.hidden = !(f === 'all' || c.getAttribute('data-chapter') === f); });
  });

  /* Copy link */
  d.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-copy');
      if (navigator.share) { navigator.share({ url: t, title: d.title }).catch(function () {}); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { var o = b.textContent; b.textContent = 'Copied!'; setTimeout(function () { b.textContent = o; }, 1500); });
    });
  });

  /* ---------- A little life: staggered reveals, counting numbers, header shadow, reading progress ---------- */
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calm && 'IntersectionObserver' in window) {
    var auto = d.querySelectorAll('main .section-head, main .section .grid > *, main .people > *, main .stats > *, main .cta-band, main .section .split > *, main .res-group > h2, main .accordion > details, main .faq > details, main .org > *');
    var seen = new Map(), vh = window.innerHeight;
    var io2 = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io2.unobserve(e.target); } }); }, { rootMargin: '0px 0px -40px 0px' });
    auto.forEach(function (el) {
      if (el.classList.contains('reveal') || el.closest('.reveal:not(.is-in)')) return;
      if (el.getBoundingClientRect().top < vh) return; // already on screen: leave it alone (no flicker)
      var p = el.parentNode, i = seen.get(p) || 0; seen.set(p, i + 1);
      el.style.setProperty('--d', Math.min(i, 5) * 80 + 'ms');
      el.classList.add('reveal'); io2.observe(el);
    });
  }
  /* Numbers count up when they come into view */
  var nums = d.querySelectorAll('.stat b');
  if (!calm && nums.length && 'IntersectionObserver' in window) {
    var io3 = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; io3.unobserve(e.target);
        var el = e.target, m = el.textContent.match(/^(\D*)(\d+)(.*)$/); if (!m) return;
        var end = +m[2], t0 = null;
        (function step(t) { t0 = t0 || t; var k = Math.min(1, (t - t0) / 1100); el.textContent = m[1] + Math.round(end * (1 - Math.pow(1 - k, 3))) + m[3]; if (k < 1) requestAnimationFrame(step); })(performance.now());
      });
    }, { threshold: .6 });
    nums.forEach(function (n) { io3.observe(n); });
  }
  /* Header shadow and reading progress */
  var hdr = d.querySelector('.site-header'), art = d.querySelector('article.prose'), bar = null;
  if (art) { bar = d.createElement('div'); bar.className = 'read-progress'; bar.setAttribute('aria-hidden', 'true'); d.body.appendChild(bar); }
  var ticking = false;
  function onScroll() {
    ticking = false;
    var y = window.scrollY || d.documentElement.scrollTop;
    if (hdr) hdr.classList.toggle('is-scrolled', y > 8);
    if (bar) { var r = art.getBoundingClientRect(), total = r.height - window.innerHeight * .6; bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, -r.top / (total > 0 ? total : 1))) + ')'; }
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
})();

/* ---------- Add to calendar: Google Calendar on Android, subscribe on iPhone/Mac, .ics file elsewhere ---------- */
(function () {
  var ua = navigator.userAgent || '';
  var android = /Android/i.test(ua), apple = /iPhone|iPad|iPod|Macintosh/i.test(ua);
  document.querySelectorAll('a[data-cal]').forEach(function (a) {
    var abs = a.href, kind = a.getAttribute('data-cal');
    if (kind === 'event' && android && a.getAttribute('data-gcal')) { a.href = a.getAttribute('data-gcal'); a.removeAttribute('download'); a.target = '_blank'; a.rel = 'noopener'; }
    else if (kind === 'feed' && android) { a.href = 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(abs.replace(/^https?:/, 'webcal:')); a.removeAttribute('download'); a.target = '_blank'; a.rel = 'noopener'; }
    else if (kind === 'feed' && apple) { a.href = abs.replace(/^https?:/, 'webcal:'); a.removeAttribute('download'); }
  });
})();

/* ---------- Scripture pop-ups: references in the text open the KJV verses in a small floating box.
   Verses come live from bible-api.com (KJV) and are kept in this browser for a week; nothing is stored on the site. ---------- */
(function () {
  var d = document;
  var BOOKS = [
    ['Genesis', 'Gen'], ['Exodus', 'Ex|Exod'], ['Leviticus', 'Lev'], ['Numbers', 'Num'], ['Deuteronomy', 'Deut|Dt'], ['Joshua', 'Josh'], ['Judges', 'Judg'], ['Ruth', ''],
    ['1 Samuel', '1 Sam'], ['2 Samuel', '2 Sam'], ['1 Kings', '1 Kgs'], ['2 Kings', '2 Kgs'], ['1 Chronicles', '1 Chr|1 Chron'], ['2 Chronicles', '2 Chr|2 Chron'], ['Ezra', ''], ['Nehemiah', 'Neh'], ['Esther', 'Esth'], ['Job', ''],
    ['Psalms', 'Psalm|Ps|Psa'], ['Proverbs', 'Prov|Pr'], ['Ecclesiastes', 'Eccl|Eccles'], ['Song of Solomon', 'Song of Songs|Song'], ['Isaiah', 'Isa'], ['Jeremiah', 'Jer'], ['Lamentations', 'Lam'], ['Ezekiel', 'Ezek'], ['Daniel', 'Dan'],
    ['Hosea', 'Hos'], ['Joel', ''], ['Amos', ''], ['Obadiah', 'Obad'], ['Jonah', ''], ['Micah', 'Mic'], ['Nahum', 'Nah'], ['Habakkuk', 'Hab'], ['Zephaniah', 'Zeph'], ['Haggai', 'Hag'], ['Zechariah', 'Zech'], ['Malachi', 'Mal'],
    ['Matthew', 'Matt|Mt'], ['Mark', 'Mk'], ['Luke', 'Lk'], ['John', 'Jn'], ['Acts', ''], ['Romans', 'Rom'], ['1 Corinthians', '1 Cor'], ['2 Corinthians', '2 Cor'], ['Galatians', 'Gal'], ['Ephesians', 'Eph'], ['Philippians', 'Phil'], ['Colossians', 'Col'],
    ['1 Thessalonians', '1 Thess|1 Thes'], ['2 Thessalonians', '2 Thess|2 Thes'], ['1 Timothy', '1 Tim'], ['2 Timothy', '2 Tim'], ['Titus', 'Tit'], ['Philemon', 'Philem|Phlm'], ['Hebrews', 'Heb'], ['James', 'Jas'],
    ['1 Peter', '1 Pet'], ['2 Peter', '2 Pet'], ['1 John', '1 Jn'], ['2 John', '2 Jn'], ['3 John', '3 Jn'], ['Jude', ''], ['Revelation', 'Rev|Revelations']
  ];
  var lookup = {}, names = [];
  BOOKS.forEach(function (b) {
    [b[0]].concat(b[1] ? b[1].split('|') : []).forEach(function (n) {
      [n, n.replace(/^1 /, 'I ').replace(/^2 /, 'II ').replace(/^3 /, 'III '), n.replace(/^(\d) /, '$1')].forEach(function (v) { if (!lookup[v.toLowerCase()]) { lookup[v.toLowerCase()] = b[0]; names.push(v); } });
    });
  });
  names.sort(function (a, b) { return b.length - a.length; });
  var bookRe = names.map(function (n) { return n.replace(/ /g, '\\s'); }).join('|');
  var PART = '\\d{1,3}:\\d{1,3}(?:\\s?[-–]\\s?\\d{1,3}(?::\\d{1,3})?)?(?:,\\s?\\d{1,3}(?:[-–]\\d{1,3})?)*';
  var RE = new RegExp('\\b(' + bookRe + ')\\.?\\s(' + PART + '(?:;\\s?' + PART + ')*)', 'g');
  var SCOPE = 'main';
  var SKIP = 'a, button, code, pre, script, style, textarea, input, select, svg, .ref, .ref-pop, nav, .site-header, .crumbs, .card--link, summary';

  function linkify(root) {
    var walker = d.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { if (!/\d:\d/.test(n.nodeValue)) return NodeFilter.FILTER_REJECT; var p = n.parentElement; return p && !p.closest(SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; } });
    var nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var text = node.nodeValue, last = 0, frag = d.createDocumentFragment(), m, hit = false; RE.lastIndex = 0;
      while ((m = RE.exec(text))) {
        var book = lookup[m[1].replace(/\s+/g, ' ').toLowerCase()]; if (!book) continue;
        hit = true;
        frag.appendChild(d.createTextNode(text.slice(last, m.index)));
        /* "Romans 3:23; 6:23" -> one button per part, same book */
        var parts = m[2].split(/;\s?/), offset = m.index;
        parts.forEach(function (p, i) {
          var shown = i === 0 ? m[0].slice(0, m[0].length - m[2].length) + p : p;
          if (i > 0) frag.appendChild(d.createTextNode('; '));
          var b = d.createElement('button'); b.type = 'button'; b.className = 'ref'; b.textContent = shown;
          b.setAttribute('data-ref', book + ' ' + p.replace(/\s/g, '').replace(/–/g, '-')); b.setAttribute('aria-haspopup', 'dialog');
          frag.appendChild(b);
        });
        last = m.index + m[0].length;
      }
      if (!hit) return;
      frag.appendChild(d.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }
  d.querySelectorAll(SCOPE).forEach(function (el) { if (!el.closest(SKIP)) linkify(el); });
  if (!d.querySelector('.ref')) return;

  /* ---- fetching, with a one-week cache in this browser ---- */
  var KEY = 'gbmsf-kjv:', WEEK = 7 * 864e5, mem = {};
  function get(ref) {
    if (mem[ref]) return mem[ref];
    try { var c = JSON.parse(localStorage.getItem(KEY + ref) || 'null'); if (c && Date.now() - c.t < WEEK) return (mem[ref] = Promise.resolve(c.v)); } catch (e) { /* private mode */ }
    mem[ref] = fetch('https://bible-api.com/' + encodeURIComponent(ref) + '?translation=kjv').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      var v = (j.verses || []).map(function (x) { return { b: x.book_name, c: x.chapter, v: x.verse, t: String(x.text || '').replace(/\s+/g, ' ').trim() }; });
      if (!v.length) throw new Error('empty');
      try { localStorage.setItem(KEY + ref, JSON.stringify({ t: Date.now(), v: v })); } catch (e) { /* full */ }
      return v;
    });
    mem[ref].catch(function () { delete mem[ref]; });
    return mem[ref];
  }
  function gateway(ref) { return 'https://www.biblegateway.com/passage/?search=' + encodeURIComponent(ref.replace(/:.*$/, '')) + '&version=KJV'; }

  /* ---- the floating box ---- */
  var pop = d.createElement('div'); pop.className = 'ref-pop'; pop.setAttribute('role', 'dialog'); pop.hidden = true; d.body.appendChild(pop);
  var cur = null, hideT = 0, showT = 0, hoverOk = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function render(btn, html) { pop.innerHTML = '<div class="ref-pop__head"><b>' + esc(btn.getAttribute('data-ref')) + '</b><span>KJV</span><button type="button" class="ref-pop__x" aria-label="Close">×</button></div><div class="ref-pop__body">' + html + '</div><a class="ref-pop__more" href="' + gateway(btn.getAttribute('data-ref')) + '" target="_blank" rel="noopener">Read the full chapter</a>'; place(btn); }
  function place(btn) {
    pop.hidden = false;
    var r = btn.getBoundingClientRect(), w = Math.min(380, window.innerWidth - 24), x = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12);
    pop.style.width = w + 'px'; pop.style.left = (x + window.scrollX) + 'px';
    var h = pop.offsetHeight, below = window.innerHeight - r.bottom;
    pop.classList.toggle('ref-pop--up', below < h + 16 && r.top > h + 16);
    pop.style.top = (below < h + 16 && r.top > h + 16 ? r.top + window.scrollY - h - 10 : r.bottom + window.scrollY + 10) + 'px';
  }
  function open(btn) {
    clearTimeout(hideT);
    if (cur === btn && !pop.hidden) return;
    if (cur) cur.setAttribute('aria-expanded', 'false');
    cur = btn; btn.setAttribute('aria-expanded', 'true');
    var ref = btn.getAttribute('data-ref');
    render(btn, '<p class="ref-pop__wait">Loading…</p>');
    get(ref).then(function (v) {
      if (cur !== btn) return;
      var multi = v.length > 1, chap = null;
      render(btn, v.map(function (x) { var lead = ''; if (chap !== null && x.c !== chap) lead = '<span class="ref-pop__ch">' + x.c + ':</span>'; chap = x.c; return '<p>' + lead + (multi ? '<sup>' + x.v + '</sup>' : '') + esc(x.t) + '</p>'; }).join(''));
    }).catch(function () {
      if (cur !== btn) return;
      render(btn, '<p class="ref-pop__wait">Couldn\u2019t load the verse just now. Tap the link below to read it.</p>');
    });
  }
  function close() { clearTimeout(showT); pop.hidden = true; if (cur) cur.setAttribute('aria-expanded', 'false'); cur = null; }
  d.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.ref');
    if (b) { e.preventDefault(); if (cur === b && !pop.hidden && !hoverOk) close(); else open(b); return; }
    if (e.target.closest && e.target.closest('.ref-pop__x')) { close(); return; }
    if (!pop.hidden && !pop.contains(e.target)) close();
  });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { var b = cur; close(); if (b) b.focus(); } });
  window.addEventListener('resize', function () { if (cur && !pop.hidden) place(cur); });
  if (hoverOk) {
    d.addEventListener('mouseover', function (e) {
      var b = e.target.closest && e.target.closest('.ref');
      if (b) { clearTimeout(hideT); clearTimeout(showT); showT = setTimeout(function () { open(b); }, 220); }
      else if (pop.contains(e.target)) clearTimeout(hideT);
    });
    d.addEventListener('mouseout', function (e) {
      var to = e.relatedTarget;
      if ((e.target.closest && (e.target.closest('.ref') || pop.contains(e.target))) && !(to && (pop.contains(to) || (to.closest && to.closest('.ref') === cur)))) { clearTimeout(showT); hideT = setTimeout(close, 300); }
    });
  }
})();

/* Chapter logo kits (/brand/<chapter>/): PNGs and the ZIP are made here in the browser from the SVG files,
   so every chapter's kit is always in step with its logo and the site build stays quick. */
(function () {
  var d = document;
  if (!d.querySelector('[data-kit-png],[data-kit-zip]')) return;
  function png(url, tall) {
    return fetch(url).then(function (r) { return r.text(); }).then(function (svg) {
      return new Promise(function (ok, no) {
        var img = new Image();
        img.onload = function () {
          var W = tall ? 1400 : 2400, H = Math.round(W * img.height / img.width), cv = d.createElement('canvas');
          cv.width = W; cv.height = H; cv.getContext('2d').drawImage(img, 0, 0, W, H);
          cv.toBlob(function (b) { b ? ok(b) : no(); }, 'image/png');
        };
        img.onerror = no;
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="' + (tall ? 1400 : 2400) + '" '));
      });
    });
  }
  function save(blob, name) { var a = d.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; d.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  var CRC = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) { // [{name, data: Uint8Array}] → stored (no compression) ZIP
    var enc = new TextEncoder(), parts = [], dir = [], off = 0, now = new Date(), DOSDATE = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    files.forEach(function (f) {
      var nm = enc.encode(f.name), c = crc(f.data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint16(12, DOSDATE, true); h.setUint32(14, c, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true);
      parts.push(h.buffer, nm, f.data);
      var e = new DataView(new ArrayBuffer(46));
      e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(14, DOSDATE, true); e.setUint32(16, c, true); e.setUint32(20, f.data.length, true); e.setUint32(24, f.data.length, true); e.setUint16(28, nm.length, true); e.setUint32(42, off, true);
      dir.push(e.buffer, nm); off += 30 + nm.length + f.data.length;
    });
    var size = dir.reduce(function (s, x) { return s + x.byteLength; }, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(dir, [end.buffer]), { type: 'application/zip' });
  }
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-kit-png]');
    if (a) { e.preventDefault(); a.classList.add('is-busy'); png(a.getAttribute('href'), a.getAttribute('data-tall') === '1').then(function (b) { save(b, a.getAttribute('data-kit-png')); }).catch(function () { location.href = a.getAttribute('href'); }).then(function () { a.classList.remove('is-busy'); }); return; }
    var z = e.target.closest && e.target.closest('[data-kit-zip]');
    if (z) {
      var list = JSON.parse(z.getAttribute('data-kit-zip')), label = z.textContent, out = [];
      z.disabled = true; z.textContent = 'Preparing…';
      Promise.all(list.map(function (f) {
        return fetch(f.u).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
          out.push({ name: f.n + '.svg', data: new Uint8Array(buf) });
          return png(f.u, !!f.t).then(function (b) { return b.arrayBuffer(); }).then(function (pb) { out.push({ name: f.n + '.png', data: new Uint8Array(pb) }); });
        });
      })).then(function () { out.sort(function (x, y) { return x.name < y.name ? -1 : 1; }); save(zip(out), z.getAttribute('data-name')); })
        .catch(function () { z.insertAdjacentHTML('afterend', '<p class="muted">The ZIP could not be made here. Please download the files one by one below.</p>'); })
        .then(function () { z.disabled = false; z.textContent = label; });
    }
  });
})();
