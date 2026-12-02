# idealo Stiftung-Warentest-Kopfhörer-Ranking

Automatische Rangliste für Kopfhörer, deren Produktseite auf idealo einen eigenen Eintrag von **Stiftung Warentest** mit Note anzeigt.

## Automatische Aktualisierung

- GitHub Actions prüft täglich um 03:15 UTC (04:15 Uhr deutscher Winterzeit).
- Es werden vier Suchbegriffe verwendet: Kopfhörer, Bluetooth-Kopfhörer, In-Ear-Kopfhörer und Over-Ear-Kopfhörer.
- Standardmäßig werden höchstens 20 Produktlinks je Suchbegriff und insgesamt 80 Produktseiten geprüft.
- Erfasst werden nur Produkte mit einem eindeutig erkannten Stiftung-Warentest-Eintrag.
- Sortierung: beste Stiftung-Warentest-Note zuerst (1,0 ist besser als 2,0), danach der günstigere Preis.
- Nach erfolgreichem Lauf wird `data/ranking.json` automatisch aktualisiert.

Der erste Lauf wird nach dem Hinzufügen des Workflows auf `main` gestartet. Danach kann er im Tab **Actions** manuell gestartet werden.

## Website veröffentlichen

1. Öffne **Settings → Pages**.
2. Unter **Build and deployment → Source** wähle **GitHub Actions**.
3. Der Workflow **Publish idealo Warentest Ranking** veröffentlicht die Website nach einem erfolgreichen Datenerfassungslauf.
4. Zum erneuten Veröffentlichen kann der Pages-Workflow im Tab **Actions** manuell gestartet werden.

Der Datenerfassungs-Workflow fordert `contents: write` an, damit er `data/ranking.json` committen kann. Der Pages-Workflow fordert `pages: write` und `id-token: write` an.

## Einstellungen

| Variable | Standard | Bedeutung |
|---|---:|---|
| `MAX_PRODUCTS` | `80` | Maximale Zahl unterschiedlicher Produktseiten pro Lauf |
| `MAX_PRODUCTS_PER_QUERY` | `20` | Höchstzahl der Links je Suchbegriff |
| `REQUEST_DELAY_MS` | `1800` | Pause zwischen Seitenaufrufen in Millisekunden |

Die Suchbegriffe können über `IDEALO_SEARCH_QUERIES` als durch `|` getrennte Liste verändert werden. Geprüft wird momentan nur die erste Suchergebnisseite pro Suchbegriff.

## Lokal testen

Benötigt werden Node.js 22 oder neuer und npm.

```bash
npm install
npx playwright install chromium
npm test
npm run update-ranking
```

Für einen kleinen lokalen Testlauf:

```bash
MAX_PRODUCTS=8 MAX_PRODUCTS_PER_QUERY=2 REQUEST_DELAY_MS=2000 npm run update-ranking
```

## Wichtiger Freigabe- und Betriebs-Hinweis

Automatisiertes Auslesen nur in einer Umgebung einsetzen, in der diese Nutzung ausdrücklich freigegeben ist. Das Projekt ist ein technischer Prototyp für autorisierte Entwicklungs-/Testzwecke. Es umgeht keine Logins, Captchas, Zugriffssperren oder sonstigen Schutzmaßnahmen. Bei HTTP 403, HTTP 429 oder einer erkannten Zugriffskontrolle bricht der Lauf ab und überschreibt die vorhandene Rangliste nicht.

GitHub Actions läuft auf Infrastruktur von GitHub, nicht innerhalb des idealo-Unternehmensnetzes. Vor einem internen Einsatz muss geprüft werden, ob ein externer Runner und die Ablage der Daten in diesem öffentlichen Repository erlaubt sind. Für interne oder vertrauliche Daten sollte ein freigegebener Self-hosted Runner und ein privates Repository verwendet werden.

## Dateistruktur

```text
.
├── .github/workflows/update-ranking.yml
├── .github/workflows/deploy-pages.yml
├── data/ranking.json
├── scripts/parser.mjs
├── scripts/update-ranking.mjs
├── tests/parser.test.mjs
├── index.html
└── package.json
```
