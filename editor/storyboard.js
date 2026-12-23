// Storyboard view: one card per shot. Edit the action, captions, style and length, reorder, add and delete,
// and have Claude write the scene for a card (the server's /api/draft does the asking; this page checks what comes back).
// Every change is saved straight to the project's project.json through the editor server.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pad = n => String(n).padStart(2, '0');

export function start({ P, BASE, PROJECT, pickStyle, styleImage, styleButton, header, link }) {
  const FPS = P.fps, list = $('cards'), status = $('sbStatus');
  P.shared ??= {}; P.shared.rules ??= [];

  // ------------------------------------------------------------ saving
  let timer = 0, pending = Promise.resolve(), lastDeleted = null;
  function save(soon = false) { clearTimeout(timer); status.textContent = 'Saving…'; timer = setTimeout(flush, soon ? 0 : 500); }
  function flush() { clearTimeout(timer); return pending = pending.then(put); }   // one save at a time, in order
  async function put() {
    try {
      const r = await fetch(BASE + 'project.json', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(P) });
      if (!r.ok) throw new Error(await r.text() || r.status);
      status.textContent = 'Saved';
    } catch (e) { status.textContent = `Not saved: ${e.message}. Is the editor server running?`; }
    header();
  }
  const post = async (url, body) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(await r.text() || r.status); return r.json(); };

  // ------------------------------------------------------------ project-level fields
  const title = $('sbTitle'); title.value = P.title;
  title.oninput = () => { const v = title.value.trim(); if (v) { P.title = v; save(); } };
  const filmStyle = $('sbStyle');
  const showFilmStyle = () => styleButton(filmStyle, P.style?.slug, P.style?.name, 'Choose a film style…');
  showFilmStyle();
  filmStyle.onclick = async () => {
    const s = await pickStyle(P.style?.slug); if (!s) return;
    P.style = s;
    for (const c of P.scenes) if (!c.src) { c.style = s.name; c.styleSlug = s.slug; }   // drafted scenes keep the style they were made in
    showFilmStyle(); render(); save(true);
  };
  const rules = $('sbRules'); rules.value = P.shared.rules.join('\n');
  rules.oninput = () => { P.shared.rules = rules.value.split('\n').map(s => s.trim()).filter(Boolean); save(); };

  // ------------------------------------------------------------ cards
  const newId = () => { let id; do id = 's-' + Math.random().toString(36).slice(2, 8); while (P.scenes.some(s => s.id === id)); return id; };
  function move(from, to) {
    if (to < 0 || to >= P.scenes.length || to === from) return;
    P.scenes.splice(to, 0, P.scenes.splice(from, 1)[0]); render(); save(true);
    list.children[to]?.querySelector(to > from ? '.right' : '.left')?.focus();
  }
  $('sbAdd').onclick = () => {
    P.scenes.push({ id: newId(), ...(P.style ? { style: P.style.name, styleSlug: P.style.slug } : {}), frames: 5 * FPS, card: { action: '', captions: [] } });
    render(); save(true); const li = list.lastElementChild; li.scrollIntoView({ block: 'center', behavior: 'smooth' }); li.querySelector('textarea').focus();
  };
  const undo = $('sbUndo');
  undo.onclick = () => { if (!lastDeleted) return; P.scenes.splice(Math.min(lastDeleted.i, P.scenes.length), 0, lastDeleted.scene); lastDeleted = null; undo.hidden = true; render(); save(true); };

  // ------------------------------------------------------------ drafts: Claude writes the scene for a card
  const jobs = new Map(), queue = [], fixTried = new Set(), failed = new Map();   // card id -> job / message
  const MAX_AT_ONCE = 3;
  const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
  const canDraft = s => !s.src || !!s.draft;   // scenes made by hand are never overwritten
  async function draft(s, extra = {}) {
    failed.delete(s.id); if (!extra.problem) fixTried.delete(s.id);
    jobs.set(s.id, { id: s.id, status: 'writing', phase: 'starting', chars: 0, startedAt: Date.now() }); renderCard(s.id);
    try { await flush(); jobs.set(s.id, await post('/api/draft', { project: PROJECT, id: s.id, ...extra })); }
    catch (e) { jobs.delete(s.id); failed.set(s.id, e.message); }
    renderCard(s.id); poll();
  }
  function pump() { while (queue.length && [...jobs.values()].filter(j => j.status === 'writing').length < MAX_AT_ONCE) { const s = P.scenes.find(c => c.id === queue.shift()); if (s && !jobs.has(s.id)) draft(s); } }
  let polling = false;
  async function poll() {
    if (polling) return; polling = true;
    try {
      for (;;) {
        const r = await fetch('/api/draft?project=' + encodeURIComponent(PROJECT)); if (!r.ok) break;
        const { jobs: now } = await r.json();
        for (const j of now) {
          const s = P.scenes.find(c => c.id === j.id); jobs.set(j.id, j);
          if (j.status === 'writing') { const o = document.getElementById('job-' + j.id); if (o) o.textContent = progress(j); else if (s) renderCard(j.id); continue; }
          jobs.delete(j.id); post('/api/draft/forget', { project: PROJECT, id: j.id }).catch(() => {});
          if (!s) continue;
          if (j.status === 'error') { failed.set(s.id, j.error); renderCard(s.id); continue; }
          await landed(s, j);
        }
        pump();
        if (![...jobs.values()].some(j => j.status === 'writing') && !queue.length) break;
        await new Promise(ok => setTimeout(ok, 1500));
      }
    } catch { /* the server went away; saving will say so */ }
    polling = false;
  }
  const progress = j => j.phase === 'starting' ? 'Sending the card to Claude…'
    : `Claude is ${j.phase === 'correcting' ? 'correcting the draft' : 'writing this shot'}… ${j.chars ? j.chars.toLocaleString() + ' characters, ' : 'thinking, '}${clock(Date.now() - j.startedAt)}`;

  // a finished draft: point the card at it, run it, keep a picture, and send a problem back once for a fix
  async function landed(s, j) {
    s.src = j.src; s.draft = { version: j.version, latest: Math.max(...j.versions), model: j.model, at: new Date().toISOString().slice(0, 16) };
    renderCard(s.id); await ran(s);
    if (s.draft.problem && !fixTried.has(s.id)) { fixTried.add(s.id); draft(s, { problem: s.draft.problem }); }
  }
  async function ran(s) {
    const { problems, thumb, ms } = await check(s);
    delete s.draft.problem; delete s.draft.slow;
    if (problems.length) s.draft.problem = problems.join('\n');
    if (ms > 60) s.draft.slow = Math.round(ms);
    if (thumb) { try { s.thumb = (await post('/api/thumb', { project: PROJECT, id: s.id, data: thumb })).thumb; } catch { /* keep the style picture */ } }
    save(true); renderCard(s.id);
  }
  // Load the scene out of sight, wait for it, draw a few frames, and report what went wrong (in words Claude can act on).
  function check(s) {
    return new Promise(done => {
      const f = el('iframe', 'probe'); f.width = 1920; f.height = 1080; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.src = `${BASE}${s.src}/index.html?check=1&v=${s.draft?.version || 0}`;
      const t0 = Date.now(), problems = [], finish = (thumb, ms = 0) => { f.remove(); done({ problems: [...new Set(problems)].slice(0, 6), thumb, ms }); };
      const tick = () => {
        let w; try { w = f.contentWindow; void w.READY; } catch { problems.push('the page could not be opened'); return finish(null); }
        const errs = w.__errors || [];
        if (w.READY !== true) {
          if (Date.now() - t0 > (errs.length ? 2500 : 20000)) { problems.push(...errs.map(e => 'error while loading: ' + e), 'window.READY never became true'); return finish(null); }
          return setTimeout(tick, 100);
        }
        const dur = s.frames / FPS, times = [];
        if (typeof w.render !== 'function') { problems.push('window.render is not a function'); return finish(null); }
        if (!(Math.abs(w.DUR - dur) < 0.05)) problems.push(`window.DUR is ${w.DUR} but the shot is ${+dur.toFixed(3)} seconds`);
        if (!Array.isArray(w.PARAMS)) problems.push('window.PARAMS is not an array');
        for (const k of [0, 0.25, 0.75, 1, 0.5]) {
          const t = Math.min(dur * k, dur - 1 / FPS), a = performance.now();
          try { w.render(t); } catch (e) { problems.push(`render(${t.toFixed(2)}) threw: ${e.message}`); }
          times.push(performance.now() - a);
        }
        problems.push(...(w.__errors || []).map(e => 'error: ' + e));
        let thumb = null;
        try {   // the last frame drawn was the middle of the shot
          const c = w.document.getElementById('stage') || w.document.querySelector('canvas'), small = el('canvas'); small.width = 320; small.height = 180;
          const g = small.getContext('2d'); g.drawImage(c, 0, 0, 320, 180);
          const px = g.getImageData(0, 0, 320, 180).data; let lo = 255, hi = 0;
          for (let k = 0; k < px.length; k += 16) { const v = (px[k] + px[k + 1] + px[k + 2]) / 3; if (v < lo) lo = v; if (v > hi) hi = v; }
          if (hi - lo < 6) problems.push('the picture is one flat colour at the middle of the shot: nothing is being drawn on the canvas');
          else thumb = small.toDataURL('image/jpeg', 0.82);
        } catch (e) { problems.push('the canvas could not be read: ' + e.message); }
        finish(thumb, times.sort((a, b) => a - b)[2]);
      };
      f.addEventListener('load', () => setTimeout(tick, 50), { once: true });
      document.body.append(f);
    });
  }

  // the live scene, playing in the card's picture
  function previewButton(s, th, i) {
    const b = el('button', 'btn playbtn', '▶'); b.type = 'button'; b.setAttribute('aria-label', `Play card ${i + 1} here`); b.title = 'Play here';
    b.onclick = () => {
      const old = th.querySelector('iframe'); if (old) { old.remove(); b.textContent = '▶'; b.setAttribute('aria-label', `Play card ${i + 1} here`); return; }
      const f = el('iframe'); f.width = 1920; f.height = 1080; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.src = `${BASE}${s.src}/index.html?${s.q ? s.q + '&' : ''}v=${s.draft?.version || 0}`; f.style.transform = `scale(${th.clientWidth / 1920})`;
      th.prepend(f); b.textContent = '■'; b.setAttribute('aria-label', `Stop card ${i + 1}`);
      let t0 = 0; const dur = s.frames / FPS;
      const step = now => { if (!f.isConnected) return; const w = f.contentWindow;
        try { if (w.READY === true) { t0 ||= now; w.render(Math.floor(((now - t0) / 1000 % dur) * FPS) / FPS); } } catch { /* shown by the check */ }
        requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    return b;
  }

  function draftBox(s, i, job) {
    const box = el('div', 'draftbox'); if (!canDraft(s)) return box;
    const button = (cls, text, fn, off, label) => { const b = el('button', 'btn ' + cls, text); b.type = 'button'; b.disabled = !!off; b.onclick = fn; if (label) { b.title = label; b.setAttribute('aria-label', label); } return b; };
    if (job?.status === 'writing') {
      const o = el('output', 'jobline', progress(job)); o.id = 'job-' + s.id; o.setAttribute('role', 'status');
      box.append(o, button('', 'Cancel', () => post('/api/draft/cancel', { project: PROJECT, id: s.id }).catch(() => {}), false, `Stop drafting card ${i + 1}`));
      return box;
    }
    if (queue.includes(s.id)) { box.append(el('span', 'jobline', 'Waiting for its turn…')); return box; }
    if (failed.has(s.id)) box.append(el('p', 'drafterr', failed.get(s.id)));
    if (!s.src) {
      const go = button('primary draftgo', 'Draft with AI', () => draft(s), !(s.card.action || '').trim(), `Draft card ${i + 1} with AI`);
      box.append(go, el('span', 'dim small', s.styleSlug ? 'Claude writes the scene from this card. It takes a few minutes.' : 'Choose a style first, or Claude will pick one.'));
      return box;
    }
    const d = s.draft;
    if (d.problem) { box.append(el('p', 'drafterr', 'This draft has a problem: ' + d.problem.split('\n')[0]), button('primary', 'Ask AI to fix it', () => { fixTried.add(s.id); draft(s, { problem: d.problem }); })); }
    else if (d.slow) box.append(el('p', 'dim small', `This scene takes about ${d.slow} ms a frame here, so it may not preview at full speed.`));
    const nf = el('label', 'field'), note = el('input'); note.type = 'text'; note.maxLength = 1000; note.placeholder = 'e.g. make the boat smaller and slow the wave';
    nf.append(el('span', '', 'What should change?'), note);
    const revise = button('primary', 'Revise', () => draft(s, { note: note.value.trim() }), true, `Revise card ${i + 1} with this note`);
    note.oninput = () => { revise.disabled = !note.value.trim(); }; note.onkeydown = e => { if (e.key === 'Enter' && note.value.trim()) revise.click(); };
    const row = el('div', 'draftrow');
    const go = async v => { try { const r = await post('/api/draft/restore', { project: PROJECT, id: s.id, version: v }); d.version = r.version; d.latest = Math.max(...r.versions); await ran(s); } catch (e) { failed.set(s.id, e.message); renderCard(s.id); } };
    row.append(revise, button('', 'New take', () => { if (confirm('Write this shot again from the card? The current draft is kept as an earlier version.')) draft(s); }, false, `Write card ${i + 1} again from scratch`),
      el('span', 'grow'), button('', '‹', () => go(d.version - 1), d.version <= 1, 'Earlier version'), el('span', 'dim small', `${d.version} of ${d.latest || d.version}`), button('', '›', () => go(d.version + 1), d.version >= (d.latest || d.version), 'Later version'));
    box.append(nf, row);
    return box;
  }
  const draftAll = $('sbDraftAll');
  const waiting = () => P.scenes.filter(c => !c.src && (c.card?.action || '').trim() && !jobs.has(c.id) && !queue.includes(c.id));
  function showDraftAll() { const n = waiting().length; draftAll.hidden = n < 2; draftAll.textContent = `Draft all ${n}`; }
  draftAll.onclick = () => {
    const todo = waiting(); if (!todo.length || !confirm(`Ask Claude to draft ${todo.length} cards? They are written ${MAX_AT_ONCE} at a time and each takes a few minutes.`)) return;
    queue.push(...todo.map(c => c.id)); render(); pump(); poll();
  };

  let dragFrom = -1;
  const startOf = i => P.scenes.slice(0, i).reduce((n, c) => n + c.frames, 0);
  function render() { list.replaceChildren(...P.scenes.map(build)); showDraftAll(); }
  function renderCard(id) { const i = P.scenes.findIndex(c => c.id === id); if (i >= 0 && list.children[i]) list.replaceChild(build(P.scenes[i], i), list.children[i]); showDraftAll(); }
  function build(s, i) {
      s.card ??= {}; s.card.captions ??= [];
      const drafted = !!s.src, li = el('li', 'sbcard'), at = startOf(i), job = jobs.get(s.id), writing = job?.status === 'writing';
      // picture: drag handle
      const th = el('div', 'sbthumb' + (drafted ? '' : ' undrafted')); th.draggable = true; th.title = 'Drag to reorder';
      const src = s.thumb ? BASE + s.thumb + (s.draft ? '?v=' + s.draft.version : '') : styleImage(s.styleSlug); if (src) th.style.backgroundImage = `url("${src}")`;
      th.append(el('span', 'sbnum', pad(i + 1)), el('span', 'badge' + (drafted ? '' : ' todo'), writing ? 'Writing…' : s.draft ? `Draft ${s.draft.version}` : drafted ? 'Drafted' : 'Not drafted'));
      if (drafted) th.append(previewButton(s, th, i));
      th.addEventListener('dragstart', e => { dragFrom = i; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); });
      th.addEventListener('dragend', () => { dragFrom = -1; for (const c of list.children) c.classList.remove('dragging', 'drop'); });
      li.addEventListener('dragover', e => { if (dragFrom < 0) return; e.preventDefault(); li.classList.toggle('drop', dragFrom !== i); });
      li.addEventListener('dragleave', () => li.classList.remove('drop'));
      li.addEventListener('drop', e => { e.preventDefault(); const f = dragFrom; dragFrom = -1; move(f, i); });

      const body = el('div', 'sbbody');
      // style
      const sf = el('div', 'field'), sb = el('button', 'btn stylebtn'); sb.type = 'button'; styleButton(sb, s.styleSlug, s.style);
      sb.setAttribute('aria-label', `Style of card ${i + 1}: ${s.style || 'none'}. Change`);
      sb.onclick = async () => { const st = await pickStyle(s.styleSlug); if (!st) return; s.style = st.name; s.styleSlug = st.slug; render(); save(true); list.children[i]?.querySelector('.stylebtn')?.focus(); };
      sf.append(el('span', '', 'Style'), sb);
      // action and captions
      const af = el('label', 'field'), action = el('textarea'); action.rows = 3; action.value = s.card.action || ''; action.placeholder = 'What happens in this shot?';
      action.oninput = () => { s.card.action = action.value; save(); const d = li.querySelector('.draftgo'); if (d) d.disabled = !action.value.trim(); showDraftAll(); }; af.append(el('span', '', 'Action'), action);
      const cf = el('label', 'field'), caps = el('textarea'); caps.rows = 2; caps.value = s.card.captions.join('\n'); caps.placeholder = 'On-screen lines, one per line';
      caps.oninput = () => { s.card.captions = caps.value.split('\n').map(x => x.trim()).filter(Boolean); save(); }; cf.append(el('span', '', 'Captions'), caps);
      // length and tools
      const row = el('div', 'sbrow'), lf = el('label', 'field len'), len = el('input'); len.type = 'number'; len.min = 0.5; len.max = 120; len.step = 0.5; len.value = +(s.frames / FPS).toFixed(2); len.disabled = drafted;
      len.onchange = () => { const v = Math.min(120, Math.max(0.5, parseFloat(len.value) || 0.5)); s.frames = Math.max(1, Math.round(v * FPS)); len.value = +(s.frames / FPS).toFixed(2); save(true); render(); };
      lf.append(el('span', '', 'Seconds'), len);
      const tools = el('div', 'sbtools');
      const btn = (cls, text, label, fn, off) => { const b = el('button', 'btn ' + cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.disabled = !!off; b.onclick = fn; return b; };
      tools.append(btn('left', '←', `Move card ${i + 1} earlier`, () => move(i, i - 1), i === 0), btn('right', '→', `Move card ${i + 1} later`, () => move(i, i + 1), i === P.scenes.length - 1),
        btn('del', 'Delete', `Delete card ${i + 1}`, () => { if (writing) post('/api/draft/cancel', { project: PROJECT, id: s.id }).catch(() => {}); lastDeleted = { scene: P.scenes.splice(i, 1)[0], i }; undo.hidden = false; render(); save(true); undo.focus(); }, P.scenes.length === 1));
      row.append(lf, tools);
      body.append(sf, af, cf, row, draftBox(s, i, job));
      const play = el('a', '', 'Open in timeline'); play.href = link(PROJECT, 'timeline', `&frame=${at}`);
      const foot = el('p', 'hint'); foot.append(drafted ? 'Length is set by the drafted scene. ' : '', play); body.append(foot);
      li.append(th, body); return li;
  }
  render(); status.textContent = '';
  poll();
  window.storyboard = { P, jobs, check };   // handy from the console and for tests
}
