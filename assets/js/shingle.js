/**
 * Insel Adventure - the loose stones on the beach around the player.
 *
 * Too small to bump into and too many for a list. The beach is divided into squares, and each has its stone, or none:
 * which one, where and how large comes from the number of the square, so it lies there again when one comes
 * back. Many lie where the ground is gravel, few on sand. Kinds and amounts: data/shore.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.shore)) {
        require("./data/shore.js");
    }
    if (typeof require === "function" && !InselAdventure.SeededRandom) {
        require("./core.js");
    }
    const RULES = InselAdventure.GameData.shore, { smooth, lerp } = InselAdventure.MathUtils, { SeededRandom } = InselAdventure;
    const EAST = 73856093, SOUTH = 19349663, OFTEN = 83492791;   // large primes, mix the numbers of a square into one
    const TURN = Math.PI * 2, MATRIX = 16, COLOUR = 3;

    /** @typedef {{ models: string[], cell: number, radius: number, near: number, gravel: number, sand: number, size: [number, number], rare: number, shadow: boolean }} Layer */
    /** @typedef {{ x: number, y: number, z: number, size: number, wet: boolean, random: () => number }} Stone */
    /** @typedef {{ height: (x: number, z: number) => number, gravel: (x: number, z: number) => number }} Beach */

    /**
     * The stone of a square, or null. @param {Layer} layer @param {number} number which of the layers
     * @param {number} ix @param {number} iz @param {Beach} beach @returns {Stone | null}
     */
    function stoneOf(layer, number, ix, iz, beach) {
        const random = SeededRandom.source((Math.imul(ix, EAST) ^ Math.imul(iz, SOUTH) ^ Math.imul(number + 1, OFTEN)) >>> 0), chance = random();
        if (chance > Math.max(layer.gravel, layer.sand)) {
            return null;
        }
        const x = (ix + random()) * layer.cell, z = (iz + random()) * layer.cell, h = beach.height(x, z);
        const [deepest = 0, low = 0, high = 0, highest = 0] = RULES.lies.height, [none = 0, all = 0] = RULES.lies.gravel;
        const there = smooth(deepest, low, h) * (1 - smooth(high, highest, h));
        if (!there || chance > there * lerp(layer.sand, layer.gravel, smooth(none, all, beach.gravel(x, z)))) {
            return null;
        }
        const size = lerp(layer.size[0], layer.size[1], Math.pow(random(), layer.rare));
        return { x, y: h + size * RULES.lying.out, z, size, wet: h > (RULES.wet[0] || 0) && h < (RULES.wet[1] || 0), random };
    }

    /**
     * game: scene, models, material, terrain, groundH(x, z), softGround(), clearings(x, z, r), colours(x, z, wet), few: draws only half of them.
     * @param {any} THREE @param {any} game
     */
    function create(THREE, game) {
        const { scene, models, material, terrain, groundH } = game, dummy = new THREE.Object3D(), tint = new THREE.Color(), soft = {};
        const beach = {
            height: groundH,
            gravel: (/** @type {number} */ x, /** @type {number} */ z) => game.softGround().at(x, z, soft).gravel
        };
        const layers = RULES.shingle.map(function (/** @type {Layer} */ layer) {
            const most = Math.ceil(Math.PI * Math.pow(layer.radius / layer.cell + 1, 2) * layer.gravel / layer.models.length * (1 + RULES.fades));
            const shapes = layer.models.map((model) => models.shape(model));
            /* First all kinds for near by, then the same with fewer corners. */
            return { layer, most, piles: shapes.concat(shapes.map((shape) => InselAdventure.FarShapes.of(THREE, shape))).map(function (shape, i) {
                const mesh = new THREE.InstancedMesh(shape, material, most);
                mesh.setColorAt(0, tint);
                mesh.castShadow = layer.shadow && i < shapes.length; mesh.receiveShadow = true;
                mesh.count = 0; mesh.visible = false; mesh.boundingSphere = new THREE.Sphere();
                scene.add(mesh);
                return { mesh, count: 0, at: new Float32Array(most * MATRIX), colours: new Float32Array(most * COLOUR) };
            }) };
        });
        let /** @type {Generator<undefined, void> | null} */ work = null, lastX = Infinity, lastZ = Infinity;

        /** @param {any} set @param {Stone} stone @param {number} away */
        function put(set, stone, away) {
            const { layer, piles, most } = set, { random } = stone, kinds = layer.models.length, pile = piles[Math.floor(random() * kinds) + (away < layer.near ? 0 : kinds)];
            if (pile.count >= most) {
                return;
            }
            const size = stone.size * Math.min(1, (1 - away / layer.radius) / RULES.fades), { tilt } = RULES.lying;
            dummy.position.set(stone.x, stone.y, stone.z);
            dummy.rotation.set((random() - 0.5) * 2 * tilt, random() * TURN, (random() - 0.5) * 2 * tilt, "YXZ");
            dummy.scale.set(size, size * lerp(1 - RULES.fades, 1 + RULES.fades, random()), size);
            dummy.updateMatrix();
            dummy.matrix.toArray(pile.at, pile.count * MATRIX);
            const colours = game.colours(stone.x, stone.z, stone.wet);
            tint.setHex(colours[Math.floor(random() * colours.length)]).toArray(pile.colours, pile.count * COLOUR);
            pile.count++;
        }
        /** Row for row, so that it can be spread over several frames. @param {number} px @param {number} pz */
        function *lay(px, pz) {
            const far = Math.abs(terrain.coastRadius(Math.atan2(pz, px)) - Math.hypot(px, pz));
            for (let number = 0; number < layers.length; number++) {
                const set = layers[number], { layer, piles } = set, { cell, radius } = layer, clearings = game.clearings(px, pz, radius);
                piles.forEach(function (/** @type {any} */ pile) {
                    pile.count = 0;
                });
                for (let iz = Math.floor((pz - radius) / cell); far < RULES.sea + radius && iz <= (pz + radius) / cell; iz++) {
                    for (let ix = Math.floor((px - radius) / cell); ix <= (px + radius) / cell; ix++) {
                        if (game.few && (ix + iz) % 2 || Math.hypot(ix * cell - px, iz * cell - pz) > radius) {
                            continue;
                        }
                        const stone = stoneOf(layer, number, ix, iz, beach), away = stone ? Math.hypot(stone.x - px, stone.z - pz) : Infinity;
                        if (stone && away < radius && !clearings.some(function (/** @type {any} */ c) {
                            return c.covers ? c.covers(stone.x, stone.z) : Math.hypot(c.x - stone.x, c.z - stone.z) < c.r;
                        })) {
                            put(set, stone, away);
                        }
                    }
                    yield;
                }
                piles.forEach(function (/** @type {any} */ pile) {
                    show(pile, px, pz, radius);
                });
            }
        }
        /** @param {any} pile @param {number} px @param {number} pz @param {number} radius */
        function show(pile, px, pz, radius) {
            const { mesh, count } = pile;
            mesh.count = count; mesh.visible = count > 0;
            if (!count) {
                return;
            }
            mesh.boundingSphere.set(new THREE.Vector3(px, groundH(px, pz), pz), radius + 1);
            [[mesh.instanceMatrix, pile.at], [mesh.instanceColor, pile.colours]].forEach(function ([values, from]) {
                const used = count * values.itemSize;
                values.array.set(from.subarray(0, used));
                values.clearUpdateRanges(); values.addUpdateRange(0, used); values.needsUpdate = true;
            });
        }
        /** Everything at once, after a jump or when something was built or dug. @param {number} x @param {number} z */
        function refresh(x, z) {
            lastX = x; lastZ = z; work = null;
            Array.from(lay(x, z));
        }
        /** Call every frame. @param {number} x @param {number} z */
        function follow(x, z) {
            const away = Math.hypot(x - lastX, z - lastZ), nearest = Math.min(...RULES.shingle.map((/** @type {Layer} */ layer) => layer.radius));
            if (away > nearest) {
                refresh(x, z); return;
            }
            if (!work && away > nearest * RULES.again) {
                lastX = x; lastZ = z; work = lay(x, z);
            }
            const until = performance.now() + RULES.budget;
            while (work && performance.now() < until) {
                if (work.next().done) {
                    work = null;
                }
            }
        }
        return { refresh, follow, count: () => layers.flatMap((/** @type {any} */ set) => set.piles.map((/** @type {any} */ pile) => pile.mesh.count)) };
    }

    InselAdventure.Shingle = { create, stoneOf };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Shingle;
    }
})(typeof window !== "undefined" ? window : globalThis);
