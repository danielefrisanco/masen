import { describe, expect, it } from "vitest";
import { pressureAt } from "../src/weather.js";
import type { Position, PressureCentre } from "../src/index.js";
import { fitCentres, pulls, tidy, unfit, type Trace } from "../tool/src/fit.js";
import { decodeMarks, encodeMarks, NO_MARKS } from "../tool/src/marks.js";

/**
 * Trace a chart whose centres are known: walk out from a centre in every
 * direction and click where the pressure passes the isobar.
 */
function ring(centres: readonly PressureCentre[], from: Position, value: number, clicks = 14): Trace {
  const through: Position[] = [];
  const start = pressureAt(centres, from) >= value;
  for (let i = 0; i < clicks; i += 1) {
    const turn = (2 * Math.PI * i) / clicks;
    for (let out = 0.05; out < 40; out += 0.05) {
      const lat = from[1] + out * Math.cos(turn);
      const lon = from[0] + (out * Math.sin(turn)) / Math.cos((from[1] * Math.PI) / 180);
      if (pressureAt(centres, [lon, lat]) >= value === start) continue;
      through.push([lon > 180 ? lon - 360 : lon, lat]);
      break;
    }
  }
  return { value, through };
}

function across([west, south, east, north]: readonly [number, number, number, number]): Position[] {
  const out: Position[] = [];
  for (let c = 0; c <= 12; c += 1)
    for (let r = 0; r <= 8; r += 1) out.push([west + ((east - west) * c) / 12, south + ((north - south) * r) / 8]);
  return out;
}

const LOW: PressureCentre = { at: [-15, 56], value: 976, radius: 1000, stretch: 1.5, angle: 40 };
const HIGH: PressureCentre = { at: [15, 48], value: 1032, radius: 1200 };
const CHART = [LOW, HIGH];
const TRACES: readonly Trace[] = [
  ...[980, 984, 988, 992, 996].map((value) => ring(CHART, LOW.at, value)),
  ...[1028, 1024, 1020].map((value) => ring(CHART, HIGH.at, value)),
];
const GROUND = across([-35, 35, 35, 70]);

/** How far apart two charts are, in hectopascals, over the middle of the map. */
function apart(a: readonly PressureCentre[], b: readonly PressureCentre[]): number {
  return Math.max(...across([-25, 42, 22, 64]).map((at) => Math.abs(pressureAt(a, at) - pressureAt(b, at))));
}

