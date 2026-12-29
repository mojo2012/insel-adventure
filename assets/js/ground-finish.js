/**
 * Insel Adventure - the last touches to the ground, once everything on it is planted.
 *
 * Planting draws its random numbers from the ground, so what flattens or colours it
 * afterwards must not come earlier.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const lerp = InselAdventure.MathUtils.lerp, smooth = InselAdventure.MathUtils.smooth;

    function finish(THREE, { terrain, scene, ground, riverside, cliffs, shore, meadow, waters }) {
        const terrainHeights = terrain.heights;
        const position = ground.groundGeo.attributes.position;
        riverside.filledPits.concat(terrain.settleCliffFoot()).forEach(function (i) {
            position.array[i * 3 + 1] = terrainHeights[i];
        });
        ground.groundGeo.attributes.normal.array.set(ground.terrainNormals(terrain.terrainSegments + 1, terrain.terrainStep));
        ground.layRelief();
        position.needsUpdate = ground.groundGeo.attributes.normal.needsUpdate = true;
        /* What was sea floor looks like the bank beside it, from the outside in. */
        const row = terrain.terrainSegments + 1, left = new Set(cliffs.newShore);
        for (let round = 0; round < 6 && left.size; round++) {
            const done = [];
            left.forEach(function (i) {
                const near = [1, -1, row, -row, row + 1, -row - 1, row - 1, 1 - row].map(function (d) {
                    return i + d;
                }).filter(function (k) {
                    return !left.has(k) && terrainHeights[k] > 0;
                });
                if (!near.length) {
                    return;
                }
                [[ground.groundColors, 3], [ground.groundAttrs, 3], [shore.softGround.data, 4]].forEach(function (one) {
                    for (let c = 0; c < one[1]; c++) {
                        one[0][i * one[1] + c] = near.reduce(function (sum, k) {
                            return sum + one[0][k * one[1] + c];
                        }, 0) / near.length;
                    }
                });
                done.push(i);
            });
            done.forEach(function (i) {
                left.delete(i);
            });
        }
        /* Beds of lakes and river pools are mud, see GroundCover.surface. */
        for (let i = 0; i < terrainHeights.length; i++) {
            if (terrainHeights[i] < 0.5) {
                continue;
            }
            const deep = terrain.waterDepthAt(position.array[i * 3], position.array[i * 3 + 2]);
            if (deep < 0.05) {
                continue;
            }
            ground.groundAttrs[i * 3] *= 1 - smooth(0, 0.4, deep);
            ground.groundAttrs[i * 3 + 1] = lerp(ground.groundAttrs[i * 3 + 1], 2, smooth(0.1, 0.8, deep));
            ground.groundAttrs[i * 3 + 2] *= 1 - smooth(0, 0.4, deep);
        }
        /* Little grass on mud and in the morass, sedge in the bog, all of it brownish. */
        const SOFT_TONES = [[0.14, 0.10, 0.06, 0.9], [0.11, 0.105, 0.05, 0.85], [0.21, 0.18, 0.075, 0.55], [0.30, 0.28, 0.25, 0.95]];
        for (let i = 0; i < terrainHeights.length; i++) {
            for (let s = 0; s < 4; s++) {
                const share = s === 3 ? 1 - shore.softGround.data[i * 4 + 3] / 255 : shore.softGround.data[i * 4 + s] / 255;
                if (!share) {
                    continue;
                }
                ground.groundAttrs[i * 3] *= 1 - share * SOFT_TONES[s][3];
                for (let k3 = 0; k3 < 3; k3++) {
                    ground.groundColors[i * 3 + k3] = lerp(ground.groundColors[i * 3 + k3], SOFT_TONES[s][k3], share * 0.8);
                }
            }
        }
        ground.groundSoft.array.set(shore.softGround.data);
        ground.groundSoft.needsUpdate = true;
        ground.groundGeo.attributes.aGround.needsUpdate = true;
        ground.trenchView = InselAdventure.Trenches.view(THREE, {
            trenches: riverside.trenches, material: ground.groundMaterial, water: waters.waterLook.ditch, scene: scene, cut: ground.cutGround,
            ground: { normals: ground.groundGeo.attributes.normal.array, colors: ground.groundColors, cover: ground.groundAttrs, soft: ground.groundSoft.array, relief: ground.groundRelief }
        });
        /* Fields of tall grass are seen from far beyond the drawn blades. */
        const cover = {};
        for (let i = 0; i < terrainHeights.length; i++) {
            if (terrainHeights[i] < 2.4) {
                continue;
            }
            const gx = position.array[i * 3], gz = position.array[i * 3 + 2], high = meadow.tallGrassAt(gx, gz, cover);
            if (high < 0.02) {
                continue;
            }
            const dry = meadow.tallGrassDryness(gx, gz), k = high * 0.6;
            ground.groundColors[i * 3] = lerp(ground.groundColors[i * 3], lerp(0.16, 0.36, dry), k);
            ground.groundColors[i * 3 + 1] = lerp(ground.groundColors[i * 3 + 1], lerp(0.23, 0.29, dry), k);
            ground.groundColors[i * 3 + 2] = lerp(ground.groundColors[i * 3 + 2], lerp(0.07, 0.12, dry), k);
        }
        ground.groundGeo.attributes.color.needsUpdate = true;
    }

    InselAdventure.GroundFinish = { finish: finish };
})(typeof window !== "undefined" ? window : globalThis);
