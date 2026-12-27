# LLMHub

LLMHub is a static website for comparing LLM API pricing, Zero Data Retention (ZDR) policies, multi-cloud endpoints, and supported regions.

**Live site:** https://llm.haje.dev

---

## Features

### 1. Cost Calculator (`/`)
- Simulates API cost from input tokens, output tokens, request volume (Per Request or Raw Total), Prompt Cache hit rate (0-90%), and Batch API (-50%) discounts.
- Includes workload presets (Chat QA, RAG, Code Agent, Long Doc), up to 4 pinned models, Markdown table export (`Copy MD`), and URL state sharing (`Share URL`).
- Detects long-context tiers automatically in Per Request mode (for example, Gemini >200K and GPT >272K) with manual Short/Auto/Long override.
- Renders a Zero-CDN stacked bar chart (`SvgBarChart`) with Linear and Log scales and a `vs Cheapest` multiplier column.

### 2. API Pricing (`/pricing/`)
- Lists all 44 active direct-API models from Anthropic, OpenAI, Google, and xAI with Input, Output, Cache Read, and Blended (3:1) rates in `$/MTok`.
- Plots an interactive Input vs Output scatter chart (`SvgScatterPlot`) with Log and Linear scales and a `4x` reference line.
- Shows shutdown dates, highlights models ending within 30 days, and hides deprecated or expired models.

### 3. Open Models (`/open-models/`)
- Compares serverless on-demand pricing across AWS Bedrock, GCP Model Garden, and Azure AI Foundry for 34 active open models (35 catalog entries across Meta, Mistral, DeepSeek, Qwen, Gemma, and Grok).
- Links every model row directly to its unified `/models/[id]/` card for license, architecture, endpoints, ZDR policies, and region details.
- Highlights the lowest-cost CSP by Blended (3:1), Input, or Output rate and shows percentage savings.
- Displays the open-model dataset timestamp separately and warns when data is older than 30 days.

### 4. Region Map (`/regions/`)
- Maps supported cloud regions and ZDR availability across all 74 active Direct and Open models on one world map.
- Renders single regions as city pins, multi-regions (`us`, `eu`, `apac`) as merged country or continent polygons, and `global` as a full-world landmass highlight.
- Filters by search query, catalog type (`All`, `Direct`, `Open`), cloud provider (`AWS`, `GCP`, `Azure`), and ZDR status (`All`, `ZDR`), and shows matching models in the right sidebar.

### 5. Model Cards (`/models/[id]/`)
- Builds 74 static detail pages covering all 44 active direct-API models and 30 pure open/CSP-only models.
- Shows model summary, context window, modalities, license and architecture (for open models) or knowledge cutoff and Short/Long pricing (for direct models), copyable model IDs, endpoints, and tailored Python SDK / `curl` quickstart snippets.
- Separates Direct API and multi-cloud deployments (AWS Bedrock, GCP Model Garden, Azure AI Foundry) into tabs with ZDR policy links, official docs, a per-model region map, and cross-catalog similar-priced alternatives.

---

## Architecture

LLMHub builds all HTML, CSS, SVG maps, and model pages at build time. The site runs on GitHub Pages with no backend server and no third-party CDN assets.

```mermaid
flowchart LR
  S["Official Pricing, Lifecycle, Locations, LiteLLM"] --> P["Python Data Pipeline (scripts/)"]
  P --> D["JSON Data Layer (prices.json, open-models.json)"]
  D --> Z["Zod Schema Validation + Astro 7 Build"]
  M["world-atlas 110m TopoJSON"] --> Z
  Z --> B["Static dist/ (79 HTML pages + Preact Islands)"]
  B --> G["GitHub Pages (llm.haje.dev)"]
```

### Runtime and Styling Stack
- **Framework:** Astro 7 (default static output), Preact Islands (`client:load`), TypeScript, and Zod.
- **Styling:** Tailwind CSS v4 with the `haje.dev` Tactical Earth Triad Light/Dark theme.
- **Zero-CDN Assets:** Bundles `Google Sans Code` locally during the Astro build. Charts (`SvgBarChart`, `SvgScatterPlot`) use plain HTML and inline SVG with zero external chart libraries.
- **Build-Time World Map:** Generates the landmass SVG path and merged `us`, `eu`, and `apac` polygons from `world-atlas` and `topojson-client` (`devDependencies` only) in `src/lib/world-map.ts`. No map tiles or GeoJSON files ship to the browser.

