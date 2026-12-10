#!/bin/sh
# Video -> mp4 copy and a frame strip. Tiles are big enough to judge overlap:
# WIDTH px wide (default 640), COLS per row (default 3).
# usage: strip.sh in.webm [fps] [from] [to]
# Env: WIDTH, COLS. The strip covers the first 30 s unless from and to say otherwise
# (it was 60 s before; a longer strip is too tall to read). Split a long video into
# several strips with from and to.
in="$1"; fps="${2:-4}"; from="${3:-0}"; to="${4:-30}"
width="${WIDTH:-640}"; cols="${COLS:-3}"
base="${in%.*}"
[ "${in##*.}" = webm ] && ffmpeg -v error -y -i "$in" -c:v libx264 -pix_fmt yuv420p -crf 20 "$base.mp4"
n=$(python3 -c "import math;print(math.ceil(($to-$from)*$fps/$cols))")
ffmpeg -v error -y -ss "$from" -to "$to" -i "$in" -vf "fps=$fps,scale=$width:-1,tile=${cols}x$n:padding=4" -frames:v 1 "$base-strip.png"
echo "$base-strip.png"
