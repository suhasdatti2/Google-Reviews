/* OPTIQ Card Studio - layout templates, example designs and "Surprise me"
   looks. A template is a function that returns the engraving elements for
   the front and back of the card; the studio then lets the customer edit
   every one of them.

   Positions are card units (1000 x 630.5). Text elements with `bind` follow
   the Business name / Tagline fields until the customer edits them. */
(function (g) {
  'use strict';

  var D = g.OptiqCardStudioData, R = g.OptiqCardRender;
  var S = g.OptiqCardStudio = g.OptiqCardStudio || {};
  var counter = 0;

  S.uid = function () { return 'e' + (++counter) + Math.random().toString(36).slice(2, 5); };

  function text(o) {
    return Object.assign({ id: S.uid(), type: 'text', text: '', font: 'modern', size: 48, ls: 0, x: 500, y: 315, r: 0, align: 'center', up: false }, o);
  }
  function icon(name, o) {
    return Object.assign({ id: S.uid(), type: 'icon', icon: name, w: D.iconById(name).dw, x: 500, y: 315, r: 0 }, o);
  }
  function qr(o) { return Object.assign({ id: S.uid(), type: 'qr', text: '', w: 200, x: 500, y: 315, r: 0, inv: true, bind: 'url' }, o); }
  function logo(id, o) { return Object.assign({ id: S.uid(), type: 'logo', logoId: id, w: 300, x: 500, y: 315, r: 0, thr: 128, inv: false }, o); }

  /* Two balanced lines for long names, used by the big display layouts. */
  function balance(name) {
    var words = String(name || '').trim().split(/\s+/);
    if (words.length < 2) { return name; }
    var best = 1, diff = 1e9, i;
    for (i = 1; i < words.length; i++) {
      var d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
      if (d < diff) { diff = d; best = i; }
    }
    return words.slice(0, best).join(' ') + '\n' + words.slice(best).join(' ');
  }
  S.balance = balance;

  /* Shift a left-aligned element so its left edge sits on `margin`; `pin`
     keeps it there when the text changes. */
  function pinLeft(el, margin) { el.pin = margin; el.x = margin + R.measure(el).w / 2; return el; }

  S.TEMPLATES = [
    { id: 'minimal', name: 'Minimal', note: 'Quiet and centered', build: function (b) {
      return {
        front: [
          text({ text: b.name, bind: 'name', font: 'signature', size: 50, ls: 0.36, up: true, y: 292, grow: 1.5, fill: 540 }),
          text({ text: b.tagline, bind: 'tagline', font: 'mono', size: 16, ls: 0.36, up: true, y: 372 }),
          icon('nfc', { w: 44, y: 548 })
        ],
        back: [
          icon('nfc', { w: 150, y: 250 }),
          text({ text: 'Tap for review', font: 'mono', size: 18, ls: 0.4, up: true, y: 390 })
        ]
      };
    } },
    { id: 'bold', name: 'Bold Logo', note: 'Your name, huge', build: function (b, o) {
      var hero = o.logoId
        ? logo(o.logoId, { w: 360, x: 280, y: 330 })
        : pinLeft(text({ text: balance(b.name), bind: 'name', wrap: true, font: 'display', size: 138, up: true, align: 'left', y: 372 }), 64);
      return {
        front: [
          hero,
          pinLeft(text({ text: b.tagline, bind: 'tagline', font: 'mono', size: 19, ls: 0.3, up: true, align: 'left', y: 560 }), 66),
          icon('stars', { w: 190, x: 160, y: 92 }),
          icon('nfc', { w: 64, x: 905, y: 92 })
        ],
        back: [
          icon('nfc', { w: 190, x: 300, y: 290 }),
          qr({ text: b.url, w: 230, x: 700, y: 290 }),
          text({ text: 'Scan or tap', font: 'mono', size: 17, ls: 0.4, up: true, x: 700, y: 440 })
        ]
      };
    } },
    { id: 'review', name: 'Review Focus', note: 'Built to earn five stars', build: function (b) {
      return {
        front: [
          text({ text: b.name, bind: 'name', size: 38, ls: 0.1, up: true, y: 118 }),
          icon('stars', { w: 560, y: 262 }),
          text({ text: b.tagline, bind: 'tagline', font: 'mono', size: 20, ls: 0.28, up: true, y: 386 }),
          icon('google', { w: 54, x: 400, y: 502 }),
          icon('nfc', { w: 64, x: 500, y: 502 }),
          icon('instagram', { w: 54, x: 600, y: 502 })
        ],
        back: [
          qr({ text: b.url, w: 250, y: 270 }),
          text({ text: 'Scan to leave a review', size: 28, ls: 0.02, y: 440 })
        ]
      };
    } },
    { id: 'luxury', name: 'Luxury Script', note: 'Engraved like a signature', build: function (b) {
      return {
        front: [
          text({ text: b.name, bind: 'name', font: 'script', size: 124, y: 268 }),
          icon('rule', { w: 150, x: 330, y: 372 }),
          icon('diamond', { w: 26, x: 500, y: 372 }),
          icon('rule', { w: 150, x: 670, y: 372 }),
          text({ text: b.tagline, bind: 'tagline', font: 'serif', size: 22, ls: 0.3, up: true, y: 430 }),
          icon('nfc', { w: 44, y: 536 })
        ],
        back: [
          icon('nfc', { w: 130, y: 250 }),
          text({ text: 'Tap to review', font: 'script', size: 62, y: 395 })
        ]
      };
    } },
    { id: 'split', name: 'Split Layout', note: 'Name left, links right', build: function (b, o) {
      var hero = o.logoId
        ? logo(o.logoId, { w: 330, x: 280, y: 270 })
        : text({ text: balance(b.name), bind: 'name', wrap: true, font: 'display', size: 104, up: true, align: 'center', x: 285, y: 262, maxw: 470 });
      return {
        front: [
          hero,
          text({ text: b.tagline, bind: 'tagline', font: 'mono', size: 16, ls: 0.3, up: true, x: 285, y: 430, maxw: 470 }),
          icon('rule', { w: 330, x: 562, y: 315, r: 90 }),
          icon('google', { w: 72, x: 690, y: 190 }),
          icon('instagram', { w: 72, x: 830, y: 190 }),
          icon('facebook', { w: 72, x: 690, y: 330 }),
          icon('tiktok', { w: 72, x: 830, y: 330 }),
          icon('nfc', { w: 84, x: 760, y: 480 })
        ],
        back: [
          icon('nfc', { w: 170, x: 290, y: 300 }),
          qr({ text: b.url, w: 210, x: 700, y: 300 })
        ]
      };
    } }
  ];
  S.templateById = function (id) { for (var i = 0; i < S.TEMPLATES.length; i++) { if (S.TEMPLATES[i].id === id) { return S.TEMPLATES[i]; } } return S.TEMPLATES[0]; };

  /* Example designs for the gallery. The first four are the real signature
     series: matte black with silver, matte black with gold, matte white, and
     brushed gold. Each one is a complete, editable design. */
  S.EXAMPLES = [
    { name: 'Harbor Coffee Co.', tagline: 'Loved by locals since 2014', color: 'midnight',  finish: 'matte',   ink: 'silver', tpl: 'minimal' },
    { name: 'Noir Barbershop',   tagline: 'Sharp cuts, honest chairs', color: 'midnight',  finish: 'matte',   ink: 'gold',   tpl: 'minimal' },
    { name: 'Luna Dental',       tagline: 'Smile. Then tell us.',      color: 'pearl',     finish: 'matte',   ink: 'silver', tpl: 'minimal' },
    { name: 'Maison Dor\u00e9e',  tagline: 'Atelier de beaut\u00e9',     color: 'champagne', finish: 'brushed', ink: 'silver', tpl: 'minimal' },
    { name: 'Pacific Sushi',     tagline: 'Fresh daily',               color: 'blue',      finish: 'brushed', ink: 'silver', tpl: 'split'   },
    { name: 'Verde Spa',         tagline: 'Restore. Renew. Review.',   color: 'emerald',   finish: 'mirror',  ink: 'silver', tpl: 'luxury'  }
  ];

  /* "Surprise me": curated pairings so every roll looks intentional. */
  S.LOOKS = [
    { color: 'midnight',  finish: 'matte',   ink: 'silver', tpl: 'minimal' }, { color: 'midnight',  finish: 'matte',   ink: 'gold',   tpl: 'minimal' },
    { color: 'pearl',     finish: 'matte',   ink: 'silver', tpl: 'minimal' }, { color: 'champagne', finish: 'brushed', ink: 'silver', tpl: 'minimal' },
    { color: 'space',     finish: 'bead',    ink: 'silver', tpl: 'bold'    }, { color: 'titanium',  finish: 'mirror',  ink: 'silver', tpl: 'review'  },
    { color: 'blue',      finish: 'brushed', ink: 'silver', tpl: 'split'   }, { color: 'crimson',   finish: 'matte',   ink: 'silver', tpl: 'bold'    },
    { color: 'emerald',   finish: 'mirror',  ink: 'silver', tpl: 'luxury'  }, { color: 'purple',    finish: 'bead',    ink: 'silver', tpl: 'review'  },
    { color: 'rose',      finish: 'matte',   ink: 'silver', tpl: 'luxury'  }, { color: 'bronze',    finish: 'bead',    ink: 'gold',   tpl: 'split'   },
    { color: 'midnight',  finish: 'mirror',  ink: 'gold',   tpl: 'luxury'  }
  ];
  S.TAGLINES = ['Loved by locals', 'Tap. Review. Repeat.', 'Tell us how we did', 'Your words, our reward', 'Five stars start here', 'Thank you for visiting'];

  /* Build a complete design from a look + brand. */
  S.designFrom = function (look, brand, o) {
    var t = S.templateById(look.tpl).build(brand, o || {});
    return { color: look.color, finish: look.finish, ink: look.ink || 'silver', brand: brand, qty: 1, front: t.front, back: t.back };
  };
})(window);
