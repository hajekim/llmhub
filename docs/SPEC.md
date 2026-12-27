# LLMHub System Specification

- **URL**: `https://llm.haje.dev`
- **Stack**: Astro 7 (static output), Preact islands (`client:load`), Tailwind CSS v4, Zod, TypeScript (`strict`), Python 3.12+
- **Theme**: `haje.dev` Tactical Earth Triad (light and dark tokens, WCAG AA text contrast, zero external CDN assets, self-hosted `Google Sans Code`)
- **Catalog Size**: `prices.json` has 64 models (44 active: 17 Anthropic, 14 Google, 7 OpenAI, 6 xAI). `open-models.json` has 35 models (34 active: 30 pure open/CSP-only models plus 4 Grok models shared with `prices.json`). The build generates 74 unified `/models/[id]/` detail pages (79 static HTML pages total).
- **Synced Commit**: `f101200` (2026-12-27)

---

## 1. Completed Releases

1. **Core rebuild (`b249277`)**: Replaced the vanilla JS and Chart.js app with Astro 7, Preact islands, and Tailwind CSS v4. Added static model cards at `/models/[id]/`, removed legacy v1 files, and added `public/CNAME` and `.github/workflows/deploy.yml` for `llm.haje.dev`. (GitHub Pages also added root `CNAME` in `6f364d7`.)
2. **Open-model CSP automation (`2b1a4f0`)**: Added `scripts/update_open_models.py` to refresh AWS Bedrock, GCP Model Garden, and Azure AI Foundry prices from LiteLLM's catalog JSON. Added a 5x price-jump guard and stricter schema checks.
3. **Weekly lifecycle automation (`2e2ebb8`, `36dafe6`, `f101200`)**: Added per-model official documentation URLs across all four direct providers. Added `scripts/lifecycle.py` to parse official deprecation tables from Google, OpenAI, and Anthropic, and moved the scheduled workflow to a weekly Monday run.

---

## 2. Routes and Runtime Boundaries

| Route | Source Files | Scope and Behavior |
| :--- | :--- | :--- |
| `/` | `src/pages/index.astro`, `src/components/islands/CalculatorIsland.tsx`, `src/components/charts/SvgBarChart.tsx` | Workload presets, Per Req and Raw Total modes, Prompt Cache (0-90%), Batch API (-50%), Short/Auto/Long Context, `>Ctx` overflow badge, up to 4 pinned rows, family filter auto-enabling CSPs, 30-day CSP staleness banner, URL state sync, Markdown export, HTML bar chart (stacked Input/Output in Linear mode, single Total Cost bar in Log mode) |
| `/pricing/` | `src/pages/pricing.astro`, `src/components/islands/PricingIsland.tsx`, `src/components/charts/SvgScatterPlot.tsx` | Active direct-API price table (Input, Output, Cache Read, Blended 3:1), global Long Context toggle, 30-day imminent shutdown alert banner, keyboard-accessible SVG scatter plot |
| `/open-models/` | `src/pages/open-models.astro`, `src/components/islands/OpenModelsIsland.tsx` | AWS Bedrock, GCP Model Garden, and Azure AI Foundry comparison matrix, clickable `/models/[id]/` links on every model row, lowest-cost highlight and savings (`-XX%`) by Blended/Input/Output, 30-day staleness banner |
| `/regions/` | `src/pages/regions.astro`, `src/components/islands/RegionExplorerIsland.tsx`, `src/lib/world-map.ts` | Global Natural Earth 110m SVG world map plotting all 74 active Direct and Open models across verified cloud regions, model search, catalog (`All`, `Direct`, `Open`), cloud (`AWS`, `GCP`, `Azure`), and ZDR (`All`, `ZDR`) filters, clickable/focusable polygons and pins, and unified right sidebar with `/models/[id]/` links |
| `/models/[id]/` | `src/pages/models/[id].astro`, `src/components/charts/RegionMap.astro`, `src/lib/world-map.ts` (zero Preact islands, inline `<script is:inline>` for copy, `tablist`, and map interactions) | 3-zone static detail pages for all 74 active models (44 Direct API plus 30 pure Open/CSP-only models): Header with provider/family, ZDR or license/architecture badges, 4 KPI cards, unified Deployment Channel tabs (Direct API or available AWS Bedrock, GCP Model Garden, Azure AI Foundry with Model ID, Endpoint, per-CSP rate, ZDR, and docs) paired with provider/CSP-tailored Quickstart, compact Natural Earth Region Map with `/regions/` link, and 4 cross-catalog similar-priced alternatives |
| `/404.html` | `src/pages/404.astro` | Static 404 recovery page with links to `/` and `/pricing/` |

