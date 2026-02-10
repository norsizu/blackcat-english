# Grace English: Local Test + VPS One-Click Docker

## 1) Local test (same architecture as VPS)

```bash
cp .env.example .env

# optional: pre-download model to local disk (recommended)
./scripts/download-whisper-model.sh base

# then lock ASR to local model
echo 'WHISPER_MODEL_PATH=/models/faster-whisper-base' >> .env

docker compose up -d --build
```

Or one command:

```bash
./scripts/docker-up.sh
```

Open:

- App: `http://localhost:8080`
- ASR health (proxied): `http://localhost:8080/api/health`

Stop:

```bash
docker compose down
```

Or:

```bash
./scripts/docker-down.sh
```

## 2) VPS one-command deployment

Prerequisites:

- Ubuntu with Docker + Docker Compose plugin
- 2 vCPU / 4 GB RAM minimum (base model)

Deploy:

```bash
git clone <your-repo-url> grace_english
cd grace_english
cp .env.example .env

# optional but recommended to avoid runtime model download
./scripts/download-whisper-model.sh base
echo 'WHISPER_MODEL_PATH=/models/faster-whisper-base' >> .env

docker compose up -d --build
```

One-command variant:

```bash
./scripts/docker-up.sh
```

Open app:

- `http://<your-vps-ip>:8080`

Recommendation:

- Put `web + asr` in the same `docker compose` stack on VPS.
- Keep frontend calling `/api` (same-origin), no extra CORS/domain complexity.
- Keep model at `./asr_models/*` and pin `WHISPER_MODEL_PATH` for stable startup.

## 3) HTTPS (required if your frontend is served via HTTPS)

If you later put this behind domain + HTTPS (Nginx/Caddy/Traefik), keep app and ASR on same origin and retain `/api` proxy.

## 4) Runtime ASR config in frontend

Frontend defaults are already aligned to Docker stack:

- `ASR_MODE = remote`
- `ASR_API_URL = /api`

Config file:

- `/Volumes/Data/MyAI/grace_english/app-config.js`

## 5) GitHub packaging

```bash
git add .
git commit -m "feat: dockerized web+asr stack for local and VPS deployment"
git push origin <branch>
```

Optional offline bundle:

```bash
./scripts/release-bundle.sh
```

This creates a tarball at project root (excluding `.git/.vercel/node_modules`).
