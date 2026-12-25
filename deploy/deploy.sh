#!/usr/bin/env bash
set -euo pipefail

APP=/opt/watchr
REPO=${WATCHR_REPO:-https://github.com/Pinilla/watchr.git}
export PATH=/opt/node/bin:$PATH

if [ ! -d "$APP/.git" ]; then
  sudo mkdir -p "$APP"
  sudo chown "$USER:$USER" "$APP"
  git clone "$REPO" "$APP"
fi

cd "$APP"
git fetch origin main
git checkout --detach origin/main
echo "Deploying $(git log -1 --format='%h %s')"

npm test

sudo systemctl restart watchr
sleep 2
code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3600/healthz)
if [ "$code" != "200" ]; then
  echo "The app didn't answer after the restart (HTTP $code). Check: journalctl -u watchr -n 50" >&2
  exit 1
fi
echo "Deployed."
