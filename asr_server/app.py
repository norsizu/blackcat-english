import os
import re
import json
import sqlite3
import threading
import tempfile
import subprocess
from datetime import datetime, timezone
from typing import Optional, Dict, Any, Tuple

import numpy as np
import soundfile as sf
from fastapi import FastAPI, UploadFile, File, Form
from pydantic import BaseModel
from fastapi import Query
from fastapi.middleware.cors import CORSMiddleware
from faster_whisper import WhisperModel


APP = FastAPI(title="Grace English ASR")
app = APP

cors_env = os.getenv("CORS_ORIGINS", "*")
origins = [o.strip() for o in cors_env.split(",") if o.strip()]
if not origins:
    origins = ["*"]

APP.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

WHISPER_MODEL = os.getenv("WHISPER_MODEL", "base")
ASR_DEVICE = os.getenv("ASR_DEVICE", "cpu")
ASR_COMPUTE_TYPE = os.getenv("ASR_COMPUTE_TYPE", "int8")
WHISPER_MODEL_PATH = os.getenv("WHISPER_MODEL_PATH", "").strip()

MODEL = None
MODEL_ERROR = None
STATE_DB_LOCK = threading.Lock()
PROGRESS_DB_PATH = os.getenv("PROGRESS_DB_PATH", "/models/grace_progress.sqlite3").strip() or "/models/grace_progress.sqlite3"


