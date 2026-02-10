#!/usr/bin/env python3
"""
Build an incremental TTS queue from the full audio manifest.

Why:
- Treat `audio_generation_manifest.json` as a derived cache (built from source vocab/dialogue files).
- Only generate new/changed audio on each run.
- Avoid paying for duplicate synthesis jobs.

Usage:
  python3 scripts/build_incremental_audio_queue.py
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_text(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    # Normalize repeated whitespace so trivial formatting changes do not trigger re-generation.
    return " ".join(text.split())


def normalize_lower(value: Any) -> str:
    return normalize_text(value).lower()


def normalize_filter_list(values: List[str]) -> List[str]:
    cleaned = []
    for value in values:
        normalized = normalize_lower(value)
        if normalized:
            cleaned.append(normalized)
    return cleaned


def build_fingerprint(item: Dict[str, Any]) -> str:
    payload = {
        "category": normalize_text(item.get("category")),
        "series": normalize_text(item.get("series")),
        "unit": normalize_text(item.get("unit")),
        "type": normalize_text(item.get("type")),
        "line_no": normalize_text(item.get("line_no")),
        "role": normalize_text(item.get("role")),
        "speaker_name": normalize_text(item.get("speaker_name")),
        "speaker_gender": normalize_text(item.get("speaker_gender")),
        "text": normalize_text(item.get("text")),
        "translation": normalize_text(item.get("translation")),
        "word": normalize_text(item.get("word")),
        "phonetic": normalize_text(item.get("phonetic")),
        "audio_path": normalize_text(item.get("audio_path")),
        # Optional synthesis params (if present in future manifests)
        "provider": normalize_text(item.get("provider")),
        "model": normalize_text(item.get("model")),
        "voice": normalize_text(item.get("voice")),
        "speed": normalize_text(item.get("speed")),
        "pitch": normalize_text(item.get("pitch")),
        "style": normalize_text(item.get("style")),
    }
    encoded = json.dumps(payload, ensure_ascii=True, sort_keys=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def matches_filters(
    item: Dict[str, Any],
    category_filters: List[str],
    series_filters: List[str],
    unit_filters: List[str],
    source_filters: List[str],
) -> bool:
    if category_filters:
        if normalize_lower(item.get("category")) not in category_filters:
            return False
    if series_filters:
        if normalize_lower(item.get("series")) not in series_filters:
            return False
    if unit_filters:
        if normalize_lower(item.get("unit")) not in unit_filters:
            return False
    if source_filters:
        source_file = normalize_lower(item.get("source_file"))
        if not source_file:
            return False
        if not any(f in source_file for f in source_filters):
            return False
    return True


def ensure_parent(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)


def load_json(path: Path, default: Dict[str, Any]) -> Dict[str, Any]:
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def get_file_meta(path: Path) -> Dict[str, Any]:
    stat = path.stat()
    return {
        "file_mtime": stat.st_mtime,
        "file_size": stat.st_size,
    }


def write_pending_tsv(path: Path, items: List[Dict[str, Any]]) -> None:
    ensure_parent(path)
    fieldnames = [
        "audio_path",
        "category",
        "series",
        "unit",
        "type",
        "role",
        "speaker_name",
        "speaker_gender",
        "text",
        "translation",
        "reason",
        "fingerprint",
    ]
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, delimiter="\t")
        writer.writeheader()
        for item in items:
            writer.writerow({k: item.get(k, "") for k in fieldnames})


def main() -> int:
    parser = argparse.ArgumentParser(description="Build incremental TTS queue from full manifest")
    parser.add_argument(
        "--manifest",
        default="data/manifest/audio_generation_manifest.json",
        help="Path to full manifest json",
    )
    parser.add_argument(
        "--state",
        default="data/manifest/audio_generation_state.json",
        help="Path to incremental state json",
    )
    parser.add_argument(
        "--out-json",
        default="data/manifest/audio_generation_pending.json",
        help="Path to pending-only json output",
    )
    parser.add_argument(
        "--out-tsv",
        default="data/manifest/audio_tts_tasks_pending.tsv",
        help="Path to pending-only tsv output",
    )
    parser.add_argument(
        "--root",
        default=".",
        help="Project root used to resolve relative audio paths",
    )
    parser.add_argument(
        "--category",
        action="append",
        default=[],
        help="Filter by item.category (repeatable), e.g. --category vocabulary",
    )
    parser.add_argument(
        "--series",
        action="append",
        default=[],
        help="Filter by item.series (repeatable), e.g. --series 六年级下册",
    )
    parser.add_argument(
        "--unit",
        action="append",
        default=[],
        help="Filter by item.unit (repeatable), e.g. --unit 六年级下册 Unit 1",
    )
    parser.add_argument(
        "--source-file",
        action="append",
        default=[],
        help="Filter by item.source_file substring (repeatable), e.g. --source-file grade6b/unit1.json",
    )
    parser.add_argument(
        "--force-all",
        action="store_true",
        help="Force all filtered items into pending queue (full regeneration mode)",
    )
    args = parser.parse_args()

    root = Path(args.root).resolve()
    manifest_path = (root / args.manifest).resolve()
    state_path = (root / args.state).resolve()
    out_json_path = (root / args.out_json).resolve()
    out_tsv_path = (root / args.out_tsv).resolve()

    if not manifest_path.exists():
        raise FileNotFoundError(f"Manifest not found: {manifest_path}")

    manifest = load_json(manifest_path, default={})
    manifest_items = manifest.get("items") or []
    if not isinstance(manifest_items, list):
        raise ValueError("Manifest format error: 'items' must be a list")

    category_filters = normalize_filter_list(args.category)
    series_filters = normalize_filter_list(args.series)
    unit_filters = normalize_filter_list(args.unit)
    source_filters = normalize_filter_list(args.source_file)

    all_items = [
        item
        for item in manifest_items
        if isinstance(item, dict)
        and matches_filters(item, category_filters, series_filters, unit_filters, source_filters)
    ]

    state_default = {"version": 1, "updated_at": None, "items": {}}
    state = load_json(state_path, default=state_default)
    if not isinstance(state, dict):
        state = state_default
    state_items = state.setdefault("items", {})
    if not isinstance(state_items, dict):
        state_items = {}
        state["items"] = state_items

    pending: List[Dict[str, Any]] = []
    pending_reasons = Counter()
    synced_existing = 0
    synced_changed = 0

    run_time = now_iso()

    for raw in all_items:
        if not isinstance(raw, dict):
            continue

        item = dict(raw)
        audio_path_raw = normalize_text(item.get("audio_path"))
        if not audio_path_raw:
            item["reason"] = "missing_audio_path"
            item["fingerprint"] = build_fingerprint(item)
            pending.append(item)
            pending_reasons["missing_audio_path"] += 1
            continue

        if args.force_all:
            item["reason"] = "force_all"
            item["fingerprint"] = build_fingerprint(item)
            pending.append(item)
            pending_reasons["force_all"] += 1
            continue

        audio_path = (root / audio_path_raw).resolve()
        fingerprint = build_fingerprint(item)
        prev = state_items.get(audio_path_raw)

        exists = audio_path.exists()
        if not exists:
            item["reason"] = "missing_file"
            item["fingerprint"] = fingerprint
            pending.append(item)
            pending_reasons["missing_file"] += 1
            continue

        # Existing file path.
        file_meta = get_file_meta(audio_path)
        if not isinstance(prev, dict):
            # Bootstrap state for already-generated files.
            state_items[audio_path_raw] = {
                "fingerprint": fingerprint,
                "status": "detected_existing",
                "last_seen_at": run_time,
                **file_meta,
            }
            synced_existing += 1
            continue

        prev_fp = str(prev.get("fingerprint", ""))
        prev_mtime = float(prev.get("file_mtime", 0.0) or 0.0)

        if prev_fp == fingerprint:
            # No content change. Refresh file metadata.
            prev.update(file_meta)
            prev["last_seen_at"] = run_time
            prev["status"] = prev.get("status") or "ok"
            continue

        # Content changed while file exists.
        # If file mtime increased since last known baseline, assume user regenerated it.
        if file_meta["file_mtime"] > prev_mtime:
            prev.update(file_meta)
            prev["fingerprint"] = fingerprint
            prev["last_seen_at"] = run_time
            prev["status"] = "updated"
            synced_changed += 1
            continue

        item["reason"] = "content_changed"
        item["fingerprint"] = fingerprint
        pending.append(item)
        pending_reasons["content_changed"] += 1

    pending_payload = {
        "summary": {
            "generated_at": run_time,
            "source_manifest": str(manifest_path.relative_to(root)),
            "total_items_in_manifest": len(manifest_items),
            "total_items_after_filter": len(all_items),
            "pending_items": len(pending),
            "pending_counts": dict(pending_reasons),
            "state_file": str(state_path.relative_to(root)),
            "auto_synced_existing": synced_existing,
            "auto_synced_changed": synced_changed,
            "filters": {
                "category": category_filters,
                "series": series_filters,
                "unit": unit_filters,
                "source_file": source_filters,
            },
        },
        "items": pending,
    }

    ensure_parent(out_json_path)
    with out_json_path.open("w", encoding="utf-8") as f:
        json.dump(pending_payload, f, ensure_ascii=False, indent=2)

    write_pending_tsv(out_tsv_path, pending)

    state["updated_at"] = run_time
    ensure_parent(state_path)
    with state_path.open("w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=2)

    print(f"[incremental-audio] total_manifest={len(manifest_items)} total_filtered={len(all_items)} pending={len(pending)}")
    print(f"[incremental-audio] reasons={dict(pending_reasons)}")
    print(f"[incremental-audio] state synced existing={synced_existing}, changed={synced_changed}")
    print(f"[incremental-audio] wrote: {out_json_path}")
    print(f"[incremental-audio] wrote: {out_tsv_path}")
    print(f"[incremental-audio] wrote: {state_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
