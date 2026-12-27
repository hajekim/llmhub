#!/usr/bin/env python3
"""
LLMHub 가격 스크래퍼.
세 제공사 가격 페이지를 파싱해 prices.json을 갱신한다.
파싱 실패 시 기존 데이터를 유지하고 오류를 출력한다.
"""

import json
import os
import re
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

import requests
from bs4 import BeautifulSoup

from lifecycle import (
    apply_lifecycle_updates,
    fetch_anthropic_lifecycle,
    fetch_google_lifecycle,
    fetch_openai_lifecycle,
    find_missing_from_pricing,
)

ROOT = Path(__file__).parent.parent
PRICES_FILE = ROOT / "prices.json"

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; LLMHub-Scraper/1.0)"}


def load_existing() -> dict:
    if PRICES_FILE.exists():
        with open(PRICES_FILE) as f:
            return json.load(f)
    return {"models": []}


def save(data: dict) -> None:
    data["last_updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with open(PRICES_FILE, "w") as f:
        json.dump(data, f, indent=2)
    print(f"[OK] prices.json saved ({len(data['models'])} models)")


def parse_price(text: str) -> float | None:
    """'$1.25 / MTok' 또는 '$0.075' 형태에서 float 추출."""
    m = re.search(r"\$([0-9]+(?:\.[0-9]+)?)", text)
    return float(m.group(1)) if m else None


def _last_header_cells(table) -> list[str]:
    """2단 헤더 테이블에서 실제 데이터 컬럼에 대응하는 마지막 헤더 행의 텍스트 목록 반환."""
    thead = table.find("thead")
    header_rows = thead.find_all("tr") if thead else [
        tr for tr in table.find_all("tr") if tr.find_all("th") and not tr.find_all("td")
    ]
    if header_rows:
        return [th.get_text(" ", strip=True).lower() for th in header_rows[-1].find_all("th")]
    return [th.get_text(" ", strip=True).lower() for th in table.find_all("th")]


def parse_short_long_cell(text: str) -> tuple[float | None, float | None]:
    """'Short $8.00 Long $16.00' 또는 '$8.00'에서 (short_price, long_price) 추출."""
    short_m = re.search(r"short[^$]*\$([0-9]+(?:\.[0-9]+)?)", text, re.IGNORECASE)
    long_m = re.search(r"long[^$]*\$([0-9]+(?:\.[0-9]+)?)", text, re.IGNORECASE)
    if short_m:
        return float(short_m.group(1)), (float(long_m.group(1)) if long_m else None)
    return parse_price(text), None


def normalize_openai_name(raw: str) -> str:
    """페이지 원본 이름을 표시용으로 변환. 'gpt-6.3-astra' → 'GPT-6.3 Astra', 'gpt-6-luna' → 'GPT-6 Luna'."""
    if not raw.startswith("gpt-"):
        return raw
    m = re.match(r"(\d+(?:\.\d+)*)(.*)", raw[4:])
    if m:
        version, rest = m.group(1), m.group(2).lstrip("- ")
        return f"GPT-{version}" + (f" {rest.replace('-', ' ').title()}" if rest else "")
    return raw


def scrape_anthropic() -> list[dict]:
    """Anthropic 가격 페이지에서 Claude 모델 파싱."""
    url = "https://platform.claude.com/docs/en/about-claude/pricing"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=20)
        resp.raise_for_status()
    except Exception as e:
        print(f"[WARN] Anthropic fetch failed: {e}", file=sys.stderr)
        return []

    soup = BeautifulSoup(resp.text, "html.parser")
    models_by_name: dict[str, dict] = {}

    for table in soup.find_all("table"):
        headers = _last_header_cells(table)
        input_col = next((i for i, h in enumerate(headers) if h == "input" or "base input" in h), None)
        output_col = next((i for i, h in enumerate(headers) if h == "output" or "base output" in h), None)
        cache_col = next((i for i, h in enumerate(headers) if "hit" in h or "cache read" in h), None)
        if input_col is None or output_col is None:
            continue

        for row in table.find_all("tr"):
            cells = [td.get_text(" ", strip=True) for td in row.find_all("td")]
            if len(cells) <= max(input_col, output_col):
                continue
            raw = re.sub(r"[\ue000-\uf8ff]+", "", cells[0]).strip()
            if not raw.lower().startswith("claude"):
                continue
            # 모델명만 추출 (뒤에 붙는 설명 문장 제거: "Claude Opus 5.6 For long-running...")
            m_name = re.match(r"^(Claude\s+[A-Za-z]+\s+\d+(?:\.\d+)?)", raw)
            if not m_name:
                continue
            name = m_name.group(1).strip()
            if name in models_by_name:
                continue
            deprecated = bool(re.search(r"(?:deprecated|retired)", raw, re.IGNORECASE))
            input_price = parse_price(cells[input_col])
            output_price = parse_price(cells[output_col])
            if input_price is None or output_price is None:
                continue
            cache_price = (
                parse_price(cells[cache_col])
                if cache_col is not None and len(cells) > cache_col
                else None
            )
            model_id = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
            entry = {
                "id": model_id,
                "name": name,
                "provider": "anthropic",
                "input_price_per_mtok": input_price,
                "output_price_per_mtok": output_price,
                "deprecated": deprecated,
            }
            if cache_price is not None:
                entry["cache_read_price_per_mtok"] = cache_price
            models_by_name[name] = entry
        if models_by_name:
            break  # 첫 번째 메인 가격 테이블만 사용

    models = list(models_by_name.values())
    print(f"[Anthropic] {len(models)} models")
    return models


