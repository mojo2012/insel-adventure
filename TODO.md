# Insel Adventure TODO

## Code structure and tests

What makes changes slow or risky today: the same thing is kept by hand in many places.
In this order, because each step makes the next one easier.

### First: small things

- [x] Type check of the plain JavaScript (`tsconfig.json`, `types/globals.d.ts`), without
      errors and part of the checks on every push.
- [x] News in a file of their own (`assets/js/data/news.js`) that branches can add to
      without a conflict.
- [x] Split `game-app.js`: 11 parts of it stand on their own now, 1,650 instead of 2,350 lines.
- [ ] What is left there: the wiring (over 200 names handed over by hand) and the order of
      `update`. Goes with step 1: a part asks for another part, not for 60 single functions.
- [ ] Describe the shared objects as types in `types/` (state of the player `S`, a tree, a
      building, the save game) and use them in place of `any`, file by file.
- [ ] Break up the longest functions left: `actionsHere` (action-menu.js, the G menu) and
      `resetGame`; the reset belongs to the part that owns the things.

### 1. One system for everything built and placed

Before, every kind had a list of its own (`wells`, `cabinets`, ...), and saving, loading, starting
over, collision, multiplayer and `world-edits.js` knew each of them. All furniture,
buildings, workshops, the pieces of a base, ladder and rope and the tools are moved over (`entity.js`, `abilities.js`, `tool.js`, `entities/`, `pieces/`, `tools/`), the others follow one at a time.

How it is built, agreed with the owner of the game:

```js
class Bed extends Entity {
  static id = "bed";
  static model = "bed";
  static abilities = [
    new BuildPlan({ page: "furniture", cost: { wood: 10 }, buildTime: 8, tools: ["hammer"] }),
    new Solid({ shape: "capsule" }),
    new SleepingPlace({ reach: 3.4, stamina: 15, health: 2.9, ... })
  ];
}
```

- `Entity` is the base of all things and holds only what every one has: name, model, place, turn.
- `Ability` is the base of all a thing can do and does nothing by itself. Whether something can
  be destroyed or holds items is no flag on the thing but an ability: `entity.has(Destructible)`.
- Rule 1: abilities know each other as little as possible. They talk through **events** of their
  thing: `Health` says "destroyed", and `Container` drops what is in it.
- Rule 2: shallow families, two or three levels at most (`Entity` → `Sword` → `IronSword`). What
  two things have in common becomes an ability, not another level.
- Rule 3: kind and specimen are apart. Model, cost and reach are there once per kind, place and
  state once per thing. The thousands of trees stay plain entries that refer to their class.
- Texts stay in the language files, models and textures stay files; the class refers to them.

Steps:

- [x] `Entity`, `Ability`, one registry (`Entities`) and one list of all that stands (`EntityWorld`)
- [x] Every ability says once which fields it has, of what type and in what range. Each thing is
      checked when the game loads; the error names thing, field and value, also for typing errors.
      A missing text is named, too
- [x] Events (`on`, `emit`): `Opens` hears "opened" and "closed", `Container` answers "dismantling"
- [x] Hooks of `Ability` for a state of its own: `save()`, `load()`, `merge()` (multiplayer), and
      `update(dt)` for every picture
- [ ] A fixed id for every single thing, not only for its kind (step 2)
- [ ] Move the kinds over one at a time (list below), each with old saves and multiplayer still working.
- [ ] Mods: a folder with classes, texts and models that registers more of them. Not before the
      list is done; decide then what a mod may do.

#### Everything that becomes a class

Ticked means: the thing is one class, and no other file knows its name any more.

Base:

- [x] `Entity`, `Ability`, the registry of all things, the check of the fields, events
- [x] Saving, loading, starting over, multiplayer and `world-edits.js` go through the registry for
      every thing that is a class

Abilities (each written once, used by many):

- [x] `BuildPlan`: cost, time, tool, page of the building book
- [x] `Placement`: room, ground, floor of a base, distance, preview
- [x] `Solid`: what one bumps into: long round shapes like the bed, circles, boxes on the floor of a base
- [x] `LiesFlat`: soft things that follow the ground
- [x] `Portable`: roll it up, carry it as an item, lay it out again
- [x] `MapSign`: its sign on the map
- [ ] `Interaction`: what `E` does here, from how far, with which text (now `interaction-prompt.js`, about 55 kinds)
- [x] `SleepingPlace`: bed and mat
- [x] `House`: hut and old house: floor, walls, door, roof, sleeping inside. A file of its own in `abilities/`
- [x] `Container`: chest, cabinet
- [x] `Opens`: doors and lids that turn
- [x] `SmallerIndoors`: lower under a ceiling
- [x] `Dismantle`: taking furniture on a floor apart for half of its wood
- [x] `Fire`: light, warmth, smoke, cooking
- [x] `Heap`: leans with the slope, every one turned another way
- [x] `Workshop`: what is made here, what else is offered, what the game says. From what and how long is in the recipes
- [x] `Hearth`: hot while one works and a while after: glow, flames, smoke, light, warmth. Files of their own in `abilities/`
- [x] `WaterSource`: well; `Seep`, one that runs dry and refills: pits with water. River and lake are ground, not things
- [x] Pieces of a base (`piece.js`): `PartPlan`, where one belongs (`Founds`, `OnWalls`, `OnEdge`, `InFrame` and others),
      `Bears`, `Deck`, `Blocks`, `Slopes`, `Swings` and others
- [x] Ladder and rope (`tree-gear.js`): `Leans`, `Hangs`, both an `Aid` to climb by
- [x] `CatchesFish`: lies in the water, fills by itself, wears out. A file of its own in `abilities/`
- [x] `Hollow`: dug in stages, open, planted or filled in again. A file of its own in `abilities/`
- [x] `Growth`: age, stages, harvest, coming back: planted fruit. Wild plants and crops follow with the plants
- [x] Tools (`tool.js`): `Craft`, `Fells`, `CutsLogs`, `Breaks`, `Builds`, `Digs`, `Reaps`, `CutsGrass`, `CutsReed`, `Nets`,
      `Fishes`, `Shoots`, `Throws` and others
- [x] Animals (`animal.js`): `Herd`, `Family`, where they live (`LivesOnLand`, `LivesInSea`, `LivesOverWoods`, `LivesOnMeadows`),
      what they do (`Roams`, `Drinks`, `MovesOn`, `Swims`, `Circles`), how they move (`Walks`, `Undulates`, `BeatsWings`,
      `Paddles`), `Voice`, `Hooves`, `Meat`, `LeavesCarcass`, `ShiesAway` and others.
      Small ones: `Schools`, `Scuttles`, `Flutters`, `Hops`, `Overhead`, and `Netted`, `Grabbed` for catching them
- [x] `Health` for animals: life, blows, what is left of it. A file of its own in `abilities/`
- [x] What is worked blow by blow: trees have `Timber`, boulders and rocks `Crumbles` (more blows by their size)
- [ ] `Destructible`: taking a building down and what one gets back. That blows or animals destroy
      buildings would be new to the game; ask first
- [x] Items (`item.js`): `Recipe`, `Food`, `Poisonous`, `Gathered`, `Rare`, `Bait`, `Seed`, `GivesLight` and others

Furniture and buildings (8):

- [x] Mat
- [x] Bed
- [x] Chest
- [x] Cabinet
- [x] Well
- [x] Campfire
- [x] Fish trap
- [x] Hut and house (only in old saves)

Workshops (5):

- [x] Furnace, kiln, forge, smokehouse, salt pan

Pieces of a base (12, in branches, planks and stone):

- [x] Foundation, floor, wall, half wall, window, doorway, door, stairs, steps, roof, roof corner, gable:
      classes in `pieces/`, their abilities in `piece.js`. They stand in a base and are saved with it

Put up elsewhere:

