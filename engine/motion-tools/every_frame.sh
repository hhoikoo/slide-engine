#!/bin/sh
# every_frame.sh video t0 t1 crop out.png
# Every frame between t0 and t1, cropped (w:h:x:y in video pixels), tiled 10 wide.
# Use it on each text or label animation: every tile must show the label
# either absent, partly faded, or whole, never partly drawn.
n=$(python3 -c "import math;print(math.ceil(($3-$2)*30/10))")
ffmpeg -v error -y -c:v libvpx-vp9 -ss "$2" -to "$3" -i "$1" -vf "crop=$4,tile=10x$n:padding=2:color=0x303030" -frames:v 1 "$5" 2>/dev/null ||
ffmpeg -v error -y -ss "$2" -to "$3" -i "$1" -vf "crop=$4,tile=10x$n:padding=2:color=0x303030" -frames:v 1 "$5"
echo "$5"
