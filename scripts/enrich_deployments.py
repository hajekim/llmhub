#!/usr/bin/env python3
"""
LLMHub 모델별 ZDR · 지원 리전 · 멀티 CSP 배포 정보 수집 및 보강 스크립트 (Epic E5 + E6).

- Google Gemini Platform 공식 locations 테이블에서 Gemini, Vertex AI Claude, Vertex AI Grok 지원 리전 파싱
- LiteLLM 공식 카탈로그에서 AWS Bedrock / GCP Vertex AI / Azure AI Foundry 추가 CSP 배포 탐색
- 공식 문서로 검증된 프로바이더별/CSP별 ZDR 정책 및 공식 CSP 문서 URL 연결 (미확인 값 추측 금지)
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).parent.parent
PRICES_FILE = ROOT / "prices.json"

GOOGLE_LOCATIONS_URL = "https://docs.cloud.google.com/gemini/platform/resources/locations"
LITELLM_PRICES_URL = (
    "https://raw.githubusercontent.com/BerriAI/litellm/main/"
    "model_prices_and_context_window.json"
)
HTTP_HEADERS = {"User-Agent": "Mozilla/5.0"}

# Verified official ZDR policy URLs (all HTTP 200 verified).
DIRECT_ZDR_POLICIES: dict[str, dict[str, str]] = {
    "anthropic": {
        "status": "enterprise_only",
        "policy_url": "https://platform.claude.com/docs/en/manage-claude/api-and-data-retention",
        "note": "Requires commercial ZDR approval (applies to Messages and Token Counting API; excludes Batch, Files, and Workbench).",
    },
    "anthropic_covered": {
        "status": "unsupported",
        "policy_url": "https://platform.claude.com/docs/en/manage-claude/api-and-data-retention",
        "note": "Anthropic Covered Models exception (30-day safety retention by default; requires separate EFS ZDR approval and isolated workspace).",
    },
    "openai": {
        "status": "enterprise_only",
        "policy_url": "https://developers.openai.com/api/docs/guides/your-data",
        "note": "Requires enterprise ZDR approval (stateless Responses/Chat with store=false; excludes Batch, Files, and Assistants).",
    },
    "google": {
        "status": "enterprise_only",
        "policy_url": "https://docs.cloud.google.com/gemini/platform/resources/zero-data-retention",
        "note": "Requires Google Cloud abuse monitoring exception (context caching and Google Search grounding must be disabled).",
    },
    "xai": {
        "status": "unknown",
        "policy_url": "https://docs.grok.com/developers/models",
        "note": "ZDR terms are not specified in public API docs (verify team console settings and enterprise DPA).",
    },
}

CSP_ZDR_POLICIES: dict[str, dict[str, str]] = {
    "aws": {
        "status": "supported",
        "policy_url": "https://docs.aws.amazon.com/bedrock/latest/userguide/data-protection.html",
        "note": "Covered by AWS Bedrock data protection policy (with Model Invocation Logging disabled; see privacy FAQ).",
    },
    "aws_anthropic_covered": {
        "status": "enterprise_only",
        "policy_url": "https://platform.claude.com/docs/en/manage-claude/api-and-data-retention",
        "note": "Hosted on AWS Bedrock, but check with your account team whether Anthropic Covered Models retention applies.",
    },
    "gcp": {
        "status": "enterprise_only",
        "policy_url": "https://docs.cloud.google.com/gemini/platform/resources/zero-data-retention",
        "note": "Processed within Vertex AI region; strict ZDR requires Google Cloud abuse monitoring exception (partner terms apply).",
    },
    "azure": {
        "status": "enterprise_only",
        "policy_url": "https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy",
        "note": "Not used for model training; strict ZDR requires Azure AI Foundry Modified Abuse Monitoring approval.",
    },
    "azure_anthropic": {
        "status": "enterprise_only",
        "policy_url": "https://platform.claude.com/docs/en/manage-claude/api-and-data-retention",
        "note": "Anthropic processes Claude requests in Microsoft Foundry; verify commercial ZDR agreement and Covered Models terms.",
    },
}

# Verified official CSP model docs URLs (all HTTP 200 verified).
CSP_DOCS_URLS: dict[tuple[str, str], str] = {
    ("aws", "anthropic"): "https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-claude.html",
    ("aws", "openai"): "https://docs.aws.amazon.com/bedrock/latest/userguide/models-supported.html",
    ("aws", "xai"): "https://docs.aws.amazon.com/bedrock/latest/userguide/models-supported.html",
    ("gcp", "anthropic"): "https://docs.cloud.google.com/gemini/platform/models/partner-models/claude",
    ("gcp", "xai"): "https://docs.cloud.google.com/gemini/platform/models/partner-models/grok",
    ("azure", "anthropic"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-claude",
    ("azure", "openai"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure",
    ("azure", "xai"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure",
}

CSP_ENDPOINTS: dict[str, str] = {
    "aws": "https://bedrock-runtime.{region}.amazonaws.com/model/{model_id}/converse",
    "gcp": "https://{region}-aiplatform.googleapis.com/v1/projects/{project_id}/locations/{region}/publishers/{publisher}/models/{model_id}",
    "azure": "https://{resource}.services.ai.azure.com/models/chat/completions",
    "azure_anthropic": "https://{resource}.services.ai.azure.com/anthropic/v1/messages",
}

REGION_CODE_RE = re.compile(r"\(([a-z]+(?:-[a-z0-9]+)*)\)")
AWS_REGION_PREFIX_RE = re.compile(r"^bedrock(?:_mantle)?/([a-z]{2}-[a-z]+-\d+)/")
ANTHROPIC_COVERED_PATTERNS = ("claude-mythos-", "claude-fable-", "claude-opus-5-6")
NON_MODEL_PARENS = {"reasoning", "non-reasoning", "preview", "experimental", "ga", "global", "latest"}


def _norm_id(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def is_anthropic_covered(model: dict[str, Any]) -> bool:
    return model.get("provider") == "anthropic" and any(
        model.get("id", "").startswith(p) for p in ANTHROPIC_COVERED_PATTERNS
    )


def resolve_direct_zdr(model: dict[str, Any]) -> dict[str, str]:
    prov = model.get("provider", "")
    if is_anthropic_covered(model):
        return dict(DIRECT_ZDR_POLICIES["anthropic_covered"])
    if prov in DIRECT_ZDR_POLICIES:
        return dict(DIRECT_ZDR_POLICIES[prov])
    return {
        "status": "unknown",
        "policy_url": "https://llm.haje.dev/",
        "note": "Official ZDR policy not verified.",
    }


def resolve_csp_zdr(csp: str, model: dict[str, Any]) -> dict[str, str]:
    if csp == "azure" and model.get("provider") == "anthropic":
        return dict(CSP_ZDR_POLICIES["azure_anthropic"])
    if csp == "aws" and is_anthropic_covered(model):
        return dict(CSP_ZDR_POLICIES["aws_anthropic_covered"])
    return dict(CSP_ZDR_POLICIES[csp])


def parse_google_locations_html(html: str) -> dict[str, dict[str, Any]]:
    """
    Parse https://docs.cloud.google.com/gemini/platform/resources/locations tables.
    Returns {normalized_model_key: {"global": bool, "regions": sorted_list}}.
    """
    soup = BeautifulSoup(html, "html.parser")
    result: dict[str, dict[str, Any]] = {}

    for table in soup.find_all("table"):
        rows = table.find_all("tr")
        if len(rows) < 2:
            continue
        header_cells = rows[0].find_all(["th", "td"])
        col_regions: list[str | None] = []
        for cell in header_cells:
            txt = re.sub(r"\s+", " ", cell.get_text(" ", strip=True))
            m = REGION_CODE_RE.search(txt)
            col_regions.append(m.group(1).lower() if m else None)

        if not any(col_regions[1:]):
            continue

        for tr in rows[1:]:
            cells = tr.find_all(["th", "td"])
            if len(cells) < 2:
                continue
            label = re.sub(r"\s+", " ", cells[0].get_text(" ", strip=True))
            if not label:
                continue

            keys: list[str] = []
            for paren in re.findall(r"\(([a-z0-9._-]+)\)", label.lower()):
                if paren in NON_MODEL_PARENS:
                    continue
                keys.append(_norm_id(paren))
            claude_m = re.search(r"(claude\s+[a-z]+\s+\d+(?:\.\d+)?)", label, re.I)
            if claude_m:
                keys.append(_norm_id(claude_m.group(1)))
            grok_m = re.search(r"(grok\s+\d+(?:\.\d+)?(?:\s+multi[- ]agent)?)", label, re.I)
            if grok_m:
                keys.append(_norm_id(grok_m.group(1)))
            if not keys:
                cleaned = re.sub(r"\([^)]*\)", "", label).strip()
                keys.append(_norm_id(cleaned or label))

            supported_codes: list[str] = []
            for idx, td in enumerate(cells[1:], start=1):
                if idx >= len(col_regions) or not col_regions[idx]:
                    continue
                aria = (td.get("aria-label") or "").lower()
                classes = " ".join(td.get("class") or []).lower()
                if "supported" in aria or "compare-yes" in classes:
                    supported_codes.append(col_regions[idx])  # type: ignore[arg-type]

            if not supported_codes:
                continue

            for key in dict.fromkeys(keys):
                entry = result.setdefault(key, {"global": False, "regions": set()})
                for code in supported_codes:
                    if code == "global":
                        entry["global"] = True
                    else:
                        entry["regions"].add(code)

    return {
        k: {"global": v["global"], "regions": sorted(v["regions"])}
        for k, v in result.items()
    }


def fetch_google_locations(timeout: int = 15) -> dict[str, dict[str, Any]]:
    try:
        r = requests.get(GOOGLE_LOCATIONS_URL, timeout=timeout, headers=HTTP_HEADERS)
        r.raise_for_status()
        return parse_google_locations_html(r.text)
    except (requests.RequestException, ValueError) as exc:
        print(f"[WARN] Google locations 파싱 실패: {exc}", file=sys.stderr)
        return {}


def fetch_litellm_catalog(timeout: int = 20) -> dict[str, Any]:
    try:
        r = requests.get(LITELLM_PRICES_URL, timeout=timeout, headers=HTTP_HEADERS)
        r.raise_for_status()
        payload = r.json()
        return payload if isinstance(payload, dict) else {}
    except (requests.RequestException, ValueError) as exc:
        print(f"[WARN] LiteLLM 카탈로그 조회 실패: {exc}", file=sys.stderr)
        return {}


def _litellm_csp_of(key: str, val: Any) -> str | None:
    if not isinstance(val, dict):
        return None
    prov = (val.get("litellm_provider") or "").lower()
    if "bedrock" in prov:
        return "aws"
    if "vertex_ai" in prov:
        return "gcp"
    if prov in ("azure", "azure_ai"):
        return "azure"
    return None


def _match_variants(model: dict[str, Any]) -> set[str]:
    mid = model["id"].lower()
    or_slug = (model.get("openrouter_id") or "").split("/", 1)[-1].lower()
    variants = {mid, mid.replace("-", ".")}
    if or_slug:
        variants.add(or_slug)
        variants.add(or_slug.replace(".", "-"))
    m_gpt = re.match(r"^(gpt-\d+)-(\d+)(.*)$", mid)
    if m_gpt:
        variants.add(f"{m_gpt.group(1)}.{m_gpt.group(2)}{m_gpt.group(3)}")
    m_grok = re.match(r"^(grok-\d+)-(\d+)(.*)$", mid)
    if m_grok:
        variants.add(f"{m_grok.group(1)}.{m_grok.group(2)}{m_grok.group(3)}")
    return {v for v in variants if v}


def _strip_csp_key(csp: str, key: str) -> tuple[str, str | None, bool]:
    """Return (core_model_slug, explicit_region_or_multi, is_global) for a LiteLLM CSP key."""
    kl = key.lower()
    is_global = False
    reg: str | None = None

    if csp == "aws":
        m_reg = AWS_REGION_PREFIX_RE.match(kl)
        if m_reg:
            reg = m_reg.group(1)
            kl = kl[m_reg.end() :]
        elif kl.startswith("bedrock_mantle/"):
            kl = kl[len("bedrock_mantle/") :]
        elif kl.startswith("bedrock/"):
            kl = kl[len("bedrock/") :]

        for prefix, mapped in (
            ("global.", None),
            ("us.", "us"),
            ("eu.", "eu"),
            ("apac.", "apac"),
            ("au.", "australia-southeast1"),
        ):
            if kl.startswith(prefix):
                if prefix == "global.":
                    is_global = True
                else:
                    reg = mapped
                kl = kl[len(prefix) :]
                break

        for vendor in ("anthropic.", "openai.", "xai."):
            if kl.startswith(vendor):
                kl = kl[len(vendor) :]
                break
        kl = re.sub(r"-v\d+(?::\d+)?$", "", kl)
        return kl, reg, is_global

    if csp == "gcp":
        if kl.startswith("vertex_ai/"):
            kl = kl[len("vertex_ai/") :]
        for vendor in ("anthropic/", "xai/", "google/"):
            if kl.startswith(vendor):
                kl = kl[len(vendor) :]
                break
        kl = kl.split("@", 1)[0]
        kl = re.sub(r"-(?:non-)?reasoning$", "", kl)
        return kl, None, False

    if csp == "azure":
        for prefix in ("azure_ai/", "azure/"):
            if kl.startswith(prefix):
                kl = kl[len(prefix) :]
                break
        for rprefix, mapped in (("eu/", "eu"), ("us/", "us"), ("apac/", "apac")):
            if kl.startswith(rprefix):
                reg = mapped
                kl = kl[len(rprefix) :]
                break
        kl = re.sub(r"-(?:non-)?reasoning$", "", kl)
        return kl, reg, False

    return kl, None, False


def _clean_canonical_csp_id(csp: str, key: str) -> str:
    """Normalize a selected LiteLLM key into the real CSP API model ID."""
    out = key
    if csp == "aws":
        out = re.sub(r"^bedrock(?:_mantle)?/(?:[a-z]{2}-[a-z]+-\d+/)?", "", out)
    elif csp == "gcp":
        if out.startswith("vertex_ai/"):
            out = out[len("vertex_ai/") :]
        for vendor in ("anthropic/", "xai/", "google/"):
            if out.startswith(vendor):
                out = out[len(vendor) :]
                break
        out = out.split("@", 1)[0]
    elif csp == "azure":
        for prefix in ("azure_ai/", "azure/"):
            if out.startswith(prefix):
                out = out[len(prefix) :]
                break
        for rprefix in ("eu/", "us/", "apac/"):
            if out.startswith(rprefix):
                out = out[len(rprefix) :]
                break
    return out


def _aws_key_rank(key: str) -> tuple[int, int, int, int, str]:
    kl = key.lower()
    is_mantle = 1 if "mantle" in kl else 0
    has_slash = 1 if "/" in kl else 0
    # Prefer bare Bedrock model ID (0) > global cross-region profile (1) > regional profile (2).
    if kl.startswith("global."):
        scope_rank = 1
    elif kl.startswith(("us.", "eu.", "apac.", "au.")):
        scope_rank = 2
    else:
        scope_rank = 0
    return (is_mantle, has_slash, scope_rank, len(key), key)


def discover_csp_deployments(
    model: dict[str, Any],
    litellm_catalog: dict[str, Any],
    google_locations: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Discover verified additional CSP deployments (AWS Bedrock, GCP Vertex AI, Azure AI Foundry)
    for a direct-API model. Google models skip GCP (already native Vertex AI).
    """
    prov = model["provider"]
    if prov == "google":
        return []

    variants = _match_variants(model)
    found: dict[str, dict[str, Any]] = {}

    for key, val in litellm_catalog.items():
        csp = _litellm_csp_of(key, val)
        if not csp:
            continue
        kl = key.lower()
        if any(x in kl for x in ("batch", "priority", "flex", "long", "cache", "us-gov", "-fast", "-cyber", "codex")):
            continue
        if prov == "anthropic" and "claude" not in kl:
            continue
        if prov == "openai" and "gpt-" not in kl:
            continue
        if prov == "xai" and "grok" not in kl:
            continue

        core, reg, is_global = _strip_csp_key(csp, key)
        if core not in variants and _norm_id(core) != model["id"]:
            continue

        slot = found.setdefault(
            csp,
            {
                "keys": [],
                "regions": set(),
                "global": False,
            },
        )
        slot["keys"].append(key)
        if reg:
            slot["regions"].add(reg)
        if is_global:
            slot["global"] = True

    deployments: list[dict[str, Any]] = []
    for csp in ("aws", "gcp", "azure"):
        if csp not in found:
            continue
        slot = found[csp]
        if csp == "aws":
            keys_sorted = sorted(slot["keys"], key=_aws_key_rank)
        else:
            keys_sorted = sorted(slot["keys"], key=lambda k: ("@" in k, len(k), k))

        canonical_id = _clean_canonical_csp_id(csp, keys_sorted[0])
        regions = set(slot["regions"])
        is_global = bool(slot["global"])

        if csp == "gcp":
            loc_info = google_locations.get(model["id"])
            if loc_info:
                is_global = is_global or bool(loc_info["global"])
                regions.update(loc_info["regions"])
        elif csp == "azure":
            is_global = True

        publisher = "anthropic" if prov == "anthropic" else ("xai" if prov == "xai" else "google")
        endpoint_tpl = CSP_ENDPOINTS["azure_anthropic"] if (csp == "azure" and prov == "anthropic") else CSP_ENDPOINTS[csp]
        endpoint = endpoint_tpl.format(
            region="{REGION}",
            project_id="{PROJECT_ID}",
            publisher=publisher,
            model_id=canonical_id,
            resource="{RESOURCE_NAME}",
        )
        docs_url = CSP_DOCS_URLS.get((csp, prov))
        if not docs_url:
            continue

        deployments.append(
            {
                "provider": csp,
                "model_id": canonical_id,
                "endpoint_url": endpoint,
                "docs_url": docs_url,
                "regions": sorted(regions),
                "global_endpoint": is_global,
                "zdr": resolve_csp_zdr(csp, model),
            }
        )

    return deployments