- [x] Ladder and climbing rope: `Gear` in `tree-gear.js` with `Leans` and `Hangs`, saved by tree as before
- [x] Pits: `entities/hole.js` with `Hollow`, `Seep` and `Growth`, saved as before
- [x] Trenches and fields stay what they are: ground, kept as cells of a grid (`Trenches`, `Farm`) with their own
      saving, reach and water. What grows on a field follows with the plants

Tools (16):

- [x] For wood and stone: axe, saw, bandsaw, hammer, pickaxe
- [x] For the ground: shovel, trowel, hoe
- [x] For plants: knife, sickle, scythe, machete
- [x] For hunting and catching: bow, spear, rod, net. Classes in `tools/`; no other file asks for one by name
      (`tests/tools.test.js` watches over it)

Items (74) and recipes (30):

- [x] Materials: wood, stone, clay, ores, bars, coal, rope and others
- [x] Food, raw and cooked, with what eating it does
- [x] Carried things with a use: torch, clay pot, pan, arrows, sleeping mat, bait
- [x] Recipes: what an item is made of is its ability `Recipe`. Classes in `items/`; no other file asks whether one
      carries a certain item (`tests/items.test.js` watches over it). What a find on the ground is, is still asked by
      name in some files; that goes with the plants

Animals:

- [x] On land: deer, boar, monkey, iguana, horse
- [x] In the sea: shark, manta, turtle
- [x] In the air: macaw. Classes in `animals/`; no other file asks for one by name (`tests/animals.test.js` watches over it)
- [x] Small ones in swarms, which stay plain entries that refer to their class: fish, crabs, songbirds, butterflies, frogs

Plants and what one gathers. One class per kind; the thousands of trees and stalks stay plain
entries that refer to it, or the game gets too slow:

- [x] Trees: leafy, conifers, palms and the 8 kinds of fruit trees (`wilds/trees-*.js`, `abilities/trees.js`). How they are put
      together from trunk, limbs and crown stays in `tree-planting.js` and `forest-streaming.js`; `tests/tree-species.test.js`
      watches that no other file asks for one by name
- [x] Piles to gather: coconuts, bushes with berries, wood and stones (`wilds/piles.js`, `abilities/piles.js`)
- [x] Reeds, tall grass, grain (`wilds/stands.js`, `abilities/stands.js`): one class with the rules per kind, never one per stalk
- [x] Flowers, mushrooms, shells and starfish (`wild.js`, classes in `wilds/`): `GrowsInWoods`, `GrowsInMeadows`, `LiesAtShore`, `Gives`.
      `tests/forage.test.js` watches that no other file asks for one by name
- [x] Boulders, rocks for the hammer, veins of ore (`wilds/stones.js`, `abilities/stones.js`), old trunks (`wilds/trunks.js`,
      `abilities/trunks.js`). A steep rock face is ground and stays in `data/digging.js`, the fall of rock in the mine goes
      with the places; `tests/stones.test.js` watches that no other file asks for one by name

Places and story:

- [x] Relics and what one reads (`relic.js`, `relics/`: 48 finds and 27 supplies, their texts under `relics` in `lang/`)
- [x] Kinds of places: 15 classes in `sites/` (`site.js`, `abilities/site-room.js`): cave, mine, temple, village, ship and
      others. Where each lies stays in `data/world.js`; `tests/sites.test.js` watches that no other file asks for one by name
- [x] What moves there (`fixture.js`, `fixtures/`): both gates, the fall of rock, the lorry. Doors are pieces of a base already
      (`Swings`). The balloon is there once and its cloth is shaped to its scene file: it stays in `balloon.js`, the place says
      `HangsInTree`. `tests/fixtures.test.js` watches that no other file asks for one by name
- [x] Discoveries and the aim of the game (`goal.js`, `goals/`): 23 tasks of the logbook, the aim (`WinsAtDawn`), nine
      milestones. The sights are in `data/world.js` with their sign on the map; `tests/goals.test.js` watches the names

No classes of this kind, these are the engine: ground, water, weather, light, sky, sound, camera, moving and
climbing, the player, menus, multiplayer connection.

### 2. The world as a file, every thing with a fixed name

Done with steps 1 and 3 of "The island as a file" below; the ground follows with step 2.

### 3. One place for ground and obstacles

- [ ] Terrain, caves, crags, pits, huts, wrecks and stones are asked one by one
      (`standingHeight`, `resolve`, `collide`...). Behind one interface, everything registers its
      shape there. A physics engine then goes behind it instead of everywhere.

### 4. A fixed step for the game logic

- [ ] The logic runs with the picture and slows down below 20 pictures a second. Run it in fixed
      steps and draw in between; tests can then play whole days without graphics.

### 5. Every change of the world through one way

- [ ] Felling, building, digging, storing as commands: single player applies them at once,
      multiplayer sends them, saving and undo read them. See "Refactor prerequisites" of the
      multiplayer plan.

### So that others find their way

- [ ] Types for every parameter and every look into a list, file by file, the small ones first:
      `tools/types.js` counts what is left (9,979 places). Three.js itself is still `any`; with the
      types of `@types/three` the check would see far more.
- [ ] `RiverSystem.info` in `terrain-model.js` takes the length of the wrong stretch for the steepness of a
      river. Correcting it moves the river beds, so it needs a way to carry over old saves.
- [ ] Common names from game development where we have our own: entity, component, system, scene,
      asset. Rename when a file is worked on anyway, not all at once.
- [ ] Folders by subject once the above is there (`engine/`, `world/`, `entities/`, `ui/`) in place of
      180 files side by side.
- [ ] `docs/architecture.md`: one page with a drawing of the parts, how a picture comes about, and
      "how to add a thing".

### Numbers with a name

Many rules are bare numbers in formulas. `tools/numbers.js` counts them (14,481 in 220 files at the start) and lets no
file get more. The game must not change on the way: compare old and new with the same random numbers.

- [x] The check itself, part of the checks on every push.
- [x] Weather and sea life: `data/weather.js`, `data/sea-life.js`.
- [x] How the player walks, jumps, swims, crouches, slides and climbs: `data/movement.js`, `data/climbing.js`.
- [x] Mud and bog, camera, butterflies and frogs: `data/soft-ground.js`, `data/camera.js`, `data/small-animals.js`
      (tall grass and songbirds already had theirs in their classes).
- [x] Felled trees and storms, trenches and dams, the balloon in the wind: `data/felling.js`, `data/trenches.js`,
      `data/balloon.js`.

Still open, 12,294 bare numbers as of 30 December 2026, counted afresh (`tools/numbers.json` has every file). Next in line are
sounds, hunting and the forest between the listed trees.

- [ ] Rules of the game as data, about 1,900 in 40 files: sounds (`game-sound` 153), forest (`forest-streaming` 119), hunting
      (`hunting-actions` 107), digging (`pit-work` 104), fields (`field-work` 92), schools of fish (`sea-life` 91), river courses
      (89), climbing gear (`tree-gear` 85), climbing, weather, branches of felled trees (`felling-litter` 73), fishing, fruit, old
      trunks (`deadwood` 51), chopping, building, resting.
- [ ] Planting that still runs, about 500: `tree-planting` 310, `stone-planting` 60, colours of the ground in `island-ground` 192.
- [ ] Classes of things, animals and places, 639 in 30 files: `abilities/`, `animals/`, `entities/`, `wilds/`,
      `pieces/`: amounts into their `settings`, above all how animals walk, swim, roam and swarm. Most: abilities/walks 80,
      abilities/swims 78, abilities/swarms 69, abilities/roams 67, abilities/piles 50.
- [ ] Looks, about 2,400: waterfall, ground cover, crags, lava, light and sky (`atmosphere.js`), water, sea rocks, old paths. Most:
      ground-cover 336, waterfall 330, sea-rocks 170, lava-contact 159, old-paths 149, vine-rocks 142, atmosphere 138, meadow 124.
