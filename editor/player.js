// Animation editor, step 1: a timeline player that runs a project's scene pages live.
// A project is a folder with project.json (scenes, storyboard cards, audio placement). Each scene is a web
// page that exposes window.DUR, window.render(t) and window.READY; the player calls render(t) as the playhead moves.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function start(P, BASE) {
const FPS = P.fps, [W, H] = P.size || [1920, 1080];
let acc = 0;
const SCENES = P.scenes.map((s, i) => ({ ...s, i, start: acc, end: (acc += s.frames) }));
const TOTAL = acc, DUR = TOTAL / FPS;
const pct = sec => (sec / DUR * 100) + '%';
const tc = f => { const s = Math.floor(f / FPS); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}:${String(f % FPS).padStart(2, '0')}`; };
const clock = sec => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
const sceneAt = f => SCENES.find(s => f < s.end) || SCENES[SCENES.length - 1];

const state = { frame: 0, playing: false, muted: false, sel: -1 };

// ------------------------------------------------------------------ header


// ------------------------------------------------------------------ stage: one live page per scene, current and neighbours kept loaded
const stage = $('stage'), viewer = $('viewer'), veil = $('veil');
const pages = new Map();   // scene index -> { el, last: frame last drawn, ms: cost of last draw }
function ensure(i) {
  if (i < 0 || i >= SCENES.length || pages.has(i) || !SCENES[i].src) return;
  const s = SCENES[i], f = el('iframe');
  f.width = W; f.height = H; f.title = `Scene ${s.id}`; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
  f.src = BASE + s.src + '/index.html' + (s.q ? '?' + s.q : '');
  f.style.transform = `scale(${stage.clientWidth / W})`;
  stage.append(f); pages.set(i, { el: f, last: -1, ms: 0 });
}
function prune(cur) { for (const [i, p] of pages) if (Math.abs(i - cur) > 1) { p.el.remove(); pages.delete(i); } }
function fit() {
  const cs = getComputedStyle(viewer), w = viewer.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = viewer.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const sw = Math.max(160, Math.min(w, h * W / H));
  stage.style.width = sw + 'px'; stage.style.height = sw * H / W + 'px';
  for (const p of pages.values()) p.el.style.transform = `scale(${sw / W})`;
}
new ResizeObserver(fit).observe(viewer);

let shown = -1;
function draw() {
  const s = sceneAt(state.frame);
  ensure(s.i); ensure(s.i + 1); if (!state.playing) ensure(s.i - 1); prune(s.i);
  const slate = $('slate');
  if (!s.src) {   // a storyboard card with no drafted scene yet: show the card itself
    if (shown !== s.i) {
      for (const q of pages.values()) q.el.classList.remove('on');
      slate.replaceChildren(el('div', 'k', `Scene ${String(s.i + 1).padStart(2, '0')} · not drafted yet`), el('div', 'st', s.style || ''), el('p', '', s.card?.action || 'No action written yet.'), ...(s.card?.captions || []).map(c => el('p', 'cap', c)));
      slate.classList.add('on'); shown = s.i;
    }
    veil.classList.remove('on'); return true;
  }
  slate.classList.remove('on');
  const p = pages.get(s.i), win = p.el.contentWindow;
  let ready = false; try { ready = !!(win && win.READY && typeof win.render === 'function'); } catch { /* page still navigating */ }
  if (ready) {
    if (p.last !== state.frame) {
      const t0 = performance.now();
      try { win.render((state.frame - s.start) / FPS); } catch (e) { console.error(`scene ${s.id}`, e); }
      p.ms = performance.now() - t0; p.last = state.frame;
    }
    if (shown !== s.i) { for (const [i, q] of pages) q.el.classList.toggle('on', i === s.i); shown = s.i; }
  }
  veil.classList.toggle('on', !ready);
  return ready;
}

// ------------------------------------------------------------------ storyboard card
const card = $('card');
function showCard(s) {
  if (state.sel === s.i) return; state.sel = s.i;
  card.replaceChildren();
  card.append(el('div', 'num', `Scene ${String(s.i + 1).padStart(2, '0')} of ${SCENES.length}`), el('h2', '', s.style || s.id));
  const dl = el('dl');
  for (const [k, v] of [['Starts', tc(s.start)], ['Ends', tc(s.end)], ['Length', `${(s.frames / FPS).toFixed(2)} s · ${s.frames} frames`]]) dl.append(el('dt', '', k), el('dd', '', v));
  card.append(dl);
  if (s.card?.action) card.append(el('h3', '', 'Action'), el('p', '', s.card.action));
  if (s.card?.captions?.length) { const ul = el('ul'); for (const c of s.card.captions) ul.append(el('li', 'caption', c)); card.append(el('h3', '', 'Captions'), ul); }
  if (P.shared?.rules?.length) { const ul = el('ul'); for (const r of P.shared.rules) ul.append(el('li', '', r)); card.append(el('h3', '', 'Rules shared by every scene'), ul); }
  if (s.src) { const a = el('a', '', 'Open this scene on its own'); a.href = BASE + s.src + '/index.html' + (s.q ? '?' + s.q : ''); a.target = '_blank'; a.rel = 'noopener'; card.append(el('h3', '', 'Source'), el('p', 'dim', s.src + '/'), a); }
  else card.append(el('h3', '', 'Source'), el('p', 'dim', 'Not drafted yet. The preview shows the storyboard card.'));
  for (const n of laneScenes.children) n.classList.toggle('sel', +n.dataset.i === s.i);
}

// ------------------------------------------------------------------ timeline
const lanes = $('lanes'), laneScenes = $('laneScenes'), playhead = $('playhead');
{
  const step = DUR > 600 ? 60 : DUR > 240 ? 30 : DUR > 90 ? 10 : 5, ruler = $('ruler');
  for (let t = 0; t < DUR; t += step) { const i = el('i'); i.style.left = pct(t); const sp = el('span', '', clock(t)); sp.style.left = pct(t); ruler.append(i, sp); }
  for (const s of SCENES) {
    const d = el('div', 'scene'); d.dataset.i = s.i; d.style.left = pct(s.start / FPS); d.style.width = pct(s.frames / FPS);
    const th = s.thumb ? BASE + s.thumb : s.styleSlug ? `/editor/styles/img/${s.styleSlug}.jpg` : null;
    if (th) d.style.backgroundImage = `url("${th}")`; if (!s.src) d.classList.add('undrafted');
    d.title = `${String(s.i + 1).padStart(2, '0')} · ${s.style || s.id}`;
    d.append(el('b', '', `${String(s.i + 1).padStart(2, '0')} ${s.style || s.id}`)); laneScenes.append(d);
  }
  const clip = (lane, cls, label, at, len) => { const d = el('div', 'clip ' + cls, label); d.style.left = pct(at); d.style.width = pct(Math.min(len, DUR - at)); d.title = `${label} · ${clock(at)}`; $(lane).append(d); };
  for (const m of P.audio?.music || []) clip('laneMusic', 'music', m.label || m.id, m.at, m.out - m.in);
  for (const v of P.audio?.voices || []) for (const c of v.clips) clip('laneVoice', 'voice', v.label || v.id, c.at, c.out - c.in);
  const pts = P.audio?.sea?.points || [], svg = $('seaSvg');
  if (pts.length) {
    svg.setAttribute('viewBox', '0 0 1000 100');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M0 100 ` + pts.map(([t, v]) => `L${(t / DUR * 1000).toFixed(1)} ${(100 - v * 86).toFixed(1)}`).join(' ') + ' L1000 100 Z');
    path.setAttribute('fill', getComputedStyle(document.documentElement).getPropertyValue('--sea')); path.setAttribute('opacity', '.8'); svg.append(path);
  }
  lanes.setAttribute('aria-valuemax', TOTAL - 1);
}
function seekFromPointer(e) { const r = lanes.getBoundingClientRect(); seek(Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * (TOTAL - 1))); }
lanes.addEventListener('pointerdown', e => { lanes.setPointerCapture(e.pointerId); seekFromPointer(e); });
lanes.addEventListener('pointermove', e => { if (lanes.hasPointerCapture(e.pointerId)) seekFromPointer(e); });

