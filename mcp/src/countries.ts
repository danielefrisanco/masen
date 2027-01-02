/**
 * Country names to codes, in the options that take countries.
 *
 * A name that fits two countries, or none, is a question for the person. It
 * comes back as one and nothing is drawn, because a map with a country missing
 * looks like a finished map.
 */
import { countryTable, isRegionPreset, matchCountries, REGION_PRESET_NAMES, type MapOptions, type Region } from "masen-map";
import type { Options } from "./check.js";

export interface Resolved {
  readonly options: MapOptions;
  /** What has to be answered before this can be drawn. */
  readonly questions: readonly string[];
}

export async function resolveCountries(given: Options): Promise<Resolved> {
  const questions: string[] = [];

  const named = new Map((await countryTable("50m")).map(({ code, name }) => [code, name]));
  const codes = async (names: readonly string[], option: string): Promise<(string | null)[]> =>
    (await matchCountries(names)).map(({ input, code, candidates }) => {
      if (code !== null) return code;
      questions.push(
        candidates.length > 0
          ? `"${input}" in ${option} could be ${candidates.map((one) => `${named.get(one) ?? one} (${one})`).join(" or ")}. Which one?`
          : `"${input}" in ${option} is not a country masen knows. What should it be, or should it be left out?`,
      );
      return null;
    });

  const list = async (names: readonly string[], option: string): Promise<string[]> =>
    (await codes(names, option)).filter((code) => code !== null);

  const table = async <T>(rows: Readonly<Record<string, T>>, option: string): Promise<Record<string, T>> => {
    const from = new Map<string, string>();
    const out: Record<string, T> = {};
    const entries = Object.entries(rows);
    for (const [index, code] of (await codes(entries.map(([name]) => name), option)).entries()) {
      const [name, row] = entries[index] as [string, T];
      if (code === null) continue;
      const other = from.get(code);
      if (other !== undefined) questions.push(`"${other}" and "${name}" in ${option} are the same country, ${code}. Which one counts?`);
      from.set(code, name);
      out[code] = row;
    }
    return out;
  };

  const place = async (region: Options["region"]): Promise<Region> => {
    if (Array.isArray(region)) return list(region, "region");
    if (typeof region !== "string") return region;
    // "West Europe" is the ready-made one, and "Italy" is a list of one.
    const preset = region.trim().toLowerCase().replace(/\s+/g, "-");
    if (isRegionPreset(preset)) return preset;
    const [match] = await matchCountries([region]);
    if (match !== undefined && (match.code !== null || match.candidates.length > 0)) return list([region], "region");
    throw new Error(`there is no region or country called "${region}". The regions are ${REGION_PRESET_NAMES.join(", ")}.`);
  };
  // `names` holds cities as well, so a key is added and never asked about.
  const both = async (names: Readonly<Record<string, string>>): Promise<Record<string, string>> => {
    const matches = await matchCountries(Object.keys(names));
    const extra = matches.flatMap(({ input, code }) => (code === null ? [] : [[code, names[input] as string] as const]));
    return { ...names, ...Object.fromEntries(extra) };
  };

  const { region, highlight, stripe, values, extrude, names, ...rest } = given;
  const options: MapOptions = {
    ...rest,
    region: await place(region),
    ...(highlight && { highlight: await list(highlight, "highlight") }),
    ...(stripe && { stripe: await list(stripe, "stripe") }),
    ...(values && { values: await table(values, "values") }),
    ...(extrude !== undefined && {
      extrude: typeof extrude === "number" ? extrude : { ...extrude, values: await table(extrude.values, "extrude") },
    }),
    ...(names && { names: await both(names) }),
  };
  return { options, questions };
}