- [ ] Movements of the figure, 982 in 6 files: as animations in its model file, to be edited in Blender. A project of
      its own. Most: player-animation 753, climb-holds 100, ledge-pull 41, aim-view 37, player-model 29, work-moves
      22.
- [ ] Shapes still drawn in the code, 2,448 in 9 files: see which of them the game still builds itself; those become
      files, the rest goes to the tools. Most: nature-models 827, place-parts 568, pit-model 314, wreck-model 258,
      interiors 193, building-models 86, campfire-model 86, planted-models 86.
- [ ] Map and logbook, 817 in 2 files: the drawn map: strokes, hatching, signs, as data or named constants (paper-map 748,
      minimap 69). The small map changes anyway, see "Tidy up the screen on the desktop".
- [ ] The rest, about 2,600: panels, camera and figure, multiplayer, saves, drawing (game-app 134,
      butterfly-meadows 123, instancing 88, places 79, core 76, ...). Mostly lengths of time,
      sizes on the screen and tolerances: a named constant where the file is worked on anyway.

The numbers in shaders are not counted. What came with the calculated island is gone (next section); the colours of the
ground, the meadow and the forest between the listed trees stay in use and get names like everything else.

### Take out how the island was calculated

The island is what its pictures and lists say (`assets/islands/home/`). The code that once calculated it from a plan is
gone since 30 December 2026. Measured the day before while the game loads: about 950 of the 1,744 bare numbers and 2,250 lines in
these 11 files did not run any more.

- [x] Decided: it goes. The island can then only be changed by its pictures and lists; `tools/island-maps.js --calculate` and
      `tools/plant-island.js` go too, and a second island would have to be painted and planted from nothing. The old code
      stays in the history of git.
- [x] The tests stand on the real map (`theIsland()` in `tests/island.js`). What only tests the calculation is in
      `tests/calculated-island.test.js` and goes with it, as do two lines about other sizes in `tests/island-maps.test.js`.
- [x] Planting by rules: trees, stones, reeds, piles and crags only come from the list. Gone with it: `tools/plant-island.js`,
      the abilities that said where piles lie, and what only they read in `data/planting.js`, `data/finds.js` and
      `data/world.js`. The island is exactly the same as before.
- [x] Ground by rules: forest, tall grass, mud, morass, bog, gravel and snow only come from the pictures. What stays is
      `Soil.usual` with its numbers in `data/planting.js`: the colours of the ground go by height, slope and water, and where the
      pictures want something else they need to know what such a colour stands for.
- [x] Terrain from the plan: relief, coast, river paths and heights in `terrain-model.js`, `terrain-erosion.js`, the shaping of
      the ground by places, `--calculate` in `tools/island-maps.js`, what only they read in `data/world.js`, and the other
      sizes of the island (`GameConfig`). A place without a spot in `spots.js` is an error now.
- [x] After every step the island has to be exactly the same: compare heights, colours and everything planted with before.
- [x] README, `CLAUDE.md` and the heads of the files: no word of calculating the island any more.

Found by the tests on the real map:

- [x] The Westbach (-1327 / 559) flows into the Westfluss 0.9 m below its water: let a stream rise to the river it joins (`water-ways.js`).
- [x] The ford of the Seeabfluss at -693 / 1545 lies 15 m beside the river since the rivers find their own way (`island.js`).

### Beautiful light

- [x] Stronger colours, warm sun and cool shade, leaves that glow against the sun, woods that are not black by day (`data/light.js`).
- [x] Beams of light between the trunks (`wood-beams.js`), with a line of their own on the measuring plate.
- [ ] Measure them in a dense wood on a real graphics card.
- [ ] Denser ground close to the player: ferns, herbs and moss in the woods. Measure too.

### Speed

- [ ] Measure WebGL against WebGPU on the real graphics card, then keep one as the main way.
- [ ] Parts of trees that share a material in one draw call (about 170 calls, 11 to 17 materials).
- [ ] Measure what growing forest chunks costs while walking; if it is much, do it in a worker.

Not planned: rewriting in TypeScript, another engine, a framework.

### Tests

- [ ] Extend the tests in `tests/` (run `node --test`) and move game rules still in `game-app.js`,
      such as the win condition, into `core.js`.

## World and objects as data

Goal: the engine reads files, the game is in the files. Objects as glTF, which
Blender and others can edit; the hand-made part of the world as JSON; grass, forest,
water and shaders stay rules, with their numbers as data.

- [x] Items, tools, recipes, buildings (classes in `assets/js/items/`, `tools/`, `entities/`) and texts (`assets/js/lang/`).
- [x] The plan of the island and its places: `assets/js/data/world.js`.
- [x] Models from `.glb` files (`assets/models/`, `model-store.js`): bed, chest,
      cabinet, well and workshops. Flames, smoke and light sit on named points in the
      file.
- [x] Tools in the hand, fruit and finds as files (`assets/models/tools`, `food`, `finds`).
- [x] Campfire, cooking gear, old hut and house, mat, fish trap and the pieces of a base as files.
- [x] A more lifelike figure, in clothes of the 19th century (Microsoft Rocketbox).
- [ ] Animals, with their skeleton, once somebody draws better ones.
- [x] Caves, mines and the settlement of the miners as scene files (`assets/scenes/`, `place-scenes.js`): one
      object each, properties for finds, obstacles, paintings,
      solid boxes, signs, shrubs, veins of ore and what is only there until something has happened.
- [x] Props (`assets/models/props`): barrel, crate, lorry, lantern, pickaxe and hull stand in one file, scenes refer
      to them. The stranded boats and the lighthouse are files.
- [x] The same for temples, village, ships, flotsam, balloon and the relics in the woods, gates and
      moving parts included. Every place of the island is a file now.
- [x] Trees and rocks: their basic shapes as files (`assets/models/nature`); bark, leaves and wind stay with the engine.
- [x] Undergrowth, reeds, crops, mushrooms, deadwood, fish, crab, shells, frog, butterfly: files.
- [x] Animals with bones and the figure (`assets/models/animals`, `figure`).
- [x] Sea stacks, sea arch and stone circle (`nature/sea-*`, `stonecircle`).
- [x] Songbirds, ladders, climbing ropes and the logs of the bridges (`animals/songbird`, `parts`).
- [x] The shape for the distance is in the same file as the model (shape key `far`): places, ships, balloon,
      animals, figure, rocks in the sea, crowns.
- [x] Roofs, gables, ridges, posts, skirting and steps of a base (`building`), cut and repeated by the game.
- [x] All models out of the code, see the list below.
- [x] The shape of the caves (`data/caves.js`), what grows on the ground (`data/meadow.js`) and the kinds of trees (now classes in `wilds/`) as data.
- [x] How dense the woods, tall grass, reeds and stones are (`data/planting.js`).
- [x] What can be gathered on land and fallen trees (`data/finds.js`).
- [x] Finds at the sea (`data/finds.js`), the animals and where they live (`data/animals.js`).
- [x] Hunting (`data/hunting.js`), fishing, worms and traps (`data/fishing.js`), the songbirds, where mushrooms and palms grow.
- [x] Age, wood and bark of trees, planted fruit (`data/forestry.js`), pits, water, clay and mining (`data/digging.js`), the day, needs and sleep (`data/needs.js`).
- [x] The ground as a height map, see "The island as a file" below.

### Everything drawn, and whether it is a file yet

What must fit its place becomes pieces in files that the game puts together. Tick off what is
done; whatever new is drawn begins as a file and belongs in the first list.

In files:

