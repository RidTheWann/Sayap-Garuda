'use strict';
/* Semua bentuk 3D dibuat lewat kode saat loading: pulau, gerbang, Garuda, topeng, naga. */

const FMT = {
  solid: { stride: 24, a: [[0, 3, 'f', 0], [1, 4, 'b', 12], [2, 4, 'u', 16], [3, 4, 'u', 20]] },
  rock: { stride: 28, a: [[0, 3, 'f', 0], [1, 4, 'b', 12], [2, 2, 'f', 16], [3, 4, 'u', 24]] },
  naga: { stride: 16, a: [[0, 3, 'f', 0], [1, 4, 'b', 12]] },
};
const i8 = x => Math.max(-127, Math.min(127, Math.round(x * 127)));
const u8 = x => Math.max(0, Math.min(255, Math.round(x * 255)));

/* ---------- pembangun mesh untuk benda padat ---------- */
class MB {
  constructor() { this.P = []; this.N = []; this.C = []; this.E = []; this.I = []; this.s = { c: [1, 1, 1], me: 0, ro: 0.8, em: 0, ao: 1, ly: 0, w: 0 }; }
  mat(o) { Object.assign(this.s, o); return this; }
  v(x, y, z, nx, ny, nz, o) {
    const s = o ? Object.assign({}, this.s, o) : this.s; const l = Math.hypot(nx, ny, nz) || 1;
    this.P.push(x, y, z); this.N.push(nx / l, ny / l, nz / l, s.w); this.C.push(s.c[0], s.c[1], s.c[2], s.me);
    this.E.push(s.ro, s.em, s.ao, s.ly < 0 ? 1 : s.ly * 32 / 255); return this.P.length / 3 - 1;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); }
  /* segi empat datar dengan normal sisi */
  face(p, o) {
    const [a, b, c, d] = p; const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; const n = cross3([0, 0, 0], u, v);
    const i = p.map(q => this.v(q[0], q[1], q[2], n[0], n[1], n[2], o)); this.quad(i[0], i[1], i[2], i[3]);
  }
  /* kotak dengan ukuran atas berbeda: x0,x1,y0,y1,z0,z1 + versi atas */
  box(x0, x1, y0, y1, z0, z1, t = {}, o) {
    const X0 = t.x0 ?? x0, X1 = t.x1 ?? x1, Z0 = t.z0 ?? z0, Z1 = t.z1 ?? z1;
    const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y0, z1], d = [x0, y0, z1], A = [X0, y1, Z0], B = [X1, y1, Z0], C = [X1, y1, Z1], D = [X0, y1, Z1];
    this.face([d, c, C, D], o); this.face([b, a, A, B], o); this.face([c, b, B, C], o); this.face([a, d, D, A], o); this.face([D, C, B, A], o);
  }
  /* loft sepanjang z: {z,x,y,rx,rt,rb,e} */
  loft(S, K, col, o) {
    const n = S.length, base = this.P.length / 3, pos = [];
    for (let i = 0; i < n; i++) for (let k = 0; k <= K; k++) {
      const s = S[i], a = k / K * TAU, c = Math.cos(a), q = Math.sin(a), e = 2 / (s.e || 2);
      pos.push([(s.x || 0) + s.rx * Math.sign(q) * Math.abs(q) ** e, (s.y || 0) + (c > 0 ? s.rt : s.rb) * Math.sign(c) * Math.abs(c) ** e, s.z]);
    }
    const at = (i, k) => pos[clamp(i, 0, n - 1) * (K + 1) + mod(k, K)];
    for (let i = 0; i < n; i++) for (let k = 0; k <= K; k++) {
      const p = at(i, k), a = at(i, k + 1), b = at(i, k - 1), c = at(i + 1, k), d = at(i - 1, k);
      const nn = cross3([0, 0, 0], [a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]]);
      const cc = col ? col(i / (n - 1), k / K, nn) : null;
      this.v(p[0], p[1], p[2], -nn[0], -nn[1], -nn[2], Object.assign({}, o, cc || {}));
    }
    const up = S[n - 1].z > S[0].z;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < K; k++) {
      const a = base + i * (K + 1) + k, b = a + 1, c = a + K + 1, d = c + 1;
      if (up) this.quad(a, c, d, b); else this.quad(a, b, d, c);
    }
    if (!up) for (let i = base; i < this.P.length / 3; i++) { this.N[i * 4] *= -1; this.N[i * 4 + 1] *= -1; this.N[i * 4 + 2] *= -1; }
  }
  /* tabung melalui titik-titik */
  tube(pts, rad, K, o, flat = 1) {
    const n = pts.length, base = this.P.length / 3;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)], t = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const r = norm3(cross3([0, 0, 0], t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), u = cross3([0, 0, 0], r, t);
      for (let k = 0; k <= K; k++) {
        const g = k / K * TAU, c = Math.cos(g), s = Math.sin(g) * flat, nx = r[0] * c + u[0] * s, ny = r[1] * c + u[1] * s, nz = r[2] * c + u[2] * s;
        const oo = typeof o === 'function' ? o(i / (n - 1), pts[i]) : o;
        this.v(pts[i][0] + nx * rad[i], pts[i][1] + ny * rad[i], pts[i][2] + nz * rad[i], nx, ny / (flat * flat), nz, oo);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < K; k++) { const a = base + i * (K + 1) + k, c = a + K + 1; this.quad(a, a + 1, c + 1, c); }
  }
  cone(b, t, r, K, o) {
    const m = [0, 1, 2].map(i => lerp(b[i], t[i], 0.5)); this.tube([b, m, t], [r, r * 0.62, 0.001], K, o);
  }
  ball(c, r, K, M, o, sy = 1) {
    const base = this.P.length / 3;
    for (let i = 0; i <= M; i++) for (let k = 0; k <= K; k++) {
      const p = i / M * Math.PI, a = k / K * TAU, x = Math.sin(p) * Math.cos(a), y = Math.cos(p), z = Math.sin(p) * Math.sin(a);
      this.v(c[0] + x * r, c[1] + y * r * sy, c[2] + z * r, x, y / sy, z, o);
    }
    for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) { const a = base + i * (K + 1) + k, c2 = a + K + 1; this.quad(a, a + 1, c2 + 1, c2); }
  }
  /* bulu logam: tulang tengah tajam, dua sisi miring supaya menangkap cahaya berbeda.
     p akar, d arah, n atas, L panjang, W lebar, cl warna [tulang, tengah, tepi, ujung] */
  feather(p, d, n, L, W, cl, o = {}) {
    d = norm3(d.slice()); let s = norm3(cross3([0, 0, 0], d, n)); n = norm3(cross3([0, 0, 0], s, d));
    const T = o.T || [0, 0.10, 0.45, 0.78, 0.93, 1], Wd = o.Wd || [0.34, 0.78, 1, 0.84, 0.46, 0.02], bend = o.bend || 0, H = (o.ridge ?? 0.16) * W, wf = o.wf || (() => this.s.w);
    const base = this.P.length / 3, m = T.length;
    for (let i = 0; i < m; i++) {
      const t = T[i], w = Wd[i] * W * 0.5, b = bend * t * t * L, cx = p[0] + d[0] * L * t + n[0] * b, cy = p[1] + d[1] * L * t + n[1] * b, cz = p[2] + d[2] * L * t + n[2] * b;
      const tipK = smooth(0.66, 0.80, t), ed = t > 0.7 ? cl[3] : cl[2], md = tipK > 0.5 ? cl[3] : cl[1];
      const e = (k, r, c, tilt, mo) => { const x = cx + s[0] * k * w + n[0] * r, y = cy + s[1] * k * w + n[1] * r, z = cz + s[2] * k * w + n[2] * r; return this.v(x, y, z, n[0] + s[0] * tilt, n[1] + s[1] * tilt, n[2] + s[2] * tilt, Object.assign({ c, w: wf(x) }, mo)); };
      const hh = H * (1 - t * 0.8), oe = o.edge || {}, om = o.mid || {};
      e(-1, 0, ed, -0.50, oe); e(-0.10, hh, md, -0.42, om); e(-0.09, hh * 1.15, cl[0], 0, o.rib || {}); e(0.09, hh * 1.15, cl[0], 0, o.rib || {}); e(0.10, hh, md, 0.42, om); e(1, 0, ed, 0.50, oe);
    }
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < 5; k++) { if (k === 1 || k === 3) continue; const a = base + i * 6 + k, c = a + 6; this.quad(a, a + 1, c + 1, c); }
  }
  done(name, extra) {
    const n = this.P.length / 3, buf = new ArrayBuffer(n * 24), f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf); let rad = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 24; for (let k = 0; k < 3; k++) f[i * 6 + k] = this.P[i * 3 + k];
      for (let k = 0; k < 4; k++) { b[o + 12 + k] = i8(this.N[i * 4 + k]); u[o + 16 + k] = u8(this.C[i * 4 + k]); u[o + 20 + k] = u8(this.E[i * 4 + k]); }
      rad = Math.max(rad, Math.hypot(this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]));
    }
    const ix = n > 65535 ? new Uint32Array(this.I) : new Uint16Array(this.I);
    return Object.assign({ name, fmt: 'solid', data: buf, index: ix, lods: [[0, ix.length]], rad }, extra);
  }
}

