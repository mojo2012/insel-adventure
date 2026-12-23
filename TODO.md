# Insel Adventure TODO

## Bugs

All reproduced in the browser at commit a5be063. Fix these before starting the
graphics pass.

- [ ] Restarting with a different island size during play keeps the old game:
      `confirmRestart()` clears the save, but the `pagehide`/`beforeunload`
      handlers write it again while the page reloads.
- [ ] Fatal falls are often survived: with hunger > 68 and thirst > 55,
      `SurvivalSystem.tick()` regenerates health above 0 in the same frame,
      before the death check.
- [ ] Dying from a fall shows the "cold night" text; add a separate reason.
- [ ] Sleeping after midnight skips a day: `sleepAt()` always increments
      `S.day`, although the clock already did so at 24:00. `loseGame()` uses
      the same logic when dying at night.
- [ ] The win screen returns after every night spent awake with a campfire and
      a hut: only `sleepAt()` checks and sets `announced.won`.
- [ ] Stumps of streamed forest trees stay after the tree has regrown:
      `ForestStreamer.regrow()` never triggers `removeStump()`.
- [ ] Axe hits on streamed trees are lost when their chunk is rebuilt (LOD
      refresh, nearby building, regrowth), because `hp` lives on the entry.
- [ ] Movement keys stick when the window loses focus; clear `keys` on `blur`.
- [ ] Check on a real GPU: grass and flowers looked partly black and
      butterflies oversized. Only seen with software rendering so far.

## Code structure and tests

- [ ] Add tests for the game rules (time, sleep, survival, win condition) and
      move those still in `game-app.js` into `core.js`.
- [ ] Split `game-app.js` (about 7,200 lines, nearly all inside `boot()`) into
      forest, buildings, player, HUD and input.

## Gothic-style graphics pass

Goal: raise the visual quality toward a Gothic 3-like landscape impression while
keeping the game lightweight, procedural, playable in the browser, and smooth on
desktop and mobile. Three.js remains the rendering foundation; the main work is
assets, materials, lighting, vegetation, and performance optimization.

### Suggested order

1. Light and atmosphere: sky light, ambient occlusion, fog, color grading.
   Most visible effect for the effort.
2. PBR textures for rock, forest floor, sand and bark, e.g. from CC0 scans.
3. Trees: leaf cards instead of round crowns, impostors in the distance.
4. Denser grass and undergrowth, together with the quality settings.

### Assets and materials

- [ ] Generate higher-quality PBR texture sets for cliffs, rock, forest floor,
      meadow, sand, bark, wood, stone, and roofs, including normal, roughness,
      and height information where useful.
- [ ] Improve terrain shading so cliffs, paths, meadows, beaches, and forest
      floor blend naturally without visible texture repetition.
- [ ] Create more tree and plant variants with coherent LOD stages, branches,
      leaf/needle textures, and wind movement.
- [ ] Add denser undergrowth: grass, ferns, bushes, flowers, fallen branches,
      stumps, and small rocks.
- [ ] Improve rock, cliff, ruin, hut, house, well, campfire, and tool models.
- [ ] Improve sky, clouds, fog, water shading, sunlight, shadows, tone
      mapping, and color grading for a stronger Gothic-like atmosphere.
- [ ] Improve the player character, clothing, tools in hand, and procedural
      animations as far as practical without hand-authored studio assets.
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

- [ ] Reduce GPU load: about 4 million triangles and 600-730 draw calls per
      frame were measured on the normal island at desktop settings.
- [ ] Spread forest rebuilds over several frames; regrowth currently rebuilds
      all loaded chunks at once (about 70 ms measured).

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
- [ ] In-game UI remains standard German; code, comments, documentation, and
      commit messages remain English.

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
