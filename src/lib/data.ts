import rawPrices from "../../prices.json";
import rawOpen from "../../open-models.json";
import {
  OpenModelsFileSchema,
  PricesFileSchema,
  type DirectModel,
  type OpenModel,
} from "../schemas/pricing.ts";
import { isModelRetired } from "./calc.ts";

export type SlimDirectModel = Omit<
  DirectModel,
  | "description"
  | "input_modalities"
  | "knowledge_cutoff"
  | "docs_url"
  | "zdr"
  | "regions"
  | "global_endpoint"
  | "csp_deployments"
>;

export interface LoadedCatalog {
  apiLastUpdated: string;
  openLastUpdated: string;
  activeDirectModels: DirectModel[];
  slimDirectModels: SlimDirectModel[];
  allDirectModels: DirectModel[];
  activeOpenModels: OpenModel[];
  pureOpenModels: OpenModel[];
}

export function loadCatalog(): LoadedCatalog {
  const prices = PricesFileSchema.parse(rawPrices);
  const open = OpenModelsFileSchema.parse(rawOpen);

  const activeDirectModels = prices.models.filter(m => !isModelRetired(m));
  const activeDirectIds = new Set(activeDirectModels.map(m => m.id));
  const slimDirectModels: SlimDirectModel[] = activeDirectModels.map(
    ({
      description: _d,
      input_modalities: _m,
      knowledge_cutoff: _k,
      docs_url: _u,
      zdr: _z,
      regions: _r,
      global_endpoint: _g,
      csp_deployments: _c,
      ...rest
    }) => rest,
  );
  const activeOpenModels = open.models.filter(m => !m.deprecated);
  const pureOpenModels = activeOpenModels.filter(m => !activeDirectIds.has(m.id));

  return {
    apiLastUpdated: prices.last_updated.slice(0, 10),
    openLastUpdated: open.last_updated.slice(0, 10),
    activeDirectModels,
    slimDirectModels,
    allDirectModels: prices.models,
    activeOpenModels,
    pureOpenModels,
  };
}
