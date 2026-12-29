/**
 * Insel Adventure - domain core.
 *
 * This file intentionally has no DOM and no Three.js dependency. It owns
 * configuration and pure game rules (what they are about is in data/) so they can be reasoned about
 * and tested without rendering the island. Presentation code lives in
 * game-app.js and translates these rules into meshes and HUD elements.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    /** Small numeric helpers shared by domain and presentation code. */
    class MathUtils {
        static clamp(value, min, max) {
            return Math.max(min, Math.min(max, value));
        }

        static clamp01(value) {
            return value < 0 ? 0 : value > 1 ? 1 : value;
        }

        /** Does a place belong to a lake? One from the plan is round, others know their shape (water-ways.js). @param {any} lake @param {number} x @param {number} z @returns {boolean} */
        static inLake(lake, x, z) {
            return lake.covers ? lake.covers(x, z) : Math.hypot(x - lake.x, z - lake.z) < lake.r;
        }

        static lerp(a, b, t) {
            return a + (b - a) * t;
        }

        /** Smoothstep with the same argument order as the original game code. */
        static smooth(edge0, edge1, value) {
            const t = MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
            return t * t * (3 - 2 * t);
        }

        /** A whole number out of [from, to], each as likely as the others, for a roll of 0 to 1. @param {number[]} range @param {number} roll @returns {number} */
        static evenly(range, roll) {
            const from = /** @type {number} */ (range[0]), to = /** @type {number} */ (range[1]);
            return from + Math.floor(MathUtils.clamp(roll, 0, 0.999999) * (to - from + 1));
        }

        /** Shortest signed turn from one heading to another, -PI..PI. */
        static turn(from, to) {
            return Math.atan2(Math.sin(to - from), Math.cos(to - from));
        }
    }

    /** Deterministic random source used for reproducible world generation. */
    class SeededRandom {
    /** The same source as a plain function returning the next number. */
        static source(seed) {
            const random = new SeededRandom(seed);
            /* state(): a source made with this number goes on from here in the same way. */
            return Object.assign(function () {
                return random.next();
            }, { state: function () {
                return random.state;
            } });
        }

        constructor(seed) {
            this.state = seed | 0;
        }

        next() {
            const seed = this.state = this.state + 0x6D2B79F5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        }

        range(min, max) {
            return min + this.next() * (max - min);
        }

        pick(values) {
            return values[Math.floor(this.next() * values.length)];
        }

        /** Triangular distribution in [-1, 1], useful for clustered placement. */
        gauss() {
            return this.next() + this.next() - 1;
        }
    }

    /**
     * Central, documented game configuration.
     *
     * The island size is a first-class parameter. Authored world features are
     * stored once at the normal scale in terrain-model.js and scaled from
     * `scale`; object sizes such as the player and buildings stay physical.
     * Tree and forest parameters are also centralized here so balance changes
     * do not require hunting through rendering code.
     */
    class GameConfig {
        constructor(islandSizeId, overrides) {
            const preset = GameConfig.PRESETS[GameConfig.normalizeIslandSize(islandSizeId)];
            const options = overrides || {};

            this.islandSize = preset.id;
            this.islandLabel = preset.label;
            this.scale = preset.scale;
            this.areaScale = this.scale * this.scale;
            this.heightScale = Math.pow(this.scale, 0.5);

            // World dimensions. Normal preserves the previous island: coast radius
            // 1980 units and a minimum coast-to-coast walk of more than 10 minutes
            // at the walking speed of data/movement.js.
            this.baseCoastRadius = 1980;
            this.coastRadius = this.baseCoastRadius * this.scale;
            this.terrainSize = 4700 * this.scale;
            this.terrainSegments = MathUtils.clamp(
                Math.round(704 * Math.sqrt(this.scale)), 440, 880);
            this.walkSpeed = InselAdventure.GameData.movement.speed.walk;
            this.sprintSpeed = InselAdventure.GameData.movement.speed.sprint;
            this.seed = 20261212;

            // Gothic-like relief: high plateaus, cliff bands and deep river
            // gorges. `cliffStrength` is how much of a band becomes a wall.
            this.cliffStrength = options.cliffStrength == null ? 0.72 : options.cliffStrength;
            this.cliffStep = 27 * this.heightScale;
            this.coastalCliffHeight = 24 * this.heightScale;
            this.peakHeightMultiplier = 1.82;
            this.ridgeHeightMultiplier = 1.95;
            this.plateauHeightMultiplier = 1.55;

            // Forest balance. targetForestDensity is the density of spots where a
            // tree could grow (about one per 3 m grid cell). TreeSpacingRules then
            // keeps only those with enough room, about a fifth of them. Changing
            // this value changes the ids of felled trees in old save games.
            this.forestDensityMultiplier =
        options.forestDensityMultiplier == null ? 50 : options.forestDensityMultiplier;
            this.baselineForestDensity = 0.0022;
            this.targetForestDensity =
        this.baselineForestDensity * this.forestDensityMultiplier;
            this.forestGrowthShare = 0.2;

            // Normal trees are twice their previous size. Giant trees are twice
            // their previous size again, i.e. roughly ten times an old normal tree
            // and five times a new normal tree.
            this.treeScale = options.treeScale == null ? 2 : options.treeScale;
            this.giantTreeScale = options.giantTreeScale == null ? 2 : options.giantTreeScale;

            Object.freeze(this);
        }

        /** Minimum straight-line coast-to-coast walking time in seconds. */
        get crossingSeconds() {
            return (2 * this.coastRadius * 0.945) / this.walkSpeed;
        }

        /** Scale an authored geographic distance into this island size. */
        distance(value) {
            return value * this.scale;
        }

        /** Scale an authored height threshold into this island size. */
        height(value) {
            return value * this.heightScale;
        }

        /** Scale a placement count so density per area stays constant. */
        areaCount(value) {
            return Math.max(1, Math.round(value * this.areaScale));
        }

        static normalizeIslandSize(value) {
            const id = String(value || "normal").toLowerCase()
                .replace("ß", "ss").replace("groß", "gross");
            const aliases = {
                small: "small", normal: "normal", medium: "normal", large: "large", huge: "huge",
                // German ids from older saves and links.
                klein: "small", gross: "large", riesig: "huge"
            };
            return aliases[id] || "normal";
        }

    }

    /** The one island of the game. The other sizes only prove in tests that the world scales. */
    GameConfig.ISLAND = "normal";
    GameConfig.PRESETS = Object.freeze({
        small: Object.freeze({ id: "small", label: phrase("core.small"), scale: 0.55 }),
        normal: Object.freeze({ id: "normal", label: phrase("core.normal"), scale: 1 }),
        large: Object.freeze({ id: "large", label: phrase("core.large"), scale: 1.35 }),
        huge: Object.freeze({ id: "huge", label: phrase("core.huge"), scale: 1.7 })
    });

    /* The things of the game: data/ and the texts of lang/, put together. */
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }
    if (typeof require === "function" && !InselAdventure.GameData.movement) {
        require("./data/planting.js");
        require("./data/finds.js");
        require("./data/fishing.js");
        require("./data/forestry.js");
        require("./data/digging.js");
        require("./data/needs.js");
        require("./data/movement.js");
    }
    const FISHING = InselAdventure.GameData.fishing, PALM_BEACH = InselAdventure.GameData.planting.palmBeach;
    const FORESTRY = InselAdventure.GameData.forestry, DIGGING = InselAdventure.GameData.digging, NEEDS = InselAdventure.GameData.needs;
    const Catalogs = InselAdventure.Catalogs;
    const Items = InselAdventure.Items, Traits = InselAdventure.ItemAbilities;

    /** How far a value is on the way [none, full], 0 to 1; the range may run downwards. */
    function along(range, value) {
        return MathUtils.clamp((value - range[0]) / (range[1] - range[0]), 0, 1);
    }
    /** The same, starting and ending gently. */
    function eased(range, value) {
        return MathUtils.smooth(range[0], range[1], value);
    }

    /** Inventory rules operating on the plain serializable game state. */
    class Inventory {
        constructor(state) {
            this.state = state;
        }

        canAfford(cost) {
            const inv = this.state.inv;
            return Object.keys(cost || {}).every(function (type) {
                return (inv[type] || 0) >= (cost[type] || 0);
            });
        }

        pay(cost) {
            if (!this.canAfford(cost)) {
                return false;
            }
            const inv = this.state.inv;
            Object.keys(cost || {}).forEach(function (type) {
                inv[type] = (inv[type] || 0) - (cost[type] || 0);
            });
            return true;
        }
    }

    /** Tool-belt rules: ownership and the currently equipped tool. */
    class ToolBelt {
        constructor(state) {
            this.state = state;
        }

        owns(type) {
            return !!this.state.tools[type];
        }

        equip(type) {
            /* Bare hands ("hand") are always available and mean no tool. */
            if (type !== "hand" && !this.owns(type)) {
                return false;
            }
            this.state.tools.equipped = type;
            this.state.tools.stowed = null;
            return true;
        }

        /**
         * Deliberate selection (belt tap, number key, inventory, cycle).
         * On land it equips at once. While swimming or diving the hand
         * stays empty - no tool is held or usable in deep water - and
         * the choice is only remembered: it is what gets re-equipped
         * back on land, replacing whatever was stowed on entering the
         * water. Selecting the bare hand in the water remembers nothing.
         */
        select(type, inWater) {
            if (type !== "hand" && !this.owns(type)) {
                return false;
            }
            if (inWater) {
                this.state.tools.equipped = "hand";
                this.state.tools.stowed = type === "hand" ? null : type;
            } else {
                this.state.tools.equipped = type;
                this.state.tools.stowed = null;
            }
            return true;
        }

        /**
         * Swimming or diving starts: the equipped tool goes back on the
         * belt (never lost) and is remembered for the way out. Already
         * empty hands keep any earlier deliberate selection untouched.
         * Returns the stowed tool, or null.
         */
        stowForSwim() {
            const equipped = this.state.tools.equipped;
            if (equipped && equipped !== "hand" && this.owns(equipped)) {
                this.state.tools.stowed = equipped;
            }
            this.state.tools.equipped = "hand";
            return this.state.tools.stowed || null;
        }

        /**
         * Back on land (wading out, respawning, loading ashore): the
         * remembered tool is re-equipped, unless the player deliberately
         * chose the bare hand meanwhile. Returns what is now equipped.
         */
        restoreAfterSwim() {
            const stowed = this.state.tools.stowed;
            this.state.tools.stowed = null;
            if (stowed && this.owns(stowed)) {
                this.state.tools.equipped = stowed;
            }
            return this.state.tools.equipped;
        }

        grant(type, equip) {
            this.state.tools[type] = true;
            if (equip !== false) {
                this.state.tools.equipped = type;
            }
        }
    }

    /**
     * Storage rules for one placed cabinet ("Schrank") or chest ("Kiste").
     *
     * A cabinet has 24 compartments (slots), a chest 12; each holds up to
     * 20 units of a single stackable item type. Tools and weapons can be
     * stored too: each one takes a whole compartment, leaves the tool
     * belt (equipped/stowed cleared) and comes back onto the belt when
     * taken out again. The drinking vessel stays with the player. Every
     * cabinet owns its own `contents` object;
     * transfers move an amount that is computed up front and then applied
     * to both sides, so items are never lost or duplicated, including
     * when the cabinet is (nearly) full: only what fits is deposited.
     */
    class CabinetStorage {
        constructor(contents, slots) {
            this.slots = slots || CabinetStorage.SLOTS;
            this.contents = CabinetStorage.normalize(contents, this.slots);
        }

        /** Slots occupied by the current contents. */
        usedSlots() {
            let slots = 0;
            CabinetStorage.STORABLE.forEach((type) => {
                slots += CabinetStorage.isTool(type)
                    ? this.contents[type]
                    : Math.ceil(this.contents[type] / CabinetStorage.STACK_SIZE);
            });
            return slots;
        }
        static isTool(type) {
            return CabinetStorage.TOOLS.indexOf(type) >= 0;
        }

        freeSlots() {
            return Math.max(0, this.slots - this.usedSlots());
        }

        /** How many more units of `type` fit right now. */
        freeCapacityFor(type) {
            if (CabinetStorage.isTool(type)) {
                return this.freeSlots();
            }
            if (CabinetStorage.ITEMS.indexOf(type) < 0) {
                return 0;
            }
            const count = this.contents[type];
            const partial = count % CabinetStorage.STACK_SIZE;
            const roomInOpenSlot = partial === 0 ? 0 : CabinetStorage.STACK_SIZE - partial;
            return roomInOpenSlot + this.freeSlots() * CabinetStorage.STACK_SIZE;
        }

        /**
         * Move up to `amount` units of `type` from the player inventory
         * object `inv` into this cabinet. Returns the amount actually
         * moved (limited by what the player carries and what fits).
         */
        deposit(inv, type, amount) {
            const moved = Math.max(0, Math.min(
                Math.floor(amount) || 0,
                Math.floor(inv[type]) || 0,
                this.freeCapacityFor(type)));
            if (moved > 0) {
                inv[type] -= moved;
                this.contents[type] += moved;
            }
            return moved;
        }

        /**
         * Move up to `amount` units of `type` from this cabinet back into
         * the player inventory object `inv`. Returns the amount moved.
         */
        withdraw(inv, type, amount) {
            if (CabinetStorage.ITEMS.indexOf(type) < 0) {
                return 0;
            }
            const moved = Math.max(0, Math.min(
                Math.floor(amount) || 0,
                this.contents[type]));
            if (moved > 0) {
                this.contents[type] -= moved;
                inv[type] = (Math.floor(inv[type]) || 0) + moved;
            }
            return moved;
        }

        /**
         * Put the tool `type` from the belt (`tools` state) into this
         * storage: it leaves the belt, and an equipped or swim-stowed
         * tool becomes the bare hand. Returns 1 when it moved.
         */
        depositTool(tools, type) {
            if (!CabinetStorage.isTool(type) || !tools || !tools[type]) {
                return 0;
            }
            if (this.freeCapacityFor(type) < 1) {
                return 0;
            }
            tools[type] = false;
            if (tools.equipped === type) {
                tools.equipped = "hand";
            }
            if (tools.stowed === type) {
                tools.stowed = null;
            }
            this.contents[type] += 1;
            return 1;
        }

        /**
         * Take a stored tool back onto the belt. Refused while the same
         * tool is already on the belt, so a spare stays stored instead
         * of merging into the one carried. Returns 1 when it moved.
         */
        withdrawTool(tools, type) {
            if (!CabinetStorage.isTool(type) || !tools || tools[type]) {
                return 0;
            }
            if (this.contents[type] < 1) {
                return 0;
            }
            this.contents[type] -= 1;
            tools[type] = true;
            return 1;
        }

        /** Plain serializable copy for the save game. */
        serialize() {
            const out = {};
            CabinetStorage.STORABLE.forEach((type) => {
                out[type] = this.contents[type];
            });
            return out;
        }

        /**
         * Sanitize arbitrary (e.g. loaded) contents: known item types only,
         * non-negative integers, and never more than the slot capacity.
         * Excess from a corrupt save is trimmed item by item.
         */
        static normalize(contents, slots) {
            const out = {};
            let slotsLeft = slots || CabinetStorage.SLOTS;
            CabinetStorage.STORABLE.forEach(function (type) {
                const raw = contents && typeof contents === "object" ? Number(contents[type]) : 0;
                let count = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
                if (CabinetStorage.isTool(type)) {
                    /* A tool takes a whole compartment, never a stack. */
                    count = Math.min(count, slotsLeft);
                    out[type] = count;
                    slotsLeft -= count;
                    return;
                }
                const maxHere = slotsLeft * CabinetStorage.STACK_SIZE;
                count = Math.min(count, maxHere);
                out[type] = count;
                slotsLeft -= Math.ceil(count / CabinetStorage.STACK_SIZE);
            });
            return out;
        }
    }
    CabinetStorage.SLOTS = 24;
    CabinetStorage.CHEST_SLOTS = 12;
    CabinetStorage.STACK_SIZE = 20;
    CabinetStorage.ITEMS = Object.freeze(Object.keys(Catalogs.items));
    /* Tools/weapons that can be stored, in belt order. Kept apart from
       ITEMS: they are no stackable inventory entries, so the inventory,
       the starter kit and the carried counts never see them. */
    CabinetStorage.TOOLS = Catalogs.toolOrder;
    CabinetStorage.STORABLE = Object.freeze(CabinetStorage.ITEMS.concat(CabinetStorage.TOOLS));

    /**
     * Organic tree age/size distribution for the forest.
     *
     * Instead of uniform tree heights, every tree gets an age factor
     * (relative to a mature tree of its species) from a continuous
     * distribution with recognizable age classes: young saplings,
     * half-grown trees, mature trees, large old trees, occasional
     * huge veterans and rare ancient giants that reach about twice
     * the previous maximum height (in addition to the landmark
     * giants), see ages in data/forestry.js. The caller mixes a per-tree random roll with grove
     * noise and a forest-edge bias, so age classes form natural
     * clusters and saplings favour clearings and edges instead of a
     * checkerboard. Because the grove noise can push the roll past 1,
     * the ancient threshold sits above 1: that keeps ancient giants
     * rare (a few per thousand trees) instead of several percent.
     */
    class TreeAgeRules {
    /**
     * @param roll 0..1 age roll (random mixed with grove/edge bias)
     * @param within 0..1 continuous variation inside the age class
     * @returns {{factor:number, ageClass:string}}
     */
        static ageFor(roll, within) {
            const w = MathUtils.clamp(within, 0, 1), ages = FORESTRY.ages;
            const age = ages.find(function (a) {
                return roll < a.upTo;
            }) || ages[ages.length - 1];
            return { factor: MathUtils.lerp(age.size[0], age.size[1], w), ageClass: age.age };
        }

        /**
         * Relative trunk thickness: saplings are slim, veterans massive.
         * Ancient giants keep thickening, but slower than their height
         * grows, so they read as towering old trees and not as barrels.
         */
        static trunkWidthFactor(factor) {
            return shareAt(FORESTRY.trunk, factor);
        }

        /** Relative crown width: young crowns are small, old ones broad. */
        static crownFactor(factor) {
            return shareAt(FORESTRY.crown, factor);
        }

        /**
         * Felling hits scaled by size; saplings fall in 1-2 hits and an
         * ancient giant is a long job with the axe.
         */
        static hitsFor(factor, matureHits) {
            return Math.max(1, Math.round(
                matureHits * MathUtils.clamp(factor, FORESTRY.blows.size[0], FORESTRY.blows.size[1])));
        }

        /** Wood yield scaled by size; tiny saplings give almost none. */
        static woodFor(factor, matureWood) {
            const wood = FORESTRY.wood;
            if (factor < wood.none) {
                return 0;
            }
            if (factor < wood.one) {
                return 1;
            }
            return Math.max(1, Math.round(
                matureWood * MathUtils.clamp(factor * factor, wood.square[0], wood.square[1])));
        }
    }

    /** On the line through the points [size, share]; past the last it goes on as before. */
    function shareAt(points, size) {
        let i = 1;
        while (i < points.length - 1 && size > points[i][0]) {
            i++;
        }
        const a = points[i - 1], b = points[i];
        return MathUtils.lerp(a[1], b[1], (size - a[0]) / (b[0] - a[0]));
    }

    /**
     * How much ground a tree needs. Two trees never stand closer than the sum
     * of their radii: about 5.5 m between grown broadleaf trees, less between
     * young ones, pines and palms, and a wide clearing around an ancient
     * giant, whose crown shades everything under it.
     */
    class TreeSpacingRules {
    /** group: "broadleaf", "pine" or "palm", see TreeShape.room in abilities/trees.js. */
        static radiusFor(height, group) {
            const room = FORESTRY.room, own = room[group];
            return own[0] + own[1] * Math.min(height, room.tallest);
        }
    }

    const DAY = NEEDS.day, NIGHT = DAY.night, SEASONS = 4;

    /** Day/night clock rules. One game day lasts 20 real minutes. */
    class TimeSystem {
        static isNight(state) {
            return state.hour >= NIGHT[0] || state.hour < NIGHT[1];
        }

        /**
         * Season of a game day: fifteen days each, day 1 starts in spring,
         * then summer, autumn, winter, and spring again on day 61.
         */
        static seasonForDay(day) {
            const seasons = [phrase("core.spring"), phrase("core.summer"), phrase("core.fall"), phrase("core.winter")];
            return seasons[TimeSystem.seasonIndexForDay(day)];
        }

        /** 0 spring, 1 summer, 2 autumn, 3 winter; day 1 starts in spring. */
        static seasonIndexForDay(day) {
            return Math.floor(TimeSystem.dayOfYear(day) / DAY.season);
        }

        /** Day within the sixty-day year, 0..59 (day 1 is 0). */
        static dayOfYear(day) {
            const n = Math.floor(day) || 1;
            const year = SEASONS * DAY.season;
            return ((n - 1) % year + year) % year;
        }

        /**
         * Nights that stay warm: late spring (the last five days), all of
         * summer and early autumn (the first five days). `day` is the day
         * the evening belongs to, so the warm spell is one unbroken run of
         * nights from the evening of spring day 11 to the morning after
         * autumn day 5.
         */
        static warmNight(day) {
            const ofYear = TimeSystem.dayOfYear(day);
            return ofYear >= DAY.warm[0] && ofYear < DAY.warm[1];
        }

        /** Night cold that can hurt: a night outside the warm spell. */
        static coldNight(state) {
            if (!TimeSystem.isNight(state)) {
                return false;
            }
            const evening = state.hour >= NIGHT[0] ? state.day : state.day - 1;
            return !TimeSystem.warmNight(evening);
        }

        static absoluteHours(state) {
            return (state.day - 1) * 24 + state.hour;
        }

        /** Advance time and return transition flags for presentation feedback. */
        static advance(state, dt) {
            const previousHour = state.hour;
            state.hour += dt * (24 / DAY.seconds);
            let newDay = false;
            if (state.hour >= 24) {
                state.hour -= 24;
                state.day++;
                newDay = true;
            }
            if (TimeSystem.isNight(state)) {
                state.wasNight = true;
            }
            const survivedNight = state.wasNight && previousHour < DAY.survived && state.hour >= DAY.survived;
            if (survivedNight) {
                state.wasNight = false;
            }
            return { previousHour: previousHour, newDay: newDay, survivedNight: survivedNight };
        }

        /**
         * Jump to the next occurrence of `hour`. The day only changes when
         * midnight lies in between: after 24:00 advance() already counted it.
         */
        static skipToMorning(state, hour) {
            if (state.hour >= hour) {
                state.day++;
            }
            state.hour = hour;
            state.wasNight = false;
        }
    }

    /**
     * Heat near lava: how strong it is at a distance from its edge, and
     * what it does. The share is 1 at the edge and fades to nothing at
     * the range. Between NEEDS.heat.warms and NEEDS.heat.hurts it is
     * pleasant: warm enough against the night cold, not hot enough to
     * hurt. Above that the damage grows with its square, so standing
     * back a few metres already helps a lot. Touching lava is death.
     */
    class HeatRules {
        static fromDistance(distance, range) {
            if (!(range > 0)) {
                return 0;
            }
            return MathUtils.clamp(1 - Math.max(0, distance) / range, 0, 1);
        }
        /** Health per second at this share of heat; nothing in the pleasant band. */
        static damage(heat) {
            const share = MathUtils.clamp(heat || 0, 0, 1), hurts = NEEDS.heat.hurts;
            if (share <= hurts) {
                return 0;
            }
            const over = (share - hurts) / (1 - hurts);
            return NEEDS.heat.health * over * over;
        }
        /** Does this much lava heat keep the night cold away? @param {number} heat */
        static warms(heat) {
            return (heat || 0) >= NEEDS.heat.warms;
        }
    }

    /**
     * Survival rules for hunger, thirst, stamina, cold and health.
     * The caller supplies context (movement, shelter, fire) and turns the
     * returned flags into toasts/sound; this class never touches the DOM.
     */
    class SurvivalSystem {
    /** Share of the original hunger and thirst that still counts: needs stay in the background of the adventure. */
        static get NEED() {
            return NEEDS.share.needs;
        }
        /** Share of the original strain of running, climbing and working. */
        static get EFFORT() {
            return NEEDS.share.effort;
        }

        static tick(state, dt, context) {
            const clamp = MathUtils.clamp;
            const flags = {};
            // Already dead (e.g. from a fall): regeneration must not revive.
            if (state.health <= 0) {
                return flags;
            }

            const thirst = NEEDS.thirst, midday = thirst.midday, resting = NEEDS.resting, standing = NEEDS.standing;
            state.hunger = clamp(state.hunger - dt * NEEDS.hunger.always * SurvivalSystem.NEED, 0, 100);
            const thirstRate = thirst.always +
        (state.hour > midday.hours[0] && state.hour < midday.hours[1] ? midday.more : 0) +
        (state.speedNow > 0.4 ? thirst.walking : 0) +
        (context.sprinting ? thirst.sprinting : 0);
            state.thirst = clamp(state.thirst - dt * thirstRate * SurvivalSystem.NEED, 0, 100);

            if (state.resting) {
                const rest = InselAdventure.Abilities.SleepingPlace.of(state.restingOn) ? resting.soft : resting;
                const restRate = rest.stamina * (state.thirst < resting.thirsty.below ? resting.thirsty.times : 1);
                state.stamina = clamp(state.stamina + dt * restRate, 0, 100);
                if (state.hunger > resting.fed && state.thirst > resting.fed && !state.cold) {
                    state.health = clamp(state.health + dt * rest.health, 0, 100);
                }
            } else if (state.speedNow <= 0.4 && !state.swimming && state.grounded && !context.climbing) {
                state.stamina = clamp(state.stamina +
          dt * standing.stamina * (state.thirst < standing.thirsty.below ? standing.thirsty.times : 1), 0, 100);
            }

            state.heat = clamp(context.heat || 0, 0, 1);
            state.cold = TimeSystem.coldNight(state) && !context.nearFire && !context.sheltered &&
        !HeatRules.warms(state.heat);
            state.lavaTouch = !!context.lavaTouch;
            if (state.lavaTouch) {
                state.heat = 1;
                state.health = context.undying ? 1 : 0;
                if (!context.undying) {
                    flags.lavaDeath = true;
                }
                return flags;
            }

            if (state.hunger <= 0) {
                state.health -= dt * NEEDS.empty.hunger;
                if (!state.announced.starve) {
                    state.announced.starve = true;
                    flags.starving = true;
                }
            } else if (state.hunger > NEEDS.empty.again) {
                state.announced.starve = false;
            }

            if (state.thirst <= 0) {
                state.health -= dt * NEEDS.empty.thirst;
                if (!state.announced.thirst) {
                    state.announced.thirst = true;
                    flags.thirsty = true;
                }
            } else if (state.thirst > NEEDS.empty.again) {
                state.announced.thirst = false;
            }

            if (state.cold) {
                state.health -= dt * NEEDS.cold.health;
            }
            if (state.heat > 0) {
                state.health -= dt * HeatRules.damage(state.heat);
                if (state.heat > NEEDS.heat.warns && !state.announced.heat) {
                    state.announced.heat = true;
                    flags.heat = true;
                }
            }
            if (state.heat < NEEDS.heat.again) {
                state.announced.heat = false;
            }
            if (state.resting && (state.cold || state.heat > NEEDS.heat.warns || state.hunger <= 0 || state.thirst <= 0)) {
                flags.mustStandUp = true;
            }
            const healing = NEEDS.healing;
            if (state.hunger > healing.hunger && state.thirst > healing.thirst && !state.cold && state.heat < healing.heat) {
                state.health = clamp(state.health + dt * healing.health, 0, 100);
            }
            /* Debug mode: hurt, but never dead. */
            if (context.undying && state.health < 1) {
                state.health = 1;
            }
            return flags;
        }
    }

    /** Hunger, thirst, stamina and health per hour of sleep on or in a kind of thing. @param {string} kind @returns {any} */
    function restOn(kind) {
        const { SleepingPlace, House } = InselAdventure.Abilities, of = InselAdventure.Entities.settings;
        return SleepingPlace.of(kind) || of(kind, House).sleep;
    }

    /**
     * Sleeping by day or night. A plan is computed before the dialog is
     * shown, so every option can name its wake day, wake time and duration.
     * Clock targets mean their next occurrence at least fifteen minutes
     * away: choosing "until evening" at 18:50 therefore means tomorrow
     * evening, never a near-zero nap. Applying a plan moves day/hour and the vital
     * stats together; hunger and thirst stop at the old sleep floor and
     * health never falls to death in sleep, while poor nourishment or a
     * cold night sharply limits recovery.
     */
    class SleepRules {
        static get OPTIONS() {
            return NEEDS.sleep.choices.map(function (choice) {
                return Object.assign({ label: phrase("core.sleep." + choice.id) }, choice);
            });
        }

        static plan(state, option) {
            const found = SleepRules.OPTIONS.filter(function (o) {
                return o.id === (typeof option === "string" ? option : option && option.id);
            })[0];
            if (!found) {
                return null;
            }
            let hours = found.hours;
            if (hours == null) {
                hours = (found.hour - state.hour + 24) % 24;
                if (hours < NEEDS.sleep.nap) {
                    hours += 24;
                }
            }
            const wake = TimeSystem.absoluteHours(state) + hours;
            return {
                id: found.id, label: found.label, hours: hours,
                wakeDay: Math.floor(wake / 24) + 1,
                wakeHour: wake % 24
            };
        }

        static plans(state) {
            return SleepRules.OPTIONS.map(function (option) {
                return SleepRules.plan(state, option);
            });
        }

        /** Hours of the interval [start, start + hours) that are night. */
        static nightHours(start, hours) {
            return SleepRules.nightHoursWhere(start, hours, function () {
                return true;
            });
        }

        /**
         * Hours of the interval that are a cold night: warm nights of late
         * spring, summer and early autumn never count against the sleeper.
         */
        static coldNightHours(start, hours) {
            return SleepRules.nightHoursWhere(start, hours, function (eveningDay) {
                return !TimeSystem.warmNight(eveningDay);
            });
        }

        static nightHoursWhere(start, hours, counts) {
            let total = 0;
            const end = start + hours;
            for (let day = Math.floor(start / 24) - 1; day * 24 < end; day++) {
                if (!counts(day + 1)) {
                    continue;
                }   // the evening belongs to day + 1
                const from = Math.max(start, day * 24 + NIGHT[0]);
                const to = Math.min(end, day * 24 + 24 + NIGHT[1]);
                if (to > from) {
                    total += to - from;
                }
            }
            return total;
        }

        /**
         * Advance the sleeper to the plan's wake time. spotKind is a kind
         * of thing with a SleepingPlace or a House; context says whether a fire or shelter keeps the
         * night cold away. Returns what changed, or null for a dead sleeper.
         */
        static apply(state, plan, spotKind, context) {
            if (!plan || state.health <= 0) {
                return null;
            }
            context = context || {};
            const clamp = MathUtils.clamp;
            const sleep = NEEDS.sleep, least = sleep.least, rates = restOn(spotKind);
            const start = TimeSystem.absoluteHours(state);
            const coldHours = context.sheltered || context.nearFire
                ? 0 : SleepRules.coldNightHours(start, plan.hours);
            const hungerBefore = state.hunger, thirstBefore = state.thirst;
            const staminaBefore = state.stamina, healthBefore = state.health;
            state.hunger = clamp(state.hunger - rates.hunger * SurvivalSystem.NEED * plan.hours, least, 100);
            state.thirst = clamp(state.thirst - rates.thirst * SurvivalSystem.NEED * plan.hours, least, 100);
            const nourished = Math.min(state.hunger, state.thirst);
            const gained = function (rule) {
                if (nourished <= least) {
                    return rule.least;
                }
                const step = rule.below.find(function (s) {
                    return nourished < s[0];
                });
                return step ? step[1] : 1;
            };
            state.stamina = clamp(state.stamina +
        rates.stamina * plan.hours * gained(sleep.stamina), 0, 100);
            let healthFactor = gained(sleep.health);
            if (coldHours > 0) {
                healthFactor *= sleep.health.cold;
            }
            const harm = sleep.harm, penalty = Math.min(harm.most,
                (nourished <= least ? harm.least * plan.hours : 0) +
        Math.min(harm.coldMost, harm.cold * coldHours));
            state.health = clamp(
                state.health + rates.health * plan.hours * healthFactor - penalty,
                Math.min(healthBefore, 1), 100);
            state.day = plan.wakeDay;
            state.hour = plan.wakeHour;
            state.speedNow = 0;
            state.cold = TimeSystem.coldNight(state) &&
        !context.nearFire && !context.sheltered;
            state.wasNight = TimeSystem.isNight(state);
            if (state.hunger > NEEDS.empty.again) {
                state.announced.starve = false;
            }
            if (state.thirst > NEEDS.empty.again) {
                state.announced.thirst = false;
            }
            return {
                hours: plan.hours, wakeDay: state.day, wakeHour: state.hour,
                hungerCost: hungerBefore - state.hunger,
                thirstCost: thirstBefore - state.thirst,
                staminaGain: state.stamina - staminaBefore,
                healthGain: state.health - healthBefore,
                coldHours: coldHours
            };
        }
    }

    /**
     * Sea-life balance: the two chance rules the player asked for, with
     * the numbers of data/fishing.js. Everything here is pure and unit-tested; the
     * presentation layer (sea-life.js, game-app.js) only feeds in how
     * many animals are actually visible near the bobber or the diver.
     */
    class SeaLifeRules {
    /**
     * Bite chance for one waiting window while fishing.
     * `visibleScore` weights the fish the player can actually see near
     * the bobber (closer fish count more; a school scores roughly
     * 3-6). No visible fish still leaves a real base chance, and a
     * visible school raises it substantially; the curve is monotonic
     * and capped below certainty.
     */
        static fishingChance(visibleScore, hasBait) {
            /* No worm on the hook, no bite: fish only react to bait.
               Callers that do not say assume bait, as before. */
            if (hasBait === false) {
                return 0;
            }
            const score = Math.max(0, Number(visibleScore) || 0);
            return byFishSeen(FISHING.rod.chance, score);
        }

        /**
         * Chance that one underwater search/pickup action finds something.
         * With a visible shell, starfish, crab or fish in reach the find
         * is very likely; searching bare seabed still has a small, clearly
         * lower, non-zero chance of turning up a hidden shell or starfish.
         */
        static diveFindChance(visibleCount) {
            const count = Math.max(0, Math.floor(Number(visibleCount) || 0));
            const chance = FISHING.dive.chance;
            if (count <= 0) {
                return chance.blind;
            }
            return Math.min(chance.most, chance.seen + chance.more * (count - 1));
        }

        /** Seconds of breath underwater before it runs out. */
        static breathSeconds() {
            return FISHING.dive.breath;
        }

        /**
         * Fill missing inventory/total fields of an older save with zero
         * (sea items, the sea total) without touching existing counts, so
         * migrating never loses or duplicates anything.
         */
        static migrateInventory(inv, totals) {
            const outInv = {};
            CabinetStorage.ITEMS.forEach(function (type) {
                const raw = inv && typeof inv === "object" ? Number(inv[type]) : 0;
                outInv[type] = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
            });
            const outTotals = {};
            ["food", "wood", "stone", "eaten", "sea", "forage"].forEach(function (key) {
                const raw = totals && typeof totals === "object" ? Number(totals[key]) : 0;
                outTotals[key] = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
            });
            return { inv: outInv, totals: outTotals };
        }
    }

    /** From none, with no fish in sight, towards most, the more are seen. */
    function byFishSeen(rule, score) {
        return rule.none + (rule.most - rule.none) * (1 - Math.exp(-score / rule.score));
    }

    /**
     * Earthworms as fishing bait: digging with the shovel (or the
     * trowel) in a meadow sometimes turns some up. A meadow here is
     * open, fairly flat grassland - low forest mask, away from the
     * beach sand and the cliffs; moist meadow soil holds more worms
     * than dry. Pure and unit-tested; the digging layer feeds in the
     * measured site values.
     */
    class WormRules {
        static isMeadow(site) {
            if (!site) {
                return false;
            }
            const on = FISHING.worms;
            return site.height >= on.height[0] && site.height <= on.height[1] &&
        site.slope <= on.slope && site.forest <= on.forest && site.shore >= on.shore;
        }
        /** Chance that one dig in this soil turns up worms. */
        static chance(site) {
            if (!WormRules.isMeadow(site)) {
                return 0;
            }
            const range = FISHING.worms.moist, chance = FISHING.worms.chance;
            const moist = MathUtils.clamp(((Number(site.moisture) || 0) - range[0]) / (range[1] - range[0]), 0, 1);
            return MathUtils.lerp(chance[0], chance[1], moist);
        }
        /** Worms from one dig, 0 when the roll misses or no meadow. */
        static yield(site, roll, countRoll) {
            const r = roll == null ? Math.random() : roll;
            if (r >= WormRules.chance(site)) {
                return 0;
            }
            const c = countRoll == null ? Math.random() : countRoll;
            return FISHING.worms.found.filter(function (n) {
                return c < n[1];
            })[0][0];
        }
    }

    /**
     * Palm habitat: palms grow only in the coastal beach band, never
     * inland among the other trees. The band is measured in metres
     * from the sea shoreline (not as a fraction of the island radius,
     * which put palms hundreds of metres inland on the big islands):
     * a short walk from the water, on low ground just above sea level,
     * on a gentle slope, and not on a lake shore or river bank deep
     * inland - only the sea coast counts as beach. River mouths inside
     * the band are fine as long as the trunk keeps clear of the channel.
     * World generation feeds in the measured spot values; every palm
     * placement path (groves, single trees, bank trees, starting beach,
     * regrowth) checks this one rule, and spots outside the band get a
     * local tree instead so forest density does not collapse.
     */
    class PalmHabitatRules {
    /**
     * @param spot {{shoreDistance:number, height:number, slope:number,
     *   inLake:boolean, riverDistance:number}} shoreDistance is metres
     *   inland from the sea shoreline (negative in the sea), height is
     *   metres above sea level.
     */
        static isHabitat(spot) {
            return spot.shoreDistance >= PALM_BEACH.shore[0] && spot.shoreDistance <= PALM_BEACH.shore[1] &&
        spot.height >= PALM_BEACH.height[0] && spot.height <= PALM_BEACH.height[1] &&
        spot.slope <= PALM_BEACH.slope && !spot.inLake && spot.riverDistance > PALM_BEACH.river;
        }
        /**
         * The low coastal strip where other trees keep out, so palm groves
         * are not mixed into broadleaf/pine forest at the beach either.
         * Slightly wider and taller than the palm band itself: the forest
         * edge starts behind the palms. Cliff coasts above the height
         * limit keep their forest.
         */
        static isCoastalBand(shoreDistance, height) {
            return shoreDistance <= PALM_BEACH.belt.shore && height < PALM_BEACH.belt.height;
        }
    }

    /**
     * Drinking rules: fresh water (river, lake, well) can be drunk and
     * used to fill the vessel; seawater can do neither. The seawater
     * hint is attempt-only: merely approaching, wading, swimming or
     * diving in the sea must never produce it. That is why the two
     * decisions are separate pure functions:
     *
     * - contextAction() is what the proximity prompt may offer. In the
     *   sea it offers a neutral "drink" action while wading (nothing
     *   while swimming or diving, where the dive action wins), and it
     *   never returns the seawater hint itself.
     * - vesselOutcome() is what an explicit drink/fill attempt (key R,
     *   the inventory or build-panel vessel button) does. Only this
     *   attempt - or selecting the neutral context drink action - may
     *   surface the hint, once per attempt.
     *
     * Fresh water always wins over salt water (river mouths), a vessel
     * that still holds fresh water is drunk from even at sea, and
     * without a vessel the attempt stays a crafting attempt. The
     * caller feeds in the measured context and turns the result into
     * prompts, toasts and sound; this class never touches the DOM.
     */
    class DrinkRules {
    /**
     * @param ctx {{fresh:boolean, salt:boolean, swimming:boolean,
     *   diving:boolean, vesselOwned:boolean, vesselWater:number,
     *   thirst:number}}
     * @returns {"drink"|"fill"|"saltDrink"|null} the context action
     *   the prompt may offer, or null for no water action.
     */
        static contextAction(ctx) {
            if (ctx.fresh) {
                return ctx.thirst > 96 && ctx.vesselOwned && ctx.vesselWater < 3
                    ? "fill" : "drink";
            }
            if (ctx.salt && !ctx.swimming && !ctx.diving) {
                return "saltDrink";
            }
            return null;
        }

        /**
         * @param ctx the contextAction() context plus {resting:boolean}
         * @returns {"fill"|"saltWater"|"drinkVessel"|"craftVessel"|"standUp"}
         *   "saltWater" means: show the seawater hint for this attempt.
         */
        static vesselOutcome(ctx) {
            if (ctx.resting) {
                return ctx.vesselOwned && ctx.vesselWater > 0
                    ? "drinkVessel" : "standUp";
            }
            if (!ctx.vesselOwned) {
                return "craftVessel";
            }
            if (ctx.fresh && ctx.vesselWater < 3) {
                return "fill";
            }
            if (ctx.salt && !ctx.fresh && ctx.vesselWater <= 0) {
                return "saltWater";
            }
            return "drinkVessel";
        }
    }

    /**
     * Dug-pit rules: what a hole can become, decided only when the
     * player opens the pit menu and picks a choice - digging itself
     * never prompts about planting. A pit is open (menu state, maybe
     * deepened), planted with one fruit and covered, or a small seep
     * ("Wasserloch") that slowly refills. The seep is deliberately
     * weaker than a built well: at most three sips, refilling over
     * hours, while the well is unlimited.
     *
     * Fruit: an apple grows an apple tree (small after two days, fruit
     * after four, as before), berries a berry bush (fruit after two
     * days), and a coconut a palm - but only in the coastal palm
     * habitat, so planted palms obey the same beach-only rule as wild
     * ones. Planting consumes exactly one fruit.
     *
     * Digging for water deepens the pit (stages 1-3) and succeeds by
     * site: low, moist ground near a river or lake is good; high,
     * dry, steep or rocky ground is poor; at the beach the seep is
     * salt water and not drinkable. The caller feeds in the measured
     * site and a random roll and turns the outcome into the world.
     *
     * Any still-open pit - fresh, deepened dry, or a seep holding
     * water - can be filled in again with the shovel. What remains
     * is a permanent brown patch of loose earth where the pit was:
     * no longer a pit (no menu, water or hollow), saved like one,
     * and digging there again replaces the patch with a new pit.
     * A planted, covered pit can never be filled in: the fruit in
     * it is safe.
     */
    class PitRules {
    /**
     * What stands in the way of digging a new pit here, or null.
     * obstacles: [{ kind, x, z, r }] circles, capsules with
     * ax/az/bx/bz, or rotated rectangles { x, z, rot, hw, hd }.
     * The pit footprint (mouth plus spoil heap) must not overlap
     * any of them - no digging through a stump, a lying trunk,
     * deadwood, a building, a rock or another pit. A filled-in
     * brown patch is the one exception: digging right on it
     * (within its `allow` distance) replaces it.
     */
        static digBlock(spot, obstacles) {
            let best = null, bestOverlap = 0;
            (obstacles || []).forEach(function (o) {
                if (!o || !isFinite(o.x) || !isFinite(o.z)) {
                    return;
                }
                let dist;
                if (o.hw != null) {
                    const dx = spot.x - o.x, dz = spot.z - o.z;
                    const cos = Math.cos(o.rot || 0), sin = Math.sin(o.rot || 0);
                    const lx = Math.abs(dx * cos - dz * sin) - o.hw;
                    const lz = Math.abs(dx * sin + dz * cos) - o.hd;
                    dist = Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) +
            Math.min(Math.max(lx, lz), 0);
                } else if (o.ax != null) {
                    const vx = o.bx - o.ax, vz = o.bz - o.az;
                    const t = MathUtils.clamp(
                        ((spot.x - o.ax) * vx + (spot.z - o.az) * vz) /
              (vx * vx + vz * vz || 1), 0, 1);
                    dist = Math.hypot(spot.x - (o.ax + vx * t),
                        spot.z - (o.az + vz * t)) - (o.r || 0);
                } else {
                    dist = Math.hypot(spot.x - o.x, spot.z - o.z) - (o.r || 0);
                }
                if (o.allow != null && Math.hypot(spot.x - o.x, spot.z - o.z) <= o.allow) {
                    return;
                }
                const overlap = PitRules.FOOTPRINT - dist;
                if (overlap > bestOverlap) {
                    bestOverlap = overlap; best = o.kind;
                }
            });
            return best;
        }

        /** Plantable fruits with growth and harvest timing. */
        static fruitInfo(type) {
            return PitRules.FRUITS[type] || null;
        }

        /**
         * Menu options for planting: one entry per fruit with the carried
         * count and, when disabled, the reason code ("none" = no fruit
         * carried, "palmHabitat" = coconut outside the beach band).
         */
        static fruitOptions(inv, palmHabitat) {
            return Object.keys(PitRules.FRUITS).map(function (type) {
                const count = Math.max(0, Math.floor(Number(inv && inv[type]) || 0));
                const reason = count <= 0 ? "none"
                    : PitRules.FRUITS[type].beach && !palmHabitat ? "palmHabitat" : null;
                return { type: type, count: count, enabled: !reason, reason: reason };
            });
        }

        /**
         * Plant one fruit: consumes exactly one from the inventory on
         * success and nothing on failure.
         * @returns {{ok:boolean, reason:string|null}}
         */
        static plant(inv, type, palmHabitat) {
            const option = PitRules.fruitOptions(inv, palmHabitat)
                .filter(function (o) {
                    return o.type === type;
                })[0];
            if (!option) {
                return { ok: false, reason: "unknown" };
            }
            if (!option.enabled) {
                return { ok: false, reason: option.reason };
            }
            inv[type] -= 1;
            return { ok: true, reason: null };
        }

        /**
         * Chance (0.03-0.92) that deepening a pit at this site reaches
         * groundwater. `depth` is the stage the pit reaches with this
         * attempt (2 or 3); deeper is better, but never certain.
         * @param site {{height:number, moisture:number, slope:number,
         *   freshDistance:number, shoreDistance:number, depth:number}}
         *   height/shoreDistance in metres, moisture about -1..1,
         *   freshDistance metres to the nearest river or lake shore.
         */
        static waterChance(site) {
            const rule = DIGGING.groundwater;
            let chance = rule.always;
            chance += MathUtils.clamp(site.moisture, -1, 1) * rule.moist;
            chance += rule.fresh.more * Math.pow(along(rule.fresh.metres, site.freshDistance), 1.5);
            chance += rule.low.more * along(rule.low.height, site.height);
            chance -= rule.high.less * along(rule.high.height, site.height);
            chance -= rule.steep.less * along(rule.steep.slope, site.slope);
            chance += (MathUtils.clamp(site.depth, 1, PitRules.MAX_DEPTH) - 1) * rule.deeper;
            return MathUtils.clamp(chance, rule.chance[0], rule.chance[1]);
        }

        /** True where groundwater would be brackish sea water. */
        static isSaltSite(site) {
            const salt = DIGGING.groundwater.salt;
            return site.shoreDistance < salt.shore && site.height < salt.height;
        }

        /**
         * Outcome of one water-digging attempt for a roll in [0, 1):
         * "fresh" seep, "salt" seep at the beach, or "dry" deeper hole.
         */
        static waterOutcome(site, roll) {
            if (roll >= PitRules.waterChance(site)) {
                return "dry";
            }
            return PitRules.isSaltSite(site) ? "salt" : "fresh";
        }

    }
    PitRules.MAX_DEPTH = DIGGING.pit.deepest;
    /* Radius of a pit with its spoil heap, for overlap checks. */
    PitRules.FOOTPRINT = DIGGING.pit.room;
    /* What is planted, with its names. */
    PitRules.FRUITS = Object.freeze(Object.keys(FORESTRY.planted).reduce(function (fruits, type) {
        fruits[type] = Object.freeze(Object.assign({
            plantLabel: phrase("core.planted." + type + ".fruit"), treeLabel: phrase("core.planted." + type + ".tree"), ownLabel: phrase("core.planted." + type + ".own")
        }, FORESTRY.planted[type]));
        return fruits;
    }, {}));

    /**
     * Factory for the serializable player/game state. Transient interaction
     * references (nearNode etc.) are kept here for the presentation layer but
     * are never written to the save file.
     */
    /**
     * Birch bark, clay and birch glue rules.
     *
     * Bark is cut from a living birch with the knife: a tree carries a
     * few strips (more when mature), each cut strip regrows over three
     * game days, and felling a birch yields at most the bark that was
     * still on it - so stripping first and felling after never pays
     * twice. Clay turns up while digging, mostly in moist low ground
     * near fresh water. Birch glue is rendered from bark in a clay pot
     * over a campfire; the pot is a tool for the job, never consumed.
     */
    class BirchRules {
    /** Strips a birch of this age factor can give at once. */
        static maxStrips(ageFactor) {
            const age = Number(ageFactor), bark = FORESTRY.bark;
            if (!isFinite(age)) {
                return bark.strips[0][1];
            }
            const step = bark.strips.find(function (s) {
                return age < s[0];
            });
            return step ? step[1] : bark.most;
        }

        /** Hours until a cut strip has grown back. */
        static get REGROW_HOURS() {
            return FORESTRY.bark.backHours;
        }

        /** Cut times that are still stripped at `now` (game hours). */
        static activeStrips(cuts, now) {
            if (!Array.isArray(cuts)) {
                return [];
            }
            return cuts.filter(function (at) {
                return isFinite(at) && now - at < BirchRules.REGROW_HOURS;
            });
        }

        /** Strips that can be cut from this tree right now. */
        static stripsLeft(ageFactor, cuts, now) {
            return Math.max(0, BirchRules.maxStrips(ageFactor) -
        BirchRules.activeStrips(cuts, now).length);
        }

        /**
         * Cut one strip. `state` is { birch, felled, ageFactor, cuts }
         * with cuts the stored cut times; ctx is { knife, stamina, now }.
         * On success the cut time is appended to state.cuts (the caller
         * persists it) and one bark is yielded.
         */
        static cutBark(state, ctx) {
            if (!state || !state.birch || state.felled) {
                return { ok: false, reason: "tree" };
            }
            if (!ctx || !ctx.knife) {
                return { ok: false, reason: "knife" };
            }
            if ((ctx.stamina || 0) < FORESTRY.bark.stamina) {
                return { ok: false, reason: "stamina" };
            }
            const now = ctx.now || 0;
            /* Prune in place: the caller's stored array stays the same. */
            const active = BirchRules.activeStrips(state.cuts, now);
            if (!Array.isArray(state.cuts)) {
                state.cuts = [];
            }
            state.cuts.length = 0;
            active.forEach(function (at) {
                state.cuts.push(at);
            });
            if (BirchRules.stripsLeft(state.ageFactor, state.cuts, now) < 1) {
                return { ok: false, reason: "stripped" };
            }
            state.cuts.push(now);
            return { ok: true, bark: 1, stamina: FORESTRY.bark.stamina,
                left: BirchRules.stripsLeft(state.ageFactor, state.cuts, now) };
        }

        /** Bark a felled birch still carries: never more than was left. */
        static fellingBark(ageFactor, cuts, now) {
            const left = BirchRules.stripsLeft(ageFactor, cuts, now);
            return Math.min(left, Number(ageFactor) >= 1 ? FORESTRY.bark.felled.grown : FORESTRY.bark.felled.young);
        }

        /**
         * Chance that digging here turns up clay. site: { moisture,
         * height, slope, freshDistance, shoreDistance, deepening }.
         * Moist low ground near a river or lake is rich; dry, high, steep
         * or salty beach ground rarely gives any.
         */
        static clayChance(site) {
            site = site || {};
            const clay = DIGGING.clay;
            const moist = eased(clay.moist, site.moisture || 0);
            const fresh = eased(clay.fresh, site.freshDistance == null ? 9999 : site.freshDistance);
            const low = eased(clay.low, site.height || 0);
            const flat = eased(clay.flat, site.slope || 0);
            const inland = eased(clay.inland, site.shoreDistance == null ? 9999 : site.shoreDistance);
            let chance = clay.always + clay.wet * moist * MathUtils.lerp(clay.away, 1, fresh) +
        clay.nearLow * fresh * low + clay.lowland * low;
            chance *= MathUtils.lerp(clay.steep, 1, flat) * MathUtils.lerp(clay.beach, 1, inland);
            if (site.deepening) {
                chance *= clay.deeper;
            }
            return MathUtils.clamp(chance, clay.chance[0], clay.chance[1]);
        }

        /** Clay found for two rolls 0..1: usually one lump, sometimes two. */
        static clayYield(site, roll, roll2) {
            const chance = BirchRules.clayChance(site);
            if ((roll == null ? Math.random() : roll) >= chance) {
                return 0;
            }
            return (roll2 == null ? Math.random() : roll2) < chance - DIGGING.clay.second ? 2 : 1;
        }

        /** The first place a recipe needs ("fire", "kiln", "sea", ...) that is not near, or null. */
        static missingPlace(recipe, ctx) {
            return (recipe.at || []).find(function (/** @type {string} */ place) {
                return !ctx["near" + place.charAt(0).toUpperCase() + place.slice(1)];
            }) || null;
        }

        /**
         * May this recipe be queued? ctx: { inv, nearFire }. Returns the
         * first blocking reason so the UI can say what is missing.
         */
        static recipeOption(type, ctx) {
            const recipe = Catalogs.recipes[type];
            if (!recipe) {
                return { enabled: false, reason: "recipe" };
            }
            ctx = ctx || {};
            const inv = ctx.inv || {};
            const missing = BirchRules.missingPlace(recipe, ctx);
            if (missing) {
                return { enabled: false, reason: missing, recipe: recipe };
            }
            if (recipe.using && (inv[recipe.using] || 0) < 1) {
                return { enabled: false, reason: recipe.using, recipe: recipe };
            }
            /* Some things can be made of either of two materials. */
            const chosen = [recipe.cost, recipe.altCost].filter(function (cost) {
                return cost && Object.keys(cost).every(function (item) {
                    return (inv[item] || 0) >= cost[item];
                });
            })[0];
            if (!chosen) {
                return { enabled: false, reason: "material", recipe: recipe };
            }
            /* Fuel recipes take one piece of the first fuel carried. */
            const cost = Object.assign({}, chosen);
            let fuel = null;
            if (recipe.fuel) {
                fuel = FurnaceRules.fuelFor(recipe, inv);
                if (!fuel) {
                    return { enabled: false, reason: "fuel", recipe: recipe };
                }
                cost[fuel] = (cost[fuel] || 0) + 1;
            }
            return { enabled: true, reason: null, recipe: recipe, cost: cost, fuel: fuel };
        }

        /** Pieces one batch gives; some fuels burn hotter and give more. */
        static yieldOf(recipe, fuel) {
            return (recipe.yield || 1) + (recipe.bonus && recipe.bonus[fuel] || 0);
        }

        /** Does a queued job still have what it needs to progress? */
        static jobCanProgress(type, ctx) {
            const recipe = Catalogs.recipes[type];
            if (!recipe) {
                return true;
            }
            ctx = ctx || {};
            if (BirchRules.missingPlace(recipe, ctx)) {
                return false;
            }
            if (recipe.using && ((ctx.inv || {})[recipe.using] || 0) < 1) {
                return false;
            }
            return true;
        }
    }

    /** Fuel: a recipe takes one piece of the first that is carried, wood before rare coal. */
    class FurnaceRules {
    /** First fuel of the recipe the inventory carries, or null. */
        static fuelFor(recipe, inv) {
            const fuels = (recipe && recipe.fuel) || [];
            for (let i = 0; i < fuels.length; i++) {
                if (((inv || {})[fuels[i]] || 0) >= 1) {
                    return fuels[i];
                }
            }
            return null;
        }
    }

    /** { product: raw piece } of all recipes the test picks. */
    function rawOf(picks) {
        const raw = {};
        Object.keys(Catalogs.recipes).forEach(function (type) {
            if (picks(Catalogs.recipes[type])) {
                raw[type] = Object.keys(Catalogs.recipes[type].cost)[0];
            }
        });
        return Object.freeze(raw);
    }

    /** Hunger one piece stills. @param {string} type */
    function filling(type) {
        return Items.trait(type, Traits.Food).settings.hunger;
    }

    /**
     * Smokehouse rules: raw fish, meat and crab hang over wood or
     * charcoal smoke and come out much more filling than raw. There
     * is no spoilage on the island, so smoking pays through satiety
     * and a storable reserve in the cabinet.
     */
    class SmokeRules {
        static isSmoked(type) {
            return Object.prototype.hasOwnProperty.call(SmokeRules.RAW, type);
        }
        /** Hunger restored by eating one piece, raw or smoked. */
        static hunger(type) {
            return SmokeRules.isSmoked(type) || Object.values(SmokeRules.RAW).indexOf(type) >= 0 ? filling(type) : 0;
        }
    }
    /* What comes out of the smokehouse, and the raw piece it is made from. */
    SmokeRules.RAW = rawOf(function (recipe) {
        return (recipe.at || []).indexOf("smokehouse") >= 0;
    });

    /**
     * Cooking at the campfire: fish, meat, crab and frogs are grilled on a
     * stick, or fried in the pan, which gets more out of the same piece.
     */
    class CookRules {
        static isCooked(type) {
            return Object.prototype.hasOwnProperty.call(Catalogs.recipes, type) && Catalogs.recipes[type].fireside === "dish";
        }
        static hunger(type) {
            return CookRules.isCooked(type) ? filling(type) : 0;
        }
        static needsPan(type) {
            return CookRules.isCooked(type) && !!Catalogs.recipes[type].using;
        }
        /** What the campfire offers besides the dishes. @param {"always" | "book"} how see Recipe.fireside @returns {string[]} */
        static besides(how) {
            return Object.keys(Catalogs.recipes).filter(function (type) {
                return Catalogs.recipes[type].fireside === how;
            });
        }
        /** Raw pieces that go into a dish. */
        static ingredients(type) {
            return Object.keys(Catalogs.recipes[type].cost);
        }
        /** Dishes for which everything raw is at hand, with or without a pan. */
        static possible(inv) {
            return CookRules.TYPES.filter(function (type) {
                const cost = Catalogs.recipes[type].cost;
                return Object.keys(cost).every(function (item) {
                    return ((inv || {})[item] || 0) >= cost[item];
                });
            });
        }
    }
    CookRules.TYPES = Object.freeze(Object.keys(Catalogs.recipes).filter(CookRules.isCooked));

    /**
     * Salt rules: seawater boiled down in the salt pan leaves salt,
     * and salted fish and meat keep as a cabinet reserve and fill
     * far better than the raw piece (a little less than smoked),
     * at the price of thirst.
     */
    class SaltRules {
        static isSalted(type) {
            return Object.prototype.hasOwnProperty.call(SaltRules.RAW, type);
        }
        /** Hunger restored by eating one salted piece. */
        static hunger(type) {
            return SaltRules.isSalted(type) ? filling(type) : 0;
        }
    }
    SaltRules.RAW = rawOf(function (recipe) {
        return recipe.cost.salt;
    });

    /**
     * Fish trap ("Fischreuse") rules. A woven trap laid in shallow
     * water fishes passively: the catch grows with game time at a
     * rate set by the habitat (sea richer than fresh water) and by
     * the fish actually seen where it was laid, up to a small cap.
     * In the sea some of the catch is crab. Every emptying and
     * every day soaking wears the weave; at zero durability the
     * trap catches nothing until repaired with reed and a branch.
     * State is plain and serializable; time is absolute game hours,
     * so sleeping fills the trap exactly like waiting does.
     */
    class FishTrapRules {
        static get MAX_CATCH() {
            return FISHING.trap.most;
        }
        static get MAX_DURABILITY() {
            return FISHING.trap.lasts;
        }
        static get REPAIR_COST() {
            return FISHING.trap.repair;
        }
        /** Shallow enough to wade to, deep enough to fish in. */
        static canPlace(depth) {
            return isFinite(depth) && depth >= FISHING.trap.depth[0] && depth <= FISHING.trap.depth[1];
        }
        /**
         * Catch per game hour. visibleScore weights the fish seen at
         * the spot when laying (a school scores roughly 3-6); empty
         * water still fishes, just slower.
         */
        static ratePerHour(habitat, visibleScore) {
            const base = habitat === "sea" ? FISHING.trap.perHour.sea : FISHING.trap.perHour.fresh;
            const seen = Math.max(0, Number(visibleScore) || 0);
            return base * byFishSeen(FISHING.trap.seen, seen);
        }
        static totalCatch(trap) {
            return (trap.fish || 0) + (trap.crab || 0);
        }
        static isBroken(trap) {
            return (trap.durability || 0) <= 0;
        }
        /**
         * Let time pass over a trap (mutated). roll() decides crab
         * versus fish in the sea; fresh water only ever gives fish.
         * Returns how many pieces were caught in this stretch.
         */
        static advance(trap, nowHours, roll) {
            const now = Number(nowHours) || 0;
            const dt = Math.max(0, now - (trap.lastHour || 0));
            trap.lastHour = now;
            if (dt <= 0) {
                return 0;
            }
            /* Soaking wears the weave: one point per day in the water. */
            trap.soak = (trap.soak || 0) + dt;
            while (trap.soak >= 24 && trap.durability > 0) {
                trap.soak -= 24;
                trap.durability -= 1;
            }
            if (FishTrapRules.isBroken(trap)) {
                trap.progress = 0; return 0;
            }
            trap.progress = (trap.progress || 0) +
        FishTrapRules.ratePerHour(trap.habitat, trap.quality) * dt;
            let caught = 0;
            while (trap.progress >= 1 &&
          FishTrapRules.totalCatch(trap) < FishTrapRules.MAX_CATCH) {
                trap.progress -= 1;
                caught += 1;
                const r = roll ? roll() : Math.random();
                if (trap.habitat === "sea" && r < FISHING.trap.crab) {
                    trap.crab = (trap.crab || 0) + 1;
                } else {
                    trap.fish = (trap.fish || 0) + 1;
                }
            }
            if (FishTrapRules.totalCatch(trap) >= FishTrapRules.MAX_CATCH) {
                trap.progress = Math.min(trap.progress, 0.99);
            }
            return caught;
        }
        /**
         * Empty the trap (mutated): returns the catch, resets the
         * trap to fishing again and wears the weave by one emptying.
         * An empty or broken trap yields nothing and wears nothing.
         */
        static collect(trap, nowHours, roll) {
            FishTrapRules.advance(trap, nowHours, roll);
            const out = { fish: trap.fish || 0, crab: trap.crab || 0 };
            if (out.fish + out.crab <= 0) {
                return out;
            }
            trap.fish = 0;
            trap.crab = 0;
            trap.progress = 0;
            trap.durability = Math.max(0, (trap.durability || 0) - 1);
            return out;
        }
        /** Repair the weave back to full durability (mutated). */
        static repair(trap) {
            trap.durability = FishTrapRules.MAX_DURABILITY;
            trap.soak = 0;
            return trap;
        }
        /** The state of one freshly laid at a measured spot. */
        static lay(spot, nowHours) {
            return {
                habitat: spot.habitat === "sea" ? "sea" : "fresh",
                quality: Math.max(0, Number(spot.quality) || 0),
                fish: 0, crab: 0, progress: 0, soak: 0,
                durability: FishTrapRules.MAX_DURABILITY,
                lastHour: Number(nowHours) || 0
            };
        }
        /** Save form: [habitat, quality, fish, crab, durability, lastHour, progress, soak]. */
        static serialize(trap) {
            return [trap.habitat === "sea" ? 1 : 0,
                Math.round((trap.quality || 0) * 100) / 100,
                trap.fish || 0, trap.crab || 0, trap.durability || 0,
                Math.round((trap.lastHour || 0) * 10) / 10,
                Math.round((trap.progress || 0) * 100) / 100,
                Math.round((trap.soak || 0) * 10) / 10];
        }
        /** The state from its save form, which may be damaged: finite, bounded, capped catch. */
        static normalize(saved) {
            const e = Array.isArray(saved) ? saved : [];
            const fish = MathUtils.clamp(Math.floor(Number(e[2])) || 0, 0, FishTrapRules.MAX_CATCH);
            return {
                habitat: e[0] === 1 ? "sea" : "fresh",
                quality: MathUtils.clamp(Number(e[1]) || 0, 0, 20),
                fish: fish,
                crab: MathUtils.clamp(Math.floor(Number(e[3])) || 0, 0, FishTrapRules.MAX_CATCH - fish),
                durability: MathUtils.clamp(Math.floor(Number(e[4])) || 0, 0, FishTrapRules.MAX_DURABILITY),
                lastHour: Math.max(0, Number(e[5]) || 0),
                progress: MathUtils.clamp(Number(e[6]) || 0, 0, 0.99),
                soak: MathUtils.clamp(Number(e[7]) || 0, 0, 24)
            };
        }
    }

    /**
     * Logbook rules: the notebook that replaced the side task list.
     * Discoveries (places, finds, recipes, milestones) are recorded
     * once, with the game day they happened on; entries backfilled
     * from an older save carry no day. Notes are the player's own
     * text, kept verbatim up to a generous cap.
     */
    class LogbookRules {
        static get NOTE_LIMIT() {
            return 4000;
        }
        static get KINDS() {
            return ["place", "find", "recipe", "milestone"];
        }

        static sanitizeNotes(text) {
            return String(text == null ? "" : text).slice(0, LogbookRules.NOTE_LIMIT);
        }

        /** One clean entry, or null for anything unusable. */
        static normalizeEntry(entry) {
            if (!entry || typeof entry !== "object") {
                return null;
            }
            const kind = LogbookRules.KINDS.indexOf(entry.kind) >= 0 ? entry.kind : "milestone";
            const key = String(entry.key == null ? "" : entry.key).slice(0, 80);
            const title = String(entry.title == null ? "" : entry.title).slice(0, 120);
            if (!key || !title) {
                return null;
            }
            const day = Math.floor(Number(entry.day));
            return { kind: kind, key: key, title: title,
                day: isFinite(day) && day >= 1 ? Math.min(day, 9999) : null };
        }

        /** Clean a loaded list: valid entries only, no duplicates. */
        static normalizeDiscoveries(list) {
            const out = [], seen = {};
            (Array.isArray(list) ? list : []).forEach(function (entry) {
                const clean = LogbookRules.normalizeEntry(entry);
                if (!clean) {
                    return;
                }
                const id = clean.kind + ":" + clean.key;
                if (seen[id]) {
                    return;
                }
                seen[id] = true;
                out.push(clean);
            });
            return out.slice(0, 300);
        }

        /**
         * Record a discovery in `list` (mutated). True when it is new;
         * an already known entry keeps its original day.
         */
        static addDiscovery(list, entry) {
            const /** @type {any} */ clean = LogbookRules.normalizeEntry(entry);
            if (!clean || !Array.isArray(list)) {
                return false;
            }
            const known = list.some(function (e) {
                return e.kind === clean.kind && e.key === clean.key;
            });
            if (known) {
                return false;
            }
            list.push(clean);
            return true;
        }

        /** "Tag 17 · Sommer", or "" for backfilled entries without a day. */
        static dayLabel(entry) {
            if (!entry || !entry.day) {
                return "";
            }
            return phrase("core.dayDaySeason", { day: entry.day, season: TimeSystem.seasonForDay(entry.day) });
        }
    }

    /**
     * Island-map rules: which waypoints are allowed, and the
     * bearing/distance the HUD arrow shows (the drawing: paper-map.js). North is -z and
     * east is +x, matching how the map is drawn; a bearing runs
     * clockwise from north, like a compass.
     */
    class MapRules {
    /** Clean a loaded/clicked waypoint, or null. Clamped to the map. */
        static normalizeWaypoint(wp, range) {
            if (!wp || typeof wp !== "object") {
                return null;
            }
            const x = Number(wp.x), z = Number(wp.z);
            if (!isFinite(x) || !isFinite(z)) {
                return null;
            }
            const lim = Math.abs(range) || 2320;
            return { x: MathUtils.clamp(x, -lim, lim),
                z: MathUtils.clamp(z, -lim, lim) };
        }
        /** The place in a text like "979 / -183", as the performance plate writes it, or null. */
        static parsePlace(text) {
            const found = String(text || "").replace(/[\u2212\u2013]/g, "-").match(/-?\d+(?:\.\d+)?/g);
            return found && found.length > 1 ? { x: Number(found[0]), z: Number(found[1]) } : null;
        }
        static placeText(place) {
            return (Math.round(place.x) + " / " + Math.round(place.z)).replace(/-/g, "\u2212");
        }
        static distance(from, to) {
            return Math.hypot(to.x - from.x, to.z - from.z);
        }
        /** Compass bearing from -> to, radians clockwise from north. */
        static bearing(from, to) {
            return Math.atan2(to.x - from.x, -(to.z - from.z));
        }
        /**
         * Bearing relative to the camera: 0 straight ahead, positive to
         * the right (clockwise on screen). The camera sits at
         * player + (sin yaw, cos yaw) and looks back at the player, so
         * its compass heading is -yaw.
         */
        static relativeBearing(bearing, cameraYaw) {
            let rel = bearing + cameraYaw;
            while (rel > Math.PI) {
                rel -= Math.PI * 2;
            }
            while (rel <= -Math.PI) {
                rel += Math.PI * 2;
            }
            return rel;
        }
        /** Within this many metres the waypoint counts as reached. */
        static get ARRIVED_METRES() {
            return 8;
        }
        /**
         * Where the F12 test teleport puts the feet at the waypoint: on the
         * ground there, or swimming at the surface when the water over that
         * ground is chest-deep. A floor above the water (a hut floor, say)
         * stays dry, because the depth counts from the ground given, not
         * from the bed under the water.
         */
        static teleportLanding(ground, waterLevel, waterDepth, swimDepth) {
            const depth = Math.min(Number(waterDepth) || 0, waterLevel - ground);
            if (depth > swimDepth) {
                return { y: waterLevel - 0.95, depth: depth, swimming: true };
            }
            return { y: ground, depth: Math.max(0, depth), swimming: false };
        }
    }

    /**
     * Lying trunks (felled, storm-fallen and old deadwood, palm trunks
     * included) are worked segment by segment: every cut removes one
     * visible segment and yields wood, until nothing is left. Trees and
     * palms yield three times the wood they used to, on every path that
     * cuts a trunk up; what a better tool gives more counts threefold too.
     */
    class LogRules {
    /** Every tree and palm gives three times its wood. */
        static get YIELD_FACTOR() {
            return FORESTRY.logs.times;
        }
        /** Segments a trunk of this wood yield / height is cut into. */
        static segmentsFor(wood, height) {
            const byWood = Math.round((Number(wood) || 0) / FORESTRY.logs.perWood);
            const byHeight = Math.round((Number(height) || 0) / FORESTRY.logs.perMetres);
            return MathUtils.clamp(Math.max(byWood, byHeight), FORESTRY.logs.pieces[0], FORESTRY.logs.pieces[1]);
        }
        /** Wood one cut gives: the trunk's total spread over its
            segments (never zero), plus what the tool gets more out of it. leftBefore
            is the segment count before this cut. */
        static yieldFor(totalWood, totalSegments, leftBefore, /** @type {number} */ more) {
            const segs = Math.max(1, Math.floor(totalSegments) || 1);
            const total = Math.max(segs, Math.floor(totalWood) || 0);
            const base = Math.floor(total / segs);
            const index = segs - Math.max(1, Math.floor(leftBefore) || 1);
            const gained = base + (index < total % segs ? 1 : 0);
            return LogRules.YIELD_FACTOR * (gained + more);
        }
        /** Clean a stored segment count; null when absent (old save). */
        static normalizeLeft(value, total) {
            if (value == null || !isFinite(Number(value))) {
                return null;
            }
            return MathUtils.clamp(Math.floor(Number(value)), 0,
                Math.max(0, Math.floor(total) || 0));
        }
    }

    /**
     * Inventory catalog: Factorio-style categories and discovery
     * visibility. Basic items are known from the start; rare bonus
     * materials and hunted meat stay completely hidden (no slot, no
     * name, no count) until first obtained, then stay discovered
     * forever, even at zero count. Known items persist in the save;
     * older saves migrate from positive inventory/cabinet counts.
     */
    class ItemCatalog {
        static get CATEGORIES() {
            return [
                { id: "all", label: phrase("core.all") },
                { id: "food", label: phrase("core.food") },
                { id: "materials", label: phrase("core.materials") },
                { id: "tools", label: phrase("core.tools") },
                { id: "building", label: phrase("core.buildingMaterials") },
                { id: "other", label: phrase("core.other") }
            ];
        }
        static categoryOf(type) {
            return Catalogs.items[type] ? Catalogs.items[type].category : Catalogs.tools[type] || type === "vessel" ? "tools" : "other";
        }
        /** Every inventory entry (stackables, tools, vessel) in order. */
        static allEntries() {
            return CabinetStorage.ITEMS.concat(Catalogs.toolOrder, ["vessel"]);
        }
        static knownInitially() {
            return ItemCatalog.allEntries().filter(function (type) {
                return ItemCatalog.HIDDEN_UNTIL_FOUND.indexOf(type) < 0;
            });
        }
        static isKnown(known, type) {
            return ItemCatalog.HIDDEN_UNTIL_FOUND.indexOf(type) < 0 ||
        (Array.isArray(known) && known.indexOf(type) >= 0);
        }
        /** Visible entries for a tab; unknown items never appear. */
        static visible(known, category) {
            return ItemCatalog.allEntries().filter(function (type) {
                return ItemCatalog.isKnown(known, type) &&
          (!category || category === "all" ||
            ItemCatalog.categoryOf(type) === category);
            });
        }
        /** Record a first find in `known` (mutated). True when new. */
        static discover(known, type) {
            if (!Array.isArray(known) || !Catalogs.items[type]) {
                return false;
            }
            if (known.indexOf(type) >= 0) {
                return false;
            }
            known.push(type);
            return true;
        }
        /**
         * Clean a loaded known list and migrate: basics are always
         * known, and anything already carried or stored in a cabinet
         * counts as discovered.
         */
        static normalizeKnown(list, inv, cabinetContents) {
            const known = ItemCatalog.knownInitially();
            (Array.isArray(list) ? list : []).forEach(function (type) {
                if (Catalogs.items[type] && known.indexOf(type) < 0) {
                    known.push(type);
                }
            });
            CabinetStorage.ITEMS.forEach(function (type) {
                const carried = inv && Number(inv[type]) > 0;
                const stored = (Array.isArray(cabinetContents) ? cabinetContents : [])
                    .some(function (c) {
                        return c && Number(c[type]) > 0;
                    });
                if ((carried || stored) && known.indexOf(type) < 0) {
                    known.push(type);
                }
            });
            return known;
        }
    }

    ItemCatalog.RARE = Object.freeze(CabinetStorage.ITEMS.filter(function (type) {
        return !!Items.trait(type, Traits.Rare);
    }));
    ItemCatalog.HIDDEN_UNTIL_FOUND = Object.freeze(CabinetStorage.ITEMS.filter(function (type) {
        return !!(Items.trait(type, Traits.Rare) || Items.trait(type, Traits.Secret));
    }));

    /**
     * Rare bonus materials from smashing boulders and mining rock
     * faces: about 8% total chance per successful hammer hit for one
     * extra piece, weighted from common coal to a very rare gold
     * nugget. The normal 1-3 stones are always yielded on top.
     */
    class RareDropRules {
    /** Bonus type for a roll 0..1, or null. factor scales the chance. */
        static roll(randomValue, factor) {
            const r = (randomValue == null ? Math.random() : randomValue) /
        Math.max(0.0001, factor == null ? 1 : factor);
            let acc = 0;
            for (let i = 0; i < RareDropRules.TABLE.length; i++) {
                acc += RareDropRules.TABLE[i][1];
                if (r < acc) {
                    return RareDropRules.TABLE[i][0];
                }
            }
            return null;
        }
    }

    RareDropRules.TABLE = Object.freeze(ItemCatalog.RARE.map(function (type) {
        return [type, Items.trait(type, Traits.Rare).settings.chance];
    }));

    /**
     * Mining exposed rock faces with the hammer. The terrain never
     * deforms; instead each worked spot keeps crack marks that deepen
     * with repeated hits. A spot worked several times is exhausted
     * (much less stone, rare finds unlikely) and regenerates over
     * game days, so moving to another face pays. Spots merge when
     * close, the list is bounded, and everything persists.
     */
    class MiningRules {
        static get MAX_SPOTS() {
            return DIGGING.mining.most;
        }
        static get MERGE_METRES() {
            return DIGGING.mining.near;
        }
        static get EXHAUST_HITS() {
            return DIGGING.mining.blows;
        }
        static get REGEN_HOURS_PER_HIT() {
            return DIGGING.mining.backHours;
        }
        /**
         * Is this an exposed, steep rock face the hammer can work?
         * sample: { slopeAhead (rise per metre over the next metres),
         * rise (height gained), facing (dot of look and uphill),
         * blocked (building/cave/ruin/wreck in the way), swimming,
         * climbing, hammer }. Gentle or grassy slopes are rejected.
         */
        static isRockFace(sample) {
            if (!sample || sample.blocked || sample.swimming || sample.climbing) {
                return false;
            }
            if (!sample.hammer) {
                return false;
            }
            const face = DIGGING.rockFace;
            return sample.slopeAhead >= face.slope && sample.rise >= face.rise && sample.facing >= face.facing;
        }
        /** Hits still counting against a spot after regeneration. */
        static effectiveHits(spot, now) {
            if (!spot) {
                return 0;
            }
            const regrown = Math.floor(Math.max(0, (now || 0) - (spot.lastHour || 0)) /
        MiningRules.REGEN_HOURS_PER_HIT);
            return Math.max(0, (spot.hits || 0) - regrown);
        }
        static exhausted(spot, now) {
            return MiningRules.effectiveHits(spot, now) >= MiningRules.EXHAUST_HITS;
        }
        /**
         * Yield of one hit: normal stone plus the rare bonus roll.
         * An exhausted spot usually gives a single stone and only a
         * quarter of the rare chance.
         */
        static yieldFor(spot, now, stoneRoll, rareRoll) {
            const tired = MiningRules.exhausted(spot, now);
            let stone = MathUtils.evenly(DIGGING.mining.stones, stoneRoll == null ? Math.random() : stoneRoll);
            if (tired) {
                stone = (stoneRoll == null ? Math.random() : stoneRoll) < DIGGING.mining.worn.stone ? 1 : 0;
            }
            return {
                stone: stone,
                rare: RareDropRules.roll(rareRoll, tired ? DIGGING.mining.worn.rare : 1),
                exhausted: tired
            };
        }
        /** Find the stored spot near a point, or null. */
        static spotNear(spots, x, y, z) {
            let best = null, bestD = MiningRules.MERGE_METRES;
            (Array.isArray(spots) ? spots : []).forEach(function (spot) {
                const d = Math.hypot(spot.x - x, (spot.y - y) * 0.7, spot.z - z);
                if (d < bestD) {
                    bestD = d; best = spot;
                }
            });
            return best;
        }
        /**
         * Record a hit at a point in `spots` (mutated, bounded):
         * nearby hits deepen the same crack spot instead of adding
         * new ones. Returns the spot.
         */
        static recordHit(spots, point, now) {
            let /** @type {any} */ spot = MiningRules.spotNear(spots, point.x, point.y, point.z);
            if (!spot) {
                spot = { x: point.x, y: point.y, z: point.z,
                    nx: point.nx || 0, nz: point.nz || 1,
                    hits: 0, lastHour: now || 0,
                    seed: Math.abs(Math.sin(point.x * 12.9898 + point.z * 78.233)) };
                spots.push(spot);
                while (spots.length > MiningRules.MAX_SPOTS) {
                    spots.shift();
                }
            }
            /* Regenerated hits are forgiven before counting the new one. */
            spot.hits = MiningRules.effectiveHits(spot, now) + 1;
            spot.lastHour = now || 0;
            return spot;
        }
        /** Clean a loaded spot list: finite, bounded, merged. */
        static normalizeSpots(list) {
            const out = [];
            (Array.isArray(list) ? list : []).forEach(function (e) {
                if (!e || !isFinite(e.x) || !isFinite(e.y) || !isFinite(e.z)) {
                    return;
                }
                const /** @type {any} */ spot = MiningRules.spotNear(out, e.x, e.y, e.z);
                if (spot) {
                    spot.hits = Math.max(spot.hits, Math.floor(Number(e.hits)) || 0);
                    spot.lastHour = Math.max(spot.lastHour, Number(e.lastHour) || 0);
                    return;
                }
                out.push({
                    x: e.x, y: e.y, z: e.z,
                    nx: isFinite(e.nx) ? e.nx : 0, nz: isFinite(e.nz) ? e.nz : 1,
                    hits: Math.max(0, Math.min(40, Math.floor(Number(e.hits)) || 0)),
                    lastHour: Math.max(0, Number(e.lastHour) || 0),
                    seed: isFinite(e.seed) ? e.seed : 0.5
                });
            });
            return out.slice(-MiningRules.MAX_SPOTS);
        }
    }

    /**
     * Pruning: branches can be cut from a living tree a few times without
     * felling it; they regrow over days. Saved. (Tall grass: tall-grass.js.)
     */
    class GrowthRules {
        static get PRUNE_REGROW_HOURS() {
            return FORESTRY.prune.backHours;
        }
        static get PRUNE_MAX() {
            return FORESTRY.prune.times;
        }
        /** Branches one pruning gives: three times the old two. */
        static get PRUNE_BRANCHES() {
            return FORESTRY.prune.branches;
        }
        /** Cut times still in effect at `now` (game hours). */
        static activeCuts(cuts, now, regrowHours) {
            return (Array.isArray(cuts) ? cuts : []).filter(function (at) {
                return isFinite(at) && now - at < regrowHours;
            });
        }
        static pruneLeft(cuts, now) {
            return Math.max(0, GrowthRules.PRUNE_MAX -
        GrowthRules.activeCuts(cuts, now, GrowthRules.PRUNE_REGROW_HOURS).length);
        }
        /** Clean a loaded { key: [hours] } map, bounded. */
        static normalizeCutMap(map, now, regrowHours) {
            const out = {};
            if (!map || typeof map !== "object") {
                return out;
            }
            Object.keys(map).slice(0, 2000).forEach(function (key) {
                const cuts = GrowthRules.activeCuts(map[key], now, regrowHours).slice(0, 8);
                if (cuts.length) {
                    out[key] = cuts;
                }
            });
            return out;
        }
    }

    /**
     * Test starting kit: every tool on the belt, the drinking vessel,
     * and five of every stackable item. New games start with it;
     * existing saves are topped up exactly once (the save carries a
     * starterKit flag afterwards), never reducing larger counts and
     * never duplicating the unique tools.
     */
    class StarterKit {
    /* Rare bonus materials and hunted meat stay undiscovered: the
       test kit never grants them, so they only appear once found. */
        static items() {
            return CabinetStorage.ITEMS.filter(function (type) {
                return !Items.trait(type, Traits.Lasting) && ItemCatalog.HIDDEN_UNTIL_FOUND.indexOf(type) < 0;
            });
        }
        static tools() {
            return Catalogs.toolOrder.filter(function (type) {
                return Catalogs.foundTools.indexOf(type) < 0;
            });
        }
        static apply(state) {
            StarterKit.tools().forEach(function (type) {
                state.tools[type] = true;
            });
            state.vessel.owned = true;
            if (!(state.vessel.water > 0)) {
                state.vessel.water = 3;
            }
            StarterKit.items().forEach(function (type) {
                state.inv[type] = Math.max(StarterKit.AMOUNT,
                    Math.floor(state.inv[type]) || 0);
            });
            return state;
        }
        /** One-time migration for an existing save; returns true when
            the kit was applied (the caller then stores the flag). */
        static migrate(state, alreadyApplied) {
            if (alreadyApplied) {
                return false;
            }
            StarterKit.apply(state);
            return true;
        }
        /**
         * One-time expansion for saves that already had the old kit:
         * the five new tools join the belt and branches, grass tufts
         * and arrows are topped up to five. Rare materials and meat
         * are never granted. Returns true when applied.
         */
        static migrateExpansion(state, alreadyApplied) {
            if (alreadyApplied) {
                return false;
            }
            StarterKit.tools().forEach(function (type) {
                state.tools[type] = true;
            });
            ["branch", "grassTuft", "arrow"].forEach(function (type) {
                state.inv[type] = Math.max(StarterKit.AMOUNT,
                    Math.floor(state.inv[type]) || 0);
            });
            return true;
        }
        /** One-time grant of a single later tool (the bandsaw). */
        static migrateTool(state, type, alreadyApplied) {
            if (alreadyApplied) {
                return false;
            }
            state.tools[type] = true;
            return true;
        }
        /** One-time pan for saves from before cooking. */
        static migratePan(state, alreadyApplied) {
            if (alreadyApplied) {
                return false;
            }
            state.inv.pan = Math.max(1, Math.floor(state.inv.pan) || 0);
            return true;
        }
        /**
         * One-time farming kit for saves from before the hoe and the
         * scythe: both tools join the belt and grain is topped up to
         * five, exactly like the earlier kits and never repeating.
         */
        static migrateFarming(state, alreadyApplied) {
            if (alreadyApplied) {
                return false;
            }
            state.tools.hoe = true;
            state.tools.scythe = true;
            state.inv.grain = Math.max(StarterKit.AMOUNT,
                Math.floor(state.inv.grain) || 0);
            return true;
        }
    }
    StarterKit.AMOUNT = 5;

    /**
     * Ancient giant trees (the ~55 m deciduous / ~65 m pine class and
     * the landmark giants) are far too thick for axe, saw or machete:
     * only a tool that says so fells them, slowly (Fells in tool.js).
     */
    class GiantTreeRules {
        static isGiant(tree) {
            if (!tree) {
                return false;
            }
            return !!tree.giant || tree.ageClass === "ancient" ||
        (tree.ageFactor || 0) > FORESTRY.giant.size || (tree.height || 0) >= FORESTRY.giant.height;
        }
    }

    class GameState {
        static create(spawn, groundY) {
            const inv = {}, tools = { equipped: "axe", stowed: null }, kit = StarterKit.items();
            CabinetStorage.ITEMS.forEach(function (type) {
                inv[type] = Items.trait(type, Traits.Lasting) ? 1 : kit.indexOf(type) >= 0 ? StarterKit.AMOUNT : 0;
            });
            StarterKit.tools().forEach(function (type) {
                tools[type] = true;
            });
            return {
                mode: "menu",
                px: spawn.x, pz: spawn.z, py: groundY, vy: 0, grounded: true,
                face: Math.PI, yaw: 0, pitch: 0.34,
                health: 100, hunger: 85, thirst: 85, stamina: 100,
                resting: false, restingOn: null, restY: 0,
                vessel: { owned: true, water: 3 },
                inv: inv,
                knownItems: ItemCatalog.knownInitially(),
                totals: { food: 0, wood: 0, stone: 0, eaten: 0, sea: 0, forage: 0 },
                hour: 7.5, day: 1, wasNight: false, cold: false, heat: 0, lavaTouch: false, swimming: false,
                diving: false, breath: 100,
                speedNow: 0, skid: null, playTime: 0, menuAngle: 0.6,
                // Test starting kit: every tool is on the belt from the
                // beginning (crafting replacements stays possible), and the
                // inventory above holds five of every stackable item.
                tools: tools,

                nearNode: null, nearHut: null, nearAction: null, nearTree: null,
                nearHole: null, nearSleep: null, nearCabinet: null, nearBoulder: null,
                buildOpen: false, sleeping: false,
                inventoryOpen: false, logbookOpen: false, notes: "", discoveries: [], waypoint: null,
                announced: {}
            };
        }
    }

    /* How far the camera stands behind the player (metres). */
    const CameraDistance = {
        START: 6.7, NEAREST: 4, FARTHEST: 20, STEP: 1.4,
        /** One notch of the wheel; direction: 1 away, -1 closer. */
        zoom: function (distance, direction) {
            return MathUtils.clamp(distance + direction * CameraDistance.STEP, CameraDistance.NEAREST, CameraDistance.FARTHEST);
        },
        /** Of a saved game. 10.1 was the start distance before: whoever never zoomed gets the new one. */
        restored: function (saved) {
            if (typeof saved !== "number" || !isFinite(saved) || saved === 10.1) {
                return CameraDistance.START;
            }
            return MathUtils.clamp(saved, CameraDistance.NEAREST, CameraDistance.FARTHEST);
        }
    };

    InselAdventure.MathUtils = MathUtils;
    InselAdventure.CameraDistance = CameraDistance;
    InselAdventure.SeededRandom = SeededRandom;
    InselAdventure.GameConfig = GameConfig;
    InselAdventure.Inventory = Inventory;
    InselAdventure.ToolBelt = ToolBelt;
    InselAdventure.CabinetStorage = CabinetStorage;
    InselAdventure.TreeAgeRules = TreeAgeRules;
    InselAdventure.TreeSpacingRules = TreeSpacingRules;
    InselAdventure.TimeSystem = TimeSystem;
    InselAdventure.SurvivalSystem = SurvivalSystem;
    InselAdventure.HeatRules = HeatRules;
    InselAdventure.SleepRules = SleepRules;
    InselAdventure.SeaLifeRules = SeaLifeRules;
    InselAdventure.WormRules = WormRules;
    InselAdventure.CookRules = CookRules;
    InselAdventure.PalmHabitatRules = PalmHabitatRules;
    InselAdventure.DrinkRules = DrinkRules;
    InselAdventure.PitRules = PitRules;
    InselAdventure.BirchRules = BirchRules;
    InselAdventure.FurnaceRules = FurnaceRules;
    InselAdventure.SmokeRules = SmokeRules;
    InselAdventure.SaltRules = SaltRules;
    InselAdventure.FishTrapRules = FishTrapRules;
    InselAdventure.LogbookRules = LogbookRules;
    InselAdventure.LogRules = LogRules;
    InselAdventure.StarterKit = StarterKit;
    InselAdventure.ItemCatalog = ItemCatalog;
    InselAdventure.RareDropRules = RareDropRules;
    InselAdventure.MiningRules = MiningRules;
    InselAdventure.GrowthRules = GrowthRules;
    InselAdventure.GiantTreeRules = GiantTreeRules;
    InselAdventure.MapRules = MapRules;
    InselAdventure.GameState = GameState;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure;
    }
})(typeof window !== "undefined" ? window : globalThis);
