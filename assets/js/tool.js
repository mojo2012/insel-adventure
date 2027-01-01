/**
 * Insel Adventure - the tools and what one can do with them.
 *
 * A tool is a thing like any other (entity.js), one class per kind in assets/js/tools/:
 *
 *   class Saw extends InselAdventure.Tool {
 *     static id = "saw";
 *     static model = "tools/saw";
 *     static reach = 2.6;          // metres in front of the player it works in
 *     static grip = [0.7, 2.3];    // how far it may lie turned in the fist, radians
 *     static abilities = [new Craft({ cost: { wood: 1, stone: 2 }, craftTime: 3 }), new CutsLogs({ more: 1, ... })];
 *   }
 *   InselAdventure.Tools.add(Saw);
 *
 * They are on the belt in the order they are added (keys 1 to 9, then Q). Its names and what it
 * says are under tools.<id> in lang/, its icon is in tool-icons.js, its place in the hand and on
 * the belt in the model of the figure.
 *
 * Whoever wants to fell a tree does not ask for the axe, but for what is in the hand:
 *
 *   var fells = Tools.held(S, Fells);        // the ability with its numbers and texts, or null
 *   if (fells && fells.can(tree)) ...
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Ability) {
        require("./entity.js");
    }
    const { Ability, Entity, About, fields: f } = InselAdventure;

    /**
     * @typedef {{ equipped: string } & Record<string, any>} OwnedTools S.tools: which one has, and which is in the hand
     * @typedef {{ tools: OwnedTools }} Owner S, the state of the game
     */

    /** Something for the hand. There is one of each kind, on the belt or in the hand, so it has no place of its own. */
    class Tool extends Entity {
        constructor() {
            super(null, { x: 0, z: 0 });
        }
    }
    /** Metres in front of the player it works in. */
    Tool.reach = 0;
    /** How far it may lie turned in the fist, in radians around the grip. */
    Tool.grip = [0, 0];
    /** Metres the fist may move along the handle. */
    Tool.slide = 0;

    /* ---------- What tools can do ---------- */
    /** Anything a tool can do. */
    class Skill extends Ability {
    /** Its texts for the player, under tools.<id>. */
        get words() {
            return InselAdventure.Catalogs.tools[this.entity.kind];
        }
        /** Name of the tool. @returns {string} */
        get tool() {
            return this.entity.kind;
        }
        /** What it works on, for the sector on the ground (aim-view.js says what is there). @returns {string[]} */
        get targets() {
            return [];
        }
        /** What G and X change about it: at: which kind of work is on now, of: how many there are, next: what they bring; null when there is nothing to change.
            @param {any} _game @returns {{ at: number, of: number, next: string } | null} */
        modes(_game) {
            return null;
        }
        /** What it does with nothing in front: a kind of action from player-actions.js, or null. @param {any} _game @returns {string | null} */
        use(_game) {
            return null;
        }
        /** Its key is pressed while it is in the hand already; true when that was all. @param {any} _game @returns {boolean} */
        again(_game) {
            return false;
        }
        /** The player took it in the hand. @param {any} _game */
        taken(_game) {}
    }

    /** Can be made: what it costs and seconds of work. */
    class Craft extends Skill {
        static fields = {
            cost: f.items(), craftTime: f.number(0.5, 60),
            found: f.optional(f.flag())   // not in the kit everybody starts with: to be found, or made later
        };
    }

    /* ----- Wood ----- */
    /** Fells trees. */
    class Fells extends Skill {
        static fields = {
            trees: f.oneOf(["common", "giant"]),   // which ones: ancient giants are too thick for an axe
            needs: f.number(0, 50), stamina: f.number(0, 50),   // to begin, and spent by one blow
            blows: f.whole(1, 20),                 // one of its blows counts as so many
            move: f.oneOf(["chop", "bandsaw"])     // of the figure, player-animation.js
        };
        /* take, fellTake: when it is still on the belt; fell: name of the work, fellPrompt with E, fellDesc in the menu. */
        static texts = ["take", "fellTake", "fell", "fellPrompt", "fellDesc"];
        /** @override */
        get targets() {
            return [this.settings.trees === "giant" ? "giantTree" : "tree"];
        }
        /** Is it the right one for this tree? @param {any} tree */
        can(tree) {
            return InselAdventure.GiantTreeRules.isGiant(tree) === (this.settings.trees === "giant");
        }
        /** Its blows until the tree falls. @param {{ hp: number }} tree */
        left(tree) {
            return Math.max(1, Math.ceil(tree.hp / this.settings.blows));
        }
    }

    /** Cuts lying trunks into pieces. */
    class CutsLogs extends Skill {
        static fields = {
            more: f.whole(0, 20),   // pieces of wood more from every cut
            stamina: f.number(0, 50), move: f.oneOf(["chop", "bandsaw"]),
            suggest: f.optional(f.flag())   // of all on the belt this is the one the prompt names
        };
        static texts = ["take", "cutTake", "cut", "cutPrompt"];
        /** @override */
        get targets() {
            return ["trunk"];
        }
    }

    /** Cuts branches off a living tree. */
    class Prunes extends Skill {
        static texts = ["prunePrompt", "pruneDesc"];
        /** @override */
        get targets() {
            return ["tree"];
        }
    }

    /** Peels bark off a living birch. */
    class TakesBark extends Skill {
    /** @override */
        get targets() {
            return ["birch"];
        }
    }

    /* ----- Stone ----- */
    /** Smashes boulders and piles of stones, and breaks stone out of rock faces. */
    class Breaks extends Skill {
        static fields = {
            blows: f.whole(1, 20),   // at a boulder: one of its blows counts as so many
            extra: f.whole(0, 20)    // stones more from a rock face
        };
        static texts = ["take", "breakTake", "breakPile", "breakRock", "breakFace"];
        /** @override */
        get targets() {
            return ["boulder", "rockFace", "stone"];
        }
    }

    /** Works veins of ore and clears fallen rock underground. */
    class Mines extends Skill {
        static texts = ["clearFall"];
        /** @override */
        get targets() {
            return ["rockFace"];
        }
    }

    /** Builds houses of pieces; its key opens the choice of them. */
    class Builds extends Skill {
        static texts = ["buildMore"];
        /** @override */
        get targets() {
            return ["building"];
        }
        /** @override */
        modes() {
            return { at: 0, of: 1, next: InselAdventure.phrase("fourButtons.parts") };
        }
        /** @param {any} game @override */
        again(game) {
            if (game.S.mode !== "playing") {
                return false;
            }
            game.buildMenu.openBuildTab("parts");
            return true;
        }
        /** @param {any} game @override */
        taken(game) {
            game.toast(this.says("buildMore"));
        }
    }

    /* ----- Ground ----- */
    /** Digs holes and trenches and fills them in; its key changes between them. */
    class Digs extends Skill {
        static fields = {
            hole: f.group({ needs: f.number(0, 50), stamina: f.number(0, 50) }),
            trench: f.group({ needs: f.number(0, 50), stamina: f.number(0, 50) }),
            water: f.number(0, 50)   // stamina for one more stage in search of water
        };
        static texts = ["nextMode"];
        /** @override */
        get targets() {
            return ["ground"];
        }
        /** @param {any} game @override */
        use(game) {
            return game.pits.shovelMode ? "trench" : "dig";
        }
        /** @param {any} game @override */
        modes(game) {
            const all = game.pits.SHOVEL_MODES, at = game.pits.shovelMode;
            return { at, of: all.length, next: all[(at + 1) % all.length].name };
        }
        /** @param {any} game @override */
        again(game) {
            game.pits.shovelMode = (game.pits.shovelMode + 1) % game.pits.SHOVEL_MODES.length;
            return false;
        }
        /** @param {any} game @override */
        taken(game) {
            const modes = game.pits.SHOVEL_MODES, mode = game.pits.shovelMode;
            game.toast(this.says("nextMode", { told: modes[mode].told, name: modes[(mode + 1) % modes.length].name }));
        }
    }

    /** Scratches the ground for clay and worms, without a hole. */
    class DigsLittle extends Skill {
        static fields = { needs: f.number(0, 50), stamina: f.number(0, 50) };
        static texts = ["digPrompt"];
        /** @override */
        get targets() {
            return ["ground"];
        }
        /** @override */
        use() {
            return "trowelDig";
        }
    }

    /** Turns a meadow into a field. */
    class Tills extends Skill {
        static fields = { stamina: f.number(0, 50) };
        /** @override */
        get targets() {
            return ["fieldGround", "sowField"];
        }
    }

    /* ----- Plants ----- */
    /** Harvests ripe grain. */
    class Reaps extends Skill {
        static fields = { radius: f.metres(0.3, 6), stamina: f.number(0, 50), suggest: f.optional(f.flag()) };
        static texts = ["take", "reapTake"];
        /** @override */
        get targets() {
            return ["grain"];
        }
    }

    /** Cuts tall grass. */
    class CutsGrass extends Skill {
        static fields = {
            radius: f.metres(0.3, 6), stamina: f.number(0, 50),
            tuft: f.number(0.2, 50),                         // square metres for one tuft
            branch: f.optional(f.number(0, 1), 0),           // chance of a branch among it
            move: f.oneOf(["cut", "swing", "mow"]),
            paths: f.optional(f.flag())                      // the menu offers it for clearing a way
        };
        static texts = ["grassPrompt"];
        /** @override */
        get targets() {
            return ["grass"];
        }
    }

    /** Cuts reeds and whatever else grows InClumps. */
    class CutsReed extends Skill {
        static fields = { stamina: f.number(0, 50), move: f.oneOf(["cut", "swing"]) };
        static texts = ["take", "reedTake", "reedPrompt", "reedDesc"];
        /** @override */
        get targets() {
            return ["reed"];
        }
        /** What one clump gives: so many of its item, and grass. @param {number} much */
        yields(much) {
            return { much: much, grassTuft: 0 };
        }
        /** What it says about that; "" for the usual words. @param {number} _much */
        praise(_much) {
            return "";
        }
    }

    /** Cuts reeds with something to spare. */
    class ReapsReed extends CutsReed {
    /** @override */
        static fields = Object.assign({}, CutsReed.fields, { more: f.whole(0, 20), tufts: f.whole(0, 20) });
        /** @override */
        static texts = CutsReed.texts.concat("reedMore");
        /** @param {number} much @override */
        yields(much) {
            return { much: much + this.settings.more, grassTuft: this.settings.tufts };
        }
        /** @param {number} much @override */
        praise(much) {
            return this.says("reedMore", { got: much });
        }
    }

    /* ----- Animals ----- */
    /** Catches small animals; what is said about each is with the animal (Netted). */
    class Nets extends Skill {
        static fields = { stamina: f.number(0, 50) };
        static texts = ["take"];
        /** @override */
        get targets() {
            return ["smallAnimal"];
        }
    }

    /** Butchers game that is down. */
    class Butchers extends Skill {
    /** @override */
        get targets() {
            return ["carcass"];
        }
    }

    /* ----- From afar ----- */
    /** Held to aim, let go to fly: what ranged.js does with the tool in the hand. Whoever wants another tool of this kind extends
        this, gives it its numbers and says in loosed() what happens then. */
    class Aimed extends Skill {
        static fields = {
            speed: f.each(f.number(1, 200), 2),   // metres per second of a tap and of a full draw
            range: f.metres(1, 500),              // after so many it is spent and falls
            stamina: f.number(0, 50),             // needed to begin
            raise: f.optional(f.number(-1, 1), 0),   // radians it points up to begin with
            dots: f.metres(0.1, 10),              // between the white dots
            sound: f.number(100, 8000)            // pitch of drawing it
        };
        /* aim: name of the work; loose, flight: while aiming; tired: the arms give way. */
        static texts = ["aim", "loose", "flight", "tired"];
        /** The movement of the figure, player-animation.js. */
        get move() {
            return "throw";
        }
        /** The kind of action that begins to aim, player-actions.js. @returns {string} */
        get action() {
            throw new Error("Aimed.action: say which kind of action it is");
        }
        /** @param {any} game @override @returns {string | null} */
        use(game) {
            return this.away(game) ? null : this.action;
        }
        /** What is missing to begin, as a text. @param {any} _game @returns {string} "" when nothing is */
        lacks(_game) {
            return "";
        }
        /** Is it out already, so there is nothing to aim? @param {any} _game @returns {boolean} */
        away(_game) {
            return false;
        }
        /** What of its own ends the flight at this point. @param {any} _game @param {{ x: number, y: number, z: number }} _point @returns {string | null} */
        stops(_game, _point) {
            return null;
        }
        /** Would it achieve something where it ends? @param {any} _game @param {any} _path @returns {boolean} */
        lands(_game, _path) {
            return true;
        }
        /** What is said while aiming. @param {any} _game @returns {string} */
        telling(_game) {
            return this.says("flight");
        }
        /** It is let go. @param {any} _game @param {any} _shot see ranged.js */
        loosed(_game, _shot) {}
    }

    /** Is cast into the water; more numbers in data/fishing.js. Its model has the parts "tip" and "idleLine". */
    class CastsLine extends Aimed {
        /** @override */
        get targets() {
            return ["water"];
        }
        /** @override */
        get move() {
            return "cast";
        }
        /** @override */
        get action() {
            return "cast";
        }
        /** @param {any} game @override */
        away(game) {
            return game.angling.fishing.phase !== "idle";
        }
        /** @param {any} game @param {any} path @override */
        lands(game, path) {
            return path.hit === "water" && game.angling.fishable(path.impact.x, path.impact.z);
        }
        /** @param {any} game @param {any} shot @override */
        loosed(game, shot) {
            game.angling.cast(this, shot);
        }
    }

    /** Hits from afar. */
    class Weapon extends Aimed {
        /** @override */
        static fields = Object.assign({}, Aimed.fields, {
            damage: f.number(0, 1000), unaware: f.number(1, 20)   // times this on game that has noticed nothing
        });
        /* holdPrompt with E. */
        /** @override */
        static texts = Aimed.texts.concat("holdPrompt");
        /** @override */
        get targets() {
            return ["animal"];
        }
        /** What flies: a model in assets/models/tools. @returns {string} */
        get missile() {
            return this.entity.kind;
        }
        /** @param {any} game @param {{ x: number, y: number, z: number }} point @override */
        stops(game, point) {
            return game.hunting.animalAt(point) ? "animal" : null;
        }
    }

    /** Shoots something else, an arrow. Its model has the lines "stringUp" and "stringDown", each from its end of the bow
        to the middle, and the point "nocked" where the missile lies. */
    class Shoots extends Weapon {
    /** @override */
        static fields = Object.assign({}, Weapon.fields, { missile: f.text() });   // an item, and a model of that name in assets/models/tools
        /** @override */
        static texts = Weapon.texts.concat("empty");
        /** @override */
        get missile() {
            return this.settings.missile;
        }
        /** @override */
        get move() {
            return "shoot";
        }
        /** @override */
        get action() {
            return "shoot";
        }
        /** @param {any} game @override */
        lacks(game) {
            return game.S.inv[this.missile] > 0 ? "" : this.says("empty");
        }
        /** @param {any} game @override */
        telling(game) {
            return this.says("flight", { arrows: game.S.inv[this.missile] || 0 });
        }
        /** @param {any} game @param {any} shot @override */
        loosed(game, shot) {
            game.S.inv[this.missile] -= 1;
            game.hunting.launch(this, shot);
        }
    }

    /** Is thrown itself and has to be picked up again; close by it is thrust. */
    class Throws extends Weapon {
    /** @override */
        static fields = Object.assign({}, Weapon.fields, {
            loose: f.number(0, 50),    // stamina of the throw
            sees: f.metres(1, 200),    // how far the prompt names game
            /* reach: offered; hits: still met when the thrust lands. */
            thrust: f.group({ damage: f.number(0, 1000), unaware: f.number(1, 20), stamina: f.number(0, 50), reach: f.metres(0.5, 10), hits: f.metres(0.5, 10) })
        });
        /** @override */
        static texts = Weapon.texts.concat(["holdAt", "thrust", "thrustPrompt", "stuck", "pickUp", "pickUpPrompt", "pickedUp", "stillOut"]);
        /** @override */
        get action() {
            return "throwSpear";
        }
        /** @param {any} game @override */
        away(game) {
            return !!game.hunting.thrownSpear;
        }
        /** @param {any} game @param {any} shot @override */
        loosed(game, shot) {
            game.tire(this.settings.loose);
            game.ranged.swing(this, shot, null);
            game.hunting.thrownSpear = game.hunting.launch(this, shot);
            game.refreshToolVisibility();
        }
    }

    /* ---------- All tools ---------- */
    const /** @type {Map<string, Tool>} */ specimens = new Map();
    const kinds = InselAdventure.kindsOf(Tool, "Tools", {
        id: About.id, model: About.model, reach: f.metres(0.5, 60), grip: f.each(f.number(-3.2, 3.2), 2), slide: f.metres(0, 1)
    });
    const Tools = Object.assign(kinds, {
    /** The one tool of this kind, or null. @param {string | null | undefined} id @returns {Tool | null} */
        tool: function (id) {
            const Kind = kinds.get(id || "");
            if (!Kind) {
                return null;
            }
            let made = specimens.get(Kind.id);
            if (!made) {
                specimens.set(Kind.id, made = new Kind());
            }
            return /** @type {Tool} */ (made);
        },
        /** What the tool can, or null. @param {string | null | undefined} id @param {typeof Ability} Kind @returns {any} */
        skill: function (id, Kind) {
            const tool = Tools.tool(id);
            return tool && tool.get(Kind);
        },
        /** What the tool in the hand can, or null. @param {Owner} S @param {typeof Ability} Kind @returns {any} */
        held: function (S, Kind) {
            return S.tools[S.tools.equipped] ? Tools.skill(S.tools.equipped, Kind) : null;
        },
        /** The same of every tool one has, in the order of the belt. @param {Owner} S @param {typeof Ability} Kind @param {(skill: any) => boolean} [test] @returns {any[]} */
        owned: function (S, Kind, test) {
            return Tools.able(Kind).filter(function (/** @type {any} */ skill) {
                return S.tools[skill.tool] && (!test || test(skill));
            });
        },
        /** The same of every tool there is. @param {typeof Ability} Kind @returns {any[]} */
        able: function (Kind) {
            return kinds.all().map(function (/** @type {any} */ Each) {
                return Tools.skill(Each.id, Kind);
            }).filter(Boolean);
        },
        /** The same, or when one has none of them the tool to ask for. @param {Owner} S @param {typeof Ability} Kind @param {(skill: any) => boolean} [test] @returns {any} */
        needed: function (S, Kind, test) {
            if (Tools.choose(S, Kind, test)) {
                return Tools.choose(S, Kind, test);
            }
            const all = Tools.able(Kind).filter(function (/** @type {any} */ skill) {
                return !test || test(skill);
            });
            return all.find(function (/** @type {any} */ skill) {
                return skill.settings.suggest;
            }) || all[0] || null;
        },
        /**
         * With which of one's tools to do it: the one in the hand, the one that says `suggest`, or the
         * first on the belt; null when none of them can.
         * @param {Owner} S @param {typeof Ability} Kind @param {(skill: any) => boolean} [test] @returns {any}
         */
        choose: function (S, Kind, test) {
            const held = Tools.held(S, Kind), all = Tools.owned(S, Kind, test);
            if (all.indexOf(held) >= 0) {
                return held;
            }
            return all.find(function (/** @type {any} */ skill) {
                return skill.settings.suggest;
            }) || all[0] || null;
        }
    });

    InselAdventure.Tool = Tool;
    InselAdventure.Tools = Tools;
    InselAdventure.ToolAbilities = {
        Skill: Skill, Craft: Craft, Fells: Fells, CutsLogs: CutsLogs, Prunes: Prunes, TakesBark: TakesBark, Breaks: Breaks, Mines: Mines, Builds: Builds,
        Digs: Digs, DigsLittle: DigsLittle, Tills: Tills, Reaps: Reaps, CutsGrass: CutsGrass, CutsReed: CutsReed, ReapsReed: ReapsReed,
        Nets: Nets, Butchers: Butchers, Aimed: Aimed, CastsLine: CastsLine, Weapon: Weapon, Shoots: Shoots, Throws: Throws
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Tool: Tool, Tools: Tools, ToolAbilities: InselAdventure.ToolAbilities };
    }
})(typeof window !== "undefined" ? window : globalThis);
