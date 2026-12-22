// Storyboard view: one card per shot. Edit the action, captions, style and length, reorder, add and delete.
// Every change is saved straight to the project's project.json through the editor server.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pad = n => String(n).padStart(2, '0');

export function start({ P, BASE, PROJECT, pickStyle, styleImage, styleButton, header, link }) {
  const FPS = P.fps, list = $('cards'), status = $('sbStatus');
  P.shared ??= {}; P.shared.rules ??= [];

  // ------------------------------------------------------------ saving
  let timer = 0, saving = false, again = false, lastDeleted = null;
  function save(soon = false) { clearTimeout(timer); status.textContent = 'Saving…'; timer = setTimeout(push, soon ? 0 : 500); }
  async function push() {
    if (saving) { again = true; return; }
    saving = true;
    try {
      const r = await fetch(BASE + 'project.json', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(P) });
      if (!r.ok) throw new Error(await r.text() || r.status);
      status.textContent = 'Saved';
    } catch (e) { status.textContent = `Not saved: ${e.message}. Is the editor server running?`; }
    saving = false; if (again) { again = false; push(); }
    header();
  }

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

  let dragFrom = -1;
  function render() {
    let start = 0;
    list.replaceChildren(...P.scenes.map((s, i) => {
      s.card ??= {}; s.card.captions ??= [];
      const drafted = !!s.src, li = el('li', 'sbcard'), at = start; start += s.frames;
      // picture: drag handle
      const th = el('div', 'sbthumb' + (drafted ? '' : ' undrafted')); th.draggable = true; th.title = 'Drag to reorder';
      const src = s.thumb ? BASE + s.thumb : styleImage(s.styleSlug); if (src) th.style.backgroundImage = `url("${src}")`;
      th.append(el('span', 'sbnum', pad(i + 1)), el('span', 'badge' + (drafted ? '' : ' todo'), drafted ? 'Drafted' : 'Not drafted'));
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
      action.oninput = () => { s.card.action = action.value; save(); }; af.append(el('span', '', 'Action'), action);
      const cf = el('label', 'field'), caps = el('textarea'); caps.rows = 2; caps.value = s.card.captions.join('\n'); caps.placeholder = 'On-screen lines, one per line';
      caps.oninput = () => { s.card.captions = caps.value.split('\n').map(x => x.trim()).filter(Boolean); save(); }; cf.append(el('span', '', 'Captions'), caps);
      // length and tools
      const row = el('div', 'sbrow'), lf = el('label', 'field len'), len = el('input'); len.type = 'number'; len.min = 0.5; len.max = 120; len.step = 0.5; len.value = +(s.frames / FPS).toFixed(2); len.disabled = drafted;
      len.onchange = () => { const v = Math.min(120, Math.max(0.5, parseFloat(len.value) || 0.5)); s.frames = Math.max(1, Math.round(v * FPS)); len.value = +(s.frames / FPS).toFixed(2); save(true); render(); };
      lf.append(el('span', '', 'Seconds'), len);
      const tools = el('div', 'sbtools');
      const btn = (cls, text, label, fn, off) => { const b = el('button', 'btn ' + cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.disabled = !!off; b.onclick = fn; return b; };
      tools.append(btn('left', '←', `Move card ${i + 1} earlier`, () => move(i, i - 1), i === 0), btn('right', '→', `Move card ${i + 1} later`, () => move(i, i + 1), i === P.scenes.length - 1),
        btn('del', 'Delete', `Delete card ${i + 1}`, () => { lastDeleted = { scene: P.scenes.splice(i, 1)[0], i }; undo.hidden = false; render(); save(true); undo.focus(); }, P.scenes.length === 1));
      row.append(lf, tools);
      body.append(sf, af, cf, row);
      const play = el('a', '', 'Open in timeline'); play.href = link(PROJECT, 'timeline', `&frame=${at}`);
      const foot = el('p', 'hint'); foot.append(drafted ? 'Length is set by the drafted scene. ' : '', play); body.append(foot);
      li.append(th, body); return li;
    }));
  }
  render(); status.textContent = '';
  window.storyboard = { P };   // handy from the console and for tests
}
