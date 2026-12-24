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
    { id: "warning", place: "mine", at: [1.2, 1.4, 1.3], stays: true, title: "Warnschild am Stollen", text: "„BETRETEN VERBOTEN! Hinterer Gang eingestürzt am 2. Mai 1792. Gott sei ihnen gnädig.“" }
  ];
  /* Supplies: opened once, contents go into the bag. */
  var STORES = [
    { id: "s-cliff", place: "cliffCave4", at: [1.4, -8.4], model: "jar", loot: { coconut: 2, stone: 2 }, title: "Vorratskrug" },
    { id: "s-mine", place: "mine", at: [-1.8, -34.4], model: "crate", loot: { wood: 5, stone: 4 }, title: "Werkzeugkiste" },
    { id: "s-pool", place: "cave2", at: [5.0, -23.4], model: "jar", loot: { stone: 4, shell: 2 }, title: "Alter Krug" },
    { id: "s-crack", place: "cave", at: [-7.0, -24.0], model: "crate", loot: { wood: 6 }, title: "Kiste eines Schatzsuchers" }
  ];

  class RelicLog {
    constructor() { this.found = {}; }
    static all() { return FINDS.concat(STORES); }
    static get(id) { return RelicLog.all().filter(function (r) { return r.id === id; })[0] || null; }
    has(id) { return !!this.found[id]; }
    /** Marks a find; false when it was found before or does not exist. */
    add(id) {
      if (this.found[id] || !RelicLog.get(id)) return false;
      return (this.found[id] = true);
    }
    count() { var self = this; return FINDS.filter(function (f) { return self.found[f.id]; }).length; }
    total() { return FINDS.length; }
    discs() { var self = this; return FINDS.filter(function (f) { return f.disc && self.found[f.id]; }).length; }
    serialize() { return Object.keys(this.found); }
    restore(list) {
      var self = this;
      this.found = {};
      if (Array.isArray(list)) list.forEach(function (id) { self.add(String(id)); });
    }
  }
  RelicLog.FINDS = FINDS;
  RelicLog.STORES = STORES;

  InselAdventure.RelicLog = RelicLog;
  if (typeof module !== "undefined" && module.exports) module.exports = { RelicLog: RelicLog };
})(typeof globalThis !== "undefined" ? globalThis : this);