/* ---------- palet logam Garuda ---------- */
const GOLD = [0.98, 0.76, 0.36], BRONZE = [0.62, 0.40, 0.17], TEAL = [0.10, 0.62, 0.64], TEALD = [0.05, 0.34, 0.40], MERAH = [0.84, 0.16, 0.09], MERAHD = [0.50, 0.07, 0.05], GADING = [0.96, 0.90, 0.76], HITAM = [0.09, 0.09, 0.11];

function meshGaruda() {
  const m = new MB(); m.mat({ me: 0.95, ro: 0.30, ao: 1 });
  /* badan */
  m.loft([
    { z: 2.15, y: 0.15, rx: 0.10, rt: 0.08, rb: 0.08 }, { z: 1.75, y: 0.13, rx: 0.27, rt: 0.20, rb: 0.18 }, { z: 1.1, y: 0.06, rx: 0.42, rt: 0.34, rb: 0.32 }, { z: 0.35, y: 0.01, rx: 0.55, rt: 0.45, rb: 0.44 },
    { z: -0.45, y: 0, rx: 0.62, rt: 0.48, rb: 0.52 }, { z: -1.1, y: 0.06, rx: 0.55, rt: 0.46, rb: 0.52 }, { z: -1.6, y: 0.18, rx: 0.42, rt: 0.40, rb: 0.46 }, { z: -2.05, y: 0.36, rx: 0.30, rt: 0.31, rb: 0.36 }, { z: -2.42, y: 0.54, rx: 0.235, rt: 0.25, rb: 0.27 },
  ], 16, (t, k) => { const top = Math.abs(((k + 0.5) % 1) - 0.5) * 2; return top < 0.34 ? { c: TEALD, me: 0.8, ro: 0.36 } : top < 0.42 ? { c: GOLD } : top > 0.8 ? { c: GADING, me: 0.2, ro: 0.5 } : { c: GOLD, ro: 0.28 }; });
  /* kepala */
  m.loft([
    { z: -2.36, y: 0.55, rx: 0.24, rt: 0.25, rb: 0.26 }, { z: -2.62, y: 0.66, rx: 0.285, rt: 0.27, rb: 0.27 }, { z: -2.92, y: 0.70, rx: 0.275, rt: 0.25, rb: 0.25 }, { z: -3.18, y: 0.69, rx: 0.205, rt: 0.17, rb: 0.19 }, { z: -3.34, y: 0.67, rx: 0.13, rt: 0.11, rb: 0.13 },
  ], 14, () => ({ c: GOLD, ro: 0.24 }));
  /* paruh melengkung */
  m.loft([{ z: -3.26, y: 0.66, rx: 0.150, rt: 0.125, rb: 0.09 }, { z: -3.48, y: 0.645, rx: 0.120, rt: 0.115, rb: 0.07 }, { z: -3.68, y: 0.58, rx: 0.080, rt: 0.10, rb: 0.055 }, { z: -3.82, y: 0.46, rx: 0.040, rt: 0.08, rb: 0.045 }, { z: -3.86, y: 0.34, rx: 0.008, rt: 0.02, rb: 0.01 }], 10, () => ({ c: MERAH, me: 0.3, ro: 0.25 }));
  m.loft([{ z: -3.24, y: 0.56, rx: 0.11, rt: 0.04, rb: 0.07 }, { z: -3.45, y: 0.53, rx: 0.08, rt: 0.03, rb: 0.05 }, { z: -3.60, y: 0.49, rx: 0.02, rt: 0.02, rb: 0.02 }], 8, () => ({ c: BRONZE, ro: 0.35 }));
  for (const k of [-1, 1]) {
    m.ball([0.225 * k, 0.75, -3.02], 0.062, 8, 6, { c: [1, 0.9, 0.6], em: 1, me: 0, ro: 0.2 });
    m.tube([[0.10 * k, 0.90, -3.22], [0.22 * k, 0.86, -3.08], [0.29 * k, 0.83, -2.86]], [0.03, 0.045, 0.02], 6, { c: BRONZE });
    /* hiasan telinga */
    for (let i = 0; i < 4; i++) m.feather([0.25 * k, 0.72 - i * 0.055, -2.62], [0.55 * k, 0.40 - i * 0.24, 1], [k, 0.5, 0], 0.62 - i * 0.07, 0.17, [GOLD, GOLD, MERAH, GOLD], { bend: 0.1 });
  }
  /* mahkota: lima bulu menyapu ke belakang */
  for (let i = -2; i <= 2; i++) m.feather([0.085 * i, 0.93 - Math.abs(i) * 0.025, -2.92], [0.17 * i, 0.72 - Math.abs(i) * 0.10, 1], [i * 0.3, 1, -0.6], 1.10 - Math.abs(i) * 0.17, 0.20, [GOLD, i ? MERAH : GOLD, GOLD, GOLD], { bend: -0.16 });
  /* 45 bulu leher: 5 baris x 9 */
  for (let r = 0; r < 5; r++) for (let i = 0; i < 9; i++) {
    const t = r / 4, z = lerp(-2.42, -1.12, t), y = lerp(0.52, 0.06, t), rx = lerp(0.25, 0.57, t), ry = lerp(0.27, 0.48, t), a = (i - 4 + (r & 1) * 0.5) / 9 * TAU * 0.80;
    const n = [Math.sin(a), Math.cos(a), -0.25];
    m.feather([n[0] * rx * 0.98, y + n[1] * ry * 0.98, z], [n[0] * 0.30, n[1] * 0.25 - 0.18, 1], n, lerp(0.40, 0.58, t), lerp(0.20, 0.37, t), r & 1 ? [GOLD, MERAH, MERAHD, GOLD] : [GOLD, GOLD, BRONZE, GOLD], { bend: -0.12, T: [0, 0.32, 0.62, 0.86, 1], Wd: [0.6, 1, 0.86, 0.45, 0.02] });
  }
  /* pelat punggung bersusun sampai pangkal ekor */
  for (let r = 0; r < 5; r++) for (let i = 0; i < 5; i++) { const t = r / 4, z = lerp(-0.62, 1.12, t), rx = lerp(0.60, 0.36, t), ry = lerp(0.47, 0.30, t), y = lerp(0.0, 0.07, t), a = (i - 2 + (r & 1 ? 0.5 : 0)) * 0.47; if (i === 4 && r & 1) continue; const n = [Math.sin(a), Math.cos(a), -0.12]; m.feather([n[0] * rx, y + n[1] * ry, z], [n[0] * -0.10, 0.02, 1], n, lerp(0.74, 0.60, t), lerp(0.42, 0.28, t), r & 1 ? [GOLD, MERAH, MERAHD, GOLD] : [GOLD, TEAL, TEALD, GOLD], { bend: -0.10, T: [0, 0.32, 0.62, 0.86, 1], Wd: [0.7, 1, 0.88, 0.48, 0.02], mid: { me: 0.7, ro: 0.33 } }); }
  /* sayap */
  const arm = [[0.36, 0.14, -0.55], [1.05, 0.26, -0.98], [1.85, 0.33, -1.22], [2.70, 0.33, -1.12], [3.45, 0.29, -0.78], [4.10, 0.24, -0.28]];
  const armAt = x => { let i = 0; while (i < arm.length - 2 && arm[i + 1][0] < x) i++; const a = arm[i], b = arm[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return [x, lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
  for (const k of [-1, 1]) {
    const wf = x => clamp(Math.abs(x) / 6.4, 0.03, 1) * k; const mir = p => [p[0] * k, p[1], p[2]];
    m.tube(arm.map(mir), [0.24, 0.205, 0.18, 0.15, 0.11, 0.05], 10, (t, p) => ({ c: GOLD, ro: 0.24, w: wf(p[0]) }), 0.62);
    m.tube(arm.slice(1).map(p => [p[0] * k, p[1] + 0.085, p[2] - 0.05]), [0.028, 0.03, 0.03, 0.025, 0.012], 6, (t, p) => ({ c: [0.4, 1, 0.95], em: 1, me: 0, w: wf(p[0]) }));
    /* 17 bulu terbang: 9 primer + 8 sekunder */
    for (let i = 0; i < 17; i++) {
      const pr = i < 9, t = pr ? i / 8 : (i - 9) / 7, x = pr ? lerp(4.02, 2.72, t) : lerp(2.52, 0.72, t), a = (pr ? lerp(22, 80, t ** 0.80) : lerp(78, 93, t)) * Math.PI / 180, L = pr ? [2.35, 2.72, 2.86, 2.82, 2.70, 2.55, 2.40, 2.26, 2.14][i] : lerp(2.10, 1.66, t), p = armAt(x);
      m.feather([p[0] * k, p[1] - 0.02 + i * 0.006, p[2] + 0.05], [Math.cos(a) * k, 0.02, Math.sin(a)], [0, 1, 0], L, pr ? 0.44 : 0.46, [GOLD, GOLD, BRONZE, MERAH], { bend: pr ? lerp(0.085, 0.03, t) : -0.02, wf, mid: { ro: 0.26 }, edge: { ro: 0.38 } });
    }
    for (let i = 0; i < 13; i++) { const t = i / 12, x = lerp(3.85, 0.66, t), a = lerp(34, 94, t ** 0.75) * Math.PI / 180, p = armAt(x); m.feather([p[0] * k, p[1] + 0.065 + i * 0.004, p[2] + 0.02], [Math.cos(a) * k, 0.03, Math.sin(a)], [0, 1, 0], lerp(1.42, 1.18, t), 0.46, [GOLD, TEAL, TEALD, GOLD], { bend: -0.03, wf, mid: { me: 0.85, ro: 0.28 } }); }
    for (let i = 0; i < 11; i++) { const t = i / 10, x = lerp(3.55, 0.62, t), a = lerp(48, 95, t ** 0.7) * Math.PI / 180, p = armAt(x); m.feather([p[0] * k, p[1] + 0.125 + i * 0.004, p[2] - 0.04], [Math.cos(a) * k, 0.05, Math.sin(a)], [0, 1, 0], lerp(0.66, 0.70, t), 0.42, [GOLD, MERAH, MERAHD, GOLD], { bend: -0.05, wf, mid: { me: 0.5, ro: 0.3 } }); }
    m.loft([{ z: 0.30, x: 0.62 * k, y: 0.30, rx: 0.02, rt: 0.02, rb: 0.02 }, { z: 0.05, x: 0.60 * k, y: 0.30, rx: 0.22, rt: 0.15, rb: 0.10 }, { z: -0.45, x: 0.56 * k, y: 0.27, rx: 0.34, rt: 0.24, rb: 0.16 }, { z: -0.95, x: 0.52 * k, y: 0.23, rx: 0.24, rt: 0.17, rb: 0.12 }, { z: -1.18, x: 0.48 * k, y: 0.20, rx: 0.02, rt: 0.02, rb: 0.02 }], 12, () => ({ c: GOLD, ro: 0.22, w: 0.05 * k }));
    m.ball([0.58 * k, 0.505, -0.42], 0.085, 8, 6, { c: [0.4, 1, 0.95], em: 1, me: 0, w: 0.05 * k }, 0.6);
    /* cakar terlipat */
    m.tube([[0.26 * k, -0.40, 0.30], [0.30 * k, -0.55, 0.85], [0.28 * k, -0.42, 1.45]], [0.13, 0.09, 0.05], 7, { c: BRONZE, ro: 0.4 });
    for (let j = -1; j <= 1; j++) m.tube([[(0.28 + j * 0.05) * k, -0.42, 1.42], [(0.28 + j * 0.13) * k, -0.46, 1.66], [(0.28 + j * 0.15) * k, -0.58, 1.80]], [0.04, 0.03, 0.004], 5, { c: HITAM, ro: 0.3 });
  }
  /* ekor: 8 bulu */
  for (let i = 0; i < 8; i++) { const a = (i - 3.5) / 3.5 * 0.60; m.feather([Math.sin(a) * 0.14, 0.13 + (3.5 - Math.abs(i - 3.5)) * 0.018, 1.72], [Math.sin(a), 0.01, Math.cos(a)], [0, 1, 0], 2.75 - Math.abs(a) * 0.95, 0.52, [GOLD, TEAL, GOLD, MERAH], { bend: 0.05, mid: { ly: -1, me: 0.85 }, edge: { ly: -1 }, rib: { ly: -1 } }); }
  for (let i = 0; i < 5; i++) { const a = (i - 2) / 2 * 0.44; m.feather([Math.sin(a) * 0.12, 0.215, 1.45], [Math.sin(a), 0.02, Math.cos(a)], [0, 1, 0], 1.20 - Math.abs(a) * 0.4, 0.34, [GOLD, GOLD, BRONZE, GOLD], { mid: { ly: -1 }, edge: { ly: -1 }, rib: { ly: -1 } }); }
  /* inti energi di punggung */
  m.ball([0, 0.455, 0.12], 0.15, 6, 4, { c: [0.4, 1, 0.95], em: 1, me: 0 }, 0.7);
  m.tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * 0.20, 0.45, 0.12 + Math.sin(a) * 0.26]; }), Array(13).fill(0.035), 6, { c: GOLD, ro: 0.2 });
  return m.done('garuda', { two: true });
}

