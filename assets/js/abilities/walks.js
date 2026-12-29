/**
 * Insel Adventure - how four-legged animals move their bones.
 *
 * Legs step where the ground is, heads go down to graze and to drink, up when something is there.
 * It reads what the animal does (x, z, heading, speed, state) and knows nothing about why.
 * Bones in the order of the file: 0 rump, 1 chest, 2 neck, 3 head, 4 tail, 5 tail tip, then per
 * leg (front left, front right, hind left, hind right) upper, lower, foot. After them a jaw, and
 * for long animals more joints of neck and tail: neck-2, neck-3 ... up to the head, tail-2 ... up
 * to the tail tip. What bends the neck or tail of others at one joint goes over all of these.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Animals) {
        require("../animal.js");
    }
    if (typeof require === "function" && !InselAdventure.AnimalAbilities.SolidBody) {
        require("./bodies.js");
    }
    const { Nature, SolidBody } = InselAdventure.AnimalAbilities, f = InselAdventure.fields;

    const /** @type {any} */ PHASE = { walk: [0.25, 0.75, 0, 0.5], run: [0.52, 0.62, 0, 0.12], trot: [0, 0.5, 0.5, 0] };   // front left, front right, hind left, hind right
    /** How far the head goes down, 1 is to the grass. @type {Record<string, number>} */
    const DOWN = { graze: 1, drink: 1.14 };
    /* Bones by name, in the order of the file; the jaw only some animals have. */
    const REACH = 0.42;   // metres, of a deer
    const BONE = { rump: 0, chest: 1, neck: 2, head: 3, tail: 4, tailTip: 5, jaw: 18 };

    /** The joints of a neck or tail, from the body outwards. @param {any[]} bones @param {number} first @param {string} name @returns {any[]} */
    function chainOf(bones, first, name) {
        return [bones[first]].concat(bones.filter(function (bone) {
            return bone.name && bone.name.indexOf(name) === 0 && Number(bone.name.slice(name.length)) > 1;
        }));
    }

    /**
     * Two-bone leg in the plane of travel: foot target relative to the hip.
     * @param {any} bones @param {any} rest @param {number} b its upper bone @param {number} y @param {number} z @returns {number}
     */
    function solveLeg(bones, rest, b, y, z) {
        const u = rest[b + 1], l = rest[b + 2], lu = Math.hypot(u.y, u.z), ll = Math.hypot(l.y, l.z), clamp = InselAdventure.MathUtils.clamp, d = clamp(Math.hypot(y, z), Math.abs(lu - ll) + 0.01, (lu + ll) * 0.998);
        /* Bend to the side the bind pose bends. */
        const side = u.y * l.z - u.z * l.y > 0 ? 1 : -1, aim = Math.atan2(z, -y);
        const au = Math.acos(clamp((lu * lu + d * d - ll * ll) / (2 * lu * d), -1, 1)), al = Math.acos(clamp((lu * lu + ll * ll - d * d) / (2 * lu * ll), -1, 1));
        const upper = aim + au * side, lower = upper - (Math.PI - al) * side;
        const upper0 = Math.atan2(u.z, -u.y), lower0 = Math.atan2(l.z, -l.y);
        bones[b].rotation.x = -(upper - upper0);
        bones[b + 1].rotation.x = -((lower - lower0) - (upper - upper0));
        return -(lower - lower0);
    }

    /** It says "step" with every beat of its feet. */
    class Walks extends Nature {
        static fields = {
            walk: f.metres(0.02, 10), run: f.optional(f.metres(0.05, 20)), trot: f.optional(f.metres(0.05, 20)),   // a step; without run it only walks, however fast; trot: diagonal pairs, between walk and run
            lift: f.metres(0, 1), bob: f.metres(0, 1),   // height of the feet, of the body
            graze: f.each(f.number(-3, 3), 2), alert: f.number(-3, 3),   // pitch of neck and head, radians
            sits: f.optional(f.flag()),      // it rests sitting
            winds: f.optional(f.flag()),     // its body winds from side to side, like that of a lizard
            tail: f.optional(f.number(0, 2), 1),   // how much its tail sways, 1 is the usual animal
            reach: f.optional(f.metres(0, 10), REACH)   // from its middle to its feet in front and behind, where it feels the slope
        };
        /** Of a step, 0 to 1. */
        phase = 0;
        /** 0 to 1: head down, sitting, looking up. */
        down = 0;
        sit = 0;
        up = 0;
        /** Bend of its tail. */
        curl = 0;
        /** Joints of its neck and tail, once it has a body. @type {any[]} */
        neck = [];
        /** @type {any[]} */
        tail = [];
        /** Bend of each joint of a long tail, and where these are. @type {number[]} */
        bends = [];
        /** @type {{ x: number, z: number }[]} */
        line = [];
        /** How far a long tail is raised over the ground, radians for the whole of it. */
        raised = 0;
        /** How far a long neck is bent to the side, radians for the whole of it. */
        aside = 0;
        /** Metres of its tail at size 1. */
        long = 0;
        /** Does it sit down to eat? */
        sitter = false;
        beat = 0;
        /** @type {number | null} */
        y = null;
        /** @param {any} birth */
        born(birth) {
            this.phase = birth.random(); this.curl = (birth.random() - 0.5) * 0.4; this.sitter = birth.random() < 0.55;
        }
        /**
         * A tail of many joints is dragged behind like a rope: it follows where the animal went, waves run down
         * to its tip, it slides around trunks and legs, and it stays over the ground.
         * @param {number} dt @param {number} t
         */
        swing(dt, t) {
            const { clamp, turn } = InselAdventure.MathUtils, animal = this.entity, size = animal.size, rule = InselAdventure.GameData.animals.gait.longTail, tail = this.tail, count = tail.length, rest = animal.model.rest, ground = this.game.ground;
            const sin = Math.sin(animal.facing), cos = Math.cos(animal.facing), slope = Math.tan(animal.pitch), length = size * this.long, root = Math.abs(rest[BONE.rump].z + rest[BONE.tail].z) * size;
            let up = -rule.most;
            for (const part of rule.feels) {
                const away = length * part + root;
                up = Math.max(up, Math.atan2(ground(animal.x - sin * away, animal.z - cos * away) - animal.y - slope * away, length * part));
            }
            /* Bent all along, its end rises half as far as a stiff one would. */
            const raise = clamp(up * 2 * (up < 0 ? rule.sinks : 1), -rule.most, rule.most);
            this.raised += (raise - this.raised) * Math.min(1, dt * rule.follows);
            const solids = this.solids(), straight = Math.min(1, dt * rule.straightens), soon = Math.min(1, dt * rule.soon);
            let x = animal.x - sin * root, z = animal.z - cos * root, way = animal.facing + Math.PI, y = animal.y + (rest[BONE.rump].y + rest[BONE.tail].y) * size;
            tail.forEach((bone, i) => {
                const next = tail[i + 1] || bone, far = next.position.length() * size, was = this.line[i];
                let bend = this.bends[i] || 0;
                if (was && Math.hypot(was.x - x, was.z - z) < far * 2) {
                    bend = clamp(turn(way, Math.atan2(was.x - x, was.z - z)), -rule.bend, rule.bend) * (1 - straight);
                }
                y += tail[i + 1] ? next.position.y * size : 0;
                const out = SolidBody.push(solids, x + Math.sin(way + bend) * far, z + Math.cos(way + bend) * far, rule.thick * size, y);
                if (out.deep) {
                    const away = clamp(turn(way, Math.atan2(out.x - x, out.z - z)), -rule.bend, rule.bend);
                    bend += (away - bend) * soon;
                }
                this.bends[i] = bend; way += bend; x += Math.sin(way) * far; z += Math.cos(way) * far;
                this.line[i] = { x: x, z: z };
                const wave = t * rule.beats + animal.seed - i * rule.lag;
                bone.rotation.y = bend + this.settings.tail * rule.sway * Math.sin(wave);
                bone.rotation.x = this.raised / count + this.settings.tail * rule.bob * Math.sin(wave * rule.bobs);
            });
        }
        /** What its neck and tail must go around. @returns {any[]} */
        solids() {
            const animal = this.entity, body = animal.get(SolidBody);
            return body ? body.solids(animal.x, animal.z) : [];
        }
        /** Bends a long neck past the trunks in front of it. @param {number} dt */
        dodge(dt) {
            const animal = this.entity, size = animal.size, rule = InselAdventure.GameData.animals.gait.longNeck, neck = this.neck, rest = animal.model.rest, solids = this.solids();
            const from = (rest[BONE.rump].z + rest[BONE.chest].z + rest[BONE.neck].z) * size, joints = neck.slice(1).concat(animal.model.bones[BONE.head]), aside = this.aside;
            let /** @type {any} */ best = null;
            for (const way of rule.ways) {
                for (const bend of way ? [way, -way] : [0]) {
                    let x = animal.x + Math.sin(animal.facing) * from, z = animal.z + Math.cos(animal.facing) * from, to = animal.facing, deep = 0;
                    for (const joint of joints) {
                        to += bend / neck.length;
                        /* The last one is the head, longer than its joint. */
                        const far = joint.position.length() * size;
                        x += Math.sin(to) * far; z += Math.cos(to) * far;
                        deep = Math.max(deep, SolidBody.push(solids, x, z, rule.thick * size, animal.y + rest[BONE.rump].y * size).deep);
                    }
                    const cost = deep / rule.deep + Math.abs(bend) * (1 - rule.stays) + Math.abs(bend - aside) * rule.stays;
                    if (!best || cost < best.cost) {
                        best = { cost: cost, bend: bend, deep: deep };
                    }
                }
            }
            this.aside += (best.bend - aside) * Math.min(1, dt * rule.soon);
            animal.hindered = best.deep > rule.deep;
        }
        /** @param {number} dt @param {number} t */
        pose(dt, t) {
            const { clamp, lerp: mix, smooth } = InselAdventure.MathUtils, animal = this.entity, gait = this.settings, m = animal.model, bones = m.bones, rest = m.rest, size = animal.size, seed = animal.seed, ground = this.game.ground;
            let i;
            if (!this.neck.length) {
                this.neck = chainOf(bones, BONE.neck, "neck-"); this.tail = chainOf(bones, BONE.tail, "tail-").concat(bones[BONE.tailTip]);
                this.long = this.tail.slice(1).reduce(function (/** @type {number} */ sum, bone) {
                    return sum + bone.position.length();
                }, 0);
            }
            const speed = animal.speed / size, running = gait.run ? smooth(animal.pace.walk * 1.6, animal.pace.run * 0.6, animal.speed) : 0, moving = smooth(0.03, animal.pace.walk * 0.5, Math.abs(animal.speed));
            /* Horses have a trot between walk and gallop: diagonal pairs together. */
            const trotMix = gait.trot ? smooth(0.08, 0.38, running) * (1 - smooth(0.62, 0.92, running)) : 0;
            const stride = gait.trot ? (running < 0.5 ? mix(gait.walk, gait.trot, running * 2) : mix(gait.trot, gait.run, (running - 0.5) * 2)) : mix(gait.walk, gait.run || gait.walk, running);
            const phase = this.phase = (this.phase + dt * speed / stride + 1) % 1, round = phase * Math.PI * 2;
            /* Head: down to the grass, further down to drink, up when alert. */
            const state = animal.state;
            let down = DOWN[state] || 0, sit = gait.sits && (state === "rest" || state === "graze" && this.sitter) && moving < 0.1 ? 1 : 0;
            this.down += (down * (1 - sit) - this.down) * Math.min(1, dt * 2.2); this.sit += (sit - this.sit) * Math.min(1, dt * 3); this.up += ((state === "alert" ? 1 : 0) - this.up) * Math.min(1, dt * 6);
            down = this.down; sit = this.sit;
            const nibble = state === "drink" ? Math.sin(t * 2.2 + seed) * 0.018 : down * Math.sin(t * 5 + seed) * 0.05, look = this.up * 0.25 * Math.sin(t * 0.7 + seed) + (state === "rest" ? 0.5 * Math.sin(t * 0.33 + seed) : 0);
            /* Body follows the slope under its feet. */
            const sin = Math.sin(animal.heading), cos = Math.cos(animal.heading), reach = gait.reach * size * (gait.winds ? 0.6 : 1);
            const front = ground(animal.x + sin * reach, animal.z + cos * reach), back = ground(animal.x - sin * reach, animal.z - cos * reach), pitch = Math.atan2(back - front, reach * 2);
            animal.pitch += (clamp(pitch, -0.7, 0.7) - animal.pitch) * Math.min(1, dt * 8);
            const y = (front + back) / 2; this.y = this.y == null || Math.abs(this.y - y) > 2 ? y : this.y + (y - this.y) * Math.min(1, dt * 12);
            animal.y = this.y;
            const turn = InselAdventure.MathUtils.turn(animal.facing, animal.heading); animal.facing += turn * Math.min(1, dt * 8);
            m.root.position.set(animal.x, animal.y, animal.z); m.root.rotation.set(animal.pitch, animal.facing, 0, "YXZ");

            const gaitRule = InselAdventure.GameData.animals.gait;
            const swing = Math.sin(round), bob = moving * (gait.bob * (1 + running * 3)) * Math.sin(round * 2 - running * 1.2);
            const lean = running * 0.10 * Math.sin(round + 0.6), sag = down * 0.02;
            bones[0].position.y = rest[0].y + bob - sag - sit * rest[0].y * 0.42; bones[0].rotation.x = lean - sit * 0.95 + running * 0.055 * Math.sin(round - 0.8); bones[1].rotation.x = -lean * 1.4 + sit * 0.12 + down * 0.05;
            bones[0].rotation.y = gait.winds ? 0.16 * swing * moving : 0; bones[1].rotation.y = gait.winds ? -0.30 * swing * moving : clamp(turn, -0.4, 0.4) * 0.3;
            const bent = down * gait.graze[0] + this.up * gait.alert + running * (0.25 + 0.11 * Math.sin(round + 0.5)) + nibble + sit * 0.35 + moving * 0.04 * Math.sin(round * 2), neck = this.neck;
            if (neck.length > 1) {
                this.dodge(dt);
            }
            const aside = this.aside;
            neck.forEach(function (bone) {
                bone.rotation.x = bent / neck.length; bone.rotation.y = (look * 0.5 + aside) / neck.length;
            });
            bones[BONE.head].rotation.x = down * gait.graze[1] - running * 0.25 + sit * 0.45 - this.up * gait.alert * 0.6; bones[BONE.head].rotation.y = look;
            if (bones[BONE.jaw]) {
                bones[BONE.jaw].rotation.x = down * (gaitRule.jaw.open + gaitRule.jaw.more * Math.sin(t * gaitRule.jaw.beats + seed));
            }
            if (gait.winds) {
                bones[BONE.tail].rotation.y = 0.28 * Math.sin(round - 1.2) * moving + this.curl; bones[BONE.tailTip].rotation.y = 0.45 * Math.sin(round - 2.4) * moving + this.curl;
            } else if (this.tail.length > 2) {
                this.swing(dt, t);
            } else {
                const tailRule = gaitRule.tail, sway = gait.tail;
                bones[BONE.tail].rotation.x = -running * 0.9 + tailRule.bob * Math.sin(t * tailRule.beats + seed) + sit * 0.8;
                bones[BONE.tail].rotation.y = sway * tailRule.sway * Math.sin(t * (state === "graze" ? tailRule.eating : tailRule.otherwise) + seed) * (Math.sin(t * tailRule.quiet + seed) > tailRule.from ? 1 : tailRule.rests);
                bones[BONE.tailTip].rotation.x = -sit * 0.5;
            }

            /* Feet: planted during the stance, lifted in the swing. */
            const duty = mix(mix(0.64, 0.34, running), 0.5, trotMix), pull = bones[0].rotation.x, c0 = Math.cos(pull), s0 = Math.sin(pull);
            for (i = 0; i < 4; i++) {
                const hind = i > 1, b = 6 + i * 3, offset = mix(mix(PHASE.walk[i], PHASE.run[i], running), PHASE.trot[i], trotMix);
                const ph = (phase + offset) % 1;
                const half = Math.min(stride * duty / 2, (rest[b + 1].length() + rest[b + 2].length()) * 0.72);
                let step, lift = 0;
                if (ph < duty) {
                    step = half - ph / duty * half * 2;
                } else {
                    const part = (ph - duty) / (1 - duty); step = -half * Math.cos(part * Math.PI); lift = Math.sin(part * Math.PI) * gait.lift * (1 + running * 0.8);
                }
                const bindY = rest[b + 1].y + rest[b + 2].y, bindZ = rest[b + 1].z + rest[b + 2].z;
                /* Where the hip went with the body, seen from the foot on the ground. */
                const hy = rest[b].y + (hind ? 0 : rest[1].y), hz = rest[b].z + (hind ? 0 : rest[1].z), py = bones[0].position.y - rest[0].y + hy * c0 - hz * s0 - hy, pz = hy * s0 + hz * c0 - hz;
                let ty = bindY + lift * moving - py, tz = bindZ + step * moving - pz;
                if (!hind && sit > 0.01) {
                    ty = mix(ty, bindY * 0.72, sit); tz = mix(tz, rest[b + 2].z + 0.17, sit);
                }
                const frame = pull + (hind ? 0 : bones[1].rotation.x), c = Math.cos(-frame), s = Math.sin(-frame);
                const foot = solveLeg(bones, rest, b, ty * c - tz * s, ty * s + tz * c);
                bones[b + 2].rotation.x = -foot - frame + (ph >= duty ? moving * 0.7 * Math.sin((ph - duty) / (1 - duty) * Math.PI) : 0);
            }
            const beat = Math.floor(phase * 2);
            if (beat !== this.beat) {
                animal.emit("step");
            }
            this.beat = beat;
        }
    }

    InselAdventure.AnimalAbilities.Walks = Walks;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Walks;
    }
})(typeof window !== "undefined" ? window : globalThis);
