/**
 * Insel Adventure - shows where the time of a picture goes (Shift + P or ?perf=1).
 *
 * A plate shows frames, processor time and what is drawn. The test leaves out
 * one part of the picture after the other and lists how much each one costs.
 * It waits for the graphics chip after every picture, so the times are real
 * even when the screen only refreshes 60 times a second.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    const SETTLE = 12, REBUILT = 150, FRAMES = 60, WARM = 60;   // pictures to wait after a change, and when shaders are built anew for it, pictures that count, wait at the start

    function median(values) {
        if (!values.length) {
            return 0;
        }
        const sorted = values.slice().sort(function (a, b) {
                return a - b;
            }), half = sorted.length >> 1;
        return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
    }
    const comma = InselAdventure.decimal;

    /**
     * Goes through the cases one after the other; the first is the full picture
     * and is measured again after every other one, since a chip changes its speed
     * while it works. Pure logic.
     */
    class PerfTest {
        constructor(cases) {
            this.order = [0];
            for (let i = 1; i < cases.length; i++) {
                this.order.push(i, 0);
            }
            this.cases = cases; this.at = 0; this.count = 0; this.runs = [];
            this.total = []; this.cpu = [];
        }
        get done() {
            return this.at >= this.order.length;
        }
        get current() {
            return this.done ? null : this.cases[this.order[this.at]];
        }
        /** Does this case, or the one before, need other shaders? */
        rebuilt() {
            return [this.at, this.at - 1].some((at) => !!(this.cases[this.order[at] || 0] || {}).rebuilds);
        }
        get progress() {
            return this.at / this.order.length;
        }
        /** Times of one picture in ms; true when the next case begins. */
        add(total, cpu) {
            if (this.done) {
                return false;
            }
            if (++this.count <= (!this.at ? WARM : this.rebuilt() ? REBUILT : SETTLE)) {
                return false;
            }
            this.total.push(total); this.cpu.push(cpu);
            if (this.total.length < FRAMES) {
                return false;
            }
            this.runs.push({ total: median(this.total), cpu: median(this.cpu) });
            this.total = []; this.cpu = []; this.count = 0; this.at++;
            return true;
        }
        /** { full, cpu, parts: [{ name, saves, cpu }] }, the dearest part first; cpu: how much of it the processor saves. */
        result() {
            const runs = this.runs, full = runs.filter(function (_, i) {
                return i % 2 === 0;
            });
            return {
                full: median(full.map(function (r) {
                    return r.total;
                })), cpu: median(full.map(function (r) {
                    return r.cpu;
                })),
                parts: this.cases.slice(1).map(function (c, i) {
                    const k = i * 2 + 1, before = runs[k - 1], after = runs[k + 1];
                    return { name: c.name, saves: (before.total + after.total) / 2 - runs[k].total, cpu: (before.cpu + after.cpu) / 2 - runs[k].cpu };
                }).sort(function (a, b) {
                    return b.saves - a.saves;
                })
            };
        }
    }

    /** The result as lines of text, to be shown and copied. */
    function report(result, facts) {
        return [phrase("perfMeter.wholeFrameCommaMs", { comma: comma(result.full, 1), comma2: comma(result.cpu, 1) }), phrase("perfMeter.timeSavedLeavingOut")]
            .concat(result.parts.map(function (p) {
                return "  " + phrase("perfMeter.partSaves", { name: p.name, saves: comma(p.saves, 1), cpu: comma(p.cpu, 1) });
            }), facts);
    }

    /**
     * options: { host, cases: [{ name, on(), off() }], facts() → lines,
     * finished(), hold(running) } - finished waits for the graphics chip, or
     * returns a promise when it cannot (WebGPU); hold is told when the test
     * starts and ends.
     */
    class PerfMeter {
        constructor(options) {
            const doc = options.host.ownerDocument, self = this;
            this.options = options;
            this.logic = []; this.drawing = []; this.frames = []; this.shown = 0; this.waiting = false; this.open = true;
            this.box = doc.createElement("div");
            this.box.id = "perfMeter";
            this.text = doc.createElement("pre");
            this.button = doc.createElement("button");
            this.button.type = "button";
            this.button.textContent = phrase("perfMeter.measure");
            this.button.addEventListener("click", function () {
                self.button.blur(); self.start();
            });
            this.box.appendChild(this.text); this.box.appendChild(this.button);
            options.host.appendChild(this.box);
            doc.addEventListener("keydown", function (e) {
                if (e.code === "KeyP" && !e.shiftKey && !e.repeat && self.open && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) {
                    self.start();
                }
            });
        }
        /** Shows or hides the plate; a running test ends with it. */
        toggle(open) {
            this.open = open; this.box.hidden = !open; this.shown = 0;
            this.logic = []; this.drawing = []; this.frames = [];
            if (!open) {
                this.stop();
            }
        }
        start() {
            if (this.test) {
                return;
            }
            this.lines = null;
            this.test = new PerfTest([{ name: phrase("perfMeter.everything"), on: function () {}, off: function () {} }].concat(this.options.cases));
            this.options.hold(true);
        }
        stop() {
            if (!this.test) {
                return;
            }
            if (this.test.current) {
                this.test.current.on();
            }
            this.test = null;
            this.options.hold(false);
        }
        /** Draws a picture with draw() and takes its time; logic: ms spent before it, frame: ms since the last one. */
        measure(draw, logic, frame) {
            if (this.waiting) {
                return;
            }   // the picture before is not finished
            const from = performance.now(), test = this.test, self = this;
            draw();
            const cpu = performance.now() - from;
            if (test) {
                const wait = this.options.finished(), note = function () {
                    self.waiting = false;
                    if (self.test === test) {
                        self.note(performance.now() - from, cpu);
                    }
                };
                if (wait) {
                    this.waiting = true; wait.then(note, note);
                } else {
                    note();
                }
            }
            this.logic.push(logic); this.drawing.push(cpu); this.frames.push(frame);
            if (from - this.shown > 500) {
                this.shown = from; this.show();
            }
        }
        /** The times of one finished picture of the test. */
        note(total, cpu) {
            const /** @type {any} */ test = this.test, before = test.current;
            if (!test.add(total, cpu)) {
                return;
            }
            before.on();
            if (test.done) {
                this.lines = report(test.result(), this.options.facts()); this.stop();
            } else {
                test.current.off();
            }
        }
        show() {
            const mean = this.frames.reduce(function (a, b) {
                return a + b;
            }, 0) / this.frames.length;
            const lines = this.test ? [phrase("perfMeter.measuringProgress", { progress: Math.round(this.test.progress * 100) }), phrase("perfMeter.pleaseStandStill")] : [
                phrase("perfMeter.meanFpsLongestFrame", { mean: Math.round(1000 / mean), comma: comma(Math.max.apply(null, this.frames), 0) }),
                phrase("perfMeter.processorGameCommaMs", { comma: comma(median(this.logic), 1), comma2: comma(median(this.drawing), 1) })
            ].concat(this.lines || this.options.facts());
            this.text.textContent = lines.join("\n");
            this.button.hidden = !!this.test;
            this.logic = []; this.drawing = []; this.frames = [];
        }
    }
    PerfMeter.Test = PerfTest;
    PerfMeter.report = report;
    PerfMeter.median = median;
    InselAdventure.PerfMeter = PerfMeter;
})(typeof window !== "undefined" ? window : globalThis);
if (typeof module !== "undefined") {
    module.exports = globalThis.InselAdventure.PerfMeter;
}
