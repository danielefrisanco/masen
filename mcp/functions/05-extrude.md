# extrude: raise countries by a number

Raise countries off the map by a number, so a bigger number stands taller.

| Option | What it does |
|---|---|
| `extrude` | `{ "values": { "ES": 11.2 }, "height": 120 }`. The largest number gets the full `height`, which is `120` if left out, and the others follow in proportion. A single number, such as `20`, raises every country the same. |

Good to know:

- Unlike the colours of **values**, the heights are in proportion: twice the number is twice as tall.
- The same numbers also colour the countries, unless you give `values` of their own.
- Tall countries hide what is behind them. Try a smaller `height` if names or small countries disappear.

Example:

```json
{
  "region": "west-europe",
  "placeRank": 0,
  "extrude": { "values": { "ES": 48, "FR": 68, "IT": 59, "DE": 84, "GB": 68 }, "height": 80 }
}
```

(Population in millions, rounded.)
