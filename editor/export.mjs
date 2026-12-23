// Export a project to an MP4: every scene page is drawn frame by frame in a headless browser, the frames are
// encoded with ffmpeg, the project's sound is mixed with ffmpeg from project.json, and the two are joined.
//   start(project, origin)   begin an export; origin is the editor server's own address (the pages are loaded from it)
//   list(project)            the exports of a project: running, done or failed
//   cancel(project)          stop a running export
// Needs on this computer: ffmpeg, and Playwright with its Chromium (`npm install playwright && npx playwright install chromium` in editor/).
// Also runs on its own, with the editor server running:  node editor/export.mjs <project> [http://localhost:4173]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..');
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const jobs = new Map();   // project -> job
const fail = (status, message) => Object.assign(new Error(message), { status });

function run(cmd, args, job, { input } = {}) {   // resolves with stderr; rejects with ffmpeg's last lines
  return new Promise((ok, no) => {
    const p = spawn(cmd, args, { stdio: [input ? 'pipe' : 'ignore', 'ignore', 'pipe'] }); let err = '';
    job?.procs.add(p); p.stderr.on('data', d => { err = (err + d).slice(-20000); });
    p.on('error', e => no(e.code === 'ENOENT' ? fail(503, `${cmd} is not installed on this computer. Install it, then export again.`) : e));
    p.on('close', code => { job?.procs.delete(p); code === 0 ? ok(err) : no(new Error(`${cmd} stopped: ` + err.trim().split('\n').slice(-3).join(' | '))); });
    if (input) input(p);
  });
}
const sceneUrl = (origin, project, s) => {
  if (!s.src) { const q = new URLSearchParams({ dur: s.frames, style: s.style || '', action: s.card?.action || '', captions: (s.card?.captions || []).join('\n') }); return `${origin}/editor/slate.html?${q}`; }
  const q = [s.q, s.params && Object.keys(s.params).length ? 'p=' + encodeURIComponent(JSON.stringify(s.params)) : ''].filter(Boolean).join('&');
  return `${origin}/${project}/${s.src}/index.html${q ? '?' + q : ''}`;
};

// ------------------------------------------------------------------ picture: one segment per scene
async function renderScene(browser, job, P, i, origin, file) {
  const s = P.scenes[i], [W, H] = P.size || [1920, 1080], fps = P.fps;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  try {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(sceneUrl(origin, job.project, s));
    await page.waitForFunction(() => window.READY === true && typeof window.render === 'function', null, { timeout: 90000 })
      .catch(() => { throw new Error(`scene ${i + 1} did not load${errors.length ? ': ' + errors[0] : ''}`); });
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', String(fps), file], job, { input: async ff => {
      ff.stdin.on('error', () => {});   // ffmpeg went away; its exit reports why
      try {
        for (let f = 0; f < s.frames && !job.cancelled; f++) {
          await page.evaluate(t => window.render(t), f / fps).catch(e => { throw new Error(`scene ${i + 1}, frame ${f}: ${String(e.message).split('\n')[0]}`); });
          const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
          if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
          job.frames++;
        }
      } catch (e) { job.sceneError ??= e; }
      ff.stdin.end();
    } }).catch(e => { throw job.sceneError || e; });
    if (job.sceneError) throw job.sceneError;
  } finally { await page.close().catch(() => {}); }
}

