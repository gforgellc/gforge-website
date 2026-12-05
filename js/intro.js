/* GForge 8-bit intro: pixel-art blacksmith scene + Web Audio chiptune.
   Everything is drawn on a tiny 240x135 canvas and scaled up with crisp pixels. */
(function () {
  'use strict';

  var W = 240, H = 135, FLOOR = 110;
  var DURATION = 11.5;          // seconds until auto-enter
  var STORAGE_KEY = 'gforge-intro-seen';

  var overlay = document.getElementById('intro');
  if (!overlay) return;
  // The scene is painted on a 240x135 buffer, then a 192x108 "camera" window is
  // blitted to the visible canvas so the little smith reads bigger on screen.
  var VIEW = { x: 40, y: 27, w: 192, h: 108 };
  var canvas = document.getElementById('intro-canvas');
  var out = canvas.getContext('2d');
  canvas.width = VIEW.w; canvas.height = VIEW.h;
  out.imageSmoothingEnabled = false;
  var scene = document.createElement('canvas');
  scene.width = W; scene.height = H;
  var ctx = scene.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  var startBtn = document.getElementById('intro-start');
  var skipBtn = document.getElementById('intro-skip');
  var muteBtn = document.getElementById('intro-mute');
  var titleEl = document.getElementById('intro-title');
  var enterBtn = document.getElementById('intro-enter');

  /* ---------- Colors ---------- */
  var C = {
    k: '#1b0f0a', s: '#e6a877', S: '#b97a4e', g: '#0d0d0d', e: '#4a5a66',
    b: '#2b1b12', t: '#33333d', T: '#24242c', a: '#8a4a22', A: '#5e3015',
    y: '#e0aa40', p: '#3b302b', o: '#24160e', w: '#f6e7cf'
  };

  /* ---------- Sprites (facing right) ---------- */
  var HEAD_BODY = [
    '....kkkkk.....',
    '...ksssssk....',
    '..ksssssssk...',
    '..kssssssssk..',
    '..kSsgggggggk.',
    '..kSsgegsgegk.',
    '..kssgggsgggk.',
    '..kSssssssssk.',
    '..kbsbbbbbbsk.',
    '..kbbbbsssbbk.',
    '...kbbbbbbbk..',
    '..kttkbbbkttk.',
    '.kttttaaatttk.',
    '.kttaaaaaaatk.',
    '.ktaayaaaaatk.',
    '.ktaaaaaaaatk.',
    '..kaaaAaaaak..',
    '..kaaaAaaaak..',
    '..kaaaAaaaak..',
    '..kAaaaaaaAk..',
    '..kAAaaaaAAk..'
  ];
  var LEGS = [
    [ // stand
      '...kpk..kpk...',
      '...kpk..kpk...',
      '...kpk..kpk...',
      '...kook.kook..',
      '...koook.koook'
    ],
    [ // stride
      '..kpk....kpk..',
      '.kpk......kpk.',
      '.kpk......kpk.',
      'kook......kook',
      'koook.....kooo'
    ],
    [ // pass
      '....kpkkpk....',
      '....kpkkpk....',
      '....kppppk....',
      '....kooook....',
      '....koooook...'
    ]
  ];

  function drawSprite(rows, x, y) {
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      for (var c = 0; c < row.length; c++) {
        var ch = row[c];
        if (ch === '.') continue;
        ctx.fillStyle = C[ch];
        ctx.fillRect(x + c, y + r, 1, 1);
      }
    }
  }

  function px(x, y, color) { ctx.fillStyle = color; ctx.fillRect(x | 0, y | 0, 1, 1); }
  function rect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); }

  // Bresenham line, optional thickness (square brush)
  function line(x0, y0, x1, y1, color, th) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    th = th || 1;
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
    ctx.fillStyle = color;
    for (;;) {
      ctx.fillRect(x0, y0, th, th);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /* ---------- Seeded noise for stable textures ---------- */
  function hash(x, y) {
    var h = x * 374761393 + y * 668265263;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }

  /* ---------- Static background (pre-rendered) ---------- */
  var bg = document.createElement('canvas');
  bg.width = W; bg.height = H;
  (function buildBackground() {
    var b = bg.getContext('2d');
    function bp(x, y, c) { b.fillStyle = c; b.fillRect(x, y, 1, 1); }
    function br(x, y, w, h, c) { b.fillStyle = c; b.fillRect(x, y, w, h); }
    // wall: vertical planks
    for (var x = 0; x < W; x++) {
      var plank = Math.floor(x / 12);
      var base = plank % 2 ? [52, 30, 18] : [60, 35, 21];
      for (var y = 0; y < FLOOR; y++) {
        var n = hash(x, y) * 10 - 5;
        var edge = (x % 12 === 0) ? -18 : 0;
        bp(x, y, 'rgb(' + (base[0] + n + edge) + ',' + (base[1] + n + edge) + ',' + (base[2] + n / 2 + edge) + ')');
      }
    }
    // floor: stone tiles
    for (var fy = FLOOR; fy < H; fy++) {
      for (var fx = 0; fx < W; fx++) {
        var row = Math.floor((fy - FLOOR) / 6);
        var off = row % 2 ? 7 : 0;
        var mortar = ((fy - FLOOR) % 6 === 0) || ((fx + off) % 14 === 0);
        var v = 38 + hash(fx, fy) * 8;
        bp(fx, fy, mortar ? '#160c07' : 'rgb(' + (v + 6) + ',' + (v - 6) + ',' + (v - 14) + ')');
      }
    }
    // shelf / workbench left
    br(36, 84, 52, 3, '#5a3418'); br(36, 87, 52, 1, '#2a160a');
    br(40, 88, 3, 22, '#4a2a14'); br(81, 88, 3, 22, '#4a2a14');
    // barrel
    for (var by = 0; by < 16; by++) {
      var bw = 12 + (by > 3 && by < 12 ? 2 : 0);
      br(52 - bw / 2 + 6, 94 + by, bw, 1, by % 7 === 2 ? '#2b2b2b' : '#6b3d1c');
    }
    // anvil on bench
    br(58, 76, 18, 3, '#4a4a52'); br(54, 76, 4, 2, '#4a4a52'); br(62, 79, 9, 3, '#36363c'); br(60, 82, 13, 2, '#2c2c32');
    br(58, 76, 18, 1, '#6e6e78');
    // hammers on wall right
    var hx = [213, 220, 227];
    for (var i = 0; i < hx.length; i++) {
      br(hx[i], 30, 2, 22, '#7a4a24');
      br(hx[i] - 3, 28, 8, 4, '#55555e'); br(hx[i] - 3, 28, 8, 1, '#7a7a85');
    }
    br(208, 26, 25, 2, '#4a2a14');
    // tongs on wall left
    for (var j = 0; j < 3; j++) {
      var tx = 92 + j * 7;
      b.fillStyle = '#3a3a40';
      for (var t = 0; t < 22; t++) { b.fillRect(tx + (t < 6 ? (t >> 1) : 2), 34 + t, 1, 1); b.fillRect(tx + 4 - (t < 6 ? (t >> 1) : 2) + 1, 34 + t, 1, 1); }
    }
    // lantern
    br(115, 38, 6, 1, '#2a2a2a'); br(117, 32, 2, 6, '#2a2a2a');
    br(114, 39, 8, 10, '#2a1a10'); br(115, 40, 6, 8, '#ffcc66'); br(116, 41, 4, 6, '#fff0b0');
    br(114, 49, 8, 1, '#2a2a2a');

    // ---- Forge ----
    var fx0 = 150, fx1 = 206;
    // chimney
    for (var cy = 0; cy < 58; cy++) for (var cx = 170; cx < 188; cx++) {
      var v2 = 70 + hash(cx, cy) * 30;
      bp(cx, cy, 'rgb(' + v2 + ',' + (v2 * 0.45) + ',' + (v2 * 0.25) + ')');
    }
    br(168, 20, 22, 3, '#3a1e10'); br(168, 44, 22, 3, '#3a1e10');
    for (var rv = 0; rv < 5; rv++) { bp(170 + rv * 4, 21, '#d08a4a'); bp(170 + rv * 4, 45, '#d08a4a'); }
    // hood (trapezoid)
    for (var hy = 0; hy < 18; hy++) {
      var half = 12 + Math.round(hy * 1.05) + 6;
      for (var hx2 = 178 - half; hx2 < 178 + half; hx2++) {
        var v3 = 80 + hash(hx2, hy + 58) * 34;
        bp(hx2, 58 + hy, 'rgb(' + v3 + ',' + (v3 * 0.42) + ',' + (v3 * 0.22) + ')');
      }
    }
    br(146, 76, 64, 3, '#3a1e10');
    for (var rv2 = 0; rv2 < 8; rv2++) bp(149 + rv2 * 8, 77, '#d08a4a');
    // G on hood (pixel letter)
    var G = ['.ooooo', 'oo....', 'oo.ooo', 'oo...o', '.ooooo'];
    for (var gy = 0; gy < G.length; gy++) for (var gx = 0; gx < 6; gx++)
      if (G[gy][gx] === 'o') br(175 + gx, 64 + gy, 1, 1, '#ff8a1e');
    // brick body
    for (var y3 = 79; y3 < FLOOR; y3++) {
      for (var x3 = fx0; x3 < fx1; x3++) {
        var rowb = Math.floor((y3 - 79) / 4);
        var offb = rowb % 2 ? 4 : 0;
        var mort = ((y3 - 79) % 4 === 3) || ((x3 - fx0 + offb) % 8 === 7);
        var v4 = 120 + hash(x3, y3) * 40;
        bp(x3, y3, mort ? '#2a120a' : 'rgb(' + v4 + ',' + (v4 * 0.45) + ',' + (v4 * 0.28) + ')');
      }
    }
    // base step
    for (var y4 = 104; y4 < FLOOR; y4++) for (var x4 = 146; x4 < 210; x4++) {
      var mort2 = ((y4 - 104) % 3 === 2) || ((x4 + (y4 > 106 ? 5 : 0)) % 10 === 0);
      var v5 = 105 + hash(x4, y4) * 40;
      bp(x4, y4, mort2 ? '#2a120a' : 'rgb(' + v5 + ',' + (v5 * 0.45) + ',' + (v5 * 0.28) + ')');
    }
  })();

  var OPEN = { x: 162, y: 83, w: 32, h: 19 }; // fire opening

  function inArch(x, y) {
    // rounded top
    var cx = OPEN.x + OPEN.w / 2, r = OPEN.w / 2;
    if (y < OPEN.y + 6) {
      var dy = (OPEN.y + 6) - y, dx = x + 0.5 - cx;
      return dx * dx + dy * dy <= r * r * 0.42;
    }
    return x >= OPEN.x && x < OPEN.x + OPEN.w && y < OPEN.y + OPEN.h;
  }

  /* ---------- Fire ---------- */
  var FIRE_COLS = ['#5a0e02', '#a51f02', '#e64a05', '#ff8a1e', '#ffc24a', '#fff1a8'];
  function drawFireInterior(t, intensity) {
    // dark cavity
    for (var y = OPEN.y - 2; y < OPEN.y + OPEN.h; y++)
      for (var x = OPEN.x; x < OPEN.x + OPEN.w; x++)
        if (inArch(x, y)) px(x, y, '#1a0703');
  }
  function drawFlames(t, intensity, front) {
    var baseY = OPEN.y + OPEN.h - 3;
    for (var x = OPEN.x + 1; x < OPEN.x + OPEN.w - 1; x++) {
      var col = x - OPEN.x;
      var hgt = (6 + 5 * Math.sin(col * 0.7 + t * 9) + 4 * Math.sin(col * 1.9 - t * 13) + hash(col, Math.floor(t * 12)) * 4) * intensity;
      if (front) hgt *= 0.45;
      for (var h = 0; h < hgt; h++) {
        var y = baseY - h;
        if (!inArch(x, y)) continue;
        var k = 1 - h / Math.max(hgt, 1);
        var ci = Math.min(FIRE_COLS.length - 1, Math.floor(k * (FIRE_COLS.length - 0.01) + (front ? 0 : 0)));
        if (front && ci < 2) continue;
        px(x, y, FIRE_COLS[ci]);
      }
    }
    if (!front) {
      // coals
      for (var cx = OPEN.x + 1; cx < OPEN.x + OPEN.w - 1; cx++) {
        for (var cy = baseY; cy < OPEN.y + OPEN.h; cy++) {
          var n = hash(cx, cy + Math.floor(t * 4));
          px(cx, cy, n > 0.7 ? '#ffb347' : n > 0.35 ? '#c2410c' : '#3a0f04');
        }
      }
    }
  }

  /* ---------- Particles ---------- */
  var sparks = [];
  function emitSparks(n, x, y, spread, up) {
    for (var i = 0; i < n; i++) {
      sparks.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * spread,
        vy: -Math.random() * up - 4,
        life: 0.6 + Math.random() * 0.9
      });
    }
  }
  function updateSparks(dt) {
    for (var i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      s.vy += 28 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      px(s.x, s.y, s.life > 0.7 ? '#fff1a8' : s.life > 0.35 ? '#ffb347' : '#e64a05');
    }
  }

  /* ---------- Items held in the tongs ---------- */
  function heatColor(h) { // 0 cold steel -> 1 white-hot
    var stops = [[120, 124, 134], [170, 40, 10], [235, 90, 10], [255, 170, 40], [255, 236, 160]];
    var f = Math.max(0, Math.min(0.999, h)) * (stops.length - 1);
    var i = Math.floor(f), m = f - i, a = stops[i], b2 = stops[i + 1];
    return 'rgb(' + Math.round(a[0] + (b2[0] - a[0]) * m) + ',' + Math.round(a[1] + (b2[1] - a[1]) * m) + ',' + Math.round(a[2] + (b2[2] - a[2]) * m) + ')';
  }

  // Tongs from hand (hx,hy) at angle; returns tip
  function drawTongs(hx, hy, ang, len) {
    var tx = hx + Math.cos(ang) * len, ty = hy + Math.sin(ang) * len;
    var nx = -Math.sin(ang), ny = Math.cos(ang);
    line(hx, hy, tx + nx, ty + ny, '#2a2a30');
    line(hx, hy - 1, tx - nx, ty - ny, '#55555e');
    return { x: tx, y: ty };
  }
  function drawBar(tip, ang, heat) {
    var len = 9, c = heatColor(heat);
    var ex = tip.x + Math.cos(ang) * len, ey = tip.y + Math.sin(ang) * len;
    line(tip.x, tip.y - 1, ex, ey - 1, c, 2);
    if (heat < 0.2) line(tip.x, tip.y - 1, ex, ey - 1, '#9a9ea8');
  }
  function drawSword(tip, ang, heat, t) {
    var dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
    // grip (held by tongs at tip) then guard then blade
    var gx0 = tip.x - dx * 3, gy0 = tip.y - dy * 3;
    line(gx0, gy0, tip.x + dx * 2, tip.y + dy * 2, '#5a3418', 1);
    px(gx0 - dx, gy0 - dy, '#e0aa40'); // pommel
    var gx = tip.x + dx * 3, gy = tip.y + dy * 3;
    line(gx + nx * 3, gy + ny * 3, gx - nx * 3, gy - ny * 3, '#e0aa40', 1); // guard
    var bl = 22;
    var bx = gx + dx * bl, by = gy + dy * bl;
    var c = heatColor(heat);
    line(gx + dx, gy + dy, bx, by, c, 2);
    // bright edge
    line(gx + dx * 2, gy + dy * 2, bx - dx, by - dy, heatColor(Math.min(1, heat + 0.25)), 1);
    return { x: bx, y: by };
  }

  /* ---------- Smith ---------- */
  function drawArm(sx, sy, hx, hy) {
    line(sx, sy, (sx + hx) / 2, (sy + hy) / 2, C.t, 2);
    line((sx + hx) / 2, (sy + hy) / 2, hx, hy, C.s, 2);
    px(hx, hy, C.S);
  }
  function drawSmith(x, y, legFrame, bob) {
    drawSprite(HEAD_BODY, x, y + bob);
    drawSprite(LEGS[legFrame], x, y + HEAD_BODY.length);
  }

  /* ---------- Glow overlay ---------- */
  function glow(cx, cy, r, alpha) {
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,140,40,' + alpha + ')');
    g.addColorStop(1, 'rgba(255,90,10,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- Timeline ---------- */
  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); }
  function seg(t, a, b) { return ease((t - a) / (b - a)); }

  var SMITH_Y = FLOOR - HEAD_BODY.length - 5;
  var SMITH_STOP = 128;

  function render(t, dt, playing) {
    ctx.drawImage(bg, 0, 0);

    // fire intensity over time
    var inten = 0.8;
    if (playing) {
      if (t > 3.0 && t < 5.4) inten = 0.8 + 0.6 * Math.sin(Math.min(1, (t - 3.0) / 0.6) * Math.PI / 2);
      if (t >= 5.4) inten = 1.4 - 0.5 * seg(t, 5.4, 6.4);
    }
    drawFireInterior(t, inten);
    drawFlames(t, inten, false);

    var itemTip = null, swordEnd = null;
    if (playing) {
      // walking
      var walkP = Math.min(1, t / 2.2);
      var sx = 24 + (SMITH_STOP - 24) * walkP;
      var walking = t < 2.2;
      var legFrame = walking ? [1, 2, 0, 2][Math.floor(t * 8) % 4] : 0;
      var bob = walking && (Math.floor(t * 8) % 2) ? 1 : 0;

      // arm reach: 0 = rest at chest, 1 = fully into forge
      var reach = 0;
      if (t > 2.3) reach = seg(t, 2.3, 3.1);
      if (t > 5.0) reach = 1 - seg(t, 5.0, 5.9);
      var raise = seg(t, 6.0, 6.8);
      var pump = (t > 3.1 && t < 5.0) ? Math.round(Math.sin((t - 3.1) * 10)) : 0;

      var shoulderX = sx + 10, shoulderY = SMITH_Y + 13 + bob;
      var handX = shoulderX + 3 + reach * 6, handY = shoulderY + 5 - reach * 2 + pump;
      var ang = -0.12 - raise * (Math.PI / 2 - 0.12) * 1.0;
      if (raise > 0) { handX = shoulderX + 3 - raise * 1; handY = shoulderY + 4 - raise * 12; }

      var heat = 0;
      if (t > 3.1) heat = seg(t, 3.1, 5.0);
      var isSword = t > 4.6; // transformed while hidden in the fire

      drawSmith(sx, SMITH_Y, legFrame, bob);
      var tongLen = 18 - raise * 10;
      // item drawn before front flames so it sinks into the fire
      var tip = drawTongs(handX, handY, ang, tongLen);
      itemTip = tip;
      if (isSword) swordEnd = drawSword(tip, ang, raise > 0 ? Math.max(0.55, heat - raise * 0.35) : heat, t);
      else drawBar(tip, ang, heat);
      drawArm(shoulderX, shoulderY, handX, handY);
      // second (near) arm, slightly offset
      drawArm(shoulderX - 2, shoulderY + 1, handX - 1, handY + 1);

      // sparks triggers
      if (t > 3.0 && t < 5.0 && Math.random() < 0.5) emitSparks(1, OPEN.x + OPEN.w / 2 + (Math.random() - 0.5) * 20, OPEN.y + 6, 30, 30);
      if (t > 5.0 && t < 5.9 && Math.random() < 0.6 && itemTip) emitSparks(2, itemTip.x + 10, itemTip.y, 40, 20);
      if (t > 6.6 && t < 7.4 && Math.random() < 0.8 && swordEnd) emitSparks(3, swordEnd.x, swordEnd.y, 60, 30);
    } else if (Math.random() < 0.15) {
      emitSparks(1, OPEN.x + OPEN.w / 2 + (Math.random() - 0.5) * 20, OPEN.y + 4, 20, 20);
    }

    drawFlames(t, inten, true);
    // ambient fire glow + lantern glow
    glow(OPEN.x + OPEN.w / 2, OPEN.y + 10, 46 + inten * 16 + Math.sin(t * 7) * 2, 0.18 + inten * 0.1);
    glow(118, 44, 22, 0.16);
    updateSparks(dt);

    // sword shine
    if (playing && swordEnd && t > 6.7) {
      var p = (t * 6) % 2 < 1 ? 1 : 0;
      var sxp = swordEnd.x, syp = swordEnd.y - 1;
      var star = '#fff8d8';
      px(sxp, syp - 2 - p, star); px(sxp, syp + 2 + p, star); px(sxp - 2 - p, syp, star); px(sxp + 2 + p, syp, star); px(sxp, syp, '#ffffff');
      glow(sxp, syp, 26, 0.22 + 0.08 * p);
    }

    // dim for the title card
    if (playing && t > 7.4) {
      ctx.fillStyle = 'rgba(10,6,4,' + (0.55 * seg(t, 7.4, 8.2)) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    out.drawImage(scene, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0, 0, VIEW.w, VIEW.h);
  }

  /* ---------- Audio: NES-style chip rendered by chiptune.js ---------- */
  var actx = null, master = null, muted = false, pcm = null;
  function startAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !window.GForgeChip) return;
      actx = new AC();
      if (actx.state === 'suspended') actx.resume();
      var sr = 44100;
      if (!pcm) pcm = window.GForgeChip.render(sr);
      var buf = actx.createBuffer(1, pcm.length, sr);
      buf.getChannelData(0).set(pcm);
      var src = actx.createBufferSource();
      src.buffer = buf;
      master = actx.createGain();
      master.gain.value = muted ? 0 : 0.85;
      src.connect(master); master.connect(actx.destination);
      src.start(actx.currentTime + 0.02);
    } catch (e) { /* sound is optional */ }
  }

  // pre-render the soundtrack while the visitor looks at the start screen
  setTimeout(function () { try { if (!pcm && window.GForgeChip) pcm = window.GForgeChip.render(44100); } catch (e) {} }, 400);

  /* ---------- Loop & control ---------- */
  var playing = false, playStart = 0, last = performance.now(), idleT = 0, finished = false, rafId = 0;
  var titleShown = false;

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    var t;
    if (playing) {
      t = (now - playStart) / 1000;
      if (window.__gforgeSeek != null) t = window.__gforgeSeek; // test hook
      if (t > 7.6 && !titleShown) { titleShown = true; overlay.classList.add('show-title'); }
      if (t > DURATION) { enterSite(); return; }
    } else {
      idleT += dt; t = idleT;
    }
    render(t, dt, playing);
    rafId = requestAnimationFrame(frame);
  }

  function begin() {
    if (playing) return;
    playing = true;
    overlay.classList.add('playing');
    playStart = performance.now();
    sparks.length = 0;
    startAudio();
    if (enterBtn) setTimeout(function () { enterBtn.focus({ preventScroll: true }); }, 8000);
  }

  function enterSite() {
    if (finished) return;
    finished = true;
    try { sessionStorage.setItem(STORAGE_KEY, '1'); } catch (e) {}
    if (master && actx) {
      try { master.gain.setTargetAtTime(0, actx.currentTime, 0.15); setTimeout(function () { actx.close(); }, 800); } catch (e) {}
    }
    overlay.classList.add('leaving');
    document.documentElement.classList.remove('intro-active');
    setTimeout(function () {
      cancelAnimationFrame(rafId);
      overlay.hidden = true;
      var main = document.getElementById('top');
      if (main) main.focus({ preventScroll: true });
    }, 700);
  }

  function setMuted(m) {
    muted = m;
    muteBtn.setAttribute('aria-pressed', String(m));
    muteBtn.textContent = m ? 'SOUND: OFF' : 'SOUND: ON';
    if (master && actx) master.gain.setTargetAtTime(m ? 0 : 0.85, actx.currentTime, 0.02);
  }

  // Skip intro automatically if already seen this session (unless ?intro)
  var forced = /[?&]intro\b/.test(location.search);
  var seen = false;
  try { seen = sessionStorage.getItem(STORAGE_KEY) === '1'; } catch (e) {}
  if (seen && !forced) {
    overlay.hidden = true;
    document.documentElement.classList.remove('intro-active');
  } else {
    rafId = requestAnimationFrame(frame);
  }

  startBtn.addEventListener('click', begin);
  skipBtn.addEventListener('click', enterSite);
  if (enterBtn) enterBtn.addEventListener('click', enterSite);
  muteBtn.addEventListener('click', function () { setMuted(!muted); });
  document.addEventListener('keydown', function (e) {
    if (overlay.hidden || finished) return;
    if (e.key === 'Escape') { e.preventDefault(); enterSite(); }
    else if (!playing && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); begin(); }
  });

  // "Replay intro" link in the footer
  window.GForgeReplayIntro = function () {
    try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) {}
    location.href = location.pathname + '?intro';
  };
})();
