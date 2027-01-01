/* festive.js - the home page at Christmas and New Year (see css/festive.css).
   Santa's dance opens in a pop-up with the page; the ✕ (or Esc, or a click outside it) closes it and the "Santa's dance" button opens it again.
   Quiet Jingle Bells plays on the home page. Music and video stop when a game or another page opens and carry on on the way back.
   Browsers do not let a page start sound by itself: the music starts at the first click or key press (or with the music button).
   To take it away after the holidays: delete this file, css/festive.css, the festive folder and the lines marked "festive" in index.html. */
(function () {
  const home = document.getElementById('screen-session'), music = document.getElementById('xmas-music'), btn = document.getElementById('xmas-music-btn');
  const pop = document.getElementById('xmas-pop'), popX = document.getElementById('xmas-pop-x'), danceBtn = document.getElementById('xmas-dance-btn');
  const vid = pop ? pop.querySelector('video') : null;
  if (!home || !music || !btn || !pop || !vid) return;
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let wanted = true, back = null;         // the music is on unless the button turns it off; back = what had the focus before the pop-up opened
  music.volume = 0.18;                    // low, in the background
  if (still) vid.controls = true;         // reduced motion: the video waits to be played

  function onHome() { return !home.hidden && !document.hidden; }
  function show() {
    const on = !music.paused;
    btn.textContent = on ? '🔊' : '🔇'; btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? 'Turn the music off' : 'Turn the music on'; btn.setAttribute('aria-label', btn.title);
  }
  function sync() {
    if (onHome() && wanted) { const p = music.play(); if (p && p.then) p.then(show, show); } else music.pause();
    if (!pop.hidden && onHome() && !still) { const q = vid.play(); if (q && q.catch) q.catch(function () { }); } else vid.pause();
    show();
  }

  /* the pop-up: while it is open the home page behind it cannot be clicked or reached with Tab */
  function openPop() { back = document.activeElement; pop.hidden = false; home.inert = true; popX.focus(); sync(); }
  function closePop() {
    if (pop.hidden) return;
    pop.hidden = true; home.inert = false; sync();
    if (back && back !== document.body && back.focus) back.focus(); else danceBtn.focus();
  }
  popX.addEventListener('click', closePop);
  pop.addEventListener('click', function (e) { if (e.target === pop) closePop(); });     // a click on the dimmed screen outside the video
  danceBtn.addEventListener('click', openPop);
  window.addEventListener('keydown', function (e) {
    if (pop.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePop(); }
    else if (e.key === 'Tab') { e.preventDefault(); popX.focus(); }                        // the close button is the only thing to reach
  }, true);

  btn.addEventListener('click', function () { wanted = music.paused; sync(); });
  /* the first click or key press anywhere (except on the music button, which decides for itself) lets the music start */
  function first(e) {
    if (e.target === btn) return;
    window.removeEventListener('click', first, true); window.removeEventListener('keydown', first, true);
    setTimeout(sync, 60);                 // after the click has done its job: a year button opens its menu first, so no sound starts and stops at once
  }
  window.addEventListener('click', first, true); window.addEventListener('keydown', first, true);
  music.addEventListener('play', show); music.addEventListener('pause', show);
  new MutationObserver(sync).observe(home, { attributes: true, attributeFilter: ['hidden'] });   // a game or another page opened, or the home page came back
  document.addEventListener('visibilitychange', sync);

  openPop();                              // Santa's dance greets everyone who opens the page
})();
