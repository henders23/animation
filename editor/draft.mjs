// Drafting scenes with Claude: one storyboard card in, one self-contained scene page out.
// The editor server calls this; nothing here runs in the browser.
//   start({ project, id, note, problem })  begin a draft (or a revision) of one card; returns the job
//   list(project)                          the jobs of a project: writing, done or failed
//   cancel(project, id)                    stop a draft that is being written
//   restore(project, id, version)          make an earlier version the current one
// Sign-in comes from the environment: `ant auth login`, or ANTHROPIC_API_KEY. No key is stored by the editor.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..');
export const MODEL = process.env.EDITOR_MODEL || 'claude-opus-5-6';
const NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const jobs = new Map();   // "project/id" -> job

// ------------------------------------------------------------------ what every scene page must be
const CONTRACT = `You write single shots for a short animated film. Each shot is one self-contained web page. A film editor loads the page in an iframe and drives it frame by frame while the director scrubs and plays; later the same page is rendered headlessly, frame by frame, into the finished video. You are given the storyboard card for one shot, the visual style it must be made in, and the rest of the storyboard for continuity. Write that shot.

What the director wants from you is a shot that reads clearly, moves well and looks like its style at the first viewing. A simpler picture that is well staged and well timed is worth more than an ambitious one that is muddy, slow or broken. The style guide describes whole productions; this is one shot a few seconds long, so use the parts of it that serve this action.

# The page

Reply with one file, index.html, in a single \`\`\`html code block. Everything lives in that file.

- The picture is 1920×1080. Draw on one canvas: <canvas id="stage" width="1920" height="1080">, with html and body at margin 0 and overflow hidden. Canvas 2D (with as many offscreen canvases as you like) or WebGL both work; create a WebGL context with preserveDrawingBuffer: true, because the editor reads the canvas for thumbnails and for export.
- One <script type="module">. It may import from '/core/lib.js' (its source is below). It may load the bundled fonts with <link rel="stylesheet" href="/core/fonts/fonts.css">: Fredoka (500, 600, 700), IM Fell English (regular, italic), Lilita One, ZCOOL KuaiLe. Otherwise use system font stacks. Nothing else exists: the page runs offline, so no other imports, images, network requests or storage, and it never reaches outside its own window (no parent, top or opener). All art is drawn by your code.
- window.DUR = the shot's length in seconds, exactly as given on the card.
- window.render = t => { ... } draws the whole frame for time t, in seconds from 0 to DUR. The picture must depend on t alone, because the editor scrubs to any frame in any order and the exporter may render frames in parallel: no state carried from one call to the next, no clocks, no requestAnimationFrame, no Math.random (use mulberry(seed) or hash() from the library for anything random). Build anything costly that does not change with time once, at load, and reuse it.
- Set window.READY = true when the page can draw: after the fonts you use have loaded (await document.fonts.load(...) for each face) and after you have called render(0) once.
- Speed matters for the preview: aim for a frame in under about 30 ms. Prefer pre-rendered layers and simple compositing to per-pixel work every frame.

# Editable parameters

After the draft, the director adjusts the shot with sliders and text boxes instead of asking for code changes. So expose the things someone would most want to change as named parameters: every caption's text, the key timings, the position and size of the main subject, the main colours. Six to fourteen is about right. Use this exact form so the editor can read and override them:

const PARAMS = [
  { id: 'caption1', label: 'First caption', type: 'text', value: 'Dear whoever finds this' },
  { id: 'bottleX', label: 'Bottle position, across', type: 'number', value: 960, min: 0, max: 1920, step: 1 },
  { id: 'riseAt', label: 'Sun starts to rise (seconds)', type: 'number', value: 1.2, min: 0, max: 5, step: 0.05 },
  { id: 'sky', label: 'Sky colour', type: 'color', value: '#1b2a4a' },
];
const over = JSON.parse(new URLSearchParams(location.search).get('p') || '{}');
for (const d of PARAMS) if (d.id in over) d.value = over[d.id];
const P = id => PARAMS.find(d => d.id === id).value;
window.PARAMS = PARAMS;

Read values through P('id') inside render, so that when the editor changes a value and calls render again the picture changes. If a layer you built at load depends on a parameter, rebuild it inside render when that value has changed. A cache keyed on parameter values is fine; it is not state, because the same t and the same values still give the same picture. Colours are #rrggbb. Labels are plain words a non-programmer understands.

# The card

- The action is what must be seen to happen, in order, within the length. Stage it so the eye knows where to look; give the main action room and time, with a clear beginning, a change, and a hold at the end.
- Captions are on-screen lines. Draw each one inside the picture in the style's own type treatment, timed so it can be read (roughly 0.3 s per word, never under 1.5 s), at least 90 px from every edge, and not on top of the main action. Where the style guide's caption timing differs, use the longer hold.
- The shared rules apply to every shot of the film: recurring characters, colours, how shots join. Follow them over the style guide where they differ.
- The neighbouring cards tell you what the audience sees just before and just after. Let the first and last half-second hand over cleanly: where a rule or the cards call for a match between shots, start or end on it. The first shot of a film opens on a picture that already reads, not on an empty frame, and the last shot ends on a hold.

# The style guide

Follow its picture-making: what the style is and is not, materials and rendering, colour, type, motion, camera. Leave out its sound and production sections. Where it names helper functions, engines or files, those are not available here: write a small version of what this shot needs inside the page.

# When you are asked to change a draft

You are given the current page and either the director's note or a problem the editor found when it ran the page. Change what is asked and keep the rest as it is, including parameter ids, so the director's adjustments survive. Reply with the whole file again.`;

