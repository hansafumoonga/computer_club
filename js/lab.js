/* lab.js - shared pieces for the "Computers and apps" games (Parts of a Computer, Network Builder, Type a Letter, Number Grid).
     CC.lab.home()    the level map of a game
     CC.lab.play()    one level: a top bar, the instruction, a "how to do it" box and the game's own area. The level is a list of steps;
                      each step has say (the instruction), tip (how to do it, shown after two slips, a long wait, or the lightbulb) and ok() (true when done).
     CC.lab.say()     reads a line out loud (used for the youngest years)
   Progress is kept with CC.keep (about 3 hours, on this computer only). Nothing is sent anywhere. */
(function () {
'use strict';
const CC = window.CC;
const L = CC.lab = {};
L.el = function (tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
L.esc = CC.esc;
L.sfx = function (n) { try { CC.sfx[n] && CC.sfx[n](); } catch (e) { } };
L.tone = function (f, o) { try { CC.audio.tone(f, o || { dur: .15, vol: .12 }); } catch (e) { } };
/* in a task, the words to type or change are written between two spaces: they are shown boxed, as they would look on the page */
L.mark = function (el, text) {
  el.textContent = '';
  String(text).split(/ {2,}/).forEach(function (part, i) {
    if (!part) return; if (el.firstChild) el.appendChild(document.createTextNode(' '));
    if (i % 2) { const k = document.createElement('b'); k.className = 'lb-kw'; k.textContent = part; el.appendChild(k); } else el.appendChild(document.createTextNode(part));
  });
};

/* ---------- voice ---------- */
let pick = null;
function voice() {
  if (!window.speechSynthesis) return null;
  const vs = speechSynthesis.getVoices().filter(function (v) { return v.localService && /^en/i.test(v.lang); });
  if (!vs.length) return null; if (pick && vs.indexOf(pick) >= 0) return pick;
  const prefs = [/aria|jenny|natural|neural/i, /zira|samantha|karen|moira|susan|hazel|libby|sonia|serena|tessa|fiona/i, /female/i];
  for (let i = 0; i < prefs.length; i++) { const f = vs.filter(function (v) { return prefs[i].test(v.name); })[0]; if (f) return (pick = f); }
  return (pick = vs[0]);
}
L.voiceOn = true;
L.hasVoice = function () { return !!voice(); };
L.hush = function () { if (window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) { } };
/* say(text) reads a line out loud. o: { force (ignore L.voiceOn), rate, onstart, onend } - the guide in Desktop Skills uses force and the callbacks */
L.say = function (text, o) {
  o = o || {};
  if ((!L.voiceOn && !o.force) || !window.speechSynthesis) return;
  const v = voice(), clean = String(text).replace(/[\u{1F000}-\u{1FFFF}\u{2190}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu, ' ').replace(/\s+/g, ' ').trim(); if (!v || !clean) return;
  try {
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(clean); u.voice = v; u.rate = o.rate || 0.82; u.pitch = 1.1; u.volume = 1;
    if (o.onstart) u.onstart = o.onstart; if (o.onend) { u.onend = o.onend; u.onerror = o.onend; }
    speechSynthesis.speak(u);
  } catch (e) { }
};

/* wait for the voice to finish its sentence before moving on (never less than minMs, never more than maxMs). Returns a function that cancels the wait. */
L.afterSpeech = function (cb, minMs, maxMs) {
  const t0 = performance.now(); let dead = false, quietAt = 0;
  const id = setInterval(function () {
    if (dead) return; const now = performance.now(), el = now - t0, sp = !!(window.speechSynthesis && (speechSynthesis.speaking || speechSynthesis.pending));
    if (sp) quietAt = 0; else if (!quietAt) quietAt = now;
    if ((el >= minMs && !sp && now - quietAt >= 450) || el >= maxMs) { dead = true; clearInterval(id); cb(); }
  }, 120);
  return function () { dead = true; clearInterval(id); };
};

/* ---------- progress ---------- */
L.load = function (id, year) {          // a damaged or hand-made saved copy is ignored, so a level map always draws
  const p = CC.keep.load(id + '_y' + year), obj = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); };
  return obj(p) && obj(p.done) && obj(p.stars) ? p : { done: {}, stars: {} };
};
L.save = function (id, year, p) { CC.keep.save(id + '_y' + year, p); };

/* ---------- the level map ---------- */
L.home = function (cfg) {   // { root, icon, title, sub, levels: [{ id, title, icon }], prog, onPick }
  L.hush(); CC.ui.close();
  const h = L.el('div', 'lb-home'); h.style.setProperty('--c', cfg.color || '#4d8dff');
  h.innerHTML = '<div class="lb-h1">' + cfg.icon + ' ' + L.esc(cfg.title) + '</div><p class="lb-h2">' + L.esc(cfg.sub || '') + '</p><div class="lb-map"></div>';
  const map = h.querySelector('.lb-map');
  cfg.levels.forEach(function (lv, i) {
    const done = !!cfg.prog.done[lv.id], st = cfg.prog.stars[lv.id] || 0, b = L.el('button', 'lb-card' + (done ? ' done' : ''));
    b.type = 'button'; b.dataset.lv = lv.id;
    b.innerHTML = '<span class="n">' + (i + 1) + '</span><span class="ic">' + lv.icon + '</span><span class="nm">' + L.esc(lv.title) + '</span><span class="st">' + [1, 2, 3].map(function (k) { return '<i class="' + (k <= st ? 'on' : '') + '">★</i>'; }).join('') + '</span>';
    b.addEventListener('click', function () { L.sfx('good'); cfg.onPick(lv); });
    map.appendChild(b);
  });
  if (cfg.cert) { const row = L.el('div', 'lb-certrow'), all = cfg.levels.every(function (lv) { return cfg.prog.done[lv.id]; }), b = L.el('button', 'btn big' + (all ? ' primary' : ''), all ? '🎓 My certificate' : '🔒 Finish every level to win your certificate'); b.type = 'button'; b.disabled = !all; if (all) b.addEventListener('click', function () { b.blur(); cfg.cert(); }); row.appendChild(b); h.appendChild(row); }
  cfg.root.innerHTML = ''; cfg.root.appendChild(h);
};

/* ---------- the lesson: every level TEACHES first, then asks ----------
   A lesson is a few slides: a picture, a heading and one to three short lines. Years 1 and 2 hear every slide read out loud;
   older years can press the speaker. The level starts when the last slide is finished (or with Skip).
   over: an element to keep (a level being played): the lesson is shown in its place and then it comes back, work and all. */
L.lesson = function (cfg) {   // { root, slides: [{ h, p: [lines], art (html), say }], title, speak, onDone, onHome, over }
  const lastLabel = cfg.over ? 'Back to my work ▶' : 'Start ▶';
  L.hush(); CC.ui.close();
  const slides = cfg.slides, w = L.el('div', 'lb-lesson'); let i = 0;
  w.tabIndex = 0;
  w.innerHTML = '<div class="lb-top"><button type="button" class="btn lb-back" title="Levels" aria-label="levels">🗺️</button><b class="lb-lv"></b><span class="lb-dots"></span><button type="button" class="btn lb-voice" title="Read it to me" aria-label="read it to me">🔊</button><button type="button" class="btn lb-skip" title="Skip the lesson">Skip ⏭</button></div>' +
    '<div class="lb-slide"><div class="art"></div><div class="txt"><span class="tag">📖 First, let us learn</span><h3></h3><ul></ul></div></div>' +
    '<div class="lb-nav"><button type="button" class="btn big lb-prev">◀ Back</button><span class="lb-clicknext" hidden></span><button type="button" class="btn big primary lb-next"></button></div>';
  const q = function (x) { return w.querySelector(x); };
  q('.lb-lv').textContent = cfg.title || '';
  const read = function () { const s = slides[i]; L.say((s.say || (s.h + (/[.?!]$/.test(s.h) ? ' ' : '. ') + (s.p || []).join(' '))) + (cfg.nudge ? ' ' + (i === slides.length - 1 ? (cfg.over ? 'Click Back to my work.' : 'Click Start.') : 'Click Next.') : '')); };
  function show() {
    const s = slides[i]; q('.art').innerHTML = s.art || ''; q('.txt h3').textContent = s.h; q('.txt ul').innerHTML = (s.p || []).map(function (x) { return '<li>' + L.esc(x) + '</li>'; }).join('');   // (.txt: a picture may hold its own list)
    q('.lb-dots').innerHTML = slides.map(function (x, k) { return '<i class="' + (k < i ? 'd' : k === i ? 'c' : '') + '"></i>'; }).join('');
    q('.lb-prev').style.visibility = i ? 'visible' : 'hidden'; q('.lb-next').textContent = i === slides.length - 1 ? lastLabel : 'Next ▶';
    /* the youngest learners are told what to press, and the button flickers so it cannot be missed */
    q('.lb-next').classList.toggle('nudge', !!cfg.nudge); const cn = q('.lb-clicknext'); cn.hidden = !cfg.nudge; cn.textContent = i === slides.length - 1 ? (cfg.over ? 'Click Back to my work' : 'Click Start') : 'Click Next';
    const sl = q('.lb-slide'); sl.classList.remove('in'); void sl.offsetWidth; sl.classList.add('in');
    if (cfg.speak) read(); else L.hush();
  }
  const done = function () { L.hush(); if (cfg.over) { w.remove(); cfg.over.style.display = ''; } cfg.onDone(); };
  const next = function () { if (i < slides.length - 1) { i++; L.sfx('tick'); show(); } else { L.sfx('good'); done(); } };
  q('.lb-next').addEventListener('click', function (e) { e.currentTarget.blur(); w.focus(); next(); });
  q('.lb-prev').addEventListener('click', function (e) { e.currentTarget.blur(); w.focus(); if (i) { i--; show(); } });
  q('.lb-skip').addEventListener('click', done); q('.lb-back').addEventListener('click', function () { L.hush(); cfg.onHome(); });
  q('.lb-voice').addEventListener('click', function (e) { e.currentTarget.blur(); const was = L.voiceOn; L.voiceOn = true; read(); L.voiceOn = was; });
  w.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('button')) { e.stopPropagation(); return; }   /* a button with the focus does its own job: Back goes back, Skip skips */
    if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); next(); } else if (e.key === 'ArrowLeft' && i) { e.preventDefault(); i--; show(); }
  });
  if (cfg.over) cfg.over.style.display = 'none'; else cfg.root.innerHTML = '';
  cfg.root.appendChild(w); show(); setTimeout(function () { if (w.isConnected) w.focus(); }, 60);
};