def scrape_openai() -> list[dict]:
    """OpenAI 가격 페이지에서 표준(Standard) GPT·o 모델 파싱."""
    url = "https://developers.openai.com/api/docs/pricing"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=20)
        resp.raise_for_status()
    except Exception as e:
        print(f"[WARN] OpenAI fetch failed: {e}", file=sys.stderr)
        return []

    soup = BeautifulSoup(resp.text, "html.parser")
    models_by_name: dict[str, dict] = {}

    SKIP_KEYWORDS = {
        "realtime", "audio", "image", "video", "sora", "transcribe",
        "tts", "whisper", "search", "healthcare", "cyber",
    }

    for table in soup.find_all("table"):
        all_headers = [th.get_text(" ", strip=True).lower() for th in table.find_all("th")]
        headers = _last_header_cells(table)
        if not any("input" in h for h in headers) or not any("output" in h for h in headers):
            continue
        if any("training" in h or "modality" in h for h in all_headers):
            continue

        # 1) 구형 Short/Long Context 분리 컬럼 테이블
        has_short_long = any("short context" in h for h in all_headers) and any("long context" in h for h in all_headers)
        if has_short_long:
            for row in table.find_all("tr")[1:]:
                cells = [td.get_text(separator=" ", strip=True) for td in row.find_all("td")]
                if len(cells) < 4:
                    continue
                raw_name = cells[0].strip()
                if not raw_name or not any(c.isdigit() for c in raw_name):
                    continue
                if any(kw in raw_name.lower() for kw in SKIP_KEYWORDS):
                    continue
                name = normalize_openai_name(raw_name)
                if name in models_by_name:
                    continue
                short_in = parse_price(cells[1])
                short_out = parse_price(cells[3])
                long_in = parse_price(cells[4]) if len(cells) >= 7 else None
                long_out = parse_price(cells[6]) if len(cells) >= 7 else None

                if short_in is not None and short_out is not None:
                    input_price, output_price = short_in, short_out
                elif long_in is not None and long_out is not None:
                    input_price, output_price = long_in, long_out
                else:
                    continue
                model_id = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
                entry = {
                    "id": model_id,
                    "name": name,
                    "provider": "openai",
                    "input_price_per_mtok": input_price,
                    "output_price_per_mtok": output_price,
                    "deprecated": False,
                }
                if (
                    short_in is not None
                    and long_in is not None
                    and long_out is not None
                    and (abs(long_in - short_in) > 1e-9 or abs(long_out - short_out) > 1e-9)
                ):
                    entry["long_context"] = {
                        "threshold_tokens": 272000,
                        "input_price_per_mtok": long_in,
                        "output_price_per_mtok": long_out,
                    }
                models_by_name[name] = entry
            if models_by_name:
                break
            continue

        # 2) 신형 테이블: 마지막 헤더 행에서 Input / Output / Cached input 컬럼 인덱스 감지
        input_col = next((i for i, h in enumerate(headers) if h == "input"), None)
        output_col = next((i for i, h in enumerate(headers) if h == "output"), None)
        cache_col = next((i for i, h in enumerate(headers) if "cached" in h), None)
        if input_col is None or output_col is None:
            continue

        for row in table.find_all("tr"):
            cells = [td.get_text(separator=" ", strip=True) for td in row.find_all("td")]
            if len(cells) <= max(input_col, output_col):
                continue
            raw_name = cells[0].strip()
            if not raw_name or not any(c.isdigit() for c in raw_name):
                continue
            if any(kw in raw_name.lower() for kw in SKIP_KEYWORDS):
                continue
            name = normalize_openai_name(raw_name)
            if name in models_by_name:
                continue

            short_in, long_in = parse_short_long_cell(cells[input_col])
            short_out, long_out = parse_short_long_cell(cells[output_col])
            if short_in is None or short_out is None:
                continue
            cache_short, cache_long = (
                parse_short_long_cell(cells[cache_col])
                if cache_col is not None and len(cells) > cache_col
                else (None, None)
            )

            model_id = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
            entry = {
                "id": model_id,
                "name": name,
                "provider": "openai",
                "input_price_per_mtok": short_in,
                "output_price_per_mtok": short_out,
                "deprecated": False,
            }
            if cache_short is not None:
                entry["cache_read_price_per_mtok"] = cache_short
            if (
                long_in is not None
                and long_out is not None
                and (abs(long_in - short_in) > 1e-9 or abs(long_out - short_out) > 1e-9)
            ):
                lc_entry = {
                    "threshold_tokens": 272000,
                    "input_price_per_mtok": long_in,
                    "output_price_per_mtok": long_out,
                }
                if cache_long is not None:
                    lc_entry["cache_read_price_per_mtok"] = cache_long
                entry["long_context"] = lc_entry
            models_by_name[name] = entry

        if models_by_name:
            break  # 첫 번째 Standard 테이블만 사용 (Priority/Flex/Batch 제외)

    models = list(models_by_name.values())
    print(f"[OpenAI] {len(models)} models")
    return models


