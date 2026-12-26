/**
 * Insel Adventure - domain core.
 *
 * This file intentionally has no DOM and no Three.js dependency. It owns
 * configuration, catalogs and pure game rules so they can be reasoned about
 * and tested without rendering the island. Presentation code lives in
 * game-app.js and translates these rules into meshes and HUD elements.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /** Small numeric helpers shared by domain and presentation code. */
  class MathUtils {
    static clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    static clamp01(value) {
      return value < 0 ? 0 : value > 1 ? 1 : value;
    }

    static lerp(a, b, t) {
      return a + (b - a) * t;
    }

    /** Smoothstep with the same argument order as the original game code. */
    static smooth(edge0, edge1, value) {
      var t = MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
      return t * t * (3 - 2 * t);
    }

    /** Shortest signed turn from one heading to another, -PI..PI. */
    static turn(from, to) {
      return Math.atan2(Math.sin(to - from), Math.cos(to - from));
    }
  }

  /** Deterministic random source used for reproducible world generation. */
  class SeededRandom {
    /** The same source as a plain function returning the next number. */
    static source(seed) {
      var random = new SeededRandom(seed);
      return function () { return random.next(); };
    }

    constructor(seed) {
      this.state = seed | 0;
    }

    next() {
      var seed = this.state = this.state + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }

    range(min, max) {
      return min + this.next() * (max - min);
    }

    pick(values) {
      return values[Math.floor(this.next() * values.length)];
    }

    /** Triangular distribution in [-1, 1], useful for clustered placement. */
    gauss() {
      return this.next() + this.next() - 1;
    }
  }

  /**
   * Central, documented game configuration.
   *
   * The island size is a first-class parameter. Authored world features are
   * stored once at the normal scale in terrain-model.js and scaled from
   * `scale`; object sizes such as the player and buildings stay physical.
   * Tree and forest parameters are also centralized here so balance changes
   * do not require hunting through rendering code.
   */
  class GameConfig {
    constructor(islandSizeId, overrides) {
      var preset = GameConfig.PRESETS[GameConfig.normalizeIslandSize(islandSizeId)];
      var options = overrides || {};

      this.islandSize = preset.id;
      this.islandLabel = preset.label;
      this.scale = preset.scale;
      this.areaScale = this.scale * this.scale;
      this.heightScale = Math.pow(this.scale, 0.5);

      // World dimensions. Normal preserves the previous island: coast radius
      // 1980 units and a minimum coast-to-coast walk of more than 10 minutes
      // at the unchanged walking speed of 6 units per second.
      this.baseCoastRadius = 1980;
      this.coastRadius = this.baseCoastRadius * this.scale;
      this.terrainSize = 4700 * this.scale;
      this.terrainSegments = MathUtils.clamp(
        Math.round(704 * Math.sqrt(this.scale)), 440, 880);
      this.walkSpeed = 6.0;
      this.sprintSpeed = 9.2;
      this.seed = 20261212;

      // Gothic-like relief: high plateaus, cliff bands and deep river
      // gorges. `cliffStrength` is how much of a band becomes a wall.
      this.cliffStrength = options.cliffStrength == null ? 0.72 : options.cliffStrength;
      this.cliffStep = 27 * this.heightScale;
      this.coastalCliffHeight = 24 * this.heightScale;
      this.peakHeightMultiplier = 1.82;
      this.ridgeHeightMultiplier = 1.95;
      this.plateauHeightMultiplier = 1.55;

      // Forest balance. targetForestDensity is the density of spots where a
      // tree could grow (about one per 3 m grid cell). TreeSpacingRules then
      // keeps only those with enough room, about a fifth of them. Changing
      // this value changes the ids of felled trees in old save games.
      this.forestDensityMultiplier =
        options.forestDensityMultiplier == null ? 50 : options.forestDensityMultiplier;
      this.baselineForestDensity = 0.0022;
      this.targetForestDensity =
        this.baselineForestDensity * this.forestDensityMultiplier;
      this.forestGrowthShare = 0.2;

      // Normal trees are twice their previous size. Giant trees are twice
      // their previous size again, i.e. roughly ten times an old normal tree
      // and five times a new normal tree.
      this.treeScale = options.treeScale == null ? 2 : options.treeScale;
      this.giantTreeScale = options.giantTreeScale == null ? 2 : options.giantTreeScale;

      Object.freeze(this);
    }

    /** Minimum straight-line coast-to-coast walking time in seconds. */
    get crossingSeconds() {
      return (2 * this.coastRadius * 0.945) / this.walkSpeed;
    }

    /** Scale an authored geographic distance into this island size. */
    distance(value) {
      return value * this.scale;
    }

    /** Scale an authored height threshold into this island size. */
    height(value) {
      return value * this.heightScale;
    }

    /** Scale a placement count so density per area stays constant. */
    areaCount(value) {
      return Math.max(1, Math.round(value * this.areaScale));
    }

    static normalizeIslandSize(value) {
      var id = String(value || "normal").toLowerCase()
        .replace("ß", "ss").replace("groß", "gross");
      var aliases = {
        small: "small", normal: "normal", medium: "normal", large: "large", huge: "huge",
        // German ids from older saves and links.
        klein: "small", gross: "large", riesig: "huge"
      };
      return aliases[id] || "normal";
    }

  }

  /** The one island of the game. The other sizes only prove in tests that the world scales. */
  GameConfig.ISLAND = "normal";
  GameConfig.PRESETS = Object.freeze({
    small: Object.freeze({ id: "small", label: "Klein", scale: 0.55 }),
    normal: Object.freeze({ id: "normal", label: "Normal", scale: 1 }),
    large: Object.freeze({ id: "large", label: "Groß", scale: 1.35 }),
    huge: Object.freeze({ id: "huge", label: "Riesig", scale: 1.7 })
  });

  /**
   * Static game catalogs. Labels are player-facing standard German; keys and
   * structure are English domain data.
   */
  var Catalogs = Object.freeze({
    /* What tree fruit and nuts do for hunger, thirst and health when eaten. */
    treeFruit: Object.freeze({
      apple: { hunger: 20, thirst: 7, health: 5, eaten: "Apfel gegessen. Knackig und süß!" },
      pear: { hunger: 20, thirst: 9, health: 5, eaten: "Birne gegessen. Weich und saftig!" },
      plum: { hunger: 12, thirst: 6, health: 4, eaten: "Pflaume gegessen. Süß und saftig!" },
      cherry: { hunger: 8, thirst: 5, health: 4, eaten: "Kirschen gegessen. Kerne ausgespuckt!" },
      orange: { hunger: 14, thirst: 14, health: 7, eaten: "Orange gegessen. Saftig, das löscht auch den Durst!" },
      walnut: { hunger: 18, thirst: 0, health: 5, eaten: "Walnuss geknackt und gegessen. Die gibt Kraft!" },
      chestnut: { hunger: 18, thirst: 0, health: 4, eaten: "Kastanie gegessen. Mehlig und sättigend!" },
      hazelnut: { hunger: 12, thirst: 0, health: 4, eaten: "Haselnuss geknackt und gegessen. Knusprig!" }
    }),
    items: Object.freeze({
      coconut: { label: "Kokosnuss", plural: "Kokosnüsse", give: 1, respawn: 90, verb: "sammeln" },
      apple: { label: "Apfel", plural: "Äpfel", give: 3, respawn: 150, verb: "pflücken" },
      pear: { label: "Birne", plural: "Birnen", give: 3, respawn: 150, verb: "pflücken" },
      plum: { label: "Pflaume", plural: "Pflaumen", give: 4, respawn: 150, verb: "pflücken" },
      cherry: { label: "Kirsche", plural: "Kirschen", give: 6, respawn: 150, verb: "pflücken" },
      orange: { label: "Orange", plural: "Orangen", give: 3, respawn: 150, verb: "pflücken" },
      walnut: { label: "Walnuss", plural: "Walnüsse", give: 5, respawn: 150, verb: "pflücken" },
      chestnut: { label: "Kastanie", plural: "Kastanien", give: 5, respawn: 150, verb: "pflücken" },
      hazelnut: { label: "Haselnuss", plural: "Haselnüsse", give: 6, respawn: 150, verb: "pflücken" },
      berry: { label: "Beeren", plural: "Beeren", give: 2, respawn: 80, verb: "pflücken" },
      wood: { label: "Holz", plural: "Holz", give: 2, respawn: 110, verb: "sammeln" },
      stone: { label: "Stein", plural: "Steine", give: 2, respawn: 110, verb: "sammeln" },
      fish: { label: "Fisch", plural: "Fische", give: 1, respawn: 150, verb: "fangen" },
      crab: { label: "Krebs", plural: "Krebse", give: 1, respawn: 180, verb: "aufnehmen" },
      frog: { label: "Frosch", plural: "Frösche", give: 1, respawn: 0, verb: "fangen" },
      worm: { label: "Regenwurm", plural: "Regenwürmer", give: 1, respawn: 0, verb: "ausgraben" },
      butterfly: { label: "Schmetterling", plural: "Schmetterlinge", give: 1, respawn: 0, verb: "fangen" },
      pan: { label: "Pfanne", plural: "Pfannen", give: 1, respawn: 0, verb: "schmieden" },
      rope: { label: "Seil", plural: "Seile", give: 1, respawn: 0, verb: "drehen" },
      ladder: { label: "Leiter", plural: "Leitern", give: 1, respawn: 0, verb: "bauen" },
      grilledFish: { label: "Grillfisch", plural: "Grillfische", give: 1, respawn: 0, verb: "grillen" },
      grilledCrab: { label: "Gegrillter Krebs", plural: "Gegrillte Krebse", give: 1, respawn: 0, verb: "grillen" },
      grilledFrog: { label: "Gegrillte Froschschenkel", plural: "Gegrillte Froschschenkel", give: 1, respawn: 0, verb: "grillen" },
      panFish: { label: "Bratfisch", plural: "Bratfische", give: 1, respawn: 0, verb: "braten" },
      panMeat: { label: "Steak", plural: "Steaks", give: 1, respawn: 0, verb: "braten" },
      panCrab: { label: "Gebratener Krebs", plural: "Gebratene Krebse", give: 1, respawn: 0, verb: "braten" },
      panFrog: { label: "Gebratene Froschschenkel", plural: "Gebratene Froschschenkel", give: 1, respawn: 0, verb: "braten" },
      islandPan: { label: "Inselpfanne", plural: "Inselpfannen", give: 1, respawn: 0, verb: "kochen" },
      starfish: { label: "Seestern", plural: "Seesterne", give: 1, respawn: 240, verb: "aufnehmen" },
      shell: { label: "Muschel", plural: "Muscheln", give: 1, respawn: 200, verb: "aufnehmen" },
      porcini: { label: "Steinpilz", plural: "Steinpilze", give: 1, respawn: 300, verb: "pflücken" },
      chanterelle: { label: "Pfifferling", plural: "Pfifferlinge", give: 1, respawn: 300, verb: "pflücken" },
      parasol: { label: "Parasol", plural: "Parasole", give: 1, respawn: 340, verb: "pflücken" },
      russula: { label: "Täubling", plural: "Täublinge", give: 1, respawn: 300, verb: "pflücken" },
      flyAgaric: { label: "Fliegenpilz", plural: "Fliegenpilze", give: 1, respawn: 340, verb: "pflücken" },
      daisy: { label: "Gänseblümchen", plural: "Gänseblümchen", give: 1, respawn: 240, verb: "pflücken" },
      poppy: { label: "Mohnblume", plural: "Mohnblumen", give: 1, respawn: 240, verb: "pflücken" },
      cornflower: { label: "Kornblume", plural: "Kornblumen", give: 1, respawn: 240, verb: "pflücken" },
      buttercup: { label: "Hahnenfuß", plural: "Hahnenfuß", give: 1, respawn: 240, verb: "pflücken" },
      lavender: { label: "Lavendel", plural: "Lavendel", give: 1, respawn: 280, verb: "pflücken" },
      clover: { label: "Kleeblüte", plural: "Kleeblüten", give: 1, respawn: 240, verb: "pflücken" },
      birchBark: { label: "Birkenrinde", plural: "Birkenrinde", give: 1, respawn: 0, verb: "schneiden" },
      reed: { label: "Schilf", plural: "Schilf", give: 2, respawn: 0, verb: "schneiden" },
      grain: { label: "Körner", plural: "Körner", give: 1, respawn: 0, verb: "ernten" },
      flour: { label: "Mehl", plural: "Mehl", give: 1, respawn: 0, verb: "mahlen" },
      bread: { label: "Brot", plural: "Brote", give: 1, respawn: 0, verb: "backen" },
      sleepMat: { label: "Matte", plural: "Matten", give: 1, respawn: 0, verb: "einrollen" },
      clay: { label: "Lehm", plural: "Lehm", give: 1, respawn: 0, verb: "ausgraben" },
      clayPot: { label: "Tongefäß", plural: "Tongefäße", give: 1, respawn: 0, verb: "herstellen" },
      birchGlue: { label: "Birkenkleber", plural: "Birkenkleber", give: 1, respawn: 0, verb: "herstellen" },
      torch: { label: "Fackel", plural: "Fackeln", give: 1, respawn: 0, verb: "herstellen" },
      branch: { label: "Ast", plural: "Äste", give: 1, respawn: 0, verb: "abschneiden" },
      grassTuft: { label: "Grasbüschel", plural: "Grasbüschel", give: 1, respawn: 0, verb: "schneiden" },
      arrow: { label: "Pfeil", plural: "Pfeile", give: 1, respawn: 0, verb: "herstellen" },
      meat: { label: "Rohes Fleisch", plural: "Rohes Fleisch", give: 1, respawn: 0, verb: "zerlegen" },
      roast: { label: "Braten", plural: "Braten", give: 1, respawn: 0, verb: "braten" },
      smokedFish: { label: "Geräucherter Fisch", plural: "Geräucherte Fische", give: 1, respawn: 0, verb: "räuchern" },
      smokedMeat: { label: "Geräuchertes Fleisch", plural: "Geräuchertes Fleisch", give: 1, respawn: 0, verb: "räuchern" },
      smokedCrab: { label: "Geräucherter Krebs", plural: "Geräucherte Krebse", give: 1, respawn: 0, verb: "räuchern" },
      coal: { label: "Kohle", plural: "Kohle", give: 1, respawn: 0, verb: "abbauen" },
      quartz: { label: "Quarzkristall", plural: "Quarzkristalle", give: 1, respawn: 0, verb: "abbauen" },
      ironOre: { label: "Eisenerz", plural: "Eisenerz", give: 1, respawn: 0, verb: "abbauen" },
      copperOre: { label: "Kupfererz", plural: "Kupfererz", give: 1, respawn: 0, verb: "abbauen" },
      sulfur: { label: "Schwefel", plural: "Schwefel", give: 1, respawn: 0, verb: "abbauen" },
      goldNugget: { label: "Goldklumpen", plural: "Goldklumpen", give: 1, respawn: 0, verb: "abbauen" },
      brick: { label: "Ziegel", plural: "Ziegel", give: 1, respawn: 0, verb: "brennen" },
      charcoal: { label: "Holzkohle", plural: "Holzkohle", give: 1, respawn: 0, verb: "köhlern" },
      ironBar: { label: "Eisenbarren", plural: "Eisenbarren", give: 1, respawn: 0, verb: "schmelzen" },
      copperBar: { label: "Kupferbarren", plural: "Kupferbarren", give: 1, respawn: 0, verb: "schmelzen" },
      metalParts: { label: "Metallteile", plural: "Metallteile", give: 1, respawn: 0, verb: "schmieden" },
      fishTrap: { label: "Fischreuse", plural: "Fischreusen", give: 1, respawn: 0, verb: "auslegen" },
      salt: { label: "Salz", plural: "Salz", give: 1, respawn: 0, verb: "sieden" },
      saltedFish: { label: "Gesalzener Fisch", plural: "Gesalzene Fische", give: 1, respawn: 0, verb: "salzen" },
      saltedMeat: { label: "Gesalzenes Fleisch", plural: "Gesalzenes Fleisch", give: 1, respawn: 0, verb: "salzen" }
    }),
    tools: Object.freeze({
      axe: { label: "Axt", cost: { wood: 3, stone: 2 }, craftTime: 3, desc: "Bäume fällen und Holz gewinnen" },
      shovel: { label: "Schaufel", cost: { wood: 2, stone: 3 }, craftTime: 3.5, desc: "Löcher graben, Äpfel pflanzen und auf Wiesen Regenwürmer als Angelköder ausgraben" },
      hammer: { label: "Hammer", cost: { wood: 4, stone: 3 }, craftTime: 4, desc: "Nötig für Bett, Schrank, Brunnen und dein eigenes Haus; zertrümmert große Felsen" },
      rod: { label: "Angel", cost: { wood: 4 }, craftTime: 4, desc: "Am Ufer auswerfen (Taste E), warten und beim Biss mit E einholen — ein Regenwurm hängt automatisch als Köder am Haken, ohne Köder beißt kein Fisch. Regenwürmer gräbst du mit der Schaufel auf Wiesen aus; wo Fische sichtbar sind, beißt es viel öfter" },
      knife: { label: "Messer", cost: { wood: 1, stone: 1 }, craftTime: 2.5, desc: "Schilf am Ufer und Birkenrinde von lebenden Birken schneiden (Taste 5, dann E)" },
      saw: { label: "Säge", cost: { wood: 1, stone: 2 }, craftTime: 3, desc: "Liegende Stämme in Stücke sägen (Taste 6, dann E): mehr Holz je Stück und weniger anstrengend als die Axt" },
      bow: { label: "Bogen", cost: { branch: 3, reed: 2 }, craftTime: 4, desc: "Mit Pfeilen schießen (Taste 7, dann E): ziele mit der Blickrichtung, der Pfeil fliegt im Bogen" },
      spear: { label: "Speer", cost: { branch: 2, stone: 1 }, craftTime: 3.5, desc: "Zum Jagen stoßen oder werfen (Taste 8, dann E): Hirsche, Wildschweine und Leguane. Schleich dich geduckt an (C) — bei ahnungslosen Tieren wirkt ein Treffer stärker. Den Speer wieder aufheben, die Beute mit dem Messer zerlegen" },
      sickle: { label: "Sichel", cost: { branch: 1, stone: 2 }, craftTime: 3, desc: "Schilf und hohes Gras schnell schneiden (Taste 9, dann E): mehr Ertrag, weniger Ausdauer" },
      trowel: { label: "Handschaufel", cost: { branch: 1, stone: 1 }, craftTime: 2.5, desc: "Klein graben, Lehm suchen und sammeln (Taste Q oder Inventar): wenig Ausdauer, ersetzt aber kein großes Loch und keinen Brunnen" },
      machete: { label: "Machete", cost: { branch: 1, stone: 3 }, craftTime: 3.5, desc: "Hohes Gras freischneiden und Äste von lebenden Bäumen abschneiden (Taste Q oder Inventar), ohne den Baum zu fällen" },
      bandsaw: { label: "Bandsäge", cost: { wood: 3, branch: 2, ironOre: 2 }, craftTime: 6, desc: "Nur damit lassen sich die ganz großen, uralten Riesenbäume fällen — Axt und normale Säge kommen durch den dicken Stamm nicht durch. Am liegenden Stamm gibt sie am meisten Holz (Taste Q oder Inventar)" },
      hoe: { label: "Hacke", cost: { wood: 2, stone: 2 }, craftTime: 3, desc: "Wiese zu einem Feld umackern und Körner säen (Taste Q oder Inventar, dann E)" },
      scythe: { label: "Sense", cost: { wood: 3, stone: 2 }, craftTime: 3.5, desc: "Reifes Getreide ernten und hohes Gras mähen (Taste Q oder Inventar, dann E)" },
      net: { label: "Kescher", cost: { branch: 2, grassTuft: 3 }, craftTime: 3, desc: "Frösche an ruhigen Fluss- und Seeufern und Schmetterlinge auf Blumenwiesen fangen (Taste Q oder Inventar, dann E). Schleich dich geduckt an (C), sonst springen die Frösche ins Wasser" },
      pickaxe: { label: "Spitzhacke", cost: { wood: 2, metalParts: 2 }, craftTime: 5, desc: "Schlägt Erz aus Adern, räumt Geröll weg und bricht Felsen doppelt so schnell wie der Hammer (Taste Q oder Inventar, dann E)" }
    }),
    toolOrder: Object.freeze(["axe", "shovel", "hammer", "rod", "knife", "saw", "bow", "spear", "sickle", "trowel", "machete", "bandsaw", "hoe", "scythe", "net", "pickaxe"]),
    /* Not in the kit everybody starts with: to be found, or made of iron. */
    foundTools: Object.freeze(["pickaxe"]),
    /* Hand-crafted materials. The clay pot is a work vessel for making
       birch glue at a campfire, not a drinking vessel. */
    recipes: Object.freeze({
      clayPot: { label: "Tongefäß", cost: { clay: 3 }, craftTime: 4,
        desc: "Arbeitsgefäß aus Lehm — zum Birkenkleber-Herstellen am Lagerfeuer, nicht zum Trinken" },
      birchGlue: { label: "Birkenkleber", cost: { birchBark: 2 }, craftTime: 6,
        requiresFire: true, requiresItem: "clayPot",
        desc: "Werkstoff aus Birkenrinde, im Tongefäß über dem Lagerfeuer ausgeschmolzen" },
      /* A torch is crafted ahead of time, never lit straight from a
         piece of wood: birch glue binds the head to the stick, and
         one batch makes two torches. Lighting one (key T) consumes
         it; it then burns for five minutes. */
      torch: { label: "Fackel", cost: { birchGlue: 1, wood: 1 }, craftTime: 3,
        yield: 2,
        desc: "Ergibt 2 Fackeln: Holzstab mit Birkenkleber-Kopf. Mit T anzünden, jede brennt fünf Minuten" },
      arrow: { label: "Pfeile", cost: { branch: 1, stone: 1, grassTuft: 1 }, craftTime: 2.5,
        yield: 3,
        desc: "Ergibt 3 Pfeile: Ast mit Steinspitze und Grasbüschel als Befiederung. Für den Bogen (Taste 7)" },
      /* Cord is twisted from long grass or, just as well, from reeds. */
      rope: { label: "Seil", cost: { grassTuft: 4 }, altCost: { reed: 3 }, craftTime: 4,
        desc: "Aus 4 Grasbüscheln oder 3 Schilf gedreht. Oben in einer Baumkrone festgebunden kommst du daran schnell wieder hinauf; auch für Leiter und Brunnen" },
      ladder: { label: "Leiter", cost: { wood: 3, branch: 4, rope: 2 }, craftTime: 8,
        desc: "Gut fünf Meter lang. An einen Baum oder eine Felswand anlehnen (dort G): So steigst du doppelt so schnell, sicher und fast ohne Anstrengung hinauf. An hohem Fels setzt du mehrere aufeinander. Du kannst sie wieder abnehmen und mitnehmen" },
      /* Bricks are fired in a furnace: clay plus one piece of fuel,
         wood first so rare coal is kept. One batch makes two. */
      brick: { label: "Ziegel", cost: { clay: 2 }, fuel: ["wood", "charcoal", "coal"],
        requiresFurnace: true, craftTime: 8, yield: 2,
        desc: "Ergibt 2 Ziegel: 2 Lehm mit 1 Holz, 1 Holzkohle oder 1 Kohle im Schmelzofen brennen — dafür musst du am Ofen stehen. Mit Holzkohle wird es heißer und ergibt 3 Ziegel. Baustoff für Fundamente und Wände aus Stein (Bauteile, Taste B)" },
      /* Charcoal is made in the kiln, slowly and with much smoke;
         it burns hotter than wood and is the forge fuel. */
      charcoal: { label: "Holzkohle", cost: { wood: 3 }, requiresKiln: true,
        craftTime: 20, yield: 2,
        desc: "Ergibt 2 Holzkohle: 3 Holz im Kohlenmeiler der Köhlerei langsam verkohlen lassen — dafür musst du in der Nähe bleiben. Heißer Brennstoff für Schmelzofen und Schmiede" },
      ironBar: { label: "Eisenbarren", cost: { ironOre: 2 },
        fuel: ["charcoal", "coal"], requiresForge: true, craftTime: 12, yield: 1,
        desc: "2 Eisenerz mit 1 Holzkohle oder 1 Kohle in der Schmiede schmelzen — dafür musst du an der Schmiede stehen. Holz allein wird dafür nicht heiß genug" },
      copperBar: { label: "Kupferbarren", cost: { copperOre: 2 },
        fuel: ["charcoal", "coal"], requiresForge: true, craftTime: 12, yield: 1,
        desc: "2 Kupfererz mit 1 Holzkohle oder 1 Kohle in der Schmiede schmelzen — dafür musst du an der Schmiede stehen" },
      metalParts: { label: "Metallteile", cost: { ironBar: 1, copperBar: 1 },
        requiresForge: true, craftTime: 10, yield: 4,
        desc: "Ergibt 4 Metallteile: 1 Eisenbarren und 1 Kupferbarren am Amboss der Schmiede zu Beschlägen schmieden. Für Türen, Böden und Treppen aus Stein (Bauteile, Taste B)" },
      /* Smoking: two raw pieces hang in the smokehouse over one
         piece of wood or charcoal and come out far more filling
         than raw, and they keep in the cabinet as a reserve. */
      smokedFish: { label: "Geräucherter Fisch", cost: { fish: 2 },
        fuel: ["wood", "charcoal"], requiresSmokehouse: true,
        craftTime: 18, yield: 2,
        desc: "Ergibt 2 geräucherte Fische: 2 rohe Fische mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräucherter Fisch macht deutlich satter als roher und lässt sich im Schrank als Vorrat einlagern" },
      smokedMeat: { label: "Geräuchertes Fleisch", cost: { meat: 2 },
        fuel: ["wood", "charcoal"], requiresSmokehouse: true,
        craftTime: 20, yield: 2,
        desc: "Ergibt 2-mal geräuchertes Fleisch: 2-mal rohes Fleisch mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräuchertes Fleisch macht deutlich satter als rohes und lässt sich im Schrank als Vorrat einlagern" },
      smokedCrab: { label: "Geräucherter Krebs", cost: { crab: 2 },
        fuel: ["wood", "charcoal"], requiresSmokehouse: true,
        craftTime: 16, yield: 2,
        desc: "Ergibt 2 geräucherte Krebse: 2 rohe Krebse mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräucherter Krebs macht deutlich satter als roher und lässt sich im Schrank als Vorrat einlagern" },
      flour: { label: "Mehl", cost: { grain: 3 }, craftTime: 3,
        desc: "Körner zwischen zwei Steinen gemahlen — zum Brotbacken (Taste B, Versorgung)" },
      roast: { label: "Braten", cost: { meat: 1 }, craftTime: 6, requiresFire: true,
        desc: "Rohes Fleisch vom Jagen, am Lagerfeuer gebraten. Macht richtig satt und gibt Kraft; im Schrank einlagerbar" },
      /* Grilled on a stick over the fire, one piece at a time. */
      grilledFish: { label: "Grillfisch", cost: { fish: 1 }, craftTime: 6, requiresFire: true,
        desc: "1 Fisch, am Stock über dem Lagerfeuer gegrillt. Macht satter als roh" },
      grilledCrab: { label: "Gegrillter Krebs", cost: { crab: 1 }, craftTime: 6, requiresFire: true,
        desc: "1 Krebs, am Stock über dem Lagerfeuer gegrillt. Macht satter als roh" },
      grilledFrog: { label: "Gegrillte Froschschenkel", cost: { frog: 1 }, craftTime: 6, requiresFire: true,
        desc: "1 Frosch, am Stock über dem Lagerfeuer gegrillt. Macht satter als roh" },
      /* The pan is forged once and never used up. It takes two pieces
         at a time and gets more out of them than the bare stick. */
      pan: { label: "Pfanne", cost: { ironBar: 1, branch: 1 }, craftTime: 8, requiresForge: true,
        desc: "Eiserne Bratpfanne mit Holzgriff, in der Schmiede gemacht. Damit brätst und kochst du am Lagerfeuer; sie wird nie verbraucht" },
      panFish: { label: "Bratfisch", cost: { fish: 2 }, requiresFire: true, requiresItem: "pan", craftTime: 8, yield: 2,
        desc: "Ergibt 2 Bratfische: 2 Fische, in der Pfanne am Lagerfeuer knusprig gebraten. Macht satter als gegrillt" },
      panMeat: { label: "Steak", cost: { meat: 2 }, requiresFire: true, requiresItem: "pan", craftTime: 8, yield: 2,
        desc: "Ergibt 2 Steaks: 2-mal rohes Fleisch, in der Pfanne am Lagerfeuer gebraten. Macht satter als der Braten am Stock" },
      panCrab: { label: "Gebratener Krebs", cost: { crab: 2 }, requiresFire: true, requiresItem: "pan", craftTime: 8, yield: 2,
        desc: "Ergibt 2 gebratene Krebse aus der Pfanne am Lagerfeuer. Macht satter als gegrillt" },
      panFrog: { label: "Gebratene Froschschenkel", cost: { frog: 2 }, requiresFire: true, requiresItem: "pan", craftTime: 8, yield: 2,
        desc: "Ergibt 2 Portionen: Schenkel von 2 Fröschen, in der Pfanne am Lagerfeuer gebraten. Macht satter als gegrillt" },
      islandPan: { label: "Inselpfanne", cost: { fish: 1, meat: 1, porcini: 1 }, requiresFire: true, requiresItem: "pan", craftTime: 12, yield: 2,
        desc: "Ergibt 2 Portionen: Fisch, Fleisch und Steinpilz zusammen in der Pfanne am Lagerfeuer gekocht. Das beste Essen der Insel" },
      bread: { label: "Brot", cost: { flour: 2 }, craftTime: 8, requiresFire: true,
        desc: "Am Lagerfeuer gebacken. Macht richtig satt und lässt sich im Schrank als Vorrat einlagern" },
      /* A woven fish trap is carried to the water and laid in the
         shallows; it then fishes passively until collected. */
      fishTrap: { label: "Fischreuse", cost: { branch: 4, reed: 4 }, craftTime: 6,
        desc: "Aus Ästen und Schilf geflochtene Reuse mit Schwimmer und Stange. Im Flachwasser von Meer, Fluss oder See auslegen (im Inventar oder mit leerer Hand und E) — sie fängt von selbst Fische und im Meer auch Krebse, bis du sie mit E leerst. Nach einigen Leerungen ist sie abgenutzt und lässt sich mit 2 Schilf und 1 Ast reparieren (Taste G an der Reuse)" },
      /* Salt is boiled from seawater in the salt pan: the pan must
         stand near the sea, and one firing over wood or charcoal
         leaves two portions of salt. */
      salt: { label: "Salz", cost: {}, fuel: ["wood", "charcoal"],
        requiresSaltPan: true, requiresSea: true, craftTime: 14, yield: 2,
        desc: "Ergibt 2 Salz: Meerwasser in der Salzsiedepfanne mit 1 Holz oder 1 Holzkohle einkochen — die Pfanne muss dafür nahe am Meer stehen, und du bleibst in der Nähe. Mit Salz machst du Fisch und Fleisch haltbar und sättigender" },
      saltedFish: { label: "Gesalzener Fisch", cost: { fish: 2, salt: 1 },
        craftTime: 4, yield: 2,
        desc: "Ergibt 2 gesalzene Fische: 2 rohe Fische mit 1 Salz einreiben. Macht deutlich satter als roher Fisch, hält als Vorrat im Schrank — macht aber durstig" },
      saltedMeat: { label: "Gesalzenes Fleisch", cost: { meat: 2, salt: 1 },
        craftTime: 4, yield: 2,
        desc: "Ergibt 2-mal gesalzenes Fleisch: 2-mal rohes Fleisch mit 1 Salz einreiben. Macht deutlich satter als rohes Fleisch, hält als Vorrat im Schrank — macht aber durstig" }
    }),
    recipeOrder: Object.freeze(["rope", "ladder", "clayPot", "birchGlue", "torch", "arrow", "brick", "charcoal", "ironBar", "copperBar", "metalParts", "smokedFish", "smokedMeat", "smokedCrab", "fishTrap", "salt", "saltedFish", "saltedMeat", "flour", "roast", "grilledFish", "grilledCrab", "grilledFrog", "pan", "panFish", "panMeat", "panCrab", "panFrog", "islandPan", "bread"]),
    /* one: accusative for sentences, built: entry in the logbook, clear: metres
       around it that stay free of the streamed forest. */
    buildings: Object.freeze({
      fire: { label: "Lagerfeuer", one: "ein Lagerfeuer", built: "Erstes Lagerfeuer gebaut", clear: 3.2, cost: { wood: 5, stone: 3 }, buildTime: 5, desc: "Wärmt dich in der Nacht — geht überall auf der Insel" },
      mat: { label: "Schilfmatte", one: "eine Schilfmatte", built: "Schilfmatte gebunden", clear: 3.0, cost: { reed: 6 }, buildTime: 4, desc: "Aus Schilf gebundene Schlafmatte. Lässt sich einrollen und mitnehmen — Schilf schneidest du mit dem Messer an Seen und Flüssen" },
      bed: { label: "Bett", one: "ein Bett", built: "Bett gebaut", clear: 3.6, cost: { wood: 10, stone: 0 }, buildTime: 8, desc: "Bequem schlafen und gut erholen", hammer: true },
      chest: { label: "Kiste", one: "eine Kiste", built: "Kiste gebaut", clear: 2.4, cost: { wood: 6, stone: 0 }, buildTime: 5, desc: "Einfache Holzkiste mit Deckel — Vorräte einlagern (12 Fächer), ganz ohne Hammer" },
      cabinet: { label: "Schrank", one: "einen Schrank", built: "Schrank gebaut", clear: 3.4, cost: { wood: 12, stone: 0 }, buildTime: 10, desc: "Holzschrank mit Türen und Regalen — Vorräte einlagern (24 Fächer)", hammer: true },
      /* Hut and house can no longer be built (building-mode.js does that now);
         older saves still have them, also half finished. */
      hut: { label: "Hütte", one: "eine Hütte", built: "Hütte gebaut", clear: 8.6, cost: { wood: 10, stone: 4 }, buildTime: 14, desc: "Groß genug zum Hineingehen und Schlafen", hammer: true },
      house: { label: "Haus", one: "ein Haus", built: "Haus gebaut", clear: 8.6, cost: { wood: 15, stone: 4 }, buildTime: 18, desc: "Richtiges Haus mit Fenstern, Schornstein und Veranda", hammer: true },
      well: { label: "Brunnen", one: "einen Brunnen", built: "Brunnen gebaut", clear: 3.8, cost: { wood: 0, stone: 12, rope: 1 }, buildTime: 12, desc: "Steinbrunnen mit Eimer am Seil und frischem Wasser — trinken und Trinkgefäß füllen", hammer: true, shovel: true },
      furnace: { label: "Schmelzofen", one: "einen Schmelzofen", built: "Schmelzofen gebaut", clear: 3.6, cost: { stone: 10, clay: 2 }, buildTime: 12, desc: "Ofen aus Stein und Lehm: Darin brennst du Ziegel aus Lehm mit Holz, Holzkohle oder Kohle (am Ofen E drücken). Ziegel sind Baustoff für Fundamente und Wände aus Stein", hammer: true },
      kiln: { label: "Köhlerei", one: "eine Köhlerei", built: "Köhlerei gebaut", clear: 4.0, cost: { wood: 8, stone: 4, clay: 2 }, buildTime: 12, desc: "Kohlenmeiler aus Holz, Erde und Stein: Darin verkohlt Holz langsam zu Holzkohle (an der Köhlerei E drücken) — heißer Brennstoff für Schmelzofen und Schmiede", hammer: true },
      forge: { label: "Schmiede", one: "eine Schmiede", built: "Schmiede gebaut", clear: 4.2, cost: { stone: 8, wood: 6, clay: 4 }, buildTime: 16, desc: "Schmiede aus Stein, Holz und Lehm mit Esse, Blasebalg und Amboss: Eisenerz und Kupfererz mit Holzkohle oder Kohle zu Barren schmelzen und Metallteile schmieden (an der Schmiede E drücken)", hammer: true },
      smokehouse: { label: "Räucherofen", one: "einen Räucherofen", built: "Räucherofen gebaut", clear: 3.9, cost: { stone: 6, wood: 6, clay: 3 }, buildTime: 14, desc: "Räucherkammer aus Stein, Holz und Lehm mit Feuerstelle unten und Stangen zum Aufhängen oben: Roher Fisch, rohes Fleisch und rohe Krebse werden hier über Holz- oder Holzkohlerauch zu haltbarem, besonders sättigendem Vorrat (am Räucherofen E drücken)", hammer: true },
      saltPan: { label: "Salzsiedepfanne", one: "eine Salzsiedepfanne", built: "Salzsiedepfanne gebaut", clear: 3.8, cost: { stone: 6, clay: 4, wood: 2 }, buildTime: 12, desc: "Flache Pfanne aus Stein und Lehm über einer eigenen Feuerstelle: Baue sie nahe am Meer und koche darin Meerwasser mit Holz oder Holzkohle zu Salz ein (an der Pfanne E drücken). Mit Salz machst du Fisch und Fleisch haltbar", hammer: true }
    }),
    /* Buildings something is made at (workshops.js). list: name in the save game;
       metres: reach of the player, collider, grass kept away, pits kept away, room
       other buildings leave; dot: colours on the map; warms: a hot one keeps the
       night cold away; makes: what is made there. */
    workshops: Object.freeze({
      furnace: { list: "furnaces", reach: 4.6, collider: 1.45, grass: 1.7, pit: 1.5, room: 2.0, dot: ["#b3552e", "#ffe2cc"], warms: true, makes: ["brick"] },
      kiln: { list: "kilns", reach: 5.0, collider: 1.85, grass: 1.9, pit: 1.8, room: 2.2, dot: ["#5d4a33", "#e8dcc2"], warms: false, makes: ["charcoal"] },
      forge: { list: "forges", reach: 5.2, collider: 1.9, grass: 2.0, pit: 1.9, room: 2.4, dot: ["#9aa2ab", "#ffffff"], warms: true, makes: ["ironBar", "copperBar", "metalParts", "pan"] },
      smokehouse: { list: "smokehouses", reach: 5.0, collider: 1.55, grass: 1.8, pit: 1.7, room: 2.1, dot: ["#b5763a", "#fff2d8"], warms: true, makes: ["smokedFish", "smokedMeat", "smokedCrab"] },
      saltPan: { list: "saltPans", reach: 5.0, collider: 1.6, grass: 1.8, pit: 1.7, room: 2.0, dot: ["#f7f3e8", "#a9714b"], warms: true, makes: ["salt"] }
    }),
    buildOrder: Object.freeze(["fire", "mat", "bed", "chest", "cabinet", "well", "furnace", "kiln", "forge", "smokehouse", "saltPan"]),
    vesselCraftTime: 2.5
  });

  /** Inventory rules operating on the plain serializable game state. */
  class Inventory {
    constructor(state) {
      this.state = state;
    }

    canAfford(cost) {
      var inv = this.state.inv;
      return Object.keys(cost || {}).every(function (type) {
        return (inv[type] || 0) >= (cost[type] || 0);
      });
    }

    pay(cost) {
      if (!this.canAfford(cost)) return false;
      var inv = this.state.inv;
      Object.keys(cost || {}).forEach(function (type) {
        inv[type] = (inv[type] || 0) - (cost[type] || 0);
      });
      return true;
    }
  }

  /** Tool-belt rules: ownership and the currently equipped tool. */
  class ToolBelt {
    constructor(state) {
      this.state = state;
    }

    owns(type) {
      return !!this.state.tools[type];
    }

    equip(type) {
      /* Bare hands ("hand") are always available and mean no tool. */
      if (type !== "hand" && !this.owns(type)) return false;
      this.state.tools.equipped = type;
      this.state.tools.stowed = null;
      return true;
    }

    /**
     * Deliberate selection (belt tap, number key, inventory, cycle).
     * On land it equips at once. While swimming or diving the hand
     * stays empty - no tool is held or usable in deep water - and
     * the choice is only remembered: it is what gets re-equipped
     * back on land, replacing whatever was stowed on entering the
     * water. Selecting the bare hand in the water remembers nothing.
     */
    select(type, inWater) {
      if (type !== "hand" && !this.owns(type)) return false;
      if (inWater) {
        this.state.tools.equipped = "hand";
        this.state.tools.stowed = type === "hand" ? null : type;
      } else {
        this.state.tools.equipped = type;
        this.state.tools.stowed = null;
      }
      return true;
    }

    /**
     * Swimming or diving starts: the equipped tool goes back on the
     * belt (never lost) and is remembered for the way out. Already
     * empty hands keep any earlier deliberate selection untouched.
     * Returns the stowed tool, or null.
     */
    stowForSwim() {
      var equipped = this.state.tools.equipped;
      if (equipped && equipped !== "hand" && this.owns(equipped)) {
        this.state.tools.stowed = equipped;
      }
      this.state.tools.equipped = "hand";
      return this.state.tools.stowed || null;
    }

    /**
     * Back on land (wading out, respawning, loading ashore): the
     * remembered tool is re-equipped, unless the player deliberately
     * chose the bare hand meanwhile. Returns what is now equipped.
     */
    restoreAfterSwim() {
      var stowed = this.state.tools.stowed;
      this.state.tools.stowed = null;
      if (stowed && this.owns(stowed)) {
        this.state.tools.equipped = stowed;
      }
      return this.state.tools.equipped;
    }

    grant(type, equip) {
      this.state.tools[type] = true;
      if (equip !== false) this.state.tools.equipped = type;
    }
  }

  /**
   * Storage rules for one placed cabinet ("Schrank") or chest ("Kiste").
   *
   * A cabinet has 24 compartments (slots), a chest 12; each holds up to
   * 20 units of a single stackable item type. Tools and weapons can be
   * stored too: each one takes a whole compartment, leaves the tool
   * belt (equipped/stowed cleared) and comes back onto the belt when
   * taken out again. The drinking vessel stays with the player. Every
   * cabinet owns its own `contents` object;
   * transfers move an amount that is computed up front and then applied
   * to both sides, so items are never lost or duplicated, including
   * when the cabinet is (nearly) full: only what fits is deposited.
   */
  class CabinetStorage {
    constructor(contents, slots) {
      this.slots = slots || CabinetStorage.SLOTS;
      this.contents = CabinetStorage.normalize(contents, this.slots);
    }

    /** Slots occupied by the current contents. */
    usedSlots() {
      var slots = 0;
      CabinetStorage.STORABLE.forEach(function (type) {
        slots += CabinetStorage.isTool(type)
          ? this.contents[type]
          : Math.ceil(this.contents[type] / CabinetStorage.STACK_SIZE);
      }, this);
      return slots;
    }
    static isTool(type) {
      return CabinetStorage.TOOLS.indexOf(type) >= 0;
    }

    freeSlots() {
      return Math.max(0, this.slots - this.usedSlots());
    }

    /** How many more units of `type` fit right now. */
    freeCapacityFor(type) {
      if (CabinetStorage.isTool(type)) return this.freeSlots();
      if (CabinetStorage.ITEMS.indexOf(type) < 0) return 0;
      var count = this.contents[type];
      var partial = count % CabinetStorage.STACK_SIZE;
      var roomInOpenSlot = partial === 0 ? 0 : CabinetStorage.STACK_SIZE - partial;
      return roomInOpenSlot + this.freeSlots() * CabinetStorage.STACK_SIZE;
    }

    /**
     * Move up to `amount` units of `type` from the player inventory
     * object `inv` into this cabinet. Returns the amount actually
     * moved (limited by what the player carries and what fits).
     */
    deposit(inv, type, amount) {
      var moved = Math.max(0, Math.min(
        Math.floor(amount) || 0,
        Math.floor(inv[type]) || 0,
        this.freeCapacityFor(type)));
      if (moved > 0) {
        inv[type] -= moved;
        this.contents[type] += moved;
      }
      return moved;
    }

    /**
     * Move up to `amount` units of `type` from this cabinet back into
     * the player inventory object `inv`. Returns the amount moved.
     */
    withdraw(inv, type, amount) {
      if (CabinetStorage.ITEMS.indexOf(type) < 0) return 0;
      var moved = Math.max(0, Math.min(
        Math.floor(amount) || 0,
        this.contents[type]));
      if (moved > 0) {
        this.contents[type] -= moved;
        inv[type] = (Math.floor(inv[type]) || 0) + moved;
      }
      return moved;
    }

    /**
     * Put the tool `type` from the belt (`tools` state) into this
     * storage: it leaves the belt, and an equipped or swim-stowed
     * tool becomes the bare hand. Returns 1 when it moved.
     */
    depositTool(tools, type) {
      if (!CabinetStorage.isTool(type) || !tools || !tools[type]) return 0;
      if (this.freeCapacityFor(type) < 1) return 0;
      tools[type] = false;
      if (tools.equipped === type) tools.equipped = "hand";
      if (tools.stowed === type) tools.stowed = null;
      this.contents[type] += 1;
      return 1;
    }

    /**
     * Take a stored tool back onto the belt. Refused while the same
     * tool is already on the belt, so a spare stays stored instead
     * of merging into the one carried. Returns 1 when it moved.
     */
    withdrawTool(tools, type) {
      if (!CabinetStorage.isTool(type) || !tools || tools[type]) return 0;
      if (this.contents[type] < 1) return 0;
      this.contents[type] -= 1;
      tools[type] = true;
      return 1;
    }

    /** Plain serializable copy for the save game. */
    serialize() {
      var out = {};
      CabinetStorage.STORABLE.forEach(function (type) {
        out[type] = this.contents[type];
      }, this);
      return out;
    }

    /**
     * Sanitize arbitrary (e.g. loaded) contents: known item types only,
     * non-negative integers, and never more than the slot capacity.
     * Excess from a corrupt save is trimmed item by item.
     */
    static normalize(contents, slots) {
      var out = {};
      var slotsLeft = slots || CabinetStorage.SLOTS;
      CabinetStorage.STORABLE.forEach(function (type) {
        var raw = contents && typeof contents === "object" ? Number(contents[type]) : 0;
        var count = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
        if (CabinetStorage.isTool(type)) {
          /* A tool takes a whole compartment, never a stack. */
          count = Math.min(count, slotsLeft);
          out[type] = count;
          slotsLeft -= count;
          return;
        }
        var maxHere = slotsLeft * CabinetStorage.STACK_SIZE;
        count = Math.min(count, maxHere);
        out[type] = count;
        slotsLeft -= Math.ceil(count / CabinetStorage.STACK_SIZE);
      });
      return out;
    }
  }
  CabinetStorage.SLOTS = 24;
  CabinetStorage.CHEST_SLOTS = 12;
  CabinetStorage.STACK_SIZE = 20;
  CabinetStorage.ITEMS = Object.freeze(
    ["coconut", "apple", "berry", "wood", "stone",
     "fish", "crab", "starfish", "shell",
     "porcini", "chanterelle", "parasol", "russula", "flyAgaric",
     "daisy", "poppy", "cornflower", "buttercup", "lavender", "clover",
     "birchBark", "clay", "clayPot", "birchGlue", "torch", "reed", "sleepMat",
     "branch", "grassTuft", "arrow", "meat",
     "coal", "quartz", "ironOre", "copperOre", "sulfur", "goldNugget", "brick",
     "charcoal", "ironBar", "copperBar", "metalParts", "grain", "smokedFish", "smokedMeat", "smokedCrab", "flour", "bread", "roast",
     "pear", "plum", "cherry", "orange", "walnut", "chestnut", "hazelnut",
     "fishTrap", "salt", "saltedFish", "saltedMeat", "frog", "worm", "butterfly",
     "pan", "grilledFish", "grilledCrab", "grilledFrog", "panFish", "panMeat", "panCrab", "panFrog", "islandPan", "rope", "ladder"]);
  /* Tools/weapons that can be stored, in belt order. Kept apart from
     ITEMS: they are no stackable inventory entries, so the inventory,
     the starter kit and the carried counts never see them. */
  CabinetStorage.TOOLS = Catalogs.toolOrder;
  CabinetStorage.STORABLE = Object.freeze(CabinetStorage.ITEMS.concat(CabinetStorage.TOOLS));

  /**
   * Rules for designated large boulders that can be smashed with the
   * hammer. Terrain, cliffs and mountains are never destructible -
   * only these boulder objects. Bigger boulders hold more material
   * (more hits); every hit yields a uniform random 1-3 stones.
   */
  class BoulderRules {
    /** Hits a boulder of the given size (radius scale) withstands. */
    static maxHits(size) {
      return MathUtils.clamp(Math.round(size * size * 1.7), 6, 20);
    }

    /** Stones from one hammer hit: uniform 1, 2 or 3. */
    static yieldFor(randomValue) {
      var r = randomValue == null ? Math.random() : randomValue;
      return 1 + Math.min(2, Math.floor(MathUtils.clamp(r, 0, 0.999999) * 3));
    }

    /** Remaining visual/collision scale for a damaged boulder. */
    static scaleFor(hitsLeft, maxHits) {
      if (hitsLeft <= 0) return 0;
      return 0.55 + 0.45 * (hitsLeft / Math.max(1, maxHits));
    }
  }

  /**
   * Organic tree age/size distribution for the forest.
   *
   * Instead of uniform tree heights, every tree gets an age factor
   * (relative to a mature tree of its species) from a continuous
   * distribution with recognizable age classes: young saplings,
   * half-grown trees, mature trees, large old trees, occasional
   * huge veterans and rare ancient giants that reach about twice
   * the previous maximum height (in addition to the landmark
   * giants). The caller mixes a per-tree random roll with grove
   * noise and a forest-edge bias, so age classes form natural
   * clusters and saplings favour clearings and edges instead of a
   * checkerboard. Because the grove noise can push the roll past 1,
   * the ancient threshold sits above 1: that keeps ancient giants
   * rare (a few per thousand trees) instead of several percent.
   * Approximate shares: 16% saplings, 26% half-grown, 48% mature,
   * 8% large, 3% huge, 0.3% ancient.
   */
  class TreeAgeRules {
    /**
     * @param roll 0..1 age roll (random mixed with grove/edge bias)
     * @param within 0..1 continuous variation inside the age class
     * @returns {{factor:number, ageClass:string}}
     */
    static ageFor(roll, within) {
      var r = MathUtils.clamp(roll, 0, 1.3);
      var w = MathUtils.clamp(within, 0, 1);
      if (r < 0.16) return { factor: 0.16 + w * 0.18, ageClass: "sapling" };
      if (r < 0.42) return { factor: 0.42 + w * 0.26, ageClass: "half" };
      if (r < 0.90) return { factor: 0.78 + w * 0.44, ageClass: "mature" };
      if (r < 0.985) return { factor: 1.30 + w * 0.35, ageClass: "large" };
      if (r < 1.12) return { factor: 1.80 + w * 0.50, ageClass: "huge" };
      /* Ancient giants: up to about twice the old maximum factor. */
      return { factor: 2.70 + w * 1.70, ageClass: "ancient" };
    }

    /**
     * Relative trunk thickness: saplings are slim, veterans massive.
     * Ancient giants keep thickening, but slower than their height
     * grows, so they read as towering old trees and not as barrels.
     */
    static trunkWidthFactor(factor) {
      if (factor < 1) return 0.55 + 0.45 * factor;
      if (factor <= 2.3) return 1 + (factor - 1) * 0.28;
      return 1.364 + (factor - 2.3) * 0.18;
    }

    /** Relative crown width: young crowns are small, old ones broad. */
    static crownFactor(factor) {
      if (factor < 1) return 0.68 + 0.32 * factor;
      if (factor <= 2.3) return 1 + (factor - 1) * 0.16;
      return 1.208 + (factor - 2.3) * 0.10;
    }

    /**
     * Felling hits scaled by size; saplings fall in 1-2 hits and an
     * ancient giant is a long job with the axe.
     */
    static hitsFor(factor, matureHits) {
      return Math.max(1, Math.round(
        matureHits * MathUtils.clamp(factor, 0.22, 4.4)));
    }

    /** Wood yield scaled by size; tiny saplings give almost none. */
    static woodFor(factor, matureWood) {
      if (factor < 0.25) return 0;
      if (factor < 0.42) return 1;
      return Math.max(1, Math.round(
        matureWood * MathUtils.clamp(factor * factor, 0.18, 8)));
    }
  }

  /**
   * How much ground a tree needs. Two trees never stand closer than the sum
   * of their radii: about 5.5 m between grown broadleaf trees, less between
   * young ones, pines and palms, and a wide clearing around an ancient
   * giant, whose crown shades everything under it.
   */
  class TreeSpacingRules {
    static radiusFor(height, kind) {
      var h = Math.min(height, 75);
      if (kind === "pine") return 0.7 + 0.125 * h;
      if (kind === "palm") return 0.6 + 0.09 * h;
      return 0.8 + 0.17 * h;
    }
  }

  /** Day/night clock rules. One game day lasts 20 real minutes. */
  class TimeSystem {
    static isNight(state) {
      return state.hour >= 19.2 || state.hour < 6.2;
    }

    /**
     * Season of a game day: fifteen days each, day 1 starts in spring,
     * then summer, autumn, winter, and spring again on day 61.
     */
    static seasonForDay(day) {
      var seasons = ["Frühling", "Sommer", "Herbst", "Winter"];
      return seasons[TimeSystem.seasonIndexForDay(day)];
    }

    /** 0 spring, 1 summer, 2 autumn, 3 winter; day 1 starts in spring. */
    static seasonIndexForDay(day) {
      return Math.floor(TimeSystem.dayOfYear(day) / 15);
    }

    /** Day within the sixty-day year, 0..59 (day 1 is 0). */
    static dayOfYear(day) {
      var n = Math.floor(day) || 1;
      return ((n - 1) % 60 + 60) % 60;
    }

    /**
     * Nights that stay warm: late spring (the last five days), all of
     * summer and early autumn (the first five days). `day` is the day
     * the evening belongs to, so the warm spell is one unbroken run of
     * nights from the evening of spring day 11 to the morning after
     * autumn day 5.
     */
    static warmNight(day) {
      var ofYear = TimeSystem.dayOfYear(day);
      return ofYear >= 10 && ofYear < 35;
    }

    /** Night cold that can hurt: a night outside the warm spell. */
    static coldNight(state) {
      if (!TimeSystem.isNight(state)) return false;
      var evening = state.hour >= 19.2 ? state.day : state.day - 1;
      return !TimeSystem.warmNight(evening);
    }

    static absoluteHours(state) {
      return (state.day - 1) * 24 + state.hour;
    }

    /** Advance time and return transition flags for presentation feedback. */
    static advance(state, dt) {
      var previousHour = state.hour;
      state.hour += dt * (24 / 1200);
      var newDay = false;
      if (state.hour >= 24) {
        state.hour -= 24;
        state.day++;
        newDay = true;
      }
      if (TimeSystem.isNight(state)) state.wasNight = true;
      var survivedNight = state.wasNight && previousHour < 6.5 && state.hour >= 6.5;
      if (survivedNight) state.wasNight = false;
      return { previousHour: previousHour, newDay: newDay, survivedNight: survivedNight };
    }

    /**
     * Jump to the next occurrence of `hour`. The day only changes when
     * midnight lies in between: after 24:00 advance() already counted it.
     */
    static skipToMorning(state, hour) {
      if (state.hour >= hour) state.day++;
      state.hour = hour;
      state.wasNight = false;
    }
  }

  /**
   * Heat near lava: how strong it is at a distance from its edge, and
   * what it does. The share is 1 at the edge and fades to nothing at
   * the range; the damage grows with its square, so standing back a
   * few metres already helps a lot. Touching lava is death at once.
   */
  class HeatRules {
    static fromDistance(distance, range) {
      if (!(range > 0)) return 0;
      return MathUtils.clamp(1 - Math.max(0, distance) / range, 0, 1);
    }
    /** Health per second at this share of heat. */
    static damage(heat) {
      var share = MathUtils.clamp(heat || 0, 0, 1);
      return 2.4 * share * share;
    }
  }

  /**
   * Survival rules for hunger, thirst, stamina, cold and health.
   * The caller supplies context (movement, shelter, fire) and turns the
   * returned flags into toasts/sound; this class never touches the DOM.
   */
  class SurvivalSystem {
    /** Share of the original hunger and thirst that still counts: needs stay in the background of the adventure. */
    static get NEED() { return 0.3; }
    /** Share of the original strain of running, climbing and working. */
    static get EFFORT() { return 0.35; }

    static tick(state, dt, context) {
      var clamp = MathUtils.clamp;
      var flags = {};
      // Already dead (e.g. from a fall): regeneration must not revive.
      if (state.health <= 0) return flags;

      state.hunger = clamp(state.hunger - dt * 0.045 * SurvivalSystem.NEED, 0, 100);
      var thirstRate = 0.052 +
        (state.hour > 10 && state.hour < 16.5 ? 0.022 : 0) +
        (state.speedNow > 0.4 ? 0.02 : 0) +
        (context.sprinting ? 0.032 : 0);
      state.thirst = clamp(state.thirst - dt * thirstRate * SurvivalSystem.NEED, 0, 100);

      if (state.resting) {
        var restRate = (state.restingOn === "bed" || state.restingOn === "mat") ? 17 : 11;
        if (state.thirst < 20) restRate *= 0.55;
        state.stamina = clamp(state.stamina + dt * restRate, 0, 100);
        if (state.hunger > 40 && state.thirst > 40 && !state.cold) {
          state.health = clamp(state.health + dt *
            ((state.restingOn === "bed" || state.restingOn === "mat") ? 0.6 : 0.35), 0, 100);
        }
      } else if (state.speedNow <= 0.4 && !state.swimming && state.grounded && !context.climbing) {
        state.stamina = clamp(state.stamina +
          dt * 4.6 * (state.thirst < 20 ? 0.5 : 1), 0, 100);
      }

      state.cold = TimeSystem.coldNight(state) && !context.nearFire && !context.sheltered;
      state.heat = clamp(context.heat || 0, 0, 1);
      state.lavaTouch = !!context.lavaTouch;
      if (state.lavaTouch) {
        state.heat = 1;
        state.health = 0;
        flags.lavaDeath = true;
        return flags;
      }

      if (state.hunger <= 0) {
        state.health -= dt * 1.1;
        if (!state.announced.starve) {
          state.announced.starve = true;
          flags.starving = true;
        }
      } else if (state.hunger > 35) state.announced.starve = false;

      if (state.thirst <= 0) {
        state.health -= dt * 0.9;
        if (!state.announced.thirst) {
          state.announced.thirst = true;
          flags.thirsty = true;
        }
      } else if (state.thirst > 35) state.announced.thirst = false;

      if (state.cold) state.health -= dt * 0.42;
      if (state.heat > 0) {
        state.health -= dt * HeatRules.damage(state.heat);
        if (state.heat > 0.45 && !state.announced.heat) {
          state.announced.heat = true;
          flags.heat = true;
        }
      }
      if (state.heat < 0.2) state.announced.heat = false;
      if (state.resting && (state.cold || state.heat > 0.45 || state.hunger <= 0 || state.thirst <= 0)) {
        flags.mustStandUp = true;
      }
      if (state.hunger > 68 && state.thirst > 55 && !state.cold && state.heat < 0.25) {
        state.health = clamp(state.health + dt * 0.8, 0, 100);
      }
      return flags;
    }
  }

  /**
   * Sleeping by day or night. A plan is computed before the dialog is
   * shown, so every option can name its wake day, wake time and duration.
   * Clock targets mean their next occurrence at least fifteen minutes
   * away: choosing "until evening" at 18:50 therefore means tomorrow
   * evening, never a near-zero nap. Applying a plan moves day/hour and the vital
   * stats together; hunger and thirst stop at the old sleep floor and
   * health never falls to death in sleep, while poor nourishment or a
   * cold night sharply limits recovery.
   */
  class SleepRules {
    static get OPTIONS() {
      return [
        { id: "evening", label: "Bis zum Abend", hour: 19 },
        { id: "morning", label: "Bis zum Morgen", hour: 7 },
        { id: "noon", label: "Bis zum Mittag", hour: 12 },
        { id: "hours3", label: "3 Stunden", hours: 3 },
        { id: "hours8", label: "8 Stunden", hours: 8 },
        { id: "hours12", label: "12 Stunden", hours: 12 }
      ];
    }

    static plan(state, option) {
      var found = SleepRules.OPTIONS.filter(function (o) {
        return o.id === (typeof option === "string" ? option : option && option.id);
      })[0];
      if (!found) return null;
      var hours = found.hours;
      if (hours == null) {
        hours = (found.hour - state.hour + 24) % 24;
        if (hours < 0.25) hours += 24;
      }
      var wake = TimeSystem.absoluteHours(state) + hours;
      return {
        id: found.id, label: found.label, hours: hours,
        wakeDay: Math.floor(wake / 24) + 1,
        wakeHour: wake % 24
      };
    }

    static plans(state) {
      return SleepRules.OPTIONS.map(function (option) {
        return SleepRules.plan(state, option);
      });
    }

    /** Hours of the interval [start, start + hours) that are night. */
    static nightHours(start, hours) {
      return SleepRules.nightHoursWhere(start, hours, function () { return true; });
    }

    /**
     * Hours of the interval that are a cold night: warm nights of late
     * spring, summer and early autumn never count against the sleeper.
     */
    static coldNightHours(start, hours) {
      return SleepRules.nightHoursWhere(start, hours, function (eveningDay) {
        return !TimeSystem.warmNight(eveningDay);
      });
    }

    static nightHoursWhere(start, hours, counts) {
      var total = 0, end = start + hours;
      for (var day = Math.floor(start / 24) - 1; day * 24 < end; day++) {
        if (!counts(day + 1)) continue;   // the evening belongs to day + 1
        var from = Math.max(start, day * 24 + 19.2);
        var to = Math.min(end, day * 24 + 24 + 6.2);
        if (to > from) total += to - from;
      }
      return total;
    }

    /**
     * Advance the sleeper to the plan's wake time. spotKind is mat, bed,
     * hut or house; context says whether a fire or shelter keeps the
     * night cold away. Returns what changed, or null for a dead sleeper.
     */
    static apply(state, plan, spotKind, context) {
      if (!plan || state.health <= 0) return null;
      context = context || {};
      var clamp = MathUtils.clamp;
      var rates = spotKind === "mat"
        ? { hunger: 1.1, thirst: 1.45, stamina: 11, health: 1.3 }
        : spotKind === "bed"
          ? { hunger: 1.35, thirst: 1.45, stamina: 15, health: 2.9 }
          : spotKind === "house"
            ? { hunger: 1.35, thirst: 1.45, stamina: 14, health: 2.7 }
            : { hunger: 1.35, thirst: 1.45, stamina: 13, health: 2.0 };
      var start = TimeSystem.absoluteHours(state);
      var coldHours = context.sheltered || context.nearFire
        ? 0 : SleepRules.coldNightHours(start, plan.hours);
      var hungerBefore = state.hunger, thirstBefore = state.thirst;
      var staminaBefore = state.stamina, healthBefore = state.health;
      state.hunger = clamp(state.hunger - rates.hunger * SurvivalSystem.NEED * plan.hours, 4, 100);
      state.thirst = clamp(state.thirst - rates.thirst * SurvivalSystem.NEED * plan.hours, 4, 100);
      var nourished = Math.min(state.hunger, state.thirst);
      var recovery = nourished <= 4 ? 0.35
        : nourished < 20 ? 0.65
        : nourished < 40 ? 0.85 : 1;
      state.stamina = clamp(state.stamina +
        rates.stamina * plan.hours * recovery, 0, 100);
      var healthFactor = nourished <= 4 ? 0
        : nourished < 20 ? 0.25
        : nourished < 40 ? 0.6 : 1;
      if (coldHours > 0) healthFactor *= 0.35;
      var penalty = Math.min(4,
        (nourished <= 4 ? 0.2 * plan.hours : 0) +
        Math.min(3, 0.12 * coldHours));
      state.health = clamp(
        state.health + rates.health * plan.hours * healthFactor - penalty,
        Math.min(healthBefore, 1), 100);
      state.day = plan.wakeDay;
      state.hour = plan.wakeHour;
      state.speedNow = 0;
      state.cold = TimeSystem.coldNight(state) &&
        !context.nearFire && !context.sheltered;
      state.wasNight = TimeSystem.isNight(state);
      if (state.hunger > 35) state.announced.starve = false;
      if (state.thirst > 35) state.announced.thirst = false;
      return {
        hours: plan.hours, wakeDay: state.day, wakeHour: state.hour,
        hungerCost: hungerBefore - state.hunger,
        thirstCost: thirstBefore - state.thirst,
        staminaGain: state.stamina - staminaBefore,
        healthGain: state.health - healthBefore,
        coldHours: coldHours
      };
    }
  }

  /**
   * Sea-life balance: real-world sizes and the two chance rules the
   * player asked for. Everything here is pure and unit-tested; the
   * presentation layer (sea-life.js, game-app.js) only feeds in how
   * many animals are actually visible near the bobber or the diver.
   *
   * Sizes are metres and deliberately life-size: a coconut gatherable
   * is about 28 cm long, so shells (3-9 cm), starfish (8-15 cm),
   * crabs (8-16 cm shell width) and the small fish (12-30 cm) all
   * read clearly smaller than the existing gatherables.
   */
  class SeaLifeRules {
    /**
     * Bite chance for one waiting window while fishing.
     * `visibleScore` weights the fish the player can actually see near
     * the bobber (closer fish count more; a school scores roughly
     * 3-6). No visible fish still leaves a real base chance, and a
     * visible school raises it substantially; the curve is monotonic
     * and capped below certainty.
     */
    static fishingChance(visibleScore, hasBait) {
      /* No worm on the hook, no bite: fish only react to bait.
         Callers that do not say assume bait, as before. */
      if (hasBait === false) return 0;
      var score = Math.max(0, Number(visibleScore) || 0);
      return Math.min(0.80, 0.12 + 0.68 * (1 - Math.exp(-score / 2.6)));
    }

    /**
     * Chance that one underwater search/pickup action finds something.
     * With a visible shell, starfish, crab or fish in reach the find
     * is very likely; searching bare seabed still has a small, clearly
     * lower, non-zero chance of turning up a hidden shell or starfish.
     */
    static diveFindChance(visibleCount) {
      var count = Math.max(0, Math.floor(Number(visibleCount) || 0));
      if (count <= 0) return 0.14;
      return Math.min(0.95, 0.84 + 0.04 * (count - 1));
    }

    /** Seconds of breath underwater before it runs out. */
    static breathSeconds() { return 30; }

    /**
     * Fill missing inventory/total fields of an older save with zero
     * (sea items, the sea total) without touching existing counts, so
     * migrating never loses or duplicates anything.
     */
    static migrateInventory(inv, totals) {
      var outInv = {};
      CabinetStorage.ITEMS.forEach(function (type) {
        var raw = inv && typeof inv === "object" ? Number(inv[type]) : 0;
        outInv[type] = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
      });
      var outTotals = {};
      ["food", "wood", "stone", "eaten", "sea", "forage"].forEach(function (key) {
        var raw = totals && typeof totals === "object" ? Number(totals[key]) : 0;
        outTotals[key] = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
      });
      return { inv: outInv, totals: outTotals };
    }
  }
  SeaLifeRules.SIZES = Object.freeze({
    coconut: Object.freeze([0.26, 0.30]),
    fish: Object.freeze([0.12, 0.30]),
    crab: Object.freeze([0.08, 0.16]),
    starfish: Object.freeze([0.08, 0.15]),
    shell: Object.freeze([0.03, 0.09])
  });
  SeaLifeRules.RESPAWN_HOURS = Object.freeze({
    fish: 1.5, crab: 2.5, starfish: 4, shell: 3
  });

  /**
   * Earthworms as fishing bait: digging with the shovel (or the
   * trowel) in a meadow sometimes turns some up. A meadow here is
   * open, fairly flat grassland - low forest mask, away from the
   * beach sand and the cliffs; moist meadow soil holds more worms
   * than dry. Pure and unit-tested; the digging layer feeds in the
   * measured site values.
   */
  class WormRules {
    static isMeadow(site) {
      if (!site) return false;
      return site.height >= 1.2 && site.height <= 70 &&
        site.slope <= 0.45 && site.forest <= 0.35 && site.shore >= 8;
    }
    /** Chance that one dig in this soil turns up worms. */
    static chance(site) {
      if (!WormRules.isMeadow(site)) return 0;
      var moist = MathUtils.clamp(((Number(site.moisture) || 0) + 0.4) / 1.2, 0, 1);
      return 0.38 + 0.22 * moist;
    }
    /** Worms from one dig, 0 when the roll misses or no meadow. */
    static yield(site, roll, countRoll) {
      var r = roll == null ? Math.random() : roll;
      if (r >= WormRules.chance(site)) return 0;
      var c = countRoll == null ? Math.random() : countRoll;
      return c < 0.5 ? 1 : c < 0.85 ? 2 : 3;
    }
  }

  /**
   * Forage and placement rules: where things may lie, and what may be
   * eaten. Pure and unit-tested; world generation and the forage
   * streamer feed in the measured habitat values.
   *
   * - Fallen coconuts lie only directly under a palm crown (within
   *   the crown drip radius, a few metres from the trunk).
   * - Loose wood lies beside trees on the forest floor, weighted by
   *   forest density - not in the middle of a meadow.
   * - Mushrooms grow only in dense forest (high forest mask: shade,
   *   roots, moss and deadwood), never on meadow, beach or clearing.
   * - The fly agaric is poisonous: it can be picked and stored, but
   *   it is never food and the UI warns about it.
   */
  class ForageRules {
    /** Metres from a palm trunk a fallen coconut may lie. */
    static coconutDripRadius(palmScale) {
      return Math.min(3.0, Math.max(1.6, 1.5 * (palmScale || 1)));
    }
    static isUnderPalm(distance, palmScale) {
      return distance <= ForageRules.coconutDripRadius(palmScale);
    }
    /** Loose wood: beside a tree and/or on dense forest floor. */
    static isWoodSpot(distanceToTree, forestMask) {
      return distanceToTree <= 4.0 && forestMask >= 0.08 ||
        distanceToTree <= 2.2;
    }
    /** Mushrooms need dense forest shade. */
    static isMushroomHabitat(forestMask, moisture, slope) {
      return forestMask >= ForageRules.DENSE_FOREST &&
        moisture > -0.38 && slope < 0.78;
    }
    static isEdible(type) {
      return ["porcini", "chanterelle", "parasol", "russula"]
        .indexOf(type) >= 0;
    }
    static isPoisonous(type) { return type === "flyAgaric"; }
    static isMushroom(type) {
      return ForageRules.MUSHROOMS.indexOf(type) >= 0;
    }
    static isFlower(type) {
      return ForageRules.FLOWERS.indexOf(type) >= 0;
    }
  }
  ForageRules.DENSE_FOREST = 0.55;
  ForageRules.MUSHROOMS = Object.freeze(
    ["porcini", "chanterelle", "parasol", "russula", "flyAgaric"]);
  ForageRules.FLOWERS = Object.freeze(
    ["daisy", "poppy", "cornflower", "buttercup", "lavender", "clover"]);
  /* Life-size mushrooms: cap height roughly 5-20 cm per fruit body. */
  ForageRules.MUSHROOM_SIZE = Object.freeze([0.05, 0.20]);
  ForageRules.RESPAWN_HOURS = Object.freeze({ mushroom: 6, flower: 4 });

  /**
   * Palm habitat: palms grow only in the coastal beach band, never
   * inland among the other trees. The band is measured in metres
   * from the sea shoreline (not as a fraction of the island radius,
   * which put palms hundreds of metres inland on the big islands):
   * a short walk from the water, on low ground just above sea level,
   * on a gentle slope, and not on a lake shore or river bank deep
   * inland - only the sea coast counts as beach. River mouths inside
   * the band are fine as long as the trunk keeps clear of the channel.
   * World generation feeds in the measured spot values; every palm
   * placement path (groves, single trees, bank trees, starting beach,
   * regrowth) checks this one rule, and spots outside the band get a
   * local tree instead so forest density does not collapse.
   */
  class PalmHabitatRules {
    /**
     * @param spot {{shoreDistance:number, height:number, slope:number,
     *   inLake:boolean, riverDistance:number}} shoreDistance is metres
     *   inland from the sea shoreline (negative in the sea), height is
     *   metres above sea level.
     */
    static isHabitat(spot) {
      return spot.shoreDistance >= PalmHabitatRules.MIN_SHORE_DISTANCE &&
        spot.shoreDistance <= PalmHabitatRules.MAX_SHORE_DISTANCE &&
        spot.height >= PalmHabitatRules.MIN_HEIGHT &&
        spot.height <= PalmHabitatRules.MAX_HEIGHT &&
        spot.slope <= PalmHabitatRules.MAX_SLOPE &&
        !spot.inLake &&
        spot.riverDistance > PalmHabitatRules.MIN_RIVER_DISTANCE;
    }
    /**
     * The low coastal strip where other trees keep out, so palm groves
     * are not mixed into broadleaf/pine forest at the beach either.
     * Slightly wider and taller than the palm band itself: the forest
     * edge starts behind the palms. Cliff coasts above the height
     * limit keep their forest.
     */
    static isCoastalBand(shoreDistance, height) {
      return shoreDistance <= PalmHabitatRules.BAND_SHORE_DISTANCE &&
        height < PalmHabitatRules.BAND_MAX_HEIGHT;
    }
  }
  /* Metres inland from the sea shoreline a palm trunk may stand. */
  PalmHabitatRules.MIN_SHORE_DISTANCE = 3;
  PalmHabitatRules.MAX_SHORE_DISTANCE = 75;
  /* Metres above sea level: beach and low dune, never cliff top. */
  PalmHabitatRules.MIN_HEIGHT = 0.65;
  PalmHabitatRules.MAX_HEIGHT = 7;
  PalmHabitatRules.MAX_SLOPE = 0.6;
  PalmHabitatRules.MIN_RIVER_DISTANCE = 10;
  PalmHabitatRules.BAND_SHORE_DISTANCE = 82;
  PalmHabitatRules.BAND_MAX_HEIGHT = 8.5;

  /**
   * Drinking rules: fresh water (river, lake, well) can be drunk and
   * used to fill the vessel; seawater can do neither. The seawater
   * hint is attempt-only: merely approaching, wading, swimming or
   * diving in the sea must never produce it. That is why the two
   * decisions are separate pure functions:
   *
   * - contextAction() is what the proximity prompt may offer. In the
   *   sea it offers a neutral "drink" action while wading (nothing
   *   while swimming or diving, where the dive action wins), and it
   *   never returns the seawater hint itself.
   * - vesselOutcome() is what an explicit drink/fill attempt (key R,
   *   the inventory or build-panel vessel button) does. Only this
   *   attempt - or selecting the neutral context drink action - may
   *   surface the hint, once per attempt.
   *
   * Fresh water always wins over salt water (river mouths), a vessel
   * that still holds fresh water is drunk from even at sea, and
   * without a vessel the attempt stays a crafting attempt. The
   * caller feeds in the measured context and turns the result into
   * prompts, toasts and sound; this class never touches the DOM.
   */
  class DrinkRules {
    /**
     * @param ctx {{fresh:boolean, salt:boolean, swimming:boolean,
     *   diving:boolean, vesselOwned:boolean, vesselWater:number,
     *   thirst:number}}
     * @returns {"drink"|"fill"|"saltDrink"|null} the context action
     *   the prompt may offer, or null for no water action.
     */
    static contextAction(ctx) {
      if (ctx.fresh) {
        return ctx.thirst > 96 && ctx.vesselOwned && ctx.vesselWater < 3
          ? "fill" : "drink";
      }
      if (ctx.salt && !ctx.swimming && !ctx.diving) return "saltDrink";
      return null;
    }

    /**
     * @param ctx the contextAction() context plus {resting:boolean}
     * @returns {"fill"|"saltWater"|"drinkVessel"|"craftVessel"|"standUp"}
     *   "saltWater" means: show the seawater hint for this attempt.
     */
    static vesselOutcome(ctx) {
      if (ctx.resting) {
        return ctx.vesselOwned && ctx.vesselWater > 0
          ? "drinkVessel" : "standUp";
      }
      if (!ctx.vesselOwned) return "craftVessel";
      if (ctx.fresh && ctx.vesselWater < 3) return "fill";
      if (ctx.salt && !ctx.fresh && ctx.vesselWater <= 0) return "saltWater";
      return "drinkVessel";
    }
  }

  /**
   * Dug-pit rules: what a hole can become, decided only when the
   * player opens the pit menu and picks a choice - digging itself
   * never prompts about planting. A pit is open (menu state, maybe
   * deepened), planted with one fruit and covered, or a small seep
   * ("Wasserloch") that slowly refills. The seep is deliberately
   * weaker than a built well: at most three sips, refilling over
   * hours, while the well is unlimited.
   *
   * Fruit: an apple grows an apple tree (small after two days, fruit
   * after four, as before), berries a berry bush (fruit after two
   * days), and a coconut a palm - but only in the coastal palm
   * habitat, so planted palms obey the same beach-only rule as wild
   * ones. Planting consumes exactly one fruit.
   *
   * Digging for water deepens the pit (stages 1-3) and succeeds by
   * site: low, moist ground near a river or lake is good; high,
   * dry, steep or rocky ground is poor; at the beach the seep is
   * salt water and not drinkable. The caller feeds in the measured
   * site and a random roll and turns the outcome into the world.
   *
   * Any still-open pit - fresh, deepened dry, or a seep holding
   * water - can be filled in again with the shovel. What remains
   * is a permanent brown patch of loose earth where the pit was:
   * no longer a pit (no menu, water or hollow), saved like one,
   * and digging there again replaces the patch with a new pit.
   * A planted, covered pit can never be filled in: the fruit in
   * it is safe.
   */
  class PitRules {
    /**
     * What stands in the way of digging a new pit here, or null.
     * obstacles: [{ kind, x, z, r }] circles, capsules with
     * ax/az/bx/bz, or rotated rectangles { x, z, rot, hw, hd }.
     * The pit footprint (mouth plus spoil heap) must not overlap
     * any of them - no digging through a stump, a lying trunk,
     * deadwood, a building, a rock or another pit. A filled-in
     * brown patch is the one exception: digging right on it
     * (within its `allow` distance) replaces it.
     */
    static digBlock(spot, obstacles) {
      var best = null, bestOverlap = 0;
      (obstacles || []).forEach(function (o) {
        if (!o || !isFinite(o.x) || !isFinite(o.z)) return;
        var dist;
        if (o.hw != null) {
          var dx = spot.x - o.x, dz = spot.z - o.z;
          var cos = Math.cos(o.rot || 0), sin = Math.sin(o.rot || 0);
          var lx = Math.abs(dx * cos - dz * sin) - o.hw;
          var lz = Math.abs(dx * sin + dz * cos) - o.hd;
          dist = Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) +
            Math.min(Math.max(lx, lz), 0);
        } else if (o.ax != null) {
          var vx = o.bx - o.ax, vz = o.bz - o.az;
          var t = MathUtils.clamp(
            ((spot.x - o.ax) * vx + (spot.z - o.az) * vz) /
              (vx * vx + vz * vz || 1), 0, 1);
          dist = Math.hypot(spot.x - (o.ax + vx * t),
            spot.z - (o.az + vz * t)) - (o.r || 0);
        } else {
          dist = Math.hypot(spot.x - o.x, spot.z - o.z) - (o.r || 0);
        }
        if (o.allow != null && Math.hypot(spot.x - o.x, spot.z - o.z) <= o.allow) return;
        var overlap = PitRules.FOOTPRINT - dist;
        if (overlap > bestOverlap) { bestOverlap = overlap; best = o.kind; }
      });
      return best;
    }

    /** Plantable fruits with growth and harvest timing. */
    static fruitInfo(type) {
      return PitRules.FRUITS[type] || null;
    }

    /**
     * Menu options for planting: one entry per fruit with the carried
     * count and, when disabled, the reason code ("none" = no fruit
     * carried, "palmHabitat" = coconut outside the beach band).
     */
    static fruitOptions(inv, palmHabitat) {
      return Object.keys(PitRules.FRUITS).map(function (type) {
        var count = Math.max(0, Math.floor(Number(inv && inv[type]) || 0));
        var reason = count <= 0 ? "none"
          : type === "coconut" && !palmHabitat ? "palmHabitat" : null;
        return { type: type, count: count, enabled: !reason, reason: reason };
      });
    }

    /**
     * Plant one fruit: consumes exactly one from the inventory on
     * success and nothing on failure.
     * @returns {{ok:boolean, reason:string|null}}
     */
    static plant(inv, type, palmHabitat) {
      var option = PitRules.fruitOptions(inv, palmHabitat)
        .filter(function (o) { return o.type === type; })[0];
      if (!option) return { ok: false, reason: "unknown" };
      if (!option.enabled) return { ok: false, reason: option.reason };
      inv[type] -= 1;
      return { ok: true, reason: null };
    }

    /**
     * Chance (0.03-0.92) that deepening a pit at this site reaches
     * groundwater. `depth` is the stage the pit reaches with this
     * attempt (2 or 3); deeper is better, but never certain.
     * @param site {{height:number, moisture:number, slope:number,
     *   freshDistance:number, shoreDistance:number, depth:number}}
     *   height/shoreDistance in metres, moisture about -1..1,
     *   freshDistance metres to the nearest river or lake shore.
     */
    static waterChance(site) {
      var clamp = MathUtils.clamp;
      var chance = 0.08;
      chance += clamp(site.moisture, -1, 1) * 0.18;
      var near = clamp(1 - site.freshDistance / 140, 0, 1);
      chance += 0.42 * Math.pow(near, 1.5);
      chance += 0.18 * clamp(1 - (site.height - 4) / 36, 0, 1);
      chance -= 0.15 * clamp((site.height - 40) / 60, 0, 1);
      chance -= 0.25 * clamp(site.slope / 0.65, 0, 1);
      chance += (clamp(site.depth, 1, PitRules.MAX_DEPTH) - 1) * 0.12;
      return clamp(chance, 0.03, 0.92);
    }

    /** True where groundwater would be brackish sea water. */
    static isSaltSite(site) {
      return site.shoreDistance < 30 && site.height < 3;
    }

    /**
     * Outcome of one water-digging attempt for a roll in [0, 1):
     * "fresh" seep, "salt" seep at the beach, or "dry" deeper hole.
     */
    static waterOutcome(site, roll) {
      if (roll >= PitRules.waterChance(site)) return "dry";
      return PitRules.isSaltSite(site) ? "salt" : "fresh";
    }

    /** Seep water (sips) after refilling for `hours`, capped. */
    static refill(amount, hours) {
      return MathUtils.clamp(
        amount + Math.max(0, hours) * PitRules.REFILL_PER_HOUR,
        0, PitRules.WATER_CAPACITY);
    }

    /**
     * True for the brown loose-earth patch a filled-in pit leaves
     * behind. A patch is not a pit any more: nothing to plant,
     * drink from or fill in, but it stays in the save for good.
     */
    static isPatch(hole) {
      return !!hole && hole.filledIn === true && hole.plantedAt == null;
    }

    /**
     * True while a pit is still open and may be filled in again:
     * fresh, deepened dry, or a seep with water. Planted and
     * covered pits are never fillable, so no fruit can be lost,
     * and a patch cannot be filled in a second time.
     */
    static canFillIn(hole) {
      return !!hole && hole.plantedAt == null && !hole.fruit &&
        !PitRules.isPatch(hole);
    }

    /** Stamina filling a pit in costs; deeper pits take more work. */
    static fillInStamina(hole) {
      var depth = Math.floor(MathUtils.clamp(
        hole && isFinite(hole.depth) ? hole.depth : 1,
        1, PitRules.MAX_DEPTH));
      return 4 + depth;
    }

    /**
     * The pit menu's fill-in option for one pit.
     * @param ctx {{shovel:boolean, stamina:number}}
     * @returns {{enabled:boolean, reason:string|null,
     *   stamina:number, losesWater:boolean}} reason is "planted",
     *   "shovel" or "stamina" when disabled; losesWater warns that
     *   a seep and its water disappear with the pit.
     */
    static fillInOption(hole, ctx) {
      var cost = PitRules.fillInStamina(hole);
      var reason = !PitRules.canFillIn(hole) ? "planted"
        : !ctx || !ctx.shovel ? "shovel"
        : !(ctx.stamina >= cost) ? "stamina" : null;
      return {
        enabled: !reason, reason: reason, stamina: cost,
        losesWater: !!hole && hole.water != null
      };
    }

    /**
     * Fill one pit in: on success the hole becomes a permanent
     * loose-earth patch in place (same entry, so it persists in
     * the save; a seep's water is lost). On failure nothing
     * changes. The caller plays the shovel work, swaps the pit
     * meshes for the patch and deducts the stamina cost.
     * @returns the fillInOption() result plus {ok:boolean}
     */
    static fillIn(holes, hole, ctx) {
      var option = PitRules.fillInOption(hole, ctx);
      if (!option.enabled || !Array.isArray(holes) ||
          holes.indexOf(hole) < 0) {
        return {
          ok: false, enabled: false,
          reason: option.reason || "gone",
          stamina: option.stamina, losesWater: option.losesWater
        };
      }
      hole.plantedAt = null;
      hole.fruit = null;
      hole.water = null;
      hole.waterAt = 0;
      hole.filledIn = true;
      return {
        ok: true, enabled: true, reason: null,
        stamina: option.stamina, losesWater: option.losesWater
      };
    }

    /** The loose-earth patch within `radius` of a spot, or null. */
    static patchNear(holes, x, z, radius) {
      if (!Array.isArray(holes)) return null;
      for (var i = 0; i < holes.length; i++) {
        var hole = holes[i];
        if (PitRules.isPatch(hole) &&
            Math.hypot(hole.x - x, hole.z - z) < radius) return hole;
      }
      return null;
    }

    /**
     * Digging again where a patch lies replaces it: removes the
     * patch within `radius` of the new pit and returns it, so the
     * caller can take its meshes out of the world. Open pits and
     * planted holes are never touched.
     */
    static clearPatch(holes, x, z, radius) {
      var patch = PitRules.patchNear(holes, x, z, radius);
      if (patch) holes.splice(holes.indexOf(patch), 1);
      return patch;
    }

    /**
     * Save entry for one pit. The first four fields are the old
     * format ([x, z, plantedAt, lastHarvest]); fruit, depth, seep
     * water, its refill timestamp and the filled-in patch flag
     * follow, so older builds ignore the tail and older saves
     * migrate through migrateHole().
     */
    static serializeHole(hole) {
      return [hole.x, hole.z,
        hole.plantedAt == null ? null : hole.plantedAt,
        hole.lastHarvest || 0,
        hole.fruit || null,
        hole.depth || 1,
        hole.water == null ? null : hole.water,
        hole.waterAt || 0,
        PitRules.isPatch(hole) ? 1 : null].concat(hole.side == null ? [] : [hole.side]);
    }

    /**
     * Read a save entry of any age into pit state, or null when the
     * entry is unusable. Old open pits migrate to the menu state
     * (depth 1, no fruit, no water); old planted pits are apple
     * trees, the only fruit that could be planted then.
     */
    static migrateHole(entry) {
      if (!Array.isArray(entry) ||
          !isFinite(entry[0]) || !isFinite(entry[1])) return null;
      var plantedAt = entry[2] == null || !isFinite(entry[2])
        ? null : Math.max(0, entry[2]);
      /* A fruit only exists in a planted pit; a stray fruit field
         on an open pit is dropped, never protected or planted. */
      var fruit = plantedAt == null ? null
        : PitRules.FRUITS[entry[4]] ? entry[4] : "apple";
      /* A filled-in patch carries no fruit and no water, whatever
         the tail says; a planted pit is never a patch. */
      var filledIn = plantedAt == null && entry[8] === 1;
      var water = plantedAt == null && !filledIn && isFinite(entry[6])
        ? MathUtils.clamp(entry[6], 0, PitRules.WATER_CAPACITY) : null;
      return Object.assign({
        x: entry[0], z: entry[1],
        plantedAt: plantedAt,
        lastHarvest: isFinite(entry[3]) ? Math.max(0, entry[3]) : 0,
        fruit: filledIn ? null : fruit,
        depth: Math.floor(MathUtils.clamp(
          isFinite(entry[5]) ? entry[5] : 1, 1, PitRules.MAX_DEPTH)),
        water: water,
        waterAt: isFinite(entry[7]) ? Math.max(0, entry[7]) : 0,
        filledIn: filledIn
      /* Newer entries know to which side the soil was thrown. */
      }, typeof entry[9] === "number" && isFinite(entry[9]) ? { side: entry[9] } : null);
    }
  }
  PitRules.MAX_DEPTH = 3;
  /* Radius of a pit with its spoil heap, for overlap checks. */
  PitRules.FOOTPRINT = 1.15;
  /* Sips a seep holds at most; one sip is one drink or one vessel sip. */
  PitRules.WATER_CAPACITY = 3;
  /* One sip every three game hours: a full seep takes nine hours. */
  PitRules.REFILL_PER_HOUR = 1 / 3;
  PitRules.FRUITS = Object.freeze({
    apple: Object.freeze({
      plantLabel: "Apfel", treeLabel: "Apfelbaum", ownLabel: "Dein Apfelbaum", pronoun: "er",
      sproutDays: 0.4, matureDays: 4, harvest: 3, regrowHours: 24
    }),
    pear: Object.freeze({
      plantLabel: "Birne", treeLabel: "Birnbaum", ownLabel: "Dein Birnbaum", pronoun: "er",
      sproutDays: 0.4, matureDays: 4, harvest: 3, regrowHours: 24
    }),
    plum: Object.freeze({
      plantLabel: "Pflaume", treeLabel: "Pflaumenbaum", ownLabel: "Dein Pflaumenbaum", pronoun: "er",
      sproutDays: 0.4, matureDays: 4, harvest: 4, regrowHours: 24
    }),
    cherry: Object.freeze({
      plantLabel: "Kirsche", treeLabel: "Kirschbaum", ownLabel: "Dein Kirschbaum", pronoun: "er",
      sproutDays: 0.4, matureDays: 4, harvest: 6, regrowHours: 24
    }),
    orange: Object.freeze({
      plantLabel: "Orange", treeLabel: "Orangenbaum", ownLabel: "Dein Orangenbaum", pronoun: "er",
      sproutDays: 0.4, matureDays: 5, harvest: 3, regrowHours: 24
    }),
    walnut: Object.freeze({
      plantLabel: "Walnuss", treeLabel: "Walnussbaum", ownLabel: "Dein Walnussbaum", pronoun: "er",
      sproutDays: 0.4, matureDays: 6, harvest: 5, regrowHours: 24
    }),
    chestnut: Object.freeze({
      plantLabel: "Kastanie", treeLabel: "Kastanienbaum", ownLabel: "Dein Kastanienbaum", pronoun: "er",
      sproutDays: 0.4, matureDays: 6, harvest: 5, regrowHours: 24
    }),
    hazelnut: Object.freeze({
      plantLabel: "Haselnuss", treeLabel: "Haselstrauch", ownLabel: "Dein Haselstrauch", pronoun: "er",
      sproutDays: 0.4, matureDays: 3, harvest: 6, regrowHours: 24
    }),
    berry: Object.freeze({
      plantLabel: "Beeren", treeLabel: "Beerenstrauch", ownLabel: "Dein Beerenstrauch", pronoun: "er",
      sproutDays: 0.4, matureDays: 2, harvest: 3, regrowHours: 24
    }),
    coconut: Object.freeze({
      plantLabel: "Kokosnuss", treeLabel: "Palme", ownLabel: "Deine Palme", pronoun: "sie",
      sproutDays: 1, matureDays: 6, harvest: 2, regrowHours: 48
    })
  });

  /**
   * Factory for the serializable player/game state. Transient interaction
   * references (nearNode etc.) are kept here for the presentation layer but
   * are never written to the save file.
   */
  /**
   * Birch bark, clay and birch glue rules.
   *
   * Bark is cut from a living birch with the knife: a tree carries a
   * few strips (more when mature), each cut strip regrows over three
   * game days, and felling a birch yields at most the bark that was
   * still on it - so stripping first and felling after never pays
   * twice. Clay turns up while digging, mostly in moist low ground
   * near fresh water. Birch glue is rendered from bark in a clay pot
   * over a campfire; the pot is a tool for the job, never consumed.
   */
  class BirchRules {
    /** Strips a birch of this age factor can give at once. */
    static maxStrips(ageFactor) {
      var age = Number(ageFactor);
      if (!isFinite(age) || age < 0.5) return 1;
      return age < 1 ? 2 : 3;
    }

    /** Hours until a cut strip has grown back. */
    static get REGROW_HOURS() { return 72; }

    /** Cut times that are still stripped at `now` (game hours). */
    static activeStrips(cuts, now) {
      if (!Array.isArray(cuts)) return [];
      return cuts.filter(function (at) {
        return isFinite(at) && now - at < BirchRules.REGROW_HOURS;
      });
    }

    /** Strips that can be cut from this tree right now. */
    static stripsLeft(ageFactor, cuts, now) {
      return Math.max(0, BirchRules.maxStrips(ageFactor) -
        BirchRules.activeStrips(cuts, now).length);
    }

    /**
     * Cut one strip. `state` is { birch, felled, ageFactor, cuts }
     * with cuts the stored cut times; ctx is { knife, stamina, now }.
     * On success the cut time is appended to state.cuts (the caller
     * persists it) and one bark is yielded.
     */
    static cutBark(state, ctx) {
      if (!state || !state.birch || state.felled) return { ok: false, reason: "tree" };
      if (!ctx || !ctx.knife) return { ok: false, reason: "knife" };
      if ((ctx.stamina || 0) < 3) return { ok: false, reason: "stamina" };
      var now = ctx.now || 0;
      /* Prune in place: the caller's stored array stays the same. */
      var active = BirchRules.activeStrips(state.cuts, now);
      if (!Array.isArray(state.cuts)) state.cuts = [];
      state.cuts.length = 0;
      active.forEach(function (at) { state.cuts.push(at); });
      if (BirchRules.stripsLeft(state.ageFactor, state.cuts, now) < 1) {
        return { ok: false, reason: "stripped" };
      }
      state.cuts.push(now);
      return { ok: true, bark: 1, stamina: 3,
        left: BirchRules.stripsLeft(state.ageFactor, state.cuts, now) };
    }

    /** Bark a felled birch still carries: never more than was left. */
    static fellingBark(ageFactor, cuts, now) {
      var left = BirchRules.stripsLeft(ageFactor, cuts, now);
      return Math.min(left, (Number(ageFactor) >= 1 ? 2 : 1));
    }

    /**
     * Chance that digging here turns up clay. site: { moisture,
     * height, slope, freshDistance, shoreDistance, deepening }.
     * Moist low ground near a river or lake is rich; dry, high, steep
     * or salty beach ground rarely gives any.
     */
    static clayChance(site) {
      site = site || {};
      var moist = MathUtils.smooth(-0.25, 0.55, site.moisture || 0);
      var fresh = 1 - MathUtils.smooth(12, 190, site.freshDistance == null ? 9999 : site.freshDistance);
      var low = 1 - MathUtils.smooth(14, 85, site.height || 0);
      var flat = 1 - MathUtils.smooth(0.25, 0.8, site.slope || 0);
      var inland = MathUtils.smooth(6, 55, site.shoreDistance == null ? 9999 : site.shoreDistance);
      var chance = 0.02 + 0.52 * moist * (0.35 + 0.65 * fresh) +
        0.16 * fresh * low + 0.04 * low;
      chance *= (0.25 + 0.75 * flat) * (0.18 + 0.82 * inland);
      if (site.deepening) chance *= 1.18;
      return MathUtils.clamp(chance, 0.01, 0.82);
    }

    /** Clay found for two rolls 0..1: usually one lump, sometimes two. */
    static clayYield(site, roll, roll2) {
      var chance = BirchRules.clayChance(site);
      if ((roll == null ? Math.random() : roll) >= chance) return 0;
      return (roll2 == null ? Math.random() : roll2) < chance - 0.38 ? 2 : 1;
    }

    /** The first place a recipe needs ("fire", "kiln", "sea", ...) that is not near, or null. */
    static missingPlace(recipe, ctx) {
      return ["fire"].concat(Object.keys(Catalogs.workshops), "sea").filter(function (place) {
        var name = place.charAt(0).toUpperCase() + place.slice(1);
        return recipe["requires" + name] && !ctx["near" + name];
      })[0] || null;
    }

    /**
     * May this recipe be queued? ctx: { inv, nearFire }. Returns the
     * first blocking reason so the UI can say what is missing.
     */
    static recipeOption(type, ctx) {
      var recipe = Catalogs.recipes[type];
      if (!recipe) return { enabled: false, reason: "recipe" };
      ctx = ctx || {};
      var inv = ctx.inv || {};
      var missing = BirchRules.missingPlace(recipe, ctx);
      if (missing) return { enabled: false, reason: missing, recipe: recipe };
      if (recipe.requiresItem && (inv[recipe.requiresItem] || 0) < 1) {
        return { enabled: false, reason: recipe.requiresItem === "pan" ? "pan" : "vessel", recipe: recipe };
      }
      /* Some things can be made of either of two materials. */
      var chosen = [recipe.cost, recipe.altCost].filter(function (cost) {
        return cost && Object.keys(cost).every(function (item) {
          return (inv[item] || 0) >= cost[item];
        });
      })[0];
      if (!chosen) return { enabled: false, reason: "material", recipe: recipe };
      /* Fuel recipes take one piece of the first fuel carried. */
      var cost = Object.assign({}, chosen), fuel = null;
      if (recipe.fuel) {
        fuel = FurnaceRules.fuelFor(recipe, inv);
        if (!fuel) return { enabled: false, reason: "fuel", recipe: recipe };
        cost[fuel] = (cost[fuel] || 0) + 1;
      }
      return { enabled: true, reason: null, recipe: recipe, cost: cost, fuel: fuel };
    }

    /** Does a queued job still have what it needs to progress? */
    static jobCanProgress(type, ctx) {
      var recipe = Catalogs.recipes[type];
      if (!recipe) return true;
      ctx = ctx || {};
      if (BirchRules.missingPlace(recipe, ctx)) return false;
      if (recipe.requiresItem && ((ctx.inv || {})[recipe.requiresItem] || 0) < 1) return false;
      return true;
    }
  }

  /**
   * Furnace rules: bricks are fired from clay with one piece of
   * fuel (wood before rare coal) at a built furnace. The furnace
   * keeps its heat for a while after a batch, so it visibly glows
   * and the heat state persists in the save as seconds left.
   */
  class FurnaceRules {
    /** First fuel of the recipe the inventory carries, or null. */
    static fuelFor(recipe, inv) {
      var fuels = (recipe && recipe.fuel) || [];
      for (var i = 0; i < fuels.length; i++) {
        if (((inv || {})[fuels[i]] || 0) >= 1) return fuels[i];
      }
      return null;
    }
    /** Seconds a furnace stays hot after one batch. */
    static get HEAT_SECONDS() { return 90; }
    /** Clean a loaded furnace list: [{x, z, rot, heat}] bounded. */
    static normalizeFurnaces(list) {
      var out = [];
      (Array.isArray(list) ? list : []).slice(0, 200).forEach(function (f) {
        if (!Array.isArray(f) || !isFinite(f[0]) || !isFinite(f[1])) return;
        var rot = Number(f[2]), heat = Number(f[3]);
        out.push({ x: f[0], z: f[1],
          rot: isFinite(rot) ? MathUtils.clamp(rot, -20, 20) : 0,
          heat: isFinite(heat) ? MathUtils.clamp(heat, 0, 600) : 0 });
      });
      return out;
    }
    /** Save form of one furnace with its remaining heat. */
    static serializeFurnace(furnace, playTime) {
      var left = Math.max(0, (furnace.heatUntil || 0) - (playTime || 0));
      return [furnace.x, furnace.z, furnace.rot || 0,
        Math.round(Math.min(left, 600) * 10) / 10];
    }
  }

  /**
   * Smokehouse rules: raw fish, meat and crab hang over wood or
   * charcoal smoke and come out much more filling than raw. There
   * is no spoilage on the island, so smoking pays through satiety
   * and a storable reserve in the cabinet.
   */
  class SmokeRules {
    static get RAW() {
      return { smokedFish: "fish", smokedMeat: "meat", smokedCrab: "crab" };
    }
    static isSmoked(type) {
      return Object.prototype.hasOwnProperty.call(SmokeRules.RAW, type);
    }
    /** Hunger restored by eating one piece, raw or smoked. */
    static hunger(type) {
      var table = { fish: 36, meat: 42, crab: 24,
        smokedFish: 58, smokedMeat: 68, smokedCrab: 42 };
      return table[type] || 0;
    }
  }

  /**
   * Cooking at the campfire: fish, meat, crab and frogs are grilled on a
   * stick, or fried in the pan, which gets more out of the same piece.
   */
  class CookRules {
    static isCooked(type) {
      return Object.prototype.hasOwnProperty.call(CookRules.DISHES, type);
    }
    static hunger(type) { return CookRules.isCooked(type) ? CookRules.DISHES[type].hunger : 0; }
    static health(type) { return CookRules.isCooked(type) ? CookRules.DISHES[type].health : 0; }
    static needsPan(type) {
      return CookRules.isCooked(type) && Catalogs.recipes[type].requiresItem === "pan";
    }
    /** Raw pieces that go into a dish. */
    static ingredients(type) { return Object.keys(Catalogs.recipes[type].cost); }
    /** Dishes for which everything raw is at hand, with or without a pan. */
    static possible(inv) {
      return CookRules.TYPES.filter(function (type) {
        var cost = Catalogs.recipes[type].cost;
        return Object.keys(cost).every(function (item) { return ((inv || {})[item] || 0) >= cost[item]; });
      });
    }
    /** The most filling cooked food carried, or null. */
    static best(inv) {
      return CookRules.TYPES.filter(function (type) { return ((inv || {})[type] || 0) > 0; })
        .sort(function (a, b) { return CookRules.hunger(b) - CookRules.hunger(a); })[0] || null;
    }
  }
  CookRules.DISHES = Object.freeze({
    roast: { title: "Fleisch am Stock braten", hunger: 56, health: 12, done: "Fleisch gebraten", eaten: "Braten gegessen. Das gibt Kraft!" },
    grilledFish: { title: "Fisch am Stock grillen", hunger: 48, health: 12, done: "Fisch gegrillt", eaten: "Grillfisch gegessen. Schön rauchig!" },
    grilledCrab: { title: "Krebs am Stock grillen", hunger: 34, health: 9, done: "Krebs gegrillt", eaten: "Gegrillten Krebs gegessen. Ein Leckerbissen!" },
    grilledFrog: { title: "Froschschenkel am Stock grillen", hunger: 26, health: 7, done: "Froschschenkel gegrillt", eaten: "Gegrillte Froschschenkel gegessen. Schmeckt fast wie Huhn!" },
    panFish: { title: "Fisch in der Pfanne braten", hunger: 55, health: 14, done: "Fisch in der Pfanne gebraten", eaten: "Bratfisch gegessen. Außen knusprig, innen zart!" },
    panMeat: { title: "Steak in der Pfanne braten", hunger: 65, health: 15, done: "Steak gebraten", eaten: "Steak gegessen. Das gibt richtig Kraft!" },
    panCrab: { title: "Krebs in der Pfanne braten", hunger: 40, health: 11, done: "Krebs in der Pfanne gebraten", eaten: "Gebratenen Krebs gegessen. Fein!" },
    panFrog: { title: "Froschschenkel in der Pfanne braten", hunger: 32, health: 9, done: "Froschschenkel in der Pfanne gebraten", eaten: "Gebratene Froschschenkel gegessen. Zart und knusprig!" },
    islandPan: { title: "Inselpfanne kochen", hunger: 80, health: 20, done: "Inselpfanne gekocht", eaten: "Inselpfanne gegessen. Das beste Essen der Insel!" }
  });
  CookRules.TYPES = Object.freeze(Object.keys(CookRules.DISHES));

  /**
   * Salt rules: seawater boiled down in the salt pan leaves salt,
   * and salted fish and meat keep as a cabinet reserve and fill
   * far better than the raw piece (a little less than smoked),
   * at the price of thirst.
   */
  class SaltRules {
    static get RAW() {
      return { saltedFish: "fish", saltedMeat: "meat" };
    }
    static isSalted(type) {
      return Object.prototype.hasOwnProperty.call(SaltRules.RAW, type);
    }
    /** Hunger restored by eating one salted piece. */
    static hunger(type) {
      var table = { saltedFish: 52, saltedMeat: 62 };
      return table[type] || 0;
    }
  }

  /**
   * Fish trap ("Fischreuse") rules. A woven trap laid in shallow
   * water fishes passively: the catch grows with game time at a
   * rate set by the habitat (sea richer than fresh water) and by
   * the fish actually seen where it was laid, up to a small cap.
   * In the sea some of the catch is crab. Every emptying and
   * every day soaking wears the weave; at zero durability the
   * trap catches nothing until repaired with reed and a branch.
   * State is plain and serializable; time is absolute game hours,
   * so sleeping fills the trap exactly like waiting does.
   */
  class FishTrapRules {
    static get MAX_CATCH() { return 4; }
    static get MAX_DURABILITY() { return 6; }
    static get MIN_DEPTH() { return 0.25; }
    static get MAX_DEPTH() { return 1.7; }
    static get REPAIR_COST() { return { reed: 2, branch: 1 }; }
    /** Shallow enough to wade to, deep enough to fish in. */
    static canPlace(depth) {
      return isFinite(depth) && depth >= FishTrapRules.MIN_DEPTH &&
        depth <= FishTrapRules.MAX_DEPTH;
    }
    /**
     * Catch per game hour. visibleScore weights the fish seen at
     * the spot when laying (a school scores roughly 3-6); empty
     * water still fishes, just slower.
     */
    static ratePerHour(habitat, visibleScore) {
      var base = habitat === "sea" ? 0.42 : 0.30;
      var seen = Math.max(0, Number(visibleScore) || 0);
      return base * (0.75 + 0.55 * (1 - Math.exp(-seen / 2.6)));
    }
    static totalCatch(trap) {
      return (trap.fish || 0) + (trap.crab || 0);
    }
    static isBroken(trap) { return (trap.durability || 0) <= 0; }
    /**
     * Let time pass over a trap (mutated). roll() decides crab
     * versus fish in the sea; fresh water only ever gives fish.
     * Returns how many pieces were caught in this stretch.
     */
    static advance(trap, nowHours, roll) {
      var now = Number(nowHours) || 0;
      var dt = Math.max(0, now - (trap.lastHour || 0));
      trap.lastHour = now;
      if (dt <= 0) return 0;
      /* Soaking wears the weave: one point per day in the water. */
      trap.soak = (trap.soak || 0) + dt;
      while (trap.soak >= 24 && trap.durability > 0) {
        trap.soak -= 24;
        trap.durability -= 1;
      }
      if (FishTrapRules.isBroken(trap)) { trap.progress = 0; return 0; }
      trap.progress = (trap.progress || 0) +
        FishTrapRules.ratePerHour(trap.habitat, trap.quality) * dt;
      var caught = 0;
      while (trap.progress >= 1 &&
          FishTrapRules.totalCatch(trap) < FishTrapRules.MAX_CATCH) {
        trap.progress -= 1;
        caught += 1;
        var r = roll ? roll() : Math.random();
        if (trap.habitat === "sea" && r < 0.25) trap.crab = (trap.crab || 0) + 1;
        else trap.fish = (trap.fish || 0) + 1;
      }
      if (FishTrapRules.totalCatch(trap) >= FishTrapRules.MAX_CATCH) {
        trap.progress = Math.min(trap.progress, 0.99);
      }
      return caught;
    }
    /**
     * Empty the trap (mutated): returns the catch, resets the
     * trap to fishing again and wears the weave by one emptying.
     * An empty or broken trap yields nothing and wears nothing.
     */
    static collect(trap, nowHours, roll) {
      FishTrapRules.advance(trap, nowHours, roll);
      var out = { fish: trap.fish || 0, crab: trap.crab || 0 };
      if (out.fish + out.crab <= 0) return out;
      trap.fish = 0;
      trap.crab = 0;
      trap.progress = 0;
      trap.durability = Math.max(0, (trap.durability || 0) - 1);
      return out;
    }
    /** Repair the weave back to full durability (mutated). */
    static repair(trap) {
      trap.durability = FishTrapRules.MAX_DURABILITY;
      trap.soak = 0;
      return trap;
    }
    /** A freshly laid trap at a measured spot. */
    static lay(spot, nowHours) {
      return {
        x: spot.x, z: spot.z, rot: spot.rot || 0,
        habitat: spot.habitat === "sea" ? "sea" : "fresh",
        quality: Math.max(0, Number(spot.quality) || 0),
        fish: 0, crab: 0, progress: 0, soak: 0,
        durability: FishTrapRules.MAX_DURABILITY,
        lastHour: Number(nowHours) || 0
      };
    }
    /** Save form: [x, z, rot, habitat, quality, fish, crab,
        durability, lastHour, progress, soak]. */
    static serializeTrap(trap) {
      return [trap.x, trap.z, trap.rot || 0,
        trap.habitat === "sea" ? 1 : 0,
        Math.round((trap.quality || 0) * 100) / 100,
        trap.fish || 0, trap.crab || 0, trap.durability || 0,
        Math.round((trap.lastHour || 0) * 10) / 10,
        Math.round((trap.progress || 0) * 100) / 100,
        Math.round((trap.soak || 0) * 10) / 10];
    }
    /** Clean a loaded trap list: finite, bounded, capped catch. */
    static normalizeTraps(list) {
      var out = [];
      (Array.isArray(list) ? list : []).slice(0, 100).forEach(function (e) {
        if (!Array.isArray(e) || !isFinite(e[0]) || !isFinite(e[1])) return;
        var fish = MathUtils.clamp(Math.floor(Number(e[5])) || 0, 0,
          FishTrapRules.MAX_CATCH);
        var crab = MathUtils.clamp(Math.floor(Number(e[6])) || 0, 0,
          FishTrapRules.MAX_CATCH - fish);
        out.push({
          x: e[0], z: e[1],
          rot: isFinite(Number(e[2])) ? MathUtils.clamp(Number(e[2]), -20, 20) : 0,
          habitat: e[3] === 1 ? "sea" : "fresh",
          quality: MathUtils.clamp(Number(e[4]) || 0, 0, 20),
          fish: fish, crab: crab,
          durability: MathUtils.clamp(Math.floor(Number(e[7])) || 0, 0,
            FishTrapRules.MAX_DURABILITY),
          lastHour: Math.max(0, Number(e[8]) || 0),
          progress: MathUtils.clamp(Number(e[9]) || 0, 0, 0.99),
          soak: MathUtils.clamp(Number(e[10]) || 0, 0, 24)
        });
      });
      return out;
    }
  }

  /**
   * Logbook rules: the notebook that replaced the side task list.
   * Discoveries (places, finds, recipes, milestones) are recorded
   * once, with the game day they happened on; entries backfilled
   * from an older save carry no day. Notes are the player's own
   * text, kept verbatim up to a generous cap.
   */
  class LogbookRules {
    static get NOTE_LIMIT() { return 4000; }
    static get KINDS() { return ["place", "find", "recipe", "milestone"]; }

    static sanitizeNotes(text) {
      return String(text == null ? "" : text).slice(0, LogbookRules.NOTE_LIMIT);
    }

    /** One clean entry, or null for anything unusable. */
    static normalizeEntry(entry) {
      if (!entry || typeof entry !== "object") return null;
      var kind = LogbookRules.KINDS.indexOf(entry.kind) >= 0 ? entry.kind : "milestone";
      var key = String(entry.key == null ? "" : entry.key).slice(0, 80);
      var title = String(entry.title == null ? "" : entry.title).slice(0, 120);
      if (!key || !title) return null;
      var day = Math.floor(Number(entry.day));
      return { kind: kind, key: key, title: title,
        day: isFinite(day) && day >= 1 ? Math.min(day, 9999) : null };
    }

    /** Clean a loaded list: valid entries only, no duplicates. */
    static normalizeDiscoveries(list) {
      var out = [], seen = {};
      (Array.isArray(list) ? list : []).forEach(function (entry) {
        var clean = LogbookRules.normalizeEntry(entry);
        if (!clean) return;
        var id = clean.kind + ":" + clean.key;
        if (seen[id]) return;
        seen[id] = true;
        out.push(clean);
      });
      return out.slice(0, 300);
    }

    /**
     * Record a discovery in `list` (mutated). True when it is new;
     * an already known entry keeps its original day.
     */
    static addDiscovery(list, entry) {
      var clean = LogbookRules.normalizeEntry(entry);
      if (!clean || !Array.isArray(list)) return false;
      var known = list.some(function (e) {
        return e.kind === clean.kind && e.key === clean.key;
      });
      if (known) return false;
      list.push(clean);
      return true;
    }

    /** "Tag 17 · Sommer", or "" for backfilled entries without a day. */
    static dayLabel(entry) {
      if (!entry || !entry.day) return "";
      return "Tag " + entry.day + " · " + TimeSystem.seasonForDay(entry.day);
    }
  }

  /**
   * Island-map rules: which waypoints are allowed, and the
   * bearing/distance the HUD arrow shows (the drawing: paper-map.js). North is -z and
   * east is +x, matching how the map is drawn; a bearing runs
   * clockwise from north, like a compass.
   */
  class MapRules {
    /** Clean a loaded/clicked waypoint, or null. Clamped to the map. */
    static normalizeWaypoint(wp, range) {
      if (!wp || typeof wp !== "object") return null;
      var x = Number(wp.x), z = Number(wp.z);
      if (!isFinite(x) || !isFinite(z)) return null;
      var lim = Math.abs(range) || 2320;
      return { x: MathUtils.clamp(x, -lim, lim),
               z: MathUtils.clamp(z, -lim, lim) };
    }
    /** The place in a text like "979 / -183", as the performance plate writes it, or null. */
    static parsePlace(text) {
      var found = String(text || "").replace(/[\u2212\u2013]/g, "-").match(/-?\d+(?:\.\d+)?/g);
      return found && found.length > 1 ? { x: Number(found[0]), z: Number(found[1]) } : null;
    }
    static placeText(place) {
      return (Math.round(place.x) + " / " + Math.round(place.z)).replace(/-/g, "\u2212");
    }
    static distance(from, to) {
      return Math.hypot(to.x - from.x, to.z - from.z);
    }
    /** Compass bearing from -> to, radians clockwise from north. */
    static bearing(from, to) {
      return Math.atan2(to.x - from.x, -(to.z - from.z));
    }
    /**
     * Bearing relative to the camera: 0 straight ahead, positive to
     * the right (clockwise on screen). The camera sits at
     * player + (sin yaw, cos yaw) and looks back at the player, so
     * its compass heading is -yaw.
     */
    static relativeBearing(bearing, cameraYaw) {
      var rel = bearing + cameraYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel <= -Math.PI) rel += Math.PI * 2;
      return rel;
    }
    /** Within this many metres the waypoint counts as reached. */
    static get ARRIVED_METRES() { return 8; }
    /**
     * Where the F12 test teleport puts the feet at the waypoint: on the
     * ground there, or swimming at the surface when the water over that
     * ground is chest-deep. A floor above the water (a hut floor, say)
     * stays dry, because the depth counts from the ground given, not
     * from the bed under the water.
     */
    static teleportLanding(ground, waterLevel, waterDepth, swimDepth) {
      var depth = Math.min(Number(waterDepth) || 0, waterLevel - ground);
      if (depth > swimDepth) {
        return { y: waterLevel - 0.95, depth: depth, swimming: true };
      }
      return { y: ground, depth: Math.max(0, depth), swimming: false };
    }
  }

  /**
   * Lying trunks (felled, storm-fallen and old deadwood, palm trunks
   * included) are worked segment by segment: every cut removes one
   * visible segment and yields wood, until nothing is left. Trees and
   * palms yield three times the wood they used to, on every path that
   * cuts a trunk up; the saw and bandsaw bonus counts threefold too.
   * The saw costs less stamina than the axe.
   */
  class LogRules {
    /** Every tree and palm gives three times its wood. */
    static get YIELD_FACTOR() { return 3; }
    /** Segments a trunk of this wood yield / height is cut into. */
    static segmentsFor(wood, height) {
      var byWood = Math.round((Number(wood) || 0) / 3);
      var byHeight = Math.round((Number(height) || 0) / 5);
      return MathUtils.clamp(Math.max(byWood, byHeight), 2, 8);
    }
    /** Wood one cut gives: the trunk's total spread over its
        segments (never zero), plus the saw bonus. leftBefore is the
        segment count before this cut. */
    static yieldFor(totalWood, totalSegments, leftBefore, tool) {
      var segs = Math.max(1, Math.floor(totalSegments) || 1);
      var total = Math.max(segs, Math.floor(totalWood) || 0);
      var base = Math.floor(total / segs);
      var index = segs - Math.max(1, Math.floor(leftBefore) || 1);
      var gained = base + (index < total % segs ? 1 : 0);
      return LogRules.YIELD_FACTOR *
        (gained + (tool === "bandsaw" ? 2 : tool === "saw" ? 1 : 0));
    }
    static staminaFor(tool) {
      return tool === "bandsaw" ? 0.9 : tool === "saw" ? 1.2 : 2.2;
    }
    /** Clean a stored segment count; null when absent (old save). */
    static normalizeLeft(value, total) {
      if (value == null || !isFinite(Number(value))) return null;
      return MathUtils.clamp(Math.floor(Number(value)), 0,
        Math.max(0, Math.floor(total) || 0));
    }
  }

  /**
   * Inventory catalog: Factorio-style categories and discovery
   * visibility. Basic items are known from the start; rare bonus
   * materials and hunted meat stay completely hidden (no slot, no
   * name, no count) until first obtained, then stay discovered
   * forever, even at zero count. Known items persist in the save;
   * older saves migrate from positive inventory/cabinet counts.
   */
  class ItemCatalog {
    static get CATEGORIES() {
      return [
        { id: "all", label: "Alle" },
        { id: "food", label: "Nahrung" },
        { id: "materials", label: "Materialien" },
        { id: "tools", label: "Werkzeuge" },
        { id: "building", label: "Baustoffe" },
        { id: "other", label: "Sonstiges" }
      ];
    }
    static get RARE() {
      return ["coal", "quartz", "ironOre", "copperOre", "sulfur", "goldNugget"];
    }
    static get HIDDEN_UNTIL_FOUND() {
      return ItemCatalog.RARE.concat(["meat", "roast", "brick", "charcoal", "ironBar", "copperBar", "metalParts",
        "smokedFish", "smokedMeat", "smokedCrab", "salt", "saltedFish", "saltedMeat", "frog", "worm", "butterfly"], CookRules.TYPES);
    }
    static categoryOf(type) {
      if (Catalogs.tools[type] || type === "vessel" || type === "arrow" || type === "fishTrap" || type === "pan" || type === "ladder") return "tools";
      var map = {
        pear: "food", plum: "food", cherry: "food", orange: "food", walnut: "food", chestnut: "food", hazelnut: "food",
        coconut: "food", apple: "food", berry: "food", fish: "food",
        crab: "food", frog: "food", grain: "food", flour: "food", bread: "food", smokedFish: "food",
        smokedMeat: "food", smokedCrab: "food", roast: "food",
        saltedFish: "food", saltedMeat: "food",
        grilledFish: "food", grilledCrab: "food", grilledFrog: "food", panFish: "food", panMeat: "food", panCrab: "food", panFrog: "food", islandPan: "food",
        porcini: "food", chanterelle: "food",
        parasol: "food", russula: "food", meat: "food",
        birchBark: "materials", birchGlue: "materials", branch: "materials",
        grassTuft: "materials", rope: "materials", coal: "materials", quartz: "materials",
        ironOre: "materials", copperOre: "materials", sulfur: "materials",
        goldNugget: "materials", charcoal: "materials", ironBar: "materials", salt: "materials",
        copperBar: "materials", metalParts: "materials",
        worm: "other", butterfly: "other",
        wood: "building", stone: "building", reed: "building",
        clay: "building", clayPot: "building", sleepMat: "building", brick: "building"
      };
      return map[type] || "other";
    }
    /** Every inventory entry (stackables, tools, vessel) in order. */
    static allEntries() {
      return CabinetStorage.ITEMS.concat(Catalogs.toolOrder, ["vessel"]);
    }
    static knownInitially() {
      return ItemCatalog.allEntries().filter(function (type) {
        return ItemCatalog.HIDDEN_UNTIL_FOUND.indexOf(type) < 0;
      });
    }
    static isKnown(known, type) {
      return ItemCatalog.HIDDEN_UNTIL_FOUND.indexOf(type) < 0 ||
        (Array.isArray(known) && known.indexOf(type) >= 0);
    }
    /** Visible entries for a tab; unknown items never appear. */
    static visible(known, category) {
      return ItemCatalog.allEntries().filter(function (type) {
        return ItemCatalog.isKnown(known, type) &&
          (!category || category === "all" ||
            ItemCatalog.categoryOf(type) === category);
      });
    }
    /** Record a first find in `known` (mutated). True when new. */
    static discover(known, type) {
      if (!Array.isArray(known) || !Catalogs.items[type]) return false;
      if (known.indexOf(type) >= 0) return false;
      known.push(type);
      return true;
    }
    /**
     * Clean a loaded known list and migrate: basics are always
     * known, and anything already carried or stored in a cabinet
     * counts as discovered.
     */
    static normalizeKnown(list, inv, cabinetContents) {
      var known = ItemCatalog.knownInitially();
      (Array.isArray(list) ? list : []).forEach(function (type) {
        if (Catalogs.items[type] && known.indexOf(type) < 0) known.push(type);
      });
      CabinetStorage.ITEMS.forEach(function (type) {
        var carried = inv && Number(inv[type]) > 0;
        var stored = (Array.isArray(cabinetContents) ? cabinetContents : [])
          .some(function (c) { return c && Number(c[type]) > 0; });
        if ((carried || stored) && known.indexOf(type) < 0) known.push(type);
      });
      return known;
    }
  }

  /**
   * Rare bonus materials from smashing boulders and mining rock
   * faces: about 8% total chance per successful hammer hit for one
   * extra piece, weighted from common coal to a very rare gold
   * nugget. The normal 1-3 stones are always yielded on top.
   */
  class RareDropRules {
    static get TABLE() {
      return [
        ["coal", 0.028], ["quartz", 0.020], ["ironOre", 0.014],
        ["copperOre", 0.010], ["sulfur", 0.006], ["goldNugget", 0.002]
      ];
    }
    /** Bonus type for a roll 0..1, or null. factor scales the chance. */
    static roll(randomValue, factor) {
      var r = (randomValue == null ? Math.random() : randomValue) /
        Math.max(0.0001, factor == null ? 1 : factor);
      var acc = 0;
      for (var i = 0; i < RareDropRules.TABLE.length; i++) {
        acc += RareDropRules.TABLE[i][1];
        if (r < acc) return RareDropRules.TABLE[i][0];
      }
      return null;
    }
  }

  /**
   * Mining exposed rock faces with the hammer. The terrain never
   * deforms; instead each worked spot keeps crack marks that deepen
   * with repeated hits. A spot worked several times is exhausted
   * (much less stone, rare finds unlikely) and regenerates over
   * game days, so moving to another face pays. Spots merge when
   * close, the list is bounded, and everything persists.
   */
  class MiningRules {
    static get MAX_SPOTS() { return 120; }
    static get MERGE_METRES() { return 2.4; }
    static get EXHAUST_HITS() { return 6; }
    static get REGEN_HOURS_PER_HIT() { return 24; }
    /**
     * Is this an exposed, steep rock face the hammer can work?
     * sample: { slopeAhead (rise per metre over the next metres),
     * rise (height gained), facing (dot of look and uphill),
     * blocked (building/cave/ruin/wreck in the way), swimming,
     * climbing, hammer }. Gentle or grassy slopes are rejected.
     */
    static isRockFace(sample) {
      if (!sample || sample.blocked || sample.swimming || sample.climbing) return false;
      if (!sample.hammer) return false;
      return sample.slopeAhead >= 1.15 && sample.rise >= 2.2 &&
        sample.facing >= 0.45;
    }
    /** Hits still counting against a spot after regeneration. */
    static effectiveHits(spot, now) {
      if (!spot) return 0;
      var regrown = Math.floor(Math.max(0, (now || 0) - (spot.lastHour || 0)) /
        MiningRules.REGEN_HOURS_PER_HIT);
      return Math.max(0, (spot.hits || 0) - regrown);
    }
    static exhausted(spot, now) {
      return MiningRules.effectiveHits(spot, now) >= MiningRules.EXHAUST_HITS;
    }
    /**
     * Yield of one hit: normal stone plus the rare bonus roll.
     * An exhausted spot usually gives a single stone and only a
     * quarter of the rare chance.
     */
    static yieldFor(spot, now, stoneRoll, rareRoll) {
      var tired = MiningRules.exhausted(spot, now);
      var stone = BoulderRules.yieldFor(stoneRoll);
      if (tired) stone = (stoneRoll == null ? Math.random() : stoneRoll) < 0.6 ? 1 : 0;
      return {
        stone: stone,
        rare: RareDropRules.roll(rareRoll, tired ? 0.25 : 1),
        exhausted: tired
      };
    }
    /** Find the stored spot near a point, or null. */
    static spotNear(spots, x, y, z) {
      var best = null, bestD = MiningRules.MERGE_METRES;
      (Array.isArray(spots) ? spots : []).forEach(function (spot) {
        var d = Math.hypot(spot.x - x, (spot.y - y) * 0.7, spot.z - z);
        if (d < bestD) { bestD = d; best = spot; }
      });
      return best;
    }
    /**
     * Record a hit at a point in `spots` (mutated, bounded):
     * nearby hits deepen the same crack spot instead of adding
     * new ones. Returns the spot.
     */
    static recordHit(spots, point, now) {
      var spot = MiningRules.spotNear(spots, point.x, point.y, point.z);
      if (!spot) {
        spot = { x: point.x, y: point.y, z: point.z,
                 nx: point.nx || 0, nz: point.nz || 1,
                 hits: 0, lastHour: now || 0,
                 seed: Math.abs(Math.sin(point.x * 12.9898 + point.z * 78.233)) };
        spots.push(spot);
        while (spots.length > MiningRules.MAX_SPOTS) spots.shift();
      }
      /* Regenerated hits are forgiven before counting the new one. */
      spot.hits = MiningRules.effectiveHits(spot, now) + 1;
      spot.lastHour = now || 0;
      return spot;
    }
    /** Clean a loaded spot list: finite, bounded, merged. */
    static normalizeSpots(list) {
      var out = [];
      (Array.isArray(list) ? list : []).forEach(function (e) {
        if (!e || !isFinite(e.x) || !isFinite(e.y) || !isFinite(e.z)) return;
        var spot = MiningRules.spotNear(out, e.x, e.y, e.z);
        if (spot) {
          spot.hits = Math.max(spot.hits, Math.floor(Number(e.hits)) || 0);
          spot.lastHour = Math.max(spot.lastHour, Number(e.lastHour) || 0);
          return;
        }
        out.push({
          x: e.x, y: e.y, z: e.z,
          nx: isFinite(e.nx) ? e.nx : 0, nz: isFinite(e.nz) ? e.nz : 1,
          hits: Math.max(0, Math.min(40, Math.floor(Number(e.hits)) || 0)),
          lastHour: Math.max(0, Number(e.lastHour) || 0),
          seed: isFinite(e.seed) ? e.seed : 0.5
        });
      });
      return out.slice(-MiningRules.MAX_SPOTS);
    }
  }

  /**
   * Hunting with bow and spear. Animals stay peaceful otherwise;
   * a hit startles the herd, enough hits bring the animal down
   * and yield meat (fish yield a fish). Projectiles fly with
   * gravity and are tested against a simple sphere per animal.
   */
  class HuntingRules {
    static get HEALTH() {
      return { deer: 3, boar: 3, monkey: 2, iguana: 1, macaw: 1, fish: 1 };
    }
    static get DAMAGE() { return { bow: 2, spearThrow: 2, spearMelee: 1 }; }
    static lootFor(kind) {
      if (kind === "fish") return { fish: 1 };
      if (kind === "deer" || kind === "boar") return { meat: 2 };
      if (kind === "monkey" || kind === "iguana" || kind === "macaw") return { meat: 1 };
      return {};
    }
    /** Advance a projectile {x,y,z,vx,vy,vz} by dt seconds. */
    static stepProjectile(p, dt) {
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      return p;
    }
    static hitsSphere(p, centre, radius) {
      return Math.hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z) <= radius;
    }
  }

  /**
   * Pruning: branches can be cut from a living tree a few times without
   * felling it; they regrow over days. Saved. (Tall grass: tall-grass.js.)
   */
  class GrowthRules {
    static get PRUNE_REGROW_HOURS() { return 72; }
    static get PRUNE_MAX() { return 3; }
    /** Branches one pruning gives: three times the old two. */
    static get PRUNE_BRANCHES() { return 6; }
    /** Cut times still in effect at `now` (game hours). */
    static activeCuts(cuts, now, regrowHours) {
      return (Array.isArray(cuts) ? cuts : []).filter(function (at) {
        return isFinite(at) && now - at < regrowHours;
      });
    }
    static pruneLeft(cuts, now) {
      return Math.max(0, GrowthRules.PRUNE_MAX -
        GrowthRules.activeCuts(cuts, now, GrowthRules.PRUNE_REGROW_HOURS).length);
    }
    /** Clean a loaded { key: [hours] } map, bounded. */
    static normalizeCutMap(map, now, regrowHours) {
      var out = {};
      if (!map || typeof map !== "object") return out;
      Object.keys(map).slice(0, 2000).forEach(function (key) {
        var cuts = GrowthRules.activeCuts(map[key], now, regrowHours).slice(0, 8);
        if (cuts.length) out[key] = cuts;
      });
      return out;
    }
  }

  /**
   * Test starting kit: every tool on the belt, the drinking vessel,
   * and five of every stackable item. New games start with it;
   * existing saves are topped up exactly once (the save carries a
   * starterKit flag afterwards), never reducing larger counts and
   * never duplicating the unique tools.
   */
  class StarterKit {
    /* Rare bonus materials and hunted meat stay undiscovered: the
       test kit never grants them, so they only appear once found. */
    static items() {
      return CabinetStorage.ITEMS.filter(function (type) {
        /* One pan is enough. */
        return type !== "pan" && ItemCatalog.HIDDEN_UNTIL_FOUND.indexOf(type) < 0;
      });
    }
    static tools() { return Catalogs.toolOrder.filter(function (type) { return Catalogs.foundTools.indexOf(type) < 0; }); }
    static apply(state) {
      StarterKit.tools().forEach(function (type) { state.tools[type] = true; });
      state.vessel.owned = true;
      if (!(state.vessel.water > 0)) state.vessel.water = 3;
      StarterKit.items().forEach(function (type) {
        state.inv[type] = Math.max(StarterKit.AMOUNT,
          Math.floor(state.inv[type]) || 0);
      });
      return state;
    }
    /** One-time migration for an existing save; returns true when
        the kit was applied (the caller then stores the flag). */
    static migrate(state, alreadyApplied) {
      if (alreadyApplied) return false;
      StarterKit.apply(state);
      return true;
    }
    /**
     * One-time expansion for saves that already had the old kit:
     * the five new tools join the belt and branches, grass tufts
     * and arrows are topped up to five. Rare materials and meat
     * are never granted. Returns true when applied.
     */
    static migrateExpansion(state, alreadyApplied) {
      if (alreadyApplied) return false;
      StarterKit.tools().forEach(function (type) { state.tools[type] = true; });
      ["branch", "grassTuft", "arrow"].forEach(function (type) {
        state.inv[type] = Math.max(StarterKit.AMOUNT,
          Math.floor(state.inv[type]) || 0);
      });
      return true;
    }
    /** One-time grant of a single later tool (the bandsaw). */
    static migrateTool(state, type, alreadyApplied) {
      if (alreadyApplied) return false;
      state.tools[type] = true;
      return true;
    }
    /** One-time pan for saves from before cooking. */
    static migratePan(state, alreadyApplied) {
      if (alreadyApplied) return false;
      state.inv.pan = Math.max(1, Math.floor(state.inv.pan) || 0);
      return true;
    }
    /**
     * One-time farming kit for saves from before the hoe and the
     * scythe: both tools join the belt and grain is topped up to
     * five, exactly like the earlier kits and never repeating.
     */
    static migrateFarming(state, alreadyApplied) {
      if (alreadyApplied) return false;
      state.tools.hoe = true;
      state.tools.scythe = true;
      state.inv.grain = Math.max(StarterKit.AMOUNT,
        Math.floor(state.inv.grain) || 0);
      return true;
    }
  }
  StarterKit.AMOUNT = 5;

  /**
   * Ancient giant trees (the ~55 m deciduous / ~65 m pine class and
   * the landmark giants) are far too thick for axe, saw or machete:
   * only the bandsaw fells them, slowly. Normal trees are unaffected.
   */
  class GiantTreeRules {
    static isGiant(tree) {
      if (!tree) return false;
      return !!tree.giant || tree.ageClass === "ancient" ||
        (tree.ageFactor || 0) > 2.3 || (tree.height || 0) >= 48;
    }
    static canFell(tool, tree) {
      return !GiantTreeRules.isGiant(tree) || tool === "bandsaw";
    }
  }
  GiantTreeRules.BANDSAW_DAMAGE = 3;

  class GameState {
    static create(spawn, groundY) {
      var inv = {}, tools = { equipped: "axe", stowed: null }, kit = StarterKit.items();
      CabinetStorage.ITEMS.forEach(function (type) { inv[type] = type === "pan" ? 1 : kit.indexOf(type) >= 0 ? StarterKit.AMOUNT : 0; });
      StarterKit.tools().forEach(function (type) { tools[type] = true; });
      return {
        mode: "menu",
        px: spawn.x, pz: spawn.z, py: groundY, vy: 0, grounded: true,
        face: Math.PI, yaw: 0, pitch: 0.34,
        health: 100, hunger: 85, thirst: 85, stamina: 100,
        resting: false, restingOn: null, restY: 0,
        vessel: { owned: true, water: 3 },
        inv: inv,
        knownItems: ItemCatalog.knownInitially(),
        totals: { food: 0, wood: 0, stone: 0, eaten: 0, sea: 0, forage: 0 },
        hour: 7.5, day: 1, wasNight: false, cold: false, heat: 0, lavaTouch: false, swimming: false,
        diving: false, breath: 100,
        speedNow: 0, skid: null, playTime: 0, menuAngle: 0.6,
        // Test starting kit: every tool is on the belt from the
        // beginning (crafting replacements stays possible), and the
        // inventory above holds five of every stackable item.
        tools: tools,

        nearNode: null, nearHut: null, nearAction: null, nearTree: null,
        nearHole: null, nearSleep: null, nearCabinet: null, nearBoulder: null,
        buildOpen: false, sleeping: false,
        inventoryOpen: false, logbookOpen: false, notes: "", discoveries: [], waypoint: null,
        announced: {}
      };
    }
  }

  /* How far the camera stands behind the player (metres). */
  var CameraDistance = {
    START: 6.7, NEAREST: 4, FARTHEST: 20, STEP: 1.4,
    /** One notch of the wheel; direction: 1 away, -1 closer. */
    zoom: function (distance, direction) {
      return MathUtils.clamp(distance + direction * CameraDistance.STEP, CameraDistance.NEAREST, CameraDistance.FARTHEST);
    },
    /** Of a saved game. 10.1 was the start distance before: whoever never zoomed gets the new one. */
    restored: function (saved) {
      if (typeof saved !== "number" || !isFinite(saved) || saved === 10.1) return CameraDistance.START;
      return MathUtils.clamp(saved, CameraDistance.NEAREST, CameraDistance.FARTHEST);
    }
  };

  InselAdventure.MathUtils = MathUtils;
  InselAdventure.CameraDistance = CameraDistance;
  InselAdventure.SeededRandom = SeededRandom;
  InselAdventure.GameConfig = GameConfig;
  InselAdventure.Catalogs = Catalogs;
  InselAdventure.Inventory = Inventory;
  InselAdventure.ToolBelt = ToolBelt;
  InselAdventure.CabinetStorage = CabinetStorage;
  InselAdventure.BoulderRules = BoulderRules;
  InselAdventure.TreeAgeRules = TreeAgeRules;
  InselAdventure.TreeSpacingRules = TreeSpacingRules;
  InselAdventure.TimeSystem = TimeSystem;
  InselAdventure.SurvivalSystem = SurvivalSystem;
  InselAdventure.HeatRules = HeatRules;
  InselAdventure.SleepRules = SleepRules;
  InselAdventure.SeaLifeRules = SeaLifeRules;
  InselAdventure.WormRules = WormRules;
  InselAdventure.CookRules = CookRules;
  InselAdventure.ForageRules = ForageRules;
  InselAdventure.PalmHabitatRules = PalmHabitatRules;
  InselAdventure.DrinkRules = DrinkRules;
  InselAdventure.PitRules = PitRules;
  InselAdventure.BirchRules = BirchRules;
  InselAdventure.FurnaceRules = FurnaceRules;
  InselAdventure.SmokeRules = SmokeRules;
  InselAdventure.SaltRules = SaltRules;
  InselAdventure.FishTrapRules = FishTrapRules;
  InselAdventure.LogbookRules = LogbookRules;
  InselAdventure.LogRules = LogRules;
  InselAdventure.StarterKit = StarterKit;
  InselAdventure.ItemCatalog = ItemCatalog;
  InselAdventure.RareDropRules = RareDropRules;
  InselAdventure.MiningRules = MiningRules;
  InselAdventure.HuntingRules = HuntingRules;
  InselAdventure.GrowthRules = GrowthRules;
  InselAdventure.GiantTreeRules = GiantTreeRules;
  InselAdventure.MapRules = MapRules;
  InselAdventure.GameState = GameState;

  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure;
})(typeof window !== "undefined" ? window : globalThis);
