/**
 * Insel Adventure - what things can do: the abilities for the classes in entities/.
 *
 * One class is one ability. `static fields` says which numbers it takes, with their unit and
 * range, `static texts` which texts a thing needs under buildings.<id> in lang/. Hooks and
 * events are explained in entity.js. In `this.game` are the parts of the running game,
 * put together in game-app.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Ability) {
        require("./entity.js");
    }
    const Ability = InselAdventure.Ability, f = InselAdventure.fields;

    /** Can be built: page of the building book, what it costs, seconds of work and tools. */
    class BuildPlan extends Ability {
        static fields = {
            page: f.optional(f.oneOf(["furniture", "supplies"])), old: f.optional(f.flag()),   // old: no longer in the book, only in old saves
            cost: f.items(), buildTime: f.number(0.5, 120),
            tools: f.optional(f.names())   // one has to have them; tools/
        };
    }

    /** The room it takes and the distance others keep. Everything in metres. */
    class Placement extends Ability {
        static fields = {
            distance: f.optional(f.metres(1, 10)),   // how far ahead of the player it is placed
            radius: f.metres(0.3, 10),   // the room it needs
            clear: f.metres(0.3, 15),    // around it no streamed forest
            room: f.metres(0, 10),       // other buildings stay away from it, besides their radius
            grass: f.metres(0, 5),       // no grass
            pit: f.metres(0, 5),         // no pits
            base: f.metres(0, 10),       // no pieces of a base, besides their own size; only in the open
            area: f.optional(f.size(15)),   // with it grass and pits keep their distance from this rectangle, not from the middle
            /* May also stand on the floor of a base. size: half width and depth; room: to other furniture;
               nearest: how close to the player; reach: how far it sticks out over its cell; freeSide: one long side stays free. */
            floor: f.optional(f.group({ size: f.size(3), room: f.metres(0, 5), nearest: f.metres(0, 3), reach: f.metres(0, 3), freeSide: f.optional(f.flag()) }))
        };
    }

    /** One bumps into it. Its measures come from the object "collider" of the model. */
    class Solid extends Ability {
    /* capsule: round at both ends, along its length; round: a circle in the open and, where it
       is narrow on the floor of a base, a box that is in the way on this storey only. */
        static fields = { shape: f.oneOf(["capsule", "round"]), radius: f.optional(f.metres(0.2, 5)) };   // radius: for round, when the model has no "collider"
        /** @type {any} */
        collider = null;
        /** @type {any} */
        box = null;
        placed() {
            const e = this.entity, body = e.body || {}, scale = e.group.scale;
            if (this.settings.shape === "round") {
                if (e.y == null) {
                    this.collider = this.game.collisionGrid.add(e.x, e.z, this.settings.radius || body.radius, true);
                } else {
                    this.box = this.game.boxes.add({ x: e.x, z: e.z, hx: body.hx * scale.x, hz: body.hz * scale.z, rot: e.rot, y0: e.y, y1: e.y + body.height * scale.y });
                }
                return;
            }
            const half = body.hz - body.hx, dx = Math.sin(e.rot) * half, dz = Math.cos(e.rot) * half;
            this.collider = this.game.collisionGrid.addCapsule(e.x - dx, e.z - dz, e.x + dx, e.z + dz, body.hx, { built: true, floor: e.y });
        }
        removed() {
            if (this.collider) {
                this.game.collisionGrid.remove(this.collider);
            }
            if (this.box) {
                this.game.boxes.remove(this.box);
            }
        }
    }

    /** Something heaped up without a front: it leans with the slope, and every one is turned another way. */
    class Heap extends Ability {
        static fields = { sunk: f.metres(0, 0.5) };   // so deep in the ground
        shaped() {
            this.game.lean(this.entity, this.settings.sunk);
        }
    }

    /** On the floor of a base it is smaller, to fit under the ceiling. */
    class SmallerIndoors extends Ability {
        static fields = { width: f.number(0.3, 1), height: f.number(0.3, 1) };   // shares of its size in the open
        shaped() {
            if (this.entity.y != null) {
                this.entity.group.scale.set(this.settings.width, this.settings.height, this.settings.width);
            }
        }
    }

    /** Doors, lids and drawers: parts of the model turn when the thing says "opened", and back when it says "closed". */
    class Opens extends Ability {
    /* part: name in the model; axis it turns around; angle: how far, in radians. */
        static fields = { parts: f.list({ part: f.text(), axis: f.oneOf(["x", "y", "z"]), angle: f.number(-3.2, 3.2) }) };
        /** 0 shut, 1 open. */
        open = 0;
        target = 0;
        /** @type {any[]} */
        moving = [];
        shaped() {
            const e = this.entity;
            this.moving = this.settings.parts.map(function (/** @type {any} */ one) {
                const part = e.part(one.part);
                if (!part) {
                    throw new Error("Thing \"" + e.kind + "\": the model has no part \"" + one.part + "\" to open.");
                }
                return part;
            });
        }
        placed() {
            const self = this;
            this.entity.on("opened", function () {
                self.target = 1;
            });
            this.entity.on("closed", function () {
                self.target = 0;
            });
        }
        /** @param {number} dt */
        update(dt) {
            if (Math.abs(this.open - this.target) <= 0.005) {
                return;
            }
            const open = this.open += (this.target - this.open) * Math.min(1, dt * 6), moving = this.moving;
            this.settings.parts.forEach(function (/** @type {any} */ one, /** @type {number} */ i) {
                moving[i].rotation[one.axis] = open * one.angle;
            });
        }
    }

    /** Holds things and tools of the player, every one its own. storage-panel.js shows what is inside. */
    class Container extends Ability {
    /* slots: compartments of 20 pieces or one tool; reach: to open it; mark: size of the sign on the ground. */
        static fields = { slots: f.number(1, 200), reach: f.metres(0.5, 10), mark: f.metres(0.3, 5) };
        /* With E: open, openPrompt, and while it is open close, isOpen. What does not go: full, none,
           noTool. What happened: put, taken, toolPut, toolTaken. Lines of the panel: used, allUsed,
           count, toolOnBelt, toolNotOnBelt. emptyFirst: why it cannot be dismantled. */
        static texts = ["open", "openPrompt", "close", "isOpen", "full", "none", "noTool", "put", "taken", "toolPut", "toolTaken",
            "used", "allUsed", "count", "toolOnBelt", "toolNotOnBelt", "emptyFirst"];
        static fresh = {};
        /** What is inside: CabinetStorage. @type {any} */
        storage = null;
        save() {
            return this.storage.serialize();
        }
        /** @param {any} saved */
        load(saved) {
            this.storage = new InselAdventure.CabinetStorage(saved, this.settings.slots);
        }
        /** The received state replaces the own one, so a tool one player takes out is gone for all. @param {any} saved */
        merge(saved) {
            if (saved && typeof saved === "object") {
                this.load(saved);
            }
        }
        placed() {
            const self = this;
            this.entity.on("dismantling", function (/** @type {{ against: string }} */ asked) {
                if (self.storage.usedSlots()) {
                    asked.against = self.words.emptyFirst;
                }
            });
        }
    }

    /** From the menu of the floor it stands on it can be taken apart; half of its wood comes back. */
    class Dismantle extends Ability {
    /** Why it has to stay, asked of the other abilities with the event "dismantling"; "" when it can go. */
        against() {
            const asked = { against: "" };
            this.entity.emit("dismantling", asked);
            return asked.against;
        }
        /** @param {"floor"} [from] */
        actions(from) {
            if (from !== "floor") {
                return [];
            }
            const self = this, against = this.against(), phrase = InselAdventure.phrase;
            return [{ icon: this.game.ICONS[this.entity.kind], title: phrase("partBuilding.dismantleLabel", { label: this.words.label }), desc: against || phrase("partBuilding.getHalfWoodBack"), enabled: !against,
                run: function () {
                    self.dismantle();
                } }];
        }
        dismantle() {
            const game = this.game, e = this.entity;
            if (this.against() || !e.world.remove(e)) {
                return;
            }
            game.S.inv.wood += Math.round(this.words.cost.wood / 2);
            game.sfx.build();
            game.refreshHUD();
            game.saveGame("action");
        }
    }

    /** Something soft and flat: every corner follows the ground, lift metres above it. */
    class LiesFlat extends Ability {
        static fields = { lift: f.metres(0, 0.3) };
        /** @type {any[]} */
        bent = [];
        shaped() {
            const e = this.entity, groundH = this.game.groundH, bent = this.bent, y = e.group.position.y, c = Math.cos(e.rot), s = Math.sin(e.rot);
            e.group.position.y += this.settings.lift;
            if (e.y == null) {
                e.group.traverse(function (/** @type {any} */ o) {
                    if (!o.isMesh) {
                        return;
                    }
                    const at = (o.geometry = o.geometry.clone()).attributes.position;
                    for (let i = 0; i < at.count; i++) {
                        at.setY(i, at.getY(i) + groundH(e.x + at.getX(i) * c + at.getZ(i) * s, e.z - at.getX(i) * s + at.getZ(i) * c) - y);
                    }
                    o.geometry.computeBoundingSphere();
                    bent.push(o.geometry);
                });
            }
        }
        removed() {
            this.bent.forEach(function (geometry) {
                geometry.dispose();
            });
        }
    }

    /** It burns: flames, light and warmth, and one can cook over it. */
    class Fire extends Ability {
        static fields = {
            warms: f.metres(0, 30),   // so far around it nobody is cold at night
            cook: f.metres(0.5, 10),  // reach for cooking and birch glue
            light: f.group({ night: f.number(0, 100), day: f.number(0, 100) }),   // how bright it is
            seen: f.metres(20, 1000)  // farther away nothing of it is drawn
        };
        /** campfire-model.js. @type {any} */
        flames = null;
        /** @type {any} */
        lamp = null;
        placed() {
            /* The seed comes from the spot, so a restored fire burns like the one that was saved,
               and two fires never flicker in step. */
            const e = this.entity, seed = Math.abs(Math.sin(e.x * 12.9898 + e.z * 78.233) * 43758.5453) % 1;
            const made = this.game.kindle(e, seed);
            this.flames = made.flames; this.lamp = made.lamp;
        }
        /** @param {number} dt */
        update(dt) {
            const e = this.entity, S = this.game.S, far = Math.hypot(e.x - S.px, e.z - S.pz), light = this.settings.light;
            this.flames.group.visible = far <= this.settings.seen;
            if (far > this.settings.seen) {
                this.lamp.intensity = 0; return;
            }
            const air = this.game.air();
            this.lamp.intensity = (air.dark ? light.night : light.day) * this.flames.update(dt, Object.assign(air, { distance: far }));
        }
        /** The nearest one the player can cook at, or null. @param {any} world */
        static near(world) {
            return world.nearest(Fire, { x: world.game.S.px, z: world.game.S.pz }, function (/** @type {Fire} */ fire) {
                return fire.settings.cook;
            });
        }
        /** Does one of them warm the player? @param {any} world @returns {boolean} */
        static warms(world) {
            return !!world.nearest(Fire, { x: world.game.S.px, z: world.game.S.pz }, function (/** @type {Fire} */ fire) {
                return fire.settings.warms;
            });
        }
    }

    /** One can drink from it and fill the drinking vessel; this one as often as one likes. */
    class WaterSource extends Ability {
        static fields = { reach: f.metres(0.5, 10) };
        static texts = ["drunk"];   // after drinking
        /** Does it never run out? */
        get endless() {
            return true;
        }
        /** Sips that are in it now; null: no water at all. @returns {number | null} */
        sips() {
            return Infinity;
        }
        /** @param {number} _sips */
        take(_sips) {}
        /** The nearest one with water in reach of the player, those that never run out first; or null. @param {any} world */
        static near(world) {
            const S = world.game.S, find = function (/** @type {boolean} */ endless) {
                return world.nearest(WaterSource, { x: S.px, z: S.pz }, function (/** @type {WaterSource} */ source) {
                    return source.endless === endless && source.sips() !== null ? source.settings.reach : 0;
                });
            };
            return find(true) || find(false);
        }
    }

    /** One can sit, rest and sleep on it. Hunger, thirst, stamina and health are per hour of sleep. */
    class SleepingPlace extends Ability {
        static fields = {
            reach: f.metres(0.5, 10),
            hunger: f.number(0, 20), thirst: f.number(0, 20), stamina: f.number(0, 100), health: f.number(0, 20),
            /* How one sits on it: with the legs over the edge, or flat on the ground. */
            pose: f.oneOf(["edge", "flat"]),
            /* Metres from the middle. stand: clear of it, to the side; foot: the same past its foot end;
               seat: where the feet are while sitting on the edge; seatZ: how far down from the middle. */
            stand: f.metres(0.3, 5), foot: f.metres(0.3, 6), seat: f.metres(0, 4), seatZ: f.metres(-3, 3)
        };
        /* prompt: with E; sleep: for the choice with G; sleeping, sitting: while one does; wake: after one died near it. */
        static texts = ["prompt", "sleep", "sleeping", "sitting", "wake"];
        /** What a kind of thing is like to rest on, or null. @param {string | null | undefined} id @returns {any} */
        static of(id) {
            return InselAdventure.Entities.settings(id, SleepingPlace);
        }
    }

    /** Can be taken along as an item and laid out somewhere else. */
    class Portable extends Ability {
        static fields = { item: f.text() };
        static texts = ["pack", "packHint", "packed", "laidOut", "noRoom"];
        actions() {
            const self = this;
            return [{ icon: this.game.ICONS[this.settings.item], title: this.words.pack, desc: this.words.packHint, enabled: true, run: function () {
                self.pack();
            } }];
        }
        pack() {
            const game = this.game, S = game.S, e = this.entity, item = this.settings.item, words = this.words;
            if (!e.world.holds(e) || S.sleeping) {
                return;
            }
            game.beginAction("pick", { x: e.x, z: e.z, r: 0.35 }, function () {
                if (!e.world.remove(e)) {
                    return;
                }
                S.inv[item] = (S.inv[item] || 0) + 1;
                game.bumpChip(item);
                game.sfx.pickup();
                game.toast(words.packed);
                game.refreshHUD();
                game.saveGame("action");
            });
        }
        /** The kind of thing an item becomes, or null. @param {string} item @returns {string | null} */
        static thingOf(item) {
            const Kind = InselAdventure.Entities.all().find(function (/** @type {any} */ kind) {
                return (InselAdventure.Entities.settings(kind.id, Portable) || {}).item === item;
            });
            return Kind ? Kind.id : null;
        }
        /** Lays an item from the inventory out right in front of the player. @param {any} world @param {string} item */
        static layOut(world, item) {
            const game = world.game, S = game.S, id = Portable.thingOf(item);
            if (!id || S.mode !== "playing" || S.sleeping || S.skid || S.swimming || game.climbs() || !(S.inv[item] > 0)) {
                return;
            }
            const words = InselAdventure.Catalogs.buildings[id], room = InselAdventure.Entities.settings(id, Placement);
            const spot = room.floor && game.floorSpot(id) || { x: S.px + Math.sin(S.face) * (room.radius + 0.4), z: S.pz + Math.cos(S.face) * (room.radius + 0.4) };
            if (!game.spotValid(spot, id)) {
                game.toast(words.noRoom);
                game.sfx.denied();
                return;
            }
            game.endResting();
            S.inv[item]--;
            game.clearSite(spot, room.radius + 0.4, room.clear);
            world.place(id, { x: spot.x, z: spot.z, rot: spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z), y: spot.y });
            game.sfx.build();
            game.toast(words.laidOut);
            game.refreshHUD();
            game.saveGame("action");
        }
    }

    /** The map shows it with a sign of OWN_SIGNS in minimap.js. */
    class MapSign extends Ability {
        static fields = { symbol: f.text() };
    }

    InselAdventure.Abilities = {
        BuildPlan: BuildPlan, Placement: Placement, Solid: Solid, LiesFlat: LiesFlat, Heap: Heap, SmallerIndoors: SmallerIndoors, Opens: Opens,
        Container: Container, Fire: Fire, WaterSource: WaterSource, SleepingPlace: SleepingPlace, Portable: Portable, Dismantle: Dismantle, MapSign: MapSign
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Abilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
