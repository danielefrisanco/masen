import { describe, expect, it } from "vitest";
import { ICON_NAMES, TOKENS } from "masen-map";
import { check } from "../src/check.js";
import { resolveCountries } from "../src/countries.js";
import { draw } from "../src/draw.js";
import { OPTIONS } from "../src/options.js";
import { TEXTS } from "../src/texts.js";

const body = (name: string): string => TEXTS.find((text) => text.name === name)?.body ?? "";

describe("the texts", () => {
  it("has one for every function an option points to, and no others", () => {
    expect([...new Set(Object.values(OPTIONS))].sort()).toEqual(TEXTS.map(({ name }) => name).sort());
  });

  // The type says every option is in the list. This says the text mentions it.
  it.each(Object.entries(OPTIONS))("explains %s under %s", (option, name) => {
    expect(body(name)).toContain(`\`${option}\``);
  });

  it("takes the icons from masen, and leaves no list unfilled", () => {
    expect(body("pins")).toContain(ICON_NAMES.join(", "));
    for (const text of TEXTS) expect(text.body).not.toMatch(/\{\{|\}\}/);
  });

  it("does not offer a token that masen only keeps for later", () => {
    const listed = (name: string): boolean => new RegExp(`${name}(?![\\w-])`).test(body("style"));
    expect(TOKENS.filter(({ status }) => status !== "live").length).toBeGreaterThan(0);
    for (const { name, status } of TOKENS) expect(listed(name), name).toBe(status === "live");
  });

  it("keeps each line in the list to one short paragraph", () => {
    for (const { name, summary } of TEXTS) expect(summary.length, name).toBeLessThan(160);
  });

  // An example is copied, so one that draws a warning teaches the mistake.
  it.each(TEXTS.map((text) => [text.name, text] as const))("has an example for %s that draws as it should", async (_, { example }) => {
    const { options } = await resolveCountries(check(example));
    const { notes } = await draw(options);
    expect(notes.filter((note) => !/^(Too small to see|Shown without a name|No number was given)/.test(note))).toEqual([]);
  }, 20_000);
});