def _is_google_row_active(raw_name: str, today) -> bool:
    """'through <Month> <Day>, <Year>' 또는 'starting <Month> <Day>, <Year>' 조건이 현재 날짜에 유효한지 판별."""
    m_through = re.search(r"through\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})", raw_name, re.IGNORECASE)
    if m_through:
        try:
            dt = datetime.strptime(re.sub(r"\s+", " ", m_through.group(1)), "%B %d, %Y").date()
            if today > dt:
                return False
        except ValueError:
            pass

    m_starting = re.search(r"starting\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})", raw_name, re.IGNORECASE)
    if m_starting:
        try:
            dt = datetime.strptime(re.sub(r"\s+", " ", m_starting.group(1)), "%B %d, %Y").date()
            if today < dt:
                return False
        except ValueError:
            pass

    return True


def _normalize_google_name(raw_name: str) -> str:
    """Google 가격표 모델명에서 날짜 조건, 각주(*), 중복 변형(Cyber Permissive 등)을 제거해 정규화."""
    # 괄호 안의 날짜 조건 먼저 제거 (내부 쉼표 보호): "(Starting December 1, 2026)"
    name = re.sub(r"\s*\((?:starting|through)[^)]*\)", "", raw_name, flags=re.IGNORECASE)
    # 괄호 밖 날짜 조건 제거: "* through December 31, 2026", "Starting January 1, 2027"
    name = re.sub(r"\s*\*?\s*(?:starting|through)\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}", "", name, flags=re.IGNORECASE)
    # 쉼표로 묶인 복수 모델명 중 첫 번째 기본 모델만 사용
    name = name.split(",")[0].strip()
    # 각주 기호 및 하이픈 정규화 ("Flash-Lite" → "Flash Lite")
    name = re.sub(r"[\*\[\]0-9]+$", lambda m: "" if "*" in m.group(0) or "[" in m.group(0) else m.group(0), name)
    name = name.replace("*", "").replace("Flash-Lite", "Flash Lite")
    return re.sub(r"\s+", " ", name).strip()


