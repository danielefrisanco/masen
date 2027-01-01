import { pressureAt } from "../../src/weather.js";
import type { Position, PressureCentre } from "../../src/index.js";

/**
 * The centres behind somebody else's chart.
 *
 * The library draws isobars from centres. This goes the other way: given points
 * clicked along the isobars of a weather chart, it looks for the centres whose
 * isobars run through them. A real day gets onto a map without any weather data,
 * because the lines on the chart are the data.
 *
 * It starts from the letters on the map and adds centres without one, each
 * where the lines are missed by most, until they are met or another centre stops
 * helping. After each addition every centre is adjusted at once, by damped least
 * squares (Levenberg-Marquardt).
 *
 * **Misses are counted in kilometres, not hectopascals.** Half a hectopascal is
 * nothing beside a deep low, where the lines are 30 km apart, and a hundred
 * kilometres on a flat tropical chart. What a reader sees is how far the line
 * is from where it should be.
 */

/** One isobar of the chart being copied, as points along it. */
export interface Trace {
  /** Which isobar it is, in hectopascals. */
  readonly value: number;
  readonly through: readonly Position[];
}

export interface Fit {
  /** The letters, adjusted, then the centres added without one. */
  readonly centres: readonly PressureCentre[];
  /** How far a clicked point is from its isobar, in kilometres: the median. */
  readonly typical: number;
  /** The same, for the 95th point in a hundred. */
  readonly worst: number;
}

/** What the tool's own fields accept, so a fitted centre can be edited there. */
const RADIUS = [100, 5000] as const;
const STRETCH = 5;
const VALUE = [900, 1080] as const;
/**
 * How long everything is adjusted after each new centre. Short, because the next
 * centre upsets it again: five rounds and twenty-five end equally close, and the
 * last adjustment runs until it stops gaining.
 */
const ROUNDS = 5;
/** The most a click on flat ground counts for, beside one where the chart is steep. */
const FLATTER = 6;
/** As many centres as a link carries. */
const MOST = 30;
/** A place `distance` kilometres from another, in a direction in radians. Good for a chart, not a globe. */
function beside(at: Position, distance: number, direction: number): Position {
  const lat = at[1] + (distance * Math.cos(direction)) / KM_PER_DEGREE;
  return [at[0] + (distance * Math.sin(direction)) / (KM_PER_DEGREE * Math.cos(at[1] * RADIANS)), lat];
}

/**
 * How far a click is from the isobar it was on, in kilometres, by looking.
 *
 * Widening rings round the click until one of them has the other side of the
 * isobar on it. Dividing the miss in pressure by the slope is quicker and wrong
 * exactly where it matters: on flat ground the line can be a hundred kilometres
 * off while the pressure is right to a tenth.
 */
function distanceToLine(centres: readonly PressureCentre[], at: Position, value: number, extent: number): number {
  const above = pressureAt(centres, at) >= value;
  const crossed = (distance: number): boolean => {
    for (let turn = 0; turn < 16; turn += 1) {
      if (pressureAt(centres, beside(at, distance, (turn * Math.PI) / 8)) >= value !== above) return true;
    }
    return false;
  };
  let near = 0;
  let far = extent / 500;
  while (!crossed(far)) {
    near = far;
    far *= 1.5;
    if (far > extent) return extent;
  }
  for (let i = 0; i < 5; i += 1) {
    const middle = (near + far) / 2;
    if (crossed(middle)) far = middle;
    else near = middle;
  }
  return far;
}

/** How far the surface behind {@link gaps} may pass from a click, which is never exact. */
const GIVE = 0.001;
/**
 * How close, in hectopascals, the map is held to the number given for a letter:
 * loosely while centres are being added, tightly once they all are. Held tightly
 * from the start, a letter that disagrees a little with the lines round it
 * leaves the search no room, and it settles for a worse map.
 */
const LETTER = { searching: 0.3, settling: 0.03 } as const;

