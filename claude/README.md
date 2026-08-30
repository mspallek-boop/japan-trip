# Japan Roadmap Companion

Mobile-first Reisebegleiter für die Japanreise **20. Oktober – 4. November 2026**.
Beantwortet unterwegs: Wo sind wir heute, was steht an, was geht heute noch, wo essen
wir, wann fahren wir womit — und wie sieht die Route auf einer echten Karte aus.

Live: <https://japancrew26.netlify.app>

---

## Schnellstart

```bash
npm install
```

```bash
npm run dev
```

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver (Vite) |
| `npm run build` | Typecheck + Produktionsbuild nach `dist/` |
| `npm run preview` | Produktionsbuild lokal servieren |
| `npm test` | Vitest-Suite (75 Tests) |
| `npm run typecheck` | Nur TypeScript prüfen |

Für die Serverroute (`/api/maps-list`) lokal:

```bash
npx netlify-cli dev
```

## Deployment

`netlify.toml` ist fertig konfiguriert: Build `npm run build`, Publish `dist`,
Functions aus `netlify/functions`, `/api/*` vor dem SPA-Fallback, 404 statt
index.html für fehlende Assets.

```bash
npx netlify-cli deploy --prod --dir=dist --functions=netlify/functions
```

**Keine Umgebungsvariablen nötig.** Optional: `VITE_MAP_STYLE`, falls ein anderer
Kartenanbieter genutzt werden soll. Es gehört kein Schlüssel ins Repository.

---

## Die Reise: 16 Tage, 15 Nächte

Die Flugbuchung gibt den Rahmen vor:

| | |
|---|---|
| Hinflug | Wien (VIE) 19.10. 19:00 → **Haneda 20.10. 17:30** |
| Rückflug | **Haneda 04.11. 14:20** → Wien 05.11. 06:20 |

Daraus ergeben sich 16 Reisetage. Die Tagesbausteine beschreiben aber 17 Tage —
also muss genau einer entfallen.

### Das entscheidest du in der App, nicht der Code

In **Reise** steht oben „Ein Tag muss raus" mit der aktuellen Wahl und ihren Folgen.
Über *Ändern* wechselst du jederzeit. Der gestrichene Tag bleibt als durchgestrichene
Geisterzeile an seiner Position stehen, damit sichtbar ist, was die Entscheidung kostet.

Zur Wahl stehen je Variante drei Tage. Tage in **Tokio, Kyoto und Nara werden nie
angeboten** — deren Nächte (3 / 2 / 2) sind laut Projekt-Memory verbindlich, und ein
Test prüft für jede Streich-Option, dass sie eingehalten werden.

