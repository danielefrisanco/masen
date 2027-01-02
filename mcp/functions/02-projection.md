# projection: how the round Earth is laid flat

How the round Earth is laid flat, or shown as a globe.

| Option | What it does |
|---|---|
| `projection` | One of the five below. `"equal-earth"` if left out. |
| `center` | The longitude the projection is built around: `180` puts the Pacific in the middle of a world map. On a globe also `[longitude, latitude]`: `[0, 90]` looks down on the North Pole. |
| `surround` | On a globe or a whole world map, how the outside is told from the world: `"lighter"` (the default), `"darker"`, or `"outline"` for a line around it. |

Which one to choose:

- **equal-earth**: sizes are true. The safe choice for the world, and for colouring by numbers.
- **albers**: sizes are true. For one country or a continent coloured by numbers.
- **conic-conformal**: shapes are true. For a country or continent wider than it is tall, such as Europe or the United States.
- **mercator**: shapes are true and sizes are not: Greenland looks as big as Africa and is fourteen times smaller. For small areas.
- **orthographic**: the globe from space, half the world at a time.

Good to know:

- Only orthographic takes a latitude in `center`. The others refuse it.
- On a globe, marks on the far side are not drawn.

Example, a globe seen from above Europe:

```json
{ "region": "world", "detail": "110m", "projection": "orthographic", "center": [10, 45] }
```
