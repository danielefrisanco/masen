import { describe, expect, it } from "vitest";
import { FRONT_KINDS, masen, type Front, type MapOptions, type MapResult, type Position } from "../src/index.js";

/**
 * Fronts, tested by what they claim about the ground.
 *
 * A front says two things: where it is, and which way it is going. The first is
 * the line, which has to pass through every place it was given. The second is
 * the side its marks stand on, and a mark on the wrong side is a front moving
 * backwards, on a map that looks finished. So the marks are read back off the
 * drawing and checked against the line they stand on.
 */

type XY = [number, number];

interface Pip {
  kind: string;
  shape: "triangle" | "half-circle";
  /** The two feet, in the order the line runs, and the middle of the mark's far edge. */
  a: XY;
  b: XY;
  tip: XY;
}

interface Drawn {
  kind: string;
  lines: { kind: string; points: XY[] }[];
  pips: Pip[];
}

const numbers = (d: string): number[] => (d.match(/-?[\d.]+/g) ?? []).map(Number);

function read(svg: string): Drawn[] {
  return [...svg.matchAll(/<g class="mp-front" data-kind="(\w+)"[^>]*>(.*?)<\/g>/gs)].map(
    ([, kind, body]) => ({
      kind: kind as string,
      lines: [
        ...(body as string).matchAll(/<path class="mp-front-line" data-kind="(\w+)" fill="none" d="([^"]+)"/g),
      ].map(([, colour, d]) => {
        const n = numbers(d as string);
        return {
          kind: colour as string,
          points: n.flatMap((x, i) => (i % 2 === 0 ? [[x, n[i + 1] as number] as XY] : [])),
        };
      }),
      pips: [
        ...(body as string).matchAll(/<path class="mp-front-pip" data-kind="(\w+)" d="([^"]+)"/g),
      ].map(([, colour, d]): Pip => {
        const n = numbers(d as string);
        const a: XY = [n[0] as number, n[1] as number];
        if (!(d as string).includes("A")) {
          return {
            kind: colour as string,
            shape: "triangle",
            a,
            tip: [n[2] as number, n[3] as number],
            b: [n[4] as number, n[5] as number],
          };
        }
        // M ax,ay A r,r 0 0 sweep bx,by — sweep 1 bulges to the left of a→b on
        // a page whose y goes down.
        const [r, sweep, bx, by] = [n[2], n[6], n[7], n[8]] as [number, number, number, number];
        const length = Math.hypot(bx - a[0], by - a[1]);
        const side = sweep === 1 ? 1 : -1;
        return {
          kind: colour as string,
          shape: "half-circle",
          a,
          b: [bx, by],
          tip: [
            (a[0] + bx) / 2 + (((by - a[1]) / length) * r) * side,
            (a[1] + by) / 2 - (((bx - a[0]) / length) * r) * side,
          ],
        };
      }),
    }),
  );
}

/** Positive when a mark stands on the left of the way its line runs. */
function left({ a, b, tip }: Pip): number {
  return (b[1] - a[1]) * (tip[0] - a[0]) - (b[0] - a[0]) * (tip[1] - a[1]);
}

