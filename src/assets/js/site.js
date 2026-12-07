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

  /* Holiday break: show/hide banner by date */
  d.querySelectorAll('[data-break]').forEach(function (bn) {
    var from = bn.getAttribute('data-from'), resume = bn.getAttribute('data-resume');
    var sched = bn.parentNode.querySelector('[data-schedule]');
    if (!bn.hasAttribute('data-active')) return;
    var onBreak = (!from || from <= today) && (!resume || resume > today);
    bn.hidden = !onBreak;
    if (sched) sched.hidden = onBreak;
  });

  /* Services: drop past Sundays, promote the next one */
  var cards = Array.prototype.slice.call(d.querySelectorAll('.next-service[data-date]'));
  if (cards.length) {
    var shown = false;
    cards.forEach(function (c) {
      var past = c.getAttribute('data-date') < today;
      c.hidden = past || shown;
      if (!past && !shown) {
        shown = true;
        var li = d.querySelector('[data-upcoming] .service[data-date="' + c.getAttribute('data-date') + '"]');
        if (li) li.hidden = true;
      }
    });
    if (!shown) { var host = cards[0].parentNode; var e = d.createElement('div'); e.className = 'empty'; e.textContent = 'The next service will be posted soon.'; host.insertBefore(e, cards[0]); }
  }
  d.querySelectorAll('[data-upcoming] .service[data-date]').forEach(function (li) { if (li.getAttribute('data-date') < today) li.hidden = true; });

  /* Events: hide ones that have ended */
  d.querySelectorAll('[data-events] [data-end]').forEach(function (c) { var end = c.getAttribute('data-end'); if (end && end < today) c.hidden = true; });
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
