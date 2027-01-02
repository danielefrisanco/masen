/**
 * Draw in a process of its own.
 *
 * The converter can stop the program it runs in, and some maps take minutes.
 * Here that ends one map, with a reason, and the server goes on.
 */
import { fork } from "node:child_process";
import type { MapOptions } from "masen-map";
import type { Drawn } from "./draw.js";

export interface Job {
  readonly options: MapOptions;
  readonly widths: readonly number[];
}
/** What comes back: the map, or why there is none. */
export type Answer = { readonly drawn: Drawn } | { readonly reason: string };

const WORKER = new URL("./worker.js", import.meta.url);
const SECONDS = 30;

export function drawApart(
  options: MapOptions,
  widths: readonly number[],
  { worker = WORKER, seconds = SECONDS }: { readonly worker?: URL; readonly seconds?: number } = {},
): Promise<Drawn> {
  return new Promise((resolve, reject) => {
    // Nothing it prints may reach our output, which is the conversation itself.
    // The flags this was started with are its own, and node would pass them on.
    const child = fork(worker, { stdio: ["ignore", "ignore", "ignore", "ipc"], serialization: "advanced", execArgv: [] });
    const end = (finish: () => void): void => {
      clearTimeout(timer);
      child.removeAllListeners();
      child.on("error", () => {});
      child.kill("SIGKILL");
      finish();
    };
    const fail = (reason: string): void => end(() => reject(new Error(reason)));
    const timer = setTimeout(
      () => fail(`it took longer than ${seconds} seconds. Ask for less: fewer marks, a simpler detail, or a smaller region.`),
      seconds * 1000,
    );
    child.on("message", (answer: Answer) => ("drawn" in answer ? end(() => resolve(answer.drawn)) : fail(answer.reason)));
    child.on("error", (error) => fail(error.message));
    child.on("exit", () => fail("the drawing stopped halfway. This is a fault in the server and not in what was asked. Try a different region or size."));
    child.send({ options, widths } satisfies Job);
  });
}
