import { FRONT_KINDS } from "../../src/index.js";
import type { BBox, Front, FrontKind, Pin, Position, PressureCentre } from "../../src/index.js";
import type { Config } from "./config.js";
import { isFrontMode, readCoordinate, relabelPin, repinIcon, type Mode } from "./marks.js";
import type { Notes } from "./notes.js";
import { button, checkbox, chip, field, iconSelect, noteLine, numberField, remove, select, slider } from "./parts.js";

/**
 * The panel while somebody is doing one thing.
 *
 * At rest the panel shows everything. Choosing something to add, or something to
 * change, replaces all of it with that one thing: what to click, the fields that
 * belong to it, and a way out. Done brings the rest back, and Cancel puts the map
 * back as it was when the task began.
 */

/** Which half of the sidebar is showing at rest. Not in the URL. */
export type Tab = "map" | "weather";

/**
 * What the person is in the middle of.
 *
 * Not in the URL: a task is a thing someone is doing, not a thing they made, and
 * a shared link that dropped its reader into the middle of one would be sharing
 * the tool rather than the map.
 */
export type Doing =
  | { readonly task: "highlight" | "pin" | "arrow" | "route" | "low" | "high" | "front" }
  /** Tracing a weather chart: its letters, its lines, then a look at the result. */
  | { readonly task: "chart"; readonly step: 1 | 2 | 3 }
  | { readonly task: "edit"; readonly what: "pins" | "centres" | "fronts"; readonly index: number };

export interface Editing {
  readonly tab: Tab;
  readonly onTab: (tab: Tab) => void;
  /** Null when the whole panel is showing. */
  readonly doing: Doing | null;
  readonly onDo: (doing: Doing) => void;
  /** Leave the task and keep what it made. */
  readonly onDone: () => void;
  /** Leave the task and put the map back as it was. */
  readonly onCancel: () => void;
  /** What a click on the map means: a low or a high, or which kind of front. */
  readonly mode: Mode;
  readonly onMode: (mode: Mode) => void;
  /** The map as it was when the task began, so a task lists only what it added. */
  readonly begun: Config;
  /** An arrow or a front has its first point and is waiting for the second. */
  readonly half: boolean;
  /** Whether the last traced line, route or front is still being extended. */
  readonly openLine: boolean;
  /** The number the line being traced has, or the next one will get. */
  readonly lineValue: number;
  readonly onLineValue: (value: number) => void;
  readonly onNextLine: () => void;
  /** Take up a finished line again, to fix its number or add to it. */
  readonly onReopenLine: (index: number) => void;
  /** Find the centres whose isobars run through the traced lines. */
  readonly onDraw: () => void;
  /** Half of the clicks are within this many km of the line the map draws. */
  readonly near: number;
  /** Remove the traced lines and everything that was drawn from them. */
  readonly onTakeChartOff: () => void;
  /** What the map on screen covers, for a box to start from. */
  readonly inView: () => BBox;
}

type Change = (patch: Partial<Config>) => void;

export const FRONT_NAMES: Readonly<Record<FrontKind, string>> = {
  cold: "Cold front",
  warm: "Warm front",
  occluded: "Occluded front",
  stationary: "Stationary front",
};

const SHAPES = {
  front: '<path d="M1 13h22" stroke="currentColor" stroke-width="2"/><path d="M4 13l3.5-7 3.5 7zM13 13l3.5-7 3.5 7z" fill="currentColor"/>',
  chart:
    '<g fill="none" stroke="currentColor" stroke-width="1.6"><ellipse cx="12" cy="9" rx="10.5" ry="7.5"/><ellipse cx="11" cy="9" rx="5" ry="3.4"/></g>',
  pin: '<path d="M12 17c-3.6-4.3-5.4-7.2-5.4-9.9a5.4 5.4 0 0 1 10.8 0c0 2.7-1.8 5.6-5.4 9.9z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="7" r="1.8" fill="currentColor"/>',
  arrow: '<path d="M2 15C7 6 13 4 21 5m-5-3.5L21 5l-4 4.5" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  route:
    '<path d="M4 14l6-9 6 7 5-8" fill="none" stroke="currentColor" stroke-width="1.6"/><g fill="currentColor"><circle cx="4" cy="14" r="2"/><circle cx="10" cy="5" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="21" cy="4" r="2"/></g>',
  country:
    '<path d="M4 5l6-3 5 2 5-1v8l-4 5-6-2-6 1z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.6"/>',
} as const;

