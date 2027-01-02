import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// The built one, because it draws in another process.
import { toFolder } from "../dist/save.js";
import { createServer } from "../dist/server.js";

const folder = mkdtempSync(join(tmpdir(), "masen-mcp-"));
const client = new Client({ name: "test", version: "0" });

beforeAll(async () => {
  const [here, there] = InMemoryTransport.createLinkedPair();
  await createServer(toFolder(folder)).connect(there);
  await client.connect(here);
});
afterAll(async () => {
  await client.close();
  rmSync(folder, { recursive: true });
});

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text?: string; data?: string }[];
  return { failed: result.isError === true, kinds: content.map(({ type }) => type), text: content[0]?.text ?? "" };
};
const italy = { region: ["IT"], detail: "110m", size: [400, 400] };

describe("the server", () => {
  it("has three tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name)).toEqual(["list_functions", "explain_function", "draw_map"]);
  });

  it("lists the functions, and explains one, in text only", async () => {
    const list = await call("list_functions");
    expect(list.text.split("\n")).toHaveLength(15);
    expect(list.text).toContain("- pins: Mark places");
    expect(list.text.length).toBeLessThan(2000);
    const pins = await call("explain_function", { name: "pins" });
    expect(pins.kinds).toEqual(["text"]);
    expect(pins.text).toContain("`at`");
  });

  it("shows the example when it is asked to", async () => {
    expect((await call("explain_function", { name: "pins", picture: true })).kinds).toEqual(["text", "image"]);
  });

  it("draws a map, saves both files, and never over the last one", async () => {
    const first = await call("draw_map", { options: italy, file_name: "../../My Map!" });
    expect(first.failed).toBe(false);
    expect(first.kinds).toEqual(["text", "image"]);
    expect(first.text).toContain(join(folder, "my-map.svg"));
    const second = await call("draw_map", { options: italy, file_name: "My Map", picture: false });
    expect(second.kinds).toEqual(["text"]);
    expect(readdirSync(folder).sort()).toEqual(["my-map-2.png", "my-map-2.svg", "my-map.png", "my-map.svg"]);
    expect(readFileSync(join(folder, "my-map.svg"), "utf8")).toContain("Italy");
  });

  it("asks about Congo and saves nothing", async () => {
    const before = readdirSync(folder).length;
    const asked = await call("draw_map", { options: { region: "africa", values: { Congo: 5 } } });
    expect(asked).toMatchObject({ failed: false, kinds: ["text"] });
    expect(asked.text).toMatch(/Nothing was drawn yet[\s\S]*"Congo" in values could be Dem. Rep. Congo \(CD\)/);
    expect(readdirSync(folder)).toHaveLength(before);
  });

  it("says why, when masen refuses", async () => {
    const refused = await call("draw_map", { options: { ...italy, pins: [{ at: [100, 95] }] } });
    expect(refused.failed).toBe(true);
    expect(refused.text).toMatch(/latitude of 95/);
    expect((await call("draw_map", { options: {} })).failed).toBe(true);
  });
});
