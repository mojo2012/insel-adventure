/**
 * Insel Adventure - changes to a game from outside (docs/claude-link.md).
 *
 * WorldEdits.apply works on the data of a save game only: give things, take away
 * trees, stones and buildings, move and add buildings. create() brings such data
 * into the running game, the same way a save game is loaded, and keeps copies of
 * the game from before each change (EditBackups).
 *
 * What is taken away for good is in the save under "cleared":
 *   { trees: [index], forest: ["gx:gz"], boulders: [id], nodes: [index] }, with places for the numbers (place-names.js).
 *
 * Ids of things are texts: "tree:12", "forest:3:-7", "boulder:4", "rock:9",
 * "gather:31", and for what the player built "<kind>:<x>:<z>".
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }
    const DEG = Math.PI / 180, MOST = 200, FAR = 400;   // buildings of a kind in a save; metres a change may be away

    /* Where a kind of building is in the save. rot, y: place in its entry; extra: what a new one holds there, holds: place of what is inside,
       heap: it has no front, so it cannot be turned. */
    const /** @type {Record<string, any>} */ LISTS = {
        base: { list: "bases", rot: 3, old: true }
    };
    InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) {
        const states = InselAdventure.Entities.savers(Kind), inside = states.findIndex(function (/** @type {any} */ a) {
            return a instanceof InselAdventure.Abilities.Container;
        });
        /* y only for what may stand on the floor of a base. */
        const room = InselAdventure.Entities.settings(Kind.id, InselAdventure.Abilities.Placement);
        LISTS[Kind.id] = { list: Kind.saveAs, rot: Kind.read === InselAdventure.Entity.read ? 2 : 0, fixed: !room, old: !!(InselAdventure.Entities.settings(Kind.id, InselAdventure.Abilities.BuildPlan) || {}).old, y: room && room.floor ? 3 + states.length : 0, extra: states.map(function (/** @type {any} */ a) {
            return a.constructor.fresh;
        }), holds: inside < 0 ? 0 : 3 + inside,
        heap: !!InselAdventure.Entities.settings(Kind.id, InselAdventure.Abilities.Heap) };
    });

    function finite(v) {
        return typeof v === "number" && isFinite(v);
    }
    function round(v, f) {
        return Math.round(v * f) / f;
    }
    function no(text) {
        throw new Error(text);
    }
    function idOf(kind, entry) {
        return kind + ":" + round(entry[0], 10) + ":" + round(entry[1], 10);
    }
    function clearedOf(data) {
        const c = data.cleared || {}, out = {};
        ["trees", "forest", "boulders", "nodes"].forEach(function (key) {
            out[key] = Array.isArray(c[key]) ? c[key].slice(0, 5000) : [];
        });
        return out;
    }
    function without(list, test) {
        return (Array.isArray(list) ? list : []).filter(function (e) {
            return !test(e);
        });
    }

    class WorldEdits {
    /** Everything the player built: [{ id, kind, x, z, turned }]; turned: degrees clockwise. */
        static built(data) {
            const out = [];
            Object.keys(LISTS).forEach(function (kind) {
                const row = LISTS[kind];
                (data[row.list] || []).forEach(function (entry) {
                    out.push({ id: idOf(kind, entry), kind: kind, x: entry[0], z: entry[1], turned: row.rot ? round(-(entry[row.rot] || 0) / DEG, 1) : 0, entry: entry });
                });
            });
            return out;
        }
        static find(data, id) {
            return WorldEdits.built(data).filter(function (b) {
                return b.id === id;
            })[0] || no("Nothing with the id " + id + ". Ask game_around again; ids change when things are moved.");
        }
        /**
         * Does the changes to a copy of the data. world: {
         * items, tools: { key: true }, tree(id), forestTree(id), boulder(id), rock(id),
         * node(id): { x, z } or null, ground(x, z), depth(x, z), floor(x, z, y): height or
         * null, baseHeight(x, z, rot), inBase(baseEntry, x, z), trees(x, z, r): [ids],
         * clear(kind): metres, from: { x, z } }.
         * Returns { data, rebuild, done: [text], notes: [text] }.
         */
        static apply(before, changes, world) {
            const data = JSON.parse(JSON.stringify(before)), out = { data: data, rebuild: false, done: /** @type {any[]} */ ([]), notes: [] };
            if (!Array.isArray(changes) || !changes.length) {
                no("Name at least one change.");
            }
            changes.forEach(function (change) {
                if (!change || !Object.prototype.hasOwnProperty.call(DO, change.do)) {
                    no("Unknown change. There are: " + Object.keys(DO).join(", "));
                }
                out.done.push(DO[change.do](data, change, world, out));
            });
            return out;
        }
    }

    function near(world, x, z) {
        if (!finite(x) || !finite(z)) {
            no("Give x and z.");
        }
        if (Math.hypot(x - world.from.x, z - world.from.z) > FAR) {
            no("Too far away from the player (more than " + FAR + " m). Teleport there first.");
        }
    }
    /** Things on a floor carry its height, those on the ground none. */
    function stand(row, entry, world, y) {
        if (!row.y) {
            return;
        }
        const ground = world.ground(entry[0], entry[1]), floor = world.floor(entry[0], entry[1], y == null ? ground + 1 : y + 0.3);
        entry.length = row.y;
        if (floor != null && floor > ground + 0.05) {
            entry[row.y] = round(floor, 100);
        }
    }
    function notesFor(kind, x, z, data, world, out) {
        const trees = world.trees(x, z, 2.5), self = idOf(kind, [x, z]);
        if (trees.length) {
            out.notes.push("Trees stand in " + self + ": " + trees.join(", "));
        }
        WorldEdits.built(data).forEach(function (b) {
            if (b.id !== self && b.kind !== "base" && Math.hypot(b.x - x, b.z - z) < 1.2) {
                out.notes.push(self + " stands very close to " + b.id);
            }
        });
    }
    function takeFrom(data, key, value) {
        data.cleared = clearedOf(data);
        if (data.cleared[key].indexOf(value) < 0) {
            data.cleared[key].push(value);
        }
    }
    /** Ladder and rope of a tree that goes away come back into the bag. */
    function takeGear(data, tree) {
        (data.treeGear || []).forEach(function (e) {
            if (e[0] !== tree || e.length < 4) {
                return;
            }
            const Kind = InselAdventure.TreeGear.numbered(e[1]), item = Kind && Kind.id;
            if (!item) {
                return;
            }
            data.inv[item] = (data.inv[item] || 0) + 1;
            e.length = 3;
        });
    }
    const REMOVE = {
        tree: function (data, id, world) {
            const i = Number(id);
            if (!world.tree(i)) {
                return false;
            }
            data.felled = without(data.felled, function (f) {
                return f[0] === i;
            });
            takeGear(data, "r" + i);
            takeFrom(data, "trees", i);
            return true;
        },
        forest: function (data, id, world) {
            if (!world.forestTree(id)) {
                return false;
            }
            data.forestFelled = without(data.forestFelled, function (f) {
                return f[0] === id;
            });
            takeGear(data, "s" + id);
            takeFrom(data, "forest", id);
            return true;
        },
        boulder: function (data, id, world) {
            return !!world.boulder(Number(id)) && (takeFrom(data, "boulders", Number(id)), true);
        },
        rock: function (data, id, world) {
            const i = Number(id);
            if (!world.rock(i)) {
                return false;
            }
            data.rocks = without(data.rocks, function (r) {
                return r[0] === i;
            }).concat([[i, 0]]);
            return true;
        },
        gather: function (data, id, world) {
            return !!world.node(Number(id)) && (takeFrom(data, "nodes", Number(id)), true);
        }
    };
    /** What lay in a chest that goes away: things into the bag, tools onto the belt. */
    function empty(data, contents, out) {
        const left = [];
        Object.keys(contents || {}).forEach(function (key) {
            const n = contents[key];
            if (!(n > 0)) {
                return;
            }
            if (key in data.inv) {
                data.inv[key] += n;
            } else if (data.tools[key] === false) {
                data.tools[key] = true; if (n > 1) {
                    left.push(key);
                }
            } else {
                left.push(key);
            }
        });
        if (left.length) {
            no("There are tools in it that the player already has (" + left.join(", ") + "). They would be lost.");
        }
        out.notes.push("What was inside is now in the bag.");
    }

    const DO = {
        give: function (data, c, world) {
            if (!Object.prototype.hasOwnProperty.call(world.items, c.item)) {
                no("Unknown item '" + c.item + "'. There are: " + Object.keys(world.items).join(", "));
            }
            if (!Number.isInteger(c.count) || !c.count || Math.abs(c.count) > 999) {
                no("count is a whole number from -999 to 999.");
            }
            const had = data.inv[c.item] || 0, has = Math.min(9999, Math.max(0, had + c.count));
            data.inv[c.item] = has;
            if (has && Array.isArray(data.knownItems) && data.knownItems.indexOf(c.item) < 0) {
                data.knownItems.push(c.item);
            }
            return c.item + ": " + had + " -> " + has;
        },
        tool: function (data, c, world) {
            if (!Object.prototype.hasOwnProperty.call(world.tools, c.tool)) {
                no("Unknown tool '" + c.tool + "'. There are: " + Object.keys(world.tools).join(", "));
            }
            const has = c.owned !== false;
            data.tools[c.tool] = has;
            if (!has && data.tools.equipped === c.tool) {
                data.tools.equipped = "hand";
            }
            if (!has && data.tools.stowed === c.tool) {
                data.tools.stowed = null;
            }
            return c.tool + (has ? " on the belt" : " taken off the belt");
        },
        body: function (data, c) {
            const set = [];
            ["health", "hunger", "thirst", "stamina"].forEach(function (key) {
                if (c[key] == null) {
                    return;
                }
                if (!finite(c[key])) {
                    no(key + " is a number.");
                }
                data[key] = Math.min(100, Math.max(key === "health" ? 5 : 0, c[key]));
                set.push(key + " " + data[key]);
            });
            return set.join(", ") || no("Name health, hunger, thirst or stamina.");
        },
        remove: function (data, c, world, out) {
            const id = String(c.id), kind = id.split(":")[0], rest = id.slice(kind.length + 1);
            out.rebuild = true;
            if (Object.prototype.hasOwnProperty.call(REMOVE, kind)) {
                if (!rest || !REMOVE[kind](data, rest, world)) {
                    no("Nothing with the id " + id + ".");
                }
                return id + " removed";
            }
            const b = WorldEdits.find(data, id), row = LISTS[b.kind];
            if (row.holds) {
                empty(data, b.entry[row.holds], out);
            }
            data[row.list] = without(data[row.list], function (e) {
                return e === b.entry;
            });
            /* What stood on its floor now stands on the ground. */
            if (b.kind === "base") {
                WorldEdits.built(data).forEach(function (o) {
                    const y = LISTS[o.kind].y;
                    if (y && o.entry.length > y && world.inBase(b.entry, o.x, o.z)) {
                        o.entry.length = y;
                    }
                });
            }
            return id + " removed";
        },
        move: function (data, c, world, out) {
            const b = WorldEdits.find(data, String(c.id)), row = LISTS[b.kind], e = b.entry, x = c.x == null ? b.x : c.x, z = c.z == null ? b.z : c.z;
            if (row.fixed) {
                no("A " + b.kind + " cannot be moved, only removed.");
            }
            near(world, x, z);
            if (c.x == null && c.z == null && !c.turn) {
                no("Say where to (x, z) or how far to turn.");
            }
            if (c.turn && (!row.rot || row.heap)) {
                no("A " + b.kind + " has no direction.");
            }
            if (world.depth(x, z) > 0.4) {
                no("There is water.");
            }
            const turn = -(finite(c.turn) ? c.turn : 0) * DEG;
            let along = [];
            if (b.kind === "base") {
                along = WorldEdits.built(data).filter(function (o) {
                    return o.kind !== "base" && !LISTS[o.kind].fixed && world.inBase(e, o.x, o.z);
                });
            }
            const oldY = e[2];
            e[0] = round(x, 100); e[1] = round(z, 100);
            if (row.rot) {
                e[row.rot] = round((e[row.rot] || 0) + turn, 1000);
            }
            if (b.kind === "base") {
                e[2] = round(world.baseHeight(e), 1000);
            } else {
                stand(row, e, world, x === b.x && z === b.z && row.y ? e[row.y] : null);
            }
            along.forEach(function (o) {
                const dx = o.x - b.x, dz = o.z - b.z, at = LISTS[o.kind];
                o.entry[0] = round(x + dx * Math.cos(turn) + dz * Math.sin(turn), 100);
                o.entry[1] = round(z - dx * Math.sin(turn) + dz * Math.cos(turn), 100);
                if (at.rot) {
                    o.entry[at.rot] = round((o.entry[at.rot] || 0) + turn, 1000);
                }
                if (at.y && o.entry.length > at.y) {
                    o.entry[at.y] = round(o.entry[at.y] + e[2] - oldY, 100);
                }
            });
            out.rebuild = true;
            notesFor(b.kind, e[0], e[1], data, world, out);
            return b.id + " is now " + idOf(b.kind, e) + (along.length ? ", with " + along.length + " things in it" : "");
        },
        build: function (data, c, world, out) {
            const row = Object.prototype.hasOwnProperty.call(LISTS, c.kind) && LISTS[c.kind];
            if (!row || row.old || row.fixed) {
                no("Cannot build '" + c.kind + "'. There are: " + Object.keys(LISTS).filter(function (k) {
                    return !LISTS[k].old && !LISTS[k].fixed;
                }).join(", "));
            }
            near(world, c.x, c.z);
            if (world.depth(c.x, c.z) > 0.1) {
                no("There is water.");
            }
            const list = data[row.list] = data[row.list] || [], e = [round(c.x, 100), round(c.z, 100)];
            if (list.length >= MOST) {
                no("There are too many of them already.");
            }
            /* Without a turn it faces the player. */
            if (row.rot) {
                e.push(round(finite(c.turn) ? -c.turn * DEG : Math.atan2(world.from.x - c.x, world.from.z - c.z), 1000));
            }
            if (row.extra) {
                e.push.apply(e, JSON.parse(JSON.stringify(row.extra)));
            }
            stand(row, e, world, null);
            list.push(e);
            out.rebuild = true;
            notesFor(c.kind, e[0], e[1], data, world, out);
            return idOf(c.kind, e) + " built";
        }
    };

    /* ---------- Copies of the game from before a change ---------- */
    /** [{ id, at, why, kind: "change" or "undo", playTime, raw }], the oldest first. */
    class EditBackups {
        constructor(storage) {
            this.storage = storage;
        }
        list() {
            try {
                const list = JSON.parse(this.storage.getItem(EditBackups.KEY));
                return (Array.isArray(list) ? list : []).filter(function (e) {
                    return e && typeof e.raw === "string";
                });
            } catch (e) {
                return [];
            }
        }
        /** Keeps as many as there is room for; the game itself must always find room to save. False when not even this one fits. */
        write(list) {
            function size() {
                return list.reduce(function (sum, e) {
                    return sum + e.raw.length;
                }, 0);
            }
            while (list.length > 1 && (list.length > EditBackups.KEPT || size() > EditBackups.ROOM)) {
                list.shift();
            }
            for (;;) {
                try {
                    this.storage.setItem(EditBackups.KEY, JSON.stringify(list)); return true;
                } catch (e) {
                    if (list.length < 2) {
                        return false;
                    } list.shift();
                }
            }
        }
        add(kind, why, data) {
            const list = this.list(), entry = { id: list.reduce(function (max, e) {
                return Math.max(max, e.id);
            }, 0) + 1, at: Date.now(), why: String(why || "").slice(0, 200), kind: kind, playTime: data.playTime || 0, raw: JSON.stringify(data) };
            return this.write(list.concat(entry)) ? entry : null;
        }
        /** The copy to go back to: the one asked for, else the one before the last change. */
        pick(id) {
            const list = this.list();
            return (id == null ? list.filter(function (e) {
                return e.kind === "change";
            }) : list.filter(function (e) {
                return e.id === id;
            })).pop() || null;
        }
        /** After going back, what was changed later is no longer there to be undone. */
        drop(id) {
            return this.write(this.list().filter(function (e) {
                return e.id < id || e.kind === "undo";
            }));
        }
    }
    EditBackups.KEY = "insel-adventure-before-changes";
    EditBackups.KEPT = 10;
    EditBackups.ROOM = 1200000;   // characters, of about five million a page may store

    /* ---------- In the running game ---------- */
    function create(game) {
        const {
            S, treeRegistry, forestStreamer, boulders, updateBoulderVisual, hammerRocks, nodes, setNodeScale, writeEntry, standingHeight, groundH,
            waterDepthAt, waterLevelAt, placeNames, saveGame, applySave, resetGame, refreshHUD, refreshToolBelt, refreshToolVisibility, toast, ITEMS, TOOLS
        } = game;
        const Grid = InselAdventure.BuildingGrid, { Founds } = InselAdventure.PieceAbilities;
        let storage = null;
        try {
            storage = global.localStorage;
        } catch (e) { /* then nothing is changed */ }
        const backups = new EditBackups(storage);
        let cleared = clearedOf({});

        /* ---------- Taken away for good ---------- */
        function showTree(tree, visible) {
            tree.entries.forEach(function (e) {
                if (e.mesh) {
                    writeEntry(e, visible ? 1 : 0.0001);
                }
            });
        }
        /** Part of loading a game; before the felled trees. */
        function restoreCleared(data) {
            cleared = clearedOf(data);
            cleared.trees = cleared.trees.filter(function (i) {
                const tree = treeRegistry[i];
                if (!tree || tree.removed) {
                    return false;
                }
                tree.cleared = tree.felled = tree.removed = true;
                tree.felledAt = Infinity;   // never grows back
                showTree(tree, false);
                if (tree.collider) {
                    tree.collider.dead = true;
                }
                return true;
            });
            cleared.nodes = cleared.nodes.filter(function (i) {
                return nodes[i] && !nodes[i].gone;
            });
            nodes.forEach(function (n, i) {
                if (cleared.nodes.indexOf(i) >= 0) {
                    n.gone = n.cleared = true;
                } else if (!n.tree || !n.tree.cleared) {
                    return;
                }
                n.available = false;
                setNodeScale(n, 0.0001);
            });
            cleared.boulders = cleared.boulders.filter(function (i) {
                return boulders[i] && boulders[i].maxHits;
            });
            cleared.boulders.forEach(function (i) {
                boulders[i].cleared = true; boulders[i].hitsLeft = 0; updateBoulderVisual(boulders[i]);
            });
            cleared.forest = cleared.forest.filter(function (id) {
                return typeof id === "string";
            });
            forestStreamer.cleared = new Set(cleared.forest);
        }
        /** Part of starting afresh; before everything grows back. */
        function resetCleared() {
            cleared.trees.forEach(function (i) {
                const tree = treeRegistry[i];
                tree.cleared = tree.removed = false;
                showTree(tree, true);
            });
            cleared.nodes.forEach(function (i) {
                nodes[i].gone = nodes[i].cleared = false;
            });
            cleared.boulders.forEach(function (i) {
                boulders[i].cleared = false;
            });
            cleared = clearedOf({});
            forestStreamer.cleared = new Set();
        }

        /* ---------- Changing ---------- */
        const world = {
            items: ITEMS, tools: TOOLS,
            tree: function (i) {
                const t = treeRegistry[i]; return t && !t.removed ? t : null;
            },
            forestTree: function (id) {
                if (forestStreamer.felled.has(id)) {
                    return true;
                }
                return Object.keys(forestStreamer.chunks).some(function (key) {
                    return forestStreamer.chunks[key].entries.some(function (e) {
                        return e.id === id;
                    });
                });
            },
            boulder: function (i) {
                const b = boulders[i]; return b && b.maxHits && !b.cleared ? b : null;
            },
            rock: function (i) {
                const r = hammerRocks[i]; return r && r.hitsLeft > 0 ? r : null;
            },
            node: function (i) {
                const n = nodes[i]; return n && !n.gone ? n : null;
            },
            ground: groundH, depth: waterDepthAt,
            floor: function (x, z, y) {
                return standingHeight(x, z, y);
            },
            baseHeight: function (entry) {
                const base = Grid.Base.restore(entry);
                let top = -Infinity;
                base.list().forEach(function (p) {
                    if (!p.has(Founds)) {
                        return;
                    }
                    const c = p.centre();
                    top = Math.max(top, Grid.firstHeight(c.x, c.z, base.rot, { ground: groundH, water: waterLevelAt }));
                });
                return isFinite(top) ? top : entry[2];
            },
            inBase: function (entry, x, z) {
                const base = Grid.Base.restore(entry), c = base && base.cellAt(x, z);
                return !!base && base.list().some(function (p) {
                    return p.i === c.i && p.k === c.k && base.ground(p.i, p.k, p.l);
                });
            },
            trees: function (x, z, r) {
                return treeRegistry.filter(function (t) {
                    return !t.removed && !t.felled && Math.hypot(t.x - x, t.z - z) < r;
                }).map(function (t) {
                    return "tree:" + t.id;
                });
            },
            get from() {
                return { x: S.px, z: S.pz };
            }
        };
        function mustBeFree() {
            if (game.multiplayer && game.multiplayer.role) {
                no("Not during a game with others.");
            }
            if (S.sleeping || game.climb || document.body.dataset.dialog) {
                no("Not while the player is asleep, climbing or has a dialog open.");
            }
        }
        /** Loads data into the running game; the player stays where they are. */
        function load(data) {
            resetGame();
            applySave(data);
            refreshToolBelt();
            refreshToolVisibility();
            refreshHUD();
        }
        function bring(data, before) {
            try {
                load(data);
            } catch (/** @type {any} */ err) {
                load(before);
                throw new Error("Nothing was changed, the game could not take it: " + (err && err.message || err));
            }
        }
        /** @param {any[]} changes @param {string} [why] @param {string} [who] name of the helper */
        function change(changes, why, who) {
            mustBeFree();
            const before = saveGame("snapshot"), at = { x: S.px, y: S.py, z: S.pz }, out = WorldEdits.apply(before, changes, world);
            const kept = storage && backups.add("change", why || out.done.join("; "), placeNames.write(before));
            if (!kept) {
                no("Nothing was changed: the browser has no room for the copy of the game from before.");
            }
            if (out.rebuild) {
                bring(out.data, before);
                S.px = at.x; S.py = at.y; S.pz = at.z; S.grounded = false;
            } else {
                S.inv = out.data.inv;
                Object.keys(TOOLS).concat("equipped", "stowed").forEach(function (key) {
                    S.tools[key] = out.data.tools[key];
                });
                S.knownItems = out.data.knownItems;
                ["health", "hunger", "thirst", "stamina"].forEach(function (key) {
                    if (out.data[key] !== before[key]) {
                        S[key] = out.data[key];
                    }
                });
                refreshToolBelt(); refreshToolVisibility(); refreshHUD();
            }
            const saved = saveGame("action");
            toast(phrase("claude.changed", { who: who || "Claude" }));
            return { done: out.done, notes: out.notes, saved: saved, backup: kept.id };
        }
        function listed() {
            return backups.list().map(function (e) {
                return { id: e.id, from: new Date(e.at).toLocaleString("sv"), before: e.why, kind: e.kind, minutesPlayedSince: Math.max(0, round((S.playTime - e.playTime) / 60, 1)) };
            });
        }
        /** @param {number} [id] @param {boolean} [anyway] @param {string} [who] name of the helper */
        function undo(id, anyway, who) {
            mustBeFree();
            const entry = backups.pick(id);
            if (!entry) {
                no(id == null ? "There is no change to undo." : "There is no backup " + id + ".");
            }
            const minutes = Math.round((S.playTime - entry.playTime) / 60);
            if (minutes >= 5 && !anyway) {
                no("The user has played " + minutes + " minutes since then, and going back takes all of that away too. Ask the user first, then use anyway; or make single changes instead.");
            }
            const now = saveGame("snapshot"), /** @type {any} */ kept = backups.add("undo", "going back to before: " + entry.why, placeNames.write(now));
            if (!kept) {
                no("Nothing was changed: the browser has no room for the copy of the game from now.");
            }
            bring(JSON.parse(entry.raw), now);
            backups.drop(entry.id);
            const saved = saveGame("action");
            toast(phrase("claude.undone", { who: who || "Claude" }));
            return { back: entry.why, saved: saved, backupOfNow: kept.id, backups: listed() };
        }

        /** Things with an id around a point, for looking: [{ id, what, kind, x, z, ... }]. */
        function thingsNear(x, z, r) {
            const out = [];
            function add(id, what, at, more) {
                if (Math.hypot(at.x - x, at.z - z) <= r) {
                    out.push(Object.assign({ id: id, what: what, x: round(at.x, 10), z: round(at.z, 10) }, more));
                }
            }
            treeRegistry.forEach(function (t) {
                if (!t.removed) {
                    add("tree:" + t.id, t.felled ? "felled tree" : "tree", t, { kind: t.kind, height: round(t.height || 0, 10) });
                }
            });
            Object.keys(forestStreamer.chunks).forEach(function (key) {
                forestStreamer.chunks[key].entries.forEach(function (t) {
                    add("forest:" + t.id, t.felled ? "felled tree" : "tree", t, { kind: t.label, height: round(t.height, 10) });
                });
            });
            nodes.forEach(function (n, i) {
                if (n.available) {
                    add("gather:" + i, "to gather", n, { kind: n.type });
                }
            });
            boulders.forEach(function (b) {
                if (b.maxHits && !b.cleared) {
                    add("boulder:" + b.id, b.hitsLeft > 0 ? "boulder" : "smashed boulder", b, { size: round(b.s, 10) });
                }
            });
            hammerRocks.forEach(function (b) {
                if (b.hitsLeft > 0) {
                    add("rock:" + b.id, "rock", b, { size: round(b.s, 10) });
                }
            });
            WorldEdits.built(saveGame("snapshot")).forEach(function (b) {
                add(b.id, "building", b, { kind: b.kind, turned: b.turned });
            });
            return out;
        }

        return {
            restoreCleared, resetCleared, get cleared() {
                return cleared;
            }, change, undo, listed, thingsNear
        };
    }

    WorldEdits.create = create;
    WorldEdits.EditBackups = EditBackups;
    InselAdventure.WorldEdits = WorldEdits;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = WorldEdits;
    }
})(typeof window !== "undefined" ? window : globalThis);
