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
        /* A phone ends a page that takes too much memory. So there, on the simplest graphics and after
           such an end (load-guard.js) the photographs of ground, rock and wood have scans pixels along
           an edge and the pictures in the models at most models; else full, and as they are in the file.
           settled: so many seconds after loading it has gone well. */
        memory: { scans: 512, models: 1024, full: 1024, settled: 20 },
        /* Standard mapping button numbers: start is the menu button,
           the pad walks like the left stick, four are A, B, X and Y (data/four-buttons.js),
           more is the left stick pressed and stands for the button with the three dots, map is Select (View),
           pageBack and pageOn are the shoulders: in the dialog they turn its pages,
           tabBack and tabOn the triggers: there they turn the pages within a page,
           run is the left trigger while one plays. */
        pad: { four: { a: 0, b: 1, x: 2, y: 3 }, map: 8, start: 9, more: 10, pageBack: 4, pageOn: 5, tabBack: 6, tabOn: 7, run: 6, up: 12, down: 13, left: 14, right: 15 },
        /* The joystick on the screen: the finger this far from its middle (1: at its rim) runs, and back within walks it walks again. */
        joystick: { runs: 1.18, walks: 1.02 },
        /* The pages of the one dialog, as round buttons at its edge from top to bottom: icon is a drawing of
           LeatherIcons, key an action of the key bindings that opens the page; inGame: not on the start screen;
           visit: only there while it is open. Titles: dialog-case.js. */
        pages: [
            { dialog: "storage", icon: "storage", inGame: true, visit: true },
            { dialog: "inventory", icon: "inventory", key: "inventory", inGame: true },
            { dialog: "build", icon: "build", key: "build", inGame: true },
            { dialog: "logbook", icon: "logbook", key: "logbook", inGame: true },
            { dialog: "map", icon: "map", key: "map", inGame: true },
            { dialog: "settings", icon: "settings" },
            { dialog: "help", icon: "help" }
        ],
        /* Hurt, cold and heat at the left and right screen edges only:
           widthVmin is how far the glow reaches in, in percent of the
           smaller screen side; strength is its opacity at the very
           edge, 0 to 1; fadeSeconds is how fast it fades out. The
           glow pulses like a heartbeat while it is on: pulseSeconds
           is one double beat with its pause, pulseDepth is the share
           of the strength it dips by between beats, 0 to 1, and
           pulseSecond is the second beat's strength as a share of
           the first, firstBeat and secondBeat are where the beats
           fall in the cycle, 0 to 1, and beatWidth is how wide one
           beat is, in the same share of the cycle. Hurt alone does
           not beat: it simply rises and falls, one plain wave every
           hurtPulseSeconds seconds. */
        edgeGlow: { widthVmin: 7, strength: 0.85, fadeSeconds: 0.22,
            pulseSeconds: 1.1, pulseDepth: 0.45, pulseSecond: 0.75, hurtPulseSeconds: 0.9,
            firstBeat: 0.1, secondBeat: 0.34, beatWidth: 0.07,
            millisPerSecond: 1000 },
        /* Loose stones, the finest first: each triangle of the model is split so many times
           over (split), up to a distance of so many times the stone's own size (until). Then
           a corner is off by less than a pixel. Beyond the last one follows the shape key "far". */
        stones: [{ split: 2, until: 24 }, { split: 1, until: 90 }],
        /* Drawn with fewer points than the screen has (share of its width) a picture is
           soft by itself: from there down the distance is not softened on top (softUntil),
           and fine detail is brought out more, from sharpen[0] at full size to sharpen[1]
           at half the width. */
        enlarged: { softUntil: 0.75, sharpen: [0.45, 1.1] }
    };
})(typeof window !== "undefined" ? window : globalThis);
