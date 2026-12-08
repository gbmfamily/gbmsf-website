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

  /* ---------- shared drawing helpers ---------- */
  function nest(svgStr, x, y, w, h, extra) {
    return svgStr.replace(/^<svg/, '<svg x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + h.toFixed(2) + '" preserveAspectRatio="xMinYMid meet"' + (extra || ''));
  }
  function ratio(svgStr) { var m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svgStr); return m ? +m[3] / +m[4] : 1; }
  function head(W, H) {
    var out = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + W + 'mm" height="' + H + 'mm" viewBox="0 0 ' + W + ' ' + H + '">';
    if (fontData) out += '<style>@font-face{font-family:"Outfit Variable";font-weight:100 900;src:url(' + fontData + ') format("woff2")}</style>';
    return out;
  }
  function T(x, y, size, fill, weight, txt, o) {
    o = o || {};
    return '<text x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" fill="' + fill + '" font-family="' + xe(FONT) + '" font-weight="' + weight + '" font-size="' + size.toFixed(2) + '"' +
      (o.anchor ? ' text-anchor="' + o.anchor + '"' : '') + (o.ls != null ? ' letter-spacing="' + o.ls.toFixed(2) + '"' : '') + (o.opacity ? ' opacity="' + o.opacity + '"' : '') + '>' + xe(txt) + '</text>';
  }
  /* Split a line into its short sentences: "Chop. Belle full. Still empty." -> 3 parts */
  function parts(line) {
    var p = String(line).match(/[^.?!:]+[.?!:]+["”’]?|[^.?!:]+$/g) || [String(line)];
    return p.map(function (x) { return x.trim(); }).filter(Boolean);
  }
  /* Fit several parts, each starting on its own line, as big as possible.
     Returns lines [{t, part}] and the size. */
  function fitParts(ps, weight, maxW, maxH, lh, maxSize) {
    for (var s = maxSize; s > 8; s -= 0.5) {
      var lines = [], wide = 0;
      ps.forEach(function (p, i) { var w = wrap(p, s, weight, maxW); w.lines.forEach(function (l) { lines.push({ t: l, part: i }); }); wide = Math.max(wide, w.wide); });
      if (wide <= maxW && lines.length * s * lh <= maxH) return { size: s, lines: lines };
    }
    return { size: 8, lines: ps.map(function (p, i) { return { t: p, part: i }; }) };
  }
  /* Draw display lines; the accent goes on the last sentence (or the last word if there is only one sentence). */
  function display(f, nParts, x, y, lh, fill, accent, weight, anchor) {
    var s = f.size, out = '';
    f.lines.forEach(function (l, i) {
      var yy = y + i * s * lh, a = anchor ? ' text-anchor="' + anchor + '"' : '';
      var open = '<text x="' + x.toFixed(2) + '" y="' + yy.toFixed(2) + '" font-family="' + xe(FONT) + '" font-weight="' + weight + '" font-size="' + s.toFixed(2) + '" letter-spacing="' + (-s * 0.025).toFixed(2) + '"' + a + '>';
      if (nParts > 1) out += open + '<tspan fill="' + (l.part === nParts - 1 ? accent : fill) + '">' + xe(l.t) + '</tspan></text>';
      else if (i === f.lines.length - 1) {
        var w = l.t.split(' '), last = w.pop();
        out += open + (w.length ? '<tspan fill="' + fill + '">' + xe(w.join(' ') + ' ') + '</tspan>' : '') + '<tspan fill="' + accent + '">' + xe(last) + '</tspan></text>';
      } else out += open + '<tspan fill="' + fill + '">' + xe(l.t) + '</tspan></text>';
    });
    return out;
  }
  function qrBlock(url, x, y, box, dark) {
    var q = G.qr.make(url, { ecc: 'H' }), quiet = 3, mod = box / (q.size + quiet * 2);
    return '<path d="' + qrPath(q, x + quiet * mod, y + quiet * mod, mod) + '" fill="' + (dark || '#000000') + '"/>';
  }
  function hash(s) { var h = 0; String(s).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return h; }

  /* ---------- 1. Branded (gospel) posters: GBMSF brand colours, logo and flames, with the same energy as the riddles ---------- */
  var BRAND = { // logo variant: 'color' (navy + red) on light, 'reverse' (white + red) on dark, 'white' on red
    red: { bg: '#F60700', fg: '#FFFFFF', accent: '#FFD35D', deco: '#D80600', deco2: '#FFD35D', soft: '#FFE3DF', logo: 'white', badge: '#1B1464', badgeFg: '#FFFFFF' },
    blue: { bg: '#0064FF', fg: '#FFFFFF', accent: '#FFD35D', deco: '#0B55E0', deco2: '#F60700', soft: '#DCE8FF', logo: 'reverse', badge: '#FFD35D', badgeFg: '#1B1464' },
    deep: { bg: '#024AA4', fg: '#FFFFFF', accent: '#FFD35D', deco: '#0A5BC0', deco2: '#F60700', soft: '#D6E4FA', logo: 'reverse', badge: '#FFD35D', badgeFg: '#1B1464' },
    yellow: { bg: '#FFD35D', fg: '#1B1464', accent: '#F60700', deco: '#FFC333', deco2: '#1B1464', soft: '#3B3570', logo: 'color', badge: '#1B1464', badgeFg: '#FFFFFF' },
    navy: { bg: '#1B1464', fg: '#FFFFFF', accent: '#FFD35D', deco: '#2A2284', deco2: '#F60700', soft: '#D9D7FF', logo: 'reverse', badge: '#F60700', badgeFg: '#FFFFFF' },
    orange: { bg: '#FF420C', fg: '#FFFFFF', accent: '#1B1464', deco: '#FF6230', deco2: '#FFD35D', soft: '#FFE6DC', logo: 'white', badge: '#1B1464', badgeFg: '#FFFFFF' }
  };
  function branded(p) {
    var S = SIZES[p.size] || SIZES.A4, W = S[0], H = S[1], k = W / 210, m = 16 * k, B = G.brand, b = p.branded || {};
    var c = BRAND[p.colour] || BRAND[['red', 'blue', 'yellow', 'navy', 'orange', 'deep'][hash(p.id) % 6]];
    var v = (p.variant != null ? p.variant : hash(p.id)) % 3;
    var out = head(W, H) + '<rect width="' + W + '" height="' + H + '" fill="' + c.bg + '"/>';
    var fb = B.flameBig(c.deco), fbr = ratio(fb), fl = B.flame(c.deco2), fr = ratio(fl);
    // brand shapes behind everything
    if (v === 0) { // one giant flame rising from the right
      var gh = 250 * k; out += '<g transform="rotate(10 ' + W + ' ' + H / 2 + ')">' + nest(fb, W - gh * fbr * 0.55, H * 0.22, gh * fbr, gh) + '</g>';
    } else if (v === 1) { // the shield, huge and tilted, plus a small flame trail
      var mk = B.mark('white'), mh = 230 * k; out += '<g opacity="' + (c.fg === '#FFFFFF' ? 0.09 : 0.14) + '" transform="rotate(-12 ' + W / 2 + ' ' + H / 2 + ')">' + (c.fg === '#FFFFFF' ? nest(mk, W - mh * ratio(mk) * 0.5, H * 0.18, mh * ratio(mk), mh) : nest(B.mark('navy'), W - mh * ratio(mk) * 0.5, H * 0.18, mh * ratio(mk), mh)) + '</g>';
      if (!b.logo) for (var i = 0; i < 4; i++) { var s1 = (4 + i * 2) * k; out += nest(fl, W - m - s1 * fr - i * 10 * k, m + 20 * k - i * 5 * k - s1, s1 * fr, s1); }
    } else { // a field of small flames in the top corner, fading out
      for (var r = 0; r < 7; r++) for (var q = 0; q < 7; q++) { if (q + r > 7) continue; var fs = 8.5 * k, x = W - 10 * k - q * 15 * k - (r % 2) * 7.5 * k, y = 8 * k + r * 15 * k; out += '<g opacity="' + (1 - (q + r) / 8.5).toFixed(2) + '">' + nest(fl, x, y, fs * fr, fs) + '</g>'; }
      out += '<circle cx="' + 10 * k + '" cy="' + H * 0.62 + '" r="' + 40 * k + '" fill="' + c.deco + '"/>';
    }
    // logo: chapter lockup (or the full GBMSF logo where there is no chapter)
    var lock = b.label ? B.chapterLockup(b.label, c.logo) : B.horizontal(c.logo), lh = 26 * k, lw = Math.min(lh * ratio(lock), W * 0.62);
    out += nest(lock, m, m, lw, lw / ratio(lock));
    if (b.logo) { var rr = 10 * k, ccx = W - m - rr, ccy = m + lh / 2; out += '<circle cx="' + ccx + '" cy="' + ccy + '" r="' + rr + '" fill="#fff"/><image x="' + (ccx - rr * 0.72) + '" y="' + (ccy - rr * 0.72) + '" width="' + rr * 1.44 + '" height="' + rr * 1.44 + '" preserveAspectRatio="xMidYMid meet" href="' + b.logo + '" xlink:href="' + b.logo + '"/>'; }
    // QR sticker at the bottom
    var st = sticker(p, c, v, W, H, k, m, v !== 1, 68 * k), cy = st.y; out += st.svg;
    // invitation badge, tilted, just above the sticker
    var bottom = cy - 8 * k;
    if (p.invite) {
      var bs = 5.2 * k, iv = wrap(p.invite, bs, 700, W - 2 * m - 14 * k), bw = iv.wide + 12 * k, bh = iv.lines.length * bs * 1.25 + 7 * k, bx = m, by = bottom - bh;
      out += '<g transform="rotate(-2 ' + (bx + bw / 2) + ' ' + (by + bh / 2) + ')"><rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="' + bh / 2.2 + '" fill="' + c.badge + '"/>';
      iv.lines.forEach(function (l, j) { out += T(bx + 6 * k, by + 3.5 * k + bs * 0.85 + j * bs * 1.25, bs, c.badgeFg, 700, l); });
      out += '</g>';
      bottom = by - 7 * k;
    }
    // eyebrow, the message, subtext, verse
    var top = m + lh + 12 * k, eb = (b.eyebrow || '').toUpperCase(), ebS = 4.8 * k;
    if (eb) { out += nest(B.flame(c.fg === '#FFFFFF' ? c.accent : '#F60700'), m, top - ebS * 1.05, ebS * 1.2 * fr, ebS * 1.2); out += T(m + ebS * 1.2 * fr + 2.5 * k, top, ebS, c.fg, 700, eb, { ls: ebS * 0.16 }); top += 10 * k; }
    var sub = p.sub ? fit(p.sub, 500, W - 2 * m - 16 * k, 24 * k, 1.25, 8 * k) : null, subH = sub ? sub.lines.length * sub.size * 1.25 + 6 * k : 0, refH = p.ref ? 10 * k : 0;
    var tp = parts(p.line), f = fitParts(tp, 900, W - 2 * m, bottom - top - subH - refH, 0.95, 60 * k);
    var bh2 = f.lines.length * f.size * 0.95 + subH + refH, ty = top + Math.max(0, (bottom - top - bh2) * 0.45) + f.size * 0.8;
    out += display(f, tp.length, m, ty, 0.95, c.fg, c.accent, 900);
    var yy = ty + (f.lines.length - 1) * f.size * 0.95 + 9 * k;
    if (sub) { sub.lines.forEach(function (l, j) { out += T(m, yy + sub.size * 0.8 + j * sub.size * 1.25, sub.size, c.fg, 500, l, { opacity: 0.92 }); }); yy += subH; }
    if (p.ref) out += T(m, yy + 2 * k, 4.4 * k, c.fg, 700, p.ref.toUpperCase(), { ls: 4.4 * k * 0.14, opacity: 0.75 });
    if (p.tag) out += T(W - m, H - 5 * k, 2.8 * k, c.fg, 500, p.tag, { anchor: 'end', opacity: 0.55 });
    return out + '</svg>';
  }

  /* ---------- 2. Riddle posters: no logo, bold colour, three layouts that rotate ---------- */
  var RIDDLE = {
    yellow: { bg: '#FFD35D', fg: '#14104A', accent: '#F60700', deco: '#FFC21F', deco2: '#14104A' },
    red: { bg: '#E30600', fg: '#FFFFFF', accent: '#FFD35D', deco: '#C00500', deco2: '#FFD35D' },
    orange: { bg: '#FF4A12', fg: '#FFFFFF', accent: '#14104A', deco: '#FF6E3D', deco2: '#FFD35D' },
    blue: { bg: '#0064FF', fg: '#FFFFFF', accent: '#FFD35D', deco: '#0052D6', deco2: '#FF420C' },
    navy: { bg: '#14104A', fg: '#FFFFFF', accent: '#FFD35D', deco: '#211A6E', deco2: '#FF420C' },
    deep: { bg: '#024AA4', fg: '#FFFFFF', accent: '#FFD35D', deco: '#013B86', deco2: '#F60700' }
  };
  /* Tilted QR "sticker" with a strip of tape, plus "Scan here" and an arrow beside it. c = {fg, accent, deco2} */
  function sticker(p, c, v, W, H, k, m, right, qsize) {
    var out = '';
    // QR sticker, tilted, at the bottom (right or left)
    var qs = qsize || 78 * k, pad = 6 * k, cw = qs + 2 * pad, ch = qs + 2 * pad;
    var cx = right ? W - m - cw : m, cy = H - m - ch - 4 * k, rot = [-4, 3, -2.5, 2.5][v % 4];
    out += '<g transform="rotate(' + rot + ' ' + (cx + cw / 2) + ' ' + (cy + ch / 2) + ')"><rect x="' + (cx + 2 * k) + '" y="' + (cy + 2.5 * k) + '" width="' + cw + '" height="' + ch + '" rx="' + 6 * k + '" fill="#000" opacity=".18"/><rect x="' + cx + '" y="' + cy + '" width="' + cw + '" height="' + ch + '" rx="' + 6 * k + '" fill="#fff"/>' +
      qrBlock(p.url, cx + pad, cy + pad, qs, '#0B0A1F') +
      '<rect x="' + (cx + cw / 2 - 14 * k) + '" y="' + (cy - 4 * k) + '" width="' + 28 * k + '" height="' + 8 * k + '" fill="' + c.deco2 + '" opacity=".85" transform="rotate(' + (-rot * 1.5) + ' ' + (cx + cw / 2) + ' ' + cy + ')"/></g>';
    // "Scan here" + arrow next to the sticker
    var sx = right ? m : cx + cw + 10 * k, sw = W - 2 * m - cw - 10 * k;
    var cta = fit(p.cta || 'Scan here', 900, sw, 40 * k, 0.95, 24 * k), cyT = cy + ch * 0.42;
    cta.lines.forEach(function (l, j) { out += T(sx, cyT + j * cta.size * 0.95, cta.size, c.fg, 900, l, { ls: -cta.size * 0.02 }); });
    var ay = cyT + (cta.lines.length - 1) * cta.size * 0.95 + 10 * k, ax0 = right ? sx + 4 * k : sx + sw - 4 * k, ax1 = right ? sx + sw - 2 * k : sx + 2 * k, dir = right ? 1 : -1;
    out += '<path d="M' + ax0 + ' ' + ay + ' Q' + ((ax0 + ax1) / 2) + ' ' + (ay + 12 * k) + ' ' + ax1 + ' ' + (ay + 2 * k) + '" fill="none" stroke="' + c.accent + '" stroke-width="' + 2.6 * k + '" stroke-linecap="round"/>' +
      '<path d="M' + (ax1 - dir * 7 * k) + ' ' + (ay - 3 * k) + ' L' + ax1 + ' ' + (ay + 2 * k) + ' L' + (ax1 - dir * 6 * k) + ' ' + (ay + 8 * k) + '" fill="none" stroke="' + c.accent + '" stroke-width="' + 2.6 * k + '" stroke-linecap="round" stroke-linejoin="round"/>';
    var uf = fit(p.shortUrl, 600, sw, 12 * k, 1.15, 4.6 * k);
    uf.lines.forEach(function (l, j) { out += T(sx, ay + 16 * k + j * uf.size * 1.15, uf.size, c.fg, 600, l, { opacity: 0.85 }); });
    return { svg: out, y: cy };
  }
  function riddle(p) {
    var S = SIZES[p.size] || SIZES.A4, W = S[0], H = S[1], k = W / 210, m = 16 * k;
    var c = RIDDLE[p.colour] || RIDDLE[['yellow', 'red', 'blue', 'navy', 'orange', 'deep'][hash(p.id) % 6]];
    var v = (p.variant != null ? p.variant : hash(p.id)) % 3;
    var out = head(W, H) + '<rect width="' + W + '" height="' + H + '" fill="' + c.bg + '"/>';
    // background shapes
    if (v === 0) { // giant question mark
      out += '<text x="' + (W + 18 * k) + '" y="' + (H * 0.86) + '" text-anchor="end" font-family="' + xe(FONT) + '" font-weight="900" font-size="' + 300 * k + '" fill="' + c.deco + '" transform="rotate(12 ' + W + ' ' + H * 0.6 + ')">?</text>';
    } else if (v === 1) { // circles
      out += '<circle cx="' + (W - 8 * k) + '" cy="' + 30 * k + '" r="' + 92 * k + '" fill="' + c.deco + '"/>';
      out += '<circle cx="' + 26 * k + '" cy="' + (H - 40 * k) + '" r="' + 46 * k + '" fill="none" stroke="' + c.deco2 + '" stroke-width="' + 5 * k + '" opacity=".9"/>';
      out += '<circle cx="' + (W - 34 * k) + '" cy="' + (H * 0.56) + '" r="' + 5 * k + '" fill="' + c.deco2 + '"/>';
    } else { // diagonal stripes
      var st = '';
      for (var i = -2; i < 7; i++) st += '<rect x="' + (i * 26 * k) + '" y="' + (-40 * k) + '" width="' + 9 * k + '" height="' + (H + 80 * k) + '" fill="' + c.deco + '"/>';
      out += '<g transform="rotate(28 ' + W / 2 + ' ' + H / 2 + ')"><clipPath id="sc"><rect x="' + (W * 0.35) + '" y="-50" width="' + W + '" height="' + (H + 100) + '"/></clipPath><g clip-path="url(#sc)">' + st + '</g></g>';
      out += '<rect x="' + m + '" y="' + m + '" width="' + 22 * k + '" height="' + 3 * k + '" fill="' + c.deco2 + '"/>';
    }
    var st = sticker(p, c, v, W, H, k, m, v !== 1), cy = st.y; out += st.svg;
    // the riddle, as big as it fits, one sentence per line
    var top = m + (v === 2 ? 14 * k : 4 * k), boxH = cy - top - 16 * k;
    var tp = parts(p.line), f = fitParts(tp, 900, W - 2 * m, boxH, 0.96, 62 * k);
    var blockH = f.lines.length * f.size * 0.96, y0 = top + (v === 1 ? Math.max(0, boxH - blockH) * 0.5 : Math.max(0, boxH - blockH) * 0.2) + f.size * 0.8;
    out += display(f, tp.length, m, y0, 0.96, c.fg, c.accent, 900);
    if (p.tag) out += T(W - m, H - 5 * k, 2.8 * k, c.fg, 500, p.tag, { anchor: 'end', opacity: 0.55 });
    return out + '</svg>';
  }

  /* One poster. p = { id, line, sub, ref, colour, variant, url, shortUrl, tag, size, cta, invite, branded: { label, eyebrow, logo } } */
  function svg(p) { return p.branded ? branded(p) : riddle(p); }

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
