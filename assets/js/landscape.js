/** Insel Adventure - on a phone the game is always landscape: held upright,
 * the whole picture (canvas, HUD, dialogs) is turned a quarter, and touch
 * deltas are turned with it. Where the browser allows it, fullscreen locks
 * the real orientation instead. */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const PHONE = InselAdventure.GameData.display.phone;
    let turned = false;
    function check() {
        const w = global.innerWidth, h = global.innerHeight;
        turned = w < h && w <= PHONE.narrower;
        document.body.classList.toggle("turnedLandscape", turned);
        return turned;
    }
    function size() {
        return turned ? { w: global.innerHeight, h: global.innerWidth } : { w: global.innerWidth, h: global.innerHeight };
    }
    /** A touch delta in screen pixels, as the turned picture sees it. @param {number} dx @param {number} dy */
    function delta(dx, dy) {
        return turned ? { x: dy, y: -dx } : { x: dx, y: dy };
    }
    function lock() {
        const o = global.screen && global.screen.orientation;
        if (o && o.lock && document.fullscreenElement) {
            o.lock("landscape").catch(function () {
                /* iOS and some browsers refuse; the CSS turn covers it. */
            });
        }
    }
    check();
    global.addEventListener("resize", check);
    global.addEventListener("orientationchange", check);
    document.addEventListener("fullscreenchange", lock);
    InselAdventure.Landscape = { check: check, size: size, delta: delta, get turned() {
        return turned;
    } };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Landscape;
    }
})(typeof window !== "undefined" ? window : globalThis);
