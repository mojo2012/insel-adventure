/**
 * Insel Adventure - photo scans of ground, rock, bark, leaves, blossoms and of
 * the wood, clay, thatch, cloth and iron of things.
 *
 * photo-textures.js holds the pictures inside a script, because a page opened
 * straight from disk may not read image files into WebGL. PhotoScans.load
 * unpacks them into plain pixels before the island is built. Without them
 * (not there, or the browser cannot read them) the painted textures of
 * nature-models.js and ground-cover.js take their place.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** Colour (RGB) and height or relief picture to one RGBA array, height in alpha. */
    function combine(colour, relief, channel) {
        const out = new Uint8Array(colour.length);
        for (let i = 0; i < out.length; i += 4) {
            out[i] = colour[i]; out[i + 1] = colour[i + 1]; out[i + 2] = colour[i + 2];
            out[i + 3] = relief[i + channel];
        }
        return out;
    }
    /**
     * Rock mask: moss and lichen from the relief picture, then the slope of its
     * height (blue) around 0.5. Slopes stay the same whatever the resolution.
     */
    function rockMask(relief, size) {
        const out = new Uint8Array(relief.length), steep = 1.7 * size / 512;
        function height(x, y) {
            return relief[(((y + size) % size) * size + (x + size) % size) * 4 + 2] / 255;
        }
        function pack(slope) {
            return Math.max(0, Math.min(255, Math.round(255 * (0.5 - slope * steep))));
        }
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const i = (y * size + x) * 4;
                out[i] = relief[i]; out[i + 1] = relief[i + 1];
                out[i + 2] = pack(height(x + 1, y) - height(x - 1, y));
                out[i + 3] = pack(height(x, y + 1) - height(x, y - 1));
            }
        }
        return out;
    }

    /* Leaves on the sheet, tip on top: x, y, width, height. See the bake script. */
    const LEAVES = {
            fern: [[0, 0, 128, 640], [128, 0, 128, 640], [256, 0, 128, 640]],
            fir: [[384, 0, 320, 320], [704, 0, 320, 320], [384, 320, 320, 320], [704, 320, 320, 320]],
            broad: [[0, 640, 96, 192], [96, 640, 96, 192], [192, 640, 96, 192], [288, 640, 96, 192]],
            birch: [[0, 832, 128, 192], [128, 832, 128, 192], [256, 832, 128, 192]],
            willow: [[384, 640, 64, 384], [448, 640, 64, 384]],
            dock: [[512, 640, 128, 384], [640, 640, 128, 384]],
            blade: [[768, 640, 64, 384], [896, 640, 64, 384], [832, 640, 64, 384]],
            plain: [[960, 640, 64, 384]],
            jagged: [[0, 1152, 128, 256], [128, 1152, 128, 256]],
            lobed: [[256, 1152, 128, 256]],
            oval: [[512, 1152, 128, 256]],
            trefoil: [[640, 1152, 128, 128]],
            round: [[640, 1280, 128, 128]],
            /* Blossoms from above, in their own colours. */
            daisy: [[0, 1024, 128, 128]], poppy: [[128, 1024, 128, 128]], cornflower: [[256, 1024, 128, 128]], buttercup: [[384, 1024, 128, 128]],
            celandine: [[512, 1024, 128, 128]], clover: [[640, 1024, 128, 128]], violet: [[768, 1024, 128, 128]], dandelion: [[896, 1024, 128, 128]]
        }, SHEET = [1024, 1408];
    /** Where a leaf lies in a texture of the sheet, v = 0 at the stalk: [u0, u1, v at stalk, v at tip]. */
    function leafUv(kind, index) {
        const c = LEAVES[kind][index % LEAVES[kind].length];
        return [c[0] / SHEET[0], (c[0] + c[2]) / SHEET[0], (c[1] + c[3] - 1) / SHEET[1], (c[1] + 1) / SHEET[1]];
    }
    /** Draws photographed leaves in any colour on a canvas; sheet: canvas of the leaves. */
    function LeafStamps(sheet) {
        this.sheet = sheet; this.tinted = {};
    }
    /** Stalk at x, y; angle and hue in the units of the canvas, light in percent. */
    LeafStamps.prototype.draw = function (ctx, kind, index, x, y, angle, len, hue, sat, light) {
        const c = LEAVES[kind][index % LEAVES[kind].length], h = Math.round(hue / 5) * 5, l = Math.max(2, Math.round(light / 3) * 3), s = Math.round(sat / 8) * 8;
        const key = [kind, index % LEAVES[kind].length, h, s, l].join();
        let leaf = this.tinted[key];
        if (!leaf) {
            leaf = this.tinted[key] = global.document.createElement("canvas");
            const shrink = kind === "fir" ? 1 : 0.5;
            leaf.width = c[2] * shrink; leaf.height = c[3] * shrink;
            const g = /** @type {CanvasRenderingContext2D} */ (leaf.getContext("2d"));
            g.imageSmoothingQuality = "high";
            g.drawImage(this.sheet, c[0], c[1], c[2], c[3], 0, 0, leaf.width, leaf.height);
            g.globalCompositeOperation = "multiply";
            g.fillStyle = "hsl(" + h + "," + s + "%," + l / 0.6 + "%)";   // the leaves are 0.6 bright
            g.fillRect(0, 0, leaf.width, leaf.height);
            g.globalCompositeOperation = "destination-in";
            g.drawImage(this.sheet, c[0], c[1], c[2], c[3], 0, 0, leaf.width, leaf.height);
        }
        const wide = len * c[2] / c[3];
        ctx.save();
        ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2);
        ctx.drawImage(leaf, -wide / 2, -len, wide, len);
        ctx.restore();
    };

    /* ---------- Things made of wood, clay, cloth ... ---------- */
    /** Edge of a small scan in the world (m), depth of its relief. */
    const SURFACES = {
        wood: [1.3, 2.2], clay: [1.4, 1.4], thatch: [1.6, 2.5], soil: [1.5, 3], iron: [0.7, 0.5], cloth: [0.55, 1.2],
        palm: [1.6, 3], pineBark: [1.2, 4]
    };
    /** The small scans as textures, made when first asked for. */
    /** @param {any} pixels @param {number} size */
    function Surfaces(pixels, size) {
        this.pixels = pixels; this.size = size; this.made = {};
    }
    /** { map, bump, mean: linear mean colour } of a kind. */
    Surfaces.prototype.get = function (THREE, kind) {
        if (this.made[kind]) {
            return this.made[kind];
        }
        const tools = InselAdventure.NatureModels.textureTools, data = this.pixels[kind], sum = [0, 0, 0];
        let n = 0;
        for (let i = 0; i < data[0].length; i += 52) {
            for (let k = 0; k < 3; k++) {
                sum[k] += Math.pow(data[0][i + k] / 255, 2.2);
            }
            n++;
        }
        return (this.made[kind] = {
            map: tools.dataTexture(THREE, data[0], this.size, this.size, true), bump: tools.dataTexture(THREE, data[1], this.size, this.size, false),
            mean: sum.map(function (v) {
                return v / n;
            })
        });
    };
    /** A material of plain colour gets the scan, and keeps its colour as the mean. */
    Surfaces.prototype.coat = function (THREE, material, kind) {
        if (material.userData.scan) {
            return material;
        }
        const made = this.get(THREE, kind);
        material.map = made.map; material.bumpMap = made.bump; material.bumpScale = SURFACES[kind][1];
        if (kind === "wood") {   // weathered in the open
            const grey = material.color.r * 0.3 + material.color.g * 0.55 + material.color.b * 0.15;
            material.color.lerp(new THREE.Color().setRGB(grey * 1.18, grey, grey * 0.76, THREE.ColorManagement.workingColorSpace), 0.34);
        }
        material.color.setRGB(material.color.r / made.mean[0], material.color.g / made.mean[1], material.color.b / made.mean[2], THREE.ColorManagement.workingColorSpace);
        material.userData.scan = kind;
        return material;
    };
    /**
     * Coat everything below a group whose material asks for it (userData.surface)
     * and lay the texture over its shapes: metres wide, grain along the piece.
     * Models from files keep their own texture coordinates.
     */
    Surfaces.prototype.dress = function (THREE, group) {
        const self = this;
        let seed = 1;
        group.traverse(function (mesh) {
            const kind = mesh.isMesh && mesh.material.userData && mesh.material.userData.surface;
            if (!kind) {
                return;
            }
            self.coat(THREE, mesh.material, kind);
            seed = (seed * 16807) % 2147483647;
            if (!mesh.geometry.userData.ownUv) {
                mesh.geometry = wrapped(THREE, mesh.geometry, SURFACES[kind][0], [seed % 97 / 97, seed % 89 / 89]);
            }
        });
        return group;
    };
    /** Texture coordinates from three sides, u along the longest edge of the shape. */
    function boxUv(position, scale, shift) {
        const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9], uv = new Float32Array(position.length / 3 * 2);
        let i, k;
        for (i = 0; i < position.length; i++) {
            k = i % 3; low[k] = Math.min(low[k], position[i]); high[k] = Math.max(high[k], position[i]);
        }
        const size = [0, 1, 2].map(function (a) {
            return high[a] - low[a];
        });
        for (i = 0; i < position.length; i += 9) {
            const p = position, ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
            const n = [Math.abs(ay * bz - az * by), Math.abs(az * bx - ax * bz), Math.abs(ax * by - ay * bx)];
            const face = n[0] > n[1] && n[0] > n[2] ? 0 : n[1] > n[2] ? 1 : 2, axes = [0, 1, 2].filter(function (a) {
                return a !== face;
            });
            if (size[axes[1]] > size[axes[0]]) {
                axes.reverse();
            }
            for (k = 0; k < 3; k++) {
                uv[(i / 3 + k) * 2] = p[i + k * 3 + axes[0]] / scale + shift[0];
                uv[(i / 3 + k) * 2 + 1] = p[i + k * 3 + axes[1]] / scale + shift[1] + face * 0.31;
            }
        }
        return uv;
    }
    function wrapped(THREE, geometry, scale, shift) {
        const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
        g.setAttribute("uv", new THREE.BufferAttribute(boxUv(g.attributes.position.array, scale, shift), 2));
        return g;
    }

    function draw(url, width, height) {
        return new Promise(function (resolve, reject) {
            const image = new global.Image();
            image.onload = function () {
                try {
                    const canvas = global.document.createElement("canvas");
                    canvas.width = width; canvas.height = height;
                    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { willReadFrequently: true }));
                    ctx.imageSmoothingQuality = "high";
                    ctx.drawImage(image, 0, 0, width, height);
                    resolve(canvas);
                } catch (e) {
                    reject(e);
                }
            };
            image.onerror = function () {
                reject(new Error("scan"));
            };
            image.src = url;
        });
    }
    function pixels(url, size) {
        return draw(url, size, size).then(function (canvas) {
            const data = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d")).getImageData(0, 0, size, size).data;
            canvas.width = canvas.height = 0;   // else a phone keeps its memory for a good while
            return data;
        });
    }
    const LARGE = ["meadow", "litter", "sand", "gravel", "rock", "bark"];
    /**
     * Resolves to { size, leaves (LeafStamps), surfaces (Surfaces), meadow, litter, sand, gravel,
     * bark, barkHeight, rock, rockMask, mud (light in the colour, height in alpha; mudSize) } or null.
     */
    function load(size, things = size) {
        const data = InselAdventure.PhotoTextureData;
        if (!data) {
            return Promise.resolve(null);
        }
        const names = Object.keys(data).filter(function (name) {
            return name !== "leaves";
        });
        let sheet = null;
        return draw(data.leaves[0], SHEET[0], SHEET[1]).then(async function (canvas) {
            sheet = canvas;
            /* One after the other: every picture is in memory three times until it is unpacked. */
            const /** @type {Uint8ClampedArray[][]} */ pairs = [];
            for (const name of names) {
                const /** @type {Uint8ClampedArray[]} */ pair = [];
                for (const url of data[name]) {
                    pair.push(await pixels(url, LARGE.indexOf(name) < 0 ? things : size));
                }
                pairs.push(pair);
            }
            return pairs;
        }).then(function (pairs) {
            const out = { size: size, leaves: new LeafStamps(sheet), mudSize: things }, small = {};
            names.forEach(function (name, i) {
                if (LARGE.indexOf(name) < 0) {
                    small[name] = pairs[i].map(function (a) {
                        return new Uint8Array(a.buffer);
                    });
                } else {
                    out[name] = combine(pairs[i][0], pairs[i][1], name === "rock" ? 2 : 0);
                }
            });
            small.rock = [out.rock];
            InselAdventure.PhotoScans.surfaces = out.surfaces = new Surfaces(small, things);
            out.mud = combine(small.mud[0], small.mud[1], 0);
            out.rockMask = rockMask(pairs[names.indexOf("rock")][1], size);
            out.barkHeight = new Uint8Array(pairs[names.indexOf("bark")][1]);
            for (let i = 3; i < out.bark.length; i += 4) {
                out.bark[i] = 255;
            }
            InselAdventure.PhotoTextureData = null;   // several megabytes of text
            return out;
        }).catch(function () {
            return null;
        });
    }

    /** surfaces: the small scans once load has found them, else null. */
    InselAdventure.PhotoScans = { surfaces: null, load: load, pixels: pixels, leafUv: leafUv, LeafStamps: LeafStamps, SURFACES: SURFACES, combine: combine, rockMask: rockMask, boxUv: boxUv };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PhotoScans;
    }
})(typeof window !== "undefined" ? window : globalThis);
