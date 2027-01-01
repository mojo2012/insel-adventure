/**
 * Insel Adventure - ground surface, grass and reeds.
 *
 * - GroundCover.surface: textured terrain (meadow, forest floor, sand,
 *   gravel, mud, morass and bog) with relief, blended by height so borders look ragged.
 * - GroundCover.Grass: real grass blades around the player, streamed in
 *   tiles, colored like the ground below and bent by wind and the player.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;
    const tools = InselAdventure.NatureModels.textureTools;

    /* ---------- Ground textures: alpha holds the surface height ---------- */
    const SIZE = 512;

    /** Paint on a canvas; draw(ctx, wrapped, r). Brightness becomes height. */
    function painted(THREE, seed, draw) {
        const cv = global.document.createElement("canvas");
        cv.width = cv.height = SIZE;
        const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d", { willReadFrequently: true }));
        /** Repeat a stroke across the borders so the texture tiles. */
        function wrapped(x, y, margin, paint) {
            for (let ox = -SIZE; ox <= SIZE; ox += SIZE) {
                for (let oy = -SIZE; oy <= SIZE; oy += SIZE) {
                    const px = x + ox, py = y + oy;
                    if (px > -margin && px < SIZE + margin && py > -margin && py < SIZE + margin) {
                        paint(px, py);
                    }
                }
            }
        }
        draw(ctx, wrapped, tools.randomSource(seed));
        const src = ctx.getImageData(0, 0, SIZE, SIZE).data, data = new Uint8Array(src.length);
        for (let i = 0; i < src.length; i += 4) {
            data[i] = src[i]; data[i + 1] = src[i + 1]; data[i + 2] = src[i + 2];
            data[i + 3] = Math.min(255, (src[i] * 0.35 + src[i + 1] * 0.5 + src[i + 2] * 0.15) * 1.5);
        }
        return tools.dataTexture(THREE, data, SIZE, SIZE, true);
    }
    function meadowTexture(THREE) {
        return painted(THREE, 424242, function (ctx, wrapped, r) {
            ctx.fillStyle = "hsl(70,20%,30%)"; ctx.fillRect(0, 0, SIZE, SIZE);
            let i;
            for (i = 0; i < 260; i++) {
                const s = 6 + r() * 26, tone = "hsla(" + (34 + r() * 60) + ",26%," + (20 + r() * 22) + "%,0.22)";
                wrapped(r() * SIZE, r() * SIZE, 60, function (x, y) {
                    ctx.fillStyle = tone; ctx.beginPath(); ctx.arc(x, y, s, 0, 6.3); ctx.fill();
                });
            }
            ctx.lineCap = "round";
            for (i = 0; i < 9500; i++) {
                const layer = i / 9500, len = 7 + r() * 15, a = r() * 6.283, bend = (r() - 0.5) * 9;
                const dx = Math.cos(a) * len, dy = Math.sin(a) * len, dry = r() < 0.13;
                ctx.strokeStyle = dry ? "hsla(46,34%," + (38 + layer * 24) + "%,0.8)"
                    : "hsla(" + (74 + r() * 26) + "," + (24 + r() * 16) + "%," + (20 + layer * 34 + r() * 8) + "%,0.85)";
                ctx.lineWidth = 1 + r() * 1.4;
                wrapped(r() * SIZE, r() * SIZE, 24, function (x, y) {
                    ctx.beginPath(); ctx.moveTo(x, y);
                    ctx.quadraticCurveTo(x + dx * 0.5 - dy / len * bend, y + dy * 0.5 + dx / len * bend, x + dx, y + dy);
                    ctx.stroke();
                });
            }
            /* Clover between the blades. */
            for (i = 0; i < 170; i++) {
                const c0 = r() * 3, green = "hsl(" + (88 + r() * 20) + ",28%," + (32 + r() * 18) + "%)";
                wrapped(r() * SIZE, r() * SIZE, 10, function (x, y) {
                    ctx.fillStyle = green;
                    for (let k = 0; k < 3; k++) {
                        ctx.beginPath(); ctx.arc(x + Math.cos(c0 + k * 2.1) * 3.2, y + Math.sin(c0 + k * 2.1) * 3.2, 2.9, 0, 6.3); ctx.fill();
                    }
                });
            }
        });
    }
    function litterTexture(THREE) {
        return painted(THREE, 515151, function (ctx, wrapped, r) {
            ctx.fillStyle = "hsl(30,30%,13%)"; ctx.fillRect(0, 0, SIZE, SIZE);
            let i;
            for (i = 0; i < 220; i++) {
                const s = 8 + r() * 26, tone = r() < 0.35 ? "hsla(84,34%,17%,0.28)" : "hsla(28,30%," + (9 + r() * 14) + "%,0.3)";
                wrapped(r() * SIZE, r() * SIZE, 60, function (x, y) {
                    ctx.fillStyle = tone; ctx.beginPath(); ctx.arc(x, y, s, 0, 6.3); ctx.fill();
                });
            }
            /* Needles below, fallen leaves above. */
            for (i = 0; i < 3400; i++) {
                const a = r() * 6.283, l = 5 + r() * 9;
                ctx.strokeStyle = "hsla(" + (22 + r() * 18) + ",38%," + (16 + r() * 20) + "%,0.8)";
                ctx.lineWidth = 0.9 + r() * 0.7;
                wrapped(r() * SIZE, r() * SIZE, 16, function (x, y) {
                    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
                });
            }
            for (i = 0; i < 780; i++) {
                const layer = i / 780, len = 11 + r() * 14, ang = r() * 6.283;
                const hue = r() < 0.16 ? 62 + r() * 20 : 20 + r() * 22, light = 14 + layer * 18 + r() * 8;
                wrapped(r() * SIZE, r() * SIZE, 30, function (x, y) {
                    tools.drawLeaf(ctx, x, y, ang, len, len * 0.36, hue, 38, light);
                });
            }
            /* A few twigs. */
            for (i = 0; i < 26; i++) {
                const ta = r() * 6.283, tl = 24 + r() * 46, shade = 24 + r() * 14;
                wrapped(r() * SIZE, r() * SIZE, 75, function (x, y) {
                    ctx.strokeStyle = "hsl(28,24%," + shade + "%)"; ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ta) * tl, y + Math.sin(ta) * tl); ctx.stroke();
                });
            }
        });
    }
    /** Wind ripples, fine grain and a few shell fragments. */
    function sandTexture(THREE) {
        const data = new Uint8Array(SIZE * SIZE * 4), r = tools.randomSource(131313);
        let i;
        for (let y = 0; y < SIZE; y++) {
            for (let x = 0; x < SIZE; x++) {
                const u = x / SIZE, v = y / SIZE;
                i = (y * SIZE + x) * 4;
                const warp = tools.tileFbm(u, v, 3, 3, 3, 611) * 2.6 + tools.tileFbm(u, v, 9, 9, 2, 621) * 0.5;
                const wave = 0.5 + 0.5 * Math.sin((v * 13 + u * 2 + warp) * 6.2832);
                const calm = smooth(0.38, 0.62, tools.tileFbm(u, v, 3, 3, 2, 631));
                const ripple = mix(0.5, Math.pow(wave, 1.4), calm * 0.8);
                const grain = r(), broad = tools.tileFbm(u, v, 5, 5, 4, 641);
                let tone = 0.76 + (ripple - 0.5) * 0.09 + (broad - 0.5) * 0.18 + (grain - 0.5) * 0.10;
                if (grain > 0.988) {
                    tone -= 0.22;
                }
                data[i] = 255 * clamp01(tone); data[i + 1] = 250 * clamp01(tone); data[i + 2] = 238 * clamp01(tone - 0.01);
                data[i + 3] = 255 * clamp01(0.25 + ripple * 0.45 + (broad - 0.5) * 0.4 + grain * 0.06);
            }
        }
        for (let n = 0; n < 46; n++) {
            const cx = r() * SIZE, cy = r() * SIZE, a = 1.2 + r() * 2.2, b = a * (0.5 + r() * 0.4), pale = r() < 0.6 ? 1.0 : 0.62;
            for (let oy = -4; oy <= 4; oy++) {
                for (let ox = -4; ox <= 4; ox++) {
                    if (ox * ox / (a * a) + oy * oy / (b * b) > 1) {
                        continue;
                    }
                    i = ((Math.floor(cy + oy + SIZE) % SIZE) * SIZE + Math.floor(cx + ox + SIZE) % SIZE) * 4;
                    data[i] = 246 * pale; data[i + 1] = 236 * pale; data[i + 2] = 224 * pale; data[i + 3] = 225;
                }
            }
        }
        return tools.dataTexture(THREE, data, SIZE, SIZE, true);
    }
    /** Rounded pebbles in two sizes, lying in sand. */
    function gravelTexture(THREE) {
        const data = new Uint8Array(SIZE * SIZE * 4), r = tools.randomSource(717171);
        function pebbles(cells) {
            const list = [];
            for (let k = 0; k < cells * cells; k++) {
                list.push([r(), r(), 0.32 + r() * 0.26, r(), r() * 3.14, 0.65 + r() * 0.35]);
            }
            return function (u, v) {
                const gx = u * cells, gy = v * cells, ix = Math.floor(gx), iy = Math.floor(gy);
                let best = null, top = 0;
                for (let oy = -1; oy <= 1; oy++) {
                    for (let ox = -1; ox <= 1; ox++) {
                        const p = list[((iy + oy + cells) % cells) * cells + (ix + ox + cells) % cells];
                        const dx = gx - ix - ox - p[0], dy = gy - iy - oy - p[1], c = Math.cos(p[4]), s = Math.sin(p[4]);
                        const d = Math.hypot(dx * c + dy * s, (dy * c - dx * s) / p[5]) / p[2];
                        if (d < 1) {
                            const h = Math.sqrt(1 - d * d) * (0.5 + p[2]); if (h > top) {
                                top = h; best = p;
                            }
                        }
                    }
                }
                return best && [top, best[3]];
            };
        }
        const large = pebbles(13), small = pebbles(38);
        for (let y = 0; y < SIZE; y++) {
            for (let x = 0; x < SIZE; x++) {
                const u = x / SIZE, v = y / SIZE, i = (y * SIZE + x) * 4;
                const broad = tools.tileFbm(u, v, 5, 5, 4, 711), grain = r();
                let tone = 0.52 + (broad - 0.5) * 0.35 + (grain - 0.5) * 0.12, h = 0.12 + broad * 0.12, warm = 1;
                const bare = tools.tileFbm(u, v, 3, 3, 3, 721);
                const a = large(u, v), b = small(u, v);
                let hit = null, base = 0;
                if (b && b[1] > bare * 0.9) {
                    hit = b; base = b[0] * 0.30;
                }
                if (a && a[1] > 0.35 + bare * 0.4 && a[0] * 0.7 > base) {
                    hit = a; base = a[0] * 0.7;
                }
                if (hit) {
                    const id = (hit[1] * 37.7) % 1;
                    h = 0.2 + base;
                    tone = (0.42 + id * 0.42) * (0.62 + 0.45 * hit[0]) + (grain - 0.5) * 0.05;
                    warm = 0.55 + ((hit[1] * 91.3) % 1) * 0.45;
                }
                data[i] = 255 * clamp01(tone); data[i + 1] = 255 * clamp01(tone * mix(1.0, 0.95, warm));
                data[i + 2] = 255 * clamp01(tone * mix(1.0, 0.84, warm)); data[i + 3] = 255 * clamp01(h);
            }
        }
        return tools.dataTexture(THREE, data, SIZE, SIZE, true);
    }
    /** scans: see PhotoScans; else everything is painted. */
    function textures(THREE, scans) {
        if (scans) {
            const out = {};
            ["meadow", "litter", "sand", "gravel"].forEach(function (name) {
                out[name] = tools.dataTexture(THREE, scans[name], scans.size, scans.size, true);
            });
            out.mud = tools.dataTexture(THREE, scans.mud, scans.mudSize, scans.mudSize, false);
            return out;
        }
        return { mud: tools.dataTexture(THREE, new Uint8Array([128, 128, 128, 128]), 1, 1, false), meadow: meadowTexture(THREE), litter: litterTexture(THREE), sand: sandTexture(THREE), gravel: gravelTexture(THREE) };
    }

    /* Waves of the near micro-relief: along x, along z, share; its height in metres; from and to which steepness it grows. */
    const RELIEF = { waves: /** @type {[number, number, number][]} */ ([[0.83, 0.61, 0.5], [-0.47, 1.37, 0.3], [2.11, 2.11, 0.2]]), high: 0.04, level: [0.35, 0.8] };
    /**
     * So many metres the ground rises or dips at a point of the height grid, by a smooth noise of its place, to break up
     * flat stretches. up: height of its normal. Between the points it runs straight (IslandGround.reliefAt): finer ground
     * that worked it out for itself would not meet the coarse one, and the sky would show through the gap.
     * @param {number} x @param {number} z @param {number} up
     */
    function relief(x, z, up) {
        return RELIEF.high * smooth(RELIEF.level[0], RELIEF.level[1], up) * RELIEF.waves.reduce((sum, [alongX, alongZ, share]) => sum + Math.sin(x * alongX + z * alongZ) * share, 0);
    }

    /**
     * Terrain material. The geometry carries aRelief: relief(), aGround: meadow, sand or gravel,
     * and forest-floor amounts per vertex, and aSoft: mud, morass, bog and one
     * minus gravel (soft-ground.js). Geometry without aSoft reads (0, 0, 0, 1),
     * which is none of them.
     */
    function surface(material, tex, pits, doors, treeShade, pitMouths, /** @type {{ value: number } | undefined} */ groundDetail) {
        material.onBeforeCompile = function (/** @type {any} */ shader) {
            shader.uniforms.uTreeShade = treeShade;
            shader.uniforms.uGroundDetail = groundDetail || { value: 1 };
            shader.uniforms.uGroundTime = { value: 0 };
            material.userData.groundTime = shader.uniforms.uGroundTime;
            shader.uniforms.uMeadow = { value: tex.meadow };
            shader.uniforms.uLitter = { value: tex.litter };
            shader.uniforms.uSand = { value: tex.sand };
            shader.uniforms.uGravel = { value: tex.gravel };
            shader.uniforms.uMud = { value: tex.mud };
            shader.uniforms.uPits = pits;
            shader.uniforms.uPitMouths = pitMouths;
            shader.uniforms.uDoors = doors;
            shader.vertexShader = shader.vertexShader
                .replace("#include <common>", "#include <common>\nattribute vec3 aGround;\nattribute vec4 aSoft;\nattribute float aRelief;\nvarying vec4 vSoft;\nvarying vec3 vGround;\nvarying vec3 vSurface;\nvarying float vUp;\nuniform float uGroundDetail;")
                .replace("#include <begin_vertex>", [
                    "#include <begin_vertex>",
                    "vGround = aGround;",
                    "vSoft = vec4(aSoft.xyz, 1.0 - aSoft.w);",
                    "vSurface = position;",
                    "vUp = normal.y;",
                    "/* Near micro-relief (the ground-detail slider), see relief(): it fades out",
                    "   with distance and never moves the ground the feet stand on. */",
                    "transformed.y += aRelief * min(uGroundDetail, 1.0) * exp(-distance(cameraPosition, position) * 0.012);"].join("\n"));
            shader.fragmentShader = shader.fragmentShader
                .replace("#include <common>", [
                    "#include <common>",
                    "uniform sampler2D uMeadow, uLitter, uSand, uGravel;",
                    "uniform sampler2D uMud;   // light, and height in alpha",
                    "varying vec3 vGround;",
                    "varying vec4 vSoft;",
                    "varying vec3 vSurface;",
                    "varying float vUp;",
                    "uniform vec4 uPits[" + pits.value.length + "];",
                    "uniform vec4 uPitMouths[" + pits.value.length + "];",
                    "uniform vec4 uDoors[" + doors.value.length + "];",
                    "uniform float uTreeShade;",
                    "uniform float uGroundDetail;",
                    "uniform float uGroundTime;",
                    "float gSurfaceHeight = 0.0, gWoods = 0.0, gPool = 0.0, gDamp = 0.0, gSnow = 0.0;",
                    "const vec3 MOSS = vec3(0.050, 0.070, 0.022);"].join("\n"))
                .replace("#include <clipping_planes_fragment>", [
                    "#include <clipping_planes_fragment>",
                    "/* Leave out the ground inside dug pits; PitModel fills the gap. */",
                    "for (int i = 0; i < " + pits.value.length + "; i++) {",
                    "  vec2 off = vSurface.xz - uPits[i].xy - uPitMouths[i].xy;",
                    "  if (dot(off, off) < 1.0) {",
                    "    float a = atan(off.y, off.x);",
                    "    float edge = " + InselAdventure.PitModel.RADIUS.toFixed(3) + " * (1.02 + 0.07 * sin(a * 3.0 + uPits[i].z) + 0.05 * sin(a * 5.0 + uPits[i].w));",
                    "    if (length(off) < edge * uPitMouths[i].z) discard;",
                    "  }",
                    "}",
                    "/* And in front of caves: a passage widens from inside (xy) to outside (zw). */",
                    "for (int i = 0; i < " + doors.value.length + "; i += 2) {",
                    "  vec2 along = uDoors[i].zw - uDoors[i].xy, off = vSurface.xz - uDoors[i].xy;",
                    "  float s = dot(off, along) / dot(along, along);",
                    "  if (s > 0.0 && s < 1.0) {",
                    "    vec4 door = uDoors[i + 1];",
                    "    float wide = mix(door.y, door.z, max(0.0, s - door.w) / (1.0 - door.w)) + 0.25;",
                    "    vec2 at = vec2(length(off - along * s) / wide, (vSurface.y - door.x) / (wide * 1.62));",
                    "    if (at.y > 0.02 && pow(at.x, 2.6) + pow(at.y, 2.6) < 1.0) discard;",
                    "  }",
                    "}"].join("\n"))
                .replace("#include <color_fragment>", [
                    "#include <color_fragment>",
                    "/* Bare rock covers the ground completely in places, see NatureModels.rock. */",
                    "#ifndef GROUND_SHOWN",
                    "#define GROUND_SHOWN true",
                    "#endif",
                    "gWoods = smoothstep(0.12, 0.55, vGround.z);",
                    "if (GROUND_SHOWN) {",
                    "  vec2 xz = vSurface.xz, turned = mat2(0.8, -0.6, 0.6, 0.8) * xz;",
                    "  float dist = length(vViewPosition);",
                    "  float near = exp(-dist * 0.012), detail = exp(-dist * 0.0021);",
                    "  /* Large, turned samples of the same textures hide the tiling. */",
                    "  float broad = texture2D(uSand, turned / 47.0).a, patchy = texture2D(uGravel, turned.yx / 83.0 + 0.4).a;",
                    "  vec4 meadow = texture2D(uMeadow, xz / 3.4);",
                    "  float meadowWide = texture2D(uMeadow, turned / 31.0 + 0.37).a;",
                    "  meadow.rgb = mix(vec3(0.118, 0.135, 0.066), meadow.rgb, 0.25 + 0.75 * detail) * (0.62 + 0.75 * meadowWide) * 3.0;",
                    "  vec4 litter = texture2D(uLitter, turned / 3.1);",
                    "  litter.rgb = mix(vec3(0.060, 0.040, 0.021), litter.rgb, 0.25 + 0.75 * detail) * (0.75 + 0.9 * broad) * 1.75;",
                    "  /* Cushions of moss between the leaves. */",
                    "  litter.rgb = mix(litter.rgb, MOSS * (0.6 + 1.3 * litter.a), smoothstep(0.42, 0.62, patchy + (litter.a - 0.4) * 0.35) * 0.75);",
                    "  vec4 sand = texture2D(uSand, xz / 4.2);",
                    "  sand.rgb = mix(vec3(0.53, 0.51, 0.46), sand.rgb, 0.3 + 0.7 * detail) * (1.15 + 0.7 * broad);",
                    "  vec4 gravel = texture2D(uGravel, turned / 2.7);",
                    "  gravel.rgb = mix(vec3(0.27, 0.25, 0.21), gravel.rgb, 0.12 + 0.88 * near) * (2.0 + 0.9 * broad);",
                    "  /* Sand by the sea, gravel along rivers and trails. */",
                    "  float stony = smoothstep(2.0, 3.2, vSurface.y + (patchy - 0.4) * 2.0);",
                    "  vec4 loose = mix(sand, gravel, stony);",
                    "  /* On slopes earth, with tongues of coarse scree; not on the walls of a trench in sand (meadow below 0, trenches.js). */",
                    "  float scree = smoothstep(0.42, 0.62, broad * 0.55 + patchy * 0.5 + (gravel.a - 0.5) * 0.25 * near);",
                    "  loose = mix(mix(vec4(vec3(0.50 + 0.45 * patchy + 0.30 * broad) * (0.55 + 1.5 * mix(0.32, litter.a, detail)) * vec3(1.0, 0.95, 0.86), litter.a), vec4(gravel.rgb * vec3(0.92, 0.93, 0.95), gravel.a), scree), loose, max(smoothstep(0.86, 0.95, vUp), smoothstep(0.0, 0.6, -vGround.x)));",
                    "  /* Height blending: grass grows between stones, not over them. */",
                    "  float green = smoothstep(0.30, 0.62, vGround.x + (meadow.a - loose.a) * 0.45 * near + (broad - 0.5) * 0.5);",
                    "  green *= step(0.01, vGround.x);",
                    "  float grit = clamp(vGround.y * 1.15, 0.0, 1.0);",
                    "  vec3 tone = mix(vec3(0.92), loose.rgb, grit);",
                    "  float wet = (1.0 - smoothstep(0.25, 0.85, vSurface.y + (broad - 0.5) * 0.5)) * grit * step(-0.3, vSurface.y);",
                    "  tone *= mix(vec3(1.0), vec3(0.60, 0.57, 0.55), wet);",
                    "  diffuseColor.rgb *= mix(tone, meadow.rgb, green);",
                    "  gSurfaceHeight = mix(loose.a * grit * mix(0.030, 0.055, stony), meadow.a * 0.014, green);",
                    "  float woods = smoothstep(0.28, 0.62, vGround.z * (0.62 + 0.75 * patchy) + (litter.a - meadow.a) * 0.4 * near) * green;",
                    "  diffuseColor.rgb = mix(diffuseColor.rgb, litter.rgb, woods * 0.88);",
                    "  gSurfaceHeight = mix(gSurfaceHeight, litter.a * 0.045, woods);",
                    "  /* Under the sea: rippled sand, darker silt further down. Lakes and river",
                    "     pools (aGround.y = 2): soft mud with drifted leaves. */",
                    "  float sea = smoothstep(-0.1, -0.7, vSurface.y), mud = smoothstep(1.15, 1.7, vGround.y);",
                    "  if (sea > 0.0) {",
                    "    float warp = broad * 5.0 + patchy * 3.0;",
                    "    float ripple = 0.5 + 0.5 * sin(dot(xz, vec2(0.35, 0.94)) * 7.0 + warp * 2.2 + sin(xz.x * 0.55) * 1.4);",
                    "    float silt = smoothstep(0.40, 0.66, broad) * 0.55 + smoothstep(-4.0, -16.0, vSurface.y) * 0.35;",
                    "    vec3 bed = mix(vec3(0.44, 0.37, 0.25), vec3(0.13, 0.125, 0.085), silt) * (0.62 + 0.55 * sand.a) * (0.86 + 0.22 * ripple * near);",
                    "    bed = mix(bed, gravel.rgb * vec3(0.20, 0.21, 0.17), smoothstep(0.58, 0.78, patchy) * 0.35);",
                    "    diffuseColor.rgb = mix(diffuseColor.rgb, bed, sea);",
                    "    gSurfaceHeight = mix(gSurfaceHeight, ripple * 0.035 + sand.a * 0.02, sea);",
                    "  }",
                    "  if (mud > 0.0) {",
                    "    vec3 bed = mix(vec3(0.105, 0.080, 0.050), vec3(0.055, 0.060, 0.032), smoothstep(0.35, 0.65, broad)) * (0.6 + 0.9 * sand.a);",
                    "    bed = mix(bed, litter.rgb * 0.8, smoothstep(0.50, 0.66, litter.a) * 0.45);",
                    "    diffuseColor.rgb = mix(diffuseColor.rgb, bed, mud);",
                    "    gSurfaceHeight = mix(gSurfaceHeight, sand.a * 0.012, mud);",
                    "    gWoods *= 1.0 - mud;",
                    "  }",
                    "  /* Gravel, mud, morass and bog, with ragged borders. */",
                    "  float softest = max(max(vSoft.x, vSoft.y), max(vSoft.z, vSoft.w));",
                    "  if (softest > 0.02) {",
                    "    float rag = (broad - 0.5) * 0.7 + (patchy - 0.4) * 0.5 + (litter.a - 0.35) * 0.3 * near;",
                    "    vec4 soft = smoothstep(0.30, 0.52, vSoft + rag) * smoothstep(0.02, 0.18, vSoft);",
                    "    vec3 stones = gravel.rgb * vec3(0.54, 0.52, 0.49);",
                    "    diffuseColor.rgb = mix(diffuseColor.rgb, stones, soft.w);",
                    "    gSurfaceHeight = mix(gSurfaceHeight, gravel.a * 0.055, soft.w);",
                    "    /* Hollows hold water: a few puddles in mud, more in morass, dark pools in bog. */",
                    "    float dip = 1.0 - (broad * 0.55 + patchy * 0.45 + (sand.a - 0.5) * 0.10);",
                    "    vec2 mudScan = texture2D(uMud, turned / 2.9).ra;",
                    "    float churned = (0.55 * sand.a + 0.45 * litter.a) * (0.45 + 1.1 * mix(0.5, mudScan.x, detail));",
                    "    vec3 mudTone = mix(vec3(0.150, 0.100, 0.058), vec3(0.082, 0.054, 0.031), smoothstep(0.35, 0.65, dip)) * (0.55 + 0.95 * churned);",
                    "    vec3 mireTone = mix(vec3(0.074, 0.060, 0.034), vec3(0.036, 0.032, 0.019), smoothstep(0.35, 0.65, dip)) * (0.55 + 0.95 * churned);",
                    "    mireTone = mix(mireTone, vec3(0.070, 0.092, 0.026) * (0.5 + litter.a), smoothstep(0.42, 0.60, patchy) * 0.55);",
                    "    float cushion = 0.6 * meadow.a + 0.4 * litter.a;",
                    "    vec3 bogTone = mix(vec3(0.118, 0.142, 0.040), vec3(0.185, 0.082, 0.040), smoothstep(0.40, 0.62, patchy));",
                    "    bogTone = mix(bogTone, vec3(0.215, 0.175, 0.075), smoothstep(0.52, 0.66, broad) * 0.7) * (0.45 + 1.0 * cushion);",
                    "    float wetGround = clamp(soft.x + soft.y + soft.z, 0.0, 1.0);",
                    "    vec3 tone3 = (mudTone * soft.x + mireTone * soft.y + bogTone * soft.z) / max(soft.x + soft.y + soft.z, 0.001);",
                    "    diffuseColor.rgb = mix(diffuseColor.rgb, tone3, wetGround);",
                    "    gSurfaceHeight = mix(gSurfaceHeight, (churned * 0.03 + mudScan.y * 0.040) * (soft.x + soft.y) + cushion * 0.045 * soft.z, wetGround);",
                    "    gPool = max(max(soft.x * smoothstep(0.63, 0.70, dip) * 0.75, soft.y * smoothstep(0.60, 0.69, dip) * 0.85), soft.z * smoothstep(0.62, 0.68, dip));",
                    "    gPool *= smoothstep(0.93, 0.985, vUp);",
                    "    gDamp = wetGround * (1.0 - 0.7 * soft.z);",
                    "    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.034, 0.025, 0.014), vec3(0.012, 0.010, 0.007), soft.z), gPool * 0.92);",
                    "    gSurfaceHeight *= 1.0 - 0.8 * gPool;",
                    "  }",
                    "  /* Mountain detail: multi-scale moss, lichen, dry alpine grass,",
                    "     scree and strata bands, so high slopes never read as one",
                    "     repeated texture. Fades out under snow and on dark basalt. */",
                    "  float alpine = smoothstep(30.0, 72.0, vSurface.y) * (1.0 - smoothstep(138.0, 172.0, vSurface.y));",
                    "  if (alpine > 0.01) {",
                    "    float lum = dot(diffuseColor.rgb, vec3(0.333));",
                    "    alpine *= smoothstep(0.05, 0.16, lum);",
                    "    float m1 = texture2D(uMeadow, xz / 61.0 + 0.21).a;",
                    "    float m2 = texture2D(uGravel, turned / 23.0 + 0.53).a;",
                    "    float m3 = texture2D(uLitter, xz / 9.0 + 0.77).a;",
                    "    float steep = 1.0 - smoothstep(0.55, 0.85, vUp);",
                    "    vec3 moss = vec3(0.16, 0.26, 0.11) * (0.7 + 0.7 * m3);",
                    "    vec3 lichen = vec3(0.55, 0.58, 0.42) * (0.75 + 0.6 * m2);",
                    "    vec3 dryGrass = vec3(0.48, 0.46, 0.24) * (0.7 + 0.7 * m1);",
                    "    vec3 scree = gravel.rgb * vec3(0.95, 0.92, 0.85);",
                    "    vec3 slopeTone = mix(dryGrass, moss, smoothstep(0.42, 0.75, m1));",
                    "    slopeTone = mix(slopeTone, lichen, smoothstep(0.55, 0.85, m2) * (0.35 + 0.65 * steep));",
                    "    slopeTone = mix(slopeTone, scree, smoothstep(0.35, 0.75, steep) * smoothstep(0.4, 0.8, m3));",
                    "    float strata = 0.5 + 0.5 * sin(vSurface.y * 0.85 + m1 * 7.0);",
                    "    slopeTone *= 1.0 - steep * strata * 0.28;",
                    "    diffuseColor.rgb = mix(diffuseColor.rgb, slopeTone, alpine * 0.62);",
                    "    gSurfaceHeight = mix(gSurfaceHeight, m2 * 0.05, alpine * steep);",
                    "  }",
                    "  /* Richer ground (a setting, to compare): fine grain near by, dry and",
                    "     damp patches over whole slopes, and more relief in the light.",
                    "     All in this shader, no new geometry. */",
                    "  if (uGroundDetail > 0.001) {",
                    "    float gd = uGroundDetail;",
                    "    /* Coarse enough to stay put: finer grain is smaller than a pixel",
                    "       and crawls as the camera moves, like noise over the ground. */",
                    "    float grain = texture2D(uGravel, xz / 1.7).a * 0.55 + texture2D(uSand, turned / 2.3).a * 0.45;",
                    "    float grainNear = exp(-dist * 0.06);",
                    "    /* The fine grain never grows past its tuned strength: stronger",
                    "       only makes it crawl like noise when the camera moves. */",
                    "    float grainGd = min(gd, 1.0);",
                    "    float fine = texture2D(uMeadow, turned / 2.6).a;",
                    "    float macro = texture2D(uLitter, xz / 145.0 + 0.31).a;",
                    "    float macro2 = texture2D(uSand, turned / 260.0 + 0.73).a;",
                    "    float dryPatch = smoothstep(0.42, 0.72, macro * 0.6 + macro2 * 0.4);",
                    "    float dampPatch = smoothstep(0.58, 0.30, macro * 0.5 + macro2 * 0.5);",
                    "    vec3 tint = mix(vec3(1.0), vec3(1.14, 1.05, 0.82), dryPatch * 0.55);",
                    "    tint *= mix(vec3(1.0), vec3(0.72, 0.76, 0.70), dampPatch * 0.6);",
                    "    diffuseColor.rgb *= mix(vec3(1.0), tint, gd);",
                    "    diffuseColor.rgb *= 1.0 + (0.24 * mix(0.5, grain, grainNear) - 0.12) * grainGd;",
                    "    diffuseColor.rgb *= 1.0 + (0.14 * mix(0.5, fine, grainNear) - 0.07) * grainGd;",
                    "    gSurfaceHeight += ((grain - 0.5) * 0.028 + (fine - 0.5) * 0.014) * grainNear * grainGd;",
                    "    /* Wind waves over the meadow: bright bands travelling with the",
                    "       wind, only where grass grows and near enough to see. */",
                    "    float wave = sin(xz.x * 0.11 + xz.y * 0.07 - uGroundTime * 1.6 + macro * 9.0);",
                    "    diffuseColor.rgb *= 1.0 + smoothstep(0.55, 1.0, wave) * 0.10 * gd * max(vGround.x, 0.0) * exp(-dist * 0.01);",
                    "  }",
                    "  /* Snow: drifts shaped by the wind, thin at the edges where stones show through. */",
                    "  float white = smoothstep(0.30, 0.68, vColor.b) * smoothstep(55.0, 80.0, vSurface.y);",
                    "  if (white > 0.01) {",
                    "    vec2 wind = vec2(dot(xz, vec2(0.88, 0.47)), dot(xz, vec2(-0.47, 0.88)));",
                    "    /* Wind works snow like sand: the same ripples, larger and softer. */",
                    "    float drifts = texture2D(uSand, wind / vec2(61.0, 23.0) + 0.3).a, ridges = texture2D(uSand, wind.yx / vec2(9.0, 13.0) + drifts * 0.15, 1.0).a;",
                    "    float deep = white + (drifts - 0.5) * 0.7 + (ridges - 0.5) * 0.25 - (gravel.a - 0.45) * 0.35 * near;",
                    "    gSnow = smoothstep(0.34, 0.52, deep);",
                    "    float light = 0.80 + 0.22 * (ridges - 0.5) + 0.30 * (drifts - 0.5) + 0.12 * (sand.a - 0.5) * near;",
                    "    vec3 snowTone = mix(vec3(0.52, 0.64, 0.84), vec3(0.80, 0.86, 0.96), clamp(light, 0.0, 1.0)) * (0.55 + 0.45 * light);",
                    "    diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.45, white * (1.0 - gSnow)), snowTone, gSnow);",
                    "    /* The snow swells over metres, not with every stone at its edge: a bank as steep",
                    "       as that border is ragged turned into dark, blocky lines. */",
                    "    float bank = smoothstep(0.20, 0.95, white + (drifts - 0.5) * 0.7);",
                    "    gSurfaceHeight = mix(gSurfaceHeight, sand.a * 0.02, gSnow) + ridges * 0.30 * bank;",
                    "  }",
                    "  gSurfaceHeight *= near;",
                    "}"].join("\n"))
                .replace("#include <lights_physical_fragment>", [
                    "roughnessFactor = mix(mix(roughnessFactor, 0.82, gDamp), 0.10, gPool);",
                    "#include <lights_physical_fragment>"].join("\n"))
                .replace("#include <lights_fragment_end>", [
                    "#include <lights_fragment_end>",
                    "/* Single crystals of the snow flash up as one walks past. */",
                    "#if NUM_DIR_LIGHTS > 0",
                    "if (gSnow > 0.5 && length(vViewPosition) < 26.0) {",
                    "  vec2 cell = floor(vSurface.xz * 55.0);",
                    "  float glint = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), turn = fract(glint * 91.7 + dot(normalize(vViewPosition), vec3(3.1, 5.3, 4.7)));",
                    "  reflectedLight.directSpecular += directionalLights[0].color * step(0.985, glint) * smoothstep(0.93, 1.0, turn) * 0.8 * smoothstep(26.0, 6.0, length(vViewPosition));",
                    "}",
                    "#endif",
                    "/* Puddles mirror the sky. */",
                    "#ifdef USE_FOG",
                    "if (gPool > 0.0) {",
                    "  vec3 look = normalize(vViewPosition);",
                    "  float glance = 0.03 + 0.97 * pow(1.0 - clamp(dot(normal, look), 0.0, 1.0), 4.0);",
                    "  reflectedLight.indirectSpecular += hazeColor(normalize((vec4(reflect(-look, normal), 0.0) * viewMatrix).xyz)) * min(glance, 0.6) * gPool * gPool * 0.5;",
                    "}",
                    "#endif",
                    "/* The forest floor lies in the shade of its crowns, with flecks of sun.",
                    "   Real shadows reach only so far; beyond them this takes over. */",
                    "if (gWoods > 0.0) {",
                    "  float fleck = texture2D(uSand, vSurface.xz / 23.0).a * 0.6 + texture2D(uGravel, vSurface.zx / 9.0).a * 0.4;",
                    "  float shade = gWoods * smoothstep(uTreeShade, uTreeShade + 24.0, length(vViewPosition));",
                    "  reflectedLight.directDiffuse *= 1.0 - shade * (1.0 - 0.75 * smoothstep(0.46, 0.68, fleck)) * 0.86;",
                    "  reflectedLight.indirectDiffuse *= 1.0 - 0.12 * gWoods;",
                    "}"].join("\n"))
                .replace("#include <normal_fragment_maps>", [
                    "#include <normal_fragment_maps>",
                    "{",
                    "  vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);",
                    "  vec3 r1 = cross(down, normal), r2 = cross(normal, across);",
                    "  float det = dot(across, r1);",
                    "  vec3 bump = sign(det) * (dFdx(gSurfaceHeight) * r1 + dFdy(gSurfaceHeight) * r2);",
                    "  normal = normalize(max(abs(det), 1e-9) * normal - bump);",
                    "}"].join("\n"));
        };
        material.customProgramCacheKey = function () {
            return "ground-surface";
        };
        return material;
    }

    /* ---------- Grass blades ---------- */
    const TILE = 12;
    const LEVELS = {
        high: { radius: 85, density: 5, near: 15 },
        medium: { radius: 36, density: 5, near: 11 },
        low: { radius: 24, density: 3, near: 0 },
        software: { radius: 18, density: 1.2, near: 0 }
    };
    /** Tall grass: fewer and bigger tufts, seen from farther away. */
    const TALL_TILE = 18;
    const TALL_LEVELS = {
        high: { radius: 90, density: 1.4, near: 12 },
        medium: { radius: 60, density: 1.1, near: 7 },
        low: { radius: 40, density: 0.9, near: 0 },
        software: { radius: 26, density: 0.5, near: 0 }
    };
    /** One tuft: ribbons that narrow to a point; height 1, bent outward. */
    function tuftGeometry(THREE, blades, segments, seed) {
        const r = tools.randomSource(seed), pos = [], side = [], root = [], index = [];
        for (let b = 0; b < blades; b++) {
            const a = b * 2.4 + r(), dist = 0.03 + Math.sqrt(r()) * 0.24, face = r() * 6.283;
            const lean = 0.10 + r() * 0.42, high = 0.55 + r() * 0.5;
            let width = 0.020 + r() * 0.016;   // wide enough to read on a slope
            if (segments < 3) {
                width *= 1.9;
            }
            const start = pos.length / 3;
            for (let k = 0; k <= segments; k++) {
                const t = k / segments, w = width * (1 - Math.pow(t, 1.8)), ends = k === segments ? 1 : 2;
                for (let e = 0; e < ends; e++) {
                    pos.push(Math.cos(a) * lean * t * t, high * t * (1 - 0.18 * lean * t), Math.sin(a) * lean * t * t);
                    const s = ends === 1 ? 0 : e ? 1 : -1;
                    side.push(Math.cos(face) * w * s, Math.sin(face) * w * s, t);
                    root.push(Math.cos(a) * dist, Math.sin(a) * dist, 0.78 + r() * 0.44);
                }
                if (k < segments) {
                    const o = start + k * 2;
                    index.push(o, o + 1, o + 2);
                    if (k < segments - 1) {
                        index.push(o + 1, o + 3, o + 2);
                    }
                }
            }
        }
        return {
            position: new THREE.Float32BufferAttribute(pos, 3), aSide: new THREE.Float32BufferAttribute(side, 3),
            aRoot: new THREE.Float32BufferAttribute(root, 3), index: index
        };
    }

    /**
     * One tuft of tall grass, height 1: arching leaves, and stalks that carry a
     * loose seed head. Stalks have 2 added to aRoot.z.
     */
    function tallTuftGeometry(THREE, leaves, stalks, segments, seed) {
        const r = tools.randomSource(seed), pos = [], side = [], root = [], index = [];
        for (let b = 0; b < leaves + stalks; b++) {
            const stalk = b >= leaves, a = b * 2.4 + r(), dist = Math.sqrt(r()) * 0.46, face = r() * 6.283;
            const lean = stalk ? 0.04 + r() * 0.16 : 0.10 + r() * r() * 0.5, high = stalk ? 0.84 + r() * 0.2 : 0.5 + r() * 0.42;
            const width = (0.006 + r() * 0.007) * (segments < 4 ? 2.2 : 1), start = pos.length / 3, vary = 0.8 + r() * 0.4;
            for (let k = 0; k <= segments; k++) {
                const t = k / segments, ends = k === segments ? 1 : 2;
                let w = width * (1 - Math.pow(t, 2.2));
                if (stalk) {
                    w = t > 0.65 ? (segments < 4 ? 0.013 : 0.0085) * (0.8 + r() * 0.4) : segments < 4 ? 0.007 : 0.0035;
                }
                for (let e = 0; e < ends; e++) {
                    const s = ends === 1 ? 0 : e ? 1 : -1;
                    pos.push(Math.cos(a) * lean * t * t, high * t * (1 - 0.3 * lean * t), Math.sin(a) * lean * t * t);
                    side.push(Math.cos(face) * w * s, Math.sin(face) * w * s, t);
                    root.push(Math.cos(a) * dist, Math.sin(a) * dist, vary + (stalk ? 2 : 0));
                }
                if (k < segments) {
                    const o = start + k * 2;
                    index.push(o, o + 1, o + 2);
                    if (k < segments - 1) {
                        index.push(o + 1, o + 3, o + 2);
                    }
                }
            }
        }
        return {
            position: new THREE.Float32BufferAttribute(pos, 3), aSide: new THREE.Float32BufferAttribute(side, 3),
            aRoot: new THREE.Float32BufferAttribute(root, 3), index: index
        };
    }

    /**
     * options:
     *   sample(x, z, out)  ground color out.r/g/b (linear), out.meadow,
     *                      out.forest and out.dune (loose clumps) amounts 0..1
     *   heightAt(x, z), clearings(x, z, r) -> [{x, z, r, covers(x, z)?}], wind {value},
     *   sway, quality, software
     *   tallGrass          draw fields of tall grass instead: out.high says where
     *                      (0..1), out.grown how far they have grown back (0..1)
     *   height             metres of tall grass where out.high is 1
     */
    function Grass(THREE, scene, options) {
    /** @type {number} */ this.capacity;
        this.THREE = THREE; this.scene = scene; this.options = options;
        this.tiles = {}; this.free = []; this.out = /** @type {any} */ ({});
        this.tile = options.tallGrass ? TALL_TILE : TILE;
        this.levels = options.tallGrass ? TALL_LEVELS : LEVELS;
        this.uniforms = {
            uWindTime: options.wind, uSway: { value: options.sway }, uRadius: { value: 1 },
            uCenter: { value: new THREE.Vector3() }
        };
        this.nearParts = options.tallGrass ? tallTuftGeometry(THREE, 27, 8, 5, 8103) : tuftGeometry(THREE, 19, 3, 8101);
        this.farParts = options.tallGrass ? tallTuftGeometry(THREE, 9, 3, 3, 8104) : tuftGeometry(THREE, 7, 2, 8102);
        this.material = this.createMaterial();
        this.setQuality(options.quality);
    }
    Grass.prototype.createMaterial = function () {
        const uniforms = this.uniforms;
        const material = new this.THREE.MeshLambertMaterial({ side: this.THREE.DoubleSide });
        if (this.options.tallGrass) {
            material.defines = { TALL_GRASS: 1 };
        }
        material.onBeforeCompile = function (shader) {
            Object.keys(uniforms).forEach(function (k) {
                shader.uniforms[k] = uniforms[k];
            });
            shader.vertexShader = shader.vertexShader
                .replace("#include <common>", [
                    "#include <common>",
                    "attribute vec3 aSide, aRoot;",
                    "attribute vec4 aTuft, aTint;",
                    "attribute vec2 aSlope;",
                    "uniform float uWindTime, uSway, uRadius;",
                    "uniform vec3 uCenter;",
                    "varying vec3 vBlade;",
                    "varying vec4 vAlong;   // across, up the blade, own chance, distance"].join("\n"))
                .replace("#include <beginnormal_vertex>", [
                    "float turn = aTint.w * 6.2832;",
                    "mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));",
                    "vec2 lean = spin * position.xz;",
                    "vec3 objectNormal = normalize(vec3(-aSlope.x, 1.0, -aSlope.y) + vec3(lean.x, 0.0, lean.y) * 0.9);"].join("\n"))
                .replace("#include <begin_vertex>", [
                    "float t = aSide.z;",
                    "vec3 foot = aTuft.xyz + modelMatrix[3].xyz;",
                    "float away = distance(foot.xz, uCenter.xz) / uRadius;",
                    "/* Tufts vanish one by one toward the edge; the rest get wider. */",
                    "float order = fract(aTint.w * 37.0) * 0.8;",
                    "float shown = smoothstep(order, order + 0.2, (1.0 - away) * 1.7);",
                    "float stalk = step(2.0, aRoot.z), vary = aRoot.z - 2.0 * stalk;",
                    "float tall = aTuft.w * vary * (0.35 + 0.65 * shown);",
                    "#ifdef TALL_GRASS",
                    "/* Do not grow into the lens. */",
                    "tall *= mix(0.25, 1.0, smoothstep(0.5, 2.2, distance(foot.xz, cameraPosition.xz)));",
                    "#endif",
                    "vec2 at = spin * aRoot.xy;",
                    "float gust = sin(uWindTime * 1.1 + foot.x * 0.11 + foot.z * 0.07) * 0.5 + 0.5;",
                    "float flutter = sin(uWindTime * 3.4 + foot.x * 0.9 - foot.z * 0.7 + vary * 9.0);",
                    "vec2 bend = lean + vec2(0.8, 0.45) * uSway * (gust * 0.55 + flutter * 0.13) * t * t;",
                    "/* The player pushes blades aside. */",
                    "vec2 apart = foot.xz + at - uCenter.xz;",
                    "float push = (1.0 - smoothstep(0.15, 0.85, length(apart))) * step(abs(foot.y - uCenter.y), 1.5);",
                    "bend += normalize(apart + 0.001) * push * t * 0.9;",
                    "vec3 transformed = aTuft.xyz;",
                    "transformed.xz += at + bend * tall + (spin * aSide.xy) * (1.0 + 2.4 * away) * step(0.001, shown);",
                    "transformed.y += dot(at + bend * tall, aSlope) + position.y * tall * (1.0 - push * 0.65) - 0.02;",
                    "if (shown < 0.001) transformed = aTuft.xyz - vec3(0.0, 1.0, 0.0);",
                    "vBlade = aTint.rgb * mix(0.55, 1.75, t) * (0.72 + 0.32 * vary);",
                    "#ifdef TALL_GRASS",
                    "vBlade = mix(vBlade, vec3(0.33, 0.24, 0.115) * vary, stalk * smoothstep(0.35, 0.75, t) * 0.85);",
                    "#endif",
                    "vBlade = mix(vBlade, aTint.rgb, smoothstep(0.55, 1.0, away));",
                    "vAlong = vec4(dot(aSide.xy, aSide.xy) < 1e-9 ? 0.0 : (gl_VertexID & 1) == 1 ? 1.0 : -1.0, t, fract(vary * 47.3 + aTint.w * 13.7), away);"].join("\n"));
            shader.fragmentShader = shader.fragmentShader
                .replace("#include <common>", "#include <common>\nvarying vec3 vBlade;\nvarying vec4 vAlong;")
                .replace("#include <color_fragment>", ["#include <color_fragment>",
                    "diffuseColor.rgb = vBlade;",
                    "{",
                    "  /* Pale rib, fine veins; some blades are dry, more of them at the tip. */",
                    "  float close = 1.0 - smoothstep(0.15, 0.5, vAlong.w), dry = smoothstep(0.80, 0.98, vAlong.z);",
                    "  float brown = max(dry * 0.85, smoothstep(0.72, 1.0, vAlong.y + vAlong.z * 0.22) * 0.6);",
                    "  diffuseColor.rgb *= mix(vec3(0.82, 0.88, 0.80), vec3(1.16, 1.07, 0.95), fract(vAlong.z * 7.0));",
                    "  diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.5, 0.6, 0.2)) * vec3(1.30, 0.98, 0.52), brown);",
                    "  diffuseColor.rgb *= 1.0 + close * (0.30 * smoothstep(0.32, 0.0, abs(vAlong.x)) - 0.10 + 0.07 * sin(vAlong.x * 16.0));",
                    "}"].join("\n"))
                .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")
                .replace("#include <opaque_fragment>", [
                    "#if NUM_DIR_LIGHTS > 0",
                    "{",
                    "  float through = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0);",
                    "  outgoingLight += diffuseColor.rgb * directionalLights[0].color * sunLit * through * vec3(0.20, 0.18, 0.06);",
                    "}",
                    "#endif",
                    "#include <opaque_fragment>"].join("\n"));
        };
        material.customProgramCacheKey = function () {
            return "grass-blades";
        };
        return material;
    };
    Grass.prototype.setQuality = function (quality) {
        const self = this;
        this.level = this.levels[this.options.software ? "software" : quality];
        Object.values(this.tiles).concat(this.free).forEach(function (tile) {
            self.scene.remove(tile.mesh);
            tile.near.dispose(); tile.far.dispose();
        });
        this.tiles = {}; this.free = [];
        this.capacity = Math.ceil(this.tile * this.tile * this.level.density);
        this.uniforms.uRadius.value = this.level.radius;
        this.queued = true;
    };
    Grass.prototype.createTile = function () {
        const THREE = this.THREE, n = this.capacity, size = this.tile;
        const shared = {
            aTuft: new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4),
            aTint: new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4),
            aSlope: new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)
        };
        function geometry(parts) {
            const g = new THREE.InstancedBufferGeometry();
            ["position", "aSide", "aRoot"].forEach(function (k) {
                g.setAttribute(k, parts[k].clone());
            });
            g.setAttribute("normal", parts.position.clone());   // unused, but without it three.js shades flat
            Object.keys(shared).forEach(function (k) {
                g.setAttribute(k, shared[k]);
            });
            g.setIndex(parts.index);
            g.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, 0, size / 2), size);
            return g;
        }
        const tile = { shared: shared, near: geometry(this.nearParts), far: geometry(this.farParts), count: 0 };
        tile.mesh = new THREE.Mesh(tile.far, this.material);
        tile.mesh.frustumCulled = false;   // blades move in the shader; never cull a slope tile away
        tile.mesh.receiveShadow = true;
        this.scene.add(tile.mesh);
        return tile;
    };
    Grass.prototype.fill = function (tile, cx, cz) {
        const o = this.options, out = this.out, r = tools.randomSource(Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663));
        const x0 = cx * this.tile, z0 = cz * this.tile, baseY = o.heightAt(x0 + this.tile / 2, z0 + this.tile / 2);
        let n = 0;
        const wide = this.tile;
        const clear = o.clearings(x0 + this.tile / 2, z0 + this.tile / 2, this.tile * 0.75);
        let low = 0, high = 0;
        const tuft = tile.shared.aTuft.array, tint = tile.shared.aTint.array, slope = tile.shared.aSlope.array;
        const tufts = [];
        for (let i = 0; i < this.capacity; i++) {
            const lx = r() * this.tile, lz = r() * this.tile, luck = r(), size = r(), turn = r(), shade = r();
            const x = x0 + lx, z = z0 + lz;
            o.sample(x, z, out);
            const lawn = smooth(0.06, 0.45, out.meadow) * (1 - 0.72 * smooth(0.25, 0.7, out.forest)), dune = out.dune;
            if (o.tallGrass ? luck > smooth(0.1, 0.7, out.high) : luck > Math.max(lawn, dune)) {
                continue;
            }
            let blocked = false;
            for (let c = 0; c < clear.length && !blocked; c++) {
                blocked = clear[c].covers ? clear[c].covers(x, z) : Math.hypot(clear[c].x - x, clear[c].z - z) < clear[c].r;
            }
            if (blocked) {
                continue;
            }
            const y = o.heightAt(x, z), sx = (o.heightAt(x + 0.4, z) - y) / 0.4, sz = (o.heightAt(x, z + 0.4) - y) / 0.4;
            if (sx * sx + sz * sz > 14) {
                continue;
            }   // grass holds on steep green slopes too
            /* Higher up the grass grows shorter and less lush. */
            const alpine = 1 - 0.30 * smooth(45, 145, y);
            let tall = (0.55 + 0.75 * out.tall) * (0.65 + 0.7 * size) * alpine;
            const sandy = dune > lawn;
            /* Cut meadow is short until it grows back, like tall grass. */
            if (!o.tallGrass && !sandy) {
                tall *= 0.15 + 0.85 * (out.grown == null ? 1 : out.grown);
            }
            if (sandy) {
                tall = 0.34 + 0.30 * size;
            }
            /* One grass height in metres, the same the walking reads:
                 field 0..1 is 0..height, grown is the regrowth after cutting. */
            if (o.tallGrass) {
                tall = Math.max(0.05, Math.sqrt(out.high) * o.height * out.grown) * (0.85 + 0.3 * size);
            }
            const /** @type {any} */ item = { order: turn * 37 % 1 * 0.8, tuft: [lx, y - baseY, lz, tall], tint: null, slope: [sx, sz] };
            low = Math.min(low, y - baseY); high = Math.max(high, y - baseY);
            let bright = (0.80 + shade * 0.40) * (1 - 0.35 * smooth(0.12, 0.6, out.forest)), dry = sandy ? 0.6 : smooth(0.84, 1, turn) * 0.7;
            if (o.tallGrass) {
                dry = clamp(out.dry + (shade - 0.5) * 0.5, 0, 1); bright = 0.8 + shade * 0.4;
                item.tint = [mix(0.085, 0.235, dry) * bright, mix(0.150, 0.180, dry) * bright, mix(0.035, 0.070, dry) * bright, turn];
            } else if (sandy) {
                item.tint = [0.17 * bright, 0.19 * bright, 0.07 * bright, turn];
            } else {
                /* Blades stay green even where the ground colour turns alpine tan. */
                item.tint = [mix(Math.min(out.r * 0.47, 0.10), 0.30, dry * 0.5) * bright, mix(Math.max(out.g * 0.50, 0.13), 0.25, dry * 0.5) * bright,
                    mix(out.b * 0.26, 0.09, dry * 0.5) * bright, turn];
            }
            tufts.push(item);
        }
        /* In the order in which they vanish with distance, so far tiles can be cut short. */
        tufts.sort(function (a, b) {
            return a.order - b.order;
        });
        n = tufts.length;
        tufts.forEach(function (item, i) {
            tuft.set(item.tuft, i * 4); tint.set(item.tint, i * 4); slope.set(item.slope, i * 2);
        });
        tile.orders = tufts.map(function (item) {
            return item.order;
        });
        tile.count = n; tile.x = x0 + this.tile / 2; tile.z = z0 + this.tile / 2;
        tile.mesh.position.set(x0, baseY, z0);
        tile.mesh.updateMatrixWorld();
        [tile.near, tile.far].forEach(function (g) {
            g.boundingSphere.center.y = (low + high) / 2;
            g.boundingSphere.radius = Math.hypot(wide * 0.72, (high - low) / 2 + 1.5);
        });
        Object.keys(tile.shared).forEach(function (k) {
            tile.shared[k].needsUpdate = true;
        });
    };
    /** Only tells the blades where the player is. */
    Grass.prototype.follow = function (x, y, z) {
        this.uniforms.uCenter.value.set(x, y, z);
    };
    /** Call every frame. all = true fills every missing tile at once. */
    Grass.prototype.update = function (x, y, z, all) {
        this.uniforms.uCenter.value.set(x, y, z);
        const R = this.level.radius, reach = R + this.tile * 0.71;
        let key;
        const hereX = Math.floor(x / 2), hereZ = Math.floor(z / 2);
        if (!all && !this.queued && hereX === this.lastX && hereZ === this.lastZ) {
            return;
        }
        this.lastX = hereX; this.lastZ = hereZ;
        for (key in this.tiles) {
            const old = this.tiles[key];
            if (Math.hypot(old.x - x, old.z - z) > reach + 4) {
                old.mesh.visible = false; this.free.push(old); delete this.tiles[key];
            }
        }
        const missing = [], x0 = Math.floor((x - reach) / this.tile), x1 = Math.floor((x + reach) / this.tile);
        const z0 = Math.floor((z - reach) / this.tile), z1 = Math.floor((z + reach) / this.tile);
        for (let cx = x0; cx <= x1; cx++) {
            for (let cz = z0; cz <= z1; cz++) {
                const d = Math.hypot((cx + 0.5) * this.tile - x, (cz + 0.5) * this.tile - z);
                if (d < reach && !this.tiles[cx + "," + cz]) {
                    missing.push([d, cx, cz]);
                }
            }
        }
        missing.sort(function (a, b) {
            return a[0] - b[0];
        });
        /* At most a few milliseconds per frame, nearest tiles first. */
        const until = global.performance.now() + 3;
        let done = 0, renewed = 0;
        while (done < missing.length && (all || !done || global.performance.now() < until)) {
            const m = missing[done++], fresh = this.free.pop() || this.createTile();
            this.fill(fresh, m[1], m[2]); fresh.stale = false;
            this.tiles[m[1] + "," + m[2]] = fresh;
        }
        /* Then those where the ground changed; until their turn comes they stay as they are. */
        for (key in this.tiles) {
            const tile = this.tiles[key];
            if (!tile.stale) {
                continue;
            }
            if (done + renewed && global.performance.now() >= until) {
                break;
            }
            this.refill(tile, key); tile.stale = false; renewed++;
        }
        this.queued = done < missing.length || Object.values(this.tiles).some(function (/** @type {any} */ tile) {
            return tile.stale;
        });
        for (key in this.tiles) {
            const tile = this.tiles[key], dist = Math.hypot(tile.x - x, tile.z - z);
            tile.mesh.visible = tile.count > 0;
            tile.mesh.geometry = dist < this.level.near + this.tile * 0.5 && this.level.near ? tile.near : tile.far;
            /* Tufts beyond their vanishing distance (see createMaterial) are not drawn. */
            const nearest = Math.max(0, dist - this.tile * 0.71 - 3), last = (1 - nearest / R) * 1.7;
            let from = 0, to = tile.count;
            while (from < to) {
                const middle = (from + to) >> 1; if (tile.orders[middle] < last) {
                    from = middle + 1;
                } else {
                    to = middle;
                }
            }
            tile.near.instanceCount = tile.far.instanceCount = from;
            if (!from) {
                tile.mesh.visible = false;
            }
        }
    };
    /** Rebuild the grass around a spot, for example after building there. */
    Grass.prototype.refresh = function (x, z, r) {
        for (const key in this.tiles) {
            const tile = this.tiles[key];
            if (x == null || Math.hypot(tile.x - x, tile.z - z) < r + this.tile) {
                tile.mesh.visible = false; this.free.push(tile); delete this.tiles[key];
            }
        }
        this.queued = true;
    };

    /** Plant a tile anew where it is. @param {any} tile @param {string} key its column and row */
    Grass.prototype.refill = function (tile, key) {
        const [column = 0, row = 0] = key.split(",").map(Number);
        this.fill(tile, column, row);
    };

    /** Plant the tiles around a spot anew, one after the other: nothing blinks and no frame gets long. @param {number} x @param {number} z @param {number} r */
    Grass.prototype.renew = function (x, z, r) {
        Object.values(this.tiles).forEach((/** @type {any} */ tile) => {
            if (Math.abs(tile.x - x) < r + this.tile / 2 && Math.abs(tile.z - z) < r + this.tile / 2) {
                tile.stale = true;
            }
        });
        this.queued = true;
    };

    /** Plant the tiles around a spot anew right away, for example after cutting there. */
    Grass.prototype.replant = function (x, z, r) {
        for (const key in this.tiles) {
            const tile = this.tiles[key];
            if (Math.abs(tile.x - x) < r + this.tile / 2 && Math.abs(tile.z - z) < r + this.tile / 2) {
                this.refill(tile, key);
            }
        }
        this.queued = true;
    };

    InselAdventure.GroundCover = { textures: textures, surface: surface, relief: relief, Grass: Grass };
})(typeof window !== "undefined" ? window : globalThis);