/** The Earth as the library measures it, so a fitted centre draws what was fitted. */
const EARTH_KM = 6371;
const RADIANS = Math.PI / 180;
const KM_PER_DEGREE = EARTH_KM * RADIANS;
const NORMAL = pressureAt([], [0, 0]);

/**
 * A centre as the six numbers that are adjusted.
 *
 * Kilometres east and north of where it started, its departure from normal, and
 * its shape. The shape is not radius, stretch and angle, because a round centre
 * has no angle: the solver would be pushing on a number with no effect. It is
 * the logarithm of the mean radius, and the stretch as a vector pointing twice
 * the angle, which passes smoothly through round.
 */
type Shape = [east: number, north: number, depth: number, size: number, long: number, turn: number];

interface Piece {
  readonly from: Position;
  readonly letter: PressureCentre | null;
  shape: Shape;
}

function centreOf({ from, letter }: Piece, shape: Shape): PressureCentre {
  const [east, north, depth, size, long, turn] = shape;
  const stretch = Math.hypot(long, turn);
  const lat = Math.max(-85, Math.min(85, from[1] + north / KM_PER_DEGREE));
  const lon = from[0] + east / (KM_PER_DEGREE * Math.cos(from[1] * RADIANS));
  return {
    ...(letter ?? { mark: false }),
    at: letter === null ? [((((lon + 180) % 360) + 360) % 360) - 180, lat] : letter.at,
    value: NORMAL + depth,
    radius: Math.exp(size - stretch / 2),
    stretch: Math.exp(stretch),
    angle: Math.atan2(turn, long) / 2 / RADIANS,
  };
}

function kilometres(a: Position, b: Position): number {
  const half = (degrees: number): number => Math.sin((degrees * RADIANS) / 2) ** 2;
  const h =
    half(b[1] - a[1]) + Math.cos(a[1] * RADIANS) * Math.cos(b[1] * RADIANS) * half(b[0] - a[0]);
  return (2 * Math.asin(Math.min(1, Math.sqrt(h))) * KM_PER_DEGREE) / RADIANS;
}

/** One number the fit tries to bring to zero: `(pressure - value) * weight`. */
interface Aim {
  readonly at: Position;
  readonly value: number;
  readonly weight: number;
}

/**
 * How steep the chart is at each clicked point, in hectopascals per kilometre,
 * read off the chart itself: the nearest line with another value, and how far
 * away it is. This is what turns a miss in pressure into one in kilometres.
 */
function slopes(traces: readonly Trace[], extent: number): readonly number[] {
  const points = traces.flatMap(({ value, through }) => through.map((at) => ({ at, value })));
  const raw = points.map(({ at, value }) => {
    let steepest = 0;
    for (const other of points) {
      if (other.value === value) continue;
      steepest = Math.max(
        steepest,
        Math.abs(other.value - value) / Math.max(1, kilometres(at, other.at)),
      );
    }
    // A chart with one line on it says nothing about its slope, so assume the
    // pressure is back to normal half the chart away.
    return steepest > 0 ? steepest : Math.max(1, Math.abs(value - NORMAL)) / (extent / 2);
  });
  const middle = quantile(raw, 0.5);
  return raw.map((slope) => Math.min(middle * 5, Math.max(middle / 5, slope)));
}

function quantile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
}

/** How far each number is nudged to see what it does. */
const NUDGE: Shape = [5, 5, 0.05, 0.01, 0.01, 0.01];

type Vector = readonly [number, number, number];

/** A place as a direction from the middle of the Earth. */
function upright([lon, lat]: Position): Vector {
  const level = Math.cos(lat * RADIANS);
  return [level * Math.cos(lon * RADIANS), level * Math.sin(lon * RADIANS), Math.sin(lat * RADIANS)];
}

