# GBMSF website

The website of **Grace Bible Mission Students' Fellowship** (GBMSF): a fast static site hosted free on GitHub Pages, with a no-code console for updating it.

- **Live site:** https://gbmsf.org
- **Console:** double-click `Open GBMSF Console (Windows).bat` or `Open GBMSF Console (Mac).command`, or visit `/admin/` on the live site.
- **How to manage the site:** [docs/GUIDE.md](docs/GUIDE.md)
- **Photos needed:** [docs/SHOT-LIST.md](docs/SHOT-LIST.md)
- **Blog ideas per campus:** [docs/BLOG-TOPICS.md](docs/BLOG-TOPICS.md)
- **Scan & Discover posters:** [docs/SCAN.md](docs/SCAN.md)

## How it works

```
content/          ← everything editable (JSON + Markdown). The console edits these files.
  settings.json   site name, address, socials, family links
  about.json      vision, pillars, structure, membership, Articles of Faith
  leadership.json National Coordinators + national executives by academic session
  events.json     national and chapter events
  chapters/*.json one file per chapter: venue, map, meetings, services, break, executives
  posts/*.md      blog posts (front matter + Markdown)
  scan/           Scan & Discover: scan.json (gospel path, form, sheet link), questions/*.json, campuses/*.json
  media/          uploaded photos
src/core/         the site engine (plain JavaScript, no npm packages). Runs in Node to build
                  the site and in the browser for the console's live preview.
src/assets/       design system: tokens.css, gbmsf.css, fonts, site.js
admin/            the console (opens straight from the folder, nothing to install)
.github/workflows GitHub Actions: build + deploy on every change and every night at 00:05 WAT
```

Build locally (optional, needs Node 18+): `node src/build.js` → `_site/`.
If Google Chrome is installed, the build also renders PNG logos and share images.

The logo vectors in `src/core/brand-data.js` were extracted directly from the Team C6 brand deck PDF, so they are the original artwork, not a redraw.

## Making update files

The site owner installs changes from the console (**Updates**), so nobody needs direct repository access to ship a change.

```sh
node tools/make-update.js --full --version 1.0.0 --out dist/gbmsf-website-install-1.0.0.gbmsf
node tools/make-update.js --since v1.0.0 --version 1.1.0 --title "What changed" --notes notes.md
```

Add `--no-content` to ship code only. Each changed file records the blob it was based on, so the console flags files the owner edited in the meantime. Tag each released version (`git tag v1.1.0`).