/* ---------- gerbang candi bentar: satu belahan, k = sisi ---------- */
const BATA = [0.72, 0.36, 0.24], PARAS = [0.70, 0.67, 0.60], PARASD = [0.52, 0.50, 0.45];
function meshGate(k) {
  const m = new MB(); m.mat({ ro: 0.88, me: 0 });
  const bx = (x0, x1, y0, y1, z, o, t) => { const a = k > 0 ? x0 : -x1, b = k > 0 ? x1 : -x0; const tt = t ? { x0: k > 0 ? t[0] : -t[1], x1: k > 0 ? t[1] : -t[0], z0: -t[2], z1: t[2] } : undefined; m.box(a, b, y0, y1, -z, z, tt, o); };
  const st = { c: PARAS, ly: 2 }, br = { c: BATA, ly: 1 }, sd = { c: PARASD, ly: 5, ao: 0.9 };
  bx(-1.5, 17, -5, 0.9, 8, sd, [-0.8, 16.2, 7.3]); bx(-0.2, 14.6, 0.9, 1.9, 6.4, st); bx(0, 13.6, 1.9, 2.7, 5.6, sd);
  let y = 2.7, w = 8.8, d = 3.5, h = 6.6;
  for (let i = 0; i < 6; i++) {
    bx(0, w * 1.05, y, y + h * 0.13, d * 1.07, st); bx(0, w * 0.93, y + h * 0.13, y + h * 0.78, d * 0.90, br, [0, w * 0.90, d * 0.87]);
    bx(0.02, w * 0.52, y + h * 0.22, y + h * 0.68, d * 0.99, st, [0.02, w * 0.46, d * 0.95]); /* panel ukir */
    bx(0, w * 1.0, y + h * 0.78, y + h * 0.86, d * 0.98, st); bx(0, w * 1.12, y + h * 0.86, y + h * 0.95, d * 1.12, st); bx(0, w * 1.02, y + h * 0.95, y + h, d * 1.03, sd);
    /* antefiks: tanduk kecil di sudut luar */
    const ay = y + h * 0.95, as = h * 0.30;
    for (const z of [-1, 1]) for (const [ax, sc] of [[w * 1.02, 1], [w * 0.55, 0.62]]) {
      const x0 = k * (ax - 0.28 * as), x1 = k * (ax + 0.18 * as), z0 = z * d * 1.02; const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      m.box(lo, hi, ay, ay + as * sc, z0 - 0.22 * as, z0 + 0.22 * as, { x0: k * (ax + 0.20 * as) - 0.05, x1: k * (ax + 0.20 * as) + 0.05, z0: z0 + z * 0.16 * as - 0.05, z1: z0 + z * 0.16 * as + 0.05 }, st);
    }
    y += h; w *= 0.775; d *= 0.83; h *= 0.79;
  }
  bx(0, w * 0.9, y, y + 0.7, d * 0.8, st); bx(0, w * 0.6, y + 0.7, y + 1.7, d * 0.5, br); bx(0, w * 0.75, y + 1.7, y + 2.0, d * 0.62, st); bx(0, w * 0.4, y + 2.0, y + 4.4, d * 0.34, { c: GOLD, me: 0.9, ro: 0.35, ly: 4 }, [0, 0.08, 0.05]);
  /* dinding sayap */
  let x = 8.6; for (const [ww, hh] of [[3.1, 5.4], [2.7, 3.7]]) { bx(x, x + ww, 2.7, 2.7 + hh, 1.5, br); bx(x - 0.1, x + ww + 0.25, 2.7 + hh, 3.2 + hh, 1.9, st); bx(x + 0.2, x + ww - 0.1, 3.2 + hh, 4.0 + hh, 1.3, st, [x + ww * 0.45, x + ww * 0.55, 0.1]); x += ww; }
  /* bidang belahan dalam, halus */
  const f = k > 0 ? [-0.03, 0] : [0, 0.03]; m.box(f[0], f[1], 2.7, y, -1.5, 1.5, { z0: -0.4, z1: 0.4 }, { c: PARASD, ly: 5 });
  /* lentera */
  for (const z of [-1, 1]) { const X = 1.5 * k; m.box(X - 0.5, X + 0.5, 5.0, 6.5, z * 4.5 - 0.5, z * 4.5 + 0.5, {}, { c: [1, 0.62, 0.22], em: 0.55, ro: 0.5, ly: 0 }); m.box(X - 0.75, X + 0.75, 6.5, 7.2, z * 4.5 - 0.75, z * 4.5 + 0.75, { x0: X - 0.1, x1: X + 0.1, z0: z * 4.5 - 0.1, z1: z * 4.5 + 0.1 }, { c: PARASD, ly: 5 }); m.box(X - 0.62, X + 0.62, 4.6, 5.0, z * 4.5 - 0.62, z * 4.5 + 0.62, {}, { c: PARASD, ly: 5 }); m.box(X - 0.3, X + 0.3, 2.7, 4.6, z * 4.5 - 0.3, z * 4.5 + 0.3, {}, { c: PARASD, ly: 5 }); }
  return m.done('gate' + (k > 0 ? 'R' : 'L'));
}

