# RunRoute

Statische GitHub-Pages-App zum Generieren von Jogging-Rundrouten.

## Dateien fuer GitHub Pages

Diese Dateien ins Repository hochladen:

- `index.html`
- `styles.css`
- `app.js`
- `manifest.webmanifest`
- `icon.svg`
- `service-worker.js`

`README.md` ist optional.

## API-Key

Die App nutzt openrouteservice fuer Rundrouten. Der API-Key wird in der App unter `API` eingetragen und nur lokal im Browser gespeichert. Er sollte nicht fest in `app.js` eingetragen werden.

## Funktionen

- Startpunkt per Karte oder aktueller Position
- Rundroute mit Wunschdistanz
- mehrere Varianten
- Bewertung nach Distanz, Ampelnaehe, Asphalt, unbefestigten Wegen und Steigung
- GPX-Export
- Teilen-Button mit GPX-Datei, wenn der Browser es unterstuetzt

## Ampeln

Ampeln werden kostenlos ueber OpenStreetMap/Overpass gesucht. Das ist eine Naeherung, weil Ampeln in OSM nicht ueberall vollstaendig erfasst sind.