describe("fitting centres to a traced chart", () => {
  it("adds up a centre exactly as the library does", () => {
    const places: Position[] = [[0, 50], [-15, 56], [179.9, -12], [-60, 80], [165, -56]];
    const upright = places.map(([lon, lat]) => {
      const [x, y] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
      return [Math.cos(y) * Math.cos(x), Math.cos(y) * Math.sin(x), Math.sin(y)] as const;
    });
    for (const centre of [LOW, { at: [178, -10], value: 1040, radius: 3000, stretch: 3, angle: -70 } as PressureCentre]) {
      const fast = pulls(centre, upright);
      places.forEach((at, i) => expect(fast[i]).toBeCloseTo(pressureAt([centre], at) - 1013, 6));
    }
  });

  it("finds a chart again from its lines alone, with no letters given", () => {
    const fit = fitCentres(TRACES, [], GROUND);
    expect(fit.typical).toBeLessThan(15);
    expect(fit.worst).toBeLessThan(40);
    expect(apart(fit.centres, CHART)).toBeLessThan(4);
    expect(fit.centres.every((centre) => centre.mark === false)).toBe(true);
  });

  it("leaves a letter where it is, reading the number it was given", () => {
    const letters: PressureCentre[] = [
      { at: LOW.at, value: 976, id: "atlantic" },
      { at: HIGH.at, value: 1032 },
    ];
    const fit = fitCentres(TRACES, letters, GROUND);
    const drawn = fit.centres.map(tidy);
    letters.forEach((letter, i) => {
      expect(drawn[i]).toMatchObject(letter);
      expect(drawn[i]?.mark).toBeUndefined();
      expect(Math.round(pressureAt(drawn, letter.at))).toBe(letter.value);
    });
    expect(drawn.slice(letters.length).every((centre) => centre.mark === false)).toBe(true);
  });

  it("works across the 180° line", () => {
    const low: PressureCentre = { at: [178, -48], value: 980, radius: 900 };
    const traces = [984, 988, 992, 996, 1000].map((value) => ring([low], low.at, value));
    expect(new Set(traces.flatMap(({ through }) => through.map(([lon]) => Math.sign(lon)))).size).toBe(2);
    const fit = fitCentres(traces, [], across([160, -60, 200, -35]));
    expect(fit.worst).toBeLessThan(40);
    expect(Math.abs(pressureAt(fit.centres, low.at) - 980)).toBeLessThan(4);
  });

  it("measures a miss to the line that is drawn", () => {
    // One click reads 30 hPa away from everything round it, and cannot be met.
    const wrong: Trace = { value: 1020, through: [[-15, 57]] };
    const few = fitCentres([ring(CHART, LOW.at, 984, 6), wrong], [{ at: LOW.at, value: 976 }], GROUND);
    const [lon, lat] = [-15, 57];
    const reach = few.worst / 111 + 0.5;
    const near = across([lon - 2 * reach, lat - reach, lon + 2 * reach, lat + reach]);
    expect(Math.max(...near.map((at) => pressureAt(few.centres, at)))).toBeGreaterThan(1013);
  });

  it.each<[string, readonly Trace[]]>([
    ["a single click", [{ value: 1008, through: [[10, 50]] }]],
    ["one line", [{ value: 1008, through: [[10, 50], [12, 52], [14, 51]] }]],
    ["clicks in a straight row", [{ value: 1008, through: [[0, 50], [5, 50], [10, 50]] }, { value: 1012, through: [[0, 50], [5, 50]] }]],
    ["a line at normal pressure", [{ value: 1013, through: [[0, 50], [5, 52], [10, 50]] }]],
  ])("gives back numbers the form accepts for %s", (_, traces) => {
    const fit = fitCentres(traces, [], GROUND);
    expect(Number.isFinite(fit.typical) && Number.isFinite(fit.worst)).toBe(true);
    expect(fit.centres.length).toBeLessThanOrEqual(30);
    for (const centre of fit.centres.map(tidy)) {
      expect(centre.value).toBeGreaterThanOrEqual(900);
      expect(centre.value).toBeLessThanOrEqual(1080);
      expect(centre.radius).toBeGreaterThanOrEqual(100);
      expect(centre.radius).toBeLessThanOrEqual(5000);
      expect(centre.stretch).toBeGreaterThanOrEqual(1);
      expect(centre.stretch).toBeLessThanOrEqual(5);
      expect(Math.abs(centre.at[0])).toBeLessThanOrEqual(180);
      expect(Math.abs(centre.at[1])).toBeLessThanOrEqual(85);
    }
  });

  it("can be taken off again, leaving what the person did since", () => {
    const ridge: PressureCentre = { at: [30, 60], value: 1020, radius: 700, mark: false };
    const before: PressureCentre[] = [{ at: LOW.at, value: 976 }, { at: HIGH.at, value: 1032, radius: 1800 }, ridge];
    const fitted = fitCentres(TRACES, before.slice(0, 2), GROUND).centres.map(tidy);
    expect(fitted).not.toEqual(before);
    expect(unfit(fitted, before)).toEqual(before);
    // A number typed, a letter removed and a low placed after the fit all stay.
    const placed: PressureCentre = { at: [40, 40], value: 992 };
    const since = [{ ...(fitted[0] as PressureCentre), value: 970 }, ...fitted.slice(2), placed];
    expect(unfit(since, before)).toEqual([{ at: LOW.at, value: 970 }, placed, ridge]);
    // After a reload nobody knows what came before: the letters stay, as new ones.
    expect(unfit(since, null)).toEqual([{ at: LOW.at, value: 970 }, placed]);
  });

  it("comes back from a link as it was fitted", () => {
    const centres = fitCentres(TRACES, [{ at: LOW.at, value: 976 }], GROUND).centres.map(tidy);
    const params = new URLSearchParams();
    encodeMarks({ ...NO_MARKS, centres }, params);
    expect(decodeMarks(new URLSearchParams(params.toString())).centres).toEqual(centres);
  });
});
