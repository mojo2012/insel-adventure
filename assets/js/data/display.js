/** Insel Adventure - data: the picture on a phone, always landscape, and the gamepad buttons. */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});
    data.display = {
        /* narrower: a screen at most this wide (CSS pixels) counts as a phone;
           quarter: the turn that makes portrait landscape, degrees. */
        phone: { narrower: 900, quarter: 90 },
        /* Standard mapping button numbers: start is the menu button,
           the pad walks like the left stick. */
        pad: { start: 9, up: 12, down: 13, left: 14, right: 15 }
    };
})(typeof window !== "undefined" ? window : globalThis);
