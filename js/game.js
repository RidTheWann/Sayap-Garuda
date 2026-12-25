'use strict';
/* Aturan main: Garuda, musuh, boss Naga, peluru, skor, kombo, berkah, kamera. */

const NAGA = [
  { name: 'Naga Segara', sub: 'Penjaga laut pagi', c: [0.015, 0.085, 0.075, 0.10, 0.52, 0.40, 0.95, 0.72, 0.35] },
  { name: 'Naga Kencana', sub: 'Sisik emas matahari', c: [0.16, 0.09, 0.03, 0.95, 0.62, 0.20, 0.92, 0.86, 0.72] },
  { name: 'Naga Geni', sub: 'Api di langit senja', c: [0.030, 0.012, 0.012, 0.62, 0.10, 0.045, 1.0, 0.45, 0.15] },
  { name: 'Naga Wulan', sub: 'Cahaya bulan purnama', c: [0.018, 0.028, 0.10, 0.12, 0.42, 0.95, 0.72, 0.85, 1.0] },
];
const BERKAH = [
  { id: 'kembar', n: 'Bulu Kembar', d: 'Tambah satu lajur tembakan', max: 3, f: u => { u.lanes++; } },
  { id: 'paruh', n: 'Paruh Api', d: 'Kekuatan tembakan naik 35%', max: 5, f: u => { u.dmg *= 1.35; } },
  { id: 'angin', n: 'Angin Timur', d: 'Tembakan 22% lebih cepat', max: 4, f: u => { u.rate *= 1.22; } },
  { id: 'sisik', n: 'Sisik Baja', d: 'Tambah 1 nyawa dan pulihkan semua', max: 3, f: (u, P) => { P.max++; P.hp = P.max; } },
  { id: 'magnet', n: 'Magnet Emas', d: 'Permata tertarik dari jauh, energi naik', max: 3, f: u => { u.mag += 5.5; u.en *= 1.25; } },
  { id: 'roh', n: 'Bulu Pemburu', d: 'Lepaskan bulu pengejar tiap beberapa detik', max: 3, f: u => { u.hom++; } },
  { id: 'fajar', n: 'Perisai Fajar', d: 'Perisai penahan satu serangan, pulih sendiri', max: 2, f: u => { u.shield++; u.shT = 0; } },
  { id: 'kilat', n: 'Sayap Kilat', d: 'Elak lebih sering dan melukai musuh', max: 3, f: u => { u.dash *= 0.72; u.dashD += 6; } },
];

const G = {
  state: 'load', s: 0, t: 0, ts: 1, slowT: 0, slowK: 1, stop: 0, stage: 0, stS: 0, bossS: 1e9, score: 0, disp: 0, mult: 1, chain: 0, chT: 0, best: 0, gates: 0, kills: 0, bosses: 0, near: 0, gateRow: 0, run0: 0, maxMult: 1, ev: [], evi: 0, camT: 0, shake: 0, orbit: 0.35, wake: [], first: true, mode: 'title', over: 0, pick: null, banner: 0, cine: 0, gemRow: 0, gemT: 0, set: null, sens: 1,
};
const P = { px: 0, py: 12, vx: 0, vy: 0, tx: 0, ty: 12, bank: 0, pit: 0, roll: 0, hp: 5, max: 5, inv: 0, dash: 0, dd: 1, dcd: 0, en: 0, v: 62, boost: 0, ph: 0, eff: 0, flash: 0, x: 0, z: 0, die: 0, fire: 0, homT: 0, sh: 0, aim: null, low: 0, storm: 0 };
let U = null;
const freshU = () => ({ lanes: 2, dmg: 1, rate: 1, mag: 6.5, en: 1, hom: 0, shield: 0, shT: 0, dash: 1, dashD: 0, got: {} });
const IN = { kx: 0, ky: 0, mx: 0, my: 0, mouse: false, dash: false, storm: false, dx: 0, dy: 0 };

const mk = (n, f) => Array.from({ length: n }, f);
const SH = mk(90, () => ({ on: 0 })), EB = mk(200, () => ({ on: 0 })), EN = mk(40, () => ({ on: 0 }));
const pool = a => { for (let i = 0; i < a.length; i++) if (!a[i].on) return a[i]; return null; };
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- jejak ujung sayap ---------- */
const TL = [new Float32Array(TRN * 3), new Float32Array(TRN * 3)]; let tlN = 0;
function pushTrail(h, x, y, z) { h.copyWithin(3, 0, TRN * 3 - 3); h[0] = x; h[1] = y; h[2] = z; }

/* ---------- ular/naga: badan mengikuti jejak kepala ---------- */
class Spine {
  constructor(n, gap) { this.n = n; this.gap = gap; this.st = 1.8; this.N = Math.ceil(n * gap / this.st) + 8; this.S = new Float64Array(this.N); this.X = new Float64Array(this.N); this.Y = new Float64Array(this.N); this.h = 0; this.r = 0; this.J = new Float32Array(SPJ * 4); this.U = new Float32Array(SPJ * 3); this.P = new Float32Array(SPJ * 3); this.hs = this.hx = this.hy = 0; }
  init(s, x, y, back) { for (let i = 0; i < this.N; i++) { const k = (this.N - 1 - i); this.S[i] = s + back * k * this.st; this.X[i] = x; this.Y[i] = y; } this.h = this.N - 1; this.r = 0; this.hs = s; this.hx = x; this.hy = y; }
  move(s, x, y) { let ls = this.S[this.h], lx = this.X[this.h], ly = this.Y[this.h], d = Math.hypot(s - ls, x - lx, y - ly), g = 0; while (d >= this.st && g++ < 60) { const t = this.st / d; ls += (s - ls) * t; lx += (x - lx) * t; ly += (y - ly) * t; this.h = (this.h + 1) % this.N; this.S[this.h] = ls; this.X[this.h] = lx; this.Y[this.h] = ly; d = Math.hypot(s - ls, x - lx, y - ly); } this.r = d; this.hs = s; this.hx = x; this.hy = y; }
  at(D, o) { let s, x, y; if (D <= this.r) { const t = this.r > 0 ? D / this.r : 0, h = this.h; s = lerp(this.hs, this.S[h], t); x = lerp(this.hx, this.X[h], t); y = lerp(this.hy, this.Y[h], t); } else { const q = (D - this.r) / this.st, i = Math.min(q | 0, this.N - 2), t = q - i, a = mod(this.h - i, this.N), b = mod(this.h - i - 1, this.N); s = lerp(this.S[a], this.S[b], t); x = lerp(this.X[a], this.X[b], t); y = lerp(this.Y[a], this.Y[b], t); } o[0] = s; o[1] = x; o[2] = y; return o; }
}
const V0 = [0, 0, 0], V1 = [0, 0, 0], V2 = [0, 0, 0], V3 = [0, 0, 0];

