#!/usr/bin/env python3
"""
LLMHub 오픈 모델(CSP 서버리스) 가격 자동 갱신 스크립트.
LiteLLM 공식 model_prices_and_context_window.json에서 AWS Bedrock / GCP Model Garden /
Azure AI Foundry 단가를 결정론적 키 매핑으로 수집해 open-models.json을 갱신한다.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).parent.parent
OPEN_MODELS_FILE = ROOT / "open-models.json"
PRICES_FILE = ROOT / "prices.json"
SUMMARY_FILE = ROOT / "open_model_changes.txt"

LITELLM_PRICES_URL = (
    "https://raw.githubusercontent.com/BerriAI/litellm/main/"
    "model_prices_and_context_window.json"
)
MAX_JUMP_RATIO = 5.0
CSPS = ("aws", "gcp", "azure")

# Explicit, auditable LiteLLM key registry per model and CSP.
# Order inside each CSP list defines lookup priority; optional "notes" attaches per-CSP region notes.
CSP_MODEL_SPECS: list[dict[str, Any]] = [
    {
        "id": "llama-3-3-70b",
        "name": "Llama 3.3 70B",
        "family": "meta",
        "aws": ["meta.llama3-3-70b-instruct-v1:0", "us.meta.llama3-3-70b-instruct-v1:0"],
        "gcp": ["vertex_ai/meta/llama-3.3-70b-instruct-maas"],
        "azure": ["azure_ai/Llama-3.3-70B-Instruct"],
    },
    {
        "id": "llama-4-scout",
        "name": "Llama 4 Scout 17B",
        "family": "meta",
        "aws": ["meta.llama4-scout-17b-instruct-v1:0", "us.meta.llama4-scout-17b-instruct-v1:0"],
        "gcp": [
            "vertex_ai/meta/llama-4-scout-17b-16e-instruct-maas",
            "vertex_ai/meta/llama-4-scout-17b-128e-instruct-maas",
        ],
        "azure": ["azure_ai/Llama-4-Scout-17B-16E-Instruct"],
    },
    {
        "id": "llama-4-maverick",
        "name": "Llama 4 Maverick 17B",
        "family": "meta",
        "aws": ["meta.llama4-maverick-17b-instruct-v1:0", "us.meta.llama4-maverick-17b-instruct-v1:0"],
        "gcp": [
            "vertex_ai/meta/llama-4-maverick-17b-128e-instruct-maas",
            "vertex_ai/meta/llama-4-maverick-17b-16e-instruct-maas",
        ],
        "azure": ["azure_ai/Llama-4-Maverick-17B-128E-Instruct-FP8"],
    },
    {
        "id": "mistral-small-3-1",
        "name": "Mistral Small 3.1",
        "family": "mistral",
        "aws": [],
        "gcp": ["vertex_ai/mistral-small-2503", "vertex_ai/mistral-small-2503@001"],
        "azure": ["azure_ai/mistral-small-2503"],
    },
    {
        "id": "ministral-3b",
        "name": "Ministral 3B",
        "family": "mistral",
        "aws": ["mistral.ministral-3-3b-instruct"],
        "gcp": [],
        "azure": ["azure_ai/ministral-3b"],
    },
    {
        "id": "ministral-8b",
        "name": "Ministral 8B",
        "family": "mistral",
        "aws": ["mistral.ministral-3-8b-instruct"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "ministral-14b",
        "name": "Ministral 14B",
        "family": "mistral",
        "aws": ["mistral.ministral-3-14b-instruct"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "codestral-2",
        "name": "Codestral 2",
        "family": "mistral",
        "aws": [],
        "gcp": ["vertex_ai/codestral-2", "vertex_ai/mistralai/codestral-2"],
        "azure": [],
    },
    {
        "id": "magistral-small-1-2",
        "name": "Magistral Small 1.2",
        "family": "mistral",
        "aws": ["mistral.magistral-small-2509"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "mistral-medium-3",
        "name": "Mistral Medium 3",
        "family": "mistral",
        "aws": [],
        "gcp": ["vertex_ai/mistral-medium-3", "vertex_ai/mistralai/mistral-medium-3"],
        "azure": [],
    },
    {
        "id": "devstral-2-123b",
        "name": "Devstral 2 123B",
        "family": "mistral",
        "aws": ["mistral.devstral-2-123b"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "deepseek-v3",
        "name": "DeepSeek V3",
        "family": "deepseek",
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/deepseek-v3-0324"],
    },
    {
        "id": "deepseek-v3-1",
        "name": "DeepSeek V3.1",
        "family": "deepseek",
        "aws": ["bedrock_mantle/deepseek.v3.1"],
        "gcp": ["vertex_ai/deepseek-ai/deepseek-v3.1-maas"],
        "azure": ["azure_ai/deepseek-v3.1"],
    },
    {
        "id": "deepseek-v3-2",
        "name": "DeepSeek V3.2",
        "family": "deepseek",
        "aws": ["bedrock/us-east-1/deepseek.v3.2", "us.deepseek.v3.2", "deepseek.v3.2"],
        "gcp": ["vertex_ai/deepseek-ai/deepseek-v3.2-maas"],
        "azure": ["azure_ai/deepseek-v3.2"],
        "notes": {"aws": "AP/EU only (not in US East)"},
    },
    {
        "id": "deepseek-r1-0528",
        "name": "DeepSeek R1",
        "family": "deepseek",
        "aws": ["deepseek.r1-v1:0", "us.deepseek.r1-v1:0"],
        "gcp": ["vertex_ai/deepseek-ai/deepseek-r1-0528-maas"],
        "azure": ["azure_ai/deepseek-r1"],
    },
    {
        "id": "deepseek-v4-1-flash",
        "name": "DeepSeek V4.1 Flash",
        "family": "deepseek",
        "aws": [],
        "gcp": ["vertex_ai/deepseek-ai/deepseek-v4.1-flash-maas"],
        "azure": ["azure_ai/deepseek-v4.1-flash"],
    },
    {
        "id": "deepseek-v4-pro",
        "name": "DeepSeek V4 Pro",
        "family": "deepseek",
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/deepseek-v4-pro"],
    },
    {
        "id": "qwen3-32b",
        "name": "Qwen3 32B",
        "family": "qwen",
        "aws": ["qwen.qwen3-32b-v1:0"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "qwen3-coder-30b",
        "name": "Qwen3 Coder 30B",
        "family": "qwen",
        "aws": ["qwen.qwen3-coder-30b-a3b-v1:0"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "qwen3-80b",
        "name": "Qwen3 80B",
        "family": "qwen",
        "aws": ["qwen.qwen3-next-80b-a3b"],
        "gcp": ["vertex_ai/qwen/qwen3-next-80b-a3b-instruct-maas"],
        "azure": [],
    },
    {
        "id": "qwen3-235b",
        "name": "Qwen3 235B",
        "family": "qwen",
        "aws": ["qwen.qwen3-235b-a22b-2507-v1:0"],
        "gcp": ["vertex_ai/qwen/qwen3-235b-a22b-instruct-2507-maas"],
        "azure": [],
    },
    {
        "id": "qwen3-coder-480b",
        "name": "Qwen3 Coder 480B",
        "family": "qwen",
        "aws": ["qwen.qwen3-coder-480b-a35b-v1:0"],
        "gcp": ["vertex_ai/qwen/qwen3-coder-480b-a35b-instruct-maas"],
        "azure": [],
    },
    {
        "id": "gemma-3-4b",
        "name": "Gemma 3 4B",
        "family": "gemma",
        "aws": ["google.gemma-3-4b-it"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "gemma-3-12b",
        "name": "Gemma 3 12B",
        "family": "gemma",
        "aws": ["google.gemma-3-12b-it"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "gemma-3-27b",
        "name": "Gemma 3 27B",
        "family": "gemma",
        "aws": ["google.gemma-3-27b-it"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "gemma-4-26b",
        "name": "Gemma 4 26B",
        "family": "gemma",
        "aws": [],
        "gcp": ["vertex_ai/google/gemma-4-26b-a4b-it-maas", "vertex_ai/gemma-4-26b-a4b-it"],
        "azure": [],
    },
    {
        "id": "grok-3",
        "name": "Grok 3",
        "family": "grok",
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/grok-3"],
    },
    {
        "id": "grok-3-mini",
        "name": "Grok 3 Mini",
        "family": "grok",
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/grok-3-mini"],
    },
    {
        "id": "grok-code-fast-1",
        "name": "Grok Code Fast 1",
        "family": "grok",
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/grok-code-fast-1"],
    },
    {
        "id": "grok-4",
        "name": "Grok 4",
        "family": "grok",
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/grok-4"],
    },
    {
        "id": "grok-4-1-fast",
        "name": "Grok 4.1 Fast",
        "family": "grok",
        "deprecated": True,
        "aws": [],
        "gcp": ["vertex_ai/xai/grok-4.1-fast-reasoning", "vertex_ai/xai/grok-4.1-fast-non-reasoning"],
        "azure": ["azure_ai/grok-4-1-fast-reasoning", "azure_ai/grok-4-1-fast-non-reasoning"],
    },
    {
        "id": "grok-4-20",
        "name": "Grok 4.20",
        "family": "grok",
        "aws": [],
        "gcp": ["vertex_ai/xai/grok-4.20-reasoning", "vertex_ai/xai/grok-4.20-non-reasoning"],
        "azure": ["azure_ai/grok-4-20-reasoning", "azure_ai/grok-4-20-non-reasoning"],
    },
    {
        "id": "grok-4-3",
        "name": "Grok 4.3",
        "family": "grok",
        "aws": [],
        "gcp": ["vertex_ai/xai/grok-4.3"],
        "azure": ["azure_ai/grok-4.3"],
    },
    {
        "id": "grok-4-6",
        "name": "Grok 4.6",
        "family": "grok",
        "aws": ["global.xai.grok-4.6", "us.xai.grok-4.6"],
        "gcp": ["vertex_ai/xai/grok-4.6"],
        "azure": ["azure_ai/grok-4.6"],
        "notes": {"aws": "Global"},
    },
    {
        "id": "grok-4-7",
        "name": "Grok 4.7",
        "family": "grok",
        "aws": ["global.xai.grok-4.7", "us.xai.grok-4.7"],
        "gcp": ["vertex_ai/xai/grok-4.7"],
        "azure": ["azure_ai/grok-4.7"],
        "notes": {"aws": "Global"},
    },
]


def fetch_litellm_catalog(timeout: int = 20) -> dict[str, Any]:
    resp = requests.get(LITELLM_PRICES_URL, timeout=timeout)
    resp.raise_for_status()
    payload = resp.json()
    if not isinstance(payload, dict) or len(payload) < 100:
        raise ValueError("LiteLLM 카탈로그 응답이 비정상적입니다.")
    return payload


def extract_mtok_price(entry: Any) -> tuple[float, float] | None:
    if not isinstance(entry, dict):
        return None
    ic = entry.get("input_cost_per_token")
    oc = entry.get("output_cost_per_token")
    if (
        isinstance(ic, bool)
        or isinstance(oc, bool)
        or not isinstance(ic, (int, float))
        or not isinstance(oc, (int, float))
    ):
        return None
    if not (math.isfinite(ic) and math.isfinite(oc)):
        return None
    inp = round(float(ic) * 1_000_000, 4)
    out = round(float(oc) * 1_000_000, 4)
    if inp <= 0 or out <= 0 or out < inp:
        return None
    return inp, out


def is_anomalous_jump(old: dict[str, Any] | None, new_in: float, new_out: float) -> bool:
    if not old:
        return False
    old_in = float(old.get("input", 0))
    old_out = float(old.get("output", 0))
    if old_in > 0 and (new_in / old_in > MAX_JUMP_RATIO or old_in / new_in > MAX_JUMP_RATIO):
        return True
    if old_out > 0 and (new_out / old_out > MAX_JUMP_RATIO or old_out / new_out > MAX_JUMP_RATIO):
        return True
    return False


def refresh_open_models(
    existing_data: dict[str, Any],
    litellm_catalog: dict[str, Any],
    deprecated_names: set[str] | None = None,
    *,
    force: bool = False,
    now_iso: str | None = None,
) -> tuple[dict[str, Any], list[str], list[str]]:
    """
    Merge LiteLLM CSP prices into open-models.json structure.
    Returns (updated_data, changes, warnings).
    """
    dep_names = {n.lower() for n in (deprecated_names or set())}
    existing_by_id = {m["id"]: m for m in existing_data.get("models", [])}

    updated_models: list[dict[str, Any]] = []
    changes: list[str] = []
    warnings: list[str] = []

    for spec in CSP_MODEL_SPECS:
        mid = spec["id"]
        name = spec["name"]
        prev = existing_by_id.get(mid)
        is_new_model = prev is None

        model_out: dict[str, Any] = {
            "id": mid,
            "name": name,
            "family": spec["family"],
        }
        if spec.get("deprecated") or name.lower() in dep_names or (prev and prev.get("deprecated")):
            model_out["deprecated"] = True

        spec_notes = spec.get("notes") or {}
        has_any_csp = False

        for csp in CSPS:
            prev_csp = prev.get(csp) if prev else None
            resolved: tuple[float, float] | None = None
            for key in spec.get(csp, []):
                resolved = extract_mtok_price(litellm_catalog.get(key))
                if resolved is not None:
                    break

            if resolved is not None:
                new_in, new_out = resolved
                if not force and is_anomalous_jump(prev_csp, new_in, new_out):
                    warnings.append(
                        f"이상치 보류: {name} ({csp.upper()}) "
                        f"${prev_csp['input']}/${prev_csp['output']} -> ${new_in}/${new_out}"
                    )
                    model_out[csp] = prev_csp
                    has_any_csp = has_any_csp or (prev_csp is not None)
                    continue

                entry: dict[str, Any] = {"input": new_in, "output": new_out}
                note = spec_notes.get(csp) if csp in spec_notes else (prev_csp.get("note") if prev_csp else None)
                if note:
                    entry["note"] = note
                model_out[csp] = entry
                has_any_csp = True

                if prev_csp is None:
                    if not is_new_model:
                        changes.append(f"+ {name} ({csp.upper()}): ${new_in}/${new_out}")
                elif (
                    abs(prev_csp.get("input", 0) - new_in) > 1e-6
                    or abs(prev_csp.get("output", 0) - new_out) > 1e-6
                ):
                    changes.append(
                        f"~ {name} ({csp.upper()}): "
                        f"${prev_csp['input']}/${prev_csp['output']} -> ${new_in}/${new_out}"
                    )
            else:
                model_out[csp] = prev_csp
                if prev_csp is not None:
                    has_any_csp = True

        if not has_any_csp:
            warnings.append(f"스킵됨 (제공 CSP 없음): {name}")
            continue

        if is_new_model:
            avail = ", ".join(
                f"{c.upper()} ${model_out[c]['input']}/${model_out[c]['output']}"
                for c in CSPS
                if model_out.get(c) is not None
            )
            changes.append(f"+ 신규 모델 {name}: {avail}")

        updated_models.append(model_out)

    prev_ts = existing_data.get("last_updated")
    ts = (
        now_iso
        or (
            datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            if (changes or force or not prev_ts)
            else prev_ts
        )
    )
    notes = dict(existing_data.get("notes") or {})
    notes["automation"] = "Automated refresh from LiteLLM model_prices_and_context_window.json"

    result = {
        "last_updated": ts,
        "sources": existing_data.get("sources") or {},
        "notes": notes,
        "models": updated_models,
    }
    return result, changes, warnings


def load_deprecated_direct_names() -> set[str]:
    if not PRICES_FILE.exists():
        return set()
    prices_data = json.loads(PRICES_FILE.read_text(encoding="utf-8"))
    return {
        m["name"].lower()
        for m in prices_data.get("models", [])
        if m.get("deprecated") and m.get("name")
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Refresh open-models.json from LiteLLM CSP pricing")
    parser.add_argument("--dry-run", action="store_true", help="Do not write open-models.json")
    parser.add_argument("--force", action="store_true", help="Bypass >5x price jump anomaly guard")
    parser.add_argument("--write-summary", action="store_true", help="Write open_model_changes.txt")
    args = parser.parse_args()

    existing_data = json.loads(OPEN_MODELS_FILE.read_text(encoding="utf-8"))
    catalog = fetch_litellm_catalog()
    dep_names = load_deprecated_direct_names()

    updated, changes, warnings = refresh_open_models(
        existing_data,
        catalog,
        dep_names,
        force=args.force,
    )

    for w in warnings:
        print(f"[WARN] {w}", file=sys.stderr)

    print(f"[INFO] 오픈 모델 {len(updated['models'])}개 처리, 변경 {len(changes)}건, 경고 {len(warnings)}건")
    for c in changes:
        print(f"  {c}")

    if args.write_summary:
        lines = list(changes)
        if warnings:
            lines.extend(f"[WARN] {w}" for w in warnings)
        summary_text = "\n".join(lines) if lines else "오픈 모델 가격 변동 없음"
        SUMMARY_FILE.write_text(summary_text + "\n", encoding="utf-8")

    if not args.dry_run:
        OPEN_MODELS_FILE.write_text(
            json.dumps(updated, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"[OK] {OPEN_MODELS_FILE.name} 갱신 완료 ({updated['last_updated']})")


if __name__ == "__main__":
    main()
