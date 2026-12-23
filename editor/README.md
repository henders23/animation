# Animation editor

A local editor for short animated films: storyboard cards, AI-drafted scenes, and a timeline that plays the scenes live.

```bash
cd editor && npm install
```

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

```bash
node editor/server.mjs
```

Then open http://localhost:4173/. Everything except drafting works without the sign-in.

## How a film is made

1. **New project**, choose a film style. Each card can also take its own style.
2. **Storyboard**: one card per shot. Write the action, the on-screen captions and the length. Write the rules every shot shares (recurring characters, colours, how shots join) at the bottom.
3. **Draft with AI** on a card, or **Draft all**. Claude gets the card, its style guide (`styles/guides/`), the shared rules and the rest of the storyboard, and writes the scene as one web page in `<project>/scenes/<card id>/index.html`. Three cards are written at a time; each takes a few minutes.
4. When a draft arrives the editor runs it out of sight. If it fails to load, throws, or draws nothing, the problem is sent back once for a fix. Then the card shows a frame from the scene, and ▶ plays it in the card.
5. **Revise** with a note ("make the boat smaller"), or **New take** to write it again from the card. Every version is kept in `scenes/<card id>/versions/`; ‹ and › switch between them.
6. **Timeline** plays the whole film with its sound. Beside the picture, **Adjust** shows the values the scene on screen declares (captions, timings, positions, colours) as text boxes, sliders and colour pickers. Changes are drawn at once and saved in `project.json` as that scene's `params`; ↺ puts a value back. **Revise with AI** sends a note about the scene on screen; your adjustments are kept across revisions.

7. **Sound**: **Add music** or **Add voice** puts a sound file (wav, mp3, m4a, ogg, flac, aac) on that lane at the playhead; the file is copied into `<project>/audio/`. Drag a clip to move it (or focus it and use the arrow keys), click it to trim it, set its level and its fades, or delete it. Music dips under voice clips by itself.
8. **Export video** renders the whole film to `<project>/out/<project>-export.mp4`: every scene is drawn frame by frame in a headless browser with your adjustments applied, the sound is mixed as the timeline plays it and levelled to -14 LUFS, and the two are joined. Cards with no drafted scene show the card's text. The same export runs from a terminal with `node editor/export.mjs <project>` while the server is running.

Export needs two more things on this computer: [ffmpeg](https://ffmpeg.org/download.html), and a headless browser:

```bash
cd editor && npm install playwright
```

```bash
cd editor && npx playwright install chromium
```

## Scene pages

A scene is a self-contained page that sets `window.DUR` (seconds), `window.render(t)` (draws the frame for time `t`, depending on `t` alone), `window.READY`, and `window.PARAMS` (the values an editor may change: captions, timings, positions, colours; overridden with `?p={"id":value}`). The full rules Claude is given are at the top of `draft.mjs`.

## Settings

- `EDITOR_MODEL`: the Claude model that writes drafts (default `claude-opus-5-6`).
- The server listens on this computer only and accepts writes only from its own page. Scene pages are served with a content security policy that stops them loading or sending anything outside this server, and drafts are read for network, storage and cross-window access before they are saved. That is a safeguard, not a sandbox: drafted scenes run in your browser on the editor's own origin.