let systemText;
function system() {
  if (!systemText) systemText = CONTRACT + '\n\n# /core/lib.js\n\n```js\n' + fs.readFileSync(path.join(HERE, 'vendor/core/lib.js'), 'utf8') + '\n```';
  return systemText;
}

const secs = (frames, fps) => +(frames / fps).toFixed(3);
function cardText(P, i) {
  const s = P.scenes[i], fps = P.fps, lines = [];
  lines.push(`Film: "${P.title}", ${P.size?.[0] || 1920}×${P.size?.[1] || 1080}, ${fps} frames a second, ${P.scenes.length} shots.`);
  if (P.shared?.rules?.length) lines.push('', 'Rules shared by every shot:', ...P.shared.rules.map(r => '- ' + r));
  lines.push('', 'The storyboard:');
  P.scenes.forEach((c, k) => {
    const near = Math.abs(k - i) <= 1, action = (c.card?.action || '(no action written)').replace(/\s+/g, ' ');
    lines.push(`${k + 1}. ${k === i ? 'THIS SHOT. ' : ''}${c.style || 'no style'}, ${secs(c.frames, fps)} s. ${near ? action : action.slice(0, 200)}`);
    if (near && c.card?.captions?.length) lines.push('   Captions: ' + c.card.captions.map(x => `"${x}"`).join(' / '));
  });
  lines.push('', `Write shot ${i + 1}.`, `Style: ${s.style || 'your choice, to suit the action'}`, `Length: ${secs(s.frames, fps)} seconds (${s.frames} frames). window.DUR = ${secs(s.frames, fps)}.`,
    'Action: ' + (s.card?.action || '').trim(),
    s.card?.captions?.length ? 'Captions, in order:\n' + s.card.captions.map(x => `- "${x}"`).join('\n') : 'Captions: none. Put no words on screen.');
  return lines.join('\n');
}

