# VELOCITY – Alpine Tactical 3D Omnimovement Shooter

Ein schneller 3D-First-Person-Movement-Shooter im Browser (**Vite + TypeScript + Three.js + PeerJS + Zero-Backend WSS-Fallback + Web Audio**), inspiriert von _THE FINALS_, _Mirror’s Edge_, _Counter-Strike_ und _Call of Duty: Modern Warfare_:

- **CS-Bunnyhop & 360°-Omnimovement:** `Space` gedrückt halten für echtes Counter-Strike-Auto-Bunnyhopping + Air-Strafing (`A`/`D` + Mauskurve), 360°-Sprint & Tac-Sprint (inkl. rückwärts), 360°-Omni-Slide & Slide-Cancel, 360°-Combat-Dive mit freiem Schießen in der Luft, Auto-Step-Up, Vault, Wall-Kick und Quick-Evade.
- **Interaktives 10-Schritte-Tutorial:** Eigene _Velocity Academy_ Trainings-Arena + Übersicht für alle Mechaniken (Movement, CS-Bhop, 3D-ADS, Waffenschmied, Bots/UAV, Zombies Pack-a-Punch/Perks & 4er-Lobby).
- **6 Modern-Warfare-Waffen & Live-3D-Waffenschmied:** M4A1 Tactical, MP5 Sub, AK-105, M870 Breacher, MK14 EBR, AX-50 Intervention – alle 5 Aufsatz-Slots sofort freigeschaltet, inkl. First-Person-Handschuhen, beweglichem Verschluss/Pump-Action, zentriertem 3D-ADS (ohne erzwungenen Kamera-Zoom, optional zuschaltbar) und FOV-Slider (`75°–120°`).
- **3 Detaillierte Alpine-Tactical-Arenen:** Shoot House, Highrise, Cargo Docks mit 360°-Skyline, begehbaren ISO-Containern, Slide-Gates, Flutlichtmasten, Glasdächern und automatischem Nacht-Flutlicht im Zombies-Modus.
- **Gemeindebau (Wien, Maßstab 1:1):** Wohnhof mit Sackgasse, begehbarem Baugerüst, Durchgang im Erdgeschoss und entkerntem Stockwerk. Grundriss © OpenStreetMap-Mitwirkende (ODbL).
- **Zero-Backend 4er-Lobbies:** Direktes WebRTC P2P (`PeerJS`) + automatischer MQTT-over-WSS-Fallback (Port 443/8084) + lokaler Multi-Tab-Sync (`BroadcastChannel`). Keine API-Keys, kein Server-Hosting nötig.

## Lokal auf dem Mac starten

```bash
npm install --engine-strict=false
npm run dev
```

Im Browser öffnen: `http://localhost:5173` (für lokales 2–4-Spieler-Testen mehrere Tabs öffnen).

## Sofort mit einem entfernten Freund spielen (vor GitHub-Upload)

Während `npm run dev` läuft, in einem zweiten Terminal:

```bash
npx cloudflared tunnel --url http://localhost:5173
```

Den angezeigten `https://....trycloudflare.com`-Link öffnen, in der **4er-Lobby** einen Raum erstellen und den Einladungslink (`?room=...`) teilen.

## Später auf GitHub & GitHub Pages veröffentlichen

```bash
git remote add origin https://github.com/gitmaximilian/velocity.git
git push -u origin main
```

`npm run build` erzeugt ein rein statisches `dist/`-Verzeichnis mit relativen Pfaden (`base: './'`).