/* ================= BOSS ================= */
const BO = { on: 0, sp: new Spine(52, 4.0), hp: 1, max: 1, t: 0, st: 'swim', stT: 0, rear: 0, hs: 0, hx: 0, hy: 0, dir: [0, 0, -1], jaw: 0.1, fl: 0, sho: 0, cnt: 0, beam: 0, bx: 0, by: 0, bd: 1, pal: 0, ah: 160, ox: 0, oy: -14, die: 0, seq: 0, ph: 0, sum: 0, sx: 0, chg: 0, dvx: 0 };
function bossStart() {
  const n = NAGA[G.stage % 4]; BO.on = 1; BO.pal = G.stage % 4; R.ngCol.set(n.c); BO.max = BO.hp = 300 + G.stage * 150; BO.t = 0; BO.st = 'intro'; BO.stT = 0; BO.rear = 0; BO.jaw = 0.1; BO.fl = 0; BO.die = 0; BO.seq = 0; BO.sum = 0; BO.beam = 0; BO.chg = 0; BO.sx = -46; BO.sp.init(G.s + 210, -60, -16, 1);
  G.mode = 'boss'; G.cine = 3.4; UI.banner(n.name, n.sub); AU.sfx('roar'); AU.mood(3); UI.boss(n.name, 1); UI.show('boss', true);
}
const ATT = ['fan', 'dive', 'beam', 'spiral', 'dive', 'fan', 'beam'];
function bossState(st) { BO.st = st; BO.stT = 0; BO.cnt = 0; BO.sho = 0; if (st === 'dive') { BO.ox = clamp(P.px, -16, 16); BO.dvx = 0; } if (st === 'beam') { BO.bd = Math.random() < 0.5 ? -1 : 1; BO.beam = 0; BO.bx = -BO.bd * 21; BO.by = P.py; } }
function bossUpdate(dt) {
  if (!BO.on) return; BO.t += dt; BO.stT += dt; BO.fl = Math.max(0, BO.fl - dt * 3.2); const T = BO.stT, hard = Math.min(G.stage, 6), fast = 1 + hard * 0.06 + (BO.hp < BO.max * 0.5 ? 0.18 : 0); let rear = 0, ah = 98, ox = 0, oy = 0;
  if (BO.die > 0) return bossDying(dt);
  switch (BO.st) {
    case 'intro': { const k = clamp(T / 3.2, 0, 1); ah = 150 - 40 * k; ox = lerp(-52, 40, smooth(0, 1, k)); oy = -14 + Math.sin(k * Math.PI) * 44; if (T > 0.55 && T - dt <= 0.55) { splash(G.s + 146, -40, 3.2); AU.sfx('splash'); G.shake = 0.7; } if (T > 3.2) { splash(G.s + ah, ox, 3); AU.sfx('splash'); bossState('swim'); } break; }
    case 'swim': { ah = 100 + Math.sin(BO.t * 0.7) * 14; ox = Math.sin(BO.t * 1.15) * 27; oy = 3 + Math.sin(BO.t * 2.5) * 13; if (T > 3.0 / fast) { bossState(ATT[BO.seq++ % ATT.length]); if (BO.hp < BO.max * 0.6 && BO.sum < 1 || BO.hp < BO.max * 0.3 && BO.sum < 2) { BO.sum++; squad(3 + Math.min(hard, 3), 'v'); } } break; }
    case 'fan': { rear = 1; ah = 98; ox = Math.sin(BO.t * 0.9) * 16; oy = -1.5 + Math.sin(BO.t * 2.2) * 3; BO.jaw = damp(BO.jaw, T > 0.8 ? 0.62 : 0.2, 8, dt); BO.sho -= dt; if (T > 1.0 && BO.sho <= 0 && BO.cnt < 3 + (hard > 2 ? 1 : 0)) { BO.sho = 0.95 / fast; BO.cnt++; const n = 6 + Math.min(hard, 4) + (BO.cnt & 1); for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.135; shootAt(BO.hs - 6, BO.hx, BO.hy - 1, 27 * fast, a, (Math.random() - 0.5) * 0.10, 1); } BO.fl = 0.3; AU.sfx('spit'); muzzle(); } if (T > 1.4 + (3 + (hard > 2 ? 1 : 0)) * 0.95 / fast) bossState('swim'); break; }
    case 'spiral': { rear = 1; ah = 98; ox = Math.sin(BO.t * 0.8) * 13; oy = -1.5 + Math.sin(BO.t * 2.2) * 3; BO.jaw = damp(BO.jaw, T > 0.8 ? 0.6 : 0.2, 8, dt); BO.sho -= dt; if (T > 1.0 && T < 4.0 && BO.sho <= 0) { BO.sho = 0.105 / fast; BO.cnt++; const a = BO.cnt * 0.62; for (const k of hard > 1 ? [0, Math.PI] : [0]) shootAt(BO.hs - 6, BO.hx, BO.hy - 1, 25 * fast, Math.cos(a + k) * 0.34, Math.sin(a + k) * 0.28, 1); if (BO.cnt % 3 === 0) { AU.sfx('spit', 0.5); muzzle(); } } if (T > 4.6) bossState('swim'); break; }
    case 'beam': { rear = 1; ah = 98; ox = -BO.bd * 9; oy = -1; BO.chg = T < 1.25 ? sat(T / 1.25) : Math.max(0, BO.chg - dt * 3); BO.jaw = damp(BO.jaw, T > 0.4 ? 0.75 : 0.2, 7, dt); if (T < 1.25) { BO.by = damp(BO.by, P.py, 3.2, dt); if (T - dt <= 0) AU.sfx('charge'); } else if (T < 3.5) { if (!BO.beam) { AU.sfx('laser'); BO.beam = 1; } BO.bx += BO.bd * dt * 19.5 * fast; BO.by = damp(BO.by, P.py, 0.55 + hard * 0.08, dt); G.shake = Math.max(G.shake, 0.22); if (Math.hypot(P.px - BO.bx, P.py - BO.by) < 1.95) hurt(); } else BO.beam = 0; if (T > 4.0) { BO.beam = 0; bossState('swim'); } break; }
    case 'dive': { const d = 1.5; if (T < d) { ah = lerp(98, 74, smooth(0, d, T)); oy = -15; BO.ox = damp(BO.ox, clamp(P.px, -18, 18), 1.6, dt); ox = BO.ox; if (T > 0.5) { addSplat(PATH.x(G.s + 78) + BO.ox, -(G.s + 78), 15 + Math.sin(T * 22) * 1.5, 2, 0.72, 1.4); if (Math.random() < 0.5) emit(PATH.x(G.s + 78) + BO.ox + rnd(-7, 7), 0.3, -(G.s + 78) + rnd(-7, 7), rnd(-1, 1), rnd(5, 11), -rnd(20, 40), 0.9, 0.7, 2.2, 0.8, 9, 1, 1, 1, 2); } } else { const k = clamp((T - d) / 2.1, 0, 1); if (T - dt < d) { splash(G.s + 76, BO.ox, 3.6); AU.sfx('splash'); AU.sfx('roar', 0.6); G.shake = 0.8; } ah = lerp(74, 128, k); ox = BO.ox + k * k * (BO.ox > 0 ? -22 : 22); oy = -15 + Math.sin(k * Math.PI) * 44; BO.jaw = damp(BO.jaw, 0.6 * (1 - k), 6, dt); if (k >= 1) bossState('swim'); } break; }
  }
  if (BO.st !== 'fan' && BO.st !== 'spiral' && BO.st !== 'beam' && BO.st !== 'dive') BO.jaw = damp(BO.jaw, 0.12, 4, dt);
  BO.rear = damp(BO.rear, rear, 3.2, dt); const q = BO.st === 'intro' || BO.st === 'dive' ? 14 : 3.4; BO.ah = damp(BO.ah, ah, q, dt); BO.sx = damp(BO.sx, ox, q, dt); BO.oy = damp(BO.oy, oy, BO.st === 'swim' ? 9 : q, dt); BO.sp.move(G.s + BO.ah, BO.sx, BO.oy); bossPose(dt);
  /* badan ular bisa menabrak pemain */
  if (P.inv <= 0 && P.dash <= 0 && BO.t > 6.4) for (let i = 0; i < BO.sp.n; i++) { const s = BO.sp.P[i * 3], r = BO.sp.J[i * 4 + 3]; if (Math.abs(s - G.s) < r && Math.hypot(BO.sp.P[i * 3 + 1] - P.px, BO.sp.P[i * 3 + 2] - P.py) < r * 0.86 + 0.6) { hurt(); break; } }
}
const NK = 13;
function bossPose() {
  const sp = BO.sp, n = sp.n, w = BO.rear; const hs0 = G.s + 43, hx0 = BO.sx * 0.9 + Math.sin(BO.t * 1.3) * 3, hy0 = 17.5 + Math.sin(BO.t * 1.9) * 2.2; sp.at(0, V0); sp.at(4, V1); const hs = lerp(V0[0], hs0, w), hx = lerp(V0[1], hx0, w), hy = lerp(V0[2], hy0, w) + Math.sin(w * Math.PI) * 6; BO.hs = hs; BO.hx = hx; BO.hy = hy;
  /* arah kepala: maju mengikuti jejak, atau menoleh ke pemain */
  let dx = V0[1] - V1[1], dy = V0[2] - V1[2], ds = V0[0] - V1[0]; const l = Math.hypot(dx, dy, ds) || 1; dx /= l; dy /= l; ds /= l; const tx = P.px - hx, ty = P.py - hy, tz = G.s - hs, tl = Math.hypot(tx, ty, tz) || 1; const sd = BO.sx > 0 ? -1 : 1, a = w * Math.PI; let fx = lerp(dx, tx / tl, w) + Math.sin(a) * 0.9 * sd, fy = lerp(dy, ty / tl, w), fs = Math.cos(a) * (w < 0.5 ? ds : 1) * (1); if (w > 0.5) fs = lerp(0, tz / tl, (w - 0.5) * 2); const fl = Math.hypot(fx, fy, fs) || 1; fx /= fl; fy /= fl; fs /= fl; BO.dir[0] = fx; BO.dir[1] = fy; BO.dir[2] = fs;
  const S = 2.55, b0 = hs - fs * 2.3 * S, b1 = hx - fx * 2.3 * S, b2 = hy - fy * 2.3 * S; sp.at(NK * sp.gap + 4, V3);
  for (let i = 0; i < n; i++) {
    sp.at(i * sp.gap + 4, V2); let s = V2[0], x = V2[1], y = V2[2], ux = 0, uy = 1, uz = 0; const e = i / (n - 1);
    if (i < NK) { const t = i / NK, it = 1 - t, c1 = 3 * it * it * t, c2 = 3 * it * t * t, c0 = it * it * it, c3 = t * t * t, k = Math.max(w, Math.pow(it, 3)); const L = 15 * Math.max(w, 0.35), X = c0 * b1 + c1 * (b1 - fx * L) + c2 * (V3[1] + sd * 3 * w) + c3 * V3[1], Y = c0 * b2 + c1 * (b2 - fy * L - 1 * w) + c2 * lerp(V3[2], V3[2] + 10, w) + c3 * V3[2], Q = c0 * b0 + c1 * (b0 - fs * L) + c2 * (V3[0] + 12) + c3 * V3[0]; s = lerp(s, Q, k); x = lerp(x, X, k); y = lerp(y, Y, k); const q = Math.sin(t * Math.PI) * w; ux = sd * q; uy = 1 - q * 0.95; uz = -0.3 * q; }
    y -= smooth(G.s + 2, G.s - 9, s) * 26; /* ekor menyelam sebelum sampai ke kamera */
    const r = (e < 0.22 ? lerp(2.55, 3.75, smooth(0, 0.22, e)) : lerp(3.75, 0.14, Math.pow((e - 0.22) / 0.78, 1.7))) * (1 + 0.03 * Math.sin(BO.t * 5 - i * 0.5)); sp.P[i * 3] = s; sp.P[i * 3 + 1] = x; sp.P[i * 3 + 2] = y; sp.J[i * 4] = PATH.x(s) + x; sp.J[i * 4 + 1] = y; sp.J[i * 4 + 2] = -s; sp.J[i * 4 + 3] = r; sp.U[i * 3] = ux; sp.U[i * 3 + 1] = uy; sp.U[i * 3 + 2] = uz;
  }
}
function wetJoints(sp, k) { for (let i = 0; i < sp.n - 1; i++) { const a = sp.J[i * 4 + 1], b = sp.J[i * 4 + 5]; if (a * b < 0) { const t = a / (a - b), x = lerp(sp.J[i * 4], sp.J[i * 4 + 4], t), z = lerp(sp.J[i * 4 + 2], sp.J[i * 4 + 6], t), r = sp.J[i * 4 + 3]; addSplat(x, z, r * 3.6, 1, 0, 1.5); addSplat(x, z, r * (4 + 1.5 * Math.sin(R.time * 5 + i)), 2, 0.7, 0.7); if (Math.random() < 0.55 * k) emit(x + rnd(-r, r), 0.4, z + rnd(-r, r), rnd(-3, 3), rnd(4, 10), rnd(-6, 2), 0.9, 0.6 * r * 0.5, 1.5 * r * 0.5, 0.9, 9, 1, 1, 1, 2); } } }
function muzzle() { const x = PATH.x(BO.hs) + BO.hx, z = -BO.hs; for (let i = 0; i < 8; i++) emit(x + BO.dir[0] * 6, BO.hy + BO.dir[1] * 6 - 0.6, z - BO.dir[2] * 6, rnd(-9, 9), rnd(-7, 7), rnd(0, 16), 0.4, 0.25, 0.05, 2, 0, 4, 1.4, 0.4, 0); }
function bossHit(d) { if (!BO.on || BO.die > 0 || BO.st === 'intro') return; BO.hp -= d; BO.fl = Math.min(0.5, BO.fl + 0.16); UI.boss(null, BO.hp / BO.max); if (BO.hp <= 0) { BO.hp = 0; BO.die = 0.001; BO.beam = 0; BO.chg = 0; for (const b of EB) if (b.on) { b.on = 0; W.gem(b.s, clamp(b.ox, -24, 24), clamp(b.oy, 3, 38)); } for (const e of EN) if (e.on) killEnemy(e, true); slow(1.3, 0.28); AU.sfx('roar'); AU.mood(1); G.cine = 5; G.score += 5000 * (G.stage + 1); UI.pop('Naga tumbang!  +' + fmt(5000 * (G.stage + 1)), 'big'); G.bosses++; } }
function bossDying(dt) {
  BO.die += dt; const T = BO.die, sp = BO.sp; BO.ah = damp(BO.ah, 120, 1, dt); BO.sx = damp(BO.sx, 0, 1, dt); BO.oy = lerp(BO.oy, T < 1.6 ? 20 : -26, 1 - Math.exp(-dt * (T < 1.6 ? 2.6 : 1.2))); BO.rear = damp(BO.rear, 0, 2.5, dt); sp.move(G.s + BO.ah, BO.sx, BO.oy); BO.jaw = damp(BO.jaw, 0.7, 4, dt); bossPose(); BO.sho -= dt; BO.fl = 0.16 + 0.16 * Math.sin(T * 40);
  if (BO.sho <= 0 && T < 3.4) { BO.sho = 0.11; const i = (BO.cnt++ * 7) % (sp.n - 6), x = sp.J[i * 4], y = sp.J[i * 4 + 1], z = sp.J[i * 4 + 2]; if (y > -2) { boom(x, y, z, 1.6, 1); AU.sfx('boom', 0.6); G.shake = Math.max(G.shake, 0.45); } }
  if (T > 3.4) { boom(PATH.x(BO.hs) + BO.hx, Math.max(BO.hy, 2), -BO.hs, 4, 1); splash(BO.hs, BO.hx, 4); AU.sfx('boom'); G.shake = 1; for (let i = 0; i < 46; i++) W.gem(G.s + 60 + i * 6, Math.sin(i * 0.42) * 14, 13 + Math.cos(i * 0.31) * 7); BO.on = 0; BO.die = 0; UI.show('boss', false); G.after = 1.6; }
}
function bossDraw() {
  if (!BO.on) return; const sp = BO.sp; addNaga(sp.J, sp.U, sp.n, BO.fl, true, BO.pal); wetJoints(sp, 1); const x = PATH.x(BO.hs) + BO.hx, z = -BO.hs, yw = Math.atan2(-BO.dir[0], BO.dir[2]), S = 2.55; setTM(x - R.org[0], BO.hy, z - R.org[2], yw + PATH.yaw(BO.hs) * (1 - BO.rear), Math.asin(clamp(BO.dir[1], -1, 1)), 0, S); addItem(R.meshes.nagaHead, 0.4, BO.fl, BO.chg * 2.5 + (BO.beam ? 3 : 0), BO.jaw, x - R.org[0], BO.hy, z - R.org[2], 14, 15);
  const mx = x + BO.dir[0] * 7.4, my = BO.hy + BO.dir[1] * 7.4 - 1.1, mz = z - BO.dir[2] * 7.4; if (BO.st === 'fan' && BO.stT > 0.4 && BO.stT < 3.6 || BO.st === 'spiral' && BO.stT > 0.4 && BO.stT < 4) addGlow(mx, my, mz, 3 + Math.sin(R.time * 30) * 0.5, 2.2, 0.7, 0.18, 0);
  if (BO.chg > 0 || BO.beam) { const k = Math.max(BO.chg, BO.beam); addGlow(mx, my, mz, 3 + 6 * k, 1.6 * k, 0.55 * k, 2.2 * k, 0); addGlow(mx, my, mz, 2.2 + 2 * k + Math.sin(R.time * 40) * 0.4, 1.2, 0.5, 2.4, 1); const ax = PATH.x(G.s) + BO.bx, L = 1.35, ex = mx + (ax - mx) * L, ey = my + (BO.by - my) * L, ez = mz + (-G.s - mz) * L; if (BO.beam) { addBolt(mx, my, mz, ex, ey, ez, 2.3, 1.7, 0.55, 2.8, 1, 1); addSplat(ax, -G.s, 9, 1, 0, 0.8); } else addBolt(mx, my, mz, ex, ey, ez, 0.35, 2.4, 0.4, 1.4, BO.chg * 0.8, 3); }
}