Die Orte des gestrichenen Tages wandern auf den Nachbartag (sichtbar als „Verdichtet")
oder werden ehrlich als „Tag gestrichen" markiert, wenn es kein sinnvolles Ausweichziel
gibt — etwa Nachi in Variante 2. Nichts verschwindet, nichts wird stillschweigend
umgehängt, und ein manueller Lock überstimmt alles.

### Zwei Varianten

`variant-3` ist Default: ohne Teshima und Nachi, dafür ein stressfreier Ghibli-Park-Tag
und ein Fuji-Puffer. `variant-2` enthält Teshima und Nachi als Tagesausflüge ab Osaka.

Ein Wechsel ändert **nur die Tageszuordnung**. Fortschritt, Notizen, Favoriten und
Locks bleiben — Fortschritt ist ortsbasiert, nicht tagesbasiert.

---

## Fünf Ansichten

- **Heute** — der Hauptscreen. Der Reisetag wird in `Asia/Tokyo` berechnet, unabhängig
  von der Gerätezeitzone, und **läuft live mit**: Der Tageswechsel um Mitternacht in
  Tokio und die Rückkehr aus dem Hintergrund aktualisieren die Ansicht ohne Neuladen.
  Vor der Reise Countdown, während der Reise der korrekte Tag, danach Rückblick.
- **Reise** — 17 Bausteine, 16 reale Tage, interaktives Streichen, Filter
  (Fahrtage, Mietwagen, Shinkansen, Reservierung nötig, Food ungeprüft, Konflikte),
  Tagesdetail und Variantenvergleich.
- **Karte** — *Tag* zeigt die echte Straßenkarte, *Gesamt* die stilisierte Japan-Kontur.
- **Orte** — alle 138 Orte, durchsuchbar, filterbar, nach Entfernung sortierbar.
- **Mehr** — Variante, Buchungen, Synchronisierung, Review-Liste, verworfene
  Food-Kandidaten, Offline-Status.

---

## Standort

Die App ist durchgehend standortbasiert, weil sonst jede Entfernung geraten wäre.
Nach einmaliger Freigabe läuft `watchPosition` dauerhaft, die Zustimmung wird lokal
gemerkt und beim nächsten Start ohne erneutes Nachfragen fortgesetzt.

Was davon abhängt: „Heute noch machbar" (Reichweite, Zusatzzeit, Tageslicht), der
Umweg auf jeder Food-Karte, die Entfernung an jedem Tagesziel, die Sortierung
„Nächste zuerst" im Ortsbestand und der Punkt auf der Karte.

Ohne Freigabe funktioniert alles weiter, rechnet aber ab dem ersten Tagesziel — und
sagt das auch. Wird der Standort in iOS blockiert, erklärt die App den Weg zurück
(Einstellungen → Safari → Standort).

---

## Karte

**Tageskarte**: echte Straßen, Gebäude und Beschriftungen über MapLibre GL JS mit
Vektor-Tiles von **OpenFreeMap** (OpenStreetMap-Daten, ohne API-Schlüssel und ohne
Nutzungslimit). Tagesziele sind als nummerierte Siegel in der tatsächlich sinnvollen
Reihenfolge gesetzt, Food-Spots in Sakura-Rosa, Transportabschnitte in ihren Farben
und Strichmustern. Zoomen braucht zwei Finger, damit die Seite scrollbar bleibt.

**Gesamtkarte**: die stilisierte Japan-Kontur aus Natural-Earth-Daten in echter
Web-Mercator-Projektion. Kein Tile-Server nötig, funktioniert offline.

**Wenn Tiles nicht laden** — kein Netz, Anbieter down, Netzwerk blockiert — schaltet
die App nach neun Sekunden automatisch auf die gespeicherte Umrisskarte um und sagt,
dass sie das getan hat. Kein leeres Rechteck.

MapLibre (~285 KB gzip) wird erst beim Öffnen der Kartenansicht nachgeladen. Die
App-Shell bleibt bei ~125 KB gzip.

Kein Punkt wird für ein schöneres Layout verschoben. Geclustert wird nur die
Darstellung auf der Übersichtskarte.

---

## Google-Maps-Liste: was geht und was nicht

Am 27.08.2026 direkt gegen die echte Liste geprüft:

| | |
|---|---|
| Kurzlink serverseitig auflösen | ✅ funktioniert |
| Listen-**Zustand** lesen (Name, Emoji, Besitzer, **Anzahl**, Änderungsdatum) | ✅ funktioniert, ohne Login |
| Einzelne **Orte** lesen | ❌ steht in keiner serverseitig abrufbaren Antwort |

Die Einträge lädt Google erst im Browser über einen privaten, tokengebundenen RPC.
Den nachzubauen wäre Scraping einer internen Schnittstelle, die jederzeit bricht —
genau das, was `CLAUDE.md` untersagt. Die App tut deshalb **nicht** so, als sei sie
live synchron.

### Was die App stattdessen tut

**„Liste prüfen"** (*Mehr → Synchronisierung*) ruft den Zustand ab und vergleicht ihn
mit dem Stand in der App. Beim ersten Live-Test meldete das sofort etwas Echtes:
139 Orte statt 138, geändert am selben Tag. Damit siehst du während der Reise
zuverlässig, **ob** ein Import fällig ist.

**Inhalte holen** — zwei Wege:

1. **Feed-URL**: eine öffentliche Google-My-Maps-KML- oder CSV-URL eintragen. Der
   Abruf läuft über `/api/maps-list?feed=…`, weil Google keine CORS-Header setzt und
   ein direkter Browser-Abruf immer scheitern würde. Das ist der Weg zu echten
   laufenden Updates.
2. **Datei importieren**: KML aus My Maps, CSV mit `name` plus `lat`/`lng` oder einer
   Google-URL mit `@lat,lng`, oder JSON/GeoJSON aus Google Takeout.

Jeder Import ist idempotent: derselbe Snapshot zweimal eingelesen ergibt beim zweiten
Mal null neue Orte. Duplikate werden über normalisierte Namen **und** über Nähe (80 m)
erkannt. Fehlende Orte werden **nie gelöscht**, sondern nur gemeldet. Neue Orte landen
in *Zu prüfen* mit Tagesvorschlag, Score, Konfidenz und Begründung — nie direkt im Plan.

### Empfehlung für laufende Updates

Die Orte zusätzlich in einer **öffentlichen Google-My-Maps-Karte** pflegen. Deren
KML-Link ist stabil und ohne Login abrufbar. Einmal als Feed-URL hinterlegt, genügt
ein Knopfdruck. Soll es ganz ohne Handgriff laufen, ist ein Netlify-Scheduled-Function
der nächste kleine Schritt — die Abrufroute existiert bereits.

---

## Machbarkeit: was an einem Tag wirklich geht

Die Tages-Hinweise aus `CLAUDE.md` sind Regionsbündel ("Tokio 15-16"), keine
Tagespläne. Ungerechnet landen dadurch bis zu 26 Ziele auf einem Tag.

`src/lib/feasibility.ts` rechnet stattdessen den realen Tag:

1. Tagesfenster 09:00–20:30, abzüglich der Transportabschnitte des Tages.
2. Ziele nach Wichtigkeit anbieten (`must` zuerst), jedes an der Stelle in die
   Kette einfügen, die den geringsten Umweg kostet.
3. Für jeden Halt Weg + Aufenthalt aufaddieren und Ankunft/Abfahrt als Uhrzeit
   vergeben.
4. Was nicht mehr passt, landet sichtbar unter **Passt heute nicht mehr** —
   nichts wird gelöscht.

Jeder Tag zeigt sein Zeitbudget aufgeschlüsselt: **Transport**, **Wege vor Ort**,
**Aufenthalt**, **Puffer**. Die Roadmap zeigt statt "n offen" jetzt
"x von y machbar" plus ein Urteil von *entspannt* bis *zu viel für einen Tag*.

Der Stand des Default-Plans (Variante 3, Fuji-Puffer gestrichen):

| Tag | | Ziele | machbar |
|---|---|---:|---:|
| 2 | Osaka Stadt | 12 | 7 |
| 6 | Kyoto Kernfavoriten | 18 | 11 |
| 11 | Yudanaka über Hottarakashi zum Fuji | 26 | 4 |
| 14 | Tokio West | 22 | 7 |
| 15 | Tokio Ost | 31 | 6 |

Tag 11 ist so schlecht, **weil** der Fuji-Puffer gestrichen ist: dessen Ziele
falten sich auf den ohnehin vierstündigen Fahrtag. Genau das zeigt die
Streich-Auswahl in der Roadmap jetzt an, bevor du dich entscheidest.

**Dauer und Wichtigkeit sind pro Ort einstellbar.** Im Ort-Sheet gibt es einen
Regler für die Aufenthaltsdauer und eine Auswahl für die Wichtigkeit; beide
gehen unmittelbar in die Rechnung ein. Die Herkunft bleibt sichtbar:
*geschätzt*, *KI-Schätzung* oder *von dir*.

**Grenze:** Wege vor Ort sind Luftlinie mit Geschwindigkeitsannahme
(4,5 km/h zu Fuß unter 1,5 km, sonst 22 km/h Nahverkehr plus 8 Minuten
Pauschale), keine echte Fahrplanabfrage. Für Japans Nahverkehr gibt es keine
kostenlose Routing-API; das wäre der nächste Ausbauschritt.

---

## KI-Anreicherung einrichten (optional)

Ein neu importierter Ort hat keine Aufenthaltsdauer — und ohne die kann die
Tagesrechnung ihn nicht ehrlich einplanen. Die Serverroute `/api/enrich`
schätzt Dauer, Kategorie und Wichtigkeit.

### Zwei Anwendungen

1. **Alle Aufenthaltsdauern schätzen** (*Mehr → Aufenthaltsdauern*). Die
   Startwerte im Seed sind grobe Annahmen, und an ihnen hängt die gesamte
   Tagesrechnung. Ein Tippen schätzt alle 137 Orte in Stapeln neu. Von Hand
   gesetzte Dauern bleiben unangetastet.
2. **Neue Orte aus der Prüfliste** bekommen Dauer, Kategorie und Wichtigkeit,
   damit die Rechnung sie überhaupt einplanen kann.

Robustheit gegen Modell-Eigenheiten: Die Zuordnung läuft über die Nummer aus der
Anfrage, nicht über den Namen — Modelle hängen gern die Region an. Kategorien
und Prioritäten außerhalb des Schemas (`landmark`, `low`) werden auf gültige
Werte abgebildet statt verworfen.

**Ohne Schlüssel passiert nichts Stilles:** Die App sagt "KI nicht eingerichtet",
neue Orte bekommen 60 Minuten als sichtbaren Platzhalter, den du selbst
anpassen kannst.

### Schlüssel hinterlegen

In Netlify unter *Site configuration → Environment variables*:

| Variable | Wert |
|---|---|
| `AI_API_KEY` | dein Schlüssel |
| `AI_PROVIDER` | `gemini` (Vorgabe), `groq`, `openrouter` oder `xai` |
| `AI_MODEL` | optional, überschreibt das Standardmodell |

Danach einmal neu deployen. Der Schlüssel liegt nur in der Netlify-Umgebung und
nie im Repository oder im Browser-Bundle.

**Aktuell eingerichtet:** Groq mit `openai/gpt-oss-120b`. Der Schlüssel liegt als
Secret in der Netlify-Umgebung (Kontext `production`), nicht im Repository.

Achtung bei Groq: Das Modellangebot ändert sich. `llama-3.3-70b-versatile` gibt
es dort nicht mehr. Verfügbare Modelle prüfen mit:

```bash
curl -s -H "Authorization: Bearer $GROQ_KEY" https://api.groq.com/openai/v1/models
```

### Welcher Anbieter

**Alternative: Google Gemini.** Kostenloses Kontingent ohne Kreditkarte,
Schlüssel in einer Minute unter <https://aistudio.google.com/apikey>.
Für ein paar Dutzend Ortsschätzungen pro Reise reicht das mit großem Abstand.

Alternativen, alle unterstützt:

- **Groq** — kostenloses Kontingent, sehr schnell, <https://console.groq.com>.
  Nicht zu verwechseln mit Grok. Aktuell in Benutzung.
- **OpenRouter** — <https://openrouter.ai>, rund zwanzig Modelle mit `:free`
  im Namen sind kostenlos.
- **xAI Grok** — <https://console.x.ai>. Funktioniert, hat aber **kein**
  dauerhaft kostenloses Kontingent, sondern läuft über Guthaben.

---

## Essen

Der Food-Layer ist **forum-kuratiert** nach dem Vertrag in `CLAUDE.md`. Ein Anker
braucht einen echten Erfahrungsbericht aus einem Forum; offizielle Seiten verifizieren
danach nur noch Existenz und Zeiten. Reddit ist ausgeschlossen, SEO-Listicles ebenso.

Jede Karte zeigt Rolle (Anker oder Backup), Küche, Mahlzeit, Zeitfenster, Umweg,
Preisniveau, Reservierungsbedarf, Quelle und Verifizierungsstatus. Über
**„Warum dieser Ort?"** klappt der Forumsbeleg mit Kurzfassung und Link auf.

Ausnahmen ohne Forumsbeleg sind offen beschriftet statt kaschiert:
*Inselzwang* (Teshima), *im Park* (Ghibli), *Essen in der Unterkunft* (Ryokan),
*Flughafen-Logistik* (Haneda), *wegen der Route* (Ine).

Bewusst **verworfene** Kandidaten stehen unter *Mehr → Bewusst nicht empfohlen*,
damit sie nicht still zurückkehren — etwa Hoto Fudo (neuere schlechte Berichte),
Shima Kitchen (donnerstags zu, die Reise fällt auf Donnerstag), Chinatown-Buffets
und Ichirin (nur abends, für den Tagesausflug unerreichbar).

Öffnungszeiten sind Rechercheergebnisse mit Stand **2026-08-27**. Die App zeigt
„Öffnungstag prüfen" plus Quell-Link — nie „jetzt geöffnet".

Ein gespeicherter Pin aus der Google-Liste ist kein Qualitätsbeleg und wird nie
automatisch zum Anker.

---

## Gestaltung

Warmes Papierweiß, japanisches Vermilion, Sakura-Rosa, tiefes Indigo für Bahn.
Typografie: **Inter**, selbst gehostet als eine 48-KB-Datei — funktioniert offline,
kein Google-Fonts-Request. Navigationssymbole sind einlinig im Torii-Stil gezeichnet,
gleiche Strichstärke, runde Enden, keine Flächen.

Zugänglichkeit: deutsche UI, japanische Originalnamen unverändert, Touch-Ziele ab
40 px, sichtbarer Fokusring, `aria-current` in der Navigation, `role="dialog"` mit
Escape für Bottom Sheets, Screenreader-Labels auf Kartenmarkern.
`prefers-reduced-motion` schaltet alle Animationen ab.

---

## Offline

Installierbar als PWA. Der Service Worker cached App-Shell und Schrift
(Network-First für Navigation, Stale-While-Revalidate für Assets) und weigert sich,
eine HTML-Fallback-Antwort als Skript zu cachen — sonst bliebe nach einem Deploy ein
alter Chunk-Fehler dauerhaft hängen. Zusätzlich lädt die App bei einem
fehlgeschlagenen Lazy-Chunk genau einmal neu.

**Offline verfügbar**: Tagespläne, alle 138 Orte, Food-Pläne, Transportsegmente,
Umrisskarte, gesamter Fortschritt.
**Nicht offline**: Straßenkarten-Tiles, Google-Maps-Links, Listen-Check und Feed-Abruf.

---

## Bewusste Entscheidungen

- **Vite statt Next.js.** Die App braucht genau eine Serverroute. Ein statisches
  Bundle plus eine Netlify Function ist kleiner und schneller als ein Next-Server.
- **`localStorage` statt Dexie/IndexedDB.** Der gesamte Nutzerzustand sind wenige
  Kilobyte. Er wird beim Laden gegen ein Zod-Schema validiert; bei defektem oder
  älterem Format werden Nutzerdaten gerettet statt verworfen.
- **MapLibre v5.** v6 referenziert seinen Worker über eine separate Datei, die der
  Build nicht mit ausliefert; v4 kann den OpenFreeMap-Style nicht vollständig parsen.
  v5 kann beides.
- **Vitest, kein Playwright.** 75 Tests decken Schema, Seed-Integrität (exakt 138),
  Zeitzonenlogik, Variantenwechsel, das Tage-Streichen, idempotenten Sync,
  Duplikaterkennung, Tagesvorschläge, Standortlogik und den Food-Layer ab.

## Grenzen, die offen bleiben

- **Wetter** ist ein sichtbarer Platzhalter. Keine Datenquelle, also keine Aussage.
- **Ernährungsvorlieben, Allergien, Budget** sind nicht hinterlegt. Der Food-Plan wird
  deshalb bewusst nicht still gefiltert.
- **Haneda-Terminal** ist unbekannt; `food-023`/`food-024` sind entsprechend markiert.
- **Vier Orte ohne Koordinate** (`loc-006`, `loc-068`, `loc-070`, `loc-111`) sind
  sichtbar markiert und öffnen eine Namenssuche. Filter *Orte → Ohne Koordinate*.
- **Reisezeiten** sind Planungsschätzungen, keine Fahrplanabfragen.
