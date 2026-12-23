# Insel Adventure

A 3D browser survival game built with [Three.js](https://threejs.org/).
You are stranded on a huge procedural island with steep cliffs, deep
gorges, high plateaus, dense forests and giant trees. Gather coconuts,
apples, berries, wood and stone, fell trees with your axe, plant your
own apple trees, build anything from a sleeping mat to a proper house
and a stone well, and survive the night.

Watch your health, hunger, thirst and stamina. Drink directly from
rivers, lakes and wells (seawater does not help), carry water in a
drinking vessel made from a coconut, and rest or lie down to recover
your stamina after long walks. Cliff faces cannot be climbed — look for
trails, ramps, saddles, fords and log bridges, and mind the fall damage
when you jump off a ledge.

> Note: the in-game UI is in standard German on purpose. Code, comments
> and documentation are in English.

## Island size

The starting island size is selectable in the start menu and in the
restart dialog:

| Size | Coast radius | Coast-to-coast walk |
| --- | ---: | ---: |
| Klein (small) | 1089 | about 6 minutes |
| Normal (default) | 1980 | about 10 minutes |
| Groß (large) | 2673 | about 14 minutes |
| Riesig (huge) | 3366 | about 18 minutes |

For a new game the size can also be preselected with a URL parameter,
for example `index.html?insel=gross` (German ids:
`klein|normal|gross|riesig`) or `index.html?island=large` (English
aliases: `small|normal|large|huge`). The chosen size is stored in the
save game, so continuing a game always rebuilds the same island size.
Choosing a different size applies to a new game or restart and reloads
the page to regenerate the island. Saves from older versions migrate to
the normal size, keeping position, inventory, buildings and progress.

## Save game and restart

Progress is saved automatically in the browser's **localStorage** under
the exact key **`insel-adventure-save-v1`** (save format version 3).
That is the only persistent storage; the island size is part of the
save payload, so there is no separate configuration key. The save
contains position, view direction, vitals, inventory, tools, day/time,
buildings, planting holes, felled trees, depleted resource nodes and
discovered landmarks.

The **„Neu starten“** (restart) button at the top right of the HUD
always asks for confirmation first. Cancelling leaves the running game
completely untouched; confirming deletes the save and starts fresh at
the starting beach, in the island size chosen in the dialog.

## Terrain, forest and trees

- **Cliffs:** much stronger height differences than before — tall peaks
  and ridges, sharp plateau rims, terraced cliff bands, coastal cliffs
  and deep river gorges with rapids and waterfall foam. Rock strata
  colouring marks steep faces, and the island map shows relief and
  cliff shading. Authored trails are grade-limited ramps through the
  cliff country, and fords/bridges keep rivers crossable.
- **Forest density:** core forest biomes target about
  **0.11 trees/m²**, which is **50×** the previous core-forest density
  of about 0.0022 trees/m². Meadows, cliffs, water, trails, fords,
  spawn and landmarks are carved out, so the island-wide estimate is
  lower than a uniform fill: roughly **730,000 streamed forest trees**
  on the normal island (about 192,000 / 1,390,000 / 2,280,000 on
  Klein / Groß / Riesig). Only chunks near the camera are generated
  (instanced low-poly trees, disposed when far away); detailed
  registered trees with branches and fruit grow among them. Streamed
  trees are solid and fellable and regrow after three game days.
- **Tree size:** normal trees are **2×** their previous size. Giant
  trees are **2×** the previous giants again — about 10× an old normal
  tree and about 5× a new normal tree. Felling hits and wood yield
  were raised to match.

## How to run

No build step and no dependencies to install. Open `index.html`
directly in a browser, or serve the folder with any static file
server, for example:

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

Building placement rejects cliff faces, water and trees in the
footprint; building clears streamed forest from the plot.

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

## Architecture

Logic and presentation are separated; domain code has no DOM or
Three.js dependency and can be tested in Node.

- `index.html` — markup, styles and HUD shell (standard German UI)
- `assets/js/core.js` — domain core: `GameConfig` (island-size presets
  and all balance parameters: cliff strength, forest density, tree and
  giant-tree scale), `Catalogs`, `Inventory`, `ToolBelt`, `TimeSystem`,
  `SurvivalSystem`, `GameState`, `SeededRandom`, `MathUtils`
- `assets/js/terrain-model.js` — `TerrainModel` and `RiverSystem`:
  authored island features scaled by `GameConfig`, cliff/plateau/gorge
  height field, trail ramps, height grid with triangle-exact grounding
  queries, forest-density mask and safe-position lookup for old saves
- `assets/js/save-repository.js` — `SaveGameRepository`: localStorage
  persistence under `insel-adventure-save-v1`, versioned with migration
- `assets/js/game-app.js` — presentation and orchestration: Three.js
  scene, `InstanceBatcher` (chunked instancing), `CollisionGrid`,
  `ForestStreamer` (dense streamed forest), `TreeRegistry`, player
  view/animation, HUD, island map, input, restart dialog and wiring
  between domain state and view
- `assets/three.min.js` — bundled Three.js (MIT-licensed,
  © Three.js Authors), the only dependency

All scripts are classic scripts (no modules, no build step). A runtime
summary is available in the browser console and as
`window.InselAdventure.diagnostics` (island size, crossing time,
registered/estimated/visible tree counts, density, save key).

## License

MIT — see `LICENSE`.
