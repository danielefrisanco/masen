import type { BBox, CountryName } from "../../src/index.js";
import { LIMIT, readBox, THINNEST, writeBox } from "./box.js";
import { GLOBE, viewOf } from "./config.js";
import type { Config, WorldView } from "./config.js";
import type { Notes } from "./notes.js";
import { helpFor } from "./help.js";
import { FRONT_KINDS, SURROUNDS } from "../../src/index.js";
import type { Front, FrontKind, Position, PressureCentre } from "../../src/index.js";
import {
  markCount,
  MODES,
  readCoordinate,
  relabelPin,
  repinIcon,
  WEATHER_MODES,
  type Mode,
} from "./marks.js";
import { buildPicker } from "./picker.js";

/**
 * The form, built from the library's own name lists.
 *
 * Nothing here knows what a theme is. `THEME_NAMES`, `PALETTE_NAMES`,
 * `PROJECTION_NAMES` and the rest are exported precisely so a caller can put
 * them in a dropdown without keeping a second copy that goes stale — so a
 * palette added to the library appears here on the next build with no change to
 * this file.
 *
 * Every control writes one key of the config and then hands the whole thing
 * back. No control knows about rendering, the URL, or any other control; that
 * wiring lives in one place, which is what keeps "changing a theme" and
 * "arriving from a shared link" the same code path.
 */

type Change = (patch: Partial<Config>) => void;

let nextId = 0;

/**
 * A labelled control — and the label is a sibling, never a parent.
 *
 * This wrapped the control in a `<label>` at first, which reads well and is
 * wrong for a `<select>`. A label containing a form control forwards clicks to
 * it, so a click that lands *on* the select fires twice: once natively, opening
 * the menu, and once from the label, closing it again. The symptom is a
 * dropdown that only stays open while the mouse button is held down, which is
 * exactly what it looked like.
 *
 * So the label points at the control by `for` instead. Checkboxes keep their
 * wrapping label, where the pattern is idiomatic and the double-click is
 * harmless — a checkbox has no menu to close.
 */
/** What the map had to say about this control, if anything. */
function noteLine(text: string): HTMLElement {
  const note = document.createElement("p");
  note.className = "field-note";
  note.textContent = text;
  return note;
}

function field(
  label: string,
  control: HTMLElement,
  hint?: string,
  topic?: string,
  note?: string,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "field";

  // `slider()` hands back a span around its input, so the thing to point at is
  // not always the element passed in.
  const target =
    control instanceof HTMLSelectElement || control instanceof HTMLInputElement
      ? control
      : control.querySelector<HTMLElement>("select, input");
  const name = document.createElement("label");
  name.className = "field-label";
  name.textContent = label;
  if (target !== null) {
    if (target.id === "") target.id = `f${(nextId += 1)}`;
    name.htmlFor = target.id;
  }

  const help = topic === undefined ? null : helpFor(topic);
  if (help === null) {
    wrap.append(name);
  } else {
    // The label and its `?` share a line, so the explanation sits beside the
    // thing it explains rather than under it.
    const row = document.createElement("div");
    row.className = "field-head";
    row.append(name, help);
    wrap.append(row);
  }
  wrap.append(control);
  if (hint !== undefined) {
    const text = document.createElement("span");
    text.className = "field-hint";
    text.textContent = hint;
    wrap.append(text);
  }
  if (note !== undefined) wrap.append(noteLine(note));
  return wrap;
}

function select(
  options: readonly { value: string; label: string }[],
  value: string,
  onChange: (value: string) => void,
): HTMLSelectElement {
  const element = document.createElement("select");
  for (const option of options) {
    const node = document.createElement("option");
    node.value = option.value;
    node.textContent = option.label;
    element.append(node);
  }
  element.value = value;
  element.addEventListener("change", () => onChange(element.value));
  return element;
}

/** What each style looks like, since its name alone does not say. */
const WEATHER_ICON_LABELS: Readonly<Record<string, string>> = {
  solid: "Solid, square-cut",
  white: "Solid white",
  soft: "Soft solid",
  outline: "Outline",
  bold: "One bold shape",
  colour: "Colour, no disc",
  badge: "A colour per weather",
};

const named = (names: readonly string[]): { value: string; label: string }[] =>
  names.map((name) => ({ value: name, label: name }));

/**
 * The world, once for each way of looking at it.
 *
 * To the library these are one region and a centre, so each is listed under
 * `world` with its view after a colon, and choosing one sets both. A pole sets
 * the projection as well, since only a globe can face one. The preset's own name
 * stays `world`: it is the library's, and it is in every link already shared.
 */
const WORLDS: readonly { value: string; label: string; view: WorldView }[] = [
  { value: "world", label: "world — centred on 0°", view: "" },
  { value: "world:180", label: "world — centred on 180°", view: "180" },
  { value: "world:north", label: "world — north pole", view: "north" },
  { value: "world:south", label: "world — south pole", view: "south" },
];