/* ================= musuh ================= */
function spawn(ty) { const e = pool(EN); if (!e) return null; e.on = 1; e.ty = ty; e.t = 0; e.fl = 0; e.sho = rnd(1.2, 2.6); e.ph = Math.random() * 6; e.hit = 0; e.r = 2.2; e.s = G.s + 260; e.ox = 0; e.oy = 14; e.fuse = 0; e.chg = 0; e.dy = 0; e.z = null; return e; }
function squad(n, form) {
  const cx = rnd(-7, 7), cy = rnd(11, 19), sd = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i < n; i++) { const e = spawn('topeng'); if (!e) return; e.max = e.hp = 3 + G.stage * 1.6; const k = i - (n - 1) / 2; e.hx = cx + (form === 'v' || form === 'line' ? k * 8.2 : Math.cos(i / n * TAU) * 10); e.hy = clamp(cy + (form === 'v' ? Math.abs(k) * 3.4 : form === 'ring' ? Math.sin(i / n * TAU) * 7.5 : 0), 6, 33); e.ah = rnd(44, 50) + (form === 'v' ? Math.abs(k) * 3 : 0); e.av = 0; e.dl = i * 0.16; e.fx = form === 'ring' ? 0 : sd * 70; e.fy = form === 'ring' ? 46 : e.hy + 16; e.life = rnd(10, 12.5); e.r = 2.5; e.sho = 2 + i * 0.35 + rnd(0, 0.8); e.ring = form === 'ring' ? i / n * TAU : -1; e.cx = cx; e.cy = clamp(cy, 12, 22); }
}
function mines(s, k) { const hole = rnd(-9, 9), hy = rnd(9, 20); for (let i = 0; i < k; i++) { const e = spawn('ranjau'); if (!e) return; e.max = e.hp = 2; e.s = s + rnd(-5, 5); let a = 0; do { e.ox = rnd(-20, 20); e.oy = rnd(5, 28); } while (Math.hypot(e.ox - hole, e.oy - hy) < 7.5 && a++ < 20); e.r = 2.0; } W.gem(s, hole, hy); W.gem(s + 6, hole, hy); W.gem(s - 6, hole, hy); }
const snakes = mk(3, () => ({ on: 0, sp: new Spine(20, 1.7) }));
function serpent() { const z = snakes.find(q => !q.on); if (!z) return; const e = spawn('ular'); if (!e) return; z.on = 1; e.z = z; e.max = e.hp = 16 + G.stage * 7; e.r = 1.7; e.sd = Math.random() < 0.5 ? -1 : 1; e.ah = 170; e.sho = 2.4; z.sp.init(G.s + 170, e.sd * 40, -8, 1); }
function enemyUpdate(dt) {
  for (const e of EN) {
    if (!e.on) continue; e.t += dt; e.fl = Math.max(0, e.fl - dt * 8); if (e.hit > 0) e.hit -= dt;
    if (e.ty === 'topeng') {
      const T = e.t - e.dl, k = smooth(0, 1.7, T), out = smooth(e.life, e.life + 1.6, T); let hx = e.hx, hy = e.hy; if (e.ring >= 0) { const a = e.ring + e.t * 0.75; hx = e.cx + Math.cos(a) * 10.5; hy = e.cy + Math.sin(a) * 8; } hx += Math.sin(e.t * 0.9 + e.ph) * 3.2; hy += Math.sin(e.t * 1.35 + e.ph) * 1.8;
      /* menghindari batu di jalurnya */
      let av = 0; for (const o of W.st) if (o.near && o.kind === 'tower' && o.s > e.s - 16 && o.s < e.s + 46) { const w = o.mesh.R * o.sc * 1.25 + 3.2, d = hx + av - o.ox; if (Math.abs(d) < w && hy < o.mesh.H * o.sc) av += (d >= 0 ? w - d : -w - d); } e.av = damp(e.av, clamp(av, -26, 26), 4.5, dt); hx += e.av;
      e.ox = lerp(lerp(e.fx, hx, k), hx * 0.4, out); e.oy = lerp(lerp(e.fy, hy, k), hy + 40, out); e.s = G.s + lerp(lerp(150, e.ah, k), e.ah + 60, out); if (out >= 1) { e.on = 0; continue; }
      if (k >= 1 && out <= 0) { e.sho -= dt; e.chg = sat(1 - e.sho / 0.55); if (e.sho <= 0) { e.sho = rnd(2.4, 3.6) / (1 + G.stage * 0.08); const n = G.stage > 1 && Math.random() < 0.5 ? 3 : 1; for (let i = 0; i < n; i++) shootAt(e.s - 2, e.ox, e.oy - 0.5, 29 + Math.min(G.stage, 6) * 2.2, (i - (n - 1) / 2) * 0.12, 0, 0); AU.sfx('spit', 0.35); } } else e.chg = 0;
    } else if (e.ty === 'ranjau') { if (e.s < G.s - 10) { e.on = 0; continue; } e.dy = Math.sin(e.t * 1.6 + e.ph) * 0.8; }
    else { /* ular kecil: meliuk dari depan, melewati pemain */
      const T = e.t; e.ah = 170 - T * 21 + Math.max(0, T - 4) * 12; const a = T * 2.1 + e.ph, ox = e.sd * 5 + Math.sin(a) * 15, oy = 12 + Math.sin(a * 1.4 + 1) * 11; e.z.sp.move(G.s + e.ah, ox, oy); e.s = G.s + e.ah; e.ox = ox; e.oy = oy; if (e.ah < -60 || T > 15) { e.on = 0; e.z.on = 0; continue; } e.sho -= dt; if (e.sho <= 0 && e.ah > 45) { e.sho = 1.7; shootAt(e.s, ox, oy, 33, 0, 0, 0); shootAt(e.s, ox, oy, 33, 0.10, 0, 0); AU.sfx('spit', 0.3); }
      const sp = e.z.sp; for (let i = 0; i < sp.n; i++) { sp.at(i * sp.gap, V2); V2[2] -= smooth(G.s + 1, G.s - 8, V2[0]) * 22; const q = i / (sp.n - 1); sp.P[i * 3] = V2[0]; sp.P[i * 3 + 1] = V2[1]; sp.P[i * 3 + 2] = V2[2]; sp.J[i * 4] = PATH.x(V2[0]) + V2[1]; sp.J[i * 4 + 1] = V2[2]; sp.J[i * 4 + 2] = -V2[0]; sp.J[i * 4 + 3] = 0.98 * (q < 0.2 ? lerp(0.72, 1, q * 5) : lerp(1, 0.08, (q - 0.2) / 0.8)); sp.U[i * 3 + 1] = 1; if (P.inv <= 0 && P.dash <= 0 && Math.abs(V2[0] - G.s) < 1.8 && Math.hypot(V2[1] - P.px, V2[2] - P.py) < 1.7) hurt(); }
    }
    /* tabrakan langsung */
    if (Math.abs(e.s - G.s) < e.r + 1 && Math.hypot(e.ox - P.px, e.oy + (e.dy || 0) - P.py) < e.r + 0.7) { if (P.dash > 0) { hitEnemy(e, 8 + U.dashD); if (e.ty === 'ranjau') { killEnemy(e); addChain(1); } } else if (e.ty === 'ranjau') { killEnemy(e); hurt(); } else hurt(); }
  }
}
function hitEnemy(e, d) { if (!e.on) return; e.hp -= d; e.fl = 1; if (e.hp <= 0) { killEnemy(e); } }
function killEnemy(e, quiet) {
  if (!e.on) return; e.on = 0; const x = PATH.x(e.s) + e.ox, y = e.oy + (e.dy || 0), z = -e.s; e.dy = 0; boom(x, y, z, e.ty === 'topeng' ? 1.5 : 1.7, e.ty === 'topeng' ? 0 : 1); if (e.z) { for (let i = 0; i < e.z.sp.n; i += 3) boom(e.z.sp.J[i * 4], e.z.sp.J[i * 4 + 1], e.z.sp.J[i * 4 + 2], 0.8, 1); e.z.on = 0; e.z = null; }
  AU.sfx('boom', quiet ? 0.3 : 0.7); if (quiet) return; G.kills++; addChain(1); const v = { topeng: 150, ranjau: 60, ular: 500 }[e.ty]; score(v); if (e.ty !== 'ranjau') for (let i = 0; i < (e.ty === 'ular' ? 9 : 3); i++) W.gem(e.s + i * 4, clamp(e.ox + rnd(-2, 2), -24, 24), clamp(e.oy + rnd(-2, 2), 3, 37)); G.shake = Math.max(G.shake, 0.18);
  if (e.ty === 'ranjau') for (const o of EN) if (o.on && o !== e && Math.hypot(o.s - e.s, o.ox - e.ox, o.oy - e.oy) < 11) o.fuse = 0.09 + Math.random() * 0.1;
}
function enemyDraw() {
  for (const e of EN) {
    if (!e.on) continue; const x = PATH.x(e.s) + e.ox, y = e.oy + (e.dy || 0), z = -e.s, rx = x - R.org[0], rz = z - R.org[2];
    if (e.ty === 'topeng') { const yaw = PATH.yaw(e.s) + clamp((e.ox - P.px) * 0.012, -0.5, 0.5) * -1; setTM(rx, y, rz, yaw, Math.sin(e.t * 2 + e.ph) * 0.08, Math.sin(e.t * 1.7 + e.ph) * 0.12, 2.3); addItem(R.meshes.topeng, e.ph, e.fl, (e.chg || 0) * 2.2, 0, rx, y, rz, 5, 15); addGlow(x, y - 2.6, z, 1.6 + 0.3 * Math.sin(e.t * 20), 1.1, 0.4, 0.08, 0); if (e.chg > 0) addGlow(x, y - 1.2, z + 2, 2.4 * e.chg, 1.6, 0.5, 0.12, 0); }
    else if (e.ty === 'ranjau') { setTM(rx, y, rz, e.t * 0.8 + e.ph, e.t * 0.5, 0, 1.35); addItem(R.meshes.ranjau, e.ph, e.fl, 0.5 + 0.5 * Math.sin(e.t * 6 + e.ph), 0, rx, y, rz, 3, 15); addGlow(x, y, z, 2.8 + 0.4 * Math.sin(e.t * 6 + e.ph), 0.55, 0.14, 0.03, 0); }
    else { const sp = e.z.sp; addNaga(sp.J, sp.U, sp.n, e.fl, false, 0); wetJoints(sp, 0.4); sp.at(0, V0); sp.at(2.5, V1); const dx = V0[1] - V1[1] + PATH.dx(e.s) * (V0[0] - V1[0]), dy = V0[2] - V1[2], ds = V0[0] - V1[0], l = Math.hypot(dx, dy, ds) || 1; setTM(rx, y, rz, Math.atan2(-dx / l, ds / l), Math.asin(dy / l), 0, 0.62); addItem(R.meshes.nagaHead, 0.2, e.fl, 0.4, 0.35 + 0.2 * Math.sin(e.t * 6), rx, y, rz, 3.4, 15); }
  }
}

