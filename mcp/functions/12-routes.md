# routes: a line through several places

A line through several places in order, with a mark at each.

The option is `routes`, a list, and each route has:

| Option | What it does |
|---|---|
| `stops` | Required. The places in order. Each has `at`, as `[longitude, latitude]`, and may have a `label`, an `offset` to move the label, and `"kind": "minor"` for a smaller mark. |
| `colour` | The colour of this route, such as `"#1F57B8"`. Give each route its own when there are several. |
| `marks` | `false` leaves only the line. |
| `label` | The name of the route, for screen readers and the tooltip. It is **not printed** on the map. |
| `id`, `kind` | Your own name and type for it, to find or style it in the SVG. Rarely needed. |

Good to know:

- The line goes from stop to stop. It does not follow roads, rails or rivers. Add more stops to bend it.
- masen already names the big cities, so a labelled stop on one prints the name twice. Set `placeRank` to `0` to avoid it.

Example:

```json
{
  "region": ["IT"],
  "placeRank": 0,
  "routes": [{
    "label": "Milan to Naples by train",
    "stops": [
      { "at": [9.19, 45.46], "label": "Milan" },
      { "at": [11.34, 44.49], "label": "Bologna", "kind": "minor" },
      { "at": [12.5, 41.9], "label": "Rome" },
      { "at": [14.27, 40.85], "label": "Naples" }
    ]
  }]
}
```