/** What choosing an entry in the region list changes. */
function chooseRegion(value: string, inView: () => BBox): Partial<Config> {
  if (value === "__box") return { region: writeBox(inView()), view: "" };
  const world = WORLDS.find((entry) => entry.value === value);
  if (world === undefined) return { region: value === "__pick" ? "FR,DE,IT" : value, view: "" };
  const pole = world.view === "north" || world.view === "south";
  return { region: "world", view: world.view, ...(pole ? { projection: GLOBE } : {}) };
}

function checkbox(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
  note?: string,
): HTMLElement {
  const wrap = document.createElement("label");
  wrap.className = "check";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = checked;
  box.addEventListener("change", () => onChange(box.checked));
  const text = document.createElement("span");
  text.textContent = label;
  wrap.append(box, text);
  if (note === undefined) return wrap;

  // Wrapped, because the note goes *under* the box and its label rather than
  // beside them — and a label element laying out two lines of its own would put
  // the checkbox in the middle of them.
  const stack = document.createElement("div");
  stack.className = "check-stack";
  stack.append(wrap, noteLine(note));
  return stack;
}

function slider(
  value: number,
  [low, high, step]: readonly [number, number, number],
  onChange: (value: number) => void,
): HTMLElement {
  const wrap = document.createElement("span");
  wrap.className = "slider";
  const range = document.createElement("input");
  range.type = "range";
  range.min = String(low);
  range.max = String(high);
  range.step = String(step);
  range.value = String(value);
  const readout = document.createElement("output");
  readout.textContent = String(value);
  range.addEventListener("input", () => {
    readout.textContent = range.value;
    onChange(Number(range.value));
  });
  wrap.append(range, readout);
  return wrap;
}

export interface Vocabularies {
  readonly regions: readonly string[];
  readonly projections: readonly string[];
  readonly themes: readonly string[];
  readonly palettes: readonly string[];
  readonly typefaces: readonly string[];
  /** Maki icon names, which double as a pin's `kind`. */
  readonly icons: readonly string[];
  readonly weatherIcons: readonly string[];
  /**
   * Every country the current detail can draw. Empty until the first render
   * has loaded the data — the form is built before that, and a picker with
   * nothing in it yet is better than a form that waits.
   */
  readonly countries: readonly CountryName[];
}

const COVERS = ["desert", "mountain", "glacier"] as const;
const WATERS = ["lake", "river"] as const;

/** The settlement ranking, with a way out of it at the top. */
const RANKS = (none: string): { value: string; label: string }[] => [
  { value: "0", label: none },
  { value: "1", label: "1 — capitals and the largest" },
  { value: "2", label: "2 — and over a million" },
  { value: "3", label: "3 — everything" },
];

/**
 * The pointer's state, which is the one thing on this form that is not in the
 * URL.
 *
 * A mode is a thing someone is doing, not a thing they made — and a shared link
 * that drops the reader into arrow-drawing mode would be sharing the tool
 * rather than the map. The marks themselves are in the URL; the gesture that
 * placed them is not.
 */
/** Which half of the sidebar is showing. Not in the URL, like the gesture. */
export type Tab = "map" | "weather";

export interface Editing {
  readonly tab: Tab;
  readonly onTab: (tab: Tab) => void;
  readonly mode: Mode;
  /** Whether the last route or front is still being extended by clicks. */
  readonly openLine: boolean;
  readonly onMode: (mode: Mode) => void;
  readonly onFinishLine: () => void;
  /** Find the centres whose isobars run through the traced lines. */
  readonly onFit: () => void;
  /** Take the last fit off the map, or null when there is none to take off. */
  readonly onUndoFit: (() => void) | null;
  /** How the last fit came out, until a line or a centre changes. */
  readonly fitted: string;
  /** What the map on screen covers, for a box to start from. */
  readonly inView: () => BBox;
}

const MODE_LABELS: Readonly<Record<Mode, string>> = {
  none: "off — the map is only a map",
  highlight: "highlight a country",
  pin: "drop a pin",
  arrow: "draw an arrow",
  route: "trace a route",
  low: "place a low",
  high: "place a high",
  isobar: "trace an isobar of another chart",
  cold: "draw a cold front",
  warm: "draw a warm front",
  occluded: "draw an occluded front",
  stationary: "draw a stationary front",
};

/**
 * One hint for the four fronts, since the gesture is the same. It says where to
 * start because the order of the clicks is what decides which way the marks
 * face, and nothing on screen would tell a reader that.
 */
const FRONT_HINT =
  "Click along the front, starting at the low, then finish the line. The marks stand on the left as you go, and can be turned round in the list below.";

