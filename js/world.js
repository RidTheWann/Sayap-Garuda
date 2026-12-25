'use strict';
/* Dunia: jalur berkelok, pembuatan pulau per potongan, pola rintangan, dan tabrakan.
   Semua posisi permainan memakai koordinat jalur (s, ox, oy): s = jarak tempuh, ox = geser kanan, oy = tinggi. */

const PATH = {
  c: 38 * Math.sin(1.7),
  x(s) { return 70 * Math.sin(s * 0.0019) + 38 * Math.sin(s * 0.0043 + 1.7) - this.c; },
  dx(s) { return 0.133 * Math.cos(s * 0.0019) + 0.1634 * Math.cos(s * 0.0043 + 1.7); },
  yaw(s) { return -Math.atan(this.dx(s)); },
};
const HALF = 25, YMIN = 2.1, YMAX = 40; /* batas koridor terbang */
const CH = 130, AHEAD = 1400, BEHIND = 60;
const GATE_T = (() => { const a = []; let y = 2.7, w = 8.8, d = 3.5, h = 6.6; for (let i = 0; i < 6; i++) { a.push([y, y + h, w * 1.08, d * 1.08]); y += h; w *= 0.775; d *= 0.83; h *= 0.79; } a.push([y, y + 4.4, w * 0.7, d * 0.6]); return a; })();
const GATE_H = 27;

