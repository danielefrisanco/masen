import { describe, expect, it } from "vitest";
import {
  ICON_NAMES,
  WEATHER_ICON_STYLES,
  masen,
  PALETTE_NAMES,
  PROJECTION_NAMES,
  REGION_PRESET_NAMES,
  THEME_NAMES,
  TYPEFACE_NAMES,
} from "../src/index.js";
import { DEFAULTS, decode, encode, toOptions, type Config, type Vocabulary } from "../tool/src/config.js";

/**
 * The tool's URL, which is the only part of it that can rot silently.
 *
 * A dropdown that stops working is obvious the moment anyone opens the page. A
 * link that stops rebuilding the map it was made from is not — it produces a
 * *plausible* map, the default one, and the person who sent it has no way to
 * tell. So the round trip is held by a test, and so is the promise that keeps
 * the links short: a config nobody changed encodes to nothing at all.
 *
 * The last two tests are the ones that matter most. Every value in a URL is
 * user input arriving from a link that may have been edited by hand, truncated
 * by a chat client, or written against an older version of the tool — and a
 * value the library will reject does not fail one control, it fails the whole
 * render.
 */

const VOCABULARY: Vocabulary = {
  regions: REGION_PRESET_NAMES,
  projections: PROJECTION_NAMES,
  themes: THEME_NAMES,
  palettes: PALETTE_NAMES,
  typefaces: TYPEFACE_NAMES,
  icons: ICON_NAMES,
  weatherIcons: WEATHER_ICON_STYLES,
};

const CHOSEN: Config = {
  region: "GR,TR,BG",
  // Only `world` has views, so this one can only be the default here.
  surround: "outline",
  view: "",
  projection: "mercator",
  theme: "atlas",
  palette: "patina",
  typeface: "serif",
  detail: "50m",
  width: 1200,
  height: 700,
  sea: false,
  seaNames: true,
  graticule: true,
  gridLabels: true,
  neighbours: true,
  terrain: ["glacier", "mountain"],
  water: ["river"],
  disputed: false,
  placeRank: 3,
  labelRank: 2,
  borderWidth: 2.5,
  landEdgeWidth: 1.2,
  labelSize: 17,
  pinIcon: "airport",
  pinSize: 11,
  weatherIcons: "badge",
  scaleBar: true,
  credit: "Made by someone",
  highlight: ["GR"],
  pins: [{ at: [23.73, 37.98], label: "Athens" }],
  arrows: [{ from: [23.73, 37.98], to: [28.98, 41.01] }],
  routes: [{ stops: [{ at: [23.73, 37.98] }, { at: [23.32, 42.7] }] }],
  centres: [
    { at: [-18, 60], value: 976, radius: 1100, stretch: 1.6, angle: 60 },
    { at: [28, 52], value: 1026 },
  ],
  fronts: [
    { kind: "cold", through: [[-4, 56], [-6, 50], [-13, 45]] },
    { kind: "stationary", through: [[8, 40], [16, 43]], flip: true },
  ],
  traces: [{ value: 1008, through: [[-10.25, 50.5], [0, 52]] }],
  isobarInterval: 2,
  shading: true,
  wind: true,
};

const round = (search: string): Config => decode(search, VOCABULARY);

describe("the weather icon style", () => {
  it("reaches the library only when it was changed", () => {
    expect(toOptions(DEFAULTS).weatherIcons).toBeUndefined();
    expect(toOptions({ ...DEFAULTS, weatherIcons: "outline" }).weatherIcons).toBe("outline");
  });

  it("falls back to the default for a style that does not exist", () => {
    expect(round("weatherIcons=bold").weatherIcons).toBe("bold");
    expect(round("weatherIcons=neon").weatherIcons).toBe("colour");
  });
});

