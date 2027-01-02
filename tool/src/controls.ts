import type { BBox, CountryName, Position } from "../../src/index.js";
import { LIMIT, readBox, THINNEST, writeBox } from "./box.js";
import { GLOBE, viewOf } from "./config.js";
import type { Config, WorldView } from "./config.js";
import type { Notes } from "./notes.js";
import { helpFor } from "./help.js";
import { SURROUNDS } from "../../src/index.js";
import { describe, FRONT_NAMES, highlightChips, letterOf, pinSize, sign, taskPanel } from "./doing.js";
import type { Doing, Editing, Sign } from "./doing.js";
import { markCount, readCoordinate } from "./marks.js";
import { button, checkbox, explained, field, named, numberField, remove, select, slider } from "./parts.js";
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
  host.classList.toggle("is-doing", editing.doing !== null);
  if (editing.doing !== null) {
    host.append(...taskPanel(editing.doing, config, vocabulary.icons, onChange, editing, notes));
    return;
  }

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
    host.append(...weatherGroups(config, onChange, editing));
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
      adders([
        adder("pin", "A pin", editing, { task: "pin" }),
        adder("arrow", "An arrow", editing, { task: "arrow" }),
        adder("route", "A route", editing, { task: "route" }),
        adder("country", "Highlight a country", editing, { task: "highlight" }),
      ]),
      // One number for the whole map, so it is here and not in a pin's own row.
      ...(config.pins.length > 0 ? [pinSize(config, onChange)] : []),
      markList(config, onChange, editing, notes),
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

/** A button that starts a task. */
function adder(name: Sign, label: string, editing: Editing, doing: Doing): HTMLElement {
  const element = button("", () => editing.onDo(doing));
  element.className = "adder";
  element.append(sign(name), label);
  return element;
}

function adders(children: readonly HTMLElement[]): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "adders";
  wrap.append(...children);
  return wrap;
}

/** One thing on the map: press its name to change it, or × to take it off. */
function thing(
  name: Sign,
  text: string,
  { label, onEdit, title, onRemove }: {
    /** What the row is called out loud, where its text alone does not say. */
    readonly label?: string;
    readonly onEdit?: () => void;
    readonly title: string;
    readonly onRemove: () => void;
  },
  ...beside: readonly HTMLElement[]
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "thing";
  const body = onEdit === undefined ? document.createElement("span") : button("", onEdit);
  body.className = "thing-name";
  body.textContent = text;
  if (label !== undefined) body.setAttribute("aria-label", label);
  wrap.append(sign(name), body, ...beside, remove(title, onRemove));
  return wrap;
}

function weatherGroups(config: Config, onChange: Change, editing: Editing): readonly HTMLElement[] {
  const section = (title: string, children: readonly HTMLElement[]): HTMLElement => {
    const wrap = document.createElement("section");
    wrap.className = "group is-weather";
    const heading = document.createElement("h2");
    heading.textContent = title;
    wrap.append(heading, ...children);
    return wrap;
  };
  const interval = numberField(
    "Isobar every, hPa",
    config.isobarInterval,
    [1, 10, 1],
    "Isobar every, hPa",
    (value) => onChange({ isobarInterval: Math.round(value) }),
  );
  interval.className = "line-field";
  return [
    section("Add", [
      adders([
        adder("low", "A low", editing, { task: "low" }),
        adder("high", "A high", editing, { task: "high" }),
        adder("front", "A front", editing, { task: "front" }),
        adder("chart", "Trace a weather chart", editing, { task: "chart", step: 1 }),
      ]),
    ]),
    section("On the map", [weatherList(config, onChange, editing)]),
    section("Pressure lines", [
      explained(interval, "Hectopascals between lines. Four is the synoptic convention"),
      explained(
        checkbox("Colour the field", config.shading, (on) => onChange({ shading: on })),
        "Deeper toward each low and high. Near normal pressure stays bare",
      ),
      explained(
        checkbox("Wind arrows", config.wind, (on) => onChange({ wind: on })),
        "Along the isobars, anticlockwise round a low in the north. Longer where the lines crowd",
      ),
    ]),
  ];
}

