# LLMHub Engineering Backlog

Small fixes that touch 1 or 2 files go straight to commit and PR. Only multi-module changes spanning 3 or more components use the Epic, Story, and Task breakdown below.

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

---

## Epic E5: Per-Model ZDR, Supported Region Endpoints, and Region Map

**Scope**: Show verified Zero Data Retention (ZDR) status and supported regional endpoints on every model card, and plot supported regions on a zero-CDN world map.

### Story S5.1: Schema and verified data for per-model ZDR and supported regions
- **Problem**: Model cards currently show only provider-level region links (`PROVIDER_META[provider].regionDocsUrl`) and no ZDR policy status. Enterprise teams need per-model ZDR eligibility, policy caveats (contract tier, caching, or batch exclusions), and exact supported regions.
- **Tasks**:
  - [ ] **T5.1.1**: Extend `DirectModelSchema` in `src/schemas/pricing.ts` and `scripts/validate_data.py` with optional `zdr` (`status`: `supported`, `enterprise_only`, `unsupported`, `unknown`; `policy_url`; `note`) and `regions` (array of verified region codes plus `global_endpoint` boolean).
    - `verify`: `python3 scripts/validate_data.py && npm run build` exit `0`.
  - [ ] **T5.1.2**: Add a static region metadata registry (`src/lib/regions.ts`) mapping canonical region codes (for example, `us-central1`, `asia-northeast3`, `europe-west4`, `us-east-1`, `global`) to display names, geo coordinates (`lat`, `lon`), and provider labels.
    - `verify`: `npm test` verifies every region code referenced in `prices.json` resolves in `src/lib/regions.ts`.
  - [ ] **T5.1.3**: Add a Python enrichment script (`scripts/scrape_regions.py`) or parser module that extracts verified per-model supported regions and official ZDR policy links from provider docs without guessing unconfirmed values.
    - `verify`: `pytest scripts/test_regions.py -v` passes offline HTML fixture tests and confirms unknown entries stay `unknown` rather than being guessed.

### Story S5.2: Zero-CDN SVG world map and ZDR display on Model Cards
- **Problem**: Long lists of cloud region codes are hard to scan for data residency decisions. External map libraries (Leaflet, Mapbox) would break the zero-CDN constraint.
- **Tasks**:
  - [ ] **T5.2.1**: Build a lightweight inline SVG world map component (`src/components/charts/RegionMap.tsx` or `.astro`) with Tactical Earth Triad theme tokens, plotted region markers from `src/lib/regions.ts`, hover/focus tooltips, and a screen-reader-accessible region list fallback (`role="group"`).
    - `verify`: `npm run build` exits `0` and `grep -rn 'cdn\|unpkg\|leaflet\|mapbox' dist/` returns 0 matches.
  - [ ] **T5.2.2**: Render the ZDR status badge (with caveat note and official policy link) and the supported-region map inside `src/pages/models/[id].astro` while keeping zero client islands or minimal hydration footprint.
    - `verify`: `npm run build` builds all model cards with 0 errors and passes WCAG AA contrast and keyboard focus checks.

---

## Epic E6: Multi-CSP Endpoint Discovery (ZDR, Endpoints, and Official CSP Docs)

**Scope**: Discover additional CSP endpoints (AWS Bedrock, GCP Vertex AI / Model Garden, Azure AI Foundry) for each direct-API model, and publish verified CSP ZDR status, regional endpoints, and per-model official CSP documentation links.

### Story S6.1: Discover and verify additional CSP endpoints per model
- **Problem**: Many frontier direct-API models (such as Claude 4.6-5.6 on AWS Bedrock and GCP Vertex AI, GPT models on Azure AI Foundry, and Grok 4.x on AWS, GCP, and Azure) are also served through cloud providers. Today, model cards only cross-reference models already listed in `open-models.json`.
- **Tasks**:
  - [ ] **T6.1.1**: Define a `csp_deployments` schema in `src/schemas/pricing.ts` and `scripts/validate_data.py` storing per-CSP entries (`provider`: `aws`, `gcp`, `azure`; `model_id`; `endpoint_url`; `regions`; `zdr`; `docs_url`).
    - `verify`: `python3 scripts/validate_data.py && npm run build` exit `0`.
  - [ ] **T6.1.2**: Add a discovery script (`scripts/discover_csp_endpoints.py`) that cross-checks active direct models against LiteLLM CSP keys and official AWS Bedrock, GCP Vertex AI, and Azure AI Foundry model tables to find additional CSP deployments and official CSP model doc URLs.
    - `verify`: `pytest scripts/test_csp_discovery.py -v` passes offline fixture tests, and live verification confirms HTTP 200 on every emitted `docs_url`.

### Story S6.2: Render multi-CSP ZDR, endpoints, and official docs on Model Cards
- **Problem**: Users deploying in enterprise cloud environments need to compare Direct API vs AWS Bedrock, GCP Vertex AI, and Azure AI Foundry endpoints, ZDR terms, supported regions, and official CSP docs on one page.
- **Tasks**:
  - [ ] **T6.2.1**: Add a multi-CSP deployment section in `src/pages/models/[id].astro` showing each verified CSP's copyable model ID, endpoint URL, ZDR status badge, official CSP model docs link, and supported regions.
    - `verify`: `npm run build` exits `0` and built model cards for multi-CSP models (for example, `claude-sonnet-4-6`, `grok-4-7`) render verified CSP blocks with unique copy button `aria-label`s.
  - [ ] **T6.2.2**: Plot CSP regions alongside Direct API regions on the E5 region map with provider color coding and a provider filter toggle when multiple CSPs exist.
    - `verify`: `npm run build && npm test` exit `0` with zero broken links in `dist/`.

---

## Completed Epics

- **E1 (`b249277`)**: Astro 7 rebuild, `haje.dev` theme, static model cards, `llm.haje.dev` deployment.
- **E2 (`2b1a4f0`)**: Automated LiteLLM CSP pricing refresh for `open-models.json`.
- **E3 (`2e2ebb8`, `36dafe6`, `f101200`)**: Per-model official docs URLs, 3-provider lifecycle scrapers, and weekly PR automation.