/**
 * Every one of these names the keyboard as well as the pointer.
 *
 * The cross was reachable and undocumented — tab to the map, arrows, Enter —
 * which is a feature only somebody who already knew about it would find. This
 * is the line a person is reading at the moment they are about to click.
 */
const MODE_HINTS: Readonly<Record<Mode, string>> = {
  none: "Choose a gesture and the map becomes something you click.",
  highlight: "Click a country to highlight it, and again to let it go. Or tab to the map and use the arrows and Enter.",
  pin: "Click anywhere on the ground, or tab to the map and use the arrows and Enter. Name the pin in the list below.",
  arrow: "Click where the arrow starts, then where it points. The arrows and Enter do the same from the keyboard.",
  route: "Click each stop in order, then finish the line. The arrows and Enter do the same from the keyboard.",
  low: "Click where the low is centred. Its pressure, size and shape are set in the list below.",
  high: "Click where the high is centred. Its pressure, size and shape are set in the list below.",
  isobar:
    "For copying a printed chart. Place its L and H first, with the numbers it gives them. Then click along each of its isobars, finish the line, and say which one it is below.",
  cold: FRONT_HINT,
  warm: FRONT_HINT,
  occluded: FRONT_HINT,
  stationary: FRONT_HINT,
};

/**
 * Rebuild the whole form from the config it is given.
 *
 * Torn down and rebuilt on every change rather than patched in place. That is
 * the cheap and correct choice at this size — a few dozen nodes against a map
 * that takes tens of milliseconds to compute — and it removes a whole class of
 * bug where a control and the state disagree after arriving from a link.
 */