export type Sign = keyof typeof SHAPES | "low" | "high";

/** The letter or small drawing at the head of a button or a row. */
export function sign(name: Sign): HTMLElement {
  const wrap = document.createElement("span");
  wrap.className = "sign";
  // Said in words by whatever it stands beside.
  wrap.setAttribute("aria-hidden", "true");
  wrap.classList.add(`is-${name}`);
  if (name === "low" || name === "high") {
    wrap.textContent = name === "low" ? "L" : "H";
    return wrap;
  }
  wrap.innerHTML = `<svg width="24" height="18" viewBox="0 0 24 18">${SHAPES[name]}</svg>`;
  return wrap;
}

/** Which letter the map gives a centre: the library goes by its number. */
export const letterOf = ({ value }: PressureCentre): "low" | "high" => (value < 1013 ? "low" : "high");

function say(text: string): HTMLElement {
  const line = document.createElement("p");
  line.className = "task-note";
  line.textContent = text;
  return line;
}

function stack(className: string, children: readonly (HTMLElement | string)[]): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = className;
  wrap.append(...children);
  return wrap;
}

/** The button that ends a step, full width at the foot of the panel. */
function wide(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const element = button(label, onClick) as HTMLButtonElement;
  element.className = primary ? "wide is-primary" : "wide";
  return element;
}

interface Frame {
  /** What is being done, beside Cancel. */
  readonly name: string;
  /** What to do next, in one line. */
  readonly title: string;
  readonly step?: 1 | 2 | 3;
  readonly body: readonly HTMLElement[];
  readonly foot: readonly HTMLElement[];
}

function frame({ name, title, step, body, foot }: Frame, onCancel: () => void): readonly HTMLElement[] {
  const label = document.createElement("span");
  label.className = "task-name";
  label.textContent = name;
  const cancel = button("Cancel", onCancel);
  cancel.className = "plain-link";

  const heading = document.createElement("h2");
  heading.className = "task-title";
  // Focused when the task opens, so a keyboard and a screen reader arrive at it.
  heading.tabIndex = -1;
  heading.textContent = title;

  const out = [stack("task-head", [label, cancel])];
  if (step !== undefined) {
    const bars = [1, 2, 3].map((n) => {
      const bar = document.createElement("span");
      bar.className = n <= step ? "is-past" : "";
      return bar;
    });
    const count = document.createElement("span");
    count.className = "task-step";
    count.textContent = `Step ${step} of 3`;
    out.push(stack("task-steps", [stack("task-bars", bars), count]));
  }
  return [...out, heading, ...body, stack("task-foot", foot)];
}

/** One letter: its number, and a way to take it off. */
function letterRow(config: Config, index: number, onChange: Change): HTMLElement {
  const centre = config.centres[index]!;
  const kind = letterOf(centre);
  const where = readCoordinate(centre.at);
  const input = numberField("", centre.value, [900, 1080, 0.1], `Pressure at ${where}`, (value) =>
    onChange({ centres: config.centres.map((other, i) => (i === index ? { ...other, value } : other)) }),
  );
  input.className = "letter-value";
  return stack("letter", [
    sign(kind),
    input,
    remove(`Remove the ${kind} at ${where}`, () =>
      onChange({ centres: config.centres.filter((_, i) => i !== index) }),
    ),
  ]);
}

/** One mark that has nothing to edit: what it is, and a way to take it off. */
function plainRow(name: Sign, text: string, title: string, onRemove: () => void): HTMLElement {
  const label = document.createElement("span");
  label.className = "thing-name";
  label.textContent = text;
  return stack("thing", [sign(name), label, remove(title, onRemove)]);
}

