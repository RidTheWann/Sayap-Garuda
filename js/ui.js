'use strict';
/* Antarmuka, kendali, penyimpanan, dan loop utama. */
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('id-ID');
const IKON = {
  kembar: '<path d="M7 21C3 15 3 8 7 3c4 5 4 12 0 18ZM17 21c-4-6-4-13 0-18 4 5 4 12 0 18ZM7 8v13M17 8v13"/>', paruh: '<path d="M3 9c6-5 12-5 18-1-3 2-4 5-5 12-3-5-7-8-13-8ZM9 8.5h.1M4 12c4 0 8 1 11 3"/>',
  angin: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h6a2.5 2.5 0 1 1-2.500 2.500"/>', sisik: '<path d="M12 21C7 18 4 14 4 8l8-5 8 5c0 6-3 10-8 13ZM4 9c4 3 12 3 16 0M7 15c3 2 7 2 10 0"/>',
  magnet: '<path d="M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4ZM5 8h4M15 8h4"/>', roh: '<path d="M4 20c1-9 6-15 16-16-1 9-6 14-13 14M4 20l9-9M20 13v7h-7"/>',
  fajar: '<path d="M12 3v3M4.500 6.500l2 2M19.500 6.500l-2 2M3 15h3M18 15h3M7 15a5 5 0 0 1 10 0M4 19h16"/>', kilat: '<path d="M13 2 5 13h6l-1 9 9-12h-6Z"/>',
};
const UI = {
  touch: matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0, c: {}, pops: [], pi: 0, enq: -1, ft: 0, scr: 'load', from: 'title',
  show(id, v) { const e = $(id === 'boss' ? 'boss' : id); if (e) e.hidden = !v; },
  screen(n) { for (const k of ['title', 'pick', 'over', 'pause', 'sett', 'how']) $(k).hidden = k !== n; this.scr = n; if (n === 'title') { $('hud').hidden = true; const b = G.best; $('rek').hidden = !b; $('rek').textContent = 'Rekor ' + fmt(b); const r = SAVE.run; $('bCont').hidden = !r; if (r) $('bCont').textContent = 'Lanjut babak ' + (r.stage + 1) + ' · ' + fmt(r.score); } if (n === 'over' || n === 'pick') $('hud').hidden = n === 'over'; if (n !== 'play' && n !== 'title') { const f = $(n).querySelector('button'); if (f && !this.touch) f.focus({ preventScroll: true }); } },
  boss(n, f) { if (n) $('bn').textContent = n; $('bh').style.transform = 'scaleX(' + clamp(f, 0, 1).toFixed(3) + ')'; },
  banner(t, s) { const b = $('ban'); b.firstElementChild.textContent = t; b.lastElementChild.textContent = s || ''; b.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none', offset: 0.16 }, { opacity: 1, transform: 'none', offset: 0.78 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 3000, easing: 'cubic-bezier(.2,.7,.2,1)' }); },
  pop(t, c) { const p = this.pops[this.pi = (this.pi + 1) % this.pops.length]; p.textContent = t; p.className = c || ''; for (const q of this.pops) if (q !== p && q.y !== undefined) { q.y -= 30; } p.y = 0; if (p.an) p.an.cancel(); p.an = p.animate([{ opacity: 0, transform: 'translateY(22px) scale(.86)' }, { opacity: 1, transform: 'translateY(0) scale(1.04)', offset: 0.12 }, { opacity: 1, transform: 'translateY(-8px) scale(1)', offset: 0.65 }, { opacity: 0, transform: 'translateY(-46px) scale(1)' }], { duration: c === 'big' ? 2400 : 1250, easing: 'ease-out' }); },
  mult(m) { const e = $('mu'); e.hidden = m < 2; e.textContent = '×' + m; if (m > 1) e.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); },
  hp(h, m) { const e = $('hp'); if (e.children.length !== m) e.innerHTML = '<svg viewBox="0 0 17 26"><path d="M8.500 1C14 7 15 15 8.500 25 2 15 3 7 8.500 1Z"/></svg>'.repeat(m); for (let i = 0; i < m; i++) e.children[i].classList.toggle('on', i < h); e.setAttribute('aria-label', 'Nyawa ' + h + ' dari ' + m); },
  ready(v) { $('st').classList.toggle('siap', v); }, stage() {},
  dash(cd) { const r = $('dr'); r.style.transition = 'none'; r.style.strokeDashoffset = 289; r.getBoundingClientRect(); r.style.transition = 'stroke-dashoffset ' + cd + 's linear'; r.style.strokeDashoffset = 0; },
  hint(t) { const e = $('hin'); e.textContent = t; e.classList.add('on'); clearTimeout(this.ht); this.ht = setTimeout(() => e.classList.remove('on'), 4600); },
  pick(L, got) { $('pickL').innerHTML = L.map((b, i) => `<button data-i="${i}"><svg viewBox="0 0 24 24" aria-hidden="true">${IKON[b.id]}</svg><b>${b.n}</b><span>${b.d}</span><em>Tingkat ${(got[b.id] || 0) + 1} dari ${b.max}</em></button>`).join(''); this.screen('pick'); this.pickAt = performance.now(); },
  over(o) { $('osc').textContent = fmt(o.score); $('obest').textContent = o.nb ? 'Rekor baru!' : 'Rekor ' + fmt(o.best); $('ost').innerHTML = [['Babak', o.stage], ['Jarak', fmt(o.dist) + ' m'], ['Gerbang', o.gates], ['Musuh jatuh', o.kills], ['Naga dikalahkan', o.bosses], ['Kombo tertinggi', '×' + o.mult]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); this.screen('over'); },
  tick(dt) {
    if (G.state === 'play' || G.state === 'pick') { G.disp = Math.abs(G.score - G.disp) < 1 ? G.score : lerp(G.disp, G.score, 1 - Math.exp(-dt * 9)); const s = Math.round(G.disp / 5) * 5; if (s !== this.c.s) { this.c.s = s; $('sc').textContent = fmt(s); } const e = Math.round(P.en); if (e !== this.c.e) { this.c.e = e; $('er').style.strokeDashoffset = 289 * (1 - e / 100); } }
    this.ft += dt; if (this.ft > 0.5) { this.ft = 0; const p = $('pf'), on = G.set.fps; if (p.hidden === on) p.hidden = !on; if (on && !$('hud').hidden) { const s = R.st; p.textContent = Math.round(Math.min(s.fps, 999)) + ' FPS\n' + R.q.name + ' ' + Math.round(R.scale * 100) + '%'; p.title = s.draws + ' draw call, ' + fmt(s.tris) + ' segitiga, CPU ' + s.cpu.toFixed(1) + ' ms'; } autoTier(); }
  },
};
for (const id of ['dr', 'er']) { $(id).style.strokeDasharray = 289; $(id).style.strokeDashoffset = id === 'er' ? 289 : 0; }
for (let i = 0; i < 5; i++) { const p = document.createElement('p'); p.style.top = (i % 3) * 30 + 'px'; $('pops').appendChild(p); UI.pops.push(p); }

