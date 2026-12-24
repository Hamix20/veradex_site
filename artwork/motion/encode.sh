#!/bin/sh
# Web copy of the rendered film: sh artwork/motion/encode.sh <render.mp4>
# A key frame refreshes the whole picture at once, which shows as a small jolt, so they
# sit only where two scenes meet out of focus.
ffmpeg -y -loglevel error -i "$1" -vf scale=1440:810:flags=lanczos,format=yuv420p -c:v libx264 -preset slower -crf 25 -g 600 -bf 3 -profile:v high -level 4.2 \
  -force_key_frames 6,12.5,18.5,24.5,30.5,36,44,50.5,58,64 \
  -x264-params ipratio=1.0:pbratio=1.0:mbtree=0:scenecut=0:aq-mode=3:no-fast-pskip=1:no-dct-decimate=1:deadzone-inter=6:deadzone-intra=6 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart -an "$(dirname "$0")/../../src/gold/film.mp4"