// ------------------------------------------------------------------ checking what came back
function extract(text) {
  const blocks = [...text.matchAll(/```(?:html)?[ \t]*\n([\s\S]*?)\n```/g)].map(m => m[1]).filter(b => /<canvas/i.test(b));
  if (blocks.length) return blocks.sort((a, b) => b.length - a.length)[0];
  const t = text.trim(); return /^<!doctype html|^<html/i.test(t) ? t : null;
}
// A reading of the page, not a sandbox: it catches the ways a page could reach outside itself, so they can be sent back for a rewrite.
const LINT = [
  [/window\.(?:parent|top|opener)\b|(?<![.\w$])(?:parent|top|opener)\s*[.[]|frameElement/, 'reaches outside its own window (parent, top or opener)'],
  [/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts/, 'makes a network request'],
  [/\bimport\s*\(|\beval\s*\(|new\s+Function\b/, 'loads or builds code at run time'],
  [/localStorage|sessionStorage|indexedDB|document\.cookie/, 'uses browser storage'],
  [/(?:https?:)?\/\/(?!www\.w3\.org\/)[a-z0-9-]+(?:\.[a-z0-9-]+)+/i, 'refers to an address on the internet'],
  [/requestAnimationFrame|Date\.now|performance\.now|Math\.random/, 'uses a clock, requestAnimationFrame or Math.random, so frames would not depend on t alone'],
];
export function problemsIn(html, dur) {
  const out = [];
  if (!/<canvas[^>]*id=["']stage["']/.test(html)) out.push('there is no <canvas id="stage">');
  for (const k of ['render', 'DUR', 'READY', 'PARAMS']) if (!new RegExp(`window\\.${k}\\s*=`).test(html)) out.push(`window.${k} is never set`);
  const m = /window\.DUR\s*=\s*([0-9.]+)/.exec(html); if (m && Math.abs(parseFloat(m[1]) - dur) > 0.05) out.push(`window.DUR is ${m[1]} but the shot is ${dur} seconds`);
  const code = html.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => /^\/\/[a-z0-9-]+\./i.test(m) ? m : '');   // comments may say anything
  for (const [re, what] of LINT) if (re.test(code)) out.push('the page ' + what);
  return out;
}

// ------------------------------------------------------------------ files
const projectDir = project => path.join(ROOT, project);
const sceneDir = (project, id) => path.join(ROOT, project, 'scenes', id);
function readProject(project) { return JSON.parse(fs.readFileSync(path.join(projectDir(project), 'project.json'), 'utf8')); }
function versions(dir) { try { return fs.readdirSync(path.join(dir, 'versions')).map(f => +(/^v(\d+)\.html$/.exec(f)?.[1] || 0)).filter(Boolean).sort((a, b) => a - b); } catch { return []; } }
function writePage(dir, html) {
  const v = (versions(dir).at(-1) || 0) + 1;
  fs.mkdirSync(path.join(dir, 'versions'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'versions', `v${v}.html`), html); fs.writeFileSync(path.join(dir, 'index.html'), html);
  return v;
}
export function restore(project, id, version) {
  if (!NAME.test(project) || !NAME.test(id) || !Number.isInteger(version)) throw fail(400, 'bad request');
  const dir = sceneDir(project, id), file = path.join(dir, 'versions', `v${version}.html`);
  if (!fs.existsSync(file)) throw fail(404, 'there is no such version');
  fs.copyFileSync(file, path.join(dir, 'index.html'));
  return { version, versions: versions(dir) };
}

// ------------------------------------------------------------------ Claude
const fail = (status, message) => Object.assign(new Error(message), { status });
const SIGN_IN = 'In a terminal, run `ant auth login` (or set ANTHROPIC_API_KEY), then start the editor server again.';
function signedIn() {
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE || process.env.ANTHROPIC_FEDERATION_RULE_ID) return true;
  return fs.existsSync(path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'anthropic'));
}
let sdk, client;
async function claude() {
  if (!sdk) {
    try { sdk = (await import('@anthropic-ai/sdk')).default; }
    catch { throw fail(503, 'The Claude library is not installed. In a terminal, run `npm install` in the editor folder, then start the editor server again.'); }
  }
  if (!signedIn()) throw fail(503, 'The editor is not signed in to Claude. ' + SIGN_IN);
  return client ??= new sdk();
}
function explain(e) {
  if (!sdk || !(e instanceof sdk.APIError)) return e.message || String(e);
  if (e instanceof sdk.AuthenticationError) return 'Claude did not accept the sign-in. ' + SIGN_IN;
  if (e instanceof sdk.PermissionDeniedError) return `This account cannot use ${MODEL}: ${e.message}`;
  if (e instanceof sdk.RateLimitError) return 'Claude is rate-limiting this account. Wait a minute, then draft fewer cards at a time.';
  if (e instanceof sdk.APIConnectionError) return 'Could not reach Claude. Check the internet connection and try again.';
  if (e instanceof sdk.BadRequestError) return `Claude rejected the request: ${e.message}`;
  return `Claude returned an error${e.status ? ' (' + e.status + ')' : ''}: ${e.message}`;
}

async function ask(job, messages) {
  const anthropic = await claude();
  const stream = anthropic.beta.messages.stream({
    model: MODEL, max_tokens: 64000,
    thinking: { type: 'adaptive' }, output_config: { effort: 'high' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',   // if the model declines, the API re-runs the request on its fallback
    system: [{ type: 'text', text: system(), cache_control: { type: 'ephemeral' } }],
    messages,
  });
  job.stream = stream; if (job.cancelled) stream.abort();
  stream.on('text', d => { job.chars += d.length; });
  const message = await stream.finalMessage();
  job.stream = null;
  const u = message.usage || {};
  job.usage.input += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0); job.usage.cached += u.cache_read_input_tokens || 0; job.usage.output += u.output_tokens || 0;
  if (message.stop_reason === 'refusal') throw fail(422, 'Claude declined to write this shot' + (message.stop_details?.explanation ? ': ' + message.stop_details.explanation : '.') + ' Reword the card and try again.');
  if (message.stop_reason === 'max_tokens') throw fail(422, 'The scene came back too long and was cut off. Simplify the card, or split it into two shots.');
  return message;
}
const textOf = message => message.content.filter(b => b.type === 'text').map(b => b.text).join('');

async function run(job, P, i, { note, problem }) {
  const s = P.scenes[i], dir = sceneDir(job.project, job.id), dur = secs(s.frames, P.fps);
  const content = [];
  const guide = s.styleSlug && NAME.test(s.styleSlug) ? path.join(HERE, 'styles/guides', s.styleSlug + '.md') : null;
  // the style guide goes first and is cached, so the other cards in the same style reuse it
  if (guide && fs.existsSync(guide)) content.push({ type: 'text', text: `# Style guide: ${s.style || s.styleSlug}\n\n` + fs.readFileSync(guide, 'utf8'), cache_control: { type: 'ephemeral' } });
  content.push({ type: 'text', text: cardText(P, i) });
  const set = s.params && Object.keys(s.params).length ? '\n\nThe director has set these parameter values with the editor\'s controls, and they stay applied on top of your page, so this is what the director is looking at: ' + JSON.stringify(s.params) + '. Keep those ids.' : '';
  const current = (note || problem) && fs.existsSync(path.join(dir, 'index.html')) ? fs.readFileSync(path.join(dir, 'index.html'), 'utf8') : null;
  if (current) content.push({ type: 'text', text: 'The current page:\n\n```html\n' + current + '\n```\n\n' + (problem ? 'When the editor ran this page it found a problem. Fix it:\n' + problem : "The director's note. Change the shot accordingly:\n" + note) + set });
  else if (note) content.push({ type: 'text', text: "The director's note for this draft:\n" + note });

  const messages = [{ role: 'user', content }];
  let message = await ask(job, messages), html = extract(textOf(message)), found = html ? problemsIn(html, dur) : ['the reply held no index.html in an html code block'];
  if (found.length) {   // one automatic correction before giving up
    job.phase = 'correcting';
    messages.push({ role: 'assistant', content: message.content }, { role: 'user', content: 'The editor cannot use this page yet:\n' + found.map(x => '- ' + x).join('\n') + '\nReply with the whole corrected index.html in one html code block.' });
    message = await ask(job, messages); html = extract(textOf(message)); found = html ? problemsIn(html, dur) : ['the reply held no index.html in an html code block'];
    if (found.length) throw fail(422, 'The draft did not meet the scene rules: ' + found.join('; ') + '. Try again.');
  }
  job.version = writePage(dir, html); job.versions = versions(dir); job.src = `scenes/${job.id}`;
}

export function start({ project, id, note, problem }) {
  if (!NAME.test(project || '') || !NAME.test(id || '')) throw fail(400, 'bad request');
  const key = `${project}/${id}`; if (jobs.get(key)?.status === 'writing') throw fail(409, 'this card is already being drafted');
  let P; try { P = readProject(project); } catch { throw fail(404, 'no such project'); }
  const i = P.scenes.findIndex(s => s.id === id); if (i < 0) throw fail(404, 'no such card (save the storyboard first)');
  const s = P.scenes[i];
  if (s.src && !s.draft) throw fail(409, 'this scene was made by hand; a draft would replace it');
  if (s.src && s.src !== `scenes/${id}`) throw fail(409, 'this scene lives in another folder');
  if (!(s.card?.action || '').trim()) throw fail(400, 'write what happens in the shot first');
  const job = { project, id, status: 'writing', phase: 'writing', chars: 0, startedAt: Date.now(), model: MODEL, usage: { input: 0, cached: 0, output: 0 } };
  jobs.set(key, job);
  const clip = x => typeof x === 'string' && x.trim() ? x.trim().slice(0, 4000) : null;
  run(job, P, i, { note: clip(note), problem: clip(problem) }).then(() => { job.status = 'done'; }, e => { job.status = 'error'; job.error = job.cancelled ? 'Cancelled.' : explain(e); })
    .finally(() => { job.stream = null; job.endedAt = Date.now(); });
  return view(job);
}
const view = ({ stream, cancelled, ...j }) => j;
export const list = project => [...jobs.values()].filter(j => j.project === project).map(view);
export function cancel(project, id) { const j = jobs.get(`${project}/${id}`); if (j?.status === 'writing') { j.cancelled = true; j.stream?.abort(); } return j ? view(j) : null; }
export function forget(project, id) { const j = jobs.get(`${project}/${id}`); if (j && j.status !== 'writing') jobs.delete(`${project}/${id}`); }
