import { countryTable, masen, THEME_NAMES, type MapOptions } from "masen-map";
import { describe, expect, it } from "vitest";
import { check } from "../src/check.js";
import { resolveCountries } from "../src/countries.js";
import { draw } from "../src/draw.js";
import { lookIn } from "./picture.js";

const quick: MapOptions = { region: ["IT"], detail: "110m", size: [400, 400] };
const notes = async (options: Partial<MapOptions>): Promise<string> =>
  (await draw({ ...quick, ...options })).notes.join("\n");

describe("country names", () => {
  it("become codes wherever countries are taken", async () => {
    const { options, questions } = await resolveCountries({
      region: ["Italy", "FR"],
      values: { Spain: 1, "Ivory Coast": 2 },
      extrude: { values: { UK: 3 }, height: 50 },
      highlight: ["Czech Republic"],
      stripe: ["che"],
      names: { Germany: "Deutschland", Rome: "Roma" },
    });
    expect(questions).toEqual([]);
    expect(options).toEqual({
      region: ["IT", "FR"],
      values: { ES: 1, CI: 2 },
      extrude: { values: { GB: 3 }, height: 50 },
      highlight: ["CZ"],
      stripe: ["CH"],
      names: { Germany: "Deutschland", DE: "Deutschland", Rome: "Roma" },
    });
  });

  it("ask when there are two, none, or the same one twice", async () => {
    const { questions } = await resolveCountries({
      region: "africa", values: { Congo: 5, Atlantis: 1, UK: 2, "United Kingdom": 3 },
    });
    expect(questions).toHaveLength(3);
    expect(questions[0]).toMatch(/"Congo" in values could be Dem. Rep. Congo \(CD\) or Congo \(CG\)/);
    expect(questions[1]).toMatch(/"Atlantis" in values is not a country/);
    expect(questions[2]).toMatch(/"UK" and "United Kingdom" in values are the same country, GB/);
  });

  it("leave a ready-made region and a box alone, and take one country by name", async () => {
    expect((await resolveCountries({ region: "europe" })).options).toEqual({ region: "europe" });
    expect((await resolveCountries({ region: { bbox: [1, 2, 3, 4] } })).options).toEqual({ region: { bbox: [1, 2, 3, 4] } });
    expect((await resolveCountries({ region: "Italy" })).options).toEqual({ region: ["IT"] });
  });
});

describe("what masen keeps quiet about", () => {
  it("is nothing on a map with nothing wrong", async () => {
    expect(await notes({ pins: [{ at: [9.19, 45.46], label: "A place" }] })).toBe("");
  });

  it.each([
    ["swapped coordinates", { pins: [{ at: [45.46, 9.19], label: "Milan" }] }, /Outside the map.*the pin "Milan"/],
    ["the far side of a globe", { region: "world", projection: "orthographic", center: [10, 40], pins: [{ at: [-170, -40], label: "Far" }] }, /Outside the map.*"Far"/],
    ["an icon that does not exist", { pins: [{ at: [15, 37.75], kind: "volcano" }] }, /No such icon.*volcano/],
    ["a token that does not exist", { tokens: { "--nope": "red" } }, /No such token.*--nope/],
    ["a number for a country off the map", { values: { IT: 1, US: 2 } }, /not on this map: United States/],
    ["a country with no number", { region: ["IT", "FR"], values: { IT: 1 } }, /No number was given for: France/],
    ["a country whose name does not fit", { region: "west-europe", detail: "50m", size: [1000, 1000] }, /does not fit:.*Luxembourg/],
    ["a scale bar and an arrow left out", { region: "world", scaleBar: true, compass: true }, /No scale bar[\s\S]*No north arrow/],
    ["a city named twice", { pins: [{ at: [12.5, 41.9], label: "Rome" }] }, /printed twice: Rome/],
    ["a name that changed nothing", { names: { Atlantis: "Atlantide" } }, /Not renamed.*Atlantis/],
  ] as [string, Partial<MapOptions>, RegExp][])("says so about %s", async (_, options, expected) => {
    expect(await notes(options)).toMatch(expected);
  }, 20_000);

  it("is said once about a country too small for its name and for the eye", async () => {
    const said = (await draw({ region: "west-europe" })).notes;
    expect(said.filter((note) => note.includes("Monaco"))).toEqual([expect.stringMatching(/^Too small to see/)]);
    expect(said.filter((note) => note.includes("Luxembourg"))).toEqual([expect.stringMatching(/^Shown without a name/)]);
  });

  it("does not complain about a name that was changed", async () => {
    expect(await notes({ names: { IT: "Italia", Rome: "Roma" } })).toBe("");
  });
});

