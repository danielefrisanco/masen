import { describe, expect, it } from "vitest";
import { masen, PROJECTION_NAMES, type BBox, type MapOptions } from "../src/index.js";
import { overlaps, spanOf } from "../src/boxes.js";

/**
 * Boxes on a globe, where longitude starts again at 180°.
 *
 * A country that crosses that line has a box whose west is greater than its
 * east, and comparing the two as plain numbers finds it nowhere. The coarse tier
 * hides most of it — only Russia and Fiji cross there — while at 50m the
 * Aleutians take the whole United States across.
 */
const countries = (svg: string): string[] =>
  [...svg.matchAll(/<path class="mp-country[^"]*" data-iso="([^"]+)"/g)].map((m) => m[1] as string);

const draw = (bbox: BBox, more: Partial<MapOptions> = {}) =>
  masen({ projection: "mercator", detail: "110m", size: [960, 620], ...more, region: { bbox } });

describe("two boxes", () => {
  it("meet across the 180° line, from either side", () => {
    const alaska = [172, 51, -130, 71] as const;
    expect(overlaps(alaska, [-160, 55, -150, 65])).toBe(true);
    expect(overlaps([-160, 55, -150, 65], alaska)).toBe(true);
    expect(overlaps(alaska, [175, 50, 179, 60])).toBe(true);
    expect(overlaps(alaska, [0, 50, 20, 60])).toBe(false);
    expect(overlaps(alaska, [-160, 0, -150, 10])).toBe(false);
    expect(overlaps([170, 0, 180, 10], [-180, 0, -170, 10])).toBe(true);
  });

  it("are as wide as they are, not as their numbers subtract", () => {
    expect(spanOf([150, 0, -140, 1])).toBe(70);
    expect(spanOf([-180, 0, 180, 1])).toBe(360);
  });
});

describe("a box finds the countries in it", () => {
  it("when they cross the 180° line", async () => {
    expect(countries((await draw([120, 35, 150, 55])).svg)).toContain("RU");
    expect(countries((await draw([-80, 36, -68, 46], { detail: "50m" })).svg)).toContain("US");
    expect(countries((await draw([165, -48, 179, -33], { detail: "50m" })).svg)).toContain("NZ");
  });

  it("and not one whose far-off islands merely surround it", async () => {
    // France reaches from Guadeloupe to Réunion and beyond, and Moscow is
    // inside a single box drawn round all of that.
    expect(countries((await draw([30, 50, 45, 60], { detail: "50m" })).svg)).not.toContain("FR");
  });

  it("when the box crosses the line itself", async () => {
    const map = await draw([150, -30, -140, 25]);
    expect(countries(map.svg)).toEqual(expect.arrayContaining(["AU", "FJ", "PG"]));
    // The middle of the box, 185° east, is the middle of the canvas.
    expect((map.project([-175, 0]) as [number, number])[0]).toBeCloseTo(480, 0);
  });
});

describe("a box fills the canvas", () => {
  it("when it is more than half the world wide", async () => {
    for (const bbox of [[-100, -40, 100, 60], [60, -60, -60, 60]] as const) {
      const map = await draw(bbox, { projection: "equal-earth" });
      const [left] = map.project([bbox[0], 0]) as [number, number];
      const [right] = map.project([bbox[2], 0]) as [number, number];
      expect(right - left, `${bbox}`).toBeGreaterThan(960 * 0.85);
    }
  });

  it("to the parallels it names, and no further", async () => {
    const map = await draw([93, 3, 118, 24], { padding: 24 });
    expect((map.project([105, 24]) as [number, number])[1]).toBeCloseTo(24, 0);
    expect((map.project([105, 3]) as [number, number])[1]).toBeCloseTo(596, 0);
  });

  it.each(PROJECTION_NAMES)("from pole to pole under %s, with real numbers", async (projection) => {
    const map = await draw([-180, -85, 180, 85], { projection });
    expect(map.svg).not.toMatch(/NaN|Infinity/);
    expect(map.project([0, 0])).not.toBeNull();
  });
});

it("refuses a box with no area", async () => {
  await expect(draw([10, 50, 20, 40])).rejects.toThrow(/south to north/);
  await expect(draw([10, 40, 10, 50])).rejects.toThrow(/no width/);
  await expect(draw([10, 40, Number.NaN, 50])).rejects.toThrow(/four numbers/);
});

it("keeps the lakes and rivers of a country that crosses the line", async () => {
  for (const [region, detail] of [["US", "50m"], ["RU", "110m"]] as const) {
    const { svg } = await masen({ region: [region], detail, projection: "mercator" });
    expect(svg, `${region} at ${detail}`).toContain('<path class="mp-water" data-kind="lake"');
    expect(svg, `${region} at ${detail}`).toContain('<path class="mp-water" data-kind="river"');
  }
});
