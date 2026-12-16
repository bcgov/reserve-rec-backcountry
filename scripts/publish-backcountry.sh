#!/usr/bin/env bash
# Publishes the build to s3://<bucket>/backcountry for reserve-rec-public's front door. Only
# index.html differs: its <base href> puts the router, assets and relative API calls under /backcountry/.
set -euo pipefail

usage() {
  echo "Usage: $0 <dist-bucket-name>"
  echo "Run 'yarn build' first. Uploads dist/reserve-rec-backcountry/browser to s3://<bucket>/backcountry."
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") usage >&2; exit 1 ;;
esac

BUCKET="$1"
BUILD_DIR="dist/reserve-rec-backcountry/browser"

if [ ! -f "${BUILD_DIR}/index.html" ]; then
  echo "Build output not found at ${BUILD_DIR}; run 'yarn build' first." >&2
  exit 1
fi

STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "${STAGE_DIR}"' EXIT
cp -r "${BUILD_DIR}/." "${STAGE_DIR}"
sed 's@<base href="/">@<base href="/backcountry/">@' "${BUILD_DIR}/index.html" > "${STAGE_DIR}/index.html"
grep -q '<base href="/backcountry/">' "${STAGE_DIR}/index.html" || { echo "base href rewrite failed" >&2; exit 1; }

# No --delete: hashed chunks are immutable and tabs opened before the deploy still need them.
# index.html is copied explicitly because sync skips a file whose size and mtime happen to match.
aws s3 sync "${STAGE_DIR}" "s3://${BUCKET}/backcountry"
aws s3 cp "${STAGE_DIR}/index.html" "s3://${BUCKET}/backcountry/index.html"
