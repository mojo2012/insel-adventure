/**
 * Insel Adventure - the way to the graphics card: WebGL or WebGPU, as chosen in the settings.
 * ?renderer=webgl|webgpu wins for one visit.
 *
 * WebGPU is being built up next to the finished WebGL picture (docs/webgpu.md).
 * It needs its own build of Three.js, and getting hold of the graphics card
 * takes a moment, so the game starts only when that is done.
 *
 * The shaders stay in GLSL; webgpu-materials.js makes nodes of them.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const RESUME = "insel-adventure-resume", REFUSED = "insel-adventure-webgpu-refused";

    /** The renderer to use: what the address asks for, else what the settings say. */
    function chosen(search, settings) {
        const asked = /[?&]renderer=(webgl|webgpu)\b/.exec(search);
        return asked ? asked[1] : settings.renderer;
    }
    /** The same address, asking for this renderer or (null) leaving it to the settings. */
    function addressFor(href, renderer) {
        const url = new URL(href);
        if (renderer) {
            url.searchParams.set("renderer", renderer);
        } else {
            url.searchParams.delete("renderer");
        }
        return url.href;
    }
    /** Loads the page again; the picture cannot change over while the game runs. */
    function go(renderer) {
        const here = global.location.href, there = addressFor(here, renderer);
        if (there === here) {
            global.location.reload();
        } else {
            global.location.replace(there);
        }
    }

    const wanted = !!global.location && chosen(global.location.search, InselAdventure.GameSettings.load()) === "webgpu";

    const WebGpu = {
        active: wanted,
        renderer: null,
        chosen: chosen,
        addressFor: addressFor,
        /** False without WebGPU in the browser, or once it failed to start in this tab. */
        get possible() {
            try {
                if (global.sessionStorage.getItem(REFUSED)) {
                    return false;
                }
            } catch (e) { /* nothing remembered */ }
            return !!(global.navigator && global.navigator.gpu);
        },
        /** The page again, for another language; ?lang= would win over the new choice. */
        reload: function (playing) {
            try {
                if (playing) {
                    global.sessionStorage.setItem(RESUME, "1");
                }
            } catch (e) { /* then the start screen shows */ }
            const url = new URL(global.location.href);
            if (url.searchParams.has("lang")) {
                url.searchParams.delete("lang"); global.location.replace(url.href);
            } else {
                global.location.reload();
            }
        },
        /** Over to the other renderer; stored: the settings remember it, playing: go on without the start screen. */
        change: function (renderer, stored, playing) {
            try {
                if (playing) {
                    global.sessionStorage.setItem(RESUME, "1");
                }
            } catch (e) { /* then the start screen shows */ }
            go(stored ? null : renderer);
        },
        /** Loads the page again as it is; playing: go on without the start screen. */
        again: function (playing) {
            try {
                if (playing) {
                    global.sessionStorage.setItem(RESUME, "1");
                }
            } catch (e) { /* then the start screen shows */ }
            global.location.reload();
        },
        /** True once after a change in the middle of a game. */
        resuming: function () {
            try {
                const yes = global.sessionStorage.getItem(RESUME) === "1";
                global.sessionStorage.removeItem(RESUME);
                return yes;
            } catch (e) {
                return false;
            }
        },
        /** Loads the game: tag is the script element of game-app.js as text. */
        start: function (tag) {
            const doc = global.document;
            if (!wanted) {
                doc.write(tag); return;
            }
            /* A remembered choice must never lock anyone out of the game. */
            function backToWebGl(why) {
                console.warn("[Insel Adventure] no WebGPU, WebGL instead:", why);
                const settings = InselAdventure.GameSettings.load();
                settings.renderer = "webgl";
                InselAdventure.GameSettings.store(settings);
                try {
                    global.sessionStorage.setItem(REFUSED, "1");
                } catch (e) { /* the button stays */ }
                go("webgl");
            }
            const THREE = global.THREE;
            InselAdventure.WebGpuMaterials.fillGaps(THREE);
            const renderer = WebGpu.renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
            renderer.init().then(function () {
                /* Without WebGPU Three.js would imitate it with WebGL; our own WebGL picture is the better one. */
                if (!renderer.backend.isWebGPUBackend) {
                    backToWebGl("not offered by this browser"); return;
                }
                const script = doc.createElement("script");
                script.src = /** @type {RegExpExecArray} */ (/src="([^"]+)"/.exec(tag))[1];
                doc.body.appendChild(script);
            }, backToWebGl);
        }
    };
    InselAdventure.WebGpu = WebGpu;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = WebGpu;
    }
})(typeof window !== "undefined" ? window : globalThis);
