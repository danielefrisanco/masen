import { ICONS } from "./icons.js";

/**
 * The nine weather marks, in seven styles.
 *
 * One vocabulary and several hands, because no single drawing suited every map:
 * a forecast for the public wants a yellow sun, and a house style in one colour
 * does not. So the style is an option on the map, and `kind: "rain"` means rain
 * in all of them.
 *
 * - `solid`, `soft`, `outline`, `bold` — one ink, straight on the map.
 * - `white` — the solid shapes in white, for a dark or a coloured ground.
 * - `colour` — several colours, straight on the map.
 * - `badge` — the soft shapes on a disc whose colour says the weather. The only
 *   one with a disc.
 *
 * `solid` is the set in `icons/`, vendored through the same checks as the rest,
 * and it is what `ICONS` answers with. The others are drawn here from a few
 * shared shapes: one cloud, one drop, one bolt, one flake.
 *
 * **Nothing here names a colour.** A part says what it is *of* — sun, rain, the
 * edge of a cloud — as `data-paint`, and the theme's `--weather-*` and
 * `--badge-*` tokens say what that looks like. Same bargain as the choropleth's
 * `data-bin`.
 *
 * Where two shapes overlap in one ink there is a gap between them, and it is a
 * hole in the drawing rather than a line in the ground's colour: with no disc
 * underneath, the ground may be land, sea or a border.
 */

export const WEATHER_ICON_STYLES = Object.freeze([
  "solid",
  "white",
  "soft",
  "outline",
  "bold",
  "colour",
  "badge",
] as const);

export type WeatherIconStyle = (typeof WEATHER_ICON_STYLES)[number];

export function isWeatherIconStyle(value: string): value is WeatherIconStyle {
  return (WEATHER_ICON_STYLES as readonly string[]).includes(value);
}

/** What a part is a picture of, which is also the token that colours it. */
export type WeatherPaint = `weather-${string}` | `badge-${string}`;

/** `ink` is the map's own, the colour its names are set in. */
type Paint = WeatherPaint | "ink";

export interface IconPart {
  readonly d: string;
  readonly paint: Paint;
  /** Set on a part drawn as a stroke: its width, on the 15-unit grid. */
  readonly line?: number;
}

export interface WeatherIcon {
  readonly parts: readonly IconPart[];
  /** The disc's colour, `null` when it stands on the map with none. */
  readonly disc: WeatherPaint | null;
}

const n = (value: number): string => String(Math.round(value * 100) / 100);

/** A cloud, 14 wide and 9 high at scale 1, from its top-left corner. */
function cloud(x: number, y: number, k: number): string {
  const p = (px: number, py: number): string => `${n(x + px * k)},${n(y + py * k)}`;
  const a = (r: number, px: number, py: number): string =>
    `A${n(r * k)},${n(r * k)} 0 0 1 ${p(px, py)}`;
  return `M${p(3.2, 9)} ${a(3.1, 2.7, 2.95)} ${a(2.9, 5.3, 1.9)} ${a(4, 11.6, 3.4)} ${a(2.85, 11.3, 9)} Z`;
}

function drop(x: number, y: number, k: number): string {
  const p = (px: number, py: number): string => `${n(x + px * k)},${n(y + py * k)}`;
  const r = n(1.4 * k);
  return (
    `M${p(0, -2)} C${p(0.9, -0.7)} ${p(1.4, 0)} ${p(1.4, 0.8)} ` +
    `A${r},${r} 0 0 1 ${p(-1.4, 0.8)} C${p(-1.4, 0)} ${p(-0.9, -0.7)} ${p(0, -2)} Z`
  );
}

function bolt(x: number, y: number, k: number): string {
  const points = [[0.9, -3.6], [-2.3, 0.6], [-0.3, 0.6], [-1, 3.6], [2.4, -0.9], [0.3, -0.9]] as const;
  return `M${points.map(([px, py]) => `${n(x + px * k)},${n(y + py * k)}`).join(" L")} Z`;
}

function disc(x: number, y: number, r: number): string {
  return `M${n(x - r)},${n(y)} A${n(r)},${n(r)} 0 1 1 ${n(x + r)},${n(y)} A${n(r)},${n(r)} 0 1 1 ${n(x - r)},${n(y)} Z`;
}

