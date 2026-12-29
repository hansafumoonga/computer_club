/* writer.js - the stand-alone Word Processor: a page you type on, with formatting, pictures, tables, find and replace, and downloads
   (Word, web page, text, PDF through the print window). Work is kept on this computer for 3 hours after the last change (CC.keep).
   Safety: everything that comes in (paste, drop, pictures, the saved copy) goes through docsafe.js, and nothing a person types is ever
   put into the page as markup; names and messages are set as plain text. */
(function () {
'use strict';
const CC = window.CC, DF = CC.docfile, DS = CC.docsafe, KEY = 'writer', MAXSAVE = 1800000;
const FONT_LIST = ['Calibri', 'Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Comic Sans MS', 'Courier New', 'Tahoma', 'Cambria', 'Garamond', 'Consolas'];
const SIZE_LIST = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];
const PALETTE = ['#000000', '#434343', '#7f7f7f', '#bfbfbf', '#ffffff', '#c00000', '#ff0000', '#ff9900', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0', '#ff66cc', '#996633', '#66ccff', '#cc99ff'];
const SHADES = ['#e0e7ff', '#dcfce7', '#fef9c3', '#fee2e2', '#fce7f3', '#f3f4f6', '#bfdbfe', '#fed7aa', '#ffffff'];
const SYMBOLS = '© ® ™ € £ ¥ ¢ ° ± × ÷ ½ ¼ ¾ ≤ ≥ ≠ ≈ ∞ π √ ² ³ α β γ δ θ λ μ Σ Ω ← ↑ → ↓ ↔ ✓ ✗ ★ ☆ ♥ ☺ • … – — « » ¿ ¡ § ¶ † ‰ ℃ ℉ № ♪'.split(' ');
const SPACING = [1, 1.15, 1.5, 2, 2.5, 3];
const PAPER = { a4: { w: 794, h: 1123, name: 'A4' }, letter: { w: 816, h: 1056, name: 'Letter' } };
const STYLES = [['p', 'Normal'], ['title', 'Title'], ['subtitle', 'Subtitle'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['quote', 'Quotation']];
const el = function (tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MAX_UNDO = 80, MAX_UNDO_CHARS = 40000000;

function mount(host) {
  const S = { name: 'My document', paper: 'a4', pageNums: false, zoom: 100 };
  const undo = [], redo = []; let burst = false, burstTimer = 0, saveTimer = 0, saved = null, selImg = null, statusRaf = 0, internalDrag = false, openPop = null, tab = 'home';
  host.textContent = '';
  const root = el('div', 'wp'); host.appendChild(root);

  /* ---------- the parts of the screen ---------- */
  const bar = el('div', 'wp-bar'), nameIn = el('input', 'wp-name'), msg = el('span', 'wp-msg'), stateEl = el('span', 'wp-state');
  nameIn.type = 'text'; nameIn.maxLength = 60; nameIn.value = S.name; nameIn.setAttribute('aria-label', 'Document name'); nameIn.spellcheck = false;
  const btnNew = tbtn('📄 New', 'Start a new, empty document'), btnDl = tbtn('⬇ Download ▾', 'Download a copy of your document'), btnPrint = tbtn('🖨 Print', 'Print the document (Ctrl+P)');
  bar.appendChild(el('span', 'wp-logo', '📝')); bar.appendChild(nameIn); bar.appendChild(stateEl); bar.appendChild(msg); [btnNew, btnDl, btnPrint].forEach(function (b) { bar.appendChild(b); });
  const tabs = el('div', 'wp-tabs'); tabs.setAttribute('role', 'tablist'); const panels = el('div', 'wp-panels');
  const desk = el('div', 'wp-desk'), sheet = el('div', 'wp-sheet'), page = el('div', 'wp-page');
  page.contentEditable = 'true'; page.spellcheck = true; page.lang = 'en-GB'; page.setAttribute('role', 'textbox'); page.setAttribute('aria-multiline', 'true'); page.setAttribute('aria-label', 'Your document');
  const papersEl = el('div', 'wp-papers'), breaksEl = el('div', 'wp-breaks'), gapsEl = el('div', 'wp-gaps');
  [papersEl, breaksEl, gapsEl].forEach(function (x) { x.setAttribute('aria-hidden', 'true'); });
  sheet.append(papersEl, breaksEl, page, gapsEl); desk.appendChild(sheet);
  const stat = el('div', 'wp-stat'), statWords = el('span'), statPages = el('span'), zoomWrap = el('span', 'wp-zoom'), zoomOut = el('button', null, '−'), zoomIn = el('button', null, '+'), zoomLab = el('b', null, '100%');
  zoomOut.type = zoomIn.type = 'button'; zoomOut.setAttribute('aria-label', 'Zoom out'); zoomIn.setAttribute('aria-label', 'Zoom in'); zoomWrap.append(zoomOut, zoomLab, zoomIn); stat.append(statWords, statPages, zoomWrap);
  root.append(bar, tabs, panels, desk, stat);

  function tbtn(label, title, cls) { const b = el('button', 'wp-b' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); return b; }
  function say(t, kind) { msg.textContent = t; msg.className = 'wp-msg' + (kind ? ' ' + kind : ''); clearTimeout(say.t); if (t) say.t = setTimeout(function () { msg.textContent = ''; }, 6000); }

  /* ---------- selection ---------- */
  const inPage = function (n) { return !!n && (n === page || page.contains(n)); };
  function sel() { const s = window.getSelection(); return s && s.rangeCount && inPage(s.anchorNode) ? s : null; }
  function remember() { const s = sel(); if (s) saved = s.getRangeAt(0).cloneRange(); }
  function restore() {                                          // back to the page, with the selection the person made (the live one if there is one, else the last one kept)
    const now = sel(), keep = now ? now.getRangeAt(0).cloneRange() : saved;
    try { page.focus({ preventScroll: true }); } catch (e) { page.focus(); }
    if (keep && inPage(keep.startContainer)) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(keep); }
  }
  function ensureCaret() { if (!sel()) { page.focus(); const r = document.createRange(); r.selectNodeContents(page); r.collapse(false); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); remember(); } }
  function pathOf(n) { const p = []; while (n && n !== page) { const par = n.parentNode; if (!par) return null; p.unshift(Array.prototype.indexOf.call(par.childNodes, n)); n = par; } return n === page ? p : null; }
  function nodeAt(p) { let n = page; for (let i = 0; i < p.length && n; i++) n = n.childNodes[p[i]]; return n; }
  const lenOf = function (n) { return n.nodeType === 3 ? n.length : n.childNodes.length; };
  function selState() { const s = sel(); if (!s) return null; const r = s.getRangeAt(0), a = pathOf(r.startContainer), b = pathOf(r.endContainer); return a && b ? { a: a, ao: r.startOffset, b: b, bo: r.endOffset } : null; }
  function applySel(st) {
    if (!st) return; try { const a = nodeAt(st.a), b = nodeAt(st.b); if (!a || !b) return; const r = document.createRange(); r.setStart(a, Math.min(st.ao, lenOf(a))); r.setEnd(b, Math.min(st.bo, lenOf(b))); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); remember(); } catch (e) { }
  }

  /* ---------- undo and redo (the page is copied before each change, so tables, pictures and spacing can be undone too) ---------- */
  const snap = function () { stripGapRows(); return { h: page.innerHTML, s: selState() }; };
  function trim() { let n = 0; undo.forEach(function (u) { n += u.h.length; }); while (undo.length > MAX_UNDO || (n > MAX_UNDO_CHARS && undo.length > 1)) { n -= undo[0].h.length; undo.shift(); } }
  function begin(force) { stripGapRows(); if (force) burst = false; if (burst) return; undo.push(snap()); redo.length = 0; trim(); }
  function typing() { if (!burst) { undo.push(snap()); redo.length = 0; trim(); burst = true; } clearTimeout(burstTimer); burstTimer = setTimeout(function () { burst = false; }, 900); }
  function endChange() { burst = false; changed(); }
  function swap(from, to) { if (!from.length) return; burst = false; to.push(snap()); const s = from.pop(); page.innerHTML = s.h; applySel(s.s); selImg = null; page.focus(); changed(); }
  function doUndo() { swap(undo, redo); } function doRedo() { swap(redo, undo); }

  /* ---------- commands ---------- */
  function exec(name, val) {
    restore(); begin(true); const was = caretKeep();
    try { document.execCommand('styleWithCSS', false, true); document.execCommand(name, false, val == null ? null : val); } catch (e) { }
    tidy(); caretBack(was); remember(); endChange(); refresh();
  }
  /* the browser puts the cursor at the start of the line when a line becomes a list item: it goes back to where it was */
  function caretKeep() { const s = sel(); return s && s.isCollapsed && s.anchorNode.nodeType === 3 ? CC.textCaret.keep(page, s) : null; }
  function caretBack(k) { if (k) CC.textCaret.back(page, k); }
  function tidy() {                                             // the browser sometimes writes the old <font> tag: it becomes a plain span
    const fonts = page.querySelectorAll('font'), keep = fonts.length ? selState() : null;
    fonts.forEach(function (f) {
      const sp = document.createElement('span'), px = { 1: 8, 2: 10, 3: 12, 4: 14, 5: 18, 6: 24, 7: tidy.size || 12 }[f.getAttribute('size')];
      if (px) sp.style.fontSize = px + 'pt'; if (f.getAttribute('color')) sp.style.color = f.getAttribute('color'); if (f.getAttribute('face')) sp.style.fontFamily = f.getAttribute('face');
      while (f.firstChild) sp.appendChild(f.firstChild); f.replaceWith(sp);
    });
    if (keep) applySel(keep);
    page.querySelectorAll('span[style*="font-size"] span[style*="font-size"]').forEach(function (inner) { const o = inner.parentElement; if (o && o.childNodes.length === 1) o.style.fontSize = ''; });
  }
  function setSize(pt) {
    restore(); begin(true); tidy.size = pt;
    try { document.execCommand('styleWithCSS', false, false); document.execCommand('fontSize', false, '7'); document.execCommand('styleWithCSS', false, true); } catch (e) { }
    tidy(); remember(); endChange(); refresh();
  }
  const blockish = function (e) { const d = getComputedStyle(e).display; return d === 'block' || d === 'list-item' || d === 'table-cell' || d === 'flow-root'; };
  function leafBlocks() {                                        // the paragraphs (lines, headings, list items, table cells) the selection touches
    const s = sel(); if (!s) return []; const r = s.getRangeAt(0), out = [];
    const walk = function (e) {
      for (let n = e.firstChild; n; n = n.nextSibling) {
        if (n.nodeType !== 1 || !r.intersectsNode(n)) continue;
        if (/^(UL|OL|TABLE|TBODY|TR)$/.test(n.nodeName)) { walk(n); continue; }
        const inner = Array.prototype.some.call(n.children, function (c) { return blockish(c) || c.nodeName === 'UL' || c.nodeName === 'OL' || c.nodeName === 'TABLE'; });
        if (blockish(n) && !inner) out.push(n); else if (inner) walk(n);
      }
    };
    walk(page);
    if (!out.length) { let n = r.startContainer; while (n && n !== page && !(n.nodeType === 1 && blockish(n))) n = n.parentNode; if (n && n !== page) out.push(n); }
    return out;
  }
  function eachBlock(fn) { restore(); const bl = leafBlocks(); if (!bl.length) return; begin(true); bl.forEach(fn); remember(); endChange(); refresh(); }
  function setStyle(id) {
    restore(); begin(true);
    try {
      document.execCommand('styleWithCSS', false, true);
      if (id === 'p') document.execCommand('formatBlock', false, '<div>'); else if (id === 'title' || id === 'subtitle') document.execCommand('formatBlock', false, id === 'title' ? '<h1>' : '<div>');
      else if (id === 'quote') document.execCommand('formatBlock', false, '<blockquote>'); else document.execCommand('formatBlock', false, '<' + id + '>');
    } catch (e) { }
    leafBlocks().forEach(function (b) { b.removeAttribute('data-st'); b.removeAttribute('data-q'); if (id === 'title' || id === 'subtitle') b.setAttribute('data-st', id); const q = b.closest('blockquote'); if (q && id === 'quote') q.setAttribute('data-q', '1'); });
    remember(); endChange(); refresh();
  }
  function indent(dir) {
    restore(); const inList = !!(sel() && sel().anchorNode && (sel().anchorNode.nodeType === 1 ? sel().anchorNode : sel().anchorNode.parentElement).closest('li'));
    if (inList) { exec(dir > 0 ? 'indent' : 'outdent'); return; }
    eachBlock(function (b) { const cur = parseInt(b.style.marginLeft, 10) || 0, v = Math.max(0, Math.min(480, cur + dir * 48)); b.style.marginLeft = v ? v + 'px' : ''; });
  }

  /* ---------- insert: text pieces, pictures, tables, links ---------- */
  function insertHTML(html) { restore(); ensureCaret(); begin(true); try { document.execCommand('insertHTML', false, html); } catch (e) { } tidy(); remember(); endChange(); }
  function insertText(t) { restore(); ensureCaret(); begin(true); try { document.execCommand('insertText', false, t); } catch (e) { } remember(); endChange(); }
  const escAttr = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function addPicture(src, w, h, alt) {
    const info = DF.parseDataImage(src, DS.LIM.imgChars); if (!info) { say('That picture cannot be added.', 'bad'); return; }
    if (page.querySelectorAll('img').length >= DS.LIM.images) { say('A document can hold up to ' + DS.LIM.images + ' pictures.', 'bad'); return; }
    const m = maxPicture(); let pw = Math.min(w, 480, m.w), ph = Math.max(1, Math.round(h * pw / w)); if (ph > m.h) { ph = m.h; pw = Math.max(1, Math.round(w * ph / h)); }
    insertHTML('<img src="' + src + '" width="' + pw + '" height="' + ph + '" alt="' + escAttr(alt || '') + '">'); say('Picture added. Click it to change its size.');
  }
  function pickComputer() {
    const f = el('input'); f.type = 'file'; f.accept = 'image/png,image/jpeg,image/gif,image/webp'; saved = saved || null;
    f.addEventListener('change', function () { const file = f.files && f.files[0]; if (file) importFile(file); }); f.click();
  }
  function importFile(file) { say('Adding the picture…'); DS.importImage(file).then(function (r) { addPicture(r.src, r.w, r.h, ''); }, function (e) { say(e.message || 'That picture cannot be added.', 'bad'); }); }
  function clipDialog() {
    const body = el('div', 'wp-clip'), cats = CC.clipart.cats(), tabsEl = el('div', 'wp-cliptabs'), grid = el('div', 'wp-clipgrid'); let cur = cats[0].id;
    body.append(tabsEl, grid);
    function draw() {
      tabsEl.textContent = ''; grid.textContent = '';
      cats.forEach(function (c) { const b = el('button', 'wp-b' + (c.id === cur ? ' on' : ''), c.icon + ' ' + c.name); b.type = 'button'; b.addEventListener('click', function () { cur = c.id; draw(); }); tabsEl.appendChild(b); });
      CC.clipart.items(cur).forEach(function (it) {
        const b = el('button', 'wp-clipitem'); b.type = 'button'; b.title = it.name; b.setAttribute('aria-label', it.name); const im = el('img'); im.alt = ''; im.width = im.height = 80; b.appendChild(im); b.appendChild(el('span', null, it.name)); grid.appendChild(b);
        CC.clipart.png(it.id, 160).then(function (p) { im.src = p.src; }, function () { });
        b.addEventListener('click', function () { CC.clipart.png(it.id, 360).then(function (p) { dlg.close(); addPicture(p.src, p.w, p.h, it.name); }, function (e) { say(e.message, 'bad'); }); });
      });
    }
    const dlg = dialog('🖼 Clip art', body, null); draw();
  }
  function tableHTML(rows, cols) { let tr = '<tr>' + '<td><br></td>'.repeat(cols) + '</tr>'; return '<table data-bd="grid"><tbody>' + tr.repeat(rows) + '</tbody></table><div><br></div>'; }
  function insertTable(rows, cols) {
    restore(); ensureCaret(); begin(true);
    let at = null; const s0 = sel(); if (s0) { at = s0.anchorNode; while (at && at.parentNode !== page) at = at.parentNode; }      // the line (or table) that holds the cursor: the new table goes after it
    const holder = document.createElement('div'); holder.innerHTML = tableHTML(rows, cols); const tbl = holder.firstChild, after = holder.lastChild;
    const empty = at && at.nodeType === 1 && /^(DIV|P|H[1-6])$/.test(at.nodeName) && !at.textContent.trim() && !at.querySelector('img,table,hr');
    if (empty) at.parentNode.insertBefore(tbl, at);                     // on an empty line, the table takes the line's place (the empty line stays below it)
    else if (at && at !== page && at.parentNode) {
      if (at.nodeName === 'TABLE') { const gap = document.createElement('div'); gap.innerHTML = '<br>'; at.parentNode.insertBefore(gap, at.nextSibling); at = gap; }   // never right against another table: they would look like one
      at.parentNode.insertBefore(tbl, at.nextSibling); tbl.parentNode.insertBefore(after, tbl.nextSibling);
    } else { page.appendChild(tbl); page.appendChild(after); }
    putCaret(tbl.querySelector('td')); endChange(); say(rows + ' × ' + cols + ' table added. Press Tab to move to the next cell.');
  }
  function putCaret(node, atEnd) { const r = document.createRange(); r.selectNodeContents(node); r.collapse(!atEnd); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); remember(); page.focus(); }
  function validLink(v) {
    v = String(v || '').trim(); if (!v) return null; if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'mailto:' : 'https://') + v;
    return DS.href(v);
  }
  function linkDialog() {
    restore(); const s = sel(), picked = s && !s.isCollapsed ? s.toString() : '', body = el('div', 'wp-form');
    const t = field(body, 'Text to show', picked, 'text'), a = field(body, 'Web address', '', 'url'); a.placeholder = 'https://example.com or name@example.com';
    dialog('🔗 Add a link', body, function () {
      const url = validLink(a.value); if (!url) { say('That is not a web address. Use one that starts with http:// or https://, or an email address.', 'bad'); return false; }
      const label = t.value.trim() || url; restore(); ensureCaret(); begin(true);
      try { document.execCommand('insertHTML', false, '<a href="' + escAttr(url) + '">' + escAttr(label) + '</a>'); } catch (e) { } remember(); endChange(); return true;
    }); a.focus();
  }
  function field(parent, label, value, type, max) { const l = el('label'), i = el('input'); l.appendChild(document.createTextNode(label)); i.type = type || 'text'; i.value = value || ''; i.maxLength = max || 300; l.appendChild(i); parent.appendChild(l); return i; }
  function pageBreak() { restore(); if (cellNow()) { say('A page break cannot go inside a table. Click below the table first.', 'bad'); return; } insertHTML('<hr data-pb="1"><div><br></div>'); showCaret(); }
  function clearFormat() { restore(); begin(true); try { document.execCommand('removeFormat'); document.execCommand('formatBlock', false, '<div>'); } catch (e) { } leafBlocks().forEach(function (b) { b.removeAttribute('style'); b.removeAttribute('data-st'); }); remember(); endChange(); refresh(); }

  /* ---------- tables ---------- */
  function cellNow() { const s = sel(); if (!s) return null; const n = s.anchorNode; const e = n && n.nodeType === 1 ? n : n && n.parentElement; return e ? e.closest('td,th') : null; }
  function tableNow() { const c = cellNow(); return c ? c.closest('table') : null; }
  function cellsInSelection() { const s = sel(); if (!s) return []; const r = s.getRangeAt(0), t = tableNow(); if (!t) return []; const out = []; t.querySelectorAll('td,th').forEach(function (c) { if (r.intersectsNode(c)) out.push(c); }); return out.length ? out : [cellNow()]; }
  function emptyLike(c) { const n = document.createElement(c.nodeName.toLowerCase()); n.innerHTML = '<br>'; const st = c.getAttribute('style'); if (st && /background-color/.test(st)) n.setAttribute('style', st.split(';').filter(function (x) { return /background-color/.test(x); }).join(';')); return n; }
  function tableOp(op, arg) { stripGapRows(); try { tableOpNow(op, arg); } finally { paginate(); } }
  function tableOpNow(op, arg) {
    const c = cellNow(); if (!c) return; const row = c.parentElement, t = c.closest('table'), rows = Array.prototype.slice.call(t.rows), ci = Array.prototype.indexOf.call(row.cells, c); begin(true);
    if (op === 'rowAbove' || op === 'rowBelow') { if (rows.length >= DS.LIM.rows) { say('That is the most rows a table can have.', 'bad'); return; } const nr = row.cloneNode(false); Array.prototype.forEach.call(row.cells, function (x) { const e = emptyLike(x); const cs = x.getAttribute('colspan'); if (cs) e.setAttribute('colspan', cs); nr.appendChild(e); }); row.parentNode.insertBefore(nr, op === 'rowAbove' ? row : row.nextSibling); putCaret(nr.cells[Math.min(ci, nr.cells.length - 1)]); }
    else if (op === 'colLeft' || op === 'colRight') { if (row.cells.length >= DS.LIM.cols) { say('That is the most columns a table can have.', 'bad'); return; } rows.forEach(function (r) { const ref = r.cells[Math.min(ci, r.cells.length - 1)]; if (!ref) return; const e = emptyLike(ref); e.removeAttribute('colspan'); r.insertBefore(e, op === 'colLeft' ? ref : ref.nextSibling); }); putCaret(row.cells[op === 'colLeft' ? ci : ci + 1]); }
    else if (op === 'delRow') { if (rows.length < 2) { t.remove(); ensureTail(); } else { const next = rows[rows.indexOf(row) + 1] || rows[rows.indexOf(row) - 1]; row.remove(); putCaret(next.cells[Math.min(ci, next.cells.length - 1)]); } }
    else if (op === 'delCol') { if (row.cells.length < 2) { t.remove(); ensureTail(); } else { rows.forEach(function (r) { const x = r.cells[Math.min(ci, r.cells.length - 1)]; if (x) x.remove(); }); putCaret(row.cells[Math.min(ci, row.cells.length - 1)]); } }
    else if (op === 'delTable') { t.remove(); ensureTail(); }
    else if (op === 'header') { const on = rows[0].cells[0].nodeName === 'TH'; Array.prototype.slice.call(rows[0].cells).forEach(function (x) { const n = document.createElement(on ? 'td' : 'th'); Array.prototype.slice.call(x.attributes).forEach(function (a) { n.setAttribute(a.name, a.value); }); while (x.firstChild) n.appendChild(x.firstChild); x.replaceWith(n); }); }
    else if (op === 'shade') { cellsInSelection().forEach(function (x) { if (arg) x.style.backgroundColor = arg; else x.style.backgroundColor = ''; if (!x.getAttribute('style')) x.removeAttribute('style'); }); }
    else if (op === 'borders') t.setAttribute('data-bd', arg);
    else if (op === 'align') cellsInSelection().forEach(function (x) { x.style.textAlign = arg; });
    else if (op === 'merge') { const next = c.nextElementSibling; if (!next) { say('There is no cell to the right to join.', 'bad'); return; } const span = (parseInt(c.getAttribute('colspan'), 10) || 1) + (parseInt(next.getAttribute('colspan'), 10) || 1); if (span > DS.LIM.cols) return; if (next.textContent.trim()) { c.appendChild(document.createElement('br')); while (next.firstChild) c.appendChild(next.firstChild); } next.remove(); c.setAttribute('colspan', String(span)); }
    endChange(); refresh();
  }
  function ensureTail() { if (!page.lastElementChild || /^(TABLE|HR)$/.test(page.lastElementChild.nodeName)) { const d = document.createElement('div'); d.innerHTML = '<br>'; page.appendChild(d); } if (!page.firstElementChild) page.innerHTML = '<div><br></div>'; putCaret(page.lastElementChild); }
  function nextCell(back) {
    const c = cellNow(); if (!c) return false; const cells = Array.prototype.filter.call(c.closest('table').querySelectorAll('td,th'), function (x) { return !x.parentElement.classList.contains('wp-gaprow'); }), i = cells.indexOf(c);
    if (!back && i === cells.length - 1) { tableOp('rowBelow'); const nc = cellNow(); if (nc && nc.parentElement.cells[0]) putCaret(nc.parentElement.cells[0]); return true; }   // like Word: the first cell of the new row
    const n = cells[i + (back ? -1 : 1)]; if (n) putCaret(n); return true;
  }

  /* ---------- pictures already in the document ---------- */
  function selectPicture(img) { if (selImg && selImg !== img) selImg.classList.remove('wp-sel'); selImg = img; if (img) img.classList.add('wp-sel'); refresh(); }
  function pictureOp(op, arg) {
    if (!selImg || !inPage(selImg)) return; begin(true); const img = selImg, w = parseInt(img.getAttribute('width'), 10) || img.naturalWidth || 200, h = parseInt(img.getAttribute('height'), 10) || img.naturalHeight || 150;
    const m = maxPicture(), size = function (nw) { nw = Math.max(16, Math.min(m.w, Math.floor(m.h * w / h), Math.round(nw))); sizePicture(img, nw, Math.max(1, Math.round(nw * h / w))); };
    if (op === 'smaller') size(w * 0.8); else if (op === 'larger') size(w * 1.25); else if (op === 'fit') size(textWidth() * arg);
    else if (op === 'align') { let b = img.parentElement; while (b && b !== page && !blockish(b)) b = b.parentElement; if (b && b !== page) b.style.textAlign = arg; }
    else if (op === 'delete') { const p = img.parentNode; img.remove(); selImg = null; if (p && p !== page && !p.firstChild) p.appendChild(document.createElement('br')); }
    else if (op === 'alt') { img.setAttribute('alt', String(arg || '').slice(0, 300)); }
    endChange(); refresh();
  }
  function altDialog() {
    if (!selImg) return; const body = el('div', 'wp-form'), a = field(body, 'Describe the picture (for someone who cannot see it)', selImg.getAttribute('alt') || '', 'text', 300);
    dialog('🛈 Picture description', body, function () { pictureOp('alt', a.value); return true; }); a.focus();
  }

  /* ---------- find and replace ---------- */
  let findBox = null;
  function textNodes() { const out = [], w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) out.push(n); return out; }
  function findAll(q, mc) {
    const hits = []; if (!q) return hits; const needle = mc ? q : q.toLowerCase();
    textNodes().forEach(function (n) { const t = mc ? n.nodeValue : n.nodeValue.toLowerCase(); let i = 0; while ((i = t.indexOf(needle, i)) >= 0 && hits.length < 5000) { hits.push({ n: n, i: i }); i += Math.max(1, needle.length); } });
    return hits;
  }
  function selectHit(h, len) { const r = document.createRange(); r.setStart(h.n, h.i); r.setEnd(h.n, h.i + len); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); remember(); const rect = r.getBoundingClientRect(), dk = desk.getBoundingClientRect(); if (rect.top < dk.top + 40 || rect.bottom > dk.bottom - 40) desk.scrollTop += rect.top - dk.top - dk.height / 3; }
  function findDialog(withReplace) {
    if (findBox) { findBox.remove(); findBox = null; }
    const box = el('div', 'wp-find'); findBox = box; const f = field(box, 'Find', '', 'text', 200), r = field(box, 'Replace with', '', 'text', 200), row = el('div', 'wp-row'), info = el('span', 'wp-hint');
    const mcL = el('label', 'wp-check'), mc = el('input'); mc.type = 'checkbox'; mcL.append(mc, document.createTextNode(' Match capitals')); box.appendChild(mcL);
    const s0 = sel(); if (s0 && !s0.isCollapsed && s0.toString().length < 100) f.value = s0.toString();
    const bNext = tbtn('Find next', 'Find the next match'), bRep = tbtn('Replace', 'Replace this match'), bAll = tbtn('Replace all', 'Replace every match'), bX = tbtn('✖', 'Close');
    row.append(bNext, bRep, bAll, bX); box.append(row, info); root.appendChild(box);
    if (!withReplace) { r.parentElement.hidden = true; bRep.hidden = bAll.hidden = true; }
    function next() { const hits = findAll(f.value, mc.checked); if (!hits.length) { info.textContent = 'Not found.'; return null; } const s = sel(); let i = 0; if (s && s.rangeCount) { const rg = s.getRangeAt(0); i = hits.findIndex(function (h) { const p = document.createRange(); p.setStart(h.n, h.i); return rg.compareBoundaryPoints(Range.START_TO_START, p) < 0 || (rg.collapsed && rg.compareBoundaryPoints(Range.START_TO_START, p) <= 0); }); if (i < 0) i = 0; } const h = hits[i]; selectHit(h, f.value.length); info.textContent = (i + 1) + ' of ' + hits.length; return h; }
    bNext.addEventListener('click', next); f.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); next(); } });
    bRep.addEventListener('click', function () { const s = sel(); if (s && !s.isCollapsed && (mc.checked ? s.toString() === f.value : s.toString().toLowerCase() === f.value.toLowerCase())) { page.focus(); begin(true); try { document.execCommand('insertText', false, r.value); } catch (e) { } remember(); endChange(); } next(); });
    bAll.addEventListener('click', function () {
      const hits = findAll(f.value, mc.checked); if (!hits.length) { info.textContent = 'Not found.'; return; } begin(true); let n = 0;
      for (let k = hits.length - 1; k >= 0; k--) { const h = hits[k]; if (!h.n.parentNode) continue; h.n.nodeValue = h.n.nodeValue.slice(0, h.i) + r.value + h.n.nodeValue.slice(h.i + f.value.length); n++; }
      endChange(); info.textContent = n + ' replaced.';
    });
    bX.addEventListener('click', function () { box.remove(); findBox = null; page.focus(); }); box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); bX.click(); } }); f.focus(); f.select();
  }

  /* ---------- small windows ---------- */
  function dialog(title, body, onOk) {
    const ov = el('div', 'wp-ov'), box = el('div', 'wp-dlg'), h = el('h3', null, title), row = el('div', 'wp-row'); ov.appendChild(box); box.append(h, body); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title); box.setAttribute('aria-modal', 'true');
    const api = { close: function () { ov.remove(); page.focus(); } };
    if (onOk) { const ok = tbtn('OK', 'OK', 'primary'), no = tbtn('Cancel', 'Cancel'); ok.addEventListener('click', function () { if (onOk() !== false) api.close(); }); no.addEventListener('click', api.close); row.append(ok, no); box.appendChild(row); box.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); ok.click(); } }); }
    else { const no = tbtn('Close', 'Close'); no.addEventListener('click', api.close); row.appendChild(no); box.appendChild(row); }
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); api.close(); } }); ov.addEventListener('mousedown', function (e) { if (e.target === ov) api.close(); });
    remember(); root.appendChild(ov); return api;
  }
  function closePop() { if (openPop) { openPop.remove(); openPop = null; } }
  function popover(anchor, build) {
    closePop(); const p = el('div', 'wp-pop'); build(p); root.appendChild(p); openPop = p;
    const a = anchor.getBoundingClientRect(), r = root.getBoundingClientRect(); p.style.left = Math.max(4, Math.min(a.left - r.left, r.width - p.offsetWidth - 6)) + 'px'; p.style.top = (a.bottom - r.top + 2) + 'px'; remember();
    return p;
  }
  function swatches(p, colours, pick, none) {
    const g = el('div', 'wp-sw'); colours.forEach(function (c) { const b = el('button', 'wp-swb'); b.type = 'button'; b.style.background = c; b.title = c; b.setAttribute('aria-label', 'colour ' + c); b.addEventListener('click', function () { closePop(); pick(c); }); g.appendChild(b); }); p.appendChild(g);
    if (none) { const n = tbtn(none, none); n.addEventListener('click', function () { closePop(); pick(null); }); p.appendChild(n); }
  }
  function pickTable(anchor) {
    popover(anchor, function (p) {
      const lab = el('div', 'wp-hint', 'Choose the size of the table'), g = el('div', 'wp-tgrid'), cells = []; p.append(lab, g);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) { const b = el('button', 'wp-tc'); b.type = 'button'; b.setAttribute('aria-label', (r + 1) + ' rows by ' + (c + 1) + ' columns'); b.dataset.r = r; b.dataset.c = c; g.appendChild(b); cells.push(b); }
      const show = function (r, c) { cells.forEach(function (b) { b.classList.toggle('on', +b.dataset.r <= r && +b.dataset.c <= c); }); lab.textContent = r < 0 ? 'Choose the size of the table' : (r + 1) + ' rows × ' + (c + 1) + ' columns'; };
      g.addEventListener('mouseover', function (e) { const b = e.target.closest('.wp-tc'); if (b) show(+b.dataset.r, +b.dataset.c); }); g.addEventListener('focusin', function (e) { const b = e.target.closest('.wp-tc'); if (b) show(+b.dataset.r, +b.dataset.c); });
      g.addEventListener('click', function (e) { const b = e.target.closest('.wp-tc'); if (b) { closePop(); insertTable(+b.dataset.r + 1, +b.dataset.c + 1); } });
    });
  }

  /* ---------- the ribbon ---------- */
  const ctl = {};                                               // the buttons whose look follows the text under the cursor
  function group(label) { const g = el('div', 'wp-grp'); g.appendChild(el('span', 'gl', label)); return g; }
  function btn(g, id, label, title, fn, cls) {
    const b = tbtn(label, title, cls); b.dataset.id = id; ctl[id] = b; b.addEventListener('click', function (e) { e.stopPropagation(); fn(b); }); g.insertBefore(b, g.querySelector('.gl')); return b;
  }
  function select(g, id, title, items, fn, cls) {
    const s = el('select', 'wp-sel-ctl ' + (cls || '')); s.title = title; s.setAttribute('aria-label', title); items.forEach(function (it) { const o = el('option', null, it[1]); o.value = it[0]; s.appendChild(o); }); ctl[id] = s; s.dataset.id = id;
    s.addEventListener('change', function () { fn(s.value); }); s.addEventListener('mousedown', remember); g.insertBefore(s, g.querySelector('.gl')); return s;
  }
  function panel(id, name, contextual) {
    const t = el('button', 'wp-tab' + (contextual ? ' ctx' : ''), name); t.type = 'button'; t.setAttribute('role', 'tab'); t.dataset.tab = id; tabs.appendChild(t); const p = el('div', 'wp-panel'); p.dataset.tab = id; p.setAttribute('role', 'tabpanel'); panels.appendChild(p);
    t.addEventListener('click', function () { showTab(id); if (folded) setFold(false); }); return { t: t, p: p };   // a tab opens a hidden ribbon again
  }
  function showTab(id) { tab = id; tabs.querySelectorAll('.wp-tab').forEach(function (t) { const on = t.dataset.tab === id; t.classList.toggle('on', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); }); panels.querySelectorAll('.wp-panel').forEach(function (p) { p.hidden = p.dataset.tab !== id; }); closePop(); }
  const mark = function (c) { return function () { exec(c); }; };

  const home = panel('home', 'Home'), ins = panel('insert', 'Insert'), lay = panel('layout', 'Layout'), tt = panel('table', 'Table tools', true), pt = panel('picture', 'Picture tools', true);
  /* the ribbon can be hidden to give the page more room, as in Word: the ▲ button (or CTRL + F1) hides it, ▼ or any tab shows it again */
  let folded = false; const fold = el('button', 'wp-fold'); fold.type = 'button'; tabs.appendChild(fold);
  function setFold(on) {
    folded = !!on; panels.hidden = folded; closePop(); fold.textContent = folded ? '▼' : '▲';
    fold.title = folded ? 'Show the ribbon (Ctrl+F1)' : 'Hide the ribbon (Ctrl+F1)'; fold.setAttribute('aria-label', fold.title); fold.setAttribute('aria-expanded', folded ? 'false' : 'true');
    CC.keep.save('wp_ribbon', folded); if (typeof paginate === 'function') setTimeout(function () { if (root.isConnected && !host.hidden) paginate(); }, 0);
  }
  fold.addEventListener('mousedown', function (e) { e.preventDefault(); });      // the cursor stays in the document
  fold.addEventListener('click', function () { setFold(!folded); });
  setFold(CC.keep.load('wp_ribbon') === true);
  let g = group('Edit'); home.p.appendChild(g);
  btn(g, 'undo', '↶', 'Undo (Ctrl+Z)', doUndo); btn(g, 'redo', '↷', 'Redo (Ctrl+Y)', doRedo); btn(g, 'clear', '⌫ Clear', 'Clear formatting: take off all styles from the selected text', clearFormat); btn(g, 'find', '🔍 Find', 'Find and replace (Ctrl+H)', function () { findDialog(true); });
  g = group('Font'); home.p.appendChild(g);
  select(g, 'font', 'Font', FONT_LIST.map(function (f) { return [f, f]; }), function (v) { exec('fontName', v); }, 'wp-font');
  select(g, 'size', 'Font size in points', SIZE_LIST.map(function (n) { return [String(n), String(n)]; }), function (v) { setSize(+v); }, 'wp-size');
  btn(g, 'grow', 'A▲', 'Make the text bigger', function () { stepSize(1); }); btn(g, 'shrink', 'A▼', 'Make the text smaller', function () { stepSize(-1); });
  g.insertBefore(el('span', 'brk'), g.querySelector('.gl'));
  btn(g, 'bold', 'B', 'Bold (Ctrl+B)', mark('bold'), 'bold'); btn(g, 'italic', 'I', 'Italic (Ctrl+I)', mark('italic'), 'italic'); btn(g, 'underline', 'U', 'Underline (Ctrl+U)', mark('underline'), 'underline'); btn(g, 'strike', 'S', 'Strikethrough', mark('strikeThrough'), 'strike');
  btn(g, 'sub', 'x₂', 'Subscript: small text below the line (as in H₂O)', mark('subscript')); btn(g, 'sup', 'x²', 'Superscript: small text above the line (as in m²)', mark('superscript'));
  btn(g, 'color', 'A', 'Text colour', function (b) { popover(b, function (p) { swatches(p, PALETTE, function (c) { exec('foreColor', c); }, null); }); }, 'colorbtn'); btn(g, 'hilite', '🖍', 'Highlight colour', function (b) { popover(b, function (p) { swatches(p, ['#ffff00', '#00ff00', '#00ffff', '#ff99cc', '#ffc000', '#ccccff'], function (c) { if (c) exec('hiliteColor', c); else exec('hiliteColor', 'transparent'); }, 'No highlight'); }); });
  g = group('Paragraph'); home.p.appendChild(g);
  btn(g, 'ul', '• List', 'Bulleted list', mark('insertUnorderedList')); btn(g, 'ol', '1. List', 'Numbered list', mark('insertOrderedList')); btn(g, 'outdent', '⇤', 'Decrease indent', function () { indent(-1); }); btn(g, 'indent', '⇥', 'Increase indent', function () { indent(1); });
  g.insertBefore(el('span', 'brk'), g.querySelector('.gl'));
  btn(g, 'left', '☰', 'Align left', mark('justifyLeft')); btn(g, 'center', '≡', 'Centre', mark('justifyCenter')); btn(g, 'right', '☷', 'Align right', mark('justifyRight')); btn(g, 'justify', '▤', 'Justify: straight edges on both sides', mark('justifyFull'));
  btn(g, 'spacing', '↕ Spacing ▾', 'Line spacing', function (b) { popover(b, function (p) { SPACING.forEach(function (v) { const x = tbtn(String(v), 'Line spacing ' + v); x.addEventListener('click', function () { closePop(); eachBlock(function (bl) { bl.style.lineHeight = v === 1 ? '' : String(v); }); }); p.appendChild(x); }); }); });
  g = group('Styles'); home.p.appendChild(g); select(g, 'style', 'Paragraph style', STYLES, function (v) { setStyle(v); }, 'wp-style');

  g = group('Pictures'); ins.p.appendChild(g); btn(g, 'picFile', '🖼 From computer', 'Add a picture from this computer', pickComputer); btn(g, 'picClip', '🎨 Clip art', 'Add a clip-art picture', clipDialog);
  g = group('Tables'); ins.p.appendChild(g); btn(g, 'table', '▦ Table ▾', 'Add a table', function (b) { pickTable(b); });
  g = group('Links and breaks'); ins.p.appendChild(g); btn(g, 'link', '🔗 Link', 'Add a link (Ctrl+K)', linkDialog); btn(g, 'pb', '⤓ Page break', 'Start a new page here (Ctrl+Enter)', pageBreak); btn(g, 'hr', '— Line', 'Add a straight line', function () { insertHTML('<hr><div><br></div>'); });
  g = group('Text'); ins.p.appendChild(g); btn(g, 'sym', 'Ω Symbol ▾', 'Add a symbol', function (b) { popover(b, function (p) { const gr = el('div', 'wp-symgrid'); SYMBOLS.forEach(function (s) { const x = el('button', 'wp-sym', s); x.type = 'button'; x.addEventListener('click', function () { closePop(); insertText(s); }); gr.appendChild(x); }); p.appendChild(gr); }); });
  btn(g, 'date', '📅 Date', 'Add today’s date', function () { insertText(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })); });

  g = group('Paper'); lay.p.appendChild(g); select(g, 'paper', 'Paper size', [['a4', 'A4'], ['letter', 'Letter']], function (v) { S.paper = v; paper(); scheduleSave(); });
  g = group('Page numbers'); lay.p.appendChild(g); btn(g, 'pnums', '# Page numbers', 'Print page numbers at the bottom of each page and in the Word file', function () { S.pageNums = !S.pageNums; paginate(); refresh(); scheduleSave(); say(S.pageNums ? 'Page numbers will be added when you print or download.' : 'Page numbers are off.'); });
  g = group('Zoom'); lay.p.appendChild(g); btn(g, 'z-', '−', 'Zoom out', function () { zoom(-10); }); btn(g, 'z+', '+', 'Zoom in', function () { zoom(10); }); btn(g, 'z100', '100%', 'Normal size', function () { zoomTo(100); });

  g = group('Rows and columns'); tt.p.appendChild(g);
  btn(g, 'tRA', '⬆ Row above', 'Add a row above', function () { tableOp('rowAbove'); }); btn(g, 'tRB', '⬇ Row below', 'Add a row below', function () { tableOp('rowBelow'); }); btn(g, 'tCL', '⬅ Column left', 'Add a column to the left', function () { tableOp('colLeft'); }); btn(g, 'tCR', '➡ Column right', 'Add a column to the right', function () { tableOp('colRight'); });
  btn(g, 'tDR', '✖ Row', 'Delete this row', function () { tableOp('delRow'); }); btn(g, 'tDC', '✖ Column', 'Delete this column', function () { tableOp('delCol'); }); btn(g, 'tDT', '🗑 Table', 'Delete the whole table', function () { tableOp('delTable'); });
  g = group('Look'); tt.p.appendChild(g);
  btn(g, 'tH', 'Header row', 'Make the first row a heading row (bold)', function () { tableOp('header'); }); btn(g, 'tShade', '🎨 Shade', 'Colour the background of the cell', function (b) { popover(b, function (p) { swatches(p, SHADES, function (c) { tableOp('shade', c); }, 'No colour'); }); });
  select(g, 'tBd', 'Borders', [['grid', 'All borders'], ['box', 'Outside border'], ['none', 'No borders']], function (v) { tableOp('borders', v); });
  btn(g, 'tAl', '≡', 'Centre the text in the cell', function () { tableOp('align', 'center'); }); btn(g, 'tAl2', '☰', 'Align the text in the cell to the left', function () { tableOp('align', 'left'); }); btn(g, 'tAl3', '☷', 'Align the text in the cell to the right', function () { tableOp('align', 'right'); }); btn(g, 'tMg', '⇔ Join', 'Join this cell with the cell on its right', function () { tableOp('merge'); });

  g = group('Size'); pt.p.appendChild(g);
  btn(g, 'pSm', '− Smaller', 'Make the picture smaller', function () { pictureOp('smaller'); }); btn(g, 'pLg', '+ Larger', 'Make the picture larger', function () { pictureOp('larger'); });
  [['25%', 0.25], ['50%', 0.5], ['75%', 0.75], ['100%', 1]].forEach(function (x) { btn(g, 'p' + x[0], x[0], 'Make the picture ' + x[0] + ' of the width of the page', function () { pictureOp('fit', x[1]); }); });
  g = group('Position'); pt.p.appendChild(g); btn(g, 'pL', '☰', 'Picture on the left', function () { pictureOp('align', 'left'); }); btn(g, 'pC', '≡', 'Picture in the centre', function () { pictureOp('align', 'center'); }); btn(g, 'pR', '☷', 'Picture on the right', function () { pictureOp('align', 'right'); });
  g = group('More'); pt.p.appendChild(g); btn(g, 'pAlt', '🛈 Description', 'Describe the picture for someone who cannot see it', altDialog); btn(g, 'pDel', '🗑 Delete', 'Delete the picture', function () { pictureOp('delete'); });
  tt.t.hidden = pt.t.hidden = true; showTab('home');

  function stepSize(d) { const cur = currentSize(), i = SIZE_LIST.indexOf(SIZE_LIST.reduce(function (a, n) { return Math.abs(n - cur) < Math.abs(a - cur) ? n : a; }, 12)), n = SIZE_LIST[Math.max(0, Math.min(SIZE_LIST.length - 1, i + d))]; setSize(n); }
  function currentSize() { const s = sel(); if (!s) return 12; const n = s.focusNode && s.focusNode.nodeType === 1 ? s.focusNode : s.focusNode && s.focusNode.parentElement; return n ? Math.round(parseFloat(getComputedStyle(n).fontSize) * 0.75) : 12; }

  /* ---------- the buttons that show what the cursor is in ---------- */
  function refresh() {
    ['bold', 'italic', 'underline', 'strike', 'sub', 'sup', 'ul', 'ol', 'left', 'center', 'right', 'justify'].forEach(function (id) {
      const cmd = { bold: 'bold', italic: 'italic', underline: 'underline', strike: 'strikeThrough', sub: 'subscript', sup: 'superscript', ul: 'insertUnorderedList', ol: 'insertOrderedList', left: 'justifyLeft', center: 'justifyCenter', right: 'justifyRight', justify: 'justifyFull' }[id]; let on = false;
      try { on = !!sel() && document.queryCommandState(cmd); } catch (e) { } ctl[id].classList.toggle('on', on); ctl[id].setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const s = sel(); if (s) {
      const n = s.focusNode && s.focusNode.nodeType === 1 ? s.focusNode : s.focusNode && s.focusNode.parentElement;
      if (n) { const cs = getComputedStyle(n), fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), f = FONT_LIST.filter(function (x) { return x.toLowerCase() === fam.toLowerCase(); })[0]; ctl.font.value = f || ''; ctl.size.value = String(Math.round(parseFloat(cs.fontSize) * 0.75)); const b = n.closest('h1,h2,h3,blockquote,[data-st]'); ctl.style.value = !b ? 'p' : b.getAttribute('data-st') || (b.nodeName === 'BLOCKQUOTE' ? 'quote' : b.nodeName.toLowerCase()); }
    }
    ctl.pnums.classList.toggle('on', S.pageNums); ctl.pnums.setAttribute('aria-pressed', S.pageNums ? 'true' : 'false'); ctl.paper.value = S.paper;
    ctl.undo.disabled = !undo.length; ctl.redo.disabled = !redo.length;
    const inTable = !!cellNow(), inPic = !!(selImg && inPage(selImg)); tt.t.hidden = !inTable; pt.t.hidden = !inPic;
    if (inTable) { const t = tableNow(); ctl.tBd.value = t.getAttribute('data-bd') || 'grid'; ctl.tH.classList.toggle('on', !!t.rows[0] && t.rows[0].cells[0] && t.rows[0].cells[0].nodeName === 'TH'); }
    if ((tab === 'table' && !inTable) || (tab === 'picture' && !inPic)) showTab('home');
    showPage();
  }

  /* ---------- pages: the document is shown as separate sheets of paper, with a gap and the page number between them ----------
     The words stay in one editable box that is never cut or rearranged. At each page end a full-width floating block is placed BEFORE the
     box (never inside it). It covers the bottom margin, the gap and the next top margin, so the browser itself moves every line that would
     land there to the next page, splitting a paragraph between its lines as Word does. (The half-pixel text indent in css/tools.css makes
     sure that even an empty line is moved.) A page break simply makes its page end start early. A table longer than a page cannot flow past
     a page end, so it is split between two of its rows with a spacer row, which is taken out again before anything is changed, saved,
     copied or downloaded. Pictures and tables too big for a page are made to fit, because the browser would push them past every page end. */
  const GAP = 36, MARGIN = 96, MAXPAGES = 500;                 // MARGIN is 2.54 cm, the same as the printed and Word pages
  let pageCount = 1, drawnKey = '', laying = false, kept = null;   // kept: the page ends from last time, used again when no page break has moved
  function textWidth() { return PAPER[S.paper].w - 2 * MARGIN; }
  function textHeight() { return PAPER[S.paper].h - 2 * MARGIN; }
  function pageTop(k) { return k * (PAPER[S.paper].h + GAP); }
  function limitOf(k) { return pageTop(k) + PAPER[S.paper].h - MARGIN; }       // the words of page k (counted from 0) end here
  function nextOf(k) { return pageTop(k + 1) + MARGIN; }                       // and go on here, on the next page
  function pageOf(y) { return Math.max(0, Math.floor((y - MARGIN) / (PAPER[S.paper].h + GAP))); }
  function zoneAt(k, from) { return { start: from === undefined ? limitOf(k) : Math.min(from, nextOf(k)), end: nextOf(k) }; }
  function rowsOf(t) { return Array.prototype.filter.call(t.rows, function (r) { return !r.classList.contains('wp-gaprow'); }); }
  function stripGapRows() { const rows = page.querySelectorAll('tr.wp-gaprow'); for (let i = 0; i < rows.length; i++) rows[i].remove(); }
  function cleanPageHtml() { if (!page.querySelector('tr.wp-gaprow')) return page.innerHTML; const c = page.cloneNode(true); c.querySelectorAll('tr.wp-gaprow').forEach(function (r) { r.remove(); }); return c.innerHTML; }
  function tablesNow() { return Array.prototype.filter.call(page.querySelectorAll('table'), function (t) { return t.rows.length && !t.parentElement.closest('table'); }); }
  function sizePicture(img, w, h) { img.setAttribute('width', String(w)); img.setAttribute('height', String(h)); img.style.width = w + 'px'; img.style.height = h + 'px'; }
  function maxPicture() { return { w: textWidth(), h: textHeight() - 12 }; }
  function fitPictures() {                                      // e.g. a tall pasted picture, or A4 after Letter: scaled down to fit one page
    const m = maxPicture();
    page.querySelectorAll('img').forEach(function (img) {
      const w = parseInt(img.getAttribute('width'), 10), h = parseInt(img.getAttribute('height'), 10); if (!(w > m.w || h > m.h) || !w || !h) return;
      const k = Math.min(m.w / w, m.h / h); sizePicture(img, Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k)));
    });
  }
  function fitTables() {                                        // a table too wide for the page is shown with equal columns that fit (only on screen and paper; the saved table is not changed)
    const all = page.querySelectorAll('table');
    all.forEach(function (t) { if (t.classList.contains('wp-wide')) { t.classList.remove('wp-wide'); if (!t.className) t.removeAttribute('class'); } });
    Array.prototype.filter.call(all, function (t) { const p = t.parentElement, cs = getComputedStyle(p); return t.offsetWidth > p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 1; }).forEach(function (t) { t.classList.add('wp-wide'); });
  }
  function setZones(zones) {                                    // [{ start, end } or null, one for each page end]: the bands of the sheet that no line may use
    const list = zones.filter(Boolean);
    while (breaksEl.childNodes.length > list.length * 2) breaksEl.lastChild.remove();
    while (breaksEl.childNodes.length < list.length * 2) { const i = document.createElement('i'); i.className = breaksEl.childNodes.length % 2 ? 'wp-zone' : 'wp-push'; breaksEl.appendChild(i); }
    let used = 0;
    list.forEach(function (z, k) {
      const a = breaksEl.childNodes[2 * k], b = breaksEl.childNodes[2 * k + 1], push = Math.max(0, z.start - used) + 'px', size = Math.max(0, z.end - z.start) + 'px';
      if (a.style.height !== push) a.style.height = push; if (b.style.height !== size) b.style.height = size; used = z.end;
    });
  }
  function measurer() { const scale = sheet.getBoundingClientRect().width / PAPER[S.paper].w || 1; return function (y) { return (y - sheet.getBoundingClientRect().top) / scale; }; }
  function heightOf(e, Y) { const q = e.getBoundingClientRect(); return Y(q.bottom) - Y(q.top); }
  function contentEnd(Y) {                                      // the bottom of the last line (or table, picture or rule) in the document
    let n = page.lastChild;
    while (n && n.nodeType === 1 && !/^(TABLE|IMG|HR|BR)$/.test(n.nodeName) && n.lastChild) n = n.lastChild;
    if (!n) return 0;
    if (n.nodeType === 3) { const r = document.createRange(); r.selectNodeContents(n); const rs = r.getClientRects(); if (rs.length) return Y(rs[rs.length - 1].bottom); n = n.parentElement; }
    if (n.nodeType !== 1) n = n.parentElement;
    return Y(n.getBoundingClientRect().bottom);
  }
  /* add page ends until the last line is on the last page, and take away empty pages after it (but keep at least `keep`, so a page break
     always starts a new page) */
  function fill(zones, keep, Y) {
    const step = PAPER[S.paper].h + GAP, room = textHeight();
    for (let tries = 0; tries < 20; tries++) {
      setZones(zones); const n = zones.length, end = contentEnd(Y);
      if (end > limitOf(n) + 0.5 && n < MAXPAGES - 1) {
        const add = Math.min(MAXPAGES - 1 - n, Math.max(1, Math.ceil((end - limitOf(n)) / room)));
        for (let i = 0; i < add; i++) zones.push(zoneAt(n + i));
        setZones(zones);
        if (contentEnd(Y) - end < add * step - 2) continue;
        zones.length = n; setZones(zones);                       // something that fits no page would only be pushed further down: stop here
      } else if (n > keep && end <= pageTop(n) + MARGIN + 0.5) { zones.length = Math.max(keep, Math.ceil((end - limitOf(0) - 0.5) / step)); setZones(zones); }
      break;
    }
    return zones;
  }
  /* the usual documents (words, pictures, short tables, page breaks): the page ends are in their normal places except at page breaks.
     While every page break stays where it was, last time's page ends are checked and kept, so typing needs no new layout work. */
  function breakStart(hr, k, Y) { const q = hr.getBoundingClientRect(); return pageOf(Y(q.top)) < k ? pageTop(k) + MARGIN : Y(q.bottom) + 0.5; }   // two breaks together leave an empty page
  function stillRight(was, breaks, Y) {
    if (was.paper !== S.paper || breaks.length !== was.marks.length) return false;
    setZones(was.zones); let keep = 0;
    return was.marks.every(function (m, i) {
      if (m.hr !== breaks[i]) return false;
      const k = Math.max(pageOf(Y(m.hr.getBoundingClientRect().top)), keep); keep = k + 1;
      return k === m.k && Math.abs(zoneAt(k, breakStart(m.hr, k, Y)).start - m.start) < 0.6;
    });
  }
  function layText(breaks, Y) {
    if (kept && stillRight(kept, breaks, Y)) return { zones: fill(kept.zones.slice(), kept.keep, Y), keep: kept.keep, marks: kept.marks };
    let zones = []; for (let k = 0; k < pageCount - 1; k++) zones.push(zoneAt(k));
    const marks = []; let keep = 0;
    breaks.forEach(function (hr) {
      zones = fill(zones, keep, Y);                              // every page up to this break is laid out first
      const k = Math.min(MAXPAGES - 2, Math.max(pageOf(Y(hr.getBoundingClientRect().top)), keep));
      while (zones.length <= k) zones.push(zoneAt(zones.length));
      zones[k] = zoneAt(k, breakStart(hr, k, Y)); marks.push({ hr: hr, k: k, start: zones[k].start }); keep = k + 1;
    });
    return { zones: fill(zones, keep, Y), keep: keep, marks: marks };
  }
  /* with a table longer than a page, the page ends are placed one at a time from the top, until nothing special is left */
  function layTables(breaks, long, Y) {
    const zones = [], through = {}; let b = 0, keep = 0;
    setZones(zones);
    for (let k = 0; k < MAXPAGES - 1; k++) {
      let from;
      if (b < breaks.length && Y(breaks[b].getBoundingClientRect().top) <= limitOf(k) + 8) { from = breakStart(breaks[b], k, Y); b++; keep = k + 1; }
      else {
        const t = splitTable(k, long, Y);
        if (t && t.done) { zones.push(null); if (t.through) through[k] = true; continue; }
        if (t && t.tail !== undefined) { from = t.tail + 0.5; if (t.through) through[k] = true; }
        else if (!t && contentEnd(Y) <= limitOf(k) + 0.5) break;
      }
      zones.push(zoneAt(k, from)); setZones(zones);
      if (b >= breaks.length && long.every(function (x) { return Y(x.getBoundingClientRect().bottom) <= limitOf(k) + 0.5; })) break;
    }
    return { zones: fill(zones, keep, Y), through: through };
  }
  /* a long table that crosses the end of page k: null (none does), {move} (all of it goes on to the next page), {done} (a spacer row
     splits it, or one row is too tall for any page and runs on) or {tail} (the page ends just below it) */
  function splitTable(k, long, Y) {
    const limit = limitOf(k), next = nextOf(k), top = pageTop(k) + MARGIN;
    const box = function (e) { const q = e.getBoundingClientRect(); return { top: Y(q.top), bottom: Y(q.bottom) }; };
    for (let i = 0; i < long.length; i++) {
      const tb = box(long[i]); if (tb.top >= limit - 0.5 || tb.bottom <= limit + 0.5) continue;
      const rows = rowsOf(long[i]); let j = 0, over = false;
      while (j < rows.length && box(rows[j]).bottom <= limit + 0.5) j++;
      if (j < rows.length && box(rows[j]).top <= top + 6) {       // this row already starts at the top of a page: moving it would not help
        if (box(rows[j]).bottom >= next - 0.5) return { done: true, through: true };
        j++; over = true;
      }
      if (j >= rows.length) return tb.bottom <= next ? { tail: tb.bottom, through: over } : { done: true, through: true };
      if (j === 0) return { move: true };
      const row = rows[j], gr = document.createElement('tr'), td = document.createElement('td'), was = box(row).top;
      gr.className = 'wp-gaprow'; gr.contentEditable = 'false'; gr.setAttribute('aria-hidden', 'true');
      td.colSpan = rows.reduce(function (most, r) { return Math.max(most, Array.prototype.reduce.call(r.cells, function (n, c) { return n + (c.colSpan || 1); }, 0)); }, 1);
      td.style.height = Math.max(0, next - was) + 'px'; gr.appendChild(td); row.parentNode.insertBefore(gr, row);
      const off = box(row).top - next; if (Math.abs(off) > 0.5) td.style.height = Math.max(0, next - was - off) + 'px';     // table borders can add a pixel
      return { done: true, through: over };
    }
    return null;
  }
  function paginate() {
    if (laying || !sheet.getBoundingClientRect().width) return;      // not on screen: it is laid out when it is shown
    laying = true; const scrolled = desk.scrollTop;
    try {
      stripGapRows(); fitPictures(); fitTables();
      const Y = measurer(), breaks = Array.prototype.filter.call(page.querySelectorAll('hr[data-pb]'), function (h) { return !h.closest('table'); });
      const long = tablesNow().filter(function (t) { return heightOf(t, Y) > textHeight() - 1; });
      let r;
      if (long.length) { r = layTables(breaks, long, Y); kept = null; }
      else { r = layText(breaks, Y); r.through = {}; kept = { paper: S.paper, zones: r.zones.slice(), keep: r.keep, marks: r.marks }; }
      drawPages(r.zones, r.through);
    } finally { laying = false; if (desk.scrollTop !== scrolled) desk.scrollTop = scrolled; }
    showPage();
  }
  /* the white sheets behind the words; on top, covers over the margins (so no paragraph border or shading crosses a page end), the gaps
     with "Page 2 of 3", and the page numbers as they will print */
  function drawPages(zones, through) {
    const n = zones.length + 1, H = PAPER[S.paper].h; pageCount = n;
    const minH = (n * H + (n - 1) * GAP) + 'px'; if (page.style.minHeight !== minH) page.style.minHeight = minH;
    const foot = zones.map(function (z, k) { return through[k] ? -1 : Math.max(limitOf(k), z ? z.start : 0); });   // where each bottom margin's cover starts (-1: none)
    const key = n + '|' + S.paper + '|' + S.pageNums + '|' + foot.join(','); if (key === drawnKey) return; drawnKey = key;
    papersEl.textContent = ''; gapsEl.textContent = '';
    const band = function (cls, y, h) { const d = el('div', cls); d.style.top = y + 'px'; d.style.height = Math.max(0, h) + 'px'; gapsEl.appendChild(d); return d; };
    for (let k = 0; k < n; k++) {
      const paperEl = el('div', 'wp-paper'); paperEl.style.top = pageTop(k) + 'px'; paperEl.style.height = H + 'px'; papersEl.appendChild(paperEl);
      if (k > 0 && foot[k - 1] >= 0) band('wp-mask', pageTop(k), MARGIN);
      if (k < n - 1 && foot[k] >= 0) band('wp-mask', foot[k], pageTop(k) + H - foot[k]);
      band('wp-gap' + (k ? (through[k - 1] ? ' through' : '') : ' first'), pageTop(k) - GAP, GAP).appendChild(el('span', 'wp-pagetag', 'Page ' + (k + 1) + ' of ' + n));
      if (S.pageNums) { const num = el('span', 'wp-pnum', String(k + 1)); num.style.top = (pageTop(k) + H - 60) + 'px'; gapsEl.appendChild(num); }
    }
  }
  function caretRect() {
    const s = sel(); if (!s || !s.focusNode) return null; const r = document.createRange(); r.setStart(s.focusNode, Math.min(s.focusOffset, lenOf(s.focusNode))); r.collapse(true);
    let box = r.getClientRects()[0];
    if (!box || !box.height) { let n = s.focusNode; if (n.nodeType === 1) n = n.childNodes[Math.min(s.focusOffset, n.childNodes.length - 1)] || n; if (n.nodeType !== 1) n = n.parentElement; if (!n) return null; box = n.getBoundingClientRect(); }
    return box;
  }
  function caretPage() { const box = caretRect(); return box ? Math.min(pageCount - 1, pageOf(measurer()((box.top + box.bottom) / 2))) : 0; }
  function showPage() { statPages.textContent = sel() ? 'Page ' + (caretPage() + 1) + ' of ' + pageCount : pageCount + (pageCount === 1 ? ' page' : ' pages'); }
  function showCaret() { const box = caretRect(); if (!box) return; const d = desk.getBoundingClientRect(); if (box.bottom > d.bottom - 12) desk.scrollTop += box.bottom - d.bottom + 48; else if (box.top < d.top + 12) desk.scrollTop -= d.top - box.top + 48; }

  /* ---------- paper, zoom, counts, saving ---------- */
  function paper() { sheet.style.width = PAPER[S.paper].w + 'px'; paginate(); counts(); }
  function zoomTo(z) { S.zoom = Math.max(50, Math.min(200, z)); sheet.style.zoom = S.zoom / 100; zoomLab.textContent = S.zoom + '%'; paginate(); }
  function zoom(d) { zoomTo(S.zoom + d); }
  function counts() {
    clearTimeout(statusRaf); statusRaf = setTimeout(function () {
      const t = page.innerText || '', words = (t.match(/\S+/g) || []).length, chars = t.replace(/\n/g, '').length;
      statWords.textContent = words + (words === 1 ? ' word' : ' words') + ' · ' + chars + ' characters'; showPage();
    }, 80);
  }
  function docHtml() { return DS.sanitize(cleanPageHtml().replace(/ class="wp-sel"/g, '')); }
  function writeSave() {
    saveTimer = 0; let html; try { html = docHtml(); } catch (e) { return; }
    const data = { n: S.name, h: html, p: S.paper, pn: S.pageNums }, size = JSON.stringify(data).length;
    if (size > MAXSAVE) { stateEl.textContent = '⚠ Too big to keep automatically. Please download a copy.'; stateEl.className = 'wp-state bad'; return; }
    const ok = CC.keep.save(KEY, data); stateEl.textContent = ok ? '✔ Kept on this computer for ' + CC.keep.hours + ' hours' : '⚠ Could not keep a copy. Please download one.'; stateEl.className = 'wp-state' + (ok ? '' : ' bad');
  }
  function scheduleSave() { stateEl.textContent = 'Saving…'; stateEl.className = 'wp-state'; clearTimeout(saveTimer); saveTimer = setTimeout(writeSave, 700); }
  function flush() { if (saveTimer) { clearTimeout(saveTimer); writeSave(); } }
  function changed() { paginate(); counts(); scheduleSave(); refreshSoon(); }
  /* the lit toolbar buttons catch up when typing pauses for a moment: asking the browser for all of them after every key made typing slow */
  let refreshT = 0;
  function refreshSoon() { clearTimeout(refreshT); refreshT = setTimeout(function () { if (root.isConnected && !host.hidden) refresh(); }, 150); }
  function load() {
    const d = CC.keep.load(KEY); let ok = false;
    if (d && typeof d === 'object' && typeof d.h === 'string') {
      const root0 = DS.fragment(d.h); page.innerHTML = root0.innerHTML || '<div><br></div>'; S.name = DF.safeName(typeof d.n === 'string' ? d.n : '', 'My document'); S.paper = d.p === 'letter' ? 'letter' : 'a4'; S.pageNums = d.pn === true; ok = true;
    } else page.innerHTML = '<div><br></div>';
    tail(); nameIn.value = S.name; paper(); zoomTo(100); return ok;
  }
  function tail() { const last = page.lastElementChild; if (!last || /^(TABLE|HR)$/.test(last.nodeName)) { const d = document.createElement('div'); d.appendChild(document.createElement('br')); page.appendChild(d); } }
  function newDoc() {
    const body = el('div', 'wp-form'); body.appendChild(el('p', null, 'This clears the page and removes the copy kept on this computer. Download your work first if you want to keep it.'));
    dialog('📄 Start a new document?', body, function () { begin(true); page.innerHTML = '<div><br></div>'; S.name = 'My document'; nameIn.value = S.name; selImg = null; undo.length = 0; redo.length = 0; CC.keep.drop(KEY); changed(); page.focus(); say('A new, empty document.'); return true; });
  }

  /* ---------- downloads and printing ---------- */
  function matchColumns(copyRoot) {                            // the tables in the Word file get the column widths seen on screen
    const live = tablesNow(), copy = copyRoot.querySelectorAll('table'), k = sheet.getBoundingClientRect().width / PAPER[S.paper].w; if (!k || live.length !== copy.length) return;
    live.forEach(function (t, i) {
      const a = rowsOf(t)[0], b = copy[i].rows[0]; if (!a || !b || a.cells.length !== b.cells.length) return;
      Array.prototype.forEach.call(a.cells, function (c, j) { const w = Math.round(c.getBoundingClientRect().width / k); if (w >= 20 && w <= 1600) b.cells[j].style.width = w + 'px'; });   // a very narrow column: Word shares the width equally
    });
  }
  function baseName() { S.name = DF.safeName(nameIn.value, 'My document'); return S.name; }
  function download(kind) {
    const name = baseName(), root0 = DS.fragment(docHtml()); if (kind === 'docx') matchColumns(root0);
    try {
      if (kind === 'docx') CC.docx.saveDocx(root0, name, { page: S.paper, pageNumbers: S.pageNums }).then(function () { say('Saved ' + name + '.docx in your Downloads folder.'); }, function () { say('The Word file could not be made.', 'bad'); });
      else if (kind === 'html') { CC.docx.saveHtml(root0, name); say('Saved ' + name + '.html in your Downloads folder.'); }
      else if (kind === 'txt') { CC.docx.saveText(root0, name); say('Saved ' + name + '.txt in your Downloads folder.'); }
      else if (kind === 'pdf') printDoc();
    } catch (e) { say('The file could not be made.', 'bad'); }
  }
  let printPage = null;
  function preparePrint() {
    cleanPrint(); const st = document.createElement('style'); st.id = 'wp-page-css'; st.textContent = '@media print{@page{size:' + (S.paper === 'a4' ? 'A4' : 'letter') + ';margin:2.54cm' + (S.pageNums ? ';@bottom-center{content:counter(page)}' : '') + '}}'; document.head.appendChild(st);
    printPage = el('div', 'wp-printpage'); printPage.appendChild(DS.fragment(docHtml())); matchPrintTables(printPage); document.body.appendChild(printPage); document.body.classList.add('wp-printing');
  }
  function matchPrintTables(copyRoot) {                         // on paper too, a wide table is narrowed to fit, and only a table longer than a page is split between pages
    const live = tablesNow(), copy = copyRoot.querySelectorAll('table'); if (live.length !== copy.length) return;
    const Y = measurer();
    live.forEach(function (t, i) { if (t.classList.contains('wp-wide')) copy[i].classList.add('wp-wide'); if (heightOf(t, Y) > textHeight() - 1) copy[i].classList.add('wp-long'); });
  }
  function cleanPrint() { document.body.classList.remove('wp-printing'); const st = document.getElementById('wp-page-css'); if (st) st.remove(); if (printPage) { printPage.remove(); printPage = null; } }
  function printDoc() { preparePrint(); say('In the print window, choose “Save as PDF” to make a PDF file.'); try { if (!DF.noDownload) window.print(); } catch (e) { } setTimeout(cleanPrint, DF.noDownload ? 200 : 60000); }

  /* ---------- everything arriving from outside goes through the cleaner ---------- */
  page.addEventListener('paste', function (e) {
    e.preventDefault(); remember(); const cd = e.clipboardData; if (!cd) return;
    const files = Array.prototype.filter.call(cd.files || [], function (f) { return /^image\//.test(f.type); });
    if (files.length) { importFile(files[0]); return; }
    const html = cd.getData('text/html'), text = cd.getData('text/plain');
    if (html) insertHTML(DS.sanitize(html)); else if (text) insertText(text.slice(0, 1000000));
  });
  page.addEventListener('dragstart', function () { internalDrag = true; });
  page.addEventListener('dragend', function () { internalDrag = false; });
  page.addEventListener('dragover', function (e) { e.preventDefault(); });
  page.addEventListener('drop', function (e) {
    if (internalDrag) { begin(true); setTimeout(endChange, 0); return; }                                // a move inside the page is the browser's own and holds only what the page already had
    e.preventDefault(); const dt = e.dataTransfer; if (!dt) return;
    let r = null; try { if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(e.clientX, e.clientY); else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(e.clientX, e.clientY); r = document.createRange(); r.setStart(p.offsetNode, p.offset); } } catch (x) { }
    if (r && inPage(r.startContainer)) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); remember(); }
    const files = Array.prototype.filter.call(dt.files || [], function (f) { return /^image\//.test(f.type); });
    if (files.length) { importFile(files[0]); return; }
    const html = dt.getData('text/html'), text = dt.getData('text/plain'); if (html) insertHTML(DS.sanitize(html)); else if (text) insertText(text.slice(0, 1000000));
  });
  page.addEventListener('beforeinput', function (e) {
    stripGapRows();                                          // the browser edits the plain document
    if (e.inputType === 'historyUndo') { e.preventDefault(); doUndo(); return; } if (e.inputType === 'historyRedo') { e.preventDefault(); doRedo(); return; }
    if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') { return; }
    if (!e.isComposing) typing();
  });
  page.addEventListener('input', function () { tidy(); changed(); showCaret(); });
  page.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG') paginate(); }, true);       // a picture that has just opened can move the page ends
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { paginate(); });
  page.addEventListener('click', function (e) { if (e.target.nodeName === 'IMG') { selectPicture(e.target); } else if (selImg) selectPicture(null); remember(); refresh(); });
  page.addEventListener('keyup', function () { remember(); });
  /* ---------- tables, resized with the mouse (as in Word): drag the line between two columns to share their width differently,
     the right edge to make the table wider or narrower, the line under a row to make it taller, or the small square at the
     bottom-right corner to make the whole table bigger or smaller. One drag is one step of undo. ---------- */
  const grip = el('div', 'wp-tgrip'); grip.setAttribute('aria-hidden', 'true'); grip.hidden = true; sheet.appendChild(grip);
  const NEAR = 5; let tdrag = null;
  const zoomK = function () { return sheet.getBoundingClientRect().width / PAPER[S.paper].w || 1; };
  const realRows = function (t) { return Array.prototype.filter.call(t.rows, function (r) { return !r.classList.contains('wp-gaprow'); }); };
  const plainRow = function (r) { return Array.prototype.every.call(r.cells, function (c) { return (parseInt(c.getAttribute('colspan'), 10) || 1) === 1; }); };
  /* what the pointer is on: a column line, the right edge, a row line or the corner of a table (null: none) */
  function tableSpot(x, y) {
    const tbls = tablesNow();
    for (let n = 0; n < tbls.length; n++) {
      const t = tbls[n], r = t.getBoundingClientRect();
      if (x < r.left - NEAR || x > r.right + NEAR || y < r.top - NEAR || y > r.bottom + NEAR) continue;
      if (Math.abs(x - r.right) <= 8 && Math.abs(y - r.bottom) <= 8) return { kind: 'corner', t: t };
      const rows = realRows(t), cols = rows.filter(plainRow)[0];
      if (cols && y >= r.top && y <= r.bottom) for (let i = 0; i < cols.cells.length; i++) { const cr = cols.cells[i].getBoundingClientRect(); if (Math.abs(x - cr.right) <= NEAR) return { kind: i === cols.cells.length - 1 ? 'edge' : 'col', t: t, i: i }; }
      if (x >= r.left && x <= r.right) for (let i = 0; i < rows.length; i++) { const rr = rows[i].getBoundingClientRect(); if (Math.abs(y - rr.bottom) <= NEAR) return { kind: 'row', t: t, i: i }; }
      return { kind: 'in', t: t };
    }
    return null;
  }
  /* the widths go on every cell (a joined cell gets the width of the columns it covers): the saved copy and Word read them there */
  function setWidths(t, w) {
    realRows(t).forEach(function (r) { let col = 0; Array.prototype.forEach.call(r.cells, function (c) { const span = parseInt(c.getAttribute('colspan'), 10) || 1; let sum = 0; for (let k = 0; k < span && col + k < w.length; k++) sum += w[col + k]; col += span; if (sum) c.style.width = Math.round(sum) + 'px'; }); });
  }
  function setHeight(row, h) { Array.prototype.forEach.call(row.cells, function (c) { c.style.height = Math.round(h) + 'px'; }); }
  function showGrip(t) {
    if (!t) { grip.hidden = true; return; }
    const k = zoomK(), r = t.getBoundingClientRect(), s = sheet.getBoundingClientRect();
    grip.style.left = ((r.right - s.left) / k - 4) + 'px'; grip.style.top = ((r.bottom - s.top) / k - 4) + 'px'; grip.hidden = false;
  }
  page.addEventListener('mousemove', function (e) {
    if (tdrag || e.buttons) return;
    const h = tableSpot(e.clientX, e.clientY), c = !h ? '' : h.kind === 'col' || h.kind === 'edge' ? 'col-resize' : h.kind === 'row' ? 'row-resize' : h.kind === 'corner' ? 'nwse-resize' : '';
    if (page.style.cursor !== c) page.style.cursor = c;
    showGrip(h ? h.t : null);
  });
  page.addEventListener('mouseleave', function () { if (!tdrag) { page.style.cursor = ''; grip.hidden = true; } });
  page.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return;
    const h = tableSpot(e.clientX, e.clientY); if (!h || h.kind === 'in') return;
    e.preventDefault(); e.stopImmediatePropagation(); begin(true); stripGapRows();
    const t = h.t, k = zoomK(), rows = realRows(t), cols = rows.filter(plainRow)[0];
    t.classList.remove('wp-wide');
    tdrag = { h: h, x: e.clientX, y: e.clientY, k: k, rows: rows, moved: false, max: textWidth(),
      w: cols ? Array.prototype.map.call(cols.cells, function (c) { return c.getBoundingClientRect().width / k; }) : null,
      hs: rows.map(function (r) { return r.getBoundingClientRect().height / k; }),
      min: cols ? Math.max(24, parseFloat(getComputedStyle(cols.cells[0]).minWidth) || 0) : 24 };
    if (!tdrag.w && h.kind !== 'row') { tdrag = null; undo.pop(); return; }     /* every row has joined cells: the columns cannot be dragged */
    document.addEventListener('mousemove', dragMove); document.addEventListener('mouseup', dragEnd);
  }, true);
  function dragMove(e) {
    const d = tdrag; if (!d) return; const dx = (e.clientX - d.x) / d.k, dy = (e.clientY - d.y) / d.k, h = d.h;
    if (!d.moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return; d.moved = true;
    const w = d.w ? d.w.slice() : null, total = w ? w.reduce(function (a, b) { return a + b; }, 0) : 0;
    if (h.kind === 'col') {                                  /* the column grows into the ones on its right; when they are as narrow as they go, the table grows (up to the margin) */
      if (dx >= 0) { let need = dx; for (let j = h.i + 1; j < w.length && need > 0; j++) { const give = Math.min(need, w[j] - d.min); if (give > 0) { w[j] -= give; need -= give; } } const grow = Math.min(need, Math.max(0, d.max - total)); w[h.i] += dx - need + grow; }
      else { const take = Math.min(-dx, w[h.i] - d.min); w[h.i] -= take; w[h.i + 1] += take; }
      setWidths(h.t, w);
    }
    else if (h.kind === 'edge') { const last = w.length - 1; w[last] = Math.max(d.min, Math.min(w[last] + (d.max - total), w[last] + dx)); setWidths(h.t, w); }
    else if (h.kind === 'row') setHeight(d.rows[h.i], Math.max(20, Math.min(1000, d.hs[h.i] + dy)));
    else {                                                     /* the corner: every column and every row grows or shrinks together */
      const sx = Math.max(d.min * w.length / total, Math.min(d.max / total, (total + dx) / total)), H = d.hs.reduce(function (a, b) { return a + b; }, 0), sy = Math.max(0.2, Math.min(4, (H + dy) / H));
      setWidths(h.t, w.map(function (x) { return x * sx; })); d.rows.forEach(function (r, i) { setHeight(r, Math.max(20, Math.min(1000, d.hs[i] * sy))); });
    }
    showGrip(h.t);
  }
  function dragEnd() {
    const d = tdrag; tdrag = null; document.removeEventListener('mousemove', dragMove); document.removeEventListener('mouseup', dragEnd);
    if (!d) return; if (!d.moved) { undo.pop(); return; }      /* a click on a line without moving changes nothing */
    endChange(); refresh(); showGrip(d.h.t);
  }
  page.addEventListener('mouseup', function () { burst = false; remember(); });
  let down = null;                                             // a click in a page's top or bottom margin keeps the cursor on that page (the browser alone can take it to the next one)
  page.addEventListener('mousedown', function (e) { down = e.button === 0 && e.detail === 1 && !e.shiftKey ? { x: e.clientX, y: e.clientY } : null; });
  page.addEventListener('mouseup', function (e) {
    const at = down; down = null; if (!at || Math.abs(e.clientX - at.x) > 3 || Math.abs(e.clientY - at.y) > 3) return;
    const H = PAPER[S.paper].h, y = measurer()(at.y), k = Math.floor(y / (H + GAP)), rel = y - pageTop(k);
    if (k >= 0 && k < pageCount && rel <= H && (rel < MARGIN || rel > H - MARGIN)) setTimeout(function () { toPage(k); }, 0);
  });
  function toPage(k) {
    const s = sel(); if (!s || !s.isCollapsed || !s.modify) return; const was = s.getRangeAt(0).cloneRange();
    for (let i = 0; i < 4; i++) { const p = caretPage(); if (p === k) { remember(); refresh(); return; } s.modify('move', p > k ? 'backward' : 'forward', 'line'); }
    s.removeAllRanges(); s.addRange(was);
  }
  page.addEventListener('keydown', function (e) {
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey) {
      if (k === 'z' || k === 'Z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); return; }
      if (k === 'y' || k === 'Y') { e.preventDefault(); doRedo(); return; }
      if (k === 'k' || k === 'K') { e.preventDefault(); linkDialog(); return; }
      if (k === 'h' || k === 'H' || k === 'f' || k === 'F') { e.preventDefault(); findDialog(k === 'h' || k === 'H'); return; }
      if (k === 's' || k === 'S') { e.preventDefault(); btnDl.click(); return; }
      if (k === 'Enter') { e.preventDefault(); pageBreak(); return; }
    }
    if (k === 'Tab') {
      e.preventDefault(); const s1 = sel(), an = s1 && s1.anchorNode, ae = an && (an.nodeType === 1 ? an : an.parentElement);
      if (cellNow()) nextCell(e.shiftKey); else if (ae && ae.closest('li')) indent(e.shiftKey ? -1 : 1); else if (!e.shiftKey) insertText('	');
      return;
    }
    if (k === 'Escape') { const first = tabs.querySelector('.wp-tab.on'); if (first) first.focus(); return; }                          // leave the page with the keyboard
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].indexOf(k) >= 0) burst = false;
  });
  page.addEventListener('copy', function () { remember(); if (page.querySelector('tr.wp-gaprow')) { stripGapRows(); setTimeout(paginate, 0); } }); page.addEventListener('cut', function () { begin(true); setTimeout(endChange, 0); });
  root.addEventListener('mousedown', function (e) { if (e.target.closest('.wp-b') && !e.target.closest('.wp-dlg') ) e.preventDefault(); if (openPop && !e.target.closest('.wp-pop') && !e.target.closest('.wp-b')) closePop(); });
  root.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); if (e.key === 'F1' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setFold(!folded); } e.stopPropagation(); });
  document.addEventListener('selectionchange', onSelection);
  function onSelection() { if (host.hidden || !root.isConnected) return; if (sel()) { remember(); refreshSoon(); } }
  nameIn.addEventListener('input', function () { S.name = nameIn.value; scheduleSave(); }); nameIn.addEventListener('blur', function () { nameIn.value = DF.safeName(nameIn.value, 'My document'); S.name = nameIn.value; });
  btnNew.addEventListener('click', newDoc); btnPrint.addEventListener('click', printDoc);
  btnDl.addEventListener('click', function () {
    popover(btnDl, function (p) { [['docx', '📘 Word document (.docx)'], ['html', '🌐 Web page (.html)'], ['txt', '📄 Plain text (.txt)'], ['pdf', '📕 PDF (use the print window)']].forEach(function (x) { const b = tbtn(x[1], x[1]); b.classList.add('wide'); b.addEventListener('click', function () { closePop(); download(x[0]); }); p.appendChild(b); }); });
  });
  zoomOut.addEventListener('click', function () { zoom(-10); }); zoomIn.addEventListener('click', function () { zoom(10); });
  window.addEventListener('beforeprint', function () { if (!printPage && root.offsetParent !== null) preparePrint(); });      // Ctrl+P prints the document, not the whole site
  window.addEventListener('afterprint', cleanPrint);
  window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

  try { document.execCommand('styleWithCSS', false, true); document.execCommand('defaultParagraphSeparator', false, 'div'); } catch (e) { }
  const restored = load(); counts(); refresh();
  if (restored) say('Your document from earlier is back. It is kept for ' + CC.keep.hours + ' hours after your last change.');
  return {
    show: function () { try { document.execCommand('styleWithCSS', false, true); document.execCommand('defaultParagraphSeparator', false, 'div'); } catch (e) { } paginate(); counts(); setTimeout(function () { page.focus(); }, 0); },
    leave: function () { flush(); closePop(); },
    api: { page: page, S: S, layout: paginate, pages: function () { return pageCount; }, caretPage: caretPage, getHtml: docHtml, setHtml: function (h) { begin(true); page.innerHTML = DS.fragment(h).innerHTML || '<div><br></div>'; endChange(); }, undo: doUndo, redo: doRedo, insertTable: insertTable, addPicture: addPicture, download: download, flush: flush, cmd: exec, setStyle: setStyle, tableOp: tableOp, pictureOp: pictureOp, selectPicture: selectPicture, importFile: importFile, find: findAll, state: function () { return { undo: undo.length, redo: redo.length }; } }
  };
}
CC.tools = CC.tools || {}; CC.tools.writerMount = mount;
})();