- [x] Tools, food, finds, cooking gear, props
- [x] Furniture, workshops, old hut and house, campfire (logs and stones), fish trap
- [x] Pieces of a base: floors, walls, doors, windows, stairs, roofs, gables, posts, skirting, steps
- [x] Places: caves (furniture), mine, settlement, temples, village, ships, balloon, lighthouse, relics, stone circle
- [x] Animals, the figure
- [x] Flowers, mushrooms, ferns, reeds, crops, water plants
- [x] Trees close by: trunks, limbs, crowns, roots, fronds, shrubs, old trunks and branches on the ground
- [x] Loose rock: scree, rocks, boulders for the hammer and their rubble (`nature/rock`, `nature/boulder-*`)
- [x] Rocks in and by the sea: stacks, arch, reefs, blocks on the beach (`nature/sea-*`)
- [x] Rock arches in the mountains (`nature/arch-*`), what stops people is measured from the shape
- [x] Tall rocks with vines (`nature/vine-rock-*`, vines from the pieces in `parts/ivy`), climbing is measured from the shape
- [x] Crags on the mountain sides (`nature/crag-*`), one object for every block
- [x] The great cliff at the sea with its shrubs (`scenes/cliff`)
- [x] Distant islands with woods, stacks and foam (`horizon`)
- [x] Coals and bed of embers in the campfire (`parts/embers`)
- [x] Planted seedling (`plants/seedling`), clods and torn roots of a pit (`parts/soil`)
- [x] Felled trees: cut faces, torn wood, the patch without bark, the notch (`parts/cuts`)
- [x] Wood chips, leaves and twigs that lie about (`parts/litter`)
- [x] Cracks of a boulder (`parts/cracks`)
- [x] Stones of the old paths: flags, steps, kerbs, rubble, waymarks (`parts/path-stones`)
- [x] Trunks, limbs and reeds further away, as the key `far` of their files
- [x] Key `far` for the pieces of a base. Furniture and workshops have none: tried, it left
      out only a fifth of their triangles, and few stand about

Stays in the code, because it follows the ground, is dug while playing or is no object: terrain,
rock of the caves, paths in the ground, pits and trenches, fields, sea, lakes, rivers, waterfalls, lava,
foam, fire, smoke, flying chips and sparks, light, weather, sky, tracks, marks for aiming and building.

### Textures as files

Decided, not started. Goal: every picture somebody could paint is an image file in
`assets/textures`, to be opened and replaced with any paint program. As with the models a
packed file is made from them (commit hook), so that the game still runs from `file://`.

- [ ] Photo textures first: they are finished pictures already, but sit as text in
      `photo-textures.js`. One image for colour and one for height each: meadow, litter, sand,
      gravel, rock, barks, wood, clay, thatch, soil, iron, cloth, mud, the sheet of leaves.
      Nothing changes to the eye. `tools/bake-photo-textures.py` then writes the images.
- [ ] Then the patterns painted by the code, one by one: reliefs and cave paintings, fur, birch
      bark, distant islands and others. Save each once as an image and load it. Check
      which are only a substitute for missing photos and can go.

Stays in the code, because it follows the island or the game: foam and light on the water, the
depth map of the sea, the light around the rocks, name signs of other players.

### The island as a file

Under way. One folder per island, with pictures, lists and a small file that says how
large everything is; there is no common file format for a whole world, but one for each part. So
whoever makes a mod can also paint an island of their own. The ground is a height map, not a
Blender file: walking, digging and water need the even grid, and caves and overhangs are models
already (crags, cliff). What the player digs is saved as the difference to the map, in cm, already today
(`trenches.js`); that stays, the game never writes to the map itself. The cells are saved by their
number in the grid, so the grid has to keep its size or old saves are carried over. In this order:

- [x] 1. Saves by position (`place-names.js`, save version 12): felled trees, stones, piles, reeds, apples, coconuts,
      ladders and sights are named by where they stand. Games from before still have numbers and need
      no carrying over: with the first change of the planting `SAME_WORLD` becomes 12, and they lose only
      what they note about single things. Players send each other numbers, they have the same island.
- [x] 2. The ground as a height map: `assets/islands/home/ground.png`, grey with 16 bit, 705 x 705
      points, a centimetre each grey (`island-maps.js`, `tools/island-maps.js`). It is the finished ground, with
      banks mended and places levelled; `spots.js` beside it says where the places stand.
- [x] 3. The planting: every tree, stone, reed and pile in a list with place, size and seed
      (`assets/islands/home/planting.js`, `planter.js`), a script and not JSON because of `file://`. The rules that found the
      places are gone.
- [x] 3b. How dense the forest and the fields of tall grass are as grey pictures with 8 bit: `forest.png`,
      `tall-grass.png` (`plant-cover.js`, `tools/island-maps.js`). Ordinary grass follows from what the ground is
      made of and comes with step 4. Still rules: stones in the river beds, sea rocks, mushrooms and flowers.
- [x] 4. What the ground is made of as pictures: `soil.png` (red sand and stones, green grass, blue gravel),
      `wet.png` (red mud, green morass, blue bog) and `snow.png` (`soil.js`, `soft-ground.js`). The tint of the ground
      (lush, dry, moss, basalt) stays a rule and goes along with what is painted; bare rock follows from the slope.
- [x] 5. Coast, trails and sights as lines and points in metres that can be edited:
      `island.js` (`island-coast.js`), the places of caves and ruins in `spots.js`.
- [x] 6. Rivers and lakes from the ground: only the sea level and the springs are set, the water takes the lowest way and
      fills hollows (`water-ways.js`).
- [ ] The coast from the ground and the sea level, instead of a line of its own.
- [ ] A tool that turns the height map into a mesh for Blender and back, with trails and coast as curves.

## Tidy up the screen on the desktop (noted 2026-12-30)

- [x] Compass, way to the waypoint and small map are one round thing: the map inside, around it a leather ring with
      the four directions and a small arrow to the waypoint, north always on top. Chosen from four mock-ups. The distance is gone.
- [x] Places for the rest: bars top left, map and clock top right, building, bag and logbook left of the belt. The buttons for
      settings and help are gone; Esc opens the settings when nothing else is open. Touch screens keep the gear, they have no Esc.
- [ ] Phones and narrow screens have the ring as well, small and in the left column. A tidy-up of their own is still open.

## Option: one flow model for water and lava

Not decided. An idea for later, worth it if digging, damming and watering are to be
an important part of the game; not worth it only to have less code.

Goal: rivers, trenches and lava follow one calculation with real amounts. The ground is
divided into small cells, each knows how much liquid stands on it, and it runs to the lower
neighbour. Nothing comes from nowhere: forks, ponds, backwater and overflow follow by themselves.

What is wrong today:

- Rivers (`river-courses.js`): a new course is the lowest way, searched once, and its
  share of the water is estimated. In a hollow without a way out it seeps away
  instead of making a lake.
- Trenches (`trenches.js`): every point fills up to a computed level from a spring that
  never runs out. A trench takes nothing from the river unless it counts as a new course.
- Lava (`volcano-lava.js`): the lake and both streams are fixed at the start. Trenches
  and dams do not turn them, and in water they only steam.

What the player would get:

- Ponds and reservoirs that fill and spill over; water shared out by the width of a
  trench; dams that flood the banks and send a wave when they break; puddles left behind.
- Lava led around a house or forest, and new rock where it meets water.
- Easier afterwards, each still work of its own: rain that swells streams and fills
  pits, sluices and water wheels, eruptions with new streams, a current that carries driftwood.
- No change for untouched rivers, the sea and waterfalls, and no gain in speed.

Suggested order:

- [ ] Prototype with water only: ponds, sharing out and dams. Measure the frame rate and see
      whether it is fun before going on.
- [ ] Compute only around trenches, dams and new courses, until the water is at rest.
- [ ] Keep the queries (`waterLevelAt`, `waterDepthAt`; about 30 files use water queries)
      as they are and change only what is behind them.
- [ ] Draw open water surfaces: rivers are ribbons along a line today, and waterfalls
      have to go on working.
- [ ] Save the water levels, and let the host compute them in multiplayer. Today both follow
      from the dug and heaped earth alone, so older saves need a way over.
