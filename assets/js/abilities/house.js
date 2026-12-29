/**
 * Insel Adventure - an ability of its own file: a building one goes into, with a floor above
 * the slope, walls with a door, and a roof one can stand on. The houses put together piece
 * by piece (building-mode.js) are something else.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const Ability = InselAdventure.Ability, f = InselAdventure.fields;

    /**
     * Its model needs the parts "foot", which reaches down to the lowest ground, "ramp", which
     * leads from the door down to the ground, and "roof", which fades while one is inside.
     */
    class House extends Ability {
        static fields = {
            width: f.metres(2, 30), depth: f.metres(2, 30),        // from wall to wall; the door is in the middle of the front
            wall: f.metres(1, 10), door: f.metres(0.8, 5), roof: f.metres(0, 10),   // height of the walls, width of the door, height of the roof above the walls
            floor: f.metres(0, 2),       // top of the floor in the model
            above: f.metres(0, 2),       // so far the floor is above the highest ground
            ramp: f.metres(0.5, 5),      // length of the ramp in the model
            /* Sleeping inside: hunger, thirst, stamina and health per hour. */
            sleep: f.group({ hunger: f.number(0, 20), thirst: f.number(0, 20), stamina: f.number(0, 100), health: f.number(0, 20) })
        };
        /* prompt: with E; sleep: for the choice with G; sleeping: while one does; wake: after one died near it; onMap: beside its sign. */
        static texts = ["prompt", "sleep", "sleeping", "wake", "onMap"];
        /** Height of the floor in the world. */
        floorY = 0;
        fade = 1;
        /** Materials of this roof alone, so that each fades by itself. @type {any[]} */
        roofs = [];
        get size() {
            return Math.max(this.settings.width, this.settings.depth);
        }
        stands() {
            const own = this.settings, groundH = this.game.groundH;
            let high = -Infinity, low = Infinity;
            for (let i = -2; i <= 2; i++) {
                for (let k = -2; k <= 2; k++) {
                    const at = this.toWorld(i * own.width / 4, k * own.depth / 4), ground = groundH(at.x, at.z);
                    high = Math.max(high, ground);
                    low = Math.min(low, ground);
                }
            }
            this.floorY = high + own.above;
            return { y: this.floorY - own.floor, foot: this.floorY - low };
        }
        shaped() {
            const e = this.entity, own = this.settings, foot = this.toWorld(0, own.depth / 2 + own.ramp), ramp = e.part("ramp"), drop = Math.max(0.12, this.floorY - this.game.groundH(foot.x, foot.z));
            ramp.rotation.x = Math.atan2(drop, own.ramp);
            ramp.scale.z = Math.hypot(drop, own.ramp) / own.ramp;
            const roofs = new Map();
            e.part("roof").traverse(function (/** @type {any} */ o) {
                if (!o.isMesh) {
                    return;
                }
                if (!roofs.has(o.material)) {
                    roofs.set(o.material, Object.assign(o.material.clone(), { transparent: true }));
                }
                o.material = roofs.get(o.material);
                o.renderOrder = 1;
            });
            this.roofs = Array.from(roofs.values());
        }
        /** The roof fades while the player is inside, so the camera stays clear. @param {number} dt */
        update(dt) {
            const self = this, target = House.around(this.entity.world) === this ? 0.16 : 1;
            if (Math.abs(this.fade - target) <= 0.01) {
                return;
            }
            this.fade += (target - this.fade) * Math.min(1, dt * 7);
            this.roofs.forEach(function (material) {
                material.opacity = self.fade;
                material.depthWrite = self.fade > 0.6;
            });
        }
        /** From the world to its own directions, x along the front, z towards the door. @param {number} x @param {number} z */
        toLocal(x, z) {
            const e = this.entity, dx = x - e.x, dz = z - e.z, c = Math.cos(e.rot), s = Math.sin(e.rot);
            return { x: dx * c - dz * s, z: dx * s + dz * c };
        }
        /** @param {number} x @param {number} z */
        toWorld(x, z) {
            const e = this.entity, c = Math.cos(e.rot), s = Math.sin(e.rot);
            return { x: e.x + x * c + z * s, z: e.z - x * s + z * c };
        }
        /** Between its walls, or up to pad metres outside of them? @param {number} x @param {number} z @param {number} pad */
        covers(x, z, pad) {
            const at = this.toLocal(x, z);
            return Math.abs(at.x) < this.settings.width / 2 + pad && Math.abs(at.z) < this.settings.depth / 2 + pad;
        }
        /** Height from which one is on the roof and not inside. */
        get top() {
            return this.floorY + this.settings.wall - 0.3;
        }
        /** What keeps the rain off. */
        dryBox() {
            const e = this.entity, own = this.settings;
            return { x: e.x, z: e.z, rot: e.rot, w: own.width / 2 + 0.5, d: own.depth / 2 + 0.5, top: this.floorY + own.wall + own.roof };
        }
        /** What one stands on there: the floor inside, higher up the roof; -Infinity beside it. @param {number} x @param {number} z @param {number} y */
        groundAt(x, z, y) {
            if (!this.covers(x, z, 0.5)) {
                return -Infinity;
            }
            const own = this.settings, half = own.depth / 2 + 0.6;
            const roof = this.floorY + own.wall + 0.21 + (1 - Math.min(Math.abs(this.toLocal(x, z).z), half) / half) * own.roof;
            return y > roof - 0.7 ? roof : this.floorY;
        }
        /** Keeps somebody at this height out of the walls. @param {{ x: number, z: number }} from @param {number} y */
        pushOut(from, y) {
            const own = this.settings, e = this.entity;
            if (y > this.top || Math.hypot(from.x - e.x, from.z - e.z) > this.size * 0.85 + 2) {
                return from;
            }
            let at = this.toLocal(from.x, from.z);
            const w = own.width / 2, d = own.depth / 2, door = own.door / 2;
            let moved = false;
            [[-w, -d, w, -d], [-w, -d, -w, d], [w, -d, w, d], [-w, d, -door, d], [door, d, w, d]].forEach(function (wall) {
                const [x0, z0, x1, z1] = /** @type {[number, number, number, number]} */ (wall), vx = x1 - x0, vz = z1 - z0;
                const t = Math.min(1, Math.max(0, ((at.x - x0) * vx + (at.z - z0) * vz) / (vx * vx + vz * vz)));
                const cx = x0 + vx * t, cz = z0 + vz * t;
                let dx = at.x - cx, dz = at.z - cz, away = Math.hypot(dx, dz);
                const least = 0.52;
                if (away >= least) {
                    return;
                }
                if (away < 0.001) {
                    dx = 0; dz = 1; away = 1;
                }
                at = { x: cx + dx / away * least, z: cz + dz / away * least };
                moved = true;
            });
            return moved ? this.toWorld(at.x, at.z) : from;
        }

        /** All of them. @param {any} world @returns {House[]} */
        static all(world) {
            return world.with(House).map(function (/** @type {any} */ e) {
                return e.get(House);
            });
        }
        /** The one the player is in, or null. @param {any} world @returns {House | null} */
        static around(world) {
            const S = world.game.S;
            return House.all(world).find(function (house) {
                return S.py < house.top && house.covers(S.px, S.pz, 0.2);
            }) || null;
        }
        /** The one the player can sleep in from here, or null. @param {any} world @returns {House | null} */
        static near(world) {
            const S = world.game.S;
            return House.all(world).find(function (house) {
                return house.covers(S.px, S.pz, 0.6) || Math.hypot(house.entity.x - S.px, house.entity.z - S.pz) < house.size * 0.72;
            }) || null;
        }
        /** The highest floor or roof there, -Infinity without one. @param {any} world @param {number} x @param {number} z @param {number} y */
        static groundAt(world, x, z, y) {
            return House.all(world).reduce(function (best, house) {
                return Math.max(best, house.groundAt(x, z, y));
            }, -Infinity);
        }
        /** Keeps the player out of all walls. @param {any} world @param {number} x @param {number} z */
        static pushOut(world, x, z) {
            return House.all(world).reduce(function (at, house) {
                return house.pushOut(at, world.game.S.py);
            }, { x: x, z: z });
        }
    }

    InselAdventure.Abilities.House = House;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = House;
    }
})(typeof window !== "undefined" ? window : globalThis);
