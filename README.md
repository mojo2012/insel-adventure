# Insel Adventure

A 3D browser survival game built with [Three.js](https://threejs.org/).
You are stranded on a huge island — crossing it on foot takes more than
10 minutes. Gather coconuts, apples, berries, wood and stone, build
campfires and huts, follow rivers through gorges and dense forests,
climb mountains and a volcano with a crater, and survive the night.

The island is fully procedural: terrain with mountain ranges, valleys,
seven rivers, a lake and a smoking volcano, plus meadows with grass,
flowers and butterflies, palm groves, pine forests, savanna acacias and
apple trees with red apples you can pick and eat.

Your progress is saved automatically in the browser (localStorage), so
you can close the page and continue where you left off. The start menu
shows your saved game and offers a fresh start if you want one.

> Note: the in-game UI is in German (Austrian dialect) on purpose.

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

## Controls

| Input | Action |
| --- | --- |
| W A S D / arrow keys | Move |
| Drag mouse | Look around |
| Mouse wheel | Camera distance |
| E | Gather / pick / sleep |
| F | Eat |
| B | Build menu (campfire, hut) |
| 1 / 2 (in build menu) | Build campfire / hut |
| M | Island map |
| Shift | Sprint |
| Space | Jump |

On touch devices: virtual joystick (bottom left) to move, swipe to look
around, and on-screen buttons to gather, eat, build and jump.

## Project layout

- `index.html` — the whole game: markup, styles and game code
  (readable source, no build step)
- `assets/three.min.js` — bundled Three.js r186 (MIT-licensed,
  © Three.js Authors), the only dependency

## License

MIT — see [LICENSE](LICENSE). The bundled Three.js is also MIT-licensed.