// ------------------------------------------------------------------ sound: the project's clips, scheduled against the playhead
let ctx = null, master, musicBus, buffers = null, loading = null, live = [];
const srcList = () => [...new Set([...(P.audio?.music || []), ...(P.audio?.voices || [])].map(c => c.src))];
function loadAudio() {
  if (loading) return loading;
  ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = state.muted ? 0 : 1; master.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.connect(master);
  loading = Promise.all(srcList().map(async src => { const r = await fetch(BASE + src); if (!r.ok) throw new Error(`${src}: ${r.status}`); return [src, await ctx.decodeAudioData(await r.arrayBuffer())]; }))
    .then(list => { buffers = Object.fromEntries(list); });
  return loading;
}
const envAt = (pts, t) => { if (!pts.length) return 0; if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (t - a) / (b - a || 1); } return pts[pts.length - 1][1]; };
function startAudio(t0) {
  stopAudio(); if (!buffers) return null;
  const c0 = ctx.currentTime + 0.06, when = t => c0 + (t - t0);
  const play = (buf, inS, outS, at, gain, fade, dest) => {
    const len = outS - inS; if (at + len <= t0) return;
    const off = Math.max(0, t0 - at), n = ctx.createBufferSource(), g = ctx.createGain(), [fi, fo] = fade || [0, 0];
    n.buffer = buf; n.connect(g); g.connect(dest);
    const lvl = x => gain * Math.min(fi ? clamp(x / fi, 0, 1) ** 2 : 1, fo ? clamp((len - x) / fo, 0, 1) ** 2 : 1);   // x = seconds into the clip
    g.gain.setValueAtTime(lvl(off), when(at + off));
    if (fi && off < fi) for (let k = 1; k <= 8; k++) { const x = off + (fi - off) * k / 8; g.gain.linearRampToValueAtTime(lvl(x), when(at + x)); }
    if (fo) { const a = Math.max(off, len - fo); g.gain.setValueAtTime(lvl(a), when(at + a)); for (let k = 1; k <= 8; k++) { const x = a + (len - a) * k / 8; g.gain.linearRampToValueAtTime(lvl(x), when(at + x)); } }
    n.start(when(at + off), inS + off, len - off); live.push(n);
  };
  const A = P.audio || {}, spans = [];
  for (const m of A.music || []) play(buffers[m.src], m.in, m.out, m.at, m.gain ?? 1, m.fade, musicBus);
  for (const v of A.voices || []) for (const c of v.clips) { play(buffers[v.src], c.in, c.out, c.at, v.gain ?? 1.6, [0.03, 0.08], master); spans.push([c.at - 0.25, c.at + (c.out - c.in) + 0.35]); }
  // music dips under speech
  const duck = A.duck ?? 0.45, inSpan = spans.some(([a, b]) => t0 >= a && t0 < b);
  musicBus.gain.cancelScheduledValues(0); musicBus.gain.setValueAtTime(inSpan ? duck : 1, c0);
  for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
    if (a > t0) { musicBus.gain.setValueAtTime(1, when(a)); musicBus.gain.linearRampToValueAtTime(duck, when(a + 0.2)); }
    if (b > t0 + 0.2) { musicBus.gain.setValueAtTime(duck, when(b - 0.2)); musicBus.gain.linearRampToValueAtTime(1, when(b)); }
  }
  // sea: filtered noise following the project's level curve (a stand-in for the rendered mix's sea)
  const pts = A.sea?.points || [];
  if (pts.length) {
    const nb = ctx.createBuffer(2, ctx.sampleRate * 5, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = nb.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const n = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), g = ctx.createGain(), K = 0.05;
    n.buffer = nb; n.loop = true; lp.type = 'lowpass'; lp.frequency.value = 2200; hp.type = 'highpass'; hp.frequency.value = 200;
    n.connect(hp); hp.connect(lp); lp.connect(g); g.connect(master);
    g.gain.setValueAtTime(envAt(pts, t0) * K, c0);
    for (const [t, v] of pts) if (t > t0) g.gain.linearRampToValueAtTime(v * K, when(t));
    n.start(c0); live.push(n);
  }
  return c0;
}
function stopAudio() { for (const n of live) { try { n.stop(); } catch { /* not started */ } n.disconnect(); } live = []; }

