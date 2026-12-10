/* GBMSF brand: logo, lockups and brand shapes as SVG strings, built from the extracted vectors. */
(function (G) {
  'use strict';
  const B = G.BRAND_DATA;
  const C = { navy: '#1B1464', red: '#F60700', blue: '#0064FF', blueDeep: '#024AA4', yellow: '#FFD35D', orange: '#FF420C', white: '#FFFFFF' };

  /* variant: 'color' (navy + red, for light backgrounds), 'reverse' (white + red, for dark/blue),
     'white' (all white), 'navy' (all navy), 'red' (all red) */
  function recolor(fill, variant) {
    const f = String(fill).toLowerCase();
    const isRed = f === '#f60700';
    switch (variant) {
      case 'reverse': return isRed ? C.red : C.white;
      case 'white': return C.white;
      case 'navy': return C.navy;
      case 'red': return C.red;
      case 'yellow': return isRed ? C.red : C.yellow;
      default: return isRed ? C.red : C.navy;
    }
  }
  function svgWrap(w, h, inner, opts) {
    opts = opts || {};
    const pad = opts.pad || 0;
    const title = opts.title ? '<title>' + G.util.esc(opts.title) + '</title>' : '';
    const size = opts.height ? ' height="' + opts.height + '" width="' + Math.round(opts.height * (w + 2 * pad) / (h + 2 * pad)) + '"' : '';
    const cls = opts.className ? ' class="' + opts.className + '"' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (-pad) + ' ' + (-pad) + ' ' + (w + 2 * pad).toFixed(2) + ' ' + (h + 2 * pad).toFixed(2) + '"' + size + cls + (opts.title ? ' role="img" aria-label="' + G.util.esc(opts.title) + '"' : ' aria-hidden="true"') + '>' + title + inner + '</svg>';
  }
  function groupSvg(group, variant, opts) {
    const inner = group.paths.map((p) => '<path fill="' + recolor(p.fill, variant) + '" d="' + p.d + '"/>').join('');
    return svgWrap(group.w, group.h, inner, opts);
  }

  const mark = (variant, opts) => groupSvg(B.mark, variant, Object.assign({ title: 'GBMSF' }, opts));
  const horizontal = (variant, opts) => groupSvg(B.horizontal, variant, Object.assign({ title: "Grace Bible Mission Students' Fellowship" }, opts));
  const stacked = (variant, opts) => groupSvg(B.stacked, variant, Object.assign({ title: "Grace Bible Mission Students' Fellowship" }, opts));
  const flame = (color, opts) => svgWrap(B.flame.w, B.flame.h, '<path fill="' + (color || C.red) + '" d="' + B.flame.paths[0].d + '"/>', opts);
  const flameBig = (color, opts) => svgWrap(B.flameBig.w, B.flameBig.h, '<path fill="' + (color || C.red) + '" d="' + B.flameBig.paths[0].d + '"/>', opts);

  /* Set a line of capitals using the brand's own glyphs. Letters the deck never used fall back to the web font. */
  function setLine(text, table, cap, tracking, fill, space) {
    let x = 0; const parts = []; let missing = false;
    const s = cap / 100;
    String(text).toUpperCase().replace(/\s+/g, ' ').trim().split('').forEach((ch, idx, arr) => {
      if (ch === ' ') { x += cap * (space == null ? 0.62 : space); return; }
      const ch2 = ch === '’' ? "'" : ch;
      const g = table[ch2];
      if (g) {
        parts.push('<path fill="' + fill + '" transform="translate(' + x.toFixed(2) + ' 0) scale(' + s.toFixed(4) + ')" d="' + g.d + '"/>');
        x += g.w * s + (idx < arr.length - 1 ? cap * tracking : 0);
      } else {
        missing = true;
        const w = cap * 0.78;
        parts.push('<text x="' + (x + w / 2).toFixed(2) + '" y="' + cap.toFixed(2) + '" font-family="Outfit Variable, Outfit, sans-serif" font-weight="600" font-size="' + (cap * 1.38).toFixed(2) + '" text-anchor="middle" fill="' + fill + '">' + G.util.esc(ch) + '</text>');
        x += w + cap * tracking;
      }
    });
    return { svg: parts.join(''), width: x, missing };
  }

  /* Word gap in chapter sub-labels, as set in the brand deck (0.55 cap between words, less the letter tracking) */
  const SUB_SPACE = 0.35;
  /* Chapter lockup: "GBMSF" + red sub-label: the university short name, plus the campus when the
     university has more than one ("UNIOSUN OSOGBO", "LAUTECH"), as in the brand deck. */
  function chapterLockup(label, variant, opts) {
    const c = B.campus;
    const navy = recolor('#1b1464', variant), red = recolor('#f60700', variant);
    let inner = '<path fill="' + navy + '" d="' + c.mark.shield + '"/><path fill="' + red + '" d="' + c.mark.flame + '"/>';
    inner += c.gbmsf.map((d) => '<path fill="' + navy + '" d="' + d + '"/>').join('');
    const line = setLine(label, B.small, c.subCap, 0.2, red, SUB_SPACE);
    inner += '<g transform="translate(' + c.subX + ' ' + c.subTop + ')">' + line.svg + '</g>';
    const w = Math.max(c.gbmsfRight, c.subX + line.width);
    return svgWrap(w, c.mark.h, inner, Object.assign({ title: 'GBMSF ' + label }, opts));
  }
  /* Stacked chapter lockup (mark on top, centred text), as on the merch pages of the deck */
  function chapterLockupStacked(label, variant, opts) {
    const c = B.campus;
    const navy = recolor('#1b1464', variant), red = recolor('#f60700', variant);
    const word = setLine('GBMSF', B.big, 39.4, 0.09, navy);
    const sub = setLine(label, B.small, 13.86, 0.2, red, SUB_SPACE);
    const W = Math.max(word.width, sub.width, c.mark.w);
    const mx = (W - c.mark.w) / 2;
    let inner = '<g transform="translate(' + mx.toFixed(2) + ' 0)"><path fill="' + navy + '" d="' + c.mark.shield + '"/><path fill="' + red + '" d="' + c.mark.flame + '"/></g>';
    const y1 = c.mark.h + 18;
    inner += '<g transform="translate(' + ((W - word.width) / 2).toFixed(2) + ' ' + y1 + ')">' + word.svg + '</g>';
    inner += '<g transform="translate(' + ((W - sub.width) / 2).toFixed(2) + ' ' + (y1 + 39.4 + 12) + ')">' + sub.svg + '</g>';
    return svgWrap(W, y1 + 39.4 + 12 + 13.86, inner, Object.assign({ title: 'GBMSF ' + label }, opts));
  }

  /* Photo frame in the logo's shield silhouette (cross filled in), as on the "Photo Speaks" page of the deck */
  function shieldClipDef(id) {
    const s = B.shield; const sx = 1 / s.w, sy = 1 / s.h;
    const t = ' transform="scale(' + sx.toFixed(6) + ' ' + sy.toFixed(6) + ')"';
    return '<clipPath id="' + (id || 'shield-clip') + '" clipPathUnits="objectBoundingBox">' +
      '<path' + t + ' d="' + s.paths[0].d + '"/><rect' + t + ' x="63.3" y="36.9" width="19.9" height="109.6"/><rect' + t + ' x="35" y="65.5" width="75.4" height="20.6"/></clipPath>';
  }
  const shieldRatio = B.shield.w / B.shield.h;

  /* Data URI of a small tile, for CSS background patterns */
  function patternTile(kind, colors) {
    colors = colors || {};
    let svg;
    if (kind === 'flames') {
      const f = B.flame.paths[0].d;
      svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><g fill="' + (colors.fg || C.red) + '"><path transform="translate(15 10) scale(.7)" d="' + f + '"/><path transform="translate(75 70) scale(.7)" d="' + f + '"/></g></svg>';
    } else { // marks
      const m = B.mark.paths;
      svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><g transform="translate(10 6) scale(.42)"><path fill="' + (colors.fg || C.white) + '" d="' + m[0].d + '"/><path fill="' + (colors.flame || colors.fg || C.white) + '" d="' + m[1].d + '"/></g><g transform="translate(110 106) scale(.42)"><path fill="' + (colors.fg || C.white) + '" d="' + m[0].d + '"/><path fill="' + (colors.flame || colors.fg || C.white) + '" d="' + m[1].d + '"/></g></svg>';
    }
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  G.brand = { C, mark, horizontal, stacked, flame, flameBig, chapterLockup, chapterLockupStacked, shieldClipDef, shieldRatio, patternTile, setLine };
})((typeof globalThis !== 'undefined' ? globalThis : self).GBMSF = (typeof globalThis !== 'undefined' ? globalThis : self).GBMSF || {});