- [ ] Lava on the same model: thick, cooling, turning to rock, at once in water.

Effect on the code: most of `river-courses.js`, the water part of `trenches.js` and the
filling and way finding in `volcano-lava.js` could go. New are the model, choosing the
active areas, drawing, saving and syncing, so there are fewer special rules but hardly fewer
lines. Looks, waterfalls, heat, fire, steam and the washing out of beds keep their own code.

Open question: if untouched rivers stay as they are, there are two systems with a seam
between them, the likeliest place for bugs. Taking the natural rivers from the model too
is cleaner, but costs more computing and they have to be tuned anew to look as good.

A physics engine does not help here, it moves solid bodies.

## Gothic-style graphics pass

Goal: raise the visual quality toward a Gothic 3-like landscape impression while
keeping the game lightweight, procedural, playable in the browser, and smooth on
desktop and mobile. Three.js remains the rendering foundation; the main work is
assets, materials, lighting, vegetation, and performance optimization.

### Suggested order

1. Done (`atmosphere.js`): light and atmosphere.
2. Partly done (`nature-models.js`): procedural PBR-style rock/cliff surface
   with mineral albedo, height/slope relief, roughness variation, moss and
   lichen. Photo scans (`photo-scans.js`) now give ground, rock, bark,
   leaves, needles, ferns, flowers, reeds, palms and buildings their detail;
   tools in the hand, fur and fruit are still painted.
3. Done (`nature-models.js`): trees with leaf cards and flat distant crowns,
   rocks and cliffs.
4. Done (`ground-cover.js`): ground textures with relief, grass blades and
   reeds. Flowers, ferns and
   forest-floor plants (`assets/models/plants`) are real geometry too.

### Assets and materials

- [ ] Generate higher-quality PBR texture sets for cliffs, rock, forest floor,
      meadow, sand, bark, wood, stone, and roofs, including normal, roughness,
      and height information where useful.
- [x] Improve terrain shading so cliffs, paths, meadows, beaches, and forest
      floor blend naturally without visible texture repetition.
- [ ] Create more tree and plant variants with coherent LOD stages, branches,
      leaf/needle textures, and wind movement.
- [x] Real grass blades that follow the ground color, bend in the wind and
      give way to the player (`ground-cover.js`).
- [x] Flowers, ferns, bushes, seed grass, mushrooms and fallen twigs as real
      geometry (`assets/models/plants`).
- [x] Sea life at life size (fish schools, crabs, starfish, shells),
      fishing rod with visible-fish bite chance, diving with breath and
      seabed search (`sea-life.js`).
- [x] Coconuts only under palm crowns, loose wood beside trees in the
      forest, five pickable mushroom varieties in dense forest only
      (fly agaric poisonous, never food) and pickable meadow flowers
      (`forage.js`).
- [ ] Places worth exploring: Maya/Inca style ruins and temples, hidden caves,
      an abandoned mine, a shipwreck in the sea, an abandoned South Sea fishing
      village with piers, relics of the old people and of later settlers.
- [ ] A real sea cliff on one side with caves people once lived in.
- [x] More tree variations (`tree-species.js`).
- [x] Large boulders overgrown with vines that can be climbed safely
      (`vine-rocks.js`).
- [x] Crags with cracks, ledges and overhangs on the mountain sides, dwarf pines
      and fallen blocks (`crags.js`).
- [ ] Measure the mountains with their crags on a real GPU.
- [x] Climbing on bare rock faces, with a high risk of falling and losing
      health (`climbing.js`).
- [x] Climbing trees with the empty hand, choice of actions with G,
      ripe coconuts in the palm crowns (`palm-nuts.js`).
- [x] Old mossy trunks in the forest, storms that bring down trees and palms
      by wind and lightning (`deadwood.js`).
- [x] Peaceful animals in the forest, sharks in the sea.
- [ ] Add decorative stumps and small rocks to the undergrowth.
- [ ] Measure the tree blending on real GPUs: the mid model costs about 40 %
      more triangles at a forest edge on high quality.
- [x] Palms with real leaflets, leaf-scar bark and coconut bunches, life-size
      things to gather, dug pits, and felled trees that stay on the ground.
- [ ] Measure palm groves on real GPUs: about 45 % more triangles at the
      starting beach than before (forests need about 30 % fewer).
- [ ] Improve rock, cliff, ruin, hut, house, well, campfire, and tool models.
- [x] Sky, clouds, haze, water reflection, sunlight, tone mapping, color
      grading, ambient occlusion, sun shafts and bloom (`atmosphere.js`).
- [x] All trees cast shadows within 76 m at every quality level; farther away the
      forest floor is shaded by its density.
- [x] Pixel budget of 3 million, cheaper smoothing on dense screens, ground and sky
      drawn last, and a governor that also copes with screens locked to 30 or 60.
- [x] Eroded terrain with bays, sea stacks, arches, reefs and shallow-water
      colors (`sea-rocks.js`).
- [x] Stony beaches: rocks and stones of all sizes in the list, loose ones around the player (`shingle.js`), gravel in `soil.png`.
- [ ] Measure the stony beaches with WebGPU on a real GPU.
- [ ] Measure the finer terrain mesh and the sea rocks on a real GPU.
- [x] Birches with layered white bark, thin limbs and airy foliage of their own.
- [x] Birches as whole trees from a file (`whole-trees.js`), made from the pack of LOLIPOP (CC BY 4.0).
- [x] Felling and climbing birches: boughs of their own on the ground, the bare patch follows the trunk, hands and feet feel the bark.
- [x] Climbing birches one goes around the thick limbs (`climb-way.js`).
- [ ] The same for the other trees, whose limbs are put together from parts.
- [x] Birches measured in a dense grove at -172/-1000 (3779 × 2014, WebGPU, high): 56 pictures per second, a whole picture 26.1 ms, trees
      3.6 ms, 2.2 of it on the processor. Not compared with the old birches there.
- [x] Reeds can be cut with the knife; a woven mat that can be carried along.
- [x] One dialog at a time, close buttons that cover nothing, tidy HUD on phones.
- [x] Denser forest: undergrowth, shaded floor, looser crowns, bark that keeps
      its size on thick trunks; pixels drop before quality to hold 60 fps.
- [x] Sea and lake beds of their own, with eelgrass, kelp and pondweed.
- [x] Stones, stumps and lying trunks can be jumped onto.
- [x] Modular building: snapping pieces in three materials, storeys, stairs, doors.
- [x] After fainting, wake up in a modular house too, not only in a hut.
- [ ] Rebuild only the changed part of a big base (about 30 ms per placed piece at
      144 pieces).
- [x] Waterfalls of separate strands, drops and drifting mist, rapids as steps
      between stones, and one depth-aware shader for sea, lakes and rivers.
- [ ] Soften the stepped look of the long chute into the valley lake from afar
      and the straight edges of the sea foam on some beaches.
- [ ] Measure the denser forest, the waterfalls and the underwater view on real GPUs.
- [x] Reeds with leaves and cattails, in belts along the lakes and calm rivers.
- [x] Trenches dug with the shovel fill with water from rivers and lakes (`trenches.js`).
- [x] Let a river itself take a new course through a trench, and its old bed run dry
      (`river-courses.js`).
- [x] Fields of tall grass that can be mown and grow back.
- [x] Gravel, mud, morass and bog with their own plants; the feet sink in
      (`soft-ground.js`).
- [ ] Animals keep out of the bog; measure the new ground on real GPUs.
- [x] Sickle and machete for the tall grass (see `TallGrass.TOOLS`).
- [x] Tall grass slows the player and forbids sprinting; mown paths are free.
- [x] Furnace (Schmelzofen) firing bricks from clay with wood or coal;
      bricks are the building material of stone-tier foundations and walls.
- [x] Charcoal kiln (Köhlerei) carbonising wood into charcoal, and a forge
      (Schmiede) smelting iron/copper ore into bars and forging metal parts
      for stone-tier doors, floors and stairs.
