/**
 * Insel Adventure - the loading screen.
 *
 * Real steps of building the island call loadStep(pct, label) before their work; the
 * bar only ever moves forward.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const $ = function (id) {
        return document.getElementById(id);
    };
    /* showLoading also covers restarts and reloads, so no half-ready menu is ever clickable. */
    let loadShownPct = 0;
    function setLoad(pct, label) {
        loadShownPct = Math.max(loadShownPct, Math.min(100, pct));
        const fill = $("loadFill"), pctEl = $("loadPct"), bar = $("loadBar");
        if (fill) {
            fill.style.width = loadShownPct + "%";
        }
        if (pctEl) {
            pctEl.textContent = Math.round(loadShownPct) + " %";
        }
        if (bar) {
            bar.setAttribute("aria-valuenow", String(Math.round(loadShownPct)));
        }
        if (label && $("loadStep")) {
            $("loadStep").textContent = label;
        }
    }
    function showLoading(pct, label) {
        loadShownPct = 0;
        setLoad(pct, label);
        $("loadingOverlay").classList.add("open");
    }
    function hideLoading() {
        $("loadingOverlay").classList.remove("open");
    }
    /* The papers of closed dialogs: a browser only fetches a CSS picture once its
       box is shown, so a dialog would open as bare writing over the game. */
    const paperPictures = ["belt", "button", "chip", "label", "leather", "map", "map-wear", "planks", "ring", "scrap", "sheet", "sheet-wear", "slip"].map(function (name) {
        const picture = new Image();
        picture.src = "assets/ui/" + name + ".webp";
        return picture;
    });
    /** Wait until the papers can be shown, but never longer than a few seconds. */
    function papersReady() {
        return Promise.race([
            Promise.all(paperPictures.map(function (picture) {
                return picture.decode().catch(function () {});
            })),
            new Promise(function (resolve) {
                setTimeout(resolve, 4000);
            })
        ]);
    }
    /** Paint the bar, then let the next block of generation run. */
    function loadStep(pct, label) {
        setLoad(pct, label);
        if (InselAdventure.LightEdition) {
            InselAdventure.LightEdition.guard.reached(pct);
        }
        return /** @type {Promise<void>} */ (new Promise(function (resolve) {
            let done = false;
            function finish() {
                if (!done) {
                    done = true; resolve();
                }
            }
            requestAnimationFrame(function () {
                requestAnimationFrame(finish);
            });
            /* A hidden tab gets no animation frames; never stall the build. */
            setTimeout(finish, 150);
        }));
    }

    InselAdventure.LoadingScreen = { showLoading: showLoading, hideLoading: hideLoading, loadStep: loadStep, papersReady: papersReady };
})(typeof window !== "undefined" ? window : globalThis);
