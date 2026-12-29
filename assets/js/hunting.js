/**
 * Insel Adventure - hunting.
 *
 * How a thrown or shot weapon flies, which animal somebody means and how herds recover, with
 * the numbers of data/hunting.js. What a hit does to an animal is in its abilities (animal.js).
 * Free of DOM and Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.hunting)) {
        require("./data/hunting.js");
    }
    const HUNTING = InselAdventure.GameData.hunting;

    class Hunt {
        constructor() {
            /** @type {Record<string, any>} */ this.taken;
            this.reset();
        }
        /** Taken animals: herd key -> { count, until }. */
        reset() {
            this.taken = {};
        }
        /** The animal somebody looks at: inside the cone and in reach, or null. */
        static pick(from, face, /** @type {number} */ reach, animals) {
            let best = null, least = Infinity;
            animals.forEach(function (a) {
                if (a.dead) {
                    return;
                }
                const dx = a.x - from.x, dz = a.z - from.z, d = Math.hypot(dx, dz);
                if (d > reach || d < 0.6 || Math.abs((a.y || 0) - from.y) > 9) {
                    return;
                }
                const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - face), Math.cos(Math.atan2(dx, dz) - face)));
                if (off > 0.45) {
                    return;
                }
                const score = d + off * 22;
                if (score < least) {
                    least = score; best = a;
                }
            });
            return best;
        }
        /** One step of a flying weapon { x, y, z, vx, vy, vz }. */
        static fly(p, dt) {
            p.vy -= HUNTING.gravity * dt;
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
            return p;
        }

        take(key, now) {
            this.prune(now);
            const t = this.taken[key] || (this.taken[key] = { count: 0, until: 0 });
            t.count++; t.until = now + HUNTING.backHours;
        }
        /** Animals missing from a herd. */
        missing(key, now) {
            const t = this.taken[key]; return t && t.until > now ? t.count : 0;
        }
        prune(now) {
            Object.keys(this.taken).forEach((k) => {
                if (this.taken[k].until <= now) {
                    delete this.taken[k];
                }
            });
        }
        serialize() {
            return Object.keys(this.taken).map((k) => {
                return [k, this.taken[k].count, Math.round(this.taken[k].until * 10) / 10];
            });
        }
        restore(list, now) {
            this.reset();
            (Array.isArray(list) ? list : []).slice(0, 500).forEach((e) => {
                if (!Array.isArray(e) || typeof e[0] !== "string" || !(e[1] > 0) || !(e[2] > now)) {
                    return;
                }
                this.taken[e[0]] = { count: Math.min(20, Math.floor(e[1])), until: Math.min(e[2], now + HUNTING.backHours) };
            });
        }
    }

    InselAdventure.Hunt = Hunt;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Hunt;
    }
})(typeof window !== "undefined" ? window : globalThis);
