/**
 * Insel Adventure - a running multiplayer game: hosting and joining by room code,
 * the other players in the world, chat, and what is sent and taken over.
 * The rules without a browser are in multiplayer.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            showLoading, reducedMotion, config, models, terrain, groundH, scene, hammerRocks, updateHammerRock, forestStreamer,
            reedBeds, boulders, updateBoulderVisual, tallGrass, tallGrassView, pParts, refreshToolVisibility, seaLife, pondLife, forage, nodes,
            emptyNode, palmTrees, trenches, S, parts, entities,
            initAudio, refreshToolBelt, toast, refreshHUD, bowAim, bowDrawing, remoteShot, palmNuts, showNuts, appleCrop, isPlantedAppleHole,
            plantedAppleTree, showApples, showAllWildApples, absHours, deadwood, restoreFelled, showReeds, farm,
            leadRivers, showTrenches, startGame, saveGame, saveNum, applySave, stance, gearBook, tracks
        } = game;
        const { WildAbilities: { Shaken, treeCan } } = InselAdventure;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Multiplayer (PeerJS room code) =================
           Peer-to-peer co-op without an own server: the host's browser is
           authoritative for world, time and weather; the free public PeerJS
           broker only introduces the peers, game traffic is direct WebRTC.
           A room is a short code (INSEL-XXXX) mapping to a deterministic
           PeerJS id. Guests receive the host's world as a save snapshot,
           spawn beside the host and keep their own inventory; their local
           save is never written while visiting, so leaving (page reload)
           returns to their own island untouched. Player states sync at
           15 Hz with interpolation; world changes (felled trees, gathered
           nodes, built structures, holes, bases, rocks) travel as additive
           deltas derived from the save format, best-effort. */
        const MP = InselAdventure.Multiplayer;
        const /** @type {any} */ mp = {
            role: null,            // null | "host" | "guest"
            tint: null,            // own random garment tint for this session
            peer: null, code: null, name: "", seat: 0, myId: "host",
            conns: {},             // host: guestId -> {conn, name, seat}
            hostConn: null,        // guest: connection to the host
            players: {},           // id -> {name, seat} (including self)
            remotes: {},           // id -> remote avatar record
            sendTimer: 0, worldTimer: 0, worldDirty: false, worldSentAt: 0,
            snapshotApplied: false, hostClosed: false, reconnects: 0,
            leaveArmed: false, busy: false,
            chatHistory: [], chatHistAt: -1, chatHintAt: 0
        };
        function mpEl(id) {
            return $(id);
        }
        function mpStatus(text, isError) {
            const el = mpEl("mpStatus");
            if (el) {
                el.textContent = text || ""; el.classList.toggle("error", !!isError);
            }
        }
        const MP_NAME_KEY = "insel-adventure-player-name";
        function mpStoredName() {
            try {
                return MP.sanitizeName(window.localStorage.getItem(MP_NAME_KEY) || "", "");
            } catch (e) {
                return "";
            }
        }
        function mpSetName(name, persist) {
            const clean = MP.sanitizeName(name, "");
            ["mpNameInput", "playerNameInput"].forEach(function (id) {
                const input = mpEl(id);
                if (input && input.value !== clean) {
                    input.value = clean;
                }
            });
            if (persist && clean) {
                try {
                    window.localStorage.setItem(MP_NAME_KEY, clean);
                } catch (e) { /* private mode */ }
            }
            return clean;
        }
        function mpMyName() {
            const input = mpEl("mpNameInput");
            const start = mpEl("playerNameInput");
            const name = MP.sanitizeName(
                (input && input.value) || (start && start.value) || mpStoredName(),
                mp.role === "host" ? phrase("multiplayer.host") : phrase("multiplayer.guest"));
            mpSetName(name, true);
            return name;
        }
        /* Own name plate: only in multiplayer, never in single player.
           Other players see it through their remote avatar of us. */
        let mpOwnSprite = null, mpOwnSpriteKey = "";
        function mpUpdateOwnNamePlate() {
            const show = !!mp.role && S.mode === "playing";
            /* Own garment takes the session tint in multiplayer and its normal
               colour again in single player. */
            if (pParts.clothMesh && pParts.clothMesh.material.color) {
                const want = show && mp.tint ? mp.tint : "#ffffff";
                if (pParts.clothMesh.material.color.getHexString() !== want.slice(1)) {
                    pParts.clothMesh.material.color.set(want);
                }
            }
            if (!show) {
                if (mpOwnSprite) {
                    mpOwnSprite.visible = false;
                } return;
            }
            const name = mp.name || mpMyName();
            const key = name + "|" + mp.seat + "|" + (mp.tint || "");
            if (!mpOwnSprite || mpOwnSpriteKey !== key) {
                if (mpOwnSprite) {
                    scene.remove(mpOwnSprite);
                }
                mpOwnSprite = mpNameSprite(name, mp.tint || MP.colorForSeat(mp.seat));
                mpOwnSpriteKey = key;
                scene.add(mpOwnSprite);
            }
            mpOwnSprite.visible = true;
            mpOwnSprite.position.set(S.px, S.py + 2.05, S.pz);
        }
        function mpRefreshUI() {
            const live = !!mp.role;
            mpEl("mpSetup").style.display = live ? "none" : "";
            mpEl("mpCodeBox").classList.toggle("show", mp.role === "host" && !!mp.code);
            if (mp.code) {
                mpEl("mpCode").textContent = mp.code;
            }
            mpEl("btnMpLeave").hidden = !live;
            mpEl("mpChatLog").classList.toggle("show", live);
            mpEl("mpChatRow").classList.toggle("show", live);
            if (!live) {
                mpChatClose();
            }
            mpChatBarShow();
            const list = mpEl("mpPlayers");
            list.innerHTML = "";
            Object.keys(mp.players).map(function (id) {
                return mp.players[id];
            })
                .sort(function (a, b) {
                    return a.seat - b.seat;
                })
                .forEach(function (p) {
                    const li = document.createElement("li");
                    const dot = document.createElement("span");
                    dot.className = "dot"; dot.style.background = p.tint || MP.colorForSeat(p.seat);
                    li.appendChild(dot);
                    li.appendChild(document.createTextNode(p.name));
                    const role = document.createElement("span");
                    role.className = "mpRole";
                    role.textContent = p.seat === 0 ? phrase("multiplayer.host") : phrase("multiplayer.guest");
                    li.appendChild(role);
                    list.appendChild(li);
                });
            const hud = mpEl("mpHud");
            if (live && S.mode === "playing") {
                hud.classList.add("show");
                const head = mp.role === "host"
                    ? phrase("multiplayer.roomCodeCountMax", { code: mp.code, count: Object.keys(mp.players).length, MAX_PLAYERS: MP.MAX_PLAYERS })
                    : phrase("multiplayer.guestNameCountMax", { name: (mp.players.host || {}).name || phrase("multiplayer.host"), count: Object.keys(mp.players).length, MAX_PLAYERS: MP.MAX_PLAYERS });
                hud.innerHTML = "";
                const title = document.createElement("div"); title.textContent = head;
                hud.appendChild(title);
                /* The chat itself stands above the tool belt, not up here. */
            } else {
                hud.classList.remove("show");
            }
        }
        /* ---- MMO chat above the tool belt ----
           Enter opens the text line over the belt, Enter again sends to
           everyone and closes it, Esc cancels. The last messages stand
           above the line for a while and fade out; while typing they
           stay. The multiplayer dialog keeps the longer history. */
        let mpChatFade = null;
        /* The bar holds the line and the messages: there in multiplayer and,
           for the debug commands, in single player with the debug mode on. */
        let chatBarLive = false;
        function mpChatBarShow() {
            const live = !!mp.role || !!game.debug;
            if (live === chatBarLive) {
                return;
            }
            chatBarLive = live;
            mpEl("chatBar").classList.toggle("live", live);
            if (!live) {
                mpChatClose();
            }
        }
        function mpChatMeasure() {
            document.body.style.setProperty("--chatH", mpEl("chatBar").offsetHeight + "px");
        }
        function mpChatShowFeed() {
            const feed = mpEl("chatFeed");
            if (!feed.children.length) {
                return;
            }
            feed.classList.add("show");
            document.body.classList.add("chatFeed");
            mpChatMeasure();
            if (mpChatFade) {
                clearTimeout(mpChatFade);
            }
            if (!document.body.classList.contains("chatOpen")) {
                mpChatFade = setTimeout(function () {
                    feed.classList.remove("show");
                    document.body.classList.remove("chatFeed");
                }, 9000);
            }
        }
        function mpChatLine(parent, name, text, system, className) {
            const div = document.createElement("div");
            if (className) {
                div.className = className + (system ? " system" : "");
            }
            if (system) {
                div.textContent = text;
            } else {
                const b = document.createElement("b"); b.textContent = name + ": ";
                div.appendChild(b); div.appendChild(document.createTextNode(text));
            }
            parent.appendChild(div);
            return div;
        }
        function mpChat(name, text, system) {
            const log = mpEl("mpChatLog");
            mpChatLine(log, name, text, system);
            while (log.children.length > 40) {
                log.removeChild(log.firstChild);
            }
            log.scrollTop = log.scrollHeight;
            const feed = mpEl("chatFeed");
            mpChatLine(feed, name, text, system, "chatLine");
            while (feed.children.length > 6) {
                feed.removeChild(feed.firstChild);
            }
            mpChatShowFeed();
            mpRefreshUI();
        }
        function mpChatOpen() {
            if (!mp.role && !game.debug) {
                return;
            }
            mpChatBarShow();
            mpEl("chatWho").textContent = (mp.name || mpMyName()) + ":";
            mpEl("chatForm").hidden = false;
            document.body.classList.add("chatOpen");
            mpChatShowFeed();
            mpChatMeasure();
            mp.chatHistAt = -1;
            mpEl("chatInput").focus();
        }
        function mpChatClose() {
            const form = mpEl("chatForm");
            if (!form || form.hidden) {
                return;
            }
            form.hidden = true;
            document.body.classList.remove("chatOpen");
            const input = mpEl("chatInput");
            input.value = "";
            if (document.activeElement === input) {
                input.blur();
            }
            mpChatShowFeed();   /* the feed fades from here */
        }
        /* Enter only opens the chat while really playing: no dialog, no
           menu, no build list or choice in front of it, and not while
           typing somewhere else. Those keep their own Enter. */
        function mpChatCanOpen(e) {
            const tag = e.target && e.target.tagName;
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
                return false;
            }
            if (e.target && e.target.isContentEditable) {
                return false;
            }
            if (S.mode !== "playing" || S.buildOpen || S.inventoryOpen || S.logbookOpen) {
                return false;
            }
            if (document.body.classList.contains("dialogOpen")) {
                return false;
            }
            if (document.getElementById("settingsOverlay").classList.contains("open")) {
                return false;
            }
            if (mpEl("minimap").classList.contains("expanded")) {
                return false;
            }
            if (game.settingsOpen || game.helpOpen || game.restartDialogOpen || game.bindingCapture) {
                return false;
            }
            if (game.choiceMenuOpen && game.choiceMenuOpen()) {
                return false;
            }
            if (game.findOpen && game.findOpen()) {
                return false;
            }
            if (game.openCabinet) {
                return false;
            }
            return true;
        }
        /* Multiplayer lives in the settings, on its own tab. */
        function mpOpen() {
            const settings = document.getElementById("btnSettings");
            if (settings && !document.getElementById("settingsOverlay").classList.contains("open")) {
                settings.click();
            }
            const tab = document.querySelector('#settingsTabs button[data-tab="multiplayer"]');
            if (tab) {
                tab.click();
            }
            mpRefreshUI();
        }
        function mpClose() {
            /* No focus left behind in the hidden dialog: keys typed into the
               chat or code field would otherwise never reach the game. */
            const /** @type {any} */ active = document.activeElement;
            if (active && mpEl("mpOverlay").contains(active)) {
                active.blur();
            }
        }
        function mpPeerError(err) {
            const type = err && err.type ? err.type : "";
            if (type === "peer-unavailable") {
                mpStatus(phrase("multiplayer.noGameFoundRoom"), true);
            } else if (type === "unavailable-id") {
                mpStatus(phrase("multiplayer.roomCodeAlreadyTaken"));
                return true;   // host retries with a fresh code
            } else if (type === "network" || type === "server-error" ||
                 type === "socket-error" || type === "socket-closed") {
                mpStatus(phrase("multiplayer.matchmakingServiceCantReached"), true);
            } else if (type === "browser-incompatible") {
                mpStatus(phrase("multiplayer.browserDoesNotSupport"), true);
            } else {
                mpStatus(type ? phrase("multiplayer.connectionFailedTypePlease", { type }) : phrase("multiplayer.connectionFailedPleaseTry"), true);
            }
            mp.busy = false;
            mpEl("btnMpHost").disabled = false;
            mpEl("btnMpJoin").disabled = false;
            return false;
        }
        function mpRequirePeer() {
            if (typeof window.Peer === "function") {
                return true;
            }
            mpStatus(phrase("multiplayer.multiplayerLibraryCouldNot"), true);
            return false;
        }
        function mpSend(conn, msg) {
            try {
                if (conn && conn.open) {
                    conn.send(msg);
                }
            } catch (e) { /* peer gone */ }
        }
        function mpBroadcast(msg, exceptId) {
            Object.keys(mp.conns).forEach(function (id) {
                if (id !== exceptId) {
                    mpSend(mp.conns[id].conn, msg);
                }
            });
        }
        function mpLocalState() {
            return MP.encodeState({
                x: S.px, y: S.py, z: S.pz, face: S.face, speed: S.speedNow || 0,
                tool: S.tools.equipped, low: stance.low,
                swim: S.swimming, dive: S.diving, rest: S.resting && !(game.restMove && game.restMove.walk),
                bed: (InselAdventure.Abilities.SleepingPlace.of(S.restingOn) || {}).pose === "edge", lay: S.resting && game.restMove ? game.restMove.lay : 0,
                ground: S.grounded, skid: S.skid, climb: game.climbing.shown(game.player.rotation.x),
                act: bowDrawing() ? bowAim.weapon.move
                    : game.playerAction && game.playerAction.t > 0 ? game.playerAction.type : null,
                aim: bowDrawing() ? bowAim.draw.power : 0,
                pitch: bowDrawing() ? bowAim.elevation : 0
            });
        }
        function mpQueueWorld() {
            if (mp.role) {
                mp.worldDirty = true;
            }
        }
        function mpSendWorld() {
            const snapshot = saveGame("snapshot");
            if (!snapshot) {
                return;
            }
            const msg = { t: "world", id: mp.myId, w: MP.pickWorld(snapshot) };
            if (mp.role === "host") {
                mpBroadcast(msg);
            } else if (mp.role === "guest") {
                mpSend(mp.hostConn, msg);
            }
            mp.worldDirty = false;
            mp.worldSentAt = performance.now();
        }

        /* ---- remote avatars ---- */
        function mpNameSprite(name, color) {
            const canvas = document.createElement("canvas");
            canvas.width = 256; canvas.height = 64;
            const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
            ctx.font = "900 30px system-ui, sans-serif";
            const w = Math.min(240, ctx.measureText(name).width + 36);
            ctx.fillStyle = "rgba(9,34,42,.72)";
            ctx.beginPath();
            if (ctx.roundRect) {
                ctx.roundRect((256 - w) / 2, 10, w, 44, 22);
            } else {
                ctx.rect((256 - w) / 2, 10, w, 44);
            }
            ctx.fill();
            ctx.fillStyle = color;
            ctx.beginPath(); ctx.arc((256 - w) / 2 + 20, 32, 8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#f4f1e6"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(name, 128 + 10, 33);
            const texture = new THREE.CanvasTexture(canvas);
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
                map: texture, transparent: true, depthTest: false }));
            sprite.scale.set(1.9, 0.475, 1);
            sprite.position.y = 2.05;
            sprite.renderOrder = 20;
            return sprite;
        }
        function mpEnsureRemote(id, name, seat, tint) {
            if (id === mp.myId) {
                return null;
            }
            let remote = mp.remotes[id];
            if (remote) {
                if (name && remote.name !== name) {
                    remote.name = name;
                    remote.root.remove(remote.sprite);
                    remote.sprite = mpNameSprite(name, remote.tint || MP.colorForSeat(seat));
                    remote.root.add(remote.sprite);
                }
                return remote;
            }
            const model = InselAdventure.PlayerModel.create(THREE, { models, coarse: true });
            const garment = MP.sanitizeTint(tint) || MP.colorForSeat(seat);
            const tintColor = new THREE.Color(garment);
            /* Garment only: shirt, sleeves and trousers take the player's tint;
               skin, hair and leather keep their own colours. */
            if (model.parts.clothMesh) {
                model.parts.clothMesh.material = model.parts.clothMesh.material.clone();
                model.parts.clothMesh.material.color.copy(tintColor);
            }
            const ring = new THREE.Mesh(
                new THREE.RingGeometry(0.34, 0.44, 28),
                new THREE.MeshBasicMaterial({ color: tintColor, transparent: true,
                    opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.06;
            model.root.add(ring);
            const sprite = mpNameSprite(name || phrase("multiplayer.player"), garment);
            model.root.add(sprite);
            model.root.visible = false;
            scene.add(model.root);
            remote = {
                id: id, name: name || phrase("multiplayer.player"), seat: seat, tint: garment, root: model.root,
                parts: model.parts, sprite: sprite,
                animation: InselAdventure.PlayerAnimation.create(THREE, model.parts,
                    { reducedMotion: reducedMotion }),
                walker: new tracks.Walker(), grasp: new InselAdventure.ClimbHolds.Grasp(game.climbing.climber()), way: 0, interp: new MP.Interpolator(140), lastSeen: 0, tool: "hand"
            };
            mp.remotes[id] = remote;
            return remote;
        }
        function mpRemoveRemote(id) {
            const remote = mp.remotes[id];
            if (!remote) {
                return;
            }
            scene.remove(remote.root);
            delete mp.remotes[id];
        }
        /** The edge somebody else goes over. @param {any} e */
        function ledgeOf(e) {
            return { x: e.x, y: e.y, z: e.z, nx: Math.sin(e.a), nz: Math.cos(e.a) };
        }
        /** The climb of somebody else as the animation wants it (see pullingUp there for h and d). @param {any} remote @param {any} c */
        function climbOf(remote, c) {
            const edge = c.edge && InselAdventure.ClimbHolds.into(remote.root, c.edge);
            return { way: remote.way, side: 0, radius: c.kind === "trunk" ? c.radius : 0, ledge: edge && { h: edge.y, d: edge.z } };
        }
        function mpUpdateRemotes(dt, tNow) {
            const now = performance.now();
            Object.keys(mp.remotes).forEach(function (id) {
                const remote = mp.remotes[id];
                const s = remote.interp.sample(now);
                if (!s || now - remote.lastSeen > 6000) {
                    remote.root.visible = false; return;
                }
                remote.root.visible = true;
                const c = s.climb, tool = c ? "hand" : s.tool;   // climbing takes both hands
                remote.way += Math.abs(s.y - remote.root.position.y) < 1 ? s.y - remote.root.position.y : 0;
                remote.root.position.set(s.x, s.y, s.z);
                remote.root.rotation.set(c ? c.lean : 0, s.face, 0, "YXZ");
                if (remote.tool !== tool) {
                    remote.tool = tool;
                    Object.keys(remote.parts.handTools).forEach(function (type) {
                        remote.parts.handTools[type].visible = type === tool;
                    });
                    remote.parts.rightFistMesh.visible = tool !== "hand";
                    remote.parts.rightOpenMesh.visible = tool === "hand";
                }
                remote.animation.update(dt, {
                    time: tNow, speed: s.speed, face: s.face, grounded: s.ground,
                    vy: 0, landed: 0, wading: false, swimming: s.swim, diving: s.dive,
                    torch: false, climb: c && climbOf(remote, c),
                    holds: remote.grasp.update(dt, remote.root, c && c.kind !== "ledge" && c.kind !== "free" ? c : null, c && c.edge ? ledgeOf(c.edge) : null),
                    carrying: tool !== "hand" ? tool : null,
                    skid: s.skid,
                    ground: function (x, z) {
                        if (!s.skid) {
                            return 0;
                        }
                        const c = Math.cos(s.face), n = Math.sin(s.face);
                        return groundH(s.x + c * x + n * z, s.z - n * x + c * z) - s.y;
                    },
                    rest: s.rest ? { t: 99, leaving: false, asleep: s.lay === 1 ? 1 : 0, lay: s.lay || 0, on: s.bed ? "edge" : "ground" } : null, low: s.low,
                    action: s.aim > 0.02
                        ? { type: (InselAdventure.Tools.skill(s.tool, InselAdventure.ToolAbilities.Weapon) || { move: "shoot" }).move,
                            t: InselAdventure.PlayerAnimation.aimedAt(s.aim), pitch: s.pitch || 0, walk: 0 }
                        : s.act ? { type: s.act, t: tNow % 0.7, walk: 0 } : null,
                    fishing: false, reeling: false, bite: false
                });
                if (!s.swim && !s.dive && !s.rest && !s.skid && !c) {
                    tracks.follow(remote.walker, { parts: remote.parts, animation: remote.animation, x: s.x, y: s.y, z: s.z, face: s.face, grounded: s.ground, low: s.low });
                }
            });
        }

        /* ---- shared world deltas ---- */
        function mpNear(list, x, z, dist) {
            return list.some(function (item) {
                return Math.hypot(item.x - x, item.z - z) < dist;
            });
        }
        /** Joins received state into the own one; `take` only runs when there is news. */
        function mpJoinState(merge, own, received, take) {
            if (received === undefined) {
                return;
            }
            const joined = merge(own, received);
            if (JSON.stringify(joined) !== JSON.stringify(own)) {
                take(joined);
            }
        }
        function mpApplyWorld(w, fromHost) {
            if (!w) {
                return;
            }
            if (fromHost && isFinite(w.day) && isFinite(w.hour)) {
                /* Host time is authoritative (weather and season follow from it). */
                S.day = Math.max(1, Math.floor(w.day));
                S.hour = ((w.hour % 24) + 24) % 24;
            }
            restoreFelled(w.felled);
            if (w.forestFelled) {
                forestStreamer.restoreFelled(w.forestFelled);
            }
            if (Array.isArray(w.nodes)) {
                w.nodes.slice(0, 4000).forEach(function (nd) {
                    if (!Array.isArray(nd)) {
                        return;
                    }
                    const n = nodes[nd[0]];
                    if (!n || !n.available || treeCan(n.tree, Shaken)) {
                        return;
                    }
                    emptyNode(n, saveNum(nd[1], (InselAdventure.Items.settings(n.type, InselAdventure.ItemAbilities.Gathered) || { respawn: 600 }).respawn, 1, 3600));
                });
            }
            function buildMissing(list, entries, dist, room, build) {
                if (!Array.isArray(entries)) {
                    return;
                }
                entries.slice(0, 400).forEach(function (entry) {
                    if (!Array.isArray(entry) || !isFinite(entry[0]) || !isFinite(entry[1])) {
                        return;
                    }
                    if (mpNear(list, entry[0], entry[1], dist)) {
                        return;
                    }
                    if (room) {
                        forestStreamer.addExclusion(entry[0], entry[1], dist + 0.4);
                    }
                    build(entry);
                });
            }
            gearBook.merge(w.treeGear);
            InselAdventure.EntityWorld.upgrade(w);
            InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) {
                if (!Kind.shared) {
                    return;
                }
                const read = InselAdventure.EntityWorld.read, entries = w[Kind.saveAs], saves = InselAdventure.Entities.savers(Kind).length > 0;
                const room = InselAdventure.Entities.settings(Kind.id, InselAdventure.Abilities.Placement), apart = room && room.area ? 2.5 : 1.2;   // no two of a kind so close
                buildMissing(entities.of(Kind.id), entries, apart, !!room, function (entry) {
                    entities.place(Kind.id, read(Kind, entry));
                });
                /* States travel with the delta, like what is in a chest, tools included. The host then
                   broadcasts the merged world back, which settles every copy. */
                if (saves && Array.isArray(entries)) {
                    entries.slice(0, 200).forEach(function (/** @type {any} */ entry) {
                        const sent = read(Kind, entry), mine = sent && entities.of(Kind.id).find(function (/** @type {any} */ e) {
                            return Math.hypot(e.x - sent.x, e.z - sent.z) < 1.2;
                        });
                        if (mine) {
                            mine.merge(sent.saved);
                        }
                    });
                }
            });
            if (Array.isArray(w.bases) && w.bases.length) {
                const known = {};
                parts.serialize().forEach(function (entry) {
                    known[JSON.stringify(entry)] = 1;
                });
                const fresh = w.bases.filter(function (entry) {
                    return !known[JSON.stringify(entry)];
                });
                if (fresh.length) {
                    parts.restore(fresh);
                    parts.footprints(function (x, z) {
                        forestStreamer.exclusions.push({ x: x, z: z, r: 2.9 });
                    });
                    forestStreamer.rebuildLoaded();
                }
            }
            if (Array.isArray(w.trenches)) {
                const redug = trenches.restore(w.trenches);
                if (redug.size) {
                    leadRivers(redug); showTrenches(redug, true);
                }
            }
            if (Array.isArray(w.boulders)) {
                w.boulders.slice(0, 2000).forEach(function (entry) {
                    if (!Array.isArray(entry)) {
                        return;
                    }
                    const b = boulders[entry[0]];
                    if (!b || !isFinite(entry[1])) {
                        return;
                    }
                    const hits = Math.max(0, Math.min(b.hitsLeft, Math.floor(entry[1])));
                    if (hits !== b.hitsLeft) {
                        b.hitsLeft = hits; updateBoulderVisual(b);
                    }
                });
            }
            if (Array.isArray(w.rocks)) {
                w.rocks.slice(0, 4000).forEach(function (entry) {
                    if (!Array.isArray(entry)) {
                        return;
                    }
                    const rock = hammerRocks[entry[0]];
                    if (!rock || !isFinite(entry[1])) {
                        return;
                    }
                    const hits = Math.max(0, Math.min(rock.hitsLeft, Math.floor(entry[1])));
                    if (hits !== rock.hitsLeft) {
                        rock.hitsLeft = hits; updateHammerRock(rock);
                    }
                });
            }
            mpJoinState(MP.mergeTimes, seaLife.serializeCollected(), w.seaCollected, function (list) {
                seaLife.restoreCollected(list, absHours());
            });
            mpJoinState(MP.mergeTimes, pondLife.pond.serialize(), w.frogs, function (list) {
                pondLife.pond.restore(list, absHours());
            });
            mpJoinState(MP.mergeTimes, forage.serializeCollected(), w.forageCollected, function (list) {
                forage.restoreCollected(list, absHours());
            });
            mpJoinState(MP.mergeTimes, reedBeds.serialize(), w.reeds, function (list) {
                showReeds(reedBeds.restore(list, absHours()));
            });
            mpJoinState(MP.mergeCuts, tallGrass.serialize(), w.tallGrass, function (list) {
                tallGrass.restore(list, absHours());
                tallGrassView.refresh();
            });
            mpJoinState(MP.mergeFarm, farm.serialize(), w.farm, function (state) {
                farm.restore(state, absHours());
            });
            mpJoinState(MP.mergeApples, appleCrop.serialize(), w.appleCrop, function (list) {
                appleCrop.restore(list, absHours());
                showAllWildApples();
                entities.with(InselAdventure.Abilities.Growth).forEach(function (/** @type {any} */ hole) {
                    if (isPlantedAppleHole(hole)) {
                        showApples(plantedAppleTree(hole));
                    }
                });
            });
            mpJoinState(MP.mergeNuts, palmNuts.serialize(), w.palmNuts, function (list) {
                palmNuts.restore(list, absHours());
                palmTrees.forEach(showNuts);
            });
            mpJoinState(MP.mergeLeft, game.deadwoodCut, w.deadwoodCut, function (left) {
                game.deadwoodCut = left;
                deadwood.rebuild();
            });
        }

        /* ---- hosting ---- */
        function mpHost(attempt) {
            if (!mpRequirePeer() || mp.busy) {
                return;
            }
            if (mp.role === "guest") {
                mpStatus(phrase("multiplayer.currentlyGuestGameDisconnect"), true);
                return;
            }
            if (S.mode === "menu") {
                startGame();
            }
            mp.busy = true;
            mpEl("btnMpHost").disabled = true;
            mpEl("btnMpJoin").disabled = true;
            const code = MP.randomCode();
            mpStatus(phrase("multiplayer.openingRoom"));
            const peer = new window.Peer(MP.peerIdForCode(code), { debug: 0 });
            mp.peer = peer;
            const openTimer = setTimeout(function () {
                if (mp.role !== "host" && mp.peer === peer) {
                    mpStatus(phrase("multiplayer.matchmakingServiceNotResponding"), true);
                    mp.busy = false;
                    mpEl("btnMpHost").disabled = false;
                    mpEl("btnMpJoin").disabled = false;
                    try {
                        peer.destroy();
                    } catch (e) { /* gone */ }
                }
            }, 20000);
            peer.on("open", function () {
                clearTimeout(openTimer);
                mp.busy = false;
                mp.role = "host"; mp.code = code; mp.seat = 0; mp.myId = "host";
                mp.name = mpMyName();
                mp.tint = MP.randomTint();
                mp.players = { host: { name: mp.name, seat: 0, tint: mp.tint } };
                mpStatus(phrase("multiplayer.hostingGameGiveRoom"));
                mpChat("", phrase("multiplayer.roomCodeOpenWaiting", { code }), true);
                toast(phrase("multiplayer.multiplayerRunningRoomCode", { code }));
                mpRefreshUI();
            });
            peer.on("connection", function (conn) {
                mpHostConnection(conn);
            });
            peer.on("error", function (err) {
                if (err && err.type === "unavailable-id" && (attempt || 0) < 5) {
                    try {
                        peer.destroy();
                    } catch (e) { /* already gone */ }
                    mp.busy = false;
                    mpHost((attempt || 0) + 1);
                    return;
                }
                if (mp.role !== "host") {
                    mp.busy = false; mpPeerError(err);
                }
            });
            peer.on("disconnected", function () {
                if (mp.role === "host") {
                    mpStatus(phrase("multiplayer.lostConnectionMatchmakingService"), true);
                    try {
                        peer.reconnect();
                    } catch (e) { /* stays offline */ }
                }
            });
        }
        function mpFreeSeat() {
            const taken = {};
            Object.keys(mp.players).forEach(function (id) {
                taken[mp.players[id].seat] = 1;
            });
            for (let seat = 1; seat < MP.MAX_PLAYERS; seat++) {
                if (!taken[seat]) {
                    return seat;
                }
            }
            return -1;
        }
        function mpHostConnection(conn) {
            let greeted = false;
            const timer = setTimeout(function () {
                if (!greeted) {
                    try {
                        conn.close();
                    } catch (e) { /* gone */ }
                }
            }, 12000);
            conn.on("data", function (raw) {
                const msg = MP.validateMessage(raw);
                if (!msg) {
                    return;
                }
                if (!greeted) {
                    if (msg.t !== "hello") {
                        return;
                    }
                    greeted = true;
                    clearTimeout(timer);
                    const seat = mpFreeSeat();
                    if (seat < 0) {
                        mpSend(conn, { t: "full" });
                        setTimeout(function () {
                            try {
                                conn.close();
                            } catch (e) { /* gone */ }
                        }, 300);
                        return;
                    }
                    const id = conn.peer;
                    let tint = MP.sanitizeTint(msg.tint) || MP.randomTint();
                    const takenTints = Object.keys(mp.players).map(function (pid) {
                        return mp.players[pid].tint;
                    });
                    if (takenTints.indexOf(tint) >= 0) {
                        tint = MP.GARMENT_TINTS.filter(function (c) {
                            return takenTints.indexOf(c) < 0;
                        })[0] || tint;
                    }
                    mp.conns[id] = { conn: conn, name: msg.name, seat: seat, tint: tint };
                    mp.players[id] = { name: msg.name, seat: seat, tint: tint };
                    mpEnsureRemote(id, msg.name, seat, tint);
                    mpSend(conn, {
                        t: "welcome", v: MP.PROTOCOL, id: id, seat: seat, tint: tint,
                        islandSize: config.islandSize,
                        players: Object.keys(mp.players).map(function (pid) {
                            return { id: pid, name: mp.players[pid].name,
                                seat: mp.players[pid].seat, tint: mp.players[pid].tint };
                        }),
                        snapshot: saveGame("snapshot")
                    });
                    mpBroadcast({ t: "join", id: id, name: msg.name, seat: seat, tint: tint }, id);
                    mpChat("", phrase("multiplayer.nameHasJoined", { name: msg.name }), true);
                    toast(phrase("multiplayer.nameHasJoinedGame", { name: msg.name }));
                    mpRefreshUI();
                    return;
                }
                const guest = mp.conns[conn.peer];
                if (!guest) {
                    return;
                }
                if (msg.t === "state") {
                    const remote = mpEnsureRemote(conn.peer, guest.name, guest.seat);
                    if (remote) {
                        remote.interp.push(msg.s, performance.now()); remote.lastSeen = performance.now();
                    }
                    mpBroadcast({ t: "state", id: conn.peer, s: msg.s }, conn.peer);
                } else if (msg.t === "world") {
                    mpApplyWorld(msg.w, false);
                    saveGame();
                    mpQueueWorld();
                } else if (msg.t === "shot") {
                    remoteShot(msg.shot);
                    mpBroadcast({ t: "shot", id: conn.peer, shot: msg.shot }, conn.peer);
                } else if (msg.t === "chat") {
                    mpChat(guest.name, msg.text);
                    mpBroadcast({ t: "chat", id: conn.peer, name: guest.name, text: msg.text }, conn.peer);
                }
            });
            conn.on("close", function () {
                clearTimeout(timer);
                const guest = mp.conns[conn.peer];
                if (!guest) {
                    return;
                }
                delete mp.conns[conn.peer];
                delete mp.players[conn.peer];
                mpRemoveRemote(conn.peer);
                mpBroadcast({ t: "leave", id: conn.peer, name: guest.name, seat: guest.seat });
                mpChat("", phrase("multiplayer.nameHasLeftGame", { name: guest.name }), true);
                toast(phrase("multiplayer.nameHasLeftGame", { name: guest.name }));
                mpRefreshUI();
            });
            conn.on("error", function () { /* close follows */ });
        }

        /* ---- joining ---- */
        function mpJoin(codeInput) {
            if (!mpRequirePeer() || mp.busy) {
                return;
            }
            if (mp.role === "host") {
                mpStatus(phrase("multiplayer.currentlyHostingGameDisconnect"), true);
                return;
            }
            const code = MP.normalizeCode(codeInput);
            if (!code) {
                mpStatus(phrase("multiplayer.notValidRoomCode"), true);
                return;
            }
            mp.busy = true;
            mp.code = code;
            mp.hostClosed = false;
            mpEl("btnMpHost").disabled = true;
            mpEl("btnMpJoin").disabled = true;
            mpStatus(phrase("multiplayer.connectingRoomCode", { code }));
            const peer = new window.Peer({ debug: 0 });
            mp.peer = peer;
            const openTimer = setTimeout(function () {
                if (mp.role !== "guest" && mp.peer === peer) {
                    mpStatus(phrase("multiplayer.matchmakingServiceNotResponding"), true);
                    mpResetGuest();
                }
            }, 20000);
            peer.on("open", function () {
                clearTimeout(openTimer);
                const conn = peer.connect(MP.peerIdForCode(code), { reliable: true });
                mp.hostConn = conn;
                let welcomed = false;
                const timer = setTimeout(function () {
                    if (!welcomed) {
                        mpStatus(phrase("multiplayer.hostNotRespondingTheir"), true);
                        mpResetGuest();
                    }
                }, 15000);
                conn.on("open", function () {
                    if (!mp.tint) {
                        mp.tint = MP.randomTint();
                    }
                    mpSend(conn, { t: "hello", v: MP.PROTOCOL, name: mpMyName(), tint: mp.tint });
                });
                conn.on("data", function (raw) {
                    const msg = MP.validateMessage(raw);
                    if (!msg) {
                        return;
                    }
                    if (msg.t === "full") {
                        clearTimeout(timer);
                        mpStatus(phrase("multiplayer.gameAlreadyFull4"), true);
                        mpResetGuest();
                    } else if (msg.t === "welcome") {
                        welcomed = true;
                        clearTimeout(timer);
                        mpOnWelcome(msg);
                    } else if (msg.t === "state") {
                        const p = mp.players[msg.id];
                        const remote = mpEnsureRemote(msg.id, p ? p.name : phrase("multiplayer.player"),
                            p ? p.seat : 1, p ? p.tint : null);
                        if (remote) {
                            remote.interp.push(msg.s, performance.now()); remote.lastSeen = performance.now();
                        }
                    } else if (msg.t === "shot") {
                        remoteShot(msg.shot);
                    } else if (msg.t === "world") {
                        mpApplyWorld(msg.w, true);
                    } else if (msg.t === "chat") {
                        mpChat(msg.name, msg.text);
                    } else if (msg.t === "join") {
                        mp.players[msg.id] = { name: msg.name, seat: msg.seat, tint: msg.tint };
                        mpEnsureRemote(msg.id, msg.name, msg.seat, msg.tint);
                        mpChat("", phrase("multiplayer.nameHasJoined", { name: msg.name }), true);
                        toast(phrase("multiplayer.nameHasJoined", { name: msg.name }));
                        mpRefreshUI();
                    } else if (msg.t === "leave") {
                        delete mp.players[msg.id];
                        mpRemoveRemote(msg.id);
                        mpChat("", phrase("multiplayer.nameHasLeftGame", { name: msg.name }), true);
                        mpRefreshUI();
                    } else if (msg.t === "host-close") {
                        mp.hostClosed = true;
                        mpChat("", phrase("multiplayer.hostHasEndedGame"), true);
                        mpStatus(phrase("multiplayer.hostHasEndedGameDisconnect"), true);
                        toast(phrase("multiplayer.hostHasEndedGame"));
                    }
                });
                conn.on("close", function () {
                    clearTimeout(timer);
                    if (mp.role !== "guest" || mp.hostClosed) {
                        return;
                    }
                    if (mp.reconnects < 5) {
                        mp.reconnects++;
                        mpStatus(phrase("multiplayer.connectionLostAttemptReconnects", { reconnects: mp.reconnects }), true);
                        mp.busy = false;
                        setTimeout(function () {
                            if (mp.role === "guest" && !mp.hostClosed) {
                                mpJoin(mp.code);
                            }
                        }, 2500);
                    } else {
                        mpStatus(phrase("multiplayer.connectionHostWasLost"), true);
                        toast(phrase("multiplayer.lostConnectionHost"));
                    }
                });
                conn.on("error", function () { /* close follows */ });
            });
            peer.on("error", function (err) {
                if (mp.role === "guest" && err && err.type === "peer-unavailable" && mp.reconnects > 0) {
                    return;
                }
                mpPeerError(err);
                if (mp.role !== "guest") {
                    mpResetGuest();
                }
            });
        }
        function mpResetGuest() {
            mp.busy = false;
            mpEl("btnMpHost").disabled = false;
            mpEl("btnMpJoin").disabled = false;
            if (mp.peer && mp.role !== "guest") {
                try {
                    mp.peer.destroy();
                } catch (e) { /* gone */ }
                mp.peer = null;
            }
        }
        function mpOnWelcome(msg) {
            mp.busy = false;
            mp.reconnects = 0;
            mpEl("btnMpHost").disabled = false;
            mpEl("btnMpJoin").disabled = false;
            if (msg.islandSize !== config.islandSize) {
                if (mp.peer) {
                    try {
                        mp.peer.destroy();
                    } catch (e) { /* gone */ } mp.peer = null;
                }
                mpStatus(phrase("multiplayer.hostStillPlayingOlder"), true);
                return;
            }
            if (!mp.snapshotApplied && S.mode === "playing") {
                /* The host world needs a fresh world state: reload and rejoin automatically. */
                const params = new URLSearchParams(window.location.search);
                params.set("join", mp.code);
                params.set("name", mpMyName());
                game.leavingPage = true;
                mpStatus(phrase("multiplayer.loadingHostsIsland"));
                showLoading(8, phrase("multiplayer.buildingHostsIsland"));
                window.location.search = "?" + params.toString();
                return;
            }
            mp.role = "guest";
            mp.myId = msg.id;
            mp.seat = msg.seat;
            mp.name = mpMyName();
            if (MP.sanitizeTint(msg.tint)) {
                mp.tint = msg.tint;
            }
            mp.players = {};
            msg.players.forEach(function (p) {
                mp.players[p.id] = { name: p.name, seat: p.seat, tint: p.tint };
            });
            mp.players[mp.myId] = { name: mp.name, seat: mp.seat, tint: mp.tint };
            Object.keys(mp.players).forEach(function (id) {
                if (id !== mp.myId) {
                    mpEnsureRemote(id, mp.players[id].name,
                        mp.players[id].seat, mp.players[id].tint);
                }
            });
            if (!mp.snapshotApplied && msg.snapshot) {
                /* Keep the guest's own inventory, tools and vitals; take over the
                   host's world and spawn beside the host. */
                const own = {
                    inv: S.inv, tools: S.tools, knownItems: S.knownItems,
                    health: S.health, hunger: S.hunger, thirst: S.thirst,
                    stamina: S.stamina, vessel: S.vessel, totals: S.totals,
                    notes: S.notes, discoveries: S.discoveries, waypoint: S.waypoint
                };
                applySave(msg.snapshot);
                S.inv = own.inv; S.tools = own.tools; S.knownItems = own.knownItems;
                S.health = own.health; S.hunger = own.hunger; S.thirst = own.thirst;
                S.stamina = own.stamina; S.vessel = own.vessel; S.totals = own.totals;
                S.notes = own.notes; S.discoveries = own.discoveries;
                S.waypoint = own.waypoint;
                const angle = mp.seat * 2.1;
                const safe = terrain.findSafePosition(
                    msg.snapshot.px + Math.cos(angle) * 3,
                    msg.snapshot.pz + Math.sin(angle) * 3);
                S.px = safe.x; S.pz = safe.z;
                S.py = groundH(S.px, S.pz); S.vy = 0; S.grounded = true;
                S.face = Math.atan2(msg.snapshot.px - S.px, msg.snapshot.pz - S.pz);
                S.yaw = S.face + Math.PI;
                refreshToolBelt();
                refreshToolVisibility();
                refreshHUD();
                mp.snapshotApplied = true;
            }
            if (S.mode === "menu") {
                startGame();
            }
            mpStatus(phrase("multiplayer.nameGameOwnSaved", { name: (mp.players.host || {}).name || phrase("multiplayer.host") }));
            mpChat("", phrase("multiplayer.connectedRoomCode", { code: mp.code }), true);
            toast(phrase("multiplayer.multiplayerHostsIsland"));
            mpRefreshUI();
        }

        /* ---- leaving ---- */
        function mpLeave() {
            if (mp.role === "host") {
                mpBroadcast({ t: "host-close" });
                Object.keys(mp.conns).forEach(function (id) {
                    try {
                        mp.conns[id].conn.close();
                    } catch (e) { /* gone */ }
                });
                if (mp.peer) {
                    try {
                        mp.peer.destroy();
                    } catch (e) { /* gone */ }
                }
                Object.keys(mp.remotes).forEach(mpRemoveRemote);
                mp.role = null; mp.peer = null; mp.code = null; mp.conns = {}; mp.tint = null;
                mp.players = {}; mp.leaveArmed = false;
                mpEl("chatFeed").innerHTML = "";
                document.body.classList.remove("chatFeed");
                mpEl("btnMpLeave").textContent = phrase("multiplayer.disconnect");
                mpStatus(phrase("multiplayer.multiplayerEndedPlayAlone"));
                toast(phrase("multiplayer.multiplayerEnded"));
                mpRefreshUI();
            } else if (mp.role === "guest") {
                if (!mp.leaveArmed) {
                    mp.leaveArmed = true;
                    mpEl("btnMpLeave").textContent = phrase("multiplayer.reallyDisconnectBackSaved");
                    return;
                }
                game.leavingPage = true;
                showLoading(8, phrase("multiplayer.buildingIsland"));
                const params = new URLSearchParams(window.location.search);
                params.delete("join"); params.delete("name");
                window.location.search = params.toString() ? "?" + params.toString() : "";
                if (!params.toString()) {
                    window.location.reload();
                }
            }
        }
        function mpSendChat(from) {
            const input = from || mpEl("mpChatInput");
            const text = MP.sanitizeChat(input.value);
            if (!text) {
                return false;
            }
            /* Every sent line can be called back with cursor up, debug
               commands included. */
            if (mp.chatHistory[mp.chatHistory.length - 1] !== text) {
                mp.chatHistory.push(text);
            }
            if (mp.chatHistory.length > 20) {
                mp.chatHistory.shift();
            }
            mp.chatHistAt = -1;
            if (game.debugCommands.handle(text)) {
                input.value = ""; mpChat("", text, true); return true;
            }
            if (!mp.role) {
                return false;
            }
            input.value = "";
            mpChat(mp.name || mpMyName(), text);
            const msg = { t: "chat", id: mp.myId, name: mp.name || mpMyName(), text: text };
            if (mp.role === "host") {
                mpBroadcast(msg);
            } else {
                mpSend(mp.hostConn, msg);
            }
            return true;
        }

        /* ---- per-frame multiplayer tick ---- */
        function mpTick(dt, tNow) {
            mpUpdateOwnNamePlate();
            mpChatBarShow();   /* the debug mode can change at any time */
            if (!mp.role) {
                return;
            }
            mpUpdateRemotes(dt, tNow);
            if (S.mode !== "playing") {
                return;
            }
            mp.sendTimer -= dt;
            if (mp.sendTimer <= 0) {
                mp.sendTimer = 1 / 15;
                const msg = { t: "state", id: mp.myId, s: mpLocalState() };
                if (mp.role === "host") {
                    mpBroadcast(msg);
                } else {
                    mpSend(mp.hostConn, msg);
                }
            }
            mp.worldTimer -= dt;
            if (mp.role === "host" && mp.worldTimer <= 0) {
                /* Periodic authoritative sync: time, weather and any missed delta. */
                mp.worldTimer = 6;
                mp.worldDirty = true;
            }
            if (mp.worldDirty && performance.now() - mp.worldSentAt > 900) {
                mpSendWorld();
            }
        }

        /* ---- wiring ---- */
        mpEl("btnMenuMultiplayer").addEventListener("click", function () {
            mpOpen(); initAudio();
        });
        mpEl("btnMpHost").addEventListener("click", function () {
            mpHost(0);
        });
        mpEl("btnMpJoin").addEventListener("click", function () {
            mpJoin(mpEl("mpCodeInput").value);
        });
        mpEl("mpCodeInput").addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                mpJoin(mpEl("mpCodeInput").value);
            }
        });
        mpEl("btnMpLeave").addEventListener("click", mpLeave);
        mpEl("btnMpChatSend").addEventListener("click", function () {
            mpSendChat();
        });
        mpEl("mpChatInput").addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                mpSendChat();
            }
        });
        mpEl("btnMpCopy").addEventListener("click", function () {
            if (!mp.code) {
                return;
            }
            function done() {
                mpStatus(phrase("multiplayer.roomCodeCodeCopied", { code: mp.code }));
            }
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(mp.code).then(done, function () {
                    mpStatus(phrase("multiplayer.roomCodeCodePlease", { code: mp.code }));
                });
            } else {
                mpStatus(phrase("multiplayer.roomCodeCodePlease", { code: mp.code }));
            }
        });
        /* Esc closes the dialog like every other, wherever the focus sits:
           on a button, in the chat, the code or the name field, or nowhere.
           The settings themselves are closed in player-input.js.
           Enter opens the MMO chat line above the tool belt; in single
           player it points at the multiplayer instead, at most once a
           minute, so nobody wonders where the chat is. */
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && document.getElementById("settingsOverlay").classList.contains("open")) {
                mpClose(); return;
            }
            if ((e.code === "Enter" || e.code === "NumpadEnter") && !e.repeat && mpChatCanOpen(e)) {
                e.preventDefault();
                e.stopPropagation();
                if (mp.role || game.debug) {
                    mpChatOpen();
                } else if (Date.now() - mp.chatHintAt > 60000) {
                    mp.chatHintAt = Date.now();
                    toast(phrase("multiplayer.chatNeedsRoom"));
                }
            }
        });
        mpEl("btnChat").addEventListener("click", function () {
            mpChatOpen(); initAudio();
        });
        mpEl("chatForm").addEventListener("submit", function (e) {
            e.preventDefault();
            mpSendChat(mpEl("chatInput"));
            mpChatClose();
        });
        mpEl("chatInput").addEventListener("keydown", function (e) {
            /* Typing is text, never a game shortcut. */
            e.stopPropagation();
            if (e.key === "Escape") {
                e.preventDefault(); mpChatClose();
            } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                if (!mp.chatHistory.length) {
                    return;
                }
                e.preventDefault();
                if (e.key === "ArrowUp") {
                    mp.chatHistAt = mp.chatHistAt < 0 ? mp.chatHistory.length - 1
                        : Math.max(0, mp.chatHistAt - 1);
                    this.value = mp.chatHistory[mp.chatHistAt];
                } else if (mp.chatHistAt >= 0) {
                    mp.chatHistAt += 1;
                    this.value = mp.chatHistAt >= mp.chatHistory.length ? "" : mp.chatHistory[mp.chatHistAt];
                    if (mp.chatHistAt >= mp.chatHistory.length) {
                        mp.chatHistAt = -1;
                    }
                }
            }
        });
        window.addEventListener("beforeunload", function () {
            if (mp.role === "host") {
                mpBroadcast({ t: "host-close" });
            }
        });
        /* The player name is entered at the start, kept locally and shown
           above the head in multiplayer (never in single player). */
        ["mpNameInput", "playerNameInput"].forEach(function (id) {
            mpEl(id).addEventListener("change", /** @this {any} */ function () {
                mpSetName(this.value, true);
            });
            mpEl(id).addEventListener("input", /** @this {any} */ function () {
                const other = mpEl(id === "mpNameInput" ? "playerNameInput" : "mpNameInput");
                if (other) {
                    other.value = this.value;
                }
            });
        });
        mpSetName(mpStoredName(), false);
        /* Join again after the reload into a fresh world. */
        (function () {
            const params = new URLSearchParams(window.location.search);
            const name = params.get("name");
            if (name) {
                mpSetName(name, true);
            }
            const join = MP.normalizeCode(params.get("join") || "");
            if (join) {
                mpEl("mpCodeInput").value = join;
                mpOpen();
                setTimeout(function () {
                    mpJoin(join);
                }, 350);
            }
        })();

        return {
            mp, mpSetName, mpSend, mpBroadcast, mpQueueWorld, mpLeave, mpTick
        };
    }

    InselAdventure.MultiplayerSession = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.MultiplayerSession;
    }
})(typeof window !== "undefined" ? window : globalThis);
