import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isoTable, matchCountries } from "../src/index.js";

const codes = async (...names: string[]): Promise<(string | null)[]> =>
  (await matchCountries(names)).map((match) => match.code);

describe("matchCountries", () => {
  it("finds the names a table uses and the map does not", async () => {
    expect(await codes("United States", "UK", "Ivory Coast", "Democratic Republic of the Congo", "South Sudan")).toEqual(
      ["US", "GB", "CI", "CD", "SS"],
    );
    expect(await codes("Czech Republic", "Türkiye", "Viet Nam", "Burma", "Swaziland")).toEqual(
      ["CZ", "TR", "VN", "MM", "SZ"],
    );
  });

  it("does not mind case, accents, punctuation or which way round it is", async () => {
    expect(await codes("  cote d’ivoire ", "CÔTE D'IVOIRE", "St Lucia", "Saint Lucia", "Trinidad & Tobago")).toEqual(
      ["CI", "CI", "LC", "LC", "TT"],
    );
    expect(await codes("Korea, Rep.", "Korea, Republic of", "Korea (Republic of)", "Gambia, The", "the Gambia")).toEqual(
      ["KR", "KR", "KR", "GM", "GM"],
    );
  });

  it("takes codes and numbers, mixed in with names", async () => {
    expect(await codes("FR", "fra", "250", "076", "XK", "XKX", "EL")).toEqual(
      ["FR", "FR", "FR", "BR", "XK", "XK", "GR"],
    );
  });

  it("asks when a name is two countries, and says which", async () => {
    expect(await matchCountries(["Congo", "korea", "Virgin Islands"])).toEqual([
      { input: "Congo", code: null, candidates: ["CD", "CG"] },
      { input: "korea", code: null, candidates: ["KP", "KR"] },
      { input: "Virgin Islands", code: null, candidates: ["VG", "VI"] },
    ]);
  });

  it("leaves what is not a country alone, however close it is", async () => {
    const names = ["Atlantis", "Frence", "Europe", "World", "Total", "England", "Euro area", "999", "ZZ", "", "—"];
    expect(await matchCountries(names)).toEqual(names.map((input) => ({ input, code: null, candidates: [] })));
  });

  /**
   * The one that matters when the source is refreshed. Two countries sharing a
   * name would turn a match into a question, and a wrong column — the parent
   * country's name on every territory — is how that happens.
   */
  it("gives every name in the data back to its own country, but for the shared ones", async () => {
    const table = JSON.parse(readFileSync("data/names.json", "utf8")) as {
      code: string; a3: string | null; names: string[];
    }[];
    const asked = table.flatMap(({ code, a3, names }) => [...names, ...(a3 === null ? [] : [a3])].map((name) => ({ code, name })));
    const answers = await matchCountries(asked.map(({ name }) => name));
    const astray = asked.filter(({ code }, i) => answers[i]?.code !== code).map(({ name }) => name);
    expect(astray.sort()).toEqual(["Congo", "Virgin Islands"]);
  });

  it("has a name for every code there is, but for one empty island", async () => {
    const table = JSON.parse(readFileSync("data/names.json", "utf8")) as { code: string }[];
    const named = new Set(table.map(({ code }) => code));
    // XI is the map's own shape for two islands that are named one by one.
    expect(isoTable().map(({ code }) => code).filter((code) => !named.has(code))).toEqual(["BV", "XI"]);
  });
});
