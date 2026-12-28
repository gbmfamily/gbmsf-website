/* Turns the raw content files into the data the pages need (sorting, splitting past/upcoming, URLs). */
(function (G) {
  'use strict';
  const U = G.util;

  /* Every photo slot on the site, with the exact picture wanted. Used by placeholders and docs/SHOT-LIST.md */
  const SHOTS = {
    'home-hero': { size: '1600 × 1580 px (square-ish, cropped into the shield shape)', want: 'Worship moment: students singing with hands raised in a Sunday service, faces visible and lit, shot from the front-side at eye level. Keep the main faces in the centre.' },
    'home-story': { size: '1600 × 1000 px (landscape)', want: 'Big group photo from a national programme: members from several chapters together outdoors, smiling, wearing GBMSF shirts if possible.' },
    'chapter-hero': { size: '1600 × 1580 px (square-ish, shield crop)', want: 'This chapter in action: a lively Sunday service or fellowship moment on this campus. Several people, real energy, faces visible.' },
    'chapter-venue': { size: '1200 × 900 px (landscape)', want: 'The meeting venue from the outside, with the entrance clearly visible, so a first-timer can recognise it. Daylight, include any signboard.' },
    'coordinator': { size: '1200 × 1500 px (portrait 4:5)', want: 'Portrait of the National Coordinator, chest up, looking at the camera, warm smile, plain or softly blurred background. Formal or smart-casual.' },
    'patron': { size: '1200 × 1500 px (portrait 4:5)', want: 'Portrait of the General Overseer, chest up, looking at the camera, plain or softly blurred background.' },
    'president': { size: '1200 × 1500 px (portrait 4:5)', want: 'Portrait of the National President, chest up, looking at the camera, confident smile. A GBMSF shirt or smart outfit, plain or softly blurred background (same style as the coordinator photo).' },
    'past-coordinator': { size: '1000 × 1000 px (square)', want: 'Portrait of the former National Coordinator, chest up, facing the camera. An older photo from their years of service is fine.' },
    'executive': { size: '1000 × 1250 px (portrait 4:5)', want: 'Head-and-shoulders portrait of this executive, facing the camera and smiling. Use the same plain background (white, navy or blue wall) for the whole team so the grid looks uniform.' },
    'exec-group': { size: '1600 × 1000 px (landscape)', want: 'Group photo of the whole executive team for this academic session, standing together, ideally in matching GBMSF shirts.' },
    'event': { size: '1600 × 1000 px (landscape), or the official flyer at 1080 × 1350 px', want: 'The official event flyer, or a strong photo from a previous edition of this programme.' },
    'post': { size: '1600 × 900 px (landscape 16:9)', want: 'A photo that matches the story: the event, people or place the article is about. No text on the image.' }
  };

  const types = { campus: { label: 'Campus Fellowship', short: 'Campus' }, cell: { label: 'Cell Fellowship', short: 'Cell' } };


  /* Chapter names follow the constitution (7.4.4): "GBMSF <short name>", plus the campus or town when the
     university has more than one campus ("GBMSF UNIOSUN Osogbo"). A chapter with a Campus filled in, or
     two chapters sharing a short name, make that university a hub: /uniosun/ is the home for all its
     fellowships and each campus lives at /uniosun/<campus>/. A university with one campus keeps /<slug>/. */
  function campusInfo(list) {
    const out = {}, groups = {};
    (list || []).filter((c) => c && c.slug).forEach((c) => {
      const short = String(c.shortName || c.slug).trim(), g = U.slugify(short) || c.slug;
      (groups[g] = groups[g] || []).push(c);
    });
    Object.keys(groups).forEach((g) => {
      const members = groups[g], multi = members.length > 1 || members.some((c) => String(c.campus || '').trim());
      const used = {};
      members.forEach((c) => {
        const short = String(c.shortName || c.slug).trim(), campus = String(c.campus || '').trim();
        let campusSlug = U.slugify(campus || (multi ? c.slug.replace(new RegExp('^' + g + '-?'), '') || 'main' : ''));
        if (multi && used[campusSlug]) campusSlug = U.slugify(c.slug);
        used[campusSlug] = 1;
        out[c.slug] = { uniShort: short, campus, multi, groupSlug: g, campusSlug, count: members.length,
          shortName: campus ? short + ' ' + campus : short,
          path: multi ? '/' + g + '/' + campusSlug + '/' : '/' + c.slug + '/' };
      });
    });
    return out;
  }
  /* Logo line under "GBMSF" (agreed 2026-12-10, 1.36.0): the word after the institution follows the fellowship type.
     Cell fellowship: "FUTA CELL". Campus fellowship at an institution with several campuses: institution + campus,
     no extra word ("UNIOSUN OSOGBO"). Campus fellowship at a single-campus institution: "LAUTECH CHAPTER".
     Older automatic lines ("LAUTECH", "FUTA", "X CHAPTER", "X CELL") become the right one; any other label
     typed in the console is kept. */
  function chapterLabel(c, short, campus) {
    const label = String(c.label || '').trim().replace(/\s+/g, ' ').toUpperCase(), S = String(short || c.shortName || '').trim().toUpperCase();
    const base = (S + (campus ? ' ' + campus : '')).toUpperCase();
    const auto = c.type === 'cell' ? base + ' CELL' : campus ? base : base + ' CHAPTER';
    const old = [S, S + ' CHAPTER', S + ' CELL', base, base + ' CHAPTER', base + ' CELL'];
    return !label || old.indexOf(label) >= 0 ? auto : label;
  }
  function universityName(c) { return String(c.university || '').trim() || String(c.name || c.shortName || '').split(',')[0].trim(); }

  /* One shared list of universities: those added in the console (settings.universities) plus every
     university that has a GBMSF fellowship. Executives and chapters pick from it. */
  const ukey = (s) => String(s || '').trim().toLowerCase();
  function findUni(list, v) { const k = ukey(v); return k ? (list || []).find((u) => ukey(u.short) === k || ukey(u.name) === k) || null : null; }
  function resolveUniName(c, saved) { const v = String(c.university || '').trim(); if (v) { const u = findUni(saved, v); return u ? u.name : v; } return universityName(c); }
  function uniList(settings, chapters) {
    const saved = ((settings && settings.universities) || []).filter((u) => u && (u.short || u.name));
    const out = saved.map((u) => ({ short: String(u.short || u.name).trim(), name: String(u.name || u.short).trim(), state: u.state || '', hasFellowship: false }));
    (chapters || []).forEach((c) => {
      if (!c) return;
      const name = resolveUniName(c, saved), short = String(c.shortName || '').trim();
      const e = findUni(out, name) || findUni(out, short);
      if (e) { e.hasFellowship = true; return; }
      out.push({ short: short || name, name: name || short, state: c.state || '', hasFellowship: true });
    });
    return out.sort((a, b) => a.short.localeCompare(b.short));
  }

  function chapterTitle(c) { return 'GBMSF ' + c.shortName; }

  function sortSessions(list) { return (list || []).slice().sort((a, b) => U.sessionKey(b.session) - U.sessionKey(a.session)); }
  /* An incoming team stays hidden until its "takes office on" date (or until it is ticked as current). */
  function isIncoming(s, list, today) {
    if (s.startsOn) return s.startsOn > today;
    if (s.current) return false;
    const flagged = (list || []).filter((x) => x.current && !(x.startsOn && x.startsOn > today)).map((x) => U.sessionKey(x.session));
    return flagged.length ? U.sessionKey(s.session) > Math.max.apply(null, flagged) : false;
  }
  function liveSessions(list, today) { return sortSessions(list).filter((s) => !isIncoming(s, list, today)); }
  function currentSession(list, today) {
    const s = today ? liveSessions(list, today) : sortSessions(list);
    return s.find((x) => x.current || (today && x.startsOn && x.startsOn <= today)) || s[0] || null;
  }
  const filled = (members) => (members || []).filter((m) => m && String(m.name || '').trim());
  /* Office rows with their person's details filled in (people.js); rows with no name are vacant and not shown */
  const team = (members, PI) => (members || []).filter(Boolean).map((r) => G.people.resolve(r, PI.byId)).filter((m) => String(m.name || '').trim());
  /* Join everyone's roles up (1.35.0): the same person on several teams or sessions is one person.
     Each row gets `also` (their other roles in the same session), `isMain` and `path` (profile page);
     each session gets `persons` (each person once, at their main role). Returns the profile list.
     `standing` (1.55.0) = patrons, advisers, mentors, coordinators: rows with office, where, teamPath, session (years) and now. */
  function linkPeople(teams, PI, standing) {
    const roles = {}, stands = {};
    (standing || []).forEach((r) => {
      r.standing = true; r.whereLabel = r.where ? r.where.title : '';
      const id = G.people.who(r); if (!id) return;
      (stands[id] = stands[id] || []).push(r); roles[id] = roles[id] || [];
    });
    teams.forEach((t) => t.s.people.forEach((p, i) => {
      p.session = t.s.session; p.sessionSlug = t.s.slug; p.where = t.where; p.teamPath = t.path; p.order = i; p.teamCurrent = !!t.s.current;
      p.whereLabel = t.where ? t.where.title : 'National';
      const id = G.people.who(p);
      if (id) (roles[id] = roles[id] || []).push(p);
    }));
    const profiles = [];
    Object.keys(roles).forEach((id) => {
      const rs = roles[id], person = PI.byId[id], st = stands[id] || [], stNow = st.filter((r) => r.now);
      const own = st.find((r) => r.ownPath); // a National Coordinator already has a profile page: it is their one page
      const path = own ? own.ownPath : '/people/' + id + '/';
      const bySess = {};
      rs.forEach((r) => { (bySess[U.sessionKey(r.session) + '|' + r.session] = bySess[U.sessionKey(r.session) + '|' + r.session] || []).push(r); });
      Object.keys(bySess).forEach((k) => {
        const list = bySess[k].sort((a, b) => (a.where ? 1 : 0) - (b.where ? 1 : 0) || a.order - b.order); // national first, then team order
        const main = list.find((r) => r.main) || list[0];
        list.forEach((r) => { r.isMain = r === main; r.path = path; r.also = list.filter((x) => x !== r).map((x) => ({ office: x.office, where: x.where === r.where ? '' : x.whereLabel })); });
      });
      /* Roles held today, on teams and standing, show as "Also …" beside each other */
      const mention = (x, r) => ({ office: x.office, where: !x.whereLabel || x.where === r.where ? '' : x.whereLabel });
      rs.filter((r) => r.teamCurrent).forEach((r) => { r.also = r.also.concat(stNow.map((x) => mention(x, r))); });
      st.forEach((r) => { r.path = path; r.also = r.now ? stNow.concat(rs.filter((x) => x.teamCurrent)).filter((x) => x !== r).map((x) => mention(x, r)) : []; });
      const sorted = rs.slice().sort((a, b) => U.sessionKey(b.session) - U.sessionKey(a.session) || (a.isMain ? -1 : 0) - (b.isMain ? -1 : 0) || (a.where ? 1 : 0) - (b.where ? 1 : 0) || a.order - b.order);
      const latest = sorted[0] || st[0];
      const all = sorted.concat(st).map((r, i) => ({ r, i, k: r.standing ? (r.now ? 9999 : U.sessionKey(r.to) || U.sessionKey(r.from)) : U.sessionKey(r.session) })).sort((a, b) => b.k - a.k || a.i - b.i).map((x) => x.r);
      const teamMain = sorted.find((r) => r.isMain && r.session === latest.session);
      const main = stNow.find((r) => !r.where) || (teamMain && teamMain.teamCurrent ? teamMain : null) || stNow[0] || (all[0].standing ? all[0] : teamMain) || latest;
      const homeCh = person.chapter && person.chapter !== 'national' ? person.chapter : (sorted.find((r) => r.where) || {}).where;
      profiles.push({ id, path, name: person.name, title: person.title || '', photo: ((main.now || main.teamCurrent) && main.photo) || person.photo || main.photo || '', course: person.course || '', university: person.university || '', bio: person.bio || '', link: person.link || '',
        chapter: typeof homeCh === 'string' ? homeCh : (homeCh ? homeCh.slug : ''), level: main.level || '', current: rs.some((r) => r.teamCurrent) || stNow.length > 0, main, roles: all, ownPage: !!own });
    });
    teams.forEach((t) => {
      const seen = {};
      t.s.persons = t.s.people.filter((p) => { const id = G.people.who(p); if (!id) return true; if (seen[id]) return false; const main = t.s.people.find((x) => G.people.who(x) === id && x.isMain) || p; seen[id] = main; return true; })
        .map((p) => { const id = G.people.who(p); return id ? seen[id] : p; });
    });
    return profiles.sort((a, b) => a.name.localeCompare(b.name));
  }

  function linkSlugOk(s) { return /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(String(s || '')); }
  /* Where a short link goes: a full https:// address, or a page of this site written as /path/ */
  function linkTarget(to, site) {
    to = String(to || '').trim();
    if (/^https?:\/\/[^\s"'<>]+\.[^\s"'<>]+$/i.test(to)) return to;
    if (/^\/[^\s"'<>]*$/.test(to) && !/^\/\//.test(to)) return String(site || '').replace(/\/+$/, '') + to;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s"'<>]*)?$/i.test(to)) return 'https://' + to;
    return '';
  }
  function prepare(raw, opts) {
    opts = opts || {};
    const today = opts.today || U.lagosToday(opts.now);
    const settings = Object.assign({}, raw.settings || {});
    settings.siteUrl = String(settings.siteUrl || 'https://gbmsf.org').replace(/\/+$/, '');
    /* Family links shown on the site: each has a show switch; the Youth Ministry link stays hidden until it is switched on */
    /* Hymns of Grace (hymns.gbmfamily.org): on unless switched off in the console */
    settings.hymnsOn = settings.hymns !== 'off';
    settings.hymnLanguage = settings.hymnLanguage === 'yo' ? 'yo' : 'en';
    settings.familyLinks = (settings.parentLinks || []).filter((l) => l && l.url && (l.show === true || (l.show == null && !/youth\./i.test(l.url))));
    let basePath = '';
    try { basePath = new URL(settings.siteUrl).pathname.replace(/\/+$/, ''); } catch (e) { basePath = ''; }
    const about = raw.about || {};

    const PI = G.people.index(raw.people);
    const campuses = campusInfo(raw.chapters);
    const chapters = (raw.chapters || []).filter((c) => c && c.slug).map((c0) => {
      const c = JSON.parse(JSON.stringify(c0));
      const ci = campuses[c.slug];
      Object.assign(c, { uniShort: ci.uniShort, campus: ci.campus, multiCampus: ci.multi, groupSlug: ci.groupSlug, shortName: ci.shortName, label: chapterLabel(c, ci.uniShort, ci.campus), oldPath: '/' + c.slug + '/', university: resolveUniName(c, (raw.settings && raw.settings.universities) || []) });
      c.title = chapterTitle(c);
      c.typeLabel = (types[c.type] || types.campus).label;
      c.path = ci.path;
      G.calendar.migrate(c);
      c.periods = G.calendar.periods(c);
      c.breakInfo = G.calendar.status(c, today, c.periods);
      c.onBreak = c.breakInfo.onBreak;
      c.horizon = G.calendar.horizon(c, today);
      c.semester = c.breakInfo.semester || null;
      c.nextSemester = G.calendar.nextSemester(c, today);
      c.meetingNames = {}; (c.meetings || []).forEach((m) => { if (m && m.id) c.meetingNames[m.id] = m.title || ''; });
      c.sessions = liveSessions(c.executives, today).map((s) => Object.assign({}, s, { slug: U.sessionSlug(s.session), people: team(s.members, PI) }));
      const cs = currentSession(c.executives, today);
      c.currentSession = (cs && c.sessions.find((s) => s.session === cs.session)) || null;
      c.sessions.forEach((s) => { s.current = s === c.currentSession; });
      c.contact = c.contact || {};
      c.venue = c.venue || {};
      return c;
    }).sort((a, b) => (a.type === b.type ? a.shortName.localeCompare(b.shortName) : a.type === 'campus' ? -1 : 1));
    const chapterBySlug = {}; chapters.forEach((c) => { chapterBySlug[c.slug] = c; });
    const unis = uniList(raw.settings, raw.chapters);
    const universities = [];
    chapters.filter((c) => c.multiCampus).forEach((c) => {
      let u = universities.find((x) => x.slug === c.groupSlug);
      if (!u) universities.push(u = { slug: c.groupSlug, shortName: c.uniShort, name: c.university, path: '/' + c.groupSlug + '/', chapters: [] });
      u.chapters.push(c); c.universityObj = u;
    });
    /* Menus and chips: a university with two or more campus chapters is one entry (its hub); otherwise each chapter */
    const places = [];
    chapters.forEach((c) => {
      const u = c.universityObj;
      if (u && u.chapters.length > 1) { if (!places.some((p) => p.uni === u)) places.push({ uni: u, label: u.shortName, path: u.path, note: u.chapters.length + ' campuses', featured: u.chapters.some((x) => x.featured) }); }
      else places.push({ chapter: c, label: c.shortName, path: c.path, note: (c.type === 'cell' ? 'Cell' : 'Campus') + ' · ' + (c.city || ''), typeLabel: c.typeLabel, featured: !!c.featured });
    });
    chapters.forEach((c) => {
      c.crumbs = c.universityObj ? [{ name: 'Chapters', path: '/chapters/' }, { name: c.uniShort, path: c.universityObj.path }, { name: c.campus || c.shortName, path: c.path }] : [{ name: 'Chapters', path: '/chapters/' }, { name: c.shortName, path: c.path }];
    });

    const L = raw.leadership || {};
    const coordinators = (L.coordinators || []).filter((p) => p && (p.name || p.current)).map((p) => G.people.resolveStanding(p, PI.byId)).sort((a, b) => (a.current === true) !== (b.current === true) ? (a.current === true ? -1 : 1) : String(b.from || '').localeCompare(String(a.from || '')));
    coordinators.forEach((p, i) => {
      p.current = typeof p.current === 'boolean' ? p.current : (!String(p.to || '').trim() || /present/i.test(p.to));
      p.slug = p.slug || U.slugify(p.name || 'national-coordinator-' + (i + 1)); // kept on the row once linked, so the address never moves
      p.path = '/leadership/coordinators/' + p.slug + '/';
      p.years = p.from && (p.to || p.current) ? p.from + ' – ' + (p.current ? 'present' : p.to) : (p.current ? (p.from ? 'Since ' + p.from : 'Present') : (p.from || p.to ? (p.from || '?') + ' – ' + (p.to || '?') : 'Years to be confirmed'));
    });
    const currentCoordinator = coordinators.find((p) => p.current) || null;
    const previousCoordinators = coordinators.filter((p) => !p.current);
    const national = liveSessions(L.national, today).map((s) => Object.assign({}, s, { slug: U.sessionSlug(s.session), people: team(s.members, PI) }));
    const nc = currentSession(L.national, today);
    const nationalCurrent = (nc && national.find((s) => s.session === nc.session)) || null;
    national.forEach((s) => { s.current = s === nationalCurrent; });
    const grandPatron = L.grandPatron && L.grandPatron.name ? G.people.resolveStanding(L.grandPatron, PI.byId) : null;
    /* Standing roles: they join up with each person's offices. Finished ones leave the chapter page but stay on the person's page. */
    const standing = coordinators.map((p) => Object.assign(p, { office: 'National Coordinator', where: null, teamPath: '/leadership/coordinators/', ownPath: p.name ? p.path : '', now: p.current, session: G.people.years(p.from, p.to, p.current) }))
      .concat(grandPatron ? [Object.assign(grandPatron, { office: 'National Grand Patron', where: null, teamPath: '/leadership/', now: true, session: '' })] : []);
    chapters.forEach((c) => {
      const list = (c.advisers || []).filter((a) => a && String(a.name || '').trim()).map((a) => { const now = !G.people.ended(a); return Object.assign(G.people.resolveStanding(a, PI.byId), { office: G.people.adviserRole(a), where: c, teamPath: c.path, now, session: G.people.years(a.from, a.to, now) }); });
      standing.push(...list);
      c.advisers = list.filter((a) => a.now);
    });
    const people = linkPeople(national.map((s) => ({ s, where: null, path: '/leadership/' + s.slug + '/' }))
      .concat(...chapters.map((c) => c.sessions.map((s) => ({ s, where: c, path: c.path + 'executives/' + s.slug + '/' })))), PI, standing);
    const presMember = nationalCurrent && nationalCurrent.people.find((p) => p && /^\s*(national\s+)?president\s*$/i.test(p.office || ''));
    const nationalPresident = presMember ? Object.assign({ session: nationalCurrent.session }, presMember) : null;

    const events = ((raw.events && raw.events.events) || raw.events || []).filter((e) => e && e.title).map((e) => {
      e = Object.assign({}, e);
      e.slug = e.slug || U.slugify(e.title);
      e.path = '/events/' + e.slug + '/';
      e.end = e.endDate || e.date || '';
      e.tba = !e.date;
      e.isPast = !!(e.end && e.end < today);
      e.chapterObj = e.chapter && e.chapter !== 'national' ? chapterBySlug[e.chapter] : null;
      return e;
    });
    /* Each chapter's dates: its weekly programmes + its own one-offs + national programmes */
    chapters.forEach((c) => {
      const evs = events.filter((e) => e.chapter === c.slug || !e.chapter || e.chapter === 'national');
      c.upcoming = G.calendar.occurrences(c, { from: today, to: c.horizon, events: evs, today });
      const first = (c.dates || []).map((d) => d.date).concat(events.filter((e) => e.chapter === c.slug && e.date).map((e) => e.date)).sort()[0];
      c.past = first && first < today ? G.calendar.occurrences(c, { from: first, to: U.addDays(today, -1), events: events.filter((e) => e.chapter === c.slug), today })
        .filter((o) => !o.cancelled && (o.kind === 'event' || o.topic || o.preacher || o.bibleText || o.extra)).reverse() : [];
      c.next = c.upcoming.find((o) => !o.cancelled) || null;
    });
    const upcomingEvents = events.filter((e) => !e.isPast).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
    const pastEvents = events.filter((e) => e.isPast).sort((a, b) => b.date.localeCompare(a.date));

    const posts = (raw.posts || []).map((p) => {
      const fm = typeof p === 'string' ? U.parseFrontMatter(p) : p;
      const d = Object.assign({}, fm.data || {});
      d.body = fm.body || '';
      d.slug = d.slug || p.slug || U.slugify(d.title);
      d.chapter = d.chapter || 'national';
      d.chapterObj = d.chapter !== 'national' ? chapterBySlug[d.chapter] : null;
      d.path = d.chapterObj ? d.chapterObj.path + 'blog/' + d.slug + '/' : '/blog/' + d.slug + '/';
      d.tags = Array.isArray(d.tags) ? d.tags : (d.tags ? String(d.tags).split(',').map((x) => x.trim()) : []);
      return d;
    }).filter((p) => p.title && !p.draft && (!p.date || p.date <= today || opts.preview)).sort((a, b) => String(b.date).localeCompare(String(a.date)));

    /* Resources: manuals, discipleship guides, Bible study outlines. Text written in the console becomes a
       web page and a branded PDF (made when the site builds); an uploaded file is offered as a download. */
    const CAT_ORDER = ['Discipleship', 'Workers\' training', 'Bible study outlines', 'Prayer', 'Evangelism & missions'];
    const resources = (raw.resources || []).filter((r) => r && r.title && (!r.draft || opts.preview)).map((r0) => {
      const r = JSON.parse(JSON.stringify(r0));
      r.slug = r.slug || U.slugify(r.title);
      r.category = String(r.category || '').trim() || 'Resources';
      r.chapter = r.chapter || 'national';
      r.chapterObj = r.chapter !== 'national' ? chapterBySlug[r.chapter] || null : null;
      r.path = '/resources/' + r.slug + '/';
      r.hasText = !!String(r.body || '').trim();
      r.pdf = r.hasText ? r.path + r.slug + '.pdf' : (r.file ? '/' + String(r.file).replace(/^\/+/, '') : '');
      r.fileExt = r.hasText ? 'pdf' : String(r.file || '').split('.').pop().toLowerCase();
      r.downloadName = ('GBMSF ' + r.title + (r.edition ? ' ' + r.edition : '')).replace(/[^A-Za-z0-9 &'-]+/g, '').trim().replace(/\s+/g, '-') + '.' + (r.fileExt || 'pdf');
      r.sections = r.hasText ? String(r.body).split(/\r?\n/).map((l) => l.match(/^#\s+(.+)$/)).filter(Boolean).map((x) => ({ title: x[1].replace(/[*_`]/g, '').trim(), id: U.slugify(x[1]) })) : [];
      r.pastEditions = (r.pastEditions || []).filter((e) => e && e.file);
      r.tags = (Array.isArray(r.tags) ? r.tags : String(r.tags || '').split(',')).map((x) => String(x).trim()).filter(Boolean);
      r.collection = String(r.collection || '').trim();
      r.featured = !!r.featured;
      return r;
    });
    /* Categories (ordered by the list in Resources → Categories & collections) and collections: themed sets inside a category */
    const catList = (settings.resourceCategories || []).filter((c) => c && c.name);
    const CATS = catList.map((c) => c.name).concat(CAT_ORDER);
    resources.sort((a, b) => { const ia = CATS.indexOf(a.category), ib = CATS.indexOf(b.category); return a.category === b.category ? String(a.order || 999).localeCompare(String(b.order || 999), undefined, { numeric: true }) || a.title.localeCompare(b.title) : (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.category.localeCompare(b.category); });
    const resourceCategories = U.uniqueBy(resources.map((r) => r.category), (x) => x);
    const resourceCategoryInfo = {}; catList.forEach((c) => { resourceCategoryInfo[c.name] = { blurb: c.blurb || '' }; });
    const colList = (settings.resourceCollections || []).filter((c) => c && c.name);
    const resourceCollections = U.uniqueBy(colList.map((c) => c.name).concat(resources.map((r) => r.collection).filter(Boolean)), (x) => x).map((name, i) => {
      const info = colList.find((c) => c.name === name) || {};
      const items = resources.filter((r) => r.collection === name);
      return { name, slug: U.slugify(name), blurb: info.blurb || '', category: info.category || (items[0] ? items[0].category : ''), order: i, items, path: '/resources/collections/' + U.slugify(name) + '/' };
    }).filter((c) => c.items.length);
    resources.forEach((r) => { r.collectionObj = resourceCollections.find((c) => c.name === r.collection) || null; });
    const featuredResources = resources.filter((r) => r.featured).sort((a, b) => String(a.featuredOrder || 999).localeCompare(String(b.featuredOrder || 999), undefined, { numeric: true }));

    /* Short links (1.47.0): gbmsf.org/link/<slug>/ sends people on to `to`. Chapter links start with the chapter key. */
    const links = (((raw.links && raw.links.links) || []).filter((l) => l && !l.off && linkSlugOk(l.slug) && linkTarget(l.to, settings.siteUrl))).map((l) => ({
      slug: String(l.slug), to: linkTarget(l.to, settings.siteUrl), title: String(l.title || '').trim() || 'GBMSF', description: String(l.description || '').trim(), kicker: String(l.kicker || '').trim(),
      image: String(l.image || '').trim(), chapterObj: l.chapter ? chapterBySlug[l.chapter] || null : null, path: '/link/' + l.slug + '/'
    }));
    return { links, settings, about, chapters, chapterBySlug, universities, places, unis, resources, resourceCategories, resourceCategoryInfo, resourceCollections, featuredResources, coordinators, currentCoordinator, previousCoordinators, coordinatorIntro: L.coordinatorIntro || '', grandPatron, national, nationalCurrent, nationalPresident, people, peopleIndex: PI, events, upcomingEvents, pastEvents, posts, today, basePath, SHOTS, types };
  }

  G.model = { linkSlugOk, linkTarget, prepare, campusInfo, chapterLabel, uniList, findUni, SHOTS, chapterTitle, currentSession, sortSessions, isIncoming, liveSessions, linkPeople };
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