/**
 * What one centre adds to the pressure at every place: `pressureAt` for many
 * places at once, and the same numbers.
 *
 * A fit asks this a hundred thousand times over the same few hundred places, so
 * the trigonometry of the places is done once and that of the centre once per
 * call, which leaves one arctangent and one exponential for each.
 */
export function pulls(centre: PressureCentre, places: readonly Vector[]): Float64Array {
  const [lon, lat] = [centre.at[0] * RADIANS, centre.at[1] * RADIANS];
  const [sinLon, cosLon, sinLat, cosLat] = [Math.sin(lon), Math.cos(lon), Math.sin(lat), Math.cos(lat)];
  const radius = centre.radius ?? 1200;
  const length = radius * (centre.stretch ?? 1);
  const cosTurn = Math.cos((centre.angle ?? 0) * RADIANS);
  const sinTurn = Math.sin((centre.angle ?? 0) * RADIANS);
  const depth = centre.value - NORMAL;
  const out = new Float64Array(places.length);
  for (let i = 0; i < places.length; i += 1) {
    const [x, y, z] = places[i] as Vector;
    const up = cosLat * (cosLon * x + sinLon * y) + sinLat * z;
    const east = cosLon * y - sinLon * x;
    const north = cosLat * z - sinLat * (cosLon * x + sinLon * y);
    const level = Math.hypot(east, north);
    const distance = level === 0 ? 0 : (Math.atan2(level, up) * EARTH_KM) / level;
    const along = (distance * (north * cosTurn + east * sinTurn)) / length;
    const across = (distance * (east * cosTurn - north * sinTurn)) / radius;
    out[i] = depth * Math.exp(-(along * along + across * across));
  }
  return out;
}

/**
 * Adjust every piece at once until the lines stop getting closer.
 *
 * `extent` sets what an unremarkable centre is, and each one is held to it very
 * loosely. Without that, two centres can grow without limit and cancel, which
 * fits the clicked points and draws nonsense between them.
 */
