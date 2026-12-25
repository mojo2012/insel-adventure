/**
 * Insel Adventure - the shadow of the sun on WebGPU.
 *
 * Stands in for sun-shadow.js, which drives the shadow map of the WebGL
 * renderer directly. Here Three.js draws everything into the map each time it
 * is due: no shares, no enlarged player, no softer shadow under crowns yet.
 */
(function (global) {
  "use strict";
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  class WebGpuShadow {
    constructor(THREE, sun) {
      this.sun = sun; this.due = true; this.figure = null; this.mode = "whole";
      /** Where the light should be, as in SunShadow. */
      this.wanted = { position: new THREE.Vector3(0, 330, 0), target: new THREE.Vector3() };
      sun.shadow.autoUpdate = false;
    }
    /** Before every picture. */
    update() {
      if (!this.due) return;
      this.sun.position.copy(this.wanted.position); this.sun.target.position.copy(this.wanted.target);
      this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
      this.sun.shadow.needsUpdate = true;
    }
  }
  InselAdventure.WebGpuShadow = WebGpuShadow;
})(typeof window !== "undefined" ? window : globalThis);
