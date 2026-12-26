'use strict';
/* Renderer WebGL2 khusus Sayap Garuda.
   Urutan per frame: cicil langit -> bayangan (2 kaskade) -> peta laut dangkal -> pantulan -> adegan HDR -> bloom, sinar -> komposit. */

const TIERS = [
  { name: 'Hemat', dpr: 1, min: 0.5, msaa: 0, fxaa: 1, sh: 1, shN: 768, refl: 0.25, reflLeaf: 0, sky: [640, 320], steps: 30, slices: 40, bloom: 4, rays: 1, lod: 0.62, leaf: 0.7, far: 1000, aniso: 1, ph: 0.45 },
  { name: 'Sedang', dpr: 1.4, min: 0.5, msaa: 0, fxaa: 1, sh: 1, shN: 1024, refl: 0.33, reflLeaf: 0, sky: [1024, 512], steps: 40, slices: 48, bloom: 5, rays: 1, lod: 0.85, leaf: 1, far: 1200, aniso: 2, ph: 0.7 },
  { name: 'Tinggi', dpr: 1.75, min: 0.55, msaa: 4, fxaa: 0, sh: 2, shN: 1536, refl: 0.5, reflLeaf: 1, sky: [1024, 512], steps: 52, slices: 48, bloom: 5, rays: 1, lod: 1.1, leaf: 1.2, far: 1350, aniso: 4, ph: 1 },
  { name: 'Ultra', dpr: 2, min: 0.6, msaa: 4, fxaa: 0, sh: 2, shN: 2048, refl: 0.66, reflLeaf: 1, sky: [1536, 768], steps: 72, slices: 64, bloom: 6, rays: 1, lod: 1.6, leaf: 1.6, far: 1500, aniso: 8, ph: 1 },
];

/* ---------- suasana tiap babak ---------- */
const LOOKS = [
  { id: 'fajar', az: 25, el: 14, sun: [4.7, 3.05, 1.60], tr: 0.95, au: [0.40, 0.53, 0.76], ad: [0.30, 0.31, 0.28], zen: [0.085, 0.22, 0.52, 2.1], mid: [0.40, 0.54, 0.70, 8.5], hor: [0.90, 0.64, 0.44], glow: [1.10, 0.54, 0.21, 7], fog: [0.0021, 21, 0.00031], wd: [0.006, 0.070, 0.092, 0.60], ws: [0.060, 0.44, 0.41, 0], ca: 1, cs: 0.55, night: 0, cl: [0.50, 1, 0.55], mt: [0.105, 0.36, -0.62], ex: 0.93, bl: 0.052, ry: 0.36, vg: 0.42, ct: 0.34, sa: 1.14, tl: [0.93, 0.99, 1.06], th: [1.04, 1.0, 0.95], gl: 1.0 },
  { id: 'siang', az: 50, el: 47, sun: [5.0, 4.75, 4.20], tr: 0.55, au: [0.44, 0.64, 0.95], ad: [0.20, 0.34, 0.36], zen: [0.035, 0.150, 0.52, 1.9], mid: [0.17, 0.41, 0.82, 6.0], hor: [0.66, 0.86, 0.98], glow: [0.42, 0.40, 0.34, 12], fog: [0.0011, 34, 0.00024], wd: [0.004, 0.078, 0.125, 0.55], ws: [0.050, 0.60, 0.56, 0], ca: 1.2, cs: 0.7, night: 0, cl: [0.52, 1, 0.45], mt: [0.09, -0.30, 0.55], ex: 0.74, bl: 0.06, ry: 0.2, vg: 0.34, ct: 0.25, sa: 1.12, tl: [0.96, 1.0, 1.05], th: [1.02, 1.01, 0.98], gl: 0.9 },
  { id: 'senja', az: -15, el: 7, sun: [5.4, 2.15, 0.72], tr: 1.1, au: [0.36, 0.33, 0.52], ad: [0.34, 0.21, 0.17], zen: [0.085, 0.105, 0.31, 2.2], mid: [0.56, 0.31, 0.34, 7.5], hor: [1.12, 0.44, 0.20], glow: [1.75, 0.62, 0.17, 6.5], fog: [0.0022, 21, 0.00033], wd: [0.014, 0.044, 0.075, 0.55], ws: [0.14, 0.29, 0.29, 0], ca: 0.7, cs: 0.4, night: 0, cl: [0.60, 1, 0.75], mt: [0.115, -0.42, 0.50], ex: 0.92, bl: 0.062, ry: 0.42, vg: 0.46, ct: 0.34, sa: 1.10, tl: [0.92, 0.95, 1.08], th: [1.06, 0.99, 0.93], gl: 1.2 },
  { id: 'malam', az: 17, el: 23, sun: [0.66, 0.84, 1.18], tr: 0.5, au: [0.085, 0.135, 0.245], ad: [0.030, 0.075, 0.095], zen: [0.010, 0.022, 0.062, 2.2], mid: [0.024, 0.054, 0.118, 6], hor: [0.075, 0.140, 0.215], glow: [0.10, 0.145, 0.215, 11], fog: [0.0026, 24, 0.00036], wd: [0.002, 0.015, 0.027, 0.5], ws: [0.012, 0.11, 0.14, 0.9], ca: 0.6, cs: 0.4, night: 1, cl: [0.50, 1, 0.4], mt: [0.10, 0.40, -0.45], ex: 2.15, bl: 0.13, ry: 0.35, vg: 0.5, ct: 0.22, sa: 1.06, tl: [0.88, 0.98, 1.14], th: [1.0, 1.0, 0.98], gl: 1.0 },
];

const MAXI = 1400, NP = 4; /* pass: 0 utama, 1 pantulan, 2 & 3 bayangan */
const R = {
  tier: 1, q: TIERS[1], cv: null, W: 0, H: 0, w: 0, h: 0, scale: 1, meshes: {}, list: [], P: {}, tex: {}, ready: false,
  st: { draws: 0, tris: 0, cpu: 0, fps: 60, ms: 16.7 }, L: null, from: 0, to: 0, lt: 1, org: [0, 0, 0], time: 0, lost: false,
  fx: { ca: 0, blur: 0, flash: [1, 1, 1, 0], sat: 1, vg: 0 }, uTailV: new Float32Array(4), uWingV: new Float32Array(4), ngCol: new Float32Array(9), veg: null,
};

/* ---------- jendela kerja per frame: semua array dipakai ulang, tidak ada alokasi saat bermain ---------- */
const itF = new Float32Array(MAXI * 16), itC = new Float32Array(MAXI * 4), itM = new Uint16Array(MAXI), itFl = new Uint8Array(MAXI), itL = new Uint8Array(MAXI * NP); let itN = 0;
const inst = new Float32Array(MAXI * 2 * 16); let cnt, off;
const TM = new Float32Array(12);
const glowA = new Float32Array(700 * 12); let glowN = 0;
const boltA = new Float32Array(260 * 12); let boltN = 0;
const splA = new Float32Array(260 * 8); let splN = 0;
const PMAX = 2600, partA = new Float32Array(PMAX * 16); let pHead = 0, pLo = PMAX, pHi = -1, pOrg = 0;
const TRMAX = 6, TRN = 44, trA = new Float32Array(TRMAX * TRN * 2 * 8); let trN = 0;
const SPJ = 64, SPR = 6, spine = new Float32Array(SPJ * SPR * 2 * 4), ngI = new Float32Array(SPR * 4); let ngN = 0;
const UF = new Float32Array(108), UV = new Float32Array(20), planes = new Float32Array(NP * 24);
const mP = new Float32Array(16), mV = new Float32Array(16), mVP = new Float32Array(16), mR = new Float32Array(16), mRV = new Float32Array(16), mT = new Float32Array(16), mS = [new Float32Array(16), new Float32Array(16)], mLO = new Float32Array(16);

