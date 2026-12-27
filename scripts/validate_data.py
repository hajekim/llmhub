#!/usr/bin/env python3
"""
LLMHub 데이터 스키마 및 정합성 검증 스크립트 (CI용).
prices.json과 open-models.json의 무결성을 검사한다.
"""

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).parent.parent
PRICES_FILE = ROOT / "prices.json"
OPEN_MODELS_FILE = ROOT / "open-models.json"
VALID_PROVIDERS = {"anthropic", "openai", "google", "xai"}
VALID_FAMILIES = {"meta", "mistral", "deepseek", "qwen", "gemma", "grok"}
VALID_CSPS = {"aws", "gcp", "azure"}
VALID_ZDR_STATUSES = {"supported", "enterprise_only", "unsupported", "unknown"}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def validate_all(today_iso: str | None = None) -> list[str]:
    if today_iso is None:
        today_iso = datetime.now(timezone.utc).date().isoformat()

    errors: list[str] = []

    prices_data = json.loads(PRICES_FILE.read_text(encoding="utf-8"))
    open_data = json.loads(OPEN_MODELS_FILE.read_text(encoding="utf-8"))

    if "last_updated" not in prices_data:
        errors.append("prices.json: last_updated 누락")
    if "last_updated" not in open_data:
        errors.append("open-models.json: last_updated 누락")

    seen_ids: set[str] = set()
    deprecated_names: set[str] = set()

    for m in prices_data.get("models", []):
        mid = m.get("id")
        name = m.get("name", "")
        if not mid or not name or not m.get("provider"):
            errors.append(f"prices.json: 필수 필드 누락 ({m})")
            continue
        if m["provider"] not in VALID_PROVIDERS:
            errors.append(f"prices.json: '{name}' 알 수 없는 provider '{m['provider']}'")
        if mid in seen_ids:
            errors.append(f"prices.json: 중복 ID '{mid}'")
        seen_ids.add(mid)

        inp = m.get("input_price_per_mtok")
        out = m.get("output_price_per_mtok")
        if inp is None or out is None or inp < 0 or out < 0:
            errors.append(f"prices.json: '{name}' 가격 오류 ({inp}/{out})")
        elif out < inp:
            errors.append(f"prices.json: '{name}' 출력 단가({out}) < 입력 단가({inp})")

        cache_read = m.get("cache_read_price_per_mtok")
        if cache_read is not None:
            if cache_read < 0:
                errors.append(f"prices.json: '{name}' 음수 cache_read ({cache_read})")
            elif inp is not None and cache_read > inp:
                errors.append(f"prices.json: '{name}' cache_read({cache_read}) > input({inp})")

        lc = m.get("long_context")
        if lc is not None:
            lc_in = lc.get("input_price_per_mtok")
            lc_out = lc.get("output_price_per_mtok")
            lc_cache = lc.get("cache_read_price_per_mtok")
            if lc_in is None or lc_out is None or not lc.get("threshold_tokens"):
                errors.append(f"prices.json: '{name}' long_context 필드 불완전")
            elif lc_out < lc_in:
                errors.append(f"prices.json: '{name}' long_context 출력 단가({lc_out}) < 입력 단가({lc_in})")
            elif lc_cache is not None and (lc_cache < 0 or lc_cache > lc_in):
                errors.append(f"prices.json: '{name}' long_context cache_read({lc_cache}) 범위 오류")
            elif abs(lc_in - inp) < 1e-9 and abs(lc_out - out) < 1e-9:
                errors.append(f"prices.json: '{name}' Short/Long 가격이 동일함 (왜곡 의심)")

        sd = m.get("shutdown_date")
        if sd:
            if not DATE_RE.match(sd):
                errors.append(f"prices.json: '{name}' shutdown_date 형식 오류 ({sd})")
            elif sd < today_iso and not m.get("deprecated"):
                errors.append(f"prices.json: '{name}' shutdown_date({sd}) 경과했으나 deprecated=false")

        desc = m.get("description")
        if isinstance(desc, str) and desc.endswith("..."):
            errors.append(f"prices.json: '{name}' description이 '...'으로 중간 절단됨")

        zdr = m.get("zdr")
        if zdr is not None:
            if (
                not isinstance(zdr, dict)
                or zdr.get("status") not in VALID_ZDR_STATUSES
                or not isinstance(zdr.get("policy_url"), str)
                or not zdr["policy_url"].startswith("https://")
                or not isinstance(zdr.get("note"), str)
                or not zdr["note"].strip()
            ):
                errors.append(f"prices.json: '{name}' zdr 필드 형식 오류")

        if "global_endpoint" in m and not isinstance(m["global_endpoint"], bool):
            errors.append(f"prices.json: '{name}' global_endpoint는 boolean이어야 함")

        if "regions" in m:
            if not isinstance(m["regions"], list) or any(
                not isinstance(r, str) or not r.strip() for r in m["regions"]
            ):
                errors.append(f"prices.json: '{name}' regions 필드 형식 오류")

        csp_deps = m.get("csp_deployments")
        if csp_deps is not None:
            if not isinstance(csp_deps, list):
                errors.append(f"prices.json: '{name}' csp_deployments는 배열이어야 함")
            else:
                seen_csps: set[str] = set()
                for dep in csp_deps:
                    if not isinstance(dep, dict) or dep.get("provider") not in VALID_CSPS:
                        errors.append(f"prices.json: '{name}' csp_deployments provider 오류")
                        continue
                    if dep["provider"] in seen_csps:
                        errors.append(f"prices.json: '{name}' csp_deployments 중복 provider '{dep['provider']}'")
                    seen_csps.add(dep["provider"])
                    if (
                        not isinstance(dep.get("model_id"), str)
                        or not dep["model_id"].strip()
                        or not isinstance(dep.get("endpoint_url"), str)
                        or not dep["endpoint_url"].startswith("https://")
                        or not isinstance(dep.get("docs_url"), str)
                        or not dep["docs_url"].startswith("https://")
                    ):
                        errors.append(f"prices.json: '{name}' ({dep['provider']}) csp_deployments 필수 필드 오류")
                    if "regions" in dep and (
                        not isinstance(dep["regions"], list)
                        or any(not isinstance(r, str) or not r.strip() for r in dep["regions"])
                    ):
                        errors.append(f"prices.json: '{name}' ({dep['provider']}) csp_deployments regions 형식 오류")
                    dz = dep.get("zdr")
                    if (
                        not isinstance(dz, dict)
                        or dz.get("status") not in VALID_ZDR_STATUSES
                        or not isinstance(dz.get("policy_url"), str)
                        or not dz["policy_url"].startswith("https://")
                        or not isinstance(dz.get("note"), str)
                        or not dz["note"].strip()
                    ):
                        errors.append(f"prices.json: '{name}' ({dep['provider']}) csp_deployments zdr 오류")

        if m.get("deprecated"):
            deprecated_names.add(name.lower())

    seen_open_ids: set[str] = set()
    for m in open_data.get("models", []):
        mid = m.get("id")
        name = m.get("name", "")
        if not mid or not name or not m.get("family"):
            errors.append(f"open-models.json: 필수 필드 누락 ({m})")
            continue
        if m["family"] not in VALID_FAMILIES:
            errors.append(f"open-models.json: '{name}' 알 수 없는 family '{m['family']}'")
        if mid in seen_open_ids:
            errors.append(f"open-models.json: 중복 ID '{mid}'")
        seen_open_ids.add(mid)

        if name.lower() in deprecated_names and not m.get("deprecated"):
            errors.append(f"교차 정합성 오류: '{name}'은 prices.json에서 deprecated이나 open-models.json에서 활성 상태")

        desc = m.get("description")
        if isinstance(desc, str) and desc.endswith("..."):
            errors.append(f"open-models.json: '{name}' description이 '...'으로 중간 절단됨")
        if "docs_url" in m and (not isinstance(m["docs_url"], str) or not m["docs_url"].startswith("https://")):
            errors.append(f"open-models.json: '{name}' docs_url 형식 오류")
        if "modalities" in m and (
            not isinstance(m["modalities"], list)
            or any(not isinstance(mod, str) or not mod.strip() for mod in m["modalities"])
        ):
            errors.append(f"open-models.json: '{name}' modalities 형식 오류")
        if "max_context_tokens" in m and (
            isinstance(m["max_context_tokens"], bool)
            or not isinstance(m["max_context_tokens"], int)
            or m["max_context_tokens"] <= 0
        ):
            errors.append(f"open-models.json: '{name}' max_context_tokens 형식 오류")

        has_any_csp = False
        for csp in ("aws", "gcp", "azure"):
            entry = m.get(csp)
            if entry is not None:
                has_any_csp = True
                c_in = entry.get("input")
                c_out = entry.get("output")
                if c_in is None or c_out is None:
                    errors.append(f"open-models.json: '{name}' ({csp}) 가격 누락")
                elif c_in < 0 or c_out < 0:
                    errors.append(f"open-models.json: '{name}' ({csp}) 음수 가격 ({c_in}/{c_out})")
                elif c_out < c_in:
                    errors.append(f"open-models.json: '{name}' ({csp}) 출력 단가({c_out}) < 입력 단가({c_in})")
                if "endpoint_url" in entry and (
                    not isinstance(entry["endpoint_url"], str)
                    or not entry["endpoint_url"].startswith("https://")
                ):
                    errors.append(f"open-models.json: '{name}' ({csp}) endpoint_url 형식 오류")
                if "docs_url" in entry and (
                    not isinstance(entry["docs_url"], str)
                    or not entry["docs_url"].startswith("https://")
                ):
                    errors.append(f"open-models.json: '{name}' ({csp}) docs_url 형식 오류")
                if "global_endpoint" in entry and not isinstance(entry["global_endpoint"], bool):
                    errors.append(f"open-models.json: '{name}' ({csp}) global_endpoint는 boolean이어야 함")
                if "regions" in entry:
                    if not isinstance(entry["regions"], list) or any(
                        not isinstance(r, str) or not r.strip() for r in entry["regions"]
                    ):
                        errors.append(f"open-models.json: '{name}' ({csp}) regions 형식 오류")
                    elif csp == "aws":
                        for r in entry["regions"]:
                            if r.startswith(("europe-", "asia-", "australia-", "northamerica-", "southamerica-")) or (
                                r.startswith("us-") and not re.match(r"^us-(?:east|west)-\d+$", r)
                            ):
                                errors.append(f"open-models.json: '{name}' (aws) cross-CSP region leak '{r}'")
                if "zdr" in entry:
                    ez = entry["zdr"]
                    if (
                        not isinstance(ez, dict)
                        or ez.get("status") not in VALID_ZDR_STATUSES
                        or not isinstance(ez.get("policy_url"), str)
                        or not ez["policy_url"].startswith("https://")
                        or not isinstance(ez.get("note"), str)
                        or not ez["note"].strip()
                    ):
                        errors.append(f"open-models.json: '{name}' ({csp}) zdr 형식 오류")
        if not has_any_csp:
            errors.append(f"open-models.json: '{name}' 제공 CSP가 하나도 없음")

    return errors


def main() -> None:
    errors = validate_all()
    if errors:
        print("[FAIL] 데이터 정합성 검증 실패:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        sys.exit(1)
    print("[OK] prices.json & open-models.json 정합성 검증 통과")


if __name__ == "__main__":
    main()
