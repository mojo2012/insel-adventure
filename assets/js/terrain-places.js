/**
 * Insel Adventure - sites of the places worth finding.
 *
 * Chooses where the places of data/world.js lie, lets each shape its ground
 * (sites/, abilities/site-ground.js) and makes the great sea cliff with a
 * ledge to walk along. Works on a TerrainModel,
 * without DOM or Three.js. Distances are metres and do not scale with the
 * island: a door is as high on a small island as on a large one.
 *
 * Site frame: u points out of the hillside (or out to sea), v to its left.
 *
 * Late sites came to the island after games had been saved on it. What grows
 * and lies about is numbered in the order it was planted, so late sites are
 * shaped and kept free only after planting, by site-clearing.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.world)) {
        require("./data/world.js");
    }
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");   // brings the classes of all places along
    }
    const Sites = InselAdventure.Sites, { ManyForms, ShapesGround, OpenSea } = InselAdventure.SiteAbilities;
    const WORLD = InselAdventure.GameData.world, CLIFF = WORLD.cliff;   // a is the way along the cliff in metres

    /** Height of the ledge along the cliff. */
    function ledgeAt(a) {
        const wave = 0.7 * Math.sin(a * 0.05) + 0.4 * Math.sin(a * 0.13 + 1);
        if (a > CLIFF.half) {
            return mix(CLIFF.ledge, CLIFF.top, clamp((a - CLIFF.half) / CLIFF.up, 0, 1)) + wave * smooth(CLIFF.half + 40, CLIFF.half, a);
        }
        if (a < -CLIFF.half) {
            return mix(CLIFF.ledge, 1.6, clamp((-CLIFF.half - a) / CLIFF.down, 0, 1)) + wave * smooth(-CLIFF.half - 40, -CLIFF.half, a);
        }
        return CLIFF.ledge + wave;
    }

    function facingSea(theta) {
        return Math.atan2(Math.cos(theta), Math.sin(theta));
    }

    /* How the spot of a place is found: site(places, entry of data/world.js, how many of its
       kind there are already) gives { x, z, out: where it faces, h: height }. */
    const SITES = {
        ledge: function (places, entry) {
            const p = places.coastPoint(places.cliff, entry.along, entry.inland);
            return { x: p.x, z: p.z, out: facingSea(p.theta), h: ledgeAt(entry.along) };
        },
        shore: function (places, entry) {
            const p = places.coastPoint(places.shore(entry.from === "start" ? places.start() : entry.direction), entry.along || 0, entry.inland);
            return { x: p.x, z: p.z, out: facingSea(p.theta), h: entry.height };
        },
        /** Facing the middle of the island. */
        sight: function (places, entry) {
            const p = places.model.landmarks.find(function (sight) {
                return sight.id === entry.sight;
            });
            return { x: p.x, z: p.z, out: Math.atan2(-p.x, -p.z), h: places.level(p.x, p.z, 30) };
        },
        ridge: function (places, entry) {
            const p = places.ridge(entry.at[0], entry.at[1], entry.search);
            return { x: p.x, z: p.z, out: p.out, h: places.level(p.x, p.z, 12) + 1 };
        },
        hillside: function (places, entry) {
            return places.hillside(entry.at[0], entry.at[1], entry.search);
        },
        mountainFoot: function (places, entry) {
            return places.mountainFoot(entry.at[0], entry.at[1], entry.search);
        },
        beside: function (places, entry) {
            const p = places.find(entry.place)[0];
            return { x: p.x, z: p.z, out: p.rot, h: p.h };
        },
        plan: function (places, entry, count) {
            const at = places.model.place(entry.at[0], entry.at[1]), x = at[0], z = at[1];
            const many = Sites.settings(entry.kind, ManyForms);
            const out = entry.turn != null ? entry.turn : many && many.forms[entry.form].points ? places.toNearestGoal(x, z) : count * 2.4;
            return { x: x, z: z, out: out, h: places.model.carvedHeightAt(x, z) };
        },
        /** On the lonely rock off the starting beach, see plan() in sea-rocks.js. */
        offshore: function (places, entry) {
            const theta = places.start() - entry.aside, r = places.model.coastRadius(theta) + entry.out, facing = facingSea(theta) + entry.yaw;
            return { x: Math.cos(theta) * r - Math.cos(facing) * entry.away, z: Math.sin(theta) * r + Math.sin(facing) * entry.away, out: facing, h: 0 };
        }
    };

    class TerrainPlaces {
        constructor(model) {
            /** @type {any[]} */ this.goals;
            this.model = model;
            /** Every place, a Site each. @type {any[]} */
            this.list = [];
            this.settled = false;   // true once the island under the places is final
            this.cliff = this.shore(CLIFF.direction);
            /** Those that were there from the start and shape the ground: { place, abilities, range }. @type {any[]} */
            this.shaping = [];
            this.plan();
        }

        /** The coast around a direction, to measure along it. */
        shore(theta) {
            return { theta: theta, radius: this.model.coastRadius(theta) };
        }
        start() {
            return Math.atan2(this.model.spawn.z, this.model.spawn.x);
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

        add(kind, x, z, out, h, extra) {
            const place = Object.assign({ kind: kind, x: x, z: z, ux: Math.sin(out), uz: Math.cos(out), rot: out, h: h, clear: 14 }, extra);
            this.list.push(place);
            return place;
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

        plan() {
            const self = this, found = this.model.painted && InselAdventure.GameData.spots || {};
            this.goals = [];
            Sites.named(WORLD.places).forEach(function (/** @type {any} */ one) {
                const entry = one.entry, drawn = found[one.id], spot = drawn && { ...drawn, h: drawn.h - self.model.seaLevel };
                const place = new one.Kind(one.id, spot || SITES[entry.site](self, entry, self.find(entry.kind).length), entry);
                self.list.push(place);
                /* The painted ground is already as this place needs it. */
                place.inGround = !!spot;
                if (place.has(ShapesGround) && !place.late) {
                    self.shaping.push(self.shaper(place));
                }
                if (entry.goal) {
                    self.goals.push(place);
                }
            });
        }
        /** What a place does to the ground, and how far around it. @param {any} place */
        shaper(place) {
            const abilities = place.abilities.filter(function (/** @type {any} */ a) {
                return a instanceof ShapesGround;
            });
            return { place: place, abilities: abilities, range: Math.max.apply(null, abilities.map(function (/** @type {any} */ a) {
                return a.range;
            })) };
        }
        /** Pointers show the way to the nearest temple. */
        toNearestGoal(x, z) {
            const goal = this.goals.slice().sort(function (a, b) {
                return Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z);
            })[0];
            return Math.atan2(goal.x - x, goal.z - z);
        }
        level(x, z, r) {
            let sum = 0;
            for (let i = 0; i < 12; i++) {
                sum += this.model.carvedHeightAt(x + Math.cos(i * 0.5236) * r, z + Math.sin(i * 0.5236) * r);
            }
            return sum / 12;
        }
        /** Highest spot nearby that is not the authored summit, looking downhill. */
        ridge(px, pz, range) {
            const model = this.model, at = model.place(px, pz);
            /** @type {any} */
            let best = null;
            const scale = Math.min(1, model.config.scale);
            for (let i = 0; i < 90; i++) {
                const a = i * 2.4, r = Math.sqrt(i / 90) * range * scale, x = at[0] + Math.cos(a) * r, z = at[1] + Math.sin(a) * r;
                if (Math.hypot(x - model.peaks[0].x, z - model.peaks[0].z) < 150 * scale || this.wet(x, z, 60)) {
                    continue;
                }
                const h = model.carvedHeightAt(x, z);
                if (!best || h > best.h) {
                    best = { x: x, z: z, h: h };
                }
            }
            best = best || { x: at[0], z: at[1] };
            const g = this.gradient(best.x, best.z, 60);
            best.out = Math.atan2(-g.x, -g.z);
            return best;
        }
        gradient(x, z, e) {
            const m = this.model;
            return { x: (m.carvedHeightAt(x + e, z) - m.carvedHeightAt(x - e, z)) / (2 * e), z: (m.carvedHeightAt(x, z + e) - m.carvedHeightAt(x, z - e)) / (2 * e) };
        }
        wet(x, z, margin) {
            const river = this.model.riverInfo(x, z);
            return this.model.inLake(x, z, margin) || (river && river.dist < margin * 0.7) || this.model.coastDistance(x, z) > 0.95;
        }
        /** The trail grid does not exist yet while the sites are chosen. */
        trailDistance(x, z) {
            let best = 1e9;
            this.model.trails.forEach(function (trail) {
                for (let i = 0; i + 1 < trail.length; i++) {
                    const a = trail[i], bx = trail[i + 1][0] - a[0], bz = trail[i + 1][1] - a[1];
                    const t = clamp(((x - a[0]) * bx + (z - a[1]) * bz) / (bx * bx + bz * bz || 1), 0, 1);
                    best = Math.min(best, Math.hypot(x - a[0] - bx * t, z - a[1] - bz * t));
                }
            });
            return best;
        }
        /** Foot of a mountain with room for a mine behind and a settlement before it. */
        mountainFoot(px, pz, range) {
            const model = this.model, at = model.place(px, pz);
            let best = null;
            const scale = Math.min(1, model.config.scale);
            for (let i = 0; i < 40; i++) {
                const a = i * 2.4, r = Math.sqrt(i / 40) * range * scale, x = at[0] + Math.cos(a) * r, z = at[1] + Math.sin(a) * r;
                const g = this.gradient(x, z, 30), steep = Math.hypot(g.x, g.z), here = model.carvedHeightAt(x, z);
                if (steep < 0.03) {
                    continue;
                }
                const ox = -g.x / steep, oz = -g.z / steep;
                let back = 0, front = 0;
                for (let k = 1; k <= 4; k++) {
                    back += Math.min(30, model.carvedHeightAt(x - ox * k * 20, z - oz * k * 20) - here) / 4;
                    for (let side = -1; side <= 1; side++) {
                        front += Math.abs(model.carvedHeightAt(x + ox * k * 22 + oz * side * 26, z + oz * k * 22 - ox * side * 26) - here) / 12;
                    }
                }
                const score = back - front * 3 - r * 0.02 / scale - (this.wet(x + ox * 50, z + oz * 50, 60) ? 30 : 0);
                if (!best || score > best.score) {
                    best = { x: x, z: z, out: Math.atan2(ox, oz), h: here, score: score };
                }
            }
            return best || { x: at[0], z: at[1], out: 0, h: model.carvedHeightAt(at[0], at[1]) };
        }
        /** Steep, dry spot near a point of the plan for a hole in the ground. */
        hillside(px, pz, range) {
            const model = this.model, at = model.place(px, pz);
            let best = null;
            const scale = Math.min(1, model.config.scale);
            for (let i = 0; i < 160; i++) {
                const a = i * 2.4, r = Math.sqrt(i / 160) * range * scale, x = at[0] + Math.cos(a) * r, z = at[1] + Math.sin(a) * r;
                if (this.wet(x, z, 45)) {
                    continue;
                }
                const g = this.gradient(x, z, 9), steep = Math.hypot(g.x, g.z);
                if (steep < 0.05) {
                    continue;
                }
                const ox = -g.x / steep, oz = -g.z / steep;
                /* Hill behind, gentle ground in front, not in the way of a trail. */
                const here = model.carvedHeightAt(x, z), back = model.carvedHeightAt(x - ox * 28, z - oz * 28) - here;
                const front = Math.abs(model.carvedHeightAt(x + ox * 22, z + oz * 22) - here) / 22;
                let score = Math.min(back, 22) - front * 26 - Math.max(0, 22 - this.trailDistance(x, z)) * 2 - r * 0.02 / scale;
                if (here < 4) {
                    score -= 20;
                }
                if (!best || score > best.score) {
                    best = { x: x, z: z, out: Math.atan2(ox, oz), h: here, score: score };
                }
            }
            return best || { x: at[0], z: at[1], out: 0, h: model.carvedHeightAt(at[0], at[1]) };
        }

        /** Ground height with the sites worked into it. */
        shape(x, z, h) {
            const theta = Math.atan2(z, x), r = Math.hypot(x, z), noise = this.model.noise;
            const s = this.model.coastRadius(theta) - r;
            const a = this.along(this.cliff, theta);
            if (Math.abs(a) < CLIFF.half + 330 && s > -30 && s < 280) {
                /* Land behind the edge, falling back to its own height at the ends. */
                const wide = smooth(-CLIFF.half - 270, -CLIFF.half - 95, a) * smooth(CLIFF.half + 290, CLIFF.half + 110, a);
                const top = CLIFF.top + 3.5 * noise.value(x * 0.017 + 3, z * 0.017 + 8) + smooth(30, 160, s) * 8;
                const land = mix(h, Math.max(h, top), wide * smooth(250, 110, s));
                const ledge = Math.min(ledgeAt(a), land), jag = 1.6 * noise.value(a * 0.06, 4.5);
                const path = a > -CLIFF.half - CLIFF.down - 40 && a < CLIFF.half + CLIFF.up + 5 ? smooth(-CLIFF.half - CLIFF.down - 45, -CLIFF.half - CLIFF.down, a) * smooth(CLIFF.half + CLIFF.up + 5, CLIFF.half + CLIFF.up - 20, a) : 0;
                let upper = smooth(25, 32, s);
                if (this.settled) {
                    upper *= smooth(0.08, 0.5, upper);
                }
                /* Sea foot - lower wall - ledge - upper wall - land. */
                const step = mix(mix(Math.min(h, 0.6), ledge, smooth(1 + jag, 9 + jag, s)), land, upper);
                const plain = mix(Math.min(h, 0.6), land, smooth(1 + jag, 14 + jag, s));
                if (s > 0) {
                    h = mix(h, mix(plain, step, path), Math.max(wide, path));
                }
            }
            for (let i = 0; i < this.shaping.length; i++) {
                h = this.shapeSite(this.shaping[i], x, z, h);
            }
            return h;
        }
        /** Ground height with one place worked into it. @param {{ place: any, abilities: any[], range: number }} one @param {number} x @param {number} z @param {number} h */
        shapeSite(one, x, z, h) {
            if (Math.abs(x - one.place.x) > one.range || Math.abs(z - one.place.z) > one.range) {
                return h;
            }
            for (let i = 0; i < one.abilities.length; i++) {
                h = one.abilities[i].shape(x, z, h, this);
            }
            return h;
        }
        /** Works the late sites into the finished height grid and keeps them free from now on; returns the changed grid points. */
        open() {
            const self = this, model = this.model, row = model.terrainSegments + 1, step = model.terrainStep, half = model.terrainSize / 2, changed = [];
            this.opened = true;
            this.lateShapers().forEach(function (one) {
                const p = one.place, range = one.range;
                for (let k = Math.ceil((p.z - range + half) / step); k <= (p.z + range + half) / step; k++) {
                    for (let i = Math.ceil((p.x - range + half) / step); i <= (p.x + range + half) / step; i++) {
                        const at = k * row + i, h = self.shapeSite(one, i * step - half, k * step - half, model.heights[at]);
                        if (Math.abs(h - model.heights[at]) > 0.005) {
                            model.heights[at] = h; changed.push(at);
                        }
                    }
                }
            });
            return changed;
        }
        /** On one of the late sites? */
        late(x, z, margin) {
            const self = this;
            return this.list.some(function (p) {
                return p.late && self.taken(p, x, z, margin || 0);
            });
        }

        /** Places that still change the ground: the late ones, on a painted island those that came after it was painted. */
        lateShapers() {
            const self = this;
            if (!this.shapingLate) {
                /** @type {any[]} */ this.shapingLate = this.able(ShapesGround).filter(function (p) {
                    return self.model.painted ? !p.inGround : p.late;
                }).map(function (p) {
                    return self.shaper(p);
                });
            }
            return this.shapingLate;
        }
        /** Has the ground here changed with a late place? */
        nearLate(x, z) {
            return this.lateShapers().some(function (one) {
                return Math.abs(x - one.place.x) < one.range && Math.abs(z - one.place.z) < one.range;
            });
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
            return p.abilities.some(function (a) {
                return a.takes && a.takes(x, z, margin);
            });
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
    TerrainPlaces.CLIFF = CLIFF;
    TerrainPlaces.SITES = SITES;

    InselAdventure.TerrainPlaces = TerrainPlaces;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { TerrainPlaces: TerrainPlaces };
    }
})(typeof window !== "undefined" ? window : globalThis);
