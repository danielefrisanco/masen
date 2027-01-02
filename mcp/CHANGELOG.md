# Changelog

The masen MCP server has versions of its own, apart from masen's. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

The first version, for one computer. It is not on npm yet.

### Added

- **Three tools.** `list_functions` has one line for each thing masen can draw,
  `explain_function` has the details of one, and `draw_map` draws.
- **Country names as well as codes**, in every option that takes countries. When
  a name is unclear, such as "Congo", nothing is drawn and the answer is a
  question.
- **SVG and PNG** of every map, in `masen-maps` in the home folder, and never
  over a file that is already there. The picture is shown in the chat as well.
- **What somebody would miss is said**: a mark outside the map, a country
  without a number or a name, an icon that does not exist. A scale bar or a north
  arrow left out comes with a projection that would have one.
- **The numbers each colour covers** come back with the map, because the map has
  no key, and with a warning when one colour has both gains and losses.
- **Each route can have a colour**, so that two on one map can be told apart.
- **The options are checked first.** masen skips a misspelt key and leaves a
  country grey when its number is in quotes. Here each is refused, with what to
  change and where it is explained.
- **Each map is drawn in a process of its own**, for 30 seconds at most, so one
  that fails does not stop the server.
- **No file is read and no address is opened** because an option names it.