/* ---------- the keyboard way to do a mouse step, for a tablet keyboard (Type a Letter and Number Grid only: their steps
   check the result, so every one of them can be done with the keys) ---------- */
L.keyTip = function (game, s) {
  if (game !== 'letter' && game !== 'grid') return '';
  const text = [s.say, s.sub].concat(s.tip || []).join(' ');
  const apple = /Mac|iPad|iPhone/i.test(navigator.platform || ''), cmd = apple ? '⌘' : 'CTRL';
  const out = [];
  if (game === 'grid') {
    if (/fill handle|small square/i.test(text)) out.push('No mouse? Tap the cell, press ' + cmd + ' + C, hold SHIFT and press the arrow keys to the last cell, then press ' + cmd + ' + V.');
    else if (/\bdrag|press on|press and hold/i.test(text)) out.push('No mouse? Tap the first cell, then hold SHIFT and press the arrow keys.');
    else if (/double-click/i.test(text)) out.push('No mouse? Tap the cell, type the whole new entry and press ENTER.');
  } else {
    if (/right-click|right mouse button/i.test(text)) out.push('No mouse? Tap the page, put the cursor after the red word with the arrow keys, delete it with ⌫ and type it correctly.');
    else if (!/picture/i.test(text) && /double-click|\bdrag|press just before|\bselect (the|it|them)\b/i.test(text)) out.push('No mouse? Tap the page, move with the arrow keys, then hold SHIFT and press the arrow keys to select.');   // (a picture is chosen with a tap)
  }
  if (apple && /\bCTRL\b/.test(text)) out.push('On this keyboard, use ⌘ (Command) where it says CTRL.');
  return out.join(' ');
};

