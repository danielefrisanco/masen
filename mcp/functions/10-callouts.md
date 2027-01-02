# callouts: a short text tied to a place

A short text in a box, tied to a place by a line.

The option is `callouts`, a list, and each callout has:

| Option | What it does |
|---|---|
| `at` | Required. The place the line points at, as `[longitude, latitude]`. |
| `text` | Required. The words. They wrap by themselves. |
| `offset` | Where the box goes from the place, as `[right, down]`. `[40, -40]`, up and to the right, if left out. Negative numbers go left and up. |
| `width` | The widest the text may be before it wraps. `180` if left out. |
| `id`, `kind` | Your own name and type for it, to find or style it in the SVG. Rarely needed. |

Good to know:

- Keep it to a sentence. For a name only, use **pins**.
- The line ends at the place without a dot. Add a pin at the same spot if you want one.
- Look at the result: a box can cover names, and `offset` moves it.

Example:

```json
{
  "region": ["IT"],
  "callouts": [{ "at": [12.34, 45.44], "text": "Venice: the flood barrier was first raised in 2020", "offset": [30, 60], "width": 160 }]
}
```
