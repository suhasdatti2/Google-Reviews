/* OPTIQ - NFC tap demo (sections/optiq-tap-demo.liquid).
   Plays a four-beat sequence by toggling state classes on the stage:
   is-tapping (card travels to the phone) -> is-ringing (NFC rings) ->
   is-open (review screen slides up) -> is-rated (stars fill). Starts once
   when the stage first scrolls into view (IntersectionObserver - no scroll
   listener), replays on the Replay button or a click on the card, and
   under reduced motion simply shows the finished state. */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initTap(stage) {
    if (!stage || stage.__prReady) { return; }
    stage.__prReady = true;

    var section = stage.closest('.pr-tap') || document;
    var steps = [].slice.call(section.querySelectorAll('[data-pr-steps] .pr-step'));
    var replay = stage.querySelector('[data-pr-replay]');
    var card = stage.querySelector('[data-pr-card]');
    var timers = [];

    function clear() {
      timers.forEach(function (t) { window.clearTimeout(t); });
      timers = [];
    }
    function at(ms, fn) { timers.push(window.setTimeout(fn, ms)); }

    function mark(index) {
      steps.forEach(function (el, i) { el.classList.toggle('is-current', i === index); });
    }

    var STATES = ['is-tapping', 'is-ringing', 'is-notify', 'is-press', 'is-open', 'is-rated'];

    function finished() {
      stage.classList.remove.apply(stage.classList, STATES);
      stage.classList.add('is-tapping', 'is-open', 'is-rated');
      mark(steps.length - 1);
    }

    function reset() {
      stage.classList.remove.apply(stage.classList, STATES);
      mark(0);
    }

    /* The order of a real tap: card to the top of the phone, NFC rings, the
       notification drops in, it is tapped, the review page opens, the stars
       are filled. */
    function play() {
      clear();
      if (reduce) { finished(); return; }
      reset();
      at(350, function () { stage.classList.add('is-tapping'); mark(0); });
      at(1500, function () { stage.classList.add('is-ringing'); });
      at(1950, function () { stage.classList.add('is-notify'); mark(Math.min(1, steps.length - 1)); });
      at(3600, function () { stage.classList.add('is-press'); });
      at(3850, function () { stage.classList.remove('is-press'); stage.classList.add('is-open', 'is-rated'); mark(steps.length - 1); });
    }

    /* Card finish picker: swap the face on the card, then replay the tap so
       the visitor sees that finish being tapped. */
    var picks = [].slice.call(stage.querySelectorAll('[data-pr-pick]'));
    var faces = [].slice.call(stage.querySelectorAll('[data-pr-face]'));
    var shop = stage.querySelector('[data-pr-shop]');

    function choose(i) {
      picks.forEach(function (b, k) {
        b.classList.toggle('is-active', k === i);
        b.setAttribute('aria-pressed', k === i ? 'true' : 'false');
      });
      faces.forEach(function (f, k) { f.classList.toggle('is-on', k === i); });
      var b = picks[i];
      if (!b) { return; }
      var name = b.getAttribute('data-name') || '';
      if (shop) {
        shop.setAttribute('href', b.getAttribute('data-url') || '#');
        shop.textContent = 'Shop ' + name;
      }
      if (card) { card.setAttribute('aria-label', 'Tap the ' + name + ' card to the phone'); }
    }
    picks.forEach(function (b, i) {
      b.addEventListener('click', function () { choose(i); play(); });
    });
    if (picks.length) { choose(0); }

    if (replay) { replay.addEventListener('click', play); }
    if (card) { card.addEventListener('click', play); }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) {
          io.disconnect();
          play();
        }
      }, { threshold: 0.35 });
      io.observe(stage);
    } else {
      play();
    }
  }

  function initAll() {
    [].slice.call(document.querySelectorAll('[data-pr-tap]')).forEach(initTap);
  }

  initAll();
  document.addEventListener('shopify:section:load', initAll);
})();
