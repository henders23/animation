// Animation editor, timeline view: plays a project's scene pages live, and lets the director adjust a scene's
// declared values with sliders or ask Claude to revise it.
// A project is a folder with project.json (scenes, storyboard cards, audio placement). Each scene is a web
// page that exposes window.DUR, window.render(t) and window.READY; the player calls render(t) as the playhead moves.
import { check, sceneUrl } from '/editor/check.js';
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
  f.src = sceneUrl({ ...P.scenes[i], params: null }, BASE);   // the director's values are applied once the page is ready (see draw)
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
    if (!p.defaults) {   // first sight of this page: note the values it came with, then lay the director's own on top
      p.defaults = {}; const set = P.scenes[s.i].params || {};
      for (const d of Array.isArray(win.PARAMS) ? win.PARAMS : []) { p.defaults[d.id] = d.value; if (d.id in set && typeof set[d.id] === typeof d.value) d.value = set[d.id]; }
    }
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
  if (state.sel === s.i) return; state.sel = s.i; panelFor = -1;
  card.replaceChildren(clipBox);
  card.append(el('div', 'num', `Scene ${String(s.i + 1).padStart(2, '0')} of ${SCENES.length}`), el('h2', '', s.style || s.id));
  const dl = el('dl');
  for (const [k, v] of [['Starts', tc(s.start)], ['Ends', tc(s.end)], ['Length', `${(s.frames / FPS).toFixed(2)} s · ${s.frames} frames`]]) dl.append(el('dt', '', k), el('dd', '', v));
  card.append(dl);
  if (s.src) { const a = el('section', 'adjust'); a.id = 'adjust'; a.append(el('h3', '', 'Adjust'), el('p', 'dim', 'Loading the scene…')); card.append(a); }
  if (P.scenes[s.i].draft) { const r = el('section', 'revise'); r.id = 'revise'; card.append(r); showRevise(); }
  if (s.card?.action) card.append(el('h3', '', 'Action'), el('p', '', s.card.action));
  if (s.card?.captions?.length) { const ul = el('ul'); for (const c of s.card.captions) ul.append(el('li', 'caption', c)); card.append(el('h3', '', 'Captions'), ul); }
  if (P.shared?.rules?.length) { const ul = el('ul'); for (const r of P.shared.rules) ul.append(el('li', '', r)); card.append(el('h3', '', 'Rules shared by every scene'), ul); }
  if (s.src) { const a = el('a', '', 'Open this scene on its own'); a.href = sceneUrl(P.scenes[s.i], BASE); a.target = '_blank'; a.rel = 'noopener'; card.append(el('h3', '', 'Source'), el('p', 'dim', s.src + '/'), a); }
  else card.append(el('h3', '', 'Source'), el('p', 'dim', 'Not drafted yet. The preview shows the storyboard card.'));
  for (const n of laneScenes.children) n.classList.toggle('sel', +n.dataset.i === s.i);
}