// ------------------------------------------------------------------ transport
const status = $('status');
let clockStart = 0, frameStart = 0, token = 0;   // clockStart: audio-clock time (or performance time in seconds) at frameStart
const now = () => (buffers ? ctx.currentTime : performance.now() / 1000);
function begin() { const c0 = startAudio(state.frame / FPS); frameStart = state.frame; clockStart = c0 ?? now(); }
async function play() {
  if (state.playing) return;
  if (state.frame >= TOTAL - 1) state.frame = 0;
  state.playing = true; ui(); const my = ++token;
  if (!buffers && srcList().length) {
    status.textContent = 'Loading sound…';
    try { await loadAudio(); } catch (e) { console.error(e); status.textContent = 'Sound could not be loaded; playing silent.'; }
    if (my !== token || !state.playing) return;
  }
  if (ctx?.state === 'suspended') await ctx.resume();
  begin();
}
function pause() { if (!state.playing) return; state.playing = false; token++; stopAudio(); ui(); }
function seek(f) { state.frame = clamp(f, 0, TOTAL - 1); if (state.playing) begin(); ui(); }
function ui() {
  const b = $('play'); b.textContent = state.playing ? '⏸' : '▶'; b.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
  const m = $('mute'); m.textContent = state.muted ? 'Sound off' : 'Sound on'; m.setAttribute('aria-pressed', state.muted);
}
$('play').onclick = () => (state.playing ? pause() : play());
$('prev').onclick = () => { const s = sceneAt(state.frame); seek(state.frame - s.start > FPS / 2 || s.i === 0 ? s.start : SCENES[s.i - 1].start); };
$('next').onclick = () => { const s = sceneAt(state.frame); seek(s.i + 1 < SCENES.length ? s.end : TOTAL - 1); };
$('mute').onclick = () => { state.muted = !state.muted; if (master) master.gain.value = state.muted ? 0 : 1; ui(); };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const onButton = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
  const k = e.key;
  if (k === ' ' && !onButton) $('play').click();
  else if (k === 'ArrowLeft') seek(state.frame - (e.shiftKey ? FPS : 1));
  else if (k === 'ArrowRight') seek(state.frame + (e.shiftKey ? FPS : 1));
  else if (k === 'ArrowUp') $('prev').click();
  else if (k === 'ArrowDown') $('next').click();
  else if (k === 'Home') seek(0);
  else if (k === 'End') seek(TOTAL - 1);
  else if (k === 'm' || k === 'M') $('mute').click();
  else return;
  e.preventDefault();
});

