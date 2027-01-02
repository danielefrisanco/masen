# values: colour countries by a number

Colour countries by a number, such as unemployment or population.

| Option | What it does |
|---|---|
| `values` | A number for each country, by code or name: `{ "ES": 11.2, "United Kingdom": 4.1 }`. |
| `bins` | How many groups the numbers are sorted into. `5` if left out. |

The countries are put in order and split into groups of about the same number of countries, each with its own colour. So the colours show who is higher and lower, not by how much.

Good to know:

- 5 groups at most, because the themes have five colours.
- Give plain numbers: `11.2`, not `"11.2%"`.
- A country without a number keeps the plain land colour, which can look like the lowest group. Hatch it with `stripe`, in **highlight**, to show that the number is missing.
- The groups do not stop at zero, so a small gain can get the colour of a loss. To keep them apart, put the countries that went down in `highlight`, and only the ones that went up in `values`.
- The map has no key. `draw_map` answers with the numbers each colour covers: write them in the text around the map, or in a source line, in **extras**.
- Big countries catch the eye. Use a projection with true sizes: `equal-earth` or `albers`.
- Totals mostly show which countries are big. A rate, such as a percentage or a number per person, usually says more.

Example:

```json
{
  "region": "west-europe",
  "projection": "albers",
  "values": { "ES": 11.2, "FR": 7.4, "IT": 6.5, "DE": 3.4, "GB": 4.1, "PT": 6.6 },
  "bins": 3
}
```

(Made-up numbers, for the example only.)