def enrich_prices_deployments(
    prices_data: dict[str, Any],
    google_locations: dict[str, dict[str, Any]],
    litellm_catalog: dict[str, Any],
) -> tuple[dict[str, Any], int]:
    """
    Attach verified ZDR, supported regions, and multi-CSP deployments to active models.
    Preserves existing regions/csp_deployments whenever an upstream catalog fetch returned empty.
    """
    updated_count = 0
    for m in prices_data.get("models", []):
        if m.get("deprecated"):
            continue

        before = (
            m.get("zdr"),
            m.get("regions"),
            m.get("global_endpoint"),
            m.get("csp_deployments"),
        )

        m["zdr"] = resolve_direct_zdr(m)

        if m["provider"] == "google":
            if google_locations:
                loc_info = google_locations.get(m["id"])
                if loc_info:
                    m["global_endpoint"] = bool(loc_info["global"])
                    m["regions"] = list(loc_info["regions"])
                else:
                    m["global_endpoint"] = m.get("global_endpoint", True)
                    m["regions"] = m.get("regions") or []
        else:
            m["global_endpoint"] = True
            m["regions"] = []

        if litellm_catalog:
            csp_deps = discover_csp_deployments(m, litellm_catalog, google_locations)
            if not google_locations:
                # Preserve existing GCP regions if Google locations fetch failed transiently.
                prev_gcp = next(
                    (c for c in (m.get("csp_deployments") or []) if c.get("provider") == "gcp"),
                    None,
                )
                if prev_gcp:
                    for dep in csp_deps:
                        if dep["provider"] == "gcp" and not dep["regions"]:
                            dep["regions"] = list(prev_gcp.get("regions") or [])
                            dep["global_endpoint"] = dep["global_endpoint"] or bool(prev_gcp.get("global_endpoint"))
            if csp_deps:
                m["csp_deployments"] = csp_deps
            elif "csp_deployments" in m:
                del m["csp_deployments"]

        after = (
            m.get("zdr"),
            m.get("regions"),
            m.get("global_endpoint"),
            m.get("csp_deployments"),
        )
        if after != before:
            updated_count += 1

    return prices_data, updated_count


def main() -> None:
    parser = argparse.ArgumentParser(description="Enrich prices.json with ZDR, regions, and CSP deployments")
    parser.add_argument("--dry-run", action="store_true", help="Do not write prices.json")
    args = parser.parse_args()

    prices_data = json.loads(PRICES_FILE.read_text(encoding="utf-8"))
    google_locations = fetch_google_locations()
    litellm_catalog = fetch_litellm_catalog()

    updated_data, count = enrich_prices_deployments(prices_data, google_locations, litellm_catalog)
    active = [m for m in updated_data.get("models", []) if not m.get("deprecated")]
    with_regions = sum(1 for m in active if m.get("regions"))
    with_csp = sum(1 for m in active if m.get("csp_deployments"))
    print(
        f"[INFO] 활성 모델 {len(active)}개 보강 완료: "
        f"변경={count}, 리전 보유={with_regions}, 추가 CSP 보유={with_csp}"
    )

    if not args.dry_run:
        PRICES_FILE.write_text(
            json.dumps(updated_data, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"[OK] {PRICES_FILE.name} 갱신 완료")


if __name__ == "__main__":
    main()
