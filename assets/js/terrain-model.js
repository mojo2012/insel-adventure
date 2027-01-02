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
 * The ground comes from a picture (assets/islands/home/ground.png, island-maps.js), coast, springs, trails and
 * sights from island.js beside it, the spots of the places from spots.js. Rivers and lakes follow from the ground.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    const MathUtils = InselAdventure.MathUtils;
    const clamp = MathUtils.clamp;
    const lerp = MathUtils.lerp;
    const smooth = MathUtils.smooth, inLake = MathUtils.inLake;

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.world)) {
        require("./data/world.js");
    }
    if (typeof require === "function" && !InselAdventure.IslandCoast) {
        require("./island-coast.js");
    }
    if (typeof require === "function" && !InselAdventure.WaterWays) {
        require("./water-ways.js");
    }
    if (typeof require === "function" && !InselAdventure.PlantCover) {
        require("./plant-cover.js");
    }
    const WORLD = InselAdventure.GameData.world;

    /* Directions in which the distance of the coast is known. */
    const COAST_STEPS = 4096;
    /* Metres around the middle of a ford in which the river is shallow. */
    const FORD = 95;
    /* Metres from a trail within which its distance is always known. */
    const TRAIL_REACH = 64;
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

    /**
     * The rivers (water-ways.js) plus a spatial grid. info() returns a reusable
     * result object for performance; callers must consume it before the next
     * query, which all current callers do.
     */
    class RiverSystem {
        /** @param {any[]} rivers */
        constructor(rivers) {
            this.rivers = rivers;
            this.segments = [];
            this.grid = {};
            this.result = { dist: 1e9, bed: 0, valley: 60, prog: 0, ford: 0, dry: false, width: 1, grad: 0, river: null };
            rivers.forEach(this.enter, this);
        }

        /** Makes a river known to info(). @param {any} river */
        enter(river) {
            for (let s = 0; s < river.path.length - 1; s++) {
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
            let best = null, bestT = 0, bestDistance2 = 1e18;
            for (let i = 0; i < cell.length; i++) {
                const segment = this.segments[cell[i]];
                const abx = segment.b.x - segment.a.x;
                const abz = segment.b.z - segment.a.z;
                const length2 = abx * abx + abz * abz || 1;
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
            result.width = best.a.width === undefined ? best.river.width || 1 : lerp(best.a.width, best.b.width, bestT);
            result.grad = Math.abs(best.a.bed - best.b.bed) / (Math.hypot(best.a.x - best.b.x, best.a.z - best.b.z) || 1);
            result.river = best.river;
            result.ford = 0;
            const fords = best.river.fords || [];
            for (let f = 0; f < fords.length; f++) {
                const fordDistance = Math.hypot(x - fords[f][0], z - fords[f][1]);
                if (fordDistance < FORD) {
                    result.ford = Math.max(result.ford, smooth(FORD, FORD * 0.3, fordDistance));
                }
            }
            return result;
        }
    }

    /** The island: ground, water, trails, forest, sights and places. */
    class TerrainModel {
        constructor(config) {
            /** @type {Float32Array} */ this.coastTable;
            /** @type {Float32Array} */ this.heights;
            /** @type {Record<string, any>} */ this.trailGrid;
            /** @type {any[]} */ this.trailSegments;
            /** @type {number} */ this.terrainStep;
            /** How high the sea stands in the heights of the map. */ this.seaLevel = 0;
            this.config = config;
            this.noise = new NoiseField();
            /* What lies on top of it, once it is there (river-scenery.js). */
            this.riverSurface = null;
            this.trenches = null;
            this.terrainSize = config.terrainSize;
            this.terrainSegments = config.terrainSegments;
            this.terrainStep = this.terrainSize / this.terrainSegments;
            const { island } = InselAdventure.GameData;
            this.readMap(island.seaLevel);
            const { lakes, rivers } = this.findWater(island);
            this.lakes = lakes;
            this.volcano = island.volcano;
            this.trails = island.trails;
            this.riverSystem = new RiverSystem(rivers);
            this.rivers = rivers;
            this.coastTable = InselAdventure.IslandCoast.coastTable(island.coast, COAST_STEPS);
            const spot = (/** @type {number[]} */ [x = 0, z = 0]) => ({ x, z });
            this.spawn = spot(island.start);
            this.lighthouse = spot(island.lighthouse);
            this.northWestWreck = spot(island.wreck);
            /** Where bridges of logs cross a river: [x, z, and roughly the way they lead]. @type {number[][]} */
            this.bridges = island.bridges;
            this.landmarks = this.buildLandmarks(island.sights);
            if (InselAdventure.TerrainPlaces) {
                this.places = new InselAdventure.TerrainPlaces(this);
            }
            this.enterTrails();
            /** Forest and tall grass. */
            this.cover = new InselAdventure.PlantCover(this);
        }

        /**
         * Takes the ground from assets/islands/home/ground.png (island-maps.js). The sea is 0 for the whole game: where it
         * stands higher, the land lies lower. @param {number} [sea]
         */
        readMap(sea = 0) {
            const { maps: { ground }, world: { ground: { black, white } } } = InselAdventure.GameData;
            if (ground.points !== this.terrainSegments + 1) {
                throw new Error("ground.png: " + (this.terrainSegments + 1) + " points a side are needed, not " + ground.points);
            }
            this.seaLevel = sea;
            this.heights = InselAdventure.IslandMaps.heights(ground, { black: black - sea, white: white - sea });
        }

        /** Rivers and lakes from the springs of the island. @param {any} island */
        findWater({ springs, drains = [], fords }) {
            return new InselAdventure.WaterWays({ heights: this.heights, points: this.terrainSegments + 1, step: this.terrainStep }, {
                springs, fords, drains: drains.map((/** @type {any} */ drain) => ({ ...drain, level: drain.level - this.seaLevel }))
            });
        }

        /** What counts as discovered. @param {Record<string, number[]>} spots where, by their names */
        buildLandmarks(spots) {
            return WORLD.sights.map(function (/** @type {any} */ { id, built, r }) {
                if (!spots[id]) {
                    throw new Error("island.js: the sight \"" + id + "\" of data/world.js has no spot there");
                }
                const [x = 0, z = 0] = spots[id];
                return { id, built, name: phrase("sights.names." + id), x, z, r, found: false };
            });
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
         * Lake and river shores do not count: only the sea coast is beach.
         * Far inland the radial value is returned as is; it is an upper bound and already far beyond any beach band.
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
            return this.noise.moisture(x, z);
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

        /** The trails as straight pieces in a grid, for trailDistanceAt(). */
        enterTrails() {
            this.trailSegments = [];
            this.trailGrid = {};
            this.trails.forEach((/** @type {number[][]} */ trail) => {
                trail.slice(1).forEach(([bx = 0, bz = 0], i) => {
                    const [ax = 0, az = 0] = trail[i] || [];
                    addToGrid(this.trailGrid, this.trailSegments.length, ax, az, bx, bz, TRAIL_REACH);
                    this.trailSegments.push({ ax, az, bx, bz });
                });
            });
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
                if (inLake(lake, x, z)) {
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
        /** The same for whatever grows: a new course floods what stands there, but nothing vanishes because of it. @param {number} x @param {number} z */
        rootedDepthAt(x, z) {
            return this.riverSurface && this.riverSurface.flooded(x, z) ? 0 : this.waterDepthAt(x, z);
        }

        /** Metres to the nearest trail, very many where none is near. @param {number} x @param {number} z @returns {number} */
        trailDistanceAt(x, z) {
            let best = 1e9;
            (this.trailGrid[gridKey(x, z)] || []).forEach((/** @type {number} */ i) => {
                const { ax, az, bx, bz } = this.trailSegments[i], dx = bx - ax, dz = bz - az;
                const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
                best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
            });
            return best;
        }

        /** How dense the forest is here, from 0 to 1 (plant-cover.js). @param {number} x @param {number} z */
        forestMaskAt(x, z) {
            return this.cover.forestAt(x, z);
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