// ------------------------------------------------------------------ frame loop
let lastUi = -1, shownMs = 0;
function tick() {
  if (state.playing) {
    const f = frameStart + Math.floor(Math.max(0, now() - clockStart) * FPS + 1e-6);
    if (f >= TOTAL) { state.frame = TOTAL - 1; pause(); } else state.frame = f;
  }
  const ready = draw(), s = sceneAt(state.frame);
  if (lastUi !== state.frame) {
    lastUi = state.frame;
    $('tc').textContent = tc(state.frame); $('frameno').textContent = `frame ${state.frame + 1} / ${TOTAL}`;
    playhead.style.left = (state.frame / Math.max(1, TOTAL - 1) * 100) + '%';
    lanes.setAttribute('aria-valuenow', state.frame); lanes.setAttribute('aria-valuetext', `${tc(state.frame)}, scene ${s.i + 1}`);
    showCard(s);
  }
  const ms = pages.get(s.i)?.ms || 0;
  if (!s.src && shownMs) { shownMs = 0; status.textContent = ''; }
  if (ready && s.src && Math.abs(ms - shownMs) > 1 && status.textContent.indexOf('Loading') !== 0 && status.textContent.indexOf('Sound could') !== 0) {
    shownMs = ms;
    status.textContent = ms > 1000 / FPS * 1.2 ? `This scene draws at about ${Math.max(1, Math.round(1000 / ms))} fps in preview (${Math.round(ms)} ms a frame); sound stays in time.` : '';
  }
  if (buffers && status.textContent === 'Loading sound…') status.textContent = '';
  requestAnimationFrame(tick);
}
const f0 = parseInt(new URLSearchParams(location.search).get('frame'), 10); if (f0 > 0) state.frame = clamp(f0, 0, TOTAL - 1);
fit(); ui(); tick();
window.editor = { state, seek, play, pause, P, SCENES, pages };   // handy from the console and for tests
}
