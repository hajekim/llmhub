import type { DirectModel, OpenModel } from "../schemas/pricing.ts";
import { blended3to1, type DirectProvider } from "./calc.ts";

export interface ProviderMeta {
  label: string;
  docsUrl: string;
  pricingUrl: string;
  endpointUrl: string;
  authHeader: string;
  regionTier: string;
  regionDocsUrl: string;
  regionDocsLabel: string;
}

export const PROVIDER_META: Record<DirectProvider, ProviderMeta> = {
  anthropic: {
    label: "Anthropic",
    docsUrl: "https://platform.claude.com/docs/en/models/overview",
    pricingUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    endpointUrl: "https://api.anthropic.com/v1/messages",
    authHeader: "x-api-key: $ANTHROPIC_API_KEY",
    regionTier: "Direct Global (also on AWS Bedrock / GCP Vertex AI)",
    regionDocsUrl: "https://docs.aws.amazon.com/bedrock/latest/userguide/models-regions.html",
    regionDocsLabel: "AWS Bedrock Regions",
  },
  openai: {
    label: "OpenAI",
    docsUrl: "https://developers.openai.com/api/docs/models",
    pricingUrl: "https://developers.openai.com/api/docs/pricing",
    endpointUrl: "https://api.openai.com/v1/responses",
    authHeader: "Authorization: Bearer $OPENAI_API_KEY",
    regionTier: "Direct Global (also on Azure AI Foundry)",
    regionDocsUrl: "https://learn.microsoft.com/en-us/azure/ai-foundry/foundry-models/concepts/models",
    regionDocsLabel: "Azure AI Foundry Models",
  },
  google: {
    label: "Google",
    docsUrl: "https://docs.cloud.google.com/gemini/platform/models/google-models",
    pricingUrl: "https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing",
    endpointUrl:
      "https://aiplatform.googleapis.com/v1/projects/{PROJECT_ID}/locations/global/publishers/google/models/{MODEL_ID}:generateContent",
    authHeader: "Authorization: Bearer $(gcloud auth print-access-token)",
    regionTier: "Global standard pricing (+10% for single-region endpoints)",
    regionDocsUrl: "https://cloud.google.com/vertex-ai/generative-ai/docs/learn/locations",
    regionDocsLabel: "Vertex AI Regions",
  },
  xai: {
    label: "xAI",
    docsUrl: "https://docs.grok.com/developers/models",
    pricingUrl: "https://docs.x.ai/developers/models",
    endpointUrl: "https://api.x.ai/v1/chat/completions",
    authHeader: "Authorization: Bearer $XAI_API_KEY",
    regionTier: "Direct Global (select models on GCP Vertex / Azure Foundry)",
    regionDocsUrl: "https://docs.x.ai/developers/models",
    regionDocsLabel: "xAI Model Docs",
  },
};

export const CSP_REGION_DOCS = {
  aws: {
    label: "AWS Bedrock",
    pricingUrl: "https://aws.amazon.com/bedrock/pricing/",
    regionUrl: "https://docs.aws.amazon.com/bedrock/latest/userguide/models-regions.html",
    defaultRegion: "US East (us-east-1)",
  },
  gcp: {
    label: "GCP Model Garden",
    pricingUrl: "https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing",
    regionUrl: "https://cloud.google.com/vertex-ai/generative-ai/docs/learn/locations",
    defaultRegion: "Global / Vertex AI",
  },
  azure: {
    label: "Azure AI Foundry",
    pricingUrl: "https://azure.microsoft.com/en-us/pricing/details/ai-foundry-models/deepseek/#pricing",
    regionUrl: "https://learn.microsoft.com/en-us/azure/ai-foundry/foundry-models/concepts/models",
    defaultRegion: "Global Standard",
  },
} as const;

const GOOGLE_DOCS_OVERVIEW_ONLY = new Set([
  "gemini-3-pro-preview",
  "gemini-titanium",
]);