- [x] Farming: till with the hoe, sow grain, harvest with the scythe; wild grain on
      meadows and grain in old jars.
- [x] Smokehouse (Räucherofen): smoke fish, meat and crab over wood or
      charcoal; smoked food is far more filling than raw and keeps in a cabinet.
- [x] Grain is ground to flour and baked to bread at the campfire.
- [ ] Rain speeds up the growth of grain.
- [x] Hunting with a thrown spear (and the bow), butchering and roasting meat.
- [ ] Hides and leather from hunted animals.
- [x] Crouching, sneaking, lying down and crawling.
- [x] Eight kinds of fruit and nut trees, each with its own shape (`fruit-trees.js`).
- [ ] Fruit by season: blossom in spring, ripe in summer and autumn.
- [x] Large rocks carry where their real surface is; higher ones are pulled up.
- [ ] Hay as an item.
- [ ] Measure the grass cost on a real GPU and on phones.
- [ ] Measure the post-processing cost on a real GPU and on phones.
- [x] New player character with skinned body, clothing and hand tools
      (`player-model.js`).
- [x] Player animations: gait by speed, both hands on axe and shovel, feet on
      slopes, sitting down, soft transitions (`player-animation.js`).
- [x] Weather with rain, fog, wind and thunderstorms (`weather.js`).
- [x] Gusts of a thunderstorm slow, push and shove the player; forest and huts
      shelter. First thunderstorm on the second afternoon.
- [ ] Let the weather matter: fires in the rain, rain water, cold when wet.
- [ ] Add or improve inventory, tool, and building icons if they support the
      overall visual quality.

### Performance and quality settings

- [ ] Keep instancing, chunk streaming, LOD, impostors, texture atlases, and
      culling central to the dense-forest rendering.
- [ ] Add desktop/mobile quality settings for view distance, shadows, grass
      density, vegetation density, texture resolution, and post-processing.
- [ ] Measure frame time and memory use in dense forest, at cliffs, near
      water, and in built-up areas before and after the graphics pass.
- [ ] Verify that higher visual quality does not break grounding, collision,
      tree felling, building placement, swimming depth, autosave, or mobile
      controls.

- [ ] Reduce GPU load: about 1.3-2.5 million triangles (including shadows) and
      180-690 draw calls per frame on the normal island at high quality.
- [x] Loose stones have three shapes by distance and size (`stones` in `data/display.js`); all had
      2,880 triangles up to 330 m: 6.4 -> 2.4 million triangles in a whole picture at -444/-575.
- [x] The limit of three million pixels also holds on large screens without fine points
      (4K full screen drew 7.6 million on high).
- [x] Snow edges without blocky lines, lava without black dots from afar, no slivers of folded trees; WebGPU
  culls each level of detail to its own distance; a case for the smoothing of edges on the plate.
- [x] Big crowns have flat stand-ins from afar like all others (540 -> 8 triangles).
- [x] Measured at -148/-648 (4K, WebGPU): trees 1.5 ms, rocks and small plants 3.0 ms, 2.4 of it on the card. Those are now sifted one
      by one like trees: about 750,000 triangles there, less than half of them in view. Smoothing of edges costs 2.4 ms.
- [ ] Measure rocks and small plants again with that. Crag walls are drawn whole up to 170 m (5,488 triangles each); fewer
      corners show at once, and hardly any lie hidden inside.
- [ ] WebGPU: smoothing always takes 4 samples per pixel; try something cheaper on 4K and
      measure on the real card.
- [x] Measured on 4K, WebGPU, high (two different places): 24 -> 52 pictures per second, a whole picture 64.7 -> 25.6 ms,
      trees, plants and rocks 20.3 -> 6.0 ms, post-processing 8.2 -> 1.5 ms. Drawn with half the width.
- [x] A picture drawn with fewer pixels is sharpened more and its distance no longer softened on top
      (`enlarged` in `data/display.js`).
- [ ] Give time that is saved back to the pixels: 4K now runs at 2373 x 1264, the limit of 3 million pixels, with 56 pictures per second.
- [x] Forest chunks grow one per frame while walking, and regrowth rebuilds
      only the chunks it concerns.

#### Performance audit findings

Done and measured (draw calls and triangles of one frame, old -> new; the
pictures stayed the same):

- [x] Deep in a cave the outside world is not drawn unless the mouth or a
      window is in the picture (`CaveField.exitsFrom`, `outsideUnseen()`):
      pool cave 535 -> 36 calls, mine 561 -> 22.
- [x] The shadow map is not redrawn at night, deep in caves, and only every
      third frame under a closed cover (`Atmosphere.updateShadow`): night
      612 -> 458 calls. `sun.castShadow` stays on, because switching it would
      compile every material again at dusk.
- [x] The far plane ends where water or haze has swallowed everything
      (`Atmosphere.sightRange`): under water 731 -> 99 calls.
- [x] Animals, forage and shells are culled, every distant island has a mesh of
      its own; shells and the jars in cabinets cast no shadows.
- [x] AO blur at half resolution in four taps, plus one tap in the final pass
      (was 16 per pixel, same result); no sun shafts under a closed cover;
      cheaper cloud shading; no multisampling of the canvas itself unless the
      game starts with `?graphics=low`.
- [x] No `backdrop-filter` on permanent HUD plates, only on open dialogs.
- [x] Chunk geometries share their vertices (`sharedGeometry`), `pickView()`
      uploads only changes, `refreshLocalGround()` is spread over frames.
- [x] Volcano smoke and embers move in the vertex shader; active set for
      boulders, `regrowNodes()` twice a second, HUD writes only on change.
- [x] The picture rests behind the restart dialog.

- [x] Standing things are drawn into the shadow map in four shares, one per
      picture (`SunShadow`): 1.62-1.97 instead of 2.03-2.51 million triangles
      in a whole picture at medium quality, same picture.

Open:

- [ ] Read the result of `?perf=1` (key P) on the slow Mac and work on the
      dearest part next.
- [ ] Reduce `discard` in `addTreeFade()` so opaque trees outside the blend
      bands keep early-Z. Needs separate materials (more draw calls): measure
      on a real phone GPU first.
- [ ] Evaluate `samples: 4/2` MSAA on the `HalfFloatType` target on a real GPU.
- [ ] Tighter leaf cards: even near to far, cut leaves are shaded about twice
      per pixel in the forest at high quality.

How often each pixel is shaded (three places, discarded leaf pixels not
counted), before that: 1.3-2.1 times on low, 1.7-2.9 on high. The ground covers about half
of the picture. So hidden surfaces are not the main cost outside the forest;
the number of pixels and the work for each one are.

Done or settled later:

- [x] Upscaling (`upscale.js`): 60 % of the pixels on medium, 36-60 % on low
      (large screens), then enlarged along the edges. Software renderer:
      22-27 % less time on medium.
- [x] Near before far (`draw-order.js`) and crags after the ground, which hides
      most of them: pixels shaded 2.9 -> 1.9 times at the crags, 2.9 -> 2.6 in
      the forest (high quality), same picture, 7-26 % less time. Sorting the
      leaves within a crown gained only 1 % and is not used.
- [x] Large map and end screens draw at most about 30 pictures a second. The
      simulation is left alone (0.9 ms per frame on the start screen), and so is the start
      screen, because there the frame governor finds the right quality.
- [x] The finest rock grain is not sampled where a pixel covers much of a
      tile: 2-5 % less time in the software renderer. Skipping weak triplanar
      directions with `textureGrad` was slower there and is not used.
- [x] Ground sets send only the used part of their buffers to the GPU. The
      buffers stay as large as before: 3 to 4 MB
      in total is not worth more code.
- [x] A changed base reuses the vertex arrays of unchanged pieces: about
      2.4 ms instead of 10 ms for 113 pieces.
