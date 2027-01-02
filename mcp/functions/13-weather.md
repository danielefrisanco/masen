# weather: pressure, wind and fronts

Highs, lows, pressure lines, wind arrows and fronts. For sun and rain icons, use **pins**.

`pressure` draws the lines from the highs and lows you place:

| Option | What it does |
|---|---|
| `centres` | Required. The highs and lows. Each has `at`, as `[longitude, latitude]`, and `value`, the pressure in hectopascals. |
| `interval` | Hectopascals between two lines. `4` if left out, as on printed charts. |
| `labels` | `false` takes the numbers off the lines. |
| `shading` | `true` colours the ground, deeper toward each low and high. |
| `wind` | `true` adds wind arrows, longer where the wind is stronger. |

A centre can also have `radius`, its reach in kilometres (`1200`), `stretch` and `angle` to make it long instead of round, and `"mark": false` to shape the lines without a letter.

`fronts` is a list, and needs no pressure:

| Option | What it does |
|---|---|
| `kind` | Required. {{fronts}}. |
| `through` | Required. Two or more places the front passes through. Three or four are usually enough. |
| `flip` | `true` puts the triangles and half-circles on the other side. |

Good to know:

- **This is a drawing, not a forecast.** masen has no weather data: the lines and the wind come only from the centres you give.
- Below 1013 is marked L, and 1013 or more H, whatever you meant it to be.
- Near another centre the pressures add up, so the number printed can differ a little from the one you gave.
- Write a front from the low outward and the marks face the way it moves, north of the equator. South of it, use `flip`.

Example:

```json
{
  "region": "europe",
  "pressure": { "centres": [{ "at": [-8, 57], "value": 982 }, { "at": [22, 47], "value": 1032 }], "shading": true, "wind": true },
  "fronts": [{ "kind": "cold", "through": [[-7, 55], [-6, 50], [-10, 45]] }]
}
```
