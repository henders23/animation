"""Refresh the editor's style catalogue from a checkout of the film-styles library:
     python3 editor/styles/update.py /path/to/film-styles
Writes catalog.json, a small preview image per style (needs ffmpeg) and a copy of each style guide."""
import json, os, re, shutil, subprocess, sys
LIB = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
out = []
for c in json.load(open(os.path.join(LIB, 'styleboard', 'catalog.json'))):
    slug = c['slug']; guide = os.path.join(LIB, 'styles', slug, 'STYLE.md')
    if not os.path.exists(guide): continue
    text = open(guide, encoding='utf-8').read()
    m = re.search(r'^>\s*(.+)$', text, re.M)
    summary = re.sub(r'\*+', '', m.group(1)).strip() if m else ''
    shutil.copyfile(guide, os.path.join(HERE, 'guides', slug + '.md'))
    src = os.path.join(LIB, 'styleboard', 'img', slug + '_0.jpg'); img = None
    if os.path.exists(src):
        img = 'img/%s.jpg' % slug
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', 'scale=480:270', '-q:v', '5', os.path.join(HERE, img)], check=True)
    out.append({'slug': slug, 'name': c['en'], 'category': c['cat'], 'summary': summary, 'uses': c.get('uses', []), 'image': img, 'guide': 'guides/%s.md' % slug})
out.sort(key=lambda s: (s['category'], s['name']))
json.dump(out, open(os.path.join(HERE, 'catalog.json'), 'w'), indent=1, ensure_ascii=False)
print(len(out), 'styles')
