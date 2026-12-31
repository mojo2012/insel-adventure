# Models

Single objects; the places of the island are in `assets/scenes`. Here are the
buildings, and in folders:

| Folder | What | Read as |
|---|---|---|
| `tools` | What is held, thrown or cast. The grip is at the origin, the handle along y, the edge towards +z | one mesh |
| `food` | Fruit as it hangs: the twig is at the origin (coconut and berries: the middle) | one shape, drawn hundreds of times |
| `nature` | Trunks, limbs and crowns of the trees, palm fronds, shrub, rocks and boulders, all one unit high or wide; `log-*`, old trunks along z; `sea-*`, the rocks in the sea; `arch-*`, the rock arches in the mountains, `crag-*`, the rock on the mountain sides, and `vine-rock-*`, the tall rocks one climbs, all life size; `branch`, the wood of the piles, along x | the same |
| `plants` | Flowers, ferns, reeds, water plants, mushrooms and wheat, standing on y = 0. `-picked` is the one that can be gathered; `seedling`, a young tree just planted | the same |
| `animals` | Looking along +z. Deer, boar, monkey, iguana, horse, diplodocus, shark, manta, turtle and macaw in life size, one skin over bones. The songbird is seen from far below, its wings span 4.2 m. Fish, frog, crab, shells and starfish are about 1 m, the game makes them small | bones moved by the game; small ones one shape, crab and butterfly by their parts |
| `figure` | The player | skins over one skeleton |
| `finds` | What lies in the old places | one mesh for every surface |
| `cooking` | Spit, skewer, rack and pan over the campfire, and what is cooked, lying along x | one mesh, food one shape |
| `props` | What stands about in several places: barrel, crate (0.8 m), lorry, lantern ... Scenes refer to them, see `model` in `assets/scenes/README.md` | one mesh with the scene |
| `horizon` | The islands far out at sea, life size, the sea at y = 0, north towards -z. `land`, `stacks` and `woods` may be cut and named freely, the material `foam` (surface `surf`) is the line of foam at the shore. Where they lie: `horizon` in `assets/js/data/world.js` | land in one mesh, foam in another |
| `parts` | What the game puts together to the length a place needs. `ladder`: `pole` (1 m along y, stretched) and `rung` (lashings 0.26 m from the middle, one every 0.34 m); `rope`: `wrap` around a trunk of radius 1, `line` (1 m, stretched) and `knotted` (0.75 m, its knot at 0.35 m); `bridge-log`: `skin` and `ends`, 1 m long and 1 m in radius, the game paints bark and rings; `cuts`: a `cut` across a trunk and `torn` wood, radius 1, the game fits the rim to the bark, `bare` where bark was taken (radius 1, 1.1 m high), `notch` of the axe; `litter`: `leaves`, `chips` and the `twigs` of a bough of length 1 along +z; `embers`: `bed` and `coals` of the campfire; `soil`: clods of about 1 (`clod-*`) and a torn `root` of length 1 along +z; `cracks` of a boulder, 1 m along y; `path-stones`: `flag`, `step`, `kerb`, `rubble` and `post`, stretched to the size of each stone. Of what is numbered (`clod-1`, `clod-2` ...) there may be more or fewer | every object of a file one shape, drawn many times |
| `building` | Pieces of a base, `<piece>-<material>`: 3 m wide, the middle at the origin, the floor at y = 0. A door has its hinge there | copied into one mesh for every surface of a base |

One object is one glTF file (`.glb`): metres, y up, the origin on the ground in the
middle, the front towards +z. Blender, the Three.js editor and most other 3D
programs open and write it. Blender turns the axes by itself: there z is up and the
front looks towards -y.

## Changing a model in Blender

1. File → Import → glTF 2.0, choose for example `chest.glb`.
2. Change what you like; keep the names of the parts below.
3. File → Export → glTF 2.0, format *glTF Binary*. Under *Include* tick **Custom
   Properties**, else the textures of the game are lost. Write over the same file.
4. `node tools/models/pack.js`, then load the game again. The commit hook packs too.

## Trees and rocks

The game plants a crown on a trunk, sets limbs and gives each its own size and colour, so
the files hold one of each: trunk and limb from y = 0 to 1, crown and rock around the
origin with a radius of about 1. Leaves are cards whose texture coordinates point into
the pictures the game paints; keep them. What a crown
or frond looks like further away is in the same file, as the shape key `far`: most cards
shrink to a point, the others grow wider in their places. The game follows the key little
by little with the distance, then leaves out what has shrunk to nothing, and takes the
pictures for far away from what is left. `node tools/models/far.js nature/tree-crown` writes the
key anew after the leaves were changed; it can also be edited in Blender. The property
`farLight` of the mesh is how bright the leaves are then, 1 is as before.

