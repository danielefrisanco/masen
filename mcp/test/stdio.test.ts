import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterAll, beforeAll, expect, it } from "vitest";

/** The program as Claude starts it: built, from another folder, over its input and output. */
const home = mkdtempSync(join(tmpdir(), "masen-home-"));
const client = new Client({ name: "test", version: "0" });
beforeAll(async () => {
  const { MASEN_MAPS: _, ...env } = process.env as Record<string, string>;
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL("../dist/stdio.js", import.meta.url))], cwd: "/", env: { ...env, HOME: home, USERPROFILE: home },
  }));
});
afterAll(async () => {
  await client.close();
  rmSync(home, { recursive: true });
});

it("draws and saves in masen-maps in the home folder", async () => {
  const { content } = await client.callTool({ name: "draw_map", arguments: { options: { region: "Italy", size: [300, 300] } } });
  expect((content as { type: string }[]).map(({ type }) => type)).toEqual(["text", "image"]);
  expect(readdirSync(join(home, "masen-maps")).sort()).toEqual(["map.png", "map.svg"]);
});

it("answers a wrong call and goes on", async () => {
  const wrong = await client.callTool({ name: "draw_map", arguments: { options: { region: "Italy", pins: 5 } } });
  expect(wrong.isError).toBe(true);
  expect((await client.listTools()).tools).toHaveLength(3);
});
