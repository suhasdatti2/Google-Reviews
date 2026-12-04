/* OPTIQ Card Studio - app core.

   Builds the whole experience inside #optiq-studio:
     stage    a CSS-3D metal card (tilt, gyro, drag-to-spin, click-to-flip,
              idle float, specular sheen) that is painted by OptiqCardRender
     panels   Templates / Color / Finish / Engrave / Order
     editor   on-card selection boxes: move, resize, rotate, snap guides
     price    live estimate with quantity tiers

   Heavy, rarely-used features (laser animation, tap preview, exports, cart)
   live in optiq-cardstudio-extras.js and load on demand.

   Structure: config -> helpers -> state + history -> rendering -> stage ->
   editor -> panels -> boot. */
(function (g) {
  'use strict';

  const root = document.getElementById('optiq-cardstudio');
  const D = g.OptiqCardStudioData, R = g.OptiqCardRender, S = g.OptiqCardStudio;
  if (!root || !D || !R || !S || !S.TEMPLATES) { return; }

  /* ---------------------------------------------------------------- config */
  const cfg = Object.assign({ currency: 'USD', basePrice: 139.99, reviewUrl: 'https://g.page/r/your-business/review' },
    JSON.parse(root.getAttribute('data-config') || '{}'));
  cfg.basePrice = +cfg.basePrice > 0 ? +cfg.basePrice : 139.99;
  const pairs = (s, fb) => {
    const o = [];
    String(s || '').split(',').forEach(p => { const a = p.split(':'); if (a.length === 2 && !isNaN(+a[1])) { o.push([a[0].trim(), +a[1]]); } });
    return o.length ? o : fb;
  };
  const FIN = {};
  pairs(cfg.finishPrices, [['matte', 0], ['brushed', 0], ['bead', 10], ['mirror', 20]]).forEach(p => { FIN[p[0]] = p[1]; });
  const INK = {};
  pairs(cfg.inkPrices, [['silver', 0], ['gold', 0]]).forEach(p => { INK[p[0]] = p[1]; });
  const TIERS = pairs(cfg.tiers, D.TIERS).map(p => [+p[0], +p[1]]).sort((a, b) => a[0] - b[0]);
  let nf;
  try { nf = new Intl.NumberFormat(undefined, { style: 'currency', currency: cfg.currency }); } catch (e) { nf = { format: v => '$' + v.toFixed(2) }; }
  const money = v => nf.format(v);

  const reduce = g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = g.matchMedia && g.matchMedia('(pointer: coarse)').matches;

  /* --------------------------------------------------------------- helpers */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rad = d => d * Math.PI / 180;
  const h = (tag, a, ...kids) => {
    const n = document.createElement(tag);
    for (const k in a || {}) {
      const v = a[k];
      const aria = k.slice(0, 5) === 'aria-';
      if (v == null || (v === false && !aria)) { continue; }
      if (k === 'class') { n.className = v; }
      else if (k === 'text') { n.textContent = v; }
      else if (k === 'html') { n.innerHTML = v; }
      else if (k === 'style') { n.style.cssText = v; }
      else if (k.slice(0, 2) === 'on') { n.addEventListener(k.slice(2), v); }
      else { n.setAttribute(k, v === true ? (aria ? 'true' : '') : v === false ? 'false' : v); }
    }
    kids.flat(9).forEach(c => { if (c != null && c !== false) { n.append(c.nodeType ? c : String(c)); } });
    return n;
  };
  const ICON = {
    undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
    reset: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5', spark: 'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
    laser: 'M13 2L4 14h7l-1 8 9-12h-7z', nfc: 'M8.5 8.2a5 5 0 0 1 0 7.6M12 5.4a9 9 0 0 1 0 13.2M15.5 2.8a13 13 0 0 1 0 18.4M5 10.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z',
    soundOn: 'M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12', soundOff: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
    cube: 'M12 2l9 5v10l-9 5-9-5V7zM12 12l9-5M12 12v10M12 12L3 7', design: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
    download: 'M12 3v12M7 10l5 5 5-5M4 21h16', link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
    cart: 'M3 4h2l2 12h11l2-8H6M9 21.2h.01M17 21.2h.01', plus: 'M12 5v14M5 12h14', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    copy: 'M9 9h11v11H9zM5 15V4h11', upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', text: 'M5 6V4h14v2M12 4v16M9 20h6',
    qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM20 14v6h-6', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
    check: 'M5 12l5 5 9-10', close: 'M6 6l12 12M18 6L6 18', video: 'M3 7h12v10H3zM15 11l6-3v8l-6-3', image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5',
    file: 'M6 3h8l4 4v14H6zM14 3v4h4', flip: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 4v4h-4M21 12a9 9 0 0 1-15 6.7L3 16M3 20v-4h4',
    lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', mail: 'M3 5h18v14H3zM3 6l9 7 9-7'
  };
  const ico = (name, cls) => h('span', { class: 'ocs-i' + (cls ? ' ' + cls : ''), html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON[name] + '"/></svg>' });
  const btn = (label, icon, fn, cls, attrs) => h('button', Object.assign({ type: 'button', class: 'ocs-btn' + (cls ? ' ' + cls : ''), onclick: fn }, attrs),
    icon ? ico(icon) : null, label ? h('span', { text: label }) : null);
  const iconBtn = (label, icon, fn, attrs) => h('button', Object.assign({ type: 'button', class: 'ocs-ib', 'aria-label': label, title: label, onclick: fn }, attrs), ico(icon));
  const lateIdle = fn => (g.requestIdleCallback ? g.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));

  /* -------------------------------------------------------- state + history */
  const DEFAULT_BRAND = { name: 'Your Business', tagline: 'Tap to leave a review', url: cfg.reviewUrl };
  let design;
  const ui = { side: 'front', mode: 'view', tab: 'templates', sel: null, snap: true, sound: false, pinned: false, logo: null };
  const hist = { s: [], i: -1 };
  const faces = {};
  const api = S.core = { cfg, ui, faces, money, h, ico, btn, clamp, lateIdle };

  function fresh() {
    const d = S.designFrom({ color: 'midnight', finish: 'matte', ink: 'silver', tpl: 'minimal' }, Object.assign({}, DEFAULT_BRAND), {});
    d.tpl = 'minimal';
    refreshBound(d);
    return d;
  }
  /* Text bound to the Business name / Tagline fields: keeps it in step with
     the fields and shrinks it (never grows past its template size) to fit. */
  function refreshBound(d) {
    ['front', 'back'].forEach(side => d[side].forEach(el => {
      if (el.type === 'qr' && el.bind === 'url') { el.text = d.brand.url; return; }
      if (el.type !== 'text' || !el.bind) { return; }
      const v = d.brand[el.bind] || '';
      el.text = el.wrap ? S.balance(v) : v;
      if (el.base == null) { el.base = el.size; }
      el.size = el.base;
      const w = R.measure(el).w, max = el.maxw || 860;
      if (w > max) { el.size = Math.max(10, el.base * max / w); }
      else if (el.grow && el.fill && w < el.fill) { el.size = Math.min(el.base * el.grow, el.base * el.fill / w); }   // short names grow into a proper wordmark
      if (el.pin != null) { el.x = el.pin + R.measure(el).w / 2; }
    }));
  }
  function applyTemplate(id) {
    const built = S.templateById(id).build(design.brand, { logoId: ui.logo });
    design.front = built.front; design.back = built.back; design.tpl = id;
    refreshBound(design);
    ui.sel = null;
  }
  const snapshot = () => JSON.stringify({ color: design.color, finish: design.finish, ink: design.ink, brand: design.brand, qty: design.qty, tpl: design.tpl, front: design.front, back: design.back });
  function commit() {
    const s = snapshot();
    if (hist.s[hist.i] === s) { return; }
    hist.s.length = hist.i + 1; hist.s.push(s);
    if (hist.s.length > 120) { hist.s.shift(); }
    hist.i = hist.s.length - 1;
    syncHistory();
  }
  let commitT = 0;
  const commitSoon = () => { clearTimeout(commitT); commitT = setTimeout(commit, 450); };
  function restore(s) {
    design = JSON.parse(s);
    if (!design[ui.side].some(e => e.id === ui.sel)) { ui.sel = null; }
    refreshBound(design);
    syncAll(true);
  }
  const undo = () => { clearTimeout(commitT); commit(); if (hist.i > 0) { hist.i--; restore(hist.s[hist.i]); sfx('tick'); } };
  const redo = () => { if (hist.i < hist.s.length - 1) { hist.i++; restore(hist.s[hist.i]); sfx('tick'); } };

  /* ------------------------------------------------------------------ audio */
  let actx = null;
  function sfx(name) {
    if (!ui.sound) { return; }
    try {
      actx = actx || new (g.AudioContext || g.webkitAudioContext)();
      if (actx.state === 'suspended') { actx.resume(); }
      const t = actx.currentTime;
      const tone = (f, d, type, v, at, to) => {
        const o = actx.createOscillator(), a = actx.createGain();
        o.type = type || 'sine'; o.frequency.setValueAtTime(f, t + (at || 0));
        if (to) { o.frequency.exponentialRampToValueAtTime(to, t + (at || 0) + d); }
        a.gain.setValueAtTime(0.0001, t + (at || 0));
        a.gain.exponentialRampToValueAtTime(v || 0.05, t + (at || 0) + 0.01);
        a.gain.exponentialRampToValueAtTime(0.0001, t + (at || 0) + d);
        o.connect(a); a.connect(actx.destination); o.start(t + (at || 0)); o.stop(t + (at || 0) + d + 0.02);
      };
      const noise = (d, f0, f1, v) => {
        const len = Math.floor(actx.sampleRate * d), buf = actx.createBuffer(1, len, actx.sampleRate), ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) { ch[i] = Math.random() * 2 - 1; }
        const s = actx.createBufferSource(), f = actx.createBiquadFilter(), a = actx.createGain();
        s.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
        f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
        a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(0.0001, t + d);
        s.connect(f); f.connect(a); a.connect(actx.destination); s.start(t);
      };
      ({
        tick: () => tone(1200, 0.05, 'sine', 0.035),
        select: () => { tone(660, 0.12, 'triangle', 0.05); tone(990, 0.16, 'sine', 0.035, 0.05); },
        flip: () => noise(0.32, 500, 3200, 0.07),
        add: () => { tone(520, 0.09, 'triangle', 0.05); tone(780, 0.14, 'triangle', 0.05, 0.07); },
        remove: () => tone(420, 0.14, 'triangle', 0.045, 0, 200),
        laser: () => { tone(90, 2.6, 'sawtooth', 0.025, 0, 220); noise(2.6, 2200, 5200, 0.05); },
        ping: () => { tone(1568, 0.22, 'sine', 0.06); tone(2093, 0.3, 'sine', 0.05, 0.1); },
        done: () => { tone(784, 0.14, 'sine', 0.05); tone(1175, 0.24, 'sine', 0.05, 0.1); }
      }[name] || (() => {}))();
    } catch (e) { /* audio is optional */ }
  }
  api.sfx = sfx;

  let toastT = 0, toastEl;
  function toast(msg, ms) {
    if (!toastEl) { return; }
    toastEl.textContent = msg; toastEl.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('is-on'), ms || 2600);
  }
  api.toast = toast;

  /* -------------------------------------------------------------- rendering */
  const shimC = document.createElement('canvas');
  let rq = 0, lowRes = false, settleT = 0, fadeNext = false, renderW = 900;

  function faceWidth() {
    const cw = faces.front.node.clientWidth || 600, dpr = Math.min(g.devicePixelRatio || 1, 2);
    return clamp(Math.ceil(cw * dpr / 80) * 80, 640, 1680);
  }
  function paintFace(side, w, fine) {
    const f = faces[side], key = [design.color, design.finish, w].join('|');
    if (fadeNext && f._bk && f._bk !== key && f.base.width) {
      f.ghost.width = f.base.width; f.ghost.height = f.base.height;
      f.ghost.getContext('2d').drawImage(f.base, 0, 0);
      f.ghost.style.transition = 'none'; f.ghost.style.opacity = '1';
      void f.ghost.offsetWidth;
      f.ghost.style.transition = 'opacity .55s ease'; f.ghost.style.opacity = '0';
    }
    const mask = R.render(design, side, f, { w });
    f.dirty = false;
    if (fine) {
      shimC.width = 640; shimC.height = Math.round(640 * D.H / D.W);
      const x = shimC.getContext('2d');
      x.clearRect(0, 0, shimC.width, shimC.height); x.drawImage(mask, 0, 0, shimC.width, shimC.height);
      f.shim.style.setProperty('--m', 'url(' + shimC.toDataURL('image/png') + ')');
    }
  }
  function flush() {
    rq = 0;
    renderW = faceWidth();
    const w = lowRes ? Math.min(renderW, 560) : renderW, other = ui.side === 'front' ? 'back' : 'front';
    paintFace(ui.side, w, !lowRes);
    fadeNext = false;
    clearTimeout(flush.o);
    flush.o = setTimeout(() => { if (faces[other].dirty) { paintFace(other, w, !lowRes); } }, lowRes ? 200 : 40);
    queueThumbs();
  }
  /* Mark the faces dirty and repaint on the next frame. low = cheaper
     resolution while the user is mid-drag. */
  function invalidate(low, fade) {
    faces.front.dirty = faces.back.dirty = true;
    lowRes = !!low; if (fade) { fadeNext = true; }
    if (!rq) { rq = requestAnimationFrame(flush); }
  }
  function settle() {
    clearTimeout(settleT);
    settleT = setTimeout(() => { lowRes = false; invalidate(false); }, 160);
  }
  api.invalidate = invalidate;
  api.paintFor = (d, side, w) => { const fc = { base: document.createElement('canvas'), etch: document.createElement('canvas') }; R.render(d, side, fc, { w }); return fc; };

  /* thumbnails (templates, finishes, gallery) repaint lazily, only for the
     panes that are on screen */
  let thumbT = 0;
  function queueThumbs() { clearTimeout(thumbT); thumbT = setTimeout(paintThumbs, 220); }
  const scratch = { base: document.createElement('canvas'), etch: document.createElement('canvas') };
  function drawThumb(cv, d, side) {
    R.render(d, side || 'front', scratch, { w: cv.width });
    const x = cv.getContext('2d');
    x.clearRect(0, 0, cv.width, cv.height); x.drawImage(scratch.base, 0, 0); x.drawImage(scratch.etch, 0, 0);
  }
  function paintThumbs() {
    if (ui.tab === 'templates') {
      root.querySelectorAll('.ocs-tpl canvas').forEach(cv => {
        const t = S.templateById(cv.parentNode.dataset.id), built = t.build(design.brand, { logoId: ui.logo });
        const d = { color: design.color, finish: design.finish, ink: design.ink, brand: design.brand, front: built.front, back: built.back };
        refreshBound(d); drawThumb(cv, d, 'front');
      });
    }
    if (ui.tab === 'finish') {
      root.querySelectorAll('.ocs-fin canvas').forEach(cv => {
        const x = cv.getContext('2d');
        R.paintBase(x, cv.width, cv.height, design.color, cv.parentNode.dataset.id);
        const d = { color: design.color, finish: cv.parentNode.dataset.id, ink: design.ink, brand: design.brand, front: [{ id: 'p', type: 'text', text: 'OPTIQ', font: 'modern', size: 96, ls: 0.4, x: 500, y: 315, r: 0, align: 'center' }], back: [] };
        drawThumb(cv, d, 'front');
      });
    }
  }
  function paintGallery() {
    root.querySelectorAll('.ocs-ex canvas').forEach(cv => {
      const ex = S.EXAMPLES[+cv.parentNode.dataset.i], d = exampleDesign(ex);
      drawThumb(cv, d, 'front');
    });
  }
  function exampleDesign(ex) {
    const d = S.designFrom({ color: ex.color, finish: ex.finish, ink: ex.ink, tpl: ex.tpl }, { name: ex.name, tagline: ex.tagline, url: cfg.reviewUrl }, {});
    d.tpl = ex.tpl; refreshBound(d); return d;
  }

  /* ------------------------------------------------------------------- price */
  const tierPct = q => { let p = 0; TIERS.forEach(t => { if (q >= t[0]) { p = t[1]; } }); return p; };
  function quote(d) {
    d = d || design;
    const up = FIN[d.finish] || 0, iu = INK[d.ink || 'silver'] || 0, unit = cfg.basePrice + up + iu, pct = tierPct(d.qty), each = Math.round(unit * (1 - pct / 100) * 100) / 100;
    return { base: cfg.basePrice, finishUp: up, inkUp: iu, unit, pct, each, qty: d.qty, total: Math.round(each * d.qty * 100) / 100, save: Math.round((unit - each) * d.qty * 100) / 100, currency: cfg.currency };
  }
  api.quote = quote;
  const design$ = () => design;
  api.design = design$;
  api.summary = d => {
    d = d || design;
    const c = D.colorById(d.color).name, f = D.finishById(d.finish).name;
    const line = side => (d[side] || []).map(e => e.type === 'text' ? '"' + String(e.text).replace(/\n/g, ' ') + '"' : e.type === 'icon' ? D.iconById(e.icon).name : e.type === 'qr' ? 'QR code' : 'Logo').join(', ') || 'blank';
    return { card: 'OPTIQ Signature - ' + c + ' - ' + f + ' - ' + D.inkById(d.ink).name + ' engraving', front: line('front'), back: line('back') + (line('back') === 'blank' ? '' : ', ') + 'OPTIQ Signature mark' };
  };

  /* ------------------------------------------------------------------- stage */
  const st = {
    cx: 0, cy: 0, tx: 0, ty: 0,                  // tilt (smoothed / target), -1..1
    ang: 0, angT: 0, angV: 0, pitch: 0, pitchT: 0,
    flat: 0, flatT: 0, last: 0, moved: -1e9, drag: null, vis: false, run: false, gyro: false, g0: null
  };
  let rig, cardEl, shadowEl, glowEl, sceneEl;

  const sideOf = a => (Math.abs(Math.round(a / 180)) % 2 === 0 ? 'front' : 'back');
  function setSide(side, quiet) {
    if (ui.side === side && !quiet) { return; }
    const off = side === 'back' ? 180 : 0;
    st.angT = Math.round((st.angT - off) / 360) * 360 + off;
    ui.side = side;
    root.dataset.side = side;
    root.querySelectorAll('[data-side-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sideBtn === side));
    if (faces[side].dirty) { paintFace(side, renderW, true); }
    syncEditor();
    if (!quiet) { sfx('flip'); }
  }
  function setMode(mode, pin) {
    ui.mode = mode; if (pin) { ui.pinned = true; }
    root.dataset.mode = mode; st.flatT = mode === 'design' ? 1 : 0;
    if (mode === 'design') { st.pitchT = 0; }
    root.querySelectorAll('[data-mode-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modeBtn === mode));
    syncEditor();
  }
  api.setSide = setSide; api.setMode = setMode;
  /* hold the card flat while an animation plays (no tilt, no float) */
  api.flatten = on => { st.flatT = on || ui.mode === 'design' ? 1 : 0; st.pitchT = 0; };

  function frame(now) {
    if (!st.run) { return; }
    const dt = Math.min(0.05, (now - st.last) / 1000 || 0.016); st.last = now;
    const t = now / 1000, idle = now - st.moved > 1600 && !st.drag && !st.gyro && !reduce;
    st.flat += (st.flatT - st.flat) * (1 - Math.exp(-dt * 9));
    const f = 1 - st.flat, amp = reduce ? 0.35 : 1;
    if (idle) { st.tx = Math.sin(t * 0.55) * 0.5; st.ty = Math.cos(t * 0.42) * 0.38; }
    const k = 1 - Math.exp(-dt * 6);
    st.cx += (st.tx - st.cx) * k; st.cy += (st.ty - st.cy) * k;
    st.pitch += (st.pitchT - st.pitch) * (1 - Math.exp(-dt * 10));
    /* the yaw is a spring so flips overshoot a hair and settle */
    const kS = reduce ? 420 : 150, cS = reduce ? 40 : 19;
    st.angV += ((st.angT - st.ang) * kS - st.angV * cS) * dt; st.ang += st.angV * dt;
    if (!st.drag && Math.abs(st.angT - st.ang) < 0.02 && Math.abs(st.angV) < 0.05) { st.ang = st.angT; st.angV = 0; }

    const fy = idle && !st.flat ? Math.sin(t * 1.1) * 5 : 0;
    const rx = (-st.cy * 13 * amp + st.pitch) * f, ry = st.cx * 17 * amp * f + st.ang, rz = -st.cx * st.cy * 2 * f;
    cardEl.style.transform = 'translate3d(0,' + fy.toFixed(2) + 'px,0) rotateX(' + rx.toFixed(3) + 'deg) rotateY(' + ry.toFixed(3) + 'deg) rotateZ(' + rz.toFixed(3) + 'deg)';
    shadowEl.style.transform = 'translate3d(' + (-st.cx * 26 * f - Math.sin(rad(st.ang)) * 30).toFixed(1) + 'px,' + (st.cy * 8 * f + fy * 0.4).toFixed(1) + 'px,0) scaleX(' + (0.9 + 0.1 * Math.abs(Math.cos(rad(st.ang)))).toFixed(3) + ')';
    shadowEl.style.opacity = (0.78 - fy * 0.02).toFixed(3);

    /* light follows the tilt; the back face sees it mirrored */
    const front = Math.cos(rad(st.ang)) >= 0, fc = faces[front ? 'front' : 'back'], sg = front ? 1 : -1;
    const lx = clamp(st.cx + Math.sin(rad(st.ang)) * 0.9, -1.5, 1.5) * sg, ly = clamp(st.cy, -1, 1);
    fc.sheen.firstChild.style.transform = 'translate(' + (-lx * 34).toFixed(2) + '%,' + (-ly * 34).toFixed(2) + '%)';
    fc.sweep.firstChild.style.transform = 'translateX(' + (lx * 62).toFixed(2) + '%)';
    fc.shim.firstChild.style.transform = 'translateX(' + (lx * 58 + ly * 14).toFixed(2) + '%)';
    const o = clamp(0.35 + Math.abs(lx) * 0.5 + Math.abs(ly) * 0.25, 0.3, 1);
    cardEl.style.setProperty('--lit', o.toFixed(3));
    glowEl.style.transform = 'translate(' + (st.cx * 28).toFixed(1) + 'px,' + (st.cy * 18).toFixed(1) + 'px)';
    st.raf = requestAnimationFrame(frame);
  }
  function startLoop() {
    if (st.run || !st.vis) { return; }
    cancelAnimationFrame(st.raf); st.run = true; st.last = performance.now(); st.raf = requestAnimationFrame(frame);
  }
  function stopLoop() { st.run = false; cancelAnimationFrame(st.raf); }

  function buildFace(side) {
    const mk = c => h('canvas', { class: c, 'aria-hidden': 'true' });
    const f = { side, base: mk('ocs-base'), ghost: mk('ocs-ghost'), etch: mk('ocs-etch'), dirty: true, _bk: '' };
    f.shim = h('div', { class: 'ocs-shim', 'aria-hidden': 'true' }, h('i'));
    f.sheen = h('div', { class: 'ocs-sheen', 'aria-hidden': 'true' }, h('i'));
    f.sweep = h('div', { class: 'ocs-sweep', 'aria-hidden': 'true' }, h('i'));
    f.gv = h('i', { class: 'ocs-guide v', hidden: true }); f.gh = h('i', { class: 'ocs-guide h', hidden: true });
    f.edit = h('div', { class: 'ocs-edit', tabindex: '-1' }, f.gv, f.gh);
    f.laser = h('div', { class: 'ocs-laser', 'aria-hidden': 'true' }, h('b'), h('canvas'));
    f.node = h('div', { class: 'ocs-face is-' + side }, f.base, f.ghost, f.etch, f.shim, f.sheen, f.sweep, f.laser, f.edit);
    faces[side] = f;
    bindEdit(f);
    return f.node;
  }

  function buildStage() {
    const slabs = [];
    for (let i = 0; i < 7; i++) { slabs.push(h('i', { class: 'ocs-slab', style: '--z:' + (i - 3) })); }
    cardEl = h('div', { class: 'ocs-card' }, slabs, buildFace('front'), buildFace('back'));
    api.cardEl = cardEl;
    rig = h('div', { class: 'ocs-rig', role: 'group', 'aria-label': 'Live 3D preview of your anodized aluminium card. Move the pointer to tilt it, click to flip it, drag to spin it.', tabindex: '0' }, cardEl);
    shadowEl = h('div', { class: 'ocs-shadow', 'aria-hidden': 'true' });
    glowEl = h('div', { class: 'ocs-glow', 'aria-hidden': 'true' });
    sceneEl = h('div', { class: 'ocs-scene' }, shadowEl, rig);
    api.rigEl = rig;
    toastEl = h('div', { class: 'ocs-toast', role: 'status', 'aria-live': 'polite' });

    /* hover tilt (mouse), drag to spin, tap/click to flip */
    sceneEl.addEventListener('pointermove', e => {
      if (ui.mode === 'design' || e.pointerType === 'touch' || st.drag) { return; }
      const r = rig.getBoundingClientRect();
      st.tx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width * 0.62), -1, 1);
      st.ty = clamp((e.clientY - (r.top + r.height / 2)) / (r.height * 0.9), -1, 1);
      st.moved = performance.now();
    });
    sceneEl.addEventListener('pointerleave', () => { if (!st.drag) { st.tx = st.ty = 0; st.moved = performance.now() - 800; } });
    rig.addEventListener('pointerdown', e => {
      if (ui.mode === 'design' || e.button > 0) { return; }
      st.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, a0: st.angT, p0: st.pitchT, moved: false, vx: 0, lx: e.clientX, lt: performance.now() };
      rig.setPointerCapture(e.pointerId); rig.classList.add('is-drag');
    });
    rig.addEventListener('pointermove', e => {
      const d = st.drag; if (!d || e.pointerId !== d.id) { return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y, now = performance.now();
      if (!d.moved && Math.hypot(dx, dy) > 6) { d.moved = true; }
      if (d.moved) {
        st.angT = d.a0 + dx * 0.55; st.pitchT = clamp(d.p0 - dy * 0.12, -22, 22);
        d.vx = (e.clientX - d.lx) / Math.max(1, now - d.lt) * 16; d.lx = e.clientX; d.lt = now; st.moved = now;
      }
    });
    const end = e => {
      const d = st.drag; if (!d || e.pointerId !== d.id) { return; }
      st.drag = null; rig.classList.remove('is-drag'); st.pitchT = 0; st.moved = performance.now();
      if (!d.moved) { setSide(ui.side === 'front' ? 'back' : 'front'); return; }
      const side = sideOf(st.angT + d.vx * 7);
      st.angT = Math.round((st.angT + d.vx * 7) / 180) * 180;
      ui.side = '';  // force the sync below
      setSide(side, true); sfx('flip');
    };
    rig.addEventListener('pointerup', end); rig.addEventListener('pointercancel', end);
    rig.addEventListener('keydown', e => {
      if (e.target !== rig || ui.mode === 'design') { return; }   // arrows belong to the editor in Design mode
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSide(ui.side === 'front' ? 'back' : 'front'); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); st.angT += e.key === 'ArrowLeft' ? -180 : 180; setSide(sideOf(st.angT), true); sfx('flip'); }
    });

    /* gyroscope tilt on phones (iOS asks for permission on a tap) */
    const onGyro = e => {
      if (e.gamma == null || ui.mode === 'design') { return; }
      if (st.g0 == null) { st.g0 = e.beta; }
      st.g0 += (e.beta - st.g0) * 0.01;
      st.tx = clamp(e.gamma / 28, -1, 1); st.ty = clamp((e.beta - st.g0) / 28, -1, 1);
      st.gyro = true; st.moved = performance.now();
    };
    const gyroBtn = h('button', { type: 'button', class: 'ocs-gyro', hidden: true, onclick: () => {
      const D2 = g.DeviceOrientationEvent;
      (D2 && D2.requestPermission ? D2.requestPermission() : Promise.resolve('granted')).then(r => {
        if (r === 'granted') { g.addEventListener('deviceorientation', onGyro); gyroBtn.hidden = true; toast('Tilt your phone to move the light'); }
      }).catch(() => {});
    } }, ico('cube'), h('span', { text: 'Enable tilt' }));
    if (coarse && g.DeviceOrientationEvent) {
      if (g.DeviceOrientationEvent.requestPermission) { gyroBtn.hidden = false; } else { g.addEventListener('deviceorientation', onGyro); }
    }

    /* tool bar */
    const seg = (attr, items) => h('div', { class: 'ocs-seg', role: 'group', 'data-seg': attr }, items.map(it => h('button', { type: 'button', ['data-' + attr + '-btn']: it[0], 'aria-pressed': 'false', onclick: () => it[2](it[0]) }, ico(it[3]), h('span', { text: it[1] }))));
    const bar = h('div', { class: 'ocs-bar' },
      seg('side', [['front', 'Front', v => setSide(v), 'flip'], ['back', 'Back', v => setSide(v), 'flip']]),
      seg('mode', [['view', '3D', v => setMode(v, true), 'cube'], ['design', 'Design', v => setMode(v, true), 'design']]),
      h('div', { class: 'ocs-tools' },
        api.undoBtn = iconBtn('Undo (Ctrl+Z)', 'undo', undo), api.redoBtn = iconBtn('Redo (Ctrl+Shift+Z)', 'redo', redo),
        iconBtn('Reset design', 'reset', resetDesign, { 'data-more': '' }),
        iconBtn('Surprise me', 'spark', surprise, { 'data-surprise': '' }),
        api.soundBtn = iconBtn('Sound off', 'soundOff', toggleSound, { 'aria-pressed': 'false', 'data-more': '', 'data-sound': '' })));

    const actions = h('div', { class: 'ocs-actions' },
      btn('Engrave preview', 'laser', () => later('engrave'), 'ocs-btn--ghost', { 'data-act': 'engrave', 'aria-label': 'Engrave preview', title: 'Watch the laser engrave your design' }),
      btn('Preview tap', 'nfc', () => later('tap'), 'ocs-btn--ghost', { 'data-act': 'tap', 'aria-label': 'Preview tap', title: 'See a phone tap this card' }));

    api.priceEl = h('div', { class: 'ocs-price', 'aria-live': 'polite' });
    const hint = h('p', { class: 'ocs-hint' }, h('span', { class: 'ocs-hint-view', text: coarse ? 'Tilt your phone · tap to flip · drag to spin' : 'Move to tilt · click to flip · drag to spin' }), h('span', { class: 'ocs-hint-design', text: 'Drag, resize and rotate on the card · arrow keys nudge' }));
    hint.append(gyroBtn);
    return h('div', { class: 'ocs-stage' }, glowEl, bar, sceneEl, hint, h('div', { class: 'ocs-foot' }, actions, api.priceEl), toastEl);
  }

  function resetDesign() { design = fresh(); ui.sel = null; commit(); syncAll(true); sfx('remove'); toast('Back to the starting design'); }
  function toggleSound() {
    ui.sound = !ui.sound; syncSound();
    try { g.localStorage.setItem('optiq-cardstudio-sound', ui.sound ? '1' : '0'); } catch (e) { /* storage is optional */ }
    sfx('select');
  }
  function surprise() {
    const pool = S.LOOKS.filter(l => !(l.color === design.color && l.finish === design.finish && (l.ink || 'silver') === design.ink));
    const l = pool[Math.floor(Math.random() * pool.length)];
    design.color = l.color; design.finish = l.finish; design.ink = l.ink || 'silver';
    if (design.brand.tagline === DEFAULT_BRAND.tagline && Math.random() < 0.5) { design.brand.tagline = S.TAGLINES[Math.floor(Math.random() * S.TAGLINES.length)]; }
    applyTemplate(l.tpl);
    setSide('front', true); st.angT += 360; st.moved = performance.now();
    commit(); syncAll(true); sfx('select'); toast(D.colorById(l.color).name + ' · ' + D.finishById(l.finish).name);
  }

  /* -------------------------------------------------------- lazy extras */
  let extras = null;
  function loadExtras() {
    if (extras) { return extras; }
    extras = new Promise((ok, no) => {
      if (S.extras) { ok(S.extras); return; }
      if (!cfg.extrasUrl) { no(new Error('Studio tools are not available')); return; }
      const s = h('script', { src: cfg.extrasUrl, defer: true, onload: () => ok(S.extras), onerror: () => { extras = null; no(new Error('Could not load the studio tools')); } });
      document.head.append(s);
    });
    return extras;
  }
  function later(name, arg) {
    return loadExtras().then(x => x[name](arg)).catch(e => { toast(e && e.message ? e.message : 'Something went wrong'); });
  }
  api.later = later;
  /* disable the buttons for an action while its work runs */
  api.busy = (act, on, label) => root.querySelectorAll('[data-act=' + act + ']').forEach(b => {
    const t = b.querySelector('span:last-child');
    if (on) { b._t = t && t.textContent; if (t && label) { t.textContent = label; } } else if (t && b._t) { t.textContent = b._t; }
    b.disabled = on;
  });

  /* ------------------------------------------------------------------ editor */
  const labelOf = el => el.type === 'text' ? (String(el.text).split('\n')[0].trim() || 'Empty text').slice(0, 26)
    : el.type === 'icon' ? D.iconById(el.icon).name : el.type === 'qr' ? 'QR code' : 'Logo';
  const find = id => design[ui.side].find(e => e.id === id);
  const boxSize = el => { const m = R.measure(el), p = el.type === 'text' ? 16 : 10; return { w: m.w + p, h: m.h + p }; };

  function syncBoxes() {
    ['front', 'back'].forEach(side => {
      const layer = faces[side].edit, seen = {};
      design[side].forEach((el, idx) => {
        let b = layer.querySelector('[data-id="' + el.id + '"]');
        if (!b) {
          b = h('div', { class: 'ocs-box', 'data-id': el.id, tabindex: '-1' }, h('i', { 'data-h': 'nw' }), h('i', { 'data-h': 'ne' }), h('i', { 'data-h': 'sw' }), h('i', { 'data-h': 'se' }), h('u', { 'data-h': 'rot' }));
          layer.append(b);
        }
        seen[el.id] = 1;
        const m = boxSize(el);
        b.style.cssText = 'left:' + (el.x / D.W * 100).toFixed(3) + '%;top:' + (el.y / D.H * 100).toFixed(3) + '%;width:' + (m.w / D.W * 100).toFixed(3) + '%;height:' + (m.h / D.H * 100).toFixed(3) + '%;transform:translate(-50%,-50%) rotate(' + (el.r || 0) + 'deg);z-index:' + (idx + 1);
        b.classList.toggle('is-sel', ui.sel === el.id && ui.side === side);
        b.setAttribute('aria-label', labelOf(el));
      });
      layer.querySelectorAll('.ocs-box').forEach(b => { if (!seen[b.dataset.id]) { b.remove(); } });
    });
  }

  let guideOn = false;
  function snapPos(el, nx, ny, free) {
    const f = faces[ui.side]; f.gv.hidden = f.gh.hidden = true;
    if (!ui.snap || free) { return [nx, ny]; }
    const T = 8, xs = [D.W / 2, D.W * 0.06, D.W * 0.94], ys = [D.H / 2, D.H * 0.1, D.H * 0.9], m = boxSize(el);
    design[ui.side].forEach(o => { if (o !== el) { xs.push(o.x); ys.push(o.y); } });
    const pick = (v, ts) => { let best = null; ts.forEach(t => { if (Math.abs(v - t) < T && (best === null || Math.abs(v - t) < Math.abs(v - best))) { best = t; } }); return best; };
    let gx = pick(nx, xs), gy = pick(ny, ys);
    if (gx === null) { const l = pick(nx - m.w / 2, [D.W * 0.06]), r = pick(nx + m.w / 2, [D.W * 0.94]); if (l !== null) { gx = l + m.w / 2; } else if (r !== null) { gx = r - m.w / 2; } }
    nx = gx !== null ? gx : Math.round(nx / 10) * 10; ny = gy !== null ? gy : Math.round(ny / 10) * 10;
    if (gx !== null) { f.gv.hidden = false; f.gv.style.left = (gx / D.W * 100) + '%'; }
    if (gy !== null) { f.gh.hidden = false; f.gh.style.top = (gy / D.H * 100) + '%'; }
    return [nx, ny];
  }

  /* The selected element changed: repaint, move the boxes, refresh values.
     layers = also rebuild the layers list (labels changed). */
  function touch(low, layers) {
    invalidate(low !== false); syncBoxes(); if (layers) { syncLayers(); } syncProps();
  }

  function bindEdit(f) {
    const layer = f.edit;
    layer.addEventListener('pointerdown', e => {
      if (ui.mode !== 'design' || e.button > 0 || ui.side !== f.side) { return; }
      const hd = e.target.closest('[data-h]'), bx = e.target.closest('.ocs-box');
      if (!bx) { select(null); return; }
      const el = find(bx.dataset.id); if (!el) { return; }
      if (ui.sel !== el.id) { select(el.id); }
      const r = f.node.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * D.W, py = (e.clientY - r.top) / r.height * D.H;
      el.pin = undefined;
      f.drag = { el, kind: hd ? hd.dataset.h : 'move', r, px, py, x0: el.x, y0: el.y, s0: el.size, w0: el.w, d0: Math.hypot(px - el.x, py - el.y) || 1, moved: false, id: e.pointerId };
      layer.setPointerCapture(e.pointerId); layer.classList.add('is-drag'); layer.focus({ preventScroll: true }); e.preventDefault();
    });
    layer.addEventListener('pointermove', e => {
      const d = f.drag; if (!d || e.pointerId !== d.id) { return; }
      const px = (e.clientX - d.r.left) / d.r.width * D.W, py = (e.clientY - d.r.top) / d.r.height * D.H, el = d.el;
      d.moved = true;
      if (d.kind === 'move') {
        const p = snapPos(el, clamp(d.x0 + px - d.px, 0, D.W), clamp(d.y0 + py - d.py, 0, D.H), e.altKey);
        el.x = p[0]; el.y = p[1];
      } else if (d.kind === 'rot') {
        let a = Math.atan2(py - el.y, px - el.x) * 180 / Math.PI + 90;
        a = ((a + 540) % 360) - 180;
        if (!e.altKey) { const q = Math.round(a / 15) * 15; if (Math.abs(a - q) < 4) { a = q; } }
        el.r = Math.round(a);
      } else {
        const k = clamp(Math.hypot(px - el.x, py - el.y) / d.d0, 0.12, 9);
        if (el.type === 'text') { el.size = clamp(d.s0 * k, 8, 420); if (el.bind) { el.base = el.size; } }
        else { el.w = clamp(d.w0 * k, 16, 940); }
      }
      touch(true);
    });
    const end = e => {
      const d = f.drag; if (!d || e.pointerId !== d.id) { return; }
      f.drag = null; layer.classList.remove('is-drag'); f.gv.hidden = f.gh.hidden = true;
      if (d.moved) { settle(); commit(); }
    };
    layer.addEventListener('pointerup', end); layer.addEventListener('pointercancel', end);
    layer.addEventListener('dblclick', e => { const bx = e.target.closest('.ocs-box'); if (bx) { const el = find(bx.dataset.id); if (el && el.type === 'text') { setTab('engrave'); const ta = root.querySelector('.ocs-props textarea'); if (ta) { ta.focus(); ta.select(); } } } });
  }

  function select(id) {
    ui.sel = id;
    if (id && ui.tab !== 'engrave') { setTab('engrave'); }
    syncBoxes(); syncLayers(); buildProps();
  }
  function addEl(el) {
    const n = design[ui.side].length;
    el.x = clamp(el.x + (n % 5) * 14, 0, D.W); el.y = clamp(el.y + (n % 5) * 12, 0, D.H);
    design[ui.side].push(el);
    if (ui.mode !== 'design') { setMode('design'); }
    ui.sel = el.id; invalidate(false); commit(); syncAll(); sfx('add');
  }
  function removeEl(id) {
    const i = design[ui.side].findIndex(e => e.id === id); if (i < 0) { return; }
    design[ui.side].splice(i, 1);
    if (ui.sel === id) { ui.sel = null; }
    invalidate(false); commit(); syncAll(); sfx('remove');
  }
  function dupEl(id) {
    const el = find(id); if (!el) { return; }
    const c = JSON.parse(JSON.stringify(el)); c.id = S.uid(); c.x = clamp(c.x + 24, 0, D.W); c.y = clamp(c.y + 24, 0, D.H); delete c.bind; delete c.pin;
    design[ui.side].push(c); ui.sel = c.id; invalidate(false); commit(); syncAll(); sfx('add');
  }
  function moveLayer(id, dir) {
    const a = design[ui.side], i = a.findIndex(e => e.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= a.length) { return; }
    const t = a[i]; a[i] = a[j]; a[j] = t; invalidate(false); commit(); syncAll(); sfx('tick');
  }
  function addText() { addEl({ id: S.uid(), type: 'text', text: 'Your text', font: 'modern', size: 56, ls: 0, x: 500, y: 315, r: 0, align: 'center', up: false }); const ta = root.querySelector('.ocs-props textarea'); if (ta) { ta.focus(); ta.select(); } }
  function addIcon(id) { addEl({ id: S.uid(), type: 'icon', icon: id, w: D.iconById(id).dw, x: 500, y: 315, r: 0 }); }
  function addQR() { addEl({ id: S.uid(), type: 'qr', text: design.brand.url, bind: 'url', w: 210, x: 500, y: 315, r: 0, inv: true }); }
  function addLogoFile(file) {
    if (!file) { return; }
    if (file.size > 8 * 1024 * 1024) { toast('That file is over 8 MB - try a smaller logo'); return; }
    R.addLogo(file).then(id => {
      ui.logo = id;
      const lg = R.logos[id], ar = lg.src.width / lg.src.height, w = ar >= 1 ? Math.min(340, 240 * ar) : 240 * ar;
      addEl({ id: S.uid(), type: 'logo', logoId: id, w: Math.max(80, w), thr: 128, inv: false, x: 500, y: 315, r: 0 });
      toast('Logo converted to a one-colour laser etch');
    }).catch(err => toast(err.message || 'Could not read that image'));
  }

  /* -------------------------------------------------------------- panels */
  const panes = {}, TABS = [['templates', 'Templates'], ['color', 'Color'], ['finish', 'Finish'], ['engrave', 'Engrave'], ['order', 'Order']];
  let tabsEl, brandIn = {}, layersEl, propsEl, propSync = [];

  function setTab(id, focus) {
    ui.tab = id;
    root.dataset.tab = id;
    tabsEl.querySelectorAll('[role=tab]').forEach(t => { const on = t.dataset.tab === id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on && focus) { t.focus(); } });
    Object.keys(panes).forEach(k => { panes[k].hidden = k !== id; });
    if (!ui.pinned) { setMode(id === 'engrave' ? 'design' : 'view'); }
    if (id !== 'engrave') { /* keep the selection but hide handles via mode */ }
    queueThumbs(); syncPrice();
  }
  api.setTab = setTab;

  function field(label, key, ph, type, max) {
    const i = h('input', { type: type || 'text', class: 'ocs-in', placeholder: ph, maxlength: max || 60, autocomplete: 'off', spellcheck: 'false', 'data-brand': key, oninput: () => {
      design.brand[key] = i.value; refreshBound(design); invalidate(true); syncBoxes(); settle(); commitSoon(); queueThumbs();
    } });
    brandIn[key] = i;
    return h('label', { class: 'ocs-field' }, h('span', { text: label }), i);
  }

  function buildTemplates() {
    const p = panes.templates = h('section', { class: 'ocs-pane', id: 'ocs-p-templates', role: 'tabpanel', 'aria-labelledby': 'ocs-t-templates' });
    p.append(
      h('h3', { class: 'ocs-h', text: 'Your brand' }),
      h('div', { class: 'ocs-fields' }, field('Business name', 'name', 'Harbor Coffee Co.'), field('Tagline', 'tagline', 'Loved by locals'),
        field('Review link', 'url', 'https://g.page/r/…/review', 'url', 190)),
      h('h3', { class: 'ocs-h', text: 'Start from a layout' }),
      h('div', { class: 'ocs-tpls' }, S.TEMPLATES.map(t => h('button', { type: 'button', class: 'ocs-tpl', 'data-id': t.id, 'aria-pressed': 'false', onclick: () => {
        applyTemplate(t.id); commit(); syncAll(true); sfx('select'); toast(t.name + ' layout applied - everything is still editable');
      } }, h('canvas', { width: 360, height: 227, 'aria-hidden': 'true' }), h('b', { text: t.name }), h('small', { text: t.note })))),
      h('p', { class: 'ocs-note', text: 'A layout is only a starting point. Switch to Engrave to move, resize or rewrite any piece.' }),
      h('div', { class: 'ocs-mtools' }, btn('Reset design', 'reset', resetDesign, 'ocs-btn--sm'), btn('Sound off', 'soundOff', toggleSound, 'ocs-btn--sm', { 'data-sound': '', 'aria-pressed': 'false' })));
  }

  function buildColors() {
    const p = panes.color = h('section', { class: 'ocs-pane', id: 'ocs-p-color', role: 'tabpanel', 'aria-labelledby': 'ocs-t-color', hidden: true });
    api.colorName = h('b', { class: 'ocs-big' });
    p.append(h('h3', { class: 'ocs-h', text: 'Anodized colour' }), api.colorName,
      h('p', { class: 'ocs-note', text: 'Colour is dyed into the aluminium itself, so it cannot peel or chip.' }),
      h('div', { class: 'ocs-swatches', role: 'radiogroup', 'aria-label': 'Anodized colour' }, D.COLORS.map(c => h('button', { type: 'button', class: 'ocs-sw', role: 'radio', 'aria-checked': 'false', 'aria-label': c.name, title: c.name, 'data-id': c.id,
        style: '--s0:' + c.stops[0] + ';--s1:' + c.stops[1] + ';--s2:' + c.stops[2] + ';--glow:' + c.glow, onclick: () => { design.color = c.id; commit(); syncAll(true, true); sfx('select'); } },
        h('i'), h('span', { text: c.name })))),
      h('h3', { class: 'ocs-h', text: 'Engraving metal' }),
      h('div', { class: 'ocs-inks', role: 'radiogroup', 'aria-label': 'Engraving metal' }, D.INKS.map(k => h('button', { type: 'button', class: 'ocs-ink', role: 'radio', 'aria-checked': 'false', 'data-id': k.id, style: '--dot:' + k.dot,
        onclick: () => { design.ink = k.id; commit(); syncAll(true); sfx('select'); } }, h('i'), h('b', { text: k.name }), h('small', { text: k.note }), h('em', { 'data-inkup': k.id })))),
      h('p', { class: 'ocs-note', text: 'The laser strips the anodize to reveal the metal beneath. Gold engraving is gold-filled for the warm look on black and white cards.' }));
  }

  function buildFinishes() {
    const p = panes.finish = h('section', { class: 'ocs-pane', id: 'ocs-p-finish', role: 'tabpanel', 'aria-labelledby': 'ocs-t-finish', hidden: true });
    p.append(h('h3', { class: 'ocs-h', text: 'Surface finish' }),
      h('div', { class: 'ocs-fins', role: 'radiogroup', 'aria-label': 'Surface finish' }, D.FINISHES.map(f => h('button', { type: 'button', class: 'ocs-fin', role: 'radio', 'aria-checked': 'false', 'data-id': f.id, onclick: () => { design.finish = f.id; commit(); syncAll(true, true); sfx('select'); } },
        h('canvas', { width: 320, height: 202, 'aria-hidden': 'true' }), h('b', { text: f.name }), h('small', { text: f.note }), h('em', { 'data-up': f.id })))));
  }

  function buildEngrave() {
    const p = panes.engrave = h('section', { class: 'ocs-pane', id: 'ocs-p-engrave', role: 'tabpanel', 'aria-labelledby': 'ocs-t-engrave', hidden: true });
    const file = h('input', { type: 'file', accept: 'image/png,image/svg+xml,image/jpeg,image/webp', hidden: true, 'aria-label': 'Upload a logo', onchange: () => { addLogoFile(file.files[0]); file.value = ''; } });
    layersEl = h('ol', { class: 'ocs-layers', 'aria-label': 'Engraving layers' });
    propsEl = h('div', { class: 'ocs-props' });
    p.append(
      h('div', { class: 'ocs-addbar' }, btn('Text', 'text', addText), btn('Logo', 'upload', () => file.click()), btn('QR code', 'qr', addQR), file),
      h('div', { class: 'ocs-icons', role: 'group', 'aria-label': 'Icon library' }, D.ICONS.filter(ic => !ic.hidden).map(ic => h('button', { type: 'button', class: 'ocs-icbtn', title: 'Add ' + ic.name, 'aria-label': 'Add ' + ic.name, onclick: () => addIcon(ic.id),
        html: '<svg viewBox="0 0 ' + ic.vb[0] + ' ' + ic.vb[1] + '" aria-hidden="true">' + ic.paths.map(pp => '<path d="' + pp.d + '"' + (pp.s ? ' fill="none" stroke="currentColor" stroke-width="' + pp.s + '" stroke-linecap="' + (pp.cap || 'round') + '" stroke-linejoin="round"' : ' fill="currentColor"') + '/>').join('') + '</svg>' }))),
      h('label', { class: 'ocs-toggle' }, h('input', { type: 'checkbox', checked: true, onchange: e => { ui.snap = e.target.checked; root.classList.toggle('no-snap', !ui.snap); } }), h('span', { text: 'Snap to grid and guides' }), h('small', { text: 'Hold Alt to move freely' })),
      h('h3', { class: 'ocs-h', html: 'Layers <small>top first</small>' }), layersEl,
      h('div', { class: 'ocs-propbox' }, propsEl));
  }

  /* layers list */
  function syncLayers() {
    if (!layersEl) { return; }
    layersEl.textContent = '';
    const els = design[ui.side];
    els.slice().reverse().forEach(el => {
      const row = h('li', { class: 'ocs-layer' + (ui.sel === el.id ? ' is-sel' : '') },
        h('button', { type: 'button', class: 'ocs-lname', onclick: () => select(el.id), 'aria-pressed': ui.sel === el.id }, h('em', { text: el.type === 'text' ? 'Aa' : el.type === 'icon' ? '◆' : el.type === 'qr' ? '▦' : '▣' }), h('span', { text: labelOf(el) })),
        h('span', { class: 'ocs-lact' }, iconBtn('Bring forward', 'up', () => moveLayer(el.id, 1)), iconBtn('Send back', 'down', () => moveLayer(el.id, -1)), iconBtn('Delete', 'trash', () => removeEl(el.id))));
      layersEl.append(row);
    });
    if (ui.side === 'back') { layersEl.append(h('li', { class: 'ocs-layer is-lock' }, h('span', { class: 'ocs-lname' }, h('em', { text: '' }, ico('lock')), h('span', { text: 'OPTIQ Signature mark' })), h('small', { text: 'fixed' }))); }
    if (!els.length && ui.side === 'front') { layersEl.append(h('li', { class: 'ocs-empty', text: 'Nothing engraved on the front yet. Add text, a logo, an icon or a QR code.' })); }
  }

  /* property panel for the selected element */
  function slider(label, min, max, step, get, set, unit, fix) {
    const out = h('output'), inp = h('input', { type: 'range', min, max, step, 'aria-label': label });
    const sync = () => { inp.value = get(); out.textContent = (+get()).toFixed(fix == null ? (step < 1 ? 2 : 0) : fix) + (unit || ''); };
    inp.addEventListener('input', () => { set(+inp.value); sync(); touch(true); });
    inp.addEventListener('change', () => { settle(); commit(); });
    sync(); propSync.push(sync);
    return h('label', { class: 'ocs-row ocs-slider' }, h('span', { text: label }), inp, out);
  }
  function chips(label, items, get, set) {
    const wrap = h('div', { class: 'ocs-chips', role: 'radiogroup', 'aria-label': label }), bs = [];
    items.forEach(it => {
      const b = h('button', { type: 'button', role: 'radio', class: 'ocs-chip', 'aria-checked': 'false', style: it[2] || null, onclick: () => { set(it[0]); sync(); touch(false); commit(); } }, it[1]);
      bs.push([it[0], b]); wrap.append(b);
    });
    const sync = () => bs.forEach(x => x[1].setAttribute('aria-checked', get() === x[0]));
    sync(); propSync.push(sync);
    return h('div', { class: 'ocs-row ocs-chiprow' }, h('span', { text: label }), wrap);
  }
  function buildProps() {
    if (!propsEl) { return; }
    propSync = []; propsEl.textContent = '';
    const el = ui.sel && find(ui.sel);
    if (!el) { propsEl.append(h('p', { class: 'ocs-note', text: 'Select something on the card to edit it. Drag to move, use the corners to resize, and the round handle to rotate.' })); return; }
    const head = h('div', { class: 'ocs-prophead' }, h('b', { text: el.type === 'text' ? 'Text' : el.type === 'icon' ? D.iconById(el.icon).name : el.type === 'qr' ? 'QR code' : 'Logo' }),
      h('span', {}, iconBtn('Duplicate', 'copy', () => dupEl(el.id)), iconBtn('Delete', 'trash', () => removeEl(el.id))));
    propsEl.append(head);
    if (el.type === 'text') {
      const ta = h('textarea', { rows: 2, class: 'ocs-in', 'aria-label': 'Text', oninput: () => {
        if (el.bind) { design.brand[el.bind] = ta.value.replace(/\s*\n\s*/g, ' '); refreshBound(design); syncBrand(); } else { el.text = ta.value; }
        touch(true, true); settle(); commitSoon(); queueThumbs();
      } });
      ta.value = el.text; propSync.push(() => { if (document.activeElement !== ta) { ta.value = el.text; } });
      propsEl.append(h('label', { class: 'ocs-field' }, h('span', { text: 'Text' }), ta),
        chips('Font', D.FONTS.map(f => [f.id, f.name, 'font-family:' + f.css + ';font-weight:' + f.w]), () => el.font, v => { el.font = v; R.loadFonts(design).then(() => { invalidate(false); syncBoxes(); }); }),
        slider('Size', 10, 320, 1, () => el.size, v => { el.size = v; if (el.bind) { el.base = v; } }),
        slider('Letter spacing', -0.05, 1.2, 0.01, () => el.ls || 0, v => { el.ls = v; }, ' em'),
        chips('Align', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], () => el.align, v => { el.align = v; }),
        h('label', { class: 'ocs-toggle' }, h('input', { type: 'checkbox', checked: !!el.up, onchange: e => { el.up = e.target.checked; touch(false); commit(); } }), h('span', { text: 'ALL CAPS' })));
    } else if (el.type === 'logo') {
      propsEl.append(slider('Detail threshold', 20, 235, 1, () => el.thr, v => { el.thr = v; }),
        h('label', { class: 'ocs-toggle' }, h('input', { type: 'checkbox', checked: !!el.inv, onchange: e => { el.inv = e.target.checked; touch(false); commit(); } }), h('span', { text: 'Invert (engrave the background)' })),
        slider('Size', 30, 940, 1, () => el.w, v => { el.w = v; }),
        h('p', { class: 'ocs-note', text: 'Your logo is converted to a single-colour mask, exactly as the laser will etch it. Raise the threshold to include lighter tones.' }));
    } else if (el.type === 'qr') {
      const li = h('input', { type: 'url', class: 'ocs-in', 'aria-label': 'QR code link', placeholder: 'https://', oninput: () => { el.text = li.value; delete el.bind; touch(true); settle(); commitSoon(); } });
      li.value = el.text; propSync.push(() => { if (document.activeElement !== li) { li.value = el.text; } });
      propsEl.append(h('label', { class: 'ocs-field' }, h('span', { text: 'Links to' }), li),
        slider('Size', 90, 460, 1, () => el.w, v => { el.w = v; }),
        h('label', { class: 'ocs-toggle' }, h('input', { type: 'checkbox', checked: el.inv !== false, onchange: e => { el.inv = e.target.checked; touch(false); commit(); } }), h('span', { text: 'Engrave the plate (code stays metal-dark)' })));
    } else {
      propsEl.append(slider('Size', 16, 940, 1, () => el.w, v => { el.w = v; }));
    }
    propsEl.append(slider('Rotation', -180, 180, 1, () => el.r || 0, v => { el.r = v; }, '°'),
      h('div', { class: 'ocs-row ocs-align' }, btn('Center horizontally', null, () => { el.x = D.W / 2; touch(false); commit(); }, 'ocs-btn--sm'), btn('Center vertically', null, () => { el.y = D.H / 2; touch(false); commit(); }, 'ocs-btn--sm')));
  }
  function syncProps() { propSync.forEach(f => f()); }

  function buildOrder() {
    const p = panes.order = h('section', { class: 'ocs-pane', id: 'ocs-p-order', role: 'tabpanel', 'aria-labelledby': 'ocs-t-order', hidden: true });
    api.orderSum = h('div', { class: 'ocs-sum' });
    api.tierEl = h('div', { class: 'ocs-tiers', role: 'radiogroup', 'aria-label': 'Quantity' });
    api.qtyIn = h('input', { type: 'number', min: 1, max: 1000, step: 1, class: 'ocs-in ocs-qty', 'aria-label': 'Custom quantity', oninput: () => { design.qty = clamp(parseInt(api.qtyIn.value, 10) || 1, 1, 1000); syncPrice(); commitSoon(); } });
    api.breakEl = h('dl', { class: 'ocs-break' });
    p.append(h('h3', { class: 'ocs-h', text: 'Your card' }), api.orderSum,
      h('h3', { class: 'ocs-h', text: 'Quantity' }), api.tierEl, h('label', { class: 'ocs-field ocs-field--inline' }, h('span', { text: 'Custom quantity' }), api.qtyIn),
      api.breakEl,
      h('p', { class: 'ocs-note', text: cfg.notice || 'Prices shown are an estimate. Your cart holds the base card; our team confirms finish and volume pricing before engraving begins.' }),
      h('div', { class: 'ocs-cta' }, btn('Add to cart', 'cart', () => later('cart'), 'ocs-btn--primary', { 'data-act': 'cart' }), btn('Request an order instead', 'mail', () => later('order'), 'ocs-btn--ghost')),
      h('h3', { class: 'ocs-h', text: 'Save and share' }),
      h('div', { class: 'ocs-grid2' }, btn('Copy share link', 'link', () => later('share'), null, { 'data-act': 'share' }), btn('Preview image', 'image', () => later('png'), null, { 'data-act': 'png' }),
        btn('Rotating video', 'video', () => later('video'), null, { 'data-act': 'video' }), btn('Production files', 'file', () => later('production'), null, { 'data-act': 'production' })));
  }

  function syncPrice() {
    const q = quote();
    if (api.priceEl) {
      api.priceEl.textContent = '';
      api.priceEl.append(
        h('div', { class: 'ocs-price-top' }, h('small', { text: 'Estimate' }), h('b', { text: money(q.each) }), h('span', { text: '/ card' })),
        h('div', { class: 'ocs-price-sub' }, q.qty + (q.qty === 1 ? ' card' : ' cards') + ' · ' + money(q.total) + (q.pct ? ' · save ' + q.pct + '%' : '')),
        h('div', { class: 'ocs-tiers ocs-tiers--mini', role: 'radiogroup', 'aria-label': 'Quantity' }, TIERS.map(t => h('button', { type: 'button', role: 'radio', 'aria-checked': q.qty >= t[0] && (TIERS.indexOf(t) === TIERS.length - 1 || q.qty < TIERS[TIERS.indexOf(t) + 1][0]), onclick: () => { design.qty = t[0]; commit(); syncPrice(); sfx('tick'); }, text: t[0] }))));
    }
    if (api.tierEl) {
      api.tierEl.textContent = '';
      TIERS.forEach((t, i) => {
        const on = q.qty >= t[0] && (i === TIERS.length - 1 || q.qty < TIERS[i + 1][0]);
        api.tierEl.append(h('button', { type: 'button', role: 'radio', 'aria-checked': on, class: 'ocs-tier', onclick: () => { design.qty = t[0]; commit(); syncPrice(); sfx('tick'); } }, h('b', { text: t[0] }), h('small', { text: t[1] ? 'save ' + t[1] + '%' : 'each' })));
      });
      if (document.activeElement !== api.qtyIn) { api.qtyIn.value = q.qty; }
      const row = (a, b, cls) => [h('dt', { text: a, class: cls }), h('dd', { text: b, class: cls })];
      api.breakEl.textContent = '';
      api.breakEl.append(...row('OPTIQ Signature card', money(q.base)), ...(q.finishUp ? row(D.finishById(design.finish).name + ' finish', '+' + money(q.finishUp)) : []), ...(q.inkUp ? row(D.inkById(design.ink).name + ' engraving', '+' + money(q.inkUp)) : []),
        ...(q.pct ? row('Volume discount (' + q.pct + '%)', '−' + money(q.unit - q.each)) : []), ...row('Per card', money(q.each), 'is-sub'), ...row('Estimated total · ' + q.qty + (q.qty === 1 ? ' card' : ' cards'), money(q.total), 'is-total'));
      const s = api.summary();
      api.orderSum.textContent = '';
      api.orderSum.append(h('b', { text: s.card }), h('span', { text: 'Front: ' + s.front }), h('span', { text: 'Back: ' + s.back }));
    }
    root.querySelectorAll('[data-up]').forEach(e => { const u = FIN[e.dataset.up] || 0; e.textContent = u ? '+' + money(u) : 'Included'; });
    root.querySelectorAll('[data-inkup]').forEach(e => { const u = INK[e.dataset.inkup] || 0; e.textContent = u ? '+' + money(u) : 'Included'; });
  }
  api.syncPrice = syncPrice;

  function syncHistory() {
    if (!api.undoBtn) { return; }
    api.undoBtn.disabled = hist.i <= 0; api.redoBtn.disabled = hist.i >= hist.s.length - 1;
  }
  function syncSound() {
    root.querySelectorAll('[data-sound]').forEach(b => {
      const label = ui.sound ? 'Sound on' : 'Sound off';
      b.setAttribute('aria-pressed', ui.sound); b.title = label;
      b.querySelector('.ocs-i').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON[ui.sound ? 'soundOn' : 'soundOff'] + '"/></svg>';
      if (b.classList.contains('ocs-btn')) { b.querySelector('span:last-child').textContent = label; } else { b.setAttribute('aria-label', label); }
    });
  }
  function syncEditor() { syncBoxes(); syncLayers(); buildProps(); }

  function syncBrand() { Object.keys(brandIn).forEach(k => { if (document.activeElement !== brandIn[k]) { brandIn[k].value = design.brand[k] || ''; } }); }

  /* Push the whole design back into every control. */
  function syncAll(render, fade) {
    const c = D.colorById(design.color);
    root.style.setProperty('--glow', c.glow);
    cardEl.style.setProperty('--edge0', c.stops[0]); cardEl.style.setProperty('--edge1', c.stops[1]); cardEl.style.setProperty('--edge2', c.stops[2]);
    cardEl.dataset.finish = design.finish;
    const fin = D.finishById(design.finish);
    cardEl.style.setProperty('--gl', fin.gl); cardEl.style.setProperty('--sw', fin.sw); cardEl.style.setProperty('--sh', fin.sh);
    if (!design.ink) { design.ink = 'silver'; }
    root.querySelectorAll('.ocs-ink').forEach(b => b.setAttribute('aria-checked', b.dataset.id === design.ink));
    syncBrand();
    root.querySelectorAll('.ocs-sw').forEach(b => b.setAttribute('aria-checked', b.dataset.id === design.color));
    root.querySelectorAll('.ocs-fin').forEach(b => b.setAttribute('aria-checked', b.dataset.id === design.finish));
    root.querySelectorAll('.ocs-tpl').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === design.tpl));
    if (api.colorName) { api.colorName.textContent = c.name; }
    syncPrice(); syncHistory(); syncEditor();
    if (render) { invalidate(false, fade); }
    ensureFonts(); queueThumbs();
  }
  api.syncAll = syncAll;
  api.setDesign = (d, quiet) => { design = d; refreshBound(design); ui.sel = null; if (!quiet) { commit(); } syncAll(true, true); };
  api.commit = commit;

  /* Fonts a design uses must be loaded before canvas text is measured or
     painted; re-fit bound text and repaint once they arrive. */
  let fontKey = '';
  function ensureFonts() {
    const used = {};
    ['front', 'back'].forEach(sd => design[sd].forEach(e => { if (e.type === 'text') { used[e.font] = 1; } }));
    const k = Object.keys(used).sort().join();
    if (k === fontKey) { return; }
    fontKey = k;
    R.loadFonts(design).then(() => { refreshBound(design); invalidate(false); syncBoxes(); queueThumbs(); });
  }
  function loadAllFonts() {
    if (!document.fonts || !document.fonts.load) { return; }
    Promise.all(D.FONTS.map(f => document.fonts.load(f.w + ' 32px ' + f.css, 'Aa').catch(() => {}))).then(() => { queueThumbs(); paintGallery(); });
  }

  /* ----------------------------------------------------------------- gallery */
  function buildGallery() {
    return h('section', { class: 'ocs-gal', 'aria-labelledby': 'ocs-gal-h' },
      h('div', { class: 'ocs-gal-head' }, h('h3', { id: 'ocs-gal-h', text: 'Start from a finished card' }), h('p', { text: 'Six example designs. Load one, then make every detail yours.' })),
      h('div', { class: 'ocs-gal-row' }, S.EXAMPLES.map((ex, i) => h('article', { class: 'ocs-ex', 'data-i': i },
        h('canvas', { width: 560, height: 353, 'aria-hidden': 'true' }),
        h('div', { class: 'ocs-ex-meta' }, h('b', { text: ex.name }), h('small', { text: D.colorById(ex.color).name + ' · ' + D.finishById(ex.finish).name })),
        btn('Use this design', 'plus', () => {
          design = exampleDesign(ex); ui.sel = null; commit(); syncAll(true, true); setSide('front', true); sfx('select');
          toast('Loaded ' + ex.name + ' - swap in your own name on the Templates tab');
          root.querySelector('.ocs-stage').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
        }, 'ocs-btn--sm')))));
  }

  /* --------------------------------------------------------------- keyboard */
  function keys(e) {
    const t = e.target, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range' && t.type !== 'checkbox';
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (typing) { return; }
    const el = ui.sel && find(ui.sel);
    if (!el) { return; }
    if (mod && k === 'd') { e.preventDefault(); dupEl(el.id); }
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeEl(el.id); }
    else if (k === 'escape') { select(null); }
    else if (k.slice(0, 5) === 'arrow') {
      e.preventDefault();
      const d = e.shiftKey ? 10 : 1;
      el.pin = undefined; el.x += k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0; el.y += k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0;
      el.x = clamp(el.x, 0, D.W); el.y = clamp(el.y, 0, D.H); touch(false); commitSoon();
    }
  }

  /* -------------------------------------------------------------------- boot */
  function boot() {
    if (root.dataset.ready) { return; }
    root.dataset.ready = '1';
    if (cfg.fontsUrl !== '' && !document.querySelector('link[data-ocs-fonts]')) {
      document.head.append(h('link', { rel: 'stylesheet', href: cfg.fontsUrl || D.GOOGLE_FONTS, 'data-ocs-fonts': '' }));
    }
    design = fresh();
    const stage = api.stageEl = buildStage();
    buildTemplates(); buildColors(); buildFinishes(); buildEngrave(); buildOrder();
    tabsEl = h('div', { class: 'ocs-tabs', role: 'tablist', 'aria-label': 'Card studio sections' }, TABS.map(t => h('button', { type: 'button', role: 'tab', id: 'ocs-t-' + t[0], 'data-tab': t[0], 'aria-controls': 'ocs-p-' + t[0], 'aria-selected': 'false', tabindex: -1, onclick: () => { setTab(t[0]); sfx('tick'); },
      onkeydown: e => {
        const i = TABS.findIndex(x => x[0] === ui.tab), j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
        if (j >= 0) { e.preventDefault(); setTab(TABS[(j + TABS.length) % TABS.length][0], true); }
      } }, h('span', { text: t[1] }))));
    const panel = h('div', { class: 'ocs-panel', 'data-lenis-prevent': '' }, tabsEl, h('div', { class: 'ocs-panes' }, Object.keys(panes).map(k => panes[k])));
    const app = h('div', { class: 'ocs-app' }, stage, panel);
    root.textContent = '';
    root.append(app, cfg.gallery === false ? '' : buildGallery());
    root.dataset.side = 'front'; root.dataset.mode = 'view';
    root.addEventListener('keydown', keys);
    try { ui.sound = g.localStorage.getItem('optiq-cardstudio-sound') === '1'; } catch (e) {}
    syncSound();

    /* shared link: #cs=<base64 design> */
    const m = /[#&]cs=([^&]+)/.exec(location.hash || '');
    if (m) {
      try {
        const d = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')))));
        if (d && d.front && d.back && D.colorById(d.color)) { design = d; design.qty = clamp(+d.qty || 1, 1, 1000); design.ink = d.ink || 'silver'; refreshBound(design); setTimeout(() => { root.scrollIntoView({ behavior: 'auto', block: 'start' }); toast('Loaded a shared design'); }, 400); }
      } catch (e) { /* ignore a damaged link */ }
    }
    root.querySelectorAll('[data-side-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sideBtn === 'front'));
    commit(); setTab('templates'); syncAll(false);

    /* only animate and repaint while on screen */
    new IntersectionObserver(es => { es.forEach(en => { st.vis = en.isIntersecting; if (st.vis) { startLoop(); } else { stopLoop(); } }); }, { rootMargin: '120px' }).observe(stage);
    new ResizeObserver(() => { const w = faceWidth(); if (w !== renderW) { invalidate(false); } }).observe(faces.front.node);
    ensureFonts(); loadAllFonts();
    flush(); paintGallery();
    lateIdle(() => { loadExtras().catch(() => {}); });
    g.OptiqCardStudioReady = true;
    root.dispatchEvent(new CustomEvent('optiq:cardstudio:ready'));
  }

  /* start when the studio is near the screen so it never delays the page */
  if ('IntersectionObserver' in g) {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); boot(); } }, { rootMargin: '900px' });
    io.observe(root);
  } else { boot(); }
  root.addEventListener('optiq:cardstudio:boot', boot);
  api.boot = boot;
})(window);
