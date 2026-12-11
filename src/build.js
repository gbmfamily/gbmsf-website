#!/usr/bin/env node
/* Builds the static site into _site/.  Usage: node src/build.js [--out _site] [--no-images]
   No npm packages needed. If Google Chrome is installed (it is on GitHub's build machines),
   it also renders PNG logos and social share images. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const OUT = path.resolve(ROOT, args.includes('--out') ? args[args.indexOf('--out') + 1] : '_site');
const NO_IMAGES = args.includes('--no-images');

['util', 'icons', 'brand-data', 'brand', 'calendar', 'people', 'model', 'components', 'qr', 'scan', 'pages'].forEach((f) => require('./core/' + f + '.js'));
const G = globalThis.GBMSF;

const readJson = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { if (fs.existsSync(p)) { console.error('✖ Could not read ' + path.relative(ROOT, p) + ': ' + e.message); process.exit(1); } return fallback; } };
const C = path.join(ROOT, 'content');
const raw = {
  settings: readJson(path.join(C, 'settings.json'), {}),
  about: readJson(path.join(C, 'about.json'), {}),
  leadership: readJson(path.join(C, 'leadership.json'), {}),
  people: readJson(path.join(C, 'people.json'), { people: [] }),
  events: readJson(path.join(C, 'events.json'), { events: [] }),
  links: readJson(path.join(C, 'links.json'), { links: [] }),
  scan: (function () { // Scan & Discover: content/scan/scan.json + questions/*.json + campuses/*.json
    const D = path.join(C, 'scan'), list = (sub) => fs.existsSync(path.join(D, sub)) ? fs.readdirSync(path.join(D, sub)).filter((f) => f.endsWith('.json')).map((f) => Object.assign({ slug: f.replace(/\.json$/, '') }, readJson(path.join(D, sub, f)))) : [];
    return { settings: readJson(path.join(D, 'scan.json'), {}), questions: list('questions'), campuses: list('campuses') };
  })(),
  chapters: fs.readdirSync(path.join(C, 'chapters')).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(C, 'chapters', f))),
  resources: fs.existsSync(path.join(C, 'resources')) ? fs.readdirSync(path.join(C, 'resources')).filter((f) => f.endsWith('.json')).map((f) => Object.assign({ slug: f.replace(/\.json$/, '') }, readJson(path.join(C, 'resources', f)))) : [],
  posts: fs.readdirSync(path.join(C, 'posts')).filter((f) => f.endsWith('.md')).map((f) => { const fm = G.util.parseFrontMatter(fs.readFileSync(path.join(C, 'posts', f), 'utf8')); fm.data.slug = fm.data.slug || f.replace(/\.md$/, ''); return fm; })
};

const version = crypto.createHash('md5').update(['tokens.css', 'gbmsf.css', 'hymns.css', 'site.js', 'hymns.js'].map((f) => { try { return fs.readFileSync(path.join(ROOT, 'src/assets', f.endsWith('.js') ? 'js' : 'css', f)); } catch (e) { return ''; } }).join('')).digest('hex').slice(0, 8);
const result = G.buildSite(raw, { version });

function write(rel, data) { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); }
function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    e.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
copyDir(path.join(ROOT, 'src/assets'), path.join(OUT, 'assets'));
copyDir(path.join(C, 'media'), path.join(OUT, 'media'));
// The console (admin) and the engine it uses for previews
copyDir(path.join(ROOT, 'admin'), path.join(OUT, 'admin'));
copyDir(path.join(ROOT, 'src/core'), path.join(OUT, 'admin/engine'));
{ // hosted console: point at the published copies of the engine and styles
  const ai = path.join(OUT, 'admin/index.html');
  fs.writeFileSync(ai, fs.readFileSync(ai, 'utf8').replace(/\.\.\/src\/core\//g, 'engine/').replace(/\.\.\/src\/assets\//g, '../assets/').replace('<script src="admin.js">', '<script src="snapshot.js"></script><script src="admin.js">'));
  // read-only snapshot of the content, for the console's demo mode
  const snap = {};
  (function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'media') walk(p); } else if (/\.(json|md)$/.test(e.name)) snap[path.relative(ROOT, p).split(path.sep).join('/')] = fs.readFileSync(p, 'utf8'); } })(C);
  fs.writeFileSync(path.join(OUT, 'admin/snapshot.js'), 'window.GBMSF_SNAPSHOT=' + JSON.stringify(snap) + ';\n');
  // Each file gets ?v=<its fingerprint>, so after an update the browser never mixes old and new console files
  fs.writeFileSync(ai, fs.readFileSync(ai, 'utf8').replace(/(<(?:script|link)\b[^>]*?\s(?:src|href)=")([^"?#:]+\.(?:js|css))"/g, (all, pre, rel) => {
    const f = path.join(OUT, 'admin', rel);
    return fs.existsSync(f) ? pre + rel + '?v=' + crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex').slice(0, 10) + '"' : all;
  }));
}
Object.entries(result.files).forEach(([rel, data]) => write(rel, data));

/* ---------- PNGs via headless Chrome (optional) ---------- */
function findChrome() {
  const c = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'];
  return c.find((p) => p && fs.existsSync(p));
}
const chrome = !NO_IMAGES && findChrome();
let pngCount = 0, pdfCount = 0;
if (chrome) {
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'gbmsf-'));
  const fontCss = fs.readFileSync(path.join(ROOT, 'src/assets/css/tokens.css'), 'utf8').replace(/url\(\.\.\/fonts\//g, 'url(file://' + path.join(ROOT, 'src/assets/fonts').replace(/\\/g, '/') + '/');
  const shot = (html, outRel, w, h, transparent) => {
    const f = path.join(tmp, 'p' + (pngCount++) + '.html');
    fs.writeFileSync(f, html);
    const out = path.join(OUT, outRel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    try {
      execFileSync(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=' + w + ',' + h, transparent ? '--default-background-color=00000000' : '--default-background-color=ffffffff', '--screenshot=' + out, 'file://' + f], { stdio: 'ignore', timeout: 30000 });
    } catch (e) { console.warn('  ! could not render ' + outRel); }
  };
  const brandCss = result.files['assets/css/brand.css'];
  const svgPage = (svg, w, h, bg) => '<!doctype html><html><head><style>html,body{margin:0;width:' + w + 'px;height:' + h + 'px;overflow:hidden;background:' + (bg || 'transparent') + '}div{width:100%;height:100%;display:grid;place-items:center}svg{width:' + (w * 0.9) + 'px;height:' + (h * 0.9) + 'px}</style></head><body><div>' + svg + '</div></body></html>';
  const B = G.brand;
  shot(svgPage(B.mark('color'), 1000, 1000), 'brand/gbmsf-mark.png', 1000, 1000, true);
  shot(svgPage(B.mark('reverse'), 1000, 1000), 'brand/gbmsf-mark-white.png', 1000, 1000, true);
  shot(svgPage(B.horizontal('color'), 2000, 840), 'brand/gbmsf-horizontal.png', 2000, 840, true);
  shot(svgPage(B.horizontal('reverse'), 2000, 840), 'brand/gbmsf-horizontal-white.png', 2000, 840, true);
  shot(svgPage(B.stacked('color'), 1200, 1280), 'brand/gbmsf-stacked.png', 1200, 1280, true);
  shot(svgPage(B.stacked('reverse'), 1200, 1280), 'brand/gbmsf-stacked-white.png', 1200, 1280, true);
  result.model.chapters.forEach((c) => shot(svgPage(B.chapterLockup(c.label, 'color'), 1600, 700), 'brand/chapters/' + c.slug + '.png', 1600, 700, true));
  shot(svgPage(B.mark('reverse', { pad: 30 }), 512, 512, '#1B1464'), 'icon-512.png', 512, 512);
  shot(svgPage(B.mark('reverse', { pad: 30 }), 192, 192, '#1B1464'), 'icon-192.png', 192, 192);
  shot(svgPage(B.mark('reverse', { pad: 26 }), 180, 180, '#1B1464'), 'apple-touch-icon.png', 180, 180);
  // PNG fallback (Safari and older browsers): white mark on a rounded navy tile, clear on light and dark tabs
  const tile = (px, pad) => '<!doctype html><html><head><style>html,body{margin:0;width:' + px + 'px;height:' + px + 'px;overflow:hidden;background:transparent}div{width:100%;height:100%;box-sizing:border-box;padding:' + pad + 'px;border-radius:' + Math.round(px * .22) + 'px;background:#1B1464;display:grid;place-items:center}svg{width:100%;height:100%}</style></head><body><div>' + B.mark('reverse') + '</div></body></html>';
  shot(tile(32, 3), 'favicon-32.png', 32, 32, true);
  // Search-result icons (Google wants a square, multiple of 48px): full navy square, mark large enough to fill Google's round crop
  const gIcon = (px) => '<!doctype html><html><head><style>html,body{margin:0;width:' + px + 'px;height:' + px + 'px;overflow:hidden;background:#1B1464}div{width:100%;height:100%;display:grid;place-items:center}svg{width:' + Math.round(px * .7) + 'px;height:' + Math.round(px * .7) + 'px}</style></head><body><div>' + B.mark('reverse') + '</div></body></html>';
  [48, 96, 192].forEach((px) => shot(gIcon(px), 'favicon-' + px + '.png', px, px));
  // favicon.ico at the root (crawlers and old browsers ask for it): an ICO wrapping the 48px PNG
  try {
    const png = fs.readFileSync(path.join(OUT, 'favicon-48.png'));
    const ico = Buffer.alloc(22); ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
    ico.writeUInt8(48, 6); ico.writeUInt8(48, 7); ico.writeUInt8(0, 8); ico.writeUInt8(0, 9); ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(png.length, 14); ico.writeUInt32LE(22, 18);
    fs.writeFileSync(path.join(OUT, 'favicon.ico'), Buffer.concat([ico, png]));
  } catch (e) { console.warn('  ! could not make favicon.ico'); }
  const extra = G.buildSite(raw, { version, ogCss: fontCss + brandCss });
  Object.entries(extra.ogCards).forEach(([k, html]) => shot(html, 'assets/og/' + k + '.png', 1200, 630));
  // Branded PDFs of resources written in the console
  const fileRoot = 'file://' + OUT.replace(/\\/g, '/');
  Object.entries(extra.prints || {}).forEach(([slug, html]) => {
    const f = path.join(tmp, 'r-' + slug + '.html');
    fs.writeFileSync(f, html.replace(/(src|href)="\/(?!\/)/g, '$1="' + fileRoot + '/'));
    const out = path.join(OUT, 'resources', slug, slug + '.pdf');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    try {
      execFileSync(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw', '--virtual-time-budget=5000', '--print-to-pdf=' + out, 'file://' + f], { stdio: 'ignore', timeout: 60000 });
      pdfCount++;
    } catch (e) { console.warn('  ! could not make the PDF for ' + slug); }
  });
  fs.rmSync(tmp, { recursive: true, force: true });
} else if (!NO_IMAGES) {
  console.warn('  (Chrome not found: skipped PNG logos and share images. They are made automatically when the site builds on GitHub.)');
}

const pages = result.pages.length;
console.log('✔ Built ' + pages + ' pages' + (pngCount ? ' and ' + pngCount + ' images' : '') + (pdfCount ? ' and ' + pdfCount + ' PDFs' : '') + ' into ' + path.relative(ROOT, OUT) + '/  (today in Lagos: ' + result.model.today + ')');
