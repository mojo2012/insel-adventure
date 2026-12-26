# Models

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

Everything else may be named, cut and joined freely.

## Materials

A material with the custom property `surface` (`wood`, `clay`, `thatch`, `soil`,
`iron`, `cloth`, `palm`, `pineBark`) gets that photographed texture in the game,
tinted with its base colour. In the editor only the colour shows. Without the
property it looks as it does in the editor, own pictures included. A mesh without texture
coordinates gets them from the game, laid on from three sides.

One mesh per material and moving part draws fastest.

## From code to a file

`node tools/models/export.js well forge` writes what the code draws today to
`drafts/`. To let the game use such a file, move it here, take it with
`models.make("well")` and delete the code that drew it.
