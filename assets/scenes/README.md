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
| `temple`, `fortress` | The sun temple with its gate, the fortress |
| `firesite`, `firetemple` | The court on the volcano and the halls below it |
| `village` | The fishing village. Heights are above the sea |
| `ship`, `capsized` | The "Morgenstern" at the shore and the "Albatros" on her side, heights above the sea |
| `flotsam` … `flotsam2` | What came ashore from the "Albatros", heights above the sea |
| `cliff` | The rock face of the great cliff and its shrubs. The origin is on the shore in the middle of the cliff, heights above the sea, +z looks out to sea. It is a sheet just in front of the ground, with holes where the caves are; the ground itself does not move with it |
| `stonecircle` | The stone circle in the east, around its altar; each stone has the property `ground` |
| `balloon` | The "Aurora": cloth, net, basket and load. The oak is one of the trees of the game |
| `relic-head`, `relic-gate` … | What stands in the woods, by its form. Each file is used in several places, so what is on the ground has the property `ground` |

## Changing a cave in Blender

1. File → Import → glTF 2.0, choose for example `cave1.glb`.
2. To see the rock around it: `node tools/models/export.js cave1` writes
   `drafts/cave1-rock.glb`; import that too. It is only there to look at, so delete it
   again before you export.
3. Move, copy (Alt+D keeps the file small), delete and add what you like.
4. File → Export → glTF 2.0, format *glTF Binary*. Under *Include* tick **Custom
   Properties**. Write over the same file.
5. `node tools/models/pack.js`, then load the game again. The commit hook packs too.

The shape of the cave itself is in `assets/js/data/caves.js`, with the way of the lorries in the
great mine. The ground of the settlement is in
`assets/js/data/world.js` (`yards`); heights in the file are above the door sill of the
mine, and the ground falls 1.8 cm a metre.

Places in the open are drawn with fewer triangles from afar, by the shape key `far` of
their meshes. After a change `node tools/models/far.js scenes/village` writes it anew, before
packing; see "Further away" in `assets/models/README.md`.

## Properties of objects

Names are free. What an object is for says a custom property:

| Property | Meaning |
|---|---|
| `radius` | Underground and in `stonecircle`, stands in the way: a round obstacle of that many metres at the origin of the object |
| `find` | An empty where the find with this id lies (`assets/js/relics.js`); it also gives the find its turn. Leave each in its place's file, once |
| `vein` | Ore for the pickaxe: `coal`, `ironOre`, `copperOre`, `goldNugget` or `quartz`. The object sits in the wall at breast height, its front looks into the gallery; the lumps below it are only to look at |
| `model` | A model of `assets/models` stands here, for example `props/barrel`: moved, turned and scaled like the object. The mesh the object itself has is only for the editor and is not packed; change `props/barrel.glb`, and every barrel changes. Any other property still works |
| `until` | It and all objects below it are only there until something has happened, a class of `assets/js/fixtures/`: `minefall`, until the fall of rock is cleared, `sungate` and `firegate`, until the gates are open. Its `radius` or `solid` blocks the way as long |
| `ground` | Its height counts from the ground at its spot, wherever the file is used |
| `part` | Only in `balloon`: `envelope`, `net`, `line`, `shreds` and `basket` are moved by the wind (`assets/js/balloon.js`). In `shreds` the first texture coordinate says how far a corner flutters |
| `solid` | A box one bumps into and stands on, only in the open. Never drawn. Turn it about the vertical only; its top may slope from back to front, as over a roof. What is drawn is not solid by itself, so move the boxes along with a house |
| `sign`, `width`, `height` | An empty close to a board or wall: the writing with this key in `assets/js/lang`, that many metres large. `dark` for dark letters |
| `plant`, `tint` | An empty where a `shrub` of the game grows, in its size |
| `picture`, `width`, `height` | An empty close to a wall: a painting `voyage`, `hands`, `mountain` or `hunt`, that many metres large, on the rock that faces the empty's front (+z, in Blender -y) |

## Materials

The property `surface` gives a material the look of the game, tinted to its base colour:
`stone` (hewn), `rock`, `carved` (reliefs, by texture coordinates), `wood`, `iron`,
`cloth`, `clay`, `leather`, `pages` (books), `gold`, `quartz` and `shimmer` (crystals), `gills` and `fungus` (glowing mushrooms),
`basalt`, `mossy` (overgrown stone), `ember`, `thatch`, `silk` and, only in `stonecircle`, `boulder` (loose rock). Without
it a material looks as it does in the editor. All objects of one surface are drawn in one
go, so there may be many.
