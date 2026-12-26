/**
 * Insel Adventure - news ("Neuigkeiten") on the start screen.
 *
 * The start screen stays slim: the news hide behind a collapsible button
 * and only open as a scrollable list when the player asks for them.
 * Newest entry first; add one line at the top for every change worth
 * telling the player about. Loaded early, so the button works even if
 * the game itself fails to start.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var ENTRIES = [
    { tag: "Behoben", title: "Höhlen sind dicht",
      text: "Unter dem Höhlensee, im Feuertempel und in der großen Mine fehlten Stücke vom Boden, und wer nahe an die Wand ging, schaute durch den Fels nach draußen. Beides ist behoben." },
    { tag: "Verbessert", title: "Schwammerl in den Höhlen",
      text: "Die Schwammerl in den Höhlen leuchten nicht mehr hellblau. Sie haben jetzt braune Hüte und helle Stiele, und glimmen nur ganz schwach grün, am meisten an der Unterseite. Auch die Kristalle am Höhlensee schimmern nur noch leicht." },
    { tag: "Behoben", title: "Wartende Arbeiten sagen das Richtige",
      text: "Räucherfisch, Salz und die Pfanne warteten in der Liste links angeblich „am Lagerfeuer“, auch wenn du dafür zum Räucherofen, zur Salzpfanne oder zur Schmiede musstest. Jetzt steht dort der richtige Ort, und bei Ziegeln nennt das Baubuch auch Holz als Brennstoff. Kosten sind außerdem richtig gebeugt: „2 Steine“ und „1 Ast“ statt „2 Stein“ und „1 Äste“." },
    { tag: "Neu", title: "Chat wie in einem MMO",
      text: "Im Multiplayer musst du zum Chatten nicht mehr den Dialog öffnen: Enter blendet eine Textzeile direkt über dem Werkzeuggürtel ein, noch einmal Enter schickt die Nachricht an alle Mitspieler, Esc bricht ab. Die letzten Nachrichten stehen eine Weile über der Zeile und blenden dann aus, damit sie nicht im Weg sind; mit den Pfeiltasten holst du deine letzten eigenen Nachrichten zurück. Auf dem Handy öffnet der Knopf „Chat“ über dem Gürtel dieselbe Zeile, und der längere Verlauf steht weiterhin im Multiplayer-Dialog." },
    { tag: "Behoben", title: "Der Sonnentempel ist massiv",
      text: "Die Stufenpyramide war innen hohl: Hinter fehlenden Blöcken und neben der großen Treppe schaute man in einen leeren Raum, obwohl man oben auf den Terrassen ganz normal stehen konnte. Jetzt ist jede Stufe mit Stein gefüllt, auch unter dem Fuß der Treppe — massiv, wie es sich für den Sonnentempel gehört. Halle und Kammer oben bleiben, wie sie waren." },
    { tag: "Behoben", title: "In der Lava stehen geht nicht mehr",
      text: "Am Rand des Kratersees und an den Rändern der Lavaströme gab es Stellen, an denen die Lava schon um die Füße stand, ohne dass es tödlich war — die Prüfung hörte ein Stück vor der sichtbaren Oberfläche auf. Jetzt zählt überall die gezeichnete Lava: Kratersee, beide Ströme und die Seen in der Halle der Glut. Wer hineinfällt oder hineinsteigt, stirbt; in den Kratersee lässt dich die Hitze wie bisher gar nicht erst hineinlaufen. Auf trockenem Ufer oder einem Felsen über der Lava bleibt es bei der Hitze." },
    { tag: "Behoben", title: "Weiterspielen mit WebGPU ohne stehendes Bild",
      text: "Nach „Weiter spielen“ konnte das Bild mit WebGPU wieder eine Weile einfrieren, weil Tiere, hohes Gras und ferne Orte noch nicht vorbereitet waren. Jetzt wird beim Laden von allem auf der Insel ein Stück vorbereitet, und das Spiel eilt einer langsamen Grafikkarte nicht mehr davon. Das Laden dauert dafür etwas länger." },
    { tag: "Behoben", title: "Keine grünen Bäume in der Lava",
      text: "In den Lavaströmen und an ihrem Rand stehen keine grünen Bäume und Büsche mehr. Was die Lava erreicht, ist verkohlt: Übrig bleiben schwarze Stämme mit kahlen Ästen, die brennen und rauchen, auch auf den Felsen im Strom." },
    { tag: "Verbessert", title: "Richtig ins Bett legen",
      text: "Zum Schlafen setzt du dich auf die Bettkante, legst dich hin und stehst am Morgen auch wieder so auf. Dabei steigst du immer auf der freien Seite aus, nie zwischen Bett und Wand. Wenn du stirbst, wachst du im Bett auf. Im Haus lässt sich ein Bett nur bauen, wo eine Längsseite zum Aussteigen frei ist." },
    { tag: "Neu", title: "Die Lava glüht",
      text: "Nahe an der Lava wird es jetzt gefährlich: Der Bildrand glüht orange, je näher du dem Kratersee, einem Lavastrom oder den Seen in der Halle der Glut kommst, und die Hitze kostet Gesundheit — am Rand am meisten, ein paar Schritte zurück schon deutlich weniger. Wer die Lava berührt, stirbt. Also Abstand halten und den Weg zwischen den Seen zügig gehen." },
    { tag: "Testen", title: "Debug-Karte zeigt alle Orte",
      text: "Mit Debug-Modus (Einstellungen) stehen auf der Karte jetzt alle findbaren Orte und Ruinen, auch die du noch nicht entdeckt hast. Die unentdeckten sind rot geschrieben; fährst du mit der Maus darüber oder tippst sie an, sagt dir der Zettel, was dort ist, dass du es noch nicht entdeckt hast, und die Koordinaten dazu. Ohne Debug-Modus bleibt alles versteckt wie bisher." },
    { tag: "Verbessert", title: "Warme Nächte und freundlicheres Wetter",
      text: "Im späten Frühling, im ganzen Sommer und im frühen Herbst bleibt es auch nachts warm: Draußen schlafen oder unterwegs sein kostet dann keine Gesundheit mehr, ein Feuer ist dafür nicht nötig. Überhaupt regnet es jetzt deutlich seltener und es gibt mehr schöne Tage. Der Herbst bringt dafür öfter Nebel, der Winter ist die nasseste Zeit — aber auch dann regnet es unten auf der Insel, statt zu schneien. Schnee fällt nur oben am Berggipfel, dort, wo er ohnehin schon liegt." },
    { tag: "Verbessert", title: "Gefällte Bäume: Stamm und Astreste",
      text: "Liegende Stämme sind jetzt rund und an beiden Enden geschlossen, mit sichtbaren Jahresringen. Zerlegst du einen Stamm, verschwindet die Krone nicht mehr einfach: Äste mit Laub, Palmwedel, lose Blätter und Holzspäne bleiben liegen, werden mit der Zeit braun und sind weg, wenn der Baum nachgewachsen ist." },
    { tag: "Verbessert", title: "Hinauf und oben stehen", text: "Wer an einer Felswand hochklettert und mit den Händen die Kante erreicht, zieht sich nun daran hoch und steht oben auf dem Absatz." },
    { tag: "Behoben", title: "Kein Klettern unter Felsvorsprüngen", text: "Hängt gleich über dir ein Felsen, fängst du dort nicht mehr zu klettern an. Das Spiel prüft vorher, ob es überhaupt hinaufgeht." },
    { tag: "Verbessert", title: "Dreimal so viel Holz",
      text: "Bäume und Palmen geben jetzt dreimal so viel Holz wie bisher: Jeder Abschnitt eines liegenden Stamms bringt das Dreifache, ob mit Axt, Säge oder Bandsäge, auch bei Sturmholz und alten Stämmen. Und wer mit der Machete Äste abschneidet, bekommt statt zwei jetzt sechs Äste." },
    { tag: "Behoben", title: "Wildpferde sind leichter zu finden",
      text: "Die Herden standen auf zu wenigen Wiesen und kamen manchmal gar nicht, wenn schon viele andere Tiere in der Nähe waren. Jetzt besetzen sie deutlich mehr offene Wiesen an den Flüssen — die nächste liegt nur gut 500 Meter vom Startstrand, bei 398 / 1194. Scheu bleiben sie: Von weitem schauen sie, kommst du zu nah, galoppieren sie davon. Geduckt und langsam siehst du sie am längsten." },
    { tag: "Testen", title: "Debug-Modus in den Einstellungen",
      text: "Die Test-Hilfen auf der Karte sind jetzt versteckt, bis du sie brauchst: Schalte in den Einstellungen den Debug-Modus ein, dann stehen auf der großen Karte wieder das Feld „Ort“ oben links und der Knopf „Zum Kreuz“, F12 springt zum roten Kreuz — und an der Maus siehst du die Koordinaten des Ortes, auf den du zeigst. Ohne Debug-Modus ist davon nichts zu sehen, und F12 gehört wieder deinem Browser." },
    { tag: "Behoben", title: "Kein eingefrorenes Bild beim Einstieg mit WebGPU",
      text: "Mit WebGPU ging das Menü auf, während die Grafikkarte noch arbeitete — wer gleich losspielte, sah eine Zeit lang ein stehendes Bild. Jetzt passiert das hinter dem Ladebalken („Grafik wird vorbereitet“), und nach dem Klick geht es sofort los." },
    { tag: "Neu", title: "Die Lava lebt",
      text: "Im Lavasee und in den Strömen steigen jetzt Blasen auf, platzen und werfen glühende Tropfen. Der Strom reicht bis in den Wald: Bäume und Gras, die er berührt, brennen, rauchen und verkohlen. Ein zweiter Strom bricht an der Nordseite des Vulkans aus und stürzt über die Klippe ins Meer, wo es zischt und dampft. Auch Regen verdampft auf der Lava. In der Nähe hörst du es blubbern, knistern und zischen." },
    { tag: "Verbessert", title: "Am Vulkan wächst nichts mehr",
      text: "Auf der Asche des Vulkans stehen keine Bäume, Sträucher und Beeren mehr, auch nicht im Krater. Dort kannst du auch nichts anpflanzen und keine Felder anlegen." },
    { tag: "Behoben", title: "Fehlermeldung beim Schlafen",
      text: "Beim Aufstehen aus dem Bett oder von der Matte und beim Speichern im Liegen erschien eine rote Fehlermeldung. Jetzt stehst du wieder ganz normal neben dem Bett auf." },
    { tag: "Behoben", title: "Fehlermeldung beim Angeln",
      text: "Wenn ein Fisch anbiss, erschien eine rote Fehlermeldung, und dein Spielstand wurde nicht gespeichert. Das ist behoben." },
    { tag: "Neu", title: "Wildpferde auf den Wiesen",
      text: "Auf offenen Wiesen in der Nähe von Flüssen grasen jetzt Wildpferdherden — Braune, Rappen, Füchse, Schimmel, Schecken und mehr, oft mit einem Fohlen dabei. Sie sind sehr scheu: Von weitem heben sie den Kopf und schauen, kommst du näher, galoppieren sie mit Wiehern und Hufschlag davon. Geduckt und langsam kommst du am nächsten heran. Zwischendurch trabt die Herde zum Fluss, stellt sich ans Ufer und trinkt mit gesenktem Kopf." },
    { tag: "Neu", title: "Deine Werte im Inventar",
      text: "Im Inventar stehen jetzt Gesundheit, Hunger, Durst und Ausdauer als Balken mit Zahlen, direkt unter dem Essen-Knopf. Sie ändern sich laufend mit — so siehst du sofort, was ein Bissen bringt, statt erst das Buch zu schließen und auf die Anzeige zu schauen." },
    { tag: "Neu", title: "Bergab: bremsen, rutschen, stürzen",
      text: "Steil bergab lehnt sich deine Figur zurück und bremst mit den Fersen. Bist du zu schnell, rudern erst die Arme, dann rutschst du aus — und bei noch mehr Tempo überschlägst du dich. Lenken kannst du dabei nicht mehr. Rutschen allein tut nicht weh, beim Stürzen verlierst du laufend Gesundheit: auf Fels und Geröll viel, auf Wiese weniger, in Sand, Schnee und Matsch kaum. Am schlimmsten ist es, gegen einen Baum oder Felsen zu prallen. Nässe macht Hänge rutschig, geduckt kommst du am sichersten hinunter." },
    { tag: "Neu", title: "Werkzeuge in Schrank und Truhe",
      text: "Werkzeuge und Waffen kannst du jetzt in einen Schrank oder eine Truhe legen: Jedes nimmt ein Fach, verschwindet vom Gürtel und aus der Hand. Beim Entnehmen ist es wieder am Gürtel. So bleibt der Gürtel schlank — und ein Ersatzwerkzeug wartet im Lager, falls du eines brauchst." },
    { tag: "Neu", title: "Schmetterlinge fangen",
      text: "Mit dem Kescher fängst du jetzt auch Schmetterlinge auf den Blumenwiesen. Am leichtesten geht es, wenn einer auf einer Blüte sitzt — ein Schlag daneben scheucht alle in der Nähe auf. Gefangene kommen in deine Sammlung im Inventar, und dort kannst du sie auch wieder freilassen." },
    { tag: "Behoben", title: "Der Ladebalken behält seine Breite",
      text: "Beim Laden wurde der Balken je nach Schritttext breiter oder schmäler, weil die Schrift darüber ihn auseinanderzog. Jetzt hat er von Anfang bis Ende dieselbe feste Breite, auf jedem Bildschirm — nur die rote Füllung wächst." },
    { tag: "Behoben", title: "Herstellung bleibt nicht bei 97 % stehen",
      text: "Wenn das letzte Stück in der Warteschlange fertig wurde, blieb die Fortschrittsanzeige manchmal kurz vor dem Ziel stehen, beim Seil etwa bei 97 % und „noch 1 s“, obwohl das Stück längst fertig war. Jetzt verschwindet die Anzeige mit der Fertigstellung, und wartende Arbeit sagt auch zwischendurch, worauf sie wartet." },
    { tag: "Neu", title: "Regenwürmer als Angelköder",
      text: "Ohne Köder beißt kein Fisch mehr: Grabe mit der Schaufel auf einer Wiese, dann findest du manchmal Regenwürmer. Beim Auswerfen hängt einer automatisch am Haken, die Fische nibbeln daran und der Schwimmer wackelt — tanzt er richtig, holst du mit E ein und der Fisch ist deiner. Der Wurm ist dann gefressen, also nimm genug mit ans Ufer." },
    { tag: "Behoben", title: "Inventar: ganze Reiter und farbige Bilder",
      text: "Die Reiter oben am Inventar reagieren jetzt auf der ganzen Fläche, nicht nur auf dem Text — das gilt auch für die Reiter im Bau-Menü. Und die Gegenstände im Inventar sind nicht mehr blassbraun wie mit Tinte gezeichnet, sondern in ihren echten Farben, im Raster wie in der großen Ansicht rechts." },
    { tag: "Behoben", title: "Esc schließt auch das Multiplayer-Fenster",
      text: "Das Multiplayer-Fenster geht jetzt mit Esc zu, wie alle anderen Fenster auch — egal, ob du gerade im Chat schreibst, einen Raumcode eintippst oder einfach nur das Fenster offen hast." },
    { tag: "Verbessert", title: "Lava, die wirklich fließt",
      text: "Der Lavasee füllt jetzt den Krater, statt als Scheibe darüber zu schweben. An der tiefsten Stelle des Randes läuft er über, und der Strom folgt dem Hang bis weit den Berg hinunter: dunkle Kruste, die aufbricht und darunter glüht, auch nachts von weitem zu sehen. In den See lässt dich die Hitze nicht hinein." },
    { tag: "Verbessert", title: "Echt durchsichtige Bäume",
      text: "Äste und Laub zwischen dir und der Kamera werden jetzt richtig durchsichtig, ohne Punktmuster. Und nur das, was wirklich im Weg ist: Ein Baum, der vor dir steht, bleibt ganz." },
    { tag: "Verbessert", title: "Klettern an zerklüfteten Felsen",
      text: "Deine Figur tastet sich jetzt an Blöcken, Absätzen und Überhängen entlang: Sie bleibt dicht an der Wand und wird nicht mehr nach oben geschleudert. Unter einem breiten Überhang geht es nur zur Seite weiter. Auch das Gehen über Felsstufen ist ruhiger." },
    { tag: "Verbessert", title: "Weniger Arbeit pro Bild",
      text: "Das Spiel rechnet in jedem Bild nur noch mit dem Teil der Insel, der auch gezeichnet wird. Das entlastet den Prozessor, mit WebGL und mit WebGPU." },
    { tag: "Testen", title: "Zu Koordinaten springen",
      text: "Mit Debug-Modus (Einstellungen) steht auf der großen Karte (M) oben links das Feld „Ort“. Schreib zwei Zahlen hinein, zum Beispiel 979 / −183, und mit Enter oder „Hin“ stehst du dort. Im leeren Feld siehst du, wo du gerade bist." },
    { tag: "Testen", title: "Leistungsanzeige mit Umschalt + P",
      text: "Umschalt + P blendet mitten im Spiel eine Tafel mit Bildrate und Rechenzeit ein und wieder aus. Mit P misst du dort, was am meisten Zeit kostet." },
    { tag: "Neu", title: "WebGL oder WebGPU",
      text: "In den Einstellungen kannst du unter „Grafik“ zwischen WebGL und dem neuen WebGPU wählen. Das Spiel speichert, lädt neu und geht an derselben Stelle weiter. WebGPU ist noch im Test: Nimm, was bei dir flüssiger läuft." },
    { tag: "Behoben", title: "Der Ladebalken bleibt an seinem Platz",
      text: "Beim Aufbau der Insel flackert der Ladebalken nicht mehr und rutscht auch nicht mehr nach unten: Schritt, Balken und Prozentzahl haben jetzt feste Plätze auf der Karte, egal wie lang der Schritttext ist." },
    { tag: "Behoben", title: "Freier Weg über die Felsen",
      text: "Zwischen Felsblöcken wirst du nicht mehr zurückgeworfen: Ein Block hält dich auf, stößt dich aber nie weg. Außerdem wachsen keine Büsche und Farne mehr durch den Stein." },
    { tag: "Verbessert", title: "Der Ballon im Wind",
      text: "Der abgestürzte Ballon bewegt sich jetzt mit dem Wetter: Bei Flaute hängt er fast still, bei Sturm zerrt der Wind an der Hülle, die Stofffetzen flattern und der Korb schaukelt kräftig." },
    { tag: "Neu", title: "Der Ballon in der Eiche",
      text: "Irgendwo in den Wäldern hängt die „Aurora“, ein rot-weißer Heißluftballon. Eine alte Eiche hat ihn aufgefangen: Die Hülle ist zerrissen, der Korb pendelt an seinen Seilen über der Lichtung. Darunter liegt das Gepäck der Ballonfahrerin mit Proviant, Werkzeug und ihrem Fahrtenbuch." },
    { tag: "Klettern", title: "Gegen die Wand drücken und klettern",
      text: "An einer steilen, durchgehenden Felswand musst du keine Taste mehr suchen: Drück dich einfach dagegen, dann greift deine Figur zu und klettert. Mit W und S geht es hoch und runter, mit A und D seitlich, oben steigst du über die Kante, unten wieder ab, und E lässt los. Ein niedriger Felsvorsprung bleibt wie bisher: davor springen und dich an der Kante hochziehen. Wie gut die Wand hält, hängt von ihr ab: Ranken, Moos und Risse geben guten Halt, glatter Fels ist langsam, kostet mehr Ausdauer und du rutschst viel leichter ab — müde oder bei Regen noch leichter. Schau dir die Wand also erst an, bevor du dich dagegen drückst." },
    { tag: "Neu", title: "Das gekenterte Schiff",
      text: "Weit draußen vor deinem Startstrand liegt die „Albatros“ auf der Seite, an einen einsamen Felsen geworfen. Am Strand findest du, was die Wellen angespült haben: ein Stück Rumpf, einen Mast mit Segel, das Rettungsboot, Fässer und das verlassene Lager der Geretteten. In Truhen und Kisten sind noch Vorräte: Brot, Fleisch, Orangen, Seile, Fackeln und mehr." },
    { tag: "Neu", title: "Reste einer alten Welt in den Wäldern",
      text: "Zwischen den Bäumen findest du jetzt vereinzelt Überreste vom Volk der Sonne: Säulen, Tore, Altäre, Bildsteine, riesige Steinköpfe und verwitterte Statuen, halb versunken und von Moos bedeckt. Manche kannst du genauer ansehen. Und wenn eine Figur den Arm ausstreckt, lohnt es sich, in diese Richtung zu gehen!" },
    { tag: "Neu", title: "Der Feuertempel am Vulkan",
      text: "An der Westflanke des Vulkans starrt ein riesiges Steingesicht mit glühenden Augen aus dem Hang. Davor liegen Tor, Schrein, Säulenhalle, Priesterhaus und Turm, manche verfallen, manche noch heil. Durch das Maul geht es tief in den Berg: zu drei Feuerschalen, einer warmen Quelle und einem Tor, hinter dem es rot leuchtet. Nimm Feuer mit und sieh dich oben gut um, bevor du die Schalen anzündest!" },
    { tag: "Verbessert", title: "Teiche in den Höhlen",
      text: "Das Wasser in Höhlen war oft unter dem Boden versteckt. Jetzt siehst du die Teiche ganz." },
    { tag: "Neu", title: "Die große Mine St. Barbara",
      text: "Am Fuß des Gebirges liegt eine verlassene Bergmannssiedlung mit Hütten, Schmiede, Kontor, Maschinenhaus und hohem Förderturm. Von dort führen Gleise tief in den Berg: durch die Förderhalle, zum Pferdestall, zu einer überfluteten Sohle und zu den Erzadern. Eine Lore rollt noch, steig mit E ein. Der hintere Stollen ist eingestürzt. Was liegt dahinter?" },
    { tag: "Neu", title: "Spitzhacke und Karbidlampe",
      text: "In der Siedlung findest du eine Spitzhacke. Sie schlägt Kohle, Eisen, Kupfer, Quarz und Gold aus den Adern der Mine, räumt Geröll weg und bricht Felsen doppelt so schnell wie der Hammer. Die Karbidlampe leuchtet heller als eine Fackel und brennt nie ab (Taste T)." },
    { tag: "Steuerung", title: "Mausklick statt E",
      text: "Ein Linksklick macht jetzt dasselbe wie E, nur bleibt deine Figur dabei stehen, statt näher heranzugehen. Gedrückt halten wiederholt die Arbeit. Mit Bogen und Speer schießt ein Klick sofort, gedrückt halten zielt." },
    { tag: "Anzeige", title: "Neue Werkzeugbilder",
      text: "Alle Werkzeuge und Waffen sind neu gezeichnet: mit Tusche auf Papierzetteln, die im Gürtel stecken. Axt, Schaufel und die anderen sind jetzt auf einen Blick zu unterscheiden." },
    { tag: "Leistung", title: "Verdecktes wird seltener gemalt",
      text: "Nahe Bäume und Pflanzen werden jetzt vor den fernen gezeichnet, und Klippen erst nach dem Boden, in dem sie stecken. Das Bild ist genau dasselbe, aber vor allem an Klippen und im Wald braucht es weniger Rechenzeit." },
    { tag: "Leistung", title: "Schärfer mit weniger Bildpunkten",
      text: "Auf „Niedrig“ und „Mittel“ wird die Insel jetzt mit rund 40 % weniger Bildpunkten gezeichnet und danach entlang der Kanten vergrößert und geschärft. Schrift und Anzeigen bleiben gestochen scharf. Auf „Hoch“ passiert das nur, wenn dein Gerät sonst nicht mitkommt." },
    { tag: "Steuerung", title: "Die Figur wendet sich dem Ziel zu",
      text: "Arbeitest du mit einem Werkzeug an einem Baum, Stein oder anderen Ziel, dreht sich deine Figur jetzt ruhig dorthin — so wie beim Umsehen mit der Maus — und macht ein paar Schritte näher heran, wenn sie zu weit weg steht, bevor sie zuschlägt. Wer dabei losläuft, bricht die Arbeit ab." },
    { tag: "Leistung", title: "Schnelleres Bild, auf „Niedrig“ mit Dunst",
      text: "Boden und Fels werden viel sparsamer gezeichnet, ohne anders auszusehen, und was außerhalb des Bildes liegt, fällt jetzt genauer weg. Auf der Stufe „Niedrig“ verschwindet die Ferne außerdem in natürlichem Dunst, der zur Tageszeit passt. Auf „Mittel“ und „Hoch“ siehst du so weit wie bisher." },
    { tag: "Verbessert", title: "Ruhige, klare Schatten",
      text: "Die Schatten wabern nicht mehr, wenn du gehst oder dich umsiehst. Dein eigener Schatten ist viel schärfer: Man erkennt Arme, Beine und sogar das Werkzeug am Rücken." },
    { tag: "Landschaft", title: "Spuren in Schnee und Matsch",
      text: "Wer durch Schnee, Matsch, Morast oder Moor geht, hinterlässt Stiefelabdrücke, beim Kriechen eine Schleifspur. Sie bleiben einige Minuten: im Schnee etwa sechs, im Matsch fünf, im nassen Moor zwei. Bei Regen und Schneefall verschwinden sie schneller. Auch deine Mitspieler hinterlassen Spuren." },
    { tag: "Anzeige", title: "Kein Fächer mehr am Boden",
      text: "Der Fächer, der die Reichweite des Werkzeugs zeigte, ist vorerst ausgeschaltet. Werkzeuge wirken wie bisher auf das, was vor dir liegt." },
    { tag: "Aussehen", title: "Bäume wachsen aus dem Fels",
      text: "Bäume an und auf Felsen haben jetzt einen richtigen Fuß: angesammelte Erde, Wurzeln, die sich an den Stein klammern, und oft einen kleinen Busch. Die Kiefern auf Felsstufen stehen auf dem Stein und schweben nicht mehr." },
    { tag: "Testen", title: "F12 oder „Zum Kreuz“ bringt dich zum roten Kreuz",
      text: "Setz auf der großen Karte (M) ein rotes Kreuz und drück F12 — oder tipp auf der Karte auf „Zum Kreuz“, das geht auch am Handy: Du stehst sofort dort, auf Bodenniveau — liegt das Kreuz im tiefen Wasser, schwimmst du an der Oberfläche. Ohne Kreuz passiert nichts. Die Karte schließt sich dabei, und der neue Platz wird gespeichert. Der Aktionsradius am Boden wird vorerst nicht mehr gezeichnet; wo E wirkt, bleibt gleich." },
    { tag: "Jagd", title: "Zielen von der Seite, mit Reichweite",
      text: "Beim Spannen des Bogens oder Ausholen mit dem Speer rückt die Kamera jetzt zur Seite über die Schulter, damit du die Krümmung der Flugbahn von der Seite siehst statt als kurzen Strich von hinten. Weiße Punkte zeigen den Bogen des Schusses, ein Ring den Einschlag. Unendlich weit fliegt nichts mehr: Ein Pfeil trägt etwa 70 Meter, ein Speer etwa 30 Meter, danach fällt er zu Boden — dort enden auch die Punkte. Der Aktionsradius am Boden bleibt bei Bogen und Speer weg." },
    { tag: "Kamera", title: "Mit den eigenen Augen sehen",
      text: "Mit V oder wenn du ganz hineinzoomst, siehst du durch die Augen deiner Figur, samt Händen und Werkzeug. V oder Herauszoomen bringt dich zurück. Wo Felsen der Kamera keinen Platz lassen, wechselt sie jetzt früher von selbst. Hinlegen liegt dafür auf H." },
    { tag: "Leistung", title: "Flüssiger auf großen Bildschirmen",
      text: "Auch bei fest eingestellter Grafikstufe passt sich jetzt die Auflösung an, wenn dein Gerät nicht mitkommt. Auf „Niedrig“ wird auf großen Bildschirmen von Anfang an mit weniger Bildpunkten gezeichnet." },
    { tag: "Aussehen", title: "Lebendiges Feuer an der Fackel",
      text: "Die Flamme der Fackel züngelt, reißt ab und sprüht Funken. Sie weht beim Laufen nach hinten, neigt sich im Wind und wird klein, kurz bevor die Fackel abgebrannt ist." },
    { tag: "Verbessert", title: "Bäume, Felsen und Kamera am Hang",
      text: "Äste sind nicht mehr dicker als ihr Stamm und haben dieselbe Rinde. Am Hang reichen Stämme bis in den Boden, mit etwas Erde rundherum. Die Kamera taucht am Hang nicht mehr unter das Gelände, Felsblöcke haben keine offenen Kanten mehr, und beim Klettern bleibt die Krone dicht — nur um dich herum öffnet sich ein Guckloch." },
    { tag: "Verbessert", title: "Das Feldbuch ist besser lesbar",
      text: "Die Schrift in allen Fenstern und Hinweisen ist kräftiger und dunkler. Und das Papier liegt jetzt schon bereit, wenn du ein Fenster zum ersten Mal öffnest." },
    { tag: "Klettern", title: "An Vorsprüngen hochziehen",
      text: "Stell dich vor einen Felsvorsprung, eine Mauer oder einen großen Stein und spring: Deine Figur greift nach der Kante, zieht sich hoch und steigt hinauf, bis knapp drei Meter Höhe. Das kostet etwas Ausdauer." },
    { tag: "Kamera", title: "Näher an der Figur",
      text: "Die Kamera steht jetzt von Anfang an um ein Drittel näher, und mit dem Mausrad kommst du auch um ein Drittel näher heran als bisher. Drehst du dich auf der Stelle, machen die Füße kleine Schritte mit, statt über den Boden zu rutschen." },
    { tag: "Jagd", title: "Weiße Flugbahn bei Bogen und Speer",
      text: "Hältst du E (oder Maustaste, Finger, Gamepad-Trigger) mit Bogen oder Speer gedrückt, zeigen weiße Punkte die Flugbahn und ein Ring, wo Pfeil oder Speer einschlagen wird — je länger du hältst, desto weiter und flacher fliegt es. Loslassen schießt oder wirft genau entlang der Punkte. Mit dem Speer stößt du bei einem Tier ganz nah weiterhin zu." },
    { tag: "Karte", title: "Orte und Werkzeuge erklären sich",
      text: "Entdeckte Orte stehen mit ihrem Zeichen auf der kleinen und der großen Karte: Dorf, Ruinen und Tempel, Festung, Wrack, Höhlen, Mine und Steinkreis. Fahr mit der Maus über ein Zeichen oder tippe es an (am Handy auch lange drücken), dann steht auf einem Zettel, was dort ist und wie weit es weg ist. Auch die Werkzeuge am Gürtel zeigen so ihren Namen, ihre Taste und wofür sie gut sind." },
    { tag: "Aussehen", title: "Zettel, Buntstift und ein Ledergürtel",
      text: "Auch die Anzeigen im Spiel gehören jetzt zum Feldbuch: Leben, Hunger, Durst und Ausdauer sind mit Buntstift schraffiert, Uhr, Kompass und Hinweise stehen auf Papierzetteln, und die Werkzeuge stecken in einem Ledergürtel. Was du in der Hand hast, ist rot umrandet." },
    { tag: "Aussehen", title: "Ein altes Feldbuch und eine gezeichnete Karte",
      text: "Ladebildschirm, Startmenü und alle Dialoge sehen jetzt aus wie das zerschlissene Notizbuch eines Reisenden. Die Inselkarte ist mit Tinte gezeichnet und füllt fast den ganzen Bildschirm; mit Mausrad oder zwei Fingern kommst du näher, und besondere Orte trägst du ein, sobald du sie gefunden hast. Beim Bauen wählst du links aus, rechts steht alles dazu, und den Platz suchst du dir danach draußen aus." },
    { tag: "Steuerung", title: "E gedrückt halten arbeitet weiter",
      text: "Sägen, Hacken, Hämmern und Sammeln wiederholen sich, solange du E (am Handy den Aktionsknopf, am Gamepad A) gedrückt hältst und ein passendes Ziel in Reichweite ist. Loslassen, Werkzeugwechsel oder ein Dialog beendet das Wiederholen. Werkstätten, Items und Werkzeuge stehen jetzt jeweils in einer Tabelle." },
    { tag: "Spielstand", title: "Kein Spielstand geht mehr verloren",
      text: "Lässt sich ein Spielstand nicht laden, bleibt eine Kopie aufgehoben, die du auf dem Startbildschirm zurückholen kannst. Zu zweit seht ihr jetzt auch gemähtes Gras, Felder, Schilf, gepflückte Äpfel und Kokosnüsse des anderen." },
    { tag: "Insel", title: "Wieder die normale Insel, für alle gleich",
      text: "Die ganz große Insel war zu weitläufig. Jetzt spielen alle auf der normalen, etwa 10 Minuten zu Fuß von Küste zu Küste. Spielstände von der normalen Insel gehen weiter, solche von anderen Größen passen nicht mehr, darum beginnst du dort neu." },
    { tag: "Neu", title: "Neuigkeiten aufklappen statt immer lesen",
      text: "Die Hinweise auf dem Startbildschirm stehen jetzt hier in dieser Liste. Der Startbildschirm zeigt nur noch Name, Start und diesen Knopf." },
    { tag: "Build 127", title: "Flüssigeres Bild",
      text: "Die Schatten der Sonne werden in Anteilen gezeichnet, damit das Bild auch auf schwächeren Geräten ruhig läuft." },
    { tag: "Insel", title: "Eine Insel für alle, weniger Hunger und Durst",
      text: "Die Größenwahl ist weg. Hunger und Durst sinken nur noch mit 30 % Tempo, Anstrengung kostet 35 %." },
    { tag: "Einstellungen", title: "Grafik, Tasten und Hilfe im Zahnrad-Menü",
      text: "Oben rechts beim Zahnrad stellst du die Grafikqualität ein, belegst die Tasten neu und findest die Hilfe als saubere Themen-Karten. Dort stehen auch „Neu starten“ und „Spiel beenden“. Böen verblasen dich flach und bergab, aber nie bergauf." },
    { tag: "Welt", title: "Foto-Scans und Flüsse umleiten",
      text: "Palmen, Blumen, Schilf, Gebäude und Wracks haben fotografierte Oberflächen. Mit Gräben und Dämmen leitest du Flüsse um, und Häuser baust du Stück für Stück selbst." },
    { tag: "Welt", title: "Foto-Texturen, echte Wolken, zerklüftete Berge",
      text: "Boden, Fels und Rinde kommen von Fotos, dazu fotografierte Blätter, weicheres Licht und echte Wolken über den Bergen." },
    { tag: "Welt", title: "Reichere Bäume",
      text: "Wogende Kronen, geschichtete Nadelbäume, Wurzeln und Moos am Stammfuß." },
    { tag: "Start", title: "Ladebalken vor dem Menü",
      text: "Erst baut sich die Insel mit Ladebalken auf, dann kommt das Menü mit Namen und allen Knöpfen. Dazu Gräben, die sich mit Fluss- und Seewasser füllen, Leitern an Felswänden, eine Holzkiste, Seile und Felsbögen." },
    { tag: "Spiel", title: "Bogen, Kochen und Multiplayer",
      text: "Mit dem Bogen zielst du aus den Augen der Figur, am Lagerfeuer kochst du, und über einen Raumcode spielen bis zu vier Spieler auf derselben Insel." }
  ];

  /** Flip the panel; returns whether it is open now. */
  function toggle(button, panel, chevron) {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
    if (chevron) chevron.textContent = panel.hidden ? "▸" : "▾";
    return !panel.hidden;
  }

  function render(document, list) {
    ENTRIES.forEach(function (entry) {
      var item = document.createElement("li");
      var tag = document.createElement("span");
      tag.className = "newsTag";
      tag.textContent = entry.tag;
      var title = document.createElement("b");
      title.className = "newsTitle";
      title.textContent = entry.title;
      var text = document.createElement("span");
      text.className = "newsText";
      text.textContent = entry.text;
      item.appendChild(tag);
      item.appendChild(title);
      item.appendChild(text);
      list.appendChild(item);
    });
  }

  function start(document) {
    var button = document.getElementById("btnNews");
    var panel = document.getElementById("newsPanel");
    var list = document.getElementById("newsList");
    if (!button || !panel || !list) return;
    render(document, list);
    button.addEventListener("click", function () {
      toggle(button, panel, document.getElementById("newsChevron"));
      if (!panel.hidden && button.scrollIntoView) button.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  InselAdventure.Changelog = { ENTRIES: ENTRIES, toggle: toggle, render: render };
  if (global.document) start(global.document);
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Changelog;
})(typeof window !== "undefined" ? window : globalThis);