/* ================= peluru ================= */
function shootAt(s, ox, oy, v, da, db, k) { const b = pool(EB); if (!b) return; const ds = G.s - s, dx = P.px + P.vx * 0.12 - ox, dy = P.py - oy, L = Math.hypot(ds, dx, dy) || 1; let ax = Math.atan2(dx, -ds) + da, ay = Math.asin(dy / L) + db; b.on = 1; b.s = s; b.ox = ox; b.oy = oy; b.vs = -Math.cos(ax) * Math.cos(ay) * v; b.vx = Math.sin(ax) * Math.cos(ay) * v; b.vy = Math.sin(ay) * v; b.t = 0; b.k = k; b.gz = 0; }
function fire(dt) {
  P.fire -= dt; let best = null, bc = 1.05, isB = 0; const fwd = 0.3;
  for (const e of EN) { if (!e.on || e.s - G.s < 6 || e.s - G.s > 175) continue; const d = e.s - G.s, c = Math.hypot(e.ox - P.px, e.oy - P.py) / (d * fwd + 7) + d * 0.0012; if (c < bc) { bc = c; best = e; } }
  if (BO.on && !BO.die && BO.st !== 'intro') { let hd = null; if (BO.hy > 0) { const d = BO.hs - G.s, c = Math.hypot(BO.hx - P.px, BO.hy - P.py) / (d * 0.34 + 9) * 0.8; if (c < bc) { bc = c; best = BO; isB = 1; } } if (!best) for (let i = 4; i < BO.sp.n - 8; i += 3) { const s = BO.sp.P[i * 3], y = BO.sp.P[i * 3 + 2]; if (y < 1 || s - G.s < 12) continue; const c = Math.hypot(BO.sp.P[i * 3 + 1] - P.px, y - P.py) / ((s - G.s) * fwd + 7); if (c < bc) { bc = c; best = BO; isB = 2 + i; } } }
  P.aim = best; P.aimB = isB; if (!best) return;
  let as, ax, ay; if (isB === 1) { as = BO.hs; ax = BO.hx; ay = BO.hy; } else if (isB) { const i = isB - 2; as = BO.sp.P[i * 3]; ax = BO.sp.P[i * 3 + 1]; ay = BO.sp.P[i * 3 + 2]; } else { as = best.s; ax = best.ox; ay = best.oy + (best.dy || 0); } P.as = as; P.ax = ax; P.ay = ay;
  if (P.fire > 0) return; P.fire = 0.17 / U.rate; const n = U.lanes; for (let i = 0; i < n; i++) { const b = pool(SH); if (!b) break; const k = i - (n - 1) / 2, x0 = P.px + k * (n > 2 ? 1.6 : 2.6), y0 = P.py + 0.15, d = as - G.s, V = 250, tt = d / (best.ty === 'ranjau' ? V + P.v : V); b.on = 1; b.s = G.s + 2.5; b.ox = x0; b.oy = y0; b.vs = V; b.vx = (ax - x0) / tt * 0.98; b.vy = (ay - y0) / tt * 0.98; b.t = 0; b.d = U.dmg; b.h = null; b.w = 0; } AU.sfx('shoot');
}
function homing(n, d) { for (let i = 0; i < n; i++) { const b = pool(SH); if (!b) return; const a = i / n * TAU; b.on = 1; b.s = G.s + 1; b.ox = P.px; b.oy = P.py; b.vs = 40; b.vx = Math.cos(a) * 46; b.vy = Math.sin(a) * 30 + 16; b.t = -i * 0.025; b.d = d; b.h = 1; b.w = 1; b.tg = null; } }
function target() { let c = null, n = 0; for (const e of EN) if (e.on && e.s > G.s + 4 && e.s < G.s + 220 && Math.random() * ++n < 1) c = e; if (BO.on && !BO.die && BO.st !== 'intro') { n += 3; if (Math.random() * n < 3) c = BO; } return c; }
function shotsUpdate(dt) {
  for (const b of SH) {
    if (!b.on) continue; b.t += dt; if (b.t < 0) { b.s = G.s + 1; b.ox = P.px; b.oy = P.py; continue; }
    if (b.h) { if (!b.tg || !b.tg.on) b.tg = target(); const g = b.tg; const V = 190; let ts = G.s + 240, tx = b.ox, ty = 20; if (g) { if (g === BO) { ts = BO.hs; tx = BO.hx; ty = Math.max(BO.hy, 2); } else { ts = g.s; tx = g.ox; ty = g.oy; } } const dx = tx - b.ox, dy = ty - b.oy, ds = ts - b.s, l = Math.hypot(dx, dy, ds) || 1, k = 1 - Math.exp(-dt * (2 + b.t * 14)); b.vs = lerp(b.vs, ds / l * V, k); b.vx = lerp(b.vx, dx / l * V, k); b.vy = lerp(b.vy, dy / l * V, k); if (Math.random() < 0.7) emit(PATH.x(b.s) + b.ox, b.oy, -b.s, 0, 0, 0, 0.35, 0.55, 0.1, 0, 0, 0.5, 1.7, 1.5, 3); }
    b.ps = b.s; const v = P.v * (b.h ? 1 : 1); b.s += (b.vs + v) * dt; b.ox += b.vx * dt; b.oy += b.vy * dt; if (b.t > (b.h ? 3.2 : 0.95) || b.s > G.s + 260 || b.oy < 0) { if (b.oy < 0) { emit(PATH.x(b.s) + b.ox, 0.2, -b.s, rnd(-1, 1), rnd(5, 9), 0, 0.5, 0.3, 1.2, 1, 12, 1, 1, 1, 2); } b.on = 0; continue; }
    let hit = false; for (const e of EN) { if (!e.on || b.s < e.s - e.r || b.ps > e.s + e.r) continue; if (Math.hypot(b.ox - e.ox, b.oy - e.oy - (e.dy || 0)) < e.r + 0.7) { hitEnemy(e, b.d); hit = true; break; } }
    if (!hit) for (const e of EN) if (e.on && e.ty === 'ular') { const sp = e.z.sp; for (let i = 2; i < sp.n; i += 2) if (Math.abs(sp.P[i * 3] - b.s) < 3 && Math.hypot(sp.P[i * 3 + 1] - b.ox, sp.P[i * 3 + 2] - b.oy) < 1.7) { hitEnemy(e, b.d * 0.6); hit = true; break; } if (hit) break; }
    if (!hit && BO.on && !BO.die) { if (b.s > BO.hs - 7 && b.ps < BO.hs + 6 && Math.hypot(b.ox - BO.hx, b.oy - BO.hy) < 5.6 && BO.hy > -1) { bossHit(b.d * 1.35); hit = true; score(3); } else for (let i = 2; i < BO.sp.n - 4; i++) { const r = BO.sp.J[i * 4 + 3]; if (Math.abs(BO.sp.P[i * 3] - b.s) < r + 2.5 && Math.hypot(BO.sp.P[i * 3 + 1] - b.ox, BO.sp.P[i * 3 + 2] - b.oy) < r + 0.5) { bossHit(b.d * 0.7); hit = true; break; } } }
    if (hit) { b.on = 0; const x = PATH.x(b.s) + b.ox, z = -b.s; for (let i = 0; i < 4; i++) emit(x, b.oy, z, rnd(-14, 14), rnd(-10, 14), rnd(4, 26) - P.v * 0.5, 0.32, 0.12, 0.02, 1, 14, 2.4, 1.7, 0.7, 0); AU.sfx('tick'); }
  }
  for (const b of EB) {
    if (!b.on) continue; b.t += dt; b.s += (b.vs + P.v) * dt; b.ox += b.vx * dt; b.oy += b.vy * dt; if (b.s < G.s - 14 || b.t > 7 || b.oy < 0.3) { b.on = 0; continue; }
    if (Math.abs(b.s - G.s) < 1.7) { const d = Math.hypot(b.ox - P.px, b.oy - P.py); if (d < 1.35) { if (P.dash > 0) { if (!b.gz) { b.gz = 1; graze(b, 1); } } else if (P.inv <= 0) { b.on = 0; hurt(); } } else if (d < 3.4 && !b.gz) { b.gz = 1; graze(b, 0); } }
  }
}
function graze(b, dash) { energy(dash ? 6 : 3); score(dash ? 40 : 20); G.near++; if (dash) { UI.pop('Elak sempurna! +' + fmt(40 * G.mult), 'cy'); addChain(1); } for (let i = 0; i < 5; i++) emit(PATH.x(b.s) + (b.ox + P.px) / 2, (b.oy + P.py) / 2, -b.s, rnd(-9, 9), rnd(-6, 9), rnd(-10, 6), 0.35, 0.1, 0.02, 1, 6, 0.6, 2, 2, 0); AU.sfx('graze'); }
function shotsDraw() {
  for (const b of SH) { if (!b.on || b.t < 0) continue; const x = PATH.x(b.s) + b.ox, z = -b.s; if (b.h) { addGlow(x, b.oy, z, 1.7, 0.4, 1.5, 1.3, 0); addGlow(x, b.oy, z, 0.8, 1.4, 1.8, 1.4, 3); continue; } const L = 0.040, s1 = b.s - (b.vs + P.v) * L; addBolt(PATH.x(s1) + b.ox - b.vx * L, b.oy - b.vy * L, -s1, x, b.oy, z, 0.40, 2.6, 1.45, 0.35, 1, 0); }
  for (const b of EB) { if (!b.on) continue; const x = PATH.x(b.s) + b.ox, z = -b.s, r = b.k ? 1.75 : 1.6; addGlow(x, b.oy, z, r * (1 + 0.08 * Math.sin(b.t * 30)), 2.3, 0.22, 0.42, 1); addGlow(x, b.oy, z, r * 2.3, 0.42, 0.03, 0.08, 0); if (b.oy < 14) addSplat(x, z, 3.5, 1, 0, 0.35); }
  if (P.aim && P.aim.on && G.state === 'play') { const x = PATH.x(P.as) + P.ax, z = -P.as; addGlow(x, P.ay, z, P.aimB === 1 ? 7 : 4.2, 1.5, 1.3, 0.8, 5); }
}

