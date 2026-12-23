# Insel Adventure TODO

## Gothic-style graphics pass

Goal: raise the visual quality toward a Gothic 3-like landscape impression while
keeping the game lightweight, procedural, playable in the browser, and smooth on
desktop and mobile. Three.js remains the rendering foundation; the main work is
assets, materials, lighting, vegetation, and performance optimization.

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

### Possible later experiment

- [ ] Evaluate a hybrid distant-forest approach using point clouds or Gaussian
      splats for far scenery, while keeping nearby interactive trees as
      polygon models for collision, felling, animation, and building.