/* API untuk game */
function addItem(mesh, p0, p1, p2, p3, cx, cy, cz, rad, fl) {
  if (itN >= MAXI) return; const o = itN * 16; itF.set(TM, o); itF[o + 12] = p0; itF[o + 13] = p1; itF[o + 14] = p2; itF[o + 15] = p3;
  const c = itN * 4; itC[c] = cx; itC[c + 1] = cy; itC[c + 2] = cz; itC[c + 3] = rad; itM[itN] = mesh.id; itFl[itN] = fl === undefined ? 15 : fl; itN++;
}
/* matriks dari yaw, pitch, roll, skala, posisi relatif */
function setTM(x, y, z, yaw, pit, rol, s) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), cr = Math.cos(rol), sr = Math.sin(rol);
  TM[0] = s * (cy * cr + sy * sp * sr); TM[1] = s * (-cy * sr + sy * sp * cr); TM[2] = s * sy * cp; TM[3] = x;
  TM[4] = s * cp * sr; TM[5] = s * cp * cr; TM[6] = -s * sp; TM[7] = y;
  TM[8] = s * (-sy * cr + cy * sp * sr); TM[9] = s * (sy * sr + cy * sp * cr); TM[10] = s * cy * cp; TM[11] = z;
}
function addGlow(x, y, z, size, r, g, b, kind, rot = 0, age = 0) { if (glowN >= 700) return; const o = glowN++ * 12; glowA[o] = x - R.org[0]; glowA[o + 1] = y; glowA[o + 2] = z - R.org[2]; glowA[o + 3] = size; glowA[o + 4] = r; glowA[o + 5] = g; glowA[o + 6] = b; glowA[o + 7] = kind; glowA[o + 8] = rot; glowA[o + 9] = age; }
function addBolt(x0, y0, z0, x1, y1, z1, w, r, g, b, a, kind) { if (boltN >= 260) return; const o = boltN++ * 12; boltA[o] = x0 - R.org[0]; boltA[o + 1] = y0; boltA[o + 2] = z0 - R.org[2]; boltA[o + 3] = w; boltA[o + 4] = x1 - R.org[0]; boltA[o + 5] = y1; boltA[o + 6] = z1 - R.org[2]; boltA[o + 7] = kind; boltA[o + 8] = r; boltA[o + 9] = g; boltA[o + 10] = b; boltA[o + 11] = a; }
/* kind 0 dangkal, 1 buih, 2 cincin riak */
function addSplat(x, z, r, kind, k, str) { if (splN >= 260) return; const rx = x - R.org[0], rz = z - R.org[2]; if (rx + r < -256 || rx - r > 256 || rz + r < -700 || rz - r > 100) return; const o = splN++ * 8; splA[o] = rx; splA[o + 1] = rz; splA[o + 2] = r; splA[o + 3] = 0; splA[o + 4] = kind; splA[o + 5] = k; splA[o + 6] = str; }
/* kind 0 percikan api, 1 asap, 2 cipratan air, 3 bara, 4 ledakan */
function emit(x, y, z, vx, vy, vz, life, s0, s1, drag, grav, r, g, b, kind) {
  const o = pHead * 16; partA[o] = x; partA[o + 1] = y; partA[o + 2] = z - pOrg; partA[o + 3] = R.time; partA[o + 4] = vx; partA[o + 5] = vy; partA[o + 6] = vz; partA[o + 7] = life; partA[o + 8] = s0; partA[o + 9] = s1; partA[o + 10] = drag; partA[o + 11] = grav; partA[o + 12] = r; partA[o + 13] = g; partA[o + 14] = b; partA[o + 15] = kind + Math.random() * 0.98;
  if (pHead < pLo) pLo = pHead; if (pHead > pHi) pHi = pHead; pHead = (pHead + 1) % PMAX;
}
/* pita jejak: hist = Float32Array(TRN*3) titik terbaru dulu */
function addTrail(hist, n, w, r, g, b, a) {
  if (trN >= TRMAX) return; const ey = R.eye[1], B = trN++ * TRN * 16;
  for (let i = 0; i < TRN; i++) {
    const j = Math.min(i, n - 1) * 3, k = Math.min(i + 1, n - 1) * 3, x = hist[j] - R.org[0], y = hist[j + 1], z = hist[j + 2] - R.org[2]; let dx = hist[j] - hist[k], dy = hist[j + 1] - hist[k + 1], dz = hist[j + 2] - hist[k + 2]; const ex = -x, eyy = ey - y, ez = -z;
    let sx = dy * ez - dz * eyy, sy = dz * ex - dx * ez, sz = dx * eyy - dy * ex; const l = Math.hypot(sx, sy, sz) || 1, t = i / (TRN - 1), q = w * (0.35 + t * 0.9) / l, al = i >= n - 1 ? 0 : a * (1 - t) * (1 - t); sx *= q; sy *= q; sz *= q;
    for (let s = 0; s < 2; s++) { const o = B + (i * 2 + s) * 8, m = s ? 1 : -1; trA[o] = x + sx * m; trA[o + 1] = y + sy * m; trA[o + 2] = z + sz * m; trA[o + 3] = m; trA[o + 4] = r; trA[o + 5] = g; trA[o + 6] = b; trA[o + 7] = al; }
  }
}
/* naga: tulis sendi ke tekstur; kembalikan nomor baris */
function addNaga(J, U, n, flash, big, pal) {
  if (ngN >= SPR) return; const r = ngN, o = r * 2 * SPJ * 4; for (let i = 0; i < SPJ; i++) { const k = Math.min(i, n - 1), a = o + i * 4, b = o + SPJ * 4 + i * 4; spine[a] = J[k * 4] - R.org[0]; spine[a + 1] = J[k * 4 + 1]; spine[a + 2] = J[k * 4 + 2] - R.org[2]; spine[a + 3] = J[k * 4 + 3]; spine[b] = U[k * 3]; spine[b + 1] = U[k * 3 + 1]; spine[b + 2] = U[k * 3 + 2]; spine[b + 3] = 0; }
  ngI[r * 4] = r; ngI[r * 4 + 1] = flash; ngI[r * 4 + 2] = n; ngI[r * 4 + 3] = big ? 1 : 0; ngN++;
}

