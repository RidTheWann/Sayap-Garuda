'use strict';
/* Sayap Garuda: matematika, noise, dan pembantu WebGL2. Tanpa library luar. */

const TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const mod = (a, n) => ((a % n) + n) % n;

function RNG(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------- noise di CPU (hanya untuk membentuk geometri saat loading) ---------- */
const PERM = new Uint8Array(512);
{
  const r = RNG(1945), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
function grad3(h, x, y, z) {
  h &= 15;
  const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  x -= xi; y -= yi; z -= zi;
  const X = xi & 255, Y = yi & 255, Z = zi & 255;
  const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
  const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  return lerp(
    lerp(lerp(grad3(PERM[AA], x, y, z), grad3(PERM[BA], x - 1, y, z), u),
      lerp(grad3(PERM[AB], x, y - 1, z), grad3(PERM[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad3(PERM[AA + 1], x, y, z - 1), grad3(PERM[BA + 1], x - 1, y, z - 1), u),
      lerp(grad3(PERM[AB + 1], x, y - 1, z - 1), grad3(PERM[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
function fbm3(x, y, z, o) {
  let a = 0.5, s = 0;
  for (let i = 0; i < o; i++) { s += a * noise3(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return s;
}

/* ---------- matriks 4x4 kolom-mayor, selalu menulis ke array yang sudah ada ---------- */
const M4 = {
  mul(o, a, b) {
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return o;
  },
  persp(o, fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2); o.fill(0);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  ortho(o, l, r, b, t, n, f) {
    o.fill(0);
    o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
    o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
    return o;
  },
  /* basis: r,u kanan & atas, f arah pandang */
  view(o, e, r, u, f) {
    o[0] = r[0]; o[4] = r[1]; o[8] = r[2]; o[12] = -(r[0] * e[0] + r[1] * e[1] + r[2] * e[2]);
    o[1] = u[0]; o[5] = u[1]; o[9] = u[2]; o[13] = -(u[0] * e[0] + u[1] * e[1] + u[2] * e[2]);
    o[2] = -f[0]; o[6] = -f[1]; o[10] = -f[2]; o[14] = f[0] * e[0] + f[1] * e[1] + f[2] * e[2];
    o[3] = 0; o[7] = 0; o[11] = 0; o[15] = 1;
    return o;
  },
};
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const cross3 = (o, a, b) => {
  const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
  o[0] = x; o[1] = y; o[2] = z; return o;
};

/* ---------- WebGL2 ---------- */
let gl = null;
const GPU = { hdr: 0, hdrFmt: 0, hdrType: 0, maxSamples: 0, aniso: null, par: null, name: '', ok: true };

function initGL(canvas) {
  gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false, desynchronized: false,
  });
  if (!gl) return false;
  const f = gl.getExtension('EXT_color_buffer_float');
  const h = gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');
  GPU.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  GPU.par = gl.getExtension('KHR_parallel_shader_compile');
  const d = gl.getExtension('WEBGL_debug_renderer_info');
  GPU.name = String(gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  /* pilih format HDR termurah yang benar-benar bisa dirender perangkat ini */
  const tryFmt = (i, fm, ty) => {
    const t = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, i, 4, 4, 0, fm, ty, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t);
    return ok;
  };
  GPU.half = (f || h) && tryFmt(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT);
  if (f && tryFmt(gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT)) { GPU.hdr = gl.R11F_G11F_B10F; GPU.hdrFmt = gl.RGB; GPU.hdrType = gl.HALF_FLOAT; }
  else if (GPU.half) { GPU.hdr = gl.RGBA16F; GPU.hdrFmt = gl.RGBA; GPU.hdrType = gl.HALF_FLOAT; }
  else { GPU.hdr = gl.RGBA8; GPU.hdrFmt = gl.RGBA; GPU.hdrType = gl.UNSIGNED_BYTE; GPU.ok = false; }
  const s = gl.getInternalformatParameter(gl.RENDERBUFFER, GPU.hdr, gl.SAMPLES);
  GPU.maxSamples = s && s.length ? s[0] : 0;
  while (gl.getError()) { /* bersihkan */ }
  return true;
}

/* Kompilasi shader paralel: semua program dikirim dulu, statusnya baru ditanya belakangan. */
const PROGS = [];
function program(name, vs, fs, defs) {
  const head = '#version 300 es\n' + (defs || '').split(' ').filter(Boolean).map(d => '#define ' + d.replace('=', ' ') + '\n').join('');
  const mk = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, head + src); gl.compileShader(s); return s; };
  const p = gl.createProgram(), v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  const P = { p, v, f, name, u: {}, ready: false };
  PROGS.push(P);
  return P;
}
function progDone(P) {
  return !GPU.par || gl.getProgramParameter(P.p, GPU.par.COMPLETION_STATUS_KHR);
}
const TEXUNIT = { uMat: 0, uNoise: 1, uWat: 2, uShadow: 3, uSky: 4, uSky2: 5, uRefl: 6, uShal: 7, uLeaf: 8, uSpine: 9, uSrc: 10, uBloom: 11, uRays: 12, uVol: 13 };
function progFinish(P) {
  if (P.ready) return;
  const p = P.p;
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    const log = [gl.getShaderInfoLog(P.v), gl.getShaderInfoLog(P.f), gl.getProgramInfoLog(p)].filter(Boolean).join('\n');
    throw new Error('Shader ' + P.name + ': ' + log);
  }
  gl.useProgram(p);
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i); if (!a) continue;
    const l = gl.getUniformLocation(p, a.name); if (!l) continue;
    P.u[a.name.replace('[0]', '')] = l;
    if (a.name in TEXUNIT) gl.uniform1i(l, TEXUNIT[a.name]);
  }
  for (const [b, i] of [['Frame', 0], ['View', 1]]) {
    const k = gl.getUniformBlockIndex(p, b);
    if (k !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, k, i);
  }
  gl.deleteShader(P.v); gl.deleteShader(P.f);
  P.ready = true;
}

function tex2D(w, h, ifmt, fmt, type, o = {}) {
  const t = gl.createTexture(), T = o.array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, t);
  const lv = o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
  if (o.array) gl.texStorage3D(T, lv, ifmt, w, h, o.array); else gl.texStorage2D(T, lv, ifmt, w, h);
  gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, o.near ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, o.near ? gl.NEAREST : o.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  const wr = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(T, gl.TEXTURE_WRAP_T, wr);
  if (o.aniso && GPU.aniso) gl.texParameterf(T, GPU.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.aniso, gl.getParameter(GPU.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  t.w = w; t.h = h; t.levels = lv;
  return t;
}
function fbo(tex, depth, layer) {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  if (tex) { if (layer !== undefined) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, layer); else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); }
  if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  return f;
}
function rbo(w, h, fmt, samples) {
  const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r);
  if (samples > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h);
  return r;
}
