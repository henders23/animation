// Animation editor shell: loads the project, fills the header, owns the style picker and the new-project dialog,
// then starts one view. Each view is its own page load (?view=storyboard|timeline), so a view always starts from the saved file.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const qs = new URLSearchParams(location.search);
const link = (project, view, extra = '') => `/?project=${encodeURIComponent(project)}&view=${view}${extra}`;

// ---------------------------------------------------------------- style catalogue and picker
let catalog = [];
try { catalog = await (await fetch('/editor/styles/catalog.json')).json(); } catch { /* picker shows nothing */ }
const styleBySlug = slug => catalog.find(s => s.slug === slug) || null;
const styleImage = slug => { const s = styleBySlug(slug); return s?.image ? '/editor/styles/' + s.image : null; };
function styleButton(btn, slug, name, empty = 'Choose a style…') {   // fills a button with a style's picture and name
  btn.replaceChildren(); const src = styleImage(slug);
  if (src) { const i = el('img'); i.src = src; i.alt = ''; btn.append(i); }
  btn.append(el('span', '', name || styleBySlug(slug)?.name || empty));
}
const dlg = $('styleDlg'), grid = $('styleGrid'), search = $('styleSearch'), cat = $('styleCat');
let pickDone = null, pickCurrent = null;
cat.append(new Option('All categories', ''), ...[...new Set(catalog.map(s => s.category))].sort().map(c => new Option(c, c)));
function fillGrid() {
  const q = search.value.trim().toLowerCase(), c = cat.value;
  const list = catalog.filter(s => (!c || s.category === c) && (!q || [s.name, s.category, s.summary, ...(s.uses || [])].join(' ').toLowerCase().includes(q)));
  grid.replaceChildren(...list.map(s => {
    const b = el('button', 'tile'); b.type = 'button'; b.setAttribute('aria-pressed', s.slug === pickCurrent);
    const i = el('img'); i.loading = 'lazy'; i.alt = ''; if (s.image) i.src = '/editor/styles/' + s.image;
    const d = el('div'); d.append(el('b', '', s.name), el('small', '', s.category), el('p', '', s.summary));
    b.append(i, d); b.onclick = () => { const done = pickDone; pickDone = null; dlg.close(); done?.({ slug: s.slug, name: s.name }); };
    return b;
  }));
  $('styleCount').textContent = list.length === catalog.length ? `${catalog.length} styles` : `${list.length} of ${catalog.length} styles`;
}
search.oninput = fillGrid; cat.onchange = fillGrid;
dlg.addEventListener('close', () => { const done = pickDone; pickDone = null; done?.(null); });
/** Opens the gallery; resolves to { slug, name } or null if closed. */
function pickStyle(currentSlug) {
  return new Promise(done => { pickDone = done; pickCurrent = currentSlug || null; search.value = ''; cat.value = ''; fillGrid(); dlg.showModal(); search.focus();
    grid.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' }); });
}

// ---------------------------------------------------------------- projects
let projects = [];
try { const r = await fetch('/api/projects'); if (r.ok) projects = await r.json(); } catch { /* served without the editor server: no list, no saving */ }
const PROJECT = qs.get('project') || (projects.find(p => p.name === 'dear-whoever') || projects[0])?.name || 'dear-whoever';
const VIEW = qs.get('view') === 'timeline' ? 'timeline' : 'storyboard';
const BASE = `/${PROJECT}/`;

const sel = $('projectSel');
sel.append(...projects.map(p => new Option(p.title, p.name)));
if (!projects.some(p => p.name === PROJECT)) sel.append(new Option(PROJECT, PROJECT));
sel.value = PROJECT; sel.onchange = () => { location.href = link(sel.value, VIEW); };

{ // new project: a title and a film style, then straight to its storyboard
  const nd = $('newDlg'), nb = $('newStyle'); let chosen = null;
  $('newProject').onclick = () => { chosen = null; $('newTitle').value = ''; $('newError').textContent = ''; styleButton(nb, null, null); nd.showModal(); $('newTitle').focus(); };
  nb.onclick = async () => { const s = await pickStyle(chosen?.slug); if (s) { chosen = s; styleButton(nb, s.slug, s.name); } };
  $('newForm').addEventListener('submit', async e => {
    if (e.submitter?.value !== 'create') return;
    e.preventDefault();
    const title = $('newTitle').value.trim(); if (!title) return;
    try {
      const r = await fetch('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, style: chosen }) });
      if (!r.ok) throw new Error(await r.text());
      location.href = link((await r.json()).name, 'storyboard');
    } catch (err) { $('newError').textContent = `Could not create the project: ${err.message}`; }
  });
}

// ---------------------------------------------------------------- load the project and start the view
let P;
try { const r = await fetch(BASE + 'project.json', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); P = await r.json(); }
catch (e) { $('title').textContent = `Could not load project “${PROJECT}”`; $('meta').textContent = `No readable project.json in /${PROJECT}/ (${e.message}).`; throw e; }

const clock = sec => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
function header() {
  const frames = P.scenes.reduce((n, s) => n + s.frames, 0), drafted = P.scenes.filter(s => s.src).length;
  document.title = `${P.title} · Animation editor`; $('title').textContent = P.title;
  $('meta').textContent = `${P.scenes.length} ${P.scenes.length === 1 ? 'card' : 'cards'} · ${drafted} drafted · ${clock(frames / P.fps)} · ${P.fps} fps`;
}
header();
for (const [id, v] of [['tabStoryboard', 'storyboard'], ['tabTimeline', 'timeline']]) { const a = $(id); a.href = link(PROJECT, v); if (v === VIEW) a.setAttribute('aria-current', 'page'); }

const ctx = { P, BASE, PROJECT, pickStyle, styleBySlug, styleImage, styleButton, header, link };
if (VIEW === 'timeline') { $('viewTimeline').hidden = false; (await import('/editor/player.js')).start(P, BASE); }
else { $('viewStoryboard').hidden = false; (await import('/editor/storyboard.js')).start(ctx); }