/** The traced isobars the map has no line for, at the interval it draws. */
function undrawn(config: Config): string {
  const missing = [...new Set(config.traces.map(({ value }) => value))]
    .filter((value) => value % config.isobarInterval !== 0)
    .sort((a, b) => a - b);
  return missing.length === 0
    ? ""
    : `The map draws an isobar every ${config.isobarInterval} hPa, so it has no line for ${missing.join(", ")}. You can change that once you are done.`;
}

function lineChip(value: number, index: number, config: Config, onChange: Change, editing: Editing): HTMLElement {
  const again = button(String(value), () => editing.onReopenLine(index));
  again.className = "";
  again.setAttribute("aria-label", `Go back to the line ${value}`);
  const off = button("×", () => onChange({ traces: config.traces.filter((_, i) => i !== index) }));
  off.className = "";
  off.setAttribute("aria-label", `Remove the line ${value}`);
  return stack("line-chip", [again, off]);
}

function chart(step: 1 | 2 | 3, config: Config, onChange: Change, editing: Editing): Frame {
  const name = "Tracing a chart";
  if (step === 1) {
    const pick = (mode: "low" | "high", label: string): HTMLElement => {
      const element = button("", () => editing.onMode(mode));
      element.className = "pick";
      element.setAttribute("aria-pressed", String(editing.mode === mode));
      element.append(sign(mode), label);
      return element;
    };
    return {
      name,
      step,
      title: "Click where the chart has an L or an H",
      body: [
        stack("picks", [pick("low", "Low"), pick("high", "High")]),
        say("Then type the number printed under it."),
        stack(
          "letters",
          config.centres.flatMap((centre, index) =>
            centre.mark === false ? [] : [letterRow(config, index, onChange)],
          ),
        ),
      ],
      foot: [wide("Next", () => editing.onDo({ task: "chart", step: 2 }), true)],
    };
  }
  if (step === 2) {
    const number = numberField("Number on this line", editing.lineValue, [900, 1080, 1], "Number on this line", editing.onLineValue);
    number.className = "line-value";
    // The one being traced is the number above, so the list is the others.
    const done = editing.openLine ? config.traces.slice(0, -1) : config.traces;
    const draw = wide("Draw the map", editing.onDraw, true);
    draw.disabled = config.traces.length === 0;
    const next = wide("Start the next line", editing.onNextLine);
    next.disabled = !editing.openLine;
    return {
      name,
      step,
      title: "Click along one of the chart’s lines",
      body: [
        number,
        next,
        ...(done.length === 0
          ? []
          : [
              stack("lines", [
                "Lines so far",
                stack("line-chips", done.map(({ value }, index) => lineChip(value, index, config, onChange, editing))),
              ]),
            ]),
        say("Trace as many as you can. Where there is no line, the map has to guess."),
      ],
      foot: [draw, wide("Back", () => editing.onDo({ task: "chart", step: 1 }))],
    };
  }
  const count = config.traces.length;
  const missing = undrawn(config);
  return {
    name,
    step,
    title: "Does it match the chart?",
    body: [
      say(
        `Drawn from your ${count === 1 ? "line" : `${count} lines`}. Half of your clicks are within ${editing.near} km of the line on the map.`,
      ),
      ...(missing === "" ? [] : [say(missing)]),
    ],
    foot: [
      wide("Yes, done", editing.onDone, true),
      wide("Back to the lines", () => editing.onDo({ task: "chart", step: 2 })),
    ],
  };
}

function frontFields(config: Config, index: number, onChange: Change, onKind: (kind: FrontKind) => void): HTMLElement[] {
  const front = config.fronts[index];
  if (front === undefined) return [];
  const start = readCoordinate(front.through[0] as Position);
  const update = (patch: Partial<Front>): void =>
    onChange({ fronts: config.fronts.map((other, i) => (i === index ? { ...other, ...patch } : other)) });
  return [
    kindField(front.kind, `Kind of the front from ${start}`, onKind),
    checkbox("Marks on the other side", front.flip === true, (on) => update({ flip: on ? true : undefined })),
  ];
}

function kindField(kind: FrontKind, label: string, onKind: (kind: FrontKind) => void): HTMLElement {
  const list = select(
    FRONT_KINDS.map((value) => ({ value, label: FRONT_NAMES[value] })),
    kind,
    (value) => onKind(value as FrontKind),
  );
  list.setAttribute("aria-label", label);
  return field("Kind", list);
}

