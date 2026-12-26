#!/bin/bash
# Builds the web with the site's own login and publishes it: packages/ops/aws/releaseWeb.sh <out> <the web's bucket>, or
# without a bucket to only build it. VITE_GOOGLE_CLIENT_ID is the site's OAuth client.
set -euo pipefail
: "${VITE_GOOGLE_CLIENT_ID:?}"
bucket=${2:-}
mkdir -p "$1"
out=$(cd "$1" && pwd)
cd "$(dirname "$0")/../../../apps/web"
VITE_SIGN_IN=site VITE_USERS_SUPABASE_URL='' VITE_USERS_SUPABASE_PUBLISHABLE_KEY='' ../../node_modules/.bin/vite build --outDir "$out" --emptyOutDir --logLevel warn
[ -n "$bucket" ] || exit 0
# The new files first, and at the end the page that names them; the old ones stay for whoever has the site open.
aws s3 sync --quiet "$out/assets" "s3://$bucket/assets" --cache-control 'public, max-age=31536000, immutable'
aws s3 sync --quiet "$out" "s3://$bucket" --exclude 'assets/*' --exclude index.html --exclude _headers --cache-control 'public, max-age=0, must-revalidate'
aws s3 cp --quiet "$out/index.html" "s3://$bucket/index.html" --cache-control 'public, max-age=0, must-revalidate'
echo "web published on $bucket"
