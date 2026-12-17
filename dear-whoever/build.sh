#!/bin/sh
# Build DEAR WHOEVER end to end:  sh build.sh [scene-id …]   (no arguments = every scene)
# Needs the film-styles library (render tools) at $LIB with its npm packages and .venv installed.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LIB=${LIB:-/home/user/henders23/film-styles}
export LIB
[ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the film-styles library folder"; exit 1; }
PY="$LIB/.venv/bin/python"
ALL=$("$PY" -c "import json;print(' '.join(s['id'] for s in json.load(open('$HERE/timeline.json'))['scenes']))")
WANT=${*:-$ALL}
mkdir -p "$HERE/out/seg"
cd "$LIB"
for id in $WANT; do
  echo "== $id"
  Q=$("$PY" -c "import json;print(next(s.get('q','') for s in json.load(open('$HERE/timeline.json'))['scenes'] if s['id']=='$id'))")
  node core/render/events.mjs "$HERE/scenes/$id" ${Q:+--q "$Q"}
  rm -f "$HERE/out/seg/$id.mp4"
  node core/render/video.mjs "$HERE/scenes/$id" --fps 24 --workers ${WORKERS:-4} --out "$HERE/out/seg/$id.mp4" ${Q:+--q "$Q"}
done
: > "$HERE/out/segs.txt"
for id in $ALL; do
  [ -f "$HERE/out/seg/$id.mp4" ] || { echo "missing segment $id"; exit 1; }
  echo "file 'seg/$id.mp4'" >> "$HERE/out/segs.txt"
done
ffmpeg -y -loglevel error -f concat -safe 0 -i "$HERE/out/segs.txt" -c copy "$HERE/out/video.mp4"
"$PY" "$HERE/mix.py"
sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/out/mix.wav" "$HERE/dear-whoever.mp4" 24 0