class ProgressStatePayload(BaseModel):
    client_id: str = "default"
    data: Dict[str, Any]
    updated_at: Optional[str] = None


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def ensure_state_db():
    db_dir = os.path.dirname(PROGRESS_DB_PATH)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)
    with STATE_DB_LOCK:
        conn = sqlite3.connect(PROGRESS_DB_PATH)
        try:
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS progress_state (
                    client_id TEXT PRIMARY KEY,
                    payload TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def load_progress_state(client_id: str) -> Optional[Dict[str, Any]]:
    ensure_state_db()
    with STATE_DB_LOCK:
        conn = sqlite3.connect(PROGRESS_DB_PATH)
        conn.row_factory = sqlite3.Row
        try:
            row = conn.execute(
                "SELECT client_id, payload, updated_at FROM progress_state WHERE client_id = ?",
                (client_id,)
            ).fetchone()
            if not row:
                return None
            try:
                data = json.loads(row["payload"])
            except Exception:
                data = {}
            return {
                "client_id": row["client_id"],
                "data": data,
                "updated_at": row["updated_at"]
            }
        finally:
            conn.close()


def save_progress_state(client_id: str, data: Dict[str, Any], updated_at: Optional[str] = None) -> str:
    ensure_state_db()
    updated = updated_at or iso_now()
    payload = json.dumps(data or {}, ensure_ascii=False, separators=(",", ":"))
    with STATE_DB_LOCK:
        conn = sqlite3.connect(PROGRESS_DB_PATH)
        try:
            conn.execute(
                """
                INSERT INTO progress_state (client_id, payload, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(client_id) DO UPDATE SET
                    payload=excluded.payload,
                    updated_at=excluded.updated_at
                """,
                (client_id, payload, updated)
            )
            conn.commit()
        finally:
            conn.close()
    return updated


def get_model_ref() -> str:
    return WHISPER_MODEL_PATH if WHISPER_MODEL_PATH else WHISPER_MODEL


def ensure_model():
    global MODEL, MODEL_ERROR
    if MODEL is not None:
        return MODEL

    if MODEL_ERROR:
        raise RuntimeError(MODEL_ERROR)

    try:
        model_ref = get_model_ref()
        MODEL = WhisperModel(model_ref, device=ASR_DEVICE, compute_type=ASR_COMPUTE_TYPE)
        MODEL_ERROR = None
        return MODEL
    except Exception as e:
        MODEL_ERROR = str(e)
        raise

CONTRACTIONS = {
    "i'm": "im",
    "you're": "youre",
    "we're": "were",
    "they're": "theyre",
    "he's": "hes",
    "she's": "shes",
    "it's": "its",
    "that's": "thats",
    "there's": "theres",
    "can't": "cant",
    "cannot": "cant",
    "won't": "wont",
    "don't": "dont",
    "didn't": "didnt",
    "doesn't": "doesnt",
    "isn't": "isnt",
    "aren't": "arent",
    "wasn't": "wasnt",
    "weren't": "werent",
    "shouldn't": "shouldnt",
    "couldn't": "couldnt",
    "wouldn't": "wouldnt",
    "let's": "lets"
}


def normalize_text(text: str) -> str:
    if not text:
        return ""
    text = text.lower()
    for k, v in CONTRACTIONS.items():
        text = text.replace(k, v)
    text = re.sub(r"[^a-z0-9' ]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def levenshtein_distance(a_seq, b_seq) -> int:
    m, n = len(a_seq), len(b_seq)
    if m == 0:
        return n
    if n == 0:
        return m

    dp = list(range(n + 1))
    for i in range(1, m + 1):
        prev = dp[0]
        dp[0] = i
        for j in range(1, n + 1):
            temp = dp[j]
            if a_seq[i - 1] == b_seq[j - 1]:
                dp[j] = prev
            else:
                dp[j] = 1 + min(prev, dp[j], dp[j - 1])
            prev = temp
    return dp[n]


def char_similarity(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    dist = levenshtein_distance(a, b)
    base = max(len(a), len(b))
    return max(0.0, 1.0 - dist / max(1, base))


def phonetic_key(token: str) -> str:
    """Lightweight phonetic key for short-word robustness."""
    token = normalize_text(token).replace(" ", "")
    if not token:
        return ""
    token = token.replace("ph", "f").replace("ck", "k").replace("qu", "kw").replace("x", "ks")
    token = token.replace("th", "t").replace("z", "s")
    token = re.sub(r"(.)\1+", r"\1", token)
    token = re.sub(r"[aeiouy]+", "a", token)
    return token


def short_token_similarity(target_token: str, token: str) -> float:
    """Similarity tuned for 1-3 char words (is/a/am/the)."""
    if not target_token or not token:
        return 0.0
    lexical = char_similarity(target_token, token)
    length_ratio = min(len(target_token), len(token)) / max(1, max(len(target_token), len(token)))
    lexical *= 0.75 + 0.25 * length_ratio

    target_key = phonetic_key(target_token)
    token_key = phonetic_key(token)
    phonetic = char_similarity(target_key, token_key) if target_key and token_key else 0.0
    if abs(len(target_token) - len(token)) > 1:
        phonetic *= 0.7
    return max(lexical, phonetic)


def word_similarity(target: str, hypothesis: str) -> float:
    target = normalize_text(target)
    hypothesis = normalize_text(hypothesis)
    if not target:
        return 0.0
    if target == hypothesis:
        return 1.0

    target_words = target.split()
    hypo_words = hypothesis.split()
    if not target_words:
        return 0.0

    m, n = len(target_words), len(hypo_words)
    word_dist = levenshtein_distance(target_words, hypo_words)
    wer = word_dist / max(1, len(target_words))
    word_level_similarity = max(0.0, 1.0 - wer)

    # Single-word target: allow fuzzy token match to reduce false "1 star".
    if len(target_words) == 1:
        target_token = target_words[0]
        target_len = len(target_token)
        extra_tokens = max(0, len(hypo_words) - 1)
        
        # Exact single-token transcript is the strongest evidence.
        if len(hypo_words) == 1 and target_token == hypo_words[0]:
            return 1.0
        
        # Exact token exists but with extra tokens: keep high, apply length penalty.
        if target_token in hypo_words:
            if target_len <= 3:
                return max(0.0, min(1.0, 0.92 - 0.16 * extra_tokens))
            return max(0.0, min(1.0, 0.96 - 0.08 * extra_tokens))

        # Very short words (2-3 chars like "is", "a", "the", "am", "be")
        # need phonetic matching and must avoid substring false-positives
        # like target="is" matching hypothesis="this".
        if target_len <= 3:
            token_best = 0.0
            for token in hypo_words:
                token_best = max(token_best, short_token_similarity(target_token, token))

            full_char = char_similarity(target, hypothesis)
            # Penalize verbose hallucinations for single-word practice.
            token_score = token_best * max(0.6, 1.0 - 0.10 * extra_tokens)
            return max(word_level_similarity, token_score, full_char * 0.65)

        # Regular single-word matching
        token_best = 0.0
        for token in hypo_words:
            token_best = max(token_best, char_similarity(target_token, token))

        full_char = char_similarity(target, hypothesis)
        return max(word_level_similarity, token_best, full_char * 0.85)

    # Sentence target: keep word-level as main metric, add slight char-level robustness.
    overlap = 0
    if target_words:
        target_set = set(target_words)
        overlap = sum(1 for w in hypo_words if w in target_set)
    overlap_ratio = overlap / max(1, len(target_words))
    full_char = char_similarity(target, hypothesis)
    blended = word_level_similarity * 0.8 + full_char * 0.2
    return max(word_level_similarity, overlap_ratio * 0.9, blended)


def required_pass_stars(target_text: str) -> int:
    tokens = normalize_text(target_text).split()
    if len(tokens) == 1 and len(tokens[0]) <= 2:
        # Very short words are harder for mobile/browser mics.
        return 2
    return 3


def ffprobe_duration(path: str) -> float:
    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                path
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            check=False
        )
        return float(result.stdout.strip() or 0)
    except Exception:
        return 0.0


def score_to_stars(similarity: float, confidence: float, target_text: str = "") -> int:
    """Convert similarity to stars.
    
    Note: confidence is NOT used for scoring because browser/mobile
    microphones produce noisy audio that Whisper rates with low confidence
    even when the transcription is correct. We rely solely on text similarity.
    """
    tokens = normalize_text(target_text).split()
    is_very_short_word = len(tokens) == 1 and len(tokens[0]) <= 2
    if is_very_short_word:
        # Slightly relaxed curve for 1-2 char targets (e.g. "on", "in", "to").
        if similarity >= 0.90:
            return 5
        if similarity >= 0.78:
            return 4
        if similarity >= 0.55:
            return 3
        if similarity >= 0.38:
            return 2
        return 1

    if similarity >= 0.88:
        return 5
    if similarity >= 0.75:
        return 4
    if similarity >= 0.62:  # Lowered from 0.75 to allow more passes
        return 3
    if similarity >= 0.45:  # Lowered from 0.60
        return 2
    return 1


def transcribe_once(
    model: WhisperModel,
    wav_path: str,
    *,
    language: Optional[str],
    vad_filter: bool,
    beam_size: int,
    initial_prompt: Optional[str] = None,
    hotwords: Optional[str] = None
) -> Tuple[str, float]:
    kwargs = {
        "audio": wav_path,
        "language": language,
        "task": "transcribe",
        "beam_size": beam_size,
        "vad_filter": vad_filter,
        "initial_prompt": initial_prompt,
        "condition_on_previous_text": False,
        "temperature": 0.0
    }
    if hotwords:
        kwargs["hotwords"] = hotwords

    # `hotwords` is available in recent faster-whisper versions.
    # Keep backward compatibility for older runtimes.
    try:
        segments, _ = model.transcribe(**kwargs)
    except TypeError:
        kwargs.pop("hotwords", None)
        segments, _ = model.transcribe(**kwargs)

    text_parts = []
    logprobs = []
    for segment in segments:
        if segment.text:
            text_parts.append(segment.text.strip())
        if segment.avg_logprob is not None:
            logprobs.append(segment.avg_logprob)

    recognized = " ".join(text_parts).strip()
    confidence = float(np.mean(logprobs)) if logprobs else -1.0
    return recognized, confidence


@APP.get("/health")
async def health():
    state_db_error = None
    try:
        ensure_state_db()
    except Exception as e:
        state_db_error = str(e)
    return {
        "ok": MODEL_ERROR is None,
        "ready": MODEL is not None,
        "model": WHISPER_MODEL,
        "model_ref": get_model_ref(),
        "error": MODEL_ERROR,
        "progress_db_path": PROGRESS_DB_PATH,
        "progress_db_error": state_db_error
    }


@APP.get("/state/progress")
async def get_progress_state(client_id: str = Query("default")):
    cid = (client_id or "default").strip() or "default"
    try:
        state = load_progress_state(cid)
    except Exception as e:
        return {
            "ok": False,
            "found": False,
            "client_id": cid,
            "message": f"state_db_error: {e}"
        }

    if not state:
        return {
            "ok": True,
            "found": False,
            "client_id": cid
        }

    return {
        "ok": True,
        "found": True,
        "client_id": cid,
        "updated_at": state["updated_at"],
        "data": state["data"]
    }


@APP.post("/state/progress")
async def upsert_progress_state(payload: ProgressStatePayload):
    cid = (payload.client_id or "default").strip() or "default"
    try:
        updated_at = save_progress_state(cid, payload.data, payload.updated_at)
    except Exception as e:
        return {
            "ok": False,
            "client_id": cid,
            "message": f"state_db_error: {e}"
        }
    return {
        "ok": True,
        "client_id": cid,
        "updated_at": updated_at
    }


@APP.post("/asr/score")
async def score_asr(audio: UploadFile = File(...), target_text: str = Form("")):
    try:
        model = ensure_model()
    except Exception:
        return {
            "error": True,
            "message": "ASR 模型不可用，请检查网络、HF_ENDPOINT 或本地模型路径配置",
            "retry": True,
            "reason": "model_unavailable",
            "details": MODEL_ERROR
        }

    with tempfile.TemporaryDirectory() as tmp:
        raw_path = os.path.join(tmp, "input")
        wav_path = os.path.join(tmp, "input.wav")

        with open(raw_path, "wb") as f:
            f.write(await audio.read())

        raw_size = os.path.getsize(raw_path) if os.path.exists(raw_path) else 0
        if raw_size <= 0:
            return {
                "error": True,
                "message": "录音数据为空，请重试",
                "retry": True,
                "reason": "empty_audio"
            }

        # Convert to mono 16k wav
        convert_result = subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                raw_path,
                "-ar",
                "16000",
                "-ac",
                "1",
                "-f",
                "wav",
                wav_path
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False
        )

        wav_size = os.path.getsize(wav_path) if os.path.exists(wav_path) else 0
        if convert_result.returncode != 0 or wav_size <= 44:
            return {
                "error": True,
                "message": "录音格式无法解析，请重试",
                "retry": True,
                "reason": "decode_failed"
            }

        target_text_norm = normalize_text(target_text)
        target_words = target_text_norm.split()
        is_single_word_target = len(target_words) == 1
        is_very_short_word_target = is_single_word_target and len(target_words[0]) <= 2 if target_words else False
        pass_stars = required_pass_stars(target_text_norm)

        duration = ffprobe_duration(wav_path)
        min_duration = 0.65 if is_single_word_target else 0.4
        if duration < min_duration:
            # Return 1 star instead of error for too-short audio
            return {
                "recognized": "",
                "similarity": 0.0,
                "confidence": -1.0,
                "stars": 1,
                "pass": False,
                "pass_stars": pass_stars,
                "duration": duration,
                "message": "录音太短，多说两秒",
                "reason": "too_short",
                "mode": {"language": "en", "vad_filter": False, "beam_size": 2}
            }

        # Multi-pass fallback: common iPad/browser recordings may fail with strict VAD.
        # For single-word practice, use stronger decoding and target hotword bias
        # to reduce jitter between near-homophones like "teeth/tease/peace".
        if is_single_word_target:
            hotwords = target_text_norm
            if is_very_short_word_target:
                # 1-2 char words: prioritize low-latency decoding first.
                attempts = [
                    {"language": "en", "vad_filter": False, "beam_size": 2, "hotwords": hotwords},
                    {"language": "en", "vad_filter": True, "beam_size": 3, "hotwords": hotwords}
                ]
                early_stop_similarity = 0.58
            else:
                attempts = [
                    {"language": "en", "vad_filter": True, "beam_size": 5, "hotwords": hotwords},
                    {"language": "en", "vad_filter": False, "beam_size": 4, "hotwords": hotwords},
                    {"language": None, "vad_filter": False, "beam_size": 3, "hotwords": hotwords}
                ]
                early_stop_similarity = 0.88
        else:
            attempts = [
                {"language": "en", "vad_filter": True, "beam_size": 5, "hotwords": None},
                {"language": "en", "vad_filter": False, "beam_size": 2, "hotwords": None},
                {"language": None, "vad_filter": False, "beam_size": 2, "hotwords": None}
            ]
            early_stop_similarity = 0.93
        recognized = ""
        confidence = -1.0
        similarity = 0.0
        used_attempt: Dict[str, Any] = attempts[0]
        attempt_results = []
        for attempt in attempts:
            used_attempt = attempt
            try:
                recognized_i, confidence_i = transcribe_once(
                    model,
                    wav_path,
                    language=attempt["language"],
                    vad_filter=attempt["vad_filter"],
                    beam_size=attempt["beam_size"],
                    initial_prompt=target_text if target_text else None,
                    hotwords=attempt.get("hotwords")
                )
                if recognized_i:
                    similarity_i = word_similarity(target_text_norm, recognized_i) if target_text_norm else 0.0
                    attempt_results.append({
                        "recognized": recognized_i,
                        "confidence": confidence_i,
                        "similarity": similarity_i,
                        "attempt": attempt
                    })
                    # Early stop when we already have a very strong match.
                    if target_text_norm and similarity_i >= early_stop_similarity:
                        break
                    # Without target text, keep lowest-latency behavior.
                    if not target_text_norm:
                        break
            except Exception:
                continue

        # If no speech recognized, still give a score (1 star) instead of error
        # This ensures user always gets feedback
        if not attempt_results:
            return {
                "recognized": "",
                "similarity": 0.0,
                "confidence": -1.0,
                "stars": 1,
                "pass": False,
                "pass_stars": pass_stars,
                "duration": duration,
                "message": "没听清，再大声试试",
                "reason": "no_speech",
                "mode": {
                    "language": used_attempt["language"] or "auto",
                    "vad_filter": used_attempt["vad_filter"],
                    "beam_size": used_attempt["beam_size"]
                }
            }

        # Select the best attempt by target similarity, then confidence.
        best_result = max(attempt_results, key=lambda x: (x["similarity"], x["confidence"]))
        recognized = best_result["recognized"]
        confidence = best_result["confidence"]
        similarity = best_result["similarity"]
        used_attempt = best_result["attempt"]

        stars = score_to_stars(similarity, confidence, target_text_norm)

        return {
            "recognized": recognized,
            "similarity": round(similarity, 4),
            "confidence": round(confidence, 4),
            "stars": stars,
            "pass": stars >= pass_stars,
            "pass_stars": pass_stars,
            "duration": duration,
            "mode": {
                "language": used_attempt["language"] or "auto",
                "vad_filter": used_attempt["vad_filter"],
                "beam_size": used_attempt["beam_size"]
            }
        }