describe("pressure centres in the URL", () => {
  it("drop a value the library would refuse rather than failing the map", () => {
    const config = round("wx=10,50,5000;10,50,abc;12,44,1004,999999,0,700");
    expect(config.centres).toEqual([
      { at: [10, 50], value: 1080 },
      { at: [12, 44], value: 1004, radius: 5000, stretch: 1, angle: 180 },
    ]);
  });

  it("reach the library as a pressure option", () => {
    const options = toOptions({ ...DEFAULTS, centres: [{ at: [0, 50], value: 990 }] });
    expect(options.pressure).toEqual({ centres: [{ at: [0, 50], value: 990 }], interval: 4 });
    expect(toOptions(DEFAULTS).pressure).toBeUndefined();
  });

  it("keep a tenth of a hectopascal and a centre with no letter", () => {
    const decoded = decode("wx=100,14.6,1009.6,140,1.2,-10;90.3,18.5,1010.6,620,2.7,-68,0", VOCABULARY);
    expect(decoded.centres).toEqual([
      { at: [100, 14.6], value: 1009.6, radius: 140, stretch: 1.2, angle: -10 },
      { at: [90.3, 18.5], value: 1010.6, radius: 620, stretch: 2.7, angle: -68, mark: false },
    ]);
    expect(decode(encode(decoded), VOCABULARY).centres).toEqual(decoded.centres);
  });

  it("ask for shading only when it is switched on", () => {
    const centres = [{ at: [0, 50], value: 990 }] as const;
    expect(toOptions({ ...DEFAULTS, centres, shading: true }).pressure?.shading).toBe(true);
    expect(toOptions({ ...DEFAULTS, centres }).pressure).not.toHaveProperty("shading");
    expect(decode("shading=1", VOCABULARY).shading).toBe(true);
    expect(toOptions({ ...DEFAULTS, centres, wind: true }).pressure?.wind).toBe(true);
    expect(toOptions({ ...DEFAULTS, centres }).pressure).not.toHaveProperty("wind");
  });
});

describe("fronts in the URL", () => {
  it("drop what the library would refuse rather than failing the map", async () => {
    const config = round(
      // One point; the same point twice; a kind that is not one; and a good one
      // with a broken pair in the middle of it.
      "front=cold;10,50|warm;10,50;10,50|gale;1,2;3,4|occluded,flip;1,50;x,y;4,52",
    );
    expect(config.fronts).toEqual([
      { kind: "occluded", through: [[1, 50], [4, 52]], flip: true },
    ]);
    await expect(masen(toOptions(config))).resolves.toBeDefined();
  });

  it("count 180° east and 180° west as one place", () => {
    expect(round("front=warm;180,40;-180,40").fronts).toEqual([]);
  });

  it("reach the library with no pressure centre on the map", () => {
    const fronts = [{ kind: "cold", through: [[0, 50], [2, 45]] }] as const;
    const options = toOptions({ ...DEFAULTS, fronts });
    expect(options.fronts).toEqual(fronts);
    expect(options.pressure).toBeUndefined();
    expect(toOptions(DEFAULTS).fronts).toBeUndefined();
  });

  it("are capped, so a crafted link cannot hang the page", () => {
    const line = `cold;${Array.from({ length: 90 }, (_, i) => `${i},40`).join(";")}`;
    const { fronts } = round(`front=${Array(50).fill(line).join("|")}`);
    expect(fronts).toHaveLength(20);
    expect(fronts[0]?.through).toHaveLength(50);
  });
});

describe("the views of the world", () => {
  const read = (query: string) => decode(query, VOCABULARY);

  it("travel in the link, and reach the library as a centre", () => {
    const turned = read("region=world&view=180");
    expect(encode(turned)).toContain("view=180");
    expect(toOptions(turned).center).toBe(180);
    expect(toOptions(read("region=world&view=north&projection=orthographic")).center).toEqual([0, 90]);
    expect(toOptions(read("region=world&view=south&projection=orthographic")).center).toEqual([0, -90]);
    // The world as it always was says nothing about a centre.
    expect(toOptions(read("region=world"))).not.toHaveProperty("center");
  });

  it("are dropped where the library would refuse them", async () => {
    for (const query of [
      "region=world&view=north&projection=mercator",
      "region=europe&view=180",
      "region=FR,DE&view=south&projection=orthographic",
      "region=world&view=toString",
      "region=world&view=90",
    ]) {
      const config = read(query);
      expect(config.view, query).toBe("");
      expect(toOptions(config), query).not.toHaveProperty("center");
    }
  });

  it.each([
    ...VOCABULARY.projections.map((projection) => ["180", projection] as const),
    ["north", "orthographic"] as const,
    ["south", "orthographic"] as const,
  ])("draw: %s on %s", async (view, projection) => {
    // No cities, names or sea: the question is whether the library accepts it.
    const bare = "region=world&placeRank=0&labelRank=0&sea=0";
    const map = await masen(toOptions(read(`${bare}&view=${view}&projection=${projection}`)));
    expect(map.svg).toContain('class="mp-country"');
  });
});

