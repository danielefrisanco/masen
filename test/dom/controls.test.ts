// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ICON_NAMES,
  WEATHER_ICON_STYLES,
  PALETTE_NAMES,
  PROJECTION_NAMES,
  REGION_PRESET_NAMES,
  THEME_NAMES,
  TYPEFACE_NAMES,
} from "../../src/index.js";
import { DEFAULTS, type Config } from "../../tool/src/config.js";
import { buildForm, type Vocabularies } from "../../tool/src/controls.js";
import type { Doing, Editing } from "../../tool/src/doing.js";

/**
 * The form, in a document.
 *
 * Everything else about the tool is tested as data — the URL round trip, the
 * mark encoder, the export sizes — and **both of the bugs a person found were
 * in the part that data cannot reach.** A `<label>` wrapping a `<select>`
 * forwarded clicks to it and made the dropdown close as soon as it opened; a
 * rename handler rebuilt a pin as `{ at, label }` and quietly dropped the icon
 * it had been given. Neither is visible in a config object, and both are a few
 * lines of DOM.
 *
 * So this file builds the real form in a real document and operates the real
 * controls. It asserts behaviour rather than markup: what a click does, what
 * appears when, and what survives an edit.
 */

const VOCABULARY: Vocabularies = {
  regions: REGION_PRESET_NAMES,
  projections: PROJECTION_NAMES,
  themes: THEME_NAMES,
  palettes: PALETTE_NAMES,
  typefaces: TYPEFACE_NAMES,
  icons: ICON_NAMES,
  weatherIcons: WEATHER_ICON_STYLES,
  countries: [
    { code: "FR", name: "France" },
    { code: "DE", name: "Germany" },
  ],
};

const IDLE: Editing = {
  tab: "map",
  onTab: () => {},
  doing: null,
  onDo: () => {},
  onDone: () => {},
  onCancel: () => {},
  mode: "none",
  onMode: () => {},
  begun: DEFAULTS,
  half: false,
  openLine: false,
  lineValue: 1012,
  onLineValue: () => {},
  onNextLine: () => {},
  onReopenLine: () => {},
  onDraw: () => {},
  near: 0,
  onTakeChartOff: () => {},
  inView: () => [-10, 36, 5, 52],
};

let host: HTMLFormElement;

function build(config: Partial<Config> = {}, editing: Partial<Editing> = {}) {
  const changes = vi.fn();
  buildForm(host, { ...DEFAULTS, ...config }, VOCABULARY, changes, { ...IDLE, ...editing });
  return changes;
}

/** The control under a given field label — the way a person finds it. */
function field(label: string): HTMLElement | null {
  for (const name of host.querySelectorAll(".field-label")) {
    if (name.textContent !== label) continue;
    return name.closest(".field");
  }
  return null;
}

/** A button by what it says, leaving out the sign drawn beside it. */
function buttonNamed(label: string): HTMLButtonElement | undefined {
  const said = (button: HTMLButtonElement): string =>
    [...button.childNodes]
      .filter((node) => !(node instanceof HTMLElement && node.classList.contains("sign")))
      .map((node) => node.textContent)
      .join("");
  return [...host.querySelectorAll("button")].find(
    (button) => button.getAttribute("aria-label") === label || said(button) === label,
  );
}

function press(label: string): void {
  const found = buttonNamed(label);
  expect(found, `no button "${label}"`).toBeDefined();
  found?.click();
}