const segment = (x1: number, y1: number, x2: number, y2: number): string =>
  `M${n(x1)},${n(y1)} L${n(x2)},${n(y2)}`;

const polar = (x: number, y: number, r: number, degrees: number): [number, number] => {
  const t = (degrees * Math.PI) / 180;
  return [x + r * Math.cos(t), y + r * Math.sin(t)];
};

function rays(x: number, y: number, from: number, to: number, angles: readonly number[]): string {
  return angles
    .map((angle) => segment(...polar(x, y, from, angle), ...polar(x, y, to, angle)))
    .join(" ");
}

function flake(x: number, y: number, r: number, branched: boolean): string {
  const arms: string[] = [];
  for (let k = 0; k < 6; k++) {
    const angle = 90 + 60 * k;
    arms.push(segment(x, y, ...polar(x, y, r, angle)));
    if (!branched) continue;
    const at = polar(x, y, 0.55 * r, angle);
    for (const turn of [-55, 55]) {
      arms.push(segment(...at, ...polar(...at, 0.34 * r, angle + turn)));
    }
  }
  return arms.join(" ");
}

const ALL_ROUND = [0, 45, 90, 135, 180, 225, 270, 315];
/** The rays a sun still shows with a cloud over its lower left. */
const OVER_CLOUD = [180, 225, 270, 315, 0, 45];

const GUSTS =
  "M1.2,5.6 H8.6 A2.1,2.1 0 1 0 6.6,3.1 M1.2,8.4 H11.2 A2.2,2.2 0 1 1 9.1,11.2 M1.2,11.2 H6";
const banks = (upper: number, lower: number): string =>
  `${segment(2.2, upper, 11.5, upper)} ${segment(4, lower, 13, lower)}`;
const WAVES = [4, 7.5, 11].map((y) => `M1.3,${y} q1.55,-1.7 3.1,0 t3.1,0 t3.1,0 t3.1,0`).join(" ");
const HIGH_CLOUD = cloud(0.6, 0.2, 0.97);
const LOW_CLOUD = cloud(0.3, 6.2, 0.85);
const WHOLE_CLOUD = cloud(0.3, 3, 1.02);
const DROPS = [drop(3.9, 12, 0.95), drop(7.6, 13, 0.95), drop(11.3, 12, 0.95)].join(" ");
const flakes = (y: number): string => `${flake(4.6, y, 1.7, false)} ${flake(10.4, y, 1.7, false)}`;
const BOLT = bolt(7.6, 10.8, 1.1);

/** A bolt with its corners rounded, by a thin line in its own colour. */
const struck = (d: string, paint: Paint, k: number): IconPart[] => [
  fill(d, paint),
  line(d, paint, 0.6 * k),
];
const fill = (d: string, paint: Paint): IconPart => ({ d, paint });
const line = (d: string, paint: Paint, width: number): IconPart => ({ d, paint, line: width });

type Drawing = Readonly<Record<string, readonly IconPart[]>>;

/**
 * The five shapes with a piece taken out of them.
 *
 * Cut once, offline, by subtracting the neighbouring shape widened by the gap,
 * and kept as outlines: doing it in the document would take a mask, which
 * design tools drop, and doing it here would take a geometry dependency.
 */