def scrape_google(today=None) -> list[dict]:
    """Google Cloud 가격 페이지에서 Gemini 표준(PayGo) 모델 파싱.
    - Standard / Token-based 탭만 처리 (Priority, Flex/Batch, CodeMender 등 제외)
    - Region 컬럼이 있으면 Global 행 우선 사용
    - <=200K / >200K 컬럼이 있으면 long_context(200000) 함께 추출
    - through / starting 날짜 조건이 있으면 today 기준 유효한 가격만 채택"""
    url = "https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=20)
        resp.raise_for_status()
    except Exception as e:
        print(f"[WARN] Google fetch failed: {e}", file=sys.stderr)
        return []

    if today is None:
        today = datetime.now(timezone.utc).date()

    soup = BeautifulSoup(resp.text, "html.parser")
    models_by_name: dict[str, dict] = {}

    SKIP_KEYWORDS = {
        "audio", "image", "grounding", "gemma", "live", "translate",
        "computer use", "cyber", "tts", "transcribe", "embedding",
        "robotics", "omni", "deep research", "decision", "nano banana",
        "gemini 1.", "gemini er ",
    }
    SKIP_TAB_KEYWORDS = {"priority", "batch", "flex", "deferred", "off-peak"}
    SKIP_HEADER_KEYWORDS = {"priority", "flex", "codemender", "alphaevolve", "storage", "128k", "feature", "request type"}

    def commit_model(name: str | None, inp: float | None, out: float | None,
                     long_in: float | None, long_out: float | None,
                     cache_read: float | None) -> None:
        if not name or inp is None or out is None or name in models_by_name:
            return
        model_id = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        entry: dict = {
            "id": model_id,
            "name": name,
            "provider": "google",
            "input_price_per_mtok": inp,
            "output_price_per_mtok": out,
            "deprecated": False,
        }
        if cache_read is not None:
            entry["cache_read_price_per_mtok"] = cache_read
        if (
            long_in is not None
            and long_out is not None
            and (abs(long_in - inp) > 1e-9 or abs(long_out - out) > 1e-9)
        ):
            entry["long_context"] = {
                "threshold_tokens": 200000,
                "input_price_per_mtok": long_in,
                "output_price_per_mtok": long_out,
            }
        models_by_name[name] = entry

    for table in soup.find_all("table"):
        headers = [th.get_text(" ", strip=True).lower() for th in table.find_all("th")]
        if not any("model" in h for h in headers) or not any("type" in h for h in headers):
            continue
        if any(any(kw in h for kw in SKIP_HEADER_KEYWORDS) for h in headers):
            continue
        if "gemini" not in table.get_text().lower():
            continue

        # tabpanel 소속인 경우 Priority/Batch/Flex 탭 제외
        tp = table.find_parent(attrs={"role": "tabpanel"})
        if tp and tp.get("aria-labelledby"):
            tab_el = soup.find(id=tp["aria-labelledby"])
            tab_label = tab_el.get_text(" ", strip=True).lower() if tab_el else ""
            if any(kw in tab_label for kw in SKIP_TAB_KEYWORDS):
                continue

        # 컬럼 인덱스 감지
        type_col = next((i for i, h in enumerate(headers) if "type" in h), 1)
        region_col = next((i for i, h in enumerate(headers) if "region" in h), None)
        short_col = next(
            (i for i, h in enumerate(headers)
             if "price" in h and "cache" not in h and "batch" not in h and "> 200k" not in h and ">200k" not in h),
            None,
        )
        long_col = next(
            (i for i, h in enumerate(headers)
             if "price" in h and "cache" not in h and ("> 200k" in h or ">200k" in h)),
            None,
        )
        cache_col = next(
            (i for i, h in enumerate(headers)
             if "cache" in h and "write" not in h and "> 200k" not in h and ">200k" not in h),
            None,
        )
        if short_col is None:
            continue

        current_name: str | None = None
        current_type: str = ""
        current_input: float | None = None
        current_input_is_global = False
        current_output: float | None = None
        current_output_is_global = False
        current_long_in: float | None = None
        current_long_out: float | None = None
        current_cache_read: float | None = None

        for row in table.find_all("tr")[1:]:
            cells = [td.get_text(" ", strip=True) for td in row.find_all("td")]
            if not cells:
                continue

            raw_first = cells[0].strip()
            # 구형(셀 1개 모델명 행)과 신형(셀 0번에 모델명, 후속 행은 빈 문자열) 모두 지원
            if raw_first:
                commit_model(
                    current_name, current_input, current_output,
                    current_long_in, current_long_out, current_cache_read,
                )
                current_name = None
                current_type = ""
                current_input = current_output = current_long_in = current_long_out = current_cache_read = None
                current_input_is_global = current_output_is_global = False

                if raw_first.lower().startswith("gemini") and _is_google_row_active(raw_first, today):
                    norm = _normalize_google_name(raw_first)
                    if norm.lower().startswith("gemini") and not any(kw in norm.lower() for kw in SKIP_KEYWORDS):
                        current_name = norm

                if len(cells) == 1:
                    continue

            if not current_name or len(cells) <= short_col:
                continue

            row_type = cells[type_col].lower() if len(cells) > type_col and cells[type_col] else current_type
            if len(cells) > type_col and cells[type_col]:
                current_type = row_type

            # Region 컬럼이 있으면 Global 행이 Non-global 행보다 항상 우선
            region_val = cells[region_col].lower() if region_col is not None and len(cells) > region_col else "global"
            is_global = "non-global" not in region_val

            price = parse_price(cells[short_col])
            long_price = parse_price(cells[long_col]) if long_col is not None and len(cells) > long_col else None
            cache_price = parse_price(cells[cache_col]) if cache_col is not None and len(cells) > cache_col else None
            if price is None:
                continue

            is_text_input = (
                "input" in row_type
                and "cached" not in row_type
                and (
                    "text" in row_type
                    or not any(m in row_type for m in ("audio", "image", "video"))
                )
            )
            is_text_output = (
                "output" in row_type
                and "text" in row_type
                and "audio" not in row_type
                and "image" not in row_type
                and "video" not in row_type
            )

            if is_text_input and (current_input is None or (is_global and not current_input_is_global)):
                current_input = price
                current_input_is_global = is_global
                if long_price is not None:
                    current_long_in = long_price
                if cache_price is not None:
                    current_cache_read = cache_price
            elif is_text_output and (current_output is None or (is_global and not current_output_is_global)):
                current_output = price
                current_output_is_global = is_global
                if long_price is not None:
                    current_long_out = long_price

        commit_model(
            current_name, current_input, current_output,
            current_long_in, current_long_out, current_cache_read,
        )

    models = list(models_by_name.values())
    if not models:
        print("[WARN] Google: 0 models — 기존 데이터 유지", file=sys.stderr)
    else:
        print(f"[Google] {len(models)} models")
    return models


