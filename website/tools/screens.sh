#!/bin/sh
# Reproduce the public screenshots from the reviewed docs captures with libwebp.
# Keep original pixels for UI text, including the narrow-screen detail views.
set -eu
cd "$(dirname "$0")/.."
mkdir -p public/screens

export_view() {
  source_file="../docs/media/$1"
  name=${1##*/}
  target="public/screens/${name%.*}"
  shift
  case "$source_file" in
    *.webp) cp "$source_file" "$target.webp" ;;
    *.png) cwebp -quiet -z 9 "$source_file" -o "$target.webp" ;;
  esac
  cwebp -quiet -z 9 -crop "$@" "$source_file" -o "$target-detail.webp"
}

# Original path, x, y, width, height
export_view hermes-delegation.webp 908 666 1146 336
export_view hermes-review.webp 24 544 660 244
export_view hermes-live.webp 1044 524 1280 376
export_view hermes-unsent.webp 20 696 1280 396
export_view setup/business.png 212 176 600 480
export_view setup/plan.png 272 466 480 384
export_view workstation-dashboard.png 268 394 392 332
export_view workstation-takeover.png 252 104 532 332
