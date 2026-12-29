/**
 * Insel Adventure - data: how the figure walks, jumps, falls, swims, crouches and slides downhill.
 *
 * What it costs in hunger and thirst is in data/needs.js, climbing in data/climbing.js, what grass and mud
 * do to the pace in tall-grass.js and soft-ground.js. Metres, seconds, metres per second. pace: share of the speed;
 * tires: stamina per second, of 100; slope: metres of rise per metre of way; rates: how quickly something follows, per second.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.movement = {
        /* Metres per second; who changes them makes the island smaller or larger. */
        speed: { walk: 6.0, sprint: 9.2 },
        gravity: 19,
        body: { radius: 0.42, head: 1.72 },     // half its width; free height a jump needs
        /* Values upright, crouched and lying; time: seconds from one to the next. noise, wind: what is heard and what the wind gets hold of. */
        stance: { pace: [1, 0.42, 0.17], height: [1.65, 1.12, 0.52], eye: [1.62, 1.10, 0.38], noise: [1, 0.5, 0.3], wind: [1, 0.6, 0.2], time: [0.40, 0.90],
            water: { crouched: 0.6, lying: 0.25 } },     // in deeper water one does not get down

        walk: {
            least: 0.05,         // of the joystick, less is standing still
            full: 0.92,          // pushed so far it means running
            /* Below this one cannot run; again: above it the warning may come once more. */
            sprint: { stamina: 16, thirst: 8, again: 42 },
            tired: { below: 18, pace: 0.62 }, thirsty: { below: 12, pace: 0.85 },
            wading: 0.58, aiming: 0.35,          // pace
            bush: 0.68,          // share of the pace that the thickest bush takes
            tires: { walking: 0.55, sprinting: 2.7, uphill: 0.85 },
            turns: 11,           // rate at which the figure turns to where it goes
            /* Standing still it turns after the camera: rate and most radians per second, upright, crouched and lying. */
            looks: { rate: 7, upright: 4.5, crouched: 3, lying: 1.8 },
            /* ahead: metres looked at; from here on it slows down, by so much for each metre of rise, to no less than least;
               wall: too steep to walk up. */
            uphill: { ahead: 3, from: 0.35, slower: 0.85, least: 0.18, wall: 1.55 },
            sea: 85,             // metres from the coast where the sea ends
            /* Metres down that are still walked, more is a fall: off a stone, off a crag, else. */
            steps: { stone: 0.3, crag: 0.65, ground: 1.35 },
            /* Metres per second up onto a stone and up and down the steps of a crag, there at least crag or so many times the speed. */
            climbs: { stone: 3.6, crag: 4.5, times: 1.8 }
        },

        /* up: speed at the start. stone: pace in the air above a stone, so that a jump ends on it. grabs: the hands reach for an
           edge from this speed upwards or less; pull: metres of an edge above the feet onto which a jump still carries, tires: once. */
        jump: { up: 6.4, stone: 0.12, grabs: 2.5, pull: { rise: [0.4, 1.35], tires: 3 } },

        /* Landing faster than from hurts: health for each metre per second more, at most. */
        fall: { from: 14, health: 2.6, most: 45 },

        swim: {
            depth: { begins: 1.32, ends: 1.18, wading: 0.25 },
            pace: { swimming: 0.42, diving: 0.38 }, tires: { swimming: 1.9, diving: 2.6 },
            feet: 0.95,          // metres below the surface
            /* Metres per second down, up, up by itself, and up without any breath; rate: how quickly. */
            dives: 1.75, rises: 2.05, floats: 0.38, gasps: 2.3, rate: 5,
            /* Water one can dive in; head: feet so far below the surface mean the head is under; bed: metres kept from it. */
            dive: { depth: 1.55, head: 1.28, bed: 0.35 },
            /* Breath per second, of 100: at the surface and on land; again: above it the warning may come once more; health lost without any. */
            breath: { surface: 34, land: 40, again: 40, health: 2.4 }
        },

        /* The ground on the way down. grip: hold of the soles, 0 to 1; rub: friction of a body sliding over it; hard: how much
           a tumble hurts, 1 is bare rock; wet: grip left in the rain. */
        grounds: {
            grass: { grip: 0.75, rub: 0.55, hard: 0.50, wet: 0.65 },
            forest: { grip: 0.78, rub: 0.62, hard: 0.42, wet: 0.80 },
            sand: { grip: 0.80, rub: 0.85, hard: 0.22, wet: 1.00 },
            mud: { grip: 0.35, rub: 0.32, hard: 0.20, wet: 0.85 },
            snow: { grip: 0.42, rub: 0.20, hard: 0.25, wet: 1.00 },
            earth: { grip: 0.70, rub: 0.60, hard: 0.55, wet: 0.70 },
            gravel: { grip: 0.50, rub: 0.55, hard: 0.80, wet: 0.95 },
            rock: { grip: 0.70, rub: 0.50, hard: 1.00, wet: 0.70 }
        },
        downhill: {
            steep: 0.4,          // gentler ways down are walked as ever
            brakes: 0.95,        // slope at which one leans back fully
            /* Who walks holds back by so much, up to this slope; who sprints is carried along. */
            walking: { pace: 0.32, to: 1.2 }, sprinting: { pace: 0.18, from: 0.3 },
            /* Speed at which the feet still keep up: at least, and with a perfect grip so much more, until this slope takes it all. */
            safe: { least: 3, grip: 9, to: 1.5 },
            /* Balance, 0 to 1, lost per second: at once when too fast, more for each time the safe speed; back per second while walking
               and standing; landing: lost by a jump down the slope; warns: from here on. */
            balance: { lost: 0.25, more: 1.5, back: 0.9, resting: 1.5, landing: 0.5, warns: 0.45 },
            /* Speed from which sliding turns into tumbling: less by slope, but between least and most. */
            tumble: { speed: 11, slope: 2, least: 7.5, most: 10 },
            /* pull: of the slope on a sliding body; air: drag; fastest; starts: share of the walking speed it begins with. */
            slide: { pull: 9.8, air: 0.02, fastest: 13, starts: 0.8 },
            /* Health per second of tumbling, more for each metre per second; none when slower than from. */
            hurts: { from: 0.5, always: 2, speed: 0.9 },
            /* Running into something: speed lost without harm; health times that speed squared, at most; sliding: share of it. again: seconds. */
            crash: { from: 3, health: 0.34, most: 60, sliding: 0.6, tumbles: 5, again: 0.35 },
            /* Slower than this for so many seconds the body lies still, sooner on something flat. */
            ends: { slow: 0.9, flat: 2.4, after: 0.2 },
            up: { slide: 0.75, tumble: 1.6 }     // seconds to get back on the feet
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
