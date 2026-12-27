# LLMHub Engineering Backlog

- **Completed Epics**: E1-E3, E5-E8 (see bottom summary).

---

## Epic E4: Link Verification and Cost Modeling Candidates

**Scope**: Automated HTTP verification for generated model documentation links, optional Anthropic Cache Write tiers, and unmapped open-model discovery.

### Story S4.1: Verify per-model documentation URLs in weekly runs
- **Problem**: `resolveModelDocsUrl()` exists only in TypeScript (`src/lib/endpoints.ts`), and 0 models in `prices.json` set `docs_url`. If a provider changes a URL pattern or omits a model page (like `gemini-titanium`), a newly scraped model can publish with a 404 link.
- **Tasks**:
  - [ ] **T4.1.1**: Add `scripts/export_doc_urls.ts` to export a `{ model_id: docs_url }` JSON manifest from `src/lib/endpoints.ts` to a temp file (for example, `doc_urls.json`) so Python does not duplicate URL rules.
    - `verify`: `node --experimental-strip-types scripts/export_doc_urls.ts --out doc_urls.json` writes valid JSON covering all active models in `prices.json`.
  - [ ] **T4.1.2**: Add `verify_model_docs_urls(url_map)` in `scripts/lifecycle.py` to check HTTP 200 and non-empty `<h1>` (soft-404 check), accept `--doc-urls <path>` in `scripts/scrape_prices.py`, and append failures to the `[REVIEW]` section of `price_changes.txt`.
    - `verify`: `pytest scripts/test_lifecycle.py scripts/test_scraper.py -v` passes mock 200, 404, and soft-404 cases and confirms `--write-summary` writes `[REVIEW]` lines without aborting.
  - [ ] **T4.1.3**: Update `.github/workflows/update-prices.yml` to run `actions/setup-node@v4` before `scrape_prices.py`, generate `doc_urls.json`, pass `--doc-urls doc_urls.json` to `scrape_prices.py`, and remove `doc_urls.json` in the `if: always()` cleanup step.
    - `verify`: `python3 -c 'import yaml; yaml.safe_load(open(".github/workflows/update-prices.yml"))'` exits `0`.

### Story S4.2: Optional Cache Write pricing (5-minute and 1-hour tiers)
- **Problem**: The calculator models Cache Read discounts only. It omits Anthropic 5-minute (1.25x) and 1-hour (2.0x) Cache Write surcharges. (Google Explicit Context Caching hourly storage fees require a separate TTL duration input and stay out of scope for this story.)
- **Tasks**:
  - [ ] **T4.2.1**: Add optional `cache_write_5m_price_per_mtok` and `cache_write_1h_price_per_mtok` to `DirectModelSchema` in `src/schemas/pricing.ts`, `scripts/validate_data.py`, and both `scrape_anthropic()` and `merge()` in `scripts/scrape_prices.py`.
    - `verify`: `python3 scripts/validate_data.py && pytest scripts/test_scraper.py -v` exit `0`.
  - [ ] **T4.2.2**: Add Cache Write tier calculation support in `src/lib/calc.ts` and unit tests in `tests/calc.test.ts`.
    - `verify`: `npm test` exits `0`.
  - [ ] **T4.2.3**: Add a collapsible Cache Write tier control in `src/components/islands/CalculatorIsland.tsx` and persist it in `src/lib/url-state.ts`.
    - `verify`: `npm run build` exits `0` with 0 errors and 0 warnings.

### Story S4.3: Detect unmapped multi-CSP open models
- **Problem**: `scripts/update_open_models.py` uses an explicit `CSP_MODEL_SPECS` key registry to avoid bad matches. New open-model families (for example, future Llama or Qwen releases) require manual registry entries before they appear.
- **Tasks**:
  - [ ] **T4.3.1**: Add a read-only candidate detector in `scripts/update_open_models.py` that filters LiteLLM entries where `mode == "chat"` and `litellm_provider` matches at least 2 CSP groups (`bedrock`/`bedrock_converse`/`bedrock_mantle`, `vertex_ai*`, `azure_ai`) with valid input/output costs, excludes mapped LiteLLM keys in `CSP_MODEL_SPECS`, and prints candidates as `[WARN]` lines in `open_model_changes.txt`.
    - `verify`: `pytest scripts/test_open_models.py -v` passes candidate detection and false-positive filter tests.
  - [ ] **T4.3.2**: Update `.github/workflows/update-prices.yml` PR body notes so reviewers check `[WARN]` lines in `open_model_changes.txt` alongside `[REVIEW]` lines in `price_changes.txt`.
    - `verify`: `python3 -c 'import yaml; yaml.safe_load(open(".github/workflows/update-prices.yml"))'` exits `0`.

## Completed Epics

- **E1 (`b249277`)**: Astro 7 rebuild, `haje.dev` theme, static model cards, `llm.haje.dev` deployment.
- **E2 (`2b1a4f0`)**: Automated LiteLLM CSP pricing refresh for `open-models.json`.
- **E3 (`2e2ebb8`, `36dafe6`, `f101200`)**: Per-model official docs URLs, 3-provider lifecycle scrapers, and weekly PR automation.
- **E5 (`4a38203`)**: Per-model ZDR policy status and official links, verified supported regions (`src/lib/regions.ts`, `scripts/enrich_deployments.py`), and zero-CDN inline SVG world map (`src/components/charts/RegionMap.astro`).
- **E6 (`4a38203`)**: Multi-CSP deployment discovery (AWS Bedrock, GCP Vertex AI, Azure AI Foundry) with CSP model IDs, endpoints, ZDR policies, regions, and official CSP model docs on `/models/[id]/`.
- **E7 (local, verified)**: Build-time Natural Earth 110m world map (`src/lib/world-map.ts`), decluttered 3-zone Model Card layout with unified Deployment Channel tabs, and top-level `/regions/` Global Region Explorer (`src/pages/regions.astro`, `src/components/islands/RegionExplorerIsland.tsx`).
- **E8 (local, verified)**: Enriched `open-models.json` metadata (license, architecture, modalities, per-CSP model IDs, endpoints, regions, and ZDR), unified static `/models/[id]/` cards for all 74 active models (44 Direct API and 30 pure Open/CSP-only models, 79 static pages total), clickable links from `/open-models/` and `/`, cross-catalog similar-priced models, and `All | Direct | Open` filtering on `/regions/`.