// ------------------------------------------------------------------ adjust: the values a scene declares (window.PARAMS), as controls
// Changes are drawn at once, and kept in project.json as scene.params, so they survive reloads and later revisions.
const PROJECT = BASE.replace(/^\/|\/$/g, '');
let saveTimer = 0, saving = Promise.resolve(), panelFor = -1;
const put = () => saving = saving.then(async () => {
  try { const r = await fetch(BASE + 'project.json', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(P) }); if (!r.ok) throw new Error(await r.text() || r.status); }
  catch (e) { $('status').textContent = `Not saved: ${e.message}. Is the editor server running?`; }
});
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(put, 400); };
const post = async (url, body) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(await r.text() || r.status); return r.json(); };
function showAdjust(s) {
  const pg = pages.get(s.i), box = $('adjust'); if (panelFor === s.i || !pg?.defaults || !box) return; panelFor = s.i;
  const raw = P.scenes[s.i], win = pg.el.contentWindow, list = (Array.isArray(win.PARAMS) ? win.PARAMS : []).filter(d => d && typeof d.id === 'string');
  box.replaceChildren(el('h3', '', 'Adjust'));
  if (!list.length) { box.append(el('p', 'dim', 'This scene has no adjustable values. Scenes drafted with AI declare theirs.')); return; }
  const resets = [], all = el('button', 'btn small', 'Reset all'); all.type = 'button';
  const mark = () => { const n = Object.keys(raw.params || {}).length; all.hidden = !n; if (!n) delete raw.params; };
  for (const d of list) {
    const row = el('div', 'param'), id = 'p-' + d.id, lab = el('label', '', d.label || d.id); lab.htmlFor = id;
    const def = pg.defaults[d.id], reset = el('button', 'btn small', '↺'); reset.type = 'button'; reset.title = 'Back to the drafted value'; reset.setAttribute('aria-label', `Reset ${d.label || d.id}`);
    const set = v => { d.value = v; raw.params ??= {}; if (v === def) delete raw.params[d.id]; else raw.params[d.id] = v; reset.hidden = v === def; pg.last = -1; mark(); save(); };
    const inputs = el('div', 'pin'); let show;
    if (typeof def === 'number') {
      const num = el('input'); num.type = 'number'; num.id = id; num.step = d.step || 'any'; if (Number.isFinite(d.min)) num.min = d.min; if (Number.isFinite(d.max)) num.max = d.max;
      let range = null;
      if (Number.isFinite(d.min) && Number.isFinite(d.max)) { range = el('input'); range.type = 'range'; range.min = d.min; range.max = d.max; range.step = d.step || 'any'; range.setAttribute('aria-label', d.label || d.id); range.oninput = () => { num.value = range.value; set(+range.value); }; inputs.append(range); }
      num.oninput = () => { const v = parseFloat(num.value); if (Number.isFinite(v)) { if (range) range.value = v; set(v); } };
      show = v => { num.value = v; if (range) range.value = v; }; inputs.append(num);
    } else {
      const inp = el('input'); inp.id = id; inp.type = d.type === 'color' && /^#[0-9a-f]{6}$/i.test(def) ? 'color' : 'text'; inp.oninput = () => set(inp.value);
      show = v => { inp.value = v; }; inputs.append(inp);
    }
    show(d.value); reset.hidden = d.value === def; reset.onclick = () => { show(def); set(def); };
    resets.push(() => { show(def); d.value = def; reset.hidden = true; });
    inputs.append(reset); row.append(lab, inputs); box.append(row);
  }
  all.onclick = () => { for (const r of resets) r(); delete raw.params; pg.last = -1; mark(); save(); };
  mark(); box.append(all);
}