- [x] Occlusion culling behind hills: tried with a terrain skyline and dropped.
      It saved 2-3 % of the draw calls and triangles on average over 16 places
      (12 % at best) and cost about 0.45 ms per frame with a moving camera.

### Visual rules to preserve

- [ ] Use only the realistic tree design; do not reintroduce old trees with
      shifted or floating crowns.
- [ ] Every visible tree must be complete, with trunk, branches, and crown
      seated at the trunk end at near, medium, and far distances.
- [ ] Trees occluding the player fade semi-transparent; non-occluding trees
      remain opaque.
- [ ] Fruit keeps its size even though normal and giant trees are
      larger.
- [ ] Tree trunks, especially the base/root flare, stay about 20% slimmer
      than the earlier bulky version.
- [ ] The in-game UI is German and English (`assets/js/lang/`); code,
      identifiers, URL parameters, comments, documentation, and commit
      messages are always English.

### WebGPU

In progress, chosen in the settings or with `?renderer=webgpu`; status and next steps are in
`docs/webgpu.md`. WebGPU replaces WebGL as the way to
the graphics card; the game itself stays JavaScript and Three.js
(`WebGPURenderer`).

Advantages:

- The graphics card can decide itself what is visible (compute shaders and
  indirect drawing): trees and rocks behind hills or other trees are left out
  without asking the CPU. Hidden today, depending on the place: about a quarter
  to half of the triangles.
- Far less CPU work per draw call, so more separate objects are affordable.
- Compute shaders for grass, rain, smoke, water and animals in large numbers.
- Better building blocks for light and upscaling over several frames.

Against it:

- Our own shaders are GLSL patches of Three.js materials. They are translated
  while the game starts, which takes time and has to keep up with Three.js.
- The expected gain is small while pixels are the limit: a frame takes about
  8 ms of CPU out of 40 ms on the slow Mac, and shading a pixel costs the same.
- Older browsers and devices still need the WebGL fallback, so both have to be
  tested.

- [x] All of the game on WebGPU, trees left out by the graphics card.
- [ ] Measure on the slow Mac: WebGL against WebGPU with the plate (Shift + P),
      then decide whether it becomes the default.

### Gaussian splats

Decision: do not implement the game itself in Gaussian splats. The island is
procedural, so there is no captured source material; baked lighting conflicts
with the day/night cycle and campfires; collision, building and felling would
still need polygons; and sorting, overdraw and file size are costly, especially
on mobile.

- [ ] Optional later experiment: splats or point clouds only for far scenery
      that is never reached. Compare with impostors first, which are likely
      cheaper and work with dynamic light. Nearby interactive trees stay
      polygon models.

## Multiplayer co-op plan

A PeerJS peer-to-peer prototype is built (room code `INSEL-XXXX`, host
authoritative in the browser, 2-4 players hard limit, name plates and
random garment tints, 15 Hz state sync, save-derived world deltas,
chat, reconnect retries; see README "Multiplayer (prototype)"). The
plan below remains the direction for a durable server-backed version;
prototype limits to close there: cabinet contents, crafting queues,
animals, respawn timing, TURN relay for strict NAT, host migration.

### Goal

- [ ] Cooperative multiplayer for 2-4 players on one shared island: explore,
      gather, build and survive together. No competitive modes, no public
      matchmaking; rooms are private and joined by invitation.
- [ ] Single player keeps working exactly as today, offline and without an
      account. Multiplayer is an additional mode, never a requirement.

### Why this is feasible here

- The island is the same for everybody, with its terrain,
  forests, places and wildlife habitats, so the world itself never has to be
  transferred, only what players change in it.
- Weather and day/night already derive from game time, so a shared clock
  gives every client the same sky, rain and wind without extra traffic.
- Game rules are increasingly split from presentation (`core.js`,
  `collision.js`, `climbing.js`, `animal.js` and friends are pure
  logic with tests), which is exactly the seam a network layer needs.
- Player counts are tiny (2-4) and the pace is slow, so bandwidth and
  tick-rate demands stay modest; no lag compensation for combat is needed.

### Recommended architecture

- [ ] External WebSocket room server: the static Space cannot host
      WebSockets, so multiplayer needs a small separate service. The game
      page stays static and connects out to it.
- [ ] One authoritative room instance per island session, e.g. a Cloudflare
      Durable Object (one object = one room = one source of truth, with
      built-in storage and hibernating WebSockets). Equivalent single-room
      actors on other platforms are acceptable; the shape matters, not the
      vendor.
- [ ] The server owns the shared world state: clock, changed world objects,
      buildings, cabinet contents, and every random outcome that affects
      more than one player. Clients render and predict their own movement,
      but never decide shared outcomes.
- [ ] Rooms are created on demand and joined via a short room code and an
      invite link carrying that code. The creator starts a new game
      (or continues a saved room); joiners never choose world
      parameters.
- [ ] Protocol/version handshake on connect: client sends protocol version
      and game build; the server rejects or warns on mismatch instead of
      letting incompatible clients corrupt a room. Messages are versioned
      JSON (or a compact binary encoding later) with a documented schema.

### Alternatives considered

- WebRTC peer-to-peer: no game server to run, but still needs a signaling
  service, STUN/TURN for NAT traversal (TURN traffic costs money and is
  needed for a real share of home connections), and a host-authoritative
  model where the session dies or must migrate when the host leaves.
  Rejected as the main path; possible later for LAN-style play.
- Supabase Realtime (broadcast/presence channels): quickest prototype and
  fine for presence and movement, but authority, conflict arbitration and
  durable room persistence would have to be bolted on with database rows
  and row-level security, which fights the design. Acceptable for a
  throwaway movement prototype, not for the real thing.

### Synchronization model

- [ ] Transforms only for players: position, heading, animation state and
      held tool at 10-20 Hz, with client-side interpolation (and slight
      extrapolation) so remote players move smoothly. No terrain, tree or
      animal transforms on the wire beyond what events below describe.
- [ ] Shared clock: server time drives day/night and weather on all
      clients; sleeping advances the shared clock only under the rule
      below.
- [ ] World changes as stable-ID events/deltas: every gatherable, tree,
      rock, building and cabinet gets a stable ID derived from the seed and
      its placement, so "tree X felled", "bush Y picked" or "house Z
      placed at ..." is a small event, not a state dump. Events carry a
      server sequence number; clients apply them in order.
- [ ] Join snapshot: a joining client receives the seed/size, the shared
      clock, the current delta set (all world changes so far), buildings
      and cabinet contents, then live events. Reconnects resume from the
      last acknowledged sequence number when possible.
- [ ] Per-player state stays per-player: inventory, tools, vitals
      (thirst/stamina/health), position and progress are stored per player
      identity, not shared. Only explicitly shared containers (cabinet,
      later maybe chests) are common property.

### Conflict arbitration (server decides)

- [ ] Simultaneous pickup of the same item: first request the server
      accepts wins; the loser gets a denial and the item is gone on their
      screen too.
- [ ] Felling the same tree: one felling process owns the tree; helpers may
      join in only if the rules later allow it, yields are granted once.
- [ ] Cabinet and shared containers: server-serialized take/put operations,
      no client-side merging of inventories.
- [ ] Building placement: server validates position, cost and overlap
      against the authoritative state before the building exists for
      anyone.
- [ ] Sleeping/time skip: only when all online players agree (or are in
      bed), so nobody's day is skipped against their will.
- [ ] Random yields and fishing: rolled on the server (gather amounts,
      coconut drops, bite/catch outcomes) so results are identical for
      everyone and cannot be re-rolled by reconnecting.

### Persistence and identity

- [ ] Room state persists server-side (world deltas, buildings, cabinet,
      clock) so a room survives everyone leaving and can be continued days
      later via its code.
- [ ] Player identity without accounts first: a per-room player token kept
      in the browser, plus a display name. Losing the token means a fresh
      character in that room; real accounts are a later, optional step.
