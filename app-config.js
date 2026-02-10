// app-config.js - Runtime configuration for local/production deployments
// Default uses same-origin reverse proxy path `/api` (recommended for Docker/VPS).
// If your ASR is deployed separately, set a full URL like `https://your-domain.com/transcribe`.
window.APP_CONFIG = window.APP_CONFIG || {};
window.APP_CONFIG.ASR_MODE = window.APP_CONFIG.ASR_MODE || 'remote';
window.APP_CONFIG.ASR_API_URL = window.APP_CONFIG.ASR_API_URL || '/api';
window.APP_CONFIG.ASR_TIMEOUT_MS = window.APP_CONFIG.ASR_TIMEOUT_MS || 20000;
window.APP_CONFIG.ASR_MIN_RECORD_MS_WORD = window.APP_CONFIG.ASR_MIN_RECORD_MS_WORD || 1200;
window.APP_CONFIG.ASR_MIN_RECORD_MS_SENTENCE = window.APP_CONFIG.ASR_MIN_RECORD_MS_SENTENCE || 1800;
window.APP_CONFIG.ASR_SILENCE_MS_WORD = window.APP_CONFIG.ASR_SILENCE_MS_WORD || 650;
window.APP_CONFIG.ASR_SILENCE_MS_SENTENCE = window.APP_CONFIG.ASR_SILENCE_MS_SENTENCE || 900;
window.APP_CONFIG.ASR_MAX_RECORD_MS_WORD = window.APP_CONFIG.ASR_MAX_RECORD_MS_WORD || 8000;
window.APP_CONFIG.ASR_MAX_RECORD_MS_SENTENCE = window.APP_CONFIG.ASR_MAX_RECORD_MS_SENTENCE || 12000;
// Lower default threshold to avoid false "no voice" on iPad/mobile mics
window.APP_CONFIG.ASR_RMS_THRESHOLD = window.APP_CONFIG.ASR_RMS_THRESHOLD || 0.006;
window.APP_CONFIG.ASR_PASS_STARS = window.APP_CONFIG.ASR_PASS_STARS || 3;
window.APP_CONFIG.PROGRESS_SYNC = window.APP_CONFIG.PROGRESS_SYNC !== false;
window.APP_CONFIG.PROGRESS_SYNC_CLIENT_ID = window.APP_CONFIG.PROGRESS_SYNC_CLIENT_ID || 'default';
window.APP_CONFIG.PROGRESS_SYNC_TIMEOUT_MS = window.APP_CONFIG.PROGRESS_SYNC_TIMEOUT_MS || 8000;
window.APP_CONFIG.PROGRESS_SYNC_DEBOUNCE_MS = window.APP_CONFIG.PROGRESS_SYNC_DEBOUNCE_MS || 1200;
