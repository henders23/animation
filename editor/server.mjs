// Animation editor, local server:  node editor/server.mjs [port]   (run `npm install` in editor/ once, for AI drafts)
// Serves this repository so the editor can run each project's scene pages live, and saves storyboard edits.
//   GET  /                       the editor (?project=<folder>&view=storyboard|timeline)
//   GET  /core/*                 the small helper library the scene pages import (vendored in editor/vendor/core)
//   GET  /<project>/...          project files: project.json, scenes, audio
//   GET  /api/projects           the projects in this repository (folders that hold a project.json)
//   POST /api/projects           create a project: { title, style: { slug, name } }
//   PUT  /<project>/project.json save a project file (only an existing project's project.json can be written)
//   POST /api/draft              ask Claude to write the scene for one card: { project, id, note?, problem? } (see draft.mjs)
//   GET  /api/draft?project=     the drafts being written, finished or failed
//   POST /api/draft/cancel       { project, id }      POST /api/draft/restore  { project, id, version }
//   PUT  /<project>/audio/<file> add a sound file to a project (the body is the file)
//   POST /api/export             render the film to <project>/out/<project>-export.mp4 (see export.mjs): { project }
//   GET  /api/export?project=    how the export is going       POST /api/export/cancel  { project }
//   POST /api/thumb              save a card's picture: { project, id, data: "data:image/jpeg;base64,..." }
// It listens on this computer only, and refuses writes that do not come from its own page.
import * as draft from './draft.mjs'; import * as exporter from './export.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || process.env.PORT || 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.txt': 'text/plain; charset=utf-8' };
const RESERVED = new Set(['editor', 'core', 'api', 'node_modules']);
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/, ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
// Scene pages may only load what this server holds. This stops a page sending anything elsewhere; it is not a full sandbox.
const SCENE_CSP = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:; form-action 'none'; base-uri 'none'";
// with ?check=1 a scene page reports its own errors, so the editor can show them and send them back for a fix
const CHECK = `<script>window.__errors=[];addEventListener('error',e=>__errors.push(e.message+(e.lineno?' (line '+e.lineno+')':'')));addEventListener('unhandledrejection',e=>__errors.push(String(e.reason&&e.reason.message||e.reason)))</script>`;
function resolve(urlPath) {
  let p = decodeURIComponent(urlPath);
  if (p === '/') p = '/editor/index.html';
  else if (p.startsWith('/core/')) p = '/editor/vendor' + p;
  const file = path.join(ROOT, p);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return null;          // stay inside the repository
  if (p.split('/').some(s => s.startsWith('.') && s.length > 1)) return null;   // no dotfiles (.git, .env)
  return file;
}
const projectFile = name => path.join(ROOT, name, 'project.json');
function listProjects() {
  const out = [];
  for (const d of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (!d.isDirectory() || !NAME.test(d.name) || RESERVED.has(d.name)) continue;
    try { const p = JSON.parse(fs.readFileSync(projectFile(d.name), 'utf8')); out.push({ name: d.name, title: p.title || d.name, scenes: (p.scenes || []).length }); } catch { /* not a project */ }
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}
function validProject(p) {
  return p && typeof p === 'object' && !Array.isArray(p) && typeof p.title === 'string' && Number.isFinite(p.fps) && p.fps > 0 && Array.isArray(p.scenes)
    && p.scenes.every(s => s && typeof s === 'object' && typeof s.id === 'string' && Number.isInteger(s.frames) && s.frames > 0
      && (s.src === undefined || (typeof s.src === 'string' && !s.src.startsWith('/') && !s.src.split('/').includes('..'))));
}
function writeJson(file, obj) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj, null, 1) + '\n'); fs.renameSync(tmp, file); }
function readBody(req, limit = 2e6) {
  return new Promise((ok, fail) => { let n = 0; const parts = [];
    req.on('data', c => { n += c.length; if (n > limit) { fail(new Error('too large')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { fail(new Error('not JSON')); } }); req.on('error', fail); });
}
const slugify = t => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);

http.createServer(async (req, res) => {
  const send = (code, body, type = 'text/plain; charset=utf-8') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
  const json = (code, obj) => send(code, JSON.stringify(obj), TYPES['.json']);
  let url; try { url = new URL(req.url, 'http://x'); } catch { return send(400, 'bad request'); }
  const write = req.method === 'PUT' || req.method === 'POST';
  if (write) {
    // only this server's own page may write: local host name, same origin, JSON body
    const host = (req.headers.host || '').replace(/:\d+$/, ''), origin = req.headers.origin, type = req.headers['content-type'] || '';
    if (!['localhost', '127.0.0.1'].includes(host) || (origin && origin !== `http://${req.headers.host}`)) return send(403, 'forbidden');
    const au = /^\/([^/]+)\/audio\/([A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(?:wav|mp3|m4a|ogg|flac|aac))$/.exec(url.pathname);
    if (req.method === 'PUT' && au && NAME.test(au[1]) && !RESERVED.has(au[1]) && fs.existsSync(projectFile(au[1])) && /^(audio\/|application\/octet-stream)/.test(type)) {
      const dir = path.join(ROOT, au[1], 'audio'), file = path.join(dir, au[2]), tmp = file + '.part'; fs.mkdirSync(dir, { recursive: true });
      const w = fs.createWriteStream(tmp); let size = 0, bad = false;
      req.on('data', c => { size += c.length; if (size > 4e8 && !bad) { bad = true; req.unpipe(w); w.destroy(); fs.rm(tmp, { force: true }, () => {}); send(413, 'that file is over 400 MB'); req.resume(); } });
      req.pipe(w); w.on('finish', () => { if (bad) return; fs.renameSync(tmp, file); json(201, { src: `audio/${au[2]}`, bytes: size }); }); w.on('error', () => { if (!bad) send(500, 'could not save the file'); });
      return;
    }
    if (!/^application\/json/.test(type)) return send(403, 'forbidden');
    let body; try { body = await readBody(req); } catch (e) { return send(400, e.message); }
    if (req.method === 'POST' && url.pathname === '/api/projects') {
      const title = String(body.title || '').trim().slice(0, 120); if (!title) return send(400, 'a title is needed');
      let base = slugify(title) || 'project', name = base, k = 2;
      while (RESERVED.has(name) || fs.existsSync(path.join(ROOT, name))) name = `${base}-${k++}`;
      const style = body.style && typeof body.style.slug === 'string' ? { slug: body.style.slug.slice(0, 64), name: String(body.style.name || body.style.slug).slice(0, 120) } : null;
      const p = { version: 1, title, fps: 24, size: [1920, 1080], ...(style ? { style } : {}), shared: { rules: [] },
        scenes: [{ id: 's-' + Math.random().toString(36).slice(2, 8), ...(style ? { style: style.name, styleSlug: style.slug } : {}), frames: 120, card: { action: '', captions: [] } }], audio: { music: [], voices: [] } };
      fs.mkdirSync(path.join(ROOT, name)); writeJson(projectFile(name), p);
      return json(201, { name });
    }
    if (req.method === 'POST' && url.pathname.startsWith('/api/draft')) {
      try {
        if (url.pathname === '/api/draft') return json(202, draft.start(body));
        if (url.pathname === '/api/draft/cancel') return json(200, draft.cancel(body.project, body.id) || {});
        if (url.pathname === '/api/draft/forget') { draft.forget(body.project, body.id); return json(200, {}); }
        if (url.pathname === '/api/draft/restore') return json(200, draft.restore(body.project, body.id, body.version));
      } catch (e) { return send(e.status || 500, e.message); }
    }
    if (req.method === 'POST' && url.pathname.startsWith('/api/export')) {
      try {
        if (url.pathname === '/api/export') return json(202, exporter.start(body.project, `http://127.0.0.1:${PORT}`));
        if (url.pathname === '/api/export/cancel') return json(200, exporter.cancel(body.project) || {});
      } catch (e) { return send(e.status || 500, e.message); }
    }
    if (req.method === 'POST' && url.pathname === '/api/thumb') {
      const d = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]{100,400000})$/.exec(body.data || '');
      const dir = NAME.test(body.project || '') && ID.test(body.id || '') && !RESERVED.has(body.project) ? path.join(ROOT, body.project, 'scenes', body.id) : null;
      if (!d || !dir || !fs.existsSync(path.join(dir, 'index.html'))) return send(400, 'bad request');
      fs.writeFileSync(path.join(dir, 'thumb.jpg'), Buffer.from(d[1], 'base64')); return json(200, { thumb: `scenes/${body.id}/thumb.jpg` });
    }
    const m = /^\/([^/]+)\/project\.json$/.exec(url.pathname);
    if (req.method === 'PUT' && m && NAME.test(m[1]) && !RESERVED.has(m[1]) && fs.existsSync(projectFile(m[1]))) {
      if (!validProject(body)) return send(400, 'not a valid project file');
      writeJson(projectFile(m[1]), body); return json(200, { ok: true });
    }
    return send(404, 'not found');
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'method not allowed');
  if (url.pathname === '/api/projects') return json(200, listProjects());
  if (url.pathname === '/api/export') return json(200, exporter.get(url.searchParams.get('project') || '') || {});
  if (url.pathname === '/api/draft') return json(200, { model: draft.MODEL, jobs: draft.list(url.searchParams.get('project') || '') });
  let file; try { file = resolve(url.pathname); } catch { return send(400, 'bad request'); }
  if (!file) return send(403, 'forbidden');
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) { file = path.join(file, 'index.html'); try { st = fs.statSync(file); } catch { err = true; } }
    if (err || !st.isFile()) return send(404, 'not found');
    const head = { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-cache' };
    if (/^\/[^/]+\/scenes\/.*\.html$/.test(url.pathname) || /\/scenes\/[^/]+\/$/.test(url.pathname)) {
      head['content-security-policy'] = SCENE_CSP;
      if (url.searchParams.has('check')) { const html = fs.readFileSync(file, 'utf8'), k = html.search(/<script|<link/i), out = Buffer.from(k < 0 ? CHECK + html : html.slice(0, k) + CHECK + html.slice(k)); head['content-length'] = out.length; res.writeHead(200, head); return res.end(req.method === 'HEAD' ? undefined : out); }
    }
    res.writeHead(200, head);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`editor: http://localhost:${PORT}/`));