Properties: `twigs` of a crown, three numbers for each spot where fruit can hang. `top`,
`base` (radii), `flare`, `bend`, `ridge`, `roots`, `palm` of a trunk or limb describe its
outline once more in numbers: what is felled or climbed is made from
them. Change them along with the shape; a test compares both.

Plants with the surface `leaves` lie on the sheet of photographed leaves and blossoms
(`assets/js/photo-scans.js`); keep their texture coordinates.

Rocks in the sea (`sea-*`) have the waterline at y = 0, there the weed is painted on and
the foam lies around the cut. A stack is 1 high and about 1 in radius, the legs of the arch
stand at x = -1 and 1. The game stretches them and sinks what is below into the sea.
`sea-boulder-*` and `sea-rock` have their origin in the middle.

Rock arches (`arch-*`) span along x and have the ground in the middle of the way through at
y = 0; their feet reach some metres deeper, because the ground falls and rises there. Bodies may
overlap and be open below. The game measures from the shape where one bumps into it, walks below
and stands on top, so the way through needs 4.4 m of height and 4.6 m of width. Each stands in one
place, see `arches` in `assets/js/data/world.js`.

Crags (`crag-*`) look down the slope along +z (in Blender along -y), y = 0 is the ground in the middle.
Every object is a block: a cube of Blender, moved, turned, tilted sideways and scaled,
its corners worn as you like. People bump into the block, stand on it, and plants grow on its
front edge, so all can be moved, copied and deleted freely. New blocks are named like
the others; what grows on the rock is drawn in the order of the names. The object `far` is one skin
over all blocks for the distance: do not touch it, `node tools/models/far.js nature/crag-low`
writes it anew. Slopes and widths: `crags` in `assets/js/data/world.js`.

Tall rocks (`vine-rock-*`) have the ground at y = 0 and reach a little below it. `rock` is
what one climbs; its property `top` is the height in metres where the wall ends and
the top begins. The game measures the wall, the top and the green paint (moss holds better
than bare stone). Seen from the axis the wall may lean out, but each height has only one wall.
`scree` lies at the foot and stops nobody. The vines are laid over the rock by the game from
`parts/ivy`: `leaf` (1 long, along y from its stalk, facing z), `flower` (life size) and `stem`
(1 long along y, radius 1). Places and the direction of the vines: `rocks` in
`assets/js/data/world.js`.

## Whole trees

`nature/birch.glb` holds whole trees instead of parts that the game puts together. Every tree is one unit
high, its foot at the origin. Of tree number n (1, 2 …) there are:

| Object | What |
|---|---|
| `trunk-n` | The trunk without its lowest part. Its property `line` holds four numbers for every ring from the ground to the top: height, x, z, radius; felled logs and climbing follow it |
| `foot-n` | The lowest part of the trunk, with a picture of its own |
| `limbs-n`, `leaves-n` | Limbs and leaves; painted corners make them darker inside |
| `trunk-n-less`, `limbs-n-less`, `leaves-n-less` | The same for further away, with far fewer triangles. Still further away the game photographs them |
| `bough-n`, `twigs-n` | A limb and its leaves as they lie on the ground when a trunk is cut up: along z, one unit long, up is y |

All trunks share one picture, and so do all leaves. Add a tree by adding its seven objects with the next number and a
form in `assets/js/wilds/trees-leafy.js`. Any other kind of tree can have such a file: give its class `WholeTree`.
The birches were made from a pack by `tools/models/birch.py`; name its author when you pass them on
(`nature/LICENSE-birch.md`).

## Further away

Animals, the figure, the rocks and arches, the loose rock, the props of the places and the
pieces of a base hold their simpler shape themselves, as the shape key `far`: corners move onto their
neighbours, and the game leaves out every triangle that has no area then. The places in
`assets/scenes` do the same. How much may be lost is in the table `SHAPES` of
`tools/models/far.js`. Trunks and limbs keep only some of their rows and columns of corners
(`TRUNKS`), reeds some of their blades (`REEDS`). The property `farRound` of the mesh says that
the light still sees a round trunk, however few its sides are.

After changing such a model, write the key anew: `node tools/models/far.js animals/deer`
(without a name: all of them), then pack. To simplify by hand, choose the key in Blender and
merge corners by moving them to the very same spot. Without a key the model simply looks the
same at every distance.

## Bones

The game moves the bones itself (`player-animation.js`, `wildlife.js`), the files hold no
animations. Shape, paint and weights may change; keep names, order and direction of the
bones. Moving a joint is fine, the game takes its place from the file.
A long neck or tail may have more joints: `neck-2`, `neck-3` ... between `neck` and `head`,
`tail-2` ... between `tail` and `tail-tip`; the game bends them all together (`abilities/walks.js`).

