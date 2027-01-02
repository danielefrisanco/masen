import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Put a map somewhere, and say where.
 *
 * The server does not know what "somewhere" is. On a person's computer it is a
 * folder, below. On the internet it would be a place that gives out links.
 */
export type Save = (name: string, files: { readonly svg: string; readonly png: Buffer }) => Promise<readonly string[]>;

/** A file name out of whatever was asked for, which may be a path. */
const plain = (name: string): string =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "map";

const isTaken = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === "EEXIST";

/** Save into a folder, never over a map that is already there. */
export function toFolder(folder: string): Save {
  return async (name, { svg, png }) => {
    await mkdir(folder, { recursive: true });
    for (let copy = 1; ; copy += 1) {
      const path = join(folder, copy === 1 ? plain(name) : `${plain(name)}-${copy}`);
      const files = [`${path}.svg`, `${path}.png`] as const;
      try {
        await writeFile(files[0], svg, { flag: "wx" });
      } catch (error) {
        if (isTaken(error)) continue;
        throw error;
      }
      try {
        await writeFile(files[1], png, { flag: "wx" });
      } catch (error) {
        // Somebody's picture has this name, so the pair goes under the next.
        await rm(files[0]);
        if (isTaken(error)) continue;
        throw error;
      }
      return files;
    }
  };
}
