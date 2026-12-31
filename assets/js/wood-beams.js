/**
 * Insel Adventure - beams of sunlight between the trunks of a wood.
 *
 * The air under dense trees shines where the sun falls through the leaves. From
 * the camera to what a pixel shows, a few points are looked up in the shadow map
 * of the sun: how many of them are lit tells how bright the air is there. Drawn
 * with a sixteenth of the pixels and blurred, and only by day under trees; in the
 * open all the air is lit, which is the haze that atmosphere.js already draws.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.light)) {
        require("./data/light.js");
    }
    const BEAMS = InselAdventure.GameData.light.beams, DIGITS = 3;
    const FULL_SUN = 3;        // from this brightness of the sun on, beams are as strong as they get
    const HARDLY = 0.02;       // weaker ones are not drawn at all

    const float = (/** @type {number} */ n) => n.toFixed(DIGITS);

    /** The shader; viewPos: how atmosphere.js finds the place of a pixel. @param {string} viewPos @returns {string} */
    function fragment(viewPos) {
        return [
            "varying vec2 vUv; uniform sampler2DShadow tShadow; uniform mat4 uCamera; uniform mat4 uSunMatrix; uniform vec3 uSunDir; uniform float uCorner;",
            viewPos,
            "void main() {",
            "  vec3 p = viewPos(vUv);",
            "  float dist = length(p), way = min(dist, " + float(BEAMS.reach) + ");",
            "  vec3 ray = (uCamera * vec4(p / dist, 0.0)).xyz;",
            "  vec3 from = (uSunMatrix * vec4(uCamera[3].xyz, 1.0)).xyz, along = (uSunMatrix * vec4(ray * way, 0.0)).xyz;",
            "  /* Every pixel starts a little further on; the blur evens that out. */",
            "  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));",
            "  float light = 0.0;",
            "  for (int i = 0; i < " + BEAMS.steps + "; i++) {",
            "    float t = (float(i) + jitter) / " + float(BEAMS.steps) + ";",
            "    vec3 at = from + along * t;",
            "    float lit = texture(tShadow, at);",
            "    /* Beyond the map nothing is known, and its corner holds the enlarged player. */",
            "    float known = step(0.0, min(at.x, at.y)) * step(max(at.x, at.y), 1.0) * step(uCorner, max(at.x, at.y));",
            "    /* Clear close by, fading with the distance and above the damp air near the ground. */",
            "    light += lit * known * smoothstep(" + BEAMS.begins.map(float).join(", ") + ", t * way) * (1.0 - t * way / " + float(BEAMS.reach) + ") * exp(-max(ray.y * t * way, 0.0) / " + float(BEAMS.high) + ");",
            "  }",
            "  float towards = max(dot(ray, uSunDir), 0.0);",
            "  light *= way / " + float(BEAMS.reach * BEAMS.steps) + " * mix(" + float(BEAMS.aside) + ", 1.0, towards * towards);",
            "  gl_FragColor = vec4(clamp(light * " + float(BEAMS.gain) + ", 0.0, 1.0));",
            "}"].join("\n");
    }

    /**
     * How strong the beams are, from 0 to 1.
     * @param {number} canopy how dense the trees are here, 0 to 1
     * @param {number} night 0 by day, 1 at night
     * @param {number} beam what clouds leave of the sun, 0 to 1
     * @param {number} sun brightness of the sun
     * @returns {number}
     */
    function strength(canopy, night, beam, sun) {
        const s = canopy * (1 - night) * beam * Math.min(1, sun / FULL_SUN);
        return s < HARDLY ? 0 : Math.min(1, s);
    }

    InselAdventure.WoodBeams = { fragment: fragment, strength: strength };
})(typeof window !== "undefined" ? window : globalThis);
if (typeof module !== "undefined") {
    module.exports = globalThis.InselAdventure.WoodBeams;
}
