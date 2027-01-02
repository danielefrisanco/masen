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
