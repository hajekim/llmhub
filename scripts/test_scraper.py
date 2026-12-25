from datetime import date
from unittest.mock import MagicMock, patch
import pytest
from scrape_prices import (
    parse_price, merge, validate_scraped, _changes_to_table,
    scrape_anthropic, scrape_openai, scrape_google, scrape_xai, enrich_with_openrouter,
)


def test_parse_price_standard():
    assert parse_price("$1.25 / MTok") == 1.25

def test_parse_price_small():
    assert parse_price("$0.075 / MTok") == 0.075

def test_parse_price_none():
    assert parse_price("N/A") is None

def test_merge_updates_price():
    existing = {"models": [{"id": "m1", "name": "M1", "provider": "x",
                             "input_price_per_mtok": 1.0, "output_price_per_mtok": 2.0,
                             "deprecated": False}]}
    scraped = [{"id": "m1", "name": "M1", "provider": "x",
                "input_price_per_mtok": 1.5, "output_price_per_mtok": 3.0,
                "deprecated": False}]
    result, changes = merge(existing, scraped)
    m = next(m for m in result["models"] if m["id"] == "m1")
    assert m["input_price_per_mtok"] == 1.5
    assert len(changes) == 1

def test_merge_preserves_long_context():
    existing = {"models": [{"id": "m1", "name": "M1", "provider": "x",
                             "input_price_per_mtok": 1.0, "output_price_per_mtok": 2.0,
                             "deprecated": False,
                             "long_context": {"threshold_tokens": 200000,
                                              "input_price_per_mtok": 2.0,
                                              "output_price_per_mtok": 2.0}}]}
    scraped = [{"id": "m1", "name": "M1", "provider": "x",
                "input_price_per_mtok": 1.5, "output_price_per_mtok": 2.5,
                "deprecated": False}]
    result, _ = merge(existing, scraped)
    m = next(m for m in result["models"] if m["id"] == "m1")
    assert "long_context" in m

def test_merge_adds_new_model():
    existing = {"models": []}
    scraped = [{"id": "new", "name": "New", "provider": "x",
                "input_price_per_mtok": 0.5, "output_price_per_mtok": 1.0,
                "deprecated": False}]
    result, changes = merge(existing, scraped)
    assert len(result["models"]) == 1
    assert "[신규]" in changes[0]

def test_merge_zero_old_price_no_division_error():
    existing = {"models": [{"id": "m0", "name": "M0", "provider": "x",
                             "input_price_per_mtok": 0.0, "output_price_per_mtok": 0.0,
                             "deprecated": False}]}
    scraped = [{"id": "m0", "name": "M0", "provider": "x",
                "input_price_per_mtok": 0.5, "output_price_per_mtok": 1.0,
                "deprecated": False}]
    result, changes = merge(existing, scraped)
    assert result["models"][0]["input_price_per_mtok"] == 0.5
    assert len(changes) == 1

def test_scrape_openai_short_and_long_context():
    html = """
    <table>
      <tr><th></th><th>Short context</th><th>Long context</th></tr>
      <tr><th>Model</th><th>Input</th><th>Cached input</th><th>Output</th>
          <th>Input</th><th>Cached input</th><th>Output</th></tr>
      <tr><td>gpt-5.4</td><td>$2.50</td><td>$0.25</td><td>$15.00</td>
          <td>$5.00</td><td>$0.50</td><td>$22.50</td></tr>
    </table>
    """
    mock_resp = MagicMock(text=html)
    with patch("scrape_prices.requests.get", return_value=mock_resp):
        models = scrape_openai()
    assert len(models) == 1
    m = models[0]
    assert m["name"] == "GPT-5.4"
    assert m["input_price_per_mtok"] == 2.5
    assert m["output_price_per_mtok"] == 15.0
    assert m["long_context"] == {
        "threshold_tokens": 272000,
        "input_price_per_mtok": 5.0,
        "output_price_per_mtok": 22.5,
    }

