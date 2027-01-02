import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The server can be moved out by copying its folder, as long as this holds. */
const files = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((name) => /\.(ts|mjs)$/.test(name)).map((name) => join(folder, name));
const imports = (file: string): string[] =>
  [...readFileSync(file, "utf8").matchAll(/(?:from|import\(?)\s*"([^"]+)"/g)].map(([, name]) => name as string);

describe("the server and the library", () => {
  it("meet only at masen's public package", () => {
    const outside = files("src").flatMap(imports).filter((name) => name.startsWith("..") || name.startsWith("masen-map/"));
    expect(outside).toEqual([]);
  });

  it.runIf(existsSync("../src/masen.ts") || existsSync("../src/index.ts"))("and masen does not know the server is there", () => {
    const aware = [...files("../src"), ...files("../tool/src"), ...files("../scripts")].filter((file) => /masen-mcp|modelcontextprotocol|\/mcp\//.test(readFileSync(file, "utf8")));
    expect(aware).toEqual([]);
  });
});