// ------------------------------------------------------------------ revise: a note to Claude about the scene on screen
let job = null;   // { i, text, error } : one revision at a time from the timeline
const clockOf = ms => { const x = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
function showRevise() {
  const box = $('revise'), i = state.sel; if (!box || !P.scenes[i]?.draft) return;
  box.replaceChildren(el('h3', '', 'Revise with AI'));
  if (job && !job.error) { const o = el('output', '', job.i === i ? job.text : `Scene ${job.i + 1} is being revised…`); o.setAttribute('role', 'status'); box.append(o);
    if (job.i === i) { const c = el('button', 'btn small', 'Cancel'); c.type = 'button'; c.onclick = () => post('/api/draft/cancel', { project: PROJECT, id: P.scenes[i].id }).catch(() => {}); box.append(c); } return; }
  if (job?.error && job.i === i) box.append(el('p', 'drafterr', job.error));
  const note = el('input'); note.type = 'text'; note.maxLength = 1000; note.placeholder = 'e.g. hold the last pose a second longer'; note.setAttribute('aria-label', 'What should change in this scene?');
  const go = el('button', 'btn primary', 'Revise'); go.type = 'button'; go.disabled = true;
  note.oninput = () => { go.disabled = !note.value.trim(); }; note.onkeydown = e => { if (e.key === 'Enter' && note.value.trim()) go.click(); };
  go.onclick = () => revise(i, { note: note.value.trim() });
  const d = P.scenes[i].draft; box.append(note, go, el('p', 'dim small', `Draft ${d.version}${d.latest > d.version ? ' of ' + d.latest : ''}. Your adjustments above are kept. Earlier versions are on the Storyboard.`));
}
async function revise(i, extra, fixing = false) {
  const raw = P.scenes[i], t0 = Date.now(), say = text => { job = { i, text }; showRevise(); };
  try {
    say('Sending the note to Claude…'); clearTimeout(saveTimer); await put();
    await post('/api/draft', { project: PROJECT, id: raw.id, ...extra });
    for (;;) {
      await new Promise(ok => setTimeout(ok, 1500));
      const j = (await (await fetch('/api/draft?project=' + encodeURIComponent(PROJECT))).json()).jobs.find(x => x.id === raw.id);
      if (!j) throw new Error('The editor server lost track of this revision. Try again.');
      if (j.status === 'writing') { const o = $('revise')?.querySelector('output'); job.text = `Claude is ${fixing ? 'fixing a problem in' : 'revising'} this scene… ${j.chars ? j.chars.toLocaleString() + ' characters, ' : 'thinking, '}${clockOf(Date.now() - t0)}`; if (o && state.sel === i) o.textContent = job.text; continue; }
      post('/api/draft/forget', { project: PROJECT, id: raw.id }).catch(() => {});
      if (j.status === 'error') throw new Error(j.error);
      raw.draft = { ...raw.draft, version: j.version, latest: Math.max(...j.versions), model: j.model, at: new Date().toISOString().slice(0, 16) }; break;
    }
    say('Trying the new draft…');
    const { problems, thumb } = await check(raw, BASE, FPS);
    delete raw.draft.problem; if (problems.length) raw.draft.problem = problems.join('\n');
    if (thumb) { try { raw.thumb = (await post('/api/thumb', { project: PROJECT, id: raw.id, data: thumb })).thumb; } catch { /* keep the old picture */ } }
    await put();
    pages.get(i)?.el.remove(); pages.delete(i); shown = -1; if (state.sel === i) { state.sel = -1; lastUi = -1; }   // load the new page
    if (problems.length && !fixing) return revise(i, { problem: raw.draft.problem }, true);
    job = problems.length ? { i, error: 'The new draft has a problem: ' + problems[0] + ' Step back a version on the Storyboard, or revise again.' } : null;
  } catch (e) { job = { i, error: e.message }; }
  showRevise();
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
  const pts = P.audio?.sea?.points || [], svg = $('seaSvg');
  if (pts.length) {
    svg.setAttribute('viewBox', '0 0 1000 100');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M0 100 ` + pts.map(([t, v]) => `L${(t / DUR * 1000).toFixed(1)} ${(100 - v * 86).toFixed(1)}`).join(' ') + ' L1000 100 Z');
    path.setAttribute('fill', getComputedStyle(document.documentElement).getPropertyValue('--sea')); path.setAttribute('opacity', '.8'); svg.append(path);
  }
  lanes.setAttribute('aria-valuemax', TOTAL - 1);
}

// ------------------------------------------------------------------ sound clips: drag to move, select to trim and set the level
// A clip is a stretch (in..out, seconds) of a sound file placed on the film at `at`. Music clips carry their own label, level and
// fades; a voice (one file) can be cut into several clips that share its label and level.
const A = P.audio ??= {}; A.music ??= []; A.voices ??= [];
const clipBox = el('section', 'clipbox'); clipBox.hidden = true;
let selClip = null;   // { kind: 'music' | 'voice', t: the timing object, o: the owner (label, src, gain) }
const allClips = () => [...A.music.map(m => ({ kind: 'music', t: m, o: m })), ...A.voices.flatMap(v => (v.clips || []).map(c => ({ kind: 'voice', t: c, o: v })))];
const soundChanged = () => { drawClips(); save(); if (state.playing) begin(); };
function drawClips() {
  $('laneMusic').replaceChildren(); $('laneVoice').replaceChildren();
  for (const c of allClips()) {
    const { t, o } = c, label = o.label || o.id || o.src, d = el('button', `clip ${c.kind}` + (selClip?.t === t ? ' sel' : ''), label); d.type = 'button';
    d.style.left = pct(t.at); d.style.width = pct(Math.max(0, Math.min(t.out - t.in, DUR - t.at))); d.title = `${label} · starts ${clock(t.at)} · drag to move`;
    d.setAttribute('aria-label', `${c.kind === 'music' ? 'Music' : 'Voice'} clip ${label}, starts at ${t.at.toFixed(2)} seconds. Arrow keys move it.`);
    let drag = null;
    d.addEventListener('pointerdown', e => { e.stopPropagation(); d.setPointerCapture(e.pointerId); drag = { x: e.clientX, at: t.at, moved: false }; });
    d.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) < 3 && !drag.moved) return; drag.moved = true;
      t.at = Math.round(clamp(drag.at + dx / lanes.clientWidth * DUR, 0, DUR - 1 / FPS) * FPS) / FPS; d.style.left = pct(t.at); });
    d.addEventListener('pointerup', () => { const moved = drag?.moved; drag = null; selClip = c; if (moved) soundChanged(); else drawClips(); showClip(); });
    d.addEventListener('keydown', e => { const step = (e.shiftKey ? 1 : 1 / FPS) * (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0); if (!step) return; e.preventDefault(); e.stopPropagation();
      t.at = clamp(Math.round((t.at + step) * FPS) / FPS, 0, DUR - 1 / FPS); selClip = c; soundChanged(); showClip(); $(c.kind === 'music' ? 'laneMusic' : 'laneVoice').querySelector('.sel')?.focus(); });
    $(c.kind === 'music' ? 'laneMusic' : 'laneVoice').append(d);
  }
}
function showClip() {
  clipBox.replaceChildren(); clipBox.hidden = !selClip; if (!selClip) return;
  const { kind, t, o } = selClip, full = buffers?.[o.src]?.duration;
  clipBox.append(el('h3', '', kind === 'music' ? 'Music clip' : 'Voice clip'));
  const field = (label, input) => { const l = el('label', 'param'); l.append(el('span', '', label), input); clipBox.append(l); return input; };
  const num = (label, get, set, { min = 0, max, step = 0.01 } = {}) => { const i = el('input'); i.type = 'number'; i.min = min; if (max != null) i.max = max; i.step = step; i.value = +get().toFixed(3);
    i.onchange = () => { const v = parseFloat(i.value); if (Number.isFinite(v)) set(clamp(v, min, max ?? Infinity)); i.value = +get().toFixed(3); soundChanged(); }; return field(label, i); };
  const name = el('input'); name.type = 'text'; name.maxLength = 60; name.value = o.label || ''; name.oninput = () => { o.label = name.value; drawClips(); save(); }; field('Name', name);
  num('Starts at (seconds into the film)', () => t.at, v => { t.at = v; }, { max: DUR });
  num('Play the file from (seconds)', () => t.in, v => { t.in = Math.min(v, t.out - 0.05); }, { max: full });
  num(`Play the file to (seconds${full ? ', it is ' + full.toFixed(1) + ' long' : ''})`, () => t.out, v => { t.out = Math.max(v, t.in + 0.05); }, { max: full });
  const def = kind === 'music' ? 1 : 1.6, vol = el('input'); vol.type = 'range'; vol.min = 0; vol.max = 2.5; vol.step = 0.05; vol.value = o.gain ?? def;
  const vl = field('Level' + (kind === 'voice' ? ' (all clips of this voice)' : ''), vol); vl.oninput = () => { o.gain = +vol.value; save(); }; vl.onchange = soundChanged;
  if (kind === 'music') { o.fade ??= [0, 0]; num('Fade in (seconds)', () => o.fade[0], v => { o.fade[0] = v; }, { max: 30, step: 0.1 }); num('Fade out (seconds)', () => o.fade[1], v => { o.fade[1] = v; }, { max: 30, step: 0.1 }); }
  const row = el('div', 'pin'), del = el('button', 'btn small', 'Delete clip'), done = el('button', 'btn small', 'Done'); del.type = done.type = 'button';
  del.onclick = () => { if (kind === 'music') A.music.splice(A.music.indexOf(o), 1); else { o.clips.splice(o.clips.indexOf(t), 1); if (!o.clips.length) A.voices.splice(A.voices.indexOf(o), 1); } selClip = null; soundChanged(); showClip(); };
  done.onclick = () => { selClip = null; drawClips(); showClip(); };
  row.append(del, done); clipBox.append(row);
}
{ // add a sound file at the playhead
  const pick = $('soundFile'); let lane = 'music';
  $('addMusic').onclick = () => { lane = 'music'; pick.click(); }; $('addVoice').onclick = () => { lane = 'voice'; pick.click(); };
  pick.onchange = async () => {
    const file = pick.files[0]; pick.value = ''; if (!file) return;
    const ext = (/\.(wav|mp3|m4a|ogg|flac|aac)$/i.exec(file.name) || [])[1];
    if (!ext) { status.textContent = 'That is not a sound file the editor can use (wav, mp3, m4a, ogg, flac or aac).'; return; }
    const name = (file.name.slice(0, -ext.length - 1).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'sound') + '.' + ext.toLowerCase();
    status.textContent = `Adding ${file.name}…`;
    try {
      const r = await fetch(`${BASE}audio/${name}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: file }); if (!r.ok) throw new Error(await r.text() || r.status);
      const { src } = await r.json(), at = Math.round(state.frame) / FPS, label = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
      fetching.delete(src); if (buffers) delete buffers[src];
      if (lane === 'music') { A.music.push({ id: 'm-' + Date.now().toString(36), label, src, in: 0, out: 1, at, gain: 1, fade: [0.02, 0.5] }); selClip = { kind: 'music', t: A.music.at(-1), o: A.music.at(-1) }; }
      else { A.voices.push({ id: 'v-' + Date.now().toString(36), label, src, gain: 1, clips: [{ in: 0, out: 1, at }] }); selClip = { kind: 'voice', t: A.voices.at(-1).clips[0], o: A.voices.at(-1) }; }
      await loadAudio(); selClip.t.out = +buffers[src].duration.toFixed(3);
      status.textContent = ''; soundChanged(); showClip();
    } catch (e) { if (selClip && !buffers?.[selClip.o.src]) { if (lane === 'music') A.music.pop(); else A.voices.pop(); selClip = null; drawClips(); } status.textContent = `Could not add the sound: ${e.message}`; }
  };
}