/* ---------- one level ---------- */
const IDLE_MS = 25000;
L.play = function (cfg) {   // { root, stage, lv: { id, title, steps }, n (level number), speak (read aloud), voiceButton (read when asked), lesson (slides, title...), build(body, api), onHome, onDone(stars) }
  L.hush(); CC.ui.close();
  const steps = cfg.lv.steps, p = L.el('div', 'lb-play');
  p.innerHTML = '<div class="lb-top"><button type="button" class="btn lb-back" title="Levels" aria-label="levels">🗺️</button><b class="lb-lv"></b><span class="lb-dots"></span>' +
    (cfg.lesson ? '<button type="button" class="btn lb-book" title="See the lesson again" aria-label="see the lesson again">📖</button>' : '') + (cfg.speak ? '<button type="button" class="btn lb-voice" title="Say it again" aria-label="say it again">🔊</button>' : cfg.voiceButton ? '<button type="button" class="btn lb-voice" title="Read it to me" aria-label="read it to me">🔊</button>' : '') +
    '<button type="button" class="btn lb-again" title="Start this level again" aria-label="start this level again">↺</button><button type="button" class="btn lb-tipb" title="How do I do it?" aria-label="how do I do it">💡</button></div>' +
    '<div class="lb-msg"><b class="say"></b><i class="sub"></i><small class="kt" hidden></small></div><div class="lb-help" hidden></div><div class="lb-body"></div>';
  cfg.root.innerHTML = ''; cfg.root.appendChild(p);
  const q = function (s) { return p.querySelector(s); }, msg = q('.lb-msg'), help = q('.lb-help');
  q('.lb-lv').textContent = 'Level ' + cfg.n + ' · ' + cfg.lv.title;
  const offs = [];
  const st = { i: 0, max: 0, miss: 0, tips: 0, locked: false, dead: false, peek: false, work: false, sure: false, idle: 0, flash: 0, timer: 0, ahead: {}, back: -1 };
  const cur = function () { return steps[st.i]; };
  /* the steps as numbered buttons: a step already reached can be opened again (to redo it), and from there the child can jump back
     to the furthest step reached. A later step that is already done shows a tick. */
  function dots() {
    const box = q('.lb-dots'); box.textContent = '';
    steps.forEach(function (x, k) {
      const b = L.el('button', 'btn lb-dot' + (k === st.i ? ' c' : k < st.i || (k <= st.max && st.done[k]) ? ' d' : st.ahead[k] ? ' a' : ''), String(k + 1)); b.type = 'button';
      const can = k !== st.i && k <= st.max; b.disabled = !can; b.dataset.k = k;
      b.title = k === st.i ? 'Step ' + (k + 1) + ': you are here' : can ? 'Go to step ' + (k + 1) : 'Step ' + (k + 1);
      b.setAttribute('aria-label', b.title); box.appendChild(b);
    });
  }
  /* go to a step that was already reached: a step opened again waits for the child to do it again (it is not passed straight away) */
  function goTo(k) {
    if (st.dead || st.peek || CC.ui.active || k === st.i || k > st.max || k < 0) return;
    clearTimeout(st.timer); clearTimeout(st.flash); if (st.cancelWait) { st.cancelWait(); st.cancelWait = null; }
    st.back = k; begin(k);
    if (k < st.max) api.hint('Do step ' + (k + 1) + ' again. Then the lesson carries on to step ' + (st.max + 1) + ', where you were.');
  }
  /* on a tablet with a keyboard and no mouse: how to do this step with the keys */
  const keysOnly = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  function keyTip(s) { const kt = msg.querySelector('.kt'), t = keysOnly && s ? L.keyTip(cfg.keys, s) : ''; kt.textContent = t; kt.hidden = !t; }
  function show() { const s = cur(); if (!s) return; st.sure = false; msg.classList.remove('good', 'bad', 'hint'); L.mark(msg.querySelector('.say'), s.say); L.mark(msg.querySelector('.sub'), s.sub || ''); keyTip(s); }
  function arm() { clearTimeout(st.idle); st.idle = setTimeout(function () { if (st.dead || !p.isConnected) return; if (!st.locked && !CC.ui.active && !document.hidden) tip(true); arm(); }, IDLE_MS); }   /* stops by itself once the level is gone */
  function tip(auto) {
    const s = cur(); if (!s || st.locked) return;
    const lines = [].concat(s.tip || []); if (!lines.length) return;
    if (help.hidden) st.tips++;
    help.innerHTML = '<span class="hl">💡 How to do it</span><ol>' + lines.map(function (x) { return '<li>' + L.esc(x) + '</li>'; }).join('') + '</ol>';
    help.hidden = false; if (cfg.speak) L.say(lines.join(' ')); if (api.onTip) api.onTip(s, !!auto);
  }
  function begin(i) {
    st.i = i; st.max = Math.max(st.max, i); st.miss = 0; st.locked = false; help.hidden = true; dots(); show(); arm();
    const s = cur(); if (s && s.start) s.start(api);
    if (cfg.speak && s) L.say(s.voice || s.say);
    if (api.onStep) api.onStep(s, i);
  }
  function good() {
    const s = cur(); st.locked = true; clearTimeout(st.idle); clearTimeout(st.flash); help.hidden = true; L.sfx('good');
    msg.classList.remove('bad', 'hint'); msg.classList.add('good'); msg.querySelector('.say').textContent = '✔ ' + (s.win || 'Well done!'); msg.querySelector('.sub').textContent = ''; keyTip(null);
    if (cfg.speak) L.say(s.win || 'Well done!');
    st.done[st.i] = true; st.back = -1; const d = q('.lb-dots').children[st.i]; if (d) d.className = 'btn lb-dot d';
    const last = st.i >= steps.length - 1;
    const go = function () {
      if (st.dead) return;
      if (!last) { begin(st.i + 1); return; }
      const stars = st.tips + Math.floor(st.missAll / 3) <= 1 ? 3 : st.tips + Math.floor(st.missAll / 3) <= 4 ? 2 : 1;
      L.sfx('levelComplete'); cfg.onDone(stars);
    };
    /* with the voice on, the next step waits until the sentence has been said: nothing is cut off */
    if (cfg.speak && L.voiceOn && window.speechSynthesis) st.cancelWait = L.afterSpeech(go, Math.min(s.wait || 1300, 2200), 14000); else st.timer = setTimeout(go, s.wait || 1300);
  }
  st.missAll = 0; st.done = {};
  /* work done in the wrong order: a later step that is already finished is ticked and the child is told what to do first.
     Only steps that look at the work itself are tested here (one that waits for an action, such as Save, is asked with no action). */
  function ahead() {
    for (let k = st.i + 1; k < steps.length; k++) {
      const s = steps[k]; if (st.ahead[k] || s.start) continue;
      let y = false; try { y = !!(s.ok && s.ok({ t: 'ahead' }, api)); } catch (e) { y = false; }
      if (!y) continue;
      st.ahead[k] = true; dots();
      const t = 'You have done step ' + (k + 1) + ' already. Well done! Now do step ' + (st.i + 1) + ' first.';
      api.hint(t); if (cfg.speak) L.say(t);
      return;
    }
  }
  const api = {
    body: q('.lb-body'), st: st,
    step: cur,
    /* call after anything changes: the step is finished when its ok() says so */
    check: function (ev) {
      if (st.dead || st.locked || st.peek) return false; ev = ev || {};
      if (ev.t === 'step' && st.back === st.i) return false;          /* a step opened again from its number waits to be done again */
      const s = cur(); arm(); let ok = false; try { ok = !!(s && s.ok && s.ok(ev, api)); } catch (e) { ok = false; }
      if (ok) good(); else if (cfg.ahead && ev.t !== 'step') ahead();
      return ok;
    },
    /* a slip: a short message, and after two slips the steps appear */
    miss: function (text) {
      if (st.dead || st.locked || st.peek) return; st.miss++; st.missAll++; L.sfx('softMiss'); arm();
      msg.classList.remove('good', 'hint'); msg.classList.add('bad'); msg.querySelector('.say').textContent = text || 'Not quite. Try again!'; msg.querySelector('.sub').textContent = '';
      if (cfg.speak) L.say(text || 'Not quite. Try again!');
      clearTimeout(st.flash); st.flash = setTimeout(function () { if (!st.locked && !st.dead) show(); }, 2400);
      if (st.miss >= 2) tip(true);
    },
    note: function (text) { if (st.locked) return; msg.classList.remove('good', 'bad', 'hint', 'busy'); L.mark(msg.querySelector('.sub'), text); },
    busy: function (text) { api.note(text); if (!st.locked) msg.classList.add('busy'); },        /* something is being fetched: a spinning ring beside the words */
    /* a note that stands out: the gentle hint of the Year 2 and 3 letter lessons */
    hint: function (text) { if (st.locked) return; api.note(text); msg.classList.add('hint'); },
    tip: tip, touch: arm,
    goTo: function (k) { goTo(k); },
    onStop: function (fn) { offs.push(fn); },          /* something to undo when the lesson closes (a listener on the whole window, for example) */
    stop: function () { st.dead = true; clearTimeout(st.idle); clearTimeout(st.flash); clearTimeout(st.timer); if (st.cancelWait) st.cancelWait(); L.hush(); offs.splice(0).forEach(function (f) { try { f(); } catch (e) { } }); }
  };
  q('.lb-back').addEventListener('click', function (e) { e.currentTarget.blur(); api.stop(); cfg.onHome(); });
  /* ↺ clears the page: once there is work to lose, it asks for a second click */
  q('.lb-again').addEventListener('click', function (e) {
    e.currentTarget.blur(); if (CC.ui.active) return;
    if ((st.work || st.i > 0) && !st.sure) {
      st.sure = true; clearTimeout(st.flash); msg.classList.remove('good', 'bad'); msg.classList.add('hint');
      msg.querySelector('.say').textContent = 'Start this level again?'; msg.querySelector('.sub').textContent = 'Click ↺ once more. Your work on this level will be cleared.';
      if (cfg.speak) L.say('Start this level again? Click the same button once more. Your work on this level will be cleared.');
      st.flash = setTimeout(function () { st.sure = false; if (!st.locked && !st.dead) show(); }, 5000);
      return;
    }
    api.stop(); const again = L.play(cfg); if (cfg.onApi) cfg.onApi(again);
  });
  q('.lb-dots').addEventListener('click', function (e) { const b = e.target.closest('.lb-dot'); if (!b || b.disabled) return; b.blur(); goTo(+b.dataset.k); });
  q('.lb-tipb').addEventListener('click', function (e) { e.currentTarget.blur(); if (help.hidden) tip(false); else help.hidden = true; });
  /* 📖 shows the lesson again and then comes back to the same task, with the work as it was */
  const bk = q('.lb-book'); if (bk) bk.addEventListener('click', function (e) {
    e.currentTarget.blur(); if (CC.ui.active || st.dead || st.locked || st.peek) return;
    const sel = window.getSelection(), range = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null, was = document.activeElement;
    st.peek = true; clearTimeout(st.idle); clearTimeout(st.flash); show(); help.hidden = true;
    L.lesson(Object.assign({}, cfg.lesson, { root: cfg.root, over: p, onHome: function () { api.stop(); cfg.onHome(); }, onDone: function () {
      if (st.dead) return; st.peek = false; arm();
      if (was && was !== document.body && was.isConnected && was.focus) was.focus({ preventScroll: true });
      if (range && range.startContainer.isConnected) { const s2 = window.getSelection(); s2.removeAllRanges(); s2.addRange(range); }
      if (cfg.speak) L.say(cur().voice || cur().say);
      if (api.onResume) api.onResume();
    } }));
  });
  const vb = q('.lb-voice'); if (vb) vb.addEventListener('click', function () { vb.blur(); const s = cur(); if (s) L.say(s.voice || s.say); });
  /* the bar's buttons and the instructions never take the cursor away from the child's work: typing carries on where it was */
  p.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('.lb-top button, .lb-msg, .lb-help')) e.preventDefault(); });
  p.addEventListener('input', function () { st.work = true; }, true);
  p.addEventListener('pointerdown', arm); p.addEventListener('keydown', arm);
  cfg.build(api.body, api);
  begin(0);
  return api;
};

