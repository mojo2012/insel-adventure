/**
 * Insel Adventure - natural rock arches in the mountains, open to walk through.
 *
 * Their shapes are files (assets/models/nature/arch-*), their places are in data/world.js.
 * Collision, camera and the ground on top are measured from the same shape
 * (mesh-solid.js), so what looks open is open. RockArch needs no Three.js; create()
 * puts the meshes there.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp;
    const MeshSolid = InselAdventure.MeshSolid || require("./mesh-solid.js").MeshSolid;

    /* Height of a step onto the rock; metres between the points where it is measured. */
    const STEP = 0.35, CELL = 0.35;

    class RockArch {
    /**
     * spec: { x, z, turn (direction of the span), y: the ground in the middle of the way
     * through, solid: MeshSolid of the shape, its span along x and that ground at 0 }
     */
        constructor(spec) {
            this.x = spec.x; this.z = spec.z; this.turn = spec.turn; this.y = spec.y; this.solid = spec.solid;
            this.c = Math.cos(this.turn); this.s = Math.sin(this.turn);
            const min = this.solid.min, max = this.solid.max;
            this.low = min[1]; this.top = max[1];
            this.u0 = min[0]; this.u1 = max[0]; this.v0 = min[2]; this.v1 = max[2];
            this.reach = Math.max(-this.u0, this.u1, -this.v0, this.v1);
            this.mesh = this.near = this.far = /** @type {any} */ (null);
        }
        /** Distance to the rock in world coordinates, negative inside. */
        field(x, y, z) {
            const dx = x - this.x, dz = z - this.z;
            return this.solid.distance(dx * this.c + dz * this.s, y - this.y, dz * this.c - dx * this.s);
        }
        /** Is a point within margin of the ground the whole arch covers? */
        covers(x, z, margin) {
            const dx = x - this.x, dz = z - this.z, u = dx * this.c + dz * this.s, v = dz * this.c - dx * this.s;
            return u > this.u0 - margin && u < this.u1 + margin && v > this.v0 - margin && v < this.v1 + margin;
        }
        /** Upper side of the rock over a point, or null beside it. */
        heightAt(x, z) {
            if (!this.covers(x, z, 0)) {
                return null;
            }
            for (let y = this.y + this.top + 0.3; y > this.y + this.low; y -= 0.3) {
                if (this.field(x, y, z) >= 0) {
                    continue;
                }
                let lo = y, hi = y + 0.3;
                for (let i = 0; i < 5; i++) {
                    const m = (lo + hi) / 2; if (this.field(x, m, z) < 0) {
                        lo = m;
                    } else {
                        hi = m;
                    }
                }
                return hi;
            }
            return null;
        }
    }

    /** All arches of the island with the questions the game asks about them. */
    class RockArchField {
        constructor(arches, ground) {
            this.arches = arches; this.ground = ground; this.group = null; this.look = null;
        }
        at(x, z, margin) {
            for (let i = 0; i < this.arches.length; i++) {
                const a = this.arches[i], reach = a.reach + margin + 1;
                if (Math.abs(x - a.x) < reach && Math.abs(z - a.z) < reach && a.covers(x, z, margin)) {
                    return a;
                }
            }
            return null;
        }
        /** Does rock stand here at the height of a body, margin metres around it? Free in the way through. */
        near(x, z, margin) {
            const a = this.at(x, z, Math.max(0, margin) + 1);
            if (!a) {
                return false;
            }
            const y = this.ground(x, z);
            return a.field(x, y + 0.4, z) < margin || a.field(x, y + 1.5, z) < margin;
        }
        /** Top of the rock under feet at height y where it is flat enough to stand on, or null. */
        floorAt(x, z, y) {
            const a = this.at(x, z, 0);
            if (!a || y < a.y + a.low) {
                return null;
            }
            const h = a.heightAt(x, z);
            if (h === null || y < h - STEP) {
                return null;
            }
            const e = 0.25, gx = a.field(x + e, h, z) - a.field(x - e, h, z), gy = a.field(x, h + e, z) - a.field(x, h - e, z), gz = a.field(x, h, z + e) - a.field(x, h, z - e);
            return gy > 0.62 * Math.hypot(gx, gy, gz) ? h : null;
        }
        /** Pushes a body of a radius and height, feet at y, out of the rock. */
        resolve(x, z, y, radius, tall) {
            const a = this.at(x, z, radius + 0.5);
            if (!a || y > a.y + a.top || this.floorAt(x, z, y) !== null) {
                return { x: x, z: z };
            }
            for (let pass = 0; pass < 4; pass++) {
                let moved = false;
                for (let k = 0; k < 3; k++) {
                    const h = y + mix(0.45, Math.max(0.5, (tall || 1.7) - 0.15), k / 2), d = a.field(x, h, z);
                    if (d >= radius) {
                        continue;
                    }
                    const e = 0.15, gx = a.field(x + e, h, z) - a.field(x - e, h, z), gz = a.field(x, h, z + e) - a.field(x, h, z - e), l = Math.hypot(gx, gz);
                    if (l < 0.02) {
                        continue;
                    }
                    const push = Math.min(0.5, radius - d);
                    x += gx / l * push; z += gz / l * push; moved = true;
                }
                if (!moved) {
                    break;
                }
            }
            return { x: x, z: z };
        }
        /** Free way of a ray in metres, at most limit. */
        sight(x, y, z, dx, dy, dz, limit) {
            const a = this.at(x, z, limit);
            if (!a) {
                return limit;
            }
            for (let s = 0.3; s < limit;) {
                const d = a.field(x + dx * s, y + dy * s, z + dz * s) - 0.22;
                if (d < 0) {
                    return Math.max(0.3, s - 0.15);
                }
                s += Math.max(0.15, d * 0.6);
            }
            return limit;
        }
        /** Takes away arches that would stand in something built before they existed. */
        giveWay(built, margin) {
            this.arches = this.arches.filter(function (a) {
                const blocked = built.some(function (b) {
                    return a.covers(b.x, b.z, margin);
                });
                if (blocked && a.mesh) {
                    a.mesh.visible = false;
                }
                return !blocked;
            });
        }
    }

    /* The rock surface takes the size of its larger pattern from the scale of a mesh. */
    const SCALE = 5, FAR = 220;
    /**
     * options: { places: [{ model, x, z, turn }], models (ModelStore), ground(x, z),
     * rockMaterial } - returns a RockArchField with .group.
     */
    /** options: { world (see plan), rockMaterial } - returns a RockArchField with .group. */
    function create(THREE, options) {
        const group = new THREE.Group(), field = new RockArchField(options.places.map(function (place) {
            const shape = options.models.shape(place.model), at = shape.attributes.position;
            const arch = new RockArch({ x: place.x, z: place.z, turn: place.turn, y: options.ground(place.x, place.z), solid: new MeshSolid(at.array, shape.index && shape.index.array, CELL) });
            arch.far = InselAdventure.FarShapes.of(THREE, shape).clone().scale(1 / SCALE, 1 / SCALE, 1 / SCALE);
            arch.near = shape.scale(1 / SCALE, 1 / SCALE, 1 / SCALE);
            return arch;
        }), options.ground);
        field.group = group;
        options.rockMaterial.vertexColors = true;
        field.arches.forEach(function (arch) {
            arch.mesh = new THREE.Mesh(arch.far, options.rockMaterial);
            arch.mesh.scale.setScalar(SCALE);
            arch.mesh.position.set(arch.x, arch.y, arch.z);
            arch.mesh.rotation.y = -arch.turn;
            arch.mesh.castShadow = arch.mesh.receiveShadow = true;
            group.add(arch.mesh);
        });
        /** Choose the detail for a viewer at (x, z). */
        field.look = function (x, z) {
            field.arches.forEach(function (a) {
                a.mesh.geometry = Math.hypot(a.x - x, a.z - z) > FAR ? a.far : a.near;
            });
        };
        return field;
    }

    const api = { RockArch: RockArch, RockArchField: RockArchField, create: create, CELL: CELL };
    InselAdventure.RockArches = api;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
