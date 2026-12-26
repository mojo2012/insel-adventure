# Models

Single objects; the places of the island are in `assets/scenes`. Here are the
buildings, and in folders:

| Folder | What | Read as |
|---|---|---|
| `tools` | What is held, thrown or cast. The grip is at the origin, the handle along y, the edge towards +z | one mesh |
| `food` | Fruit as it hangs: the twig is at the origin (coconut and berries: the middle) | one shape, drawn hundreds of times |
| `nature` | `branch`, the wood of the piles, along x | the same |
| `finds` | What lies in the old places | one mesh for every surface |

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

## Names the game knows

| Part | Meaning |
|---|---|
| `collider` | A box that stands in the way. Never drawn. Property `radius`: the round collider in the open, in metres |
| `foot` | Its lowest points are drawn down to the ground on a slope |
| `lid` | Chest: turns about its own origin, the hinge |
| `doorLeft`, `doorRight` | Cabinet: turn about their own origin, the hinge |
| `fire`, `smoke`, `light` | Workshops: empties where flames, smoke and light of a hot one are. Property `size` of `fire`: 1 is as big as in the furnace |
| `mouth`, `embers`, `coals`, `vent` | Workshops: glow while hot, in the emission colour of their material; how much is in `assets/js/data/buildings.js` |
| `bellows`, `hanging` | Workshops: pump and sway while hot |

| `tip`, `idleLine` | Fishing rod: where the line begins, and the line while nobody fishes |
| `flame`, `light` | Torch: where the flame is. Lamp: what glows |

Everything else may be named, cut and joined freely.

## Materials

A material with the custom property `surface` (`wood`, `clay`, `thatch`, `soil`,
`iron`, `cloth`, `palm`, `pineBark`) gets that photographed texture in the game,
tinted with its base colour. In the editor only the colour shows. Without the
property it looks as it does in the editor, own pictures included. A mesh without texture
coordinates gets them from the game, laid on from three sides.

Two surfaces are no photographs: `stone`, the rock of the island (property `moss`, 0 to
1), and `water`. Every object of `stone` gets a tint of its own, so leave stones as
single objects. Those that share a mesh (Alt+D in Blender) are drawn in one go.

Otherwise one mesh per material and moving part draws fastest.

Tools and food have plain colours, painted corners (`COLOR_0`) count too. A material
with the property `tint` (`#d92323`) shows an example: every fruit gets a colour of its
own from `fruit-trees.js`, what is painted lighter or darker than the example stays so.
Lines (bowstring, net) are edges without faces; tick *Loose Edges* when exporting them.
Finds use the surfaces of `assets/scenes`.

## From code to a file

`node tools/models/export.js fire hut` writes what the code draws today to
`drafts/`. To let the game use such a file, move it here, take it with
`models.make("hut")` and delete the code that drew it.

A new workshop needs no code: a file here, a line in both tables of
`assets/js/data/buildings.js` and its names in `assets/js/lang/`.