describe("what is outside the world", () => {
  it("travels in the link, and reaches the library only when it was changed", () => {
    expect(toOptions(DEFAULTS)).not.toHaveProperty("surround");
    const darker = decode("region=world&surround=darker", VOCABULARY);
    expect(encode(darker)).toContain("surround=darker");
    expect(toOptions(darker).surround).toBe("darker");
    expect(decode("surround=brighter", VOCABULARY).surround).toBe("lighter");
  });
});

describe("the tool's URL", () => {
  it("is empty when nothing was chosen", () => {
    // A fresh page has a bare address, and a shared one carries exactly the
    // decisions its author made. It also means a default can be changed later
    // without stranding old links on a value nobody picked.
    expect(encode(DEFAULTS)).toBe("");
  });

  it("rebuilds every choice it was given", () => {
    expect(decode(encode(CHOSEN), VOCABULARY)).toEqual(CHOSEN);
  });

  it("writes only what differs from the default", () => {
    const query = encode({ ...DEFAULTS, theme: "noir" });
    expect(query).toBe("theme=noir");
  });

  it("ignores a value it does not recognise rather than failing", () => {
    const config = decode("theme=chartreuse&projection=spiral&detail=1m", VOCABULARY);
    expect(config.theme).toBe(DEFAULTS.theme);
    expect(config.projection).toBe(DEFAULTS.projection);
    expect(config.detail).toBe(DEFAULTS.detail);
  });

  it("refuses a region the library would throw on", () => {
    // `region: "atlantis"` is not a preset and not a code list. Handing it on
    // would not produce a wrong map — it would produce no map, because an
    // unknown preset throws inside the library.
    expect(decode("region=atlantis", VOCABULARY).region).toBe(DEFAULTS.region);
    expect(decode("region=GR,TR", VOCABULARY).region).toBe("GR,TR");
    expect(decode("region=europe", VOCABULARY).region).toBe("europe");
  });

  it("carries a box in the region, and refuses one that is not a box", () => {
    expect(round("region=93,3,118,24").region).toBe("93,3,118,24");
    expect(toOptions(decode("region=150,-30,-140,25", VOCABULARY)).region).toEqual({
      bbox: [150, -30, -140, 25],
    });
    expect(decode("region=93,24,118,3", VOCABULARY).region).toBe(DEFAULTS.region);
  });

  it("pulls a number back into range instead of passing it on", () => {
    const config = decode("width=99999&labelSize=-4&placeRank=9&borderWidth=abc", VOCABULARY);
    expect(config.width).toBe(4000);
    expect(config.labelSize).toBe(6);
    expect(config.placeRank).toBe(3);
    expect(config.borderWidth).toBe(DEFAULTS.borderWidth);
  });

  it("carries a rank of none, and still refuses one that is not a rank", () => {
    expect(round("placeRank=0&labelRank=0")).toMatchObject({ placeRank: 0, labelRank: 0 });
    expect(round("placeRank=-2").placeRank).toBe(0);
    expect(round("placeRank=9").placeRank).toBe(3);
  });

  it("keeps only the cover kinds that exist", () => {
    expect(decode("terrain=mountain,forest,glacier", VOCABULARY).terrain).toEqual([
      "mountain",
      "glacier",
    ]);
  });

  it("caps a credit line rather than letting a crafted link set one", () => {
    expect(decode(`credit=${"x".repeat(500)}`, VOCABULARY).credit).toHaveLength(120);
  });
});