export function buildForm(
  host: HTMLElement,
  config: Config,
  vocabulary: Vocabularies,
  onChange: Change,
  editing: Editing,
  /**
   * What the last drawn map had to say about these controls — read off the SVG
   * rather than predicted. Empty before the first render, which is correct:
   * there is nothing to report about a map that does not exist yet.
   */
  notes: Notes = {},
): void {
  host.replaceChildren();

  // A group's `?` belongs beside its name, not alone on the line below it: a
  // bare question mark floating above a stack of checkboxes reads as a control
  // rather than as an annotation on the heading.
  const group = (title: string, children: readonly HTMLElement[], topic?: string): HTMLElement => {
    const section = document.createElement("section");
    section.className = "group";
    const heading = document.createElement("h2");
    heading.textContent = title;
    const help = topic === undefined ? null : helpFor(topic);
    if (help === null) {
      section.append(heading, ...children);
      return section;
    }
    const head = document.createElement("div");
    head.className = "group-head";
    head.append(heading, help);
    section.append(head, ...children);
    return section;
  };

  host.append(tabBar(editing));
  if (editing.tab === "weather") {
    host.append(...weatherGroups(config, onChange, editing, group));
    return;
  }

  const isPreset = vocabulary.regions.includes(config.region);
  const box = readBox(config.region);
  const regions = document.createElement("div");
  regions.className = "stack";
  regions.append(
    select(
      [
        ...vocabulary.regions.flatMap((name): readonly { value: string; label: string }[] =>
          name === "world" ? WORLDS : [{ value: name, label: name }],
        ),
        { value: "__pick", label: "pick countries…" },
        { value: "__box", label: "a box…" },
      ],
      box !== null
        ? "__box"
        : !isPreset
          ? "__pick"
          : config.region === "world"
            ? WORLDS.find((entry) => entry.view === config.view)!.value
            : config.region,
      (value) => onChange(chooseRegion(value, editing.inView)),
    ),
  );
  if (box !== null) regions.append(boxFields(box, (region) => onChange({ region })));
  else if (!isPreset) {
    regions.append(
      buildPicker({
        countries: vocabulary.countries,
        chosen: config.region.split(",").map((code) => code.trim().toUpperCase()),
        // An empty selection would be a map of nothing, which the library
        // refuses — so the last country cannot be removed into a broken state.
        onChange: (codes) => onChange({ region: codes.length === 0 ? config.region : codes.join(",") }),
      }),
    );
  }

  host.append(
    group("Subject", [
      field("Region", regions, "A preset, a list of countries, or a box", "region", notes["region"]),
      field(
        "Detail",
        select(
          [
            { value: "110m", label: "110m — coarse, fast" },
            { value: "50m", label: "50m — fine" },
          ],
          config.detail,
          (value) => onChange({ detail: value as Config["detail"] }),
        ),
        // Contested areas are drawn at both tiers, but the coarse one gets them
        // from the fine one — Natural Earth publishes no 110m breakaway file —
        // so the hatch is finer than the coastline under it and can overhang.
        config.detail === "110m"
          ? "Contested areas are drawn from finer data and may overhang this outline"
          : undefined,
        "detail",
        notes["detail"],
      ),
    ]),

    // How much of the subject, and in what shape. The projection and the canvas
    // decide the same thing between them — what is in the picture — and they
    // sat in different groups for no reason except the order they were built.
    group("Frame", [
      field(
        "Projection",
        // Leaving the globe leaves the pole too, and the region list then says
        // which world is being shown instead.
        select(named(vocabulary.projections), config.projection, (projection) =>
          onChange({ projection, view: viewOf({ ...config, projection }) }),
        ),
        undefined,
        "projection",
      ),
      field("Width", numberBox(config.width, (value) => onChange({ width: value }))),
      field("Height", numberBox(config.height, (value) => onChange({ height: value }))),
      // Asking for a bar is not the same as getting one: the library measures
      // the frame's distortion and refuses when the scale varies too much
      // across the canvas. The note is where that answer is reported.
      checkbox(
        "Scale bar",
        config.scaleBar,
        (on) => onChange({ scaleBar: on }),
        notes["scaleBar"],
      ),
      checkbox(
        "Neighbours",
        config.neighbours,
        (on) => onChange({ neighbours: on }),
        notes["neighbours"],
      ),
    ], "frame"),

    group("What it shows", [
      checkbox("Sea as a shape", config.sea, (on) => onChange({ sea: on })),
      checkbox(
        "Name the seas",
        config.seaNames,
        (on) => onChange({ seaNames: on }),
        notes["seaNames"],
      ),
      checkbox("Graticule", config.graticule, (on) => onChange({ graticule: on })),
      // Only offered with the grid it annotates. A checkbox that does nothing
      // until another one is ticked is a control that has to be discovered
      // twice.
      ...(config.graticule
        ? [
            checkbox(
              "Degree labels",
              config.gridLabels,
              (on) => onChange({ gridLabels: on }),
              notes["gridLabels"],
            ),
          ]
        : []),
      ...COVERS.map((kind) =>
        checkbox(
          kind === "mountain" ? "Mountains" : kind === "desert" ? "Desert" : "Glaciers",
          config.terrain.includes(kind),
          (on) =>
            onChange({
              terrain: on
                ? [...config.terrain, kind]
                : config.terrain.filter((other) => other !== kind),
            }),
          notes[kind],
        ),
      ),
      // Water is opt-*out*, unlike the cover kinds above it: a map has lakes and
      // rivers unless you say otherwise. Rivers are the one anyone actually
      // wants to drop — at small scale a river and a border are both thin
      // lines, and a reader who cannot tell them apart is worse off than one
      // who sees neither.
      ...WATERS.map((kind) =>
        checkbox(
          kind === "lake" ? "Lakes" : "Rivers",
          config.water.includes(kind),
          (on) =>
            onChange({
              water: on
                ? [...config.water, kind]
                : config.water.filter((other) => other !== kind),
            }),
          notes[kind],
        ),
      ),
      // Offered rather than hidden. The library has always had this switch, and
      // one you cannot see is obscurity rather than an editorial position; the
      // note under it says what the map does once it is off.
      checkbox(
        "Mark contested borders",
        config.disputed,
        (on) => onChange({ disputed: on }),
        notes["disputed"],
      ),
      field(
        "Cities shown",
        select(RANKS("none — no city dots"), String(config.placeRank), (value) =>
          onChange({ placeRank: Number(value) as Config["placeRank"] }),
        ),
        undefined,
        undefined,
        notes["placeRank"],
      ),
      // Offered only when there is something to name. With no dots on the map
      // this control has nothing to act on — a name is given to a settlement
      // that was drawn, so the ranking below the one above it is silent.
      ...(config.placeRank === 0
        ? []
        : [
            field(
              "Cities named",
              select(RANKS("none — dots without names"), String(config.labelRank), (value) =>
                onChange({ labelRank: Number(value) as Config["labelRank"] }),
              ),
              "Lower than the dots on purpose: words collide where dots merely crowd",
            ),
          ]),
    ], "shows"),

    group("Marks", [
      field(
        "Clicking the map",
        select(
          MODES.map((mode) => ({ value: mode, label: MODE_LABELS[mode] })),
          editing.mode,
          (value) => editing.onMode(value as Mode),
        ),
        MODE_HINTS[editing.mode],
      ),
      ...(editing.openLine
        ? [button("Finish this route", editing.onFinishLine)]
        : []),
      // Shown only while pins are being dropped. It sets what the *next* click
      // makes, so outside that gesture it is a control with nothing to act on —
      // and an existing pin's icon is changed in its own row below.
      ...(editing.mode === "pin"
        ? [
            field(
              "Icon for the next pin",
              iconSelect(vocabulary.icons, config.pinIcon, (value) =>
                onChange({ pinIcon: value }),
              ),
              "Each pin keeps the icon it was dropped with",
            ),
          ]
        : []),
      // The size is one number for the whole map — it arrives as a token the
      // geometry reads — so it stays as long as there is a pin to size.
      ...(config.pins.length > 0 || editing.mode === "pin"
        ? [
            field(
              "Pin size",
              slider(config.pinSize, [3, 20, 0.5], (value) => onChange({ pinSize: value })),
              "The mark and the icon inside it grow together",
            ),
          ]
        : []),
      markList(config, onChange, vocabulary.icons, notes),
    ], "marks"),

    // Last, because it is the only group whose answers do not change what is on
    // the map. Everything above decides what the reader is being shown; this
    // decides how it looks once that is settled.
    group("Look", [
      field(
        "Theme",
        select(named(vocabulary.themes), config.theme, (value) => onChange({ theme: value })),
        undefined,
        "theme",
      ),
      // Only where the map can show the edge of the world: a globe, or the whole
      // world on any projection.
      ...(config.region === "world" || config.projection === GLOBE
        ? [
            field(
              "Outside the world",
              select(named(SURROUNDS), config.surround, (value) =>
                onChange({ surround: value as Config["surround"] }),
              ),
              "Lighter or darker than the sea, or a line round the world",
            ),
          ]
        : []),
      field(
        "Palette",
        select(
          [{ value: "", label: "none — the theme's own" }, ...named(vocabulary.palettes)],
          config.palette,
          (value) => onChange({ palette: value }),
        ),
      ),
      field(
        "Typeface",
        select(
          [{ value: "", label: "none — the theme's own" }, ...named(vocabulary.typefaces)],
          config.typeface,
          (value) => onChange({ typeface: value }),
        ),
      ),
      field(
        "Weather icons",
        select(
          vocabulary.weatherIcons.map((value) => ({
            value,
            label: WEATHER_ICON_LABELS[value] ?? value,
          })),
          config.weatherIcons,
          (value) => onChange({ weatherIcons: value }),
        ),
        "For pins with a weather icon, such as sun, rain or storm",
      ),
      field(
        "Border width",
        slider(config.borderWidth, [0, 4, 0.1], (value) => onChange({ borderWidth: value })),
        "The boundary between two countries, drawn once",
        "lines",
      ),
      field(
        "Country outline",
        slider(config.landEdgeWidth, [-1, 3, 0.1], (value) =>
          onChange({ landEdgeWidth: value }),
        ),
        "The edge of each country, including its coast. Below zero leaves it to the theme",
      ),
      field("Label size", slider(config.labelSize, [6, 28, 1], (value) =>
        onChange({ labelSize: value }),
      )),
      field("Credit", textBox(config.credit, (value) => onChange({ credit: value }))),
    ]),
  );
}