/* ---------- pagoda meru beratap bertingkat ---------- */
function meshMeru() {
  const m = new MB(); m.mat({ ro: 0.9, me: 0 }); const b = (r, y0, y1, o, t) => m.box(-r, r, y0, y1, -r, r, t ? { x0: -t, x1: t, z0: -t, z1: t } : undefined, o);
  b(9.5, -5, 1.6, { c: PARASD, ly: 5 }, 9); b(7.6, 1.6, 2.8, { c: PARAS, ly: 2 }); b(6.4, 2.8, 3.7, { c: BATA, ly: 1 }); b(3.6, 3.7, 7.4, { c: BATA, ly: 1 }); b(3.9, 7.4, 8.0, { c: GOLD, ly: 4, me: 0.8, ro: 0.4 });
  let y = 7.7, r = 7.0; const th = { c: [0.30, 0.255, 0.21], ly: 5, ro: 0.95 };
  for (let i = 0; i < 9; i++) { const h = 1.0 + r * 0.27; b(r, y, y + 0.42, { c: [0.22, 0.18, 0.15], ly: 5 }, r * 0.985); b(r * 0.985, y + 0.42, y + 0.42 + h, th, r * 0.42); b(r * 0.40, y + 0.3 + h, y + 1.2 + h, { c: MERAHD, ly: 0, ro: 0.6 }); y += h + 0.95; r *= 0.845; }
  b(r * 0.5, y - 0.2, y + 0.5, { c: GOLD, me: 0.9, ro: 0.3 }); b(r * 0.28, y + 0.5, y + 3.0, { c: GOLD, me: 0.9, ro: 0.3 }, 0.04);
  return m.done('meru');
}

/* ---------- topeng batu: kepala raksasa penjaga candi, mata melotot dan taring ---------- */
const ANDESIT = [0.50, 0.49, 0.47], ANDESITD = [0.33, 0.325, 0.32];
function meshTopeng() {
  const m = new MB(); const U = 34, V = 36, g = (x, y, a, b, s, t) => Math.exp(-(((x - a) / s) ** 2) - (((y - b) / t) ** 2));
  const pos = (u, v) => {
    const y = v * 1.05, wd = 1.12 - 0.16 * smooth(0.0, -1.0, y) - 0.16 * smooth(0.45, 1.05, y), e = Math.pow(Math.max(1 - Math.abs(v) ** 3.2, 0), 0.42), by = 0.40 + 0.22 * Math.abs(u), x = u * wd * Math.max(e, 0.02), ax = Math.abs(x);
    let z = 0.80 * Math.pow(Math.max(1 - Math.abs(u) ** 2.6, 0), 0.55) * Math.pow(Math.max(1 - Math.abs(v) ** 2.8, 0), 0.5);
    z += 0.42 * g(ax, y, 0.46, by, 0.34, 0.095) + 0.12 * g(ax, y, 0.84, 0.60, 0.16, 0.12);             /* alis tebal menukik */
    z -= 0.20 * g(ax, y, 0.44, 0.20, 0.25, 0.19); z += 0.40 * g(ax, y, 0, -0.02, 0.17, 0.18) + 0.27 * g(ax, y, 0.21, -0.12, 0.12, 0.10); /* hidung lebar */
    z += 0.24 * g(ax, y, 0.68, -0.17, 0.19, 0.17); z += 0.17 * g(ax, y, 0, -0.33, 0.62, 0.065);            /* pipi, bibir atas */
    z -= 0.34 * g(ax, y, 0, -0.60, 0.62, 0.16); z += 0.16 * g(ax, y, 0, -0.90, 0.46, 0.08);
    z += 0.06 * Math.sin(ax * 16) * g(ax, y, 0.3, 0.80, 0.8, 0.14); return [x, y, z];
  };
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const u = i / U * 2 - 1, v = j / V * 2 - 1, p = pos(u, v), e = 0.02, a = pos(u + e, v), b = pos(u - e, v), c = pos(u, v + e), d = pos(u, v - e), n = cross3([0, 0, 0], [a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]]);
    const ax = Math.abs(p[0]), y = p[1]; let o = { c: ANDESIT, ro: 0.86, me: 0, ly: 5 };
    const eye = g(ax, y, 0.44, 0.20, 0.27, 0.21), mouth = g(ax, y, 0, -0.60, 0.60, 0.13);
    if (mouth > 0.5) o = { c: [0.10, 0.05, 0.04], ro: 0.9, me: 0, em: 0.10, ly: 0, ao: 0.5 }; else if (eye > 0.5) o = { c: ANDESITD, ro: 0.9, me: 0, ly: 5, ao: 0.6 };
    else if (g(ax, y, 0.46, 0.40 + 0.22 * Math.abs(u), 0.36, 0.085) > 0.55 || y > 0.90) o = { c: GOLD, ro: 0.42, me: 0.9, ly: 4 };
    m.v(p[0], p[1], p[2], n[0], n[1], n[2], o);
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i; m.quad(a, a + 1, a + U + 2, a + U + 1); }
  const FL = { T: [0, 0.18, 0.42, 0.68, 0.88, 1], Wd: [0.55, 0.95, 0.80, 0.42, 0.18, 0.01] };
  for (const k of [-1, 1]) {
    m.ball([0.44 * k, 0.17, 0.58], 0.205, 14, 10, { c: [0.34, 0.10, 0.05], me: 0, ro: 0.3, ly: 0 }); m.ball([0.43 * k, 0.15, 0.715], 0.115, 12, 8, { c: [1, 0.5, 0.2], em: 1, me: 0, ro: 0.3, ly: 0 });
    m.tube([[0.42 * k, -0.40, 0.66], [0.50 * k, -0.66, 0.80], [0.56 * k, -0.96, 0.74]], [0.10, 0.07, 0.004], 8, { c: GADING, me: 0, ro: 0.32, ly: 0 });
    m.tube([[0.20 * k, -0.84, 0.56], [0.23 * k, -0.66, 0.68], [0.23 * k, -0.48, 0.70]], [0.06, 0.045, 0.004], 7, { c: GADING, me: 0, ro: 0.32, ly: 0 });
    for (let i = 0; i < 4; i++) m.cone([(0.09 + i * 0.105) * k, -0.38, 0.70 - i * 0.03], [(0.09 + i * 0.105) * k, -0.53, 0.70 - i * 0.03], 0.048, 6, { c: GADING, me: 0, ro: 0.35, ly: 0 });
    /* lidah api batu di sisi */
    for (let i = 0; i < 5; i++) m.feather([1.02 * k, 0.55 - i * 0.30, -0.06], [k, 0.95 - i * 0.30, -0.10], [0, 0, 1], 0.86 - i * 0.09, 0.44, i & 1 ? [ANDESIT, ANDESIT, ANDESITD, GOLD] : [GOLD, ANDESITD, ANDESITD, GOLD], Object.assign({ mid: { me: 0, ro: 0.85, ly: 5 }, edge: { me: 0.1, ro: 0.7 }, rib: { me: i & 1 ? 0 : 0.9, ro: 0.5 }, bend: 0.12 }, FL));
  }
  /* mahkota meruncing bertingkat */
  for (const [z, L, n, w] of [[-0.05, 1.05, 5, 0.52], [0.14, 0.66, 4, 0.42]]) for (let i = -n / 2; i <= n / 2; i++) { const a = i / (n / 2) * 0.92; m.feather([Math.sin(a) * 0.86, 0.66 + Math.cos(a) * 0.34, z], [Math.sin(a) * 0.8, Math.cos(a) + 0.35, -0.10], [0, 0, 1], L * (1 - Math.abs(a) * 0.32), w, z > 0 ? [GOLD, GOLD, BRONZE, GOLD] : [GOLD, ANDESIT, ANDESITD, GOLD], Object.assign({ mid: z > 0 ? { me: 0.9, ro: 0.4 } : { me: 0, ro: 0.85, ly: 5 }, rib: { me: 0.9, ro: 0.4 } }, FL)); }
  m.ball([0, 0.98, 0.42], 0.13, 6, 4, { c: [1, 0.35, 0.15], em: 1, me: 0, ro: 0.2, ly: 0 }, 1.3);
  return m.done('topeng', { two: true });
}

