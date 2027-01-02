# pins: mark places on the map

Mark places with a dot or an icon, and a name.

A pin is a mark at a place, with a name beside it if you give one. The option is `pins`, a list, and each pin has:

| Option | What it does |
|---|---|
| `at` | Required. Where the pin goes, as `[longitude, latitude]`. Longitude comes first: Milan is `[9.19, 45.46]`. |
| `label` | The name beside the mark. Without it there is only the mark. |
| `kind` | An icon instead of the plain dot, from the list below. A name that is not in the list gives a plain dot. |
| `offset` | Moves the name, never the mark. `[-14, 0]` puts the name on the left. |
| `id` | Your own name for the pin, to find it again in the SVG. Rarely needed. |

Good to know:

- masen already draws and names the big cities. If you pin one of them, its name is printed twice. Set `placeRank` to `0` to turn masen's own cities off.
- If longitude and latitude are swapped, the pin usually lands outside the map and is not seen.
- The weather icons have seven styles. Choose one with `weatherIcons`: solid, white, soft, outline, bold, colour (the default) or badge.

Example, Italy with Rome and Milan marked:

```json
{
  "region": ["IT"],
  "placeRank": 0,
  "pins": [
    { "at": [12.5, 41.9], "label": "Rome" },
    { "at": [9.19, 45.46], "label": "Milan", "kind": "airport" }
  ]
}
```

Icons: {{icons}}
