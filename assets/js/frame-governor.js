/**
 * Insel Adventure - keeps the picture at 60 frames per second.
 *
 * Fed with real frame times, it first draws fewer pixels, a little at a time,
 * and only when that is used up asks for a simpler level of detail. When there
 * has been enough time for a while it carefully goes back up. Pure logic.
 */
(function (global) {
  "use strict";
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var SCALES = [1, 0.9, 0.8, 0.72, 0.64];
  var WINDOW = 1.0;        // seconds that make one measurement
  var SLOW = 1 / 54;       // slower than this on average: too slow
  var SMOOTH = 1 / 57.5;   // faster than this: a step up may be tried

  class FrameGovernor {
    constructor() {
      this.step = 0;
      this.patience = 12;    // smooth seconds before a step up; doubles when it was too early
      this.reset();
      this.sinceUp = 1e9;
      this.before = 0;
      this.useless = false;
    }
    get scale() { return SCALES[this.step]; }
    reset() { this.time = 0; this.frames = 0; this.slow = 0; this.smooth = 0; }
    /** Seconds of the last frame; returns "scale", "level" or null for what has to change. */
    add(seconds) {
      if (!(seconds > 0) || seconds > 0.25) { this.time = this.frames = 0; return null; }   // hidden tab, loading
      this.time += seconds; this.frames++; this.sinceUp += seconds;
      if (this.time < WINDOW) return null;
      var mean = this.time / this.frames;
      this.time = this.frames = 0;
      if (mean <= SLOW) {
        this.slow = 0;
        this.smooth = mean < SMOOTH ? this.smooth + WINDOW : 0;
        if (!this.step || this.smooth < this.patience) return null;
        this.step--; this.smooth = 0; this.sinceUp = 0;
        return "scale";
      }
      this.smooth = 0;
      if (++this.slow < 2) return null;
      this.slow = 0;
      if (this.sinceUp < 8) this.patience = Math.min(this.patience * 2, 240);
      /* Two steps that changed nothing: the pixels are not what takes the time
         (or the screen itself runs slower), so give them back. */
      if (this.step === 2 && !this.useless && mean > this.before * 0.94) {
        this.step = 0; this.useless = true;
        return "scale";
      }
      if (!this.useless && this.step < SCALES.length - 1) {
        if (!this.step) this.before = mean;
        this.step++;
        return "scale";
      }
      /* Simpler scenery only when it is really slow: a screen or a battery
         saver that allows 30 frames must not cost the good picture. */
      if (mean < 1 / 45 || Math.abs(mean - 1 / 30) < 0.0006) return null;
      this.useless = false; this.before = mean;
      return "level";
    }
  }
  InselAdventure.FrameGovernor = FrameGovernor;
})(typeof window !== "undefined" ? window : globalThis);
