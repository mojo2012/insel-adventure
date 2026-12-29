/**
 * Insel Adventure - the panel of everything that holds things (Container in abilities.js), tools included.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            ITEMS, TOOLS, TOOL_ORDER, S, sameLevel, initAudio, sfx, ICONS, knownItems, closeOtherDialogs, dialogsChanged, toast, refreshHUD
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };


        /* ================= Storage UI =================
           One panel for the chest or cabinet the player opened. Deposit/withdraw go
           through CabinetStorage, which computes the movable amount first
           (carried/stored amount and free capacity), so a full cabinet can
           never swallow or duplicate items. Every transfer saves at once. */
        const Container = InselAdventure.Abilities.Container;
        let /** @type {any} */ openCabinet = null;
        /** The container of the open thing. @returns {any} */
        function open() {
            return openCabinet.get(Container);
        }
        /** The nearest thing that holds things and is in reach, or null. */
        function nearestCabinet() {
            let /** @type {any} */ best = null, bestD = Infinity;
            game.entities.with(Container).forEach(function (/** @type {any} */ e) {
                const d = sameLevel(e) ? Math.hypot(e.x - S.px, e.z - S.pz) : Infinity;
                if (d < bestD && d < e.get(Container).settings.reach) {
                    bestD = d; best = e;
                }
            });
            return best;
        }
        function openStorage(cabinet) {
            if (!cabinet || S.mode !== "playing" || S.sleeping) {
                return;
            }
            closeOtherDialogs("storage");
            openCabinet = cabinet;
            cabinet.emit("opened");
            const name = InselAdventure.Catalogs.buildings[cabinet.kind].label;
            $("storageTitle").textContent = name;
            $("storagePanel").setAttribute("aria-label", name);
            $("btnStorageClose").setAttribute("aria-label", open().says("close"));
            /* Face the cabinet while rummaging in it. */
            S.face = Math.atan2(cabinet.x - S.px, cabinet.z - S.pz);
            $("storagePanel").classList.add("open");
            dialogsChanged();
            refreshStoragePanel();
            sfx.pickup();
        }
        function closeStorage() {
            if (!openCabinet) {
                return;
            }
            openCabinet.emit("closed");
            openCabinet = null;
            $("storagePanel").classList.remove("open");
            dialogsChanged();
            game.saving.saveGame("action");
        }
        function storageTransfer(type, direction, amount) {
            if (!openCabinet) {
                return;
            }
            const held = open(), storage = held.storage, label = ITEMS[type].plural;
            const moved = direction === "in"
                ? storage.deposit(S.inv, type, amount)
                : storage.withdraw(S.inv, type, amount);
            if (moved <= 0) {
                if (direction === "in" && S.inv[type] > 0) {
                    toast(held.says("full", { label }));
                } else if (direction === "in") {
                    toast(phrase("storagePanel.haveNoLabelStore", { label }));
                } else {
                    toast(held.says("none", { label }));
                }
                sfx.denied();
                refreshStoragePanel();
                return;
            }
            sfx.pickup();
            toast(direction === "in"
                ? held.says("put", { moved, label })
                : held.says("taken", { moved, label }));
            refreshHUD();
            refreshStoragePanel();
            game.saving.saveGame("action");
        }
        /** A tool or weapon: off the belt into storage, or back onto it. */
        function storageToolTransfer(type, direction) {
            if (!openCabinet) {
                return;
            }
            const held = open(), storage = held.storage, label = TOOLS[type].label;
            if (direction === "in" && game.thrownSpear && game.thrownSpear.kind === type) {
                toast(InselAdventure.Tools.skill(type, InselAdventure.ToolAbilities.Throws).says("stillOut"));
                sfx.denied();
                return;
            }
            const moved = direction === "in"
                ? storage.depositTool(S.tools, type)
                : storage.withdrawTool(S.tools, type);
            if (moved <= 0) {
                if (direction === "in" && S.tools[type]) {
                    toast(held.says("full", { label }));
                } else if (direction === "in") {
                    toast(phrase("storagePanel.labelNotBelt", { label }));
                } else if (S.tools[type]) {
                    toast(phrase("storagePanel.labelAlreadyBelt", { label }));
                } else {
                    toast(held.says("noTool", { label }));
                }
                sfx.denied();
                refreshStoragePanel();
                return;
            }
            sfx.pickup();
            toast(direction === "in"
                ? held.says("toolPut", { label })
                : held.says("toolTaken", { label }));
            refreshHUD();
            refreshStoragePanel();
            game.saving.saveGame("action");
        }
        function refreshStoragePanel() {
            if (!openCabinet) {
                return;
            }
            const held = open(), storage = held.storage, used = storage.usedSlots();
            $("storageCapacity").textContent = held.says(used >= storage.slots ? "allUsed" : "used", { used, slots: storage.slots });
            const wrap = $("storageRows");
            wrap.innerHTML = "";
            InselAdventure.CabinetStorage.ITEMS.forEach(function (type) {
                if (!InselAdventure.ItemCatalog.isKnown(knownItems(), type)) {
                    return;
                }
                const carried = S.inv[type];
                const stored = storage.contents[type];
                const fits = storage.freeCapacityFor(type);
                const row = document.createElement("div");
                row.className = "storageRow";
                const info = document.createElement("div");
                info.className = "storageItem";
                info.innerHTML = ICONS[type] + "<span><b>" + ITEMS[type].plural + "</b>" +
          "<span>" + held.says("count", { stored, carried }) + "</span></span>";
                row.appendChild(info);
                function makeBtns(direction, available) {
                    const box = document.createElement("div");
                    box.className = "storageBtns";
                    [[1, "+1"], [10, "+10"], [Infinity, phrase("storagePanel.all")]].forEach(function (cfg) {
                        const btn = document.createElement("button");
                        btn.type = "button";
                        btn.className = "storageBtn" + (direction === "out" ? " withdraw" : "");
                        btn.textContent = direction === "in" ? cfg[1] : cfg[1].replace("+", "−");
                        const amount = cfg[0];
                        btn.disabled = available <= 0 || (direction === "in" && fits <= 0);
                        btn.setAttribute("aria-label",
                            amount === Infinity
                                ? direction === "in" ? phrase("storagePanel.storeAllPlural", { plural: ITEMS[type].plural }) : phrase("storagePanel.takeOutAllPlural", { plural: ITEMS[type].plural })
                                : direction === "in" ? phrase("storagePanel.storeAmountPlural", { amount, plural: ITEMS[type].plural }) : phrase("storagePanel.takeOutAmountPlural", { amount, plural: ITEMS[type].plural }));
                        btn.addEventListener("click", function () {
                            initAudio();
                            storageTransfer(type, direction,
                                amount === Infinity ? 100000 : amount);
                        });
                        box.appendChild(btn);
                    });
                    return box;
                }
                row.appendChild(makeBtns("in", carried));
                row.appendChild(makeBtns("out", stored));
                wrap.appendChild(row);
            });
            /* Tools and weapons: one compartment each, off the belt and back. */
            TOOL_ORDER.forEach(function (type) {
                const carried = !!S.tools[type];
                const stored = storage.contents[type];
                if (!carried && !stored) {
                    return;
                }
                const row = document.createElement("div");
                row.className = "storageRow";
                const info = document.createElement("div");
                info.className = "storageItem";
                info.innerHTML = ICONS[type] + "<span><b>" + TOOLS[type].label + "</b>" +
          "<span>" + held.says(carried ? "toolOnBelt" : "toolNotOnBelt", { stored }) + "</span></span>";
                row.appendChild(info);
                [["in", phrase("storagePanel.store"), carried && storage.freeCapacityFor(type) > 0],
                    ["out", phrase("storagePanel.takeOut"), stored > 0 && !carried]].forEach(function (cfg) {
                    const box = document.createElement("div");
                    box.className = "storageBtns";
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "storageBtn" + (cfg[0] === "out" ? " withdraw" : "");
                    btn.textContent = cfg[1];
                    btn.disabled = !cfg[2];
                    btn.setAttribute("aria-label", cfg[1] + ": " + TOOLS[type].label);
                    btn.addEventListener("click", function () {
                        initAudio();
                        storageToolTransfer(type, cfg[0]);
                    });
                    box.appendChild(btn);
                    row.appendChild(box);
                });
                wrap.appendChild(row);
            });
        }

        return {
            get openCabinet() {
                return openCabinet;
            }, set openCabinet(value) {
                openCabinet = value;
            }, nearestCabinet, openStorage, closeStorage
        };
    }

    InselAdventure.StoragePanel = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.StoragePanel;
    }
})(typeof window !== "undefined" ? window : globalThis);