const W = {
  st: [], free: [], gems: [], gfree: [], next: 0, rnd: RNG(77), last: [], lift: 0, chunks: [], falls: 0,
  reset(s, seed) {
    for (const o of this.st) this.free.push(o); this.st.length = 0; for (const g of this.gems) this.gfree.push(g); this.gems.length = 0;
    this.rnd = RNG(seed); this.next = Math.floor(s / CH) * CH - CH; this.last.length = 0; this.chunks.length = 0;
  },
  add(kind, mesh, s, ox, yaw, sc, near) {
    const o = this.free.pop() || {}; o.kind = kind; o.mesh = mesh; o.s = s; o.ox = ox; o.x = PATH.x(s) + ox; o.z = -s; o.yaw = yaw; o.sc = sc; o.c = Math.cos(yaw); o.n = Math.sin(yaw); o.seed = this.rnd(); o.near = near; o.done = false; o.min = 99; o.rise = 1; o.side = 0; o.gap = 0; o.on = 0; o.fall = 0; o.fy = 0; o.fx = 0; o.fz = 0; o.gx = 0; o.gz = 0; o.fw = 0;
    if (kind === 'tower') { const R = mesh.R * sc; this.last.push(o.x, o.z, R); if (this.last.length > 90) this.last.splice(0, 3); }
    this.st.push(o); return o;
  },
  freeAt(x, z, r) { const L = this.last; for (let i = 0; i < L.length; i += 3) if (Math.hypot(L[i] - x, L[i + 1] - z) < (L[i + 2] + r) * 1.05 + 4) return false; return true; },
  gem(s, ox, oy) { if (this.gems.length > 260) return; const g = this.gfree.pop() || {}; g.s = s; g.ox = ox; g.oy = oy; g.x = PATH.x(s) + ox; g.z = -s; g.t = this.rnd() * 6; g.pull = 0; this.gems.push(g); },
  /* deretan permata yang menuntun jalur aman */
  line(s, n, x0, y0, x1, y1, amp, gap = 9) { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; this.gem(s + i * gap, clamp(lerp(x0, x1, smooth(0, 1, t)) + Math.sin(t * Math.PI) * amp, -HALF + 1, HALF - 1), clamp(lerp(y0, y1, smooth(0, 1, t)), 3, YMAX - 3)); } },
  scenery(s) {
    const r = this.rnd, T = k => R.meshes['tower' + k];
    for (const sd of [-1, 1]) {
      const n = 1 + (r() < 0.55 ? 1 : 0);
      for (let i = 0; i < n; i++) { const k = [0, 1, 2, 4, 0, 2, 5][(r() * 7) | 0], sc = lerp(0.82, 1.28, r()), rr = T(k).R * sc, ox = sd * (HALF + rr * 1.25 + 10 + r() * r() * 60), ss = s + r() * CH, x = PATH.x(ss) + ox, z = -ss; if (!this.freeAt(x, z, rr)) continue; const o = this.add('tower', T(k), ss, ox, r() * TAU, sc, false); if ((k === 2 || k === 4 || k === 0) && r() < 0.42 && Math.abs(ox) < 100) this.waterfall(o, sd); }
      if (r() < 0.75) { const k = [1, 4, 2, 3, 4][(r() * 5) | 0], sc = lerp(1.0, 1.55, r()), rr = T(k).R * sc, ox = sd * (125 + r() * 130), ss = s + r() * CH, x = PATH.x(ss) + ox; if (this.freeAt(x, -ss, rr)) this.add('tower', T(k), ss, ox, r() * TAU, sc, false); }
      if (r() < 0.42) { const k = r() < 0.5 ? 3 : 4, sc = lerp(1.4, 2.2, r()), ox = sd * (300 + r() * 260), ss = s + r() * CH; if (this.freeAt(PATH.x(ss) + ox, -ss, T(k).R * sc)) this.add('tower', T(k), ss, ox, r() * TAU, sc, false); }
    }
    if (r() < 0.24) { const sd = r() < 0.5 ? -1 : 1, ox = sd * (46 + r() * 34), ss = s + r() * CH, x = PATH.x(ss) + ox; if (this.freeAt(x, -ss, 12)) { this.add('meru', R.meshes.meru, ss, ox, PATH.yaw(ss) + (r() < 0.5 ? 0 : 0.785), lerp(0.85, 1.35, r()), false); this.last.push(x, -ss, 14); } }
  },
  waterfall(o, sd) { /* sisi yang menghadap pemain datang */
    const a = Math.atan2(1, -sd * 0.75), la = a + o.yaw, m = o.mesh, y1 = m.H * (0.66 + this.rnd() * 0.12), rt = towerRadius(m, y1, la) * o.sc, rb = Math.max(towerRadius(m, 5, la), towerRadius(m, 1, la)) * o.sc; o.fall = 0.65 + this.rnd() * 0.3; o.fy = y1 * o.sc; o.fx = Math.cos(a) * (rt + 0.4); o.fz = Math.sin(a) * (rt + 0.4); o.gx = Math.cos(a) * (Math.max(rb, rt) + 2.2); o.gz = Math.sin(a) * (Math.max(rb, rt) + 2.2); o.fw = (2.2 + this.rnd() * 2.6) * o.sc; },
  small(s, ox, sc, near = true) { const k = this.rnd() < 0.62 ? 5 : 0; return this.add('tower', R.meshes['tower' + k], s, ox, this.rnd() * TAU, k === 5 ? sc * 1.15 : sc * 0.62, near); },
  gate(s, ox, gap) { for (const k of [-1, 1]) { const o = this.add('gate', k > 0 ? R.meshes.gateR : R.meshes.gateL, s, ox + k * gap, 0, 1, k > 0); o.side = k; o.gap = gap; o.yaw = PATH.yaw(s); o.c = Math.cos(o.yaw); o.n = Math.sin(o.yaw); o.x = PATH.x(s) + ox + k * gap * o.c; o.z = -s - k * gap * o.n; o.cx = PATH.x(s) + ox; o.cox = ox; o.on = 1; } this.last.push(PATH.x(s) + ox - 14, -s, 13, PATH.x(s) + ox + 14, -s, 13); },
  arch(s, ox, sc) { const o = this.add('arch', R.meshes.arch, s, ox, PATH.yaw(s), sc, true); o.on = 1; this.last.push(o.x - 27 * sc, o.z, 13 * sc, o.x + 27 * sc, o.z, 13 * sc); return o; },
  /* satu potongan jalur */
  chunk(s, pat, lv, bare) {
    const r = this.rnd, sg = () => r() < 0.5 ? -1 : 1; if (!bare) { this.chunks.push(s, pat === 'open' ? 1 : 0); if (this.chunks.length > 60) this.chunks.splice(0, 2); }
    const gap = clamp(8.8 - lv * 0.35, 6.6, 9);
    switch (pat) {
      case 'open': if (r() < 0.6) { const y = 6 + r() * 16, x = (r() - 0.5) * 30; this.line(s + 10, 9, x, y, (r() - 0.5) * 30, 5 + r() * 18, (r() - 0.5) * 20); } break;
      case 'gerbang': { const x = lv < 0 ? 0 : (r() - 0.5) * 26; this.gate(s + 80, x, gap); this.line(s + 26, 6, x * 0.4, 14, x, 12, 0); this.line(s + 90, 4, x, 12, x, 13, 0); break; }
      case 'gerbang2': { const x = sg() * (6 + r() * 8); this.gate(s + 32, x, gap); this.gate(s + 112, -x, gap); this.line(s + 40, 8, x, 12, -x, 12, 0); break; }
      case 'lengkung': { const x = lv < 0 ? 0 : (r() - 0.5) * 16; this.arch(s + 74, x, lerp(0.92, 1.1, r())); this.line(s + 20, 10, x * 0.3, 15, x, 9 + r() * 9, 0); break; }
      case 'pilar': { const x = (r() - 0.5) * 20, k = sg(); this.small(s + 70, x, lerp(1.0, 1.35, r())); this.line(s + 30, 9, x * 0.5, 10, x * 0.5, 14, k * 17); break; }
      case 'kembar': { const x = (r() - 0.5) * 18; this.small(s + 66, x - 20, 1.25); this.small(s + 66, x + 20, 1.25); if (Math.abs(x) > 4) this.small(s + 110, x + sg() * 3, 0.9); this.line(s + 36, 7, 0, 12, x, 9 + r() * 10, 0); break; }
      case 'zigzag': { const k = sg(), g = lv > 3 ? 38 : 44; for (let i = 0; i < 3; i++) this.small(s + 16 + i * g, k * (i & 1 ? -1 : 1) * (8 + r() * 5), lerp(0.95, 1.3, r())); for (let i = 0; i < 3; i++) this.line(s + 4 + i * g, 4, -k * (i & 1 ? -1 : 1) * 9, 10 + i * 3, -k * (i & 1 ? -1 : 1) * 11, 11 + i * 3, 0, 8); break; }
      case 'ngarai': { for (let i = 0; i < 4; i++) for (const d of [-1, 1]) { const ss = s + 14 + i * 32 + r() * 8, k = [0, 2, 0, 5][(r() * 4) | 0], m = R.meshes['tower' + k], sc = lerp(0.9, 1.2, r()), ox = d * (17 + m.R * sc + r() * 5); this.add('tower', m, ss, ox, r() * TAU, sc, true); } this.line(s + 10, 13, 0, 8, (r() - 0.5) * 14, 16, (r() - 0.5) * 12); break; }
    }
    if (pat !== 'ngarai' && !bare) this.scenery(s);
  },
  /* setelah boss kalah: pulau baru naik dari laut */
  inject(s0, pats, lv) {
    for (let i = 0; i < this.chunks.length; i += 2) if (this.chunks[i] > s0 && this.chunks[i + 1] === 1) {
      const pat = pats(this.chunks[i]); if (pat === 'open') continue; this.chunks[i + 1] = 0; const from = this.st.length; this.chunk(this.chunks[i], pat, lv, true);
      for (let k = from; k < this.st.length; k++) this.st[k].rise = -0.15 * this.rnd();
    }
  },
  update(s, dt, far) {
    for (let i = this.st.length - 1; i >= 0; i--) { const o = this.st[i]; if (o.s < s - BEHIND - o.mesh.rad * o.sc) { this.free.push(o); this.st[i] = this.st[this.st.length - 1]; this.st.pop(); } else if (o.rise < 1) o.rise = Math.min(1, o.rise + dt / 3.2); }
    for (let i = this.gems.length - 1; i >= 0; i--) if (this.gems[i].s < s - 14) { this.gfree.push(this.gems[i]); this.gems[i] = this.gems[this.gems.length - 1]; this.gems.pop(); }
  },
  /* jarak ke permukaan rintangan terdekat; hasil arah dorong di W.nx, W.ny */
  nx: 0, ny: 0,
  dist(o, x, y, z) {
    const dx = x - o.x, dz = z - o.z;
    if (o.kind === 'tower') { const m = o.mesh, d = Math.hypot(dx, dz); if (d > m.rad * o.sc + 12) return 99; const lx = o.c * dx - o.n * dz, lz = o.n * dx + o.c * dz, y0 = (y + (1 - Math.min(o.rise, 1)) * 60) / o.sc, r = towerRadius(m, y0, Math.atan2(lz, lx)) * o.sc; this.nx = dx / (d || 1); this.ny = 0; if (r <= 0) { const over = (y0 - m.top) * o.sc; return over > 0 ? Math.hypot(over, 0) : d; } return d - r; }
    if (o.kind === 'arch') { const q = o.sc, lx = (o.c * dx - o.n * dz) / q, lz = (o.n * dx + o.c * dz) / q, ly = y / q; if (Math.abs(lz) > 26) return 99; let b = 99; const P = o.mesh.pts; for (let i = 0; i < P.length - 1; i++) { const a = P[i], c = P[i + 1], ax = c[0] - a[0], ay = c[1] - a[1], az = c[2] - a[2], t = clamp(((lx - a[0]) * ax + (ly - a[1]) * ay + (lz - a[2]) * az) / (ax * ax + ay * ay + az * az), 0, 1), ex = lx - a[0] - ax * t, ey = ly - a[1] - ay * t, ez = lz - a[2] - az * t, l = Math.hypot(ex, ey, ez), d = l - lerp(a[3], c[3], t); if (d < b) { b = d; this.nx = ex / (l || 1); this.ny = ey / (l || 1); } } return b * q; }
    if (o.kind === 'gate') { const lx = (o.c * dx - o.n * dz) * o.side, lz = Math.abs(o.n * dx + o.c * dz); if (lz > 14) return 99; let b = 99; for (let i = 0; i < GATE_T.length; i++) { const t = GATE_T[i], ex = Math.max(-lx, lx - t[2], 0), ey = Math.max(t[0] - y, y - t[1], 0), ez = Math.max(lz - t[3], 0), d = Math.hypot(ex, ey, ez) || -Math.min(lx, t[2] - lx); if (d < b) b = d; } if (y < 9) { const ex = Math.max(-lx, lx - 14.8, 0), ey = Math.max(y - (lx > 11.6 ? 7.4 : 9), 0), ez = Math.max(lz - 1.9, 0); b = Math.min(b, Math.hypot(ex, ey, ez) || -0.5); } this.nx = -o.side; this.ny = 0; return b; }
    return 99;
  },
  draw(s, title) {
    const ox = R.org[0], oz = R.org[2], ph = R.time;
    for (let i = 0; i < this.st.length; i++) {
      const o = this.st[i], m = o.mesh, q = o.sc, x = o.x - ox, z = o.z - oz; if (o.rise <= 0) continue; const e = 1 - Math.pow(1 - Math.min(o.rise, 1), 3), y = o.rise < 1 ? -(1 - e) * (m.top || 30) * q * 1.05 : 0;
      TM[0] = q * o.c; TM[1] = 0; TM[2] = q * o.n; TM[3] = x; TM[4] = 0; TM[5] = q; TM[6] = 0; TM[7] = y; TM[8] = -q * o.n; TM[9] = 0; TM[10] = q * o.c; TM[11] = z;
      let cx = x, cz = z; if (o.kind === 'gate') { cx += o.side * 7 * o.c; cz -= o.side * 7 * o.n; }
      addItem(m, o.seed, 0, o.kind === 'gate' && R.look.night > 0.5 ? 1.5 : 0, 0, cx, m.cy * q + y, cz, m.brad * q, 15);
      if (o.kind === 'tower') { addSplat(o.x, o.z, m.R * q * 2.45, 0, 0.335, e); if (o.rise < 1) addSplat(o.x, o.z, m.R * q * 1.7, 1, 0, 1.4 * (1 - e) + 0.4); }
      else if (o.kind === 'arch') { for (const k of [-1, 1]) addSplat(o.x + k * 27 * q * o.c, o.z - k * 27 * q * o.n, 31 * q, 0, 0.34, e); }
      else if (o.kind === 'gate') { addSplat(o.x + o.side * 4 * o.c, o.z, 24, 0, 0.36, 1); addSplat(o.x + o.side * 13 * o.c, o.z, 24, 0, 0.36, 1); if (o.side > 0 && o.on > 0.01) { const a = o.on * smooth(620, 260, o.s - s), g = o.gap * o.c, X = o.cx; if (a > 0) addBolt(X, 1.2, o.z + o.gap * o.n, X, GATE_H + 1, o.z + o.gap * o.n, g, title ? 0.16 : 0.18, 0.85, 0.80, a * (R.look.night > 0.5 ? 0.42 : 0.9), 2); } }
      else if (o.kind === 'meru') addSplat(o.x, o.z, 27 * q, 0, 0.42, 1);
      if (o.fall && o.s - s < 520 && o.rise >= 1) { addBolt(o.x + o.fx, o.fy, o.z + o.fz, o.x + o.gx, 0, o.z + o.gz, o.fw, 1, 1, 1, o.fall, 4 + o.seed * 0.9); addSplat(o.x + o.gx, o.z + o.gz, o.fw * 3.2, 1, 0, 1.2); if (o.s - s < 240 && Math.random() < 0.16) emit(o.x + o.gx + (Math.random() - 0.5) * o.fw * 2, 1, o.z + o.gz + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 2.5 + Math.random() * 3, 1 + Math.random() * 2, 2.6, 2.5, 8, 0.6, 0.6, 0.95, 1, 1, 1); }
    }
    for (let i = 0; i < this.gems.length; i++) { const g = this.gems[i], d = g.s - s; if (d > 420) continue; const x = PATH.x(g.s) + g.ox, z = -g.s, y = g.oy + Math.sin(ph * 2 + g.t) * 0.25, q = 0.80 * (1 - g.pull * 0.6) * smooth(-9, 3, d); if (q < 0.03) continue; setTM(x - ox, y, z - oz, ph * 2.4 + g.t, 0, 0, q); addItem(R.meshes.permata, g.seed || 0, 0, 0, 0, x - ox, y, z - oz, 1.2, d < 160 ? 3 : 1); addGlow(x, y, z, q * (2.0 + 0.4 * Math.sin(ph * 6 + g.t)), 1.0, 0.62, 0.16, 3, 0.4); }
  },
};
