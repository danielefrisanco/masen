import type { MapOptions } from "masen-map";

/**
 * Every option masen has, and the explanation that covers it.
 *
 * The type is the point: when masen gains an option, this stops compiling until
 * somebody says where it is explained.
 */
export const OPTIONS: Readonly<Record<keyof MapOptions, string>> = {
  region: "region", size: "region", padding: "region", detail: "region",
  projection: "projection", center: "projection", surround: "projection",
  theme: "style", palette: "style", typeface: "style", tokens: "style",
  values: "values", bins: "values",
  extrude: "extrude",
  highlight: "highlight", stripe: "highlight", fill: "highlight",
  names: "names", title: "names",
  placeRank: "cities", labelRank: "cities",
  pins: "pins", weatherIcons: "pins",
  callouts: "callouts",
  arrows: "arrows",
  routes: "routes",
  pressure: "weather", fronts: "weather",
  neighbours: "ground", sea: "ground", seaNames: "ground", water: "ground",
  terrain: "ground", graticule: "ground", disputed: "ground", layers: "ground",
  credit: "extras", scaleBar: "extras", compass: "extras", watermark: "extras",
};
