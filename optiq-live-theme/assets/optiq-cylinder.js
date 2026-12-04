/* OPTIQ - cylinder carousel (sections/optiq-cylinder-carousel.liquid).
   No dependencies. Rotation is one plain number (degrees) written every
   frame to the --cyl-rot custom property on the .o-cyl root; CSS reads it
   back per-card along with each card's own --i index. Auto-rotate, wheel,
   drag and the click-to-select snap all just push that one number around -
   nothing here animates a CSS custom property directly. */
(function () {
  'use strict';

  var AUTO_DEG_PER_SEC = 4;      // slow, ambient - a full revolution takes ~90s
  var RESUME_DELAY_MS = 900;     // matches the pause/resume feel used elsewhere in this theme
  var WHEEL_SENSITIVITY = 0.06;
  var WHEEL_MAX_STEP = 9;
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

    var section = root.closest('.o-cyl-section') || root.parentElement;
    var nameEl = section && section.querySelector('[data-o-cyl-name]');
    var priceEl = section && section.querySelector('[data-o-cyl-price]');
    var shopEl = section && section.querySelector('[data-o-cyl-shop]');

    var step = parseFloat(getComputedStyle(root).getPropertyValue('--cyl-step')) || 26;
    var count = cards.length;
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var rot = 0;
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

      var centerOffset = (count - 1) / 2;
      cards.forEach(function (card, i) {
        var angle = normalizeAngle(((i - centerOffset) * step) + rot);
        var absAngle = Math.abs(angle);
        var depth = Math.min(1, absAngle / 110);
        card.style.setProperty('--cyl-depth', depth.toFixed(3));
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
      if (snapping) {
        var elapsed = now - snapStart;
        var t = Math.min(1, elapsed / SNAP_MS);
        setRot(snapFrom + (snapTo - snapFrom) * easeOutCubic(t));
        if (t >= 1) {
          snapping = false;
          pauseAuto();
        }
      } else if (!autoPaused && !reduceMotion) {
        if (lastFrameTime !== null) {
          var dt = (now - lastFrameTime) / 1000;
          setRot(rot + (AUTO_DEG_PER_SEC * dt));
        }
        lastFrameTime = now;
      } else {
        lastFrameTime = null;
      }
      window.requestAnimationFrame(tick);
    }

    /* ---- wheel: scoped to the carousel element only, page scroll outside
       it (or vertical intent inside it) is never touched ---- */
    root.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) { return; }
      e.preventDefault();
      var delta = e.deltaY * WHEEL_SENSITIVITY;
      delta = Math.max(-WHEEL_MAX_STEP, Math.min(WHEEL_MAX_STEP, delta));
      snapping = false;
      setRot(rot + delta);
      markInteracted();
      pauseAuto();
    }, { passive: false });

    /* ---- drag (mouse + touch + pen, unified via Pointer Events) ---- */
    var dragging = false;
    var dragStartX = 0;
    var dragStartRot = 0;
    var dragMoved = 0;

    root.addEventListener('pointerdown', function (e) {
      dragging = true;
      dragMoved = 0;
      dragStartX = e.clientX;
      dragStartRot = rot;
      snapping = false;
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

    function endDrag() {
      if (!dragging) { return; }
      dragging = false;
      root.classList.remove('is-dragging');
      pauseAuto();
    }
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', endDrag);

    /* ---- click-to-select: only when the pointer barely moved, so a drag
       release is never mistaken for a card click ---- */
    cards.forEach(function (card, i) {
      card.addEventListener('click', function () {
        if (dragMoved > 6) { return; }

        var current = normalizeAngle(((i - (count - 1) / 2) * step) + rot);
        snapFrom = rot;
        snapTo = rot - current;
        snapStart = performance.now();
        snapping = true;
        markInteracted();

        cards.forEach(function (c, ci) { c.classList.toggle('is-active', ci === i); });
        setCaption(i);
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
