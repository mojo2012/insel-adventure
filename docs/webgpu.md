# WebGPU

`?renderer=webgpu` draws the game with WebGPU. WebGL stays the default and does
not change. A browser without WebGPU is sent back to the WebGL picture.

## Why

The graphics card can decide itself what is visible, with compute shaders and
indirect drawing. Drawing the same things the same way is not faster by itself:
the gain has to come from the last step below.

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
- Instanced geometry needs a finite `instanceCount`.
- Points are drawn as instanced squares; WebGPU only knows points of one pixel.
- Pixels can only be read back later (`bakeStandIn` in `nature-models.js`).

## Status

- [x] All materials, sky, haze, water, waterfall, rain, fire
- [x] Ambient occlusion, bloom, sun shafts, view under water, upscaling
- [ ] Shadow of the sun as in `sun-shadow.js`: standing things in shares, the
      enlarged player, softer under crowns. `webgpu-shadow.js` draws everything
      every time. Not checked: `customDepthMaterial` of the cliffs, and leaves in
      the shadow pass
- [ ] To be looked at: caves, torch, volcano, view under water, multiplayer
- [ ] Measure on real graphics cards, with `&perf=1` and key P
- [ ] Let the graphics card leave out what is hidden, first for one part of the
      forest, and compare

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
