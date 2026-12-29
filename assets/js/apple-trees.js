/**
 * Insel Adventure - the apples on an apple tree.
 *
 * Every apple tree carries 10 to 20 visible apples. Shaking the trunk
 * from the ground drops a few of them, fewer every time, and never
 * all: a reserve stays hanging out of reach. Whoever climbs into the
 * crown can pick every apple that is still there. Picked apples grow
 * back one after another over the following days.
 *
 * The state is keyed by tree: wild trees by their registry id, planted
 * trees by a coordinate key. For each tree the missing apples are
 * remembered as [apple index, game hour at which it is ripe again]
 * pairs, so the exact apples that are gone stay gone across saves.
 * Times are absolute game hours. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    class AppleCrop {
        constructor() {
            this.missing = new Map();
        }   // tree key -> [[index, ripeAt], ...]

        /** Apples a full tree carries: always between 10 and 20. */
        static capacity(count) {
            const n = Math.floor(Number(count));
            if (!isFinite(n)) {
                return AppleCrop.PLANTED;
            }
            return Math.max(AppleCrop.MIN, Math.min(AppleCrop.MAX, n));
        }

        /** Apples that shaking can never bring down; only climbing reaches them. */
        static reserve(count) {
            return Math.max(4, Math.ceil(AppleCrop.capacity(count) / 3));
        }

        /**
         * How many apples one shake drops. A few the first time, fewer as
         * the tree empties, and never into the reserve. roll is 0..1.
         */
        static shakeYield(remaining, count, roll) {
            const above = remaining - AppleCrop.reserve(count);
            if (above <= 0) {
                return 0;
            }
            const r = typeof roll === "number" && isFinite(roll)
                ? Math.max(0, Math.min(0.999, roll)) : 0.5;
            const drop = Math.round(above * (0.25 + 0.25 * r));
            return Math.max(1, Math.min(4, above, drop));
        }

        /** Missing apples of a tree whose regrowth is still pending. */
        pending(key, count, now) {
            const cap = AppleCrop.capacity(count);
            const list = (this.missing.get(key) || []).filter(function (pair) {
                return pair[0] >= 0 && pair[0] < cap && pair[1] > now;
            });
            if (list.length) {
                this.missing.set(key, list);
            } else {
                this.missing.delete(key);
            }
            return list;
        }

        /** Indices of the apples still hanging on the tree, in index order. */
        present(key, count, now) {
            const cap = AppleCrop.capacity(count), gone = {};
            this.pending(key, count, now).forEach(function (pair) {
                gone[pair[0]] = true;
            });
            const out = [];
            for (let i = 0; i < cap; i++) {
                if (!gone[i]) {
                    out.push(i);
                }
            }
            return out;
        }

        /** How many apples still hang on the tree. */
        left(key, count, now) {
            return this.present(key, count, now).length;
        }

        /**
         * Mark apples as taken at `now`. They ripen again one after
         * another: the first after two days, each next a few hours later,
         * so a picked-bare tree refills over days instead of all at once.
         * Returns the indices that were really taken.
         */
        take(key, count, indices, now) {
            const cap = AppleCrop.capacity(count);
            const gone = {}, list = this.pending(key, count, now).slice();
            list.forEach(function (pair) {
                gone[pair[0]] = true;
            });
            const taken = [];
            (indices || []).forEach(function (index) {
                index = Math.floor(Number(index));
                if (index < 0 || index >= cap || gone[index]) {
                    return;
                }
                gone[index] = true;
                taken.push(index);
            });
            taken.forEach(function (index, order) {
                list.push([index,
                    now + AppleCrop.REGROW_HOURS + order * AppleCrop.STAGGER_HOURS]);
            });
            if (list.length) {
                this.missing.set(key, list);
            } else {
                this.missing.delete(key);
            }
            return taken;
        }

        /**
         * Shake the tree: drops a diminishing few apples, never the
         * reserve. `ordered` lists the present indices in the order they
         * would fall (lowest first); without it index order is used.
         * Returns the indices that fell.
         */
        shake(key, count, now, roll, ordered) {
            const present = this.present(key, count, now);
            const drop = AppleCrop.shakeYield(present.length, count, roll);
            if (!drop) {
                return [];
            }
            const order = (ordered || present).filter(function (index) {
                return present.indexOf(index) >= 0;
            });
            present.forEach(function (index) {
                if (order.indexOf(index) < 0) {
                    order.push(index);
                }
            });
            return this.take(key, count, order.slice(0, drop), now);
        }

        /** Pick every apple that is left, from up in the crown. */
        takeAll(key, count, now) {
            return this.take(key, count, this.present(key, count, now), now);
        }

        reset() {
            this.missing.clear();
        }

        /** [[tree key, apple index, ripe hour, ...], ...] */
        serialize() {
            const out = [];
            this.missing.forEach(function (list, key) {
                const entry = [key];
                list.forEach(function (pair) {
                    entry.push(pair[0], Math.round(pair[1] * 10) / 10);
                });
                out.push(entry);
            });
            return out;
        }

        restore(list, now) {
            this.reset();
            if (!Array.isArray(list)) {
                return;
            }
            list.slice(0, 4000).forEach((entry) => {
                if (!Array.isArray(entry)) {
                    return;
                }
                const key = entry[0];
                const wild = Number.isInteger(key) && key >= 0;
                const planted = typeof key === "string" && /^p-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(key);
                if (!wild && !planted) {
                    return;
                }
                const pairs = [], seen = {};
                for (let i = 1; i + 1 < entry.length && pairs.length < AppleCrop.MAX; i += 2) {
                    const index = entry[i], at = entry[i + 1];
                    if (!Number.isInteger(index) || index < 0 || index >= AppleCrop.MAX ||
              seen[index] || typeof at !== "number" || !isFinite(at) ||
              at <= now || at > now + AppleCrop.MAX_REGROW_HOURS + 1) {
                        continue;
                    }
                    seen[index] = true;
                    pairs.push([index, at]);
                }
                if (pairs.length) {
                    this.missing.set(key, pairs);
                }
            });
        }
    }
    AppleCrop.MIN = 10;           // visible apples on a full tree, at least
    AppleCrop.MAX = 20;           // ... and at most
    AppleCrop.PLANTED = 16;       // a planted apple tree carries this many
    AppleCrop.REGROW_HOURS = 48;  // first picked apple is ripe again after two days
    AppleCrop.STAGGER_HOURS = 6;  // each further apple a few hours later
    AppleCrop.MAX_REGROW_HOURS =
    AppleCrop.REGROW_HOURS + (AppleCrop.MAX - 1) * AppleCrop.STAGGER_HOURS;

    InselAdventure.AppleCrop = AppleCrop;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = AppleCrop;
    }
})(typeof window !== "undefined" ? window : globalThis);
