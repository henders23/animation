// Shared by the storyboard and the timeline: where a scene page lives, and a trial run of it.
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
// The address of a scene page, with the values the director has set (?p=) and a version stamp so a new draft is not served from cache.
export function sceneUrl(s, BASE) {
  const q = [s.q, 'v=' + (s.draft?.version || 0)]; if (s.params && Object.keys(s.params).length) q.push('p=' + encodeURIComponent(JSON.stringify(s.params)));
  return `${BASE}${s.src}/index.html?${q.filter(Boolean).join('&')}`;
}
  // Load the scene out of sight, wait for it, draw a few frames, and report what went wrong (in words Claude can act on).
export function check(s, BASE, FPS) {
    return new Promise(done => {
      const f = el('iframe', 'probe'); f.width = 1920; f.height = 1080; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.src = `${sceneUrl(s, BASE)}&check=1`;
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
