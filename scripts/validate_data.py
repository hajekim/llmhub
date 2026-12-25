#!/usr/bin/env python3
"""
LLMHub 데이터 스키마 및 정합성 검증 스크립트 (CI용).
prices.json과 open-models.json의 무결성을 검사한다.
"""

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).parent.parent
PRICES_FILE = ROOT / "prices.json"
OPEN_MODELS_FILE = ROOT / "open-models.json"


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
            if lc_in is None or lc_out is None or not lc.get("threshold_tokens"):
                errors.append(f"prices.json: '{name}' long_context 필드 불완전")
            elif abs(lc_in - inp) < 1e-9 and abs(lc_out - out) < 1e-9:
                errors.append(f"prices.json: '{name}' Short/Long 가격이 동일함 (왜곡 의심)")

        sd = m.get("shutdown_date")
        if sd and sd < today_iso and not m.get("deprecated"):
            errors.append(f"prices.json: '{name}' shutdown_date({sd}) 경과했으나 deprecated=false")

        if m.get("deprecated"):
            deprecated_names.add(name.lower())

    seen_open_ids: set[str] = set()
    for m in open_data.get("models", []):
        mid = m.get("id")
        name = m.get("name", "")
        if not mid or not name or not m.get("family"):
            errors.append(f"open-models.json: 필수 필드 누락 ({m})")
            continue
        if mid in seen_open_ids:
            errors.append(f"open-models.json: 중복 ID '{mid}'")
        seen_open_ids.add(mid)

        if name.lower() in deprecated_names and not m.get("deprecated"):
            errors.append(f"교차 정합성 오류: '{name}'은 prices.json에서 deprecated이나 open-models.json에서 활성 상태")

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
