/**
 * Insel Adventure - all sounds, made in the browser.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(game) {
        var {
            S
        } = game;

        /* ================= Game state ================= */

        /* ================= Sound ================= */
        var AC = null, masterGain = null, weatherSound = null;
        function initAudio() {
            if (AC) {
                if (AC.resume) {
                    AC.resume();
                } return;
            }
            try {
                AC = new (window.AudioContext || window.webkitAudioContext)();
                masterGain = AC.createGain(); masterGain.gain.value = 0.5;
                masterGain.connect(AC.destination);
                /* Wave noise. */
                var len = AC.sampleRate * 3;
                var buf = AC.createBuffer(1, len, AC.sampleRate);
                var data = buf.getChannelData(0);
                var last = 0;
                for (var k = 0; k < len; k++) {
                    var w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; data[k] = last * 3.2;
                }
                var src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
                var lp = AC.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520;
                var wg = AC.createGain(); wg.gain.value = 0.16;
                var lfo = AC.createOscillator(); lfo.frequency.value = 0.09;
                var lfoG = AC.createGain(); lfoG.gain.value = 0.07;
                lfo.connect(lfoG); lfoG.connect(wg.gain);
                src.connect(lp); lp.connect(wg); wg.connect(masterGain);
                src.start(); lfo.start();
                /* Rain is bright noise, wind the same noise much lower. */
                var hiss = AC.createBuffer(1, len, AC.sampleRate), hissData = hiss.getChannelData(0);
                for (k = 0; k < len; k++) {
                    hissData[k] = (Math.random() * 2 - 1) * 0.5;
                }
                var hissSource = AC.createBufferSource(); hissSource.buffer = hiss; hissSource.loop = true;
                var high = AC.createBiquadFilter(); high.type = "highpass"; high.frequency.value = 750;
                var tone = AC.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 5200;
                var band = AC.createBiquadFilter(); band.type = "bandpass"; band.frequency.value = 330; band.Q.value = 0.8;
                var rainGain = AC.createGain(), windGain = AC.createGain(), gust = AC.createOscillator(), gustDepth = AC.createGain();
                rainGain.gain.value = windGain.gain.value = 0;
                gust.frequency.value = 0.16; gustDepth.gain.value = 130;
                gust.connect(gustDepth); gustDepth.connect(band.frequency);
                hissSource.connect(high); high.connect(tone); tone.connect(rainGain); rainGain.connect(masterGain);
                hissSource.connect(band); band.connect(windGain); windGain.connect(masterGain);
                hissSource.start(); gust.start();
                weatherSound = { rain: rainGain, tone: tone, wind: windGain };
            } catch (e) {
                AC = null;
            }
        }
        function tone(freq, dur, type, slideTo, vol) {
            if (!AC) {
                return;
            }
            var o = AC.createOscillator(), g = AC.createGain();
            o.type = type || "sine"; o.frequency.value = freq;
            if (slideTo) {
                o.frequency.exponentialRampToValueAtTime(slideTo, AC.currentTime + dur);
            }
            g.gain.setValueAtTime(vol || 0.22, AC.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
            o.connect(g); g.connect(masterGain);
            o.start(); o.stop(AC.currentTime + dur + 0.02);
        }
        function noiseBurst(dur, freq, vol) {
            if (!AC) {
                return;
            }
            var len = Math.floor(AC.sampleRate * dur);
            var buf = AC.createBuffer(1, len, AC.sampleRate);
            var d = buf.getChannelData(0);
            for (var k = 0; k < len; k++) {
                d[k] = (Math.random() * 2 - 1) * (1 - k / len);
            }
            var src = AC.createBufferSource(); src.buffer = buf;
            var f = AC.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
            var g = AC.createGain(); g.gain.value = vol || 0.3;
            src.connect(f); f.connect(g); g.connect(masterGain);
            src.start();
        }
        var sfx = {
            /** Rolling thunder after the delay the distance asks for. */
            thunder: function (delay, strength) {
                if (!AC || S.mode !== "playing") {
                    return;
                }
                var dur = 4.5, n = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0), low = 0;
                var rolls = [0, 0.35 + Math.random() * 0.4, 0.9 + Math.random() * 0.7, 1.9 + Math.random()];
                for (var i = 0; i < n; i++) {
                    var t = i / AC.sampleRate, e = 0;
                    for (var r = 0; r < rolls.length; r++) {
                        if (t > rolls[r]) {
                            e += Math.exp(-(t - rolls[r]) * (r ? 1.7 : 3.2)) * (1 - r * 0.18) * Math.min(1, (t - rolls[r]) * 30);
                        }
                    }
                    low += 0.045 * (Math.random() * 2 - 1 - low);
                    d[i] = low * e * 3.4 * Math.min(1, (dur - t) * 2);
                }
                var src = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter();
                src.buffer = buf; f.type = "lowpass"; f.frequency.value = 180 + strength * 900; g.gain.value = 0.35 + strength * 0.8;
                src.connect(f); f.connect(g); g.connect(masterGain);
                src.start(AC.currentTime + delay);
                /* Close by it cracks before it rolls. */
                if (strength > 0.95) {
                    setTimeout(function () {
                        noiseBurst(0.35, 2400, 0.55); noiseBurst(0.6, 700, 0.5);
                    }, delay * 1000);
                }
            },
            pickup: function () {
                tone(620, 0.14, "sine", 980, 0.22); noiseBurst(0.08, 1800, 0.10);
            },
            eat: function () {
                noiseBurst(0.16, 700, 0.28); setTimeout(function () {
                    noiseBurst(0.16, 600, 0.24);
                }, 170); tone(340, 0.2, "sine", 520, 0.12);
            },
            hammer: function () {
                noiseBurst(0.07, 1100, 0.20); tone(210, 0.07, "triangle", 130, 0.12);
            },
            build: function () {
                noiseBurst(0.22, 240, 0.5); tone(120, 0.3, "triangle", 70, 0.35); setTimeout(function () {
                    noiseBurst(0.18, 300, 0.4);
                }, 180);
            },
            jump: function () {
                tone(300, 0.18, "sine", 560, 0.10);
            },
            denied: function () {
                tone(190, 0.22, "square", 150, 0.08);
            },
            fanfare: function () {
                [523, 659, 784, 1047].forEach(function (f, idx) {
                    setTimeout(function () {
                        tone(f, 0.42, "triangle", null, 0.22);
                    }, idx * 150);
                });
            },
            chirp: function () {
                tone(2300 + Math.random() * 700, 0.12, "sine", 3100, 0.035);
            },
            chop: function () {
                noiseBurst(0.12, 900, 0.42); tone(140, 0.16, "triangle", 80, 0.32);
            },
            smash: function () {
                noiseBurst(0.2, 1500, 0.5); tone(220, 0.18, "square", 90, 0.18); setTimeout(function () {
                    noiseBurst(0.14, 700, 0.3);
                }, 90);
            },
            dig: function () {
                noiseBurst(0.28, 420, 0.38); tone(95, 0.22, "triangle", 60, 0.22);
            },
            plant: function () {
                tone(520, 0.18, "sine", 780, 0.18); noiseBurst(0.14, 600, 0.16);
            },
            fell: function () {
                noiseBurst(0.7, 240, 0.55); tone(90, 0.8, "triangle", 45, 0.4);
            },
            drink: function () {
                tone(420, 0.16, "sine", 300, 0.16); setTimeout(function () {
                    tone(480, 0.16, "sine", 320, 0.16);
                }, 150); setTimeout(function () {
                    tone(560, 0.2, "sine", 380, 0.14);
                }, 300);
            },
            croak: function (near, tone01) {
                /* Two or three rattling calls. */
                for (var call = 0; call < 2 + Math.round(tone01); call++) {
                    for (var k = 0; k < 5; k++) {
                        setTimeout(function () {
                            tone(230 + tone01 * 140, 0.035, "sawtooth", 170 + tone01 * 90, 0.07 * near * near);
                        }, call * 330 + k * 38);
                    }
                }
            },
            splash: function () {
                noiseBurst(0.3, 1200, 0.22); tone(500, 0.2, "sine", 760, 0.10);
            }
        };

        return {
            get AC() {
                return AC;
            }, get weatherSound() {
                return weatherSound;
            }, initAudio, tone, noiseBurst, sfx
        };
    }

    InselAdventure.GameSound = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.GameSound;
    }
})(typeof window !== "undefined" ? window : globalThis);
