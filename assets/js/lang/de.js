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
 * recipes: desc: in the building book; title, menu: entry in the choice menu (E);
 *   made: line in the logbook; start, queued, finished: notes; tooFew: instead of
 *   finished when it is not enough for what it leads to; material, need, extra,
 *   what it takes; fuelNeed: the sentence when there is no fuel.
 * buildings: one: accusative for sentences; built: line in the logbook; finished,
 *   finishedAgain, finishedInland: note for the first, for more, away from the sea.
 * places (and items a recipe only borrows): missing: why it cannot be made here;
 *   need: the same in the building book; wait: what a job in work is waiting for.
 * work: what is said when a recipe has no words of its own.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const languages = InselAdventure.Languages || (InselAdventure.Languages = {});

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
                desc: "Frisch gefangen. Essen gegen Hunger — am besten dort angeln, wo du Fische im Wasser siehst, oder hineinwaten und den Kescher nehmen. Am Lagerfeuer kannst du ihn grillen oder in der Pfanne braten. Im Räucherofen wird daraus besonders sättigender geräucherter Fisch. Im Schrank einlagerbar."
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
                desc: "Geflochtene Reuse aus Ästen und Schilf. Im Flachwasser von Meer, Fluss oder See auslegen — sie fängt von selbst Fische (im Meer auch Krebse), Schwimmer und Stange markieren die Stelle. Mit F leeren, mit E reparieren oder wieder einpacken. Im Schrank einlagerbar."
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
                desc: "Auf einer Wiese mit der Schaufel (oder der Handschaufel) ausgegraben. Angelköder: Beim Auswerfen hängt er automatisch am Haken, und der Fisch, der beißt, frisst ihn. Ohne Regenwurm beißt kein Fisch — grabe also erst auf der Wiese, dann angle am Ufer und hole beim Biss mit Linksklick ein. Im Schrank einlagerbar."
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
                desc: "Gut fünf Meter lang. An einen Baum oder eine Felswand anlehnen, dann steigst du doppelt so schnell hinauf, sicher und fast ohne Anstrengung. Ist der Fels höher, setzt du oben mit G die nächste Leiter an. Mit E am Fuß nimmst du sie wieder mit. Im Schrank einlagerbar."
            }
        },
        tools: {
            axe: {
                label: "Axt",
                desc: "Bäume fällen und Holz gewinnen",
                take: "Axt ausrüsten",
                fellTake: "<b>1</b> — Axt ausrüsten, dann {label} fällen",
                fell: "Fällen",
                fellPrompt: "<b>E</b> — {label} fällen (noch {blows} {blows|Schlag|Schläge})",
                fellDesc: "Mit der Axt, noch {blows} {blows|Schlag|Schläge}.",
                cutTake: "<b>1</b> — Axt ausrüsten, dann den liegenden Stamm zerlegen",
                cut: "Zerlegen",
                cutPrompt: "<b>E</b> — {label} zerlegen (noch {left} {left|Stück|Stücke}; Säge <b>6</b> gibt mehr Holz)"
            },
            shovel: {
                label: "Schaufel",
                desc: "Löcher graben, Äpfel pflanzen und auf Wiesen Regenwürmer als Angelköder ausgraben",
                nextMode: "{told} Umschalten mit G oder X: {name}."
            },
            hammer: {
                label: "Hammer",
                desc: "Nötig für Bett, Schrank, Brunnen und dein eigenes Haus; zertrümmert große Felsen",
                buildMore: "Hammer ausgerüstet. Bauteile wählst du mit G oder X.",
                take: "Hammer ausrüsten",
                breakTake: "<b>3</b> — Hammer ausrüsten, dann den Felsen zertrümmern",
                breakPile: "<b>E</b> — Steinhaufen mit dem Hammer zertrümmern",
                breakRock: "<b>E</b> — Felsen mit dem Hammer zertrümmern (noch {blows} {blows|Schlag|Schläge}, je 1–3 Stein)",
                breakFace: "Mit dem Hammer Stein und seltene Funde aus der Felswand schlagen. Risse bleiben, ausgelaugte Stellen erholen sich über Tage."
            },
            rod: {
                label: "Angel", made: "Angel hergestellt",
                desc: "Am Ufer zum Auswerfen zielen (Linksklick halten und loslassen), warten und beim Biss mit Linksklick einholen — ein Regenwurm hängt automatisch als Köder am Haken, ohne Köder beißt kein Fisch. Regenwürmer gräbst du mit der Schaufel auf Wiesen aus; wo Fische sichtbar sind, beißt es viel öfter",
                aim: "Auswerfen",
                loose: "Auswerfen",
                flight: "Die weißen Punkte zeigen, wohin der Schwimmer fliegt. Ist der Ring rot, ist dort kein tiefes Wasser. Loslassen — auswerfen · <b>Esc</b> — Angel senken",
                tired: "Die Arme zittern — du senkst die Angel. Ruhe dich aus (Taste X)."
            },
            knife: {
                label: "Messer", made: "Messer hergestellt",
                desc: "Schilf am Ufer und Birkenrinde von lebenden Birken schneiden (Taste 5, dann Linksklick)",
                take: "Messer nehmen",
                reedTake: "<b>5</b> — Messer nehmen und Schilf schneiden",
                reedPrompt: "<b>E</b> — Schilf schneiden",
                reedDesc: "Mit dem Messer. Baumaterial, zum Beispiel für eine Matte.",
                grassPrompt: "<b>E</b> — Gras mit dem Messer schneiden (Grasbüschel sammeln, Weg wird frei)"
            },
            saw: {
                label: "Säge",
                desc: "Liegende Stämme in Stücke sägen (Taste 6, dann Linksklick): mehr Holz je Stück und weniger anstrengend als die Axt",
                take: "Säge ausrüsten",
                cutTake: "<b>6</b> — Säge ausrüsten (oder Axt <b>1</b>), dann den liegenden Stamm zerlegen",
                cut: "Sägen",
                cutPrompt: "<b>E</b> — {label} sägen (noch {left} {left|Stück|Stücke})"
            },
            bow: {
                label: "Bogen",
                desc: "Mit Pfeilen schießen (Taste 7, dann Linksklick): ziele mit der Blickrichtung, der Pfeil fliegt im Bogen",
                aim: "Zielen",
                holdPrompt: "<b>E</b> halten — Bogen spannen: die Kamera rückt zur Seite, weiße Punkte zeigen, wo der Pfeil einschlägt ({arrows} Pfeile). Loslassen schießt.",
                loose: "Schießen",
                flight: "Die weißen Punkte zeigen die Flugbahn, der Ring den Einschlag. Loslassen — Pfeil abfeuern (Pfeile: {arrows}) · <b>Esc</b> — Bogen senken",
                tired: "Die Arme zittern — du senkst den Bogen. Ruhe dich aus (Taste X).",
                empty: "Keine Pfeile mehr. Stelle Pfeile aus 1 Ast, 1 Stein und 1 Grasbüschel her (Taste B, Versorgung) — das ergibt 3 Stück."
            },
            spear: {
                label: "Speer",
                desc: "Zum Jagen stoßen oder werfen (Taste 8, dann Linksklick): Hirsche, Wildschweine und Leguane. Schleich dich geduckt an (C) — bei ahnungslosen Tieren wirkt ein Treffer stärker. Den Speer wieder aufheben, die Beute mit dem Messer zerlegen",
                aim: "Speer werfen",
                holdPrompt: "<b>E</b> halten — Speer werfen (danach wieder aufheben). Die Kamera rückt zur Seite, weiße Punkte zeigen, wo er einschlägt; Loslassen wirft.",
                holdAt: "<b>E</b> halten — Speer werfen: {animal}, {meters} m. Die Kamera rückt zur Seite, weiße Punkte zeigen, wo er einschlägt; Loslassen wirft.",
                loose: "Werfen",
                flight: "Die weißen Punkte zeigen die Flugbahn, der Ring den Einschlag. Loslassen — Speer werfen · <b>Esc</b> — Speer senken",
                tired: "Die Arme zittern — du senkst den Speer. Ruhe dich aus (Taste X).",
                thrust: "Zustoßen",
                thrustPrompt: "<b>E</b> — mit dem Speer zustoßen",
                stuck: "Der Speer steckt fest — gehe hin und hebe ihn mit F wieder auf.",
                pickUp: "Speer aufheben",
                pickUpPrompt: "<b>F</b> — Speer wieder aufheben",
                pickedUp: "Speer wieder aufgehoben.",
                stillOut: "Dein Speer steckt noch draußen — hebe ihn erst wieder auf."
            },
            sickle: {
                label: "Sichel",
                desc: "Schilf und Gras schnell schneiden (Taste 9, dann Linksklick): mehr Ertrag, weniger Ausdauer",
                take: "Sichel nehmen",
                reedTake: "<b>9</b> — Sichel nehmen und Schilf schneiden",
                reedPrompt: "<b>E</b> — Schilf mit der Sichel schneiden (mehr Ertrag)",
                reedDesc: "Mit der Sichel: mehr Schilf und ein Grasbüschel dazu.",
                reedMore: "+{got} Schilf und +1 Grasbüschel — die Sichel schneidet schneller und gibt mehr.",
                grassPrompt: "<b>E</b> — Gras mit der Sichel schneiden (Grasbüschel sammeln, Weg wird frei)",
                reapTake: "<b>E</b> — Sichel nehmen und Getreide ernten"
            },
            trowel: {
                label: "Handschaufel",
                desc: "Klein graben, Lehm suchen und sammeln (Taste Q oder Inventar): wenig Ausdauer, ersetzt aber kein großes Loch und keinen Brunnen",
                digPrompt: "<b>E</b> — mit der Handschaufel klein graben (Lehm suchen, wenig Ausdauer; großes Loch nur mit Schaufel <b>2</b>)"
            },
            machete: {
                label: "Machete",
                desc: "Gras freischneiden und Äste von lebenden Bäumen abschneiden (Taste Q oder Inventar), ohne den Baum zu fällen",
                grassPrompt: "<b>E</b> — Gras mit der Machete schneiden (Grasbüschel sammeln, Weg wird frei)",
                prunePrompt: "<b>E</b> — {label}: Äste mit der Machete abschneiden (noch {pruneN} Mal, Baum bleibt stehen)",
                pruneDesc: "Mit der Machete Äste abschneiden, ohne den Baum zu fällen (noch {pruneN} Mal)."
            },
            bandsaw: {
                label: "Bandsäge",
                desc: "Nur damit lassen sich die ganz großen, uralten Riesenbäume fällen — Axt und normale Säge kommen durch den dicken Stamm nicht durch. Am liegenden Stamm gibt sie am meisten Holz (Taste Q oder Inventar)",
                take: "Bandsäge ausrüsten",
                fellTake: "<b>Q</b> — Bandsäge ausrüsten, dann {label} fällen",
                fell: "Mit Bandsäge fällen",
                fellPrompt: "<b>E</b> — {label} mit der Bandsäge fällen (noch {blows} Durchgänge, viel Ausdauer)",
                fellDesc: "Dieser uralte Riese ist zu dick für Axt, Säge und Machete — nur die Bandsäge kommt durch, Durchgang für Durchgang.",
                cutTake: "<b>Q</b> — Bandsäge ausrüsten, dann den liegenden Stamm zerlegen",
                cut: "Sägen",
                cutPrompt: "<b>E</b> — {label} mit der Bandsäge zerlegen (noch {left} {left|Stück|Stücke})"
            },
            hoe: {
                label: "Hacke",
                desc: "Wiese zu einem Feld umackern und Körner säen (Taste Q oder Inventar, dann Linksklick)"
            },
            scythe: {
                label: "Sense",
                desc: "Reifes Getreide ernten und Gras mähen (Taste Q oder Inventar, dann Linksklick)",
                take: "Sense nehmen",
                reapTake: "<b>E</b> — Sense nehmen und Getreide ernten",
                grassPrompt: "<b>E</b> — Gras mit der Sense schneiden (Grasbüschel sammeln, Weg wird frei)"
            },
            net: {
                label: "Kescher",
                desc: "Frösche an ruhigen Fluss- und Seeufern und Schmetterlinge auf Blumenwiesen fangen, im flachen Wasser auch Fische (Taste Q oder Inventar, dann Linksklick). Schleich dich geduckt an (C), sonst springen die Frösche ins Wasser",
                take: "Kescher nehmen"
            },
            pickaxe: {
                label: "Spitzhacke",
                desc: "Schlägt Erz aus Adern, räumt Geröll weg und bricht Felsen doppelt so schnell wie der Hammer (Taste Q oder Inventar, dann Linksklick)",
                take: "Spitzhacke ausrüsten",
                breakTake: "<b>Q</b> — Spitzhacke ausrüsten, dann den Felsen zertrümmern",
                breakPile: "<b>E</b> — Steinhaufen mit der Spitzhacke zertrümmern",
                breakRock: "<b>E</b> — Felsen mit der Spitzhacke zertrümmern (noch {blows} {blows|Schlag|Schläge}, je 1–3 Stein)",
                breakFace: "Mit der Spitzhacke Stein und seltene Funde aus der Felswand schlagen. Risse bleiben, ausgelaugte Stellen erholen sich über Tage.",
                clearFall: "<b>E</b> — Geröll mit der Spitzhacke wegräumen (noch {left} {left|Schlag|Schläge})"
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
                desc: "Gut fünf Meter lang. An einen Baum oder eine Felswand anlehnen (dort E): So steigst du doppelt so schnell, sicher und fast ohne Anstrengung hinauf. An hohem Fels setzt du mehrere aufeinander. Du kannst sie wieder abnehmen und mitnehmen",
                finished: "Leiter fertig! Geh zu einem Baum oder einer Felswand und lehne sie mit E an."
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
                label: "Eisenbarren", made: "Eisenbarren geschmolzen", title: "Eisenbarren schmelzen", fuelNeed: "Dafür brauchst du {fuel} — Holz wird nicht heiß genug.",
                desc: "2 Eisenerz mit 1 Holzkohle oder 1 Kohle in der Schmiede schmelzen — dafür musst du an der Schmiede stehen. Holz allein wird dafür nicht heiß genug",
                start: "Eisenbarren wird in der Schmiede geschmolzen … Bleib in der Nähe der Schmiede.",
                finished: "Eisenbarren fertig! Mit einem Kupferbarren schmiedest du daraus Metallteile."
            },
            copperBar: {
                label: "Kupferbarren", made: "Kupferbarren geschmolzen", title: "Kupferbarren schmelzen", fuelNeed: "Dafür brauchst du {fuel} — Holz wird nicht heiß genug.",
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
                label: "Geräucherter Fisch", made: "Fisch geräuchert", title: "Fisch räuchern", fuelNeed: "Für den Rauch brauchst du {fuel}.",
                desc: "Ergibt 2 geräucherte Fische: 2 rohe Fische mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräucherter Fisch macht deutlich satter als roher und lässt sich im Schrank als Vorrat einlagern",
                start: "{name} hängt im Rauch — 2 rohe Stück mit {fuel} ergeben {count} geräucherte. Bleib in der Nähe des Räucherofens, es dauert.",
                finished: "{count}× {name} fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
            },
            smokedMeat: {
                label: "Geräuchertes Fleisch", made: "Fleisch geräuchert", title: "Fleisch räuchern", fuelNeed: "Für den Rauch brauchst du {fuel}.",
                desc: "Ergibt 2-mal geräuchertes Fleisch: 2-mal rohes Fleisch mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräuchertes Fleisch macht deutlich satter als rohes und lässt sich im Schrank als Vorrat einlagern",
                start: "{name} hängt im Rauch — 2 rohe Stück mit {fuel} ergeben {count} geräucherte. Bleib in der Nähe des Räucherofens, es dauert.",
                finished: "{count}× {name} fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
            },
            smokedCrab: {
                label: "Geräucherter Krebs", made: "Krebs geräuchert", title: "Krebs räuchern", fuelNeed: "Für den Rauch brauchst du {fuel}.",
                desc: "Ergibt 2 geräucherte Krebse: 2 rohe Krebse mit 1 Holz oder 1 Holzkohle im Räucherofen hängen lassen — dafür musst du in der Nähe bleiben. Geräucherter Krebs macht deutlich satter als roher und lässt sich im Schrank als Vorrat einlagern",
                start: "{name} hängt im Rauch — 2 rohe Stück mit {fuel} ergeben {count} geräucherte. Bleib in der Nähe des Räucherofens, es dauert.",
                finished: "{count}× {name} fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
            },
            fishTrap: {
                label: "Fischreuse", made: "Fischreuse geflochten",
                desc: "Aus Ästen und Schilf geflochtene Reuse mit Schwimmer und Stange. Im Flachwasser von Meer, Fluss oder See auslegen (im Inventar oder mit leerer Hand und E) — sie fängt von selbst Fische und im Meer auch Krebse, bis du sie mit F leerst. Nach einigen Leerungen ist sie abgenutzt und lässt sich mit 2 Schilf und 1 Ast reparieren (Taste G an der Reuse)",
                start: "Die Fischreuse wird aus Ästen und Schilf geflochten … Danach im Flachwasser auslegen.",
                finished: "Fischreuse fertig! Lege sie im Flachwasser von Meer, Fluss oder See aus (Inventar oder leere Hand und E) — sie fängt dann von selbst."
            },
            salt: {
                label: "Salz", made: "Salz gesiedet", title: "Salz sieden", fuelNeed: "Zum Einkochen brauchst du {fuel}.", extra: "dazu Meerwasser",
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
                prompt: "<b>E</b> — Am Lagerfeuer Brot backen (2 Mehl)",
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
                finished: "Matte liegt bereit. Mit E schläfst du darauf oder rollst sie ein und nimmst sie mit.",
                prompt: "<b>E</b> — auf der Matte schlafen: Wie lange möchtest du schlafen?",
                sleep: "Auf der Matte schlafen",
                sleeping: "Du schläfst auf der Matte.",
                sitting: "Du sitzt auf der Matte und erholst dich.",
                wake: "Keine Sorge: Du wachst auf deiner Matte wieder auf — deine Sachen, Bauwerke und entdeckten Orte bleiben da.",
                pack: "Matte einrollen",
                packHint: "Nimmt die Matte ins Inventar. Du kannst sie woanders wieder auslegen.",
                packed: "Matte eingerollt und eingepackt. Auslegen im Inventar (Taste I).",
                laidOut: "Matte ausgerollt. Hier kannst du schlafen.",
                noRoom: "Hier ist kein Platz für die Matte — suche dir eine freie, ebene Stelle an Land."
            },
            bed: {
                label: "Bett", one: "ein Bett", built: "Bett gebaut", desc: "Bequem schlafen und gut erholen",
                finished: "Bett steht! Hier schläfst du besonders gut.",
                prompt: "<b>E</b> — im Bett schlafen: Wie lange möchtest du schlafen?",
                sleep: "Schlafen",
                sleeping: "Du schläfst im Bett.",
                sitting: "Du sitzt auf dem Bett und erholst dich schnell.",
                wake: "Keine Sorge: Du wachst in deinem Bett wieder auf — deine Sachen, Bauwerke und entdeckten Orte bleiben da."
            },
            chest: {
                label: "Kiste", one: "eine Kiste", built: "Kiste gebaut",
                desc: "Einfache Holzkiste mit Deckel — Vorräte einlagern (12 Fächer), ganz ohne Hammer",
                finished: "Deine Kiste steht! Öffne sie mit Taste E, um Vorräte einzulagern.",
                open: "Kiste öffnen",
                close: "Kiste schließen",
                openPrompt: "<b>E</b> — Kiste öffnen ({used}/{slots} Fächer belegt)",
                isOpen: "Kiste ist offen — <b>E</b> oder <b>Esc</b> schließt sie wieder.",
                full: "Die Kiste ist voll — für {label} ist kein Fach mehr frei.",
                none: "In der Kiste sind keine {label}.",
                noTool: "{label}: liegt nicht in der Kiste.",
                put: "{moved} × {label} in die Kiste gelegt.",
                taken: "{moved} × {label} aus der Kiste genommen.",
                toolPut: "{label} in die Kiste gelegt — jetzt nicht mehr am Gürtel.",
                toolTaken: "{label} aus der Kiste genommen — wieder am Gürtel.",
                used: "Belegt: {used} von {slots} Fächern.",
                allUsed: "Belegt: {used} von {slots} Fächern — die Kiste ist voll!",
                count: "In der Kiste: {stored} · Dabei: {carried}",
                toolOnBelt: "In der Kiste: {stored} · Am Gürtel: ja",
                toolNotOnBelt: "In der Kiste: {stored} · Am Gürtel: nein",
                emptyFirst: "Räume die Kiste zuerst aus."
            },
            cabinet: {
                label: "Schrank", one: "einen Schrank", built: "Schrank gebaut",
                desc: "Holzschrank mit Türen und Regalen — Vorräte einlagern (24 Fächer)",
                finished: "Dein Schrank steht! Gehe hin und öffne ihn mit Taste E, um Vorräte einzulagern.",
                open: "Schrank öffnen",
                close: "Schrank schließen",
                openPrompt: "<b>E</b> — Schrank öffnen ({used}/{slots} Fächer belegt)",
                isOpen: "Schrank ist offen — <b>E</b> oder <b>Esc</b> schließt ihn wieder.",
                full: "Der Schrank ist voll — für {label} ist kein Fach mehr frei.",
                none: "Im Schrank sind keine {label}.",
                noTool: "{label}: liegt nicht im Schrank.",
                put: "{moved} × {label} in den Schrank gelegt.",
                taken: "{moved} × {label} aus dem Schrank genommen.",
                toolPut: "{label} in den Schrank gelegt — jetzt nicht mehr am Gürtel.",
                toolTaken: "{label} aus dem Schrank genommen — wieder am Gürtel.",
                used: "Belegt: {used} von {slots} Fächern.",
                allUsed: "Belegt: {used} von {slots} Fächern — der Schrank ist voll!",
                count: "Im Schrank: {stored} · Dabei: {carried}",
                toolOnBelt: "Im Schrank: {stored} · Am Gürtel: ja",
                toolNotOnBelt: "Im Schrank: {stored} · Am Gürtel: nein",
                emptyFirst: "Räume den Schrank zuerst aus."
            },
            fishTrap: {
                label: "Fischreuse",
                lay: "Fischreuse auslegen",
                layHint: "Hier im Flachwasser auslegen — sie fängt dann von selbst. Schwimmer und Stange markieren die Stelle.",
                layShort: "Reuse auslegen",
                layPrompt: "<b>E</b> — Fischreuse hier im Flachwasser auslegen. Sie fängt dann von selbst Fische.",
                layPromptFish: "<b>E</b> — Fischreuse hier im Flachwasser auslegen. Da sind Fische zu sehen — gute Stelle!",
                layPromptSea: "<b>E</b> — Fischreuse hier im Flachwasser auslegen. Im Meer fängt sie Fische und Krebse.",
                noneLeft: "Du hast keine Fischreuse dabei — flechte eine aus 4 Ästen und 4 Schilf (Taste B, Versorgung).",
                tooClose: "Hier liegt schon eine Reuse — lege sie ein Stück weiter aus.",
                notHere: "Eine Fischreuse gehört ins Flachwasser: Stelle dich ans Ufer von Meer, Fluss oder See und schaue aufs Wasser, etwa knie- bis hüfttief.",
                laid: "Fischreuse ausgelegt. Sie fängt von selbst Fische — Schwimmer und Stange markieren die Stelle, mit F leerst du sie später.",
                laidFish: "Fischreuse ausgelegt — hier sind Fische zu sehen, das wird sich lohnen. Schwimmer und Stange markieren die Stelle; mit F leerst du sie später.",
                laidSea: "Fischreuse im Meer ausgelegt. Sie fängt von selbst Fische und Krebse — Schwimmer und Stange markieren die Stelle, mit F leerst du sie später.",
                empty: "Reuse leeren",
                emptyPrompt: "<b>F</b> — Fischreuse leeren ({count} {count|Stück drin|Stück drin}) · Ist sie leer, kannst du sie reparieren oder einpacken",
                waitingPrompt: "Fischreuse: noch leer, sie fischt weiter. <b>E</b> — reparieren oder einpacken",
                wornPrompt: "Fischreuse: Das Geflecht ist abgenutzt und fängt nichts mehr. <b>E</b> — mit 2 Schilf und 1 Ast reparieren oder einpacken",
                worn: "Die Reuse ist abgenutzt und fängt nichts mehr — repariere sie mit 2 Schilf und 1 Ast (Taste E).",
                stillEmpty: "Die Reuse ist noch leer. Lass ihr ein paar Stunden Zeit — über Nacht füllt sie sich am besten.",
                emptied: "Reuse geleert: {list}.",
                fish: "+{fish} {fish|Fisch|Fische}",
                crab: "+{crab} {crab|Krebs|Krebse}",
                wornNow: "Das Geflecht ist jetzt abgenutzt — repariere die Reuse mit 2 Schilf und 1 Ast (Taste E), sonst fängt sie nichts mehr.",
                wearing: "Das Geflecht wird dünn (noch {durability} Leerungen) — reparieren geht mit 2 Schilf und 1 Ast (Taste E).",
                goesOn: "Sie fischt gleich weiter.",
                repair: "Fischreuse reparieren",
                repairFine: "Das Geflecht ist noch ganz in Ordnung.",
                repairHint: "Mit 2 Schilf und 1 Ast das Geflecht erneuern (noch {durability} Leerungen haltbar).",
                stillGood: "Die Reuse ist noch ganz in Ordnung.",
                repairNeeds: "Zum Reparieren brauchst du 2 Schilf und 1 Ast.",
                repaired: "Reuse repariert — das Geflecht hält wieder.",
                pack: "Fischreuse einpacken",
                packHint: "Reuse samt Fang herausholen und mitnehmen.",
                packWornHint: "Abgenutzte Reuse herausholen; die Äste bleiben brauchbar.",
                packed: "Fischreuse wieder eingepackt.",
                packedCatch: "Den Fang hast du gleich mitgenommen.",
                packedWorn: "Abgenutzte Reuse herausgeholt — die Äste kannst du noch brauchen (+2 Äste).",
                packedWornCatch: "Fang war auch drin."
            },
            hut: {
                label: "Hütte", one: "eine Hütte", built: "Hütte gebaut",
                desc: "Groß genug zum Hineingehen und Schlafen",
                finished: "Deine Hütte steht! Gehe hinein und schlafe dich aus.",
                finishedAgain: "Noch eine Hütte! Dein Stützpunkt-Netz wächst.",
                prompt: "<b>E</b> — in der Hütte schlafen: Wie lange möchtest du schlafen?",
                sleep: "Schlafen",
                sleeping: "Du schläfst in der Hütte.",
                wake: "Keine Sorge: Du wachst bei deiner Hütte wieder auf — deine Sachen, Bauwerke und entdeckten Orte bleiben da.",
                onMap: "meine Hütte"
            },
            house: {
                label: "Haus", one: "ein Haus", built: "Haus gebaut",
                desc: "Richtiges Haus mit Fenstern, Schornstein und Veranda",
                finished: "Dein Haus steht! Gehe durch die Tür hinein — drinnen ist es warm und sicher.",
                finishedAgain: "Noch ein Haus! Die Insel wird zur Heimat.",
                prompt: "<b>E</b> — im Haus schlafen: Wie lange möchtest du schlafen?",
                sleep: "Schlafen",
                sleeping: "Du schläfst im Haus.",
                wake: "Keine Sorge: Du wachst in deinem Haus wieder auf — deine Sachen, Bauwerke und entdeckten Orte bleiben da.",
                onMap: "mein Haus"
            },
            well: {
                label: "Brunnen", one: "einen Brunnen", built: "Brunnen gebaut",
                desc: "Steinbrunnen mit Eimer am Seil und frischem Wasser — trinken und Trinkgefäß füllen",
                finished: "Dein Brunnen steht! Hier kannst du jederzeit trinken und dein Trinkgefäß füllen.",
                drunk: "Frisches Brunnenwasser — der Durst ist gelöscht."
            },
            hole: {
                drunk: "Du trinkst aus dem Wasserloch. Der Durst ist gelöscht.",
                nearlyEmpty: "Das Wasserloch ist fast leer — es füllt sich langsam wieder."
            },
            furnace: {
                label: "Schmelzofen", one: "einen Schmelzofen", built: "Schmelzofen gebaut",
                desc: "Ofen aus Stein und Lehm: Darin brennst du Ziegel aus Lehm mit Holz, Holzkohle oder Kohle (am Ofen E drücken). Ziegel sind Baustoff für Fundamente und Wände aus Stein",
                finished: "Dein Schmelzofen steht! Mit E brennst du hier Ziegel aus 2 Lehm und 1 Holz, 1 Holzkohle oder 1 Kohle.",
                use: "Ziegel brennen",
                ready: "<b>E</b> — Am Schmelzofen Ziegel brennen (2 Lehm + 1 Holz = 2 Ziegel)",
                readyCharcoal: "<b>E</b> — Am Schmelzofen Ziegel brennen (2 Lehm + 1 Holzkohle = 3 Ziegel)",
                readyCoal: "<b>E</b> — Am Schmelzofen Ziegel brennen (2 Lehm + 1 Kohle = 2 Ziegel)",
                need: "<b>E</b> — Am Schmelzofen Ziegel brennen — dafür brauchst du 2 Lehm (beim Graben nahe Wasser)",
                needFuel: "<b>E</b> — Am Schmelzofen Ziegel brennen — dafür brauchst du 1 Holz, 1 Holzkohle oder 1 Kohle als Brennstoff",
                stillHot: "Der Ofen glüht noch."
            },
            kiln: {
                label: "Köhlerei", one: "eine Köhlerei", built: "Köhlerei gebaut",
                desc: "Kohlenmeiler aus Holz, Erde und Stein: Darin verkohlt Holz langsam zu Holzkohle (an der Köhlerei E drücken) — heißer Brennstoff für Schmelzofen und Schmiede",
                finished: "Deine Köhlerei steht! Mit E verkohlst du hier 3 Holz zu 2 Holzkohle.",
                use: "Holzkohle köhlern",
                ready: "<b>E</b> — An der Köhlerei Holzkohle machen (3 Holz = 2 Holzkohle, dauert eine Weile)",
                need: "<b>E</b> — An der Köhlerei Holzkohle machen — dafür brauchst du 3 Holz",
                stillHot: "Der Meiler raucht noch."
            },
            forge: {
                label: "Schmiede", one: "eine Schmiede", built: "Schmiede gebaut",
                desc: "Schmiede aus Stein, Holz und Lehm mit Esse, Blasebalg und Amboss: Eisenerz und Kupfererz mit Holzkohle oder Kohle zu Barren schmelzen und Metallteile schmieden (an der Schmiede E drücken)",
                finished: "Deine Schmiede steht! Mit E schmilzt du hier Erz zu Barren und schmiedest Metallteile.",
                use: "Schmiede öffnen",
                ready: "<b>E</b> — An der Schmiede Erz schmelzen und Metallteile schmieden (Rezepte im Menü Versorgung)",
                stillHot: "Die Esse glüht noch."
            },
            smokehouse: {
                label: "Räucherofen", one: "einen Räucherofen", built: "Räucherofen gebaut",
                desc: "Räucherkammer aus Stein, Holz und Lehm mit Feuerstelle unten und Stangen zum Aufhängen oben: Roher Fisch, rohes Fleisch und rohe Krebse werden hier über Holz- oder Holzkohlerauch zu haltbarem, besonders sättigendem Vorrat (am Räucherofen E drücken)",
                finished: "Dein Räucherofen steht! Mit E hängst du hier Fisch, Fleisch und Krebse in den Rauch — geräuchert macht es deutlich satter und hält als Vorrat im Schrank.",
                use: "Räucherofen öffnen",
                ready: "<b>E</b> — Am Räucherofen Fisch, Fleisch und Krebse räuchern (Rezepte im Menü Versorgung)",
                stillHot: "Es raucht noch aus dem Schornstein."
            },
            saltPan: {
                label: "Salzsiedepfanne", one: "eine Salzsiedepfanne", built: "Salzsiedepfanne gebaut",
                desc: "Flache Pfanne aus Stein und Lehm über einer eigenen Feuerstelle: Baue sie nahe am Meer und koche darin Meerwasser mit Holz oder Holzkohle zu Salz ein (an der Pfanne E drücken). Mit Salz machst du Fisch und Fleisch haltbar",
                finished: "Deine Salzsiedepfanne steht! Mit E kochst du hier Meerwasser mit Holz oder Holzkohle zu Salz ein.",
                finishedInland: "Deine Salzsiedepfanne steht — aber hier gibt es kein Meerwasser. Salz sieden geht nur nahe am Meer; baue dort eine weitere Pfanne.",
                use: "Salz sieden",
                ready: "<b>E</b> — An der Salzsiedepfanne Salz sieden (Meerwasser + 1 Holz = 2 Salz)",
                readyCharcoal: "<b>E</b> — An der Salzsiedepfanne Salz sieden (Meerwasser + 1 Holzkohle = 2 Salz)",
                need: "<b>E</b> — An der Salzsiedepfanne Salz sieden — dafür brauchst du 1 Holz oder 1 Holzkohle",
                needSea: "<b>E</b> — An der Salzsiedepfanne Salz sieden — hier gibt es kein Meerwasser, die Pfanne muss nahe am Meer stehen",
                stillHot: "Die Pfanne dampft noch.",
                alsoHere: "Hier salzt du auch Fisch und Fleisch"
            }
        },
        wilds: {
            reed: {
                cut: "Schilf schneiden",
                needsTool: "Zum Schilfschneiden brauchst du ein Messer (1 Holz, 1 Stein — Taste B).",
                needsToolHint: "Schilf: zum Schneiden brauchst du ein Messer (Taste <b>B</b>)",
                short: "+{got} Schilf — für {one} brauchst du {need} (du hast {have}).",
                enough: "+{got} Schilf ({have}) — genug für {one}, Taste B."
            },
            grain: {
                name: "Getreide",
                sowPrompt: "<b>E</b> — Körner säen (du hast {have})",
                sown: "Gesät. In etwa {decimal} Tagen kannst du ernten.",
                growsDays: "Das Getreide wächst — reif in etwa {decimal} Tagen.",
                growsHours: "Das Getreide wächst — reif in {left} {left|Stunde|Stunden}.",
                ripe: "Reifes Getreide",
                reapPrompt: "<b>E</b> — Getreide ernten",
                needsTool: "Zum Ernten brauchst du eine Sense (3 Holz, 2 Stein — Taste B).",
                needsToolHint: "Reifes Getreide: zum Ernten brauchst du eine Sense (Taste <b>B</b>)",
                got: "+{got} Körner",
                gotWild: "+{got} Körner — mit der Hacke (Taste Q oder Inventar) legst du ein eigenes Feld an."
            },
            grass: {
                got: "+{got} Grasbüschel — der Weg durchs hohe Gras ist frei. Es wächst in ein paar Tagen nach.",
                gotBranch: "+{got} Grasbüschel und +1 Ast — der Weg durchs hohe Gras ist frei. Es wächst in ein paar Tagen nach.",
                noRunning: "Im hohen Gras kannst du nicht rennen. Mit Sichel (9) oder Machete (Q) schneidest du dir einen Weg frei."
            },
            oak: { name: "Eiche" },
            redoak: { name: "Roteiche" },
            beech: { name: "Buche" },
            hornbeam: { name: "Hainbuche" },
            linden: { name: "Linde" },
            maple: { name: "Ahorn" },
            fieldmaple: { name: "Feldahorn" },
            ash: { name: "Esche" },
            elm: { name: "Ulme" },
            plane: { name: "Platane" },
            robinia: { name: "Robinie" },
            whitewillow: { name: "Silberweide" },
            rowan: { name: "Eberesche" },
            umbrella: { name: "Schirmbaum" },
            poplar: { name: "Pappel" },
            storeys: { name: "Etagenbaum" },
            blossom: { name: "Blütenbaum" },
            birch: { name: "Birke" },
            willow: { name: "Trauerweide" },
            bare: { name: "Abgestorbener Baum" },
            spruce: { name: "Fichte" },
            fir: { name: "Tanne" },
            larch: { name: "Lärche" },
            spire: { name: "Spitzfichte" },
            scots: { name: "Waldkiefer" },
            mountainpine: { name: "Bergkiefer" },
            stonepine: { name: "Schirmkiefer" },
            boulder: {
                name: "Felsen",
                smash: "Zertrümmern",
                needsTool: "Rüste den Hammer aus (Taste 3), dann kannst du große Felsen zertrümmern.",
                got: "+{gained} Stein (Felsen: noch {blows} {blows|Schlag|Schläge})",
                gotAll: "+{gained} Stein — der Felsen ist komplett zertrümmert!",
                gotToo: "Dazu +{gained} Stein aus dem Felsen."
            },
            rock: {
                name: "Felsen",
                smash: "Zertrümmern",
                needsTool: "Rüste den Hammer aus (Taste 3), dann kannst du große Felsen zertrümmern.",
                got: "+{gained} Stein (Felsen: noch {blows} {blows|Schlag|Schläge})",
                gotAll: "+{gained} Stein — der Felsen ist komplett zertrümmert!",
                gotToo: "Dazu +{gained} Stein aus dem Felsen."
            },
            mossyTrunk: { name: "Alter Stamm" },
            rootedTrunk: { name: "Alter Stamm" },
            bareTrunk: { name: "Alter Stamm" },
            freshTrunk: { name: "Alter Stamm" },
            palmTrunk: { name: "Alter Palmenstamm" },
            coconutPalm: {
                name: "Palme",
                pick: "Kokosnüsse ernten",
                none: "Keine reifen Nüsse",
                promptRipe: "<b>E</b>: Kokosnüsse ernten (noch {left} reife) · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl",
                promptNone: "<b>E</b>: Keine reifen Kokosnüsse · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl",
                promptClimb: "<b>W</b>: Zur Krone klettern · <b>E</b>: Kokosnüsse ernten (erst in der Krone) · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl",
                toastNone: "Keine reifen Kokosnüsse an dieser Palme — sie wachsen in zwei Tagen nach.",
                toastClimb: "Klettere noch bis zu den Kokosnüssen in der Krone hinauf.",
                menuRipe: "Du bist bei den Kokosnüssen. Noch {left} reife {left|Kokosnuss hängt|Kokosnüsse hängen} in der Krone.",
                menuNone: "Du bist in der Krone, aber hier hängt keine reife Kokosnuss mehr.",
                menuClimb: "Klettere mit W oder dem Joystick nach oben bis zu den Kokosnüssen.",
                chooseRipe: "Eine reife Kokosnuss pflücken (noch {left} reife).",
                chooseNone: "Keine reifen Kokosnüsse — sie wachsen in zwei Tagen nach.",
                chooseClimb: "Erst oben in der Krone, bei den Kokosnüssen."
            },
            appleTree: {
                pick: "Äpfel ernten",
                none: "Keine Äpfel mehr",
                promptRipe: "<b>E</b>: Äpfel ernten (noch {left} oben, alle auf einmal) · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl",
                promptNone: "<b>E</b>: Keine Äpfel mehr an diesem Baum · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl",
                promptClimb: "<b>W</b>: Zur Krone klettern · <b>E</b>: Äpfel ernten (erst ganz oben in der Krone) · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl",
                toastNone: "Keine Äpfel mehr an diesem Baum — sie wachsen über die nächsten Tage nach.",
                toastClimb: "Klettere noch ganz bis in die Krone hinauf, dann erntest du mit E alle übrigen Äpfel.",
                menuRipe: "Du bist ganz oben in der Krone. Noch {left} {left|Apfel hängt|Äpfel hängen} hier.",
                menuNone: "Du bist in der Krone, aber hier hängt kein Apfel mehr.",
                menuClimb: "Klettere mit W oder dem Joystick ganz nach oben in die Krone.",
                chooseRipe: "Alle übrigen {left} Äpfel auf einmal pflücken.",
                chooseNone: "Keine Äpfel mehr — sie wachsen über die nächsten Tage nach.",
                chooseClimb: "Erst ganz oben in der Krone, bei den Äpfeln."
            }
        },
        animals: {
            iguana: { label: "Leguan", wounded: "Getroffen! Der Leguan flieht verletzt." },
            boar: { label: "Wildschwein", wounded: "Getroffen! Das Wildschwein flieht verletzt." },
            monkey: { label: "Affe" },
            deer: { label: "Hirsch", wounded: "Getroffen! Der Hirsch flieht verletzt." },
            macaw: { label: "Ara" },
            diplodocus: {
                label: "Diplodocus", shies: "Der Diplodocus scheut und stampft mit der Herde davon.",
                seen: "Ein Diplodocus zwischen den lichten Bäumen! Friedlich, aber scheu — geduckt (C) und langsam kommst du näher."
            },
            horse: {
                label: "Wildpferd", shies: "Das Pferd scheut und galoppiert mit der Herde davon.",
                seen: "Wildpferde auf der Wiese! Sie sind sehr scheu — geduckt (C) und langsam kommst du näher, sonst galoppieren sie davon."
            },
            shark: { label: "Hai" },
            manta: { label: "Manta" },
            turtle: { label: "Meeresschildkröte" },
            fish: {
                label: "Fisch", shot: "+1 Fisch getroffen!", catch: "Fisch fangen",
                needNet: "Fisch: Mit einem Kescher kannst du ihn fangen (Taste <b>B</b>)",
                netTake: "<b>E</b> — Kescher nehmen und Fisch fangen",
                netPrompt: "<b>E</b> — Fisch mit dem Kescher fangen",
                missed: "Daneben — der Fisch war schneller. Warte, bis der Schwarm wieder ruhig schwimmt.",
                caught: "+1 Fisch mit dem Kescher gefangen!"
            },
            crab: { label: "Krebs" },
            butterfly: {
                label: "Schmetterling", catch: "Schmetterling fangen",
                needNet: "Schmetterling: zum Fangen brauchst du einen Kescher (Taste <b>B</b>)",
                netTake: "<b>E</b> — Kescher nehmen und Schmetterling fangen",
                netPrompt: "<b>E</b> — Schmetterling mit dem Kescher fangen",
                netResting: "<b>E</b> — Schmetterling mit dem Kescher fangen, er sitzt auf einer Blüte",
                missed: "Daneben — der Schmetterling war schneller. Warte, bis er sich auf eine Blüte setzt.",
                caught: "+1 Schmetterling gefangen! ({count} in deiner Sammlung)",
                released: "Du lässt einen Schmetterling frei — er flattert davon. ({count} noch in deiner Sammlung)"
            },
            frog: {
                label: "Frosch", catch: "Frosch fangen",
                needNet: "Frosch: zum Fangen brauchst du einen Kescher (Taste <b>B</b>)",
                netTake: "<b>E</b> — Kescher nehmen und Frosch fangen",
                netSwitch: "<b>Q</b> — Kescher wählen und Frosch fangen",
                netPrompt: "<b>E</b> — Frosch mit dem Kescher fangen",
                missed: "Daneben — der Frosch war schneller. Schleich dich geduckt an (C).",
                caught: "+1 Frosch gefangen!"
            },
            songbird: { label: "Singvogel" }
        },
        pieces: {
            foundation: {
                label: "Fundament",
                desc: "Damit beginnt jedes Bauwerk. Pfosten gleichen unebenen Boden aus."
            },
            wall: {
                label: "Wand",
                desc: "Steht am Rand von Fundament oder Boden und trägt das Stockwerk darüber."
            },
            window: {
                label: "Fensterwand",
                desc: "Wand mit Ausblick, trägt wie eine Wand."
            },
            doorway: {
                label: "Türrahmen",
                desc: "Durchgang, trägt wie eine Wand. Eine Tür passt hinein."
            },
            door: {
                label: "Tür",
                desc: "Kommt in einen Türrahmen. Öffnen und schließen mit E."
            },
            halfwall: {
                label: "Halbe Wand",
                desc: "Brüstung für Terrasse und Treppenloch. Trägt nichts."
            },
            floor: {
                label: "Boden / Decke",
                desc: "Liegt auf Wänden: Decke unten, Boden für das nächste Stockwerk."
            },
            stairs: {
                label: "Treppe",
                desc: "Führt ein Stockwerk hinauf. Darüber muss das Feld offen bleiben."
            },
            steps: {
                label: "Stufen",
                desc: "Vom Gelände hinauf an den Rand eines Fundaments."
            },
            roof: {
                label: "Dach",
                desc: "Schräges Dach auf Wänden. Reihen hintereinander steigen weiter an."
            },
            corner: {
                label: "Dachecke",
                desc: "Verbindet zwei Dachseiten über einer Hausecke."
            },
            gable: {
                label: "Giebel",
                desc: "Schließt die offene Seite unter einem Dach."
            }
        },
        gear: {
            ladder: {
                climb: "Leiter hochsteigen",
                put: "Die Leiter lehnt am Baum. Mit leerer Hand und E steigst du hinauf.",
                taken: "Leiter abgenommen.",
                gone: "Der Baum steht nicht mehr — du hast deine Leiter wieder.",
                lean: "Leiter anlehnen",
                fits: "Auf dieser Seite an den Stamm. Damit steigst du doppelt so schnell hinauf und wirst kaum müde.",
                noHold: "Hier findet die Leiter keinen Halt — versuche es von einer anderen Seite.",
                fitsRock: "Du steigst dann sicher und schnell hinauf, statt zu klettern. Ist der Fels höher, setzt du oben die nächste Leiter an.",
                noHoldRock: "Hier findet die Leiter keinen Halt — versuche es ein Stück daneben.",
                take: "Leiter abnehmen",
                takeDesc: "Du nimmst sie wieder mit.",
                takeMany: "Du nimmst alle {count} Leitern wieder mit.",
                putRock: "Die Leiter lehnt am Fels. Mit E steigst du sicher hinauf.",
                takenMany: "{count} Leitern abgenommen.",
                up: "Leiter hochsteigen",
                down: "Leiter hinuntersteigen",
                upPrompt: "<b>E</b> — Leiter hochsteigen",
                downPrompt: "<b>E</b> — Leiter hinuntersteigen",
                title: "Auf der Leiter",
                toEdge: "Sie reicht bis zur Kante.",
                rockGoesOn: "Hier endet die Leiter, der Fels geht weiter.",
                tooShort: "Oben endet sie, bevor der Fels zu Ende ist.",
                add: "Nächste Leiter ansetzen",
                onlyTop: "Erst ganz oben auf der Leiter.",
                stacks: "Sie steht dann auf dieser hier (du hast {count}).",
                stackNoHold: "Hier findet sie keinen Halt.",
                needOne: "Dafür brauchst du noch eine Leiter (3 Holz, 4 Äste, 2 Seile).",
                added: "Die nächste Leiter steht. Weiter hinauf mit W.",
                slideDesc: "An den Holmen hinunter bis zum Boden.",
                stay: "Auf der Leiter bleiben.",
                ridePrompt: "<b>W</b>/<b>S</b> — auf der Leiter hinauf und hinunter · <b>E</b> — hinunterrutschen",
                endPrompt: "Hier endet die Leiter. <b>G</b> — nächste Leiter ansetzen oder weiterklettern · <b>S</b> — hinunter"
            },
            rope: {
                climb: "Am Seil hochklettern",
                put: "Das Seil hängt bis zum Boden. Hinunter gleitest du mit G, und hinauf geht es ab jetzt viel schneller.",
                taken: "Seil gelöst.",
                gone: "Der Baum steht nicht mehr — du hast dein Seil wieder.",
                tie: "Seil festbinden",
                tieDesc: "Es hängt dann bis zum Boden: schnell hinauf und noch schneller wieder hinunter.",
                need: "Dafür brauchst du ein Seil (4 Grasbüschel oder 3 Schilf, Taste B, Versorgung).",
                onlyCrown: "Erst oben in der Krone.",
                untie: "Seil lösen",
                untieDesc: "Du nimmst das Seil wieder mit und kletterst am Stamm hinunter.",
                onlyKnot: "Erst oben in der Krone, beim Knoten.",
                slideDesc: "Schnell am Seil hinuntergleiten. Langsam hinunterklettern geht mit S oder dem Joystick nach unten."
            }
        },
        fixtures: {
            sungate: {
                name: "Das Tor der drei Sonnen",
                missing: "Drei runde Vertiefungen, so groß wie Teller. Du hast {found} von {all} Sonnenscheiben.",
                opens: "Die Scheiben rasten ein. Das Tor versinkt knirschend im Boden!"
            },
            firegate: {
                name: "Das Tor des Feuers",
                bowls: {
                    snake: "Feuerschale der Schlange",
                    bird: "Feuerschale des Vogels",
                    jaguar: "Feuerschale des Jaguars"
                },
                shut: "Eine Sonne aus Flammen, darunter drei Tiere. Das Tor rührt sich nicht. Drei Feuerschalen stehen in der Halle, alle kalt.",
                noFire: "Hier liegt noch alte Kohle. Zum Anzünden brauchst du Feuer in der Hand (Taste T).",
                lit: "Das Feuer lodert auf und brennt ruhig weiter.",
                wrong: "Ein kalter Luftzug, und alle Feuer gehen aus. Die Reihenfolge stimmt nicht. Vielleicht verrät oben im Schrein ein Bild mehr.",
                wrongKnown: "Ein kalter Luftzug, und alle Feuer gehen aus. Die Reihenfolge stimmt nicht. Sieh dir die Bildtafel der drei Tiere noch einmal im Logbuch an.",
                opens: "Alle drei Feuer brennen. Der Boden bebt, und das Tor versinkt. Dahinter glüht es rot!"
            },
            minefall: {
                name: "Eingestürzter Stollen",
                takePick: "Hier ist der Stollen eingestürzt. Nimm die Spitzhacke in die Hand (Taste Q oder Inventar) und räume den Weg frei.",
                noPick: "Hier ist der Stollen eingestürzt. Mit einer Spitzhacke kämst du durch. Vielleicht liegt in der Schmiede der Siedlung noch eine.",
                progress: "+1 Stein — noch {left} {left|Schlag|Schläge}, dann ist der Stollen frei.",
                opens: "Der letzte Brocken rollt weg. Der Stollen ist frei, kalte Luft zieht heraus!"
            },
            lorry: {
                enter: "<b>E</b> — in die Lore steigen",
                sitting: "Du sitzt in der Lore. Vorwärts und rückwärts lassen sie rollen, E steigt aus."
            }
        },
        goals: {
            food: {
                text: "Sammle Essen (Kokosnüsse, Äpfel und Beeren)"
            },
            timber: {
                text: "Sammle Holz und Stein — Axt (Taste 1) fällt Bäume, Hammer (Taste 3) zertrümmert Felsen in den Steinfeldern"
            },
            campfire: {
                text: "Baue ein Lagerfeuer (5 Holz, 3 Stein)"
            },
            planting: {
                text: "Grabe mit der Schaufel (Taste 2) ein Loch und pflanze eine Frucht"
            },
            vessel: {
                text: "Bastle ein Trinkgefäß aus einer Kokosnuss (Taste B)"
            },
            glue: {
                text: "Stelle Birkenkleber her: Messer (Taste B) für Birkenrinde, Lehm beim Graben nahe Fluss oder See, Tongefäß formen, am Lagerfeuer ausschmelzen"
            },
            torch: {
                text: "Mache Fackeln aus Birkenkleber und Holz (1 Birkenkleber + 1 Holz = 2 Fackeln, Taste B, Versorgung) und zünde eine mit T an"
            },
            bread: {
                text: "Ernte Getreide mit der Sense, mahle Mehl (Taste B, Versorgung) und backe am Lagerfeuer ein Brot"
            },
            seafood: {
                text: "Fange einen Fisch mit der Angel (4 Holz, Taste B) oder sammle Krebs, Seestern und Muschel am Strand — tauchen geht mit C"
            },
            forage: {
                text: "Pflücke Blumen auf der Wiese oder Schwammerl im dichten Wald — Vorsicht vor dem giftigen Fliegenpilz"
            },
            well: {
                text: "Grabe einen Brunnen (12 Stein, 1 Seil, Hammer und Schaufel nötig)"
            },
            bricks: {
                text: "Baue einen Schmelzofen (10 Stein, 2 Lehm, Hammer nötig) und brenne Ziegel aus Lehm mit Holz, Holzkohle oder Kohle — Baustoff für Stein-Fundamente und -Wände"
            },
            metal: {
                text: "Baue eine Köhlerei und eine Schmiede: Holzkohle aus Holz, dann Eisenerz und Kupfererz zu Barren schmelzen und Metallteile schmieden"
            },
            smoking: {
                text: "Baue einen Räucherofen (6 Stein, 6 Holz, 3 Lehm, Hammer nötig) und räuchere Fisch, Fleisch oder Krebse über Holz- oder Holzkohlerauch — geräuchert macht deutlich satter und hält als Vorrat im Schrank"
            },
            salting: {
                text: "Flechte eine Fischreuse (4 Äste, 4 Schilf — Taste B, Versorgung), lege sie im Flachwasser aus und leere sie später mit F; baue nahe am Meer eine Salzsiedepfanne (6 Stein, 4 Lehm, 2 Holz) und siede Salz, um Fisch und Fleisch zu salzen"
            },
            field: {
                text: "Lege ein Feld an: Hacke mit Q wählen, mit Linksklick umackern, Körner säen und reifes Getreide mit der Sense (Q) ernten"
            },
            house: {
                text: "Baue dein eigenes Haus aus Bauteilen: Fundament, Wände und ein Dach (Hammer nötig, Taste B, Bauen)"
            },
            night: {
                text: "Überlebe die Nacht — schlafe im Bett oder auf der Matte, am besten unter deinem Dach",
                kicker: "Erste Nacht überlebt",
                title: "Du hast es <span class=\"accent\">geschafft!</span>",
                story: "Feuer, ein Dach über dem Kopf, voller Bauch — und die Insel ist so groß, dass du noch lange nicht alles gesehen hast. Du bist kein Schiffbrüchiger mehr, du bist Inselbewohner. Vielleicht kommt irgendwann ein Schiff. Vielleicht bleibst du auch einfach.",
                missing: {
                    campfire: "Du hast die Nacht überlebt! Baue noch ein Lagerfeuer.",
                    house: "Du hast die Nacht überlebt! Baue noch ein Haus mit Dach."
                }
            },
            ore: {
                text: "Baue mit dem Hammer (3) an einer steilen Felswand Felsen ab — selten gibt es Kohle, Erze oder sogar Gold"
            },
            hunt: {
                text: "Schleiche dich geduckt (C) an und jage mit Speer (8) oder Bogen (7) einen Hirsch, ein Wildschwein oder einen Leguan; zerlege die Beute mit dem Messer und brate das Fleisch am Lagerfeuer"
            },
            dish: {
                text: "Grille am Lagerfeuer einen Fang am Stock oder brate ihn in der Pfanne — aus Fisch, Fleisch und Steinpilz wird die Inselpfanne"
            },
            sights: {
                text: "Erkunde die Insel: See, Berge, Vulkan, Leuchtturm …"
            },
            story: {
                text: "Finde heraus, was hier geschah: Suche Fundstücke in Höhlen, Ruinen und verlassenen Orten"
            }
        },
        milestones: {
            ownHouse: {
                text: "Eigenes Haus gebaut"
            },
            fishTrap: {
                text: "Fischreuse ausgelegt"
            },
            night: {
                text: "Erste Nacht überlebt"
            },
            horses: {
                text: "Wildpferde gesehen"
            },
            diplodocus: {
                text: "Einen Diplodocus gesehen"
            },
            appleShake: {
                text: "Apfelbaum geschüttelt"
            },
            appleCrown: {
                text: "Äpfel in der Krone geerntet"
            },
            frog: {
                text: "Ersten Frosch gefangen"
            },
            hunt: {
                text: "Erstes Tier erlegt"
            },
            giant: {
                text: "Riesenbaum mit der Bandsäge gefällt"
            }
        },
        relics: {
            hook: {
                title: "Angelhaken aus Muschel",
                text: "Fein geschliffen aus einer großen Muschel. Wer hier oben im Kliff wohnte, holte sein Essen aus dem Meer tief unten."
            },
            figure: {
                title: "Tonfigur",
                text: "Eine kleine Gestalt mit ausgebreiteten Armen und einer Sonne auf der Brust. Der Daumenabdruck des Töpfers ist noch im Ton zu sehen."
            },
            voyage: {
                title: "Wandbild der großen Fahrt",
                text: "Boote mit vielen Menschen, darüber die Sonne. Die Boote fahren nicht zur Insel her, sondern von ihr weg. Warum ist das Volk der Sonne fortgegangen?"
            },
            knots: {
                title: "Knotenschnüre",
                text: "Bunte Schnüre mit Hunderten von Knoten: So hat das Volk der Sonne gezählt und erzählt. Am Ende hängt eine Schnur ganz ohne Knoten."
            },
            jar: {
                title: "Versiegelter Krug",
                text: "Im Krug liegen verkohlte Maiskörner. Auf dem Siegel sind drei Scheiben und eine Tür eingeritzt."
            },
            disc1: {
                title: "Sonnenscheibe des Morgens",
                text: "Eine schwere goldene Scheibe mit einer aufgehenden Sonne. Am Rand sind Kerben, als würde sie genau in eine runde Vertiefung passen."
            },
            lost: {
                title: "Zettel eines Verirrten",
                text: "„Fackel aus. Ich höre Wasser tropfen und zähle die Schritte. Wer das findet: Der Schatz ist echt. Der Tempel macht nur mit allen drei Scheiben auf. — J. Brandt, Zimmermann der Morgenstern“"
            },
            disc2: {
                title: "Sonnenscheibe des Mittags",
                text: "Auf dieser Scheibe steht die Sonne ganz oben. Sie lag auf dem Grab eines Menschen, der sehr wichtig gewesen sein muss."
            },
            mountain: {
                title: "Wandbild vom Feuerberg",
                text: "Der Berg spuckt Feuer, ein roter Strom läuft herab, und die Menschen heben die Arme. Neben ihnen wartet ein Boot. Das ist also passiert."
            },
            bowl: {
                title: "Opferschale",
                text: "Am Wasser unter der Erde haben sie Blumen und Früchte abgelegt. In der Schale kleben noch Samen."
            },
            minebook: {
                title: "Grubenbuch",
                text: "„14. März 1792. Wieder nur taubes Gestein. Kapitän Harms will tiefer graben, die Männer wollen heim. Nachts knackt das Holz. Brandt sagt, der Berg mag uns nicht.“"
            },
            lamp: {
                title: "Grubenlampe",
                text: "Eine Öllampe aus Messing, eingeritzt sind die Buchstaben J. B. und das Schiff „Morgenstern“. Der Docht ist trocken."
            },
            warning: {
                title: "Warnschild am Stollen",
                text: "„BETRETEN VERBOTEN! Hinterer Gang eingestürzt am 2. Mai 1792. Gott sei ihnen gnädig.“"
            },
            calendar: {
                title: "Bildsäule der drei Sonnen",
                text: "Drei Sonnen nebeneinander: eine geht auf, eine steht hoch, eine geht unter. Darunter ein Tor. Morgen, Mittag, Abend – zusammen öffnen sie es."
            },
            mask: {
                title: "Goldmaske des Sonnenkönigs",
                text: "Hinter dem Tor lag sie die ganze Zeit. Innen steht in Bildzeichen: „Wir gehen über das Meer, wenn der Berg spricht. Wer nach uns kommt, soll die Insel achten.“"
            },
            disc3: {
                title: "Sonnenscheibe des Abends",
                text: "Eine untergehende Sonne über dem Meer. Hier oben haben sie jeden Abend gewartet, bis das Licht verschwand."
            },
            spear: {
                title: "Klinge aus Vulkanglas",
                text: "Schwarz, glatt und schärfer als jedes Messer. Der Wächter hat sie wohl beim Aufbruch vergessen."
            },
            diary: {
                title: "Tagebuch der Fischer",
                text: "„Die Netze bleiben leer, und im Riff ziehen die Haie immer engere Kreise. Morgen fahren wir alle zu den Verwandten auf die Nachbarinsel. Großmutter sagt den Pfählen Lebewohl.“"
            },
            toy: {
                title: "Spielzeugboot",
                text: "Ein kleines Auslegerboot, aus einem Stück geschnitzt. Am Bug ist ein lachendes Gesicht."
            },
            logbook: {
                title: "Logbuch der Morgenstern",
                text: "„9. November 1791. Sturm aus Südwest, das Ruder ist gebrochen. Voraus ein hohes Kliff mit Fenstern darin. Fenster! Gott steh uns bei. — Harms, Kapitän“"
            },
            bell: {
                title: "Schiffsglocke",
                text: "Grün angelaufen, aber sie klingt noch. Am Rand steht: „MORGENSTERN – HAMBURG 1784“."
            },
            pickaxe: {
                title: "Spitzhacke",
                text: "Der Schmied hat sie frisch geschärft und dann liegen lassen. Damit kommst du an Erzadern und durch Geröll: nimm sie in die Hand (Taste Q oder Inventar) und schlag mit Linksklick zu."
            },
            carbide: {
                title: "Karbidlampe",
                text: "Eine Grubenlampe aus Messing, daneben eine volle Dose Karbid. Sie leuchtet heller als jede Fackel und brennt nicht ab. Mit T zündest du sie an."
            },
            payroll: {
                title: "Lohnbuch der Grube St. Barbara",
                text: "„1889: 12 Mann. 1893: 41 Mann. 1896: 38 Mann, davon 4 ohne Lohn, da verstorben.“ Die letzte Seite ist leer bis auf einen Satz: „Alle ausbezahlt. 3. Oktober 1897.“"
            },
            mineplan: {
                title: "Grubenriss",
                text: "Eine Zeichnung der Stollen: links der Pferdestall und die ersoffene Sohle, rechts der Abbau. Hinter dem Bruch im Hauptstollen steht mit rotem Stift: „Silberhöhle – nicht melden!“"
            },
            letter: {
                title: "Brief an Theres",
                text: "„Liebe Theres, das Schiff kommt erst im Herbst. Wir haben ein altes Loch angebohrt, da lagen Bretter mit deutscher Schrift drin, hundert Jahre alt! Einer hieß Brandt. Der Steiger sagt, wir sollen den Mund halten. Dein Josef“"
            },
            harmonica: {
                title: "Mundharmonika",
                text: "Verbeult, aber zwei Töne gehen noch. In den Deckel hat jemand geritzt: „Sonntags für alle“."
            },
            doll: {
                title: "Stoffpuppe",
                text: "Aus Fördergurt und Putzlappen genäht. Es haben also auch Kinder hier gelebt."
            },
            graves: {
                title: "Vier Kreuze am Hang",
                text: "„Hier ruhen Anton, Josef, Mirko und der kleine Luis. Glück auf, der Berg hat sie behalten. 19. September 1897.“"
            },
            ponies: {
                title: "Namen im Pferdestall",
                text: "Über den Krippen stehen mit Kreide „Lotte“ und „Max“. Darunter Striche für jede Schicht. Bei Lotte steht zuletzt: „Darf wieder auf die Wiese.“"
            },
            silver: {
                title: "Tagebuch des Steigers",
                text: "„Hinter dem Hauptstollen ist der Berg hohl. Kristalle, groß wie ein Mann, und an der Wand eine Sonne, viel älter als alles von uns. Als wir sie anfassten, hat der Berg gebebt. Ich habe den Gang selbst zugesprengt. Wer das liest: Lass sie in Ruhe.“"
            },
            beasts: {
                title: "Bildtafel der drei Tiere",
                text: "Drei Tiere, von links nach rechts. Zuerst weckt die Schlange die Glut in der Erde. Dann ruft der Vogel den Wind herbei. Zuletzt schlägt der Jaguar die Augen auf, und der Berg öffnet sein Herz."
            },
            mirror: {
                title: "Spiegel aus Vulkanglas",
                text: "Schwarz und glatt wie ein See bei Nacht. Damit haben die Priester den Rauch über dem Krater beobachtet, ohne sich zum Berg umzudrehen. Das galt als unhöflich."
            },
            sandals: {
                title: "Zwei Sandalen",
                text: "Ordentlich nebeneinandergestellt, neben der Schlafbank. Wer hier wohnte, ist barfuß losgelaufen."
            },
            tally: {
                title: "Schnur der ruhigen Tage",
                text: "Ein Knoten für jeden Tag, an dem der Berg schlief. Tausende, immer im gleichen Abstand. Die letzten drei sind hastig geknüpft, und der letzte ist nicht zugezogen."
            },
            spring: {
                title: "Bank an der warmen Quelle",
                text: "In den Stein sind Hände geritzt, große und ganz kleine. Hier haben sie sich gewaschen und gewärmt, bevor sie zum Feuer gingen."
            },
            heart: {
                title: "Herz des Feuerbergs",
                text: "Ein Stein aus Vulkanglas, in dem noch Glut lebt. Er ist warm, aber er verbrennt dich nicht. Solange du ihn trägst, frierst du nachts nicht mehr."
            },
            farewell: {
                title: "Tafel der letzten Priesterin",
                text: "Eine Frau steht allein vor dem Berg, die Boote sind schon klein am Horizont. Unter ihr drei Zeichen: „Ich bleibe. Ich singe ihm vor. Fahrt, solange er zuhört.“"
            },
            wayman: {
                title: "Der steinerne Wegweiser",
                text: "Die Figur streckt den Arm aus und zeigt mit dem Finger in die Ferne. Auf dem Sockel sind Fußspuren eingeritzt, eine hinter der anderen. Wer ihr folgt, kommt wohl zu einem Tempel."
            },
            bighead: {
                title: "Der schlafende Riese",
                text: "Ein Kopf, größer als ein Mensch, halb in der Erde versunken. Auf der Stirn trägt er die Sonne. Die Wurzeln halten ihn fest, als wollte der Wald ihn behalten."
            },
            sunstone: {
                title: "Der Sonnenstein",
                text: "Zwölf Kerben laufen um den runden Stein, eine für jeden Monat. In der Mulde in der Mitte steht Regenwasser, und mittags spiegelt sich darin die Sonne."
            },
            fallenking: {
                title: "Der gestürzte König",
                text: "Die Füße stehen noch auf dem Sockel, der Rest liegt im Laub. An den Knöcheln sind Spuren von Meißeln. Die Figur ist nicht umgefallen, jemand hat sie gestürzt."
            },
            earthsnake: {
                title: "Die Schlange unter der Erde",
                text: "Sie taucht aus dem Boden auf und wieder hinein. Zwischen den Zähnen steckt eine alte Blume aus Ton. Die Menschen der Sonne haben ihr offenbar Geschenke gebracht."
            },
            albatros: {
                title: "Namensbrett der Albatros",
                text: "Jemand hat das Brett aufgestellt, damit man es vom Meer aus sieht. Draußen liegt das Schiff gekentert am Felsen. Der Wind singt noch in den Masten."
            },
            campnote: {
                title: "Zettel im Lager",
                text: "„12. Mai 1903. Drei Nächte gewartet, kein Segel. Wir sind zu viert und gehen die Küste entlang nach Norden, zum Leuchtturm. Wer nach uns kommt: Nehmt euch, was ihr braucht. — Lene Petersen, Köchin“"
            },
            lifeboat: {
                title: "Rettungsboot Nummer 2",
                text: "Kieloben und mit einem Loch im Rumpf. Innen sind vier Striche eingeritzt und dahinter ein Wort: „Alle.“"
            },
            balloon: {
                title: "Der Korb der Aurora",
                text: "Er pendelt an seinen Seilen, der kleine Ofen ist kalt. Die Eiche hat den Ballon aufgefangen wie eine Hand. Aus dem Korb hängt noch eine Decke, und innen klebt ein Zettel: „Bitte nicht füttern.“"
            },
            flightlog: {
                title: "Fahrtenbuch der Ida Wolff",
                text: "„3. August 1902. Von oben ist die Insel wunderschön: im Westen ein Kliff voller Fenster, im Norden ein Leuchtturm, und am Vulkan schaut ein Gesicht aus dem Berg! Dann kam die Bö. Bin heil unten, der Ballon nicht. Den Blick hätte ich trotzdem nicht verpassen wollen.“"
            },
            "s-cliff": {
                title: "Vorratskrug"
            },
            "s-mine": {
                title: "Werkzeugkiste"
            },
            "s-pool": {
                title: "Alter Krug"
            },
            "s-crack": {
                title: "Kiste eines Schatzsuchers"
            },
            "s-ship": {
                title: "Kiste im Laderaum"
            },
            "s-deck": {
                title: "Kiste des Zimmermanns"
            },
            "s-village": {
                title: "Vorratskrug der Fischer"
            },
            "s-fort": {
                title: "Krug der Wächter"
            },
            "s-smith": {
                title: "Kiste des Maschinisten"
            },
            "s-miner": {
                title: "Proviantkiste"
            },
            "s-powder": {
                title: "Kiste im Pulverhaus"
            },
            "s-stope": {
                title: "Kiste der Hauer"
            },
            "s-deep": {
                title: "Truhe in der tiefen Kammer"
            },
            "s-shrine": {
                title: "Krug mit Opfergaben"
            },
            "s-priest": {
                title: "Vorratskrug der Priester"
            },
            "s-ember": {
                title: "Krug mit gelbem Pulver"
            },
            "s-fire": {
                title: "Truhe hinter dem Feuer"
            },
            "s-hut": {
                title: "Krug in der Waldruine"
            },
            "s-pillar": {
                title: "Krug zwischen den Säulen"
            },
            "s-galley": {
                title: "Truhe der Köchin"
            },
            "s-carpenter": {
                title: "Truhe des Schiffszimmermanns"
            },
            "s-cargo": {
                title: "Frachtkiste"
            },
            "s-lamps": {
                title: "Kiste aus dem Laderaum"
            },
            "s-tide1": {
                title: "Angespülte Kiste"
            },
            "s-tide2": {
                title: "Angespülte Kiste"
            },
            "s-pilot": {
                title: "Reisetruhe der Ballonfahrerin"
            },
            "s-ballast": {
                title: "Werkzeugkiste der Aurora"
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
            fuelMissing: "Dafür brauchst du Brennstoff: {fuel}."
        },
        decimal: ",",
        smallNames: false,
        locale: "de-AT",
        ui: {
            actionMenu: {
                missingMaterialsCost: "Dir fehlt Material: {cost}.",
                shakeTree: "Baum schütteln",
                shakeTrunkFewApples: "Den Stamm schütteln: ein paar Äpfel fallen herunter, jedes Mal weniger. Alle bekommst du vom Boden nie (noch {left} Äpfel oben). Kostet etwas Ausdauer.",
                applesLeftLeftThey: "Die restlichen {left} Äpfel sitzen zu fest zum Schütteln — die erntest du oben in der Krone.",
                noApplesLeftUp: "Keine Äpfel mehr oben — sie wachsen über die nächsten Tage nach.",
                tooExhausted: "Dafür bist du zu erschöpft.",
                upTrunkIntoCrown: "Den Stamm hinauf bis in die Krone und oben mit E alle übrigen Äpfel ernten. Kostet Ausdauer.",
                upTrunkIntoCrownCosts: "Den Stamm hinauf bis in die Krone. Kostet Ausdauer.",
                cutBirchBark: "Birkenrinde schneiden",
                needKnife1Wood: "Dafür brauchst du ein Messer (1 Holz, 1 Stein — Taste B).",
                birchHasBeenStripped: "Diese Birke ist abgeschält — die Rinde wächst in wenigen Tagen nach.",
                peelOffStripBark: "Mit dem Messer einen Streifen Rinde lösen (noch {strips} {strips|Streifen|Streifen}). Kostet Ausdauer.",
                needAxeKey: "Dafür brauchst du eine Axt (Taste B).",
                ancientGiantTooThickAxe: "Dieser uralte Riese ist zu dick für Axt, Säge und Machete. Stelle eine Bandsäge her (3 Holz, 2 Äste, 2 Eisenerz).",
                chooseHowLongNext: "Dauer im nächsten Schritt wählen.",
                listYieldServingsHunger: "{list} für {yield} Portionen · Hunger +{hunger}.",
                listHungerHunger: "{list} · Hunger +{hunger}.",
                safeAlmostEffortless: "Sicher und fast ohne Anstrengung.",
                climbVines: "An den Ranken klettern",
                climbRockFace: "Felswand hochklettern",
                vinesHoldWellAlso: "Die Ranken halten gut. Geht auch von selbst: einfach gegen die Wand drücken.",
                gripSmootherSlowerClimb: "Hier: {grip}. Je glatter, desto langsamer und desto eher rutschst du ab. Geht auch von selbst: einfach gegen die Wand drücken.",
                openUpCollapsedTunnel: "Mit der Spitzhacke den eingestürzten Stollen öffnen.",
                breakOreOutVein: "Mit der Spitzhacke Erz aus der Ader schlagen.",
                takeTool: "{tool} nehmen",
                noOtherMode: "Umschalten lässt sich nur, was mehrere Arbeiten kann: die Schaufel und der Hammer.",
                nothingChooseRightNow: "Hier gibt es gerade nichts auszuwählen.",
                campfire: "Am Lagerfeuer",
                chooseAction: "Aktion wählen",
                whatWouldLikeDo: "Was möchtest du tun?",
                cancel: "Abbrechen",
                noneTheseAfterAll: "Doch nichts davon.",
                fillPit: "Grube zuschütten",
                needShovel: "Dafür brauchst du eine Schaufel.",
                tooExhaustedFillGet: "Du bist zu erschöpft zum Zuschütten — ruhe dich aus.",
                fillShovelCarefulWater: "Mit der Schaufel zuschütten. Achtung: Das Wasserloch und sein Wasser sind dann weg — eine braune Erdfläche bleibt. Kostet Ausdauer.",
                fillShovelPatchBrown: "Mit der Schaufel zuschütten. Eine braune Erdfläche bleibt, wo das Loch war. Kostet Ausdauer.",
                waterHole: "Wasserloch",
                waterLevelDecimalMost: "Wasserstand: {decimal} von {most} Schluck. Es füllt sich langsam wieder — ein Brunnen gibt mehr her.",
                drink: "Trinken",
                almostEmptyWaitUntil: "Fast leer — warte, bis es sich wieder füllt.",
                notThirsty: "Du bist nicht durstig.",
                takeSipFreshWater: "Einen Schluck frisches Wasser trinken.",
                fillDrinkingVessel: "Trinkgefäß füllen",
                dontHaveDrinkingVessel: "Du hast noch kein Trinkgefäß (aus 1 Kokosnuss, Taste B).",
                drinkingVesselAlreadyFull: "Dein Trinkgefäß ist schon voll (3/3).",
                fillVesselMuchWater: "So viel Wasser ins Gefäß füllen, wie da ist.",
                hole: "Loch",
                depthLevelDepthMost: "Tiefe: Stufe {depth} von {most}. Was möchtest du mit dem Loch tun?",
                plantFruitFillHole: "Frucht einsetzen und zugraben",
                noneFirstGatherApples: "Keine dabei — sammle zuerst Äpfel, anderes Obst oder Nüsse von einem Baum.",
                noneFirstPickBerries: "Keine dabei — sammle zuerst Beeren von einem Strauch.",
                noneFirstGatherCoconuts: "Keine dabei — sammle zuerst Kokosnüsse unter einer Palme.",
                palmOnlyGrowsBeach: "Eine Palme wächst nur am Strand, nicht hier.",
                growsIntoOwnTree: "Wächst zum {treeLabel}: trägt nach {days} Tagen {plural}.",
                growsIntoBerryBush: "Wächst zum Beerenstrauch: Beeren nach 2 Tagen.",
                growsIntoPalmBeach: "Wächst zur Palme am Strand: Kokosnüsse nach 6 Tagen.",
                plantLabelPlantFill: "{plantLabel} einsetzen und zugraben ({count} dabei)",
                digWater: "Nach Wasser graben",
                beachWaterTurnsSalty: "Am Strand wird das Wasser salzig und nicht trinkbar.",
                dampDeepSoilGood: "Feuchter, tiefer Boden — gute Aussichten auf Grundwasser.",
                groundMightYieldWater: "Der Boden könnte Wasser hergeben.",
                dryHighGroundPoor: "Trockener oder hoher Boden — schlechte Aussichten.",
                tooExhaustedDigGet: "Du bist zu erschöpft zum Graben — ruhe dich aus.",
                hintCostsStamina: "{hint} Kostet Ausdauer.",
                leaveWaterHole: "Das Wasserloch lassen, wie es ist.",
                leaveHole: "Das Loch lassen, wie es ist."
            },
            appleHarvest: {
                appleTree: "Dein Apfelbaum",
                applesLeftLeftThey: "Die restlichen {left} Äpfel sitzen zu fest — klettere hinauf und ernte sie oben in der Krone mit E.",
                noApplesLeftTree: "Keine Äpfel mehr an diesem Baum — sie wachsen über die nächsten Tage nach.",
                exhaustedRestSitDown: "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).",
                noAppleFallsRest: "Kein Apfel fällt — die restlichen sitzen zu fest. Klettere hinauf und ernte sie oben in der Krone mit E.",
                countCountDownPick: "{count} {count|Apfel fällt|Äpfel fallen} herunter — hebe {count|ihn|sie} vom Boden auf.",
                remainingRestHangToo: "Die restlichen {rest} sitzen zu fest zum Schütteln; für die musst du hinaufklettern.",
                applesStillHangingUp: "Noch {rest} Äpfel hängen oben.",
                countApplesPickedAll: "+{count} Äpfel — alle übrigen aus der Krone gepflückt! Sie wachsen über die nächsten Tage nach."
            },
            buildMenu: {
                plusFuel: "dazu {fuel}",
                tools: "Werkzeuge",
                whatHaveHangsBelt: "Steckt am Gürtel, was du hast. Ersatz stellst du hier her.",
                parts: "Bauen",
                piecePieceEverythingSnaps: "Stück für Stück: Alles rastet am ersten Fundament ein.",
                furniture: "Möbel",
                pickSpotOutsideAfterward: "Den Platz suchst du danach draußen aus.",
                supplies: "Versorgung",
                fireFurnacesEverythingMade: "Feuer, Öfen und alles, was daraus entsteht.",
                hand: "in der Hand",
                belt: "am Gürtel",
                progress: "in Arbeit",
                craftTimeSecondsWork: "{craftTime} Sekunden Arbeit",
                alreadyHand: "Schon in der Hand",
                takeHand: "In die Hand nehmen",
                progress2: "In Arbeit",
                make: "Herstellen",
                drinkingVessel: "Trinkgefäß",
                water3Sips: "{water} von 3 Schluck",
                madeCoconutFillRiver: "Aus einer Kokosnuss gebastelt. An Fluss, See oder Brunnen füllen, unterwegs daraus trinken (Taste R).",
                noToolsNeeded: "ohne Werkzeug",
                vesselCraftTimeSeconds: "{vesselCraftTime} Sekunden Arbeit",
                fillDrink: "Füllen oder trinken",
                fuelNeededFuel: "Brennstoff nötig: {fuel}",
                cost: "oder {cost}",
                queuedQueue: "{queued}× in der Warteschlange",
                haveHave: "{have} dabei",
                underConstruction: "im Bau",
                builtBuilt: "steht {built}×",
                buildTimeSecondsBuild: "{buildTime} Sekunden Bauzeit",
                toolsNeededList: "{list} nötig",
                chooseSpot: "Platz aussuchen",
                timeSecondsBuild: "{time} Sekunden Bauzeit",
                outsideLookPlaceWhere: "Schau draußen dorthin, wo es hin soll. Grün passt, Rot geht nicht.",
                haveHave2: "habe {have}"
            },
            buildNotice: {
                buildNumberGetFull: "Build {number} · {two}.{two2}.{getFullYear} {two3}:{two4}"
            },
            buildPlacing: {
                alreadyBuildingLabelLarge: "Es wird schon gebaut: {label}. Große Bauten gehen nur einzeln — warte, bis die Baustelle fertig ist, oder brich sie links ab.",
                toolCost: "{tool} ({cost})",
                oneStillNeedList: "Für {one} brauchst du noch: {list}. Stelle die Werkzeuge im Reiter „Werkzeuge“ her.",
                stillMissingMaterialsLabel: "Dir fehlt noch Material für {label} ({cost}).",
                oneLongSideBed: "Neben dem Bett muss eine Längsseite zum Aussteigen frei bleiben.",
                notEnoughRoomFloor: "Hier ist zu wenig Platz auf dem Boden. Ein Bett braucht zwei Felder.",
                wontWorkFindMore: "Hier geht es nicht — suche dir einen ebeneren Platz an Land, ohne Kliffwand und ohne Bäume im Weg.",
                constructionStartedLabelBuild: "Baustelle begonnen: {label} ({buildTime} Sekunden). Fortschritt links über dem Werkzeuggürtel — abbrechen geht dort auch."
            },
            buildingGrid: {
                branchesReeds: "Äste und Schilf",
                branches: "Äste",
                planks: "Bretter",
                stoneBrick: "Stein und Ziegel",
                stone: "Stein",
                somethingAlreadyStanding: "Hier steht schon etwas.",
                needsFoundationFirst: "Braucht zuerst ein Fundament.",
                needsFoundationFloorUnderneath: "Braucht ein Fundament oder einen Boden darunter.",
                needsLoadBearingWall: "Braucht eine tragende Wand darunter, höchstens ein Feld entfernt.",
                doorNeedsDoorFrame: "Eine Tür braucht einen Türrahmen.",
                gableBelongsUnderOpen: "Ein Giebel gehört unter die offene Seite eines Dachs.",
                stepsLeadUpFoundation: "Stufen führen von außen an ein Fundament.",
                squareAboveStairsMust: "Über der Treppe muss das Feld offen bleiben.",
                alreadyCeilingAboveStairs: "Über der Treppe ist schon eine Decke.",
                alreadyStepsWay: "Hier sind schon Stufen im Weg.",
                cantGoAnyHigher: "Höher geht es nicht.",
                groundHigherThanFoundation: "Der Boden ist hier höher als dein Fundament.",
                tooSteepFoundation: "Zu steil für ein Fundament.",
                dropTooDeep: "Hier geht es zu tief hinunter.",
                waterTooDeep: "Das Wasser ist hier zu tief."
            },
            buildingMode: {
                standingWay: "Du stehst im Weg.",
                tooCloseOtherBuilding: "Zu nah an deinem anderen Bauwerk."
            },
            climbing: {
                vines: "Ranken",
                mossCracks: "Moos und Risse",
                rockGoodGrip: "griffiger Fels",
                smoothRock: "glatter Fels",
                mirrorSmoothRock: "spiegelglatter Fels"
            },
            core: {
                spring: "Frühling",
                summer: "Sommer",
                fall: "Herbst",
                winter: "Winter",
                sleep: { evening: "Bis zum Abend", morning: "Bis zum Morgen", noon: "Bis zum Mittag", hours3: "3 Stunden", hours8: "8 Stunden", hours12: "12 Stunden" },
                planted: {
                    apple: { fruit: "Apfel", tree: "Apfelbaum", own: "Dein Apfelbaum" },
                    pear: { fruit: "Birne", tree: "Birnbaum", own: "Dein Birnbaum" },
                    plum: { fruit: "Pflaume", tree: "Pflaumenbaum", own: "Dein Pflaumenbaum" },
                    cherry: { fruit: "Kirsche", tree: "Kirschbaum", own: "Dein Kirschbaum" },
                    orange: { fruit: "Orange", tree: "Orangenbaum", own: "Dein Orangenbaum" },
                    walnut: { fruit: "Walnuss", tree: "Walnussbaum", own: "Dein Walnussbaum" },
                    chestnut: { fruit: "Kastanie", tree: "Kastanienbaum", own: "Dein Kastanienbaum" },
                    hazelnut: { fruit: "Haselnuss", tree: "Haselstrauch", own: "Dein Haselstrauch" },
                    berry: { fruit: "Beeren", tree: "Beerenstrauch", own: "Dein Beerenstrauch" },
                    coconut: { fruit: "Kokosnuss", tree: "Palme", own: "Deine Palme" }
                },
                dayDaySeason: "Tag {day} · {season}",
                all: "Alle",
                food: "Nahrung",
                materials: "Materialien",
                tools: "Werkzeuge",
                buildingMaterials: "Baustoffe",
                other: "Sonstiges"
            },
            crafting: {
                drinkingVessel: "Trinkgefäß",
                labelAlreadyQueueLeft: "{label} ist schon in der Warteschlange links.",
                missingMaterialsLabelCosts: "Dir fehlt Material: {label} kostet {cost}.",
                labelQueuedWillMade: "{label} eingereiht — wird nach dem aktuellen Stück hergestellt.",
                labelMakingSeeProgress: "{label} wird hergestellt … Fortschritt links über dem Werkzeuggürtel.",
                drinkingVesselAlreadyQueue: "Das Trinkgefäß ist schon in der Warteschlange links.",
                drinkingVesselNeed1: "Für das Trinkgefäß brauchst du 1 Kokosnuss — ganz ohne Werkzeuge.",
                drinkingVesselQueuedWill: "Trinkgefäß eingereiht — wird nach dem aktuellen Stück gebastelt.",
                makingDrinkingVesselSee: "Trinkgefäß wird gebastelt … Fortschritt links über dem Werkzeuggürtel.",
                craftJobLabelCanceled: "{craftJobLabel} abgebrochen — Material zurückbekommen.",
                drinkingVesselFinishedFill: "Trinkgefäß fertig! Fülle es an Fluss, See oder Brunnen (Taste R).",
                labelFinishedWillEquipped: "{label} fertig! An Land wird das Werkzeug ausgerüstet. {desc}.",
                labelFinishedEquippedDesc: "{label} fertig und ausgerüstet! {desc}.",
                constructionCanceledLabelMaterials: "Bau abgebrochen: {label} — Material zurückbekommen.",
                queue: "<span>Warteschlange</span>",
                cancelCraftJobLabel: "{craftJobLabel} abbrechen",
                cancelMaterialsReturned: "Abbrechen (Material zurück)",
                buildingSite: "Baustelle",
                remainLeft: "noch {remain} s",
                buildingSiteReadyRemain: "Baustelle · noch {remain} s",
                cancelConstructionLabel: "Bau abbrechen: {label}",
                cancelConstructionMaterialsReturned: "Bau abbrechen (Material zurück)"
            },
            dialogDesk: {
                webGpuInTest: "WebGPU ist neu und noch im Test. Beim Umschalten wird gespeichert und das Spiel neu geladen.",
                roomWillClose: "Dein Raum wird dabei geschlossen.",
                automatic: "Automatisch",
                low: "Niedrig",
                medium: "Mittel",
                high: "Hoch",
                buildCraft: "Bauen & Herstellen",
                inventory: "Inventar",
                logbook: "Logbuch",
                railKeyKey: "{rail} (Taste {key})",
                activeRightNowQuality: "Gerade aktiv: {quality} (wird automatisch angepasst).",
                activeRightNowQualityFixed: "Gerade aktiv: {quality} (fest eingestellt).",
                webGpuDoesNot: "WebGPU geht in diesem Browser oder auf diesem Gerät nicht.",
                pressKey: "Taste drücken …",
                labelKeyLabel2: "{label}: Taste {key}. Antippen und neue Taste drücken.",
                nowPressNewKey: "Drücke jetzt die neue Taste für „{label}“ (Esc bricht ab).",
                quitGameSavesFirst: "„Spiel beenden“ speichert zuerst und bringt dich zurück ins Startmenü. Neu starten löscht den Spielstand und fragt vorher nach.",
                startMenuRestartDeletes: "Du bist im Startmenü. Neu starten löscht den Spielstand und fragt vorher nach.",
                graphicsQualityQualityCurrently: "Grafikqualität: {quality} (gerade {quality2}).",
                graphicsQualityQuality: "Grafikqualität: {quality}.",
                debugModeMapNow: "Debug-Modus an: Auf der Karte siehst du jetzt das Feld „Ort“, die Koordinaten an der Maus und alle Orte und Ruinen, auch die noch nicht entdeckten (rot geschrieben); F12 springt zum Kreuz.",
                debugModeOffPlace: "Debug-Modus aus: Das Feld „Ort“, die Koordinaten und die unentdeckten Orte sind wieder versteckt, F12 gehört dem Browser.",
                loadingIslandWebGpu: "Die Insel wird mit WebGPU geladen …",
                loadingIslandWebGl: "Die Insel wird mit WebGL geladen …",
                keyChangeCanceledNothing: "Belegen abgebrochen, nichts geändert.",
                keyReservedEscEnter: "Diese Taste ist fest belegt (Esc, Eingabe, Zahlen und F-Tasten gehen nicht). Nichts geändert.",
                labelNowLabel2: "„{label}“ liegt jetzt auf {key}.",
                labelGotOldKey: "„{label}“ hat dafür die alte Taste {key} bekommen.",
                asleepWakeUpFirst: "Du schläfst gerade — erst aufwachen, dann beenden.",
                gameSaved: "✓ Spielstand gespeichert",
                allKeysBackTheir: "Alle Tasten sind wieder auf Standard."
            },
            drinking: {
                drink: {
                    caveLake: "<b>E</b> — am Höhlensee trinken",
                    well: "<b>E</b> — am Brunnen trinken",
                    seep: "<b>E</b> — am Wasserloch trinken",
                    water: "<b>E</b> — im Wasser trinken",
                    trench: "<b>E</b> — am Graben trinken",
                    river: "<b>E</b> — am Fluss trinken",
                    lake: "<b>E</b> — am See trinken"
                },
                fill: {
                    caveLake: "<b>E</b> — Trinkgefäß am Höhlensee füllen",
                    well: "<b>E</b> — Trinkgefäß am Brunnen füllen",
                    seep: "<b>E</b> — Trinkgefäß am Wasserloch füllen",
                    water: "<b>E</b> — Trinkgefäß im Wasser füllen",
                    trench: "<b>E</b> — Trinkgefäß am Graben füllen",
                    river: "<b>E</b> — Trinkgefäß am Fluss füllen",
                    lake: "<b>E</b> — Trinkgefäß am See füllen"
                },
                cantDrinkSaltWater: "Salzwasser kannst du nicht trinken. Suche Fluss, See oder Brunnen.",
                notThirsty: "Du bist nicht durstig.",
                drinkCoolFreshWater: "Du trinkst kühles Frischwasser. Der Durst ist gelöscht.",
                dontHaveDrinkingVessel: "Du hast noch kein Trinkgefäß. Bastle eines aus 1 Kokosnuss (Taste B).",
                drinkingVesselAlreadyFull: "Dein Trinkgefäß ist schon voll (3/3).",
                drinkingVesselFilledWater: "Trinkgefäß gefüllt ({water}/3 Schluck). Unterwegs mit Taste R daraus trinken.",
                drinkingVesselEmptyFill: "Dein Trinkgefäß ist leer. Fülle es an Fluss, See oder Brunnen (Taste R).",
                sipDrinkingVesselWater: "Ein Schluck aus dem Trinkgefäß. Noch {water}/3 übrig.",
                drinkingVesselNeed1: "Für das Trinkgefäß brauchst du 1 Kokosnuss — ganz ohne Werkzeuge."
            },
            felledTrees: {
                barkBirchBark: "{bark}× Birkenrinde",
                labelFelledStillToo: "{label} gefällt — noch zu jung für Holz.",
                labelFelledPlusList: "{label} gefällt, dazu {list}! Der Stamm liegt da: Zerlege ihn mit Säge (Taste 6, mehr Holz) oder Axt (Taste 1) in {segs} Stücke.",
                labelFelledTrunkGround: "{label} gefällt! Der Stamm liegt da: Zerlege ihn mit Säge (Taste 6, mehr Holz) oder Axt (Taste 1) in {segs} Stücke.",
                labelBlowsBlowsGo: "{label}: noch {blows} {blows|Schlag|Schläge} …",
                lightningStrikeHitLabel: "Blitzeinschlag! Getroffen: {label}.",
                stormHasBlownDown: "Der Sturm hat einen Baum umgeworfen: {label}.",
                exhaustedRestSitDown: "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).",
                gainedWoodLabelLeft: "+{gained} Holz — {label}: noch {left} {left|Stück Stamm|Stücke Stamm}.",
                gainedWoodExtraLabel: "+{gained} Holz und {extra} — {label} ist komplett zerlegt. Stumpf und Astreste bleiben liegen.",
                gainedWoodLabelAll: "+{gained} Holz — {label} ist komplett zerlegt. Stumpf und Astreste bleiben liegen.",
                gainedWoodLabelAllCut: "+{gained} Holz — {label} ist komplett zerlegt."
            },
            fieldWork: {
                exhaustedRestSitDown: "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).",
                harvest: "Ernten",
                sow: "Säen",
                field: "Feld",
                tilledSowNeedGrain: "Umgeackert. Zum Säen brauchst du Körner — aus wildem Getreide oder alten Tonkrügen.",
                till: "Umackern",
                tillSoil: "<b>E</b> — Boden umackern",
                noSoil: "Hier ist kein Erdboden.",
                tooSteepField: "Hier ist es zu steil für ein Feld.",
                nothingGrowsGroundJust: "Hier wächst nichts — der Boden ist nur Asche und Lavagestein.",
                noGrainGrowsLook: "Hier wächst kein Getreide — suche dir eine Wiese.",
                cantTendAnyMore: "Mehr Felder kannst du nicht bestellen.",
                tilledPressNowSow: "Umgeackert. Mit E säst du jetzt ein Korn.",
                tilledFindGrainWild: "Umgeackert. Körner findest du in wildem Getreide auf der Wiese und in alten Tonkrügen.",
                mudSlowGoing: "Matsch! Hier kommst du nur langsam voran, und Sprünge bleiben niedrig.",
                mireSinkPastKnees: "Morast! Du sinkst bis über die Knie ein. Wer stehen bleibt, sinkt tiefer — springen geht hier kaum noch.",
                bogGroundGivingWay: "Ein Moor! Der Boden gibt nach und hält deine Füße fest — springen geht hier nicht. Geh weiter oder such dir einen Weg außen herum."
            },
            findsAndTorch: {
                findCountTotal: "Fundstück {count}/{total}",
                titleFoundList: "{title}: {list} gefunden.",
                findsCountTotal: "Fundstücke {count}/{total}",
                nothingFoundYetOld: "Noch nichts gefunden. Alte Dinge liegen in Höhlen, Ruinen und verlassenen Orten.",
                lampGoesOutWater: "Im Wasser geht die Lampe aus.",
                noTorchBurnsWater: "Im Wasser brennt keine Fackel.",
                haveNoTorchMake: "Du hast keine Fackel dabei. Stelle Fackeln aus 1 Birkenkleber und 1 Holz her (Taste B, Versorgung) — das ergibt 2 Stück.",
                lampWentOutWater: "Deine Lampe ist im Wasser ausgegangen.",
                torchWentOutWater: "Deine Fackel ist im Wasser erloschen.",
                torchHasBurnedDown: "Deine Fackel ist abgebrannt.",
                pitchDarkPressLight: "Hier ist es stockdunkel. Mit T zündest du die Karbidlampe an.",
                pitchDarkPressLightOne: "Hier ist es stockdunkel. Mit T zündest du eine deiner Fackeln an ({torch} dabei).",
                pitchDarkHaveNo: "Hier ist es stockdunkel und du hast keine Fackel dabei. Fackeln machst du aus 1 Birkenkleber und 1 Holz (Taste B, Versorgung)."
            },
            fishing: {
                justMissedAnimalDarted: "Knapp daneben — das Tier ist weggeflitzt. Noch einmal versuchen!",
                findNothingBottomSearching: "Hier am Grund findest du nichts. Wo Muscheln oder Seesterne sichtbar sind, lohnt sich das Suchen mehr.",
                noFishBitesWithout: "Ohne Köder beißt kein Fisch. Grabe mit der Schaufel auf einer Wiese nach Regenwürmern.",
                noDeepWaterThere: "Dort kann der Schwimmer nicht liegen: Er muss in tiefes Wasser fallen. Stelle dich ans Ufer und ziele weiter hinaus.",
                lineCastButNo: "Angel ausgeworfen, aber ohne Köder beißt kein Fisch. Grabe mit der Schaufel auf einer Wiese nach Regenwürmern.",
                lineCastEarthwormHook: "Angel ausgeworfen, Regenwurm als Köder am Haken — da sind Fische im Wasser!",
                lineCastEarthwormHookQuiet: "Angel ausgeworfen, Regenwurm als Köder am Haken. Ruhiges Wasser hier …",
                lineReeledNothingEarthworm: "Angel eingeholt — nichts dran, der Regenwurm hängt noch am Haken. Wirf sie dort aus, wo Fische sichtbar sind.",
                lineReeledNothingNo: "Angel eingeholt — nichts dran. {NO_BAIT}",
                lineReeled: "Angel eingeholt.",
                biteFloatDancingQuick: "Es beißt! Der Schwimmer tanzt — jetzt schnell mit Linksklick einholen!",
                tooLateFishGone: "Zu spät — der Fisch ist mit dem Regenwurm weg ({worms} übrig). Warte auf den nächsten Biss oder wirf neu aus.",
                tooLateFishGoneLast: "Zu spät — der Fisch ist mit dem letzten Regenwurm weg. {NO_BAIT}"
            },
            forestStreaming: {
                burningTree: "Brennender Baum"
            },
            game: {
                quality: { low: "niedrig", medium: "mittel", high: "hoch" },
                wakeBeach: "Keine Sorge: Du wachst am Startstrand wieder auf — deine Sachen, Bauwerke und entdeckten Orte bleiben da.",
                errorMsg: "Fehler: {msg}",
                unknownError: "unbekannt",
                free: "kostenlos",
                shapingLand: "Gelände wird geformt …",
                coastMountainsRivers: "Küste, Berge und Flüsse …",
                seaLakesWaterfalls: "Meer, Seen und Wasserfälle …",
                treesGrowing: "Bäume wachsen …",
                plantingForest: "Wald wird gepflanzt …",
                rocksStones: "Felsen und Steine …",
                meadowsFlowersTallGrass: "Wiesen, Blumen und Gras …",
                wrecksSpecialPlaces: "Wracks und besondere Orte …",
                handingOutSupplies: "Vorräte werden verteilt …",
                shoresReedsRockArches: "Ufer, Schilf und Felsbögen …",
                finishingIsland: "Insel wird fertiggestellt …",
                treeWayCutDown: "Ein Baum steht im Weg. Fälle ihn zuerst.",
                noRoom: "Hier ist kein Platz.",
                somethingWay: "Hier steht etwas im Weg.",
                somethingStillLyingPick: "Hier liegt noch etwas. Sammle es zuerst ein.",
                tooCloseBoatWreck: "Zu nah am Bootswrack.",
                tooCloseAnotherBuilding: "Zu nah an einem anderen Bauwerk.",
                furnitureWay: "Hier stehen Möbel im Weg.",
                pitWay: "Hier ist eine Grube im Weg.",
                tooCloseOldStonework: "Zu nah an altem Gemäuer.",
                animalsMoving: "Tiere ziehen ein …",
                handLandHandStays: "Hand — an Land bleibt die Hand leer.",
                labelWillEquippedAgain: "{label} wird an Land wieder ausgerüstet — im Wasser bleibt die Hand leer.",
                handNoToolEquipped: "Hand — kein Werkzeug ausgerüstet.",
                labelEquipped: "{label} ausgerüstet.",
                lineReeledWaterHand: "Angel eingeholt — im Wasser bleibt die Hand leer.",
                day: "Tag",
                gathered: "Gesammelt",
                eaten: "Gegessen",
                places: "Orte",
                finds: "Fundstücke",
                playTime: "Spielzeit",
                over: "Vorbei",
                wasSadly: "Das war es <span class=\"accent\">leider</span>",
                redCross: "Zum roten Kreuz",
                whereHaveBeenTeleported: "{where} transportiert — du schwimmst dort.",
                whereHaveBeenTeleported2: "{where} transportiert.",
                welcomeBackSavedGame: "Willkommen zurück! Dein Spielstand ist geladen — Tag {day} auf der Insel.",
                welcomeTestingHaveAll: "Willkommen! Zum Testen hast du alle Werkzeuge am Gürtel (Axt 1, Schaufel 2, Hammer 3, Angel 4, Messer 5, Säge 6, Bogen 7, Speer 8, Sichel 9, Handschaufel, Machete, Bandsäge, Hacke und Sense mit Q) und je 5 Stück von den bekannten Sachen im Inventar (Taste I). Seltene Funde musst du erst entdecken. Mit M öffnest du die Inselkarte, mit L dein Logbuch.",
                savedGameLoaded: "✓ Spielstand geladen",
                goodMorningDayDay: "Guten Morgen! Tag {day} auf der Insel.",
                gettingDarkStayNear: "Es wird dunkel. Bleibe in der Nähe eines Feuers — oder baue dir gleich noch eines.",
                gettingDarkStillHave: "Es wird dunkel — und du hast noch kein Lagerfeuer! Schnell Holz und Stein sammeln.",
                discoveredNameFoundLandmarks: "Entdeckt: {name}! ({foundLandmarks}/{count}) — im Logbuch eingetragen (L).",
                lavaGlowingHotMove: "Die Lava glüht! Geh weiter weg, sonst verbrennst du dich.",
                starvingEatSomethingQuick: "Du verhungerst! Iss etwas, schnell!",
                dyingThirstDrinkRiver: "Du verdurstest! Trinke an Fluss, See oder Brunnen!",
                getUpAgainCant: "Du stehst wieder auf — so kannst du dich nicht erholen.",
                lavaGotStayFew: "Die Lava hat dich erwischt. Bleib ein paar Schritte von ihrem Rand weg — schon ihre Glut tut weh, und Hineinsteigen ist tödlich.",
                heatLavaWasToo: "Die Glut der Lava war zu viel. Geh rechtzeitig weiter weg, wenn der Bildrand orange glüht.",
                fallWasTooDeep: "Der Sturz war zu tief. Suche an Kliffs lieber einen Weg oder eine Rampe, statt zu springen.",
                hungerGotBetterNext: "Der Hunger war stärker. Sammle beim nächsten Mal gleich am Anfang genug Kokosnüsse und Beeren — und iss rechtzeitig.",
                thirstGotBetterDrink: "Der Durst war stärker. Trinke an Flüssen, Seen oder an deinem Brunnen — und nimm ein gefülltes Trinkgefäß mit.",
                ranOutAirUnderwater: "Unter Wasser ist dir die Luft ausgegangen. Tauche rechtzeitig mit der Leertaste auf.",
                coldNightGotCampfire: "Die kalte Nacht hat dich erwischt. Ein Lagerfeuer hält dich warm, und unter einem Dach schläfst du sicher bis zum Morgen.",
                loadingSavedGame: "Spielstand wird geladen …",
                shadows: "Schatten",
                shadowsBeforeComparison: "Schatten wie früher (Vergleich)",
                treesPlantsRocks: "Bäume, Pflanzen und Felsen",
                grass: "Gras",
                water: "Wasser",
                postProcessing: "Nachbearbeitung",
                treesOnly: "nur Bäume",
                woodBeams: "Lichtstrahlen im Wald",
                smoothedEdges: "Kantenglättung",
                thirdPixels: "ein Drittel der Bildpunkte",
                upscalingButAllPixels: "Vergrößern, dafür alle Bildpunkte (Vergleich)",
                skippingHiddenTreesComparison: "Unsichtbares aussortieren (Vergleich)",
                callsDrawCallsDecimal: "{calls} Zeichenaufrufe, {decimal} Mio. Dreiecke",
                listPixelsUpscaledWidth: "{list} Punkte, vergrößert auf {width} × {height}, Qualität: {quality}",
                placePxPzText: "Ort {px} / {pz} · Höhe {py} m, {textContent}",
                webGpuRoomTrees: "WebGPU, Platz für Bäume und Felsen: {treeRoom}",
                usedUsedWithoutGroups: "{used} % belegt, {without} Gruppen ohne Platz",
                lightAfterEnd: "Letztes Mal nur bis {percent} % …",
                preparingGraphics: "Grafik wird vorbereitet …",
                graphicsLost: "Grafik weg, kommt gleich wieder …",
                ready: "Bereit!"
            },
            padMenu: {
                choose: "Auswählen",
                setWaypoint: "Wegpunkt setzen",
                deleteWaypoint: "Wegpunkt löschen",
                jumpThere: "Hinspringen",
                back: "Zurück",
                page: "Seite",
                tab: "Reiter",
                scroll: "Blättern",
                zoom: "Zoom",
                moveMap: "Karte bewegen"
            },
            fourButtons: {
                group: "Aktionstasten",
                jump: "Springen",
                getUp: "Aufstehen",
                duck: "Ducken",
                lieDown: "Hinlegen",
                rise: "Auftauchen",
                dive: "Tauchen",
                deeper: "Tiefer",
                slide: "Rutschen",
                lower: "Senken",
                turn: "Drehen",
                otherPart: "Anderes Teil",
                done: "Fertig",
                cancel: "Abbrechen",
                torch: "Fackel",
                torchCount: "Fackel ×{count}",
                lamp: "Lampe",
                putOut: "Löschen",
                eat: "Essen",
                sitDown: "Hinsetzen",
                choice: "Auswahl",
                interact: "Interagieren",
                parts: "Bauteile",
                more: "Weitere Aktionen",
                back: "Zurück"
            },
            gathering: {
                exhaustedRestSitDown: "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).",
                cantDig: "Hier kannst du nicht graben.",
                plusClayClay: "Dazu +{clay} Lehm.",
                allWithoutBigHole: "Und das ganz ohne großes Loch.",
                foundClayClayClay: "Lehm gefunden! +{clay} Lehm — mit der Handschaufel ganz ohne großes Loch.",
                dugUp1Grass: "+1 Grasbüschel ausgegraben.",
                justDirtProperHole: "Nur Erde. Für ein richtiges Loch oder einen Brunnen brauchst du die große Schaufel (Taste 2).",
                goodNowWoodStone: "Gut! Jetzt Holz und Stein für das Lagerfeuer — Bäume mit der Axt (1), Felsen in den Steinfeldern mit dem Hammer (3).",
                haveNothingEatGather: "Du hast nichts zu essen. Sammle Kokosnüsse, Obst, Nüsse oder Beeren — oder fange einen Fisch!",
                completelyFull: "Du bist pappsatt.",
                makeNet: "Kescher herstellen",
                n1LabelPickedPoisonous: "+1 {label} gepflückt — giftig, nicht essen!",
                n1LabelPicked: "+1 {label} gepflückt."
            },
            huntingActions: {
                exhaustedRestSitDown: "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).",
                butcherName: "{name} zerlegen",
                butcherName2: "<b>E</b> — {name} zerlegen",
                nameButcherNeedKnife: "{name}: zum Zerlegen brauchst du ein Messer (Taste <b>B</b>)",
                butcherNeedKnife1: "Zum Zerlegen brauchst du ein Messer (1 Holz, 1 Stein — Taste B).",
                meatRawMeatRoast: "+{meat} rohes Fleisch — brate es am Lagerfeuer oder räuchere es im Räucherofen.",
                animalDownPressButcher: "{animal} erlegt. Mit E zerlegst du die Beute.",
                animalDownNeedKnife: "{animal} erlegt. Zum Zerlegen brauchst du ein Messer (Taste B).",
                hitAnimalFleesOne: "Getroffen! Das Tier flieht — noch ein Treffer wäre nötig.",
                noLoot: "Das Tier ist tot, aber hier gibt es nichts zu holen.",
                namesBroughtDownList: "{names} erlegt: +{list}.",
                missedAnimalAlreadyGone: "Daneben — das Tier ist schon weg.",
                arrowPickedUpAgain: "Pfeil wieder aufgehoben ({arrows} Pfeile dabei).",
                arrowStuckTreeGet: "Der Pfeil steckt im Baum — mit F holst du ihn zurück.",
                arrowBouncesOffRock: "Der Pfeil prallt am Felsen ab und bleibt liegen — mit F holst du ihn zurück.",
                arrowSinksIntoWater: "Der Pfeil versinkt im Wasser."
            },
            prompt: {
                verbItem: "{item} {verb}",
                press: "<b>F</b> — {action}",
                close: "Schließen",
                getOut: "Aussteigen",
                rollGetOut: "<b>W</b> / <b>S</b> — rollen · <b>E</b> — aussteigen",
                standUp: "Aufstehen",
                standUpStaminaRecovers: "<b>X</b> — aufstehen (Ausdauer erholt sich im Sitzen am schnellsten)",
                slide: "Rutschen",
                canCatchBreathCrown: "In der Krone kannst du verschnaufen. <b>E</b> — hinunterrutschen · <b>G</b> — Auswahl",
                climbAroundTrunkSlide: "<b>W</b>/<b>S</b> — klettern, <b>A</b>/<b>D</b> — um den Stamm, <b>E</b> — hinunterrutschen · <b>G</b> — Auswahl",
                letGo: "Loslassen",
                climbSidewaysLetGo: "<b>W</b>/<b>S</b> — klettern, <b>A</b>/<b>D</b> — seitlich, <b>E</b> — loslassen",
                get: "Einsteigen",
                light: "Anzünden",
                view: "Ansehen",
                open: "Öffnen",
                take: "Nehmen",
                lightTitle: "<b>E</b> — {title} anzünden",
                lookTitle: "<b>E</b> — {title} ansehen",
                openTitle: "<b>F</b> — {title} öffnen",
                takeTitle: "<b>F</b> — {title} nehmen",
                closeDoor: "Tür schließen",
                openDoor: "Tür öffnen",
                closeDoor2: "<b>E</b> — Tür schließen",
                openDoor2: "<b>E</b> — Tür öffnen",
                climbDown: "Hinuntersteigen",
                climbUp: "Hochsteigen",
                climbDown2: "Hinunterklettern",
                climb: "Klettern",
                climbDownVines: "<b>E</b> — an den Ranken hinunterklettern",
                pushAgainstWallPress: "<b>Gegen die Wand drücken</b> oder <b>E</b> — an den Ranken hochklettern",
                smashStonePile: "Steinhaufen zertrümmern",
                pickUpArrow: "Pfeil aufheben",
                pickUpArrowAgain: "<b>F</b> — Pfeil wieder aufheben",
                clearRubble: "Geröll wegräumen",
                mineVein: "Ader abbauen",
                mineRock: "Felsen abbauen",
                breakLabelOutVein: "<b>E</b> — {label} aus der Ader schlagen (fast leer, erholt sich in ein paar Tagen)",
                breakLabelOutVein2: "<b>E</b> — {label} aus der Ader schlagen",
                mineRockSpotExhausted: "<b>E</b> — Felsen abbauen (diese Stelle ist ausgelaugt und erholt sich erst in ein paar Tagen)",
                mineRockStoneRare: "<b>E</b> — Felsen abbauen: Stein und seltene Funde aus der Felswand",
                sleep: "Schlafen",
                buildingPart: "Bauteil",
                partUpgradeTearDown: "<b>E</b> — {part}: ausbauen oder abreißen · <b>3</b> — weiterbauen",
                pickUpApple: "Apfel aufheben",
                pickUpApple2: "<b>F</b> — Apfel aufheben",
                shakeTree: "Baum schütteln",
                shakeAppleTreeOwn: "<b>E</b> — Deinen Apfelbaum schütteln (noch {ownLeft} Äpfel oben, ein paar fallen herunter)",
                climbUp2: "Hochklettern",
                applesLeftOwnLeft: "Die restlichen {ownLeft} Äpfel sitzen zu fest zum Schütteln — <b>E</b> — hochklettern und oben alle ernten",
                chooseAction: "Aktion wählen",
                appleTree: "Dein Apfelbaum",
                appleTreeHasNo: "Dein Apfelbaum trägt gerade keine Äpfel — sie wachsen über die nächsten Tage nach.",
                appleTreeHasNoApples: "Dein Apfelbaum trägt gerade keine Äpfel. Gepflückte Äpfel wachsen über die nächsten Tage nach.",
                pickPlural: "{plural} ernten",
                pickPlural2: "<b>E</b> — {plural} ernten",
                waterHoleChooseAction: "<b>E</b> — Wasserloch: Aktion wählen",
                holeChooseAction: "<b>E</b> — Loch: Aktion wählen",
                reelNow: "Jetzt einholen!",
                biteQuickReel: "<b>E</b> — Es beißt! Jetzt schnell einholen!",
                reel: "Einholen",
                castingLine: "Angel fliegt …",
                noFishBitesWithout: "Ohne Köder beißt kein Fisch — grabe mit der Schaufel auf einer Wiese nach Regenwürmern. <b>E</b> holt die Angel ein.",
                fishFloatNibblingEarthworm: "Fische sind beim Schwimmer und nibbeln am Regenwurm — warte, bis er tanzt, dann mit <b>E</b> einholen.",
                quietWaterAroundFloat: "Ruhiges Wasser beim Schwimmer, Regenwurm am Haken. <b>E</b> holt die Angel ein — bei sichtbaren Fischen beißt es öfter.",
                catchFish: "Fisch fangen",
                pickUp: "Aufnehmen",
                catchSeaLabel: "<b>F</b> — {seaLabel} fangen",
                pickUpSeaLabel: "<b>F</b> — {seaLabel} aufnehmen",
                pick: "Pflücken",
                pickForageLabelPoisonous: "<b>F</b> — {forageLabel} pflücken (giftig — nicht essen!)",
                pickForageLabel: "<b>F</b> — {forageLabel} pflücken",
                searchBottom: "Am Grund suchen",
                searchBottomShellsStarfish: "<b>E</b> — am Grund suchen. Sichtbare Muscheln, Seesterne und Krebse findest du fast sicher, sonst nur selten etwas. <b>Leertaste</b> — auftauchen.",
                ownLabelGrowingWill: "{ownLabel} wächst und trägt in {days} {days|Tag|Tagen} die ersten {plural}.",
                shakeAppleTreeHanging: "<b>E</b> — Apfelbaum schütteln (noch {hangingLeft} Äpfel oben, ein paar fallen herunter)",
                applesLeftHangingLeft: "Die restlichen {hangingLeft} Äpfel sitzen zu fest zum Schütteln — <b>E</b> — hochklettern und oben alle ernten",
                applesTooTight: "Die restlichen {left} Äpfel sitzen zu fest zum Schütteln — ernten kannst du sie nur oben in der Krone.",
                cutOffBranches: "Äste abschneiden",
                labelHasBeenPruned: "{label} ist ausgelichtet — die Äste wachsen in ein paar Tagen nach.",
                treeHasBeenPruned: "Dieser Baum ist ausgelichtet. Die Äste wachsen in ein paar Tagen nach.",
                cutBark: "Rinde schneiden",
                labelCutBirchBark: "<b>E</b> — {label}: Birkenrinde schneiden (noch {strips} {strips|Streifen|Streifen})",
                labelHasBeenStripped: "{label} ist abgeschält — die Rinde wächst in wenigen Tagen nach.",
                birchHasBeenStripped: "Diese Birke ist abgeschält. Die Rinde wächst in wenigen Tagen nach.",
                labelAncientGiantFar: "{label} ist ein uralter Riese — viel zu dick für {tool}. Nur die Bandsäge kommt durch (<b>Q</b> durchwechseln). <b>E</b> für Details.",
                labelClimbTitle: "<b>E</b> — {label}: {climbTitle}",
                labelChooseAction: "<b>E</b> — {label}: Aktion wählen",
                makeAxe: "Axt herstellen",
                treeNeedAxeKey: "Für diesen Baum brauchst du eine Axt (Taste <b>B</b>).",
                ownLabelHasNo: "{ownLabel} trägt gerade keine Äpfel — sie wachsen über die nächsten Tage nach. Schütteln bringt ein paar herunter, oben in der Krone erntest du alle übrigen.",
                ownLabelWillBear: "{ownLabel} trägt in 2 Tagen wieder {plural}.",
                ownLabelWillBearPlural: "{ownLabel} trägt morgen wieder {plural}.",
                cook: "Kochen",
                grillCookCampfire: "<b>E</b> — Am Lagerfeuer grillen und kochen",
                campfireTitle: "<b>E</b> — Am Lagerfeuer {title}",
                birchGlue: "Birkenkleber",
                makeBirchGlueCampfire: "<b>E</b> — Am Lagerfeuer Birkenkleber herstellen (2 Birkenrinde im Tongefäß)",
                makeBirchGlueCampfireNeed: "<b>E</b> — Am Lagerfeuer Birkenkleber herstellen — dafür brauchst du ein Tongefäß aus 3 Lehm",
                makeBirchGlueCampfireNeed2: "<b>E</b> — Am Lagerfeuer Birkenkleber herstellen — dafür brauchst du 2 Birkenrinde",
                castFishingRodBut: "<b>E</b> halten — Angel auswerfen: Weiße Punkte zeigen, wo der Schwimmer landet, Loslassen wirft. Aber ohne Köder beißt kein Fisch: Grabe erst mit der Schaufel auf einer Wiese nach Regenwürmern.",
                castFishingRodEarthworm: "<b>E</b> halten — Angel auswerfen (Regenwurm als Köder, {worms} dabei). Loslassen wirft. Da sind Fische im Wasser — gute Stelle!",
                castFishingRodEarthwormBait: "<b>E</b> halten — Angel auswerfen (Regenwurm als Köder, {worms} dabei). Loslassen wirft. Keine Fische zu sehen — hier beißt es seltener.",
                fillVessel: "Gefäß füllen",
                drink: "Trinken",
                fillDrinkingVessel: "<b>R</b> — Trinkgefäß füllen",
                pushAgainstWallPressClimb: "<b>Gegen die Wand drücken</b> oder <b>E</b> — Felswand hochklettern ({grip}, Absturzgefahr!)",
                drink2: "<b>E</b> — trinken",
                holdDiveSearchBottom: "<b>C</b> gedrückt halten — tauchen und am Grund Muscheln, Seesterne und Krebse suchen. <b>Leertaste</b> — auftauchen.",
                holdDiveWatchAir: "Halte C gedrückt, um zu tauchen. Achte auf deine Luft!",
                digLittle: "Klein graben",
                dig: "Graben",
                digHoleDigTrench: "<b>E</b> — Loch graben · <b>G</b> — Graben ziehen",
                makeKnife: "Messer herstellen",
                cutGrass: "Gras schneiden",
                chooseHere: "<b>E</b> — Aktion wählen",
                action: "Aktion",
                leftClick: "Linksklick"
            },
            inventoryPanel: {
                keyIdx: "Taste {idx}",
                keySwitchThroughInventory: "Taste Q (durchwechseln) oder Inventar",
                handKey0: "Hand · Taste 0",
                withoutToolGatherPick: "Ohne Werkzeug: sammeln, pflücken und alles anfassen.",
                handRightNow: "Gerade in der Hand.",
                tapPutToolAway: "Antippen, um das Werkzeug wegzustecken.",
                cabinetChestTakeOut: "Liegt im Schrank oder in einer Truhe — dort entnehmen, dann ist es wieder am Gürtel.",
                notMadeYetCost: "Noch nicht hergestellt: {cost}.",
                putAwayWaterBack: "Im Wasser weggesteckt, an Land wieder in der Hand.",
                tapEquip: "Antippen zum Ausrüsten.",
                labelDontHaveYet: "{label} hast du noch nicht — stelle das Werkzeug im Bau-Menü her ({cost}).",
                titleText: "{title} — {text}",
                newDiscoveryLabelNow: "Neu entdeckt: {label}! Ab jetzt im Inventar (Taste I) und im Logbuch eingetragen.",
                rareFind1Label: "Seltener Fund: +1 {label} ({inv} dabei).",
                standFrontTreeRock: "Stell dich dafür vor einen Baum oder eine Felswand, an der noch keine Leiter lehnt.",
                drinkingVessel: "Trinkgefäß",
                waterWater3Sips: "Wasser: {water}/3 Schluck. An Fluss, See oder Brunnen füllen, unterwegs daraus trinken (Taste R).",
                notMadeYetTakes: "Noch nicht gebastelt. Aus 1 Kokosnuss, ganz ohne Werkzeuge.",
                drinkFill: "Trinken / Füllen",
                make: "Herstellen",
                descEquippedRightNow: "{desc} — gerade ausgerüstet.",
                descPutAwayWater: "{desc} — im Wasser weggesteckt, wird an Land wieder ausgerüstet.",
                descToolBelt: "{desc} — am Werkzeuggürtel.",
                descCabinetChestNot: "{desc} — liegt im Schrank oder in einer Truhe und ist nicht am Gürtel. Dort entnehmen, dann hast du es wieder dabei.",
                descNotMadeYet: "{desc} — noch nicht hergestellt. Kosten: {cost}.",
                equipped: "Ausgerüstet",
                equip: "Ausrüsten",
                cabinetChest: "Im Schrank / in der Truhe",
                eat: "Essen"
            },
            logbookPanel: {
                next: "Als Nächstes",
                allDone: "Alles geschafft",
                tasksDone: "{doneCount} von {count} Aufgaben geschafft.",
                dayDaySeasonDone: "Tag {day} · {season} — {doneCount} von {count} Aufgaben geschafft. Die nächste Aufgabe ist fett markiert.",
                place: "Ort",
                find: "Fundstück",
                recipe: "Rezept",
                milestone: "Meilenstein",
                placesFoundLandmarksCount: "Orte: {foundLandmarks}/{count} · Fundstücke: {count2}/{total}. Eingetragen wird, was du entdeckst, findest, herstellst und erreichst.",
                nothingRecordedYetDiscover: "Noch nichts eingetragen. Entdecke Orte, finde Fundstücke, stelle Rezepte her — alles landet hier mit Tag und Jahreszeit.",
                countNoteLimitCharacters: "{count} / {NOTE_LIMIT} Zeichen"
            },
            minimap: {
                myHouse: "mein Haus",
                planted: "gepflanzt",
                campfire: "Lagerfeuer",
                well: "Brunnen",
                workshop: "Werkstatt",
                sleepingPlace: "Schlafplatz",
                supplies: "Vorräte",
                fishTrap: "Fischreuse",
                liveInsideSafeWeather: "Hier wohnst du. Drinnen bist du vor Wetter und Nacht sicher.",
                campfireCookingRoastingWarmth: "Dein Lagerfeuer zum Kochen, Braten und Wärmen.",
                wellFillDrinkingVessel: "Dein Brunnen. Hier füllst du dein Trinkgefäß.",
                oneWorkshopsMakeThings: "Eine deiner Werkstätten. Hier stellst du Sachen her.",
                sleepingPlaceRestSleep: "Dein Schlafplatz. Hier ruhst du dich aus und schläfst.",
                suppliesSafelyStowedAway: "Deine Vorräte, sicher verstaut.",
                fishTrapCheckWhether: "Deine Fischreuse. Schau nach, ob etwas hineingegangen ist.",
                plantedSomethingNeedsTime: "Hier hast du etwas gepflanzt. Es braucht Zeit zum Wachsen.",
                pitWaterDug: "Eine Grube mit Wasser, die du gegraben hast.",
                myMark: "Mein Zeichen",
                startingBeach: "Startstrand",
                whereCameAshore: "Hier bist du an Land gekommen.",
                notDiscoveredYetPlace: "Noch nicht entdeckt · {placeText}.",
                clickMoveTargetTap: "Klicken: Ziel versetzen · Zeichen antippen: was ist dort · Kreuz antippen: löschen · M: schließen",
                clickSetTargetTap: "Klicken: Ziel setzen · Zeichen antippen: was ist dort · Mausrad oder zwei Finger: näher · M: schließen",
                redCrossMyTarget: "Rotes Kreuz: mein Ziel, noch {distance} Meter",
                islandMapClickSet: "Inselkarte: klicken setzt einen Wegpunkt, M oder ✕ schließt",
                enlargeIslandMap: "Inselkarte vergrößern",
                awayAway: "({away} m entfernt)",
                waypointRemoved: "Wegpunkt gelöscht.",
                waypointSetDistAway: "Wegpunkt gesetzt — {dist} m entfernt. Der Pfeil oben zeigt die Richtung.",
                waypointReached: "Wegpunkt erreicht"
            },
            debug: {
                help: "Debug: /debug weather=sunny|fair|overcast|fog|drizzle|rain|storm|natural, /debug time=8:30, /debug day, /debug night, /debug give=arrow:20",
                given: "Debug: +{count} {item}"
            },
            multiplayer: {
                chatNeedsRoom: "Chat gibt es im Multiplayer: oben rechts ein Spiel hosten oder mit Raumcode beitreten, dann öffnet Enter die Chatzeile.",
                host: "Gastgeber",
                guest: "Gast",
                roomCodeCountMax: "Raum {code} · {count}/{MAX_PLAYERS} Spieler",
                guestNameCountMax: "Zu Gast bei {name} · {count}/{MAX_PLAYERS} Spieler",
                noGameFoundRoom: "Kein Spiel mit diesem Raumcode gefunden. Läuft das Spiel beim Gastgeber noch, und stimmt der Code?",
                roomCodeAlreadyTaken: "Dieser Raumcode ist gerade vergeben — ich versuche einen neuen …",
                matchmakingServiceCantReached: "Der Vermittlungsdienst ist gerade nicht erreichbar. Prüfe deine Internetverbindung und versuche es noch einmal.",
                browserDoesNotSupport: "Dieser Browser unterstützt keine Peer-to-Peer-Verbindung (WebRTC).",
                connectionFailedTypePlease: "Verbindung fehlgeschlagen ({type}). Bitte noch einmal versuchen.",
                connectionFailedPleaseTry: "Verbindung fehlgeschlagen. Bitte noch einmal versuchen.",
                multiplayerLibraryCouldNot: "Die Multiplayer-Bibliothek konnte nicht geladen werden. Bitte die Seite neu laden.",
                player: "Spieler",
                currentlyGuestGameDisconnect: "Du bist gerade Gast in einem Spiel. Trenne zuerst die Verbindung.",
                openingRoom: "Raum wird geöffnet …",
                matchmakingServiceNotResponding: "Der Vermittlungsdienst antwortet nicht. Prüfe deine Internetverbindung und versuche es noch einmal.",
                hostingGameGiveRoom: "Du hostest das Spiel. Gib den Raumcode an deine Mitspieler weiter — sie treten über „Multiplayer“ bei.",
                roomCodeOpenWaiting: "Raum {code} ist offen. Warte auf Mitspieler …",
                multiplayerRunningRoomCode: "Multiplayer läuft: Raumcode {code}",
                lostConnectionMatchmakingService: "Verbindung zum Vermittlungsdienst verloren — neue Mitspieler können gerade nicht beitreten. Ich versuche, mich wieder zu verbinden …",
                nameHasJoined: "{name} ist beigetreten.",
                nameHasJoinedGame: "{name} ist deinem Spiel beigetreten.",
                nameHasLeftGame: "{name} hat das Spiel verlassen.",
                currentlyHostingGameDisconnect: "Du hostest gerade ein Spiel. Trenne zuerst die Verbindung.",
                notValidRoomCode: "Das ist kein gültiger Raumcode. Er sieht so aus: INSEL-7K3P.",
                connectingRoomCode: "Verbinde mit Raum {code} …",
                hostNotRespondingTheir: "Der Gastgeber antwortet nicht. Läuft sein Spiel noch? Bitte noch einmal versuchen.",
                gameAlreadyFull4: "Dieses Spiel ist schon voll (4 Spieler).",
                hostHasEndedGame: "Der Gastgeber hat das Spiel beendet.",
                hostHasEndedGameDisconnect: "Der Gastgeber hat das Spiel beendet. Trenne die Verbindung, um zu deinem eigenen Spielstand zurückzukehren.",
                connectionLostAttemptReconnects: "Verbindung verloren — neuer Versuch {reconnects} von 5 …",
                connectionHostWasLost: "Die Verbindung zum Gastgeber ist abgerissen. Trenne die Verbindung, um zu deinem eigenen Spielstand zurückzukehren.",
                lostConnectionHost: "Verbindung zum Gastgeber verloren.",
                hostStillPlayingOlder: "Der Gastgeber spielt noch eine ältere Version mit einer anderen Insel. Ladet beide die Seite neu.",
                loadingHostsIsland: "Die Insel des Gastgebers wird geladen …",
                buildingHostsIsland: "Die Insel des Gastgebers wird aufgebaut …",
                nameGameOwnSaved: "Du bist im Spiel von {name}. Dein eigener Spielstand bleibt unangetastet.",
                connectedRoomCode: "Verbunden mit Raum {code}.",
                multiplayerHostsIsland: "Multiplayer: Du bist auf der Insel des Gastgebers.",
                disconnect: "Verbindung trennen",
                multiplayerEndedPlayAlone: "Multiplayer beendet. Du spielst allein weiter, dein Spielstand bleibt.",
                multiplayerEnded: "Multiplayer beendet.",
                reallyDisconnectBackSaved: "Wirklich trennen? Zurück zu deinem Spielstand",
                buildingIsland: "Deine Insel wird aufgebaut …",
                roomCodeCodeCopied: "Raumcode {code} kopiert — einfach an deine Mitspieler schicken.",
                roomCodeCodePlease: "Raumcode: {code} — bitte von Hand weitergeben."
            },
            partBuilding: {
                missingMaterialCosts: "Dir fehlt Material: {part} kostet {cost}.",
                placingKeys: "<b>E</b> bauen · <b>R</b> drehen · <b>B</b> anderes Teil · <b>Esc</b> fertig",
                needFirmFootingBuild: "Zum Bauen brauchst du festen Stand.",
                doesntFitMoveLittle: "Hier passt es nicht. Geh ein Stück weiter oder dreh dich um.",
                dontHaveEnoughMaterial: "Dir fehlt Material.",
                build: "Bauen",
                buildSomethingElseStop: "<b>E</b> hier bauen · <b>B</b> etwas anderes · <b>Esc</b> aufhören",
                building: "wird gebaut …",
                lookFreeSpotBuilding: "Schau auf einen freien Platz an deinem Bauwerk.",
                partDoesntFitAnywhere: "Hier passt das Teil nirgends an. Schau auf den Rand deines Bauwerks.",
                materialLabelDesc: "Material: {label}. {desc}",
                upgradeLabel: "Ausbauen: {label}",
                costsCost: "Kostet {cost}.",
                notEnoughMaterialCosts: "Dir fehlt Material. Kostet {cost}.",
                partFinished: "{part} fertig.",
                tearDown: "Abreißen",
                notYetHoldingUp: "Geht noch nicht: Darauf ruht {load}. Reiße das zuerst ab.",
                notYetClearAway: "Geht noch nicht: Räume zuerst die Möbel weg.",
                getCostBack: "Du bekommst {cost} zurück.",
                labelTornDownCost: "{label} abgerissen: {cost} zurück.",
                dismantleLabel: "{label} abbauen",
                getHalfWoodBack: "Du bekommst die Hälfte des Holzes zurück.",
                keepBuilding: "Weiterbauen",
                choosePart: "Bauteil auswählen.",
                cancel: "Abbrechen",
                leaveEverything: "Alles so lassen."
            },
            claude: {
                changed: "{who} hat etwas an deiner Welt geändert",
                undone: "{who} hat die letzte Änderung zurückgenommen",
                here: "{who} ist dabei",
                hereMany: "{who} sind dabei",
                playing: "{who} spielt",
                jump: "{who} bringt dich zum Ziel",
                jumpTo: "{who} bringt dich zu „{name}“"
            },
            perfMeter: {
                wholeFrameCommaMs: "Ganzes Bild: {comma} ms (davon Prozessor {comma2} ms)",
                partSaves: "{name}: {saves} ms (Prozessor {cpu})",
                timeSavedLeavingOut: "So viel spart es, wenn man das weglässt:",
                measure: "Messen (P)",
                everything: "alles",
                measuringProgress: "Messung läuft: {progress} %",
                pleaseStandStill: "Bitte stehen bleiben.",
                meanFpsLongestFrame: "{mean} FPS, längstes Bild {comma} ms",
                processorGameCommaMs: "Prozessor: Spiel {comma} ms, Zeichnen {comma2} ms"
            },
            pitWork: {
                treeStumpWay: "Hier ist ein Baumstumpf im Weg.",
                fallenTreeWay: "Hier liegt ein umgestürzter Baum im Weg.",
                treeWay: "Hier ist ein Baum im Weg.",
                buildingWay: "Hier steht ein Bauwerk im Weg.",
                rockWay: "Hier ist ein Felsen im Weg.",
                alreadyHole: "Hier ist schon ein Loch.",
                digRightPatchBrown: "Grabe direkt auf der braunen Erdfläche, wenn du sie ersetzen willst.",
                buildingStands: "Hier steht dein Bauwerk.",
                field: "Hier ist dein Feld.",
                alreadyTrench: "Hier ist schon ein Graben.",
                looseHeap: "Hier ist die Erde aufgeschüttet. Trag sie zuerst mit „Graben ziehen“ ab.",
                plantedHere: "Hier ist etwas gepflanzt.",
                pitJoins: "Die Grube gehört jetzt zum Graben.",
                pitJoinsWater: "Die Grube gehört jetzt zum Graben, das Wasserloch ist weg.",
                pitLevel: "Grube aufgefüllt. Der Boden ist wieder eben.",
                pitLevelWater: "Grube aufgefüllt, das Wasserloch ist weg. Der Boden ist wieder eben.",
                cannotMakeFieldWater: "Im Wasser kannst du nicht ackern.",
                cantDigWater: "Im Wasser kannst du nicht graben.",
                groundTooWetField: "Hier ist der Boden zu nass für ein Feld.",
                groundTooWetDig: "Hier ist der Boden zu nass zum Graben.",
                tooSteepField: "Hier ist es zu steil für ein Feld.",
                groundTooSteepDig: "Hier ist der Boden zu steil zum Graben.",
                tooCloseWaterLook: "Zu nah am Wasser — suche dir trockene Erde.",
                swampEveryHoleFills: "Im Sumpf läuft jedes Loch sofort zu — suche dir festen Boden.",
                cantDigUnderBridge: "Unter der Brücke kannst du nicht graben.",
                digHole: "Loch graben",
                shovelDigHole: "Schaufel: Loch graben.",
                digTrench: "Graben ziehen",
                shovelDigTrenchWater: "Schaufel: Graben ziehen. Vom Fluss oder See aus läuft Wasser hinein.",
                pileUpEarth: "Erde aufschütten",
                shovelPileUpEarth: "Schaufel: Erde aufschütten. Füllt Gruben und Gräben und staut im Fluss das Wasser.",
                cantPileUpEarth: "Unter der Brücke kannst du nichts aufschütten.",
                waterTooDeepDam: "Hier ist das Wasser zu tief für einen Damm.",
                canOnlyPileUp: "Aufschütten kannst du nur in einer Grube, einem Graben oder im Fluss.",
                cantMoveAnyMore: "Mehr Erde kannst du nicht bewegen. Mach zuerst einen Graben oder Damm rückgängig.",
                damWontGetAny: "Höher wird der Damm hier nicht. Schütte daneben weiter auf.",
                noSoil: "Hier ist kein Erdboden.",
                cantDigWaterDeep: "Hier ist das Wasser zu tief zum Graben.",
                cantDigAnyMore: "Mehr Gräben kannst du nicht ziehen. Schütte zuerst einen zu.",
                notBelowSea: "Tiefer als das Meer kannst du nicht graben. Von hier läuft ein Bach von selbst hinein.",
                cantGoAnyDeeper: "Tiefer geht es hier nicht. Grabe ein Stück weiter vorne.",
                oldStonesGround: "Hier liegen alte Steine im Boden.",
                somethingLyingGrowingWay: "Hier liegt oder wächst etwas im Weg.",
                rillRuns: "Ein Rinnsal läuft heraus und versickert bald. Grabe breiter und tiefer, dann kommt mehr Wasser.",
                waterBreaksThroughFinds: "Das Wasser bricht durch und sucht sich einen neuen Weg!",
                damHoldsOldRiverbed: "Der Damm hält. Das alte Flussbett fällt trocken.",
                riverBacksUpTrickles: "Der Fluss staut sich und rinnt über den Damm. Mit einem Graben oberhalb leitest du ihn um.",
                everythingAlreadyFilled: "Hier ist schon alles zu.",
                keepDiggingBitBit: "Grabe Stück für Stück weiter. Wo der Graben an Fluss oder See stößt und tiefer liegt als das Wasser, läuft er voll. Je breiter und tiefer, desto mehr Wasser kommt durch.",
                name: "<b>G</b> — {name}",
                name2: "<b>E</b> — {name}",
                foundEarthworm1Earthworm: "Regenwurm gefunden! +1 Regenwurm als Angelköder ({worms} dabei).",
                foundSomeEarthwormsCount: "Regenwürmer gefunden! +{count} Regenwürmer als Angelköder ({worms} dabei).",
                exhaustedTakeRestSit: "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).",
                plusClayClay: "Dazu +{clay} Lehm.",
                foundClayClayClay: "Lehm gefunden! +{clay} Lehm — aus 3 Lehm formst du ein Tongefäß (Taste B).",
                nothingGrowsGroundJust: "Hier wächst nichts — der Boden ist nur Asche und Lavagestein.",
                palmsOnlyGrowBeach: "Eine Palme wächst nur am Strand — hier würde die Kokosnuss nicht keimen.",
                haveNoFruitPlant: "Du hast keine Frucht zum Einsetzen dabei.",
                berriesPlantedCoveredEarth: "Beeren eingesetzt und zugegraben! In 2 Tagen trägt der Strauch Beeren.",
                coconutPlantedCoveredEarth: "Kokosnuss eingesetzt und zugegraben! In 6 Tagen trägt die Palme Kokosnüsse.",
                plantLabelPlantedCovered: "{plantLabel} eingesetzt und zugegraben! Zuerst wächst ein kleiner {treeLabel}, nach {days} Tagen trägt er {plural}.",
                needShovelDig: "Zum Graben brauchst du eine Schaufel.",
                waterHoleSlowlyFilling: "Wasser! Das Loch füllt sich langsam — hier kannst du trinken und dein Trinkgefäß füllen. Ein Brunnen gibt mehr her.",
                waterHoleSaltyUndrinkable: "Das Wasser im Loch ist salzig und nicht trinkbar. Suche dir einen Platz weiter weg vom Meer.",
                stillDryCanTry: "Immer noch trocken. Du kannst es noch einmal versuchen oder eine Frucht einsetzen.",
                noWaterYetHole: "Noch kein Wasser — das Loch ist jetzt tiefer. Du kannst weiter graben oder eine Frucht einsetzen.",
                needShovelFill: "Zum Zuschütten brauchst du eine Schaufel.",
                cantFillPit: "Diese Grube kannst du nicht zuschütten.",
                pitFilledWaterHole: "Grube zugeschüttet — das Wasserloch ist weg. Eine braune Erdfläche bleibt, wo es war.",
                pitFilledPatchBrown: "Grube zugeschüttet. Eine braune Erdfläche bleibt, wo das Loch war.",
                harvestPluralOwnTree: "+{harvest} {plural} von deinem eigenen {treeLabel}! Morgen trägt er wieder.",
                harvestPluralBushWill: "+{harvest} {plural} von deinem Strauch! Morgen trägt er wieder.",
                harvestPluralPalmWill: "+{harvest} {plural} von deiner Palme! In 2 Tagen trägt sie wieder."
            },
            playerClimbing: {
                tree: "Baum",
                wallSteepUnbrokenBut: "Die Wand ist steil und durchgehend — aber dafür bist du zu erschöpft. Ruhe dich erst aus.",
                climbUp: "Hochklettern",
                climbUpRock: "Am Fels weiterklettern",
                vinesWillHold: "Ab hier halten dich die Ranken.",
                dangerousBareRockAny: "Gefährlich: Am nackten Fels kann jeder Griff ausbrechen.",
                slideDown: "Hinunterrutschen",
                cancel: "Abbrechen",
                tooExhaustedRestFirst: "Dafür bist du zu erschöpft. Ruhe dich erst aus.",
                vinesHoldWellUp: "Die Ranken halten gut — hinauf mit W, seitlich mit A und D, hinunter mit S.",
                mossCracksGiveGood: "Moos und Risse geben guten Halt, aber ein Griff kann trotzdem brechen.",
                rockGoodGripCareful: "Griffiger Fels. Vorsicht: Jeder Griff kann brechen, müde oder bei Regen noch leichter.",
                carefulNameClimbingSlow: "Vorsicht, {name}: Du kommst nur langsam hoch und rutschst leicht ab. Moos, Risse oder Ranken halten besser.",
                whatWouldLikeDo: "Was möchtest du tun?",
                slideDownTrunkPurpose: "Bewusst am Stamm hinunterrutschen. Langsam hinunterklettern geht mit S oder dem Joystick nach unten.",
                stayUpDoNone: "Oben bleiben und nichts davon tun.",
                fellHeightMeterDrop: "Abgestürzt! {height} Meter tief — das hat wehgetan.",
                armsGiveOutFall: "Deine Arme geben nach — du stürzt!",
                slipOffSmoothRock: "Du rutschst am glatten Fels ab — du stürzt!",
                holdBreaksOffFall: "Der Griff bricht aus — du stürzt!",
                cantGetAnyHigher: "Hier geht es nicht weiter hinauf. Weiche mit A oder D zur Seite aus."
            },
            playerDownhill: {
                tooFastSlopeSlow: "Zu schnell für diesen Hang! Bremse ab, sonst rutschst du aus.",
                slippedSlidingDownSlope: "Ausgerutscht! Du rutschst den Hang hinunter.",
                fellTumblingDownSlope: "Gestürzt! Du überschlägst dich den Hang hinunter.",
                fellDownSteepSlope: "Du bist einen steilen Hang hinuntergestürzt. Geh dort langsam, und renne nie bergab, wenn es steil ist."
            },
            playerInput: {
                labelDontHaveOne: "{label} hast du noch nicht — herstellen mit Taste B ({cost}).",
                waterTooDeep: "Dafür ist das Wasser hier zu tief.",
                ceilingTooLowStand: "Hier ist es zu niedrig zum Aufstehen.",
                feetStuckSoftGround: "Deine Füße stecken fest — hier kannst du nicht springen. Geh weiter, bis der Boden fester wird.",
                backIslandLife: "Weiter geht es auf der Insel!",
                typeTwoNumbersExample: "Schreib zwei Zahlen, zum Beispiel 979 / −183.",
                placeText: "Nach {placeText}"
            },
            playerMovement: {
                tooHotCantGet: "Zu heiß! Näher kommst du an die Lava nicht heran.",
                tooExhaustedPullYourself: "Du bist zu erschöpft, um dich hochzuziehen.",
                exhaustedCantRunTake: "Du bist erschöpft und kannst nicht rennen. Ruhe dich aus oder setze dich hin (Taste X).",
                tooSteepWalkPress: "Zu steil zum Gehen. Drück dich an die Wand, dann greifst du zu und kletterst — aber an glattem Fels rutscht man leicht ab.",
                galeForceGustsWalking: "Sturmböen! Gegen den Wind kommst du langsamer voran. Im Wald und unter einem Dach bist du geschützt.",
                hardFallHurtYourself: "Harter Sturz! Du hast dir wehgetan — Kliffs sind gefährlich.",
                runningOutAirSurface: "Dir geht die Luft aus! Schnell auftauchen!"
            },
            restartDialog: {
                guestCantRestartOwn: "Als Gast kannst du nicht neu starten — dein eigener Spielstand bleibt, wie er ist. Trenne die Verbindung im Multiplayer-Dialog, um zurückzukehren.",
                cantRestartMultiplayerEnd: "Im Multiplayer kannst du nicht neu starten. Beende zuerst das Multiplayer-Spiel im Multiplayer-Dialog.",
                buildingNewIsland: "Neue Insel wird aufgebaut …",
                resettingEverything: "Alles wird zurückgesetzt …",
                ready: "Bereit!",
                freshStartCoconutAlready: "Neuer Versuch. Die Kokosnuss wartet schon — und deine Axt ist am Gürtel.",
                savedGameDeleted: "Spielstand gelöscht"
            },
            resting: {
                cantSitDownWater: "Im Wasser kannst du dich nicht hinsetzen.",
                tooSteepSitDown: "Hier ist es zu steil zum Hinsetzen. Suche dir einen flacheren Platz.",
                sitDownRestGet: "Du setzt dich hin und ruhst dich aus. Aufstehen mit Taste X."
            },
            rockWork: {
                veinNearlyEmptyFew: "Diese Ader ist fast leer. In ein paar Tagen legt der Berg wieder etwas frei.",
                n1StoneJustBarren: "+1 Stein — nur taubes Gestein, schlag weiter.",
                onlySplintersKeepStriking: "Nur Splitter, schlag weiter.",
                exhaustedTakeRestSit: "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).",
                plusStoneStoneRock: "Dazu +{stone} Stein aus der Felswand.",
                stoneStoneSpotWorn: "+{stone} Stein. Diese Stelle ist ausgelaugt. Die Risse zeigen es: Hier gibt es kaum noch etwas, bis sich der Fels in ein paar Tagen erholt. Suche dir eine andere Felswand.",
                spotWornOutCracks: "Diese Stelle ist ausgelaugt. Die Risse zeigen es: Hier gibt es kaum noch etwas, bis sich der Fels in ein paar Tagen erholt. Suche dir eine andere Felswand.",
                stoneStoneRockMined: "+{stone} Stein — Felsen abgebaut. Die Risse an der Wand werden tiefer.",
                labelAlreadyPrunedBranches: "{label} ist schon ausgelichtet — die Äste wachsen in ein paar Tagen nach.",
                branchesBranchesCutLabel: "+{branches} Äste von {label} abgeschnitten, ohne ihn zu fällen — noch {left} {left|Mal|Mal} möglich.",
                branchesBranchesCutLabelWithout: "+{branches} Äste von {label} abgeschnitten, ohne ihn zu fällen — jetzt ist er ausgelichtet, die Äste wachsen nach."
            },
            saveGame: {
                browserCantSaveGame: "Dein Browser kann den Spielstand gerade nicht speichern – der Speicher ist voll oder gesperrt.",
                saved: "✓ Gespeichert",
                savedGameComesNewer: "Dein Spielstand stammt aus einer neueren Version des Spiels. Lade die Seite neu, dann geht er weiter. Er bleibt auch aufgehoben, wenn du hier neu beginnst.",
                savedGameDamagedCant: "Dein Spielstand ist beschädigt und lässt sich nicht laden. Eine Kopie bleibt aufgehoben, du beginnst neu.",
                savedGameCouldNot: "Dein Spielstand konnte nicht geladen werden. Er bleibt aufgehoben und lässt sich zurückholen, sobald eine neue Version des Spiels da ist.",
                startOver: "Neu anfangen",
                oldSavedGameNo: "Alter Spielstand passt nicht mehr zur Insel – du beginnst neu. Mehr unter „Neuigkeiten“.",
                letsGo: "Los geht's!",
                continue: "Weiter spielen",
                savedDateTime: "gespeichert am {date} um {time}",
                savedGameDayDay: "Spielstand: Tag {day}"
            },
            settings: {
                walkForward: "Vorwärts gehen",
                movement: "Bewegen",
                walkBackward: "Rückwärts gehen",
                walkLeft: "Links gehen",
                walkRight: "Rechts gehen",
                jumpSurface: "Springen / auftauchen",
                run: "Rennen",
                crouchDive: "Ducken / tauchen",
                lieDownCrawl: "Hinlegen / kriechen",
                firstPersonThirdPerson: "Sicht durch die Augen / von hinten",
                actionGatherBuildSleep: "Aktion (fällen, bauen, schlafen …)",
                actions: "Aktionen",
                optionsMenu: "Werkzeug umschalten",
                collect: "Sammeln (aufsammeln, pflücken …)",
                drinkFillVesselRotate: "Trinken / Gefäß füllen / Bauteil drehen",
                lightPutOutTorch: "Fackel anzünden / löschen",
                sitDownStandUp: "Hinsetzen / aufstehen",
                switchTool: "Werkzeug wechseln",
                buildCraft: "Bauen & Herstellen",
                menus: "Menüs",
                inventory: "Inventar",
                logbook: "Logbuch",
                islandMap: "Inselkarte",
                text: "—",
                space: "Leertaste",
                leftShift: "Shift links",
                rightShift: "Shift rechts",
                leftCtrl: "Strg links",
                rightCtrl: "Strg rechts",
                backspace: "Rücktaste",
                del: "Entf",
                ins: "Einfg",
                home: "Pos 1",
                end: "Ende",
                page: "Bild ↑",
                page2: "Bild ↓",
                numSlice: "Num {slice}"
            },
            sleeping: {
                hhMmMin: "{hh} Std. {mm} Min.",
                hhHh: "{hh} {hh|Stunde|Stunden}",
                mmMin: "{mm} Min.",
                howLongWouldLike: "Wie lange möchtest du schlafen?",
                dayDaySeasonClock: "Jetzt ist Tag {day} · {season}, {clock} Uhr.",
                wakeUpDayWake: "Aufwachen: Tag {wakeDay} · {season}, {clock} Uhr · Schlafdauer {duration}",
                cancel: "Abbrechen",
                dontSleepAfterAll: "Doch nicht schlafen.",
                goodMorningSleptDuration: "Guten Morgen! Du hast {duration} geschlafen und wachst auf: Tag {day} · {season}, {clock} Uhr.",
                sleptDurationWakeUp: "Du hast {duration} geschlafen und wachst auf: Tag {day} · {season}, {clock} Uhr."
            },
            softGround: {
                mud: "Matsch",
                mire: "Morast",
                bog: "Moor",
                gravel: "Kies"
            },
            storagePanel: {
                haveNoLabelStore: "Du hast keine {label} zum Einlagern dabei.",
                labelNotBelt: "{label} hast du nicht am Gürtel.",
                labelAlreadyBelt: "{label} hast du schon am Gürtel.",
                all: "Alle",
                storeAllPlural: "Einlagern: alle {plural}",
                takeOutAllPlural: "Entnehmen: alle {plural}",
                storeAmountPlural: "Einlagern: {amount} {plural}",
                takeOutAmountPlural: "Entnehmen: {amount} {plural}",
                store: "Einlagern",
                takeOut: "Entnehmen"
            },
            treePlanting: {
                giantSpruce: "Riesenfichte",
                giantTree: "Riesenbaum"
            },
            treeSpecies: {
                sapling: "Junge {name}",
                saplingMasc: "Junger {name}",
                huge: "Alte {name}",
                hugeMasc: "Alter {name}",
                ancient: "Uralte {name}",
                ancientMasc: "Uralter {name}"
            },
            treeWork: {
                needKnifeBirchBark: "Für Birkenrinde brauchst du ein Messer (1 Holz, 1 Stein — Taste B).",
                exhaustedTakeRestSit: "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).",
                labelAlreadyStrippedBark: "{label} ist schon abgeschält — die Rinde wächst in wenigen Tagen nach.",
                n1BirchBarkBirch: "+1 Birkenrinde — an dieser Birke geht noch {left} {left|Streifen|Streifen}.",
                n1BirchBarkBirchStripped: "+1 Birkenrinde — diese Birke ist jetzt abgeschält, die Rinde wächst nach.",
                labelAncientGiantTrunk: "{label} ist ein uralter Riese — der Stamm ist viel zu dick für Axt, normale Säge oder Machete. Nur die Bandsäge kommt da durch (Taste Q durchwechseln oder Inventar; herstellen aus 3 Holz, 2 Ästen und 2 Eisenerz, Taste B).",
                labelFallingGiantTrunk: "{label} fällt! Der Riesenstamm liegt — zerlege ihn Stück für Stück, mit der Bandsäge gibt es am meisten Holz.",
                bandSawEatsWay: "Die Bandsäge frisst sich durch den Riesenstamm — noch {blows} Durchgänge.",
                bandSawEatsWayThrough: "Die Bandsäge frisst sich durch den Riesenstamm — die Kerbe wird tiefer, noch {blows} Durchgänge."
            },
            weather: {
                clear: "Heiter",
                partlyCloudy: "Leicht bewölkt",
                overcast: "Bedeckt",
                fog: "Nebel",
                drizzle: "Nieselregen",
                rain: "Regen",
                thunderstorm: "Gewitter",
                blizzard: "Schneesturm",
                snowfall: "Schneefall"
            },
            compass: {
                north: "N",
                east: "O",
                south: "S",
                west: "W"
            },
            signs: {
                morgenstern: "MORGENSTERN",
                albatros: "ALBATROS",
                aurora: "AURORA"
            },
            mineSigns: {
                name: "SANKT BARBARA",
                office: "GRUBENKONTOR",
                entrance: "GRUBE ST. BARBARA"
            },
            page: {
                chatHistory: "Chatverlauf",
                chatMessage: "Chatnachricht",
                openChat: "Chat öffnen",
                language: "Sprache",
                languageAuto: "Automatisch",
                languageNote: "„Automatisch“ nimmt die Sprache deines Browsers. Beim Umschalten wird gespeichert und das Spiel neu geladen.",
                menuBar: "Menüleiste",
                openSettings: "Einstellungen öffnen",
                map: "Karte",
                settings: "Einstellungen",
                air: "Luft",
                enlargeIslandMap: "Inselkarte vergrößern",
                legend: "Zeichen",
                closeMap: "Karte schließen",
                deleteWaypoint: "Wegpunkt löschen",
                place: "Ort",
                go: "Hin",
                menus: "Menüs",
                buildCraftKey: "Bauen und herstellen (Taste B)",
                buildAmpCraft: "Bauen &amp; Herstellen (B)",
                inventoryKey: "Inventar (Taste I)",
                inventory: "Inventar (I)",
                openLogbookKey: "Logbuch öffnen (Taste L)",
                logbook: "Logbuch (L)",
                toolBelt: "Werkzeuggürtel",
                inventory2: "Inventar",
                inventoryCategories: "Inventar-Kategorien",
                closeInventory: "Inventar schließen",
                conditionHealthHungerThirst: "Deine Werte: Gesundheit, Hunger, Durst und Ausdauer",
                health: "Gesundheit",
                hunger: "Hunger",
                thirst: "Durst",
                stamina: "Ausdauer",
                logbook2: "Logbuch",
                closeLogbook: "Logbuch schließen",
                logbookChapters: "Logbuch-Kapitel",
                tasks: "Aufgaben",
                discoveries: "Entdeckungen",
                notes: "Notizen",
                ownNotesExampleWhere: "Deine eigenen Notizen — zum Beispiel, wo du was gebaut oder gefunden hast. Sie werden automatisch mit dem Spielstand gespeichert.",
                notes2: "Deine Notizen",
                write: "Hier kannst du schreiben …",
                closeEsc: "Schließen mit L, Esc oder dem ✕.",
                continue: "Weiter",
                hole: "Loch",
                closeMenu: "Menü schließen",
                chooseTappingNumberKey: "Auswählen mit Tippen oder Zahlentaste. Schließen mit E, Esc oder dem ✕.",
                controls: "Steuerung",
                buildCraft: "Bauen und Herstellen",
                buildCategories: "Baukategorien",
                buildCraft2: "Bauen & Herstellen",
                closeBuildMenu: "Bau-Menü schließen",
                material: "Material",
                cabinet: "Schrank",
                closeCabinet: "Schrank schließen",
                eachSlotHoldsUp: "Jedes Fach fasst bis zu 20 Stück einer Sorte. Hergestelltes und seltene Funde stehen hier, sobald du sie einmal hattest. Werkzeuge und Trinkgefäß bleiben bei dir.",
                kind: "Sorte",
                store: "Einlagern",
                takeOut: "Entnehmen",
                closeEscContentsSaved: "Schließen mit E, Esc oder dem ✕. Der Inhalt wird automatisch gespeichert.",
                buildingIsland: "Insel wird aufgebaut",
                stranded: "Gestrandet",
                inselAdventure: "Insel <br><span class=\"accent\">Adventure</span>",
                washedAshore: "hier an Land gespült",
                buildingIsland2: "Insel wird aufgebaut …",
                progressBuildingIsland: "Fortschritt beim Aufbau der Insel",
                name: "Dein Name:",
                matthias: "z. B. Matthias",
                startMenu: "Startmenü",
                letsGo: "Los geht's!",
                playTogether: "Zusammen spielen",
                news: "Neuigkeiten",
                restoreKeptSavedGame: "Aufgehobenen Spielstand zurückholen",
                gameSavedAutomaticallyWill: "Dein Spielstand wird automatisch gespeichert. Einstellungen, Steuerung und Hilfe öffnest du im Spiel mit Esc, am Handy mit dem Zahnrad oben rechts.",
                startOver: "Neu anfangen",
                helpControls2: "Hilfe und Steuerung",
                closeHelp: "Hilfe schließen",
                movingLookingAround: "Bewegen und umsehen",
                walkAroundArrowKeys: "[W A S D|move] umhergehen (auch Pfeiltasten)",
                sameButStayWhere: "[Linksklick] = Werkzeug benutzen: fällen, graben, hämmern, schneiden, angeln; gedrückt halten wiederholt die Arbeit; mit Bogen, Speer und Angel zielst du so lange und lässt zum Schießen, Werfen oder Auswerfen los. Mit leerer Hand macht er dasselbe wie [E|interact] · [Maus] ziehen = umsehen, Mausrad = Kameraabstand · [V|view] oder ganz hineinzoomen = durch die Augen der Figur sehen, nochmal oder herauszoomen = wieder von hinten · [Mittelklick] = Maus fangen und ohne Taste umsehen, nochmal oder [Esc] lässt sie los. Beim Steuern mit der Maus zeigt ein kleiner weißer Punkt in der Bildmitte, wohin du zielst",
                leftStickWalkRight: "[Gamepad] linker Stick = gehen, in Kurven dreht sich die Kamera mit, nach hinten läuft die Figur auf dich zu; rechter Stick = umsehen, dann folgt die Kamera erst drei Sekunden nach dem Loslassen wieder von selbst; [A] = springen und auftauchen, [B] = interagieren und sammeln; gibt es hier mehreres zu tun, öffnet sich eine Auswahl, [X] = Werkzeug umschalten (Schaufel, Hammer), [Y] = ducken und tauchen; beim Bauen, Klettern und Zielen wechselt ihre Bedeutung, unten rechts steht immer, was sie gerade tun. [Linken Stick drücken] = hinsetzen, essen und Fackel, alles auf denselben vier Tasten; [B] führt zurück. [LT] = rennen und schneller schwimmen, solange du die Taste hältst, [RT] = Werkzeug benutzen; bei Bogen, Speer und Angel halten zum Zielen und loslassen zum Schießen, Werfen oder Auswerfen, [LB/RB] = Werkzeug wechseln, rechten Stick drücken = Sicht wechseln, [Select/View] = Karte auf und zu. In allen Menüs wandert ein heller Rahmen mit dem linken Stick oder dem Steuerkreuz von Knopf zu Knopf: [A] = auswählen, [B] = zurück, [LB/RB] = nächste Seite, [LT/RT] = nächster Reiter, rechter Stick = Text blättern; auf einem Regler ändern links und rechts den Wert. Auf der Karte verschieben beide Sticks das Blatt unter dem roten Punkt in der Mitte: [A] = Wegpunkt dort setzen, [X] = Wegpunkt löschen, [LT/RT] = Zoom",
                keysGamepadTouchTarget: "Mit Tasten, Gamepad oder Touch wird das Ziel vor dir automatisch ausgewählt und dezent markiert; die zuletzt benutzte Steuerung entscheidet, ob Punkt oder Markierung gilt",
                runCostsStaminaJump: "[Shift|sprint] rennen (kostet Ausdauer) · [␣|jump] springen; im Gehen landest du auf Steinen, Stümpfen und Stämmen, im Rennen springst du drüber. Vor einem Vorsprung, einer Mauer oder einem großen Stein (bis knapp drei Meter) greifst du beim Springen nach der Kante und ziehst dich hoch. Im Matsch und Morast bleiben Sprünge so niedrig, wie der Boden dich langsam macht; im Moor stecken die Füße fest und Springen geht gar nicht",
                crouchSneakLieDown: "[C|crouch] ducken und schleichen · [H|prone] hinlegen und kriechen · nochmal drücken oder [␣|jump] = aufstehen. Geduckt bemerken dich Tiere viel später, im hohen Gras und am Bauch noch später — so kommst du an Hirsche, Wildschweine und Leguane heran",
                waterHoldDiveSurface: "Im Wasser: [C|crouch] gedrückt halten = tauchen · [␣|jump] = auftauchen (Luft beachten!)",
                steepUnbrokenRockFace: "An einer steilen, durchgehenden Felswand greifst du von selbst zu, wenn du dich dagegen drückst (oder mit [E|interact]): [W]/[S] klettern, [A]/[D] seitlich, [E|interact] loslassen. Ranken, Moos und Risse halten gut; glatter Fels ist langsam, kostet mehr Ausdauer und du rutschst leicht ab — müde oder bei Regen noch leichter. Ein niedriger Vorsprung bleibt Sache des Sprungs: Davor springen, dann ziehst du dich an der Kante hoch",
                climbTrunkTopPalm: "[W S|climb] am Stamm klettern; an einer Palme erntet [E|interact] oben die Kokosnüsse, an einem Apfelbaum oben alle Äpfel, die noch hängen — [E|interact] rutscht dabei nie hinunter, hinunter geht es bewusst mit [S] oder der Auswahl [G|choice]",
                treeLeanLadderAgainst: "[E|interact] an einem Baum: eine Leiter anlehnen oder wieder abnehmen (3 Holz, 4 Äste, 2 Seile) — damit steigst du doppelt so schnell hinauf. Das geht auch an Felswänden: Reicht sie nicht bis zur Kante, setzt du am oberen Ende mit [G|choice] die nächste an. Oben in der Krone bindet [G|choice] ein Seil fest (4 Grasbüschel oder 3 Schilf): daran kommst du jederzeit schnell hinauf und hinunter",
                appleTreeShakeTrunk: "[E|interact] an einem Apfelbaum: in der Auswahl den Stamm schütteln, dann fallen ein paar Äpfel herunter und du hebst sie mit [F|collect] vom Boden auf. Das geht mehrmals, jedes Mal fallen weniger — alle bekommst du vom Boden nie, der Rest hängt zu fest. Für den Rest kletterst du hinauf, auch das steht in der Auswahl von [E|interact], und erntest oben mit [E|interact] alle übrigen Äpfel. Jeder Apfelbaum trägt 10 bis 20 Äpfel, gepflückte wachsen über die nächsten Tage nach — auch an deinem eigenen gepflanzten Apfelbaum",
                anotherFruitNutTree: "[F|collect] an einem anderen Obst- oder Nussbaum (Birne, Pflaume, Kirsche, Orange, Walnuss, Kastanie, Haselnuss): die Früchte pflücken — nur die Früchte verschwinden, der Baum bleibt stehen. Jede Art kannst du essen, einlagern und in einer Grube pflanzen",
                chooseHandAxeShovel: "[0–9] Hand / Axt / Schaufel / Hammer / Angel / Messer / Säge / Bogen / Speer / Sichel wählen; [Q|toolCycle] wechselt durch alle Werkzeuge und erreicht so auch Handschaufel, Machete, Bandsäge, Hacke, Sense und Kescher (oder im Inventar antippen) — beim Schwimmen und Tauchen wird das Werkzeug automatisch weggesteckt und an Land wieder ausgerüstet. [Linksklick], [E|interact] und [F|collect] wirken nur in einem Sektor nach vorne, so weit, wie das Werkzeug in deiner Hand reicht — liegt kein gültiges Ziel darin, schwingt das Werkzeug ins Leere, nie hinter dich",
                actions: "Aktionen",
                gatherFellDigOpen: "Werkzeug, Interagieren und Sammeln sind getrennt: [Linksklick] benutzt das Werkzeug in der Hand (fällen, graben, Felsen zertrümmern, mähen, angeln); [F|collect] sammelt nur auf, was herumliegt — Holz, Stein, Kokosnüsse und Beeren am Boden, Pilze, Blumen und Kräuter, Muscheln, Seesterne, Krabben und Fische am Ufer, gefallene Äpfel, Pfeile und den Speer wieder aufheben, Funde und Relikte mitnehmen und die Fischreuse leeren. [E|interact] interagiert mit dem, was da ist: Türen / klettern / trinken / kochen / Schrank oder Kiste öffnen (dort auch Werkzeuge und Waffen einlagern und wieder entnehmen — eingelagert sind sie nicht am Gürtel) / schlafen. Gibt es mehreres zu tun, zum Beispiel an einem Baum, öffnet sich eine Auswahl; gibt es nichts, benutzt auch [E|interact] das Werkzeug; am Loch öffnet E das Auswahlmenü (Frucht einsetzen und zugraben, nach Wasser graben oder Grube zuschütten). [Linksklick], [E|interact] oder [F|collect] gedrückt halten (am Handy der Werkzeugknopf oder B, am Gamepad RT oder B) wiederholt die Arbeit — Sägen, Hacken, Hämmern, Sammeln —, solange ein passendes Ziel in Reichweite ist und die Ausdauer reicht; Loslassen, Werkzeugwechsel oder ein Dialog beendet das Wiederholen",
                shoreFishingRodCast: "[Linksklick] am Ufer mit Angel: halten zum Zielen, loslassen zum Auswerfen, und beim Biss mit einem Klick einholen — dafür brauchst du Regenwürmer als Köder, die du mit der Schaufel auf einer Wiese ausgräbst; ein Wurm hängt automatisch am Haken, die Fische nibbeln daran und der Schwimmer wackelt, beim Biss tanzt er und du holst mit Linksklick ein; ohne Köder beißt kein Fisch; am Strand nimmst du mit [F|collect] Muschel, Seestern oder Krebs auf und pflückst Blumen und Schwammerl; an ruhigen Ufern mit Seerosen: Frösche mit dem Kescher fangen (geduckt anschleichen), im flachen Wasser auch Fische, ganz ohne Köder, und auf Blumenwiesen Schmetterlinge mit dem Kescher fangen (am leichtesten, wenn sie auf einer Blüte sitzen; im Inventar wieder freilassen); mit Messer an einer Birke: Birkenrinde schneiden; mit [E|interact] am Lagerfeuer: Fisch, Fleisch, Krebse und Frösche am Stock grillen oder zu zweit in der Pfanne braten (Pfanne: 1 Eisenbarren + 1 Ast in der Schmiede), Birkenkleber herstellen; am Schmelzofen: Ziegel brennen (2 Lehm + 1 Holz, 1 Holzkohle oder 1 Kohle = 2 Ziegel, mit Holzkohle 3); an der Köhlerei: Holzkohle machen (3 Holz = 2 Holzkohle); an der Schmiede: Erz zu Barren schmelzen und Metallteile schmieden; am Räucherofen: Fisch, Fleisch und Krebse räuchern; an der Salzsiedepfanne: Salz sieden; mit leerer Hand im Flachwasser: Fischreuse auslegen, an der Reuse leerst du den Fang mit [F|collect]; am Lagerfeuer mit 2 Mehl: Brot backen",
                trunkGroundFelledBlown: "[Linksklick] an einem liegenden Stamm (gefällt, umgestürzt oder altes Totholz): mit Säge (6) oder Axt (1) Stück für Stück zerlegen — jedes Stück gibt Holz und der Stamm wird sichtbar kürzer, die Säge gibt mehr Holz je Stück",
                hammer3StonesStone: "[Linksklick] mit Hammer (3) an Steinen, Steinhaufen und großen Felsen: zertrümmern und Stein gewinnen; an einer steilen Felswand: Felsen abbauen — Stein und seltene Bonusmaterialien (Kohle, Quarz, Erze, Schwefel, sehr selten Gold). Risse bleiben an der Wand; eine ausgelaugte Stelle gibt kaum noch etwas und erholt sich über Tage. Auch zertrümmerte Felsen geben selten solche Funde",
                holdBow7Spear: "[Linksklick] mit Bogen (7), Speer (8) oder Angel (4) gedrückt halten: Die Kamera rückt zur Seite über die Schulter, und weiße Punkte zeigen die Flugbahn samt Ring an der Stelle, wo Pfeil, Speer oder Schwimmer landen wird; mit der Angel ist er rot, wo kein tiefes Wasser ist. Mit Maus, Pfeiltasten, Gamepad (rechter Stick, RT spannt) oder Finger zielen — hoch/runter hebt und senkt den Schuss —, Loslassen schießt, wirft oder wirft aus, und die Kamera bleibt noch zwei Sekunden stehen, damit du siehst, wo der Schuss landet: Je länger du hältst, desto schneller und flacher fliegt es. [Esc] oder rechte Maustaste senkt die Waffe ohne Schuss; im Wasser, beim Klettern und im Liegen geht Zielen nicht. Pfeile stecken in Boden und Bäumen und lassen sich mit [F|collect] wieder aufheben (Pfeile aus Ast, Stein und Grasbüschel, Taste B). Mit dem Speer stößt du bei einem Tier ganz nah zu, statt zu werfen; nach einem Wurf hebst du ihn mit [F|collect] wieder auf. Hirsche, Wildschweine und Leguane bleiben als Beute liegen: mit [E|interact] zerlegst du sie (Messer nötig) und bekommst rohes Fleisch — am Lagerfeuer wird daraus ein Braten, im Räucherofen geräuchertes Fleisch. Bei ahnungslosen Tieren wirkt ein Treffer stärker, also schleiche dich geduckt an ([C|crouch]). Fische im Wasser kannst du auch treffen",
                sickle9CutReeds: "[Linksklick] mit Sichel (9): Schilf und Gras schnell schneiden. Gras bremst dich, bis du es mit Sichel oder Machete freischneidest. Mit Machete ([Q|toolCycle]) an einem Baum: Äste abschneiden, ohne ihn zu fällen. Mit Handschaufel ([Q|toolCycle]): klein graben und Lehm suchen — großes Loch und Brunnen gehen nur mit der Schaufel (2)",
                veryLargeAncientGiant: "Die ganz großen, uralten Riesenbäume sind zu dick für Axt, normale Säge und Machete — nur die <b>Bandsäge</b> ([Q|toolCycle] durchwechseln, herstellen aus 3 Holz, 2 Ästen und 2 Eisenerz) fällt sie, Durchgang für Durchgang mit sichtbarer Kerbe. Am liegenden Riesenstamm gibt sie am meisten Holz.",
                optionsMenuWhenMore: "[G|choice] Werkzeug umschalten: die Schaufel zwischen Loch graben, Graben ziehen und Erde aufschütten (die Punkte am Gürtel zeigen, was gerade gilt), der Hammer öffnet die Bauteile. Auf einem Baum oder an einer Leiter öffnet [G|choice] die Auswahl",
                collectAndEat: "[F|collect] sammeln (siehe oben); gegessen wird im Inventar ([I|inventory]) oder am Handy und Gamepad mit „Essen“ unter den weiteren Aktionen",
                drinkFillDrinkingVessel: "[R|drink] trinken / Trinkgefäß füllen",
                lightPutOutCrafted: "[T|torch] hergestellte Fackel anzünden / löschen (verbraucht 1 Fackel, brennt fünf Minuten; Fackeln aus 1 Birkenkleber + 1 Holz = 2 Stück, Taste B, Versorgung)",
                sitDownStandUp: "[X|rest] hinsetzen / aufstehen",
                matBedSleepEven: "[E|interact] an Matte oder Bett = schlafen, auch am Tag; im Dialog „Wie lange möchtest du schlafen?“ Dauer wählen (Zahlentaste oder Klicken, Esc bricht ab)",
                menusMap: "Menüs und Karte",
                openCloseInventoryTabs: "[I|inventory] Inventar öffnen / schließen, mit Reitern: Alle, Nahrung, Materialien, Werkzeuge, Baustoffe, Sonstiges. Seltene Funde erscheinen erst, wenn du sie zum ersten Mal gefunden hast",
                buildCraftIconLeft: "[B|build] bauen & herstellen (oder Symbol links); Zahlentasten 1–7 bauen im Menü",
                chooseHoeTillsField: "[Q|toolCycle] Hacke wählen: mit [Linksklick] ein Feld umackern, [E|interact] sät ein Korn; [Q|toolCycle] Sense wählen: reifes Getreide ernten und Gras mähen. Körner gibt es in wildem Getreide und alten Tonkrügen",
                hammerChoosePartsPlaces: "[G|choice] mit dem Hammer: Bauteile wählen; [Linksklick] setzt das Teil, [G|choice] oder [R|drink] dreht es, [Esc] beendet das Bauen; [Linksklick] auf ein fertiges Teil: ausbauen oder abreißen",
                openCloseLogbookTasks: "[L|logbook] Logbuch öffnen / schließen: Aufgaben mit Fortschritt, Entdeckungen und eigene Notizen, die im Spielstand gespeichert werden",
                enlargeCloseIslandMap: "[M|map] Inselkarte groß / schließen; auf der großen Karte klicken setzt einen Wegpunkt (erneut klicken verschiebt ihn, Marker oder „Wegpunkt löschen“ entfernt ihn) — oben zeigen Pfeil und Meterzahl die Richtung zum Wegpunkt. Nur mit Debug-Modus (Einstellungen) bringt dich zum Testen [F12] direkt zum roten Kreuz, auf Bodenniveau (im tiefen Wasser schwimmst du dort); ohne Kreuz passiert nichts. Dann steht oben links auch das Feld „Ort“, in dem du mit zwei Zahlen wie 979 / −183 und „Hin“ direkt dorthin springst; setzt du einen Wegpunkt, stehen seine Zahlen schon darin. An der Maus stehen die Koordinaten des Ortes darunter, und alle findbaren Orte und Ruinen stehen auf der Karte, die noch nicht entdeckten rot geschrieben und mit Zettel samt Koordinaten",
                performanceDisplayOffThen: "[Umschalt + P] Leistungsanzeige ein / aus, [P] misst dann, was am meisten Zeit kostet",
                openCloseHelp: "[?] diese Hilfe öffnen / schließen",
                settingsTopRightGraphics: "[⚙] Einstellungen (am Handy unten rechts): Grafikqualität, Debug-Modus, Tastenbelegung, Neu starten und Spiel beenden (mit Speichern zurück ins Startmenü)",
                closeOpenMenu: "[Esc] offenes Menü schließen; ist keines offen, kommen die Einstellungen",
                touchControls: "Touch-Steuerung",
                bottomLeftWalkAround: "[Joystick] links unten = umhergehen; ziehst du den Finger über den Rand hinaus, rennst du und schwimmst schneller, und der Rand leuchtet",
                acrossScreenLookAround: "[Wischen] auf dem Bild = umsehen",
                tapBottomChooseHand: "[Werkzeuggürtel] unten antippen = er klappt auf; nach links oder rechts wischen und Hand / Werkzeug antippen; im Wasser wird das Werkzeug weggesteckt und an Land wieder ausgerüstet",
                tapTwiceChooseParts: "Mit dem Hammer in der Hand [X] = Bauteile wählen; dann „Bauen“, „Drehen“ und „Fertig“ rechts",
                buildInventoryLogbookTasks: "[Lederknöpfe] links, am Handy neben der Karte: bauen, Inventar, Logbuch (Aufgaben, Entdeckungen, Notizen)",
                rightActionAlsoCast: "[Großer Knopf rechts] = das Werkzeug benutzen, das darauf zu sehen ist; gedrückt halten wiederholt die Arbeit, bei Bogen, Speer und Angel zielst du, solange du hältst, und schießt, wirfst oder wirfst aus, sobald du loslässt. [Vier Knöpfe daneben], dieselben wie am Gamepad: [A] = springen, [B] = interagieren und sammeln, was herumliegt; gibt es mehreres zu tun, steht die Auswahl auf den Knöpfen, [X] = Werkzeug umschalten (Schaufel, Hammer), [Y] = ducken, noch einmal = hinlegen; im Wasser taucht [Y] und [A] taucht auf. Beim Bauen, Klettern und Zielen wechselt ihre Bedeutung, sie steht immer dabei; was gerade nicht geht, ist blass. [Knopf mit den Punkten] = hinsetzen, essen und Fackel, alles auf denselben vier Knöpfen; [B] führt zurück. An einer Palme erntet [B] oben Kokosnüsse, an einem Apfelbaum schüttelt [B] unten den Stamm und erntet oben alle übrigen Äpfel, [Y] rutscht die Palme hinunter",
                tapViewLargeTapping: "[Karte] antippen = groß ansehen; auf der großen Karte tippen setzt einen Wegpunkt, Marker antippen oder „Wegpunkt löschen“ entfernt ihn, nur mit Debug-Modus (Einstellungen) bringt dich „Hin“ neben dem Feld „Ort“ zum Testen direkt dorthin, ✕ schließt die Karte; Pfeil und Meterzahl oben zeigen den Weg",
                topRightHelpGear: "[?] = diese Hilfe; du findest sie auch über den runden Knopf mit dem Fragezeichen am Rand jedes Dialogs, am Handy zum Beispiel nach einem Tipp auf das Zahnrad oben rechts",
                goodKnow: "Gut zu wissen",
                testingStartAllTools: "Zum Testen startest du mit allen Werkzeugen am Gürtel (Axt, Schaufel, Hammer, Angel, Messer, Säge, Bogen, Speer, Sichel, Handschaufel, Machete, Bandsäge, Hacke und Sense), einem gefüllten Trinkgefäß und je 5 Stück von den bekannten Gegenständen im Inventar — seltene Bonusmaterialien, Fleisch, Ziegel, Holzkohle, Barren und Metallteile musst du erst finden beziehungsweise herstellen, sie sind vorher im Inventar gar nicht zu sehen. Fälle Bäume für Holz und zerlege den liegenden Stamm danach mit Säge oder Axt in Stücke.",
                watchHungerThirstStamina: "Achte auf Hunger, Durst und Ausdauer: Rennen kannst du, solange die Ausdauer reicht, aber hungrig oder durstig geht sie doppelt so schnell zu Ende. Trinke an Flüssen, Seen, Brunnen und Wasserlöchern, ruhe dich aus und setze dich zum Erholen hin.",
                birchesWhiteBarkGrow: "Birken mit weißer Rinde wachsen in Hainen an feuchten Waldrändern: Mit einem Messer (1 Holz, 1 Stein) schneidest du Birkenrinde, Lehm findest du beim Graben in feuchter Erde nahe am Wasser, daraus formst du ein Tongefäß und schmilzt am Lagerfeuer Birkenkleber aus.",
                buildFurnace10Stone: "Einen Schmelzofen baust du aus 10 Stein und 2 Lehm (Hammer nötig, Taste B, Versorgung). Darin brennst du mit E Ziegel aus 2 Lehm und 1 Holz, 1 Holzkohle oder 1 Kohle (ergibt 2, mit Holzkohle 3) — Baustoff für Fundamente und Wände aus Stein bei den Bauteilen. Der Ofen glüht beim Brennen und bleibt eine Weile heiß.",
                charcoalKiln8Wood: "In der Köhlerei (8 Holz, 4 Stein, 2 Lehm) verkohlt Holz langsam zu Holzkohle — der Meiler raucht dabei. In der Schmiede (8 Stein, 6 Holz, 4 Lehm) schmilzt du mit Holzkohle oder Kohle Eisenerz und Kupfererz zu Barren und schmiedest am Amboss Metallteile für Türen, Böden und Treppen aus Stein. Holz allein wird zum Schmelzen nicht heiß genug.",
                buildSmokehouse6Stone: "Einen Räucherofen baust du aus 6 Stein, 6 Holz und 3 Lehm (Hammer nötig, Taste B, Versorgung). In seiner Räucherkammer hängst du mit E je 2 rohe Fische, 2-mal rohes Fleisch oder 2 rohe Krebse über 1 Holz oder 1 Holzkohle in den Rauch — bleib in der Nähe, bis es fertig ist. Geräuchertes macht deutlich satter als Rohes und lässt sich im Schrank als Vorrat einlagern. Beim Räuchern steigt Rauch aus dem Schornstein und die Feuerstelle glüht.",
                weaveFishTrap4: "Eine Fischreuse flechtest du aus 4 Ästen und 4 Schilf (Taste B, Versorgung) und legst sie im Flachwasser von Meer, Fluss oder See aus — im Inventar oder mit leerer Hand und E, wenn du aufs Wasser schaust. Sie fängt von selbst Fische und im Meer auch Krebse, am besten dort, wo du Fische siehst; Schwimmer und Stange markieren die Stelle, auch auf der Karte. Mit F leerst du sie, mit E reparierst du das Geflecht (2 Schilf, 1 Ast) oder packst sie wieder ein. Nach einigen Leerungen ist sie abgenutzt und fängt nichts mehr, bis du sie reparierst.",
                buildSaltPan6: "Eine Salzsiedepfanne baust du aus 6 Stein, 4 Lehm und 2 Holz (Hammer nötig, Taste B, Versorgung) — nahe am Meer, denn gesiedet wird Meerwasser: Mit E kochst du es über 1 Holz oder 1 Holzkohle zu 2 Salz ein, bleib in der Nähe, bis es fertig ist. Mit 1 Salz salzt du 2 Fische oder 2-mal rohes Fleisch; gesalzen macht es deutlich satter als roh und hält als Vorrat im Schrank, macht aber durstig.",
                grind3GrainInto: "Aus 3 Körnern mahlst du Mehl (Taste B, Versorgung); am Lagerfeuer backst du aus 2 Mehl ein Brot — bleib in der Nähe, bis es fertig ist. Brot macht richtig satt und lässt sich im Schrank als Vorrat einlagern.",
                palmsOnlyGrowBeach: "Palmen wachsen nur am Strand, Kokosnüsse liegen direkt unter ihnen. Schwammerl wachsen nur im dichten Wald — der rote Fliegenpilz ist giftig!",
                springSummerFallWinter: "Frühling, Sommer, Herbst und Winter dauern je 15 Spieltage, Tag 1 beginnt im Frühling. Die Jahreszeit steht oben neben dem Tag. Im späten Frühling, im Sommer und im frühen Herbst sind die Nächte warm und tun dir nichts; sonst brauchst du nachts ein Lagerfeuer oder ein Dach. Es regnet eher selten, im Herbst liegt oft Nebel, im Winter regnet es am meisten — Schnee fällt nur oben am Berggipfel.",
                gameSavedAutomatically: "Dein Spielstand wird automatisch gespeichert.",
                multiplayerEnterNameStart: "<b>Multiplayer:</b> Deinen Namen gibst du im Startmenü ein; er wird auf diesem Gerät gespeichert und steht im Multiplayer über deinem Kopf, damit dich die anderen erkennen — im Einzelspieler wird er nicht angezeigt. Jeder Spieler bekommt außerdem eine eigene Kleidungsfarbe, die alle gleich sehen. Über „Multiplayer“ oben rechts hostest du ein Spiel und bekommst einen Raumcode (z. B. INSEL-7K3P), den du deinen Mitspielern gibst — sie treten mit dem Code bei, bis zu 4 Spieler. Die Verbindung läuft direkt zwischen den Browsern (WebRTC), ohne eigenen Server. Die Welt des Gastgebers gilt für alle; als Gast wird dein eigener Spielstand nicht überschrieben. Gefällte Bäume, gesammelte Sachen und Gebautes sehen alle. Chatten geht wie in einem MMO: <b>Enter</b> öffnet die Textzeile über dem Werkzeuggürtel, noch einmal Enter schickt die Nachricht an alle, Esc bricht ab — die letzten Nachrichten stehen eine Weile darüber und blenden dann aus. Auf dem Handy öffnet der Knopf „Chat“ über dem Gürtel dieselbe Zeile, und im Multiplayer-Dialog steht der längere Verlauf. Schließt der Gastgeber das Spiel, endet die Runde für alle.",
                closeSettings: "Einstellungen schließen",
                graphics: "Grafik",
                automaticAdaptsQualityDevice: "„Automatisch“ passt die Qualität an dein Gerät und die Bildrate an. Eine feste Stufe bleibt, wie du sie wählst; ist sie zu viel für dein Gerät, wird nur die Auflösung etwas kleiner.",
                graphicsQuality: "Grafikqualität",
                automatic: "Automatisch",
                low: "Niedrig",
                medium: "Mittel",
                high: "Hoch",
                graphicsTechnology: "Grafiktechnik",
                debugMode: "Debug-Modus",
                general: "Allgemein",
                softDistance: "Weiche Ferne",
                softDistanceNote: "Was einige hundert Meter weit weg ist, wird ein wenig weich gezeichnet, wie durch Dunst gesehen. Das Flimmern ferner Bäume und Felsen wird ruhiger; Nahes bleibt scharf. Aus heißt: alles gleich scharf, dafür kann die Ferne flimmern.",
                groundDetail: "Bodendetails",
                groundDetailNote: "Feine Körnung, trockene und feuchte Flecken und mehr Relief im Licht auf Wiesen, Erde und Stein. Zum Vergleichen ein- und ausschaltbar; kostet praktisch keine Leistung, weil es im vorhandenen Shader mitläuft.",
                mouseSpeed: "Mausgeschwindigkeit",
                mouseSpeedNote: "So weit dreht die Maus den Blick. Langsame Bewegungen drehen feiner, schnelle weiter.",
                rockDetail: "Felsdetails",
                rockDetailNote: "Abgenutzte Kanten, mehr Relief und Moos auf den Oberkanten von Felsen und Steinen, damit gerade Schnittlinien wie verwitterter Stein aussehen. Die Steintextur wird schon aus drei Richtungen aufgetragen (triplanar), ohne Verzerrung an den Kanten. Zum Vergleichen ein- und ausschaltbar.",
                testingOnlyDebugMode: "Nur zum Testen: Mit Debug-Modus stehen auf der großen Karte oben links das Feld „Ort“ mit den Zahlen deines Wegpunkts und der Knopf „Hin“, der dich dorthin bringt, an der Maus siehst du die Koordinaten des Ortes darunter, alle findbaren Orte und Ruinen stehen auf der Karte (die noch nicht entdeckten rot geschrieben, mit Zettel samt Koordinaten), und [F12] springt direkt zum roten Kreuz. Läuft auf diesem Computer ein Helfer wie Claude oder Flauschi im Ordner des Spiels, kann er dann auch mitschauen und mitspielen; unten links steht sein Name, wenn er dabei ist. Ohne Debug-Modus ist davon nichts zu sehen und F12 bleibt die Taste deines Browsers. Außerdem stirbst du im Debug-Modus nicht: Schaden geht, aber die Gesundheit sinkt nie auf null. Und Enter öffnet auch im Einzelspiel die Chatzeile, in der du mit /debug weather=sunny und /debug time=8:30 Wetter und Uhrzeit setzen kannst (/debug day, /debug night und /debug help gehen auch).",
                off: "Aus",
                on: "Ein",
                keyBindings: "Tastenbelegung",
                tapKeyThenPress: "Tippe auf eine Taste und drücke dann die neue. Ist sie schon belegt, tauschen die beiden Aktionen ihre Tasten. Pfeiltasten gehen immer, die Zahlen 0–9 wählen immer Werkzeuge. Esc bricht das Belegen ab.",
                resetKeysDefault: "Tasten auf Standard zurücksetzen",
                game: "Spiel",
                restart: "↻ Neu starten",
                quitGame: "Spiel beenden",
                quitGameSavesFirst: "„Spiel beenden“ speichert zuerst und bringt dich zurück ins Startmenü. Neu starten löscht den Spielstand und fragt vorher nach.",
                made: "Geschafft",
                made2: "Du hast es <span class=\"accent\">geschafft!</span>",
                continue2: "Weiter spielen",
                restart2: "Neu starten",
                reallyRestart: "Wirklich <span class=\"accent\">neu starten?</span>",
                currentSavedGameWill: "Dein aktueller Spielstand wird gelöscht und du beginnst wieder am Startstrand. Abbrechen lässt dein Spiel unverändert.",
                cancel: "Abbrechen",
                yesRestart: "Ja, neu starten",
                onePlayerStartsGame: "Einer startet das Spiel und gibt den Raumcode weiter, die anderen treten damit bei — bis zu 4 Spieler auf derselben Insel. Die Verbindung läuft direkt zwischen euren Browsern, ganz ohne eigenen Server. Der Gastgeber bestimmt Welt, Zeit und Wetter; sein Spielstand bleibt der gemeinsame. Als Gast bleibt dein eigener Spielstand unangetastet.",
                hostGame: "Spiel hosten",
                getRoomCodeFellow: "Du bekommst einen Raumcode für deine Mitspieler.",
                roomCodeInsel7: "Raumcode, z. B. INSEL-7K3P",
                join: "Beitreten",
                roomCode: "Dein Raumcode",
                copyCode: "Code kopieren",
                messageEveryone: "Nachricht an alle …",
                send: "Senden",
                disconnect: "Verbindung trennen",
                newVersionReload: "Neue Version — <b>neu laden</b>"
            },
            sights: {
                names: {
                    lake: "der große See",
                    peak: "der Berggipfel",
                    circle: "der Steinkreis",
                    lighthouse: "der Leuchtturm an der Nordküste",
                    giantTree: "der Riesenbaum",
                    sunTemple: "der Sonnentempel",
                    secondWreck: "das zweite Wrack im Nordwesten",
                    volcano: "der Vulkan mit Krater",
                    cave: "eine versteckte Höhle",
                    cave1: "ein vergessenes Grab",
                    cave2: "der Höhlensee",
                    mine: "die alte Mine",
                    cliffCave2: "die Höhlen im großen Kliff",
                    settlement: "die Bergmannssiedlung St. Barbara",
                    firesite: "der Feuertempel am Vulkan",
                    firetemple: "die Halle der Glut",
                    colliery: "die tiefe Kammer von St. Barbara",
                    village: "das verlassene Fischerdorf",
                    fortress: "die Bergfestung",
                    ship: "das Wrack der Morgenstern",
                    capsized: "das Wrack der Albatros",
                    flotsam: "das Strandgut der Albatros",
                    balloon: "der abgestürzte Ballon",
                    rock1: "der Rankenfels",
                    rock2: "der Papageienfels",
                    rock3: "der Himmelsstein",
                    arch1: "das Felsentor",
                    arch2: "der Windbogen",
                    arch3: "das Steinauge",
                    arch4: "der Adlerbogen",
                    arch5: "das Wolkentor",
                    arch6: "der Mondbogen",
                    arch7: "das Drachentor",
                    arch8: "der Echobogen",
                    arch9: "das Himmelstor",
                    arch10: "der Riesenbogen"
                },
                titles: {
                    lake: "großer See",
                    peak: "Berggipfel",
                    circle: "Steinkreis",
                    lighthouse: "Leuchtturm",
                    giantTree: "Riesenbaum",
                    sunTemple: "Sonnentempel",
                    secondWreck: "zweites Wrack",
                    volcano: "Vulkan",
                    cave: "versteckte Höhle",
                    cave1: "vergessenes Grab",
                    cave2: "Höhlensee",
                    mine: "alte Mine",
                    cliffCave2: "Höhlen",
                    settlement: "Bergmannssiedlung St. Barbara",
                    firesite: "Feuertempel am Vulkan",
                    firetemple: "Halle der Glut",
                    colliery: "tiefe Kammer von St. Barbara",
                    village: "verlassenes Fischerdorf",
                    fortress: "Bergfestung",
                    ship: "Wrack der Morgenstern",
                    capsized: "Wrack der Albatros",
                    flotsam: "Strandgut der Albatros",
                    balloon: "abgestürzter Ballon",
                    rock1: "Rankenfels",
                    rock2: "Papageienfels",
                    rock3: "Himmelsstein",
                    arch1: "Felsentor",
                    arch2: "Windbogen",
                    arch3: "Steinauge",
                    arch4: "Adlerbogen",
                    arch5: "Wolkentor",
                    arch6: "Mondbogen",
                    arch7: "Drachentor",
                    arch8: "Echobogen",
                    arch9: "Himmelstor",
                    arch10: "Riesenbogen"
                },
                tips: {
                    lake: "Der große See. Süßwasser zum Trinken und Fische zum Angeln.",
                    rock: "Ein hoher Felsen. Von oben hast du einen weiten Blick über die Insel.",
                    circle: "Ein Kreis aus aufgerichteten Steinen. Niemand weiß, wer ihn gebaut hat.",
                    lighthouse: "Alter Leuchtturm an der Nordküste. Er warnte früher die Schiffe vor den Felsen.",
                    giantTree: "Ein uralter, riesiger Baum. Nur die Bandsäge kommt durch seinen Stamm.",
                    temple: "Ruinen eines alten Tempels. Zwischen den Steinen liegen noch Funde.",
                    wreck: "Ein gestrandetes Schiff. Im Wrack und drumherum liegt Brauchbares.",
                    volcano: "Der Vulkan mit seinem Krater. Von hier oben siehst du fast die ganze Insel.",
                    cave: "Eine Höhle im Fels. Nimm eine Fackel mit, drinnen ist es dunkel.",
                    grave: "Ein vergessenes Grab. Den Toten wurden Gaben mitgegeben.",
                    caveLake: "Ein stiller See tief in der Höhle.",
                    mine: "Eine alte Mine mit Gleisen und Loren. Tief drinnen glänzt noch Erz.",
                    settlement: "Hütten, Schmiede und Förderturm der Grube St. Barbara. Seit 1897 wohnt hier niemand mehr.",
                    fireTemple: "Ein steinernes Gesicht im Hang des Vulkans. Sein Maul führt in den Berg.",
                    embers: "Zwei Seen aus Lava tief unter dem Vulkan.",
                    crystals: "Eine Höhle voller Kristalle hinter dem eingestürzten Stollen.",
                    village: "Ein verlassenes Fischerdorf. In den Hütten findest du alte Sachen.",
                    fortress: "Eine alte Bergfestung mit Tor und Mauern. Drinnen warten Funde.",
                    capsized: "Das gekenterte Schiff liegt weit draußen im Meer an einem einsamen Felsen.",
                    flotsam: "Trümmer, Kisten und das Lager der Geretteten. Draußen am Felsen liegt das Schiff.",
                    balloon: "Ein Heißluftballon hängt in einer alten Eiche. Darunter liegt sein Gepäck.",
                    arch: "Ein Bogen aus Fels, vom Wind und Wetter geformt."
                }
            },
            logbook: {
                vessel: "Trinkgefäß gebastelt",
                itemFound: "{item} entdeckt"
            },
            downhill: {
                fatal: {
                    rock: "Du bist den Hang hinuntergestürzt und gegen einen Felsen geprallt. Steile Hänge gehst du besser langsam hinunter.",
                    log: "Du bist den Hang hinuntergestürzt und gegen einen Baumstamm geprallt. Steile Hänge gehst du besser langsam hinunter.",
                    building: "Du bist den Hang hinuntergestürzt und gegen ein Hindernis geprallt. Steile Hänge gehst du besser langsam hinunter.",
                    tree: "Du bist den Hang hinuntergestürzt und gegen einen Baum geprallt. Steile Hänge gehst du besser langsam hinunter."
                },
                crash: {
                    rock: "Du bist gegen einen Felsen geprallt!",
                    log: "Du bist gegen einen Baumstamm geprallt!",
                    building: "Du bist gegen ein Hindernis geprallt!",
                    tree: "Du bist gegen einen Baum geprallt!"
                }
            }
        }
    };
})(typeof window !== "undefined" ? window : globalThis);
