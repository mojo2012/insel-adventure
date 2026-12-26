/**
 * Insel Adventure - German texts of the things in data/.
 *
 * The keys are those of the data files; tests/catalogs.test.js finds one that is
 * missing on either side. Another language is a file like this one with its own key
 * in Languages. {name}, {count}, {fuel}, ... are filled in when the text is shown.
 *
 * items: verb: what the prompt says for taking it; desc: in the inventory; useText, makeText:
 *   the button there with some at hand and without; got: note after picking one up;
 *   eaten: note after a meal, or why it is refused; amount: name in a list of costs.
 * tools: made: line in the logbook, only for those that open up something new.
 * recipes: desc: in the building book; title, menu: entry in the choice menu (G);
 *   made: line in the logbook; start, queued, finished: notes; tooFew: instead of
 *   finished when it is not enough for what it leads to; material, need, extra,
 *   fuelNote: what it takes.
 * buildings: one: accusative for sentences; built: line in the logbook; finished,
 *   finishedAgain, finishedInland: note for the first, for more, away from the sea.
 * places (and items a recipe only borrows): missing: why it cannot be made here;
 *   need: the same in the building book; wait: what a job in work is waiting for.
 * work: what is said when a recipe has no words of its own.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var languages = InselAdventure.Languages || (InselAdventure.Languages = {});

  languages.de = {
    items: {
      coconut: {
        label: "Kokosnuss", plural: "Kokosnüsse", verb: "sammeln",
        eaten: "Kokosnuss gegessen. Schmeckt nach Urlaub.",
        desc: "Essen gegen Hunger und Durst. Im Schrank einlagerbar."
      },
      apple: {
        label: "Apfel", plural: "Äpfel", verb: "pflücken", eaten: "Apfel gegessen. Knackig und süß!",
        desc: "Vom Apfelbaum. Essen gegen Hunger und etwas Durst — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar."
      },
      berry: {
        label: "Beeren", plural: "Beeren", verb: "pflücken", eaten: "Beeren gegessen. Süß!",
        desc: "Essen gegen Hunger. Im Schrank einlagerbar."
      },
      wood: { label: "Holz", plural: "Holz", verb: "sammeln", desc: "Baumaterial für Werkzeuge und Bauwerke. Im Schrank einlagerbar." },
      stone: { label: "Stein", plural: "Steine", verb: "sammeln", desc: "Baumaterial für Werkzeuge und Bauwerke. Im Schrank einlagerbar." },
      fish: {
        label: "Fisch", plural: "Fische", verb: "fangen", eaten: "Fisch gegessen. Frisch aus dem Meer!", got: "+1 Fisch — frisch gefangen!",
        desc: "Frisch gefangen. Essen gegen Hunger — am besten dort angeln, wo du Fische im Wasser siehst. Am Lagerfeuer kannst du ihn grillen oder in der Pfanne braten. Im Räucherofen wird daraus besonders sättigender geräucherter Fisch. Im Schrank einlagerbar."
      },
      crab: {
        label: "Krebs", plural: "Krebse", verb: "aufnehmen", eaten: "Krebs gegessen. Knackig und gut.",
        desc: "Am Strand oder im Flachwasser gefangen. Essen gegen Hunger — am Lagerfeuer gegrillt oder gebraten macht er satter, im Räucherofen wird daraus besonders sättigender geräucherter Krebs. Im Schrank einlagerbar.",
        got: "+1 Krebs aufgenommen. Vorsicht, die Scheren!"
      },
      starfish: {
        label: "Seestern", plural: "Seesterne", verb: "aufnehmen", got: "+1 Seestern aufgenommen.",
        desc: "Am Strand oder tauchend am Meeresgrund gefunden. Ein hübsches Fundstück — im Schrank einlagerbar."
      },
      shell: {
        label: "Muschel", plural: "Muscheln", verb: "aufnehmen", got: "+1 Muschel aufgenommen.",
        desc: "Kleine Muschel vom Strand oder vom Meeresgrund. Sammelstück — im Schrank einlagerbar."
      },
      porcini: {
        label: "Steinpilz", plural: "Steinpilze", verb: "pflücken",
        eaten: "Steinpilz gegessen. Waldfrisch und gut.",
        desc: "Im dichten Wald gepflückt. Essen gegen Hunger. Im Schrank einlagerbar."
      },
      chanterelle: {
        label: "Pfifferling", plural: "Pfifferlinge", verb: "pflücken",
        eaten: "Pfifferling gegessen. Waldfrisch und gut.",
        desc: "Im dichten Wald gepflückt. Essen gegen Hunger. Im Schrank einlagerbar."
      },
      parasol: {
        label: "Parasol", plural: "Parasole", verb: "pflücken",
        eaten: "Parasol gegessen. Waldfrisch und gut.",
        desc: "Im dichten Wald gepflückt. Essen gegen Hunger. Im Schrank einlagerbar."
      },
      russula: {
        label: "Täubling", plural: "Täublinge", verb: "pflücken",
        eaten: "Täubling gegessen. Waldfrisch und gut.",
        desc: "Im dichten Wald gepflückt. Essen gegen Hunger. Im Schrank einlagerbar."
      },
      flyAgaric: {
        label: "Fliegenpilz", plural: "Fliegenpilze", verb: "pflücken", useText: "Nicht essen — giftig!",
        eaten: "Den Fliegenpilz isst du lieber nicht — er ist giftig!",
        desc: "Giftig! Der Fliegenpilz ist kein Essen — nur ein hübsches, gefährliches Fundstück aus dem dichten Wald. Im Schrank einlagerbar."
      },
      daisy: {
        label: "Gänseblümchen", plural: "Gänseblümchen", verb: "pflücken",
        desc: "Auf der Blumenwiese gepflückt. Ein hübsches Fundstück — im Schrank einlagerbar."
      },
      poppy: {
        label: "Mohnblume", plural: "Mohnblumen", verb: "pflücken",
        desc: "Auf der Blumenwiese gepflückt. Ein hübsches Fundstück — im Schrank einlagerbar."
      },
      cornflower: {
        label: "Kornblume", plural: "Kornblumen", verb: "pflücken",
        desc: "Auf der Blumenwiese gepflückt. Ein hübsches Fundstück — im Schrank einlagerbar."
      },
      buttercup: {
        label: "Hahnenfuß", plural: "Hahnenfuß", verb: "pflücken",
        desc: "Auf der Blumenwiese gepflückt. Ein hübsches Fundstück — im Schrank einlagerbar."
      },
      lavender: {
        label: "Lavendel", plural: "Lavendel", verb: "pflücken",
        desc: "Auf der Blumenwiese gepflückt. Ein hübsches Fundstück — im Schrank einlagerbar."
      },
      clover: {
        label: "Kleeblüte", plural: "Kleeblüten", verb: "pflücken",
        desc: "Auf der Blumenwiese gepflückt. Ein hübsches Fundstück — im Schrank einlagerbar."
      },
      birchBark: {
        label: "Birkenrinde", plural: "Birkenrinde", verb: "schneiden",
        desc: "Von einer lebenden Birke geschnitten. Im Tongefäß über dem Lagerfeuer wird daraus Birkenkleber. Im Schrank einlagerbar."
      },
      clay: {
        label: "Lehm", plural: "Lehm", verb: "ausgraben",
        desc: "Beim Graben gefunden, am häufigsten in feuchter Erde nahe Fluss oder See. Aus 3 Lehm formst du ein Tongefäß, im Schmelzofen brennst du daraus Ziegel. Im Schrank einlagerbar."
      },
      clayPot: {
        label: "Tongefäß", plural: "Tongefäße", verb: "herstellen", need: "Tongefäß nötig (3 Lehm)", wait: "wartet auf das Tongefäß",
        desc: "Arbeitsgefäß aus Lehm zum Birkenkleber-Herstellen am Lagerfeuer — kein Trinkgefäß, es wird dabei nicht verbraucht. Im Schrank einlagerbar.",
        missing: "Für {name} brauchst du ein Tongefäß (3 Lehm, Taste B)."
      },
      birchGlue: {
        label: "Birkenkleber", plural: "Birkenkleber", verb: "herstellen",
        desc: "Werkstoff aus Birkenrinde, im Tongefäß über dem Lagerfeuer ausgeschmolzen — daraus machst du mit Holz Fackeln (Taste B, Versorgung). Im Schrank einlagerbar."
      },
      torch: {
        label: "Fackel", plural: "Fackeln", verb: "herstellen", useText: "Anzünden (T)", makeText: "Herstellen",
        desc: "Aus 1 Birkenkleber und 1 Holz hergestellt (ergibt 2 Stück). Mit T anzünden — jede Fackel brennt fünf Minuten und wird dabei verbraucht. Im Schrank einlagerbar."
      },
      reed: {
        label: "Schilf", plural: "Schilf", verb: "schneiden",
        desc: "Am Ufer von Seen und Flüssen mit dem Messer geschnitten. Baumaterial: Aus 6 Schilf bindest du eine Matte. Im Schrank einlagerbar."
      },
      sleepMat: {
        label: "Matte", plural: "Matten", verb: "einrollen", useText: "Auslegen", makeText: "Herstellen",
        desc: "Eingerollte Schilfmatte. Auslegen, darauf schlafen und wieder mitnehmen. Im Schrank einlagerbar."
      },
      branch: {
        label: "Ast", plural: "Äste", verb: "abschneiden",
        desc: "Ast von einem lebenden Baum (Machete, Taste Q) oder aus hohem Gras. Material für Bogen, Speer, Sichel, Handschaufel, Machete und Pfeile. Im Schrank einlagerbar."
      },
      grassTuft: {
        label: "Grasbüschel", plural: "Grasbüschel", verb: "schneiden",
        desc: "Mit Sichel (9) oder Machete (Q) aus hohem Gras geschnitten. Befiederung für Pfeile und Material für den Bogen. Im Schrank einlagerbar."
      },
      arrow: {
        label: "Pfeil", plural: "Pfeile", verb: "herstellen", makeText: "Pfeile herstellen",
        desc: "Pfeil für den Bogen (Taste 7, E gedrückt halten zum Zielen in Egoperspektive, Loslassen schießt). Herstellen aus 1 Ast, 1 Stein und 1 Grasbüschel ergibt 3 Pfeile. Im Schrank einlagerbar."
      },
      meat: {
        label: "Rohes Fleisch", plural: "Rohes Fleisch", verb: "zerlegen", amount: "rohes Fleisch",
        eaten: "Rohes Fleisch gegessen. Kräftig und gut — gebraten wäre es besser!",
        desc: "Rohes Fleisch von der Jagd mit Bogen oder Speer, mit dem Messer aus der Beute zerlegt. Am Lagerfeuer wird daraus ein Braten, im Räucherofen besonders sättigendes geräuchertes Fleisch. Essen gegen Hunger. Im Schrank einlagerbar."
      },
      coal: {
        label: "Kohle", plural: "Kohle", verb: "abbauen",
        desc: "Seltenes Bonusmaterial aus Felsen und Felswänden. Schwarze Kohle — Brennstoff für Schmelzofen und Schmiede. Im Schrank einlagerbar."
      },
      quartz: {
        label: "Quarzkristall", plural: "Quarzkristalle", verb: "abbauen",
        desc: "Seltenes Bonusmaterial aus Felsen und Felswänden. Ein klarer Quarzkristall. Im Schrank einlagerbar."
      },
      ironOre: {
        label: "Eisenerz", plural: "Eisenerz", verb: "abbauen",
        desc: "Seltenes Bonusmaterial aus Felsen und Felswänden. Rostrotes Eisenerz. Im Schrank einlagerbar."
      },
      copperOre: {
        label: "Kupfererz", plural: "Kupfererz", verb: "abbauen",
        desc: "Seltenes Bonusmaterial aus Felsen und Felswänden. Kupfererz mit grünen Adern. Im Schrank einlagerbar."
      },
      sulfur: {
        label: "Schwefel", plural: "Schwefel", verb: "abbauen",
        desc: "Seltenes Bonusmaterial aus Felsen und Felswänden. Gelber Schwefel, riecht nach faulen Eiern. Im Schrank einlagerbar."
      },
      goldNugget: {
        label: "Goldklumpen", plural: "Goldklumpen", verb: "abbauen",
        desc: "Sehr seltenes Bonusmaterial aus Felsen und Felswänden. Ein echter Goldklumpen! Im Schrank einlagerbar."
      },
      brick: {
        label: "Ziegel", plural: "Ziegel", verb: "brennen", makeText: "Ziegel brennen",
        desc: "Im Schmelzofen aus Lehm gebrannt (2 Lehm + 1 Holz, Holzkohle oder Kohle = 2 Ziegel, mit Holzkohle 3). Baustoff für Fundamente und Wände aus Stein (Taste B, Bauen). Im Schrank einlagerbar."
      },
      charcoal: {
        label: "Holzkohle", plural: "Holzkohle", verb: "köhlern", makeText: "Holzkohle machen",
        desc: "In der Köhlerei aus Holz verkohlt (3 Holz = 2 Holzkohle). Heißer Brennstoff: im Schmelzofen gibt er einen Ziegel mehr, in der Schmiede schmilzt er Erz. Im Schrank einlagerbar."
      },
      ironBar: {
        label: "Eisenbarren", plural: "Eisenbarren", verb: "schmelzen", makeText: "Zur Schmiede",
        desc: "In der Schmiede aus 2 Eisenerz geschmolzen. Mit einem Kupferbarren schmiedest du daraus 4 Metallteile. Im Schrank einlagerbar."
      },
      copperBar: {
        label: "Kupferbarren", plural: "Kupferbarren", verb: "schmelzen", makeText: "Zur Schmiede",
        desc: "In der Schmiede aus 2 Kupfererz geschmolzen. Mit einem Eisenbarren schmiedest du daraus 4 Metallteile. Im Schrank einlagerbar."
      },
      metalParts: {
        label: "Metallteile", plural: "Metallteile", verb: "schmieden", makeText: "Zur Schmiede",
        desc: "Am Amboss der Schmiede aus Eisen- und Kupferbarren geschmiedet (ergibt 4). Beschläge für Türen, Böden und Treppen aus Stein (Taste B, Bauen). Im Schrank einlagerbar."
      },
      grain: {
        label: "Körner", plural: "Körner", verb: "ernten",
        desc: "Aus wildem Getreide auf der Wiese, von deinem Feld oder aus alten Tonkrügen. Mit der Hacke ein Feld umackern, dann säen: Aus 1 Korn werden {yield}. 3 Körner ergeben 1 Mehl für Brot. Im Schrank einlagerbar."
      },
      smokedFish: {
        label: "Geräucherter Fisch", plural: "Geräucherte Fische", verb: "räuchern",
        eaten: "Geräucherter Fisch gegessen. Deutlich sättigender als roh!",
        desc: "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als roher Fisch und hält als Vorrat im Schrank. Essen gegen Hunger."
      },
      smokedMeat: {
        label: "Geräuchertes Fleisch", plural: "Geräuchertes Fleisch", verb: "räuchern",
        eaten: "Geräuchertes Fleisch gegessen. Deutlich sättigender als roh!",
        desc: "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als rohes Fleisch und hält als Vorrat im Schrank. Essen gegen Hunger."
      },
      smokedCrab: {
        label: "Geräucherter Krebs", plural: "Geräucherte Krebse", verb: "räuchern",
        eaten: "Geräucherter Krebs gegessen. Deutlich sättigender als roh!",
        desc: "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als roher Krebs und hält als Vorrat im Schrank. Essen gegen Hunger."
      },
      flour: {
        label: "Mehl", plural: "Mehl", verb: "mahlen",
        desc: "Aus 3 Körnern gemahlen (Taste B, Versorgung). Am Lagerfeuer backst du aus 2 Mehl ein Brot. Im Schrank einlagerbar."
      },
      bread: {
        label: "Brot", plural: "Brote", verb: "backen",
        eaten: "Brot gegessen. Frisch gebacken und richtig sättigend!",
        desc: "Am Lagerfeuer gebacken. Macht richtig satt. Im Schrank einlagerbar."
      },
      roast: {
        label: "Braten", plural: "Braten", verb: "braten", eaten: "Braten gegessen. Das gibt Kraft!",
        desc: "Am Stock über dem Lagerfeuer gegrillt. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      pear: {
        label: "Birne", plural: "Birnen", verb: "pflücken", eaten: "Birne gegessen. Weich und saftig!",
        desc: "Vom Birnbaum. Essen gegen Hunger und etwas Durst — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar."
      },
      plum: {
        label: "Pflaume", plural: "Pflaumen", verb: "pflücken", eaten: "Pflaume gegessen. Süß und saftig!",
        desc: "Vom Pflaumenbaum. Essen gegen Hunger und etwas Durst — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar."
      },
      cherry: {
        label: "Kirsche", plural: "Kirschen", verb: "pflücken",
        eaten: "Kirschen gegessen. Kerne ausgespuckt!",
        desc: "Vom Kirschbaum. Essen gegen Hunger und etwas Durst — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar."
      },
      orange: {
        label: "Orange", plural: "Orangen", verb: "pflücken",
        eaten: "Orange gegessen. Saftig, das löscht auch den Durst!",
        desc: "Vom Orangenbaum. Essen gegen Hunger und etwas Durst — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar."
      },
      walnut: {
        label: "Walnuss", plural: "Walnüsse", verb: "pflücken",
        eaten: "Walnuss geknackt und gegessen. Die gibt Kraft!",
        desc: "Vom Walnussbaum. Essen gegen Hunger — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar."
      },
      chestnut: {
        label: "Kastanie", plural: "Kastanien", verb: "pflücken",
        eaten: "Kastanie gegessen. Mehlig und sättigend!",
        desc: "Vom Kastanienbaum. Essen gegen Hunger — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar."
      },
      hazelnut: {
        label: "Haselnuss", plural: "Haselnüsse", verb: "pflücken",
        eaten: "Haselnuss geknackt und gegessen. Knusprig!",
        desc: "Vom Haselstrauch. Essen gegen Hunger — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar."
      },
      fishTrap: {
        label: "Fischreuse", plural: "Fischreusen", verb: "auslegen", useText: "Im Flachwasser auslegen", makeText: "Herstellen",
        desc: "Geflochtene Reuse aus Ästen und Schilf. Im Flachwasser von Meer, Fluss oder See auslegen — sie fängt von selbst Fische (im Meer auch Krebse), Schwimmer und Stange markieren die Stelle. Mit E leeren, mit G reparieren oder wieder einpacken. Im Schrank einlagerbar."
      },
      salt: {
        label: "Salz", plural: "Salz", verb: "sieden", makeText: "Fisch / Fleisch salzen",
        desc: "Aus Meerwasser in der Salzsiedepfanne eingekocht. Mit 1 Salz salzt du 2 Fische oder 2-mal Fleisch — gesalzen macht es deutlich satter als roh und hält als Vorrat im Schrank. Im Schrank einlagerbar."
      },
      saltedFish: {
        label: "Gesalzener Fisch", plural: "Gesalzene Fische", verb: "salzen",
        eaten: "Gesalzener Fisch gegessen. Sättigend und haltbar — das macht durstig!",
        desc: "Mit Salz haltbar gemacht. Macht deutlich satter als roher Fisch und hält als Vorrat im Schrank — macht aber durstig. Essen gegen Hunger."
      },
      saltedMeat: {
        label: "Gesalzenes Fleisch", plural: "Gesalzenes Fleisch", verb: "salzen",
        eaten: "Gesalzenes Fleisch gegessen. Kräftig und sättigend — das macht durstig!",
        desc: "Mit Salz haltbar gemacht. Macht deutlich satter als rohes Fleisch und hält als Vorrat im Schrank — macht aber durstig. Essen gegen Hunger."
      },
      frog: {
        label: "Frosch", plural: "Frösche", verb: "fangen",
        eaten: "Froschschenkel gegessen. Zart, aber nicht viel dran.",
        desc: "Mit dem Kescher am ruhigen Ufer gefangen, wo Seerosen wachsen. Froschschenkel stillen etwas Hunger, am Lagerfeuer gegrillt oder gebraten mehr. Im Schrank einlagerbar."
      },
      worm: {
        label: "Regenwurm", plural: "Regenwürmer", verb: "ausgraben",
        desc: "Auf einer Wiese mit der Schaufel (oder der Handschaufel) ausgegraben. Angelköder: Beim Auswerfen hängt er automatisch am Haken, und der Fisch, der beißt, frisst ihn. Ohne Regenwurm beißt kein Fisch — grabe also erst auf der Wiese, dann angle am Ufer und hole beim Biss mit E ein. Im Schrank einlagerbar."
      },
      butterfly: {
        label: "Schmetterling", plural: "Schmetterlinge", verb: "fangen", useText: "Freilassen",
        desc: "Auf einer Blumenwiese mit dem Kescher gefangen — am leichtesten, wenn er auf einer Blüte sitzt. Ein Sammelstück, kein Essen: Im Inventar kannst du ihn wieder freilassen, dann flattert er davon. Im Schrank einlagerbar."
      },
      pan: {
        label: "Pfanne", plural: "Pfannen", verb: "schmieden", makeText: "Zur Schmiede", need: "Pfanne nötig (Schmiede)", wait: "wartet auf die Pfanne",
        desc: "Eiserne Bratpfanne. Am Lagerfeuer (E) brätst du darin Fisch, Fleisch, Krebse und Froschschenkel, immer zwei auf einmal, oder kochst eine Inselpfanne aus Fisch, Fleisch und Steinpilz. Macht satter als am Stock gegrillt. Die Pfanne wird nicht verbraucht; eine neue machst du in der Schmiede aus 1 Eisenbarren und 1 Ast.",
        missing: "Dafür brauchst du eine Pfanne (1 Eisenbarren und 1 Ast, in der Schmiede)."
      },
      grilledFish: {
        label: "Grillfisch", plural: "Grillfische", verb: "grillen", eaten: "Grillfisch gegessen. Schön rauchig!",
        desc: "Am Stock über dem Lagerfeuer gegrillt. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      grilledCrab: {
        label: "Gegrillter Krebs", plural: "Gegrillte Krebse", verb: "grillen",
        eaten: "Gegrillten Krebs gegessen. Ein Leckerbissen!",
        desc: "Am Stock über dem Lagerfeuer gegrillt. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      grilledFrog: {
        label: "Gegrillte Froschschenkel", plural: "Gegrillte Froschschenkel", verb: "grillen",
        eaten: "Gegrillte Froschschenkel gegessen. Schmeckt fast wie Huhn!",
        desc: "Am Stock über dem Lagerfeuer gegrillt. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      panFish: {
        label: "Bratfisch", plural: "Bratfische", verb: "braten",
        eaten: "Bratfisch gegessen. Außen knusprig, innen zart!",
        desc: "In der Pfanne am Lagerfeuer gemacht. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      panMeat: {
        label: "Steak", plural: "Steaks", verb: "braten",
        eaten: "Steak gegessen. Das gibt richtig Kraft!",
        desc: "In der Pfanne am Lagerfeuer gemacht. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      panCrab: {
        label: "Gebratener Krebs", plural: "Gebratene Krebse", verb: "braten", eaten: "Gebratenen Krebs gegessen. Fein!",
        desc: "In der Pfanne am Lagerfeuer gemacht. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      panFrog: {
        label: "Gebratene Froschschenkel", plural: "Gebratene Froschschenkel", verb: "braten",
        eaten: "Gebratene Froschschenkel gegessen. Zart und knusprig!",
        desc: "In der Pfanne am Lagerfeuer gemacht. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      islandPan: {
        label: "Inselpfanne", plural: "Inselpfannen", verb: "kochen",
        eaten: "Inselpfanne gegessen. Das beste Essen der Insel!",
        desc: "In der Pfanne am Lagerfeuer gemacht. Macht deutlich satter als roh und gibt Kraft (Hunger +{hunger}). Im Schrank einlagerbar."
      },
      rope: {
        label: "Seil", plural: "Seile", verb: "drehen", makeText: "Herstellen",
        desc: "Aus 4 Grasbüscheln oder 3 Schilf gedreht. Klettere in eine Baumkrone und binde es dort mit G fest: Am Seil geht es schnell hinauf und noch schneller hinunter. Auch für Leiter und Brunnen. Im Schrank einlagerbar."
      },
      ladder: {
        label: "Leiter", plural: "Leitern", verb: "bauen", useText: "Anlehnen", makeText: "Herstellen",
        desc: "Gut fünf Meter lang. An einen Baum oder eine Felswand anlehnen, dann steigst du doppelt so schnell hinauf, sicher und fast ohne Anstrengung. Ist der Fels höher, setzt du oben mit G die nächste Leiter an. Mit G am Fuß nimmst du sie wieder mit. Im Schrank einlagerbar."
      }
    },
    tools: {
      axe: { label: "Axt", desc: "Bäume fällen und Holz gewinnen" },
      shovel: { label: "Schaufel", desc: "Löcher graben, Äpfel pflanzen und auf Wiesen Regenwürmer als Angelköder ausgraben" },
      hammer: { label: "Hammer", desc: "Nötig für Bett, Schrank, Brunnen und dein eigenes Haus; zertrümmert große Felsen" },
      rod: {
        label: "Angel", made: "Angel hergestellt",
        desc: "Am Ufer auswerfen (Taste E), warten und beim Biss mit E einholen — ein Regenwurm hängt automatisch als Köder am Haken, ohne Köder beißt kein Fisch. Regenwürmer gräbst du mit der Schaufel auf Wiesen aus; wo Fische sichtbar sind, beißt es viel öfter"
      },
      knife: { label: "Messer", made: "Messer hergestellt", desc: "Schilf am Ufer und Birkenrinde von lebenden Birken schneiden (Taste 5, dann E)" },
      saw: { label: "Säge", desc: "Liegende Stämme in Stücke sägen (Taste 6, dann E): mehr Holz je Stück und weniger anstrengend als die Axt" },
      bow: { label: "Bogen", desc: "Mit Pfeilen schießen (Taste 7, dann E): ziele mit der Blickrichtung, der Pfeil fliegt im Bogen" },
      spear: {
        label: "Speer",
        desc: "Zum Jagen stoßen oder werfen (Taste 8, dann E): Hirsche, Wildschweine und Leguane. Schleich dich geduckt an (C) — bei ahnungslosen Tieren wirkt ein Treffer stärker. Den Speer wieder aufheben, die Beute mit dem Messer zerlegen"
      },
      sickle: { label: "Sichel", desc: "Schilf und hohes Gras schnell schneiden (Taste 9, dann E): mehr Ertrag, weniger Ausdauer" },
      trowel: {
        label: "Handschaufel",
        desc: "Klein graben, Lehm suchen und sammeln (Taste Q oder Inventar): wenig Ausdauer, ersetzt aber kein großes Loch und keinen Brunnen"
      },
      machete: {
        label: "Machete",
        desc: "Hohes Gras freischneiden und Äste von lebenden Bäumen abschneiden (Taste Q oder Inventar), ohne den Baum zu fällen"
      },
      bandsaw: {
        label: "Bandsäge",
        desc: "Nur damit lassen sich die ganz großen, uralten Riesenbäume fällen — Axt und normale Säge kommen durch den dicken Stamm nicht durch. Am liegenden Stamm gibt sie am meisten Holz (Taste Q oder Inventar)"
      },
      hoe: { label: "Hacke", desc: "Wiese zu einem Feld umackern und Körner säen (Taste Q oder Inventar, dann E)" },
      scythe: { label: "Sense", desc: "Reifes Getreide ernten und hohes Gras mähen (Taste Q oder Inventar, dann E)" },
      net: {
        label: "Kescher",
        desc: "Frösche an ruhigen Fluss- und Seeufern und Schmetterlinge auf Blumenwiesen fangen (Taste Q oder Inventar, dann E). Schleich dich geduckt an (C), sonst springen die Frösche ins Wasser"
      },
      pickaxe: {
        label: "Spitzhacke",
        desc: "Schlägt Erz aus Adern, räumt Geröll weg und bricht Felsen doppelt so schnell wie der Hammer (Taste Q oder Inventar, dann E)"
      }
    },
    recipes: {
      rope: {
        label: "Seil", made: "Seil gedreht",
        desc: "Aus 4 Grasbüscheln oder 3 Schilf gedreht. Oben in einer Baumkrone festgebunden kommst du daran schnell wieder hinauf; auch für Leiter und Brunnen",
        finished: "Seil fertig! Binde es oben in einer Baumkrone fest (dort G) oder baue damit."
      },
      ladder: {
        label: "Leiter", made: "Leiter gebaut",
        desc: "Gut fünf Meter lang. An einen Baum oder eine Felswand anlehnen (dort G): So steigst du doppelt so schnell, sicher und fast ohne Anstrengung hinauf. An hohem Fels setzt du mehrere aufeinander. Du kannst sie wieder abnehmen und mitnehmen",
        finished: "Leiter fertig! Geh zu einem Baum oder einer Felswand und lehne sie mit G an."
      },
      clayPot: {
        label: "Tongefäß", made: "Tongefäß geformt",
        desc: "Arbeitsgefäß aus Lehm — zum Birkenkleber-Herstellen am Lagerfeuer, nicht zum Trinken",
        finished: "Tongefäß fertig! Damit kannst du am Lagerfeuer Birkenkleber herstellen."
      },
      birchGlue: {
        label: "Birkenkleber", made: "Birkenkleber ausgeschmolzen", title: "Birkenkleber herstellen",
        desc: "Werkstoff aus Birkenrinde, im Tongefäß über dem Lagerfeuer ausgeschmolzen",
        missing: "Birkenkleber stellst du am Lagerfeuer her — geh zu einem Feuer.",
        menu: "2 Birkenrinde im Tongefäß über dem Feuer ausschmelzen.",
        material: "Dafür brauchst du 2 Birkenrinde von einer Birke (Messer, Taste 5).",
        start: "Birkenkleber wird im Tongefäß über dem Feuer ausgeschmolzen … Bleib in der Nähe des Feuers.",
        finished: "Birkenkleber fertig! Das Tongefäß bleibt dir erhalten."
      },
      torch: {
        label: "Fackel", made: "Fackeln hergestellt",
        desc: "Ergibt 2 Fackeln: Holzstab mit Birkenkleber-Kopf. Mit T anzünden, jede brennt fünf Minuten",
        need: "Dafür brauchst du 1 Birkenkleber und 1 Holz",
        start: "Fackeln werden hergestellt — 2 Stück aus 1 Birkenkleber und 1 Holz …",
        queued: "Fackeln eingereiht — 2 Stück aus 1 Birkenkleber und 1 Holz.",
        finished: "{count} Fackeln fertig! Mit T zündest du eine an — jede brennt fünf Minuten."
      },
      arrow: {
        label: "Pfeile", made: "Pfeile hergestellt",
        desc: "Ergibt 3 Pfeile: Ast mit Steinspitze und Grasbüschel als Befiederung. Für den Bogen (Taste 7)",
        start: "Pfeile werden hergestellt … Fortschritt links über dem Werkzeuggürtel.", queued: "Pfeile eingereiht — werden nach dem aktuellen Stück hergestellt.",
        finished: "{count} Pfeile fertig! Mit dem Bogen (Taste 7) hältst du E gedrückt: Die Kamera rückt zur Seite, weiße Punkte zeigen, wo der Pfeil einschlägt, Loslassen schießt."
      },
      brick: {
        label: "Ziegel", made: "Ziegel gebrannt", title: "Ziegel brennen",
        desc: "Ergibt 2 Ziegel: 2 Lehm mit 1 Holz, 1 Holzkohle oder 1 Kohle im Schmelzofen brennen — dafür musst du am Ofen stehen. Mit Holzkohle wird es heißer und ergibt 3 Ziegel. Baustoff für Fundamente und Wände aus Stein (Bauteile, Taste B)",
        menu: "2 Lehm mit {fuel} im Schmelzofen zu {count} Ziegeln brennen.",
        material: "Dafür brauchst du 2 Lehm (beim Graben nahe Fluss oder See).",
        start: "Ziegel werden im Schmelzofen gebrannt — 2 Lehm und {fuel} ergeben {count}. Bleib in der Nähe des Ofens.",
        queued: "Ziegel eingereiht — 2 Lehm und {fuel} ergeben {count}.",
        finished: "{count} Ziegel fertig! Baustoff für Fundamente und Wände aus Stein (Taste B, Bauen)."
      },
      charcoal: {
        label: "Holzkohle", made: "Holzkohle geköhlert", title: "Holzkohle köhlern", material: "Dafür brauchst du 3 Holz.",
        desc: "Ergibt 2 Holzkohle: 3 Holz im Kohlenmeiler der Köhlerei langsam verkohlen lassen — dafür musst du in der Nähe bleiben. Heißer Brennstoff für Schmelzofen und Schmiede",
        menu: "3 Holz im Meiler zu {count} Holzkohle verkohlen lassen.",
        start: "Holzkohle wird im Meiler verkohlt — 3 Holz ergeben {count} Holzkohle. Bleib in der Nähe der Köhlerei, es dauert.",
        finished: "{count} Holzkohle fertig! Heißer Brennstoff für Schmelzofen und Schmiede."
      },
      ironBar: {
        label: "Eisenbarren", made: "Eisenbarren geschmolzen", title: "Eisenbarren schmelzen", fuelNote: " — Holz wird nicht heiß genug",
        desc: "2 Eisenerz mit 1 Holzkohle oder 1 Kohle in der Schmiede schmelzen — dafür musst du an der Schmiede stehen. Holz allein wird dafür nicht heiß genug",
        start: "Eisenbarren wird in der Schmiede geschmolzen … Bleib in der Nähe der Schmiede.",
        finished: "Eisenbarren fertig! Mit einem Kupferbarren schmiedest du daraus Metallteile."
      },
      copperBar: {
        label: "Kupferbarren", made: "Kupferbarren geschmolzen", title: "Kupferbarren schmelzen", fuelNote: " — Holz wird nicht heiß genug",
        desc: "2 Kupfererz mit 1 Holzkohle oder 1 Kohle in der Schmiede schmelzen — dafür musst du an der Schmiede stehen",
        start: "Kupferbarren wird in der Schmiede geschmolzen … Bleib in der Nähe der Schmiede.",
        finished: "Kupferbarren fertig! Mit einem Eisenbarren schmiedest du daraus Metallteile."
      },
      metalParts: {
        label: "Metallteile", made: "Metallteile geschmiedet", title: "Metallteile schmieden",
        desc: "Ergibt 4 Metallteile: 1 Eisenbarren und 1 Kupferbarren am Amboss der Schmiede zu Beschlägen schmieden. Für Türen, Böden und Treppen aus Stein (Bauteile, Taste B)",
        start: "Metallteile werden am Amboss geschmiedet — 1 Eisen- und 1 Kupferbarren ergeben {count} Stück.",
        finished: "{count} Metallteile fertig! Für Türen, Böden und Treppen aus Stein (Taste B, Bauen)."
      },
      smokedFish: {
        label: "Geräucherter Fisch", made: "Fisch geräuchert", title: "Geräucherter Fisch räuchern", fuelNote: " für den Rauch",
        desc: "Ergibt 2 geräucherte Fische: 2 rohe Fische mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräucherter Fisch macht deutlich satter als roher und lässt sich im Schrank als Vorrat einlagern",
        start: "{name} hängt im Rauch — 2 rohe Stück mit {fuel} ergeben {count} geräucherte. Bleib in der Nähe des Räucherofens, es dauert.",
        finished: "{count}× {name} fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
      },
      smokedMeat: {
        label: "Geräuchertes Fleisch", made: "Fleisch geräuchert", title: "Geräuchertes Fleisch räuchern", fuelNote: " für den Rauch",
        desc: "Ergibt 2-mal geräuchertes Fleisch: 2-mal rohes Fleisch mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräuchertes Fleisch macht deutlich satter als rohes und lässt sich im Schrank als Vorrat einlagern",
        start: "{name} hängt im Rauch — 2 rohe Stück mit {fuel} ergeben {count} geräucherte. Bleib in der Nähe des Räucherofens, es dauert.",
        finished: "{count}× {name} fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
      },
      smokedCrab: {
        label: "Geräucherter Krebs", made: "Krebs geräuchert", title: "Geräucherter Krebs räuchern", fuelNote: " für den Rauch",
        desc: "Ergibt 2 geräucherte Krebse: 2 rohe Krebse mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräucherter Krebs macht deutlich satter als roher und lässt sich im Schrank als Vorrat einlagern",
        start: "{name} hängt im Rauch — 2 rohe Stück mit {fuel} ergeben {count} geräucherte. Bleib in der Nähe des Räucherofens, es dauert.",
        finished: "{count}× {name} fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
      },
      fishTrap: {
        label: "Fischreuse", made: "Fischreuse geflochten",
        desc: "Aus Ästen und Schilf geflochtene Reuse mit Schwimmer und Stange. Im Flachwasser von Meer, Fluss oder See auslegen (im Inventar oder mit leerer Hand und E) — sie fängt von selbst Fische und im Meer auch Krebse, bis du sie mit E leerst. Nach einigen Leerungen ist sie abgenutzt und lässt sich mit 2 Schilf und 1 Ast reparieren (Taste G an der Reuse)",
        start: "Die Fischreuse wird aus Ästen und Schilf geflochten … Danach im Flachwasser auslegen.",
        finished: "Fischreuse fertig! Lege sie im Flachwasser von Meer, Fluss oder See aus (Inventar oder leere Hand und E) — sie fängt dann von selbst."
      },
      salt: {
        label: "Salz", made: "Salz gesiedet", title: "Salz sieden", fuelNote: " zum Einkochen", extra: "dazu Meerwasser",
        desc: "Ergibt 2 Salz: Meerwasser in der Salzsiedepfanne mit 1 Holz oder 1 Holzkohle einkochen — die Pfanne muss dafür nahe am Meer stehen, und du bleibst in der Nähe. Mit Salz machst du Fisch und Fleisch haltbar und sättigender",
        menu: "Meerwasser mit {fuel} in der Pfanne zu {count} Salz einkochen.",
        start: "Meerwasser kocht in der Pfanne ein — bleib in der Nähe, daraus wird Salz (ergibt {count}).",
        finished: "{count} Salz fertig! Damit salzt du Fisch und Fleisch (Taste B, Versorgung) — haltbar und sättigend."
      },
      saltedFish: {
        label: "Gesalzener Fisch", made: "Fisch gesalzen", title: "Gesalzener Fisch herstellen",
        desc: "Ergibt 2 gesalzene Fische: 2 rohe Fische mit 1 Salz einreiben. Macht deutlich satter als roher Fisch, hält als Vorrat im Schrank — macht aber durstig",
        start: "{name} wird mit Salz eingerieben — ergibt {count} haltbare Stück für den Vorrat.",
        finished: "{count}× {name} fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
      },
      saltedMeat: {
        label: "Gesalzenes Fleisch", made: "Fleisch gesalzen", title: "Gesalzenes Fleisch herstellen",
        desc: "Ergibt 2-mal gesalzenes Fleisch: 2-mal rohes Fleisch mit 1 Salz einreiben. Macht deutlich satter als rohes Fleisch, hält als Vorrat im Schrank — macht aber durstig",
        start: "{name} wird mit Salz eingerieben — ergibt {count} haltbare Stück für den Vorrat.",
        finished: "{count}× {name} fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
      },
      flour: {
        label: "Mehl", made: "Mehl gemahlen",
        desc: "Körner zwischen zwei Steinen gemahlen — zum Brotbacken (Taste B, Versorgung)",
        start: "Körner werden zwischen zwei Steinen zu Mehl gemahlen …",
        finished: "Mehl fertig! Am Lagerfeuer kannst du jetzt Brot backen.",
        tooFew: "Mehl fertig. Für ein Brot brauchst du 2."
      },
      roast: {
        label: "Braten", title: "Fleisch am Stock braten", made: "Fleisch gebraten",
        desc: "Rohes Fleisch vom Jagen, am Lagerfeuer gebraten. Macht richtig satt und gibt Kraft; im Schrank einlagerbar",
        start: "{name} grillt über dem Feuer … Bleib in der Nähe.",
        finished: "{name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      grilledFish: {
        label: "Grillfisch", title: "Fisch am Stock grillen", made: "Fisch gegrillt",
        desc: "1 Fisch, am Stock über dem Lagerfeuer gegrillt. Macht satter als roh",
        start: "{name} grillt über dem Feuer … Bleib in der Nähe.",
        finished: "{name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      grilledCrab: {
        label: "Gegrillter Krebs", title: "Krebs am Stock grillen", made: "Krebs gegrillt",
        desc: "1 Krebs, am Stock über dem Lagerfeuer gegrillt. Macht satter als roh",
        start: "{name} grillt über dem Feuer … Bleib in der Nähe.",
        finished: "{name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      grilledFrog: {
        label: "Gegrillte Froschschenkel", title: "Froschschenkel am Stock grillen", made: "Froschschenkel gegrillt",
        desc: "1 Frosch, am Stock über dem Lagerfeuer gegrillt. Macht satter als roh",
        start: "{name} grillen über dem Feuer … Bleib in der Nähe.",
        finished: "{name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      pan: {
        label: "Pfanne", made: "Pfanne geschmiedet", title: "Pfanne schmieden",
        desc: "Eiserne Bratpfanne mit Holzgriff, in der Schmiede gemacht. Damit brätst und kochst du am Lagerfeuer; sie wird nie verbraucht",
        finished: "Pfanne fertig! Am Lagerfeuer brätst du damit Fisch, Fleisch, Krebse und Froschschenkel."
      },
      panFish: {
        label: "Bratfisch", title: "Fisch in der Pfanne braten", made: "Fisch in der Pfanne gebraten",
        desc: "Ergibt 2 Bratfische: 2 Fische, in der Pfanne am Lagerfeuer knusprig gebraten. Macht satter als gegrillt",
        start: "{name} brutzelt in der Pfanne … Bleib in der Nähe.",
        finished: "{count}× {name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      panMeat: {
        label: "Steak", title: "Steak in der Pfanne braten", made: "Steak gebraten",
        desc: "Ergibt 2 Steaks: 2-mal rohes Fleisch, in der Pfanne am Lagerfeuer gebraten. Macht satter als der Braten am Stock",
        start: "{name} brutzelt in der Pfanne … Bleib in der Nähe.",
        finished: "{count}× {name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      panCrab: {
        label: "Gebratener Krebs", title: "Krebs in der Pfanne braten", made: "Krebs in der Pfanne gebraten",
        desc: "Ergibt 2 gebratene Krebse aus der Pfanne am Lagerfeuer. Macht satter als gegrillt",
        start: "{name} brutzelt in der Pfanne … Bleib in der Nähe.",
        finished: "{count}× {name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      panFrog: {
        label: "Gebratene Froschschenkel", title: "Froschschenkel in der Pfanne braten", made: "Froschschenkel in der Pfanne gebraten",
        desc: "Ergibt 2 Portionen: Schenkel von 2 Fröschen, in der Pfanne am Lagerfeuer gebraten. Macht satter als gegrillt",
        start: "{name} brutzeln in der Pfanne … Bleib in der Nähe.",
        finished: "{count}× {name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      islandPan: {
        label: "Inselpfanne", title: "Inselpfanne kochen", made: "Inselpfanne gekocht",
        desc: "Ergibt 2 Portionen: Fisch, Fleisch und Steinpilz zusammen in der Pfanne am Lagerfeuer gekocht. Das beste Essen der Insel",
        start: "{name} brutzelt in der Pfanne … Bleib in der Nähe.",
        finished: "{count}× {name} fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
      },
      bread: {
        label: "Brot", made: "Brot gebacken", title: "Brot backen", menu: "Aus 2 Mehl über dem Feuer.",
        desc: "Am Lagerfeuer gebacken. Macht richtig satt und lässt sich im Schrank als Vorrat einlagern",
        missing: "Brot bäckst du am Lagerfeuer — geh zu einem Feuer.",
        material: "Dafür brauchst du 2 Mehl (je 3 Körner — Taste B, Versorgung).",
        start: "Brot bäckt über dem Feuer … Bleib in der Nähe.",
        finished: "Brot fertig! Es macht richtig satt."
      }
    },
    buildings: {
      fire: {
        label: "Lagerfeuer", one: "ein Lagerfeuer", built: "Erstes Lagerfeuer gebaut",
        desc: "Wärmt dich in der Nacht — geht überall auf der Insel",
        finished: "Lagerfeuer brennt! Bleibe in der Nacht in der Nähe.",
        finishedAgain: "Noch ein Lagerfeuer! So kommst du auch weit weg vom Strand durch die Nacht."
      },
      mat: {
        label: "Schilfmatte", one: "eine Schilfmatte", built: "Schilfmatte gebunden",
        desc: "Aus Schilf gebundene Schlafmatte. Lässt sich einrollen und mitnehmen — Schilf schneidest du mit dem Messer an Seen und Flüssen",
        finished: "Matte liegt bereit. Schlafen mit E, einrollen und mitnehmen mit G."
      },
      bed: {
        label: "Bett", one: "ein Bett", built: "Bett gebaut", desc: "Bequem schlafen und gut erholen",
        finished: "Bett steht! Hier schläfst du besonders gut."
      },
      chest: {
        label: "Kiste", one: "eine Kiste", built: "Kiste gebaut",
        desc: "Einfache Holzkiste mit Deckel — Vorräte einlagern (12 Fächer), ganz ohne Hammer",
        finished: "Deine Kiste steht! Öffne sie mit Taste E, um Vorräte einzulagern."
      },
      cabinet: {
        label: "Schrank", one: "einen Schrank", built: "Schrank gebaut",
        desc: "Holzschrank mit Türen und Regalen — Vorräte einlagern (24 Fächer)",
        finished: "Dein Schrank steht! Gehe hin und öffne ihn mit Taste E, um Vorräte einzulagern."
      },
      hut: {
        label: "Hütte", one: "eine Hütte", built: "Hütte gebaut",
        desc: "Groß genug zum Hineingehen und Schlafen",
        finished: "Deine Hütte steht! Gehe hinein und schlafe dich aus.",
        finishedAgain: "Noch eine Hütte! Dein Stützpunkt-Netz wächst."
      },
      house: {
        label: "Haus", one: "ein Haus", built: "Haus gebaut",
        desc: "Richtiges Haus mit Fenstern, Schornstein und Veranda",
        finished: "Dein Haus steht! Gehe durch die Tür hinein — drinnen ist es warm und sicher.",
        finishedAgain: "Noch ein Haus! Die Insel wird zur Heimat."
      },
      well: {
        label: "Brunnen", one: "einen Brunnen", built: "Brunnen gebaut",
        desc: "Steinbrunnen mit Eimer am Seil und frischem Wasser — trinken und Trinkgefäß füllen",
        finished: "Dein Brunnen steht! Hier kannst du jederzeit trinken und dein Trinkgefäß füllen."
      },
      furnace: {
        label: "Schmelzofen", one: "einen Schmelzofen", built: "Schmelzofen gebaut",
        desc: "Ofen aus Stein und Lehm: Darin brennst du Ziegel aus Lehm mit Holz, Holzkohle oder Kohle (am Ofen E drücken). Ziegel sind Baustoff für Fundamente und Wände aus Stein",
        finished: "Dein Schmelzofen steht! Mit E brennst du hier Ziegel aus 2 Lehm und 1 Holz, 1 Holzkohle oder 1 Kohle."
      },
      kiln: {
        label: "Köhlerei", one: "eine Köhlerei", built: "Köhlerei gebaut",
        desc: "Kohlenmeiler aus Holz, Erde und Stein: Darin verkohlt Holz langsam zu Holzkohle (an der Köhlerei E drücken) — heißer Brennstoff für Schmelzofen und Schmiede",
        finished: "Deine Köhlerei steht! Mit E verkohlst du hier 3 Holz zu 2 Holzkohle."
      },
      forge: {
        label: "Schmiede", one: "eine Schmiede", built: "Schmiede gebaut",
        desc: "Schmiede aus Stein, Holz und Lehm mit Esse, Blasebalg und Amboss: Eisenerz und Kupfererz mit Holzkohle oder Kohle zu Barren schmelzen und Metallteile schmieden (an der Schmiede E drücken)",
        finished: "Deine Schmiede steht! Mit E schmilzt du hier Erz zu Barren und schmiedest Metallteile."
      },
      smokehouse: {
        label: "Räucherofen", one: "einen Räucherofen", built: "Räucherofen gebaut",
        desc: "Räucherkammer aus Stein, Holz und Lehm mit Feuerstelle unten und Stangen zum Aufhängen oben: Roher Fisch, rohes Fleisch und rohe Krebse werden hier über Holz- oder Holzkohlerauch zu haltbarem, besonders sättigendem Vorrat (am Räucherofen E drücken)",
        finished: "Dein Räucherofen steht! Mit E hängst du hier Fisch, Fleisch und Krebse in den Rauch — geräuchert macht es deutlich satter und hält als Vorrat im Schrank."
      },
      saltPan: {
        label: "Salzsiedepfanne", one: "eine Salzsiedepfanne", built: "Salzsiedepfanne gebaut",
        desc: "Flache Pfanne aus Stein und Lehm über einer eigenen Feuerstelle: Baue sie nahe am Meer und koche darin Meerwasser mit Holz oder Holzkohle zu Salz ein (an der Pfanne E drücken). Mit Salz machst du Fisch und Fleisch haltbar",
        finished: "Deine Salzsiedepfanne steht! Mit E kochst du hier Meerwasser mit Holz oder Holzkohle zu Salz ein.",
        finishedInland: "Deine Salzsiedepfanne steht — aber hier gibt es kein Meerwasser. Salz sieden geht nur nahe am Meer; baue dort eine weitere Pfanne."
      }
    },
    places: {
      fire: {
        wait: "wartet am Lagerfeuer",
        missing: "{name} machst du am Lagerfeuer — geh zu einem Feuer.",
        need: "Nur am Lagerfeuer — geh zu einem Feuer"
      },
      furnace: {
        wait: "wartet am Schmelzofen",
        missing: "Ziegel brennst du im Schmelzofen — geh zu einem Ofen (bauen: Taste B, Versorgung, 10 Stein und 2 Lehm).",
        need: "Nur am Schmelzofen — geh zu einem Ofen"
      },
      kiln: {
        wait: "wartet an der Köhlerei",
        missing: "Holzkohle machst du in der Köhlerei — geh zu einem Kohlenmeiler (bauen: Taste B, Versorgung, 8 Holz, 4 Stein und 2 Lehm).",
        need: "Nur an der Köhlerei — geh zu einem Meiler"
      },
      forge: {
        wait: "wartet an der Schmiede",
        missing: "Das geht nur in der Schmiede — geh zu einer Schmiede (bauen: Taste B, Versorgung, 8 Stein, 6 Holz und 4 Lehm).",
        need: "Nur an der Schmiede — geh zu einer Schmiede"
      },
      smokehouse: {
        wait: "wartet am Räucherofen",
        missing: "Räuchern geht nur im Räucherofen — geh zu einer Räucherkammer (bauen: Taste B, Versorgung, 6 Stein, 6 Holz und 3 Lehm).",
        need: "Nur am Räucherofen — geh zu einer Räucherkammer"
      },
      saltPan: {
        wait: "wartet an der Salzsiedepfanne",
        missing: "Salz siedest du in der Salzsiedepfanne — geh zu einer Pfanne (bauen: Taste B, Versorgung, 6 Stein, 4 Lehm und 2 Holz, nahe am Meer).",
        need: "Nur an der Salzsiedepfanne — geh zu einer Pfanne"
      },
      sea: {
        wait: "wartet auf Meerwasser",
        missing: "Für Salz brauchst du Meerwasser — diese Pfanne steht zu weit weg vom Meer. Baue eine Salzsiedepfanne nahe an der Küste.",
        need: "Meerwasser nötig — die Pfanne muss nahe am Meer stehen"
      }
    },
    work: {
      start: "{name} wird hergestellt … Fortschritt links über dem Werkzeuggürtel.",
      queued: "{name} eingereiht — wird nach dem aktuellen Stück hergestellt.",
      missing: "Dir fehlt Material: {name} kostet {cost}.",
      fuelMissing: "Dafür brauchst du Brennstoff: {fuel}.",
      or: " oder "
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