### Repository Layout

| Path | Role |
| :--- | :--- |
| `prices.json` | Canonical catalog of direct-API models, pricing, lifecycle dates, ZDR policies, regions, and CSP deployments |
| `open-models.json` | Serverless open-model pricing matrix across AWS Bedrock, GCP Model Garden, and Azure AI Foundry |
| `HISTORY.md` | Append-only log of automated price and lifecycle changes |
| `scripts/` | Python scrapers, lifecycle sync, deployment enrichment, open-model updater, schema validator, and pytest suites |
| `src/schemas/pricing.ts` | Build-time Zod schemas validating `prices.json` and `open-models.json` |
| `src/lib/` | Pure TypeScript modules for catalog loading and Zod validation (`data.ts`), cost math (`calc.ts`), URL state (`url-state.ts`), endpoints and docs (`endpoints.ts`), region coordinates (`regions.ts`), and SVG map generation (`world-map.ts`) |
| `src/components/islands/` | Preact interactive islands for Calculator, API Pricing, Open Models, and Region Explorer |
| `src/components/charts/` | Zero-CDN bar chart, scatter plot, and model-card region map |
| `src/pages/` | Static Astro routes (`/`, `/pricing/`, `/open-models/`, `/regions/`, `/models/[id]/`, `/404.html`) |
| `.github/workflows/` | PR and push validation (`ci.yml`), automated weekly data refresh (`update-prices.yml`), and GitHub Pages deploy (`deploy.yml`) |

---

## Data Collection and Management

Data updates follow a deterministic five-stage Python pipeline. Each script writes only the fields it owns and keeps existing verified data if an upstream source fails.

### Pipeline Stages

| Order | Script | Responsibility |
| :--- | :--- | :--- |
| 1 | `scripts/scrape_prices.py` | Scrapes official HTML pricing tables for Anthropic, OpenAI, and Google, fetches xAI (Grok) pricing from OpenRouter, enriches metadata (`openrouter_id`, context window, descriptions, modalities, knowledge cutoff) from OpenRouter, guards against `>80%` price swings (`--allow-anomalies` to override), merges into `prices.json`, prepends to `HISTORY.md`, and writes `price_changes.txt` |
| 2 | `scripts/lifecycle.py` | Called by `scrape_prices.py`. Tracks official deprecation and shutdown dates from Google `model-versions`, OpenAI `deprecations`, and Anthropic `model-deprecations`. Marks expired models `deprecated: true` and flags unscraped active models with `[REVIEW]` |
| 3 | `scripts/enrich_deployments.py` | Parses Google Cloud `locations` HTML tables for Vertex AI regions, queries LiteLLM for AWS Bedrock, GCP Vertex AI, and Azure AI Foundry deployments, maps AWS `au.*` profiles to `ap-southeast-2`, and attaches verified ZDR policies and CSP docs URLs |
| 4 | `scripts/update_open_models.py` | Updates `open-models.json` from LiteLLM using an explicit per-model key registry, attaches curated license, architecture, modality, and docs metadata, enriches per-CSP model IDs, endpoints, regions, and ZDR policies, holds anomalous price swings above `5.0x` (`--force` to override), and preserves existing `sources` and notes |
| 5 | `scripts/validate_data.py` | Enforces required keys, numeric bounds, and pricing invariants (`output >= input`, `cache_read <= input`, valid `long_context`, valid `zdr` and `csp_deployments`) before build |

### Data Integrity Rules
- **Anomaly Guards:** `scrape_prices.py` aborts on empty provider results, `output < input`, or `>80%` price swings unless `--allow-anomalies` is set. `update_open_models.py` holds price swings above `5.0x` and keeps the previous price unless `--force` is set.
- **Fail-Safe Degradation:** Network errors in `lifecycle.py` or `enrich_deployments.py` log a warning and keep previously verified regions, shutdown dates, and CSP deployments intact.
- **No Silent Deprecation Drops:** Active models missing from scraped vendor tables are not auto-deleted. They appear under `[REVIEW]` in the PR body for manual review.
- **Region Registry Guard:** `tests/calc.test.ts` checks that every region code in `prices.json` and `open-models.json` resolves in `src/lib/regions.ts` (`REGION_CATALOG`). If a cloud provider adds a new unmapped region code, CI fails fast so coordinates can be added before release.
- **Dual Validation:** Data passes both `scripts/validate_data.py` (Python) and `src/schemas/pricing.ts` (TypeScript Zod during `npm run build`).

