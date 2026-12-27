import { z } from "zod";

export const LongContextSchema = z
  .object({
    threshold_tokens: z.number().int().positive(),
    input_price_per_mtok: z.number().nonnegative(),
    output_price_per_mtok: z.number().nonnegative(),
    cache_read_price_per_mtok: z.number().nonnegative().optional(),
  })
  .refine(lc => lc.output_price_per_mtok >= lc.input_price_per_mtok, {
    message: "long_context.output_price_per_mtok must be >= input_price_per_mtok",
  })
  .refine(
    lc =>
      lc.cache_read_price_per_mtok === undefined ||
      lc.cache_read_price_per_mtok <= lc.input_price_per_mtok,
    { message: "long_context.cache_read_price_per_mtok must be <= input_price_per_mtok" },
  );

const HttpsUrlSchema = z.string().url().refine(u => u.startsWith("https://"), {
  message: "URL must start with https://",
});

export const ZdrInfoSchema = z.object({
  status: z.enum(["supported", "enterprise_only", "unsupported", "unknown"]),
  policy_url: HttpsUrlSchema,
  note: z.string().min(1),
});

export const CspDeploymentSchema = z.object({
  provider: z.enum(["aws", "gcp", "azure"]),
  model_id: z.string().min(1),
  endpoint_url: z.string().min(1),
  docs_url: HttpsUrlSchema,
  regions: z.array(z.string().min(1)).default([]),
  global_endpoint: z.boolean().default(false),
  zdr: ZdrInfoSchema,
});

export const DirectModelSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    provider: z.enum(["anthropic", "openai", "google", "xai"]),
    input_price_per_mtok: z.number().nonnegative(),
    output_price_per_mtok: z.number().nonnegative(),
    cache_read_price_per_mtok: z.number().nonnegative().optional(),
    deprecated: z.boolean().default(false),
    openrouter_id: z.string().min(1).optional(),
    shutdown_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    max_context_tokens: z.number().int().positive().optional(),
    description: z.string().optional(),
    input_modalities: z.array(z.string()).optional(),
    knowledge_cutoff: z.string().optional(),
    docs_url: HttpsUrlSchema.optional(),
    zdr: ZdrInfoSchema.optional(),
    regions: z.array(z.string().min(1)).optional(),
    global_endpoint: z.boolean().optional(),
    csp_deployments: z.array(CspDeploymentSchema).optional(),
    long_context: LongContextSchema.optional(),
  })
  .refine(m => m.output_price_per_mtok >= m.input_price_per_mtok, {
    message: "output_price_per_mtok must be >= input_price_per_mtok",
  })
  .refine(
    m =>
      m.cache_read_price_per_mtok == null ||
      m.cache_read_price_per_mtok <= m.input_price_per_mtok,
    { message: "cache_read_price_per_mtok must be <= input_price_per_mtok" },
  );

export const PricesFileSchema = z
  .object({
    last_updated: z.string().min(1),
    models: z.array(DirectModelSchema),
  })
  .refine(
    f => new Set(f.models.map(m => m.id)).size === f.models.length,
    { message: "Duplicate model id in prices.json" },
  );

export const CspPriceSchema = z
  .object({
    input: z.number().nonnegative(),
    output: z.number().nonnegative(),
    note: z.string().optional(),
    model_id: z.string().min(1).optional(),
    endpoint_url: z
      .string()
      .min(1)
      .refine(u => u.startsWith("https://"), {
        message: "endpoint_url must start with https://",
      })
      .optional(),
    docs_url: HttpsUrlSchema.optional(),
    global_endpoint: z.boolean().optional(),
    regions: z.array(z.string().min(1)).optional(),
    zdr: ZdrInfoSchema.optional(),
  })
  .refine(c => c.output >= c.input, {
    message: "CSP output price must be >= input price",
  });

export const OpenModelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  family: z.enum(["meta", "mistral", "deepseek", "qwen", "gemma", "grok"]),
  deprecated: z.boolean().optional(),
  license: z.string().min(1).optional(),
  architecture: z.string().min(1).optional(),
  modalities: z.array(z.string().min(1)).optional(),
  max_context_tokens: z.number().int().positive().optional(),
  description: z.string().min(1).optional(),
  docs_url: HttpsUrlSchema.optional(),
  aws: CspPriceSchema.nullable(),
  gcp: CspPriceSchema.nullable(),
  azure: CspPriceSchema.nullable(),
});

export const OpenModelsFileSchema = z
  .object({
    last_updated: z.string().min(1),
    sources: z.record(z.string()).optional(),
    notes: z.record(z.string()).optional(),
    models: z.array(OpenModelSchema),
  })
  .refine(
    f => new Set(f.models.map(m => m.id)).size === f.models.length,
    { message: "Duplicate model id in open-models.json" },
  );

export type LongContext = z.infer<typeof LongContextSchema>;
export type ZdrInfo = z.infer<typeof ZdrInfoSchema>;
export type CspDeployment = z.infer<typeof CspDeploymentSchema>;
export type DirectModel = z.infer<typeof DirectModelSchema>;
export type PricesFile = z.infer<typeof PricesFileSchema>;
export type CspPrice = z.infer<typeof CspPriceSchema>;
export type OpenModel = z.infer<typeof OpenModelSchema>;
export type OpenModelsFile = z.infer<typeof OpenModelsFileSchema>;
