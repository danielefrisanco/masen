import { describe, expect, it } from "vitest";
import { SURROUNDS, masen, type MapOptions } from "../src/index.js";

/**
 * What is outside the world, on a frame that shows its edge.
 *
 * The ground is the canvas with the world cut out of it, so the claims worth
 * testing are where it is and is not, not what its path data looks like.
 */

const GLOBE = {
  region: "world",
  projection: "orthographic",
  detail: "110m",
  size: [900, 600],
} as const satisfies MapOptions;

const draw = (options: Partial<MapOptions> = {}) => masen({ ...GLOBE, ...options } as MapOptions);

/** Every ring of a path made of straight lines, as points. */
function rings(d: string): [number, number][][] {
  let at: [number, number] = [0, 0];
  const out: [number, number][][] = [];
  for (const [, letter, rest] of d.matchAll(/([MLHVZ])([^MLHVZ]*)/g)) {
    const n = (rest!.match(/-?[\d.]+/g) ?? []).map(Number);
    if (letter === "Z") continue;
    if (letter === "H") at = [n[0]!, at[1]];
    else if (letter === "V") at = [at[0], n[0]!];
    else at = [n[0]!, n[1]!];
    if (letter === "M") out.push([]);
    out.at(-1)!.push(at);
    // `M` and `L` may carry more than one pair.
    for (let i = 2; i + 1 < n.length; i += 2) out.at(-1)!.push((at = [n[i]!, n[i + 1]!]));
  }
  return out;
}

/** Whether the even-odd rule paints this pixel. */
function painted(d: string, [x, y]: readonly [number, number]): boolean {
  let inside = false;
  for (const ring of rings(d)) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

const ground = (svg: string) => /<path class="mp-surround"[^>]* d="([^"]+)"/.exec(svg)?.[1];
const kind = (svg: string) => /<path class="mp-surround" data-kind="([^"]+)"/.exec(svg)?.[1];

describe("outside the world", () => {
  it("is painted lighter by default, and darker when asked", async () => {
    expect(kind((await draw()).svg)).toBe("lighter");
    expect(kind((await draw({ surround: "lighter" })).svg)).toBe("lighter");
    expect(kind((await draw({ surround: "darker" })).svg)).toBe("darker");
  });

  it("covers exactly what the map says is nowhere", async () => {
    for (const projection of ["orthographic", "equal-earth", "mercator", "albers"] as const) {
      const map = await draw({ projection });
      const d = ground(map.svg);
      expect(d, projection).toBeDefined();
      const count = { on: 0, off: 0 };
      for (let x = 5; x < 900; x += 35) {
        for (let y = 5; y < 600; y += 35) {
          const nowhere = map.invert([x, y]) === null;
          // A curve is drawn in straight pieces, up to 0.7 units off the truth,
          // so a pixel right at the edge may honestly go either way.
          const near = [[-3, 0], [3, 0], [0, -3], [0, 3]] as const;
          if (near.some(([i, j]) => (map.invert([x + i, y + j]) === null) !== nowhere)) continue;
          // Mercator runs on past the pole's edge, where there is no sea either.
          if (projection === "mercator" && !nowhere) {
            if (Math.abs(map.invert([x, y])![1]) > 85) continue;
          }
          count[nowhere ? "off" : "on"] += 1;
          expect(painted(d!, [x, y]), `${projection} at ${x},${y}`).toBe(nowhere);
        }
      }
      expect(count.on, projection).toBeGreaterThan(20);
      expect(count.off, projection).toBeGreaterThan(10);
    }
  });

  it("can be a line round the world instead, over the land and under the names", async () => {
    const { svg } = await draw({ surround: "outline" });
    expect(svg).not.toContain('class="mp-surround"');
    expect(svg.match(/class="mp-outline"/g)).toHaveLength(1);
    const line = svg.indexOf('class="mp-outline"');
    expect(line).toBeGreaterThan(svg.lastIndexOf('class="mp-country"'));
    expect(line).toBeLessThan(svg.indexOf('class="mp-label"'));
  });

  it("is not drawn where the map has no edge in the frame", async () => {
    for (const surround of SURROUNDS) {
      for (const options of [
        { region: "west-europe", projection: "conic-conformal" },
        { region: ["IT"], projection: "orthographic" },
        { region: "africa", projection: "equal-earth" },
        // A conic leaves a gap past the pole, and this frame has some of it.
        { region: "north-america", projection: "albers", size: [1100, 900] },
      ] as const) {
        const { svg } = await draw({ ...options, surround });
        expect(svg, `${surround} on ${options.region}`).not.toMatch(/class="mp-(surround|outline)"/);
      }
    }
  });

  it("needs no sea, and leaves the background as it was", async () => {
    for (const sea of [true, false]) {
      const { svg } = await draw({ sea });
      expect(kind(svg)).toBe("lighter");
      expect(svg).toContain('<rect class="mp-bg" x="0" y="0" width="900" height="600" fill="none"/>');
    }
  });

  it("refuses a choice that does not exist, even where it would draw nothing", async () => {
    await expect(draw({ surround: "brighter" as never })).rejects.toThrow(/surround "brighter"/);
    await expect(
      masen({ region: ["IT"], detail: "110m", surround: "brighter" as never }),
    ).rejects.toThrow(/lighter, darker, outline/);
  });
});