def test_scrape_google_modern_table_and_dates():
    html = """
    <button id="t-std">Standard Model</button>
    <button id="t-pri">Priority</button>
    <div role="tabpanel" aria-labelledby="t-std">
      <table>
        <tr><th>Model</th><th>Type</th><th>Region</th><th>Price (/1M tokens)</th></tr>
        <tr><td>Gemini 4 Neon</td><td>Input (text, image, video, audio)</td><td>Global</td><td>$3.00</td></tr>
        <tr><td></td><td></td><td>Non-global</td><td>$3.30</td></tr>
        <tr><td></td><td>Text output (response and reasoning)</td><td>Global</td><td>$15.00</td></tr>
        <tr><td>Gemini 4 Carbon* through November 30, 2026</td><td>Input (text)</td><td>Global</td><td>$2.00</td></tr>
        <tr><td></td><td>Text output</td><td>Global</td><td>$10.00</td></tr>
        <tr><td>Gemini 4 Carbon (Starting December 1, 2026), Gemini 4 Carbon Cyber Permissive</td><td>Input (text)</td><td>Global</td><td>$4.00</td></tr>
        <tr><td></td><td>Text output</td><td>Global</td><td>$20.00</td></tr>
      </table>
      <table>
        <tr><th>Model</th><th>Type</th><th>Region</th><th>Price (/1M tokens) <= 200K input tokens</th><th>Price (/1M tokens) > 200K input tokens</th></tr>
        <tr><td>Gemini 3.1 Pro Preview</td><td>Input (text)</td><td>Global</td><td>$2.00</td><td>$4.00</td></tr>
        <tr><td></td><td>Text output</td><td>Global</td><td>$12.00</td><td>$18.00</td></tr>
      </table>
    </div>
    <div role="tabpanel" aria-labelledby="t-pri">
      <table>
        <tr><th>Model</th><th>Type</th><th>Region</th><th>Price (/1M tokens)</th></tr>
        <tr><td>Gemini 4 Neon</td><td>Input (text)</td><td>Global</td><td>$5.40</td></tr>
        <tr><td></td><td>Text output</td><td>Global</td><td>$27.00</td></tr>
      </table>
    </div>
    """
    mock_resp = MagicMock(text=html)
    with patch("scrape_prices.requests.get", return_value=mock_resp):
        models = scrape_google(today=date(2026, 12, 25))
    by_name = {m["name"]: m for m in models}
    assert set(by_name.keys()) == {"Gemini 4 Neon", "Gemini 4 Carbon", "Gemini 3.1 Pro Preview"}
    assert by_name["Gemini 4 Neon"]["input_price_per_mtok"] == 3.0
    assert by_name["Gemini 4 Neon"]["output_price_per_mtok"] == 15.0
    assert by_name["Gemini 4 Carbon"]["input_price_per_mtok"] == 4.0
    assert by_name["Gemini 4 Carbon"]["output_price_per_mtok"] == 20.0
    assert by_name["Gemini 3.1 Pro Preview"]["long_context"] == {
        "threshold_tokens": 200000,
        "input_price_per_mtok": 4.0,
        "output_price_per_mtok": 18.0,
    }

def test_scrape_anthropic_two_row_header():
    html = """
    <table>
      <thead>
        <tr><th>Model</th><th colspan="2">Base tokens</th><th colspan="3">Prompt caching</th></tr>
        <tr><th>Name</th><th>Input</th><th>Output</th><th>5m writes</th><th>1h writes</th><th>Hits</th></tr>
      </thead>
      <tbody>
        <tr><td>Claude Opus 5.6 For long-running work</td><td>$4 / MTok</td><td>$20 / MTok</td><td>$5</td><td>$8</td><td>$0.20</td></tr>
      </tbody>
    </table>
    """
    mock_resp = MagicMock(text=html)
    with patch("scrape_prices.requests.get", return_value=mock_resp):
        models = scrape_anthropic()
    assert len(models) == 1
    assert models[0]["name"] == "Claude Opus 5.6"
    assert models[0]["input_price_per_mtok"] == 4.0
    assert models[0]["output_price_per_mtok"] == 20.0

