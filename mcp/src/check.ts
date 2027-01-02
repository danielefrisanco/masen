/**
 * Whether the options are ones masen can draw, before it draws them.
 *
 * masen is typed, so it trusts what it is given: a number in quotes leaves its
 * country grey, and a misspelt key is skipped. Here the options were written by
 * a model, so each of those is an answer that says what to change.
 */
import {
  ANCHORS, FRONT_KINDS, LAYERS, PALETTE_NAMES, PROJECTION_NAMES, SURROUNDS, THEME_NAMES, TYPEFACE_NAMES, WEATHER_ICON_STYLES,
  type Arrow, type Callout, type Compass, type Credit, type Front, type Graticule, type LayerName, type MapOptions, type Pin,
  type Pressure, type PressureCentre, type Route, type ScaleBar, type Watermark,
} from "masen-map";
import { z } from "zod";
import { OPTIONS } from "./options.js";

/** What to say about a key that does not exist: the ones that do. */
const keys = (known: readonly string[]): z.core.$ZodErrorMap => (issue) =>
  issue.code === "unrecognized_keys"
    ? `there is no ${(issue["keys"] as string[]).map((key) => `"${key}"`).join(", ")} here. It can have ${known.join(", ")}`
    : undefined;

/**
 * An object with exactly the keys of a masen type. A key that masen gains stops
 * this compiling, and a key it does not have is refused by name.
 */
const only = <T>() => <S extends Record<keyof T, z.ZodType>>(shape: S) =>
  z.strictObject(shape, { error: keys(Object.keys(shape)) });

const text = z.string();
const flag = z.boolean().optional();
const more = z.number().positive().optional();
const any = z.number().optional();
const own = text.optional();
const lonLat = z.tuple([z.number(), z.number()], { error: "expected [longitude, latitude], two numbers" });
const offset = z.tuple([z.number(), z.number()], { error: "expected [right, down], two numbers" }).optional();
const anchor = z.enum(ANCHORS).optional();
const rank = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)], { error: "expected 0, 1, 2 or 3" }).optional();
const countries = z.array(text).optional();
const numbers = z.record(text, z.number());

/** The largest canvas, for a picture that is made in memory. */
const LARGEST = 5000;
const SMALLEST = 50;
const side = z.number().min(SMALLEST).max(LARGEST);
const tall = z.number().positive().max(LARGEST);
/** Lines on the map, such as isobars, closer together than this are a solid colour and take minutes. */
const gap = z.number().min(0.1);

