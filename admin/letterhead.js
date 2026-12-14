/* Letterhead generator: draws the GBMSF letterhead from the site's details and packs it into a Word (.docx) file.
   No libraries: canvas for the artwork, a tiny "store" ZIP writer for the .docx. */
(function () {
  var G = window.GBMSF, B = G.brand;
  var NAVY = '#1B1464', RED = '#F60700', GREY = '#4a4a6a', SOFT = '#5b5f86';
  var DPI = 300, PX = DPI / 25.4;            // canvas pixels per mm
  var PAGE_W = 210, PAGE_H = 297, SIDE = 15.9; // mm
  var CONT = { markH: 7, gap: 2.5, top: 25, head: 10, foot: 10 }; // pages 2+: mm
  var DISPLAY = "'Outfit Variable', Outfit, Arial, sans-serif", BODY = "'Manrope Variable', Manrope, Arial, sans-serif";

  function svgImage(svg) {
    return new Promise(function (res, rej) {
      if (!/xmlns=/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function () { rej(new Error('Could not draw the logo')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([document.fonts.load('800 40px "Outfit Variable"'), document.fonts.load('500 40px "Manrope Variable"'), document.fonts.load('800 40px "Manrope Variable"')]).catch(function () {});
  }
  function canvas(wmm, hmm) { var c = document.createElement('canvas'); c.width = Math.round(wmm * PX); c.height = Math.round(hmm * PX); return c; }
  function ratio(img) { return (img.naturalWidth || img.width) / (img.naturalHeight || img.height); }
  function spaced(ctx, text, x, y, mm, align) {
    // letter-spaced uppercase text (canvas letterSpacing where supported)
    if ('letterSpacing' in ctx) { ctx.letterSpacing = (mm * PX).toFixed(1) + 'px'; ctx.textAlign = align; ctx.fillText(text, x + (align === 'right' ? mm * PX : 0), y); ctx.letterSpacing = '0px'; return; }
    ctx.textAlign = align; ctx.fillText(text, x, y);
  }

  /* Social accounts as short handles: a pasted link becomes @name */
  var SOCIAL = ['instagram', 'facebook', 'x', 'tiktok', 'youtube'];
  function handle(kind, val) {
    val = String(val || '').trim(); if (!val) return '';
    var m = val.match(/^(?:https?:\/\/)?(?:www\.|m\.)?[a-z.]+\.[a-z]+\/(.+)$/i);
    if (m) { var seg = m[1].split(/[?#]/)[0].replace(/\/+$/, '').split('/').filter(function (x) { return !/^(channel|c|user|profile\.php|pages)$/i.test(x); }).pop() || ''; val = decodeURIComponent(seg); }
    if (/^(instagram|x|tiktok)$/.test(kind) && !/^@/.test(val) && !/\s/.test(val)) val = '@' + val;
    return val.length > 26 ? val.slice(0, 25) + '…' : val;
  }
  function socialsOf(ct) { ct = ct || {}; return SOCIAL.map(function (k) { return { k: k, t: handle(k, ct[k]) }; }).filter(function (x) { return x.t; }); }
  /* What goes on a letterhead, from the console's data */
  function unitsFrom(data) {
    var s = data.settings || {}, host = String(s.siteUrl || 'https://gbmsf.org').replace(/^https?:\/\//, '').replace(/\/$/, '');
    var full = s.siteName || "Grace Bible Mission Students' Fellowship";
    var line2 = function (a, b) { return [a, b].filter(Boolean).join(' · '); };
    var units = [{
      key: 'national', title: 'National', logo: 'national', unit: 'National Secretariat', full: '', ref: 'GBMSF/NAT/',
      lines: [s.headquarters, line2(s.phone, s.email), host].filter(Boolean),
      signer: 'General Secretary, ' + (s.shortName || 'GBMSF'), missing: [!s.email && 'email', !s.phone && 'phone'].filter(Boolean)
    }];
    var G = window.GBMSF || {}, paths = G.model && G.model.campusInfo ? G.model.campusInfo(Object.keys(data.chapters || {}).map(function (k) { return Object.assign({ slug: k }, data.chapters[k]); })) : {};
    Object.keys(data.chapters || {}).sort().forEach(function (k) {
      var c = data.chapters[k] || {}, ct = c.contact || {}, ci = paths[k] || {};
      /* Same chapter logo as the website: "GBMSF UNIOSUN OSOGBO", "GBMSF LAUTECH" (constitution 7.4) */
      var label = G.model && G.model.chapterLabel ? G.model.chapterLabel(c, ci.uniShort || c.shortName, ci.campus || '') : String(c.label || c.shortName || k).toUpperCase();
      var name = ci.shortName || ((c.shortName || k) + (c.campus ? ' ' + c.campus : ''));
      var title = name + (c.type === 'cell' ? ' Cell' : ' Chapter');
      var place = [c.city, c.state].filter(Boolean).join(', ');
      /* The university (and campus) it belongs to, on its own line: the venue may be off campus */
      var uni = String(c.name || c.university || '').trim();
      if (c.campus && uni.toLowerCase().indexOf(String(c.campus).toLowerCase()) < 0) uni += ', ' + c.campus + ' Campus';
      if (c.city && uni && uni.toLowerCase().indexOf(String(c.city).toLowerCase()) < 0) uni += ', ' + c.city;
      var v = c.venue || {}, vn = /^\s*(venue\s+)?to be (confirmed|announced)/i.test(v.name || '') ? '' : String(v.name || '').trim();
      var venue = vn ? 'Venue: ' + [vn, v.address].filter(Boolean).join(', ') : '';
      units.push({
        key: k, title: (c.shortName || k) + (c.campus ? ' ' + c.campus : ''), logo: label, unit: title, full: full, ref: 'GBMSF/' + String(c.shortName || k).toUpperCase() + (c.campus ? '-' + String(c.campus).toUpperCase().replace(/\s+/g, '-') : '') + '/',
        affil: uni, lines: [venue || place, line2(ct.phone || ct.whatsapp, ct.email)].filter(Boolean), socials: socialsOf(ct),
        web: host + (paths[k] ? paths[k].path.replace(/\/$/, '') : '/' + k),
        signer: 'Secretary, ' + (s.shortName || 'GBMSF') + ' ' + name, missing: [!vn && 'venue', !ct.email && 'email', !(ct.phone || ct.whatsapp) && 'phone'].filter(Boolean)
      });
    });
    var tag = s.tagline || 'Bringing many sons to glory';
    units[0].socials = socialsOf(s.social || {});
    units.forEach(function (u) { u.short = (s.shortName || 'GBMSF') + ' ' + (u.key === 'national' ? 'National' : u.title); });
    units.forEach(function (u) { u.footLeft = (s.motto || 'Jesus Army'); u.footVerse = ' · "' + tag + '" (Hebrews 2:10)'; u.footRight = 'A ministry of Grace Bible Mission · '; u.host = u.web || host; });
    return units;
  }

  /* Artwork: header strip, footer strip and watermark as PNG canvases */
  function draw(u) {
    return fontsReady().then(function () {
      var logoSvg = u.logo === 'national' ? B.horizontal('color') : B.chapterLockup(u.logo, 'color');
      var icon = function (k) { return svgImage(G.icons[k].replace('<svg ', '<svg width="96" height="96" ').replace(/currentColor/g, NAVY)); };
      return Promise.all([svgImage(logoSvg), svgImage(B.mark('navy')), svgImage(B.flame(RED))].concat((u.socials || []).map(function (x) { return icon(x.k); })));
    }).then(function (imgs) {
      var logo = imgs[0], mark = imgs[1], flame = imgs[2], icons = imgs.slice(3);
      // ---- header
      var top = 10.6, logoH = 16.4;
      var rows = [];
      if (u.full) rows.push({ t: u.full.toUpperCase(), f: '800 ' + 2.9 + 'mm', fam: DISPLAY, c: RED, size: 2.9, gap: 1.3, sp: 0.12 });
      rows.push({ t: u.unit.toUpperCase(), f: '800 3.2mm', fam: DISPLAY, c: NAVY, size: 3.2, gap: u.affil ? 1.5 : 1.6, sp: 0.19 });
      if (u.affil) rows.push({ t: u.affil, fam: BODY, w: 700, c: NAVY, size: 2.9, gap: 1.6 });
      var maxW = (PAGE_W - 2 * SIDE - logoH * ratio(logo) - 8) * PX, mctx = document.createElement('canvas').getContext('2d');
      mctx.font = '500 ' + (2.8 * PX).toFixed(1) + 'px ' + BODY;
      u.lines.forEach(function (l) {
        var parts = String(l).replace(/,\s+/g, ',\u0001').split(/\u0001|\s+·\s+/), cur = '';
        parts.forEach(function (w) { var t = cur ? cur + (/,$/.test(cur) ? ' ' : ' · ') + w : w; if (cur && mctx.measureText(t).width > maxW) { rows.push({ t: cur, fam: BODY, w: 500, c: GREY, size: 2.8, gap: 1.55 }); cur = w; } else cur = t; });
        if (cur) rows.push({ t: cur, fam: BODY, w: 500, c: GREY, size: 2.8, gap: 1.55 });
      });
      var blockH = 0; rows.forEach(function (r, i) { blockH += r.size * (i === rows.length - 1 ? 1.15 : r.gap); });
      var contentH = Math.max(logoH, blockH), ruleY = top + contentH + 4.8, H = ruleY + 2.2;
      var hc = canvas(PAGE_W, H), x = hc.getContext('2d');
      var lw = logoH * ratio(logo);
      x.drawImage(logo, SIDE * PX, (top + (contentH - logoH) / 2) * PX, lw * PX, logoH * PX);
      var y = top + (contentH - blockH) / 2;
      x.textBaseline = 'alphabetic';
      rows.forEach(function (r) {
        y += r.size * 0.9;
        x.fillStyle = r.c; x.font = (r.w || 800) + ' ' + (r.size * PX).toFixed(1) + 'px ' + r.fam;
        spaced(x, r.t, (PAGE_W - SIDE) * PX, y * PX, r.sp ? r.size * r.sp * 0.25 : 0, 'right');
        y += r.size * (r.gap - 0.9);
      });
      x.fillStyle = NAVY; x.fillRect(SIDE * PX, ruleY * PX, (PAGE_W - 2 * SIDE) * PX, 0.55 * PX);
      x.fillStyle = RED; roundRect(x, SIDE * PX, (ruleY - 0.55) * PX, 29 * PX, 1.6 * PX, 0.8 * PX);
      // ---- footer (sits on the bottom edge of the page)
      var soc = u.socials || [], SH = soc.length ? 5 : 0;
      var FH = 13.5 + SH, fc = canvas(PAGE_W, FH), f = fc.getContext('2d');
      f.fillStyle = '#e3e3f0'; f.fillRect(SIDE * PX, 1 * PX, (PAGE_W - 2 * SIDE) * PX, 0.3 * PX);
      var ty = 5.6 + SH, fs = 2.5;
      if (soc.length) { // one centred row: icon + handle for each account
        var ss = 2.45, ic = 2.7, gapIc = 0.9, gapItem = 5.5, sy = 5.3;
        f.font = '700 ' + (ss * PX).toFixed(1) + 'px ' + BODY; f.textBaseline = 'alphabetic'; f.textAlign = 'left';
        var widths = soc.map(function (x) { return ic + gapIc + f.measureText(x.t).width / PX; });
        var total = widths.reduce(function (a, b) { return a + b; }, 0) + gapItem * (soc.length - 1);
        var sx = (PAGE_W - total) / 2;
        soc.forEach(function (x, i) {
          f.drawImage(icons[i], sx * PX, (sy - ic * 0.82) * PX, ic * PX, ic * PX);
          f.fillStyle = NAVY; f.fillText(x.t, (sx + ic + gapIc) * PX, sy * PX);
          sx += widths[i] + gapItem;
        });
      }
      var fh = 3.4, fw = fh * ratio(flame); f.drawImage(flame, SIDE * PX, (ty - fh * 0.85) * PX, fw * PX, fh * PX);
      f.textBaseline = 'alphabetic'; f.textAlign = 'left';
      f.font = '800 ' + (fs * PX).toFixed(1) + 'px ' + BODY; f.fillStyle = NAVY;
      var fx = (SIDE + fw + 1.6) * PX; f.fillText(u.footLeft, fx, ty * PX); fx += f.measureText(u.footLeft).width;
      f.font = '500 ' + (fs * PX).toFixed(1) + 'px ' + BODY; f.fillStyle = SOFT; f.fillText(u.footVerse, fx, ty * PX);
      f.textAlign = 'right'; f.font = '800 ' + (fs * PX).toFixed(1) + 'px ' + BODY; f.fillStyle = NAVY;
      var rx = (PAGE_W - SIDE) * PX; f.fillText(u.host, rx, ty * PX); rx -= f.measureText(u.host).width;
      f.font = '500 ' + (fs * PX).toFixed(1) + 'px ' + BODY; f.fillStyle = SOFT; f.fillText(u.footRight, rx, ty * PX);
      f.fillStyle = NAVY; f.fillRect(0, (FH - 3.2) * PX, fc.width, 3.2 * PX);
      f.fillStyle = RED; f.fillRect(SIDE * PX, (FH - 3.2) * PX, 29 * PX, 3.2 * PX);
      // ---- watermark
      var WW = 95, WH = WW / ratio(mark), wc = canvas(WW, WH), w = wc.getContext('2d');
      w.globalAlpha = 0.045; w.drawImage(mark, 0, 0, wc.width, wc.height);
      // ---- pages 2+ (1.49.0): small mark and the brand rule that starts just after it
      var mc = canvas(CONT.markH * ratio(mark), CONT.markH), m = mc.getContext('2d');
      return svgImage(B.mark('color')).then(function (cm) {
        m.drawImage(cm, 0, 0, mc.width, mc.height);
        var rw = PAGE_W - 2 * SIDE - CONT.markH * ratio(cm) - CONT.gap, rc = canvas(rw, 0.5), r = rc.getContext('2d');
        r.fillStyle = NAVY; r.fillRect(0, 0, rc.width, rc.height);
        r.fillStyle = RED; r.fillRect(0, 0, 23 * PX, rc.height);
        return { header: hc, headerH: H, footer: fc, footerH: FH, wm: wc, wmW: WW, wmH: WH, mark: mc, markW: CONT.markH * ratio(cm), rule: rc, ruleW: rw };
      });
    });
  }
  function roundRect(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); x.fill(); }

  /* Small preview of the whole page */
  function preview(u, art) {
    var c = canvas(PAGE_W, PAGE_H), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(art.wm, (PAGE_W - art.wmW) / 2 * PX, (PAGE_H * 0.52 - art.wmH / 2) * PX);
    x.drawImage(art.header, 0, 0);
    x.drawImage(art.footer, 0, (PAGE_H - art.footerH) * PX);
    x.fillStyle = '#c9cadb';
    var y = art.headerH + 12;
    [0.35, 0, 0.45, 0.3, 0, 0.25, 0, 1, 1, 0.92, 1, 0.6, 0, 1, 1, 0.8, 0, 0.3].forEach(function (l) { if (l) x.fillRect(SIDE * PX, y * PX, (PAGE_W - 2 * SIDE) * l * PX, 1.6 * PX); y += 5.2; });
    var s = document.createElement('canvas'); s.width = 420; s.height = Math.round(420 * PAGE_H / PAGE_W);
    s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
    return s;
  }

  /* ---------- .docx ---------- */
  function pngBytes(cv) { var b64 = cv.toDataURL('image/png').split(',')[1], bin = atob(b64), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  var EMU = 36000, TW = 56.6929; // per mm
  var xe = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  function anchor(id, rid, name, xmm, ymm, wmm, hmm, rel) {
    return '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="' + (id * 1024) + '" behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1">' +
      '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' + Math.round(xmm * EMU) + '</wp:posOffset></wp:positionH>' +
      '<wp:positionV relativeFrom="page"><wp:posOffset>' + Math.round(ymm * EMU) + '</wp:posOffset></wp:positionV>' +
      '<wp:extent cx="' + Math.round(wmm * EMU) + '" cy="' + Math.round(hmm * EMU) + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>' +
      '<wp:docPr id="' + id + '" name="' + name + '"/><wp:cNvGraphicFramePr/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + id + '" name="' + name + '.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + Math.round(wmm * EMU) + '" cy="' + Math.round(hmm * EMU) + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>' +
      '</a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>';
  }
  var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
  var XMLH = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  function para(text, o) {
    o = o || {};
    var rpr = (o.b ? '<w:b/>' : '') + (o.u ? '<w:u w:val="single"/>' : '') + (o.caps ? '<w:caps/>' : '');
    var ppr = (o.tab ? '<w:tabs><w:tab w:val="right" w:pos="' + o.tab + '"/></w:tabs>' : '') + (o.after != null ? '<w:spacing w:after="' + o.after + '"/>' : '');
    var runs = String(text).split('\t').map(function (t, i) { return (i ? '<w:r><w:tab/></w:r>' : '') + (t ? '<w:r>' + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + xe(t) + '</w:t></w:r>' : ''); }).join('');
    return '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + runs + '</w:p>';
  }
  /* A demo handwritten signature, drawn in ink blue */
  function demoSignature() {
    var c = canvas(48, 16), x = c.getContext('2d'), k = c.width / 480;
    x.strokeStyle = '#1d2f7a'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 5.5 * k;
    x.beginPath();
    x.moveTo(30 * k, 110 * k); x.bezierCurveTo(60 * k, 20 * k, 110 * k, 10 * k, 95 * k, 70 * k); x.bezierCurveTo(85 * k, 115 * k, 40 * k, 140 * k, 70 * k, 100 * k);
    x.bezierCurveTo(100 * k, 60 * k, 130 * k, 60 * k, 135 * k, 95 * k); x.bezierCurveTo(140 * k, 125 * k, 160 * k, 70 * k, 175 * k, 80 * k);
    x.bezierCurveTo(190 * k, 90 * k, 185 * k, 120 * k, 205 * k, 95 * k); x.bezierCurveTo(225 * k, 65 * k, 235 * k, 40 * k, 240 * k, 60 * k);
    x.bezierCurveTo(245 * k, 90 * k, 230 * k, 125 * k, 255 * k, 105 * k); x.bezierCurveTo(280 * k, 85 * k, 295 * k, 70 * k, 300 * k, 90 * k);
    x.bezierCurveTo(305 * k, 110 * k, 330 * k, 100 * k, 345 * k, 85 * k); x.bezierCurveTo(365 * k, 65 * k, 380 * k, 95 * k, 400 * k, 88 * k);
    x.stroke();
    x.lineWidth = 4 * k; x.beginPath(); x.moveTo(60 * k, 135 * k); x.bezierCurveTo(180 * k, 118 * k, 320 * k, 120 * k, 440 * k, 108 * k); x.stroke();
    return c;
  }
  function inlinePic(rid, name, wmm, hmm) {
    var cx = Math.round(wmm * EMU), cy = Math.round(hmm * EMU);
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="9" name="' + name + '"/><wp:cNvGraphicFramePr/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="9" name="' + name + '.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  function sampleBody(u, textW) {
    var d = new Date(), M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var date = d.getDate() + ' ' + M[d.getMonth()] + ' ' + d.getFullYear(), yy = String(d.getFullYear()).slice(2);
    var nat = u.key === 'national';
    var to = nat ? ['The President,', 'GBMSF LAUTECH,', 'Ladoke Akintola University of Technology,', 'Ogbomoso, Oyo State.'] : ['The Dean of Students,', 'Student Affairs Division,', (u.affil || 'The University') + '.'];
    var subject = nat ? 'INVITATION TO THE ANNUAL STUDENTS\u2019 CONVENTION' : 'REQUEST FOR THE USE OF A LECTURE THEATRE FOR OUR END-OF-SEMESTER PROGRAMME';
    var paras = nat ? [
      'Warm greetings in the name of our Lord Jesus Christ.',
      'We are pleased to invite your chapter to the Annual Students\u2019 Convention of Grace Bible Mission Students\u2019 Fellowship, holding from Friday to Sunday at the national secretariat. The theme for this year is \u201cAblaze for Jesus\u201d (Romans 12:11).',
      'Kindly confirm the number of members attending from your chapter by registering on gbmsf.org/events, and ensure that every delegate comes with a Bible and a notebook.',
      'We look forward to receiving you. Thank you, and God bless you.'
    ] : [
      'Warm greetings from Grace Bible Mission Students\u2019 Fellowship (GBMSF), a registered Christian fellowship on campus.',
      'We write to request the use of a lecture theatre for our end-of-semester thanksgiving and prayer programme, scheduled for Saturday from 4:00 pm to 7:00 pm. About 120 students are expected.',
      'We undertake to keep the venue clean and orderly, and to vacate it at the stated time. Our contact details are on this letterhead.',
      'Thank you for your continued support of student fellowships on campus.'
    ];
    return [
      para('Our ref: ' + u.ref + '014/' + yy + '\tDate: ' + date, { tab: Math.round(textW * TW), after: 240 }),
      to.map(function (l, i) { return para(l, { after: i === to.length - 1 ? 240 : 0 }); }).join(''),
      para('Dear Sir/Ma,', { after: 240 }),
      para(subject, { b: true, u: true, after: 240 }),
      paras.map(function (t) { return para(t); }).join(''),
      para('Yours in His service,', { after: 60 }),
      '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>' + inlinePic('rIdSig', 'Signature', 40, 13.3) + '</w:p>',
      para('Tolu Adebayo (sample name)', { b: true, after: 0 }), para(u.signer)
    ].join('');
  }
  /* Word styles (1.49.0): Arial brand set, real built-in style ids so the Navigation pane and style gallery work */
  function rpr(size, color, bold) { return (bold ? '<w:b/>' : '') + '<w:color w:val="' + color + '"/><w:sz w:val="' + size + '"/><w:szCs w:val="' + size + '"/>'; }
  var C_NAVY = '1B1464', C_RED = 'F60700', C_BLUE = '024AA4', C_GREY = '5A5F73', C_SOFT = '8A8FA3';
  function stylesXml() {
    var ps = function (id, name, ppr, rp, next) {
      return '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/>' + (next ? '<w:next w:val="' + next + '"/>' : '') + '<w:qFormat/><w:pPr>' + (ppr || '') + '</w:pPr><w:rPr>' + (rp || '') + '</w:rPr></w:style>';
    };
    var tight = '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>';
    return XMLH + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:color w:val="222222"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      ps('Title', 'Title', '<w:spacing w:before="0" w:after="60" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="0"/>', rpr(44, C_NAVY, true), 'Subtitle') +
      ps('Subtitle', 'Subtitle', '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="8" w:color="' + C_RED + '"/></w:pBdr><w:spacing w:after="320"/>', rpr(22, C_GREY), 'Normal') +
      ps('Heading1', 'heading 1', '<w:keepNext/><w:keepLines/><w:spacing w:before="360" w:after="120" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="0"/>', rpr(28, C_NAVY, true), 'Normal') +
      ps('Heading2', 'heading 2', '<w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="80" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="1"/>', rpr(24, C_NAVY, true), 'Normal') +
      ps('Heading3', 'heading 3', '<w:keepNext/><w:keepLines/><w:spacing w:before="200" w:after="60" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="2"/>', rpr(22, C_BLUE, true), 'Normal') +
      ps('Quote', 'Quote', '<w:pBdr><w:left w:val="single" w:sz="24" w:space="10" w:color="' + C_RED + '"/></w:pBdr><w:spacing w:before="120" w:after="200"/><w:ind w:left="284" w:right="567"/>', '<w:i/><w:color w:val="' + C_NAVY + '"/>') +
      ps('ListBullet', 'List Bullet', '<w:numPr><w:numId w:val="1"/></w:numPr><w:spacing w:after="80"/><w:ind w:left="397" w:hanging="284"/><w:contextualSpacing/>') +
      ps('ListNumber', 'List Number', '<w:numPr><w:numId w:val="2"/></w:numPr><w:spacing w:after="80"/><w:ind w:left="397" w:hanging="340"/><w:contextualSpacing/>') +
      ps('Caption', 'caption', '<w:keepNext/><w:spacing w:before="200" w:after="80"/>', rpr(16, C_GREY) + '<w:i/>') +
      ps('Subject', 'Letter Subject', '<w:spacing w:after="240"/>', '<w:b/><w:caps/><w:color w:val="' + C_NAVY + '"/>') +
      ps('TableText', 'Table Text', '<w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/>', '<w:sz w:val="20"/><w:szCs w:val="20"/>') +
      ps('Header', 'header', tight) + ps('Footer', 'footer', tight) +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
      '<w:style w:type="table" w:styleId="GBMSFTable"><w:name w:val="GBMSF Table"/><w:basedOn w:val="TableNormal"/><w:qFormat/><w:pPr><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>' +
      '<w:tblPr><w:tblStyleRowBandSize w:val="1"/><w:tblBorders><w:bottom w:val="single" w:sz="8" w:space="0" w:color="' + C_NAVY + '"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="D5D7E3"/></w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="113" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="113" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      '<w:tblStylePr w:type="firstRow"><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="' + C_NAVY + '"/></w:tcPr></w:tblStylePr><w:tblStylePr w:type="band2Horz"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F3F4F9"/></w:tcPr></w:tblStylePr></w:style></w:styles>';
  }
  function numberingXml() {
    return XMLH + '<w:numbering ' + NS + '>' +
      '<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="■"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="397" w:hanging="284"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:color w:val="' + C_RED + '"/><w:sz w:val="14"/></w:rPr></w:lvl>' +
      '<w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="–"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="794" w:hanging="284"/></w:pPr><w:rPr><w:color w:val="' + C_NAVY + '"/></w:rPr></w:lvl></w:abstractNum>' +
      '<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="397" w:hanging="340"/></w:pPr><w:rPr><w:b/><w:color w:val="' + C_NAVY + '"/></w:rPr></w:lvl>' +
      '<w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2)"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="794" w:hanging="340"/></w:pPr></w:lvl></w:abstractNum>' +
      '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>' +
      '<w:num w:numId="3"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num></w:numbering>';
  }
  /* Paragraph helpers for styled content */
  function sp(style, text, rp) { return '<w:p><w:pPr><w:pStyle w:val="' + style + '"/></w:pPr><w:r>' + (rp ? '<w:rPr>' + rp + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + xe(text) + '</w:t></w:r></w:p>'; }
  function table(rows, widths) {
    var tw = function (mm) { return Math.round(mm * TW); };
    return '<w:tbl><w:tblPr><w:tblStyle w:val="GBMSFTable"/><w:tblW w:w="' + tw(widths.reduce(function (a, b) { return a + b; }, 0)) + '" w:type="dxa"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>' +
      widths.map(function (w) { return '<w:gridCol w:w="' + tw(w) + '"/>'; }).join('') + '</w:tblGrid>' +
      rows.map(function (r, i) {
        return '<w:tr><w:trPr>' + (i ? '' : '<w:tblHeader/>') + '<w:cantSplit/></w:trPr>' + r.map(function (c, k) { return '<w:tc><w:tcPr><w:tcW w:w="' + tw(widths[k]) + '" w:type="dxa"/></w:tcPr>' + sp('TableText', c) + '</w:tc>'; }).join('') + '</w:tr>';
      }).join('') + '</w:tbl>';
  }
  /* Filled sample: an attachment after the letter shows the styles and the page 2+ header */
  function sampleAttachment(u, textW) {
    var nat = u.key === 'national';
    return [
      '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
      sp('Title', nat ? 'Convention programme' : 'Programme outline'),
      sp('Subtitle', u.short + '  ·  Attachment'),
      sp('Heading1', '1. Purpose'),
      para(nat ? 'This outline gives chapters the plan for the convention weekend, so delegates can prepare and travel on time.' : 'This outline gives the plan for the programme, so the venue can be prepared and the time kept.'),
      sp('Heading1', '2. Order of programme'),
      sp('Caption', 'Table 1. Order of programme (sample).'),
      table([['Time', 'Item', 'Led by'], ['4:00 pm', 'Arrival and praise', 'Music unit'], ['4:30 pm', 'Opening prayer', 'Prayer unit'], ['4:45 pm', 'Word', 'Guest minister'], ['6:15 pm', 'Thanksgiving and offering', 'Ushering unit'], ['6:45 pm', 'Closing prayer and grace', 'President']], [30, textW - 30 - 55, 55]),
      sp('Heading1', '3. What we need'),
      sp('Heading2', '3.1 Venue'),
      sp('ListBullet', 'Seats for about 120 people.'), sp('ListBullet', 'Power for the sound system.'), sp('ListBullet', 'Access from 3:00 pm for set-up.'),
      sp('Heading2', '3.2 Team'),
      sp('Heading3', 'Before the day'),
      sp('ListNumber', 'Confirm the venue in writing.'), sp('ListNumber', 'Brief the units on their duties.'), sp('ListNumber', 'Share the flyer on all our pages.'),
      sp('Heading1', '4. Duties on the day'),
      para(nat ? 'Each chapter sends its President and one other executive to the planning meeting. The duties below apply to every chapter team.' : 'Every unit has one clear job. Unit heads brief their members on the Sunday before the programme.'),
      sp('Caption', 'Table 2. Units and duties (sample).'),
      table([['Unit', 'Duty', 'Time'], ['Ushering', 'Welcome guests, seat them and keep the aisles clear', '3:30 pm'], ['Music', 'Sound check, praise and worship', '3:00 pm'], ['Prayer', 'Prayer before and during the programme', '3:15 pm'], ['Follow-up', 'Collect first-timers\u2019 details and send a welcome message', 'All through'], ['Media', 'Photos, short videos and posts on our pages', 'All through'], ['Welfare', 'Water and light refreshment for ministers', '6:30 pm']], [32, textW - 32 - 35, 35]),
      sp('Heading1', '5. After the programme'),
      sp('Heading2', '5.1 Follow-up'),
      para('Every first-timer gets a call or message within two days. Those who want to grow are invited to the next Foundational Believers\u2019 Class.'),
      sp('ListBullet', 'Send a thank-you message to the guest minister.'), sp('ListBullet', 'Share photos and a short report on our pages.'), sp('ListBullet', 'Return borrowed items and leave the venue clean.'),
      sp('Heading2', '5.2 Report'),
      para('The Secretary writes a one-page report within a week, covering attendance, decisions made, testimonies and lessons for next time.'),
      sp('Heading3', 'What the report covers'),
      ['Attendance, first-timers and decisions for Christ.', 'What went well.', 'What to do better next time.'].map(function (t) { return '<w:p><w:pPr><w:pStyle w:val="ListNumber"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="3"/></w:numPr></w:pPr>' + run(t) + '</w:p>'; }).join(''),
      sp('Heading1', '6. Contacts'),
      para('For any question about this programme, contact the Secretary on the details printed on page 1 of this letter.'),
      sp('Quote', '“For it became him, for whom are all things, and by whom are all things, in bringing many sons unto glory, to make the captain of their salvation perfect through sufferings.” Hebrews 2:10')
    ].join('');
  }
  /* Header and footer for pages 2 onwards (1.49.0): mark on the left, the brand rule starting right after it,
     the name and "Page X of Y" sitting on the rule; thin footer with the web address and motto */
  function field(instr, rp) {
    var r = function (x) { return '<w:r><w:rPr>' + rp + '</w:rPr>' + x + '</w:r>'; };
    return r('<w:fldChar w:fldCharType="begin"/>') + r('<w:instrText xml:space="preserve"> ' + instr + ' </w:instrText>') + r('<w:fldChar w:fldCharType="separate"/>') + r('<w:t>1</w:t>') + r('<w:fldChar w:fldCharType="end"/>');
  }
  function run(t, rp) { return '<w:r>' + (rp ? '<w:rPr>' + rp + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + xe(t) + '</w:t></w:r>'; }
  function contHeader(u, art, textW) {
    var mh = CONT.markH, mw = art.markW, indent = Math.round((mw + CONT.gap) * TW), tiny = '<w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>';
    var g = rpr(16, C_GREY), pageInfo = run('Page ', g) + field('PAGE', rpr(16, C_GREY, true)) + run(' of ', g) + field('NUMPAGES', g);
    var mark = '<w:r>' + tiny + '<w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="4096" behindDoc="0" locked="1" layoutInCell="1" allowOverlap="1">' +
      '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>' + Math.round(-(mh - 0.5) * EMU) + '</wp:posOffset></wp:positionV>' +
      '<wp:extent cx="' + Math.round(mw * EMU) + '" cy="' + Math.round(mh * EMU) + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="5" name="Mark"/><wp:cNvGraphicFramePr/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="5" name="Mark.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="rIdMk"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + Math.round(mw * EMU) + '" cy="' + Math.round(mh * EMU) + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>';
    var rule = inlinePic('rIdRl', 'Rule', art.ruleW, 0.5).replace('<w:r><w:drawing>', '<w:r>' + tiny + '<w:drawing>').replace(/id="9"/g, 'id="6"');
    return '<w:p><w:pPr><w:pStyle w:val="Header"/><w:spacing w:after="0" w:line="' + Math.round(2.5 * TW) + '" w:lineRule="exact"/></w:pPr></w:p>' +
      '<w:p><w:pPr><w:pStyle w:val="Header"/><w:tabs><w:tab w:val="right" w:pos="' + Math.round(textW * TW) + '"/></w:tabs><w:spacing w:after="40"/><w:ind w:left="' + indent + '"/></w:pPr>' + run(u.short, rpr(17, C_NAVY, true)) + '<w:r><w:tab/></w:r>' + pageInfo + '</w:p>' +
      '<w:p><w:pPr><w:pStyle w:val="Header"/><w:ind w:left="' + indent + '"/>' + tiny + '</w:pPr>' + mark + rule + '</w:p>';
  }
  function contFooter(u, textW) {
    return '<w:p><w:pPr><w:pStyle w:val="Footer"/><w:tabs><w:tab w:val="right" w:pos="' + Math.round(textW * TW) + '"/></w:tabs><w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="D5D7E3"/></w:pBdr></w:pPr>' +
      run(u.host, rpr(15, C_NAVY, true)) + '<w:r><w:tab/></w:r>' + run(u.footLeft, rpr(15, C_SOFT)) + '</w:p>';
  }
  function docx(u, art, opts) {
    opts = opts || {};
    var topMm = art.headerH + 8, botMm = art.footerH + 9, textW = PAGE_W - 2 * SIDE;
    var body = opts.sample ? sampleBody(u, textW) + sampleAttachment(u, textW) : [
      para('Our ref: ' + u.ref + '______\tDate: ____________', { tab: Math.round(textW * TW), after: 240 }),
      para('[Recipient’s title]', { after: 0 }), para('[Office / Organisation]', { after: 0 }), para('[Address]', { after: 240 }),
      para('Dear Sir/Ma,', { after: 240 }),
      para('[SUBJECT OF THE LETTER]', { b: true, u: true, after: 240 }),
      para('[Type your letter here. Page 1 carries the full letterhead; later pages get a slim header with the page number. For a report or attachment, use the styles Title, Heading 1, 2 and 3, List Bullet, List Number and Quote.]'),
      para(''),
      para('Yours in His service,', { after: 720 }),
      para('[Full name]', { b: true, after: 0 }), para(u.signer)
    ].join('');
    /* One section, different first page: page 1 = full letterhead (its header holds a spacer as tall as the artwork,
       so the text starts below it); pages 2+ = slim header, smaller top margin */
    var sect = '<w:sectPr><w:headerReference w:type="default" r:id="rIdH2"/><w:footerReference w:type="default" r:id="rIdF2"/><w:headerReference w:type="first" r:id="rIdH"/><w:footerReference w:type="first" r:id="rIdF"/>' +
      '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="' + Math.round(CONT.top * TW) + '" w:right="' + Math.round(SIDE * TW) + '" w:bottom="' + Math.round(botMm * TW) + '" w:left="' + Math.round(SIDE * TW) + '" w:header="' + Math.round(CONT.head * TW) + '" w:footer="' + Math.round(CONT.foot * TW) + '" w:gutter="0"/><w:titlePg/></w:sectPr>';
    var REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    var rels = function (list) { return XMLH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(function (x) { return '<Relationship Id="' + x[0] + '" Type="' + REL + x[1] + '" Target="' + x[2] + '"/>'; }).join('') + '</Relationships>'; };
    var CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
    var files = {};
    files['[Content_Types].xml'] = XMLH + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/word/document.xml" ContentType="' + CT + 'document.main+xml"/><Override PartName="/word/styles.xml" ContentType="' + CT + 'styles+xml"/><Override PartName="/word/numbering.xml" ContentType="' + CT + 'numbering+xml"/><Override PartName="/word/settings.xml" ContentType="' + CT + 'settings+xml"/>' +
      ['header1', 'header2'].map(function (n) { return '<Override PartName="/word/' + n + '.xml" ContentType="' + CT + 'header+xml"/>'; }).join('') +
      ['footer1', 'footer2'].map(function (n) { return '<Override PartName="/word/' + n + '.xml" ContentType="' + CT + 'footer+xml"/>'; }).join('') +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    files['_rels/.rels'] = XMLH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    files['docProps/core.xml'] = XMLH + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + xe('GBMSF letterhead: ' + u.title) + '</dc:title><dc:creator>GBMSF Console</dc:creator></cp:coreProperties>';
    files['word/_rels/document.xml.rels'] = rels([['rIdS', 'styles', 'styles.xml'], ['rIdN', 'numbering', 'numbering.xml'], ['rIdT', 'settings', 'settings.xml'], ['rIdH', 'header', 'header1.xml'], ['rIdF', 'footer', 'footer1.xml'], ['rIdH2', 'header', 'header2.xml'], ['rIdF2', 'footer', 'footer2.xml']].concat(opts.sample ? [['rIdSig', 'image', 'media/signature.png']] : []));
    files['word/styles.xml'] = stylesXml();
    files['word/numbering.xml'] = numberingXml();
    files['word/settings.xml'] = XMLH + '<w:settings ' + NS + '><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
    files['word/document.xml'] = XMLH + '<w:document ' + NS + '><w:body>' + body + sect + '</w:body></w:document>';
    files['word/header1.xml'] = XMLH + '<w:hdr ' + NS + '><w:p><w:pPr><w:pStyle w:val="Header"/><w:spacing w:after="0" w:line="' + Math.round((topMm - CONT.head) * TW) + '" w:lineRule="exact"/></w:pPr>' +
      anchor(1, 'rIdWm', 'Watermark', (PAGE_W - art.wmW) / 2, PAGE_H * 0.52 - art.wmH / 2, art.wmW, art.wmH) +
      anchor(2, 'rIdHd', 'Letterhead', 0, 0, PAGE_W, art.headerH) + '</w:p></w:hdr>';
    files['word/_rels/header1.xml.rels'] = rels([['rIdHd', 'image', 'media/header.png'], ['rIdWm', 'image', 'media/watermark.png']]);
    files['word/footer1.xml'] = XMLH + '<w:ftr ' + NS + '><w:p><w:pPr><w:pStyle w:val="Footer"/><w:spacing w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>' + anchor(3, 'rIdFt', 'Footer', 0, PAGE_H - art.footerH, PAGE_W, art.footerH) + '</w:p></w:ftr>';
    files['word/_rels/footer1.xml.rels'] = rels([['rIdFt', 'image', 'media/footer.png']]);
    files['word/header2.xml'] = XMLH + '<w:hdr ' + NS + '>' + contHeader(u, art, textW) + '</w:hdr>';
    files['word/_rels/header2.xml.rels'] = rels([['rIdMk', 'image', 'media/mark.png'], ['rIdRl', 'image', 'media/rule.png']]);
    files['word/footer2.xml'] = XMLH + '<w:ftr ' + NS + '>' + contFooter(u, textW) + '</w:ftr>';
    files['word/media/header.png'] = pngBytes(art.header);
    files['word/media/footer.png'] = pngBytes(art.footer);
    files['word/media/watermark.png'] = pngBytes(art.wm);
    files['word/media/mark.png'] = pngBytes(art.mark);
    files['word/media/rule.png'] = pngBytes(art.rule);
    if (opts.sample) files['word/media/signature.png'] = pngBytes(demoSignature());
    return new Blob([zip(files)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  /* ---------- minimal ZIP (stored, no compression) ---------- */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(a) { var c = 0xFFFFFFFF; for (var i = 0; i < a.length; i++) c = CRC[(c ^ a[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    Object.keys(files).forEach(function (name) {
      var data = typeof files[name] === 'string' ? enc.encode(files[name]) : files[name], nm = enc.encode(name), crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + data.length;
    });
    var csize = central.reduce(function (s, p) { return s + p.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, Object.keys(files).length, true); e.setUint16(10, Object.keys(files).length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]));
  }

  /* Printable blank letterhead (Save as PDF from the print dialog) */
  function printBlank(u, art) {
    var w = window.open('', '_blank'); if (!w) return false;
    w.document.write('<!doctype html><title>GBMSF letterhead: ' + xe(u.title) + '</title><style>@page{size:A4;margin:0}html,body{margin:0}.p{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always}.p:last-of-type{page-break-after:auto}.p img{position:absolute;left:0}</style>' +
      '<div class="p"><img src="' + art.wm.toDataURL() + '" style="left:' + ((PAGE_W - art.wmW) / 2) + 'mm;top:' + (PAGE_H * 0.52 - art.wmH / 2) + 'mm;width:' + art.wmW + 'mm">' +
      '<img src="' + art.header.toDataURL() + '" style="top:0;width:210mm"><img src="' + art.footer.toDataURL() + '" style="bottom:0;width:210mm"></div>' +
      /* page 2: blank continuation sheet (1.49.0) */
      '<div class="p" style="font-family:Arial,sans-serif"><img src="' + art.mark.toDataURL() + '" style="left:' + SIDE + 'mm;top:' + (CONT.head + 7.7 - CONT.markH) + 'mm;height:' + CONT.markH + 'mm">' +
      '<img src="' + art.rule.toDataURL() + '" style="left:' + (SIDE + art.markW + CONT.gap) + 'mm;top:' + (CONT.head + 7.2) + 'mm;width:' + art.ruleW + 'mm;height:0.5mm">' +
      '<div style="position:absolute;left:' + (SIDE + art.markW + CONT.gap) + 'mm;bottom:' + (PAGE_H - CONT.head - 6.4) + 'mm;font:bold 8.5pt Arial,sans-serif;color:' + NAVY + '">' + xe(u.short) + '</div>' +
      '<div style="position:absolute;left:' + SIDE + 'mm;right:' + SIDE + 'mm;bottom:' + CONT.foot + 'mm;border-top:0.5pt solid #D5D7E3;padding-top:2mm;font:7.5pt Arial,sans-serif;display:flex;justify-content:space-between"><b style="color:' + NAVY + '">' + xe(u.host) + '</b><span style="color:#8A8FA3">' + xe(u.footLeft) + '</span></div></div>' +
      '<script>window.onload=function(){setTimeout(function(){print()},300)}<\/script>');
    w.document.close(); return true;
  }

  window.GBMSF_LETTERHEAD = { unitsFrom: unitsFrom, draw: draw, preview: preview, docx: docx, printBlank: printBlank, zip: zip };
})();