/**
 * Map and Weather, as two tabs over one form.
 *
 * Weather needs the same region, projection, theme, link and download as every
 * other map, so it is a view of the same config rather than a page of its own —
 * a second page would have to duplicate all of that. What it does have is
 * enough controls of its own that folding them into the main form would make
 * that form longer for everybody who never draws a chart.
 */
function tabBar(editing: Editing): HTMLElement {
  const bar = document.createElement("div");
  bar.className = "tabs";
  bar.setAttribute("role", "tablist");
  for (const [tab, label] of [["map", "Map"], ["weather", "Weather"]] as const) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = "tab";
    element.setAttribute("role", "tab");
    element.setAttribute("aria-selected", String(editing.tab === tab));
    element.textContent = label;
    element.addEventListener("click", () => editing.onTab(tab));
    bar.append(element);
  }
  return bar;
}

const FRONT_NAMES: Readonly<Record<FrontKind, string>> = {
  cold: "Cold front",
  warm: "Warm front",
  occluded: "Occluded front",
  stationary: "Stationary front",
};

/** The fronts on the map: what each is, which way it faces, and a way out. */
function frontList(config: Config, onChange: Change): HTMLElement {
  const list = document.createElement("div");
  list.className = "marks";
  if (config.fronts.length === 0) {
    const empty = document.createElement("p");
    empty.className = "marks-empty";
    empty.textContent = "No fronts yet. Choose “draw a cold front” above and click along it.";
    list.append(empty);
  }
  const update = (index: number, patch: Partial<Front>): void =>
    onChange({
      fronts: config.fronts.map((front, i) => (i === index ? { ...front, ...patch } : front)),
    });
  for (const [index, front] of config.fronts.entries()) {
    const start = readCoordinate(front.through[0] as Position);
    const card = document.createElement("div");
    card.className = "centre";
    const head = document.createElement("div");
    head.className = "mark";
    const kind = select(
      FRONT_KINDS.map((value) => ({ value, label: FRONT_NAMES[value] })),
      front.kind,
      (value) => update(index, { kind: value as FrontKind }),
    );
    kind.setAttribute("aria-label", `Kind of the front from ${start}`);
    const at = document.createElement("span");
    at.className = "mark-note";
    at.textContent = `${front.through.length} points from ${start}`;
    head.append(kind, at, remove("Remove this front", () =>
      onChange({ fronts: config.fronts.filter((_, i) => i !== index) }),
    ));
    card.append(
      head,
      checkbox("Marks on the other side", front.flip === true, (on) =>
        update(index, { flip: on ? true : undefined }),
      ),
    );
    list.append(card);
  }
  return list;
}