function meshRanjau() {
  const m = new MB(); m.ball([0, 0, 0], 1, 16, 12, { c: [0.24, 0.20, 0.17], me: 0.75, ro: 0.42, ly: 4 }); const G = (1 + Math.sqrt(5)) / 2;
  for (const a of [-1, 1]) for (const b of [-G, G]) for (const p of [[0, a, b], [a, b, 0], [b, 0, a]]) { const d = norm3(p.slice()); m.cone(d.map(x => x * 0.92), d.map(x => x * 1.72), 0.20, 7, { c: GOLD, me: 0.95, ro: 0.3 }); m.tube([d.map(x => x * 0.97), d.map(x => x * 1.04)], [0.30, 0.27], 8, { c: [1, 0.35, 0.12], em: 0.5, me: 0 }); }
  return m.done('ranjau');
}
function meshPermata() {
  const m = new MB(); const K = 6; for (let i = 0; i < K; i++) { const a = i / K * TAU, b = (i + 1) / K * TAU, p = [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], q = [Math.cos(b) * 0.55, 0, Math.sin(b) * 0.55]; for (const s of [1, -1]) { const t = [0, s, 0], n = [Math.cos((a + b) / 2), 0.5 * s, Math.sin((a + b) / 2)], o = { c: [1, 0.80, 0.34], me: 0.62, ro: 0.16, em: 0.24 }; const x = m.v(...p, ...n, o), y = m.v(...q, ...n, o), z = m.v(...t, ...n, o); if (s > 0) m.tri(x, z, y); else m.tri(x, y, z); } }
  return m.done('permata');
}

/* ---------- kepala naga, menghadap -z ---------- */
function meshNagaHead() {
  const m = new MB(), SI = { ly: 3, me: 0.45, ro: 0.36 };
  const S = [{ z: 2.7, y: 0, rx: 1.0, rt: 1.0, rb: 1.0 }, { z: 1.7, y: 0.08, rx: 1.16, rt: 1.06, rb: 0.98 }, { z: 0.8, y: 0.18, rx: 1.34, rt: 1.06, rb: 0.72, e: 2.3 }, { z: 0.0, y: 0.24, rx: 1.24, rt: 0.98, rb: 0.44, e: 2.5 }, { z: -0.8, y: 0.20, rx: 0.98, rt: 0.76, rb: 0.36, e: 2.5 }, { z: -1.6, y: 0.12, rx: 0.80, rt: 0.56, rb: 0.33, e: 2.6 }, { z: -2.4, y: 0.09, rx: 0.73, rt: 0.50, rb: 0.32, e: 2.6 }, { z: -3.05, y: 0.12, rx: 0.78, rt: 0.60, rb: 0.32, e: 2.4 }, { z: -3.5, y: 0.10, rx: 0.56, rt: 0.42, rb: 0.24 }, { z: -3.74, y: 0.06, rx: 0.12, rt: 0.10, rb: 0.08 }];
  m.loft(S, 22, (t, k, n) => { const th = Math.abs(((k + 0.5) % 1) - 0.5) * 2; return th > 0.82 && t > 0.3 ? { c: MERAHD, ly: 0, me: 0, ro: 0.5 } : Object.assign({ c: [0.62, 0.72, 0.66] }, SI); });
  const J = { w: -1 };
  m.loft([{ z: 1.0, y: -0.62, rx: 1.02, rt: 0.10, rb: 0.42, e: 2.4 }, { z: 0.1, y: -0.62, rx: 1.00, rt: 0.12, rb: 0.46, e: 2.4 }, { z: -1.0, y: -0.54, rx: 0.76, rt: 0.11, rb: 0.36, e: 2.5 }, { z: -2.1, y: -0.46, rx: 0.64, rt: 0.10, rb: 0.30, e: 2.5 }, { z: -2.9, y: -0.40, rx: 0.50, rt: 0.10, rb: 0.26 }, { z: -3.24, y: -0.36, rx: 0.08, rt: 0.05, rb: 0.06 }], 18, (t, k) => { const th = Math.abs(((k + 0.5) % 1) - 0.5) * 2; return Object.assign({ w: -1 }, th < 0.40 ? { c: MERAHD, ly: 0, me: 0, ro: 0.5 } : { c: [0.80, 0.76, 0.58], ly: 3, me: 0.2, ro: 0.45 }); });
  /* lidah api */
  m.tube([[0, -0.50, 0.2], [0, -0.42, -1.2], [0, -0.30, -2.5], [0, -0.42, -3.3]], [0.22, 0.20, 0.13, 0.01], 8, { c: [1, 0.25, 0.10], em: 0.35, me: 0, ro: 0.4, w: -1 }, 0.35);
  const rx = z => { for (let i = 0; i < S.length - 1; i++) if (z <= S[i].z && z >= S[i + 1].z) return lerp(S[i + 1].rx, S[i].rx, (z - S[i + 1].z) / (S[i].z - S[i + 1].z)); return 0.4; };
  const IV = { c: GADING, me: 0, ro: 0.28, ly: 0 };
  for (const k of [-1, 1]) {
    for (let i = 0; i < 9; i++) { const z = -0.35 - i * 0.345, x = rx(z) * 0.86 * k, L = i === 7 ? 0.98 : 0.30 + 0.13 * ((i * 7) % 3) / 2; m.cone([x, -0.10, z], [x * 0.96, -0.10 - L, z - 0.06], i === 7 ? 0.14 : 0.095, 6, IV); if (i < 8) m.cone([x * 0.88, -0.42, z - 0.17], [x * 0.92, -0.42 + (i === 6 ? 0.72 : 0.30), z - 0.20], i === 6 ? 0.12 : 0.085, 6, Object.assign({}, IV, J)); }
    m.ball([0.90 * k, 0.72, -0.42], 0.27, 12, 10, { c: [1, 0.7, 0.2], em: 1, me: 0, ro: 0.2, ly: 0 });
    m.tube([[0.42 * k, 0.86, -1.30], [0.86 * k, 1.07, -0.72], [1.16 * k, 1.12, -0.05], [1.30 * k, 0.98, 0.72]], [0.10, 0.22, 0.20, 0.05], 8, { c: GOLD, me: 0.95, ro: 0.28, ly: 0 });
    m.tube([[0.62 * k, 1.05, 0.55], [1.00 * k, 1.75, 1.25], [1.45 * k, 2.25, 2.30], [1.55 * k, 2.95, 3.30], [1.30 * k, 3.75, 3.90]], [0.30, 0.25, 0.18, 0.11, 0.01], 10, t => ({ c: t > 0.6 ? GOLD : [0.30, 0.24, 0.18], me: t > 0.6 ? 0.9 : 0.1, ro: 0.4, ly: 0 }));
    for (let i = 0; i < 6; i++) { const a = lerp(0.95, -0.55, i / 5); m.feather([1.20 * k, 0.28 + a * 0.35, 1.0], [k * 0.95, a, 0.72], [0.3 * k, 0.2, -1], 2.0 - Math.abs(i - 2) * 0.22, 0.62, [GOLD, MERAH, MERAHD, GOLD], { mid: { me: 0.3, ro: 0.4 }, bend: -0.10 }); }
    m.tube([[0.60 * k, 0.12, -3.05], [1.35 * k, 0.55, -3.0], [2.05 * k, 0.75, -1.9], [2.45 * k, 0.35, -0.3], [2.75 * k, 0.55, 1.4]], [0.085, 0.07, 0.055, 0.035, 0.005], 6, { c: GOLD, me: 0.9, ro: 0.3, ly: 0 });
    m.ball([0.34 * k, 0.60, -3.18], 0.15, 8, 6, { c: HITAM, me: 0.1, ro: 0.5, ly: 0 });
  }
  /* mahkota emas bertingkat dengan permata */
  for (let i = -3; i <= 3; i++) { const a = i / 3 * 1.05; m.feather([Math.sin(a) * 0.92, 0.70 + Math.cos(a) * 0.52, 0.12], [Math.sin(a) * 0.75, Math.cos(a), 0.62], [0, 0.35, -1], 1.75 - Math.abs(i) * 0.22, 0.60, [GOLD, GOLD, BRONZE, GOLD], { bend: 0.10 }); m.feather([Math.sin(a) * 0.96, 0.62 + Math.cos(a) * 0.50, 0.85], [Math.sin(a) * 0.8, Math.cos(a), 0.9], [0, 0.35, -1], 2.1 - Math.abs(i) * 0.24, 0.66, [GOLD, MERAH, GOLD, GOLD], { bend: 0.12 }); }
  m.ball([0, 1.16, -0.42], 0.22, 6, 4, { c: [1, 0.3, 0.2], em: 1, me: 0, ro: 0.1, ly: 0 }, 1.25);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; m.feather([Math.sin(a) * 1.02, 0.04 + Math.cos(a) * 1.0, 1.85], [Math.sin(a) * 0.50, Math.cos(a) * 0.50, 1], [Math.sin(a), Math.cos(a), -0.4], 1.25, 0.52, [GOLD, i & 1 ? MERAH : GOLD, BRONZE, GOLD]); }
  for (let i = -1; i <= 1; i++) m.feather([i * 0.28, -0.80, -1.9 + Math.abs(i) * 0.4], [i * 0.25, -1, 0.75], [0, 0.4, -1], 1.15 - Math.abs(i) * 0.25, 0.34, [GOLD, GOLD, BRONZE, GOLD], { mid: { w: -1 }, edge: { w: -1 }, rib: { w: -1 }, wf: () => -1 });
  return m.done('nagaHead', { two: true });
}

