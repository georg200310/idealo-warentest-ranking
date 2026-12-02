# idealo Stiftung-Warentest-Kopfhörer-Ranking

Automatische Rangliste für Kopfhörer, deren Produktseite auf idealo einen eigenen Eintrag von **Stiftung Warentest** mit Note anzeigt.

## Datenaktualisierung und Runner

Der Prototyp verwendet Playwright, um sichtbare Texte von Such- und Produktseiten zu lesen. Der GitHub-hosted Runner erhielt beim ersten Live-Test HTTP 403; deshalb ist der Update-Workflow auf einen Linux-x64-Self-hosted-Runner eingestellt.

**Wichtig:** Dieses Repository ist öffentlich. Einen internen Firmen-Runner nur nach Freigabe durch IT/Security und mit einem passenden Sicherheitskonzept an dieses Repository anbinden. Bei internen oder vertraulichen Tests sollte ein privates Repository verwendet werden. Keine Zugriffssperren, Logins oder Captchas umgehen. Bei HTTP 403/429 beendet das Skript den Lauf und lässt die vorhandene Rangliste unverändert.

Sobald ein freigegebener Runner mit den Labels `self-hosted`, `linux` und `x64` verbunden ist, kann der Workflow manuell gestartet werden; danach läuft er täglich um 03:15 UTC (04:15 Uhr deutscher Winterzeit). Das Skript installiert Playwright/Chromium, testet den Parser und prüft standardmäßig maximal 80 Produktseiten mit 1,8 Sekunden Pause zwischen Seitenaufrufen.

## GitHub Pages aktivieren

1. Öffne **Settings → Pages**.
2. Unter **Build and deployment → Source** wähle **GitHub Actions**.
3. Nach einem erfolgreichen Datenerfassungslauf veröffentlicht der Workflow **Publish idealo Warentest Ranking** die Website.
4. Eine erneute Veröffentlichung lässt sich über **Actions → Publish idealo Warentest Ranking → Run workflow** starten.

Der Datenerfassungs-Workflow fordert `contents: write` an, damit er `data/ranking.json` committen kann. Der Pages-Workflow fordert `pages: write` und `id-token: write` an.

## Ranking-Logik

- Vier Suchbegriffe: Kopfhörer, Bluetooth-Kopfhörer, In-Ear-Kopfhörer und Over-Ear-Kopfhörer.
- Maximal 20 Produktlinks je Suchbegriff, insgesamt maximal 80 verschiedene Produktseiten.
- Es werden nur Produkte mit einem eindeutig erkannten Stiftung-Warentest-Eintrag berücksichtigt.
- Die Note wird nicht mit der allgemeinen idealo-Durchschnittsnote der Testberichte verwechselt.
- Sortierung: beste Stiftung-Warentest-Note zuerst (1,0 ist besser als 2,0), danach günstigerer Preis.
- Nach erfolgreichem Lauf wird `data/ranking.json` aktualisiert.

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
