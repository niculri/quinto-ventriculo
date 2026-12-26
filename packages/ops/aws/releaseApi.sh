#!/bin/bash
# Publishes a folder with server.mjs as the API’s version: packages/ops/aws/releaseApi.sh <folder> <name> <bucket>. The machine
# takes it within half a minute and goes back alone if it does not answer.
set -euo pipefail
folder=$1 name=$2 bucket="s3://$3/api"
[ -f "$folder/server.mjs" ] || { echo "$folder has no server.mjs"; exit 1; }
file=$(mktemp)
trap 'rm -f "$file"' EXIT
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$file" -C "$folder" .
sum=$( (sha256sum "$file" 2>/dev/null || shasum -a 256 "$file") | cut -d' ' -f1)
aws s3 cp --quiet "$file" "$bucket/releases/$name.tar.gz"
echo "$name $sum" | aws s3 cp --quiet - "$bucket/current"
for _ in $(seq 1 30); do
  running=$(aws s3 cp --quiet "$bucket/running" - 2>/dev/null || true)
  case "$running" in
    "ok $name "*) echo "$running"; exit 0 ;;
    "failed $name "*) echo "$running"; exit 1 ;;
  esac
  sleep 5
done
echo "The machine has not taken $name"; exit 1
