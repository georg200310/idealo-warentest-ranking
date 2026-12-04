# Kopfhörer-Check – 308 Modelle aus dem test.de-Test

Eine App, die **alle 308 Kopfhörer aus der öffentlichen test.de-Tabelle** durchsuchbar macht: Name, Marke, Bauform, ANC, Gewicht, Preis, Testprogramm und Produktbild. Bei **181 Modellen** ist zusätzlich die Stiftung-Warentest-Note öffentlich belegt und wird angezeigt. Bei den übrigen 127 Modellen ist die Note auf test.de nur mit kostenpflichtigem Zugang sichtbar – sie wird **nicht geschätzt**.

Die Website läuft ohne Build-Schritt. Ein kleiner Node-Server liefert sie aus und kann zusätzlich einen idealo-Produktlink live nachschlagen.

## Schnellstart

Voraussetzung: Node.js 20 oder neuer.

```bash
npm start
```

Dann <http://localhost:3000> öffnen. Es sind keine Abhängigkeiten zu installieren – der Server nutzt nur Node-Bordmittel.

```bash
npm test       # Parser, Zusammenführen, Manifest, Datensatz, Server, Darstellungslogik
npm run check  # Syntaxprüfung aller Skripte und der Erweiterung
```

## Was die App kann

- **Alle 308 Modelle** der test.de-Tabelle als Karten mit Preis, Bauform, ANC, Veröffentlichungsdatum, Testprogramm, Bild und Link zur test.de-Detailseite.
- **181 öffentliche Stiftung-Warentest-Noten** aus idealo-Testeinträgen, inklusive Fazit und Testdatum sowie – soweit erfasst – idealo-Bestpreis. Nur diese Modelle bekommen eine Platznummer.
- **Suche und Filter** nach Modell, Marke, Testprogramm, Bauform, Note und Maximalpreis; Sortierung nach Note, Preis, Veröffentlichung oder Name. Der Filter **„Ohne öffentliche Note“** zeigt die 127 Modelle ohne sichtbare Note.
- **Detailansicht** mit öffentlichen test.de-Produktdaten, Preisquelle, Note (falls vorhanden) und einem klaren Hinweis, wenn die Note nicht öffentlich ist.
- **CSV-Export** der aktuell gefilterten Auswahl inklusive Note, Preisquelle, Testprogramm und beiden Links.
- **Live-Abruf**: idealo-Produktlink einfügen, der Server liest die Seite und gibt die Stiftung-Warentest-Note zurück.
- **Datenstand** und Quellenhinweis direkt in der App.

**Kein vollständiges Notenranking:** Die 308 Modelle sind vollständig, die Noten nicht. 181 Noten sind öffentlich belegt; 127 Noten liegen hinter der test.de-Zugangsschranke. Die App zeigt dort „Note nicht öffentlich“ statt einer erfundenen Zahl.

## Daten

`data/ranking.json` enthält den aktuellen Datensatz: **308 Modelle**, erfasst am **4. Dezember 2026**, davon **181 mit öffentlicher Note**. Beispiele:

| Modell | Stiftung Warentest | Veröffentlichung | Preis | Quelle |
| --- | --- | --- | --- | --- |
| Apple AirPods Pro 3 | sehr gut (1,3) | 08.01.2026 | 189,90 € | idealo |
| Bose QuietComfort Ultra Earbuds (2. Gen.) | sehr gut (1,5) | 16.12.2025 | 185,25 € | idealo |
| Sony WH-1000XM6 | sehr gut (1,5) | 16.12.2025 | 322,99 € | idealo |
| Bose QuietComfort Ultra (2. Generation) | gut (1,6) | 28.01.2026 | 310,09 € | idealo |
| Apple AirPods 4 | gut (2,3) | 04.12.2024 | 108,90 € | idealo |
| Adidas Z.N.E. 01 | nicht öffentlich | 06.10.2022 | 68,00 € | test.de |

Die 308 Namen, Preise, Bilder und Detailseiten stammen aus der öffentlichen test.de-Tabelle „Bluetooth-Kopfhörer-Test“ und ihren Detailseiten. Die Produktbilder liegen als WebP-Thumbnails unter `assets/testde/`. Die 181 Noten und Fazits stammen aus öffentlich sichtbaren Stiftung-Warentest-Einträgen auf idealo. Bei den 20 zuerst erfassten Modellen wird der erfasste idealo-Bestpreis angezeigt; bei den später ergänzten Noten bleibt der test.de-Durchschnittspreis stehen. Die zusätzlichen 161 Noten wurden über die öffentliche idealo-Suche und die jeweiligen Produktseiten gefunden; unsichere Varianten wurden nicht übernommen.

test.de nennt seinen Preis „Mittlerer Onlinepreis“ und bezieht ihn von Geizhals – es ist **kein idealo-Bestpreis**. Deshalb steht an jeder Karte die Preisquelle.

### Daten aktualisieren

Die 308 test.de-Modelle sind der feste Rahmen. Neue öffentliche Noten können über die Browser-Erweiterung oder den Collector ergänzt werden, solange die Note auf idealo sichtbar ist:

