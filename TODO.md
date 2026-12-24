# Insel Adventure TODO

## Bugs

- [x] Grass and flower cards were partly black: back faces were lit from
      below.
- [x] Butterflies had a wingspan of over one meter; now about 30 cm.

- [x] Stumps of streamed forest trees were missing after loading a save; every
      felled tree now comes back with stump and trunk.

## Code structure and tests

- [ ] Extend the tests in `tests/` (run `node --test`) and move game rules
      still in `game-app.js`, such as the win condition, into `core.js`.
- [ ] Split `game-app.js` (about 10,200 lines, nearly all inside `boot()`) into
      forest, buildings, player, HUD and input.

## Multilingual UI

- [ ] Make the UI multilingual (currently German only): move all player-facing
      text from `index.html`, `core.js` and `game-app.js` into one string table
      per language, starting with German and English.
- [ ] Choose the language from the browser, with a manual setting that is
      remembered. Keep saves independent of the language.

## Gothic-style graphics pass

Goal: raise the visual quality toward a Gothic 3-like landscape impression while
keeping the game lightweight, procedural, playable in the browser, and smooth on
desktop and mobile. Three.js remains the rendering foundation; the main work is
assets, materials, lighting, vegetation, and performance optimization.

### Suggested order

1. Done (`atmosphere.js`): light and atmosphere.
2. Partly done (`nature-models.js`): procedural PBR-style rock/cliff surface
   with mineral albedo, height/slope relief, roughness variation, moss and
   lichen. Forest floor, sand and bark PBR textures remain, e.g. from CC0 scans.
3. Done (`nature-models.js`): trees with leaf cards and flat distant crowns,
   rocks and cliffs.
4. Done (`ground-cover.js`): ground textures with relief, grass blades and
   reeds. Flowers, ferns and
   forest-floor plants (`undergrowth.js`) are real geometry too.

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
      geometry (`undergrowth.js`).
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
- [x] Near forest trees cast shadows at high quality; farther away the forest
      floor is darkened by forest cover.
- [x] Eroded terrain with bays, sea stacks, arches, reefs and shallow-water
      colors (`terrain-erosion.js`, `sea-rocks.js`).
- [ ] Measure the finer terrain mesh and the sea rocks on a real GPU.
- [x] Reeds with leaves and cattails, in belts along the lakes.
- [ ] Measure the grass cost on a real GPU and on phones.
- [ ] Measure the post-processing cost on a real GPU and on phones.
- [x] New player character with skinned body, clothing and hand tools
      (`player-model.js`).
- [x] Player animations: gait by speed, both hands on axe and shovel, feet on
      slopes, sitting down, soft transitions (`player-animation.js`).
- [x] Weather with rain, fog, wind and thunderstorms (`weather.js`).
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

- [ ] Reduce GPU load: about 2.6-3.7 million triangles (including shadows) and
      340-640 draw calls per frame on the normal island at high quality.
- [x] Forest chunks grow one per frame while walking, and regrowth rebuilds
      only the chunks it concerns.

### Visual rules to preserve

- [ ] Use only the realistic tree design; do not reintroduce old trees with
      shifted or floating crowns.
- [ ] Every visible tree must be complete, with trunk, branches, and crown
      seated at the trunk end at near, medium, and far distances.
- [ ] Trees occluding the player fade semi-transparent; non-occluding trees
      remain opaque.
- [ ] Apples keep their original size even though normal and giant trees are
      larger.
- [ ] Tree trunks, especially the base/root flare, stay about 20% slimmer
      than the earlier bulky version.
- [ ] In-game UI is standard German until it becomes multilingual; code,
      identifiers, URL parameters, comments, documentation, and commit
      messages are always English.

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
