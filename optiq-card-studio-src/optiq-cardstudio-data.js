/* OPTIQ Card Studio - static data: anodize colours, finishes, fonts, icon
   glyphs and prices. Everything the customer can pick lives here, so adding a
   colour or a font is a one-line change.

   Design space: every position and size is in "card units", a 1000 x 630.5
   grid that matches the real card (85.6 x 53.98 mm). */
(function (g) {
  'use strict';

  var D = g.OptiqCardStudioData = {
    W: 1000,
    H: 630.5,
    RADIUS: 0.0371,          // corner radius as a share of width (3.18 mm of 85.6 mm)
    MM: [85.6, 53.98]
  };

  /* Anodize colours. stops = highlight / body / shadow of the metal, matched
     to photographs of the real cards. rim = a thin polished edge, as on the
     gold card. */
  D.COLORS = [
    { id: 'midnight',  name: 'Midnight Black',  stops: ['#3f3f3f', '#222222', '#121212'], glow: '#8a94ff' },
    { id: 'space',     name: 'Space Gray',      stops: ['#82858d', '#55575e', '#2f3036'], glow: '#b8bcc8' },
    { id: 'titanium',  name: 'Titanium Silver', stops: ['#eceef1', '#bfc3ca', '#8c919a'], glow: '#ffffff' },
    { id: 'pearl',     name: 'Pearl White',     stops: ['#fcfcfc', '#f7f7f7', '#eeeeee'], glow: '#ffffff' },
    { id: 'blue',      name: 'Deep Blue',       stops: ['#3f78d6', '#1c4596', '#0b2257'], glow: '#4d8dff' },
    { id: 'crimson',   name: 'Crimson Red',     stops: ['#e5495a', '#ae1a2e', '#61091a'], glow: '#ff4d63' },
    { id: 'emerald',   name: 'Emerald Green',   stops: ['#37b57c', '#12804f', '#06432b'], glow: '#34e0a1' },
    { id: 'purple',    name: 'Royal Purple',    stops: ['#9b6be3', '#6234b3', '#31166a'], glow: '#a77bff' },
    { id: 'rose',      name: 'Rose Gold',       stops: ['#f6cfc1', '#dba090', '#a96f64'], glow: '#ffb7a3', rim: 1 },
    { id: 'champagne', name: 'Champagne Gold',  stops: ['#d6c280', '#ab9553', '#8a7339'], glow: '#f0d78a', rim: 1 },
    { id: 'bronze',    name: 'Bronze',          stops: ['#cf9a66', '#935f35', '#52301a'], glow: '#ff9a5a', rim: 1 }
  ];

  /* Finishes. tex = surface texture, ta = texture strength, hi / lo = painted
     highlight and falloff, env = painted mirror reflection. gl / sw / sh = how
     strongly the live light shows: broad sheen, moving streak, etch shimmer.
     Matte is soft-touch: no streak, almost no sheen. */
  D.FINISHES = [
    { id: 'matte',   name: 'Matte',         note: 'Soft-touch, zero glare',    tex: 'grain', ta: 0.18, hi: 0.01, lo: 0.0,  gl: 0.10, sw: 0,    sh: 0.40 },
    { id: 'brushed', name: 'Brushed',       note: 'Fine micro-grain',          tex: 'fine',  ta: 0.285, hi: 0.06, lo: 0.06, gl: 0.50, sw: 0.45, sh: 0.60 },
    { id: 'bead',    name: 'Bead-Blasted',  note: 'Even, sparkling texture',   tex: 'bead',  ta: 0.56, hi: 0.04, lo: 0.06, gl: 0.30, sw: 0.20, sh: 0.60 },
    { id: 'mirror',  name: 'Mirror Polish', note: 'Chrome-bright reflections', tex: null,    ta: 0,    hi: 0.00, lo: 0.14, gl: 1,    sw: 1,    sh: 0.85, env: true }
  ];

  /* Engraving metal: what the laser reveals. stops are light / mid / dark;
     deep is the same metal shaded for pale cards, where bright silver would
     disappear. */
  D.INKS = [
    { id: 'silver', name: 'Silver', note: 'Bare aluminium', stops: ['#fbfcfd', '#cbd0d7', '#8c929b'], deep: ['#d0d3d8', '#a2a6ad', '#767b83'], lit: 'rgba(255,255,255,0.9)', dot: '#cfd3da' },
    { id: 'gold',   name: 'Gold',   note: 'Gold-filled',    stops: ['#fff3c9', '#eccd7f', '#b78a2c'], deep: ['#e1c374', '#b98f35', '#7f5d17'], lit: 'rgba(255,243,200,0.9)', dot: '#e9c46a' }
  ];

  /* Engraving fonts (loaded from Google Fonts by the section). */
  D.FONTS = [
    { id: 'signature', name: 'Signature', css: 'Michroma, "Eurostile", "Arial Black", sans-serif', w: 400 },
    { id: 'modern',  name: 'Modern',  css: 'Inter, "Helvetica Neue", Arial, sans-serif', w: 600 },
    { id: 'serif',   name: 'Serif',   css: '"Playfair Display", Georgia, serif',          w: 600 },
    { id: 'script',  name: 'Script',  css: '"Great Vibes", "Brush Script MT", cursive',   w: 400 },
    { id: 'mono',    name: 'Mono',    css: '"JetBrains Mono", ui-monospace, monospace',   w: 500 },
    { id: 'display', name: 'Display', css: '"Bebas Neue", Impact, sans-serif',            w: 400 }
  ];
  D.GOOGLE_FONTS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Playfair+Display:wght@600&family=Great+Vibes&family=JetBrains+Mono:wght@500&family=Bebas+Neue&family=Michroma&display=swap';

  /* Icon glyphs. vb = viewBox, paths = [{d, s}] where s is a stroke width
     (round caps) and no s means filled. dw = default width on the card.
     These are simplified stand-ins; drop official brand artwork in here
     for production. */
  function star(cx, cy, R, r) {
    var p = [], i, a, rad;
    for (i = 0; i < 10; i++) {
      a = -Math.PI / 2 + i * Math.PI / 5;
      rad = i % 2 ? r : R;
      p.push((cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2));
    }
    return 'M' + p.join('L') + 'Z';
  }
  function petal(cx, cy, deg, len, wid) {
    var a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), h = wid / 2;
    function pt(l, o) { return (cx + ca * l - sa * o).toFixed(2) + ' ' + (cy + sa * l + ca * o).toFixed(2); }
    return 'M' + pt(1.6, h * 0.7) + 'Q' + pt(len * 0.55, h * 1.25) + ' ' + pt(len, 0) +
      'Q' + pt(len * 0.55, -h * 1.25) + ' ' + pt(1.6, -h * 0.7) + 'Z';
  }
  var stars = '';
  (function () { for (var i = 0; i < 5; i++) { stars += star(12 + i * 28, 12, 11, 4.6); } })();

  D.ICONS = [
    { id: 'nfc',       name: 'NFC waves', vb: [24, 24],  dw: 120, paths: [
      { d: 'M8.5 8.2a5 5 0 0 1 0 7.6M12 5.4a9 9 0 0 1 0 13.2M15.5 2.8a13 13 0 0 1 0 18.4', s: 1.7 },
      { d: 'M5 10.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z' }] },
    { id: 'stars',     name: 'Star rating',    vb: [136, 24], dw: 300, paths: [{ d: stars }] },
    { id: 'google',    name: 'Google G',       vb: [24, 24],  dw: 90,  paths: [{ d: 'M18.13 6.86A8 8 0 1 0 20 12H12', s: 3.4, cap: 'butt' }] },
    { id: 'yelp',      name: 'Yelp',           vb: [24, 24],  dw: 90,  paths: [{ d:
      petal(12, 12, -95, 10.5, 4.8) + petal(12, 12, -30, 9, 4.4) + petal(12, 12, 35, 8, 4.2) +
      petal(12, 12, 100, 8.5, 4.4) + petal(12, 12, 165, 9.5, 4.6) }] },
    { id: 'instagram', name: 'Instagram',      vb: [24, 24],  dw: 90,  paths: [
      { d: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z', s: 1.8 },
      { d: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', s: 1.8 },
      { d: 'M17.4 5.5a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z' }] },
    { id: 'tiktok',    name: 'TikTok',         vb: [24, 24],  dw: 90,  paths: [
      { d: 'M14 3.5v11a3.6 3.6 0 1 1-3.6-3.6', s: 2.3 },
      { d: 'M14 3.5c.35 2.7 2.1 4.5 5 4.7', s: 2.3 }] },
    { id: 'facebook',  name: 'Facebook',       vb: [24, 24],  dw: 90,  paths: [
      { d: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z', s: 1.8 },
      { d: 'M12.9 19v-6.2h2.1l.4-2.5h-2.5V8.7c0-.7.3-1.2 1.3-1.2h1.3V5.3c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.2-3.2 3.3v1.8H8.3v2.5h2.1V19z' }] },
    { id: 'diamond',   name: 'Diamond',        vb: [24, 24],  dw: 40,  paths: [{ d: 'M12 2l10 10-10 10L2 12z', s: 1.6 }] },
    { id: 'rule',      name: 'Rule',           vb: [100, 4],  dw: 260, paths: [{ d: 'M2 2H98', s: 1.4 }] },
    /* The OPTIQ wordmark: monoline rounded-rectangle letterforms. Only used for
       the fixed mark on the back, so it is hidden from the icon library. */
    { id: 'optiq',     name: 'OPTIQ wordmark', vb: [523, 92], dw: 168, hidden: true, paths: [{ s: 8.5, d:
      'M29.25 3.25H64.75A26 26 0 0 1 90.75 29.25V46.75A26 26 0 0 1 64.75 72.75H29.25A26 26 0 0 1 3.25 46.75V29.25A26 26 0 0 1 29.25 3.25ZM143.25 72.75V3.25H182A22.5 22.5 0 0 1 204.5 25.75A22.5 22.5 0 0 1 182 48.25H143.25' +
      'M249.25 3.25H330.75M290 3.25V72.75M376 3.25V72.75' +
      'M457.25 3.25H492.75A26 26 0 0 1 518.75 29.25V46.75A26 26 0 0 1 492.75 72.75H457.25A26 26 0 0 1 431.25 46.75V29.25A26 26 0 0 1 457.25 3.25ZM478 52L520 88' }] }
  ];
  D.iconById = function (id) { for (var i = 0; i < D.ICONS.length; i++) { if (D.ICONS[i].id === id) { return D.ICONS[i]; } } return D.ICONS[0]; };
  D.colorById = function (id) { for (var i = 0; i < D.COLORS.length; i++) { if (D.COLORS[i].id === id) { return D.COLORS[i]; } } return D.COLORS[0]; };
  D.finishById = function (id) { for (var i = 0; i < D.FINISHES.length; i++) { if (D.FINISHES[i].id === id) { return D.FINISHES[i]; } } return D.FINISHES[0]; };
  D.inkById = function (id) { for (var i = 0; i < D.INKS.length; i++) { if (D.INKS[i].id === id) { return D.INKS[i]; } } return D.INKS[0]; };
  D.fontById = function (id) { for (var i = 0; i < D.FONTS.length; i++) { if (D.FONTS[i].id === id) { return D.FONTS[i]; } } return D.FONTS[0]; };

  /* Quantity tiers: [quantity, discount %]. Overridden by section settings. */
  D.TIERS = [[1, 0], [5, 5], [10, 10], [25, 15], [50, 20], [100, 25]];
})(window);