export function resolveModelDocsUrl(model: DirectModel): string {
  if (model.docs_url) return model.docs_url;
  const fallback = PROVIDER_META[model.provider].docsUrl;

  if (model.provider === "google") {
    if (GOOGLE_DOCS_OVERVIEW_ONLY.has(model.id) || !model.id.startsWith("gemini-")) {
      return fallback;
    }
    const slug = model.id.slice("gemini-".length).replace(/-preview$/, "");
    return `https://docs.cloud.google.com/gemini/platform/models/gemini/${slug}`;
  }

  if (model.provider === "openai") {
    return `https://developers.openai.com/api/docs/models/${deriveApiModelId(model)}`;
  }

  if (model.provider === "xai") {
    // xAI doc routes use dot minor versions (e.g. grok-4.7, grok-4.20-multi-agent).
    const slug = model.id.replace(/^(grok-\d+)-(\d+)/, "$1.$2");
    return `https://docs.grok.com/developers/models/${slug}`;
  }

  if (model.provider === "anthropic" && model.id.startsWith("claude-")) {
    const slug = model.id.slice("claude-".length);
    return `https://platform.claude.com/docs/en/models/${slug}/overview`;
  }

  return fallback;
}

export function deriveApiModelId(model: DirectModel): string {
  // Anthropic Messages API requires hyphenated version IDs (e.g. claude-sonnet-4-6), not OpenRouter dot slugs.
  if (model.provider === "anthropic") {
    return model.id;
  }
  if (model.openrouter_id) {
    return model.openrouter_id.split("/")[1] ?? model.id;
  }
  return model.id;
}

export function buildQuickstartSnippets(model: DirectModel): {
  curl: string;
  python: string;
} {
  const apiId = deriveApiModelId(model);
  if (model.provider === "anthropic") {
    return {
      curl: `curl https://api.anthropic.com/v1/messages \\
  -H "x-api-key: $ANTHROPIC_API_KEY" \\
  -H "anthropic-version: 2023-06-01" \\
  -H "content-type: application/json" \\
  -d '{"model":"${apiId}","max_tokens":1024,"messages":[{"role":"user","content":"Hello"}]}'`,
      python: `import anthropic

client = anthropic.Anthropic()
msg = client.messages.create(
    model="${apiId}",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello"}],
)
print(msg.content[0].text)`,
    };
  }
  if (model.provider === "openai") {
    return {
      curl: `curl https://api.openai.com/v1/responses \\
  -H "Authorization: Bearer $OPENAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"${apiId}","input":"Hello"}'`,
      python: `from openai import OpenAI

client = OpenAI()
resp = client.responses.create(
    model="${apiId}",
    input="Hello",
)
print(resp.output_text)`,
    };
  }
  if (model.provider === "google") {
    return {
      curl: `curl "https://aiplatform.googleapis.com/v1/projects/$GOOGLE_CLOUD_PROJECT/locations/global/publishers/google/models/${apiId}:generateContent" \\
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \\
  -H "Content-Type: application/json" \\
  -d '{"contents":[{"role":"user","parts":[{"text":"Hello"}]}]}'`,
      python: `from google import genai

client = genai.Client(vertexai=True, location="global")
resp = client.models.generate_content(
    model="${apiId}",
    contents="Hello",
)
print(resp.text)`,
    };
  }
  return {
    curl: `curl https://api.x.ai/v1/chat/completions \\
  -H "Authorization: Bearer $XAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"${apiId}","messages":[{"role":"user","content":"Hello"}]}'`,
    python: `import os
from openai import OpenAI

client = OpenAI(
    api_key=os.environ["XAI_API_KEY"],
    base_url="https://api.x.ai/v1",
)
resp = client.chat.completions.create(
    model="${apiId}",
    messages=[{"role": "user", "content": "Hello"}],
)
print(resp.choices[0].message.content)`,
  };
}

export function findSimilarPricedModels(
  target: DirectModel,
  candidates: readonly DirectModel[],
  limit = 4,
): DirectModel[] {
  const targetBlend = blended3to1(
    target.input_price_per_mtok,
    target.output_price_per_mtok,
  );
  return candidates
    .filter(m => m.id !== target.id)
    .map(m => ({
      model: m,
      diff: Math.abs(
        blended3to1(m.input_price_per_mtok, m.output_price_per_mtok) -
          targetBlend,
      ),
    }))
    .sort((a, b) => a.diff - b.diff)
    .slice(0, limit)
    .map(x => x.model);
}

export function findMatchingOpenModel(
  target: DirectModel,
  openModels: readonly OpenModel[],
): OpenModel | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const key = norm(target.name);
  return openModels.find(o => norm(o.name) === key) ?? null;
}
