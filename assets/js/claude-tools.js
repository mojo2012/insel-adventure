/**
 * Insel Adventure - what Claude can see and do in the running game.
 *
 * Every tool of tools/claude-link.js has its answer here. Looking changes
 * nothing. Changing things is in world-edits.js. Playing goes the way of the player: keys are pressed like on the
 * keyboard, places are reached like with the test jump on the map.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    const STALL = 120, MOST_STALLS = 30, MOST_NEAR = 60;   // ms a picture may take before it counts as a stall
    const DEG = Math.PI / 180;

    function round(value, digits) {
        const f = Math.pow(10, digits == null ? 1 : digits); return Math.round(value * f) / f;
    }
    function limit(value, low, high, otherwise) {
        return typeof value === "number" && isFinite(value) ? Math.min(high, Math.max(low, value)) : otherwise;
    }
    /** Compass degrees of a view (yaw) or of a way (dx, dz); north is -z. */
    function headingOf(yaw) {
        return round(((-yaw / DEG) % 360 + 360) % 360, 0) % 360;
    }
    function wayTo(dx, dz) {
        return round((Math.atan2(dx, -dz) / DEG + 360) % 360, 0) % 360;
    }
    function share(sorted, part) {
        return sorted.length ? round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))]) : 0;
    }
    /** Times of pictures [{ gap, logic, draw }] in ms as a short report. */
    function timing(frames) {
        function sorted(name) {
            return frames.map(function (f) {
                return f[name];
            }).sort(function (a, b) {
                return a - b;
            });
        }
        const gaps = sorted("gap"), sum = gaps.reduce(function (a, b) {
            return a + b;
        }, 0);
        return {
            pictures: frames.length, fps: sum ? round(frames.length * 1000 / sum) : 0,
            msPerPicture: { median: share(gaps, 0.5), p95: share(gaps, 0.95), p99: share(gaps, 0.99), longest: share(gaps, 1) },
            processorMs: { gameMedian: share(sorted("logic"), 0.5), gameP95: share(sorted("logic"), 0.95), drawMedian: share(sorted("draw"), 0.5), drawP95: share(sorted("draw"), 0.95) }
        };
    }

    function create(THREE, game) {
        const {
            S, scene, camera, renderer, atmosphere, terrain, places, sights, wildlife, sky, worldEdits,
            boundCode, togglePerf, teleportTo, startGame, saveGame, refreshHUD, groundH, waterDepthAt, rendererName
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };
        let pictures = [], measured = null;
        const stalls = [];
        let skipNext = true, drawnCount = 0, held = null;
        const started = performance.now();
        document.addEventListener("visibilitychange", function () {
            skipNext = true;
        });

        function pause(ms) {
            return new Promise(function (resolve) {
                setTimeout(resolve, ms);
            });
        }
        /** Until the game has moved on by two pictures; a slow computer gets time for it. */
        async function settled() {
            const from = drawnCount, until = performance.now() + 20000;
            await pause(150);
            while (drawnCount < from + 2 && !document.hidden && performance.now() < until) {
                await pause(50);
            }
        }
        function mustRun() {
            if (document.hidden) {
                throw new Error("The window of the game is hidden, so the game stands still. The user has to bring it to the front.");
            }
        }
        function mustPlay() {
            mustRun();
            if (S.mode !== "playing") {
                throw new Error("The game is not being played (mode: " + S.mode + "). Use game_start.");
            }
        }

        /* ---------- Looking ---------- */
        function place() {
            const out = { x: round(S.px), y: round(S.py), z: round(S.pz), heading: headingOf(S.yaw), lookingDown: round(S.pitch / DEG, 0), ground: round(groundH(S.px, S.pz)) };
            const cave = places.caveAt(S.px, S.pz, S.py);
            if (cave) {
                out.inside = cave.place.id;
            }
            return out;
        }
        /** The text a player can read now. */
        function screenText() {
            return ["hudLeft", "prompt", "toast", "saveNote", "craftHome", "errBox", "claudeNote"].map($).concat(Array.prototype.slice.call(document.querySelectorAll(".dlg.open, .open > .dlg, .overlay.open")))
                .filter(function (el) {
                    return el && el.offsetParent !== null || el && el.getClientRects().length && global.getComputedStyle(el).visibility !== "hidden" && Number(global.getComputedStyle(el).opacity) > 0;
                })
                .map(function (el) {
                    return el.innerText.replace(/\s*\n\s*/g, " | ").trim();
                })
                .filter(function (text, i, all) {
                    return text && all.indexOf(text) === i;
                }).join("\n").slice(0, 4000);
        }
        function graphics() {
            const c = renderer.domElement, webgpu = InselAdventure.WebGpu.active, chip = webgpu && renderer.backend.device.adapterInfo;
            return {
                renderer: webgpu ? "webgpu" : "webgl", chip: chip ? [chip.vendor, chip.architecture, chip.description].filter(Boolean).join(" ") : rendererName,
                quality: atmosphere.quality, qualityFixed: !!atmosphere.fixedQuality, drawnPixels: atmosphere.drawnSize().toArray().join("x"), canvasPixels: c.width + "x" + c.height,
                window: global.innerWidth + "x" + global.innerHeight, pixelRatio: global.devicePixelRatio, fps: InselAdventure.diagnostics ? InselAdventure.diagnostics.fps() : 0
            };
        }
        function state() {
            const inv = {}, w = sky.weatherNow;
            Object.keys(S.inv).forEach(function (k) {
                if (S.inv[k]) {
                    inv[k] = S.inv[k];
                }
            });
            return {
                mode: S.mode, hidden: document.hidden, place: place(),
                body: {
                    health: round(S.health), hunger: round(S.hunger), thirst: round(S.thirst), stamina: round(S.stamina), breath: round(S.breath), speed: round(S.speedNow, 2),
                    grounded: S.grounded, swimming: S.swimming, diving: S.diving, sleeping: S.sleeping, resting: S.restingOn || S.resting, sliding: !!S.skid, climbing: !!game.climb,
                    throughTheEyes: game.ownEyes.on, action: game.playerAction ? game.playerAction.type : null, torchSeconds: round(S.torch || 0, 0)
                },
                inventory: inv, tools: { inHand: S.tools.equipped, owned: Object.keys(S.tools).filter(function (k) {
                    return S.tools[k] === true;
                }) },
                clock: { day: S.day, hour: round(S.hour, 2), playedMinutes: round(S.playTime / 60, 0) },
                weather: { kind: w.kind, label: w.label, forced: !!sky.forced, rain: round(w.rain, 2), wind: round(w.wind, 2), fog: round(w.fog, 2), wet: round(w.wet, 2) },
                graphics: graphics(), language: InselAdventure.Texts.language, build: $("buildInfo").textContent, dialog: document.body.dataset.dialog || null, onScreen: screenText(),
                errors: InselAdventure.ClaudeLink.notes.filter(function (n) {
                    return n.kind === "error";
                }).length
            };
        }
        function screenshot(input) {
            mustRun();
            return new Promise(function (resolve, reject) {
                const timer = setTimeout(function () {
                    pictures = pictures.filter(function (p) {
                        return p !== want;
                    }); reject(new Error("No picture was drawn within 10 seconds."));
                }, 10000);
                const want = { width: limit(input.width, 200, 1920, 1280), done: function (image) {
                    clearTimeout(timer); resolve(Object.assign({ image: image }, { place: place(), hour: round(S.hour, 2) }));
                }, failed: reject };
                pictures.push(want);
            });
        }
        /**
         * The canvas right after drawing; later its content is gone. It has to be
         * exported first and made smaller afterwards: copied to another canvas, a
         * WebGPU canvas is black.
         */
        async function photograph(width) {
            const from = renderer.domElement, full = from.toDataURL("image/jpeg", 0.92);
            if (from.width <= width) {
                return full;
            }
            const image = new Image(), to = document.createElement("canvas");
            image.src = full;
            await image.decode();
            to.width = width; to.height = Math.max(1, Math.round(width * from.height / from.width));
            /** @type {CanvasRenderingContext2D} */ (to.getContext("2d")).drawImage(image, 0, 0, to.width, to.height);
            return to.toDataURL("image/jpeg", 0.85);
        }
        function around(input) {
            const radius = limit(input.radius, 1, 200, 20), found = [];
            function add(what, x, z, more) {
                const d = Math.hypot(x - S.px, z - S.pz);
                if (d <= radius) {
                    found.push(Object.assign({ what: what, distance: round(d), heading: wayTo(x - S.px, z - S.pz), x: round(x), z: round(z) }, more));
                }
            }
            worldEdits.thingsNear(S.px, S.pz, radius).forEach(function (t) {
                add(t.what, t.x, t.z, t);
            });
            wildlife.list().forEach(function (a) {
                add("animal", a.x, a.z, { kind: a.kind, dead: !!a.dead });
            });
            sights.forEach(function (s) {
                add("place", s.x, s.z, { name: s.name, found: !!s.found });
            });
            terrain.places.list.forEach(function (p) {
                add("site", p.x, p.z, { name: p.id, y: round(p.h) });
            });
            found.sort(function (a, b) {
                return a.distance - b.distance;
            });
            /* A dense forest must not push the few other things out of the list. */
            let trees = 0;
            const list = found.filter(function (f) {
                return !/tree/.test(f.what) || ++trees <= MOST_NEAR / 2;
            });
            return { from: place(), waterDepth: round(waterDepthAt(S.px, S.pz), 2), slope: round(terrain.slopeAt(S.px, S.pz), 2), found: list.slice(0, MOST_NEAR), leftOut: found.length - Math.min(list.length, MOST_NEAR) };
        }
        function named(o) {
            const names = [];
            for (let at = o; at && at !== scene; at = at.parent) {
                if (at.name || at === o) {
                    names.unshift(at.name || at.type);
                }
            }
            return names.join(" > ");
        }
        function madeBy(o) {
            while (o.parent && o.parent !== scene) {
                o = o.parent;
            }
            return InselAdventure.ClaudeLink.originOf(o) || "unknown (known after loading the page with the debug mode on)";
        }
        function shown(o) {
            for (; o; o = o.parent) {
                if (!o.visible) {
                    return false;
                }
            }
            return true;
        }
        /** What stands where one points: the few nearest things with their ids. */
        function closest(x, z) {
            return worldEdits.thingsNear(x, z, 6).map(function (t) {
                return Object.assign({ metresBeside: round(Math.hypot(t.x - x, t.z - z)) }, t);
            })
                .sort(function (a, b) {
                    return a.metresBeside - b.metresBeside;
                }).slice(0, 6);
        }
        function point(input) {
            const ray = new THREE.Raycaster(), hits = [];
            camera.updateMatrixWorld();
            ray.setFromCamera(new THREE.Vector2(limit(input.u, 0, 1, 0.5) * 2 - 1, 1 - limit(input.v, 0, 1, 0.5) * 2), camera);
            ray.camera = camera;
            scene.children.forEach(function (o) {
                /* Some things are made for their shader alone and cannot be hit. */
                try {
                    hits.push.apply(hits, ray.intersectObject(o, true).filter(function (h) {
                        return isFinite(h.distance) && shown(h.object);
                    }));
                } catch (e) { /* not a thing to point at */ }
            });
            hits.sort(function (a, b) {
                return a.distance - b.distance;
            });
            const first = hits.filter(function (h) {
                return h.distance < 200;
            })[0];
            return { from: place(), nearTheFirst: first ? closest(first.point.x, first.point.z) : [], hits: hits.slice(0, 6).map(function (h) {
                const m = Array.isArray(h.object.material) ? h.object.material[h.face ? h.face.materialIndex : 0] : h.object.material, p = h.object.geometry.attributes.position;
                return {
                    distance: round(h.distance, 2), x: round(h.point.x, 2), y: round(h.point.y, 2), z: round(h.point.z, 2), object: named(h.object), madeBy: madeBy(h.object), instance: h.instanceId,
                    material: m && { name: m.name || m.type, color: m.color ? "#" + m.color.getHexString() : null, transparent: m.transparent }, corners: p && p.count, data: Object.keys(h.object.userData)
                };
            }), note: "Leaves, grass and water are moved by their shaders and may lie a little beside what is seen." };
        }
        /** After every drawn picture: how long since the last one, and the processor's time in ms. */
        function frame(gap, logic, draw) {
            const info = renderer.info;
            drawnCount++;
            pictures.splice(0).forEach(function (want) {
                photograph(want.width).then(want.done, want.failed);
            });
            if (skipNext) {
                skipNext = false; return;
            }
            if (measured) {
                measured.frames.push({ gap: gap, logic: logic, draw: draw });
                measured.calls = info.render.drawCalls || info.render.calls; measured.triangles = info.render.triangles;
                if (!info.autoReset) {
                    info.reset();
                }
            }
            if (gap > STALL && S.mode === "playing") {
                stalls.push({ at: performance.now(), ms: round(gap, 0), gameMs: round(logic, 0), drawMs: round(draw, 0), x: round(S.px, 0), z: round(S.pz, 0) });
                if (stalls.length > MOST_STALLS) {
                    stalls.shift();
                }
            }
        }
        async function measure(input) {
            mustRun();
            if (measured) {
                throw new Error("A measurement is already running.");
            }
            const kept = renderer.info.autoReset;
            let out;
            measured = { frames: [], calls: 0, triangles: 0 };
            renderer.info.autoReset = false;   // whole pictures, not single passes
            renderer.info.reset();
            try {
                await pause(limit(input.seconds, 1, 30, 5) * 1000);
            } finally {
                out = measured; measured = null; renderer.info.autoReset = kept;
            }
            const now = performance.now();
            const memory = performance.memory;
            const report = Object.assign(timing(out.frames), {
                drawCalls: out.calls, triangles: out.triangles, graphics: graphics(), place: place(),
                computer: { processors: navigator.hardwareConcurrency, heapMegabytes: memory ? round(memory.usedJSHeapSize / 1048576, 0) : null },
                loadedMinutes: round((now - started) / 60000), stalls: stalls.map(function (s) {
                    const t = Object.assign({ secondsAgo: round((now - s.at) / 1000, 0) }, s); delete t.at; return t;
                })
            });
            if (input.parts) {
                report.parts = await measureParts();
            }
            return report;
        }
        async function measureParts() {
            mustPlay();
            const open = !!(game.perfMeter && game.perfMeter.open), until = performance.now() + 220000;
            if (!open) {
                togglePerf();
            }
            try {
                game.perfMeter.start();
                while (game.perfMeter.test && performance.now() < until) {
                    await pause(200);
                }
                return game.perfMeter.lines || ["Not finished: every picture takes too long."];
            } finally {
                if (!open && game.perfMeter.open) {
                    togglePerf();
                }
            }
        }

        /* ---------- Playing ---------- */
        const FIXED = { escape: "Escape", enter: "Enter" };
        function codeOf(action) {
            const code = FIXED[action] || (/^[0-9]$/.test(action) ? "Digit" + action : boundCode(action));
            if (!code) {
                throw new Error("No key belongs to '" + action + "'.");
            }
            return code;
        }
        function key(type, code) {
            document.body.dispatchEvent(new KeyboardEvent(type, { code: code, key: code, bubbles: true, cancelable: true }));
        }
        function letGo(why) {
            if (!held) {
                return;
            }
            const was = held;
            held = null;
            was.codes.forEach(function (code) {
                key("keyup", code);
            });
            was.done(why);
        }
        /* The hands of the player come first. */
        ["keydown", "pointerdown"].forEach(function (type) {
            global.addEventListener(type, function (e) {
                if (e.isTrusted) {
                    letGo("the user took over");
                }
            }, true);
        });
        global.addEventListener("blur", function () {
            letGo("the window lost the focus");
        });
        /** @param {any} input @param {string} [who] name of the helper */
        async function press(input, who) {
            mustRun();
            if (held) {
                throw new Error("Keys are already being held.");
            }
            const codes = (Array.isArray(input.actions) ? input.actions : []).map(codeOf), from = place(), x = S.px, z = S.pz;
            if (!codes.length) {
                throw new Error("Name at least one action.");
            }
            show(phrase("claude.playing", { who: who || link.who }));
            const ended = await new Promise(function (resolve) {
                held = { codes: codes, done: resolve };
                codes.forEach(function (code) {
                    key("keydown", code);
                });
                setTimeout(function () {
                    letGo("time is over");
                }, limit(input.seconds, 0.05, 20, 0.1) * 1000);
            });
            show();
            await settled();
            return { ended: ended, from: from, to: place(), metres: round(Math.hypot(S.px - x, S.pz - z)), mode: S.mode, dialog: document.body.dataset.dialog || null, onScreen: screenText() };
        }
        function look(input) {
            mustPlay();
            if (typeof input.heading === "number") {
                S.yaw = -input.heading * DEG;
            }
            if (typeof input.turn === "number") {
                S.yaw -= input.turn * DEG;
            }
            if (typeof input.pitch === "number") {
                S.pitch = limit(input.pitch, -40, 70, 0) * DEG;
            }
            return place();
        }
        function placeNamed(text) {
            const all = sights.map(function (s) {
                    return { name: s.name, x: s.x, z: s.z };
                }).concat(terrain.places.list.map(function (p) {
                    return { name: p.id, x: p.x + (p.ux || 0) * 4, z: p.z + (p.uz || 0) * 4 };   // in front of the mouth or door
                })), want = text.toLowerCase();
            const hit = all.filter(function (p) {
                return p.name.toLowerCase() === want;
            })[0] || all.filter(function (p) {
                return p.name.toLowerCase().indexOf(want) >= 0;
            })[0];
            if (!hit) {
                throw new Error("No such place. There are: " + all.map(function (p) {
                    return p.name;
                }).join(", "));
            }
            return hit;
        }
        /** @param {any} input @param {string} [who] name of the helper */
        function teleport(input, who) {
            mustPlay();
            const to = input.place ? placeNamed(String(input.place)) : { x: Number(input.x), z: Number(input.z) };
            if (!isFinite(to.x) || !isFinite(to.z)) {
                throw new Error("Give x and z, or the name of a place.");
            }
            const y = Number(input.y), deep = input.y != null && places.caveAt(to.x, to.z, y);
            if (input.y != null && !deep) {
                throw new Error("There is no open cave at this height. Without y the ground counts.");
            }
            if (!teleportTo(to, to.name ? phrase("claude.jumpTo", { who: who || link.who, name: to.name }) : phrase("claude.jump", { who: who || link.who }))) {
                throw new Error("Not possible now (asleep, or outside of the map).");
            }
            if (deep) {
                S.py = places.floorAt(to.x, to.z, y); saveGame("action");
            }
            places.refresh();
            return { place: place(), name: to.name };
        }
        function change(input) {
            if (input.hour != null || input.weather) {
                mustPlay();
            }
            if (input.weather && input.weather !== "natural" && !InselAdventure.WeatherModel.KINDS[input.weather]) {
                throw new Error("Unknown weather.");
            }
            if (input.hour != null) {
                if (S.sleeping) {
                    throw new Error("The player is asleep.");
                }
                const hour = limit(input.hour, 0, 23.99, S.hour);
                /* Time only goes forward: crops, fires and work count on it. */
                if (hour < S.hour) {
                    S.day++;
                }
                S.hour = hour;
            }
            if (input.weather) {
                sky.forced = input.weather === "natural" ? null : input.weather;
            }
            if (input.quality) {
                const button = document.querySelector('[data-quality="' + ["auto", "low", "medium", "high"].filter(function (q) {
                    return q === input.quality;
                })[0] + '"]');
                if (!button) {
                    throw new Error("Unknown quality.");
                }
                button.click();
            }
            refreshHUD();
            return settled().then(function () {
                const s = state(); return { clock: s.clock, weather: s.weather, graphics: s.graphics };
            });
        }
        /** @param {any} input @param {string} [who] name of the helper */
        function edit(input, who) {
            mustPlay();
            const out = worldEdits.change(input.changes, input.why, who || link.who);
            skipNext = true;
            return settled().then(function () {
                return out;
            });
        }
        /** @param {any} input @param {string} [who] name of the helper */
        function undo(input, who) {
            mustPlay();
            if (input.list) {
                return { backups: worldEdits.listed() };
            }
            const out = worldEdits.undo(input.backup, input.anyway === true, who || link.who);
            skipNext = true;
            return settled().then(function () {
                return out;
            });
        }
        async function begin() {
            if (!InselAdventure.WebGpu || !$("menuOverlay").classList.contains("open") && S.mode === "menu") {
                throw new Error("The island is still loading.");
            }
            if (S.mode === "menu") {
                startGame();
            }
            await settled();
            return state();
        }
        function reload(input) {
            const mp = game.multiplayer, playing = S.mode === "playing";
            if (mp && mp.role) {
                throw new Error("Not during a game with others.");
            }
            if (playing && !saveGame("action")) {
                throw new Error("The game could not be saved, so the page was not loaded again.");
            }
            setTimeout(function () {
                const other = input.renderer && document.querySelector('[data-renderer="' + (input.renderer === "webgpu" ? "webgpu" : "webgl") + '"]');
                if (other && (input.renderer === "webgpu") !== InselAdventure.WebGpu.active) {
                    other.click();
                } else {
                    InselAdventure.WebGpu.again(playing);
                }
            }, 150);
            return { reloading: true };
        }

        /* ---------- The line ---------- */
        /**
         * The names on the sign; the same name twice counts its sessions.
         * @param {string[]} names
         */
        function listed(names) {
            const /** @type {{ name: string, times: number }[]} */ counted = [];
            names.forEach(function (name) {
                const at = counted.filter(function (one) {
                    return one.name === name;
                })[0];
                if (at) {
                    at.times++;
                } else {
                    counted.push({ name: name, times: 1 });
                }
            });
            return counted.map(function (one) {
                return one.times > 1 ? one.name + " \u00d7" + one.times : one.name;
            }).join(" + ");
        }
        /**
         * The small plate that tells the player who is looking.
         * @param {string} [text]
         */
        function show(text) {
            const plate = $("claudeNote"), names = link.names;
            plate.hidden = !link.connected;
            plate.textContent = text || (names.length > 1 ? phrase("claude.hereMany", { who: listed(names) }) : phrase("claude.here", { who: listed(names) }));
        }
        const TOOLS = {
            game_state: state, game_screenshot: screenshot, game_around: around, game_point: point, game_performance: measure,
            game_errors: function () {
                return { notes: InselAdventure.ClaudeLink.notes.map(function (n) {
                    return { kind: n.kind, times: n.times, secondsAgo: round((Date.now() - n.last) / 1000, 0), text: n.text };
                }), box: $("errBox").textContent };
            },
            game_press: press, game_look: look, game_teleport: teleport, game_set: change, game_change: edit, game_undo: undo, game_start: begin, game_reload: reload
        };
        const link = new InselAdventure.ClaudeLink({
            /* Not while the island is loading, unless something went wrong there. */
            wanted: function () {
                return game.debug && (!game.beginning || InselAdventure.ClaudeLink.notes.some(function (n) {
                    return n.kind === "error";
                }));
            },
            handle: function (name, input, who) {
                if (!Object.prototype.hasOwnProperty.call(TOOLS, name)) {
                    throw new Error("The game does not know " + name + ". It may be older than the tool.");
                }
                return TOOLS[name](input, who);
            },
            changed: function (connected) {
                if (!connected) {
                    letGo("the line is gone");
                } show();
            }
        });

        return {
            frame, link
        };
    }

    InselAdventure.ClaudeTools = { create: create, timing: timing, headingOf: headingOf, wayTo: wayTo };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ClaudeTools;
    }
})(typeof window !== "undefined" ? window : globalThis);
