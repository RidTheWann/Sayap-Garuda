'use strict';
/* Musik gamelan dan efek suara, semuanya disintesis saat loading. Tidak ada file audio. */
const AU = {
  ctx: null, b: {}, m: 0, int: 0, mu: 0.7, fx: 0.9, on: false, last: {}, step: 0, next: 0, timer: 0, wantM: 0,
  SL: [0, 240, 480, 720, 960], PL: [0, 120, 270, 670, 790],
  MEL: [[0, 2, 3, 2, 4, 3, 2, 0, 2, 3, 5, 4, 3, 2, 1, 0], [0, 3, 2, 3, 4, 5, 4, 3, 5, 7, 5, 4, 3, 2, 1, 2], [3, 2, 0, 2, 3, 4, 5, 4, 7, 5, 4, 3, 2, 3, 1, 0]],
  MEB: [[0, 1, 0, 3, 4, 3, 1, 0, 5, 4, 3, 4, 3, 1, 0, 1], [5, 4, 3, 4, 5, 6, 5, 3, 4, 3, 1, 3, 4, 3, 1, 0]],
  hz(d, pel) { const S = pel ? this.PL : this.SL, o = Math.floor(d / 5); return Math.pow(2, o + S[mod(d, 5)] / 1200); },
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; let c; try { c = this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return; }
    const SR = 24000, mk = (n, d, f) => { const N = (SR * d) | 0, b = c.createBuffer(1, N, SR), a = b.getChannelData(0); let z = 0; for (let i = 0; i < N; i++) a[i] = z = f(i / SR, z, i / N); this.b[n] = b; };
    const S = Math.sin, E = Math.exp, rn = () => Math.random() * 2 - 1, part = (F, A, D) => t => { let v = 0; for (let i = 0; i < F.length; i++) v += A[i] * E(-t / D[i]) * S(TAU * F[i] * t); return v * Math.min(1, t * 900); };
    const sar = part([440, 440 * 2.76, 440 * 5.4, 440 * 8.93, 441.6], [0.5, 0.2, 0.09, 0.04, 0.25], [0.85, 0.32, 0.12, 0.05, 0.8]); mk('saron', 1.7, t => sar(t) * 0.8);
    const bon = part([440, 440 * 1.52, 440 * 2.9, 440 * 4.13], [0.55, 0.22, 0.12, 0.06], [0.34, 0.20, 0.10, 0.05]); mk('bonang', 0.8, t => bon(t) * 0.9);
    const gg = part([62, 62.9, 62 * 1.49, 62 * 2.03, 62 * 2.76, 62 * 3.7], [0.5, 0.42, 0.22, 0.2, 0.09, 0.05], [2.6, 2.4, 1.4, 1.1, 0.6, 0.3]); mk('gong', 5, t => gg(t) * Math.min(1, t * 60) * 0.85);
    mk('dung', 0.4, t => S(TAU * (78 * t + 9 * (1 - E(-t * 22)))) * E(-t * 9) * 0.95 + rn() * E(-t * 90) * 0.2); mk('tak', 0.12, t => (S(TAU * 910 * t) * 0.4 + rn() * 0.6) * E(-t * 55)); mk('bedug', 1.0, t => (S(TAU * (46 * t + 5 * (1 - E(-t * 16)))) * E(-t * 4.6) + rn() * E(-t * 45) * 0.25) * 0.95);
    let h1 = 0; mk('ceng', 0.28, t => { const n = rn(), y = n - h1; h1 = n; return y * E(-t * 19) * 0.34 + S(TAU * 5230 * t) * S(TAU * 3370 * t) * E(-t * 24) * 0.16; });
    let lp = 0; mk('boom', 1.3, t => { const k = 0.02 + 0.34 * E(-t * 6); lp += (rn() - lp) * k; return clamp(lp * 2.6 * E(-t * 3.1) + S(TAU * (38 * t + 5 * (1 - E(-t * 14)))) * E(-t * 4) * 0.8, -1, 1); });
    let w1 = 0, w2 = 0; mk('whoosh', 0.75, (t, z, u) => { const f = 0.04 + 0.30 * S(Math.PI * Math.min(u * 1.25, 1)) ** 2; w1 += (rn() - w1) * f; w2 += (w1 - w2) * 0.03; return (w1 - w2) * S(Math.PI * u) ** 1.5 * 1.7; });
    let s1 = 0, s2 = 0; mk('splash', 1.6, t => { s1 += (rn() - s1) * (0.10 + 0.5 * E(-t * 3)); s2 += (s1 - s2) * 0.025; return (s1 - s2) * Math.min(1, t * 30) * E(-t * 2.7) * 1.8; });
    let r1 = 0, r2 = 0, ph = 0; mk('roar', 2.4, (t, z, u) => { const f = 62 + 34 * S(Math.PI * Math.min(u * 1.5, 1)) + 7 * S(TAU * 21 * t) + 9 * rn(); ph += f / SR; const saw = (ph % 1) * 2 - 1, x = saw * 0.7 + rn() * 0.55 * (0.5 + 0.5 * S(TAU * 33 * t)), g = 0.055 + 0.075 * S(Math.PI * u); r1 += g * (x - r1 - 0.35 * r2); r2 += g * r1; return Math.tanh((r1 * 2.2 + x * 0.12) * 2.2) * Math.min(1, t * 9) * Math.min(1, (1 - u) * 3.2) * 0.85; });
    mk('spit', 0.35, t => (S(TAU * (520 * t - 560 * t * t)) * 0.5 + rn() * 0.35) * E(-t * 11) * Math.min(1, t * 120)); mk('shoot', 0.13, t => (S(TAU * (1250 * t - 3300 * t * t)) * 0.45 + rn() * 0.16) * E(-t * 32)); mk('laser', 2.3, (t, z, u) => { const q = (t * 92) % 1 * 2 - 1, q2 = (t * 93.7) % 1 * 2 - 1; return Math.tanh((q + q2 + S(TAU * 740 * t + 3 * S(TAU * 31 * t)) * 0.6 + rn() * 0.35)) * Math.min(1, t * 25) * Math.min(1, (1 - u) * 9) * 0.42; });
    mk('charge', 1.25, (t, z, u) => (S(TAU * (190 * t + 330 * t * t)) * 0.4 + S(TAU * (381 * t + 660 * t * t)) * 0.2) * u * 0.8); let n1 = 0; mk('noise', 3, () => { n1 += (rn() - n1) * 0.5; return n1; });
    const M = this.M = c.createDynamicsCompressor(); M.threshold.value = -14; M.ratio.value = 5; M.attack.value = 0.004; M.release.value = 0.2; M.connect(c.destination); const G1 = v => { const g = c.createGain(); g.gain.value = v; g.connect(M); return g; }; this.gM = G1(this.mu * 0.55); this.gF = G1(this.fx * 0.8);
    const dl = c.createDelay(1), fb = c.createGain(), lf = c.createBiquadFilter(); dl.delayTime.value = 0.31; fb.gain.value = 0.36; lf.type = 'lowpass'; lf.frequency.value = 2600; dl.connect(lf); lf.connect(fb); fb.connect(dl); lf.connect(this.gM); this.dl = c.createGain(); this.dl.gain.value = 0.32; this.dl.connect(dl);
    /* angin */
    const wn = c.createBufferSource(); wn.buffer = this.b.noise; wn.loop = true; const wf = this.wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 480; wf.Q.value = 0.6; const wg = this.wg = c.createGain(); wg.gain.value = 0; wn.connect(wf); wf.connect(wg); wg.connect(this.gF); wn.start();
    /* alas dengung */
    const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 420; this.pf = pf; this.pg = c.createGain(); this.pg.gain.value = 0; pf.connect(this.pg); this.pg.connect(this.gM); this.po = [1, 1.5, 2.005].map((k, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 73.4 * k; g.gain.value = [0.34, 0.2, 0.12][i]; o.connect(g); g.connect(pf); o.start(); return o; });
    this.on = true; this.next = c.currentTime + 0.1; this.timer = setInterval(() => this.seq(), 40);
  },
  play(n, v, rate = 1, at = 0, out, pan, snd) { const c = this.ctx; if (!this.on || v <= 0.002 || c.state !== 'running') return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.b[n]; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); let t = g; if (pan && c.createStereoPanner) { t = c.createStereoPanner(); t.pan.value = pan; g.connect(t); } t.connect(out || this.gF); if (snd) t.connect(this.dl); s.start(at || 0); },
  bass(f, v, at, d) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.setValueAtTime(900, at); l.frequency.exponentialRampToValueAtTime(140, at + d); g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.001, at + d); o.connect(l); l.connect(g); g.connect(this.gM); o.start(at); o.stop(at + d + 0.02); },
  suling(f, v, at, d) { const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sine'; o2.type = 'triangle'; o.frequency.setValueAtTime(f * 0.97, at); o.frequency.exponentialRampToValueAtTime(f, at + 0.07); o2.frequency.value = f * 2; g2.gain.value = 0.13; l.frequency.value = 5.3; lg.gain.value = f * 0.011; l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v, at + 0.07); g.gain.setValueAtTime(v * 0.85, at + d * 0.7); g.gain.linearRampToValueAtTime(0.0001, at + d); o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.gM); g.connect(this.dl); for (const x of [o, o2, l]) { x.start(at); x.stop(at + d + 0.05); } },
  mood(m) { this.wantM = m; },
  seq() {
    const c = this.ctx; if (!this.on || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.16) {
      if (this.step % 16 === 0 && this.m !== this.wantM) { this.m = this.wantM; if (this.m === 3) this.step = 0; const f = this.m === 3 ? 69.3 : 73.4; this.po.forEach((o, i) => o.frequency.setTargetAtTime(f * [1, 1.5, 2.005][i], c.currentTime, 0.4)); }
      const m = this.m, t = this.next, s = this.step % 64, bar = Math.floor(this.step / 64), q = s >> 2, pel = m === 3, busy = m === 1 && (EN.some(e => e.on && e.ty !== 'ranjau')) ? 1 : 0; this.int = lerp(this.int, m === 3 ? 1 : m === 1 ? 0.5 + 0.35 * busy : 0, 0.12); const I = this.int, R0 = pel ? 0.63 : 0.667, mel = pel ? this.MEB[bar % 2] : this.MEL[bar % 3], n = mel[q], out = this.gM;
      if (s === 0) this.play('gong', 0.75, pel ? 0.94 : 1, t, out); if (s === 32) this.play('gong', 0.42, 1.5, t, out); if (m && (s === 16 || s === 48)) this.play('gong', 0.24, 2.0, t, out);
      if (s % 4 === 0) { this.play('saron', m === 0 ? 0.36 : 0.42, R0 * this.hz(n, pel), t, out, 0, 1); if (m !== 0) this.play('saron', 0.17, R0 * 2 * this.hz(n, pel), t + 0.003, out, -0.3); }
      if (s % 4 === 2 && (m === 0 ? s % 8 === 2 : true)) this.play('saron', m === 0 ? 0.15 : 0.19, R0 * 2 * this.hz(mel[(q + 1) % 16], pel), t, out, 0.3, 1);
      /* kotekan: dua pola yang saling mengisi */
      if (m) { const a = [1, 0, 1, 1, 0, 1, 1, 0][s % 8], v = 0.11 + 0.13 * I; if (a) this.play('bonang', v, R0 * 2 * this.hz(n + (s & 1), pel), t, out, -0.45); if (!a || s % 8 === 3) this.play('bonang', v * 0.9, R0 * 2 * this.hz(n + 2 - (s & 1), pel), t, out, 0.45);
        const kd = pel ? 'D.tD.tDtD.tDDtDt' : 'D..tD.t.D.tDt.Dt', k = kd[s % 16]; if (k === 'D') this.play('dung', 0.34 + 0.2 * I, 1 + (s % 8 === 6 ? 0.3 : 0), t, out); else if (k === 't') this.play('tak', 0.13 + 0.1 * I, 1, t, out, 0.2);
        if (I > 0.62) { if (s % 2 === 0) this.play('ceng', 0.16 * I * (s % 4 === 2 ? 1.3 : 0.7), 1, t, out, 0.25); if (s % 16 === 0 || pel && s % 16 === 10) this.play('bedug', 0.75 * I, pel ? 1 : 1.1, t, out); if (pel && s >= 56) this.play('bedug', 0.4 + (s - 56) * 0.04, 1.5, t, out); if (s % 2 === 0) this.bass((pel ? 69.3 : 73.4) * (q % 8 > 5 ? (pel ? 1.06 : 0.89) : 1), 0.20 * I, t, 0.17); } }
      if (m < 3 && s % 32 === 8 && (m === 0 || bar % 2 === 1)) { let u = t; const ph = [[4, 5, 7, 5, 4], [7, 5, 4, 3, 4], [5, 4, 3, 2, 0]][(bar + (s >> 5)) % 3]; ph.forEach((d, i) => { const L = [0.32, 0.32, 0.75, 0.32, 1.25][i] * (m ? 0.8 : 1.2); this.suling(440 * R0 * 2 * this.hz(d, 0) * 0.5, m ? 0.075 : 0.085, u, L * 1.04); u += L; }); }
      this.pg.gain.setTargetAtTime([0.12, 0.08, 0.08, 0.16][m], t, 0.8); this.pf.frequency.setTargetAtTime(m === 3 ? 620 : 380, t, 0.8); const bpm = [92, 126, 126, 142][m]; this.next += 60 / bpm / 4; this.step++;
    }
  },
  sfx(n, v = 1, a = 0) {
    if (!this.on) return; const t = performance.now(), gap = { shoot: 70, tick: 60, boom: 45, spit: 60, gem: 30, graze: 60 }[n] || 0; if (gap && t - (this.last[n] || 0) < gap) return; this.last[n] = t; const r = Math.random, c = this.ctx.currentTime, R0 = 0.667;
    switch (n) {
      case 'shoot': this.play('shoot', 0.10, 0.92 + r() * 0.16); break; case 'tick': this.play('bonang', 0.10, 2.3 + r() * 0.9); break; case 'graze': this.play('bonang', 0.22, 3.1); break;
      case 'gem': this.play('saron', 0.20, R0 * 2 * this.hz(a, 0), 0, null, 0, 1); break; case 'gate': for (let i = 0; i < 5; i++) this.play('saron', 0.28 * v, R0 * 2 * this.hz([0, 2, 3, 5, 7][i] + (a > 1 ? Math.min(a - 1, 4) : 0), 0), c + i * 0.055, null, 0, 1); this.play('whoosh', 0.6 * v, 0.9); this.play('gong', 0.4 * v, 1.5); break;
      case 'near': this.play('whoosh', 0.75, 1.25 + r() * 0.2, 0, null, a * 0.8); break; case 'dash': this.play('whoosh', 0.8 * v, 1.0); break; case 'boom': this.play('boom', 0.75 * v, 0.85 + r() * 0.4); break; case 'splash': this.play('splash', 0.9 * v, 0.8 + r() * 0.2); break; case 'roar': this.play('roar', 0.9 * v, 0.85 + r() * 0.1); break;
      case 'spit': this.play('spit', 0.42 * v, 0.85 + r() * 0.3); break; case 'laser': this.play('laser', 0.6); break; case 'charge': this.play('charge', 0.55); break; case 'hurt': this.play('bedug', 1, 1.15); this.play('boom', 0.6, 1.5); this.play('gong', 0.5, 0.77); break; case 'shield': this.play('gong', 0.6, 3.1); this.play('bonang', 0.4, 2.2); break;
      case 'fall': this.play('whoosh', 0.9, 0.5); this.play('gong', 0.8, 0.7); break; case 'ready': for (let i = 0; i < 3; i++) this.play('saron', 0.24 * v, R0 * 4 * this.hz([0, 2, 4][i], 0), c + i * 0.08, null, 0, 1); break; case 'storm': this.play('whoosh', 1, 0.6); this.play('boom', 0.9, 0.7); this.play('gong', 0.8, 1); for (let i = 0; i < 7; i++) this.play('saron', 0.2, R0 * 2 * this.hz(i, 0), c + 0.1 + i * 0.045, null, 0, 1); break; case 'ui': this.play('tak', 0.5, 1); this.play('bonang', 0.18, 1.6); break;
    }
  },
  wind(v, hi) { if (!this.on) return; const c = this.ctx.currentTime; this.wg.gain.setTargetAtTime(v, c, 0.15); this.wf.frequency.setTargetAtTime(hi, c, 0.2); },
  vol(mu, fx) { this.mu = mu; this.fx = fx; if (this.on) { this.gM.gain.setTargetAtTime(mu * 0.55, this.ctx.currentTime, 0.05); this.gF.gain.setTargetAtTime(fx * 0.8, this.ctx.currentTime, 0.05); } },
  pause(p) { if (!this.ctx) return; if (p) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); },
};
