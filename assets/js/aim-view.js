/**
 * Insel Adventure - where the player aims: control mode, centre dot, marker and action sector.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            waterLevelAt, groundH, groundNormal, scene
        } = game;
        const { WildAbilities: { Peels, treeCan } } = InselAdventure;
        const $ = function (id) {
            return document.getElementById(id);
        };


        /* Control mode: steering with the mouse shows a small translucent
           dot in the middle of the picture and the aim heading decides the
           target in the sector; steering with keys, a gamepad or touch
           autofocuses the object nearest the sector's centre line. The last
           input used decides (ActionSector.inputMode). There is no focus
           ring: the autofocus only gets a small, quiet ground marker. */
        let inputMode = "auto";
        function aimHeading() {
            return Math.atan2(-Math.sin(game.S.yaw), -Math.cos(game.S.yaw));
        }
        function controlHeading() {
            return InselAdventure.ActionSector.heading(inputMode, game.S.face, aimHeading());
        }
        function setInputMode(kind) {
            const mode = InselAdventure.ActionSector.inputMode(kind);
            if (mode) {
                inputMode = mode;
            }
        }
        let aimDotState = "";
        function updateAimDot() {
            /* While bow, spear or rod is held, a ring in the middle fills with
               the draw/wind-up power; the white dots in the world, not this
               ring, show where the shot will land. */
            const aiming = game.ranged && game.ranged.aim.draw.drawing &&
        game.S && game.S.mode === "playing";
            const show = inputMode === "mouse" && game.S && game.S.mode === "playing" && !game.S.sleeping &&
        !document.body.classList.contains("dialogOpen");
            const valid = show && [game.S.toolAction, game.S.nearAction].some((one) => !!one && InselAdventure.ActionSector.inForward(
                game.S.px, game.S.pz, controlHeading(), one.x, one.z));
            const state = aiming ? "show bow" : show ? (valid ? "show valid" : "show") : "";
            if (state !== aimDotState) {
                aimDotState = state; $("aimDot").className = state;
            }
            if (aiming) {
                $("aimDot").style.setProperty("--draw",
                    game.ranged.aim.draw.power.toFixed(3));
            }
        }
        const focusMarker = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20),
            new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0,
                depthWrite: false, side: THREE.DoubleSide }));
        focusMarker.visible = false; focusMarker.renderOrder = 3;
        scene.add(focusMarker);
        const markerGoal = { on: false, x: 0, z: 0, y: null };
        let markerOpacity = 0;
        function fadeMarker(dt, tNow) {
            const on = markerGoal.on && inputMode !== "mouse";
            markerOpacity += ((on ? 1 : 0) - markerOpacity) * (1 - Math.exp(-dt * 9));
            focusMarker.material.opacity = markerOpacity * (0.42 + Math.sin(tNow * 2.2) * 0.08);
            focusMarker.visible = markerOpacity > 0.02;
            if (markerGoal.on) {
                if (markerGoal.y != null) {
                    focusMarker.position.set(markerGoal.x, markerGoal.y, markerGoal.z);
                    focusMarker.quaternion.setFromUnitVectors(_zAxis, _yAxis);
                } else {
                    layFlat(focusMarker, markerGoal.x, markerGoal.z, 0.15);
                }
            }
        }
        /* Lay a marker exactly on the ground surface (slope). */
        const _zAxis = new THREE.Vector3(0, 0, 1), _yAxis = new THREE.Vector3(0, 1, 0);
        function layFlat(mesh, x, z, yOff) {
            mesh.position.set(x, groundH(x, z) + (yOff || 0.12), z);
            mesh.quaternion.setFromUnitVectors(_zAxis, groundNormal(x, z).clone());
        }

        /* Action sector: while a tool is in hand, a 120-degree sector on
           the ground shows where E can act - near-invisible fill and a
           narrow round-cornered outline ribbon, following
           the terrain and the control heading (mouse aim or facing).
           Greenish with a valid target or context inside, reddish without.
           It is a hint at the edge of attention, never the picture itself. */
        const SECTOR_RINGS = 12, SECTOR_SEGS = 28;
        const sectorGeo = new THREE.BufferGeometry();
        sectorGeo.setAttribute("position", new THREE.BufferAttribute(
            new Float32Array((SECTOR_RINGS + 1) * (SECTOR_SEGS + 1) * 3), 3));
        (function () {
            const index = [];
            for (let r = 0; r < SECTOR_RINGS; r++) {
                for (let s = 0; s < SECTOR_SEGS; s++) {
                    const a = r * (SECTOR_SEGS + 1) + s, b = a + SECTOR_SEGS + 1;
                    index.push(a, b, a + 1, a + 1, b, b + 1);
                }
            }
            sectorGeo.setIndex(index);
        })();
        const sectorFill = new THREE.Mesh(sectorGeo, new THREE.MeshBasicMaterial({
            color: 0x9fe8b0, transparent: true, opacity: 0.02,
            depthWrite: false, side: THREE.DoubleSide }));
        sectorFill.visible = false; sectorFill.renderOrder = 2;
        sectorFill.frustumCulled = false;
        scene.add(sectorFill);
        /* The outline is a narrow ribbon on the ground, not a 1px line:
           about a third thicker than a hairline, with rounded joins - a
           small arc around the feet instead of a sharp apex and filleted
           corners where the sides meet the reach arc. */
        const SECTOR_EDGE_W = 0.055;
        const SECTOR_POINTS = SECTOR_SEGS + 17;
        const sectorLineGeo = new THREE.BufferGeometry();
        sectorLineGeo.setAttribute("position", new THREE.BufferAttribute(
            new Float32Array(SECTOR_POINTS * 2 * 3), 3));
        (function () {
            const index = [];
            for (let i = 0; i < SECTOR_POINTS; i++) {
                const a = i * 2, b = a + 1, c = ((i + 1) % SECTOR_POINTS) * 2, d = c + 1;
                index.push(a, b, c, b, d, c);
            }
            sectorLineGeo.setIndex(index);
        })();
        const sectorLine = new THREE.Mesh(sectorLineGeo, new THREE.MeshBasicMaterial({
            color: 0xeaffea, transparent: true, opacity: 0.38,
            depthWrite: false, side: THREE.DoubleSide }));
        sectorLine.visible = false; sectorLine.renderOrder = 3;
        sectorLine.frustumCulled = false;
        scene.add(sectorLine);
        /* shown: how far the sector is faded in. */
        const sectorState = { key: "", valid: false, on: false, reach: 0, shown: 0 };
        const SECTOR_LOOK = {
            valid: { fill: new THREE.Color(0x9fe8b0), line: new THREE.Color(0xd8ffd8), opacity: 0.022 },
            idle: { fill: new THREE.Color(0xe86a5a), line: new THREE.Color(0xffc0b0), opacity: 0.017 }
        };
        function hideActionSector() {
            sectorState.on = false;
            sectorState.key = "";
            sectorState.valid = false;
        }
        function fadeSector(dt) {
            const st = sectorState, look = st.valid ? SECTOR_LOOK.valid : SECTOR_LOOK.idle;
            const ease = 1 - Math.exp(-dt * 7);
            /* What appears has its right colour at once, later changes flow. */
            const tint = st.shown < 0.02 ? 1 : ease;
            st.shown += ((st.on ? 1 : 0) - st.shown) * ease;
            if (st.on) {
                sectorFill.material.color.lerp(look.fill, tint);
                sectorLine.material.color.lerp(look.line, tint);
            }
            sectorFill.material.opacity = look.opacity * st.shown;
            sectorLine.material.opacity = 0.38 * st.shown;
            sectorFill.visible = sectorLine.visible = st.shown > 0.02;
        }
        const Tools = InselAdventure.Tools, { Digs } = InselAdventure.ToolAbilities;
        /** What is around that the equipped tool could work on. */
        function sectorContext(act, windfall) {
            const tool = game.S.tools.equipped, reach = InselAdventure.ActionSector.reach(tool), targets = InselAdventure.ActionSector.targets(tool), ctx = {};
            const heading = controlHeading();
            function inside(x, z, r) {
                return InselAdventure.ActionSector.inSectorRadius(game.S.px, game.S.pz, heading, x, z, reach, r || 0);
            }
            const tree = game.S.nearTree;
            if (tree && !tree.felled && inside(tree.x, tree.z)) {
                if (tree.giant) {
                    ctx.giantTree = true;
                } else {
                    ctx.tree = true;
                }
                if (treeCan(tree, Peels)) {
                    ctx.birch = true;
                }
            }
            if (windfall && inside(windfall.x, windfall.z)) {
                ctx.trunk = true;
            }
            if (game.S.nearBoulder && inside(game.S.nearBoulder.x, game.S.nearBoulder.z, game.S.nearBoulder.s * 0.92)) {
                ctx.boulder = true;
            }
            if (targets.indexOf("rockFace") >= 0) {
                /* Whoever breaks rock breaks all of it: the sector turns green
                   for a stone pile and for a cliff wall, not only for boulders. */
                if (game.S.nearNode && InselAdventure.Wilds.ability(game.S.nearNode.type, InselAdventure.WildAbilities.Shatters) && inside(game.S.nearNode.x, game.S.nearNode.z)) {
                    ctx.stone = true;
                }
                if (game.mining.rockFaceHere()) {
                    ctx.rockFace = true;
                }
            }
            if (game.S.nearReed && inside(game.S.nearReed.x, game.S.nearReed.z)) {
                ctx.reed = true;
            }
            if (game.parts.aimed) {
                ctx.building = true;
            }
            if (act) {
                if (act.kind === "netAnimal") {
                    ctx.smallAnimal = true;
                }
                if (act.kind === "reap") {
                    ctx.grain = true;
                }
                if (act.kind === "till") {
                    ctx.fieldGround = true;
                }
                if (act.kind === "trench") {
                    ctx.ground = true;
                }
                if (act.kind === "sow") {
                    ctx.sowField = true;
                }
                if (act.kind === "butcher") {
                    ctx.carcass = true;
                }
                if (act.kind === "cutGrass") {
                    ctx.grass = true;
                }
                if (act.kind === "smash") {
                    ctx.boulder = true;
                }
                if (act.kind === "mine") {
                    ctx.rockFace = true;
                }
                if (act.kind === "smashStonePile") {
                    ctx.stone = true;
                }
            }
            if (targets.indexOf("water") >= 0 && game.angling.waterAhead()) {
                ctx.water = true;
            }
            if (targets.indexOf("animal") >= 0) {
                game.hunting.gameAround().forEach(function (a) {
                    if (!a.dead && inside(a.x, a.z)) {
                        ctx.animal = true;
                    }
                });
            }
            if (targets.indexOf("ground") >= 0) {
                /* An open pit can be deepened, planted or filled in. */
                if (game.S.nearHole && inside(game.S.nearHole.x, game.S.nearHole.z)) {
                    ctx.ground = true;
                } else if (!(Tools.held(game.S, Digs) && game.pits.shovelMode) && !game.pits.digBlockReason(game.pits.digSpot())) {
                    ctx.ground = true;
                }
            }
            if (!ctx.grass && targets.indexOf("grass") >= 0 && game.fields.tallGrassAhead()) {
                ctx.grass = true;
            }
            return ctx;
        }
        function updateActionSector(act, windfall) {
            const tool = game.S.tools.equipped;
            const dialogOpen = document.body.classList.contains("dialogOpen");
            if (game.ranged && game.ranged.aim.draw.drawing) {
                hideActionSector(); return;
            }
            if (!InselAdventure.ActionSector.DRAWN || !InselAdventure.ActionSector.shown({
                tool: tool, owned: !!game.S.tools[tool], mode: game.S.mode,
                swimming: game.S.swimming, diving: game.S.diving, climbing: !!game.climbing.climb,
                resting: game.S.resting, sleeping: game.S.sleeping, dialogOpen: dialogOpen
            })) {
                hideActionSector(); return;
            }
            const reach = InselAdventure.ActionSector.reach(tool);
            const valid = !!InselAdventure.ActionSector.applicable(tool, sectorContext(act, windfall));
            sectorState.valid = valid;
            sectorState.on = true;
            sectorState.reach = reach;
            /* Rebuild the terrain-following fan only when something moved. */
            const heading = controlHeading();
            const key = tool + "|" + Math.round(game.S.px * 100) + "|" + Math.round(game.S.pz * 100) +
        "|" + Math.round(heading * 200);
            if (key !== sectorState.key) {
                sectorState.key = key;
                const inner = Math.min(0.38, reach * 0.22);
                const pos = sectorGeo.attributes.position.array;
                let i = 0;
                for (let r = 0; r <= SECTOR_RINGS; r++) {
                    const dist = inner + (reach - inner) * r / SECTOR_RINGS;
                    for (let s = 0; s <= SECTOR_SEGS; s++) {
                        const heading2 = heading - InselAdventure.ActionSector.HALF +
              InselAdventure.ActionSector.HALF * 2 * s / SECTOR_SEGS;
                        const x = game.S.px + Math.sin(heading2) * dist;
                        const z = game.S.pz + Math.cos(heading2) * dist;
                        pos[i++] = x;
                        pos[i++] = Math.max(groundH(x, z), waterLevelAt(x, z)) + 0.14;
                        pos[i++] = z;
                    }
                }
                sectorGeo.attributes.position.needsUpdate = true;
                /* Outline path with rounded joins: inner arc, filleted outer
                   corners, reach arc. Fixed point count, see SECTOR_POINTS. */
                const fillet = Math.min(0.45, reach * 0.18), pts = [];
                function polar(angle, d) {
                    return [game.S.px + Math.sin(angle) * d, game.S.pz + Math.cos(angle) * d];
                }
                function bezier(p0, pc, p1) {
                    for (let k = 1; k <= 4; k++) {
                        const t = k / 4, u = 1 - t;
                        pts.push([u * u * p0[0] + 2 * u * t * pc[0] + t * t * p1[0],
                            u * u * p0[1] + 2 * u * t * pc[1] + t * t * p1[1]]);
                    }
                }
                const a0 = heading - InselAdventure.ActionSector.HALF, a1 = heading + InselAdventure.ActionSector.HALF;
                const inset = fillet / reach;
                pts.push(polar(a0, inner), polar(a0, reach - fillet));
                bezier(polar(a0, reach - fillet), polar(a0, reach), polar(a0 + inset, reach));
                for (let s2 = 1; s2 < SECTOR_SEGS; s2++) {
                    pts.push(polar(a0 + inset + (InselAdventure.ActionSector.HALF * 2 - inset * 2) * s2 / SECTOR_SEGS, reach));
                }
                bezier(polar(a1 - inset, reach), polar(a1, reach), polar(a1, reach - fillet));
                pts.push(polar(a1, inner));
                for (let s3 = 1; s3 < 8; s3++) {
                    pts.push(polar(a1 - InselAdventure.ActionSector.HALF * 2 * s3 / 8, inner));
                }
                const line = sectorLineGeo.attributes.position.array;
                let j = 0;
                for (let n = 0; n < SECTOR_POINTS; n++) {
                    const at = pts[n], prev = pts[(n + SECTOR_POINTS - 1) % SECTOR_POINTS];
                    const next = pts[(n + 1) % SECTOR_POINTS];
                    const tx = next[0] - prev[0], tz = next[1] - prev[1];
                    const tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
                    for (let side = -1; side <= 1; side += 2) {
                        const vx = at[0] + nx * SECTOR_EDGE_W / 2 * side;
                        const vz = at[1] + nz * SECTOR_EDGE_W / 2 * side;
                        line[j++] = vx;
                        line[j++] = Math.max(groundH(vx, vz), waterLevelAt(vx, vz)) + 0.17;
                        line[j++] = vz;
                    }
                }
                sectorLineGeo.attributes.position.needsUpdate = true;
            }
        }

        return {
            get inputMode() {
                return inputMode;
            }, controlHeading, setInputMode, updateAimDot, markerGoal, fadeMarker, hideActionSector, fadeSector,
            updateActionSector
        };
    }

    InselAdventure.AimView = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.AimView;
    }
})(typeof window !== "undefined" ? window : globalThis);
