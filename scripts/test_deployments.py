"""Offline unit tests for scripts/enrich_deployments.py (Epic E5 + E6)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import enrich_deployments as ed


SAMPLE_GOOGLE_LOCATIONS_HTML = """
<html><body>
<table>
  <tr><th></th><th>Global (global)</th></tr>
  <tr><td>Gemini 4 Neon (gemini-4-neon)</td><td aria-label="Supported" class="compare-yes"></td></tr>
  <tr><td>Anthropic's Claude Sonnet 4.6 on Google Cloud</td><td aria-label="Supported" class="compare-yes"></td></tr>
  <tr><td>Grok 4.20 (Reasoning)</td><td aria-label="Supported" class="compare-yes"></td></tr>
  <tr><td>Grok 4.20 (Non-reasoning)</td><td aria-label="Supported" class="compare-yes"></td></tr>
</table>
<table>
  <tr><th></th><th>Iowa (us-central1)</th><th>Seoul (asia-northeast3)</th><th>Netherlands (europe-west4)</th></tr>
  <tr><td>Gemini 4 Neon (gemini-4-neon)</td><td aria-label="Supported"></td><td></td><td aria-label="Supported"></td></tr>
  <tr><td>Anthropic's Claude Sonnet 4.6 on Google Cloud</td><td aria-label="Supported"></td><td aria-label="Supported"></td><td></td></tr>
