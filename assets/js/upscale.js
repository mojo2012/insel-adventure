/**
 * Insel Adventure - enlarges the finished picture without the look of it.
 *
 * The island is drawn with fewer pixels than the screen has. Plain stretching
 * would blur every edge, so this shader looks which way an edge runs and reads
 * the picture along it, narrow across and long beside it (the idea of FSR 1),
 * then gives the finest detail some of its strength back. Every result stays
 * between the four pixels around it, so nothing rings or glows.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Expects a finished picture: graded, sRGB values between 0 and 1. */
    const FRAGMENT = [
        "varying vec2 vUv; uniform sampler2D tMap; uniform float uSharpen;",
        "ivec2 last;",
        "vec3 at(ivec2 p) { return texelFetch(tMap, clamp(p, ivec2(0), last), 0).rgb; }",
        "float light(vec3 c) { return c.g + 0.5 * (c.r + c.b); }",
        "/* Slope around one pixel from its neighbours, w: how much it counts. */",
        "void look(inout vec2 dir, inout float edge, float w, float up, float left, float mid, float right, float down) {",
        "  vec2 d = vec2(right - left, down - up);",
        "  vec2 most = max(vec2(abs(right - mid), abs(down - mid)), vec2(abs(mid - left), abs(mid - up)));",
        "  vec2 clear = clamp(abs(d) / max(most, 0.0001), 0.0, 1.0);",
        "  dir += d * w; edge += dot(clear * clear, vec2(w));",
        "}",
        "vec3 sum; float weights;",
        "void add(vec2 off, vec2 dir, vec2 stretch, float lobe, float reach, vec3 c) {",
        "  vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * stretch;",
        "  float d = min(dot(v, v), reach), b = 0.4 * d - 1.0, a = lobe * d - 1.0;",
        "  float w = (1.5625 * b * b - 0.5625) * a * a;",
        "  sum += c * w; weights += w;",
        "}",
        "void main() {",
        "  ivec2 size = textureSize(tMap, 0);",
        "  last = size - 1;",
        "  vec2 p = vUv * vec2(size) - 0.5, base = floor(p), s = p - base;",
        "  ivec2 o = ivec2(base);",
        "  /*   b c        ",
        "     e f g h      s is the place between f, g, j and k",
        "     i j k l      ",
        "       n o   */",
        "  vec3 b = at(o + ivec2(0, -1)), c = at(o + ivec2(1, -1));",
        "  vec3 e = at(o + ivec2(-1, 0)), f = at(o), g = at(o + ivec2(1, 0)), h = at(o + ivec2(2, 0));",
        "  vec3 i = at(o + ivec2(-1, 1)), j = at(o + ivec2(0, 1)), k = at(o + ivec2(1, 1)), l = at(o + ivec2(2, 1));",
        "  vec3 n = at(o + ivec2(0, 2)), q = at(o + ivec2(1, 2));",
        "  float lf = light(f), lg = light(g), lj = light(j), lk = light(k);",
        "  vec2 dir = vec2(0.0); float edge = 0.0;",
        "  look(dir, edge, (1.0 - s.x) * (1.0 - s.y), light(b), light(e), lf, lg, lj);",
        "  look(dir, edge, s.x * (1.0 - s.y), light(c), lf, lg, light(h), lk);",
        "  look(dir, edge, (1.0 - s.x) * s.y, lf, light(i), lj, lk, light(n));",
        "  look(dir, edge, s.x * s.y, lg, lj, lk, light(l), light(q));",
        "  float len = dot(dir, dir);",
        "  dir = len < 0.00003 ? vec2(1.0, 0.0) : dir * inversesqrt(len);",
        "  edge = edge * 0.5; edge *= edge;",
        "  float diagonal = 1.0 / max(abs(dir.x), abs(dir.y));",
        "  vec2 stretch = vec2(1.0 + (diagonal - 1.0) * edge, 1.0 - 0.5 * edge);",
        "  float lobe = 0.5 - 0.29 * edge, reach = 1.0 / lobe;",
        "  sum = vec3(0.0); weights = 0.0;",
        "  add(vec2(0, -1) - s, dir, stretch, lobe, reach, b); add(vec2(1, -1) - s, dir, stretch, lobe, reach, c);",
        "  add(vec2(-1, 0) - s, dir, stretch, lobe, reach, e); add(vec2(0, 0) - s, dir, stretch, lobe, reach, f);",
        "  add(vec2(1, 0) - s, dir, stretch, lobe, reach, g); add(vec2(2, 0) - s, dir, stretch, lobe, reach, h);",
        "  add(vec2(-1, 1) - s, dir, stretch, lobe, reach, i); add(vec2(0, 1) - s, dir, stretch, lobe, reach, j);",
        "  add(vec2(1, 1) - s, dir, stretch, lobe, reach, k); add(vec2(2, 1) - s, dir, stretch, lobe, reach, l);",
        "  add(vec2(0, 2) - s, dir, stretch, lobe, reach, n); add(vec2(1, 2) - s, dir, stretch, lobe, reach, q);",
        "  vec3 col = sum / weights, soft = (b + c + e + h + i + l + n + q) * 0.125;",
        "  /* What stands out from its surroundings may stand out a little more. */",
        "  col += (col - mix(soft, (f + g + j + k) * 0.25, 0.5)) * uSharpen;",
        "  gl_FragColor = vec4(clamp(col, min(min(f, g), min(j, k)), max(max(f, g), max(j, k))), 1.0);",
        "}"
    ].join("\n");

    /** How much a picture drawn with this share of the screen's width is softened in the distance (0-1). @param {number} share @returns {number} */
    function softness(share) {
        const { softUntil } = InselAdventure.GameData.display.enlarged;
        return Math.max(0, Math.min(1, (share - softUntil) / (1 - softUntil)));
    }
    /** How strongly its fine detail is brought out. @param {number} share @returns {number} */
    function sharpness(share) {
        const [least, most] = InselAdventure.GameData.display.enlarged.sharpen;
        return least + (most - least) * Math.max(0, Math.min(1, (1 - share) * 2));
    }

    InselAdventure.Upscale = { FRAGMENT: FRAGMENT, softness: softness, sharpness: sharpness };
})(typeof window !== "undefined" ? window : globalThis);