/* ---------- simpanan: rekor, pengaturan, dan babak terakhir ---------- */
const KEY = 'sayap-garuda-1', SAVE = { best: 0, set: null, run: null };
const DEF = () => ({ q: 'auto', mu: 0.7, fx: 0.9, se: 1, fps: true, vib: true, calm: matchMedia('(prefers-reduced-motion:reduce)').matches });
function loadSave(hot) { let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* penyimpanan diblokir */ } const h = hot && hot.v === 1 ? hot : null; const s = h || d || {}; SAVE.best = Math.max(+(s.best || 0), +((d && d.best) || 0)) || 0; SAVE.run = s.run && typeof s.run.stage === 'number' ? s.run : null; G.best = SAVE.best; G.first = !SAVE.best; G.set = Object.assign(DEF(), s.set || {}); }
function saveAll() { SAVE.best = G.best; SAVE.set = G.set; const o = { v: 1, best: G.best, set: G.set, run: SAVE.run }; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* tidak apa-apa */ } }
function saveRun() { const got = []; for (const k in U.got) for (let i = 0; i < U.got[k]; i++) got.push(k); SAVE.run = { stage: G.stage, score: Math.round(G.score), got }; saveAll(); }
function clearRun() { SAVE.run = null; saveAll(); }

/* ---------- kendali ---------- */
{
  const cv = $('c'); let id = null, lx = 0, ly = 0, dt0 = 0, dx0 = 0, dy0 = 0, tapT = 0, tapX = 0, tapY = 0, mv = 0;
  cv.addEventListener('pointerdown', e => {
    AU.init(); if (G.state !== 'play') return; if (e.pointerType === 'mouse') { if (e.button === 0) IN.dash = true; else if (e.button === 2) IN.storm = true; return; }
    const now = e.timeStamp; if (now - tapT < 320 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 60) { IN.dash = true; tapT = 0; } if (id === null) { id = e.pointerId; IN.drag = true; lx = e.clientX; ly = e.clientY; dt0 = now; dx0 = lx; dy0 = ly; mv = 0; try { cv.setPointerCapture(id); } catch (x) { /* lepas */ } }
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { if (G.state === 'play') { IN.mouse = true; IN.mx = clamp((e.clientX / innerWidth * 2 - 1) * 1.35, -1, 1); IN.my = clamp(1.12 - e.clientY / innerHeight * 1.30, 0, 1); } return; }
    if (e.pointerId !== id) return; const k = 74 / Math.min(innerWidth, innerHeight, 620) * G.set.se; IN.dx += (e.clientX - lx) * k; IN.dy -= (e.clientY - ly) * k; mv += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly); lx = e.clientX; ly = e.clientY;
  });
  const up = e => { if (e.pointerId !== id) return; const now = e.timeStamp; if (now - dt0 < 240 && mv < 26) { tapT = now; tapX = e.clientX; tapY = e.clientY; } id = null; IN.drag = false; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); addEventListener('contextmenu', e => e.preventDefault());
  $('da').addEventListener('pointerdown', e => { e.preventDefault(); IN.dash = true; }); $('st').addEventListener('pointerdown', e => { e.preventDefault(); IN.storm = true; });
  $('da').addEventListener('click', e => { if (e.detail === 0) IN.dash = true; }); $('st').addEventListener('click', e => { if (e.detail === 0) IN.storm = true; });
  document.addEventListener('touchmove', e => { if (!e.target.closest('.lap')) e.preventDefault(); }, { passive: false }); document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());
  const K = {}, ax = () => { IN.kx = (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0); IN.ky = (K.ArrowUp || K.KeyW ? 1 : 0) - (K.ArrowDown || K.KeyS ? 1 : 0); };
  addEventListener('keydown', e => {
    if (e.target.matches && e.target.matches('input')) return; const c = e.code; if (G.state === 'play') { if (/^Arrow|^Space$/.test(c)) e.preventDefault(); if (!e.repeat) { if (c === 'Space') IN.dash = true; if (c === 'KeyE' || c === 'ShiftLeft' || c === 'ShiftRight') IN.storm = true; if (c === 'KeyP' || c === 'Escape') pause(true); } K[c] = 1; ax(); return; }
    if (e.repeat) return; if (G.state === 'pick' && /^(Digit|Numpad)[1-3]$/.test(c)) pickIt(+c.slice(-1) - 1); if (G.state === 'pause' && (c === 'Escape' || c === 'KeyP') && UI.scr === 'pause') pause(false);
  });
  addEventListener('keyup', e => { K[e.code] = 0; ax(); }); addEventListener('blur', () => { for (const k in K) K[k] = 0; ax(); });
}
let before = 'play';
function pause(v) { if (v && G.state === 'play') { before = 'play'; G.state = 'pause'; UI.screen('pause'); $('hud').hidden = true; AU.pause(true); } else if (!v && G.state === 'pause') { G.state = before; UI.screen('play'); $('hud').hidden = false; AU.pause(false); IN.dx = IN.dy = 0; LP.last = 0; } }
function pickIt(i) { if (performance.now() - (UI.pickAt || 0) < 350) return; choose(i); $('hud').hidden = false; }
const on = (id, f) => $(id).addEventListener('click', e => { AU.init(); AU.sfx('ui'); f(e); });
function syncSet() { const s = G.set; for (const b of $('segQ').children) b.setAttribute('aria-pressed', String(s.q) === b.dataset.q); $('rMu').value = s.mu * 100; $('rFx').value = s.fx * 100; $('rSe').value = s.se * 100; $('tFps').setAttribute('aria-checked', !!s.fps); $('tVib').setAttribute('aria-checked', !!s.vib); $('tCalm').setAttribute('aria-checked', !!s.calm); AU.vol(s.mu, s.fx); }
function wire() {
  on('bPlay', () => startRun(null)); on('bCont', () => startRun(SAVE.run)); on('bAgain', () => startRun(null)); on('bMenu', toTitle); on('pz', () => pause(true)); on('bRes', () => pause(false)); on('bQuit', () => { AU.pause(false); toTitle(); });
  on('bSet', () => { UI.from = 'title'; syncSet(); UI.screen('sett'); }); on('bSet2', () => { UI.from = 'pause'; syncSet(); UI.screen('sett'); }); on('bSetX', () => { saveAll(); UI.screen(UI.from); if (UI.from === 'pause') $('hud').hidden = true; }); on('bHow', () => { const t = UI.touch; $('hw1').textContent = t ? 'Geser jari di mana saja. Tembakan otomatis saat musuh terkunci.' : 'Gerakkan mouse, atau pakai tombol panah / WASD. Tembakan otomatis saat musuh terkunci.'; $('hw2').textContent = t ? 'Ketuk dua kali atau tekan tombol Elak. Garuda berguling dan kebal sesaat.' : 'Klik kiri atau Spasi. Garuda berguling dan kebal sesaat.'; $('hw3').textContent = t ? 'Penuhi energi dengan permata, lalu tekan tombol Badai.' : 'Penuhi energi dengan permata, lalu klik kanan atau tekan E.'; UI.screen('how'); }); on('bHowX', () => UI.screen('title'));
  $('pickL').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { AU.init(); pickIt(+b.dataset.i); } });
  $('segQ').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const q = b.dataset.q; G.set.q = q === 'auto' ? 'auto' : +q; AU.sfx('ui'); syncSet(); setTimeout(() => { setTier(q === 'auto' ? guessTier() : +q); if (q !== 'auto') R.scale = 1; LP.once = true; saveAll(); }, 30); });
  $('rMu').addEventListener('input', e => { G.set.mu = e.target.value / 100; AU.vol(G.set.mu, G.set.fx); }); $('rFx').addEventListener('input', e => { G.set.fx = e.target.value / 100; AU.vol(G.set.mu, G.set.fx); }); $('rFx').addEventListener('change', () => AU.sfx('gate')); $('rSe').addEventListener('input', e => { G.set.se = e.target.value / 100; });
  for (const [i, k] of [['tFps', 'fps'], ['tVib', 'vib'], ['tCalm', 'calm']]) on(i, () => { G.set[k] = !G.set[k]; syncSet(); });
  const fs = document.documentElement; if (!(fs.requestFullscreen || fs.webkitRequestFullscreen)) $('bFull').hidden = true; on('bFull', () => { try { const d = document; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else { const p = (fs.requestFullscreen || fs.webkitRequestFullscreen).call(fs); if (p && p.catch) p.catch(() => { $('bFull').hidden = true; }); } } catch (e) { $('bFull').hidden = true; } });
  $('bRel').addEventListener('click', () => location.reload());
  addEventListener('resize', () => { clearTimeout(UI.rs); UI.rs = setTimeout(() => { if (R.ready && !R.lost) { resize(); LP.once = true; } }, 120); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); AU.pause(true); } else { LP.last = 0; if (G.state !== 'pause') AU.pause(false); } });
  const cv = $('c'); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); R.lost = true; if (G.state === 'play') pause(true); }); cv.addEventListener('webglcontextrestored', async () => { try { initGL(cv); R.rt = null; for (const k in R.tex) R.tex[k] = null; await loadRenderer(cv, R.tier, () => {}); R.lost = false; LP.once = true; } catch (e) { fail(e); } });
}