/* ---------- the "level complete" screen ---------- */
L.done = function (cfg) {   // { stage, stars, title, text, emoji, next, again, home, cert }
  const b = [];
  if (cfg.cert) b.push({ icon: '🎓', label: 'My certificate', primary: true, keys: ['Enter'], fn: cfg.cert });
  if (cfg.next) b.push({ icon: '▶', label: 'Next', primary: !cfg.cert, keys: cfg.cert ? [] : ['Enter'], fn: cfg.next }); else b.push({ icon: '🗺️', label: 'Levels', primary: !cfg.cert, keys: cfg.cert ? [] : ['Enter'], fn: cfg.home });
  b.push({ icon: '🔁', label: '', fn: cfg.again }); if (cfg.next) b.push({ icon: '🗺️', label: '', fn: cfg.home });
  CC.ui.show(cfg.stage, { emoji: cfg.emoji || '🏆', stars: cfg.stars, title: cfg.title, text: cfg.text || '', buttons: b });
  const a = document.activeElement; if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) a.blur();   // typing on does not change the work behind
  if (CC.ui.active) CC.ui.active.at += 800;                    // an ENTER typed out of habit does not skip past this screen
};

/* ---------- a whole game from a list of levels: the map, playing, stars, the next level ---------- */
L.game = function (g) {   // { id, icon, title, sub, color, stage(), root(), levels(year) -> [{ id, title, icon, steps, build }], speak(year) }
  const S = { year: 1, api: null, prog: null, lv: null, loading: null };
  function levels() { return g.levels(S.year); }
  function home() { if (S.api) S.api.stop(); S.api = null; S.lv = null; S.loading = null; L.home({ root: g.root(), icon: g.icon, title: g.title, sub: typeof g.sub === 'function' ? g.sub(S.year) : g.sub, color: g.color, levels: levels(), prog: S.prog, onPick: start, cert: g.cert ? function () { cert(home); } : null }); }
  /* the certificate: a gold medal on A4 portrait, only when every level for this year is done (CC.rewards draws it: name box, print, save as a picture) */
  function allDone() { return levels().every(function (x) { return S.prog.done[x.id]; }); }
  function cert(back) { if (!allDone() || !CC.rewards) return; CC.rewards.show({ cert: g.id, portrait: true, art: g.cert.art, hue: g.cert.hue, ring: g.title, hero: g.cert.hero, title: g.cert.hero + ' certificate', game: g.title, year: S.year, levels: levels().length }, back); }
  function start(lv, skip) {
    /* a level that uses the shared document files (real Word and Excel files, clip art) fetches them once, the first time it is opened */
    if (lv.needs && !lv.ready && CC.loadFiles) {
      const root = g.root(), say = function (t, busy) { root.textContent = ''; const box = L.el('div', 'lb-wait'), p = busy ? CC.loader(t) : document.createElement('p'); if (!busy) { p.className = 'lb-loading'; p.textContent = t; } box.appendChild(p); root.appendChild(box); return box; };
      if (S.api) S.api.stop(); S.api = null; S.loading = lv; say('Loading...', true);
      CC.loadFiles(lv.needs).then(function () { lv.ready = true; if (S.loading === lv) { S.loading = null; start(lv, skip); } },
        function (e) {
          console.error(e); if (S.loading !== lv) return; S.loading = null;
          const box = say('This lesson could not be loaded. Please check the connection, then try again.'), row = L.el('div', 'lb-retry');
          [['🔄 Try again', function () { start(lv, skip); }, ' primary'], ['🗺️ Levels', home, '']].forEach(function (x) { const b = L.el('button', 'btn big' + x[2]); b.type = 'button'; b.textContent = x[0]; b.addEventListener('click', x[1]); row.appendChild(b); });
          box.appendChild(row);
        });
      return;
    }
    const list = levels(), n = list.findIndex(function (x) { return x.id === lv.id; }) + 1; S.lv = lv;
    if (S.api) S.api.stop(); S.api = null;
    const teach = typeof lv.teach === 'function' ? lv.teach(S.year) : lv.teach, speak = g.speak ? g.speak(S.year) : false;
    if (teach && teach.length && !skip) { L.lesson({ root: g.root(), slides: teach, title: 'Level ' + n + ' · ' + lv.title, speak: speak, nudge: g.nudge ? g.nudge(S.year) : false, onHome: home, onDone: function () { start(lv, true); } }); return; }
    S.api = L.play({ onApi: function (a) { S.api = a; }, root: g.root(), stage: g.stage(), lv: lv, n: n, keys: g.id, ahead: !!g.ahead, speak: g.speak ? g.speak(S.year) : false, voiceButton: g.voiceButton ? g.voiceButton(S.year) : false, build: function (body, api) { lv.build(body, api, S.year); }, onHome: home,
      lesson: teach && teach.length ? { slides: teach, title: 'Level ' + n + ' · ' + lv.title, speak: speak, nudge: g.nudge ? g.nudge(S.year) : false } : null,
      onDone: function (stars) {
        S.prog.done[lv.id] = true; S.prog.stars[lv.id] = Math.max(S.prog.stars[lv.id] || 0, stars); L.save(g.id, S.year, S.prog);
        const next = list[n] || null, all = allDone();
        const again = function () { L.done({ stage: g.stage(), stars: stars, emoji: lv.icon, title: all ? 'You finished ' + g.title + '!' : 'Level ' + n + ' complete!', text: all && g.cert ? 'Every level is done. Your certificate is ready!' : (lv.learned || ''),
          next: next ? function () { start(next); } : null, again: function () { start(lv, true); }, home: home, cert: all && g.cert ? function () { cert(again); } : null }); };
        again();
      } });
  }
  return {
    makey: false,
    enter: function (o) { CC.audio.init(); CC.watchStage(g.stage()); S.year = (o && o.year) || 1; S.prog = L.load(g.id, S.year); home(); },
    exit: function () { if (S.api) S.api.stop(); S.api = null; S.loading = null; L.hush(); CC.ui.close(); g.root().innerHTML = ''; },
    onKeyDown: function () { },
    _S: S, _start: function (i) { start(levels()[i]); }, _home: home, _levels: levels, _cert: cert
  };
};
})();