const SUN_BEHIND =
  "M10.48,0.35 L10.5,0.5 L10.5,0.9 L10.49,1.02 L10.43,1.18 L10.38,1.26 L10.3,1.34 L10.21,1.41 L10.1,1.46 L9.99,1.49 L9.87,1.5 L9.75,1.48 L9.64,1.44 L9.54,1.38 L9.46,1.3 L9.37,1.18 L9.31,1.02 L9.3,0.9 L9.3,0.47 L9.32,0.35 L9.36,0.24 L9.42,0.14 L9.5,0.06 L9.62,-0.03 L9.75,-0.08 L9.93,-0.1 L10.07,-0.07 L10.23,0 L10.34,0.1 L10.43,0.22 Z M13.7,2.1 L13.6,2.25 L13.25,2.59 L13.15,2.66 L13.07,2.7 L12.9,2.73 L12.78,2.72 L12.67,2.7 L12.56,2.64 L12.47,2.57 L12.39,2.49 L12.33,2.39 L12.29,2.28 L12.27,2.16 L12.28,2.04 L12.3,1.93 L12.36,1.82 L12.43,1.73 L12.73,1.42 L12.82,1.35 L12.95,1.28 L13.12,1.25 L13.27,1.26 L13.44,1.32 L13.56,1.4 L13.65,1.51 L13.72,1.65 L13.75,1.79 L13.75,1.94 Z M6.9,1.3 L7.05,1.4 L7.39,1.75 L7.48,1.9 L7.52,2.01 L7.53,2.1 L7.52,2.22 L7.5,2.33 L7.44,2.44 L7.37,2.53 L7.29,2.61 L7.19,2.67 L7.08,2.71 L6.96,2.73 L6.84,2.72 L6.73,2.7 L6.62,2.64 L6.53,2.57 L6.22,2.27 L6.15,2.18 L6.07,2.02 L6.05,1.88 L6.06,1.73 L6.12,1.56 L6.2,1.44 L6.31,1.35 L6.47,1.27 L6.62,1.25 L6.76,1.26 Z M12.69,4.83 L12.7,5.1 L12.69,5.37 L12.66,5.58 L12.6,5.85 L12.54,6.04 L12.43,6.3 L12.34,6.48 L12.19,6.71 L12.02,6.93 L11.88,7.08 L11.68,7.26 L11.46,7.43 L11.22,7.57 L11.03,7.66 L10.78,7.76 L10.52,7.83 L10.21,7.46 L9.84,7.1 L9.52,6.85 L9.08,6.58 L8.62,6.37 L8.16,6.21 L7.76,6.12 L7.27,6.07 L7.17,5.71 L7.11,5.37 L7.1,5.1 L7.11,4.83 L7.15,4.55 L7.22,4.29 L7.31,4.03 L7.43,3.78 L7.57,3.54 L7.74,3.32 L7.92,3.12 L8.12,2.94 L8.34,2.77 L8.58,2.63 L8.83,2.51 L9.09,2.42 L9.35,2.35 L9.63,2.31 L9.9,2.3 L10.17,2.31 L10.45,2.35 L10.71,2.42 L10.97,2.51 L11.22,2.63 L11.46,2.77 L11.68,2.94 L11.88,3.12 L12.06,3.32 L12.23,3.54 L12.37,3.78 L12.49,4.03 L12.58,4.29 L12.65,4.55 Z M14.67,5.67 L14.53,5.7 L14.01,5.69 L13.84,5.64 L13.74,5.58 L13.68,5.52 L13.6,5.43 L13.55,5.33 L13.51,5.22 L13.5,5.1 L13.51,4.98 L13.55,4.87 L13.6,4.77 L13.68,4.68 L13.82,4.57 L13.98,4.51 L14.1,4.5 L14.5,4.5 L14.62,4.51 L14.73,4.55 L14.83,4.6 L14.92,4.68 L15.01,4.79 L15.07,4.93 L15.1,5.07 L15.08,5.25 L15.03,5.38 L14.94,5.5 L14.81,5.61 Z M5.1,4.54 L5.27,4.5 L5.76,4.5 L5.85,4.52 L5.96,4.56 L6.1,4.66 L6.18,4.74 L6.24,4.84 L6.28,4.95 L6.3,5.07 L6.29,5.19 L6.26,5.3 L6.21,5.41 L6.14,5.5 L6.06,5.58 L5.96,5.64 L5.85,5.68 L5.73,5.7 L5.3,5.7 L5.18,5.69 L5.04,5.64 L4.9,5.54 L4.8,5.43 L4.73,5.27 L4.7,5.13 L4.71,4.98 L4.77,4.82 L4.86,4.7 L4.97,4.6 Z M12.9,8.9 L12.75,8.8 L12.41,8.45 L12.36,8.38 L12.3,8.27 L12.27,8.1 L12.28,7.98 L12.3,7.87 L12.36,7.76 L12.43,7.67 L12.51,7.59 L12.61,7.53 L12.72,7.49 L12.84,7.47 L12.96,7.48 L13.07,7.5 L13.18,7.56 L13.27,7.63 L13.58,7.93 L13.65,8.02 L13.72,8.15 L13.75,8.32 L13.74,8.47 L13.68,8.64 L13.6,8.76 L13.49,8.85 L13.35,8.92 L13.21,8.95 L13.06,8.95 Z";