/* ================= inisialisasi ================= */
function buildPrograms() {
  const q = R.q, s = 'SH=' + q.sh, P = R.P = {}; PROGS.length = 0;
  P.noise = program('noise', S_FSQ, FS_NOISE); P.mat = program('mat', S_FSQ, FS_MAT); P.wat = program('wat', S_FSQ, FS_WATER_TEX); P.vol = program('vol', S_FSQ, FS_VOL);
  P.skybake = program('skybake', S_FSQ, FS_SKYBAKE); P.sky = program('sky', VS_SKY, FS_SKY);
  P.rock = program('rock', VS_ROCK, FS_ROCK, s); P.rockR = program('rockR', VS_ROCK, FS_ROCK, 'SH=0 PREFL'); P.rockS = program('rockS', VS_ROCK, FS_DEPTH, 'DEPTHONLY');
  P.leaf = program('leaf', VS_LEAF, FS_LEAF, s + (q.msaa ? ' A2C' : '')); P.leafR = program('leafR', VS_LEAF, FS_LEAF, 'SH=0 PREFL');
  P.solid = program('solid', VS_SOLID, FS_SOLID, s + ' TWOSIDE'); P.solidR = program('solidR', VS_SOLID, FS_SOLID, 'SH=0 PREFL TWOSIDE'); P.solidS = program('solidS', VS_SOLID, FS_DEPTH, 'DEPTHONLY');
  P.bird = program('bird', VS_SOLID, FS_SOLID, s + ' BIRD TWOSIDE'); P.birdR = program('birdR', VS_SOLID, FS_SOLID, 'SH=0 PREFL BIRD TWOSIDE'); P.birdS = program('birdS', VS_SOLID, FS_DEPTH, 'DEPTHONLY BIRD');
  P.naga = program('naga', VS_NAGA, FS_NAGA, s); P.nagaR = program('nagaR', VS_NAGA, FS_NAGA, 'SH=0 PREFL'); P.nagaS = program('nagaS', VS_NAGA, FS_DEPTH, 'DEPTHONLY');
  P.water = program('water', VS_WATER, FS_WATER, s + ' REFL'); P.splat = program('splat', VS_SPLAT, FS_SPLAT);
  P.glow = program('glow', VS_GLOW, FS_GLOW); P.glowR = program('glowR', VS_GLOW, FS_GLOW, 'PREFL'); P.bolt = program('bolt', VS_BOLT, FS_BOLT); P.part = program('part', VS_PART, FS_PART); P.trail = program('trail', VS_TRAIL, FS_TRAIL);
  P.down1 = program('down1', S_FSQ, FS_DOWN, 'FIRST'); P.down = program('down', S_FSQ, FS_DOWN); P.up = program('up', S_FSQ, FS_UP); P.rays = program('rays', S_FSQ, FS_RAYS);
  P.comp = program('comp', S_FSQ, FS_COMP, q.fxaa ? 'FXAA' : '');
}
const use = P => { gl.useProgram(P.p); return P.u; };
const fsq = () => { gl.bindVertexArray(R.vaoE); gl.drawArrays(gl.TRIANGLES, 0, 3); R.st.draws++; };
function bindTex(unit, t, T = gl.TEXTURE_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(T, t); }

function makeTextures() {
  const T = R.tex, P = R.P; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
  const pass = (t, n, prog, layer) => { const f = fbo(t, null, layer); gl.viewport(0, 0, n, n); use(prog); fsq(); gl.deleteFramebuffer(f); };
  T.noise = tex2D(512, 512, gl.RGBA8, 0, 0, { mips: 1, repeat: 1 }); pass(T.noise, 512, P.noise); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, T.noise); gl.generateMipmap(gl.TEXTURE_2D);
  T.wat = tex2D(512, 512, GPU.half ? gl.RGBA16F : gl.RGBA8, 0, 0, { mips: 1, repeat: 1, aniso: R.q.aniso }); /* 16-bit: normal ombak halus tanpa garis tangga */ pass(T.wat, 512, P.wat); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, T.wat); gl.generateMipmap(gl.TEXTURE_2D);
  T.mat = tex2D(512, 512, gl.RGBA8, 0, 0, { mips: 1, repeat: 1, array: 6, aniso: R.q.aniso }); for (let i = 0; i < 6; i++) { use(P.mat); gl.uniform1i(P.mat.u.uLayer, i); gl.uniform1i(P.mat.u.uTap, 5); pass(T.mat, 512, P.mat, i); } gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.mat); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  const V = 48; T.vol = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_3D, T.vol); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, V, V, V); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
  for (let z = 0; z < V; z++) { use(P.vol); gl.uniform1f(P.vol.u.uZ, (z + 0.5) / V); pass(T.vol, V, P.vol, z); }
  /* atlas daun */
  T.leaf = tex2D(512, 512, gl.RGBA8, 0, 0, { mips: 1, aniso: R.q.aniso }); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, T.leaf); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, R.leafCv || (R.leafCv = leafAtlas())); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
  T.spine = tex2D(SPJ, SPR * 2, gl.RGBA32F, 0, 0, { near: 1 });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

function upload(m) {
  const F = FMT[m.fmt]; m.vao = gl.createVertexArray(); gl.bindVertexArray(m.vao); m.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
  for (const [l, n, t, o] of F.a) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t === 'f' ? gl.FLOAT : t === 'b' ? gl.BYTE : gl.UNSIGNED_BYTE, t !== 'f', F.stride, o); }
  m.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW); m.ity = m.index.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; m.isz = m.index.BYTES_PER_ELEMENT;
  if (m.fmt === 'naga') { gl.bindBuffer(gl.ARRAY_BUFFER, R.bNg); gl.enableVertexAttribArray(7); gl.vertexAttribPointer(7, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(7, 1); }
  else for (let i = 4; i < 8; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
  gl.bindVertexArray(null);
}
function instVAO(buf, stride, n, first = 0) { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < n; i++) { gl.enableVertexAttribArray(first + i); gl.vertexAttribPointer(first + i, 4, gl.FLOAT, false, stride, i * 16); gl.vertexAttribDivisor(first + i, 1); } gl.bindVertexArray(null); return v; }
const dyn = size => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, size, gl.DYNAMIC_DRAW); return b; };