// ------------------------------------------------------------------ export: the server renders the film to an MP4
{
  const btn = $('export'), out = $('exportStatus'), link = $('exportLink'); let running = false;
  const show = j => {
    running = j.status === 'running'; btn.textContent = running ? 'Cancel export' : 'Export video';
    if (running) { link.hidden = true; out.textContent = j.phase === 'picture' ? `Exporting: ${j.frames.toLocaleString()} of ${j.total.toLocaleString()} frames` : j.phase === 'sound' ? 'Exporting: mixing the sound…' : j.phase === 'joining' ? 'Exporting: joining picture and sound…' : 'Exporting: starting…'; }
    else if (j.status === 'done') { out.textContent = ''; link.hidden = false; link.href = BASE + j.file + '?t=' + j.endedAt; link.download = j.file.split('/').pop(); link.textContent = `Download the film (${j.bytes < 1e6 ? Math.round(j.bytes / 1e3) + ' KB' : (j.bytes / 1e6).toFixed(0) + ' MB'})`; link.title = `${PROJECT}/${j.file}${j.sound ? '' : ' · no sound in this project'}`; }
    else if (j.status === 'error') out.textContent = j.error === 'Cancelled.' ? 'Export cancelled.' : `Export failed: ${j.error}`;
  };
  const watch = async () => { for (;;) { let j; try { j = await (await fetch('/api/export?project=' + encodeURIComponent(PROJECT))).json(); } catch { return; } if (!j.status) return; show(j); if (j.status !== 'running') return; await new Promise(ok => setTimeout(ok, 1000)); } };
  btn.onclick = async () => {
    try { if (running) { await post('/api/export/cancel', { project: PROJECT }); return; } clearTimeout(saveTimer); await put(); show(await post('/api/export', { project: PROJECT })); watch(); }
    catch (e) { out.textContent = `Export failed: ${e.message}`; }
  };
  watch();
}

