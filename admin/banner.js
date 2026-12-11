/* Wall banners (1.37.0): the approved 5 x 7 ft chapter banner (first made for GBMSF UNIOSUN Osogbo, Dec 2026),
   filled in for any chapter from the console: chapter logo, name, weekly programmes, web address, email, QR code
   and (optional) the university logo.

   How it is drawn: the banner is one HTML page laid out in millimetres, exactly as the approved design. It is
   measured in a hidden frame (so long names shrink to fit), then drawn into a canvas as an SVG image, strip by
   strip, at print resolution. The strips become a print-ready PDF (with bleed and trim box) or a JPG.
   "Vector PDF" opens the same page in a print window (Chrome/Edge: Save as PDF), the way the first banner was made.
   No libraries; works in Chrome and Edge on a computer. Phones can preview but are too small to make the print file. */
(function () {
  var G = window.GBMSF, b = G.brand;
  var BL = 20, W = 1524, H = 2134, CW = W + 2 * BL, CH = H + 2 * BL, S = 95, M = W - 2 * S;
  var PX = 96 / 25.4; /* CSS px per mm */
  /* Size of the page being laid out (o.size) and of the printed file (o.print); both default to the 5 x 7 ft banner.
     Backdrops (1.39.0) lay out at 8 x 8 ft and can print at another size: the same picture, scaled. */
  var BANNER = { W: W, H: H, BL: BL, CW: CW, CH: CH };
  function lay(o) { return (o && o.size) || BANNER; }
  function prn(o) { return (o && (o.print || o.size)) || BANNER; }
  var NAVY = '#1B1464', RED = '#F60700', BLUE = '#0064FF', YELLOW = '#FFD35D';
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var xe = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  /* ---------- fonts (embedded, so the file looks the same on every computer) ---------- */
  var fontsP = null;
  function toDataUrl(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  function fonts() {
    if (fontsP) return fontsP;
    var link = document.querySelector('link[href*="tokens.css"]');
    var base = link ? link.href.replace(/css\/tokens\.css.*$/, 'fonts/') : '../src/assets/fonts/';
    var get = function (f) { return fetch(base + f).then(function (r) { if (!r.ok) throw new Error('font ' + f); return r.blob(); }).then(toDataUrl); };
    fontsP = Promise.all([get('outfit-latin-wght-normal.woff2'), get('manrope-latin-wght-normal.woff2')]).then(function (a) { return { outfit: a[0], manrope: a[1] }; });
    fontsP.catch(function () { fontsP = null; });
    return fontsP;
  }
  function imageData(url) {
    if (!url) return Promise.resolve('');
    if (/^data:/.test(url)) return Promise.resolve(url);
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(); return r.blob(); }).then(toDataUrl).catch(function () { return ''; });
  }

  /* ---------- what goes on a chapter's banner ---------- */
  function hm(t) { var m = /^(\d{1,2}):(\d{2})/.exec(t || ''); if (!m) return null; var h = +m[1]; return { t: (h % 12 || 12) + ':' + m[2], ap: h < 12 ? 'am' : 'pm' }; }
  /* "8:00 – 9:00am", "11:00am – 1:00pm", "5:00pm" (h:mm, as Joshua asked for the first banner) */
  function timeText(a, z) {
    var s = hm(a), e = hm(z);
    if (!s) return '';
    if (!e) return s.t + s.ap;
    return s.ap === e.ap ? s.t + ' – ' + e.t + e.ap : s.t + s.ap + ' – ' + e.t + e.ap;
  }
  var TILE_COLORS = [RED, BLUE, NAVY, RED];
  var TILE_TILT = [-2, 1.5, -1.5, 2];
  var TAPE_TILT = [-6, 5, -4, 6];
  /* Weekly programmes from the Calendar, one card per day (Sunday first), at most 4 days and 4 programmes a day. */
  function tilesOf(c) {
    var by = {}, warn = [];
    (c.meetings || []).filter(function (m) { return m && !m.paused && m.title; }).forEach(function (m) {
      var d = DAYS.filter(function (x) { return x.toLowerCase() === String(m.day || '').trim().toLowerCase(); })[0];
      if (!d) return;
      (by[d] = by[d] || []).push(m);
    });
    var days = DAYS.filter(function (d) { return by[d]; });
    if (days.length > 4) { warn.push('Only 4 days fit on the banner: ' + days.slice(4).join(', ') + ' left out.'); days = days.slice(0, 4); }
    var tiles = days.map(function (d) {
      var ms = by[d].slice().sort(function (x, y) { return String(x.time || '99').localeCompare(String(y.time || '99')); });
      if (ms.length > 4) { warn.push(d + ': only the first 4 programmes fit.'); ms = ms.slice(0, 4); }
      ms.forEach(function (m) { if (!hm(m.time)) warn.push('"' + m.title + '" (' + d + ') has no start time yet. Add it in Calendar.'); });
      return { day: d.toUpperCase(), items: ms.map(function (m) { return [m.title, timeText(m.time, m.endTime) || 'Time to be announced']; }) };
    });
    return { tiles: tiles, warn: warn };
  }
  /* Everything the banner needs, from the console's data. Overrides (o) come from the form on the Banners page. */
  function dataFor(data, slug, o) {
    o = o || {};
    var s = data.settings || {}, c = (data.chapters || {})[slug] || {};
    var all = Object.keys(data.chapters || {}).map(function (k) { return Object.assign({ slug: k }, data.chapters[k]); });
    var ci = (G.model.campusInfo(all) || {})[slug] || {};
    var short = String(ci.uniShort || c.shortName || slug).trim(), campus = String(ci.campus || '').trim();
    var label = G.model.chapterLabel(c, short, campus);
    var name = (short + (campus ? ' ' + campus : '')).toUpperCase();
    var site = String(s.siteUrl || 'https://gbmsf.org').replace(/\/+$/, '');
    var path = (ci.path || '/' + slug + '/');
    var host = site.replace(/^https?:\/\//, '');
    var t = tilesOf(c);
    /* university logo: this chapter's, or another campus of the same university */
    var crest = c.crest || (all.filter(function (x) { return x.crest && String(x.shortName || '').toUpperCase() === String(c.shortName || '').toUpperCase(); })[0] || {}).crest || '';
    var ct = c.contact || {};
    return {
      slug: slug, label: label, name: name, host: host, path: path.replace(/\/$/, ''), url: site + path,
      email: o.email != null ? o.email : String(ct.email || '').trim(),
      tagline: o.tagline != null ? o.tagline : 'Your campus family.',
      tiles: o.tiles || t.tiles, warn: t.warn, crest: crest, crestData: o.crestData || '',
      file: 'GBMSF-' + name.replace(/\s+/g, '-') + '-banner-5x7ft'
    };
  }

  /* ---------- the approved design (banner/source opts2.js optP, Dec 2026), filled in ---------- */
  function lockupSvg(label) { return b.chapterLockup(label, 'color').replace(/<title>[\s\S]*?<\/title>/, ''); }
  function lockupRatio(label) { var m = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(lockupSvg(label)); return m ? +m[1] / +m[2] : 2.216; }
  function css(f, D) {
    D = D || BANNER; var CW = D.CW, CH = D.CH, BL = D.BL, W = D.W, H = D.H;
    return '@font-face{font-family:Outfit;src:url(' + f.outfit + ') format("woff2");font-weight:100 900}' +
      '@font-face{font-family:Manrope;src:url(' + f.manrope + ') format("woff2");font-weight:200 800}' +
      '@page{size:' + CW + 'mm ' + CH + 'mm;margin:0}' +
      '*{box-sizing:border-box;margin:0;padding:0}' +
      'html,body{width:' + CW + 'mm;height:' + CH + 'mm;-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#fff}' +
      '.c{position:relative;width:' + CW + 'mm;height:' + CH + 'mm;overflow:hidden;font-family:Manrope;background:#fff}' +
      '.trim{position:absolute;left:' + BL + 'mm;top:' + BL + 'mm;width:' + W + 'mm;height:' + H + 'mm}' +
      '.abs{position:absolute}' +
      '.d{font-family:Outfit;font-weight:900;line-height:.86;letter-spacing:-.01em;white-space:nowrap}' +
      'svg{display:block}';
  }
  function inner(o) {
    var fd = G.BRAND_DATA.flameTall.paths[0].d, fl = G.BRAND_DATA.flameBig;
    var bigFlame = function (x, y, hh, c, r) { return '<div class="abs" style="left:' + x + 'mm;top:' + y + 'mm;width:' + (hh * fl.w / fl.h) + 'mm;height:' + hh + 'mm;transform:rotate(' + r + 'deg)">' + b.flameBig(c).replace('<svg', '<svg width="100%" height="100%"') + '</div>'; };
    var lab = 'box-shadow:0 10mm 26mm rgba(27,20,100,.18);';
    var tape = function (x, y, w, r) { return '<div class="abs" style="left:' + x + 'mm;top:' + y + 'mm;width:' + w + 'mm;height:' + (w * 0.36) + 'mm;background:rgba(255,211,93,.88);transform:rotate(' + r + 'deg);box-shadow:0 2mm 5mm rgba(27,20,100,.12);clip-path:polygon(0 6%,4% 0,8% 8%,12% 0,16% 6%,20% 0,80% 0,84% 7%,88% 0,92% 6%,96% 0,100% 5%,100% 95%,96% 100%,92% 94%,88% 100%,84% 93%,80% 100%,20% 100%,16% 94%,12% 100%,8% 93%,4% 100%,0 94%)"></div>'; };
    var nail = function (x, y) { return '<div class="abs" style="left:' + (x - 11) + 'mm;top:' + (y - 11) + 'mm;width:22mm;height:22mm;border-radius:50%;background:radial-gradient(circle at 35% 30%,#FFFFFF 0,#D9DCE6 30%,#8A90A3 75%,#5D6378 100%);box-shadow:1.5mm 3mm 4mm rgba(0,0,0,.35)"></div>'; };
    var h = '<div class="abs" style="left:0;top:0;width:' + CW + 'mm;height:' + CH + 'mm;background:#FFFFFF"></div>';
    var tile = decodeURIComponent(b.patternTile('marks', { fg: '#F1F3FA', flame: '#F7EAEA' }).split(',').slice(1).join(',')).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    h += '<svg xmlns="http://www.w3.org/2000/svg" class="abs" style="left:0;top:0" width="' + CW + 'mm" height="' + CH + 'mm" viewBox="0 0 ' + CW + ' ' + CH + '"><defs><pattern id="pm" width="300" height="300" patternUnits="userSpaceOnUse"><g transform="scale(1.5)">' + tile + '</g></pattern></defs><rect width="' + CW + '" height="' + CH + '" fill="url(#pm)"/></svg>';
    /* comb strip across the top (deck) */
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:0;height:' + (BL + 28) + 'mm;background:' + RED + '"></div>';
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:' + (BL + 27) + 'mm;height:62mm;background:repeating-linear-gradient(90deg,' + RED + ' 0 34mm,transparent 34mm 78mm);background-position:12mm 0"></div>';
    /* yellow corner flames */
    h += bigFlame(CW - 330, 1180, 560, YELLOW, 20);
    h += bigFlame(-250, 560, 480, YELLOW, -22);
    h += '<div class="trim">';
    /* chapter logo card (470 mm wide; its height follows the logo) + university logo */
    var cardH = 40 + 418 / lockupRatio(o.label), dy = cardH - 228.6;
    h += '<div class="abs" style="left:' + (S - 10) + 'mm;top:140mm;width:470mm;padding:20mm 26mm;background:#fff;border-radius:8mm;transform:rotate(-2.5deg);box-shadow:0 8mm 22mm rgba(27,20,100,.18)">' + lockupSvg(o.label).replace('<svg', '<svg width="100%"') + '</div>';
    if (o.crestData) h += '<div class="abs" style="left:' + (W - S - 225) + 'mm;top:115mm;width:225mm;height:225mm;border-radius:50%;background:#fff;box-shadow:0 8mm 22mm rgba(27,20,100,.18);display:flex;align-items:center;justify-content:center;overflow:hidden"><img src="' + o.crestData + '" style="max-width:182mm;max-height:182mm;width:auto;height:auto"/></div>';
    /* headline */
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:395mm;text-align:center;font-family:Outfit;font-weight:900;letter-spacing:-.045em;line-height:.86;color:' + NAVY + ';font-size:270mm">Welcome</div>';
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:655mm;text-align:center"><span style="display:inline-block;background:' + RED + ';' + lab + 'transform:rotate(-4deg);padding:14mm 60mm 34mm;font-family:Outfit;font-weight:900;letter-spacing:-.045em;line-height:.9;color:#fff;font-size:270mm">Home!</span></div>';
    /* name band */
    var parts = String(o.name).split(' ');
    h += '<div class="abs" style="left:' + (S - 25) + 'mm;width:' + (M + 50) + 'mm;top:1050mm;height:235mm;background:' + NAVY + ';' + lab + 'transform:rotate(2.5deg);display:flex;flex-direction:column;align-items:center;justify-content:center"><span class="d" style="color:#fff;letter-spacing:-.025em;display:inline-block;line-height:1" data-fit="' + (M - 90) + '" data-cap="124">GBMSF <span style="color:' + YELLOW + '">' + xe(parts.join(' ')) + '</span></span><div style="font-family:Manrope;font-weight:800;font-size:31mm;letter-spacing:.16em;color:#fff;margin-top:12mm;white-space:nowrap"><span style="display:inline-block" data-max="' + (M - 90) + '">GRACE BIBLE MISSION STUDENTS’ FELLOWSHIP</span></div></div>';
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:1300mm;text-align:center;color:' + NAVY + '">' +
      '<div style="font-family:Outfit;font-weight:900;font-size:82mm;letter-spacing:-.025em;white-space:nowrap"><span style="display:inline-block" data-max="' + (M - 40) + '">' + xe(o.tagline) + '</span></div>' +
      '<div style="font-family:Manrope;font-weight:700;font-size:35mm;margin-top:10mm">“Bringing many sons to glory.” <b style="color:' + RED + ';letter-spacing:.1em;font-size:28mm">HEBREWS 2:10</b></div></div>';
    /* weekly programmes: one card per day */
    var n = Math.max(1, o.tiles.length), g = 38, tw0 = (M - 2 * g) / 3, tw = Math.min(n >= 3 ? (M - (n - 1) * g) / n : tw0 * 1.25, tw0 * 1.25);
    var x0 = S + (M - (n * tw + (n - 1) * g)) / 2, tT = 1492, th = 268;
    o.tiles.forEach(function (t, i) {
      var x = x0 + i * (tw + g), k = t.items.length, sc = Math.min(1, 190 / (k * 81));
      h += '<div class="abs" style="left:' + x + 'mm;top:' + tT + 'mm;width:' + tw + 'mm;height:' + th + 'mm;background:#fff;border-radius:8mm;transform:rotate(' + TILE_TILT[i % 4] + 'deg);box-shadow:0 8mm 24mm rgba(27,20,100,.16);border:3mm solid #ECEAF6;overflow:hidden;text-align:center;color:' + NAVY + '">' +
        '<div style="background:' + TILE_COLORS[i % 4] + ';color:#fff;font-family:Outfit;font-weight:900;font-size:37mm;letter-spacing:.14em;padding:13mm 0 11mm;white-space:nowrap"><span style="display:inline-block" data-max="' + (tw - 30) + '">' + xe(t.day) + '</span></div>' +
        '<div style="height:' + (th - 66) + 'mm;display:flex;flex-direction:column;justify-content:center">' +
        t.items.map(function (it) {
          return '<div style="font-weight:700;font-size:' + (25 * sc) + 'mm;color:#4A4680;margin-top:' + (k > 1 ? 3 * sc : 0) + 'mm;white-space:nowrap"><span style="display:inline-block" data-max="' + (tw - 30) + '">' + xe(it[0]) + '</span></div>' +
            '<div style="font-family:Outfit;font-weight:900;font-size:' + (42 * sc) + 'mm;line-height:1.05;letter-spacing:-.01em;white-space:nowrap"><span style="display:inline-block" data-max="' + (tw - 24) + '">' + xe(it[1]) + '</span></div>';
        }).join('') + '</div></div>';
    });
    /* tape and nails */
    h += nail(103, 172) + nail(529, 153) + nail(104, 362 + dy) + nail(544, 343 + dy);
    h += tape(256, 684, 150, -40) + tape(1122, 868, 150, -40);
    h += nail(104, 1052) + nail(1427, 1110) + nail(97, 1225) + nail(1420, 1283);
    o.tiles.forEach(function (t, i) { var x = x0 + i * (tw + g) + tw / 2 - 62; h += tape(x, tT - 30, 125, TAPE_TILT[i % 4]); });
    h += '</div>';
    /* red flame row + navy footer */
    var fT = BL + 1885, fH = 108;
    var tw2 = fH * 172 / 236, cnt = Math.ceil(CW / tw2) + 2, fx0 = (CW / 2) % tw2 - tw2, g2 = '';
    for (var k2 = 0; k2 < cnt; k2++) g2 += '<g transform="translate(' + (fx0 + k2 * tw2).toFixed(2) + ' 0) scale(' + (fH / 236).toFixed(4) + ') translate(10 4)"><path fill="' + RED + '" d="' + fd + '"/></g>';
    h += '<svg xmlns="http://www.w3.org/2000/svg" class="abs" style="left:0;top:' + (fT - fH + 2) + 'mm" width="' + CW + 'mm" height="' + fH + 'mm" viewBox="0 0 ' + CW + ' ' + fH + '">' + g2 + '</svg>';
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:' + fT + 'mm;height:' + (CH - fT) + 'mm;background:' + NAVY + '"></div>';
    var qrS = 195, qrX = CW - BL - S - qrS, txtMax = qrX - 210 - (BL + S) - 20;
    h += '<div class="abs" style="left:' + (BL + S) + 'mm;top:' + (fT + 58) + 'mm;color:#fff;font-family:Outfit;white-space:nowrap">' +
      '<div style="font-weight:900;font-size:66mm;letter-spacing:-.01em"><span style="display:inline-block" data-max="' + txtMax + '">' + xe(o.host) + '<span style="color:' + YELLOW + '">' + xe(o.path) + '</span></span></div>' +
      '<div style="font-weight:700;font-size:32mm;color:#C9C7F2;margin-top:10mm"><span style="display:inline-block" data-max="' + txtMax + '">' + (o.email ? xe(o.email) + ' · ' : '') + '<span style="color:' + YELLOW + ';font-weight:900">JESUS ARMY</span></span></div></div>';
    var qr = G.qr.svg(o.url, { ecc: 'M', margin: 2, dark: NAVY, light: '#FFFFFF', logo: b.mark('color') });
    h += '<div class="abs" style="left:' + qrX + 'mm;top:' + (fT + 22) + 'mm;width:' + qrS + 'mm;height:' + qrS + 'mm;background:#fff;border-radius:' + (qrS * 0.08) + 'mm;padding:' + (qrS * 0.04) + 'mm">' + qr.replace('<svg', '<svg width="100%" height="100%"') + '</div>';
    h += '<div class="abs" style="left:' + (qrX - 210) + 'mm;top:' + (fT + 70) + 'mm;width:190mm;text-align:right;color:' + YELLOW + ';font-family:Outfit;font-weight:800;font-size:30mm;line-height:1.1">Scan for<br/>map &amp; events</div>';
    return h;
  }
  /* The finished page: measured in a hidden frame (fit the name, shrink anything too long). */
  var FIT = 'function fitAll(){document.querySelectorAll("[data-fit]").forEach(function(el){var t=parseFloat(el.dataset.fit)*96/25.4,cap=parseFloat(el.dataset.cap||9999)*96/25.4,s=100;el.style.fontSize=s+"px";for(var i=0;i<4;i++){s=s*t/el.scrollWidth;el.style.fontSize=s+"px";}if(s>cap)el.style.fontSize=cap+"px";});' +
    'document.querySelectorAll("[data-max]").forEach(function(el){var t=parseFloat(el.dataset.max)*96/25.4;for(var i=0;i<3&&el.scrollWidth>t;i++){var s=parseFloat(getComputedStyle(el).fontSize);el.style.fontSize=(s*t/el.scrollWidth)+"px";}});}';
  function pageHtml(o, f, print) {
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + xe(o.file) + '</title><style>' + css(f, lay(o)) + '</style></head><body><div class="c">' + (o.draw || inner)(o) + '</div>' +
      '<script>' + FIT + 'document.fonts.ready.then(function(){fitAll();document.body.setAttribute("data-ready","1");' + (print ? 'setTimeout(function(){window.print();},300);' : '') + '});<\/script></body></html>';
  }
  /* Lay it out, then return an SVG (the measured page in a foreignObject) that a canvas can draw at any size. */
  function build(o) {
    var CW = lay(o).CW, CH = lay(o).CH;
    return Promise.all([fonts(), o.crestData ? Promise.resolve(o.crestData) : imageData(o.crestUrl)]).then(function (r) {
      var f = r[0]; o.crestData = r[1];
      return new Promise(function (res, rej) {
        var fr = document.createElement('iframe');
        fr.setAttribute('aria-hidden', 'true');
        fr.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + CW + 'mm;height:' + CH + 'mm;border:0;visibility:hidden';
        var done = false, to = setTimeout(function () { if (!done) { done = true; fr.remove(); rej(new Error('The picture took too long to lay out.')); } }, 20000);
        fr.onload = function () {
          var d = fr.contentDocument, tick = function () {
            if (done) return;
            if (!d.body || d.body.getAttribute('data-ready') !== '1') return setTimeout(tick, 60);
            done = true; clearTimeout(to);
            var root = d.querySelector('.c');
            var xml = new XMLSerializer().serializeToString(root);
            fr.remove();
            var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (CW * PX).toFixed(2) + '" height="' + (CH * PX).toFixed(2) + '" viewBox="0 0 ' + (CW * PX).toFixed(2) + ' ' + (CH * PX).toFixed(2) + '">' +
              '<foreignObject x="0" y="0" width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>' + xe(css(f, lay(o))).replace(/&quot;/g, '"') + '</style>' + xml + '</div></foreignObject></svg>';
            res({ svg: svg, html: pageHtml(o, f, true), opts: o });
          };
          tick();
        };
        fr.srcdoc = pageHtml(o, f, false);
        document.body.appendChild(fr);
      });
    });
  }
  function loadImg(svg) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function () { rej(new Error('This browser could not draw the banner. Use Chrome or Edge on a computer.')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); /* a data: URL, not a blob: URL, so the canvas can be saved */
    });
  }
  /* Small picture for the page (and a PNG to share in a group chat). */
  function preview(art, widthPx) {
    return loadImg(art.svg).then(function (img) {
      var D = lay(art.opts), w = widthPx || 900, hh = Math.round(w * D.CH / D.CW), c = document.createElement('canvas');
      c.width = w; c.height = hh;
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, hh); x.drawImage(img, 0, 0, w, hh);
      return c;
    });
  }
  function blobOf(c, type, q) { return new Promise(function (res, rej) { c.toBlob(function (bl) { if (bl) res(bl); else rej(new Error('Not enough memory to make this file. Close other tabs, or choose a lower quality.')); }, type, q); }); }
  /* Full-size strips at dpi: [{blob, w, h, y}] */
  function strips(art, dpi, onStep) {
    var CW = prn(art.opts).CW, CH = prn(art.opts).CH;
    var fullW = Math.round(CW / 25.4 * dpi), fullH = Math.round(CH / 25.4 * dpi), SH = 1200, out = [];
    return loadImg(art.svg).then(function (img) {
      var n = Math.ceil(fullH / SH), i = 0;
      function next() {
        if (i >= n) return Promise.resolve(out);
        var y = i * SH, hh = Math.min(SH + 2, fullH - y), c = document.createElement('canvas');
        c.width = fullW; c.height = hh;
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, fullW, hh);
        x.drawImage(img, 0, -y, fullW, fullH);
        return blobOf(c, 'image/jpeg', 0.92).then(function (bl) { return bl.arrayBuffer(); }).then(function (buf) {
          out.push({ bytes: new Uint8Array(buf), w: fullW, h: hh, y: y }); c.width = c.height = 1; i++;
          if (onStep) onStep(i, n);
          return new Promise(function (r) { setTimeout(r, 0); }).then(next);
        });
      }
      return next().then(function () { return { list: out, w: fullW, h: fullH }; });
    });
  }
  /* ---------- a small PDF writer: one page, the strips as JPEG images, trim box at the 2 cm bleed ---------- */
  function pdf(art, dpi, onStep) {
    var P = prn(art.opts), CW = P.CW, CH = P.CH, BL = P.BL;
    return strips(art, dpi, onStep).then(function (st) {
      var pt = function (mm) { return (mm * 72 / 25.4).toFixed(3); };
      var PW = CW * 72 / 25.4, PH = CH * 72 / 25.4, k = 72 / dpi;
      var parts = [], len = 0, offs = [];
      var enc = function (s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
      var add = function (u) { if (typeof u === 'string') u = enc(u); parts.push(u); len += u.length; };
      var obj = function (n, body) { offs[n] = len; add(n + ' 0 obj\n'); body(); add('\nendobj\n'); };
      var nImg = st.list.length, first = 5;
      add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
      obj(1, function () { add('<< /Type /Catalog /Pages 2 0 R >>'); });
      obj(2, function () { add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); });
      var xo = st.list.map(function (s, i) { return '/I' + i + ' ' + (first + i) + ' 0 R'; }).join(' ');
      obj(3, function () {
        add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW.toFixed(3) + ' ' + PH.toFixed(3) + '] /BleedBox [0 0 ' + PW.toFixed(3) + ' ' + PH.toFixed(3) + '] /TrimBox [' + pt(BL) + ' ' + pt(BL) + ' ' + pt(CW - BL) + ' ' + pt(CH - BL) + '] /Resources << /XObject << ' + xo + ' >> >> /Contents 4 0 R >>');
      });
      var cs = st.list.map(function (s, i) {
        var w = s.w * k, hh = s.h * k, y = PH - s.y * k - hh;
        return 'q ' + w.toFixed(4) + ' 0 0 ' + hh.toFixed(4) + ' 0 ' + y.toFixed(4) + ' cm /I' + i + ' Do Q';
      }).join('\n');
      obj(4, function () { add('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream'); });
      st.list.forEach(function (s, i) {
        obj(first + i, function () { add('<< /Type /XObject /Subtype /Image /Width ' + s.w + ' /Height ' + s.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + s.bytes.length + ' >>\nstream\n'); add(s.bytes); add('\nendstream'); });
      });
      var infoN = first + nImg;
      obj(infoN, function () { add('<< /Title (' + art.opts.file.replace(/[()\\]/g, '') + ') /Creator (GBMSF Console) /Producer (GBMSF Console) >>'); });
      var xref = len, total = infoN + 1, x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
      for (var n = 1; n < total; n++) x += String(offs[n]).padStart(10, '0') + ' 00000 n \n';
      add(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info ' + infoN + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      return new Blob(parts, { type: 'application/pdf' });
    });
  }
  /* One JPG of the whole banner (what most flex printers ask for). */
  function jpg(art, dpi, onStep) {
    var CW = prn(art.opts).CW, CH = prn(art.opts).CH;
    var fullW = Math.round(CW / 25.4 * dpi), fullH = Math.round(CH / 25.4 * dpi);
    return loadImg(art.svg).then(function (img) {
      var c = document.createElement('canvas'); c.width = fullW; c.height = fullH;
      var x = c.getContext('2d'); if (!x) throw new Error('Not enough memory for a ' + dpi + ' dpi picture. Try 100 dpi, or use the PDF.');
      x.fillStyle = '#fff'; x.fillRect(0, 0, fullW, fullH);
      var SH = 1200, n = Math.ceil(fullH / SH);
      for (var i = 0; i < n; i++) { x.save(); x.beginPath(); x.rect(0, i * SH, fullW, SH); x.clip(); x.drawImage(img, 0, 0, fullW, fullH); x.restore(); if (onStep) onStep(i + 1, n); }
      return blobOf(c, 'image/jpeg', 0.92).then(function (bl) { c.width = c.height = 1; return bl; });
    });
  }
  /* Vector PDF: the same page in a print window (choose "Save as PDF"). */
  function printWindow(art) {
    var w = window.open('', '_blank');
    if (!w) return false;
    w.document.open(); w.document.write(art.html); w.document.close();
    return true;
  }
  window.GBMSF_BANNER = { dataFor: dataFor, tilesOf: tilesOf, timeText: timeText, build: build, preview: preview, pdf: pdf, jpg: jpg, printWindow: printWindow, fonts: fonts, xe: xe, SIZE: { W: W, H: H, BL: BL, CW: CW, CH: CH } };
})();
