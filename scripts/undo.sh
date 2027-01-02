#!/bin/bash
# Puts Tenner back to how it was in an earlier update, keeping today's charts: bash scripts/undo.sh <version or commit> <new version>
# e.g. bash scripts/undo.sh 3.99.34 3.99.38. The new version must be higher than the live one, as browsers keep files by version.
# It only makes the commit, on what's live now. Look at it, then: git push origin HEAD:live-site
set -e
cd "$(git rev-parse --show-toplevel)"; to=$1 ver=$2
[[ $ver =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Say which version to go back to, and the new version's number"; exit 1; }
[ -z "$(git status --porcelain -uno)" ] || { echo "There are changes here that aren't committed"; exit 1; }
git fetch -q origin live-site; git checkout -q --detach origin/live-site
now=$(grep -oP "VER = '\K[\d.]+" site/tenner.js)
[ "$now" != "$ver" ] && [ "$(printf '%s\n' "$now" "$ver" | sort -V | tail -1)" = "$ver" ] || { echo "$ver must be higher than the live $now"; exit 1; }
if [[ $to =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then to=$(git log --format=%h -1 -E --grep="^Tenner ${to//./\\.}:|\(${to//./\\.}\)"); fi
git cat-file -e "$to^{commit}" 2>/dev/null || { echo "That update can't be found (a shallow copy? git fetch --unshallow)"; exit 1; }
# the site's own code and how it's served. Not the data, which stays today's, nor worker/ and the rest of scripts/, which run elsewhere
new=$(git diff --diff-filter=A --name-only "$to" HEAD -- site site-worker wrangler.jsonc ':!site/data' ':!site/t')
[ -z "$new" ] || echo "$new" | xargs git rm -q --
git checkout -q "$to" -- site site-worker wrangler.jsonc ':!site/data' ':!site/t'
old=$(grep -oP "VER = '\K[\d.]+" site/tenner.js); sed -i "s/${old//./\\.}/$ver/g" site/*.html site/tenner.js site/sw.js site/_headers
git checkout -q "$to" -- scripts/check-live.mjs scripts/check-look.mjs; git checkout -q "$to" -- scripts/headers.mjs scripts/pages.mjs 2>/dev/null || git checkout -q "$to" -- scripts/headers.mjs 2>/dev/null || true   # the checks that go with that code, and what writes its pages
git add site/*.html site/*.js site/_headers site-worker; git commit -qm "Back to how Tenner was in $old ($ver)"
echo "Ready: $old's code as $ver, with today's charts. Check it, then: git push origin HEAD:live-site"