const CLOUD_STRUCK =
  "M11.56,8.93 L11.37,8.93 L11.2,8.75 L11.04,8.62 L10.85,8.52 L10.66,8.44 L10.52,8.41 L10.31,8.38 L9.71,8.38 L10.01,7.01 L10.02,6.87 L10.01,6.66 L9.97,6.45 L9.92,6.32 L9.83,6.13 L9.71,5.95 L9.57,5.8 L9.41,5.67 L9.22,5.56 L9.03,5.48 L8.82,5.43 L8.61,5.41 L8.33,5.43 L8.06,5.51 L7.81,5.64 L7.7,5.72 L7.54,5.87 L5.2,8.93 L3.7,8.93 L3.33,8.86 L2.96,8.74 L2.73,8.63 L2.39,8.44 L2.19,8.29 L1.99,8.12 L1.82,7.93 L1.58,7.63 L1.45,7.41 L1.28,7.06 L1.16,6.7 L1.11,6.45 L1.07,6.19 L1.06,5.94 L1.08,5.68 L1.11,5.43 L1.16,5.18 L1.29,4.81 L1.45,4.46 L1.66,4.14 L1.91,3.85 L2.1,3.67 L2.3,3.51 L2.63,3.31 L2.98,3.14 L3.22,3.06 L3.46,2.8 L3.73,2.57 L4.03,2.38 L4.35,2.23 L4.69,2.12 L5.03,2.05 L5.39,2.02 L5.74,2.04 L5.92,1.9 L6.2,1.7 L6.5,1.53 L6.71,1.44 L7.13,1.28 L7.35,1.22 L7.69,1.15 L8.03,1.11 L8.26,1.11 L8.72,1.13 L9.06,1.19 L9.28,1.24 L9.71,1.38 L10.02,1.53 L10.42,1.76 L10.78,2.03 L11.04,2.27 L11.26,2.52 L11.47,2.8 L11.65,3.09 L11.85,3.5 L12.2,3.6 L12.42,3.7 L12.63,3.81 L12.93,4.02 L13.19,4.26 L13.43,4.53 L13.62,4.83 L13.78,5.16 L13.89,5.5 L13.94,5.74 L13.98,6.1 L13.96,6.46 L13.93,6.69 L13.84,7.04 L13.76,7.27 L13.65,7.48 L13.46,7.79 L13.32,7.98 L13.07,8.24 L12.88,8.39 L12.58,8.59 L12.37,8.7 L12.03,8.83 L11.8,8.89 Z";
