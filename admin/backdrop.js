/* Backdrops (1.39.0): a large square backdrop for any chapter, for a wall, a stage or a photo spot.
   Five templates, first drawn for GBMSF UNIOSUN Osogbo (Dec 2026): Family Wall, Jesus Army, Photo Wall,
   Selfie Frame and Chosen. Laid out at 8 x 8 ft in millimetres and printed through the wall banner engine
   (admin/banner.js), so the files are made the same way: print PDF with bleed, JPG, preview PNG, vector PDF.
   The main words sit in the top part, so they still show when people stand in front for photos. */
(function () {
  var G = window.GBMSF, b = G.brand, BN = window.GBMSF_BANNER;
  var BL = 20, W = 2438, H = 2438, CW = W + 2 * BL, CH = H + 2 * BL;
  var LAYOUT = { W: W, H: H, BL: BL, CW: CW, CH: CH };
  var NAVY = '#1B1464', RED = '#F60700', BLUE = '#0064FF', YEL = '#FFD35D', ORA = '#FF420C';
  var xe = BN.xe;
  var SIZES = [
    { key: '8', ft: 8, label: '8 × 8 ft (2.44 m)', note: 'Recommended: walls, halls and photo spots.' },
    { key: '6', ft: 6, label: '6 × 6 ft (1.83 m)', note: 'Small rooms and tight walls.' },
    { key: '10', ft: 10, label: '10 × 10 ft (3.05 m)', note: 'Outdoor events and stages.' }];
  function printSize(key) {
    var s = SIZES.filter(function (x) { return x.key === key; })[0] || SIZES[0], k = s.ft / 8;
    var w = Math.round(W * k), bl = Math.round(BL * k);
    return { W: w, H: w, BL: bl, CW: w + 2 * bl, CH: w + 2 * bl, ft: s.ft };
  }

  /* ---------- pieces ---------- */
  function lockup(words, dark) {
    var B = G.BRAND_DATA, c = B.campus;
    var inner = '<path fill="' + (dark ? '#FFFFFF' : NAVY) + '" d="' + c.mark.shield + '"/><path fill="' + RED + '" d="' + c.mark.flame + '"/>';
    inner += c.gbmsf.map(function (d) { return '<path fill="' + (dark ? '#FFFFFF' : NAVY) + '" d="' + d + '"/>'; }).join('');
    var x = 0, gap = c.subCap * 0.55;
    words.forEach(function (w, i) { var l = b.setLine(w, B.small, c.subCap, 0.2, dark ? YEL : RED); inner += '<g transform="translate(' + (c.subX + x).toFixed(2) + ' ' + c.subTop + ')">' + l.svg + '</g>'; x += l.width + (i < words.length - 1 ? gap : 0); });
    var wd = Math.max(c.gbmsfRight, c.subX + x);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ' + wd.toFixed(2) + ' ' + c.mark.h.toFixed(2) + '">' + inner + '</svg>';
  }
  var fl = G.BRAND_DATA.flameBig, fd = G.BRAND_DATA.flameTall.paths[0].d;
  function bigFlame(x, y, hh, c, r) { return '<div class="abs" style="left:' + x + 'mm;top:' + y + 'mm;width:' + (hh * fl.w / fl.h) + 'mm;height:' + hh + 'mm;transform:rotate(' + (r || 0) + 'deg)">' + b.flameBig(c).replace('<svg', '<svg width="100%" height="100%"') + '</div>'; }
  var pid = 0;
  function pattern(fg, flame, scale, w, h) {
    var id = 'bdp' + (pid++), s = scale || 1.8; w = w || CW; h = h || CH;
    var tile = decodeURIComponent(b.patternTile('marks', { fg: fg, flame: flame }).split(',').slice(1).join(',')).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    return '<svg xmlns="http://www.w3.org/2000/svg" class="abs" style="left:0;top:0" width="' + w + 'mm" height="' + h + 'mm" viewBox="0 0 ' + w + ' ' + h + '"><defs><pattern id="' + id + '" width="' + (200 * s) + '" height="' + (200 * s) + '" patternUnits="userSpaceOnUse"><g transform="scale(' + s + ')">' + tile + '</g></pattern></defs><rect width="' + w + '" height="' + h + '" fill="url(#' + id + ')"/></svg>';
  }
  function flameRow(top, hgt, col) {
    var tw = hgt * 172 / 236, n = Math.ceil(CW / tw) + 2, x0 = (CW / 2) % tw - tw, g = '';
    for (var k = 0; k < n; k++) g += '<g transform="translate(' + (x0 + k * tw).toFixed(2) + ' 0) scale(' + (hgt / 236).toFixed(4) + ') translate(10 4)"><path fill="' + col + '" d="' + fd + '"/></g>';
    return '<svg xmlns="http://www.w3.org/2000/svg" class="abs" style="left:0;top:' + top + 'mm" width="' + CW + 'mm" height="' + hgt + 'mm" viewBox="0 0 ' + CW + ' ' + hgt + '">' + g + '</svg>';
  }
  var SH = 'box-shadow:0 10mm 28mm rgba(27,20,100,.18);', SH2 = 'box-shadow:0 10mm 28mm rgba(27,20,100,.32);';
  function crestImg(o, w) { return o.crestData ? '<img src="' + o.crestData + '" style="max-width:' + w + 'mm;max-height:' + w + 'mm;width:auto;height:auto"/>' : ''; }
  function crest(o, x, y, d, sh) { return o.crestData ? '<div class="abs" style="left:' + x + 'mm;top:' + y + 'mm;width:' + d + 'mm;height:' + d + 'mm;border-radius:50%;background:#fff;' + (sh || '') + 'display:flex;align-items:center;justify-content:center;overflow:hidden">' + crestImg(o, d * 0.8) + '</div>' : ''; }
  function tape(x, y, w, r) { return '<div class="abs" style="left:' + x + 'mm;top:' + y + 'mm;width:' + w + 'mm;height:' + (w * 0.36) + 'mm;background:rgba(255,211,93,.9);transform:rotate(' + r + 'deg);box-shadow:0 2mm 5mm rgba(27,20,100,.12);clip-path:polygon(0 6%,4% 0,8% 8%,12% 0,16% 6%,20% 0,80% 0,84% 7%,88% 0,92% 6%,96% 0,100% 5%,100% 95%,96% 100%,92% 94%,88% 100%,84% 93%,80% 100%,20% 100%,16% 94%,12% 100%,8% 93%,4% 100%,0 94%)"></div>'; }
  function card(x, y, w, r, quote, ref, bg, fg, rc) { return '<div class="abs" style="left:' + x + 'mm;top:' + y + 'mm;width:' + w + 'mm;padding:26mm 32mm;background:' + bg + ';color:' + fg + ';border-radius:8mm;transform:rotate(' + r + 'deg);' + SH + '"><div class="o" style="font-size:64mm;line-height:1.08;letter-spacing:-.015em">“' + quote + '”</div><div class="o" style="margin-top:14mm;font-size:30mm;letter-spacing:.14em;color:' + rc + '">' + ref + '</div></div>'; }
  function nameHtml(o) { var p = o.name.split(' '), first = p.shift(); return 'GBMSF <span style="color:' + YEL + '">' + xe([first].concat(p).join(' ')) + '</span>'; }
  function urlHtml(o) { return xe(o.host) + '<span style="color:' + YEL + '">' + xe(o.path) + '</span>'; }
  var FT = BL + 2245;
  var FULL = 'GRACE BIBLE MISSION STUDENTS’ FELLOWSHIP';
  function footer(left, right, fcol) {
    var h = '';
    if (fcol) h += flameRow(FT - 110, 112, fcol);
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:' + FT + 'mm;height:' + (CH - FT) + 'mm;background:' + NAVY + '"></div>';
    h += '<div class="abs o" style="left:' + (BL + 140) + 'mm;top:' + (FT + 36) + 'mm;color:#fff;font-size:86mm;letter-spacing:-.01em;white-space:nowrap"><span style="display:inline-block" data-max="1480">' + left + '</span></div>';
    h += '<div class="abs" style="left:' + (BL + 140) + 'mm;top:' + (FT + 136) + 'mm;color:#C9C7F2;font-family:Manrope;font-weight:800;font-size:30mm;letter-spacing:.16em;white-space:nowrap">' + FULL + '</div>';
    h += '<div class="abs o" style="right:' + (BL + 140) + 'mm;top:' + (FT + 70) + 'mm;color:' + YEL + ';font-size:64mm;letter-spacing:.06em;white-space:nowrap">' + right + '</div>';
    return h;
  }
  function base(bg) { return '<style>.o{font-family:Outfit;font-weight:900}</style><div class="abs" style="left:0;top:0;width:' + CW + 'mm;height:' + CH + 'mm;background:' + bg + '"></div>'; }

  /* ---------- 1. Family Wall: white, tape and tilted labels, like the wall banner ---------- */
  function famWall(o) {
    var S = 140, h = base('#fff') + pattern('#F1F3FA', '#F7EAEA');
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:0;height:' + (BL + 34) + 'mm;background:' + RED + '"></div><div class="abs" style="left:0;width:' + CW + 'mm;top:' + (BL + 33) + 'mm;height:80mm;background:repeating-linear-gradient(90deg,' + RED + ' 0 44mm,transparent 44mm 100mm);background-position:14mm 0"></div>';
    h += bigFlame(CW - 470, 1250, 820, YEL, 20) + bigFlame(-400, 1350, 720, YEL, -22);
    h += '<div class="trim">';
    h += '<div class="abs" style="left:' + S + 'mm;top:170mm;width:600mm;padding:24mm 32mm;background:#fff;border-radius:10mm;transform:rotate(-2.5deg);' + SH + '">' + lockup(o.words) + '</div>';
    h += tape(S + 470, 140, 160, 30) + crest(o, W - S - 280, 150, 280, SH);
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:470mm;text-align:center;white-space:nowrap"><span class="o" style="color:' + NAVY + ';font-size:300mm;letter-spacing:-.045em;vertical-align:middle">We are </span><span class="o" style="display:inline-block;vertical-align:middle;background:' + RED + ';' + SH + 'transform:rotate(-3.5deg);padding:6mm 50mm 34mm;letter-spacing:-.045em;line-height:.95;color:#fff;font-size:300mm">family.</span></div>';
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:860mm;text-align:center"><span style="display:inline-block;background:' + NAVY + ';' + SH + 'transform:rotate(1.5deg);padding:26mm 70mm"><span class="o" style="display:block;color:#fff;font-size:118mm;letter-spacing:-.02em;white-space:nowrap;line-height:1" data-max="1900">' + nameHtml(o) + '</span><span style="display:block;color:#fff;font-family:Manrope;font-weight:800;font-size:34mm;letter-spacing:.16em;margin-top:14mm;white-space:nowrap">' + FULL + '</span></span></div>';
    h += card(S - 50, 1180, 620, -4, 'God setteth the solitary in families.', 'PSALM 68:6', '#fff', NAVY, RED);
    h += card(W - S - 570, 1180, 620, 3, 'Ye are of the household of God.', 'EPHESIANS 2:19', BLUE, '#fff', YEL);
    h += tape(S + 170, 1150, 160, -6) + tape(W - S - 340, 1150, 160, 5);
    return h + '</div>' + footer(urlHtml(o), 'JESUS ARMY!', RED);
  }
  /* ---------- 2. Jesus Army: navy, rising flames, centred ---------- */
  function rally(o) {
    var S = 140, h = base(NAVY) + pattern('#231C78', '#2A1E6E');
    [[-300, 1350, 1300, ORA, -14], [360, 1520, 1150, RED, -6], [960, 1330, 1350, ORA, 4], [1560, 1500, 1180, RED, 10], [2060, 1360, 1300, ORA, 16],
     [40, 1780, 900, YEL, -8], [740, 1880, 820, YEL, 3], [1390, 1830, 860, YEL, -4], [2010, 1790, 900, YEL, 12]].forEach(function (f) { h += bigFlame(f[0], f[1], f[2], f[3], f[4]); });
    h += '<div class="trim">';
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:120mm;display:flex;justify-content:center;align-items:center;gap:70mm"><div style="width:560mm">' + lockup(o.words, true) + '</div>' +
      (o.crestData ? '<div style="width:4mm;height:200mm;background:rgba(255,255,255,.3)"></div><div style="width:230mm;height:230mm;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden">' + crestImg(o, 184) + '</div>' : '') + '</div>';
    h += '<div class="abs o" style="left:0;width:' + W + 'mm;top:420mm;text-align:center;color:' + YEL + ';font-size:110mm;letter-spacing:.22em">WE ARE THE</div>';
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:545mm;text-align:center"><span class="o" style="display:inline-block;color:#fff;letter-spacing:-.05em;line-height:.82;white-space:nowrap" data-fit="' + (W - 2 * S + 40) + '">JESUS ARMY</span></div>';
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:1000mm;display:flex;justify-content:center;gap:40mm"><span class="o" style="background:' + RED + ';color:#fff;font-size:112mm;padding:10mm 46mm 22mm;transform:rotate(-2.5deg);display:inline-block;letter-spacing:-.02em">One family.</span><span class="o" style="background:#fff;color:' + NAVY + ';font-size:112mm;padding:10mm 46mm 22mm;transform:rotate(2deg);display:inline-block;letter-spacing:-.02em">One fire.</span></div>';
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:1250mm;text-align:center;color:#fff"><div class="o" style="font-size:76mm">“Endure hardness, as a good soldier of Jesus Christ.”</div><div class="o" style="margin-top:14mm;color:' + YEL + ';font-size:44mm;letter-spacing:.16em">2 TIMOTHY 2:3</div></div>';
    h += '</div>';
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:' + FT + 'mm;height:' + (CH - FT) + 'mm;background:' + NAVY + '"></div>';
    h += '<div class="abs o" style="left:0;width:' + CW + 'mm;top:' + (FT + 36) + 'mm;text-align:center;color:#fff;white-space:nowrap"><span style="display:inline-block;font-size:80mm" data-max="2200">' + nameHtml(o) + ' <span style="color:#8D89D6">&nbsp;·&nbsp;</span> <span style="color:#C9C7F2">' + xe(o.host + o.path) + '</span></span></div>';
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:' + (FT + 134) + 'mm;text-align:center;color:#C9C7F2;font-family:Manrope;font-weight:800;font-size:30mm;letter-spacing:.16em;white-space:nowrap">' + FULL + '</div>';
    return h;
  }
  /* ---------- 3. Photo Wall: electric blue step-and-repeat under a white welcome band ---------- */
  function photoWall(o) {
    var h = base(BLUE), cw = 560, rh = 345, rows = '', logo = lockup(o.words, true);
    for (var r = 0; r < 4; r++) for (var c = -1; c * cw < CW; c++) {
      var x = c * cw + (r % 2 ? cw / 2 : 0), y = r * rh + 860;
      rows += (r + c) % 2 ? '<div class="abs" style="left:' + (x + 50) + 'mm;top:' + y + 'mm;width:' + (cw - 100) + 'mm">' + logo + '</div>'
        : '<div class="abs o" style="left:' + x + 'mm;top:' + (y + 40) + 'mm;width:' + cw + 'mm;text-align:center;color:#fff;font-size:62mm;letter-spacing:-.01em">#JesusArmy<span style="color:' + YEL + '">.</span></div>';
    }
    h += '<div class="abs" style="left:0;top:0;width:' + CW + 'mm;height:' + CH + 'mm;overflow:hidden">' + rows + '</div>';
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:0;height:' + (BL + 760) + 'mm;background:#fff;' + SH2 + '"></div>';
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:' + (BL + 740) + 'mm;height:40mm;background:' + RED + '"></div>';
    h += '<div class="trim"><div class="abs" style="left:0;width:' + W + 'mm;top:90mm;text-align:center;color:' + NAVY + '">' +
      '<div style="display:flex;align-items:center;justify-content:center;gap:50mm"><div style="width:560mm">' + lockup(o.words) + '</div>' + (o.crestData ? '<div style="width:4mm;height:180mm;background:#E3E1F2"></div><div style="width:190mm;height:190mm;display:flex;align-items:center;justify-content:center">' + crestImg(o, 190) + '</div>' : '') + '</div>' +
      '<div class="o" style="font-size:250mm;letter-spacing:-.045em;line-height:.9;margin-top:30mm;white-space:nowrap">Welcome <span style="color:' + RED + '">Home!</span></div>' +
      '<div class="o" style="font-size:54mm;margin-top:26mm">“Behold, how good and how pleasant it is for brethren to dwell together in unity!” <span style="color:' + RED + ';font-size:36mm;letter-spacing:.14em">PSALM 133:1</span></div></div></div>';
    h += '<div class="abs" style="left:0;width:' + CW + 'mm;top:' + (FT - 140) + 'mm;height:150mm;background:' + BLUE + '"></div>';
    return h + footer(urlHtml(o), 'Your campus family.', YEL);
  }
  /* ---------- 4. Selfie Frame: the backdrop is a giant social post ---------- */
  var IC = {
    heart: '<path d="M50 88 C20 66 4 50 4 32 C4 18 15 8 28 8 C38 8 46 14 50 22 C54 14 62 8 72 8 C85 8 96 18 96 32 C96 50 80 66 50 88Z"/>',
    chat: '<path d="M50 8 C26 8 6 24 6 46 C6 58 12 68 22 75 L16 94 L38 82 C42 83 46 84 50 84 C74 84 94 68 94 46 C94 24 74 8 50 8Z"/>',
    send: '<path d="M6 46 L94 8 L62 92 L48 56 Z"/>', save: '<path d="M20 6 H80 V94 L50 72 L20 94 Z"/>' };
  function icon(k, s, col, fill) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="width:' + s + 'mm;height:' + s + 'mm;display:inline-block"><g fill="' + (fill || 'none') + '" stroke="' + col + '" stroke-width="9" stroke-linejoin="round">' + IC[k] + '</g></svg>'; }
  function selfie(o) {
    var F = 110, fw = W - 2 * F, h = base(YEL) + pattern('#FFCB3D', '#FFC233');
    h += '<div class="trim"><div class="abs" style="left:' + F + 'mm;top:' + F + 'mm;width:' + fw + 'mm;height:' + (W - 2 * F - 60) + 'mm;background:#fff;border-radius:40mm;box-shadow:0 10mm 28mm rgba(27,20,100,.25);overflow:hidden">';
    h += '<div class="abs" style="left:70mm;top:55mm;right:260mm;display:flex;align-items:center;gap:40mm"><div style="flex:none;width:200mm;height:200mm;border-radius:50%;padding:10mm;background:conic-gradient(' + RED + ',' + ORA + ',' + YEL + ',' + RED + ')"><div style="width:100%;height:100%;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center">' + b.mark('color').replace('<svg', '<svg style="width:120mm;height:auto"') + '</div></div>' +
      '<div style="white-space:nowrap"><div class="o" style="font-size:96mm;color:' + NAVY + ';letter-spacing:-.01em"><span style="display:inline-block" data-max="1500">' + xe(o.handle) + ' <span style="display:inline-block;width:62mm;height:62mm;border-radius:50%;background:' + BLUE + ';vertical-align:middle;position:relative;top:-6mm"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="width:100%;height:100%"><path d="M28 52 L44 68 L74 36" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span></div>' +
      '<div style="font-weight:700;font-size:52mm;color:#5A5690;margin-top:6mm"><span style="display:inline-block" data-max="1500">' + xe(o.place) + '</span></div></div></div>';
    h += '<div class="abs" style="right:90mm;top:120mm;display:flex;gap:22mm"><div style="width:30mm;height:30mm;border-radius:50%;background:' + NAVY + '"></div><div style="width:30mm;height:30mm;border-radius:50%;background:' + NAVY + '"></div><div style="width:30mm;height:30mm;border-radius:50%;background:' + NAVY + '"></div></div>';
    var pT = 320, pH = 1430;
    h += '<div class="abs" style="left:0;width:' + fw + 'mm;top:' + pT + 'mm;height:' + pH + 'mm;background:' + BLUE + ';overflow:hidden">' + pattern('#1F78FF', '#1F78FF', 1.6, fw, pH);
    h += bigFlame(fw - 420, 640, 980, ORA, 18) + bigFlame(fw - 260, 980, 700, YEL, 26) + bigFlame(-120, 1040, 600, YEL, -30);
    h += '<div class="abs o" style="left:0;width:' + fw + 'mm;top:80mm;text-align:center;color:#fff;font-size:230mm;letter-spacing:-.045em;line-height:.9">Found my</div>';
    h += '<div class="abs" style="left:0;width:' + fw + 'mm;top:300mm;text-align:center"><span class="o" style="display:inline-block;background:' + YEL + ';color:' + NAVY + ';font-size:230mm;letter-spacing:-.045em;line-height:.95;padding:4mm 50mm 30mm;transform:rotate(-3deg);' + SH + '">family.</span></div>';
    h += '<div class="abs" style="left:140mm;top:680mm;transform:rotate(-6deg);background:#fff;color:' + NAVY + ';border-radius:60mm;padding:20mm 50mm"><span class="o" style="font-size:66mm">Smile, family!</span></div>';
    h += '<div class="abs" style="right:140mm;top:700mm;transform:rotate(5deg);background:' + RED + ';color:#fff;border-radius:60mm;padding:20mm 50mm"><span class="o" style="font-size:66mm">#JesusArmy</span></div></div>';
    var aT = pT + pH + 50;
    h += '<div class="abs" style="left:80mm;top:' + aT + 'mm;display:flex;gap:56mm;align-items:center">' + icon('heart', 120, RED, RED) + icon('chat', 120, NAVY) + icon('send', 120, NAVY) + '</div><div class="abs" style="right:80mm;top:' + aT + 'mm">' + icon('save', 120, NAVY) + '</div>';
    h += '<div class="abs" style="left:80mm;right:80mm;top:' + (aT + 170) + 'mm;color:' + NAVY + ';font-size:62mm;line-height:1.25"><b class="o">' + xe(o.handle) + '</b> “Behold, how good and how pleasant it is for brethren to dwell together in unity!” <b style="color:' + BLUE + '">Psalm 133:1 #GBMSF</b></div>';
    h += '</div></div>';
    h += '<div class="abs o" style="left:' + BL + 'mm;width:' + W + 'mm;top:' + (BL + W - 120) + 'mm;text-align:center;color:' + NAVY + ';font-size:66mm;white-space:nowrap">' + xe(o.host + o.path) + ' <span style="color:' + RED + '">·</span> Tag us, post it!</div>';
    return h;
  }
  /* ---------- 5. Chosen: big bold words on brand red ---------- */
  function chosen(o) {
    var S = 140, h = base(RED) + pattern('#FF1A14', '#FF2A1F');
    h += '<div class="trim">';
    h += '<div class="abs" style="left:' + S + 'mm;top:150mm;width:560mm;padding:22mm 30mm;background:#fff;border-radius:10mm;transform:rotate(-2deg);' + SH + '">' + lockup(o.words) + '</div>';
    h += crest(o, W - S - 260, 140, 260, SH);
    h += '<div class="abs o" style="left:0;width:' + W + 'mm;top:470mm;text-align:center;color:' + YEL + ';font-size:70mm;letter-spacing:.2em">“BUT YE ARE A</div>';
    h += '<div class="abs" style="left:0;width:' + W + 'mm;top:560mm;text-align:center"><span class="o" style="display:inline-block;color:#fff;letter-spacing:-.05em;line-height:.82;white-space:nowrap" data-fit="' + (W - 2 * S) + '">CHOSEN</span></div>';
    h += '<div class="abs o" style="left:0;width:' + W + 'mm;top:1080mm;text-align:center;color:#fff;font-size:70mm;letter-spacing:.2em">GENERATION.” <span style="color:' + YEL + ';font-size:48mm">1 PETER 2:9</span></div>';
    var lab = function (x, y, t, bg, fg, r) { return '<div class="abs o" style="left:' + x + 'mm;top:' + y + 'mm;background:' + bg + ';color:' + fg + ';font-size:150mm;letter-spacing:-.03em;line-height:1;padding:10mm 44mm 26mm;transform:rotate(' + r + 'deg);' + SH2 + '">' + t + '</div>'; };
    h += lab(S - 60, 1300, 'LOVED.', YEL, NAVY, -5) + lab(W - S - 760, 1320, 'CALLED.', NAVY, '#fff', 4) + lab(S + 30, 1580, 'ON FIRE.', '#fff', RED, 3) + lab(W - S - 820, 1620, 'FAMILY.', BLUE, '#fff', -3);
    return h + '</div>' + footer(nameHtml(o), '#JesusArmy', null);
  }

  var TEMPLATES = [
    { key: 'family', name: 'Family Wall', note: 'White, taped labels. “We are family.”', draw: famWall },
    { key: 'army', name: 'Jesus Army', note: 'Navy with rising flames. Strong on a stage.', draw: rally },
    { key: 'photo', name: 'Photo Wall', note: 'Logo repeated, so it shows in every photo.', draw: photoWall },
    { key: 'selfie', name: 'Selfie Frame', note: 'A giant social post. Stand in the picture.', draw: selfie },
    { key: 'chosen', name: 'Chosen', note: 'Big bold words on red. 1 Peter 2:9.', draw: chosen }];

  function handleOf(c, short) {
    var ig = String((c.contact || {}).instagram || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
    if (ig) return ig.split('/').pop().replace(/^@/, '');
    return 'gbmsf_' + String(short || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  }
  /* Everything a backdrop needs: the wall banner's chapter details plus template, size and handle. */
  function dataFor(data, slug, form) {
    form = form || {};
    var o = BN.dataFor(data, slug, {}), c = (data.chapters || {})[slug] || {};
    var t = TEMPLATES.filter(function (x) { return x.key === form.template; })[0] || TEMPLATES[0];
    var p = printSize(form.size);
    var campus = String(c.campus || '').trim();
    o.template = t.key; o.draw = t.draw; o.size = LAYOUT; o.print = p;
    o.words = String(o.label || '').split(/\s+/).filter(Boolean);
    o.handle = form.handle != null && form.handle !== '' ? form.handle.replace(/^@/, '') : handleOf(c, c.shortName || slug);
    var uni = String(c.university || '').trim() || String(c.name || c.shortName || '').split(',')[0].trim();
    o.place = uni + (campus && uni.indexOf(campus) < 0 ? ', ' + campus : '');
    o.file = 'GBMSF-' + o.name.replace(/\s+/g, '-') + '-backdrop-' + t.name.replace(/\s+/g, '-') + '-' + p.ft + 'x' + p.ft + 'ft';
    return o;
  }
  window.GBMSF_BACKDROP = { TEMPLATES: TEMPLATES, SIZES: SIZES, dataFor: dataFor, printSize: printSize };
})();
