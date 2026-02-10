# ASR Server (faster-whisper)

## Build & Run (Docker)

```bash
cd asr_server

docker build -t grace-asr .

docker run -d \
  --name grace-asr \
  -p 8000:8000 \
  -e WHISPER_MODEL=base \
  -e WHISPER_MODEL_PATH=/models/faster-whisper-base \
  -e ASR_DEVICE=cpu \
  -e ASR_COMPUTE_TYPE=int8 \
  -e CORS_ORIGINS=* \
  -v $(pwd)/../asr_models:/models \
  grace-asr
```

## Pre-download model to local disk (recommended)

From project root:

```bash
./scripts/download-whisper-model.sh base
```

Then set:

```bash
WHISPER_MODEL_PATH=/models/faster-whisper-base
```

## Health Check

```bash
curl http://localhost:8000/health
```

## API

`POST /asr/score`

- form-data
  - `audio`: audio file (webm/mp4/wav)
  - `target_text`: expected sentence

Response:
```json
{
  "recognized": "i often go swimming on sunday",
  "similarity": 0.87,
  "confidence": -0.32,
  "stars": 4,
  "pass": true,
  "duration": 3.52
}
```

## Notes
- Use HTTPS + CORS allowlist in production.
- You can switch to `small` for higher accuracy:
  - `WHISPER_MODEL=small`
