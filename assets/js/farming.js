/**
 * Insel Adventure - fields, sowing and harvesting grain.
 *
 * Farm remembers tilled cells of a world-wide grid, what was sown when, and
 * where wild grain was cut. How long a crop takes and what it gives says its kind (OnFields and
 * GrowsWild in abilities/stands.js). Times are absolute game hours. It is pure and runs
 * without Three.js. create() draws the furrows and stalks around the player.
 *
 * Which tools harvest, and how wide, say their ability Reaps (tool.js).
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.WildAbilities && InselAdventure.WildAbilities.OnFields)) {
        require("./wilds/stands.js");
    }
    const Wilds = InselAdventure.Wilds, { OnFields, GrowsWild, Gives } = InselAdventure.WildAbilities;
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    function hash(a, b, c) {
        let h = Math.imul(a ^ Math.imul(b, 374761393) ^ Math.imul(c, 1103515245), 668265263) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    /** @param {string} crop @returns {any} */
    function rules(crop) {
        return Wilds.settings(crop, OnFields);
    }
    /** @param {string} crop @returns {any} */
    function wildRules(crop) {
        return Wilds.settings(crop, GrowsWild);
    }
    /** The crop of old saves, which do not say what was sown. @returns {string} */
    function firstCrop() {
        return /** @type {any} */ (Wilds.able(OnFields)[0]).kind;
    }

    class Farm {
    /** wild: [{ x, z, kind }] clumps of wild grain; their order must not change.
        version counts every change, changes only those of the tilled ground. */
        constructor(wild) {
            /** @type {Map<any, any>} */ this.cells;
            /** @type {Map<any, any>} */ this.wildCut;
            this.wild = wild || []; this.reset();
        }
        reset() {
            this.cells = new Map(); this.wildCut = new Map(); this.version = (this.version || 0) + 1; this.changes = (this.changes || 0) + 1;
        }
        /** Middle of the cell a point lies in, with the cell itself if tilled. */
        spotAt(x, z) {
            const i = Math.floor(x / Farm.CELL), j = Math.floor(z / Farm.CELL);
            return { i: i, j: j, x: (i + 0.5) * Farm.CELL, z: (j + 0.5) * Farm.CELL, cell: this.cells.get(i + "," + j) || null };
        }
        has(i, j) {
            return this.cells.has(i + "," + j);
        }
        till(x, z, now) {
            const s = this.spotAt(x, z);
            if (s.cell || this.cells.size >= Farm.MOST) {
                return false;
            }
            this.cells.set(s.i + "," + s.j, { i: s.i, j: s.j, x: s.x, z: s.z, tilled: now, sown: null, crop: null });
            this.version++; this.changes++;
            return true;
        }
        /** @param {any} cell @param {number} now @param {string} crop a class of wilds/ */
        sow(cell, now, crop) {
            if (!cell || cell.sown != null) {
                return false;
            }
            cell.sown = now; cell.crop = crop; this.version++;
            return true;
        }
        /** 0 just sown .. 1 ripe; null where nothing grows. */
        static growth(cell, now) {
            return cell.sown == null ? null : clamp((now - cell.sown) / rules(cell.crop).hours, 0, 1);
        }
        static hoursLeft(cell, now) {
            return Math.max(0, rules(cell.crop).hours - (now - cell.sown));
        }
        wildStands(index, now) {
            return !this.wildCut.has(index) || now - this.wildCut.get(index) >= wildRules(this.wild[index].kind).backHours;
        }
        /** What is ripe within the radius: { cells, wild (indices), x, z and kind of the nearest } or null. */
        ripeNear(x, z, radius, now) {
            const self = this;
            let best = 1e9;
            const out = { cells: /** @type {any[]} */ ([]), wild: /** @type {any[]} */ ([]), x: x, z: z, kind: "" }, reach = Math.ceil(radius / Farm.CELL);
            function near(o, kind) {
                const d = Math.hypot(o.x - x, o.z - z);
                if (d > radius) {
                    return false;
                }
                if (d < best) {
                    best = d; out.x = o.x; out.z = o.z; out.kind = kind;
                }
                return true;
            }
            const at = this.spotAt(x, z);
            for (let i = at.i - reach; i <= at.i + reach; i++) {
                for (let j = at.j - reach; j <= at.j + reach; j++) {
                    const cell = this.cells.get(i + "," + j);
                    if (cell && Farm.growth(cell, now) === 1 && near(cell, cell.crop)) {
                        out.cells.push(cell);
                    }
                }
            }
            this.wild.forEach(function (w, index) {
                if (self.wildStands(index, now) && near(w, w.kind)) {
                    out.wild.push(index);
                }
            });
            return best < 1e9 ? out : null;
        }
        /** Cuts what ripeNear() found; returns what it gives: [{ kind, item, count }], @returns {{ kind: string, item: string, count: number }[]} */
        harvest(found, now) {
            const /** @type {Map<string, number>} */ got = new Map();
            function more(/** @type {string} */ kind, /** @type {number} */ count) {
                got.set(kind, (got.get(kind) || 0) + count);
            }
            found.cells.forEach(function (cell) {
                more(cell.crop, rules(cell.crop).gives); cell.sown = null; cell.crop = null; cell.tilled = now;
            });
            found.wild.forEach((index) => {
                const kind = this.wild[index].kind; more(kind, wildRules(kind).gives); this.wildCut.set(index, now);
            });
            this.version++;
            return Array.from(got, function (one) {
                return { kind: one[0], item: Wilds.settings(one[0], Gives).item, count: one[1] };
            });
        }
        /** Crops where wet(x, z) are hours further than time alone would have them. */
        water(hours, now, wet) {
            let changed = false;
            this.cells.forEach(function (cell) {
                if (cell.sown === null || Farm.growth(cell, now) >= 1 || !wet(cell.x, cell.z)) {
                    return;
                }
                cell.sown -= hours; changed = true;
            });
            if (changed) {
                this.version++;
            }
        }
        /** Makes room, for example for a building. */
        clear(x, z, radius) {
            this.cells.forEach((cell, key) => {
                if (Math.hypot(cell.x - x, cell.z - z) < radius + Farm.CELL * 0.5) {
                    this.cells.delete(key); this.version++; this.changes++;
                }
            });
        }
        /** Fallow cells turn into meadow again. */
        prune(now) {
            this.cells.forEach((cell, key) => {
                if (cell.sown == null && now - cell.tilled > Farm.FALLOW_HOURS) {
                    this.cells.delete(key); this.version++; this.changes++;
                }
            });
            this.wildCut.forEach((_at, index) => {
                if (this.wildStands(index, now)) {
                    this.wildCut.delete(index);
                }
            });
        }
        /** Cells: [i, j, tilled, sown, crop], the crop only when it is not that of old saves. */
        serialize() {
            function r(v) {
                return v == null ? null : Math.round(v * 10) / 10;
            }
            return {
                cells: Array.from(this.cells.values()).map(function (c) {
                    return [c.i, c.j, r(c.tilled), r(c.sown)].concat(c.crop && c.crop !== firstCrop() ? [c.crop] : []);
                }),
                wild: Array.from(this.wildCut).map(function (e) {
                    return [e[0], r(e[1])];
                })
            };
        }
        restore(data, now) {
            this.reset();
            function time(v) {
                return Number.isFinite(v) && v <= now + 1;
            }
            (data && Array.isArray(data.cells) ? data.cells : []).slice(0, Farm.MOST).forEach((e) => {
                if (!Array.isArray(e) || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || !time(e[2]) || e[3] != null && !time(e[3])) {
                    return;
                }
                this.till((e[0] + 0.5) * Farm.CELL, (e[1] + 0.5) * Farm.CELL, e[2]);
                const crop = e[4] == null ? firstCrop() : e[4];
                if (e[3] != null && rules(crop)) {
                    this.sow(this.cells.get(e[0] + "," + e[1]), e[3], crop);
                }
            });
            (data && Array.isArray(data.wild) ? data.wild : []).forEach((e) => {
                if (Array.isArray(e) && this.wild[e[0]] && time(e[1])) {
                    this.wildCut.set(e[0], e[1]);
                }
            });
            this.prune(now);
        }
    }
    Farm.CELL = 1.5;            // metres
    Farm.MOST = 400;            // cells
    Farm.FALLOW_HOURS = 240;

    /* ---------- Presentation ---------- */

    const REACH = 90, STEP = 18;   // metres drawn, metres walked before it is redone

    /**
     * options: farm, models, heightAt(x, z), map (soil texture), soil (scan of soil, optional), wind(material).
     * Returns { group, update(x, z, now) }.
     */
    function create(THREE, options) {
        const farm = options.farm, group = new THREE.Group(), CELL = Farm.CELL;
        const soil = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ map: options.map, vertexColors: true }));
        if (options.soil) {
            soil.material.map = options.soil.map; soil.material.bumpMap = options.soil.bump; soil.material.bumpScale = 3;
            soil.material.color.setScalar(0.51 / options.soil.mean[1]);   // as light as the sand before
        }
        soil.receiveShadow = true; soil.frustumCulled = true; soil.visible = false;
        const stalkMat = options.wind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
        let seen = "";
        const dummy = new THREE.Object3D(), tint = new THREE.Color();
        const looks = Wilds.able(OnFields).map(function (/** @type {any} */ one) {
            return { kind: one.kind, geo: options.models.shape(Wilds.get(one.kind).models[0]), crops: /** @type {any} */ (null), young: new THREE.Color(one.ability.settings.young), ripe: new THREE.Color(one.ability.settings.ripe) };
        });
        group.add(soil);

        /* Four furrows per cell that run on into the next one. */
        const ROWS = 17, COLS = 4;
        function plough(cells) {
            soil.visible = cells.length > 0;
            soil.geometry.dispose();
            soil.geometry = new THREE.BufferGeometry();
            if (!cells.length) {
                return;
            }
            const pos = [], col = [], uv = [], idx = [];
            cells.forEach(function (c) {
                const open = { w: !farm.has(c.i - 1, c.j), e: !farm.has(c.i + 1, c.j), n: !farm.has(c.i, c.j - 1), s: !farm.has(c.i, c.j + 1) };
                const first = pos.length / 3, wet = c.sown != null ? 0.86 : 1;
                for (let r = 0; r < ROWS; r++) {
                    for (let q = 0; q < COLS; q++) {
                        const u = q / (COLS - 1), v = r / (ROWS - 1), x = (c.i + u) * CELL, z = (c.j + v) * CELL;
                        const ridge = 0.5 - 0.5 * Math.cos(v * 4 * 2 * Math.PI), rough = hash(Math.round(x * 20), Math.round(z * 20), 7);
                        const edge = open.w && !q || open.e && q === COLS - 1 || open.n && !r || open.s && r === ROWS - 1;
                        pos.push(x, options.heightAt(x, z) + (edge ? -0.04 : 0.035 + 0.085 * ridge + 0.03 * rough), z);
                        const k = (0.55 + 0.45 * ridge) * (0.85 + 0.3 * rough) * wet;
                        col.push(0.60 * k, 0.40 * k, 0.26 * k);
                        uv.push(x / 1.7, z / 1.7);
                        if (r && q) {
                            const n = first + r * COLS + q; idx.push(n - COLS - 1, n - 1, n - COLS, n - COLS, n - 1, n);
                        }
                    }
                }
            });
            soil.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
            soil.geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
            soil.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
            soil.geometry.setIndex(idx);
            soil.geometry.computeVertexNormals();
        }
        /** Draws the stalks of one kind. @param {any} look @param {any[]} all of every kind */
        function plant(look, all) {
            const list = all.filter(function (p) {
                return p.kind === look.kind;
            });
            let crops = look.crops;
            if (!crops || crops.instanceMatrix.count < list.length) {
                if (crops) {
                    group.remove(crops); crops.dispose();
                }
                crops = look.crops = new THREE.InstancedMesh(look.geo, stalkMat, Math.max(256, Math.ceil(list.length * 1.4)));
                crops.setColorAt(0, tint);
                crops.castShadow = crops.receiveShadow = true;
                group.add(crops);
            }
            crops.count = list.length; crops.visible = list.length > 0;
            list.forEach(function (p, n) {
                dummy.position.set(p.x, options.heightAt(p.x, p.z) - 0.02, p.z);
                dummy.rotation.set(0, p.turn, 0);
                dummy.scale.set(mix(0.55, 1, p.g), p.high * mix(0.10, 1, smooth(0, 0.85, p.g)), mix(0.55, 1, p.g));
                dummy.updateMatrix();
                crops.setMatrixAt(n, dummy.matrix);
                crops.setColorAt(n, tint.copy(look.young).lerp(look.ripe, smooth(0.6, 1, p.g)).multiplyScalar(p.light));
            });
            crops.instanceMatrix.needsUpdate = crops.instanceColor.needsUpdate = true;
            if (list.length) {
                crops.computeBoundingSphere();
            }
        }
        return {
            group: group,
            /** Call every frame; it only works when something changed. */
            update: function (x, z, now) {
                const key = farm.version + "|" + Math.floor(now / 1.5) + "|" + Math.round(x / STEP) + "," + Math.round(z / STEP);
                if (key === seen) {
                    return;
                }
                seen = key;
                farm.prune(now);
                const cells = Array.from(farm.cells.values()).filter(function (c) {
                        return Math.hypot(c.x - x, c.z - z) < REACH;
                    }), list = [];
                cells.forEach(function (c) {
                    const g = Farm.growth(c, now);
                    if (g === null) {
                        return;
                    }
                    for (let k = 0; k < 12; k++) {
                        /* Sown along the furrows. */
                        list.push({ kind: c.crop, g: g, turn: hash(c.i, c.j, k) * 6.283, high: 0.92 + 0.16 * hash(c.j, c.i, k), light: 0.85 + 0.25 * hash(k, c.i, c.j),
                            x: (c.i + (k % 3 + 0.5 + (hash(c.i, k, c.j) - 0.5) * 0.5) / 3) * CELL,
                            z: (c.j + (Math.floor(k / 3) + 0.5 + (hash(k, c.j, c.i) - 0.5) * 0.35) / 4) * CELL });
                    }
                });
                farm.wild.forEach(function (w, i) {
                    if (Math.hypot(w.x - x, w.z - z) > REACH || !farm.wildStands(i, now)) {
                        return;
                    }
                    for (let k = 0; k < 3; k++) {
                        const a = hash(i, k, 21) * 6.283, d = 0.32 * k * 0.6;
                        list.push({ kind: w.kind, g: 1, x: w.x + Math.cos(a) * d, z: w.z + Math.sin(a) * d, turn: a, high: 0.82 + 0.3 * hash(i, k, 22), light: 0.82 + 0.3 * hash(i, k, 23) });
                    }
                });
                plough(cells); looks.forEach(function (look) {
                    plant(look, list);
                });
            }
        };
    }

    InselAdventure.Farm = Farm;
    InselAdventure.Farming = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Farm: Farm };
    }
})(typeof window !== "undefined" ? window : globalThis);
