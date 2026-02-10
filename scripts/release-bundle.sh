#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

STAMP="$(date +%Y%m%d_%H%M%S)"
OUTPUT="${1:-grace_english_${STAMP}.tar.gz}"

tar -czf "$OUTPUT" \
  --exclude='.git' \
  --exclude='.vercel' \
  --exclude='node_modules' \
  --exclude='*.DS_Store' \
  .

echo "Bundle created: $ROOT_DIR/$OUTPUT"
