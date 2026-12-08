/* Analytics: reads the GoatCounter statistics API from the browser and shows the website and Scan & Discover
   numbers as charts and tables, with a printable report. The API key stays in this browser only (never in the
   repository, which is public). GoatCounter answers cross-origin requests, so no server is needed. */
(function () {
  var G = window.GBMSF;
  var KEY = 'gcKey';
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var nf = function (n) { return Math.round(n || 0).toLocaleString('en-NG'); };
  var pct = function (a, b) { return b ? Math.round(100 * a / b) + '%' : '–'; };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function dlabel(d, long) { var x = new Date(d + 'T12:00:00'); return (long ? DAY[x.getDay()] + ' ' : '') + x.getDate() + ' ' + MON[x.getMonth()] + (long ? ' ' + x.getFullYear() : ''); }
  function ymd(x) { return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }

  /* ---------- periods ---------- */
  var PERIODS = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['year', 'This year'], ['custom', 'Choose dates…']];
  function range(p, from, to) {
    var now = new Date(), end = new Date(now), start;
    if (p === 'custom' && from && to) { start = new Date(from + 'T00:00:00'); end = new Date(to + 'T23:00:00'); }
    else if (p === 'year') start = new Date(now.getFullYear(), 0, 1);
    else { start = new Date(now); start.setDate(start.getDate() - (parseInt(p, 10) || 30) + 1); start.setHours(0, 0, 0, 0); }
    var days = []; for (var d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) days.push(ymd(d));
    var endH = new Date(end); endH.setMinutes(0, 0, 0); endH.setHours(endH.getHours() + 1);
    return { start: start.toISOString().replace(/\.\d+Z$/, 'Z'), end: endH.toISOString().replace(/\.\d+Z$/, 'Z'), days: days, label: dlabel(days[0], false) + ' – ' + dlabel(days[days.length - 1], true) };
  }

  /* ---------- API (4 requests a second at most) ---------- */
  var last = 0;
  function api(host, key, path, params) {
    var q = Object.keys(params || {}).map(function (k) { var v = params[k]; return [].concat(v).map(function (x) { return encodeURIComponent(k) + '=' + encodeURIComponent(x); }).join('&'); }).filter(Boolean).join('&');
    var wait = Math.max(0, last + 300 - Date.now()); last = Date.now() + wait;
    return new Promise(function (r) { setTimeout(r, wait); }).then(function () {
      return fetch(host + '/api/v0/' + path + (q ? '?' + q : ''), { headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' } });
    }).then(function (res) {
      if (res.status === 401) throw new Error('GoatCounter did not accept the API key. Check it under Setup.');
      if (res.status === 403) throw new Error('This API key cannot read statistics. Make a new key with "Read statistics" ticked.');
      if (res.status === 429) return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return api(host, key, path, params); });
      if (!res.ok) throw new Error('GoatCounter answered ' + res.status + '. Try again in a minute.');
      return res.json();
    }, function (e) { if (e && e.message && /GoatCounter/.test(e.message)) throw e; throw new Error('Could not reach GoatCounter. If you use an ad blocker or Brave Shields, pause it for this page and press Refresh. Otherwise check the internet connection.'); });
  }
  /* every path in the period, 100 at a time */
  function allHits(call, R) {
    var out = [], seen = {};
    function page(n) {
      var p = { start: R.start, end: R.end, limit: 100, group: 'day' };
      if (out.length) p.exclude_paths = out.map(function (x) { return x.path_id; });
      return call('stats/hits', p).then(function (d) {
        var fresh = (d.hits || []).filter(function (x) { if (seen[x.path_id]) return false; seen[x.path_id] = 1; return true; });
        out = out.concat(fresh);
        return d.more && fresh.length && n < 15 ? page(n + 1) : out;
      });
    }
    return page(1);
  }
  function load(call, R) {
    var res = {};
    return call('stats/total', { start: R.start, end: R.end }).then(function (t) { res.total = t; return allHits(call, R); })
      .then(function (h) { res.hits = h; return ['toprefs', 'locations', 'systems', 'browsers', 'sizes'].reduce(function (pr, k) { return pr.then(function () { return call('stats/' + k, { start: R.start, end: R.end, limit: 10 }).then(function (d) { res[k] = d.stats || []; }, function () { res[k] = []; }); }); }, Promise.resolve()); })
      .then(function () { return res; });
  }

  /* ---------- sample data, same shapes as the API (demo mode and "See a sample") ---------- */
  function sampleCall(ctx) {
    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    return function (path, p) {
      var R = { days: [] }; for (var d = new Date(p.start); d <= new Date(p.end); d.setDate(d.getDate() + 1)) R.days.push(ymd(d));
      var series = function (base, wk) { return R.days.map(function (day) { var w = new Date(day).getDay(); return { day: day, daily: Math.max(0, Math.floor(base * (0.6 + rnd() * 0.8) * (w === 0 ? wk : 1) + rnd())) }; }); };
      var hit = function (id, pth, title, base, ev, wk) { var st = series(base, wk || 1); return { path_id: id, path: pth, title: title, event: !!ev, count: st.reduce(function (a, x) { return a + x.daily; }, 0), stats: st }; };
      if (path === 'stats/hits') {
        if (p.exclude_paths) return Promise.resolve({ hits: [], more: false });
        var hs = [hit(1, '/', 'GBMSF home', 60, 0, 1.8), hit(2, '/lautech/', 'GBMSF LAUTECH Chapter', 22, 0, 2.2), hit(3, '/uniilesha/', 'GBMSF UNIILESHA Chapter', 18, 0, 2), hit(4, '/events/', 'Events', 14), hit(5, '/leadership/', 'Leadership', 12), hit(6, '/blog/', 'Blog', 9), hit(7, '/resources/workers-training-manual/', "Workers' Training Manual", 7), hit(8, '/about/', 'About', 8), hit(9, '/futa/', 'GBMSF FUTA Cell', 6), hit(10, '/oau/', 'GBMSF OAU Cell', 6)];
        var id = 100, tags = ['lautech-gate', 'lautech-library', 'lautech-cafeteria', 'fuadsi-library', 'fuadsi-hostel-a', 'uniilesha-sub', 'library'];
        tags.forEach(function (t, i) { hs.push(hit(id++, '/sd/poster/' + t, '', [9, 6, 4, 7, 5, 3, 2][i], 1)); });
        [['ask/hungry', 10], ['ask/battery', 8], ['ask/free-gift', 6], ['go/lautech/follow-me', 7], ['go/fuadsi/rest', 5], ['go/all/i-know-your-name', 3]].forEach(function (k) {
          var b = k[1], steps = [['scan', 1], ['reveal', 0.8], ['bridge', 0.55], ['g1', 0.45], ['g2', 0.4], ['g3', 0.36], ['g4', 0.33], ['respond', 0.3], ['choice-prayed', 0.08], ['choice-follower', 0.07], ['choice-ask', 0.06], ['choice-notyet', 0.05], ['wa-prayed', 0.05], ['wa-follower', 0.04], ['wa-question', 0.03], ['wa-prayer', 0.025], ['next', 0.2]];
          steps.forEach(function (s) { hs.push(hit(id++, '/sd/' + k[0] + '/' + s[0], '', b * s[1], 1)); });
        });
        return Promise.resolve({ hits: hs, more: false });
      }
      if (path === 'stats/total') return Promise.resolve({ total: 0, total_events: 0, stats: [] });
      var lists = { toprefs: [['WhatsApp', 140], ['Google', 96], ['Instagram', 54], ['Facebook', 31], ['(no link)', 220]], locations: [['Nigeria', 610], ['United Kingdom', 22], ['United States', 14], ['Ghana', 6]], systems: [['Android', 470], ['iOS', 120], ['Windows', 52], ['macOS', 10]], browsers: [['Chrome', 420], ['Safari', 118], ['Opera', 64], ['Samsung Internet', 40], ['Firefox', 10]], sizes: [['Phones', 560], ['Tablets', 30], ['Computers', 62]] };
      return Promise.resolve({ stats: (lists[path.replace('stats/', '')] || []).map(function (x, i) { return { id: String(i), name: x[0], count: Math.round(x[1] * (0.8 + rnd() * 0.4)) }; }), more: false });
    };
  }

  /* ---------- crunch ---------- */
  function dailyOf(hits, days) { var m = {}; days.forEach(function (d) { m[d] = 0; }); hits.forEach(function (x) { (x.stats || []).forEach(function (s) { if (s.day in m) m[s.day] += s.daily || 0; }); }); return days.map(function (d) { return { day: d, n: m[d] }; }); }
  function website(res, R) {
    var pages = res.hits.filter(function (x) { return !x.event && !/^\/sd\//.test(x.path); });
    var events = res.hits.filter(function (x) { return x.event && !/^\/sd\//.test(x.path) && !/^\/?(wa-|choice-)/.test(x.path); });
    var daily = dailyOf(pages, R.days), total = pages.reduce(function (a, x) { return a + (x.count || 0); }, 0);
    var top = daily.reduce(function (a, x) { return x.n > a.n ? x : a; }, { n: -1 });
    return { pages: pages.slice().sort(function (a, b) { return b.count - a.count; }), events: events, daily: daily, total: total, busiest: top, avg: total / Math.max(1, R.days.length) };
  }
  var STEP_NAMES = [['opened', 'Opened the page'], ['reveal', 'Tapped Reveal'], ['bridge', 'Went deeper'], ['g1', 'Gospel 1: the problem'], ['g2', 'Gospel 2'], ['g3', 'Gospel 3'], ['g4', 'Gospel 4'], ['respond', '"What will you do?"'], ['wa', 'Sent a WhatsApp message']];
  var CHOICES = [['prayed', 'Receive Jesus'], ['follower', 'Already follow Jesus'], ['ask', 'Question or prayer'], ['notyet', 'Not yet']];
  var WA = [['prayed', 'I prayed'], ['follower', 'Want to join a fellowship'], ['question', 'Asked a question'], ['prayer', 'Asked for prayer']];
  function scan(res, R, ctx) {
    var sd = res.hits.filter(function (x) { return /^\/sd\//.test(x.path); });
    var posters = [], pages = {}, steps = {}, choice = {}, wa = {};
    sd.forEach(function (x) {
      var p = x.path.replace(/^\/sd\//, '').replace(/\/$/, '');
      if (/^poster\//.test(p)) { posters.push({ tag: p.slice(7), n: x.count, hit: x }); return; }
      var i = p.lastIndexOf('/'), key = p.slice(0, i), step = p.slice(i + 1);
      var pg = pages[key] = pages[key] || { key: key, opened: 0, respond: 0, wa: 0 };
      if (step === 'scan' || step === 'next') { pg.opened += x.count; steps.opened = (steps.opened || 0) + x.count; }
      else if (/^wa-/.test(step)) { wa[step.slice(3)] = (wa[step.slice(3)] || 0) + x.count; pg.wa += x.count; steps.wa = (steps.wa || 0) + x.count; }
      else if (/^choice-/.test(step)) choice[step.slice(7)] = (choice[step.slice(7)] || 0) + x.count;
      else { steps[step] = (steps[step] || 0) + x.count; if (step === 'respond') pg.respond += x.count; }
    });
    posters.sort(function (a, b) { return b.n - a.n; });
    var scans = posters.reduce(function (a, x) { return a + x.n; }, 0);
    /* campus = the start of the tag that matches a campus or chapter */
    var camps = ctx.campusNames(), byCampus = {};
    posters.forEach(function (x) { var c = Object.keys(camps).sort(function (a, b) { return b.length - a.length; }).filter(function (k) { return x.tag === k || x.tag.indexOf(k + '-') === 0; })[0]; var name = c ? camps[c] : 'No campus'; byCampus[name] = (byCampus[name] || 0) + x.n; x.campus = name; x.place = c ? x.tag.slice(c.length + 1).replace(/-/g, ' ') : x.tag.replace(/-/g, ' '); });
    var qs = ctx.questionLines();
    var plist = Object.keys(pages).map(function (k) { var x = pages[k], parts = k.split('/'), slug = parts[parts.length - 1]; x.line = qs[slug] || slug; x.where = parts[0] === 'go' ? (parts[1] === 'all' ? 'Gospel page · any university' : 'Gospel page · ' + (camps[parts[1]] || parts[1])) : 'Riddle'; return x; }).sort(function (a, b) { return b.opened - a.opened; });
    return { scans: scans, opened: steps.opened || 0, steps: steps, choice: choice, wa: wa, posters: posters, byCampus: Object.keys(byCampus).map(function (k) { return { name: k, n: byCampus[k] }; }).sort(function (a, b) { return b.n - a.n; }), pages: plist, daily: dailyOf(posters.map(function (x) { return x.hit; }), R.days) };
  }

  /* ---------- drawing (HTML strings: the same in the console and in the printed report) ---------- */
  function tiles(list) { return '<div class="an-tiles">' + list.map(function (t) { return '<div class="an-tile"><span>' + esc(t[0]) + '</span><b>' + t[1] + '</b>' + (t[2] ? '<small>' + esc(t[2]) + '</small>' : '') + '</div>'; }).join('') + '</div>'; }
  function columns(daily, unit) {
    var W = 720, H = 210, padL = 34, padB = 24, n = daily.length, max = Math.max(1, Math.max.apply(null, daily.map(function (d) { return d.n; })));
    var step = Math.pow(10, Math.floor(Math.log10(max))), nice = Math.ceil(max / step) * step; if (nice / step > 5 && step >= 1) nice = Math.ceil(max / (step * 2)) * step * 2;
    var bw = (W - padL) / n, gap = n > 60 ? 0.5 : 2, out = '<svg class="an-cols" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(unit) + ' per day">';
    [0, 0.5, 1].forEach(function (f) { var y = (H - padB) - f * (H - padB - 8); out += '<line x1="' + padL + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#E4E3EE" stroke-width="1"/><text x="' + (padL - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#6B6990">' + nf(nice * f) + '</text>'; });
    daily.forEach(function (d, i) {
      var h = (H - padB - 8) * d.n / nice, x = padL + i * bw + gap / 2, w = Math.max(1, bw - gap), y = H - padB - h, r = Math.min(4, w / 2, h);
      out += '<g class="an-bar"><rect x="' + x.toFixed(1) + '" y="8" width="' + w.toFixed(1) + '" height="' + (H - padB - 8) + '" fill="transparent"/>' +
        (h > 0 ? '<path d="M' + x.toFixed(1) + ' ' + (H - padB) + 'V' + (y + r).toFixed(1) + 'q0 -' + r.toFixed(1) + ' ' + r.toFixed(1) + ' -' + r.toFixed(1) + 'h' + (w - 2 * r).toFixed(1) + 'q' + r.toFixed(1) + ' 0 ' + r.toFixed(1) + ' ' + r.toFixed(1) + 'V' + (H - padB) + 'z" fill="#0064FF"/>' : '') +
        '<title>' + esc(dlabel(d.day, true) + ': ' + nf(d.n) + ' ' + unit) + '</title></g>';
    });
    var marks = n <= 10 ? daily.map(function (_, i) { return i; }) : [0, Math.floor(n / 3), Math.floor(2 * n / 3), n - 1];
    marks.forEach(function (i) { out += '<text x="' + (padL + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="11" fill="#6B6990">' + esc(dlabel(daily[i].day)) + '</text>'; });
    return out + '</svg>';
  }
  function bars(rows, opts) {
    opts = opts || {}; if (!rows.length) return '<p class="an-empty">' + esc(opts.empty || 'Nothing yet in this period.') + '</p>';
    var max = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat([1]));
    return '<div class="an-bars' + (opts.cls ? ' ' + opts.cls : '') + '">' + rows.map(function (r) {
      return '<div class="an-row" title="' + esc(r.label + ': ' + nf(r.n)) + '"><span class="an-l">' + esc(r.label) + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span><span class="an-track"><i style="width:' + (100 * r.n / max).toFixed(1) + '%"></i></span><b>' + nf(r.n) + (r.extra ? '<small>' + esc(r.extra) + '</small>' : '') + '</b></div>';
    }).join('') + '</div>';
  }
  function table(head, rows) { return '<table class="an-table"><thead><tr>' + head.map(function (x, i) { return '<th' + (i ? ' class="num"' : '') + '>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (x, i) { return '<td' + (i ? ' class="num"' : '') + '>' + x + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'; }
  function card(title, body, note, wide) { return '<section class="an-card' + (wide ? ' an-wide' : '') + '"><h3>' + esc(title) + '</h3>' + (note ? '<p class="an-note">' + esc(note) + '</p>' : '') + body + '</section>'; }
  var stat = function (list) { return (list || []).map(function (x) { return { label: x.name || '(unknown)', n: x.count }; }); };

  function websiteHtml(res, R) {
    var w = website(res, R);
    return tiles([['Page views', nf(w.total)], ['Daily average', nf(w.avg)], ['Busiest day', w.busiest.n > 0 ? nf(w.busiest.n) : '–', w.busiest.n > 0 ? dlabel(w.busiest.day, true) : ''], ['Pages visited', nf(w.pages.length), 'different pages']]) +
      '<div class="an-grid">' +
      card('Page views per day', columns(w.daily, 'page views'), 'Hover a bar for the exact number.', true) +
      card('Most visited pages', bars(w.pages.slice(0, 12).map(function (x) { return { label: x.title || x.path, sub: x.path, n: x.count }; })), '', true) +
      card('How people found the site', bars(stat(res.toprefs)), '"(no link)" = typed the address, a saved link or an app that hides it.') +
      card('Where they are', bars(stat(res.locations))) +
      card('Phone or computer', bars(stat(res.sizes))) +
      card('Systems', bars(stat(res.systems))) +
      card('Browsers', bars(stat(res.browsers))) +
      (w.events.length ? card('Downloads and clicks', bars(w.events.slice().sort(function (a, b) { return b.count - a.count; }).slice(0, 10).map(function (x) { return { label: x.title || x.path, n: x.count }; }))) : '') +
      '</div>';
  }
  function scanHtml(res, R, ctx) {
    var s = scan(res, R, ctx), st = s.steps, base = s.opened || 1;
    var titles = ctx.stepTitles ? ctx.stepTitles() : [];
    var funnel = STEP_NAMES.map(function (x) { var m = /^g(\d)$/.exec(x[0]), t = m && titles[m[1] - 1] ? 'Gospel ' + m[1] + ': ' + titles[m[1] - 1] : x[1]; return { label: t, n: st[x[0]] || 0, extra: pct(st[x[0]] || 0, base) }; });
    var choices = CHOICES.map(function (x) { return { label: x[1], n: s.choice[x[0]] || 0 }; });
    var was = WA.map(function (x) { return { label: x[1], n: s.wa[x[0]] || 0 }; });
    return tiles([['Poster scans', nf(s.scans), 'from QR codes'], ['Heard the gospel', nf(st.g1 || 0), pct(st.g1 || 0, base) + ' of visits'], ['Reached "What will you do?"', nf(st.respond || 0), pct(st.respond || 0, base) + ' of visits'], ['Said they prayed', nf(s.wa.prayed || 0), 'opened WhatsApp to tell us']]) +
      '<div class="an-grid">' +
      card('Poster scans per day', columns(s.daily, 'scans'), '', true) +
      card('How far visitors got', bars(funnel, { cls: 'an-funnel' }), 'Each visitor counts once per screen. % = share of everyone who opened a page.', true) +
      card('What they chose', bars(choices)) +
      card('WhatsApp messages', bars(was), 'Taps that opened WhatsApp with the message ready. They may not all press Send.') +
      card('Scans by campus', bars(s.byCampus.map(function (x) { return { label: x.name, n: x.n }; }))) +
      card('Best places (poster tags)', bars(s.posters.slice(0, 12).map(function (x) { return { label: x.place ? x.place.replace(/^./, function (c) { return c.toUpperCase(); }) : '(no place)', sub: x.campus + ' · ' + x.tag, n: x.n }; }), { empty: 'No poster scans yet in this period.' })) +
      card('Questions and pages', s.pages.length ? table(['Question', 'Opened', 'Reached the end', 'WhatsApp'], s.pages.slice(0, 30).map(function (x) { return [esc(x.line) + '<small>' + esc(x.where) + '</small>', nf(x.opened), nf(x.respond) + ' <small>' + pct(x.respond, x.opened) + '</small>', nf(x.wa)]; })) : '<p class="an-empty">Nothing yet in this period.</p>', '', true) +
      '</div>';
  }

  var CSS = '.an-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.75rem;margin:0 0 1rem}.an-tile{background:#fff;border-radius:16px;padding:.9rem 1rem;box-shadow:0 1px 0 #E4E3EE}.an-tile span{display:block;font-size:.82rem;color:#5E5B85;font-weight:600}.an-tile b{display:block;font-size:2rem;line-height:1.15;color:#1B1464;font-weight:800}.an-tile small{display:block;font-size:.78rem;color:#6B6990}' +
    '.an-grid{display:grid;grid-template-columns:1fr 1fr;gap:1rem}.an-card{background:#fff;border-radius:18px;padding:1.1rem 1.2rem;box-shadow:0 1px 0 #E4E3EE;break-inside:avoid;page-break-inside:avoid;min-width:0}.an-wide{grid-column:1/-1}.an-card h3{margin:0 0 .4rem;font-size:1.05rem;color:#1B1464}.an-note{margin:-.1rem 0 .7rem;font-size:.8rem;color:#6B6990}.an-empty{color:#6B6990;font-size:.9rem;margin:.3rem 0}' +
    '.an-cols{width:100%;height:auto;display:block}.an-bar:hover path{fill:#024AA4}' +
    '.an-bars{display:grid;gap:.45rem}.an-row{display:grid;grid-template-columns:minmax(0,38%) 1fr auto;gap:.7rem;align-items:center;font-size:.9rem}.an-l{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#1B1464}.an-l small,.an-row b small,.an-table small{display:block;font-size:.72rem;color:#6B6990;font-weight:500;overflow:hidden;text-overflow:ellipsis}' +
    '.an-track{height:12px;background:#F0EFF7;border-radius:6px;overflow:hidden}.an-track i{display:block;height:100%;background:#0064FF;border-radius:6px;min-width:2px}.an-funnel .an-track i{background:#1B1464}.an-row b{text-align:right;min-width:3.2rem;color:#1B1464;font-variant-numeric:tabular-nums}.an-row:hover .an-track i{background:#024AA4}' +
    '.an-table{width:100%;border-collapse:collapse;font-size:.88rem}.an-table th{text-align:left;font-size:.75rem;text-transform:uppercase;letter-spacing:.06em;color:#6B6990;border-bottom:2px solid #E4E3EE;padding:.4rem .5rem}.an-table td{border-bottom:1px solid #EEEDF5;padding:.5rem;vertical-align:top;color:#1B1464}.an-table .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.an-table tr{break-inside:avoid}' +
    '.an-controls{align-items:center;gap:.6rem;flex-wrap:wrap;margin:0 0 1rem}.an-controls select,.an-controls input{font:inherit;font-size:.95rem;padding:.5rem .8rem;border-radius:12px;border:1.5px solid #D9D8E8;background:#fff;color:#1B1464}' +
    '@media (max-width:820px){.an-grid{grid-template-columns:1fr}}';

  /* ---------- printed report ---------- */
  function print(kind, html, R, siteName) {
    var w = window.open('', '_blank'); if (!w) return false;
    var logo = G.brand.horizontal('color');
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(siteName + ' ' + kind + ' report') + '</title><style>' +
      '@page{size:A4;margin:14mm 13mm}body{font-family:"Outfit Variable",Outfit,Arial,sans-serif;color:#1B1464;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#F5F4FA}' +
      '.rep{max-width:190mm;margin:0 auto;padding:6mm 0}.rh{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #F60700;padding-bottom:4mm;margin-bottom:6mm}.rh svg{height:15mm;width:auto}.rh div{text-align:right}.rh h1{margin:0;font-size:20pt}.rh p{margin:1mm 0 0;font-size:10pt;color:#5E5B85}' +
      '.an-grid{grid-template-columns:1fr 1fr!important}.an-card,.an-tile{box-shadow:none;border:1px solid #E4E3EE}.rh .foot{font-size:8pt;color:#8A88A8}.rep .an-l{white-space:normal}' + CSS +
      '@media print{body{background:#fff}}</style>' + (document.querySelector('link[href*="tokens.css"]') ? '<link rel="stylesheet" href="' + esc(document.querySelector('link[href*="tokens.css"]').href) + '">' : '') + '</head><body><div class="rep">' +
      '<div class="rh">' + logo + '<div><h1>' + esc(kind) + ' report</h1><p>' + esc(R.label) + '</p><p class="foot">Made ' + esc(dlabel(ymd(new Date()), true)) + ' from GoatCounter (no cookies, no names)</p></div></div>' + html + '</div>' +
      '<script>(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(function(){print()},400)})<\/script></body></html>');
    w.document.close(); return true;
  }

  window.GBMSF_ANALYTICS = { KEY: KEY, PERIODS: PERIODS, range: range, api: api, load: load, sampleCall: sampleCall, websiteHtml: websiteHtml, scanHtml: scanHtml, website: website, scan: scan, print: print, CSS: CSS };
})();
