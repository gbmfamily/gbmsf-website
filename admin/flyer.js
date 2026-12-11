/* Venue flyers (1.40.0): small black-and-white handbills for any chapter, 4 or 6 on an A4 page, with cut lines.
   Approved sample: GBMSF UNIOSUN Osogbo (Dec 2026). Pure black on white (no greys), so it photocopies cleanly.
   On each flyer: chapter logo, "Welcome Home!", the venue (name, address, directions), the weekly programmes
   from the Calendar, a QR code to the chapter page and the chapter email.
   Drawn with the wall banner engine (admin/banner.js) at A4. The PDF is a 600 dpi black-and-white picture
   (1 bit, compressed), so every printer prints it the same; "Vector PDF" uses the print window instead. */
(function () {
  var G = window.GBMSF, b = G.brand, BN = window.GBMSF_BANNER, xe = BN.xe;
  var A4 = { W: 210, H: 297, BL: 0, CW: 210, CH: 297 };
  var LAYOUTS = [
    { n: 4, key: '4', label: '4 per page', note: 'A6 flyers (10.5 × 14.8 cm). Bigger text.' },
    { n: 6, key: '6', label: '6 per page', note: 'Handbills (10.5 × 9.9 cm). Less paper.' }];
  var PLACEHOLDER = /^(venue )?(to be )?(confirmed|announced|tba|tbc)\.?$|^venue to be (confirmed|announced)\.?$/i;

  /* Everything a flyer needs: the wall banner's chapter details plus the venue. */
  function dataFor(data, slug, form) {
    form = form || {};
    var o = BN.dataFor(data, slug, {}), c = (data.chapters || {})[slug] || {}, v = c.venue || {};
    var lay = LAYOUTS.filter(function (x) { return x.key === String(form.per); })[0] || LAYOUTS[0];
    var vn = String(v.name || '').trim();
    o.per = lay.n; o.size = A4; o.print = A4; o.draw = draw;
    o.venue = PLACEHOLDER.test(vn) ? '' : vn;
    o.address = String(v.address || '').trim() || String(c.name || '').trim();
    o.directions = String(v.directions || '').trim();
    o.campusName = String(o.name || '').split(' ').map(function (w, i) { return i ? w.charAt(0) + w.slice(1).toLowerCase() : w; }).join(' ');
    o.warn = o.warn.slice();
    if (!o.tiles.length) o.warn.unshift('No weekly programmes yet. Add them in Calendar.');
    if (!o.venue) o.warn.push('No venue name yet. Type it below.');
    if (!o.directions) o.warn.push('No directions yet. A landmark helps first-timers find you.');
    if (!o.email) o.warn.push('No chapter email. Add it under Chapters → ' + o.name + ' → Contact.');
    o.file = 'GBMSF-' + o.name.replace(/\s+/g, '-') + '-venue-flyers-' + lay.n + '-per-A4';
    return o;
  }

  /* ---------- the approved design ---------- */
  var SCISSORS = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="100%" height="100%"><g fill="none" stroke="#000" stroke-width="2.2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.5 7.8 21 18.5M8.5 16.2 21 5.5"/></g></svg>';
  var CSS =
    '.fp{position:absolute;left:0;top:0;width:210mm;height:297mm;display:grid;grid-template-columns:105mm 105mm;background:#fff;color:#000;font-family:Manrope}' +
    '.fp4{grid-template-rows:148.5mm 148.5mm}.fp6{grid-template-rows:99mm 99mm 99mm}' +
    '.f{position:relative;overflow:hidden}' +
    '.in{display:flex;flex-direction:column;align-items:center;text-align:center;width:100%;height:100%}' +
    '.in>*{flex-shrink:0}' +
    '.cut{position:absolute;border:0 dashed #000}' +
    '.cut.v{top:0;bottom:0;left:104.85mm;border-left-width:.3mm}.cut.hz{left:0;right:0;border-top-width:.3mm}' +
    '.sc{position:absolute;width:4.4mm;height:4.4mm;background:#fff;padding:.3mm}' +
    '.logo{display:block}.fn{font-weight:800;letter-spacing:.14em;white-space:nowrap;margin-top:1mm;font-size:2.2mm}.f6 .fn{font-size:1.9mm}' +
    '.h{font-family:Outfit;font-weight:800;letter-spacing:.12em;font-size:2.6mm}' +
    '.hl{font-family:Outfit;font-weight:900;color:#000}.hm{position:relative;display:inline-block}' +
    '.hm .fl{position:absolute;left:100%;bottom:.08em}.fl svg{display:block;width:100%;height:100%}' +
    '.sub{font-weight:700}' +
    '.find{width:100%;border:.5mm solid #000;text-align:center}.find .vn{font-weight:800}' +
    '.wk{display:flex;flex-direction:column;text-align:left}' +
    '.day{display:flex;align-items:flex-start;gap:2mm}' +
    '.tag{background:#000;color:#fff;font-family:Outfit;font-weight:800;text-align:center;border-radius:1mm;flex:none}' +
    '.its{flex:1}.it{display:flex;justify-content:space-between;gap:2mm}.it b{font-weight:700;white-space:nowrap}.it span{font-weight:600;white-space:nowrap}' +
    '.stk{border:.5mm solid #000;font-family:Outfit;font-weight:800}' +
    '.ft{margin-top:auto;width:100%;display:flex;align-items:center;justify-content:center;gap:3mm;border-top:.5mm solid #000;text-align:left}' +
    '.qr{flex:none}.qr svg{display:block;width:100%;height:100%}' +
    '.u{font-family:Outfit;font-weight:800;white-space:nowrap}.scan{font-weight:700}.em{font-weight:600}' +
    /* 4 per page (A6) */
    '.f4{padding:6mm 8mm 5.5mm}.f4 .logo{height:12.5mm;width:auto}' +
    '.f4 .hl{font-size:13.6mm;line-height:.88;letter-spacing:-.035em;margin-top:3mm}.f4 .fl{width:5mm;height:7mm;margin-left:1mm}' +
    '.f4 .sub{font-size:3.3mm;margin-top:2mm}' +
    '.f4 .find{border-radius:2mm;padding:1.8mm 3mm;margin-top:2.8mm;font-size:2.95mm;line-height:1.3}.f4 .find .h{margin-bottom:.4mm}.f4 .find .vn{font-size:3.6mm}.f4 .find .dir{margin-top:.8mm}' +
    '.f4 .in>.h{margin-top:2.8mm;margin-bottom:1.4mm}' +
    '.f4 .wk{width:76mm;gap:1.2mm;font-size:3.1mm;line-height:1.32}.f4 .tag{width:10mm;font-size:2.9mm;padding:.4mm 0}' +
    '.f4 .stk{margin:2.8mm 0 1.5mm;border-radius:1.5mm;padding:1mm 2.6mm;font-size:3.1mm;transform:rotate(-2.5deg)}' +
    '.f4 .ft{padding-top:2.2mm}.f4 .qr{width:19mm;height:19mm}.f4 .scan{font-size:2.9mm}.f4 .u{font-size:4.1mm;margin:.4mm 0}.f4 .em{font-size:3mm}' +
    /* 6 per page */
    '.f6{padding:5.5mm 7mm 5mm}.f6 .logo{height:11mm;width:auto}' +
    '.f6 .hl{font-size:9.6mm;line-height:.95;letter-spacing:-.03em;margin-top:2.4mm;white-space:nowrap}.f6 .fl{width:3.4mm;height:4.8mm;margin-left:.8mm}' +
    '.f6 .sub{font-size:3mm;margin-top:1.4mm}' +
    '.f6 .cols{width:100%;display:flex;gap:3mm;margin-top:3.6mm;text-align:left}.f6 .c1{width:40mm;flex:none;display:flex}.f6 .c2{flex:1;min-width:0}' +
    '.f6 .find{border-radius:1.8mm;padding:2mm 2.3mm;font-size:2.7mm;line-height:1.3}.f6 .find .vn{font-size:2.95mm;margin-top:.4mm}.f6 .find .dir{margin-top:.5mm}' +
    '.f6 .c2 .h{margin-bottom:1.3mm;font-size:2.5mm;text-align:center}' +
    '.f6 .wk{gap:1.8mm;font-size:2.75mm;line-height:1.33}.f6 .tag{width:8.5mm;font-size:2.5mm;padding:.3mm 0}' +
    '.f6 .ft{padding-top:2.2mm}.f6 .qr{width:20mm;height:20mm}.f6 .scan{font-size:2.6mm}.f6 .u{font-size:3.8mm;margin:.2mm 0}.f6 .em{font-size:2.7mm}';
  /* If a chapter has long text or many programmes, shrink that flyer's contents until they fit. */
  var FIT = '<script>document.fonts.ready.then(function(){document.querySelectorAll(".f .in").forEach(function(el){var f=el.parentNode,cs=getComputedStyle(f),ih=f.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom),iw=f.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),k=Math.min(ih/el.scrollHeight,iw/el.scrollWidth);if(k<0.999){k*=0.985;el.style.transformOrigin="0 0";el.style.transform="scale("+k+")";el.style.width=(100/k)+"%";el.style.height=(100/k)+"%";}});});<\/script>';

  function weekly(o) {
    return '<div class="wk">' + o.tiles.map(function (t) {
      return '<div class="day"><div class="tag">' + xe(t.day.slice(0, 3)) + '</div><div class="its">' +
        t.items.map(function (it) { return '<div class="it"><b>' + xe(it[0]) + '</b><span>' + xe(it[1]) + '</span></div>'; }).join('') + '</div></div>';
    }).join('') + '</div>';
  }
  function findUs(o) {
    return '<div class="find"><div class="h">FIND US</div>' +
      '<div class="vn">' + xe(o.venue || 'Venue to be announced') + '</div>' +
      (o.address ? '<div class="ad">' + xe(o.address) + '</div>' : '') +
      (o.directions ? '<div class="dir">' + xe(o.directions) + '</div>' : '') + '</div>';
  }
  function flyer(o, logo, flame, qr) {
    var hm = function (t) { return '<span class="hm">' + t + '<span class="fl">' + flame + '</span></span>'; };
    var foot = '<div class="ft"><div class="qr">' + qr + '</div><div><div class="scan">Scan for map &amp; events</div><div class="u">' + xe(o.host + o.path) + '</div>' + (o.email ? '<div class="em">' + xe(o.email) + '</div>' : '') + '</div></div>';
    var noProg = '<div class="wk"><div class="it" style="justify-content:center"><b>Programmes coming soon</b></div></div>';
    if (o.per === 4) {
      return '<div class="f f4"><div class="in">' + logo + (o.national ? '' : '<div class="fn">GRACE BIBLE MISSION STUDENTS’ FELLOWSHIP</div>') +
        '<div class="hl">Welcome<br>' + hm('Home!') + '</div>' +
        '<div class="sub">Your campus family at ' + xe(o.campusName) + '.</div>' + findUs(o) +
        '<div class="h">EVERY WEEK</div>' + (o.tiles.length ? weekly(o) : noProg) +
        '<div class="stk">New here? You\'re welcome!</div>' + foot + '</div></div>';
    }
    return '<div class="f f6"><div class="in">' + logo + (o.national ? '' : '<div class="fn">GRACE BIBLE MISSION STUDENTS’ FELLOWSHIP</div>') +
      '<div class="hl">' + hm('Welcome Home!') + '</div>' +
      '<div class="sub">Your campus family. New here? You\'re welcome!</div>' +
      '<div class="cols"><div class="c1">' + findUs(o) + '</div><div class="c2"><div class="h">EVERY WEEK</div>' + (o.tiles.length ? weekly(o) : noProg) + '</div></div>' +
      foot + '</div></div>';
  }
  function draw(o) {
    var n = o.per === 6 ? 6 : 4, rows = n / 2, rh = 297 / rows;
    var logo = b.chapterLockup(o.label, 'navy').replace(/<title>[\s\S]*?<\/title>/, '').replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="#000"').replace('<svg', '<svg class="logo"');
    var flame = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 28"><path fill="#000" d="M10 0C11 6 18 9 18 17a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 5 3 5-1-5 0-10 1-14z"/></svg>';
    var qr = G.qr.svg(o.url, { ecc: 'M', margin: 0, dark: '#000', light: '#fff', logo: b.mark('navy').replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="#000"') });
    var one = flyer(o, logo, flame, qr), h = '<style>' + CSS + '</style><div class="fp fp' + n + '">';
    for (var i = 0; i < n; i++) h += one;
    h += '</div><div class="cut v"></div>';
    for (var r = 1; r < rows; r++) h += '<div class="cut hz" style="top:' + (rh * r - 0.15) + 'mm"></div><div class="sc" style="left:2mm;top:' + (rh * r - 2.2) + 'mm">' + SCISSORS + '</div>';
    h += '<div class="sc" style="left:102.8mm;top:2mm;transform:rotate(90deg)">' + SCISSORS + '</div>';
    return h + FIT;
  }

  /* ---------- black-and-white PDF: one A4 page, a 1-bit picture (FlateDecode), crisp text, no greys ---------- */
  function deflate(u8) {
    if (typeof CompressionStream === 'undefined') return Promise.reject(new Error('This browser cannot make the PDF. Use Chrome or Edge, or "Vector PDF".'));
    var cs = new CompressionStream('deflate');
    return new Response(new Blob([u8]).stream().pipeThrough(cs)).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function bwPdf(art, dpi, onStep) {
    dpi = dpi || 600;
    var w = Math.round(210 / 25.4 * dpi), hh = Math.round(297 / 25.4 * dpi), row = Math.ceil(w / 8);
    return BN.preview(art, w).then(function (cv) {
      var x = cv.getContext('2d'), bits = new Uint8Array(row * hh), SH = 512, n = Math.ceil(cv.height / SH);
      var H2 = Math.min(hh, cv.height);
      for (var s = 0; s < n; s++) {
        var y0 = s * SH, sh = Math.min(SH, H2 - y0); if (sh <= 0) break;
        var d = x.getImageData(0, y0, w, sh).data;
        for (var y = 0; y < sh; y++) {
          var o = (y0 + y) * row, p = y * w * 4;
          for (var i = 0; i < w; i++, p += 4) {
            /* 1 = white, 0 = black (DeviceGray). Anything darker than mid-grey prints black. */
            if (d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114 >= 128) bits[o + (i >> 3)] |= 128 >> (i & 7);
          }
        }
        if (onStep) onStep(s + 1, n + 1);
      }
      for (var yy = H2; yy < hh; yy++) bits.fill(255, yy * row, (yy + 1) * row);
      cv.width = cv.height = 1;
      return deflate(bits);
    }).then(function (z) {
      if (onStep) onStep(1, 1);
      var PW = (210 * 72 / 25.4).toFixed(3), PH = (297 * 72 / 25.4).toFixed(3);
      var parts = [], len = 0, offs = [];
      var enc = function (s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
      var add = function (u) { if (typeof u === 'string') u = enc(u); parts.push(u); len += u.length; };
      var obj = function (k, body) { offs[k] = len; add(k + ' 0 obj\n'); body(); add('\nendobj\n'); };
      add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
      obj(1, function () { add('<< /Type /Catalog /Pages 2 0 R >>'); });
      obj(2, function () { add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); });
      obj(3, function () { add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /I0 5 0 R >> >> /Contents 4 0 R >>'); });
      var cs = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /I0 Do Q';
      obj(4, function () { add('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream'); });
      obj(5, function () { add('<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + hh + ' /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /FlateDecode /Length ' + z.length + ' >>\nstream\n'); add(z); add('\nendstream'); });
      obj(6, function () { add('<< /Title (' + String(art.opts.file).replace(/[()\\]/g, '') + ') /Creator (GBMSF Console) /Producer (GBMSF Console) >>'); });
      var xref = len, x = 'xref\n0 7\n0000000000 65535 f \n';
      for (var k = 1; k < 7; k++) x += String(offs[k]).padStart(10, '0') + ' 00000 n \n';
      add(x + 'trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      return new Blob(parts, { type: 'application/pdf' });
    });
  }
  window.GBMSF_FLYER = { LAYOUTS: LAYOUTS, dataFor: dataFor, draw: draw, pdf: bwPdf };
})();
