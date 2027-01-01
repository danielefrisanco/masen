import { geoBounds } from "d3-geo";
import type { BBox } from "./types.js";

/**
 * Boxes of longitude and latitude, and the line where longitude starts again.
 *
 * A box that crosses 180° is written with its west greater than its east, which
 * is how `geoBounds` reports one and how a caller writes one. Comparing those
 * numbers as if they were on a ruler is the mistake this file exists to keep in
 * one place: the United States reaches past 180° through the Aleutians at 50m,
 * so its box runs from 172 to -67, and a plain `west <= east` test put it in no
 * box at all — a map of New York without the country, and a map of the country
 * without its lakes.
 */
export type Box = readonly [west: number, south: number, east: number, north: number];

export function boxOf(geometry: unknown): Box {
  const [[west, south], [east, north]] = geoBounds(geometry as never);
  return [west, south, east, north];
}

/** How far a box runs eastward from its west edge, in degrees. */
export function spanOf([west, , east]: Box): number {
  return east >= west ? east - west : east - west + 360;
}

/** Whether two boxes share any ground, on a globe rather than on a ruler. */
export function overlaps(a: Box, b: Box): boolean {
  if (a[1] > b[3] || a[3] < b[1]) return false;
  // Both unrolled eastward from their own west edge, then compared one turn
  // either way, because the two may have been unrolled from different turns.
  const [aEnd, bEnd] = [a[0] + spanOf(a), b[0] + spanOf(b)];
  return [-360, 0, 360].some((turn) => a[0] <= bEnd + turn && aEnd >= b[0] + turn);
}

/** One polygon of a country, with the box round it. */
export interface Piece {
  readonly box: Box;
  readonly geometry: unknown;
}

/**
 * A country's separate pieces, each with its own box.
 *
 * One box round all of them says very little: France's runs from Guadeloupe to
 * Réunion, so a box over Moscow was told it contained France.
 */
export function piecesOf(feature: unknown): readonly Piece[] {
  const geometry = (feature as { geometry?: { type?: string; coordinates?: unknown } }).geometry;
  if (geometry?.type !== "MultiPolygon" || !Array.isArray(geometry.coordinates)) {
    return [{ box: boxOf(feature), geometry: feature }];
  }
  return geometry.coordinates.map((coordinates) => {
    const polygon = { type: "Polygon", coordinates };
    return { box: boxOf(polygon), geometry: polygon };
  });
}

/** Whether a point falls in a box, edges included. */
export function holds(box: Box, [lon, lat]: readonly [number, number]): boolean {
  return overlaps([lon, lat, lon, lat], box);
}

/** Refuse a box that has no area, before it becomes a map of nothing. */
export function checkBBox(bbox: BBox): void {
  const [west, south, east, north] = bbox;
  if (![west, south, east, north].every(Number.isFinite)) {
    throw new Error("masen: bbox must be four numbers, [west, south, east, north]");
  }
  if (south < -90 || north > 90 || south >= north) {
    throw new Error(
      `masen: bbox latitudes must run from south to north between -90 and 90, got ${south} to ${north}`,
    );
  }
  if (west === east) throw new Error(`masen: bbox has no width, both sides are at ${west}`);
}

/** Degrees between the points along the top and bottom of a box. */
const STEP = 2;

/**
 * A box as a polygon whose top and bottom follow their parallels.
 *
 * Four corners are not enough. d3-geo joins two points by the shortest way over
 * the globe, which for the top of a box is an arc that bulges toward the pole,
 * and for a box wider than 180° is the *other* way round the world — so a box
 * from the Americas to India was framed by the Pacific.
 *
 * Wound so the box is the interior, not the rest of the planet: d3-geo reads a
 * ring by the right-hand rule on the sphere, and the other winding describes the
 * complement. Every bbox map was once framed to the entire planet that way —
 * loudly on the conics, which fit a world extent to a scale of zero and
 * projected every coordinate to NaN, and silently on the rest.
 */
export function boxPolygon(bbox: BBox): { type: "Polygon"; coordinates: [number, number][][] } {
  const [west, south, , north] = bbox;
  const span = spanOf(bbox);
  const steps = Math.ceil(span / STEP);
  const along = Array.from({ length: steps + 1 }, (_, i) => west + (span * i) / steps);
  const top = along.map((lon): [number, number] => [lon, north]);
  const bottom = along.map((lon): [number, number] => [lon, south]).reverse();
  return { type: "Polygon", coordinates: [[[west, south], ...top, ...bottom]] };
}
