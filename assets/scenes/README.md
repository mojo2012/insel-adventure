# Scenes

What stands in a place of the island, one glTF file (`.glb`) each, named after the id of
the place. Metres; the origin is the middle of the door sill, y is up, and the depths of
the cave are towards -z. Blender turns the axes by itself: there z is up and the cave
goes in towards +y.

| File | Place |
|---|---|
| `cliffCave` … `cliffCave4` | The five caves in the cliff: sleeping place, home, meeting hall, sleeping place, store |
| `cave` | The cave with the narrow way down |
| `cave1` | The tomb |
| `cave2` | The cave with the pool |
| `mine` | The old mine with track and carts |
| `colliery` | The great mine "Sankt Barbara": galleries, winding hall, veins of ore, the fall of rock |

The settlement of the miners, temples, ship and village are still drawn by code.

## Changing a cave in Blender

1. File → Import → glTF 2.0, choose for example `cave1.glb`.
2. To see the rock around it: `node tools/models/export.js cave1` writes
   `drafts/cave1-rock.glb`; import that too. It is only there to look at, so delete it
   again before you export.
3. Move, copy (Alt+D keeps the file small), delete and add what you like.
4. File → Export → glTF 2.0, format *glTF Binary*. Under *Include* tick **Custom
   Properties**. Write over the same file.
5. `node tools/models/pack.js`, then load the game again. The commit hook packs too.

The shape of the cave itself is in `PLANS` in `assets/js/interiors.js`, that of the great
mine and the way of its lorries in `assets/js/mine-plan.js`.

## Properties of objects

Names are free. What an object is for says a custom property:

| Property | Meaning |
|---|---|
| `radius` | Stands in the way: a round obstacle of that many metres at the origin of the object |
| `find` | An empty where the find with this id lies (`assets/js/relics.js`); it also gives the find its turn. Leave each in its place's file, once |
| `vein` | Ore for the pickaxe: `coal`, `ironOre`, `copperOre`, `goldNugget` or `quartz`. The object sits in the wall at breast height, its front looks into the gallery; the lumps below it are only to look at |
| `until` | It and all objects below it are only there until something has happened: `minefall`, until the fall of rock is cleared. Its `radius` blocks the way as long |
| `picture`, `width`, `height` | An empty close to a wall: a painting `voyage`, `hands`, `mountain` or `hunt`, that many metres large, on the rock that faces the empty's front (+z, in Blender -y) |

## Materials

The property `surface` gives a material the look of the game, tinted to its base colour:
`stone` (hewn), `rock`, `carved` (reliefs, by texture coordinates), `wood`, `iron`,
`clay`, `leather`, `gold`, `quartz` and `shimmer` (crystals), `gills` and `fungus` (glowing mushrooms). Without
it a material looks as it does in the editor. All objects of one surface are drawn in one
go, so there may be many.