function makeBuffers() {
  R.vaoE = gl.createVertexArray();
  R.bI = [dyn(inst.byteLength), dyn(inst.byteLength), dyn(inst.byteLength)]; R.bi = 0; R.bNg = dyn(ngI.byteLength);
  R.bGl = dyn(glowA.byteLength); R.vGl = instVAO(R.bGl, 48, 3); R.bBo = dyn(boltA.byteLength); R.vBo = instVAO(R.bBo, 48, 3); R.bSp = dyn(splA.byteLength); R.vSp = instVAO(R.bSp, 32, 2); R.bPa = dyn(partA.byteLength); R.vPa = instVAO(R.bPa, 64, 4);
  R.bTr = dyn(trA.byteLength); R.vTr = gl.createVertexArray(); gl.bindVertexArray(R.vTr); gl.bindBuffer(gl.ARRAY_BUFFER, R.bTr); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }
  const ti = []; for (let t = 0; t < TRMAX; t++) for (let i = 0; i < TRN - 1; i++) { const a = t * TRN * 2 + i * 2; ti.push(a, a + 1, a + 3, a, a + 3, a + 2); } const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ti), gl.STATIC_DRAW); gl.bindVertexArray(null);
  /* bidang laut: kisi yang makin jarang ke arah jauh */
  const g = [-7000, -2600, -1000, -400, -150, -50, 0, 50, 150, 400, 1000, 2600, 7000], wv = [], wi = [], n = g.length; for (const z of g) for (const x of g) wv.push(x, z); for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; wi.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
  R.vWa = gl.createVertexArray(); gl.bindVertexArray(R.vWa); const b1 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b1); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wv), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); const b2 = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b2); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(wi), gl.STATIC_DRAW); R.nWa = wi.length; gl.bindVertexArray(null);
  R.ubF = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, R.ubF); gl.bufferData(gl.UNIFORM_BUFFER, UF.byteLength, gl.DYNAMIC_DRAW); R.ubV = []; for (let i = 0; i < NP; i++) { const b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, UV.byteLength, gl.DYNAMIC_DRAW); R.ubV.push(b); }
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, R.ubF); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, R.ubV[0]);
}

/* target tetap: bayangan, peta dangkal, panorama langit */
function makeTargets() {
  const q = R.q, T = R.tex; for (const k of ['sha', 'shal', 'skyA', 'skyB', 'skyC']) if (T[k]) { gl.deleteTexture(T[k]); T[k] = null; }
  const N = q.shN; T.sha = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, T.sha); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, N * 2, N); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  R.fSha = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, R.fSha); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.sha, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); R.shInit = false; R.shT = 0;
  T.shal = tex2D(320, 500, gl.RGBA8, 0, 0, {}); R.fShal = fbo(T.shal);
  const [sw, sh] = q.sky, f = GPU.half ? gl.RGBA16F : gl.RGBA8; T.skyA = tex2D(sw, sh, f, 0, 0, { mips: 1 }); T.skyB = tex2D(sw, sh, f, 0, 0, { mips: 1 }); T.skyC = tex2D(sw, sh, f, 0, 0, { mips: 1 }); R.fSky = [fbo(T.skyA), fbo(T.skyB), fbo(T.skyC)]; R.sky = { t: [T.skyA, T.skyB, T.skyC], cur: 0, prev: 1, work: 2, row: 0, mix: 0, want: 0 };
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

/* target seukuran layar */
function resize() {
  const q = R.q, cw = R.cv.clientWidth || innerWidth, ch = R.cv.clientHeight || innerHeight, d = Math.min(devicePixelRatio || 1, q.dpr) * (R.superS || 1), W = Math.max(16, Math.round(cw * d / 2) * 2), H = Math.max(16, Math.round(ch * d / 2) * 2);
  if (W === R.W && H === R.H && R.rt && R.rt.tier === R.tier) return; R.W = W; R.H = H; R.cv.width = W; R.cv.height = H;
  if (R.rt) { for (const t of R.rt.t) gl.deleteTexture(t); for (const f of R.rt.f) gl.deleteFramebuffer(f); for (const r of R.rt.r) gl.deleteRenderbuffer(r); }
  const S = R.rt = { t: [], f: [], r: [], tier: R.tier }, tx = (w, h, i, o) => { const t = tex2D(w, h, i, 0, 0, o || {}); S.t.push(t); return t; }, fb = (t, d2) => { const f = fbo(t, d2); S.f.push(f); return f; }, rb = (...a) => { const r = rbo(...a); S.r.push(r); return r; };
  const ms = Math.min(q.msaa, GPU.maxSamples); S.ms = ms; S.hdr = tx(W, H, GPU.hdr);
  if (ms) { S.fRes = fb(S.hdr); const c = rb(W, H, GPU.hdr, ms), dd = rb(W, H, gl.DEPTH_COMPONENT24, ms); S.fMain = gl.createFramebuffer(); S.f.push(S.fMain); gl.bindFramebuffer(gl.FRAMEBUFFER, S.fMain); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dd); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { S.ms = 0; S.fMain = null; } }
  if (!S.ms) S.fMain = fb(S.hdr, rb(W, H, gl.DEPTH_COMPONENT24, 0));
  S.bl = []; let bw = W, bh = H; for (let i = 0; i < q.bloom; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); const t = tx(bw, bh, GPU.hdr); S.bl.push({ t, f: fb(t), W: bw, H: bh }); }
  const rw = Math.max(8, W >> 3), rh = Math.max(8, H >> 3); S.ry = [0, 1].map(() => { const t = tx(rw, rh, GPU.hdr); return { t, f: fb(t), W: rw, H: rh }; });
  const fw = Math.max(16, Math.round(W * q.refl)), fh = Math.max(16, Math.round(H * q.refl)), rt = tx(fw, fh, GPU.half ? gl.RGBA16F : gl.RGBA8); S.rf = { t: rt, f: fb(rt, rb(fw, fh, gl.DEPTH_COMPONENT16, 0)), W: fw, H: fh }; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

async function loadRenderer(canvas, tier, prog) {
  R.cv = canvas; R.tier = tier; R.q = TIERS[tier]; const tick = () => new Promise(r => setTimeout(r, 0));
  buildPrograms(); await tick(); const n = PROGS.length; let i = 0; while (i < n) { const t0 = performance.now(); while (i < n && progDone(PROGS[i])) { progFinish(PROGS[i]); i++; if (performance.now() - t0 > 30) break; } prog(0.05 + 0.35 * i / n, 'Menyiapkan cahaya'); await new Promise(r => setTimeout(r, i < n ? 8 : 0)); }
  makeBuffers(); makeTextures(); prog(0.5, 'Melukis batu, air, dan awan'); await tick();
  if (!R.list.length) {
    const det = tier >= 3 ? 80 : tier === 2 ? 64 : tier === 1 ? 56 : 48, M = R.meshes, add = (k, m, grp, o) => { m.grp = grp; m.glow = [3.2, 1.5, 0.5, 1.2]; Object.assign(m, o); m.id = R.list.length; R.list.push(m); M[k] = m; };
    add('garuda', meshGaruda(), 'bird', { glow: [0.5, 3.4, 3.0, 1.5] }); await tick(); for (let k = 0; k < TOWERS.length; k++) { add('tower' + k, meshTower(TOWERS[k], det), 'rock'); prog(0.52 + 0.28 * (k + 1) / TOWERS.length, 'Memahat pulau karst'); await tick(); }
    add('arch', meshArch(det), 'rock'); await tick(); add('gateL', meshGate(-1), 'solid', { cy: 12, brad: 26 }); add('gateR', meshGate(1), 'solid', { cy: 12, brad: 26 }); add('meru', meshMeru(), 'solid', { cy: 14, brad: 22 }); prog(0.86, 'Membangun gerbang'); await tick(); add('topeng', meshTopeng(), 'solid', { glow: [4.6, 1.4, 0.25, 1.6] }); add('ranjau', meshRanjau(), 'solid'); add('permata', meshPermata(), 'solid'); add('nagaHead', meshNagaHead(), 'solid', { glow: [4.5, 2.2, 0.35, 1.6] }); R.body = meshNagaBody(); prog(0.94, 'Membangunkan naga'); await tick();
  }
  cnt = new Int32Array(R.list.length * 3 * NP); off = new Int32Array(R.list.length * 3 * NP); for (const m of R.list) { upload(m); if (m.leaf) upload(m.leaf); } upload(R.body);
  makeTargets(); resize(); R.look = blendLook(LOOKS[R.from], LOOKS[R.to], R.lt); await tick(); bakeSkyFull(); prog(1, 'Siap'); R.ready = true;
}
function setTier(t) { /* ganti kualitas: hanya shader dan target layar yang dibuat ulang */
  if (t === R.tier || !R.ready) return; const old = R.P; R.tier = t; R.q = TIERS[t]; buildPrograms(); for (const p of PROGS) progFinish(p); for (const k in old) gl.deleteProgram(old[k].p); makeTargets(); resize(); bakeSkyFull(); R.scale = Math.max(R.scale, 0.8);
}