**1. Browser-Erweiterung**

1. `extension/` in Firefox über `about:debugging#/runtime/this-firefox` → „Temporäres Add-on laden“ oder in Chrome über `chrome://extensions` → „Entpackte Erweiterung laden“ installieren.
2. Eine idealo-Kopfhörer-Produktseite öffnen und unten rechts auf **„Zum Ranking hinzufügen“** klicken.
3. Im Erweiterungs-Popup **„ranking.json exportieren“** wählen und den Export zusammenführen:

   ```bash
   npm run collect -- --json ranking.json
   ```

   Der Collector ergänzt neue Modelle und aktualisiert vorhandene, ohne den übrigen Datensatz zu ersetzen. Die benoteten Modelle tragen ihren idealo-Produktlink, sodass sie wiedergefunden werden.

**2. Collector auf der Kommandozeile**

```bash
# Produktseite direkt abrufen
npm run collect -- --url "https://www.idealo.de/preisvergleich/OffersOfProduct/206509477_-wh-1000xm6-sony.html"

# lokal gespeicherte Seite (Strg+S im Browser) einlesen
npm run collect -- --html seite.html

# Export der Browser-Erweiterung zusammenführen
npm run collect -- --json ranking.json

# ganzen Ordner mit gespeicherten Seiten verarbeiten
npm run collect -- --html-dir gespeicherte-seiten --dry-run
```

Der Collector **führt** neue Produkte mit dem bestehenden Datensatz zusammen: Note, Preis und Testdatum werden aktualisiert, während gepflegte Felder wie Bauform, Akku, Eckdaten und das lokal gespeicherte Produktbild erhalten bleiben. Geschrieben wird atomar über eine temporäre Datei.

**3. Live-Abruf in der App**

Die App ruft `GET /api/lookup?url=…` auf. Der Server prüft, dass es eine idealo-Produktseite ist, lädt die Seite und parst sie mit demselben Parser wie der Collector. Der Live-Abruf braucht die vollständige Produkt-URL; eine Suche nach Modellnamen gibt es nicht.

## Grenzen und Ehrlichkeit

- **127 Noten sind nicht öffentlich.** test.de verlangt für die vollständigen Testergebnisse einen kostenpflichtigen Zugang („Testergebnisse für 308 Kopfhörer freischalten“). Die App umgeht diese Schranke nicht und schätzt keine Noten. Nur 181 Noten sind über öffentliche idealo-Einträge belegt.
- **test.de-Preise sind Durchschnittspreise.** Sie stammen von Geizhals und sind keine tagesaktuellen idealo-Bestpreise. Bei den 20 zuerst erfassten Modellen wird der erfasste idealo-Preis angezeigt; bei den später ergänzten Noten und allen übrigen Modellen steht der test.de-Durchschnittspreis.
- **idealo blockiert viele Server-Abrufe** mit HTTP 403 (Bot-Schutz). Der Live-Abruf funktioniert deshalb vor allem auf einem normalen Internetanschluss; in Rechenzentren und CI-Umgebungen antwortet idealo oft mit 403. Die App erklärt das im Browser, statt still zu scheitern.
- **Der Live-Abruf ist URL-basiert.** Die App sucht nicht nach Modellnamen und findet keine idealo-Seite selbst; sie liest eine Produktseite, deren Link eingefügt wird.
- **Preise sind Momentaufnahmen.** Der Erfassungstag steht in jeder Datei (`retrievedAt`, `generatedAt`, `priceDate`). Vor dem Kauf die aktuelle Produktseite prüfen.
- **Die idealo-Durchschnittsnote ist nicht die Stiftung-Note.** Der Parser nimmt ausschließlich den Eintrag mit der Quelle „Stiftung Warentest“. Der Durchschnitt über alle Testberichte wird nur informativ angezeigt.
- **Produktdaten können abweichen.** Bauform, ANC, Gewicht und Testprogramm stammen aus den öffentlichen test.de-Daten; Akku und Testwerte können kostenpflichtig oder herstellerabhängig sein. Fehlende Angaben werden als „keine Angabe“ angezeigt, nicht geschätzt.
- **Testmethoden ändern sich.** Die Stiftung Warentest passt ihre Prüfprogramme regelmäßig an; ältere Urteile sind nicht in jedem Detail mit neuen vergleichbar. Das Veröffentlichungsdatum steht deshalb an jedem Eintrag.
- **Keine offizielle Seite.** Weder test.de, idealo noch Stiftung Warentest betreiben oder billigen dieses Projekt. Noten und Fazits sind öffentlich sichtbare Einträge; Bildrechte liegen bei test.de bzw. den Herstellern.

## Projektstruktur

