# Scenes

What stands at a place of the island, one glTF file (`.glb`) each, named after the id of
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
| `settlement` | The settlement of the miners before the great mine, in the same frame: the houses are towards +z |
| `wreck1`, `wreck2` | The stranded boats, the first where the game begins. The bow is towards +x; the heights fit just that beach |
| `colliery` | The great mine "Sankt Barbara": galleries, winding hall, veins of ore, the fall of rock |

Temples, ship, village and balloon are still drawn by code.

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
mine and the way of its lorries in `assets/js/mine-plan.js`. The ground of the settlement is in
`assets/js/data/world.js` (`yards`); heights in the file are above the door sill of the
mine, and the ground falls 1.8 cm a metre.

## Properties of objects

Names are free. What an object is for says a custom property:

| Property | Meaning |
|---|---|
| `radius` | Underground, stands in the way: a round obstacle of that many metres at the origin of the object |
| `find` | An empty where the find with this id lies (`assets/js/relics.js`); it also gives the find its turn. Leave each in its place's file, once |
| `vein` | Ore for the pickaxe: `coal`, `ironOre`, `copperOre`, `goldNugget` or `quartz`. The object sits in the wall at breast height, its front looks into the gallery; the lumps below it are only to look at |
| `model` | A model of `assets/models` stands here, for example `props/barrel`: moved, turned and scaled like the object. The mesh the object itself has is only for the editor and is not packed; change `props/barrel.glb`, and every barrel changes. Any other property still works |
| `until` | It and all objects below it are only there until something has happened: `minefall`, until the fall of rock is cleared. Its `radius` blocks the way as long |
| `solid` | A box one bumps into and stands on, only in the open. Never drawn. Turn it about the vertical only; its top may slope from back to front, as over a roof. What is drawn is not solid by itself, so move the boxes along with a house |
| `sign`, `width`, `height` | An empty close to a board or wall: the writing with this key in `assets/js/lang`, that many metres large. `dark` for dark letters |
| `plant`, `tint` | An empty where a `shrub` of the game grows, in its size |
| `picture`, `width`, `height` | An empty close to a wall: a painting `voyage`, `hands`, `mountain` or `hunt`, that many metres large, on the rock that faces the empty's front (+z, in Blender -y) |

## Materials

The property `surface` gives a material the look of the game, tinted to its base colour:
`stone` (hewn), `rock`, `carved` (reliefs, by texture coordinates), `wood`, `iron`,
`cloth`, `clay`, `leather`, `pages` (books), `gold`, `quartz` and `shimmer` (crystals), `gills` and `fungus` (glowing mushrooms). Without
it a material looks as it does in the editor. All objects of one surface are drawn in one
go, so there may be many.