A horse has its other coats as further colours of its corners, `_COLOR_BLACK` and so on;
`COLOR_0` is the bay. The empties `hold-<tool>` and `stow-<tool>` of the figure say where
a tool is held and where it hangs while it is not. The empty `eyes` on its head is where one looks from
through the eyes of the figure, in the water and lying. What has the property `ownHead` (skin of the head,
hair, eyeballs) is not in that picture, but in its shadow. The surfaces `fur` and `scales` get
their grain from the game, `bump` says how deep.

## Names the game knows

| Part | Meaning |
|---|---|
| `collider` | A box that stands in the way. Never drawn. Property `radius`: the round collider in the open, in metres |
| `foot` | Its lowest points are drawn down to the ground on a slope |
| `lid` | Chest: turns about its own origin, the hinge |
| `doorLeft`, `doorRight` | Cabinet: turn about their own origin, the hinge |
| `fire`, `smoke`, `light` | Workshops: empties where flames, smoke and light of a hot one are. Property `size` of `fire`: 1 is as big as in the furnace |
| `mouth`, `embers`, `coals`, `vent` | Workshops: glow while hot, in the emission colour of their material; how much is in its class in `assets/js/entities/` |
| `bellows`, `hanging` | Workshops: pump and sway while hot |
| `tip`, `idleLine` | Fishing rod: where the line begins, and the line while nobody fishes |
| `embers` | Campfire: the charred ends of the logs, they glow with the fire |
| `ramp` | Hut, house: is turned down to the ground about its origin, the sill, and stretched along z |
| `roof` | Hut, house: fades while one is inside |
| `stake`, `rope`, `buoy` | Fish trap: the first two are stretched along y up to the water, the buoy floats on it |
| `wing-left`, `wing-right` | Butterfly, songbird: beat; those of a butterfly get their colours from the game |
| `claw-left`, `leg-left-1` ... | Crab: turn about their own origin |
| shape key `leap` | Frog: stretched out in the leap |
| shape key `far` | As it looks further away, see "Further away" and "Trees and rocks" |
| `catch1` to `catch4` | Fish trap: there once so much is caught |
| `lamp` | Lighthouse: brighter at night |
| `flame`, `light` | Torch: where the flame is. Lamp: what glows |

Everything else may be named, cut and joined freely.

## Materials

A material with the custom property `surface` (`wood`, `clay`, `thatch`, `soil`,
`iron`, `cloth`, `palm`, `pineBark`) gets that photographed texture in the game,
tinted with its base colour. In the editor only the colour shows. Without the
property it looks as it does in the editor, own pictures included. A mesh without texture
coordinates gets them from the game, laid on from three sides.

Two surfaces are no photographs: `stone`, the rock of the island (property `moss`, 0 to
1), and `water`. The land of a distant island has `horizon`, a plain grain
over its paint. Every object of `stone` gets a tint of its own, so leave stones as
single objects. Those that share a mesh (Alt+D in Blender) are drawn in one go.

Otherwise one mesh per material and moving part draws fastest.

Tools and food have plain colours, painted corners (`COLOR_0`) count too. A material
with the property `tint` (`#d92323`) shows an example: every fruit gets a colour of its
own from `fruit-trees.js`, what is painted lighter or darker than the example stays so.
Colours in a file end at 1; the property `bright` makes them that many times as bright.
Lines (bowstring, net) are edges without faces; tick *Loose Edges* when exporting them.
Finds, props and the pieces of a base use the surfaces of `assets/scenes`; a base knows `wood`,
`thatch`, `stone` and `clay`.

## Pieces of a base that must fit

The neighbours and the ground decide how some pieces of `building` look. Their files hold
the whole piece, the game puts it together (`assets/js/building-models.js`):

| File | In the file | In the game |
|---|---|---|
| `roof` | One cell, rising towards +z, with its overhang below (-z), left and right | What reaches past x or z = 1.5 m is cut off where another roof follows. Every other one is mirrored |
| `corner` | The two slopes with the ridge between them | As it is |
| `ridge` | Cap of a ridge, along x, 12 cm longer than a cell at both ends | As it is |
| `gable` | A panel 3 m wide and a little more than 1.8 m high | Stacked every 1.8 m and cut off along the roof |
| `post`, `halfpost` | Where walls or half walls meet | As it is |
| `skirt` | What closes the front (+z) of a foundation, 1 m of its height | Repeated downwards every metre, cut off below the ground, on every free side |
| `steps` | One step: its top at y = 0, from z = 0 to 0.2875. The object with the property `part` = `side` holds what runs along beside it, four steps long | Repeated, a little longer or shorter as needed; the sides are tilted to the slope and cut off at the top |

So let boards and logs run through to the edges, and rows of tiles end at z = -1.5.

## A new building

A new workshop needs a file here, a class like `assets/js/entities/forge.js` (also in `index.html`
and `catalogs.js`), its texts under `buildings.<id>` and `places.<id>` in `assets/js/lang/`, and recipes
with `requires<Id>`.
