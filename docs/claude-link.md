# Claude im Spiel

Mit eingeschaltetem Debug-Modus kann Claude auf demselben Computer in das
laufende Spiel schauen, es messen und mitspielen – mit deiner Grafikkarte und
deinem Spielstand, ohne Bildschirmfotos.

## So geht es

1. Node.js (ab Version 18) muss installiert sein. Weitere Pakete braucht es nicht.
2. Den Ordner des Spiels in Claude Code **auf diesem Computer** öffnen: in der
   Claude-App als lokale Sitzung oder im Terminal mit `claude`. Eine Sitzung in
   der Cloud erreicht deinen Computer nicht.
3. Beim ersten Mal fragt Claude, ob der Server `insel-adventure` aus `.mcp.json`
   benutzt werden darf: erlauben.
4. `index.html` **aus demselben Ordner** im Browser öffnen und im Zahnrad den
   Debug-Modus einschalten. Danach die Seite einmal neu laden, dann weiß Claude
   auch, welche Zeile im Programm ein Ding gezeichnet hat.
5. Nach ein paar Sekunden steht unten links „Claude ist dabei“ — oder der Name, mit dem sich der Helfer vorstellt, zum Beispiel „Flauschi ist dabei“. Mehrere Helfer können zugleich dabei sein; dann stehen alle Namen dort, zum Beispiel „claude-code + Flauschi sind dabei“.

Dann genügt zum Beispiel: „Schau dir an, was da vor mir ist, und behebe es.“
Das Fenster des Spiels muss sichtbar bleiben; in einem verdeckten Tab hält der
Browser es an. Sobald du selbst eine Taste drückst oder klickst, lässt Claude los.

## Was Claude kann

| Werkzeug | |
| --- | --- |
| `game_state` | Ort, Blick, Werte, Inventar, Uhr, Wetter, Grafik, Text auf dem Schirm |
| `game_screenshot` | das Bild ohne die Anzeigen darüber |
| `game_around` | Bäume, Steine, Sammelbares, Gebautes, Tiere und Orte in der Nähe |
| `game_point` | was an einer Stelle des Bildes gezeichnet ist und welche Programmzeile es erzeugt hat |
| `game_performance` | Bildzeiten, Ruckler und wo sie waren; auf Wunsch die Kosten der einzelnen Teile |
| `game_errors` | Fehler und Warnungen der Seite |
| `game_press`, `game_look` | Tasten halten, umschauen |
| `game_teleport` | an einen Ort springen, auch in Höhlen |
| `game_set` | Uhrzeit, Wetter, Grafikqualität |
| `game_change` | deine Welt ändern: Dinge und Werkzeug geben, Leben und Hunger füllen, Bäume, Steine und Gebautes wegräumen, Gebautes versetzen oder dazustellen |
| `game_undo` | die letzte Änderung zurücknehmen oder zu einer Sicherung zurück |
| `game_start`, `game_reload` | losspielen; speichern, geänderte Dateien laden und an derselben Stelle weitermachen |

Ort, Uhrzeit und Tag landen dabei in deinem Spielstand.

## Die Welt ändern

„Gib mir 20 Holz“, „der Baum vor mir soll weg“, „dreh das Haus ein Stück nach
rechts“: Claude ändert das im laufenden Spiel und speichert es. Was weggeräumt
ist, wächst nicht nach. Ein Haus nimmt mit, was darin steht.

Vor jeder Änderung legt das Spiel eine Sicherung an (die letzten zehn, solange
Platz ist). „Mach das rückgängig“ holt sie zurück. Dabei geht auch verloren, was
du seither gespielt hast; nach mehr als fünf Minuten soll Claude dich deshalb
vorher fragen. Der Stand von vor dem Zurückgehen bleibt ebenfalls gesichert.

Das gilt nur für deinen Spielstand. Felsen, Höhlen, alte Orte und alles, was bei
jedem falsch ist, gehört im Programm geändert – das kann Claude in derselben
Sitzung auch. Mit anderen zusammen im Mehrspieler geht das Ändern nicht.

## How it works

A page cannot be a server, so `tools/claude-link.js` is one: an MCP server that
Claude starts and talks to over stdin and stdout, and a WebSocket on a free port
of 127.0.0.1. Every session writes its port, a fresh random key and its name into
`claude-link.key.js` next to `index.html` (ignored by git, readable by the owner
only, its entry removed at the end). In the debug mode, and only when opened as
a file or from localhost, the page loads that file every few seconds
(`assets/js/claude-link.js`) and calls every session in it, so several helpers
can look on and play at once; the sign names them all.

The server lets in only who has the key, comes from a local page (`Origin`) and
asks for 127.0.0.1 (`Host`). The game answers the tools of
`assets/js/claude-tools.js` and nothing else; no code is sent over the line.
With several windows of the game, the one used last counts for each session.

`assets/js/world-edits.js` makes a change on the data of a save game and then loads
that data into the running game, so a change can never look different after the
next start. Trees and stones that are gone are in the save under `cleared`.

A new tool needs an entry in `TOOLS` in both files and a check in
`tools/smoke-claude.js`, which goes through all of them in the real game:

```bash
node tools/smoke-claude.js --verbose
```
