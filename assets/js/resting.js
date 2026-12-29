/**
 * Insel Adventure - sitting down, lying down, resting and getting up.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }

    /** Measures of a kind of bed, see SleepingPlace in abilities.js. @param {string} kind */
    function shapeOf(kind) {
        return InselAdventure.Abilities.SleepingPlace.of(kind);
    }
    const ALONG = [0.15, 0.7, -0.4];   // places along a side to put the feet, best first
    const ROOM = 8;   // free places of 0.4 m that make more than a gap next to a bed

    /** Point beside a bed: x to its left side, z towards the foot end. side: 1, -1 or 0 (elsewhere). */
    function near(bed, x, z, side) {
        const c = Math.cos(bed.rot), s = Math.sin(bed.rot);
        return { x: bed.x + c * x + s * z, z: bed.z - s * x + c * z, side: side };
    }
    /** Is a body at this point in the way of a bed? */
    function onBed(bed, at) {
        const c = Math.cos(bed.rot), s = Math.sin(bed.rot), dx = at.x - bed.x, dz = at.z - bed.z;
        return Math.abs(dx * c - dz * s) < 1.3 && Math.abs(dx * s + dz * c) < 1.9;
    }
    /** Places to stand next to the long sides of a bed or mat. */
    function sidePlaces(bed, kind) {
        const list = [];
        ALONG.forEach(function (z) {
            [1, -1].forEach(function (side) {
                list.push(near(bed, side * shapeOf(kind).stand, z, side));
            });
        });
        return list;
    }
    /**
     * Where to stand after lying on a bed or mat at { x, z, rot }: next to a free
     * long side, the nearer one to `from` (null: any). Only when both are walled
     * in past the foot end, and else at the nearest free place around. Pure logic.
     */
    function besideBed(bed, kind, from, clear) {
        function nearest(list) {
            if (from) {
                list.sort(function (a, b) {
                    return Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z);
                });
            }
            return list.find(clear);
        }
        const foot = shapeOf(kind).foot;
        let spot = nearest(sidePlaces(bed, kind)) || nearest([near(bed, 0, foot, 0), near(bed, 0.6, foot, 0), near(bed, -0.6, foot, 0)]);
        for (let r = 2.3; !spot && r < 6.5; r += 0.6) {
            const ring = [];
            for (let i = 0; i < 16; i++) {
                ring.push(near(bed, Math.sin(i * Math.PI / 8) * r, Math.cos(i * Math.PI / 8) * r, 0));
            }
            spot = nearest(ring);
        }
        return spot || (from ? { x: from.x, z: from.z, side: 0 } : near(bed, 0, foot, 0));
    }

    function create(game) {
        const {
            clamp, lerp, smooth, groundH, groundSlope, S, parts, sameLevel, home, sfx, toast, refreshHUD, nearestSleepSpot, input
        } = game;
        const TIMES = InselAdventure.PlayerAnimation, WALK = 1.9, TURN = 0.35;   // speed to and from the bed, seconds to turn around there

        /* ================= Sitting down and resting ================= */
        /* The way down or up. walk: { t, time, from, to, face, turn } on the feet to
           or from the bed, t: sitting down or getting up, lay: 0 sitting .. 1 lying. */
        let restMove = null;
        /* The bed or mat below: { x, z, rot, y, kind, side: where the legs hang down }. */
        let bed = null;

        function bedOf(spot) {
            return { x: spot.x, z: spot.z, rot: spot.ref.rot, y: spot.ref.y != null ? spot.ref.y : groundH(spot.x, spot.z), indoors: spot.ref.y != null, kind: spot.kind, side: 1 };
        }
        function isBed(spot) {
            return !!(spot && spot.ref && shapeOf(spot.kind));
        }
        function wayOut(from) {
            function clear(spot) {
                return leadsTo(bed, spot, bed.y, bed.indoors);
            }
            /* Better no niche that leads nowhere. */
            const out = besideBed(bed, bed.kind, from, function (spot) {
                return clear(spot) && roomFrom(spot, bed.y);
            });
            return clear(out) ? out : besideBed(bed, bed.kind, from, clear);
        }
        /** The way out of a bed to a place beside it; from one in a house not down through the doorway. */
        function leadsTo(from, spot, y, indoors) {
            return game.movement.wayIsClear(from, spot, y) && (!indoors || Math.abs(home.standingHeight(spot.x, spot.z, y) - y) < 0.3);
        }
        /** Can one walk about from here? Feels its way in steps of 0.4 m until there is room enough. planned: a bed that will stand there. */
        function roomFrom(spot, y, planned) {
            const seen = { "0,0": true }, open = [[0, 0]];
            for (let i = 0; i < open.length; i++) {
                if (open.length >= ROOM) {
                    return true;
                }
                const at = open[i], here = { x: spot.x + at[0] * 0.4, z: spot.z + at[1] * 0.4 };
                [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
                    const i2 = at[0] + d[0], k2 = at[1] + d[1], key = i2 + "," + k2;
                    if (seen[key]) {
                        return;
                    }
                    seen[key] = true;
                    const next = { x: spot.x + i2 * 0.4, z: spot.z + k2 * 0.4 };
                    if (!(planned && onBed(planned, next)) && game.movement.wayIsClear(here, next, y)) {
                        open.push([i2, k2]);
                    }
                });
            }
            return false;
        }
        /** Would one get out of a bed on a floor here over one of its long sides? */
        function canGetOut(spot, kind) {
            return sidePlaces(spot, kind).some(function (out) {
                return leadsTo(spot, out, spot.y, true) && roomFrom(out, spot.y, spot);
            });
        }
        function sideTowards(from) {
            const out = wayOut(from), c = Math.cos(bed.rot), s = Math.sin(bed.rot);
            return out.side || ((out.x - bed.x) * c - (out.z - bed.z) * s < 0 ? -1 : 1);
        }
        /** Sitting on the edge of a bed one looks away from it, on a mat towards the foot end. */
        function seat() {
            const shape = shapeOf(bed.kind), at = near(bed, bed.side * shape.seat, shape.seatZ, 0);
            at.face = bed.rot + (shape.seat ? bed.side * Math.PI / 2 : 0);
            return at;
        }
        function begin(kind) {
            game.playerAction = null;
            if (input && input.stance) {
                input.stance.reset();
            }
            S.resting = true; S.restingOn = kind;
            S.vy = 0; S.grounded = true; S.speedNow = 0;
        }
        function moved(values) {
            return Object.assign({ t: 0, lay: 0, asleep: 0, leaving: false, on: bed ? shapeOf(bed.kind).pose : S.restingOn, walk: null }, values);
        }
        /** A few steps from one place to another, then a turn. */
        function steps(from, to, face) {
            const dx = to.x - from.x, dz = to.z - from.z, way = Math.hypot(dx, dz);
            return { t: 0, time: Math.min(way / WALK, 1.6), way: way, from: { x: from.x, z: from.z }, to: to, start: S.face, ahead: way > 0.1 ? Math.atan2(dx, dz) : S.face, face: face };
        }
        function sitDownAt(spot) {
            if (isBed(spot)) {
                bed = bedOf(spot);
                bed.side = sideTowards({ x: S.px, z: S.pz });
                begin(spot.kind);
                const to = seat();
                restMove = moved({ walk: steps({ x: S.px, z: S.pz }, to, to.face) });
            } else {
                bed = null;
                begin(spot ? spot.kind : "ground");
                restMove = moved();
            }
            S.restY = bed ? bed.y : home.standingHeight(S.px, S.pz, S.py);
            refreshHUD();
        }
        /** Lies in this bed at once, asleep until standUp() - where one wakes after dying. */
        function wakeIn(spot) {
            bed = bedOf(spot);
            bed.side = sideTowards(null);
            begin(spot.kind);
            S.restY = S.py = bed.y;
            restMove = moved({ t: TIMES.SIT_TIME, lay: 1, asleep: 1, dreaming: true });
            place(restMove);
            refreshHUD();
        }
        /** Has somebody who went to sleep nodded off: lying in bed, or without one sitting for a while? */
        function noddedOff() {
            return !restMove || (bed ? restMove.asleep > 0.4 : restMove.t > 1.7);
        }
        /** Body between the edge and the middle of the bed. */
        function place(m) {
            if (!bed) {
                return;
            }
            const at = seat(), over = smooth(0.12, 0.8, m.lay);
            S.px = lerp(at.x, bed.x, over); S.pz = lerp(at.z, bed.z, over); S.py = bed.y;
            S.face = at.face + InselAdventure.MathUtils.turn(at.face, bed.rot) * smooth(0.08, 0.85, m.lay);
        }
        /** On the feet; true once there. */
        function stepWalk(m, dt) {
            const w = m.walk, turn = InselAdventure.MathUtils.turn;
            w.t += dt;
            const f = w.time ? clamp(w.t / w.time, 0, 1) : 1;
            S.px = lerp(w.from.x, w.to.x, f); S.pz = lerp(w.from.z, w.to.z, f);
            S.py = lerp(home.standingHeight(S.px, S.pz, S.restY), S.restY, smooth(0.5, 1, m.leaving ? 1 - f : f));
            S.speedNow = f < 1 ? w.way / w.time : 0;
            S.face = w.start + turn(w.start, w.ahead) * smooth(0, 0.3, w.t);
            if (f === 1 && w.face != null) {
                S.face = w.ahead + turn(w.ahead, w.face) * smooth(0, TURN, w.t - w.time);
            }
            return w.t >= w.time + (w.face != null ? TURN : 0);
        }
        /** Player position while sitting down, sitting, lying and getting up. */
        function stepResting(dt) {
            let m = restMove;
            if (!S.resting) {
                restMove = null; return;
            }
            if (!m) {
                m = restMove = moved({ t: TIMES.SIT_TIME });
            }
            if (S.restingOn === "cart") {
                m.t += dt; return;
            }
            if (m.walk) {
                if (!stepWalk(m, dt)) {
                    return;
                }
                m.walk = null; S.speedNow = 0;
                if (m.leaving) {
                    endResting(); return;
                }
            }
            const wants = (S.sleeping || m.dreaming) && !m.leaving;
            if (m.leaving) {
                if (m.lay > 0) {
                    m.lay = Math.max(0, m.lay - dt / TIMES.LIE_TIME);
                } else {
                    m.t += dt;
                }
            } else {
                m.t += dt;
                if (bed && m.t >= TIMES.SIT_TIME) {
                    m.lay = clamp(m.lay + (wants ? dt : -dt) / TIMES.LIE_TIME, 0, 1);
                }
            }
            m.asleep = clamp(m.asleep + (wants && (!bed || m.lay === 1) ? dt / 1.2 : -dt * 3), 0, 1);
            place(m);
            if (!m.leaving || m.t < TIMES.STAND_TIME) {
                return;
            }
            if (!bed) {
                endResting(); return;
            }
            m.walk = steps({ x: S.px, z: S.pz }, m.to, null);
        }
        /** The night is over: whatever was missing of the way down is done. */
        function settle() {
            if (!restMove || !bed) {
                return;
            }
            restMove.walk = null; restMove.t = TIMES.SIT_TIME; restMove.lay = 1;
            place(restMove);
        }
        /** Sits at once; mine-cart.js moves the body from now on. */
        function sitInCart() {
            bed = null;
            begin("cart");
            restMove = moved({ t: TIMES.SIT_TIME });
            refreshHUD();
        }
        function endResting() {
            if (!S.resting) {
                return;
            }
            const cart = S.restingOn === "cart";
            S.resting = false; S.restingOn = null; restMove = null; bed = null;
            S.py = home.standingHeight(S.px, S.pz, cart ? S.py : S.restY || 0);
            S.vy = 0; S.grounded = true;
            refreshHUD();
        }
        function toggleRest() {
            if (S.mode !== "playing" || S.sleeping || game.climbing.climb || S.skid) {
                return;
            }
            if (S.resting) {
                standUp(); return;
            }
            if (S.swimming) {
                toast(phrase("resting.cantSitDownWater")); return;
            }
            if (!S.grounded) {
                return;
            }
            const spot = nearestSleepSpot();
            if (!isBed(spot) && groundSlope(S.px, S.pz) > 0.9 && !parts.deckAt(S.px, S.pz, S.py)) {
                toast(phrase("resting.tooSteepSitDown"));
                sfx.denied();
                return;
            }
            sitDownAt(spot);
            toast(bed ? InselAdventure.Catalogs.buildings[bed.kind].sitting : phrase("resting.sitDownRestGet"));
        }
        function standUp() {
            if (S.restingOn === "cart") {
                game.mineCart.leave(); return;
            }
            const m = restMove;
            if (!S.resting || m && m.leaving) {
                return;
            }
            if (!m) {
                endResting(); return;
            }
            /* Still on the way there: just stop, unless that is no place to stand. */
            if (m.walk) {
                m.walk = null; endResting(); freeFromBed(); return;
            }
            m.leaving = true; m.dreaming = false;
            if (bed) {
                m.to = wayOut(m.lay > 0.9 ? null : near(bed, bed.side * 3, 0, 0));
                if (m.lay > 0.9 && m.to.side) {
                    bed.side = m.to.side;
                }
            }
            m.t = Math.max(0, 1 - m.t / TIMES.SIT_TIME) * TIMES.STAND_TIME;
        }
        /** Where the player stands once up again; this is what a saved game keeps. */
        function standingPlace() {
            if (!S.resting || !bed) {
                return { x: S.px, y: S.py, z: S.pz };
            }
            const to = restMove && restMove.leaving ? restMove.to : wayOut(near(bed, bed.side * 3, 0, 0));
            return { x: to.x, y: home.standingHeight(to.x, to.z, bed.y), z: to.z };
        }
        /** Somebody stuck between a bed and the wall gets out on the free side. */
        function freeFromBed() {
            const at = { x: S.px, z: S.pz };
            if (S.resting) {
                return;
            }
            const stuck = game.entities.with(InselAdventure.Abilities.SleepingPlace).filter(function (b) {
                return b.has(InselAdventure.Abilities.Solid) && Math.hypot(b.x - S.px, b.z - S.pz) < 2.4 && sameLevel(b);
            })[0];
            if (!stuck || game.movement.wayIsClear(at, at, S.py) && roomFrom(at, S.py)) {
                return;
            }
            bed = bedOf({ kind: stuck.kind, x: stuck.x, z: stuck.z, ref: stuck });
            const to = wayOut(at);
            S.px = to.x; S.pz = to.z; S.py = home.standingHeight(to.x, to.z, bed.y);
            bed = null;
        }

        return {
            get restMove() {
                return restMove;
            }, sitDownAt, wakeIn, noddedOff, settle, canGetOut, sitInCart, stepResting, endResting, toggleRest, standUp, standingPlace, freeFromBed
        };
    }

    InselAdventure.Resting = { create: create, besideBed: besideBed };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Resting;
    }
})(typeof window !== "undefined" ? window : globalThis);