// ------------------------------------------------------------------ sound: the same clips, fades, ducking and sea the timeline plays
const n = x => (+x).toFixed(4);
export function mixArgs(P, dir, dur) {
  const A = P.audio || {}, inputs = [], parts = [], music = [], rest = [], spans = [];
  const clip = (src, c, gain, fade, into) => {
    const file = path.join(dir, src); if (!fs.existsSync(file)) return;
    const len = c.out - c.in, [fi, fo] = fade || [0, 0], k = inputs.length / 2; if (!(len > 0) || c.at >= dur) return; inputs.push('-i', file);
    parts.push(`[${k}:a]atrim=start=${n(c.in)}:end=${n(c.out)},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo`
      + (fi ? `,afade=t=in:d=${n(fi)}:curve=qua` : '') + (fo ? `,afade=t=out:st=${n(Math.max(0, len - fo))}:d=${n(fo)}:curve=qua` : '')
      + `,volume=${n(gain)},adelay=${Math.round(Math.max(0, c.at) * 1000)}:all=1[c${k}]`);
    into.push(`[c${k}]`);
  };
  for (const m of A.music || []) clip(m.src, m, m.gain ?? 1, m.fade, music);
  for (const v of A.voices || []) for (const c of v.clips || []) { const before = rest.length; clip(v.src, c, v.gain ?? 1.6, [0.03, 0.08], rest); if (rest.length > before) spans.push([c.at - 0.25, c.at + (c.out - c.in) + 0.35]); }
  const all = [...rest];
  if (music.length) {   // music dips under speech
    const duck = A.duck ?? 0.45, dip = spans.map(([a, b]) => `min(clip((t-${n(a)})/0.2\\,0\\,1)\\,clip((${n(b)}-t)/0.2\\,0\\,1))`);
    const level = dip.length ? `1-${n(1 - duck)}*${dip.reduce((x, y) => `max(${x}\\,${y})`)}` : '1';
    parts.push(`anullsrc=r=48000:cl=stereo,atrim=end=${n(dur)},aformat=sample_fmts=fltp[mbed];[mbed]${music.join('')}amix=inputs=${music.length + 1}:normalize=0,volume='${level}':eval=frame[music]`); all.push('[music]');
  }
  const pts = A.sea?.points || [];
  if (pts.length) {   // filtered noise following the level curve, as in the preview
    let env = n(pts.at(-1)[1]);
    for (let k = pts.length - 1; k > 0; k--) { const [a, va] = pts[k - 1], [b, vb] = pts[k]; env = `if(lt(t\\,${n(b)})\\,${n(va)}+${n(vb - va)}*(t-${n(a)})/${n(b - a || 1)}\\,${env})`; }
    env = `if(lt(t\\,${n(pts[0][0])})\\,${n(pts[0][1])}\\,${env})`;
    parts.push(`anoisesrc=color=white:sample_rate=48000:duration=${n(dur)}:seed=7,highpass=f=200,lowpass=f=2200,volume='0.13*(${env})':eval=frame,aformat=sample_fmts=fltp:channel_layouts=stereo[sea]`); all.push('[sea]');
  }
  if (!all.length) return null;
  // a silent bed the length of the film goes in first: the mix takes its start from its first input, and a delayed clip there would shift everything
  parts.push(`anullsrc=r=48000:cl=stereo,atrim=end=${n(dur)},aformat=sample_fmts=fltp[bed]`);
  parts.push(`[bed]${all.join('')}amix=inputs=${all.length + 1}:normalize=0,apad,atrim=end=${n(dur)}[mix]`);
  return [...inputs, '-filter_complex', parts.join(';'), '-map', '[mix]'];
}
export async function mixSound(job, P, dir, dur, out) {
  const args = mixArgs(P, dir, dur); if (!args) return false;
  const raw = out.replace(/\.wav$/, '-raw.wav');
  await run('ffmpeg', ['-y', '-loglevel', 'error', ...args, '-c:a', 'pcm_s24le', '-ar', '48000', raw], job);
  // two passes to -14 LUFS: measure, then apply one fixed gain so the film's own dynamics are kept
  const target = 'I=-14:TP=-1.5:LRA=11', log = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', raw, '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-'], job);
  let m = null; try { m = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1)); } catch { /* use one pass */ }
  const ok = m && [m.input_i, m.input_tp, m.input_lra, m.input_thresh].every(v => Number.isFinite(+v));
  const af = ok ? `loudnorm=${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true` : `loudnorm=${target}`;
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', af, '-ar', '48000', '-c:a', 'pcm_s24le', out], job);
  fs.rmSync(raw, { force: true }); return true;
}

