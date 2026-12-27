from unittest.mock import MagicMock, patch

import requests

from lifecycle import (
    apply_lifecycle_updates,
    fetch_anthropic_lifecycle,
    fetch_google_lifecycle,
    fetch_openai_lifecycle,
    find_missing_from_pricing,
    parse_concrete_date,
)
from scrape_prices import merge


def test_parse_concrete_date_accepts_fixed_and_rejects_tentative():
    assert parse_concrete_date("January 28, 2027") == "2027-01-28"
    assert parse_concrete_date("Oct 20, 2026") == "2026-10-20"
    assert parse_concrete_date("2027-04-01") == "2027-04-01"
    assert parse_concrete_date("October 13, 2027 or later") is None
    assert parse_concrete_date("No retirement date announced") is None
    assert parse_concrete_date("Not sooner than November 9, 2027") is None
    assert parse_concrete_date("No sooner than May 20, 2028") is None
    assert parse_concrete_date("To be announced") is None
    assert parse_concrete_date("N/A") is None


def test_fetch_google_lifecycle_parses_concrete_tentative_and_retired():
    html = """
    <h2>Gemini models</h2>
    <table>
      <tr><th>Model ID</th><th>Release date</th><th>Retirement date</th><th>Replacement model ID</th></tr>
      <tr><td>gemini-4-argon</td><td>October 13, 2026</td><td>October 13, 2027 or later</td><td></td></tr>
      <tr><td>gemini-2.5-pro</td><td>June 17, 2025</td><td>October 20, 2026</td><td>gemini-3.5-flash</td></tr>
    </table>
    <h2>Models available for shorter availability periods</h2>
    <table>
      <tr><th>Model ID</th><th>Release date</th><th>Retirement date</th><th>Replacement model ID</th></tr>
      <tr><td>gemini-4-neon</td><td>November 18, 2026</td><td>No retirement date announced</td><td></td></tr>
      <tr><td>gemini-3.7-flash</td><td>August 13, 2026</td><td>January 28, 2027</td><td>gemini-3.8-flash</td></tr>
    </table>
    <h2>Retired models</h2>
    <table>
      <tr><th>Model ID</th><th>Release date</th><th>Retirement date</th><th>Recommended upgrade</th></tr>
      <tr><td>gemini-2.0-flash</td><td>February 5, 2025</td><td>June 1, 2026</td><td>gemini-3.5-flash</td></tr>
    </table>
    """
    mock_resp = MagicMock(text=html)
    with patch("lifecycle.requests.get", return_value=mock_resp):
        result = fetch_google_lifecycle()

    assert result["gemini-4-argon"] == {
        "provider": "google",
        "state": "active",
        "shutdown_date": None,
    }
    assert result["gemini-4-neon"] == {
        "provider": "google",
        "state": "active",
        "shutdown_date": None,
    }
    assert result["gemini-2.5-pro"] == {
        "provider": "google",
        "state": "active",
        "shutdown_date": "2026-10-20",
    }
    assert result["gemini-3.7-flash"] == {
        "provider": "google",
        "state": "active",
        "shutdown_date": "2027-01-28",
    }
    assert result["gemini-2.0-flash"] == {
        "provider": "google",
        "state": "retired",
        "shutdown_date": "2026-06-01",
    }


def test_fetch_openai_lifecycle_splits_models_and_skips_endpoints():
    html = """
    <table>
      <tr><th>Shutdown date</th><th>Affected model</th><th>Status</th><th>Recommended replacement</th></tr>
      <tr><td>Apr 1, 2027</td><td>gpt-5.4-nano , gpt-5.4-nano-2026-03-17</td><td>Deprecated</td><td>gpt-6-luna</td></tr>
      <tr><td>Jan 14, 2027</td><td>gpt-4.1 , gpt-4.1-2025-04-14</td><td>Deprecated</td><td>gpt-6-luna</td></tr>
    </table>
    <table>
      <tr><th>Shutdown date</th><th>Affected feature or endpoint</th><th>Status</th></tr>
      <tr><td>Jan 11, 2027</td><td>GPT-5.4 with EU data residency</td><td>Deprecated</td></tr>
    </table>
    <table>
      <tr><th>Shutdown date</th><th>Affected model or feature</th><th>Listed replacement</th></tr>
      <tr><td>Dec 15, 2026</td><td>Self-serve fine-tuning API and dashboard</td><td>None</td></tr>
      <tr><td>Dec 11, 2026</td><td>gpt-5 , gpt-5-2025-08-07</td><td>gpt-6.2-sol</td></tr>
    </table>
    """
    mock_resp = MagicMock(text=html)
    with patch("lifecycle.requests.get", return_value=mock_resp):
        result = fetch_openai_lifecycle()

    assert result["gpt-5.4-nano"] == {
        "provider": "openai",
        "state": "deprecated",
        "shutdown_date": "2027-04-01",
    }
    assert result["gpt-5.4-nano-2026-03-17"] == {
        "provider": "openai",
        "state": "deprecated",
        "shutdown_date": "2027-04-01",
    }
    assert result["gpt-5"] == {
        "provider": "openai",
        "state": "retired",
        "shutdown_date": "2026-12-11",
    }
    assert "gpt-5.4" not in result
    assert all(" " not in key for key in result)


