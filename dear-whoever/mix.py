"""Mix for DEAR WHOEVER: Suno song + Suno voices + procedural sea and foley -> out/mix.wav (48 kHz stereo)."""
import json, os, sys
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.environ.get('LIB', '/home/user/henders23/film-styles')
sys.path.insert(0, os.path.join(LIB, 'core', 'audio'))
import sfx
from sfx import SR, bp, lp, hp, noise, add, compress, limit, t_

TL = json.load(open(os.path.join(HERE, 'timeline.json')))
FPS = TL['fps']; OFF = TL['song_offset']
starts, f = {}, 0
for s in TL['scenes']:
    starts[s['id']] = f / FPS; f += s['frames']
DUR = f / FPS
N = int(round(DUR * SR))
rng = np.random.default_rng(7)

def load(name):
    x, sr = sf.read(os.path.join(HERE, 'audio', name), always_2d=True)
    assert sr == SR, sr
    return x.astype(np.float64)

def fade(x, a=0.0, b=0.0):
    x = x.copy(); na, nb = int(a * SR), int(b * SR)
    if na: x[:na] *= np.linspace(0, 1, na)[:, None] ** 2
    if nb: x[-nb:] *= np.linspace(1, 0, nb)[:, None] ** 2
    return x

def put(buf, x, at, gain=1.0):
    i = int(round(at * SR)); n = min(len(x), len(buf) - i)
    if n > 0: buf[i:i + n] += x[:n] * gain

def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)

# ---------- music ----------
song = load('song.wav')
music = np.zeros((N, 2))
put(music, fade(song, 0.02, 1.2), OFF)
# reprise of the solo-guitar intro under the finale, so the ending is not bare
rep_at = OFF + len(song) / SR - 2.4
intro = fade(song[: int(8.9 * SR)], 1.6, 3.2)
put(music, intro, rep_at, 0.9)

# ---------- voices ----------
voice = np.zeros((N, 2))
spans = []
for who, gain_db in (('girl', 0.0), ('gran', 0.0)):
    v = load(who + '.wav')
    for seg in TL['voice'][who]:
        a, b = seg['src']
        clip = fade(v[int(a * SR): int(b * SR)], 0.03, 0.08)
        put(voice, clip, seg['at']); spans.append((seg['at'], seg['at'] + (b - a)))
vm = voice.mean(1)
vm = hp(vm, 90)
vm = compress(vm, thr=.12, ratio=3.0)
voice = np.stack([vm, vm], 1)

# ---------- sea ambience (bookends) ----------
def sea(d, seed):
    r = np.random.default_rng(seed)
    n = int(d * SR); t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for ch in range(2):
        w = r.standard_normal(n)
        body = lp(hp(w, 180), 2400)
        hiss = hp(w, 3500) * 0.35
        # slow overlapping swells, each wave ~7-9 s
        sw = 0.5 + 0.5 * np.sin(2 * np.pi * (t / 8.3 + 0.11 * ch + r.random()))
        sw2 = 0.5 + 0.5 * np.sin(2 * np.pi * (t / 5.1 + r.random()))
        e = 0.25 + 0.75 * (0.65 * sw ** 2.2 + 0.35 * sw2 ** 3)
        out[:, ch] = (body + hiss * e) * e
    return out / np.abs(out).max()

amb = np.zeros((N, 2))
env = np.zeros(N)
def ramp(t0, t1, v0, v1):
    i0, i1 = int(t0 * SR), min(N, int(t1 * SR))
    env[i0:i1] = np.linspace(v0, v1, i1 - i0)
s2 = starts['02-ukiyoe']; s13 = starts['13-impasto']
ramp(0, 0.8, 0, 1.0); ramp(0.8, 9.0, 1.0, 0.8); ramp(9.0, s2 + 1.5, 0.8, 0.0)
ramp(s13 - 1.0, s13 + 2.0, 0.0, 0.55); ramp(s13 + 2.0, DUR - 3.0, 0.55, 0.8); ramp(DUR - 3.0, DUR, 0.8, 0.0)
amb = sea(DUR, 3)[:N] * env[:, None]

# ---------- foley from the scenes' EV lists ----------
fol = np.zeros((N, 2))
def splash(v=1.0):
    d = 0.9; x = hp(lp(noise(d), 5200), 500) * np.exp(-t_(d) / 0.22) * (1 - np.exp(-t_(d) / 0.008))
    return sfx.norm(x) * v