function enter(name: string, value: string): void {
  const input = host.querySelector<HTMLInputElement | HTMLSelectElement>(`[aria-label^="${name}"]`);
  if (input === null) throw new Error(`no field "${name}"`);
  input.value = value;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

const text = (): string => host.textContent ?? "";

beforeEach(() => {
  document.body.replaceChildren();
  host = document.createElement("form");
  document.body.append(host);
});

describe("the form", () => {
  it("builds every group", () => {
    build();
    // The order somebody works in: what am I mapping, how much of it, what do
    // I want it to say, what am I marking on it — and only then what it looks
    // like. Not the order the controls were built in.
    expect([...host.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([
      "Subject",
      "Frame",
      "What it shows",
      "Marks",
      "Look",
    ]);
  });

  /**
   * The bug a person found by trying to use the tool: a label containing a
   * control forwards clicks to it, so a click landing on a `<select>` fires
   * twice — opening the menu and closing it again — and the dropdown only stays
   * open while the mouse button is held down.
   */
  it("never wraps a select in its label", () => {
    build();
    const selects = [...host.querySelectorAll("select")];
    expect(selects.length).toBeGreaterThan(5);
    for (const select of selects) {
      expect(select.closest("label")).toBeNull();
      // And it is still labelled — pointing at it by `for` rather than by
      // containing it is the whole of the fix.
      const label = host.querySelector(`label[for="${select.id}"]`);
      if (select.classList.contains("mark-icon")) continue;
      expect(label, `${select.id} has no label`).not.toBeNull();
    }
  });

  it("gives a group's ? its heading rather than a line of its own", () => {
    build();
    for (const head of host.querySelectorAll(".group-head")) {
      expect(head.querySelector("h2")).not.toBeNull();
      expect(head.querySelector("details.help")).not.toBeNull();
    }
    expect(host.querySelectorAll(".group-head").length).toBeGreaterThanOrEqual(3);
  });
});

describe("the region list", () => {
  const holding = (value: string) =>
    [...host.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === value))!;
  const choose = (list: HTMLSelectElement, value: string) => {
    list.value = value;
    list.dispatchEvent(new Event("change", { bubbles: true }));
  };

  it("offers the world from four sides, and every other region once", () => {
    build();
    const labels = [...holding("world").options].map((o) => o.textContent);
    expect(labels.filter((label) => label!.startsWith("world"))).toEqual([
      "world — centred on 0°",
      "world — centred on 180°",
      "world — north pole",
      "world — south pole",
    ]);
    expect(labels).toHaveLength(REGION_PRESET_NAMES.length + 3 + 2);
  });

  it("turns the map to a globe for a pole, and leaves it alone otherwise", () => {
    const changes = build({ projection: "mercator" });
    choose(holding("world"), "world:180");
    expect(changes).toHaveBeenLastCalledWith({ region: "world", view: "180" });
    choose(holding("world"), "world:north");
    expect(changes).toHaveBeenLastCalledWith({
      region: "world",
      view: "north",
      projection: "orthographic",
    });
    choose(holding("world"), "europe");
    expect(changes).toHaveBeenLastCalledWith({ region: "europe", view: "" });
  });

  it("starts a box from what the map is showing, and edits it a side at a time", () => {
    const chosen = build();
    choose(holding("__box"), "__box");
    expect(chosen).toHaveBeenLastCalledWith({ region: "-10,36,5,52", view: "" });

    const changes = build({ region: "-10,36,5,52" });
    expect(holding("__box").value).toBe("__box");
    expect(host.querySelector(".picker")).toBeNull();
    const type = (name: string, value: string) => {
      const input = host.querySelector<HTMLInputElement>(`[aria-label="${name} side of the box"]`)!;
      input.value = value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    type("East", "20");
    expect(changes).toHaveBeenLastCalledWith({ region: "-10,36,20,52" });
    // Typed past the other side, the number stays and the other side moves.
    type("North", "24");
    expect(changes).toHaveBeenLastCalledWith({ region: "-10,8,5,24" });
    type("South", "75");
    expect(changes).toHaveBeenLastCalledWith({ region: "-10,75,5,85" });
    // No width at all is refused.
    type("West", "5");
    expect(changes).toHaveBeenLastCalledWith({ region: "-10,36,5,52" });
  });

  it("shows the view that is on, and leaves the pole with the globe", () => {
    const pole = { region: "world", view: "south", projection: "orthographic" } as const;
    const changes = build(pole);
    expect(holding("world").value).toBe("world:south");
    choose(holding("equal-earth"), "equal-earth");
    expect(changes).toHaveBeenLastCalledWith({ projection: "equal-earth", view: "" });
    // 180° is a meridian, which every projection can be centred on.
    const turned = build({ region: "world", view: "180", projection: "orthographic" });
    choose(holding("equal-earth"), "equal-earth");
    expect(turned).toHaveBeenLastCalledWith({ projection: "equal-earth", view: "180" });
  });
});

describe("controls that come and go", () => {
  it("asks what is outside the world only where a map can show it", () => {
    const offered = () => host.textContent!.includes("Outside the world");
    build({ region: "europe", projection: "mercator" });
    expect(offered()).toBe(false);
    build({ region: "world", projection: "mercator" });
    expect(offered()).toBe(true);
    const changes = build({ region: "RU", projection: "orthographic" });
    expect(offered()).toBe(true);
    const list = [...host.querySelectorAll("select")].find((s) =>
      [...s.options].some((o) => o.value === "outline"),
    )!;
    expect([...list.options].map((o) => o.value)).toEqual(["lighter", "darker", "outline"]);
    expect(list.value).toBe("lighter");
    list.value = "darker";
    list.dispatchEvent(new Event("change", { bubbles: true }));
    expect(changes).toHaveBeenCalledWith({ surround: "darker" });
  });

  it("offers degree labels only with the grid they annotate", () => {
    build({ graticule: false });
    expect([...host.querySelectorAll(".check span")].map((s) => s.textContent)).not.toContain(
      "Degree labels",
    );
    build({ graticule: true });
    expect([...host.querySelectorAll(".check span")].map((s) => s.textContent)).toContain(
      "Degree labels",
    );
  });

  it("offers the pin size when there is a pin to size", () => {
    build();
    expect(field("Pin size")).toBeNull();
    build({ pins: [{ at: [0, 0] }] });
    expect(field("Pin size")).not.toBeNull();
  });

  /** A name is given to a settlement that was drawn, so with no dots there is
   * nothing below for this control to rank. */
  it("hides the naming rank when no cities are drawn", () => {
    build({ placeRank: 2 });
    expect(field("Cities named")).not.toBeNull();
    build({ placeRank: 0 });
    expect(field("Cities named")).toBeNull();
    // The one that turned them off is still there to turn them back on.
    expect(field("Cities shown")).not.toBeNull();
  });

  it("offers a way out of both city rankings", () => {
    build();
    const shown = field("Cities shown")?.querySelector("select");
    expect([...(shown?.options ?? [])].map((o) => o.value)).toEqual(["0", "1", "2", "3"]);
    expect(shown?.options[0]?.textContent).toBe("none — no city dots");
  });
});

/**
 * Asked for by the person who uses it: while doing something, see only what
 * belongs to it, and everything again once it is done.
 */
describe("one thing at a time", () => {
  const TASKS: readonly Doing[] = [
    ...(["highlight", "pin", "arrow", "route", "low", "high", "front"] as const).map((task) => ({ task })),
    ...([1, 2, 3] as const).map((step) => ({ task: "chart" as const, step })),
  ];

  it("starts a task from a button, in either tab", () => {
    const onDo = vi.fn();
    build({}, { onDo });
    for (const label of ["A pin", "An arrow", "A route", "Highlight a country"]) press(label);
    build({}, { tab: "weather", onDo });
    for (const label of ["A low", "A high", "A front", "Trace a weather chart"]) press(label);
    expect(onDo.mock.calls.map(([doing]) => doing)).toEqual([
      { task: "pin" }, { task: "arrow" }, { task: "route" }, { task: "highlight" },
      { task: "low" }, { task: "high" }, { task: "front" }, { task: "chart", step: 1 },
    ]);
  });

  it("hides everything else until it is over", () => {
    for (const doing of TASKS) {
      build({}, { doing });
      expect(host.querySelectorAll("h2"), doing.task).toHaveLength(1);
      expect(host.querySelector(".tabs, .adders, .group")).toBeNull();
      const onCancel = vi.fn();
      build({}, { doing, onCancel });
      press("Cancel");
      expect(onCancel).toHaveBeenCalledOnce();
    }
    build();
    expect(host.querySelector(".tabs")).not.toBeNull();
    expect(host.classList.contains("is-doing")).toBe(false);
  });

  it("ends a single step with Done", () => {
    for (const doing of TASKS.filter(({ task }) => task !== "chart")) {
      const onDone = vi.fn();
      build({}, { doing, onDone });
      press("Done");
      expect(onDone, doing.task).toHaveBeenCalledOnce();
    }
  });

  it("lists what the task added, not what was there before", () => {
    const old = { at: [0, 50], value: 990 } as const;
    const fresh = { at: [9, 40], value: 985 } as const;
    const changes = build(
      { centres: [old, fresh] },
      { doing: { task: "low" }, mode: "low", begun: { ...DEFAULTS, centres: [old] } },
    );
    expect(host.querySelectorAll(".letter")).toHaveLength(1);
    enter("Pressure at", "970");
    expect(changes).toHaveBeenLastCalledWith({ centres: [old, { ...fresh, value: 970 }] });
  });

  it("says where an arrow is up to", () => {
    build({}, { doing: { task: "arrow" }, mode: "arrow" });
    expect(text()).toContain("Click where the arrow starts");
    build({}, { doing: { task: "arrow" }, mode: "arrow", half: true });
    expect(text()).toContain("Now click where it points");
  });
});

describe("tracing a weather chart", () => {
  const traces = [
    { value: 1008, through: [[0, 50], [5, 52], [9, 51]] },
    { value: 1010, through: [[0, 45]] },
  ] as const;
  const low = { at: [-20, 56], value: 970 } as const;
  const bend = { at: [3, 40], value: 1001, mark: false } as const;
  const at = (step: 1 | 2 | 3): Partial<Editing> => ({
    tab: "weather",
    doing: { task: "chart", step },
    mode: step === 1 ? "low" : step === 2 ? "isobar" : "none",
  });

  it("takes the letters first, each with only its number", () => {
    const onMode = vi.fn();
    const onDo = vi.fn();
    const changes = build({ centres: [low, bend] }, { ...at(1), onMode, onDo });
    expect(buttonNamed("Low")?.getAttribute("aria-pressed")).toBe("true");
    press("High");
    expect(onMode).toHaveBeenCalledWith("high");
    // The centre without a letter is not one of the chart's.
    expect(host.querySelectorAll("input")).toHaveLength(1);
    enter("Pressure at", "968");
    expect(changes).toHaveBeenLastCalledWith({ centres: [{ ...low, value: 968 }, bend] });
    press("Remove the low at 56.0°N 20.0°W");
    expect(changes).toHaveBeenLastCalledWith({ centres: [bend] });
    press("Next");
    expect(onDo).toHaveBeenCalledWith({ task: "chart", step: 2 });
  });

  it("then the lines, the one in hand above and the finished ones below", () => {
    const calls = { onLineValue: vi.fn(), onNextLine: vi.fn(), onReopenLine: vi.fn(), onDraw: vi.fn() };
    const changes = build({ traces }, { ...at(2), openLine: true, lineValue: 1010, ...calls });
    expect(host.querySelector("input")?.value).toBe("1010");
    expect(buttonNamed("Go back to the line 1010")).toBeUndefined();
    enter("Number on this line", "1012");
    expect(calls.onLineValue).toHaveBeenCalledWith(1012);
    press("Go back to the line 1008");
    expect(calls.onReopenLine).toHaveBeenCalledWith(0);
    press("Remove the line 1008");
    expect(changes).toHaveBeenLastCalledWith({ traces: [traces[1]] });
    press("Start the next line");
    press("Draw the map");
    expect(calls.onNextLine).toHaveBeenCalledOnce();
    expect(calls.onDraw).toHaveBeenCalledOnce();
    // With the line finished, both are in the list.
    build({ traces }, at(2));
    expect(buttonNamed("Go back to the line 1010")).toBeDefined();
  });

  it("has nothing to draw, or to finish, before the first click", () => {
    build({}, at(2));
    expect(buttonNamed("Draw the map")?.disabled).toBe(true);
    expect(buttonNamed("Start the next line")?.disabled).toBe(true);
  });

  it("then says how close it came, and about a line it cannot draw", () => {
    const onDo = vi.fn();
    const onDone = vi.fn();
    build({ traces, isobarInterval: 4 }, { ...at(3), near: 10, onDo, onDone });
    expect(text()).toContain("Drawn from your 2 lines. Half of your clicks are within 10 km");
    expect(text()).toContain("every 4 hPa, so it has no line for 1010");
    press("Back to the lines");
    expect(onDo).toHaveBeenCalledWith({ task: "chart", step: 2 });
    press("Yes, done");
    expect(onDone).toHaveBeenCalledOnce();
    build({ traces, isobarInterval: 2 }, at(3));
    expect(text()).not.toContain("it has no line for");
  });

  it("is one row afterwards, to edit or to take off", () => {
    const onDo = vi.fn();
    const onTakeChartOff = vi.fn();
    build({ traces, centres: [low, bend] }, { tab: "weather", onDo, onTakeChartOff });
    // The chart and its L. What it was drawn from is not a list of its own.
    expect([...host.querySelectorAll(".thing-name")].map((name) => name.textContent)).toEqual(["Chart, 2 lines", "970"]);
    press("Edit the traced chart");
    expect(onDo).toHaveBeenCalledWith({ task: "chart", step: 2 });
    press("Take the traced chart off");
    expect(onTakeChartOff).toHaveBeenCalledOnce();
  });
});

describe("the Weather tab's list", () => {
  const fronts = [
    { kind: "cold", through: [[-5, 57], [-5, 51], [-9, 46]], id: "kept" },
    { kind: "warm", through: [[-5, 57], [5, 49]], flip: true },
  ] as const;
  const bend = { at: [3, 40], value: 1001, mark: false } as const;

  it("opens the one that was pressed, with its own fields", () => {
    const onDo = vi.fn();
    build({ fronts, centres: [bend] }, { tab: "weather", onDo });
    // With no traced chart, a centre without a letter is somebody's own.
    expect(text()).toContain("1001, no letter");
    press("Edit the low at 40.0°N 3.0°E");
    expect(onDo).toHaveBeenLastCalledWith({ task: "edit", what: "centres", index: 0 });
    press("Edit the front from 57.0°N 5.0°W");
    expect(onDo).toHaveBeenLastCalledWith({ task: "edit", what: "fronts", index: 0 });

    const changes = build({ centres: [bend] }, { doing: { task: "edit", what: "centres", index: 0 } });
    enter("Size of the centre", "2000");
    expect(changes).toHaveBeenLastCalledWith({ centres: [{ ...bend, radius: 2000 }] });
    host.querySelector<HTMLInputElement>("input[type=checkbox]")?.click();
    expect(changes).toHaveBeenLastCalledWith({ centres: [{ ...bend, mark: undefined }] });
  });

  it("changes a front's kind without losing anything else about it", () => {
    const changes = build({ fronts }, { doing: { task: "edit", what: "fronts", index: 0 } });
    enter("Kind of the front", "occluded");
    expect(changes).toHaveBeenCalledWith({ fronts: [{ ...fronts[0], kind: "occluded" }, fronts[1]] });
    host.querySelector<HTMLInputElement>("input[type=checkbox]")?.click();
    expect(changes).toHaveBeenLastCalledWith({ fronts: [{ ...fronts[0], flip: true }, fronts[1]] });
  });

  it("offers all four kinds while a front is being added", () => {
    const onMode = vi.fn();
    build({}, { doing: { task: "front" }, mode: "cold", onMode });
    expect([...host.querySelectorAll("option")].map((option) => option.value)).toEqual(["cold", "warm", "occluded", "stationary"]);
    enter("Kind of front", "warm");
    expect(onMode).toHaveBeenCalledWith("warm");
  });

  it("removes them one at a time", () => {
    const changes = build({ fronts }, { tab: "weather" });
    press("Remove the front from 57.0°N 5.0°W");
    expect(changes).toHaveBeenLastCalledWith({ fronts: [fronts[1]] });
  });
});

describe("the pressure lines", () => {
  it("says what each control does, as a description and not as its name", () => {
    build({}, { tab: "weather" });
    const controls = [...host.querySelectorAll<HTMLInputElement>(".explained input")];
    const said = controls.map((input) => host.querySelector(`#${input.getAttribute("aria-describedby")}`)?.textContent);
    expect(said).toEqual([
      "Hectopascals between lines. Four is the synoptic convention",
      "Deeper toward each low and high. Near normal pressure stays bare",
      "Along the isobars, anticlockwise round a low in the north. Longer where the lines crowd",
    ]);
    // A label holding the explanation would be read out as one long name.
    expect(controls.map((input) => input.closest("label")?.textContent)).toEqual([
      "Isobar every, hPa",
      "Colour the field",
      "Wind arrows",
    ]);
  });

  it("still changes the map from the controls it explains", () => {
    const changes = build({}, { tab: "weather" });
    for (const box of host.querySelectorAll<HTMLInputElement>(".explained input[type=checkbox]")) box.click();
    expect(changes.mock.calls).toEqual([[{ shading: !DEFAULTS.shading }], [{ wind: !DEFAULTS.wind }]]);
    enter("Isobar every, hPa", "2");
    expect(changes).toHaveBeenLastCalledWith({ isobarInterval: 2 });
  });
});

describe("the mark list", () => {
  const pins = [
    { at: [2.35, 48.86] as [number, number], kind: "airport" },
    { at: [13.4, 52.5] as [number, number], label: "Berlin" },
  ];

  /** The second bug a person found, now through the control that caused it. */
  it("keeps a pin's icon when its name is typed in", () => {
    const changes = build({ pins }, { doing: { task: "edit", what: "pins", index: 0 } });
    enter("Label for the pin", "Charles de Gaulle");
    expect(changes).toHaveBeenCalledWith({
      pins: [
        { at: [2.35, 48.86], kind: "airport", label: "Charles de Gaulle" },
        pins[1],
      ],
    });
  });

  it("keeps a pin's name when its icon is chosen", () => {
    const changes = build({ pins }, { doing: { task: "edit", what: "pins", index: 1 } });
    enter("Icon for the pin", "hospital");
    expect(changes).toHaveBeenCalledWith({
      pins: [pins[0], { at: [13.4, 52.5], label: "Berlin", kind: "hospital" }],
    });
  });

  it("calls a pin by its name, or by where it is", () => {
    const onDo = vi.fn();
    build({ pins }, { onDo });
    expect([...host.querySelectorAll(".thing-name")].map((name) => name.textContent)).toEqual(["48.9°N 2.4°E", "Berlin"]);
    press("Edit the pin at 52.5°N 13.4°E");
    expect(onDo).toHaveBeenCalledWith({ task: "edit", what: "pins", index: 1 });
  });

  it("removes the mark that was asked for", () => {
    const changes = build({ pins });
    host.querySelectorAll<HTMLButtonElement>(".mark-remove")[0]?.click();
    expect(changes).toHaveBeenCalledWith({ pins: [pins[1]] });
  });

  it("drops a highlighted country from its chip", () => {
    const changes = build({ highlight: ["FR", "DE"] });
    const chip = host.querySelector<HTMLButtonElement>(".chips .chip");
    expect(chip?.textContent).toBe("FR ×");
    chip?.click();
    expect(changes).toHaveBeenCalledWith({ highlight: ["DE"] });
  });

  it("says so when there is nothing marked", () => {
    build();
    expect(host.querySelector(".marks-empty")?.textContent).toBe("Nothing marked yet.");
  });

  it("clears every kind of mark at once", () => {
    const changes = build({
      pins,
      highlight: ["FR"],
      arrows: [{ from: [0, 0], to: [1, 1] }],
      routes: [{ stops: [{ at: [0, 0] }] }],
    });
    const clear = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Clear every mark",
    );
    clear?.click();
    expect(changes).toHaveBeenCalledWith({ highlight: [], pins: [], arrows: [], routes: [] });
  });
});
