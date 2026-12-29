/**
 * Insel Adventure - what lies over the campfire while cooking.
 *
 * Grilled food turns on a stick that rests in two forked branches; food from
 * the pan sizzles in an iron pan on a rack of green wood over the edge of it.
 * Everything browns with the progress of the job and steams a little.
 * The caller says which food, how far it is and where the fire is.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** Raw and cooked colour of each kind of piece. */
    const TONES = {
        fish: [0x8fa8b4, 0xa8682c], meat: [0xb8433a, 0x6e3a1c], crab: [0x7d5a48, 0xc8481e],
        frog: [0xb9b57c, 0xb07a34], porcini: [0xc9a878, 0x8a5a2a]
    };

    const BAR = 1.25, RACK = 1.0;   // height of the skewer and of the rack, as in the files

    /** options: { softTexture, models }. Returns { group, show(food, pan, progress, time), hide() }. */
    function create(THREE, options) {
        const group = new THREE.Group(), foods = {}, paint = {}, tones = {}, models = options.models;
        group.visible = false;
        Object.keys(TONES).forEach(function (kind) {
            paint[kind] = new THREE.MeshStandardMaterial({ color: TONES[kind][0], roughness: 0.55, vertexColors: true });
            tones[kind] = TONES[kind].map(function (hex) {
                return new THREE.Color(hex);
            });
        });
        /** One piece of about 0.4 m, lying along x around its own axis. */
        function piece(kind) {
            const mesh = new THREE.Mesh(models.shape("cooking/" + kind), paint[kind]);
            mesh.castShadow = true;
            return mesh;
        }
        /* Spit: the skewer turns with the food. Pan: on a rack above the burning logs, its handle towards the cook. */
        const spit = models.piece("cooking/spit").group, turning = models.piece("cooking/skewer").group;
        const hearth = models.piece("cooking/rack").group, pan = models.piece("cooking/pan").group;
        turning.position.y = BAR;
        spit.add(turning);
        pan.position.set(0, RACK + 0.018, 0.62);
        hearth.add(pan);
        group.add(spit, hearth);

        /** What hangs or lies there, built when it is first cooked. */
        function meal(kinds, inPan) {
            const key = (inPan ? "pan:" : "spit:") + kinds.join("+");
            if (foods[key]) {
                return foods[key];
            }
            const g = new THREE.Group();
            if (inPan) {
                const many = kinds.length > 1 ? kinds : [kinds[0], kinds[0]];
                many.forEach(function (kind, i) {
                    const a = i / many.length * Math.PI * 2 + 0.4, p = piece(kind);
                    p.position.set(Math.cos(a) * 0.115, 0.045, Math.sin(a) * 0.115);
                    p.rotation.set(kind === "fish" ? Math.PI / 2 : 0, 0, kind === "fish" ? a : 0);
                    if (kind !== "fish") {
                        p.rotation.y = a;
                    }
                    p.scale.setScalar(kind === "porcini" ? 1.1 : 0.72);
                    g.add(p);
                });
                pan.add(g);
            } else {
                g.add(piece(kinds[0]));
                turning.add(g);
            }
            return (foods[key] = g);
        }
        const steam = [];
        for (let i = 0; i < 5; i++) {
            const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: options.softTexture, color: 0xe6e3dc, transparent: true, opacity: 0, depthWrite: false }));
            steam.push(puff);
            group.add(puff);
        }

        /** kinds: raw pieces, e.g. ["fish"]; progress 0..1; time in seconds. */
        function show(kinds, inPan, progress, time) {
            const now = meal(kinds, inPan);
            Object.keys(foods).forEach(function (key) {
                foods[key].visible = foods[key] === now;
            });
            group.visible = true;
            spit.visible = !inPan;
            hearth.visible = inPan;
            kinds.forEach(function (kind) {
                paint[kind].color.copy(tones[kind][0]).lerp(tones[kind][1], Math.max(0, Math.min(1, progress)));
            });
            turning.rotation.x = time * 0.9;
            /* The cook shakes the pan now and then. */
            const shake = Math.max(0, Math.sin(time * 1.4) - 0.8) * 5;
            pan.position.z = 0.62 + Math.sin(time * 16) * 0.02 * shake;
            steam.forEach(function (puff, k) {
                const f = (time * 0.42 + k / steam.length) % 1, size = 0.14 + f * 0.36;
                puff.position.set(Math.sin(k * 2.4 + time * 0.6) * 0.10 + f * 0.16, (inPan ? RACK + 0.08 : BAR + 0.07) + f * 0.8, inPan ? 0.62 : 0);
                puff.scale.set(size, size, 1);
                puff.material.opacity = Math.sin(f * Math.PI) * 0.20 * (0.3 + 0.7 * progress);
            });
        }
        return { group: group, show: show, hide: function () {
            group.visible = false;
        } };
    }

    InselAdventure.CookingModel = { create: create, TONES: TONES };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.CookingModel;
    }
})(typeof window !== "undefined" ? window : globalThis);
