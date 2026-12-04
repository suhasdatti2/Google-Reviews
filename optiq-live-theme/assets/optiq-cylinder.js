/* OPTIQ - cylinder carousel (sections/optiq-cylinder-carousel.liquid).
   No dependencies. Rotation is one plain number (degrees) written every
   frame to the --cyl-rot custom property on the .o-cyl root; CSS reads it
   back per-card along with each card's own --i index. Auto-rotate, wheel,
   drag and the click-to-select snap all just push that one number around -
   nothing here animates a CSS custom property directly.

   The cards sit on a full ring: card i is i * (360 / count) degrees round,
   so at rest the first card faces front and the ring never has an empty
   gap swinging past. Scrolling down (or drifting forward) moves the ring
   left, so the next card in the list arrives from the right - the same way
   a horizontal scroller behaves.

   Wheel: while the cursor is over the carousel the wheel belongs to it and
   to nothing else - the page never scrolls underneath. The theme runs Lenis
   smooth-scroll (assets/optiq-scroll.js), which listens on window and would
   otherwise scroll the page on every wheel tick no matter what this element
   does, so the root carries data-lenis-prevent AND the event is stopped
   before it can bubble to window. Move the cursor off and the page scrolls
   normally again. */
(function () {
  'use strict';

  var AUTO_DEG_PER_SEC = 4;      // slow, ambient - a full revolution takes ~90s
  var RESUME_DELAY_MS = 900;     // matches the pause/resume feel used elsewhere in this theme
  var WHEEL_IMPULSE = 0.55;      // deg/sec of spin added per wheel pixel
  var WHEEL_MAX_VELOCITY = 420;  // deg/sec ceiling so a hard flick stays controllable
  var WHEEL_FRICTION = 4.2;      // higher = spin dies out sooner
  var DRAG_SENSITIVITY = 0.32;   // degrees per pixel of horizontal drag
  var SNAP_MS = 560;

  function normalizeAngle(deg) {
    var a = deg % 360;
    if (a > 180) { a -= 360; }
    if (a < -180) { a += 360; }
    return a;
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function initCylinder(root) {
    if (!root || root.__oCylReady) { return; }
    root.__oCylReady = true;

    var stage = root.querySelector('[data-o-cyl-stage]');
    var cards = [].slice.call(root.querySelectorAll('[data-o-cyl-card]'));
    if (!stage || !cards.length) { return; }

    root.setAttribute('data-lenis-prevent', '');

    var section = root.closest('.o-cyl-section') || root.parentElement;
    var nameEl = section && section.querySelector('[data-o-cyl-name]');
    var priceEl = section && section.querySelector('[data-o-cyl-price]');
    var shopEl = section && section.querySelector('[data-o-cyl-shop]');

    var count = cards.length;
    var step = 360 / count;
    root.style.setProperty('--cyl-step', step + 'deg');
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var rot = 0;
    var velocity = 0;
    var autoPaused = false;
    var resumeTimer = null;
    var snapping = false;
    var snapFrom = 0, snapTo = 0, snapStart = 0;
    var lastFrameTime = null;
    var activeIndex = -1;

    function setCaption(index) {
      if (index === activeIndex) { return; }
      activeIndex = index;
      var card = cards[index];
      if (!card) { return; }
      if (nameEl) { nameEl.textContent = card.getAttribute('data-name') || ''; }
      if (priceEl) { priceEl.textContent = card.getAttribute('data-price') || ''; }
      if (shopEl) { shopEl.setAttribute('href', card.getAttribute('data-url') || '#'); }
    }

    function setRot(value) {
      rot = value;
      root.style.setProperty('--cyl-rot', rot + 'deg');
      updateCards();
    }

    function updateCards() {
      var nearestIndex = 0;
      var nearestAbs = Infinity;

      cards.forEach(function (card, i) {
        var angle = normalizeAngle((i * step) + rot);
        var absAngle = Math.abs(angle);
        var depth = Math.min(1, absAngle / 110);
        card.style.setProperty('--cyl-depth', depth.toFixed(3));
        card.style.setProperty('--cyl-op', (1 - Math.pow(Math.min(1, absAngle / 95), 2.2)).toFixed(3));
        if (absAngle < nearestAbs) {
          nearestAbs = absAngle;
          nearestIndex = i;
        }
      });

      if (!snapping) {
        cards.forEach(function (card, i) {
          card.classList.toggle('is-active', i === nearestIndex);
        });
        setCaption(nearestIndex);
      }
    }

    function pauseAuto() {
      autoPaused = true;
      if (resumeTimer) { window.clearTimeout(resumeTimer); }
      resumeTimer = window.setTimeout(function () {
        autoPaused = false;
        lastFrameTime = null;
      }, RESUME_DELAY_MS);
    }

    function markInteracted() {
      root.classList.add('has-interacted');
    }

    function tick(now) {
      var dt = lastFrameTime === null ? 0 : Math.min(0.05, (now - lastFrameTime) / 1000);
      lastFrameTime = now;

      if (snapping) {
        var elapsed = now - snapStart;
        var t = Math.min(1, elapsed / SNAP_MS);
        setRot(snapFrom + (snapTo - snapFrom) * easeOutCubic(t));
        if (t >= 1) {
          snapping = false;
          pauseAuto();
        }
      } else if (Math.abs(velocity) > 0.5) {
        setRot(rot + velocity * dt);
        velocity *= Math.exp(-WHEEL_FRICTION * dt);
        pauseAuto();
      } else {
        velocity = 0;
        if (!autoPaused && !reduceMotion && dt > 0) {
          setRot(rot - (AUTO_DEG_PER_SEC * dt));
        }
      }
      window.requestAnimationFrame(tick);
    }

    /* ---- wheel: always rotates while the cursor is over the carousel, on
       either axis, and never lets the event reach the page ---- */
    root.addEventListener('wheel', function (e) {
      e.preventDefault();
      e.stopPropagation();

      var raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (e.deltaMode === 1) { raw *= 16; }
      else if (e.deltaMode === 2) { raw *= 400; }

      snapping = false;
      markInteracted();
      pauseAuto();

      if (reduceMotion) {
        setRot(rot - raw * 0.12);
        return;
      }
      velocity -= raw * WHEEL_IMPULSE;
      velocity = Math.max(-WHEEL_MAX_VELOCITY, Math.min(WHEEL_MAX_VELOCITY, velocity));
    }, { passive: false });

    /* Never let the browser start its own drag-and-drop of a photo or link
       inside the ring - it would cancel the pointer drag below. */
    root.addEventListener('dragstart', function (e) { e.preventDefault(); });

    /* ---- drag (mouse + touch + pen, unified via Pointer Events) ---- */
    var dragging = false;
    var dragStartX = 0;
    var dragStartRot = 0;
    var dragMoved = 0;
    var downCard = null;      // the card the pointer went down on, if any
    var lastSelectAt = 0;

    root.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) { return; }
      downCard = e.target && e.target.closest ? e.target.closest('[data-o-cyl-card]') : null;
      dragging = true;
      dragMoved = 0;
      dragStartX = e.clientX;
      dragStartRot = rot;
      snapping = false;
      velocity = 0;
      root.classList.add('is-dragging');
      root.setPointerCapture && root.setPointerCapture(e.pointerId);
    });

    root.addEventListener('pointermove', function (e) {
      if (!dragging) { return; }
      var dx = e.clientX - dragStartX;
      dragMoved = Math.max(dragMoved, Math.abs(dx));
      setRot(dragStartRot + (dx * DRAG_SENSITIVITY));
      markInteracted();
      pauseAuto();
    });

    /* ---- select: turn the ring so a chosen card comes to the front ---- */
    function selectCard(i) {
      var current = normalizeAngle((i * step) + rot);
      snapFrom = rot;
      snapTo = rot - current;
      snapStart = performance.now();
      snapping = true;
      velocity = 0;
      markInteracted();

      cards.forEach(function (c, ci) { c.classList.toggle('is-active', ci === i); });
      setCaption(i);
    }

    function endDrag(e) {
      if (!dragging) { return; }
      dragging = false;
      root.classList.remove('is-dragging');
      pauseAuto();

      /* A press that barely moved is a click. The pointer is captured by the
         root while it is down, so the browser delivers the click to the root
         and the cards never hear it - the tap has to be recognised here, from
         the card the pointer went down on. A drag release is never a tap. */
      var tapped = (e && e.type === 'pointerup' && downCard && dragMoved <= 6) ? downCard : null;
      downCard = null;
      if (tapped) {
        lastSelectAt = Date.now();
        selectCard(cards.indexOf(tapped));
      }
    }
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', endDrag);

    /* Keyboard: Enter / Space on a focused card fires a click with no pointer
       involved (detail 0). Pointer clicks are handled above. */
    cards.forEach(function (card, i) {
      card.addEventListener('click', function (e) {
        if (e.detail !== 0 || Date.now() - lastSelectAt < 400) { return; }
        selectCard(i);
      });
    });

    updateCards();
    window.requestAnimationFrame(tick);
  }

  function initAll() {
    [].slice.call(document.querySelectorAll('[data-o-cyl]')).forEach(initCylinder);
  }

  initAll();
  document.addEventListener('shopify:section:load', initAll);
})();
