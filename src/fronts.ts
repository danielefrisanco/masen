import { assertPosition, locate } from "./annotations.js";
import type { LabelBox } from "./labels.js";
import { el, type SvgNode } from "./svg.js";
import type { Front, FrontKind, Point, Position, Size } from "./types.js";
import { pathOf, simplify } from "./weather.js";

/**
 * Weather fronts: a line through the places the caller names, and its marks.
 *
 * The line is worked out on the ground and then projected, like the wind
 * arrows, so the same front crosses the same places in every projection. The
 * marks are worked out on the paper, by length along the drawn line, because
 * their size and spacing are for the reader's eye and not for the ground.
 *
 * Every mark is a shape of its own rather than an SVG marker. `marker-mid` sits
 * on the vertices of a path, which are wherever thinning left them, and
 * renderers disagree about which way it turns there.
 */

export const FRONT_KINDS: readonly FrontKind[] = Object.freeze([
  "cold",
  "warm",
  "occluded",
  "stationary",
]);

/** What a mark is a picture of: a triangle or a half-circle. */
type Shape = "cold" | "warm";

/** Points worked out between two of the caller's, before thinning. */
const SAMPLES = 64;
/** A mark's base along the line, in user units, and a triangle's height. */
const PIP_WIDTH = 16;
const PIP_HEIGHT = 13;
/** The length of line each mark has to itself, before rounding to fit. */
const PIP_SPACING = 40;
/** Room kept clear either side of the line for the values and the wind. */
const CLEAR = PIP_HEIGHT + 2;

const RADIANS = Math.PI / 180;

type Vector = readonly [number, number, number];

function vector([lon, lat]: Position): Vector {
  const c = Math.cos(lat * RADIANS);
  return [c * Math.cos(lon * RADIANS), c * Math.sin(lon * RADIANS), Math.sin(lat * RADIANS)];
}

/** Back to a coordinate, or nothing for the middle of the Earth. */
function position([x, y, z]: Vector): Position | null {
  const norm = Math.hypot(x, y, z);
  if (norm < 1e-9) return null;
  return [Math.atan2(y, x) / RADIANS, Math.asin(Math.max(-1, Math.min(1, z / norm))) / RADIANS];
}