function weatherGroups(
  config: Config,
  onChange: Change,
  editing: Editing,
  group: (title: string, children: readonly HTMLElement[], topic?: string) => HTMLElement,
): readonly HTMLElement[] {
  const list = document.createElement("div");
  list.className = "marks";
  if (config.centres.length === 0) {
    const empty = document.createElement("p");
    empty.className = "marks-empty";
    empty.textContent = "No pressure centres yet. Choose “place a low” above and click the map.";
    list.append(empty);
  }
  const update = (index: number, patch: Partial<PressureCentre>): void =>
    onChange({
      centres: config.centres.map((centre, i) => (i === index ? { ...centre, ...patch } : centre)),
    });
  for (const [index, centre] of config.centres.entries()) {
    const card = document.createElement("div");
    card.className = "centre";
    const head = document.createElement("div");
    head.className = "mark";
    const kind = document.createElement("span");
    kind.className = `centre-kind is-${centre.value < 1013 ? "low" : "high"}${centre.mark === false ? " is-unmarked" : ""}`;
    kind.textContent = centre.value < 1013 ? "L" : "H";
    const at = document.createElement("span");
    at.className = "mark-note";
    at.textContent = readCoordinate(centre.at);
    head.append(kind, at, remove("Remove this centre", () =>
      onChange({ centres: config.centres.filter((_, i) => i !== index) }),
    ));
    const where = readCoordinate(centre.at);
    card.append(
      head,
      numberField("Longitude", centre.at[0], [-180, 180, 0.1], `Longitude of the centre at ${where}`, (lon) =>
        update(index, { at: [lon, centre.at[1]] }),
      ),
      numberField("Latitude", centre.at[1], [-85, 85, 0.1], `Latitude of the centre at ${where}`, (lat) =>
        update(index, { at: [centre.at[0], lat] }),
      ),
      numberField("Pressure, hPa", centre.value, [900, 1080, 0.1], `Pressure at ${where}`, (value) =>
        update(index, { value }),
      ),
      numberField("Size, km", centre.radius ?? 1200, [100, 5000, 50], `Size of the centre at ${where}`, (value) =>
        update(index, { radius: value }),
      ),
      numberField("Stretch", centre.stretch ?? 1, [1, 5, 0.1], `Stretch of the centre at ${where}`, (value) =>
        update(index, { stretch: value }),
      ),
      numberField("Angle, °", centre.angle ?? 0, [-180, 180, 5], `Angle of the centre at ${where}`, (value) =>
        update(index, { angle: value }),
      ),
      // A trough, a ridge, or a system off the edge: it bends the lines, and a
      // letter on it would name a centre the chart does not have.
      checkbox("Print its letter", centre.mark !== false, (on) =>
        update(index, { mark: on ? undefined : false }),
      ),
    );
    list.append(card);
  }

  const gesture = group("Weather", [
    field(
      "Clicking the map",
      select(
        WEATHER_MODES.map((mode) => ({ value: mode, label: MODE_LABELS[mode] })),
        editing.mode,
        (value) => editing.onMode(value as Mode),
      ),
      MODE_HINTS[editing.mode],
    ),
    ...(editing.openLine ? [button(editing.mode === "isobar" ? "Finish this line" : "Finish this front", editing.onFinishLine)] : []),
    ...(config.centres.length > 0 || config.fronts.length > 0 || config.traces.length > 0
      ? [button("Clear the weather", () => onChange({ centres: [], fronts: [], traces: [] }))]
      : []),
  ]);

  const pressure = group("Pressure", [
    field(
      "Isobar every",
      slider(config.isobarInterval, [1, 10, 1], (value) => onChange({ isobarInterval: value })),
      "Hectopascals between lines. Four is the synoptic convention",
    ),
    checkbox(
      "Colour the field",
      config.shading,
      (on) => onChange({ shading: on }),
      "Deeper toward each low and high. Near normal pressure stays bare",
    ),
    checkbox(
      "Wind arrows",
      config.wind,
      (on) => onChange({ wind: on }),
      "Along the isobars, anticlockwise round a low in the north. Longer where the lines crowd",
    ),
    list,
  ]);

  const copying = editing.mode === "isobar" || config.traces.length > 0 || editing.onUndoFit !== null;
  return [
    gesture,
    ...(copying ? [group("Traced isobars", traceList(config, onChange, editing))] : []),
    pressure,
    group("Fronts", [frontList(config, onChange)]),
  ];
}

