# ground: what lies under the subject

Sea, rivers, lakes, mountains, deserts, glaciers, sea names, grid lines, neighbouring countries and disputed borders.

| Option | What it does |
|---|---|
| `neighbours` | `true` draws the countries around the region in a quiet colour, without names. |
| `sea` | `true` draws the sea as a shape. Without it, land you did not ask for looks like water. |
| `seaNames` | `true` names the seas. `1` only the oceans and great seas, `2` the same as `true`, `3` also straits. |
| `water` | `false` removes lakes and rivers. `["lake"]` or `["river"]` keeps one of them. Both are drawn if left out. |
| `terrain` | `true` colours deserts, mountains and glaciers, or a list such as `["mountain"]`. |
| `graticule` | `true` draws lines of latitude and longitude. `{ "step": 10, "labels": true }` sets the spacing in degrees and writes the numbers at the edge. |
| `disputed` | Disputed areas are hatched. `false` takes the hatching off. |
| `layers` | Turns a whole layer off: `{ "borders": false }`. Names: {{layers}}. |

Good to know:

- For a region with land around it, use `neighbours` and `sea` together.
- Without the hatching, a disputed area looks settled: Crimea is drawn as part of Russia.
- There are no forests and no roads. masen has no data for them.
- A sea gets its name only when the middle of it is on the map.

Example, the Alps:

```json
{ "region": ["CH", "AT"], "neighbours": true, "sea": true, "terrain": ["mountain"], "water": ["lake"] }
```
