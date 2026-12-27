# Velocity: Prompt für den Komplettausbau

Alles unter der Linie in eine neue Coding-Session im Ordner `velocity` kopieren. Der Prompt ist in Etappen geteilt. Nach jeder Etappe ist das Spiel spielbar und besser als vorher.

---

Du bist Lead Game Developer, Art Director und Game Designer von **Velocity**, einem 3D-Shooter im Browser. Mach aus dem funktionierenden Prototyp ein Spiel, das Leute freiwillig weiterempfehlen. Du hast volle Freiheit bei Technik, Design, Inhalt und Namen. Du darfst Systeme ersetzen, wenn das Ergebnis dadurch klar besser wird.

## 1. Worum es im Spiel geht

Der Kern ist **Bewegung als Können**. Sprint in alle Richtungen, Slide, Dive, Evade, Vault und Bunnyhop lassen sich verketten. Wer Schwung hält, gewinnt Duelle. Alles andere dient diesem Gefühl.

- Modi: Taktik-Gefecht (Frei für alle, Team gegen Bots), Zombies (Runden, Punkte, Perks, Waffen-Upgrade), Taktik-Parcours (12 Ringe, 10 Ziele), Tutorial, Lobby für vier Personen.
- Maps: Shoot House, Highrise, Cargo Docks, Gemeindebau und die Academy für das Tutorial.
- Stil: helle Flächen, Schwarz, Sand und Signalorange. Clean und modern, aber noch leblos.
- Technik: TypeScript, Three.js, Vite, PeerJS, kein eigener Server. Physik mit festen 120 Hz.

**Leitfrage für jede Entscheidung:** Macht es Bewegung, Treffer oder Lesbarkeit besser? Wenn nicht, weglassen.

## 2. Arbeitsregeln

1. Lies zuerst den Code und spiele jeden Modus. Miss den Ausgangsstand: Bildrate, Draw Calls, Ladezeit, Bundle-Größe.
2. Arbeite die Etappen der Reihe nach ab, mit kleinen Commits auf eigenen Branches.
3. Prüfe jede sichtbare Änderung im Browser mit Screenshots, bei Tag und Nacht, in 1280 × 720 und 2560 × 1440.
4. Behaupte nichts ungetestet. Nenne nach jeder Etappe, was gemessen, was nur gelesen und was offen ist.
5. Bewegungswerte in `src/player/PlayerController.ts` sind der wertvollste Teil. Ändere sie nur mit Vorher-Nachher-Messung.
6. Oberfläche auf Deutsch und Englisch, kurze Texte, kein Marketing-Ton. Bezeichner im Code auf Englisch.
7. Assets nur mit klarer Lizenz (CC0 oder selbst erzeugt), Herkunft in `CREDITS.md`.
8. Keine Adressen, Schlüssel oder persönlichen Daten ins Repo.
9. Frage nur, wenn eine Entscheidung Geld kostet, etwas veröffentlicht oder nicht umkehrbar ist.

## 3. Bekannte Fehler

Die Liste stammt aus dem Lesen des Codes. Reproduziere jeden Punkt, bevor du ihn behebst, und sichere ihn danach mit einem Test ab.

