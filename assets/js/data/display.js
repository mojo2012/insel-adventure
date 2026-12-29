/** Insel Adventure - data: the picture on a phone, always landscape. */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});
    data.display = {
        /* narrower: a screen at most this wide (CSS pixels) counts as a phone;
           quarter: the turn that makes portrait landscape, degrees. */
        phone: { narrower: 900, quarter: 90 }
    };
})(typeof window !== "undefined" ? window : globalThis);