---

## 3. Data Schemas and Enforcement Split

Validation is split across Zod (`src/schemas/pricing.ts`), CI (`scripts/validate_data.py`), and scraper sanitization (`scripts/scrape_prices.py`).

### 3.1 `prices.json`

| Rule | Enforced By |
| :--- | :--- |
| Unique `id` across all models | Zod and `validate_data.py` |
| `provider` in `anthropic`, `openai`, `google`, `xai` | Zod and `validate_data.py` |
| `input_price_per_mtok >= 0`, `output_price_per_mtok >= input_price_per_mtok` | Zod and `validate_data.py` |
| Optional `cache_read_price_per_mtok`: `0 <= cache_read <= input` | Zod and `validate_data.py` |
| Optional `long_context`: `output >= input`, `0 <= cache_read <= input` | Zod and `validate_data.py` |
| `long_context.threshold_tokens > 0` integer, `long_context.input_price_per_mtok >= 0`, `long_context.output_price_per_mtok >= 0`, `max_context_tokens > 0` integer, `docs_url` valid URL, non-empty `last_updated` | Zod only (`validate_data.py` checks truthiness on `threshold_tokens` only) |
| Short and Long prices must not be identical | `validate_data.py` only |
| `shutdown_date` matches `YYYY-MM-DD` | Zod and `validate_data.py` |
| `shutdown_date < today_utc` requires `deprecated: true` | `validate_data.py` only |
| `description` must not end with `...` | `validate_data.py` only |
| First-line `description` keeps link label text (`[label](url)` → `label`), collapses whitespace, caps at 260 chars, and trims at `. ` or a clause boundary when `>= 40` chars | `scrape_prices.py` sanitization only |

- **Runtime retirement filter**: `isModelRetired()` in `src/lib/calc.ts` hides every model with `deprecated: true` or `shutdown_date < today_utc` from all routes and static model cards.
- **Client payload projection**: `loadCatalog()` in `src/lib/data.ts` strips `description`, `input_modalities`, `knowledge_cutoff`, `docs_url`, `zdr`, `regions`, `global_endpoint`, and `csp_deployments` into `SlimDirectModel` before passing props to Preact islands.

### 3.2 `open-models.json`
- **Top-level fields**: `last_updated` (required) and `models`, plus optional `sources` and `notes` (present in the file, marked `.optional()` in Zod).
- **Model metadata fields**: Each active model carries validated `license`, `architecture`, `modalities`, `max_context_tokens`, `description`, and `docs_url` fields alongside `aws`, `gcp`, and `azure` entries.
- **Per-CSP fields**: Each non-null CSP entry (`aws`, `gcp`, `azure`) carries `input`, `output`, optional `note`, plus optional validated deployment fields (`model_id`, `endpoint_url`, `docs_url`, `global_endpoint`, `regions`, and `zdr`).
- **Catalog split**: `loadCatalog()` in `src/lib/data.ts` exposes `activeOpenModels` (34) and `pureOpenModels` (30, excluding the 4 Grok IDs already present in `activeDirectModels`). `normalizeOpenModelsForCalc()` sets `detailSlug: m.id` so the Calculator links every open model to `/models/[id]/`.
- **Zod and `validate_data.py`**: Unique `id`, `family` in `meta`, `mistral`, `deepseek`, `qwen`, `gemma`, `grok`, and `input >= 0`, `output >= input` on every non-null CSP entry.
- **`validate_data.py` only**: Each model must have at least one non-null CSP entry. Any model whose lowercase `name` is `deprecated: true` in `prices.json` must also be `deprecated: true` in `open-models.json`.

