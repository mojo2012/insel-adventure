# Insel Adventure

A 3D browser survival game built with [Three.js](https://threejs.org/).
You are stranded on a huge island — crossing it on foot takes more than
10 minutes. Gather coconuts, apples, berries, wood and stone, fell trees
with your axe, plant your own apple trees, build anything from a sleeping
mat to a proper house and a stone well, and survive the night.

The island is fully procedural: terrain with mountain ranges, valleys,
seven rivers with realistic flowing water, lakes and a smoking volcano,
plus meadows with grass, flowers and butterflies, dense forests with
occasional giant trees about five times the normal size, palm groves,
pine forests, savanna acacias and apple trees with red apples.

Watch your health, hunger, thirst and stamina. Drink directly from
rivers, lakes and wells (seawater does not help), carry water in a
drinking vessel made from a coconut, and rest or lie down to recover
your stamina after long walks.

Your progress is saved automatically in the browser (localStorage), so
you can close the page and continue where you left off. The start menu
shows your saved game and offers a fresh start if you want one. Older
saves are migrated automatically.

> Note: the in-game UI is in standard German on purpose.

## How to run

No build step and no dependencies to install — the game is a single
HTML file plus a bundled copy of Three.js.

Either open `index.html` directly in a browser, or serve the folder
with any static file server, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

A device with WebGL support is required. It runs on desktop and mobile.

## Tools and crafting

You start with an axe on your tool belt. The recipes for all tools are
known from the start (build menu, key `B`):

| Item | Cost | Use |
| --- | --- | --- |
| Axe | 3 wood, 2 stone | Fell trees for wood |
| Shovel | 2 wood, 3 stone | Dig holes; plant an apple and a small tree grows within 2 days, bearing apples after 4 days |
| Hammer | 4 wood, 3 stone | Required for complex builds (bed, hut, house, well) |
| Drinking vessel | 1 coconut, no tools | Fill at rivers, lakes or wells (3 sips), drink on the go |

## Building

| Building | Cost | Notes |
| --- | --- | --- |
| Campfire | 5 wood, 3 stone | Warmth at night |
| Small mat | 2 wood | Sleep/rest |
| Bed | 10 wood | Hammer required; best rest |
| Hut | 10 wood, 4 stone | Hammer required; enterable |
| House | 15 wood, 4 stone | Hammer required; enterable, windows, chimney, porch |
| Well | 12 stone | Hammer and shovel required; drink and fill your vessel |

## Controls

| Input | Action |
| --- | --- |
| W A S D / arrow keys | Move |
| Drag mouse | Look around |
| Mouse wheel | Camera distance |
| E | Context action: gather, chop, dig, plant, drink, sleep |
| F | Eat |
| R | Drink from / fill the coconut vessel |
| X | Lie down / stand up (fast stamina recovery) |
| B | Build & crafting menu |
| 1 / 2 / 3 | Equip axe / shovel / hammer |
| Q | Cycle owned tools |
| 1–6 (in build menu) | Build fire, mat, bed, hut, house, well |
| M | Island map |
| Shift | Sprint (uses stamina) |
| Space | Jump |

On touch devices: virtual joystick (bottom left) to move, swipe to look
around, tap the tool belt to equip tools, and use the on-screen buttons
for the context action, eating, building, lying down and jumping.

## Project layout

- `index.html` — the whole game: markup, styles and game code
  (readable source, no build step)
- `assets/three.min.js` — bundled Three.js (MIT-licensed,
  © Three.js Authors), the only dependency

## License

MIT — see `LICENSE`.
