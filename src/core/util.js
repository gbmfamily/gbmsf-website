/* GBMSF site engine: shared helpers. Runs in Node (build) and in the browser (console preview). */
(function (G) {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const slugify = (s) => String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 80);

  const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const truncate = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };

  /* ---------- Dates (Nigeria: Africa/Lagos, UTC+1, no daylight saving) ---------- */
  const TZ_OFFSET_MIN = 60;
  const pad = (n) => String(n).padStart(2, '0');
  /** Today's date in Lagos as YYYY-MM-DD */
  function lagosToday(now) {
    const d = new Date((now ? new Date(now) : new Date()).getTime() + TZ_OFFSET_MIN * 60000);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function parseDate(s) { // 'YYYY-MM-DD' -> Date at UTC midnight
    if (!s) return null;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  }
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function fmtDate(s, style) {
    const d = parseDate(s); if (!d) return '';
    const day = DAYS[d.getUTCDay()], mon = MONTHS[d.getUTCMonth()], dd = d.getUTCDate(), y = d.getUTCFullYear();
    if (style === 'short') return mon.slice(0, 3) + ' ' + dd + ', ' + y;
    if (style === 'dm') return dd + ' ' + mon.slice(0, 3);
    if (style === 'long') return day + ', ' + dd + ' ' + mon + ' ' + y;
    return dd + ' ' + mon + ' ' + y;
  }
  function fmtTime(t) {
    if (!t) return '';
    const m = String(t).match(/^(\d{1,2}):(\d{2})/); if (!m) return String(t);
    let h = +m[1]; const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
    return h + (m[2] === '00' ? '' : ':' + m[2]) + ap;
  }
  /* "4pm–6:30pm" from a start and an optional end time */
  function fmtTimes(a, b) { return a ? fmtTime(a) + (b && /^\d{1,2}:\d{2}/.test(b) ? '–' + fmtTime(b) : '') : ''; }
  /* Upcoming dates a weekly meeting is not holding: [{date, reason}] from today on, soonest first */
  function addDays(d, n) { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  const weekday = (s) => { const d = parseDate(s); return d ? DAYS[d.getUTCDay()] : ''; };
  const dateParts = (s) => { const d = parseDate(s); return d ? { d: d.getUTCDate(), m: MONTHS[d.getUTCMonth()].slice(0, 3), y: d.getUTCFullYear(), wd: DAYS[d.getUTCDay()].slice(0, 3) } : null; };
  /** ISO datetime with Lagos offset, for structured data */
  const isoLagos = (date, time) => date ? date + 'T' + (time && /^\d{1,2}:\d{2}/.test(time) ? time.padStart(5, '0') : '00:00') + ':00+01:00' : '';

  /** "2025/2026" -> "2025-2026" */
  const sessionSlug = (s) => String(s || '').replace(/[^0-9]+/g, '-').replace(/^-|-$/g, '');
  /** sort helper: newest session first */
  const sessionKey = (s) => { const m = String(s || '').match(/(\d{4})/); return m ? +m[1] : 0; };

  /* ---------- Front matter ---------- */
  function parseFrontMatter(src) {
    src = String(src || '').replace(/^﻿/, '');
    const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) return { data: {}, body: src };
    const data = {};
    m[1].split(/\r?\n/).forEach((line) => {
      const mm = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
      if (!mm) return;
      let v = mm[2].trim();
      if (/^".*"$/.test(v)) { try { v = JSON.parse(v); } catch (e) { v = v.slice(1, -1); } }
      else if (/^\[.*\]$/.test(v)) { try { v = JSON.parse(v); } catch (e) { /* keep */ } }
      else if (v === 'true' || v === 'false') v = v === 'true';
      data[mm[1]] = v;
    });
    return { data, body: m[2] };
  }
  function stringifyFrontMatter(data, body) {
    const lines = Object.keys(data).filter((k) => data[k] !== undefined && data[k] !== null && data[k] !== '').map((k) => {
      const v = data[k];
      if (typeof v === 'boolean') return k + ': ' + v;
      if (Array.isArray(v)) return k + ': ' + JSON.stringify(v);
      return k + ': ' + JSON.stringify(String(v));
    });
    return '---\n' + lines.join('\n') + '\n---\n\n' + String(body || '').trim() + '\n';
  }

  /* ---------- Markdown (small, safe subset) ---------- */
  function inline(s, ctx) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => '<img src="' + (ctx && ctx.media ? ctx.media(src) : src) + '" alt="' + alt + '" loading="lazy">');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, href) => {
      const ext = /^https?:/.test(href);
      const h = !ext && ctx && ctx.link ? ctx.link(href) : href;
      return '<a href="' + h + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + t + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_\s](?:[^_]*[^_\s])?)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1<em>$2</em>');
    s = s.replace(/ {2}$/gm, '<br>');
    return s;
  }
  function youtubeId(url) {
    const m = String(url).match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : null;
  }
  /* 1.51.0: any video link a chapter pastes (YouTube, Instagram, TikTok, Facebook) -> what the page needs to play it in place */
  function videoInfo(url) {
    const u = String(url || '').trim();
    if (!/^https?:\/\//i.test(u)) return null;
    let m;
    const yt = youtubeId(u);
    if (yt) {
      const t = (m = u.match(/[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?(?:&|$)/)) ? (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0;
      return { kind: 'youtube', site: 'YouTube', url: u, tall: /\/shorts\//.test(u), poster: 'https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg',
        embed: 'https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0&playsinline=1' + (t ? '&start=' + t : '') };
    }
    if ((m = u.match(/instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(reels?|p|tv)\/([A-Za-z0-9_-]+)/i))) return { kind: 'instagram', site: 'Instagram', url: u, tall: true, embed: 'https://www.instagram.com/' + (m[1].toLowerCase() === 'p' ? 'p' : 'reel') + '/' + m[2] + '/embed/' };
    if ((m = u.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/i))) return { kind: 'tiktok', site: 'TikTok', url: u, tall: true, embed: 'https://www.tiktok.com/embed/v2/' + m[1] };
    if (/(facebook\.com|fb\.watch)\//i.test(u)) return { kind: 'facebook', site: 'Facebook', url: u, tall: /\/reel\//i.test(u), embed: 'https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent(u) + '&show_text=false&autoplay=true' };
    const host = u.replace(/^https?:\/\/(www\.|m\.)?/i, '').split(/[/?#]/)[0].toLowerCase();
    return { kind: 'link', site: /instagram/.test(host) ? 'Instagram' : /tiktok/.test(host) ? 'TikTok' : /youtu/.test(host) ? 'YouTube' : host, url: u, tall: /instagram|tiktok/.test(host) };
  }
  function markdown(src, ctx) {
    const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    const out = []; let i = 0;
    const isBlockStart = (l) => /^(#{1,4}\s|>\s?|[-*]\s|\d+[.)]\s|---\s*$|```)/.test(l);
    while (i < lines.length) {
      let l = lines[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
        const lvl = Math.min(6, m[1].length + 1); // # -> h2 (h1 is the page title)
        out.push('<h' + lvl + ' id="' + slugify(m[2]) + '">' + inline(m[2], ctx) + '</h' + lvl + '>'); i++; continue;
      }
      if (/^---\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue; }
      if (/^>\s?/.test(l)) { const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); out.push('<blockquote>' + markdown(buf.join('\n'), ctx) + '</blockquote>'); continue; }
      if (/^[-*]\s/.test(l)) { const buf = []; while (i < lines.length && /^[-*]\s/.test(lines[i])) buf.push('<li>' + inline(lines[i++].replace(/^[-*]\s/, ''), ctx) + '</li>'); out.push('<ul>' + buf.join('') + '</ul>'); continue; }
      if (/^\d+[.)]\s/.test(l)) { const buf = []; while (i < lines.length && /^\d+[.)]\s/.test(lines[i])) buf.push('<li>' + inline(lines[i++].replace(/^\d+[.)]\s/, ''), ctx) + '</li>'); out.push('<ol>' + buf.join('') + '</ol>'); continue; }
      const yt = l.trim().match(/^https?:\/\/\S+$/) && youtubeId(l.trim());
      if (yt) { out.push('<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/' + yt + '" title="Video" loading="lazy" allowfullscreen></iframe></div>'); i++; continue; }
      const buf = [];
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) buf.push(lines[i++]);
      if (!buf.length) { buf.push(lines[i++]); }
      out.push('<p>' + inline(buf.join('\n'), ctx).replace(/\n/g, ' ') + '</p>');
    }
    return out.join('\n');
  }

  function uniqueBy(arr, key) { const seen = new Set(); return arr.filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); }
  function initials(name) {
    return String(name || '').replace(/^(pastor|pst\.?|rev\.?|dr\.?|bro\.?|sis\.?|mr\.?|mrs\.?|miss|prof\.?)\s+/i, '')
      .split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  }
  function telHref(p) { return 'tel:' + String(p || '').replace(/[^+\d]/g, ''); }
  function waHref(p, text) {
    let n = String(p || '').replace(/[^\d]/g, '');
    if (n.startsWith('0')) n = '234' + n.slice(1);
    return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
  }
  /** Pull coordinates out of a pasted Google/Apple/OSM maps link */
  function coordsFromMapLink(url) {
    const s = decodeURIComponent(String(url || ''));
    const pats = [/@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination|daddr)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /mlat=(-?\d+\.\d+)&mlon=(-?\d+\.\d+)/, /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/];
    for (const p of pats) { const m = s.match(p); if (m) return { lat: +m[1], lng: +m[2] }; }
    return null;
  }

  /* Hymn numbers as typed ("12, 245", "12 245", [12, '245']) -> [12, 245]: whole numbers 1-2000, no repeats, in the order given. */
  function hymnNums(v) {
    const list = Array.isArray(v) ? v : String(v == null ? '' : v).split(/[^0-9]+/);
    const out = [];
    list.forEach((x) => { const n = parseInt(x, 10); if (n >= 1 && n <= 2000 && out.indexOf(n) < 0) out.push(n); });
    return out;
  }

  G.util = { hymnNums, esc, slugify, stripHtml, truncate, lagosToday, parseDate, fmtDate, fmtTime, fmtTimes, addDays, weekday, dateParts, isoLagos, sessionSlug, sessionKey, parseFrontMatter, stringifyFrontMatter, markdown, inline, youtubeId, videoInfo, uniqueBy, initials, telHref, waHref, coordsFromMapLink, MONTHS, DAYS };
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
