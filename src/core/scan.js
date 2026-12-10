/* Scan & Discover: phone-first pages that poster QR codes open. Not in the main navigation, not indexed.
   General pages  /ask/<question>/          unbranded riddle pages (fellowship named from the bridge screen on)
   Gospel pages   /go/<campus>/<page>/       branded for a university (its name, colours, logo, fellowship)
   Every address can carry a source tag ?s=<campus>-<place> so each poster is counted on its own, and so
   the response screen can suggest the right fellowship. Content lives in content/scan/. */
(function (G) {
  'use strict';
  const U = G.util, esc = U.esc;

  /* Brand palette, paired for daylight contrast (every pair is 4.5:1 or better for body text). */
  const COLOURS = {
    red: { label: 'Fire red', bg: '#C90500', fg: '#FFFFFF', btn: '#FFFFFF', btnFg: '#A30400', ac: '#FFD35D', qc: '#C90500', lg: 'white' },
    navy: { label: 'Army navy', bg: '#1B1464', fg: '#FFFFFF', btn: '#FFD35D', btnFg: '#1B1464', ac: '#FFD35D', qc: '#F60700', lg: 'reverse' },
    yellow: { label: 'Glory yellow', bg: '#FFD35D', fg: '#1B1464', btn: '#1B1464', btnFg: '#FFFFFF', ac: '#D40600', qc: '#D40600', lg: 'color' },
    blue: { label: 'Electric blue', bg: '#0064FF', fg: '#FFFFFF', btn: '#FFFFFF', btnFg: '#1B1464', ac: '#FFD35D', qc: '#0064FF', lg: 'reverse' },
    orange: { label: 'Flame orange', bg: '#FF420C', fg: '#120E3A', btn: '#120E3A', btnFg: '#FFFFFF', ac: '#FFFFFF', qc: '#E03500', lg: 'navy' },
    deep: { label: 'Deep blue', bg: '#024AA4', fg: '#FFFFFF', btn: '#FFD35D', btnFg: '#1B1464', ac: '#FFD35D', qc: '#024AA4', lg: 'reverse' }
  };
  /* WCAG contrast */
  function lum(hex) {
    const h = String(hex || '').replace('#', ''); if (!/^[0-9a-f]{6}$/i.test(h)) return 0;
    return [0, 2, 4].map((i) => { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  const ink = (bg) => (contrast(bg, '#FFFFFF') >= contrast(bg, '#120E3A') ? '#FFFFFF' : '#120E3A');
  const okHex = (x) => /^#[0-9a-f]{6}$/i.test(String(x || '').trim());
  /* A campus theme: its own main colour and accent; text colours picked for contrast. */
  function campusColours(c) {
    const bg = okHex(c.colour) ? c.colour.trim() : COLOURS.navy.bg;
    const btn = okHex(c.accent) ? c.accent.trim() : (ink(bg) === '#FFFFFF' ? '#FFFFFF' : '#120E3A');
    return { bg, fg: ink(bg), btn, btnFg: ink(btn) };
  }
  function themeOf(q, campus) {
    return COLOURS[q.colour] || COLOURS.navy;
  }

  /* ---------- model ---------- */
  const STEPS = ['scan', 'reveal', 'bridge', 'g1', 'g2', 'g3', 'g4', 'respond'];
  function prepare(raw, m, opts) {
    raw = raw || {};
    const cfg = Object.assign({ steps: [], prayer: '', notYet: '' }, raw.settings || {});
    const questions = (raw.questions || []).filter((q) => q && q.slug && q.line && (!q.draft || (opts && opts.preview)))
      .map((q) => Object.assign({ kind: 'general' }, q, { verses: versesOf(q) })).sort((a, b) => (a.order || 99) - (b.order || 99) || a.slug.localeCompare(b.slug));
    const campuses = (raw.campuses || []).filter((c) => c && c.slug && (c.short || c.name)).map((c0) => {
      const c = Object.assign({}, c0);
      c.chapterObj = c.chapter ? m.chapterBySlug[c.chapter] || null : null;
      return c;
    });
    m.chapters.forEach((ch) => { if (!campuses.some((c) => c.slug === ch.slug)) campuses.push({ slug: ch.slug, short: ch.shortName + (ch.campus ? ' ' + ch.campus : ''), name: ch.name, state: ch.state, chapter: ch.slug, chapterObj: ch, auto: true }); });
    campuses.sort((a, b) => a.slug.localeCompare(b.slug));
    if (!campuses.some((c) => c.slug === 'all')) campuses.push({ slug: 'all', short: '', name: '', national: true, auto: true });
    return { cfg, questions, campuses, general: questions.filter((q) => q.kind !== 'gospel'), gospel: questions.filter((q) => q.kind === 'gospel') };
  }
  function versesOf(q) { const v = (q.verses || []).filter((x) => x && x.text); return v.length ? v : (q.verseText ? [{ ref: q.verseRef || '', text: q.verseText }] : []); }
  const paras = (t, cls) => String(t || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(x) + '</p>').join('');
  const askPath = (q) => '/ask/' + q.slug + '/';
  const goPath = (c, q) => '/go/' + c.slug + '/' + q.slug + '/';

  /* What the page script needs to suggest a fellowship: every campus theme + every chapter (small). */
  function meetLine(c) { return (c.meetings || []).filter((x) => x.title && x.day).slice(0, 3).map((x) => x.title + ': ' + x.day + 's' + (x.time ? ' ' + U.fmtTimes(x.time, x.endTime) : '')).join(' · '); }
  function chapterBrief(ctx, c) {
    const v = c.venue || {};
    return { t: c.title, p: ctx.url(c.path), st: c.state || '', u: c.university || c.name || '', m: meetLine(c), v: v.name && !/to be confirmed/i.test(v.name) ? v.name : '', w: (c.contact && (c.contact.evangelism || c.contact.whatsapp)) || '' };
  }
  function gcCode(st) { const m = String(st.goatcounter || '').trim().toLowerCase().match(/^(?:https?:\/\/)?([a-z0-9-]+)(?:\.goatcounter\.com)?\/?/); return m ? m[1] : ''; }
  function siteData(ctx, S) {
    const m = ctx.m;
    const chapters = m.chapters.map((c) => Object.assign({ k: c.slug }, chapterBrief(ctx, c)));
    const campuses = {};
    S.campuses.filter((c) => !c.auto).forEach((c) => { campuses[c.slug] = { n: c.name || c.short, s: c.short || c.name, st: c.state || '', ch: c.chapterObj ? c.chapterObj.slug : '' }; });
    // chapters are campuses too, so a poster tagged lautech-... suggests GBMSF LAUTECH without a theme file
    m.chapters.forEach((c) => { if (!campuses[c.slug]) campuses[c.slug] = { n: c.name, s: c.shortName + (c.campus ? ' ' + c.campus : ''), st: c.state || '', ch: c.slug }; });
    const st = m.settings;
    return { chapters, campuses, nat: { wa: st.evangelismWhatsapp || st.whatsapp || '' } };
  }

  /* ---------- page ---------- */
  const CSS = (t) => {
    const dark = t.fg.toUpperCase() === '#FFFFFF';
    return ':root{--bg:' + t.bg + ';--fg:' + t.fg + ';--btn:' + t.btn + ';--btnfg:' + t.btnFg + ';--ac:' + (t.ac || t.btn) + ';--qc:' + (t.qc || t.bg) + ';--ink:#120E3A;' +
    '--tint:' + (dark ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.42)') + ';--line:' + (dark ? 'rgba(255,255,255,.22)' : 'rgba(18,14,58,.14)') + ';--deco:' + (dark ? 'rgba(255,255,255,.1)' : 'rgba(18,14,58,.07)') + '}' +
    '*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;overscroll-behavior-x:none}body{margin:0;background:radial-gradient(130% 70% at 100% 0,' + (dark ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.5)') + ',transparent 62%),radial-gradient(90% 50% at 0 100%,rgba(0,0,0,' + (dark ? '.18' : '.05') + '),transparent 70%),var(--bg);background-attachment:fixed;color:var(--fg);font:400 1.125rem/1.55 "Outfit Variable",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;overflow-x:hidden;overscroll-behavior-x:none}' +
    'a{color:inherit}main,footer{position:relative;z-index:1}main{flex:1;display:flex;flex-direction:column;width:100%;max-width:34rem;margin:0 auto;padding:max(1.25rem,env(safe-area-inset-top)) 1.35rem 1rem}' +
    /* soft moving shapes behind the page */
    '.deco{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;color:var(--deco)}.deco>*{position:absolute}' +
    '.deco .q{right:-9vw;bottom:2vh;font:900 min(31rem,118vw)/1 "Outfit Variable",sans-serif;color:var(--deco);transform:rotate(12deg);animation:fl 9s ease-in-out infinite}' +
    '.deco .ring{left:-70px;top:26%;width:190px;height:190px;border-radius:50%;border:16px solid var(--ac);opacity:.22;animation:fl 12s ease-in-out infinite reverse}' +
    '.deco .dot{right:7%;top:47%;width:16px;height:16px;border-radius:50%;background:var(--ac);opacity:.55;animation:fl 7s ease-in-out infinite}' +
    '.deco .fb{right:-16vw;bottom:-3vh;width:min(26rem,78vw);transform:rotate(9deg);animation:fl 10s ease-in-out infinite}.deco .fb svg{width:100%;height:auto;display:block}.deco .fb path{fill:var(--deco)}' +
    '.deco .sp{bottom:-40px;width:16px;opacity:0;animation:rise 9s linear infinite}.deco .sp svg{width:100%;height:auto;display:block}.deco .sp path{fill:var(--ac)}' +
    '.deco .s1{left:2%;animation-delay:0s}.deco .s2{right:3%;width:11px;animation-delay:3s}.deco .s3{left:4%;width:12px;animation-delay:6s}' +
    '@keyframes fl{0%,100%{translate:0 0}50%{translate:0 -14px}}@keyframes rise{0%{transform:translateY(0);opacity:0}15%{opacity:.45}100%{transform:translateY(-105vh);opacity:0}}' +
    /* header (gospel pages): brand lockup */
    '.top{display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.25rem 0 .9rem}.top .lk svg{height:42px;width:auto;max-width:72vw;display:block}.top .lk.h svg{height:50px}.top img{width:42px;height:42px;flex:none;object-fit:contain;border-radius:50%;background:#fff;padding:5px}' +
    '.eb{display:flex;align-items:center;gap:.45rem;font-size:.8rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;margin:0 0 .9rem;opacity:.95}.eb svg{height:15px;width:auto;flex:none}.eb path{fill:var(--ac)}' +
    '.sc{flex:1;display:flex;flex-direction:column;justify-content:center;padding:1rem 0 1.5rem}.js .sc{display:none}.js .sc.on{display:flex}.nojs-sep{border:0;border-top:2px solid currentColor;opacity:.25;margin:2rem 0}.js .nojs-sep{display:none}' +
    'h1,h2{font-weight:900;letter-spacing:-.03em;margin:0 0 1rem;line-height:1}h1{font-size:clamp(3rem,15.5vw,4.75rem)}h2{font-size:clamp(2rem,9vw,2.8rem);line-height:1.04}h1 .ln{display:block}.ac{color:var(--ac)}' +
    '.kick{font-size:.8rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;opacity:.9;margin:0 0 .7rem}' +
    '.prog{display:flex;gap:6px;margin:0 0 1.1rem}.prog i{flex:1;height:7px;border-radius:9px;background:var(--line)}.prog i.on{background:var(--ac)}' +
    '.sub{font-size:1.3rem;font-weight:500;line-height:1.35;opacity:.95;margin:0 0 1.25rem}' +
    'p{margin:0 0 1rem}.lead{font-size:1.2rem;line-height:1.5}' +
    /* soft white cards */
    'blockquote{position:relative;margin:0 0 1.35rem;padding:2.3rem 1.25rem 1.15rem;background:rgba(255,255,255,.97);color:var(--ink);border-radius:26px;font-size:1.2rem;line-height:1.5;box-shadow:0 14px 36px rgba(10,8,40,.18)}' +
    'blockquote:before{content:"\\201C";position:absolute;top:.05em;left:1.05rem;font:900 4.2rem/1 "Outfit Variable",sans-serif;color:var(--qc)}blockquote cite{display:block;margin-top:.65rem;font-style:normal;font-weight:700;font-size:.82rem;letter-spacing:.1em;text-transform:uppercase;opacity:.65}' +
    '.invite{display:flex;gap:.65rem;align-items:flex-start;background:var(--tint);border:1px solid var(--line);border-radius:22px;padding:1rem 1.1rem;margin:0 0 1rem;font-size:1rem;line-height:1.45}.invite svg{height:20px;width:auto;flex:none;margin-top:1px}.invite path{fill:var(--ac)}.invite a{font-weight:700}' +
    '.bar{display:grid;gap:.8rem;margin-top:1.35rem}' +
    '.b{display:flex;align-items:center;justify-content:center;gap:.5rem;min-height:58px;padding:.85rem 1.4rem;border-radius:999px;border:0;background:var(--btn);color:var(--btnfg);font:inherit;font-weight:800;font-size:1.15rem;text-align:center;text-decoration:none;cursor:pointer;width:100%;line-height:1.25;box-shadow:0 5px 0 rgba(0,0,0,.18),0 12px 26px rgba(0,0,0,.14);transition:transform .15s ease,box-shadow .15s ease}' +
    '.b:active{transform:translateY(4px);box-shadow:0 1px 0 rgba(0,0,0,.18),0 4px 10px rgba(0,0,0,.12)}.b:after{content:"\\2192";font-weight:900;transition:transform .2s}.b:hover:after{transform:translateX(3px)}.b[data-choice]:after,[data-back]:after,.b2:after{content:none}' +
    '[data-reveal]{animation:pulse 2.4s ease-out infinite}[data-reveal]:after{content:"\\2726"}@keyframes pulse{0%{box-shadow:0 5px 0 rgba(0,0,0,.18),0 0 0 0 var(--btn)}70%{box-shadow:0 5px 0 rgba(0,0,0,.18),0 0 0 16px transparent}100%{box-shadow:0 5px 0 rgba(0,0,0,.18),0 0 0 0 transparent}}' +
    '.b2{background:var(--tint);color:var(--fg);box-shadow:inset 0 0 0 2px var(--line)}.b2:active{box-shadow:inset 0 0 0 2px var(--line)}' +
    '.b:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid var(--fg);outline-offset:3px}' +
    '.hide{display:none!important}.rv{transition:opacity .6s ease,transform .6s cubic-bezier(.2,.8,.2,1)}.rv.pre{opacity:0;transform:translateY(18px)}' +
    '.card{background:rgba(255,255,255,.97);color:var(--ink);border-radius:26px;padding:1.35rem 1.25rem;margin:0 0 1rem;box-shadow:0 14px 36px rgba(10,8,40,.16)}.card h3{margin:0 0 .5rem;font-size:1.35rem;font-weight:800;line-height:1.2}.card p{font-size:1.05rem}.card .b{background:var(--ink);color:#fff}.card .b2{background:#F1F0F8;color:var(--ink);box-shadow:none}' +
    '.who{font-size:.98rem;background:var(--tint);border:1px solid var(--line);border-radius:999px;padding:.65rem 1.1rem;margin:0 0 1.25rem;display:inline-block}.choices{display:grid;gap:.8rem}.choices .b{justify-content:space-between;text-align:left}.choices .b:after{content:"\\2192";opacity:.7}[data-join]{margin-top:1.5rem}' +
    '.list{margin:.25rem 0 0;padding:0;list-style:none}.list li{padding:.6rem 0;border-top:1px solid #e3e2f0}.list a{font-weight:700}.small{font-size:.9rem;opacity:.85}' +
    'footer{padding:1rem 1.25rem max(1.25rem,env(safe-area-inset-bottom));text-align:center;font-size:.9rem;opacity:.9}footer a{font-weight:700}footer .fw{display:block;margin-bottom:.35rem}' +
    /* screens slide in, one piece after another */
    '.js .sc.on>*{animation:up .55s cubic-bezier(.2,.8,.2,1) both}.js .sc.on>:nth-child(2){animation-delay:.07s}.js .sc.on>:nth-child(3){animation-delay:.14s}.js .sc.on>:nth-child(4){animation-delay:.21s}.js .sc.on>:nth-child(n+5){animation-delay:.28s}' +
    '@keyframes up{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}' +
    '.fw .sc.on>*{animation-name:inr}.bk .sc.on>*{animation-name:inl}@keyframes inr{from{opacity:0;transform:translateX(34px)}to{opacity:1;transform:none}}@keyframes inl{from{opacity:0;transform:translateX(-34px)}to{opacity:1;transform:none}}' +
    '.sw{display:none;font-weight:600;letter-spacing:.04em;text-transform:none;opacity:.85}@media (hover:none) and (pointer:coarse){.js .sw{display:inline}}' +
    '@media (prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}.rv.pre{opacity:1;transform:none}.deco .sp{display:none}}';
  };
  /* The big line: one short sentence per line, the last one (or the last word) in the accent colour. */
  function titleHtml(line) {
    const ps = String(line).match(/[^.?!:]+[.?!:]+["”’]?|[^.?!:]+$/g) || [String(line)];
    const parts = ps.map((x) => x.trim()).filter(Boolean);
    if (parts.length > 1) return parts.map((x, i) => '<span class="ln' + (i === parts.length - 1 ? ' ac' : '') + '">' + esc(x) + '</span>').join(' ');
    const w = String(line).trim().split(' '), last = w.pop();
    return (w.length ? esc(w.join(' ')) + ' ' : '') + '<span class="ac">' + esc(last) + '</span>';
  }
  const flameBigSvg = () => G.brand.flameBig('#F60700').replace(/ role="img"[^>]*>/, ' aria-hidden="true">').replace(/<title>.*?<\/title>/, '');
  const flameSvg = () => G.brand.flame('#F60700').replace(/ role="img"[^>]*>/, ' aria-hidden="true">').replace(/<title>.*?<\/title>/, '');

  function verse(ref, text) { return text ? '<blockquote>' + esc(text) + '<cite>' + esc(ref) + ' (WEB)</cite></blockquote>' : ''; }

  function page(ctx, S, q, campus) {
    const m = ctx.m, s = m.settings, cfg = S.cfg;
    const t = themeOf(q, campus);
    const gospel = q.kind === 'gospel';
    const key = gospel ? 'go/' + campus.slug + '/' + q.slug : 'ask/' + q.slug;
    const steps = (cfg.steps || []).filter((x) => x && x.title).slice(0, 4);
    const ch = campus && campus.chapterObj;
    const fellowName = ch ? ch.title : (s.shortName || 'GBMSF');
    const topName = ch ? ch.title : (s.siteName || fellowName);
    const others = gospel ? [] : S.general.filter((x) => x.slug !== q.slug).map((x) => x.slug);
    const nextNoJs = others.length ? ctx.url('/ask/' + others[0] + '/') : '';
    const lockup = ch ? G.brand.chapterLockup((ch.shortName + (ch.campus ? ' ' + ch.campus : '') + ' ' + (ch.type === 'cell' ? 'Cell' : 'Chapter')).toUpperCase(), t.lg || 'reverse', { title: topName }) : G.brand.horizontal(t.lg || 'reverse');
    const top = gospel ? '<header class="top"><span class="lk' + (ch ? '' : ' h') + '">' + lockup + '</span>' + (campus.logo ? '<img src="' + esc(ctx.media(campus.logo)) + '" alt="' + esc(campus.short || campus.name) + '">' : '') + '</header>' : '';
    const deco = '<div class="deco" aria-hidden="true">' + (gospel
      ? '<span class="fb">' + flameBigSvg() + '</span><span class="sp s1">' + flameSvg() + '</span><span class="sp s2">' + flameSvg() + '</span><span class="sp s3">' + flameSvg() + '</span>'
      : '<span class="q">?</span><span class="ring"></span><span class="dot"></span>') + '</div>';
    const sec = (id, inner, extra) => '<section class="sc' + (extra || '') + '" id="' + id + '" data-step="' + id + '" aria-labelledby="' + id + '-h">' + inner + '</section><hr class="nojs-sep">';
    const invite = !gospel ? '' : ch
      ? '<p class="invite">' + flameSvg() + '<span>You are welcome at <b>' + esc(ch.title) + '</b>.' + (meetLine(ch) ? ' ' + esc(meetLine(ch)) + '.' : '') + ' <a href="' + ctx.url(ch.path) + '">Join us</a></span></p>'
      : '<p class="invite">' + flameSvg() + '<span>' + (campus.national ? 'You are welcome at GBMSF. Find a fellowship near you, or a Bible-believing fellowship on your campus. We will help you.' : 'No GBMSF fellowship at ' + esc(campus.short || campus.name) + ' yet. Join a Bible-believing fellowship on campus. We will help you find one.') + '</span></p>';
    let body = '';
    // 1-2: question + reveal
    body += sec('scan', (gospel ? '' : '') + (gospel ? '<p class="eb">' + flameSvg() + (campus.national ? 'For every student' : 'For students of ' + esc(campus.short || campus.name)) + '</p>' : '') + '<h1 id="scan-h">' + titleHtml(q.line) + '</h1>' + (q.sub ? '<p class="sub">' + esc(q.sub) + '</p>' : '') +
      '<div class="bar" data-before><button class="b" type="button" data-reveal>Reveal</button></div>' +
      '<div class="rv" data-after>' + (q.verses[0] ? verse(q.verses[0].ref, q.verses[0].text) : '') + paras(q.reveal, 'lead') + invite +
      '<div class="bar"><a class="b" href="#bridge" data-go="bridge">' + esc(q.bridgeLabel || 'Go deeper') + '</a>' + (others.length ? '<a class="b b2" href="' + esc(nextNoJs) + '" data-more>Another question</a>' : '') + '</div></div>', ' on');
    // 3: bridge
    body += sec('bridge', '<p class="kick">' + esc(q.bridgeLabel || 'Go deeper') + '</p><h2 id="bridge-h">' + esc(q.bridgeText || '') + '</h2>' + q.verses.slice(1).map((v) => verse(v.ref, v.text)).join('') + '<div class="bar"><a class="b" href="#g1" data-go="g1">Keep going</a></div>');
    // 4: gospel path
    steps.forEach((st, i) => {
      const id = 'g' + (i + 1), next = i + 1 < steps.length ? 'g' + (i + 2) : 'respond';
      body += sec(id, '<div class="prog" aria-hidden="true">' + steps.map((_, j) => '<i' + (j <= i ? ' class="on"' : '') + '></i>').join('') + '</div><p class="kick">' + (i + 1) + ' of ' + steps.length + (i === 0 ? '<span class="sw"> · swipe or tap</span>' : '') + '</p><h2 id="' + id + '-h">' + esc(st.title) + '</h2><p class="lead">' + esc(st.text) + '</p>' + verse(st.verseRef, st.verseText) +
        '<div class="bar"><a class="b" href="#' + next + '" data-go="' + next + '">' + esc(st.button || 'Next') + '</a></div>');
    });
    // 5: response (WhatsApp to the evangelism contact, message pre-filled)
    const wa = (kind, label, cls) => '<a class="b' + (cls || '') + '" href="' + ctx.url('/contact/') + '" data-wa="' + kind + '" target="_blank" rel="noopener">' + esc(label) + '</a>';
    const note = '<p class="small" style="margin:.75rem 0 0">Opens WhatsApp. Only our evangelism team sees your message.</p>';
    body += sec('respond', '<h2 id="respond-h">What will you do?</h2>' +
      '<p class="who"><b>From ' + esc(s.siteName || 'GBMSF') + '<span data-wch>' + (ch ? ', ' + esc(ch.title.replace(/^GBMSF /, '')) : '') + '</span>.</b></p>' +
      '<div class="choices" data-choices>' +
      '<button class="b" type="button" data-choice="prayed">Receive Jesus</button>' +
      '<button class="b" type="button" data-choice="follower">I already follow Jesus</button>' +
      '<button class="b" type="button" data-choice="ask">Ask a question or ask for prayer</button>' +
      '<button class="b b2" type="button" data-choice="notyet">Not yet</button></div>' +
      '<div class="card hide" data-panel="prayed"><h3>Pray this to God</h3><p>' + esc(cfg.prayer || '') + '</p><p><b>Prayed it? Tell us. We will help you take the next step.</b></p>' + wa('prayed', 'I prayed: tell GBMSF') + note + '</div>' +
      '<div class="card hide" data-panel="follower"><h3>Welcome, family</h3><p>Join a fellowship near you and grow with others.</p>' + wa('follower', 'Chat with us on WhatsApp') + note + '</div>' +
      '<div class="card hide" data-panel="ask"><h3>Ask us anything</h3><p>No question is too small. We can also pray with you.</p><div class="bar" style="margin-top:0">' + wa('question', 'Ask a question') + wa('prayer', 'Ask for prayer', ' b2') + '</div>' + note + '</div>' +
      '<div class="card hide" data-panel="notyet"><p>' + esc(cfg.notYet || 'No pressure.') + '</p>' + (others.length ? '<a class="b" href="' + esc(nextNoJs) + '" data-more>Another question</a>' : '') + '</div>' +
      '<div class="bar" style="margin-top:0"><button class="b b2 hide" type="button" data-back>Back to the choices</button></div>' +
      '<div class="card" data-join><h3>Join a fellowship</h3><div data-join-body><p>Find a GBMSF fellowship near you.</p><a class="b" href="' + ctx.url('/chapters/') + '">See our chapters</a></div></div>');

    const data = Object.assign(siteData(ctx, S), { key, gc: gcCode(s), more: others.map((x) => ctx.url('/ask/' + x + '/')), fixed: campus && !campus.national ? campus.slug : '', site: ctx.url('/'), name: s.shortName || 'GBMSF' });
    const foot = '<footer><span class="fw' + (gospel ? '' : ' hide') + '" data-fw>' + esc(cfg.footer || 'Scan & Discover') + ' · from <span data-fname>' + esc(fellowName) + '</span></span><a href="' + ctx.url('/') + '">' + esc(String(s.siteUrl || 'gbmsf.org').replace(/^https?:\/\//, '')) + '</a></footer>';
    const html = '<!doctype html><html lang="en-NG"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
      '<title>' + esc(q.line) + '</title><meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="' + t.bg + '"><meta name="referrer" content="no-referrer">' +
      '<link rel="icon" href="' + ctx.url('/favicon-48.png') + '" sizes="48x48" type="image/png"><link rel="icon" href="' + ctx.url('/favicon.svg') + '" type="image/svg+xml">' +
      '<link rel="preload" href="' + ctx.asset('fonts/outfit-latin-wght-normal.woff2') + '" as="font" type="font/woff2" crossorigin>' +
      '<style>@font-face{font-family:"Outfit Variable";font-style:normal;font-display:swap;font-weight:100 900;src:url(' + ctx.asset('fonts/outfit-latin-wght-normal.woff2') + ') format("woff2-variations")}' + CSS(t) + '</style>' +
      '<script>document.documentElement.className="js"</script>' + (ctx.previewScript || '') + '</head><body>' + deco + '<main>' + top + body + '</main>' + foot +
      '<script>window.SD=' + JSON.stringify(data).replace(/</g, '\\u003c') + ';' + SCRIPT + '</script></body></html>';
    return { key, html, path: '/' + key + '/' };
  }

  /* Page behaviour: screens, reveal, "another question", fellowship suggestion, counting, the form. Plain ES5. */
  const SCRIPT = '(' + function () {
    var D = window.SD, doc = document, $ = function (s, r) { return (r || doc).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
    var qs = {}; location.search.replace(/^\?/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) qs[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
    var src = String(qs.s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
    var ss = { get: function (k) { try { return JSON.parse(sessionStorage.getItem('sd.' + k)); } catch (e) { return null; } }, set: function (k, v) { try { sessionStorage.setItem('sd.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
    /* campus from the page (gospel pages) or from the start of the source tag */
    var camp = D.fixed || '';
    if (!camp && src) Object.keys(D.campuses).sort(function (a, b) { return b.length - a.length; }).some(function (k) { if (src === k || src.indexOf(k + '-') === 0) { camp = k; return true; } return false; });
    var C = camp && D.campuses[camp];
    var chap = C && C.ch ? D.chapters.filter(function (c) { return c.k === C.ch; })[0] : null;
    if (chap) { $$('[data-fname]').forEach(function (e) { e.textContent = chap.t; }); var wch = $('[data-wch]'); if (wch) wch.textContent = ', ' + chap.t.replace(/^GBMSF /, ''); }
    /* counting: one ping per screen per visit, no cookies, no ids */
    var seen = ss.get('steps') || {};
    function hit(path) { try { new Image().src = 'https://' + D.gc + '.goatcounter.com/count?e=true&p=' + encodeURIComponent(path) + '&rnd=' + Math.random().toString(36).slice(2); } catch (e) { /* offline */ } }
    function count(step) {
      var k = D.key + '|' + step; if (seen[k] || !D.gc) return; seen[k] = 1; ss.set('steps', seen);
      hit('/sd/' + D.key + '/' + step);
      if (step === 'scan') hit('/sd/poster/' + (src || 'no-tag'));
    }
    count(qs.v ? 'next' : 'scan');
    /* "Another question": one not seen in this visit, then loop back */
    var visited = ss.get('seen') || []; if (visited.indexOf(location.pathname) < 0) { visited.push(location.pathname); ss.set('seen', visited); }
    function nextUrl() {
      var left = D.more.filter(function (u) { return visited.indexOf(u) < 0; });
      if (!left.length) { visited = [location.pathname]; ss.set('seen', visited); left = D.more; }
      var u = left[Math.floor(Math.random() * left.length)];
      return u + '?' + (src ? 's=' + encodeURIComponent(src) + '&' : '') + 'v=1';
    }
    $$('[data-more]').forEach(function (a) { a.addEventListener('click', function (e) { if (!D.more.length) return; e.preventDefault(); location.href = nextUrl(); }); });
    /* screens */
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function show(id, push) {
      var el = doc.getElementById(id); if (!el) return;
      $$('.sc').forEach(function (s) { s.classList.toggle('on', s === el); });
      if (id !== 'scan') { var fw = $('[data-fw]'); if (fw) fw.classList.remove('hide'); }
      window.scrollTo(0, 0);
      var hd = el.querySelector('h1,h2'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); }
      if (push) { try { history.pushState({ sd: id }, '', '#' + id); } catch (e) { /* preview */ } }
      count(id === 'scan' ? (revealed ? 'reveal' : 'scan') : id);
    }
    var revealed = false;
    var after = $('[data-after]'), before = $('[data-before]');
    after.classList.add('hide', 'pre');
    $('[data-reveal]').addEventListener('click', function () {
      revealed = true; before.classList.add('hide'); after.classList.remove('hide');
      if (reduce) after.classList.remove('pre'); else requestAnimationFrame(function () { requestAnimationFrame(function () { after.classList.remove('pre'); }); });
      var bq = after.querySelector('blockquote'); if (bq) { bq.setAttribute('tabindex', '-1'); bq.focus({ preventScroll: true }); }
      count('reveal');
    });
    var root = doc.documentElement, depth = 0;
    function dir(d) { root.classList.remove('fw', 'bk'); if (d) root.classList.add(d); }
    function cur() { var on = $('.sc.on'); return on ? on.id : 'scan'; }
    function forward(id) { dir('fw'); depth++; show(id, true); }
    $$('[data-go]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); forward(a.getAttribute('data-go')); }); });
    window.addEventListener('popstate', function () { var id = (location.hash || '#scan').slice(1); dir('bk'); if (depth > 0) depth--; show(doc.getElementById(id) ? id : 'scan', false); });
    /* swipe: left = the screen's main button, right = back. Only clear sideways swipes count, so scrolling up and down is untouched. */
    var order = $$('.sc').map(function (x) { return x.id; });
    function nextOf(id) { var el = doc.getElementById(id), a = el && el.querySelector('.bar a[data-go]'); return a && a.offsetParent !== null ? a.getAttribute('data-go') : ''; }
    function backFrom(id) {
      if (id === 'scan') return;
      if (depth > 0) { history.back(); return; }
      var i = order.indexOf(id); if (i > 0) { dir('bk'); show(order[i - 1], true); }
    }
    var t0 = null;
    doc.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { t0 = null; return; }
      var t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY, at: Date.now() };
    }, { passive: true });
    doc.addEventListener('touchend', function (e) {
      if (!t0) return; var t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y, ms = Date.now() - t0.at; t0 = null;
      if (ms > 800 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      if (window.getSelection && String(window.getSelection())) return;
      var id = cur();
      if (dx < 0) { var n = nextOf(id); if (n) { forward(n); count('swipe'); } }
      else backFrom(id);
    }, { passive: true });
    if (location.hash && location.hash !== '#scan' && doc.getElementById(location.hash.slice(1))) { revealed = true; before.classList.add('hide'); after.classList.remove('hide', 'pre'); show(location.hash.slice(1), false); }
    /* fellowship suggestion */
    function esc(t) { var d = doc.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; }
    function chapterItem(c) { return '<li><a href="' + esc(c.p) + '">' + esc(c.t) + '</a><br><span class="small">' + esc(c.u) + (c.st ? ', ' + esc(c.st) : '') + '</span></li>'; }
    var jb = $('[data-join-body]');
    if (jb) {
      if (chap) {
        jb.innerHTML = '<p><b>' + esc(chap.t) + '</b> meets at ' + esc(C.s) + '.' + (chap.m ? '<br><span class="small">' + esc(chap.m) + '</span>' : '') + (chap.v ? '<br><span class="small">Venue: ' + esc(chap.v) + '</span>' : '') + '</p><a class="b" href="' + esc(chap.p) + '">Visit ' + esc(chap.t) + '</a>';
      } else {
        var near = C ? D.chapters.filter(function (c) { return c.st && c.st === C.st; }) : [];
        if (!near.length) near = D.chapters.slice(0, 3);
        jb.innerHTML = '<p>' + (C ? 'There is no ' + esc(D.name) + ' fellowship at ' + esc(C.s) + ' yet. Join a Bible-believing fellowship on your campus, and tell us: we will help you find one.' : 'Join a Bible-believing fellowship where you study. Tell us where you are and we will help you find one.') + '</p>' +
          (near.length ? '<p class="small" style="margin:0">' + (C && near[0].st === C.st ? 'GBMSF chapters in ' + esc(C.st) : 'Some GBMSF chapters') + '</p><ul class="list">' + near.slice(0, 4).map(chapterItem).join('') + '</ul>' : '') +
          '<div class="bar"><a class="b b2" href="' + esc(D.site) + 'chapters/">All chapters</a></div>';
      }
    }
    /* responses: WhatsApp with a pre-filled message that names the poster */
    var choices = $('[data-choices]'), back = $('[data-back]'), panels = $$('[data-panel]');
    var num = String((chap && chap.w) || D.nat.wa || '').replace(/[^0-9]/g, ''); if (num.charAt(0) === '0') num = '234' + num.slice(1);
    var hi = 'Hi ' + D.name + ' (' + (src || D.key) + '), ';
    var TEXT = { prayed: hi + 'I just prayed to receive Jesus.', follower: hi + 'I already follow Jesus. I would like to join a fellowship.', question: hi + 'I have a question: ', prayer: hi + 'please pray for me about: ' };
    $$('[data-wa]').forEach(function (a) {
      var kind = a.getAttribute('data-wa');
      if (num) a.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(TEXT[kind]);
      a.addEventListener('click', function () { count('wa-' + kind); });
    });
    function reset() { panels.forEach(function (p) { p.classList.add('hide'); }); choices.classList.remove('hide'); back.classList.add('hide'); }
    function open(kind) {
      panels.forEach(function (p) { p.classList.add('hide'); }); choices.classList.add('hide'); back.classList.remove('hide');
      var p = $('[data-panel="' + kind + '"]'); if (p) { p.classList.remove('hide'); var f = p.querySelector('h3,p'); if (f) { f.setAttribute('tabindex', '-1'); f.focus(); } }
      count('choice-' + kind);
    }
    $$('[data-choice]').forEach(function (b) { b.addEventListener('click', function () { open(b.getAttribute('data-choice')); }); });
    back.addEventListener('click', reset);
  }.toString() + ')();';

  function build(ctx, rawScan) {
    const S = prepare(rawScan, ctx.m, { preview: ctx.preview });
    const files = {}, list = [];
    S.general.forEach((q) => { const p = page(ctx, S, q, null); files[p.key + '/index.html'] = p.html; list.push(p.path); });
    S.campuses.forEach((c) => S.gospel.forEach((q) => { const p = page(ctx, S, q, c); files[p.key + '/index.html'] = p.html; list.push(p.path); }));
    return { files, paths: list, model: S };
  }

  G.scan = { build, prepare, COLOURS, contrast, campusColours, themeOf, askPath, goPath, STEPS };
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
