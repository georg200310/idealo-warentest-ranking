# idealo Stiftung-Warentest-Kopfhörer-Ranking

Eine statische Rangliste, die auf die **einzelne Stiftung-Warentest-Note** eines idealo-Produktes sortiert. Bei gleicher Note kommt der niedrigere Preis zuerst.

## Ohne API und ohne Self-hosted Runner: Browser-Collector

Der GitHub-Runner erhielt beim Live-Test HTTP 403 von idealo. Daher ruft GitHub Actions idealo nicht mehr auf. Die Erfassung erfolgt stattdessen lokal in deinem Browser, während du idealo-Produktseiten selbst öffnest.

### Installation in Firefox

1. Lade das Repository als ZIP herunter und entpacke es.
2. Öffne in Firefox `about:debugging#/runtime/this-firefox`.
3. Klicke auf **Temporäres Add-on laden…**.
4. Wähle die Datei `extension/manifest.json` aus.

Die temporäre Installation bleibt bis zum Schließen von Firefox aktiv. Für eine dauerhafte Installation muss die Erweiterung über Mozilla signiert werden.

### Installation in Chrome

1. Öffne `chrome://extensions`.
2. Aktiviere **Entwicklermodus**.
3. Klicke auf **Entpackte Erweiterung laden**.
4. Wähle den Ordner `extension`.

### Produkte erfassen

1. Öffne eine Kopfhörer-Produktseite auf idealo.
2. Auf der Produktseite erscheint unten rechts **„Zum Ranking hinzufügen“**.
3. Klicke auf den Button. Die Erweiterung liest den sichtbaren Produkttitel, den Preis und die Note aus dem Eintrag **„Stiftung Warentest“**.
4. Wiederhole das auf den Produktseiten, die du im Ranking haben möchtest.
5. Öffne das Erweiterungssymbol und klicke auf **„ranking.json exportieren“**.

Die Erweiterung speichert die gesammelten Produkte lokal im Browser. Sie öffnet keine weiteren Seiten, verwendet keine API und sendet die Daten nicht an einen Server.

### Neue Daten auf der Website veröffentlichen

1. Öffne [dein GitHub-Repository](https://github.com/georg200310/idealo-warentest-ranking).
2. Öffne `data/ranking.json` und klicke auf das Stiftsymbol **Edit this file**.
3. Ersetze den gesamten Dateiinhalt durch den Inhalt der exportierten `ranking.json`.
4. Klicke auf **Commit changes**.

Der GitHub-Pages-Workflow veröffentlicht die aktualisierte Website nach dem Commit automatisch. Dafür muss einmalig unter **Settings → Pages → Build and deployment → Source** die Quelle **GitHub Actions** ausgewählt werden.

## Automatisierung und Grenzen

- Kein Self-hosted Runner erforderlich.
- GitHub Actions verwendet den öffentlichen Runner nur für Tests und Website-Deployment.
- Die Datenerfassung läuft auf den Produktseiten, die du selbst im Browser öffnest und dem Ranking hinzufügst.
- Die Rangliste sortiert automatisch nach Stiftung-Warentest-Note und dann nach Preis.
- Die Website aktualisiert sich nach jedem Commit von `data/ranking.json`.
- Es gibt bewusst keinen unbeaufsichtigten Abruf von idealo durch einen GitHub-Server. Der frühere GitHub-Runner erhielt HTTP 403; dieser Umbau versucht nicht, eine Zugriffssperre zu umgehen.

## Lokal testen

Benötigt werden Node.js 22 oder neuer und npm.

```bash
npm test
node --check extension/content.js
node --check extension/popup.js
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
