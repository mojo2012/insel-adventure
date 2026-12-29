/**
 * Insel Adventure - what there is to find in the old places.
 *
 * Finds tell the story of the island piece by piece: the old people of the
 * sun, the castaways of the "Morgenstern" with their mine, and the fishing
 * folk. Stores are left-behind supplies that are useful at once. Three sun
 * discs open the inner chamber of the temple. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    /* Where a find lies is in the scene file of the place (assets/scenes).
       at: in the frame of the place, [x, z] or [x, y, z], only for relics in the
       woods, as several share a file;
       stays: is read or looked at and remains where it is. */
    var FINDS = [
        { id: "hook", place: "cliffCave", model: "hook", title: phrase("relics.shellFishhook"), text: phrase("relics.finelyGroundLargeShell") },
        { id: "figure", place: "cliffCave1", model: "figure", title: phrase("relics.clayFigure"), text: phrase("relics.figureOutstretchedArmsSun") },
        { id: "voyage", place: "cliffCave2", stays: true, title: phrase("relics.muralGreatVoyage"), text: phrase("relics.boatsFullPeopleSun") },
        { id: "knots", place: "cliffCave2", model: "knots", title: phrase("relics.knottedCords"), text: phrase("relics.colorfulCordsHundredsKnots") },
        { id: "jar", place: "cliffCave4", model: "jar", title: phrase("relics.sealedJar"), text: phrase("relics.insideJarLieCharred") },
        { id: "disc1", place: "cave", model: "disc", disc: true, title: phrase("relics.sunDiscMorning"), text: phrase("relics.heavyGoldenDiscRising") },
        { id: "lost", place: "cave", model: "paper", title: phrase("relics.noteLostMan"), text: phrase("relics.torchOutHearWater") },
        { id: "disc2", place: "cave1", model: "disc", disc: true, title: phrase("relics.sunDiscNoon"), text: phrase("relics.discSunStandsHighest") },
        { id: "mountain", place: "cave1", stays: true, title: phrase("relics.muralFireMountain"), text: phrase("relics.mountainSpitsFireRed") },
        { id: "bowl", place: "cave2", model: "bowl", title: phrase("relics.offeringBowl"), text: phrase("relics.waterBeneathEarthThey") },
        { id: "minebook", place: "mine", model: "book", title: phrase("relics.mineJournal"), text: phrase("relics.march141792Again") },
        { id: "lamp", place: "mine", model: "lamp", title: phrase("relics.minersLamp"), text: phrase("relics.brassOilLampEngraved") },
        { id: "warning", place: "mine", stays: true, title: phrase("relics.warningSignTunnel"), text: phrase("relics.keepOutRearPassage") },
        { id: "calendar", place: "temple", stays: true, title: phrase("relics.pictureColumnThreeSuns"), text: phrase("relics.threeSunsSideSide") },
        { id: "mask", place: "temple", model: "mask", title: phrase("relics.goldenMaskSunKing"), text: phrase("relics.layBehindGateAll") },
        { id: "disc3", place: "fortress", model: "disc", disc: true, title: phrase("relics.sunDiscEvening"), text: phrase("relics.sunSettingOverSea") },
        { id: "spear", place: "fortress", model: "blade", title: phrase("relics.volcanicGlassBlade"), text: phrase("relics.blackSmoothSharperThan") },
        { id: "diary", place: "village", model: "book", title: phrase("relics.fishermensDiary"), text: phrase("relics.netsStayEmptyReef") },
        { id: "toy", place: "village", model: "toy", title: phrase("relics.toyBoat"), text: phrase("relics.outriggerBoatCarvedSingle") },
        { id: "logbook", place: "ship", model: "book", title: phrase("relics.logbookMorgenstern"), text: phrase("relics.november91791Gale") },
        { id: "bell", place: "ship", stays: true, title: phrase("relics.shipsBell"), text: phrase("relics.tarnishedGreenButStill") },
        { id: "pickaxe", place: "settlement", model: "pickaxe", tool: "pickaxe", title: phrase("relics.pickaxe"), text: phrase("relics.blacksmithHadJustSharpened") },
        { id: "carbide", place: "settlement", model: "carbide", title: phrase("relics.carbideLamp"), text: phrase("relics.brassMinersLampFull") },
        { id: "payroll", place: "settlement", model: "book", title: phrase("relics.payrollStBarbaraMine"), text: phrase("relics.n188912Men1893") },
        { id: "mineplan", place: "settlement", model: "paper", title: phrase("relics.minePlan"), text: phrase("relics.drawingTunnelsLeftPony") },
        { id: "letter", place: "settlement", model: "paper", title: phrase("relics.letterTheres"), text: phrase("relics.dearTheresShipWont") },
        { id: "harmonica", place: "settlement", model: "harmonica", title: phrase("relics.harmonica"), text: phrase("relics.dentedButTwoNotes") },
        { id: "doll", place: "settlement", model: "doll", title: phrase("relics.ragDoll"), text: phrase("relics.sewnConveyorBeltCleaning") },
        { id: "graves", place: "settlement", stays: true, title: phrase("relics.fourCrossesSlope"), text: phrase("relics.restAntonJosefMirko") },
        { id: "ponies", place: "colliery", stays: true, title: phrase("relics.namesPonyStable"), text: phrase("relics.aboveMangersLotteMax") },
        { id: "silver", place: "colliery", model: "book", title: phrase("relics.mineForemansDiary"), text: phrase("relics.behindMainTunnelMountain") },
        { id: "beasts", place: "firesite", stays: true, title: phrase("relics.pictureTabletThreeAnimals"), text: phrase("relics.threeAnimalsLeftRight") },
        { id: "mirror", place: "firesite", model: "mirror", title: phrase("relics.volcanicGlassMirror"), text: phrase("relics.blackSmoothLakeNight") },
        { id: "sandals", place: "firesite", model: "sandals", title: phrase("relics.twoSandals"), text: phrase("relics.setNeatlySideSide") },
        { id: "tally", place: "firetemple", model: "knots", title: phrase("relics.cordQuietDays"), text: phrase("relics.oneKnotEveryDay") },
        { id: "spring", place: "firetemple", stays: true, title: phrase("relics.benchWarmSpring"), text: phrase("relics.handsCarvedIntoStone") },
        { id: "heart", place: "firetemple", model: "heart", title: phrase("relics.heartFireMountain"), text: phrase("relics.stoneVolcanicGlassEmbers") },
        { id: "farewell", place: "firetemple", stays: true, title: phrase("relics.tabletLastPriestess"), text: phrase("relics.womanStandsAloneBefore") },
        { id: "wayman", place: "relic2", at: [0, 0.9, 2.0], stays: true, title: phrase("relics.stoneWaymarker"), text: phrase("relics.figureStretchesOutArm") },
        { id: "bighead", place: "relic", at: [0, 0.9, 2.3], stays: true, title: phrase("relics.sleepingGiant"), text: phrase("relics.headLargerThanPerson") },
        { id: "sunstone", place: "relic1", at: [0, 1.0, 1.6], stays: true, title: phrase("relics.sunstone"), text: phrase("relics.twelveNotchesRunAround") },
        { id: "fallenking", place: "relic4", at: [1.6, 0.5, 1.4], stays: true, title: phrase("relics.toppledKing"), text: phrase("relics.feetStillStandBase") },
        { id: "earthsnake", place: "relic8", at: [1.3, 0.6, 2.9], stays: true, title: phrase("relics.snakeBeneathEarth"), text: phrase("relics.risesOutGroundDives") },
        { id: "albatros", place: "flotsam", stays: true, title: phrase("relics.nameboardAlbatros"), text: phrase("relics.someoneSetBoardUp") },
        { id: "campnote", place: "flotsam", model: "paper", title: phrase("relics.noteCamp"), text: phrase("relics.may121903Waited") },
        { id: "lifeboat", place: "flotsam", stays: true, title: phrase("relics.lifeboatNumber2"), text: phrase("relics.keelUpHoleHull") },
        { id: "balloon", place: "balloon", stays: true, title: phrase("relics.basketAurora"), text: phrase("relics.swaysRopesLittleBurner") },
        { id: "flightlog", place: "balloon", model: "book", title: phrase("relics.idaWolffsFlightLog"), text: phrase("relics.august31902Above") }
    ];
    /* Supplies: opened once, contents go into the bag. */
    var STORES = [
        { id: "s-cliff", place: "cliffCave4", model: "jar", loot: { grain: 6, coconut: 2 }, title: phrase("relics.storageJar") },
        { id: "s-mine", place: "mine", model: "crate", loot: { wood: 5, stone: 4 }, title: phrase("relics.toolbox") },
        { id: "s-pool", place: "cave2", model: "jar", loot: { grain: 4, shell: 2 }, title: phrase("relics.oldJar") },
        { id: "s-crack", place: "cave", model: "crate", loot: { wood: 6 }, title: phrase("relics.treasureHuntersChest") },
        { id: "s-ship", place: "ship", model: "chest", loot: { stone: 6, shell: 5, wood: 3 }, title: phrase("relics.chestHold") },
        { id: "s-deck", place: "ship", model: "crate", loot: { wood: 6 }, title: phrase("relics.carpentersChest") },
        { id: "s-village", place: "village", model: "jar", loot: { grain: 8, fish: 1 }, title: phrase("relics.fishermensStorageJar") },
        { id: "s-fort", place: "fortress", model: "jar", loot: { grain: 5, stone: 2 }, title: phrase("relics.guardsJar") },
        { id: "s-smith", place: "settlement", model: "crate", loot: { metalParts: 4, ironBar: 1 }, title: phrase("relics.engineersChest") },
        { id: "s-miner", place: "settlement", model: "crate", loot: { grain: 6, saltedMeat: 2 }, title: phrase("relics.provisionsChest") },
        { id: "s-powder", place: "settlement", model: "crate", loot: { sulfur: 3, coal: 3 }, title: phrase("relics.chestPowderHouse") },
        { id: "s-stope", place: "colliery", model: "crate", loot: { coal: 5, ironOre: 3 }, title: phrase("relics.hewersChest") },
        { id: "s-deep", place: "colliery", model: "chest", loot: { goldNugget: 3, quartz: 4 }, title: phrase("relics.chestDeepChamber") },
        { id: "s-shrine", place: "firesite", model: "jar", loot: { grain: 6, torch: 2 }, title: phrase("relics.jarOfferings") },
        { id: "s-priest", place: "firesite", model: "jar", loot: { clay: 6, grain: 4 }, title: phrase("relics.priestsStorageJar") },
        { id: "s-ember", place: "firetemple", model: "jar", loot: { sulfur: 4, charcoal: 4 }, title: phrase("relics.jarYellowPowder") },
        { id: "s-fire", place: "firetemple", model: "chest", loot: { goldNugget: 5, quartz: 3 }, title: phrase("relics.chestBehindFire") },
        { id: "s-hut", place: "relic9", at: [2.2, -1.4], model: "jar", loot: { grain: 5, clay: 3 }, title: phrase("relics.jarForestRuin") },
        { id: "s-pillar", place: "relic3", at: [0.4, 0.6], model: "jar", loot: { torch: 2, shell: 2 }, title: phrase("relics.jarBetweenColumns") },
        { id: "s-galley", place: "flotsam", model: "chest", loot: { bread: 3, saltedMeat: 3, orange: 4, pan: 1 }, title: phrase("relics.cooksChest") },
        { id: "s-carpenter", place: "flotsam", model: "chest", loot: { metalParts: 3, rope: 2, ironBar: 1 }, title: phrase("relics.shipsCarpentersChest") },
        { id: "s-cargo", place: "flotsam", model: "crate", loot: { grain: 10, salt: 4, saltedFish: 2 }, title: phrase("relics.cargoCrate") },
        { id: "s-lamps", place: "flotsam", model: "crate", loot: { torch: 3, coal: 4, sleepMat: 1 }, title: phrase("relics.crateHold") },
        { id: "s-tide1", place: "flotsam1", model: "crate", loot: { wood: 4, orange: 2 }, title: phrase("relics.washedUpCrate") },
        { id: "s-tide2", place: "flotsam2", model: "crate", loot: { wood: 4, bread: 1 }, title: phrase("relics.washedUpCrate") },
        { id: "s-pilot", place: "balloon", model: "chest", loot: { bread: 2, smokedMeat: 2, apple: 3, sleepMat: 1 }, title: phrase("relics.balloonistsTravelTrunk") },
        { id: "s-ballast", place: "balloon", model: "crate", loot: { rope: 3, coal: 4, metalParts: 2 }, title: phrase("relics.toolboxAurora") }
    ];

    /* The opened gate of the temple is kept along with the finds. */
    var GATE = "sungate", DISCS = 3;
    /* So is the fall of rock in the great mine, once it is cleared away. */
    var FALL = "minefall";
    /* And the gate of fire in the volcano, once all three bowls burned. */
    var FIRE = "firegate";

    class RelicLog {
        constructor() {
            this.found = {};
        }
        static all() {
            return [...FINDS, ...STORES];
        }
        static get(id) {
            return RelicLog.all().filter(function (r) {
                return r.id === id;
            })[0] || null;
        }
        has(id) {
            return !!this.found[id];
        }
        /** Marks a find; false when it was found before or does not exist. */
        add(id) {
            if (this.found[id] || !(RelicLog.get(id) || id === FALL || id === FIRE || id === GATE && this.discs() >= DISCS)) {
                return false;
            }
            return (this.found[id] = true);
        }
        count() {
            var self = this; return FINDS.filter(function (f) {
                return self.found[f.id];
            }).length;
        }
        total() {
            return FINDS.length;
        }
        discs() {
            var self = this; return FINDS.filter(function (f) {
                return f.disc && self.found[f.id];
            }).length;
        }
        serialize() {
            return Object.keys(this.found);
        }
        restore(list) {
            var self = this;
            this.found = {};
            if (!Array.isArray(list)) {
                return;
            }
            list.forEach(function (id) {
                if (id !== GATE) {
                    self.add(String(id));
                }
            });
            if (list.indexOf(GATE) >= 0) {
                this.add(GATE);
            }
        }
    }
    RelicLog.GATE = GATE;
    RelicLog.FALL = FALL;
    RelicLog.FIRE = FIRE;
    RelicLog.DISCS = DISCS;
    RelicLog.FINDS = FINDS;
    RelicLog.STORES = STORES;

    InselAdventure.RelicLog = RelicLog;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { RelicLog: RelicLog };
    }
})(typeof window !== "undefined" ? window : globalThis);
