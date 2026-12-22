// Animation editor, local server (no dependencies):  node editor/server.mjs [port]
// Serves this repository so the editor can run each project's scene pages live.
//   /                 the editor (add ?project=<folder> to pick a project; default dear-whoever)
//   /core/*           the small helper library the scene pages import (vendored in editor/vendor/core)
//   /<project>/...    project files: project.json, scenes, audio
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || process.env.PORT || 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.txt': 'text/plain; charset=utf-8' };
function resolve(urlPath) {
  let p = decodeURIComponent(urlPath);
  if (p === '/') p = '/editor/index.html';
  else if (p.startsWith('/core/')) p = '/editor/vendor' + p;
  const file = path.join(ROOT, p);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return null;          // stay inside the repository
  if (p.split('/').some(s => s.startsWith('.') && s.length > 1)) return null;   // no dotfiles (.git, .env)
  return file;
}
http.createServer((req, res) => {
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }); res.end(body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'method not allowed');
  let file; try { file = resolve(new URL(req.url, 'http://x').pathname); } catch { return send(400, 'bad request'); }
  if (!file) return send(403, 'forbidden');
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) { file = path.join(file, 'index.html'); try { st = fs.statSync(file); } catch { err = true; } }
    if (err || !st.isFile()) return send(404, 'not found');
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`editor: http://localhost:${PORT}/`));