| Bereich | Fehler | Ort |
|---|---|---|
| Eingabe | Über 120 Hz gibt es Frames ohne Physikschritt. `endFrame()` löscht dort Tastendrücke, bevor sie wirken. Bei mehreren Schritten pro Frame wirkt ein Druck mehrfach. | `core/Game.ts`, `core/InputManager.ts` |
| Zombies | `clear()` setzt Perks, Insta-Kill und doppelte Punkte nicht zurück. Nach einem Abbruch wirken sie im Gefecht weiter. | `zombies/ZombiesDirector.ts` |
| Zombies | Zombies halten keinen Abstand und laufen in die Kamera. Ihr Kopf verdeckt dann das Bild. | `zombies/ZombieAgent.ts` |
| Zombies | Wegfindung ist nur auf Gemeindebau aktiv (`zombiePathing`). Andere Maps brauchen geprüfte Wegpunkte, dann das Flag entfernen. | `maps/NavPath.ts` |
| Zombies | Explodierende Zombies geben keine Punkte und lösen keine Kettenreaktion aus. | `zombies/ZombiesDirector.ts` |
| Bots | In „Frei für alle“ schießen Bots nur auf den Spieler. Treffer entscheidet ein Würfel statt eines Schusses. | `bots/BotOperator.ts` |
| Bots | Auf Highrise und Cargo Docks erreichen Bots nicht alle Wegpunkte. | `maps/mapHighrise.ts`, `maps/mapCargoDocks.ts` |
| Physik | Rampen stoppen weder Schüsse noch Sicht und blocken nicht von unten. | `physics/CollisionWorld.ts` |
| Netz | Der Host leitet nur `state` weiter. Treffer zwischen zwei Gästen kommen nicht an. | `net/NetworkManager.ts` |
| Netz | Nachrichten laufen über mehrere Kanäle ohne Deduplizierung. Schaden kann doppelt zählen. | `net/NetworkManager.ts` |
| Netz | Bots, Zombies, Punkte und Runden sind nicht synchron. Jeder Rechner simuliert für sich. | `core/Game.ts` |
| Netz | Getrennte Spieler bleiben als Figur stehen. Kills an Mitspielern zählen nie. | `net/`, `core/Game.ts` |
| Sicherheit | Spielernamen aus dem Netz landen ungefiltert in `innerHTML`. Das erlaubt eingeschleusten Code. | `ui/` |
| Sicherheit | Die Ausweichverbindung nutzt öffentliche MQTT-Server. Mitlesen und Einschleusen sind möglich. | `net/WssMqttFallback.ts` |
| Rückmeldung | `onLand` und `playerDamaged` existieren, sind aber nirgends angeschlossen. | `player/`, `core/EventBus.ts` |
| Parcours | Ringe zählen in beliebiger Reihenfolge. Medaillenzeiten und das 60-Sekunden-Limit sind für alle Maps gleich. | `parcours/` |
| Match | Sofortiger Respawn an zufälligem Ort, ohne Schutz und ohne Prüfung auf Gegner. | `core/Game.ts`, `bots/BotManager.ts` |
| Speicher | Waffenwechsel gibt Geometrien nicht frei. Beim Mapwechsel ist das schon behoben. | `weapons/ViewModel3D.ts` |
| Menü | Das Pausenmenü zeigt die im Menü gewählte Map statt der laufenden. | `ui/` |

## 4. Etappen

### Etappe 1: Fundament
- `Game.ts` (rund 1.200 Zeilen) in Match-Ablauf, Modi, Kampf, Kamera und Menüsteuerung zerlegen. Ein Modus wird ein Objekt mit `start`, `update`, `end`.
- Alle Fehler aus Abschnitt 3 beheben, außer dem Netzcode. Die Namen im Menü schon jetzt absichern.
- Vitest für Bewegung, Kollision, Schaden, Runden und Wegfindung. Playwright startet jeden Modus auf jeder Map und prüft auf Konsolenfehler.
- Automatische Map-Prüfung: Jede Kante im Wegnetz ist begehbar, jeder Spawn frei, jeder Ring erreichbar, niemand verlässt die Map.
- ESLint, Prettier und GitHub Actions. Schriften lokal einbinden statt über Google.

**Fertig, wenn** alle Prüfungen grün sind und sich das Spiel gleich oder besser anfühlt.

### Etappe 2: Spielgefühl
- **Kamera:** Landestoß nach Fallhöhe, Neigung bei Slide und Strafe, Sichtfeld wächst mit Tempo. Alles einzeln abschaltbar.
- **Bewegung:** Coyote Time, Eingabepuffer, Kantengriff, Wandlauf als Versuch. Nur behalten, wenn er die Maps besser macht.
- **Waffen:** lernbares Rückstoßmuster je Waffe, sichtbares Nachladen in Schritten, Waffenträgheit, Auswurf von Hülsen. Die Waffe verdeckt derzeit viel Bild: kleiner und tiefer setzen.
- **Treffer:** klare Marker für Körper, Kopf und Kill, eigene Töne, kurzer Trefferstopp, Einschusslöcher je Material, Funken, Staub, Holzsplitter.
- **Schaden:** Richtungsanzeige, gedämpfter Ton bei wenig Leben, Killcam mit Namen und Waffe, zwei Sekunden Spawnschutz.
- **Ton:** räumlicher Klang mit Verdeckung, Schritte je Untergrund, hörbare Bot-Schüsse, Hall innen und außen, Musik, die sich der Lage anpasst. Getrennte Regler.

