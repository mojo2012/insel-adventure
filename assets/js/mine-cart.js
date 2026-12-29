/**
 * Insel Adventure - the lorry that still runs on the rails of the great mine.
 *
 * E gets in, forward and back make it roll, E, X or a jump gets out again. It
 * stays where it is left until the game is loaded again. How it rolls and where one
 * sits in it is said by its class (fixture.js), where its track ends by its place (Railway).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            scene, places, groundH, S, noiseBurst, tone, toast, refreshHUD, wishedDirection, resting, input
        } = game;
        const { Railway } = InselAdventure.SiteAbilities, { RollsOnRails, Ridden } = InselAdventure.FixtureAbilities;
        const mine = places.caves.filter(function (c) {
                return c.place.has(Railway);
            })[0], track = mine.place.get(Railway).settings, line = new InselAdventure.MinePlan.Rails(mine.field.plan.rails), START = line.nearest(0, track.starts), cart = { s: START, v: 0 };
        const Lorry = InselAdventure.Fixtures.get(track.lorry), lorry = new Lorry({ x: mine.place.x, y: mine.place.h, z: mine.place.z, rot: mine.place.rot });
        const rolls = lorry.get(RollsOnRails), wheels = rolls.settings.wheels, half = rolls.settings.half, ridden = lorry.get(Ridden), sit = ridden.settings;
        const toWorld = mine.field.toWorld.bind(mine.field), root = new THREE.Group(), body = places.model(Lorry.model);
        let riding = false, joint = 0, lean = 0;
        root.add(body);
        scene.add(root);
        /* A cell of the solid boxes is large; the lorry is taken out and put in again where it stops. */
        let box = null;
        function solid(on) {
            if (box) {
                places.boxes.remove(box); box = null;
            }
            if (on) {
                box = places.boxes.add({ x: root.position.x, z: root.position.z, hx: half[0], hz: half[1], rot: root.rotation.y, y0: root.position.y - 0.2, y1: root.position.y + rolls.settings.high });
            }
        }
        function height(p) {
            const w = toWorld(p.x, p.z);
            return p.z < 1 ? mine.place.h + mine.field.floorLocal(p.x, p.z) + 0.03 : groundH(w.x, w.z);
        }
        function last() {
            return !track.shut || places.log.has(track.shut.by) ? line.length - track.end : line.nearest(0, track.shut.at);
        }
        /** Puts the lorry on its place on the rails; returns the rise per metre there. */
        function put() {
            const p = line.at(cart.s), w = toWorld(p.x, p.z), back = height(line.at(cart.s - 0.7)), front = height(line.at(cart.s + 0.7));
            root.position.set(w.x, (back + front) / 2 + wheels, w.z);
            root.rotation.set(-Math.atan2(front - back, 1.4), mine.place.rot + Math.atan2(p.dx, p.dz), 0, "YXZ");
            return (front - back) / 1.4;
        }
        function near() {
            return !riding && !S.swimming && Math.hypot(root.position.x - S.px, root.position.z - S.pz) < sit.reach && Math.abs(root.position.y - S.py) < 1.6;
        }
        function enter() {
            if (!near()) {
                return;
            }
            riding = true;
            solid(false);
            cart.v = 0;
            /* Whoever gets in looks the way the lorry can go: towards the mountain. */
            resting.sitInCart();
            S.yaw = root.rotation.y + (cart.s > last() - 6 ? 0 : Math.PI);
            noiseBurst(0.16, 420, 0.16);
            toast(ridden.says("sitting"));
            place();
        }
        function place() {
            const back = root.rotation.y + (facing < 0 ? Math.PI : 0);
            S.px = root.position.x; S.pz = root.position.z; S.py = root.position.y + sit.seat;
            S.px -= Math.sin(back) * sit.back; S.pz -= Math.cos(back) * sit.back;
            S.face = back;
            S.vy = 0; S.grounded = true;
        }
        let facing = 1;
        function leave() {
            if (!riding) {
                return;
            }
            riding = false;
            cart.v = 0;
            const side = root.rotation.y + Math.PI / 2, y = root.position.y - wheels, x = root.position.x, z = root.position.z;
            /** @type {any} */
            let best = null;
            [1, -1].forEach(function (d) {
                const at = places.resolve(x + Math.sin(side) * d * 1.05, z + Math.cos(side) * d * 1.05, y, 0.42, 1.7), off = Math.hypot(at.x - x, at.z - z);
                if (!best || Math.abs(off - 1.05) < best.miss) {
                    best = { x: at.x, z: at.z, miss: Math.abs(off - 1.05) };
                }
            });
            S.px = best.x; S.pz = best.z; S.py = y + 0.1;
            resting.endResting();
            solid(true);
            refreshHUD();
        }
        /** Rolls the lorry while somebody sits in it. */
        function step(dt) {
            if (!riding) {
                return;
            }
            const wish = wishedDirection(), turned = root.rotation.y, along = Math.cos(S.yaw + Math.PI - turned);
            /* Forward is where the view goes. */
            if (Math.abs(along) > 0.2) {
                facing = along < 0 ? -1 : 1;
            }
            input.stance.reset();
            for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.02) {
                const slope = put(), bump = rolls.roll(cart, Math.min(left, 0.02), wish.z * facing, slope, track.from, last());
                if (bump > 1) {
                    noiseBurst(0.22, 240, Math.min(0.4, bump * 0.07)); tone(120, 0.12, "square", 70, 0.05);
                }
            }
            put();
            /* The view turns with the rails. */
            S.yaw += InselAdventure.MathUtils.turn(turned, root.rotation.y);
            const speed = Math.abs(cart.v);
            joint += speed * dt;
            if (joint > 2) {
                joint -= 2; const loud = Math.min(1, speed / 5); noiseBurst(0.045, 1500, 0.05 + loud * 0.09); setTimeout(function () {
                    noiseBurst(0.05, 900, 0.04 + loud * 0.07);
                }, 1000 * 0.92 / Math.max(1, speed));
            }
            lean = lean * (1 - Math.min(1, dt * 5)) + Math.sin(joint * 9) * Math.min(1, speed / 6) * 0.012 * Math.min(1, dt * 5);
            body.rotation.z = lean;
            S.speedNow = 0;
            place();
        }
        function reset() {
            if (riding) {
                riding = false; resting.endResting();
            }
            cart.s = START; cart.v = 0;
            put();
            solid(true);
        }
        put();
        solid(true);
        /** Fallen asleep, carried off by the map or loaded anew: nobody sits here any more. */
        function occupied() {
            if (riding && S.restingOn !== "cart") {
                riding = false; cart.v = 0; solid(true);
            }
            return riding;
        }
        return {
            get riding() {
                return occupied();
            },
            /** What the button to get in says. */
            get prompt() {
                return ridden.says("enter");
            }, near, enter, leave, step, reset, cart
        };
    }

    InselAdventure.MineCart = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.MineCart;
    }
})(typeof window !== "undefined" ? window : globalThis);
