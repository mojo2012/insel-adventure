"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = require("./page-source.js").html;
const css = fs.readFileSync(
    path.join(__dirname, "../assets/css/fieldbook.css"), "utf8");
const fonts = fs.readFileSync(
    path.join(__dirname, "../assets/css/fonts.css"), "utf8");
const app = require("./app-source.js").appSource;

test("the loading screen comes first, the menu only when the island is ready", () => {
    assert.match(html, /<div class="overlay open" id="loadingOverlay"/);
    assert.match(html, /id="loadBar"[^>]*|role="progressbar"/);
    assert.match(html, /<div class="overlay" id="menuOverlay">/);
    assert.doesNotMatch(html, /id="btnStart"[^>]*disabled/);
    const finish = app.slice(app.indexOf("requestAnimationFrame(frame);"));
    assert.ok(finish.indexOf('loadStep(100, "Bereit!")') <
    finish.indexOf('$("menuOverlay").classList.add("open")'));
    assert.match(app, /function startGame\(\) \{\s*if \(!stage\.ready\) \{\s*return;/);
});

test("the bar moves at real generation steps, in order", () => {
    const steps = [...app.matchAll(/await loadStep\((\d+),/g)]
        .map((m) => Number(m[1]));
    assert.ok(steps.length >= 12, "enough steps: " + steps.length);
    // The restart steps (55, 100) sit between the boot steps in file order.
    const bootSteps = steps.filter((pct, i) =>
        !(pct === 55 || (pct === 100 && steps[i - 1] === 55)));
    for (let i = 1; i < bootSteps.length; i++) {
        assert.ok(bootSteps[i] >= bootSteps[i - 1],
            "monotonic: " + bootSteps.join(","));
    }
    assert.equal(steps[steps.length - 1], 100);
    assert.match(app, /async function boot\(\)/);
});

test("restarting shows the loading screen too", () => {
    assert.match(app, /async function confirmRestart\(\)/);
    assert.match(app, /showLoading\(35, "Neue Insel wird aufgebaut …"\)/);
    assert.ok((app.match(/showLoading\(8,/g) || []).length >= 2,
        "every reload path shows the bar");
});

test("step, bar and percent keep fixed rows, so the bar never shifts", () => {
    // One fixed row each: a wrapping label, the handwriting swapping in
    // for its fallback, or a wider percent number cannot move the bar.
    assert.match(css, /\.loadWork \{[^}]*display: grid;[^}]*grid-template-rows: calc\(1\.15 \* max\(20px, 1\.75em\)\) 1\.5em calc\(1\.4 \* max\(16px, 1\.05em\)\);/);
    assert.match(css, /#loadStep \{[^}]*height: 100%;[^}]*white-space: nowrap;/);
    assert.doesNotMatch(css, /#loadStep \{[^}]*max-width: 14em/);
    assert.match(css, /\.loadBar \{ position: relative; width: 100%; min-width: 0; max-width: 100%; height: 100%; \}/);
    assert.match(css, /#loadPct \{[^}]*height: 100%;[^}]*min-width: 5ch;[^}]*white-space: nowrap;[^}]*tabular-nums;/);
    // The swap itself is declared, and the paper under the bar is
    // fetched before first paint instead of flickering in late.
    assert.equal((fonts.match(/font-display: swap;/g) || []).length, 4);
    for (const paper of ["planks", "map", "map-wear"]) {
        assert.match(html, new RegExp(
            '<link rel="preload" as="image" href="assets/ui/' + paper + '\\.webp"'));
    }
});

test("the bar keeps one fixed width, whatever the step label says", () => {
    // Regression: the implicit grid column sized itself to the longest
    // step label (max-content, nowrap), so the bar stretched and shrank
    // with the text above it. The column is the fixed container width
    // in every viewport; the label may write past the bar.
    assert.match(css, /\.loadWork \{[^}]*width: 18\.5em;[^}]*grid-template-columns: minmax\(0, 1fr\);/);
    assert.match(css, /\.loadWork > \* \{ min-width: 0; \}/);
    assert.match(css, /\.loadBar \{[^}]*width: 100%;[^}]*max-width: 100%;/);
    // Upright phones only widen the fixed container, same fixed column.
    assert.match(css, /\.loadMap \{ width: min\(1000px, [^}]*aspect-ratio: 3 \/ 2; \}/, "3:2 in a window");
    assert.doesNotMatch(css, /\.loadWork \{[^}]*grid-template-columns: auto/);
});
