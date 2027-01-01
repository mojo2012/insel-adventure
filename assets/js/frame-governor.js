/**
 * Insel Adventure - keeps the picture at 60 frames per second.
 *
 * Fed with real frame times, it first draws fewer pixels and only when that is
 * used up asks for a simpler level of detail. When there has been enough time
 * for a while it carefully goes back up. Pure logic.
 *
 * Browsers show a picture only when the screen refreshes: a machine that needs
 * 18 ms runs at exactly 30 frames, not at 55, and stays there until it is back
 * under 16.7 ms. So nothing may be concluded from a step that changed nothing,
 * only from having tried them all.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const SCALES = [1, 0.9, 0.8, 0.72, 0.64];
    const WINDOW = 1.0;        // seconds that make one measurement
    const SLOW = 1 / 54;       // slower than this on average: too slow
    const SMOOTH = 1 / 57.5;   // faster than this: a step up may be tried
    const LOW_PIXELS = 1.2e6;  // drawn on the simplest level
    const FEW_PIXELS = 0.9e6;  // small screens are drawn in full
    const UPSCALE = 0.77;      // 60 % of the pixels
    const LEAST = 0.5;
    const PIXELS = 3e6;        // more are not drawn, however fine the screen is

    class FrameGovernor {
        constructor() {
            /** @type {number} */ this.mean;
            /** @type {number} */ this.before;
            /** @type {number} */ this.frames;
            /** @type {number} */ this.time;
            /** @type {number} */ this.slow;
            this.step = 0;
            this.patience = 12;    // smooth seconds before a step up; doubles when it was too early
            this.reset();
            this.sinceUp = 1e9;
            this.before = 0;       // frame time before the first step down
            this.capped = false;   // the screen itself is this slow, nothing helps
            this.lowered = 0;      // levels given up without knowing yet whether that helps
        }
        /** Pixels drawn per CSS pixel on a screen of this density. */
        static pixelRatio(density, width, height) {
            const { LightEdition } = InselAdventure, most = LightEdition ? LightEdition.amounts(false).pixels : 0;
            return Math.min(density || 1, most || 1.6, Math.max(1, Math.sqrt(PIXELS / Math.max(1, width * height))));
        }
        /**
         * Width of the drawn picture as a share of the screen's, enlarged by
         * upscale.js. pixels: of the screen, scale: what the machine manages.
         */
        static share(level, pixels, scale) {
            if (pixels < FEW_PIXELS) {
                return 1;
            }   // nothing to spare
            const wanted = level === "high" ? 1 : level === "medium" ? UPSCALE : Math.min(UPSCALE, Math.max(0.6, Math.sqrt(LOW_PIXELS / pixels)));
            /* A large screen without fine points has more than PIXELS of its own, which pixelRatio() cannot change. */
            return Math.max(LEAST, wanted * Math.min(1, Math.sqrt(PIXELS / pixels)) * scale);
        }
        get scale() {
            return SCALES[this.step];
        }
        /** There is no simpler level left: be content with how it runs now. */
        settle() {
            this.capped = true; this.lowered = 0; this.before = this.mean;
        }
        reset() {
            this.time = 0; this.frames = 0; this.slow = 0; this.smooth = 0;
        }
        /**
         * Seconds of the last frame; returns what has to change: "scale", "level"
         * (one down), "restore" (one up again, it did not help) or null.
         */
        add(seconds) {
            if (!(seconds > 0) || seconds > 0.25) {
                this.time = this.frames = 0; return null;
            }   // hidden tab, loading
            this.time += seconds; this.frames++; this.sinceUp += seconds;
            if (this.time < WINDOW) {
                return null;
            }
            const mean = this.mean = this.time / this.frames;
            this.time = this.frames = 0;
            if (this.capped) {
                if (mean > this.before * 0.9 && mean < this.before * 1.15) {
                    return null;
                }
                this.capped = false;
            }
            if (mean <= SLOW) {
                this.slow = 0; this.lowered = 0;
                this.smooth = mean < SMOOTH ? this.smooth + WINDOW : 0;
                if (!this.step || this.smooth < this.patience) {
                    return null;
                }
                this.step--; this.smooth = 0; this.sinceUp = 0;
                return "scale";
            }
            this.smooth = 0;
            if (++this.slow < 2) {
                return null;
            }
            this.slow = 0;
            if (this.sinceUp < 8) {
                this.patience = Math.min(this.patience * 2, 240);
            }
            if (this.step < SCALES.length - 1) {
                if (!this.step && !this.lowered) {
                    this.before = mean;
                }
                /* Far too slow: no small steps. */
                this.step = Math.min(this.step + (mean > 1 / 45 ? 2 : 1), SCALES.length - 1);
                return "scale";
            }
            const helped = mean < this.before * 0.94;
            if (this.lowered && !helped) {
                /* Neither pixels nor scenery: the screen or a battery saver sets the pace. */
                this.capped = true; this.lowered = 0; this.step = 0;
                return "restore";
            }
            if (mean < 1 / 45) {
                return null;
            }
            /* Pixels that made no difference are given back, the scenery gets simpler. */
            if (!helped) {
                this.step = 0; this.lowered = 1;
            } else {
                this.before = mean;
            }
            return "level";
        }
    }
    InselAdventure.FrameGovernor = FrameGovernor;
})(typeof window !== "undefined" ? window : globalThis);