/* ================= suasana ================= */
const num = (a, b, t) => typeof a === 'number' ? lerp(a, b, t) : a.map((x, i) => lerp(x, b[i], t));
const BL = {};
function blendLook(a, b, t) {
  const o = BL; t = sat(t); const e = t * t * (3 - 2 * t); for (const k in a) if (k !== 'id') o[k] = num(a[k], b[k], e); o.id = t < 0.5 ? a.id : b.id; o.cl = a.cl; if (t > 0.5) o.cl = b.cl; o.cl = num(a.cl, b.cl, e); o.mt = e < 0.5 ? a.mt.slice() : b.mt.slice(); o.mt[0] *= 0.15 + 0.85 * Math.abs(1 - 2 * e) ** 0.5;
  if (a.night !== b.night) { const h = Math.abs(1 - 2 * e); o.el = e < 0.5 ? lerp(a.el, -5, 1 - h) : lerp(-5, b.el, 1 - (1 - h)); if (e >= 0.5) o.el = lerp(b.el, -5, 1 - h); o.az = e < 0.5 ? a.az : b.az; const s = e < 0.5 ? a.sun : b.sun; o.sun = s.map(x => x * h * h); o.night = e < 0.5 ? a.night : b.night; o.glow = o.glow.slice(); }
  const az = o.az * Math.PI / 180, el = o.el * Math.PI / 180; o.dir = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; return o;
}
function gotoLook(i, dur) { R.from = R.to; R.to = i; R.lt = 0; R.ltD = dur; }
function setLook(i) { R.from = R.to = i; R.lt = 1; R.look = blendLook(LOOKS[i], LOOKS[i], 1); if (R.ready) bakeSkyFull(); }

function bakeRows(k, y0, y1) {
  const q = R.q, T = R.tex, P = R.P.skybake, u = use(P), L = R.look, [w, h] = q.sky; bindTex(13, T.vol, gl.TEXTURE_3D); bindTex(1, T.noise); gl.bindFramebuffer(gl.FRAMEBUFFER, R.fSky[k]); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, w, y1 - y0); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  gl.uniform4f(u.uCl, L.cl[0], R.cloudT || 0, L.cl[1], L.cl[2]); gl.uniform4f(u.uMt, L.mt[0], L.mt[1], L.mt[2], 0); gl.uniform1i(u.uSteps, q.steps); fsq(); gl.disable(gl.SCISSOR_TEST);
}
const skyMips = k => { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, R.sky.t[k]); gl.generateMipmap(gl.TEXTURE_2D); };
function bakeSkyFull() { fillFrameUBO(); const S = R.sky, h = R.q.sky[1]; bakeRows(S.cur, 0, h); skyMips(S.cur); S.mix = 0; S.row = 0; S.want = 0; gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
function bakeStep(dt) {
  const S = R.sky, h = R.q.sky[1]; const moving = R.lt < 1; if (S.mix > 0) S.mix = Math.max(0, S.mix - dt / S.dur); if (moving) S.want = 2;
  if (S.want > 0 || R.tier > 1) { const n = Math.ceil(h / (moving ? R.q.slices * 0.5 : R.q.slices * 3)); const y1 = Math.min(h, S.row + n); bakeRows(S.work, S.row, y1); S.row = y1; S.acc = (S.acc || 0) + dt; if (y1 >= h && S.mix <= 0.001) { skyMips(S.work); const p = S.prev; S.prev = S.cur; S.cur = S.work; S.work = p; S.mix = 1; S.dur = clamp(S.acc, 0.25, 4); S.acc = 0; S.row = 0; if (!moving && S.want > 0) S.want--; } else if (y1 >= h) S.row = h; }
}

/* ================= kamera dan UBO ================= */
R.eye = [0, 10, 0]; R.right = [1, 0, 0]; R.up = [0, 1, 0]; R.fwd = [0, 0, -1]; R.fov = 1.1;
function setCamera(px, py, pz, tx, ty, tz, roll, fov) {
  R.org[0] = px; R.org[1] = 0; R.org[2] = pz; R.eye[1] = py; const f = R.fwd; f[0] = tx - px; f[1] = ty - py; f[2] = tz - pz; norm3(f); const r = R.right; r[0] = -f[2]; r[1] = 0; r[2] = f[0]; norm3(r); const u = R.up; cross3(u, r, f);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll); for (let i = 0; i < 3; i++) { const a = r[i], b = u[i]; r[i] = a * c + b * s; u[i] = b * c - a * s; } } R.fov = fov;
}
const setV = (i, a, w) => { UF[i * 4] = a[0]; UF[i * 4 + 1] = a[1]; UF[i * 4 + 2] = a[2]; UF[i * 4 + 3] = w; };
function fillFrameUBO() {
  const L = R.look, t = Math.tan(R.fov / 2), a = R.W / R.H, x0 = -256, z0 = -700, tx = 512 / 320, tz = 800 / 500, mx = Math.floor((R.org[0] + x0) / tx) * tx - R.org[0], mz = Math.floor((R.org[2] + z0) / tz) * tz - R.org[2];
  setV(0, [0, R.eye[1], 0], R.time % 3600); setV(1, [mod(R.org[0], 1024), mod(R.org[2], 1024), 0], 0); setV(2, L.dir, smooth(-1, 4, L.el)); setV(3, L.sun, L.tr); setV(4, L.au, 0); setV(5, L.ad, 0); setV(6, L.zen, L.zen[3]); setV(7, L.mid, L.mid[3]); setV(8, L.hor, 0); setV(9, L.glow, L.glow[3]); UF[40] = L.fog[0]; UF[41] = L.fog[1]; UF[42] = L.fog[2]; UF[43] = R.q.far; setV(11, L.wd, L.wd[3]); setV(12, L.ws, L.ws[3]);
  UF[52] = mx; UF[53] = mz; UF[54] = 1 / 512; UF[55] = 1 / 800; UF[56] = R.w; UF[57] = R.h; UF[58] = 1 / Math.max(R.w, 1); UF[59] = 1 / Math.max(R.h, 1); UF[60] = L.ca; UF[61] = L.cs; UF[62] = L.night; UF[63] = clamp(0.93 / L.ex, 0.4, 1.25);
  for (let i = 0; i < 3; i++) { UF[64 + i] = R.right[i] * t * a; UF[68 + i] = R.up[i] * t; UF[72 + i] = R.fwd[i]; } UF.set(mS[0], 76); UF.set(mS[1], 92);
  gl.bindBuffer(gl.UNIFORM_BUFFER, R.ubF); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, UF);
}
function setView(i, m) { UV.set(m); UV[16] = i; UV[17] = 1; gl.bindBuffer(gl.UNIFORM_BUFFER, R.ubV[i]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, UV); frustum(i, m); }
function frustum(k, m) { const o = k * 24; for (let i = 0; i < 6; i++) { const r = i >> 1, s = i & 1 ? -1 : 1, a = m[3] + s * m[r], b = m[7] + s * m[4 + r], c = m[11] + s * m[8 + r], d = m[15] + s * m[12 + r], l = Math.hypot(a, b, c) || 1; planes[o + i * 4] = a / l; planes[o + i * 4 + 1] = b / l; planes[o + i * 4 + 2] = c / l; planes[o + i * 4 + 3] = d / l; } }
function inView(k, x, y, z, r) { const o = k * 24; for (let i = 0; i < 6; i++) if (planes[o + i * 4] * x + planes[o + i * 4 + 1] * y + planes[o + i * 4 + 2] * z + planes[o + i * 4 + 3] < -r) return false; return true; }