function toLine(at: XY, points: readonly XY[]): number {
  let least = Infinity;
  for (let i = 1; i < points.length; i += 1) {
    const [p, q] = [points[i - 1] as XY, points[i] as XY];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const t = Math.max(0, Math.min(1, ((at[0] - p[0]) * dx + (at[1] - p[1]) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, Math.hypot(p[0] + dx * t - at[0], p[1] + dy * t - at[1]));
  }
  return least;
}

async function draw(
  fronts: readonly Front[],
  options: Partial<MapOptions> = {},
): Promise<{ map: MapResult; fronts: Drawn[] }> {
  const map = await masen({ region: "europe", detail: "110m", size: [960, 700], ...options, fronts });
  return { map, fronts: read(map.svg) };
}

/** From a low over Scotland, outward: the cold front south-west, the warm one south-east. */
const COLD: Front = { kind: "cold", through: [[-5, 57], [-5, 51], [-9, 46], [-16, 43]] };
const WARM: Front = { kind: "warm", through: [[-5, 57], [1, 54], [5, 49]] };

describe("a front's line", () => {
  it("passes through every place it was given", async () => {
    const { map, fronts } = await draw([COLD]);
    const points = fronts[0]?.lines[0]?.points as XY[];
    for (const at of COLD.through) {
      expect(toLine(map.project(at) as XY, points)).toBeLessThan(0.6);
    }
  });

  it("is a curve and not a run of straight legs", async () => {
    const { map, fronts } = await draw([COLD]);
    const legs = COLD.through.map((at) => map.project(at) as XY);
    const points = fronts[0]?.lines[0]?.points as XY[];
    expect(Math.max(...points.map((p) => toLine(p, legs)))).toBeGreaterThan(3);
  });

  it("stays near its points when they are unevenly spaced", async () => {
    // Two points close together and the next far away is where a uniform spline
    // throws a loop.
    const through: Position[] = [[0, 50], [0.4, 50.2], [20, 50], [20.4, 49.8]];
    const { map, fronts } = await draw([{ kind: "cold", through }]);
    const legs = through.map((at) => map.project(at) as XY);
    const points = fronts[0]?.lines[0]?.points as XY[];
    expect(Math.max(...points.map((p) => toLine(p, legs)))).toBeLessThan(40);
    const total = (line: readonly XY[]): number =>
      line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - (line[i] as XY)[0], p[1] - (line[i] as XY)[1]), 0);
    expect(total(points)).toBeLessThan(total(legs) * 1.1);
  });

  it("breaks at the limb of a globe instead of crossing its face", async () => {
    const { fronts } = await draw(
      [{ kind: "cold", through: [[-120, 40], [-60, 45], [0, 40], [60, 45], [120, 40], [180, 45]] }],
      { region: "world", projection: "orthographic", center: [-40, 40] },
    );
    for (const { points } of fronts[0]?.lines ?? []) {
      for (let i = 1; i < points.length; i += 1) {
        const [p, q] = [points[i - 1] as XY, points[i] as XY];
        expect(Math.hypot(q[0] - p[0], q[1] - p[1])).toBeLessThan(120);
      }
    }
  });

  it("leaves one edge of a world map and comes back at the other", async () => {
    const { fronts } = await draw(
      [{ kind: "warm", through: [[160, 45], [175, 50], [-170, 48], [-150, 40]] }],
      { region: "world" },
    );
    const lines = fronts[0]?.lines ?? [];
    expect(lines).toHaveLength(2);
    const [one, two] = lines.map(({ points }) => points.map(([x]) => x)) as [number[], number[]];
    expect(Math.min(...one)).toBeGreaterThan(700);
    expect(Math.max(...two)).toBeLessThan(260);
  });

  it("is drawn on a map of any size, however far apart its points are on it", async () => {
    // Zoomed in until one leg is many canvases long: that is not a cut.
    const through: Position[] = [[-30, 46], [8.2, 46.8], [45, 47]];
    const { fronts } = await draw([{ kind: "cold", through }], { region: ["CH"] });
    expect(fronts[0]?.lines).toHaveLength(1);
    expect(fronts[0]?.pips.length).toBeGreaterThan(5);
  });
});