/* ================= efek ================= */
function boom(x, y, z, k, warm) {
  const q = R.q.ph, vz = -P.v * 0.55; for (let i = 0; i < 9 * q; i++) emit(x + rnd(-1, 1) * k, y + rnd(-1, 1) * k, z + rnd(-1, 1) * k, rnd(-5, 5) * k, rnd(-3, 7) * k, rnd(-5, 5) * k + vz, rnd(0.5, 0.95), 0.9 * k, 3.0 * k, 2.2, -1.5, warm ? 2.6 : 2.2, warm ? 0.9 : 1.0, warm ? 0.22 : 0.45, 4);
  for (let i = 0; i < 16 * q; i++) { const a = Math.random() * TAU, u = rnd(-1, 1), s = Math.sqrt(1 - u * u), v = rnd(14, 34) * k; emit(x, y, z, Math.cos(a) * s * v, u * v + 5, Math.sin(a) * s * v + vz, rnd(0.4, 0.9), 0.14 * k, 0.03, 1.6, 16, 3.2, 1.6, 0.5, 0); }
  for (let i = 0; i < 4 * q; i++) emit(x + rnd(-2, 2), y + rnd(-1, 2), z, rnd(-3, 3), rnd(2, 5), vz * 0.6, rnd(1.0, 1.7), 1.4 * k, 4.6 * k, 1.4, -1, 0.20, 0.18, 0.17, 1);
  ring(x, y, z, 9 * k, 1.6, 0.9, 0.4, 0.42); flashAt(x, y, z, 11 * k, 3, 1.7, 0.7);
}
const RG = mk(24, () => ({ t: 1, d: 1 })); let rgi = 0;
function ring(x, y, z, r, cr, cg, cb, d) { const o = RG[rgi = (rgi + 1) % 24]; o.x = x; o.y = y; o.z = z; o.r = r; o.c0 = cr; o.c1 = cg; o.c2 = cb; o.t = 0; o.d = d; o.k = 2; }
function flashAt(x, y, z, r, cr, cg, cb) { const o = RG[rgi = (rgi + 1) % 24]; o.x = x; o.y = y; o.z = z; o.r = r; o.c0 = cr; o.c1 = cg; o.c2 = cb; o.t = 0; o.d = 0.16; o.k = 0; }
function splash(s, ox, k) { const x = PATH.x(s) + ox, z = -s, q = R.q.ph; for (let i = 0; i < 46 * q; i++) { const a = Math.random() * TAU, v = rnd(3, 15) * k * 0.6; emit(x + Math.cos(a) * 1.7 * k, 0.3, z + Math.sin(a) * 1.7 * k, Math.cos(a) * v, rnd(8, 23) * Math.sqrt(k), Math.sin(a) * v - 8, rnd(0.8, 1.5), 0.30 * k * 0.6, 1.25 * k * 0.6, 0.7, 19, 1, 1, 1, 2); } for (let i = 0; i < 5 * q; i++) emit(x + rnd(-2, 2) * k, rnd(0, 3), z, rnd(-4, 4), rnd(2, 6), -8, rnd(0.8, 1.3), 1.0 * k, 2.6 * k, 0.8, 0, 0.8, 0.9, 0.95, 1); G.wk = G.wk || []; RP[rpi = (rpi + 1) % 8] = { x, z, t: 0, k }; }
const RP = mk(8, () => ({ t: 9, k: 1, x: 0, z: 0 })); let rpi = 0;
function slow(t, k) { G.slowT = t; G.slowK = k; }
function energy(v) { if (P.storm > 0) return; const f = P.en >= 100; P.en = Math.min(100, P.en + v * U.en); if (!f && P.en >= 100) { AU.sfx('ready'); UI.ready(true); hint('badai'); } }
function score(v) { G.score += Math.round(v * G.mult); }
function addChain(n) { G.chain += n; G.chT = 5; const m = 1 + Math.min(9, Math.floor(Math.sqrt(G.chain) * 0.95)); if (m > G.mult) { G.mult = m; UI.mult(m); if (m > G.maxMult) G.maxMult = m; } }
function hurt() {
  if (P.inv > 0 || P.dash > 0 || P.die > 0 || G.state !== 'play' || P.storm > 0) return; P.inv = 1.7; G.shake = 1; R.fx.ca = 0.008; const x = P.x, y = P.py, z = P.z; for (let i = 0; i < 18; i++) emit(x, y, z, rnd(-16, 16), rnd(-8, 16), rnd(-20, 8) - P.v * 0.6, 0.6, 0.16, 0.03, 1.4, 12, 3, 1.2, 0.3, 0);
  if (P.sh > 0) { P.sh--; U.shT = 18; AU.sfx('shield'); UI.pop('Perisai menahan', 'cy'); ring(x, y, z, 9, 0.5, 1.8, 1.7, 0.4); return; }
  P.hp--; G.chain = 0; G.mult = 1; G.gateRow = 0; UI.mult(1); UI.hp(P.hp, P.max); AU.sfx('hurt'); G.stop = 0.07; flash(1, 0.10, 0.04, 0.42); if (navigator.vibrate && G.set.vib) try { navigator.vibrate(60); } catch (e) { /* tidak didukung */ } if (P.hp <= 0) die();
}
function flash(r, g, b, a) { const f = R.fx.flash; f[0] = r; f[1] = g; f[2] = b; f[3] = a; }
function die() { P.die = 0.001; slow(1.6, 0.3); G.cine = 0; BO.beam = 0; AU.sfx('fall'); AU.mood(0); UI.show('hud', false); }
function dash(dir) { if (P.dcd > 0 || P.die || G.state !== 'play') return; P.dash = 0.52; P.dd = dir || (P.vx >= 0 ? 1 : -1); P.dcd = 1.7 * U.dash; P.tx = clamp(P.px + P.dd * 12, -HALF, HALF); P.vx += P.dd * 24; P.boost = Math.max(P.boost, 0.5); AU.sfx('dash'); UI.dash(P.dcd); if (U.dashD) ring(P.x, P.py, P.z, 7, 0.4, 1.5, 1.4, 0.35); }
function storm() {
  if (P.en < 100 || P.die || G.state !== 'play') return; P.en = 0; P.storm = 1.5; UI.ready(false); slow(0.5, 0.35); flash(0.5, 1, 0.9, 0.34); G.shake = 0.7; AU.sfx('storm'); ring(P.x, P.py, P.z, 60, 0.6, 1.9, 1.7, 0.9); ring(P.x, P.py, P.z, 34, 1.9, 1.3, 0.5, 0.6); let c = 0; for (const b of EB) if (b.on) { b.on = 0; c++; if (c < 40) W.gem(b.s + 8, clamp(b.ox, -24, 24), clamp(b.oy, 3, 38)); } for (const e of EN) if (e.on && e.ty === 'ranjau') e.fuse = rnd(0.05, 0.4); homing(26, 3.2 * U.dmg); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; emit(P.x, P.py, P.z, Math.cos(a) * 38, Math.sin(a) * 38, -P.v, 0.9, 0.5, 0.08, 1.3, 0, 0.7, 2.4, 2.1, 0); }
}

