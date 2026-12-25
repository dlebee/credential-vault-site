#!/bin/sh
# Joins the recorded picture and sound into the files the site serves: finish.sh wide|tall
cd "$(dirname "$0")" || exit 1
[ "$1" = tall ] && size=900:1600 || size=1920:1080
ffmpeg -y -v error -i "out/$1.mkv" -i out/film.wav -map 0:v -map 1:a -vf "scale=$size:flags=lanczos:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p" \
  -c:v libx264 -preset slow -crf 26 -maxrate 4M -bufsize 8M -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -af "volume=4.5dB,alimiter=limit=0.84:attack=4:release=120:level=false,afade=t=out:st=152.8:d=1.2" -ar 48000 -c:a aac_at -b:a 192k -t 154 -movflags +faststart "../public/film/$1.mp4"