function adjust(pieces: readonly Piece[], others: readonly Piece[], aims: readonly Aim[], extent: number, rounds: number): number {
  const free = pieces.flatMap((piece, index) =>
    (piece.letter === null ? [0, 1, 2, 3, 4, 5] : [3, 4, 5]).map((field) => ({ index, field })),
  );
  const places = aims.map(({ at }) => upright(at));
  const pull = (piece: Piece, shape: Shape): Float64Array => pulls(centreOf(piece, shape), places);
  const base = new Float64Array(aims.length).fill(NORMAL);
  for (const other of others) pull(other, other.shape).forEach((v, i) => (base[i] = (base[i] as number) + v));

  const usual: Shape = [0, 0, 0, Math.log(extent / 5), 0, 0];
  const loose: Shape = [extent, extent, 30, 0.8, 0.7, 0.7];
  const score = (shapes: readonly Shape[], pulls: readonly Float64Array[]): [number, Float64Array] => {
    const misses = new Float64Array(aims.length);
    let cost = 0;
    aims.forEach((aim, i) => {
      let value = base[i] as number;
      for (const p of pulls) value += p[i] as number;
      const miss = (value - aim.value) * aim.weight;
      misses[i] = miss;
      cost += miss * miss;
    });
    for (const { index, field } of free) {
      const off = ((shapes[index] as Shape)[field] as number) - (usual[field] as number);
      cost += (off / (loose[field] as number)) ** 2;
    }
    return [cost, misses];
  };

  let shapes = pieces.map((piece) => piece.shape);
  let drawn = pieces.map((piece, i) => pull(piece, shapes[i] as Shape));
  let [cost, misses] = score(shapes, drawn);
  let damping = 0.01;
  const size = free.length;
  for (let round = 0; round < rounds; round += 1) {
    const slope = free.map(({ index, field }) => {
      const nudged = [...(shapes[index] as Shape)] as Shape;
      nudged[field] = (nudged[field] as number) + (NUDGE[field] as number);
      const moved = pull(pieces[index] as Piece, nudged);
      const before = drawn[index] as Float64Array;
      return moved.map((v, i) => ((v - (before[i] as number)) * (aims[i] as Aim).weight) / (NUDGE[field] as number));
    });
    const matrix = new Float64Array(size * size);
    const side = new Float64Array(size);
    free.forEach(({ index, field }, a) => {
      const row = slope[a] as Float64Array;
      let sum = 0;
      for (let i = 0; i < row.length; i += 1) sum += (row[i] as number) * (misses[i] as number);
      const stiff = 1 / (loose[field] as number) ** 2;
      side[a] = -sum - stiff * (((shapes[index] as Shape)[field] as number) - (usual[field] as number));
      for (let b = a; b < size; b += 1) {
        const column = slope[b] as Float64Array;
        let cell = a === b ? stiff : 0;
        for (let i = 0; i < row.length; i += 1) cell += (row[i] as number) * (column[i] as number);
        matrix[a * size + b] = cell;
        matrix[b * size + a] = cell;
      }
    });
    let better = false;
    for (let attempt = 0; attempt < 8 && !better; attempt += 1) {
      const step = solve(matrix, side, damping);
      if (step !== null) {
        const next = shapes.map((shape) => [...shape] as Shape);
        free.forEach(({ index, field }, a) => {
          const shape = next[index] as Shape;
          shape[field] = (shape[field] as number) + (step[a] as number);
        });
        next.forEach(within);
        const nextPulls = pieces.map((piece, i) => pull(piece, next[i] as Shape));
        const [nextCost, nextMisses] = score(next, nextPulls);
        if (nextCost < cost) {
          const gain = (cost - nextCost) / cost;
          [shapes, drawn, cost, misses] = [next, nextPulls, nextCost, nextMisses];
          damping = Math.max(1e-7, damping / 5);
          better = true;
          if (gain < 1e-4) round = rounds;
          continue;
        }
      }
      damping *= 6;
    }
    if (!better) break;
  }
  pieces.forEach((piece, i) => (piece.shape = shapes[i] as Shape));
  return cost;
}

/** Keep a shape inside what the tool's fields accept. */
function within(shape: Shape): void {
  const stretch = Math.hypot(shape[4], shape[5]);
  const most = Math.log(STRETCH);
  if (stretch > most) {
    shape[4] *= most / stretch;
    shape[5] *= most / stretch;
  }
  const half = Math.min(stretch, most) / 2;
  shape[2] = Math.min(VALUE[1] - NORMAL, Math.max(VALUE[0] - NORMAL, shape[2]));
  shape[3] = Math.min(Math.log(RADIUS[1]) + half, Math.max(Math.log(RADIUS[0]) + half, shape[3]));
}

/** Solve the damped normal equations by Cholesky, or say they cannot be. */
function solve(matrix: Float64Array, side: Float64Array, damping: number): Float64Array | null {
  const size = side.length;
  const lower = new Float64Array(size * size);
  for (let a = 0; a < size; a += 1) {
    for (let b = 0; b <= a; b += 1) {
      let sum = matrix[a * size + b] as number;
      if (a === b) sum *= 1 + damping;
      for (let k = 0; k < b; k += 1) sum -= (lower[a * size + k] as number) * (lower[b * size + k] as number);
      if (a === b) {
        if (!(sum > 0)) return null;
        lower[a * size + a] = Math.sqrt(sum);
      } else {
        lower[a * size + b] = sum / (lower[b * size + b] as number);
      }
    }
  }
  const out = Float64Array.from(side);
  for (let a = 0; a < size; a += 1) {
    for (let k = 0; k < a; k += 1) out[a] = (out[a] as number) - (lower[a * size + k] as number) * (out[k] as number);
    out[a] = (out[a] as number) / (lower[a * size + a] as number);
  }
  for (let a = size - 1; a >= 0; a -= 1) {
    for (let k = a + 1; k < size; k += 1) out[a] = (out[a] as number) - (lower[k * size + a] as number) * (out[k] as number);
    out[a] = (out[a] as number) / (lower[a * size + a] as number);
  }
  return out;
}

