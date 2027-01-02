/**
 * From what somebody typed to the country they meant.
 *
 * A table says "United States", "Korea, Rep." or "Côte d'Ivoire", and a map
 * wants `US`, `KR` and `CI`. Joining on the name the map draws finds France and
 * misses the Democratic Republic of the Congo, which is "Dem. Rep. Congo" there.
 *
 * **It never guesses.** Spelling, case, accents and word order are ignored, and
 * nothing beyond that: a name that is merely close comes back unmatched. A
 * missing country can be seen and asked about. The wrong country, coloured in,
 * looks exactly like a right one.
 */
import { resolveId } from "./iso.js";
import { dataUrl, readData } from "./topology.js";

export interface CountryMatch {
  /** What was asked about, untouched. */
  readonly input: string;
  /** The country's code, or `null` where there is no single answer. */
  readonly code: string | null;
  /**
   * The codes it could be, where there is more than one: "Congo" is two
   * countries and "Korea" is two more. Empty for a name nothing answers to.
   */
  readonly candidates: readonly string[];
}

interface Entry {
  readonly code: string;
  readonly a3: string | null;
  readonly names: readonly string[];
}

/** Names that are one country in the source and two in the world. */
const SHARED: Readonly<Record<string, readonly string[]>> = {
  Congo: ["CD", "CG"],
  Korea: ["KP", "KR"],
  "Virgin Islands": ["VG", "VI"],
};

/** A name without its case, accents, punctuation, "the"s or "St." */
function plain(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’‘`.]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\bthe\b/g, " ")
    .replace(/\bst\b/g, "saint")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Korea, Republic of" and "Korea (Republic of)" read as "Republic of Korea". */
function keysOf(name: string): readonly string[] {
  const turned = /^([^,(]+)[,(]([^,()]+)\)?$/.exec(name.trim());
  const keys = [plain(name)];
  if (turned !== null) keys.push(plain(`${turned[2]} ${turned[1]}`));
  return keys.filter((key) => key !== "");
}

let index: Promise<ReadonlyMap<string, ReadonlySet<string>>> | undefined;

async function build(): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
  const url = dataUrl("names");
  let entries: readonly Entry[];
  try {
    entries = (await readData(url)) as readonly Entry[];
  } catch (cause) {
    throw new Error(`masen: could not read the country names at ${url.href}.`, { cause });
  }
  const found = new Map<string, Set<string>>();
  for (const { code, a3, names } of entries) {
    for (const key of [...names.flatMap(keysOf), ...(a3 === null ? [] : [a3.toLowerCase()])]) {
      const codes = found.get(key) ?? new Set();
      found.set(key, codes.add(code));
    }
  }
  for (const [name, codes] of Object.entries(SHARED)) found.set(plain(name), new Set(codes));
  return found;
}

/**
 * Find the country each of these names, in the order they were given.
 *
 * Takes names, two- and three-letter codes and ISO numbers, mixed as they come.
 * Look at the ones whose `code` is `null` before drawing anything: they are the
 * rows a map would leave out.
 *
 * ```ts
 * await matchCountries(["France", "Ivory Coast", "Korea", "Atlantis"]);
 * // FR, CI, null (KP or KR), null
 * ```
 */
export async function matchCountries(names: Iterable<string>): Promise<readonly CountryMatch[]> {
  // A failed read is not kept, so the next call tries again.
  index ??= build().catch((error: unknown) => {
    index = undefined;
    throw error;
  });
  const known = await index;
  return Array.from(names, (input): CountryMatch => {
    const id = resolveId(input);
    // `resolveId` hands an unknown number back as it is, and that is no country.
    if (id !== null && !/^\d+$/.test(id)) return { input, code: id, candidates: [] };
    for (const key of keysOf(input)) {
      const codes = known.get(key);
      if (codes === undefined) continue;
      const [only] = codes;
      return codes.size === 1 && only !== undefined
        ? { input, code: only, candidates: [] }
        : { input, code: null, candidates: [...codes].sort() };
    }
    return { input, code: null, candidates: [] };
  });
}
