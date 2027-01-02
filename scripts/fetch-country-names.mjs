/**
 * Vendor what countries are called, from Natural Earth.
 *
 * The topology carries one short form per country — "Dem. Rep. Congo",
 * "W. Sahara" — which is right on a map and is not what anybody types in a
 * table. Natural Earth's own country file has the long, formal, sorted and
 * former names beside it, and the three-letter code, so the join table comes
 * from there rather than from memory.
 *
 *     node scripts/fetch-country-names.mjs
 *
 * Apart from `fetch-natural-earth.mjs` so that refreshing the names does not
 * download the geometry again. Run it only when the source changes.
 *
 * **The territories come from a second file.** Martinique, Réunion and nine
 * others have a code of their own and are part of France, Norway and so on in
 * the country file. The map-units file lists them — and lists Scotland as GB,
 * which is why it only fills codes the first one lacks. Bouvet Island is in
 * neither, and nobody lives there.
 *
 * Everything Natural Earth publishes is public domain.
 */
import { writeFile } from "node:fs/promises";

const BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson";
const OUT = "vendor/country-names.raw.json";

/**
 * `ABBREV` is left out on purpose: "Aus." is Austria there, and AUS is
 * Australia to everyone else.
 */
const COLUMNS = ["NAME", "NAME_LONG", "ADMIN", "FORMAL_EN", "BRK_NAME", "NAME_CIAWF", "NAME_SORT", "NAME_ALT", "NAME_EN"];

/** On the map under a code of our own, because ISO gives them none. */
const OURS = new Map([
  ["Kosovo", "XK"],
  ["Somaliland", "XS"],
  ["N. Cyprus", "XN"],
  ["Siachen Glacier", "XG"],
]);

async function rows(name) {
  const response = await fetch(`${BASE}/${name}.geojson`);
  if (!response.ok) throw new Error(`could not download ${name}: ${response.status} ${response.statusText}`);
  return (await response.json()).features.map((feature) => feature.properties);
}

const [countries, units] = await Promise.all([
  rows("ne_10m_admin_0_countries"),
  rows("ne_50m_admin_0_map_units"),
]);
const table = new Map();

function add(row, code, columns = COLUMNS) {
  const names = [...new Set(columns.map((column) => row[column]?.trim()).filter(Boolean))];
  const a3 = /^[A-Z]{3}$/.test(row.ISO_A3_EH) ? row.ISO_A3_EH : null;
  table.set(code, { code, a3, names });
}

// Largest first, so the country is kept and not Baikonur, which has its code.
for (const row of [...countries].sort((a, b) => b.POP_EST - a.POP_EST)) {
  const code = OURS.get(row.NAME) ?? row.ISO_A2_EH;
  if (/^[A-Z]{2}$/.test(code) && !table.has(code)) add(row, code);
}
// `ADMIN` is the parent here: with it, "France" would also mean Guadeloupe.
const ownNames = COLUMNS.filter((column) => column !== "ADMIN");
for (const row of units) {
  if (/^[A-Z]{2}$/.test(row.ISO_A2_EH) && !table.has(row.ISO_A2_EH)) add(row, row.ISO_A2_EH, ownNames);
}

const list = [...table.values()].sort((a, b) => a.code.localeCompare(b.code));
await writeFile(OUT, `[\n${list.map((entry) => JSON.stringify(entry)).join(",\n")}\n]\n`, "utf8");
console.log(`  ${OUT}  ${list.length} countries and territories`);