def test_fetch_anthropic_lifecycle_parses_states_and_concrete_dates():
    html = """
    <table>
      <tr><th>API model name</th><th>Current state</th><th>Deprecated</th><th>Tentative retirement date</th></tr>
      <tr><td>claude-opus-5-6</td><td>Active</td><td>N/A</td><td>Not sooner than December 21, 2027</td></tr>
      <tr><td>claude-mythos-preview</td><td>Deprecated</td><td>June 9, 2026</td><td>To be announced</td></tr>
      <tr><td>claude-opus-4-5-20251101</td><td>Deprecated</td><td>November 23, 2026</td><td>January 22, 2027</td></tr>
      <tr><td>claude-sonnet-4-5-20250929</td><td>Retired</td><td>September 30, 2026</td><td>November 30, 2026</td></tr>
    </table>
    <table>
      <tr><th>Retirement date</th><th>Deprecated model</th><th>Recommended replacement</th></tr>
      <tr><td>January 5, 2026</td><td>claude-3-opus-20240229</td><td>claude-opus-4-8</td></tr>
    </table>
    """
    mock_resp = MagicMock(text=html)
    with patch("lifecycle.requests.get", return_value=mock_resp):
        result = fetch_anthropic_lifecycle()

    assert result["claude-opus-5-6"] == {
        "provider": "anthropic",
        "state": "active",
        "shutdown_date": None,
    }
    assert result["claude-mythos-preview"] == {
        "provider": "anthropic",
        "state": "deprecated",
        "shutdown_date": None,
    }
    assert result["claude-opus-4-5-20251101"] == {
        "provider": "anthropic",
        "state": "deprecated",
        "shutdown_date": "2027-01-22",
    }
    assert result["claude-sonnet-4-5-20250929"] == {
        "provider": "anthropic",
        "state": "retired",
        "shutdown_date": "2026-11-30",
    }
    assert result["claude-3-opus-20240229"] == {
        "provider": "anthropic",
        "state": "deprecated",
        "shutdown_date": "2026-01-05",
    }


def test_fetchers_degrade_gracefully_on_network_error(capsys):
    with patch("lifecycle.requests.get", side_effect=requests.Timeout("timed out")):
        assert fetch_google_lifecycle() == {}
        assert fetch_openai_lifecycle() == {}
        assert fetch_anthropic_lifecycle() == {}
    err = capsys.readouterr().err
    assert "Google lifecycle fetch failed" in err
    assert "OpenAI lifecycle fetch failed" in err
    assert "Anthropic lifecycle fetch failed" in err


def test_apply_lifecycle_updates_sets_dates_deprecates_and_is_idempotent():
    data = {
        "models": [
            {
                "id": "gemini-2-5-pro",
                "name": "Gemini 2.5 Pro",
                "provider": "google",
                "deprecated": False,
            },
            {
                "id": "gemini-3-7-flash",
                "name": "Gemini 3.7 Flash",
                "provider": "google",
                "deprecated": False,
            },
            {
                "id": "gpt-5-4-nano",
                "name": "GPT-5.4 Nano",
                "provider": "openai",
                "deprecated": False,
            },
            {
                "id": "claude-opus-4-5",
                "name": "Claude Opus 4.5",
                "provider": "anthropic",
                "deprecated": False,
            },
            {
                "id": "claude-sonnet-3-7",
                "name": "Claude Sonnet 3.7",
                "provider": "anthropic",
                "deprecated": False,
            },
            {
                "id": "grok-4-3",
                "name": "Grok 4.3",
                "provider": "xai",
                "deprecated": False,
            },
        ]
    }
    lifecycle_map = {
        "gemini-2.5-pro": {"provider": "google", "state": "active", "shutdown_date": "2026-10-20"},
        "gemini-3.7-flash": {"provider": "google", "state": "active", "shutdown_date": "2027-01-28"},
        "gpt-5.4-nano": {"provider": "openai", "state": "deprecated", "shutdown_date": "2027-04-01"},
        "claude-opus-4-5-20251101": {
            "provider": "anthropic",
            "state": "deprecated",
            "shutdown_date": "2027-01-22",
        },
        "claude-3-7-sonnet-20250219": {
            "provider": "anthropic",
            "state": "retired",
            "shutdown_date": "2026-02-19",
        },
    }

    changes = apply_lifecycle_updates(data, lifecycle_map, today_iso="2026-12-27")
    by_id = {m["id"]: m for m in data["models"]}

    assert len(data["models"]) == 6
    assert by_id["gemini-2-5-pro"]["shutdown_date"] == "2026-10-20"
    assert by_id["gemini-2-5-pro"]["deprecated"] is True
    assert by_id["gemini-3-7-flash"]["shutdown_date"] == "2027-01-28"
    assert by_id["gemini-3-7-flash"]["deprecated"] is False
    assert by_id["gpt-5-4-nano"]["shutdown_date"] == "2027-04-01"
    assert by_id["gpt-5-4-nano"]["deprecated"] is True
    assert by_id["claude-opus-4-5"]["shutdown_date"] == "2027-01-22"
    assert by_id["claude-opus-4-5"]["deprecated"] is True
    assert by_id["claude-sonnet-3-7"]["shutdown_date"] == "2026-02-19"
    assert by_id["claude-sonnet-3-7"]["deprecated"] is True
    assert by_id["grok-4-3"]["deprecated"] is False
    assert len(changes) == 5

    second_changes = apply_lifecycle_updates(data, lifecycle_map, today_iso="2026-12-27")
    assert second_changes == []