def validate_scraped(scraped: list[dict], counts: dict, existing: dict) -> list[str]:
    """스크래핑 결과의 이상치를 검사하여 오류 목록을 반환."""
    errors: list[str] = []
    for provider, count in counts.items():
        if count == 0:
            errors.append(f"[{provider}] 수집된 모델이 0건입니다.")

    existing_by_id = {m["id"]: m for m in existing.get("models", [])}
    existing_by_name = {m["name"]: m for m in existing.get("models", [])}
    for m in scraped:
        name = m.get("name", "")
        inp = m.get("input_price_per_mtok")
        out = m.get("output_price_per_mtok")
        if not name or len(name) > 60 or re.search(r"[\x00-\x1f\ue000-\uf8ff]", name):
            errors.append(f"비정상 모델명 감지: {name!r}")
        if inp is None or out is None or inp < 0 or out < 0:
            errors.append(f"{name}: 유효하지 않은 가격 ({inp} / {out})")
            continue
        if out < inp:
            errors.append(f"{name}: 출력 단가(${out}) < 입력 단가(${inp}) — 컬럼 오파싱 의심")
        old = existing_by_id.get(m["id"]) or existing_by_name.get(name)
        if old:
            for field, label in (("input_price_per_mtok", "입력"), ("output_price_per_mtok", "출력")):
                old_v = old.get(field)
                new_v = m[field]
                if old_v and old_v > 0 and abs(new_v - old_v) / old_v > 0.8:
                    errors.append(f"{name}: {label} 단가 80% 초과 급변 (${old_v} → ${new_v})")
    return errors


def merge(existing: dict, scraped: list[dict]) -> tuple[dict, list[str]]:
    """
    스크래핑 결과를 기존 데이터와 병합.
    - ID 우선 매칭, 없으면 이름으로 fallback (ID 형식 변경 시 중복 방지)
    - 기존에 있는 모델은 가격·캐시·long_context·deprecated를 업데이트 (수동 필드 유지)
    - 새 모델은 추가, 사라진 모델은 유지 (수동 삭제만 가능)
    """
    existing_map = {m["id"]: dict(m) for m in existing.get("models", [])}
    existing_by_name = {m["name"]: m["id"] for m in existing.get("models", [])}
    changes = []

    for m in scraped:
        matched_id = m["id"]

        # ID 불일치 시 이름으로 fallback (ID 형식 버그 수정 후 중복 생성 방지)
        if matched_id not in existing_map and m["name"] in existing_by_name:
            old_id = existing_by_name[m["name"]]
            existing_map[m["id"]] = existing_map.pop(old_id)
            existing_by_name[m["name"]] = m["id"]

        if matched_id in existing_map:
            old = existing_map[matched_id]
            diffs = []
            for field, label in [
                ("input_price_per_mtok",  "입력"),
                ("output_price_per_mtok", "출력"),
            ]:
                old_val = old.get(field)
                new_val = m[field]
                if old_val is not None and abs(old_val - new_val) > 1e-9:
                    arrow = "↑" if new_val > old_val else "↓"
                    if old_val > 0:
                        pct = (new_val - old_val) / old_val * 100
                        diffs.append(f"{label} ${old_val:.3f}→${new_val:.3f} ({arrow}{abs(pct):.1f}%)")
                    else:
                        diffs.append(f"{label} ${old_val:.3f}→${new_val:.3f} ({arrow}new)")

            today_iso = datetime.now(timezone.utc).date().isoformat()
            effective_dep = (
                bool(old.get("deprecated"))
                or bool(m["deprecated"])
                or bool(old.get("shutdown_date") and old["shutdown_date"] < today_iso)
            )
            update_fields = {
                "id": m["id"],
                "input_price_per_mtok":  m["input_price_per_mtok"],
                "output_price_per_mtok": m["output_price_per_mtok"],
                "deprecated": effective_dep,
            }
            if bool(old.get("deprecated")) != effective_dep:
                diffs.append(f"deprecated {old.get('deprecated')}→{effective_dep}")

            if "cache_read_price_per_mtok" in m:
                old_cache = old.get("cache_read_price_per_mtok")
                new_cache = m["cache_read_price_per_mtok"]
                if old_cache is None or abs(old_cache - new_cache) > 1e-9:
                    diffs.append(f"캐시 ${old_cache if old_cache is not None else 0:.3f}→${new_cache:.3f}")
                update_fields["cache_read_price_per_mtok"] = new_cache

            if "long_context" in m:
                existing_lc = old.get("long_context") or {}
                new_lc = {
                    "threshold_tokens": existing_lc.get("threshold_tokens", m["long_context"]["threshold_tokens"]),
                    "input_price_per_mtok": m["long_context"]["input_price_per_mtok"],
                    "output_price_per_mtok": m["long_context"]["output_price_per_mtok"],
                }
                if "cache_read_price_per_mtok" in m["long_context"]:
                    new_lc["cache_read_price_per_mtok"] = m["long_context"]["cache_read_price_per_mtok"]
                elif "cache_read_price_per_mtok" in existing_lc:
                    new_lc["cache_read_price_per_mtok"] = existing_lc["cache_read_price_per_mtok"]
                if (
                    existing_lc.get("input_price_per_mtok") != new_lc["input_price_per_mtok"]
                    or existing_lc.get("output_price_per_mtok") != new_lc["output_price_per_mtok"]
                    or existing_lc.get("cache_read_price_per_mtok") != new_lc.get("cache_read_price_per_mtok")
                ):
                    diffs.append(f"Long ${new_lc['input_price_per_mtok']:.2f}/${new_lc['output_price_per_mtok']:.2f}")
                update_fields["long_context"] = new_lc

            if diffs:
                changes.append(f"  {m['name']}: {', '.join(diffs)}")
            existing_map[matched_id].update(update_fields)
        else:
            existing_map[m["id"]] = dict(m)
            changes.append(
                f"  {m['name']} [신규] 입력 ${m['input_price_per_mtok']:.3f} / 출력 ${m['output_price_per_mtok']:.3f}"
            )

    today_iso = datetime.now(timezone.utc).date().isoformat()
    for m in existing_map.values():
        if m.get("shutdown_date") and m["shutdown_date"] < today_iso and not m.get("deprecated"):
            m["deprecated"] = True
            changes.append(f"  {m['name']}: shutdown_date({m['shutdown_date']}) 경과 → deprecated")

    return {"models": list(existing_map.values())}, changes


