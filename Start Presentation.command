#!/bin/zsh
# Double-click to open the MMT Cancellations site at http://localhost:8791
cd "$(dirname "$0")"
PORT=8791
if ! lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  python3 -m http.server $PORT >/dev/null 2>&1 &
  sleep 1
fi
open "http://localhost:$PORT/"
echo "Site running at http://localhost:$PORT  (close this window to stop it)"
wait