/** A pin's name, with its icon beside it where there is one to change. */
function pinName(config: Config, index: number, onChange: Change): HTMLInputElement {
  const pin = config.pins[index]!;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "mark-label";
  input.value = pin.label ?? "";
  input.placeholder = "Name, if it has one";
  input.setAttribute("aria-label", `Label for the pin at ${readCoordinate(pin.at)}`);
  input.addEventListener("change", () => onChange({ pins: relabelPin(config.pins, index, input.value) }));
  return input;
}

export function pinSize(config: Config, onChange: Change): HTMLElement {
  return field(
    "Pin size",
    slider(config.pinSize, [3, 20, 0.5], (value) => onChange({ pinSize: value })),
    "One size for every pin, and the icon inside grows with it",
  );
}

const pinText = (pin: Pin): string =>
  pin.label !== undefined && pin.label !== "" ? pin.label : readCoordinate(pin.at);

/** What a pin, an arrow or a route is called in a list. */
export const describe = {
  pin: pinText,
  arrow: ({ from, to }: Config["arrows"][number]): string => `${readCoordinate(from)} → ${readCoordinate(to)}`,
  route: ({ stops }: Config["routes"][number]): string =>
    `Route, ${stops.length} ${stops.length === 1 ? "stop" : "stops"}`,
} as const;

/** The countries highlighted, each with a way out. */
export function highlightChips(config: Config, onChange: Change, notes: Notes): readonly HTMLElement[] {
  if (config.highlight.length === 0) return [];
  const chips = stack(
    "chips",
    config.highlight.map((code) =>
      chip(`${code} ×`, `Stop highlighting ${code}`, () =>
        onChange({ highlight: config.highlight.filter((other) => other !== code) }),
      ),
    ),
  );
  // A code the region does not contain is the quietest failure on the form:
  // nothing happens and the chip sits there looking as though it did.
  const missing = notes["highlight"];
  return missing === undefined ? [chips] : [chips, noteLine(missing)];
}

/** The indexes of what this task has added to a list, which are always its last. */
function added(now: readonly unknown[], begun: readonly unknown[]): readonly number[] {
  return now.map((_, index) => index).slice(begun.length);
}

function edit(
  { what, index }: Extract<Doing, { task: "edit" }>,
  config: Config,
  icons: readonly string[],
  onChange: Change,
): Omit<Frame, "foot"> {
  if (what === "fronts") {
    const front = config.fronts[index]!;
    return {
      name: "Editing a front",
      title: FRONT_NAMES[front.kind],
      body: frontFields(config, index, onChange, (kind) =>
        onChange({ fronts: config.fronts.map((other, i) => (i === index ? { ...other, kind } : other)) }),
      ),
    };
  }
  if (what === "pins") {
    const pin = config.pins[index]!;
    const icon = iconSelect(icons, pin.kind ?? "", (value) => onChange({ pins: repinIcon(config.pins, index, value) }));
    icon.setAttribute("aria-label", `Icon for the pin at ${readCoordinate(pin.at)}`);
    return {
      name: "Editing a pin",
      title: pinText(pin),
      body: [field("Name", pinName(config, index, onChange)), field("Icon", icon)],
    };
  }
  const centre = config.centres[index]!;
  const where = readCoordinate(centre.at);
  const update = (patch: Partial<PressureCentre>): void =>
    onChange({ centres: config.centres.map((other, i) => (i === index ? { ...other, ...patch } : other)) });
  const kind = letterOf(centre);
  return {
    name: `Editing a ${kind}`,
    title: `The ${kind} at ${where}`,
    body: [
      stack("centre", [
        numberField("Pressure, hPa", centre.value, [900, 1080, 0.1], `Pressure at ${where}`, (value) => update({ value })),
        numberField("Size, km", centre.radius ?? 1200, [100, 5000, 50], `Size of the centre at ${where}`, (radius) =>
          update({ radius }),
        ),
        numberField("Stretch", centre.stretch ?? 1, [1, 5, 0.1], `Stretch of the centre at ${where}`, (stretch) =>
          update({ stretch }),
        ),
        numberField("Angle, °", centre.angle ?? 0, [-180, 180, 5], `Angle of the centre at ${where}`, (angle) =>
          update({ angle }),
        ),
        numberField("Longitude", centre.at[0], [-180, 180, 0.1], `Longitude of the centre at ${where}`, (lon) =>
          update({ at: [lon, centre.at[1]] }),
        ),
        numberField("Latitude", centre.at[1], [-85, 85, 0.1], `Latitude of the centre at ${where}`, (lat) =>
          update({ at: [centre.at[0], lat] }),
        ),
      ]),
      // A trough, a ridge, or a system off the edge: it bends the lines, and a
      // letter on it would name a centre the chart does not have. Not offered
      // beside a traced chart, whose own centres are the ones without a letter.
      ...(config.traces.length > 0
        ? []
        : [checkbox("Print its letter", centre.mark !== false, (on) => update({ mark: on ? undefined : false }))]),
    ],
  };
}

