/* OPTIQ - tiny QR code encoder for the Card Studio.
   Byte mode, error correction L / M / Q / H, versions 1-10 (up to 213 bytes
   at level M, plenty for a review link). No dependencies.

     var qr = OptiqQR('https://g.page/r/your-business/review', 'M');
     qr.size        // modules per side
     qr.get(x, y)   // true = dark module

   Follows ISO/IEC 18004: Reed-Solomon over GF(256), interleaved blocks,
   finder / timing / alignment patterns, the 8 masks scored by the four
   standard penalty rules, BCH-protected format and version info. */
(function (global) {
  'use strict';

  /* [EC codewords per block, number of blocks] for versions 1..10 */
  var EC = {
    L: [[7, 1], [10, 1], [15, 1], [20, 1], [26, 1], [18, 2], [20, 2], [24, 2], [30, 2], [18, 4]],
    M: [[10, 1], [16, 1], [26, 1], [18, 2], [24, 2], [16, 4], [18, 4], [22, 4], [22, 5], [26, 5]],
    Q: [[13, 1], [22, 1], [18, 2], [26, 2], [18, 4], [24, 4], [18, 6], [22, 6], [20, 8], [24, 8]],
    H: [[17, 1], [28, 1], [22, 2], [16, 4], [22, 4], [28, 4], [26, 5], [26, 6], [24, 8], [28, 8]]
  };
  var FMT = { L: 1, M: 0, Q: 3, H: 2 };
  var ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
    return z;
  }

  /* Reed-Solomon: the remainder of data(x) divided by the generator poly. */
  function rsRemainder(data, deg) {
    var gen = [], i, j;
    for (i = 0; i < deg - 1; i++) { gen.push(0); }
    gen.push(1);
    var root = 1;
    for (i = 0; i < deg; i++) {
      for (j = 0; j < gen.length; j++) {
        gen[j] = gfMul(gen[j], root);
        if (j + 1 < gen.length) { gen[j] ^= gen[j + 1]; }
      }
      root = gfMul(root, 2);
    }
    var rem = gen.map(function () { return 0; });
    data.forEach(function (b) {
      var f = b ^ rem.shift();
      rem.push(0);
      gen.forEach(function (c, k) { rem[k] ^= gfMul(c, f); });
    });
    return rem;
  }

  function rawModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) { var n = Math.floor(ver / 7) + 2; r -= (25 * n - 10) * n - 55; }
    if (ver >= 7) { r -= 36; }
    return r;
  }

  function encode(text, level) {
    var bytes = Array.prototype.slice.call(new TextEncoder().encode(text));
    var ver, ec;
    for (ver = 1; ver <= 10; ver++) {
      ec = EC[level][ver - 1];
      var capBits = (Math.floor(rawModules(ver) / 8) - ec[0] * ec[1]) * 8;
      if (4 + (ver < 10 ? 8 : 16) + bytes.length * 8 <= capBits) { break; }
    }
    if (ver > 10) { return null; }

    /* data bits: mode, length, payload, terminator, padding */
    var bits = [];
    function put(v, n) { for (var i = n - 1; i >= 0; i--) { bits.push((v >>> i) & 1); } }
    put(4, 4);
    put(bytes.length, ver < 10 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    var capacity = (Math.floor(rawModules(ver) / 8) - ec[0] * ec[1]) * 8;
    put(0, Math.min(4, capacity - bits.length));
    while (bits.length % 8) { bits.push(0); }
    for (var pad = 0xEC; bits.length < capacity; pad ^= 0xEC ^ 0x11) { put(pad, 8); }
    var data = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) { v = (v << 1) | bits[i + k]; }
      data.push(v);
    }

    /* split into blocks, add EC, interleave */
    var nBlocks = ec[1], eccLen = ec[0];
    var raw = Math.floor(rawModules(ver) / 8);
    var shortBlocks = nBlocks - (raw % nBlocks);
    var shortLen = Math.floor(raw / nBlocks);
    var blocks = [], pos = 0;
    for (i = 0; i < nBlocks; i++) {
      var len = shortLen - eccLen + (i < shortBlocks ? 0 : 1);
      var d = data.slice(pos, pos + len);
      pos += len;
      blocks.push({ d: d, e: rsRemainder(d, eccLen) });
    }
    var out = [];
    for (i = 0; i < blocks[nBlocks - 1].d.length; i++) {
      blocks.forEach(function (b) { if (i < b.d.length) { out.push(b.d[i]); } });
    }
    for (i = 0; i < eccLen; i++) { blocks.forEach(function (b) { out.push(b.e[i]); }); }
    return { ver: ver, codewords: out };
  }

  function build(ver, codewords, level) {
    var size = ver * 4 + 17, m = [], fn = [], x, y;
    for (y = 0; y < size; y++) { m.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function set(px, py, dark) { if (px >= 0 && px < size && py >= 0 && py < size) { m[py][px] = dark; fn[py][px] = true; } }

    for (var i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var dist = Math.max(Math.abs(dx), Math.abs(dy));
          set(c[0] + dx, c[1] + dy, dist !== 2 && dist !== 4);
        }
      }
    });
    var al = ALIGN[ver - 1];
    al.forEach(function (ax, ai) {
      al.forEach(function (ay, aj) {
        if ((ai === 0 && aj === 0) || (ai === 0 && aj === al.length - 1) || (ai === al.length - 1 && aj === 0)) { return; }
        for (var dy = -2; dy <= 2; dy++) {
          for (var dx = -2; dx <= 2; dx++) { set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
        }
      });
    });

    function formatBits(mask) {
      var d = (FMT[level] << 3) | mask, rem = d;
      for (var k = 0; k < 10; k++) { rem = (rem << 1) ^ ((rem >>> 9) * 0x537); }
      var bits = ((d << 10) | rem) ^ 0x5412;
      function b(n) { return ((bits >>> n) & 1) !== 0; }
      for (var k2 = 0; k2 <= 5; k2++) { set(8, k2, b(k2)); }
      set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8));
      for (var k3 = 9; k3 < 15; k3++) { set(14 - k3, 8, b(k3)); }
      for (var k4 = 0; k4 < 8; k4++) { set(size - 1 - k4, 8, b(k4)); }
      for (var k5 = 8; k5 < 15; k5++) { set(8, size - 15 + k5, b(k5)); }
      set(8, size - 8, true);
    }
    formatBits(0);
    if (ver >= 7) {
      var vr = ver;
      for (i = 0; i < 12; i++) { vr = (vr << 1) ^ ((vr >>> 11) * 0x1F25); }
      var vbits = (ver << 12) | vr;
      for (i = 0; i < 18; i++) {
        var vb = ((vbits >>> i) & 1) !== 0, a = size - 11 + (i % 3), bb = Math.floor(i / 3);
        set(a, bb, vb); set(bb, a, vb);
      }
    }

    /* zig-zag data placement */
    var bi = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) { right = 5; }
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          x = right - j;
          y = (((right + 1) & 2) === 0) ? size - 1 - vert : vert;
          if (!fn[y][x] && bi < codewords.length * 8) {
            m[y][x] = ((codewords[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1;
            bi++;
          }
        }
      }
    }

    var MASKS = [
      function (a, b) { return (a + b) % 2 === 0; },
      function (a, b) { return b % 2 === 0; },
      function (a) { return a % 3 === 0; },
      function (a, b) { return (a + b) % 3 === 0; },
      function (a, b) { return (Math.floor(a / 3) + Math.floor(b / 2)) % 2 === 0; },
      function (a, b) { return a * b % 2 + a * b % 3 === 0; },
      function (a, b) { return (a * b % 2 + a * b % 3) % 2 === 0; },
      function (a, b) { return ((a + b) % 2 + a * b % 3) % 2 === 0; }
    ];
    function applyMask(mask) {
      for (var yy = 0; yy < size; yy++) {
        for (var xx = 0; xx < size; xx++) { if (!fn[yy][xx] && MASKS[mask](xx, yy)) { m[yy][xx] = !m[yy][xx]; } }
      }
    }

    function penalty() {
      var p = 0, r, c, run, line, s;
      for (r = 0; r < size; r++) {
        for (var pass = 0; pass < 2; pass++) {
          line = '';
          for (c = 0; c < size; c++) { line += (pass ? m[c][r] : m[r][c]) ? '1' : '0'; }
          run = 1;
          for (c = 1; c <= size; c++) {
            if (c < size && line[c] === line[c - 1]) { run++; }
            else { if (run >= 5) { p += 3 + run - 5; } run = 1; }
          }
          s = '0000' + line + '0000';
          for (c = 0; c + 11 <= s.length; c++) {
            var w = s.substr(c, 11);
            if (w === '00001011101' || w === '10111010000') { p += 40; }
          }
        }
      }
      for (r = 0; r < size - 1; r++) {
        for (c = 0; c < size - 1; c++) {
          if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) { p += 3; }
        }
      }
      var dark = 0;
      m.forEach(function (row) { row.forEach(function (v) { if (v) { dark++; } }); });
      p += (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
      return p;
    }

    var best = 0, bestScore = Infinity;
    for (var mk = 0; mk < 8; mk++) {
      applyMask(mk); formatBits(mk);
      var score = penalty();
      if (score < bestScore) { bestScore = score; best = mk; }
      applyMask(mk);
    }
    applyMask(best); formatBits(best);
    return { size: size, get: function (px, py) { return !!(m[py] && m[py][px]); } };
  }

  global.OptiqQR = function (text, level) {
    level = EC[level] ? level : 'M';
    var e = encode(String(text || ' '), level);
    return e ? build(e.ver, e.codewords, level) : null;
  };
})(window);
