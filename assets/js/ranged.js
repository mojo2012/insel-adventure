/**
 * Insel Adventure - whatever is held to aim and let go to fly: bow, spear, fishing rod.
 *
 * Holding the button draws the string, winds up the throw or takes the rod back, while the camera
 * slides to the side (player-view.js), so the arc of the flight is seen from the side instead of
 * foreshortened from behind. White dots show the flight with its drop, a ring where it ends; both
 * follow the aim and the growing power, and nothing flies farther than its range. Mouse, finger,
 * arrow keys and the right stick aim; letting go looses it along the dots; Esc, the right mouse
 * button or another tool lowers it without spending anything.
 *
 * Nothing in here knows what flies. A tool can be aimed when it has an ability of the kind Aimed
 * (tool.js): its numbers say how it flies, and it is asked
 *
 *   lacks(game)        what is missing to begin, as a text; "" when nothing is
 *   away(game)         it is out already: the spear sticks somewhere, the line is in the water
 *   stops(game, point) what of its own ends the flight, an animal say; ground, water, trees and rocks always do
 *   lands(game, path)  would it achieve something where it ends? Otherwise the ring is red
 *   loosed(game, shot) it is let go: { from, velocity, dir, speed, drawn, path, lands }
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    /**
     * @typedef {{ x: number, y: number, z: number }} Point
     * @typedef {{ points: Point[], impact: Point, hit: string | null, every: number }} Path every: seconds from point to point
     * @typedef {{ from: Point, velocity: Point, dir: Point, speed: number }} Flight
     * @typedef {Flight & { drawn: number, path: Path, lands: boolean }} Shot
     */

    /** @param {any} THREE @param {any} game */
    function create(THREE, game) {
        const {
            S, clamp, scene, camera, tire, toast, sfx, noiseBurst, waterLevelAt, groundH, forestStreamer, treeRegistry, boulders, beginAction
        } = game;
        const { BowAim, Tools, PlayerAnimation, GameData } = InselAdventure, { Aimed } = InselAdventure.ToolAbilities;
        const DRAW = GameData.hunting.draw, AIM = GameData.ranged, { ring: RING, dots: DOTS, sway: SWAY, starts: STARTS, stops: STOPS, sounds: SOUNDS } = AIM;
        const TRUNK = STOPS.trunk, MILLISECONDS = 1000;

        /** @type {{ draw: any, source: string | null, kind: string | null, skill: any, elevation: number, loose: boolean, watching: number }} */
        const aim = {
            draw: new BowAim.Draw(), source: null, kind: null, skill: null, elevation: 0,
            loose: false,   // let go already, it flies as soon as it is drawn far enough
            watching: 0     // seconds the camera still looks after the shot (player-view.js)
        };
        /** @returns {boolean} */
        function isAiming() {
            return aim.draw.drawing;
        }
        /** Can this tool be aimed here and now? @param {string | null} kind */
        function canAim(kind) {
            const skill = Tools.skill(kind, Aimed);
            return !!skill && S.mode === "playing" && !S.sleeping && S.tools[skill.tool] && S.tools.equipped === kind && !S.swimming && !S.diving &&
                !game.climbing.climb && !S.skid && !S.resting && S.grounded && game.input.stance.want < 2 &&
                !document.body.classList.contains("dialogOpen") && !game.menus.choiceMenuOpen() &&
                !game.openCabinet && !S.inventoryOpen && !S.logbookOpen && !skill.away(game);
        }
        /** Begin to aim. @param {string} kind @param {string} source "key", "mouse", "touch", "padKey": whose letting go looses it */
        function startAim(kind, source) {
            if (isAiming() || !canAim(kind)) {
                return false;
            }
            const skill = Tools.skill(kind, Aimed);
            const lacks = skill.lacks(game) || (S.stamina < skill.settings.stamina ? phrase("huntingActions.exhaustedRestSitDown") : "");
            if (lacks) {
                toast(lacks);
                sfx.denied();
                return false;
            }
            if (game.playerAction && !game.MOVES[game.playerAction.type].upper) {
                game.playerAction = null;
            }
            /* Keys, touch and gamepad aim where the figure faces; the mouse
               already aims with the view, so its direction stays. */
            if (game.inputMode !== "mouse") {
                S.yaw = S.face + Math.PI;
            }
            Object.assign(aim, { kind, skill, source, elevation: skill.settings.raise, loose: false });
            aim.draw.start();
            noiseBurst(SOUNDS.draw[0], skill.settings.sound, SOUNDS.draw[1]);
            return true;
        }
        /** The same with what is in the hand. @param {string} [source] */
        function holdAim(source) {
            return startAim(S.tools.equipped, source || "key");
        }
        function putDown() {
            aim.source = null;
            aim.kind = null;
            hideFlight();
        }
        /** Lower it without a shot; nothing is spent. @param {boolean} [quiet] */
        function cancelAim(quiet) {
            if (!aim.draw.cancel()) {
                return false;
            }
            putDown();
            if (!quiet) {
                noiseBurst(...SOUNDS.lower);
            }
            return true;
        }
        /** Raise or lower the shot. @param {number} by radians */
        function tilt(by) {
            aim.elevation = clamp(aim.elevation + by, AIM.tilt[0], AIM.tilt[1]);
        }
        /**
         * Where the shot starts and how fast it leaves right now, sway of a long hold included,
         * so the white dots and the real flight always agree.
         * @param {number} tNow @returns {Flight}
         */
        function aimShot(tNow) {
            const sway = aim.draw.sway();
            const yaw = S.yaw + Math.sin(tNow / SWAY.side) * sway;
            const pitch = -aim.elevation + Math.cos(tNow / SWAY.rise) * sway * SWAY.up;
            const dir = BowAim.direction(yaw, pitch), speed = BowAim.speedFor(aim.skill.settings, aim.draw.power);
            const shoulderY = S.py - game.footing.sink + game.input.stance.eye - STARTS.below;
            return {
                from: { x: S.px + dir.x * STARTS.ahead, y: shoulderY + dir.y * STARTS.ahead, z: S.pz + dir.z * STARTS.ahead },
                velocity: { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, dir, speed
            };
        }
        /** Trunk or boulder at a point, or null: everything stops at both. @param {number} x @param {number} y @param {number} z */
        function solidAt(x, y, z) {
            /** @param {any} at @param {number | undefined} r @param {number | undefined} height */
            const trunk = function (at, r, height) {
                const foot = groundH(at.x, at.z);
                return Math.hypot(x - at.x, z - at.z) < Math.max(TRUNK.least, r || TRUNK.radius) &&
                    y > foot && y < foot + Math.min(height || TRUNK.height, TRUNK.most) * TRUNK.share;
            };
            if (forestStreamer.entriesNear(x, z, TRUNK.near).some((/** @type {any} */ e) => trunk(e, e.r, e.height))) {
                return "tree";
            }
            if (treeRegistry.some((/** @type {any} */ t) => !t.felled && Math.abs(t.x - x) <= TRUNK.near && Math.abs(t.z - z) <= TRUNK.near &&
                trunk(t, t.collider && t.collider.r, t.height))) {
                return "tree";
            }
            return boulders.some((/** @type {any} */ rock) => !rock.gone && Math.abs(x - rock.x) < rock.s && Math.abs(z - rock.z) < rock.s &&
                Math.hypot(x - rock.x, z - rock.z) < rock.s * STOPS.rock.wide &&
                y < groundH(rock.x, rock.z) + rock.s * STOPS.rock.high) ? "rock" : null;
        }
        /** What a point of the flight would hit. @param {any} skill @param {Point} p @returns {string | null} */
        function stopAt(skill, p) {
            const own = skill.stops(game, p);
            if (own || solidAt(p.x, p.y, p.z)) {
                return own || "solid";
            }
            const water = waterLevelAt(p.x, p.z), ground = groundH(p.x, p.z);
            return p.y <= water && water > ground ? "water" : p.y <= ground + STOPS.ground ? "ground" : null;
        }
        /** The whole flight of a shot. @param {any} skill @param {Flight} shot @returns {Path} */
        function flight(skill, shot) {
            return BowAim.trajectory(shot.from, shot.velocity, (/** @type {Point} */ p) => stopAt(skill, p), skill.settings.range);
        }

        /* A row of round dots along the arc, drawn over the world so the landing point stays visible, with a ring and dot where
           it ends. Dots, not a line: from the side camera each dot is a step of the flight, and the gaps between them show how
           fast and how far it still carries. The dot has a dark rim so it reads against a bright sky. */
        const PER_DOT = 3, ROUND = 2 * Math.PI, { width: WIDTH, rim, disc } = DOTS.picture, MIDDLE = WIDTH / 2;
        const trajGeo = new THREE.BufferGeometry();
        trajGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DOTS.most * PER_DOT), PER_DOT));
        const trajLine = (function () {
            const cv = document.createElement("canvas"); cv.width = cv.height = WIDTH;
            const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
            c.beginPath(); c.arc(MIDDLE, MIDDLE, rim, 0, ROUND);
            c.fillStyle = "rgba(30,26,20,0.55)"; c.fill();
            c.beginPath(); c.arc(MIDDLE, MIDDLE, disc, 0, ROUND);
            c.fillStyle = "rgba(255,255,255,0.98)"; c.fill();
            const dots = new THREE.Points(trajGeo, new THREE.PointsMaterial({
                map: new THREE.CanvasTexture(cv), size: DOTS.size, sizeAttenuation: true,
                transparent: true, opacity: RING.opacity, depthTest: false, depthWrite: false }));
            dots.visible = false; dots.renderOrder = 20;
            dots.frustumCulled = false;
            scene.add(dots);
            return dots;
        })();
        const impactMark = new THREE.Group();
        const impactRing = new THREE.Mesh(new THREE.RingGeometry(RING.inner, RING.outer, RING.sides),
            new THREE.MeshBasicMaterial({ color: RING.good, transparent: true, opacity: RING.opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
        const impactDot = new THREE.Mesh(new THREE.CircleGeometry(RING.dot, RING.sides), impactRing.material);
        impactMark.add(impactRing, impactDot);
        impactMark.visible = false; impactMark.renderOrder = 21;
        impactRing.renderOrder = 21; impactDot.renderOrder = 21;
        scene.add(impactMark);
        function hideFlight() {
            trajLine.visible = false;
            impactMark.visible = false;
        }
        /** @param {number} tNow */
        function showFlight(tNow) {
            const path = flight(aim.skill, aimShot(tNow)), spacing = aim.skill.settings.dots;
            let count = 0;
            /* The first dot waits until the shot has left the figure. */
            let walked = -DOTS.free;
            for (let i = 1; i < path.points.length && count < DOTS.most; i++) {
                const a = /** @type {Point} */ (path.points[i - 1]), b = /** @type {Point} */ (path.points[i]);
                walked += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
                if (walked < spacing) {
                    continue;
                }
                walked = 0;
                trajGeo.attributes.position.setXYZ(count++, b.x, b.y, b.z);
            }
            trajGeo.setDrawRange(0, count);
            trajGeo.attributes.position.needsUpdate = true;
            trajLine.visible = count > 0;
            impactRing.material.color.set(aim.skill.lands(game, path) ? RING.good : RING.bad);
            impactMark.position.set(path.impact.x, path.impact.y, path.impact.z);
            impactMark.quaternion.copy(camera.quaternion);
            /* The ring grows with its distance, so a far landing point reads as clearly as a near one. */
            const far = impactMark.position.distanceTo(camera.position);
            impactMark.scale.setScalar((1 + Math.sin(tNow * RING.beats) * RING.pulse) * clamp(far * RING.grows, 1, RING.most));
            impactMark.visible = !!path.hit;
        }

        /** Let it go along the white dots. */
        function releaseAim() {
            if (!isAiming()) {
                return false;
            }
            const skill = aim.skill, flies = aimShot(performance.now() / MILLISECONDS), path = flight(skill, flies);
            const /** @type {Shot} */ shot = { ...flies, drawn: aim.draw.power, path, lands: skill.lands(game, path) };
            aim.draw.release();
            putDown();
            S.face = Math.atan2(shot.dir.x, shot.dir.z);
            aim.watching = GameData.camera.aiming.watches;
            noiseBurst(SOUNDS.loose[0], skill.settings.sound + SOUNDS.loose[1], SOUNDS.loose[2]);
            skill.loosed(game, shot);
            return true;
        }
        /** The mouse button is up: a mere click still draws far enough for a real shot. */
        function releaseClick() {
            if (isAiming() && aim.draw.held < DRAW.click) {
                aim.loose = true;
            } else {
                releaseAim();
            }
        }
        /** The arm goes on from where the aim has it. @param {any} skill @param {Shot} shot @param {(() => void) | null} done when it is at its farthest */
        function swing(skill, shot, done) {
            beginAction(skill.move, { x: S.px + Math.sin(S.face), z: S.pz + Math.cos(S.face), r: 0.4, stay: true }, done);
            if (game.playerAction) {
                game.playerAction.t = PlayerAnimation.aimedAt(shot.drawn, skill.move);
            }
        }
        /** Advance the draw, the arrow-key aim and the white dots. @param {number} dt @param {number} tNow */
        function updateAim(dt, tNow) {
            if (!isAiming()) {
                hideFlight(); return;
            }
            if (!canAim(aim.kind)) {
                cancelAim(true); return;
            }
            tire(aim.draw.step(dt));
            S.face = S.yaw + Math.PI;
            /* Arrow keys aim while holding: left/right turn, up/down raise and lower the shot (WASD still walks, slowly). */
            const keys = game.input.keys;
            S.yaw += dt * AIM.keys.turn * (Number(!!keys.ArrowLeft) - Number(!!keys.ArrowRight));
            tilt(dt * AIM.keys.tilt * (Number(!!keys.ArrowUp) - Number(!!keys.ArrowDown)));
            if (S.stamina <= 0) {
                cancelAim(true);
                toast(aim.skill.says("tired"));
            } else if (aim.loose && aim.draw.held >= DRAW.click) {
                releaseAim();
            } else {
                showFlight(tNow);
            }
        }

        return {
            aim, isAiming, canAim, startAim, holdAim, cancelAim, releaseAim, releaseClick, tilt, swing, solidAt, flight, updateAim
        };
    }

    InselAdventure.Ranged = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Ranged;
    }
})(typeof window !== "undefined" ? window : globalThis);
