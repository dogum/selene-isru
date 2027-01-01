#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
case "${1:-proof}" in
  proof) export FULL=0 W=768 ;;
  film)  export FULL=1 W=1920 ;;
  *) echo 'Choose proof or film' >&2; exit 2 ;;
esac
unset H
mkdir -p frames test
../node_modules/.bin/esbuild scene.js --platform=node --bundle \
  --external:@napi-rs/canvas --external:koffi --external:@luma.gl/constants --outfile=bundle.cjs
# The second reel starts from the same open-colony checkpoint each time.
node bundle.cjs 01 02 03 04 05 06 07
node bundle.cjs 08 09 10 11 12 13 14
node finish.cjs
python3 sfx.py
if [[ "$FULL" == 0 ]]; then
  echo "Proof frames are in test/. Check selene.wav alongside them."
  exit 0
fi
[[ $(find frames -name '[01][0-9]_*.jpg' | wc -l) -eq 1176 ]] || {
  echo 'Expected 1,176 frames. Check the frame directory.' >&2
  exit 1
}
ffmpeg -loglevel error -y -framerate 24 -pattern_type glob -i 'frames/[01][0-9]_*.jpg' -loop 1 -framerate 24 -i title.png -i selene.wav -filter_complex '[0:v]scale=1920:1080:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,fade=t=in:st=0:d=0.5,fade=t=out:st=45.3:d=1.8[v];[1:v]format=rgba,fade=t=in:st=45.85:d=1.10:alpha=1,fade=t=out:st=48.45:d=0.5:alpha=1[t];[v][t]overlay=shortest=1:format=yuv420[out]' -map '[out]' -map 2:a -c:v libx264 -pix_fmt yuv420p -preset fast -crf 17 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -movflags +faststart -metadata title="Selene • First Light" -metadata comment="In-engine cinematic. Original game models and stereo effects. 24 fps." -t 49 Selene-First-Light.mp4
