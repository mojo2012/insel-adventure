/**
 * Insel Adventure - the places worth finding, on the island.
 *
 * Makes a Site (sites/) of every place in data/world.js, on its spot from assets/islands/home/spots.js, and says what
 * has to stay free for them (abilities/site-room.js) and for the ledge along the great sea cliff. The ground under them is
 * painted. Works on a TerrainModel, without DOM or Three.js.
 *
 * Late places came to the island after games had been saved on it. What grows and lies about is numbered in the
 * order it was planted, so they are kept free only after planting, by site-clearing.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.world)) {
        require("./data/world.js");
    }
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");   // brings the classes of all places along
    }
    const Sites = InselAdventure.Sites, { OpenSea } = InselAdventure.SiteAbilities;
    const WORLD = InselAdventure.GameData.world, CLIFF = WORLD.cliff;   // a is the way along the cliff in metres

    class TerrainPlaces {
        constructor(model) {
            this.model = model;
            this.cliff = this.shore(CLIFF.direction);
            const { spots } = InselAdventure.GameData;
            /** Every place, a Site each. @type {any[]} */
            this.list = Sites.named(WORLD.places).map(function (/** @type {any} */ { id, Kind, entry }) {
                const spot = spots[id];
                if (!spot) {
                    throw new Error("spots.js: the place \"" + id + "\" of data/world.js has no spot there");
                }
                return new Kind(id, { ...spot, h: spot.h - model.seaLevel }, entry);
            });
        }

        /** The coast around a direction, to measure along it. */
        shore(theta) {
            return { theta: theta, radius: this.model.coastRadius(theta) };
        }
        /** Point by way a along the coast and distance s from the sea. */
        coastPoint(frame, a, s) {
            const theta = frame.theta + a / frame.radius, r = this.model.coastRadius(theta) - s;
            return { x: Math.cos(theta) * r, z: Math.sin(theta) * r, theta: theta };
        }
        along(frame, theta) {
            const d = theta - frame.theta;
            return Math.atan2(Math.sin(d), Math.cos(d)) * frame.radius;
        }

        find(kind) {
            return this.list.filter(function (p) {
                return p.kind === kind;
            });
        }
        /** All that can do this, in the order of data/world.js. @param {any} Skill @returns {any[]} */
        able(Skill) {
            return this.list.filter(function (p) {
                return p.has(Skill);
            });
        }

        /** From now on the late places are kept free as well. */
        open() {
            this.opened = true;
        }
        /** On one of the late places? */
        late(x, z, margin) {
            for (const p of this.list) {
                if (p.late && this.taken(p, x, z, margin || 0)) {
                    return true;
                }
            }
            return false;
        }

        /** Water kept free of rocks: around the wreck, the piers and the cliff view. */
        seaFree(x, z, r) {
            return this.able(OpenSea).every(function (p) {
                return p.get(OpenSea).allows(x, z, r);
            });
        }
        /** The strip along the foot of the upper cliff wall, where rock has come down. */
        cliffFoot(x, z) {
            const theta = Math.atan2(z, x), a = this.along(this.cliff, theta);
            if (a < -CLIFF.half - 80 || a > CLIFF.half + CLIFF.up + 5) {
                return false;
            }
            const s = this.model.coastRadius(theta) - Math.hypot(x, z);
            return s > 17 && s < 33;
        }
        /** Does this place need the spot? */
        taken(p, x, z, margin) {
            if (p.entry.spots) {
                /* Palms may stand between the huts. */
                const at = p.toLocal(x, z);
                return p.entry.spots.some(function (s) {
                    return Math.hypot(at.x - s[0], at.z - s[1]) < s[2] + margin;
                });
            }
            for (const a of p.abilities) {
                if (a.takes && a.takes(x, z, margin)) {
                    return true;
                }
            }
            return false;
        }
        /** True where nothing may grow or lie about. */
        reserved(x, z, margin) {
            for (let i = 0; i < this.list.length; i++) {
                if (this.list[i].late && !this.opened) {
                    continue;
                }
                if (this.taken(this.list[i], x, z, margin || 0)) {
                    return true;
                }
            }
            /* The ledge stays free to walk on. */
            const theta = Math.atan2(z, x), a = this.along(this.cliff, theta);
            if (a > -CLIFF.half - CLIFF.down && a < CLIFF.half + CLIFF.up) {
                const s = this.model.coastRadius(theta) - Math.hypot(x, z);
                if (s < 34) {
                    return true;
                }
            }
            return false;
        }
    }

    InselAdventure.TerrainPlaces = TerrainPlaces;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { TerrainPlaces: TerrainPlaces };
    }
})(typeof window !== "undefined" ? window : globalThis);
