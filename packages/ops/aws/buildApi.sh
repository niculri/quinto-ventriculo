#!/bin/bash
# Bundles what AWS runs of the API: the machine's server (<out>/api) and the Lambda of its tasks (<out>/jobs):
# packages/ops/aws/buildApi.sh <out>.
set -euo pipefail
mkdir -p "$1"
out=$(cd "$1" && pwd)
cd "$(dirname "$0")/../../.."
bundle() {
  mkdir -p "$(dirname "$2")"
  node_modules/.bin/esbuild "apps/api/aws/$1" --bundle --platform=node --target=node22 --format=esm --minify-syntax \
    --external:pg-native --external:pg-cloudflare --outfile="$2" --log-level=warning \
    --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"
  cp apps/api/aws/rds-ca.pem "$(dirname "$2")/"
}
bundle server.ts "$out/api/server.mjs"
bundle jobs.ts "$out/jobs/index.mjs"
ls -l "$out/api" "$out/jobs"
