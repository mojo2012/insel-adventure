/**
 * Insel Adventure - data: the menus with a gamepad (pad-menu.js): a light frame goes from button to button.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});
    data.padMenu = {
        /* Where the frame may go (CSS selector), by the name of the open dialog (dialog-desk.js). */
        dialogs: {
            inventory: "#invPanel", build: "#buildPanel", storage: "#storagePanel", choice: "#pitPanel", map: "#minimap", find: "#findCard",
            logbook: "#logPanel", help: "#helpPanel", settings: "#settingsPanel", restart: "#restartOverlay .card"
        },
        /* Without a dialog the first of these that is open; the loading screen lets nobody choose. */
        screens: ["#endOverlay.open .card", "#menuOverlay.open .card"],
        busy: "#loadingOverlay.open",
        /* What it stops at, and what it never begins with while there is something else. */
        stops: "button, input, textarea",
        last: ".dlgClose, .mapBtn.cross, [role=\"tab\"], input, textarea",
        /* The upper edge of a menu: left and right only lead there from within it. */
        edge: ".dlgClose, .mapBtn.cross, [role=\"tab\"]",
        /* Here it begins, the first one there is. */
        begins: [".buildCard.chosen", ".invSlot.selected", ".menuList .first"],
        /* On these the frame chooses at once, as a click would, and A then does what the button beside them does. */
        follows: [{ on: ".buildCard", act: "#btnBuildDo" }, { on: ".invSlot", act: "#invAction" }],
        /* The stick counts from stick on (0 to 1). Kept there the frame goes on after first seconds and then every again seconds. */
        stick: 0.5, first: 0.38, again: 0.11,
        /* How much further away something is that lies aside instead of straight ahead. */
        aside: 4,
        /* Pixels per second the right stick scrolls or moves the map, pixels the cross scrolls where there is nothing to choose; zoom: one step of LT and RT on the map. */
        scroll: 900, nudge: 70, zoom: 1.6
    };
})(typeof window !== "undefined" ? window : globalThis);