```text
.
├── index.html              # App-Markup
├── styles.css              # Gestaltung
├── app.js                  # Filter, Sortierung, Detailansicht, CSV, Live-Abruf
├── server.mjs              # statischer Server + /api/products + /api/lookup
├── data/ranking.json       # Datensatz (308 Modelle, Stand 04.12.2026)
├── assets/testde/          # 308 Produktbilder von test.de (WebP)
├── assets/products/        # ältere idealo-Thumbnails der zuerst erfassten 20 Modelle
├── scripts/
│   ├── parser.mjs          # idealo-Parser (Testeinträge, Preis, Name, Produktdaten)
│   ├── ui-model.mjs        # DOM-freie Darstellungslogik (Chips, Detailzeilen, Kennzahlen)
│   └── collect.mjs         # Collector-CLI (--url, --html, --html-dir, --json)
├── extension/              # Browser-Erweiterung (Firefox/Chrome, MV3)
├── tests/                  # node:test – Parser, Merge, Verträge, Server
└── .github/workflows/      # Tests + GitHub Pages
```

## Datenschema

```json
{
  "generatedAt": "2026-12-04T10:15:00Z",
  "source": "test.de – öffentliche Bluetooth-Kopfhörer-Tabelle; Stiftung-Warentest-Noten aus idealo, wo öffentlich sichtbar",
  "productCount": 308,
  "testdeCount": 308,
  "gradedCount": 181,
  "note": "Die Noten der übrigen Modelle sind auf test.de nur mit kostenpflichtigem Zugang sichtbar.",
  "products": [
    {
      "id": "ct-113-2023-ic21776-0398-00",
      "name": "WH-1000XM6",
      "brand": "Sony",
      "form": "Bügel",
      "anc": true,
      "batteryHours": 40,
      "weightGrams": 254,
      "bluetooth": "5.3",
      "url": "https://www.idealo.de/preisvergleich/OffersOfProduct/206509477_-wh-1000xm6-sony.html",
      "image": "assets/testde/ct-113-2023-ic21776-0398-00.webp",
      "price": 322.99,
      "priceSource": "idealo",
      "priceDate": "03.12.2026",
      "testdePrice": 369,
      "testde": {
        "id": "ct-113-2023-ic21776-0398-00",
        "detailUrl": "https://www.test.de/Bluetooth-Kopfhoerer-Test-4378783-detail/CT-113-2023!IC21776-0398-00/",
        "program": "Bluetooth-Kopfhörer 08/2023",
        "published": "2025-12-16",
        "publishedText": "16.12.2025",
        "available": true,
        "page": 13
      },
      "warentest": {
        "grade": 1.5,
        "gradeText": "sehr gut (1,5)",
        "label": "sehr gut",
        "date": "2025-12-16",
        "dateText": "16.12.2025",
        "tester": "Stiftung Warentest online",
        "verdict": "Fazit: Der Klang ist sehr gut und das ANC macht einen starken Job. …",
        "history": [],
        "source": "idealo"
      },
      "idealo": {
        "url": "https://www.idealo.de/preisvergleich/OffersOfProduct/206509477_-wh-1000xm6-sony.html",
        "price": 322.99,
        "priceText": "322,99 €",
        "offers": 108,
        "idealoGrade": 1.4,
        "idealoGradeText": "sehr gut (1,4)",
        "idealoTestCount": 44
      },
      "retrievedAt": "2026-12-04"
    },
    {
      "id": "ct-113-ic21776-0115-00",
      "name": "Z.N.E. 01",
      "brand": "Adidas",
      "form": "In-Ear",
      "anc": false,
      "batteryHours": null,
      "weightGrams": 8,
      "bluetooth": "ja",
      "url": null,
      "image": "assets/testde/ct-113-ic21776-0115-00.webp",
      "price": 68,
      "priceSource": "test.de",
      "priceDate": "10.08.2026",
      "testdePrice": 68,
      "testde": {
        "id": "ct-113-ic21776-0115-00",
        "detailUrl": "https://www.test.de/Bluetooth-Kopfhoerer-Test-4378783-detail/CT-113!IC21776-0115-00/",
        "program": "Bluetooth-Kopfhörer 06/2021",
        "published": "2022-10-06",
        "publishedText": "06.10.2022",
        "available": false,
        "page": 1
      },
      "warentest": null,
      "retrievedAt": "2026-12-04"
    }
  ]
}
```

`warentest` ist `null`, wenn keine öffentliche Note vorliegt. `idealo` fehlt bei diesen Modellen; `url` ist dann ebenfalls `null`. `testde.detailUrl` führt immer zur öffentlichen test.de-Detailseite. Bei den benoteten Modellen ist `url` der idealo-Produktlink; `id` bleibt die stabile test.de-ID.

## Veröffentlichen

Die veröffentlichte Version liegt unter <https://georg200310.github.io/idealo-warentest-ranking/>. Die Seite ist statisch; der Workflow `.github/workflows/deploy-pages.yml` lädt das Repository bei jedem Push auf `main` als Pages-Artefakt hoch. Auf der GitHub-Pages-Version entfällt der Live-Abruf (dafür braucht es `npm start`); Ranking, Suche, Filter, Detailansicht und CSV funktionieren weiterhin ohne Server.

Damit GitHub Pages veröffentlicht, einmalig unter **Settings → Pages → Build and deployment → Source** die Quelle **GitHub Actions** auswählen.
