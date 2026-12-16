/* Print kit (1.42.0, programme flyers 1.43.0, evangelism placards 1.50.0): the Print studio items approved from the UNIOSUN Osogbo samples (Dec 2026).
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
  var FULL = 'GRACE BIBLE MISSION STUDENTS’ FELLOWSHIP';
  function fullLine(w, size, color, extra) { return '<div style="font-weight:800;letter-spacing:.16em;white-space:nowrap;color:' + color + ';font-size:' + size + ';' + (extra || '') + '"><span style="display:inline-block" data-max="' + w + '">' + FULL + '</span></div>'; }
  function flame(c) { return clean(b.flameBig(c)).replace('<svg', '<svg width="100%" height="100%"'); }
  function qr(o, dark) { return G.qr.svg(o.url, { ecc: 'M', margin: 0, dark: dark || '#000', light: '#fff', logo: dark === '#000' ? clean(b.mark('navy')).replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="#000"') : b.mark('color') }).replace('<svg', '<svg width="100%" height="100%"'); }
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

  /* ---------- 1. Programme flyers: see further down (1.43.0) ---------- */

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
        '<div style="min-width:0;white-space:nowrap"><div class="o" style="font-size:30mm;line-height:.9;letter-spacing:-.03em">GBMSF</div><div class="o" style="font-size:12mm;margin-top:2mm"><span style="display:inline-block" data-max="150">' + xe(o.national ? 'STUDENTS’ FELLOWSHIP' : o.name) + '</span></div>' + (o.national ? '' : fullLine(150, '4.4mm', '#000', 'margin-top:2mm')) +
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
      '<div style="display:flex;justify-content:space-between;align-items:center"><div style="height:10mm">' + logoBlack(o).replace('<svg', '<svg height="100%"') + '</div><div class="o" style="font-size:3mm;border:.45mm solid #000;border-radius:1.2mm;padding:.8mm 2mm;transform:rotate(3deg)">FIRST TIME HERE</div></div>' + (o.national ? '' : fullLine(89, '2.3mm', '#000', 'margin-top:1.6mm')) +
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
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6mm"><div style="width:62mm;flex:none">' + logo(o).replace('<svg', '<svg width="100%"') + (o.national ? '' : fullLine(62, '2.2mm', NAVY, 'margin-top:1.5mm')) + '</div><div style="text-align:right;white-space:nowrap"><div class="o" style="font-size:4mm;letter-spacing:.16em;color:' + RED + '">' + xe(f.session || '') + '</div><div class="o" style="font-size:9mm"><span style="display:inline-block" data-max="100">' + xe(f.semester || 'This semester') + '</span></div></div></div>' +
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
    { key: 'id', label: 'ID card size', size: '54 × 86 mm', note: 'Fits a normal ID card holder. 9 per A4.', W: 54, H: 86, cols: 3, rows: 3, t: { top: 3.6, lw: 36, nlw: 40, gap: 1.4, ph: 28, nm: 7.4, nmt: 2.6 } },
    { key: 'large', label: 'Large', size: '76 × 102 mm', note: 'Fits a large (3 × 4 in) badge holder. 4 per A4.', W: 76, H: 102, cols: 2, rows: 2, t: { top: 2.8, lw: 28, nlw: 31, gap: 1, ph: 20.5, nm: 6.6, nmt: 2 } }];
  /* 1.50.2: the photo is the same size on every badge; a second office tightens the name lines instead */
  var RING = [RED, BLUE, YEL, RED];
  function badgeCard(o, p, i, S) {
    var W = S.W, H = S.H, t = S.t, k = W / 54, m = function (n) { return (n * k).toFixed(2) + 'mm'; };
    var A = !!p.also, P = t.ph, lw = o.national ? t.nlw : t.lw, lg = o.national ? 2.42 : 2.217, band = t.top + lw / lg + t.gap + P / 2;
    var TT = /^((pastor|pst|rev|reverend|dr|prof|mr|mrs|miss|ms|engr|elder|deacon|deaconess|bro|sis|barr)\.?\s+)+/i, raw = String(p.name || '').trim(), tt = (raw.match(TT) || [''])[0].trim();
    var nm = raw.replace(TT, '').split(/\s+/), first = nm.shift() || '', last = (tt ? tt + ' ' : '') + nm.join(' ');
    var ini = (first.charAt(0) + (last ? last.split(' ').pop().charAt(0) : '')).toUpperCase();
    return '<div style="position:relative;overflow:hidden;background:#fff;display:flex;flex-direction:column;width:' + W + 'mm;height:' + H + 'mm;outline:.15mm solid #D5D4E8">' +
      '<div style="flex:none;background:' + NAVY + ';' + patBg('#231C78', '#2A1E6E', m(22)) + 'height:' + m(band) + ';display:flex;justify-content:center;padding-top:' + m(t.top) + '"><div style="width:' + m(lw) + '">' + logoOnDark(o).replace('<svg', '<svg width="100%"') + '</div></div>' +
      '<div style="flex:none;margin:-' + m(P / 2) + ' auto 0;width:' + m(P) + ';height:' + m(P) + ';border-radius:50%;padding:' + m(1.1) + ';background:' + RING[i % 4] + '">' +
      (p.photoData ? '<div style="width:100%;height:100%;border-radius:50%;border:' + m(.9) + ' solid #fff;background:url(' + p.photoData + ') center 30%/cover"></div>'
        : '<div class="o" style="width:100%;height:100%;border-radius:50%;border:' + m(.9) + ' solid #fff;background:#EEEDF8;color:' + NAVY + ';display:flex;align-items:center;justify-content:center;font-size:' + m(P * 0.33) + '">' + xe(ini) + '</div>') + '</div>' +
      '<div style="flex:none;text-align:center;padding:0 ' + m(3) + ';white-space:nowrap">' +
      '<div class="o" style="line-height:1;letter-spacing:-.02em;margin-top:' + m(A ? t.nmt * .45 : t.nmt) + '"><span style="display:inline-block"' + fit((W - 6 * k).toFixed(1), (t.nm * (A ? .86 : 1) * k).toFixed(2)) + '>' + xe(first) + '</span></div>' +
      (last ? '<div style="font-weight:700;' + (A ? 'line-height:1.15;' : '') + 'font-size:' + m(A ? 3.2 : 3.6) + ';margin-top:' + m(A ? .4 : .8) + '"><span style="display:inline-block" data-max="' + (W - 6 * k).toFixed(1) + '">' + xe(last) + '</span></div>' : '') +
      (p.office ? '<div class="o" style="display:inline-block;background:' + RED + ';color:#fff;font-size:' + m(2.9) + ';padding:' + m(.7) + ' ' + m(2.6) + ' ' + m(1) + ';margin-top:' + m(A ? 1.3 : 2.2) + ';transform:rotate(-2deg)"><span style="display:inline-block" data-max="' + (W - 12 * k).toFixed(1) + '">' + xe(p.office) + '</span></div>' : '') +
      (p.also ? '<div style="margin-top:' + m(1) + '"><span class="o" style="display:inline-block;border:' + m(.45) + ' solid ' + NAVY + ';font-size:' + m(2.5) + ';padding:' + m(.5) + ' ' + m(2.2) + ' ' + m(.7) + ';transform:rotate(1.5deg)"><span style="display:inline-block" data-max="' + (W - 14 * k).toFixed(1) + '">+ ' + xe(p.also) + '</span></span></div>' : '') + '</div>' +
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
      '<div style="width:' + (o.national ? 92 : 74) + 'mm;margin:0 auto">' + logo(o).replace('<svg', '<svg width="100%"') + '</div>' + (o.national ? '' : fullLine(200, '3.6mm', NAVY, 'margin-top:2.6mm')) +
      '<div class="o" style="font-size:7mm;letter-spacing:.3em;color:' + RED + ';margin-top:5mm">' + xe(f.title) + '</div>' +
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
      '<div style="position:absolute;left:70mm;right:70mm;top:110mm;text-align:center"><div style="display:inline-block;width:' + (o.national ? 600 : 520) + 'mm;background:#fff;padding:24mm 30mm;border-radius:8mm;box-shadow:0 8mm 22mm rgba(27,20,100,.16);transform:rotate(-2deg)">' + logo(o).replace('<svg', '<svg width="100%"') + (o.national ? '' : fullLine(460, '19mm', NAVY, 'margin-top:12mm')) + '</div></div>' +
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
  /* ---------- Programme flyers (1.43.0): any programme, square / status / A4. QR = the online link if there is one ---------- */
  var PROG_TEMPLATES = [
    { key: 'navy', label: 'Navy', note: 'Every Sunday.' },
    { key: 'white', label: 'White', note: 'Special programmes and events.' },
    { key: 'red', label: 'Red + photo', note: 'A special service, with the preacher’s photo.' },
    { key: 'yellow', label: 'Yellow', note: 'Bible study and midweek.' }];
  var PROG_SIZES = [
    { key: 'square', label: 'WhatsApp / Instagram square', W: 210, H: 210, px: 1080 },
    { key: 'status', label: 'WhatsApp status', W: 150, H: 266.67, px: 1080 },
    { key: 'a4', label: 'A4 poster', W: 210, H: 297 }];
  function dparts(iso) { var d = U.parseDate(iso); if (!d) return null; return { dow: U.DAYS[d.getUTCDay()].slice(0, 3).toUpperCase(), d: String(d.getUTCDate()), mon: U.MONTHS[d.getUTCMonth()].slice(0, 3).toUpperCase() }; }
  function qrInfo(o, f) {
    var link = String(f.link || '').trim();
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    if (link) { var short = link.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''); return { url: link, top: /meet\.google|zoom\.|youtu|facebook\.com\/.*live|teams\./i.test(link) ? 'JOIN ONLINE' : 'SCAN TO OPEN', line: short.length > 34 ? short.slice(0, 33) + '…' : short, online: true }; }
    return { url: o.url, top: 'SCAN FOR MAP & DIRECTIONS', line: o.host + o.path, online: false };
  }
  function qrBox(o, f, size, dark) { return '<div style="width:' + size + 'mm;height:' + size + 'mm;flex:none;background:#fff;padding:' + (size * 0.07) + 'mm;border-radius:' + (size * 0.08) + 'mm">' + qr({ url: qrInfo(o, f).url }, dark || NAVY) + '</div>'; }
  function line1(txt, max, style, cls) { return '<div class="' + (cls || '') + '" style="white-space:nowrap;' + (style || '') + '"><span style="display:inline-block" data-max="' + max + '">' + xe(txt) + '</span></div>'; }
  function stackLines(t, max) {
    var w = String(t || 'Programme').trim().split(/\s+/); if (w.length <= 1) return w;
    var k = Math.min(max || 3, w.length <= 3 ? w.length : Math.ceil(w.length / 2)), total = w.join(' ').length, out = [], cur = '';
    w.forEach(function (x) { var tgt = total / k; if (cur && (cur + ' ' + x).length > tgt * 1.15 && out.length < k - 1) { out.push(cur); cur = x; } else cur = cur ? cur + ' ' + x : x; });
    out.push(cur); return out;
  }
  function stack(t, W, cap, colors, extra) {
    return stackLines(t, 3).map(function (l, i, a) { var c = colors[Math.min(i, colors.length - 1)]; if (i === a.length - 1 && colors.last) c = colors.last;
      return '<div class="o" style="white-space:nowrap;line-height:.84;letter-spacing:-.045em;color:' + c + ';' + (extra || '') + '"><span style="display:inline-block"' + fit(W, cap) + '>' + xe(l) + '</span></div>'; }).join('');
  }
  function hookOf(f) { return f.hook != null ? f.hook : 'Join us!'; }
  /* ---------- Programme flyers, simple pass: flat colour, one flame, the call line as the hero ---------- */
  var SIMPLE = {
    navy: { bg: NAVY, fg: '#fff', acc: YEL, lab: RED, labFg: '#fff', fl: RED, fl2: YEL, logo: 'dark', qrBg: '#fff' },
    white: { bg: '#fff', fg: NAVY, acc: RED, lab: NAVY, labFg: '#fff', fl: RED, fl2: YEL, logo: 'color', qrBg: '#F1F1F8' },
    red: { bg: RED, fg: '#fff', acc: YEL, lab: NAVY, labFg: '#fff', fl: YEL, fl2: '#FF8A3D', logo: 'card', qrBg: '#fff' },
    yellow: { bg: YEL, fg: NAVY, acc: RED, lab: NAVY, labFg: '#fff', fl: RED, fl2: ORA, logo: 'navy', qrBg: '#fff' } };
  function simpleFlyer(o, f, W, H, key) {
    var T = SIMPLE[key] || SIMPLE.navy, tall = H > W * 1.3, p = dparts(f.date), q = qrInfo(o, f), photo = key === 'red';
    var lg = T.logo === 'dark' ? logoOnDark(o) : T.logo === 'navy' ? logo(o, 'navy') : logo(o);
    var h = '<div class="pg" style="width:' + W + 'mm;height:' + H + 'mm;background:' + T.bg + ';color:' + T.fg + '">';
    h += '<div style="position:absolute;right:-12mm;bottom:' + (tall ? 26 : 24) + 'mm;width:' + (tall ? 40 : 50) + 'mm;height:' + (tall ? 55 : 68) + 'mm;transform:rotate(12deg)">' + flame(T.fl) + '</div>';
    h += '<div style="position:absolute;right:' + (tall ? 14 : 22) + 'mm;bottom:' + (tall ? 26 : 24) + 'mm;width:' + (tall ? 17 : 21) + 'mm;height:' + (tall ? 23 : 29) + 'mm;transform:rotate(-8deg)">' + flame(T.fl2) + '</div>';
    h += '<div style="position:absolute;inset:0;padding:' + (tall ? 12 : 11) + 'mm;display:flex;flex-direction:column">';
    h += '<div style="display:flex;justify-content:space-between;align-items:center"><div style="' + (T.logo === 'card' ? 'background:#fff;border-radius:2.6mm;padding:2mm 3.4mm;' : '') + 'width:' + (o.national ? 70 : 52) + 'mm">' + lg.replace('<svg', '<svg width="100%"') + '</div>' +
      (p ? '<div style="text-align:center;line-height:.95"><div class="o" style="font-size:' + (tall ? 4.6 : 4) + 'mm;letter-spacing:.14em;color:' + T.acc + '">' + p.dow + '</div><div class="o" style="font-size:' + (tall ? 15 : 13) + 'mm">' + p.d + '</div><div class="o" style="font-size:' + (tall ? 4.6 : 4) + 'mm;letter-spacing:.14em">' + p.mon + '</div></div>' : '') + '</div>';
    var tw = photo && !tall ? W * 0.56 : W - 24;
    var text = '<div style="min-width:0;' + (photo && !tall ? 'width:' + tw + 'mm' : '') + '">' + stack(hookOf(f), tw, tall ? 30 : (photo ? 22 : 30), Object.assign([T.fg], { last: T.acc })) +
      '<div style="margin-top:' + (tall ? 7 : 5) + 'mm"><span class="o" style="display:inline-block;background:' + T.lab + ';color:' + T.labFg + ';padding:1.4mm 3.4mm 2mm;border-radius:2mm;max-width:' + tw + 'mm;white-space:nowrap"><span style="display:inline-block"' + fit(tw - 8, tall ? 9 : 8) + '>' + xe(f.title || '') + '</span></span></div>' +
      ([f.preacher ? 'with ' + f.preacher : '', f.bibleText].filter(Boolean).length ? line1([f.preacher ? 'with ' + f.preacher : '', f.bibleText].filter(Boolean).join('  ·  '), tw, 'font-weight:700;font-size:' + (tall ? 4.8 : 4.2) + 'mm;margin-top:3mm') : '') + '</div>';
    var pic = '';
    if (photo) { var ps = tall ? 64 : 58; pic = '<div style="width:' + ps + 'mm;height:' + ps + 'mm;flex:none;border-radius:50%;border:1.6mm solid #fff;overflow:hidden;background:' + NAVY + '">' + (f.photoData ? '<img src="' + f.photoData + '" style="width:100%;height:100%;object-fit:cover">' : (f.preacher ? '<div class="o" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:' + ps * 0.34 + 'mm;color:' + YEL + '">' + xe(U.initials(f.preacher)) + '</div>' : '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center"><div style="width:46%;height:62%">' + flame(YEL) + '</div></div>')) + '</div>'; }
    h += '<div style="flex:1;display:flex;' + (photo ? (tall ? 'flex-direction:column;justify-content:center;gap:9mm' : 'align-items:center;justify-content:space-between;gap:5mm') : 'flex-direction:column;justify-content:center') + '">' + (photo && tall ? pic + text : text + pic) + '</div>';
    h += line1([f.timeText, f.venue].filter(Boolean).join('   ·   '), W - 70, 'font-family:Outfit;font-weight:900;font-size:' + (tall ? 5.6 : 5) + 'mm;margin-bottom:' + (tall ? 5 : 4) + 'mm');
    h += '<div style="display:flex;align-items:center;gap:3.5mm;border-top:.4mm solid ' + (T.fg === '#fff' ? 'rgba(255,255,255,.35)' : 'rgba(27,20,100,.2)') + ';padding-top:' + (tall ? 4.5 : 3.5) + 'mm">' +
      '<div style="width:' + (tall ? 20 : 16) + 'mm;height:' + (tall ? 20 : 16) + 'mm;flex:none;background:#fff;padding:1.2mm;border-radius:1.6mm">' + qr({ url: q.url }, NAVY) + '</div>' +
      '<div style="min-width:0"><div class="o" style="font-size:3mm;letter-spacing:.14em;color:' + T.acc + '">' + q.top + '</div>' + line1(q.line, W - 60, 'font-family:Outfit;font-weight:900;font-size:4.8mm;margin-top:.4mm') + (o.national ? '' : fullLine(W - 70, (tall ? 2.6 : 2.3) + 'mm', T.fg, 'margin-top:.8mm;opacity:.85')) + '</div></div>';
    h += '</div>';
    return h + '</div>';
  }
  var PROG_DRAW = {}; PROG_TEMPLATES.forEach(function (t) { PROG_DRAW[t.key] = function (o, f, W, H) { return simpleFlyer(o, f, W, H, t.key); }; });
  function progFlyer(o, f, tpl, sizeKey) {
    var S = PROG_SIZES.filter(function (s) { return s.key === sizeKey; })[0] || PROG_SIZES[0];
    var pg = { W: S.W, H: S.H, name: 'programme-' + (tpl || 'bold') + '-' + S.key, html: (PROG_DRAW[tpl] || PROG_DRAW.navy)(o, f, S.W, S.H) };
    if (S.px) pg.px = S.px;
    return pg;
  }
  /* ---------- Social media profile pictures (1.44.0): 1080 square, safe inside a round crop ---------- */
  var SOCIAL_PROFILES = [{ key: 'navy', label: 'Navy' }, { key: 'white', label: 'White' }, { key: 'red', label: 'Red' }];
  function shortWords(o) { return o.national ? ['GBMSF', 'NATIONAL'] : String(o.label || o.name || '').toUpperCase().split(/\s+/).filter(function (w) { return !/^(CHAPTER|CELL)$/.test(w); }); }
  function socialProfile(o, key) {
    var T = { navy: { bg: NAVY, fg: '#fff', acc: YEL, mk: 'reverse' }, white: { bg: '#fff', fg: NAVY, acc: RED, mk: 'color' }, red: { bg: RED, fg: '#fff', acc: YEL, mk: 'reverse' } }[key] || { bg: NAVY, fg: '#fff', acc: YEL, mk: 'reverse' };
    var w = shortWords(o), top = w[0] || 'GBMSF', sub = w.slice(1).join(' ');
    var mk = clean(b.mark(T.mk)); if (key === 'red') mk = mk.replace(/#F60700/gi, YEL);
    var h = '<div class="pg" style="width:100mm;height:100mm;background:' + T.bg + ';color:' + T.fg + ';display:flex;flex-direction:column;align-items:center;justify-content:center">';
    h += '<div style="width:34mm;height:40mm;margin-top:-4mm">' + mk.replace('<svg', '<svg width="100%" height="100%"') + '</div>';
    h += '<div class="o" style="margin-top:2.5mm;white-space:nowrap;line-height:.95;letter-spacing:-.02em"><span style="display:inline-block"' + fit(58, 13) + '>' + xe(o.national ? 'GBMSF' : top) + '</span></div>';
    if (sub || !o.national) h += '<div class="o" style="margin-top:.8mm;white-space:nowrap;letter-spacing:.14em;color:' + T.acc + '"><span style="display:inline-block"' + fit(44, 5.2) + '>' + xe(o.national ? 'STUDENTS’ FELLOWSHIP' : (sub || 'GBMSF')) + '</span></div>';
    else h += '<div class="o" style="margin-top:.8mm;letter-spacing:.14em;font-size:4.2mm;color:' + T.acc + '">STUDENTS’ FELLOWSHIP</div>';
    return { W: 100, H: 100, px: 1080, name: 'profile-' + key, html: h + '</div>' };
  }
  /* ---------- Campus signpost banners (1.45.0): wall-banner style, 4x4 / 4x5 / 5x5 ft, for points around campus ---------- */
  var SIGNPOSTS = [
    { key: '4x4', label: '4 × 4 ft', W: 1219, H: 1219 },
    { key: '4x5', label: '4 × 5 ft (tall)', W: 1219, H: 1524 },
    { key: '5x5', label: '5 × 5 ft', W: 1524, H: 1524 }];
  var SIGN_ARROWS = { none: null, right: 0, left: 180, ahead: -90 };
  function signpost(o, f, key) {
    var S = SIGNPOSTS.filter(function (x) { return x.key === key; })[0] || SIGNPOSTS[0], W = S.W, H = S.H, s = W / 1219, tall = H > W * 1.1;
    var m = function (v) { return (v * s).toFixed(1) + 'mm'; };
    var shadow = 'box-shadow:0 ' + m(8) + ' ' + m(22) + ' rgba(27,20,100,.18);';
    var h = '<div class="pg" style="width:' + W + 'mm;height:' + H + 'mm;background:#fff;' + patBg('#F1F3FA', '#F7EAEA', m(300)) + '">';
    h += '<div style="position:absolute;left:0;right:0;top:0;height:' + m(26) + ';background:' + RED + '"></div>';
    h += '<div style="position:absolute;left:0;right:0;top:' + m(25) + ';height:' + m(50) + ';background:repeating-linear-gradient(90deg,' + RED + ' 0 ' + m(30) + ',transparent ' + m(30) + ' ' + m(70) + ')"></div>';
    h += '<div style="position:absolute;left:' + m(-190) + ';top:' + (H * 0.36) + 'mm;width:' + m(330) + ';height:' + m(450) + ';transform:rotate(-22deg)">' + flame(YEL) + '</div>';
    h += '<div style="position:absolute;right:' + m(-170) + ';top:' + (H * 0.2) + 'mm;width:' + m(300) + ';height:' + m(410) + ';transform:rotate(20deg)">' + flame(YEL) + '</div>';
    var fH = 70 * s, foot = 205 * s, q = tall ? 1 : 0.86;
    h += '<div style="position:absolute;left:0;right:0;bottom:' + (foot - 2 * s) + 'mm">' + flameRow(W, fH, RED) + '</div>';
    h += '<div style="position:absolute;left:0;right:0;bottom:0;height:' + foot + 'mm;background:' + NAVY + ';color:#fff;display:flex;align-items:center;gap:' + m(36) + ';padding:0 ' + m(80) + '">' +
      '<div style="flex:1;min-width:0;font-family:Outfit;white-space:nowrap">' + line1(o.host + o.path, W - 400 * s, 'font-weight:900;font-size:' + m(56) + ';letter-spacing:-.01em') +
      line1(o.national ? 'Scan for map & directions' : FULL, W - 400 * s, 'font-weight:800;font-size:' + m(28) + ';letter-spacing:.08em;color:#C9C7F2;margin-top:' + m(8)) + '</div>' +
            '<div style="width:' + m(160) + ';height:' + m(160) + ';flex:none;background:#fff;border-radius:' + m(14) + ';padding:' + m(9) + '">' + qr(o, NAVY) + '</div></div>';
    h += '<div style="position:absolute;left:' + m(80) + ';right:' + m(80) + ';top:' + m(110) + ';bottom:' + (foot + fH + 24 * s) + 'mm;display:flex;flex-direction:column;justify-content:space-between">';
    var arr = SIGN_ARROWS[f.arrow];
    /* 1.48.3: logos centred together at the top; the THIS WAY arrow sits beside the venue */
    h += '<div style="display:flex;justify-content:center;align-items:center;gap:' + m(34) + '"><div style="flex:none;width:' + m((o.national ? 500 : 400) * q) + ';background:#fff;padding:' + m(18) + ' ' + m(24) + ';border-radius:' + m(8) + ';' + shadow + '">' + logo(o).replace('<svg', '<svg width="100%"') + '</div>' +
      (o.crestData ? '<div style="width:' + m(4) + ';height:' + m(150 * q) + ';background:#D9D7EA;border-radius:' + m(2) + '"></div><div style="width:' + m(195 * q) + ';height:' + m(195 * q) + ';flex:none;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;' + shadow + '"><img src="' + o.crestData + '" style="max-width:78%;max-height:78%;width:auto;height:auto"/></div>' : '') + '</div>';
    var sticker = arr != null ? '<div style="flex:none;background:' + YEL + ';border-radius:' + m(10) + ';padding:' + m(14) + ' ' + m(22) + ';transform:rotate(' + (f.arrow === 'left' ? -4 : 4) + 'deg);display:flex;align-items:center;gap:' + m(14) + ';' + shadow + '">' + (f.arrow === 'left' ? '' : '') + '<svg viewBox="0 0 100 100" style="width:' + m(92 * q) + ';height:' + m(92 * q) + ';transform:rotate(' + arr + 'deg)"><path d="M8 38h48V14l38 36-38 36V62H8z" fill="' + NAVY + '"/></svg><div class="o" style="color:' + NAVY + ';font-size:' + m(38 * q) + ';line-height:.95;text-align:left">THIS<br>WAY</div></div>' : '';
    var callL = String(f.call || '').split(/\n|\s\/\s/).map(function (x) { return x.trim(); }).filter(Boolean);
    h += '<div style="text-align:center">' +
      (callL.length ? '<div class="o" style="line-height:.92;letter-spacing:-.035em;margin-bottom:' + m(tall ? 22 : 14) + '">' + callL.map(function (ln, i) { return '<div style="white-space:nowrap;color:' + (i === callL.length - 1 ? RED : NAVY) + '"><span style="display:inline-block"' + fit((W - 240 * s).toFixed(1), (((tall ? 170 : 132) / (callL.length > 1 ? (tall ? 1.25 : 1.6) : 1)) * s).toFixed(1)) + '>' + xe(ln) + '</span></div>'; }).join('') + '</div>' : '') +
      '<div class="o" style="font-size:' + m((tall ? 74 : 54) * (callL.length ? 0.8 : 1)) + ';letter-spacing:.06em;color:' + NAVY + '">' + xe(String(f.lead || 'We meet at').toUpperCase()) + '</div>' +
      '<div style="margin-top:' + m(14) + ';white-space:nowrap;display:flex;justify-content:center;align-items:center;gap:' + m(30) + ';flex-direction:' + (f.arrow === 'left' ? 'row-reverse' : 'row') + '"><span class="o tilt" style="background:' + RED + ';color:#fff;line-height:1;letter-spacing:-.03em;padding:' + m(10) + ' ' + m(36) + ' ' + m(24) + ';transform:rotate(-3deg);' + shadow + '"><span style="display:inline-block"' + fit((W - (sticker ? 560 : 260) * s).toFixed(1), ((callL.length ? 150 : 190) * q * s).toFixed(1)) + '>' + xe(f.venue || 'Venue to be announced') + '</span></span>' + sticker + '</div>' +
      (f.address ? '<div style="font-weight:800;font-size:' + m((String(f.address).length > 48 ? 34 : 40) * q) + ';line-height:1.18;color:' + NAVY + ';margin:' + m(20) + ' auto 0;max-width:' + m(W / s - 300) + ';display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-wrap:balance">' + xe(f.address) + '</div>' : '') + '</div>';
    /* 1.48.1: no name band (it crowded the call line); the full name sits in the footer */
    if (tall && !callL.length) h += '<div class="o" style="text-align:center;font-size:' + m(70) + ';color:' + NAVY + ';letter-spacing:-.02em">' + xe(f.tagline || 'Your campus family.') + '</div>';
    var days = o.tiles.slice(0, 4), n = Math.max(1, days.length), cols = [RED, BLUE, NAVY, ORA];
    h += '<div style="display:flex;justify-content:center;gap:' + m(26) + '">' + (days.length ? days.map(function (t, i) {
      var k = t.items.length, sc = Math.min(1, 2 / Math.max(1, k));
      return '<div style="flex:1;max-width:' + m(330) + ';background:#fff;border-radius:' + m(8) + ';border:' + m(3) + ' solid #ECEAF6;overflow:hidden;text-align:center;transform:rotate(' + [-1.5, 1, -1, 1.5][i % 4] + 'deg);' + shadow + '">' +
        '<div class="o" style="background:' + cols[i % 4] + ';color:#fff;font-size:' + m(28 * q) + ';letter-spacing:.12em;padding:' + m(8) + ' 0">' + xe(t.day) + '</div><div style="padding:' + m(12) + ' ' + m(10) + '">' +
        t.items.map(function (it) { return line1(it[0], (W - 200 * s) / n - 40 * s, 'font-weight:700;font-size:' + m(21 * q * Math.max(sc, .8)) + ';color:#4A4680') + line1(it[1], (W - 200 * s) / n - 30 * s, 'font-family:Outfit;font-weight:900;font-size:' + m(34 * q * Math.max(sc, .8)) + ';color:' + NAVY + ';margin-bottom:' + m(4)); }).join('') + '</div></div>';
    }).join('') : (o.national ? '' : '<div style="font-weight:800;font-size:' + m(36) + ';color:' + NAVY + '">Weekly programmes: add them in Calendar.</div>')) + '</div>';
    h += '</div>';
    return { W: W, H: H, dpi: 100, name: 'signpost-' + S.key, html: h + '</div>' };
  }
  /* ---------- Evangelism placards (1.50.0): hand-held boards for outreach. Big Christ-centred words, the chapter logo, a Bible reference ---------- */
  var PLACARD_MESSAGES = [
    ['Jesus is / the way, / the truth / and the life.', 'John 14:6'],
    ['Come to / Jesus / today.', 'Matthew 11:28'],
    ['Jesus / saves!', 'Acts 4:12'],
    ['God / loves / you.', 'John 3:16'],
    ['Jesus / died / for you.', 'Romans 5:8'],
    ['Ye must be / born again.', 'John 3:7'],
    ['Now is the day / of salvation.', '2 Corinthians 6:2'],
    ['Repent / and believe / the gospel.', 'Mark 1:15'],
    ['Jesus is / coming soon. / Are you ready?', 'Revelation 22:12'],
    ['Jesus / is Lord!', 'Philippians 2:11'],
    ['In Christ, / you are / a new creature.', '2 Corinthians 5:17'],
    ['Come as / you are. / Jesus loves you.', 'John 6:37']];
  var PLACARD_THEMES = [
    { key: 'navy', label: 'Navy' }, { key: 'red', label: 'Red' }, { key: 'white', label: 'White' }, { key: 'yellow', label: 'Yellow' }, { key: 'mix', label: 'Mix (a different colour each)' }];
  var PLACARD_SIZES = [
    { key: 'a3', label: 'A3', size: '297 × 420 mm', W: 297, H: 420, dpi: 200, note: 'One per page. The usual hand-held board.' },
    { key: 'a4', label: 'A4', size: '210 × 297 mm', W: 210, H: 297, dpi: 250, note: 'One per page. Prints on any printer.' },
    { key: 'a2', label: 'A2', size: '420 × 594 mm', W: 420, H: 594, dpi: 150, note: 'One per page, at a print shop. Biggest words.' },
    { key: 'a3l', label: 'A3 wide', size: '420 × 297 mm', W: 420, H: 297, dpi: 200, note: 'Landscape. For two people to carry, or a table front.' },
    { key: 'a5x2', label: 'A5, 2 per A4', size: '148 × 210 mm', W: 148.5, H: 210, sheet: { W: 297, H: 210 }, dpi: 250, note: 'Small hand cards. Print on A4, cut in half.' }];
  var PT = {
    navy: { bg: NAVY, fg: '#fff', acc: YEL, lab: RED, labFg: '#fff', fl: RED, fl2: YEL, logo: 'dark', line: 'rgba(255,255,255,.3)' },
    red: { bg: RED, fg: '#fff', acc: YEL, lab: NAVY, labFg: '#fff', fl: YEL, fl2: '#FF8A3D', logo: 'card', line: 'rgba(255,255,255,.35)' },
    white: { bg: '#fff', fg: NAVY, acc: RED, lab: NAVY, labFg: '#fff', fl: RED, fl2: YEL, logo: 'color', line: 'rgba(27,20,100,.22)' },
    yellow: { bg: YEL, fg: NAVY, acc: RED, lab: NAVY, labFg: '#fff', fl: RED, fl2: ORA, logo: 'navy', line: 'rgba(27,20,100,.25)' } };
  var MIX = ['navy', 'red', 'white', 'yellow'];
  /* "Jesus is / the way | John 14:6" → { lines, ref }. No " / ": split into balanced lines of about 11 letters (16 when wide). */
  function placardLines(text, wide) {
    var parts = String(text || '').split(/\s+\/\s+|\s*\n\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (parts.length > 1 && !(wide && parts.length > 2)) return parts.slice(0, 6);
    var t = parts.join(' '), w = t.split(/\s+/).filter(Boolean); if (w.length < 2) return [t];
    var k = Math.max(1, Math.min(5, w.length, wide ? Math.ceil(t.length / 18) : Math.round(t.length / 11))), tgt = t.length / k, out = [], cur = '';
    w.forEach(function (x) { if (cur && (cur + ' ' + x).length > tgt * 1.2 && out.length < k - 1) { out.push(cur); cur = x; } else cur = cur ? cur + ' ' + x : x; });
    out.push(cur); return out;
  }
  /* 1.50.1 looks: 'bold' (centred, flame rising behind a solid footer band), 'note' (left-aligned on the brand pattern, footer card), 'board' (thick frame, logo band on top) */
  var PLACARD_STYLES = [{ key: 'bold', label: 'Bold' }, { key: 'note', label: 'Highlight' }, { key: 'board', label: 'Board' }];
  function placardFace(o, p, key, W, H, f) {
    var T = PT[key] || PT.navy, u = Math.min(W, H) / 297, m = function (v) { return (v * u).toFixed(2) + 'mm'; }, wide = W > H * 1.15, st = f.style || 'bold';
    var dark = T.fg === '#fff', boxBg = T.acc, boxFg = T.acc === YEL ? NAVY : '#fff';
    var lines = placardLines(p.text, wide), n = lines.length, qrOn = f.qr !== 'hide', left = st === 'note';
    var pad = (st === 'board' ? 30 : 24) * u;
    /* footer / header */
    var bandH = (wide ? 50 : 58) * u, headH = st === 'board' ? (wide ? 62 : 74) * u : 0, refH = p.ref ? 24 * u : 0;
    var topSpace = st === 'board' ? headH + 24 * u : pad, botSpace = st === 'board' ? pad + (qrOn ? 26 * u : 10 * u) : bandH + (st === 'note' ? 14 : 8) * u + 14 * u;
    var avail = H - topSpace - botSpace - refH - 8 * u, cap = Math.min(avail / ((n - 1) * 0.98 + (n > 1 ? 1.26 : 1.02)), (wide ? 125 : 100) * u);
    var tw = W - pad * 2 - (left ? 6 * u : 0) - (st === 'note' ? 0 : 0);
    var h = '<div style="position:absolute;inset:0;overflow:hidden;background:' + T.bg + ';color:' + T.fg + ';' + (st === 'note' ? patBg(dark ? 'rgba(255,255,255,.07)' : 'rgba(27,20,100,.06)', dark ? 'rgba(255,255,255,.05)' : 'rgba(246,7,0,.06)', m(54)) : '') + '">';
    /* flame */
    if (st === 'bold') h += '<div style="position:absolute;left:' + m(-22) + ';bottom:' + (bandH - 16 * u).toFixed(1) + 'mm;width:' + m(62) + ';height:' + m(86) + ';transform:rotate(-14deg)">' + flame(T.fl) + '</div>' +
      '<div style="position:absolute;right:' + m(-20) + ';bottom:' + (bandH - 14 * u).toFixed(1) + 'mm;width:' + m(56) + ';height:' + m(78) + ';transform:rotate(14deg)">' + flame(T.fl2) + '</div>';
    if (st === 'note') h += '<div style="position:absolute;right:' + m(-26) + ';bottom:' + (bandH + 8 * u).toFixed(1) + 'mm;width:' + m(64) + ';height:' + m(88) + ';transform:rotate(14deg)">' + flame(T.fl) + '</div>' +
      '<div style="position:absolute;right:' + m(26) + ';bottom:' + (bandH + 12 * u).toFixed(1) + 'mm;width:' + m(26) + ';height:' + m(36) + ';transform:rotate(-10deg)">' + flame(T.fl2) + '</div>';
    if (st === 'board') h += '<div style="position:absolute;inset:' + m(9) + ';border:' + m(7) + ' solid ' + (dark ? '#fff' : NAVY) + ';border-radius:' + m(10) + '"></div>';
    /* words */
    var words = '<div class="o" style="white-space:nowrap;line-height:.98;letter-spacing:-.035em;max-width:100%"><span style="display:inline-block"' + fit(tw.toFixed(1), cap.toFixed(1)) + '>' +
      lines.map(function (l, i) {
        var last = i === n - 1 && n > 1;
        return last ? '<div style="margin-top:.08em"><span class="tilt" style="background:' + boxBg + ';color:' + boxFg + ';padding:0 .16em .08em;border-radius:.06em;transform:rotate(-2deg)">' + xe(l) + '</span></div>' : '<div>' + xe(l) + '</div>';
      }).join('') + '</span></div>';
    var ref = p.ref ? '<div style="margin-top:' + m(14) + ';font-family:Outfit;font-weight:900;font-size:' + m(13) + ';letter-spacing:.1em;white-space:nowrap;color:' + (dark ? '#fff' : NAVY) + ';opacity:.9"><span style="display:inline-block" data-max="' + tw.toFixed(1) + '">' + (left ? '— ' : '') + xe(String(p.ref).toUpperCase()) + '</span></div>' : '';
    h += '<div style="position:absolute;left:' + pad + 'mm;right:' + pad + 'mm;top:' + topSpace + 'mm;bottom:' + botSpace + 'mm;display:flex;flex-direction:column;justify-content:center;align-items:' + (left ? 'flex-start' : 'center') + ';text-align:' + (left ? 'left' : 'center') + '">' + words + ref + '</div>';
    /* logo + web address */
    var qrB = function (sz) { return '<div style="width:' + m(sz) + ';height:' + m(sz) + ';flex:none;background:#fff;padding:' + m(1.6) + ';border-radius:' + m(2) + '">' + qr(o, NAVY) + '</div>'; };
    var addr = function (col, w) { return '<div style="min-width:0;text-align:right">' + line1(o.host + o.path, w, 'font-family:Outfit;font-weight:900;font-size:' + m(8.5) + ';color:' + col) + '</div>'; };
    if (st === 'board') {
      var lwB = Math.min(W - 80 * u, (o.national ? 170 : 140) * u * (wide ? 0.8 : 1));
      h += '<div style="position:absolute;left:0;right:0;top:' + m(26) + ';display:flex;justify-content:center"><div style="width:' + lwB + 'mm">' + (dark ? logoOnDark(o) : T.logo === 'navy' ? logo(o, 'navy') : logo(o)).replace('<svg', '<svg width="100%"') + '</div></div>';
      h += '<div style="position:absolute;left:' + pad + 'mm;right:' + pad + 'mm;bottom:' + m(26) + ';display:flex;justify-content:center;align-items:center;gap:' + m(5) + '">' +
        (qrOn ? qrB(22) + '<div style="text-align:left">' + line1(o.host + o.path, W - pad * 2 - 40 * u, 'font-family:Outfit;font-weight:900;font-size:' + m(8)) + (o.national ? '' : fullLine((W - pad * 2 - 40 * u).toFixed(1), m(3.2), T.fg, 'margin-top:' + m(1))) + '</div>'
          : (o.national ? '' : fullLine((W - pad * 2).toFixed(1), m(4), T.fg))) + '</div>';
    } else {
      var card = st === 'note', bbg = card ? NAVY : dark ? '#fff' : NAVY, onDark = bbg === NAVY;
      var lw = Math.min((W - 60 * u) * (qrOn ? 0.4 : 0.8), (o.national ? 150 : 118) * u);
      var inner = '<div style="width:' + lw + 'mm;flex:none">' + (onDark ? logoOnDark(o) : logo(o)).replace('<svg', '<svg width="100%"') + '</div>' +
        (qrOn ? '<div style="display:flex;align-items:center;gap:' + m(4) + ';min-width:0">' + addr(onDark ? '#fff' : NAVY, W - lw - 90 * u) + qrB(30) + '</div>' : '');
      h += card ? '<div style="position:absolute;left:' + m(14) + ';right:' + m(14) + ';bottom:' + m(14) + ';height:' + bandH + 'mm;background:' + bbg + ';border-radius:' + m(8) + ';display:flex;align-items:center;justify-content:' + (qrOn ? 'space-between' : 'center') + ';padding:0 ' + m(12) + '">' + inner + '</div>'
        : '<div style="position:absolute;left:0;right:0;bottom:0;height:' + bandH + 'mm;background:' + bbg + ';display:flex;align-items:center;justify-content:' + (qrOn ? 'space-between' : 'center') + ';padding:0 ' + m(20) + '">' + inner + '</div>';
      if (!o.national && card) { /* full name sits under the card on note style */ }
      if (!o.national) h += '<div style="position:absolute;left:0;right:0;' + (card ? 'bottom:' + m(5) : 'bottom:' + (bandH + 5 * u).toFixed(1) + 'mm') + ';display:flex;justify-content:center">' + fullLine((W - 60 * u).toFixed(1), m(3.4), card ? T.fg : T.fg, 'opacity:.85') + '</div>';
    }
    return h + '</div>';
  }
  /* list = [{ text, ref }]; theme = a colour or 'mix'; one page each (A5: two per A4, with a cut line) */
  function placardPages(o, list, f) {
    var S = PLACARD_SIZES.filter(function (x) { return x.key === f.size; })[0] || PLACARD_SIZES[0];
    var items = (list.length ? list : [{ text: PLACARD_MESSAGES[0][0], ref: PLACARD_MESSAGES[0][1] }]).map(function (p, i) { return { p: p, t: f.theme === 'mix' || !PT[f.theme] ? MIX[i % 4] : f.theme }; });
    var face = function (x) { return '<div style="position:relative;width:' + S.W + 'mm;height:' + S.H + 'mm;overflow:hidden">' + placardFace(o, x.p, x.t, S.W, S.H, f) + '</div>'; };
    if (!S.sheet) return items.map(function (x, i) { return { W: S.W, H: S.H, dpi: S.dpi, name: 'placard-' + (i + 1), html: '<div class="pg" style="width:' + S.W + 'mm;height:' + S.H + 'mm">' + face(x) + '</div>' }; });
    var pages = [];
    for (var i = 0; i < items.length; i += 2) {
      var two = items.slice(i, i + 2);
      pages.push({ W: S.sheet.W, H: S.sheet.H, dpi: S.dpi, name: 'placards-' + (pages.length + 1), html: '<div class="pg" style="width:' + S.sheet.W + 'mm;height:' + S.sheet.H + 'mm;background:#fff;display:flex">' + two.map(face).join('') +
        (two.length > 1 ? '<div style="position:absolute;left:' + (S.W - .15) + 'mm;top:0;bottom:0;border-left:.3mm dashed #8A88A8"></div><div style="position:absolute;left:' + (S.W - 2.2) + 'mm;top:96mm;width:4.4mm;height:4.4mm;background:#fff;border-radius:50%;padding:.4mm;transform:rotate(90deg)">' + SC + '</div>' : '') + '</div>' });
    }
    return pages;
  }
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
    signs: signPages, cards: cardPages, semester: semesterPages,
    badges: badgePages, certs: certPages, rollup: rollupPages, PROG_TEMPLATES: PROG_TEMPLATES, PROG_SIZES: PROG_SIZES, progFlyer: progFlyer, qrInfo: qrInfo, SOCIAL_PROFILES: SOCIAL_PROFILES, socialProfile: socialProfile, SIGNPOSTS: SIGNPOSTS, signpost: signpost,
    PLACARD_MESSAGES: PLACARD_MESSAGES, PLACARD_THEMES: PLACARD_THEMES, PLACARD_STYLES: PLACARD_STYLES, PLACARD_SIZES: PLACARD_SIZES, placardLines: placardLines, placards: placardPages,
    art: art, canvasOf: canvasOf, png: pngOf, pdf: pdf, zip: zip, toData: toData
  };
})();
