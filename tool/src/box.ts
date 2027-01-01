import type { BBox, MapResult, Size } from "../../src/index.js";

/**
 * A region that is a rectangle: four numbers, west, south, east and north.
 *
 * Written in the config and the link as `93,3,118,24`, beside the other two
 * forms a region takes there — a preset's name and a list of codes — and never
 * mistakable for either, because neither of those holds a digit.
 *
 * Free of the DOM, like `export.ts`, so a test can reach it.
 */

/**
 * How near a pole a side may go. The same limit the Weather tab has, and for
 * the same reason: Mercator puts the pole itself at infinity.
 */
export const LIMIT = 85;

/** The least a box may measure from south to north, in degrees. */
export const THINNEST = 0.05;

/** The whole world, for a box that starts from a map showing its edge. */
const WORLD: BBox = [-180, -60, 180, LIMIT];

/**
 * A region string as a box, or `null` if it is not one that can be drawn.
 *
 * West may be greater than east: that is a box across the 180° line.
 */
export function readBox(region: string): BBox | null {
  const parts = region.split(",").map((part) => part.trim());
  // Checked as text first, because `Number("")` is zero and not a mistake.
  if (parts.length !== 4 || !parts.every((part) => /^-?\d+(\.\d+)?$/.test(part))) return null;
  const [west, south, east, north] = parts.map(Number) as [number, number, number, number];
  if (Math.abs(west) > 180 || Math.abs(east) > 180 || west === east) return null;
  if (south < -LIMIT || north > LIMIT || north - south < THINNEST - 1e-9) return null;
  return [west, south, east, north];
}

/** Four places is about eleven metres, which is what a mark is kept to. */
export function writeBox(box: BBox): string {
  return box.map((side) => String(Number(side.toFixed(4)))).join(",");
}

/**
 * The box a map is showing, for a new one to start from.
 *
 * Measured at the middle of each side of the canvas rather than at its corners:
 * a conic's corners reach far past the region it was fitted to, and a box round
 * them would zoom the map out the moment it was chosen.
 */
export function boxInView(map: Pick<MapResult, "invert"> | null, [width, height]: Size): BBox {
  const west = map?.invert([0, height / 2]);
  const east = map?.invert([width, height / 2]);
  const north = map?.invert([width / 2, 0]);
  const south = map?.invert([width / 2, height]);
  // A side that is nowhere is a map whose world ends inside the canvas.
  if (!west || !east || !north || !south) return WORLD;
  const places = north[1] - south[1] > 2 ? 1 : 3;
  const tidy = (value: number): number => Number(value.toFixed(places));
  const held = (value: number): number => Math.min(LIMIT, Math.max(-LIMIT, tidy(value)));
  const box: BBox = [tidy(west[0]), held(south[1]), tidy(east[0]), held(north[1])];
  return readBox(writeBox(box)) ?? WORLD;
}