/* ================= alur permainan ================= */
const TPAT = ['gerbang', 'open', 'lengkung', 'open', 'open'];
let bag = [], lastPat = '';
function pats(s) {
  if (G.mode === 'title') return TPAT[Math.floor(s / CH) % TPAT.length]; const d = s - G.stS; if (s > G.bossS - 170 || d < 150) return 'open';
  if (!bag.length) { const l = G.stage; bag = ['gerbang', 'pilar', 'kembar', 'lengkung', 'open', 'zigzag', 'gerbang2']; if (l > 0) bag.push('ngarai', 'zigzag'); if (l > 1) bag.push('ngarai', 'kembar', 'gerbang2'); for (let i = bag.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0, t = bag[i]; bag[i] = bag[j]; bag[j] = t; } if (l === 0 && G.fresh) { bag = ['zigzag', 'lengkung', 'open', 'kembar', 'gerbang2', 'pilar', 'gerbang']; G.fresh = false; } }
  return bag.pop();
}
function plan() { /* gelombang musuh satu babak */
  const L = 2150 + G.stage * 150, l = G.stage, a = G.ev = []; G.evi = 0; G.bossS = G.stS + L; const w = (d, f) => a.push([G.stS + d, f]);
  w(430, () => squad(3, 'v')); w(820, () => l ? squad(4 + (l > 2), 'ring') : squad(3, 'line')); w(1130, () => serpent()); w(1480, () => squad(4 + Math.min(l, 2), l & 1 ? 'v' : 'ring')); if (l > 0) w(1700, () => serpent()); w(L - 420, () => squad(5, 'v')); if (l > 1) w(L - 250, () => squad(4, 'ring')); w(L, bossStart);
  for (let i = 0; i < 2 + Math.min(l, 3); i++) a.push([G.stS + 620 + i * 460 - 220, () => mines(G.s + 230, 6 + Math.min(l * 2, 8))]); a.sort((x, y) => x[0] - y[0]);
}
function clearAll() { for (const a of [SH, EB, EN]) for (const o of a) o.on = 0; for (const z of snakes) z.on = 0; BO.on = 0; BO.die = 0; BO.beam = 0; UI.show('boss', false); }
function toTitle() { G.state = 'title'; G.mode = 'title'; G.stage = 0; clearAll(); P.die = 0; P.px = P.tx = 0; P.py = P.ty = 12; P.vx = P.vy = 0; P.inv = 0; P.v = 42; G.slowT = 0; W.reset(G.s, (Math.random() * 1e9) | 0); R.ngCol.set(NAGA[0].c); if (R.to !== 0) setLook(0); AU.mood(0); UI.screen('title'); }
function startRun(from) {
  U = freshU(); clearAll(); const c = from && from.stage ? from : null; G.stage = c ? c.stage : 0; G.score = G.disp = c ? c.score : 0; G.mult = 1; G.chain = 0; G.gates = G.kills = G.bosses = G.near = G.gateRow = 0; G.maxMult = 1; G.run0 = G.s; G.stS = G.s; G.mode = 'run'; G.after = 0; G.fresh = true; bag = []; P.max = 5; P.hp = 5; P.en = c ? 60 : 0; P.sh = 0; P.dcd = P.dash = P.storm = P.die = 0; P.inv = 2; P.vx = P.vy = 0; P.homT = 3;
  if (c) for (const id of c.got || []) { const b = BERKAH.find(x => x.id === id); if (b) { b.f(U, P); U.got[id] = (U.got[id] || 0) + 1; } }
  if (R.to !== G.stage % 4) gotoLook(G.stage % 4, 5); plan(); /* susun ulang jalur di luar jarak pandang dekat */
  for (let i = 0; i < W.st.length; i++) { const o = W.st[i]; if (o.near && o.s > G.s + 60) { if (o.kind === 'tower') { o.s = -1e9; } } } W.inject(G.s + 480, s => s - G.stS > 700 ? pats(s) : 'pilar', G.stage);
  G.state = 'play'; G.camK = 1; UI.screen('play'); UI.show('hud', true); UI.hp(P.hp, P.max); UI.mult(1); UI.ready(P.en >= 100); UI.stage(G.stage + 1); AU.mood(1); G.hints = G.first ? ['geser', 'gerbang', 'elak'] : []; G.hT = 1.4; IN.dash = IN.storm = false;
}
function nextStage() { G.stage++; G.stS = G.s + 60; G.mode = 'run'; bag = []; plan(); gotoLook(G.stage % 4, 9); W.inject(G.s + 520, pats, G.stage); P.hp = Math.min(P.max, P.hp + 1); UI.hp(P.hp, P.max); UI.stage(G.stage + 1); G.state = 'play'; UI.screen('play'); UI.banner('Babak ' + (G.stage + 1), ['Fajar', 'Siang', 'Senja', 'Malam purnama'][G.stage % 4]); saveRun(); }
function offer() { const L = BERKAH.filter(b => (U.got[b.id] || 0) < b.max); for (let i = L.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0, t = L[i]; L[i] = L[j]; L[j] = t; } G.pick = L.slice(0, 3); G.state = 'pick'; UI.pick(G.pick, U.got); AU.sfx('ready'); }
function choose(i) { const b = G.pick && G.pick[i]; if (!b) return; b.f(U, P); U.got[b.id] = (U.got[b.id] || 0) + 1; if (U.shield) P.sh = U.shield; G.pick = null; AU.sfx('gate'); nextStage(); }
function gameOver() { G.state = 'over'; clearAll(); const nb = G.score > G.best; if (nb) { G.best = Math.round(G.score); } G.first = false; saveAll(); UI.over({ score: G.score, best: G.best, nb, dist: Math.round(G.s - G.run0), gates: G.gates, kills: G.kills, bosses: G.bosses, mult: G.maxMult, stage: G.stage + 1 }); clearRun(); }
const HINT = { geser: ['Geser jari di mana saja untuk terbang. Tembakan otomatis.', 'Gerakkan mouse atau tombol panah untuk terbang. Tembakan otomatis.'], gerbang: ['Tembus gerbang untuk bonus dan dorongan laju.', 'Tembus gerbang untuk bonus dan dorongan laju.'], elak: ['Ketuk dua kali atau tekan Elak: berguling kebal peluru.', 'Tekan Spasi atau klik kiri: berguling kebal peluru.'], badai: ['Energi penuh! Tekan Badai Sayap.', 'Energi penuh! Tekan E atau klik kanan: Badai Sayap.'] };
const seen = {}; function hint(k) { if (seen[k] || !G.first) return; seen[k] = 1; UI.hint(HINT[k][UI.touch ? 0 : 1]); }

