/**
 * Insel Adventure - the surfaces of sea, lakes and rivers.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            clamp, smooth, D, LAKES, RIVERS, TERRAIN_SIZE, TERRAIN_SEG, terrainHeights, pathDirection, groundH, scene
        } = game;

        /* ================= Water ================= */
        /** Soft white dot for smoke and glow; alpha is its opacity at a fraction of the radius. */
        function glowTexture(at, alpha) {
            const cv = document.createElement("canvas"); cv.width = cv.height = 64;
            const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")), grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
            grad.addColorStop(0, "rgba(255,255,255,1)");
            grad.addColorStop(at, "rgba(255,255,255," + alpha + ")");
            grad.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
            return new THREE.CanvasTexture(cv);
        }
        const waterLook = InselAdventure.WaterMaterial.create(THREE, { heights: terrainHeights, segments: TERRAIN_SEG, size: TERRAIN_SIZE });
        const water = new THREE.Mesh(new THREE.CircleGeometry(Math.max(7200, D(7200)), 64), waterLook.sea);
        water.rotation.x = -Math.PI / 2; water.position.y = 0;
        water.renderOrder = 2;
        scene.add(water);
        /** Level strips over all that belongs to a lake. @param {any} lake */
        function lakeSurface(lake) {
            const strips = lake.strips(), geometry = new THREE.BufferGeometry(), normals = new Float32Array(strips.length * 12);
            for (let i = 1; i < normals.length; i += 3) {
                normals[i] = 1;
            }
            geometry.setAttribute("position", new THREE.Float32BufferAttribute(strips.flatMap((/** @type {number[]} */ [x0, x1, z0, z1]) => [x0, 0, z0, x0, 0, z1, x1, 0, z1, x1, 0, z0]), 3));
            geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
            geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(strips.length * 8), 2));
            geometry.setIndex(strips.flatMap((/** @type {number[]} */ _strip, /** @type {number} */ i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)));
            return geometry;
        }
        LAKES.forEach(function (lk) {
            const lake = new THREE.Mesh(lakeSurface(lk), waterLook.lake);
            lake.position.y = lk.level;
            lake.renderOrder = 2;
            scene.add(lake);
        });

        /* Planned width of the rivers. Reeds, trees and rocks along the banks are
           placed by it; the water itself comes from river-surface.js. */
        (function measureRivers() {
            RIVERS.forEach(function (rv) {
                if (rv.dry) {
                    return;
                }
                const path = rv.path;
                /* Measure bank width from the terrain and smooth it. */
                let halves = path.map(function (p, i) {
                    const dir = pathDirection(path, i), tx = dir.x, tz = dir.z;
                    let sum = 0;
                    for (let side = -1; side <= 1; side += 2) {
                        let found = 26;
                        for (let d = 2; d <= 30; d += 2) {
                            if (groundH(p.x - tz * side * d, p.z + tx * side * d) > p.bed + 1.05) {
                                found = d; break;
                            }
                        }
                        sum += found;
                    }
                    /* A river is a channel, not a sheet: cap the measured width so
                       steep reaches and lake shores do not become a white ramp
                       tens of metres wide lying over dry banks. */
                    let half = clamp(sum / 2, 3.2, 11);
                    if (p.bed < 0.4) {
                        half = Math.max(half, Math.min(13, 8 + p.prog * 6));
                    }
                    return half;
                });
                for (let sm = 0; sm < 2; sm++) {
                    halves = halves.map(function (h, i) {
                        const a = halves[Math.max(0, i - 1)], b = halves[Math.min(halves.length - 1, i + 1)];
                        return (a + h * 2 + b) / 4;
                    });
                }
                /* Lake transitions: an inflow narrows and its surface settles
                   onto the lake level (plunge pool), an outflow leaves at lake
                   level - no rectangular sheet overlapping the lake disc. */
                function lakeAt(pt) {
                    for (let li = 0; li < LAKES.length; li++) {
                        if (InselAdventure.MathUtils.inLake(LAKES[li], pt.x, pt.z)) {
                            return LAKES[li];
                        }
                    }
                    return null;
                }
                const endLake = lakeAt(path[path.length - 1]);
                const startLake = lakeAt(path[0]);
                path.forEach(function (p, i) {
                    p.half = halves[i] * (endLake ? 1 - smooth(0.86, 1, p.prog) * 0.42 : 1) * (startLake ? 1 - smooth(0.14, 0, p.prog) * 0.30 : 1);
                });
            });
        })();

        return {
            glowTexture, waterLook
        };
    }

    InselAdventure.IslandWater = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.IslandWater;
    }
})(typeof window !== "undefined" ? window : globalThis);