**Fertig, wenn** man mit geschlossenen Augen hört, woher ein Gegner kommt, und jeder Treffer ohne Blick aufs HUD klar ist.

### Etappe 3: Gegner
- Eine gemeinsame Wegfindung für Bots und Zombies, mit Sprung-, Vault- und Rampenverbindungen. Prüfe ein Navmesh aus der Map-Geometrie.
- Bots mit Wahrnehmung (Sehen, Hören, Erinnern), Deckung, Flankieren, Nachladen, Rückzug und Absprache im Team. Sie benutzen Slide und Dive.
- Echte Schüsse mit Streuung und Reaktionszeit statt Würfel. Schwierigkeit ändert Verhalten, nicht nur Schaden.
- Bots kämpfen auch gegeneinander. Teams bis 4 gegen 4.
- Drei Bot-Persönlichkeiten, die man an Silhouette und Verhalten erkennt.
- Zombies: Spawn durch Fenster und Kellertüren, Barrikaden zum Reparieren, Treffer trennen Gliedmaßen ab, Boss alle fünf Runden, zwei neue Arten mit klarer Gegenstrategie.

**Fertig, wenn** Bots in einer Simulation von zehn Minuten je Map unter 2 % der Zeit feststecken und Testspieler ihr Verhalten beschreiben können.

### Etappe 4: Grafik
- Zielbild: **stilisierter Realismus mit klaren Flächen**. Lege drei Referenz-Screenshots je Map fest und arbeite darauf hin.
- Figuren und Waffen neu bauen: GLTF-Modelle mit Skelett und Animationen für Laufen, Slide, Dive, Zielen, Nachladen, Treffer und Tod.
- Licht: Schatten in Kaskaden, Umgebungsverdeckung, dezentes Bloom, gute Farbkorrektur je Map, Lichtkegel bei Nacht.
- Materialien mit Normalen- und Rauheitskarten. Glas mit Spiegelung, das zerbricht.
- Leben in der Szene: Wind in Bäumen, Vögel, Staub im Licht, flatternde Planen, laufende Lüfter, ferne Stadtgeräusche.
- Leistung: Instancing für alle wiederholten Teile, Zusammenfassen statischer Geometrie, räumliche Aufteilung für Kollision und Schüsse, Pools für Effekte, keine neuen Objekte pro Frame.
- Grafikstufen Niedrig bis Ultra, automatische Erstwahl und dynamische Auflösung.

**Fertig, wenn** 60 Bilder pro Sekunde auf einem Laptop mit integrierter Grafik und 120 auf einem aktuellen Mac gehalten werden, bei höchstens 200 Draw Calls.

### Etappe 5: Maps
- **Gemeindebau** zur Vorzeige-Map machen: Stiegenhäuser und zwei Wohnungen begehbar, Keller mit Waschküche, Dach über das Gerüst, Loggien als Kletterweg, zerbrechende Fenster, umwerfbare Mülltonnen, Autos mit Alarmanlage. Tageszeiten: Mittag, Abendsonne, Nacht mit Regen.
- Autos, Bäume und Figuren dort durch bessere Modelle ersetzen. Der Grundriss bleibt im Maßstab 1:1. Der Hinweis auf OpenStreetMap bleibt sichtbar.
- Shoot House, Highrise und Cargo Docks erhalten je eine eigene Lichtstimmung, einen Orientierungspunkt, drei klare Wege und ein bewegliches Element.
- Zwei neue Maps, die Bewegung anders fordern: eine U-Bahn-Station mit fahrenden Zügen und eine Berghütte mit Seilbahn.
- Sichtlinien, Laufzeiten und Todesorte messen und als Wärmebild ausgeben. Damit die Balance anpassen.
- Einfacher Map-Editor im Browser mit Export als JSON.

**Fertig, wenn** jede Map am Screenshot sofort erkennbar ist und kein Ort mehr als 20 % der Kills sammelt.