def _changes_to_table(changes: list[str]) -> str:
    """merge()가 반환한 변동 문자열 목록을 마크다운 테이블로 변환."""
    rows = []
    for line in changes:
        line = line.strip()
        m = re.match(r"(.+?) \[신규\] 입력 \$([0-9.]+) / 출력 \$([0-9.]+)", line)
        if m:
            rows.append(
                f"| {m.group(1)} | 신규 | — | ${m.group(2)} / ${m.group(3)} | — |"
            )
            continue
        name_m = re.match(r"(.+?):\s+(.+)", line)
        if name_m:
            model_name = name_m.group(1)
            for diff in name_m.group(2).split(", "):
                part = diff.strip()
                dm = re.match(
                    r"(입력|출력) \$([0-9.]+)→\$([0-9.]+) \(([↑↓][^)]+)\)", part
                )
                if dm:
                    rows.append(
                        f"| {model_name} | {dm.group(1)} | ${dm.group(2)} | ${dm.group(3)} | {dm.group(4)} |"
                    )
                    continue
                cm = re.match(r"캐시 \$([0-9.]+)→\$([0-9.]+)", part)
                if cm:
                    rows.append(
                        f"| {model_name} | 캐시 | ${cm.group(1)} | ${cm.group(2)} | — |"
                    )
                    continue
                lm = re.match(r"Long (\S+)", part)
                if lm:
                    rows.append(f"| {model_name} | Long | — | {lm.group(1)} | — |")
                    continue
                if "deprecated" in part or "shutdown_date" in part:
                    rows.append(f"| {model_name} | 상태 | — | {part} | — |")
    if not rows:
        return ""
    return (
        "\n### 변동 내역\n\n"
        "| 모델 | 구분 | 이전 | 이후 | 변동률 |\n"
        "|------|------|-----:|-----:|-------:|\n"
        + "\n".join(rows) + "\n"
    )


def write_history(before_sha: str, counts: dict, changes: list[str], data: dict, success: bool) -> None:
    """HISTORY.md에 실행 결과를 맨 위에 prepend."""
    KST = timezone(timedelta(hours=9))
    now = datetime.now(KST)
    weekdays = ["월", "화", "수", "목", "금", "토", "일"]
    date_str = now.strftime(f"%Y-%m-%d ({weekdays[now.weekday()]}) %H:%M KST")

    status = "성공" if success else "실패"
    total = len(data.get("models", []))
    display = {"anthropic": "Anthropic", "openai": "OpenAI", "google": "Google", "xai": "xAI"}
    counts_str = " · ".join(f"{display.get(p, p)} {n}개" for p, n in counts.items())
    change_label = f"{len(changes)}건" if changes else "없음"

    changes_md = _changes_to_table(changes)

    entry = (
        f"## {date_str}\n\n"
        f"**실행 상태:** {status}  \n"
        f"**이전 커밋:** `{before_sha}` — 롤백: `git checkout {before_sha} -- prices.json`  \n"
        f"**수집 현황:** {counts_str} (총 {total}개)  \n"
        f"**가격 변동:** {change_label}\n"
        f"{changes_md}\n---\n"
    )

    HEADER = (
        "# LLMHub 가격 수집 이력\n\n"
        "자동화된 월간 스크래핑 실행 결과를 기록합니다.  \n"
        "잘못 수집된 데이터 발견 시 각 항목의 롤백 명령어를 사용하세요.\n\n"
        "---\n"
    )

    history_file = ROOT / "HISTORY.md"
    if history_file.exists():
        existing = history_file.read_text(encoding="utf-8")
        marker = "---\n"
        idx = existing.find(marker)
        if idx != -1:
            new_content = existing[: idx + len(marker)] + "\n" + entry + existing[idx + len(marker):]
        else:
            new_content = HEADER + "\n" + entry
    else:
        new_content = HEADER + "\n" + entry

    history_file.write_text(new_content, encoding="utf-8")
    print(f"[OK] HISTORY.md 갱신 ({date_str})")


OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models"


def fetch_openrouter_models() -> list[dict]:
    """OpenRouter 공개 모델 카탈로그 JSON 조회 (xAI 수집 및 openrouter_id/max_context_tokens 보강용)."""
    try:
        resp = requests.get(OPENROUTER_MODELS_URL, headers=HEADERS, timeout=20)
        resp.raise_for_status()
        return [m for m in resp.json().get("data", []) if ":" not in m.get("id", "")]
    except Exception as e:
        print(f"[WARN] OpenRouter fetch failed: {e}", file=sys.stderr)
        return []


def scrape_xai(or_models: list[dict] | None = None) -> list[dict]:
    """OpenRouter 구조화 JSON에서 xAI(Grok) 최신 채팅 모델 가격 및 컨텍스트 수집."""
    if or_models is None:
        or_models = fetch_openrouter_models()
    models_by_name: dict[str, dict] = {}
    SKIP_KW = {"vision", "image", "audio", "beta", "free"}

    for m in or_models:
        mid = m.get("id", "")
        if not mid.startswith("x-ai/grok-"):
            continue
        slug = mid.split("/", 1)[1]
        if any(kw in slug.lower() for kw in SKIP_KW):
            continue
        pricing = m.get("pricing") or {}
        try:
            inp = round(float(pricing.get("prompt", -1)) * 1_000_000, 6)
            out = round(float(pricing.get("completion", -1)) * 1_000_000, 6)
        except (TypeError, ValueError):
            continue
        if inp < 0 or out < 0 or out < inp:
            continue
        # 표시명 정규화: "x-ai/grok-4.7" -> "Grok 4.7", "x-ai/grok-4.20-multi-agent" -> "Grok 4.20 Multi-Agent"
        raw_name = (m.get("name") or "").split(":", 1)[-1].strip()
        if not raw_name.lower().startswith("grok"):
            parts = slug.split("-")
            raw_name = "Grok " + " ".join(p.title() if not p[0].isdigit() else p for p in parts[1:])
        if raw_name in models_by_name:
            continue
        model_id = re.sub(r"[^a-z0-9]+", "-", raw_name.lower()).strip("-")
        entry: dict = {
            "id": model_id,
            "name": raw_name,
            "provider": "xai",
            "input_price_per_mtok": inp,
            "output_price_per_mtok": out,
            "deprecated": False,
            "openrouter_id": mid,
        }
        ctx = m.get("context_length")
        if isinstance(ctx, int) and ctx > 0:
            entry["max_context_tokens"] = ctx
        cache_raw = pricing.get("input_cache_read")
        if cache_raw is not None:
            try:
                cache_val = round(float(cache_raw) * 1_000_000, 6)
                if 0 <= cache_val <= inp:
                    entry["cache_read_price_per_mtok"] = cache_val
            except (TypeError, ValueError):
                pass
        models_by_name[raw_name] = entry

    models = list(models_by_name.values())
    print(f"[xAI] {len(models)} models")
    return models


