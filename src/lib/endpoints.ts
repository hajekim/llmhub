import type { CspPrice, DirectModel, OpenModel } from "../schemas/pricing.ts";
import {
  blended3to1,
  CSP_PROVIDERS,
  FAMILY_LABELS,
  PROVIDER_LABELS,
  type CspProvider,
  type DirectProvider,
} from "./calc.ts";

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
    regionTier: "Direct Global endpoint",
    regionDocsUrl: "https://platform.claude.com/docs/en/models/overview",
    regionDocsLabel: "Anthropic Docs",
  },
  openai: {
    label: "OpenAI",
    docsUrl: "https://developers.openai.com/api/docs/models",
    pricingUrl: "https://developers.openai.com/api/docs/pricing",
    endpointUrl: "https://api.openai.com/v1/responses",
    authHeader: "Authorization: Bearer $OPENAI_API_KEY",
    regionTier: "Direct Global endpoint",
    regionDocsUrl: "https://developers.openai.com/api/docs/models",
    regionDocsLabel: "OpenAI Docs",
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
    pricingUrl: "https://docs.grok.com/developers/models",
    endpointUrl: "https://api.x.ai/v1/chat/completions",
    authHeader: "Authorization: Bearer $XAI_API_KEY",
    regionTier: "Direct Global endpoint",
    regionDocsUrl: "https://docs.grok.com/developers/models",
    regionDocsLabel: "xAI Docs",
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
    pricingUrl: "https://azure.microsoft.com/en-us/pricing/details/microsoft-foundry/",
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

export interface OpenCspOption {
  csp: CspProvider;
  entry: CspPrice;
  blended: number;
}

export function getOpenModelCspOptions(model: OpenModel): OpenCspOption[] {
  const options: OpenCspOption[] = [];
  for (const csp of CSP_PROVIDERS) {
    const entry = model[csp];
    if (!entry) continue;
    options.push({
      csp,
      entry,
      blended: blended3to1(entry.input, entry.output),
    });
  }
  return options.sort((a, b) => a.blended - b.blended);
}

export function buildOpenQuickstartSnippets(
  model: OpenModel,
  csp: CspProvider,
): { curl: string; python: string } {
  const entry = model[csp];
  const modelId = entry?.model_id ?? model.id;

  if (csp === "aws") {
    const region =
      entry?.regions?.find(r => r !== "us" && r !== "eu" && r !== "apac") ??
      "us-east-1";
    return {
      python: `import boto3

client = boto3.client("bedrock-runtime", region_name="${region}")
resp = client.converse(
    modelId="${modelId}",
    messages=[{"role": "user", "content": [{"text": "Hello"}]}],
)
print(resp["output"]["message"]["content"][0]["text"])`,
      curl: `curl "https://bedrock-runtime.${region}.amazonaws.com/model/${modelId}/converse" \\
  -H "Authorization: Bearer $AWS_BEARER_TOKEN_BEDROCK" \\
  -H "Content-Type: application/json" \\
  -d '{"messages":[{"role":"user","content":[{"text":"Hello"}]}]}'`,
    };
  }

  if (csp === "gcp") {
    const location = entry?.global_endpoint
      ? "global"
      : (entry?.regions?.find(r => r !== "us" && r !== "eu" && r !== "apac") ??
        "us-central1");
    const hostPrefix = location === "global" ? "" : `${location}-`;
    const baseUrl = entry?.endpoint_url
      ? entry.endpoint_url
          .replace("{REGION}-", hostPrefix)
          .replace("{REGION}", location)
          .replace("{PROJECT_ID}", "$GOOGLE_CLOUD_PROJECT")
      : `https://${hostPrefix}aiplatform.googleapis.com/v1/projects/$GOOGLE_CLOUD_PROJECT/locations/${location}/publishers/google/models/${modelId}`;
    const curlUrl = baseUrl.includes(":generateContent")
      ? baseUrl
      : `${baseUrl}:generateContent`;
    return {
      python: `from google import genai

client = genai.Client(vertexai=True, location="${location}")
resp = client.models.generate_content(
    model="${modelId}",
    contents="Hello",
)
print(resp.text)`,
      curl: `curl "${curlUrl}" \\
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \\
  -H "Content-Type: application/json" \\
  -d '{"contents":[{"role":"user","parts":[{"text":"Hello"}]}]}'`,
    };
  }

  return {
    python: `import os
from openai import OpenAI

client = OpenAI(
    api_key=os.environ["AZURE_AI_API_KEY"],
    base_url=f"https://{os.environ['AZURE_AI_RESOURCE']}.services.ai.azure.com/models",
)
resp = client.chat.completions.create(
    model="${modelId}",
    messages=[{"role": "user", "content": "Hello"}],
)
print(resp.choices[0].message.content)`,
    curl: `curl "https://$AZURE_AI_RESOURCE.services.ai.azure.com/models/chat/completions" \\
  -H "api-key: $AZURE_AI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"${modelId}","messages":[{"role":"user","content":"Hello"}]}'`,
  };
}

export interface SimilarModelCard {
  id: string;
  name: string;
  dotKey: string;
  subtitle: string;
  inputPrice: number;
  outputPrice: number;
  blended: number;
}

export function findSimilarCatalogModels(
  targetId: string,
  targetBlended: number,
  directModels: readonly DirectModel[],
  pureOpenModels: readonly OpenModel[],
  limit = 4,
): SimilarModelCard[] {
  const cards: SimilarModelCard[] = [];

  for (const m of directModels) {
    if (m.id === targetId) continue;
    cards.push({
      id: m.id,
      name: m.name,
      dotKey: m.provider,
      subtitle: PROVIDER_LABELS[m.provider],
      inputPrice: m.input_price_per_mtok,
      outputPrice: m.output_price_per_mtok,
      blended: blended3to1(m.input_price_per_mtok, m.output_price_per_mtok),
    });
  }

  for (const m of pureOpenModels) {
    if (m.id === targetId) continue;
    const csps = getOpenModelCspOptions(m);
    const best = csps[0];
    if (!best) continue;
    cards.push({
      id: m.id,
      name: m.name,
      dotKey: m.family,
      subtitle: `${FAMILY_LABELS[m.family]} · ${PROVIDER_LABELS[best.csp]}`,
      inputPrice: best.entry.input,
      outputPrice: best.entry.output,
      blended: best.blended,
    });
  }

  return cards
    .sort((a, b) => Math.abs(a.blended - targetBlended) - Math.abs(b.blended - targetBlended))
    .slice(0, limit);
}
