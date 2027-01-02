/**
 * What Claude is told about masen: one file per function, in `functions/`.
 *
 * The first paragraph of a file is its line in the list, the rest is the
 * explanation. Anything masen can be asked for, such as the icons, is asked for
 * here and not written down, so a new one appears without an edit.
 */
import { readFileSync, readdirSync } from "node:fs";
import {
  ANCHORS, FRONT_KINDS, ICON_NAMES, LAYERS, REGION_PRESET_NAMES, TOKENS, TYPEFACE_NAMES,
} from "masen-map";

const FOLDER = new URL("../functions/", import.meta.url);

const LISTS: Readonly<Record<string, readonly string[]>> = {
  anchors: ANCHORS,
  fronts: FRONT_KINDS,
  icons: ICON_NAMES,
  layers: LAYERS.filter((layer) => layer.status === "live").map((layer) => layer.name),
  regions: REGION_PRESET_NAMES,
  tokens: TOKENS.filter((token) => token.status === "live").map((token) => token.name),
  typefaces: TYPEFACE_NAMES,
};

export interface Text {
  readonly name: string;
  /** Its line in the list. */
  readonly summary: string;
  /** All of it, as it is sent. */
  readonly body: string;
  /** The options of the example in it. */
  readonly example: Readonly<Record<string, unknown>>;
}

function read(file: string): Text {
  const name = file.replace(/^\d+-|\.md$/g, "");
  const body = readFileSync(new URL(file, FOLDER), "utf8").replace(/\{\{(\w+)\}\}/g, (_, list: string) => {
    const values = LISTS[list];
    if (values === undefined) throw new Error(`${file} asks for "${list}", which is not a list`);
    return values.join(", ");
  });
  const summary = body.split(/\n\n/)[1];
  const example = /```json\n([\s\S]*?)```/.exec(body)?.[1];
  if (summary === undefined || example === undefined) throw new Error(`${file} has no summary or no example`);
  return { name, summary, body, example: JSON.parse(example) as Record<string, unknown> };
}

export const TEXTS: readonly Text[] = readdirSync(FOLDER)
  .filter((file) => file.endsWith(".md"))
  .sort()
  .map(read);