/* bayangan dua kaskade: yang jauh hanya digambar ulang tiap beberapa frame */
const SC = [{ h: 46, c: [0, 0, 0], ah: 30 }, { h: 400, c: [0, 0, 0], ah: 330 }], lr = [0, 0, 0], lu = [0, 0, 0], lf = [0, 0, 0];
function shadowMatrix(i, refresh) {
  const S = SC[i], L = R.look.dir, N = R.q.shN; lf[0] = -L[0]; lf[1] = -Math.max(L[1], 0.13); lf[2] = -L[2]; norm3(lf); lr[0] = lf[2]; lr[1] = 0; lr[2] = -lf[0]; norm3(lr); cross3(lu, lf, lr); lu[0] *= -1; lu[1] *= -1; lu[2] *= -1; if (lu[1] < 0) { for (let k = 0; k < 3; k++) lu[k] *= -1; }
  if (refresh) { const f = R.focus, cx = R.org[0] + (f ? f[0] - R.org[0] : 0) + R.fwd[0] * S.ah, cz = R.org[2] + (f ? f[2] - R.org[2] : 0) + R.fwd[2] * S.ah, cy = i ? 20 : (f ? f[1] : R.eye[1]) * 0.6, tx = 2 * S.h / N; const a = Math.floor((cx * lr[0] + cy * lr[1] + cz * lr[2]) / tx) * tx, b = Math.floor((cx * lu[0] + cy * lu[1] + cz * lu[2]) / tx) * tx, d = cx * lf[0] + cy * lf[1] + cz * lf[2]; S.a = a; S.b = b; S.d = d; S.r = lr.slice(); S.u = lu.slice(); S.f = lf.slice(); }
  const { r, u, f, h } = S, o = R.org, D = i ? 700 : 260, m = mLO, oa = o[0] * r[0] + o[2] * r[2] - S.a, ob = o[0] * u[0] + o[2] * u[2] - S.b, od = o[0] * f[0] + o[2] * f[2] - S.d;
  m[0] = r[0] / h; m[4] = r[1] / h; m[8] = r[2] / h; m[12] = oa / h; m[1] = u[0] / h; m[5] = u[1] / h; m[9] = u[2] / h; m[13] = ob / h; m[2] = f[0] / D; m[6] = f[1] / D; m[10] = f[2] / D; m[14] = od / D; m[3] = m[7] = m[11] = 0; m[15] = 1;
  const s = mS[i]; for (let c = 0; c < 4; c++) { const w = c === 3 ? 1 : 0; s[c * 4] = m[c * 4] * 0.25 + (i ? 0.75 : 0.25) * w; s[c * 4 + 1] = m[c * 4 + 1] * 0.5 + 0.5 * w; s[c * 4 + 2] = m[c * 4 + 2] * 0.5 + 0.5 * w; s[c * 4 + 3] = w; } return m;
}

/* ================= pemilahan instance ================= */
function gather(sh1) {
  const NK = R.list.length * 3, K = R.q.lod; cnt.fill(0);
  for (let i = 0; i < itN; i++) {
    const c = i * 4, x = itC[c], y = itC[c + 1], z = itC[c + 2], r = itC[c + 3], m = R.list[itM[i]], d = Math.hypot(x, y - R.eye[1], z) - r, nl = m.lods.length, far = d > R.q.far;
    for (let p = 0; p < NP; p++) {
      let l = 255; if (!far && (itFl[i] >> p & 1) && (p !== 3 || sh1) && inView(p, x, y, z, r)) { if (nl < 3) l = 0; else if (p === 0) l = d < 95 * K ? 0 : d < 330 * K ? 1 : 2; else if (p === 1) l = d < 130 * K ? 1 : 2; else if (p === 2) l = 1; else l = d < 160 * K ? 1 : 2; if (p === 1 && d > 750) l = 255; }
      itL[i * NP + p] = l; if (l < 9) cnt[p * NK + itM[i] * 3 + l]++;
    }
  }
  let a = 0; for (let k = 0; k < cnt.length; k++) { off[k] = a; a += cnt[k]; cnt[k] = 0; } if (a > MAXI * 2) a = MAXI * 2;
  for (let i = 0; i < itN; i++) for (let p = 0; p < NP; p++) { const l = itL[i * NP + p]; if (l > 8) continue; const k = p * NK + itM[i] * 3 + l, d = off[k] + cnt[k]; if (d >= MAXI * 2) continue; cnt[k]++; const s = i * 16, o = d * 16; for (let q = 0; q < 16; q++) inst[o + q] = itF[s + q]; }
  R.bi = (R.bi + 1) % 3; if (a) { gl.bindBuffer(gl.ARRAY_BUFFER, R.bI[R.bi]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, a * 16); }
}
function drawInst(m, lod, k) { const n = cnt[k], L = m.lods[lod]; if (!n || !L || !L[1]) return; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, R.bI[R.bi]); const o = off[k] * 64; for (let i = 0; i < 4; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 64, o + i * 16); gl.drawElementsInstanced(gl.TRIANGLES, L[1], m.ity, L[0] * m.isz, n); R.st.draws++; R.st.tris += L[1] / 3 * n; }
function drawGroup(g, p) { const NK = R.list.length * 3, u = R.cu; for (const m of R.list) { if (m.grp !== g) continue; const b = p * NK + m.id * 3; if (p < 2 && u && u.uGlowC && (cnt[b] || cnt[b + 1])) gl.uniform4f(u.uGlowC, m.glow[0], m.glow[1], m.glow[2], m.glow[3] * R.look.gl); for (let l = 0; l < 3; l++) drawInst(m, l, b + l); } }
function drawLeaves(p) { const NK = R.list.length * 3; for (const m of R.list) if (m.leaf) for (let l = 0; l < 2; l++) drawInst(m.leaf, p === 1 ? 1 : l, p * NK + m.id * 3 + l); }
function drawNaga() { if (!ngN) return; const m = R.body; gl.bindVertexArray(m.vao); for (let i = 0; i < ngN; i++) { const L = m.lods[ngI[i * 4 + 3] ? 0 : 1]; gl.bindBuffer(gl.ARRAY_BUFFER, R.bNg); gl.vertexAttribPointer(7, 4, gl.FLOAT, false, 16, i * 16); gl.drawElementsInstanced(gl.TRIANGLES, L[1], m.ity, L[0] * m.isz, 1); R.st.draws++; R.st.tris += L[1] / 3; } }
function setProg(P) { const u = R.cu = use(P); if (u.uMix) gl.uniform3f(u.uMix, R.sky.mix, 0, 0); if (u.uWing) gl.uniform4fv(u.uWing, R.uWingV); if (u.uTail) gl.uniform4fv(u.uTail, R.uTailV); if (u.uNg) gl.uniform3fv(u.uNg, R.ngCol); return u; }
function drawScene(p) { const s = p === 0 ? '' : p === 1 ? 'R' : 'S', P = R.P; setProg(P['bird' + s]); drawGroup('bird', p); setProg(P['solid' + s]); drawGroup('solid', p); gl.enable(gl.CULL_FACE); if (ngN) { gl.disable(gl.CULL_FACE); setProg(P['naga' + s]); drawNaga(); gl.enable(gl.CULL_FACE); } setProg(P['rock' + s]); drawGroup('rock', p); gl.disable(gl.CULL_FACE); }

