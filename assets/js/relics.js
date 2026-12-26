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

  /* at: cave or building frame of the place [x, z] or [x, y, z];
     spot: point the model of the place has named, see mine-models.js and temple-models.js;
     stays: is read or looked at and remains where it is. */
  var FINDS = [
    { id: "hook", place: "cliffCave", at: [1.5, -8.6], model: "hook", title: "Angelhaken aus Muschel", text: "Fein geschliffen aus einer großen Muschel. Wer hier oben im Kliff wohnte, holte sein Essen aus dem Meer tief unten." },
    { id: "figure", place: "cliffCave1", at: [-7.6, -14.0], model: "figure", title: "Tonfigur", text: "Eine kleine Gestalt mit ausgebreiteten Armen und einer Sonne auf der Brust. Der Daumenabdruck des Töpfers ist noch im Ton zu sehen." },
    { id: "voyage", place: "cliffCave2", at: [0, 2.0, -17.2], stays: true, title: "Wandbild der großen Fahrt", text: "Boote mit vielen Menschen, darüber die Sonne. Die Boote fahren nicht zur Insel her, sondern von ihr weg. Warum ist das Volk der Sonne fortgegangen?" },
    { id: "knots", place: "cliffCave2", at: [3.6, -23.4], model: "knots", title: "Knotenschnüre", text: "Bunte Schnüre mit Hunderten von Knoten: So hat das Volk der Sonne gezählt und erzählt. Am Ende hängt eine Schnur ganz ohne Knoten." },
    { id: "jar", place: "cliffCave4", at: [-4.4, -11.4], model: "jar", title: "Versiegelter Krug", text: "Im Krug liegen verkohlte Maiskörner. Auf dem Siegel sind drei Scheiben und eine Tür eingeritzt." },
    { id: "disc1", place: "cave", at: [-8.4, -34.6], model: "disc", disc: true, title: "Sonnenscheibe des Morgens", text: "Eine schwere goldene Scheibe mit einer aufgehenden Sonne. Am Rand sind Kerben, als würde sie genau in eine runde Vertiefung passen." },
    { id: "lost", place: "cave", at: [0.6, -29.6], model: "paper", title: "Zettel eines Verirrten", text: "„Fackel aus. Ich höre Wasser tropfen und zähle die Schritte. Wer das findet: Der Schatz ist echt. Der Tempel macht nur mit allen drei Scheiben auf. — J. Brandt, Zimmermann der Morgenstern“" },
    { id: "disc2", place: "cave1", at: [0, -30.2], model: "disc", disc: true, title: "Sonnenscheibe des Mittags", text: "Auf dieser Scheibe steht die Sonne ganz oben. Sie lag auf dem Grab eines Menschen, der sehr wichtig gewesen sein muss." },
    { id: "mountain", place: "cave1", at: [-4.2, 1.7, -14.0], stays: true, title: "Wandbild vom Feuerberg", text: "Der Berg spuckt Feuer, ein roter Strom läuft herab, und die Menschen heben die Arme. Neben ihnen wartet ein Boot. Das ist also passiert." },
    { id: "bowl", place: "cave2", at: [-5.2, -24.6], model: "bowl", title: "Opferschale", text: "Am Wasser unter der Erde haben sie Blumen und Früchte abgelegt. In der Schale kleben noch Samen." },
    { id: "minebook", place: "mine", at: [-11.4, -25.2], model: "book", title: "Grubenbuch", text: "„14. März 1792. Wieder nur taubes Gestein. Kapitän Harms will tiefer graben, die Männer wollen heim. Nachts knackt das Holz. Brandt sagt, der Berg mag uns nicht.“" },
    { id: "lamp", place: "mine", at: [2.6, -36.4], model: "lamp", title: "Grubenlampe", text: "Eine Öllampe aus Messing, eingeritzt sind die Buchstaben J. B. und das Schiff „Morgenstern“. Der Docht ist trocken." },
    { id: "warning", place: "mine", at: [1.2, 1.4, 1.3], stays: true, title: "Warnschild am Stollen", text: "„BETRETEN VERBOTEN! Hinterer Gang eingestürzt am 2. Mai 1792. Gott sei ihnen gnädig.“" },
    { id: "calendar", place: "temple", at: [7, 1.5, 24.6], stays: true, title: "Bildsäule der drei Sonnen", text: "Drei Sonnen nebeneinander: eine geht auf, eine steht hoch, eine geht unter. Darunter ein Tor. Morgen, Mittag, Abend – zusammen öffnen sie es." },
    { id: "mask", place: "temple", at: [0, 12.66, -4.5], model: "mask", title: "Goldmaske des Sonnenkönigs", text: "Hinter dem Tor lag sie die ganze Zeit. Innen steht in Bildzeichen: „Wir gehen über das Meer, wenn der Berg spricht. Wer nach uns kommt, soll die Insel achten.“" },
    { id: "disc3", place: "fortress", at: [0.1, 2.47, -7.45], model: "disc", disc: true, title: "Sonnenscheibe des Abends", text: "Eine untergehende Sonne über dem Meer. Hier oben haben sie jeden Abend gewartet, bis das Licht verschwand." },
    { id: "spear", place: "fortress", at: [8.4, 0.05, 3.2], model: "blade", title: "Klinge aus Vulkanglas", text: "Schwarz, glatt und schärfer als jedes Messer. Der Wächter hat sie wohl beim Aufbruch vergessen." },
    { id: "diary", place: "village", at: [-11.6, 3.45, -4.6], model: "book", title: "Tagebuch der Fischer", text: "„Die Netze bleiben leer, und im Riff ziehen die Haie immer engere Kreise. Morgen fahren wir alle zu den Verwandten auf die Nachbarinsel. Großmutter sagt den Pfählen Lebewohl.“" },
    { id: "toy", place: "village", at: [13.4, 1.5, 52.2], model: "toy", title: "Spielzeugboot", text: "Ein kleines Auslegerboot, aus einem Stück geschnitzt. Am Bug ist ein lachendes Gesicht." },
    { id: "logbook", place: "ship", ship: [-12.7, 2.27, -0.9], model: "book", title: "Logbuch der Morgenstern", text: "„9. November 1791. Sturm aus Südwest, das Ruder ist gebrochen. Voraus ein hohes Kliff mit Fenstern darin. Fenster! Gott steh uns bei. — Harms, Kapitän“" },
    { id: "bell", place: "ship", ship: [9.4, 2.4, 0], stays: true, title: "Schiffsglocke", text: "Grün angelaufen, aber sie klingt noch. Am Rand steht: „MORGENSTERN – HAMBURG 1784“." },
    { id: "pickaxe", place: "settlement", spot: "pickaxe", model: "pickaxe", tool: "pickaxe", title: "Spitzhacke", text: "Der Schmied hat sie frisch geschärft und dann liegen lassen. Damit kommst du an Erzadern und durch Geröll: nimm sie in die Hand (Taste Q oder Inventar) und schlag mit E zu." },
    { id: "carbide", place: "settlement", spot: "carbide", model: "carbide", title: "Karbidlampe", text: "Eine Grubenlampe aus Messing, daneben eine volle Dose Karbid. Sie leuchtet heller als jede Fackel und brennt nicht ab. Mit T zündest du sie an." },
    { id: "payroll", place: "settlement", spot: "payroll", model: "book", title: "Lohnbuch der Grube St. Barbara", text: "„1889: 12 Mann. 1893: 41 Mann. 1896: 38 Mann, davon 4 ohne Lohn, da verstorben.“ Die letzte Seite ist leer bis auf einen Satz: „Alle ausbezahlt. 3. Oktober 1897.“" },
    { id: "mineplan", place: "settlement", spot: "mineplan", model: "paper", title: "Grubenriss", text: "Eine Zeichnung der Stollen: links der Pferdestall und die ersoffene Sohle, rechts der Abbau. Hinter dem Bruch im Hauptstollen steht mit rotem Stift: „Silberhöhle – nicht melden!“" },
    { id: "letter", place: "settlement", spot: "letter", model: "paper", title: "Brief an Theres", text: "„Liebe Theres, das Schiff kommt erst im Herbst. Wir haben ein altes Loch angebohrt, da lagen Bretter mit deutscher Schrift drin, hundert Jahre alt! Einer hieß Brandt. Der Steiger sagt, wir sollen den Mund halten. Dein Josef“" },
    { id: "harmonica", place: "settlement", spot: "harmonica", model: "harmonica", title: "Mundharmonika", text: "Verbeult, aber zwei Töne gehen noch. In den Deckel hat jemand geritzt: „Sonntags für alle“." },
    { id: "doll", place: "settlement", spot: "doll", model: "doll", title: "Stoffpuppe", text: "Aus Fördergurt und Putzlappen genäht. Es haben also auch Kinder hier gelebt." },
    { id: "graves", place: "settlement", spot: "graves", stays: true, title: "Vier Kreuze am Hang", text: "„Hier ruhen Anton, Josef, Mirko und der kleine Luis. Glück auf, der Berg hat sie behalten. 19. September 1897.“" },
    { id: "ponies", place: "colliery", at: [-24.0, 0.0, -54.2], stays: true, title: "Namen im Pferdestall", text: "Über den Krippen stehen mit Kreide „Lotte“ und „Max“. Darunter Striche für jede Schicht. Bei Lotte steht zuletzt: „Darf wieder auf die Wiese.“" },
    { id: "silver", place: "colliery", at: [-6.0, -94.6], model: "book", title: "Tagebuch des Steigers", text: "„Hinter dem Hauptstollen ist der Berg hohl. Kristalle, groß wie ein Mann, und an der Wand eine Sonne, viel älter als alles von uns. Als wir sie anfassten, hat der Berg gebebt. Ich habe den Gang selbst zugesprengt. Wer das liest: Lass sie in Ruhe.“" },
    { id: "beasts", place: "firesite", spot: "tablet", stays: true, title: "Bildtafel der drei Tiere", text: "Drei Tiere, von links nach rechts. Zuerst weckt die Schlange die Glut in der Erde. Dann ruft der Vogel den Wind herbei. Zuletzt schlägt der Jaguar die Augen auf, und der Berg öffnet sein Herz." },
    { id: "mirror", place: "firesite", spot: "mirror", model: "mirror", title: "Spiegel aus Vulkanglas", text: "Schwarz und glatt wie ein See bei Nacht. Damit haben die Priester den Rauch über dem Krater beobachtet, ohne sich zum Berg umzudrehen. Das galt als unhöflich." },
    { id: "sandals", place: "firesite", spot: "sandals", model: "sandals", title: "Zwei Sandalen", text: "Ordentlich nebeneinandergestellt, neben der Schlafbank. Wer hier wohnte, ist barfuß losgelaufen." },
    { id: "tally", place: "firetemple", at: [-24.6, -4.44, -52.7], model: "knots", title: "Schnur der ruhigen Tage", text: "Ein Knoten für jeden Tag, an dem der Berg schlief. Tausende, immer im gleichen Abstand. Die letzten drei sind hastig geknüpft, und der letzte ist nicht zugezogen." },
    { id: "spring", place: "firetemple", at: [25.2, -4.7, -47.0], stays: true, title: "Bank an der warmen Quelle", text: "In den Stein sind Hände geritzt, große und ganz kleine. Hier haben sie sich gewaschen und gewärmt, bevor sie zum Feuer gingen." },
    { id: "heart", place: "firetemple", at: [0, -7.36, -91.6], model: "heart", title: "Herz des Feuerbergs", text: "Ein Stein aus Vulkanglas, in dem noch Glut lebt. Er ist warm, aber er verbrennt dich nicht. Solange du ihn trägst, frierst du nachts nicht mehr." },
    { id: "farewell", place: "firetemple", at: [0, -6.9, -111.9], stays: true, title: "Tafel der letzten Priesterin", text: "Eine Frau steht allein vor dem Berg, die Boote sind schon klein am Horizont. Unter ihr drei Zeichen: „Ich bleibe. Ich singe ihm vor. Fahrt, solange er zuhört.“" },
    { id: "wayman", place: "relic2", at: [0, 0.9, 2.0], stays: true, title: "Der steinerne Wegweiser", text: "Die Figur streckt den Arm aus und zeigt mit dem Finger in die Ferne. Auf dem Sockel sind Fußspuren eingeritzt, eine hinter der anderen. Wer ihr folgt, kommt wohl zu einem Tempel." },
    { id: "bighead", place: "relic", at: [0, 0.9, 2.3], stays: true, title: "Der schlafende Riese", text: "Ein Kopf, größer als ein Mensch, halb in der Erde versunken. Auf der Stirn trägt er die Sonne. Die Wurzeln halten ihn fest, als wollte der Wald ihn behalten." },
    { id: "sunstone", place: "relic1", at: [0, 1.0, 1.6], stays: true, title: "Der Sonnenstein", text: "Zwölf Kerben laufen um den runden Stein, eine für jeden Monat. In der Mulde in der Mitte steht Regenwasser, und mittags spiegelt sich darin die Sonne." },
    { id: "fallenking", place: "relic4", at: [1.6, 0.5, 1.4], stays: true, title: "Der gestürzte König", text: "Die Füße stehen noch auf dem Sockel, der Rest liegt im Laub. An den Knöcheln sind Spuren von Meißeln. Die Figur ist nicht umgefallen, jemand hat sie gestürzt." },
    { id: "earthsnake", place: "relic8", at: [1.3, 0.6, 2.9], stays: true, title: "Die Schlange unter der Erde", text: "Sie taucht aus dem Boden auf und wieder hinein. Zwischen den Zähnen steckt eine alte Blume aus Ton. Die Menschen der Sonne haben ihr offenbar Geschenke gebracht." },
    { id: "albatros", place: "flotsam", at: [3, 1.7, -25.5], stays: true, title: "Namensbrett der Albatros", text: "Jemand hat das Brett aufgestellt, damit man es vom Meer aus sieht. Draußen liegt das Schiff gekentert am Felsen. Der Wind singt noch in den Masten." },
    { id: "campnote", place: "flotsam", at: [-24.0, -28.9], model: "paper", title: "Zettel im Lager", text: "„12. Mai 1903. Drei Nächte gewartet, kein Segel. Wir sind zu viert und gehen die Küste entlang nach Norden, zum Leuchtturm. Wer nach uns kommt: Nehmt euch, was ihr braucht. — Lene Petersen, Köchin“" },
    { id: "lifeboat", place: "flotsam", at: [26.4, 1.5, -24.4], stays: true, title: "Rettungsboot Nummer 2", text: "Kieloben und mit einem Loch im Rumpf. Innen sind vier Striche eingeritzt und dahinter ein Wort: „Alle.“" },
    { id: "balloon", place: "balloon", at: [0.4, 2.0, 6.4], stays: true, title: "Der Korb der Aurora", text: "Er pendelt an seinen Seilen, der kleine Ofen ist kalt. Die Eiche hat den Ballon aufgefangen wie eine Hand. Aus dem Korb hängt noch eine Decke, und innen klebt ein Zettel: „Bitte nicht füttern.“" },
    { id: "flightlog", place: "balloon", at: [2.7, 8.6], model: "book", title: "Fahrtenbuch der Ida Wolff", text: "„3. August 1902. Von oben ist die Insel wunderschön: im Westen ein Kliff voller Fenster, im Norden ein Leuchtturm, und am Vulkan schaut ein Gesicht aus dem Berg! Dann kam die Bö. Bin heil unten, der Ballon nicht. Den Blick hätte ich trotzdem nicht verpassen wollen.“" }
  ];
  /* Supplies: opened once, contents go into the bag. */
  var STORES = [
    { id: "s-cliff", place: "cliffCave4", at: [1.4, -8.4], model: "jar", loot: { grain: 6, coconut: 2 }, title: "Vorratskrug" },
    { id: "s-mine", place: "mine", at: [-1.8, -34.4], model: "crate", loot: { wood: 5, stone: 4 }, title: "Werkzeugkiste" },
    { id: "s-pool", place: "cave2", at: [5.0, -23.4], model: "jar", loot: { grain: 4, shell: 2 }, title: "Alter Krug" },
    { id: "s-crack", place: "cave", at: [-7.0, -24.0], model: "crate", loot: { wood: 6 }, title: "Kiste eines Schatzsuchers" },
    { id: "s-ship", place: "ship", ship: [-4.6, -4.6, 0.6], floor: true, model: "chest", loot: { stone: 6, shell: 5, wood: 3 }, title: "Kiste im Laderaum" },
    { id: "s-deck", place: "ship", ship: [-13.9, 1.4, 2.9], model: "crate", loot: { wood: 6 }, title: "Kiste des Zimmermanns" },
    { id: "s-village", place: "village", at: [2.6, 3.5, -17.2], model: "jar", loot: { grain: 8, fish: 1 }, title: "Vorratskrug der Fischer" },
    { id: "s-fort", place: "fortress", at: [-10.6, 0, 3.6], model: "jar", loot: { grain: 5, stone: 2 }, title: "Krug der Wächter" },
    { id: "s-smith", place: "settlement", spot: "engine", model: "crate", loot: { metalParts: 4, ironBar: 1 }, title: "Kiste des Maschinisten" },
    { id: "s-miner", place: "settlement", spot: "food", model: "crate", loot: { grain: 6, saltedMeat: 2 }, title: "Proviantkiste" },
    { id: "s-powder", place: "settlement", spot: "powder", model: "crate", loot: { sulfur: 3, coal: 3 }, title: "Kiste im Pulverhaus" },
    { id: "s-stope", place: "colliery", at: [25.6, -66.2], model: "crate", loot: { coal: 5, ironOre: 3 }, title: "Kiste der Hauer" },
    { id: "s-deep", place: "colliery", at: [0.2, -93.4], model: "chest", loot: { goldNugget: 3, quartz: 4 }, title: "Truhe in der tiefen Kammer" },
    { id: "s-shrine", place: "firesite", spot: "jar", model: "jar", loot: { grain: 6, torch: 2 }, title: "Krug mit Opfergaben" },
    { id: "s-priest", place: "firesite", spot: "store", model: "jar", loot: { clay: 6, grain: 4 }, title: "Vorratskrug der Priester" },
    { id: "s-ember", place: "firetemple", at: [-26.4, -51.6], model: "jar", loot: { sulfur: 4, charcoal: 4 }, title: "Krug mit gelbem Pulver" },
    { id: "s-fire", place: "firetemple", at: [0, -110.4], model: "chest", loot: { goldNugget: 5, quartz: 3 }, title: "Truhe hinter dem Feuer" },
    { id: "s-hut", place: "relic9", at: [2.2, -1.4], model: "jar", loot: { grain: 5, clay: 3 }, title: "Krug in der Waldruine" },
    { id: "s-pillar", place: "relic3", at: [0.4, 0.6], model: "jar", loot: { torch: 2, shell: 2 }, title: "Krug zwischen den Säulen" },
    { id: "s-galley", place: "flotsam", at: [-23.7, -32.0], model: "chest", loot: { bread: 3, saltedMeat: 3, orange: 4, pan: 1 }, title: "Truhe der Köchin" },
    { id: "s-carpenter", place: "flotsam", at: [23.6, -23.2], model: "chest", loot: { metalParts: 3, rope: 2, ironBar: 1 }, title: "Truhe des Schiffszimmermanns" },
    { id: "s-cargo", place: "flotsam", at: [-12.6, -24.6], model: "crate", loot: { grain: 10, salt: 4, saltedFish: 2 }, title: "Frachtkiste" },
    { id: "s-lamps", place: "flotsam", at: [10.2, -23.4], model: "crate", loot: { torch: 3, coal: 4, sleepMat: 1 }, title: "Kiste aus dem Laderaum" },
    { id: "s-tide1", place: "flotsam1", at: [-1.2, -20.4], model: "crate", loot: { wood: 4, orange: 2 }, title: "Angespülte Kiste" },
    { id: "s-tide2", place: "flotsam2", at: [-1.2, -20.4], model: "crate", loot: { wood: 4, bread: 1 }, title: "Angespülte Kiste" },
    { id: "s-pilot", place: "balloon", at: [-1.3, 8.2], model: "chest", loot: { bread: 2, smokedMeat: 2, apple: 3, sleepMat: 1 }, title: "Reisetruhe der Ballonfahrerin" },
    { id: "s-ballast", place: "balloon", at: [4.6, 5.2], model: "crate", loot: { rope: 3, coal: 4, metalParts: 2 }, title: "Werkzeugkiste der Aurora" }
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
