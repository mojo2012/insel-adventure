/**
 * Insel Adventure - small paper-slip tooltips for map marks and the tool belt.
 *
 * One shared slip follows the pointer: mouse hover shows it, a touch
 * long-press (or a tap on a map mark) shows the same slip, and it never
 * leaves the screen. The pure helpers (place, pick) are tested in node.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** Where the slip goes: centred over the point, below it near the top. */
    function place(width, height, x, y, viewWidth, viewHeight) {
        var left = Math.max(8, Math.min(x - width / 2, viewWidth - width - 8));
        var top = y - height - 14;
        if (top < 8) {
            top = y + 18;
        }
        top = Math.max(8, Math.min(top, viewHeight - height - 8));
        return { left: left, top: top };
    }

    /** The nearest point with a tip within radius pixels of x, y, or null. */
    function pick(points, x, y, radius) {
        var best = null, bestD = radius;
        points.forEach(function (p) {
            if (!p.tip) {
                return;
            }
            var d = Math.hypot(p.px - x, p.py - y);
            if (d <= bestD) {
                best = p; bestD = d;
            }
        });
        return best;
    }

    var slip = null;
    function element() {
        if (slip || !global.document) {
            return slip;
        }
        slip = global.document.createElement("div");
        slip.id = "hudTip";
        slip.setAttribute("role", "tooltip");
        slip.hidden = true;
        global.document.body.appendChild(slip);
        return slip;
    }

    /** Show title + text on the slip, anchored at the client point x, y. */
    function show(title, text, x, y) {
        var el = element();
        if (!el) {
            return;
        }
        el.textContent = "";
        var head = global.document.createElement("b");
        head.textContent = title;
        el.appendChild(head);
        if (text) {
            var body = global.document.createElement("span");
            body.textContent = text;
            el.appendChild(body);
        }
        el.hidden = false;
        var at = place(el.offsetWidth, el.offsetHeight, x, y, global.innerWidth, global.innerHeight);
        el.style.left = at.left + "px";
        el.style.top = at.top + "px";
    }

    function hide() {
        if (slip) {
            slip.hidden = true;
        }
    }
    function shown() {
        return !!slip && !slip.hidden;
    }

    /**
     * Touch long-press on an element: after a steady hold, onLong(event)
     * runs and the click that follows the release is swallowed once, so
     * reading the tip never also presses the button. Returns a function
     * the click handler asks whether this click was that release.
     */
    function longPress(el, onLong) {
        var timer = null, start = null, fired = false;
        function cancel() {
            if (timer) {
                clearTimeout(timer);
            } timer = null; start = null;
        }
        el.addEventListener("pointerdown", function (e) {
            if (e.pointerType === "mouse") {
                return;
            }
            cancel();
            start = { x: e.clientX, y: e.clientY };
            timer = setTimeout(function () {
                timer = null;
                fired = true;
                onLong(e);
            }, 450);
        });
        el.addEventListener("pointermove", function (e) {
            if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) {
                cancel();
            }
        });
        ["pointerup", "pointercancel", "pointerleave"].forEach(function (type) {
            el.addEventListener(type, cancel);
        });
        el.addEventListener("contextmenu", function (e) {
            e.preventDefault();
        });
        return function swallowClick() {
            var was = fired;
            fired = false;
            return was;
        };
    }

    InselAdventure.Tips = { place: place, pick: pick, show: show, hide: hide, shown: shown, longPress: longPress };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Tips;
    }
})(typeof window !== "undefined" ? window : globalThis);
