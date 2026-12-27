import fs from "node:fs";
import { createRequire } from "node:module";
import { feature, merge } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import { projectMapPoint, WORLD_MAP_BOUNDS } from "./regions.ts";

const require = createRequire(import.meta.url);

export type MultiRegionKey = "us" | "eu" | "apac";

const MULTI_REGION_ISO: Record<MultiRegionKey, ReadonlySet<string>> = {
  us: new Set(["840"]),
  eu: new Set([
    "040", "056", "100", "191", "196", "203", "208", "233", "246", "250",
    "276", "300", "348", "372", "380", "428", "440", "442", "528", "616",
    "620", "642", "703", "705", "724", "752",
  ]),
  apac: new Set([
    "036", "158", "356", "360", "392", "410", "458", "554", "608", "704", "764",
  ]),
};

let cachedLandPath: string | null = null;
let cachedMultiRegionPaths: Record<MultiRegionKey, string> | null = null;

function ringToSvgPath(ring: number[][]): string {
  // Skip Antarctica rings entirely below habitable latitude crop.
  const maxLat = ring.reduce((acc, pt) => (pt[1] > acc ? pt[1] : acc), -90);
  if (maxLat < WORLD_MAP_BOUNDS.minLat) return "";

  const segments: string[] = [];
  let prevLon: number | null = null;
  let prevX: number | null = null;
  let prevY: number | null = null;

  for (const [lon, lat] of ring) {
    const raw = projectMapPoint(lat, lon);
    const x = Math.round(raw.x);
    const y = Math.round(raw.y);
    // Drop near-duplicate adjacent vertices (< 2px) to keep static HTML lean while preserving crisp coastlines.
    if (
      prevX !== null &&
      prevY !== null &&
      Math.abs(x - prevX) < 2 &&
      Math.abs(y - prevY) < 2
    ) {
      continue;
    }
    const isAntimeridianJump = prevLon !== null && Math.abs(lon - prevLon) > 180;
    const cmd = segments.length === 0 || isAntimeridianJump ? "M" : "L";
    segments.push(`${cmd}${x},${y}`);
    prevLon = lon;
    prevX = x;
    prevY = y;
  }

  if (segments.length < 3) return "";
  return `${segments.join("")}Z`;
}

// Build-time Natural Earth 110m landmass path generator (0 client JS, 0 external CDN).
export function getWorldLandPath(): string {
  if (cachedLandPath !== null) return cachedLandPath;

  const landPath = require.resolve("world-atlas/land-110m.json");
  const topology = JSON.parse(fs.readFileSync(landPath, "utf-8")) as Topology<{
    land: GeometryCollection;
  }>;
  const geo = feature(topology, topology.objects.land);

  const parts: string[] = [];
  const features = geo.type === "FeatureCollection" ? geo.features : [geo];
  for (const feat of features) {
    if (feat.type !== "Feature") continue;
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon") {
      for (const ring of geom.coordinates) {
        const d = ringToSvgPath(ring);
        if (d) parts.push(d);
      }
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        for (const ring of poly) {
          const d = ringToSvgPath(ring);
          if (d) parts.push(d);
        }
      }
    }
  }

  cachedLandPath = parts.join(" ");
  return cachedLandPath;
}

// Build-time Natural Earth 110m merged polygons for multi-region scopes (us, eu, apac).
export function getMultiRegionPaths(): Record<MultiRegionKey, string> {
  if (cachedMultiRegionPaths !== null) return cachedMultiRegionPaths;

  const countriesPath = require.resolve("world-atlas/countries-110m.json");
  const topology = JSON.parse(fs.readFileSync(countriesPath, "utf-8")) as Topology<{
    countries: GeometryCollection;
  }>;
  const geoms = topology.objects.countries.geometries;

  const out = {} as Record<MultiRegionKey, string>;
  for (const key of ["us", "eu", "apac"] as const) {
    const ids = MULTI_REGION_ISO[key];
    const matched = geoms.filter(g => typeof g.id === "string" && ids.has(g.id));
    const merged = merge(topology, matched as Parameters<typeof merge>[1]);
    const parts: string[] = [];
    for (const poly of merged.coordinates) {
      for (const ring of poly) {
        const d = ringToSvgPath(ring);
        if (d) parts.push(d);
      }
    }
    out[key] = parts.join(" ");
  }

  cachedMultiRegionPaths = out;
  return cachedMultiRegionPaths;
}