def test_scrape_openai_inline_short_long_cells():
    html = """
    <table>
      <thead>
        <tr><th></th><th colspan="3">Standard</th></tr>
        <tr><th>Model</th><th>Input</th><th>Output</th><th>Cached input</th></tr>
      </thead>
      <tbody>
        <tr><td>gpt-6.3-astra</td><td>Short $8.00 Long $16.00</td><td>Short $40.00 Long $60.00</td><td>Short $0.40 Long $0.80</td></tr>
      </tbody>
    </table>
    """
    mock_resp = MagicMock(text=html)
    with patch("scrape_prices.requests.get", return_value=mock_resp):
        models = scrape_openai()
    assert len(models) == 1
    assert models[0]["name"] == "GPT-6.3 Astra"
    assert models[0]["input_price_per_mtok"] == 8.0
    assert models[0]["output_price_per_mtok"] == 40.0
    assert models[0]["cache_read_price_per_mtok"] == 0.4
    assert models[0]["long_context"] == {
        "threshold_tokens": 272000,
        "input_price_per_mtok": 16.0,
        "output_price_per_mtok": 60.0,
        "cache_read_price_per_mtok": 0.8,
    }

def test_merge_marks_expired_shutdown_as_deprecated():
    existing = {"models": [{
        "id": "old-m", "name": "Old M", "provider": "x",
        "input_price_per_mtok": 1.0, "output_price_per_mtok": 2.0,
        "deprecated": False, "shutdown_date": "2020-01-01",
    }]}
    result, changes = merge(existing, [])
    assert result["models"][0]["deprecated"] is True
    assert len(changes) == 1

def test_validate_scraped_catches_anomalies():
    bad = [{
        "id": "bad", "name": "Claude Bad\ue0a1", "provider": "anthropic",
        "input_price_per_mtok": 10.0, "output_price_per_mtok": 0.5, "deprecated": False,
    }]
    errors = validate_scraped(bad, {"anthropic": 1, "openai": 0, "google": 5}, {"models": []})
    assert any("0건" in e for e in errors)
    assert any("비정상 모델명" in e for e in errors)
    assert any("출력 단가" in e for e in errors)

def test_scrape_google_prefers_global_even_after_nonglobal():
    html = """
    <table>
      <tr><th>Model</th><th>Type</th><th>Region</th><th>Price (/1M tokens)</th><th>Price (/1M tokens) * Cache read</th></tr>
      <tr><td>Gemini 4 Neon</td><td>Input (text)</td><td>Non-global</td><td>$3.30</td><td>$0.165</td></tr>
      <tr><td></td><td></td><td>Global</td><td>$3.00</td><td>$0.15</td></tr>
      <tr><td></td><td>Text output</td><td>Non-global</td><td>$16.50</td><td>N/A</td></tr>
      <tr><td></td><td></td><td>Global</td><td>$15.00</td><td>N/A</td></tr>
    </table>
    """
    mock_resp = MagicMock(text=html)
    with patch("scrape_prices.requests.get", return_value=mock_resp):
        models = scrape_google(today=date(2026, 12, 25))
    assert len(models) == 1
    assert models[0]["input_price_per_mtok"] == 3.0
    assert models[0]["output_price_per_mtok"] == 15.0
    assert models[0]["cache_read_price_per_mtok"] == 0.15

def test_changes_to_table_includes_cache_and_status():
    md = _changes_to_table([
        "  Claude Opus 5.6: 캐시 $0.000→$0.200",
        "  Old Model: shutdown_date(2026-01-01) 경과 → deprecated",
    ])
    assert "| Claude Opus 5.6 | 캐시 | $0.000 | $0.200 | — |" in md
    assert "| Old Model | 상태 |" in md

def test_scrape_xai_and_enrich_from_openrouter():
    sample_or = [
        {
            "id": "x-ai/grok-4.7",
            "name": "xAI: Grok 4.7",
            "context_length": 256000,
            "pricing": {"prompt": "0.000002", "completion": "0.00001", "input_cache_read": "0.0000005"},
        },
        {
            "id": "google/gemini-4-neon",
            "name": "Google: Gemini 4 Neon",
            "context_length": 1048576,
            "pricing": {"prompt": "0.000003", "completion": "0.000015"},
        },
    ]
    xai_models = scrape_xai(sample_or)
    assert len(xai_models) == 1
    assert xai_models[0]["name"] == "Grok 4.7"
    assert xai_models[0]["max_context_tokens"] == 256000
    assert xai_models[0]["cache_read_price_per_mtok"] == 0.5

    data = {"models": [{"id": "gemini-4-neon", "name": "Gemini 4 Neon", "provider": "google"}]}
    cnt = enrich_with_openrouter(data, sample_or)
    assert cnt == 1
    assert data["models"][0]["openrouter_id"] == "google/gemini-4-neon"
    assert data["models"][0]["max_context_tokens"] == 1048576
