/* Letterhead generator: draws the GBMSF letterhead from the site's details and packs it into a Word (.docx) file.
   No libraries: canvas for the artwork, a tiny "store" ZIP writer for the .docx. */
(function () {
  var G = window.GBMSF, B = G.brand;
  var NAVY = '#1B1464', RED = '#F60700', GREY = '#4a4a6a', SOFT = '#5b5f86';
  var DPI = 300, PX = DPI / 25.4;            // canvas pixels per mm
  var PAGE_W = 210, PAGE_H = 297, SIDE = 15.9; // mm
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
    Object.keys(data.chapters || {}).sort().forEach(function (k) {
      var c = data.chapters[k] || {}, ct = c.contact || {}, label = (c.label || (c.shortName + (c.type === 'cell' ? ' CELL' : ' CHAPTER'))).toUpperCase();
      var title = label.replace(/\b([A-Z])([A-Z]+)\b/g, function (m, a, b) { return /^(CHAPTER|CELL|FELLOWSHIP)$/.test(m) ? a + b.toLowerCase() : m; });
      var place = [c.city, c.state].filter(Boolean).join(', ');
      units.push({
        key: k, title: c.shortName || k, logo: label, unit: title, full: full, ref: 'GBMSF/' + String(c.shortName || k).toUpperCase() + '/',
        lines: [c.name, place, line2(ct.phone, ct.email), host + '/' + k].filter(Boolean),
        signer: 'Secretary, ' + (s.shortName || 'GBMSF') + ' ' + title, missing: [!ct.email && 'email', !ct.phone && 'phone'].filter(Boolean)
      });
    });
    var tag = s.tagline || 'Bringing many sons to glory';
    units.forEach(function (u) { u.footLeft = (s.motto || 'Jesus Army'); u.footVerse = ' · "' + tag + '" (Hebrews 2:10)'; u.footRight = 'A ministry of Grace Bible Mission · '; u.host = host; });
    return units;
  }

  /* Artwork: header strip, footer strip and watermark as PNG canvases */
  function draw(u) {
    return fontsReady().then(function () {
      var logoSvg = u.logo === 'national' ? B.horizontal('color') : B.chapterLockup(u.logo, 'color');
      return Promise.all([svgImage(logoSvg), svgImage(B.mark('navy')), svgImage(B.flame(RED))]);
    }).then(function (imgs) {
      var logo = imgs[0], mark = imgs[1], flame = imgs[2];
      // ---- header
      var top = 10.6, logoH = 16.4;
      var rows = [];
      if (u.full) rows.push({ t: u.full.toUpperCase(), f: '800 ' + 2.9 + 'mm', fam: DISPLAY, c: RED, size: 2.9, gap: 1.3, sp: 0.12 });
      rows.push({ t: u.unit.toUpperCase(), f: '800 3.2mm', fam: DISPLAY, c: NAVY, size: 3.2, gap: 1.6, sp: 0.19 });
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
      var FH = 13.5, fc = canvas(PAGE_W, FH), f = fc.getContext('2d');
      f.fillStyle = '#e3e3f0'; f.fillRect(SIDE * PX, 1 * PX, (PAGE_W - 2 * SIDE) * PX, 0.3 * PX);
      var ty = 5.6, fs = 2.5;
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
      return { header: hc, headerH: H, footer: fc, footerH: FH, wm: wc, wmW: WW, wmH: WH };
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
  function docx(u, art) {
    var topMm = art.headerH + 8, botMm = art.footerH + 9, textW = PAGE_W - 2 * SIDE;
    var body = [
      para('Our ref: ' + u.ref + '______\tDate: ____________', { tab: Math.round(textW * TW), after: 240 }),
      para('[Recipient’s title]', { after: 0 }), para('[Office / Organisation]', { after: 0 }), para('[Address]', { after: 240 }),
      para('Dear Sir/Ma,', { after: 240 }),
      para('[SUBJECT OF THE LETTER]', { b: true, u: true, after: 240 }),
      para('[Type your letter here. The letterhead, watermark and footer repeat on every page.]'),
      para(''),
      para('Yours in His service,', { after: 720 }),
      para('[Full name]', { b: true, after: 0 }), para(u.signer)
    ].join('');
    var sect = '<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/>' +
      '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="' + Math.round(topMm * TW) + '" w:right="' + Math.round(SIDE * TW) + '" w:bottom="' + Math.round(botMm * TW) + '" w:left="' + Math.round(SIDE * TW) + '" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
    var files = {};
    files['[Content_Types].xml'] = XMLH + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
      '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    files['_rels/.rels'] = XMLH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    files['docProps/core.xml'] = XMLH + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + xe('GBMSF letterhead: ' + u.title) + '</dc:title><dc:creator>GBMSF Console</dc:creator></cp:coreProperties>';
    files['word/_rels/document.xml.rels'] = XMLH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdT" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>';
    files['word/styles.xml'] = XMLH + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:color w:val="222222"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr></w:style></w:styles>';
    files['word/settings.xml'] = XMLH + '<w:settings ' + NS + '><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
    files['word/document.xml'] = XMLH + '<w:document ' + NS + '><w:body>' + body + sect + '</w:body></w:document>';
    files['word/header1.xml'] = XMLH + '<w:hdr ' + NS + '><w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr>' +
      anchor(1, 'rIdWm', 'Watermark', (PAGE_W - art.wmW) / 2, PAGE_H * 0.52 - art.wmH / 2, art.wmW, art.wmH) +
      anchor(2, 'rIdHd', 'Letterhead', 0, 0, PAGE_W, art.headerH) + '</w:p></w:hdr>';
    files['word/_rels/header1.xml.rels'] = XMLH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdHd" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/header.png"/><Relationship Id="rIdWm" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/watermark.png"/></Relationships>';
    files['word/footer1.xml'] = XMLH + '<w:ftr ' + NS + '><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>' + anchor(3, 'rIdFt', 'Footer', 0, PAGE_H - art.footerH, PAGE_W, art.footerH) + '</w:p></w:ftr>';
    files['word/_rels/footer1.xml.rels'] = XMLH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdFt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/footer.png"/></Relationships>';
    files['word/media/header.png'] = pngBytes(art.header);
    files['word/media/footer.png'] = pngBytes(art.footer);
    files['word/media/watermark.png'] = pngBytes(art.wm);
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
    w.document.write('<!doctype html><title>GBMSF letterhead: ' + xe(u.title) + '</title><style>@page{size:A4;margin:0}html,body{margin:0}.p{position:relative;width:210mm;height:297mm;overflow:hidden}.p img{position:absolute;left:0}</style>' +
      '<div class="p"><img src="' + art.wm.toDataURL() + '" style="left:' + ((PAGE_W - art.wmW) / 2) + 'mm;top:' + (PAGE_H * 0.52 - art.wmH / 2) + 'mm;width:' + art.wmW + 'mm">' +
      '<img src="' + art.header.toDataURL() + '" style="top:0;width:210mm"><img src="' + art.footer.toDataURL() + '" style="bottom:0;width:210mm"></div>' +
      '<script>window.onload=function(){setTimeout(function(){print()},300)}<\/script>');
    w.document.close(); return true;
  }

  window.GBMSF_LETTERHEAD = { unitsFrom: unitsFrom, draw: draw, preview: preview, docx: docx, printBlank: printBlank, zip: zip };
})();
