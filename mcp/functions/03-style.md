# style: theme, colours and lettering

The theme, the colours and the lettering.

| Option | What it does |
|---|---|
| `theme` | The whole look. Names below. `draw_map` uses `"minimal"` if left out. |
| `palette` | Other colours on the same theme. |
| `typeface` | Other lettering on the same theme. |
| `tokens` | Single colours or sizes of your own, which win over the three above: `{ "--land": "#eee" }`. |

Themes:

- **minimal**: flat and light, no blue sea. The background is transparent, for a page with a light background of its own.
- **atlas**: a printed atlas, paper land on a cold sea.
- **noir**: dark, with one warm accent.
- **blueprint**: white lines on blue.
- **contrast**: black and white with heavy lines, the easiest to read.

Palettes: **sand** (warm paper), **slate** (cool grey), **moss** (greens), **patina** (brick and ochre on a teal sea), **dusk** (night blues).

Typefaces: {{typefaces}}. **condensed** is narrow, so more names fit on a crowded map.

Good to know:

- The tokens used most are `--bg` (background), `--land`, `--sea`, `--border`, `--ink` (names), `--accent` (highlighted countries) and `--bin-1` to `--bin-5` (the colours for numbers).
- A token that does not exist is ignored.

Example:

```json
{ "region": "europe", "theme": "atlas", "palette": "patina", "typeface": "serif", "tokens": { "--accent": "#b3261e" } }
```

All tokens: {{tokens}}
