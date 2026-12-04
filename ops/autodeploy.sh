#!/bin/bash
set -Eeuo pipefail
# Source files are public and must be readable by the service account.
umask 022
export PATH=/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin
export LD_LIBRARY_PATH=/opt/interactmap/libvips/lib/x86_64-linux-gnu:/opt/interactmap/libvips/lib
export NODE_OPTIONS=--max-old-space-size=512
base=/opt/interactmap
repo=$base/git.git
exec 9>/run/lock/interactmap-autodeploy.lock
flock -n 9 || exit 0
if [ ! -d "$repo" ]; then git clone --bare https://github.com/ivan-s-2001/interactive-map.git "$repo"; fi
git --git-dir="$repo" fetch --prune origin main
revision=$(git --git-dir="$repo" rev-parse FETCH_HEAD)
previous=$(readlink -f "$base/current")
if [ -f "$previous/.revision" ] && [ "$(cat "$previous/.revision")" = "$revision" ]; then echo "Already deployed $revision"; exit 0; fi
if [ "${1:-}" != --retry ] && [ -f "$base/last-failed" ] && [ "$(cat "$base/last-failed")" = "$revision" ]; then echo "Failed revision unchanged; waiting for a new main commit"; exit 0; fi
if ! git --git-dir="$repo" cat-file -e "$revision:package-lock.json" 2>/dev/null; then echo 'main has no application yet'; exit 0; fi
release=$base/releases/main-${revision}-$(date -u +%Y%m%dT%H%M%SZ)
switched=0
finish() {
 status=$?
 if [ "$status" -ne 0 ]; then
  printf '%s\n' "$revision" > "$base/last-failed"
  if [ "$switched" = 1 ]; then
   ln -s "$previous" "$base/rollback-next"
   mv -Tf "$base/rollback-next" "$base/current"
   systemctl restart interactmap
   echo "Deployment failed; rolled back to $previous" >&2
  else echo 'Checks failed; live version untouched' >&2; fi
 fi
}
trap finish EXIT
mkdir -p "$release"
git --git-dir="$repo" archive "$revision" | tar -x -C "$release"
cd "$release"
npm ci --include=dev --ignore-scripts --no-audit --no-fund --prefer-offline --fetch-timeout=120000 --fetch-retries=3
old_version=$(node -p "require('$previous/node_modules/sharp/package.json').version")
new_version=$(node -p "require('./node_modules/sharp/package.json').version")
if [ "$old_version" = "$new_version" ]; then cp -a "$previous/node_modules/sharp/." node_modules/sharp/; else bash ops/build-sharp-baseline.sh; npm install --include=dev --ignore-scripts --no-audit --no-fund; fi
node --input-type=module -e 'import sharp from "sharp"; await sharp({create:{width:8,height:8,channels:3,background:"white"}}).webp().toBuffer();'
npm audit --omit=dev --audit-level=high
node --import tsx --test --test-concurrency=1 tests/*.test.ts
npm run build
# A newer main commit supersedes this build before any live data is changed.
git --git-dir="$repo" fetch origin main
if [ "$(git --git-dir="$repo" rev-parse FETCH_HEAD)" != "$revision" ]; then echo 'main advanced; skipping superseded build'; exit 0; fi
runuser -u interactmap -- test -x "$release"
runuser -u interactmap -- test -r "$release/server/index.ts"
runuser -u interactmap -- test -r "$release/dist/index.html"
install -d -m 700 "$base/backups"
DATA_DIR=/var/lib/interactmap node scripts/backup.ts "$base/backups/pre-$revision"
printf '%s\n' "$revision" > .revision
ln -s "$release" "$base/current-next"
mv -Tf "$base/current-next" "$base/current"
switched=1
systemctl restart interactmap
ready=0
for attempt in $(seq 1 60); do if curl -fsS --max-time 3 http://127.0.0.1:3001/api/health >/dev/null; then ready=1; break; fi; sleep 1; done
test "$ready" = 1
node --input-type=module -e 'import sharp from "sharp"; await sharp({create:{width:2560,height:1440,channels:3,background:"#567867"}}).jpeg().toFile("/tmp/interactmap-deploy-test.jpg");'
node scripts/check-deployment.mjs https://interactmap.duckdns.org /tmp/interactmap-deploy-test.jpg
printf '%s\n' "$revision" > "$base/last-success"
echo "Deployed main $revision at $release"
