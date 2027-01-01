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
import { buildForm, type Editing, type Vocabularies } from "../../tool/src/controls.js";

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
  mode: "none",
  openLine: false,
  onMode: () => {},
  onFinishLine: () => {},
  onFit: () => {},
  onUndoFit: null,
  fitted: "",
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

  /**
   * The icon dropdown sets what the *next* click drops. Outside the gesture it
   * is a control with nothing to act on.
   */
  it("offers the next pin's icon only while pins are being dropped", () => {
    build({}, { mode: "none" });
    expect(field("Icon for the next pin")).toBeNull();
    build({}, { mode: "arrow" });
    expect(field("Icon for the next pin")).toBeNull();
    build({}, { mode: "pin" });
    expect(field("Icon for the next pin")).not.toBeNull();
  });

  it("offers the pin size when there is a pin to size", () => {
    build();
    expect(field("Pin size")).toBeNull();
    build({ pins: [{ at: [0, 0] }] });
    expect(field("Pin size")).not.toBeNull();
    build({}, { mode: "pin" });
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

  it("offers to finish a route only while one is open", () => {
    const text = (): string[] => [...host.querySelectorAll("button")].map((b) => b.textContent ?? "");
    build({}, { mode: "route", openLine: false });
    expect(text()).not.toContain("Finish this route");
    build({}, { mode: "route", openLine: true });
    expect(text()).toContain("Finish this route");
  });
});

describe("isobars traced off another chart", () => {
  const traces = [
    { value: 1008, through: [[0, 50], [5, 52], [9, 51]] },
    { value: 1010, through: [[0, 45]] },
  ] as const;
  const press = (label: string): void => {
    const found = [...host.querySelectorAll("button")].find((b) => b.textContent === label || b.title === label);
    expect(found, `no button "${label}"`).toBeDefined();
    found?.click();
  };
  const text = (): string => host.textContent ?? "";

  it("take no room until someone traces one", () => {
    build({}, { tab: "weather" });
    expect(text()).not.toContain("Traced isobars");
    build({}, { tab: "weather", mode: "isobar" });
    expect(text()).toContain("Traced isobars");
    expect(text()).not.toContain("Fit the map to these lines");
  });

  it("are told which isobar they are, and removed one at a time", () => {
    const changes = build({ traces }, { tab: "weather", mode: "isobar" });
    expect(text()).toContain("3 points from 50.0°N 0.0°E");
    expect(text()).toContain("1 point from 45.0°N 0.0°E");
    const value = host.querySelector<HTMLInputElement>('[aria-label^="Pressure of the line"]');
    if (value === null) throw new Error("no field for the isobar");
    value.value = "1004";
    value.dispatchEvent(new Event("change", { bubbles: true }));
    expect(changes).toHaveBeenLastCalledWith({ traces: [{ ...traces[0], value: 1004 }, traces[1]] });
    press("Remove this line");
    expect(changes).toHaveBeenLastCalledWith({ traces: [traces[1]] });
    press("Clear the weather");
    expect(changes).toHaveBeenLastCalledWith({ centres: [], fronts: [], traces: [] });
  });

  it("are fitted on request, and the panel says how it came out", () => {
    const onFit = vi.fn();
    const onFinishLine = vi.fn();
    build({ traces }, { tab: "weather", mode: "isobar", openLine: true, onFit, onFinishLine, fitted: "Fitted with 3 centres" });
    press("Finish this line");
    press("Fit the map to these lines");
    expect(onFinishLine).toHaveBeenCalledOnce();
    expect(onFit).toHaveBeenCalledOnce();
    expect(text()).toContain("Fitted with 3 centres");
  });

  it("can have the fit undone, even once the lines are gone", () => {
    build({ traces }, { tab: "weather" });
    expect(text()).not.toContain("Undo the fit");
    const onUndoFit = vi.fn();
    build({ traces }, { tab: "weather", onUndoFit });
    press("Undo the fit");
    build({}, { tab: "weather", onUndoFit });
    press("Undo the fit");
    expect(onUndoFit).toHaveBeenCalledTimes(2);
  });

  it("say so when the map draws no line at that pressure", () => {
    build({ traces, isobarInterval: 4 }, { tab: "weather" });
    expect(text()).toContain("every 4 hPa, so it has no line for 1010");
    build({ traces, isobarInterval: 2 }, { tab: "weather" });
    expect(text()).not.toContain("it has no line for");
  });
});