---

## 4. Provider Mapping and Cost Logic

### 4.1 API Model IDs (`src/lib/endpoints.ts:deriveApiModelId`)
- **Anthropic**: Uses hyphenated `model.id` (for example, `claude-sonnet-4-6`). OpenRouter dot slugs (`anthropic/claude-sonnet-4.6`) stay separate in `openrouter_id`.
- **OpenAI, Google, xAI**: Uses the slug after `/` in `openrouter_id` when present, otherwise falls back to `model.id`.

### 4.2 Per-Model Official Docs URLs (`src/lib/endpoints.ts:resolveModelDocsUrl`)
- Explicit `model.docs_url` in `prices.json` overrides all rules (currently 0 of 64 models set it).
- **Google**: `https://docs.cloud.google.com/gemini/platform/models/gemini/{slug}` after stripping `gemini-` and trailing `-preview`. Falls back to `https://docs.cloud.google.com/gemini/platform/models/google-models` for `gemini-3-pro-preview`, `gemini-titanium`, or any ID not starting with `gemini-`.
- **OpenAI**: `https://developers.openai.com/api/docs/models/{apiModelId}`.
- **xAI**: `https://docs.grok.com/developers/models/{slug}` with the first minor hyphen converted to a dot (`grok-4-7` → `grok-4.7`).
- **Anthropic**: `https://platform.claude.com/docs/en/models/{slug}/overview` after stripping `claude-` (falls back to `https://platform.claude.com/docs/en/models/overview` if the ID does not start with `claude-`).

### 4.3 Cost and Sorting Rules (`src/lib/calc.ts`)
- **Prompt Cache**: Applies `cacheHitRate` (0-90%) only when `cache_read_price_per_mtok` is defined. Models without cache pricing (`gpt-5-4-pro`, `gpt-5-5-pro`) use the full input rate with no fallback discount.
- **Long Context**: Activates in `auto` mode only when `inputMode === "req"` and `inputTokens > threshold_tokens`. Switching to `inputMode === "raw"` rewrites `contextMode: "auto"` to `"short"` in `url-state.ts` and `CalculatorIsland.tsx`. When `long_context.cache_read_price_per_mtok` is omitted and `input_price_per_mtok > 0`, cache read scales by `long_input / short_input`.
- **Version sorting (`modelVersionKey`)**: Maps `gemini helium` and `gemini titanium` to `[4, 0]`, and maps `Grok 4.20` to `[4, 2, 0]` (`Grok 4.7 > Grok 4.3 > Grok 4.20`). Strips parameter counts (`14B`, `235B`) before parsing the base version, then appends the parameter count as a tie-breaker (`Mistral Small 3.1 > Ministral 14B`, `Qwen3 235B > Qwen3 80B > Qwen3 32B`).

---

## 5. Weekly Automation Pipeline