/* ================= satu frame ================= */
function beginFrame() { itN = glowN = boltN = splN = trN = ngN = 0; }
function render(dt) {
  if (R.lost) return; const q = R.q, S = R.rt, T = R.tex, st = R.st; st.draws = 0; st.tris = 0; R.w = Math.max(8, Math.round(R.W * R.scale / 2) * 2); R.h = Math.max(8, Math.round(R.H * R.scale / 2) * 2); R.cloudT = (R.cloudT || 0) + dt;
  if (R.lt < 1) { R.lt = Math.min(1, R.lt + dt / R.ltD); R.look = blendLook(LOOKS[R.from], LOOKS[R.to], R.lt); } const L = R.look;
  /* matriks */
  M4.persp(mP, R.fov, R.W / R.H, 0.4, 7200); M4.view(mV, R.eye, R.right, R.up, R.fwd); M4.mul(mVP, mP, mV); mR.set(mV); for (let i = 0; i < 4; i++) mR[4 + i] *= -1; M4.mul(mRV, mP, mR); R.fc = (R.fc || 0) + 1; const sh1 = !R.shInit || R.lt < 1 && R.fc % 2 === 0 || R.fc % 4 === 0;
  setView(0, mVP); setView(1, mRV); setView(2, shadowMatrix(0, true)); setView(3, shadowMatrix(1, sh1)); fillFrameUBO(); gather(sh1);
  /* unggah data dinamis */
  if (glowN) { gl.bindBuffer(gl.ARRAY_BUFFER, R.bGl); gl.bufferSubData(gl.ARRAY_BUFFER, 0, glowA, 0, glowN * 12); } if (boltN) { gl.bindBuffer(gl.ARRAY_BUFFER, R.bBo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, boltA, 0, boltN * 12); } if (splN) { gl.bindBuffer(gl.ARRAY_BUFFER, R.bSp); gl.bufferSubData(gl.ARRAY_BUFFER, 0, splA, 0, splN * 8); } if (trN) { gl.bindBuffer(gl.ARRAY_BUFFER, R.bTr); gl.bufferSubData(gl.ARRAY_BUFFER, 0, trA, 0, trN * TRN * 16); }
  const po = Math.floor(R.org[2] / 2048) * 2048; if (po !== pOrg) { const d = pOrg - po; for (let i = 0; i < PMAX; i++) partA[i * 16 + 2] += d; pOrg = po; pLo = 0; pHi = PMAX - 1; } if (pHi >= pLo) { gl.bindBuffer(gl.ARRAY_BUFFER, R.bPa); gl.bufferSubData(gl.ARRAY_BUFFER, pLo * 64, partA, pLo * 16, (pHi - pLo + 1) * 16); pLo = PMAX; pHi = -1; }
  if (ngN) { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, T.spine); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SPJ, ngN * 2, gl.RGBA, gl.FLOAT, spine); gl.bindBuffer(gl.ARRAY_BUFFER, R.bNg); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ngI); }
  bakeStep(dt);
  bindTex(0, T.mat, gl.TEXTURE_2D_ARRAY); bindTex(1, T.noise); bindTex(2, T.wat); bindTex(3, T.sha); bindTex(4, R.sky.t[R.sky.cur]); bindTex(5, R.sky.t[R.sky.prev]); bindTex(6, S.rf.t); bindTex(7, T.shal); bindTex(8, T.leaf); bindTex(9, T.spine);
  /* bayangan */
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, R.fSha); gl.enable(gl.SCISSOR_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); const N = q.shN; bindTex(3, null);
  for (let c = 0; c < 2; c++) { if (c && !sh1) continue; gl.viewport(c * N, 0, N, N); gl.scissor(c * N, 0, N, N); gl.clear(gl.DEPTH_BUFFER_BIT); gl.polygonOffset(c ? 2.5 : 1.6, c ? 4 : 2.5); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, R.ubV[2 + c]); drawScene(2 + c); } R.shInit = true; gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.SCISSOR_TEST); bindTex(3, T.sha);
  /* peta dangkal */
  gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, R.fShal); gl.viewport(0, 0, 320, 500); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); if (splN) { gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); use(R.P.splat); gl.bindVertexArray(R.vSp); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, splN); st.draws++; gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); }
  /* pantulan planar */
  gl.enable(gl.DEPTH_TEST); bindTex(6, null); gl.bindFramebuffer(gl.FRAMEBUFFER, S.rf.f); gl.viewport(0, 0, S.rf.W, S.rf.H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, R.ubV[1]); gl.frontFace(gl.CW); drawScene(1); if (q.reflLeaf) { setProg(R.P.leafR); drawLeaves(1); } gl.frontFace(gl.CCW); if (glowN) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE); gl.depthMask(false); setProg(R.P.glowR); gl.bindVertexArray(R.vGl); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, glowN); st.draws++; gl.depthMask(true); gl.disable(gl.BLEND); } bindTex(6, S.rf.t);
  /* adegan utama */
  gl.bindFramebuffer(gl.FRAMEBUFFER, S.fMain); gl.viewport(0, 0, R.w, R.h); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, R.ubV[0]); drawScene(0);
  setProg(R.P.leaf); if (S.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); drawLeaves(0); if (S.ms) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  setProg(R.P.water); gl.bindVertexArray(R.vWa); gl.drawElements(gl.TRIANGLES, R.nWa, gl.UNSIGNED_SHORT, 0); st.draws++; st.tris += R.nWa / 3; setProg(R.P.sky); fsq();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  { const u = setProg(R.P.part); gl.uniform4f(u.uPO, -R.org[0], 0, pOrg - R.org[2], R.time); gl.bindVertexArray(R.vPa); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, PMAX); st.draws++; }
  if (trN) { setProg(R.P.trail); gl.bindVertexArray(R.vTr); gl.drawElements(gl.TRIANGLES, trN * (TRN - 1) * 6, gl.UNSIGNED_SHORT, 0); st.draws++; } if (boltN) { setProg(R.P.bolt); gl.bindVertexArray(R.vBo); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, boltN); st.draws++; } if (glowN) { setProg(R.P.glow); gl.bindVertexArray(R.vGl); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, glowN); st.draws++; }
  gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  if (S.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.fMain); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.fRes); gl.blitFramebuffer(0, 0, R.w, R.h, 0, 0, R.w, R.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); } else gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
  post(L, S);
}
function post(L, S) {
  const P = R.P, B = S.bl, n = B.length; let sw = R.w, sh = R.h, sW = R.W, sH = R.H, src = S.hdr; const F = R.fx;
  for (let i = 0; i < n; i++) { const b = B[i]; b.w = Math.max(1, Math.ceil(sw / 2)); b.h = Math.max(1, Math.ceil(sh / 2)); b.w = Math.min(b.w, b.W); b.h = Math.min(b.h, b.H); const u = use(i ? P.down : P.down1); bindTex(10, src); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.uniform4f(u.uT, 1 / sW, 1 / sH, (sw - 0.5) / sW, (sh - 0.5) / sH); gl.uniform2f(u.uS, sw / sW, sh / sH); if (!i) gl.uniform2f(u.uTh, 1.15 / L.ex, 0.55 / L.ex); fsq(); src = b.t; sw = b.w; sh = b.h; sW = b.W; sH = b.H; }
  /* berkas sinar matahari */
  const d = L.dir, f = R.fwd, k = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], t = Math.tan(R.fov / 2); let ry = 0, sx = 0.5, sy = 0.5;
  if (k > 0.1) { sx = (d[0] * R.right[0] + d[1] * R.right[1] + d[2] * R.right[2]) / k / t / (R.W / R.H) * 0.5 + 0.5; sy = (d[0] * R.up[0] + d[1] * R.up[1] + d[2] * R.up[2]) / k / t * 0.5 + 0.5; ry = L.ry * smooth(1.5, 0.55, Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5))) * smooth(-2, 3, L.el); }
  if (ry > 0.01) { const b = B[1], A = S.ry[0], C = S.ry[1], u = use(P.rays); gl.viewport(0, 0, A.W, A.H); gl.uniform2f(u.uC, sx, sy); gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); bindTex(10, b.t); gl.uniform4f(u.uR, 0.85, 0.9, b.w / b.W, b.h / b.H); gl.uniform2f(u.uMax, (b.w - 0.5) / b.W, (b.h - 0.5) / b.H); fsq(); gl.bindFramebuffer(gl.FRAMEBUFFER, C.f); bindTex(10, A.t); gl.uniform4f(u.uR, 0.85 / 7, 0.97, 1, 1); gl.uniform2f(u.uMax, 1, 1); fsq(); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); { const u = use(P.up); for (let i = n - 1; i > 0; i--) { const a = B[i], b = B[i - 1]; bindTex(10, a.t); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.uniform4f(u.uT, 0.5 / a.W, 0.5 / a.H, (a.w - 0.5) / a.W, (a.h - 0.5) / a.H); gl.uniform2f(u.uS, a.w / a.W, a.h / a.H); gl.uniform1f(u.uK, 0.95); fsq(); } } gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, R.W, R.H); const u = use(P.comp); bindTex(10, S.hdr); bindTex(11, B[0].t); bindTex(12, S.ry[1].t); gl.uniform4f(u.uT, 1 / R.W, 1 / R.H, (R.w - 0.5) / R.W, (R.h - 0.5) / R.H); gl.uniform4f(u.uS, R.w / R.W, R.h / R.H, B[0].w / B[0].W, B[0].h / B[0].H);
  const face = smooth(0.75, 0.99, k) * smooth(0, 6, L.el); gl.uniform4f(u.uG, L.ex * (1 - 0.14 * face * (1 - L.night)), L.bl, ry, R.time); gl.uniform4f(u.uH, L.vg + F.vg, F.ca, F.blur, L.ct); gl.uniform3fv(u.uTintL, L.tl); gl.uniform3fv(u.uTintH, L.th); gl.uniform4fv(u.uFl, F.flash); gl.uniform4f(u.uBm, (B[0].w - 0.5) / B[0].W, (B[0].h - 0.5) / B[0].H, L.sa * F.sat, clamp(0.35 + (1 - R.scale) * 0.9, 0, 0.8)); gl.uniform2f(u.uCen, 0.5, 0.52); fsq();
}

