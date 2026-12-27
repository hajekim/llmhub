"""Offline unit tests for scripts/update_open_models.py."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import update_open_models as uom


def _entry(
    in_mtok: float,
    out_mtok: float,
    *,
    max_input_tokens: int | None = None,
    provider: str | None = None,
) -> dict:
    out: dict = {
        "input_cost_per_token": in_mtok / 1_000_000,
        "output_cost_per_token": out_mtok / 1_000_000,
    }
    if max_input_tokens is not None:
        out["max_input_tokens"] = max_input_tokens
    if provider is not None:
        out["litellm_provider"] = provider
    return out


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
        "vertex_ai/xai/grok-4.20-reasoning": _entry(
            1.25, 2.50, max_input_tokens=2_000_000, provider="vertex_ai"
        ),
        "azure_ai/grok-4-20-reasoning": _entry(1.25, 2.50, max_input_tokens=262_000, provider="azure_ai"),
        "global.xai.grok-4.7": _entry(2.0, 6.0, max_input_tokens=524_288, provider="bedrock_converse"),
        "us.xai.grok-4.7": _entry(2.0, 6.0, max_input_tokens=524_288, provider="bedrock_converse"),
        "vertex_ai/xai/grok-4.7": _entry(2.0, 6.0, max_input_tokens=524_288, provider="vertex_ai"),
        "azure_ai/grok-4.7": _entry(2.0, 6.0, max_input_tokens=500_000, provider="azure_ai"),
    }
    gloc = {
        "grok-4-20": {"global": True, "regions": []},
        "grok-4-7": {"global": True, "regions": ["us"]},
        "mistral-medium-3": {"global": False, "regions": ["europe-west4", "us-central1"]},
    }

    updated, changes, warnings = uom.refresh_open_models(
        existing,
        catalog,
        deprecated_names={"grok 4.1 fast"},
        google_locations=gloc,
        now_iso="2026-12-27T00:00:00Z",
    )
    by_id = {m["id"]: m for m in updated["models"]}

    assert updated["last_updated"] == "2026-12-27T00:00:00Z"
    assert by_id["grok-4-20"]["max_context_tokens"] == 2_000_000
    assert by_id["grok-4-20"]["license"] == "Proprietary (xAI)"
    assert by_id["grok-4-20"]["gcp"]["input"] == 1.25
    assert by_id["grok-4-20"]["gcp"]["output"] == 2.5
    assert by_id["grok-4-20"]["gcp"]["model_id"] == "grok-4.20-reasoning"
    assert by_id["grok-4-20"]["gcp"]["global_endpoint"] is True
    assert by_id["grok-4-20"]["azure"]["input"] == 1.25
    assert by_id["grok-4-20"]["azure"]["output"] == 2.5
    assert by_id["grok-4-20"]["azure"]["global_endpoint"] is True
    assert by_id["grok-4-20"]["azure"]["zdr"]["status"] == "enterprise_only"

    # Preserved existing AWS/GCP fallback when absent from mock catalog
    assert by_id["mistral-medium-3"]["aws"]["input"] == 0.5
    assert by_id["mistral-medium-3"]["aws"]["output"] == 1.5
    assert by_id["mistral-medium-3"]["gcp"]["input"] == 0.4
    assert by_id["mistral-medium-3"]["gcp"]["output"] == 2.0
    assert by_id["mistral-medium-3"]["gcp"]["regions"] == ["europe-west4", "us-central1"]

    # Newly added Grok 4.7 with Global note, model_id, endpoint_url, and regions on AWS
    g47_aws = by_id["grok-4-7"]["aws"]
    assert g47_aws["input"] == 2.0
    assert g47_aws["output"] == 6.0
    assert g47_aws["note"] == "Global"
    assert g47_aws["model_id"] == "global.xai.grok-4.7"
    assert g47_aws["global_endpoint"] is True
    assert g47_aws["regions"] == ["us"]
    assert g47_aws["zdr"]["status"] == "supported"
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
    catalog = {"meta.llama3-3-70b-instruct-v1:0": _entry(10.0, 20.0, provider="bedrock_converse")}

    updated, _changes, warnings = uom.refresh_open_models(existing, catalog, force=False)
    by_id = {m["id"]: m for m in updated["models"]}
    assert by_id["llama-3-3-70b"]["aws"]["input"] == 0.72
    assert by_id["llama-3-3-70b"]["aws"]["output"] == 0.72
    assert any("이상치 보류" in w for w in warnings)

    forced, _changes2, _warnings2 = uom.refresh_open_models(existing, catalog, force=True)
    forced_by_id = {m["id"]: m for m in forced["models"]}
    assert forced_by_id["llama-3-3-70b"]["aws"]["input"] == 10.0
    assert forced_by_id["llama-3-3-70b"]["aws"]["output"] == 20.0

    # Downward >5x drop is also blocked unless forced
    drop_catalog = {"meta.llama3-3-70b-instruct-v1:0": _entry(0.05, 0.05, provider="bedrock_converse")}
    dropped, _changes3, warnings3 = uom.refresh_open_models(existing, drop_catalog, force=False)
    dropped_by_id = {m["id"]: m for m in dropped["models"]}
    assert dropped_by_id["llama-3-3-70b"]["aws"]["input"] == 0.72
    assert dropped_by_id["llama-3-3-70b"]["aws"]["output"] == 0.72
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
    catalog = {"meta.llama3-3-70b-instruct-v1:0": _entry(0.72, 0.72, provider="bedrock_converse")}
    updated, changes, _warnings = uom.refresh_open_models(existing, catalog)
    by_id = {m["id"]: m for m in updated["models"]}
    assert changes == []
    assert updated["last_updated"] == "2026-12-20T00:00:00Z"
    assert by_id["llama-3-3-70b"]["aws"]["note"] == "Custom Region"


def test_aws_region_discovery_maps_au_and_blocks_cross_csp_leaks():
    catalog = {
        "meta.llama4-maverick-17b-instruct-v1:0": _entry(
            0.24, 0.97, max_input_tokens=1_000_000, provider="bedrock_converse"
        ),
        "au.meta.llama4-maverick-17b-instruct-v1:0": _entry(0.24, 0.97, provider="bedrock_converse"),
        "bedrock/ap-northeast-1/meta.llama4-maverick-17b-instruct-v1:0": _entry(
            0.24, 0.97, provider="bedrock"
        ),
        "vertex_ai/meta/llama-4-maverick-17b-128e-instruct-maas": _entry(
            0.35, 1.15, max_input_tokens=1_000_000, provider="vertex_ai-llama_models"
        ),
    }
    gloc = {
        "llama-4-maverick-17b-128e": {"global": False, "regions": ["us-east5"]},
    }
    updated, _changes, _warnings = uom.refresh_open_models(
        {"models": []}, catalog, google_locations=gloc
    )
    m = next(x for x in updated["models"] if x["id"] == "llama-4-maverick")

    assert m["license"] == "Llama 4 Community"
    assert m["architecture"] == "MoE 400B (17B active)"
    assert m["modalities"] == ["text", "image"]
    assert m["aws"]["regions"] == ["ap-northeast-1", "ap-southeast-2", "us"]
    assert "us-east5" not in m["aws"]["regions"]
    assert m["gcp"]["regions"] == ["us-east5"]
    assert m["gcp"]["endpoint_url"].endswith(
        "/publishers/meta/models/llama-4-maverick-17b-128e-instruct-maas"
    )