- **Workflow**: `.github/workflows/update-prices.yml` runs every Monday at 01:00 UTC (10:00 KST, `0 1 * * 1`) and on `workflow_dispatch`.
- **Pipeline stages**:
  1. Run offline Python tests: `pytest scripts/test_scraper.py scripts/test_open_models.py scripts/test_lifecycle.py scripts/test_deployments.py -v`.
  2. Run `python scripts/scrape_prices.py --write-summary` and `python scripts/enrich_deployments.py`:
     - `enrich_deployments.py` parses Google `locations` tables and LiteLLM's CSP catalog to attach verified ZDR policies, supported regions, and AWS/GCP/Azure `csp_deployments` to active models (preserving existing data if an upstream fetch fails).
     - Scrapes official HTML pricing pages for Google, OpenAI, and Anthropic. Pulls xAI (`x-ai/grok-*`) prices from OpenRouter's `/api/v1/models` JSON. Individual HTTP fetch failures return `[]`.
     - Runs `validate_scraped()` before merging. Exits `1` unconditionally if `scraped` is empty. Otherwise aborts with exit `1` and calls `write_history(..., success=False)` (unless `--allow-anomalies` is passed) if any provider returns `0` models, any `input`/`output` price changes by `>80%`, `input`/`output` is missing or `< 0`, `output < input`, or a model name is empty or fails hygiene checks (`>60` chars or control/PUA characters).
     - Runs `enrich_with_openrouter()`: fills `openrouter_id` only when missing, and overwrites `max_context_tokens`, `description`, `input_modalities`, and `knowledge_cutoff` whenever OpenRouter differs.
     - Fetches official lifecycle tables via `scripts/lifecycle.py` for Google (`model-versions`), OpenAI (`deprecations`), and Anthropic (`model-deprecations`). xAI has no lifecycle scraper. Ignores 8 tentative date markers (including `or later`, `Not sooner than`, `To be announced`), parses `%Y-%m-%d`, `%B %d, %Y`, and `%b %d, %Y` dates, and normalizes them to `YYYY-MM-DD`.
     - Lifecycle fetch or parse errors log to `stderr` and return `{}` per provider without aborting the run. `merge()` preserves existing `deprecated: true` flags, and `apply_lifecycle_updates()` flips `deprecated` only from `False` to `True`.
     - Exact normalized IDs take precedence over alias keys. `-20YYYYMMDD` suffix stripping and legacy Claude reordering (`claude-3-7-sonnet` → `claude-sonnet-3-7`) apply only to Anthropic (or `provider is None` with `claude-` prefix) so OpenAI dated snapshots cannot pollute undated model IDs.
     - Never deletes models silently. Flags active models missing from a provider's live scrape under `[REVIEW]` in `price_changes.txt` only when that provider returned at least one model.
  3. Run `python scripts/update_open_models.py --write-summary`:
     - Resolves AWS, GCP, and Azure prices from LiteLLM's catalog using the explicit `CSP_MODEL_SPECS` key registry.
     - Rejects booleans, non-finite numbers, rounded prices `<= 0`, and `output < input`. On `>5x` increases or drops (unless `--force` is passed), it soft-holds the previous CSP price and logs a warning instead of aborting. Uses explicit `spec_notes` when set, otherwise preserves existing per-CSP `note` fields. Keeps `last_updated` unchanged when no prices changed (including note-only runs, unless `--force` is passed).
  4. Run `python scripts/validate_data.py`, `npm ci`, `npm test`, and `npm run build`.
  5. Open or update a PR on `chore/prices-YYYY-MM-DD` (via `git push -f`) only when staged files (`prices.json`, `open-models.json`, `HISTORY.md`) differ from `HEAD`. `[REVIEW]` or `[WARN]` messages alone without JSON or `HISTORY.md` diffs appear in logs and `$GITHUB_STEP_SUMMARY` without opening a PR.

---

## 6. Verification Gates

Every change must exit `0` on all commands below before merge:

```bash
pytest scripts/test_scraper.py scripts/test_open_models.py scripts/test_lifecycle.py scripts/test_deployments.py -v
python3 scripts/validate_data.py
npm test
npm run build
```

- **Build command**: `npm run build` executes `astro check && astro build`.
- **Node runtime**: `>=22.23.4` (`package.json` `engines.node`, aligned with Astro 7).
- **Workflow roles**: `.github/workflows/ci.yml` validates pushes and PRs to `main`. `.github/workflows/deploy.yml` runs the same validation gates and publishes `dist/` to GitHub Pages.
