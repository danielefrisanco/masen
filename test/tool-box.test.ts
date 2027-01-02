import { describe, expect, it } from "vitest";
import { masen } from "../src/index.js";
import { boxInView, readBox, writeBox } from "../tool/src/box.js";

describe("a box written as a region", () => {
  it("reads four sides, and lets one cross the 180° line", () => {
    expect(readBox("93,3,118,24")).toEqual([93, 3, 118, 24]);
    expect(readBox("150, -30, -140, 25.5")).toEqual([150, -30, -140, 25.5]);
    expect(writeBox([150, -30, -140, 25.123456])).toBe("150,-30,-140,25.1235");
  });

  it("is null for anything the map could not be drawn from", () => {
    for (const region of [
      "world", "FR,DE,IT,ES", "1,2,3", "1,2,3,4,5", "93,,118,24", "93,24,118,3",
      "93,3,93,24", "200,3,118,24", "93,-90,118,24", "93,3,118,1e1", "NaN,3,118,24",
    ]) {
      expect(readBox(region), region).toBeNull();
    }
  });
});

describe("the box a map is showing", () => {
  const size = [960, 620] as const;

  it("is close to the one it was drawn from", async () => {
    for (const bbox of [[93, 3, 118, 24], [150, -30, -140, 25]] as const) {
      const map = await masen({ region: { bbox }, projection: "mercator", size });
      const seen = boxInView(map, size);
      expect(Math.abs(seen[1] - bbox[1])).toBeLessThan(3);
      expect(Math.abs(seen[3] - bbox[3])).toBeLessThan(3);
      expect(readBox(writeBox(seen))).toEqual(seen);
    }
  });

  it("is the whole world when the map's edge is in the picture, or there is no map", async () => {
    const map = await masen({ region: "world", projection: "orthographic", size });
    expect(boxInView(map, size)).toEqual([-180, -60, 180, 85]);
    expect(boxInView(null, size)).toEqual([-180, -60, 180, 85]);
  }, 20_000);
});
