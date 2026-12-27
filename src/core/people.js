/* GBMSF site engine: people and their roles (1.35.0).
   A person is saved once in content/people.json ({ people: [{ id, name, formerNames, photo, course, university,
   chapter, bio, link }], notSame: [[id, id]] }). Each office row in a team points to them with `person: id`.
   Rows also keep a copy of the name and photo (kept in step by the console) so older content still reads well.
   A row with no person and no name is a vacant office. Runs in Node (build) and in the browser (console). */
(function (G) {
  'use strict';
  const U = G.util;
  const PERSON_FIELDS = ['name', 'course', 'university', 'chapter'];

  /* "Pastor Dr. Oreoluwa  Otitoola" → "oreoluwa otitoola"; key() sorts the words so "Otitoola Oreoluwa" matches too */
  const TITLES = /^(pastor|pst|dr|rev|reverend|mr|mrs|ms|miss|bro|sis|brother|sister|prof|professor|engr|barr|arc|deacon|deaconess|dcn|dcns|evang|evangelist)\.?\s+/i;
  /** "Pastor Dr. Kehinde Oketola" → { title: 'Pastor Dr.', name: 'Kehinde Oketola' }. Left whole if what remains is not a plain name ("Pastor & Mrs Ojo"). */
  function splitTitle(full) {
    const s = String(full || '').replace(/\s+/g, ' ').trim(), t = [];
    let rest = s, m;
    while ((m = rest.match(TITLES))) { t.push(m[0].trim()); rest = rest.slice(m[0].length); }
    return t.length && /^[^\s\d&(.,]/.test(rest) && !/^(and|&)\s/i.test(rest) ? { title: t.join(' '), name: rest } : { title: '', name: s };
  }
  function norm(name) {
    let s = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9\s-]+/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    let o; do { o = s; s = s.replace(TITLES, ''); } while (s !== o);
    return s;
  }
  const memo = new Map();
  const words = (name) => { const k = String(name || ''); let w = memo.get(k); if (!w) { w = norm(k).split(' ').filter(Boolean); if (memo.size > 20000) memo.clear(); memo.set(k, w); } return w; };
  /** Buckets for finding look-alikes quickly: names can only be alike if they share one of these */
  const blocks = (name) => words(name).map((w) => w.slice(0, 3)).filter((b, i, a) => b.length > 1 && a.indexOf(b) === i);
  const key = (name) => words(name).slice().sort().join(' ');
  function dist(a, b) { // Levenshtein, small strings only
    if (a === b) return 0;
    const m = a.length, n = b.length; if (!m || !n) return m || n;
    let prev = Array.from({ length: n + 1 }, (x, i) => i);
    for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[n];
  }
  /** How alike two names are: 'same' (same words, any order), 'close' (a word missing, or a small spelling difference), or '' */
  function likeness(a, b) {
    const ka = key(a), kb = key(b);
    if (!ka || !kb) return '';
    if (ka === kb) return 'same';
    const wa = words(a), wb = words(b);
    const [small, big] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
    if (small.length >= 2 && small.every((w) => big.indexOf(w) > -1)) return 'close'; // middle name added or left out
    if (wa.length === wb.length && wa.length >= 2) {
      const sa = wa.slice().sort(), sb = wb.slice().sort();
      let off = 0, ok = true;
      for (let i = 0; i < sa.length; i++) { const d = dist(sa[i], sb[i]); if (d > (sa[i].length > 5 ? 2 : 1)) { ok = false; break; } off += d; }
      if (ok && off > 0 && off <= 2) return 'close'; // e.g. Oreoluwa / Oreluwa, Otitoola / Otitola
    }
    return '';
  }
  /** Does a name match what someone is typing? Each typed word must start one of the name's words. */
  function typed(q, name) {
    const qw = words(q), nw = words(name);
    return qw.length > 0 && qw.every((w) => nw.some((x) => x.indexOf(w) === 0));
  }

  function index(peopleFile) {
    const list = ((peopleFile && peopleFile.people) || []).filter((p) => p && p.id);
    const byId = {}; list.forEach((p) => { byId[p.id] = p; });
    return { list, byId };
  }
  /** A new id from a name, never one already used */
  function newId(name, byId) {
    const base = U.slugify(norm(name) || 'person') || 'person';
    let id = base, n = 2;
    while (byId[id]) id = base + '-' + (n++);
    return id;
  }
  /** One office row with its person's details filled in. Person details win over the copy on the row. */
  function resolve(row, byId) {
    const p = row && row.person && byId[row.person];
    if (!p) return Object.assign({}, row, { person: undefined, personObj: null });
    const out = Object.assign({}, row);
    PERSON_FIELDS.forEach((k) => { if (p[k] != null && String(p[k]).trim() !== '') out[k] = p[k]; });
    out.photo = row.sessionPhoto || p.photo || '';
    out.personId = p.id;
    out.personObj = p;
    return out;
  }
  /* Standing roles (1.55.0): patrons, advisers, mentors, coordinators. They run from year to year, not by session. */
  const ADVISER_ROLES = { grand: 'Grand Patron', patron: 'Patron', staff: 'Staff Adviser', mentor: 'Executive Mentor' };
  const adviserRole = (r) => ADVISER_ROLES[r && r.role] || 'Patron';
  /** Finished serving: a year is entered in "Finished serving" */
  const ended = (r) => /\d{4}/.test(String((r && r.to) || ''));
  /** "Since 2027", "2019 – 2024", or '' when no years are entered */
  function years(from, to, now) {
    const f = String(from || '').trim(), t = now ? '' : String(to || '').trim();
    return f && t ? f + ' – ' + t : f ? (now ? 'Since ' + f : 'From ' + f) : t ? 'Until ' + t : '';
  }
  /** A standing role's row with its person's details filled in */
  function resolveStanding(row, byId) {
    const out = resolve(row, byId), p = out.personObj;
    if (!p) return out;
    out.title = p.title || '';
    out.bio = p.bio || row.bio || '';
    out.link = p.link || '';
    return out;
  }
  const fullName = (p) => (p && p.name ? (p.title ? p.title + ' ' : '') + p.name : '');
  /** Same person? Rows with a person id compare by id; older rows without one never count as the same. */
  const who = (r) => r.personId || null;

  G.people = { norm, key, words, blocks, likeness, typed, dist, index, newId, resolve, resolveStanding, splitTitle, fullName, adviserRole, ADVISER_ROLES, ended, years, who, PERSON_FIELDS };
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