/* ================= resolusi dinamis: menjaga frame tetap stabil tanpa mengalokasi ulang ================= */
const DR = { acc: 0, n: 0, good: 0, bad: 0, wait: 0, floor: 0, lock: 0, last: 0 };
function autoScale(ms, on) {
  const s = R.st; s.ms = s.ms * 0.9 + ms * 0.1; DR.acc += ms; DR.n++; if (DR.n < 24) return; const a = DR.acc / DR.n; DR.acc = DR.n = 0; s.fps = 1000 / a; if (!on) return; if (DR.wait > 0) { DR.wait--; return; }
  const min = R.q.min; if (a > 18.4) { DR.good = 0; if (++DR.bad >= 1 && R.scale > min) { if (DR.last && DR.last - a < 0.4 && ++DR.lock > 3) { DR.wait = 40; DR.lock = 0; R.scale = Math.min(1, R.scale + 0.2); DR.last = 0; return; } DR.last = a; R.scale = Math.max(min, R.scale * (a > 26 ? 0.82 : 0.92)); DR.floor = R.scale; } }
  else { DR.bad = 0; DR.lock = 0; DR.last = 0; if (a < 17.4 && R.scale < 1 && ++DR.good >= 8) { DR.good = 0; R.scale = Math.min(1, R.scale * 1.04); } }
}
function guessTier() {
  const g = GPU.name.toLowerCase(), mob = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /mac/i.test(navigator.platform)), mem = navigator.deviceMemory || 4;
  if (mob) { if (/apple/.test(g)) return 2; const ad = /adreno.*?(\d{3})/.exec(g); if (ad) { const n = +ad[1]; return n >= 730 ? 2 : n >= 618 ? 1 : 0; } if (/immortalis|mali-g(7[1-9]|6[1-9]\d|7\d\d)/.test(g)) return mem >= 6 ? 2 : 1; if (/xclipse/.test(g)) return 2; if (/mali|powervr|videocore/.test(g)) return mem >= 6 ? 1 : 0; return 1; }
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 0; if (/nvidia|geforce|rtx|radeon rx|apple m|arc/.test(g)) return 3; if (/intel|uhd|iris|radeon/.test(g)) return 1; return 2;
}