- [ ] Reconnect: automatic rejoin with the token, snapshot or delta catch-up,
      and the player's inventory/vitals restored from the server copy.
- [ ] Single-player saves stay local and untouched; importing a solo island
      into a room (or exporting a room to solo) is a possible later extra,
      not part of the first version.

### Staged roadmap

1. Presence and movement: room server, join by code, see each other walk,
   swim, climb and hold tools; shared clock/weather. No shared world
   changes yet.
2. Shared world actions: stable-ID events for gathering, felling, building,
   cabinet and sleeping, with server arbitration and server-rolled yields.
3. Persistent rooms: durable room state, reconnect, player tokens,
   continue-later rooms, room management (rename, reset, delete).
4. Social and polish: chat, emotes, nameplates, map markers, shared
   wildlife state (animals reacting to any player), and anti-cheat
   hardening (movement sanity checks, rate limits, event validation).

### Refactor prerequisites

- [ ] Event layer in `game-app.js`/`core.js`: route every world-changing
      action (pick up, fell, build, store, sleep, catch) through one
      command/event path that single player applies locally today and
      multiplayer can send to the server tomorrow. This is the same split
      as the `game-app.js` breakup above; do them together.
- [ ] Stable IDs for all interactive world objects, derived deterministically
      from seed and placement, independent of streaming order or chunk
      load state.
- [ ] Keep rules in pure modules with tests; rendering reads state, it does
      not own it.
- [ ] Tests for the protocol schema, conflict cases (double pickup, double
      felling, cabinet race, build overlap), snapshot/delta application
      and reconnect catch-up, in the existing `tests/` style.

### Security, privacy, costs

- [ ] Treat clients as untrusted: server validates every event (distance,
      inventory, costs, cooldowns), rate-limits messages, and caps room
      size and message sizes.
- [ ] Origin checks and TLS (`wss://`) only; room codes are unguessable and
      act as the invitation secret. No personal data beyond display names
      and player tokens; no tracking.
- [ ] Hosting/cost decision is still open: pick the platform (e.g.
      Cloudflare Durable Objects vs. a small VPS) based on idle-room cost,
      storage pricing and operational effort before stage 1 starts. A
      2-4 player room should cost cents, not euros, per month.

## Collision checks (audit 2026-12-27, for discussion)

Crag side collision now asks the drawn stone (`CragField.resolve`), like floor, head
and camera sight already did. The other checks were audited at the same time.
Sound: rock arches and caves (signed distance field from the mesh, `mesh-solid.js`),
vine rocks (radius by angle and height, the same function builds the mesh), circles
and capsules for trees, stones and bushes (`collision.js`), and movement in 0.18 m
steps so no thin wall is jumped over (`player-movement.js`).

Open points, in this order:

- [ ] Long capsules are lost by the grid: a capsule sits only in the cell of its
      middle and `CollisionGrid.near` searches 3x3 cells of 40 m, so at the ends of
      a felled giant (longer than about 80 m) its collider is never found and one
      walks through the trunk. Register a capsule in every cell it crosses, or
      split it.
- [ ] Places are boxes: `boxOf` (`place-scenes.js`) makes an axis-aligned box of
      every mesh of a ruin, temple or wreck, so irregular parts stop one where no
      stone is, the same invisible wall the crags had. `SolidBoxes.resolve` also
      pushes square at corners (radius as a square), in one pass over the list,
      without a `from` or easing, so a push can land in the next box. Ask the drawn
      shape instead, or at least round the corners and repeat until free.
- [ ] The remaining crag questions still ask the old boxes: `covers`, `near` and
      `column` in `crags.js` use `solids`, not the drawn stone. That is building
      placement, animals, meadow and the rock-face logic; broken corners still
      block there invisibly.
- [ ] `pushOut` (`player-movement.js`) runs every system once, in a fixed order
      (forest, hut, places, vine rocks, arches, crags, bridges). A later push can
      put the body back into an earlier obstacle; at a narrow spot between rock
      and wall that can stick or jitter. A second pass, or repeat until nothing
      moves (bounded), would settle it.
- [ ] Small things: `vineRocks.resolve` and `rockArches.resolve` only ever look at
      the first rock or arch in reach, overlapping ones are ignored; a log bridge
      blocks its whole deck rectangle, also where only posts stand, and its ends
      have no radius along the bridge; `CollisionGrid.resolve` pushes due +x when
      the body is exactly in a collider's middle.

## Performance: dynamic resolution instead of DLSS/FSR/XeSS (noted 2026-12-27)

DLSS and XeSS are vendor libraries with no browser access, WebGL or WebGPU;
they cannot be used here. FSR is an open shader approach and could be rebuilt,
but most of it already exists: upscaling on low/medium (like FSR 1), the
temporal calming in the final pass (like FSR 2, without motion vectors), and
the frame governor lowering resolution and quality when frames get slow.
A real FSR-2-style pass would need motion vectors for everything that moves
(player, animals, water, trees in wind) or it ghosts; that is a large change
to the render pipeline for perhaps 20-40% on weak devices at ~70% render
resolution.

For later, the cheaper lever first:

- [ ] Dynamic resolution: let the frame governor move the render scale
      smoothly instead of in steps, so the frame rate holds without visible
      jumps in sharpness.
- [ ] Sharpening in the upscale/temporal pass, so a lower render resolution
      stays crisp; measure where the frame time actually goes before and
      after (draw calls, triangles, drawn size are in the performance
      display, Shift+P).

## Inverse kinematics for hands and feet (noted 2026-12-28)

Arms and legs are bent to a point by `limb()` in `player-animation.js`; what a hand
or foot aims at decides whether it looks right.

- [x] Feet on uneven ground and steps, standing and walking (`ground` in `player-animation.js`)
- [x] Climbing: every hand and foot on its own hold on the drawn stone, kept while the body
      moves past, hips and chest close to the rock (`climb-holds.js`)
- [x] Climbing takes both hands: the tool hangs on the belt meanwhile
- [x] Pulling up over a ledge: hands on the edge as it is, not on a straight one (`grips` in `ledge-pull.js`)
- [x] Hands and feet on the rungs of ladders, above them on the trunk or the rock
- [x] Others see one climb: the player state says what is climbed (`climb` in `multiplayer.js`), the holds are
      found anew on the other side (`climb-feel.js`)

The body itself stays where the collision puts it; this only places the limbs.

## Tree deformation (noted 2026-12-28)
Bend trunk, branches and crown as one mesh per seed (demo: baum-demo space).
Needs per-seed tree variants so collision and climbing stay on the drawn
shape; do not shift branches separately, they detach from the trunk.

## Heightmap / voxel terrain (noted 2026-12-29, no decision)
Idea: bake the analytic island into a heightmap; digging stores only the
height difference per spot in the save. Ground material either from a
splatmap (grass/sand/rock/snow weights, digging paints earth) or computed
from height/slope/moisture as now. Heightmap is what most open-world games
use: fast, smooth, but no overhangs or caves in the terrain itself.
Voxel/SDF (Minecraft, No Mans Sky, Astroneer) allows caves and overhangs in
the map and more shaping freedom, at higher cost and a grainier surface;
deformations are stored as edited voxels or as a CSG edit list (sphere/box
add/subtract) replayed on load. An SDF can be meshed (marching cubes) and
opened in Blender as a mesh; editing back needs the voxel/SDF data, not the
mesh. No commitment yet; rivers, paths and collision would need rework.

## Room around the camera for every object (noted 2026-12-29)
The camera keeps a small ball of free space around it (Capsule.nearest), so
the picture never cuts a hole into stone. That holds for the crags. Boulders,
rock arches, vine rocks, trunks and house walls should answer triangles(),
too, and then join in. No colour fill over the picture: in caves the camera is always
below the ground of the map, and near a face it is not inside yet.
