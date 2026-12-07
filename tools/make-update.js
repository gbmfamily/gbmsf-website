#!/usr/bin/env node
/*
 * Makes a GBMSF update file (.gbmsf) that the console's Updates page installs.
 *
 *   node tools/make-update.js --full --version 1.0.0 --title "The whole website"
 *   node tools/make-update.js --since v1.0.0 --version 1.1.0 --title "New events page" --notes notes.md
 *
 * --since <git ref>  include only files changed since that ref (each carries the
 *                    blob it was based on, so the console can spot local edits)
 * --full             include every tracked file (first install, or a repair)
 * --no-content       leave out content/ (so a code update never touches posts, people, etc.)
 * --out <file>       where to write (default: dist/gbmsf-<version>.gbmsf)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const root = path.resolve(__dirname, '..');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });

const version = opt('version');
if (!version || version === true) { console.error('Give --version, e.g. --version 1.1.0'); process.exit(1); }
const full = !!opt('full', false);
const since = opt('since');
if (!full && (!since || since === true)) { console.error('Give --full or --since <git ref>'); process.exit(1); }
const skipContent = !!opt('no-content', false);
const skip = (p) => p.startsWith('_site/') || p.startsWith('dist/') || p.startsWith('.git/') || (skipContent && p.startsWith('content/'));

const TEXT = /\.(js|json|md|html|css|svg|txt|yml|yaml|xml|bat|command|sh|gitignore)$|^(CNAME|README|\.gitignore)$/i;
const modeOf = (p) => { try { return git('ls-files', '-s', '--', p).split(' ')[0] || '100644'; } catch (e) { return '100644'; } };
function entry(p, base) {
  const buf = fs.readFileSync(path.join(root, p));
  const text = TEXT.test(path.basename(p)) && !buf.includes(0);
  const e = text ? { content: buf.toString('utf8'), encoding: 'utf-8' } : { content: buf.toString('base64'), encoding: 'base64' };
  const m = modeOf(p); if (m === '100755') e.mode = m;
  if (base) e.base = base;
  return e;
}

const files = {}; const del = [];
if (full) {
  git('ls-files', '-z').split('\0').filter(Boolean).filter((p) => !skip(p)).forEach((p) => { files[p] = entry(p); });
} else {
  git('diff', '--name-status', '--no-renames', since, '--').trim().split('\n').filter(Boolean).forEach((line) => {
    const [st, p] = line.split('\t');
    if (skip(p)) return;
    if (st === 'D') { del.push(p); return; }
    let base; try { base = execFileSync('git', ['rev-parse', since + ':' + p], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { base = undefined; }
    files[p] = entry(p, base);
  });
}
let notes = opt('notes', '');
if (notes && notes !== true && fs.existsSync(notes)) notes = fs.readFileSync(notes, 'utf8');
const pkg = {
  format: 'gbmsf-update', version, full,
  title: opt('title', full ? 'The whole website' : 'Update ' + version),
  notes: notes === true ? '' : notes,
  created: new Date().toISOString(),
  requires: full ? undefined : (opt('requires') || undefined),
  files, delete: del,
};
const out = opt('out', path.join(root, 'dist', 'gbmsf-' + version + '.gbmsf'));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(pkg));
console.log('Wrote ' + out + ': ' + Object.keys(files).length + ' files, ' + del.length + ' removals, ' + (fs.statSync(out).size / 1024 / 1024).toFixed(2) + ' MB');
