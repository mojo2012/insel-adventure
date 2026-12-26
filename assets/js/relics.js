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

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  /* at: cave or building frame of the place [x, z] or [x, y, z];
     spot: point the model of the place has named, see mine-models.js and temple-models.js;
     stays: is read or looked at and remains where it is. */
  var FINDS = [
    { id: "hook", place: "cliffCave", at: [1.5, -8.6], model: "hook", title: phrase("relics.shellFishhook"), text: phrase("relics.finelyGroundLargeShell") },
    { id: "figure", place: "cliffCave1", at: [-7.6, -14.0], model: "figure", title: phrase("relics.clayFigure"), text: phrase("relics.figureOutstretchedArmsSun") },
    { id: "voyage", place: "cliffCave2", at: [0, 2.0, -17.2], stays: true, title: phrase("relics.muralGreatVoyage"), text: phrase("relics.boatsFullPeopleSun") },
    { id: "knots", place: "cliffCave2", at: [3.6, -23.4], model: "knots", title: phrase("relics.knottedCords"), text: phrase("relics.colorfulCordsHundredsKnots") },
    { id: "jar", place: "cliffCave4", at: [-4.4, -11.4], model: "jar", title: phrase("relics.sealedJar"), text: phrase("relics.insideJarLieCharred") },
    { id: "disc1", place: "cave", at: [-8.4, -34.6], model: "disc", disc: true, title: phrase("relics.sunDiscMorning"), text: phrase("relics.heavyGoldenDiscRising") },
    { id: "lost", place: "cave", at: [0.6, -29.6], model: "paper", title: phrase("relics.noteLostMan"), text: phrase("relics.torchOutHearWater") },
    { id: "disc2", place: "cave1", at: [0, -30.2], model: "disc", disc: true, title: phrase("relics.sunDiscNoon"), text: phrase("relics.discSunStandsHighest") },
    { id: "mountain", place: "cave1", at: [-4.2, 1.7, -14.0], stays: true, title: phrase("relics.muralFireMountain"), text: phrase("relics.mountainSpitsFireRed") },
    { id: "bowl", place: "cave2", at: [-5.2, -24.6], model: "bowl", title: phrase("relics.offeringBowl"), text: phrase("relics.waterBeneathEarthThey") },
    { id: "minebook", place: "mine", at: [-11.4, -25.2], model: "book", title: phrase("relics.mineJournal"), text: phrase("relics.march141792Again") },
    { id: "lamp", place: "mine", at: [2.6, -36.4], model: "lamp", title: phrase("relics.minersLamp"), text: phrase("relics.brassOilLampEngraved") },
    { id: "warning", place: "mine", at: [1.2, 1.4, 1.3], stays: true, title: phrase("relics.warningSignTunnel"), text: phrase("relics.keepOutRearPassage") },
    { id: "calendar", place: "temple", at: [7, 1.5, 24.6], stays: true, title: phrase("relics.pictureColumnThreeSuns"), text: phrase("relics.threeSunsSideSide") },
    { id: "mask", place: "temple", at: [0, 12.66, -4.5], model: "mask", title: phrase("relics.goldenMaskSunKing"), text: phrase("relics.layBehindGateAll") },
    { id: "disc3", place: "fortress", at: [0.1, 2.47, -7.45], model: "disc", disc: true, title: phrase("relics.sunDiscEvening"), text: phrase("relics.sunSettingOverSea") },
    { id: "spear", place: "fortress", at: [8.4, 0.05, 3.2], model: "blade", title: phrase("relics.volcanicGlassBlade"), text: phrase("relics.blackSmoothSharperThan") },
    { id: "diary", place: "village", at: [-11.6, 3.45, -4.6], model: "book", title: phrase("relics.fishermensDiary"), text: phrase("relics.netsStayEmptyReef") },
    { id: "toy", place: "village", at: [13.4, 1.5, 52.2], model: "toy", title: phrase("relics.toyBoat"), text: phrase("relics.outriggerBoatCarvedSingle") },
    { id: "logbook", place: "ship", ship: [-12.7, 2.27, -0.9], model: "book", title: phrase("relics.logbookMorgenstern"), text: phrase("relics.november91791Gale") },
    { id: "bell", place: "ship", ship: [9.4, 2.4, 0], stays: true, title: phrase("relics.shipsBell"), text: phrase("relics.tarnishedGreenButStill") },
    { id: "pickaxe", place: "settlement", spot: "pickaxe", model: "pickaxe", tool: "pickaxe", title: phrase("relics.pickaxe"), text: phrase("relics.blacksmithHadJustSharpened") },
    { id: "carbide", place: "settlement", spot: "carbide", model: "carbide", title: phrase("relics.carbideLamp"), text: phrase("relics.brassMinersLampFull") },
    { id: "payroll", place: "settlement", spot: "payroll", model: "book", title: phrase("relics.payrollStBarbaraMine"), text: phrase("relics.n188912Men1893") },
    { id: "mineplan", place: "settlement", spot: "mineplan", model: "paper", title: phrase("relics.minePlan"), text: phrase("relics.drawingTunnelsLeftPony") },
    { id: "letter", place: "settlement", spot: "letter", model: "paper", title: phrase("relics.letterTheres"), text: phrase("relics.dearTheresShipWont") },
    { id: "harmonica", place: "settlement", spot: "harmonica", model: "harmonica", title: phrase("relics.harmonica"), text: phrase("relics.dentedButTwoNotes") },
    { id: "doll", place: "settlement", spot: "doll", model: "doll", title: phrase("relics.ragDoll"), text: phrase("relics.sewnConveyorBeltCleaning") },
    { id: "graves", place: "settlement", spot: "graves", stays: true, title: phrase("relics.fourCrossesSlope"), text: phrase("relics.restAntonJosefMirko") },
    { id: "ponies", place: "colliery", at: [-24.0, 0.0, -54.2], stays: true, title: phrase("relics.namesPonyStable"), text: phrase("relics.aboveMangersLotteMax") },
    { id: "silver", place: "colliery", at: [-6.0, -94.6], model: "book", title: phrase("relics.mineForemansDiary"), text: phrase("relics.behindMainTunnelMountain") },
    { id: "beasts", place: "firesite", spot: "tablet", stays: true, title: phrase("relics.pictureTabletThreeAnimals"), text: phrase("relics.threeAnimalsLeftRight") },
    { id: "mirror", place: "firesite", spot: "mirror", model: "mirror", title: phrase("relics.volcanicGlassMirror"), text: phrase("relics.blackSmoothLakeNight") },
    { id: "sandals", place: "firesite", spot: "sandals", model: "sandals", title: phrase("relics.twoSandals"), text: phrase("relics.setNeatlySideSide") },
    { id: "tally", place: "firetemple", at: [-24.6, -4.44, -52.7], model: "knots", title: phrase("relics.cordQuietDays"), text: phrase("relics.oneKnotEveryDay") },
    { id: "spring", place: "firetemple", at: [25.2, -4.7, -47.0], stays: true, title: phrase("relics.benchWarmSpring"), text: phrase("relics.handsCarvedIntoStone") },
    { id: "heart", place: "firetemple", at: [0, -7.36, -91.6], model: "heart", title: phrase("relics.heartFireMountain"), text: phrase("relics.stoneVolcanicGlassEmbers") },
    { id: "farewell", place: "firetemple", at: [0, -6.9, -111.9], stays: true, title: phrase("relics.tabletLastPriestess"), text: phrase("relics.womanStandsAloneBefore") },
    { id: "wayman", place: "relic2", at: [0, 0.9, 2.0], stays: true, title: phrase("relics.stoneWaymarker"), text: phrase("relics.figureStretchesOutArm") },
    { id: "bighead", place: "relic", at: [0, 0.9, 2.3], stays: true, title: phrase("relics.sleepingGiant"), text: phrase("relics.headLargerThanPerson") },
    { id: "sunstone", place: "relic1", at: [0, 1.0, 1.6], stays: true, title: phrase("relics.sunstone"), text: phrase("relics.twelveNotchesRunAround") },
    { id: "fallenking", place: "relic4", at: [1.6, 0.5, 1.4], stays: true, title: phrase("relics.toppledKing"), text: phrase("relics.feetStillStandBase") },
    { id: "earthsnake", place: "relic8", at: [1.3, 0.6, 2.9], stays: true, title: phrase("relics.snakeBeneathEarth"), text: phrase("relics.risesOutGroundDives") },
    { id: "albatros", place: "flotsam", at: [3, 1.7, -25.5], stays: true, title: phrase("relics.nameboardAlbatros"), text: phrase("relics.someoneSetBoardUp") },
    { id: "campnote", place: "flotsam", at: [-24.0, -28.9], model: "paper", title: phrase("relics.noteCamp"), text: phrase("relics.may121903Waited") },
    { id: "lifeboat", place: "flotsam", at: [26.4, 1.5, -24.4], stays: true, title: phrase("relics.lifeboatNumber2"), text: phrase("relics.keelUpHoleHull") },
    { id: "balloon", place: "balloon", at: [0.4, 2.0, 6.4], stays: true, title: phrase("relics.basketAurora"), text: phrase("relics.swaysRopesLittleBurner") },
    { id: "flightlog", place: "balloon", at: [2.7, 8.6], model: "book", title: phrase("relics.idaWolffsFlightLog"), text: phrase("relics.august31902Above") }
  ];
  /* Supplies: opened once, contents go into the bag. */
  var STORES = [
    { id: "s-cliff", place: "cliffCave4", at: [1.4, -8.4], model: "jar", loot: { grain: 6, coconut: 2 }, title: phrase("relics.storageJar") },
    { id: "s-mine", place: "mine", at: [-1.8, -34.4], model: "crate", loot: { wood: 5, stone: 4 }, title: phrase("relics.toolbox") },
    { id: "s-pool", place: "cave2", at: [5.0, -23.4], model: "jar", loot: { grain: 4, shell: 2 }, title: phrase("relics.oldJar") },
    { id: "s-crack", place: "cave", at: [-7.0, -24.0], model: "crate", loot: { wood: 6 }, title: phrase("relics.treasureHuntersChest") },
    { id: "s-ship", place: "ship", ship: [-4.6, -4.6, 0.6], floor: true, model: "chest", loot: { stone: 6, shell: 5, wood: 3 }, title: phrase("relics.chestHold") },
    { id: "s-deck", place: "ship", ship: [-13.9, 1.4, 2.9], model: "crate", loot: { wood: 6 }, title: phrase("relics.carpentersChest") },
    { id: "s-village", place: "village", at: [2.6, 3.5, -17.2], model: "jar", loot: { grain: 8, fish: 1 }, title: phrase("relics.fishermensStorageJar") },
    { id: "s-fort", place: "fortress", at: [-10.6, 0, 3.6], model: "jar", loot: { grain: 5, stone: 2 }, title: phrase("relics.guardsJar") },
    { id: "s-smith", place: "settlement", spot: "engine", model: "crate", loot: { metalParts: 4, ironBar: 1 }, title: phrase("relics.engineersChest") },
    { id: "s-miner", place: "settlement", spot: "food", model: "crate", loot: { grain: 6, saltedMeat: 2 }, title: phrase("relics.provisionsChest") },
    { id: "s-powder", place: "settlement", spot: "powder", model: "crate", loot: { sulfur: 3, coal: 3 }, title: phrase("relics.chestPowderHouse") },
    { id: "s-stope", place: "colliery", at: [25.6, -66.2], model: "crate", loot: { coal: 5, ironOre: 3 }, title: phrase("relics.hewersChest") },
    { id: "s-deep", place: "colliery", at: [0.2, -93.4], model: "chest", loot: { goldNugget: 3, quartz: 4 }, title: phrase("relics.chestDeepChamber") },
    { id: "s-shrine", place: "firesite", spot: "jar", model: "jar", loot: { grain: 6, torch: 2 }, title: phrase("relics.jarOfferings") },
    { id: "s-priest", place: "firesite", spot: "store", model: "jar", loot: { clay: 6, grain: 4 }, title: phrase("relics.priestsStorageJar") },
    { id: "s-ember", place: "firetemple", at: [-26.4, -51.6], model: "jar", loot: { sulfur: 4, charcoal: 4 }, title: phrase("relics.jarYellowPowder") },
    { id: "s-fire", place: "firetemple", at: [0, -110.4], model: "chest", loot: { goldNugget: 5, quartz: 3 }, title: phrase("relics.chestBehindFire") },
    { id: "s-hut", place: "relic9", at: [2.2, -1.4], model: "jar", loot: { grain: 5, clay: 3 }, title: phrase("relics.jarForestRuin") },
    { id: "s-pillar", place: "relic3", at: [0.4, 0.6], model: "jar", loot: { torch: 2, shell: 2 }, title: phrase("relics.jarBetweenColumns") },
    { id: "s-galley", place: "flotsam", at: [-23.7, -32.0], model: "chest", loot: { bread: 3, saltedMeat: 3, orange: 4, pan: 1 }, title: phrase("relics.cooksChest") },
    { id: "s-carpenter", place: "flotsam", at: [23.6, -23.2], model: "chest", loot: { metalParts: 3, rope: 2, ironBar: 1 }, title: phrase("relics.shipsCarpentersChest") },
    { id: "s-cargo", place: "flotsam", at: [-12.6, -24.6], model: "crate", loot: { grain: 10, salt: 4, saltedFish: 2 }, title: phrase("relics.cargoCrate") },
    { id: "s-lamps", place: "flotsam", at: [10.2, -23.4], model: "crate", loot: { torch: 3, coal: 4, sleepMat: 1 }, title: phrase("relics.crateHold") },
    { id: "s-tide1", place: "flotsam1", at: [-1.2, -20.4], model: "crate", loot: { wood: 4, orange: 2 }, title: phrase("relics.washedUpCrate") },
    { id: "s-tide2", place: "flotsam2", at: [-1.2, -20.4], model: "crate", loot: { wood: 4, bread: 1 }, title: phrase("relics.washedUpCrate") },
    { id: "s-pilot", place: "balloon", at: [-1.3, 8.2], model: "chest", loot: { bread: 2, smokedMeat: 2, apple: 3, sleepMat: 1 }, title: phrase("relics.balloonistsTravelTrunk") },
    { id: "s-ballast", place: "balloon", at: [4.6, 5.2], model: "crate", loot: { rope: 3, coal: 4, metalParts: 2 }, title: phrase("relics.toolboxAurora") }
  ];

  /* The opened gate of the temple is kept along with the finds. */
  var GATE = "sungate", DISCS = 3;
  /* So is the fall of rock in the great mine, once it is cleared away. */
  var FALL = "minefall";
  /* And the gate of fire in the volcano, once all three bowls burned. */
  var FIRE = "firegate";

  class RelicLog {
    constructor() { this.found = {}; }
    static all() { return FINDS.concat(STORES); }
    static get(id) { return RelicLog.all().filter(function (r) { return r.id === id; })[0] || null; }
    has(id) { return !!this.found[id]; }
    /** Marks a find; false when it was found before or does not exist. */
    add(id) {
      if (this.found[id] || !(RelicLog.get(id) || id === FALL || id === FIRE || id === GATE && this.discs() >= DISCS)) return false;
      return (this.found[id] = true);
    }
    count() { var self = this; return FINDS.filter(function (f) { return self.found[f.id]; }).length; }
    total() { return FINDS.length; }
    discs() { var self = this; return FINDS.filter(function (f) { return f.disc && self.found[f.id]; }).length; }
    serialize() { return Object.keys(this.found); }
    restore(list) {
      var self = this;
      this.found = {};
      if (!Array.isArray(list)) return;
      list.forEach(function (id) { if (id !== GATE) self.add(String(id)); });
      if (list.indexOf(GATE) >= 0) this.add(GATE);
    }
  }
  RelicLog.GATE = GATE;
  RelicLog.FALL = FALL;
  RelicLog.FIRE = FIRE;
  RelicLog.DISCS = DISCS;
  RelicLog.FINDS = FINDS;
  RelicLog.STORES = STORES;

  InselAdventure.RelicLog = RelicLog;
  if (typeof module !== "undefined" && module.exports) module.exports = { RelicLog: RelicLog };
})(typeof globalThis !== "undefined" ? globalThis : this);
