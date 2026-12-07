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
})();
