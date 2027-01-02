# names: change what things are called

Change what countries and cities are called, for example in another language, and describe the map for screen readers.

| Option | What it does |
|---|---|
| `names` | New names: `{ "DE": "Deutschland", "Rome": "Roma" }`. Countries by code or name, cities by the name the map shows. |
| `title` | What the map is about, for screen readers and the tooltip. It is **not printed** on the map. |

Good to know:

- masen has English names only. For another language, give every name you want changed.
- A country is named when its name fits inside it, so a shorter name can appear where a long one did not.
- Cities are found by masen's own spelling, and Copenhagen is `"Kobenhavn"`. A city it does not find keeps its name.

Example, in Italian:

```json
{
  "region": ["IT", "FR", "CH"],
  "names": { "IT": "Italia", "FR": "Francia", "CH": "Svizzera", "Rome": "Roma", "Paris": "Parigi" },
  "title": "L'Italia e due paesi vicini"
}
```
