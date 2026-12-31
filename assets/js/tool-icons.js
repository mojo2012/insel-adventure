/**
 * Insel Adventure - the pictures of the tools and weapons.
 *
 * Every tool has a silhouette of its own that still reads at 26 pixels: the
 * part that does the work is drawn too large, everything has the same ink
 * outline, and tools that resemble each other (shovel and trowel, knife and
 * machete, sickle and scythe, the saws) differ in posture and shape. They are
 * drawings of the field book: sepia ink, hatching and thin, dull washes.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const WOOD = "#8a5a33", PALE = "#b58a58", STEEL = "#aeb0a4", DARK = "#74756c", EDGE = "#efe5c9", INK = "#33241a", RUST = "#9b4a30";

    /** A shape with the ink outline of the group. */
    function shape(d, fill) {
        return '<path d="' + d + '" fill="' + fill + '"/>';
    }
    /** A line without outline: grain, gleam, edge. */
    function line(d, color, width) {
        return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + (width || 1.6) + '"/>';
    }
    /** A line with outline: shafts and wires. */
    function bar(d, color, width) {
        return line(d, INK, width + 3.4) + line(d, color, width);
    }
    /** Pen strokes on the side away from the light. */
    function hatch(d) {
        return '<path d="' + d + '" fill="none" stroke-width="1" stroke-opacity=".62"/>';
    }
    function icon(body, turn) {
        return '<svg width="30" height="30" viewBox="-2 -2 52 52"><g stroke="' + INK + '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"' +
      (turn ? ' transform="translate(2.4 2.4) scale(.9) rotate(' + turn + ' 24 24)"' : "") + ">" + body + "</g></svg>";
    }

    InselAdventure.ToolIcons = {
        hand: icon(
            shape("M15 45C14 38 6 33 4 27c-1-4 4-5 6-2l4 5V11c0-4 6-4 6 0V6c0-4 6-4 6 0v4c0-4 6-4 6 0v5c0-4 6-4 6 0v16c0 6-3 8-4 14z", "#cfa27a") +
      line("M20 11v12M26 10v13M32 15v9", INK, 1.5) + line("M18 33c5-3 11-3 15 0", "#8f6240", 1.6) +
      hatch("M29 40l5-9M25 42l4-7M33 38l3-6")),
        axe: icon(
            shape("M23 1h6c0 14-1 24 2 36l3 8c-3 3-7 3-9 0-2-10-2-28-2-44z", WOOD) + line("M26 25c0 6 1 11 3 17", PALE, 1.6) +
      shape("M34 5v14H22C16 19 11 23 6 30-1 21-1 8 6-1 11 3 16 5 22 5z", STEEL) + shape("M34 5h5v14h-5z", DARK) +
      shape("M6-1C-1 8-1 21 6 30l3-4C4 18 4 10 9.5 1.5z", EDGE) + line("M23 8.5v7", DARK, 2) +
      hatch("M13 14l-4 9M17 12l-5 13M21 12l-4 7M30 11l-2 7M33 11l-2 7"), 14),
        shovel: icon(
            bar("M24 10v16", WOOD, 4) + shape("M12-1h24v4c0 5-5 9-12 9S12 8 12 3zM17 3c0 3 3 4.5 7 4.5S31 6 31 3z", PALE).replace("/>", ' fill-rule="evenodd"/>') +
      shape("M9 22h10l2-3h6l2 3h10v11c0 7-8 12-15 16C17 45 9 40 9 33z", STEEL) + line("M24 22v14", DARK, 3) + line("M13 26v7c0 4 3 6.5 6 8.5", EDGE, 2.4) +
      line("M10 23.5h8M30 23.5h8", INK, 2.4) +
      hatch("M34 27l-7 7M36 30l-9 9M36 34l-9 8M33 40l-6 4"), 28),
        hammer: icon(
            shape("M21 16h6v29h-6z", WOOD) + line("M24 21v21", PALE, 1.4) +
      shape("M5 4h38v15H5z", STEEL) + shape("M5 4h7v15H5zM36 4h7v15h-7z", DARK) + line("M14.5 7h19", EDGE, 2) +
      hatch("M17 17l5-6M22 17l5-6M27 17l5-6M32 17l3-4M7 17l3-5"), -16),
        pickaxe: icon(
            shape("M21 9h6v37h-6z", WOOD) + line("M24 17v26", PALE, 1.4) +
      shape("M-1 25C5 11 14 3 24 3s19 8 25 22C42 17 34 13 24 13S6 17-1 25z", STEEL) + shape("M19 1h10v15H19z", DARK) +
      line("M4 16C9 9 13 6.500 17 6M31 6c4 .5 8 3 13 10", EDGE, 2) + hatch("M9 16l5-6M13 14l4-6M33 14l-1-6M38 16l-3-7M42 19l-4-7"), 20),
        rod: icon(
            bar("M5 45C16 34 28 20 33 4", PALE, 2.6) + bar("M5 45l8-9", WOOD, 4.6) + shape("M20 38a5.5 5.5 0 1 1-11-1 5.5 5.5 0 0 1 11 1z", STEEL) +
      line("M33 4c5 5 6 9 6 15", INK, 1.5) + shape("M44 23a5 5 0 1 1-10 0 5 5 0 0 1 10 0z", EDGE) + shape("M34 23a5 5 0 0 1 10 0z", RUST) +
      line("M39 28v10c0 7-9 7-9 0l3 2", INK, 2.2)),
        knife: icon(
            shape("M20 25L34 4c5 4 6 13-3 26z", STEEL) + line("M35 8c2 6 0 12-5 19", EDGE, 2.2) +
      shape("M15 21l17 10-2.5 4.5-17-10z", DARK) + shape("M17 27l10 6-7 11c-2 3-12-2-10-6z", "#654022") + line("M18.5 33.500h.1M16 38h.1", PALE, 2.6) +
      hatch("M28 24l5-7M31 26l5-8M33 28l4-7")),
        saw: icon(
            shape("M2 17L30 11v20l-3 4-3-5-3 5.5-3-5.5-3 5-3-5.5-3 5-3-5.500L4 28z", STEEL) + line("M5 19l23-5", EDGE, 2) +
      shape("M29 9c6-3 17-2 17 4 0 4-3 5-3 9s4 6 3 11c-1 6-13 5-17 1zM35 16c-2 3-2 8 0 12 5 2 5-2 3-6 0-3 1-6-3-6z", WOOD) +
      hatch("M8 26l4-5M13 27l5-7M19 28l5-8M25 28l4-6")),
        bow: icon(
            line("M8 14L18 30 34 40", INK, 1.6) + bar("M8 14C10 2 40 1 45 5 47 9 46 38 34 40", WOOD, 3.6) + bar("M17 31L33 15", PALE, 2) +
      shape("M40 8l-3 11-8-8z", STEEL) + shape("M18 30l-3 8-9 4 4-9z", RUST)),
        spear: icon(
            bar("M4 44L30 18", WOOD, 3) + shape("M25 23c-1-10 6-17 20-20-3 14-10 21-20 20z", STEEL) + line("M28 20L40 8", DARK, 2) +
      line("M21 21l6 6M18 24l6 6", INK, 5) + line("M21 21l6 6M18 24l6 6", "#d8c698", 2.2) +
      hatch("M33 20l3-6M37 17l3-7M29 22l2-4")),
        sickle: icon(
            shape("M16 32C2 22 6 3 24 2c14-1 22 10 21 23-3-10-10-15-19-14-9 0-12 9-5 17z", STEEL) + line("M43 18C40 10 33 6 25 7c-10 0-14 10-9 18", EDGE, 2.2) +
      shape("M15 28l8 5-6 11c-2 4-11 0-9-5z", WOOD) + line("M13.5 32.500l7 4", PALE, 2) +
      hatch("M16 21l-4-3M15 16l-5-3M18 11l-4-5M24 9l-1-5")),
        trowel: icon(
            shape("M23 17l8 8C31 37 18 45 3 45 3 30 11 17 23 17z", STEEL) + line("M7 41L24 24", DARK, 2.2) + line("M6 37c1-8 6-15 14-17", EDGE, 1.8) +
      bar("M26 22c5-1 1-7 6-8", DARK, 2.6) + shape("M29 13L38 3c3-3 10 4 7 7L35 19z", RUST) + line("M35 12l5-5", "#c98a6c", 1.8) +
      hatch("M14 38l3-7M19 36l3-8M24 32l2-6")),
        machete: icon(
            shape("M20 33C19 22 17 12 19 0c10 2 15 9 14 17-1 6-4 9-5 16z", STEEL) + line("M31 9c2 9-3 13-5 21", EDGE, 2.4) + line("M22 26c-1-8-1.5-13-1-19", DARK, 1.5) +
      shape("M16 32h16v4H16z", DARK) + shape("M19 36h10l2 9c2 4-10 5-11 1z", "#3c2a1c") + line("M24 39.5v.1M25 43.5v.1", PALE, 2.4) +
      hatch("M23 28l5-5M24 23l6-6M25 18l6-7"), -38),
        bandsaw: icon(
            shape("M31 3h13v42H31v-6h6V9h-6z", WOOD) + shape("M32 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM32 36a10 10 0 1 1-20 0 10 10 0 0 1 20 0z", STEEL) +
      shape("M25 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM25 36a3 3 0 1 1-6 0 3 3 0 0 1 6 0z", DARK) +
      shape("M13 10v28h-4l-6-3 6-2-6-3 6-2-6-3 6-2-6-3 6-2-6-3 6-2V10z", EDGE) +
      hatch("M39 8l4-3M39 16l4-3M39 24l4-3M39 32l4-3M39 40l4-3")),
        hoe: icon(
            bar("M41 45L20 8", WOOD, 3.4) + bar("M21 9C19 4 13 4 11 10", DARK, 3) + shape("M6 9h13l3 20H1z", STEEL) + line("M4 26.500h15", EDGE, 2.4) + line("M11.5 12v8", DARK, 1.8) +
      hatch("M7 23l4-8M11 23l4-8M15 23l2-5")),
        scythe: icon(
            bar("M39 6C32 18 38 30 29 45", WOOD, 3.2) + bar("M35 21h-8M34 33h-8", PALE, 2.6) +
      shape("M43 3L39 12C25 9 12 12 2 25 4 10 20 0 43 3z", STEEL) + line("M37 10.500C24 7.5 13 11 6 19", EDGE, 2) +
      hatch("M34 9l2-5M28 9l2-6M22 10l2-6M16 13l1-6")),
        net: icon(
            bar("M4 45L20 27", WOOD, 3.4) + '<path d="M18 13c-4 14 2 30 13 32 10-3 15-18 15-32z" fill="#efe5c9" fill-opacity=".75"/>' +
      line("M20 24h24M22 32h20M26 40h12M25 16c0 12 2 21 6 28M38 16c0 12-2 21-6 28M31.5 17v27", "#7c6a48", 1.5) +
      '<ellipse cx="32" cy="13" rx="14" ry="8" fill="none" stroke="' + INK + '" stroke-width="6"/><ellipse cx="32" cy="13" rx="14" ry="8" fill="none" stroke="' + PALE + '" stroke-width="2.6"/>'),
        torch: icon(
            shape("M20 27h9l-3 19h-4z", WOOD) + shape("M24 1c1 6 12 11 11 20-1 6-5 9-11 9s-11-3-11-9c0-5 4-7 5-11 2 2 3 4 3 6 3-4 4-9 3-15z", "#c8702c") +
      '<path d="M24 13c1 4 6 6 5 10-1 3-3 4-5 4s-5-1-5-4 4-5 5-10z" fill="#e9c56a" stroke="none"/>' + shape("M17 27h15l-2 6H19z", "#54412f")),
        arrow: icon(
            bar("M8 40L36 12", PALE, 2.4) + shape("M45 3l-4 15-11-11z", STEEL) + shape("M15 33l1 7-8 7-1-6-6-1 7-8z", RUST) + line("M7 41l7-7", INK, 1.6))
    };

    /** A drawing on leather: cream with a dark edge, like the letters on the ring of the map. */
    function onLeather(/** @type {string} */ body, /** @type {string} */ marks, /** @type {number} */ turn = 0) {
        return '<svg class="onLeather" viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(' + turn + ' 24 24)"><g class="edge">' + body + '</g><g class="body">' + body + '</g><path class="marks" d="' + marks + '"/></g></svg>';
    }
    /** The hammer leans, degrees. */
    const TILT = 32;
    /** The same for what is only a line; body: shapes that go with it. */
    function lineOnLeather(/** @type {string} */ line, /** @type {string} */ body = "") {
        return '<svg class="onLeather" viewBox="0 0 48 48" aria-hidden="true"><path class="under" d="' + line + '"/><path class="line" d="' + line + '"/><g class="edge">' + body + '</g><g class="body">' + body + "</g></svg>";
    }
    /** The round buttons: build, inventory, logbook, settings, and what the four buttons do (kinds and commands of four-buttons.js). */
    InselAdventure.LeatherIcons = {
        build: onLeather('<path d="M8 8h32v13H8z"/><path d="M20 21h8v23h-8z"/>', "M15 8v13M33 8v13M21 32h6M21 38h6", TILT),
        inventory: onLeather('<path d="M19 11V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4h-3V8h-4v3z"/><path d="M12 28v14H9a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4zM36 28v14h3a4 4 0 0 0 4-4v-6a4 4 0 0 0-4-4z"/><path d="M13 21a11 11 0 0 1 22 0v20a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3z"/>', "M13 23c5 5 17 5 22 0M24 24v6M18 43v-8h12v8"),
        logbook: onLeather('<path d="M11 7h26v31H13c-1.5 0-1.5 3 0 3h24v2H13c-5 0-5-3-5-5V10c0-2 1-3 3-3z"/>', "M14 7v31M20 15h11M20 21h11M20 27h7"),
        action: onLeather('<path d="M15 27V12c0-4 5-4 5 0v-3c0-4 5-4 5 0v2c0-4 5-4 5 0v4c0-3.5 5-3.5 5 0v14c0 9-4 14-11 14-6 0-9-3-12-9L7 25c-1.5-4 3-5.5 5-2z"/>', "M20 12v11M25 11v12M30 14v9M19 32c3-2 7-2 10 0"),
        settings: onLeather('<path fill-rule="evenodd" d="M20.5 5h7l1 5 4 2 5-1.5 3.5 6-4 3.500v4l4 3.5-3.5 6-5-1.5-4 2-1 5h-7l-1-5-4-2-5 1.5-3.5-6 4-3.500v-4l-4-3.5 3.5-6 5 1.5 4-2zM24 16a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/>', "M24 13a9 9 0 0 1 9 9"),
        axe: onLeather('<path d="M29 7l5 4-19 33-6-4z"/><path d="M22 7c7-4 14-2 21 5 0 7-2 12-7 16-3-5-7-7-13-8l5-9z"/>', "M13 36l5 3"),
        pick: onLeather('<path d="M27 13l5 4-18 27-6-4z"/><path d="M11 8c13-3 26 5 31 20-7-9-15-14-23-15-4 0-7-2-8-5z"/>', "M12 36l5 3"),
        shovel: onLeather('<path d="M21 5h6v23h-6z"/><path d="M15 4h18v5H15z"/><path d="M13 25h22v8c0 6-6 10-11 12-5-2-11-6-11-12z"/>', "M24 30v8"),
        sickle: onLeather('<path d="M14 30C4 18 14 4 28 5c10 1 15 9 14 18-4-7-9-11-16-10-7 1-9 8-5 14z"/><path d="M13 27l8 5-6 11c-2 3-9 0-8-4z"/>', "M11 35l6 4"),
        drop: onLeather('<path d="M24 4c7 10 13 16 13 25a13 13 0 0 1-26 0C11 20 17 14 24 4z"/>', "M17 29c0 5 3 8 7 8"),
        moon: onLeather('<path d="M30 5a20 20 0 1 0 13 29A17 17 0 0 1 30 5z"/>', "M14 24h.1M20 34h.1"),
        torch: onLeather('<path d="M19 25h10l-3 20h-4z"/><path d="M24 3c2 6 9 9 7 16-1 3-4 4-7 4s-7-2-7-6 4-5 4-8 2-3 3-6z"/>', "M20 30h8"),
        eat: onLeather('<path d="M24 14c-9-6-17 0-15 11 2 10 8 17 15 13 7 4 13-3 15-13 2-11-6-17-15-11z"/><path d="M24 12c0-5 3-8 7-8 0 5-3 8-7 8z"/>', "M15 22c0-3 2-5 4-5"),
        part: onLeather('<path d="M6 26h16v15H6zM26 26h16v15H26zM16 8h16v15H16z"/>', "M10 33h8M30 33h8M20 15h8"),
        more: onLeather('<circle cx="10" cy="24" r="5"/><circle cx="24" cy="24" r="5"/><circle cx="38" cy="24" r="5"/>', ""),
        collect: lineOnLeather("M12 23C12 5 36 5 36 23", '<path d="M6 21h36l-5 21H11z"/>'),
        run: lineOnLeather("M10 12l12 12-12 12M26 12l12 12-12 12"),
        jump: lineOnLeather("M12 25L24 13l12 12M13 38h22"),
        duck: lineOnLeather("M12 14l12 12 12-12M13 38h22"),
        rise: lineOnLeather("M14 21L24 10l10 11M24 12v16M8 38c4-5 7-5 11 0s7 5 11 0 7-5 10 0"),
        dive: lineOnLeather("M8 11c4-5 7-5 11 0s7 5 11 0 7-5 10 0M24 20v19M14 29l10 11 10-11"),
        slide: lineOnLeather("M12 6v36M27 8v24M18 24l9 9 9-9M22 42h14"),
        turn: lineOnLeather("M37 25a13 13 0 1 1-4-10M34 6v10H24"),
        map: lineOnLeather("M7 12l11-4 12 4 11-4v28l-11 4-12-4-11 4zM18 8v28M30 12v28"),
        help: lineOnLeather("M15 17c0-12 18-12 18 0 0 7-9 7-9 14M24 40v.5"),
        storage: onLeather('<path d="M7 6h34v35H7z"/><path d="M10 40h6v5h-6zM32 40h6v5h-6z"/>', "M24 6v35M20 22v5M28 22v5M7 11h34"),
        done: lineOnLeather("M9 25l10 10 20-22"),
        cancel: lineOnLeather("M13 13l22 22M35 13L13 35"),
        search: lineOnLeather("M20 9a11 11 0 1 0 .1 0M28 29l11 11"),
        arrow: lineOnLeather("M9 39L36 12M23 11h14v14"),
        hook: lineOnLeather("M30 6v24a9 9 0 0 1-18 0v-4l6 5"),
        rest: lineOnLeather("M16 8v18h16M32 26v14M16 26v14"),
        choice: lineOnLeather("M10 13h28M10 24h28M10 35h18")
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ToolIcons;
    }
})(typeof window !== "undefined" ? window : globalThis);