/** A stylesheet can fetch, and can style the page the map is put in. A colour, a width or a font does neither. */
const token = text.refine((value) => !/[;{}<>]|url\s*\(/i.test(value), "expected a plain value, such as a colour or a number");

const live = LAYERS.filter(({ status }) => status === "live").map(({ name }) => name) as [LayerName, ...LayerName[]];

const stop = only<Route["stops"][number]>()({ at: lonLat, label: own, offset, kind: own });
const centre = only<PressureCentre>()({
  at: lonLat, value: z.number(), radius: more, stretch: more, angle: any, mark: flag, id: own,
});

const SCHEMA = only<MapOptions>()({
  region: z.union([
    text,
    z.array(text).min(1),
    z.strictObject({ bbox: z.tuple([z.number(), z.number(), z.number(), z.number()], { error: "expected [west, south, east, north], four numbers" }) }),
    z.looseObject({ type: z.literal("FeatureCollection"), features: z.array(z.unknown()) }),
  ]),
  size: z.tuple([side, side], { error: (issue) => (issue.code === "invalid_type" || issue.code === "too_small" || issue.code === "too_big" ? "expected [width, height], two numbers" : undefined) }).optional(),
  padding: z.number().nonnegative().optional(),
  // "10m" is in masen's type, and it has no data for it.
  detail: z.enum(["110m", "50m"]).optional(),
  projection: z.enum(PROJECTION_NAMES).optional(),
  center: z.union([z.number(), lonLat]).optional(),
  surround: z.enum(SURROUNDS).optional(),
  // masen also takes a path for these three, and reads the file.
  theme: z.enum(THEME_NAMES).optional(),
  palette: z.enum(PALETTE_NAMES).optional(),
  typeface: z.enum(TYPEFACE_NAMES).optional(),
  tokens: z.record(text, token).optional(),
  values: numbers.optional(),
  // The themes have five colours, and a sixth group would have none.
  bins: z.int().min(1).max(5).optional(),
  extrude: z.union([tall, only<Exclude<MapOptions["extrude"], number | undefined>>()({ values: numbers, height: tall.optional() })]).optional(),
  highlight: countries,
  stripe: countries,
  fill: z.literal("political").optional(),
  names: z.record(text, text).optional(),
  title: own,
  placeRank: rank,
  labelRank: rank,
  pins: z.array(only<Pin>()({ at: lonLat, label: own, id: own, kind: own, offset })).optional(),
  weatherIcons: z.enum(WEATHER_ICON_STYLES).optional(),
  callouts: z.array(only<Callout>()({ at: lonLat, text, offset, width: more, id: own, kind: own })).optional(),
  arrows: z.array(only<Arrow>()({ from: lonLat, to: lonLat, bow: any, id: own, kind: own })).optional(),
  routes: z.array(only<Route>()({ stops: z.array(stop).min(2), label: own, marks: flag, colour: own, id: own, kind: own })).optional(),
  pressure: only<Pressure>()({ centres: z.array(centre).min(1), interval: gap.optional(), labels: flag, shading: flag, wind: flag }).optional(),
  fronts: z.array(only<Front>()({ kind: z.enum(FRONT_KINDS), through: z.array(lonLat).min(2), flip: flag, id: own })).optional(),
  neighbours: flag,
  sea: flag,
  seaNames: z.union([z.boolean(), z.literal(1), z.literal(2), z.literal(3)], { error: "expected true, false, 1, 2 or 3" }).optional(),
  water: z.union([z.boolean(), z.array(z.enum(["lake", "river"]))]).optional(),
  terrain: z.union([z.boolean(), z.array(z.enum(["desert", "mountain", "glacier"]))]).optional(),
  graticule: z.union([z.boolean(), only<Graticule>()({ step: z.union([gap, z.tuple([gap, gap])]).optional(), labels: flag })]).optional(),
  disputed: flag,
  layers: z.partialRecord(z.enum(live), z.boolean(), { error: keys(live) }).optional(),
  credit: z.union([text, only<Credit>()({ text, anchor })]).optional(),
  scaleBar: z.union([z.boolean(), only<ScaleBar>()({ anchor, maxWidth: more, units: z.enum(["km", "mi"]).optional(), tolerance: more })]).optional(),
  compass: z.union([z.boolean(), only<Compass>()({ anchor, tolerance: more })]).optional(),
  watermark: z.union([text, only<Watermark>()({
    text: own,
    image: text.regex(/^data:image\//, "expected a data: URI. This server does not read files or addresses").optional(),
    anchor, size: more, width: more, height: more,
  })]).optional(),
});

/** What masen takes, apart from a region that may still be the name of a country. */
export type Options = z.output<typeof SCHEMA>;

type Issue = z.core.$ZodIssue;

const where = (path: readonly PropertyKey[]): string =>
  path.reduce<string>((all, key) => (typeof key === "number" ? `${all}[${key}]` : all === "" ? String(key) : `${all}.${String(key)}`), "");

const plain = (message: string): string =>
  message
    .replace(/^Invalid (input|option): /, "")
    .replace(/^(Too (?:small|big)): expected /, (_, size: string) => `${size.toLowerCase()}, expected `)
    .replace("expected int, received number", "expected a whole number")
    .replace(/\brecord\b/, "object")
    .replace(", received undefined", ", and it is missing");

/**
 * One line for each thing that is wrong. An option that can be written in more
 * than one way fails all of them, and the way with the least wrong is the one
 * that was meant.
 */
function lines(issue: Issue, above: readonly PropertyKey[] = []): string[] {
  const path = [...above, ...issue.path];
  if (issue.code === "invalid_union" && issue.errors.length > 0) {
    const started = issue.errors.filter((way) => !way.some((one) => one.path.length === 0 && one.code === "invalid_type"));
    const [meant] = started.sort((one, other) => one.length - other.length);
    if (meant !== undefined) return meant.flatMap((one) => lines(one, path));
    const kinds = issue.errors.flat().flatMap((one) => (one.code === "invalid_type" ? [one.expected] : []));
    return [`${where(path)}: expected ${[...new Set(kinds)].join(" or ")}`];
  }
  return [path.length === 0 ? plain(issue.message) : `${where(path)}: ${plain(issue.message)}`];
}

/** The options, or an error that says what to change and where it is explained. */
export function check(given: unknown): Options {
  const result = SCHEMA.safeParse(given);
  if (result.success) {
    const { size = [1000, 1000], padding = 0 } = result.data;
    const most = (Math.min(...size) - SMALLEST) / 2;
    if (padding > Math.max(most, 0)) throw new Error(`padding: too big, this size has room for ${Math.max(most, 0)}. explain_function has the details: region.`);
    return result.data;
  }
  const { issues } = result.error;
  const explained = new Set(issues.flatMap(({ path }) => OPTIONS[path[0] as keyof MapOptions] ?? []));
  const more = explained.size === 0 ? "list_functions has what there is." : `explain_function has the details: ${[...explained].join(", ")}.`;
  throw new Error(`${[...new Set(issues.flatMap((issue) => lines(issue)))].map((line) => `\n- ${line}`).join("")}\n${more}`);
}
