#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

MODEL_NAME="${1:-base}"

if [[ "$MODEL_NAME" == *"/"* ]]; then
  REPO_ID="$MODEL_NAME"
  MODEL_DIR_NAME="${MODEL_NAME//\//-}"
else
  REPO_ID="Systran/faster-whisper-${MODEL_NAME}"
  MODEL_DIR_NAME="faster-whisper-${MODEL_NAME}"
fi

HOST_MODEL_DIR="$ROOT_DIR/asr_models/${MODEL_DIR_NAME}"
CONTAINER_MODEL_DIR="/models/${MODEL_DIR_NAME}"

mkdir -p "$ROOT_DIR/asr_models" "$ROOT_DIR/asr_cache/huggingface"

echo "Downloading model:"
echo "  repo: $REPO_ID"
echo "  host: $HOST_MODEL_DIR"

docker compose run --rm \
  -e HF_ENDPOINT="${HF_ENDPOINT:-}" \
  -e FW_REPO_ID="$REPO_ID" \
  -e FW_LOCAL_DIR="$CONTAINER_MODEL_DIR" \
  asr \
  python -c "import os; from huggingface_hub import snapshot_download; repo=os.environ['FW_REPO_ID']; local=os.environ['FW_LOCAL_DIR']; print(f'Start download: {repo} -> {local}'); snapshot_download(repo_id=repo, local_dir=local, local_dir_use_symlinks=False, resume_download=True); print('Download finished')"

echo
echo "Model downloaded to: $HOST_MODEL_DIR"
echo "Set this in .env:"
echo "WHISPER_MODEL_PATH=/models/${MODEL_DIR_NAME}"
