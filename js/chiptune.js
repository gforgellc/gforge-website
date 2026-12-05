/* GForge chiptune: a tiny NES-style sound chip emulation.
   Four channels like the NES APU: two pulse waves (12.5/25/50% duty, 4-bit volume),
   a 4-bit stepped triangle bass, and an LFSR noise channel (long + short "metallic" mode).
   The whole intro soundtrack is rendered to raw PCM, mixed with the NES's
   non-linear mixer, then played back as one buffer. Works in the browser and in Node. */
(function (root) {
  'use strict';

  var CPU = 1789773;
  var NOISE_PERIODS = [4, 8, 16, 32, 64, 96, 128, 160, 202, 254, 380, 508, 762, 1016, 2034, 4068];
  var DUTY = {
    12: [0, 1, 0, 0, 0, 0, 0, 0],
    25: [0, 1, 1, 0, 0, 0, 0, 0],
    50: [0, 1, 1, 1, 1, 0, 0, 0]
  };
  var TRI = [];
  for (var i = 15; i >= 0; i--) TRI.push(i);
  for (var j = 0; j <= 15; j++) TRI.push(j);

  function hz(name) {
    var m = /^([A-G])(#|b)?(\d)$/.exec(name);
    var idx = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (parseInt(m[3], 10) - 4) * 12;
    return 440 * Math.pow(2, idx / 12);
  }

  // deterministic random so every render is identical
  var seed = 1337;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

  /* ---------------- The score ----------------
     p1/p2: pulse  {t, d, f, f2(sweep end), duty, vol, decay(vol/sec), arp:[semitones], arpHz, vib}
     tri:          {t, d, f, f2}
     noi:          {t, d, p(period idx), p2(sweep end idx), short, vol, decay}            */
  function score() {
    var ev = { p1: [], p2: [], tri: [], noi: [] };
    function P1(t, d, n, o) { ev.p1.push(Object.assign({ t: t, d: d, f: typeof n === 'string' ? hz(n) : n, duty: 25, vol: 10, decay: 0 }, o || {})); }
    function P2(t, d, n, o) { ev.p2.push(Object.assign({ t: t, d: d, f: typeof n === 'string' ? hz(n) : n, duty: 12, vol: 7, decay: 0 }, o || {})); }
    function T(t, d, n, o) { ev.tri.push(Object.assign({ t: t, d: d, f: typeof n === 'string' ? hz(n) : n }, o || {})); }
    function N(t, d, p, o) { ev.noi.push(Object.assign({ t: t, d: d, p: p, short: false, vol: 10, decay: 0 }, o || {})); }

    var s = 0.125; // one 16th note at 120 bpm

    /* 1) Walk-in theme, 0.0 - 2.25s (A minor, bouncy) */
    var lead = [['A4', 0, 1], ['C5', 2, 1], ['E5', 3, 1], ['D5', 4, 1], ['C5', 5, 1], ['A4', 6, 2],
                ['G4', 8, 1], ['A4', 9, 1], ['C5', 10, 1], ['D5', 11, 1], ['E5', 12, 1], ['D5', 13, 1],
                ['E5', 14, 1], ['G5', 15, 1], ['A5', 16, 2]];
    lead.forEach(function (n) { P1(n[1] * s, n[2] * s - 0.02, n[0], { duty: 25, vol: 11, decay: 14 }); });
    var bass = ['A2', 'A3', 'A2', 'A3', 'F2', 'F3', 'F2', 'F3', 'G2', 'G3', 'G2', 'G3', 'E2', 'E3', 'E2', 'E3', 'A2', 'A3'];
    bass.forEach(function (n, k) { T(k * s, s * 0.7, n); });
    // classic fast-arpeggio chords on pulse 2
    [['A3', [0, 3, 7]], ['F3', [0, 4, 7]], ['G3', [0, 4, 7]], ['E3', [0, 4, 7]]].forEach(function (c, k) {
      P2(k * 4 * s + s, 2 * s, c[0], { arp: c[1], arpHz: 30, vol: 6, decay: 6 });
    });
    // footsteps (low noise thump) + hats
    for (var f = 0; f < 9; f++) {
      N(f * 2 * s, 0.07, 11, { vol: 12, decay: 160 });
      N(f * 2 * s + s, 0.03, 1, { short: false, vol: 5, decay: 160 });
    }

    /* 2) Push metal into the forge, 2.3 - 3.1s */
    P1(2.3, 0.75, 180, { f2: 720, duty: 50, vol: 9, decay: 4 });
    N(2.3, 0.8, 9, { p2: 3, vol: 9, decay: 6 });        // whoosh (noise pitch sweeps up)
    T(2.3, 0.75, 'A1', { f2: hz('A2') });
    P2(2.95, 0.15, 'A5', { duty: 12, vol: 9, decay: 50 }); // "tink" of metal on coals
    N(2.95, 0.15, 2, { short: true, vol: 11, decay: 70 });

    /* 3) Heating, 3.1 - 5.0s: rising arpeggios, heartbeat bass, crackles */
    var roots = ['A3', 'C4', 'E4', 'A4'];
    roots.forEach(function (r, k) { P2(3.1 + k * 0.475, 0.47, r, { arp: [0, 3, 7, 12], arpHz: 30, vol: 9, decay: 2, duty: 25 }); });
    for (var c = 0; c < 15; c++) P1(3.1 + c * s, s - 0.02, hz('A3') * Math.pow(2, c / 12), { duty: 50, vol: 10, decay: 24 });
    for (var b = 0; b < 8; b++) T(3.1 + b * 0.25, 0.14, b % 2 ? 'E2' : 'A1');
    for (var cr = 0; cr < 22; cr++) {
      var tt = 3.1 + rnd() * 1.9;
      N(tt, 0.04, 2 + Math.floor(rnd() * 4), { short: rnd() < 0.4, vol: 6 + Math.floor(rnd() * 6), decay: 220 });
    }
    // roar of the fire as it flares (long noise, low)
    N(3.1, 0.1, 12, { vol: 6, decay: 20 });

    /* 4) Pull out the blade, 5.0 - 5.9s */
    P1(5.0, 0.7, 'E4', { f2: hz('E6'), duty: 25, vol: 10, decay: 6 });
    N(5.0, 0.9, 1, { short: true, vol: 8, decay: 8 });   // sizzle (metallic short-mode noise)
    T(5.0, 0.8, 'E2', { f2: hz('E3') });
    P2(5.0, 0.8, 'E4', { arp: [0, 4, 7, 11], arpHz: 30, vol: 6, decay: 4 });

    // suspense trill while he lifts the blade
    for (var q = 0; q < 4; q++) P2(5.9 + q * 0.125, 0.11, q % 2 ? 'F5' : 'E5', { duty: 12, vol: 6 + q, decay: 10 });
    N(5.9, 0.5, 13, { vol: 5, decay: 4 });

    /* 5) SHING! 6.4s */
    P1(6.4, 0.3, 'A6', { f2: hz('A7'), duty: 12, vol: 13, decay: 30 });
    P2(6.4, 0.38, 'C6', { arp: [0, 4, 7, 12], arpHz: 60, vol: 9, decay: 18 });
    N(6.4, 0.2, 0, { short: true, vol: 9, decay: 45 });

    /* 6) Fanfare + anvil clanks, 6.8 - 9.3s (C major) */
    var fan = [['C5', 6.8, 0.13], ['E5', 6.95, 0.13], ['G5', 7.1, 0.13], ['C6', 7.25, 0.55], ['G5', 7.85, 0.13], ['C6', 8.0, 1.2]];
    fan.forEach(function (n) { P1(n[1], n[2], n[0], { duty: 50, vol: 12, decay: n[2] > 1 ? 7 : 4, vib: n[2] > 1 }); });
    var har = [['E4', 6.8, 0.13], ['G4', 6.95, 0.13], ['C5', 7.1, 0.13], ['E5', 7.25, 0.55], ['D5', 7.85, 0.13], ['E5', 8.0, 1.2]];
    har.forEach(function (n) { P2(n[1], n[2], n[0], { duty: 25, vol: 8, decay: n[2] > 1 ? 6 : 4 }); });
    T(6.8, 0.4, 'C3'); T(7.25, 0.5, 'G2'); T(7.85, 0.14, 'G2'); T(8.0, 1.15, 'C3');
    N(6.8, 0.1, 9, { vol: 13, decay: 120 });               // kick
    N(7.1, 0.12, 5, { vol: 10, decay: 80 });               // snare
    N(7.25, 0.3, 3, { short: true, vol: 14, decay: 45 });  // CLANK
    N(7.85, 0.12, 5, { vol: 10, decay: 80 });
    N(8.0, 0.4, 3, { short: true, vol: 14, decay: 35 });   // CLANK
    // final sparkle arpeggio
    P2(9.2, 0.6, 'C6', { arp: [0, 4, 7, 12], arpHz: 30, vol: 6, decay: 10, duty: 12 });
    return ev;
  }

  /* ---------------- Rendering ---------------- */
  function render(sr) {
    sr = sr || 44100;
    seed = 1337;
    var ev = score();
    var len = Math.ceil(10.2 * sr);
    var p1 = new Float32Array(len), p2 = new Float32Array(len), tr = new Float32Array(len), nz = new Float32Array(len);

    function vol4(e, dt) { // 4-bit volume with linear decay, quantised like the NES envelope
      return Math.max(0, Math.round(e.vol - (e.decay || 0) * dt));
    }

    function renderPulse(list, out) {
      var phase = 0;
      list.forEach(function (e) {
        var a = Math.floor(e.t * sr), n = Math.floor(e.d * sr), seq = DUTY[e.duty || 50];
        for (var k = 0; k < n && a + k < len; k++) {
          var dt = k / sr, f = e.f;
          if (e.f2) f = e.f * Math.pow(e.f2 / e.f, dt / e.d);
          if (e.arp) f *= Math.pow(2, e.arp[Math.floor(dt * e.arpHz) % e.arp.length] / 12);
          if (e.vib && dt > 0.25) f *= 1 + 0.012 * (Math.floor(dt * 12) % 2 ? 1 : -1);
          // NES timers are integer periods: quantise the pitch like the hardware does
          var period = Math.max(8, Math.round(CPU / (16 * f)) - 1);
          f = CPU / (16 * (period + 1));
          phase = (phase + f / sr) % 1;
          out[a + k] = seq[Math.floor(phase * 8)] * vol4(e, dt);
        }
      });
    }
    renderPulse(ev.p1, p1);
    renderPulse(ev.p2, p2);

    var tphase = 0, lastTri = 0;
        ev.tri.forEach(function (e) {
      var a = Math.floor(e.t * sr), n = Math.floor(e.d * sr);
      for (var k = 0; k < n && a + k < len; k++) {
        var dt = k / sr, f = e.f2 ? e.f * Math.pow(e.f2 / e.f, dt / e.d) : e.f;
        var period = Math.round(CPU / (32 * f)) - 1;
        f = CPU / (32 * (period + 1));
        tphase = (tphase + f / sr) % 1;
        lastTri = TRI[Math.floor(tphase * 32)];
        tr[a + k] = lastTri;
      }
    });
    // a silenced NES triangle holds its last step instead of dropping to 0
    for (var x = 1; x < len; x++) if (tr[x] === 0 && tr[x - 1] !== 0 && !isTriActive(x)) tr[x] = tr[x - 1];
    function isTriActive(xx) {
      var t = xx / sr;
      for (var q = 0; q < ev.tri.length; q++) if (t >= ev.tri[q].t && t < ev.tri[q].t + ev.tri[q].d) return true;
      return false;
    }

    var lfsr = 1;
    ev.noi.forEach(function (e) {
      var a = Math.floor(e.t * sr), n = Math.floor(e.d * sr), acc = 0;
      for (var k = 0; k < n && a + k < len; k++) {
        var dt = k / sr;
        var pi = e.p2 != null ? Math.round(e.p + (e.p2 - e.p) * dt / e.d) : e.p;
        acc += (CPU / NOISE_PERIODS[pi]) / sr;
        while (acc >= 1) {
          acc -= 1;
          var bit = (lfsr & 1) ^ ((lfsr >> (e.short ? 6 : 1)) & 1);
          lfsr = (lfsr >> 1) | (bit << 14);
        }
        nz[a + k] = (lfsr & 1) ? 0 : vol4(e, dt);
      }
    });

    // NES non-linear mixer + the console's output high-pass (~90 Hz) to remove DC
    var mix = new Float32Array(len);
    var hpA = Math.exp(-2 * Math.PI * 90 / sr), prevIn = 0, prevOut = 0;
    for (var m = 0; m < len; m++) {
      var ps = p1[m] + p2[m];
      var pulseOut = ps ? 95.88 / (8128 / ps + 100) : 0;
      var tndIn = tr[m] / 8227 + nz[m] / 12241;
      var tndOut = tndIn ? 159.79 / (1 / tndIn + 100) : 0;
      var v = pulseOut + tndOut;
      var o = hpA * (prevOut + v - prevIn);
      prevIn = v; prevOut = o;
      mix[m] = o * 1.9;
    }
    // fade the tail
    var fade = Math.floor(0.3 * sr);
    for (var z = 0; z < fade; z++) mix[len - 1 - z] *= z / fade;
    return mix;
  }

  var api = { render: render, duration: 10.2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GForgeChip = api;
})(typeof window !== 'undefined' ? window : this);