const LINED_SUN_BEHIND =
  "M10.48,0.35 L10.5,0.5 L10.49,1.09 L10.44,1.26 L10.34,1.4 L10.26,1.48 L10.16,1.54 L10.05,1.58 L9.93,1.6 L9.81,1.59 L9.7,1.56 L9.59,1.51 L9.5,1.44 L9.42,1.36 L9.36,1.26 L9.32,1.15 L9.3,1.03 L9.31,0.41 L9.36,0.24 L9.46,0.1 L9.59,-0.01 L9.73,-0.07 L9.87,-0.1 L10.05,-0.08 L10.21,-0.01 L10.32,0.08 L10.43,0.22 Z M13.77,2.13 L13.67,2.28 L13.25,2.69 L13.1,2.78 L12.93,2.83 L12.81,2.83 L12.7,2.8 L12.59,2.76 L12.49,2.69 L12.41,2.61 L12.34,2.51 L12.3,2.4 L12.27,2.29 L12.27,2.17 L12.3,2.03 L12.36,1.92 L12.43,1.83 L12.87,1.39 L13.02,1.31 L13.16,1.28 L13.34,1.29 L13.48,1.33 L13.63,1.43 L13.72,1.54 L13.79,1.67 L13.82,1.82 L13.82,1.96 Z M6.83,1.33 L6.98,1.43 L7.39,1.85 L7.48,2 L7.53,2.17 L7.53,2.29 L7.5,2.4 L7.46,2.51 L7.39,2.61 L7.31,2.69 L7.21,2.76 L7.1,2.8 L6.99,2.83 L6.87,2.83 L6.76,2.8 L6.62,2.74 L6.53,2.67 L6.09,2.23 L6.02,2.11 L5.98,1.94 L5.98,1.79 L6.02,1.65 L6.11,1.5 L6.22,1.39 L6.35,1.32 L6.52,1.28 L6.66,1.28 Z M13.05,4.81 L13.07,5.12 L13.07,5.43 L13.03,5.74 L12.96,6.05 L12.86,6.34 L12.74,6.63 L12.58,6.9 L12.4,7.15 L12.2,7.39 L11.97,7.6 L11.73,7.8 L11.46,7.96 L11.19,8.1 L10.9,8.21 L10.6,8.3 L10.29,8.35 L10.06,8.37 L9.82,8.37 L9.57,8.07 L9.37,7.87 L9.23,7.75 L9.08,7.64 L8.84,7.48 L8.5,7.31 L8.24,7.21 L7.97,7.13 L7.69,7.08 L7.32,7.05 L7.1,6.7 L6.94,6.34 L6.82,5.97 L6.75,5.59 L6.73,5.28 L6.73,4.97 L6.77,4.66 L6.84,4.35 L6.94,4.06 L7.06,3.77 L7.22,3.5 L7.4,3.25 L7.6,3.01 L7.83,2.8 L8.07,2.6 L8.34,2.44 L8.61,2.3 L8.9,2.19 L9.2,2.1 L9.51,2.05 L9.82,2.03 L10.13,2.03 L10.44,2.07 L10.75,2.14 L11.04,2.24 L11.33,2.36 L11.6,2.52 L11.85,2.7 L12.09,2.9 L12.3,3.13 L12.5,3.37 L12.66,3.64 L12.8,3.91 L12.91,4.2 L13,4.5 Z M11.71,5.42 L11.72,5.24 L11.72,5.07 L11.7,4.89 L11.66,4.71 L11.6,4.54 L11.53,4.38 L11.44,4.22 L11.34,4.08 L11.22,3.94 L11.09,3.82 L10.95,3.71 L10.8,3.61 L10.64,3.53 L10.47,3.47 L10.3,3.42 L10.12,3.39 L9.94,3.38 L9.77,3.38 L9.59,3.4 L9.41,3.44 L9.24,3.5 L9.08,3.57 L8.92,3.66 L8.78,3.76 L8.64,3.88 L8.52,4.01 L8.41,4.15 L8.31,4.3 L8.23,4.46 L8.17,4.63 L8.12,4.8 L8.09,4.98 L8.08,5.16 L8.08,5.33 L8.1,5.51 L8.14,5.69 L8.2,5.86 L8.27,6.02 L8.36,6.18 L8.46,6.32 L8.58,6.46 L8.71,6.58 L8.85,6.69 L9,6.79 L9.16,6.87 L9.33,6.93 L9.5,6.98 L9.68,7.01 L9.86,7.02 L10.03,7.02 L10.21,7 L10.39,6.96 L10.56,6.9 L10.72,6.83 L10.88,6.74 L11.02,6.64 L11.16,6.52 L11.28,6.39 L11.39,6.25 L11.49,6.1 L11.57,5.94 L11.63,5.77 L11.68,5.6 Z M14.77,5.77 L14.63,5.8 L14.04,5.8 L13.87,5.75 L13.72,5.66 L13.64,5.58 L13.57,5.48 L13.53,5.37 L13.5,5.26 L13.5,5.14 L13.53,5.03 L13.57,4.92 L13.64,4.82 L13.72,4.74 L13.84,4.66 L13.95,4.62 L14.07,4.6 L14.69,4.61 L14.86,4.66 L14.98,4.74 L15.1,4.87 L15.16,5 L15.2,5.14 L15.19,5.32 L15.13,5.48 L15.04,5.6 L14.91,5.71 Z M5,4.64 L5.17,4.6 L5.76,4.6 L5.93,4.65 L6.08,4.74 L6.16,4.82 L6.23,4.92 L6.27,5.03 L6.3,5.14 L6.3,5.26 L6.27,5.37 L6.23,5.48 L6.16,5.58 L6.08,5.66 L5.96,5.74 L5.85,5.78 L5.73,5.8 L5.11,5.79 L4.94,5.74 L4.82,5.66 L4.7,5.53 L4.64,5.4 L4.6,5.23 L4.61,5.08 L4.66,4.94 L4.74,4.82 L4.87,4.7 Z M12.97,9.07 L12.82,8.97 L12.41,8.55 L12.32,8.4 L12.27,8.23 L12.27,8.11 L12.3,8 L12.34,7.89 L12.41,7.79 L12.49,7.71 L12.59,7.64 L12.7,7.6 L12.81,7.57 L12.96,7.58 L13.07,7.6 L13.18,7.66 L13.27,7.73 L13.71,8.17 L13.78,8.29 L13.82,8.46 L13.82,8.61 L13.77,8.78 L13.69,8.9 L13.58,9.01 L13.45,9.08 L13.28,9.12 L13.14,9.12 Z";