function mix(a: Vector, b: Vector, t: number): Vector {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function gap(a: Vector, b: Vector): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * A smooth curve through every point, as coordinates.
 *
 * A Catmull–Rom spline, since it passes through its points and nobody should
 * have to place a control handle on a map. Centripetal, because the uniform one
 * overshoots into a loop where two points are close and the next is far. And on
 * the sphere rather than in degrees, so a front can cross the antimeridian.
 */
function curve(through: readonly Vector[]): (Position | null)[] {
  const first = through[0] as Vector;
  const last = through[through.length - 1] as Vector;
  // The ends are mirrored outward, which leaves the curve leaving its first
  // point in the direction of its second.
  const padded = [
    mix(through[1] as Vector, first, 2),
    ...through,
    mix(through[through.length - 2] as Vector, last, 2),
  ];
  const out: (Position | null)[] = [position(first)];
  for (let i = 1; i < padded.length - 2; i += 1) {
    const [p0, p1, p2, p3] = padded.slice(i - 1, i + 3) as [Vector, Vector, Vector, Vector];
    const t1 = Math.sqrt(gap(p0, p1));
    const t2 = t1 + Math.sqrt(gap(p1, p2));
    const t3 = t2 + Math.sqrt(gap(p2, p3));
    for (let step = 1; step <= SAMPLES; step += 1) {
      const t = t1 + ((t2 - t1) * step) / SAMPLES;
      const a1 = mix(p0, p1, t / t1);
      const a2 = mix(p1, p2, (t - t1) / (t2 - t1));
      const a3 = mix(p2, p3, (t - t2) / (t3 - t2));
      const b1 = mix(a1, a2, t / t2);
      const b2 = mix(a2, a3, (t - t1) / (t3 - t1));
      out.push(position(mix(b1, b2, (t - t1) / (t2 - t1))));
    }
  }
  return out;
}

/**
 * The curve on the paper, in as many pieces as the paper needs.
 *
 * It breaks where the camera cannot see it, and where the paper is cut: a front
 * across the antimeridian of a world map leaves one edge and comes back at the
 * other. The cut is found by halving. The ground halfway between two
 * neighbouring points is drawn about halfway between them, unless there is an
 * edge of the map in the way.
 */
function runs(
  line: readonly (Position | null)[],
  project: (position: Position) => Point | null,
  invert: (point: Point) => Position | null,
): Point[][] {
  const out: Point[][] = [];
  let run: Point[] = [];
  let before: Position | null = null;
  const close = (): void => {
    if (run.length > 1) out.push(run);
    run = [];
  };
  for (const at of line) {
    const point = at === null ? null : locate(at, project, invert);
    if (at === null || point === null) {
      close();
      before = null;
      continue;
    }
    const previous = run[run.length - 1];
    if (previous !== undefined && before !== null) {
      const jump = Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      if (jump > 1) {
        const middle = position(mix(vector(before), vector(at), 0.5));
        const seen = middle === null ? null : project(middle);
        const off =
          seen === null
            ? Infinity
            : Math.hypot(
                seen[0] - (previous[0] + point[0]) / 2,
                seen[1] - (previous[1] + point[1]) / 2,
              );
        if (off > jump / 4) close();
      }
    }
    run.push(point);
    before = at;
  }
  close();
  return out;
}

/** A polyline that can be asked for the point a given length along it. */
interface Measured {
  readonly points: readonly Point[];
  readonly ends: readonly number[];
  readonly length: number;
}

function measure(points: readonly Point[]): Measured {
  const ends = [0];
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1] as Point, points[i] as Point];
    ends.push((ends[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { points, ends, length: ends[ends.length - 1] as number };
}

function pointAt({ points, ends }: Measured, length: number): Point {
  let i = 1;
  while (i < points.length - 1 && (ends[i] as number) < length) i += 1;
  const [a, b] = [points[i - 1] as Point, points[i] as Point];
  const [from, to] = [ends[i - 1] as number, ends[i] as number];
  const t = to === from ? 0 : Math.max(0, Math.min(1, (length - from) / (to - from)));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** The piece of a line between two lengths along it. */
function slice(line: Measured, from: number, to: number): Point[] {
  return [
    pointAt(line, from),
    ...line.points.filter((_, i) => {
      const at = line.ends[i] as number;
      return at > from && at < to;
    }),
    pointAt(line, to),
  ];
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function pair([x, y]: Point): string {
  return `${round(x)},${round(y)}`;
}

/**
 * One mark, standing on the line.
 *
 * Both feet are on the line, half a base either side of `centre`, so it turns
 * with the line and sits flat on it through a bend. `side` is 1 for the left of
 * the line as it was written and -1 for the right.
 */
function pip(line: Measured, centre: number, shape: Shape, side: 1 | -1): string {
  const a = pointAt(line, centre - PIP_WIDTH / 2);
  const b = pointAt(line, centre + PIP_WIDTH / 2);
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const base = Math.hypot(dx, dy);
  if (shape === "warm") {
    const r = round(base / 2);
    return `M${pair(a)}A${r},${r} 0 0 ${side === 1 ? 1 : 0} ${pair(b)}Z`;
  }
  // Left of the way the line runs, on a page whose y goes down.
  const [nx, ny] = [(dy / base) * side, (-dx / base) * side];
  const tip: Point = [
    (a[0] + b[0]) / 2 + nx * PIP_HEIGHT,
    (a[1] + b[1]) / 2 + ny * PIP_HEIGHT,
  ];
  return `M${pair(a)}L${pair(tip)}L${pair(b)}Z`;
}

function shapeOf(kind: FrontKind, index: number): Shape {
  if (kind === "cold" || kind === "warm") return kind;
  return index % 2 === 0 ? "cold" : "warm";
}

function assertFront(front: Front, index: number): Vector[] {
  const where = `masen: fronts[${index}]`;
  if (!FRONT_KINDS.includes(front.kind)) {
    throw new Error(
      `${where}.kind "${String(front.kind)}" is not one of ${FRONT_KINDS.join(", ")}`,
    );
  }
  if (!Array.isArray(front.through)) {
    throw new Error(`${where}.through must be a list of [lon, lat] pairs`);
  }
  front.through.forEach((at, i) => assertPosition(at, index, "fronts", `through[${i}]`));
  // The same place twice running has no direction to leave in.
  const points = front.through
    .map(vector)
    .filter((at, i, all) => i === 0 || gap(at, all[i - 1] as Vector) > 1e-9);
  if (points.length < 2) {
    throw new Error(`${where}.through needs at least two different places to draw a line between`);
  }
  return points;
}

export interface FrontLayer {
  readonly nodes: readonly SvgNode[];
  /** The ground the fronts cover, for the values and the wind to stay off. */
  readonly boxes: readonly LabelBox[];
}

/**
 * Build the fronts.
 *
 * Each is a group holding its line and its marks. A stationary front is the one
 * whose line is in pieces: it is two fronts pushing against each other, drawn
 * by turns, so each stretch of line takes the colour of the mark standing on it.
 */
export function frontLayer(
  fronts: readonly Front[],
  project: (position: Position) => Point | null,
  invert: (point: Point) => Position | null,
  [width, height]: Size,
): FrontLayer {
  const nodes: SvgNode[] = [];
  const boxes: LabelBox[] = [];
  fronts.forEach((front, index) => {
    const through = assertFront(front, index);
    const lines: SvgNode[] = [];
    const pips: SvgNode[] = [];
    const side = front.flip === true ? -1 : 1;
    // Counted across every piece of the line, so the turns do not start again
    // on the far side of a cut.
    let turn = 0;
    const draw = (points: readonly Point[], kind: string): void => {
      lines.push(
        el("path", {
          class: "mp-front-line",
          "data-kind": kind,
          fill: "none",
          d: pathOf(simplify(points, false), false),
        }),
      );
    };
    for (const points of runs(curve(through), project, invert)) {
      const line = measure(points);
      // A front that alternates has to show both of its marks to be read, so it
      // takes two wherever there is room for two.
      const least = front.kind === "occluded" || front.kind === "stationary" ? 2 : 1;
      const room = Math.floor(line.length / (PIP_WIDTH * 1.2));
      const count = Math.min(room, Math.max(least, Math.round(line.length / PIP_SPACING)));
      const each = line.length / Math.max(1, count);
      if (front.kind !== "stationary" || count === 0) {
        draw(points, front.kind === "stationary" ? shapeOf(front.kind, turn) : front.kind);
      }
      for (let i = 0; i < count; i += 1) {
        const shape = shapeOf(front.kind, turn);
        turn += 1;
        const kind = front.kind === "stationary" ? shape : front.kind;
        if (front.kind === "stationary") draw(slice(line, i * each, (i + 1) * each), kind);
        const centre = (i + 0.5) * each;
        const [x, y] = pointAt(line, centre);
        const margin = PIP_WIDTH * 2;
        if (x < -margin || y < -margin || x > width + margin || y > height + margin) continue;
        const facing = front.kind === "stationary" && shape === "warm" ? -side : side;
        pips.push(
          el("path", {
            class: "mp-front-pip",
            "data-kind": kind,
            d: pip(line, centre, shape, facing as 1 | -1),
          }),
        );
      }
      // To the very end and not only to the last whole step, or the wind blows
      // through the tip.
      for (let step = 0; step <= Math.ceil(line.length / CLEAR); step += 1) {
        const [x, y] = pointAt(line, Math.min(line.length, step * CLEAR));
        if (x < -CLEAR || y < -CLEAR || x > width + CLEAR || y > height + CLEAR) continue;
        boxes.push([x - CLEAR, y - CLEAR, x + CLEAR, y + CLEAR]);
      }
    }
    if (lines.length === 0) return;
    nodes.push(
      el("g", { class: "mp-front", "data-kind": front.kind, "data-id": front.id }, [
        ...lines,
        ...pips,
      ]),
    );
  });
  return { nodes, boxes };
}
