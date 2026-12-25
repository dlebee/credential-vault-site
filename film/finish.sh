#!/bin/sh
# Joins the recorded picture and sound into the files the site serves: finish.sh wide|tall
cd "$(dirname "$0")" || exit 1
[ "$1" = tall ] && size=900:1600 || size=1920:1080
ffmpeg -y -v error -i "out/$1.mkv" -i out/film.wav -map 0:v -map 1:a -vf "scale=$size:flags=lanczos:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p" \
  -c:v libx264 -preset slow -crf 27 -maxrate 5M -bufsize 10M -profile:v high -g 60 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -af "volume=-3.6dB" -c:a aac_at -b:a 192k -t 65.143 -movflags +faststart "../public/film/$1.mp4"