/** The whole panel, for the task in hand. */
export function taskPanel(
  doing: Doing,
  config: Config,
  icons: readonly string[],
  onChange: Change,
  editing: Editing,
  notes: Notes,
): readonly HTMLElement[] {
  if (doing.task === "chart") return frame(chart(doing.step, config, onChange, editing), editing.onCancel);
  const made = ((): Omit<Frame, "foot"> => {
    if (doing.task === "edit") return edit(doing, config, icons, onChange);
    const { begun } = editing;
    switch (doing.task) {
      case "low":
      case "high": {
        const placed = added(config.centres, begun.centres);
        return {
          name: `Adding a ${doing.task}`,
          title: `Click where the ${doing.task} is`,
          body: [say("Then type its pressure."), stack("letters", placed.map((index) => letterRow(config, index, onChange)))],
        };
      }
      case "front": {
        const index = added(config.fronts, begun.fronts).at(-1);
        const kind = isFrontMode(editing.mode) ? editing.mode : "cold";
        return {
          name: "Adding a front",
          title: "Click along the front, starting at the low",
          body: [
            ...(index === undefined
              ? [kindField(kind, "Kind of front", editing.onMode)]
              : frontFields(config, index, onChange, editing.onMode)),
            say(editing.half ? "Start set. Now click along it." : "The marks stand on the left as you go."),
          ],
        };
      }
      case "pin": {
        const placed = added(config.pins, begun.pins);
        return {
          name: "Adding a pin",
          title: "Click where the pin goes",
          body: [
            field(
              "Icon for the next pin",
              iconSelect(icons, config.pinIcon, (value) => onChange({ pinIcon: value })),
            ),
            stack(
              "letters",
              placed.map((index) =>
                stack("letter", [
                  sign("pin"),
                  pinName(config, index, onChange),
                  remove(`Remove the pin at ${readCoordinate(config.pins[index]!.at)}`, () =>
                    onChange({ pins: config.pins.filter((_, i) => i !== index) }),
                  ),
                ]),
              ),
            ),
            ...(placed.length === 0 ? [] : [pinSize(config, onChange)]),
          ],
        };
      }
      case "arrow":
        return {
          name: "Adding an arrow",
          title: editing.half ? "Now click where it points" : "Click where the arrow starts",
          body: added(config.arrows, begun.arrows).map((index) =>
            plainRow("arrow", describe.arrow(config.arrows[index]!), "Remove this arrow", () =>
              onChange({ arrows: config.arrows.filter((_, i) => i !== index) }),
            ),
          ),
        };
      case "route":
        return {
          name: "Adding a route",
          title: "Click each stop in order",
          body: added(config.routes, begun.routes).map((index) => say(describe.route(config.routes[index]!))),
        };
      case "highlight":
        return {
          name: "Highlighting",
          title: "Click a country",
          body: [say("Click it again to let it go."), ...highlightChips(config, onChange, notes)],
        };
    }
  })();
  return frame({ ...made, foot: [wide("Done", editing.onDone, true)] }, editing.onCancel);
}