### Upstream Sources

| Provider / Source | URL |
| :--- | :--- |
| Anthropic Pricing | https://platform.claude.com/docs/en/about-claude/pricing |
| OpenAI Pricing | https://developers.openai.com/api/docs/pricing |
| Google Vertex AI Pricing | https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing |
| Google Vertex AI Locations | https://docs.cloud.google.com/gemini/platform/resources/locations |
| xAI Models and Pricing | https://docs.grok.com/developers/models |
| AWS Bedrock Pricing | https://aws.amazon.com/bedrock/pricing/ |
| Azure AI Foundry Pricing | https://azure.microsoft.com/en-us/pricing/details/microsoft-foundry/ |
| LiteLLM Model Catalog | https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json |
| OpenRouter Models API | https://openrouter.ai/api/v1/models |

---

## Automated Workflows

Three GitHub Actions workflows manage CI validation, data updates, and site publishing.

### 1. Continuous Integration (`.github/workflows/ci.yml`)
- **Trigger:** Runs on every `push` and `pull_request` to `main`.
- **Execution Steps:**
  1. Installs pinned Python 3.12 dependencies (`requests==2.32.3`, `beautifulsoup4==4.13.4`, `pytest==8.3.5`), runs all 4 pytest suites, and runs `scripts/validate_data.py`.
  2. Installs Node 22 dependencies (`npm ci`) and runs `npm test` and `npm run build`.

### 2. Weekly Data Refresh (`.github/workflows/update-prices.yml`)
- **Schedule:** Runs every Monday at `01:00 UTC` (`10:00 KST`) and supports manual runs via `workflow_dispatch`.
- **Execution Steps:**
  1. Installs pinned Python packages (`requests`, `beautifulsoup4`, `pytest`) and runs all 4 pytest suites.
  2. Runs `scrape_prices.py --write-summary`, `enrich_deployments.py`, `update_open_models.py --write-summary`, and `validate_data.py`.
  3. Installs Node dependencies (`npm ci`) and runs `npm test` and `npm run build`.
  4. Checks `git diff` across `prices.json`, `open-models.json`, and `HISTORY.md`. Exits cleanly if nothing changed.
  5. Pushes changes to branch `chore/prices-YYYY-MM-DD` and opens or updates a Pull Request against `main` with full change summaries and `[REVIEW]` items.
- **Review Gate:** The workflow never pushes directly to `main`. A maintainer reviews and merges the PR to publish updates.

### 3. Site Deployment (`.github/workflows/deploy.yml`)
- **Trigger:** Runs on push to `main` (ignoring `docs/**`) or manual `workflow_dispatch`.
- **Execution Steps:**
  1. Re-runs all Python pytest suites and `scripts/validate_data.py`.
  2. Runs `npm ci`, `npm test`, and `npm run build` (`astro check && astro build`).
  3. Uploads `dist/` as a Pages artifact and deploys to GitHub Pages (`https://llm.haje.dev`).

---

## Local Development and Verification

Requires Node.js `>=22.23.4` and Python `3.12+`.

```bash
# Install Node dependencies and start dev server
npm ci
npm run dev

# Run TypeScript unit tests
npm test

# Type-check and build static site into dist/
npm run build

# Install pinned Python dependencies
python3 -m pip install requests==2.32.3 beautifulsoup4==4.13.4 pytest==8.3.5

# Run all Python unit tests and schema validation
pytest scripts/test_scraper.py scripts/test_open_models.py scripts/test_lifecycle.py scripts/test_deployments.py -v
python3 scripts/validate_data.py

# Run the full data refresh pipeline locally
python3 scripts/scrape_prices.py --write-summary
python3 scripts/enrich_deployments.py
python3 scripts/update_open_models.py --write-summary
python3 scripts/validate_data.py
```

---

## Documentation

- [System Specification (docs/SPEC.md)](docs/SPEC.md): Route contracts, runtime boundaries, schema invariants, pricing math, and verification gates.
- [Engineering Backlog (docs/BACKLOG.md)](docs/BACKLOG.md): Epic-Story-Task backlog for multi-module work.

---

## License

[Apache License 2.0](LICENSE)
