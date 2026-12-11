/* Print kit (1.42.0): the Print studio items approved from the UNIOSUN Osogbo samples (Dec 2026).
   Programme poster + WhatsApp pictures, direction signs, first-timer cards, semester programme card,
   badges for ID card holders (two sizes), certificates (national or chapter) and the roll-up banner.
   Each item is a list of pages laid out in millimetres. Pages are drawn with the wall banner engine
   (admin/banner.js: fonts embedded, measured in a hidden frame, drawn to a canvas), then saved as
   a multi-page PDF (colour pages as JPEG, black-and-white pages as crisp 1-bit pictures), PNG or a zip.
   Names typed for certificates or badges are only used on this computer: never saved, never published. */
(function () {
  var G = window.GBMSF, b = G.brand, U = G.util, BN = window.GBMSF_BANNER, xe = BN.xe, BD = G.BRAND_DATA;
  var NAVY = '#1B1464', RED = '#F60700', BLUE = '#0064FF', YEL = '#FFD35D', ORA = '#FF420C';

  /* ---------- brand pieces ---------- */
  var clean = function (s) { return String(s).replace(/<title>[\s\S]*?<\/title>/, ''); };
  function logo(o, variant) { return clean(o.national ? b.horizontal(variant || 'color') : b.chapterLockup(o.label, variant || 'color')); }
  function logoOnDark(o) { var n = 0; return logo(o, 'reverse').replace(/#F60700/gi, function (m) { return n++ ? YEL : m; }); } /* red flame, yellow words */
  function logoBlack(o) { return logo(o, 'navy').replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="#000"'); }
  function flame(c) { return clean(b.flameBig(c)).replace('<svg', '<svg width="100%" height="100%"'); }
  function qr(o, dark) { return G.qr.svg(o.url, { ecc: 'M', margin: 0, dark: dark || '#000', light: '#fff' }).replace('<svg', '<svg width="100%" height="100%"'); }
  function patBg(fg, fl, size) {
    var t = decodeURIComponent(b.patternTile('marks', { fg: fg, flame: fl }).split(',').slice(1).join(','));
    return "background-image:url('data:image/svg+xml;charset=utf-8," + encodeURIComponent(t).replace(/'/g, '%27') + "');background-size:" + size + ';';
  }
  var fd = BD.flameTall.paths[0].d;
  function flameRow(w, hgt, col) {
    var tw = hgt * 172 / 236, n = Math.ceil(w / tw) + 2, g = '';
    for (var k = 0; k < n; k++) g += '<g transform="translate(' + (k * tw - tw / 2).toFixed(2) + ' 0) scale(' + (hgt / 236).toFixed(4) + ') translate(10 4)"><path fill="' + col + '" d="' + fd + '"/></g>';
    return '<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="' + w + 'mm" height="' + hgt + 'mm" viewBox="0 0 ' + w + ' ' + hgt + '">' + g + '</svg>';
  }
  var SC = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="100%" height="100%"><g fill="none" stroke="#000" stroke-width="2.2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.5 7.8 21 18.5M8.5 16.2 21 5.5"/></g></svg>';
  var BASE = '<style>.o{font-family:Outfit;font-weight:900}.tilt{display:inline-block}.pg{position:absolute;left:0;top:0;overflow:hidden;color:' + NAVY + ';font-family:Manrope}</style>';
  var fit = function (mm, cap) { return ' data-fit="' + mm + '"' + (cap ? ' data-cap="' + cap + '"' : ''); };
  var short = function (d) { return String(d || '').slice(0, 3).toUpperCase(); };
  var cap1 = function (s) { s = String(s || ''); return s.charAt(0) + s.slice(1).toLowerCase(); };

  /* ---------- chapter / national details ---------- */
  function base(data, who) {
    if (who === 'national') {
      var s = data.settings || {}, site = String(s.siteUrl || 'https://gbmsf.org').replace(/\/+$/, '');
      return { national: true, slug: 'national', label: '', name: 'GBMSF', title: 'GBMSF National', url: site + '/', host: site.replace(/^https?:\/\//, ''), path: '', email: String(s.email || '').trim(), tiles: [], warn: [] };
    }
    var o = BN.dataFor(data, who, {}), c = (data.chapters || {})[who] || {}, v = c.venue || {};
    o.title = 'GBMSF ' + o.name.split(' ').map(function (w, i) { return i ? cap1(w) : w; }).join(' ');
    o.campusName = o.title.replace(/^GBMSF /, '');
    var vn = String(v.name || '').trim();
    o.venue = /^(venue )?(to be )?(confirmed|announced|tba|tbc)\.?$/i.test(vn) ? '' : vn;
    o.address = String(v.address || '').trim();
    o.chapter = c;
    return o;
  }

  /* ---------- 1. Programme poster (A4) + WhatsApp square + status ---------- */
  function posterHtml(o, f, W, H, t) {
    t = Object.assign({ hs: 0.2, ss: 0.13, top: 0.24, extra: true, line: 6.2, bx: 1 }, t || {});
    var words = String(f.title || 'Programme').trim().split(/\s+/), last = words.length > 1 ? words.pop() : '', first = words.join(' ');
    var h = '<div class="pg" style="width:' + W + 'mm;height:' + H + 'mm;background:' + NAVY + ';color:#fff;' + patBg('#231C78', '#2A1E6E', '70mm') + '">';
    h += '<div style="position:absolute;left:-18mm;bottom:' + (H * 0.12) + 'mm;width:80mm;height:110mm;transform:rotate(-16deg)">' + flame(ORA) + '</div>';
    h += '<div style="position:absolute;right:-14mm;bottom:' + (H * 0.2) + 'mm;width:70mm;height:96mm;transform:rotate(14deg)">' + flame(RED) + '</div>';
    h += '<div style="position:absolute;right:22mm;bottom:' + (H * 0.1) + 'mm;width:38mm;height:52mm;transform:rotate(8deg)">' + flame(YEL) + '</div>';
    h += '<div style="position:absolute;left:14mm;top:14mm;width:' + (o.national ? 92 : 78) + 'mm;background:#fff;border-radius:3mm;padding:5mm 7mm;transform:rotate(-2deg)">' + logo(o).replace('<svg', '<svg width="100%"') + '</div>';
    h += '<div style="position:absolute;left:14mm;right:14mm;top:' + (H * t.top) + 'mm">';
    if (f.kicker) h += '<div class="o" style="color:' + YEL + ';font-size:8mm;letter-spacing:.18em;white-space:nowrap"><span style="display:inline-block" data-max="' + (W - 30) + '">' + xe(String(f.kicker).toUpperCase()) + '</span></div>';
    h += '<div class="o" style="line-height:.86;letter-spacing:-.04em;margin-top:3mm;white-space:nowrap"><span style="display:inline-block"' + fit(W - 30, W * t.hs) + '>' + xe(first || last) + '</span></div>';
    if (first && last) h += '<div style="margin-top:4mm;white-space:nowrap"><span class="o tilt" style="background:' + RED + ';line-height:.95;letter-spacing:-.03em;padding:1mm 6mm 4mm;transform:rotate(-3deg)"><span style="display:inline-block"' + fit(W - 46, W * t.ss) + '>' + xe(last) + '</span></span></div>';
    if (f.line) h += '<div style="font-weight:700;font-size:' + t.line + 'mm;margin-top:6mm;max-width:' + (W * 0.72) + 'mm;line-height:1.3">' + xe(f.line) + '</div>';
    var boxes = [['DATE', f.dateText], ['TIME', f.timeText], ['VENUE', f.venue]].filter(function (x) { return x[1]; });
    h += '<div style="display:flex;gap:4mm;margin-top:8mm;flex-wrap:wrap">' + boxes.map(function (x, i) {
      return '<div style="background:#fff;color:' + NAVY + ';border-radius:2.5mm;padding:' + 3 * t.bx + 'mm ' + 4.5 * t.bx + 'mm;transform:rotate(' + [-1.5, 1, -1][i] + 'deg)"><div class="o" style="font-size:' + 3.2 * t.bx + 'mm;letter-spacing:.14em;color:' + RED + '">' + x[0] + '</div><div class="o" style="font-size:' + 6.6 * t.bx + 'mm;white-space:nowrap"><span style="display:inline-block" data-max="' + (W - 40) + '">' + xe(x[1]) + '</span></div></div>';
    }).join('') + '</div>';
    if (t.extra && f.extra) h += '<div style="margin-top:5mm;font-weight:700;font-size:5mm;color:' + YEL + '">' + xe(f.extra) + '</div>';
    h += '</div>';
    h += '<div style="position:absolute;left:0;right:0;bottom:0;height:' + (H * 0.115) + 'mm;background:#fff;color:' + NAVY + ';display:flex;align-items:center;gap:5mm;padding:0 14mm">' +
      '<div style="width:' + (H * 0.085) + 'mm;height:' + (H * 0.085) + 'mm;flex:none">' + qr(o, NAVY) + '</div><div style="white-space:nowrap"><div class="o" style="font-size:7mm"><span style="display:inline-block" data-max="' + (W - H * 0.085 - 40) + '">' + xe(o.host) + '<span style="color:' + RED + '">' + xe(o.path) + '</span></span></div>' +
      '<div style="font-weight:700;font-size:4.2mm;margin-top:1mm"><span style="display:inline-block" data-max="' + (W - H * 0.085 - 40) + '">Scan for map &amp; directions' + (o.email ? ' · ' + xe(o.email) : '') + '</span></div></div></div>';
    return h + '</div>';
  }
  function posterPages(o, f) { return [{ W: 210, H: 297, name: 'poster-A4', html: posterHtml(o, f, 210, 297) }]; }
  function posterSquare(o, f) { return { W: 210, H: 210, px: 1080, name: 'whatsapp-square', html: posterHtml(o, f, 210, 210, { top: 0.265, extra: false, line: 4.8, bx: 0.72, hs: 0.12, ss: 0.075 }) }; }
  function posterStatus(o, f) { return { W: 210, H: 373.33, px: 1080, name: 'whatsapp-status', html: posterHtml(o, f, 210, 373.33, { top: 0.21, line: 6.6 }) }; }

  /* ---------- 2. Direction signs (A4 landscape, black and white) ---------- */
  var ARROWS = [['right', 0, '→ Right'], ['left', 180, '← Left'], ['up', -90, '↑ Straight on'], ['upright', -45, '↗ Ahead right'], ['upleft', -135, '↖ Ahead left']];
  /* "8:00 – 9:00am" → "8am" (start time, with the am/pm of the range) */
  function startTime(t) { var m = String(t || '').match(/^\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)?(?:\s*[–-].*?(am|pm))?/i); if (!m) return String(t || ''); return m[1] + (m[2] && m[2] !== '00' ? ':' + m[2] : '') + (m[3] || m[4] || '').toLowerCase(); }
  function progLine(o) {
    return o.tiles.slice(0, 2).map(function (t, i) { var it = t.items[t.items.length > 1 ? 1 : 0] || ['', '']; return (i ? cap1(t.day).slice(0, 3) + ' ' : '') + it[0] + ' ' + startTime(it[1]); }).join(' · ');
  }
  function signPages(o, f) {
    var dirs = (f.arrows && f.arrows.length ? f.arrows : ['right', 'left', 'up']);
    return dirs.map(function (d) {
      var a = ARROWS.filter(function (x) { return x[0] === d; })[0] || ARROWS[0];
      var html = '<div class="pg" style="width:297mm;height:210mm;color:#000;background:#fff;padding:14mm 16mm;display:flex;flex-direction:column">' +
        '<div style="display:flex;justify-content:space-between;align-items:center"><div style="height:22mm">' + logoBlack(o).replace('<svg', '<svg height="100%"') + '</div>' +
        '<div class="o" style="border:1.2mm solid #000;border-radius:3mm;padding:2mm 6mm;font-size:9mm;transform:rotate(3deg)">This way!</div></div>' +
        '<div style="flex:1;display:flex;align-items:center;gap:10mm">' +
        '<svg viewBox="0 0 100 100" style="width:92mm;height:92mm;flex:none;transform:rotate(' + a[1] + 'deg)"><path d="M8 38h48V14l38 36-38 36V62H8z" fill="#000"/></svg>' +
        '<div style="min-width:0;white-space:nowrap"><div class="o" style="font-size:30mm;line-height:.9;letter-spacing:-.03em">GBMSF</div><div class="o" style="font-size:12mm;margin-top:2mm"><span style="display:inline-block" data-max="150">' + xe(o.national ? 'STUDENTS’ FELLOWSHIP' : o.name) + '</span></div>' +
        (f.venue ? '<div style="font-weight:800;font-size:8mm;margin-top:6mm"><span style="display:inline-block" data-max="150">' + xe(f.venue) + '</span></div>' : '') + '</div></div>' +
        '<div style="border-top:1.2mm solid #000;padding-top:4mm;display:flex;justify-content:space-between;gap:6mm;font-weight:800;font-size:7mm;white-space:nowrap"><span style="display:inline-block" data-max="200">' + xe(f.bottom || '') + '</span><span>Welcome home!</span></div></div>';
      return { W: 297, H: 210, bw: true, name: 'sign-' + d, html: html };
    });
  }

  /* ---------- 3. First-timer cards (4 per A4, black and white) ---------- */
  function cardPages(o) {
    var line = function (l) { return '<div style="display:flex;align-items:flex-end;gap:2mm;margin-top:4.6mm"><b style="font-size:3.3mm;white-space:nowrap">' + l + '</b><span style="flex:1;border-bottom:.35mm solid #000;height:4mm"></span></div>'; };
    var box = function (l) { return '<div style="display:flex;align-items:center;gap:2mm;font-size:3.2mm;font-weight:600;margin-top:2.4mm"><span style="width:4mm;height:4mm;border:.4mm solid #000;border-radius:.6mm;flex:none"></span>' + l + '</div>'; };
    var one = '<div style="padding:7mm 8mm 6mm;color:#000;display:flex;flex-direction:column;height:100%">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><div style="height:10mm">' + logoBlack(o).replace('<svg', '<svg height="100%"') + '</div><div class="o" style="font-size:3mm;border:.45mm solid #000;border-radius:1.2mm;padding:.8mm 2mm;transform:rotate(3deg)">FIRST TIME HERE</div></div>' +
      '<div class="o" style="font-size:11mm;line-height:.95;letter-spacing:-.03em;margin-top:4.5mm">Welcome home!</div>' +
      '<div style="font-size:3mm;font-weight:600;margin-top:1mm">We’re glad you came. Fill this so we can keep in touch.</div>' +
      line('Name') + line('Phone / WhatsApp') + '<div style="display:flex;gap:4mm"><div style="flex:1.4">' + line('Department') + '</div><div style="flex:1">' + line('Level') + '</div></div>' + line('Hostel / where you stay') + line('Birthday (day & month)') + line('Who invited you?') +
      '<div style="display:flex;gap:5mm">' + box('Fresher') + box('Returning student') + box('Visiting') + '</div>' +
      '<div style="margin-top:4mm;font-weight:800;font-size:3.3mm">I’d like to…</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:3mm">' + box('Get a call or visit') + box('Know Jesus more') + box('Join a unit / work') + box('Get prayer') + '</div>' +
      '<div style="margin-top:auto;padding-top:2.5mm;border-top:.4mm solid #000;font-size:2.8mm;font-weight:700;display:flex;justify-content:space-between"><span>' + xe(o.host + o.path) + '</span><span>Hand to an usher</span></div></div>';
    var html = '<div class="pg" style="width:210mm;height:297mm;background:#fff;display:grid;grid-template-columns:105mm 105mm;grid-template-rows:148.5mm 148.5mm">' + [1, 2, 3, 4].map(function () { return '<div style="overflow:hidden">' + one + '</div>'; }).join('') +
      '<div style="position:absolute;left:104.85mm;top:0;bottom:0;border-left:.3mm dashed #000"></div><div style="position:absolute;top:148.35mm;left:0;right:0;border-top:.3mm dashed #000"></div>' +
      '<div style="position:absolute;left:102.8mm;top:2mm;width:4.4mm;height:4.4mm;background:#fff;transform:rotate(90deg)">' + SC + '</div><div style="position:absolute;left:2mm;top:146.3mm;width:4.4mm;height:4.4mm;background:#fff">' + SC + '</div></div>';
    return [{ W: 210, H: 297, bw: true, name: 'first-timer-cards', html: html }];
  }

  /* ---------- 4. Semester programme card (A4) ---------- */
  function semesterPages(o, f) {
    var n = Math.max(1, Math.min(4, o.tiles.length)), cols = [RED, BLUE, NAVY, RED];
    var list = (f.dates || []).slice(0, 14);
    if (!list.length) list = [0, 1, 2, 3, 4, 5, 6, 7].map(function () { return { when: '', day: '', title: '', time: '' }; }); /* nothing in the Calendar yet: lines to write on */
    var html = '<div class="pg" style="width:210mm;height:297mm;background:#fff;padding:14mm 16mm;display:flex;flex-direction:column">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6mm"><div style="width:62mm;flex:none">' + logo(o).replace('<svg', '<svg width="100%"') + '</div><div style="text-align:right;white-space:nowrap"><div class="o" style="font-size:4mm;letter-spacing:.16em;color:' + RED + '">' + xe(f.session || '') + '</div><div class="o" style="font-size:9mm"><span style="display:inline-block" data-max="100">' + xe(f.semester || 'This semester') + '</span></div></div></div>' +
      '<div style="height:3mm;background:' + RED + ';margin:6mm 0 0"></div>' +
      '<div class="o" style="font-size:20mm;letter-spacing:-.04em;line-height:.9;margin-top:8mm">What’s on<span style="color:' + RED + '">.</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(' + n + ',1fr);gap:4mm;margin-top:7mm">' + (o.tiles.length ? o.tiles.slice(0, 4).map(function (t, i) {
        return '<div style="border-radius:3mm;overflow:hidden;border:.6mm solid ' + cols[i] + '"><div class="o" style="background:' + cols[i] + ';color:#fff;font-size:3.6mm;letter-spacing:.08em;padding:2mm 3mm;white-space:nowrap"><span style="display:inline-block" data-max="' + (170 / n - 8) + '">EVERY ' + xe(t.day) + '</span></div><div style="padding:2.5mm 3mm">' +
          t.items.map(function (it) { return '<div style="font-weight:700;font-size:3.4mm;margin-top:1mm">' + xe(it[0]) + '</div><div class="o" style="font-size:4.4mm">' + xe(it[1]) + '</div>'; }).join('') + '</div></div>';
      }).join('') : '<div style="font-weight:700">Weekly programmes: add them in Calendar.</div>') + '</div>' +
      (list.length ? '<div class="o" style="font-size:6mm;margin-top:9mm">Special dates</div><div style="margin-top:3mm">' + list.map(function (d, i) {
        return '<div style="display:flex;align-items:center;gap:4mm;padding:2.4mm 0;border-bottom:.3mm solid #DADAEE"><div class="o" style="width:28mm;font-size:5mm;color:' + (i % 2 ? BLUE : RED) + ';white-space:nowrap">' + xe(d.when) + '</div><div style="width:18mm;font-weight:700;font-size:3.4mm;color:#5A5690">' + xe(d.day) + '</div><div style="flex:1;font-weight:800;font-size:4.2mm">' + xe(d.title) + '</div><div style="font-weight:700;font-size:3.6mm;white-space:nowrap">' + xe(d.time) + '</div></div>';
      }).join('') + '</div>' : '') +
      '<div style="margin-top:auto;display:flex;align-items:center;gap:5mm;background:' + NAVY + ';color:#fff;border-radius:4mm;padding:5mm 6mm"><div style="width:24mm;height:24mm;background:#fff;padding:1.5mm;border-radius:2mm;flex:none">' + qr(o, NAVY) + '</div><div style="min-width:0"><div class="o" style="font-size:6mm;white-space:nowrap">' + xe(o.host) + '<span style="color:' + YEL + '">' + xe(o.path) + '</span></div><div style="font-weight:700;font-size:3.6mm;margin-top:1mm;color:#C9C7F2">Dates can change. Scan for the live calendar' + (o.venue ? ' · ' + xe(o.venue) : '') + (o.email ? ' · ' + xe(o.email) : '') + '</div></div></div></div>';
    return [{ W: 210, H: 297, name: 'semester-card', html: html }];
  }

  /* ---------- 5. Badges for ID card holders ---------- */
  var BADGES = [
    { key: 'id', label: 'ID card size', size: '54 × 86 mm', note: 'Fits a normal ID card holder. 9 per A4.', W: 54, H: 86, cols: 3, rows: 3, t: { top: 4, lw: 36, nlw: 40, gap: 3, ph: 28, nm: 7.4, nmt: 2.6 } },
    { key: 'large', label: 'Large', size: '76 × 102 mm', note: 'Fits a large (3 × 4 in) badge holder. 4 per A4.', W: 76, H: 102, cols: 2, rows: 2, t: { top: 3, lw: 28, nlw: 31, gap: 2, ph: 20.5, nm: 6.6, nmt: 2 } }];
  var RING = [RED, BLUE, YEL, RED];
  function badgeCard(o, p, i, S) {
    var W = S.W, H = S.H, t = S.t, k = W / 54, m = function (n) { return (n * k).toFixed(2) + 'mm'; };
    var P = p.also ? t.ph - 9 : t.ph, lw = o.national ? t.nlw : t.lw, lg = o.national ? 2.42 : 2.217, band = t.top + lw / lg + t.gap + P / 2;
    var TT = /^((pastor|pst|rev|reverend|dr|prof|mr|mrs|miss|ms|engr|elder|deacon|deaconess|bro|sis|barr)\.?\s+)+/i, raw = String(p.name || '').trim(), tt = (raw.match(TT) || [''])[0].trim();
    var nm = raw.replace(TT, '').split(/\s+/), first = nm.shift() || '', last = (tt ? tt + ' ' : '') + nm.join(' ');
    var ini = (first.charAt(0) + (last ? last.split(' ').pop().charAt(0) : '')).toUpperCase();
    return '<div style="position:relative;overflow:hidden;background:#fff;display:flex;flex-direction:column;width:' + W + 'mm;height:' + H + 'mm;outline:.15mm solid #D5D4E8">' +
      '<div style="flex:none;background:' + NAVY + ';' + patBg('#231C78', '#2A1E6E', m(22)) + 'height:' + m(band) + ';display:flex;justify-content:center;padding-top:' + m(t.top) + '"><div style="width:' + m(lw) + '">' + logoOnDark(o).replace('<svg', '<svg width="100%"') + '</div></div>' +
      '<div style="flex:none;margin:-' + m(P / 2) + ' auto 0;width:' + m(P) + ';height:' + m(P) + ';border-radius:50%;padding:' + m(1.1) + ';background:' + RING[i % 4] + '">' +
      (p.photoData ? '<div style="width:100%;height:100%;border-radius:50%;border:' + m(.9) + ' solid #fff;background:url(' + p.photoData + ') center 30%/cover"></div>'
        : '<div class="o" style="width:100%;height:100%;border-radius:50%;border:' + m(.9) + ' solid #fff;background:#EEEDF8;color:' + NAVY + ';display:flex;align-items:center;justify-content:center;font-size:' + m(P * 0.33) + '">' + xe(ini) + '</div>') + '</div>' +
      '<div style="flex:none;text-align:center;padding:0 ' + m(3) + ';white-space:nowrap">' +
      '<div class="o" style="line-height:1;letter-spacing:-.02em;margin-top:' + m(t.nmt) + '"><span style="display:inline-block"' + fit((W - 6 * k).toFixed(1), (t.nm * k).toFixed(2)) + '>' + xe(first) + '</span></div>' +
      (last ? '<div style="font-weight:700;font-size:' + m(3.6) + ';margin-top:' + m(.8) + '"><span style="display:inline-block" data-max="' + (W - 6 * k).toFixed(1) + '">' + xe(last) + '</span></div>' : '') +
      (p.office ? '<div class="o" style="display:inline-block;background:' + RED + ';color:#fff;font-size:' + m(2.9) + ';padding:' + m(.7) + ' ' + m(2.6) + ' ' + m(1) + ';margin-top:' + m(2.2) + ';transform:rotate(-2deg)"><span style="display:inline-block" data-max="' + (W - 12 * k).toFixed(1) + '">' + xe(p.office) + '</span></div>' : '') +
      (p.also ? '<div style="margin-top:' + m(1.3) + '"><span class="o" style="display:inline-block;border:' + m(.45) + ' solid ' + NAVY + ';font-size:' + m(2.5) + ';padding:' + m(.5) + ' ' + m(2.2) + ' ' + m(.7) + ';transform:rotate(1.5deg)"><span style="display:inline-block" data-max="' + (W - 14 * k).toFixed(1) + '">+ ' + xe(p.also) + '</span></span></div>' : '') + '</div>' +
      '<div style="margin-top:auto;flex:none">' + flameRow(W, 4.2 * k, RED) + '<div style="background:' + NAVY + ';color:#fff;display:flex;justify-content:space-between;align-items:center;padding:' + m(1.6) + ' ' + m(3) + ';font-size:' + m(2.2) + ';font-weight:700;white-space:nowrap"><span>' + xe(p.foot || '') + '</span><span class="o" style="color:' + YEL + '">JESUS ARMY</span></div></div></div>';
  }
  function badgePages(o, people, sizeKey) {
    var S = BADGES.filter(function (x) { return x.key === sizeKey; })[0] || BADGES[0], per = S.cols * S.rows, pages = [];
    for (var s = 0; s < Math.max(1, people.length); s += per) {
      var chunk = people.slice(s, s + per), gw = S.W * S.cols, gh = S.H * S.rows, ml = (210 - gw) / 2, mt = (297 - gh) / 2, marks = '';
      for (var c = 0; c <= S.cols; c++) { var x = ml + c * S.W; marks += '<div style="position:absolute;left:' + x + 'mm;top:' + (mt - 7) + 'mm;height:5mm;border-left:.2mm solid #000"></div><div style="position:absolute;left:' + x + 'mm;top:' + (mt + gh + 2) + 'mm;height:5mm;border-left:.2mm solid #000"></div>'; }
      for (var r = 0; r <= S.rows; r++) { var y = mt + r * S.H; marks += '<div style="position:absolute;top:' + y + 'mm;left:' + (ml - 7) + 'mm;width:5mm;border-top:.2mm solid #000"></div><div style="position:absolute;top:' + y + 'mm;left:' + (ml + gw + 2) + 'mm;width:5mm;border-top:.2mm solid #000"></div>'; }
      var html = '<div class="pg" style="width:210mm;height:297mm;background:#fff"><div style="position:absolute;left:' + ml + 'mm;top:' + mt + 'mm;display:grid;grid-template-columns:repeat(' + S.cols + ',' + S.W + 'mm);grid-template-rows:repeat(' + S.rows + ',' + S.H + 'mm)">' +
        chunk.map(function (p, i) { return badgeCard(o, p, s + i, S); }).join('') + '</div>' + marks +
        '<div style="position:absolute;left:' + ml + 'mm;bottom:' + Math.max(3, mt - 12) + 'mm;font-size:2.6mm;color:#555">Print at 100% (Actual size). Cut on the marks: ' + S.W + ' × ' + S.H + ' mm.</div></div>';
      pages.push({ W: 210, H: 297, name: 'badges-' + (pages.length + 1), html: html });
    }
    return pages;
  }

  /* ---------- 6. Certificates (A4 landscape) ---------- */
  var CERT_TYPES = [
    { key: 'completion', label: 'Completion', title: 'CERTIFICATE OF COMPLETION', lead: 'has completed the', verse: 'As ye have therefore received Christ Jesus the Lord, so walk ye in him: rooted and built up in him.', ref: 'COLOSSIANS 2:6–7' },
    { key: 'service', label: 'Service', title: 'CERTIFICATE OF SERVICE', lead: 'is honoured for faithful service as', verse: 'Well done, thou good and faithful servant.', ref: 'MATTHEW 25:21' },
    { key: 'participation', label: 'Participation', title: 'CERTIFICATE OF PARTICIPATION', lead: 'took part in the', verse: 'Be thou an example of the believers.', ref: '1 TIMOTHY 4:12' },
    { key: 'appreciation', label: 'Appreciation', title: 'CERTIFICATE OF APPRECIATION', lead: 'is appreciated for', verse: 'God is not unrighteous to forget your work and labour of love.', ref: 'HEBREWS 6:10' }];
  function certPage(o, f, person) {
    var what = person.what || f.course || '';
    var html = '<div class="pg" style="width:297mm;height:210mm;background:#fff;' + patBg('#F3F4FA', '#FAEDED', '60mm') + '">' +
      '<div style="position:absolute;inset:8mm;border:1.6mm solid ' + NAVY + ';border-radius:4mm"></div><div style="position:absolute;inset:11.5mm;border:.5mm solid ' + RED + ';border-radius:2.5mm"></div>' +
      '<div style="position:absolute;left:-10mm;bottom:-14mm;width:46mm;height:62mm;transform:rotate(-18deg)">' + flame(YEL) + '</div>' +
      '<div style="position:absolute;right:-8mm;bottom:-12mm;width:42mm;height:58mm;transform:rotate(16deg)">' + flame(RED) + '</div>' +
      '<div style="position:absolute;left:20mm;right:20mm;top:20mm;text-align:center">' +
      '<div style="width:' + (o.national ? 92 : 74) + 'mm;margin:0 auto">' + logo(o).replace('<svg', '<svg width="100%"') + '</div>' +
      '<div class="o" style="font-size:7mm;letter-spacing:.3em;color:' + RED + ';margin-top:7mm">' + xe(f.title) + '</div>' +
      '<div style="font-weight:600;font-size:5mm;margin-top:5mm">This is to certify that</div>' +
      '<div class="o" style="letter-spacing:-.02em;margin-top:2mm;white-space:nowrap"><span style="display:inline-block"' + fit(230, 17) + '>' + xe(person.name) + '</span></div>' +
      '<div style="width:150mm;height:.6mm;background:' + NAVY + ';margin:1mm auto 0"></div>' +
      '<div style="font-weight:600;font-size:5mm;margin-top:5mm">' + xe(f.lead) + '</div>' +
      '<div class="o" style="font-size:9mm;margin-top:1mm;white-space:nowrap"><span class="tilt" style="background:' + NAVY + ';color:#fff;padding:1mm 6mm 2.5mm;transform:rotate(-1.5deg)"><span style="display:inline-block" data-max="220">' + xe(what) + '</span></span></div>' +
      (f.verse ? '<div style="font-weight:600;font-size:4.2mm;margin-top:6mm;font-style:italic">“' + xe(f.verse) + '” <b style="font-style:normal;color:' + RED + ';letter-spacing:.08em;font-size:3.4mm">' + xe(f.ref || '') + '</b></div>' : '') + '</div>' +
      '<div style="position:absolute;left:40mm;right:40mm;bottom:22mm;display:flex;justify-content:space-between;align-items:flex-end;text-align:center;font-size:3.8mm;font-weight:700">' +
      '<div><div style="height:10mm"></div><div style="width:62mm;height:.4mm;background:' + NAVY + ';margin:1.5mm auto"></div>' + xe(f.sign1 || '') + '</div>' +
      '<div><div class="o" style="font-size:4.6mm">' + xe(f.dateText || '') + '</div><div style="width:50mm;height:.4mm;background:' + NAVY + ';margin:1.5mm auto"></div>Date</div>' +
      '<div><div style="height:10mm"></div><div style="width:62mm;height:.4mm;background:' + NAVY + ';margin:1.5mm auto"></div>' + xe(f.sign2 || '') + '</div></div></div>';
    return { W: 297, H: 210, name: 'certificate', html: html };
  }
  function certPages(o, f, people) { return (people.length ? people : [{ name: 'Name of the person' }]).map(function (p) { return certPage(o, f, p); }); }

  /* ---------- 7. Roll-up banner 85 x 200 cm ---------- */
  function rollupPages(o, f) {
    var W = 850, H = 2000, days = o.tiles.slice(0, 3), cols = [RED, BLUE, NAVY];
    var html = '<div class="pg" style="width:' + W + 'mm;height:' + H + 'mm;background:#fff;' + patBg('#F1F3FA', '#F7EAEA', '300mm') + '">' +
      '<div style="position:absolute;left:0;right:0;top:0;height:28mm;background:' + RED + '"></div>' +
      '<div style="position:absolute;left:-120mm;top:900mm;width:300mm;height:410mm;transform:rotate(-20deg)">' + flame(YEL) + '</div>' +
      '<div style="position:absolute;right:-110mm;top:640mm;width:280mm;height:380mm;transform:rotate(18deg)">' + flame(YEL) + '</div>' +
      '<div style="position:absolute;left:70mm;right:70mm;top:110mm;text-align:center"><div style="display:inline-block;width:' + (o.national ? 600 : 520) + 'mm;background:#fff;padding:24mm 30mm;border-radius:8mm;box-shadow:0 8mm 22mm rgba(27,20,100,.16);transform:rotate(-2deg)">' + logo(o).replace('<svg', '<svg width="100%"') + '</div></div>' +
      '<div class="o" style="position:absolute;left:0;right:0;top:470mm;text-align:center;font-size:190mm;line-height:.86;letter-spacing:-.045em">Welcome</div>' +
      '<div style="position:absolute;left:0;right:0;top:650mm;text-align:center"><span class="o tilt" style="background:' + RED + ';color:#fff;font-size:190mm;line-height:.9;letter-spacing:-.045em;padding:6mm 40mm 26mm;transform:rotate(-4deg);box-shadow:0 8mm 22mm rgba(27,20,100,.18)">Home!</span></div>' +
      '<div class="o" style="position:absolute;left:0;right:0;top:930mm;text-align:center;font-size:62mm;white-space:nowrap"><span style="display:inline-block" data-max="760">' + xe(f.tagline || 'Your campus family.') + '</span></div>' +
      '<div style="position:absolute;left:70mm;right:70mm;top:1040mm;display:flex;flex-direction:column;gap:22mm">' +
      days.map(function (t, i) {
        var k = t.items.length, sc = Math.min(1, 2.2 / Math.max(1, k));
        return '<div style="background:#fff;border-radius:8mm;box-shadow:0 6mm 18mm rgba(27,20,100,.14);display:flex;overflow:hidden;transform:rotate(' + [-1.2, 1, -.8][i] + 'deg)"><div class="o" style="width:220mm;flex:none;background:' + cols[i] + ';color:#fff;display:flex;align-items:center;justify-content:center;font-size:44mm;letter-spacing:.06em">' + xe(short(t.day)) + '</div><div style="padding:16mm 24mm;white-space:nowrap">' +
          t.items.slice(0, 3).map(function (it) { return '<div style="font-weight:700;font-size:' + 26 * Math.max(sc, .75) + 'mm;margin-top:3mm"><span style="display:inline-block" data-max="440">' + xe(it[0]) + '</span></div><div class="o" style="font-size:' + 40 * Math.max(sc, .75) + 'mm;line-height:1.05">' + xe(it[1]) + '</div>'; }).join('') + '</div></div>';
      }).join('') + '</div>' +
      '<div style="position:absolute;left:0;right:0;top:1655mm">' + flameRow(W, 70, RED) + '</div>' +
      '<div style="position:absolute;left:0;right:0;top:1723mm;bottom:0;background:' + NAVY + ';color:#fff;display:flex;align-items:flex-start;gap:30mm;padding:40mm 60mm 0">' +
      '<div style="width:150mm;height:150mm;background:#fff;padding:8mm;border-radius:8mm;flex:none">' + qr(o, NAVY) + '</div><div style="padding-top:20mm;white-space:nowrap"><div class="o" style="font-size:44mm"><span style="display:inline-block" data-max="540">' + xe(o.host) + '<span style="color:' + YEL + '">' + xe(o.path) + '</span></span></div><div style="font-weight:700;font-size:26mm;margin-top:10mm;color:#C9C7F2">Scan for map &amp; events</div><div class="o" style="font-size:26mm;margin-top:8mm;color:' + YEL + '">JESUS ARMY!</div></div></div></div>';
    return [{ W: W, H: H, dpi: 100, name: 'roll-up-85x200cm', html: html }];
  }

  /* ---------- drawing pages ---------- */
  var cache = {};
  function art(page, o) {
    var key = page.html.length + ':' + page.W + 'x' + page.H + ':' + hash(page.html);
    if (cache[key]) return cache[key];
    var keys = Object.keys(cache); if (keys.length > 40) delete cache[keys[0]];
    var D = { W: page.W, H: page.H, BL: 0, CW: page.W, CH: page.H };
    return (cache[key] = BN.build({ size: D, print: D, file: 'GBMSF', draw: function () { return BASE + page.html; } }));
  }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i += 7) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }
  function canvasOf(page, px) { return art(page).then(function (a) { return BN.preview(a, px); }); }
  function pngOf(page, px) { return canvasOf(page, px || page.px || 1600).then(function (cv) { return new Promise(function (res, rej) { cv.toBlob(function (bl) { cv.width = cv.height = 1; if (bl) res(bl); else rej(new Error('Not enough memory for the picture.')); }, 'image/png'); }); }); }
  function deflate(u8) {
    if (typeof CompressionStream === 'undefined') return Promise.reject(new Error('This browser cannot make the PDF. Use Chrome or Edge.'));
    return new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer().then(function (x) { return new Uint8Array(x); });
  }
  /* One page → image bytes for the PDF: colour = JPEG; black-and-white = 1-bit (no greys, crisp text). */
  function pageImage(page, dpi) {
    dpi = page.dpi || dpi || (page.bw ? 600 : 250);
    var w = Math.round(page.W / 25.4 * dpi);
    return canvasOf(page, w).then(function (cv) {
      var hh = cv.height;
      if (!page.bw) return new Promise(function (res, rej) { cv.toBlob(function (bl) { cv.width = cv.height = 1; if (!bl) return rej(new Error('Not enough memory to make this file. Close other tabs and try again.')); bl.arrayBuffer().then(function (x) { res({ bytes: new Uint8Array(x), w: w, h: hh, jpeg: true }); }); }, 'image/jpeg', 0.92); });
      var x = cv.getContext('2d'), row = Math.ceil(w / 8), bits = new Uint8Array(row * hh), SH = 512;
      for (var y0 = 0; y0 < hh; y0 += SH) {
        var sh = Math.min(SH, hh - y0), d = x.getImageData(0, y0, w, sh).data;
        for (var y = 0; y < sh; y++) { var o = (y0 + y) * row, p = y * w * 4; for (var i = 0; i < w; i++, p += 4) if (d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114 >= 128) bits[o + (i >> 3)] |= 128 >> (i & 7); }
      }
      cv.width = cv.height = 1;
      return deflate(bits).then(function (z) { return { bytes: z, w: w, h: hh, bw: true }; });
    });
  }
  /* Many pages (any sizes) → one PDF. */
  function pdf(pages, title, onStep) {
    var imgs = [], i = 0;
    function next() {
      if (i >= pages.length) return Promise.resolve();
      return pageImage(pages[i]).then(function (im) { im.page = pages[i]; imgs.push(im); i++; if (onStep) onStep(i, pages.length); return new Promise(function (r) { setTimeout(r, 0); }).then(next); });
    }
    return next().then(function () {
      var parts = [], len = 0, offs = [], n = imgs.length;
      var enc = function (s) { var u = new Uint8Array(s.length); for (var j = 0; j < s.length; j++) u[j] = s.charCodeAt(j) & 255; return u; };
      var add = function (u) { if (typeof u === 'string') u = enc(u); parts.push(u); len += u.length; };
      var obj = function (k, body) { offs[k] = len; add(k + ' 0 obj\n'); body(); add('\nendobj\n'); };
      /* objects: 1 catalog, 2 pages, then per page: page, contents, image */
      add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
      obj(1, function () { add('<< /Type /Catalog /Pages 2 0 R >>'); });
      obj(2, function () { add('<< /Type /Pages /Kids [' + imgs.map(function (_, j) { return (3 + j * 3) + ' 0 R'; }).join(' ') + '] /Count ' + n + ' >>'); });
      imgs.forEach(function (im, j) {
        var pn = 3 + j * 3, PW = (im.page.W * 72 / 25.4).toFixed(3), PH = (im.page.H * 72 / 25.4).toFixed(3), cs = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /I0 Do Q';
        obj(pn, function () { add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /I0 ' + (pn + 2) + ' 0 R >> >> /Contents ' + (pn + 1) + ' 0 R >>'); });
        obj(pn + 1, function () { add('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream'); });
        obj(pn + 2, function () {
          add('<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + (im.jpeg ? ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode' : ' /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /FlateDecode') + ' /Length ' + im.bytes.length + ' >>\nstream\n');
          add(im.bytes); add('\nendstream');
        });
      });
      var info = 3 + n * 3;
      obj(info, function () { add('<< /Title (' + String(title || 'GBMSF').replace(/[()\\]/g, '') + ') /Creator (GBMSF Console) /Producer (GBMSF Console) >>'); });
      var xref = len, total = info + 1, xr = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
      for (var k = 1; k < total; k++) xr += String(offs[k]).padStart(10, '0') + ' 00000 n \n';
      add(xr + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      return new Blob(parts, { type: 'application/pdf' });
    });
  }
  /* Zip (stored, no compression: PDFs and PNGs are already compressed). files = [{name, blob}] */
  function zip(files) {
    return Promise.all(files.map(function (f) { return f.blob.arrayBuffer().then(function (x) { return [f.name, new Uint8Array(x)]; }); })).then(function (list) {
      var o = {}; list.forEach(function (x) { o[x[0]] = x[1]; });
      return new Blob([window.GBMSF_LETTERHEAD.zip(o)], { type: 'application/zip' });
    });
  }
  function toData(url) {
    if (!url) return Promise.resolve('');
    if (/^data:/.test(url)) return Promise.resolve(url);
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(); return r.blob(); }).then(function (bl) { return new Promise(function (res) { var rd = new FileReader(); rd.onload = function () { res(rd.result); }; rd.onerror = function () { res(''); }; rd.readAsDataURL(bl); }); }).catch(function () { return ''; });
  }

  window.GBMSF_PRINT = {
    base: base, ARROWS: ARROWS, BADGES: BADGES, CERT_TYPES: CERT_TYPES, progLine: progLine,
    poster: posterPages, posterSquare: posterSquare, posterStatus: posterStatus, signs: signPages, cards: cardPages, semester: semesterPages,
    badges: badgePages, certs: certPages, rollup: rollupPages,
    art: art, canvasOf: canvasOf, png: pngOf, pdf: pdf, zip: zip, toData: toData
  };
})();
