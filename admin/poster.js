/* Scan & Discover posters: draws each poster as an SVG (vector, print quality) with its own QR code,
   then makes PNGs (300 dpi), a print/PDF window and ZIP files. Same approach as the letterheads: no libraries. */
(function () {
  var G = window.GBMSF;
  var SIZES = { A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594] };
  var FONT = "'Outfit Variable', Outfit, Arial, sans-serif";
  var xe = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var fontData = null;
  /* The Outfit font, embedded in every SVG so it looks the same on any computer and in the PNGs. */
  function loadFont() {
    if (fontData !== null) return Promise.resolve(fontData);
    var link = document.querySelector('link[href*="tokens.css"]');
    var url = link ? link.href.replace(/css\/tokens\.css.*$/, 'fonts/outfit-latin-wght-normal.woff2') : '';
    var p = url ? fetch(url).then(function (r) { if (!r.ok) throw new Error(); return r.blob(); }).then(toDataUrl) : Promise.reject();
    return p.then(function (d) { fontData = d; return d; }, function () { fontData = ''; return ''; })
      .then(function (d) { return document.fonts && document.fonts.load ? document.fonts.load('800 40px "Outfit Variable"').then(function () { return d; }, function () { return d; }) : d; });
  }
  function toDataUrl(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  function imageData(url) { if (!url) return Promise.resolve(''); if (/^data:/.test(url)) return Promise.resolve(url); return fetch(url).then(function (r) { if (!r.ok) throw new Error(); return r.blob(); }).then(toDataUrl).catch(function () { return ''; }); }

  /* word wrap with real text widths */
  var mctx = document.createElement('canvas').getContext('2d');
  function wrap(text, size, weight, maxW) {
    mctx.font = weight + ' ' + size + 'px ' + FONT;
    var url = !/\s/.test(String(text).trim()) && String(text).indexOf('/') > -1, sep = url ? '' : ' ';
    var words = url ? String(text).split(/(?<=\/)/) : String(text).split(/\s+/).filter(Boolean), lines = [], cur = '';
    words.forEach(function (w) { var t = cur ? cur + sep + w : w; if (mctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur);
    return { lines: lines, wide: Math.max.apply(null, lines.map(function (l) { return mctx.measureText(l).width; }).concat([0])) };
  }
  /* biggest size where the text fits the box */
  function fit(text, weight, maxW, maxH, lh, maxSize) {
    for (var s = maxSize; s > 8; s -= 1) { var w = wrap(text, s, weight, maxW); if (w.wide <= maxW && w.lines.length * s * lh <= maxH) return { size: s, lines: w.lines }; }
    return { size: 8, lines: wrap(text, 8, weight, maxW).lines };
  }
  function textBlock(lines, x, y, size, lh, fill, weight, anchor) {
    return '<text x="' + x + '" y="' + y + '" fill="' + fill + '" font-family="' + xe(FONT) + '" font-weight="' + weight + '" font-size="' + size + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + ' letter-spacing="' + (weight >= 800 ? -size * 0.02 : 0) + '">' +
      lines.map(function (l, i) { return '<tspan x="' + x + '" dy="' + (i ? size * lh : 0) + '">' + xe(l) + '</tspan>'; }).join('') + '</text>';
  }
  function qrPath(q, x, y, mod) {
    var d = '';
    for (var r = 0; r < q.size; r++) for (var c = 0; c < q.size; c++) if (q.get(c, r)) d += 'M' + (x + c * mod).toFixed(3) + ' ' + (y + r * mod).toFixed(3) + 'h' + mod.toFixed(3) + 'v' + mod.toFixed(3) + 'h-' + mod.toFixed(3) + 'z';
    return d;
  }

  /* One poster. p = { line, theme {bg,fg,btn,btnFg}, url, shortUrl, tag, size 'A4', branded: { logo(dataUrl), title, sub } } */
  function svg(p) {
    var S = SIZES[p.size] || SIZES.A4, W = S[0], H = S[1], k = W / 210; // scale everything from A4
    var m = 16 * k, t = p.theme;
    var out = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + W + 'mm" height="' + H + 'mm" viewBox="0 0 ' + W + ' ' + H + '">';
    if (fontData) out += '<style>@font-face{font-family:"Outfit Variable";font-weight:100 900;src:url(' + fontData + ') format("woff2")}</style>';
    out += '<rect width="' + W + '" height="' + H + '" fill="' + t.bg + '"/>';
    var top = m;
    if (p.branded) {
      var lh = 20 * k;
      var tile = function (x) { return '<rect x="' + x + '" y="' + top + '" width="' + lh + '" height="' + lh + '" rx="' + 3 * k + '" fill="#fff"/>'; };
      out += tile(m) + G.brand.mark('color').replace(/^<svg/, '<svg x="' + (m + 2 * k) + '" y="' + (top + 2 * k) + '" width="' + (lh - 4 * k) + '" height="' + (lh - 4 * k) + '"');
      var tx = m + lh + 5 * k;
      if (p.branded.logo) { var lx = m + lh + 3 * k; out += tile(lx) + '<image x="' + (lx + 1.2 * k) + '" y="' + (top + 1.2 * k) + '" width="' + (lh - 2.4 * k) + '" height="' + (lh - 2.4 * k) + '" preserveAspectRatio="xMidYMid meet" href="' + p.branded.logo + '" xlink:href="' + p.branded.logo + '"/>'; tx = lx + lh + 5 * k; }
      out += textBlock([p.branded.title], tx, top + 8.5 * k, 7 * k, 1, t.fg, 800) + textBlock([p.branded.sub], tx, top + 16 * k, 5 * k, 1, t.fg, 500);
      top += lh + 8 * k;
    }
    // bottom card: QR + call to action
    var cardH = 78 * k, cardY = H - m - cardH, cardW = W - 2 * m;
    var q = G.qr.make(p.url, { ecc: 'H' }), quiet = 4, qBox = cardH - 12 * k, mod = qBox / (q.size + quiet * 2);
    var qx = m + 6 * k, qy = cardY + 6 * k;
    out += '<rect x="' + m + '" y="' + cardY + '" width="' + cardW + '" height="' + cardH + '" rx="' + 7 * k + '" fill="#FFFFFF"/>';
    out += '<path d="' + qrPath(q, qx + quiet * mod, qy + quiet * mod, mod) + '" fill="#000000"/>';
    var ctaX = qx + qBox + 5 * k, ctaW = m + cardW - 6 * k - ctaX;
    var cta = fit(p.cta || 'Scan here', 800, ctaW, 26 * k, 1.05, 13 * k);
    out += textBlock(cta.lines, ctaX, cardY + 12 * k + cta.size * 0.8, cta.size, 1.05, '#120E3A', 800);
    var urlFit = fit(p.shortUrl, 600, ctaW, 13 * k, 1.15, 5.2 * k);
    out += textBlock(urlFit.lines, ctaX, cardY + cardH - 9 * k - (urlFit.lines.length - 1) * urlFit.size * 1.15, urlFit.size, 1.15, '#3B3863', 600);
    out += '<rect x="' + ctaX + '" y="' + (cardY + 12 * k + cta.lines.length * cta.size * 1.05 + 2 * k) + '" width="' + 16 * k + '" height="' + 1.6 * k + '" rx="' + 0.8 * k + '" fill="' + (t.bg === '#FFFFFF' ? '#120E3A' : t.bg) + '"/>';
    // gentle invitation above the card (gospel posters at a campus with a fellowship)
    var inv = 0;
    if (p.invite) { var iv = fit(p.invite, 600, W - 2 * m, 12 * k, 1.2, 5.5 * k); inv = iv.lines.length * iv.size * 1.2 + 4 * k; out += textBlock(iv.lines, m, cardY - 5 * k - (iv.lines.length - 1) * iv.size * 1.2, iv.size, 1.2, t.fg, 600); }
    // the question, as big as it fits
    var boxTop = top + 4 * k, boxH = cardY - boxTop - 12 * k - inv;
    var subF = p.sub ? fit(p.sub, 600, W - 2 * m, 30 * k, 1.2, 11 * k) : null, subH = subF ? subF.lines.length * subF.size * 1.2 + 6 * k : 0;
    var f = fit(p.line, 800, W - 2 * m, boxH - subH, 1.04, 40 * k);
    var blockH = f.lines.length * f.size * 1.04 + subH;
    var y0 = boxTop + Math.max(0, (boxH - blockH) / 2) + f.size * 0.82;
    out += textBlock(f.lines, m, y0, f.size, 1.04, t.fg, 800);
    if (subF) out += textBlock(subF.lines, m, y0 + (f.lines.length - 1) * f.size * 1.04 + f.size * 0.3 + 6 * k + subF.size, subF.size, 1.2, t.fg, 600);
    // tiny tag so the team knows where each poster goes
    if (p.tag) out += textBlock([p.tag], W - m, H - 5 * k, 3 * k, 1, t.fg, 500, 'end').replace('<text ', '<text opacity="0.7" ');
    return out + '</svg>';
  }

  function png(svgText, size, dpi) {
    var S = SIZES[size] || SIZES.A4, px = (dpi || 300) / 25.4;
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas'); c.width = Math.round(S[0] * px); c.height = Math.round(S[1] * px);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) { b ? b.arrayBuffer().then(function (a) { res(new Uint8Array(a)); }) : rej(new Error('Could not make the PNG')); }, 'image/png');
      };
      img.onerror = function () { rej(new Error('Could not draw the poster')); };
      img.src = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    });
  }
  /* Print window: one poster per page. Choose "Save as PDF" as the printer to get a PDF. */
  function print(list, size) {
    var S = SIZES[size] || SIZES.A4, w = window.open('', '_blank'); if (!w) return false;
    w.document.write('<!doctype html><title>Scan & Discover posters</title><style>@page{size:' + S[0] + 'mm ' + S[1] + 'mm;margin:0}html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.p{width:' + S[0] + 'mm;height:' + S[1] + 'mm;overflow:hidden;break-after:page;page-break-after:always}.p:last-child{break-after:auto;page-break-after:auto}.p svg{display:block;width:100%;height:100%}@media screen{body{background:#555}.p{margin:10mm auto;box-shadow:0 4px 20px rgba(0,0,0,.4)}}</style>' +
      list.map(function (x) { return '<div class="p">' + x.svg + '</div>'; }).join('') +
      '<script>(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(function(){print()},400)})<\/script>');
    w.document.close(); return true;
  }
  window.GBMSF_POSTER = { svg: svg, png: png, print: print, loadFont: loadFont, imageData: imageData, SIZES: SIZES };
})();
