/** Draw a map, and say what is not on it that somebody would expect to be. */
import { Resvg } from "@resvg/resvg-js";
import {
  countryTable, isIconName, LAYERS, masen, TOKENS,
  type MapOptions, type MapResult, type Position,
} from "masen-map";

export interface Drawn {
  readonly svg: string;
  /** The same map as pictures, one for each width asked for. */
  readonly pngs: readonly Buffer[];
  /** What the person should be told about it. */
  readonly notes: readonly string[];
}

/** masen draws solid black without one. */
const DEFAULT_THEME = "minimal";

/** Whether a place is on the canvas, and not behind the globe. */
function isOnMap(map: MapResult, [width, height]: readonly [number, number], at: Position): boolean {
  const point = map.project(at);
  if (point === null || point[0] < 0 || point[1] < 0 || point[0] > width || point[1] > height) return false;
  const back = map.invert(point);
  if (back === null || Math.abs(back[1] - at[1]) > 1) return false;
  const turn = Math.abs(back[0] - at[0]) % 360;
  return Math.abs(at[1]) > 89 || Math.min(turn, 360 - turn) < 1;
}

const has = (svg: string, className: string): boolean => svg.includes(`class="${className}"`);

/** The value of an attribute on every element of one class. */
function attributes(svg: string, className: string, attribute: string): Set<string> {
  const tags = svg.matchAll(new RegExp(`<[a-z]+ class="${className}[ "][^>]*`, "g"));
  return new Set([...tags].flatMap(([tag]) => new RegExp(`${attribute}="([^"]*)"`).exec(tag)?.[1] ?? []));
}

const inWords = new Intl.DisplayNames(["en"], { type: "region" });
const countries = (count: number): string => (count === 1 ? "1 country" : `${count} countries`);

/** What each colour stands for, read from the map itself: masen decides, and draws no key. */
function groupsOn(svg: string): string[] {
  const groups = new Map<number, number[]>();
  for (const [, group, value] of svg.matchAll(/<[a-z]+ class="mp-(?:country|prism)[ "][^>]*data-bin="(\d+)" data-value="([^"]*)"/g)) {
    groups.set(Number(group), [...(groups.get(Number(group)) ?? []), Number(value)]);
  }
  if (groups.size === 0) return [];
  const ranges = [...groups]
    .sort(([a], [b]) => a - b)
    .map(([group, all]) => ({ name: `--bin-${group}`, count: all.length, low: Math.min(...all), high: Math.max(...all) }));
  const said = ranges.map(({ name, count, low, high }) => `${name} is ${low === high ? low : `${low} to ${high}`} (${countries(count)})`);
  return [
    `The numbers each colour covers: ${said.join(", ")}. The map has no key, so write this down.`,
    ...ranges
      .filter(({ low, high }) => low < 0 && high > 0)
      .map(({ name }) => `${name} has numbers below and above zero, so gains and losses look the same. The function values says how to keep them apart.`),
  ];
}

/** The flat projections to offer, the ones with true sizes first. */
const FLAT = ["albers", "conic-conformal", "mercator"] as const;

const ONLY_FURNITURE = Object.fromEntries(LAYERS.map(({ name }) => [name, name === "furniture"]));

/**
 * The scale bar or the arrow that was asked for and is not there, and a
 * projection that would draw it. Each one is tried without its countries, which
 * are what takes the time.
 */
async function leftOut(svg: string, options: MapOptions): Promise<string[]> {
  const { region, size, padding, detail, theme, scaleBar, compass } = options;
  const missing = [
    { asked: scaleBar, drawn: "mp-scale", why: "No scale bar was drawn: one scale does not hold for the whole of this map." },
    { asked: compass, drawn: "mp-compass", why: "No north arrow was drawn: north is not straight up everywhere on this map." },
  ].filter(({ asked, drawn }) => asked && !has(svg, drawn));
  const found = new Map<string, string>();
  for (const projection of FLAT) {
    if (found.size === missing.length) break;
    const bare = { region, size, padding, detail, theme, scaleBar, compass, projection, disputed: false, layers: ONLY_FURNITURE };
    const other = await (await masen(bare)).render();
    for (const { drawn } of missing) if (!found.has(drawn) && has(other, drawn)) found.set(drawn, projection);
  }
  return missing.map(({ drawn, why }) => `${why} ${found.has(drawn) ? `With ${found.get(drawn)} it is drawn.` : "No flat projection has one here."}`);
}

