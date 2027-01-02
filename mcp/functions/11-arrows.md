# arrows: from one place to another

A curved arrow from one place to another.

The option is `arrows`, a list, and each arrow has:

| Option | What it does |
|---|---|
| `from` | Required. Where it starts, as `[longitude, latitude]`. |
| `to` | Required. Where it ends, with the arrowhead. |
| `bow` | How much it curves. `0.18` if left out, `0` is straight, and a negative number curves to the other side. |
| `id`, `kind` | Your own name and type for it, to find or style it in the SVG. Rarely needed. |

Good to know:

- An arrow has no text. Add a **pin** or a **callout** at one end to say what it is.
- For two arrows between the same places, one each way, the curve keeps them apart.
- It shows a connection, not the way travelled. For that, use **routes**.

Example:

```json
{
  "region": "europe",
  "arrows": [
    { "from": [12.5, 41.9], "to": [2.35, 48.86] },
    { "from": [12.5, 41.9], "to": [-3.7, 40.42], "bow": -0.18 }
  ]
}
```