/**
 * What to expect where nobody clicked.
 *
 * Between the lines the clicks say nothing, and a fit left to itself puts a deep
 * low in the gap if that helps a line a hundred kilometres away: rings the chart
 * does not have. So points over the gaps are held, loosely, to the smoothest
 * surface through the clicks (a thin-plate spline), which carries a slope on
 * past the last line the way an eye does. Within half a step between isobars
 * beside a click, and less and less strictly away from them: a map usually
 * reaches past the chart being copied, and out there the surface is a guess.
 */
function gaps(known: readonly Aim[], ground: readonly Position[], step: number, extent: number): readonly Aim[] {
  const count = known.length;
  const size = count + 3;
  const [lon, lat] = (known[0] as Aim).at;
  // Flat coordinates in units of the chart, measured from the first point so a
  // chart across the 180° line is not cut in two.
  const flat = (at: Position): [number, number] => [
    (((((at[0] - lon + 180) % 360) + 360) % 360) - 180) * Math.cos(lat * RADIANS) * (KM_PER_DEGREE / extent),
    (at[1] - lat) * (KM_PER_DEGREE / extent),
  ];
  const bend = (a: readonly [number, number], b: readonly [number, number]): number => {
    const square = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
    return square === 0 ? 0 : square * Math.log(square);
  };
  const places = known.map(({ at }) => flat(at));
  const rows = places.map((place, i) => {
    const row = new Float64Array(size + 1);
    places.forEach((other, j) => (row[j] = bend(place, other)));
    row[i] = (row[i] as number) + GIVE;
    row.set([1, place[0], place[1], (known[i] as Aim).value - NORMAL], count);
    return row;
  });
  for (let k = 0; k < 3; k += 1) {
    const row = new Float64Array(size + 1);
    places.forEach((place, j) => (row[j] = k === 0 ? 1 : place[k - 1] as number));
    rows.push(row);
  }
  const weights = eliminate(rows);
  if (weights === null) return [];
  const out: Aim[] = [];
  for (const at of ground) {
    const place = flat(at);
    let value = NORMAL + (weights[count] as number) + (weights[count + 1] as number) * place[0] + (weights[count + 2] as number) * place[1];
    let nearest = Infinity;
    known.forEach((aim, i) => {
      value += (weights[i] as number) * bend(place, places[i] as [number, number]);
      nearest = Math.min(nearest, kilometres(at, aim.at));
    });
    if (nearest > extent / 60) {
      out.push({ at, value, weight: 2 / step / (1 + (nearest / (extent / 8)) ** 2) });
    }
  }
  return out;
}

/** Gaussian elimination with pivoting; the last column is the right-hand side. */
function eliminate(rows: Float64Array[]): Float64Array | null {
  const size = rows.length;
  for (let k = 0; k < size; k += 1) {
    let pivot = k;
    for (let i = k + 1; i < size; i += 1) {
      if (Math.abs((rows[i] as Float64Array)[k] as number) > Math.abs((rows[pivot] as Float64Array)[k] as number)) pivot = i;
    }
    [rows[k], rows[pivot]] = [rows[pivot] as Float64Array, rows[k] as Float64Array];
    const top = rows[k] as Float64Array;
    if (Math.abs(top[k] as number) < 1e-12) return null;
    for (let i = k + 1; i < size; i += 1) {
      const row = rows[i] as Float64Array;
      const share = (row[k] as number) / (top[k] as number);
      if (share === 0) continue;
      for (let j = k; j <= size; j += 1) row[j] = (row[j] as number) - share * (top[j] as number);
    }
  }
  const out = new Float64Array(size);
  for (let k = size - 1; k >= 0; k -= 1) {
    const row = rows[k] as Float64Array;
    let sum = row[size] as number;
    for (let j = k + 1; j < size; j += 1) sum -= (row[j] as number) * (out[j] as number);
    out[k] = sum / (row[k] as number);
  }
  return out;
}

