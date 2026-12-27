/* Page layout, shared components and SEO head. */
(function (G) {
  'use strict';
  const U = G.util, I = G.icons;
  const esc = U.esc;

  function makeCtx(m, opts) {
    opts = opts || {};
    const base = m.basePath;
    const ctx = {
      m,
      url: (p) => base + (p || '/'),
      abs: (p) => m.settings.siteUrl + (p || '/'),
      media: (src) => {
        if (!src) return '';
        if (/^(https?:|data:|blob:)/.test(src)) return src;
        if (opts.mediaResolver) { const r = opts.mediaResolver(src); if (r) return r; }
        return base + '/' + String(src).replace(/^\/+/, '');
      },
      asset: (p) => (opts.assetBase != null ? opts.assetBase : base) + '/assets/' + p + (opts.version ? '?v=' + opts.version : ''),
      preview: !!opts.preview,
      version: opts.version || ''
    };
    ctx.mdctx = { media: ctx.media, link: (h) => (h.startsWith('/') ? ctx.url(h) : h) };
    ctx.md = (s) => U.markdown(s, ctx.mdctx);
    return ctx;
  }

  /* ---------- small components ---------- */
  function ph(ctx, shot, o) {
    o = o || {};
    const S = G.model.SHOTS[shot] || { want: 'Photo to come', size: '' };
    const variant = o.variant ? ' ph--' + o.variant : '';
    const inner = o.initials
      ? '<div class="ph__inner"><div class="ph__initials">' + esc(o.initials) + '</div>' + (o.compact ? '' : '<p class="ph__text">' + esc(o.label || 'Photo coming soon') + '</p>') + '</div>'
      : '<div class="ph__inner"><span class="ph__tag">' + I.camera.replace('<svg', '<svg width="14" height="14"') + ' Photo needed</span><p class="ph__text">' + esc(o.label || S.want) + '</p></div>';
    return '<div class="ph' + variant + (o.compact ? ' ph--compact' : '') + '" role="img" aria-label="' + esc(o.alt || 'Photo placeholder') + '" data-shot="' + esc(shot) + '" title="' + esc('Shot list: ' + shot + (S.size ? ' · ' + S.size : '')) + '">' + inner + '</div>';
  }
  function img(ctx, src, alt, shot, o) {
    o = o || {};
    if (src) return '<img src="' + esc(ctx.media(src)) + '" alt="' + esc(alt || '') + '"' + (o.eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async"' + (o.width ? ' width="' + o.width + '" height="' + o.height + '"' : '') + '>';
    return ph(ctx, shot, o);
  }
  const badge = (c) => '<span class="badge badge--' + (c.type === 'cell' ? 'cell' : 'campus') + '">' + esc(c.typeLabel) + '</span>';
  function crumbs(ctx, items) {
    if (!items || !items.length) return '';
    return '<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="' + ctx.url('/') + '">Home</a></li>' +
      items.map((it, i) => '<li>' + (i < items.length - 1 && it.path ? '<a href="' + ctx.url(it.path) + '">' + esc(it.name) + '</a>' : '<span aria-current="page">' + esc(it.name) + '</span>') + '</li>').join('') + '</ol></nav>';
  }
  function pageHero(ctx, o) {
    return '<section class="hero hero--page' + (o.blue ? ' hero--blue' : '') + (o.cls ? ' ' + o.cls : '') + '"><div class="pattern-marks" style="background-image:var(--marks-white)"></div><div class="container hero__inner"><div>' +
      crumbs(ctx, o.crumbs) + (o.eyebrow ? '<div class="eyebrow">' + G.brand.flame(o.blue ? '#FFD35D' : '#F60700') + esc(o.eyebrow) + '</div>' : '') +
      '<h1>' + o.title + '</h1>' + (o.lead ? '<p class="lead">' + o.lead + '</p>' : '') + (o.actions || '') + '</div>' + (o.aside || '') + '</div><div class="hero__flames" style="background-image:var(--flames-white)"></div></section>';
  }
  function person(ctx, p, o) {
    o = o || {};
    const photo = p.photo ? img(ctx, p.photo, p.name + ', ' + (p.office || ''), 'executive') : ph(ctx, o.shot || 'executive', { initials: U.initials(p.name) || '★', compact: true, variant: o.variant || 'navy', alt: p.name });
    const name = p.path && o.link !== false ? '<a class="person__link" href="' + ctx.url(p.path) + '">' + esc(p.name) + '</a>' : esc(p.name);
    return '<article class="person' + (p.path && o.link !== false ? ' person--link' : '') + '"><div class="person__photo">' + photo + '</div><h3 class="person__name">' + name + '</h3>' +
      (p.office ? '<p class="person__role">' + esc(p.office) + '</p>' : '') + personAlso(p) +
      personExtra(p, o) + '</article>';
  }
  /* "Also Welfare Secretary" / "Also President, GBMSF LAUTECH": their other roles in the same session (1.35.0) */
  function personAlso(p) {
    const a = (p.also || []).filter((x) => x && x.office);
    if (!a.length) return '';
    return '<p class="person__also">Also ' + a.map((x) => esc(x.office + (x.where ? ', ' + x.where : ''))).join(' · ') + '</p>';
  }
  /* Under the name: "LAUTECH · 400L" (university, or home chapter if no university is set), then the course. */
  /* Under the name: "500L · Nursing Science", then the full university name on its own line. */
  function personExtra(p, o) {
    const u = p.university && G.model.findUni(o.unis, p.university);
    const ch = p.chapter && p.chapter !== 'national' && o.chapters && o.chapters[p.chapter];
    const where = u ? (u.name || u.short) : (p.university || (ch ? ch.university || ch.name : ''));
    const line1 = [p.level, p.course].filter(Boolean).map(esc).join(' · ');
    return (line1 ? '<p class="person__extra">' + line1 + '</p>' : '') +
      (where ? '<p class="person__extra person__uni">' + esc(where) + '</p>' : '');
  }
  /* Name with title, linked to the person's page when they have one */
  function linkedName(ctx, p, cls) {
    const n = esc(G.people.fullName(p));
    return p.path ? '<a class="' + (cls || 'person__link') + '" href="' + ctx.url(p.path) + '">' + n + '</a>' : n;
  }
  /* Chapter patrons, staff advisers and executive mentors: they serve across sessions, so they sit beside the team, not in it. */
  function advisers(ctx, c) {
    const list = (c.advisers || []).filter((a) => a && a.name);
    if (!list.length) return '';
    const order = { grand: 0, patron: 1, staff: 2, mentor: 3 };
    const mentors = list.filter((a) => a.role === 'mentor').length;
    const heading = !mentors ? 'Patrons &amp; staff advisers' : mentors < list.length ? 'Patrons, advisers &amp; mentors' : mentors > 1 ? 'Executive Mentors' : 'Executive Mentor';
    const intro = mentors ? 'They pray for us, counsel us and stand with the fellowship.' : 'Fathers and mothers in the faith who pray for us, counsel us and stand with the fellowship, on campus and beyond.';
    const card = (a) => '<article class="person person--adviser' + (a.path ? ' person--link' : '') + '"><div class="person__photo">' + (a.photo ? img(ctx, a.photo, G.people.fullName(a), 'executive') : ph(ctx, 'executive', { initials: U.initials(G.people.splitTitle(a.name).name) || '★', compact: true, variant: 'yellow', alt: a.name })) + '</div>' +
      '<h3 class="person__name">' + linkedName(ctx, a) + '</h3><p class="person__role">' + esc(a.office || G.people.adviserRole(a)) + '</p>' + personAlso(a) + (a.detail ? '<p class="person__extra">' + esc(a.detail) + '</p>' : '') + '</article>';
    return '<div class="advisers"><div class="eyebrow">' + G.brand.flame() + heading + '</div><h3>Standing with us</h3>' +
      '<p class="muted" style="max-width:68ch">' + intro + '</p>' +
      '<div class="people people--advisers">' + list.slice().sort((x, y) => (order[x.role] ?? 1) - (order[y.role] ?? 1)).map(card).join('') + '</div></div>';
  }
  function peopleGrouped(ctx, session, o) {
    const people = session.people || [];
    if (!people.length) return '<div class="empty">The ' + esc(session.session) + ' team will be published here soon.</div>';
    const groups = [];
    people.forEach((p) => {
      const g = p.group || ''; let grp = groups.find((x) => x.name === g); if (!grp) groups.push(grp = { name: g, people: [] });
      const id = G.people.who(p), there = id && grp.people.findIndex((x) => G.people.who(x) === id);
      if (id && there > -1) { if (p.isMain) grp.people[there] = p; return; } // one card per person in each group, at their main role if it is here
      grp.people.push(p);
    });
    return groups.map((g) => (g.name && groups.length > 1 ? '<h3 class="group-title">' + esc(g.name === 'Cabinet' ? 'National Cabinet' : g.name) + '</h3>' : '') +
      '<div class="people' + (g.name === 'Cabinet' ? ' people--lg' : '') + '">' + g.people.map((p) => person(ctx, p, o)).join('') + '</div>').join('');
  }
  /* One date in a chapter calendar: a weekly programme's date or a one-off programme */
  const dateRange = (o) => o.endDate ? U.fmtDate(o.date, 'dm') + ' – ' + U.fmtDate(o.endDate, 'dm') : '';
  const realVenue = (v) => v && !/^to be (announced|confirmed)$/i.test(String(v).trim()) ? v : '';
  function occTag(o) {
    if (o.cancelled) return '<span class="service__tag service__tag--x">Cancelled' + (o.reason ? ': ' + esc(o.reason) : '') + '</span>';
    if (o.kind === 'event') return '<span class="service__tag">' + (o.national ? 'National' : 'Special') + '</span>';
    if (o.changed) return '<span class="service__tag service__tag--c">Changed</span>';
    return '';
  }
  /* Hymn numbers for a date: buttons that open the words (fetched live from hymns.gbmfamily.org by site.js). */
  function hymnChips(ctx, nums, cls) {
    nums = U.hymnNums(nums);
    if (!nums.length || !ctx.m.settings.hymnsOn) return '';
    return '<span class="hymn-row' + (cls ? ' ' + cls : '') + '">' + I.music + '<span class="hymn-row__label">Hymns</span>' + nums.map((n) => '<a class="hymn-chip" href="' + ctx.url('/hymns/') + '#' + n + '" data-hymn="' + n + '" aria-label="Hymn ' + n + '">' + n + '</a>').join('') + '</span>';
  }
  function serviceItem(ctx, o, past) {
    const d = U.dateParts(o.date);
    const head = o.topic || o.title;
    const meta = [o.topic ? esc(o.title) : '', dateRange(o), o.preacher ? 'Minister: ' + esc(o.preacher) : '', o.bibleText ? esc(o.bibleText) : '', o.time ? U.fmtTimes(o.time, o.endTime) : ''].filter(Boolean).join(' · ');
    const v = realVenue(o.venue);
    const where = v ? '<span class="service__venue">' + I.pin + 'At ' + esc(v) + (o.address ? ', ' + esc(o.address) : '') + '</span>' : '';
    const title = o.path ? '<a href="' + ctx.url(o.path) + '">' + esc(head) + '</a>' : esc(head);
    return '<li class="service' + (past ? ' service--past' : '') + (o.cancelled ? ' service--x' : '') + (o.kind === 'event' ? ' service--event' : '') + '" data-date="' + esc(o.date) + '" data-end="' + esc(o.endDate || o.date) + '" data-key="' + esc(o.key) + '"><div class="service__date"><small>' + d.m + '</small><b>' + d.d + '</b><small>' + d.wd + '</small></div><div><h4>' + title + '</h4>' +
      '<p>' + (meta || (o.kind === 'weekly' && !(o.hymns && o.hymns.length) ? 'Details to be announced' : '')) + '</p>' + where + (o.cancelled ? '' : hymnChips(ctx, o.hymns)) + occTag(o) + '</div></li>';
  }
  /** A stretch with no programmes, shown in the full calendar list */
  function breakItem(ctx, p) {
    const w = G.calendar.words(p), lc = w.head.charAt(0).toLowerCase() + w.head.slice(1);
    return '<li class="service service--break" data-date="' + esc(p.from || '') + '" data-end="' + esc(p.to || '9999-12-31') + '"><div class="service__date"><small>' + (p.kind === 'suspended' ? 'Paused' : 'Break') + '</small><b>' + G.brand.flame('#1B1464') + '</b></div><div><h4>' + esc(p.reason || w.eyebrow) + '</h4><p>' + (p.from ? 'From ' + U.fmtDate(p.from, 'dm') : 'Now') + (p.to ? ' to ' + U.fmtDate(p.to, 'dm') : '') + ' · ' + esc(lc) + '</p>' + (p.note ? '<p>' + esc(p.note) + '</p>' : '') + '</div></li>';
  }
  function nextServiceCard(ctx, c, o, hidden) {
    const v = realVenue(o.venue);
    return '<article class="next-service" data-date="' + esc(o.date) + '" data-end="' + esc(o.endDate || o.date) + '" data-key="' + esc(o.key) + '"' + (hidden ? ' hidden' : '') + '><span class="badge badge--live" style="background:rgba(255,255,255,.2)">' + (o.kind === 'event' ? (o.national ? 'National programme' : 'Special programme') : 'Next up') + '</span>' +
      '<h3>' + esc(o.topic || o.title) + '</h3>' +
      '<div class="next-service__meta"><span>' + I.calendar + U.fmtDate(o.date, 'long') + (o.endDate ? ' – ' + U.fmtDate(o.endDate, 'dm') : '') + '</span>' + (o.time ? '<span>' + I.clock + U.fmtTimes(o.time, o.endTime) + '</span>' : '') +
      (v ? '<span class="next-service__venue">' + I.pin + 'At ' + esc(v) + (o.address ? ', ' + esc(o.address) : '') + '</span>' : '') +
      (o.preacher ? '<span>' + I.user + esc(o.preacher) + '</span>' : '') + '</div>' +
      (o.topic ? '<p style="margin:.8rem 0 0;font-weight:700;opacity:.9">' + esc(o.title) + '</p>' : '') +
      (o.bibleText ? '<p style="margin:.8rem 0 0"><span class="bible">' + I.book.replace('<svg', '<svg width="16" height="16" style="display:inline;vertical-align:-3px;margin-right:4px"') + esc(o.bibleText) + '</span></p>' : '') +
      (o.notes && o.kind === 'weekly' ? '<p style="margin:.8rem 0 0;opacity:.9">' + esc(o.notes) + '</p>' : '') +
      hymnChips(ctx, o.hymns, 'hymn-row--dark') +
      (o.path ? '<p style="margin:.9rem 0 0"><a class="btn btn--sm btn--ghost" style="color:#fff;border-color:rgba(255,255,255,.6)" href="' + ctx.url(o.path) + '">Details</a></p>' : '') + '</article>';
  }
  /* Break notices: one per stretch with no programmes from now on; the page shows the one that covers today. */
  function breakBanner(ctx, c) {
    const today = ctx.m.today;
    return (c.periods || []).filter((p) => (!p.to || p.to >= today) && (!p.from || p.from <= (c.horizon || today))).map((p) => {
      const show = (!p.from || p.from <= today) && (!p.to || p.to >= today);
      const w = G.calendar.words(p, c.meetingNames);
      return '<div class="break-banner' + (p.kind === 'suspended' ? ' break-banner--x' : '') + '" data-break data-from="' + esc(p.from || '') + '" data-to="' + esc(p.to || '') + '"' + (show ? '' : ' hidden') + '><span class="eyebrow" style="color:var(--gb-red-deep);margin:0">' + G.brand.flame() + esc(w.eyebrow) + '</span><h3>' +
        esc(w.head) + '</h3>' + w.text.map((t, i) => '<p style="margin:' + (i ? '.35rem' : '0') + ' 0 0;font-weight:' + (i ? 500 : 600) + '">' + esc(t) + '</p>').join('') + '</div>';
    }).join('');
  }
  /* Where the chapter is in its semester. An end date not known yet reads "to be announced". */
  function semesterLine(ctx, c) {
    const s = c.semester, n = c.nextSemester;
    if (s && !c.onBreak) return '<p class="semester-line"><b>' + esc(s.name || 'This semester') + '</b> · Semester ends: ' + (s.to ? U.fmtDate(s.to, 'long') : 'to be announced') + '</p>';
    if (n && c.onBreak && c.breakInfo.kind === 'gap') return '<p class="semester-line"><b>' + esc(n.name || 'Next semester') + '</b> · Starts ' + U.fmtDate(n.from, 'long') + '</p>';
    return '';
  }
  function noDatesText(c) {
    if (!c.onBreak) return 'Dates will be posted soon.';
    return c.breakInfo.resume ? 'Programmes resume on ' + U.fmtDate(c.breakInfo.resume, 'long') + '.' : c.breakInfo.kind === 'gap' ? 'Next semester dates to be announced.' : 'Resumption date to be announced.';
  }
  function eventCard(ctx, e) {
    const d = U.dateParts(e.date);
    return '<a class="card card--link' + (e.isPast ? ' is-past' : '') + '" href="' + ctx.url(e.path) + '" data-end="' + esc(e.end) + '"><div class="card__media" style="position:relative">' + (e.cancelled ? '<span class="badge badge--x">Cancelled</span>' : '') +
      (d ? '<div class="event-date"><small>' + d.m + '</small><b>' + d.d + '</b></div>' : '<div class="event-date"><small>Date</small><b style="font-size:1rem">TBA</b></div>') +
      img(ctx, e.poster, e.title, 'event', { variant: 'fire', compact: true }) + '</div><div class="card__body"><div class="card__meta"><span>' + (e.chapterObj ? esc(e.chapterObj.title) : 'National') + '</span>' + (e.venue ? '<span>' + esc(e.venue) + '</span>' : '') + '</div><h3>' + esc(e.title) + '</h3><p>' + esc(U.truncate(e.summary, 140)) + '</p>' +
      '<div class="card__foot"><span class="link-arrow">' + (e.registrationUrl && !e.isPast ? 'Details & registration' : 'Details') + '</span></div></div></a>';
  }
  function postCard(ctx, p) {
    return '<a class="card card--link" href="' + ctx.url(p.path) + '" data-chapter="' + esc(p.chapter) + '"><div class="card__media">' + img(ctx, p.cover, p.title, 'post', { compact: true, variant: p.chapterObj ? 'navy' : '' }) + '</div><div class="card__body"><div class="card__meta"><span>' + (p.chapterObj ? esc(p.chapterObj.title) : 'GBMSF National') + '</span><span>' + U.fmtDate(p.date, 'short') + '</span></div><h3>' + esc(p.title) + '</h3><p>' + esc(U.truncate(p.summary || U.stripHtml(ctx.md(p.body)), 150)) + '</p></div></a>';
  }
  function chapterCard(ctx, c) {
    const nxt = c.onBreak ? G.calendar.words(c.breakInfo).short : (c.meetings && c.meetings[0] && c.meetings[0].day ? c.meetings[0].day + 's' + (c.meetings[0].time ? ' · ' + U.fmtTimes(c.meetings[0].time, c.meetings[0].endTime) : '') : 'Meeting times on the page');
    return '<a class="chapter-card' + (c.type === 'cell' ? ' chapter-card--cell' : '') + '" href="' + ctx.url(c.path) + '"><div class="chapter-card__top">' + G.brand.chapterLockup(c.label, 'color') + '</div><div class="chapter-card__body">' + badge(c) + '<h3>' + esc(c.name) + '</h3><p>' + I.pin.replace('<svg', '<svg width="15" height="15" style="display:inline;vertical-align:-2px;margin-right:4px;color:#F60700"') + esc(c.city + ', ' + c.state) + '</p><p style="font-weight:700;color:var(--gb-navy)">' + esc(nxt) + '</p></div></a>';
  }
  function mapEmbed(ctx, c) {
    const v = c.venue || {};
    if (!v.lat || !v.lng) return '';
    const d = 0.006;
    const osm = 'https://www.openstreetmap.org/export/embed.html?bbox=' + (v.lng - d) + '%2C' + (v.lat - d * .75) + '%2C' + (+v.lng + d) + '%2C' + (+v.lat + d * .75) + '&layer=mapnik&marker=' + v.lat + '%2C' + v.lng;
    return '<div class="map"><button type="button" class="map__load" data-map-src="' + esc(osm) + '"><span>' + I.pin.replace('<svg', '<svg width="40" height="40" style="margin:auto;color:#FFD35D"') + '<b>Show map</b><br><small>' + esc(v.name || c.name) + '</small></span></button><noscript><iframe src="' + esc(osm) + '" title="Map"></iframe></noscript></div>';
  }
  /* 1.51.0 "Watch the way here": short videos from a known spot (e.g. the main gate) to the venue. Nothing shows until a chapter adds one.
     Each plays in place on tap (nothing loads from YouTube/Instagram before that). */
  function wayVideos(ctx, c) {
    const vids = (c.wayVideos || []).map((w) => ({ w, i: U.videoInfo(w && w.url) })).filter((x) => x.i).slice(0, 3);
    if (!vids.length) return '';
    const cap = (w) => { const f = String(w.from || '').trim().replace(/^from\s+/i, ''); return f ? 'From ' + f : 'How to find us'; };
    const card = ({ w, i }) => {
      const label = cap(w), play = '<span class="wayvid__play">' + I.play + '</span>';
      const face = i.embed
        ? '<button type="button" class="wayvid__load" data-video-src="' + esc(i.embed) + '" data-video-title="' + esc(label) + '" aria-label="Play: ' + esc(label) + '">' + (i.poster ? '<img src="' + esc(i.poster) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + play + '<small>Tap to play</small></button>'
        : '<a class="wayvid__load" href="' + esc(i.url) + '" target="_blank" rel="noopener" aria-label="Watch: ' + esc(label) + '">' + play + '<small>Watch on ' + esc(i.site) + '</small></a>';
      return '<figure class="wayvid' + (i.tall ? ' wayvid--tall' : '') + ' wayvid--' + i.kind + '"><div class="wayvid__frame">' + face + '</div>' +
        '<figcaption><b>' + esc(label) + '</b><a href="' + esc(i.url) + '" target="_blank" rel="noopener">' + (I[i.kind] || I.external) + esc(i.site) + '</a></figcaption></figure>';
    };
    return '<div class="way"><h3 class="way__title">' + I.play + 'Watch the way here</h3><div class="way__row' + (vids.length > 1 ? ' way__row--many' : '') + '">' + vids.map(card).join('') + '</div></div>';
  }
  const gmaps = (v, name) => v.mapLink || ('https://www.google.com/maps/search/?api=1&query=' + (v.lat && v.lng ? v.lat + ',' + v.lng : encodeURIComponent(name)));
  const gdirs = (v, name) => 'https://www.google.com/maps/dir/?api=1&destination=' + (v.lat && v.lng ? v.lat + ',' + v.lng : encodeURIComponent(name));
  function contactList(ctx, c, title) {
    const k = c || {}; const out = [];
    if (k.whatsapp) out.push('<li><a href="' + U.waHref(k.whatsapp, 'Hello ' + (title || 'GBMSF') + '! I found you on the website.') + '" target="_blank" rel="noopener">' + I.whatsapp + 'Chat on WhatsApp</a></li>');
    if (k.phone) out.push('<li><a href="' + U.telHref(k.phone) + '">' + I.phone + esc(k.phone) + '</a></li>');
    if (k.email) out.push('<li><a href="mailto:' + esc(k.email) + '">' + I.mail + esc(k.email) + '</a></li>');
    ['instagram', 'facebook', 'x', 'tiktok', 'youtube'].forEach((s) => { if (k[s]) out.push('<li><a href="' + esc(socialUrl(s, k[s])) + '" target="_blank" rel="noopener">' + I[s] + esc(socialName(s)) + '</a></li>'); });
    return out.length ? '<ul class="contact-list">' + out.join('') + '</ul>' : '';
  }
  function socialUrl(kind, v) {
    v = String(v || '').trim(); if (/^https?:/.test(v)) return v;
    const h = v.replace(/^@/, '');
    return { instagram: 'https://instagram.com/', facebook: 'https://facebook.com/', x: 'https://x.com/', tiktok: 'https://www.tiktok.com/@', youtube: 'https://youtube.com/@' }[kind] + h;
  }
  const socialName = (k) => ({ instagram: 'Instagram', facebook: 'Facebook', x: 'X (Twitter)', tiktok: 'TikTok', youtube: 'YouTube' })[k];

  /* ---------- SEO head ---------- */
  function head(ctx, page) {
    const m = ctx.m, s = m.settings;
    const title = page.fullTitle || (page.title ? (page.title.length > 52 ? page.title : page.title + ' | ' + s.shortName) : s.siteName + ' (' + s.shortName + ') | ' + s.motto);
    const desc = U.truncate(page.description || s.description, 165);
    const canonical = ctx.abs(page.canonical || page.path);
    const ogImg = page.image ? (/^https?:/.test(page.image) ? page.image : ctx.abs('/' + page.image.replace(/^\/+/, ''))) : ctx.abs('/assets/og/' + (page.ogKey || 'default') + '.png');
    const ld = [].concat(page.jsonld || []);
    if (page.crumbs && page.crumbs.length) ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: 'Home', path: '/' }].concat(page.crumbs).map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: ctx.abs(c.path || page.path) })) });
    return '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
      '<title>' + esc(title) + '</title><meta name="description" content="' + esc(desc) + '">' +
      '<link rel="canonical" href="' + esc(canonical) + '">' +
      (page.noindex || ctx.preview ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">') +
      '<meta name="theme-color" content="#1B1464">' +
      '<meta property="og:site_name" content="' + esc(s.shortName) + '"><meta name="application-name" content="' + esc(s.shortName) + '"><meta name="apple-mobile-web-app-title" content="' + esc(s.shortName) + '"><meta property="og:type" content="' + (page.ogType || 'website') + '"><meta property="og:title" content="' + esc(page.title || s.siteName) + '"><meta property="og:description" content="' + esc(desc) + '"><meta property="og:url" content="' + esc(canonical) + '"><meta property="og:image" content="' + esc(ogImg) + '"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="en_NG">' +
      '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + esc(page.title || s.siteName) + '"><meta name="twitter:description" content="' + esc(desc) + '"><meta name="twitter:image" content="' + esc(ogImg) + '">' +
      (page.published ? '<meta property="article:published_time" content="' + esc(page.published) + '">' : '') +
      '<link rel="icon" href="' + ctx.url('/favicon.ico') + '" sizes="48x48"><link rel="icon" href="' + ctx.url('/favicon-48.png') + '" sizes="48x48" type="image/png"><link rel="icon" href="' + ctx.url('/favicon-96.png') + '" sizes="96x96" type="image/png"><link rel="icon" href="' + ctx.url('/favicon-192.png') + '" sizes="192x192" type="image/png"><link rel="icon" href="' + ctx.url('/favicon.svg') + '" type="image/svg+xml"><link rel="apple-touch-icon" href="' + ctx.url('/apple-touch-icon.png') + '"><link rel="manifest" href="' + ctx.url('/site.webmanifest') + '">' +
      '<link rel="alternate" type="application/rss+xml" title="' + esc(s.shortName) + ' blog" href="' + ctx.url('/feed.xml') + '">' +
      '<link rel="preload" href="' + ctx.asset('fonts/outfit-latin-wght-normal.woff2').replace(/\?v=.*/, '') + '" as="font" type="font/woff2" crossorigin>' +
      '<link rel="stylesheet" href="' + ctx.asset('css/tokens.css') + '"><link rel="stylesheet" href="' + ctx.asset('css/gbmsf.css') + '">' + (ctx.inlineCss ? '<style>' + ctx.inlineCss + '</style>' : '<link rel="stylesheet" href="' + ctx.asset('css/brand.css') + '">') +
      ld.map((x) => '<script type="application/ld+json">' + JSON.stringify(x).replace(/</g, '\\u003c') + '</script>').join('');
  }

  /* ---------- Header / footer ---------- */
  /* The chapter a page belongs to (its home, calendar, team, blog...), so the header and footer can show that chapter's logo */
  function pageChapter(ctx, page) {
    if (!page || page.chapterLogo === false || !page.path) return null;
    if (page.chapterObj) return page.chapterObj;
    let best = null;
    (ctx.m.chapters || []).forEach((c) => { if (c.path && c.path !== '/' && page.path.indexOf(c.path) === 0 && (!best || c.path.length > best.path.length)) best = c; });
    return best;
  }
  function brandLogo(ctx, page, variant) {
    const c = pageChapter(ctx, page);
    return c ? { href: c.path, label: 'GBMSF ' + c.shortName + ' home', svg: G.brand.chapterLockup(c.label, variant, { title: c.title }) } : { href: '/', label: 'GBMSF home', svg: G.brand.horizontal(variant, variant === 'color' ? { title: ctx.m.settings.siteName } : undefined) };
  }
  function header(ctx, page) {
    const m = ctx.m; const cur = page.nav || '';
    const logo = brandLogo(ctx, page, 'color'), logoR = brandLogo(ctx, page, 'reverse');
    const hasRes = m.resources && m.resources.length, hymns = m.settings.hymnsOn;
    const a = (key, path, label) => '<li><a href="' + ctx.url(path) + '"' + (cur === key ? ' aria-current="page"' : '') + '>' + label + '</a></li>';
    const ddLink = (path, label, note) => '<a href="' + ctx.url(path) + '">' + label + (note ? ' <small>' + note + '</small>' : '') + '</a>';
    const group = (keys, label, links) => '<li><details><summary' + (keys.indexOf(cur) >= 0 ? ' class="is-current"' : '') + '>' + label + '</summary><div class="dropdown">' + links + '</div></details></li>';
    const places = m.places || m.chapters.map((c) => ({ label: c.shortName, path: c.path, note: (c.type === 'cell' ? 'Cell · ' : 'Campus · ') + c.city, typeLabel: c.typeLabel }));
    const dd = places.map((p) => ddLink(p.path, esc(p.label), esc(p.note))).join('');
    const aboutDd = ddLink('/about/', 'About us', 'Vision &amp; mission') + ddLink('/beliefs/', 'What we believe', 'Articles of Faith') + ddLink('/leadership/', 'Leadership', 'Coordinator &amp; executives') + ddLink('/contact/', 'Contact', '');
    /* Phone menu: chapters first (why most visitors come), then the rest as a compact grid */
    const mm = (path, label) => '<a href="' + ctx.url(path) + '">' + label + '</a>';
    return '<a class="skip-link" href="#main">Skip to content</a><header class="site-header"><div class="container site-header__inner"><a class="brand-link" href="' + ctx.url(logo.href) + '" aria-label="' + esc(logo.label) + '">' + logo.svg + '</a>' +
      '<nav class="nav" aria-label="Main"><ul>' + group(['about', 'beliefs', 'leadership'], 'About', aboutDd) +
      group(['chapters'], 'Chapters', dd + '<a href="' + ctx.url('/chapters/') + '"><b>All chapters</b> <small>Map &amp; list</small></a>') +
      a('events', '/events/', 'Events') + (hymns ? a('hymns', '/hymns/', 'Hymns') : '') + (hasRes ? a('resources', '/resources/', 'Resources') : '') + a('blog', '/blog/', 'Blog') + '</ul></nav>' +
      '<a class="btn btn--sm header-cta" href="' + ctx.url('/chapters/') + '">Find a fellowship</a>' +
      '<button class="menu-btn" type="button" data-menu-open aria-expanded="false" aria-controls="mobile-menu">' + I.menu + 'Menu</button></div></header>' +
      '<div class="mobile-menu" id="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu"><div class="mobile-menu__top"><a href="' + ctx.url(logoR.href) + '" aria-label="' + esc(logoR.label) + '">' + logoR.svg + '</a><button class="close-btn" type="button" data-menu-close aria-label="Close menu">' + I.close + '</button></div><nav>' +
      '<a class="mm-head" href="' + ctx.url('/chapters/') + '">Chapters</a>' +
      '<div class="mm-chapters">' + places.map((p) => '<a href="' + ctx.url(p.path) + '">' + esc(p.label) + '<small>' + esc(p.typeLabel || p.note) + '</small></a>').join('') + '</div>' +
      '<div class="mm-links">' + mm('/events/', 'Events') + (hymns ? mm('/hymns/', 'Hymns') : '') + (hasRes ? mm('/resources/', 'Resources') : '') + mm('/blog/', 'Blog') + mm('/about/', 'About us') + mm('/beliefs/', 'What we believe') + mm('/leadership/', 'Leadership') + mm('/contact/', 'Contact') + '</div></nav>' +
      '<div class="flame-row" style="background-image:var(--flames-red);margin-top:2rem"></div></div>';
  }
  /* A row of tabs or jump links under a page hero. Sticks under the header while scrolling. */
  function subnav(ctx, items, active, label) {
    const list = items.filter(Boolean);
    if (list.length < 2) return '';
    return '<nav class="subnav" aria-label="' + esc(label || 'Section') + '"><div class="container"><div class="subnav__row">' + list.map((it) => '<a href="' + (it.hash ? it.hash : ctx.url(it.path)) + '"' + (it.key === active ? ' aria-current="page"' : '') + '>' + esc(it.label) + '</a>').join('') + '</div></div></nav>';
  }
  /* "Where next" at the end of a page: one primary step and up to two others */
  function nextRow(ctx, links) {
    const list = links.filter(Boolean);
    if (!list.length) return '';
    return '<section class="section next-step"><div class="container"><nav class="next-step__row" aria-label="Next">' + list.map((l, i) => '<a class="btn ' + (i === 0 ? '' : 'btn--ghost') + '" href="' + ctx.url(l[1]) + '">' + l[0] + (i === 0 ? ' ' + I.arrow : '') + '</a>').join('') + '</nav></div></section>';
  }
  /* GoatCounter visitor statistics: only the code (e.g. gbmsf) or a full https://gbmsf.goatcounter.com link is accepted. */
  function gcCode(ctx) { const m = String(ctx.m.settings.goatcounter || '').trim().toLowerCase().match(/^(?:https?:\/\/)?([a-z0-9-]+)(?:\.goatcounter\.com)?\/?/); return m ? m[1] : ''; }
  function footer(ctx, page) {
    const pc = pageChapter(ctx, page);
    const m = ctx.m, s = m.settings, fp = m.places || m.chapters.map((c) => ({ label: c.shortName, path: c.path, chapter: c }));
    const socials = ['instagram', 'facebook', 'x', 'youtube', 'tiktok'].filter((k) => s.social && s.social[k]).map((k) => '<a href="' + esc(socialUrl(k, s.social[k])) + '" target="_blank" rel="noopener" aria-label="' + socialName(k) + '">' + I[k] + '</a>').join('');
    return '<footer class="site-footer"><div class="site-footer__flames" style="background-image:var(--flames-navy)"></div><div class="container footer-grid"><div class="footer-brand">' + (pc ? G.brand.chapterLockupStacked(pc.label, 'reverse', { className: 'footer-logo footer-logo--chapter', title: pc.title }) : G.brand.stacked('reverse', { className: 'footer-logo' })) +
      '<p>' + esc(s.tagline) + '. The students\' fellowship of Grace Bible Mission. <b style="color:#FFD35D">' + esc(s.motto) + '!</b></p>' + (socials ? '<div class="socials">' + socials + '</div>' : '') + '</div>' +
      '<div><h4>Chapters</h4><ul>' + fp.slice(0, fp.length > 8 ? 7 : 8).map((p) => '<li><a href="' + ctx.url(p.path) + '">' + esc(p.label) + ' <span style="opacity:.6;font-weight:500">· ' + esc(p.uni ? p.note : p.chapter && p.chapter.type === 'cell' ? 'Cell' : 'Campus') + '</span></a></li>').join('') + (fp.length > 8 ? '<li><a href="' + ctx.url('/chapters/') + '" style="color:#FFD35D">All ' + m.chapters.length + ' chapters →</a></li>' : '') + '</ul></div>' +
      '<div><h4>Fellowship</h4><ul><li><a href="' + ctx.url('/about/') + '">About GBMSF</a></li><li><a href="' + ctx.url('/beliefs/') + '">What we believe</a></li><li><a href="' + ctx.url('/leadership/') + '">Leadership</a></li><li><a href="' + ctx.url('/events/') + '">Events</a></li>' + (ctx.m.resources && ctx.m.resources.length ? '<li><a href="' + ctx.url('/resources/') + '">Resources</a></li>' : '') + (ctx.m.settings.hymnsOn ? '<li><a href="' + ctx.url('/hymns/') + '">Hymns</a></li>' : '') + '<li><a href="' + ctx.url('/blog/') + '">Blog</a></li><li><a href="' + ctx.url('/contact/') + '">Contact</a></li></ul></div>' +
      '<div><h4>Family</h4><ul>' + (s.familyLinks || []).map((l) => '<li><a class="parent-link" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + ' ' + I.external.replace('<svg', '<svg width="14" height="14"') + '</a></li>').join('') + '</ul></div></div>' +
      '<div class="container footer-bottom"><span>© ' + new Date().getFullYear() + ' ' + esc(s.siteName) + '. All rights reserved.</span><span>' + (pc ? '<a href="' + ctx.url('/brand/' + pc.slug + '/') + '">' + esc(pc.title) + ' logo</a> · ' : '') + '<a href="' + ctx.url('/brand/') + '">Brand &amp; design system</a> · <a href="' + ctx.url('/sitemap.xml') + '">Sitemap</a></span></div></footer>';
  }

  function layout(ctx, page) {
    /* Hymn styles and code load only on pages that show hymns */
    const hymns = ctx.m.settings.hymnsOn && /data-hymn|data-hotd/.test(page.body);
    return '<!doctype html><html lang="en-NG"><head>' + head(ctx, page) + (hymns ? '<link rel="stylesheet" href="' + ctx.asset('css/hymns.css') + '">' : '') + (gcCode(ctx) && !ctx.preview && !page.noindex ? '<script data-goatcounter="https://' + gcCode(ctx) + '.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>' : '') + '</head><body' + (page.bodyClass ? ' class="' + page.bodyClass + '"' : '') + (ctx.m.settings.hymnsOn ? ' data-hymns="' + ctx.url('/hymns/') + '" data-hymn-lang="' + ctx.m.settings.hymnLanguage + '"' : '') + '>' +
      '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' + G.brand.shieldClipDef() + '</defs></svg>' +
      header(ctx, page) + '<main id="main">' + page.body + '</main>' + footer(ctx, page) +
      (ctx.inlineJs ? '<script>' + ctx.inlineJs + '</script>' : '<script src="' + ctx.asset('js/site.js') + '" defer></script>') + (hymns ? '<script src="' + ctx.asset('js/hymns.js') + '" defer></script>' : '') + (ctx.previewScript || '') + '</body></html>';
  }

  /* National President (day-to-day) and National Coordinator (oversight) */
  function leaderPhoto(ctx, p, shot, variant) {
    return p && p.photo ? img(ctx, p.photo, p.name, shot) : ph(ctx, shot, { variant: variant || 'navy', initials: p && p.name ? U.initials(p.name) : undefined });
  }
  function coordName(c) { return c && c.name ? (c.title ? c.title + ' ' : '') + c.name : 'The National Coordinator'; }
  function homeLeaders(ctx, pres, coord) {
    const F = G.brand.flame();
    const presName = pres && pres.name ? pres.name : 'The National President';
    return '<section class="section"><div class="container"><div class="leader-feature"><div class="person__photo">' + leaderPhoto(ctx, pres, 'president', 'fire') + '</div><div><div class="eyebrow">' + F + 'From the National President</div>' +
      '<p class="quote">' + esc((pres && pres.message) || 'Welcome to GBMSF. Whatever campus you are on, there is a family here for you, and a place for you in the army of the Lord.') + '</p>' +
      '<p style="font-weight:800;color:var(--gb-navy);margin:0">' + esc(presName) + '</p><p class="muted">National President, GBMSF' + (pres && pres.session ? ' · ' + esc(pres.session) + ' session' : '') + '</p>' +
      (coord ? '<a class="oversight" href="' + ctx.url('/leadership/') + '"><span class="oversight__photo">' + (coord.photo ? img(ctx, coord.photo, coord.name, 'coordinator') : '<span class="oversight__ini">' + esc(U.initials(coord.name) || '★') + '</span>') + '</span><span><small>Under the spiritual oversight of</small><b>' + esc(coordName(coord)) + '</b><small>National Coordinator</small></span></a>' : '') +
      '<a class="link-arrow" href="' + ctx.url('/leadership/') + '">Meet our leaders</a></div></div></div></section>';
  }
  /* National Grand Patron: the General Overseer of Grace Bible Mission. Same size of card as the
     National Coordinator and National President, centred above them. Shown only once a name is entered. */
  function grandPatron(ctx, g) {
    if (!g || !g.name) return '';
    return '<article class="role role--patron"><div class="person__photo">' + leaderPhoto(ctx, g, 'patron', 'yellow') + '</div><div class="role__body">' +
      '<span class="role__tag">' + G.brand.flame() + 'National Grand Patron</span><p class="role__office">General Overseer, Grace Bible Mission</p>' +
      '<h2 class="role__name">' + linkedName(ctx, g, 'role__link') + '</h2><p>The father of the whole Grace Bible Mission family, whose prayers, counsel and covering stand over GBMSF in every chapter.</p></div></article>';
  }
  function roleCard(ctx, o) {
    const p = o.p, isC = o.kind === 'coordinator', F = G.brand.flame();
    const name = isC ? (p && p.name ? coordName(p) : 'Name coming soon') : (p && p.name ? p.name : 'Name coming soon');
    const text = isC ? ((p && p.bio && U.truncate(U.stripHtml(ctx.md(p.bio)), 320)) || o.m.coordinatorIntro || 'A pastor of Grace Bible Mission who provides spiritual oversight for GBMSF.') :
      'A student serving the Lord and the fellowship for the ' + esc((p && p.session) || 'current') + ' academic session. The National President leads the National Executive Council and the day-to-day running of GBMSF across every chapter.';
    return '<article class="role role--' + o.kind + '"><div class="person__photo">' + leaderPhoto(ctx, p, isC ? 'coordinator' : 'president', isC ? 'navy' : 'fire') + '</div><div class="role__body">' +
      '<span class="role__tag">' + F + (isC ? 'Spiritual oversight' : 'Day-to-day leadership') + '</span>' +
      '<p class="role__office">' + (isC ? 'National Coordinator' + (p && p.from ? ' · since ' + esc(p.from) : '') : 'National President' + (p && p.session ? ' · ' + esc(p.session) : '')) + '</p>' +
      '<h2 class="role__name">' + (p && p.name && p.path ? '<a class="role__link" href="' + ctx.url(p.path) + '">' + esc(name) + '</a>' : esc(name)) + '</h2><p>' + esc(text) + '</p>' + (p && p.message && isC ? '<p class="quote" style="font-size:1.15rem">"' + esc(p.message) + '"</p>' : '') +
      (isC ? '<a class="link-arrow" href="' + ctx.url('/leadership/coordinators/') + '">Past National Coordinators</a>' : '<a class="link-arrow" href="#executives">Meet the National Cabinet</a>') + '</div></article>';
  }

  G.ui = { gcCode, subnav, nextRow, hymnChips, breakItem, advisers, grandPatron, homeLeaders, roleCard, makeCtx, ph, img, badge, crumbs, pageHero, person, peopleGrouped, serviceItem, nextServiceCard, breakBanner, semesterLine, noDatesText, eventCard, postCard, chapterCard, mapEmbed, wayVideos, gmaps, gdirs, contactList, socialUrl, socialName, head, header, footer, layout };
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
