/**
 * Terrain domain model.
 *
 * TerrainModel is pure world logic: it knows heights, rivers, lakes,
 * landmarks, trails and forest density, but nothing about Three.js meshes or
 * the DOM. The presentation layer renders exactly the height grid exposed
 * here, and gameplay queries the same grid through groundHeightAt(), so the
 * player, trees, resources and buildings cannot float above or sink into the
 * visible terrain.
 *
 * Authored features below are written once for the normal island size and
 * scaled by GameConfig. That is what makes the starting island size a real
 * parameter instead of a collection of hard-coded coordinates.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    const MathUtils = InselAdventure.MathUtils;
    const clamp = MathUtils.clamp;
    const lerp = MathUtils.lerp;
    const smooth = MathUtils.smooth;

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.world)) {
        require("./data/world.js");
    }
    if (typeof require === "function" && !InselAdventure.GameData.planting) {
        require("./data/planting.js");
    }
    /* The plan of the island. Coordinates and radii are multiplied by config.scale,
       heights by config.heightScale and the relief multipliers. */
    const WORLD = InselAdventure.GameData.world;

    /* Rivers and trails find their nearest segments through grids of this cell. */
    const GRID_CELL = 180;
    function gridKey(x, z) {
        return Math.floor(x / GRID_CELL) + "," + Math.floor(z / GRID_CELL);
    }
    /** Enter a segment into every cell it comes closer to than pad. */
    function addToGrid(grid, index, ax, az, bx, bz, pad) {
        const x1 = Math.floor((Math.max(ax, bx) + pad) / GRID_CELL), z1 = Math.floor((Math.max(az, bz) + pad) / GRID_CELL);
        for (let gx = Math.floor((Math.min(ax, bx) - pad) / GRID_CELL); gx <= x1; gx++) {
            for (let gz = Math.floor((Math.min(az, bz) - pad) / GRID_CELL); gz <= z1; gz++) {
                const key = gx + "," + gz;
                (grid[key] = grid[key] || []).push(index);
            }
        }
    }

    /** Deterministic value-noise field used by terrain and biome rules. */
    class NoiseField {
        hash(ix, iz) {
            let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
            n = Math.imul(n ^ (n >>> 13), 1274126177);
            return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
        }

        value(x, z) {
            const ix = Math.floor(x), iz = Math.floor(z);
            const fx = x - ix, fz = z - iz;
            const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
            const a = this.hash(ix, iz), b = this.hash(ix + 1, iz);
            const c = this.hash(ix, iz + 1), d = this.hash(ix + 1, iz + 1);
            return lerp(lerp(a, b, ux), lerp(c, d, ux), uz) * 2 - 1;
        }

        fbm(x, z) {
            return this.value(x, z) * 0.72 +
        this.value(x * 2.13 + 13.7, z * 2.13 + 7.1) * 0.28;
        }

        moisture(x, z) {
            return this.value(x * 0.00085 + 101.2, z * 0.00085 + 57.4) * 0.82 +
        this.value(x * 0.0023 + 33.0, z * 0.0023 + 71.0) * 0.34;
        }
    }

    /** Outline of the island: [radians, radius factor]. */
    const OUTLINE = WORLD.outline.map(function (p) {
        return [p[0] / 180 * Math.PI, p[1]];
    });

    /** Radius factor of the outline in a direction (smooth, periodic). */
    function outlineAt(theta) {
        const n = OUTLINE.length, full = 2 * Math.PI;
        let i = 0;
        theta = Math.atan2(Math.sin(theta), Math.cos(theta));
        while (i < n && OUTLINE[i][0] <= theta) {
            i++;
        }
        function at(k) {
            const turn = Math.floor(k / n), p = OUTLINE[k - turn * n];
            return [p[0] + turn * full, p[1]];
        }
        const a = at(i - 2), b = at(i - 1), c = at(i), d = at(i + 1);
        const w = c[0] - b[0], t = (theta - b[0]) / w;
        const mb = (c[1] - a[1]) / (c[0] - a[0]) * w, mc = (d[1] - b[1]) / (d[0] - b[0]) * w;
        const t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * mb + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * mc;
    }

    /**
     * Authored plans are drawn for a round island. This moves a point along
     * with the outline, more the closer it lies to the coast, so mouths stay
     * at the shore and mountains keep their place between the bays.
     */
    function placeOnIsland(x, z, config) {
        const r = Math.hypot(x, z) / config.baseCoastRadius;
        const f = config.scale * lerp(1, outlineAt(Math.atan2(z, x)), smooth(0.12, 0.95, r));
        return [x * f, z * f];
    }

    /**
     * Smoothed river paths plus a spatial grid. info() returns a reusable
     * result object for performance; callers must consume it before the next
     * query, which all current callers do.
     */
    class RiverSystem {
        constructor(config, lakes, trails) {
            this.config = config;
            this.lakes = lakes;
            this.trails = trails || [];
            this.segments = [];
            this.grid = {};
            this.result = { dist: 1e9, bed: 0, valley: 60, prog: 0, ford: 0, dry: false, width: 1, grad: 0, river: null };
            this.rivers = WORLD.rivers.map((authored) => {
                return this.scaleRiver(authored);
            });
            /* A tributary mouth is an anchor on its main river, like a ford:
               the main river's meanders dip to zero there so the join stays
               a join instead of the main channel wandering away from it. */
            this.rivers.forEach((river) => {
                if (!river.joins) {
                    return;
                }
                let /** @type {any} */ main = null;
                this.rivers.forEach(function (other) {
                    if (other.name === river.joins) {
                        main = other;
                    }
                });
                if (main) {
                    const mouth = river.pts[river.pts.length - 1];
                    main.anchors.push([mouth[0], mouth[1]]);
                    /* A join at a ford is a ford on the tributary too, so its
                       mouth banks are as gentle as the main river's there. */
                    const atFord = main.fords.some(function (ford) {
                        return Math.hypot(ford[0] - mouth[0], ford[1] - mouth[1]) < 40;
                    });
                    if (atFord) {
                        river.fords.push([mouth[0], mouth[1]]);
                    }
                }
            });
            this.rivers.forEach(this.buildPath, this);
        }

        scaleBedHeight(bed) {
            if (bed <= 0) {
                return bed;
            }
            return bed * this.config.heightScale *
        (1 + Math.min(0.45, bed / 220));
        }

        scaleRiver(authored) {
            const config = this.config, scale = config.scale;
            function place(p) {
                return placeOnIsland(p[0], p[1], config);
            }
            const fords = (authored.fords || []).map(function (p) {
                return place(p);
            });
            return {
                name: authored.name,
                dry: !!authored.dry,
                joins: authored.joins || null,
                width: authored.width || 1,
                meander: authored.meander || 40,
                valley: Math.max(38, authored.valley * scale),
                pts: authored.pts.map((p) => {
                    return place(p).concat(this.scaleBedHeight(p[2]));
                }),
                fords: fords,
                /* Points the meander envelope must pass through: fords first,
                   tributary mouths are added by the constructor. */
                anchors: fords.slice(),
                path: []
            };
        }

        /**
         * Sample the authored valley line, then bend it into a river.
         *
         * The meander offset is a sum of three sine bends of decreasing
         * wavelength (a wide swing, a tighter bend inside it, and a small
         * wiggle), phased per river from its name so no two rivers share a
         * rhythm and every island size gets the same course shape. The
         * amplitude is confined by the local bed gradient: steep reaches
         * stay in their gorge, gentle lowland reaches swing wide, which is
         * also where real rivers meander most. The envelope tapers to zero
         * at the source and at the mouth (a spring and a lake/sea mouth
         * stay put) and dips to zero at anchors - fords with their bridges
         * and trails, and tributary joins - so those fixed points keep
         * meeting the water. Everything downstream (carved channel, water
         * ribbon, banks, reeds, map) reads this one path, so the whole
         * river moves together.
         */
        buildPath(river) {
            let i, k, s;
            const raw = [];
            for (i = 0; i < river.pts.length - 1; i++) {
                const p1 = river.pts[i], p2 = river.pts[i + 1];
                const p0 = river.pts[Math.max(0, i - 1)];
                const p3 = river.pts[Math.min(river.pts.length - 1, i + 2)];
                const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
                const n = Math.max(4, Math.round(segLen / 11));
                for (k = (i === 0 ? 0 : 1); k <= n; k++) {
                    const t = k / n, t2 = t * t, t3 = t2 * t;
                    const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
            (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
            (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
                    const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
            (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
            (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
                    raw.push({ x: x, z: z, bed: lerp(p1[2], p2[2], t) });
                }
            }
            /* Arc length along the valley line drives the meanders. */
            const arc = [0];
            for (i = 1; i < raw.length; i++) {
                arc.push(arc[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
            }
            const total = arc[arc.length - 1] || 1;
            const scale = this.config.scale;
            const anchorArc = river.anchors.map(function (anchor) {
                let best = 0, bestD = 1e18;
                raw.forEach(function (p, idx) {
                    const d = (p.x - anchor[0]) * (p.x - anchor[0]) +
            (p.z - anchor[1]) * (p.z - anchor[1]);
                    if (d < bestD) {
                        bestD = d; best = idx;
                    }
                });
                return arc[best];
            });
            /* Per-river bend rhythm from the name: same shape on every size. */
            let hash = 0;
            for (i = 0; i < river.name.length; i++) {
                hash = (Math.imul(hash, 31) + river.name.charCodeAt(i)) | 0;
            }
            function phase(salt) {
                const h = Math.imul(hash ^ salt, 2654435761) >>> 0;
                return (h % 6283) / 1000;
            }
            const wave = (385 + (Math.abs(hash) % 170)) * Math.pow(scale, 0.65);
            const amp = river.meander * Math.pow(scale, 0.8);
            const bends = [
                { a: amp, k: 2 * Math.PI / wave, p: phase(101) },
                { a: amp * 0.24, k: 2 * Math.PI / (wave * 0.45), p: phase(202) },
                { a: amp * 0.07, k: 2 * Math.PI / (wave * 0.22), p: phase(303) }
            ];
            const srcTaper = Math.min(120 * Math.pow(scale, 0.7), total * 0.18);
            const mouthTaper = Math.min(170 * Math.pow(scale, 0.7), total * 0.22);
            const anchorWidth = 88 * Math.pow(scale, 0.7);
            /* Gradient confinement, smoothed so the envelope has no kinks. */
            let confine = raw.map(function (_p, idx) {
                let lo = idx, hi = idx;
                while (lo > 0 && arc[idx] - arc[lo] < 45) {
                    lo--;
                }
                while (hi < raw.length - 1 && arc[hi] - arc[idx] < 45) {
                    hi++;
                }
                const grad = (raw[lo].bed - raw[hi].bed) /
          Math.max(arc[hi] - arc[lo], 1);
                return clamp(1.12 - grad * 4.2, 0.42, 1.12);
            });
            for (let pass = 0; pass < 2; pass++) {
                confine = confine.map(function (_v, idx) {
                    let sum = 0, count = 0;
                    for (let o = -4; o <= 4; o++) {
                        if (confine[idx + o] != null) {
                            sum += confine[idx + o]; count++;
                        }
                    }
                    return sum / count;
                });
            }
            const lakes = this.lakes;
            /* Meanders fade near trails: a river may only cross a trail
               where the authored plan crosses it (a ford or a join), never
               by swinging across it somewhere steep and bridgeless. Where a
               trail follows a bank, the bends simply stay on their side. */
            const trailSegments = [];
            this.trails.forEach(function (trail) {
                for (let ti = 0; ti < trail.length - 1; ti++) {
                    trailSegments.push([trail[ti], trail[ti + 1]]);
                }
            });
            function trailDistance(x, z) {
                let best = 1e18;
                trailSegments.forEach(function (seg) {
                    const abx = seg[1][0] - seg[0][0], abz = seg[1][1] - seg[0][1];
                    const len2 = abx * abx + abz * abz || 1;
                    const tt = clamp(((x - seg[0][0]) * abx + (z - seg[0][1]) * abz) / len2, 0, 1);
                    const dx = x - (seg[0][0] + abx * tt), dz = z - (seg[0][1] + abz * tt);
                    best = Math.min(best, dx * dx + dz * dz);
                });
                return Math.sqrt(best);
            }
            const endInLake = lakes.some(function (lake) {
                const end = raw[raw.length - 1];
                return Math.hypot(end.x - lake.x, end.z - lake.z) < lake.r;
            });
            river.path = raw.map(function (p, idx) {
                const a = raw[Math.max(0, idx - 1)], b = raw[Math.min(raw.length - 1, idx + 1)];
                let tx = b.x - a.x, tz = b.z - a.z;
                const tl = Math.hypot(tx, tz) || 1;
                tx /= tl; tz /= tl;
                let env = smooth(0, srcTaper, arc[idx]) *
          smooth(total, total - mouthTaper, arc[idx]) * confine[idx];
                anchorArc.forEach(function (at) {
                    const d = (arc[idx] - at) / anchorWidth;
                    env *= 1 - 0.94 * Math.exp(-d * d);
                });
                env *= 0.22 + 0.78 * smooth(14, 58, trailDistance(p.x, p.z));
                let offset = 0;
                bends.forEach(function (bend) {
                    offset += bend.a * Math.sin(bend.k * arc[idx] + bend.p);
                });
                offset *= env;
                let x = p.x - tz * offset, z = p.z + tx * offset;
                /* A bend must not push the channel into a lake the river does
                   not flow into or out of: the carved bed would stand as a
                   dam across the shore. Pull the offset back first, and if
                   even the authored line grazes the lake, push the point
                   radially out to the shore. */
                lakes.forEach(function (lake) {
                    const start = raw[0], end = raw[raw.length - 1];
                    const touches =
            (Math.hypot(start.x - lake.x, start.z - lake.z) < lake.r &&
              start.bed < lake.level + 2) ||
            (Math.hypot(end.x - lake.x, end.z - lake.z) < lake.r &&
              end.bed < lake.level + 2);
                    if (touches) {
                        return;
                    }
                    for (let guard = 0; guard < 5 &&
               Math.hypot(x - lake.x, z - lake.z) < lake.r * 1.02; guard++) {
                        offset *= 0.5;
                        x = p.x - tz * offset; z = p.z + tx * offset;
                    }
                    const dx = x - lake.x, dz = z - lake.z;
                    const dist = Math.hypot(dx, dz);
                    if (dist < lake.r * 1.02 && dist > 0) {
                        x = lake.x + dx / dist * lake.r * 1.02;
                        z = lake.z + dz / dist * lake.r * 1.02;
                    }
                });
                return { x: x, z: z, bed: p.bed, prog: arc[idx] / total, half: 6 };
            });
            /* A stream drops into its lake instead of crossing it on a dam.
               Only inflows are clamped: an outflow starts below lake level
               already, and a gorge that merely passes a lake must not have
               its bed dragged down and back up again. */
            if (endInLake) {
                river.path.forEach(function (p) {
                    lakes.forEach(function (lake) {
                        const out = Math.hypot(p.x - lake.x, p.z - lake.z) - lake.r * 0.97;
                        if (out < 0) {
                            p.bed = Math.min(p.bed, Math.max(lake.floor, lake.level - 1.2 + out * 0.12));
                        } else if (out < lake.r * 0.35) {
                            p.bed = Math.min(p.bed, lake.level - 1.2 + out * 0.42);
                        }
                    });
                });
            }
            /* Water only flows downhill: the bed never rises downstream,
               whatever the authored points and the lake clamp produced. */
            for (i = 1; i < river.path.length; i++) {
                river.path[i].bed = Math.min(river.path[i].bed, river.path[i - 1].bed);
            }
            for (s = 0; s < river.path.length - 1; s++) {
                const segment = { river: river, a: river.path[s], b: river.path[s + 1] };
                const segmentIndex = this.segments.length;
                this.segments.push(segment);
                const pad = river.valley + 60;
                addToGrid(this.grid, segmentIndex, segment.a.x, segment.a.z, segment.b.x, segment.b.z, pad);
            }
        }

        info(x, z) {
            const cell = this.grid[gridKey(x, z)];
            if (!cell) {
                return null;
            }
            let best = null, bestT = 0, bestDistance2 = 1e18, length2 = 1;
            for (let i = 0; i < cell.length; i++) {
                const segment = this.segments[cell[i]];
                const abx = segment.b.x - segment.a.x;
                const abz = segment.b.z - segment.a.z;
                length2 = abx * abx + abz * abz || 1;
                const t = clamp(((x - segment.a.x) * abx + (z - segment.a.z) * abz) / length2, 0, 1);
                const dx = x - (segment.a.x + abx * t);
                const dz = z - (segment.a.z + abz * t);
                const distance2 = dx * dx + dz * dz;
                if (distance2 < bestDistance2) {
                    bestDistance2 = distance2;
                    best = segment;
                    bestT = t;
                }
            }
            if (!best) {
                return null;
            }
            const dist = Math.sqrt(bestDistance2);
            if (dist > best.river.valley + 55) {
                return null;
            }
            const result = this.result;
            result.dist = dist;
            result.bed = lerp(best.a.bed, best.b.bed, bestT);
            result.valley = best.river.valley;
            result.prog = lerp(best.a.prog, best.b.prog, bestT);
            result.dry = !!best.river.dry;
            result.width = best.river.width || 1;
            /* length2 is that of the last segment looked at, not of the best one. The river beds are
               built with it, so correcting it moves the ground under old saves. */
            result.grad = Math.abs(best.a.bed - best.b.bed) / Math.sqrt(length2);
            result.river = best.river;
            result.ford = 0;
            const fords = best.river.fords || [];
            /* The ford apron scales with the island: a fixed 95 m radius
               would swallow whole valleys (and the trails along them) on
               the small island. */
            const fordRadius = 95 * Math.pow(this.config.scale, 0.7);
            for (let f = 0; f < fords.length; f++) {
                const fordDistance = Math.hypot(x - fords[f][0], z - fords[f][1]);
                if (fordDistance < fordRadius) {
                    result.ford = Math.max(result.ford,
                        smooth(fordRadius, fordRadius * 0.3, fordDistance));
                }
            }
            return result;
        }
    }

    /** Complete island height/biome model for one GameConfig. */
    class TerrainModel {
        constructor(config) {
            /** @type {Float32Array} */ this.coastTable;
            /** @type {{ heights: Float32Array, n: number, step: number, half: number }} */ this.relief;
            /** @type {Float32Array} */ this.heights;
            /** @type {Record<string, any>} */ this.trailGrid;
            /** @type {any[]} */ this.trailSegments;
            /** @type {number} */ this.terrainStep;
            this.config = config;
            this.noise = new NoiseField();
            /* What lies on top of it, once it is there (river-scenery.js). */
            this.riverSurface = null;
            this.trenches = null;
            const scale = config.scale;
            const heightScale = config.heightScale;

            function place(x, z) {
                return placeOnIsland(x, z, config);
            }
            this.peaks = WORLD.peaks.map(function (p) {
                const at = place(p.x, p.z);
                return {
                    x: at[0], z: at[1],
                    h: p.h * heightScale * config.peakHeightMultiplier,
                    s: p.s * scale
                };
            });
            this.lakes = WORLD.lakes.map(function (lake) {
                const at = place(lake.x, lake.z);
                return {
                    x: at[0], z: at[1], r: lake.r * scale,
                    floor: lake.floor * heightScale,
                    level: lake.level * heightScale
                };
            });
            const cone = place(WORLD.volcano.x, WORLD.volcano.z);
            this.volcano = {
                x: cone[0],
                z: cone[1],
                r: WORLD.volcano.r * scale,
                h: WORLD.volcano.h * heightScale * 1.38,
                crater: WORLD.volcano.crater * scale
            };
            this.ridges = WORLD.ridges.map(function (ridge) {
                const from = place(ridge.x1, ridge.z1), to = place(ridge.x2, ridge.z2);
                return {
                    x1: from[0], z1: from[1],
                    x2: to[0], z2: to[1],
                    h: ridge.h * heightScale * config.ridgeHeightMultiplier,
                    w: ridge.w * scale
                };
            });
            this.plateaus = WORLD.plateaus.map(function (plateau) {
                const at = place(plateau.x, plateau.z);
                return {
                    x: at[0], z: at[1],
                    r: plateau.r * scale,
                    h: plateau.h * heightScale * config.plateauHeightMultiplier
                };
            });
            this.trails = WORLD.trails.map(function (trail) {
                return trail.map(function (p) {
                    return place(p[0], p[1]);
                });
            });
            this.riverSystem = new RiverSystem(config, this.lakes, this.trails);
            this.rivers = this.riverSystem.rivers;
            this.buildCoastline();

            const near = Math.max(0.75, scale), light = WORLD.lighthouse, wreck = WORLD.wreck;
            this.spawn = { x: 0, z: this.coastRadius(WORLD.start.direction) - WORLD.start.inland * near };
            const lightRadius = this.coastRadius(light.direction) - light.inland * near;
            this.lighthouse = { x: Math.cos(light.direction) * lightRadius, z: Math.sin(light.direction) * lightRadius };
            this.northWestWreck = {
                x: Math.cos(wreck.direction) * this.coastRadius(wreck.direction) * wreck.share,
                z: Math.sin(wreck.direction) * this.coastRadius(wreck.direction) * wreck.share
            };
            this.landmarks = this.buildLandmarks();
            this.terrainSize = config.terrainSize;
            this.terrainSegments = config.terrainSegments;
            this.terrainStep = this.terrainSize / this.terrainSegments;
            /** Does the ground come finished from the map of the island, or is it calculated from the plan? */
            this.painted = this.readMap();
            if (!this.painted) {
                this.buildRelief();
                this.levelLandmarks();
            }
            if (InselAdventure.TerrainPlaces) {
                this.places = new InselAdventure.TerrainPlaces(this);
            }
            this.buildTrailProfiles();
            if (!this.painted) {
                this.buildHeightGrid();
            }
        }

        /** Takes the ground from assets/islands/home/ground.png (height-map.js), if this is that island. */
        readMap() {
            const { ground, world } = InselAdventure.GameData;
            if (!ground || this.config.islandSize !== InselAdventure.GameConfig.ISLAND || ground.points !== this.terrainSegments + 1) {
                return false;
            }
            this.heights = InselAdventure.HeightMap.heights(ground, world.ground);
            return true;
        }

        /** World position of a point of the authored plan (normal scale). */
        place(x, z) {
            return placeOnIsland(x, z, this.config);
        }

        buildLandmarks() {
            const self = this, wide = Math.sqrt(this.config.scale);
            return WORLD.sights.map(function (sight) {
                const at = sight.at ? self.place(sight.at[0], sight.at[1]) : null;
                let of = sight.of && self[sight.of[0]];
                if (of && sight.of.length > 1) {
                    of = of[sight.of[1]];
                }
                return { id: sight.id, built: sight.built, name: phrase("sights.names." + sight.id), x: at ? at[0] : of.x, z: at ? at[1] : of.z, r: Math.max(85, sight.r * wide), found: false };
            });
        }

        /**
         * Coast radius by direction: the outline with ever smaller bays and
         * headlands. River mouths, the starting beach, the lighthouse and the
         * second wreck keep a calm shore.
         */
        buildCoastline() {
            const steps = 4096, noise = this.noise, table = new Float32Array(steps + 1);
            const calm = WORLD.calm.slice();
            this.rivers.forEach((river) => {
                const mouth = river.pts[river.pts.length - 1];
                if (!river.dry && Math.hypot(mouth[0], mouth[1]) > 0.9 * this.config.coastRadius * outlineAt(Math.atan2(mouth[1], mouth[0]))) {
                    calm.push(Math.atan2(mouth[1], mouth[0]));
                }
            });
            for (let i = 0; i <= steps; i++) {
                const theta = (i / steps) * 2 * Math.PI - Math.PI, c = Math.cos(theta), s = Math.sin(theta);
                let free = 1;
                calm.forEach(function (angle) {
                    free *= smooth(0.05, 0.20, Math.abs(Math.atan2(Math.sin(theta - angle), Math.cos(theta - angle))));
                });
                table[i] = this.config.coastRadius * outlineAt(theta) * (1
          + 0.028 * Math.sin(3 * theta + 1.3)
          + 0.018 * Math.sin(5 * theta - 0.7)
          + 0.009 * Math.sin(8 * theta + 2.1)
          + free * (0.085 * noise.value(c * 3.1 + 21.4, s * 3.1 + 5.2)
            + 0.066 * noise.value(c * 7.3 + 3.7, s * 7.3 + 31.8)
            + 0.030 * noise.value(c * 17 + 47.1, s * 17 + 11.9)
            + 0.011 * noise.value(c * 41 + 7.7, s * 41 + 63.3)));
            }
            this.coastTable = table;
        }

        coastRadius(theta) {
            const steps = this.coastTable.length - 1;
            let t = (theta / (2 * Math.PI) + 0.5) % 1;
            if (t < 0) {
                t += 1;
            }
            const i = Math.min(steps - 1, Math.floor(t * steps));
            return lerp(this.coastTable[i], this.coastTable[i + 1], t * steps - i);
        }

        coastDistance(x, z) {
            return Math.hypot(x, z) / this.coastRadius(Math.atan2(z, x));
        }

        /**
         * Metres inland from the nearest sea shoreline (negative out at
         * sea). The coastline is the radial coastRadius() curve with its
         * peninsulas, bays and headlands, so the radial distance alone
         * would miss the beach beside a narrow peninsula and overstate
         * the distance where the shore runs diagonally; near the coast
         * this searches the shoreline curve for its closest point.
         * Unlike coastDistance() it does not grow with the island, so a
         * beach band defined with it is the same width on every island
         * size. Lake and river shores do not count: only the sea coast
         * is beach. Far inland the radial value is returned as is; it is
         * an upper bound and already far beyond any beach band.
         */
        shoreDistance(x, z) {
            const theta = Math.atan2(z, x), r = Math.hypot(x, z);
            const radial = this.coastRadius(theta) - r;
            if (radial > 260 || radial < -260) {
                return radial;
            }
            const self = this;
            let best = Infinity, bestAngle = theta;
            function probe(angle) {
                const cr = self.coastRadius(angle);
                const d = Math.hypot(x - Math.cos(angle) * cr, z - Math.sin(angle) * cr);
                if (d < best) {
                    best = d; bestAngle = angle;
                }
            }
            let step = Math.min(0.5, 320 / Math.max(r, 200)) / 24;
            for (let i = -24; i <= 24; i++) {
                probe(theta + i * step);
            }
            for (let round = 0; round < 3; round++) {
                step /= 5;
                for (let k = -5; k <= 5; k++) {
                    probe(bestAngle + k * step);
                }
            }
            return radial >= 0 ? best : -best;
        }

        moistureAt(x, z) {
            const scale = this.config.scale;
            return this.noise.moisture(x / scale, z / scale);
        }

        riverInfo(x, z) {
            return this.riverSystem.info(x, z);
        }

        inLake(x, z, pad) {
            for (let i = 0; i < this.lakes.length; i++) {
                const lake = this.lakes[i];
                if (Math.hypot(x - lake.x, z - lake.z) < lake.r * 0.72 + (pad || 0)) {
                    return true;
                }
            }
            return false;
        }

        /**
         * The land as it was "lifted up", before water shaped it: coast profile,
         * rolling lowland, peaks, ridge lines, plateaus and the volcano cone.
         * Coordinates are bent by noise, so no feature keeps the outline of the
         * circle or line it is authored as.
         */
        upliftAt(x, z) {
            const config = this.config;
            const scale = config.scale;
            const heightScale = config.heightScale;
            const noise = this.noise;
            const nx = x / scale, nz = z / scale;
            const d = this.coastDistance(x, z);
            const profile = [
                [0, 44], [0.25, 39], [0.45, 31], [0.65, 22], [0.8, 13.5],
                [0.9, 6.8], [0.95, 3.8], [0.975, 1.9], [0.99, 0.5], [1, -0.35],
                [1.02, -2.6], [1.08, -6], [1.2, -10], [1.45, -15]
            ];
            let h = profile[profile.length - 1][1];
            for (let i = 0; i < profile.length - 1; i++) {
                if (d <= profile[i + 1][0]) {
                    let t = (d - profile[i][0]) / (profile[i + 1][0] - profile[i][0]);
                    t = t * t * (3 - 2 * t);
                    h = lerp(profile[i][1], profile[i + 1][1], t);
                    break;
                }
            }
            if (h > 0) {
                h *= heightScale;
            }
            if (d > 1.04) {
                return h;
            }

            const inland = smooth(0.985, 0.86, d);
            const peakFade = smooth(0.99, 0.90, d);
            const spawnFade = 0.22 + 0.78 * smooth(35, 230,
                Math.hypot(x - this.spawn.x, z - this.spawn.z));

            h += noise.fbm(nx * 0.00145 + 3.1, nz * 0.00145 + 8.7) * 22 * heightScale * inland * spawnFade;
            h += noise.value(nx * 0.0042 + 41.0, nz * 0.0042 + 19.0) * 11 * heightScale * inland * spawnFade;
            h += noise.value(nx * 0.0095 + 21.0, nz * 0.0095 + 4.0) * 4.5 * heightScale * inland * spawnFade;
            if (peakFade <= 0) {
                return h;
            }

            /* Bend the coordinates; the authored summit keeps its place. */
            const bend = scale * smooth(40, 300, Math.hypot(x - this.peaks[0].x, z - this.peaks[0].z));
            const bx = x + bend * (130 * noise.value(nx * 0.0021 + 5.5, nz * 0.0021 + 81.0) + 42 * noise.value(nx * 0.0071 + 15.5, nz * 0.0071 + 27.0));
            const bz = z + bend * (130 * noise.value(nx * 0.0021 + 95.5, nz * 0.0021 + 12.0) + 42 * noise.value(nx * 0.0071 + 65.5, nz * 0.0071 + 47.0));

            let peakAdd = 0;
            for (let p = 0; p < this.peaks.length; p++) {
                const peak = this.peaks[p];
                const dx = bx - peak.x, dz = bz - peak.z;
                const limit = peak.s * 1.82;
                const distance2 = dx * dx + dz * dz;
                if (distance2 < limit * limit) {
                    peakAdd = Math.max(peakAdd, peak.h * Math.pow(1 - distance2 / (limit * limit), 1.5));
                }
            }
            h += peakAdd * peakFade;

            for (let g = 0; g < this.ridges.length; g++) {
                const ridge = this.ridges[g];
                const abx = ridge.x2 - ridge.x1, abz = ridge.z2 - ridge.z1;
                const length2 = abx * abx + abz * abz;
                const rt = clamp(((bx - ridge.x1) * abx + (bz - ridge.z1) * abz) / length2, 0, 1);
                const ridgeDistance = Math.hypot(bx - (ridge.x1 + abx * rt), bz - (ridge.z1 + abz * rt));
                const ridgeWidth = ridge.w * 1.12;
                if (ridgeDistance < ridgeWidth) {
                    const taper = Math.pow(Math.sin(Math.PI * rt), 0.6);
                    /* A sharp crest line with saddles and tops. */
                    const across = Math.pow(1 - ridgeDistance / ridgeWidth, 1.6);
                    const crest = 1.05 + 0.40 * noise.value(rt * 5 + g * 9.7, g * 3.3 + 0.5);
                    h += ridge.h * taper * across * crest * peakFade;
                }
            }

            /* Mountain mass between the authored features. */
            const hill = smooth(18 * heightScale, 85 * heightScale, h);
            const ridged = 1 - Math.abs(noise.value(bx / scale * 0.0033 + 51.3, bz / scale * 0.0033 + 23.7));
            h += (ridged * ridged - 0.40) * 34 * heightScale * hill * inland * spawnFade;

            for (let pl = 0; pl < this.plateaus.length; pl++) {
                const plateau = this.plateaus[pl];
                const plateauDistance = Math.hypot(bx - plateau.x, bz - plateau.z) / plateau.r;
                if (plateauDistance < 1.25) {
                    /* A cliff on one side, a long slope on the other. */
                    const steep = smooth(-0.35, 0.35, noise.value(nx * 0.0026 + 33.0, nz * 0.0026 + 9.0));
                    const plateauFactor = smooth(lerp(1.22, 1.03, steep), lerp(0.42, 0.90, steep), plateauDistance) * peakFade;
                    const target = plateau.h * (0.86 + 0.16 * noise.value(nx * 0.0021 + 1.4, nz * 0.0021 + 77.0)) +
            noise.fbm(nx * 0.0052 + 13.1, nz * 0.0052 + 6.3) * 13 * heightScale;
                    h = lerp(h, target, plateauFactor * 0.88);
                }
            }

            /* Volcano cone; erosion cuts its gullies, the crater comes later. */
            const volcano = this.volcano;
            const volcanoDistance = Math.hypot(lerp(x, bx, 0.35) - volcano.x, lerp(z, bz, 0.35) - volcano.z);
            if (volcanoDistance < volcano.r * 1.18) {
                h = lerp(h, 58 * heightScale, smooth(volcano.r * 1.18, volcano.r * 0.55, volcanoDistance) * 0.85);
                if (volcanoDistance < volcano.r) {
                    const vt = clamp((volcanoDistance - 55 * scale) / (volcano.r - 55 * scale), 0, 1);
                    h += volcano.h * Math.pow(1 - vt, 1.45) * 1.06 * peakFade;
                }
            }
            return h;
        }

        /** Let rivers carve the uplifted land on a coarse grid. */
        buildRelief() {
            const n = 384, size = this.config.terrainSize, step = size / (n - 1);
            const relief = new Float32Array(n * n), fixed = new Uint8Array(n * n);
            const noise = this.noise, scale = this.config.scale;
            for (let c = 0; c < n * n; c++) {
                const gx = c % n, gz = Math.floor(c / n), x = gx * step - size / 2, z = gz * step - size / 2;
                relief[c] = this.upliftAt(x, z);
                /* Channels start at random spots instead of along the grid. */
                if (relief[c] > 0) {
                    relief[c] += (noise.hash(gx + 977, gz + 311) - 0.5) * 1.6;
                }
                if (this.coastDistance(x, z) > 0.965 || gx === 0 || gz === 0 || gx === n - 1 || gz === n - 1) {
                    fixed[c] = 1;
                }
                for (let i = 0; i < this.lakes.length; i++) {
                    const lake = this.lakes[i];
                    if (Math.hypot(x - lake.x, z - lake.z) < lake.r * 0.8) {
                        relief[c] = lake.level; fixed[c] = 1;
                    }
                }
                const river = this.riverInfo(x, z);
                if (river && river.dist < step * 0.75) {
                    relief[c] = Math.min(relief[c], river.bed + 1.5); fixed[c] = 1;
                }
            }
            InselAdventure.TerrainErosion.erode(relief, fixed, n, {
                rounds: 14, cutting: 0.05, creep: 0.022,
                /* Hard rock resists: that is where spurs and cliffs remain. */
                hardness: function (cell) {
                    return 1.25 + 0.8 * noise.value((cell % n) * step / scale * 0.0031 + 8.8, Math.floor(cell / n) * step / scale * 0.0031 + 4.1);
                }
            });
            this.relief = { heights: relief, n: n, step: step, half: size / 2 };
        }

        /** Smooth (quadratic B-spline) lookup of the eroded grid. */
        reliefAt(x, z) {
            const relief = this.relief, n = relief.n, heights = relief.heights;
            const gx = clamp((x + relief.half) / relief.step, 1, n - 2.001), gz = clamp((z + relief.half) / relief.step, 1, n - 2.001);
            const ix = Math.round(gx), iz = Math.round(gz), fx = gx - ix, fz = gz - iz;
            const wx0 = 0.5 * (0.5 - fx) * (0.5 - fx), wx1 = 0.75 - fx * fx, wx2 = 0.5 * (0.5 + fx) * (0.5 + fx);
            const wz = [0.5 * (0.5 - fz) * (0.5 - fz), 0.75 - fz * fz, 0.5 * (0.5 + fz) * (0.5 + fz)];
            let h = 0;
            for (let k = 0; k < 3; k++) {
                const o = (iz + k - 1) * n + ix;
                h += wz[k] * (heights[o - 1] * wx0 + heights[o] * wx1 + heights[o + 1] * wx2);
            }
            return h;
        }

        /**
         * Relief before lakes and rivers are carved: the eroded land plus what
         * is finer than its grid - rock ribs, cliff bands, sea cliffs, crater.
         */
        baseHeightAt(x, z) {
            const config = this.config;
            const scale = config.scale;
            const heightScale = config.heightScale;
            const noise = this.noise;
            const nx = x / scale, nz = z / scale;
            const theta = Math.atan2(z, x);
            const d = Math.hypot(x, z) / this.coastRadius(theta);
            let h = this.reliefAt(x, z);
            if (d > 1.06) {
                return h + noise.value(x * 0.013, z * 0.013) * 0.9;
            }

            const inland = smooth(0.985, 0.86, d);
            const spawnFade = 0.22 + 0.78 * smooth(35, 230,
                Math.hypot(x - this.spawn.x, z - this.spawn.z));
            h += noise.value(x * 0.021, z * 0.021) * 0.35 * smooth(0.995, 0.97, d);
            /* Hummocks in the lowland. */
            h += noise.value(x * 0.0135 + 7.0, z * 0.0135 + 3.0) * 1.7 * inland * spawnFade;

            const high = smooth(26 * heightScale, 95 * heightScale, h) * inland * spawnFade;
            if (high > 0) {
                /* Rock ribs and gullies between the grid cells of the erosion. */
                const tx = x * 0.82 - z * 0.57 + 26 * noise.value(x * 0.011 + 60.0, z * 0.011 + 6.0);
                const tz = x * 0.57 + z * 0.82 + 26 * noise.value(x * 0.011 + 16.0, z * 0.011 + 86.0);
                const ribs = 1 - Math.abs(noise.value(tx * 0.0125 + 17.0, tz * 0.0125 + 44.0));
                const fine = 1 - Math.abs(noise.value(tz * 0.036 + 3.0, tx * 0.036 + 91.0));
                h += ((ribs * ribs - 0.42) * 11 + (fine * fine - 0.42) * 5) * high;
            }

            /* Cliff bands where hard layers come to light: broken, wandering up
               and down, and only in some regions. */
            if (h > 14 * heightScale && inland > 0) {
                const region = smooth(-0.05, 0.45, noise.value(nx * 0.0019 + 71.0, nz * 0.0019 + 38.0));
                let cliffMask = region * smooth(16 * heightScale, 50 * heightScale, h) * inland * spawnFade;
                if (Math.hypot(x - this.volcano.x, z - this.volcano.z) < this.volcano.r) {
                    cliffMask *= 0.25;
                }
                if (cliffMask > 0) {
                    const layer = h / config.cliffStep + 0.9 * noise.value(nx * 0.0043 + 12.0, nz * 0.0043 + 55.0) +
            0.25 * noise.value(nx * 0.019 + 31.0, nz * 0.019 + 2.0);
                    const fraction = layer - Math.floor(layer);
                    h += (smooth(0.62, 0.90, fraction) - fraction) * config.cliffStep * config.cliffStrength * cliffMask;
                }
            }

            // Coastal cliffs in selected sectors. The spawn beach and lighthouse
            // approach stay gentle; elsewhere the land can stand well above the sea
            // and then drop sharply at the coast line.
            const cliffSector = smooth(-0.05, 0.55, noise.value(
                Math.cos(theta) * 2.25 + 9.0, Math.sin(theta) * 2.25 - 4.0));
            if (cliffSector > 0) {
                const spawnAngleDistance = Math.abs(Math.atan2(
                    Math.sin(theta - Math.PI / 2), Math.cos(theta - Math.PI / 2)));
                const spawnProtection = smooth(0.10, 0.36, spawnAngleDistance);
                const lighthouseProtection = smooth(90 * scale, 260 * scale,
                    Math.hypot(x - this.lighthouse.x, z - this.lighthouse.z));
                const wreckProtection = smooth(55, 190,
                    Math.hypot(x - this.northWestWreck.x, z - this.northWestWreck.z));
                const notch = 0.007 * noise.value(x * 0.022 + 5.0, z * 0.022 + 19.0) + 0.004 * noise.value(x * 0.061 + 35.0, z * 0.061 + 9.0);
                h += smooth(0.80, 0.955, d) * (1 - 0.45 * smooth(0.978, 0.985, d + notch) - 0.55 * smooth(0.990, 0.997, d + notch)) *
          config.coastalCliffHeight * cliffSector * spawnProtection * lighthouseProtection * wreckProtection *
          (0.85 + 0.35 * noise.value(nx * 0.0062 + 2.0, nz * 0.0062 + 29.0));
            }

            const volcano = this.volcano;
            let crater = Math.hypot(x - volcano.x, z - volcano.z);
            if (crater < volcano.crater * 1.35) {
                crater *= 1 + 0.10 * noise.value(x * 0.012 / scale + 9.0, z * 0.012 / scale + 1.0);
                h -= 74 * heightScale * Math.pow(
                    smooth(volcano.crater * 1.3, volcano.crater * 0.25, crater), 1.35);
            }
            return h;
        }

        /** Even ground for the stone circle, the giant tree and the ruins. */
        levelLandmarks() {
            this.sites = [];
            this.sites = this.landmarks.filter(function (_place, index) {
                return WORLD.sights[index].level;
            }).map((place) => {
                let sum = 0;
                for (let i = 0; i < 12; i++) {
                    sum += this.carvedHeightAt(place.x + Math.cos(i * 0.5236) * 14, place.z + Math.sin(i * 0.5236) * 14);
                }
                return { x: place.x, z: place.z, h: sum / 12 };
            });
        }

        /**
         * Half-width of the actual water channel for a river query result.
         * The carved bed and the rendered water ribbon live inside this
         * width; the much wider valley around it is dry land.
         */
        riverChannelHalfWidth(river) {
            const valley = river.valley * (1 + 1.05 * river.ford);
            /* Narrow at the source, wider downstream as tributaries add
               water; a tributary itself stays narrower than its main river
               all the way to the join. The source width is also the floor
               the height grid can still resolve as a channel. */
            const half = lerp(4.1, 11.5 * (river.width || 1),
                Math.pow(river.prog, 1.15));
            return Math.min(half * (1 + 0.85 * river.ford), valley * 0.62);
        }

        /** Analytic height after lakes and river gorges are carved; on a painted island the ground as it is. @param {number} x @param {number} z */
        carvedHeightAt(x, z) {
            if (this.painted) {
                return this.naturalHeightAt(x, z);
            }
            let h = this.baseHeightAt(x, z);
            for (let i = 0; i < this.lakes.length; i++) {
                const lake = this.lakes[i];
                const distance = Math.hypot(x - lake.x, z - lake.z);
                if (distance < lake.r) {
                    h = lerp(h, lake.floor, smooth(lake.r, lake.r * 0.60, distance));
                }
            }
            const river = this.riverInfo(x, z);
            if (river) {
                /* The valley widens and narrows; walls are steep in the narrows. */
                const wander = this.noise.value(x * 0.006 + 40.0, z * 0.006 + 13.0) * 0.45 +
          this.noise.value(x * 0.021 + 4.0, z * 0.021 + 53.0) * 0.22;
                const valley = Math.min(river.valley + 70, river.valley * (1 + 1.55 * river.ford) * (1 + wander));
                const bed = river.bed + river.ford * 0.5;
                const channel = this.riverChannelHalfWidth(river);
                if (river.dist <= channel) {
                    // The channel floor is the bed, even where the surrounding
                    // terrain lies below it; otherwise the water ribbon would
                    // float above the ground and depth would be meaningless. On
                    // steep reaches the floor sits a little below the bed: the
                    // height grid interpolates the falling channel and would
                    // otherwise poke through the water surface as dry riffles.
                    const gridStep = this.config.terrainSize / this.config.terrainSegments;
                    h = bed - clamp(river.grad, 0, 0.4) * gridStep * 0.6;
                    // Deepest in the middle, shallow at the banks and at fords.
                    h -= 0.35 * (1 - river.ford) * (1 - Math.pow(river.dist / channel, 2));
                } else if (h > bed && river.dist < valley) {
                    // Steep gorge walls away from fords. At a ford the profile
                    // exponent grows instead: a wide flat apron at bed level
                    // that only rises far from the channel, so the crossing
                    // ramps gently instead of climbing the gorge wall.
                    const exponent = clamp(1.75 - wander * 1.3, 1.15, 2.6) * (1 + 0.9 * river.ford);
                    const f = Math.pow((river.dist - channel) / (valley - channel), exponent);
                    h = lerp(bed, h, f);
                }
                // Where the land beside the channel lies lower than the water, the
                // river has piled up its own banks; it would run off otherwise.
                if (river.dist > channel && !river.dry && river.bed > 0.2 && !this.inLake(x, z)) {
                    const bank = 1.5 * (1 - river.ford) * smooth(0.2, 1.4, river.bed) * smooth(channel, channel + 3, river.dist);
                    const outside = Math.max(0, river.dist - channel - 9);
                    if (bank > 0.1) {
                        h = Math.max(h, bed + bank - outside * 0.55);
                    }
                }
            }
            for (let s = 0; s < this.sites.length; s++) {
                const site = this.sites[s], away = Math.hypot(x - site.x, z - site.z);
                if (away < 75) {
                    h = lerp(h, site.h, smooth(75, 24, away));
                }
            }
            if (this.places && this.places.list.length) {
                h = this.places.shape(x, z, h);
            }
            return h;
        }

        /**
         * Build smoothed trail elevation profiles and a spatial grid. Trails are
         * the guaranteed traversable routes through cliff country: near a trail
         * the terrain blends toward a grade-limited profile, forming ramps and
         * benches instead of walkable cliff walls.
         */
        buildTrailProfiles() {
            this.trailSegments = [];
            this.trailGrid = {};
            const sampleStep = 20;
            this.trails.forEach((trail) => {
                const points = [];
                for (let i = 0; i < trail.length - 1; i++) {
                    const a = trail[i], b = trail[i + 1];
                    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
                    const steps = Math.max(1, Math.round(length / sampleStep));
                    for (let k = (i === 0 ? 0 : 1); k <= steps; k++) {
                        const x = lerp(a[0], b[0], k / steps);
                        const z = lerp(a[1], b[1], k / steps);
                        const carved = this.carvedHeightAt(x, z);
                        points.push({ x: x, z: z, h: carved, carved: carved });
                    }
                }
                // Smooth, then limit grade in both directions. Two passes keep the
                // profile close to the landscape while removing cliff steps.
                for (let pass = 0; pass < 2; pass++) {
                    const smoothed = points.map(function (_point, index) {
                        let sum = 0, count = 0;
                        for (let o = -2; o <= 2; o++) {
                            const other = points[index + o];
                            if (other) {
                                sum += other.h; count++;
                            }
                        }
                        return sum / count;
                    });
                    points.forEach(function (point, index) {
                        point.h = clamp(smoothed[index], point.carved - 35, point.carved + 5);
                    });
                    // Trails meet at their ends, so both must arrive at ground level.
                    const last = points[points.length - 1];
                    points[0].h = points[0].carved;
                    const maxGrade = 0.52;
                    for (let f = 1; f < points.length; f++) {
                        const fd = Math.hypot(points[f].x - points[f - 1].x,
                            points[f].z - points[f - 1].z);
                        points[f].h = clamp(clamp(points[f].h, points[f - 1].h - fd * maxGrade, points[f - 1].h + fd * maxGrade), points[f].carved - 35, points[f].carved + 5);
                    }
                    last.h = last.carved;
                    for (let b2 = points.length - 2; b2 >= 0; b2--) {
                        const bd = Math.hypot(points[b2].x - points[b2 + 1].x,
                            points[b2].z - points[b2 + 1].z);
                        points[b2].h = clamp(clamp(points[b2].h, points[b2 + 1].h - bd * maxGrade, points[b2 + 1].h + bd * maxGrade), points[b2].carved - 35, points[b2].carved + 5);
                    }
                }
                for (let s = 0; s < points.length - 1; s++) {
                    const segment = {
                        ax: points[s].x, az: points[s].z, ah: points[s].h,
                        bx: points[s + 1].x, bz: points[s + 1].z, bh: points[s + 1].h
                    };
                    const segmentIndex = this.trailSegments.length;
                    this.trailSegments.push(segment);
                    const pad = 64;
                    addToGrid(this.trailGrid, segmentIndex, segment.ax, segment.az, segment.bx, segment.bz, pad);
                }
            });
        }

        /** Nearest trail point: distance plus smoothed profile height. */
        trailInfoAt(x, z) {
            const cell = this.trailGrid[gridKey(x, z)];
            if (!cell) {
                return null;
            }
            let best = null;
            for (let i = 0; i < cell.length; i++) {
                const segment = this.trailSegments[cell[i]];
                const abx = segment.bx - segment.ax, abz = segment.bz - segment.az;
                const length2 = abx * abx + abz * abz || 1;
                const t = clamp(((x - segment.ax) * abx + (z - segment.az) * abz) / length2, 0, 1);
                const dx = x - (segment.ax + abx * t), dz = z - (segment.az + abz * t);
                const dist = Math.hypot(dx, dz);
                if (!best || dist < best.dist) {
                    best = { dist: dist, height: lerp(segment.ah, segment.bh, t) };
                }
            }
            return best;
        }

        /** Final analytic height, including traversable trail ramps. */
        heightAt(x, z) {
            let h = this.carvedHeightAt(x, z);
            const trail = this.trailInfoAt(x, z);
            if (trail && trail.dist < 32) {
                const river = this.riverInfo(x, z);
                // Never let a trail profile lower (or raise) the river channel
                // itself: the bed stays the bed, so water depth at the channel
                // is the designed depth and fords stay wadeable. The ford
                // widening does not count here - its flat apron is exactly
                // where a trail ramp belongs, and on small islands trails run
                // along that apron.
                const inChannel = river && !river.dry &&
          river.dist <= this.riverChannelHalfWidth(river) /
            (1 + 0.85 * river.ford) * 1.05;
                if (!inChannel) {
                    const blend = smooth(32, 7, trail.dist) * 0.97;
                    h = lerp(h, trail.height, blend);
                }
            }
            return h;
        }

        buildHeightGrid() {
            const row = this.terrainSegments + 1;
            this.heights = new Float32Array(row * row);
            for (let gz = 0; gz <= this.terrainSegments; gz++) {
                const z = -this.terrainSize / 2 + gz * this.terrainStep;
                for (let gx = 0; gx <= this.terrainSegments; gx++) {
                    this.heights[gz * row + gx] = this.heightAt(
                        -this.terrainSize / 2 + gx * this.terrainStep, z);
                }
            }
        }

        /**
         * Little starts of the cliff wall stand up as single spikes between the
         * points of the grid; this flattens them. Called once everything is
         * planted, because planting draws its random numbers from the ground.
         * Returns the changed grid points.
         */
        settleCliffFoot() {
            const row = this.terrainSegments + 1, /** @type {number[]} */ changed = [];
            this.places.settled = true;
            if (this.painted) {
                return changed;
            }
            for (let i = 0; i < row * row; i++) {
                const x = -this.terrainSize / 2 + (i % row) * this.terrainStep, z = -this.terrainSize / 2 + Math.floor(i / row) * this.terrainStep;
                if (!this.places.cliffFoot(x, z)) {
                    continue;
                }
                const h = this.heightAt(x, z);
                if (Math.abs(h - this.heights[i]) > 0.01) {
                    this.heights[i] = h; changed.push(i);
                }
            }
            return changed;
        }

        /**
         * Single grid points in a river bed that dropped far below everything
         * around them are lifted to the bed. Like settleCliffFoot() only
         * after planting. Returns the changed grid points.
         */
        fillRiverPits() {
            const row = this.terrainSegments + 1, h = this.heights, /** @type {number[][]} */ changed = [];
            if (this.painted) {
                return [];
            }
            for (let i = row + 1; i < row * (row - 1) - 1; i++) {
                const around = (h[i - 1] + h[i + 1] + h[i - row] + h[i + row] + h[i - row - 1] + h[i - row + 1] + h[i + row - 1] + h[i + row + 1]) / 8;
                if (h[i] < 1 || around - h[i] < 7) {
                    continue;
                }
                const x = -this.terrainSize / 2 + (i % row) * this.terrainStep, z = -this.terrainSize / 2 + Math.floor(i / row) * this.terrainStep;
                const river = this.riverInfo(x, z);
                if (!river || river.dry || river.dist > this.riverChannelHalfWidth(river) + this.terrainStep / 2) {
                    continue;
                }
                if (river.bed - h[i] > 6) {
                    changed.push([i, Math.min(around, river.bed) - 0.6]);
                }
            }
            return changed.map(function (c) {
                h[c[0]] = c[1]; return c[0];
            });
        }

        /**
         * Along its last stretch a river lies little above the sea, and the coarse
         * grid leaves holes in its banks through which the sea shows. This piles up
         * an even bank on both sides, down to where the river meets the sea, and
         * closes small holes below sea level that the sea does not reach. Like
         * settleCliffFoot() only after planting; the river itself stays as it was.
         * Returns the changed grid points.
         */
        mendRiverShores() {
            const row = this.terrainSegments + 1, step = this.terrainStep, half = this.terrainSize / 2, h = this.heights, changed = new Set();
            let i;
            if (this.painted) {
                return [];
            }
            function raise(i, to) {
                if (to > h[i] + 0.01) {
                    h[i] = to; changed.add(i);
                }
            }
            for (i = 0; i < h.length; i++) {
                if (h[i] > 3.5 || h[i] < -12) {
                    continue;
                }
                const x = i % row * step - half, z = Math.floor(i / row) * step - half, river = this.riverInfo(x, z);
                if (!river || river.dry || river.bed < -0.1 || river.bed > 2.2 || this.inLake(x, z, 20)) {
                    continue;
                }
                const bed = river.bed + river.ford * 0.5, out = river.dist - this.riverChannelHalfWidth(river), share = smooth(-0.1, 0.25, river.bed) * smooth(2.2, 1.5, river.bed);
                if (out <= 0) {
                    continue;
                }
                /* A whole cell wide at the top, then a beach that runs out into the sea. */
                const top = bed + 1.0 * smooth(step * 0.2, step * 1.1, out) * (1 - 0.8 * river.ford) - Math.max(0, out - step * 1.3) * 0.12 - Math.max(0, out - step * 2.6) * 0.35;
                raise(i, lerp(h[i], top, share));
            }
            /* What the sea reaches from the edge of the map. */
            const beside = [1, -1, row, -row, row - 1, 1 - row], sea = new Uint8Array(h.length), open = [0];
            sea[0] = 1;
            while (open.length) {
                const at = open.pop();
                beside.forEach(function (d) {
                    const to = at + d; if (h[to] < 0 && !sea[to]) {
                        sea[to] = 1; open.push(to);
                    }
                });
            }
            for (i = 0; i < h.length; i++) {
                if (h[i] >= 0 || sea[i]) {
                    continue;
                }
                const hole = [i];
                sea[i] = 1;
                for (let k = 0; k < hole.length; k++) {
                    beside.forEach(function (d) {
                        const to = hole[k] + d; if (h[to] < 0 && !sea[to]) {
                            sea[to] = 1; hole.push(to);
                        }
                    });
                }
                if (hole.length > 30) {
                    continue;
                }
                hole.forEach((at) => {
                    const near = this.riverInfo(at % row * step - half, Math.floor(at / row) * step - half);
                    raise(at, near && !near.dry && near.dist < this.riverChannelHalfWidth(near) ? 0.06 : 0.25);
                });
            }
            return Array.from(changed);
        }

        /**
         * Everything at once that otherwise happens to the calculated ground while the island is planted
         * (river-scenery.js, crag-scenery.js, site-clearing.js, ground-finish.js): how it looks in the end.
         */
        finishGround() {
            this.fillRiverPits();
            this.mendRiverShores();
            this.places.open();
            this.settleCliffFoot();
        }

        /**
         * Height of the rendered terrain triangle at (x,z). This is the single
         * grounding query for gameplay and placement.
         */
        groundHeightAt(x, z) {
            const height = this.naturalHeightAt(x, z), dug = this.trenches;
            return dug && dug.open.size ? height - dug.depthAt(x, z) : height;
        }

        /** The ground as it was before anybody dug (trenches.js). */
        naturalHeightAt(x, z) {
            const gx = (x + this.terrainSize / 2) / this.terrainStep;
            const gz = (z + this.terrainSize / 2) / this.terrainStep;
            const ix = clamp(Math.floor(gx), 0, this.terrainSegments - 1);
            const iz = clamp(Math.floor(gz), 0, this.terrainSegments - 1);
            const fx = clamp(gx - ix, 0, 1), fz = clamp(gz - iz, 0, 1);
            const row = this.terrainSegments + 1, base = iz * row + ix;
            const a = this.heights[base], b = this.heights[base + 1];
            const c = this.heights[base + row], d = this.heights[base + row + 1];
            if (fx + fz <= 1) {
                return a + (b - a) * fx + (c - a) * fz;
            }
            return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
        }

        slopeVectorAt(x, z) {
            const e = 1.4;
            const dx = (this.groundHeightAt(x + e, z) - this.groundHeightAt(x - e, z)) / (2 * e);
            const dz = (this.groundHeightAt(x, z + e) - this.groundHeightAt(x, z - e)) / (2 * e);
            return { x: dx, z: dz, slope: Math.hypot(dx, dz) };
        }

        slopeAt(x, z) {
            return this.slopeVectorAt(x, z).slope;
        }

        /** Lowest ground point in a radius; used to ground objects on slopes. */
        baseYAt(x, z, radius) {
            let y = this.groundHeightAt(x, z);
            if (radius > 0) {
                y = Math.min(y,
                    this.groundHeightAt(x + radius, z),
                    this.groundHeightAt(x - radius, z),
                    this.groundHeightAt(x, z + radius),
                    this.groundHeightAt(x, z - radius));
            }
            return y;
        }

        /**
         * Water surface height at a point, or sea level (0) where there is
         * no water. One consistent water-body model: a lake disc or river
         * channel only holds water where the ground actually lies below
         * that body's surface. Dry bank inside a lake disc (or beside a
         * river channel) is dry land - it must not report the lake level,
         * or fish, the swimming player and the camera would float in the
         * air over the shore. River water exists only inside the actual
         * channel (plus the small margin the ribbon extends under the
         * banks), not across the whole valley.
         */
        waterLevelAt(x, z) {
            const level = this.naturalWaterAt(x, z), dug = this.trenches;
            if (!dug || !dug.open.size) {
                return level;
            }
            return Math.max(level, dug.levelAt(x, z) || 0);
        }

        /** The same without trenches: rivers and lakes only. */
        naturalWaterAt(x, z) {
            let level = 0;
            for (let i = 0; i < this.lakes.length; i++) {
                const lake = this.lakes[i];
                const dx = x - lake.x, dz = z - lake.z;
                if (dx * dx + dz * dz < lake.r * lake.r) {
                    level = lake.level; break;
                }
            }
            if (!level && this.riverSurface) {
                level = this.riverSurface.levelAt(x, z) || 0;
            } else if (!level) {
                const river = this.riverInfo(x, z);
                if (river && !river.dry &&
            river.dist <= this.riverChannelHalfWidth(river) * 1.3 + 2) {
                    level = Math.max(0, river.bed + 0.85);
                }
            }
            return this.groundHeightAt(x, z) < level ? level : 0;
        }

        /**
         * Actual water depth at a point (surface minus ground). Inside a
         * river channel above sea level the depth is capped at the
         * designed 0.85 m: the coarse height grid can interpolate the
         * channel floor below the bed near river sources, and that must
         * not turn a wadeable stream into swimming water. Estuaries,
         * lakes and the sea keep their real depth, so chest-deep water
         * there still means swimming.
         */
        waterDepthAt(x, z) {
            const level = this.waterLevelAt(x, z);
            let depth = level - this.groundHeightAt(x, z);
            const river = this.riverSurface ? null : this.riverInfo(x, z);
            if (river && !river.dry && river.bed > 0 &&
          level === Math.max(0, river.bed + 0.85) &&
          river.dist <= this.riverChannelHalfWidth(river) * 1.3 + 2) {
                depth = Math.min(depth, 0.85);
            }
            /* Dry land has depth zero, never a negative depth that callers
               could clamp into floating above the bank. */
            return Math.max(0, depth);
        }

        trailDistanceAt(x, z) {
            const info = this.trailInfoAt(x, z);
            return info ? info.dist : 1e9;
        }

        /**
         * Forest biome mask in [0,1]. Core forest reaches 1 and therefore the
         * full configured density; meadows, cliffs, water, trails, fords, spawn
         * and landmarks are carved out.
         */
        forestMaskAt(x, z) {
            const config = this.config, rule = InselAdventure.GameData.planting.forest, tall = config.heightScale;
            /** 0 at the first end of a pair in the data, 1 at the second. */
            function full(pair, value) {
                return smooth(pair[0], pair[1], value);
            }
            const h = this.groundHeightAt(x, z);
            const d = this.coastDistance(x, z);
            if (h < rule.height[0] || h > rule.treeLine[0] * tall || d > rule.coast[0]) {
                return 0;
            }
            if (this.inLake(x, z, rule.lake)) {
                return 0;
            }

            const moisture = this.moistureAt(x, z);
            let mask = full(rule.height, h) *
        (1 - smooth(rule.treeLine[1] * tall, rule.treeLine[0] * tall, h));
            const pineCountry = smooth(rule.pines[0] * tall, rule.pines[1] * tall, h) +
        (z < -rule.north.beyond * config.scale ? rule.north.more : 0);
            mask *= rule.dryFloor + (1 - rule.dryFloor) * Math.max(
                full(rule.moist, moisture), clamp(pineCountry, 0, 1));
            mask *= 1 - smooth(rule.slope[1], rule.slope[0], this.slopeAt(x, z));
            mask *= rule.coastFloor + (1 - rule.coastFloor) * full(rule.coast, d);
            // The low beach band belongs to the palms: streamed broadleaf and
            // pine forest starts behind it instead of mixing into the palm
            // groves. Measured in metres from the shoreline so the band is
            // the same on every island size; high cliff coasts (h above the
            // fade) keep their forest right up to the edge.
            const shore = this.shoreDistance(x, z);
            mask *= 1 - (1 - full(rule.beach.shore, shore)) *
        (1 - full(rule.beach.height, h)) * rule.beach.share;

            const river = this.riverInfo(x, z);
            if (river) {
                mask *= full(rule.river, river.dist);
            }
            const volcanoDistance = Math.hypot(x - this.volcano.x, z - this.volcano.z);
            mask *= smooth(this.volcano.r * rule.volcano[0], this.volcano.r * rule.volcano[1], volcanoDistance);
            if (this.places && this.places.reserved(x, z, 3)) {
                return 0;
            }
            mask *= full(rule.start, Math.hypot(x - this.spawn.x, z - this.spawn.z));
            mask *= rule.trailFloor + (1 - rule.trailFloor) * full(rule.trail, this.trailDistanceAt(x, z));

            for (let i = 0; i < this.landmarks.length; i++) {
                const landmark = this.landmarks[i];
                mask *= full(rule.sights, Math.hypot(x - landmark.x, z - landmark.z));
            }
            for (let r = 0; r < this.rivers.length; r++) {
                const fords = this.rivers[r].fords || [];
                for (let f = 0; f < fords.length; f++) {
                    mask *= full(rule.fords, Math.hypot(x - fords[f][0], z - fords[f][1]));
                }
            }

            // Large clearing patches keep meadows and sight lines in the forest.
            const clearing = this.noise.value(
                x / config.scale * rule.clearing.scale + 61.0,
                z / config.scale * rule.clearing.scale + 17.0);
            mask *= rule.clearing.floor + (1 - rule.clearing.floor) * full(rule.clearing.patch, clearing);
            return clamp(mask, 0, 1);
        }

        forestDensityAt(x, z) {
            return this.config.targetForestDensity * this.forestMaskAt(x, z);
        }

        /** Numerical estimate of streamed forest trees over the whole island. */
        estimateForestTrees(sampleStep) {
            const step = sampleStep || 28;
            const extent = this.terrainSize / 2;
            let total = 0;
            for (let z = -extent; z <= extent; z += step) {
                for (let x = -extent; x <= extent; x += step) {
                    if (this.coastDistance(x, z) <= 1.01) {
                        total += this.forestDensityAt(x, z) * step * step;
                    }
                }
            }
            return Math.round(total);
        }

        /**
         * Find a nearby safe standing position. Used when an old save position
         * lands on a new cliff or in water after the terrain refactor.
         */
        findSafePosition(x, z) {
            function safe(model, px, pz) {
                const h = model.groundHeightAt(px, pz);
                return h > model.waterLevelAt(px, pz) + 0.35 &&
          h > 0.45 && model.slopeAt(px, pz) < 0.72 &&
          model.coastDistance(px, pz) < 0.995;
            }
            if (safe(this, x, z)) {
                return { x: x, z: z, moved: false };
            }
            for (let radius = 8; radius <= 420; radius += 8) {
                const steps = Math.max(12, Math.round(radius / 4));
                for (let i = 0; i < steps; i++) {
                    const angle = (i / steps) * Math.PI * 2;
                    const px = x + Math.cos(angle) * radius;
                    const pz = z + Math.sin(angle) * radius;
                    if (safe(this, px, pz)) {
                        return { x: px, z: pz, moved: true };
                    }
                }
            }
            return { x: this.spawn.x, z: this.spawn.z, moved: true };
        }
    }

    InselAdventure.NoiseField = NoiseField;
    InselAdventure.RiverSystem = RiverSystem;
    InselAdventure.TerrainModel = TerrainModel;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure;
    }
})(typeof window !== "undefined" ? window : globalThis);
