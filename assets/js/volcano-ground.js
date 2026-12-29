/**
 * Insel Adventure - the bare ground of the volcano: loose lava gravel with lumps of
 * slag, fields burnt red, drifts of ash, rills that run down from the crater and
 * crusts of sulfur around it. Colours and measures are in data/volcano-ground.js.
 *
 * It is one more piece of the ground shader and needs no texture of its own. It comes
 * after GroundCover.surface and NatureModels.rock, whose textures and results it uses:
 * the stones come from their gravel, sand and rock.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const HEAD = [
        "uniform vec4 uVolcano;       // x, z, radius, relief",
        "uniform vec4 uVolcanoReach;  // ground and sulfur: all of it, none",
        "uniform vec4 uVolcanoShare;  // rust, ash, rills around, their depth",
        "uniform vec3 uCinder, uBasalt, uRust, uAsh, uSulfur;",
        "/* Loose stones, height and grey: lumps of slag among gravel. */",
        "vec2 cinderAt(vec2 at, float fine) {",
        "  vec4 lumps = texture2D(uGravel, at / 7.3 + 0.19);",
        "  float stones = texture2D(uGravel, mat2(0.6, 0.8, -0.8, 0.6) * at / 2.3).a;",
        "  float chips = texture2D(uGravel, mat2(-0.8, 0.6, -0.6, -0.8) * at / 0.83 + 0.5).a;",
        "  return vec2(lumps.a * 0.50 + stones * mix(0.20, 0.40, fine) + (chips - 0.4) * 0.22 * fine, dot(lumps.rgb, vec3(0.8)));",
        "}",
        "/* From three sides, so that they are not drawn out where it is steep. */",
        "vec2 cinder(vec3 at, vec3 sides, float fine) {",
        "  vec2 sum = vec2(0.0);",
        "  if (sides.x > 0.0) sum += cinderAt(at.zy, fine) * sides.x;",
        "  if (sides.y > 0.0) sum += cinderAt(at.xz, fine) * sides.y;",
        "  if (sides.z > 0.0) sum += cinderAt(at.xy, fine) * sides.z;",
        "  return sum;",
        "}"].join("\n");

    const GROUND = [
        "{",
        "  vec2 fromCrater = vSurface.xz - uVolcano.xy;",
        "  float metres = length(fromCrater), radii = metres / uVolcano.z;",
        "  if (radii < uVolcanoReach.y + 0.08) {",
        "    vec2 xz = vSurface.xz, turned = mat2(0.8, -0.6, 0.6, 0.8) * xz;",
        "    float away = length(vViewPosition), fine = exp(-away * 0.040), middle = exp(-away * 0.006);",
        "    vec3 up = normalize(vRockNormal);",
        "    float broad = texture2D(uSand, turned / 61.0).a, patchy = texture2D(uGravel, turned.yx / 97.0 + 0.4).a;",
        "    float wide = texture2D(uMeadow, xz / 173.0 + 0.11).a, wider = texture2D(uLitter, turned / 241.0 + 0.63).a;",
        "    /* Grass, water and mud keep their own ground; the border is ragged. */",
        "    vec3 sides = rockWeights(up);",
        "    vec2 loose = cinder(vSurface, sides, fine);",
        "    float stones = loose.x;",
        "    float volcanic = 1.0 - smoothstep(uVolcanoReach.x, uVolcanoReach.y, radii + (broad - 0.5) * 0.10 + (patchy - 0.4) * 0.08);",
        "    volcanic *= 1.0 - 0.92 * smoothstep(0.22, 0.62, vGround.x + (0.45 - stones) * 0.5 * middle);",
        "    volcanic *= (1.0 - smoothstep(1.0, 1.4, vGround.y)) * (1.0 - smoothstep(0.1, 0.5, max(max(vSoft.x, vSoft.y), max(vSoft.z, vSoft.w))));",
        "    if (volcanic > 0.003) {",
        "      float steep = 1.0 - smoothstep(0.60, 0.80, up.y + (stones - 0.45) * 0.12 * middle);",
        "      /* Light and shade of the loose stones, from the slope of their height. */",
        "      float step1 = mix(0.16, 0.05, fine);",
        "      vec3 along = normalize(cross(up, vec3(0.0, 0.0, 1.0))), down = cross(up, along);",
        "      vec3 relief = along * (stones - cinder(vSurface + along * step1, sides, fine).x) + down * (stones - cinder(vSurface + down * step1, sides, fine).x);",
        "      relief *= 0.24 * middle / step1;",
        "",
        "      /* Streams of old lava and fields of slag, drawn out down the slope. */",
        "      float around = atan(fromCrater.y, fromCrater.x);",
        "      float tongue = 0.5 + 0.25 * sin(around * 17.0 + broad * 5.0 + radii * 6.0) + 0.25 * sin(around * 41.0 - patchy * 6.0 + radii * 11.0);",
        "      float rust = smoothstep(0.98 - uVolcanoShare.x, 1.22 - uVolcanoShare.x, wide * 0.55 + tongue * 0.45 + (broad - 0.5) * 0.5 + (stones - 0.45) * 0.4 * middle);",
        "      float drift = wider * 0.6 + broad * 0.6 + (1.0 - tongue) * 0.25 + (0.45 - stones) * 0.9 * middle;",
        "      float ash = smoothstep(1.02 - uVolcanoShare.y, 1.30 - uVolcanoShare.y, drift) * smoothstep(0.74, 0.90, up.y);",
        "",
        "      /* Rills: they wander, and vanish where they would be finer than a pixel. */",
        "      float spacing = 6.2832 * metres / uVolcanoShare.z;",
        "      float turn = around * uVolcanoShare.z + broad * 9.0 + patchy * 7.0 + sin(metres * 0.11 + around * 9.0) * 0.7;",
        "      float rill = pow(0.5 + 0.5 * sin(turn), 3.0) * smoothstep(0.30, 0.60, texture2D(uGravel, xz / 41.0 + 0.7).a * 0.6 + tongue * 0.5);",
        "      rill *= uVolcanoShare.w * smoothstep(1.5, 4.0, spacing) * (1.0 - smoothstep(0.10, 0.35, away * 0.0014 / spacing)) * smoothstep(0.995, 0.96, up.y);",
        "      vec3 across = vec3(-fromCrater.y, 0.0, fromCrater.x) / max(metres, 1.0);",
        "      relief -= across * cos(turn) * rill * 0.55;",
        "",
        "      vec3 tone = mix(uCinder, uRust, rust * 0.85);",
        "      tone *= 0.30 + 1.65 * mix(0.45, stones, middle);",
        "      /* Every lump has its own grey. */",
        "      tone *= 0.80 + 0.45 * loose.y * middle + 0.2 * (1.0 - middle);",
        "      float grain = texture2D(uSand, turned / 1.9).a;",
        "      tone = mix(tone, uAsh * (0.72 + 0.5 * mix(0.5, grain, middle)), ash * 0.80);",
        "      relief *= 1.0 - ash * 0.65;",
        "      tone *= 1.0 - rill * 0.42;",
        "      float wisps = texture2D(uLitter, xz / 29.0 + 0.2).a * 0.5 + texture2D(uMeadow, turned / 67.0).a * 0.5;",
        "      float sulfur = (1.0 - smoothstep(uVolcanoReach.z, uVolcanoReach.w, radii + (broad - 0.5) * 0.12)) * smoothstep(0.68, 0.88, wisps * 0.55 + wide * 0.45 + (0.45 - stones) * 0.35 * middle);",
        "      tone = mix(tone, uSulfur * (0.5 + 0.9 * stones), sulfur * 0.55);",
        "      tone *= 0.72 + 0.56 * wide + 0.25 * (broad - 0.5);",
        "",
        "      /* Solid basalt where nothing loose holds. */",
        "      vec4 face = rockTriplanar(uRockSurface, vRockPos / 4.1, sides);",
        "      vec4 mass = rockTriplanar(uRockSurface, vRockPos.yzx / 23.0 + 0.3, rockWeights(up.yzx));",
        "      vec3 cliff = mix(uBasalt, uRust, rust * 0.45) * (0.35 + 1.15 * mix(0.5, face.a, middle)) * (0.60 + 0.80 * mass.a);",
        "      tone = mix(tone, cliff, steep);",
        "      relief = mix(relief, rockReliefWorld, steep);",
        "",
        "      diffuseColor.rgb = mix(diffuseColor.rgb, tone, volcanic);",
        "      rockReliefWorld = mix(rockReliefWorld, relief * uVolcano.w, volcanic);",
        "      rockRoughness = mix(rockRoughness, 0.97 - 0.10 * steep, volcanic);",
        "      gSurfaceHeight *= 1.0 - volcanic; gDamp *= 1.0 - volcanic;",
        "      rockBare = max(rockBare, volcanic);",
        "    }",
        "  }",
        "}"].join("\n");

    /**
     * Put the volcanic ground on the material of the terrain.
     * @param {any} THREE @param {any} material
     * @param {{ x: number, z: number, r: number }} volcano
     */
    function dress(THREE, material, volcano) {
        const rule = InselAdventure.GameData.volcanoGround, colors = rule.colors;
        /** @type {Record<string, { value: any }>} */
        const uniforms = {
            uVolcano: { value: new THREE.Vector4(volcano.x, volcano.z, volcano.r, rule.relief) },
            uVolcanoReach: { value: new THREE.Vector4(rule.reach[0], rule.reach[1], rule.sulfur[0], rule.sulfur[1]) },
            uVolcanoShare: { value: new THREE.Vector4(rule.rust, rule.ash, rule.rills.count, rule.rills.depth) },
            uCinder: { value: new THREE.Color(colors.cinder) }, uBasalt: { value: new THREE.Color(colors.basalt) },
            uRust: { value: new THREE.Color(colors.rust) }, uAsh: { value: new THREE.Color(colors.ash) },
            uSulfur: { value: new THREE.Color(colors.sulfur) }
        };
        const before = material.onBeforeCompile, key = material.customProgramCacheKey();
        /** @param {any} shader @param {any} renderer */
        material.onBeforeCompile = function (shader, renderer) {
            before.call(material, shader, renderer);
            Object.assign(shader.uniforms, uniforms);
            shader.fragmentShader = shader.fragmentShader
                .replace("void main() {", HEAD + "\nvoid main() {")
                .replace("#include <roughnessmap_fragment>", GROUND + "\n#include <roughnessmap_fragment>");
        };
        material.customProgramCacheKey = function () {
            return key + "+volcano-ground";
        };
        return material;
    }

    InselAdventure.VolcanoGround = { dress: dress };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.VolcanoGround;
    }
})(typeof window !== "undefined" ? window : globalThis);