describe("the config as library options", () => {
  it("hands a preset over as a name and codes over as a list", () => {
    expect(toOptions({ ...DEFAULTS, region: "africa" }).region).toBe("africa");
    expect(toOptions({ ...DEFAULTS, region: "gr, tr" }).region).toEqual(["GR", "TR"]);
  });

  it("sets a token only when it was moved off the default", () => {
    expect(toOptions(DEFAULTS).tokens).toBeUndefined();
    expect(toOptions({ ...DEFAULTS, borderWidth: 2 }).tokens).toEqual({ "--border-width": "2" });
  });

  it("asks for degree labels only along with the grid they annotate", () => {
    expect(toOptions({ ...DEFAULTS, graticule: false, gridLabels: true }).graticule).toBe(false);
    expect(toOptions({ ...DEFAULTS, graticule: true, gridLabels: false }).graticule).toBe(true);
    expect(toOptions({ ...DEFAULTS, graticule: true, gridLabels: true }).graticule).toEqual({
      labels: true,
    });
  });

  /**
   * The icon belongs to the pin, not to the map. `pinIcon` is a setting on the
   * *tool* — what the next click drops — so it must not reach into pins that
   * were already placed with something else.
   */
  it("leaves every pin the icon it was dropped with", () => {
    const pins = [
      { at: [2, 48] as [number, number], kind: "airport" },
      { at: [10, 50] as [number, number] },
    ];
    expect(toOptions({ ...DEFAULTS, pins, pinIcon: "hospital" }).pins).toEqual(pins);
    expect(toOptions({ ...DEFAULTS, pins, pinIcon: "" }).pins).toEqual(pins);
  });

  /**
   * The size has to travel as a token rather than as CSS the caller writes,
   * because the geometry reads it: a pin is a circle *and* a glyph scaled to sit
   * inside it, and a rule that only reaches the circle grows the mark while
   * leaving the icon where it was.
   */
  it("sends the pin size through the token the geometry reads", async () => {
    expect(toOptions({ ...DEFAULTS, pinSize: 7 }).tokens).toBeUndefined();
    expect(toOptions({ ...DEFAULTS, pinSize: 14 }).tokens).toEqual({ "--pin-size": "14" });

    const big = await masen({
      ...toOptions({
        ...DEFAULTS,
        pinSize: 14,
        pins: [{ at: [2.35, 48.86], kind: "airport" }],
      }),
      detail: "110m",
      size: [400, 300],
      theme: "minimal",
    });
    const small = await masen({
      ...toOptions({ ...DEFAULTS, pins: [{ at: [2.35, 48.86], kind: "airport" }] }),
      detail: "110m",
      size: [400, 300],
      theme: "minimal",
    });
    const radius = (svg: string): number =>
      Number(/<circle class="mp-pin-mark"[^>]* r="([\d.]+)"/.exec(svg)?.[1] ?? NaN);
    expect(radius(big.svg)).toBeGreaterThan(radius(small.svg));
    // And the glyph with it, which is the whole reason this is not a CSS rule.
    const scale = (svg: string): number =>
      Number(/class="mp-icon"[^>]*scale\(([\d.]+)\)/.exec(svg)?.[1] ?? NaN);
    expect(scale(big.svg)).toBeGreaterThan(scale(small.svg));
  });

  it("leaves out a palette and a typeface rather than passing an empty one", () => {
    const bare = toOptions(DEFAULTS);
    expect("palette" in bare).toBe(false);
    expect("typeface" in bare).toBe(false);
  });

  /**
   * The whole point of the two modules together: anything a URL can say, the
   * library can draw. A tool that encodes a state its own renderer rejects is
   * worse than one with fewer options.
   */
  it("draws every configuration the URL can express", async () => {
    for (const config of [DEFAULTS, CHOSEN, decode("region=world&projection=orthographic&graticule=1", VOCABULARY)]) {
      const map = await masen({ ...toOptions(config), detail: "110m", size: [400, 300] });
      expect(map.svg.startsWith("<svg")).toBe(true);
      expect(map.svg).toContain("<path");
    }
  });
});
