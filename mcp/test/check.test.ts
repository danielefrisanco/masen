import type { MapOptions } from "masen-map";
import { describe, expect, it } from "vitest";
import { check } from "../src/check.js";
import { resolveCountries } from "../src/countries.js";
import { draw } from "../src/draw.js";
import { OPTIONS } from "../src/options.js";
import { TEXTS } from "../src/texts.js";

const italy = { region: ["IT"], detail: "110m", size: [400, 400] };
const why = (given: unknown): string => {
  try {
    check(given);
    return "";
  } catch (error) {
    return (error as Error).message;
  }
};

/** What JavaScript says when nobody checked. It tells a model nothing. */
const ACCIDENT = /is not a function|cannot (read|destructure|convert)|undefined|iterable|\[object|NaN|invalid size/i;

describe("the check", () => {
  // masen draws every one of these, and the map is wrong or empty.
  it.each([
    ["a number in quotes", { values: { IT: "11.2" } }, /values\.IT: expected number, received string/],
    ["a percentage", { values: { IT: "5%" } }, /values\.IT/],
    ["numbers without countries", { values: [1, 2] }, /values: expected object, received array/],
    ["a misspelt key", { pins: [{ at: [12, 42], lable: "Here" }] }, /pins\[0\]: there is no "lable" here\. It can have at, label/],
    ["a misspelt option", { colour: "red" }, /there is no "colour" here\. It can have region, size/],
    ["a misspelt layer", { layers: { lables: false } }, /layers: there is no "lables" here\. It can have .*labels/],
    ["a size that is a word", { size: "big" }, /size: expected \[width, height\]/],
    ["half a size", { size: [500] }, /size: expected \[width, height\]/],
    ["a canvas that fills the memory", { size: [1e9, 1e9] }, /size\[0\]: too big, expected number to be <=5000/],
    ["more groups than colours", { bins: 7 }, /bins: too big/],
    ["part of a group", { bins: 1.5 }, /bins: expected a whole number/],
    ["a route to nowhere", { routes: [{ stops: [{ at: [12, 42] }] }] }, /routes\[0\]\.stops: too small/],
    ["a colour by another name", { routes: [{ stops: [{ at: [12, 42] }, { at: [9, 45] }], color: "red" }] }, /routes\[0\]: there is no "color" here\. It can have .*colour/],
    ["a detail that has no data", { detail: "10m" }, /detail: expected one of "110m"\|"50m"/],
  ])("refuses %s", (_, options, expected) => {
    expect(why({ ...italy, ...options })).toMatch(expected);
  });

  it.each([
    ["latitude and longitude by name", { pins: [{ lat: 41, lon: 12 }] }, /pins\[0\]\.at: expected \[longitude, latitude\]/],
    ["one country without a list", { highlight: "Italy" }, /highlight: expected array, received string/],
    ["a callout without words", { callouts: [{ at: [12, 42] }] }, /callouts\[0\]\.text: expected string, and it is missing/],
    ["half a box", { region: { bbox: [1, 2] } }, /region\.bbox: expected \[west, south, east, north\]/],
    ["an empty region", { region: [] }, /region: too small/],
    ["a credit of the wrong kind", { credit: 5 }, /credit: expected string or object/],
  ])("says what it wanted for %s", (_, options, expected) => {
    expect(why({ ...italy, ...options })).toMatch(expected);
  });

  it("leaves room for the map inside the padding", () => {
    expect(why({ ...italy, padding: 400 })).toMatch(/padding: too big, this size has room for 175/);
    expect(why({ ...italy, padding: 175 })).toBe("");
  });

  // Each of these took the server ten seconds or more, or made a file of 155 MB.
  it.each([
    { extrude: 1e12 }, { extrude: { values: { IT: 1 }, height: 1e12 } }, { graticule: { step: 0.0001 } },
    { pressure: { centres: [{ at: [12, 42], value: 990 }], interval: 0.0001 } },
  ])("refuses what would never finish: %o", (options) => {
    expect(why({ ...italy, ...options })).toMatch(/too (big|small)/);
  });

  it("names the function that explains it", () => {
    expect(why({ ...italy, pins: 5, bins: 9 })).toMatch(/explain_function has the details: .*pins/);
    expect(why({ ...italy, colour: 1 })).toMatch(/list_functions has what there is/);
  });

  it.each([
    { theme: "/etc/passwd" }, { theme: "../secret.css" }, { theme: ".mp{}" }, { palette: "x.css" }, { typeface: "x.css" },
    { watermark: { image: "/home/someone/photo.png" } }, { watermark: { image: "file:///etc/passwd" } },
    { watermark: { image: "https://example.com/logo.png" } },
  ])("lets nothing read a file or an address: %o", (options) => {
    expect(why({ ...italy, ...options })).toMatch(/expected (one of|a data: URI)/);
  });

  it.each(["url(https://example.com/x)", "red;} body{display:none", "</style><script>", "URL (x)"])("keeps %s out of the stylesheet", (value) => {
    expect(why({ ...italy, tokens: { "--land": value } })).toMatch(/tokens\.--land: expected a plain value/);
  });

  it("takes the plain values a token has", () => {
    for (const value of ["#FF8800", "rgb(1, 2, 3)", "hsl(20 50% 50%)", "0.5", "none", 'Georgia, "Times New Roman", serif']) {
      expect(why({ ...italy, tokens: { "--land": value } }), value).toBe("");
    }
  });
});

describe("anything at all", () => {
  const WRONG: readonly unknown[] = [null, true, false, 0, -1, 5, 1e12, "", "x", [], [null], [5], ["x"], [{}], {}, { x: 1 }, { x: "y" }];

  /** Refused in words, or drawn. Never an accident, and never a map nobody can see. */
  const outcome = async (given: unknown): Promise<string> => {
    try {
      const { options, questions } = await resolveCountries(check(given));
      if (questions.length > 0) return "asked";
      const { svg } = await draw(options);
      return /NaN|undefined|Infinity/.test(svg) ? "drawn with a number missing" : "drawn";
    } catch (error) {
      const { message } = error as Error;
      return ACCIDENT.test(message) ? `accident: ${message}` : "refused";
    }
  };

  it.each(Object.keys(OPTIONS))("in %s is refused in words, or drawn", async (option) => {
    for (const value of WRONG) {
      const given = { ...italy, [option]: value };
      expect(["asked", "drawn", "refused"], `${option}: ${JSON.stringify(value)}`).toContain(await outcome(given));
    }
  }, 30_000);

  /** Every copy of an example with one thing in it changed. */
  function* changed(value: unknown): Generator<unknown> {
    yield null;
    yield "x";
    yield -1;
    if (Array.isArray(value)) {
      yield [];
      for (const [i, item] of value.entries()) for (const other of changed(item)) yield value.with(i, other);
    } else if (typeof value === "object" && value !== null) {
      for (const [key, item] of Object.entries(value)) {
        const { [key]: _, ...rest } = value as Record<string, unknown>;
        yield rest;
        yield { ...rest, [`${key}x`]: item };
        for (const other of changed(item)) yield { ...rest, [key]: other };
      }
    }
  }

  it.each(TEXTS.map(({ name, example }) => [name, example] as const))("in the example for %s is refused in words, or drawn", async (_, example) => {
    const small: Record<string, unknown> = { ...example, size: [200, 200], detail: "110m" };
    for (const key of Object.keys(example)) {
      if (key === "size" || key === "detail") continue;
      for (const value of changed(example[key])) {
        expect(["asked", "drawn", "refused"], `${key}: ${JSON.stringify(value)}`).toContain(await outcome({ ...small, [key]: value }));
      }
    }
  }, 60_000);

  it("is never changed by the check when it is right", () => {
    for (const { name, example } of TEXTS) expect(check(example) as unknown as MapOptions, name).toEqual(example);
  });
});
