#!/bin/sh
# Regenerates the README screenshots with headless Chrome. Usage: sh tools/screenshot.sh
# Set CHROME to the browser binary if it is not found automatically.
set -e
cd "$(dirname "$0")/.."
if [ -z "$CHROME" ]; then
  for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" google-chrome chromium chromium-browser; do
    if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then CHROME="$c"; break; fi
  done
fi
[ -n "$CHROME" ] || { echo "no Chrome found: set CHROME=/path/to/chrome" >&2; exit 1; }
here="file://$PWD/index.html"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=820,640 --screenshot=media/start.png "$here"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=820,640 --screenshot=media/play.png "$here?seed=5"
ls -l media/*.png