describe("the numbers each colour covers", () => {
  const GROUPS = { region: ["PT", "ES", "FR", "IT"], values: { PT: 6.2, ES: 10.4, FR: 7.5, IT: 6.4 } } as const;
  const said = async (options: Partial<MapOptions>): Promise<string | undefined> =>
    (await draw({ ...quick, ...options })).notes.find((note) => note.startsWith("The numbers each colour covers"));

  it("are said, lowest first", async () => {
    expect(await said({ ...GROUPS, bins: 2 })).toBe(
      "The numbers each colour covers: --bin-1 is 6.2 to 6.4 (2 countries), --bin-2 is 7.5 to 10.4 (2 countries). The map has no key, so write this down.",
    );
  });

  it("are the ones on the map, which has each country in the colour that was said", async () => {
    const values = Object.fromEntries((await countryTable("110m")).map(({ code }, index) => [code, (index * 37) % 101]));
    const { svg, notes: all } = await draw({ region: "world", detail: "110m", values });
    const note = all.find((one) => one.startsWith("The numbers each colour covers")) ?? "";
    const ranges = [...note.matchAll(/--bin-(\d) is (\d+) to (\d+) \((\d+) countries\)/g)].map((found) => found.slice(1).map(Number));
    expect(ranges.map(([bin]) => bin)).toEqual([1, 2, 3, 4, 5]);
    for (const [bin, low, high, count] of ranges as [number, number, number, number][]) {
      const inside = [...svg.matchAll(new RegExp(`data-iso="([^"]*)"[^>]*data-bin="${bin}"`, "g"))].map(([, code]) => values[code as string] as number);
      expect([Math.min(...inside), Math.max(...inside), inside.length]).toEqual([low, high, count]);
    }
  });

  it("are said for raised countries, and for one alone", async () => {
    expect(await said({ region: ["IT", "FR"], extrude: { values: { IT: 3, FR: 9 }, height: 40 }, bins: 2 })).toMatch(
      /--bin-1 is 3 \(1 country\), --bin-2 is 9 \(1 country\)/,
    );
  });

  it("leave out a country that is not on the map", async () => {
    expect(await said({ ...GROUPS, values: { ...GROUPS.values, US: 99 }, bins: 1 })).toMatch(/--bin-1 is 6.2 to 10.4 \(4 countries\)/);
  });

  it("come with a warning when one colour has gains and losses", async () => {
    const mixed = { region: GROUPS.region, values: { PT: -3, ES: 1, FR: 2, IT: 4 }, bins: 2 } as const;
    expect(await notes(mixed)).toMatch(/--bin-1 has numbers below and above zero/);
    expect(await notes({ ...mixed, values: { PT: -3, ES: -1, FR: 2, IT: 4 } })).not.toMatch(/below and above zero/);
    expect(await notes({ ...mixed, values: { PT: 0, ES: 1, FR: 2, IT: 4 } })).not.toMatch(/below and above zero/);
  });
});

describe("a country without a number", () => {
  const some = { region: ["IT", "FR", "ES"], values: { IT: 1 } } as const;

  // It was said to have the plain land colour, in bright red.
  it("is not mentioned when it is highlighted or hatched on purpose", async () => {
    expect(await notes({ ...some, highlight: ["FR"] })).toMatch(/No number was given for: Spain\. They have the plain land colour/);
    expect(await notes({ ...some, highlight: ["FR"], stripe: ["ES"] })).not.toMatch(/No number/);
  });

  it("is not said to be plain when the map gives every country a colour", async () => {
    const said = await notes({ ...some, fill: "political" });
    expect(said).toMatch(/No number was given for: France, Spain|No number was given for: Spain, France/);
    expect(said).not.toMatch(/plain/);
  });

  it("has its name even when masen has no shape for it", async () => {
    expect(await notes({ values: { IT: 1, TV: 2 } })).toMatch(/not on this map: Tuvalu/);
  });
});

describe("a scale bar or an arrow that is left out", () => {
  const nepal = { region: { bbox: [80, 26, 89, 30.6] }, size: [1000, 620] } as const;
  const projectionIn = (said: string): string | undefined => /With ([a-z-]+) it is drawn/.exec(said)?.[1];

  it.each([
    ["a scale bar", { ...nepal, scaleBar: true }, "mp-scale"],
    ["a scale bar from a globe", { region: ["US"], size: [1000, 1000], projection: "orthographic", center: [-100, 40], scaleBar: true }, "mp-scale"],
    ["a north arrow", { region: "west-europe", compass: true }, "mp-compass"],
  ] as [string, Partial<MapOptions>, string][])("comes with a projection that does draw %s", async (_, options, className) => {
    const projection = projectionIn(await notes(options)) as MapOptions["projection"];
    expect(projection).toBeDefined();
    const { center: _center, ...rest } = options;
    const { svg, notes: then } = await draw({ ...quick, ...rest, projection } as MapOptions);
    expect(svg).toContain(`class="${className}"`);
    expect(then.join()).not.toMatch(/No scale bar|No north arrow/);
  });

  it("finds one for each when both are left out", async () => {
    const said = await notes({ region: "west-europe", scaleBar: true, compass: true });
    expect(said).toMatch(/No scale bar.*With albers it is drawn\.\nNo north arrow.*With mercator it is drawn\./);
  });

  it("says when no flat map has one", async () => {
    expect(await notes({ region: "world", scaleBar: true })).toMatch(/No scale bar was drawn.*No flat projection has one here/);
  });
});

