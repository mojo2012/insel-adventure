/**
 * Insel Adventure - river erosion for the island relief.
 *
 * Works on a square height grid: water runs from every cell to its steepest
 * lower neighbour, and where much of it gathers it cuts down (stream-power
 * law, solved implicitly, so large steps stay stable). That turns smooth
 * noise hills into branching valleys, spurs and ridges. Fixed cells - sea,
 * authored rivers and lakes - are the base level everything drains into.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** Binary min-heap of cell indices ordered by a height array. */
    function CellHeap(size, level) {
        this.items = new Int32Array(size + 1); this.count = 0; this.level = level;
    }
    CellHeap.prototype.push = function (cell) {
        const items = this.items, level = this.level;
        let i = this.count++;
        while (i > 0) {
            const up = (i - 1) >> 1;
            if (level[items[up]] <= level[cell]) {
                break;
            }
            items[i] = items[up]; i = up;
        }
        items[i] = cell;
    };
    CellHeap.prototype.pop = function () {
        const items = this.items, level = this.level, top = items[0], cell = items[--this.count];
        let i = 0;
        for (;;) {
            let child = 2 * i + 1;
            if (child >= this.count) {
                break;
            }
            if (child + 1 < this.count && level[items[child + 1]] < level[items[child]]) {
                child++;
            }
            if (level[cell] <= level[items[child]]) {
                break;
            }
            items[i] = items[child]; i = child;
        }
        items[i] = cell;
        return top;
    };

    /**
     * Erode heights (Float32Array n*n) in place.
     * fixed: Uint8Array, 1 = never changes; at least the border must be fixed.
     * options: { rounds, cutting, creep, hardness(cell) } - cutting is how
     *   strongly one cell of rain erodes, creep how fast slopes round off.
     */
    function erode(heights, fixed, n, options) {
        const size = n * n, level = new Float32Array(size), order = new Int32Array(size), receiver = new Int32Array(size);
        const area = new Float32Array(size), seen = new Uint8Array(size), next = new Float32Array(size);
        const steps = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1], heap = new CellHeap(size, level);
        const diagonal = Math.SQRT1_2;
        let i, k, c, q;
        for (let round = 0; round < options.rounds; round++) {
            /* Fill hollows from the base level upward; the order in which cells are
               reached is also a valid downstream-to-upstream order. */
            seen.fill(0);
            for (c = 0; c < size; c++) {
                if (fixed[c]) {
                    level[c] = heights[c]; seen[c] = 1; heap.push(c);
                }
            }
            for (i = 0; heap.count; i++) {
                c = heap.pop();
                order[i] = c;
                if (fixed[c]) {
                    receiver[c] = c;
                }
                const x = c % n, edge = x === 0 || x === n - 1 || c < n || c >= size - n;
                let best = 0;
                for (k = 0; k < 8; k++) {
                    q = c + steps[k];
                    if (edge && (q < 0 || q >= size || Math.abs(q % n - x) > 1)) {
                        continue;
                    }
                    if (!seen[q]) {
                        seen[q] = 1; receiver[q] = c; level[q] = Math.max(heights[q], level[c] + 0.004); heap.push(q);
                    } else if (!fixed[c]) {
                        const fall = (level[c] - level[q]) * (k < 4 ? 1 : diagonal);
                        if (fall > best) {
                            best = fall; receiver[c] = q;
                        }
                    }
                }
            }
            area.fill(1);
            for (k = i - 1; k >= 0; k--) {
                c = order[k]; if (receiver[c] !== c) {
                    area[receiver[c]] += area[c];
                }
            }
            for (k = 0; k < i; k++) {
                c = order[k];
                if (fixed[c]) {
                    continue;
                }
                const down = heights[receiver[c]];
                let power = options.cutting * Math.sqrt(area[c]);
                if (options.hardness) {
                    power /= options.hardness(c);
                }
                heights[c] = heights[c] > down ? (heights[c] + power * down) / (1 + power) : down + 0.004;
            }
            if (options.creep) {
                next.set(heights);
                for (c = n + 1; c < size - n - 1; c++) {
                    if (!fixed[c]) {
                        next[c] += options.creep * (heights[c - 1] + heights[c + 1] + heights[c - n] + heights[c + n] - 4 * heights[c]);
                    }
                }
                heights.set(next);
            }
        }
        return heights;
    }

    InselAdventure.TerrainErosion = { erode: erode };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure;
    }
})(typeof window !== "undefined" ? window : globalThis);