/** The lines traced off another chart, and the button that turns them into centres. */
function traceList(config: Config, onChange: Change, editing: Editing): readonly HTMLElement[] {
  const list = document.createElement("div");
  list.className = "marks";
  const undo = editing.onUndoFit === null ? [] : [button("Undo the fit", editing.onUndoFit)];
  if (config.traces.length === 0) {
    const empty = document.createElement("p");
    empty.className = "marks-empty";
    empty.textContent = "No lines yet. Click along one of the chart's isobars.";
    return [empty, ...undo];
  }
  for (const [index, trace] of config.traces.entries()) {
    const start = readCoordinate(trace.through[0] as Position);
    const card = document.createElement("div");
    card.className = "centre";
    const head = document.createElement("div");
    head.className = "mark";
    const at = document.createElement("span");
    at.className = "mark-note";
    at.textContent = `${trace.through.length} ${trace.through.length === 1 ? "point" : "points"} from ${start}`;
    head.append(at, remove("Remove this line", () =>
      onChange({ traces: config.traces.filter((_, i) => i !== index) }),
    ));
    card.append(
      head,
      numberField("Isobar, hPa", trace.value, [900, 1080, 1], `Pressure of the line from ${start}`, (value) =>
        onChange({ traces: config.traces.map((other, i) => (i === index ? { ...other, value } : other)) }),
      ),
    );
    list.append(card);
  }
  const fit = button("Fit the map to these lines", editing.onFit);
  const hint = document.createElement("p");
  hint.className = "field-hint";
  hint.textContent = "Keeps the lettered L and H, and replaces the centres without a letter.";
  const notes = [editing.fitted, undrawn(config)].filter((text) => text !== "");
  return [
    list,
    fit,
    ...undo,
    hint,
    ...notes.map((text) => {
      const note = document.createElement("p");
      note.className = "marks-empty";
      note.textContent = text;
      return note;
    }),
  ];
}

/** The traced isobars the map has no line for, at the interval it draws. */
function undrawn(config: Config): string {
  const missing = [...new Set(config.traces.map(({ value }) => value))]
    .filter((value) => value % config.isobarInterval !== 0)
    .sort((a, b) => a - b);
  return missing.length === 0
    ? ""
    : `The map draws an isobar every ${config.isobarInterval} hPa, so it has no line for ${missing.join(", ")}.`;
}

/** A labelled number input on one line, clamped to its range on change. */
function numberField(
  label: string,
  value: number,
  [low, high, step]: readonly [number, number, number],
  description: string,
  onChange: (value: number) => void,
): HTMLElement {
  const wrap = document.createElement("label");
  wrap.className = "centre-field";
  const name = document.createElement("span");
  name.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.min = String(low);
  input.max = String(high);
  input.step = String(step);
  input.value = String(value);
  input.setAttribute("aria-label", description);
  input.addEventListener("change", () => {
    const next = Number(input.value);
    if (Number.isFinite(next)) onChange(Math.min(high, Math.max(low, next)));
  });
  wrap.append(name, input);
  return wrap;
}

/**
 * The four sides of a box.
 *
 * The number typed is the number kept. Somebody moving a box from Europe to
 * Indochina types a north that is below the old south on the way, and holding
 * it back at that south would leave them with a side they did not type — so the
 * opposite side moves instead, keeping the box's height.
 *
 * West and east are free to cross, because a box whose west is greater than its
 * east is one across the 180° line; only two equal ones are refused, by handing
 * back the box as it was.
 */
function boxFields(box: BBox, onChange: (region: string) => void): HTMLElement {
  const [west, south, east, north] = box;
  const card = document.createElement("div");
  card.className = "centre";
  const change = (side: 0 | 1 | 2 | 3) => (value: number): void => {
    const next = [...box] as [number, number, number, number];
    next[side] = value;
    if (next[3] - next[1] < THINNEST) {
      if (side === 3) next[1] = Math.max(-LIMIT, value - (north - south));
      else next[3] = Math.min(LIMIT, value + (north - south));
    }
    const region = writeBox(next);
    onChange(readBox(region) === null ? writeBox(box) : region);
  };
  card.append(
    numberField("West", west, [-180, 180, 0.1], "West side of the box", change(0)),
    numberField("East", east, [-180, 180, 0.1], "East side of the box", change(2)),
    numberField("South", south, [-LIMIT, LIMIT - THINNEST, 0.1], "South side of the box", change(1)),
    numberField("North", north, [THINNEST - LIMIT, LIMIT, 0.1], "North side of the box", change(3)),
  );
  return card;
}

function button(label: string, onClick: () => void): HTMLElement {
  const element = document.createElement("button");
  // A form's default button type is "submit", which reloads the page.
  element.type = "button";
  element.className = "action";
  element.textContent = label;
  element.addEventListener("click", onClick);
  return element;
}

