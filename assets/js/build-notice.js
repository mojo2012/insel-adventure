/**
 * Insel Adventure - build line and update notice.
 *
 * Shows number and time of the running build at the bottom left, and looks
 * from time to time whether the server already has a newer one. The page is
 * never reloaded by itself; the player decides. Loaded before everything else,
 * so that the build is shown even if the game fails to start.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    const FILE = "assets/js/build-info.js";
    const EVERY = 5 * 60 * 1000, PAUSE = 60 * 1000;   // regular check, shortest gap (ms)

    /** The build that counts: after a merge the file may list several. */
    function newest(builds) {
        return builds.reduce(function (best, build) {
            return !best || build.number > best.number ? build : best;
        }, null);
    }
    /** Highest build number in the text of build-info.js, 0 without any. */
    function numberIn(text) {
        const hits = /** @type {string[]} */ (String(text).match(/number:\s*\d+/g) || []);
        return hits.reduce(function (best, hit) {
            return Math.max(best, Number(hit.replace(/\D/g, "")));
        }, 0);
    }
    function two(n) {
        return (n < 10 ? "0" : "") + n;
    }
    /** "Build 76 · 24.12.2026 20:15" in the time zone of the player. */
    function label(build) {
        const at = new Date(build.time);
        return phrase("buildNotice.buildNumberGetFull", { number: build.number, two: two(at.getDate()), two2: two(at.getMonth() + 1), getFullYear: at.getFullYear(), two3: two(at.getHours()), two4: two(at.getMinutes()) });
    }

    function start(document, build) {
        document.getElementById("buildInfo").textContent = label(build);
        /* Opened as a file there is no server to ask. */
        if (!/^http/.test(global.location.protocol) || !global.fetch) {
            return;
        }
        const notice = document.getElementById("updateNotice");
        let last = Date.now();
        const timer = setInterval(check, EVERY);
        notice.addEventListener("click", function () {
            global.location.reload();
        });   // leaving saves the game
        document.addEventListener("visibilitychange", check);
        function check() {
            if (document.hidden || Date.now() - last < PAUSE) {
                return;
            }
            last = Date.now();
            global.fetch(FILE, { cache: "no-store" }).then(function (answer) {
                return answer.ok ? answer.text() : "";
            }).then(function (text) {
                if (numberIn(text) <= build.number) {
                    return;
                }
                notice.hidden = false;
                clearInterval(timer);
                document.removeEventListener("visibilitychange", check);
            }).catch(function () { /* offline: try again next time */ });
        }
    }

    InselAdventure.BuildNotice = { newest: newest, numberIn: numberIn, label: label };
    if (global.document) {
        const running = newest(global.InselBuilds || []);
        if (running) {
            start(global.document, running);
        }
    }
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.BuildNotice;
    }
})(typeof window !== "undefined" ? window : globalThis);