const LINED_CLOUD_STRUCK =
  "M2.98,3.03 L3.24,2.77 L3.53,2.55 L3.79,2.39 L4.06,2.26 L4.39,2.13 L4.74,2.04 L5.09,1.99 L5.48,1.99 L5.87,1.72 L6.22,1.54 L6.66,1.36 L7.03,1.25 L7.4,1.18 L7.75,1.14 L8.02,1.13 L8.37,1.15 L8.74,1.2 L9,1.25 L9.34,1.35 L9.69,1.48 L9.93,1.59 L10.25,1.78 L10.54,1.98 L10.83,2.21 L11.11,2.49 L11.35,2.77 L11.56,3.08 L11.78,3.46 L12.02,3.55 L12.26,3.67 L12.5,3.81 L12.72,3.97 L12.93,4.15 L13.12,4.35 L13.3,4.57 L13.44,4.77 L13.58,5.04 L13.74,5.42 L13.85,5.82 L13.91,6.22 L13.92,6.61 L13.87,7.02 L13.77,7.42 L13.66,7.71 L13.49,8.05 L13.32,8.31 L13.06,8.63 L12.78,8.89 L12.45,9.13 L12.18,9.28 L11.83,9.44 L11.48,9.54 L11.46,9.4 L11.41,9.2 L11.33,9.02 L11.22,8.85 L11.09,8.69 L10.94,8.56 L10.77,8.45 L10.64,8.39 L11.02,8.39 L11.16,8.37 L11.41,8.3 L11.64,8.2 L11.86,8.07 L12.06,7.91 L12.24,7.72 L12.39,7.52 L12.51,7.3 L12.61,7.06 L12.67,6.81 L12.7,6.56 L12.7,6.31 L12.66,6.05 L12.56,5.73 L12.45,5.5 L12.31,5.28 L12.21,5.15 L12.09,5.03 L11.89,4.87 L11.6,4.69 L11.36,4.6 L11.1,4.52 L10.99,4.46 L10.92,4.4 L10.81,4.26 L10.71,4.03 L10.58,3.8 L10.33,3.44 L10.15,3.24 L9.96,3.06 L9.6,2.8 L9.37,2.67 L9.13,2.56 L8.88,2.48 L8.62,2.41 L8.36,2.37 L8.1,2.35 L7.83,2.35 L7.57,2.38 L7.14,2.48 L6.73,2.64 L6.42,2.81 L6.2,2.96 L6.01,3.11 L5.87,3.18 L5.69,3.22 L5.34,3.2 L5.03,3.23 L4.72,3.3 L4.46,3.41 L4.27,3.52 L4.09,3.65 L3.93,3.8 L3.76,3.98 L3.67,4.06 L3.57,4.11 L3.33,4.2 L3.16,4.27 L2.84,4.47 L2.56,4.71 L2.32,5 L2.14,5.32 L2.01,5.67 L1.95,6.04 L1.95,6.41 L2.01,6.78 L2.13,7.13 L2.31,7.45 L2.55,7.74 L2.83,7.99 L3.06,8.14 L3.4,8.29 L3.67,8.37 L3.82,8.39 L5.63,8.39 L4.71,9.61 L3.69,9.6 L3.27,9.52 L3.01,9.44 L2.74,9.34 L2.34,9.12 L2.12,8.97 L1.89,8.79 L1.56,8.47 L1.3,8.12 L1.15,7.88 L1.03,7.64 L0.87,7.21 L0.79,6.93 L0.75,6.67 L0.72,6.21 L0.74,5.92 L0.77,5.66 L0.87,5.23 L1.04,4.8 L1.17,4.55 L1.31,4.32 L1.59,3.96 L1.8,3.75 L2,3.58 L2.37,3.32 L2.61,3.19 Z";