/** The smallest difference between two traced isobars: the chart's interval. */
function interval(traces: readonly Trace[]): number {
  const values = [...new Set(traces.map(({ value }) => value))].sort((a, b) => a - b);
  let step = Infinity;
  for (let i = 1; i < values.length; i += 1) step = Math.min(step, (values[i] as number) - (values[i - 1] as number));
  return Number.isFinite(step) ? step : 4;
}

/** How close a fit is worth chasing, as a share of the chart: a few pixels. */
const CLOSE = 0.004;

/**
 * The centres whose isobars run through the traced lines.
 *
 * `letters` are the highs and lows the chart prints. Each stays where it is and
 * keeps its pressure, and the added centres are made to cancel out there, so the
 * number given is the number the map prints. Only its size and shape are the
 * fit's to choose.
 *
 * `ground` is a spread of places over the whole map, for holding the parts of it
 * that nobody traced; see {@link gaps}.
 */
export function fitCentres(
  traces: readonly Trace[],
  letters: readonly PressureCentre[],
  ground: readonly Position[],
): Fit {
  const points = traces.flatMap(({ value, through }) => through.map((at) => ({ at, value })));
  let extent = 0;
  for (const a of points) for (const b of points) extent = Math.max(extent, kilometres(a.at, b.at));
  extent = Math.max(extent, 200);
  const close = extent * CLOSE;
  const slope = slopes(traces, extent);
  const aims: Aim[] = points.map(({ at, value }, i) => ({ at, value, weight: 1 / ((slope[i] as number) * close) }));
  for (const { at, value } of letters) aims.push({ at, value, weight: 1 / LETTER.searching });
  aims.push(...gaps(aims, ground, interval(traces), extent));

  // A letter's size on the form is whatever it was dropped with, so each starts
  // round and ordinary rather than from that.
  const pieces: Piece[] = letters.map((letter) => ({
    from: letter.at,
    letter,
    shape: [0, 0, letter.value - NORMAL, Math.log(extent / 6), 0, 0],
  }));
  for (const { shape } of pieces) within(shape);
  const missed = (): Float64Array => {
    const centres = pieces.map((piece) => centreOf(piece, piece.shape));
    return Float64Array.from(aims, ({ at, value, weight }) => (pressureAt(centres, at) - value) * weight);
  };
  // Where the map has come out flatter than the chart, the same miss in pressure
  // moves the line further, so those clicks count for more from here on.
  const weigh = (): void => {
    const centres = pieces.map((piece) => centreOf(piece, piece.shape));
    points.forEach(({ at, value }, i) => {
      const reach = extent / 100;
      const east = pressureAt(centres, beside(at, reach, Math.PI / 2)) - pressureAt(centres, beside(at, reach, -Math.PI / 2));
      const north = pressureAt(centres, beside(at, reach, 0)) - pressureAt(centres, beside(at, reach, Math.PI));
      const chart = slope[i] as number;
      const here = Math.min(chart, Math.max(chart / FLATTER, Math.hypot(east, north) / (2 * reach)));
      aims[i] = { at, value, weight: 1 / (here * close) };
    });
  };

  // Every search below asks how far apart the same points are.
  const apart = aims.map((a) => Float64Array.from(aims, (b) => kilometres(a.at, b.at)));

  let cost = pieces.length > 0 ? adjust(pieces, [], aims, extent, 30) : missed().reduce((sum, miss) => sum + miss * miss, 0);
  let stuck = 0;
  while (pieces.length < MOST && stuck < 2 && quantile([...missed()].slice(0, points.length).map(Math.abs), 0.95) > 1.5) {
    // Not before there is a map to speak of: one or two centres are flat nearly
    // everywhere, and every click would count for more.
    if (pieces.length > 2) {
      weigh();
      cost = adjust(pieces, [], aims, extent, 0);
    }
    const off = missed();
    let best: Piece | null = null;
    let lowest = Infinity;
    for (const reach of [extent / 14, extent / 7, extent / 3.5]) {
      // Where the lines are missed by most, all on the same side, within reach.
      let at: Position = (aims[0] as Aim).at;
      let heaviest = 0;
      let depth = 0;
      aims.forEach((aim, a) => {
        const distances = apart[a] as Float64Array;
        let pull = 0;
        let near = 0;
        let pressure = 0;
        aims.forEach((other, i) => {
          const share = Math.exp(-(((distances[i] as number) / reach) ** 2));
          pull += share * (off[i] as number);
          pressure += (share * (off[i] as number)) / other.weight;
          near += share;
        });
        const weight = Math.abs(pull) / Math.sqrt(near);
        if (weight > heaviest) [heaviest, at, depth] = [weight, aim.at, -pressure / near];
      });
      const piece: Piece = { from: at, letter: null, shape: [0, 0, depth, Math.log(reach), 0, 0] };
      within(piece.shape);
      const reached = adjust([piece], pieces, aims, extent, 12);
      if (reached < lowest) [best, lowest] = [piece, reached];
    }
    if (best === null) break;
    const before = pieces.map((piece) => piece.shape);
    pieces.push(best);
    const next = adjust(pieces, [], aims, extent, ROUNDS);
    if (!(next < cost)) {
      pieces.pop();
      pieces.forEach((piece, i) => (piece.shape = before[i] as Shape));
      break;
    }
    stuck = next > cost * 0.95 ? stuck + 1 : 0;
    cost = next;
  }
  letters.forEach(({ at, value }, i) => {
    aims[points.length + i] = { at, value, weight: 1 / LETTER.settling };
  });
  for (let i = 0; i < 3; i += 1) {
    weigh();
    adjust(pieces, [], aims, extent, 20);
  }
  const centres = pieces.map((piece) => centreOf(piece, piece.shape));
  const off = points.map(({ at, value }) => distanceToLine(centres, at, value, extent));
  return { centres, typical: quantile(off, 0.5), worst: quantile(off, 0.95) };
}