/** The traced chart, the letters and the fronts, each with a way out. */
function weatherList(config: Config, onChange: Change, editing: Editing): HTMLElement {
  const list = document.createElement("div");
  list.className = "things";
  const copied = config.traces.length;
  if (copied > 0) {
    const again = button("Edit", () => editing.onDo({ task: "chart", step: 2 }));
    again.className = "plain-link";
    again.setAttribute("aria-label", "Edit the traced chart");
    list.append(
      thing(
        "chart",
        `Chart, ${copied} ${copied === 1 ? "line" : "lines"}`,
        { title: "Take the traced chart off", onRemove: editing.onTakeChartOff },
        again,
      ),
    );
  }
  for (const [index, centre] of config.centres.entries()) {
    const bare = centre.mark === false;
    // The centres a traced chart is made of are the chart's row, not a row each.
    if (bare && copied > 0) continue;
    const kind = letterOf(centre);
    const where = readCoordinate(centre.at);
    const row = thing(kind, `${centre.value}${bare ? ", no letter" : ""}`, {
      label: `Edit the ${kind} at ${where}`,
      onEdit: () => editing.onDo({ task: "edit", what: "centres", index }),
      title: `Remove the ${kind} at ${where}`,
      onRemove: () => onChange({ centres: config.centres.filter((_, i) => i !== index) }),
    });
    row.classList.toggle("is-unmarked", bare);
    list.append(row);
  }
  for (const [index, front] of config.fronts.entries()) {
    const start = readCoordinate(front.through[0] as Position);
    list.append(
      thing("front", FRONT_NAMES[front.kind], {
        label: `Edit the front from ${start}`,
        onEdit: () => editing.onDo({ task: "edit", what: "fronts", index }),
        title: `Remove the front from ${start}`,
        onRemove: () => onChange({ fronts: config.fronts.filter((_, i) => i !== index) }),
      }),
    );
  }
  if (list.childElementCount === 0) {
    const empty = document.createElement("p");
    empty.className = "task-note";
    empty.textContent = "No weather yet.";
    list.append(empty);
  }
  return list;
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

/**
 * Everything on the map that was put there by pointing at it.
 *
 * A list rather than an undo stack, because the marks are not a history: they
 * are the map's contents, and the thing someone wants to change is usually not
 * the last one they made.
 */
function markList(config: Config, onChange: Change, editing: Editing, notes: Notes): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "marks";

  if (markCount(config) === 0) {
    const empty = document.createElement("p");
    empty.className = "marks-empty";
    empty.textContent = "Nothing marked yet.";
    wrap.append(empty);
    return wrap;
  }

  wrap.append(...highlightChips(config, onChange, notes));

  const list = document.createElement("div");
  list.className = "things";
  for (const [index, pin] of config.pins.entries()) {
    const where = readCoordinate(pin.at);
    list.append(
      thing("pin", describe.pin(pin), {
        label: `Edit the pin at ${where}`,
        onEdit: () => editing.onDo({ task: "edit", what: "pins", index }),
        title: `Remove the pin at ${where}`,
        onRemove: () => onChange({ pins: config.pins.filter((_, i) => i !== index) }),
      }),
    );
  }
  for (const [index, arrow] of config.arrows.entries()) {
    list.append(
      thing("arrow", describe.arrow(arrow), {
        title: "Remove this arrow",
        onRemove: () => onChange({ arrows: config.arrows.filter((_, i) => i !== index) }),
      }),
    );
  }
  for (const [index, route] of config.routes.entries()) {
    list.append(
      thing("route", describe.route(route), {
        title: "Remove this route",
        onRemove: () => onChange({ routes: config.routes.filter((_, i) => i !== index) }),
      }),
    );
  }
  if (list.childElementCount > 0) wrap.append(list);

  wrap.append(
    button("Clear every mark", () =>
      onChange({ highlight: [], pins: [], arrows: [], routes: [] }),
    ),
  );
  return wrap;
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
