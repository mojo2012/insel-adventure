"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/save-repository.js");
const IA = globalThis.InselAdventure;

function repoWith(data) {
    const storage = {
        getItem: () => JSON.stringify(data),
        setItem: () => {},
        removeItem: () => {}
    };
    return new IA.SaveGameRepository(storage);
}

test("games from islands of another size are thrown away once", () => {
    for (const [v, islandSize] of [[9, "small"], [9, "gross"], [10, "huge"]]) {
        let /** @type {string | null} */ stored = JSON.stringify({ v, px: 10, pz: -20, islandSize });
        const storage = { getItem: () => stored, setItem: (_k, d) => {
            stored = d;
        }, removeItem: () => {
            stored = null;
        } };
        const repo = new IA.SaveGameRepository(storage);
        assert.equal(repo.load(), null, "version " + v);
        assert.ok(repo.discarded && stored === null);
        /* The new game stays. */
        repo.save({ v: IA.SaveGameRepository.VERSION, px: 1, pz: 2, islandSize: "normal", inv: { wood: 7 } });
        const next = new IA.SaveGameRepository(storage);
        assert.equal(next.load().inv.wood, 7);
        assert.equal(next.discarded, false);
    }
});

test("games from the normal island go on, however old", () => {
    assert.ok(IA.SaveGameRepository.SAME_WORLD <= 9);
    for (const save of [{ v: 1 }, { v: 5, islandSize: "normal" }, { v: 9, islandSize: "normal" }]) {
        const repo = repoWith(Object.assign({ px: 10, pz: -20 }, save));
        assert.equal(repo.load().px, 10);
        assert.equal(repo.discarded, false);
    }
});

test("a save from a newer version or a broken one is not loaded, but not deleted", () => {
    for (const save of [{ v: 99, px: 0, pz: 0 }, { v: 10, px: "x", pz: 0 }, { px: 0, pz: 0 }]) {
        let removed = false;
        const repo = new IA.SaveGameRepository({ getItem: () => JSON.stringify(save), removeItem: () => {
            removed = true;
        } });
        assert.equal(repo.load(), null);
        assert.equal(removed, false);
    }
});

test("inventory migration keeps every count from an older save", () => {
    const migrated = IA.SeaLifeRules.migrateInventory(
        { coconut: 3, apple: 1, wood: 7, stone: 2 }, { food: 4, wood: 9 });
    assert.equal(migrated.inv.coconut, 3);
    assert.equal(migrated.inv.wood, 7);
    assert.equal(migrated.inv.fish, 0);
    assert.equal(migrated.totals.food, 4);
});

function memory(entries) {
    const data = new Map(Object.entries(entries || {}));
    return { getItem: (k) => data.has(k) ? data.get(k) : null, setItem: (k, v) => {
        data.set(k, v);
    }, removeItem: (k) => {
        data.delete(k);
    } };
}
const KEY = IA.SaveGameRepository.KEY, NOW = IA.SaveGameRepository.VERSION;
const game = (v, day) => JSON.stringify({ v, px: 1, pz: 2, islandSize: "normal", day });

test("a game from a newer version survives a new start and comes back", () => {
    const storage = memory({ [KEY]: game(NOW + 1, 42) });
    const old = new IA.SaveGameRepository(storage);
    assert.equal(old.load(), null);
    assert.equal(old.unreadable, "newer");
    assert.equal(old.keptGame(5), null, "this version cannot read it");
    old.save(JSON.parse(game(NOW, 1)));
    const next = new IA.SaveGameRepository(storage);
    next.version = NOW + 1;
    assert.equal(next.load().day, 1);
    assert.ok(next.keptGame(6));
    assert.ok(next.bringBack(6));
    assert.equal(next.load().day, 42);
    /* The two changed places. */
    assert.equal(JSON.parse(next.keptGame(6).raw).day, 1);
});

test("a game that failed to load is offered again by a later build only", () => {
    const storage = memory({ [KEY]: game(NOW, 42) });
    const repo = new IA.SaveGameRepository(storage);
    assert.equal(repo.load().day, 42);
    assert.ok(repo.setAside("failed", 7));
    repo.save(JSON.parse(game(NOW, 1)));
    assert.equal(repo.keptGame(7), null);
    assert.ok(repo.keptGame(8));
});

test("damaged games are kept without crashing, three at most", () => {
    const storage = memory({ [KEY]: "{broken" });
    const repo = new IA.SaveGameRepository(storage);
    assert.equal(repo.load(), null);
    assert.equal(repo.unreadable, "broken");
    assert.equal(repo.keptGame(1), null);
    repo.load();
    assert.equal(repo.keptGames().length, 1, "the same game is kept once");
    for (let day = 1; day < 6; day++) {
        storage.setItem(KEY, game(NOW, day)); repo.setAside("swapped", 1);
    }
    assert.equal(repo.keptGames().length, 3);
});
