/**
 * Insel Adventure - how lava looks, on the volcano and in the temple of fire: plates of
 * dark crust with folds like rope, cracks that glow between them, and more and finer
 * cracks where it is hotter.
 *
 * The pattern comes from two baked pictures (lava-textures.js, tools/bake-lava.py),
 * colours and speeds from data/lava-look.js. load() unpacks the pictures before the
 * island is built; without them the lava is one even crust with its glow.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.lavaLook)) {
        require("./data/lava-look.js");
    }

    const CHANNELS = 4, FULL = 255, MIDDLE = 128, SHARP = 8;
    const RELIEF = 1200;          // pixels a tile at which a slope goes into its channels as it is
    const DOWN = 3;               // channel of the slope along the second axis
    /** One texel of half-open crust, if the pictures are missing. */
    const PLAIN = [60, MIDDLE, MIDDLE, MIDDLE];

    /**
     * Depth inside the plate, height of the skin, and the slope of that height, in one picture.
     * @param {ArrayLike<number>} plates @param {ArrayLike<number>} crust @param {number} size
     */
    function pack(plates, crust, size) {
        const out = new Uint8Array(size * size * CHANNELS), scale = size / RELIEF;
        /** @param {number} x @param {number} y */
        function height(x, y) {
            return Number(crust[(((y + size) % size) * size + (x + size) % size) * CHANNELS]);
        }
        /** @param {number} rise */
        function slope(rise) {
            return Math.max(0, Math.min(FULL, Math.round(MIDDLE + rise * scale)));
        }
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const i = (y * size + x) * CHANNELS;
                out[i] = Number(plates[i]); out[i + 1] = height(x, y);
                out[i + 2] = slope(height(x + 1, y) - height(x - 1, y));
                out[i + DOWN] = slope(height(x, y + 1) - height(x, y - 1));
            }
        }
        return out;
    }

    /** @type {{ data: Uint8Array, size: number }} */
    let picture = { data: new Uint8Array(PLAIN), size: 1 };
    /** @type {any} */
    let shared = null;

    /** Unpacks the pictures, as large as the other photo scans. @param {{ size: number } | null} scans */
    function load(scans) {
        const data = InselAdventure.LavaTextureData;
        if (!data || !scans) {
            return Promise.resolve(false);
        }
        const pixels = InselAdventure.PhotoScans.pixels, size = scans.size;
        return Promise.all([pixels(data.plates, size), pixels(data.crust, size)]).then(function (/** @type {any[]} */ both) {
            picture = { data: pack(both[0], both[1], size), size: size };
            InselAdventure.LavaTextureData = null;
            return true;
        }).catch(function () {
            return false;
        });
    }
    /** The pattern as a texture, the same one for all lava. @param {any} THREE */
    function texture(THREE) {
        if (!shared) {
            shared = new THREE.DataTexture(picture.data, picture.size, picture.size, THREE.RGBAFormat);
            shared.wrapS = shared.wrapT = THREE.RepeatWrapping;
            shared.magFilter = THREE.LinearFilter; shared.minFilter = THREE.LinearMipmapLinearFilter;
            shared.generateMipmaps = true; shared.anisotropy = SHARP; shared.needsUpdate = true;
        }
        return shared;
    }

    const NOISE = [
        "float lavaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
        "float lavaNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(lavaHash(i), lavaHash(i + vec2(1.0, 0.0)), f.x), mix(lavaHash(i + vec2(0.0, 1.0)), lavaHash(i + vec2(1.0, 1.0)), f.x), f.y); }",
        "float lavaLayers(vec2 p) { return lavaNoise(p) * 0.55 + lavaNoise(p * 2.1 + 7.3) * 0.28 + lavaNoise(p * 4.3 + 1.7) * 0.17; }"
    ].join("\n");

    /** Light of lava, t from 0 (dark) over dull red and orange to 1. */
    const LIGHT = [
        "uniform vec3 uLavaHot;",
        "vec3 lavaLight(float t) {",
        "  vec3 light = uLavaHot * vec3(pow(t, 1.5), pow(t, 2.7), pow(t, 5.0));",
        "  /* The film look takes colour out of everything; fire keeps its own. */",
        "  return light + 0.25 * (light - dot(light, vec3(0.2126, 0.7152, 0.0722)));",
        "}"
    ].join("\n");

    const PATTERN = [
        "uniform sampler2D uLava;      // depth in the plate, height, slope",
        "uniform float uLavaTime;",
        "uniform vec4 uLavaFlow;       // tile across and along, drift, beat",
        "uniform vec3 uLavaOpen;       // cracks when cold, when hot; rush",
        "vec4 lavaTexel(vec2 at, float fine) {",
        "  vec4 plate = texture2D(uLava, at);",
        "  /* The same skin once more, turned and smaller, for the look from close by. */",
        "  vec4 grain = texture2D(uLava, mat2(0.8, 0.6, -0.6, 0.8) * at * 4.3 + 0.37);",
        "  plate.gba += (grain.gba - vec3(0.45, 0.502, 0.502)) * 0.55 * fine;",
        "  plate.r += ((grain.g - 0.45) * 0.20 + (grain.r - 0.35) * 0.10) * fine;",
        "  return plate;",
        "}",
        "/* Two copies carried along in turn, each starting anew while only the other is seen. */",
        "vec4 lavaCrust(vec2 at, vec2 flow, float fine) {",
        "  float beat = uLavaTime / uLavaFlow.w, one = fract(beat), two = fract(beat + 0.5);",
        "  vec4 first = lavaTexel((at - flow * (one - 0.5) * uLavaFlow.w) / uLavaFlow.xy + floor(beat) * vec2(0.37, 0.61), fine);",
        "  vec4 second = lavaTexel((at - flow * (two - 0.5) * uLavaFlow.w) / uLavaFlow.xy + floor(beat + 0.5) * vec2(0.37, 0.61) + 0.21, fine);",
        "  return mix(first, second, abs(2.0 * one - 1.0));",
        "}",
        "/* Where a spot moves: along with the stream, or slowly around in a lake. */",
        "vec2 lavaWay(vec2 at, float heat) {",
        "  if (uLavaFlow.z > 0.0) return vec2(0.0, uLavaOpen.z * heat);",
        "  return uLavaOpen.z * vec2(sin(at.y * 0.13 + 1.6 * cos(at.x * 0.08)), sin(at.x * 0.11 + 2.0 + 1.4 * cos(at.y * 0.09)));",
        "}",
        "/* Glow from 0 to 1 at depth d in a plate; broad: 0 to 1, patches that are hotter. */",
        "float lavaHeat(float d, float heat, float broad, float away) {",
        "  float open = mix(uLavaOpen.x, uLavaOpen.y, heat * heat * (0.35 + 1.1 * broad));",
        "  /* The crust beside a crack still glows dull red; the middle of the crack is hottest. */",
        "  float edge = 0.30 * exp(-max(d - open, 0.0) * 14.0);",
        "  float melt = clamp(1.0 - d / open, 0.0, 1.0);",
        "  float glow = (edge + (0.52 + 0.22 * broad) * sqrt(melt) * (0.55 + 0.45 * melt)) * smoothstep(0.0, 0.25, heat);",
        "  /* From afar cracks and plates run together. */",
        "  return mix(glow, heat * (0.42 + 0.34 * broad), 0.75 * smoothstep(120.0, 500.0, away));",
        "}"
    ].join("\n");

    /**
     * What the shaders above need.
     * @param {any} THREE @param {{ value: number }} clock
     * @param {"lake" | "stream" | "pool" | "fall"} kind
     * @returns {Record<string, { value: any }>}
     */
    function uniforms(THREE, clock, kind) {
        const look = InselAdventure.GameData.lavaLook, flow = look[kind];
        return {
            uLava: { value: texture(THREE) }, uLavaTime: clock,
            uLavaHot: { value: new THREE.Vector3(...look.hot) },
            uLavaFlow: { value: new THREE.Vector4(flow.tile[0], flow.tile[1], flow.drift, flow.beat) },
            uLavaOpen: { value: new THREE.Vector3(look.open[0], look.open[1], flow.rush) }
        };
    }

    /**
     * The lava of the volcano, lit by the sky. Its shape brings aAt (metres across and
     * along) and aHeat.
     * @param {any} THREE @param {{ value: number }} clock @param {"lake" | "stream"} kind
     */
    function outside(THREE, clock, kind) {
        const look = InselAdventure.GameData.lavaLook, own = uniforms(THREE, clock, kind);
        own.uLavaSkin = { value: new THREE.Vector3(look.relief, look.roughness[0], look.roughness[1]) };
        const material = new THREE.MeshStandardMaterial({ color: look.crust, roughness: 1 });
        material.polygonOffset = true; material.polygonOffsetFactor = -1; material.polygonOffsetUnits = -4;
        /** @param {any} shader */
        material.onBeforeCompile = function (shader) {
            Object.assign(shader.uniforms, own);
            shader.vertexShader = shader.vertexShader
                .replace("#include <common>", "#include <common>\nattribute vec2 aAt;\nattribute float aHeat;\nvarying vec3 vLava;")
                .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLava = vec3(aAt, aHeat);");
            shader.fragmentShader = shader.fragmentShader
                .replace("#include <common>", ["#include <common>", "varying vec3 vLava;", "uniform vec3 uLavaSkin;   // relief, roughness of folds and furrows", NOISE, LIGHT, PATTERN].join("\n"))
                .replace("#include <color_fragment>", [
                    "#include <color_fragment>",
                    "/* Where edges are smoothed the shape is read a little beyond its border: below zero heat has no colour. */",
                    "float lavaWarm = clamp(vLava.z, 0.0, 1.0);",
                    "float lavaAway = length(vViewPosition), lavaFine = exp(-lavaAway * 0.03);",
                    "vec2 lavaAt = vLava.xy - vec2(0.0, uLavaTime * uLavaFlow.z);",
                    "/* Bent a little, so the tile is not seen to repeat. */",
                    "lavaAt += 1.6 * vec2(lavaNoise(lavaAt * 0.13), lavaNoise(lavaAt * 0.13 + 31.0));",
                    "vec4 lavaSkin = lavaCrust(lavaAt, lavaWay(vLava.xy, lavaWarm), lavaFine);",
                    "float lavaBroad = smoothstep(0.30, 0.70, lavaLayers(vLava.xy * vec2(0.07, 0.04) - vec2(uLavaTime * 0.004, uLavaTime * uLavaFlow.z * 0.02)));",
                    "float lavaGlow = lavaHeat(lavaSkin.r, lavaWarm, lavaBroad, lavaAway);",
                    "/* Older crust is greyer, furrows are dark. */",
                    "diffuseColor.rgb *= (0.30 + 1.45 * lavaSkin.g) * (0.75 + 0.7 * lavaLayers(lavaAt * 0.21 + 3.0));"
                ].join("\n"))
                .replace("#include <roughnessmap_fragment>", [
                    "#include <roughnessmap_fragment>",
                    "roughnessFactor = mix(uLavaSkin.z, uLavaSkin.y, smoothstep(0.35, 0.70, lavaSkin.g));"
                ].join("\n"))
                .replace("#include <normal_fragment_maps>", [
                    "#include <normal_fragment_maps>",
                    "{",
                    "  vec2 slope = (lavaSkin.ba - 0.502) * uLavaSkin.x;",
                    "  vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);",
                    "  vec3 r1 = cross(down, normal), r2 = cross(normal, across);",
                    "  float det = dot(across, r1);",
                    "  vec3 bump = sign(det) * (dot(slope, dFdx(vLava.xy)) * r1 + dot(slope, dFdy(vLava.xy)) * r2);",
                    "  normal = normalize(abs(det) * normal - bump);",
                    "}"
                ].join("\n"))
                .replace("#include <opaque_fragment>", [
                    "outgoingLight = outgoingLight * (1.0 - 0.8 * lavaGlow) + lavaLight(lavaGlow);",
                    "#include <opaque_fragment>"
                ].join("\n"));
        };
        material.customProgramCacheKey = function () {
            return "lava-look";
        };
        return material;
    }

    const INSIDE_VERTEX = "varying vec2 vAt;\nattribute vec2 aAt;\nvoid main() { vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
    /* No sky in there: the crust is lit by nothing but the lava itself. */
    const INSIDE_FRAGMENT = [
        "varying vec2 vAt;", NOISE, LIGHT, PATTERN,
        "void main() {",
        "  vec4 skin = lavaCrust(vAt - vec2(0.0, uLavaTime * uLavaFlow.z), lavaWay(vAt, 1.0), 0.7);",
        "  float broad = smoothstep(0.25, 0.70, lavaLayers(vAt * 0.35 - vec2(uLavaTime * 0.01, uLavaTime * uLavaFlow.z * 0.35)));",
        "  float glow = lavaHeat(skin.r, uLavaFlow.z > 0.0 ? 1.15 : 0.92, broad, 0.0);",
        "  vec3 crust = vec3(0.060, 0.022, 0.012) * (0.2 + 1.6 * skin.g) * (1.0 + 2.2 * (skin.b - 0.502));",
        "  gl_FragColor = vec4(crust * (1.0 - glow) + lavaLight(glow), 1.0);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");
    /**
     * The lava of a cave. Its shape brings aAt in metres.
     * @param {any} THREE @param {{ value: number }} clock @param {"pool" | "fall"} kind
     */
    function inside(THREE, clock, kind) {
        return new THREE.ShaderMaterial({ uniforms: uniforms(THREE, clock, kind), vertexShader: INSIDE_VERTEX, fragmentShader: INSIDE_FRAGMENT, side: THREE.DoubleSide, fog: false });
    }

    InselAdventure.LavaLook = { load: load, texture: texture, pack: pack, uniforms: uniforms, outside: outside, inside: inside, NOISE: NOISE, LIGHT: LIGHT };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.LavaLook;
    }
})(typeof window !== "undefined" ? window : globalThis);