/* ---------- loop utama ---------- */
const LP = { last: 0, once: false, low: 0, manual: false };
function autoTier() { if (G.set.q !== 'auto' || R.tier === 0 || G.state === 'pause') { LP.low = 0; return; } const f = R.st.fps, bad = R.scale <= R.q.min + 0.03 && f < 46; LP.low = bad ? LP.low + 1 : 0; const calm = G.state !== 'play'; if (LP.low > (calm ? 5 : f < 32 ? 8 : 1e9)) { LP.low = 0; setTier(R.tier - 1); } }
function frame(t) {
  requestAnimationFrame(frame); if (LP.manual) return; if (!LP.last) LP.last = t - 16; const ms = t - LP.last; LP.last = t; if (R.lost || document.hidden) return; if (G.state === 'pause' && !LP.once) return; const dt = clamp(ms / 1000, 0.001, 0.05), a = performance.now();
  if (G.state !== 'pause') update(dt); draw(LP.once && G.state === 'pause' ? 0.0001 : dt * G.ts); LP.once = false; const c = performance.now() - a; R.st.cpu = R.st.cpu * 0.95 + c * 0.05; if (ms < 250) autoScale(ms, G.set.q === 'auto'); UI.tick(dt); AU.wind(G.state === 'pause' ? 0 : 0.05 + 0.10 * smooth(40, 110, P.v), 380 + P.v * 6);
}
function fail(e) { console.error(e); $('load').hidden = true; $('err').hidden = false; $('errT').textContent = gl ? 'Browser gagal menyiapkan mesin grafis. Coba tutup tab lain lalu muat ulang, atau buka lewat Chrome versi terbaru.' : 'Browser ini belum mendukung WebGL 2. Coba buka lewat Chrome, Edge, atau Safari versi terbaru.'; }
async function start(hot) {
  loadSave(hot); wire(); syncSet(); const ps = [...document.querySelectorAll('#emb path.w')], ts = [...document.querySelectorAll('#emb path.t')]; const prog = (p, s) => { const n = Math.round(p * 25); ps.forEach((e, i) => e.classList.toggle('on', (i >> 1) < n)); ts.forEach((e, i) => e.classList.toggle('on', 17 + i < n)); $('ltx').textContent = s; };
  try { const cv = $('c'); if (!initGL(cv)) return fail(new Error('WebGL2 tidak ada')); const tier = G.set.q === 'auto' ? guessTier() : clamp(+G.set.q, 0, 3); await loadRenderer(cv, tier, prog); G.s = 400; toTitle(); for (let i = 0; i < 40; i++) update(0.05); warm(); await new Promise(q => setTimeout(q, 0)); warm(); toTitle(); for (let i = 0; i < 10; i++) update(0.05); $('load').classList.add('off'); setTimeout(() => { $('load').hidden = true; }, 800); requestAnimationFrame(frame); } catch (e) { fail(e); }
}
{ const h = window.claude && window.claude.hot; if (h && h.snapshot) h.snapshot(() => ({ v: 1, best: G.best, set: G.set, run: SAVE.run })); if (h && h.ready) h.ready(d => start(d || {})); else start((h && h.data) || {}); }
