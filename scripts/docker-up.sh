#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f .env ]; then
  cp .env.example .env
fi

docker compose up -d --build

echo "App: http://localhost:${WEB_PORT:-8080}"
echo "ASR Health: http://localhost:${WEB_PORT:-8080}/api/health"
