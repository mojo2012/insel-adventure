/**
 * Insel Adventure - crags: bare rock that breaks through the mountain sides.
 *
 * Their shapes are files (assets/models/nature/crag-*), built like real rock, from beds
 * of blocks parted by joints: every object of a file is a block. The blocks are
 * all there is: the detailed mesh, the ledges where something can grow, and what
 * one bumps into or stands on come from them. The object "far" is one skin over all
 * blocks for the distance (tools/models/crag-skin.js). On which slopes each may stand
 * is in data/world.js.
 *
 * Blocks are boxes in the crag's own space: +z looks down the slope, y = 0 is
 * the ground in the middle. plan() and CragField need no Three.js.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.MathUtils) {
        require("./core.js");
    }
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;
    function source(seed) {
        return InselAdventure.SeededRandom.source(seed);
    }
    if (typeof require === "function" && !InselAdventure.Capsule) {
        require("./capsule.js");
    }
    /** What is lower than this is stepped onto, metres. */
    const STEP = 0.6;

    /** Upright boxes to bump into: { x0, x1, y0, y1, z0, z1, of (its block) }. A tilted slab becomes stairs. */
    function solids(list) {
        const out = [];
        list.forEach(function (b, index) {
            const parts = Math.abs(b.dip) > 0.2 ? 4 : Math.abs(b.dip) * b.hx > 0.25 ? 2 : 1, c = Math.cos(b.dip), s = Math.sin(b.dip);
            for (let k = 0; k < parts; k++) {
                const along = parts === 1 ? 0 : ((k + 0.5) / parts * 2 - 1) * b.hx, half = b.hx / parts * c, x = b.x + along * c, y = b.y + along * s;
                out.push({ x0: x - half, x1: x + half, y0: y - b.hy, y1: y + b.hy, z0: b.z - b.hz, z1: b.z + b.hz, of: index });
            }
        });
        return out;
    }
    /** Spots on the front of blocks with nothing above them, where a plant finds hold. */
    function ledges(list, boxes) {
        return list.filter(function (b) {
            return Math.abs(b.dip) < 0.25 && b.hx > 0.6;
        }).map(function (b) {
            return { x: b.x, y: b.y + b.hy, z: b.z + b.hz - 0.75 };
        }).filter(function (p) {
            return !boxes.some(function (o) {
                return o.y1 > p.y + 0.3 && o.y0 < p.y + 4 && p.x > o.x0 - 0.3 && p.x < o.x1 + 0.3 && p.z > o.z0 && p.z < o.z1 + 0.35;
            });
        });
    }
    /**
     * Numbers of points one after the other, three each; there is one at every index asked for.
     * @typedef {{ length: number, [index: number]: any }} Points
     */
    /**
     * Height of what is seen of the rock at (x, z) near height y, or null: edges
     * are worn and corners broke off. With feet, what carries feet at that height
     * instead: nothing above y, however far below. A steep face is no step up, but
     * it holds whoever is on it; else one would sink into the stone below its edge.
     * @param {Points} corners @param {number} x @param {number} z @param {number} y @param {number} [feet]
     */
    function surfaceAt(corners, x, z, y, feet) {
        let /** @type {number | null} */ best = null;
        pierced(corners, x, z, function (h, i) {
            if (best !== null && h <= best || h > (feet === undefined ? y + 0.7 : y) || feet === undefined && h <= y - 1.3) {
                return;
            }
            if (feet !== undefined) {
                const abx = corners[i + 3] - corners[i], aby = corners[i + 4] - corners[i + 1], abz = corners[i + 5] - corners[i + 2];
                const acx = corners[i + 6] - corners[i], acy = corners[i + 7] - corners[i + 1], acz = corners[i + 8] - corners[i + 2];
                const up = abz * acx - abx * acz;
                if (up <= (h > feet + 0.05 ? 0.35 : 0) * Math.hypot(aby * acz - abz * acy, up, abx * acy - aby * acx)) {
                    return;
                }
            }
            best = h;
        });
        return best;
    }
    /**
     * Where on its ledge a plant has the most stone around it. Adds spot: { x, z,
     * top (height of the stone), fallX, fallZ (its slope), room (metres to the edge) },
     * or null where the rock broke away.
     */
    function settle(ledge, corners) {
        const E = 0.3, MOST = 0.85;
        let spot = null;
        /* Only what lies around the ledge, for speed. */
        const close = [];
        for (let i = 0; i < corners.length; i += 9) {
            if (Math.min(corners[i], corners[i + 3], corners[i + 6]) < ledge.x + 2 && Math.max(corners[i], corners[i + 3], corners[i + 6]) > ledge.x - 2 &&
        Math.min(corners[i + 2], corners[i + 5], corners[i + 8]) < ledge.z + 2 && Math.max(corners[i + 2], corners[i + 5], corners[i + 8]) > ledge.z - 2.5) {
                for (let k = 0; k < 9; k++) {
                    close.push(corners[i + k]);
                }
            }
        }
        function height(x, z) {
            return surfaceAt(close, x, z, ledge.y);
        }
        [0, -0.3, -0.6, -0.9].forEach(function (dz) {
            [0, -0.5, 0.5].forEach(function (dx) {
                if (spot && spot.room >= MOST) {
                    return;
                }
                const x = ledge.x + dx, z = ledge.z + dz, top = height(x, z);
                if (top === null) {
                    return;
                }
                const a = height(x - E, z), b = height(x + E, z), c = height(x, z - E), d = height(x, z + E);
                const fallX = a === null || b === null ? 0 : clamp((b - a) / (2 * E), -0.6, 0.6), fallZ = c === null || d === null ? 0 : clamp((d - c) / (2 * E), -0.6, 0.6);
                let room = 0;
                for (let r = 0.25; r <= MOST + 0.01; r += 0.15) {
                    let n;
                    for (n = 0; n < 8; n++) {
                        const ox = Math.cos(n * 0.785) * r, oz = Math.sin(n * 0.785) * r, h = height(x + ox, z + oz);
                        if (h === null || Math.abs(h - top - ox * fallX - oz * fallZ) > 0.22) {
                            break;
                        }
                    }
                    if (n < 8) {
                        break;
                    }
                    room = r;
                }
                if (!spot || room > spot.room) {
                    spot = { x: x, z: z, top: top, fallX: fallX, fallZ: fallZ, room: room };
                }
            });
        });
        ledge.spot = spot;
    }
    /**
     * Visits the triangles above and below (x, z): visit(height, index).
     * @param {Points} corners @param {number} x @param {number} z @param {(h: number, i: number) => void} visit
     */
    function pierced(corners, x, z, visit) {
        for (let i = 0; i < corners.length; i += 9) {
            const ax = corners[i], az = corners[i + 2], bx = corners[i + 3], bz = corners[i + 5], cx = corners[i + 6], cz = corners[i + 8];
            if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) || z < Math.min(az, bz, cz) || z > Math.max(az, bz, cz)) {
                continue;
            }
            const area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
            if (Math.abs(area) < 1e-6) {
                continue;
            }
            const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / area, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / area;
            if (u >= 0 && v >= 0 && u + v <= 1) {
                visit(u * corners[i + 1] + v * corners[i + 4] + (1 - u - v) * corners[i + 7], i);
            }
        }
    }
    /**
     * From where to where a block is solid above (x, z), or null beside it.
     * @param {number[]} corners @param {number} x @param {number} z @returns {number[] | null}
     */
    function spanAt(corners, x, z) {
        let low = 1e9, high = -1e9;
        pierced(corners, x, z, function (h) {
            low = Math.min(low, h); high = Math.max(high, h);
        });
        return high > low ? [low, high] : null;
    }
    /** The space a block takes up as drawn: turned, worn and skewed it reaches past its box. */
    function boundsOf(/** @type {Points} */ corners) {
        const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
        for (let i = 0; i < corners.length; i += 3) {
            b.x0 = Math.min(b.x0, corners[i]); b.x1 = Math.max(b.x1, corners[i]);
            b.y0 = Math.min(b.y0, corners[i + 1]); b.y1 = Math.max(b.y1, corners[i + 1]);
            b.z0 = Math.min(b.z0, corners[i + 2]); b.z1 = Math.max(b.z1, corners[i + 2]);
        }
        return b;
    }
    /**
     * Does a ray come through the space of a block before it is far metres long?
     * @param {any} b @param {Points} from @param {Points} way @param {number} far
     */
    function meets(b, from, way, far) {
        const low = /** @type {Points} */ ([b.x0, b.y0, b.z0]), high = /** @type {Points} */ ([b.x1, b.y1, b.z1]);
        let near = 0;
        for (let a = 0; a < 3; a++) {
            const one = (low[a] - from[a]) / (way[a] || 1e-12), two = (high[a] - from[a]) / (way[a] || 1e-12);
            near = Math.max(near, Math.min(one, two)); far = Math.min(far, Math.max(one, two));
        }
        return near <= far;
    }
    /**
     * How far a ray gets until it enters the stone, at most far. Faces seen from
     * within do not count: whoever is in the stone for a moment sees out of it.
     * @param {Points} corners @param {Points} from @param {Points} way @param {number} far
     */
    function rayInto(corners, from, way, far) {
        for (let i = 0; i < corners.length; i += 9) {
            const ax = corners[i], ay = corners[i + 1], az = corners[i + 2];
            const ux = corners[i + 3] - ax, uy = corners[i + 4] - ay, uz = corners[i + 5] - az, vx = corners[i + 6] - ax, vy = corners[i + 7] - ay, vz = corners[i + 8] - az;
            const px = way[1] * vz - way[2] * vy, py = way[2] * vx - way[0] * vz, pz = way[0] * vy - way[1] * vx, det = ux * px + uy * py + uz * pz;
            if (det < 1e-9) {
                continue;
            }
            const tx = from[0] - ax, ty = from[1] - ay, tz = from[2] - az, u = (tx * px + ty * py + tz * pz) / det;
            if (u < 0 || u > 1) {
                continue;
            }
            const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (way[0] * qx + way[1] * qy + way[2] * qz) / det;
            if (v < 0 || u + v > 1) {
                continue;
            }
            const hit = (vx * qx + vy * qy + vz * qz) / det;
            if (hit > 0 && hit < far) {
                far = hit;
            }
        }
        return far;
    }
    /**
     * A block as it was moved, turned and stretched: { x, y, z, hx, hy, hz, dip }. It is the
     * cube of Blender, two metres wide, whatever its worn corners look like; if its size was
     * applied to its corners there, they are measured.
     * @param {any} THREE @param {any} mesh
     */
    function blockOf(THREE, mesh) {
        const size = mesh.scale, along = new THREE.Vector3(1, 0, 0).applyQuaternion(mesh.quaternion);
        let middle = mesh.position, half = size;
        if (size.x === 1 && size.y === 1 && size.z === 1) {
            const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
            half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
            middle = box.getCenter(new THREE.Vector3()).applyQuaternion(mesh.quaternion).add(mesh.position);
        }
        return { x: middle.x, y: middle.y, z: middle.z, hx: half.x, hy: half.y, hz: half.z, dip: Math.atan2(along.y, along.x) };
    }
    /** The corners of a block one after the other, three for every triangle. @param {any} mesh */
    function cornersOf(mesh) {
        const at = mesh.geometry.attributes.position, order = mesh.geometry.index, v = mesh.position.clone(), out = /** @type {number[]} */ ([]);
        for (let i = 0; i < (order || at).count; i++) {
            v.fromBufferAttribute(at, order ? order.getX(i) : i).applyMatrix4(mesh.matrixWorld);
            out.push(v.x, v.y, v.z);
        }
        return out;
    }
    /** One mesh of some objects of a file, without paint: every crag gets the colour of its ground. @param {any} THREE @param {any[]} meshes */
    function merged(THREE, meshes) {
        const g = InselAdventure.MeshTools.mergeParts(THREE, meshes.map(function (mesh) {
            return { geo: mesh.geometry, matrix: mesh.matrixWorld };
        }));
        g.deleteAttribute("uv"); g.deleteAttribute("color");
        /* Soften the cut facets, as on the boulders: average the face normals
           that share a corner and blend most of the way there, so light rolls
           over a block edge instead of stopping at a hard straight line. Only
           the drawn normals change; the surfaces one bumps into and stands
           on are read from the blocks themselves and stay exact. */
        const pos = g.attributes.position, nor = g.attributes.normal;
        if (pos && nor) {
            const sums = {};
            let i, key;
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
        return g;
    }
    /**
     * The shapes: { kind, blocks, solids, surfaces and bounds (of every block), ledges, reach (with
     * what is buried), spread (sideways), near and far (their geometry) }.
     * @param {any} THREE @param {any} models ModelStore @param {any[]} kinds "crags" of data/world.js
     */
    function read(THREE, models, kinds) {
        return kinds.map(function (kind) {
            /** @type {any[]} */
            const meshes = [];
            models.file(kind.model).traverse(function (/** @type {any} */ o) {
                if (o.isMesh) {
                    meshes.push(o);
                }
            });
            const skin = meshes.filter(function (mesh) {
                    return mesh.name === "far";
                }), own = meshes.filter(function (mesh) {
                    return mesh.name !== "far";
                });
            /* The order of the blocks decides what grows on them. */
            own.sort(function (a, b) {
                return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
            });
            return Object.assign(shapeOf(kind, own.map(function (mesh) {
                return blockOf(THREE, mesh);
            }), own.map(cornersOf)), {
                near: merged(THREE, own), far: merged(THREE, skin.length ? skin : own)
            });
        });
    }
    /** @param {any} kind @param {any[]} list its blocks @param {number[][]} surfaces the corners of each */
    function shapeOf(kind, list, surfaces) {
        const boxes = solids(list);
        let reach = 0;
        const corners = surfaces.reduce(function (all, own) {
            return all.concat(own);
        }, []);
        boxes.forEach(function (/** @type {any} */ b) {
            reach = Math.max(reach, Math.hypot(Math.max(-b.x0, b.x1), Math.max(Math.abs(b.z0), Math.abs(b.z1))));
        });
        const spots = ledges(list, boxes);
        spots.forEach(function (/** @type {any} */ p) {
            settle(p, corners);
        });
        return { kind: kind, blocks: list, solids: boxes, surfaces: surfaces, bounds: surfaces.map(boundsOf), ledges: spots, reach: reach, spread: Math.min(reach, kind.wide / 2) };
    }

    /* ---------- Places ---------- */
    /** Does every block stand in the ground or on one that does? */
    function rooted(c, boxes, ground) {
        const cos = Math.cos(c.face), sin = Math.sin(c.face), held = [];
        let open = [];
        const firm = new Set();
        boxes.forEach(function (b) {
            const x = (b.x0 + b.x1) / 2, z = b.z0 + 0.2 * (b.z1 - b.z0);
            if (ground(c.x + (x * cos + z * sin) * c.size, c.z + (z * cos - x * sin) * c.size) > c.y + (b.y0 + 0.25) * c.size) {
                firm.add(b.of);
            }
        });
        boxes.forEach(function (b) {
            (firm.has(b.of) ? held : open).push(b);
        });
        for (let i = 0; i < held.length && open.length; i++) {
            const a = held[i], above = new Set();
            open.forEach(function (b) {
                if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.4 * (b.x1 - b.x0) && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.4 * (b.z1 - b.z0) && Math.abs(a.y1 - b.y0) < 0.6) {
                    above.add(b.of);
                }
            });
            if (above.size) {
                open = open.filter(function (b) {
                    if (above.has(b.of)) {
                        held.push(b);
                    } return !above.has(b.of);
                });
            }
        }
        return !open.length;
    }
    /**
     * Where crags stand. world: { shapes (from read), size, ground(x, z), noise(x, z) about -1..1,
     * free(x, z, radius), low (metres above the sea), count, seed }
     * Returns [{ x, y, z, face (direction of +z), size, shape }].
     */
    function plan(world) {
        const shapes = world.shapes, r = source(world.seed || 8181), list = [], grid = new Map(), cell = 40;
        function crowded(x, y, z, reach) {
            const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
            for (let i = gx - 1; i <= gx + 1; i++) {
                for (let j = gz - 1; j <= gz + 1; j++) {
                    if ((grid.get(i + "," + j) || []).some(function (c) {
                        return Math.hypot(c.x - x, (c.y - y) * 0.9, c.z - z) < (shapes[c.shape].spread * c.size + reach) * 0.8;
                    })) {
                        return true;
                    }
                }
            }
            return false;
        }
        /** A crag at a spot, or null where none belongs. */
        function stand(x, z, eager) {
            const pickKind = r(), size = 0.8 + r() * r() * 0.8, turn = (r() - 0.5) * 0.3, h = world.ground(x, z);
            if (h < world.low) {
                return null;
            }
            const e = 8, gx = (world.ground(x + e, z) - world.ground(x - e, z)) / (2 * e), gz = (world.ground(x, z + e) - world.ground(x, z - e)) / (2 * e), slope = Math.hypot(gx, gz);
            /* Ridges: the ground falls away to both sides. */
            const w = 20, crest = h - (world.ground(x + w, z) + world.ground(x - w, z) + world.ground(x, z + w) + world.ground(x, z - w)) / 4;
            /* Bands of hard rock, with scree and grass between them. */
            const hard = world.noise(x, z) + (slope - 0.7) * 0.9 + clamp(crest / 9, 0, 0.7) + eager;
            if (hard < 0 || slope < 0.5 && crest < 2.5) {
                return null;
            }
            /* The steeper, the more rock. */
            if (!eager && r() > clamp((slope - 0.35) / 0.9, crest > 3 ? 0.35 : 0.12, 1)) {
                return null;
            }
            const fits = [];
            shapes.forEach(function (s, i) {
                if (slope >= s.kind.gentle && slope <= s.kind.steep && (!s.kind.crest || crest > 1.5 && r() < 0.4)) {
                    fits.push(i);
                }
            });
            if (!fits.length) {
                return null;
            }
            const shape = fits[Math.floor(pickKind * fits.length)], reach = shapes[shape].spread * size;
            if (crowded(x, h, z, reach) || !world.free(x, z, reach)) {
                return null;
            }
            const crag = { x: x, y: h, z: z, face: Math.atan2(-gx, -gz) + turn, size: size, shape: shape };
            if (!rooted(crag, shapes[shape].solids, world.ground)) {
                return null;
            }
            list.push(crag);
            const key = Math.floor(x / cell) + "," + Math.floor(z / cell);
            if (!grid.has(key)) {
                grid.set(key, []);
            }
            grid.get(key).push(crag);
            return crag;
        }
        for (let n = 0; n < world.count * 60 && list.length < world.count; n++) {
            const first = stand((r() - 0.5) * world.size, (r() - 0.5) * world.size, 0);
            /* The same layer goes on along the slope, up and down a little. */
            for (let way = -1; first && way < 2; way += 2) {
                for (let /** @type {any} */ at = first, m = Math.floor(r() * 5); at && m > 0; m--) {
                    const step = shapes[at.shape].kind.wide * at.size * (0.62 + r() * 0.3) * way, fall = (r() - 0.5) * 7;
                    at = stand(at.x + Math.cos(at.face) * step + Math.sin(at.face) * fall, at.z - Math.sin(at.face) * step + Math.cos(at.face) * fall, 0.4);
                }
            }
        }
        return list;
    }

    /* ---------- Bodies ---------- */
    const CELL = 32;
    /** How far drawn stone, turned and worn, may reach past the boxes of its crag. */
    const WORN = 1.5;
    /** Do the faces of a closed block look outwards? Turns them round if not, as after mirroring it in Blender. */
    function outwards(/** @type {number[]} */ corners) {
        let volume = 0;
        for (let i = 0; i < corners.length; i += 9) {
            const a = corners.slice(i, i + 9);
            volume += a[0] * (a[4] * a[8] - a[5] * a[7]) + a[1] * (a[5] * a[6] - a[3] * a[8]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
        }
        if (volume >= 0) {
            return corners;
        }
        for (let i = 0; i < corners.length; i += 9) {
            for (let k = 0; k < 3; k++) {
                const kept = corners[i + 3 + k]; corners[i + 3 + k] = corners[i + 6 + k]; corners[i + 6 + k] = kept;
            }
        }
        return corners;
    }

    class CragField {
    /** @param {any[]} list from plan() @param {any[]} shapes from read() */
        constructor(list, shapes) {
            const self = this;
            this.shapes = shapes;
            this.crags = list;
            this.grid = new Map();
            list.forEach(function (c) {
                c.cos = Math.cos(c.face); c.sin = Math.sin(c.face);
                c.reach = self.shapes[c.shape].reach * c.size;
                /* A body in the next cell can touch what is drawn past the boxes, too. */
                const far = c.reach + WORN + InselAdventure.Capsule.RADIUS;
                for (let i = Math.floor((c.x - far) / CELL); i <= Math.floor((c.x + far) / CELL); i++) {
                    for (let j = Math.floor((c.z - far) / CELL); j <= Math.floor((c.z + far) / CELL); j++) {
                        const key = i * 4096 + j;
                        if (!self.grid.has(key)) {
                            self.grid.set(key, []);
                        }
                        self.grid.get(key).push(c);
                    }
                }
            });
        }
        at(x, z) {
            return this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || [];
        }
        /** World point in the crag's own space and back. */
        static into(c, x, z) {
            const dx = (x - c.x) / c.size, dz = (z - c.z) / c.size; return { x: dx * c.cos - dz * c.sin, z: dx * c.sin + dz * c.cos };
        }
        static outOf(c, x, z) {
            return { x: c.x + (x * c.cos + z * c.sin) * c.size, z: c.z + (z * c.cos - x * c.sin) * c.size };
        }
        /** The blocks of a crag where they stand in the world, made when somebody first comes near. */
        placed(/** @type {any} */ c) {
            return c.placed || (c.placed = this.shapes[c.shape].surfaces.map(function (/** @type {number[]} */ own) {
                const corners = [];
                for (let i = 0; i < own.length; i += 3) {
                    const p = CragField.outOf(c, own[i], own[i + 2]);
                    corners.push(p.x, c.y + own[i + 1] * c.size, p.z);
                }
                return { corners: outwards(corners), bounds: boundsOf(corners) };
            }));
        }
        /**
         * The drawn stone as a solid for Capsule.
         * @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1 @param {number} z0 @param {number} z1
         * @param {(corners: number[], i: number) => void} visit
         */
        triangles(x0, x1, y0, y1, z0, z1, visit) {
            const near = this.at((x0 + x1) / 2, (z0 + z1) / 2);
            for (let i = 0; i < near.length; i++) {
                if (near[i].gone) {
                    continue;
                }
                const blocks = this.placed(near[i]);
                for (let k = 0; k < blocks.length; k++) {
                    const b = blocks[k].bounds, t = blocks[k].corners;
                    if (b.x0 > x1 || b.x1 < x0 || b.z0 > z1 || b.z1 < z0 || b.y0 > y1 || b.y1 < y0) {
                        continue;
                    }
                    for (let n = 0; n < t.length; n += 9) {
                        if (Math.min(t[n], t[n + 3], t[n + 6]) <= x1 && Math.max(t[n], t[n + 3], t[n + 6]) >= x0 && Math.min(t[n + 2], t[n + 5], t[n + 8]) <= z1 && Math.max(t[n + 2], t[n + 5], t[n + 8]) >= z0) {
                            visit(t, n);
                        }
                    }
                }
            }
        }
        /** Is this point in the stone? @param {number} x @param {number} y @param {number} z */
        inside(x, y, z) {
            let found = false;
            this.drawn(x, z, 0, function (c, _, p, corners) {
                const span = found ? null : spanAt(corners, p.x, p.z);
                found = found || !!span && c.y + span[0] * c.size < y && c.y + span[1] * c.size > y;
            });
            return found;
        }
        /** What a body coming down from height y stands on here, or null. @param {number} x @param {number} z @param {number} y */
        standAt(x, z, y) {
            return this.at(x, z).length ? InselAdventure.Capsule.rest(this, x, y + STEP, z) : null;
        }
        /** Visits the blocks a circle touches until visit(crag, box, point) returns true. */
        touching(x, z, radius, visit) {
            const near = this.at(x, z);
            for (let i = 0; i < near.length; i++) {
                const c = near[i];
                if (c.gone || Math.hypot(c.x - x, c.z - z) > c.reach + radius) {
                    continue;
                }
                const p = CragField.into(c, x, z), r = radius / c.size, boxes = this.shapes[c.shape].solids;
                for (let k = 0; k < boxes.length; k++) {
                    const b = boxes[k];
                    if (p.x > b.x0 - r && p.x < b.x1 + r && p.z > b.z0 - r && p.z < b.z1 + r && visit(c, b, p)) {
                        return true;
                    }
                }
            }
            return false;
        }
        /** Adds bottom and top of every block at (x, z) to a list. */
        column(x, z, list) {
            this.touching(x, z, 0, function (c, b) {
                list.push(c.y + b.y0 * c.size, c.y + b.y1 * c.size);
            });
            return list;
        }
        /** Does rock show above the ground (of height y) here? */
        covers(x, z, y, margin) {
            return this.touching(x, z, margin || 0, function (c, b) {
                return c.y + b.y1 * c.size > y + 0.05;
            });
        }
        /** Highest rock here, or null. */
        topAt(x, z) {
            return this.floorAt(x, z, Infinity);
        }
        /**
         * Visits the blocks whose drawn stone may be at (x, z) or within r metres of it.
         * @param {number} x @param {number} z @param {number} r
         * @param {(crag: any, bounds: any, point: { x: number, z: number }, corners: number[]) => void} visit
         */
        drawn(x, z, r, visit) {
            const near = this.at(x, z);
            for (let i = 0; i < near.length; i++) {
                const c = near[i];
                if (c.gone || Math.hypot(c.x - x, c.z - z) > c.reach + WORN + r) {
                    continue;
                }
                const p = CragField.into(c, x, z), s = r / c.size, shape = this.shapes[c.shape];
                for (let k = 0; k < shape.bounds.length; k++) {
                    const b = shape.bounds[k];
                    if (p.x > b.x0 - s && p.x < b.x1 + s && p.z > b.z0 - s && p.z < b.z1 + s) {
                        visit(c, b, p, shape.surfaces[k]);
                    }
                }
            }
        }
        /**
         * Rock that carries someone at height y, or null: the surface one sees,
         * turned and worn as drawn. The boxes are not asked, the stone reaches past
         * them and one would sink in there.
         * @param {number} x @param {number} z @param {number} y
         */
        floorAt(x, z, y) {
            let /** @type {number | null} */ best = null;
            this.drawn(x, z, 0, function (c, b, p, corners) {
                const feet = (y - c.y) / c.size, cap = feet + 0.6 / c.size;
                if (b.y0 > cap || best !== null && c.y + b.y1 * c.size <= best) {
                    return;
                }
                const h = surfaceAt(corners, p.x, p.z, cap, feet);
                if (h !== null && (best === null || c.y + h * c.size > best)) {
                    best = c.y + h * c.size;
                }
            });
            return best;
        }
        /**
         * Free way of a ray in metres, at most limit: up to the stone one sees, not
         * to the corners of boxes that stand out into the air.
         * @param {number} x @param {number} y @param {number} z @param {number} dx @param {number} dy @param {number} dz @param {number} limit
         */
        sight(x, y, z, dx, dy, dz, limit) {
            let best = limit + 0.4;
            const seen = new Set(), steps = Math.ceil(limit / (CELL / 2));
            for (let n = 0; n <= steps; n++) {
                const near = this.at(x + dx * limit * n / (steps || 1), z + dz * limit * n / (steps || 1));
                for (let i = 0; i < near.length; i++) {
                    const c = near[i], shape = this.shapes[c.shape];
                    if (c.gone || seen.has(c)) {
                        continue;
                    }
                    seen.add(c);
                    if (Math.hypot(c.x - x, c.z - z) > c.reach + WORN + limit) {
                        continue;
                    }
                    /* The ray in the crag's own space; its length stays in metres. */
                    const o = CragField.into(c, x, z), from = [o.x, (y - c.y) / c.size, o.z], way = [(dx * c.cos - dz * c.sin) / c.size, dy / c.size, (dx * c.sin + dz * c.cos) / c.size];
                    for (let k = 0; k < shape.bounds.length; k++) {
                        if (meets(shape.bounds[k], from, way, best)) {
                            best = rayInto(shape.surfaces[k], from, way, best);
                        }
                    }
                }
            }
            /* A little before the stone, or the picture would cut into it. */
            return Math.min(limit, Math.max(0.3, best - 0.4));
        }
        /** Is there rock within r metres that shows above the ground? */
        near(x, z, r) {
            return this.touching(x, z, r, function () {
                return true;
            });
        }
        /** Older buildings keep their place. */
        giveWay(built, margin) {
            return this.crags.filter(function (c) {
                if (c.gone || !built.some(function (b) {
                    return Math.hypot(b.x - c.x, b.z - c.z) < c.reach + margin;
                })) {
                    return false;
                }
                return c.gone = true;
            });
        }
    }

    const api = { read: read, plan: plan, CragField: CragField };
    InselAdventure.Crags = api;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