function passChecks(dt) {
  const s = G.s; for (let i = 0; i < W.st.length; i++) {
    const o = W.st[i]; if (!o.near || o.done && s > o.s + 20 || o.s - s > 45 || s - o.s > 45 || o.rise < 1) continue; let d = W.dist(o, P.x, P.py, P.z); let nx = W.nx, ny = W.ny; if (o.kind === 'gate' && !o.done) { for (let j = 0; j < W.st.length; j++) { const q = W.st[j]; if (q.kind === 'gate' && q !== o && q.s === o.s) { const e = W.dist(q, P.x, P.py, P.z); if (e < d) { d = e; nx = W.nx; ny = W.ny; } } } }
    if (d < o.min) { o.min = d; o.sx = o.x > P.x ? 1 : -1; }
    if (d < 1.15 && G.state === 'play') { if (P.inv <= 0 && P.dash <= 0) { hurt(); for (let k = 0; k < 8; k++) emit(P.x, P.py, P.z, rnd(-6, 6), rnd(-3, 6), -P.v * 0.4, 1, 0.8, 2.8, 1.5, 2, 0.5, 0.47, 0.42, 1); } const f = (1.15 - d) * 9; P.vx += nx * f * 8; P.px += nx * f * dt * 6; P.tx = clamp(P.px + nx * 5, -HALF, HALF); if (ny) { P.vy += ny * f * 6; P.ty = clamp(P.py + ny * 5, YMIN, YMAX); } }
    if (!o.done && s > o.s) {
      o.done = true; if (G.state !== 'play') { if (o.kind === 'gate') { o.on = 0; ring(o.cx, 14, o.z, 14, 0.4, 1.4, 1.3, 0.7); } continue; }
      if (o.kind === 'gate') { const lx = P.px - o.cox; if (Math.abs(lx) < o.gap && P.py < GATE_H + 2) { o.on = 0; G.gates++; G.gateRow++; const v = 200 * G.gateRow; addChain(2); score(v); energy(9); P.boost = 1; UI.pop((G.gateRow > 1 ? 'Gerbang beruntun ×' + G.gateRow : 'Gerbang') + '  +' + fmt(v * G.mult), 'go'); AU.sfx('gate', 1, Math.min(G.gateRow, 6)); flash(0.5, 1, 0.92, 0.11); ring(P.x, P.py, P.z - 10, 16, 0.5, 1.8, 1.6, 0.6); ring(P.x, P.py, P.z - 26, 22, 1.8, 1.2, 0.4, 0.7); for (let k = 0; k < 26; k++) { const a = Math.random() * TAU; emit(o.cx + Math.cos(a) * o.gap * 0.9, 12 + Math.sin(a) * 9, o.z, Math.cos(a) * 9, Math.sin(a) * 9, -P.v * 0.8, 0.9, 0.35, 0.05, 1, 2, 0.6, 2, 1.8, 3); } if (G.gateRow % 3 === 0 && P.hp < P.max) { P.hp++; UI.hp(P.hp, P.max); UI.pop('Nyawa pulih', 'cy'); } } else { G.gateRow = 0; o.on = 0; } }
      else if (o.kind === 'arch') { const lx = (P.px - o.ox) / o.sc; if (Math.abs(lx) < 20 && P.py < 32 * o.sc) { score(250); addChain(1); energy(6); P.boost = Math.max(P.boost, 0.7); UI.pop('Lengkung batu  +' + fmt(250 * G.mult), 'go'); AU.sfx('gate', 0.7, 1); } }
      else if (o.min < 4.2 && o.min > 0) { G.near++; score(80); addChain(1); energy(5); UI.pop('Tipis!  +' + fmt(80 * G.mult), ''); AU.sfx('near', 1, o.sx); }
    }
  }
}
function update(dt0) {
  G.t += dt0; if (G.stop > 0) { G.stop -= dt0; dt0 *= 0.05; } if (G.slowT > 0) { G.slowT -= dt0; G.ts = damp(G.ts, G.slowK, 14, dt0); } else G.ts = damp(G.ts, G.state === 'pick' ? 0.32 : 1, 5, dt0); const dt = dt0 * G.ts; R.time += dt; const play = G.state === 'play', st = G.state;
  /* laju */
  P.boost = Math.max(0, P.boost - dt * 0.62); const base = st === 'title' || st === 'over' ? 42 : 62 + Math.min(G.stage, 8) * 3.6 + (G.mode === 'boss' ? -4 : 0); P.v = damp(P.v, base + P.boost * 34 + (P.dash > 0 ? 12 : 0), 2.4, dt); G.s += P.v * dt;
  /* kendali */
  if (play && !P.die) {
    const kx = IN.kx, ky = IN.ky; if (kx || ky) { IN.mouse = false; P.tx = clamp(P.tx + kx * 52 * dt, P.px - 13, P.px + 13); P.ty = clamp(P.ty + ky * 42 * dt, P.py - 11, P.py + 11); } else if (IN.mouse) { P.tx = IN.mx * HALF; P.ty = lerp(YMIN, YMAX - 4, IN.my); } else if (!UI.touch && !IN.drag) { P.tx = damp(P.tx, P.px + P.vx * 0.05, 4, dt); P.ty = damp(P.ty, P.py + P.vy * 0.05, 4, dt); }
    if (IN.dx || IN.dy) { P.tx = clamp(P.tx + IN.dx, P.px - 18, P.px + 18); P.ty = clamp(P.ty + IN.dy, P.py - 16, P.py + 16); IN.dx = IN.dy = 0; }
    if (IN.dash) { IN.dash = false; dash(IN.kx || Math.sign(P.tx - P.px) || 0); } if (IN.storm) { IN.storm = false; storm(); }
  } else if (st === 'title' || st === 'pick' || st === 'over') { P.tx = Math.sin(G.t * 0.5) * (st === 'title' ? 2 : 8); P.ty = 12 + Math.sin(G.t * 0.37) * 2; if (st === 'title') { P.px = clamp(P.px, -7, 7); } }
  P.tx = clamp(P.tx, -HALF, HALF); P.ty = clamp(P.ty, YMIN, YMAX);
  if (P.die) { P.die += dt; P.vy -= 26 * dt; P.py += P.vy * dt; P.px += P.vx * dt * 0.4; P.roll += dt * 7; if (P.py < 0.5 && !P.sunk) { P.sunk = 1; splash(G.s, P.px, 2.6); AU.sfx('splash'); G.shake = 0.9; } if (P.die > 1.5) { P.sunk = 0; P.die = 0; gameOver(); P.py = 12; P.px = 0; P.vy = 0; P.roll = 0; P.hidden = 1; } }
  else { P.vx += ((P.tx - P.px) * 78 - P.vx * 16.5) * dt; P.vy += ((P.ty - P.py) * 78 - P.vy * 16.5) * dt; P.px += P.vx * dt; P.py += P.vy * dt; if (Math.abs(P.px) > HALF + 1) { P.px = clamp(P.px, -HALF - 1, HALF + 1); P.vx *= 0.5; } P.py = clamp(P.py, YMIN - 0.4, YMAX + 1); P.roll = damp(P.roll % TAU, 0, 6, dt); }
  P.bank = damp(P.bank, clamp(-P.vx * 0.030, -1.15, 1.15), 9, dt); P.pit = damp(P.pit, clamp(P.vy * 0.020, -0.6, 0.6), 9, dt); P.x = PATH.x(G.s) + P.px; P.z = -G.s; P.inv = Math.max(0, P.inv - dt); P.dash = Math.max(0, P.dash - dt); P.dcd = Math.max(0, P.dcd - dt); P.storm = Math.max(0, P.storm - dt);
  /* dunia */
  while (W.next < G.s + AHEAD) { W.chunk(W.next, pats(W.next), G.mode === 'title' ? -1 : G.stage); W.next += CH; } W.update(G.s, dt); passChecks(dt);
  /* permata */
  const M = U ? U.mag : 5; for (let i = W.gems.length - 1; i >= 0; i--) { const g = W.gems[i], ds = g.s - G.s; if (ds > 60 || ds < -8) continue; const dx = P.px - g.ox, dy = P.py - g.oy, d = Math.hypot(dx, dy, ds * 0.5); if (d < M || g.pull) { g.pull = Math.min(1, g.pull + dt * 5); const k = 1 - Math.exp(-dt * (4 + 16 * g.pull)); g.ox += dx * k; g.oy += dy * k; g.s += (G.s + 0.5 - g.s) * k * 0.8; } if (Math.abs(ds) < 3 && Math.hypot(dx, dy) < 2.6) { W.gfree.push(g); W.gems[i] = W.gems[W.gems.length - 1]; W.gems.pop(); if (st === 'play') { G.gemRow = G.gemT > 0 ? Math.min(G.gemRow + 1, 14) : 0; G.gemT = 0.7; score(10); energy(2.1); AU.sfx('gem', 1, G.gemRow); } for (let k = 0; k < 3; k++) emit(P.x + rnd(-1, 1), P.py, P.z, rnd(-7, 7), rnd(-2, 8), -P.v * 0.7, 0.4, 0.3, 0.02, 1, 4, 2, 1.4, 0.4, 3); } } G.gemT -= dt;
  if (play && !P.die) {
    G.score += P.v * dt * 0.4 * G.mult; if (G.chT > 0) { G.chT -= dt; if (G.chT <= 0) { G.chain = 0; if (G.mult > 1) { G.mult = 1; UI.mult(1); } } } while (G.evi < G.ev.length && G.s >= G.ev[G.evi][0]) G.ev[G.evi++][1](); fire(dt);
    if (U.hom) { P.homT -= dt; if (P.homT <= 0 && target()) { P.homT = 4.2; homing(2 + U.hom * 2, 2.2 * U.dmg); AU.sfx('dash', 0.4); } } if (U.shield && P.sh < U.shield) { U.shT -= dt; if (U.shT <= 0) { P.sh++; U.shT = 18; AU.sfx('ready', 0.6); } }
    if (P.py < 5.2) { P.low += dt; if (P.low > 0.35) { score(26 * dt); energy(5 * dt); } } else P.low = 0; if (G.hints && G.hints.length) { G.hT -= dt0; if (G.hT <= 0) { hint(G.hints.shift()); G.hT = 6; } }
    if (G.after > 0) { G.after -= dt; if (G.after <= 0) offer(); }
  }
  for (const e of EN) if (e.on && e.fuse > 0) { e.fuse -= dt; if (e.fuse <= 0) { e.fuse = 0; killEnemy(e); } }
  if (st === 'play') { enemyUpdate(dt); bossUpdate(dt); } shotsUpdate(dt); for (const r of RG) if (r.t < r.d) r.t += dt; for (const r of RP) if (r.t < 3) r.t += dt; G.shake = Math.max(0, G.shake - dt0 * 1.7); if (G.cine > 0) G.cine -= dt0;
  const F = R.fx; F.ca = damp(F.ca, P.boost * 0.0008, 5, dt0); F.blur = damp(F.blur, clamp(P.boost * 0.05 + (P.dash > 0 ? 0.05 : 0) + (P.storm > 0.9 ? 0.05 : 0), 0, 0.09) * (G.set && G.set.calm ? 0 : 1), 6, dt0); F.flash[3] = damp(F.flash[3], 0, 6.5, dt0); F.sat = damp(F.sat, P.die ? 0.35 : 1, 4, dt0);
}

