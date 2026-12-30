/**
 * Insel Adventure - tree and rock models.
 *
 * Builds the shared unit parts that the instanced world is made of: leafy
 * crowns and pine crowns from leaf-cluster cards, flat stand-ins of the same
 * crowns for the distance, sculpted rocks, and their procedural textures.
 * Every part keeps the unit size game-app.js places and scales: crowns have
 * radius 1 around the origin, pines stand on y = 0 with base radius 1, rocks
 * have a mean radius of about 1.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.light)) {
        require("./data/light.js");
    }
    /** What the page loads as data/light.js; the numbers go into the shaders as they are. */
    const LEAVES = InselAdventure.GameData.light.leaves, DIGITS = 3;
    const vec3 = (/** @type {number[]} */ rgb) => "vec3(" + rgb.map((n) => n.toFixed(DIGITS)).join(", ") + ")";
    const randomSource = InselAdventure.SeededRandom.source;
    const MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    function hash(x, y, s) {
        let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974634211);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }
    /** Value noise that repeats after px, py lattice cells. */
    function tileNoise(x, y, px, py, seed) {
        const ix = Math.floor(x), iy = Math.floor(y);
        let fx = x - ix, fy = y - iy;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const x0 = ((ix % px) + px) % px, y0 = ((iy % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
        return mix(mix(hash(x0, y0, seed), hash(x1, y0, seed), fx),
            mix(hash(x0, y1, seed), hash(x1, y1, seed), fx), fy);
    }
    function tileFbm(u, v, px, py, octaves, seed) {
        let sum = 0, amp = 0.5;
        for (let o = 0; o < octaves; o++) {
            sum += amp * tileNoise(u * px, v * py, px, py, seed + o);
            px *= 2; py *= 2; amp *= 0.5;
        }
        return sum / (1 - amp * 2);
    }

    /* ---------- Textures ---------- */
    function dataTexture(THREE, data, w, h, srgb, anisotropy) {
        const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = anisotropy || 8;
        if (srgb) {
            t.colorSpace = THREE.SRGBColorSpace;
        }
        t.needsUpdate = true;
        return t;
    }
    /**
     * Leaves end in their own colour: whatever is not fully leaf takes the colour of the
     * leaves next to it. The pale fringe of the scans goes, and edges that blend with
     * what lies around them in smaller mipmaps turn neither pale nor dark.
     * @param {any} data red, green, blue, opacity of every pixel (Uint8Array)
     * @param {number} w
     * @param {number} h
     */
    function bleedLeaves(data, w, h) {
    /* Averages of the solid pixels in blocks of 2, 4, 8 ...: sums and their count. */
        const levels = /** @type {any[]} */ ([{ w: w, h: h, sum: data }]);
        let i, x, y, k;
        for (let at = 0; !at || levels[at].w > 1 || levels[at].h > 1; at++) {
            const from = levels[at], sum = from.sum, wide = Math.ceil(from.w / 2), high = Math.ceil(from.h / 2), next = /** @type {any} */ (new Float32Array(wide * high * 4));
            for (y = 0; y < from.h; y++) {
                for (x = 0; x < from.w; x++) {
                    i = (y * from.w + x) * 4; k = ((y >> 1) * wide + (x >> 1)) * 4;
                    const n = at ? sum[i + 3] : sum[i + 3] >= SOLID ? 1 : 0;
                    if (!n) {
                        continue;
                    }
                    next[k] += sum[i] / n; next[k + 1] += sum[i + 1] / n; next[k + 2] += sum[i + 2] / n; next[k + 3]++;
                }
            }
            levels.push({ w: wide, h: high, sum: next });
        }
        for (y = 0; y < h; y++) {
            for (x = 0; x < w; x++) {
                i = (y * w + x) * 4;
                if (data[i + 3] >= SOLID) {
                    continue;
                }
                for (let l = 1; l < levels.length; l++) {
                    const level = levels[l], near = level.sum;
                    k = ((y >> l) * level.w + (x >> l)) * 4; const count = near[k + 3];
                    if (!count) {
                        continue;
                    }
                    data[i] = near[k] / count; data[i + 1] = near[k + 1] / count; data[i + 2] = near[k + 2] / count;
                    break;
                }
            }
        }
    }
    /** From this opacity on a pixel is nothing but leaf. */
    const SOLID = 230;

    function drawLeaf(ctx, x, y, angle, len, width, hue, sat, light) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        for (let side = -1; side <= 1; side += 2) {
            ctx.fillStyle = "hsl(" + hue + "," + sat + "%," + (light + side * 3) + "%)";
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(len * 0.25, side * width, len * 0.7, side * width * 0.8, len, 0);
            ctx.closePath();
            ctx.fill();
        }
        ctx.strokeStyle = "hsl(" + (hue - 12) + "," + sat + "%," + (light + 9) + "%)";
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.85, 0); ctx.stroke();
        ctx.restore();
    }
    /**
     * 2 x 2 atlas: two leaf sprays, dense foliage for crown cores, and one
     * needle branch whose base lies at v = 0.
     */
    function foliageAtlas(THREE, stamps) {
        const cell = 512, cv = global.document.createElement("canvas");
        cv.width = cv.height = cell * 2;
        const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d", { willReadFrequently: true }));
        const r = randomSource(41207);
        ctx.lineCap = "round";
        function leafAt(x, y, a, depth, size) {
            if (stamps) {
                /* Photographed leaves are broader: fewer of them leave the same gaps. */
                if (y < cell && r() < 0.40) {
                    return;
                }
                stamps.draw(ctx, "broad", Math.floor(r() * 4), x, y, a, size * (0.80 + r() * 0.40), 74 + r() * 20 + (1 - depth) * 8, 28 + r() * 16, 12 + depth * 20 + r() * 11);
                return;
            }
            drawLeaf(ctx, x, y, a, size * (0.8 + r() * 0.45), size * (0.27 + r() * 0.09),
                76 + r() * 24 + (1 - depth) * 10, 34 + r() * 16, 14 + depth * 22 + r() * 11);
        }
        /**
         * A bough that grows from the edge v = 0 and forks into leafy twigs. Its
         * outline is ragged and open, so crowns end in leaves and not in discs.
         */
        function spray(ox, oy, turn) {
            /* Lobed outline: 1 at the rim. */
            function reach(x, y) {
                const dx = (x - ox - cell * 0.5) / cell, dy = (y - oy - cell * 0.47) / cell, a = Math.atan2(dy, dx);
                return Math.hypot(dx, dy) / (0.335 + 0.055 * Math.sin(a * 5 + turn) + 0.035 * Math.sin(a * 9 - turn * 2));
            }
            function twig(x, y, dir, len, depth, thick, forks) {
                const steps = Math.max(4, Math.round(len / 19)), bend = (r() - 0.5) * 0.8, step = len / steps;
                for (let s = 1; s <= steps; s++) {
                    const a = dir + bend * s / steps, nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step, f = s / steps;
                    if (ny > oy + cell * 0.3 && reach(nx, ny) > 1) {
                        return;
                    }
                    /* Nothing may reach the edge of the card: it would show as a straight line. */
                    if (stamps && Math.abs(nx - ox - cell * 0.5) > cell * 0.10 + (ny - oy) * 1.1) {
                        return;
                    }
                    if (depth < 0.9) {
                        ctx.strokeStyle = "hsl(40,26%," + (13 + depth * 8) + "%)";
                        ctx.lineWidth = thick * (1 - f * 0.75) + 0.8;
                        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
                    }
                    x = nx; y = ny;
                    const side = s % 2 ? 1 : -1;
                    if (forks && f > 0.08 && f < 0.94) {
                        twig(x, y, a + side * (0.6 + r() * 0.5), len * (0.60 - f * 0.32) * (0.8 + r() * 0.4), depth, thick * 0.5, 0);
                    } else {
                        for (let k = -1; k <= 1; k += 2) {
                            if (r() > 0.18 + depth * 0.22) {
                                leafAt(x, y, a + k * (0.5 + r() * 0.8), depth, 38);
                            }
                        }
                    }
                }
                leafAt(x, y, dir + bend, depth, 42);
            }
            ctx.save();
            ctx.beginPath(); ctx.rect(ox + 4, oy, cell - 8, cell - 4); ctx.clip();
            /* Three layers: dark leaves behind, sunlit ones in front. */
            for (let layer = 0; layer < 3; layer++) {
                for (let b = -1; b <= 1; b++) {
                    twig(ox + cell * 0.5, oy + 2, Math.PI / 2 - b * (0.52 + r() * 0.2) + (r() - 0.5) * 0.25,
                        cell * (b ? 0.70 : 0.84) * (0.94 + r() * 0.12), layer / 2, 6, 1);
                }
            }
            ctx.restore();
        }
        spray(0, 0, 0.7);
        spray(cell, 0, 3.1);
        /* Dense foliage, dark, for the inside of crowns. */
        ctx.save();
        ctx.beginPath(); ctx.rect(0, cell, cell, cell); ctx.clip();
        ctx.fillStyle = "hsl(96,34%,11%)"; ctx.fillRect(0, cell, cell, cell);
        for (let i = 0; i < 1500; i++) {
            leafAt(r() * cell, cell + r() * cell, r() * 6.283, i / 1500 * 0.75, 40);
        }
        ctx.restore();
        /* Needle branch: flat side twigs with gaps between them, fresh pale tips. */
        function needles(x0, y0, x1, y1, len, light) {
            const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
            ctx.strokeStyle = "hsl(28,28%,18%)"; ctx.lineWidth = 3.4;
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
            for (let d = 0; d < l; d += 2.3) {
                for (let side = -1; side <= 1; side += 2) {
                    const f = d / l, na = a + side * (0.62 + r() * 0.35) * (1 - f * 0.5), nl = len * (0.75 + r() * 0.4) * (1 - 0.35 * f);
                    const sx = x0 + dx * f, sy = y0 + dy * f, tip = smooth(0.70, 1, f);
                    ctx.strokeStyle = "hsl(" + (118 + r() * 26 - tip * 30) + "," + (24 + r() * 14 + tip * 8) + "%," + (light + r() * 12 + tip * 9) + "%)";
                    ctx.lineWidth = 2.5;
                    ctx.beginPath(); ctx.moveTo(sx, sy);
                    ctx.lineTo(sx + Math.cos(na) * nl, sy + Math.sin(na) * nl); ctx.stroke();
                }
            }
        }
        ctx.save();
        ctx.beginPath(); ctx.rect(cell + 6, cell, cell - 12, cell - 8); ctx.clip();
        const cx = cell * 1.5, top = cell + 2;
        if (stamps) {
            /* Photographed twigs, the shaded ones behind. */
            for (let deep = 0; deep < 3; deep++) {
                for (let n = 0; n < 9; n++) {
                    const nf = (n + 0.2 + deep * 0.3) / 9.4, ny = top + nf * (cell - 120);
                    const nl = cell * 0.56 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + nf * 0.72)), 0.7) * (0.85 + r() * 0.3);
                    for (let ns = -1; ns <= 1; ns += 2) {
                        stamps.draw(ctx, "fir", Math.floor(r() * 4), cx, ny, Math.PI / 2 - ns * (0.95 - nf * 0.35 + (r() - 0.5) * 0.3), nl, 96 + r() * 20, 24 + r() * 10, 13 + deep * 7 + r() * 5);
                    }
                }
            }
            for (let n = 0; n < 4; n++) {
                stamps.draw(ctx, "fir", n, cx, top + n * cell * 0.21, Math.PI / 2 + (r() - 0.5) * 0.2, cell * 0.36, 92, 30, 30);
            }
        } else {
            for (let pass = 0; pass < 2; pass++) {
                const pairs = 11 - pass;
                for (let k = 0; k < pairs; k++) {
                    const f = (k + 0.3 + pass * 0.4 + r() * 0.25) / pairs, by = top + f * (cell - 90);
                    /* Longest twigs in the first half, pointed tip. */
                    const tl = cell * 0.47 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.20 + f * 0.76)), 0.75) * (0.72 + r() * 0.34);
                    for (let sd = -1; sd <= 1; sd += 2) {
                        const ex = cx + sd * tl * 0.86, ey = by + tl * (0.46 + r() * 0.24);
                        needles(cx, by, ex, ey, 21, 13 + pass * 9);
                        if (tl > 110) {
                            needles(mix(cx, ex, 0.45), mix(by, ey, 0.45), mix(cx, ex, 0.62) + sd * 8, mix(by, ey, 0.45) + tl * 0.36, 17, 15 + pass * 9);
                        }
                    }
                }
            }
        }
        if (!stamps) {
            needles(cx, top, cx, top + cell - 34, 24, 22);
        }
        ctx.restore();
        const data = new Uint8Array(ctx.getImageData(0, 0, cell * 2, cell * 2).data.buffer);
        bleedLeaves(data, cell * 2, cell * 2);
        return dataTexture(THREE, data, cell * 2, cell * 2, true);
    }

    /**
     * Paint a colour and a height texture together. shade(u, v, texel) sets
     * texel to red, green, blue, height and, if needed, opacity, each 0..1.
     */
    function paintSurface(THREE, w, h, shade) {
        const color = new Uint8Array(w * h * 4), bump = new Uint8Array(w * h * 4), texel = [0, 0, 0, 0, 1];
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                shade(x / w, y / h, texel);
                for (let k = 0; k < 3; k++) {
                    color[i + k] = 255 * clamp01(texel[k]);
                    bump[i + k] = 255 * clamp01(texel[3]);
                }
                color[i + 3] = 255 * clamp01(texel[4]);
                bump[i + 3] = 255;
            }
        }
        return { map: dataTexture(THREE, color, w, h, true), bump: dataTexture(THREE, bump, w, h, false) };
    }
    /** Bark: raised plates parted by deep furrows that split and join again. */
    function barkTextures(THREE, scans) {
        const out = scans ? { map: dataTexture(THREE, scans.bark, scans.size, scans.size, true), bump: dataTexture(THREE, scans.barkHeight, scans.size, scans.size, false) } : paintSurface(THREE, 256, 512, function (u, v, texel) {
            const warp = (tileFbm(u, v, 4, 5, 3, 11) - 0.5) * 0.15;
            /* Long furrows and, across them, the short breaks between two plates. */
            const a = Math.abs(tileFbm(u + warp, v, 8, 2, 3, 23) * 2 - 1);
            const b = Math.abs(tileFbm(u + warp * 0.6, v + warp * 0.5, 13, 8, 2, 37) * 2 - 1);
            const fine = tileFbm(u + warp * 0.3, v, 48, 20, 2, 51), grain = tileFbm(u, v, 80, 100, 1, 57);
            const furrow = smooth(-0.04, 0.42, a), plate = smooth(-0.05, 0.34, b);
            const height = clamp01(furrow * (0.42 + plate * 0.36) + (fine - 0.5) * 0.34 + (grain - 0.5) * 0.10 + 0.12);
            /* Weathered silver on the ridges, warm brown in the furrows. */
            const ridge = smooth(0.55, 0.95, height), tone = 0.36 + 0.46 * smooth(0.05, 0.85, height) + (grain - 0.5) * 0.10;
            const stain = tileFbm(u, v, 3, 3, 3, 71) - 0.5;
            texel[0] = tone * mix(0.72, 0.82, ridge) * (1 + stain * 0.20);
            texel[1] = tone * mix(0.68, 0.84, ridge);
            texel[2] = tone * mix(0.63, 0.86, ridge) * (1 - stain * 0.16);
            texel[3] = height;
        });
        out.map.repeat.set(2, 3);
        out.bump.repeat.set(2, 3);
        return out;
    }

    /**
     * Birch bark: papery white with fine horizontal lenticels, black scars where
     * branches were shed, and a foot of dark, cracked bark. v runs up the whole
     * trunk (no vertical repeat); towards the top the bark turns thin and tan.
     */
    function birchBarkTextures(THREE) {
        const r = randomSource(1310), scars = [];
        let i;
        for (i = 0; i < 13; i++) {
            scars.push({ u: r(), v: 0.14 + (i + r() * 0.8) / 13 * 0.84, w: 0.045 + r() * 0.05, h: 0.0035 + r() * 0.0035, arms: r() < 0.7 ? 0.06 + r() * 0.07 : 0 });
        }
        const out = paintSurface(THREE, 256, 1024, function (u, v, texel) {
            const fine = tileFbm(u, v, 24, 150, 2, 131), sheet = tileFbm(u, v, 3, 44, 3, 137);
            const tone = 0.88 + (fine - 0.5) * 0.12 + (sheet - 0.5) * 0.22;
            /* Where a layer has peeled, the bark below is warm and tan. */
            const peel = smooth(0.60, 0.74, tileFbm(u + 0.31, v, 3, 30, 3, 141)) * 0.55;
            let red = mix(0.95, 0.86, peel) * tone, green = mix(0.93, 0.74, peel) * tone, blue = mix(0.89, 0.62, peel) * tone;
            const thin = smooth(0.72, 1.0, v) * 0.75;
            red = mix(red, 0.62 * tone, thin); green = mix(green, 0.47 * tone, thin); blue = mix(blue, 0.37 * tone, thin);
            /* Lenticels: short dashes, at most one per cell of a loose grid. */
            let dark = 0;
            const height = 0.70 + (sheet - 0.5) * 0.25 - peel * 0.12;
            for (let layer = 0; layer < 2; layer++) {
                const rows = layer ? 61 : 128, cols = layer ? 3 : 6, row = Math.floor(v * rows);
                const cu = u * cols + hash(row, 3, 150 + layer), cell = Math.floor(cu), id = ((cell % cols) + cols) % cols;
                if (hash(id, row, 153 + layer) < (layer ? 0.62 : 0.50)) {
                    continue;
                }
                const half = (0.12 + hash(id, row, 156 + layer) * 0.32), mid = 0.5 + (hash(id, row, 159) - 0.5) * (1 - 2 * half);
                const along = Math.abs(cu - cell - mid) / half, across = Math.abs(v * rows - row - 0.5) / (layer ? 0.15 : 0.21);
                if (along < 1) {
                    dark = Math.max(dark, (1 - smooth(0.55, 1.0, across + along * along * 0.45)) * (0.45 + 0.4 * hash(id, row, 162)));
                }
            }
            red = mix(red, 0.15, dark); green = mix(green, 0.125, dark); blue = mix(blue, 0.11, dark);
            /* Scars: a black eye with two arms hanging down beside it. */
            let black = 0;
            const ragged = (fine - 0.5) * 0.9;
            scars.forEach(function (scar) {
                let du = Math.abs(u - scar.u); du = Math.min(du, 1 - du);
                const dv = v - scar.v;
                if (du > 0.2 || Math.abs(dv) > 0.03) {
                    return;
                }
                black = Math.max(black, 1 - smooth(0.75, 1.15, Math.hypot(du / scar.w, dv / scar.h) + ragged));
                if (scar.arms) {
                    black = Math.max(black, (1 - smooth(0.6, 1.2, Math.abs(dv + du * 0.075) / 0.0016 + ragged)) * (1 - smooth(scar.arms, scar.arms + 0.05, du)));
                }
            });
            /* The foot: thick black bark, split into blocks with pale remains. */
            const crack = tileFbm(u, v, 9, 46, 3, 157), reach = 0.10 + tileFbm(u, 0.5, 6, 1, 2, 160) * 0.16;
            const foot = smooth(0.30, 0.62, (1 - smooth(0.0, reach, v)) * 0.85 + (crack - 0.5) * 0.9);
            const rough = 0.55 + tileFbm(u, v, 30, 160, 2, 163) * 0.9;
            black = Math.max(black, foot);
            red = mix(red, 0.145 * rough, black); green = mix(green, 0.125 * rough, black); blue = mix(blue, 0.11 * rough, black);
            texel[0] = red; texel[1] = green; texel[2] = blue;
            texel[3] = mix(height - dark * 0.18, 0.18 + crack * 0.55, black) + (fine - 0.5) * 0.10;
        });
        return out;
    }
    /** Birch limb: white where it leaves the trunk, red-brown twigs at the end. */
    function birchLimbTexture(THREE) {
        return paintSurface(THREE, 64, 256, function (u, v, texel) {
            const fine = tileFbm(u, v, 8, 60, 3, 171), brown = smooth(0.10, 0.50, v + (tileFbm(u, v, 4, 9, 2, 173) - 0.5) * 0.25);
            const dash = smooth(0.66, 0.76, tileFbm(u, v, 4, 70, 2, 175)) * 0.75, tone = 0.8 + fine * 0.35;
            texel[0] = mix(mix(0.86, 0.30, brown) * tone, 0.13, dash);
            texel[1] = mix(mix(0.82, 0.19, brown) * tone, 0.10, dash);
            texel[2] = mix(mix(0.76, 0.14, brown) * tone, 0.09, dash);
            texel[3] = 0.6 + (fine - 0.5) * 0.4;
        }).map;
    }
    /**
     * Birch foliage, two cells side by side: fine twigs that fan out from the
     * middle of the upper edge and droop, with small leaves. The first is sparse, the
     * second denser, for the inside of the crown.
     */
    function birchAtlas(THREE, stamps) {
        const w = 512, h = 768, cv = global.document.createElement("canvas");
        cv.width = w * 2; cv.height = h;
        const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d", { willReadFrequently: true })), r = randomSource(52011);
        ctx.lineCap = "round";
        /** A pointed rhombus, broadest near the stalk. */
        function leaf(x, y, a, size, depth) {
            const hue = 82 + r() * 18, light = 19 + depth * 16 + r() * 8;
            if (stamps) {
                stamps.draw(ctx, "birch", Math.floor(r() * 3), x, y, a, size * 1.2, hue - 8, 30 + r() * 12, light); return;
            }
            ctx.save(); ctx.translate(x, y); ctx.rotate(a);
            for (let side = -1; side <= 1; side += 2) {
                ctx.fillStyle = "hsl(" + hue + "," + (32 + r() * 14) + "%," + (light + side * 2.5) + "%)";
                ctx.beginPath(); ctx.moveTo(0, 0);
                ctx.quadraticCurveTo(size * 0.12, side * size * 0.40, size * 0.38, side * size * 0.36);
                ctx.quadraticCurveTo(size * 0.72, side * size * 0.20, size, 0);
                ctx.closePath(); ctx.fill();
            }
            ctx.restore();
        }
        /** A thin twig: leaves the limb at an angle from straight down, then droops. */
        function twig(ox, x, y, angle, length, depth, size, side) {
            const steps = Math.round(length / 17), droop = 0.55 + r() * 0.35;
            for (let s = 0; s < steps; s++) {
                const f = s / steps, a = angle * (1 - droop * f) + (r() - 0.5) * 0.25, nx = x + Math.sin(a) * 17, ny = y + Math.cos(a) * 17;
                if (nx < ox + 34 || nx > ox + w - 34 || ny > h - 40) {
                    break;
                }
                ctx.strokeStyle = "hsl(16,28%," + (12 + depth * 8) + "%)"; ctx.lineWidth = (side ? 2.2 : 4) * (1 - f) + 1.1;
                ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
                x = nx; y = ny;
                for (let q = -1; q <= 1; q += 2) {
                    if (r() < 0.62) {
                        leaf(x, y, Math.PI / 2 - a - q * (0.5 + r() * 0.9), size * (0.7 + r() * 0.5), depth);
                    }
                }
                if (!side && s % 4 === 2) {
                    twig(ox, x, y, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), length * (0.30 + r() * 0.22), depth, size, true);
                }
            }
            leaf(x, y, Math.PI / 2 - angle * 0.3, size, depth);
        }
        [[0, 3], [w, 5]].forEach(function (cell) {
            for (let layer = 0; layer < 3; layer++) {
                for (let k = 0; k < cell[1]; k++) {
                    const f = (k + 0.2 + r() * 0.6) / cell[1] * 2 - 1;
                    twig(cell[0], cell[0] + w / 2, 10 + r() * 60, f * 1.25, h * (0.62 + r() * 0.35), layer / 2, 33);
                }
            }
        });
        const data = new Uint8Array(ctx.getImageData(0, 0, w * 2, h).data.buffer);
        bleedLeaves(data, w * 2, h);
        return dataTexture(THREE, data, w * 2, h, true);
    }

    /**
     * Willow foliage, two cells side by side: long yellow twigs that hang
     * straight down, with narrow leaves. The second cell is denser.
     */
    function willowAtlas(THREE, stamps) {
        const w = 512, h = 768, cv = global.document.createElement("canvas");
        cv.width = w * 2; cv.height = h;
        const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d", { willReadFrequently: true })), r = randomSource(61507);
        ctx.lineCap = "round";
        function strand(x, length, depth) {
            const phase = r() * 6.28, sway = 3 + r() * 7, hue = 68 + r() * 16;
            let y = 0, px = x;
            const step = 11;
            for (; y < length; y += step) {
                const f = y / length, nx = x + Math.sin(phase + y * 0.012) * sway;
                ctx.strokeStyle = "hsl(52,38%," + (18 + depth * 14) + "%)"; ctx.lineWidth = 4.2 - f * 2.2;
                ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(nx, y + step); ctx.stroke();
                px = nx;
                for (let q = -1; q <= 1; q += 2) {
                    if (r() < 0.16) {
                        continue;
                    }
                    const a = Math.PI / 2 - q * (0.28 + r() * 0.50), len = (34 + r() * 16) * (1 - f * 0.35);
                    if (stamps) {
                        stamps.draw(ctx, "willow", Math.floor(r() * 2), nx, y, a, len * 1.35, hue + r() * 10, 30 + r() * 12, 18 + depth * 15 + r() * 9); continue;
                    }
                    ctx.save(); ctx.translate(nx, y); ctx.rotate(a);
                    ctx.fillStyle = "hsl(" + (hue + r() * 10) + "," + (36 + r() * 14) + "%," + (19 + depth * 15 + r() * 9) + "%)";
                    ctx.beginPath(); ctx.moveTo(0, 0);
                    ctx.quadraticCurveTo(len * 0.4, -5.5, len, 0); ctx.quadraticCurveTo(len * 0.4, 5.5, 0, 0);
                    ctx.fill(); ctx.restore();
                }
            }
        }
        [[0, 4], [w, 6]].forEach(function (cell) {
            for (let layer = 0; layer < 3; layer++) {
                for (let k = 0; k < cell[1]; k++) {
                    strand(cell[0] + 42 + (k + 0.15 + r() * 0.7) / cell[1] * (w - 84), (h - 50) * (0.62 + r() * 0.38), layer / 2);
                }
            }
        });
        const data = new Uint8Array(ctx.getImageData(0, 0, w * 2, h).data.buffer);
        bleedLeaves(data, w * 2, h);
        return dataTexture(THREE, data, w * 2, h, true);
    }

    /**
     * Procedural PBR-style rock maps, generated once and sampled triplanar in
     * world space by the shader below (so sculpted rocks need no UVs and
     * cliffs share the same surface without stretching).
     *
     * surface: RGB = albedo multiplier around 0.5 (cool/warm grey, brown,
     *   ochre and rust mineral tints, pale quartz veins and flecks, dark mica),
     *   A = relief height with fractured blocks, cracks and pits.
     * mask: R = patchy moss potential, G = sparse lichen spots,
     *   B/A = relief slope used as bump/normal detail.
     *
     * Both maps tile. Broad fields come from precomputed wrapped value-noise
     * grids, which keeps the 512 x 512 generation cheap enough at boot.
     */
    function rockTextures(THREE, size, anisotropy) {
        const n = size || 512;
        let x, y, i;
        const heights = new Float32Array(n * n);
        const surface = new Uint8Array(n * n * 4);
        const mask = new Uint8Array(n * n * 4);

        function noiseGrid(period, seed) {
            const grid = new Float32Array(period * period);
            for (let gy = 0; gy < period; gy++) {
                for (let gx = 0; gx < period; gx++) {
                    grid[gy * period + gx] = hash(gx, gy, seed);
                }
            }
            return { period: period, grid: grid };
        }
        function sampleGrid(field, u, v) {
            const px = field.period, py = field.period;
            const gx = u * px, gy = v * py;
            const ix = Math.floor(gx), iy = Math.floor(gy);
            let fx = gx - ix, fy = gy - iy;
            fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
            const x0 = ((ix % px) + px) % px, y0 = ((iy % py) + py) % py;
            const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py, g = field.grid;
            return mix(mix(g[y0 * px + x0], g[y0 * px + x1], fx),
                mix(g[y1 * px + x0], g[y1 * px + x1], fx), fy);
        }
        function fbmField(periods, seed) {
            const layers = periods.map(function (period, layer) {
                return { field: noiseGrid(period, seed + layer * 17), amp: Math.pow(0.55, layer) };
            });
            const total = layers.reduce(function (sum, layer) {
                return sum + layer.amp;
            }, 0);
            return function (u, v) {
                let sum = 0;
                for (let layer = 0; layer < layers.length; layer++) {
                    sum += sampleGrid(layers[layer].field, u, v) * layers[layer].amp;
                }
                return sum / total;
            };
        }

        const warpX = fbmField([3, 6, 12], 101);
        const warpY = fbmField([3, 6, 12], 131);
        const broad = fbmField([3, 6, 12, 24], 151);
        const medium = fbmField([8, 16, 32, 64], 181);
        const fine = fbmField([24, 48, 96, 160], 211);
        const ridgeField = fbmField([5, 10, 20, 40], 241);
        const warmthField = fbmField([2, 5, 11, 23], 271);
        const ironField = fbmField([4, 9, 19, 41], 301);
        const mossField = fbmField([3, 7, 15, 31, 63], 331);
        const mossFineField = fbmField([18, 37, 79, 151], 361);
        const lichenField = fbmField([9, 19, 41], 391);
        const veinField = fbmField([4, 9, 18, 37], 421);

        function cellular(u, v, cells, seed, squash) {
            const gx = Math.floor(u * cells), gy = Math.floor(v * cells);
            let d1 = 9, d2 = 9, id = 0;
            for (let oy = -1; oy <= 1; oy++) {
                for (let ox = -1; ox <= 1; ox++) {
                    const cx = gx + ox, cy = gy + oy;
                    const mx = ((cx % cells) + cells) % cells;
                    const my = ((cy % cells) + cells) % cells;
                    const dx = cx + 0.12 + hash(mx, my, seed) * 0.76 - u * cells;
                    const dy = (cy + 0.12 + hash(mx, my, seed + 1) * 0.76 - v * cells) * squash;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d < d1) {
                        d2 = d1; d1 = d; id = hash(mx, my, seed + 2);
                    } else if (d < d2) {
                        d2 = d;
                    }
                }
            }
            return { edge: d2 - d1, center: d1, id: id };
        }

        for (y = 0; y < n; y++) {
            for (x = 0; x < n; x++) {
                const u = x / n, v = y / n;
                i = (y * n + x) * 4;
                const wu = u + (warpX(u, v) - 0.5) * 0.17;
                const wv = v + (warpY(u, v) - 0.5) * 0.17;

                /* Fractured blocks at two scales: large jointed faces, then smaller
                   chips. The narrow border between cells becomes a dark crack. */
                const block = cellular(wu, wv, 7, 7, 1.22);
                const chip = cellular(wu + 0.37, wv + 0.19, 17, 47, 1.08);
                const crack = Math.max(smooth(0.050, 0.0, block.edge),
                    smooth(0.032, 0.0, chip.edge) * 0.72);
                const crackCore = Math.max(smooth(0.018, 0.0, block.edge),
                    smooth(0.012, 0.0, chip.edge) * 0.8);

                const broadTone = broad(wu, wv);
                const mediumTone = medium(u, v);
                const fineTone = fine(u, v);
                let ridge = 1 - Math.abs(ridgeField(wu, wv) * 2 - 1);
                ridge = ridge * ridge;
                const pits = smooth(0.72, 0.92, medium(u + 0.43, v + 0.61)) *
          smooth(0.55, 0.85, fineTone);
                let height = 0.16 + broadTone * 0.22 + mediumTone * 0.24 +
          fineTone * 0.13 + ridge * 0.16 + block.id * 0.08 + chip.id * 0.04 -
          crack * 0.24 - crackCore * 0.10 - pits * 0.10;
                height = clamp01(height);
                heights[y * n + x] = height;

                /* Mineral colour: mostly desaturated grey, drifting cool or warm in
                   broad patches, with brown/ochre sediment and sparse rust staining
                   concentrated near joints. */
                const warmth = warmthField(wu, wv);
                const iron = smooth(0.58, 0.86, ironField(wu, wv)) *
          (0.35 + 0.65 * Math.max(crack, smooth(0.45, 0.8, mediumTone)));
                const sediment = smooth(0.52, 0.82, broadTone * 0.55 + warmth * 0.45);
                const cool = smooth(0.62, 0.28, warmth) * smooth(0.35, 0.72, mediumTone);
                let red = 0.955 + warmth * 0.07 + sediment * 0.04 + iron * 0.06 - cool * 0.05;
                let green = 0.95 + warmth * 0.02 - sediment * 0.02 - iron * 0.08 + cool * 0.01;
                let blue = 0.94 - warmth * 0.05 - sediment * 0.06 - iron * 0.12 + cool * 0.08;

                /* Laminar streaks and exposed block faces lighten the albedo; low,
                   pitted and cracked areas collect dark damp dirt. */
                const lamina = 0.5 + 0.5 * Math.sin((wv * 46 + broadTone * 5.5 + block.id * 1.7) * Math.PI);
                const exposed = smooth(0.58, 0.88, height) * (1 - crack);
                const cavity = smooth(0.48, 0.12, height) * 0.72 + crack * 0.62 + pits * 0.35;
                const brightness = 0.72 + broadTone * 0.16 + mediumTone * 0.15 +
          fineTone * 0.12 + block.id * 0.07 + lamina * 0.035 +
          exposed * 0.10 - cavity * 0.20;
                red *= brightness; green *= brightness; blue *= brightness;

                /* Quartz veins follow a ridged field; individual mineral grains are
                   pale quartz, dark mica or rusty specks. Mipmaps average these at
                   distance instead of letting them shimmer. */
                const veinNoise = 1 - Math.abs(veinField(wu, wv) * 2 - 1);
                const vein = smooth(0.955, 0.995, veinNoise) *
          smooth(0.38, 0.72, broadTone) * (1 - crack * 0.75);
                const grain = hash(x, y, 503);
                const grain2 = hash(x, y, 521);
                const quartz = Math.max(vein * 0.85,
                    smooth(0.986, 1.0, grain) * smooth(0.35, 0.75, fineTone));
                const mica = smooth(0.988, 1.0, grain2) * 0.75;
                red = mix(red, 1.28, quartz * 0.72);
                green = mix(green, 1.24, quartz * 0.72);
                blue = mix(blue, 1.13, quartz * 0.72);
                red *= 1 - mica * 0.42; green *= 1 - mica * 0.40; blue *= 1 - mica * 0.34;
                const speckle = 0.94 + hash(x, y, 541) * 0.12;
                red *= speckle; green *= speckle; blue *= speckle;

                surface[i] = 255 * clamp01(red * 0.5);
                surface[i + 1] = 255 * clamp01(green * 0.5);
                surface[i + 2] = 255 * clamp01(blue * 0.5);
                surface[i + 3] = 255 * height;

                /* Moss potential is a continuous patch field, not a finished green
                   coat: the shader thresholds it by orientation, altitude, moisture,
                   forest/river environment and object position. Fine structure and
                   crevices make the eventual edge irregular and fuzzy. */
                let mossPatch = mossField(wu, wv) * 0.72 + mossFineField(u, v) * 0.28;
                mossPatch += crack * 0.10 + cavity * 0.07 - exposed * 0.08;
                mask[i] = 255 * clamp01(mossPatch);

                /* Lichen grows as small, separated crusts. A cellular centre gives
                   each spot a soft irregular rim; only a minority of cells qualify. */
                const lichenCell = cellular(u + 0.11, v + 0.73, 13, 97, 1.0);
                const lichenGate = smooth(0.34, 0.66, lichenField(u, v)) *
          smooth(0.22, 0.66, lichenCell.id);
                let lichen = smooth(0.46, 0.14, lichenCell.center +
          (mossFineField(u + 0.29, v + 0.17) - 0.5) * 0.16) * lichenGate;
                lichen *= 0.55 + 0.45 * fineTone;
                mask[i + 1] = 255 * clamp01(lichen);
                mask[i + 3] = 255;
            }
        }

        /* Slope from the finished height field. Stored around 0.5 so the shader
           can perturb the geometric normal in triplanar space. */
        for (y = 0; y < n; y++) {
            for (x = 0; x < n; x++) {
                i = (y * n + x) * 4;
                const gx = heights[y * n + ((x + 1) % n)] - heights[y * n + ((x - 1 + n) % n)];
                const gy = heights[((y + 1) % n) * n + x] - heights[((y - 1 + n) % n) * n + x];
                mask[i + 2] = 255 * clamp01(0.5 - gx * 1.7);
                mask[i + 3] = 255 * clamp01(0.5 - gy * 1.7);
            }
        }

        return {
            surface: dataTexture(THREE, surface, n, n, false, anisotropy),
            mask: dataTexture(THREE, mask, n, n, false, anisotropy)
        };
    }

    /* ---------- Geometry ---------- */
    function Builder() {
        this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = [];
    }
    Builder.prototype.vertex = function (p, n, u, v, shade) {
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        this.pos.push(p[0], p[1], p[2]);
        this.nor.push(n[0] / l, n[1] / l, n[2] / l);
        this.uv.push(u, v);
        if (shade.length) {
            this.col.push(shade[0], shade[1], shade[2]);
        } else {
            this.col.push(shade, shade, shade);
        }
        return this.pos.length / 3 - 1;
    };
    Builder.prototype.quad = function (a, b, c, d) {
        this.idx.push(a, b, c, a, c, d);
    };
    Builder.prototype.build = function (THREE) {
        const g = MeshTools.bufferGeometry(THREE, { position: this.pos, normal: this.nor, uv: this.uv, color: this.col }, this.idx);
        return g;
    };

    /* ---------- Palms ---------- */
    /* How a frond arches toward +Z, for the card that stands for it far away. */
    const FROND_BEND = 1.35;
    function frondCurve(v) {
        const a = v * FROND_BEND;
        return { y: Math.sin(a) / FROND_BEND, z: (1 - Math.cos(a)) / FROND_BEND, cos: Math.cos(a), sin: Math.sin(a) };
    }
    /**
     * A frond stretched out flat for its photograph: every leaflet keeps its place along
     * the rib. drop: how far the leaflets hang below the rib at their ends, on average.
     */
    function unrolled(geometry) {
        const flat = geometry.clone(), p = flat.attributes.position;
        let wide = 0, hang = 0, ends = 0, i;
        for (i = 0; i < p.count; i++) {
            wide = Math.max(wide, Math.abs(p.getX(i)));
        }
        for (i = 0; i < p.count; i++) {
            const y = p.getY(i) * FROND_BEND, z = 1 - p.getZ(i) * FROND_BEND, out = (Math.hypot(y, z) - 1) / FROND_BEND;
            if (Math.abs(p.getX(i)) > wide * 0.5) {
                hang += out; ends++;
            }
            p.setXYZ(i, p.getX(i), Math.atan2(y, z) / FROND_BEND, out);
        }
        return { geometry: flat, wide: wide * 1.03, drop: ends ? hang / ends : 0 };
    }
    /** The same frond as a folded card that carries its photograph. */
    function frondCard(THREE, along, spread) {
        const b = new Builder();
        let last = null;
        for (let i = 0; i <= along; i++) {
            const c = frondCurve(i / along), row = [-1, 0, 1].map(function (q) {
                const out = spread.drop * Math.abs(q);
                return b.vertex([q * spread.wide, c.y + out * c.sin, c.z - out * c.cos], [q * 0.3, c.sin, -c.cos], 0.5 + q * 0.5, (i / along + 0.02) / 1.08, 1);
            });
            if (last) {
                b.quad(last[0], last[1], row[1], row[0]); b.quad(last[1], last[2], row[2], row[1]);
            }
            last = row;
        }
        return b.build(THREE);
    }
    /** Palm bark: grey-brown with uneven leaf scars and fine fibres. */
    function palmBarkTextures(THREE, scans) {
        if (scans) {
            const photo = scans.surfaces.get(THREE, "palm");
            photo.map.repeat.set(1, 6); photo.bump.repeat.set(1, 6);
            return photo;
        }
        const rings = 11;
        const out = paintSurface(THREE, 256, 512, function (u, v, texel) {
            const wave = (tileFbm(u, v, 4, 5, 3, 901) - 0.5) * 0.9 + Math.sin(u * 6.28318 + 1) * 0.12;
            const pos = v * rings + wave, cell = pos - Math.floor(pos), deep = 0.55 + 0.45 * hash(((Math.floor(pos) % rings) + rings) % rings, 3, 7);
            const scar = smooth(0.16, 0.02, Math.abs(cell - 0.12)) * deep, lip = smooth(0.12, 0.0, Math.abs(cell - 0.30));
            const fibre = tileFbm(u, v, 46, 14, 3, 911), blotch = tileFbm(u, v, 4, 6, 4, 921), split = smooth(0.05, 0, Math.abs(tileFbm(u, v, 22, 5, 2, 931) - 0.5)) * 0.35;
            const height = clamp01(0.55 + (fibre - 0.5) * 0.45 - scar * 0.55 + lip * 0.22 - split);
            const tone = 0.36 + height * 0.55 + (blotch - 0.5) * 0.34;
            texel[0] = tone * 0.95; texel[1] = tone * 0.90; texel[2] = tone * 0.82;
            texel[3] = height;
        });
        out.map.repeat.set(1, 5); out.bump.repeat.set(1, 5);
        return out;
    }
    /** Scaly bark of spruces and pines; without scans the common one. */
    function pineBarkTextures(THREE, scans, bark) {
        if (!scans) {
            return bark;
        }
        const photo = scans.surfaces.get(THREE, "pineBark");
        photo.map.repeat.set(1, 3); photo.bump.repeat.set(1, 3);
        return photo;
    }
    /** One leaflet: pale midrib, darker blade, dry tip. */
    function leafletTexture(THREE, stamps) {
        let w = 16, h = 64, px = null, data = new Uint8Array(w * h * 4);
        if (stamps) {
            /* The veins of a broad blade of grass, stretched over the whole leaflet. */
            const canvas = global.document.createElement("canvas"), g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
            w = canvas.width = 32; h = canvas.height = 256; data = new Uint8Array(w * h * 4);
            g.fillStyle = "rgb(153,153,153)"; g.fillRect(0, 0, w, h);
            g.save(); g.scale(1, -1); g.drawImage(stamps.sheet, 774, 780, 26, 236, 0, -h, w, h); g.restore();
            px = g.getImageData(0, 0, w, h).data;
        }
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4, u = Math.abs((x + 0.5) / w * 2 - 1), v = y / h, rib = smooth(0.22, 0.0, u), dry = smooth(0.86, 1, v);
                const tone = 0.72 + (px ? (px[i + 1] / 153 - 1) * 1.1 : 0.10 * hash(x, 1, 5)) + rib * 0.22 - u * 0.08;
                data[i] = 255 * clamp01(mix(tone * 0.80, 0.80, dry * 0.6)); data[i + 1] = 255 * clamp01(mix(tone * 0.86, 0.62, dry * 0.6));
                data[i + 2] = 255 * clamp01(mix(tone * 0.62, 0.36, dry * 0.6)); data[i + 3] = 255;
            }
        }
        const t = dataTexture(THREE, data, w, h, true);
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        return t;
    }

    /** Photographs a shape: the picture for its stand-in. sit(material) returns { scene, camera }, views: pictures beside each other. */
    function bakeStandIn(THREE, renderer, sit, map, size, views) {
        const wide = size * (views || 1), target = new THREE.WebGLRenderTarget(wide, size, { samples: 4 });
        const scene = new THREE.Scene(), gpu = renderer.isWebGPURenderer;
        const material = new THREE.ShaderMaterial({
            side: THREE.DoubleSide, vertexColors: true, uniforms: { tMap: { value: map } },
            vertexShader: "varying vec2 vUv; varying vec3 vCol; void main() { vUv = uv; vCol = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
            fragmentShader: "uniform sampler2D tMap; varying vec2 vUv; varying vec3 vCol; void main() {" +
        "vec4 c = texture2D(tMap, vUv); if (c.a < 0.4) discard; gl_FragColor = vec4(pow(c.rgb * vCol, vec3(1.0 / 2.2)), 1.0); }"
        });
        const set = sit(material), camera = set.camera;
        scene.add(set.scene);
        const clear = renderer.getClearColor(new THREE.Color()).clone(), alpha = renderer.getClearAlpha();
        renderer.setClearColor(0x000000, 0);
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(scene, camera);
        const data = new Uint8Array(wide * size * 4);
        /* WebGPU hands the pixels over a moment later, top row first. */
        if (gpu) {
            renderer.readRenderTargetPixelsAsync(target, 0, 0, wide, size).then(function (rows) {
                for (let y = 0; y < size; y++) {
                    data.set(rows.subarray(y * wide * 4, (y + 1) * wide * 4), (size - 1 - y) * wide * 4);
                }
                bleedLeaves(data, wide, size);
                t.needsUpdate = true;
                target.dispose(); material.dispose();
            });
        } else {
            renderer.readRenderTargetPixels(target, 0, 0, wide, size, data);
        }
        renderer.setRenderTarget(null);
        renderer.setClearColor(clear, alpha);
        if (!gpu) {
            target.dispose(); material.dispose(); bleedLeaves(data, wide, size);
        }
        const t = dataTexture(THREE, data, wide, size, true);
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        return t;
    }

    /* ---------- Shader patches (chained onto a material) ---------- */
    function patch(material, key, change) {
        const before = material.onBeforeCompile, beforeKey = material.customProgramCacheKey;
        const hadKey = Object.prototype.hasOwnProperty.call(material, "customProgramCacheKey");
        material.onBeforeCompile = function (shader, renderer) {
            if (before) {
                before.call(material, shader, renderer);
            }
            change(shader);
        };
        material.customProgramCacheKey = function () {
            return (hadKey ? beforeKey.call(material) : "") + "+" + key;
        };
        return material;
    }
    /**
     * Bark keeps its size on trunks of any width and height: whole repeats
     * around the trunk, so there is no seam. around/up: repeats per metre of an
     * instance's scale; the texture's own repeat is left out.
     */
    /** Bark of living trees is far greyer than its tint, which tells the kinds apart. */
    function weathered(material) {
        return patch(material, "weathered", function (shader) {
            shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>",
                "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.30, 0.55, 0.15))) * vec3(1.08, 1.0, 0.90), diffuseColor.rgb, 0.42);");
        });
    }
    /**
     * Birch bark from close by: the peeling rings of a scanned palm trunk give
     * the painted white bark its grain and the black scars their ragged edges.
     */
    function peeling(THREE, material, scans) {
        if (!scans) {
            return material;
        }
        const photo = scans.surfaces.get(THREE, "palm");
        return patch(material, "peeling", function (shader) {
            shader.uniforms.uPeel = { value: photo.map };
            shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPeel;")
                .replace("#include <uv_vertex>", ["#include <uv_vertex>", "#ifdef USE_INSTANCING",
                    "vPeel = uv * vec2(max(1.0, floor(length(instanceMatrix[0].xyz) * 0.9 + 0.5)), length(instanceMatrix[1].xyz) * 0.62);",
                    "#else", "vPeel = uv * vec2(2.0, 8.0);", "#endif"].join("\n"));
            shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uPeel;\nvarying vec2 vPeel;")
                .replace("#include <map_fragment>", ["#include <map_fragment>", "{",
                    "  float grain = texture2D(uPeel, vPeel).g / " + photo.mean[1].toFixed(4) + " - 1.0, light = dot(diffuseColor.rgb, vec3(0.30, 0.55, 0.15));",
                    "  float low = 1.0 - smoothstep(0.58, 0.72, vMapUv.y);   // the thin top is tan, not black and white",
                    "  float white = mix(1.0, smoothstep(0.15, 0.27, light + grain * 0.13), low);",
                    "  vec3 pale = diffuseColor.rgb / max(light, 0.04) * mix(light, max(light, 0.55), low);",
                    "  diffuseColor.rgb = mix(vec3(0.050, 0.044, 0.038) * (1.0 + 2.2 * grain), pale * (1.0 + 0.62 * grain), white);",
                    "}"].join("\n"));
        });
    }
    function barkScale(material, around, up) {
        return patch(material, "bark-scale-" + around + "-" + up, function (shader) {
            function scaled(name) {
                return name + " = vec2(uv.x * max(1.0, floor(length(instanceMatrix[0].xyz) * " + around.toFixed(2) + " + 0.5)), uv.y * max(1.0, length(instanceMatrix[1].xyz) * " + up.toFixed(2) + "));";
            }
            shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", ["#include <uv_vertex>", "#ifdef USE_INSTANCING",
                scaled("vMapUv"), "#ifdef USE_BUMPMAP", scaled("vBumpMapUv"), "#endif",
                "{ vec3 axis = instanceMatrix[1].xyz; float high = length(axis);",
                "  vMoss = vec4(normalize(mat3(instanceMatrix) * normal), axis.y / high > 0.93 ? position.y * high : 40.0); }",
                "#else", "vMoss = vec4(0.0, 1.0, 0.0, -1.0);", "#endif"].join("\n")).replace("#include <common>", "#include <common>\nvarying vec4 vMoss;");
            /* Damp foot of a standing trunk, moss on its shady side and on roots. */
            shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vMoss;")
                .replace("#include <color_fragment>", ["#include <color_fragment>", "/* Three.js defines USE_INSTANCING for the vertex shader only. */", "if (vMoss.w > -0.5) {",
                    "  float high = max(vMoss.w, 0.0), shady = dot(normalize(vMoss.xyz), vec3(-0.35, 0.55, -0.80));",
                    "  float rough = dot(diffuseColor.rgb, vec3(0.9));",
                    "  float moss = smoothstep(0.25, 1.05, shady + 0.7 * exp(-high * 1.3) - high * 0.12 + (rough - 0.30) * 1.6);",
                    "  diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 1.1, high));",
                    "  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.19, 0.035) * (0.35 + rough * 2.4), moss * 0.7);",
                    "}"].join("\n"));
        });
    }
    /**
     * Leaves: both card sides share the crown normal, sun shines through, and
     * leaves keep their coverage in small mipmaps instead of thinning out.
     */
    function foliage(material, faceUp, sprays) {
        return patch(material, "foliage" + (faceUp ? "-up" : "") + (sprays ? "-" + sprays : ""), function (shader) {
            shader.fragmentShader = shader.fragmentShader
                .replace("#include <map_fragment>", [
                    "#include <map_fragment>",
                    "{",
                    "  vec2 texels = vMapUv * vec2(textureSize(map, 0));",
                    "  float level = 0.5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))));",
                    "  diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + max(level, 0.0) * 0.28));",
                    /* Up in the world, not on the screen: crowns must not change with the view. */
                    "  float crownUp = clamp(dot(normalize(vNormal), viewMatrix[1].xyz) * 0.5 + 0.5, 0.0, 1.0);",
                    "  diffuseColor.rgb *= mix(" + vec3(LEAVES.below) + ", " + vec3(LEAVES.above) + ", crownUp);",
                    /* A spray seen edge-on is a line, not leaves: let it go. */
                    sprays ? "  vec3 flat_ = cross(dFdx(vViewPosition), dFdy(vViewPosition));\n" +
            "  " + (sprays === "sprays" ? "if (vMapUv.y < 0.5) " : "") + "diffuseColor.a *= smoothstep(" + (sprays === "planes" ? "0.36, 0.62" : "0.10, 0.34") + ", abs(dot(normalize(flat_), normalize(vViewPosition))));" : "",
                    "}"].join("\n"))
                .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n" + (faceUp
                    ? "normal = dot(normal, viewMatrix[1].xyz) < 0.0 ? -normal : normal;"
                    : "normal = normalize(vNormal);"))
                .replace("#include <opaque_fragment>", [
                    "#if NUM_DIR_LIGHTS > 0",
                    "{",
                    "  float through = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), " + LEAVES.towards.power.toFixed(DIGITS) + ");",
                    "  outgoingLight += diffuseColor.rgb * directionalLights[0].color * sunLit * through * " + vec3(LEAVES.towards.light) + ";",
                    "  float turned = max(-dot(normalize(vNormal), directionalLights[0].direction), 0.0);",
                    "  outgoingLight += diffuseColor.rgb * directionalLights[0].color * (sunLit * turned * " + vec3(LEAVES.turned) + " + " + vec3(LEAVES.passed) + ");",
                    "}",
                    "#endif",
                    "#include <opaque_fragment>"].join("\n"));
        });
    }
    const ROCK_GLSL = [
        "uniform sampler2D uRockSurface;",
        "uniform sampler2D uRockMask;",
        "uniform float uMossTop;",
        "uniform float uRockObject;",
        "uniform float uRockMossScale;",
        "uniform float uRockLichenScale;",
        "uniform float uRockWorldSize;",
        "uniform float uRockDetail;",
        "varying vec3 vRockPos;",
        "/* flat: a hash of it must not change from pixel to pixel. */ flat varying vec3 vRockOrigin;",
        "varying vec3 vRockNormal;",
        "varying float vRockScale;",
        "float rockHash(vec3 p) {",
        "  p = fract(p * 0.1031);",
        "  p += dot(p, p.zyx + 31.32);",
        "  return fract((p.x + p.y) * p.z);",
        "}",
        "vec3 rockWeights(vec3 n) {",
        "  vec3 w = pow(abs(n), vec3(5.0));",
        "  /* A direction that hardly shows counts for nothing, so it need not be read. */",
        "  w = max(w / max(w.x + w.y + w.z, 0.0001) - 0.04, 0.0);",
        "  return w / (w.x + w.y + w.z);",
        "}",
        "/* Triplanar sampling in world space: no UV stretching or seams on the",
        "   sculpted rocks, and cliff faces use exactly the same surface. */",
        "vec4 rockTriplanar(sampler2D tex, vec3 p, vec3 w) {",
        "  vec4 sum = vec4(0.0);",
        "  if (w.x > 0.0) sum += texture2D(tex, p.zy) * w.x;",
        "  if (w.y > 0.0) sum += texture2D(tex, p.xz) * w.y;",
        "  if (w.z > 0.0) sum += texture2D(tex, p.xy) * w.z;",
        "  return sum;",
        "}",
        "vec4 rockMaskSample(vec3 p, vec3 w, out vec3 relief) {",
        "  vec4 x = vec4(0.5), y = vec4(0.5), z = vec4(0.5);",
        "  if (w.x > 0.0) x = texture2D(uRockMask, p.zy);",
        "  if (w.y > 0.0) y = texture2D(uRockMask, p.xz);",
        "  if (w.z > 0.0) z = texture2D(uRockMask, p.xy);",
        "  vec2 sx = (x.ba - 0.5) * 2.0;",
        "  vec2 sy = (y.ba - 0.5) * 2.0;",
        "  vec2 sz = (z.ba - 0.5) * 2.0;",
        "  relief = w.x * vec3(0.0, sx.y, sx.x) + w.y * vec3(sy.x, 0.0, sy.y) +",
        "    w.z * vec3(sz.x, sz.y, 0.0);",
        "  return x * w.x + y * w.y + z * w.z;",
        "}"].join("\n");
    /**
     * Rock surface patch for a standard (PBR) material.
     *
     * amount: GLSL expression 0..1 for how much of the surface is bare rock;
     * it may use worldN. options: { environment, worldSize, detail, object,
     * mossScale, lichenScale }. The environment texture is baked by the game
     * over the island: R moisture, G forest shade, B river/lake/shore
     * wetness, A dry exposure (coast, volcano, high dry ground). That is what
     * lets forest and gorge rocks grow moss while exposed coastal and high
     * rocks stay mostly bare with a little lichen.
     */
    /* Worn edges on rock (a setting, to compare): one switch for every
       rock material, so crags, boulders and cliffs change together. */
    const rockDetail = { value: 1 };
    function setRockDetail(/** @type {any} */ strength) {
        rockDetail.value = strength === false ? 0 : strength === true || strength == null ? 1 : strength;
    }
    function rock(material, textures, amount, mossTop, options) {
    /* Cast from the lit side: shadows start right at the foot of a stone, and
       walls the sun only grazes are not hatched by their own shadow. */
        material.shadowSide = 0;   // THREE.FrontSide
        options = options || {};
        const surface = textures && textures.surface ? textures.surface : textures;
        const mask = textures && textures.mask ? textures.mask : surface;
        const environment = options.environment ||
      (textures && textures.environment) || null;
        const worldSize = options.worldSize ||
      (textures && textures.worldSize) || 1;
        const detail = options.detail == null ?
            (textures && textures.detail != null ? textures.detail : 2) : options.detail;
        const key = "rock-v6-" + amount + "-d" + detail + (environment ? "-env" : "");
        return patch(material, key, function (shader) {
            shader.uniforms.uRockSurface = { value: surface };
            shader.uniforms.uRockMask = { value: mask };
            if (environment) {
                shader.uniforms.uRockEnvironment = { value: environment };
            }
            shader.uniforms.uMossTop = { value: mossTop == null ? 100000 : mossTop };
            shader.uniforms.uRockObject = { value: options.object ? 1 : 0 };
            shader.uniforms.uRockMossScale = {
                value: options.mossScale == null ? 1 : options.mossScale
            };
            shader.uniforms.uRockLichenScale = {
                value: options.lichenScale == null ? 1 : options.lichenScale
            };
            shader.uniforms.uRockWorldSize = { value: worldSize };
            shader.uniforms.uRockDetail = rockDetail;

            shader.vertexShader = shader.vertexShader
                .replace("#include <common>", [
                    "#include <common>",
                    "varying vec3 vRockPos;",
                    "flat varying vec3 vRockOrigin;",
                    "varying vec3 vRockNormal;",
                    "varying float vRockScale;"].join("\n"))
                .replace("#include <project_vertex>", [
                    "#include <project_vertex>",
                    "{",
                    "  mat4 rockModel = modelMatrix;",
                    "  #ifdef USE_INSTANCING",
                    "    rockModel = modelMatrix * instanceMatrix;",
                    "  #endif",
                    "  vRockPos = (rockModel * vec4(transformed, 1.0)).xyz;",
                    "  vRockOrigin = rockModel[3].xyz;",
                    "  vRockNormal = normalize(mat3(rockModel) * normal);",
                    "  vRockScale = max(length(rockModel[0].xyz),",
                    "    max(length(rockModel[1].xyz), length(rockModel[2].xyz)));",
                    "}"].join("\n"));

            const environmentGlsl = environment ?
                "vec4 rockEnv = texture2D(uRockEnvironment, vRockPos.xz / uRockWorldSize + 0.5);" :
                "vec4 rockEnv = vec4(0.48, 0.28, 0.08, 0.28);";
            const macroGlsl = detail >= 1 ? [
                "    vec3 rockMacroWeights = rockWeights(worldN.yzx);",
                "    vec4 rockMacroSurface = rockTriplanar(uRockSurface, rockMacroPos, rockMacroWeights);",
                "    vec3 rockMacroRelief;",
                "    vec4 rockMacroMask = rockMaskSample(rockMacroPos, rockMacroWeights, rockMacroRelief);",
                "    rockMacroRelief = rockMacroRelief.zxy;"].join("\n") : [
                "    vec4 rockMacroSurface = rockFineSurface;",
                "    vec4 rockMacroMask = rockFineMask;",
                "    vec3 rockMacroRelief = vec3(0.0);"].join("\n");
            const microGlsl = detail >= 2 ?
                [ "    /* The finest grain is even grey once a pixel covers much of a tile. */",
                    "    vec4 rockMicroSurface = vec4(0.5);",
                    "    float rockMicroPixel = max(length(dFdx(vRockPos)), length(dFdy(vRockPos))) / 0.78;",
                    "    float rockMicroNear = 1.0 - smoothstep(0.25, 0.45, rockMicroPixel);",
                    "    if (rockMicroNear > 0.0) {",
                    "      vec3 q = (vRockPos + rockOffset * 2.13) / 0.78 + 0.41;",
                    "      float lod = log2(max(rockMicroPixel * float(textureSize(uRockSurface, 0).x) * 0.7, 1.0));",
                    "      rockMicroSurface = mix(rockMicroSurface, textureLod(uRockSurface, q.zy, lod) * rockW.x +",
                    "        textureLod(uRockSurface, q.xz, lod) * rockW.y + textureLod(uRockSurface, q.xy, lod) * rockW.z, rockMicroNear);",
                    "    }"].join("\n") :
                "    vec4 rockMicroSurface = vec4(0.5, 0.5, 0.5, rockFineSurface.a);";

            /* Capture the base colour before any ground-surface patch runs, then
               evaluate rock after it (at the roughness chunk): bare cliff replaces
               the meadow/gravel tint instead of being multiplied by it. */
            const groundHeightGlsl = shader.fragmentShader.indexOf("gSurfaceHeight") >= 0 ?
                "  gSurfaceHeight *= 1.0 - bare;" : "";
            /* How bare the rock is comes first: where it covers the ground completely,
               the ground need not be worked out (GROUND_SHOWN in ground-cover.js). */
            const rockFirst = [
                "vec3 rockBaseDiffuse = diffuseColor.rgb;",
                "vec3 rockWorldNormal = normalize(vRockNormal);",
                "float rockLum = dot(rockBaseDiffuse, vec3(0.2126, 0.7152, 0.0722)), rockBare;",
                "{",
                "  vec3 worldN = rockWorldNormal;",
                "  rockBare = clamp(" + amount + ", 0.0, 1.0);",
                "  float baseSat = max(rockBaseDiffuse.r, max(rockBaseDiffuse.g, rockBaseDiffuse.b)) -",
                "    min(rockBaseDiffuse.r, min(rockBaseDiffuse.g, rockBaseDiffuse.b));",
                "  /* Snowy cliff tops keep their snow instead of turning into rock. */",
                "  float snow = smoothstep(0.55, 0.78, rockLum) * (1.0 - smoothstep(0.07, 0.20, baseSat));",
                "  rockBare *= 1.0 - snow * 0.94;",
                "}"].join("\n");
            const rockMain = [
                "float rockRoughness = 0.96;",
                "vec3 rockReliefWorld = vec3(0.0);",
                "{",
                "  vec3 worldN = rockWorldNormal;",
                "  float bare = rockBare;",
                groundHeightGlsl,
                "  if (bare > 0.01) {",
                "    /* A stable seed per stone (its world origin) shifts the texture",
                "       slice and mineral tint, so neighbours never look cloned while",
                "       instancing stays untouched. Terrain gets no offset, so cliff",
                "       texture remains continuous with the ground. */",
                "    float seedA = rockHash(vRockOrigin * 0.173 + 11.7);",
                "    float seedB = rockHash(vRockOrigin * 0.311 + 47.3);",
                "    float seedC = rockHash(vRockOrigin * 0.097 + 83.9);",
                "    vec3 rockOffset = vec3(seedA, seedB, seedC) * 37.0 * uRockObject;",
                "    vec3 rockW = rockWeights(worldN);",
                "    /* Walls and slopes are many tiles wide: bent coordinates and,",
                "       further off, the broad pattern hide the repetition. */",
                "    vec3 rockBend = (1.0 - uRockObject) * (0.9 * sin(vRockPos.yzx * 0.17 + vRockPos.zxy * 0.09) +",
                "      0.22 * sin(vRockPos.zxy * 0.61 + vRockPos.yzx * 0.29 + 2.0));",
                "    vec3 rockFinePos = (vRockPos + rockBend + rockOffset) / 2.75;",
                "    float rockFar = smoothstep(0.012, 0.055, max(length(dFdx(vRockPos)), length(dFdy(vRockPos))) / 2.75);",
                "    float rockMacroTile = mix(15.0, clamp(vRockScale * 4.6, 1.7, 15.0), uRockObject);",
                "    vec3 rockMacroPos = (vRockPos.yzx + rockBend.zxy * 1.6 + rockOffset.zxy * 1.37) / rockMacroTile + 0.173;",
                "    vec4 rockFineSurface = rockTriplanar(uRockSurface, rockFinePos, rockW);",
                "    vec3 rockFineRelief;",
                "    vec4 rockFineMask = rockMaskSample(rockFinePos, rockW, rockFineRelief);",
                macroGlsl,
                "    rockFineSurface = mix(rockFineSurface, vec4(0.5, 0.5, 0.5, rockMacroSurface.a), rockFar * 0.85);",
                "    rockFineMask = mix(rockFineMask, rockMacroMask, rockFar * 0.85);",
                "    rockFineRelief *= 1.0 - rockFar * 0.7;",
                microGlsl,
                "    " + environmentGlsl,
                "    float rockHeight = rockFineSurface.a * 0.82 + rockMacroSurface.a * 0.18;",
                "    float rockSlope = length((rockFineMask.ba - 0.5) * 2.0);",
                "    float rockCavity = smoothstep(0.52, 0.16, rockHeight);",
                "    float rockCrack = smoothstep(0.46, 0.15, rockHeight) * smoothstep(0.16, 0.58, rockSlope);",
                "    float rockExposed = smoothstep(0.60, 0.88, rockHeight) * (1.0 - rockCrack);",
                "    float rockChip = smoothstep(0.40, 0.86, rockSlope) * smoothstep(0.46, 0.78, rockHeight) * (1.0 - rockCrack);",
                "    float rockDetailFade = exp(-length(vViewPosition) * 0.0042);",
                "",
                "    /* Mineral albedo: fine grain over broad warm/cool patches, plus a",
                "       per-stone tint from cool slate through warm brown-grey. */",
                "    vec3 rockMineral = rockFineSurface.rgb * 2.0;",
                "    vec3 rockMacroMineral = rockMacroSurface.rgb * 2.0;",
                "    vec3 rockSeedTint = mix(vec3(0.92, 0.98, 1.06), vec3(1.06, 0.98, 0.88), seedA);",
                "    rockSeedTint = mix(rockSeedTint, vec3(1.05, 0.90, 0.76), smoothstep(0.66, 0.92, seedB) * 0.35);",
                "    rockSeedTint = mix(rockSeedTint, vec3(0.93, 0.99, 0.91), smoothstep(0.72, 0.95, seedC) * 0.25);",
                "    rockSeedTint = mix(vec3(1.0), rockSeedTint, uRockObject);",
                "    vec3 rockAlbedo = rockBaseDiffuse * rockMineral * 1.08;",
                "    /* On mountains the broad pattern takes over where the fine one blurs. */",
                "    float rockBroad = rockFar * (1.0 - uRockObject);",
                "    rockAlbedo *= mix(vec3(1.0), rockMacroMineral, 0.20 + 0.50 * rockBroad);",
                "    rockAlbedo *= 1.0 - rockBroad * 0.45 * smoothstep(0.50, 0.18, rockMacroSurface.a);",
                "    /* Gullies and ribs down whole mountain sides. */",
                "    vec3 rockGullyRelief = vec3(0.0);",
                detail >= 1 ? [
                    "    if (rockBroad > 0.02) {",
                    "      vec3 q = (vRockPos + rockBend * 4.0) * vec3(1.0, 0.42, 1.0) / 74.0 + 0.31;",
                    "      vec4 gully = rockTriplanar(uRockSurface, q, rockW);",
                    "      rockMaskSample(q, rockW, rockGullyRelief);",
                    "      rockGullyRelief *= rockBroad;",
                    "      rockAlbedo *= mix(vec3(1.0), gully.rgb * 2.0, 0.55 * rockBroad);",
                    "      rockAlbedo *= 1.0 - rockBroad * 0.50 * smoothstep(0.52, 0.22, gully.a);",
                    "    }"].join("\n") : "",
                "    rockAlbedo *= rockSeedTint;",
                "    rockAlbedo *= mix(vec3(1.0), rockMicroSurface.rgb * 2.0, 0.15 * rockDetailFade);",
                "",
                "    /* Sedimentary strata follow world height, warped by the macro",
                "       relief, so boulders and cliffs read as the same geology. */",
                "    float rockStrataPhase = vRockPos.y * 0.40 + (rockMacroSurface.a - 0.5) * 2.3 +",
                "      seedA * 1.6 * uRockObject + sin(vRockPos.x * 0.018 + vRockPos.z * 0.013) * 0.65;",
                "    float rockStrata = 0.5 + 0.5 * sin(rockStrataPhase * 3.14159);",
                "    float rockStrataBand = smoothstep(0.16, 0.84, rockStrata);",
                "    /* Layers thinner than a pixel would shimmer on far mountains; on gentle",
                "       slopes they would look like ripples in sand. */",
                "    float rockStrataNear = (1.0 - smoothstep(0.12, 0.45, fwidth(vRockPos.y) * 0.40)) * max(uRockObject, smoothstep(0.62, 0.40, worldN.y));",
                "    rockStrataBand = mix(0.5, rockStrataBand, rockStrataNear);",
                "    float rockStrataLine = rockStrataNear * smoothstep(0.055, 0.0, abs(fract(rockStrataPhase + 0.5) - 0.5));",
                "    rockAlbedo *= 0.96 + rockStrataBand * 0.07;",
                "    rockAlbedo = mix(rockAlbedo, rockAlbedo * vec3(1.05, 0.96, 0.86), rockStrataBand * 0.18);",
                "    rockAlbedo *= 1.0 - rockStrataLine * 0.10;",
                "",
                "    /* Dark damp crevices, pale freshly chipped edges. */",
                "    rockAlbedo *= 1.0 - rockCavity * 0.13 - rockCrack * 0.20;",
                "    rockAlbedo *= 1.0 + rockExposed * 0.10;",
                "    rockAlbedo = mix(rockAlbedo, rockAlbedo * vec3(1.20, 1.16, 1.08) + vec3(0.016, 0.014, 0.010), rockChip * 0.52);",
                "    /* Worn edges: where a face turns away from flat (the bevel of a",
                "       block, a chipped corner) the stone is paler and rounder in the",
                "       light, so straight cut lines read as weathered rock. */",
                "    float rockEdge = uRockDetail * smoothstep(0.55, 0.92, 1.0 - abs(worldN.y)) *",
                "      (0.35 + 0.65 * max(rockChip, rockExposed));",
                "    rockAlbedo = mix(rockAlbedo, rockAlbedo * vec3(1.28, 1.22, 1.12) + vec3(0.020, 0.018, 0.013), rockEdge * 0.55);",
                "    float rockBase = uRockObject * smoothstep(0.28, -0.85,",
                "      (vRockPos.y - vRockOrigin.y) / max(vRockScale, 0.001));",
                "    float rockLowGround = 1.0 - smoothstep(0.4, 4.6, vRockPos.y);",
                "    float rockDamp = clamp(rockCavity * 0.40 + rockCrack * 0.38 + rockBase * 0.36 +",
                "      rockEnv.b * 0.50 + rockEnv.r * 0.16 + rockLowGround * 0.26 - rockExposed * 0.22, 0.0, 1.0);",
                "    rockAlbedo *= mix(1.0, 0.70, rockDamp * 0.72);",
                "    rockAlbedo = mix(rockAlbedo, rockAlbedo * vec3(0.91, 0.99, 0.93), rockDamp * 0.34);",
                "",
                "    /* Moss: patch field thresholded by moisture, forest shade, water",
                "       proximity, exposure, altitude, orientation (up and shaded north",
                "       faces), base and crevices. Some stones stay almost bare. */",
                "    float rockUp = smoothstep(-0.18, 0.72, worldN.y);",
                "    float rockShadeSide = 0.5 - 0.5 * worldN.z;",
                "    float rockAltitude = smoothstep(0.7, 3.2, vRockPos.y) *",
                "      (1.0 - smoothstep(uMossTop * 0.68, uMossTop, vRockPos.y));",
                "    float rockBasalt = 1.0 - smoothstep(0.022, 0.082, rockLum);",
                "    float rockEnvSuit = clamp(0.22 + rockEnv.r * 0.46 + rockEnv.g * 0.42 +",
                "      rockEnv.b * 0.58 - rockEnv.a * 0.54, 0.0, 1.25);",
                "    float rockOrientation = clamp(0.34 + rockUp * 0.48 + rockShadeSide * 0.22 +",
                "      rockBase * 0.34 + rockCavity * 0.26 - rockExposed * 0.16, 0.0, 1.25);",
                "    float rockSuitability = rockEnvSuit * rockOrientation * rockAltitude *",
                "      (1.0 - rockBasalt * 0.94) * uRockMossScale;",
                "    rockSuitability *= mix(1.0, 0.55 + seedB * 0.75, uRockObject);",
                "    float rockMossPotential = 0.5 + (rockFineMask.r * 0.58 + rockMacroMask.r * 0.42 - 0.5) * 1.25;",
                "    float rockMossThreshold = mix(0.72, 0.30, clamp(rockSuitability, 0.0, 1.0));",
                "    float rockMoss = smoothstep(rockMossThreshold, rockMossThreshold + 0.17,",
                "      rockMossPotential + (rockFineSurface.a - 0.5) * 0.09);",
                "    rockMoss = clamp(rockMoss * bare, 0.0, 0.92);",
                "    /* Moss holds first on the upper edges, breaking the straight line. */",
                "    rockMoss = clamp(rockMoss + uRockDetail * smoothstep(0.15, 0.65, worldN.y) *",
                "      smoothstep(0.95, 0.55, worldN.y) * rockSuitability * 0.35, 0.0, 0.92);",
                "    vec3 rockMossColor = mix(vec3(0.018, 0.052, 0.012), vec3(0.052, 0.112, 0.026), rockFineMask.r);",
                "    rockMossColor = mix(rockMossColor, vec3(0.105, 0.155, 0.040),",
                "      smoothstep(0.60, 0.90, rockFineSurface.a) * 0.32);",
                "    rockMossColor *= 0.78 + rockMicroSurface.a * 0.42;",
                "    rockAlbedo = mix(rockAlbedo, rockMossColor, rockMoss * 0.82);",
                "",
                "    /* Lichen: sparse pale sage/grey crusts with occasional ochre spots,",
                "       favouring exposed faces where moss cannot hold. */",
                "    float rockLichenPotential = max(rockFineMask.g, rockMacroMask.g * 0.84);",
                "    float rockLichenSuit = clamp(0.38 + rockUp * 0.45 + rockExposed * 0.38 +",
                "      rockEnv.a * 0.34 - rockEnv.r * 0.12, 0.0, 1.2) *",
                "      (0.35 + 0.65 * rockAltitude) * (1.0 - rockBasalt * 0.75) * uRockLichenScale;",
                "    float rockLichen = smoothstep(0.30, 0.60, rockLichenPotential * rockLichenSuit) *",
                "      (1.0 - rockMoss * 0.86) * bare;",
                "    vec3 rockLichenColor = mix(vec3(0.220, 0.270, 0.170), vec3(0.400, 0.420, 0.290), rockMacroMask.r);",
                "    rockLichenColor = mix(rockLichenColor, vec3(0.375, 0.155, 0.035),",
                "      smoothstep(0.74, 0.94, rockMacroMineral.r) * 0.65);",
                "    rockAlbedo = mix(rockAlbedo, rockLichenColor, rockLichen * 0.78);",
                "",
                "    diffuseColor.rgb = mix(diffuseColor.rgb, rockAlbedo, bare);",
                "",
                "    /* Roughness variation: dry exposed stone is matte, damp crevices",
                "       and wet bases keep a subtle sheen in the sun. */",
                "    float rockRough = 0.965 - rockExposed * 0.045 - rockChip * 0.075 +",
                "      rockMoss * 0.025 + rockLichen * 0.018;",
                "    rockRough = mix(rockRough, 0.58, rockDamp * 0.60);",
                "    rockRough = mix(rockRough, 0.42,",
                "      rockDamp * smoothstep(0.52, 0.92, rockEnv.b + rockBase * 0.38) * 0.48);",
                "    rockRoughness = clamp(rockRough, 0.38, 0.99);",
                "",
                "    /* Relief normal from the height slope; moss softens it, distance",
                "       fades it so far cliffs do not shimmer. */",
                "    rockReliefWorld = (rockFineRelief * mix(0.42, 0.72, uRockDetail) + rockMacroRelief * (0.07 + 0.55 * rockBroad)) *",
                "      (0.34 + 0.66 * max(rockDetailFade, rockBroad * 0.6)) * bare * (1.0 - rockMoss * 0.55) + rockGullyRelief * 0.60 * bare;",
                "  }",
                "}"].join("\n");
            const hasRoughness = shader.fragmentShader.indexOf("#include <roughnessmap_fragment>") >= 0;
            shader.fragmentShader = shader.fragmentShader
                .replace("#include <common>", "#include <common>\n" +
          (environment ? "uniform sampler2D uRockEnvironment;\n" : "") + "#define GROUND_SHOWN (rockBare < 0.99)\n" + ROCK_GLSL)
                .replace("#include <color_fragment>",
                    "#include <color_fragment>\n" + rockFirst +
          (hasRoughness ? "" : "\n" + rockMain))
                .replace("#include <roughnessmap_fragment>", rockMain +
          "\n#include <roughnessmap_fragment>\n" +
          "roughnessFactor = mix(roughnessFactor, rockRoughness, rockBare);")
                .replace("#include <normal_fragment_maps>", [
                    "#include <normal_fragment_maps>",
                    "if (rockBare > 0.01) {",
                    "  vec3 rockPerturbed = normalize(rockWorldNormal + rockReliefWorld);",
                    "  normal = normalize((viewMatrix * vec4(rockPerturbed, 0.0)).xyz);",
                    "}"].join("\n"));
        });
    }

    /**
     * Create all shared parts once. The renderer is needed for stand-ins.
     * options: { quality, rockEnvironment, rockWorldSize } - quality scales
     * the rock texture resolution, anisotropy and shader detail tiers.
     */
    function create(THREE, renderer, options) {
        options = options || {};
        const quality = options.quality || "high";
        const detail = quality === "low" ? 0 : quality === "medium" ? 1 : 2;
        let maxAnisotropy = 8;
        try {
            if (renderer && renderer.capabilities) {
                maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
            }
        } catch (e) { /* Keep the conservative default. */ }
        const anisotropy = Math.min(maxAnisotropy,
            quality === "low" ? 4 : quality === "medium" ? 8 : 16);
        const stamps = options.scans && options.scans.leaves;
        const atlas = foliageAtlas(THREE, stamps), birchLeaves = birchAtlas(THREE, stamps), willowLeaves = willowAtlas(THREE, stamps), bark = barkTextures(THREE, options.scans);
        const scans = options.scans, rockTex = scans ? {
            surface: dataTexture(THREE, scans.rock, scans.size, scans.size, false, anisotropy),
            mask: dataTexture(THREE, scans.rockMask, scans.size, scans.size, false, anisotropy)
        } : rockTextures(THREE, quality === "low" ? 256 : 512, anisotropy);
        rockTex.environment = options.rockEnvironment || null;
        rockTex.worldSize = options.rockWorldSize || 1;
        rockTex.detail = detail;
        /* Shapes come from files (assets/models/nature), but for the cards of far away. */
        function shape(name) {
            const geometry = options.models.shape("nature/" + name), twigs = geometry.userData.twigs;
            /* Ends of the boughs, fruit hangs there: three numbers each. */
            if (twigs) {
                geometry.userData.twigs = twigs.map(function (_v, i) {
                    return i % 3 ? null : twigs.slice(i, i + 3);
                }).filter(Boolean);
            }
            return geometry;
        }
        function stone(/** @type {string} */ name, /** @type {number} */ splits) {
            const far = splits < 0;
            const whole = shape(name);
            let geometry = (far ? InselAdventure.FarShapes.of(THREE, whole) : whole).toNonIndexed();
            geometry.deleteAttribute("uv"); geometry.deleteAttribute("color");
            /* Round the silhouette: split every triangle in four, so many times over, and push the
               new corners in and out by a smooth noise of their place, so the
               outline against the sky is a weathered curve instead of straight
               cuts. Corners that share a place move together, so no cracks.
               The collider is a plain circle either way. */
            if (!far) {
                const src = geometry.attributes.position, /** @type {number[]} */ out = [];
                function corner(/** @type {number} */ i) {
                    return [src.getX(i), src.getY(i), src.getZ(i)];
                }
                function mid(/** @type {any} */ a, /** @type {any} */ b) {
                    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
                }
                function pushed(/** @type {any} */ v) {
                    const n = Math.sin(v[0] * 5.1 + v[1] * 3.7) * 0.5 +
            Math.sin(v[1] * 6.3 + v[2] * 4.9) * 0.3 +
            Math.sin(v[2] * 7.7 + v[0] * 5.9) * 0.2;
                    const s = 1 + n * 0.055;
                    return [v[0] * s, v[1] * s, v[2] * s];
                }
                function split(/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number[]} */ c, /** @type {number} */ depth) {
                    if (!depth) {
                        [a, b, c].forEach(function (/** @type {number[]} */ v) {
                            out.push.apply(out, pushed(v));
                        });
                        return;
                    }
                    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
                    split(a, ab, ca, depth - 1); split(ab, b, bc, depth - 1);
                    split(ca, bc, c, depth - 1); split(ab, bc, ca, depth - 1);
                }
                for (let f = 0; f + 2 < src.count; f += 3) {
                    split(corner(f), corner(f + 1), corner(f + 2), splits);
                }
                geometry = new THREE.BufferGeometry();
                geometry.setAttribute("position",
                    new THREE.Float32BufferAttribute(out, 3));
                geometry.computeVertexNormals();
            }
            /* Soften the cut facets: average the face normals that share a
               corner and blend most of the way there, so light rolls over an
               edge instead of stopping at a hard straight line. The shape
               itself does not move, so collision is untouched. */
            const pos = geometry.attributes.position, nor = geometry.attributes.normal;
            if (pos && nor) {
                const /** @type {Record<string, any>} */ sums = {};
                /** @type {number} */
                let i, /** @type {string} */ key;
                for (i = 0; i < pos.count; i++) {
                    key = pos.getX(i).toFixed(4) + "," + pos.getY(i).toFixed(4) + "," + pos.getZ(i).toFixed(4);
                    const s = sums[key] || (sums[key] = [0, 0, 0]);
                    s[0] += nor.getX(i); s[1] += nor.getY(i); s[2] += nor.getZ(i);
                }
                for (i = 0; i < pos.count; i++) {
                    key = pos.getX(i).toFixed(4) + "," + pos.getY(i).toFixed(4) + "," + pos.getZ(i).toFixed(4);
                    const a = sums[key], len = Math.hypot(a[0], a[1], a[2]) || 1;
                    const x = nor.getX(i) * 0.25 + a[0] / len * 0.75;
                    const y = nor.getY(i) * 0.25 + a[1] / len * 0.75;
                    const z = nor.getZ(i) * 0.25 + a[2] / len * 0.75;
                    const l = Math.hypot(x, y, z) || 1;
                    nor.setXYZ(i, x / l, y / l, z / l);
                }
                nor.needsUpdate = true;
            }
            return geometry;
        }
        const Levels = InselAdventure.CrownLevels;
        const geo = {
            canopy: shape("tree-crown"),
            canopyBig: shape("tree-crown-big"),
            canopyBirch: shape("birch-crown"),
            canopyWillow: shape("willow-crown"),
            pine: shape("pine-crown"),
            shrub: shape("shrub"),
            frond: shape("palm-frond"),
            palmHeart: shape("palm-heart"),
            rock: stone("rock", InselAdventure.GameData.display.stones[0].split),
            /* The same stone with fewer corners, for some way off, and its shape for the distance. */
            rockLess: InselAdventure.GameData.display.stones.slice(1).map(function (/** @type {{ split: number }} */ level) {
                return stone("rock", level.split);
            }),
            rockFar: stone("rock", -1)
        };
        const maps = { foliage: atlas, leaflet: leafletTexture(THREE, stamps) };
        /* Further away: the crown when its shape key is reached, and photographs of that. Of each: height
           of the plane that lies (0-1), and brightness of the photographs, measured against the crown. */
        const LYING = 0.57;   // of round crowns
        [["canopy", LYING, 0.88, atlas], ["canopyBig", LYING, 0.83, atlas], ["canopyBirch", LYING, 1.07, birchLeaves], ["canopyWillow", LYING, 1.09, willowLeaves],
            ["pine", 0.32, 0.80, atlas], ["shrub", LYING, 1.08, atlas], ["frond", 0, 0, atlas]].forEach(function (level) {
            const name = level[0], mid = geo[name + "Mid"] = Levels.reached(THREE, Levels.takeKey(THREE, geo[name]));
            if (!level[2]) {
                return;
            }
            geo[name + "Far"] = Levels.standIn(THREE, mid, level[1], name !== "pine");
            geo[name + "Far"].attributes.color.array.fill(level[2]);
            maps[name + "Far"] = bakeStandIn(THREE, renderer, function (material) {
                return Levels.sitting(THREE, mid, material);
            }, level[3], 256, 4);
        });
        /* A frond stretched out for its photograph. */
        const spread = unrolled(geo.frondMid);
        geo.frondFar = frondCard(THREE, 5, spread);
        maps.frond = bakeStandIn(THREE, renderer, function (material) {
            const camera = new THREE.OrthographicCamera(-spread.wide, spread.wide, 1.06, -0.02, 0.1, 10);
            camera.position.set(0, 0, 5);
            return { scene: new THREE.Mesh(spread.geometry, material), camera: camera };
        }, maps.leaflet, 512);
        function leaves(map, leafOptions, Kind, flat) {
            return foliage(new (Kind || THREE.MeshLambertMaterial)(Object.assign({
                map: map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true
            }, leafOptions)), false, map === atlas ? "sprays" : flat ? "planes" : "");
        }
        return {
            frondMaterial: function (far) {
                return foliage(new THREE.MeshLambertMaterial(far
                    ? { map: maps.frond, color: new THREE.Color(0.86, 0.86, 0.86), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }   // the card catches more light than its leaflets
                    : { map: maps.leaflet, vertexColors: true, side: THREE.DoubleSide }), true);
            },
            geo: geo, maps: maps, bark: bark, birchBark: birchBarkTextures(THREE), birchLimb: birchLimbTexture(THREE), palmBark: palmBarkTextures(THREE, options.scans),
            pineBark: pineBarkTextures(THREE, options.scans, bark),
            rockTexture: rockTex.surface,
            rockMaskTexture: rockTex.mask,
            rockTextures: rockTex,
            leafMaterial: function (color) {
                return leaves(atlas, { color: color == null ? 0xffffff : color });
            },
            birchLeafMaterial: function () {
                return leaves(birchLeaves);
            },
            willowLeafMaterial: function () {
                return leaves(willowLeaves);
            },
            farMaterial: function (kind) {
                return leaves(maps[kind], null, null, true);
            },
            /** The shape of a rock, made round and fine; whole: its file in assets/models. */
            stone: function (/** @type {string} */ whole) {
                return stone(whole.replace(/^nature\//, ""), InselAdventure.GameData.display.stones[0].split);
            },
            rockMaterial: function (color, mossTop, rockOptions) {
                const material = new THREE.MeshStandardMaterial({
                    color: color == null ? 0xffffff : color,
                    roughness: 0.96, metalness: 0, envMapIntensity: 0.32
                });
                return rock(material, rockTex, "1.0", mossTop,
                    Object.assign({ object: true }, rockOptions || {}));
            }
        };
    }

    InselAdventure.NatureModels = {
        create: create, setRockDetail: setRockDetail, foliage: foliage, barkScale: barkScale, weathered: weathered, peeling: peeling, rock: rock,
        textureTools: { randomSource: randomSource, tileFbm: tileFbm, dataTexture: dataTexture, paintSurface: paintSurface, drawLeaf: drawLeaf, bleedLeaves: bleedLeaves }
    };
})(typeof window !== "undefined" ? window : globalThis);
