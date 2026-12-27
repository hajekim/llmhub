import fs from "node:fs";
import { createRequire } from "node:module";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import { projectMapPoint, WORLD_MAP_BOUNDS } from "./regions.ts";

const require = createRequire(import.meta.url);

let cachedLandPath: string | null = null;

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
