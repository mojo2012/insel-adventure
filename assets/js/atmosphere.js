/**
 * Insel Adventure - light and atmosphere.
 *
 * Owns everything between the scene and the screen: the time-of-day light
 * curve, the sky dome (haze, sun, moon, clouds), aerial perspective, colour
 * grading and the post-processing chain (ambient occlusion, sun shafts,
 * bloom). game-app.js only reports the hour and the player position.
 *
 * Atmosphere.install(THREE) must run before any material is created: it
 * replaces the fog and tone-mapping shader chunks, so every built-in material
 * gets the same haze as the sky and the same grading with and without
 * post-processing.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.light)) {
        require("./data/light.js");
    }
    /** What the page loads as data/light.js; the numbers go into the shaders as they are. */
    const LIGHT = InselAdventure.GameData.light, GRADE = LIGHT.grade, DIGITS = 3;
    const vec3 = (/** @type {number[]} */ rgb) => "vec3(" + rgb.map((n) => n.toFixed(DIGITS)).join(", ") + ")";

    /**
     * Shared by reference with every material (three.js clones uniform values,
     * except typed arrays): [0] haze colour, density; [1] sun direction, glow
     * strength; [2] glow colour, haze scale height; [3] colour of the sky above,
     * one over the distance at which the far veil closes (0 = there is none).
     */
    const atmos = new Float32Array(16);

    /** Shared weather: x wetness of surfaces, y wind force (1 = gale). */
    const weather = new Float32Array(4);
    /* Nearest cave: [x, z, direction out of it], [low, high, half width,
       length], [reach of the daylight, how much bends dim it]; torch: place
       and brightness. */
    const cave = new Float32Array(12), torch = new Float32Array(4);
    /* Fires and lava underground: place and brightness of the nearest three. */
    const embers = new Float32Array(12);

    /* Rain soaks what looks up: darker, and with a film of water on it. */
    const WET_GLSL = [
        "#ifdef USE_FOG",
        "{",
        "  float soaked = uWeather.x * clamp(dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * 0.75 + 0.45, 0.0, 1.0);",
        "  diffuseColor.rgb *= 1.0 - 0.38 * soaked;",
        "  WET_GLOSS",
        "}",
        "#endif", ""
    ].join("\n");

    /* Daylight fades with the way into the cave the player is at or in, and a
       torch lights things without a lamp in the scene. */
    const CAVE_GLSL = [
        "#ifdef USE_FOG",
        "{",
        "  vec3 spot = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;",
        "  #ifdef CAVE_DAY",
        "    float day = vDay;",
        "  #else",
        "    float day = 1.0;",
        "    vec2 way = spot.xz - uCave[0].xy;",
        "    float deep = -dot(way, uCave[0].zw), aside = abs(way.x * uCave[0].w - way.y * uCave[0].z);",
        "    #ifndef OPEN_GROUND",
        "    if (deep > 0.0 && deep < uCave[1].w && aside < uCave[1].z && spot.y > uCave[1].x && spot.y < uCave[1].y)",
        "      day = max(0.012, 1.0 / (1.0 + pow(max(0.0, deep - 1.0) / uCave[2].x, 2.4)) * exp(-max(0.0, deep - 4.0) * uCave[2].y));",
        "    #endif",
        "  #endif",
        "  reflectedLight.directDiffuse *= day; reflectedLight.indirectDiffuse *= day;",
        "  reflectedLight.directSpecular *= day; reflectedLight.indirectSpecular *= day;",
        "  if (uTorch.w > 0.0) {",
        "    vec3 toTorch = uTorch.xyz - spot;",
        "    float reach = dot(toTorch, toTorch), facing = dot(normal, (viewMatrix * vec4(toTorch / sqrt(reach + 0.001), 0.0)).xyz);",
        "    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.56, 0.24) * uTorch.w * (0.14 + 0.86 * max(facing, 0.0)) / (0.5 + reach * 0.22) * smoothstep(420.0, 60.0, reach);",
        "  }",
        "  if (uEmber[0].w > 0.0) for (int i = 0; i < 3; i++) if (uEmber[i].w > 0.0) {",
        "    vec3 toFire = uEmber[i].xyz - spot;",
        "    float away = dot(toFire, toFire), turned = dot(normal, (viewMatrix * vec4(toFire / sqrt(away + 0.001), 0.0)).xyz);",
        "    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.40, 0.13) * uEmber[i].w * (0.22 + 0.78 * max(turned, 0.0)) / (1.0 + away * 0.06) * smoothstep(620.0, 90.0, away);",
        "  }",
        "}",
        "#endif", ""
    ].join("\n");

    const HAZE_GLSL = [
        "uniform vec4 uAtmos[4];",
        "/* Haze is brighter and warmer toward the sun. */",
        "vec3 hazeColor(vec3 dir) {",
        "  float toSun = max(dot(dir, uAtmos[1].xyz), 0.0);",
        "  return uAtmos[0].rgb + uAtmos[2].rgb * uAtmos[1].w * (0.25 * pow(toSun, 2.0) + 0.75 * pow(toSun, 8.0));",
        "}",
        "/* The sky without clouds: whatever fades into it leaves no edge behind. */",
        "vec3 clearSky(vec3 dir) { return mix(hazeColor(dir), uAtmos[3].rgb, 1.0 - exp(-max(dir.y, 0.0) * 4.2)); }",
        "/* Thin over most of the way, then closing softly. */",
        "float farVeil(float dist) { return 1.0 - exp(-4.5 * pow(dist * uAtmos[3].w, 3.5)); }",
        "float hazeAmount(vec3 from, vec3 ray) {",
        "  float dist = length(ray);",
        "  /* Mean density along the ray for haze thinning out with height. */",
        "  float a = max(from.y, 0.0) / uAtmos[2].w, k = ray.y / uAtmos[2].w;",
        "  float thin = exp(-a) * (abs(k) < 0.001 ? 1.0 : (1.0 - exp(-max(k, -a - 0.2))) / max(k, -a - 0.2));",
        "  return 1.0 - exp(-pow(dist * uAtmos[0].w, 1.3) * clamp(thin, 0.0, 1.0));",
        "}"
    ].join("\n");

    const GRADE_GLSL = [
        "vec3 filmGrade(vec3 color) {",
        "  /* Earthy vegetation: move excess green toward olive. */",
        "  float green = max(0.0, color.g - max(color.r, color.b));",
        "  color += green * " + vec3(GRADE.olive) + ";",
        "  color = mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, " + GRADE.saturation.toFixed(DIGITS) + ");",
        "  /* ACES filmic curve (Stephen Hill fit). */",
        "  color = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * (color / 0.6);",
        "  color = (color * (color + 0.0245786) - 0.000090537) / (color * (0.983729 * color + 0.4329510) + 0.238081);",
        "  color = clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * color, 0.0, 1.0);",
        "  /* Cool shadows, warm highlights. */",
        "  float l = dot(color, vec3(0.2126, 0.7152, 0.0722));",
        "  return clamp(color * mix(" + vec3(GRADE.shade) + ", " + vec3(GRADE.sunny) + ", smoothstep(" + GRADE.split.map((/** @type {number} */ n) => n.toFixed(DIGITS)).join(", ") + ", l)), 0.0, 1.0);",
        "}"
    ].join("\n");

    /* Sun shadows: sharp at the foot of a thing, blurred far below a crown. What
       still lies in shadow when lifted 6 m towards the sun has its caster high
       above. Beyond 35 m nobody sees the difference, and a negative radius asks
       for the plain kind everywhere (low quality).
       The samples keep to the texels of the map, never to the pixels of the
       screen: noise there would swim over the ground with every step.
       uClose: corner and size of the window around the player in the map, and
       the share of the map in which that window is drawn enlarged (SunShadow). */
    const close = new Float32Array(4), CLOSE_SHARE = 3;   // where in it that share is
    /* How much of the screen's width is really drawn. */
    const share = new Float32Array([1]);
    const SHADOW_HELPERS = [
        "uniform vec4 uClose;",
        "/* 3 x 3 samples, weighted 1 2 1; step: distance between them in texture units. */",
        "float softShadow( sampler2DShadow map, vec2 uv, float z, float gap ) {",
        "  vec3 d = vec3( gap, 0.0, -gap );",
        "  float corners = texture( map, vec3( uv + d.xx, z ) ) + texture( map, vec3( uv + d.xz, z ) ) + texture( map, vec3( uv + d.zx, z ) ) + texture( map, vec3( uv + d.zz, z ) );",
        "  float sides = texture( map, vec3( uv + d.xy, z ) ) + texture( map, vec3( uv + d.zy, z ) ) + texture( map, vec3( uv + d.yx, z ) ) + texture( map, vec3( uv + d.yz, z ) );",
        "  return ( corners + 2.0 * sides + 4.0 * texture( map, vec3( uv, z ) ) ) / 16.0;",
        "}",
        "/* An even blur over 3 x 3 texels with four samples. */",
        "float plainShadow( sampler2DShadow map, vec2 uv, float z, vec2 size ) {",
        "  vec2 p = uv * size + 0.5, cell = floor( p ), s = p - cell, a = 3.0 - 2.0 * s, b = 1.0 + 2.0 * s;",
        "  vec2 low = ( cell - 0.5 + ( 2.0 - s ) / a - 1.0 ) / size, up = ( cell - 0.5 + s / b + 1.0 ) / size;",
        "  return ( a.x * a.y * texture( map, vec3( low, z ) ) + b.x * a.y * texture( map, vec3( up.x, low.y, z ) ) +",
        "    a.x * b.y * texture( map, vec3( low.x, up.y, z ) ) + b.x * b.y * texture( map, vec3( up, z ) ) ) / 16.0;",
        "}", ""
    ].join("\n");
    const SHADOW_GLSL = [
        "vec2 spot = shadowCoord.xy;",
        "#ifndef WEBGPU",
        "#define closeMap shadowMap",
        "float closeTexel = texelSize.x;",
        "/* The corner with the enlarged player is no part of the island. */",
        "if ( max( spot.x, spot.y ) < uClose.w + 0.002 ) shadow = 1.0; else",
        "#else",
        "float closeTexel = 1.0 / 512.0;",
        "#endif",
        "if ( shadowRadius > 0.0 && gl_FragCoord.w > 0.0286 ) {",
        "  float lift = shadowCoord.z - 0.008; vec2 o = vec2( 1.5, -1.5 ) * texelSize.x;",
        "  float high = texture( shadowMap, vec3( spot + o.xx, lift ) ) + texture( shadowMap, vec3( spot + o.xy, lift ) ) + texture( shadowMap, vec3( spot + o.yx, lift ) ) + texture( shadowMap, vec3( spot + o.yy, lift ) );",
        "  shadow = softShadow( shadowMap, spot, shadowCoord.z, ( 0.9 + 1.2 * ( 1.0 - high * 0.25 ) ) * texelSize.x );",
        "} else shadow = plainShadow( shadowMap, spot, shadowCoord.z, shadowMapSize );",
        "if ( uClose.w > 0.0 ) {",
        "  vec2 near = ( spot - uClose.xy ) / uClose.z;",
        "  if ( min( near.x, near.y ) > 0.01 && max( near.x, near.y ) < 0.99 ) shadow = min( shadow, softShadow( closeMap, near * uClose.w, shadowCoord.z, 1.4 * closeTexel ) );",
        "}"].join("\n");

    /* What haze, wetness and the lights without lamps need; every material knows them, on WebGL and WebGPU. */
    const AIR_UNIFORMS = { uAtmos: { value: atmos }, uWeather: { value: weather }, uCave: { value: cave }, uTorch: { value: torch }, uEmber: { value: embers } };
    const AIR_GLSL = "uniform vec4 uWeather;\nuniform vec4 uCave[3];\nuniform vec4 uTorch;\nuniform vec4 uEmber[3];\n";

    function install(THREE) {
        if (InselAdventure.WebGpu.active) {
            InselAdventure.WebGpuMaterials.install(THREE, InselAdventure.WebGpu.renderer, {
                uniforms: Object.assign({ uShare: { value: share } }, AIR_UNIFORMS), air: AIR_GLSL,
                haze: HAZE_GLSL, wet: WET_GLSL, cave: CAVE_GLSL
            });
            return;
        }
        const chunk = THREE.ShaderChunk;
        /* Only the first getShadow, the one for directional lights with PCF. */
        chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace(
            /float radius = shadowRadius \* texelSize\.x;\s*float phi[^;]*;\s*shadow = \([\s\S]*?\) \* 0\.2;/, SHADOW_GLSL)
            .replace("float getShadow( sampler2DShadow shadowMap", SHADOW_HELPERS + "float getShadow( sampler2DShadow shadowMap");
        /* sunLit: how much of the sun reaches the point, for leaves that it shines through.
           Only the sun casts shadows; WebGPU knows it from webgpu-shadow.js. */
        chunk.lights_fragment_begin = "float sunLit = 1.0;\n" + chunk.lights_fragment_begin.replace(
            /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*);/, "sunLit = $1; directLight.color *= sunLit;");
        /* Points have a size in pixels, so it follows the size of the picture. */
        THREE.ShaderLib.points.uniforms.uShare = { value: share };
        THREE.ShaderLib.points.vertexShader = THREE.ShaderLib.points.vertexShader.replace("uniform float size;", "uniform float size;\nuniform float uShare[1];").replace("gl_PointSize = size;", "gl_PointSize = size * uShare[0];");
        chunk.fog_pars_vertex = "#ifdef USE_FOG\n  varying vec3 vFogView;\n#endif";
        chunk.fog_vertex = "#ifdef USE_FOG\n  vFogView = mvPosition.xyz;\n#endif";
        chunk.fog_pars_fragment = "#ifdef USE_FOG\n  varying vec3 vFogView;\n" + AIR_GLSL + HAZE_GLSL + "\n#endif";
        /* Haze belongs to the light in the scene, so it goes before tone mapping. */
        chunk.fog_fragment = "";
        chunk.tonemapping_fragment = [
            "#ifdef USE_FOG",
            "{",
            "  vec3 hazeRay = (vec4(vFogView, 0.0) * viewMatrix).xyz;",
            "  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor(normalize(hazeRay)), hazeAmount(cameraPosition, hazeRay));",
            "  if (uAtmos[3].w > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, clearSky(normalize(hazeRay)), farVeil(length(hazeRay)));",
            "}",
            "#endif",
            chunk.tonemapping_fragment].join("\n");
        chunk.tonemapping_pars_fragment = chunk.tonemapping_pars_fragment.replace(
            /vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{\s*return color;\s*\}/,
            GRADE_GLSL + "\nvec3 CustomToneMapping(vec3 color) { return filmGrade(color * toneMappingExposure); }");
        Object.assign(THREE.UniformsLib.fog, AIR_UNIFORMS);
        THREE.UniformsLib.fog.uClose = { value: close };
        chunk.lights_physical_fragment = WET_GLSL.replace("WET_GLOSS", "roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.34), soaked * 0.75);") + chunk.lights_physical_fragment;
        chunk.lights_lambert_fragment = WET_GLSL.replace("WET_GLOSS", "") + chunk.lights_lambert_fragment;
        chunk.lights_fragment_end += "\n" + CAVE_GLSL;
        Object.keys(THREE.ShaderLib).forEach(function (key) {
            Object.assign(THREE.ShaderLib[key].uniforms, AIR_UNIFORMS);
            THREE.ShaderLib[key].uniforms.uClose = { value: close };
        });
    }

    /* Light over the day; colours are sRGB, intensities scene-linear. */
    const KEYS = [
        { h: 0.0,  top: 0x070d1c, haze: 0x131d2e, sunC: 0xffb070, sunI: 0.0, amb: 0x5f7cb0, ambI: 1.15, glow: 0.0,  mist: 1.15 },
        { h: 5.0,  top: 0x0c1730, haze: 0x223049, sunC: 0xffb070, sunI: 0.0, amb: 0x6680b0, ambI: 1.05, glow: 0.1,  mist: 1.35 },
        { h: 6.5,  top: 0x3d5f8c, haze: 0xb59a86, sunC: 0xff9a55, sunI: 1.9, amb: 0x9aa4b8, ambI: 1.10, glow: 0.85, mist: 1.50 },
        { h: 8.5,  top: 0x3a6ea6, haze: 0xb3c6d0, sunC: 0xffd9a2, sunI: 4.2, amb: 0xa9bccc, ambI: 1.18, glow: 0.45, mist: 1.15 },
        { h: 12.5, top: 0x33699f, haze: 0xa9c4d6, sunC: 0xffeccd, sunI: 4.9, amb: 0xb0c4d2, ambI: 1.20, glow: 0.25, mist: 0.90 },
        { h: 16.5, top: 0x3a689a, haze: 0xb8c3c4, sunC: 0xffd79c, sunI: 4.3, amb: 0xaab6c4, ambI: 1.20, glow: 0.45, mist: 1.00 },
        { h: 18.7, top: 0x42547f, haze: 0xc09476, sunC: 0xff8c42, sunI: 2.6, amb: 0x9a96ac, ambI: 1.20, glow: 1.00, mist: 1.20 },
        { h: 19.8, top: 0x1d2949, haze: 0x5d4d5c, sunC: 0xff7038, sunI: 0.1, amb: 0x7580a6, ambI: 0.95, glow: 0.50, mist: 1.20 },
        { h: 21.0, top: 0x070d1c, haze: 0x131d2e, sunC: 0xffb070, sunI: 0.0, amb: 0x5f7cb0, ambI: 1.15, glow: 0.0,  mist: 1.15 },
        { h: 24.0, top: 0x070d1c, haze: 0x131d2e, sunC: 0xffb070, sunI: 0.0, amb: 0x5f7cb0, ambI: 1.15, glow: 0.0,  mist: 1.15 }
    ];

    const SKY_FRAGMENT = [
        "varying vec3 vDir;",
        "uniform vec3 uTop; uniform vec3 uSunColor; uniform vec3 uMoonDir; uniform vec3 uCloudLight; uniform vec3 uCloudShade;",
        "uniform float uTime; uniform float uNight; uniform float uDiscs; uniform float uCover;",
        HAZE_GLSL,
        "float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }",
        "float noise(vec2 p) {",
        "  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);",
        "}",
        "/* Octaves that are left out count with their mean. */",
        "float cloud(vec2 p, int octaves) {",
        "  p += 0.35 * vec2(noise(p * 0.9 + 5.1), noise(p * 0.9 + 9.7));",
        "  float v = 0.0, a = 0.5;",
        "  for (int i = 0; i < octaves; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= 0.5; }",
        "  v += a - RESIDUE;",
        "  return v + 0.10 * noise(p * 0.02);",
        "}",
        "void main() {",
        "  vec3 dir = normalize(vDir);",
        "  float up = max(dir.y, 0.0);",
        "  vec3 col = mix(hazeColor(dir), uTop, 1.0 - exp(-up * 4.2));",
        "  float toSun = max(dot(dir, uAtmos[1].xyz), 0.0);",
        "  col += uSunColor * (0.05 * pow(toSun, 24.0) + 0.22 * pow(toSun, 300.0));",
        "  col += uSunColor * uDiscs * 14.0 * smoothstep(0.99955, 0.99975, toSun);",
        "  float toMoon = max(dot(dir, uMoonDir), 0.0);",
        "  float moon = smoothstep(0.99970, 0.99982, toMoon) * (0.75 + 0.25 * noise(dir.xy * 160.0));",
        "  col += vec3(0.75, 0.83, 1.0) * uNight * (1.0 - uCover) * (moon * 1.6 * uDiscs + 0.05 * pow(toMoon, 200.0) + 0.02 * pow(toMoon, 12.0));",
        "  if (dir.y > 0.02 && uCover < 0.9) {",
        "    /* High veils of ice, drawn out by the wind. */",
        "    vec2 w = dir.xz / (dir.y + 0.16) * mat2(0.8, 0.6, -0.6, 0.8) + uTime * 0.0012;",
        "    float veil = noise(w * vec2(1.1, 5.0) + 2.0 * noise(w * 1.3)) * 0.6 + noise(w * vec2(3.1, 17.0) + 3.0 * noise(w * 2.1)) * 0.4;",
        "    col = mix(col, uCloudLight, 0.42 * smoothstep(0.42, 0.95, veil) * smoothstep(0.35, 0.7, noise(w * 0.6 + 4.0)) * smoothstep(0.02, 0.3, dir.y) * (1.0 - uCover));",
        "  }",
        "  if (dir.y > 0.015) {",
        "    vec2 p = dir.xz / (dir.y + 0.12) * 1.7 + uTime * vec2(0.0060, 0.0024);",
        "    float thick = cloud(p, OCTAVES), d = smoothstep(0.61 - 0.55 * uCover, 0.77 - 0.31 * uCover, thick);",
        "    if (d > 0.001) {",
        "      /* Thinner toward the sun means lit from there; thick cloud is dark below. */",
        "      float open = thick - cloud(p + normalize(uAtmos[1].xz + 0.001) * 0.11, 4);",
        "      vec3 c = mix(uCloudLight, uCloudShade, clamp(0.36 - open * 3.4 + 1.5 * (thick - 0.62), 0.0, 1.0));",
        "      c += uSunColor * 0.35 * pow(toSun, 10.0) * (1.0 - d);",
        "      col = mix(col, c, d * mix(0.88, 1.0, uCover) * smoothstep(0.015, 0.22, dir.y));",
        "    }",
        "  }",
        "  /* Clouds behind the far veil are veiled too. */",
        "  if (uAtmos[3].w > 0.0) col = mix(col, clearSky(dir), smoothstep(0.34, 0.06, dir.y));",
        "  gl_FragColor = vec4(col, 1.0);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    /** Octaves of the clouds and the share of the finer ones that are left out. */
    function skyDetail(quality) {
        return quality === "low" ? { OCTAVES: 3, RESIDUE: "0.0625" } : { OCTAVES: 6, RESIDUE: "0.0078125" };
    }

    /* ---------- Post-processing shaders ---------- */
    const FULLSCREEN_VERTEX = "varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";
    const VIEW_POS = [
        "uniform sampler2D tDepth; uniform mat4 uInvProj;",
        "float ndcDepth(float d) {",
        "#ifdef WEBGPU",
        "  return d;",
        "#else",
        "  return d * 2.0 - 1.0;",
        "#endif",
        "}",
        "vec3 viewPos(vec2 uv) {",
        "  /* The depth belongs to the middle of its texel: taking it for the point",
        "     beside it darkens slanted surfaces in stripes. */",
        "  vec2 size = vec2(textureSize(tDepth, 0));",
        "  uv = (floor(uv * size) + 0.5) / size;",
        "  vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, ndcDepth(texture2D(tDepth, uv).x), 1.0);",
        "  return p.xyz / p.w;",
        "}"].join("\n");
    /* Light in the air is looked up at a few points on a way, and every pixel starts a little
       further on. The 16 pixels of a square of 4 x 4 share the starts evenly among them, so the
       blur over 4 x 4 (AO_BLUR_FRAGMENT) leaves nothing of it; random starts stayed as grain. */
    const EVEN_START = [
        "float pairs(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }",
        "float evenStart(vec2 pixel) { return pairs(pixel * 0.5) * 0.25 + pairs(pixel) + 0.03125; }", ""
    ].join("\n");
    const AO_FRAGMENT = [
        "varying vec2 vUv; uniform vec2 uTexel; uniform float uProjScale;",
        VIEW_POS,
        "void main() {",
        "  vec3 p = viewPos(vUv);",
        "  if (-p.z > 160.0) { gl_FragColor = vec4(1.0); return; }",
        "  /* Normal from the nearer neighbour on each axis, so edges stay clean. */",
        "  vec3 l = p - viewPos(vUv - vec2(uTexel.x, 0.0)), r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p;",
        "  vec3 b = p - viewPos(vUv - vec2(0.0, uTexel.y)), t = viewPos(vUv + vec2(0.0, uTexel.y)) - p;",
        "  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));",
        "  float radius = 0.9 + 0.02 * -p.z;",
        "  float spread = min(uProjScale * radius / -p.z, 0.12);",
        "  float angle = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;",
        "  float occ = 0.0;",
        "  for (int i = 0; i < 12; i++) {",
        "    float s = (float(i) + 0.5) / 12.0, a = angle + float(i) * 2.39996;",
        "    vec2 uv = vUv + vec2(cos(a), sin(a) * uTexel.y / uTexel.x) * spread * s;",
        "    vec3 v = viewPos(uv) - p;",
        "    float d = dot(v, v);",
        "    occ += max(0.0, dot(v, n) / sqrt(d + 0.0001) - 0.12) * smoothstep(radius * radius * 2.0, 0.0, d);",
        "  }",
        "  float ao = clamp(1.0 - occ / 12.0 * 2.4, 0.0, 1.0);",
        "  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(50.0, 160.0, -p.z)));",
        "}"].join("\n");
    /* Mean of 4 x 4 texels in four taps, each between four texels. It lies half
       a texel off, which the final pass takes back. */
    const AO_BLUR_FRAGMENT = [
        "varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;",
        "void main() {",
        "  vec2 uv = vUv + 0.5 * uTexel;",
        "  gl_FragColor = 0.25 * (texture2D(tMap, uv - uTexel) + texture2D(tMap, uv + uTexel) +",
        "    texture2D(tMap, uv + vec2(uTexel.x, -uTexel.y)) + texture2D(tMap, uv + vec2(-uTexel.x, uTexel.y)));",
        "}"].join("\n");
    const SHAFT_FRAGMENT = [
        "varying vec2 vUv; uniform vec2 uSunUv; uniform vec3 uViewUp; uniform float uAspect;",
        EVEN_START, VIEW_POS,
        "float openSky(vec2 uv) {",
        "  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 || texture2D(tDepth, uv).x < 0.99999) return 0.0;",
        "  vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);",
        "  float near = 1.0 - smoothstep(0.0, 0.55, length((uv - uSunUv) * vec2(uAspect, 1.0)));",
        "  return step(0.0, dot(p.xyz / p.w, uViewUp)) * near;",
        "}",
        "void main() {",
        "  vec2 stepUv = (uSunUv - vUv) / 28.0 * 0.92;",
        "  float jitter = evenStart(gl_FragCoord.xy);",
        "  float light = 0.0, w = 1.0, sum = 0.0;",
        "  for (int i = 0; i < 28; i++) { light += openSky(vUv + stepUv * (float(i) + jitter)) * w; sum += w; w *= 0.965; }",
        "  gl_FragColor = vec4(light / sum);",
        "}"].join("\n");
    const DOWN_FRAGMENT = [
        "varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold;",
        "vec3 tap(vec2 o) { return min(texture2D(tMap, vUv + o * uTexel).rgb, vec3(12.0)); }",
        "void main() {",
        "  vec3 c = (tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * 0.25;",
        "  float l = max(c.r, max(c.g, c.b));",
        "  gl_FragColor = vec4(c * max(0.0, l - uThreshold) / max(l, 0.0001), 1.0);",
        "}"].join("\n");
    const UP_FRAGMENT = [
        "varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;",
        "void main() {",
        "  vec3 c = texture2D(tMap, vUv).rgb * 4.0;",
        "  for (int i = 0; i < 4; i++) {",
        "    vec2 d = i < 2 ? vec2(i == 0 ? 1.0 : -1.0, 0.0) : vec2(0.0, i == 2 ? 1.0 : -1.0);",
        "    c += texture2D(tMap, vUv + d * uTexel).rgb * 2.0;",
        "    c += texture2D(tMap, vUv + (d + d.yx * vec2(1.0, -1.0)) * uTexel).rgb;",
        "  }",
        "  gl_FragColor = vec4(c / 16.0, 1.0);",
        "}"].join("\n");
    const FINAL_FRAGMENT = [
        "varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tAO; uniform sampler2D tBloom; uniform sampler2D tShafts; uniform sampler2D tBeams; uniform vec3 uBeamColor;",
        "uniform vec2 uAoTexel; uniform vec2 uTexel; uniform float uSoftFar; uniform float uAoOn; uniform float uBloom; uniform vec3 uShaftColor; uniform float uExposure; uniform float uDetail;",
        GRADE_GLSL,
        VIEW_POS,
        "uniform vec4 uDive; uniform float uPane; uniform mat4 uCamera; uniform float uTime;",
        "uniform sampler2D tHistory; uniform mat4 uPrevViewProj; uniform float uHistoryOn;",
        "/* The far distance softened a little, as a camera and the haze do:",
        "   detail beyond some hundred metres is smaller than a pixel and only",
        "   shimmers, so four neighbours of like distance share the colour.",
        "   Near things and the sky keep their edge: a neighbour counts only",
        "   where it is far itself. */",
        "vec3 softFar(vec3 c) {",
        "  float dist = length(viewPos(vUv));",
        "  float amount = smoothstep(180.0, 420.0, dist) * 0.55 * uSoftFar;",
        "  if (amount < 0.01) return c;",
        "  vec3 sum = c; float weight = 1.0;",
        "  for (int i = 0; i < 4; i++) {",
        "    vec2 d = i < 2 ? vec2(i == 0 ? 1.0 : -1.0, 0.0) : vec2(0.0, i == 2 ? 1.0 : -1.0);",
        "    vec2 uv = vUv + d * uTexel * 1.5;",
        "    if (length(viewPos(uv)) < 120.0) continue;",
        "    sum += texture2D(tScene, uv).rgb; weight += 1.0;",
        "  }",
        "  return mix(c, sum / weight, amount);",
        "}",
        "/* The same point of the world in the last picture: distant detail smaller",
        "   than a pixel flickers as it crosses the raster, so the last picture,",
        "   looked up where this point stood in it, calms it. Kept near the new",
        "   colour. It takes the world for still, and what moves shows through",
        "   what is behind it: so nothing near is calmed, neither the figure",
        "   (the camera is at most 20 m away) nor animals and grass around it. */",
        "vec3 calm(vec3 c) {",
        "  if (uHistoryOn < 0.5) return c;",
        "  vec3 at = viewPos(vUv);",
        "  float dist = length(at), share = smoothstep(24.0, 60.0, dist);",
        "  if (share <= 0.0) return c;",
        "  vec4 world = uCamera * vec4(at, 1.0);",
        "  vec4 clip = uPrevViewProj * world;",
        "  if (clip.w <= 0.0) return c;",
        "  vec2 uv = clip.xy / clip.w * 0.5 + 0.5;",
        "  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return c;",
        "  vec3 before = texture2D(tHistory, uv).rgb;",
        "  float far = smoothstep(60.0, 160.0, dist);",
        "  float room = mix(0.09, 0.05, far);",
        "  before = clamp(before, c - room, c + room);",
        "  return mix(c, before, share * mix(0.55, 0.78, far));",
        "}",
        "/* Light nets that the waves throw on whatever lies below. */",
        "float caustic(vec2 p) {",
        "  float v = 0.0;",
        "  for (int i = 0; i < 3; i++) {",
        "    float f = float(i);",
        "    p += 0.55 * sin(p.yx * (1.3 + f * 0.6) + uTime * vec2(0.8, -0.65) + f * 2.1);",
        "    v += 1.0 - abs(sin(p.x * 1.4 + f) + sin(p.y * 1.4 - f)) * 0.5;",
        "  }",
        "  return pow(clamp(v / 3.0, 0.0, 1.0), 5.0);",
        "}",
        "/* uDive: colour of the water, w = metres the camera is below its surface, negative above it; uPane: metres to where the picture begins. */",
        "vec3 underWater(vec3 c) {",
        "  vec3 p = viewPos(vUv), ray = (uCamera * vec4(normalize(p), 0.0)).xyz;",
        "  float dist = length(p), up = ray.y > 0.001 ? uDive.w / ray.y : 1e6;",
        "  vec3 spot = uCamera[3].xyz + ray * min(dist, up);",
        "  if (up < dist) {",
        "    /* The surface from below: bright straight up, a mirror of the deep further out. */",
        "    float wave = caustic(spot.xz * 0.55);",
        "    c = uDive.rgb * (0.9 + 3.2 * smoothstep(0.45, 0.95, ray.y + (wave - 0.3) * 0.25) + 1.6 * wave);",
        "  } else {",
        "    float below = max(uDive.w - ray.y * dist, 0.0);",
        "    c *= exp(-below * vec3(0.16, 0.045, 0.040)) * (1.0 + 1.5 * caustic(spot.xz * 0.9) * exp(-below * 0.16) * smoothstep(0.02, 0.10, c.g));",
        "  }",
        "  float way = min(dist, up);",
        "  c *= exp(-way * vec3(0.14, 0.042, 0.036));",
        "  return mix(c, uDive.rgb * (0.85 + 0.5 * ray.y) * exp(-max(uDive.w, 0.0) * 0.035), 1.0 - exp(-way * 0.075));",
        "}",
        "void main() {",
        "  vec3 c = softFar(texture2D(tScene, vUv).rgb);",
        "  if (uAoOn > 0.5) {",
        "    float ao = texture2D(tAO, vUv - 0.5 * uAoTexel).r;",
        "    /* Direct light keeps more of its strength than shaded areas. */",
        "    /* Contact shadow, stronger with the ground-detail slider: where",
        "       things stand on the ground it darkens, so nothing floats. */",
        "    float aoAmt = mix(ao, 1.0, 0.45 * smoothstep(0.1, 0.8, max(c.r, c.g)));",
        "    c *= mix(1.0, aoAmt, clamp(uDetail, 0.0, 1.0));",
        "  }",
        "  /* The picture begins on a pane ahead of the camera: what of it is in the water is seen",
        "     through the water, also while the camera itself is still above it. */",
        "  vec3 ahead = normalize(viewPos(vUv));",
        "  float sunk = uDive.w + (uCamera * vec4(ahead, 0.0)).y * uPane / ahead.z;",
        "  if (sunk > 0.0) c = mix(c, underWater(c), smoothstep(0.0, 0.012, sunk));",
        "  c += texture2D(tBloom, vUv).rgb * uBloom + texture2D(tShafts, vUv).r * uShaftColor + texture2D(tBeams, vUv).r * uBeamColor;",
        "  vec2 q = vUv - 0.5;",
        "  c = filmGrade(c * uExposure * (1.0 - dot(q, q) * 0.42));",
        "  /* Warm light, cool shade, a little stronger with the slider. */",
        "  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));",
        "  c *= mix(vec3(1.0), mix(vec3(0.96, 0.99, 1.06), vec3(1.07, 1.01, 0.92), smoothstep(0.08, 0.75, lum)), clamp(uDetail, 0.0, 2.0) * 0.5);",
        "  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));",
        "  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;",
        "  gl_FragColor = vec4(calm(c) + grain / 255.0, 1.0);",
        "}"].join("\n");

    const LEVELS = ["low", "medium", "high"], SHARPNESS = { low: 2, medium: 4, high: 8 };
    /* Half the width of the shadowed area around the player, metres. */
    const SHADOW_REACH = 76;
    /* So far the sun moves (radians) before its shadows follow: a tenth of a
       second, too little to see. Larger steps would show as jumps. */
    const SHADOW_STEP = 0.0005;
    /* Share of the glow around bright things in the picture. */
    const BLOOM = 0.055;
    /* Under water less than a thousandth is left after so many metres. */
    const DIVE_SIGHT = 110;
    /* No water near the camera: so far above its surface. */
    const DRY = -1e4;
    /* Where a matrix keeps how far its upward and its backward axis point up. */
    const UPWARD = 5, BACKWARD = 9;
    /* The tint on the lowest level, just below the surface and where it is deep (metres). */
    const TINT = { least: 0.45, most: 0.92, deep: 1.4 };
    /* Way through haze of density 1, up to a height of 300 m, that leaves one percent. */
    const FOG_SIGHT = 6.2;
    /* On the lowest level distance ends here in a veil of haze, and nothing beyond is drawn. */
    const VEIL_SIGHT = 850;

    function isVisible(object) {
        return object.visible;
    }

    /**
     * options: { quality: "low"|"medium"|"high", fixedQuality, radius }.
     * A FrameGovernor lowers the resolution when frames stay slow, and with fixedQuality false the level too.
     */
    class Atmosphere {
        constructor(THREE, renderer, scene, options) {
            /** @type {number} */ this.beam;
            /** @type {any} */ this.passes;
            this.THREE = THREE;
            this.renderer = renderer;
            this.scene = scene;
            this.quality = options.quality;
            this.fixedQuality = !!options.fixedQuality;
            this.softDistance = options.softDistance !== false;
            this.governor = new InselAdventure.FrameGovernor();
            this.pixelRatio = renderer.getPixelRatio();
            this.sunDir = new THREE.Vector3(0, 1, 0);
            this.moonDir = new THREE.Vector3(0, 1, 0);
            this.night = 0;
            this.envHour = -99;
            this.envCover = 0;
            /** 0..1: how much the player is under a closed canopy; the eye adapts and mist hangs there. */
            this.canopy = 0;
            /** What the eye has got used to (adaptEye), and when that was. */
            this.eye = 1; this.eyeTime = 0;
            this.look = new THREE.Vector3();
            /** Colour of the water around the camera and its depth below the surface, negative above it. */
            this.dive = new THREE.Vector4(0, 0, 0, DRY);
            /** Deep in a cave with nothing of the outside in the picture. */
            this.sheltered = false;
            /** State of WeatherModel.at() plus flash (0..1); null = fair. */
            this.weather = null;
            this.tmp = new THREE.Vector3();
            this.c1 = new THREE.Color();
            this.c2 = new THREE.Color();

            /** Drawing with WebGPU, see webgpu-materials.js. */
            this.gpu = InselAdventure.WebGpu.active;
            if (this.gpu) {
                /* The last pass writes finished colours, at every quality level. */
                renderer.toneMapping = THREE.NoToneMapping;
                renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
                scene.fogNode = InselAdventure.WebGpuMaterials.haze(THREE);
            } else {
                renderer.toneMapping = THREE.CustomToneMapping;
                scene.fog = new THREE.Fog(0xffffff, 1, 2);   // enables haze; values live in uAtmos
            }
            renderer.toneMappingExposure = 1.0;

            this.hemi = new THREE.HemisphereLight(0xffffff, 0x8f8468, 1);
            scene.add(this.hemi);
            const sun = this.sun = new THREE.DirectionalLight(0xffffff, 3);
            sun.castShadow = true;
            sun.shadow.mapSize.setScalar(options.shadow ? options.shadow : this.quality === "high" ? 3072 : 2048);
            sun.shadow.camera.left = sun.shadow.camera.bottom = -SHADOW_REACH;
            sun.shadow.camera.right = sun.shadow.camera.top = SHADOW_REACH;
            sun.shadow.camera.near = 1; sun.shadow.camera.far = 760;
            // Bias scales with the 760 m depth range: keep it to about 8 cm so
            // shadows stay attached to the feet; normalBias prevents acne.
            sun.shadow.bias = -0.0001;
            sun.shadow.normalBias = 0.045;
            this.moon = new THREE.DirectionalLight(0x86a4dc, 0);
            scene.add(sun, sun.target, this.moon, this.moon.target);
            if (this.gpu) {
                InselAdventure.WebGpuMaterials.light(sun);
            }
            this.shadowRadius = sun.shadow.radius;
            /** Textures of the ground and the rock, the dearest things in the picture; see setSurfaces. */
            this.surfaces = [];
            this.applyDetail();
            /** Draws the shadow map of the sun, see sun-shadow.js. */
            this.shadow = this.gpu ? new InselAdventure.WebGpuShadow(THREE, renderer, scene, sun, close, { helpers: SHADOW_HELPERS, shadow: SHADOW_GLSL }) : new InselAdventure.SunShadow(THREE, renderer, scene, sun, close);
            this.culling = this.gpu ? new InselAdventure.WebGpuCulling(THREE, renderer) : null;
            this.steady = this.gpu ? new InselAdventure.WebGpuSteady(THREE, renderer, scene) : null;
            this.order = new InselAdventure.DrawOrder(THREE, renderer);
            this.shadowDir = new THREE.Vector3(); this.shadowAnchor = new THREE.Vector3();
            /** Leaves out ambient occlusion, bloom and shafts; for measuring. */
            this.plain = false;
            /** Beams of light in the woods (wood-beams.js); off only for measuring. */
            this.woodBeams = true;
            /** Edges are smoothed; off only for measuring, see smooth(). */
            this.smoothed = true;
            /** Changes the share of the screen that is drawn; for measuring, applyScale() puts it to use. */
            this.testShare = function (wanted) {
                return wanted;
            };

            this.uniforms = {
                uAtmos: { value: atmos },
                uTop: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() },
                uMoonDir: { value: this.moonDir },
                uCloudLight: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() },
                uTime: { value: 0 }, uNight: { value: 0 }, uDiscs: { value: 1 }, uCover: { value: 0 }
            };
            this.sky = new THREE.Mesh(new THREE.SphereGeometry(options.radius, 32, 20), new THREE.ShaderMaterial({
                side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
                defines: skyDetail(this.quality),
                vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }",
                fragmentShader: SKY_FRAGMENT
            }));
            this.sky.frustumCulled = false;
            /* After all solid things: clouds are only computed where the sky shows. */
            this.sky.renderOrder = 10;
            scene.add(this.sky);
            this.envScene = new THREE.Scene();
            this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), this.sky.material));
            this.pmrem = null;
            this.envTarget = null;
            this.targets = null;
            this.time(8);
        }

        /** Blend the light curve for the hour and place sun and moon. */
        time(hour) {
            let a = KEYS[0], b = KEYS[1];
            const c1 = this.c1, c2 = this.c2, u = this.uniforms;
            for (let k = 0; k < KEYS.length - 1; k++) {
                if (hour >= KEYS[k].h && hour <= KEYS[k + 1].h) {
                    a = KEYS[k]; b = KEYS[k + 1]; break;
                }
            }
            const t = (hour - a.h) / (b.h - a.h);
            function num(name) {
                return a[name] + (b[name] - a[name]) * t;
            }
            function color(name, target) {
                return target.copy(c1.setHex(a[name])).lerp(c2.setHex(b[name]), t);
            }
            /* Sunrise about 06:30 in the east, sunset about 19:30 in the west. */
            const ang = (hour - 6.5) / 13 * Math.PI;
            this.sunDir.set(Math.cos(ang), Math.sin(ang) * 0.87, 0.37).normalize();
            const mang = ((hour + 24 - 19.5) % 24) / 11 * Math.PI;
            this.moonDir.set(Math.cos(mang), Math.sin(mang) * 0.85 + 0.05, -0.37).normalize();
            this.night = Math.max(0, Math.min(1, 1 - num("sunI") * 1.6));

            color("sunC", this.sun.color);
            this.sun.intensity = num("sunI") * 1.05;
            /* How much of the sun gets through as visible beams. */
            this.beam = 1;
            color("amb", this.hemi.color);
            /* The open sky and the lit ground also reach what the sun does not. */
            this.hemi.intensity = num("ambI") * (1 + 0.26 * (1 - this.night)) * (1 + LIGHT.underTrees * this.canopy * (1 - this.night));
            this.moon.intensity = 1.6 * this.night;
            color("top", u.uTop.value);
            u.uNight.value = this.night;
            u.uSunColor.value.copy(this.sun.color).multiplyScalar(this.sunDir.y > -0.05 ? Math.min(1, 0.35 + this.sun.intensity * 0.3) * (1 - this.night) : 0);
            const haze = color("haze", this.tmpColor || (this.tmpColor = c1.clone()));
            u.uCloudLight.value.copy(this.sun.color).multiplyScalar(0.10 + this.sun.intensity * 0.23).lerp(haze, 0.25 + 0.6 * this.night);
            u.uCloudShade.value.copy(haze).lerp(u.uTop.value, 0.35).multiplyScalar(0.70);
            atmos[0] = haze.r; atmos[1] = haze.g; atmos[2] = haze.b;
            atmos[3] = 0.00078 * num("mist") * (1 + 1.1 * this.canopy);
            atmos[4] = this.sunDir.x; atmos[5] = this.sunDir.y; atmos[6] = this.sunDir.z;
            atmos[7] = num("glow") * LIGHT.hazeGlow + LIGHT.woodGlow * this.canopy * (1 - this.night);
            atmos[8] = this.sun.color.r; atmos[9] = this.sun.color.g; atmos[10] = this.sun.color.b;
            atmos[11] = 260;
            if (this.weather) {
                this.applyWeather(this.weather, haze);
            }
            const top = u.uTop.value;
            atmos[12] = top.r; atmos[13] = top.g; atmos[14] = top.b;
            atmos[15] = this.quality === "low" ? 1 / VEIL_SIGHT : 0;
        }

        /** Clouds take the sun away, rain and fog take the distance. */
        applyWeather(w, haze) {
            const u = this.uniforms, c1 = this.c1, dim = w.cloud * w.cloud, flash = w.flash || 0;
            function grey(color, amount, dark) {
                const l = (color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722) * dark;
                color.lerp(c1.setRGB(l * 0.95, l, l * 1.06), amount);
            }
            u.uCover.value = w.cloud;
            this.sun.intensity *= 1 - 0.93 * dim;
            this.beam = 1 - 0.96 * dim;
            this.moon.intensity *= 1 - 0.75 * dim;
            this.hemi.intensity *= 1 + 0.22 * dim - 0.16 * w.rain;
            grey(this.hemi.color, dim * 0.6, 1);
            grey(haze, dim * 0.85, 1 - 0.26 * w.rain);
            grey(u.uTop.value, dim * 0.9, 1.1);
            u.uTop.value.lerp(haze, dim * 0.45);
            u.uSunColor.value.multiplyScalar(1 - 0.96 * dim);
            /* A closed cover is lit from above only: grey, darker with rain. */
            u.uCloudLight.value.lerp(c1.copy(haze).multiplyScalar(1.05), dim);
            u.uCloudShade.value.lerp(c1.copy(haze).multiplyScalar(0.62 - 0.22 * w.rain), dim);
            atmos[0] = haze.r; atmos[1] = haze.g; atmos[2] = haze.b;
            atmos[3] *= 1 + 0.5 * dim + 2.6 * w.rain + 6.5 * w.fog * (1 - w.rain);
            atmos[7] *= 1 - 0.95 * dim;
            weather[0] = w.wet; weather[1] = w.wind;
            if (flash > 0) {
                this.hemi.intensity += flash * 3.2;
                this.hemi.color.lerp(c1.setRGB(0.80, 0.88, 1), Math.min(1, flash));
                c1.setRGB(0.9, 1, 1.25).multiplyScalar(flash * 0.9);
                u.uCloudLight.value.add(c1); u.uCloudShade.value.add(c1.multiplyScalar(0.45));
            }
        }

        /** Per-frame update around the player position. */
        update(hour, x, y, z, camera, seconds) {
            this.time(hour);
            this.uniforms.uTime.value = seconds;
            this.sky.position.copy(camera.position);
            if (this.shadowDir.angleTo(this.sunDir) > SHADOW_STEP) {
                this.shadowDir.copy(this.sunDir);
            }
            if (Math.hypot(x - this.shadowAnchor.x, y - this.shadowAnchor.y, z - this.shadowAnchor.z) > 60) {
                this.shadowAnchor.set(x, y, z);
            }
            this.aim(this.shadow.wanted.position, this.shadow.wanted.target, this.shadowDir, 0.04, x, y, z, this.shadowAnchor);
            this.aim(this.moon.position, this.moon.target.position, this.moonDir, 0.05, x, y, z);
            this.moon.target.updateMatrixWorld();
            if (this.gpu && !this.envTarget || this.quality !== "low" && (Math.abs(hour - this.envHour) > 0.4 || Math.abs(this.uniforms.uCover.value - this.envCover) > 0.12)) {
                this.envHour = hour;
                this.envCover = this.uniforms.uCover.value;
                this.refreshEnvironment();
            }
        }
        /** The water at the camera. @param {number | null} depth metres of the camera below its surface, negative above it; null: there is none @param {boolean} fresh */
        setDive(depth, fresh) {
            const c = this.dive, r = atmos[0], g = atmos[1], b = atmos[2];
            if (fresh) {
                c.set(r * 0.13, g * 0.21, b * 0.10, depth ?? DRY);
            } else {
                c.set(r * 0.05, g * 0.26, b * 0.34, depth ?? DRY);
            }
        }
        /**
         * Where in the picture the water begins: 0 all of it is under water, 1 nothing. The pane on which the picture
         * begins is ahead of the camera, so its lower edge dips in first. @param {any} camera
         */
        waterLine(camera) {
            const m = camera.matrixWorld.elements, tall = m[UPWARD] / camera.projectionMatrix.elements[UPWARD];
            return InselAdventure.MathUtils.clamp((1 - (this.dive.w / camera.near + m[BACKWARD]) / tall) / 2, 0, 1);
        }
        /** Colours the picture on the lowest level, where the water under the surface is not drawn. @param {HTMLElement} sheet @param {any} camera */
        tint(sheet, camera) {
            const line = this.quality === "low" ? this.waterLine(camera) : 1;
            sheet.style.opacity = String(line < 1 ? InselAdventure.MathUtils.lerp(TINT.least, TINT.most, InselAdventure.MathUtils.clamp(this.dive.w / TINT.deep, 0, 1)) : 0);
            sheet.style.clipPath = "inset(calc(100% * " + line + ") 0 0 0)";
        }
        aim(position, target, dir, minY, x, y, z, anchor) {
            /* Move in whole shadow texels, seen from the light, so shadow edges
               stand still while walking. The grid of texels turns with the light:
               around the anchor, which is near, or it would sweep over the ground. */
            const texel = 2 * SHADOW_REACH / this.sun.shadow.mapSize.x * 8, lift = Math.max(dir.y, minY);
            const len = Math.hypot(dir.x, dir.z) || 1, sx = -dir.z / len, sz = dir.x / len;
            const full = Math.hypot(len, lift), ux = -dir.x / len * lift / full, uy = len / full, uz = -dir.z / len * lift / full;
            const ax = anchor ? x - anchor.x : x, ay = anchor ? y - anchor.y : y, az = anchor ? z - anchor.z : z;
            let side = ax * sx + az * sz, up = ax * ux + ay * uy + az * uz;
            side = Math.round(side / texel) * texel - side; up = Math.round(up / texel) * texel - up;
            x += sx * side + ux * up; y += uy * up; z += sz * side + uz * up;
            target.set(x, y, z);
            position.set(x + dir.x * 330, y + Math.max(dir.y, minY) * 330, z + dir.z * 330);
        }
        /** Sky reflection for metal, leather and skin (standard materials). */
        refreshEnvironment() {
            if (!this.pmrem) {
                this.pmrem = new this.THREE.PMREMGenerator(this.renderer);
            }
            /* On WebGPU always into the same texture: another one would make Three.js write every shader anew. */
            const old = this.gpu ? null : this.envTarget;
            this.uniforms.uDiscs.value = 0;
            this.envTarget = this.pmrem.fromScene(this.envScene, 0, 0.1, 100, this.gpu ? { renderTarget: this.envTarget } : undefined);
            this.uniforms.uDiscs.value = 1;
            this.scene.environment = this.envTarget.texture;
            this.scene.environmentIntensity = this.quality === "low" ? 0 : 0.45;
            if (old) {
                old.dispose();
            }
        }

        /* ---------- Rendering ---------- */
        /** Width and height of the picture before it is enlarged. */
        drawnSize() {
            const size = this.renderer.getDrawingBufferSize(this.sizeTmp || (this.sizeTmp = new this.THREE.Vector2()));
            return size.multiplyScalar(share[0]).round();
        }
        get drawnHeight() {
            return this.drawnSize().y;
        }
        createTargets(w, h) {
            const THREE = this.THREE;
            function target(width, height, type, extra) {
                return new THREE.WebGLRenderTarget(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)), Object.assign({
                    type: type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
                }, extra));
            }
            if (!this.passes) {
                this.createPasses();
            }
            if (this.direct) {
                /* Materials write finished colours here, as they do on the screen: that
                   is what the flag means to Three.js, there is no headset involved. */
                this.targets = { w: w, h: h, scene: target(w, h, THREE.UnsignedByteType, { depthBuffer: true, samples: this.smoothed ? 2 : 0, colorSpace: THREE.SRGBColorSpace }), others: [] };
                this.targets.scene.isXRRenderTarget = true;
                this.targets.scene.texture.internalFormat = "RGBA8";   // read back as written
                return;
            }
            const high = this.quality === "high";
            /* Fine smoothing only where pixels are few; on dense screens it costs most and shows least. */
            const smoothing = this.gpu || high && w * h < 2.2e6 ? 4 : 2;   // WebGPU knows only 4
            const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
            /* Beams of light are soft: a sixteenth of the pixels will do. */
            const light = () => target(w / 4, h / 4, THREE.UnsignedByteType);
            const t = this.targets = { w: w, h: h,
                scene: target(w, h, THREE.HalfFloatType, { depthBuffer: true, depthTexture: depth, samples: this.smoothed ? smoothing : 0 }),
                ao: target(high ? w / 2 : 1, high ? h / 2 : 1, THREE.UnsignedByteType),
                aoSoft: target(high ? w / 2 : 1, high ? h / 2 : 1, THREE.UnsignedByteType),
                shafts: light(),
                shaftsSoft: light(),
                beams: light(),
                beamsSoft: light(),
                bloom: /** @type {any[]} */ ([]),
                history: /** @type {any[]} */ ([])
            };
            t.scene.storeMultisampledColorBuffer = false;   // only the smoothed picture is needed again
            for (let i = 1; i <= 5; i++) {
                t.bloom.push(target(w >> i, h >> i, THREE.HalfFloatType));
            }
            t.graded = target(share[0] < 1 ? w : 1, share[0] < 1 ? h : 1, THREE.UnsignedByteType);
            /* The last finished picture and the one being made, for calm(). */
            t.history = [target(w, h, THREE.UnsignedByteType), target(w, h, THREE.UnsignedByteType)];
            this.historyAt = 0; this.historyReady = false;
            t.others = [t.ao, t.aoSoft, t.shafts, t.shaftsSoft, t.beams, t.beamsSoft, t.graded].concat(t.bloom, t.history);
        }
        createPasses() {
            const THREE = this.THREE;
            function pass(fragment, uniforms, blending) {
                return new THREE.ShaderMaterial({
                    vertexShader: FULLSCREEN_VERTEX, fragmentShader: fragment, uniforms: uniforms,
                    depthTest: false, depthWrite: false, toneMapped: false,
                    blending: blending || THREE.NoBlending, transparent: !!blending
                });
            }
            function v2() {
                return { value: new THREE.Vector2() };
            }
            this.passes = {
                ao: pass(AO_FRAGMENT, { tDepth: { value: null }, uInvProj: { value: null }, uTexel: v2(), uProjScale: { value: 1 } }),
                aoBlur: pass(AO_BLUR_FRAGMENT, { tMap: { value: null }, uTexel: v2() }),
                shafts: pass(SHAFT_FRAGMENT, { tDepth: { value: null }, uInvProj: { value: null }, uSunUv: v2(), uViewUp: { value: new THREE.Vector3() }, uAspect: { value: 1 } }),
                beams: pass(InselAdventure.WoodBeams.fragment(EVEN_START + VIEW_POS), {
                    tDepth: { value: null }, uInvProj: { value: null }, tShadow: { value: null }, uCamera: { value: null },
                    uSunMatrix: { value: null }, uSunDir: { value: this.sunDir }, uCorner: { value: 0 }
                }),
                down: pass(DOWN_FRAGMENT, { tMap: { value: null }, uTexel: v2(), uThreshold: { value: 0 } }),
                enlarge: pass(InselAdventure.Upscale.FRAGMENT, { tMap: { value: null }, uSharpen: { value: 0 } }),
                up: pass(UP_FRAGMENT, { tMap: { value: null }, uTexel: v2() }, THREE.AdditiveBlending),
                final: pass(FINAL_FRAGMENT, {
                    tScene: { value: null }, tAO: { value: null }, tBloom: { value: null }, tShafts: { value: null }, tBeams: { value: null }, uBeamColor: { value: new THREE.Color() },
                    uAoTexel: v2(), uTexel: v2(), uSoftFar: { value: 1 }, uAoOn: { value: 0 }, uBloom: { value: BLOOM }, uDetail: { value: 1 },
                    uShaftColor: { value: new THREE.Color() }, uExposure: { value: 1 },
                    tDepth: { value: null }, uInvProj: { value: null }, uDive: { value: this.dive }, uPane: { value: 0 }, uCamera: { value: null }, uTime: this.uniforms.uTime,
                    tHistory: { value: null }, uPrevViewProj: { value: new THREE.Matrix4() }, uHistoryOn: { value: 0 }
                })
            };
            this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.passes.final);
            this.quad.frustumCulled = false;
            this.quadScene = new THREE.Scene();
            this.quadScene.add(this.quad);
            this.quadCamera = new THREE.OrthographicCamera();
        }
        /** Edges with or without smoothing, for measuring. @param {boolean} on */
        smooth(on) {
            this.smoothed = on; this.disposeTargets();
            if (!this.passes) {
                return;
            }
            /* What reads the depth of the scene reads it another way when it has several samples per pixel. */
            const p = this.passes, readers = [p.ao, p.shafts, p.beams, p.final].concat(this.culling ? this.culling.passes[0] : []);
            readers.forEach(function (/** @type {any} */ pass) {
                pass.customProgramCacheKey = function () {
                    return on ? "smooth" : "plain";
                };
                pass.needsUpdate = true;
            });
        }
        disposeTargets() {
            const t = this.targets;
            if (!t) {
                return;
            }
            if (t.scene.depthTexture) {
                t.scene.depthTexture.dispose();
            }
            [t.scene].concat(t.others).forEach(function (r) {
                r.dispose();
            });
            this.targets = null;
        }
        draw(material, target) {
            this.quad.material = material;
            const renderer = this.renderer, autoClear = renderer.autoClear;
            renderer.setRenderTarget(target);
            /* A pass that covers everything needs nothing of what was there. Many graphics chips would
               fetch it all from memory first: on WebGPU clearing tells them not to. */
            renderer.autoClear = autoClear || !!this.gpu && !material.transparent;
            renderer.render(this.quadScene, this.quadCamera);
            renderer.autoClear = autoClear;
        }
        /**
         * The shadow map is only drawn as often as anybody could tell. The light
         * keeps casting: switching that would compile every material again.
         */
        updateShadow() {
            const shadow = this.sun.shadow, bright = this.sheltered ? 0 : this.sun.intensity;
            this.shadowWait = (this.shadowWait || 0) + 1;
            const due = this.shadow.due = !shadow.map || this.shadowWait >= (bright > 0.5 ? 1 : 3) && bright > 0.02;
            if (due) {
                this.shadowWait = 0;
            }
        }
        /** Metres from the camera at which water or fog has swallowed everything. */
        sightRange(camera) {
            if (this.quality !== "low" && this.waterLine(camera) <= 0) {
                return DIVE_SIGHT;
            }
            const veil = atmos[15] ? 1 / atmos[15] : Infinity;
            return Math.min(veil, FOG_SIGHT / atmos[3] * Math.exp(Math.max(0, camera.position.y) / atmos[11] / 1.3));
        }
        render(camera) {
            const far = camera.far, all = this.scene.children;
            this.updateShadow();
            camera.updateMatrixWorld();
            camera.far = Math.min(far, this.sightRange(camera));
            if (camera.far !== far) {
                camera.updateProjectionMatrix();
            }
            this.sky.visible = !this.sheltered && camera.far !== DIVE_SIGHT;
            /* Most of the island is hidden: for this picture the scene holds only the rest,
               or every step would go through all of it, down to the last matrix. */
            this.scene.children = all.filter(isVisible);
            try {
                this.order.update(this.scene.children, camera.position);
                if (this.gpu) {
                    this.updateGpu(camera);
                }
                this.renderPasses(camera);
            } finally {
                this.scene.children = all;
            }
            if (this.gpu && this.targets) {
                this.culling.after(camera, this.targets.scene.depthTexture, this.draw.bind(this));
            }
            if (camera.far !== far) {
                camera.far = far; camera.updateProjectionMatrix();
            }
        }
        /** On low quality materials write finished colours, without a last pass. WebGPU always has that. */
        get direct() {
            return this.quality === "low" && !this.gpu;
        }
        /** What WebGPU has to know before the picture: matrices, shadow, what is hidden. */
        updateGpu(camera) {
            this.scene.matrixWorldAutoUpdate = false;
            this.scene.updateMatrixWorld();
            if (!camera.parent) {
                camera.updateMatrixWorld();
            }
            this.steady.begin(camera);
            this.culling.collect(this.scene.children);
            this.shadow.update();
            this.culling.before(camera);
        }
        renderPasses(camera) {
            const renderer = this.renderer;
            const plain = this.plain || this.quality === "low";
            if (this.direct && share[0] === 1) {
                this.disposeTargets(); renderer.render(this.scene, camera); return;
            }
            const size = this.drawnSize();
            if (!this.targets || this.targets.w !== size.x || this.targets.h !== size.y) {
                this.disposeTargets();
                this.createTargets(size.x, size.y);
            }
            const /** @type {any} */ t = this.targets, p = this.passes;
            let u, i;
            renderer.setRenderTarget(t.scene);
            renderer.render(this.scene, camera);
            if (this.direct) {
                this.enlarge(t.scene); return;
            }
            const autoClear = renderer.autoClear;
            renderer.autoClear = false;
            const depth = t.scene.depthTexture;
            if (this.quality === "high" && !plain) {
                u = p.ao.uniforms;
                u.tDepth.value = depth;
                u.uInvProj.value = camera.projectionMatrixInverse;
                u.uTexel.value.set(1 / t.ao.width, 1 / t.ao.height);
                u.uProjScale.value = camera.projectionMatrix.elements[0] * 0.5;
                this.draw(p.ao, t.ao);
                this.soften(t.ao, t.aoSoft);
            }
            /* Shafts only while the sun is in or near the picture. */
            const sun = this.tmp.copy(this.sunDir).transformDirection(camera.matrixWorldInverse);
            const facing = -sun.z;
            let shaft = 0;
            if (facing > 0.15 && this.sunDir.y > -0.03 && !this.sheltered && !plain) {
                /* A closed cover lets no beam through. */
                shaft = Math.min(1, (facing - 0.15) * 2.5) * (1 - this.night) * this.beam;
            }
            if (shaft > 0.02) {
                u = p.shafts.uniforms;
                const e = camera.projectionMatrix.elements;
                u.uSunUv.value.set(sun.x / facing * e[0] * 0.5 + 0.5, sun.y / facing * e[5] * 0.5 + 0.5);
                u.uViewUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
                u.uAspect.value = t.w / t.h;
                u.tDepth.value = depth;
                u.uInvProj.value = camera.projectionMatrixInverse;
                this.draw(p.shafts, t.shafts);
                this.soften(t.shafts, t.shaftsSoft);
            } else {
                shaft = 0;
            }
            const beams = plain ? 0 : this.drawWoodBeams(camera, depth);
            /* Bloom: blur by walking down and back up the size chain. */
            let from = t.scene.texture, fw = t.w, fh = t.h;
            for (i = 0; i < t.bloom.length && !plain; i++) {
                u = p.down.uniforms;
                u.tMap.value = from;
                u.uTexel.value.set(0.5 / fw, 0.5 / fh);
                u.uThreshold.value = i ? 0 : 0.75;
                this.draw(p.down, t.bloom[i]);
                from = t.bloom[i].texture; fw = t.bloom[i].width; fh = t.bloom[i].height;
            }
            for (i = t.bloom.length - 1; i > 0 && !plain; i--) {
                u = p.up.uniforms;
                u.tMap.value = t.bloom[i].texture;
                u.uTexel.value.set(1 / t.bloom[i].width, 1 / t.bloom[i].height);
                this.draw(p.up, t.bloom[i - 1]);
            }
            u = p.final.uniforms;
            u.tScene.value = t.scene.texture;
            u.tAO.value = t.aoSoft.texture;
            u.tDepth.value = depth;
            u.uInvProj.value = camera.projectionMatrixInverse;
            u.uCamera.value = camera.matrixWorld;
            u.uPane.value = camera.near;
            u.tBloom.value = t.bloom[0].texture;
            u.tShafts.value = t.shaftsSoft.texture;
            u.tBeams.value = t.beamsSoft.texture;
            u.uBeamColor.value.copy(this.sun.color).multiplyScalar(LIGHT.beams.colour * beams);
            u.uAoTexel.value.set(1 / t.ao.width, 1 / t.ao.height);
            u.uTexel.value.set(1 / t.scene.width, 1 / t.scene.height);
            u.uSoftFar.value = this.softDistance === false ? 0 : InselAdventure.Upscale.softness(share[0]);
            u.uDetail.value = (/** @type {any} */ (this)).groundDetail ? (/** @type {any} */ (this)).groundDetail.value : 1;
            u.uAoOn.value = this.quality === "high" && !plain ? 1 : 0;
            u.uBloom.value = plain ? 0 : BLOOM;
            u.uShaftColor.value.copy(this.sun.color).multiplyScalar(0.55 * shaft * Math.min(1, this.sun.intensity));
            u.uExposure.value = renderer.toneMappingExposure * this.adaptEye(camera);
            /* Into the history picture, then enlarged to the screen; the other
               history picture is what calm() looks into. */
            u.tHistory.value = t.history[this.historyAt].texture;
            /* No history while the first frames settle after loading: a stale
               first picture smeared and snapped back instead of moving. */
            this.frames = (this.frames || 0) + 1;
            u.uHistoryOn.value = this.historyReady && this.frames > 120 ? 1 : 0;
            this.historyAt = 1 - this.historyAt;
            this.draw(p.final, t.history[this.historyAt]);
            this.enlarge(t.history[this.historyAt]);
            u.uPrevViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            this.historyReady = true;
            renderer.autoClear = autoClear;
        }
        /** The mean over 4 x 4 pixels of one picture into another of its size. @param {any} from @param {any} to */
        soften(from, to) {
            const u = this.passes.aoBlur.uniforms;
            u.tMap.value = from.texture;
            u.uTexel.value.set(1 / from.width, 1 / from.height);
            this.draw(this.passes.aoBlur, to);
        }
        /** Draws the beams of light between the trunks. @param {any} camera @param {any} depth of the scene @returns {number} how strong they are, 0: there are none */
        drawWoodBeams(camera, depth) {
            const map = this.sun.shadow.map, outside = this.woodBeams && !this.sheltered && this.dive.w <= 0;
            const strength = map && outside ? InselAdventure.WoodBeams.strength(this.canopy, this.night, this.beam, this.sun.intensity) : 0;
            if (!strength) {
                return 0;
            }
            const /** @type {any} */ t = this.targets, p = this.passes, u = p.beams.uniforms;
            u.tDepth.value = depth;
            u.uInvProj.value = camera.projectionMatrixInverse;
            u.uCamera.value = camera.matrixWorld;
            u.tShadow.value = map.depthTexture;
            u.uSunMatrix.value = this.gpu ? this.shadow.matrix.value : this.sun.shadow.matrix;
            u.uCorner.value = this.gpu ? 0 : close[CLOSE_SHARE];
            this.draw(p.beams, t.beams);
            this.soften(t.beams, t.beamsSoft);
            return strength;
        }
        /**
         * The eye gets used to the light in about a second, however fast pictures come.
         * @param {any} camera
         * @returns {number}
         */
        adaptEye(camera) {
            const look = camera.getWorldDirection(this.look), now = this.uniforms.uTime.value;
            const wanted = Atmosphere.exposure(this.sheltered ? 0 : look.dot(this.sunDir) * Math.min(1, this.sun.intensity / 3),
                this.sheltered ? 0 : look.y, this.canopy, this.night);
            this.eye += (wanted - this.eye) * (1 - Math.exp(-1.2 * Math.max(0, now - this.eyeTime)));
            this.eyeTime = now;
            return this.eye;
        }
        /**
         * How bright the picture is made. Towards the sun and the open sky the eye closes a
         * little; a wood is dark by day, and at night the eye opens wide under its trees.
         * @param {number} glare how much one looks into the sun, below 0: away from it
         * @param {number} up height of the view, -1..1
         * @param {number} canopy 0..1 under trees
         * @param {number} night 0..1
         */
        static exposure(glare, up, canopy, night) {
            const day = 1 - night;
            return (1 - 0.20 * Math.max(0, glare) - 0.06 * Math.max(0, up) * day) * (1 + canopy * (0.38 * night - 0.10 * day));
        }
        /** Brings the finished picture to the size of the screen. */
        enlarge(from) {
            this.passes.enlarge.uniforms.tMap.value = from.texture;
            this.passes.enlarge.uniforms.uSharpen.value = InselAdventure.Upscale.sharpness(share[0]);
            this.draw(this.passes.enlarge, null);
        }

        /** Feed real frame times; returns true when the level changed. */
        monitor(seconds) {
            const change = this.governor.add(seconds);
            if (!change) {
                return false;
            }
            /* A level the player chose stays; only the number of pixels follows the machine. */
            if (this.fixedQuality && change !== "scale") {
                this.governor.settle(); this.applyScale(); return false;
            }
            this.applyScale();
            if (change === "scale") {
                return false;
            }
            const level = LEVELS[LEVELS.indexOf(this.quality) + (change === "level" ? -1 : 1)];
            if (!level) {
                this.governor.settle(); return false;
            }
            this.setQuality(level);
            return true;
        }
        /** Pixels per CSS pixel at full resolution, after the window changed. */
        setPixelRatio(ratio) {
            this.pixelRatio = ratio;
            this.applyScale();
        }
        /** These textures are read as sharply at a flat angle as the quality level allows. */
        setSurfaces(textures) {
            this.surfaces = textures.filter(Boolean); this.applyDetail();
        }
        applyDetail() {
            const renderer = this.renderer, most = SHARPNESS[this.quality];
            this.sun.shadow.radius = this.shadowRadius * (this.quality === "low" ? -1 : 1);
            this.surfaces.forEach(function (texture) {
                if (texture.anisotropy === most) {
                    return;
                }
                texture.anisotropy = most;
                if (renderer.isWebGPURenderer) {
                    InselAdventure.WebGpuSteady.resample(renderer, texture); return;
                }
                /* Already on the graphics card: change it there instead of sending it all again. */
                const gl = renderer.getContext(), more = renderer.extensions.get("EXT_texture_filter_anisotropic"), there = renderer.properties.get(texture).__webglTexture;
                if (!there || !more) {
                    return;
                }
                renderer.state.bindTexture(gl.TEXTURE_2D, there);
                gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(most, renderer.capabilities.getMaxAnisotropy()));
            });
        }
        applyScale() {
            const renderer = this.renderer;
            if (renderer.getPixelRatio() !== this.pixelRatio) {
                renderer.setPixelRatio(this.pixelRatio);
            }
            const size = renderer.getDrawingBufferSize(this.sizeTmp || (this.sizeTmp = new this.THREE.Vector2()));
            share[0] = this.testShare(InselAdventure.FrameGovernor.share(this.quality, size.x * size.y, this.governor.scale));
        }
        setQuality(level) {
            if (LEVELS.indexOf(level) < 0 || level === this.quality) {
                return;
            }
            this.quality = level;
            this.applyScale();
            this.applyDetail();
            this.disposeTargets();
            if (level === "low") {
                /* WebGPU keeps it and turns it dark, or all shaders would be written anew. */
                if (this.gpu) {
                    this.scene.environmentIntensity = 0;
                } else {
                    this.scene.environment = null;
                }
            } else {
                this.envHour = -99;
            }
            const detail = skyDetail(level);
            if (this.sky.material.defines.OCTAVES !== detail.OCTAVES) {
                this.sky.material.defines = detail;
                this.sky.material.needsUpdate = true;
            }
        }
    }
    Atmosphere.install = install;

    Atmosphere.cave = cave;
    Atmosphere.embers = embers;
    Atmosphere.torch = torch;
    InselAdventure.Atmosphere = Atmosphere;
})(typeof window !== "undefined" ? window : globalThis);
