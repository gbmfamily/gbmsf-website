/* Every page of the site. buildSite(rawContent, options) -> { files: { 'path/index.html': html, ... }, pages: [...] } */
(function (G) {
  'use strict';
  const U = G.util, I = G.icons, B = G.brand, X = G.ui;
  const esc = U.esc;

  const ORG_ID = (ctx) => ctx.abs('/') + '#organization';

  function orgLd(ctx) {
    const m = ctx.m, s = m.settings;
    const sameAs = Object.keys(s.social || {}).filter((k) => s.social[k]).map((k) => X.socialUrl(k, s.social[k]));
    return {
      '@context': 'https://schema.org', '@type': 'Organization', '@id': ORG_ID(ctx), name: s.siteName, alternateName: [s.shortName, 'Grace Bible Mission Students Fellowship', 'GBM Students Fellowship'],
      url: ctx.abs('/'), logo: ctx.abs('/brand/gbmsf-mark.png'), image: ctx.abs('/assets/og/default.png'), description: s.description, slogan: s.motto,
      foundingLocation: 'Nigeria', areaServed: { '@type': 'Country', name: 'Nigeria' },
      email: s.email || undefined, telephone: s.phone || undefined, sameAs: sameAs.length ? sameAs : undefined,
      parentOrganization: { '@type': 'Organization', name: 'Grace Bible Mission', url: (s.parentLinks && s.parentLinks[1] && s.parentLinks[1].url) || undefined, address: { '@type': 'PostalAddress', streetAddress: 'No 1, Grace Bible Mission Street, Oke-Onitii Area', addressLocality: 'Osogbo', addressRegion: 'Osun State', addressCountry: 'NG' } },
      subOrganization: m.chapters.map((c) => ({ '@id': ctx.abs(c.path) + '#chapter' })),
      knowsAbout: ['Christian student fellowship', 'Campus ministry', 'Bible study', 'Discipleship', 'Evangelism']
    };
  }
  function placeLd(ctx, c) {
    const v = c.venue || {};
    return { '@type': 'Place', name: (v.name && !/to be confirmed/i.test(v.name) ? v.name + ', ' : '') + c.name, address: { '@type': 'PostalAddress', streetAddress: v.address || undefined, addressLocality: c.city, addressRegion: c.state, addressCountry: 'NG' }, geo: v.lat ? { '@type': 'GeoCoordinates', latitude: +v.lat, longitude: +v.lng } : undefined, hasMap: X.gmaps(v, c.name) };
  }
  function chapterLd(ctx, c) {
    const k = c.contact || {};
    const sameAs = ['instagram', 'facebook', 'x', 'tiktok', 'youtube'].filter((s) => k[s]).map((s) => X.socialUrl(s, k[s]));
    return {
      '@context': 'https://schema.org', '@type': 'Organization', '@id': ctx.abs(c.path) + '#chapter', name: c.title, alternateName: [c.uniShort !== c.shortName ? 'GBMSF ' + c.uniShort : '', 'GBMSF ' + c.shortName + (c.type === 'cell' ? ' Cell' : ' Chapter'), 'Grace Bible Mission Students\' Fellowship ' + c.shortName, 'Grace Bible Mission ' + c.shortName].concat(c.alsoKnownAs ? c.alsoKnownAs.map((a) => 'GBMSF ' + a) : []).filter((x, i, l) => x && x !== c.title && l.indexOf(x) === i),
      url: ctx.abs(c.path), description: c.intro, parentOrganization: { '@id': ORG_ID(ctx) }, logo: ctx.abs('/brand/chapters/' + c.slug + '.png'),
      location: placeLd(ctx, c), areaServed: { '@type': 'CollegeOrUniversity', name: c.name, address: { '@type': 'PostalAddress', addressLocality: c.city, addressRegion: c.state, addressCountry: 'NG' } },
      telephone: k.phone || undefined, email: k.email || undefined, sameAs: sameAs.length ? sameAs : undefined,
      member: c.currentSession ? c.currentSession.people.slice(0, 6).map((p) => ({ '@type': 'OrganizationRole', roleName: p.office, member: { '@type': 'Person', name: p.name } })) : undefined
    };
  }
  function serviceEventLd(ctx, c, o) {
    return { '@context': 'https://schema.org', '@type': 'Event', name: c.title + ': ' + (o.topic || o.title), startDate: U.isoLagos(o.date, o.time), endDate: o.endTime ? U.isoLagos(o.date, o.endTime) : undefined, eventStatus: 'https://schema.org/' + (o.cancelled ? 'EventCancelled' : 'EventScheduled'), eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', location: o.venue ? { '@type': 'Place', name: o.venue, address: o.address || c.name } : placeLd(ctx, c), organizer: { '@id': ctx.abs(c.path) + '#chapter' }, description: [o.topic ? o.title : '', o.preacher ? 'Minister: ' + o.preacher : '', o.bibleText].filter(Boolean).join('. ') || o.title, isAccessibleForFree: true, url: ctx.abs(c.path + 'services/') };
  }
  function faqLd(faqs) {
    return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
  }
  function chapterFaqs(ctx, c) {
    const v = c.venue || {};
    const where = v.name && !/to be confirmed/i.test(v.name) ? v.name + (v.address ? ', ' + v.address : '') : c.name + ', ' + c.city;
    const meet = (c.meetings || []).filter((x) => x.title).map((x) => x.title + (x.day ? ' on ' + x.day + 's' : '') + (x.time ? ' at ' + U.fmtTimes(x.time, x.endTime) : '')).join('; ');
    const list = [
      { q: 'Is there a Grace Bible Mission fellowship at ' + c.shortName + '?', a: 'Yes. ' + c.title + ' is the ' + c.typeLabel.toLowerCase() + ' of Grace Bible Mission Students\' Fellowship (GBMSF) at ' + c.name + ', ' + c.city + ', ' + c.state + '.' },
      { q: 'Where does GBMSF meet at ' + c.shortName + '?', a: 'We meet at ' + where + '. ' + ((c.wayVideos || []).some((w) => U.videoInfo(w && w.url)) ? 'Watch the video on this page to see the way, or open the map' : 'Open the map on this page for directions') + (c.contact.whatsapp || c.contact.phone ? ', or message us and someone will meet you.' : '.') },
      meet ? { q: 'When does GBMSF ' + c.shortName + ' meet?', a: meet + '.' } : null,
      c.type === 'campus'
        ? { q: 'Is GBMSF ' + c.shortName + ' a church?', a: 'Yes. As a campus fellowship, GBMSF ' + c.shortName + ' is a full church home for students: Sunday worship, mid-week services, Bible study, prayer and discipleship.' }
        : { q: 'Is GBMSF ' + c.shortName + ' a church?', a: 'GBMSF ' + c.shortName + ' is a cell fellowship: a smaller GBMSF family that meets for the Word, prayer and fellowship. Members also belong to an active church or fellowship on campus.' },
      { q: 'Who can attend?', a: 'Everyone is welcome. Membership of GBMSF is open to students who have received Jesus Christ as Lord and Saviour and accept our Articles of Faith.' }
    ].filter(Boolean);
    return list.concat((c.faqs || []).filter((f) => f.q && f.a));
  }

  /* ---------- Many chapters: limits and rotation ----------
     When the list grows, the home page features a few and links to the rest. Chapters ticked
     "Always feature" come first; the others are shuffled once a day at build time (the nightly
     rebuild), and site.js reshuffles them on every visit. Everything stays in the HTML for search. */
  const LIMITS = { homeCards: 6, heroChips: 5, footer: 8, org: 8, contact: 6, search: 9 };
  function daySeed(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seededShuffle(list, seed) {
    const a = list.slice(); let x = seed || 1;
    for (let i = a.length - 1; i > 0; i--) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; const j = x % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /* Returns items in display order with { item, pin, hidden } so the page can mark them up. */
  function rotation(items, n, seed) {
    if (items.length <= n) return items.map((item) => ({ item, pin: false, hidden: false }));
    const pins = items.filter((x) => x.featured), rest = seededShuffle(items.filter((x) => !x.featured), seed);
    return pins.concat(rest).map((item, i) => ({ item, pin: !!item.featured, hidden: i >= n }));
  }
  const rAttrs = (r) => ' data-r' + (r.pin ? ' data-pin' : '') + (r.hidden ? ' hidden' : '');
  /* Places to show as chips: a university with several campuses is one chip, to its campus list. */
  function places(m) { return m.places; }

  function heroChips(ctx, m) {
    const list = places(m), n = LIMITS.heroChips;
    if (list.length <= n + 1) return list.map((p) => '<a class="chip" href="' + ctx.url(p.path) + '">' + esc(p.label) + '</a>').join('');
    return rotation(list, n, daySeed(m.today + 'chips')).map((r) => '<a class="chip"' + rAttrs(r) + ' href="' + ctx.url(r.item.path) + '">' + esc(r.item.label) + '</a>').join('') +
      '<a class="chip chip--more" href="' + ctx.url('/chapters/') + '">+' + (list.length - n) + ' more</a>';
  }
  function homeChapters(ctx, m) {
    const n = LIMITS.homeCards, many = m.chapters.length > n;
    const cards = rotation(m.chapters, n, daySeed(m.today + 'cards')).map((r) => many ? X.chapterCard(ctx, r.item).replace('<a ', '<a' + rAttrs(r) + ' ') : X.chapterCard(ctx, r.item)).join('');
    return '<div class="grid grid-3 snap-m"' + (many ? ' data-rotate="' + n + '"' : '') + '>' + cards + '</div>' +
      (many ? '<div class="more-row"><a class="btn btn--lg" href="' + ctx.url('/chapters/') + '">See all ' + m.chapters.length + ' fellowships ' + I.arrow + '</a></div>' : '');
  }
  function chapterSearch(m) {
    return '<div class="chapter-search"><label class="sr-only" for="chapter-q">Search fellowships</label>' + I.search + '<input id="chapter-q" type="search" placeholder="Search by university, city or state" autocomplete="off" data-search></div>';
  }
  const searchable = (html, c) => html.replace('<a ', '<a data-q="' + esc([c.shortName, c.name, c.university, c.campus, c.city, c.state].concat(c.alsoKnownAs || []).filter(Boolean).join(' ').toLowerCase()) + '" ');

  /* ---------- Hymns of Grace: words come live from hymns.gbmfamily.org in the visitor's browser (site.js); this site keeps hymn numbers only ---------- */
  const HOG = 'https://hymns.gbmfamily.org/';
  function hotdSection(ctx) {
    if (!ctx.m.settings.hymnsOn) return '';
    return '<section class="section section--hotd" data-hotd-section hidden><div class="container"><article class="hotd" data-hotd aria-live="polite"></article></div></section>';
  }
  function hymnsPage(ctx) {
    const lang = ctx.m.settings.hymnLanguage;
    const body = X.pageHero(ctx, { cls: 'hero--hymns', eyebrow: 'Hymns of Grace', title: 'Sing with us', lead: 'Find it fast. Sing it together.' }) +
      '<section class="section section--hymns"><div class="container">' +
      '<div class="hymns" data-hymns-app data-lang="' + lang + '">' +
      '<div class="hymns__bar"><label class="hymns__search">' + I.search + '<span class="sr-only">Find a hymn</span><input type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Number, title or words" data-hymns-q></label>' +
      '<div class="lang-toggle" role="group" aria-label="Language"><button type="button" data-lang-set="en">English</button><button type="button" data-lang-set="yo">Yorùbá</button></div></div>' +
      '<div data-hymns-home><div class="hotd hotd--inline" data-hotd hidden></div><h2 class="hymns__h">Browse</h2><div class="hymn-sections" data-hymns-sections><p class="muted">Loading…</p></div></div>' +
      '<div data-hymns-results hidden><p class="hymns__count" data-hymns-count></p><ol class="hymn-list" data-hymns-list></ol><button type="button" class="btn btn--ghost btn--sm" data-hymns-words hidden>Search inside the words</button></div>' +
      '<article class="hymn-reader" data-hymns-reader hidden></article>' +
      '<div class="hymns__down" data-hymns-down hidden><p>Hymns can\'t load right now.</p><a class="btn btn--sm" href="' + HOG + '" target="_blank" rel="noopener">Open Hymns of Grace</a></div>' +
      '<noscript><p><a class="btn" href="' + HOG + '">Open Hymns of Grace</a></p></noscript>' +
      '</div><p class="hymns__credit">From <a href="' + HOG + '" target="_blank" rel="noopener">Hymns of Grace</a>, the hymn book of Grace Bible Mission.</p></div></section>' +
      X.nextRow(ctx, [['Find your fellowship', '/chapters/'], ['Events', '/events/']]);
    return { path: '/hymns/', title: 'Hymns of Grace: English and Yorùbá hymns', description: 'Sing Hymns of Grace, the Grace Bible Mission hymn book, with GBMSF: search 683 hymns by number, title or words, in English and Yorùbá, with the hymn of the day.', body, nav: 'hymns', crumbs: [{ name: 'Hymns', path: '/hymns/' }] };
  }

  /* ======================= PAGES ======================= */
  function home(ctx) {
    const m = ctx.m, s = m.settings, a = m.about;
    const marquee = m.chapters.map((c) => '<a class="marquee__item" href="' + ctx.url(c.path) + '">' + B.flame() + esc(c.shortName) + ' <span style="font-weight:600;opacity:.6">' + esc(c.type === 'cell' ? 'Cell' : 'Campus') + '</span></a>').join('');
    const coord = m.currentCoordinator;
    const body =
      '<section class="hero"><div class="pattern-marks" style="background-image:var(--marks-white)"></div><div class="container hero__inner"><div class="reveal">' +
      '<div class="eyebrow">' + B.flame() + esc(s.motto) + ' · Hebrews 2:10</div>' +
      '<h1 class="display">Bringing <span class="hl">many sons</span> to glory.</h1>' +
      '<p class="lead">' + esc(s.heroLead || 'The students\' fellowship of Grace Bible Mission: a family on fire for Jesus, right on your campus.') + '</p>' +
      '<div class="btn-row hero__ctas"><a class="btn btn--lg" href="' + ctx.url('/chapters/') + '">Find your fellowship ' + I.arrow + '</a><a class="btn btn--ghost btn--lg" href="' + ctx.url('/beliefs/') + '">What we believe</a></div>' +
      '<div class="hero-chips"' + (places(m).length > LIMITS.heroChips + 1 ? ' data-rotate="' + LIMITS.heroChips + '"' : '') + '><span class="hero-chips__label">' + I.pin + 'Find us at</span>' + heroChips(ctx, m) + '</div></div>' +
      '<div class="hero__visual reveal"><div class="shield-frame">' + X.img(ctx, s.homeHeroPhoto, 'GBMSF students worshipping', 'home-hero', { eager: true }) + '</div><span class="sticker sticker--a">Jesus Army</span><span class="sticker sticker--yellow sticker--b">Welcome home!</span></div></div>' +
      '<div class="hero__flames" style="background-image:var(--flames-white)"></div></section>' +
      '<div class="marquee" aria-label="Our chapters"><div class="marquee__track">' + (m.chapters.length >= 8 ? marquee + marquee : marquee + marquee + marquee + marquee) + '</div></div>' +

      /* 1.52.0: the next programmes come straight after the hero (was below Chapters) */
      (m.upcomingEvents.length ? '<section class="section section--tight section--mist home-next" data-home-next><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Coming up</div><h2>Don\'t miss it</h2></div><a class="link-arrow" href="' + ctx.url('/events/') + '">All events</a></div><div class="grid grid-3 snap-m" data-events>' + m.upcomingEvents.slice(0, 4).map((e, i) => i < 3 ? X.eventCard(ctx, e) : X.eventCard(ctx, e).replace('<a class="card', '<a data-spare hidden class="card')).join('') + '</div></div></section>' : '') +

      '<section class="section"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Our mission</div><h2>Four pillars.<br>One army.</h2><p class="lead">' + esc(a.intro || 'We make disciples of Jesus Christ on campus through four pillars.') + '</p></div></div>' +
      '<div class="grid grid-4 snap-m">' + (a.pillars || []).map((p, i) => '<article class="pillar reveal"><span class="pillar__num">0' + (i + 1) + '</span><h3>' + esc(p.title) + '</h3><p>' + esc(p.text) + '</p></article>').join('') + '</div></div></section>' +

      '<section class="section section--mist"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Chapters</div><h2>Find GBMSF on your campus</h2><p class="lead">Campus fellowships are a full church home on campus. Cell fellowships are smaller families that meet in the week.</p></div><a class="link-arrow" href="' + ctx.url('/chapters/') + '">All chapters</a></div>' +
      homeChapters(ctx, m) + '</div></section>' +

      hotdSection(ctx) +

      '<section class="section section--navy"><div class="pattern-marks" style="background-image:var(--marks-white)"></div><div class="container"><div class="split"><div class="reveal"><div class="eyebrow">' + B.flame('#FFD35D') + 'Our vision</div><h2>"Bringing many sons <span class="hl-y">unto glory.</span>"</h2><p class="lead">' + esc(a.vision && a.vision.verse) + ' <b>(Hebrews 2:10, KJV)</b></p>' +
      '<div class="stats" style="margin-top:2rem"><div class="stat"><b>' + m.chapters.filter((c) => c.type === 'campus').length + '</b><span>Campus fellowships</span></div><div class="stat"><b>' + m.chapters.filter((c) => c.type === 'cell').length + '</b><span>Cell fellowships</span></div><div class="stat"><b>4</b><span>Mission pillars</span></div></div>' +
      '<div class="btn-row" style="margin-top:2rem"><a class="btn btn--yellow" href="' + ctx.url('/about/') + '">Our story</a><a class="btn btn--ghost" href="' + ctx.url('/beliefs/') + '">Articles of Faith</a></div></div>' +
      '<div class="reveal" style="border-radius:28px;overflow:hidden;aspect-ratio:16/10;box-shadow:var(--shadow-lg)">' + X.img(ctx, s.homeStoryPhoto, 'GBMSF members at a national programme', 'home-story', { variant: 'fire' }) + '</div></div></div></section>' +

      X.homeLeaders(ctx, m.nationalPresident, coord) +

      (m.featuredResources.length ? '<section class="section"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Resources</div><h2>Grow in the Word</h2></div><a class="link-arrow" href="' + ctx.url('/resources/') + '">All resources</a></div><div class="grid grid-3 snap-m">' + m.featuredResources.slice(0, 3).map((r) => resourceCard(ctx, r)).join('') + '</div></div></section>' : '') +
      (m.posts.length ? '<section class="section section--mist"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'From the blog</div><h2>Stories, teachings &amp; news</h2></div><a class="link-arrow" href="' + ctx.url('/blog/') + '">All posts</a></div><div class="grid grid-3 snap-m">' + m.posts.slice(0, 3).map((p) => X.postCard(ctx, p)).join('') + '</div></div></section>' : '') +

      '<section class="section"><div class="container"><div class="cta-band"><div><h2>New on campus?</h2><p>Come as you are. There is a seat for you this week, and a family that will walk with you to graduation.</p></div><div class="btn-row"><a class="btn btn--white btn--lg" href="' + ctx.url('/chapters/') + '">Find your fellowship</a></div></div></div></section>';
    const ld = [orgLd(ctx), { '@context': 'https://schema.org', '@type': 'WebSite', '@id': ctx.abs('/') + '#website', url: ctx.abs('/'), name: s.shortName, alternateName: [s.siteName, 'Grace Bible Mission Students Fellowship'], publisher: { '@id': ORG_ID(ctx) }, inLanguage: 'en-NG' }];
    return { path: '/', fullTitle: s.shortName + ': ' + s.siteName, description: s.description, body, jsonld: ld, nav: 'home', ogKey: 'default' };
  }

  function about(ctx) {
    const m = ctx.m, a = m.about, s = m.settings;
    const body = X.pageHero(ctx, { crumbs: [{ name: 'About', path: '/about/' }], eyebrow: 'About GBMSF', title: 'A family of students on <span class="hl">fire</span> for Jesus.', lead: esc(a.intro) }) +
      X.subnav(ctx, [{ label: 'Vision', hash: '#vision' }, { label: 'Pillars', hash: '#pillars' }, { label: 'Structure', hash: '#structure' }, { label: 'Members', hash: '#membership' }, { label: 'Family', hash: '#family' }], '', 'On this page') +
      '<section class="section" id="vision"><div class="container"><div class="split"><div><div class="eyebrow">' + B.flame() + 'Vision</div><h2>"' + esc(a.vision.text) + '"</h2><p class="lead">' + esc(a.vision.reference) + '</p><p>' + esc(a.vision.verse) + '</p></div>' +
      '<div><div class="eyebrow">' + B.flame() + 'Motto</div><h2>Jesus Army</h2><p class="lead">' + esc(a.mottoText) + '</p></div></div></div></section>' +
      '<section class="section section--mist" id="pillars"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Mission</div><h2>Our four pillars</h2></div></div><div class="grid grid-4 snap-m">' + a.pillars.map((p, i) => '<article class="pillar"><span class="pillar__num">0' + (i + 1) + '</span><h3>' + esc(p.title) + '</h3><p>' + esc(p.text) + '</p></article>').join('') + '</div>' +
      '<details class="purposes"><summary>What we are committed to</summary><ol class="prose" style="max-width:820px">' + a.purposes.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ol></details></div></section>' +
      '<section class="section" id="structure"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'How we are organised</div><h2>One fellowship, many campuses</h2></div></div>' +
      '<div class="grid grid-3 snap-m"><article class="card"><div class="card__body"><span class="badge badge--red">National</span><h3>National Level</h3><p>' + esc(a.structure.national) + '</p></div></article><article class="card"><div class="card__body"><span class="badge badge--campus">Campus Fellowship</span><h3>Campus Fellowships</h3><p>' + esc(a.structure.campus) + '</p></div></article><article class="card"><div class="card__body"><span class="badge badge--cell">Cell Fellowship</span><h3>Cell Fellowships</h3><p>' + esc(a.structure.cell) + '</p></div></article></div>' +
      '<div class="org" style="margin-top:3rem">' + (m.grandPatron ? '<div class="org__node org__node--patron">National Grand Patron<small>General Overseer, Grace Bible Mission</small></div><div class="org__line org__line--dash"></div>' : '') + '<div class="org__node org__node--navy">National Coordinator<small>Spiritual oversight · pastor of Grace Bible Mission</small></div><div class="org__line org__line--dash"></div><div class="org__node org__node--red">National President<small>Leads the fellowship day to day</small></div><div class="org__line"></div><div class="org__node">National Executive Council<small>President &amp; National Cabinet</small></div><div class="org__line"></div><div class="org__row">' + m.chapters.slice(0, m.chapters.length > LIMITS.org ? LIMITS.org - 1 : LIMITS.org).map((c) => '<a class="org__node" style="text-decoration:none" href="' + ctx.url(c.path) + '">' + esc(c.shortName) + '<small>' + esc(c.typeLabel) + '</small></a>').join('') + (m.chapters.length > LIMITS.org ? '<a class="org__node org__node--more" style="text-decoration:none" href="' + ctx.url('/chapters/') + '">+' + (m.chapters.length - LIMITS.org + 1) + ' more<small>See all chapters</small></a>' : '') + '</div></div></div></section>' +
      '<section class="section section--mist" id="membership"><div class="container"><div class="split"><div><div class="eyebrow">' + B.flame() + 'Membership</div><h2>Who can be a member?</h2><p class="lead">' + esc(a.membershipNote) + '</p></div><div><ul class="schedule">' + a.membership.map((x, i) => '<li class="service"><div class="service__date" style="background:var(--gb-red)"><b>' + (i + 1) + '</b></div><div><p style="color:var(--gb-ink);font-size:1rem">' + esc(x) + '</p></div></li>').join('') + '</ul></div></div></div></section>' +
      '<section class="section" id="family"><div class="container"><div class="split"><div><div class="eyebrow">' + B.flame() + 'What happens in GBMSF</div><h2>More than a Sunday service</h2><div class="chips" style="margin-top:1.2rem">' + a.activities.map((x) => '<span class="chip">' + esc(x) + '</span>').join('') + '</div></div>' +
      '<div><div class="eyebrow">' + B.flame() + 'Our family</div><h2>Part of Grace Bible Mission</h2><p class="lead">' + esc(a.affiliation) + '</p><p>' + esc(a.alumni) + '</p><div class="btn-row">' + (s.familyLinks || []).filter((l) => l.url).map((l) => '<a class="btn btn--navy btn--sm" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + ' ' + I.external + '</a>').join('') + '</div></div></div></div></section>' +
      X.nextRow(ctx, [['Find your fellowship', '/chapters/'], ['What we believe', '/beliefs/'], ['Leadership', '/leadership/']]);
    return { path: '/about/', title: 'About us', description: 'About Grace Bible Mission Students\' Fellowship (GBMSF): our vision (Hebrews 2:10), our four mission pillars, the Jesus Army motto, how we are organised, and who can be a member.', body, nav: 'about', crumbs: [{ name: 'About', path: '/about/' }], jsonld: [{ '@context': 'https://schema.org', '@type': 'AboutPage', url: ctx.abs('/about/'), about: { '@id': ORG_ID(ctx) } }] };
  }

  function beliefs(ctx) {
    const a = ctx.m.about;
    const body = X.pageHero(ctx, { crumbs: [{ name: 'What we believe', path: '/beliefs/' }], eyebrow: 'Articles of Faith', title: 'What we <span class="hl">believe</span>', lead: 'GBMSF stands on the Bible. These are the Articles of Faith every member accepts, as set out in our constitution.' }) +
      '<section class="section"><div class="container container--narrow"><div class="accordion">' + a.beliefs.map((b, i) => '<details' + (i === 0 ? ' open' : '') + ' id="' + U.slugify(b.title) + '"><summary><span class="n">' + (i + 1) + '</span>' + esc(b.title) + '</summary><div class="acc-body"><p>' + esc(b.text) + '</p><p class="refs">' + I.book.replace('<svg', '<svg width="15" height="15" style="display:inline;vertical-align:-2px;margin-right:6px"') + esc(b.refs) + '</p></div></details>').join('') + '</div>' +
      '<div class="notice" style="margin-top:2rem">Have a question about what we believe? <a href="' + ctx.url('/contact/') + '">Talk to us</a>: our leaders will gladly sit with you and open the Bible together.</div></div></section>' +
      X.nextRow(ctx, [['Find your fellowship', '/chapters/'], ['About us', '/about/']]);
    return { path: '/beliefs/', title: 'What we believe: Articles of Faith', description: 'The Articles of Faith of Grace Bible Mission Students\' Fellowship: the Scripture, God, Jesus Christ, the Holy Spirit, salvation, baptism, the Lord\'s Supper, evangelism and discipleship.', body, nav: 'beliefs', crumbs: [{ name: 'What we believe', path: '/beliefs/' }],
      jsonld: [{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'What GBMSF believes', url: ctx.abs('/beliefs/'), about: { '@id': ORG_ID(ctx) }, hasPart: a.beliefs.map((b) => ({ '@type': 'WebPageElement', name: b.title, text: b.text })) }] };
  }

  function chaptersPage(ctx) {
    const m = ctx.m;
    const pins = m.chapters.filter((c) => c.venue && c.venue.lat).map((c) => ({ n: c.shortName, t: c.type, lat: +c.venue.lat, lng: +c.venue.lng, u: ctx.url(c.path) }));
    const body = X.pageHero(ctx, { crumbs: [{ name: 'Chapters', path: '/chapters/' }], eyebrow: 'Chapters', title: 'Find GBMSF <span class="hl">near you</span>', lead: 'GBMSF has ' + m.chapters.filter((c) => c.type === 'campus').length + ' campus fellowships and ' + m.chapters.filter((c) => c.type === 'cell').length + ' cell fellowships in South-West Nigeria. Pick your campus to see where and when we meet.' }) +
      '<section class="section"><div class="container">' + (m.chapters.length > LIMITS.search ? chapterSearch(m) : '') + '<h2 data-group>Campus fellowships</h2><p class="lead" style="max-width:65ch">A full church home on campus: Sunday service, mid-week service, Bible study, prayer and discipleship.</p><div class="grid grid-3" style="margin-bottom:3.5rem" data-search-list>' + m.chapters.filter((c) => c.type === 'campus').map((c) => searchable(X.chapterCard(ctx, c), c)).join('') + '</div>' +
      '<h2 data-group>Cell fellowships</h2><p class="lead" style="max-width:65ch">A smaller GBMSF family that meets in the week for the Word, prayer and fellowship. Members also attend a local church or campus fellowship.</p><div class="grid grid-3" data-search-list>' + m.chapters.filter((c) => c.type === 'cell').map((c) => searchable(X.chapterCard(ctx, c), c)).join('') + '</div><div class="empty" data-search-none hidden>No fellowship matches that yet. Try the state or city, or <a href="' + ctx.url('/contact/') + '">ask us</a>.</div></div></section>' +
      '<section class="section section--mist"><div class="container"><div class="cta-band" style="background:var(--grad-blue)"><div><h2>Your campus isn\'t listed?</h2><p style="color:#DCE8FF">GBMSF is open to students in any recognised university, polytechnic or college. Talk to us about connecting with a fellowship or starting a cell on your campus.</p></div><a class="btn btn--yellow btn--lg" href="' + ctx.url('/contact/') + '">Get in touch</a></div></div></section>';
    return { path: '/chapters/', title: 'Chapters: campus and cell fellowships', description: 'Find a GBMSF fellowship on your campus: UNILESA, LAUTECH Ogbomoso and UNIOSUN Osogbo campus fellowships, and FUTA Akure and OAU Ile-Ife cell fellowships.', body, nav: 'chapters', crumbs: [{ name: 'Chapters', path: '/chapters/' }], data: pins,
      jsonld: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'GBMSF chapters', itemListElement: m.chapters.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: ctx.abs(c.path), name: c.title })) }] };
  }

  /* Home · Calendar · Team · Blog under every chapter page. Team and Blog show once they have something in them. */
  function chapterTabs(ctx, c, active) {
    const team = c.sessions.some((s) => s.people && s.people.length);
    const blog = ctx.m.posts.some((p) => p.chapter === c.slug);
    return X.subnav(ctx, [{ key: 'home', label: c.shortName, path: c.path }, { key: 'calendar', label: 'Calendar', path: c.path + 'services/' },
      team && { key: 'team', label: 'Team', path: c.path + 'executives/' }, blog && { key: 'blog', label: 'Blog', path: c.path + 'blog/' },
      active === 'home' && { key: 'visit', label: 'Visit', hash: '#visit' }], active, c.title);
  }
  function chapterPage(ctx, c) {
    const m = ctx.m, v = c.venue || {};
    const cur = c.currentSession;
    const posts = m.posts.filter((p) => p.chapter === c.slug);
    const events = m.upcomingEvents.filter((e) => e.chapter === c.slug || e.chapter === 'national' || !e.chapter).slice(0, 3);
    const faqs = chapterFaqs(ctx, c);
    const leaders = cur ? (cur.persons || cur.people).slice(0, 4) : [];
    const meetings = (c.meetings || []).filter((x) => x.title);
    const live = c.upcoming.filter((o) => !o.cancelled);
    const scheduleBlock = '<div data-schedule>' + X.breakBanner(ctx, c) +
      (live.length ? live.slice(0, 8).map((o, i) => X.nextServiceCard(ctx, c, o, i > 0)).join('') : '<div class="empty">' + X.noDatesText(c) + '</div>') +
      (c.upcoming.length > 1 ? '<h3 style="margin-top:2rem;font-size:1.2rem">Coming up</h3><ul class="schedule" data-upcoming data-limit="3">' + c.upcoming.slice(0, 14).map((o) => X.serviceItem(ctx, o)).join('') + '</ul>' : '') +
      '<p style="margin-top:1rem"><a class="link-arrow" href="' + ctx.url(c.path + 'services/') + '">Full calendar</a></p>' +
      (meetings[0] ? '<p class="muted" style="margin:.6rem 0 0;font-size:.92rem">First time? Message us and someone will meet you and bring you in.</p>' : '') + '</div>';
    const body =
      '<section class="hero hero--chapter' + (c.type === 'campus' ? ' hero--blue' : '') + '"><div class="pattern-marks" style="background-image:var(--marks-white)"></div><div class="container hero__inner"><div>' + X.crumbs(ctx, c.crumbs.slice()) +
      '<div class="eyebrow">' + B.flame(c.type === 'campus' ? '#FFD35D' : '#F60700') + esc(c.typeLabel) + ' · ' + esc(c.city) + '</div><h1>' + esc(c.title) + '</h1><p class="lead">' + esc(c.tagline || '') + '</p>' +
      '<div class="hero-meta"><span>' + I.pin + esc(c.name) + '</span>' + (meetings[0] && meetings[0].day ? '<span>' + I.clock + esc(meetings[0].day) + 's' + (meetings[0].time ? ' · ' + U.fmtTime(meetings[0].time) : '') + '</span>' : '') + '</div>' +
      '<div class="btn-row" style="margin-top:1.6rem"><a class="btn btn--' + (c.type === 'campus' ? 'yellow' : '') + ' btn--lg" href="#visit">Plan your visit</a>' + (c.contact.whatsapp ? '<a class="btn btn--ghost btn--lg" href="' + U.waHref(c.contact.whatsapp, 'Hello GBMSF ' + c.shortName + '! I found you on the website.') + '" target="_blank" rel="noopener">' + I.whatsapp + 'WhatsApp us</a>' : '') + '</div></div>' +
      '<div class="hero__visual"><div class="shield-frame">' + X.img(ctx, c.heroPhoto, c.title + ' fellowship', 'chapter-hero', { eager: true, variant: c.type === 'campus' ? 'navy' : '' }) + '</div><span class="sticker sticker--a' + (c.type === 'campus' ? ' sticker--yellow' : '') + '">' + esc(c.shortName) + '</span></div></div><div class="hero__flames" style="background-image:var(--flames-white)"></div></section>' + chapterTabs(ctx, c, 'home') +

      '<section class="section"><div class="container"><div class="split" style="align-items:start"><div><div class="eyebrow">' + B.flame() + 'Welcome</div><h2>Welcome to GBMSF ' + esc(c.shortName) + '</h2><p class="lead">' + esc(c.intro) + '</p>' + (c.about ? '<div class="prose">' + ctx.md(c.about) + '</div>' : '') +
      (meetings.length ? '<h3 style="margin-top:2rem">Weekly meetings</h3><div class="weekly">' + meetings.map((x) => weeklyRow(ctx, c, x)).join('') + '</div>' : '') + (chapterCal(ctx, c) ? calLink(ctx, c.path + 'calendar.ics', 'feed', '', 'Follow ' + esc(c.shortName) + ' on your calendar') : '') + '</div>' +
      '<div><div class="eyebrow">' + B.flame() + 'What\'s next</div>' + scheduleBlock + '</div></div></div></section>' +

      '<section class="section section--mist" id="visit"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Plan your visit</div><h2>Where to find us</h2></div></div>' + X.wayVideos(ctx, c) + '<div class="split" style="align-items:start"><div>' + X.mapEmbed(ctx, c) +
      '<div class="btn-row" style="margin-top:1rem"><a class="btn btn--blue btn--sm" href="' + esc(X.gdirs(v, c.name)) + '" target="_blank" rel="noopener">' + I.directions + 'Get directions</a><a class="btn btn--ghost btn--sm" href="' + esc(X.gmaps(v, c.name)) + '" target="_blank" rel="noopener">Open in Google Maps</a></div></div>' +
      '<div class="stack"><dl class="kv"><dt>Venue</dt><dd>' + esc(v.name || 'To be confirmed') + '</dd><dt>Address</dt><dd>' + esc(v.address || c.name + ', ' + c.city) + '</dd>' + (v.directions ? '<dt>Directions</dt><dd>' + esc(v.directions) + '</dd>' : '') + '</dl>' +
      (v.approximate ? '<p class="notice" style="font-size:.9rem">The pin shows the campus. Message us and we will guide you to the exact venue.</p>' : '') +
      '<div style="border-radius:22px;overflow:hidden;aspect-ratio:4/3">' + X.img(ctx, v.photo, 'Entrance of the ' + c.title + ' venue', 'chapter-venue', { variant: 'yellow' }) + '</div>' +
      '<h3 style="margin-top:1rem">Contact ' + esc(c.title) + '</h3>' + (X.contactList(ctx, c.contact, 'GBMSF ' + c.shortName) || '<p class="muted">Contact details coming soon. You can also reach the <a href="' + ctx.url('/contact/') + '">national team</a>.</p>') + '</div></div></div></section>' +

      (leaders.length || X.advisers(ctx, c) ? '<section class="section"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Leadership' + (cur ? ' · ' + esc(cur.session) + ' Academic Session' : '') + '</div><h2>Meet the team</h2>' + (cur && cur.theme ? '<p class="lead">Theme: ' + esc(cur.theme) + '</p>' : '') + '</div><a class="btn btn--navy btn--sm" href="' + ctx.url(c.path + 'executives/') + '">View all executives</a></div>' +
      (leaders.length ? '<div class="people">' + leaders.map((p) => X.person(ctx, p)).join('') + '</div>' : '') + X.advisers(ctx, c) + '</div></section>' : '') +

      (events.length ? '<section class="section section--mist"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Events</div><h2>Coming up</h2></div><a class="link-arrow" href="' + ctx.url('/events/') + '">All events</a></div><div class="grid grid-3">' + events.map((e) => X.eventCard(ctx, e)).join('') + '</div></div></section>' : '') +

      (ctx.m.resources.some((r) => r.chapter === c.slug) ? '<section class="section"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Resources</div><h2>Study with ' + esc(c.shortName) + '</h2></div><a class="link-arrow" href="' + ctx.url('/resources/') + '">All resources</a></div><div class="grid grid-3 snap-m">' + ctx.m.resources.filter((r) => r.chapter === c.slug).slice(0, 6).map((r) => resourceCard(ctx, r)).join('') + '</div></div></section>' : '') +
      (posts.length ? '<section class="section"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Blog</div><h2>From GBMSF ' + esc(c.shortName) + '</h2></div><a class="link-arrow" href="' + ctx.url(c.path + 'blog/') + '">All ' + esc(c.shortName) + ' posts</a></div>' +
      '<div class="grid grid-3 snap-m">' + posts.slice(0, 3).map((p) => X.postCard(ctx, p)).join('') + '</div></div></section>' : '') +

      '<section class="section section--mist"><div class="container container--narrow"><div class="eyebrow">' + B.flame() + 'Questions</div><h2>Good to know</h2><div class="faq">' + faqs.map((f) => '<details><summary>' + esc(f.q) + '</summary><p>' + esc(f.a) + '</p></details>').join('') + '</div></div></section>';
    const ld = [chapterLd(ctx, c), faqLd(faqs)].concat(c.upcoming.filter((o) => o.kind === 'weekly').slice(0, 3).map((o) => serviceEventLd(ctx, c, o)));
    const tShort = c.title, inCity = c.campus && c.city && c.campus.toLowerCase() === String(c.city).toLowerCase();
    const fTitle = tShort + ': Christian fellowship' + (inCity ? '' : ', ' + c.city);
    return { path: c.path, title: c.title + ': ' + (c.type === 'campus' ? 'Christian fellowship & church' : 'Christian cell fellowship') + ' at ' + (c.university || c.shortName) + (inCity ? ', ' + c.campus : ', ' + c.city),
      fullTitle: fTitle.length <= 60 ? fTitle : tShort + ': Christian fellowship',
      description: c.title + ' is the Grace Bible Mission Students\' Fellowship ' + c.typeLabel.toLowerCase() + ' at ' + c.name + ', ' + c.city + '. ' + (c.type === 'campus' ? 'Sunday service, Bible study, prayer and a church family on campus.' : 'Weekly fellowship, the Word and prayer.') + ' Find our venue, service times and leaders.',
      body, nav: 'chapters', crumbs: c.crumbs.slice(), jsonld: ld, ogKey: 'chapter-' + c.slug, image: c.heroPhoto || '' };
  }

  function chapterServices(ctx, c) {
    const bySession = {};
    c.past.forEach((o) => { const k = academicSession(o.date); (bySession[k] = bySession[k] || []).push(o); });
    const today = ctx.m.today;
    const rows = c.upcoming.map((o) => ({ d: o.date, html: X.serviceItem(ctx, o) }))
      .concat((c.periods || []).filter((p) => (!p.to || p.to >= today) && (!p.from || p.from <= c.horizon)).map((p) => ({ d: p.from && p.from > today ? p.from : today, html: X.breakItem(ctx, p) })))
      .sort((a, b) => a.d.localeCompare(b.d));
    const months = []; rows.forEach((r) => { const k = r.d.slice(0, 7); let g = months.find((x) => x.k === k); if (!g) months.push(g = { k, rows: [] }); g.rows.push(r.html); });
    const crumbs = [...c.crumbs, { name: 'Calendar', path: c.path + 'services/' }];
    const body = X.pageHero(ctx, { blue: true, crumbs, eyebrow: c.title, title: 'Calendar', lead: 'Every programme, national ones included.' }) + chapterTabs(ctx, c, 'calendar') +
      '<section class="section"><div class="container container--narrow">' + X.breakBanner(ctx, c) + X.semesterLine(ctx, c) +
      '<div class="events-head"><h2>Coming up</h2>' + (chapterCal(ctx, c) ? calLink(ctx, c.path + 'calendar.ics', 'feed', '', 'Follow on your calendar') : '') + '</div>' +
      (months.length ? '<div data-cal-weeks="2">' + months.map((g) => '<div class="cal-month" data-month><h3>' + U.MONTHS[+g.k.slice(5) - 1] + ' ' + g.k.slice(0, 4) + '</h3><ul class="schedule" data-upcoming>' + g.rows.join('') + '</ul></div>').join('') + '<p class="cal-more" hidden><button type="button" class="btn btn--ghost" data-cal-more>Show more</button></p></div>' : '<div class="empty">' + X.noDatesText(c) + '</div>') +
      (Object.keys(bySession).length ? '<h2 style="margin-top:3rem">Past services</h2>' + Object.keys(bySession).sort().reverse().map((k) => '<div class="session-group"><h3>' + esc(k) + ' Academic Session</h3><ul class="schedule">' + bySession[k].map((o) => X.serviceItem(ctx, o, true)).join('') + '</ul></div>').join('') : '') + '</div></section>' +
      X.nextRow(ctx, [['Plan your visit', c.path + '#visit'], ['All events', '/events/']]);
    return { path: c.path + 'services/', title: c.title + ' calendar', description: 'Programmes, Sunday service topics and ministers at ' + c.title + ', ' + c.name + ', plus past services by academic session.', body, nav: 'chapters', crumbs, ogKey: 'chapter-' + c.slug };
  }
  function academicSession(date) { // Nigerian academic sessions roughly run from September/October
    const d = U.parseDate(date); if (!d) return 'Undated';
    const y = d.getUTCFullYear(), mo = d.getUTCMonth();
    return mo >= 8 ? y + '/' + (y + 1) : (y - 1) + '/' + y;
  }

  function sessionsNav(ctx, base, sessions, active) {
    return '<div class="session-links">' + sessions.map((s) => '<a class="chip' + (active && s.slug === active.slug ? ' is-active' : '') + '" href="' + ctx.url(base + s.slug + '/') + '">' + esc(s.session) + (s.current ? ' · current' : '') + '</a>').join('') + '</div>';
  }
  function chapterExecs(ctx, c) {
    const out = [];
    const crumbsBase = [...c.crumbs, { name: 'Executives', path: c.path + 'executives/' }];
    c.sessions.forEach((s) => {
      const isCur = s === c.currentSession;
      const body = X.pageHero(ctx, { crumbs: crumbsBase.concat(isCur ? [] : [{ name: s.session, path: c.path + 'executives/' + s.slug + '/' }]), eyebrow: c.title + ' · ' + s.session + ' Academic Session', title: (isCur ? 'Our executives' : s.session + ' executives'), lead: (s.theme ? 'Theme: ' + esc(s.theme) + '. ' : '') + (isCur ? 'The ' + (c.type === 'cell' ? 'Cell Leadership Team' : 'Chapter Executive Council') + ' serving GBMSF ' + esc(c.shortName) + ' this academic session.' : 'The team that served GBMSF ' + esc(c.shortName) + ' in the ' + esc(s.session) + ' academic session.') }) + chapterTabs(ctx, c, 'team') +
        '<section class="section"><div class="container">' + (s.groupPhoto ? '<div style="border-radius:28px;overflow:hidden;margin-bottom:2.5rem;aspect-ratio:16/9">' + X.img(ctx, s.groupPhoto, c.title + ' executives ' + s.session, 'exec-group') + '</div>' : '') + X.peopleGrouped(ctx, s) + (isCur ? X.advisers(ctx, c) : '') +
        '<h2 class="sessions-title">Executives by academic session</h2>' + sessionsNav(ctx, c.path + 'executives/', c.sessions, s) + '</div></section>';
      const page = { title: c.title + ' executives, ' + s.session + ' academic session', description: 'The ' + s.session + ' executives of ' + c.title + ' (Grace Bible Mission Students\' Fellowship, ' + c.name + ').', body, nav: 'chapters', ogKey: 'chapter-' + c.slug,
        jsonld: s.people.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', name: c.title + ' executives ' + s.session, itemListElement: (s.persons || s.people).map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Person', name: p.name, url: p.path ? ctx.abs(p.path) : undefined, jobTitle: p.office, memberOf: { '@id': ctx.abs(c.path) + '#chapter' } } })) }] : [] };
      out.push(Object.assign({}, page, { path: c.path + 'executives/' + s.slug + '/', crumbs: crumbsBase.concat([{ name: s.session, path: c.path + 'executives/' + s.slug + '/' }]), canonical: isCur ? c.path + 'executives/' : undefined, skipSitemap: isCur }));
      if (isCur) out.push(Object.assign({}, page, { path: c.path + 'executives/', crumbs: crumbsBase }));
    });
    if (!c.sessions.length) out.push({ path: c.path + 'executives/', title: c.title + ' executives', body: X.pageHero(ctx, { title: 'Executives', crumbs: crumbsBase }) + chapterTabs(ctx, c, 'team') + '<section class="section"><div class="container"><div class="empty">Coming soon.</div></div></section>', crumbs: crumbsBase, nav: 'chapters' });
    return out;
  }

  function leadership(ctx) {
    const m = ctx.m, coord = m.currentCoordinator, cur = m.nationalCurrent;
    const chapters = m.chapterBySlug;
    const pres = m.nationalPresident;
    const word = cur && cur.teamMessage ? String(cur.teamMessage).trim() : '';
    const intro = word ? '<blockquote class="team-word"><p>' + esc(word) + '</p><cite>The ' + esc(cur.session) + ' National Executive Council</cite></blockquote>' : '';
    const presPhoto = pres && pres.photo ? X.img(ctx, pres.photo, pres.name + ', National President', 'president', { eager: true }) : X.ph(ctx, 'president', { variant: 'fire', initials: pres && pres.name ? U.initials(pres.name) : undefined });
    const aside = pres && pres.name ? '<div class="hero__visual leader-visual"><div class="shield-frame">' + presPhoto + '</div><div class="leader-tag"><b>' + esc(pres.name) + '</b><span>National President · ' + esc(pres.session || (cur && cur.session) || '') + '</span></div></div>' : '';
    const body = X.pageHero(ctx, { cls: aside ? 'hero--split' : '', crumbs: [{ name: 'Leadership', path: '/leadership/' }], eyebrow: 'Leadership' + (cur ? ' · ' + cur.session : ''), title: 'Servant leaders, <span class="hl">raising leaders</span>',
      lead: word ? '' : 'GBMSF is led by students. The National President and the National Executive Council run the fellowship day to day, under the spiritual oversight of the National Coordinator, a pastor of Grace Bible Mission.',
      actions: intro + '<div class="btn-row" style="margin-top:1.6rem"><a class="btn" href="#executives">Meet the National Cabinet</a><a class="btn btn--ghost" href="#oversight">Spiritual oversight</a></div>', aside }) +
      '<section class="section section--mist" id="executives"><div class="container"><div class="section-head section-head--center"><div><div class="eyebrow">' + B.flame() + (cur ? esc(cur.session) + ' Academic Session' : 'National Executives') + '</div><h2>National executives</h2>' + (cur && (cur.theme || cur.note) ? '<p class="lead">' + esc([cur.theme ? 'Theme: ' + cur.theme : '', cur.note].filter(Boolean).join(' · ')) + '</p>' : '') + '</div></div>' +
      (cur ? (cur.groupPhoto ? '<div style="border-radius:28px;overflow:hidden;margin-bottom:2.5rem;aspect-ratio:16/9">' + X.img(ctx, cur.groupPhoto, 'National executives ' + cur.session, 'exec-group') + '</div>' : '') + X.peopleGrouped(ctx, cur, { chapters, unis: m.unis }) : '') +
      (m.national.length ? '<h2 class="sessions-title">National executives by academic session</h2>' + sessionsNav(ctx, '/leadership/', m.national, cur) : '') + '</div></section>' +
      '<section class="section"><div class="container"><div class="section-head section-head--center"><div><div class="eyebrow">' + B.flame() + 'Chapters</div><h2>Chapter leadership</h2><p class="lead">Each campus and cell fellowship has its own executive team, chosen every academic session.</p></div></div><div class="grid grid-3 grid-c snap-m">' +
      m.chapters.map((c) => '<a class="card card--link" href="' + ctx.url(c.path + 'executives/') + '"><div class="card__body">' + X.badge(c) + '<h3>' + esc(c.title) + '</h3><p>' + (c.currentSession ? esc(c.currentSession.session) + ' executives' : 'Executives') + '</p><span class="link-arrow">View team</span></div></a>').join('') + '</div></div></section>' +
      '<section class="section section--mist" id="oversight"><div class="container"><div class="section-head section-head--center"><div><div class="eyebrow">' + B.flame() + 'Spiritual oversight</div><h2>Covered in prayer and counsel</h2><p class="lead">GBMSF serves under the spiritual oversight of Grace Bible Mission.</p></div></div>' +
      (m.grandPatron ? '<div class="grid grid-2 roles">' + X.roleCard(ctx, { kind: 'coordinator', p: coord, m }) + X.grandPatron(ctx, m.grandPatron) + '</div>' : '<div class="roles-top">' + X.roleCard(ctx, { kind: 'coordinator', p: coord, m }) + '</div>') + '</div></section>';
    return { path: '/leadership/', title: 'Leadership: National Coordinator, National President & executives', description: 'Meet the leaders of Grace Bible Mission Students\' Fellowship: the National Coordinator, the National President, the National Cabinet and national executives, and each chapter\'s executive team.', body, nav: 'leadership', crumbs: [{ name: 'Leadership', path: '/leadership/' }],
      jsonld: [coord && coord.name ? { '@context': 'https://schema.org', '@type': 'Person', name: coord.name, honorificPrefix: coord.title || undefined, jobTitle: 'National Coordinator', worksFor: { '@id': ORG_ID(ctx) } } : null,
        pres && pres.name ? { '@context': 'https://schema.org', '@type': 'Person', name: pres.name, jobTitle: 'National President (' + pres.session + ')', memberOf: { '@id': ORG_ID(ctx) } } : null].filter(Boolean) };
  }
  function nationalSessions(ctx) {
    const m = ctx.m;
    return m.national.map((s) => {
      const crumbs = [{ name: 'Leadership', path: '/leadership/' }, { name: s.session, path: '/leadership/' + s.slug + '/' }];
      const body = X.pageHero(ctx, { crumbs, eyebrow: s.session + ' Academic Session', title: 'National executives ' + esc(s.session), lead: [s.theme ? 'Theme: ' + esc(s.theme) : '', esc(s.note || '')].filter(Boolean).join('. ') }) +
        '<section class="section"><div class="container">' + (s.groupPhoto ? '<div style="border-radius:28px;overflow:hidden;margin-bottom:2.5rem;aspect-ratio:16/9">' + X.img(ctx, s.groupPhoto, 'National executives ' + s.session, 'exec-group') + '</div>' : '') + X.peopleGrouped(ctx, s, { chapters: m.chapterBySlug, unis: m.unis }) +
        '<h2 class="sessions-title">Other sessions</h2>' + sessionsNav(ctx, '/leadership/', m.national, s) + '</div></section>';
      return { path: '/leadership/' + s.slug + '/', title: 'GBMSF national executives ' + s.session, description: 'The national executives of Grace Bible Mission Students\' Fellowship for the ' + s.session + ' academic session.', body, nav: 'leadership', crumbs };
    });
  }
  /* National Coordinators: a list page (current one up front, then the line of those who served before)
     and a profile page for each. Short words only: no explanations of how the role is given. */
  /* ---------- One page per person (1.35.0): photo, main role, and every role they have served in ---------- */
  const linkName = (u) => { const h = String(u || '').replace(/^https?:\/\/(www\.)?/i, '').split('/')[0].toLowerCase(); return ({ 'instagram.com': 'Instagram', 'linkedin.com': 'LinkedIn', 'x.com': 'X', 'twitter.com': 'X', 'facebook.com': 'Facebook', 'tiktok.com': 'TikTok', 'youtube.com': 'YouTube' })[h] || 'Website'; };
  /* "Served as": every role on record, newest first. Used on people pages and National Coordinator pages. */
  function servedList(ctx, roles) {
    const pics = roles.map((r) => r.photo).filter((v, i, a) => v && a.indexOf(v) === i).length > 1; // pictures from different years: show each role's own
    const where = (r) => (r.where ? r.where.title : 'National' + (r.group && r.group !== 'Cabinet' ? ' · ' + r.group : r.group === 'Cabinet' ? ' Cabinet' : '')) + (r.standing && r.detail ? ' · ' + r.detail : '');
    const bySess = []; roles.forEach((r) => { const k = r.session || (r.now ? 'Serving now' : 'Earlier'); let g = bySess.find((x) => x.session === k); if (!g) bySess.push(g = { session: k, roles: [] }); g.roles.push(r); });
    return '<h2 class="served-title">Served as</h2><ol class="served">' + bySess.map((g) => '<li class="served__sess"><span class="served__year">' + esc(g.session) + '</span><ul>' +
      g.roles.map((r) => '<li><a' + (pics ? ' class="served__with"' : '') + ' href="' + ctx.url(r.teamPath) + '">' + (pics && r.photo ? '<span class="served__pic">' + X.img(ctx, r.photo, r.name + ', ' + (r.session || r.office), 'executive') + '</span>' : '') + '<span><b>' + esc(r.office || 'Executive') + '</b><small>' + esc(where(r)) + '</small></span></a></li>').join('') + '</ul></li>').join('') + '</ol>';
  }
  const personLink = (p) => p.link ? '<p style="margin-top:1rem"><a class="btn btn--ghost btn--sm" href="' + esc(p.link) + '" rel="noopener me">' + esc(linkName(p.link)) + '</a></p>' : '';
  function peoplePages(ctx) {
    const m = ctx.m;
    return (m.people || []).filter((p) => !p.ownPage).map((p) => {
      const main = p.main, full = G.people.fullName(p);
      const u = p.university && G.model.findUni(m.unis, p.university);
      const ch = p.chapter && m.chapterBySlug[p.chapter];
      const crumbs = [{ name: 'Leadership', path: '/leadership/' }, { name: p.name, path: p.path }];
      const photo = '<div class="hero__visual leader-visual"><div class="shield-frame">' + (p.photo ? X.img(ctx, p.photo, p.name, 'executive', { eager: true }) : X.ph(ctx, 'executive', { variant: 'navy', initials: U.initials(p.name) })) + '</div></div>';
      const facts = [[p.level, p.course].filter(Boolean).join(' · '), u ? (u.name || u.short) : p.university].filter(Boolean);
      const meta = (facts.length || ch ? '<div class="hero-meta">' + facts.map((f) => '<span>' + esc(f) + '</span>').join('') + (ch ? '<span><a href="' + ctx.url(ch.path) + '" style="color:inherit">' + esc(ch.title) + '</a></span>' : '') + '</div>' : '') +
        personLink(p);
      const hero = X.pageHero(ctx, { cls: 'hero--split', crumbs, eyebrow: (main.office || 'Executive') + (main.session ? ' · ' + main.session : ''), title: esc(full), actions: meta, aside: photo });
      const body = hero + '<section class="section"><div class="container container--narrow">' + (p.bio ? '<div class="lead person-bio">' + ctx.md(p.bio) + '</div>' : '') +
        servedList(ctx, p.roles) + '<p class="coord-back"><a class="link-arrow" href="' + ctx.url('/leadership/') + '">All leadership</a></p></div></section>';
      const roleText = (r) => r.office + (r.where ? ', ' + r.where.title : ', GBMSF National');
      return { path: p.path, image: p.photo || '', title: full + ', ' + roleText(main), description: full + ' serves GBMSF as ' + roleText(main) + (main.session ? ' (' + main.session + ')' : '') + (p.roles.length > 1 ? ', and has ' + (p.roles.length - 1) + ' other role' + (p.roles.length > 2 ? 's' : '') + ' on record' : '') + '.', body, nav: 'leadership', crumbs,
        jsonld: [{ '@context': 'https://schema.org', '@type': 'Person', name: p.name, honorificPrefix: p.title || undefined, url: ctx.abs(p.path), image: p.photo ? (/^https?:/.test(p.photo) ? p.photo : ctx.abs('/' + String(p.photo).replace(/^\/+/, ''))) : undefined, jobTitle: main.office,
          memberOf: p.roles.map((r) => ({ '@type': 'OrganizationRole', roleName: r.office, startDate: String(U.sessionKey(r.standing ? r.from : r.session) || '') || undefined, endDate: (r.standing && !r.now && String(U.sessionKey(r.to) || '')) || undefined, memberOf: r.where ? { '@id': ctx.abs(r.where.path) + '#chapter' } : { '@id': ORG_ID(ctx) } })) }] };
    });
  }
  function coordinatorsPages(ctx) {
    const m = ctx.m;
    const crumbs = [{ name: 'Leadership', path: '/leadership/' }, { name: 'National Coordinators', path: '/leadership/coordinators/' }];
    const full = (p) => (p.title ? p.title + ' ' : '') + (p.name || 'Name coming soon');
    const shieldPhoto = (p, eager) => '<div class="shield-frame">' + (p && p.photo ? X.img(ctx, p.photo, full(p) + ', National Coordinator', p.current ? 'coordinator' : 'past-coordinator', { eager: !!eager }) : X.ph(ctx, p && p.current ? 'coordinator' : 'past-coordinator', { variant: p && p.current ? 'fire' : 'blue', initials: p && p.name ? U.initials(p.name) : undefined })) + '</div>';
    const visual = (p, tag) => '<div class="hero__visual leader-visual">' + shieldPhoto(p, true) + (tag === false ? '</div>' : '<div class="leader-tag"><b>' + esc(full(p)) + '</b><span>' + (p.current ? 'National Coordinator' : 'Former National Coordinator') + ' · ' + esc(p.years) + '</span></div></div>');
    /* One step in the line of coordinators: newest at the top, joined by a line. */
    const step = (p, here) => '<li class="coord-step' + (p.current ? ' coord-step--now' : '') + (here ? ' coord-step--here' : '') + '"><a href="' + ctx.url(p.path) + '"' + (here ? ' aria-current="page"' : '') + '><span class="coord-step__photo">' + (p.photo ? X.img(ctx, p.photo, full(p), p.current ? 'coordinator' : 'past-coordinator') : '<span class="coord-step__ini">' + esc(U.initials(p.name) || '★') + '</span>') + '</span><span class="coord-step__text"><span class="coord-step__years">' + esc(p.years) + '</span><b>' + esc(full(p)) + '</b><small>' + (p.current ? 'National Coordinator' : 'Former National Coordinator') + '</small></span>' + (here ? '' : '<span class="coord-step__go" aria-hidden="true">' + I.arrow + '</span>') + '</a></li>';
    const line = (here) => '<ol class="coord-line">' + m.coordinators.map((p) => step(p, p === here)).join('') + '</ol>';
    const cur = m.currentCoordinator;

    /* ---- List page ---- */
    const listHero = X.pageHero(ctx, { cls: cur ? 'hero--split' : '', crumbs, eyebrow: 'Leadership', title: 'Our National <span class="hl">Coordinators</span>',
      lead: 'The pastors who watch over GBMSF, past and present.',
      actions: cur ? '<div class="btn-row" style="margin-top:1.6rem"><a class="btn" href="' + ctx.url(cur.path) + '">Read profile</a>' + (m.previousCoordinators.length ? '<a class="btn btn--ghost" href="#through-the-years">Through the years</a>' : '') + '</div>' : '',
      aside: cur ? visual(cur) : '' });
    const word = cur && cur.message ? '<section class="section"><div class="container container--narrow coord-word"><div class="eyebrow">' + B.flame() + 'A word to students</div><p class="quote">' + esc(cur.message) + '</p><p class="coord-word__by">' + esc(full(cur)) + '</p></div></section>' : '';
    const list = listHero + word +
      '<section class="section' + (word ? ' section--mist' : '') + '" id="through-the-years"><div class="container"><div class="section-head section-head--center"><div><div class="eyebrow">' + B.flame() + 'Through the years</div><h2>Every National Coordinator</h2></div></div>' +
      (m.coordinators.length ? line(null) : '') + (m.previousCoordinators.length ? '' : '<div class="empty coord-empty">Earlier National Coordinators will be added here.</div>') +
      '<p class="coord-back"><a class="link-arrow" href="' + ctx.url('/leadership/') + '">All leadership</a></p></div></section>';
    const pages = [{ path: '/leadership/coordinators/', title: 'GBMSF National Coordinators, past and present', description: 'The National Coordinators of Grace Bible Mission Students\' Fellowship, past and present, with their years of service.', body: list, nav: 'leadership', crumbs }];

    /* ---- Profile pages ---- */
    m.coordinators.forEach((p) => {
      const c2 = crumbs.concat([{ name: p.name || 'National Coordinator', path: p.path }]);
      const meta = '<div class="hero-meta"><span>' + I.calendar + esc(p.years) + '</span></div>' + personLink(p);
      const prof = p.personId && (m.people || []).find((x) => x.id === p.personId), more = prof && prof.roles.some((r) => r.office !== p.office) ? servedList(ctx, prof.roles) : '';
      const shown = prof && prof.photo ? Object.assign({}, p, { photo: prof.photo }) : p; // the picture chosen for their page
      const hero = X.pageHero(ctx, { cls: 'hero--split', crumbs: c2, eyebrow: p.current ? 'National Coordinator' : 'Former National Coordinator', title: esc(full(p)), actions: meta, aside: visual(shown, false) });
      const said = p.message ? '<div class="coord-word"><p class="quote">' + esc(p.message) + '</p></div>' : '';
      const story = p.bio ? '<div class="prose coord-bio">' + ctx.md(p.bio) + '</div>' : (said ? '' : '<p class="lead coord-plain">' + esc((p.current ? 'Serving' : 'Served') + ' as National Coordinator of Grace Bible Mission Students\' Fellowship' + (p.from ? (p.current ? ' since ' + p.from : ' from ' + p.from + (p.to ? ' to ' + p.to : '')) : '') + '.') + '</p>');
      const others = m.coordinators.length > 1;
      const body = hero +
        '<section class="section"><div class="container container--narrow coord-profile">' + said + story + '</div>' + (more ? '<div class="container container--narrow coord-served">' + more + '</div>' : '') + '</section>' +
        '<section class="section section--mist"><div class="container"><div class="section-head section-head--center"><div><div class="eyebrow">' + B.flame() + 'Through the years</div><h2>' + (others ? 'Every National Coordinator' : 'National Coordinators') + '</h2></div></div>' + line(p) +
        (others ? '' : '<div class="empty coord-empty">Earlier National Coordinators will be added here.</div>') +
        '<p class="coord-back"><a class="link-arrow" href="' + ctx.url('/leadership/coordinators/') + '">All National Coordinators</a></p></div></section>';
      pages.push({ path: p.path, title: (p.name || 'National Coordinator') + ', ' + (p.current ? 'GBMSF National Coordinator' : 'former GBMSF National Coordinator'), description: (p.name || 'The National Coordinator') + (p.current ? ' is the National Coordinator of ' : ' served as National Coordinator of ') + 'Grace Bible Mission Students\' Fellowship (' + p.years + ').', body, nav: 'leadership', crumbs: c2, noindex: !p.name,
        jsonld: p.name ? [{ '@context': 'https://schema.org', '@type': 'Person', name: p.name, honorificPrefix: p.title || undefined, jobTitle: (p.current ? '' : 'Former ') + 'National Coordinator, GBMSF', affiliation: { '@id': ORG_ID(ctx) } }] : [] });
    });
    return pages;
  }

  function eventsPage(ctx) {
    const m = ctx.m;
    const body = X.pageHero(ctx, { crumbs: [{ name: 'Events', path: '/events/' }], eyebrow: 'Events', title: 'What\'s <span class="hl">coming up</span>', lead: 'National programmes, conventions, retreats and chapter events. Register early!' }) +
      '<section class="section is-past-hidden"><div class="container"><div class="events-head"><h2>Upcoming</h2>' + calLink(ctx, '/events/calendar.ics', 'feed', '', 'Follow national events on your calendar') + '</div>' + (m.upcomingEvents.length ? '<div class="grid grid-3" data-events>' + m.upcomingEvents.map((e) => X.eventCard(ctx, e)).join('') + '</div>' : '<div class="empty">No upcoming events right now. Check back soon!</div>') +
      (m.pastEvents.length ? '<h2 style="margin-top:4rem">Past events</h2><div class="grid grid-3">' + m.pastEvents.map((e) => X.eventCard(ctx, Object.assign({}, e, { isPast: false }))).join('') + '</div>' : '') + '</div></section>' +
      X.nextRow(ctx, [['Find your fellowship', '/chapters/']]);
    return { path: '/events/', title: 'Events: conventions, retreats & programmes', description: 'Upcoming GBMSF national and chapter events: the Annual Students\' Convention, retreats, outreaches and more, with registration links.', body, nav: 'events', crumbs: [{ name: 'Events', path: '/events/' }] };
  }
  function eventPage(ctx, e) {
    const crumbs = [{ name: 'Events', path: '/events/' }, { name: e.title, path: e.path }];
    const when = e.tba ? 'Date to be announced' : U.fmtDate(e.date, 'long') + (e.endDate && e.endDate !== e.date ? ' to ' + U.fmtDate(e.endDate, 'long') : '');
    const join = e.onlineLink && /^https?:\/\//.test(e.onlineLink) && !e.isPast && !e.cancelled ? '<a class="btn btn--ghost" href="' + esc(e.onlineLink) + '" target="_blank" rel="noopener">' + I.link + 'Join online</a>' : '';
    const reg = e.registrationUrl && !e.isPast && !e.cancelled ? '<a class="btn btn--lg" href="' + esc(e.registrationUrl) + '" target="_blank" rel="noopener" data-reg data-deadline="' + esc(e.registrationDeadline || '') + '">' + I.ticket + 'Register now</a>' : '';
    const body = X.pageHero(ctx, { crumbs, eyebrow: (e.chapterObj ? e.chapterObj.title : 'National event') + (e.cancelled ? ' · Cancelled' : e.isPast ? ' · Past event' : ''), title: esc(e.title), lead: esc(e.summary), actions: '<div class="pagehead-actions">' + reg + '</div>' }) +
      '<section class="section"><div class="container">' + (e.cancelled ? '<div class="cancel-note"><b>This programme has been cancelled.</b>' + (e.cancelReason ? ' ' + esc(e.cancelReason) : '') + '</div>' : '') + '<div class="split" style="align-items:start"><div><div style="border-radius:28px;overflow:hidden;aspect-ratio:16/10;margin-bottom:2rem">' + X.img(ctx, e.poster, e.title + ' flyer', 'event', { variant: 'fire' }) + '</div><div class="prose">' + ctx.md(e.body) + '</div></div>' +
      '<aside class="stack"><div class="event-facts"><div>' + I.calendar + '<span>' + esc(when) + '</span></div>' + (e.time ? '<div>' + I.clock + '<span>' + esc(U.fmtTimes(e.time, e.endTime)) + '</span></div>' : '') + '<div>' + I.pin + '<span>' + esc([e.venue, e.address].filter(Boolean).join(', ') || 'Venue to be announced') + '</span></div>' + (e.fee ? '<div>' + I.ticket + '<span>' + esc(e.fee) + '</span></div>' : '') + (e.registrationDeadline ? '<div>' + I.clock + '<span>Register by ' + esc(U.fmtDate(e.registrationDeadline, 'long')) + '</span></div>' : '') + (e.contact ? '<div>' + I.phone + '<span>' + esc(e.contact) + '</span></div>' : '') + (X.hymnChips(ctx, e.hymns) ? '<div class="event-facts__hymns">' + X.hymnChips(ctx, e.hymns) + '</div>' : '') + '</div>' + reg +
      '<div class="event-actions">' + join + (e.isPast || !eventCal(ctx, e) ? '' : calLink(ctx, e.path + 'event.ics', 'event', eventCal(ctx, e).gcal, 'Add to calendar')) + '</div>' + '<div class="share">' + I.share.replace('<svg', '<svg width="18" height="18"') + '<b>Share:</b><a class="chip" href="https://wa.me/?text=' + encodeURIComponent(e.title + ' ' + ctx.abs(e.path)) + '" target="_blank" rel="noopener">WhatsApp</a><button class="chip" type="button" data-copy="' + esc(ctx.abs(e.path)) + '">Copy link</button></div></aside></div></div></section>' +
      X.nextRow(ctx, [e.chapterObj ? ['Visit GBMSF ' + esc(e.chapterObj.shortName), e.chapterObj.path] : ['Find your fellowship', '/chapters/'], ['All events', '/events/']]);
    const ld = e.date ? [{ '@context': 'https://schema.org', '@type': 'Event', name: e.title, description: e.summary, startDate: U.isoLagos(e.date, e.time), endDate: e.endDate ? U.isoLagos(e.endDate, '') : undefined, eventStatus: 'https://schema.org/' + (e.cancelled ? 'EventCancelled' : 'EventScheduled'), eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', location: { '@type': 'Place', name: e.venue || 'To be announced', address: e.address || e.venue || 'Nigeria' }, image: e.poster ? ctx.abs('/' + e.poster) : ctx.abs('/assets/og/default.png'), organizer: { '@id': e.chapterObj ? ctx.abs(e.chapterObj.path) + '#chapter' : ORG_ID(ctx) }, offers: e.registrationUrl ? { '@type': 'Offer', url: e.registrationUrl, availability: 'https://schema.org/InStock', price: /free/i.test(e.fee || 'free') ? '0' : undefined, priceCurrency: 'NGN', validThrough: e.registrationDeadline || undefined } : undefined, url: ctx.abs(e.path) }] : [];
    return { path: e.path, title: e.title, description: e.summary + (e.date ? ' ' + when + '.' : ''), body, nav: 'events', crumbs, jsonld: ld, image: e.poster || '', ogKey: 'event-' + e.slug };
  }

  function blogIndex(ctx, chapter) {
    const m = ctx.m;
    const posts = chapter ? m.posts.filter((p) => p.chapter === chapter.slug) : m.posts;
    const path = chapter ? chapter.path + 'blog/' : '/blog/';
    const crumbs = chapter ? [...chapter.crumbs, { name: 'Blog', path }] : [{ name: 'Blog', path }];
    const filters = chapter ? '' : '<div class="chips" style="margin-bottom:2rem" data-filter><button class="chip" aria-pressed="true" data-f="all">All</button><button class="chip" aria-pressed="false" data-f="national">National</button>' + m.chapters.filter((c) => m.posts.some((p) => p.chapter === c.slug)).map((c) => '<button class="chip" aria-pressed="false" data-f="' + c.slug + '">' + esc(c.shortName) + '</button>').join('') + '</div>';
    const body = X.pageHero(ctx, { crumbs, eyebrow: chapter ? chapter.title : 'Blog', title: chapter ? 'GBMSF ' + esc(chapter.shortName) + ' blog' : 'Stories, teachings &amp; <span class="hl">news</span>', lead: chapter ? 'News, testimonies and teachings from ' + esc(chapter.title) + (chapter.campus && String(chapter.campus).toLowerCase() === String(chapter.city).toLowerCase() ? '' : ', ' + esc(chapter.city)) + '.' : 'Teachings, testimonies, campus news and everything happening across GBMSF.' }) +
      (chapter ? chapterTabs(ctx, chapter, 'blog') : '') + '<section class="section"><div class="container">' + filters + (posts.length ? '<div class="grid grid-3" data-posts>' + posts.map((p) => X.postCard(ctx, p)).join('') + '</div>' : '<div class="empty">No posts yet. Check back soon!</div>') + '</div></section>';
    return { path, title: chapter ? 'GBMSF ' + chapter.shortName + ' blog' : 'Blog', description: chapter ? 'Blog of ' + chapter.title + ', the Grace Bible Mission Students\' Fellowship at ' + chapter.name + ', ' + chapter.city + '.' : 'The GBMSF blog: teachings, testimonies and campus news from Grace Bible Mission Students\' Fellowship.', body, nav: chapter ? 'chapters' : 'blog', crumbs, noindex: !!chapter && !posts.length };
  }
  function postPage(ctx, p) {
    const m = ctx.m, c = p.chapterObj;
    const crumbs = c ? [...c.crumbs, { name: 'Blog', path: c.path + 'blog/' }, { name: p.title, path: p.path }] : [{ name: 'Blog', path: '/blog/' }, { name: p.title, path: p.path }];
    const related = m.posts.filter((x) => x !== p && (x.chapter === p.chapter || !c)).slice(0, 3);
    /* Writers: each a name, a role or unit (Publicity Secretary, Publicity Unit), or both. The chapter is added once. */
    const writers = (Array.isArray(p.authors) && p.authors.length ? p.authors : [{ name: p.author, role: p.authorUnit }])
      .map((a) => ({ name: String((a && a.name) || '').trim(), role: String((a && a.role) || '').trim() })).filter((a) => a.name || a.role);
    const who = writers.map((a) => a.name || a.role);
    const byLine = who.length > 1 ? who.slice(0, -1).join(', ') + ' and ' + who[who.length - 1] : who[0] || '';
    const home = c ? '<a href="' + ctx.url(c.path) + '">' + esc(c.title) + '</a>' : 'Grace Bible Mission Students\' Fellowship';
    const box = writers.length > 1 ? writers.map((a) => '<b style="color:var(--gb-navy)">' + esc(a.name || a.role) + '</b>' + (a.name && a.role ? '<span class="muted">, ' + esc(a.role) + '</span>' : '')).join('<br>') + '<br><span class="muted">' + home + '</span>'
      : '<b style="color:var(--gb-navy)">' + esc(who[0] || (c ? c.title : 'GBMSF')) + '</b><br><span class="muted">' + (writers[0] && writers[0].name && writers[0].role ? esc(writers[0].role) + ', ' : '') + home + '</span>';
    const orgName = c ? c.title : 'GBMSF';
    const ldAuthor = writers.length ? writers.map((a) => a.name && !/\b(gbmsf|unit|team|fellowship|chapter|national|publicity|media)\b/i.test(a.name)
      ? { '@type': 'Person', name: a.name, jobTitle: a.role && !/\b(unit|team|department|committee)\b/i.test(a.role) ? a.role : undefined, affiliation: { '@type': 'Organization', name: orgName } }
      : { '@type': 'Organization', name: [a.name, a.role].filter(Boolean).join(', ') }) : [{ '@type': 'Organization', name: orgName }];
    const body = X.pageHero(ctx, { crumbs, eyebrow: (c ? c.title : 'GBMSF National') + ' · ' + U.fmtDate(p.date) + (byLine ? ' · By ' + esc(byLine) : ''), title: esc(p.title), lead: esc(p.summary || '') }) +
      '<section class="section" style="padding-top:0"><div class="container container--narrow"><div class="post-hero-media">' + X.img(ctx, p.cover, p.title, 'post', { eager: true, variant: c ? 'navy' : '' }) + '</div>' +
      '<article class="prose" style="margin-top:2.5rem">' + ctx.md(p.body) + '</article>' +
      '<div class="author-box">' + B.mark('color', { height: 52 }) + '<div>' + box + '</div></div>' +
      '<div class="share">' + I.share.replace('<svg', '<svg width="18" height="18"') + '<b>Share:</b><a class="chip" href="https://wa.me/?text=' + encodeURIComponent(p.title + ' ' + ctx.abs(p.path)) + '" target="_blank" rel="noopener">WhatsApp</a><a class="chip" href="https://x.com/intent/post?url=' + encodeURIComponent(ctx.abs(p.path)) + '&text=' + encodeURIComponent(p.title) + '" target="_blank" rel="noopener">X</a><a class="chip" href="https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(ctx.abs(p.path)) + '" target="_blank" rel="noopener">Facebook</a><button class="chip" type="button" data-copy="' + esc(ctx.abs(p.path)) + '">Copy link</button></div></div></section>' +
      (related.length ? '<section class="section section--mist"><div class="container"><h2>Keep reading</h2><div class="grid grid-3 snap-m">' + related.map((x) => X.postCard(ctx, x)).join('') + '</div></div></section>' : '') +
      X.nextRow(ctx, [c ? ['Visit GBMSF ' + esc(c.shortName), c.path] : ['Find your fellowship', '/chapters/'], ['All posts', '/blog/']]);
    const ld = [{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.summary, datePublished: p.date, dateModified: p.updated || p.date, author: ldAuthor.length === 1 ? ldAuthor[0] : ldAuthor, publisher: { '@id': ORG_ID(ctx) }, image: p.cover ? ctx.abs('/' + p.cover) : ctx.abs('/assets/og/post-' + p.slug + '.png'), mainEntityOfPage: ctx.abs(p.path), about: c ? { '@id': ctx.abs(c.path) + '#chapter' } : undefined, keywords: p.tags.join(', ') || undefined, inLanguage: 'en-NG' }];
    return { path: p.path, title: p.title, description: p.summary || U.truncate(U.stripHtml(ctx.md(p.body)), 160), body, nav: 'blog', crumbs, jsonld: ld, ogType: 'article', published: p.date, image: p.cover || '', ogKey: 'post-' + p.slug };
  }

  function contactPage(ctx) {
    const m = ctx.m, s = m.settings;
    const body = X.pageHero(ctx, { crumbs: [{ name: 'Contact', path: '/contact/' }], eyebrow: 'Contact', title: 'Let\'s <span class="hl">talk</span>', lead: 'Questions about faith, about GBMSF, or about finding a fellowship on your campus? Reach the national team or your chapter directly.' }) +
      '<section class="section"><div class="container"><div class="split" style="align-items:start"><div><h2>National team</h2>' + (X.contactList(ctx, Object.assign({}, s.social || {}, { phone: s.phone, whatsapp: s.whatsapp, email: s.email }), 'GBMSF') || '<p class="muted">National contact details coming soon.</p>') +
      '<h3 style="margin-top:2rem">Headquarters church</h3><p>Grace Bible Mission<br>' + esc(s.headquarters) + '</p></div>' +
      '<div><h2>Chapters</h2><div class="grid" style="gap:.8rem">' + m.chapters.map((c, i) => '<a' + (m.chapters.length > LIMITS.contact + 1 && i >= LIMITS.contact ? ' data-more hidden' : '') + ' class="card card--link" href="' + ctx.url(c.path + '#visit') + '"><div class="card__body" style="flex-direction:row;align-items:center;justify-content:space-between"><div><h3 style="font-size:1.1rem">' + esc(c.title) + '</h3><p style="font-size:.9rem">' + esc(c.city + ', ' + c.state) + '</p></div>' + X.badge(c) + '</div></a>').join('') + '</div>' + (m.chapters.length > LIMITS.contact + 1 ? '<button type="button" class="btn btn--ghost" style="margin-top:1rem" data-show-more>Show all ' + m.chapters.length + ' chapters</button>' : '') + '</div></div></div></section>';
    return { path: '/contact/', title: 'Contact GBMSF', description: 'Contact Grace Bible Mission Students\' Fellowship: the national team and each campus and cell fellowship.', body, nav: '', crumbs: [{ name: 'Contact', path: '/contact/' }], jsonld: [{ '@context': 'https://schema.org', '@type': 'ContactPage', url: ctx.abs('/contact/'), about: { '@id': ORG_ID(ctx) } }] };
  }

  function notFound(ctx) {
    const body = '<section class="hero"><div class="container hero__inner" style="grid-template-columns:1fr;text-align:center;justify-items:center">' + B.mark('reverse', { height: 140 }) + '<h1 class="display">Lost? <span class="hl">404</span></h1><p class="lead" style="margin-inline:auto">We couldn\'t find that page. But you can always find your way back home.</p><div class="btn-row" style="justify-content:center"><a class="btn btn--lg" href="' + ctx.url('/') + '">Go home</a><a class="btn btn--ghost btn--lg" href="' + ctx.url('/chapters/') + '">Find a fellowship</a></div></div><div class="hero__flames" style="background-image:var(--flames-white)"></div></section>';
    return { path: '/404.html', title: 'Page not found', body, noindex: true, file: '404.html' };
  }

  /* ---------- Chapter logo kits (1.35.0): made from the chapters on the site, so new or renamed chapters appear by themselves ---------- */
  const kitPath = (c) => '/brand/' + c.slug + '/';
  const kitFiles = (c) => [
    { k: 'color', suffix: '', label: 'Logo', bg: '', svg: 'chapters/' + c.slug + '.svg', png: 'chapters/' + c.slug + '.png', art: (o) => B.chapterLockup(c.label, 'color', o) },
    { k: 'white', suffix: '-white', label: 'Logo, white', bg: 'var(--gb-navy)', svg: 'chapters/' + c.slug + '-white.svg', png: 'chapters/' + c.slug + '-white.png', art: (o) => B.chapterLockup(c.label, 'reverse', o) },
    { k: 'stacked', suffix: '-stacked', label: 'Stacked logo', bg: '', svg: 'chapters/' + c.slug + '-stacked.svg', png: 'chapters/' + c.slug + '-stacked.png', art: (o) => B.chapterLockupStacked(c.label, 'color', o), tall: true },
    { k: 'stacked-white', suffix: '-stacked-white', label: 'Stacked logo, white', bg: 'var(--gb-navy)', svg: 'chapters/' + c.slug + '-stacked-white.svg', png: 'chapters/' + c.slug + '-stacked-white.png', art: (o) => B.chapterLockupStacked(c.label, 'reverse', o), tall: true }];
  function chapterLogos(ctx) {
    const m = ctx.m;
    const groups = []; m.chapters.forEach((c) => { const k = c.groupSlug || c.slug; let g = groups.find((x) => x.k === k); if (!g) groups.push(g = { k, name: c.university || c.uniShort, chapters: [] }); g.chapters.push(c); });
    groups.sort((a, b) => String(a.chapters[0].uniShort).localeCompare(String(b.chapters[0].uniShort)));
    /* A university with several campuses gets its own heading; the rest share one grid */
    const multi = groups.filter((g) => g.chapters.length > 1), singles = [].concat(...groups.filter((g) => g.chapters.length < 2).map((g) => g.chapters));
    const shown = multi.concat(singles.length ? [{ name: multi.length ? 'Other chapters' : '', chapters: singles }] : []);
    const card = (c) => '<a class="card card--link logo-card" href="' + ctx.url(kitPath(c)) + '" data-q="' + esc([c.title, c.shortName, c.campus, c.university, c.city, c.state].concat(c.alsoKnownAs || []).filter(Boolean).join(' ').toLowerCase()) + '"><div class="logo-card__art"><img src="' + ctx.url('/brand/chapters/' + c.slug + '.svg') + '" alt="' + esc(c.title) + ' logo" loading="lazy"></div><div class="card__body"><h3>' + esc(c.title) + '</h3><p class="muted" style="font-size:.85rem;margin:0">' + esc(c.university || '') + '</p><span class="link-arrow">Logo files</span></div></a>';
    return '<h3 style="margin-top:3rem" id="chapters">Chapter logos</h3><p>Every chapter\'s logo, made from its name on this website. Pick a chapter to download its files, or send its page to your designer.</p>' +
      (m.chapters.length > 6 ? '<div class="chapter-search"><label class="sr-only" for="logo-q">Search chapters</label>' + I.search + '<input id="logo-q" type="search" placeholder="Search by university, campus or city" autocomplete="off" data-search></div>' : '') +
      shown.map((g) => (g.name ? '<h4 data-group class="logo-group">' + esc(g.name) + '</h4>' : '') + '<div class="grid grid-3 logo-grid" data-search-list>' + g.chapters.map(card).join('') + '</div>').join('') +
      '<div class="empty" data-search-none hidden>No chapter matches that.</div>';
  }
  function chapterKit(ctx, c) {
    const base = 'GBMSF-' + String(c.label || c.shortName).trim().replace(/[^A-Za-z0-9]+/g, '-') + '-logo';
    const dl = (label, file) => '<a class="chip" href="' + ctx.url('/brand/' + file) + '" download>' + label + '</a>';
    const svgA = (f) => '<a class="chip" href="' + ctx.url('/brand/' + f.svg) + '" download="' + base + f.suffix + '.svg">SVG</a>';
    const pngA = (f) => '<a class="chip" href="' + ctx.url('/brand/' + f.svg) + '" data-kit-png="' + base + f.suffix + '.png" data-tall="' + (f.tall ? 1 : 0) + '">PNG</a>';
    const zip = JSON.stringify(kitFiles(c).map((f) => ({ u: ctx.url('/brand/' + f.svg), n: base + f.suffix, t: f.tall ? 1 : 0 })));
    const crumbs = [{ name: 'Brand & design system', path: '/brand/' }, { name: c.title, path: kitPath(c) }];
    const tiles = kitFiles(c).map((f) => '<div class="card kit-tile"' + (f.bg ? ' style="background:' + f.bg + '"' : '') + '><div class="kit-tile__art' + (f.tall ? ' kit-tile__art--tall' : '') + '">' + f.art({ height: f.tall ? 200 : 96 }) + '</div><div class="card__body"><h3' + (f.bg ? ' style="color:#fff"' : '') + '>' + f.label + '</h3><div class="chips">' + svgA(f) + pngA(f) + '</div></div></div>').join('');
    const body = X.pageHero(ctx, { crumbs, eyebrow: 'Logo files', title: esc(c.title), lead: 'The official logo of ' + esc(c.title) + ', ready for flyers, banners, shirts and social posts. It updates by itself when the chapter\'s name changes on this website.',
      actions: '<div class="btn-row" style="margin-top:1.6rem"><button type="button" class="btn" data-kit-zip="' + esc(zip) + '" data-name="' + esc(base.replace(/-logo$/, '') + '-logos.zip') + '">Download all (ZIP)</button><a class="btn btn--ghost" href="' + ctx.url(c.path) + '">Chapter page</a></div>' }) +
      '<section class="section"><div class="container"><div class="grid grid-2 kit-grid">' + tiles + '</div>' +
      '<p class="muted" style="margin-top:1.2rem">SVG is best for printing and design apps (sharp at any size). PNG has a see-through background, for slides, WhatsApp and social posts.</p>' +
      '<div class="notice" style="margin-top:2rem"><b>Using the logo.</b> Keep clear space around it equal to the height of the flame. Navy + red on light backgrounds, the white logo on navy, blue or photos. Don\'t stretch, recolour, outline, add shadows or retype the words.</div></div></section>' +
      '<section class="section section--mist"><div class="container"><h2>Colours &amp; fonts</h2><div class="kit-swatches">' + [['Army Navy', '#1B1464'], ['Fire Red', '#F60700'], ['Electric Blue', '#0064FF'], ['Glory Yellow', '#FFD35D'], ['Deep Blue', '#024AA4'], ['Flame Orange', '#FF420C']].map((x) => '<span class="kit-sw"><i style="background:' + x[1] + '"></i><b>' + x[0] + '</b><code>' + x[1] + '</code></span>').join('') + '</div>' +
      '<p style="margin-top:1.4rem">Headings: <b>Outfit</b> (800–900). Text: <b>Manrope</b>. Both are free on Google Fonts.</p>' +
      '<p>The GBMSF mark on its own: ' + dl('SVG', 'gbmsf-mark.svg') + ' ' + dl('PNG', 'gbmsf-mark.png') + ' ' + dl('White SVG', 'gbmsf-mark-white.svg') + ' · <a href="' + ctx.url('/brand/') + '">Full brand guide</a></p>' +
      '<p class="muted">Share this page with your designer: <b>' + esc(ctx.abs(kitPath(c)).replace(/^https?:\/\//, '')) + '</b></p></div></section>';
    return { path: kitPath(c), chapterObj: c, title: c.title + ' logo files', description: 'Download the official ' + c.title + ' logo (SVG and PNG, colour and white).', body, crumbs, noindex: true };
  }

  /* ---------- Brand + design system page ---------- */
  function brandPage(ctx) {
    const m = ctx.m;
    const sw = (name, hex, use, dark) => '<div class="card"><div style="height:110px;background:' + hex + '"></div><div class="card__body"><h3 style="font-size:1.05rem">' + name + '</h3><p style="font-family:monospace;font-weight:700">' + hex + '</p><p style="font-size:.85rem">' + use + '</p></div></div>';
    const dl = (label, file) => '<a class="chip" href="' + ctx.url('/brand/' + file) + '" download>' + label + '</a>';
    const sample = { name: 'Adaeze Okafor', office: 'President', course: 'Sample card' };
    const body = X.pageHero(ctx, { crumbs: [{ name: 'Brand & design system', path: '/brand/' }], eyebrow: 'GBMSF Design System', title: 'The <span class="hl">Jesus Army</span> look', lead: 'Logos, colours, type and building blocks for anything GBMSF makes: this website, flyers, slides, shirts and social posts. Based on the Team C6 rebrand (2026).' }) +
      '<section class="section"><div class="container"><h2>Logo</h2><p class="lead">The mark joins five ideas: the <b>fire</b> (passion and the Holy Spirit), the <b>shield</b> (faith and protection), the <b>G</b> (growth), the <b>cross</b> (Jesus Christ) and the <b>book</b> (the Bible). Always use these files; never retype the wordmark.</p>' +
      '<div class="grid grid-3"><div class="card"><div class="card__body" style="align-items:center;padding:2.5rem">' + B.mark('color', { height: 150 }) + '<div class="chips">' + dl('SVG', 'gbmsf-mark.svg') + dl('PNG', 'gbmsf-mark.png') + '</div></div></div>' +
      '<div class="card" style="background:var(--gb-navy)"><div class="card__body" style="align-items:center;padding:2.5rem">' + B.mark('reverse', { height: 150 }) + '<div class="chips">' + dl('SVG', 'gbmsf-mark-white.svg') + dl('PNG', 'gbmsf-mark-white.png') + '</div></div></div>' +
      '<div class="card" style="background:var(--gb-blue)"><div class="card__body" style="align-items:center;padding:2.5rem">' + B.mark('white', { height: 150 }) + '<div class="chips">' + dl('SVG', 'gbmsf-mark-allwhite.svg') + '</div></div></div></div>' +
      '<div class="grid grid-2" style="margin-top:1.4rem"><div class="card"><div class="card__body" style="padding:2.5rem">' + B.horizontal('color') + '<div class="chips">' + dl('SVG', 'gbmsf-horizontal.svg') + dl('PNG', 'gbmsf-horizontal.png') + '</div></div></div><div class="card" style="background:var(--gb-navy)"><div class="card__body" style="padding:2.5rem">' + B.horizontal('reverse') + '<div class="chips">' + dl('SVG', 'gbmsf-horizontal-white.svg') + dl('PNG', 'gbmsf-horizontal-white.png') + '</div></div></div>' +
      '<div class="card"><div class="card__body" style="padding:2.5rem;align-items:center">' + B.stacked('color', { height: 220 }) + '<div class="chips">' + dl('SVG', 'gbmsf-stacked.svg') + dl('PNG', 'gbmsf-stacked.png') + '</div></div></div><div class="card" style="background:var(--gb-navy)"><div class="card__body" style="padding:2.5rem;align-items:center">' + B.stacked('reverse', { height: 220 }) + '<div class="chips">' + dl('SVG', 'gbmsf-stacked-white.svg') + dl('PNG', 'gbmsf-stacked-white.png') + '</div></div></div></div>' +
      chapterLogos(ctx) +
      '<div class="notice" style="margin-top:2rem"><b>Logo do\'s and don\'ts.</b> Keep clear space around the logo equal to the height of the flame. Use navy + red on light backgrounds and the white version on navy, blue or photos. Don\'t stretch, recolour, outline, add shadows or rearrange the parts.</div></div></section>' +
      '<section class="section section--mist"><div class="container"><h2>Colour</h2><div class="grid grid-4">' + sw('Army Navy', '#1B1464', 'Logo, headings, dark sections') + sw('Fire Red', '#F60700', 'The flame, buttons, calls to action') + sw('Electric Blue', '#0064FF', 'Energy, campus pages, links') + sw('Glory Yellow', '#FFD35D', 'Highlights, stickers, merch') + sw('Deep Blue', '#024AA4', 'Blue gradients') + sw('Flame Orange', '#FF420C', 'Fire gradients only') + sw('Night', '#0F0B3E', 'Footer, deepest navy') + sw('Mist', '#F4F4FB', 'Soft section backgrounds') + '</div>' +
      '<p style="margin-top:1rem">Accessible pairs: white on Navy, Blue or Red · Navy on Yellow, White or Mist. Avoid red text on blue.</p></div></section>' +
      '<section class="section"><div class="container"><h2>Typography</h2><div class="grid grid-2"><div><p class="eyebrow">Display · Outfit 800–900</p><p class="display" style="font-family:var(--font-display);color:var(--gb-navy);font-size:4rem;margin:0">Jesus Army</p><p class="muted">The brand deck uses Grift Black. Outfit is the free web substitute, very close in feel.</p></div><div><p class="eyebrow">Body · Manrope 400–800</p><p class="lead" style="margin:0">Bringing many sons to glory. Manrope is clear and friendly at small sizes and on phones.</p></div></div>' +
      '<h1 style="margin-top:2rem">Heading 1</h1><h2>Heading 2</h2><h3>Heading 3</h3><h4>Heading 4</h4><p>Body text. GBMSF exists to help Christian students grow in their faith, develop their God-given potential, and become equipped for ministry.</p></div></section>' +
      '<section class="section section--mist"><div class="container"><h2>Components</h2><h3>Buttons</h3><div class="btn-row"><a class="btn">Primary</a><a class="btn btn--navy">Navy</a><a class="btn btn--blue">Blue</a><a class="btn btn--yellow">Yellow</a><a class="btn btn--ghost">Ghost</a><a class="btn btn--sm">Small</a></div>' +
      '<h3 style="margin-top:2rem">Badges &amp; stickers</h3><div class="btn-row" style="align-items:center"><span class="badge badge--campus">Campus Fellowship</span><span class="badge badge--cell">Cell Fellowship</span><span class="badge badge--red">National</span><span class="badge badge--live">Live</span><span class="sticker" style="font-size:1.6rem;margin-left:1rem">Jesus Army</span><span class="sticker sticker--yellow" style="font-size:1.6rem">Welcome!</span></div>' +
      '<h3 style="margin-top:2rem">Cards</h3><div class="grid grid-3">' + (m.chapters[0] ? X.chapterCard(ctx, m.chapters[0]) : '') + X.nextServiceCard(ctx, m.chapters[0] || {}, { date: m.today, title: 'Sunday Worship Service', topic: 'Sample: Ablaze for Jesus', preacher: 'Sample Minister', bibleText: 'Romans 12:11' }) + '<div class="people" style="grid-template-columns:1fr 1fr">' + X.person(ctx, sample) + X.person(ctx, { name: 'Tobi Adeyemi', office: 'General Secretary' }) + '</div></div>' +
      '<h3 style="margin-top:2rem">Photo frame &amp; placeholders</h3><div class="grid grid-3"><div class="shield-frame">' + X.ph(ctx, 'home-hero') + '</div><div style="aspect-ratio:16/10;border-radius:28px;overflow:hidden">' + X.ph(ctx, 'post', { variant: 'fire' }) + '</div><div style="aspect-ratio:16/10;border-radius:28px;overflow:hidden">' + X.ph(ctx, 'chapter-venue', { variant: 'yellow' }) + '</div></div>' +
      '<h3 style="margin-top:2rem">Patterns</h3><div class="grid grid-3"><div style="height:180px;border-radius:28px;background:var(--gb-navy) var(--flames-tile) 0 0/120px"></div><div style="height:180px;border-radius:28px;background:var(--gb-blue) var(--marks-white-solid) 0 0/160px"></div><div style="height:180px;border-radius:28px;background:var(--gb-yellow) var(--flames-tile-white) 0 0/120px"></div></div>' +
      '<p style="margin-top:2rem">Developers and designers: the tokens live in <a href="' + ctx.asset('css/tokens.css') + '">tokens.css</a> and <a href="' + ctx.url('/brand/tokens.json') + '">tokens.json</a>.</p></div></section>';
    return { path: '/brand/', title: 'Brand & design system', description: 'GBMSF logo files, chapter lockups, colours, typography and components.', body, crumbs: [{ name: 'Brand & design system', path: '/brand/' }], noindex: true };
  }

  /* ---------- Machine-readable files ---------- */
  function robots(ctx) {
    const train = ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'Claude-Web', 'CCBot', 'Google-Extended', 'Google-CloudVertexBot', 'Applebot-Extended', 'Meta-ExternalAgent', 'meta-externalagent', 'FacebookBot', 'Bytespider', 'cohere-ai', 'cohere-training-data-crawler', 'Diffbot', 'ImagesiftBot', 'Omgilibot', 'omgili', 'Timpibot', 'PanguBot', 'AI2Bot', 'Ai2Bot-Dolma', 'img2dataset', 'Webzio-Extended', 'Kangaroo Bot', 'SemrushBot-OCOB', 'GoogleOther', 'GoogleOther-Image', 'GoogleOther-Video'];
    const allowAi = ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'DuckAssistBot', 'MistralAI-User', 'Applebot', 'Bingbot', 'Googlebot'];
    return '# GBMSF robots.txt\n# We welcome search engines and AI answer engines that cite and link to us.\n# We do NOT permit our content to be used to train AI models.\n\n' +
      '# Content signals (https://contentsignals.org): search yes, AI answers that cite us yes, AI training no.\n' +
      'User-agent: *\nContent-Signal: search=yes, ai-input=yes, ai-train=no\nAllow: /\nDisallow: /admin/\n\n' +
      '# Search & answer engines (allowed)\n' + allowAi.map((a) => 'User-agent: ' + a).join('\n') + '\nAllow: /\nDisallow: /admin/\n\n' +
      '# AI training crawlers (blocked)\n' + train.map((a) => 'User-agent: ' + a).join('\n') + '\nDisallow: /\n\n' +
      'Sitemap: ' + ctx.abs('/sitemap.xml') + '\n';
  }
  function llms(ctx) {
    const m = ctx.m, s = m.settings, a = m.about;
    const ch = (c) => {
      const meet = (c.meetings || []).filter((x) => x.title).map((x) => x.title + (x.day ? ' (' + x.day + 's' + (x.time ? ', ' + U.fmtTimes(x.time, x.endTime) : '') + (x.paused ? ', paused for now' : '') + ')' : '')).join('; ');
      return '- [' + c.title + '](' + ctx.abs(c.path) + '): ' + c.typeLabel + ' at ' + c.name + ', ' + c.city + ', ' + c.state + ', Nigeria.' + (meet ? ' Meetings: ' + meet + '.' : '') + (c.next && !c.onBreak ? ' Next service: ' + U.fmtDate(c.next.date, 'long') + (c.next.topic ? ', "' + c.next.topic + '"' : '') + (c.next.preacher ? ', minister ' + c.next.preacher : '') + '.' : '') + (c.onBreak ? ' ' + (c.breakInfo.kind === 'suspended' ? 'Academic activities currently suspended' : 'Currently on break') + (c.breakInfo.resume ? '; resumes ' + U.fmtDate(c.breakInfo.resume, 'long') : '; resumption date to be announced') + '.' : '') + (!c.onBreak && c.semester && c.semester.tba ? ' Semester end date to be announced.' : '');
    };
    return '# ' + s.siteName + ' (' + s.shortName + ')\n\n> ' + s.description + ' Motto: "' + s.motto + '". Vision: "Bringing many sons to glory" (Hebrews 2:10).\n\n' +
      'GBMSF is the student arm of Grace Bible Mission (headquarters: ' + s.headquarters + '). It is part of the Grace Bible Mission Youth Ministry. Membership is open to undergraduate students of recognised Nigerian tertiary institutions who have received Jesus Christ as Lord and Saviour.\n\n' +
      'A **campus fellowship** is a full church home for students (Sunday and mid-week services). A **cell fellowship** is a smaller weekly fellowship whose members also attend a church on campus.\n\n' +
      'Content on this site may be quoted and cited with a link, including by AI search and answer tools. It may not be used to train AI models.\n\n' +
      '## Chapters\n\nChapters are named "GBMSF" plus the university\'s short name, with the campus added when the university has more than one campus (e.g. GBMSF UNIOSUN Osogbo).\n\n' + m.chapters.map(ch).join('\n') + '\n\n' +
      ((m.universities || []).length ? '## Universities with more than one campus\n\n' + m.universities.map((u) => '- [GBMSF ' + u.shortName + '](' + ctx.abs(u.path) + '): all GBMSF fellowships at ' + u.name + ' (' + u.chapters.map((c) => c.title).join(', ') + ').').join('\n') + '\n\n' : '') +
      '## About\n\n- [About GBMSF](' + ctx.abs('/about/') + '): vision, mission pillars (' + a.pillars.map((p) => p.title).join(', ') + '), structure and membership.\n- [What we believe](' + ctx.abs('/beliefs/') + '): Articles of Faith (' + a.beliefs.map((b) => b.title).join(', ') + ').\n- [Leadership](' + ctx.abs('/leadership/') + '): National Coordinator' + (m.currentCoordinator && m.currentCoordinator.name ? ' (' + (m.currentCoordinator.title ? m.currentCoordinator.title + ' ' : '') + m.currentCoordinator.name + ')' : '') + ' (spiritual oversight), National President' + (m.nationalPresident && m.nationalPresident.name ? ' (' + m.nationalPresident.name + ')' : '') + ' (leads day to day), National Cabinet and executives by academic session.\n- [Contact](' + ctx.abs('/contact/') + ')\n\n' +
      (m.resources.length ? '## Resources\n\n' + m.resources.map((r) => '- [' + r.title + '](' + ctx.abs(r.path) + '): ' + r.category + (r.summary ? '. ' + r.summary : '') + (r.pdf ? ' PDF: ' + ctx.abs(r.pdf) : '')).join('\n') + '\n\n' : '') +
      (s.hymnsOn ? '## Hymns\n\n- [Hymns](' + ctx.abs('/hymns/') + '): GBMSF sings from Hymns of Grace, the Grace Bible Mission hymn book (683 hymns in English and Yoruba). The words are published at ' + HOG + ' (cite that site for hymn text); calendar dates here list hymn numbers.\n\n' : '') +
      '## Events\n\n' + (m.upcomingEvents.length ? m.upcomingEvents.map((e) => '- [' + e.title + '](' + ctx.abs(e.path) + '): ' + (e.date ? U.fmtDate(e.date, 'long') : 'date to be announced') + (e.venue ? ', ' + e.venue : '') + '. ' + e.summary).join('\n') : '- No upcoming events listed.') + '\n\n' +
      '## Blog\n\n' + m.posts.slice(0, 25).map((p) => '- [' + p.title + '](' + ctx.abs(p.path) + '): ' + (p.summary || '')).join('\n') + '\n';
  }
  function sitemap(ctx, pages) {
    const today = ctx.m.today;
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + pages.filter((p) => !p.noindex && !p.file && !p.skipSitemap).map((p) => '  <url><loc>' + esc(ctx.abs(p.path)) + '</loc><lastmod>' + (p.published || today) + '</lastmod></url>').join('\n') + '\n</urlset>\n';
  }
  function feed(ctx) {
    const m = ctx.m, s = m.settings;
    return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>' + esc(s.shortName + ' blog') + '</title><link>' + ctx.abs('/blog/') + '</link><atom:link href="' + ctx.abs('/feed.xml') + '" rel="self" type="application/rss+xml"/><description>' + esc(s.description) + '</description><language>en-NG</language>' +
      m.posts.slice(0, 30).map((p) => '<item><title>' + esc(p.title) + '</title><link>' + ctx.abs(p.path) + '</link><guid>' + ctx.abs(p.path) + '</guid><pubDate>' + (U.parseDate(p.date) || new Date()).toUTCString() + '</pubDate><description>' + esc(p.summary || '') + '</description></item>').join('') + '</channel></rss>\n';
  }
  function brandCss() {
    const t = (svg) => 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    const f = G.BRAND_DATA.flameTall; // upright flame from the deck's flame border
    const row = (col, bg) => t('<svg xmlns="http://www.w3.org/2000/svg" width="86" height="116" viewBox="0 0 172 232">' + (bg ? '<rect width="172" height="232" fill="' + bg + '"/>' : '') + '<path transform="translate(10 0)" fill="' + col + '" d="' + f.paths[0].d + '"/></svg>');
    const flame1 = (col) => t(B.flame(col).replace('aria-hidden="true"', ''));
    return ':root{' +
      '--flames-white:' + row('#FFFFFF') + ';--flames-red:' + row('#F60700') + ';--flames-navy:' + row('#0F0B3E') + ';' +
      '--flame-white:' + flame1('#FFFFFF') + ';' +
      '--marks-white:url("' + B.patternTile('marks', { fg: '#FFFFFF' }) + '");' +
      '--marks-white-solid:url("' + B.patternTile('marks', { fg: '#FFFFFF', flame: '#F60700' }) + '");' +
      '--flames-tile:url("' + B.patternTile('flames', { fg: '#F60700' }) + '");' +
      '--flames-tile-white:url("' + B.patternTile('flames', { fg: '#FFFFFF' }) + '");' +
      '--ph-pattern:url("' + B.patternTile('marks', { fg: '#FFFFFF' }) + '");}\n';
  }
  function tokensJson() {
    return JSON.stringify({ color: { navy: '#1B1464', navyDeep: '#0F0B3E', red: '#F60700', redDeep: '#C90500', orange: '#FF420C', blue: '#0064FF', blueDeep: '#024AA4', yellow: '#FFD35D', ink: '#120E3A', mist: '#F4F4FB', white: '#FFFFFF' }, font: { display: 'Outfit (substitute for Grift Black), weights 800-900', body: 'Manrope, weights 400-800' }, radius: { sm: 10, md: 18, lg: 28, pill: 999 }, motto: 'Jesus Army' }, null, 2);
  }
  function manifest(ctx) {
    const s = ctx.m.settings;
    return JSON.stringify({ name: s.siteName, short_name: s.shortName, start_url: ctx.url('/'), display: 'standalone', background_color: '#1B1464', theme_color: '#1B1464', icons: [{ src: ctx.url('/icon-192.png'), sizes: '192x192', type: 'image/png' }, { src: ctx.url('/icon-512.png'), sizes: '512x512', type: 'image/png' }] }, null, 2);
  }

  /* ---------- Brand asset files ---------- */
  function brandFiles(m) {
    const f = {};
    f['brand/gbmsf-mark.svg'] = B.mark('color');
    f['brand/gbmsf-mark-white.svg'] = B.mark('reverse');
    f['brand/gbmsf-mark-allwhite.svg'] = B.mark('white');
    f['brand/gbmsf-horizontal.svg'] = B.horizontal('color');
    f['brand/gbmsf-horizontal-white.svg'] = B.horizontal('reverse');
    f['brand/gbmsf-stacked.svg'] = B.stacked('color');
    f['brand/gbmsf-stacked-white.svg'] = B.stacked('reverse');
    f['brand/flame.svg'] = B.flame('#F60700');
    m.chapters.forEach((c) => {
      f['brand/chapters/' + c.slug + '.svg'] = B.chapterLockup(c.label, 'color');
      f['brand/chapters/' + c.slug + '-white.svg'] = B.chapterLockup(c.label, 'reverse');
      f['brand/chapters/' + c.slug + '-stacked.svg'] = B.chapterLockupStacked(c.label, 'color');
      f['brand/chapters/' + c.slug + '-stacked-white.svg'] = B.chapterLockupStacked(c.label, 'reverse');
    });
    // Navy in light browser tabs, white in dark ones (the flame stays red)
    f['favicon.svg'] = B.mark('color', { pad: 6 }).replace(/fill="#1B1464"/gi, 'class="n" fill="#1B1464"').replace('</title>', '</title><style>@media (prefers-color-scheme: dark) { .n { fill: #FFFFFF; } }</style>');
    f['brand/tokens.json'] = tokensJson();
    return f;
  }

  /* ---------- Share-card (Open Graph) HTML, rendered to PNG at build time when Chrome is available ---------- */
  /* The 1200 x 630 share picture (WhatsApp, Facebook, X). The build draws it with Chrome; the console shows the same HTML. */
  function ogCard(css, title, kicker, lockup) {
    title = String(title || ''); kicker = String(kicker || '');
    return '<!doctype html><html><head><meta charset="utf-8"><style>' + (css || '') + 'body{margin:0;width:1200px;height:630px;overflow:hidden;background:radial-gradient(120% 90% at 80% 0%,#2C2499 0%,#1B1464 45%,#0F0B3E 100%);font-family:"Outfit Variable",sans-serif;color:#fff;position:relative}.k{color:#FFD35D;font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:26px;margin-bottom:18px}.t{font-weight:900;font-size:' + (title.length > 60 ? 58 : 74) + 'px;line-height:1.02;letter-spacing:-.02em;max-width:820px}.wrap{position:absolute;left:72px;top:150px;right:330px}.logo{position:absolute;left:72px;top:56px;height:62px}.logo svg{height:62px;width:auto}.mark{position:absolute;right:60px;bottom:110px;width:260px}.mark svg{width:100%;height:auto}.fl{position:absolute;left:0;right:0;bottom:0;height:64px;background:var(--flames-red) repeat-x;background-size:auto 100%}</style></head><body><div class="logo">' + (lockup || B.horizontal('reverse')) + '</div><div class="wrap"><div class="k">' + esc(kicker) + '</div><div class="t">' + esc(title) + '</div></div><div class="mark">' + B.mark('reverse') + '</div><div class="fl"></div></body></html>';
  }
  function ogCards(ctx, pages) {
    const cards = {};
    const card = (title, kicker, lockup) => ogCard(ctx.ogCss, title, kicker, lockup);
    cards['default'] = card('Bringing many sons to glory.', 'Jesus Army · Hebrews 2:10');
    ctx.m.chapters.forEach((c) => { cards['chapter-' + c.slug] = card(c.title, c.typeLabel + ' · ' + c.city, B.chapterLockup(c.label, 'reverse')); });
    ctx.m.resources.forEach((r) => { if (!r.cover) cards['resource-' + r.slug] = card(r.title, r.category + ' · Free download'); });
    ctx.m.posts.forEach((p) => { if (!p.cover) cards['post-' + p.slug] = card(p.title, (p.chapterObj ? p.chapterObj.title : 'GBMSF') + ' · Blog'); });
    ctx.m.events.forEach((e) => { if (!e.poster) cards['event-' + e.slug] = card(e.title, (e.date ? U.fmtDate(e.date) : 'Date to be announced') + ' · Event'); });
    ctx.m.links.forEach((l) => { if (!l.image) cards['link-' + l.slug] = card(l.title, linkKicker(l), l.chapterObj ? B.chapterLockup(l.chapterObj.label, 'reverse') : null); });
    return cards;
  }


  /* University hub (/uniosun/): the home for every GBMSF fellowship at a university with more than one campus */
  function universityPage(ctx, u) {
    const crumbs = [{ name: 'Chapters', path: '/chapters/' }, { name: u.shortName, path: u.path }];
    const n = u.chapters.length, one = n === 1;
    const names = u.chapters.map((c) => c.title);
    const lead = one ? esc(u.chapters[0].title) + ' meets on the ' + esc(u.chapters[0].campus || u.chapters[0].city) + ' campus. Pick it to see where and when we meet.' : 'GBMSF meets on ' + n + ' campuses of ' + esc(u.name) + '. Pick your campus.';
    const soon = u.chapters.map((c) => {
      const list = c.upcoming.filter((o) => !o.cancelled).slice(0, 8);
      return list.length ? '<div><h3 style="font-size:1.15rem;margin:0 0 .75rem"><a href="' + ctx.url(c.path) + '">' + esc(c.title) + '</a></h3><ul class="schedule" data-upcoming data-limit="3">' + list.map((o) => X.serviceItem(ctx, o)).join('') + '</ul></div>' : '';
    }).filter(Boolean);
    /* No shared leadership across campuses: each campus chapter's President (or Cell Leader) is shown, linked to that chapter's team */
    const heads = u.chapters.map((c) => {
      const p = c.currentSession && c.currentSession.people.find((x) => /^\s*(chapter\s+)?president\s*$|^\s*cell\s+leader\s*$/i.test(x.office || ''));
      return p ? { c, p } : null;
    }).filter(Boolean);
    const leaders = heads.length ? '<section class="section"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'Leadership</div><h2>' + (heads.length > 1 ? 'Campus presidents' : 'Meet the president') + '</h2></div></div>' +
      '<div class="people">' + heads.map((h) => X.person(ctx, { name: h.p.name, photo: h.p.photo, office: h.p.office + ', ' + h.c.title })).join('') + '</div>' +
      '<div class="btn-row" style="margin-top:1.5rem;justify-content:center">' + heads.map((h) => '<a class="btn btn--ghost btn--sm" href="' + ctx.url(h.c.path + 'executives/') + '">' + esc(h.c.campus || h.c.shortName) + ' team ' + I.arrow + '</a>').join('') + '</div></div></section>' : '';
    const body = X.pageHero(ctx, { crumbs, eyebrow: 'GBMSF ' + esc(u.shortName), title: esc(u.name), lead }) +
      '<section class="section"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + (one ? 'Our fellowship' : 'Campuses') + '</div><h2>' + (one ? 'GBMSF at ' + esc(u.shortName) : 'Pick your campus') + '</h2></div></div>' +
      '<div class="grid grid-3 snap-m">' + u.chapters.map((c) => X.chapterCard(ctx, c)).join('') + '</div></div></section>' +
      (soon.length ? '<section class="section section--mist"><div class="container"><div class="section-head"><div><div class="eyebrow">' + B.flame() + 'What\'s next</div><h2>Coming up</h2></div></div><div class="' + (soon.length > 1 ? 'grid grid-2' : 'container--narrow') + '" style="' + (soon.length > 1 ? '' : 'padding:0;margin:0') + '">' + soon.join('') + '</div></div></section>' : '') +
      leaders +
      '<section class="section"><div class="container"><div class="cta-band"><div><h2>On another ' + esc(u.shortName) + ' campus?</h2><p>Talk to us about starting GBMSF where you are.</p></div><div class="btn-row"><a class="btn btn--white btn--lg" href="' + ctx.url('/contact/') + '">Talk to us</a></div></div></div></section>';
    return { path: u.path, title: 'GBMSF ' + u.shortName + ': Christian fellowship at ' + u.name,
      fullTitle: 'GBMSF ' + u.shortName + ': ' + u.name,
      description: 'Grace Bible Mission Students\' Fellowship at ' + u.name + ': ' + names.join(', ') + '. Services, venues and what\'s coming up.', body, nav: 'chapters', crumbs,
      jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'GBMSF ' + u.shortName, url: ctx.abs(u.path), about: { '@type': 'CollegeOrUniversity', name: u.name },
        mainEntity: { '@type': 'ItemList', name: 'GBMSF ' + u.shortName + ' fellowships', itemListElement: u.chapters.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: ctx.abs(c.path), name: c.title })) } }] };
  }
  /* When a campus moves from /uniosun/ to /uniosun/osogbo/, its old links still work. */
  function redirectHtml(ctx, to) {
    const href = ctx.abs(to);
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Moved</title><link rel="canonical" href="' + U.esc(href) + '"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=' + U.esc(href) + '"><script>location.replace(' + JSON.stringify(href) + ' + location.hash)<\/script></head><body><p>This page has moved to <a href="' + U.esc(href) + '">' + U.esc(href) + '</a>.</p></body></html>';
  }
  function campusRedirects(ctx, pages) {
    const have = new Set(pages.map((p) => p.path)), out = {};
    ctx.m.chapters.filter((c) => c.multiCampus && c.path !== c.oldPath).forEach((c) => {
      const old = c.oldPath;
      pages.filter((p) => p.path.indexOf(c.path) === 0).forEach((p) => {
        const from = old + p.path.slice(c.path.length);
        if (!have.has(from)) out[from.replace(/^\//, '') + 'index.html'] = redirectHtml(ctx, p.path);
      });
    });
    return out;
  }

  /* settings.redirects [{from:'/old/', to:'/new/'}]: renamed pages (e.g. a chapter slug spelling fix).
     Every page and file under "to" also answers at the same place under "from". */
  function settingsRedirects(ctx, pages, files) {
    const out = {};
    /* A National Coordinator's one page is under /leadership/coordinators/: their /people/ address leads there */
    (ctx.m.people || []).filter((p) => p.ownPage).forEach((p) => { out['people/' + p.id + '/index.html'] = redirectHtml(ctx, p.path); });
    const norm = (x) => '/' + String(x || '').trim().replace(/^\/+|\/+$/g, '') + '/';
    (Array.isArray(ctx.m.settings.redirects) ? ctx.m.settings.redirects : []).forEach((r) => {
      if (!r || !r.from || !r.to) return;
      const from = norm(r.from).slice(1), to = norm(r.to).slice(1);
      if (from === to || from === '/') return;
      Object.keys(files).filter((f) => f.indexOf(to) === 0).forEach((f) => {
        const old = from + f.slice(to.length);
        if (files[old] || out[old]) return;
        out[old] = /(^|\/)index\.html$/.test(f) ? redirectHtml(ctx, '/' + f.replace(/index\.html$/, '')) : files[f];
      });
    });
    return out;
  }


  /* ---------- Resources: manuals, discipleship guides, Bible study outlines ---------- */
  function resourceCard(ctx, r) {
    const kind = r.hasText ? 'Read online · PDF' : (r.fileExt === 'pdf' ? 'PDF download' : r.fileExt === 'docx' || r.fileExt === 'doc' ? 'Word download' : 'Download');
    const find = [r.title, r.summary, r.category, r.collection, r.tags.join(' '), r.edition, r.chapterObj ? r.chapterObj.title : 'national'].filter(Boolean).join(' ').toLowerCase();
    return '<a class="res-card' + (r.featured ? ' res-card--star' : '') + '" href="' + ctx.url(r.path) + '" data-s="' + esc(find) + '" data-cat="' + esc(r.category) + '" data-date="' + esc(r.updated || '') + '" data-title="' + esc(r.title.toLowerCase()) + '"><div class="res-card__cover"><span class="res-card__cat">' + esc(r.collection || r.category) + '</span>' + I.doc + '<b>' + esc(r.title) + '</b>' + (r.edition ? '<small>' + esc(r.edition) + '</small>' : '') + '</div>' +
      '<div class="res-card__body">' + (r.summary ? '<p>' + esc(U.truncate(r.summary, 140)) + '</p>' : '') + '<span class="res-card__meta">' + esc(r.chapterObj ? r.chapterObj.title : 'GBMSF National') + ' · ' + kind + '</span></div></a>';
  }
  function resourcesIndex(ctx) {
    const m = ctx.m, cats = m.resourceCategories, many = m.resources.length >= 4;
    const crumbs = [{ name: 'Resources', path: '/resources/' }];
    const grid = (list, more) => '<div class="grid grid-3 snap-m"' + (more && list.length > 6 ? ' data-more="6"' : '') + '>' + list.map((r) => resourceCard(ctx, r)).join('') + '</div>';
    const tools = many ? '<div class="res-tools" data-res-tools><label class="res-search">' + I.search + '<span class="sr-only">Search resources</span><input type="search" placeholder="Search manuals, topics, tags…" autocomplete="off" data-res-q></label>' +
      (cats.length > 1 ? '<div class="chips res-chips" role="group" aria-label="Category"><button type="button" class="chip is-on" data-res-cat="">All</button>' + cats.map((c) => '<button type="button" class="chip" aria-pressed="false" data-res-cat="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' : '') +
      '<div class="res-tools__row"><span class="res-count" data-res-count aria-live="polite">' + m.resources.length + ' resources</span><label class="res-sort">Sort <select data-res-sort><option value="">Recommended</option><option value="new">Newest</option><option value="az">A to Z</option></select></label></div></div>' : '';
    const featured = m.featuredResources.length ? '<div class="res-featured" data-res-featured><h2>' + B.flame() + ' Featured</h2>' + grid(m.featuredResources.slice(0, 6)) + '</div>' : '';
    const groups = cats.map((c) => {
      const inCat = m.resources.filter((r) => r.category === c), cols = m.resourceCollections.filter((x) => x.items.some((r) => r.category === c));
      const loose = inCat.filter((r) => !r.collectionObj || !cols.includes(r.collectionObj));
      const info = m.resourceCategoryInfo[c] || {};
      return '<div class="res-group" id="' + U.slugify(c) + '" data-res-group><h2>' + esc(c) + '</h2>' + (info.blurb ? '<p class="res-blurb">' + esc(info.blurb) + '</p>' : '') +
        cols.map((x) => '<div class="res-col" data-res-group><div class="res-col__head"><div><span class="res-col__tag">Collection · ' + x.items.length + '</span><h3><a href="' + ctx.url(x.path) + '">' + esc(x.name) + '</a></h3>' + (x.blurb ? '<p>' + esc(x.blurb) + '</p>' : '') + '</div><a class="link-arrow" href="' + ctx.url(x.path) + '">Open</a></div>' + grid(x.items.filter((r) => r.category === c), true) + '</div>').join('') +
        (loose.length ? grid(loose, true) : '') + '</div>';
    }).join('');
    const body = X.pageHero(ctx, { crumbs, eyebrow: 'Resources', title: 'Grow in the <span class="hl">Word</span>', lead: 'Manuals, discipleship guides and Bible study outlines for every GBMSF member. Read them here or download a PDF.' }) +
      '<section class="section"><div class="container">' +
      (m.resources.length ? tools + featured + '<div data-res-list>' + groups + '</div><div class="empty" data-res-none hidden>Nothing matches that search. Try another word.</div>' : '<div class="empty">Resources are coming soon.</div>') +
      '</div></section>';
    return { path: '/resources/', title: 'Resources: manuals, discipleship & Bible study outlines', description: 'Free GBMSF resources: workers\' training manual, discipleship guides and Bible study outlines from Grace Bible Mission Students\' Fellowship. Read online or download as PDF.', body, nav: 'resources', crumbs,
      jsonld: m.resources.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'GBMSF resources', itemListElement: m.resources.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: ctx.abs(r.path), name: r.title })) }] : [] };
  }
  function resourceMore(ctx, r) {
    const m = ctx.m, col = r.collectionObj;
    const others = (col ? col.items : m.resources.filter((x) => x.category === r.category)).filter((x) => x !== r).slice(0, 3);
    const tags = r.tags.length ? '<div class="res-tags"><span>Topics</span>' + r.tags.map((t) => '<a class="chip" href="' + ctx.url('/resources/') + '?q=' + encodeURIComponent(t) + '">' + esc(t) + '</a>').join('') + '</div>' : '';
    if (!others.length && !tags) return '';
    return '<section class="section section--mist"><div class="container">' + tags +
      (others.length ? '<div class="section-head"><div><div class="eyebrow">' + B.flame() + (col ? 'Collection' : esc(r.category)) + '</div><h2>' + (col ? esc(col.name) : 'More like this') + '</h2></div>' + (col ? '<a class="link-arrow" href="' + ctx.url(col.path) + '">Whole collection</a>' : '<a class="link-arrow" href="' + ctx.url('/resources/') + '#' + U.slugify(r.category) + '">All ' + esc(r.category.toLowerCase()) + '</a>') + '</div><div class="grid grid-3 snap-m">' + others.map((x) => resourceCard(ctx, x)).join('') + '</div>' : '') +
      '</div></section>';
  }
  function collectionPage(ctx, x) {
    const crumbs = [{ name: 'Resources', path: '/resources/' }, { name: x.name, path: x.path }];
    const body = X.pageHero(ctx, { crumbs, eyebrow: (x.category ? x.category + ' · ' : '') + 'Collection', title: esc(x.name), lead: x.blurb ? esc(x.blurb) : x.items.length + ' resources' }) +
      '<section class="section"><div class="container"><div class="grid grid-3">' + x.items.map((r) => resourceCard(ctx, r)).join('') + '</div>' +
      '<p style="margin-top:2.5rem;text-align:center"><a class="link-arrow" href="' + ctx.url('/resources/') + '">All resources</a></p></div></section>';
    return { path: x.path, title: x.name + ': GBMSF resources', description: x.blurb || ('GBMSF ' + x.name + ': ' + x.items.map((r) => r.title).join(', ') + '.'), body, nav: 'resources', crumbs,
      jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: x.name, description: x.blurb || undefined, url: ctx.abs(x.path), hasPart: x.items.map((r) => ({ '@type': 'LearningResource', name: r.title, url: ctx.abs(r.path) })) }] };
  }
  function resourcePage(ctx, r) {
    const crumbs = [{ name: 'Resources', path: '/resources/' }, { name: r.title, path: r.path }];
    const meta = [r.edition, r.updated ? 'Updated ' + U.fmtDate(r.updated, 'full') : '', r.chapterObj ? r.chapterObj.title : ''].filter(Boolean).join(' · ');
    const dl = r.pdf ? '<a class="btn btn--lg" href="' + ctx.url(r.pdf) + '" download="' + esc(r.downloadName) + '" data-goatcounter-click="' + esc(r.pdf) + '" data-goatcounter-title="Download: ' + esc(r.title) + '">' + I.download.replace('<svg', '<svg width="20" height="20"') + ' Download ' + (r.fileExt === 'pdf' ? 'PDF' : r.fileExt === 'docx' || r.fileExt === 'doc' ? 'Word file' : 'file') + '</a>' : '';
    const toc = r.sections.length > 1 ? '<nav class="res-toc" aria-label="Contents"><details open><summary>Contents</summary><ol>' + r.sections.map((x) => '<li><a href="#' + x.id + '">' + esc(x.title) + '</a></li>').join('') + '</ol></details></nav>' : '';
    const past = r.pastEditions.length ? '<div class="res-past"><h3>Earlier editions</h3><ul>' + r.pastEditions.map((e) => '<li><a href="' + ctx.media(e.file) + '" download>' + esc(e.edition || 'Earlier edition') + (e.date ? ' · ' + U.fmtDate(e.date, 'full') : '') + '</a></li>').join('') + '</ul></div>' : '';
    const body = X.pageHero(ctx, { crumbs, eyebrow: (r.collection ? r.collection : r.category) + (r.chapterObj ? ' · ' + r.chapterObj.shortName : ''), title: esc(r.title), lead: (r.summary ? esc(r.summary) : '') + (meta ? '<span class="res-meta">' + esc(meta) + '</span>' : ''), actions: dl ? '<div class="pagehead-actions">' + dl + '</div>' : '' }) +
      '<section class="section"><div class="container">' +
      (r.hasText ? '<div class="res-layout' + (toc ? '' : ' res-layout--single') + '">' + toc + '<article class="prose res-body" id="read">' + ctx.md(r.body) + (dl ? '<div class="res-end">' + dl + '</div>' : '') + past + '</article></div>'
        : '<div class="container--narrow" style="margin-inline:auto">' + (r.about ? '<div class="prose">' + ctx.md(r.about) + '</div>' : '') + (dl ? '<div class="res-end">' + dl + '</div>' : '<div class="empty">The file will be available soon.</div>') + past + '</div>') +
      '</div></section>' + resourceMore(ctx, r) + X.nextRow(ctx, [['Find your fellowship', '/chapters/'], ['All resources', '/resources/']]);
    const ld = [{ '@context': 'https://schema.org', '@type': 'LearningResource', name: r.title, description: r.summary || undefined, url: ctx.abs(r.path), learningResourceType: r.category, inLanguage: 'en-NG', isAccessibleForFree: true, version: r.edition || undefined, dateModified: r.updated || undefined, publisher: { '@id': ORG_ID(ctx) }, author: r.chapterObj ? { '@id': ctx.abs(r.chapterObj.path) + '#chapter' } : { '@id': ORG_ID(ctx) }, encoding: r.pdf ? { '@type': 'MediaObject', contentUrl: ctx.abs(r.pdf), encodingFormat: r.fileExt === 'pdf' ? 'application/pdf' : undefined } : undefined, hasPart: r.sections.length ? r.sections.map((x) => ({ '@type': 'CreativeWork', name: x.title, url: ctx.abs(r.path) + '#' + x.id })) : undefined }];
    return { path: r.path, title: r.title + (r.edition ? ' (' + r.edition + ')' : ''), description: r.summary || ('GBMSF ' + r.category.toLowerCase() + ': ' + r.title + '. Read online or download.'), body, nav: 'resources', crumbs, jsonld: ld, ogKey: 'resource-' + r.slug, image: r.cover || '' };
  }
  /* Standalone, print-ready HTML for the branded PDF. The build turns it into <slug>.pdf with Chrome. */
  function resourcePrint(ctx, r) {
    const s = ctx.m.settings, org = r.chapterObj ? r.chapterObj.title : 'Grace Bible Mission Students\' Fellowship';
    const runTitle = (r.title + (r.edition ? ' · ' + r.edition : '')).replace(/["\\]/g, '');
    const css = '@page{size:A4;margin:22mm 18mm 20mm;@top-left{content:"GBMSF";font:800 8.5pt "Manrope Variable",sans-serif;color:#1B1464;letter-spacing:.12em}@top-right{content:"' + runTitle + '";font:600 8pt "Manrope Variable",sans-serif;color:#6b6b8a}@bottom-center{content:counter(page);font:700 9pt "Manrope Variable",sans-serif;color:#1B1464}@bottom-right{content:"' + String(s.siteUrl || '').replace(/^https?:\/\//, '') + '";font:600 7.5pt "Manrope Variable",sans-serif;color:#9a9ab0}}' +
      '@page cover{margin:0;@top-left{content:none}@top-right{content:none}@bottom-center{content:none}@bottom-right{content:none}}' +
      'html{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font:10.5pt/1.6 "Manrope Variable",sans-serif;color:#1d1d35}' +
      '.cover{page:cover;height:297mm;width:210mm;box-sizing:border-box;padding:24mm 20mm 0;background:radial-gradient(120% 80% at 90% 0%,#2a2398 0%,#1B1464 55%,#100c45 100%);color:#fff;position:relative;overflow:hidden;display:flex;flex-direction:column;break-after:page}' +
      '.cover__logo svg{height:24mm;width:auto}.cover__cat{margin-top:44mm;font:800 10pt "Manrope Variable",sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#FFD35D}' +
      '.cover h1{font:900 34pt/1.05 "Outfit Variable",sans-serif;margin:5mm 0 6mm;letter-spacing:-.01em}.cover p{font:400 12.5pt/1.5 "Manrope Variable",sans-serif;color:rgba(255,255,255,.82);max-width:140mm;margin:0}' +
      '.cover__ed{margin-top:9mm;display:inline-block;padding:2.2mm 5mm;border-radius:99px;background:#F60700;font:800 9.5pt "Manrope Variable",sans-serif;align-self:flex-start}' +
      '.cover__foot{margin-top:auto;padding-bottom:40mm;font:600 9.5pt "Manrope Variable",sans-serif;color:rgba(255,255,255,.75)}.cover__foot b{color:#fff;display:block;font-size:11pt}' +
      '.cover__flames{position:absolute;left:0;right:0;bottom:0;height:30mm;background-image:var(--flames-white);background-size:auto 100%;background-repeat:repeat-x;opacity:.95}' +
      '.cover__mark{position:absolute;right:-30mm;top:70mm;opacity:.07}.cover__mark svg{width:150mm;height:auto}' +
      '.toc{break-after:page}.toc h2,.doc h2{font:900 20pt/1.15 "Outfit Variable",sans-serif;color:#1B1464;margin:0 0 6mm}.toc ol{padding:0;margin:0;list-style:none;counter-reset:t}.toc li{counter-increment:t;display:flex;gap:4mm;padding:3mm 0;border-bottom:1px solid #e6e6f0;font:700 11.5pt "Manrope Variable",sans-serif;color:#1B1464}.toc li:before{content:counter(t,decimal-leading-zero);color:#F60700;min-width:9mm}' +
      '.toc__note{margin-top:10mm;font-size:9.5pt;color:#6b6b8a}' +
      '.doc h2{break-before:page;padding-top:2mm;border-top:3mm solid #F60700;padding-top:6mm}.doc h2:first-child{break-before:auto}.doc h3{font:800 13.5pt/1.25 "Manrope Variable",sans-serif;color:#1B1464;margin:7mm 0 2mm;break-after:avoid}.doc h4{font:800 11pt "Manrope Variable",sans-serif;color:#024AA4;margin:5mm 0 1mm;break-after:avoid}' +
      '.doc p{margin:0 0 3mm;orphans:3;widows:3}.doc ul,.doc ol{margin:0 0 3mm;padding-left:6mm}.doc li{margin:0 0 1.2mm}.doc li::marker{color:#F60700;font-weight:700}' +
      '.doc blockquote{margin:4mm 0;padding:3mm 5mm;background:#f1f0fb;border-left:1.5mm solid #1B1464;border-radius:0 3mm 3mm 0;color:#1B1464;font-style:italic;break-inside:avoid}.doc blockquote p:last-child{margin:0}' +
      '.doc strong{color:#1B1464}.doc img{max-width:100%;border-radius:3mm}.doc hr{border:0;border-top:1px solid #dcdcea;margin:6mm 0}.doc a{color:#024AA4}.doc .embed{display:none}' +
      '.end{break-before:avoid;break-inside:avoid;page-break-inside:avoid;margin-top:12mm;padding:6mm;border-radius:4mm;background:#1B1464;color:#fff;text-align:center;font:600 9.5pt "Manrope Variable",sans-serif}.end b{display:block;font-size:12pt;color:#FFD35D;margin-bottom:1mm}.doc img,.doc li,.doc tr{break-inside:avoid}.doc hr{break-after:page;border:0;margin:0;height:0}';
    const toc = r.sections.length > 1 ? '<section class="toc"><h2>Contents</h2><ol>' + r.sections.map((x) => '<li>' + esc(x.title) + '</li>').join('') + '</ol><p class="toc__note">' + esc(r.edition || '') + (r.updated ? (r.edition ? ' · ' : '') + 'Last updated ' + U.fmtDate(r.updated, 'full') : '') + '. The latest version is always at ' + esc(ctx.abs(r.path).replace(/^https?:\/\//, '')) + '</p></section>' : '';
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + esc(r.title) + '</title><style>' + (ctx.ogCss || '') + css + '</style></head><body>' +
      '<section class="cover"><div class="cover__mark">' + B.mark('reverse') + '</div><div class="cover__logo">' + (r.chapterObj ? B.chapterLockup(r.chapterObj.label, 'reverse') : B.horizontal('reverse')) + '</div>' +
      '<div class="cover__cat">' + esc(r.category) + '</div><h1>' + esc(r.title) + '</h1>' + (r.summary ? '<p>' + esc(r.summary) + '</p>' : '') + (r.edition ? '<span class="cover__ed">' + esc(r.edition) + '</span>' : '') +
      '<div class="cover__foot"><b>' + esc(org) + '</b>' + esc(s.motto ? s.motto + ' · ' : '') + esc(String(s.siteUrl || '').replace(/^https?:\/\//, '')) + '</div><div class="cover__flames"></div></section>' +
      toc + '<main class="doc">' + ctx.md(r.body) + '<div class="end"><b>' + esc(s.motto || 'Jesus Army!') + '</b>' + esc(org) + ' · ' + esc(ctx.abs(r.path).replace(/^https?:\/\//, '')) + '</div></main></body></html>';
  }

  function allPages(ctx) {
    const m = ctx.m;
    let pages = [home(ctx), about(ctx), beliefs(ctx), chaptersPage(ctx), leadership(ctx), eventsPage(ctx), blogIndex(ctx), contactPage(ctx), brandPage(ctx), notFound(ctx)];
    if (m.settings.hymnsOn) pages.push(hymnsPage(ctx));
    pages = pages.concat(nationalSessions(ctx), coordinatorsPages(ctx), peoplePages(ctx));
    m.chapters.forEach((c) => { pages.push(chapterPage(ctx, c), chapterServices(ctx, c), blogIndex(ctx, c), chapterKit(ctx, c)); pages = pages.concat(chapterExecs(ctx, c)); });
    (m.universities || []).forEach((u) => pages.push(universityPage(ctx, u)));
    if (m.resources.length) { pages.push(resourcesIndex(ctx)); m.resources.forEach((r) => pages.push(resourcePage(ctx, r))); m.resourceCollections.forEach((x) => pages.push(collectionPage(ctx, x))); }
    m.events.forEach((e) => pages.push(eventPage(ctx, e)));
    m.posts.forEach((p) => pages.push(postPage(ctx, p)));
    return pages;
  }


  /* ---------- Add to calendar: .ics files (events = one event; chapters = weekly meetings feed) ---------- */
  const CAL = (function () {
    const icsEsc = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const fold = (line) => { const out = []; while (line.length > 74) { out.push(line.slice(0, 74)); line = ' ' + line.slice(74); } out.push(line); return out.join('\r\n'); };
    const pad = (n) => String(n).padStart(2, '0');
    const okTime = (t) => /^\d{1,2}:\d{2}/.test(t || '');
    /* Lagos is UTC+1 all year, so a local date + time becomes UTC by taking off one hour. */
    function utc(date, time, addHours) {
      const [y, mo, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number);
      const x = new Date(Date.UTC(y, mo - 1, d, h - 1 + (addHours || 0), mi));
      return x.getUTCFullYear() + pad(x.getUTCMonth() + 1) + pad(x.getUTCDate()) + 'T' + pad(x.getUTCHours()) + pad(x.getUTCMinutes()) + '00Z';
    }
    const ymd = (date) => date.replace(/-/g, '');
    function nextDay(date) { const [y, mo, d] = date.split('-').map(Number); const x = new Date(Date.UTC(y, mo - 1, d + 1)); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); }
    /* {start, end} in ICS form, plus the Google Calendar "dates" value */
    function span(date, endDate, time, hours, endTime) {
      if (okTime(time) && (!endDate || endDate === date)) { const a = utc(date, time), b = okTime(endTime) && endTime > time ? utc(date, endTime) : utc(date, time, hours || 2); return { start: 'DTSTART:' + a, end: 'DTEND:' + b, g: a + '/' + b }; }
      const last = nextDay(endDate && endDate > date ? endDate : date);
      return { start: 'DTSTART;VALUE=DATE:' + ymd(date), end: 'DTEND;VALUE=DATE:' + ymd(last), g: ymd(date) + '/' + ymd(last) };
    }
    function file(name, events) {
      const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
      const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GBMSF//Website//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEsc(name), 'X-WR-TIMEZONE:Africa/Lagos', 'REFRESH-INTERVAL;VALUE=DURATION:P1D', 'X-PUBLISHED-TTL:P1D'];
      events.forEach((e) => { lines.push('BEGIN:VEVENT', 'UID:' + e.uid, 'DTSTAMP:' + stamp, e.when.start, e.when.end); if (e.rrule) lines.push('RRULE:' + e.rrule); (e.exdates || []).forEach((x) => lines.push(x)); if (e.status) lines.push('STATUS:' + e.status); lines.push('SUMMARY:' + icsEsc(e.title)); if (e.location) lines.push('LOCATION:' + icsEsc(e.location)); if (e.description) lines.push('DESCRIPTION:' + icsEsc(e.description)); if (e.url) lines.push('URL:' + e.url); lines.push('END:VEVENT'); });
      lines.push('END:VCALENDAR');
      return lines.map(fold).join('\r\n') + '\r\n';
    }
    const DAY = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
    const RR = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    function firstOn(today, day) { const [y, mo, d] = today.split('-').map(Number); const x = new Date(Date.UTC(y, mo - 1, d)); x.setUTCDate(x.getUTCDate() + ((DAY[day] - x.getUTCDay() + 7) % 7)); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); }
    /* EXDATE lines for weeks a weekly meeting is not holding (same form as its DTSTART) */
    function exdates(dates, time) { return dates.map((d) => okTime(time) ? 'EXDATE:' + utc(d, time) : 'EXDATE;VALUE=DATE:' + ymd(d)); }
    return { span, file, firstOn, exdates, DAY, RR };
  })();
  const host = (ctx) => { try { return new URL(ctx.m.settings.siteUrl).hostname; } catch (e) { return 'gbmsf.org'; } };
  const mapsQ = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  const isNational = (e) => !e.chapter || e.chapter === 'national';
  /* One calendar entry for an event: venue as the location, map + online link in the notes. */
  function eventEntry(ctx, e) {
    if (!e.date) return null;
    const when = CAL.span(e.date, e.endDate, e.time, 3, e.endTime);
    const place = [e.venue, e.address].filter((x) => x && !/to be announced/i.test(x)).join(', ');
    const online = e.onlineLink && /^https?:\/\//.test(e.onlineLink) ? e.onlineLink : '';
    const physical = place && !/^online$/i.test(String(e.venue || '').trim());
    const location = physical ? place : (online || place);
    const who = e.chapterObj ? e.chapterObj.title : 'GBMSF National';
    const description = [e.summary, online ? 'Join online: ' + online : '', physical ? 'Map: ' + mapsQ(place) : '', 'Details: ' + ctx.abs(e.path), '(' + who + ')'].filter(Boolean).join('\n\n');
    return { uid: 'event-' + e.slug + '@' + host(ctx), when, title: (e.cancelled ? 'Cancelled: ' : '') + e.title, status: e.cancelled ? 'CANCELLED' : '', location, description: (e.cancelled && e.cancelReason ? 'Cancelled: ' + e.cancelReason + '\n\n' : '') + description, url: online || ctx.abs(e.path) };
  }
  function eventCal(ctx, e) {
    const ev = eventEntry(ctx, e); if (!ev) return null;
    const gcal = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title) + '&dates=' + ev.when.g + '&details=' + encodeURIComponent(ev.description) + (ev.location ? '&location=' + encodeURIComponent(ev.location) : '');
    return { path: e.path + 'event.ics', ics: CAL.file(e.title, [ev]), gcal };
  }
  /* National calendar: national events only. Anyone can follow it. */
  function nationalCal(ctx) {
    const evs = ctx.m.events.filter(isNational).map((e) => eventEntry(ctx, e)).filter(Boolean);
    return { path: '/events/calendar.ics', ics: CAL.file('GBMSF National', evs), count: evs.length };
  }
  /* Chapter calendar: every date of this chapter's programmes + its one-offs + national programmes, so one follow covers everything.
     Each date is its own entry, so a changed time, venue or topic, or a cancellation, shows on people's phones. */
  function chapterCal(ctx, c) {
    const v = c.venue || {};
    const place = [v.name && !/to be confirmed/i.test(v.name) ? v.name : '', v.address].filter(Boolean).join(', ');
    const map = v.mapLink || (typeof v.lat === 'number' && typeof v.lng === 'number' && !v.approximate ? mapsQ(v.lat + ',' + v.lng) : (place ? mapsQ(place) : ''));
    const evs = ctx.m.events.filter((e) => e.chapter === c.slug || isNational(e));
    const occ = G.calendar.occurrences(c, { from: U.addDays(ctx.m.today, -28), to: c.horizon, events: evs, today: ctx.m.today });
    const out = occ.map((o) => {
      if (o.kind === 'event') return eventEntry(ctx, o.event);
      const online = o.link && /^https?:\/\//.test(o.link) ? o.link : '';
      const own = [o.venue, o.address].filter(Boolean).join(', ');
      return { uid: 'gbmsf-' + c.slug + '-' + o.key.replace(/[^a-z0-9-]+/gi, '-') + '@' + host(ctx), when: CAL.span(o.date, '', o.time, 2, o.endTime), status: o.cancelled ? 'CANCELLED' : '',
        title: (o.cancelled ? 'Cancelled: ' : '') + 'GBMSF ' + c.shortName + ': ' + o.title + (o.topic ? ' · ' + o.topic : ''), location: own || place || online,
        description: [o.cancelled && o.reason ? 'Cancelled: ' + o.reason : '', o.preacher ? 'Minister: ' + o.preacher : '', o.bibleText, online ? 'Join online: ' + online : '', !own && map ? 'Map: ' + map : (own ? 'Map: ' + mapsQ(own) : ''), 'Calendar: ' + ctx.abs(c.path + 'services/')].filter(Boolean).join('\n\n'), url: online || ctx.abs(c.path + 'services/') };
    }).filter(Boolean);
    if (!out.length) return null;
    return { path: c.path + 'calendar.ics', ics: CAL.file('GBMSF ' + c.shortName, out) };
  }
  /* One weekly programme: day and time (with end), its own venue if different, and dates it is not holding in the next 6 weeks */
  function weeklyRow(ctx, c, x) {
    const when = (x.day ? x.day + 's' : 'Day TBC') + (x.time ? ' · ' + U.fmtTimes(x.time, x.endTime) : ' · time TBC');
    const lim = U.addDays(ctx.m.today, 42);
    const offs = (c.upcoming || []).filter((o) => o.meetingId === x.id && o.cancelled && o.date <= lim);
    const p = c.periods && G.calendar.offOn(c, ctx.m.today, c.periods);
    const state = x.paused ? 'Paused for now' + (x.pauseNote ? ' (' + x.pauseNote + ')' : '') : p && (p.keep || []).indexOf(x.id) >= 0 ? 'Still holding' + (p.note ? ' (' + p.note + ')' : '') : '';
    return '<div class="weekly__row"><span>' + esc(x.title) + (x.venue ? '<small class="weekly__venue">' + I.pin + esc(x.venue) + '</small>' : '') + '</span><span>' + esc(when) + '</span>' +
      (state ? '<span class="weekly__off"><b>' + esc(state) + '</b></span>' : '') +
      (offs.length ? '<span class="weekly__off">' + offs.map((o) => '<b data-d="' + esc(o.date) + '">Not holding ' + esc(U.weekday(o.date).slice(0, 3) + ' ' + U.fmtDate(o.date, 'dm')) + (o.reason ? ' (' + esc(o.reason) + ')' : '') + '</b>').join('') + '</span>' : '') + '</div>';
  }
  const calLink = (ctx, href, kind, gcal, label) => '<a class="cal-link" href="' + ctx.url(href) + '" download data-cal="' + kind + '"' + (gcal ? ' data-gcal="' + esc(gcal) + '"' : '') + '>' + I.calendar + '<span>' + label + '</span></a>';

  /* ---------- Short links (1.47.0): /link/<slug>/ shows a share preview, counts the visit, then opens the target ---------- */
  function linkKicker(l) { return l.kicker || (l.chapterObj ? l.chapterObj.title : 'GBMSF'); }
  function linkHtml(ctx, l) {
    const s = ctx.m.settings, to = l.to, abs = ctx.abs(l.path);
    const img = l.image ? (/^https?:/.test(l.image) ? l.image : ctx.abs('/' + l.image.replace(/^\/+/, ''))) : ctx.abs('/assets/og/link-' + l.slug + '.png');
    const desc = l.description || (linkKicker(l) + ' · ' + s.siteName);
    const gc = X.gcCode ? X.gcCode(ctx) : '';
    let host = ''; try { host = new URL(to).hostname.replace(/^www\./, ''); } catch (e) { host = to; }
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + esc(l.title) + '</title><meta name="description" content="' + esc(U.truncate(desc, 165)) + '"><meta name="robots" content="noindex">' +
      '<link rel="canonical" href="' + esc(abs) + '"><meta name="theme-color" content="#1B1464">' +
      '<meta property="og:type" content="website"><meta property="og:site_name" content="' + esc(s.shortName) + '"><meta property="og:url" content="' + esc(abs) + '">' +
      '<meta property="og:title" content="' + esc(l.title) + '"><meta property="og:description" content="' + esc(U.truncate(desc, 200)) + '">' +
      '<meta property="og:image" content="' + esc(img) + '">' + (l.image ? '' : '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">') + '<meta property="og:image:alt" content="' + esc(l.title) + '">' +
      '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + esc(l.title) + '"><meta name="twitter:description" content="' + esc(U.truncate(desc, 200)) + '"><meta name="twitter:image" content="' + esc(img) + '">' +
      '<link rel="icon" href="' + ctx.url('/favicon.ico') + '" sizes="48x48"><link rel="icon" href="' + ctx.url('/favicon.svg') + '" type="image/svg+xml">' +
      '<noscript><meta http-equiv="refresh" content="0; url=' + esc(to) + '"></noscript>' +
      '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#1B1464;color:#fff;font:600 17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;padding:24px;box-sizing:border-box}.b{max-width:420px}.m{width:54px;margin:0 auto 18px}.m svg{width:100%;height:auto}h1{font-size:22px;margin:0 0 6px}a{color:#FFD35D}</style></head>' +
      '<body><div class="b"><div class="m">' + B.mark('reverse') + '</div><h1>' + esc(l.title) + '</h1><p>Opening ' + esc(host) + '…</p><p><a href="' + esc(to) + '">Tap here if nothing happens</a></p></div>' +
      '<script>(function(){var to=' + JSON.stringify(to).replace(/</g, '\\u003c') + ',d=0;function go(){if(!d){d=1;location.replace(to);}}' +
      (gc && !ctx.preview ? 'try{var i=new Image();i.onload=i.onerror=go;i.src="https://' + gc + '.goatcounter.com/count?p="+encodeURIComponent(' + JSON.stringify(l.path) + ')+"&t="+encodeURIComponent(' + JSON.stringify(l.title).replace(/</g, '\\u003c') + ')+"&r="+encodeURIComponent(document.referrer)+"&rnd="+Math.random().toString(36).slice(2);setTimeout(go,900);}catch(e){go();}' : 'go();') +
      '})();</script></body></html>';
  }
  function linkFiles(ctx) {
    const out = {};
    ctx.m.links.forEach((l) => { out['link/' + l.slug + '/index.html'] = linkHtml(ctx, l); });
    out['link/index.html'] = redirectHtml(ctx, '/');
    return out;
  }

  function buildSite(raw, opts) {
    opts = opts || {};
    const m = G.model.prepare(raw, opts);
    const ctx = X.makeCtx(m, opts);
    if (opts.inlineCss) ctx.inlineCss = opts.inlineCss;
    if (opts.inlineJs) ctx.inlineJs = opts.inlineJs;
    if (opts.previewScript) ctx.previewScript = opts.previewScript;
    ctx.ogCss = opts.ogCss || '';
    const pages = allPages(ctx);
    const files = {};
    pages.forEach((p) => { files[p.file || (p.path.replace(/^\//, '') + 'index.html')] = X.layout(ctx, p); });
    Object.assign(files, campusRedirects(ctx, pages));
    const scan = G.scan ? G.scan.build(ctx, raw.scan) : { files: {}, paths: [] };
    Object.assign(files, scan.files);
    Object.assign(files, linkFiles(ctx));
    if (!opts.pagesOnly) {
      m.events.forEach((e) => { const k = eventCal(ctx, e); if (k) files[k.path.replace(/^\//, '')] = k.ics; });
      m.chapters.forEach((c) => { const k = chapterCal(ctx, c); if (!k) return; files[k.path.replace(/^\//, '')] = k.ics; const old = c.oldPath.replace(/^\//, '') + 'calendar.ics'; if (c.path !== c.oldPath && !files[old]) files[old] = k.ics; });
      files['events/calendar.ics'] = nationalCal(ctx).ics;
      files['robots.txt'] = robots(ctx);
      files['llms.txt'] = llms(ctx);
      files['sitemap.xml'] = sitemap(ctx, pages);
      files['feed.xml'] = feed(ctx);
      files['site.webmanifest'] = manifest(ctx);
      files['assets/css/brand.css'] = brandCss();
      Object.assign(files, brandFiles(m));
      try { const host = new URL(m.settings.siteUrl).hostname; if (!/github\.io$/.test(host) && !m.basePath) files['CNAME'] = host + '\n'; } catch (e) { /* ignore */ }
      files['.nojekyll'] = '';
    }
    Object.assign(files, settingsRedirects(ctx, pages, files));
    const prints = {}; if (opts.ogCss) m.resources.filter((r) => r.hasText).forEach((r) => { prints[r.slug] = resourcePrint(ctx, r); });
    return { files, pages, scanPaths: scan.paths, model: m, ctx, ogCards: opts.pagesOnly ? {} : ogCards(ctx, pages), prints };
  }

  G.pages = { ogCard, linkHtml, buildSite, brandCss, robots, llms, kitFiles };
  G.buildSite = buildSite;
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