def paper(v=1.0):
    d = 0.35; x = hp(noise(d), 2500) * np.exp(-t_(d) / 0.07) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * t_(d)))
    return sfx.norm(x) * v * 0.7
def blip(v=1.0, f=880):
    d = 0.09; t = t_(d); x = np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t / 0.05)
    return lp(x, 6000) * 0.5 * v
def chime(v=1.0):
    d = 1.6; t = t_(d); x = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / tau) for f, a, tau in ((1318.5, 1, .5), (1975.5, .5, .35), (2637, .3, .25)))
    return sfx.norm(x) * 0.6 * v
def thunder(v=1.0):
    d = 3.2; t = t_(d); x = lp(noise(d), 160) * np.exp(-t / 1.1) + lp(hp(noise(d), 800), 5000) * np.exp(-t / 0.05) * 0.8
    return sfx.norm(x) * v
def horn(v=1.0):
    d = 2.2; t = t_(d); e = np.minimum(1, t / .15) * np.minimum(1, (d - t) / .5)
    x = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((110, 1), (165, .6), (220, .35), (330, .15)))
    return sfx.norm(lp(x, 900) * e) * v
MAKE = {'splash': splash, 'whoosh': lambda v=1.0: sfx.whoosh(.45, v), 'thunder': thunder, 'click': lambda v=1.0: sfx.click(1.0, v),
        'chime': chime, 'thump': lambda v=1.0: sfx.thump(v), 'paper': paper, 'blip': blip, 'ding': chime, 'pop': lambda v=1.0: sfx.pop(v), 'rumble': lambda v=1.0: sfx.rumble(1.6, v), 'horn': horn}
GAIN = {'splash': .55, 'whoosh': .4, 'thunder': .9, 'click': .35, 'chime': .35, 'thump': .5, 'paper': .45, 'blip': .3, 'ding': .35, 'pop': .4, 'rumble': .6, 'horn': .35}
MUTED = {'chime', 'ding', 'blip', 'click', 'pop', 'thunder'}   # removed on request: no dings, no lightning crack
n_ev = 0
for s in TL['scenes']:
    p = os.path.join(HERE, 'scenes', s['id'], 'events.json')
    if not os.path.exists(p): continue
    for e in json.load(open(p)).get('ev', []):
        ty = str(e.get('type', '')).lower()
        if ty not in MAKE or ty in MUTED: continue
        x = MAKE[ty](); at = starts[s['id']] + float(e['t'])
        if at + len(x) / SR > DUR: continue
        pan = float(rng.uniform(-.25, .25))
        add(fol, x, at, GAIN[ty] * float(e.get('gain', 1.0)), pan); n_ev += 1

# ---------- balance and duck ----------
duck = np.ones(N)
for a, b in spans:
    i0, i1 = max(0, int((a - .25) * SR)), min(N, int((b + .35) * SR)); duck[i0:i1] = 0.45
k = int(.3 * SR); duck = np.convolve(duck, np.ones(k) / k, 'same')
m_db = rms_db(music[int((OFF + 50) * SR): int((OFF + 62) * SR)])      # first chorus
v_act = voice[np.abs(voice[:, 0]) > 1e-3]
voice *= 10 ** ((m_db - 2.5 - rms_db(v_act)) / 20)                    # voice a touch above chorus level (music is ducked + sparse there)
amb *= 10 ** ((m_db - 17 - rms_db(amb[int(1 * SR): int(8 * SR)])) / 20)
SFX = os.environ.get('SFX') == '1'   # spot effects are off by default: the film is music, voice and the sea at each end
mix = music * duck[:, None] + voice + amb * (0.6 + 0.4 * duck[:, None])   # sea at the start and finish stays
if SFX: mix = mix + fol * 10 ** ((m_db + 14) / 20) * 0.5
mix /= max(1.0, np.abs(mix).max() / 0.95)
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
sf.write(os.path.join(HERE, 'out', 'mix.wav'), mix, SR, subtype='PCM_24')
print(f'mix {DUR:.3f}s  events {n_ev}  music {m_db:.1f} dB  peak {np.abs(mix).max():.2f}')