/* ================= kamera ================= */
/* di layar judul, orbit menyempit saat melewati gerbang atau lengkungan supaya kamera tidak menembus batu */
function squeeze() { let k = 0; for (const o of W.st) if (o.near) k = Math.max(k, smooth(70, 26, Math.abs(o.s - G.s + 6))); return k; }
/* dorong kamera keluar dari batu */
function camPush() { for (const o of W.st) { if (!o.near || o.kind === 'arch' || Math.abs(o.z - C.z) > 40) continue; const d = W.dist(o, C.x, C.y, C.z); if (d < 1.8) C.x += W.nx * (1.8 - d); } }
const C = { x: 0, y: 16, z: 14, tx: 0, ty: 12, tz: -40, fov: 1.05, roll: 0, k: 0 }; let camS = 1;
function camera(dt) {
  const as = R.W / R.H, por = smooth(1.15, 0.6, as), s = G.s, title = G.state === 'title' || G.state === 'load', D = lerp(13.2, 17.0, por) + P.boost * 1.6, H = lerp(5.1, 6.8, por); G.camK = damp(G.camK || 0, 0, 1.5, dt); camS = damp(camS, title ? 1 : 0, title ? 2.2 : 1.7, dt);
  const cb = s - D, px = PATH.x(cb) + P.px * lerp(0.86, 0.95, por), py = Math.max(P.py * 0.90 + H, 3.2), pz = -cb, la = s + 46; let tx = PATH.x(la) + P.px * 0.95, ty = P.py * 0.88 + lerp(1.2, 1.6, por), tz = -la;
  /* saat boss: pandangan sedikit condong ke naga */
  if (BO.on) { const w = (G.cine > 0 ? 0.55 : 0.16) * (P.die ? 0 : 1), bx = PATH.x(BO.hs) + BO.hx, k = C.bk = damp(C.bk || 0, w, 2.5, dt); tx = lerp(tx, lerp(px, bx, 46 / Math.max(BO.hs - cb, 50)), k); ty = lerp(ty, clamp(BO.hy, 4, 26) * 0.6 + ty * 0.4, k); } else C.bk = 0;
  /* layar judul: orbit pelan di sekeliling Garuda */
  if (camS > 0.002) { G.orbit += dt * 0.11; const a = Math.sin(G.orbit) * 0.85 * (1 - 0.86 * squeeze()) + PATH.yaw(s), e = 0.16 + 0.10 * Math.sin(G.orbit * 0.7 + 1), q = lerp(14.5, 27, por), w = smooth(0, 1, camS), of = lerp(4.6, 0, por), ox = P.x + Math.sin(a) * q * Math.cos(e), oy = Math.max(P.py + Math.sin(e) * q + 0.4, 2), oz = P.z + Math.cos(a) * q * Math.cos(e), ca = Math.cos(a), sa = Math.sin(a); C.x = lerp(px, ox, w); C.y = lerp(py, oy, w); C.z = lerp(pz, oz, w); const fx = P.x - ca * of - sa * 3, fy = P.py + lerp(0.9, -2.4, por), fz = P.z + sa * of - ca * 3; tx = lerp(tx, fx, w); ty = lerp(ty, fy, w); tz = lerp(tz, fz, w); } else { C.x = px; C.y = py; C.z = pz; camPush(); }
  const calm = G.set && G.set.calm, sh = calm ? 0 : G.shake * G.shake * 0.55, t = G.t * 31; C.x += Math.sin(t * 1.1) * sh; C.y += Math.sin(t * 1.37 + 2) * sh; const fv = lerp(60, 77, por) + (P.boost * 9 + (P.dash > 0 ? 4 : 0)) * (calm ? 0.3 : 1); C.fov = damp(C.fov, fv * Math.PI / 180, 6, dt); C.roll = damp(C.roll, (calm ? 0 : P.bank * 0.13 + PATH.dx(s) * -0.22) * (1 - camS), 5, dt); R.focus = R.focus || [0, 0, 0]; R.focus[0] = P.x; R.focus[1] = P.py; R.focus[2] = P.z; setCamera(C.x, C.y, C.z, tx, ty, tz, C.roll + Math.sin(t * 0.9) * sh * 0.05, C.fov);
}

/* ================= gambar ================= */
function drawBird(dt) {
  if (P.hidden) { if (G.state === 'over') return; P.hidden = 0; } const x = P.x - R.org[0], z = P.z - R.org[2]; const eff = clamp(P.vy * 0.05 + 0.18 + P.boost * 0.5 + (P.v < 50 ? 0.12 : 0), 0.05, 1); P.eff = damp(P.eff, eff, 4, dt); P.ph += dt * lerp(4.5, 13, P.eff); const A = lerp(0.05, 0.50, P.eff), fold = P.dash > 0 ? 0.75 : clamp(P.boost * 0.42 - P.vy * 0.012, 0, 0.55), f = R.uWingV; f[0] = 0.10 + Math.sin(P.ph) * A - (P.dash > 0 ? 0.15 : 0); f[1] = 0.13 - Math.cos(P.ph) * A * 0.75; f[2] = damp(f[2], fold, 9, dt); f[3] = 0; const g = R.uTailV; g[0] = damp(g[0], clamp(-P.vy * 0.016, -0.45, 0.45), 8, dt); g[1] = P.bank * 0.35;
  let roll = P.bank + P.roll; if (P.dash > 0) { const t = 1 - P.dash / 0.52; roll -= P.dd * TAU * (t * t * (3 - 2 * t)); } const yaw = PATH.yaw(G.s) - clamp(P.vx * 0.012, -0.35, 0.35), pit = P.pit + (P.die ? -0.7 : 0); setTM(x, P.py, z, yaw, pit, roll, 1);
  const blink = P.inv > 0 && G.state === 'play' && P.storm <= 0 ? (Math.sin(R.time * 30) > 0 ? 0.10 : 0) : 0; addItem(R.meshes.garuda, 0.1, blink, 0.25 * Math.sin(R.time * 3) + P.boost * 1.2 + (P.storm > 0 ? 3 : 0) + (P.en >= 100 ? 0.8 : 0), 0, x, P.py, z, 7, 15);
  /* ujung sayap untuk jejak udara */
  const q = 6.1 * (1 - f[2] * 0.35), th = f[0] + f[1]; for (let k = 0; k < 2; k++) { const s = k ? 1 : -1, lx = s * q * Math.cos(th), ly = 0.2 + q * Math.sin(th), lz = 1.0 + f[2] * 3; pushTrail(TL[k], x + TM[0] * lx + TM[1] * ly + TM[2] * lz + R.org[0], P.py + TM[4] * lx + TM[5] * ly + TM[6] * lz, z + TM[8] * lx + TM[9] * ly + TM[10] * lz + R.org[2]); } tlN = Math.min(tlN + 1, TRN);
  const a = clamp(Math.abs(P.vx) * 0.012 + P.boost * 0.6 + (P.dash > 0 ? 0.5 : 0) + 0.10, 0, 0.9), nt = R.look.night > 0.5; for (const h of TL) addTrail(h, tlN, 0.15 + P.boost * 0.10, nt ? 0.25 : 0.75, nt ? 0.7 : 0.95, nt ? 0.75 : 1.0, a * 0.55); addGlow(P.x, P.py + 0.4, P.z, 1.5 + P.boost, 0.10, 0.42, 0.40, 0); if (P.sh > 0) addGlow(P.x, P.py + 0.1, P.z, 5.4, 0.25, 0.85, 0.85, 4); if (P.storm > 0) addGlow(P.x, P.py, P.z, 9 * P.storm, 0.2, 0.75, 0.65, 0);
  /* terbang rendah menyibak air */
  const lo = smooth(8.5, 2.6, P.py) * (P.die ? 0 : 1), wk = G.wake; if (!G.wkS || G.s - G.wkS > 5.5) { G.wkS = G.s; wk.unshift(wk.length > 26 ? wk.pop() : {}); wk[0].x = P.x; wk[0].z = P.z; wk[0].a = lo; } for (let i = 0; i < wk.length; i++) { const o = wk[i]; if (o.a > 0.02) addSplat(o.x, o.z, 2.2 + i * 0.42, 1, 0, o.a * 1.1 * (1 - i / 27)); }
  if (lo > 0.15) for (let i = 0; i < 2; i++) if (Math.random() < lo * R.q.ph) { const s = i ? 1 : -1; emit(P.x + s * rnd(0.6, 2.6), 0.2, P.z + rnd(0, 3), s * rnd(2, 7), rnd(4, 9) * lo, -P.v * rnd(0.25, 0.5), rnd(0.5, 0.9), 0.35, 1.5, 0.8, 13, 1, 1, 1, 2); }
  if (P.boost > 0.3 && Math.random() < 0.5) emit(P.x + rnd(-16, 16), P.py + rnd(-9, 9), P.z - 60, 0, 0, 10, 0.7, 0.045, 0.045, 0, 0, 0.7, 0.8, 0.85, 0);
}
function draw(dt) {
  beginFrame(); camera(dt); W.draw(G.s, G.state === 'title'); drawBird(dt); enemyDraw(); bossDraw(); shotsDraw(); for (const r of RG) if (r.t < r.d) { const k = r.t / r.d; if (r.k === 2) addGlow(r.x, r.y, r.z, r.r * (0.25 + 0.75 * Math.sqrt(k)), r.c0, r.c1, r.c2, 2, 0, k); else addGlow(r.x, r.y, r.z, r.r * (1 - k * 0.4), r.c0 * (1 - k), r.c1 * (1 - k), r.c2 * (1 - k), 0); } for (const r of RP) if (r.t < 3) { addSplat(r.x, r.z, (6 + r.t * 13) * r.k * 0.6, 2, 0.78, 1.3 * (1 - r.t / 3)); addSplat(r.x, r.z, (5 + r.t * 4) * r.k * 0.7, 1, 0, 1.6 * (1 - r.t / 3)); }
  render(dt);
}

/* pemanasan: semua jenis benda digambar sekali di balik layar muat, supaya driver tidak tersendat saat pertama kali muncul di permainan */
function warm() {
  beginFrame(); camera(0.016); W.draw(G.s, true); drawBird(0.016); const x = P.x, z = P.z - 34, rx = x - R.org[0], rz = z - R.org[2]; BO.sp.init(G.s + 60, 0, 6, 1); BO.t = 0; BO.rear = 0; BO.sx = 0; bossPose(); addNaga(BO.sp.J, BO.sp.U, BO.sp.n, 0, true, 0); addNaga(BO.sp.J, BO.sp.U, BO.sp.n, 0, false, 0);
  for (const m of R.list) if (m.grp !== 'bird') for (const d of [0, 200, 420]) { setTM(rx, 8, rz - d, 0, 0, 0, 0.3); addItem(m, 0, 0, 0, 0, rx, 8, rz - d, 40, 15); } for (let k = 0; k < 6; k++) addGlow(x + k, 10, z, 1, 1, 1, 1, k); for (let k = 0; k < 5; k++) { addBolt(x + k, 2, z, x + k, 12, z, 1, 1, 1, 1, 1, k); emit(x + k, 9, z, 0, 0, 0, 0.05, 1, 1, 0, 0, 1, 1, 1, k); } render(0.016);
}