</table>
</body></html>
"""


def test_parse_google_locations_html_extracts_gemini_claude_and_grok():
    parsed = ed.parse_google_locations_html(SAMPLE_GOOGLE_LOCATIONS_HTML)
    assert parsed["gemini-4-neon"]["global"] is True
    assert parsed["gemini-4-neon"]["regions"] == ["europe-west4", "us-central1"]
    assert parsed["claude-sonnet-4-6"]["global"] is True
    assert parsed["claude-sonnet-4-6"]["regions"] == ["asia-northeast3", "us-central1"]
    # Grok 4.20 (Reasoning) / (Non-reasoning) must map to grok-4-20, not "reasoning"
    assert parsed["grok-4-20"]["global"] is True
    assert "reasoning" not in parsed
    assert "non-reasoning" not in parsed


def test_resolve_direct_zdr_policies_and_covered_models():
    covered = ed.resolve_direct_zdr({"id": "claude-opus-5-6", "provider": "anthropic"})
    assert covered["status"] == "unsupported"
    assert "30-day" in covered["note"]

    standard = ed.resolve_direct_zdr({"id": "claude-sonnet-4-6", "provider": "anthropic"})
    assert standard["status"] == "enterprise_only"

    xai = ed.resolve_direct_zdr({"id": "grok-4-7", "provider": "xai"})
    assert xai["status"] == "unknown"


def test_discover_csp_deployments_cleans_gcp_xai_aws_mantle_and_azure_claude():
    google_locs = ed.parse_google_locations_html(SAMPLE_GOOGLE_LOCATIONS_HTML)
    mock_litellm = {
        "anthropic.claude-sonnet-4-6": {"litellm_provider": "bedrock_converse"},
        "global.anthropic.claude-sonnet-4-6": {"litellm_provider": "bedrock_converse"},
        "au.anthropic.claude-sonnet-4-6": {"litellm_provider": "bedrock_converse"},
        "bedrock/ap-northeast-2/anthropic.claude-sonnet-4-6": {"litellm_provider": "bedrock"},
        "vertex_ai/claude-sonnet-4-6": {"litellm_provider": "vertex_ai-anthropic_models"},
        "azure_ai/claude-sonnet-4-6": {"litellm_provider": "azure_ai"},
        "azure_ai/claude-sonnet-4-6-batch": {"litellm_provider": "azure_ai"},
        # Grok 4.7 AWS global vs us tie-break + GCP xai/ double-prefix regression
        "us.xai.grok-4.7": {"litellm_provider": "bedrock_converse"},
        "global.xai.grok-4.7": {"litellm_provider": "bedrock_converse"},
        "vertex_ai/xai/grok-4.7": {"litellm_provider": "vertex_ai-xai_models"},
        # Grok 4.3 bedrock_mantle stripping regression
        "bedrock_mantle/xai.grok-4.3": {"litellm_provider": "bedrock_mantle"},
        # OpenAI Azure apac/ prefix regression
        "azure/gpt-6.3-astra": {"litellm_provider": "azure"},
        "azure/apac/gpt-6.3-astra": {"litellm_provider": "azure"},
    }

    claude = {
        "id": "claude-sonnet-4-6",
        "name": "Claude Sonnet 4.6",
        "provider": "anthropic",
        "openrouter_id": "anthropic/claude-sonnet-4.6",
    }
    c_deps = {d["provider"]: d for d in ed.discover_csp_deployments(claude, mock_litellm, google_locs)}
    assert set(c_deps.keys()) == {"aws", "gcp", "azure"}
    assert c_deps["aws"]["model_id"] == "anthropic.claude-sonnet-4-6"
    assert "ap-southeast-2" in c_deps["aws"]["regions"]
    assert "australia-southeast1" not in c_deps["aws"]["regions"]
    assert c_deps["azure"]["endpoint_url"] == "https://{RESOURCE_NAME}.services.ai.azure.com/anthropic/v1/messages"
    assert "platform.claude.com" in c_deps["azure"]["zdr"]["policy_url"]

    grok47 = {"id": "grok-4-7", "name": "Grok 4.7", "provider": "xai", "openrouter_id": "x-ai/grok-4.7"}
    g47_deps = {d["provider"]: d for d in ed.discover_csp_deployments(grok47, mock_litellm, google_locs)}
    assert g47_deps["aws"]["model_id"] == "global.xai.grok-4.7"
    assert g47_deps["gcp"]["model_id"] == "grok-4.7"
    assert g47_deps["gcp"]["endpoint_url"].endswith("/publishers/xai/models/grok-4.7")

    grok43 = {"id": "grok-4-3", "name": "Grok 4.3", "provider": "xai", "openrouter_id": "x-ai/grok-4.3"}
    g43_deps = {d["provider"]: d for d in ed.discover_csp_deployments(grok43, mock_litellm, google_locs)}
    assert g43_deps["aws"]["model_id"] == "xai.grok-4.3"
    assert "bedrock_mantle" not in g43_deps["aws"]["endpoint_url"]

    gpt63 = {"id": "gpt-6-3-astra", "name": "GPT-6.3 Astra", "provider": "openai", "openrouter_id": "openai/gpt-6.3-astra"}
    gpt_deps = {d["provider"]: d for d in ed.discover_csp_deployments(gpt63, mock_litellm, google_locs)}
    assert gpt_deps["azure"]["model_id"] == "gpt-6.3-astra"
    assert "apac" in gpt_deps["azure"]["regions"]


def test_covered_anthropic_model_gets_enterprise_only_on_bedrock():
    mock_litellm = {"global.anthropic.claude-opus-5-6": {"litellm_provider": "bedrock_converse"}}
    opus56 = {"id": "claude-opus-5-6", "name": "Claude Opus 5.6", "provider": "anthropic"}
    deps = ed.discover_csp_deployments(opus56, mock_litellm, {})
    assert deps[0]["zdr"]["status"] == "enterprise_only"
    assert "Covered Models" in deps[0]["zdr"]["note"]


def test_enrich_preserves_existing_deployments_and_regions_when_fetches_fail():
    existing = {
        "models": [
            {
                "id": "claude-sonnet-4-6",
                "name": "Claude Sonnet 4.6",
                "provider": "anthropic",
                "deprecated": False,
                "csp_deployments": [{"provider": "aws", "model_id": "anthropic.claude-sonnet-4-6"}],
            },
            {
                "id": "gemini-4-neon",
                "name": "Gemini 4 Neon",
                "provider": "google",
                "deprecated": False,
                "global_endpoint": True,
                "regions": ["us-central1"],
            },
        ]
    }
    updated, _count = ed.enrich_prices_deployments(existing, {}, {})
    by_id = {m["id"]: m for m in updated["models"]}
    assert by_id["claude-sonnet-4-6"]["csp_deployments"] == [{"provider": "aws", "model_id": "anthropic.claude-sonnet-4-6"}]
    assert by_id["gemini-4-neon"]["regions"] == ["us-central1"]
