#!/usr/bin/env python3
"""
LLMHub open model (CSP serverless) pricing and metadata refresh script.
Collects AWS Bedrock / GCP Model Garden / Azure AI Foundry pricing, context windows,
verified model IDs, endpoints, regions, and ZDR policies into open-models.json.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

from enrich_deployments import (
    AWS_REGION_PREFIX_RE,
    CSP_ENDPOINTS,
    CSP_ZDR_POLICIES,
    _litellm_csp_of,
    _norm_id,
    fetch_google_locations,
)

ROOT = Path(__file__).parent.parent
OPEN_MODELS_FILE = ROOT / "open-models.json"
PRICES_FILE = ROOT / "prices.json"
SUMMARY_FILE = ROOT / "open_model_changes.txt"

LITELLM_PRICES_URL = (
    "https://raw.githubusercontent.com/BerriAI/litellm/main/"
    "model_prices_and_context_window.json"
)
MAX_JUMP_RATIO = 5.0
CSPS = ("aws", "gcp", "azure")

GCP_PUBLISHERS: dict[str, str] = {
    "meta": "meta",
    "mistral": "mistralai",
    "deepseek": "deepseek-ai",
    "qwen": "qwen",
    "gemma": "google",
    "grok": "xai",
}

# Verified HTTP 200 official CSP model docs URLs by (csp, family).
OPEN_CSP_DOCS_URLS: dict[tuple[str, str], str] = {
    ("aws", "meta"): "https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-meta.html",
    ("aws", "mistral"): "https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-mistral.html",
    ("aws", "deepseek"): "https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-deepseek.html",
    ("aws", "qwen"): "https://docs.aws.amazon.com/bedrock/latest/userguide/models-supported.html",
    ("aws", "gemma"): "https://docs.aws.amazon.com/bedrock/latest/userguide/models-supported.html",
    ("aws", "grok"): "https://docs.aws.amazon.com/bedrock/latest/userguide/models-supported.html",
    ("gcp", "meta"): "https://docs.cloud.google.com/gemini/platform/models/partner-models/llama",
    ("gcp", "mistral"): "https://docs.cloud.google.com/gemini/platform/models/partner-models/mistral",
    ("gcp", "deepseek"): "https://docs.cloud.google.com/gemini/platform/models/model-garden",
    ("gcp", "qwen"): "https://docs.cloud.google.com/gemini/platform/models/model-garden",
    ("gcp", "gemma"): "https://docs.cloud.google.com/gemini/platform/models/open-models/use-gemma",
    ("gcp", "grok"): "https://docs.cloud.google.com/gemini/platform/models/partner-models/grok",
    ("azure", "meta"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure",
    ("azure", "mistral"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure",
    ("azure", "deepseek"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure",
    ("azure", "qwen"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure",
    ("azure", "gemma"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure",
    ("azure", "grok"): "https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure",
}

SKIP_KEY_TOKENS = ("batch", "priority", "flex", "long", "cache", "us-gov")

# Explicit, auditable LiteLLM key registry and curated specs per model and CSP.
# Order inside each CSP list defines lookup priority; optional "notes" attaches per-CSP region notes.
CSP_MODEL_SPECS: list[dict[str, Any]] = [
    {
        "id": "llama-3-3-70b",
        "name": "Llama 3.3 70B",
        "family": "meta",
        "license": "Llama 3.3 Community",
        "architecture": "Dense 70B",
        "modalities": ["text"],
        "description": "Meta's 70B text-only instruction model with strong multilingual and coding performance.",
        "docs_url": "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct",
        "default_context_tokens": 128000,
        "aws": ["meta.llama3-3-70b-instruct-v1:0", "us.meta.llama3-3-70b-instruct-v1:0"],
        "gcp": ["vertex_ai/meta/llama-3.3-70b-instruct-maas"],
        "azure": ["azure_ai/Llama-3.3-70B-Instruct"],
    },
    {
        "id": "llama-4-scout",
        "name": "Llama 4 Scout 17B",
        "family": "meta",
        "license": "Llama 4 Community",
        "architecture": "MoE 109B (17B active)",
        "modalities": ["text", "image"],
        "description": "Meta's 16-expert multimodal MoE model built for ultra-long context up to 10M tokens.",
        "docs_url": "https://huggingface.co/meta-llama/Llama-4-Scout-17B-16E-Instruct",
        "default_context_tokens": 10000000,
        "gcp_location_key": "llama-4-scout-17b-16e",
        "aws": ["meta.llama4-scout-17b-instruct-v1:0", "us.meta.llama4-scout-17b-instruct-v1:0"],
        "gcp": [
            "vertex_ai/meta/llama-4-scout-17b-16e-instruct-maas",
            "vertex_ai/meta/llama-4-scout-17b-128e-instruct-maas",
        ],
        "azure": ["azure_ai/Llama-4-Scout-17B-16E-Instruct"],
    },
    {
        "id": "llama-4-maverick",
        "name": "Llama 4 Maverick 17B",
        "family": "meta",
        "license": "Llama 4 Community",
        "architecture": "MoE 400B (17B active)",
        "modalities": ["text", "image"],
        "description": "Meta's 128-expert multimodal MoE model balancing broad reasoning quality and low latency.",
        "docs_url": "https://huggingface.co/meta-llama/Llama-4-Maverick-17B-128E-Instruct",
        "default_context_tokens": 1000000,
        "gcp_location_key": "llama-4-maverick-17b-128e",
        "aws": ["meta.llama4-maverick-17b-instruct-v1:0", "us.meta.llama4-maverick-17b-instruct-v1:0"],
        "gcp": [
            "vertex_ai/meta/llama-4-maverick-17b-128e-instruct-maas",
            "vertex_ai/meta/llama-4-maverick-17b-16e-instruct-maas",
        ],
        "azure": ["azure_ai/Llama-4-Maverick-17B-128E-Instruct-FP8"],
    },
    {
        "id": "mistral-small-3-1",
        "name": "Mistral Small 3.1",
        "family": "mistral",
        "license": "Apache-2.0",
        "architecture": "Dense 24B",
        "modalities": ["text", "image"],
        "description": "Mistral's 24B multimodal dense model for fast general text and vision tasks.",
        "docs_url": "https://huggingface.co/mistralai/Mistral-Small-3.1-24B-Instruct-2503",
        "default_context_tokens": 128000,
        "gcp_location_key": "25-03",
        "aws": [],
        "gcp": ["vertex_ai/mistral-small-2503", "vertex_ai/mistral-small-2503@001"],
        "azure": ["azure_ai/mistral-small-2503"],
    },
    {
        "id": "ministral-3b",
        "name": "Ministral 3B",
        "family": "mistral",
        "license": "Apache-2.0",
        "architecture": "Dense 3B",
        "modalities": ["text", "image"],
        "description": "Mistral's compact 3B model for low-latency edge and high-throughput workloads.",
        "docs_url": "https://huggingface.co/mistralai/Ministral-3-3B-Instruct-2512",
        "default_context_tokens": 128000,
        "aws": ["mistral.ministral-3-3b-instruct"],
        "gcp": [],
        "azure": ["azure_ai/ministral-3b"],
    },
    {
        "id": "ministral-8b",
        "name": "Ministral 8B",
        "family": "mistral",
        "license": "Apache-2.0",
        "architecture": "Dense 8B",
        "modalities": ["text", "image"],
        "description": "Mistral's 8B dense model targeting fast on-device and serverless inference.",
        "docs_url": "https://huggingface.co/mistralai/Ministral-3-8B-Instruct-2512",
        "default_context_tokens": 128000,
        "aws": ["mistral.ministral-3-8b-instruct"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "ministral-14b",
        "name": "Ministral 14B",
        "family": "mistral",
        "license": "Apache-2.0",
        "architecture": "Dense 14B",
        "modalities": ["text", "image"],
        "description": "Mistral's 14B dense model offering higher reasoning accuracy in the Ministral 3 tier.",
        "docs_url": "https://huggingface.co/mistralai/Ministral-3-14B-Instruct-2512",
        "default_context_tokens": 128000,
        "aws": ["mistral.ministral-3-14b-instruct"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "codestral-2",
        "name": "Codestral 2",
        "family": "mistral",
        "license": "Mistral Non-Production",
        "architecture": "Proprietary",
        "modalities": ["text"],
        "description": "Mistral's specialized code generation and fill-in-the-middle model across 80+ languages.",
        "docs_url": "https://docs.mistral.ai/models/codestral-25-01",
        "default_context_tokens": 128000,
        "gcp_location_key": "codestral-2",
        "aws": [],
        "gcp": ["vertex_ai/codestral-2", "vertex_ai/mistralai/codestral-2"],
        "azure": [],
    },
    {
        "id": "magistral-small-1-2",
        "name": "Magistral Small 1.2",
        "family": "mistral",
        "license": "Apache-2.0",
        "architecture": "Dense 24B",
        "modalities": ["text", "image"],
        "description": "Mistral's 24B multimodal reasoning model trained with reinforcement learning for step-by-step thinking.",
        "docs_url": "https://huggingface.co/mistralai/Magistral-Small-2509",
        "default_context_tokens": 128000,
        "aws": ["mistral.magistral-small-2509"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "mistral-medium-3",
        "name": "Mistral Medium 3",
        "family": "mistral",
        "license": "Proprietary (Mistral)",
        "architecture": "Proprietary",
        "modalities": ["text", "image"],
        "description": "Mistral's commercial mid-tier multimodal model focused on enterprise coding and STEM tasks.",
        "docs_url": "https://docs.mistral.ai/models/mistral-medium-3-25-05",
        "default_context_tokens": 128000,
        "gcp_location_key": "mistral-medium-3",
        "aws": [],
        "gcp": ["vertex_ai/mistral-medium-3", "vertex_ai/mistralai/mistral-medium-3"],
        "azure": [],
    },
    {
        "id": "devstral-2-123b",
        "name": "Devstral 2 123B",
        "family": "mistral",
        "license": "Modified MIT",
        "architecture": "Dense 123B",
        "modalities": ["text"],
        "description": "Mistral's 123B dense software engineering model built for agentic code editing across large repositories.",
        "docs_url": "https://huggingface.co/mistralai/Devstral-2-123B-Instruct-2512",
        "default_context_tokens": 256000,
        "aws": ["mistral.devstral-2-123b"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "deepseek-v3",
        "name": "DeepSeek V3",
        "family": "deepseek",
        "license": "MIT",
        "architecture": "MoE 671B (37B active)",
        "modalities": ["text"],
        "description": "DeepSeek's 671B MoE general-purpose text model with multi-head latent attention.",
        "docs_url": "https://huggingface.co/deepseek-ai/DeepSeek-V3-0324",
        "default_context_tokens": 128000,
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/deepseek-v3-0324"],
    },
    {
        "id": "deepseek-v3-1",
        "name": "DeepSeek V3.1",
        "family": "deepseek",
        "license": "MIT",
        "architecture": "MoE 671B (37B active)",
        "modalities": ["text"],
        "description": "DeepSeek's hybrid thinking and non-thinking MoE model with improved tool use and agentic coding.",
        "docs_url": "https://huggingface.co/deepseek-ai/DeepSeek-V3.1",
        "default_context_tokens": 128000,
        "aws": ["bedrock_mantle/deepseek.v3.1"],
        "gcp": ["vertex_ai/deepseek-ai/deepseek-v3.1-maas"],
        "azure": ["azure_ai/deepseek-v3.1"],
    },
    {
        "id": "deepseek-v3-2",
        "name": "DeepSeek V3.2",
        "family": "deepseek",
        "license": "MIT",
        "architecture": "MoE 671B (37B active)",
        "modalities": ["text"],
        "description": "DeepSeek's sparse-attention MoE model designed for efficient long-context reasoning and coding.",
        "docs_url": "https://huggingface.co/deepseek-ai/DeepSeek-V3.2",
        "default_context_tokens": 163840,
        "aws": ["bedrock/us-east-1/deepseek.v3.2", "us.deepseek.v3.2", "deepseek.v3.2"],
        "gcp": ["vertex_ai/deepseek-ai/deepseek-v3.2-maas"],
        "azure": ["azure_ai/deepseek-v3.2"],
        "notes": {"aws": "AP/EU only (not in US East)"},
    },
    {
        "id": "deepseek-r1-0528",
        "name": "DeepSeek R1",
        "family": "deepseek",
        "license": "MIT",
        "architecture": "MoE 671B (37B active)",
        "modalities": ["text"],
        "description": "DeepSeek's 671B reinforcement-learning reasoning model for math, code, and complex logic.",
        "docs_url": "https://huggingface.co/deepseek-ai/DeepSeek-R1-0528",
        "default_context_tokens": 128000,
        "aws": ["deepseek.r1-v1:0", "us.deepseek.r1-v1:0"],
        "gcp": ["vertex_ai/deepseek-ai/deepseek-r1-0528-maas"],
        "azure": ["azure_ai/deepseek-r1"],
    },
    {
        "id": "deepseek-v4-1-flash",
        "name": "DeepSeek V4.1 Flash",
        "family": "deepseek",
        "license": "MIT",
        "architecture": "MoE 552B (16B active)",
        "modalities": ["text", "image"],
        "description": "DeepSeek's fast multimodal MoE model with a 1M token context window for high-throughput agents.",
        "docs_url": "https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash",
        "default_context_tokens": 1048576,
        "gcp_location_key": "deepseek-v4-1-flash-maas",
        "aws": [],
        "gcp": ["vertex_ai/deepseek-ai/deepseek-v4.1-flash-maas"],
        "azure": ["azure_ai/deepseek-v4.1-flash"],
    },
    {
        "id": "deepseek-v4-pro",
        "name": "DeepSeek V4 Pro",
        "family": "deepseek",
        "license": "MIT",
        "architecture": "MoE 1.6T (49B active)",
        "modalities": ["text"],
        "description": "DeepSeek's flagship 1.6T MoE reasoning model supporting 1M context and deep thinking modes.",
        "docs_url": "https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro",
        "default_context_tokens": 1000000,
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/deepseek-v4-pro"],
    },
    {
        "id": "qwen3-32b",
        "name": "Qwen3 32B",
        "family": "qwen",
        "license": "Apache-2.0",
        "architecture": "Dense 32B",
        "modalities": ["text"],
        "description": "Alibaba's 32B dense model supporting toggleable thinking and non-thinking modes.",
        "docs_url": "https://huggingface.co/Qwen/Qwen3-32B",
        "default_context_tokens": 32768,
        "aws": ["qwen.qwen3-32b-v1:0"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "qwen3-coder-30b",
        "name": "Qwen3 Coder 30B",
        "family": "qwen",
        "license": "Apache-2.0",
        "architecture": "MoE 30B (3B active)",
        "modalities": ["text"],
        "description": "Alibaba's lightweight 30B MoE coding model with 256K native context for repository-scale edits.",
        "docs_url": "https://huggingface.co/Qwen/Qwen3-Coder-30B-A3B-Instruct",
        "default_context_tokens": 262144,
        "aws": ["qwen.qwen3-coder-30b-a3b-v1:0"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "qwen3-80b",
        "name": "Qwen3 80B",
        "family": "qwen",
        "license": "Apache-2.0",
        "architecture": "MoE 80B (3B active)",
        "modalities": ["text"],
        "description": "Alibaba's Qwen3-Next ultra-sparse 80B MoE model optimized for high-throughput long-context inference.",
        "docs_url": "https://huggingface.co/Qwen/Qwen3-Next-80B-A3B-Instruct",
        "default_context_tokens": 262144,
        "aws": ["qwen.qwen3-next-80b-a3b"],
        "gcp": ["vertex_ai/qwen/qwen3-next-80b-a3b-instruct-maas"],
        "azure": [],
    },
    {
        "id": "qwen3-235b",
        "name": "Qwen3 235B",
        "family": "qwen",
        "license": "Apache-2.0",
        "architecture": "MoE 235B (22B active)",
        "modalities": ["text"],
        "description": "Alibaba's 235B MoE flagship open model for multilingual reasoning, math, and general instruction tasks.",
        "docs_url": "https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507",
        "default_context_tokens": 262144,
        "aws": ["qwen.qwen3-235b-a22b-2507-v1:0"],
        "gcp": ["vertex_ai/qwen/qwen3-235b-a22b-instruct-2507-maas"],
        "azure": [],
    },
    {
        "id": "qwen3-coder-480b",
        "name": "Qwen3 Coder 480B",
        "family": "qwen",
        "license": "Apache-2.0",
        "architecture": "MoE 480B (35B active)",
        "modalities": ["text"],
        "description": "Alibaba's 480B MoE flagship coding model tailored for agentic software engineering and tool calling.",
        "docs_url": "https://huggingface.co/Qwen/Qwen3-Coder-480B-A35B-Instruct",
        "default_context_tokens": 262144,
        "aws": ["qwen.qwen3-coder-480b-a35b-v1:0"],
        "gcp": ["vertex_ai/qwen/qwen3-coder-480b-a35b-instruct-maas"],
        "azure": [],
    },
    {
        "id": "gemma-3-4b",
        "name": "Gemma 3 4B",
        "family": "gemma",
        "license": "Gemma Terms",
        "architecture": "Dense 4B",
        "modalities": ["text", "image"],
        "description": "Google's compact 4B multimodal open model with a 128K context window.",
        "docs_url": "https://huggingface.co/google/gemma-3-4b-it",
        "default_context_tokens": 128000,
        "aws": ["google.gemma-3-4b-it"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "gemma-3-12b",
        "name": "Gemma 3 12B",
        "family": "gemma",
        "license": "Gemma Terms",
        "architecture": "Dense 12B",
        "modalities": ["text", "image"],
        "description": "Google's mid-size 12B multimodal open model for single-GPU and serverless deployment.",
        "docs_url": "https://huggingface.co/google/gemma-3-12b-it",
        "default_context_tokens": 128000,
        "aws": ["google.gemma-3-12b-it"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "gemma-3-27b",
        "name": "Gemma 3 27B",
        "family": "gemma",
        "license": "Gemma Terms",
        "architecture": "Dense 27B",
        "modalities": ["text", "image"],
        "description": "Google's largest Gemma 3 multimodal model for text and image reasoning.",
        "docs_url": "https://huggingface.co/google/gemma-3-27b-it",
        "default_context_tokens": 128000,
        "aws": ["google.gemma-3-27b-it"],
        "gcp": [],
        "azure": [],
    },
    {
        "id": "gemma-4-26b",
        "name": "Gemma 4 26B",
        "family": "gemma",
        "license": "Apache-2.0",
        "architecture": "MoE 26B (4B active)",
        "modalities": ["text", "image", "video"],
        "description": "Google's Apache-2.0 multimodal MoE model activating 4B parameters across a 256K context window.",
        "docs_url": "https://huggingface.co/google/gemma-4-26B-A4B-it",
        "default_context_tokens": 262144,
        "gcp_location_key": "gemma-4-26b-a4b-it-maas",
        "aws": [],
        "gcp": ["vertex_ai/google/gemma-4-26b-a4b-it-maas", "vertex_ai/gemma-4-26b-a4b-it"],
        "azure": [],
    },
    {
        "id": "grok-3",
        "name": "Grok 3",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text"],
        "description": "xAI's flagship third-generation model hosted on Azure AI Foundry for enterprise text tasks.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 131072,
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/grok-3"],
    },
    {
        "id": "grok-3-mini",
        "name": "Grok 3 Mini",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text"],
        "description": "xAI's lightweight reasoning model optimized for low-cost math and logic workloads.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 131072,
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/grok-3-mini"],
    },
    {
        "id": "grok-code-fast-1",
        "name": "Grok Code Fast 1",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text"],
        "description": "xAI's fast, economical coding model designed for agentic IDE workflows.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 256000,
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/grok-code-fast-1"],
    },
    {
        "id": "grok-4",
        "name": "Grok 4",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text", "image"],
        "description": "xAI's fourth-generation reasoning model with native tool use and 256K context.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 262000,
        "aws": [],
        "gcp": [],
        "azure": ["azure_ai/grok-4"],
    },
    {
        "id": "grok-4-1-fast",
        "name": "Grok 4.1 Fast",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text", "image"],
        "description": "Deprecated xAI fast reasoning model superseded by Grok 4.20.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 128000,
        "deprecated": True,
        "aws": [],
        "gcp": ["vertex_ai/xai/grok-4.1-fast-reasoning", "vertex_ai/xai/grok-4.1-fast-non-reasoning"],
        "azure": ["azure_ai/grok-4-1-fast-reasoning", "azure_ai/grok-4-1-fast-non-reasoning"],
    },
    {
        "id": "grok-4-20",
        "name": "Grok 4.20",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text", "image", "file"],
        "description": "xAI's fast reasoning model with agentic tool calling and a 2M context window on Vertex AI.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 2000000,
        "gcp_location_key": "grok-4-20",
        "aws": [],
        "gcp": ["vertex_ai/xai/grok-4.20-reasoning", "vertex_ai/xai/grok-4.20-non-reasoning"],
        "azure": ["azure_ai/grok-4-20-reasoning", "azure_ai/grok-4-20-non-reasoning"],
    },
    {
        "id": "grok-4-3",
        "name": "Grok 4.3",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text", "image", "file"],
        "description": "xAI's reasoning model hosted across Vertex AI and Azure AI Foundry.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 200000,
        "aws": [],
        "gcp": ["vertex_ai/xai/grok-4.3"],
        "azure": ["azure_ai/grok-4.3"],
    },
    {
        "id": "grok-4-6",
        "name": "Grok 4.6",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text", "image", "file"],
        "description": "xAI's frontier model for coding, STEM, and knowledge work across AWS, GCP, and Azure.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 500000,
        "gcp_location_key": "grok-4-6",
        "aws": ["global.xai.grok-4.6", "us.xai.grok-4.6"],
        "gcp": ["vertex_ai/xai/grok-4.6"],
        "azure": ["azure_ai/grok-4.6"],
        "notes": {"aws": "Global"},
    },
    {
        "id": "grok-4-7",
        "name": "Grok 4.7",
        "family": "grok",
        "license": "Proprietary (xAI)",
        "architecture": "Proprietary",
        "modalities": ["text", "image", "file"],
        "description": "xAI's flagship model for coding, agentic tasks, and knowledge work, succeeding Grok 4.6.",
        "docs_url": "https://docs.grok.com/developers/models",
        "default_context_tokens": 524288,
        "gcp_location_key": "grok-4-7",
        "aws": ["global.xai.grok-4.7", "us.xai.grok-4.7"],
        "gcp": ["vertex_ai/xai/grok-4.7"],
        "azure": ["azure_ai/grok-4.7"],
        "notes": {"aws": "Global"},
    },
]


def fetch_litellm_catalog(timeout: int = 20) -> dict[str, Any]:
    resp = requests.get(LITELLM_PRICES_URL, timeout=timeout)
    resp.raise_for_status()
    payload = resp.json()
    if not isinstance(payload, dict) or len(payload) < 100:
        raise ValueError("LiteLLM catalog response is invalid.")
    return payload


def extract_mtok_price(entry: Any) -> tuple[float, float] | None:
    if not isinstance(entry, dict):
        return None
    ic = entry.get("input_cost_per_token")
    oc = entry.get("output_cost_per_token")
    if (
        isinstance(ic, bool)
        or isinstance(oc, bool)
        or not isinstance(ic, (int, float))
        or not isinstance(oc, (int, float))
    ):
        return None
    if not (math.isfinite(ic) and math.isfinite(oc)):
        return None
    inp = round(float(ic) * 1_000_000, 4)
    out = round(float(oc) * 1_000_000, 4)
    if inp <= 0 or out <= 0 or out < inp:
        return None
    return inp, out


def extract_context_tokens(entry: Any) -> int | None:
    if not isinstance(entry, dict):
        return None
    val = entry.get("max_input_tokens")
    if isinstance(val, bool) or not isinstance(val, (int, float)):
        return None
    if not math.isfinite(val) or val <= 0:
        return None
    return int(val)


def is_anomalous_jump(old: dict[str, Any] | None, new_in: float, new_out: float) -> bool:
    if not old:
        return False
    old_in = float(old.get("input", 0))
    old_out = float(old.get("output", 0))
    if old_in > 0 and (new_in / old_in > MAX_JUMP_RATIO or old_in / new_in > MAX_JUMP_RATIO):
        return True
    if old_out > 0 and (new_out / old_out > MAX_JUMP_RATIO or old_out / new_out > MAX_JUMP_RATIO):
        return True
    return False


def clean_open_csp_model_id(csp: str, key: str) -> str:
    """Normalize a LiteLLM CSP key into the real CSP API model ID."""
    out = key
    if csp == "aws":
        out = re.sub(r"^bedrock(?:_mantle)?/(?:[a-z]{2}-[a-z]+-\d+/)?", "", out)
    elif csp == "gcp":
        if out.startswith("vertex_ai/"):
            out = out[len("vertex_ai/") :]
        for vendor in ("meta/", "mistralai/", "deepseek-ai/", "qwen/", "google/", "xai/", "anthropic/"):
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


def _parse_aws_key(key: str) -> tuple[str, str | None, bool]:
    """Extract (normalized_base_slug, region_or_multi, is_global) from an AWS Bedrock LiteLLM key."""
    kl = key.lower()
    reg: str | None = None
    is_global = False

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
        ("au.", "ap-southeast-2"),
    ):
        if kl.startswith(prefix):
            if prefix == "global.":
                is_global = True
            else:
                reg = mapped
            kl = kl[len(prefix) :]
            break

    kl = re.sub(r"-v\d+(?::\d+)?$", "", kl)
    kl = re.sub(r"-instruct$", "", kl)
    return kl, reg, is_global


def _parse_azure_key(key: str) -> tuple[str, str | None]:
    kl = key.lower()
    reg: str | None = None
    for prefix in ("azure_ai/", "azure/"):
        if kl.startswith(prefix):
            kl = kl[len(prefix) :]
            break
    for rprefix, mapped in (("eu/", "eu"), ("us/", "us"), ("apac/", "apac")):
        if kl.startswith(rprefix):
            reg = mapped
            kl = kl[len(rprefix) :]
            break
    return kl, reg


def build_csp_endpoint_url(csp: str, family: str, model_id: str) -> str:
    publisher = GCP_PUBLISHERS.get(family, family)
    return CSP_ENDPOINTS[csp].format(
        region="{REGION}",
        project_id="{PROJECT_ID}",
        publisher=publisher,
        model_id=model_id,
        resource="{RESOURCE_NAME}",
    )


def discover_csp_regions(
    csp: str,
    spec: dict[str, Any],
    canonical_id: str | None,
    litellm_catalog: dict[str, Any],
    google_locations: dict[str, dict[str, Any]],
    prev_csp: dict[str, Any] | None,
) -> tuple[list[str], bool]:
    """Discover verified regions and global_endpoint flag for one open model on a CSP."""
    regions: set[str] = set()
    is_global = False

    if csp == "aws":
        spec_keys = spec.get("aws") or []
        spec_bases = {_parse_aws_key(k)[0] for k in spec_keys}
        for k in spec_keys:
            _, reg, glob = _parse_aws_key(k)
            if reg:
                regions.add(reg)
            if glob:
                is_global = True

        if spec_bases:
            for cat_key, val in litellm_catalog.items():
                if _litellm_csp_of(cat_key, val) != "aws":
                    continue
                kl = cat_key.lower()
                if any(tok in kl for tok in SKIP_KEY_TOKENS):
                    continue
                base, reg, glob = _parse_aws_key(cat_key)
                if base not in spec_bases:
                    continue
                if reg:
                    regions.add(reg)
                if glob:
                    is_global = True
        return sorted(regions), is_global

    if csp == "gcp":
        if google_locations:
            lookup_keys = [
                spec.get("gcp_location_key"),
                spec["id"],
                _norm_id(canonical_id) if canonical_id else None,
            ]
            for lk in lookup_keys:
                if lk and lk in google_locations:
                    loc = google_locations[lk]
                    return sorted(loc.get("regions") or []), bool(loc.get("global"))
            return [], False
        if prev_csp:
            return list(prev_csp.get("regions") or []), bool(prev_csp.get("global_endpoint", False))
        return [], False

    if csp == "azure":
        spec_keys = spec.get("azure") or []
        spec_bases = {_parse_azure_key(k)[0] for k in spec_keys}
        if spec_bases:
            for cat_key, val in litellm_catalog.items():
                if _litellm_csp_of(cat_key, val) != "azure":
                    continue
                kl = cat_key.lower()
                if any(tok in kl for tok in SKIP_KEY_TOKENS):
                    continue
                base, reg = _parse_azure_key(cat_key)
                if base in spec_bases and reg:
                    regions.add(reg)
        return sorted(regions), True

    return [], False


def _enrich_csp_entry(
    csp: str,
    base_entry: dict[str, Any],
    spec: dict[str, Any],
    matched_key: str | None,
    litellm_catalog: dict[str, Any],
    google_locations: dict[str, dict[str, Any]],
    prev_csp: dict[str, Any] | None,
) -> dict[str, Any]:
    out = dict(base_entry)
    family = spec["family"]

    canonical_id: str | None = None
    if matched_key:
        canonical_id = clean_open_csp_model_id(csp, matched_key)
    elif spec.get(csp):
        canonical_id = clean_open_csp_model_id(csp, spec[csp][0])
    elif prev_csp and prev_csp.get("model_id"):
        canonical_id = prev_csp["model_id"]

    if canonical_id:
        out["model_id"] = canonical_id
        out["endpoint_url"] = build_csp_endpoint_url(csp, family, canonical_id)

    regions, is_global = discover_csp_regions(
        csp,
        spec,
        canonical_id,
        litellm_catalog,
        google_locations,
        prev_csp,
    )
    out["global_endpoint"] = is_global
    out["regions"] = regions
    out["zdr"] = dict(CSP_ZDR_POLICIES[csp])
    out["docs_url"] = OPEN_CSP_DOCS_URLS[(csp, family)]
    return out


def refresh_open_models(
    existing_data: dict[str, Any],
    litellm_catalog: dict[str, Any],
    deprecated_names: set[str] | None = None,
    *,
    google_locations: dict[str, dict[str, Any]] | None = None,
    force: bool = False,
    now_iso: str | None = None,
) -> tuple[dict[str, Any], list[str], list[str]]:
    """
    Merge LiteLLM CSP prices, context windows, regions, endpoints, and curated specs
    into open-models.json structure. Returns (updated_data, changes, warnings).
    """
    dep_names = {n.lower() for n in (deprecated_names or set())}
    gloc = google_locations or {}
    existing_by_id = {m["id"]: m for m in existing_data.get("models", [])}

    updated_models: list[dict[str, Any]] = []
    changes: list[str] = []
    warnings: list[str] = []

    for spec in CSP_MODEL_SPECS:
        mid = spec["id"]
        name = spec["name"]
        prev = existing_by_id.get(mid)
        is_new_model = prev is None

        model_out: dict[str, Any] = {
            "id": mid,
            "name": name,
            "family": spec["family"],
            "license": spec["license"],
            "architecture": spec["architecture"],
            "modalities": list(spec["modalities"]),
            "description": spec["description"],
            "docs_url": spec["docs_url"],
        }
        if spec.get("deprecated") or name.lower() in dep_names or (prev and prev.get("deprecated")):
            model_out["deprecated"] = True

        spec_notes = spec.get("notes") or {}
        has_any_csp = False
        context_candidates: list[int] = []

        for csp in CSPS:
            prev_csp = prev.get(csp) if prev else None
            resolved: tuple[float, float] | None = None
            matched_key: str | None = None

            for key in spec.get(csp, []):
                cat_entry = litellm_catalog.get(key)
                ctx = extract_context_tokens(cat_entry)
                if ctx is not None:
                    context_candidates.append(ctx)
                if resolved is None:
                    price = extract_mtok_price(cat_entry)
                    if price is not None:
                        resolved = price
                        matched_key = key

            if resolved is not None:
                new_in, new_out = resolved
                if not force and is_anomalous_jump(prev_csp, new_in, new_out):
                    warnings.append(
                        f"이상치 보류: {name} ({csp.upper()}) "
                        f"${prev_csp['input']}/${prev_csp['output']} -> ${new_in}/${new_out}"
                    )
                    if prev_csp is not None:
                        model_out[csp] = _enrich_csp_entry(
                            csp,
                            prev_csp,
                            spec,
                            matched_key,
                            litellm_catalog,
                            gloc,
                            prev_csp,
                        )
                        has_any_csp = True
                    else:
                        model_out[csp] = None
                    continue

                entry: dict[str, Any] = {"input": new_in, "output": new_out}
                note = spec_notes.get(csp) if csp in spec_notes else (prev_csp.get("note") if prev_csp else None)
                if note:
                    entry["note"] = note
                model_out[csp] = _enrich_csp_entry(
                    csp,
                    entry,
                    spec,
                    matched_key,
                    litellm_catalog,
                    gloc,
                    prev_csp,
                )
                has_any_csp = True

                if prev_csp is None:
                    if not is_new_model:
                        changes.append(f"+ {name} ({csp.upper()}): ${new_in}/${new_out}")
                elif (
                    abs(prev_csp.get("input", 0) - new_in) > 1e-6
                    or abs(prev_csp.get("output", 0) - new_out) > 1e-6
                ):
                    changes.append(
                        f"~ {name} ({csp.upper()}): "
                        f"${prev_csp['input']}/${prev_csp['output']} -> ${new_in}/${new_out}"
                    )
            else:
                if prev_csp is not None:
                    model_out[csp] = _enrich_csp_entry(
                        csp,
                        prev_csp,
                        spec,
                        None,
                        litellm_catalog,
                        gloc,
                        prev_csp,
                    )
                    has_any_csp = True
                else:
                    model_out[csp] = None

        if not has_any_csp:
            warnings.append(f"스킵됨 (제공 CSP 없음): {name}")
            continue

        max_ctx = (
            max(context_candidates)
            if context_candidates
            else spec.get("default_context_tokens")
            or (prev.get("max_context_tokens") if prev else None)
        )
        if max_ctx:
            model_out["max_context_tokens"] = int(max_ctx)

        if is_new_model:
            avail = ", ".join(
                f"{c.upper()} ${model_out[c]['input']}/${model_out[c]['output']}"
                for c in CSPS
                if model_out.get(c) is not None
            )
            changes.append(f"+ 신규 모델 {name}: {avail}")

        updated_models.append(model_out)

    prev_ts = existing_data.get("last_updated")
    ts = (
        now_iso
        or (
            datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            if (changes or force or not prev_ts)
            else prev_ts
        )
    )
    notes = dict(existing_data.get("notes") or {})
    notes["automation"] = "Automated refresh from LiteLLM model_prices_and_context_window.json"

    result = {
        "last_updated": ts,
        "sources": existing_data.get("sources") or {},
        "notes": notes,
        "models": updated_models,
    }
    return result, changes, warnings


def load_deprecated_direct_names() -> set[str]:
    if not PRICES_FILE.exists():
        return set()
    prices_data = json.loads(PRICES_FILE.read_text(encoding="utf-8"))
    return {
        m["name"].lower()
        for m in prices_data.get("models", [])
        if m.get("deprecated") and m.get("name")
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Refresh open-models.json from LiteLLM CSP pricing")
    parser.add_argument("--dry-run", action="store_true", help="Do not write open-models.json")
    parser.add_argument("--force", action="store_true", help="Bypass >5x price jump anomaly guard")
    parser.add_argument("--write-summary", action="store_true", help="Write open_model_changes.txt")
    args = parser.parse_args()

    existing_data = json.loads(OPEN_MODELS_FILE.read_text(encoding="utf-8"))
    catalog = fetch_litellm_catalog()
    gloc = fetch_google_locations()
    dep_names = load_deprecated_direct_names()

    updated, changes, warnings = refresh_open_models(
        existing_data,
        catalog,
        dep_names,
        google_locations=gloc,
        force=args.force,
    )

    for w in warnings:
        print(f"[WARN] {w}", file=sys.stderr)

    print(f"[INFO] 오픈 모델 {len(updated['models'])}개 처리, 변경 {len(changes)}건, 경고 {len(warnings)}건")
    for c in changes:
        print(f"  {c}")

    if args.write_summary:
        lines = list(changes)
        if warnings:
            lines.extend(f"[WARN] {w}" for w in warnings)
        summary_text = "\n".join(lines) if lines else "오픈 모델 가격 변동 없음"
        SUMMARY_FILE.write_text(summary_text + "\n", encoding="utf-8")

    if not args.dry_run:
        OPEN_MODELS_FILE.write_text(
            json.dumps(updated, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"[OK] {OPEN_MODELS_FILE.name} 갱신 완료 ({updated['last_updated']})")


if __name__ == "__main__":
    main()
