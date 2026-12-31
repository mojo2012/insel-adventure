/**
 * Insel Adventure - the four buttons A, B, X and Y, on the gamepad and as a diamond on the screen.
 *
 * Both press the same four places here. Which command stands on a place depends on what the
 * player is doing (situations in data/four-buttons.js); a fifth button, "…" on the screen and
 * View on the gamepad, puts what else can be done here and what is needed less often on the same
 * four places until one is chosen. Every choice (openChoiceMenu) shows its entries here, too.
 *
 * A command: icon (a drawing of LeatherIcons), label, optionally can (does it do anything now?),
 * ready (it shines), press and release; both get the source, "touch" or "padKey".
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const PLACES = ["a", "b", "x", "y"];

    /** The situation that counts now. @param {any[]} situations @param {(name: string) => boolean} holds */
    function choose(situations, holds) {
        return situations.find(function (situation) {
            return holds(situation.when);
        });
    }

    /** @param {any} game the parts of the running game and what player-input.js can do */
    function create(game) {
        const { S, parts, places, stance, bowAim } = game, phrase = InselAdventure.phrase;
        const DATA = InselAdventure.GameData.fourButtons;
        const { PickedInCrown, treeCan } = InselAdventure.WildAbilities, { Digs } = InselAdventure.ToolAbilities;
        const { GivesLight } = InselAdventure.ItemAbilities, { Shines } = InselAdventure.RelicAbilities, HoldAction = InselAdventure.HoldAction;
        const ICONS = InselAdventure.LeatherIcons;
        /* page: of the open choice; fromDots: it was opened with "…", and the general page follows it. */
        let page = 0, fromDots = false, more = false, diving = false, rising = false;
        /* X: running, since when it is pressed (0: let go of), and whether one has moved since. */
        let running = false, runPressed = 0, ran = false;
        /** What each source keeps pressed, by source and place. @type {Map<string, any>} */
        const held = new Map();

        function collectable() {
            return InselAdventure.PlayerActions.isCollect(S.nearAction);
        }
        function hasLight() {
            return places.log.can(Shines) || InselAdventure.Items.count(S, GivesLight) > 0;
        }

        /** The entries of the open choice that stand on the places now. @returns {any[]} */
        function entriesNow() {
            const choice = game.buttonChoice, size = DATA.choosing.length;
            return choice ? choice.entries.slice(page * size, (page + 1) * size) : [];
        }
        /** Is there a page after this one? */
        function pageFollows() {
            return !!game.buttonChoice && (page + 1) * DATA.choosing.length < game.buttonChoice.entries.length;
        }
        /** The entry of the open choice on one of its places as a command. @param {number} index */
        function pick(index) {
            const entry = () => entriesNow()[index];
            return {
                missing: () => !entry(), icon: () => entry().icon || "choice", label: () => entry().title,
                can: () => entry().enabled,
                press: function () {
                    const run = entry().run;
                    game.closeChoiceMenu(); run();
                }
            };
        }
        /** The open choice in words. The names stand on the buttons; here is what it takes, or why it is not possible. */
        function choiceText() {
            if (!game.buttonChoice) {
                return "";
            }
            return '<strong class="choiceTitle">' + game.buttonChoice.title + "</strong>" + entriesNow().map((entry, index) =>
                '<span class="choiceLine' + (entry.enabled ? "" : " off") + '"><b>' + DATA.choosing[index].toUpperCase() + "</b><span>" + entry.desc + "</span></span>").join("");
        }

        const SITUATIONS = {
            choosing: () => !!game.buttonChoice,
            aiming: () => game.bowDrawing(),
            climbing: () => !!game.climbing.climb,
            resting: () => !!S.resting,
            more: () => more,
            placing: () => !!parts.chosen && !S.swimming,
            siting: () => !!game.siting && !S.swimming,
            swimming: () => !!S.swimming,
            always: () => true
        };

        const COMMANDS = {
            first: pick(0),
            second: pick(1),
            third: pick(2),
            leave: { icon: () => "cancel", label: () => phrase("fourButtons.back"), press: () => game.closeChoiceMenu() },
            back: { icon: () => "cancel", label: () => phrase("fourButtons.back"), press: () => {} },
            act: {
                icon: function () {
                    const act = S.nearAction;
                    return collectable() ? "collect" : act ? DATA.kinds[act.kind] || "action" : DATA.tools[S.tools.equipped] || "action";
                },
                label: function () {
                    return S.nearAction ? S.nearAction.label : InselAdventure.Tools.held(S, Digs) ? phrase("prompt.dig") : phrase("prompt.action");
                },
                ready: () => !!S.nearAction,
                /* E and F in one: only one thing is in front at a time. */
                press: function (/** @type {string} */ source) {
                    if (collectable()) {
                        game.holdPress(source + "Collect"); game.collect(); game.armHold(); return;
                    }
                    game.holdPress(source);
                    game.interact(source);   // bow and spear: hold to aim, release to loose
                    if (game.bowDrawing()) {
                        HoldAction.stop(game.holdState);
                    } else {
                        game.armHold();   // keeping the button down repeats the work
                    }
                },
                release: function (/** @type {string} */ source) {
                    game.holdRelease(source); game.holdRelease(source + "Collect");
                    if (game.bowDrawing() && bowAim.source === source) {
                        game.releaseAim();
                    }
                }
            },
            run: {
                icon: () => "run", label: () => S.swimming ? phrase("fourButtons.faster") : phrase("fourButtons.run"), ready: () => running,
                press: function () {
                    running = !running; ran = false; runPressed = performance.now();
                },
                release: function () {
                    if (performance.now() - runPressed > DATA.tap) {
                        running = false;
                    }
                    runPressed = 0;
                }
            },
            jump: {
                icon: () => "jump", label: () => stance.low > 0 ? phrase("fourButtons.getUp") : phrase("fourButtons.jump"),
                press: () => game.jump()
            },
            duck: {
                icon: () => "duck", label: () => stance.want > 0 ? phrase("fourButtons.lieDown") : phrase("fourButtons.duck"),
                can: () => stance.want < 2,
                press: () => game.lowerStance(stance.want + 1)
            },
            rise: {
                icon: () => "rise", label: () => phrase("fourButtons.rise"), can: () => !!S.diving,
                press: function () {
                    rising = true; game.jump();
                },
                release: function () {
                    rising = false;
                }
            },
            dive: {
                icon: () => "dive", label: () => S.diving ? phrase("fourButtons.deeper") : phrase("fourButtons.dive"),
                press: function () {
                    diving = true;
                },
                release: function () {
                    diving = false;
                }
            },
            slide: {
                icon: () => "slide", label: () => phrase("fourButtons.slide"),
                /* On the other trees and on ladders it is B that slides. */
                can: () => treeCan(game.climbing.climb.tree, PickedInCrown),
                press: () => game.climbing.descendTree()
            },
            lower: { icon: () => "cancel", label: () => phrase("fourButtons.lower"), press: () => game.cancelBowDraw() },
            turn: { icon: () => "turn", label: () => phrase("fourButtons.turn"), press: () => parts.turn() },
            otherPart: { icon: () => "part", label: () => phrase("fourButtons.otherPart"), press: () => game.openBuildTab("parts") },
            done: { icon: () => "done", label: () => phrase("fourButtons.done"), press: () => game.stopPlacing() },
            cancel: { icon: () => "cancel", label: () => phrase("fourButtons.cancel"), press: () => game.stopPlacing() },
            torch: {
                icon: () => "torch", ready: () => S.torch > 0,
                label: function () {
                    const count = InselAdventure.Items.count(S, GivesLight);
                    return S.torch > 0 ? phrase("fourButtons.putOut") : places.log.can(Shines) ? phrase("fourButtons.lamp")
                        : count > 0 ? phrase("fourButtons.torchCount", { count }) : phrase("fourButtons.torch");
                },
                press: () => game.toggleTorch()
            },
            eat: { icon: () => "eat", label: () => phrase("fourButtons.eat"), press: () => game.eat() },
            rest: { icon: () => "rest", label: () => phrase("fourButtons.sitDown"), press: () => game.toggleRest() },
            choice: { icon: () => "choice", label: () => phrase("fourButtons.choice"), press: () => game.openActionMenu() }
        };

        /** The command on a place, or null. @param {string} place @returns {any} */
        function commandAt(place) {
            const now = choose(DATA.situations, (name) => SITUATIONS[/** @type {keyof typeof SITUATIONS} */ (name)]());
            const command = /** @type {any} */ (COMMANDS)[now[place]];
            return !command || command.missing && command.missing() ? null : command;
        }
        /** @param {string} place @param {string} source */
        function press(place, source) {
            release(place, source);
            const command = commandAt(place);
            if (S.mode !== "playing" || !command || command.can && !command.can()) {
                return;
            }
            held.set(source + place, command);
            more = false;
            command.press(source);
        }
        /** Lets go of what was pressed, whatever stands on the place by now. @param {string} place @param {string} source */
        function release(place, source) {
            const command = held.get(source + place);
            held.delete(source + place);
            if (command && command.release) {
                command.release(source);
            }
        }
        /** @param {string} source */
        function releaseAll(source) {
            PLACES.forEach((place) => release(place, source));
        }
        /** "…": what else can be done here, page by page, then the general page, then the usual one. */
        function turnPage() {
            if (game.buttonChoice) {
                if (pageFollows()) {
                    page++;
                } else if (fromDots) {
                    game.closeChoiceMenu(); more = true;
                } else {
                    page = 0;
                }
                return;
            }
            if (more || busy()) {
                more = false; return;
            }
            page = 0;
            fromDots = !SITUATIONS.placing() && !SITUATIONS.siting() && game.actionsHere().length > 1;
            if (fromDots) {
                game.openActionMenu();
            }
            fromDots = !!game.buttonChoice;
            more = !fromDots;
        }
        /** Aiming, climbing and sitting leave no room for anything else. */
        function busy() {
            return SITUATIONS.aiming() || SITUATIONS.climbing() || SITUATIONS.resting();
        }

        const element = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
        const buttons = PLACES.map((place) => ({ place, el: element("four-" + place), shown: "" })), moreButton = element("four-more");
        /** Draws what the places do now; the page is touched only where something changed. */
        function refresh() {
            const choosing = !!game.buttonChoice;
            more = more && !busy() && !choosing;
            if (!choosing) {
                page = 0; fromDots = false;
            }
            buttons.forEach(function (button) {
                const command = commandAt(button.place), can = !!command && (!command.can || command.can());
                const icon = command ? command.icon() : "", label = command ? command.label() : "";
                const state = !command ? "empty" : !can ? "off" : command.ready && command.ready() ? "ready" : "";
                const shown = [icon, label, state].join("|");
                if (shown === button.shown) {
                    return;
                }
                button.shown = shown;
                button.el.className = "fourBtn " + state;
                button.el.setAttribute("aria-label", label);
                /** @type {HTMLElement} */ (button.el.querySelector(".draw")).innerHTML = ICONS[icon] || icon;
                /** @type {HTMLElement} */ (button.el.querySelector(".says")).textContent = label;
            });
            const dark = S.torch <= 0 && (places.daylight() < DATA.dusk || game.isNight()) && hasLight();
            const dots = choosing ? pageFollows() || page > 0 || fromDots ? "" : "empty" : busy() ? "empty" : more ? "open" : dark ? "ready" : "";
            if (moreButton.dataset.page !== dots) {
                moreButton.dataset.page = dots;
                moreButton.className = "fourBtn " + dots;
                moreButton.innerHTML = dots === "empty" ? "" : ICONS[more ? "cancel" : "more"];
                moreButton.setAttribute("aria-label", more ? phrase("fourButtons.back") : phrase("fourButtons.more"));
            }
        }

        buttons.forEach(function (button) {
            button.el.addEventListener("pointerdown", function (e) {
                game.initAudio(); press(button.place, "touch"); e.preventDefault();
            });
            ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) {
                button.el.addEventListener(ev, () => release(button.place, "touch"));
            });
            /* Without a pointer: the keyboard or a screen reader. */
            button.el.addEventListener("click", function (e) {
                if (e.detail === 0) {
                    press(button.place, "touch"); release(button.place, "touch");
                }
            });
        });
        moreButton.addEventListener("click", function () {
            game.initAudio(); turnPage();
        });

        return {
            press, release, releaseAll, turnPage, refresh, choiceText,
            /** Every picture: who stands still again after running, stops running. @param {boolean} moving */
            step: function (moving) {
                if (!moving && ran && !runPressed) {
                    running = false;
                }
                ran = running && (ran || moving);
            },
            get running() {
                return running;
            },
            get diving() {
                return diving;
            }, get rising() {
                return rising;
            }
        };
    }

    InselAdventure.FourButtons = { create: create, choose: choose, PLACES: PLACES };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.FourButtons;
    }
})(typeof window !== "undefined" ? window : globalThis);