function seekFromPointer(e) { const r = lanes.getBoundingClientRect(); seek(Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * (TOTAL - 1))); }
lanes.addEventListener('pointerdown', e => { lanes.setPointerCapture(e.pointerId); seekFromPointer(e); });
lanes.addEventListener('pointermove', e => { if (lanes.hasPointerCapture(e.pointerId)) seekFromPointer(e); });

// ------------------------------------------------------------------ sound: the project's clips, scheduled against the playhead
let ctx = null, master, musicBus, buffers = null, live = [];
const fetching = new Map();   // sound file -> promise of its decoded audio
const srcList = () => [...new Set([...(P.audio?.music || []), ...(P.audio?.voices || [])].map(c => c.src))];
function loadAudio() {
  if (!ctx) { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = state.muted ? 0 : 1; master.connect(ctx.destination); musicBus = ctx.createGain(); musicBus.connect(master); }
  const one = src => { if (!fetching.has(src)) fetching.set(src, (async () => { const r = await fetch(BASE + src); if (!r.ok) throw new Error(`${src}: ${r.status}`); (buffers ??= {})[src] = await ctx.decodeAudioData(await r.arrayBuffer()); })().catch(e => { fetching.delete(src); throw e; })); return fetching.get(src); };
  return Promise.all(srcList().map(one)).then(() => { buffers ??= {}; });
}
const envAt = (pts, t) => { if (!pts.length) return 0; if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (t - a) / (b - a || 1); } return pts[pts.length - 1][1]; };
function startAudio(t0) {
  stopAudio(); if (!buffers) return null;
  const c0 = ctx.currentTime + 0.06, when = t => c0 + (t - t0);
  const play = (buf, inS, outS, at, gain, fade, dest) => {
    const len = outS - inS; if (!buf || at + len <= t0) return;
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
  if (srcList().some(src => !buffers?.[src])) {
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
  if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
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
  if (ready && s.src) showAdjust(s);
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
fit(); ui(); drawClips(); tick();
window.editor = { state, seek, play, pause, P, SCENES, pages };   // handy from the console and for tests
}
