/**
 * Insel Adventure - log bridges over the rivers.
 *
 * LogBridge is one bridge: where it crosses, how high its deck is at every
 * spot, what it means for whoever stands on or under it. Mesh and walking
 * read the same numbers. It needs no Three.js; mesh() builds the timber.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp;

    const WIDTH = 2.4, STEP = 0.8, THICK = 0.5;   // metres: deck, step one can take, poles and beams
    const DEEP = 0.3;                             // metres of water a bridge leads over

    class LogBridge {
    /** a, b: ends { x, z, y } on dry ground; rise: how much the middle arches. */
        constructor(a, b, rise) {
            this.a = a; this.b = b; this.rise = rise;
            this.length = Math.hypot(b.x - a.x, b.z - a.z);
            this.dx = (b.x - a.x) / this.length; this.dz = (b.z - a.z) / this.length;
        }
        /** Along the bridge and sideways from its middle line. */
        local(x, z) {
            const ox = x - this.a.x, oz = z - this.a.z;
            return { s: ox * this.dx + oz * this.dz, side: ox * this.dz - oz * this.dx };
        }
        /** Height of the deck s metres from the first end. */
        top(s) {
            const t = clamp(s / this.length, 0, 1), u = 2 * t - 1;
            return mix(this.a.y, this.b.y, t) + this.rise * (1 - u * u * u * u);
        }
        near(x, z, margin) {
            const p = this.local(x, z);
            return p.s > -margin && p.s < this.length + margin && Math.abs(p.side) < WIDTH / 2 + margin;
        }
        /** Deck under feet at height y, or null beside or below the bridge. */
        floorAt(x, z, y) {
            const p = this.local(x, z);
            if (p.s < 0 || p.s > this.length || Math.abs(p.side) > WIDTH / 2 + 0.1) {
                return null;
            }
            const top = this.top(p.s);
            return y >= top - STEP ? top : null;
        }
        /** Keep a body of this height out where it does not fit below the deck. */
        resolve(x, z, y, radius, height) {
            const p = this.local(x, z), reach = WIDTH / 2 + radius;
            if (p.s < 0 || p.s > this.length || Math.abs(p.side) >= reach) {
                return { x: x, z: z };
            }
            const top = this.top(p.s);
            if (y >= top - STEP || y + height < top - THICK) {
                return { x: x, z: z };
            }
            const push = (p.side < 0 ? -reach : reach) - p.side;
            return { x: x + this.dz * push, z: z - this.dx * push };
        }
        /**
         * Shortest good crossing near a spot, or null. world: ground(x, z),
         * water(x, z) surface height or null where it is dry, free(x, z).
         * dirX, dirZ: roughly the way it should lead.
         */
        static plan(at, dirX, dirZ, world) {
            let best = null;
            const wanted = Math.atan2(dirX, dirZ);
            for (let ox = -28; ox <= 28; ox += 4) {
                for (let oz = -28; oz <= 28; oz += 4) {
                    const x = at.x + ox, z = at.z + oz;
                    const level = world.water(x, z);
                    /* Where a ford is only a film of water nobody needs a bridge. */
                    if (level === null || level - world.ground(x, z) < DEEP) {
                        continue;
                    }
                    for (let k = -6; k <= 6; k++) {
                        const ang = wanted + k * Math.PI / 24, dx = Math.sin(ang), dz = Math.cos(ang);
                        const /** @type {any} */ a = LogBridge.bank(x, z, -dx, -dz, world), b = a && LogBridge.bank(x, z, dx, dz, world);
                        if (!b) {
                            continue;
                        }
                        const cost = Math.hypot(b.x - a.x, b.z - a.z) + Math.hypot(ox, oz) * 0.35 + Math.abs(k) * 0.5 + Math.abs(b.y - a.y) * 3;
                        if (!best || cost < best.cost) {
                            best = { cost: cost, a: a, b: b };
                        }
                    }
                }
            }
            return best && LogBridge.over(best.a, best.b, world);
        }
        /** First dry, free ground in a direction: { x, z, y } or null. */
        static bank(x, z, dx, dz, world) {
            for (let d = 1; d < 42; d++) {
                let px = x + dx * d, pz = z + dz * d;
                if (world.water(px, pz) !== null || world.water(px + dx * 2, pz + dz * 2) !== null) {
                    continue;
                }
                /* A spit or islet in the river is no bank. */
                let on;
                for (on = 4; on <= 14; on += 2) {
                    if (world.water(px + dx * on, pz + dz * on) !== null) {
                        break;
                    }
                }
                if (on <= 14) {
                    continue;
                }
                px += dx * 2; pz += dz * 2;
                return world.free(px, pz) && world.free(px + dx * 2, pz + dz * 2) ? { x: px, z: pz, y: world.ground(px, pz) + 0.05 } : null;
            }
            return null;
        }
        /** Bridge between two ends, arched until the water and the ground are clear of it. */
        static over(a, b, world) {
            const bridge = new LogBridge(a, b, 0);
            let rise = 0.35;
            for (let i = 1; i < 40; i++) {
                const t = i / 40, s = t * bridge.length, u = 2 * t - 1, x = a.x + bridge.dx * s, z = a.z + bridge.dz * s;
                const water = world.water(x, z);
                let need = world.ground(x, z) + 0.12;
                /* Swimmers pass below the middle; near the ends it may lie lower. */
                if (water !== null) {
                    need = Math.max(need, water + (Math.abs(u) < 0.55 ? 1.05 : 0.3));
                }
                rise = Math.max(rise, (need - bridge.top(s)) / (1 - u * u * u * u));
            }
            bridge.rise = rise;
            return bridge;
        }
    }
    LogBridge.WIDTH = WIDTH;

    /**
     * Round poles side by side on two beams, carried by posts in the river.
     * shapes: skin and ends of a log one metre high and thick (assets/models/parts);
     * bark and cut: their materials; ground(x, z).
     */
    function mesh(THREE, bridge, shapes, bark, cut, ground) {
        const random = InselAdventure.SeededRandom.source(Math.round(bridge.a.x * 31 + bridge.a.z)), logs = [];
        let i, side;
        const acrossX = bridge.dz, acrossZ = -bridge.dx, L = bridge.length;
        function point(s, off, down) {
            return new THREE.Vector3(bridge.a.x + bridge.dx * s + acrossX * off, bridge.top(s) - down, bridge.a.z + bridge.dz * s + acrossZ * off);
        }
        function log(from, to, r, shade) {
            logs.push({ from: from, to: to, r: r, shade: shade });
        }
        const count = Math.round(L / 0.25), beams = Math.max(3, Math.round(L / 1.6)), piers = Math.max(1, Math.round(L / 5));
        for (i = 0; i <= count; i++) {
            const s = i / count * L, r = 0.118 + random() * 0.02, half = WIDTH / 2 + random() * 0.14, skew = (random() - 0.5) * 0.05;
            log(point(s + skew, -half, r), point(s - skew, half, r), r, 0.78 + random() * 0.36);
        }
        for (side = -1; side <= 1; side += 2) {
            for (i = 0; i < beams; i++) {
                log(point(i / beams * L - 0.12, side * 0.82, 0.38), point((i + 1) / beams * L + 0.12, side * 0.82, 0.38), 0.15, 0.72);
            }
            for (i = 1; i < piers + 1; i++) {
                const at = point(i / (piers + 1) * L, side * 0.98, 0.46), foot = at.clone();
                foot.x += acrossX * side * 0.22; foot.z += acrossZ * side * 0.22; foot.y = ground(foot.x, foot.z) - 0.6;
                if (at.y - foot.y > 0.7) {
                    log(foot, at, 0.13, 0.62);
                }
            }
        }
        for (i = 1; i < piers + 1; i++) {
            log(point(i / (piers + 1) * L, -1.25, 0.60), point(i / (piers + 1) * L, 1.25, 0.60), 0.12, 0.68);
        }
        const timber = new THREE.InstancedMesh(shapes.skin, bark, logs.length), ends = new THREE.InstancedMesh(shapes.ends, cut, logs.length);
        const up = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3(), turn = new THREE.Quaternion(), roll = new THREE.Quaternion(), matrix = new THREE.Matrix4(), tint = new THREE.Color();
        logs.forEach(function (l, n) {
            along.subVectors(l.to, l.from);
            const length = along.length();
            turn.setFromUnitVectors(up, along.normalize()).multiply(roll.setFromAxisAngle(up, random() * 6.28));
            timber.setMatrixAt(n, matrix.compose(l.from.clone().add(l.to).multiplyScalar(0.5), turn, new THREE.Vector3(l.r, length, l.r)));
            timber.setColorAt(n, tint.setRGB(l.shade, l.shade * 0.94, l.shade * 0.86));
        });
        ends.instanceMatrix = timber.instanceMatrix;
        ends.instanceColor = timber.instanceColor;
        return [timber, ends].reduce(function (group, part) {
            part.castShadow = part.receiveShadow = true;
            part.computeBoundingSphere();
            return group.add(part);
        }, new THREE.Group());
    }

    InselAdventure.LogBridge = LogBridge;
    InselAdventure.LogBridgeMesh = mesh;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = LogBridge;
    }
})(typeof window !== "undefined" ? window : globalThis);
