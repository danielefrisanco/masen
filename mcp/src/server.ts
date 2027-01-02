import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { drawApart } from "./apart.js";
import { check } from "./check.js";
import { resolveCountries } from "./countries.js";
import type { Save } from "./save.js";
import { TEXTS } from "./texts.js";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };

/** Wide enough to read in a chat. */
const CHAT_WIDTH = 1000;
/** The saved picture is twice the canvas, until its longer side reaches this. */
const LONGEST = 4000;

const text = (words: string) => ({ type: "text" as const, text: words });
const picture = (png: Buffer) => ({ type: "image" as const, data: png.toString("base64"), mimeType: "image/png" });
const NAMES = TEXTS.map(({ name }) => name) as [string, ...string[]];

/** The three tools. How a map is saved is the caller's, and so is the transport. */
export function createServer(save: Save): McpServer {
  const server = new McpServer(
    { name: "masen", version },
    {
      instructions:
        "masen draws maps: countries, numbers by country, pins, routes, weather. " +
        "Call list_functions to see what it can do, explain_function for the details of one, and draw_map to draw.",
    },
  );

  server.registerTool(
    "list_functions",
    {
      title: "What masen can draw",
      description: "One line for each thing masen can put on a map. Start here, then call explain_function for the ones you need.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => ({
      content: [text(TEXTS.map(({ name, summary }) => `- ${name}: ${summary}`).join("\n"))],
    }),
  );

  server.registerTool(
    "explain_function",
    {
      title: "How to use one function",
      description: "The options of one function from list_functions, the values they take, and an example for draw_map.",
      inputSchema: z.object({
        name: z.enum(NAMES).describe("The function, as list_functions names it."),
        picture: z.boolean().default(false).describe("Also return the map the example draws. Only when a person wants to see it."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name, picture: wanted }) => {
      const found = TEXTS.find((entry) => entry.name === name);
      if (found === undefined) return { isError: true, content: [text(`There is no function called "${name}".`)] };
      const content = [text(found.body)];
      if (!wanted) return { content };
      const { options } = await resolveCountries(check(found.example));
      return { content: [...content, ...(await drawApart(options, [CHAT_WIDTH])).pngs.map(picture)] };
    },
  );

  server.registerTool(
    "draw_map",
    {
      title: "Draw a map",
      description:
        "Draw a map and save it as SVG and PNG. Call explain_function first for any option you have not used yet. " +
        "Countries can be codes or names. If a name is unclear, nothing is drawn and the answer is a question: ask the person, do not choose for them. " +
        "Use only numbers the person gave you or a source you can name. Pass on what the answer says about the map.",
      inputSchema: z.object({
        options: z.record(z.string(), z.unknown()).describe('What to draw, such as { "region": "europe", "highlight": ["FR"] }. region is required.'),
        file_name: z.string().optional().describe("A name for the files, without a folder or an ending."),
        picture: z.boolean().default(true).describe("Also return the map as a picture, to look at and show. false returns only where it was saved."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ options: given, file_name: fileName, picture: wanted }) => {
      try {
        const { options, questions } = await resolveCountries(check(given));
        if (questions.length > 0) {
          return { content: [text(`Nothing was drawn yet. Ask the person:\n${questions.map((q) => `- ${q}`).join("\n")}`)] };
        }
        const [width, height] = options.size ?? [1000, 1000];
        const scale = Math.min(2, LONGEST / Math.max(width, height));
        const { svg, notes, pngs } = await drawApart(options, [Math.round(width * scale), ...(wanted ? [CHAT_WIDTH] : [])]);
        const [large, ...chat] = pngs as [Buffer, ...Buffer[]];
        const region = typeof options.region === "string" ? options.region : "map";
        const saved = await save(fileName ?? region, { svg, png: large });
        const words = [`Saved:\n${saved.map((place) => `- ${place}`).join("\n")}`];
        if (notes.length > 0) words.push(`About this map:\n${notes.map((note) => `- ${note}`).join("\n")}`);
        return { content: [text(words.join("\n\n")), ...chat.map(picture)] };
      } catch (error) {
        const reason = error instanceof Error ? error.message.replace(/^masen: /, "") : String(error);
        return { isError: true, content: [text(`The map was not drawn: ${reason}`)] };
      }
    },
  );

  return server;
}
