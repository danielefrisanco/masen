import type { GeoPath, GeoProjection } from "d3-geo";
import { el, type SvgNode } from "./svg.js";
import type { Size, Surround } from "./types.js";

/** The ways to tell the world from what is outside it, the default first. */
export const SURROUNDS: readonly Surround[] = Object.freeze(["lighter", "darker", "outline"]);

const SPHERE = { type: "Sphere" } as never;

/** How far past the canvas the outline runs, so its cut ends are never seen. */
const OVERRUN = 20;

/** Check the caller's choice, or give the default. */
export function resolveSurround(value: Surround | undefined): Surround {
  if (value === undefined) return "lighter";
  if (!SURROUNDS.includes(value)) {
    throw new Error(`masen: surround "${String(value)}" is not one of ${SURROUNDS.join(", ")}`);
  }
  return value;
}

/**
 * What lies outside the world, on a frame wide enough to show some of it.
 *
 * Most themes give the canvas and the sea one colour. That is right for a map
 * of a coast and it loses the edge of a globe, which came out as countries
 * floating on a rectangle of sea.
 *
 * The ground is a shape of its own, the canvas with the world cut out of it,
 * rather than a new colour for `.mp-bg`: the background still shows inside the
 * world wherever land was left undrawn, and that must not change with this.
 *
 * Returns nothing when the world covers the canvas, which is nearly every map.
 */
export function surroundLayer(
  surround: Surround,
  projection: GeoProjection,
  path: GeoPath,
  [width, height]: Size,
): { ground: SvgNode[]; outline: SvgNode[] } {
  const none = { ground: [], outline: [] };
  // Set on the shared projection and put back, as the ocean does.
  const clipped = <T>(over: number, read: () => T): T => {
    projection.clipExtent([
      [-over, -over],
      [width + over, height + over],
    ]);
    try {
      return read();
    } finally {
      projection.clipExtent(null);
    }
  };

  // A unit of area is less than anybody can see, and more than rounding makes.
  if (clipped(0, () => path.area(SPHERE)) > width * height - 1) return none;

  if (surround === "outline") {
    const d = clipped(OVERRUN, () => path(SPHERE));
    return d ? { ...none, outline: [el("path", { class: "mp-outline", fill: "none", d })] } : none;
  }
  const world = clipped(0, () => path(SPHERE)) ?? "";
  return {
    ...none,
    ground: [
      el("path", {
        class: "mp-surround",
        "data-kind": surround,
        fill: "none",
        "fill-rule": "evenodd",
        d: `M0,0H${width}V${height}H0Z${world}`,
      }),
    ],
  };
}
