# Modern Velocity – Alpine Tactical 3D Omnimovement Shooter

Ein 3D-First-Person-Movement-Shooter im Browser (**Vite + TypeScript + Three.js + PeerJS + Zero-Backend WSS-Fallback + Web Audio**):
- **360°-Omnimovement:** 360°-Sprint & Tac-Sprint (inkl. rückwärts), 360°-Omni-Slide & Slide-Cancel, 360°-Combat-Dive mit freiem Zielen/Schießen in der Luft, Bunny-Hop, Auto-Step-Up, Vault, Wall-Kick und Quick-Evade.
- **6 Modern-Warfare-Waffen & Live-3D-Waffenschmied:** M4A1 Tactical, MP5 Sub, AK-105, M870 Breacher, MK14 EBR, AX-50 Intervention – alle 5 Aufsatz-Slots sofort freigeschaltet, inkl. mathematisch zentriertem 3D-ADS.
- **3 Alpine-Tactical-Maps:** Shoot House, Highrise, Cargo Docks (Tag-Beleuchtung im MP/Parcours, automatisches Flutlicht-Nachtblau im Zombies-Modus).
- **3 Spielmodi:** Taktik-Gefecht (FFA/Team + Bots), CoD-Zombies (Runden, Pack-a-Punch I–III, 4 Perks, Power-Ups, Co-op-Revive) & Taktik-Parcours (60-s-Speedrun).
- **Zero-Backend 4er-Lobbies:** Direktes WebRTC P2P (`PeerJS`) + automatischer MQTT-over-WSS-Fallback (Port 443/8084) + lokaler Multi-Tab-Sync (`BroadcastChannel`). Keine API-Keys, kein Server-Hosting nötig.

## Lokal auf dem Mac starten

```bash
npm install --engine-strict=false
npm run dev
```

Dann im Browser öffnen: `http://localhost:5173` (für lokales 2–4-Spieler-Testen einfach mehrere Tabs öffnen).

## Sofort mit einem entfernten Freund spielen (vor GitHub-Upload)

Während `npm run dev` läuft, in einem zweiten Terminal:

```bash
npx cloudflared tunnel --url http://localhost:5173
```

Den angezeigten `https://....trycloudflare.com`-Link öffnen, in der **4er-Lobby** einen Raum erstellen und den Einladungslink (`?room=...`) schicken.

## Später auf GitHub & GitHub Pages veröffentlichen

```bash
git remote add origin https://github.com/gitmaximilian/modern-velocity.git
git push -u origin main
```

Für GitHub Pages: `npm run build` erzeugt ein rein statisches `dist/`-Verzeichnis mit relativen Pfaden (`base: './'`).
