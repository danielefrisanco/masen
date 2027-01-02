import { Resvg } from "@resvg/resvg-js";
import { flat } from "../src/draw.js";

export interface Look {
  /** The colour of one pixel, as `#RRGGBB`. */
  at(x: number, y: number): string;
  readonly colours: number;
}

/** What an SVG looks like, without its words: finding fonts is most of the time. */
export function lookAt(svg: string, width: number): Look {
  const picture = new Resvg(flat(svg), { background: "#ffffff", font: { loadSystemFonts: false }, fitTo: { mode: "width", value: width } }).render();
  const { pixels } = picture;
  const at = (x: number, y: number): string => {
    const from = (Math.round(y) * picture.width + Math.round(x)) * 4;
    return `#${pixels.subarray(from, from + 3).toString("hex").toUpperCase()}`;
  };
  return { at, colours: new Set(new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length / 4)).size };
}

/** What is really in a PNG, which its size does not say. */
export const lookIn = (png: Buffer): Look => {
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  return lookAt(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image width="${width}" height="${height}" href="data:image/png;base64,${png.toString("base64")}"/></svg>`,
    width,
  );
};