/**
 * Everything on the map that was put there by pointing at it.
 *
 * A list rather than an undo stack, because the marks are not a history: they
 * are the map's contents, and the thing someone wants to change is usually not
 * the last one they made. It is also the only place a pin can be named — the
 * gesture puts it somewhere, and the word belongs to a keyboard.
 */
/** The icon list, with the plain mark at the top of it. */
function iconSelect(
  icons: readonly string[],
  value: string,
  onChange: (value: string) => void,
): HTMLSelectElement {
  return select(
    [{ value: "", label: "none — a plain mark" }, ...named(icons)],
    value,
    onChange,
  );
}

function markList(
  config: Config,
  onChange: Change,
  icons: readonly string[],
  notes: Notes,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "marks";

  if (markCount(config) === 0) {
    const empty = document.createElement("p");
    empty.className = "marks-empty";
    empty.textContent = "Nothing marked yet.";
    wrap.append(empty);
    return wrap;
  }

  if (config.highlight.length > 0) {
    const chips = document.createElement("div");
    chips.className = "chips";
    for (const code of config.highlight) {
      chips.append(
        chip(`${code} ×`, `Stop highlighting ${code}`, () =>
          onChange({ highlight: config.highlight.filter((other) => other !== code) }),
        ),
      );
    }
    wrap.append(row("Highlighted", chips));
    // A code the region does not contain is the quietest failure on the form:
    // nothing happens and the chip sits there looking as though it did.
    const missing = notes["highlight"];
    if (missing !== undefined) wrap.append(noteLine(missing));
  }

  for (const [index, pin] of config.pins.entries()) {
    const line = document.createElement("div");
    line.className = "mark";
    const at = document.createElement("span");
    at.className = "mark-at";
    at.textContent = readCoordinate(pin.at);
    const label = document.createElement("input");
    label.type = "text";
    label.className = "mark-label";
    label.value = pin.label ?? "";
    label.placeholder = "Label";
    label.setAttribute("aria-label", `Label for the pin at ${readCoordinate(pin.at)}`);
    label.addEventListener("change", () => {
      onChange({ pins: relabelPin(config.pins, index, label.value) });
    });
    const icon = iconSelect(icons, pin.kind ?? "", (value) => {
      onChange({ pins: repinIcon(config.pins, index, value) });
    });
    icon.className = "mark-icon";
    icon.setAttribute("aria-label", `Icon for the pin at ${readCoordinate(pin.at)}`);
    line.append(at, label, icon, remove("Remove this pin", () =>
      onChange({ pins: config.pins.filter((_, i) => i !== index) }),
    ));
    wrap.append(line);
  }

  for (const [index, arrow] of config.arrows.entries()) {
    const line = document.createElement("div");
    line.className = "mark";
    const at = document.createElement("span");
    at.className = "mark-note";
    at.textContent = `${readCoordinate(arrow.from)} → ${readCoordinate(arrow.to)}`;
    line.append(at, remove("Remove this arrow", () =>
      onChange({ arrows: config.arrows.filter((_, i) => i !== index) }),
    ));
    wrap.append(line);
  }

  for (const [index, route] of config.routes.entries()) {
    const line = document.createElement("div");
    line.className = "mark";
    const at = document.createElement("span");
    at.className = "mark-note";
    at.textContent = `Route · ${route.stops.length} ${route.stops.length === 1 ? "stop" : "stops"}`;
    line.append(at, remove("Remove this route", () =>
      onChange({ routes: config.routes.filter((_, i) => i !== index) }),
    ));
    wrap.append(line);
  }

  wrap.append(
    button("Clear every mark", () =>
      onChange({ highlight: [], pins: [], arrows: [], routes: [] }),
    ),
  );
  return wrap;
}

function row(title: string, body: HTMLElement): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "mark-group";
  const name = document.createElement("span");
  name.className = "field-hint";
  name.textContent = title;
  wrap.append(name, body);
  return wrap;
}

function chip(text: string, title: string, onClick: () => void): HTMLElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "chip";
  element.title = title;
  element.setAttribute("aria-label", title);
  element.textContent = text;
  element.addEventListener("click", onClick);
  return element;
}

function remove(title: string, onClick: () => void): HTMLElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "chip mark-remove";
  element.title = title;
  element.setAttribute("aria-label", title);
  element.textContent = "×";
  element.addEventListener("click", onClick);
  return element;
}

function numberBox(value: number, onChange: (value: number) => void): HTMLElement {
  const input = document.createElement("input");
  input.type = "number";
  input.min = "200";
  input.max = "4000";
  input.step = "10";
  input.value = String(value);
  input.addEventListener("change", () => {
    const next = Number(input.value);
    if (Number.isFinite(next)) onChange(Math.min(4000, Math.max(200, Math.round(next))));
  });
  return input;
}

function textBox(value: string, onChange: (value: string) => void): HTMLElement {
  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.addEventListener("change", () => onChange(input.value));
  return input;
}
