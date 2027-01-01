/**
 * Insel Adventure - every menu with a gamepad: a frame goes from button to button, A presses the one it is on.
 *
 * It works on whatever buttons a menu has and knows none of them by name; where it may go and how fast
 * stands in data/pad-menu.js. Lists are built afresh when something changes, so the frame remembers
 * its place on the screen and takes what is there now. On the map there is none: both sticks move the map, and A sets the
 * waypoint in the middle of the paper.
 * Mouse, finger and keys put it away.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** @typedef {{ left: number, top: number, right: number, bottom: number }} Box */

    /** How far b lies from a along one direction, and aside of it; null: not that way. @param {Box} a @param {Box} b @param {number} x @param {number} y */
    function way(a, b, x, y) {
        const side = y !== 0, [from, to] = side ? [a.top, a.bottom] : [a.left, a.right], [start, end] = side ? [b.top, b.bottom] : [b.left, b.right];
        const on = x + y > 0, middle = (start + end - from - to) / 2;
        if (on ? middle <= 0 || start < (from + to) / 2 : middle >= 0 || end > (from + to) / 2) {
            return null;
        }
        const [low, high, near, far] = side ? [a.left, a.right, b.left, b.right] : [a.top, a.bottom, b.top, b.bottom];
        return { ahead: Math.max(0, on ? start - to : from - end), aside: Math.max(0, near - high, low - far), off: Math.abs(near + far - low - high) / 2 };
    }
    /** The number of the box one comes to from a in this direction, or -1. @param {Box} a @param {Box[]} boxes @param {number} x @param {number} y @param {number} aside */
    function next(a, boxes, x, y, aside) {
        let best = -1, least = Infinity;
        boxes.forEach(function (box, index) {
            const to = way(a, box, x, y);
            /* Of two that are equally near the one straighter ahead. */
            const far = to ? to.ahead + to.aside * aside + to.off / (1 + to.off) : Infinity;
            if (far < least) {
                least = far; best = index;
            }
        });
        return best;
    }
    /** The number of the box nearest to where a is or was, or -1. @param {Box} a @param {Box[]} boxes */
    function nearest(a, boxes) {
        const far = boxes.map((b) => Math.hypot(b.left + b.right - a.left - a.right, b.top + b.bottom - a.top - a.bottom));
        return far.indexOf(Math.min(...far));
    }

    /**
     * What one can do on the map.
     * @typedef {{ steer: (on: boolean) => void, zoom: (factor: number) => void, move: (x: number, y: number) => void,
     *   hasWaypoint: () => boolean, place: () => void, remove: () => void, canJump: () => boolean, jump: () => void }} MapActions
     */
    class PadMenu {
        /** @param {{ back: () => void, turnPage: (step: number) => void, map: MapActions }} game what B, the shoulders and the map do */
        constructor(game) {
            this.game = game;
            this.rules = InselAdventure.GameData.padMenu;
            /** The button with the frame, and where it was. @type {HTMLElement | null} */
            this.at = null;
            /** @type {Box | null} */
            this.place = null;
            this.where = "";     // the menu it is in
            this.away = true;    // mouse, finger or keys are in use
            /** Where the frame was on each screen, to return there from a dialog. @type {Record<string, string>} */
            this.before = {};
            this.heading = "";   // where the stick points, and how long until the next step
            this.wait = 0;
            this.hints = /** @type {HTMLElement} */ (document.getElementById("padHints"));
            this.told = "";
            /* The page sends Esc to itself for B: only real keys count. */
            ["pointerdown", "pointermove", "keydown"].forEach((kind) => document.addEventListener(kind, (e) => {
                if (e.isTrusted) {
                    this.away = true; this.leave();
                }
            }, true));
        }
        onMap() {
            return document.body.dataset.dialog === "map";
        }
        /** The selector of the menu that is open now; "" if none is. */
        open() {
            if (document.querySelector(this.rules.busy)) {
                return "";
            }
            return this.rules.dialogs[document.body.dataset.dialog || ""] || this.rules.screens.find((/** @type {string} */ one) => document.querySelector(one)) || "";
        }
        /** Puts the frame away. */
        leave() {
            if (this.at) {
                this.at.classList.remove("padAt");
            }
            if (this.where) {
                this.game.map.steer(false);
            }
            this.at = null; this.place = null; this.where = "";
            this.tell("");
        }
        /** Where an element is in the picture, also in the turned one of a phone. @param {Element} el @returns {Box} */
        box(el) {
            const r = el.getBoundingClientRect(), a = InselAdventure.Landscape.delta(r.left, r.top), b = InselAdventure.Landscape.delta(r.right, r.bottom);
            return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) };
        }
        /** What scrolls around an element, if anything does. @param {Element | null} el @returns {Element | null} */
        scroller(el) {
            for (let one = el; one && one !== document.body; one = one.parentElement) {
                if (one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(global.getComputedStyle(one).overflowY)) {
                    return one;
                }
            }
            return null;
        }
        /** Everything in the menu that can be pressed now. @param {boolean} [idle] also what is there but cannot @returns {HTMLElement[]} */
        stops(idle = false) {
            const root = document.querySelector(this.where);
            return root ? /** @type {HTMLElement[]} */ ([...root.querySelectorAll(this.rules.stops)]).filter((el) =>
                (idle || !(/** @type {HTMLButtonElement} */ (el).disabled)) && el.getClientRects().length > 0 && global.getComputedStyle(el).visibility !== "hidden") : [];
        }
        /** What one can go to from here: of another list only what is in view. @param {HTMLElement[]} stops */
        reachable(stops) {
            const own = this.scroller(this.at);
            return stops.filter((el) => {
                const list = this.scroller(el);
                if (el === this.at || !list || list === own || list.contains(this.at)) {
                    return el !== this.at;
                }
                const a = this.box(list), b = this.box(el);
                return b.bottom > a.top && b.top < a.bottom && b.right > a.left && b.left < a.right;
            });
        }
        /** Puts the frame on an element. @param {HTMLElement | undefined} el @param {boolean} [show] scrolls there */
        go(el, show = true) {
            if (this.at && this.at !== el) {
                this.at.classList.remove("padAt");
            }
            this.at = el || null;
            if (!el) {
                this.place = null; return;
            }
            el.classList.add("padAt");
            if (this.rules.screens.includes(this.where)) {
                this.before[this.where] = el.id;
            }
            /* A text field only gets the keyboard with A, or a phone would show its own. */
            if (el.matches("input:not([type=\"range\"]), textarea")) {
                const active = /** @type {HTMLElement | null} */ (document.activeElement);
                if (active && active !== el) {
                    active.blur();
                }
            } else {
                el.focus({ preventScroll: true });
            }
            if (show) {
                el.scrollIntoView({ block: "nearest", inline: "nearest" });
            }
            this.place = this.box(el);
        }
        /** Where the frame begins in a menu. */
        begin() {
            if (this.onMap()) {
                this.go(undefined); this.game.map.steer(true); return;
            }
            this.game.map.steer(false);
            const stops = this.stops(), before = this.before[this.where], back = before && stops.find((el) => el.id === before);
            const begins = back || this.rules.begins.map((/** @type {string} */ one) => stops.find((el) => el.matches(one))).find(Boolean);
            this.go(begins || stops.find((el) => !el.matches(this.rules.last)) || stops[0]);
        }
        /** The list was built afresh: on to what is there now. A button that can no longer be pressed keeps the frame, or the next A would do something else. */
        keep() {
            const at = this.at, stops = this.stops(true);
            if (at && stops.includes(at)) {
                this.place = this.box(at);
            } else if (this.place) {
                this.go((at && at.id && stops.find((el) => el.id === at.id)) || stops[nearest(this.place, stops.map((el) => this.box(el)))]);
            }
        }
        /** One step; a slider changes instead, and where there is nothing to choose the text scrolls. @param {number} x @param {number} y */
        move(x, y) {
            const at = this.at;
            if (x && at && at.matches("input[type=\"range\"]")) {
                const slider = /** @type {HTMLInputElement} */ (at);
                if (x > 0) {
                    slider.stepUp();
                } else {
                    slider.stepDown();
                }
                slider.dispatchEvent(new Event("input", { bubbles: true }));
                return;
            }
            const stops = at ? this.reachable(this.stops()).filter((el) => !x || at.matches(this.rules.edge) || !el.matches(this.rules.edge)) : [];
            const to = this.place ? stops[next(this.place, stops.map((el) => this.box(el)), x, y, this.rules.aside)] : undefined;
            if (!to) {
                this.scroll(y * this.rules.nudge); return;
            }
            this.go(to);
            if (this.rules.follows.some((/** @type {{ on: string }} */ one) => to.matches(one.on))) {
                to.click(); this.keep();
            }
        }
        /** What the right stick scrolls: the list around the frame, else the largest one in the menu. */
        text() {
            const own = this.scroller(this.at), root = document.querySelector(this.where);
            if (own && root && root.contains(own) || !root) {
                return own;
            }
            return [root, ...root.querySelectorAll("*")].filter((el) => el.clientHeight > 0 && this.scroller(el) === el).sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0] || null;
        }
        /** @param {number} far pixels */
        scroll(far) {
            const text = far ? this.text() : null;
            if (text) {
                text.scrollTop += far; this.follow(text);
            }
        }
        /** The frame stays in view while its list scrolls away under it. @param {Element} list */
        follow(list) {
            const a = this.box(list), inside = (/** @type {Box} */ b) => b.top >= a.top && b.bottom <= a.bottom;
            if (!this.at || !this.place || !list.contains(this.at) || inside(this.box(this.at))) {
                return;
            }
            const there = this.stops().filter((el) => list.contains(el) && inside(this.box(el)));
            this.go(there[nearest(this.place, there.map((el) => this.box(el)))] || this.at, false);
        }
        /** A: presses the button with the frame, or writes in the field. */
        press() {
            const at = this.at;
            if (!at) {
                return;
            }
            const follow = this.rules.follows.find((/** @type {{ on: string }} */ one) => at.matches(one.on));
            const act = follow ? /** @type {HTMLElement | null} */ (document.querySelector(follow.act)) : at;
            if (at.matches("input, textarea")) {
                at.focus();
            } else if (act) {
                act.click();
            }
        }
        /** The pages within the page. @returns {HTMLElement[]} */
        tabs() {
            return this.stops().filter((el) => el.matches("[role=\"tab\"]"));
        }
        /** LT and RT: the page within the page, round in a circle; on the map nearer and farther. @param {number} step */
        turn(step) {
            if (this.onMap()) {
                this.game.map.zoom(step > 0 ? this.rules.zoom : 1 / this.rules.zoom); return;
            }
            const tabs = this.tabs(), now = tabs.findIndex((el) => el.getAttribute("aria-selected") === "true");
            if (tabs.length) {
                /** @type {HTMLElement} */ (tabs[(now + step + tabs.length) % tabs.length]).click();
                this.begin();
            }
        }
        /** One line at the lower edge that says what the buttons do here. @param {string} html */
        tell(html) {
            if (html !== this.told) {
                this.told = html; this.hints.innerHTML = html; this.hints.hidden = !html;
            }
        }
        hint() {
            const phrase = InselAdventure.phrase, dialog = document.body.dataset.dialog, map = this.onMap(), { hasWaypoint, canJump } = this.game.map;
            /** @type {[string, string, any][]} */
            const all = [["A", map ? phrase("padMenu.setWaypoint") : phrase("padMenu.choose"), map || this.at], ["X", phrase("padMenu.deleteWaypoint"), map && hasWaypoint()],
                ["Y", phrase("padMenu.jumpThere"), map && canJump()], ["B", phrase("padMenu.back"), dialog], ["LB RB", phrase("padMenu.page"), document.body.classList.contains("caseOpen")],
                ["LT RT", map ? phrase("padMenu.zoom") : phrase("padMenu.tab"), map || this.tabs().length], [map ? "L R" : "R", map ? phrase("padMenu.moveMap") : phrase("padMenu.scroll"), map || this.text()]];
            this.tell(all.filter((one) => one[2]).map(([key, says]) => "<span><b>" + key + "</b> " + says + "</span>").join(""));
        }
        /**
         * One picture while a menu is open.
         * @param {number} dt seconds
         * @param {{ x: number, y: number, lookX: number, lookY: number, used: boolean, tapped: (button: string) => boolean }} pad left stick and cross in one, right stick, is anything touched
         */
        step(dt, pad) {
            const where = this.open();
            this.away = this.away && !pad.used;
            if (!where || this.away) {
                this.leave(); return;
            }
            if (where !== this.where) {
                this.where = where; this.begin();
                this.heading = this.headed(pad); this.wait = this.rules.first;
                this.hint();
                /* What only brings the frame does nothing else, but B and the shoulders need none. */
                if (pad.tapped("a") || pad.tapped("x") || pad.tapped("y")) {
                    return;
                }
            }
            this.keep();
            if (pad.tapped("b")) {
                this.game.back();
            } else if (pad.tapped("pageBack") || pad.tapped("pageOn")) {
                this.game.turnPage(pad.tapped("pageOn") ? 1 : -1);
            } else if (pad.tapped("tabBack") || pad.tapped("tabOn")) {
                this.turn(pad.tapped("tabOn") ? 1 : -1);
            } else if (this.onMap()) {
                this.point(dt, pad);
            } else if (pad.tapped("a")) {
                this.press();
            } else {
                this.walk(dt, pad);
            }
            /* The press may have closed this menu or opened another. */
            if (this.open() === this.where) {
                this.keep(); this.hint();
            } else if (!this.open()) {
                this.leave();
            }
        }
        /** One picture on the map. @param {number} dt seconds @param {{ x: number, y: number, lookX: number, lookY: number, tapped: (button: string) => boolean }} pad */
        point(dt, pad) {
            const map = this.game.map, far = this.rules.scroll * dt;
            if (pad.tapped("a")) {
                map.place();
            } else if (pad.tapped("x")) {
                map.remove();
            } else if (pad.tapped("y") && map.canJump()) {
                map.jump();
            } else {
                /* Pushed a little it goes much slower, to hit a spot. */
                const slow = (/** @type {number} */ x, /** @type {number} */ y) => Math.min(1, Math.hypot(x, y)) * far, left = slow(pad.x, pad.y), right = slow(pad.lookX, pad.lookY);
                if (left || right) {
                    map.move(-pad.x * left - pad.lookX * right, -pad.y * left - pad.lookY * right);
                }
            }
        }
        /** Where the left stick or the cross points. @param {{ x: number, y: number }} pad */
        headed(pad) {
            if (Math.max(Math.abs(pad.x), Math.abs(pad.y)) < this.rules.stick) {
                return "";
            }
            return Math.abs(pad.x) > Math.abs(pad.y) ? (pad.x > 0 ? "right" : "left") : pad.y > 0 ? "down" : "up";
        }
        /** @param {number} dt @param {{ x: number, y: number, lookX: number, lookY: number }} pad */
        walk(dt, pad) {
            const heading = this.headed(pad);
            this.wait -= dt;
            if (heading && (heading !== this.heading || this.wait <= 0)) {
                this.wait = heading === this.heading ? this.rules.again : this.rules.first;
                this.move(heading === "right" ? 1 : heading === "left" ? -1 : 0, heading === "down" ? 1 : heading === "up" ? -1 : 0);
            }
            this.heading = heading;
            if (pad.lookX || pad.lookY) {
                this.scroll(pad.lookY * this.rules.scroll * dt);
            }
        }
    }

    InselAdventure.PadMenu = Object.assign(PadMenu, { next, nearest });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PadMenu;
    }
})(typeof window !== "undefined" ? window : globalThis);