def enrich_with_openrouter(data: dict, or_models: list[dict]) -> int:
    """OpenRouter 카탈로그를 사용해 누락된 openrouter_id 및 max_context_tokens 자동 보강."""
    if not or_models:
        return 0
    norm = lambda s: re.sub(r"[^a-z0-9]+", "", s.lower())
    by_id = {m["id"]: m for m in or_models}
    by_norm: dict[str, dict] = {}
    for m in or_models:
        slug = m["id"].split("/", 1)[-1]
        by_norm.setdefault(norm(slug), m)
        display_name = (m.get("name") or "").split(":", 1)[-1]
        if display_name:
            by_norm.setdefault(norm(display_name), m)

    enriched = 0
    for m in data.get("models", []):
        cand = by_id.get(m.get("openrouter_id", "")) or by_norm.get(norm(m["name"])) or by_norm.get(norm(m["id"]))
        if not cand:
            continue
        updated = False
        if not m.get("openrouter_id"):
            m["openrouter_id"] = cand["id"]
            updated = True
        ctx = cand.get("context_length")
        if isinstance(ctx, int) and ctx > 0 and m.get("max_context_tokens") != ctx:
            m["max_context_tokens"] = ctx
            updated = True
        desc = (cand.get("description") or "").strip()
        if desc:
            # 마크다운 링크 [label](url)을 평문 label로 정제
            clean = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", desc.split("\n")[0]).strip()
            clean = re.sub(r"\s+", " ", clean)
            if len(clean) > 260:
                clean = clean[:260]
            if clean.endswith("...") or len(clean) == 260:
                body = clean[:-3].rstrip() if clean.endswith("...") else clean
                dot_idx = body.rfind(". ")
                if dot_idx >= 40:
                    clean = body[: dot_idx + 1]
                else:
                    # 단일 문장이 중간 절단된 경우 마지막 절 경계에서 완결
                    for sep in (": ", ", ", " for ", " at "):
                        idx = body.rfind(sep)
                        if idx >= 40:
                            body = body[:idx]
                            break
                    clean = body.rstrip(".,;:") + "."
            if m.get("description") != clean:
                m["description"] = clean
                updated = True
        arch = cand.get("architecture") or {}
        in_mods = arch.get("input_modalities")
        if isinstance(in_mods, list) and in_mods and m.get("input_modalities") != in_mods:
            m["input_modalities"] = in_mods
            updated = True
        cutoff = cand.get("knowledge_cutoff")
        if isinstance(cutoff, str) and cutoff and m.get("knowledge_cutoff") != cutoff:
            m["knowledge_cutoff"] = cutoff
            updated = True
        if updated:
            enriched += 1
    return enriched


def main():
    before_sha = os.environ.get("BEFORE_SHA", "unknown")
    existing = load_existing()
    or_models = fetch_openrouter_models()
    counts = {}
    anthropic = scrape_anthropic(); counts["anthropic"] = len(anthropic)
    openai    = scrape_openai();    counts["openai"]    = len(openai)
    google    = scrape_google();    counts["google"]    = len(google)
    xai       = scrape_xai(or_models); counts["xai"]    = len(xai)
    scraped   = anthropic + openai + google + xai

    if not scraped:
        print("[ERROR] 모든 스크래퍼 실패 — prices.json 유지", file=sys.stderr)
        write_history(before_sha, counts, [], existing, success=False)
        sys.exit(1)

    anomalies = validate_scraped(scraped, counts, existing)
    if anomalies and "--allow-anomalies" not in sys.argv:
        print("[ERROR] 스크래핑 이상치 감지 — prices.json 덮어쓰기 중단:", file=sys.stderr)
        for err in anomalies:
            print(f"  - {err}", file=sys.stderr)
        write_history(before_sha, counts, [], existing, success=False)
        sys.exit(1)

    merged, changes = merge(existing, scraped)
    enriched_count = enrich_with_openrouter(merged, or_models)
    if enriched_count:
        print(f"[OpenRouter] {enriched_count}개 모델 메타데이터(openrouter_id / max_context_tokens) 보강")

    lifecycle_map: dict[str, dict] = {}
    lifecycle_map.update(fetch_google_lifecycle())
    lifecycle_map.update(fetch_openai_lifecycle())
    lifecycle_map.update(fetch_anthropic_lifecycle())
    lifecycle_changes = apply_lifecycle_updates(merged, lifecycle_map)
    if lifecycle_changes:
        changes.extend(lifecycle_changes)
        print(f"[Lifecycle] {len(lifecycle_changes)}건 갱신")

    review_warnings = find_missing_from_pricing(merged, scraped)
    if review_warnings:
        print("[REVIEW] 공식 가격표 미노출 활성 모델:\n" + "\n".join(review_warnings))

    summary_parts: list[str] = []
    if changes:
        summary_parts.append("\n".join(changes))
    elif enriched_count:
        summary_parts.append(f"메타데이터 보강 {enriched_count}건")
    if review_warnings:
        summary_parts.append("### 수동 검토 필요 (공식 가격표 미노출)\n" + "\n".join(review_warnings))

    if changes or enriched_count:
        save(merged)
        if changes:
            print(f"[변경] {len(changes)}건:\n" + "\n".join(changes))
            write_history(before_sha, counts, changes, merged, success=True)
    else:
        print("[변경 없음] prices.json 및 HISTORY.md 유지")
        if "--always-history" in sys.argv:
            write_history(before_sha, counts, changes, merged, success=True)

    if summary_parts and (os.environ.get("GITHUB_ACTIONS") == "true" or "--write-summary" in sys.argv):
        summary_path = ROOT / "price_changes.txt"
        summary_path.write_text("\n\n".join(summary_parts), encoding="utf-8")


if __name__ == "__main__":
    main()
