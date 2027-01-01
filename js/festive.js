/* festive.js - the home page at Christmas and New Year (see css/festive.css).
   Santa's dance opens in a pop-up with the page; the ✕ (or Esc, or a click outside it) closes it and the "Santa's dance" button opens it again.
   Quiet Jingle Bells plays only with the video: it starts when the pop-up opens and stops when it closes. Both last 60 seconds and start together.
   Browsers often block sound on a page nobody has clicked yet: then the video plays silently and the music joins at the first click on the video
   (when the pop-up is opened with the button, that click counts and the music plays straight away).
   To take it away after the holidays: delete this file, css/festive.css, the festive folder and the lines marked "festive" in index.html. */
(function () {
  const home = document.getElementById('screen-session'), music = document.getElementById('xmas-music');
  const pop = document.getElementById('xmas-pop'), popX = document.getElementById('xmas-pop-x'), danceBtn = document.getElementById('xmas-dance-btn');
  const vid = pop ? pop.querySelector('video') : null;
  if (!home || !music || !pop || !vid) return;
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let back = null;                        // what had the focus before the pop-up opened
  music.volume = 0.18;                    // low, behind the dancing
  if (still) vid.controls = true;         // reduced motion: the video waits to be played

  function showing() { return !pop.hidden && !home.hidden && !document.hidden; }
  function playMusic() {                  // in step with the video, and only while its pictures are actually moving (not while it is still loading)
    if (!showing() || vid.paused || vid.readyState < 3) return;
    if (Math.abs(music.currentTime - vid.currentTime) > 0.3) music.currentTime = vid.currentTime;
    const p = music.play(); if (p && p.catch) p.catch(function () { });   // blocked until the first click: tried again then
  }
  function sync() {
    if (showing()) { if (!still) { const q = vid.play(); if (q && q.catch) q.catch(function () { }); } playMusic(); }
    else { vid.pause(); music.pause(); }
  }

  /* the pop-up: while it is open the home page behind it cannot be clicked or reached with Tab */
  function openPop() {
    back = document.activeElement; vid.currentTime = 0; music.currentTime = 0;   // the dance and the song start together
    pop.hidden = false; home.inert = true; popX.focus(); sync();
  }
  function closePop() {
    if (pop.hidden) return;
    pop.hidden = true; home.inert = false; sync();
    if (back && back !== document.body && back.focus) back.focus(); else danceBtn.focus();
  }
  popX.addEventListener('click', closePop);
  pop.addEventListener('click', function (e) { if (e.target === pop) closePop(); else if (music.paused) playMusic(); });   // outside the video: close; on it: music
  if (danceBtn) danceBtn.addEventListener('click', openPop);
  window.addEventListener('keydown', function (e) {
    if (pop.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePop(); }
    else if (e.key === 'Tab') { e.preventDefault(); popX.focus(); }                        // the close button is the only thing to reach
  }, true);
  /* the video is large: on a slow connection it can stop to load more. The music waits with it and is put back in step whenever they drift apart */
  vid.addEventListener('playing', playMusic);
  vid.addEventListener('waiting', function () { music.pause(); });
  vid.addEventListener('pause', function () { music.pause(); });
  vid.addEventListener('timeupdate', function () {
    if (!music.paused && Math.abs(music.currentTime - vid.currentTime) > 0.5) music.currentTime = vid.currentTime;
    else if (music.paused && showing() && !vid.paused) playMusic();       // the music was blocked or waiting: join in when it can
  });
  new MutationObserver(sync).observe(home, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', sync);

  openPop();                              // Santa's dance greets everyone who opens the page
})();
