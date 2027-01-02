# region: which part of the world to draw

Which part of the world to draw: a ready-made region, a list of countries, or a box. Also the size of the map.

| Option | What it does |
|---|---|
| `region` | Required. One of the three forms below. |
| `size` | The canvas, as `[width, height]`. `[1000, 1000]` if left out, and each side from 50 to 5000. |
| `padding` | Empty space kept around the region. `24` if left out. |
| `detail` | `"50m"` (the default) is the fine coastline, for anything up to a continent. `"110m"` is simpler and smaller, for the world, and leaves out very small countries. |

`region` can be:

- **A ready-made region**: `"europe"`. The names are below.
- **A list of countries**, as codes or names: `["IT", "FR", "CH"]` or `["Italy", "France"]`.
- **A box**, as west, south, east, north: `{ "bbox": [93, 3, 118, 24] }`. Every country it touches is drawn. Across the 180° line, west is greater than east: `[150, -30, -140, 25]` is the Pacific.

Good to know:

- Only the countries in the region are drawn. For the land around them, see `neighbours` in **ground**.
- The size changes what is seen: a tall canvas shows more above and below the same region.

Example, Italy and its neighbours to the north:

```json
{ "region": ["IT", "FR", "CH", "AT", "SI"], "size": [900, 800] }
```

Ready-made regions: {{regions}}
