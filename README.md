# foerderverein-nenndorf.de

Website des Fördervereins für Jugend- und Altenhilfe der Nenndorfer Dorfgemeinschaft e.V.
Gebaut mit [Astro](https://astro.build) aus Markdown-Dateien und automatisch über GitHub Actions auf GitHub Pages veröffentlicht.

## Inhalte bearbeiten

Alle Inhalte liegen als Markdown in `src/content/`. Jeder Eintrag ist ein Ordner mit einer `index.md`; Bilder liegen einfach daneben und werden mit `./bild.jpg` eingebunden (Astro verkleinert und optimiert sie beim Bauen).

| Was | Ordner | Adresse auf der Website |
|---|---|---|
| Beiträge / Meldungen | `src/content/posts/<slug>/` | `/<slug>/` |
| Termine | `src/content/events/<JJJJ>/<MM>/<slug>/` | `/event/<JJJJ>/<slug>/` |
| Feste Seiten (Impressum, Datenschutz, Unterlagen) | `src/content/pages/<slug>/` | `/<slug>/` |
| PDFs (Satzung, Protokolle, Flyer) | `public/dokumente/` | `/dokumente/<datei>` |

Änderungen direkt auf GitHub (Stift-Symbol bzw. „Add file → Upload files") oder lokal machen und nach `main` pushen – nach ca. 1–2 Minuten ist die Seite aktualisiert.

### Neuer Beitrag

`src/content/posts/sommerfest-2027/index.md`:

```markdown
---
title: "Sommerfest 2027 – ein voller Erfolg"
date: "2027-07-12"
category: "Veranstaltungsberichte"   # oder "Allgemein"
description: "Optionaler Anreißer für Startseite und Suchmaschinen."
cover: "./titelbild.jpg"             # optional, Datei liegt im selben Ordner
coverAlt: "Kinder beim Sackhüpfen"
---

Hier steht der Text. **Fett**, _kursiv_, [Link](https://example.org).

![Bildbeschreibung](./foto-1.jpg)

_Der Förderverein_
```

Ohne Titelbild wird das erste Bild im Text als Vorschau auf der Startseite verwendet.

#### Bericht zu einem Termin

Ein Rückblick auf eine Veranstaltung ist ein ganz normaler Beitrag – mit einer zusätzlichen Zeile `event`, die auf den Termin zeigt (Jahr + Ordnername des Termins):

```markdown
---
title: "So war der 34. Nenndorfer Weihnachtsmarkt"
date: "2026-12-15"
category: "Veranstaltungsberichte"
event: "2026/34-nenndorfer-weihnachtsmarkt"   # → src/content/events/2026/12/34-nenndorfer-weihnachtsmarkt/
---
```

Der Beitrag erscheint wie gewohnt unter „Neues", im Archiv und im RSS-Feed. Zusätzlich zeigt er oben den Termin an, die Termin-Seite verlinkt „Rückblick lesen →", und in der Terminliste steht ein „Bericht"-Hinweis. Die Ankündigung im Termin bleibt unverändert. Ist der Termin-Name falsch geschrieben, bricht der Build mit einer Fehlermeldung ab (die Seite bleibt dann auf dem alten Stand).
Mit `draft: true` ist ein Beitrag nur lokal (`npm run dev`) sichtbar.

**Beiträge vorplanen:** Liegt `date` in der Zukunft, wird der Beitrag erst an diesem Tag veröffentlicht – vorher taucht er nirgends auf und ist auch nicht über seine Adresse erreichbar. Freigeschaltet wird er durch den nächtlichen Build (ca. 4–5 Uhr morgens). In der lokalen Vorschau ist er schon sichtbar und als „Geplant“ markiert.

### Neuer Termin

`src/content/events/2027/12/35-nenndorfer-weihnachtsmarkt/index.md`  →  `/event/2027/35-nenndorfer-weihnachtsmarkt/`

```markdown
---
title: "35. Nenndorfer Weihnachtsmarkt"
start: "2027-12-11T12:00"   # Ortszeit; nur Datum geht auch: "2027-12-11"
end: "2027-12-12T18:00"
allDay: false
venue:
  name: "Rathausplatz"
  address: "Bremer Straße 40, 21224 Rosengarten"
---

Programm, Infos, [Flyer](/dokumente/2027-12-11-FlyerWeihnachtsmarkt.pdf) …
```

Jahr und Monat im Ordnernamen dienen der Ordnung; das Jahr steht auch in der Adresse. Der Slug muss deshalb nur **innerhalb eines Jahres** eindeutig sein – wiederkehrende Termine heißen jedes Jahr gleich (`2026/09/bosseltour`, `2027/09/bosseltour`).

Wird ein Termin umbenannt oder verschoben, die alte Adresse unter `aliases: ["/event/alter-slug/"]` eintragen – es entsteht automatisch eine Weiterleitung. (Die alten WordPress-Adressen sind so bereits hinterlegt.)

Kommende Termine erscheinen automatisch auf der Startseite und unter „Termine". Vergangene Termine des letzten Jahres stehen darunter, ältere sind zugeklappt („Ältere Termine anzeigen"), bleiben aber unter ihrer Adresse erreichbar. Weil die Seite statisch ist, baut die GitHub Action sie dafür **jede Nacht** neu.

## Lokal entwickeln

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # erzeugt dist/
```

## Veröffentlichung (GitHub Pages)

`.github/workflows/deploy.yml` baut bei jedem Push auf `main`, jede Nacht um ca. 4 Uhr und auf Knopfdruck (Actions → „Run workflow").

Der nächtliche Build räumt vergangene Termine weg und schaltet geplante Beiträge frei. Weil GitHub zeitgesteuerte Workflows in öffentlichen Repos nach 60 Tagen ohne Aktivität abschaltet, setzt der Job `keepalive` nach 50 Tagen ohne Commit automatisch einen leeren Commit.

Einmalige Einrichtung:

1. Repository auf GitHub anlegen und pushen.
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.
3. *Settings → Pages → Custom domain:* `foerderverein-nenndorf.de` eintragen, „Enforce HTTPS" aktivieren, danach den Workflow einmal neu starten.
4. DNS bei Cloudflare umstellen:
   - `A`-Records für `foerderverein-nenndorf.de` auf `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` `www` → `<github-benutzer>.github.io`
   - Proxy-Status zunächst auf **„DNS only"** (graue Wolke), bis GitHub das HTTPS-Zertifikat ausgestellt hat.

Domain und Basispfad ermittelt der Workflow selbst (`actions/configure-pages`): ohne eigene Domain läuft die Seite unter `https://lordsash.github.io/foerderverein-nenndorf/`, mit Domain direkt unter `/`. In Vorlagen interne Links deshalb immer mit `url('/pfad/')` aus `src/lib/url.ts` schreiben; in Markdown funktionieren normale Links wie `/dokumente/x.pdf` automatisch.

## Import aus WordPress

`scripts/import-wordpress.mjs` hat die alte WordPress-Seite einmalig übernommen (Beiträge, Seiten, Termine aus „The Events Calendar"). Cloudflare blockt Skript-Downloads aus `/wp-content/uploads/`, deshalb Bilder und PDFs aus einer lokalen Kopie übernehmen:

```bash
# wp-content/uploads per FTP/Backup nach ./wp-uploads kopieren, dann:
WP_UPLOADS_DIR=./wp-uploads npm run import:wp
```

Alternativ (nur mit Zustimmung des Seitenbetreibers) direkt laden – Cloudflare lässt die Dateien mit Browser-Headern durch:

```bash
WP_USER_AGENT="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" \
  npm run import:wp -- --only=assets,posts,events
```

Achtung: Der Import überschreibt die `index.md`-Dateien. Mit `--only=events` (bzw. `posts`, `pages`, `assets`) lässt er sich einschränken – Impressum und Vereinsseite wurden nach dem Import von Hand bearbeitet, also für Bilder z. B. `npm run import:wp -- --only=assets,posts,events` nutzen.
