#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${ROOT_DIR}/lzc-content"
WEB_DIR="${OUT_DIR}/web"
ASR_DIR="${OUT_DIR}/asr"
NGINX_DIR="${OUT_DIR}/nginx"

rm -rf "${OUT_DIR}"
mkdir -p "${WEB_DIR}" "${ASR_DIR}" "${NGINX_DIR}"

copy_items=(
  index.html
  app.js
  localData.js
  mockDataService.js
  favicon.ico
  celebration-bg.json
  config.json
  dist
  components
  services
  utils
  data
  practice
  vendor
  audio
  gallery
  pic
  assets
  css
)

for item in "${copy_items[@]}"; do
  if [ -e "${ROOT_DIR}/${item}" ]; then
    cp -R "${ROOT_DIR}/${item}" "${WEB_DIR}/"
  fi
done

cat > "${WEB_DIR}/app-config.js" <<'EOF'
// app-config.js - Runtime configuration for Lazycat App deployment
window.APP_CONFIG = window.APP_CONFIG || {};
window.APP_CONFIG.ASR_MODE = window.APP_CONFIG.ASR_MODE || 'remote';
window.APP_CONFIG.ASR_API_URL = window.APP_CONFIG.ASR_API_URL || '/api';
window.APP_CONFIG.ASR_TIMEOUT_MS = window.APP_CONFIG.ASR_TIMEOUT_MS || 120000;
window.APP_CONFIG.ASR_MIN_RECORD_MS_WORD = window.APP_CONFIG.ASR_MIN_RECORD_MS_WORD || 1200;
window.APP_CONFIG.ASR_MIN_RECORD_MS_SENTENCE = window.APP_CONFIG.ASR_MIN_RECORD_MS_SENTENCE || 1800;
window.APP_CONFIG.ASR_SILENCE_MS_WORD = window.APP_CONFIG.ASR_SILENCE_MS_WORD || 650;
window.APP_CONFIG.ASR_SILENCE_MS_SENTENCE = window.APP_CONFIG.ASR_SILENCE_MS_SENTENCE || 900;
window.APP_CONFIG.ASR_MAX_RECORD_MS_WORD = window.APP_CONFIG.ASR_MAX_RECORD_MS_WORD || 8000;
window.APP_CONFIG.ASR_MAX_RECORD_MS_SENTENCE = window.APP_CONFIG.ASR_MAX_RECORD_MS_SENTENCE || 12000;
window.APP_CONFIG.ASR_RMS_THRESHOLD = window.APP_CONFIG.ASR_RMS_THRESHOLD || 0.006;
window.APP_CONFIG.ASR_PASS_STARS = window.APP_CONFIG.ASR_PASS_STARS || 3;
window.APP_CONFIG.PROGRESS_SYNC = window.APP_CONFIG.PROGRESS_SYNC !== false;
window.APP_CONFIG.PROGRESS_SYNC_CLIENT_ID = window.APP_CONFIG.PROGRESS_SYNC_CLIENT_ID || 'default';
window.APP_CONFIG.PROGRESS_SYNC_TIMEOUT_MS = window.APP_CONFIG.PROGRESS_SYNC_TIMEOUT_MS || 8000;
window.APP_CONFIG.PROGRESS_SYNC_DEBOUNCE_MS = window.APP_CONFIG.PROGRESS_SYNC_DEBOUNCE_MS || 1200;
EOF

cat > "${NGINX_DIR}/default.conf" <<'EOF'
server {
    listen 80;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;

    location /api/ {
        proxy_pass http://asr:8000/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 20m;
        proxy_read_timeout 180s;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
EOF

cp "${ROOT_DIR}/asr_server/app.py" "${ASR_DIR}/app.py"
cp "${ROOT_DIR}/asr_server/requirements.txt" "${ASR_DIR}/requirements.txt"

cat > "${ASR_DIR}/run.sh" <<'EOF'
#!/bin/sh
set -eu

cd /app

if ! command -v ffmpeg >/dev/null 2>&1; then
  apt-get update >/dev/null
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ffmpeg libsndfile1 >/dev/null
  rm -rf /var/lib/apt/lists/*
fi

if ! python -c "import fastapi, uvicorn, faster_whisper, soundfile, numpy, requests, multipart" >/dev/null 2>&1; then
  pip install -i https://pypi.tuna.tsinghua.edu.cn/simple --no-cache-dir -r /lzcapp/pkg/content/asr/requirements.txt
fi

MODEL_DIR="${WHISPER_MODEL_PATH:-/models/faster-whisper-base}"
if [ ! -f "${MODEL_DIR}/model.bin" ]; then
  python - <<'PY'
import os
from huggingface_hub import snapshot_download

target = os.environ.get("WHISPER_MODEL_PATH", "/models/faster-whisper-base")
os.makedirs(target, exist_ok=True)
snapshot_download(
    repo_id="Systran/faster-whisper-base",
    local_dir=target,
    local_dir_use_symlinks=False,
    resume_download=True
)
PY
fi

exec uvicorn app:app --host 0.0.0.0 --port 8000
EOF

chmod +x "${ASR_DIR}/run.sh"

echo "Prepared lzc content at: ${OUT_DIR}"
