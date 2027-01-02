# extras: what is written on the paper

A source line, a scale bar, a north arrow and a watermark.

| Option | What it does |
|---|---|
| `credit` | A line of text, for the source or the date: `"Source: Istat"`. |
| `scaleBar` | `true` adds a scale bar. `{ "units": "mi" }` for miles. |
| `compass` | `true` adds a north arrow. |
| `watermark` | Large pale text over the map: `"DRAFT"`. Or `{ "image": … }` for a logo, as a `data:` URI, with `width` and `height` to size it. |

To choose the corner, give `anchor`: `{ "text": "Source: Istat", "anchor": "bottom-left" }`. Places: {{anchors}}.

Good to know:

- **The scale bar and the north arrow can be left out even when you ask.** masen draws them only where they are true: one scale for the whole map, and north straight up everywhere. On a world map neither is drawn.
- For Europe, `conic-conformal` gets a scale bar and `mercator` gets a north arrow. Neither gets both.

Example:

```json
{
  "region": "europe",
  "projection": "conic-conformal",
  "credit": "Source: Eurostat",
  "scaleBar": { "anchor": "bottom-left" }
}
```