describe("every country", () => {
  it("is found by the name masen gives it, or asked about", async () => {
    const table = await countryTable("50m");
    const { options, questions } = await resolveCountries({ region: "world", highlight: table.map(({ name }) => name) });
    // Two are groups of small islands with no code of their own.
    expect(questions.map((question) => /"(.*?)"/.exec(question)?.[1])).toEqual(["Ashmore and Cartier Is.", "Congo", "Indian Ocean Ter."]);
    const asked = new Set(["Ashmore and Cartier Is.", "Congo", "Indian Ocean Ter."]);
    expect(options.highlight).toEqual(table.filter(({ name }) => !asked.has(name)).map(({ code }) => code));
  });
});

describe("the picture", () => {
  const INLAND = [12.6, 42.6] as const;
  const bare = { ...quick, size: [800, 800], placeRank: 0, labelRank: 0, water: false } as const;
  const look = async (options: MapOptions) => lookIn((await draw(options, [800])).pngs[0] as Buffer);

  it("is a PNG of each width asked for", async () => {
    const { pngs } = await draw(quick, [200, 300]);
    expect(pngs.map((png) => [png.subarray(1, 4).toString(), png.readUInt32BE(16)])).toEqual([["PNG", 200], ["PNG", 300]]);
  });

  // The converter knows no stylesheets. It drew everything black at first.
  it.each(THEME_NAMES)("has the colours of the SVG in %s", async (theme) => {
    const options: MapOptions = { ...bare, theme };
    const land = /<path class="mp-country[^>]*? fill="(#[0-9A-F]{6})"/i.exec((await draw(options)).svg)?.[1]?.toUpperCase();
    const [x, y] = (await masen(options)).project(INLAND) ?? [0, 0];
    expect(land).toBeDefined();
    expect((await look(options)).at(x, y)).toBe(land);
  });

  it("colours the country that was named, and only that one", async () => {
    const { options } = await resolveCountries(check({ ...bare, region: ["Italy", "France"], highlight: ["Italy"] }));
    const map = await masen(options);
    const { at } = await look(options);
    const colour = (place: readonly [number, number]): string => at(...(map.project(place) ?? [0, 0]));
    expect(colour(INLAND)).toBe("#C2482F");
    expect(colour([2.5, 47])).toBe("#D8D8D2");
  });

  it("has each route in its own colour", async () => {
    const from = [9, 45.3] as const;
    const ends = { "#1F57B8": [12, 44.3], "#2E8B57": [8.3, 44.9] } as const;
    const routes = Object.entries(ends).map(([colour, to]) => ({ colour, marks: false, stops: [{ at: from }, { at: to }] }));
    const options = check({ ...bare, region: ["IT"], size: [400, 400], routes }) as MapOptions;
    const map = await masen(options);
    // Four times the size, because the middle of a thin slanted line is a blend.
    const { at } = lookIn((await draw(options, [1600])).pngs[0] as Buffer);
    const halfway = (to: readonly [number, number]): string => {
      const [a, b] = [from, to].map((place) => map.project(place) ?? [0, 0]) as [[number, number], [number, number]];
      return at((a[0] + b[0]) * 2, (a[1] + b[1]) * 2);
    };
    expect(Object.values(ends).map(halfway)).toEqual(Object.keys(ends));
  });

  it("is refused for a route in a colour that is none, which would not be drawn", async () => {
    const routes = [{ colour: "steel blue", stops: [{ at: [9, 45] as const }, { at: [12, 42] as const }] }];
    await expect(draw({ ...bare, routes })).rejects.toThrow(/routes\[0\]\.colour is not a colour: "steel blue"/);
  });

  it("is white where the theme has no background", async () => {
    expect((await look(bare)).at(2, 2)).toBe("#FFFFFF");
  });

  // Rivers outside the picture stopped the converter, and the server with it.
  it("is made for open sea, and says that it is empty", async () => {
    const { pngs, notes } = await draw({ region: { bbox: [10, 40, 11, 41] } }, [200]);
    expect(pngs).toHaveLength(1);
    expect(notes[0]).toMatch(/Nothing can be seen.*open sea/);
  });
});