/**
 * The centres with a fit taken off again.
 *
 * A fit changes two things: the centres without a letter, and the size and shape
 * of the ones with one. Those go back to what they were `before`. The letters
 * themselves are the person's, so a number typed or a low placed since the fit
 * is kept rather than undone along with it.
 *
 * `before` is null when the fit was made on another visit and what came before it
 * is not known. The letters then go back to the size and shape of a new one.
 */
export function unfit(
  now: readonly PressureCentre[],
  before: readonly PressureCentre[] | null,
): readonly PressureCentre[] {
  const lettered = (centre: PressureCentre): boolean => centre.mark !== false;
  if (before === null) return now.filter(lettered).map(({ at, value }) => ({ at, value }));
  const letters = now.filter(lettered).map((centre) => {
    const was = before.find(({ at, mark }) => mark !== false && at[0] === centre.at[0] && at[1] === centre.at[1]);
    return was === undefined ? centre : { ...was, value: centre.value };
  });
  return [...letters, ...before.filter((centre) => !lettered(centre))];
}

/** A fitted centre with its numbers rounded to what a link keeps. */
export function tidy(centre: PressureCentre): PressureCentre {
  const round = (value: number, places: number): number => Number(value.toFixed(places));
  return {
    ...centre,
    at: centre.mark === false ? [round(centre.at[0], 2), round(centre.at[1], 2)] : centre.at,
    value: round(centre.value, 1),
    radius: round(centre.radius ?? 1200, 0),
    stretch: round(centre.stretch ?? 1, 2),
    angle: round(centre.angle ?? 0, 1),
  };
}