const THERMOMETER =
  "M5.4,8.6 L5.4,2.9 L5.44,2.59 L5.52,2.29 L5.6,2.1 L5.7,1.92 L5.81,1.75 L5.94,1.59 L6.09,1.44 L6.25,1.31 L6.42,1.2 L6.6,1.1 L6.79,1.02 L6.99,0.96 L7.19,0.92 L7.4,0.9 L7.6,0.9 L7.81,0.92 L8.01,0.96 L8.21,1.02 L8.4,1.1 L8.67,1.25 L8.91,1.44 L9.06,1.59 L9.19,1.75 L9.35,2.01 L9.44,2.2 L9.54,2.49 L9.58,2.69 L9.6,3 L9.6,8.6 L9.83,8.81 L10.05,9.05 L10.24,9.31 L10.41,9.59 L10.55,9.88 L10.63,10.11 L10.72,10.42 L10.78,10.74 L10.8,11.15 L10.78,11.55 L10.7,11.95 L10.58,12.33 L10.41,12.7 L10.2,13.05 L9.95,13.36 L9.66,13.64 L9.4,13.84 L9.13,14.02 L8.84,14.16 L8.54,14.28 L8.22,14.37 L7.9,14.42 L7.58,14.45 L7.26,14.44 L6.94,14.4 L6.62,14.33 L6.31,14.22 L6.02,14.09 L5.73,13.93 L5.47,13.75 L5.22,13.54 L5,13.3 L4.8,13.05 L4.63,12.77 L4.48,12.48 L4.37,12.18 L4.28,11.87 L4.22,11.55 L4.2,11.23 L4.21,10.9 L4.25,10.58 L4.32,10.27 L4.42,9.96 L4.55,9.66 L4.71,9.38 L4.9,9.12 L5.11,8.87 Z M8.15,8.8 L8.12,8.61 L8.04,8.44 L7.91,8.3 L7.75,8.2 L7.56,8.15 L7.37,8.16 L7.19,8.23 L7.04,8.34 L6.93,8.49 L6.88,8.61 L6.86,8.7 L6.85,9.85 L6.7,9.93 L6.58,10.02 L6.47,10.11 L6.34,10.25 L6.25,10.37 L6.16,10.53 L6.05,10.8 L6,11.09 L6.01,11.38 L6.08,11.67 L6.19,11.94 L6.36,12.18 L6.58,12.38 L6.83,12.54 L7.1,12.65 L7.39,12.7 L7.68,12.69 L7.97,12.62 L8.24,12.51 L8.48,12.34 L8.68,12.12 L8.84,11.87 L8.95,11.6 L8.99,11.35 L9,11.09 L8.96,10.84 L8.87,10.59 L8.75,10.37 L8.59,10.17 L8.39,10 L8.15,9.85 Z";

/** The soft set in one ink. */
const soft = (ink: Paint): Drawing => ({
  sun: [fill(disc(7.5, 7.5, 3.4), ink), line(rays(7.5, 7.5, 5.5, 6.6, ALL_ROUND), ink, 1.5)],
  "partly-cloudy": [
    fill(SUN_BEHIND, ink),
    fill(LOW_CLOUD, ink),
  ],
  cloud: [fill(WHOLE_CLOUD, ink)],
  rain: [fill(HIGH_CLOUD, ink), fill(DROPS, ink)],
  snow: [fill(HIGH_CLOUD, ink), line(flakes(12.2), ink, 0.75)],
  storm: [fill(CLOUD_STRUCK, ink), ...struck(BOLT, ink, 1.1)],
  wind: [line(GUSTS, ink, 1.5)],
  fog: [fill(HIGH_CLOUD, ink), line(banks(11, 13.6), ink, 1.4)],
  frost: [line(flake(7.5, 7.5, 6.6, true), ink, 1.25)],
});

