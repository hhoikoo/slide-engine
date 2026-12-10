#!/bin/sh
# Video -> mp4 copy and a frame strip (FPS frames per second, 6 columns).
# usage: strip.sh in.webm [fps] [from] [to]
in="$1"; fps="${2:-5}"; from="${3:-0}"; to="${4:-60}"
base="${in%.*}"
[ "${in##*.}" = webm ] && ffmpeg -v error -y -i "$in" -c:v libx264 -pix_fmt yuv420p -crf 20 "$base.mp4"
n=$(python3 -c "import math;print(math.ceil(($to-$from)*$fps/6))")
ffmpeg -v error -y -ss "$from" -to "$to" -i "$in" -vf "fps=$fps,scale=420:-1,tile=6x$n:padding=4" -frames:v 1 "$base-strip.png"
echo "$base-strip.png"
