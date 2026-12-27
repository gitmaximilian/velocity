# Velocity

Schneller 3D-Shooter im Browser. Rutschen, Wandlauf, Hechtsprung, zerstörbare Karten. Allein gegen Bots oder zu viert per Link. Kein Server, keine Käufe, keine Datensammlung.

## Starten

Node 22 oder neuer.

```bash
npm install
npm run dev
```

## Mit Freunden spielen, bevor es online ist

Während `npm run dev` läuft, in einem zweiten Terminal:

```bash
npx cloudflared tunnel --url http://localhost:5173
```

Den angezeigten Link öffnen, einen Raum erstellen und die Einladung verschicken. Der Link ist öffentlich, solange der Befehl läuft.

## Veröffentlichen

`npm run build` erzeugt einen Ordner `dist` mit relativen Pfaden. Er läuft auf jedem Webspace mit HTTPS, auch auf GitHub Pages.

## Inhalt

- Acht Modi: Jeder gegen jeden, Teamgefecht, Zonen, Ausscheidung, Waffenleiter, Duell, Nachtschicht (Wellen mit Aufgabe und Ende), Parcours mit Geist und Strecke des Tages
- Sechs Maps und eine Lehrstrecke, je mit Tag, Abend und Nacht
- Map-Editor mit Vorschau, Prüfung und JSON-Export
- Räume für vier Personen: direkte Verbindung, sonst verschlüsselt über einen öffentlichen Vermittler. Verlässt der Host den Raum, übernimmt jemand anderes
- Deutsch und Englisch, Maus, Controller und Touch, Farbmodi, Untertitel, weniger Bewegung
- Installierbar und allein auch offline spielbar

## Befehle

| Befehl                              | Wirkung                                                             |
| ----------------------------------- | ------------------------------------------------------------------- |
| `npm run check`                     | Lint, Format, Typen und Unit-Tests                                  |
| `npm run build && npm run test:e2e` | Spielt den fertigen Build im Browser durch                          |
| `npm run maps`                      | Prüft, ob jeder Startpunkt, jede Zone und jeder Ring erreichbar ist |
| `npm run sim -- 10 tdm`             | Zehn Minuten nur Bots je Map, Wärmebilder in `docs/heatmaps`        |
| `npm run ttk`                       | Zeit bis zum Abschuss je Waffe und Entfernung                       |
| `npm run pictures`                  | Erzeugt Map-Bilder, Icons und Link-Vorschau neu                     |
| `npm run trailer`                   | Nimmt `docs/trailer.webm` auf                                       |

## Aufbau

| Ordner                                          | Aufgabe                                                          |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| `src/sim`                                       | Spielregeln ohne Grafik: Match, Bots, Horde, Treffer, Wegfindung |
| `src/modes`                                     | Ein Objekt je Modus                                              |
| `src/player`, `src/physics`, `src/weapons`      | Bewegung (120 Hz), Kollision, Waffen                             |
| `src/maps`                                      | Karten, Bausteine, eigene Maps                                   |
| `src/view`                                      | Alles Sichtbare                                                  |
| `src/net`                                       | Räume. Der Host rechnet, Gäste sagen ihre Bewegung voraus        |
| `src/core`                                      | Hülle, laufendes Match, Eingabe, Speicher, Fortschritt           |
| `src/ui`, `src/i18n`, `src/audio`, `src/editor` | Oberfläche, Texte, Klang, Editor                                 |

Mit `?debug` in der Adresse liegt das Spiel als `window.velocity` in der Konsole.