describe("the Weather tab's fronts", () => {
  const fronts = [
    { kind: "cold", through: [[-5, 57], [-5, 51], [-9, 46]], id: "kept" },
    { kind: "warm", through: [[-5, 57], [5, 49]], flip: true },
  ] as const;
  const buttons = (): HTMLButtonElement[] => [...host.querySelectorAll("button")];
  const press = (label: string): void => {
    const found = buttons().find((b) => b.textContent === label || b.title === label);
    expect(found, `no button "${label}"`).toBeDefined();
    found?.click();
  };

  it("offers all four, and a way to finish only while one is open", () => {
    build({}, { tab: "weather", mode: "cold", openLine: false });
    const modes = [...(field("Clicking the map")?.querySelectorAll("option") ?? [])].map((o) => o.value);
    expect(modes).toEqual(["none", "low", "high", "isobar", "cold", "warm", "occluded", "stationary"]);
    expect(buttons().map((b) => b.textContent)).not.toContain("Finish this front");
    const onFinishLine = vi.fn();
    build({ fronts }, { tab: "weather", mode: "cold", openLine: true, onFinishLine });
    press("Finish this front");
    expect(onFinishLine).toHaveBeenCalledOnce();
  });

  it("change kind without losing anything else about the front", () => {
    const changes = build({ fronts }, { tab: "weather" });
    const kind = host.querySelector<HTMLSelectElement>('[aria-label^="Kind of the front"]');
    expect(kind?.value).toBe("cold");
    if (kind === null) return;
    kind.value = "occluded";
    kind.dispatchEvent(new Event("change", { bubbles: true }));
    expect(changes).toHaveBeenCalledWith({ fronts: [{ ...fronts[0], kind: "occluded" }, fronts[1]] });
  });

  it("turn round, and are removed one at a time", () => {
    const changes = build({ fronts }, { tab: "weather" });
    const boxes = [...host.querySelectorAll<HTMLInputElement>(".centre input[type=checkbox]")];
    expect(boxes.map((b) => b.checked)).toEqual([false, true]);
    boxes[0]?.click();
    expect(changes).toHaveBeenLastCalledWith({ fronts: [{ ...fronts[0], flip: true }, fronts[1]] });
    press("Remove this front");
    expect(changes).toHaveBeenLastCalledWith({ fronts: [fronts[1]] });
  });

  it("clear with the rest of the weather, even with no pressure centre", () => {
    const changes = build({ fronts }, { tab: "weather" });
    press("Clear the weather");
    expect(changes).toHaveBeenCalledWith({ centres: [], fronts: [], traces: [] });
  });
});

describe("the mark list", () => {
  const pins = [
    { at: [2.35, 48.86] as [number, number], kind: "airport" },
    { at: [13.4, 52.5] as [number, number], label: "Berlin" },
  ];

  /** The second bug a person found, now through the control that caused it. */
  it("keeps a pin's icon when its name is typed in", () => {
    const changes = build({ pins });
    const input = host.querySelector<HTMLInputElement>(".mark-label");
    expect(input).not.toBeNull();
    if (input === null) return;
    input.value = "Charles de Gaulle";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(changes).toHaveBeenCalledWith({
      pins: [
        { at: [2.35, 48.86], kind: "airport", label: "Charles de Gaulle" },
        pins[1],
      ],
    });
  });

  it("keeps a pin's name when its icon is chosen", () => {
    const changes = build({ pins });
    const icons = host.querySelectorAll<HTMLSelectElement>(".mark-icon");
    const second = icons[1];
    expect(second).toBeDefined();
    if (second === undefined) return;
    second.value = "hospital";
    second.dispatchEvent(new Event("change", { bubbles: true }));
    expect(changes).toHaveBeenCalledWith({
      pins: [pins[0], { at: [13.4, 52.5], label: "Berlin", kind: "hospital" }],
    });
  });

  it("shows each pin's own icon rather than one for all of them", () => {
    build({ pins });
    expect([...host.querySelectorAll<HTMLSelectElement>(".mark-icon")].map((s) => s.value)).toEqual([
      "airport",
      "",
    ]);
  });

  it("removes the mark that was asked for", () => {
    const changes = build({ pins });
    const remove = host.querySelectorAll<HTMLButtonElement>(".mark-remove");
    remove[0]?.click();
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
