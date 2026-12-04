/* OPTIQ Card Studio - canvas renderer.

   A card face is two stacked canvases:
     base  the anodized metal: colour gradient, finish texture, painted
           reflections, machined edge
     etch  the laser engraving: bare aluminium revealed under the anodize,
           with a cut-wall bevel, a lit lip and a soft occlusion halo

   Everything is drawn from a design object:
     { color, finish, brand, front: [element], back: [element] }
   and the same element drawing code produces the engraving mask used for the
   etch, the editor's hit boxes and the SVG production file.

   Public API (window.OptiqCardRender):
     render(design, side, face, opts)  paint base + etch into face.base/etch
     measure(el)                       { w, h } of an element in card units
     mask(design, side, w, h)          white-on-transparent engraving mask
     svg(design, side)                 production SVG of the engraving layer
     addLogo(file)                     Promise -> logo id (one-colour mask)
     loadFonts(design)                 Promise for the fonts a design uses */
(function (g) {
  'use strict';

  var D = g.OptiqCardStudioData;
  var R = g.OptiqCardRender = { logos: {} };
  var tex = {};

  /* The OPTIQ Signature mark: fixed on the back of every card. */
  var MARK = [
    { type: 'icon', icon: 'optiq', w: 168, x: 500, y: 550, r: 0 },
    { type: 'text', text: 'SIGNATURE', font: 'modern', size: 9, ls: 0.8, x: 500, y: 592, r: 0, align: 'center' }
  ];

  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  function prng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------- surface textures (generated once, deterministic) ---------- */

  /* Separable box blur of a Float32 field with running sums. Wraps at the edges. */
  function blurField(src, W, H, rx, ry) {
    var tmp = new Float32Array(W * H), out = new Float32Array(W * H), px, py, k, acc;
    for (py = 0; py < H; py++) {
      acc = 0;
      for (k = -rx; k <= rx; k++) { acc += src[py * W + ((k + W) % W)]; }
      for (px = 0; px < W; px++) {
        tmp[py * W + px] = acc / (2 * rx + 1);
        acc += src[py * W + ((px + rx + 1) % W)] - src[py * W + ((px - rx + W) % W)];
      }
    }
    for (px = 0; px < W; px++) {
      acc = 0;
      for (k = -ry; k <= ry; k++) { acc += tmp[((k + H) % H) * W + px]; }
      for (py = 0; py < H; py++) {
        out[py * W + px] = acc / (2 * ry + 1);
        acc += tmp[((py + ry + 1) % H) * W + px] - tmp[((py - ry + H) % H) * W + px];
      }
    }
    return out;
  }

  function texture(kind) {
    if (tex[kind]) { return tex[kind]; }
    var W = 1024, H = 646, c = mk(W, H), x = c.getContext('2d');
    var img = x.createImageData(W, H), d = img.data;
    var rnd = prng(kind === 'brush' ? 7 : kind === 'bead' ? 11 : kind === 'fine' ? 5 : 3);
    var px, py, i, v;
    function clamp(n) { return n < 0 ? 0 : n > 255 ? 255 : n; }
    if (kind === 'fine') {
      /* Fine micro-grain, like the brushed gold card: band-passed noise turned
         into thin contour lines. Reads as a surface, not as streaks or blobs. */
      var N = new Float32Array(W * H), E = new Float32Array(W * H), j, s2 = 0;
      for (j = 0; j < N.length; j++) { N[j] = rnd() - 0.5; }
      var fa = blurField(N, W, H, 1, 1), fb = blurField(N, W, H, 3, 2);
      for (j = 0; j < E.length; j++) { E[j] = fa[j] - fb[j]; s2 += E[j] * E[j]; }
      var sd = Math.sqrt(s2 / E.length) || 1;
      for (j = 0; j < E.length; j++) {
        v = clamp(128 + (Math.exp(-3 * (E[j] / sd) * (E[j] / sd)) - 0.38) * 170 + (rnd() - 0.5) * 14);
        d[j * 4] = d[j * 4 + 1] = d[j * 4 + 2] = v; d[j * 4 + 3] = 255;
      }
    } else if (kind === 'brush') {
      var slow = 0;
      for (py = 0; py < H; py++) {
        slow = slow * 0.9 + (rnd() - 0.5) * 16;
        var bias = (rnd() - 0.5) * 46 + slow, run = 0;
        for (px = 0; px < W; px++) {
          run = run * 0.94 + (rnd() - 0.5) * 9;
          v = clamp(128 + bias + run * 5 + (rnd() - 0.5) * 14);
          i = (py * W + px) * 4;
          d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
        }
      }
    } else {
      for (i = 0; i < W * H; i++) {
        if (kind === 'bead') {
          v = 128 + (rnd() + rnd() + rnd() - 1.5) * 92;
          if (rnd() > 0.993) { v = 238; }
        } else {
          v = 128 + (rnd() - 0.5) * 64;
        }
        v = clamp(v);
        d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    tex[kind] = c;
    return c;
  }

  /* ---------- base metal ---------- */
  R.paintBase = function (ctx, w, h, colorId, finishId) {
    var col = D.colorById(colorId), s = col.stops, fin = D.finishById(finishId), r = w * D.RADIUS;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    roundRect(ctx, 0, 0, w, h, r);
    ctx.clip();

    /* light falls off from the top-left corner, as on the photographed cards */
    var body = ctx.createRadialGradient(w * 0.10, -h * 0.02, 0, w * 0.10, -h * 0.02, w * 1.12);
    body.addColorStop(0, s[0]); body.addColorStop(0.52, s[1]); body.addColorStop(1, s[2]);
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, w, h);

    /* surface texture */
    if (fin.tex) {
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = fin.ta;
      ctx.drawImage(texture(fin.tex), 0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    /* broad highlight and falloff, so the face is never flat */
    ctx.globalCompositeOperation = 'screen';
    var hi = ctx.createRadialGradient(w * 0.24, h * 0.14, 0, w * 0.24, h * 0.14, w * 0.78);
    hi.addColorStop(0, 'rgba(255,255,255,' + fin.hi + ')');
    hi.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hi; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    var lo = ctx.createRadialGradient(w * 0.86, h * 0.98, 0, w * 0.86, h * 0.98, w * 0.7);
    lo.addColorStop(0, 'rgba(0,0,0,' + fin.lo + ')'); lo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lo; ctx.fillRect(0, 0, w, h);

    /* mirror polish: a painted studio reflection with a soft horizon */
    if (fin.env) {
      ctx.globalCompositeOperation = 'source-over';
      var env = ctx.createLinearGradient(0, 0, 0, h);
      env.addColorStop(0, 'rgba(255,255,255,0.36)');
      env.addColorStop(0.42, 'rgba(255,255,255,0.06)');
      env.addColorStop(0.5, 'rgba(0,0,0,0.24)');
      env.addColorStop(1, 'rgba(0,0,0,0.04)');
      ctx.fillStyle = env; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'soft-light';
      var box = ctx.createLinearGradient(0, 0, w, h * 0.3);
      box.addColorStop(0.16, 'rgba(255,255,255,0)'); box.addColorStop(0.24, 'rgba(255,255,255,0.7)');
      box.addColorStop(0.31, 'rgba(255,255,255,0)'); box.addColorStop(0.62, 'rgba(255,255,255,0)');
      box.addColorStop(0.68, 'rgba(255,255,255,0.45)'); box.addColorStop(0.74, 'rgba(255,255,255,0)');
      ctx.fillStyle = box; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    /* machined edge: lit upper-left chamfer, shaded lower-right */
    var lw = Math.max(2, w * 0.0036);
    ctx.save();
    roundRect(ctx, lw / 2, lw / 2, w - lw, h - lw, r - lw / 2);
    var edge = ctx.createLinearGradient(0, 0, w, h);
    edge.addColorStop(0, 'rgba(255,255,255,0.62)'); edge.addColorStop(0.34, 'rgba(255,255,255,0.12)');
    edge.addColorStop(0.66, 'rgba(255,255,255,0.04)'); edge.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.lineWidth = lw; ctx.strokeStyle = edge; ctx.stroke();
    roundRect(ctx, lw * 2.2, lw * 2.2, w - lw * 4.4, h - lw * 4.4, r - lw * 2.2);
    ctx.lineWidth = Math.max(1, lw * 0.5);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.stroke();
    ctx.restore();

    /* polished rim (gold, rose, bronze): a bright band with a fine groove inside it */
    if (col.rim) {
      var rw = Math.max(3, w * 0.0105);
      ctx.save();
      roundRect(ctx, rw / 2, rw / 2, w - rw, h - rw, r - rw / 2);
      var rg = ctx.createLinearGradient(0, 0, w, h);
      rg.addColorStop(0, 'rgba(255,250,222,0.80)'); rg.addColorStop(0.5, 'rgba(255,240,190,0.50)'); rg.addColorStop(1, 'rgba(255,225,160,0.30)');
      ctx.globalCompositeOperation = 'screen';
      ctx.lineWidth = rw; ctx.strokeStyle = rg; ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      roundRect(ctx, rw, rw, w - rw * 2, h - rw * 2, r - rw);
      ctx.lineWidth = Math.max(1, rw * 0.14); ctx.strokeStyle = 'rgba(70,50,10,0.45)'; ctx.stroke();
      ctx.restore();
    }
  };

  /* ---------- element measuring + drawing ---------- */
  var mctx = mk(4, 4).getContext('2d');

  function fontOf(el, S) { var f = D.fontById(el.font); return f.w + ' ' + (el.size * S) + 'px ' + f.css; }
  function linesOf(el) {
    var t = String(el.text == null ? '' : el.text);
    return (el.up ? t.toUpperCase() : t).split('\n');
  }
  function lineW(ctx, str, ls) {
    if (!ls) { return ctx.measureText(str).width; }
    var w = 0;
    for (var i = 0; i < str.length; i++) { w += ctx.measureText(str[i]).width + ls; }
    return Math.max(0, w - ls);
  }
  function qrFor(el) {
    var key = el.text || '';
    if (R._qrKey !== key) { R._qrKey = key; R._qr = g.OptiqQR ? g.OptiqQR(key || ' ', 'M') : null; }
    return R._qr;
  }

  /* Size of an element in card units. */
  R.measure = function (el) {
    if (el.type === 'text') {
      mctx.font = fontOf(el, 1);
      var ls = (el.ls || 0) * el.size, ln = linesOf(el), w = 0;
      ln.forEach(function (t) { w = Math.max(w, lineW(mctx, t, ls)); });
      return { w: Math.max(w, el.size * 0.6), h: ln.length * el.size * 1.22 };
    }
    if (el.type === 'icon') { var ic = D.iconById(el.icon); return { w: el.w, h: el.w * ic.vb[1] / ic.vb[0] }; }
    if (el.type === 'logo') { var lg = R.logos[el.logoId]; return { w: el.w, h: lg ? el.w * lg.src.height / lg.src.width : el.w }; }
    return { w: el.w, h: el.w };   // qr
  };

  R.logoMask = function (el) {
    var lg = R.logos[el.logoId];
    if (!lg) { return null; }
    var key = el.thr + '|' + (el.inv ? 1 : 0);
    if (lg.key === key) { return lg.mask; }
    var w = lg.src.width, h = lg.src.height, m = mk(w, h), x = m.getContext('2d');
    var img = lg.ctx.getImageData(0, 0, w, h), d = img.data, i, a, lum, dark;
    var cut = 255 - el.thr;
    for (i = 0; i < d.length; i += 4) {
      a = d[i + 3] / 255;
      lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      dark = lg.alphaMode ? a * 255 : (255 - lum) * a;
      var on = dark > cut;
      if (el.inv) { on = !on && a > 0.05; }
      d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = on ? 255 : 0;
    }
    x.putImageData(img, 0, 0);
    lg.key = key; lg.mask = m;
    return m;
  };

  /* Draw elements as white shapes. S = canvas pixels per card unit. */
  function drawElements(ctx, els, S) {
    els.forEach(function (el) {
      ctx.save();
      ctx.translate(el.x * S, el.y * S);
      ctx.rotate((el.r || 0) * Math.PI / 180);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
      var m = R.measure(el), i;
      if (el.type === 'text') {
        ctx.font = fontOf(el, S); ctx.textBaseline = 'middle';
        var ls = (el.ls || 0) * el.size * S, lh = el.size * S * 1.22, ln = linesOf(el);
        var ws = ln.map(function (t) { return lineW(ctx, t, ls); }), bw = Math.max.apply(null, ws);
        ln.forEach(function (t, k) {
          var x = el.align === 'left' ? -bw / 2 : el.align === 'right' ? bw / 2 - ws[k] : -ws[k] / 2;
          var y = (k - (ln.length - 1) / 2) * lh;
          if (!ls) { ctx.fillText(t, x, y); return; }
          for (i = 0; i < t.length; i++) { ctx.fillText(t[i], x, y); x += ctx.measureText(t[i]).width + ls; }
        });
      } else if (el.type === 'icon') {
        var ic = D.iconById(el.icon), k2 = el.w * S / ic.vb[0];
        ctx.scale(k2, k2); ctx.translate(-ic.vb[0] / 2, -ic.vb[1] / 2);
        ic.paths.forEach(function (p) {
          var path = new Path2D(p.d);
          if (p.s) { ctx.lineWidth = p.s; ctx.lineCap = p.cap || 'round'; ctx.lineJoin = 'round'; ctx.stroke(path); }
          else { ctx.fill(path); }
        });
      } else if (el.type === 'logo') {
        var lm = R.logoMask(el);
        if (lm) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(lm, -m.w * S / 2, -m.h * S / 2, m.w * S, m.h * S); }
      } else if (el.type === 'qr') {
        var qr = qrFor(el);
        if (qr) {
          var n = qr.size, inv = el.inv !== false, tot = inv ? n + 4 : n, u = el.w * S / tot, o = inv ? 2 : 0, x0, y0;
          x0 = -el.w * S / 2; y0 = -el.w * S / 2;
          if (inv) { ctx.fillRect(x0, y0, el.w * S, el.w * S); ctx.globalCompositeOperation = 'destination-out'; }
          for (y0 = 0; y0 < n; y0++) {
            for (x0 = 0; x0 < n; x0++) {
              if (qr.get(x0, y0)) { ctx.fillRect(-el.w * S / 2 + (x0 + o) * u - 0.3, -el.w * S / 2 + (y0 + o) * u - 0.3, u + 0.6, u + 0.6); }
            }
          }
        }
      }
      ctx.restore();
    });
  }

  R.elementsFor = function (design, side) {
    var els = design[side] || [];
    return side === 'back' ? els.concat(MARK) : els;
  };

  R.mask = function (design, side, w, h, read) {
    var c = mk(w, h);
    drawElements(c.getContext('2d', read ? { willReadFrequently: true } : undefined), R.elementsFor(design, side), w / D.W);
    return c;
  };

  /* ---------- etch: bare aluminium inside the cut ---------- */
  function strip(mask, w, h, dx, dy, color, outside) {
    var c = mk(w, h), x = c.getContext('2d');
    if (outside) { x.drawImage(mask, dx, dy); x.globalCompositeOperation = 'destination-out'; x.drawImage(mask, 0, 0); }
    else { x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'destination-out'; x.drawImage(mask, dx, dy); }
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, w, h);
    return c;
  }

  /* ink = { stops: [light, mid, dark], light: card is pale, lit: lit-wall colour }.
     On pale cards the cut is shaded darker so it stays readable. */
  R.paintEtch = function (ctx, mask, w, h, ink) {
    ink = ink || {};
    var st = ink.stops || D.INKS[0].stops, pale = !!ink.light, lit = ink.lit || 'rgba(255,255,255,0.9)';
    var S = w / D.W, d = Math.max(1, S * 1.7);
    ctx.clearRect(0, 0, w, h);

    /* soft occlusion halo where the cut meets the anodize */
    ctx.save();
    ctx.shadowColor = pale ? 'rgba(0,0,0,0.30)' : 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 5 * S; ctx.shadowOffsetX = 6000;
    ctx.drawImage(mask, -6000, 0);
    ctx.restore();

    /* bare brushed aluminium, clipped to the engraving */
    var t = mk(w, h), tx = t.getContext('2d');
    var sg = tx.createLinearGradient(0, 0, w, h);
    sg.addColorStop(0, st[0]); sg.addColorStop(0.45, st[1]); sg.addColorStop(1, st[2]);
    tx.fillStyle = sg; tx.fillRect(0, 0, w, h);
    tx.globalCompositeOperation = 'overlay'; tx.globalAlpha = 0.75;
    tx.drawImage(texture('brush'), 0, 0, w, h);
    tx.globalAlpha = 1; tx.globalCompositeOperation = 'destination-in';
    tx.drawImage(mask, 0, 0);
    ctx.drawImage(t, 0, 0);

    /* cut walls: shadow on the upper-left wall, lit lower-right wall, and the
       anodized lip catching light just outside */
    ctx.drawImage(strip(mask, w, h, d, d, pale ? 'rgba(0,0,0,0.50)' : 'rgba(0,0,0,0.62)', false), 0, 0);
    ctx.drawImage(strip(mask, w, h, -d, -d, pale ? 'rgba(255,255,255,0.55)' : lit, false), 0, 0);
    if (!pale) { ctx.drawImage(strip(mask, w, h, d, d, 'rgba(255,255,255,0.30)', true), 0, 0); }
    ctx.drawImage(strip(mask, w, h, -d, -d, pale ? 'rgba(0,0,0,0.26)' : 'rgba(0,0,0,0.38)', true), 0, 0);
  };

  /* Render one side into face = { base, etch } canvases. */
  R.render = function (design, side, face, opts) {
    opts = opts || {};
    var w = Math.round(opts.w || 1400), h = Math.round(w * D.H / D.W);
    var baseKey = [design.color, design.finish, w].join('|');
    if (face.base.width !== w || face._bk !== baseKey) {
      face.base.width = w; face.base.height = h;
      R.paintBase(face.base.getContext('2d'), w, h, design.color, design.finish);
      face._bk = baseKey;
    }
    face.etch.width = w; face.etch.height = h;
    var mask = R.mask(design, side, w, h);
    var ink = D.inkById(design.ink), b = D.colorById(design.color).stops[1];
    var pale = (0.299 * parseInt(b.slice(1, 3), 16) + 0.587 * parseInt(b.slice(3, 5), 16) + 0.114 * parseInt(b.slice(5, 7), 16)) > 168;
    R.paintEtch(face.etch.getContext('2d'), mask, w, h, { stops: pale ? ink.deep : ink.stops, light: pale, lit: ink.lit });
    return mask;
  };

  /* ---------- fonts ---------- */
  R.loadFonts = function (design) {
    if (!document.fonts || !document.fonts.load) { return Promise.resolve(); }
    var need = { modern: 1 };
    ['front', 'back'].forEach(function (s) {
      (design[s] || []).forEach(function (el) { if (el.type === 'text') { need[el.font] = 1; } });
    });
    return Promise.all(Object.keys(need).map(function (id) {
      var f = D.fontById(id);
      return document.fonts.load(f.w + ' 32px ' + f.css, 'Aa').catch(function () {});
    }));
  };

  /* ---------- logos: any image becomes a one-colour laser mask ---------- */
  var seq = 0;
  R.registerLogo = function (img, id) {
    var max = 640, k = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    var w = Math.max(1, Math.round((img.naturalWidth || img.width) * k)), h = Math.max(1, Math.round((img.naturalHeight || img.height) * k));
    var c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, clear = 0, i;
    for (i = 3; i < d.length; i += 4) { if (d[i] < 128) { clear++; } }
    id = id || 'logo' + (++seq);
    R.logos[id] = { src: c, ctx: x, alphaMode: clear / (w * h) > 0.05, key: '', mask: null };
    return id;
  };
  R.logoData = function (id) { var lg = R.logos[id]; return lg ? lg.src.toDataURL('image/png') : ''; };
  R.addLogo = function (file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          if (!img.naturalWidth) { img.width = 800; img.height = 800; }
          var id = R.registerLogo(img);
          URL.revokeObjectURL(url);
          resolve(id);
        } catch (e) { reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read that image')); };
      img.src = url;
    });
  };

  /* ---------- SVG production file ---------- */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  R.svg = function (design, side) {
    var out = [], els = R.elementsFor(design, side);
    els.forEach(function (el) {
      var tf = 'translate(' + el.x.toFixed(2) + ' ' + el.y.toFixed(2) + ')' + (el.r ? ' rotate(' + el.r + ')' : '');
      if (el.type === 'text') {
        var f = D.fontById(el.font), ln = linesOf(el), lh = el.size * 1.22;
        var anchor = el.align === 'left' ? 'start' : el.align === 'right' ? 'end' : 'middle';
        var m = R.measure(el), ax = el.align === 'left' ? -m.w / 2 : el.align === 'right' ? m.w / 2 : 0;
        out.push('<text transform="' + tf + '" text-anchor="' + anchor + '" font-family="' + esc(f.css) + '" font-weight="' + f.w +
          '" font-size="' + el.size + '" letter-spacing="' + ((el.ls || 0) * el.size).toFixed(2) + '" fill="#000">' +
          ln.map(function (t, k) { return '<tspan x="' + ax.toFixed(2) + '" y="' + (((k - (ln.length - 1) / 2) * lh) + el.size * 0.35).toFixed(2) + '">' + esc(t) + '</tspan>'; }).join('') + '</text>');
      } else if (el.type === 'icon') {
        var ic = D.iconById(el.icon), k3 = el.w / ic.vb[0];
        out.push('<g transform="' + tf + ' scale(' + k3.toFixed(4) + ') translate(' + (-ic.vb[0] / 2) + ' ' + (-ic.vb[1] / 2) + ')">' +
          ic.paths.map(function (p) {
            return p.s ? '<path d="' + p.d + '" fill="none" stroke="#000" stroke-width="' + p.s + '" stroke-linecap="' + (p.cap || 'round') + '" stroke-linejoin="round"/>'
              : '<path d="' + p.d + '" fill="#000"/>';
          }).join('') + '</g>');
      } else if (el.type === 'logo') {
        var lm = R.logoMask(el);
        if (lm) {
          var mm = R.measure(el), black = mk(lm.width, lm.height), bx = black.getContext('2d');
          bx.drawImage(lm, 0, 0); bx.globalCompositeOperation = 'source-in'; bx.fillStyle = '#000'; bx.fillRect(0, 0, lm.width, lm.height);
          out.push('<image transform="' + tf + '" x="' + (-mm.w / 2).toFixed(2) + '" y="' + (-mm.h / 2).toFixed(2) + '" width="' + mm.w.toFixed(2) +
            '" height="' + mm.h.toFixed(2) + '" href="' + black.toDataURL('image/png') + '"/>');
        }
      } else if (el.type === 'qr') {
        var qr = qrFor(el);
        if (qr) {
          var inv = el.inv !== false, n = qr.size, tot = inv ? n + 4 : n, u = el.w / tot, o = inv ? 2 : 0, d = '', a, b;
          for (b = 0; b < n; b++) { for (a = 0; a < n; a++) { if (qr.get(a, b) !== inv) { d += 'M' + ((a + o) * u - el.w / 2).toFixed(2) + ' ' + ((b + o) * u - el.w / 2).toFixed(2) + 'h' + u.toFixed(2) + 'v' + u.toFixed(2) + 'h-' + u.toFixed(2) + 'z'; } } }
          if (inv) { d = 'M' + (-el.w / 2) + ' ' + (-el.w / 2) + 'h' + el.w + 'v' + el.w + 'h' + (-el.w) + 'z' + d; }
          out.push('<path transform="' + tf + '" d="' + d + '" fill="#000" fill-rule="evenodd"/>');
        }
      }
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + D.W + ' ' + D.H + '" width="' + D.MM[0] + 'mm" height="' + D.MM[1] + 'mm">' +
      '<!-- OPTIQ Signature ' + side + ' engraving layer. Black = laser-engraved. Fonts: ' + esc(D.FONTS.map(function (f) { return f.css.split(',')[0]; }).join(', ')) + ' -->' +
      '<rect x="0" y="0" width="' + D.W + '" height="' + D.H + '" rx="' + (D.W * D.RADIUS).toFixed(1) + '" fill="none" stroke="#e11" stroke-width="1" id="cut-outline"/>' +
      '<g id="engrave">' + out.join('') + '</g></svg>';
  };
})(window);
