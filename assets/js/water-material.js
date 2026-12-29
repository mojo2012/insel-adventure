/**
 * Insel Adventure - what water looks like.
 *
 * One shader for sea, lakes, rivers and falling water, so they meet without a
 * seam. The depth under every pixel comes from the grid of the terrain mesh:
 * shallow water is clear, the shore is soft and exactly where the land comes
 * out. Ripples and foam lace come from one small tiling texture, whose
 * mipmaps keep the distance calm. WaterMaterial.lace() builds it from plain
 * arrays; everything else needs Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** Tiling texture, RGBA bytes: slope x, slope y, foam lace, cloudy noise. */
    function lace(size) {
        const random = InselAdventure.SeededRandom.source(4711), tables = {};
        let x, y, i;
        function table(cells, slot) {
            const key = cells + ":" + slot;
            if (!tables[key]) {
                tables[key] = new Float32Array(cells * cells); for (let k = 0; k < cells * cells; k++) {
                    tables[key][k] = random();
                }
            }
            return tables[key];
        }
        function noise(u, v, cells, slot) {
            const t = table(cells, slot), gx = u * cells, gy = v * cells, ix = Math.floor(gx), iy = Math.floor(gy);
            let fx = gx - ix, fy = gy - iy;
            fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
            const x0 = (ix % cells + cells) % cells, x1 = (x0 + 1) % cells, y0 = (iy % cells + cells) % cells * cells, y1 = (y0 + cells) % (cells * cells);
            return (t[y0 + x0] * (1 - fx) + t[y0 + x1] * fx) * (1 - fy) + (t[y1 + x0] * (1 - fx) + t[y1 + x1] * fx) * fy;
        }
        function cloudy(u, v, cells, slot) {
            return noise(u, v, cells, slot) * 0.5 + noise(u, v, cells * 2, slot) * 0.28 + noise(u, v, cells * 4, slot) * 0.15 + noise(u, v, cells * 8, slot) * 0.07;
        }
        /* Distance to the border between the two nearest bubbles. */
        function border(u, v, cells) {
            const px = table(cells, 8), py = table(cells, 9), gx = u * cells, gy = v * cells, ix = Math.floor(gx), iy = Math.floor(gy);
            let a = 9, b = 9;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const c = ((iy + dy) % cells + cells) % cells * cells + ((ix + dx) % cells + cells) % cells;
                    const d = Math.hypot(ix + dx + px[c] - gx, iy + dy + py[c] - gy);
                    if (d < a) {
                        b = a; a = d;
                    } else if (d < b) {
                        b = d;
                    }
                }
            }
            return b - a;
        }
        const height = new Float32Array(size * size), data = new Uint8Array(size * size * 4);
        for (y = 0; y < size; y++) {
            for (x = 0; x < size; x++) {
                const u = x / size, v = y / size, wu = u + 0.05 * noise(u, v, 6, 3) + 0.022 * noise(u, v, 19, 10), wv = v + 0.05 * noise(u, v, 6, 4) + 0.022 * noise(u, v, 19, 11);
                i = y * size + x;
                /* Sharp crests, round troughs. */
                height[i] = (1 - Math.abs(2 * noise(wu, wv, 7, 0) - 1)) * 0.5 + (1 - Math.abs(2 * noise(wu, wv, 15, 1) - 1)) * 0.28 + noise(u, v, 31, 2) * 0.16;
                const web = Math.max(1 - border(wu, wv, 11) * 2.1, (1 - border(wu + 0.37, wv, 23) * 2.2) * 0.8, 0), thick = cloudy(u, v, 5, 5);
                /* Lace only in patches, froth in between: a whole net looks like cracked ice. */
                data[i * 4 + 2] = 255 * Math.min(1, web * web * 0.75 * Math.max(0, Math.min(1, (thick - 0.36) * 4)) + thick * 0.62);
                data[i * 4 + 3] = 255 * Math.min(1, Math.max(0, (cloudy(u, v, 6, 6) - 0.5) * 1.7 + 0.5));
            }
        }
        for (y = 0; y < size; y++) {
            for (x = 0; x < size; x++) {
                i = y * size + x;
                const sx = height[y * size + (x + 1) % size] - height[y * size + (x + size - 1) % size];
                const sy = height[(y + 1) % size * size + x] - height[(y + size - 1) % size * size + x];
                data[i * 4] = 128 + 127 * Math.max(-1, Math.min(1, sx * 5.5));
                data[i * 4 + 1] = 128 + 127 * Math.max(-1, Math.min(1, sy * 5.5));
            }
        }
        return data;
    }

    /**
     * How far the sea has to give way to a river that still flows above it, for
     * every grid point 0..255: seen through the river it would show with the edges
     * of the coarse ground. Over the last stations both blend into each other.
     * rivers: [{ stations, sink, limit }] as in RiverSurface.
     */
    function coverOf(rivers, land, out) {
        const row = land.segments + 1, step = land.size / land.segments, LAST = 8;
        out = out || new Uint8Array(row * row);
        out.fill(0);
        rivers.forEach(function (river) {
            const list = river.stations, last = list.length - 1;
            if (river.sink > 0.05) {
                return;
            }
            for (let i = last; i >= 0 && list[i].level < 3; i--) {
                const p = list[i];
                let share = Math.min(1, (last - i) / LAST);
                const reach = Math.max(p.left.d, p.right.d) + step;
                if (i > river.limit || p.level < 0 || p.lake) {
                    continue;
                }
                share = Math.round(255 * share * share * (3 - 2 * share));
                const x0 = Math.max(0, Math.ceil((p.x - reach + land.size / 2) / step)), x1 = Math.min(row - 1, Math.floor((p.x + reach + land.size / 2) / step));
                const z0 = Math.max(0, Math.ceil((p.z - reach + land.size / 2) / step)), z1 = Math.min(row - 1, Math.floor((p.z + reach + land.size / 2) / step));
                for (let gz = z0; gz <= z1; gz++) {
                    for (let gx = x0; gx <= x1; gx++) {
                        const dx = gx * step - land.size / 2 - p.x, dz = gz * step - land.size / 2 - p.z, along = dx * p.tx + dz * p.tz, off = dz * p.tx - dx * p.tz;
                        if (Math.abs(along) > step * 0.75 || off > p.right.d + step * 0.5 || -off > p.left.d + step * 0.5) {
                            continue;
                        }
                        const at = gz * row + gx;
                        if (share > out[at]) {
                            out[at] = share;
                        }
                    }
                }
            }
        });
        return out;
    }

    /* Sunlight behind mountains: aSun holds the sun angles between which a
       place is lit (see Waterfall.daylight); white water would glow otherwise. */
    const SUN_GLSL = "float sunReaches(vec2 lit, float angle) { return smoothstep(lit.x - 0.05, lit.x + 0.05, angle) * (1.0 - smoothstep(lit.y - 0.05, lit.y + 0.05, angle)); }";

    const VERTEX = [
        "#include <fog_pars_vertex>",
        "varying vec3 vWorld;",
        "varying vec2 vUv;",
        "#ifdef RIVER",
        "attribute vec4 aFlow; attribute vec2 aSun;",
        "varying vec4 vFlow; varying float vSun;",
        "uniform float uSunAngle;",
        SUN_GLSL,
        "#endif",
        "#ifdef DITCH",
        "#ifdef RIVER",
        "attribute float aDepth; varying float vDepth;",
        "#else",
        "attribute vec2 aDepth; varying vec2 vDepth;",
        "#endif",
        "#endif",
        "void main() {",
        "  vUv = uv;",
        "#ifdef DITCH",
        "  vDepth = aDepth;",
        "#endif",
        "#ifdef RIVER",
        "  vFlow = aFlow; vSun = sunReaches(aSun, uSunAngle);",
        "#endif",
        "  vec4 wp = modelMatrix * vec4(position, 1.0);",
        "  vWorld = wp.xyz;",
        "  vec4 mvPosition = viewMatrix * wp;",
        "  gl_Position = projectionMatrix * mvPosition;",
        "#include <fog_vertex>",
        "}"
    ].join("\n");

    const FRAGMENT = [
        "#include <fog_pars_fragment>",
        "uniform float uTime;",
        "uniform vec3 uSunDir, uDeep, uShallow, uSky, uSunColor, uAmbient;",
        "uniform sampler2D uLace;",
        "uniform highp sampler2D uGround;",
        "#ifdef SEA",
        "uniform sampler2D uCover; // where a river flows above the sea",
        "#endif",
        "uniform vec3 uGrid; // size of the land, cells, metres per cell",
        "varying vec3 vWorld;",
        "varying vec2 vUv;",
        "#ifdef RIVER",
        "/* turbulence, falling (above 1: loose strands in front, -1: foam only, -2: wet rock), across -1..1, share of the river where it joins lake or sea */",
        "varying vec4 vFlow; varying float vSun;",
        "#endif",
        "#ifdef DITCH",
        "#ifdef RIVER",
        "varying float vDepth;",
        "#else",
        "varying vec2 vDepth; // depth, and the share of a river or lake that lies above",
        "#endif",
        "#endif",
        "vec2 ripple(vec2 p) { return texture2D(uLace, p).rg * 2.0 - 1.0; }",
        "/* Height of the ground under a point, on the same triangles as the mesh. */",
        "float groundUnder(vec2 at) {",
        "  vec2 g = (at + uGrid.x * 0.5) / uGrid.z;",
        "  if (g.x < 0.0 || g.y < 0.0 || g.x >= uGrid.y || g.y >= uGrid.y) return -30.0;",
        "  ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);",
        "  float b = texelFetch(uGround, i + ivec2(1, 0), 0).r, c = texelFetch(uGround, i + ivec2(0, 1), 0).r;",
        "  if (f.x + f.y <= 1.0) { float a = texelFetch(uGround, i, 0).r; return a + (b - a) * f.x + (c - a) * f.y; }",
        "  float d = texelFetch(uGround, i + ivec2(1, 1), 0).r;",
        "  return d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);",
        "}",
        "void main() {",
        "#ifdef BASIN",
        "  float depth = 0.7;",
        "#elif defined(DITCH)",
        "#ifdef RIVER",
        "  float depth = vDepth;",
        "#else",
        "  float depth = vDepth.x;",
        "#endif",
        "#else",
        "  float depth = vWorld.y - groundUnder(vWorld.xz);",
        "#endif",
        "  vec3 V = cameraPosition - vWorld;",
        "  float away = length(V);",
        "  V /= away;",
        "  vec2 slope; vec2 lacePos; float foamBand = 0.0, falling = 0.0, sunlit = 1.0, body;",
        "  vec2 w = vWorld.xz;",
        "#ifdef RIVER",
        "  if (!gl_FrontFacing && abs(vFlow.y) < 0.25) discard;",
        "  /* Where a sill carries the river over a pit the ground below does not count. */",
        "  if (vFlow.w > 0.99) depth = mix(depth, 0.6, smoothstep(2.0, 3.5, depth));",
        "  sunlit = vSun; falling = clamp(vFlow.y, 0.0, 1.0);",
        "  /* vUv: metres across, and downstream in travel time, so whatever is",
        "     fast stretches. Never multiply the time by something that varies. */",
        "  vec2 flow = vec2(vUv.x, vUv.y - uTime * 1.1), fast = vec2(vUv.x, vUv.y - uTime * 1.9);",
        "  float rough = vFlow.x;",
        "  slope = ripple(flow * vec2(0.085, 0.045)) * 0.055 + ripple(flow * vec2(0.21, 0.13) + 0.3) * 0.085",
        "    + ripple(fast * vec2(0.52, 0.30)) * (0.045 + 0.26 * rough) + ripple(fast.yx * vec2(0.9, 1.3)) * (0.02 + 0.16 * rough);",
        "  lacePos = fast * vec2(0.27, 0.15);",
        "  foamBand = rough * 0.95;",
        "  body = 0.62;",
        "#elif defined(SEA)",
        "  slope = ripple(w * 0.0105 + uTime * vec2(0.0100, 0.0050)) * 0.10 + ripple(w.yx * 0.031 - uTime * vec2(0.017, 0.011)) * 0.11",
        "    + ripple(w * 0.097 + uTime * vec2(0.034, -0.026)) * 0.11 + ripple(w.yx * 0.37 + uTime * 0.06) * 0.06;",
        "  lacePos = w * 0.13 + uTime * 0.012;",
        "  body = 0.36;",
        "#else",
        "  slope = ripple(w * 0.020 + uTime * vec2(0.0070, 0.0040)) * 0.045 + ripple(w.yx * 0.071 - uTime * vec2(0.016, 0.010)) * 0.060",
        "    + ripple(w * 0.23 + uTime * vec2(0.031, -0.022)) * 0.050;",
        "  /* Calm patches and patches the breeze touches. */",
        "  slope *= 0.45 + 1.1 * smoothstep(0.35, 0.65, texture2D(uLace, w * 0.0031 + uTime * 0.0006).a);",
        "  lacePos = w * 0.17 + uTime * 0.010;",
        "  body = 0.48;",
        "#endif",
        "  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));",
        "  float light = max(uSunDir.y, 0.0) * sunlit;",
        "  vec3 lit = uAmbient * 0.55 + uSunColor * light * 0.17;",
        "  /* What the water itself scatters: greenish over the ground, dark where it is deep. */",
        "  vec3 col = mix(uShallow, uDeep, 1.0 - exp(-max(depth, 0.0) * body));",
        "  float alpha = 1.0 - exp(-max(depth, 0.0) * (body + 0.75));",
        "#ifdef SEA",
        "  /* Turquoise over the sand, then deep blue. */",
        "  vec3 lagoon = vec3(0.045, 0.33, 0.34) * (0.72 + 0.5 * texture2D(uLace, w * 0.0052).a);",
        "  col = mix(lagoon, uDeep, smoothstep(0.6, 6.5, depth));",
        "  alpha = mix(0.26, 0.93, smoothstep(0.0, 4.2, depth));",
        "#endif",
        "  col *= lit;",
        "  /* Reflection: haze at the horizon, blue overhead; between banks the dark of the trees. */",
        "  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);",
        "  fres = min(fres, 0.74);",
        "#if defined(DITCH) && !defined(RIVER)",
        "  float bare = 1.0 - vDepth.y; // the river above has the reflections and the foam",
        "  fres *= bare;",
        "#endif",
        "  vec3 R = reflect(-V, N); R.y = abs(R.y);",
        "  vec3 mirror = mix(hazeColor(R), uSky, 1.0 - exp(-R.y * 4.2));",
        "#ifdef RIVER",
        "  mirror = mix(vec3(0.030, 0.046, 0.022) * lit, mirror, smoothstep(0.06, 0.42, R.y + (slope.x + slope.y) * 0.6));",
        "#elif defined(LAKE)",
        "  mirror = mix(vec3(0.036, 0.052, 0.030) * lit, mirror, smoothstep(0.01, 0.20, R.y));",
        "#endif",
        "  /* Sun glitter: many small facets, a soft path below a low sun. */",
        "  vec3 H = normalize(V + normalize(uSunDir));",
        "  float facing = max(dot(N, H), 0.0);",
        "  vec3 glint = uSunColor * smoothstep(-0.02, 0.10, uSunDir.y) * sunlit * (1.5 * pow(facing, 420.0) + 0.10 * pow(facing, 48.0));",
        "#if defined(DITCH) && !defined(RIVER)",
        "  glint *= bare;",
        "#endif",
        "  float over = alpha * (1.0 - fres) + fres;",
        "  col = (col * alpha * (1.0 - fres) + mirror * fres) / max(over, 0.001) + glint;",
        "  alpha = clamp(over + dot(glint, vec3(0.3)), 0.0, 1.0);",
        "  /* Foam: lace that closes the wilder the water is. */",
        "  vec4 web = texture2D(uLace, lacePos);",
        "  float foamN = web.b * 0.58 + texture2D(uLace, lacePos * 2.7 + 0.4).b * 0.42;",
        "#ifdef SEA",
        "  /* Breakers roll in over the shallows and run out on the sand. */",
        "  float ragged = texture2D(uLace, w * 0.017 + uTime * 0.0005).a * 1.1 + texture2D(uLace, w * 0.0043).a * 1.6;",
        "  float roll = fract(depth * 0.55 + ragged + uTime * 0.085);",
        "  float surf = smoothstep(0.62, 0.96, roll) * (1.0 - smoothstep(0.96, 1.0, roll)) * smoothstep(2.3, 0.5, depth);",
        "  float wash = smoothstep(0.34 + 0.18 * sin(uTime * 0.55 + ragged * 5.0), 0.0, depth);",
        "  foamBand = 0.85 * clamp(max(surf, wash) * step(-0.9, depth), 0.0, 1.0);",
        "#elif !defined(BASIN)",
        "  foamBand = max(foamBand, 0.42 * smoothstep(0.17, 0.02, depth));",
        "#endif",
        "#if defined(DITCH) && !defined(RIVER)",
        "  foamBand *= bare;",
        "#endif",
        "  foamBand = min(1.0, foamBand * (0.55 + 0.75 * texture2D(uLace, lacePos * 0.31 + 0.2).a));",
        "  float foam = smoothstep(0.96 - foamBand, 1.42 - foamBand, foamN) * smoothstep(0.0, 0.15, foamBand);",
        "  float relief = 0.80 + 0.32 * foamN;",
        "#ifdef RIVER",
        "  /* Falling water: strands in travel time, torn further the longer it falls. */",
        "  if (falling > 0.001) {",
        "    float loose = max(vFlow.y - 1.0, 0.0);",
        "    vec2 fall = vec2(vUv.x + loose * 5.0, flow.y);",
        "    float drift = texture2D(uLace, fall * vec2(0.05, 0.22)).a;",
        "    float broad = texture2D(uLace, vec2(fall.x * 0.105 + drift * 0.05, fall.y * 0.16)).a;",
        "    float fine = texture2D(uLace, vec2(fall.x * 0.42 + drift * 0.10, fall.y * 0.30 + 0.5)).a;",
        "    float grain = texture2D(uLace, vec2(fall.x * 1.30, fall.y * 0.85)).a;",
        "    float strand = broad * 0.46 + fine * 0.36 + grain * 0.18;",
        "    float rim = smoothstep(1.02, 0.60 + 0.25 * drift, abs(vFlow.z));",
        "    float tear = mix(0.18, 0.39, falling) + loose * 0.16 + (1.0 - rim) * 0.42;",
        "    float white = smoothstep(tear, tear + 0.26, strand);",
        "    foam = mix(foam, white * (0.62 + 0.38 * smoothstep(0.35, 0.65, fine)), smoothstep(0.0, 0.35, falling));",
        "    alpha = mix(alpha, 0.40 * rim * (1.0 - loose) * smoothstep(tear - 0.18, tear + 0.1, strand), smoothstep(0.05, 0.45, falling));",
        "    relief = 0.62 + 0.55 * smoothstep(0.30, 0.72, fine * 0.6 + grain * 0.4);",
        "  }",
        "  if (vFlow.y < -0.5) alpha = 0.0; // only the foam around a stone",
        "  if (vFlow.y < -1.5) { // wet rock beside a fall",
        "    foam = 0.0; col = vec3(0.020, 0.022, 0.018) * lit + mirror * 0.03;",
        "    float blot = texture2D(uLace, vUv * vec2(0.11, 0.035)).a * 0.6 + texture2D(uLace, vUv * vec2(0.31, 0.06)).a * 0.4;",
        "    alpha = 0.60 * smoothstep(0.0, 0.28, 1.0 - abs(vFlow.z) - 0.55 * blot + 0.12);",
        "  }",
        "#endif",
        "  vec3 white = (uAmbient * 0.50 + uSunColor * sunlit * (0.05 + 0.20 * max(uSunDir.y, 0.0))) * relief;",
        "  col = mix(col, white, clamp(foam, 0.0, 1.0));",
        "  alpha = max(alpha, clamp(foam, 0.0, 1.0) * 0.94);",
        "  /* Runs out softly on the land. */",
        "#ifdef SEA",
        "  alpha *= 1.0 - texture2D(uCover, ((w + uGrid.x * 0.5) / uGrid.z + 0.5) / (uGrid.y + 1.0)).r;",
        "#elif defined(BASIN)",
        "#elif defined(DITCH) && !defined(RIVER)",
        "  alpha *= smoothstep(0.0, 0.08, depth);",
        "#elif defined(LAKE)",
        "  alpha *= smoothstep(0.0, 0.10, depth) * (1.0 - smoothstep(0.88, 1.0, length(vUv - 0.5) * 2.0));",
        "#else",
        "  alpha *= mix(smoothstep(0.0, 0.10, depth), 1.0, vFlow.y < -1.5 ? 1.0 : smoothstep(0.1, 0.5, falling)) * vFlow.w;",
        "#endif",
        "  if (alpha < 0.004) discard;",
        "  gl_FragColor = vec4(col, alpha);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    const COLORS = { sea: [0x0b3a48, 0x3d8288], lake: [0x0e3436, 0x3d6a58], river: [0x15302a, 0x47694f] };

    /**
     * Materials of one island. land: { heights, segments, size } of the terrain
     * mesh; basins (wells, buckets) have no ground to measure against, and
     * trenches (ditch) and new river courses (stream) bring their depth along as aDepth.
     */
    function create(THREE, land) {
        const lookup = new THREE.DataTexture(land.heights, land.segments + 1, land.segments + 1, THREE.RedFormat, THREE.FloatType);
        lookup.unpackAlignment = 4;
        lookup.needsUpdate = true;
        const size = 256, laceMap = new THREE.DataTexture(lace(size), size, size);
        laceMap.wrapS = laceMap.wrapT = THREE.RepeatWrapping;
        laceMap.magFilter = THREE.LinearFilter; laceMap.minFilter = THREE.LinearMipmapLinearFilter;
        laceMap.generateMipmaps = true; laceMap.anisotropy = 4;
        laceMap.needsUpdate = true;
        function material(kind, defines) {
            const made = new THREE.ShaderMaterial({
                transparent: true, depthWrite: false, fog: true, side: defines.RIVER ? THREE.DoubleSide : THREE.FrontSide,
                defines: defines, vertexShader: VERTEX, fragmentShader: FRAGMENT,
                uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
                    uTime: { value: 0 }, uSunAngle: { value: 1 }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
                    uDeep: { value: new THREE.Color(COLORS[kind][0]) }, uShallow: { value: new THREE.Color(COLORS[kind][1]) },
                    uSky: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() },
                    uGrid: { value: new THREE.Vector3(land.size, land.segments, land.size / land.segments) }
                }])
            });
            made.uniforms.uLace = { value: laceMap };
            made.uniforms.uGround = { value: lookup };
            return made;
        }
        const all = { sea: material("sea", { SEA: 1 }), lake: material("lake", { LAKE: 1 }), basin: material("lake", { LAKE: 1, BASIN: 1 }), river: material("river", { RIVER: 1 }),
            ditch: material("river", { LAKE: 1, DITCH: 1 }), stream: material("river", { RIVER: 1, DITCH: 1 }) };
        const covered = new THREE.DataTexture(new Uint8Array((land.segments + 1) * (land.segments + 1)), land.segments + 1, land.segments + 1, THREE.RedFormat, THREE.UnsignedByteType);
        covered.unpackAlignment = 1;
        covered.magFilter = covered.minFilter = THREE.LinearFilter;
        covered.needsUpdate = true;
        all.sea.uniforms.uCover = { value: covered };
        /** The rivers run differently now: where the sea gives way to them. */
        all.cover = function (rivers) {
            coverOf(rivers, land, covered.image.data); covered.needsUpdate = true;
        };
        /** The heights of the land were changed. */
        all.landChanged = function () {
            lookup.needsUpdate = true;
        };
        all.basin.userData.built = { surface: "water" };   // its name in a model file
        const list = [all.sea, all.lake, all.basin, all.river, all.ditch, all.stream];
        all.lace = laceMap;
        /** Take over time and light; atmosphere: see atmosphere.js. */
        all.update = function (seconds, atmosphere) {
            list.forEach(function (m) {
                const u = m.uniforms;
                u.uTime.value = seconds;
                u.uSunDir.value.copy(atmosphere.sunDir);
                u.uSunAngle.value = sunAngle(atmosphere.sunDir);
                u.uSunColor.value.copy(atmosphere.sun.color).multiplyScalar(atmosphere.sun.intensity);
                u.uAmbient.value.copy(atmosphere.hemi.color).multiplyScalar(atmosphere.hemi.intensity);
                u.uSky.value.copy(atmosphere.uniforms.uTop.value);
            });
        };
        return all;
    }
    /** 0 in the east at sunrise, pi in the west at sunset. */
    function sunAngle(dir) {
        return Math.atan2(dir.y / 0.87, dir.x);
    }

    InselAdventure.WaterMaterial = { create: create, lace: lace, coverOf: coverOf, sunAngle: sunAngle, SUN_GLSL: SUN_GLSL };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WaterMaterial;
    }
})(typeof window !== "undefined" ? window : globalThis);
