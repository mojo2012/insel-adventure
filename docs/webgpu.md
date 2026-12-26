# WebGPU

The settings ("Grafik") or `?renderer=webgpu` draw the game with WebGPU. WebGL
stays the default and does not change; `?renderer=webgl` asks for it for one
visit. A browser without WebGPU is sent back to the WebGL picture and the
setting with it. Changing over saves, loads the page again and goes on at the
same spot: a canvas keeps its kind of context, and Three.js is another build.

## Why

The graphics card can decide itself what is visible, with compute shaders and
indirect drawing. Drawing the same things the same way is not faster by itself:
the gain has to come from what the card leaves out.

## How it works

The shaders are written once, in GLSL.

1. `webgpu-start.js` starts the graphics card, then loads the game with
   `assets/three.webgpu.min.js` instead of `assets/three.min.js`.
2. `webgpu-materials.js` gives every classic material a short copy of the shader
   Three.js has for WebGL. The material's own `onBeforeCompile` puts its pieces
   in as usual. Lights, shadow and surroundings come from the node materials of
   Three.js.
3. `glsl-nodes.js` parses the result and runs it once; what comes out is a graph
   of nodes (TSL), from which Three.js writes WGSL.

So a change to a shader shows up in both renderers. Not understood, and reported
as an error: structs, `while`, `return` inside a loop, local arrays. A chunk of
Three.js that no material has used before needs an entry in `CHUNKS`.

Differences to remember:

- Pictures that were drawn are stored from the top down, and depth runs from 0
  to 1. The first is handled in `glsl-nodes.js`, the second by `ndcDepth()` in
  `atmosphere.js` (`#ifdef WEBGPU`).
- Three.js keeps a computed node where it is first used. If that is inside an
  `if`, everything after it reads zero. Computed names that shaders share belong
  into `hold` of `Program`.
- Low quality also goes through the last pass, so the picture is a little darker
  towards its edges than with WebGL.
- Three.js forgets `onUpdate()` of a texture node when it builds a shader. A
  uniform that gets another texture is followed by `follow()` in
  `glsl-nodes.js`; without it resizing the window leaves a black picture.
- Three.js looks for changes of a material only where it finds a node; that is
  what `watched` of `ShaderMaterial` is for.
- Instanced geometry needs a finite `instanceCount`.
- Points are drawn as instanced squares; WebGPU only knows points of one pixel.
- Pixels can only be read back later (`bakeStandIn` in `nature-models.js`).

- Shaders are compiled behind the back of the page. `warmUp` in `game-app.js`
  draws everything around the player before the menu opens, and one thing of
  every kind on the whole island (`showAll` in `webgpu-steady.js`: animals, tall
  grass, far places, hidden things), then waits for the graphics card; without it
  the picture stands still when the game starts. The step from the menu to the
  player is no jump (`prepared`): what is still missing shows a moment later.

- The page can hand over pictures faster than the card draws them. `Queue` in
  `webgpu-steady.js` stops at 8; without it the game ran about 50 pictures ahead
  in software and then stood still for half a minute.

## Status

- [x] All materials, sky, haze, water, waterfall, rain, fire
- [x] Ambient occlusion, bloom, sun shafts, view under water, upscaling
- [x] Shadow of the sun as in `sun-shadow.js`: standing things in shares, the
      player in a map of its own, softer under crowns
- [x] The graphics card leaves out trees nobody sees (`webgpu-culling.js`)
- [x] Compared with WebGL: camp fire, waterfall, cave, volcano, under water,
      felled trees, long walks, two players
- [ ] Measure on real graphics cards: WebGL against
      WebGPU (settings), same place, Shift + P, then P. Only then decide
- [ ] If it pays: the same for rocks, then for grass

## What the graphics card leaves out

Every part of every tree near the player lies in one buffer. A compute pass
tests each against the edges of the picture, the reach of its level of detail
and a coarse copy of the last depth picture, and writes the draw calls itself.
In three places 12 to 33 % of the triangles of the trees were left, and the
picture was the same to within 1 of 230,400 pixels (at most 2 while moving).
What the previous picture did not show, because the camera turned, is drawn.

The shadow map draws the same meshes whole: a tree outside the picture can throw
a shadow into it.

## No hitches

`webgpu-steady.js`. Three.js writes a shader for every instanced mesh, 10 to 50
ms each, and waits for the card to compile it; turning towards a new part of the
island stopped the picture for a second. Now instanced meshes of one material
share a shader, shaders stay as long as their material, and while the game runs
new ones are compiled aside. It reaches into private parts of the renderer
(`_objects`, `_pipelines`, `_nodes`, `_renderObjectDirect`): check it whenever
Three.js is updated. Longest picture on a walk in software, processor time: 1217
ms before, 140 to 240 ms after.

The reflected sky (`scene.environment`) is part of every lit shader. It always
stays the same texture and is only turned dark on low quality: a new one, or
none, made Three.js write about 80 shaders anew in one picture, and the ground
was missing until its own was ready. What was in the picture before waits for
its new shader instead of vanishing.

## Speed so far

Only measured in software, where WebGPU is slower: about 1 to 4 times the time
of WebGL on low, 4 to 6 times on high. Part of it is smoothing, for which WebGPU
knows only 4 samples per pixel; without smoothing it is about 3 times. The
translated ground shader has the same branches as the GLSL and no texture reads
moved out of them. The rest is not explained, and software says
little about a real graphics card.

Processor time of a picture on the mountain at 978 / -183, high, without
handing anything to the card: 16.4 ms before, 7.8 ms since the scene holds only
visible things while it is drawn (`Atmosphere.render`). 18,619 objects were gone
through, 1,517 of them visible. On a real card, before that change: 10.7 ms for
drawing with WebGPU, 5.6 ms with WebGL, 60 against 54 pictures per second with
23 % more pixels. Next: about 170 of the draw calls are parts of trees that
differ in 11 to 17 materials only and could become one call per kind.

## Three.js

`assets/three.webgpu.min.js` is built from `tools/three-webgpu/entry.js`, with
three 0.186.1 and esbuild installed in a folder outside the repository:

```
npx esbuild entry.js --bundle --minify --legal-comments=none --format=iife --target=es2022
```

## Testing without a graphics card

Chromium runs WebGPU in software with

```
--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader
--enable-features=Vulkan --use-vulkan=swiftshader --use-angle=vulkan
```

Good for comparing pictures, not for measuring speed. CI does not test WebGPU.
