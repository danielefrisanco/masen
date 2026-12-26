/**
 * What the weather icons are coloured with, in every preset but one.
 *
 * Shared rather than chosen per theme, because these are conventions before
 * they are taste: a sun is yellow and rain is blue on every forecast anyone has
 * seen. `test/contrast.test.ts` measures each against the land and the sea of
 * every preset in both schemes, which is what lets one set serve them all and
 * no dark block restate it. `contrast` is the exception and sets its own, being
 * black and white.
 *
 * `--weather-*` are the parts of an icon standing on the map; `--badge-*` are
 * the discs and the ink on each.
 */
export const WEATHER_COLOURS = `
  --weather-white: #FFFFFF;
  --weather-sun: #F2A31B;
  --weather-cloud: #FFFFFF;
  --weather-edge: #7C8A94;
  --weather-storm: #8E9AA3;
  --weather-storm-edge: #5F6B74;
  --weather-rain: #2F7FC1;
  --weather-wind: #4F6470;
  --badge-sun: #F2B02E;
  --badge-sun-ink: #3A2A05;
  --badge-partly-cloudy: #F6D586;
  --badge-partly-cloudy-ink: #3A2F12;
  --badge-cloud: #8996A0;
  --badge-cloud-ink: #FFFFFF;
  --badge-rain: #2F74B5;
  --badge-rain-ink: #FFFFFF;
  --badge-snow: #DCEBF5;
  --badge-snow-ink: #27506E;
  --badge-storm: #4B4470;
  --badge-storm-ink: #FFD85C;
  --badge-wind: #3E8E8A;
  --badge-wind-ink: #FFFFFF;
  --badge-fog: #B9C0C4;
  --badge-fog-ink: #2F3A40;
  --badge-frost: #8CC6E8;
  --badge-frost-ink: #143C56;`;

/**
 * The fronts, which are a convention too: blue for cold, red for warm, purple
 * where one has caught the other. Two sets rather than one, because a front is
 * a thin line and a blue deep enough for a pale map is lost on a dark one.
 * `patina` is dark sea and pale land at once and sets its own; `contrast` has
 * no colours to give, and there the marks say which front it is.
 */
export const FRONTS_ON_LIGHT = `
  --front-cold: #1F57B8;
  --front-warm: #C62F2B;
  --front-occluded: #7A3A9E;`;

export const FRONTS_ON_DARK = `
  --front-cold: #5B9DF0;
  --front-warm: #F0665A;
  --front-occluded: #C48AE6;`;
