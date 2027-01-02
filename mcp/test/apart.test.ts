import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
// The built one, because the other process is a file that node can run.
import { drawApart } from "../dist/apart.js";

const worker = (name: string): URL => new URL(`./fixtures/${name}.mjs`, import.meta.url);
const italy = { region: ["IT"], detail: "110m", size: [200, 200] } as const;

describe("drawing apart", () => {
  it("gives back the map and its pictures", async () => {
    const { svg, pngs, notes } = await drawApart(italy, [100, 50]);
    expect(svg).toContain("Italy");
    expect(pngs.map((png) => png.readUInt32BE(16))).toEqual([100, 50]);
    expect(notes).toEqual([]);
  });

  it("says what masen said when it refuses", async () => {
    await expect(drawApart({ ...italy, pins: [{ at: [10, 95] }] }, [])).rejects.toThrow(/latitude of 95/);
  });

  it("outlives a converter that stops the whole program", async () => {
    await expect(drawApart(italy, [], { worker: worker("stops") })).rejects.toThrow(/stopped halfway/);
  });

  it("gives up on a map that never ends", async () => {
    await expect(drawApart(italy, [], { worker: worker("forever"), seconds: 0.5 })).rejects.toThrow(/longer than 0\.5 seconds/);
  });

  // The output of the server is the conversation with Claude. A word in it ends that.
  it("lets nothing that is printed get out", () => {
    const script = `const { drawApart } = await import(${JSON.stringify(new URL("../dist/apart.js", import.meta.url).href)});
      const { svg } = await drawApart({ region: "world" }, [], { worker: new URL(${JSON.stringify(worker("noisy").href)}) });
      if (svg !== "<svg/>") process.exit(1);`;
    expect(execFileSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" })).toBe("");
  });

  it("keeps several maps at once apart", async () => {
    const maps = await Promise.all(["FR", "ES", "DE"].map((code) => drawApart({ ...italy, region: [code] }, [])));
    expect(maps.map(({ svg }) => /data-iso="(..)"/.exec(svg)?.[1])).toEqual(["FR", "ES", "DE"]);
  });
});
