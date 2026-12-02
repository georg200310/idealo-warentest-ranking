# idealo Stiftung-Warentest-Kopfhörer-Ranking

Eine statische Rangliste, die auf die **einzelne Stiftung-Warentest-Note** eines idealo-Produktes sortiert. Bei gleicher Note kommt der niedrigere Preis zuerst.

## Ohne Server und ohne API: Browser-Collector

Der GitHub-Runner erhielt beim Live-Test HTTP 403 von idealo. Deshalb ruft GitHub Actions idealo nicht mehr auf. Die Erfassung erfolgt stattdessen lokal in deinem normalen Chrome-Browser, während du idealo-Produktseiten selbst öffnest.

### Collector installieren

1. Lade dieses Repository als ZIP herunter und entpacke es.
2. Öffne in Chrome `chrome://extensions`.
3. Aktiviere oben rechts **Entwicklermodus**.
4. Klicke auf **Entpackte Erweiterung laden**.
5. Wähle den Ordner `extension` aus dem entpackten Repository.

### Produkte erfassen

1. Öffne eine Kopfhörer-Produktseite auf idealo, zum Beispiel über eine normale Suche.
2. Auf der Produktseite erscheint unten rechts **„Zum Ranking hinzufügen“**.
3. Klicke auf den Button. Die Erweiterung liest den sichtbaren Produkttitel, den Preis und die Note aus dem Eintrag **„Stiftung Warentest“**.
4. Wiederhole das auf den Produktseiten, die du im Ranking haben möchtest.
5. Klicke auf das Erweiterungssymbol in Chrome und anschließend auf **„ranking.json exportieren“**.

Die Erweiterung speichert die gesammelten Produkte lokal im Browser. Sie öffnet keine weiteren Seiten, verwendet keine API und sendet die Daten nicht an einen Server.

### Neue Daten auf der Website veröffentlichen

1. Öffne das Repository auf GitHub.
2. Öffne den Ordner `data` und dann `ranking.json`.
3. Klicke auf das Stiftsymbol **Edit this file**.
4. Ersetze den gesamten Dateiinhalt durch den Inhalt deiner exportierten `ranking.json`.
5. Klicke auf **Commit changes**.

Der GitHub-Pages-Workflow veröffentlicht die aktualisierte Website nach dem Commit automatisch. Dafür muss einmalig unter **Settings → Pages → Build and deployment → Source** die Quelle **GitHub Actions** ausgewählt werden.

## Automatisierung und Grenzen

- Kein Self-hosted Runner erforderlich.
- GitHub Actions verwendet nur den öffentlichen GitHub-Runner für Tests und Website-Deployment.
- Die eigentliche Datenerfassung läuft in deinem Browser auf den Produktseiten, die du selbst öffnest.
- Die Rangliste sortiert automatisch nach der Stiftung-Warentest-Note und dann nach Preis.
- Die Website aktualisiert sich nach jedem Commit von `data/ranking.json`.
- Es gibt bewusst keinen unbeaufsichtigten Abruf von idealo von einem GitHub-Server. Der vorige GitHub-Runner erhielt HTTP 403; dieser Umbau versucht nicht, diese Serverantwort oder Zugriffsschutzmechanismen zu umgehen.

## Lokal testen

Benötigt werden Node.js 22 oder neuer und npm.

```bash
npm test
```

## Dateistruktur

```text
.
├── .github/workflows/
│   ├── deploy-pages.yml
│   └── test.yml
├── data/ranking.json
├── extension/
│   ├── manifest.json
│   ├── content.js
│   ├── popup.html
│   └── popup.js
├── scripts/parser.mjs
├── tests/parser.test.mjs
├── index.html
└── package.json
```
