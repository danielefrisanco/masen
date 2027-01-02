# masen MCP server

Lets Claude draw maps with [masen](https://danielefrisanco.github.io/masen/).

| Tool | |
|---|---|
| `list_functions` | One line for each thing masen can put on a map |
| `explain_function` | The options of one of them, with an example. `picture: true` also draws the example |
| `draw_map` | Draws a map, saves it as SVG and PNG, and returns where, with the picture |

`draw_map` takes country names as well as codes. When a name is unclear, such as
"Congo", it draws nothing and asks. When an option is wrong, it says what to
change. After drawing it says what somebody might miss: a pin outside the map, a
country without a number, a scale bar left out.

What changed is in the [changelog](CHANGELOG.md).

## Use it on your computer

Not on npm yet. From a copy of the repository, with Node 20 or later:

```sh
npm ci && npm run build:data && npm run build
cd mcp && npm ci && npm run build
claude mcp add masen -- node "$PWD/dist/stdio.js"
```

Then start Claude Code in that folder and ask for a map: "Use masen to draw western
Europe with Italy highlighted."

Maps go to `masen-maps` in your home folder. Set `MASEN_MAPS` to change that.
Nothing is sent anywhere, and no file of yours is read.

## How it is put together

- **It uses masen from outside**, as the package `masen-map`, and masen does not
  know it exists. To move it to a repository of its own, copy this folder and
  change the `masen-map` line in `package.json` from `file:..` to a version.
- **`functions/`** is what Claude is told, one file per function. The first
  paragraph is its line in the list. Lists such as the icons are filled in from
  masen.
- **`src/options.ts`** says which text explains which option, and `src/check.ts`
  what each one may be. When masen gains an option, they stop compiling until the
  option is there.
- **`src/draw.ts`** draws, in a process that `src/apart.ts` starts for each map.
- **`src/server.ts`** does not know where it runs. `src/stdio.ts` is the version
  for one computer. One for the internet would be another file like it, with its
  own way to save.

The PNG uses the fonts of the computer it runs on. A bare server has none, and
then the names are missing from the picture.

## Tests

`npm run check` builds the server and runs all of them, in about 15 seconds.
Beyond the usual cases they:

- give every option 17 kinds of wrong value, and change every part of every
  example, and expect a reason or a map each time
- draw every region on every projection, and boxes down to a few metres
- read the colours out of the PNG, and compare them with the SVG
- start the program the way Claude does, and talk to it
- check that the server and masen do not reach into each other
