/** The other side of `apart.ts`: one map, and then it is over. */
import type { Answer, Job } from "./apart.js";
import { draw } from "./draw.js";

process.once("message", async ({ options, widths }: Job) => {
  let answer: Answer;
  try {
    answer = { drawn: await draw(options, widths) };
  } catch (error) {
    answer = { reason: error instanceof Error ? error.message : String(error) };
  }
  process.send?.(answer);
});