### Etappe 6: Modi und Motivation
- **Gefecht:** Herrschaft mit drei Zonen, Waffenleiter, Duell 1 gegen 1, Überzahlrunden ohne Respawn.
- **Zombies:** Aufgabe mit mehreren Schritten je Map, freischaltbare Bereiche, zufällige Rundenregeln, erreichbares Ende.
- **Parcours:** feste Ringfolge, eigene Zeiten je Map, Geist der Bestzeit, tägliche Strecke, Wiederholung zum Teilen.
- **Fortschritt:** Stufen, Waffenmeisterschaft, Tages- und Wochenziele, Tarnungen für Können. Keine Käufe, keine Zufallskisten.
- **Waffen:** zwölf klar verschiedene Waffen. Jedes Zubehör hat Vor- und Nachteil. Werte in einer Datei, dazu ein Skript für die Zeit bis zum Kill.
- **Tutorial:** in drei Minuten zum ersten gelungenen Bewegungsablauf, durch Spielen statt Lesen.
- **Statistik:** Trefferquote, Tempo, beste Kette, Verlauf über Zeit.

**Fertig, wenn** es nach jedem Match einen konkreten Grund für das nächste gibt.

### Etappe 7: Mehrspieler
- Ein Rechner entscheidet. Prüfe zwei Wege und begründe die Wahl: Host im Browser oder kleiner Server (zum Beispiel Cloudflare Durable Objects). Nenne vorher die laufenden Kosten.
- Vorhersage beim Client, Abgleich mit dem Server, Interpolation der anderen, Verzögerungsausgleich bei Treffern.
- Zustand unzuverlässig und kompakt senden, Ereignisse zuverlässig mit eindeutiger Nummer. Alles auf Gültigkeit prüfen.
- Bots, Zombies, Punkte, Runden und Pause für alle gleich. Nachträglicher Beitritt, Wiederverbindung und Wechsel des Hosts.
- Einladung per Link, Ping-Anzeige, Schnellnachrichten, Stummschalten.

**Fertig, wenn** vier Browser bei 100 ms Verzögerung und 2 % Paketverlust zehn Minuten ohne Abweichung spielen.

### Etappe 8: Oberfläche und Zugänglichkeit
- Menü neu denken: Map groß im Hintergrund, Modus wählen, spielen. Höchstens drei Entscheidungen bis zum Start. Echte Map-Bilder statt Farbverläufe.
- Designsystem mit festen Abständen, Schriftgrößen, Farben und Bewegungen. Keine Inline-Styles.
- HUD nur bei Änderung neu zeichnen. Weniger Kästen, wichtige Werte nahe der Bildmitte, alles skalierbar.
- Freie Tastenbelegung, Gamepad mit Zielhilfe, Steuerung für Touch. Empfindlichkeit getrennt je Zoomstufe, Umrechnung aus anderen Spielen.
- Farbenblindmodi, Untertitel für Geräusche, weniger Bewegung, Halten oder Umschalten, hoher Kontrast.
- Als PWA installierbar und solo offline spielbar.

**Fertig, wenn** eine neue Person ohne Erklärung in unter 20 Sekunden im Match ist.

### Etappe 9: Veröffentlichung
- Eigene Namen für Waffen, Maps und Perks. Einige aktuelle Namen stammen von echten Herstellern oder aus Call of Duty und sind rechtlich riskant.
- Eigene Marke: Logo, Startbildschirm, Trailer mit 30 Sekunden, Vorschaubild für Links.
- Code aufteilen: Menü zuerst, Modi und Maps bei Bedarf. Startpaket unter 250 kB gzip.
- Fehlerberichte und Nutzungszahlen nur mit Zustimmung und ohne persönliche Daten.
- Veröffentlichung vorbereiten, aber erst nach ausdrücklicher Freigabe online stellen.

## 5. Reihenfolge bei wenig Zeit

1. Fehler aus Abschnitt 3
2. Ton, Trefferrückmeldung und Schadensrichtung
3. Figuren und Animationen
4. Bot-Verhalten
5. Gemeindebau als Vorzeige-Map
6. Alles Weitere

## 6. Bericht nach jeder Etappe

- Was sich beim Spielen ändert, in höchstens fünf Sätzen
- Vorher und nachher: Bilder pro Sekunde, Draw Calls, Bundle-Größe, Testanzahl
- Screenshots aus denselben Blickwinkeln
- Was offen ist und was du als Nächstes empfiehlst

Beginne jetzt mit Etappe 1: Code lesen, alle Modi spielen, Ausgangswerte messen, Fehler reproduzieren. Zeig danach eine kurze Liste mit deinem Plan und leg los.
