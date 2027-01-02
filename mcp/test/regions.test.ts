import { PROJECTION_NAMES, REGION_PRESET_NAMES } from "masen-map";
import { describe, expect, it } from "vitest";
import { draw } from "../src/draw.js";
import { lookAt } from "./picture.js";

describe("every region", () => {
  it.each(REGION_PRESET_NAMES)("%s has something to see on every projection", async (region) => {
    for (const projection of PROJECTION_NAMES) {
      const { svg } = await draw({ region, projection, detail: "110m", size: [300, 300] });
      expect(svg, projection).not.toMatch(/NaN|undefined|Infinity/);
      expect(lookAt(svg, 150).colours, projection).toBeGreaterThan(2);
    }
  }, 30_000);
});

describe("a box", () => {
  // From a continent down to a few streets, on land and at sea.
  it.each([30, 10, 1, 0.1, 0.01, 0.0001])("%s degrees wide is a picture, or is said to have no country", async (wide) => {
    for (const [west, south] of [[10, 40], [11, 43], [179.5, -17], [-70, -50]] as const) {
      const bbox = [west, south, Math.min(west + wide, 180), south + wide] as const;
      const colours = await draw({ region: { bbox }, graticule: true, terrain: true }).then(
        ({ svg }) => lookAt(svg, 150).colours,
        (error: Error) => error.message,
      );
      if (typeof colours === "number") expect(colours).toBeGreaterThan(0);
      else expect(colours).toMatch(/resolved to no countries/);
    }
  }, 30_000);
});