/* tubuh naga: cincin sepanjang t, bentuk sebenarnya dihitung di GPU */
function meshNagaBody() {
  const K = 16, mk = (M, K, base) => {
    const P = [], N = [], I = [];
    for (let i = 0; i <= M; i++) for (let k = 0; k <= K; k++) { P.push(i / M, k / K * TAU, 0); N.push(0, 0, 0, 0); }
    for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) { const a = base + i * (K + 1) + k, c = a + K + 1; I.push(a, a + 1, c + 1, a, c + 1, c); }
    const b2 = base + P.length / 3; for (let i = 0; i <= M; i++) for (const s of [1, -1]) { P.push(i / M, 0, 0); N.push(s, 0, 0, 1); P.push(i / M, 0, i === 0 || i === M ? 0.01 : 0.62 + 0.55 * (i % 3) / 2); N.push(s, 0, 0, 1); }
    for (let i = 0; i < M; i++) { const a = b2 + i * 4; I.push(a, a + 1, a + 5, a, a + 5, a + 4); }
    return { P, N, I };
  };
  const A = mk(168, K, 0), B = mk(56, 9, A.P.length / 3), P = A.P.concat(B.P), N = A.N.concat(B.N), n = P.length / 3, buf = new ArrayBuffer(n * 16), f = new Float32Array(buf), b = new Int8Array(buf);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) f[i * 4 + k] = P[i * 3 + k]; for (let k = 0; k < 4; k++) b[i * 16 + 12 + k] = i8(N[i * 4 + k]); }
  return { name: 'nagaBody', fmt: 'naga', data: buf, index: new Uint16Array(A.I.concat(B.I)), lods: [[0, A.I.length], [A.I.length, B.I.length]], rad: 1e4 };
}

/* ---------- karst ---------- */
function rockBuffer(n) { const buf = new ArrayBuffer(n * 28); return { buf, f: new Float32Array(buf), b: new Int8Array(buf), u: new Uint8Array(buf) }; }
function writeRock(B, i, p, n, w, u, v, m) { const o = i * 28, k = i * 7; B.f[k] = p[0]; B.f[k + 1] = p[1]; B.f[k + 2] = p[2]; B.b[o + 12] = i8(n[0]); B.b[o + 13] = i8(n[1]); B.b[o + 14] = i8(n[2]); B.b[o + 15] = i8(w); B.f[k + 4] = u; B.f[k + 5] = v; B.u[o + 24] = u8(m[0]); B.u[o + 25] = u8(m[1]); B.u[o + 26] = u8(m[2]); B.u[o + 27] = u8(m[3]); }

