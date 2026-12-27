#!/usr/bin/env python3
"""
Provider lifecycle and deprecation tracker for LLMHub.
Fetches retirement/deprecation schedules from Google, OpenAI, and Anthropic docs,
applies updates to prices.json data, and flags active models missing from pricing.
"""

from datetime import datetime, timezone
import re
import sys

from bs4 import BeautifulSoup
import requests

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; LLMHub-Scraper/1.0)"}
REQUEST_TIMEOUT = 20

GOOGLE_LIFECYCLE_URL = "https://docs.cloud.google.com/gemini/platform/models/model-versions"
OPENAI_LIFECYCLE_URL = "https://developers.openai.com/api/docs/deprecations"
ANTHROPIC_LIFECYCLE_URL = "https://platform.claude.com/docs/en/about-claude/model-deprecations"

_TENTATIVE_MARKERS = (
    "or later",
    "no sooner than",
    "not sooner than",
    "no retirement",
    "to be announced",
    "tba",
    "tbd",
    "n/a",
)

_STATE_RANK = {"active": 0, "deprecated": 1, "retired": 2}
_ANTHROPIC_DATE_SUFFIX_RE = re.compile(r"-20\d{6}$")
_CLAUDE_LEGACY_RE = re.compile(r"^claude-(\d+(?:-\d+)?)-(haiku|sonnet|opus)$")
_MODEL_TOKEN_RE = re.compile(r"^[a-z0-9][a-z0-9._-]*$")


