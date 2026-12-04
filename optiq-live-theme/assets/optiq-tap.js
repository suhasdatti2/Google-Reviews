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

    function finished() {
      stage.classList.add('is-tapping', 'is-open', 'is-rated');
      stage.classList.remove('is-ringing');
      mark(steps.length - 1);
    }

    function reset() {
      stage.classList.remove('is-tapping', 'is-ringing', 'is-open', 'is-rated');
      mark(0);
    }

    function play() {
      clear();
      if (reduce) { finished(); return; }
      reset();
      at(350, function () { stage.classList.add('is-tapping'); mark(0); });
      at(1500, function () { stage.classList.add('is-ringing'); });
      at(2100, function () { stage.classList.add('is-open'); mark(Math.min(1, steps.length - 1)); });
      at(3100, function () { stage.classList.add('is-rated'); mark(steps.length - 1); });
    }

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
