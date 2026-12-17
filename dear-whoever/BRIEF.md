# DEAR WHOEVER — production brief (read all of it)

A ~2¼-minute film made entirely in code. One story, told through 13 animation styles,
cut to a song. Each scene is one continuous shot in one style.

## The story

1966. A seven-year-old girl on a beach writes a note — *"Dear whoever finds this, what is the
world like?"* — rolls it, ties it with a red thread pulled from her red scarf, corks it in a
bottle and throws it into the sea.

The bottle travels. Every stretch of sea it crosses is a different way humans have drawn the
world: a woodblock wave, an ink-wash river, a shadow-puppet screen, a stained-glass deep, a
woodcut storm, an Art Deco harbour, a rubber-hose cartoon, a blueprint, a 16-bit game, a green
terminal, a data chart. The song is the bottle's answer to her question.

Sixty years later it washes up on the very beach it left. An old woman in a red scarf picks it
up, unrolls the note, and recognises her own handwriting.

**The recurring token is RED**: the thread round the note, the girl's scarf, the old woman's
scarf. In every scene, even monochrome ones if the style permits a single spot colour, the
thread is the one red thing.

## The bottle (identical proportions in every scene, drawn in each style's own marks)

Local coordinates: the long axis is +x, from base (x = −L/2) to cork top (x = +L/2). L = total length.

| Part | x from → to | half-width |
|---|---|---|
| body (base corners rounded r≈0.03L) | −0.50L → 0.08L | 0.15L |
| shoulder (smooth S-curve) | 0.08L → 0.22L | 0.15L → 0.055L |
| neck | 0.22L → 0.44L | 0.055L |
| lip ring | 0.41L → 0.44L | 0.068L |
| cork (pale tan) | 0.44L → 0.50L | 0.045L |
| rolled note inside (cream paper tube) | −0.38L → 0.02L | 0.075L |
| red thread band round the note | at x ≈ −0.18L | — |

Glass: clear, faintly sea-green, one long highlight along the upper side. It floats neck-up.

## THE MATCH CUT (non-negotiable — the whole film hangs on it)

Every cut between scenes is a match cut on the bottle. Therefore:

- **At t = 0 and at t = DUR, the bottle is in the MATCH POSE**: centre at screen **(960, 560)**,
  length **L = 300 px**, long axis tilted **25° above horizontal with the cork toward the
  upper right** (canvas: `translate(960,560); rotate(-25*Math.PI/180)`).
- Hold the pose for the first 3 frames and the last 3 frames (0.125 s), then ease away / ease
  back over ≥ 0.6 s. In between you are free: pull the camera out, let the bottle shrink, tumble,
  be carried. Coarse media (pixels, text characters) approximate the pose as closely as their
  grid allows; the silhouette centre and size must still line up.
- The background at t = 0 and t = DUR is already fully your style (no fades from black/white, no
  blank frames anywhere).
- Scene 01 only needs the pose at its END. Scene 13 only needs it at its START.

## Lyric captions

Each scene shows its sung lines as captions **designed in the style** (lettering is part of the
style: brush calligraphy-feel for ink, pixel font for the game, drafting capitals for blueprint…).
English, exactly as written, at the local times given. A line stays until the next line starts
or until DUR − 0.3 s. Keep captions inside the safe area (x 160–1760, y 120–1000), large enough
to read on a phone (cap height ≥ 34 px), never over the bottle, and with real contrast.
Reveal can be animated (write-on, type-on) but must finish within the sung span.

## Technical contract

- Your scene is a self-contained folder: `/home/user/animation/dear-whoever/scenes/<NN-slug>/index.html`
  (+ any js/fonts/assets inside that folder; nothing outside it is served except the library
  paths below).
- Page contract (see `/home/user/henders23/film-styles/TECHNIQUE.md` §2 and `core/README.md`):
  `window.DUR` (exactly the value given, = frames/24), `window.render(t)`, `window.READY = true`
  once fonts are loaded, optional `window.EV = [{t, type}]` listing ≤ 8 key sound moments
  (types like `splash`, `whoosh`, `thunder`, `click`, `chime`, `thump`, `paper`, `blip`).
- 1920×1080, 24 fps. **Strictly deterministic**: `render(t)` depends only on `t`. No
  `Date.now()`, no unseeded `Math.random()`, no state carried between frames (frames are rendered
  out of order by parallel workers). Precompute/caches at load are fine.
- Library root `LIB=/home/user/henders23/film-styles`. Pages may import `/core/lib.js`
  (seeded rng, noise, easings), `/core/fonts/…`, `/core/post/crt.js`,
  `/node_modules/three/build/three.module.js` via absolute URLs. **Do not edit anything under
  LIB.** Run tools from LIB:
  `cd $LIB && node core/render/still.mjs <scene dir> 0 1.5 3 … [--range a:b:step]` → `<scene dir>/stills/t_<t>.jpg`.
  Contact sheet: `$LIB/.venv/bin/python core/render/sheet.py out.jpg img… --cols 4`.
- Fonts: only OFL fonts. `core/fonts/` has a few; others can be downloaded from
  `https://github.com/google/fonts/raw/main/ofl/<family>/<File>.ttf` into your scene's `fonts/`
  and loaded with `@font-face` (no web links at render time). Wait for `document.fonts.ready`
  before `READY`.
- **No GPU here** (WebGL runs on software). Canvas 2D is the safe choice. Budget: a frame must
  render in **≤ 0.8 s** on average at 1080p (time a `still.mjs --range` run of 20 frames and
  divide; the first frame includes page load). Do not draw per-frame film grain at full res in
  JS if it blows this budget; cache noise tiles at load.
- **Do not run `video.mjs`**; the director renders the final video. Never kill processes you
  did not start; leave nothing running.

## Craft bar

- Read `$LIB/styles/<slug>/STYLE.md` in full first and obey its invariants (look, colour, type,
  motion grammar, pitfalls). Skim `$LIB/DIRECTOR.md` §8–10. Then you may read
  `$LIB/styles/<slug>/DEMO.md` and the demo's code **for technique only** (brush engines,
  textures, rigs) — never its story, characters, shots or compositions. Do not copy any existing
  artwork, character or print; every design is original.
- This is a single ~10 s shot: ONE clear action, staged large, readable at thumbnail size, with
  a real camera move (pull out from the match pose to reveal the world, then return) and
  anticipation → action → follow-through on the main motion. Animate on twos where the style
  wants it, but keep the camera smooth.
- The bottle is the protagonist: never lose it. It may be small in the wide but must stay
  findable (contrast, the red thread, motion).
- Fill the frame; no empty corners, no placeholder shapes. It should look like a frame from a
  finished film in that style, not a diagram of one.
- Review loop (mandatory): render a contact sheet every ~0.5 s, LOOK at it (Read the JPEG),
  fix what is weak, and repeat at least twice. Check the t=0 and t=DUR frames against the match
  pose numerically or by overlaying a guide.
- No credits, watermarks or logos of any kind in the frame.

## What to report back (keep it short)

Scene folder, measured seconds per frame, a 2–3 line description of what happens, the EV list,
and anything you are unsure about. Leave your final contact sheet at `<scene dir>/sheet.jpg`.