def test_find_missing_from_pricing_filters_by_active_and_scraped_providers():
    data = {
        "models": [
            {"id": "gpt-6-3-astra", "name": "GPT-6.3 Astra", "provider": "openai", "deprecated": False},
            {"id": "gpt-5-4-pro", "name": "GPT-5.4 Pro", "provider": "openai", "deprecated": False},
            {"id": "gpt-5-4", "name": "GPT-5.4", "provider": "openai", "deprecated": True},
            {"id": "gemini-4-neon", "name": "Gemini 4 Neon", "provider": "google", "deprecated": False},
        ]
    }
    scraped = [
        {"id": "gpt-6-3-astra", "name": "GPT-6.3 Astra", "provider": "openai"},
    ]

    warnings = find_missing_from_pricing(data, scraped)
    assert warnings == ["[REVIEW] 공식 가격표 미노출: GPT-5.4 Pro (openai)"]


def test_merge_and_lifecycle_no_flapping_on_deprecated_future_shutdown():
    existing = {
        "models": [
            {
                "id": "gpt-5-4-nano",
                "name": "GPT-5.4 Nano",
                "provider": "openai",
                "input_price_per_mtok": 0.2,
                "output_price_per_mtok": 1.25,
                "deprecated": True,
                "shutdown_date": "2027-04-01",
            }
        ]
    }
    scraped = [
        {
            "id": "gpt-5-4-nano",
            "name": "GPT-5.4 Nano",
            "provider": "openai",
            "input_price_per_mtok": 0.2,
            "output_price_per_mtok": 1.25,
            "deprecated": False,
        }
    ]
    lifecycle_map = {
        "gpt-5.4-nano": {
            "provider": "openai",
            "state": "deprecated",
            "shutdown_date": "2027-04-01",
        }
    }

    merged, merge_changes = merge(existing, scraped)
    assert merge_changes == []
    assert merged["models"][0]["deprecated"] is True

    lc_changes = apply_lifecycle_updates(merged, lifecycle_map, today_iso="2026-12-27")
    assert lc_changes == []
    assert merged["models"][0]["deprecated"] is True


def test_openai_dated_snapshots_do_not_pollute_undated_models():
    data = {
        "models": [
            {
                "id": "gpt-4o",
                "name": "GPT-4o",
                "provider": "openai",
                "deprecated": False,
            },
            {
                "id": "gpt-5-4",
                "name": "GPT-5.4",
                "provider": "openai",
                "deprecated": False,
            },
        ]
    }
    lifecycle_map = {
        "gpt-4o": {
            "provider": "openai",
            "state": "deprecated",
            "shutdown_date": "2027-01-14",
        },
        "gpt-4o-2024-05-13": {
            "provider": "openai",
            "state": "retired",
            "shutdown_date": "2026-05-13",
        },
        "gpt-5.4-2026-01-01": {
            "provider": "openai",
            "state": "deprecated",
            "shutdown_date": "2027-02-01",
        },
    }

    changes = apply_lifecycle_updates(data, lifecycle_map, today_iso="2026-12-27")
    by_id = {m["id"]: m for m in data["models"]}

    assert by_id["gpt-4o"]["shutdown_date"] == "2027-01-14"
    assert by_id["gpt-4o"]["deprecated"] is True
    assert by_id["gpt-5-4"]["deprecated"] is False
    assert "shutdown_date" not in by_id["gpt-5-4"]
    assert len(changes) == 1
