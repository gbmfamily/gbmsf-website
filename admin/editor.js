/* GBMSF Console: full-page visual editor for blog posts and resources.
   Content is still stored as the same simple Markdown, so the website and PDFs are unchanged.
   Blocks: section (#), heading (##), subheading (###), paragraph, bulleted / numbered list,
   scripture quote, photo, YouTube video, page break (---). */
(function () {
  'use strict';
  var U = window.GBMSF.util;

  /* ---------- Markdown <-> blocks ---------- */
  var BLOCK_TAGS = { section: 'h2', heading: 'h3', sub: 'h4', p: 'p', ul: 'ul', ol: 'ol', quote: 'blockquote' };
  var TYPES = [
    { t: 'p', label: 'Paragraph', icon: '¶', hint: 'Plain text' },
    { t: 'section', label: 'Section', icon: '§', hint: 'Main part: new page in the PDF, listed in contents', resOnly: true },
    { t: 'heading', label: 'Heading', icon: 'H', hint: 'A heading inside a section' },
    { t: 'sub', label: 'Small heading', icon: 'h', hint: 'A smaller heading' },
    { t: 'ul', label: 'Bulleted list', icon: '•', hint: 'Points with bullets' },
    { t: 'ol', label: 'Numbered list', icon: '1.', hint: 'Steps or numbered points' },
    { t: 'quote', label: 'Scripture or quote', icon: '❝', hint: 'A highlighted verse or quotation' },
    { t: 'img', label: 'Photo', icon: '🖼', hint: 'Upload or choose a photo' },
    { t: 'video', label: 'YouTube video', icon: '▶', hint: 'Paste a YouTube link' },
    { t: 'hr', label: 'Page break', icon: '—', hint: 'A divider; starts a new page in the PDF' }
  ];
  function typeInfo(t) { for (var i = 0; i < TYPES.length; i++) if (TYPES[i].t === t) return TYPES[i]; return TYPES[0]; }

  function mdToBlocks(md, media) {
    var map = {};
    var html = U.markdown(md || '', { media: function (src) { var u = media(src); map[u] = src; return u; } });
    var box = document.createElement('div'); box.innerHTML = html;
    var out = [];
    Array.prototype.forEach.call(box.children, function (n) {
      var tag = n.tagName.toLowerCase();
      if (tag === 'h2') out.push({ t: 'section', html: n.innerHTML });
      else if (tag === 'h3') out.push({ t: 'heading', html: n.innerHTML });
      else if (/^h[4-6]$/.test(tag)) out.push({ t: 'sub', html: n.innerHTML });
      else if (tag === 'hr') out.push({ t: 'hr' });
      else if (tag === 'ul' || tag === 'ol') out.push({ t: tag, items: Array.prototype.map.call(n.children, function (li) { return li.innerHTML; }) });
      else if (tag === 'blockquote') out.push({ t: 'quote', html: Array.prototype.map.call(n.children, function (c) { return c.tagName === 'P' ? c.innerHTML : c.outerHTML; }).join('<br><br>') || n.innerHTML });
      else if (tag === 'pre') out.push({ t: 'code', text: n.textContent });
      else if (tag === 'div' && n.classList.contains('embed')) { var f = n.querySelector('iframe'); var id = f ? (f.getAttribute('src') || '').split('/embed/')[1] : ''; out.push({ t: 'video', url: id ? 'https://youtu.be/' + id : '' }); }
      else if (tag === 'p') {
        var only = n.children.length === 1 && n.children[0].tagName === 'IMG' && !n.textContent.trim();
        if (only) { var im = n.children[0]; out.push({ t: 'img', src: map[im.getAttribute('src')] || im.getAttribute('src'), alt: im.getAttribute('alt') || '' }); }
        else out.push({ t: 'p', html: n.innerHTML });
      } else out.push({ t: 'p', html: n.innerHTML });
    });
    return out;
  }

  // Inline HTML (from the editor) -> Markdown
  function inlineMd(node, media) {
    var s = '';
    Array.prototype.forEach.call(node.childNodes, function (c) {
      if (c.nodeType === 3) { s += c.nodeValue.replace(/ /g, ' '); return; }
      if (c.nodeType !== 1) return;
      var tag = c.tagName.toLowerCase(), inner = inlineMd(c, media);
      if (tag === 'b' || tag === 'strong') s += wrap(inner, '**');
      else if (tag === 'i' || tag === 'em') s += wrap(inner, '*');
      else if (tag === 'code') s += '`' + c.textContent + '`';
      else if (tag === 'br') s += '  \n';
      else if (tag === 'a') { var href = c.getAttribute('data-href') || c.getAttribute('href') || ''; s += href ? '[' + inner + '](' + href + ')' : inner; }
      else if (tag === 'img') s += '![' + (c.getAttribute('alt') || '') + '](' + (c.getAttribute('data-src') || c.getAttribute('src')) + ')';
      else if (tag === 'span' && c.style && /bold|[6-9]00/.test(c.style.fontWeight || '')) s += wrap(inner, '**');
      else if (tag === 'span' && c.style && c.style.fontStyle === 'italic') s += wrap(inner, '*');
      else if (tag === 'div' || tag === 'p') s += (s && !/\n$/.test(s) ? '  \n' : '') + inner;
      else s += inner;
    });
    return s;
  }
  function wrap(inner, m) {
    if (!inner.trim()) return inner;
    var lead = inner.match(/^\s*/)[0], trail = inner.match(/\s*$/)[0];
    return lead + m + inner.trim() + m + trail;
  }
  function htmlToInlineMd(html) { var d = document.createElement('div'); d.innerHTML = html || ''; return inlineMd(d).replace(/[ \t]+\n/g, function (x) { return /  \n$/.test(x) ? '  \n' : '\n'; }).replace(/(  \n)+$/, '').trim(); }

  function blocksToMd(blocks) {
    var parts = [];
    blocks.forEach(function (b) {
      var one = function (prefix) { var t = htmlToInlineMd(b.html).replace(/\s*\n\s*/g, ' '); return t ? prefix + t : ''; };
      var md = '';
      if (b.t === 'section') md = one('# ');
      else if (b.t === 'heading') md = one('## ');
      else if (b.t === 'sub') md = one('### ');
      else if (b.t === 'hr') md = '---';
      else if (b.t === 'code') md = '```\n' + (b.text || '') + '\n```';
      else if (b.t === 'img') md = b.src ? '![' + (b.alt || '').replace(/[\[\]]/g, '') + '](' + b.src + ')' : '';
      else if (b.t === 'video') md = (b.url || '').trim();
      else if (b.t === 'ul' || b.t === 'ol') md = (b.items || []).map(function (it) { return htmlToInlineMd(it).replace(/\s*\n\s*/g, ' '); }).filter(Boolean).map(function (t, i) { return (b.t === 'ul' ? '- ' : (i + 1) + '. ') + t; }).join('\n');
      else if (b.t === 'quote') md = htmlToInlineMd(b.html).split(/\n/).map(function (l) { return '> ' + l.replace(/ {2}$/, ''); }).join('\n').replace(/^> $/gm, '>');
      else md = htmlToInlineMd(b.html);
      if (md) parts.push(md);
    });
    return parts.join('\n\n') + (parts.length ? '\n' : '');
  }

  /* ---------- Paste cleaning ---------- */
  function pastedToMd(html) {
    var d = document.createElement('div'); d.innerHTML = html;
    d.querySelectorAll('style,script,meta,link,title,xml,o\\:p').forEach(function (n) { n.remove(); });
    var out = [];
    function walk(n) {
      Array.prototype.forEach.call(n.children, function (c) {
        var tag = c.tagName.toLowerCase(), txt = c.textContent.replace(/\s+/g, ' ').trim();
        if (/^h1$/.test(tag)) { if (txt) out.push('# ' + inlineMd(c).replace(/\s+/g, ' ').replace(/\*+/g, '').trim()); }
        else if (/^h2$/.test(tag)) { if (txt) out.push('## ' + inlineMd(c).replace(/\s+/g, ' ').replace(/\*+/g, '').trim()); }
        else if (/^h[3-6]$/.test(tag)) { if (txt) out.push('### ' + inlineMd(c).replace(/\s+/g, ' ').replace(/\*+/g, '').trim()); }
        else if (tag === 'ul' || tag === 'ol') out.push(Array.prototype.map.call(c.querySelectorAll(':scope > li'), function (li, i) { return (tag === 'ul' ? '- ' : (i + 1) + '. ') + inlineMd(li).replace(/\s+/g, ' ').trim(); }).join('\n'));
        else if (tag === 'blockquote') out.push(inlineMd(c).split('\n').map(function (l) { return '> ' + l.trim(); }).join('\n'));
        else if (tag === 'p' || tag === 'li') { var t = inlineMd(c).replace(/[ \t]+/g, ' ').trim(); if (t) out.push(/^MsoListParagraph/.test(c.className) ? '- ' + t.replace(/^[·•o§\-\d.)\s]+/, '') : t); }
        else if (tag === 'table') { c.querySelectorAll('tr').forEach(function (tr) { var t = Array.prototype.map.call(tr.children, function (td) { return td.textContent.replace(/\s+/g, ' ').trim(); }).filter(Boolean).join(' · '); if (t) out.push(t); }); }
        else if (tag === 'hr') out.push('---');
        else if (c.children.length && /^(div|section|article|body|main|span|font|center)$/.test(tag) && c.querySelector('p,h1,h2,h3,h4,ul,ol,blockquote,div,table')) walk(c);
        else if (txt) out.push(inlineMd(c).replace(/[ \t]+/g, ' ').trim());
      });
    }
    walk(d);
    return out.join('\n\n').replace(/\*\*\s*\*\*/g, '');
  }

  /* ---------- Helpers ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v; else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null || c === false) continue; (Array.isArray(c) ? c : [c]).forEach(function (x) { if (x != null) el.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); }); }
    return el;
  }
  function caretAtStart(el) { var s = window.getSelection(); if (!s.rangeCount) return false; var r = s.getRangeAt(0); if (!r.collapsed) return false; var pre = document.createRange(); pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset); return pre.toString().length === 0 && !pre.cloneContents().querySelector('img,br'); }
  function caretAtEnd(el) { var s = window.getSelection(); if (!s.rangeCount) return false; var r = s.getRangeAt(0); var post = document.createRange(); post.selectNodeContents(el); post.setStart(r.endContainer, r.endOffset); return post.toString().length === 0; }
  function placeCaret(el, atEnd) { el.focus(); var r = document.createRange(); r.selectNodeContents(el); r.collapse(!atEnd); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
  function cleanInline(html) {
    // keep only b/strong/i/em/a/br/code, drop styles
    var d = document.createElement('div'); d.innerHTML = html;
    (function clean(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType !== 1) return;
        clean(c);
        var tag = c.tagName.toLowerCase();
        if (/^(b|strong|i|em|a|br|code)$/.test(tag)) { Array.prototype.slice.call(c.attributes).forEach(function (a) { if (!(tag === 'a' && a.name === 'href')) c.removeAttribute(a.name); }); return; }
        if (tag === 'span' && /bold|[6-9]00/.test(c.style.fontWeight || '')) { var b = document.createElement('b'); while (c.firstChild) b.appendChild(c.firstChild); c.replaceWith(b); return; }
        if (tag === 'span' && c.style.fontStyle === 'italic') { var i = document.createElement('i'); while (c.firstChild) i.appendChild(c.firstChild); c.replaceWith(i); return; }
        if (/^(div|p)$/.test(tag) && c.previousSibling) c.before(document.createElement('br'));
        while (c.firstChild) c.before(c.firstChild); c.remove();
      });
    })(d);
    return d.innerHTML;
  }

  /* ---------- The editor ---------- */
  function open(o) {
    var blocks = mdToBlocks(o.value || '', o.media);
    if (!blocks.length) blocks.push({ t: 'p', html: '' });
    var sections = !!o.sections, lastMd = o.value || '', timer = null, mdMode = false, slashFor = null;

    var $status = h('span', { class: 've-status' }, 'All changes kept');
    var $count = h('span', { class: 've-count' });
    var $canvas = h('div', { class: 've-canvas prose' });
    var $outline = h('nav', { class: 've-outline' });
    var $md = h('textarea', { class: 've-md', spellcheck: 'false' });
    var $menu = h('div', { class: 've-menu', hidden: true });
    var $sel = h('div', { class: 've-sel', hidden: true },
      h('button', { type: 'button', title: 'Bold (Ctrl+B)', onmousedown: function (e) { e.preventDefault(); document.execCommand('bold'); changed(); } }, h('b', null, 'B')),
      h('button', { type: 'button', title: 'Italic (Ctrl+I)', onmousedown: function (e) { e.preventDefault(); document.execCommand('italic'); changed(); } }, h('i', null, 'I')),
      h('button', { type: 'button', title: 'Link', onmousedown: function (e) { e.preventDefault(); var u = prompt('Paste the link address (for example https://gbmsf.org/events/)'); if (u) { document.execCommand('createLink', false, u.trim()); changed(); } } }, 'Link'),
      h('button', { type: 'button', title: 'Remove formatting', onmousedown: function (e) { e.preventDefault(); document.execCommand('unlink'); document.execCommand('removeFormat'); changed(); } }, 'Clear'));

    var $root = h('div', { class: 've', role: 'dialog', 'aria-label': 'Editor' },
      h('header', { class: 've-top' },
        h('button', { type: 'button', class: 've-done', onclick: close }, '← Done'),
        h('div', { class: 've-title' }, h('small', null, o.kind || 'Editing'), h('b', null, o.title || 'Untitled')),
        h('div', { class: 've-tools' }, $count, $status,
          h('button', { type: 'button', class: 've-ghost ve-outbtn', onclick: function () { $root.classList.toggle('show-outline'); } }, 'Outline'),
          h('button', { type: 'button', class: 've-ghost ve-mdbtn', onclick: toggleMd, title: 'For advanced users: edit the raw text' }, 'Markdown'),
          o.preview ? h('button', { type: 'button', class: 've-ghost', onclick: function () { flush(); o.preview(); } }, 'Preview') : null)),
      h('div', { class: 've-body' }, $outline, h('main', { class: 've-scroll' }, h('div', { class: 've-paper' }, $canvas, $md), h('div', { class: 've-foot' }, 'Tip: type / on an empty line, or press the blue + beside any block, to add a heading, list, verse, photo or page break.'))),
      $menu, $sel);
    $md.hidden = true;
    document.body.appendChild($root);
    document.body.classList.add('ve-open');

    function changed() { $status.textContent = 'Typing…'; clearTimeout(timer); timer = setTimeout(flush, 400); }
    function flush() {
      clearTimeout(timer);
      if (mdMode) { lastMd = $md.value; } else { readAll(); lastMd = blocksToMd(blocks); }
      o.onChange(lastMd);
      $status.textContent = 'All changes kept';
      var words = U.stripHtml(U.markdown(lastMd, {})).split(/\s+/).filter(Boolean).length;
      $count.textContent = words.toLocaleString() + ' words';
      drawOutline();
    }
    function readAll() {
      Array.prototype.forEach.call($canvas.children, function (wrapEl, i) {
        var b = blocks[i], ed = wrapEl.querySelector('.ve-ed');
        if (!b || !ed) return;
        if (b.t === 'ul' || b.t === 'ol') b.items = Array.prototype.map.call(ed.querySelectorAll('li'), function (li) { return cleanInline(li.innerHTML); });
        else if (BLOCK_TAGS[b.t]) b.html = cleanInline(ed.innerHTML);
      });
    }
    function close() {
      flush();
      $root.remove(); document.body.classList.remove('ve-open');
      document.removeEventListener('selectionchange', onSel);
      if (o.onClose) o.onClose(lastMd);
    }
    function toggleMd() {
      if (!mdMode) { flush(); $md.value = lastMd; $canvas.hidden = true; $md.hidden = false; mdMode = true; $md.focus(); }
      else { lastMd = $md.value; blocks = mdToBlocks(lastMd, o.media); if (!blocks.length) blocks.push({ t: 'p', html: '' }); mdMode = false; $md.hidden = true; $canvas.hidden = false; draw(); flush(); }
      $root.classList.toggle('md-mode', mdMode);
    }
    $md.addEventListener('input', changed);

    function drawOutline() {
      $outline.innerHTML = '';
      $outline.appendChild(h('div', { class: 've-outline__h' }, 'Outline'));
      var any = false;
      blocks.forEach(function (b, i) {
        if (b.t !== 'section' && b.t !== 'heading') return;
        any = true;
        var t = (b.html || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').trim() || '(empty)';
        $outline.appendChild(h('button', { type: 'button', class: 've-ol ve-ol--' + b.t, onclick: function () { var el = $canvas.children[i]; if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); var ed = el.querySelector('.ve-ed'); if (ed) placeCaret(ed, true); } $root.classList.remove('show-outline'); } }, t));
      });
      if (!any) $outline.appendChild(h('p', { class: 've-outline__empty' }, sections ? 'Add a Section (§) for each main part, such as each lesson. They will be listed here.' : 'Headings you add will be listed here.'));
    }

    function draw(focusIndex, atEnd) {
      $canvas.innerHTML = '';
      blocks.forEach(function (b, i) { $canvas.appendChild(blockEl(b, i)); });
      $canvas.appendChild(h('button', { type: 'button', class: 've-add ve-add--end', onclick: function (e) { showMenu(e.currentTarget, blocks.length, false); } }, '+ Add a block'));
      if (focusIndex != null) focusBlock(focusIndex, atEnd);
      drawOutline();
    }
    function focusBlock(i, atEnd) {
      var w = $canvas.children[i]; if (!w) return;
      var ed = w.querySelector('.ve-ed'); if (!ed) { var inp = w.querySelector('input'); if (inp) inp.focus(); return; }
      var target = ed.tagName === 'UL' || ed.tagName === 'OL' ? (atEnd ? ed.lastElementChild : ed.firstElementChild) || ed : ed;
      placeCaret(target, atEnd);
    }
    function insertBlock(at, b, focus) { readAll(); blocks.splice(at, 0, b); draw(focus === false ? null : at); changed(); }
    function removeBlock(i, focusPrev) { readAll(); blocks.splice(i, 1); if (!blocks.length) blocks.push({ t: 'p', html: '' }); draw(focusPrev ? Math.max(0, i - 1) : null, true); changed(); }
    function moveBlock(i, d) { readAll(); var j = i + d; if (j < 0 || j >= blocks.length) return; var b = blocks.splice(i, 1)[0]; blocks.splice(j, 0, b); draw(j, true); changed(); }
    function convert(i, t) {
      readAll();
      var b = blocks[i], text;
      if (b.t === 'ul' || b.t === 'ol') text = (b.items || []).join('<br>'); else text = b.html || '';
      if (t === 'ul' || t === 'ol') { var items = b.t === 'ul' || b.t === 'ol' ? b.items : String(text).split(/<br\s*\/?>/i); blocks[i] = { t: t, items: items.length ? items : [''] }; }
      else if (t === 'img' || t === 'video' || t === 'hr') { insertBlock(i + 1, newBlock(t)); return; }
      else blocks[i] = { t: t, html: (b.t === 'ul' || b.t === 'ol') ? (b.items || []).join('<br>') : text };
      draw(i, true); changed();
    }
    function newBlock(t) {
      if (t === 'ul' || t === 'ol') return { t: t, items: [''] };
      if (t === 'img') return { t: 'img', src: '', alt: '' };
      if (t === 'video') return { t: 'video', url: '' };
      if (t === 'hr') return { t: 'hr' };
      return { t: t, html: '' };
    }

    function blockEl(b, i) {
      var info = typeInfo(b.t), body;
      if (BLOCK_TAGS[b.t] || b.t === 'code') {
        var tag = b.t === 'code' ? 'pre' : BLOCK_TAGS[b.t];
        var ed = h(tag, { class: 've-ed', contenteditable: 'true', 'data-ph': placeholder(b.t, i) });
        if (b.t === 'ul' || b.t === 'ol') ed.innerHTML = (b.items && b.items.length ? b.items : ['']).map(function (x) { return '<li>' + (x || '<br>') + '</li>'; }).join('');
        else if (b.t === 'code') ed.textContent = b.text || '';
        else ed.innerHTML = b.html || '';
        ed.addEventListener('input', function () { if (b.t === 'code') b.text = ed.textContent; ed.classList.toggle('is-empty', !ed.textContent.trim() && !ed.querySelector('img')); changed(); });
        ed.classList.toggle('is-empty', !ed.textContent.trim());
        ed.addEventListener('keydown', function (e) { onKey(e, b, i, ed); });
        ed.addEventListener('paste', function (e) { onPaste(e, b, i, ed); });
        body = ed;
      } else if (b.t === 'img') {
        var img = b.src ? h('img', { src: o.media(b.src), alt: b.alt || '' }) : h('div', { class: 've-imgph' }, 'No photo chosen yet');
        body = h('figure', { class: 've-fig' }, img,
          h('div', { class: 've-figbar' },
            h('input', { type: 'text', value: b.alt || '', placeholder: 'Describe the photo (helps blind readers and Google)', oninput: function (e) { b.alt = e.target.value; changed(); } }),
            h('button', { type: 'button', class: 've-btn', onclick: function () { o.pickPhoto(o.title || 'photo').then(function (rel) { if (rel) { b.src = rel; readAll(); draw(); changed(); } }); } }, b.src ? 'Change photo' : 'Choose photo')));
      } else if (b.t === 'video') {
        var id = b.url && U.youtubeId(b.url);
        body = h('div', { class: 've-video' }, id ? h('img', { src: 'https://img.youtube.com/vi/' + id + '/hqdefault.jpg', alt: 'Video preview' }) : h('div', { class: 've-imgph' }, '▶ Paste a YouTube link below'),
          h('input', { type: 'url', value: b.url || '', placeholder: 'https://www.youtube.com/watch?v=…', onchange: function (e) { b.url = e.target.value.trim(); readAll(); draw(); changed(); } }));
      } else if (b.t === 'hr') {
        body = h('div', { class: 've-hr' }, h('span', null, 'Page break · a divider on the website, a new page in the PDF'));
      }
      var wrapEl = h('div', { class: 've-b ve-b--' + b.t, 'data-i': i },
        h('div', { class: 've-gut' },
          h('button', { type: 'button', class: 've-type', title: 'Change block type: ' + info.label, onclick: function (e) { showMenu(e.currentTarget, i, true); } }, info.icon),
          h('button', { type: 'button', title: 'Move up', onclick: function () { moveBlock(i, -1); } }, '↑'),
          h('button', { type: 'button', title: 'Move down', onclick: function () { moveBlock(i, 1); } }, '↓'),
          h('button', { type: 'button', title: 'Delete block', class: 've-del', onclick: function () { if (blockEmpty(b) || confirm('Delete this ' + info.label.toLowerCase() + '?')) removeBlock(i); } }, '✕'),
          h('button', { type: 'button', class: 've-plus', title: 'Add a block below', onclick: function (e) { showMenu(e.currentTarget, i + 1, false); } }, '+')),
        body);
      return wrapEl;
    }
    function blockEmpty(b) { if (b.t === 'hr') return true; if (b.t === 'img') return !b.src; if (b.t === 'video') return !b.url; if (b.t === 'ul' || b.t === 'ol') return !(b.items || []).join('').replace(/<[^>]+>/g, '').trim(); return !(b.html || '').replace(/<[^>]+>/g, '').trim(); }
    function placeholder(t, i) {
      if (t === 'section') return 'Section title, e.g. Lesson 1: The new birth';
      if (t === 'heading') return 'Heading';
      if (t === 'sub') return 'Small heading';
      if (t === 'quote') return 'Type the verse or quotation, then the reference';
      if (t === 'ul' || t === 'ol') return 'List item';
      return i === 0 ? 'Start writing… (type / for headings, lists, verses and photos)' : 'Type / for options';
    }

    function onKey(e, b, i, ed) {
      var isList = b.t === 'ul' || b.t === 'ol';
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); document.execCommand(e.key === 'b' ? 'bold' : 'italic'); changed(); return; }
      if (e.key === '/' && b.t === 'p' && !ed.textContent.trim()) { e.preventDefault(); slashFor = i; showMenu(ed, i, true); return; }
      if (e.key === 'Enter' && !e.shiftKey) {
        if (isList) {
          var li = currentLi(ed);
          if (li && !li.textContent.trim()) { e.preventDefault(); li.remove(); readAll(); if (!blocks[i].items.length) blocks[i] = { t: 'p', html: '' }; else blocks.splice(i + 1, 0, { t: 'p', html: '' }); draw(blocks[i].t === 'p' ? i : i + 1); changed(); }
          return;
        }
        if (b.t === 'code') return;
        e.preventDefault();
        if (b.t === 'quote') {
          if (caretAtEnd(ed) && /(<br\s*\/?>\s*){1,2}$/i.test(ed.innerHTML) && ed.textContent.trim()) {
            ed.innerHTML = ed.innerHTML.replace(/(<br\s*\/?>\s*)+$/i, ''); readAll();
            blocks.splice(i + 1, 0, { t: 'p', html: '' }); draw(i + 1); changed();
          } else { document.execCommand('insertLineBreak'); changed(); }
          return;
        }
        // split at caret
        var s = window.getSelection(); var r = s.getRangeAt(0); r.deleteContents();
        var tail = document.createRange(); tail.selectNodeContents(ed); tail.setStart(r.endContainer, r.endOffset);
        var frag = tail.extractContents(); var tmp = document.createElement('div'); tmp.appendChild(frag);
        readAll();
        var nextType = /^(section|heading|sub)$/.test(b.t) ? 'p' : b.t;
        blocks.splice(i + 1, 0, { t: nextType, html: cleanInline(tmp.innerHTML) });
        draw(i + 1, false); changed(); return;
      }
      if (e.key === 'Backspace' && caretAtStart(ed)) {
        if (isList) { var li2 = currentLi(ed); if (li2 && li2 !== ed.firstElementChild) return; }
        e.preventDefault();
        readAll();
        if (b.t !== 'p') { convert(i, 'p'); return; }
        var prev = blocks[i - 1];
        if (prev && BLOCK_TAGS[prev.t] && !(prev.t === 'ul' || prev.t === 'ol')) { var keep = prev.html || ''; prev.html = keep + (b.html || ''); blocks.splice(i, 1); draw(); var pe = $canvas.children[i - 1].querySelector('.ve-ed'); placeAfterHtml(pe, keep); changed(); }
        else if (!blockEmpty(b)) return;
        else removeBlock(i, true);
        return;
      }
      if (e.key === 'ArrowUp' && caretAtStart(ed) && i > 0) { e.preventDefault(); focusBlock(i - 1, true); }
      if (e.key === 'ArrowDown' && caretAtEnd(ed) && i < blocks.length - 1) { e.preventDefault(); focusBlock(i + 1, false); }
    }
    function placeAfterHtml(el, html) {
      // caret after the first `html` length of text
      var len = (function () { var d = document.createElement('div'); d.innerHTML = html; return d.textContent.length; })();
      el.focus(); var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, seen = 0;
      while ((n = w.nextNode())) { if (seen + n.length >= len) { var r = document.createRange(); r.setStart(n, len - seen); r.collapse(true); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); return; } seen += n.length; }
      placeCaret(el, true);
    }
    function currentLi(ed) { var s = window.getSelection(); if (!s.rangeCount) return null; var n = s.getRangeAt(0).startContainer; while (n && n !== ed) { if (n.tagName === 'LI') return n; n = n.parentNode; } return null; }

    function onPaste(e, b, i, ed) {
      var cd = e.clipboardData; if (!cd) return;
      var html = cd.getData('text/html'), text = cd.getData('text/plain');
      if (b.t === 'code') { e.preventDefault(); document.execCommand('insertText', false, text); return; }
      var md = html ? pastedToMd(html) : text.replace(/\r\n?/g, '\n').replace(/\n{2,}/g, '\n\n');
      var isMulti = /\n\n/.test(md.trim()) || /^(#{1,4}\s|[-*]\s|\d+[.)]\s|>)/.test(md.trim());
      e.preventDefault();
      if (!isMulti) { document.execCommand('insertHTML', false, cleanInline(U.inline(md.trim().replace(/\n/g, '  \n'), { media: o.media }).replace(/ {2}\n|\n/g, '<br>'))); changed(); return; }
      var nb = mdToBlocks(md, o.media);
      readAll();
      var at = blockEmpty(blocks[i]) ? i : i + 1;
      if (at === i) blocks.splice(i, 1);
      Array.prototype.splice.apply(blocks, [at, 0].concat(nb));
      draw(at + nb.length - 1, true); changed();
      toast('Pasted ' + nb.length + ' block' + (nb.length === 1 ? '' : 's') + ', cleaned up');
    }

    function showMenu(anchor, at, replace) {
      $menu.innerHTML = '';
      $menu.appendChild(h('div', { class: 've-menu__h' }, replace ? 'Turn into' : 'Add'));
      TYPES.forEach(function (ti) {
        if (ti.resOnly && !sections) return;
        $menu.appendChild(h('button', { type: 'button', class: 've-mi', onclick: function () {
          hideMenu();
          if (replace) { if (ti.t === 'img' || ti.t === 'video' || ti.t === 'hr') { readAll(); if (blockEmpty(blocks[at]) && blocks[at].t === 'p') { blocks[at] = newBlock(ti.t); draw(); changed(); if (ti.t === 'img') pickFor(at); } else insertBlock(at + 1, newBlock(ti.t)); } else convert(at, ti.t); }
          else { insertBlock(at, newBlock(ti.t)); if (ti.t === 'img') pickFor(at); }
        } }, h('span', { class: 've-mi__i' }, ti.icon), h('span', null, h('b', null, ti.label), h('small', null, ti.hint))));
      });
      $menu.hidden = false;
      var r = anchor.getBoundingClientRect(), mh = Math.min(460, window.innerHeight - 20);
      $menu.style.maxHeight = mh + 'px';
      var top = r.bottom + 6; if (top + mh > window.innerHeight) top = Math.max(10, r.top - mh - 6);
      $menu.style.top = top + 'px';
      $menu.style.left = Math.max(10, Math.min(r.left, window.innerWidth - 300)) + 'px';
      setTimeout(function () { document.addEventListener('mousedown', outside); document.addEventListener('keydown', esc); }, 0);
    }
    function pickFor(i) { o.pickPhoto(o.title || 'photo').then(function (rel) { if (rel) { readAll(); blocks[i].src = rel; draw(); changed(); } }); }
    function hideMenu() { $menu.hidden = true; document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc); slashFor = null; }
    function outside(e) { if (!$menu.contains(e.target)) hideMenu(); }
    function esc(e) { if (e.key === 'Escape') { var i = slashFor; hideMenu(); if (i != null) focusBlock(i, true); } }

    function onSel() {
      var s = window.getSelection();
      if (!s.rangeCount || s.isCollapsed) { $sel.hidden = true; return; }
      var r = s.getRangeAt(0), n = r.commonAncestorContainer; n = n.nodeType === 3 ? n.parentNode : n;
      var ed = n.closest && n.closest('.ve-ed');
      if (!ed || !$canvas.contains(ed) || ed.tagName === 'PRE') { $sel.hidden = true; return; }
      var rect = r.getBoundingClientRect();
      $sel.hidden = false;
      $sel.style.top = Math.max(60, rect.top - 46) + 'px';
      $sel.style.left = Math.max(8, Math.min(rect.left + rect.width / 2 - 110, window.innerWidth - 230)) + 'px';
    }
    document.addEventListener('selectionchange', onSel);

    function toast(msg) { var t = h('div', { class: 've-toast' }, msg); $root.appendChild(t); setTimeout(function () { t.remove(); }, 2200); }

    draw(blocks.length === 1 && blockEmpty(blocks[0]) ? 0 : null);
    flush();
    return { close: close };
  }

  window.GBMSF_EDITOR = { open: open, mdToBlocks: mdToBlocks, blocksToMd: blocksToMd, pastedToMd: pastedToMd };
})();
