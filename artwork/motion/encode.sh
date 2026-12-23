#!/bin/sh
# Web copy of the rendered film: sh artwork/motion/encode.sh <render.mp4>
# A key frame refreshes the whole picture at once, which shows as a small jolt, so half of them
# sit where two scenes meet out of focus; the others keep seeking quick on slow machines.
ffmpeg -y -loglevel error -i "$1" -vf scale=1440:810:flags=lanczos,format=yuv420p -c:v libx264 -preset slower -crf 25 -g 600 -bf 3 -profile:v high -level 4.2 \
  -force_key_frames 3,6,9.25,12.5,15.5,18.5,21.5,24.5,27.5,30.5,33.25,36,40,44,47.25,50.5,54.25,58,61,64,68 \
  -x264-params ipratio=1.0:pbratio=1.0:mbtree=0:scenecut=0:aq-mode=3:no-fast-pskip=1:no-dct-decimate=1:deadzone-inter=6:deadzone-intra=6 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart -an "$(dirname "$0")/../../src/gold/film.mp4"