def parse_concrete_date(text: str) -> str | None:
    """Parse a concrete retirement/shutdown date into YYYY-MM-DD, ignoring tentative phrases."""
    cleaned = re.sub(r"\s+", " ", text or "").strip().rstrip("*")
    if not cleaned:
        return None
    lower = cleaned.lower()
    if any(marker in lower for marker in _TENTATIVE_MARKERS):
        return None
    cleaned = re.sub(r"\bSept\.?\s+", "Sep ", cleaned)
    for fmt in ("%Y-%m-%d", "%B %d, %Y", "%b %d, %Y"):
        try:
            return datetime.strptime(cleaned, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def _normalize_id(raw: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", raw.strip().lower()).strip("-")


def _alias_keys(raw_id: str, provider: str | None) -> list[str]:
    """Generate fallback alias keys for Anthropic dated/legacy Claude IDs only."""
    norm = _normalize_id(raw_id)
    if not norm:
        return []
    is_anthropic = provider == "anthropic" or (provider is None and norm.startswith("claude-"))
    if not is_anthropic:
        return []

    aliases: list[str] = []
    stripped = _ANTHROPIC_DATE_SUFFIX_RE.sub("", norm)
    if stripped and stripped != norm:
        aliases.append(stripped)
    for base in (norm, stripped):
        m = _CLAUDE_LEGACY_RE.match(base)
        if m:
            reordered = f"claude-{m.group(2)}-{m.group(1)}"
            if reordered != norm and reordered not in aliases:
                aliases.append(reordered)
    return aliases


def _merge_entry(target: dict[str, dict], model_id: str, entry: dict) -> None:
    existing = target.get(model_id)
    if existing is None:
        target[model_id] = entry
        return
    if _STATE_RANK.get(entry["state"], 0) > _STATE_RANK.get(existing["state"], 0):
        existing["state"] = entry["state"]
    if entry.get("shutdown_date") and not existing.get("shutdown_date"):
        existing["shutdown_date"] = entry["shutdown_date"]


def _fetch_soup(url: str, provider_label: str) -> BeautifulSoup | None:
    try:
        resp = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
        resp.raise_for_status()
        return BeautifulSoup(resp.text, "html.parser")
    except (requests.RequestException, ValueError) as err:
        print(f"[WARN] {provider_label} lifecycle fetch failed: {err}", file=sys.stderr)
        return None


def _parse_google_html(soup: BeautifulSoup) -> dict[str, dict]:
    result: dict[str, dict] = {}
    for table in soup.find_all("table"):
        headers = [th.get_text(" ", strip=True).lower() for th in table.find_all("th")]
        model_col = next((i for i, h in enumerate(headers) if "model id" in h or h == "model"), None)
        retire_col = next((i for i, h in enumerate(headers) if "retirement date" in h), None)
        if model_col is None or retire_col is None:
            continue

        heading = table.find_previous(["h2", "h3"])
        heading_text = heading.get_text(" ", strip=True).lower() if heading else ""
        is_retired_table = "retired" in heading_text or any("recommended upgrade" in h for h in headers)
        is_deprecated_table = "deprecated" in heading_text

        for row in table.find_all("tr")[1:]:
            cells = [td.get_text(" ", strip=True) for td in row.find_all("td")]
            if len(cells) <= max(model_col, retire_col):
                continue
            model_id = cells[model_col].strip().lower()
            if not model_id or not _MODEL_TOKEN_RE.match(model_id):
                continue
            shutdown_date = parse_concrete_date(cells[retire_col])
            if is_retired_table:
                state = "retired"
            elif is_deprecated_table:
                state = "deprecated"
            else:
                state = "active"
            _merge_entry(
                result,
                model_id,
                {"provider": "google", "state": state, "shutdown_date": shutdown_date},
            )
    return result


def fetch_google_lifecycle() -> dict[str, dict]:
    """Fetch Gemini model retirement dates and statuses from Google Cloud docs."""
    soup = _fetch_soup(GOOGLE_LIFECYCLE_URL, "Google")
    if soup is None:
        return {}
    try:
        return _parse_google_html(soup)
    except (AttributeError, KeyError, TypeError, ValueError) as err:
        print(f"[WARN] Google lifecycle parse failed: {err}", file=sys.stderr)
        return {}


def _parse_openai_html(soup: BeautifulSoup) -> dict[str, dict]:
    result: dict[str, dict] = {}
    for table in soup.find_all("table"):
        headers = [th.get_text(" ", strip=True).lower() for th in table.find_all("th")]
        date_col = next((i for i, h in enumerate(headers) if "shutdown date" in h), None)
        model_col = next((i for i, h in enumerate(headers) if "affected model" in h), None)
        if date_col is None or model_col is None:
            continue
        status_col = next((i for i, h in enumerate(headers) if h == "status"), None)

        for row in table.find_all("tr")[1:]:
            cells = [td.get_text(" ", strip=True) for td in row.find_all("td")]
            if len(cells) <= max(date_col, model_col):
                continue
            shutdown_date = parse_concrete_date(cells[date_col])
            raw_status = (
                cells[status_col].strip().lower()
                if status_col is not None and len(cells) > status_col
                else "retired"
            )
            if "retire" in raw_status:
                state = "retired"
            elif "deprecat" in raw_status:
                state = "deprecated"
            else:
                state = "active"

            for token in cells[model_col].split(","):
                model_id = token.strip().lower()
                if not model_id or not _MODEL_TOKEN_RE.match(model_id):
                    continue
                _merge_entry(
                    result,
                    model_id,
                    {"provider": "openai", "state": state, "shutdown_date": shutdown_date},
                )
    return result


def fetch_openai_lifecycle() -> dict[str, dict]:
    """Fetch OpenAI model deprecation/shutdown schedules from OpenAI docs."""
    soup = _fetch_soup(OPENAI_LIFECYCLE_URL, "OpenAI")
    if soup is None:
        return {}
    try:
        return _parse_openai_html(soup)
    except (AttributeError, KeyError, TypeError, ValueError) as err:
        print(f"[WARN] OpenAI lifecycle parse failed: {err}", file=sys.stderr)
        return {}


def _parse_anthropic_html(soup: BeautifulSoup) -> dict[str, dict]:
    result: dict[str, dict] = {}
    for table in soup.find_all("table"):
        headers = [th.get_text(" ", strip=True).lower() for th in table.find_all("th")]
        name_col = next((i for i, h in enumerate(headers) if "api model name" in h), None)
        state_col = next((i for i, h in enumerate(headers) if "state" in h), None)
        retire_col = next((i for i, h in enumerate(headers) if "retirement date" in h), None)
        if name_col is not None and state_col is not None and retire_col is not None:
            for row in table.find_all("tr")[1:]:
                cells = [td.get_text(" ", strip=True) for td in row.find_all("td")]
                if len(cells) <= max(name_col, state_col, retire_col):
                    continue
                model_id = cells[name_col].strip().lower()
                if not model_id or not _MODEL_TOKEN_RE.match(model_id):
                    continue
                raw_state = cells[state_col].strip().lower()
                if "retire" in raw_state:
                    state = "retired"
                elif "deprecat" in raw_state:
                    state = "deprecated"
                else:
                    state = "active"
                shutdown_date = parse_concrete_date(cells[retire_col])
                _merge_entry(
                    result,
                    model_id,
                    {"provider": "anthropic", "state": state, "shutdown_date": shutdown_date},
                )
            continue

        dep_col = next((i for i, h in enumerate(headers) if "deprecated model" in h), None)
        if dep_col is not None and retire_col is not None:
            for row in table.find_all("tr")[1:]:
                cells = [td.get_text(" ", strip=True) for td in row.find_all("td")]
                if len(cells) <= max(dep_col, retire_col):
                    continue
                model_id = cells[dep_col].strip().lower()
                if not model_id or not _MODEL_TOKEN_RE.match(model_id):
                    continue
                shutdown_date = parse_concrete_date(cells[retire_col])
                _merge_entry(
                    result,
                    model_id,
                    {"provider": "anthropic", "state": "deprecated", "shutdown_date": shutdown_date},
                )
    return result


def fetch_anthropic_lifecycle() -> dict[str, dict]:
    """Fetch Claude model states and concrete retirement dates from Anthropic docs."""
    soup = _fetch_soup(ANTHROPIC_LIFECYCLE_URL, "Anthropic")
    if soup is None:
        return {}
    try:
        return _parse_anthropic_html(soup)
    except (AttributeError, KeyError, TypeError, ValueError) as err:
        print(f"[WARN] Anthropic lifecycle parse failed: {err}", file=sys.stderr)
        return {}


def apply_lifecycle_updates(
    data: dict,
    lifecycle_map: dict[str, dict],
    today_iso: str | None = None,
) -> list[str]:
    """Update shutdown_date and deprecated flags in-place on matching models without deleting any."""
    if today_iso is None:
        today_iso = datetime.now(timezone.utc).date().isoformat()

    exact_index: dict[str, dict] = {}
    alias_index: dict[str, dict] = {}
    for raw_id, info in lifecycle_map.items():
        state = str(info.get("state", "active")).strip().lower()
        provider = info.get("provider")
        entry = {
            "provider": provider,
            "state": state,
            "shutdown_date": info.get("shutdown_date"),
        }
        exact_key = _normalize_id(raw_id)
        if exact_key:
            _merge_entry(exact_index, exact_key, dict(entry))
        for key in _alias_keys(raw_id, provider):
            _merge_entry(alias_index, key, dict(entry))

    def _lookup(index: dict[str, dict], keys: list[str], model_provider: str | None) -> dict | None:
        for key in keys:
            entry = index.get(key)
            if entry is not None and (not entry.get("provider") or entry["provider"] == model_provider):
                return entry
        return None

    changes: list[str] = []
    for model in data.get("models", []):
        model_provider = model.get("provider")
        lookup_ids = [model.get("id", "")]
        or_id = model.get("openrouter_id", "")
        if or_id:
            lookup_ids.append(or_id.split("/", 1)[-1])

        exact_keys = [k for raw in lookup_ids if (k := _normalize_id(raw))]
        matched = _lookup(exact_index, exact_keys, model_provider)
        if matched is None:
            fallback_keys = list(exact_keys)
            for raw in lookup_ids:
                fallback_keys.extend(_alias_keys(raw, model_provider))
            matched = _lookup(alias_index, fallback_keys, model_provider)

        if matched is None:
            continue

        diffs: list[str] = []
        new_date = matched.get("shutdown_date")
        if new_date and model.get("shutdown_date") != new_date:
            old_date = model.get("shutdown_date")
            model["shutdown_date"] = new_date
            if old_date:
                diffs.append(f"shutdown_date {old_date}→{new_date}")
            else:
                diffs.append(f"shutdown_date {new_date}")

        effective_date = model.get("shutdown_date")
        should_deprecate = matched["state"] in ("deprecated", "retired") or bool(
            effective_date and effective_date < today_iso
        )
        if should_deprecate and not model.get("deprecated"):
            model["deprecated"] = True
            diffs.append("deprecated False→True")

        if diffs:
            changes.append(f"  {model['name']}: {', '.join(diffs)}")

    return changes


def find_missing_from_pricing(data: dict, scraped_models: list[dict]) -> list[str]:
    """Flag active models whose provider scraped >=1 model yet the model did not appear."""
    scraped_providers = {m.get("provider") for m in scraped_models if m.get("provider")}
    scraped_ids = {m.get("id") for m in scraped_models if m.get("id")}
    scraped_names = {m.get("name") for m in scraped_models if m.get("name")}

    warnings: list[str] = []
    for model in data.get("models", []):
        if model.get("deprecated"):
            continue
        provider = model.get("provider")
        if provider not in scraped_providers:
            continue
        if model.get("id") not in scraped_ids and model.get("name") not in scraped_names:
            warnings.append(f"[REVIEW] 공식 가격표 미노출: {model['name']} ({provider})")
    return warnings
