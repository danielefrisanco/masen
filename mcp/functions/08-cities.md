# cities: how many are drawn and named

How many cities are drawn, and how many are named.

| Option | What it does |
|---|---|
| `placeRank` | Which cities get a dot. `0` none, `1` capitals and the largest, `2` (the default) also those over a million people, `3` the rest. |
| `labelRank` | Which of those get their name too, on the same scale. `1` if left out. |

Good to know:

- Only a city that has a dot can have a name.
- Name fewer than you draw. Dots can sit close together, names cannot.
- To choose the cities yourself, set `placeRank` to `0` and use **pins**.

Example, every city masen has in Italy, with the names of the larger ones:

```json
{ "region": ["IT"], "placeRank": 3, "labelRank": 2 }
```
