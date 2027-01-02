# highlight: make countries stand out

Make some countries stand out, hatch some, or give each one a colour its neighbours do not have.

| Option | What it does |
|---|---|
| `highlight` | Countries to colour with the theme's accent, as codes or names: `["FR"]`. |
| `stripe` | Countries to cover with diagonal lines, for "no data", "excluded" or "claimed". They keep the colour they had underneath. |
| `fill` | `"political"` gives every country a colour none of its neighbours has, like a school atlas. |

Good to know:

- The countries have to be in the `region`. One that is not is left out.
- With **values**, the number decides the colour, and `fill` only colours the countries without one.

Example, France highlighted and Switzerland without data:

```json
{ "region": "west-europe", "highlight": ["FR"], "stripe": ["CH"] }
```