describe("a front's marks", () => {
  it("are triangles on a cold front and half-circles on a warm one", async () => {
    const { fronts } = await draw([COLD, WARM]);
    expect(new Set(fronts[0]?.pips.map((p) => p.shape))).toEqual(new Set(["triangle"]));
    expect(new Set(fronts[1]?.pips.map((p) => p.shape))).toEqual(new Set(["half-circle"]));
  });

  it("point the way the front moves when it is written from the low outward", async () => {
    const { map, fronts } = await draw([COLD, WARM]);
    const ground = (at: XY): Position => map.invert(at) as Position;
    // East, for the cold front: every tip is east of the line it stands on.
    for (const { a, b, tip } of fronts[0]?.pips ?? []) {
      expect(ground(tip)[0]).toBeGreaterThan(ground([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])[0]);
    }
    // North, for the warm one.
    for (const { a, b, tip } of fronts[1]?.pips ?? []) {
      expect(ground(tip)[1]).toBeGreaterThan(ground([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])[1]);
    }
  });

  it("point the way the front moves south of the equator, with flip", async () => {
    // From a low off Tasmania, outward: the cold front north-west, the warm one east.
    const { map, fronts } = await draw(
      [
        { kind: "cold", through: [[148, -45], [151, -39], [148, -32], [140, -27]], flip: true },
        { kind: "warm", through: [[148, -45], [156, -44], [163, -47]], flip: true },
      ],
      { region: ["AU", "NZ"] },
    );
    const ground = (at: XY): Position => map.invert(at) as Position;
    const foot = ({ a, b }: Pip): Position => ground([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    const [cold, warm] = fronts.map((front) => front.pips) as [Pip[], Pip[]];
    expect(cold.length).toBeGreaterThan(5);
    expect(warm.length).toBeGreaterThan(2);
    // East for the cold front, as in the north; toward the pole for the warm one.
    for (const pip of cold) expect(ground(pip.tip)[0]).toBeGreaterThan(foot(pip)[0]);
    for (const pip of warm) expect(ground(pip.tip)[1]).toBeLessThan(foot(pip)[1]);
  });

  it("keep taking turns across the edge of a world map", async () => {
    const { fronts } = await draw(
      [{ kind: "occluded", through: [[140, 45], [175, 50], [-170, 48], [-130, 40]] }],
      { region: "world", size: [1600, 1000] },
    );
    const { lines, pips } = fronts[0] as Drawn;
    expect(lines).toHaveLength(2);
    expect(pips.length).toBeGreaterThan(3);
    expect(pips.map((p) => p.shape)).toEqual(
      pips.map((_, i) => (i % 2 === 0 ? "triangle" : "half-circle")),
    );
  });

  it("stay on one side of a line that doubles back", async () => {
    const through: Position[] = [[-3, 47], [3, 50], [4, 48.5], [0, 45], [3, 44]];
    const { fronts } = await draw(
      [{ kind: "cold", through }, { kind: "cold", through, flip: true }],
      { region: ["FR"] },
    );
    expect(fronts[0]?.pips.length).toBeGreaterThan(12);
    for (const pip of fronts[0]?.pips ?? []) expect(left(pip)).toBeGreaterThan(0);
    for (const pip of fronts[1]?.pips ?? []) expect(left(pip)).toBeLessThan(0);
  });

  it("stand on the line, evenly spaced", async () => {
    const { fronts } = await draw([COLD]);
    const { lines, pips } = fronts[0] as Drawn;
    for (const { a, b } of pips) {
      expect(toLine(a, lines[0]?.points as XY[])).toBeLessThan(0.6);
      expect(toLine(b, lines[0]?.points as XY[])).toBeLessThan(0.6);
    }
    const gaps = pips.slice(1).map((p, i) => Math.hypot(p.a[0] - (pips[i] as Pip).a[0], p.a[1] - (pips[i] as Pip).a[1]));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(4);
  });

  it("take turns on one side of an occluded front, in one colour", async () => {
    const { fronts } = await draw([{ ...COLD, kind: "occluded" }]);
    const { lines, pips } = fronts[0] as Drawn;
    expect(lines).toHaveLength(1);
    pips.forEach((pip, i) => {
      expect(pip.shape).toBe(i % 2 === 0 ? "triangle" : "half-circle");
      expect(pip.kind).toBe("occluded");
      expect(left(pip)).toBeGreaterThan(0);
    });
  });

  it("take turns on opposite sides of a stationary front, each on its own colour of line", async () => {
    const { fronts } = await draw([{ ...COLD, kind: "stationary" }]);
    const { lines, pips } = fronts[0] as Drawn;
    expect(lines).toHaveLength(pips.length);
    pips.forEach((pip, i) => {
      const cold = i % 2 === 0;
      expect(pip.shape).toBe(cold ? "triangle" : "half-circle");
      expect(pip.kind).toBe(cold ? "cold" : "warm");
      expect(Math.sign(left(pip))).toBe(cold ? 1 : -1);
      expect(lines[i]?.kind).toBe(pip.kind);
      expect(toLine(pip.a, lines[i]?.points as XY[])).toBeLessThan(0.6);
    });
    // The pieces meet end to end, so the line has no gaps in it.
    for (let i = 1; i < lines.length; i += 1) {
      expect(lines[i]?.points[0]).toEqual(lines[i - 1]?.points.at(-1));
    }
  });

  it("show both shapes on a front too short for its usual spacing", async () => {
    const { fronts } = await draw([{ kind: "occluded", through: [[0, 50], [3, 50]] }]);
    expect(fronts[0]?.pips.map((p) => p.shape)).toEqual(["triangle", "half-circle"]);
  });
});

describe("fronts on the map", () => {
  const PRESSURE = { centres: [{ at: [-5, 57] as Position, value: 976 }], wind: true };

  it("go in the weather layer, over the isobars, and leave with it", async () => {
    const { map } = await draw([COLD], { pressure: PRESSURE });
    const layer = /<g class="mp-layer mp-weather">(.*?)<g class="mp-layer mp-places">/s.exec(map.svg)?.[1] ?? "";
    expect(layer.lastIndexOf("mp-isobar")).toBeGreaterThan(-1);
    expect(layer.indexOf("mp-front")).toBeGreaterThan(layer.lastIndexOf('class="mp-isobar"'));
    const off = await draw([COLD], { layers: { weather: false } });
    expect(off.map.svg).not.toContain("mp-front");
  });

  it("need no pressure centre", async () => {
    const { map, fronts } = await draw([WARM]);
    expect(fronts).toHaveLength(1);
    expect(map.svg).not.toContain("mp-isobar");
  });

  it("are kept clear by the isobar values and the wind", async () => {
    const { map, fronts } = await draw([COLD, WARM], { pressure: PRESSURE });
    const line = (fronts[0]?.lines[0]?.points ?? []) as XY[];
    const values = [...map.svg.matchAll(/data-kind="isobar" x="([\d.-]+)" y="([\d.-]+)"/g)];
    expect(values.length).toBeGreaterThan(3);
    for (const [, x, y] of values) expect(toLine([Number(x), Number(y)], line)).toBeGreaterThan(12);
    const wind = [...map.svg.matchAll(/class="mp-wind"[^>]* d="M([\d.-]+),([\d.-]+)L([\d.-]+),([\d.-]+)/g)];
    expect(wind.length).toBeGreaterThan(20);
    for (const [, x1, y1, x2, y2] of wind) {
      expect(toLine([(Number(x1) + Number(x2)) / 2, (Number(y1) + Number(y2)) / 2], line)).toBeGreaterThan(10);
    }
  });

  it("keep their colour in a file read without its stylesheet", async () => {
    const { map } = await draw([COLD, { ...WARM, kind: "stationary" }], { theme: "atlas" });
    const flat = (await map.render()).replace(/<style>[\s\S]*?<\/style>/, "");
    expect(flat).toMatch(/class="mp-front-line" data-kind="cold"[^>]*stroke="#1F57B8"/);
    expect(flat).toMatch(/class="mp-front-pip" data-kind="warm"[^>]*fill="#C62F2B"/);
  });

  it("carry the caller's handle", async () => {
    const { map } = await draw([{ ...COLD, id: "ciara" }]);
    expect(map.svg).toContain('<g class="mp-front" data-kind="cold" data-id="ciara">');
  });
});

describe("a front that cannot be drawn", () => {
  const refuse = (front: unknown, layers = {}): Promise<unknown> =>
    masen({ region: ["FR"], detail: "110m", fronts: [front as Front], layers });

  it("draws every kind the library says there is", async () => {
    const through: Position[] = [[-8, 50], [2, 47], [12, 49]];
    const { fronts } = await draw(FRONT_KINDS.map((kind) => ({ kind, through })));
    expect(fronts.map((front) => front.kind)).toEqual([...FRONT_KINDS]);
    for (const front of fronts) expect(front.pips.length, front.kind).toBeGreaterThan(1);
  });

  it("is refused by kind", async () => {
    await expect(refuse({ kind: "polar", through: [[0, 50], [1, 50]] })).rejects.toThrow(
      /fronts\[0\]\.kind "polar" is not one of cold, warm, occluded, stationary/,
    );
  });

  it("is refused with fewer than two different places", async () => {
    await expect(refuse({ kind: "cold", through: [[0, 50]] })).rejects.toThrow(/at least two different/);
    await expect(refuse({ kind: "cold", through: [[0, 50], [0, 50]] })).rejects.toThrow(/at least two/);
    await expect(refuse({ kind: "cold" })).rejects.toThrow(/through must be a list/);
  });

  it("is refused as [lat, lon], naming the point, even with the layer off", async () => {
    await expect(
      refuse({ kind: "cold", through: [[0, 50], [48, 122]] }, { weather: false }),
    ).rejects.toThrow(/fronts\[0\]\.through\[1\].*\[lon, lat\], not \[lat, lon\]/);
  });
});
