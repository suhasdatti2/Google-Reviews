/* OPTIQ Card Studio - extras, loaded on demand after the studio is ready.

     engrave()     laser-line animation that burns the design in
     tap()         a phone taps the card and the review page opens
     png()         product-shot image of both sides
     video()       short rotating video of the card (MediaRecorder)
     production()  zip: engraving SVG + PNG per side, design spec, README
     share()       copy a link that reopens this exact design
     cart()        add to the Shopify cart with the full design as properties
     order()       "request an order" dialog (Shopify contact form)

   Everything reads the live design through window.OptiqCardStudio.core. */
(function (g) {
  'use strict';

  const S = g.OptiqCardStudio, C = S && S.core, D = g.OptiqCardStudioData, R = g.OptiqCardRender;
  if (!C) { return; }
  const { h, cfg, ui, faces, toast, sfx, money, busy } = C;
  const X = S.extras = {};

  /* ---------------------------------------------------------------- helpers */
  const mk = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(hh); return c; };
  const rrect = (x, px, py, w, hh, r) => {
    x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + hh, r); x.arcTo(px + w, py + hh, px, py + hh, r);
    x.arcTo(px, py + hh, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath();
  };
  const slug = s => String(s || 'card').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'card';
  const toBlob = (cv, type) => new Promise(ok => cv.toBlob(ok, type || 'image/png'));
  const sleep = ms => new Promise(ok => setTimeout(ok, ms));
  function save(blob, name) {
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  /* one side of the card as a flat image (metal + engraving) */
  function faceImage(d, side, w) {
    const f = C.paintFor(d, side, w), c = mk(f.base.width, f.base.height), x = c.getContext('2d');
    x.drawImage(f.base, 0, 0); x.drawImage(f.etch, 0, 0);
    return c;
  }
  const withFonts = d => R.loadFonts(d);

  /* ------------------------------------------------------- laser engraving */
  X.engrave = function () {
    const d = C.design(), side = ui.side, f = faces[side];
    if (f.node.classList.contains('is-engraving')) { return Promise.resolve(); }
    const quick = g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches, T = quick ? 500 : 3800;
    const cv = f.laser.querySelector('canvas'), x = cv.getContext('2d');
    cv.width = 800; cv.height = Math.round(800 * D.H / D.W);
    const mw = 400, mh = Math.round(400 * D.H / D.W), md = R.mask(d, side, mw, mh, true).getContext('2d').getImageData(0, 0, mw, mh).data;
    const sparks = [];
    C.flatten(true); busy('engrave', true, 'Engraving…');
    f.node.style.setProperty('--eng', 0); f.node.classList.add('is-engraving');
    sfx('laser');
    return new Promise(done => {
      const t0 = performance.now();
      (function tick(now) {
        const k = Math.min(1, (now - t0) / T), col = Math.min(mw - 1, Math.floor(k * mw));
        f.node.style.setProperty('--eng', (k * 100).toFixed(2));
        /* the beam is a galvo mirror: a hot spot scans up and down the line */
        const gy = (Math.sin(now / 31) * 0.5 + 0.5) * (mh - 1), bx = k * cv.width, by = gy / mh * cv.height;
        for (let i = 0; i < 7 && !quick; i++) {
          const y = Math.floor(((Math.sin(now / 41 + i * 1.9) + 1) / 2) * (mh - 1));
          if (md[(y * mw + col) * 4 + 3] > 40) { sparks.push({ x: bx, y: y / mh * cv.height, vx: (Math.random() - 0.25) * 4, vy: (Math.random() - 0.7) * 4, life: 1 }); }
        }
        x.clearRect(0, 0, cv.width, cv.height);
        if (k < 1) {
          const gr = x.createRadialGradient(bx, by, 0, bx, by, 30);
          gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(160,210,255,.85)'); gr.addColorStop(1, 'rgba(80,150,255,0)');
          x.fillStyle = gr; x.fillRect(bx - 30, by - 30, 60, 60);
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.16; p.life -= 0.04;
          if (p.life <= 0) { sparks.splice(i, 1); continue; }
          x.fillStyle = 'rgba(255,' + Math.round(150 + p.life * 100) + ',80,' + p.life.toFixed(2) + ')';
          x.beginPath(); x.arc(p.x, p.y, 1 + p.life * 2, 0, 6.283); x.fill();
        }
        if (k < 1 || sparks.length) { requestAnimationFrame(tick); return; }
        f.node.classList.remove('is-engraving'); f.node.style.removeProperty('--eng'); x.clearRect(0, 0, cv.width, cv.height);
        C.flatten(false); busy('engrave', false); sfx('done'); toast('Engraved. This is exactly what the laser will cut.');
        done();
      })(t0);
    });
  };

  /* ------------------------------------------------------- phone tap preview */
  X.tap = function () {
    const stage = C.stageEl, d = C.design();
    if (stage.querySelector('.ocs-over')) { return; }
    let host = 'g.page';
    try { host = new URL(d.brand.url).hostname.replace(/^www\./, '') || host; } catch (e) { /* keep the default */ }
    const name = (d.brand.name || 'Your Business').trim();
    const cv = h('canvas', { width: 900, height: 568 });
    withFonts(d).then(() => { cv.getContext('2d').drawImage(faceImage(d, 'front', 900), 0, 0); });
    const now = new Date(), time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''),
      date = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const stars = [1, 2, 3, 4, 5].map(() => h('i', { text: '★' })), post = h('div', { class: 'ocs-post', text: 'Post' });
    const tap = h('div', { class: 'ocs-tap' },
      h('div', { class: 'ocs-tap-card' }, cv, h('i')),
      h('div', { class: 'ocs-ripple' }), h('div', { class: 'ocs-ripple r2' }), h('div', { class: 'ocs-ripple r3' }),
      h('div', { class: 'ocs-phone' }, h('div', { class: 'ocs-screen' },
        h('div', { class: 'ocs-lock' }, h('small', { text: date }), h('b', { text: time })),
        h('div', { class: 'ocs-ios' }, h('em', { html: '<svg viewBox="0 0 24 24"><path d="M8.5 8.2a5 5 0 0 1 0 7.6M12 5.4a9 9 0 0 1 0 13.2M15.5 2.8a13 13 0 0 1 0 18.4"/></svg>' }),
          h('div', {}, h('b', { text: 'Website NFC Tag' }), h('span', { text: 'Open “' + host + '” in Safari' }))),
        h('div', { class: 'ocs-page' }, h('small', { text: host }), h('h4', { text: name }), h('p', { text: 'Rate and review' }), h('div', { class: 'ocs-stars' }, stars),
          h('div', { class: 'ocs-page-in', text: 'Share details of your own experience at this place' }), post))),
      h('p', { class: 'ocs-tap-cap', text: 'Hold any iPhone or Android phone to the card. Your review page opens instantly, with no app to install.' }));
    const timers = [];
    const replay = h('button', { type: 'button', class: 'ocs-btn ocs-btn--sm ocs-over-r', onclick: () => play() }, 'Replay');
    const close = h('button', { type: 'button', class: 'ocs-ib ocs-over-x', 'aria-label': 'Close preview', onclick: () => end() }, C.ico('close'));
    const over = h('div', { class: 'ocs-over', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tap preview' }, close, tap, replay);
    const esc = e => { if (e.key === 'Escape') { end(); } };
    function end() { timers.forEach(clearTimeout); over.remove(); document.removeEventListener('keydown', esc); }
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function play() {
      timers.forEach(clearTimeout); timers.length = 0;
      tap.classList.remove('is-play'); stars.forEach(s => s.classList.remove('on')); post.classList.remove('on');
      void tap.offsetWidth; tap.classList.add('is-play');
      at(1550, () => sfx('ping'));
      stars.forEach((s, i) => at(5500 + i * 170, () => s.classList.add('on')));
      at(6500, () => { post.classList.add('on'); sfx('done'); });
    }
    stage.append(over); document.addEventListener('keydown', esc);
    close.focus(); play();
    return Promise.resolve();
  };

  /* ------------------------------------------------- product shot + video */
  function backdrop(W, H, d) {
    const c = mk(W, H), x = c.getContext('2d'), col = D.colorById(d.color);
    x.fillStyle = '#08090b'; x.fillRect(0, 0, W, H);
    const gl = x.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, W * 0.55);
    gl.addColorStop(0, col.glow + '44'); gl.addColorStop(1, col.glow + '00');
    x.fillStyle = gl; x.fillRect(0, 0, W, H);
    const vg = x.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
    return c;
  }
  function shot(x, img, px, py, w) {
    const hh = w * D.H / D.W;
    x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = w * 0.07; x.shadowOffsetY = w * 0.045;
    x.drawImage(img, px, py, w, hh); x.restore();
    x.save(); rrect(x, px, py, w, hh, w * D.RADIUS); x.clip();
    const sh = x.createLinearGradient(px, py, px + w * 0.8, py + hh);
    sh.addColorStop(0, 'rgba(255,255,255,.22)'); sh.addColorStop(0.35, 'rgba(255,255,255,.04)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = sh; x.fillRect(px, py, w, hh); x.restore();
  }
  X.png = function () {
    const d = C.design(); busy('png', true, 'Rendering…');
    return withFonts(d).then(() => {
      const W = 2560, H = 1440, c = backdrop(W, H, d), x = c.getContext('2d'), cw = 1060, y = 300;
      shot(x, faceImage(d, 'front', 1600), 140, y, cw); shot(x, faceImage(d, 'back', 1600), W - 140 - cw, y, cw);
      x.fillStyle = '#fff'; x.font = '600 76px Inter, Arial, sans-serif'; x.textBaseline = 'alphabetic';
      x.fillText(d.brand.name || 'Your Business', 140, 190);
      x.fillStyle = '#9399a3'; x.font = '500 34px Inter, Arial, sans-serif';
      const s = C.summary(d); x.fillText(s.card.replace(/ - /g, '  ·  '), 140, 250);
      x.font = '600 28px Inter, Arial, sans-serif'; x.fillText('FRONT', 140, y + cw * D.H / D.W + 90); x.fillText('BACK', W - 140 - cw, y + cw * D.H / D.W + 90);
      x.textAlign = 'right'; x.fillText('OPTIQ SIGNATURE  ·  ANODIZED ALUMINIUM', W - 140, 190); x.textAlign = 'left';
      return toBlob(c);
    }).then(b => { save(b, 'optiq-card-' + slug(d.brand.name) + '.png'); toast('Preview image saved'); sfx('done'); })
      .finally(() => busy('png', false));
  };

  /* pseudo-3D turn: the card is cut into vertical strips and each strip is
     scaled by its depth, which is exactly a perspective rotation about Y */
  function turn(x, W, H, front, back, ang, bg, glow) {
    const cw = 760, ch = cw * D.H / D.W, fl = 1700, a = ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), isFront = c >= 0, src = isFront ? front : back, N = 380;
    const card = turn.c || (turn.c = mk(W, H)), cx = card.getContext('2d');
    cx.clearRect(0, 0, W, H);
    let minX = W, maxX = 0;
    for (let i = 0; i < N; i++) {
      const xl0 = (i / N - 0.5) * cw, xl1 = ((i + 1) / N - 0.5) * cw, z0 = -xl0 * s, z1 = -xl1 * s, p0 = fl / (fl - z0), p1 = fl / (fl - z1);
      const sx0 = W / 2 + xl0 * c * p0, sx1 = W / 2 + xl1 * c * p1, hh = ch * (p0 + p1) / 2, u = isFront ? i / N : 1 - (i + 1) / N;
      const l = Math.min(sx0, sx1);
      minX = Math.min(minX, l); maxX = Math.max(maxX, l + Math.abs(sx1 - sx0));
      cx.drawImage(src, u * src.width, 0, src.width / N + 0.6, src.height, l - 0.4, (H - hh) / 2, Math.abs(sx1 - sx0) + 0.8, hh);
    }
    cx.globalCompositeOperation = 'source-atop';
    cx.fillStyle = 'rgba(0,0,0,' + ((1 - Math.abs(c)) * 0.55).toFixed(3) + ')'; cx.fillRect(0, 0, W, H);
    const pos = minX + (maxX - minX) * (0.5 + 0.55 * Math.sin(a * 1.0 + 0.6)), band = cx.createLinearGradient(pos - 160, 0, pos + 160, 0);
    band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,.32)'); band.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = band; cx.fillRect(minX, 0, maxX - minX, H);
    cx.globalCompositeOperation = 'source-over';
    x.drawImage(bg, 0, 0);
    x.save(); x.shadowColor = 'rgba(0,0,0,.65)'; x.shadowBlur = 70; x.shadowOffsetY = 50; x.drawImage(card, 0, 0); x.restore();
  }
  X.video = function () {
    const d = C.design();
    if (!g.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast('Video export is not supported in this browser. Try the preview image instead.'); return Promise.resolve(); }
    const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => g.MediaRecorder.isTypeSupported(t));
    if (!mime) { toast('Video export is not supported in this browser.'); return Promise.resolve(); }
    busy('video', true, 'Recording…');
    return withFonts(d).then(() => {
      const W = 1280, H = 720, front = faceImage(d, 'front', 1200), back = faceImage(d, 'back', 1200), bg = backdrop(W, H, d);
      const cv = mk(W, H), x = cv.getContext('2d'), rec = new g.MediaRecorder(cv.captureStream(30), { mimeType: mime, videoBitsPerSecond: 6e6 }), chunks = [], T = 6000;
      rec.ondataavailable = e => { if (e.data && e.data.size) { chunks.push(e.data); } };
      return new Promise(ok => {
        rec.onstop = ok; rec.start();
        const t0 = performance.now();
        const iv = setInterval(() => {
          const k = Math.min(1, (performance.now() - t0) / T);
          turn(x, W, H, front, back, 360 * (0.5 - 0.5 * Math.cos(Math.PI * k)), bg);
          if (k >= 1) { clearInterval(iv); setTimeout(() => rec.stop(), 120); }
        }, 1000 / 30);
      }).then(() => new Blob(chunks, { type: mime.split(';')[0] }));
    }).then(b => { save(b, 'optiq-card-' + slug(d.brand.name) + (/mp4/.test(b.type) ? '.mp4' : '.webm')); toast('Rotating video saved'); sfx('done'); })
      .finally(() => busy('video', false));
  };

  /* ------------------------------------------------------------ spec + zip */
  function spec(d) {
    const strip = el => { const o = Object.assign({}, el); delete o.base; delete o.pin; return o; };
    return {
      schema: 'optiq-card-studio/1', created: new Date().toISOString(), product: 'OPTIQ Signature', material: 'Anodized aluminium',
      card_mm: D.MM, corner_radius_mm: 3.18, units: 'Element x, y (centre), w, size are card units: 1000 units = 85.6 mm, 630.5 units = 53.98 mm. r is degrees. ls is em.',
      color: { id: d.color, name: D.colorById(d.color).name }, finish: { id: d.finish, name: D.finishById(d.finish).name }, engraving_metal: { id: d.ink || 'silver', name: D.inkById(d.ink).name }, quantity: d.qty, brand: d.brand,
      front: d.front.map(strip), back: d.back.map(strip), back_fixed_mark: 'OPTIQ SIGNATURE, centred near the bottom edge (added automatically)', quote: C.quote(d)
    };
  }
  const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) { c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; } t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) { c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); } return (c ^ -1) >>> 0; };
  /* a store-only zip writer: no dependency, plenty for a handful of files */
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cd = [];
    let off = 0;
    const d16 = n => new Uint8Array([n & 255, (n >>> 8) & 255]), d32 = n => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
    const cat = a => { const o = new Uint8Array(a.reduce((s, p) => s + p.length, 0)); let i = 0; a.forEach(p => { o.set(p, i); i += p.length; }); return o; };
    const dt = new Date(), time = (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1), date = ((dt.getFullYear() - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate();
    files.forEach(f => {
      const name = enc.encode(f.name), data = f.data, crc = crc32(data);
      const lh = cat([d32(0x04034b50), d16(20), d16(0x0800), d16(0), d16(time), d16(date), d32(crc), d32(data.length), d32(data.length), d16(name.length), d16(0), name]);
      parts.push(lh, data);
      cd.push(cat([d32(0x02014b50), d16(20), d16(20), d16(0x0800), d16(0), d16(time), d16(date), d32(crc), d32(data.length), d32(data.length), d16(name.length), d16(0), d16(0), d16(0), d16(0), d32(0), d32(off), name]));
      off += lh.length + data.length;
    });
    const cdAll = cat(cd);
    return new Blob([...parts, cdAll, cat([d32(0x06054b50), d16(0), d16(0), d16(files.length), d16(files.length), d32(cdAll.length), d32(off), d16(0)])], { type: 'application/zip' });
  }
  /* black-on-white engraving layer at 600 dpi, ready for the laser software */
  function flat(d, side) {
    const w = 2022, hh = Math.round(w * D.H / D.W), c = mk(w, hh), x = c.getContext('2d'), t = mk(w, hh), tx = t.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, hh);
    tx.drawImage(R.mask(d, side, w, hh), 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#000'; tx.fillRect(0, 0, w, hh);
    x.drawImage(t, 0, 0);
    return c;
  }
  X.production = function () {
    const d = C.design(), enc = new TextEncoder(); busy('production', true, 'Preparing…');
    return withFonts(d).then(async () => {
      const files = [], sp = spec(d), logos = [];
      ['front', 'back'].forEach(s => d[s].forEach(el => { if (el.type === 'logo' && R.logos[el.logoId] && !logos.some(l => l.id === el.logoId)) { logos.push({ id: el.logoId }); } }));
      files.push({ name: 'design-spec.json', data: enc.encode(JSON.stringify(Object.assign(sp, { logo_files: logos.map(l => 'logo-' + l.id + '.png') }), null, 2)) });
      for (const s of ['front', 'back']) {
        files.push({ name: s + '-engraving.svg', data: enc.encode(R.svg(d, s)) });
        files.push({ name: s + '-engraving-600dpi.png', data: new Uint8Array(await (await toBlob(flat(d, s))).arrayBuffer()) });
        files.push({ name: s + '-preview.png', data: new Uint8Array(await (await toBlob(faceImage(d, s, 1000))).arrayBuffer()) });
      }
      for (const l of logos) { const b = await (await fetch(R.logoData(l.id))).blob(); files.push({ name: 'logo-' + l.id + '.png', data: new Uint8Array(await b.arrayBuffer()) }); }
      files.push({ name: 'README.txt', data: enc.encode([
        'OPTIQ Signature - production files', '', 'Card: ' + C.summary(d).card, 'Quantity: ' + d.qty, 'Business: ' + d.brand.name, 'Review link: ' + d.brand.url, '',
        'front-engraving.svg / back-engraving.svg   Vector engraving layer. Black = laser engrave. The red #cut-outline is the card edge, for reference only.',
        '*-engraving-600dpi.png                     The same layer as black-on-white raster, 85.6 x 53.98 mm at 600 dpi.',
        '*-preview.png                              How the finished card should look (for sign-off).',
        'design-spec.json                           Every element with exact coordinates, fonts and sizes, plus the quoted price.', '',
        'Text is live text set in Inter, Playfair Display, Great Vibes, JetBrains Mono and Bebas Neue (Google Fonts). Outline text before cutting.',
        'The OPTIQ SIGNATURE mark on the back is added automatically and is already in the back files.'].join('\n')) });
      return zip(files);
    }).then(b => { save(b, 'optiq-production-' + slug(d.brand.name) + '.zip'); toast('Production files saved'); sfx('done'); })
      .finally(() => busy('production', false));
  };

  /* ------------------------------------------------------------ share link */
  function shareUrl(d) {
    const copy = JSON.parse(JSON.stringify({ color: d.color, finish: d.finish, ink: d.ink, brand: d.brand, qty: d.qty, tpl: d.tpl, front: d.front, back: d.back }));
    let logos = 0;
    ['front', 'back'].forEach(s => { copy[s] = copy[s].filter(e => { if (e.type === 'logo') { logos++; return false; } return true; }); });
    const b = btoa(unescape(encodeURIComponent(JSON.stringify(copy)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return { url: location.origin + location.pathname + '#cs=' + b, logos };
  }
  X.share = function () {
    const r = shareUrl(C.design()), done = () => { toast(r.logos ? 'Link copied. Uploaded logos stay on this device, so re-add yours.' : 'Link copied. Anyone can open this exact design.', 3600); sfx('done'); };
    history.replaceState(null, '', r.url.slice(location.origin.length));
    if (navigator.clipboard && navigator.clipboard.writeText) { return navigator.clipboard.writeText(r.url).then(done).catch(() => legacy()); }
    return legacy();
    function legacy() {
      const t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = r.url; document.body.append(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Copy this link from the address bar'); }
      t.remove();
    }
  };

  /* -------------------------------------------------------------- the cart */
  function logoProps(d, out) {
    let n = 0;
    ['front', 'back'].forEach(s => d[s].forEach(el => {
      if (el.type !== 'logo') { return; }
      const m = R.logoMask(el);
      if (!m) { return; }
      const k = Math.min(1, 360 / Math.max(m.width, m.height)), c = mk(m.width * k, m.height * k), x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(m, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/png');
      n++; out[url.length < 20000 ? '_logo_' + n + '_png' : '_logo_' + n + '_note'] = url.length < 20000 ? url : 'Logo too large to attach - customer will send the file by email';
    }));
  }
  X.cart = function () {
    const d = C.design(), q = C.quote(d), s = C.summary(d);
    if (!String(d.brand.name || '').trim()) { toast('Add your business name first'); C.setTab('templates'); return Promise.resolve(); }
    if (!cfg.variantId) { toast('The cart is not connected yet. Use “Request an order” instead.'); return X.order(); }
    const full = {
      'Card': s.card, 'Business': d.brand.name, 'Front engraving': s.front, 'Back engraving': s.back, 'Review link': d.brand.url,
      'Estimate': q.qty + ' × ' + money(q.each) + ' = ' + money(q.total) + (q.pct ? ' (' + q.pct + '% volume discount)' : ''),
      '_design': JSON.stringify(spec(d)), '_design_link': shareUrl(d).url, '_quote': JSON.stringify(q)
    };
    logoProps(d, full);
    const slim = { 'Card': s.card, 'Business': d.brand.name, 'Front engraving': s.front, 'Back engraving': s.back, 'Review link': d.brand.url, '_design_link': shareUrl(d).url };
    const add = props => {
      const items = [{ id: +cfg.variantId, quantity: d.qty, properties: props }];
      if (g.optiqAddToCart) { return g.optiqAddToCart(items); }
      return fetch(((g.Shopify && g.Shopify.routes && g.Shopify.routes.root) || '/') + 'cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ items }) })
        .then(r => r.json().then(j => { if (!r.ok) { throw new Error(j.description || j.message || 'Cart error'); } return j; }));
    };
    busy('cart', true, 'Adding…');
    return add(full).catch(() => add(slim)).then(() => { toast('Added to your cart. We will confirm artwork before engraving.', 3600); sfx('done'); })
      .catch(e => { toast((e && e.message) || 'Could not add to the cart', 4200); })
      .finally(() => busy('cart', false));
  };

  /* ------------------------------------------------------ request an order */
  X.order = function () {
    const tpl = document.getElementById('ocs-order-tpl');
    if (!tpl) { toast('Order requests are not available here'); return Promise.resolve(); }
    const d = C.design(), q = C.quote(d), s = C.summary(d), host = C.stageEl.closest('.ocs-sec');
    const old = host.querySelector('dialog.ocs-dlg'); if (old) { old.remove(); }
    const dlg = h('dialog', { class: 'ocs-dlg', 'aria-label': 'Request an order' });
    dlg.append(tpl.content.cloneNode(true));
    const sum = dlg.querySelector('[data-ocs-sum]'), url = dlg.querySelector('[data-ocs-url]'), body = dlg.querySelector('[data-ocs-body]'), form = dlg.querySelector('form');
    if (sum) { sum.append(h('b', { text: s.card }), h('span', { text: 'Front: ' + s.front }), h('span', { text: 'Back: ' + s.back }), h('span', { text: q.qty + ' × ' + money(q.each) + ' = ' + money(q.total) + ' (estimate)' })); }
    if (url) { url.value = d.brand.url; }
    dlg.querySelectorAll('[data-ocs-close]').forEach(b => b.addEventListener('click', () => dlg.close()));
    dlg.addEventListener('close', () => dlg.remove());
    form.addEventListener('submit', () => {
      const f = C.design(), r = spec(f);
      body.value = ['New OPTIQ card order request', '', 'Card: ' + s.card, 'Quantity: ' + q.qty + ' (' + money(q.each) + ' each, estimated total ' + money(q.total) + ')', 'Business: ' + f.brand.name,
        'Tagline: ' + f.brand.tagline, 'Review link: ' + (url ? url.value : f.brand.url), 'Front: ' + s.front, 'Back: ' + s.back, '', 'Design link: ' + shareUrl(f).url, '', 'Design spec:', JSON.stringify(r)].join('\n');
    });
    host.append(dlg); dlg.showModal(); sfx('tick');
    const first = dlg.querySelector('input:not([type=hidden])'); if (first) { first.focus(); }
    return Promise.resolve();
  };

  /* a successful contact post returns to the page: acknowledge it */
  const tpl0 = document.getElementById('ocs-order-tpl');
  if (tpl0) {
    const sent = tpl0.content.querySelector('[data-ocs-posted]'), bad = tpl0.content.querySelector('[data-ocs-error]');
    if (sent || bad) {
      setTimeout(() => {
        C.stageEl.scrollIntoView({ block: 'center' });
        toast(sent ? 'Request sent. We will reply within one business day.' : 'We could not send that. Please check your details and try again.', 5200);
        if (sent) { sfx('done'); }
      }, 800);
    }
  }
})(window);
