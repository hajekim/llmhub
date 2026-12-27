export type RegionArea =
  | "Americas"
  | "Europe"
  | "Asia-Pacific"
  | "Middle East"
  | "Multi-Region";

export interface RegionMeta {
  code: string;
  label: string;
  area: RegionArea;
  lat: number;
  lon: number;
  isMultiRegion?: boolean;
}

// Canonical geo-coordinates for cloud regions across GCP, AWS Bedrock, and multi-region endpoints.
export const REGION_CATALOG: Record<string, RegionMeta> = {
  // Multi-region / Global
  global: { code: "global", label: "Global Endpoint", area: "Multi-Region", lat: 20, lon: 0, isMultiRegion: true },
  us: { code: "us", label: "US Multi-Region", area: "Americas", lat: 39.5, lon: -98.35, isMultiRegion: true },
  eu: { code: "eu", label: "EU Multi-Region", area: "Europe", lat: 50.1, lon: 8.68, isMultiRegion: true },
  apac: { code: "apac", label: "APAC Multi-Region", area: "Asia-Pacific", lat: 22.3, lon: 114.2, isMultiRegion: true },

  // GCP Americas
  "us-central1": { code: "us-central1", label: "Iowa", area: "Americas", lat: 41.26, lon: -95.86 },
  "us-east1": { code: "us-east1", label: "South Carolina", area: "Americas", lat: 33.19, lon: -80.01 },
  "us-east4": { code: "us-east4", label: "Northern Virginia", area: "Americas", lat: 39.04, lon: -77.49 },
  "us-east5": { code: "us-east5", label: "Columbus", area: "Americas", lat: 39.96, lon: -82.99 },
  "us-south1": { code: "us-south1", label: "Dallas", area: "Americas", lat: 32.78, lon: -96.8 },
  "us-west1": { code: "us-west1", label: "Oregon", area: "Americas", lat: 45.59, lon: -121.18 },
  "us-west4": { code: "us-west4", label: "Las Vegas", area: "Americas", lat: 36.17, lon: -115.14 },
  "northamerica-northeast1": { code: "northamerica-northeast1", label: "Montreal", area: "Americas", lat: 45.5, lon: -73.57 },
  "southamerica-east1": { code: "southamerica-east1", label: "Sao Paulo", area: "Americas", lat: -23.55, lon: -46.63 },

  // GCP Europe
  "europe-west1": { code: "europe-west1", label: "Belgium", area: "Europe", lat: 50.45, lon: 3.82 },
  "europe-west2": { code: "europe-west2", label: "London", area: "Europe", lat: 51.51, lon: -0.13 },
  "europe-west3": { code: "europe-west3", label: "Frankfurt", area: "Europe", lat: 50.11, lon: 8.68 },
  "europe-west4": { code: "europe-west4", label: "Netherlands", area: "Europe", lat: 53.44, lon: 6.84 },
  "europe-west6": { code: "europe-west6", label: "Zurich", area: "Europe", lat: 47.37, lon: 8.54 },
  "europe-west8": { code: "europe-west8", label: "Milan", area: "Europe", lat: 45.46, lon: 9.19 },
  "europe-west9": { code: "europe-west9", label: "Paris", area: "Europe", lat: 48.86, lon: 2.35 },
  "europe-north1": { code: "europe-north1", label: "Finland", area: "Europe", lat: 60.57, lon: 27.19 },
  "europe-central2": { code: "europe-central2", label: "Warsaw", area: "Europe", lat: 52.23, lon: 21.01 },
  "europe-southwest1": { code: "europe-southwest1", label: "Madrid", area: "Europe", lat: 40.42, lon: -3.7 },

  // GCP Asia-Pacific
  "asia-east1": { code: "asia-east1", label: "Taiwan", area: "Asia-Pacific", lat: 24.05, lon: 120.52 },
  "asia-east2": { code: "asia-east2", label: "Hong Kong", area: "Asia-Pacific", lat: 22.32, lon: 114.17 },
  "asia-northeast1": { code: "asia-northeast1", label: "Tokyo", area: "Asia-Pacific", lat: 35.68, lon: 139.69 },
  "asia-northeast3": { code: "asia-northeast3", label: "Seoul", area: "Asia-Pacific", lat: 37.57, lon: 126.98 },
  "asia-south1": { code: "asia-south1", label: "Mumbai", area: "Asia-Pacific", lat: 19.08, lon: 72.88 },
  "asia-southeast1": { code: "asia-southeast1", label: "Singapore", area: "Asia-Pacific", lat: 1.35, lon: 103.82 },
  "australia-southeast1": { code: "australia-southeast1", label: "Sydney", area: "Asia-Pacific", lat: -33.87, lon: 151.21 },

  // GCP Middle East
  "me-west1": { code: "me-west1", label: "Tel Aviv", area: "Middle East", lat: 32.09, lon: 34.78 },
  "me-central1": { code: "me-central1", label: "Doha", area: "Middle East", lat: 25.29, lon: 51.53 },
  "me-central2": { code: "me-central2", label: "Dammam", area: "Middle East", lat: 26.43, lon: 50.1 },

  // AWS Bedrock Americas
  "us-east-1": { code: "us-east-1", label: "N. Virginia", area: "Americas", lat: 38.95, lon: -77.45 },
  "us-east-2": { code: "us-east-2", label: "Ohio", area: "Americas", lat: 40.0, lon: -83.0 },
  "us-west-2": { code: "us-west-2", label: "Oregon", area: "Americas", lat: 45.84, lon: -119.7 },
  "ca-central-1": { code: "ca-central-1", label: "Montreal", area: "Americas", lat: 45.5, lon: -73.57 },
  "sa-east-1": { code: "sa-east-1", label: "Sao Paulo", area: "Americas", lat: -23.55, lon: -46.63 },

  // AWS Bedrock Europe
  "eu-west-1": { code: "eu-west-1", label: "Ireland", area: "Europe", lat: 53.35, lon: -6.26 },
  "eu-west-2": { code: "eu-west-2", label: "London", area: "Europe", lat: 51.51, lon: -0.13 },
  "eu-west-3": { code: "eu-west-3", label: "Paris", area: "Europe", lat: 48.86, lon: 2.35 },
  "eu-central-1": { code: "eu-central-1", label: "Frankfurt", area: "Europe", lat: 50.11, lon: 8.68 },
  "eu-north-1": { code: "eu-north-1", label: "Stockholm", area: "Europe", lat: 59.33, lon: 18.07 },
  "eu-south-1": { code: "eu-south-1", label: "Milan", area: "Europe", lat: 45.46, lon: 9.19 },
  "eu-south-2": { code: "eu-south-2", label: "Spain", area: "Europe", lat: 40.42, lon: -3.7 },

  // AWS Bedrock Asia-Pacific & Middle East
  "ap-northeast-1": { code: "ap-northeast-1", label: "Tokyo", area: "Asia-Pacific", lat: 35.68, lon: 139.69 },
  "ap-northeast-2": { code: "ap-northeast-2", label: "Seoul", area: "Asia-Pacific", lat: 37.57, lon: 126.98 },
  "ap-northeast-3": { code: "ap-northeast-3", label: "Osaka", area: "Asia-Pacific", lat: 34.69, lon: 135.5 },
  "ap-south-1": { code: "ap-south-1", label: "Mumbai", area: "Asia-Pacific", lat: 19.08, lon: 72.88 },
  "ap-south-2": { code: "ap-south-2", label: "Hyderabad", area: "Asia-Pacific", lat: 17.39, lon: 78.49 },
  "ap-southeast-1": { code: "ap-southeast-1", label: "Singapore", area: "Asia-Pacific", lat: 1.35, lon: 103.82 },
  "ap-southeast-2": { code: "ap-southeast-2", label: "Sydney", area: "Asia-Pacific", lat: -33.87, lon: 151.21 },
  "ap-southeast-3": { code: "ap-southeast-3", label: "Jakarta", area: "Asia-Pacific", lat: -6.21, lon: 106.85 },
  "ap-east-1": { code: "ap-east-1", label: "Hong Kong", area: "Asia-Pacific", lat: 22.32, lon: 114.17 },
  "me-central-1": { code: "me-central-1", label: "UAE", area: "Middle East", lat: 24.45, lon: 54.38 },
};

export function lookupRegion(code: string): RegionMeta | null {
  return REGION_CATALOG[code.toLowerCase()] ?? null;
}

export const WORLD_MAP_BOUNDS = {
  width: 960,
  height: 440,
  minLat: -58,
  maxLat: 82,
} as const;

// Equirectangular projection cropped to habitable latitudes [-58, 82] so continents fill the SVG cleanly.
export function projectMapPoint(
  lat: number,
  lon: number,
  width = WORLD_MAP_BOUNDS.width,
  height = WORLD_MAP_BOUNDS.height,
): { x: number; y: number } {
  const clampedLat = Math.max(WORLD_MAP_BOUNDS.minLat, Math.min(WORLD_MAP_BOUNDS.maxLat, lat));
  const x = ((lon + 180) / 360) * width;
  const y =
    ((WORLD_MAP_BOUNDS.maxLat - clampedLat) /
      (WORLD_MAP_BOUNDS.maxLat - WORLD_MAP_BOUNDS.minLat)) *
    height;
  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
  };
}

// Legacy full-globe equirectangular projection kept for backward compatibility.
export function projectLatLon(
  lat: number,
  lon: number,
  width = 800,
  height = 400,
): { x: number; y: number } {
  const x = ((lon + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
  };
}
