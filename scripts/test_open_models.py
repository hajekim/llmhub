"""Offline unit tests for scripts/update_open_models.py."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import update_open_models as uom


def _entry(in_mtok: float, out_mtok: float) -> dict:
    return {
        "input_cost_per_token": in_mtok / 1_000_000,
        "output_cost_per_token": out_mtok / 1_000_000,
    }


def test_extract_mtok_price_validation():
    assert uom.extract_mtok_price(_entry(0.25, 0.70)) == (0.25, 0.7)
    assert uom.extract_mtok_price(_entry(1.0, 0.5)) is None  # output < input rejected
    assert uom.extract_mtok_price(_entry(0, 0.5)) is None
    assert uom.extract_mtok_price({"input_cost_per_token": True, "output_cost_per_token": 1e-6}) is None
    assert uom.extract_mtok_price({"input_cost_per_token": float("nan"), "output_cost_per_token": 1e-6}) is None
    assert uom.extract_mtok_price({}) is None


def test_refresh_updates_prices_preserves_missing_and_adds_new():
    existing = {
        "last_updated": "2026-05-09T00:00:00Z",
        "sources": {"aws": "https://aws.amazon.com/bedrock/pricing/"},
        "notes": {},
        "models": [
            {
                "id": "grok-4-20",
                "name": "Grok 4.20",
                "family": "grok",
                "aws": None,
                "gcp": {"input": 2.0, "output": 6.0},
                "azure": {"input": 2.0, "output": 6.0},
            },
            {
                "id": "mistral-medium-3",
                "name": "Mistral Medium 3",
                "family": "mistral",
                "aws": {"input": 0.5, "output": 1.5},
                "gcp": {"input": 0.4, "output": 2.0},
                "azure": None,
            },
        ],
    }
    catalog = {
        "vertex_ai/xai/grok-4.20-reasoning": _entry(1.25, 2.50),
        "azure_ai/grok-4-20-reasoning": _entry(1.25, 2.50),
        "global.xai.grok-4.7": _entry(2.0, 6.0),
        "vertex_ai/xai/grok-4.7": _entry(2.0, 6.0),
        "azure_ai/grok-4.7": _entry(2.0, 6.0),
    }

    updated, changes, warnings = uom.refresh_open_models(
        existing,
        catalog,
        deprecated_names={"grok 4.1 fast"},
        now_iso="2026-12-27T00:00:00Z",
    )
    by_id = {m["id"]: m for m in updated["models"]}

    assert updated["last_updated"] == "2026-12-27T00:00:00Z"
    assert by_id["grok-4-20"]["gcp"] == {"input": 1.25, "output": 2.5}
    assert by_id["grok-4-20"]["azure"] == {"input": 1.25, "output": 2.5}
    # Preserved existing AWS/GCP fallback when absent from mock catalog
    assert by_id["mistral-medium-3"]["aws"] == {"input": 0.5, "output": 1.5}
    assert by_id["mistral-medium-3"]["gcp"] == {"input": 0.4, "output": 2.0}
    # Newly added Grok 4.7 with Global note on AWS
    assert by_id["grok-4-7"]["aws"] == {"input": 2.0, "output": 6.0, "note": "Global 기준"}
    assert any("Grok 4.20 (GCP)" in c for c in changes)
    assert any("신규 모델 Grok 4.7" in c for c in changes)
    assert isinstance(warnings, list)


def test_anomaly_guard_blocks_extreme_price_jump():
    existing = {
        "last_updated": "2026-05-09T00:00:00Z",
        "sources": {},
        "notes": {},
        "models": [
            {
                "id": "llama-3-3-70b",
                "name": "Llama 3.3 70B",
                "family": "meta",
                "aws": {"input": 0.72, "output": 0.72},
                "gcp": None,
                "azure": None,
            }
        ],
    }
    catalog = {"meta.llama3-3-70b-instruct-v1:0": _entry(10.0, 20.0)}  # >13x jump

    updated, _changes, warnings = uom.refresh_open_models(existing, catalog, force=False)
    by_id = {m["id"]: m for m in updated["models"]}
    assert by_id["llama-3-3-70b"]["aws"] == {"input": 0.72, "output": 0.72}
    assert any("이상치 보류" in w for w in warnings)

    forced, _changes2, _warnings2 = uom.refresh_open_models(existing, catalog, force=True)
    forced_by_id = {m["id"]: m for m in forced["models"]}
    assert forced_by_id["llama-3-3-70b"]["aws"] == {"input": 10.0, "output": 20.0}

    # Downward >5x drop is also blocked unless forced
    drop_catalog = {"meta.llama3-3-70b-instruct-v1:0": _entry(0.05, 0.05)}
    dropped, _changes3, warnings3 = uom.refresh_open_models(existing, drop_catalog, force=False)
    dropped_by_id = {m["id"]: m for m in dropped["models"]}
    assert dropped_by_id["llama-3-3-70b"]["aws"] == {"input": 0.72, "output": 0.72}
    assert any("이상치 보류" in w for w in warnings3)


def test_preserves_existing_note_and_skips_timestamp_bump_when_unchanged():
    existing = {
        "last_updated": "2026-12-20T00:00:00Z",
        "sources": {},
        "notes": {},
        "models": [
            {
                "id": "llama-3-3-70b",
                "name": "Llama 3.3 70B",
                "family": "meta",
                "aws": {"input": 0.72, "output": 0.72, "note": "Custom Region"},
                "gcp": None,
                "azure": None,
            }
        ],
    }
    catalog = {"meta.llama3-3-70b-instruct-v1:0": _entry(0.72, 0.72)}
    updated, changes, _warnings = uom.refresh_open_models(existing, catalog)
    by_id = {m["id"]: m for m in updated["models"]}
    assert changes == []
    assert updated["last_updated"] == "2026-12-20T00:00:00Z"
    assert by_id["llama-3-3-70b"]["aws"] == {"input": 0.72, "output": 0.72, "note": "Custom Region"}