// ------------------------------------------------------------------ the whole film
async function exportFilm(job, origin) {
  const dir = path.join(ROOT, job.project), P = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8')), fps = P.fps;
  const total = P.scenes.reduce((a, s) => a + s.frames, 0), dur = total / fps, out = path.join(dir, 'out'), seg = path.join(out, 'export-seg');
  job.total = total; fs.rmSync(seg, { recursive: true, force: true }); fs.mkdirSync(seg, { recursive: true });
  let chromium; try { chromium = createRequire(import.meta.url)('playwright').chromium; }
  catch { throw fail(503, 'Export needs Playwright. In a terminal, in the editor folder, run `npm install playwright` and `npx playwright install chromium`, then start the editor server again.'); }
  await run('ffmpeg', ['-version'], job);
  const browser = await chromium.launch().catch(e => { throw fail(503, 'The export browser could not start. Run `npx playwright install chromium` in the editor folder. (' + String(e.message).split('\n')[0] + ')'); });
  job.browser = browser;
  try {
    job.phase = 'picture';
    const files = P.scenes.map((_, i) => path.join(seg, String(i).padStart(3, '0') + '.mp4')); let next = 0;
    const worker = async () => { while (next < P.scenes.length && !job.cancelled && !job.sceneError) { const i = next++; await renderScene(browser, job, P, i, origin, files[i]); } };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(3, Math.floor(os.cpus().length / 2), P.scenes.length)) }, worker));
    if (job.cancelled) throw new Error('Cancelled.');
    job.phase = 'sound';
    const wav = path.join(seg, 'mix.wav'), sound = await mixSound(job, P, dir, dur, wav);
    job.phase = 'joining';
    const list = path.join(seg, 'list.txt'); fs.writeFileSync(list, files.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
    const name = `${job.project}-export.mp4`, tmp = path.join(seg, name);
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, ...(sound ? ['-i', wav] : []), '-map', '0:v', ...(sound ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '256k'] : []),
      '-c:v', 'copy', '-t', n(dur), '-movflags', '+faststart', tmp], job);
    fs.renameSync(tmp, path.join(out, name)); fs.rmSync(seg, { recursive: true, force: true });
    job.file = `out/${name}`; job.bytes = fs.statSync(path.join(out, name)).size; job.sound = sound;
  } finally { await browser.close().catch(() => {}); job.browser = null; }
}

export function start(project, origin) {
  if (!NAME.test(project || '') || !fs.existsSync(path.join(ROOT, project, 'project.json'))) throw fail(404, 'no such project');
  if (jobs.get(project)?.status === 'running') throw fail(409, 'this film is already being exported');
  const job = { project, status: 'running', phase: 'starting', frames: 0, total: 0, startedAt: Date.now(), procs: new Set() };
  jobs.set(project, job);
  exportFilm(job, origin).then(() => { job.status = 'done'; }, e => { job.status = 'error'; job.error = job.cancelled ? 'Cancelled.' : e.message || String(e); }).finally(() => { job.endedAt = Date.now(); });
  return view(job);
}
const view = ({ procs, browser, sceneError, cancelled, ...j }) => j;
export const get = project => { const j = jobs.get(project); return j ? view(j) : null; };
export function cancel(project) { const j = jobs.get(project); if (j?.status === 'running') { j.cancelled = true; for (const p of j.procs) p.kill(); j.browser?.close().catch(() => {}); } return j ? view(j) : null; }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {   // run from a terminal
  const [project, origin = 'http://localhost:4173'] = process.argv.slice(2);
  if (!project) { console.error('usage: node editor/export.mjs <project> [http://localhost:4173]   (with the editor server running)'); process.exit(2); }
  try { start(project, origin); } catch (e) { console.error(e.message); process.exit(1); }
  const t = setInterval(() => { const j = get(project); process.stdout.write(`\r${j.phase} ${j.frames}/${j.total} frames   `);
    if (j.status !== 'running') { clearInterval(t); console.log(j.status === 'done' ? `\n${project}/${j.file} (${(j.bytes / 1e6).toFixed(1)} MB)` : '\n' + j.error); process.exit(j.status === 'done' ? 0 : 1); } }, 1000);
}