/* kisi permukaan umum: M cincin x S sisi, tiga LOD berbagi vertex yang sama */
function gridSurface(M, S, P, uvOf, opt) {
  const at = (i, k) => (clamp(i, 0, M) * S + mod(k, S)) * 3, Nn = new Float32Array((M + 1) * S * 3);
  const normals = () => {
    for (let i = 0; i <= M; i++) for (let k = 0; k < S; k++) {
      const a = at(i, k + 1), b = at(i, k - 1), c = at(i + 1, k), d = at(i - 1, k), o = at(i, k);
      const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[d], vy = P[c + 1] - P[d + 1], vz = P[c + 2] - P[d + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; const f = opt.flip ? -1 : 1; Nn[o] = f * x / l; Nn[o + 1] = f * y / l; Nn[o + 2] = f * z / l;
      if (opt.pole && i === M) { Nn[o] = 0; Nn[o + 1] = 1; Nn[o + 2] = 0; }
    }
  };
  normals();
  const veg = new Float32Array((M + 1) * S);
  for (let i = 0; i <= M; i++) for (let k = 0; k < S; k++) { const o = at(i, k), x = P[o], y = P[o + 1], z = P[o + 2]; veg[i * S + k] = sat((smooth(0.16, 0.64, Nn[o + 1] + noise3(x * 0.11, y * 0.11, z * 0.11) * 0.40) * smooth(4.5, 11, y + noise3(x * 0.2, 3, z * 0.2) * 5)) + (opt.vegTop ? smooth(opt.vegTop * 0.72, opt.vegTop * 0.95, y) * 0.5 : 0)); }
  /* tajuk pohon menggembung pada bagian bervegetasi */
  for (let i = 0; i <= M; i++) for (let k = 0; k < S; k++) { const o = at(i, k), w = veg[i * S + k]; if (w < 0.05) continue; const h = (noise3(P[o] * 0.30, P[o + 1] * 0.30, P[o + 2] * 0.30) * 0.9 + 0.75) * 1.9 * w; P[o] += Nn[o] * h; P[o + 1] += (Nn[o + 1] * 0.7 + 0.3) * h; P[o + 2] += Nn[o + 2] * h; }
  normals();
  const n = (M + 1) * (S + 1), B = rockBuffer(n);
  for (let i = 0; i <= M; i++) for (let k = 0; k <= S; k++) { const o = at(i, k), uv = uvOf(i, k), j = i * S + mod(k, S); writeRock(B, i * (S + 1) + k, [P[o], P[o + 1], P[o + 2]], [Nn[o], Nn[o + 1], Nn[o + 2]], 0, uv[0], uv[1], [opt.ao[j], veg[j], 0, 0]); }
  const I = [], lods = [];
  for (const st of [1, 2, 4]) { const s0 = I.length; for (let i = 0; i < M; i += st) for (let k = 0; k < S; k += st) { const a = i * (S + 1) + k, b = a + st, c = (i + st) * (S + 1) + k, d = c + st; if (opt.flip) I.push(a, c, d, a, d, b); else I.push(a, b, d, a, d, c); } lods.push([s0, I.length - s0]); }
  return { data: B.buf, index: n > 65535 ? new Uint32Array(I) : new Uint16Array(I), lods, P, N: Nn, veg, M, S };
}

/* kartu daun, sulur, dan palem di atas permukaan */
function leafCards(G, seed, count, opt = {}) {
  const r = RNG(seed), V = [], I = [], W = 0.5, cell = (cx, cy) => [cx * W + 0.004, cy * W + 0.004, (cx + 1) * W - 0.004, (cy + 1) * W - 0.004];
  const quad = (c, rt, up, w, h, uv, n, hue, b0, b1, s0, s1, tr) => { const b = V.length; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const p = [c[0] + rt[0] * x * w * 0.5 + up[0] * y * h, c[1] + rt[1] * x * w * 0.5 + up[1] * y * h, c[2] + rt[2] * x * w * 0.5 + up[2] * y * h]; const nn = norm3([n[0] + rt[0] * x * 0.45, n[1] + (y - 0.3) * 0.4, n[2] + rt[2] * x * 0.45]); V.push([p, nn, x < 0 ? uv[0] : uv[2], y ? uv[1] : uv[3], [hue, y ? b1 : b0, y ? s1 : s0, tr]]); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const { P, N, veg, M, S } = G, pick = (lo, hi) => { for (let t = 0; t < 60; t++) { const i = Math.floor((1 - Math.pow(r(), 1.35)) * M * 0.985) + 0, k = Math.floor(r() * S), j = i * S + k; if (veg[j] > lo && veg[j] < hi && P[j * 3 + 1] > 5) return j; } return -1; };
  const out = [];
  for (let q = 0; q < count; q++) {
    const j = pick(0.45, 9); if (j < 0) break; const p = [P[j * 3], P[j * 3 + 1], P[j * 3 + 2]], n = [N[j * 3], N[j * 3 + 1], N[j * 3 + 2]], sz = lerp(2.4, 5.4, r() ** 1.8) * (opt.k || 1), a = r() * Math.PI, hue = r();
    const up = norm3([n[0] * 0.55, 1, n[2] * 0.55]), c = [p[0] - up[0] * sz * 0.22, p[1] - up[1] * sz * 0.22, p[2] - up[2] * sz * 0.22], nn = norm3([n[0] * 0.7, n[1] * 0.7 + 0.6, n[2] * 0.7]);
    for (const da of [0, 1.45]) { const rt = [Math.cos(a + da), 0, Math.sin(a + da)]; quad(c, rt, up, sz * 1.15, sz, cell(r() < 0.5 ? 0 : 1, 0), nn, hue, 0.35, 1, 0.05, 0.75, 0); }
  }
  out.push(I.length);
  for (let q = 0; q < count * 0.20; q++) { /* sulur menggantung */
    const j = pick(0.20, 0.70); if (j < 0) break; const n = norm3([N[j * 3], N[j * 3 + 1] * 0.25, N[j * 3 + 2]]), p = [P[j * 3] + n[0] * 0.7, P[j * 3 + 1] + 0.8, P[j * 3 + 2] + n[2] * 0.7], rt = norm3([-n[2], 0, n[0]]), h = lerp(4, 9, r()); if (p[1] - h < 3) continue;
    quad([p[0], p[1] - h, p[2]], rt, [0, 1, 0], h * 0.62, h, [0.504, 0.504, 0.80, 0.996], n, r(), 0.75, 0.7, 0.25, 0.02, 0);
  }
  for (let q = 0; q < (opt.palms || 0); q++) { /* palem */
    const j = pick(0.6, 9); if (j < 0) break; const p = [P[j * 3], P[j * 3 + 1] - 0.6, P[j * 3 + 2]], H = lerp(6.5, 11.5, r()), a = r() * TAU, lx = Math.cos(a) * 1.9, lz = Math.sin(a) * 1.9, top = [p[0] + lx, p[1] + H, p[2] + lz], ax = [lx, H, lz];
    const L = Math.hypot(...ax), up = ax.map(x => x / L); for (const da of [0, 1.57]) quad(p, [Math.cos(da), 0, Math.sin(da)], up, 0.52, L, [0.88, 0.52, 0.98, 0.98], [Math.cos(da + 0.8), 0.3, Math.sin(da + 0.8)], 0.5, 0.6, 0.9, 0, 0.25, 1);
    for (let f = 0; f < 9; f++) { const b = f / 9 * TAU + r() * 0.5, d = [Math.cos(b), 0, Math.sin(b)], sd = [-d[2], 0, d[0]], len = lerp(4.2, 5.6, r()), dr = lerp(0.35, 1.0, r()); let pp = top.slice(), el = 0.62 - r() * 0.5; for (let s = 0; s < 3; s++) { const seg = len / 3, np = [pp[0] + d[0] * Math.cos(el) * seg, pp[1] + Math.sin(el) * seg, pp[2] + d[2] * Math.cos(el) * seg], b0 = V.length, u0 = 0.004 + s / 3 * 0.492, u1 = 0.004 + (s + 1) / 3 * 0.492, nn = norm3([d[0] * 0.3, 1, d[2] * 0.3]); for (const [q2, uu, sw] of [[pp, u0, s / 3], [np, u1, (s + 1) / 3]]) for (const k of [-1, 1]) V.push([[q2[0] + sd[0] * k * 0.95, q2[1] - 0.22, q2[2] + sd[2] * k * 0.95], norm3([nn[0] + sd[0] * k * 0.5, nn[1], nn[2] + sd[2] * k * 0.5]), uu, k < 0 ? 0.504 : 0.996, [r() * 0.3 + 0.3, 0.95, 0.3 + sw, 0]]); I.push(b0, b0 + 1, b0 + 3, b0, b0 + 3, b0 + 2); pp = np; el -= dr * 0.75; } }
  }
  const B = rockBuffer(V.length); V.forEach((v, i) => writeRock(B, i, v[0], v[1], 0, v[2], v[3], v[4]));
  const half = Math.floor(out[0] * 0.6 / 12) * 12;
  return { name: 'leaf', fmt: 'rock', data: B.buf, index: V.length > 65535 ? new Uint32Array(I) : new Uint16Array(I), lods: [[0, I.length], [0, half], [0, 0]], rad: G.rad, two: true };
}

const TOWERS = [
  { R: 15, H: 60, p: 0.40, q: 0.86, seed: 3, lump: 0.30, tilt: 0.00, leaf: 300 },
  { R: 24, H: 46, p: 0.44, q: 0.84, seed: 17, lump: 0.36, tilt: 0.05, leaf: 460, palms: 4 },
  { R: 13, H: 86, p: 0.46, q: 0.90, seed: 29, lump: 0.27, tilt: 0.06, leaf: 280 },
  { R: 50, H: 30, p: 0.48, q: 0.80, seed: 41, lump: 0.40, tilt: 0.00, leaf: 760, palms: 16 },
  { R: 34, H: 66, p: 0.50, q: 0.88, seed: 57, lump: 0.46, tilt: 0.03, leaf: 620, palms: 5 },
  { R: 7.5, H: 24, p: 0.36, q: 0.84, seed: 71, lump: 0.28, tilt: 0.10, leaf: 120 },
];
function meshTower(sp, det) {
  const M = det, S = det, P = new Float32Array((M + 1) * S * 3), ao = new Float32Array((M + 1) * S), { R, H, seed } = sp, tiles = Math.max(2, Math.round(TAU * R / 13));
  for (let i = 0; i <= M; i++) {
    const v = i / M, ph = v * Math.PI / 2, cr = Math.pow(Math.max(Math.cos(ph), 0), sp.p), yy = -5 + (H + 5) * Math.pow(Math.sin(ph), sp.q);
    for (let k = 0; k < S; k++) {
      const a = k / S * TAU, cx = Math.cos(a), cz = Math.sin(a), r0 = R * cr, x0 = cx * r0, z0 = cz * r0;
      const l = fbm3(cx * cr * 1.25 + seed, yy / R * 0.55, cz * cr * 1.25 + seed * 2.1, 3), f1 = 1 - Math.abs(noise3(x0 / 5.2 + seed, yy / 17, z0 / 5.2)) * 2, f2 = 1 - Math.abs(noise3(x0 / 2.3, yy / 8 + seed, z0 / 2.3)) * 2, led = noise3(seed, yy / 6.5 + l * 2.2, seed + 9);
      let r = r0 * (1 + sp.lump * l * 2) + (f1 * 1.25 + f2 * 0.42) * Math.min(1, cr * 1.6) + led * 1.6 * cr;
      const nt = Math.exp(-(((yy - 0.9) / 2.1) ** 2)); r *= 1 - 0.13 * nt - Math.min(2.2 / R, 0.16) * nt * 0.9; r += Math.exp(-(((yy - 5.6) / 2.6) ** 2)) * 1.0; if (yy < -1) r *= 1 + (-1 - yy) * 0.05;
      const cap = 1 - cr, dy = cap * (fbm3(x0 / 13 + seed, 5, z0 / 13, 2) * H * 0.34) + sp.tilt * x0 * cap * 2;
      const o = (i * S + k) * 3; P[o] = cx * r + sp.tilt * yy * 0.8; P[o + 1] = yy + dy; P[o + 2] = cz * r;
      ao[i * S + k] = sat(0.50 + 0.26 * f1 + 0.18 * f2 + l * 0.7) * lerp(0.55, 1, smooth(0.4, 6, yy)) * 0.55 + 0.42;
    }
  }
  const G = gridSurface(M, S, P, (i, k) => [k / S * tiles, P[(i * S + mod(k, S)) * 3 + 1] / 13 + (i > M * 0.72 ? (i / M - 0.72) * R / 9 : 0)], { pole: true, flip: true, ao, vegTop: H });
  /* tabel radius untuk tabrakan yang persis mengikuti bentuk batu */
  const NY = 28, NA = 32, tab = new Float32Array(NY * NA);
  for (let j = 0; j < NA; j++) { const k = Math.round(j / NA * S) % S; for (let y = 0; y < NY; y++) { const Y = y / (NY - 1) * H; let rr = 0; for (let i = 0; i < M; i++) { const a = (i * S + k) * 3, b = ((i + 1) * S + k) * 3; if (P[a + 1] <= Y && P[b + 1] >= Y) { const t = (Y - P[a + 1]) / (P[b + 1] - P[a + 1] + 1e-6); rr = Math.max(rr, Math.hypot(lerp(P[a], P[b], t), lerp(P[a + 2], P[b + 2], t))); } } tab[y * NA + j] = rr; } }
  let rad = 0, top = 0; for (let i = 0; i < P.length; i += 3) { rad = Math.max(rad, Math.hypot(P[i], P[i + 2])); top = Math.max(top, P[i + 1]); }
  const mesh = { name: 'tower', fmt: 'rock', data: G.data, index: G.index, lods: G.lods, rad, top, R, H, tab, NY, NA, cy: top / 2, brad: Math.hypot(rad, top / 2 + 3) };
  mesh.leaf = leafCards(G, sp.seed * 7 + 1, sp.leaf, { palms: sp.palms, k: R < 10 ? 0.75 : 1 }); return mesh;
}
/* radius batu di ketinggian y dan arah a (ruang lokal) */
function towerRadius(m, y, a) {
  if (y > m.top || y < -4) return 0; const fy = clamp(y / m.H, 0, 1) * (m.NY - 1), fa = mod(a / TAU, 1) * m.NA, y0 = Math.min(fy | 0, m.NY - 2), a0 = (fa | 0) % m.NA, a1 = (a0 + 1) % m.NA, ty = fy - y0, ta = fa - (fa | 0), T = m.tab, n = m.NA;
  return lerp(lerp(T[y0 * n + a0], T[y0 * n + a1], ta), lerp(T[(y0 + 1) * n + a0], T[(y0 + 1) * n + a1], ta), ty);
}

const ARCH = { A: 27, B: 37, seg: 14 };
function meshArch(det) {
  const M = det, S = Math.round(det / 2 / 4) * 4, P = new Float32Array((M + 1) * S * 3), ao = new Float32Array((M + 1) * S), pts = [];
  const cen = f => { const x = ARCH.A * Math.cos(f) * (1 + 0.05 * Math.sin(f * 3)), y = ARCH.B * Math.sin(f) + noise3(f * 1.7, 2, 9) * 3.5; return [x, y, noise3(f * 1.3, 7, 3) * 5]; }, rho = f => lerp(6.0, 11.5, Math.pow(1 - Math.max(Math.sin(f), 0), 1.4));
  for (let i = 0; i <= M; i++) {
    const f = lerp(-0.20, Math.PI + 0.20, i / M), c = cen(f), n = norm3([Math.cos(f) * ARCH.B, Math.sin(f) * ARCH.A, 0]), rr = rho(f);
    for (let k = 0; k < S; k++) { const a = k / S * TAU, ca = Math.cos(a), sa = Math.sin(a), qx = n[0] * ca, qy = n[1] * ca, qz = sa, x0 = c[0] + qx * rr, y0 = c[1] + qy * rr, z0 = c[2] + qz * rr; const l = fbm3(x0 / 15, y0 / 15 + 4, z0 / 15, 3), g = 1 - Math.abs(noise3(x0 / 4.4, y0 / 11, z0 / 4.4 + 8)) * 2; let r = rr * (1 + l * 0.55) + g * 1.0; r *= 1 - 0.14 * Math.exp(-(((y0 - 1) / 2.2) ** 2)); const o = (i * S + k) * 3; P[o] = c[0] + qx * r; P[o + 1] = c[1] + qy * r; P[o + 2] = c[2] + qz * r * 1.12; ao[i * S + k] = sat(0.6 + 0.25 * g + l * 0.8) * (ca < 0 ? 0.68 : 1) * 0.6 + 0.36; }
  }
  const G = gridSurface(M, S, P, (i, k) => [k / S * 5, i / M * 9], { ao, flip: true }); for (let i = 0; i <= ARCH.seg; i++) { const f = i / ARCH.seg * Math.PI, c = cen(f); pts.push([c[0], c[1], c[2], rho(f) * 0.96]); }
  const mesh = { name: 'arch', fmt: 'rock', data: G.data, index: G.index, lods: G.lods, rad: 44, top: 48, cy: 22, brad: 50, pts }; mesh.leaf = leafCards(G, 99, 420, {}); return mesh;
}

/* ---------- atlas daun, digambar dengan canvas 2D ---------- */
function leafAtlas() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), r = RNG(8), h = N / 2;
  const leaf = (px, py, a, L, w, g) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.45, -w, L, 0); x.quadraticCurveTo(L * 0.45, w, 0, 0); x.fill(); x.strokeStyle = `rgba(${Math.min(g + 45, 255)},${Math.min(g + 45, 255)},${Math.min(g + 45, 255)},.8)`; x.lineWidth = 0.8; x.beginPath(); x.moveTo(0, 0); x.lineTo(L * 0.9, 0); x.stroke(); x.restore(); };
  for (let q = 0; q < 2; q++) { x.save(); x.beginPath(); x.rect(q * h + 1, 1, h - 2, h - 2); x.clip(); const cx = q * h + h / 2; const lob = q ? [[0, 0.40, 0.33], [-0.21, 0.60, 0.25], [0.22, 0.57, 0.26], [0, 0.75, 0.26]] : [[-0.10, 0.36, 0.28], [0.15, 0.44, 0.29], [-0.20, 0.64, 0.25], [0.12, 0.70, 0.29]]; for (let i = 0; i < 760; i++) { const t = i / 760, L = lob[(r() * 4) | 0], a = r() * TAU, d = Math.sqrt(r()) * L[2], px = cx + (L[0] + Math.cos(a) * d) * h, py = (L[1] + Math.sin(a) * d) * h, up = 1 - py / h, g = 38 + t * 120 + up * 70 + (r() - 0.5) * 46; leaf(px, py, a + (r() - 0.5) * 1.6, 11 + r() * 13, 3 + r() * 3.4, clamp(g, 20, 250) | 0); } x.restore(); }
  /* pelepah palem: pangkal di kiri */
  { const y0 = h + h / 2; x.strokeStyle = 'rgb(170,170,170)'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(2, y0); x.lineTo(h - 8, y0); x.stroke(); for (let i = 0; i < 58; i++) { const t = i / 58, px = 10 + t * (h - 26), L = h * 0.43 * Math.sin(Math.PI * Math.min(t * 0.92 + 0.13, 1)) + 7; for (const s of [-1, 1]) leaf(px, y0, s * (1.05 - t * 0.55) + (r() - 0.5) * 0.12, L * (0.9 + r() * 0.12), 3.6, (105 + r() * 110) | 0); } }
  /* sulur */
  x.save(); x.beginPath(); x.rect(h + 2, h + 2, h * 0.60 - 2, h - 4); x.clip(); for (let v = 0; v < 13; v++) { let px = h + 10 + v / 13 * h * 0.56, len = h * (0.45 + r() * 0.52); for (let y = 0; y < len; y += 4.2) { px += (r() - 0.5) * 2.2; const g = 70 + r() * 120 + (1 - y / len) * 30; leaf(px, h + 2 + y, Math.PI / 2 + (r() - 0.5) * 2.6, 8 + r() * 7, 3.1, g | 0); } } x.restore();
  /* batang */
  for (let y = 0; y < h; y += 5) { const g = 120 + ((y / 5) % 2) * 45 + r() * 25; x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(h + h * 0.70, h + y, h * 0.30, 5); }
  return c;
}
