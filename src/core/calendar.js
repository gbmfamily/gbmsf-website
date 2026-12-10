/* GBMSF calendar: the ONE place dates come from.
   A chapter has
     semesters [{name, from, to}]          when programmes run (optional: none = always); no `to` = end not known yet
     breaks    [{from, to, reason, kind, note, keep}]   no programmes on these days (exams, strike…); no `to` = until further notice
     meetings  [{id, title, day, time, endTime, venue, address, link, paused, pauseNote}]   regular weekly programmes
     dates     [{meeting, date, …}]        what is special about one date of a weekly programme:
                                           topic, preacher, bibleText, notes, or a change of title,
                                           time, venue, address, link; cancelled + reason; or an extra date
   One-off programmes (national or a chapter's) are the events list, each with its own page;
   an event can be cancelled (cancelled + cancelReason).
   The website, the .ics feeds and the console all read occurrences() and status() from here. */
(function (G) {
  'use strict';
  const U = G.util;
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DETAIL = ['title', 'time', 'endTime', 'topic', 'preacher', 'bibleText', 'hymns', 'notes', 'venue', 'address', 'link'];
  const add = (d, n) => U.addDays(d, n);
  const dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
  const okDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

  /* ---------- Old content → calendar (Sunday services, break mode, weeks off). Safe to run again. ---------- */
  function ensureIds(c) {
    const used = {};
    (c.meetings || []).forEach((m) => {
      let id = m.id || U.slugify(m.title) || 'programme', n = 2; const base = id;
      while (used[id]) id = base + '-' + n++;
      used[id] = true; m.id = id;
    });
  }
  function upsert(c, meeting, date, fields) {
    c.dates = c.dates || [];
    let d = c.dates.find((x) => x.meeting === meeting && x.date === date);
    if (!d) c.dates.push(d = { meeting, date });
    Object.keys(fields).forEach((k) => { if (fields[k] !== '' && fields[k] != null && fields[k] !== false) d[k] = fields[k]; else if (k === 'cancelled') delete d.cancelled; });
    return d;
  }
  function migrate(c) {
    if (!c) return false;
    let changed = false;
    const before = JSON.stringify([c.meetings, c.dates, c.semesters, c.breaks]);
    c.meetings = (c.meetings || []).filter(Boolean);
    ensureIds(c);
    if (!Array.isArray(c.dates)) c.dates = [];
    if (!Array.isArray(c.semesters)) c.semesters = [];
    if (!Array.isArray(c.breaks)) c.breaks = [];
    c.meetings.forEach((m) => {
      if (m.off) { (m.off || []).forEach((o) => { if (o && okDate(o.date)) upsert(c, m.id, o.date, { cancelled: true, reason: o.reason || '' }); }); delete m.off; changed = true; }
    });
    if (c.services) {
      const list = (c.services || []).filter((s) => s && okDate(s.date));
      if (list.length) {
        let sun = c.meetings.find((m) => m.day === 'Sunday');
        if (!sun) {
          const t = list.find((s) => s.time) || {};
          sun = { title: 'Sunday Worship Service', day: 'Sunday', time: t.time || '', endTime: t.endTime || '' };
          c.meetings.unshift(sun); ensureIds(c);
        }
        list.forEach((s) => {
          const o = {};
          ['topic', 'preacher', 'bibleText', 'notes', 'venue', 'address'].forEach((k) => { if (s[k]) o[k] = s[k]; });
          if (s.title && s.title.trim().toLowerCase() !== String(sun.title || '').trim().toLowerCase()) o.title = s.title;
          if (s.time && s.time !== sun.time) { o.time = s.time; if (s.endTime) o.endTime = s.endTime; } else if (s.endTime && s.endTime !== sun.endTime) o.endTime = s.endTime;
          upsert(c, sun.id, s.date, o);
        });
      }
      delete c.services; changed = true;
    }
    if (c.break) {
      const b = c.break;
      if (b.active && okDate(b.resumeDate)) c.breaks.push({ from: okDate(b.from) ? b.from : '', to: add(b.resumeDate, -1), reason: b.message || '' });
      delete c.break; changed = true;
    }
    return changed || before !== JSON.stringify([c.meetings, c.dates, c.semesters, c.breaks]);
  }

  /* ---------- Semesters: a start date is enough; no end date = "ends: to be announced" ---------- */
  /** Semesters with a start date, sorted: {name, from, to ('' = not known yet), tba, src} */
  function semesters(c) {
    return (c.semesters || []).filter((s) => s && okDate(s.from)).map((s) => ({ name: s.name || '', from: s.from, to: okDate(s.to) && s.to >= s.from ? s.to : '', tba: !(okDate(s.to) && s.to >= s.from), src: s }))
      .sort((a, b) => a.from.localeCompare(b.from));
  }

  /* ---------- When programmes are off ---------- */
  /* A break is {from, to, reason, kind, note, keep}: kind 'suspended' = strike, lockdown…; no `to` = until further notice;
     keep = ids of weekly programmes that still hold during it; note = shown with it (e.g. "Sunday service holds online"). */
  /** Every stretch with no programmes: the breaks, and (if semesters are set) the time between and around them. */
  function periods(c) {
    const out = (c.breaks || []).filter((b) => b && (okDate(b.from) || okDate(b.to)) && !(okDate(b.from) && okDate(b.to) && b.to < b.from))
      .map((b) => ({ from: okDate(b.from) ? b.from : '', to: okDate(b.to) ? b.to : '', reason: b.reason || '', kind: b.kind === 'suspended' ? 'suspended' : 'break', note: b.note || '', keep: Array.isArray(b.keep) ? b.keep.slice() : [], src: b }));
    const sem = semesters(c);
    if (sem.length) {
      out.push({ from: '', to: add(sem[0].from, -1), reason: '', kind: 'gap', next: sem[0], keep: [] });
      let end = sem[0].to; // '' = still running (end not known)
      sem.slice(1).forEach((n) => {
        if (end && add(end, 1) <= add(n.from, -1)) out.push({ from: add(end, 1), to: add(n.from, -1), reason: '', kind: 'gap', next: n, keep: [] });
        if (end && (!n.to || n.to > end)) end = n.to;
      });
      if (end) out.push({ from: add(end, 1), to: '', reason: '', kind: 'gap', keep: [] });
    }
    out.forEach((p) => { p.resume = resumeAfter(out, p); });
    return out;
  }
  const inside = (p, d) => (!p.from || p.from <= d) && (!p.to || p.to >= d);
  function resumeAfter(all, p) {
    let r = p.to ? add(p.to, 1) : '', guard = 0;
    while (r && guard++ < 50) { const q = all.find((x) => x !== p && inside(x, r)); if (!q) break; r = q.to ? add(q.to, 1) : ''; }
    return r;
  }
  function offOn(c, d, per) { return (per || periods(c)).find((p) => inside(p, d)) || null; }
  /** Is this weekly programme off on d? A paused programme is off every date; a break can keep some programmes running. */
  function offFor(c, m, d, per) {
    if (m && m.paused) return { kind: 'paused', from: '', to: '', reason: m.pauseNote || '', note: '', keep: [], resume: '' };
    return (per || periods(c)).find((p) => inside(p, d) && !(m && p.keep && p.keep.indexOf(m.id) >= 0)) || null;
  }
  /** Today's state: {onBreak, resume, reason, kind, note, keep, semester} */
  function status(c, today, per) {
    const p = offOn(c, today, per), sem = semesterOf(c, today);
    return p ? { onBreak: true, resume: p.resume, reason: p.reason, from: p.from, to: p.to, kind: p.kind, note: p.note || '', keep: p.keep || [], semester: sem }
      : { onBreak: false, semester: sem };
  }
  /** The semester that d falls in (the latest-starting one, if two overlap). Its `to` is '' when the end is not known yet. */
  function semesterOf(c, d) { return semesters(c).filter((s) => s.from <= d && (!s.to || s.to >= d)).pop() || null; }
  function nextSemester(c, d) { return semesters(c).find((s) => s.from > d) || null; }
  /** How far ahead the site lists dates: to the end of this (or the next) semester, at least 4 weeks, at most ~7 months.
      When the end is not known yet, only 6 weeks, so nothing is promised too far ahead. */
  function horizon(c, today) {
    const sem = semesterOf(c, today) || nextSemester(c, today);
    let to = !semesters(c).length ? add(today, 84) : !sem ? add(today, 28) : sem.to ? sem.to : add(sem.from > today ? sem.from : today, 42);
    if (to < add(today, 28)) to = add(today, 28);
    if (to > add(today, 210)) to = add(today, 210);
    return to;
  }
  /** The words the site uses for a stretch with no programmes. Dates not known yet are "to be announced". */
  function words(p, names) {
    const sus = p.kind === 'suspended', paused = p.kind === 'paused';
    const eyebrow = sus ? 'Academic activities suspended' : paused ? 'Paused' : 'On break';
    const head = p.resume ? (sus ? 'Activities resume on ' : 'We resume on ') + U.fmtDate(p.resume, 'long')
      : p.kind === 'gap' ? 'Next semester dates to be announced' : 'Resumption date to be announced';
    const kept = (p.keep || []).map((id) => (names && names[id]) || '').filter(Boolean);
    const text = [p.reason || (sus ? 'Programmes are on hold for now.' : 'See you when school resumes!'), p.note || '', kept.length ? 'Still holding: ' + kept.join(', ') + '.' : ''].filter(Boolean);
    return { eyebrow, head, text, short: (sus ? 'Activities suspended' : 'On break') + (p.resume ? ' · back ' + U.fmtDate(p.resume, 'dm') : ' · resumption TBA') };
  }

  /* ---------- Gentle checks for the console: warnings, never blockers ---------- */
  function checks(c, today) {
    const w = [], sem = semesters(c), raw = (c.semesters || []).filter(Boolean);
    const nm = (s) => '"' + (s.name || 'Semester starting ' + U.fmtDate(s.from, 'dm')) + '"';
    raw.forEach((s) => {
      if (!okDate(s.from)) w.push({ level: 'warn', text: '"' + (s.name || 'A semester') + '" has no start date, so it is not used yet.' });
      else if (okDate(s.to) && s.to < s.from) w.push({ level: 'warn', text: nm(s) + ' ends before it starts. Its end is treated as not known.' });
    });
    sem.forEach((a, i) => sem.slice(i + 1).forEach((b) => { if (!a.to || a.to >= b.from) { if (a.to) w.push({ level: 'warn', text: nm(a) + ' and ' + nm(b) + ' overlap. Programmes run on all the days of both.' }); } }));
    (c.breaks || []).filter(Boolean).forEach((b) => {
      const what = b.kind === 'suspended' ? 'The suspension' : 'The break' + (b.reason ? ' "' + b.reason + '"' : '');
      if (!okDate(b.from) && !okDate(b.to)) w.push({ level: 'warn', text: what + ' has no dates, so it is not used.' });
      else if (okDate(b.from) && okDate(b.to) && b.to < b.from) w.push({ level: 'warn', text: what + ' ends before it starts, so it is not used.' });
      else if (sem.length && okDate(b.from) && !semesterOf(c, b.from) && !(okDate(b.to) && semesterOf(c, b.to))) w.push({ level: 'info', text: what + ' is outside every semester.' });
    });
    const st = status(c, today);
    if (st.onBreak && !st.resume) w.push({ level: 'info', text: st.kind === 'gap' ? 'Add the next semester once its start date is known.' : 'No resumption date yet. The site says "to be announced" until you add one.' });
    const cur = semesterOf(c, today);
    if (cur && cur.tba) w.push({ level: 'info', text: nm(cur) + ' has no end date yet. The site shows "Semester ends: to be announced" and lists 6 weeks ahead.' });
    return w;
  }

  /* ---------- Every date between from and to ---------- */
  function weeklyOcc(c, m, date, o, extra) {
    o = o || {};
    const moved = !!o.time;
    return { key: m.id + '@' + date, kind: 'weekly', meetingId: m.id, meeting: m, date, programme: m.title, title: o.title || m.title,
      time: o.time || m.time || '', endTime: moved ? (o.endTime || '') : (o.endTime || m.endTime || ''),
      venue: o.venue || m.venue || '', address: o.venue ? (o.address || '') : (o.address || m.address || ''), link: o.link || m.link || '',
      topic: o.topic || '', preacher: o.preacher || '', bibleText: o.bibleText || '', hymns: U.hymnNums(o.hymns), notes: o.notes || '',
      cancelled: !!o.cancelled, reason: o.reason || '', changed: !!(o.title || o.time || o.endTime || o.venue || o.link), extra: !!extra, detail: o.meeting ? o : null };
  }
  function eventOcc(e) {
    return { key: 'event:' + (e.slug || U.slugify(e.title)), kind: 'event', event: e, national: !e.chapter || e.chapter === 'national', date: e.date, endDate: e.endDate && e.endDate > e.date ? e.endDate : '', programme: e.title, title: e.title,
      time: e.time || '', endTime: e.endTime || '', venue: e.venue || '', address: e.address || '', link: e.onlineLink || '', topic: '', preacher: '', bibleText: '', hymns: U.hymnNums(e.hymns), notes: e.summary || '',
      cancelled: !!e.cancelled, reason: e.cancelReason || '', path: e.path || '' };
  }
  /** opts: {from, to, events (already chosen for this calendar), withBreaks: include dates that fall in a break, marked off} */
  function occurrences(c, opts) {
    const from = opts.from, to = opts.to, per = periods(c), out = [], seen = {};
    const det = {}; (c.dates || []).forEach((d) => { if (d && d.meeting && okDate(d.date)) det[d.meeting + '@' + d.date] = d; });
    (c.meetings || []).forEach((m) => {
      if (!m || !m.id || DAYS.indexOf(m.day) < 0) return;
      let d = add(from, (DAYS.indexOf(m.day) - dow(from) + 7) % 7);
      for (; d <= to; d = add(d, 7)) {
        const k = m.id + '@' + d, p = offFor(c, m, d, per), dk = det[k];
        seen[k] = true;
        // In a break, a date shows only if it was set to hold anyway; planned details are kept (not deleted) for when dates change.
        const hold = dk && !dk.cancelled && (dk.held || (opts.today && d < opts.today));
        if (p && !hold) { if (opts.withBreaks) { const x = weeklyOcc(c, m, d, null); x.off = p; if (dk && !dk.cancelled && Object.keys(dk).some((f) => DETAIL.indexOf(f) >= 0 && dk[f])) x.planned = dk; out.push(x); } continue; }
        const x = weeklyOcc(c, m, d, dk); if (p) x.off = p; else { const q = offOn(c, d, per); if (q) x.during = q; } out.push(x);
      }
    });
    (c.dates || []).forEach((d) => {
      if (!d || !okDate(d.date) || d.date < from || d.date > to) return;
      const k = d.meeting + '@' + d.date; if (seen[k]) return;
      const m = (c.meetings || []).find((x) => x.id === d.meeting); if (!m) return;
      out.push(weeklyOcc(c, m, d.date, d, true));
    });
    (opts.events || []).forEach((e) => { if (e && okDate(e.date) && (e.endDate || e.date) >= from && e.date <= to) out.push(eventOcc(e)); });
    return out.sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '99').localeCompare(String(b.time || '99')) || a.title.localeCompare(b.title));
  }

  /* ---------- Clashes: two programmes on the same day whose times overlap (untimed or multi-day = the whole day) ---------- */
  const plus2 = (t) => { const h = +t.slice(0, 2) + 2; return (h > 23 ? '23:59' : String(h).padStart(2, '0') + t.slice(2, 5)); };
  function overlaps(a, b) {
    if (!a || !b || a.cancelled || b.cancelled || a.key === b.key) return false;
    const ae = a.endDate || a.date, be = b.endDate || b.date;
    if (ae < b.date || be < a.date) return false;
    const timed = (x) => /^\d\d:\d\d/.test(x.time || ''), whole = (x) => !!x.endDate || (!timed(x) && x.kind !== 'weekly');
    if (whole(a) || whole(b)) return true;
    if (!timed(a) || !timed(b)) return false; // a weekly programme with no time set: unknown, so no warning
    const aE = a.endTime > a.time ? a.endTime : plus2(a.time), bE = b.endTime > b.time ? b.endTime : plus2(b.time);
    return a.time < bE && b.time < aE;
  }
  /** For each occurrence key, the others it clashes with. */
  function clashes(list, others) {
    const out = {}; others = others || list;
    list.forEach((a) => { others.forEach((b) => { if (overlaps(a, b)) (out[a.key] = out[a.key] || []).push(b); }); });
    return out;
  }

  G.calendar = { overlaps, clashes, migrate, upsert, ensureIds, periods, status, offOn, offFor, semesters, semesterOf, nextSemester, horizon, words, checks, occurrences, DETAIL, DAYS };
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