async function notesOn(map: MapResult, svg: string, options: MapOptions): Promise<string[]> {
  const notes: string[] = [];
  const say = (list: readonly string[], note: (names: string) => string): void => {
    if (list.length > 0) notes.push(note([...new Set(list)].join(", ")));
  };
  const named = new Map((await countryTable("50m")).map(({ code, name }) => [code, name]));
  const call = (codes: readonly string[]): string[] => codes.map((code) => named.get(code) ?? inWords.of(code) ?? code);

  // Countries.
  // A raised country is a prism and not a shape of its own.
  const drawn = new Set([...attributes(svg, "mp-country", "data-iso"), ...attributes(svg, "mp-prism", "data-iso")]);
  const heights = typeof options.extrude === "object" ? options.extrude.values : {};
  const numbers = Object.keys({ ...options.values, ...heights });
  const asked = [...numbers, ...(options.highlight ?? []), ...(options.stripe ?? [])];
  say(call(asked.filter((code) => !drawn.has(code))), (names) => `Not shown, because they are not on this map: ${names}.`);
  if (numbers.length > 0) {
    // One that is highlighted or hatched was left without on purpose.
    const marked = new Set([...numbers, ...(options.stripe ?? []), ...(options.highlight ?? [])]);
    const colour = options.fill === undefined ? " They have the plain land colour." : "";
    say(call([...drawn].filter((code) => !marked.has(code))), (names) => `No number was given for: ${names}.${colour}`);
  }
  notes.push(...groupsOn(svg));
  const { absent, unseen } = map.omissions();
  say(call(absent), (names) => `Left out, because this level of detail does not have them: ${names}.`);
  say(call(unseen), (names) => `Too small to see: ${names}.`);
  // masen hides a name that does not fit, and the country stays on the map.
  const hidden = [...svg.matchAll(/<text class="mp-label[ "][^>]*data-kind="country" data-iso="([^"]*)"[^>]*data-fit="0"/g)];
  const unnamed = hidden.flatMap(([, code]) => (code !== undefined && !unseen.includes(code) ? [code] : []));
  say(call(unnamed), (names) => `Shown without a name, because it does not fit: ${names}.`);

  // Places.
  const size = options.size ?? [1000, 1000];
  const stops = (options.routes ?? []).flatMap((route) => route.stops);
  const marks: { what: string; at: Position }[] = [
    ...(options.pins ?? []).map(({ at, label }) => ({ what: `the pin "${label ?? at.join(", ")}"`, at })),
    ...(options.callouts ?? []).map(({ at, text }) => ({ what: `the callout "${text}"`, at })),
    ...stops.map(({ at, label }) => ({ what: `the stop "${label ?? at.join(", ")}"`, at })),
    ...(options.arrows ?? []).flatMap(({ from, to }) => [from, to].map((at) => ({ what: `the arrow end at ${at.join(", ")}`, at }))),
  ];
  say(
    marks.filter(({ at }) => !isOnMap(map, size, at)).map(({ what }) => what),
    (names) => `Outside the map, so not seen: ${names}. Places are [longitude, latitude]: check that they are not swapped.`,
  );
  const kinds = (options.pins ?? []).flatMap(({ kind }) => (kind === undefined || isIconName(kind) ? [] : [kind]));
  say(kinds, (names) => `No such icon, so a plain dot was drawn: ${names}.`);
  const cities = (options.labelRank ?? 1) > 0 ? attributes(svg, "mp-place", "data-name") : new Set<string>();
  const labels = [...(options.pins ?? []), ...stops].flatMap(({ label }) => (label !== undefined && cities.has(label) ? [label] : []));
  say(labels, (names) => `masen draws these cities too, so a name may be printed twice: ${names}. Set placeRank to 0 to draw only yours.`);
  const names = Object.entries(options.names ?? {});
  const shown = new Set([...drawn, ...attributes(svg, "mp-country", "data-name"), ...attributes(svg, "mp-place", "data-name")]);
  say(
    names.filter(([name, to]) => !shown.has(name) && !shown.has(escape(to))).map(([name]) => name),
    (list) => `Not renamed, because nothing on this map has that name: ${list}.`,
  );

  // Looks.
  const tokens = new Set(TOKENS.filter(({ status }) => status === "live").map(({ name }) => name as string));
  say(Object.keys(options.tokens ?? {}).filter((name) => !tokens.has(name)), (list) => `No such token, so nothing changed: ${list}.`);
  if (options.values !== undefined && options.projection === "mercator") {
    notes.push("mercator makes northern countries look bigger than they are. For numbers, equal-earth or albers is fairer.");
  }
  notes.push(...(await leftOut(svg, options)));
  return notes;
}

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/**
 * The SVG as the converter needs it.
 *
 * It reads the colours on the shapes, and a stylesheet with variables in it
 * turns everything black. And it stops the whole program at a clipped group
 * that is entirely outside the picture, as the rivers are on a map of open sea,
 * so each gets a shape inside it that cannot be seen.
 */
export const flat = (svg: string): string =>
  svg
    .replace(/<style>[\s\S]*?<\/style>/, "")
    .replace(/<g [^>]*clip-path="[^"]*"[^>]*(?<!\/)>/g, (group) => `${group}<path d="M0,0h9v9h-9z" fill-opacity="0"/>`);

/** One colour from corner to corner. */
function isBlank(pixels: Buffer): boolean {
  const all = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length / 4);
  return all.every((pixel) => pixel === all[0]);
}

export async function draw(given: MapOptions, widths: readonly number[] = []): Promise<Drawn> {
  const options: MapOptions = { theme: DEFAULT_THEME, ...given };
  const map = await masen(options);
  const svg = await map.render();
  const notes = await notesOn(map, svg, options);
  const pictures = widths.map((value) =>
    // White, because the default theme is transparent and a chat may be dark.
    new Resvg(flat(svg), { background: "#ffffff", fitTo: { mode: "width", value } }).render(),
  );
  if (pictures[0] !== undefined && isBlank(pictures[0].pixels)) {
    notes.unshift("Nothing can be seen on this map. Check the region: a box is [west, south, east, north], and this one may be open sea.");
  }
  return { svg, notes, pngs: pictures.map((picture) => picture.asPng()) };
}
