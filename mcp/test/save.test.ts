import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { toFolder } from "../src/save.js";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "masen-save-"))));
afterEach(() => rmSync(folder, { recursive: true }));
const map = (words: string) => ({ svg: words, png: Buffer.from(words) });

describe("saving", () => {
  it.each([
    ["My Map!", "my-map"], ["Côte d'Ivoire", "cote-d-ivoire"], ["../../etc/passwd", "etc-passwd"], ["/tmp/x.svg", "tmp-x-svg"],
    ["..", "map"], ["", "map"], ["日本", "map"], ["a\0b", "a-b"], ["x".repeat(300), "x".repeat(60)],
  ])("calls %j %s, inside the folder", async (name, file) => {
    expect(await toFolder(folder)(name, map("x"))).toEqual([join(folder, `${file}.svg`), join(folder, `${file}.png`)]);
  });

  it("makes the folder when it is not there", async () => {
    await toFolder(join(folder, "a", "b"))("m", map("x"));
    expect(readdirSync(join(folder, "a", "b")).sort()).toEqual(["m.png", "m.svg"]);
  });

  it("never writes over a file, even when only the picture is there", async () => {
    writeFileSync(join(folder, "m.png"), "mine");
    const [svg, png] = await toFolder(folder)("m", map("new"));
    expect(readFileSync(join(folder, "m.png"), "utf8")).toBe("mine");
    expect([svg, png]).toEqual([join(folder, "m-2.svg"), join(folder, "m-2.png")]);
    expect(readdirSync(folder).sort()).toEqual(["m-2.png", "m-2.svg", "m.png"]);
  });

  it("gives ten maps saved at once ten names, each with its own picture", async () => {
    const save = toFolder(folder);
    const saved = await Promise.all(Array.from({ length: 10 }, (_, i) => save("same", map(String(i)))));
    expect(new Set(saved.flat()).size).toBe(20);
    for (const [i, files] of saved.entries()) for (const file of files) expect(readFileSync(file, "utf8")).toBe(String(i));
  });
});