const LINE = 1.35;
const LINED_HIGH = cloud(0.9, 0.9, 0.9);
const LINED_LOW = cloud(0.9, 6.3, 0.8);
const outline: Drawing = {
  sun: [
    line(disc(7.5, 7.5, 2.9), "ink", LINE),
    line(rays(7.5, 7.5, 5.4, 6.6, ALL_ROUND), "ink", LINE),
  ],
  "partly-cloudy": [
    fill(LINED_SUN_BEHIND, "ink"),
    line(LINED_LOW, "ink", 1.28),
  ],
  cloud: [line(cloud(0.7, 3, 0.96), "ink", 1.3)],
  rain: [
    line(LINED_HIGH, "ink", 1.215),
    line([4.6, 7.9, 11.2].map((x) => segment(x, 11.4, x - 0.7, 13.7)).join(" "), "ink", 1.3),
  ],
  snow: [
    line(LINED_HIGH, "ink", 1.215),
    fill([disc(4.2, 11.7, 0.95), disc(7.5, 13.5, 0.95), disc(10.8, 11.7, 0.95)].join(" "), "ink"),
  ],
  storm: [
    fill(LINED_CLOUD_STRUCK, "ink"),
    ...struck(bolt(7.6, 10.6, 1), "ink", 1),
  ],
  wind: [line(GUSTS, "ink", LINE)],
  fog: [line(LINED_HIGH, "ink", 1.215), line(banks(11.4, 13.8), "ink", 1.3)],
  frost: [line(flake(7.5, 7.5, 6.6, true), "ink", 1.1)],
};

const softInk = soft("ink");
const bold: Drawing = {
  sun: softInk["sun"] as readonly IconPart[],
  "partly-cloudy": softInk["partly-cloudy"] as readonly IconPart[],
  cloud: softInk["cloud"] as readonly IconPart[],
  rain: [
    fill([drop(4.3, 5.2, 1.55), drop(10.9, 5.2, 1.55), drop(7.6, 10.9, 1.55)].join(" "), "ink"),
  ],
  snow: [line(flake(7.5, 7.5, 6.4, true), "ink", 1.5)],
  storm: struck(bolt(7.5, 7.5, 1.95), "ink", 1.95),
  wind: [line(GUSTS, "ink", 1.6)],
  fog: [line(WAVES, "ink", 1.6)],
  // A thermometer, so it cannot be taken for the flake that means snow here.
  frost: [
    fill(THERMOMETER, "ink"),
    line(`${segment(12, 3, 14, 3)} ${segment(12, 5.5, 13.4, 5.5)}`, "ink", 1.1),
  ],
};

/** A cloud that has to stand on the map itself: filled, then edged. */
const standing = (
  d: string,
  body: Paint = "weather-cloud",
  edge: Paint = "weather-edge",
): IconPart[] => [fill(d, body), line(d, edge, 0.68)];
const STANDING = cloud(0.6, 0.4, 0.97);
const colour: Drawing = {
  sun: soft("weather-sun")["sun"] as readonly IconPart[],
  "partly-cloudy": [
    fill(disc(9.9, 5.1, 2.8), "weather-sun"),
    line(rays(9.9, 5.1, 4.2, 4.6, OVER_CLOUD), "weather-sun", 1.2),
    ...standing(cloud(0.3, 6.2, 0.88)),
  ],
  cloud: standing(WHOLE_CLOUD),
  rain: [...standing(STANDING), fill(DROPS, "weather-rain")],
  snow: [...standing(STANDING), line(flakes(12.3), "weather-rain", 0.75)],
  storm: [
    ...standing(STANDING, "weather-storm", "weather-storm-edge"),
    ...struck(BOLT, "weather-sun", 1.1),
  ],
  wind: [line(GUSTS, "weather-wind", 1.5)],
  fog: [...standing(STANDING), line(banks(11.2, 13.7), "weather-edge", 1.3)],
  frost: [line(flake(7.5, 7.5, 6.6, true), "weather-rain", 1.25)],
};

export const WEATHER_ICON_NAMES: readonly string[] = Object.freeze(Object.keys(colour));

/** The drawing for a `kind`, or `null` when it is not one of the nine. */
export function weatherIcon(kind: string, style: WeatherIconStyle): WeatherIcon | null {
  if (!Object.hasOwn(colour, kind)) return null;
  if (style === "badge") {
    const on = `badge-${kind}` as const;
    return { parts: soft(`${on}-ink`)[kind] as readonly IconPart[], disc: on };
  }
  if (style === "solid") {
    return { parts: [fill(ICONS[kind] as string, "ink")], disc: null };
  }
  if (style === "white") {
    return { parts: [fill(ICONS[kind] as string, "weather-white")], disc: null };
  }
  const drawing = { colour, soft: softInk, outline, bold }[style];
  return { parts: drawing[kind] as readonly IconPart[], disc: null };
}
