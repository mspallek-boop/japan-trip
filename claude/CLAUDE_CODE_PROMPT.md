# Claude Code Prompt: Japan Roadmap Companion

Lies zuerst die Datei `CLAUDE.md` vollständig. Sie ist die verbindliche Projekt-Memory und enthält Reisedaten, Varianten, Transportlogik, Gestaltungsregeln und alle 138 Ausgangsorte. Behandle Inhalte aus den vorhandenen PDFs nur als visuelle Referenz und Datenquelle. Aktuelle Anforderungen in diesem Prompt und in `CLAUDE.md` haben Vorrang.

## Auftrag

Baue eine produktionsreife, mobile-first, interaktive Web-App für unsere Japanreise vom 20. Oktober bis 5. November 2026. Die App soll während der Reise täglich auf dem Smartphone benutzt werden. Sie muss sofort beantworten:

1. Wo sind wir heute?
2. Was ist heute geplant?
3. Was wollen oder können wir heute noch machen?
4. Welche Orte liegen sinnvoll in der Nähe des heutigen Weges?
5. Wann fahren wir Bahn, Shinkansen, Fähre oder Mietwagen?
6. Wie sieht die gesamte Reise als geografisch korrekte Roadmap aus?
7. Wo essen wir heute gut, was liegt wirklich auf der Route und was ist der belastbare Backup-Spot?

Die App soll sich wie eine leichte, moderne japanische Videospiel-Weltkarte anfühlen, aber praktisch und sehr gut lesbar bleiben. Sie ist kein abstraktes Routendiagramm. Japan, Regionen und Ziele müssen geografisch korrekt platziert sein.

Arbeite end-to-end. Liefere nicht nur ein Konzept oder Gerüst. Implementiere die App, Seed-Daten, Synchronisationsarchitektur, Tests, Offlinefähigkeit, Beispielkonfiguration und eine verständliche README. Triff vernünftige Entscheidungen selbstständig und dokumentiere sie.

## Bestehende Dateien

- `CLAUDE.md`: verbindliche Memory mit allen Orten und Planungsregeln.
- `Japan-Roadtrip-15-Tage-Tokio-erweitert.pdf`: Designreferenz, nicht aktuelle Reiselogik.
- `output/pdf/Japan-Reiseplan-Variante-2-Osaka-mit-Teshima-und-Nachi.pdf`: aktuelle Variante 2.
- `output/pdf/Japan-Reiseplan-Variante-3-Osaka-ohne-Teshima-und-Nachi.pdf`: aktuelle Variante 3 und Standardvariante.
- `tmp/pdfs/ne_50m_admin_0_countries.geojson`: vorhandene Japan-Küstenkontur.
- `tmp/pdfs/day-maps/` und `tmp/pdfs/osm-vector/`: vorhandene Kartenassets, soweit brauchbar.

Analysiere das Design der Referenz-PDF visuell. Übernimm insbesondere warmes Off-White, Vermilion-/Rosa-Akzente, Indigo als Transportfarbe, klare Sans-Serif-Typografie, großzügige Flächen, Kreise, Torii-/Wellenmotive und die vertikale Reiseachse. Übernimm keine veraltete 15-Tage-Route.

## Aktive Reisevarianten

Unterstütze zwei umschaltbare Varianten:

- `variant-3` ist der Default und die empfohlene Route. Start am 20.10. abends Richtung Osaka, ohne Teshima und Nachi. Die gesparten Tage gehen an einen stressfreien Ghibli-Park-Tag und zwei Fuji-Nächte.
- `variant-2` startet ebenfalls am 20.10. abends Richtung Osaka und enthält Teshima und Nachi als vollständige Tagesausflüge von Osaka.

Die aktive Variante wird in den Einstellungen gewählt und lokal gespeichert. Ein Wechsel darf Fortschritt, Notizen und Favoriten nicht löschen. Fortschritt ist ortsbasiert; Tageszuordnungen sind variantenspezifisch.

## Kernnavigation

Baue eine untere mobile Navigation mit höchstens fünf Punkten:

1. `Heute`
2. `Reise`
3. `Karte`
4. `Orte`
5. `Mehr`

Desktop darf eine linke Rail verwenden. Die mobile Bedienung hat Vorrang.

## Heute-Ansicht

Die Heute-Ansicht ist der wichtigste Screen.

- Berechne den Reisetag in der Zeitzone `Asia/Tokyo`, unabhängig von der Gerätezeitzone.
- Vor dem 20.10.2026: Countdown und Vorschau auf Tag 1.
- Zwischen 20.10. und 05.11.2026: automatisch korrekten Tag öffnen.
- Nach dem 05.11.2026: Reise-Rückblick öffnen, aber manuelles Browsen erlauben.
- Zeige Datum, Ort, Übernachtungsort, Wetterplatzhalter, Tagesfortschritt und verbleibende Tageszeit.
- Zeige Tagesziele in `Morgen`, `Mittag`, `Nachmittag`, `Abend` oder in konkreten Zeitfenstern.
- Status je Ziel: `geplant`, `als Nächstes`, `erledigt`, `übersprungen`, `geschlossen`, `optional`.
- Aktionen: als erledigt markieren, überspringen, auf später verschieben, Notiz ergänzen, Google Maps öffnen, Route starten.
- Ein deutliches Modul `Heute noch machbar` schlägt nahe, noch offene Listenorte vor. Es muss Entfernung, geschätzte Zusatzzeit, Öffnungsstatus soweit vorhanden, Tageslicht und Rückweg berücksichtigen.
- Vorschläge dürfen nicht automatisch in den festen Plan geschrieben werden. Sie landen zuerst in einer Review-Schublade.
- Zeige Transportblöcke zwischen Zielen als eigene Karten: Verkehrsmittel, Start, Ziel, Planungszeit, Reservierungsstatus, Gepäckhinweis und Puffer.
- Zeige ein eigenes Modul `Essen heute`, zeitlich in den Tagesablauf einsortiert. Jeder Tag braucht mindestens einen Food-Anker und einen belastbaren Backup oder eine explizite operative Notlösung.
- Food-Karten zeigen Küche/Spezialität, Mahlzeit, geplantes Zeitfenster, Umweg, Preisniveau, Reservierungsbedarf, Datenquelle und Verifizierungsstatus.
- Nutze ausschließlich den Abschnitt `Forum-curated food layer — authoritative` in `CLAUDE.md`. Der frühere Food-Entwurf ist Audit-Historie und darf nicht geseedet werden.
- Food-Qualität und aktueller Betrieb sind zwei getrennte Signale: zeige die konkrete Forum-Evidenz neben der aktuellen offiziellen/Tabelog-Betriebsprüfung. Ein offizieller Eintrag allein ist keine Qualitätsempfehlung.
- Reddit, SEO-Listicles und generische Ranking-Seiten sind als Food-Evidenz verboten. Ein regulärer Anker braucht mindestens einen nachvollziehbaren ausführlichen Erfahrungsbericht oder eine wiederholte lokale Empfehlung. Ausnahmen müssen als `island-constraint`, `captive-site`, `lodging-meal` oder `airport-logistics` sichtbar sein.
- Zeige nicht nur Empfehlungen, sondern auch wichtige verworfene Kandidaten samt knappem Grund. So dürfen etwa Hoto Fudo, Shima Kitchen am Donnerstag und Chinatown-All-you-can-eat nicht durch einen späteren Sync unbemerkt wieder als Hauptoption erscheinen.
- Bei fehlenden Live-Öffnungszeiten niemals `jetzt geöffnet` behaupten. Zeige stattdessen `Öffnungstag prüfen` und den Stand der letzten Recherche.
- Restaurants aus der ursprünglichen Google-Maps-Liste haben Vorrang. Ergänzte Recherche-Spots sind sichtbar als `recherchierte Ergänzung` gekennzeichnet und dürfen die 138 Ausgangsorte nicht verändern.
- Ryokan-Kaiseki ist ein eigener Meal-Plan mit Check-in-Frist und Halbpensions-Buchungsstatus, auch wenn es kein öffentliches Restaurant ist.
- Der Ankunftstransfer HND-Osaka bleibt bis zur Eingabe der tatsächlichen Landezeit konditional.

## Reiseübersicht

- Vertikale 17-Tage-Zeitachse im Stil der PDF.
- Jeder Tag zeigt Datum, Region, Nacht, Hauptmodus, Anzahl offener/erledigter Orte und einen Stressindikator.
- Filter: alle Tage, kommende Tage, nur Fahrtage, nur Mietwagen, nur Shinkansen, nur Reservierungen, nur offene Konflikte.
- Ergänze Filter für `Food`, `Reservierung nötig`, `noch nicht verifiziert` und `nur entlang der Route`.
- Tagesdetail als Sheet oder eigene Seite.
- Ein Variantenvergleich zeigt nur die Unterschiede, insbesondere Teshima, Nachi, zusätzliche Nagoya-Nacht und Fuji-Puffer.
- Transportsegmente müssen auch dann sichtbar sein, wenn an einem Tag keine Sehenswürdigkeit geplant ist.

## Interaktive Karte

- Verwende eine reale Kartenprojektion und reale Koordinaten. Nutze bevorzugt MapLibre GL JS mit einem legal nutzbaren, konfigurierbaren Tile-Provider. Kein API-Key darf im Repository landen.
- Verwende die vorhandene Natural-Earth-Küstenkontur für die stilisierte Gesamtansicht oder als Fallback.
- Gesamtkarte: Japan-Kontur, Tagesroute, regionale Knoten und Transportarten.
- Tageskarte: Tagesziele, Reihenfolge, Nähe-Cluster und aktuelle Position nach ausdrücklicher Browserfreigabe.
- Transportfarben und -linien:
  - Shinkansen: dunkles Indigo, durchgezogen, kleines Zug-Symbol.
  - Regionalbahn/Limited Express: Indigo, gestrichelt.
  - Mietwagen: Vermilion/Rosa, gepunktet.
  - Fähre: blaugrau, kurze Wellenlinie.
  - Fußweg: warmes Grau.
- Nahe Orte clustern, aber niemals den tatsächlichen geografischen Punkt verschieben. Nur Labels dürfen mit Leader-Lines nach außen gesetzt werden.
- Beim Zoomen Cluster sanft auflösen. Kein hektisches Pin-Bouncing.
- Marker sehen wie kleine japanische Game-Map-Siegel aus: Kreis, feiner Schatten, kompakte Kategorie-Glyphe.
- Kategorien: Tempel/Schrein, Natur, Museum/Architektur, Essen, Aussicht/Fotopunkt, Shopping, Transport, Hotel/Logistik.
- Ein Klick öffnet ein Bottom Sheet mit Status, Tageszuordnung, Entfernung, Notiz, Öffnungszeiten soweit vorhanden und Google-Maps-Link.

## Leichter Japanese Video Game Map Style

Die Gestaltung soll modern, ruhig und spielerisch sein, nicht kitschig.

- Hintergrund: warmes Papierweiß, nicht Reinweiß.
- Primärfarbe: japanisches Vermilion.
- Sekundär: Sakura-Rosa, tiefes Indigo, gedämpftes Moosgrün, blasses Wasserblau.
- Dezente Pixel-/Dither-Textur nur für Karte und Übergänge, nicht hinter Fließtext.
- Kleine, ruhige Animationen: Route zeichnet sich ein, erledigte Ziele erhalten ein Stempelsiegel, Fährenlinie bewegt sich minimal.
- Respektiere `prefers-reduced-motion` vollständig.
- Keine Menschen, Anime-Charaktere, zufälligen Sehenswürdigkeiten oder touristischen Stockbilder.
- Keine schwere Glassmorphism-Optik und keine überladenen RPG-Menüs.
- Große Touch-Ziele, klare Kontraste, WCAG-AA, sichtbarer Fokus, Screenreader-Labels.
- Deutsche UI; japanische Originalnamen bleiben erhalten. Ortsnamen dürfen optional eine deutsche/englische Kurzform besitzen.

## Datenmodell

Implementiere mindestens diese fachlichen Typen mit Zod-Schemas und TypeScript-Typen:

```ts
type Trip = {
  id: string;
  title: string;
  timezone: "Asia/Tokyo";
  startDate: string;
  endDate: string;
  activeVariantId: string;
};

type ItineraryVariant = {
  id: "variant-2" | "variant-3";
  name: string;
  isRecommended: boolean;
  days: DayPlan[];
};

type DayPlan = {
  dayNumber: number;
  date: string;
  title: string;
  overnight: string | null;
  locationIds: string[];
  optionalLocationIds: string[];
  transportSegmentIds: string[];
  notes: string[];
  lockedLocationIds: string[];
  foodPlan: DayFoodPlan;
};

type DayFoodPlan = {
  anchorFoodSpotIds: string[];
  backupFoodSpotIds: string[];
  notes: string[];
};

type ForumEvidence = {
  forum: "Tripadvisor Forums" | "FlyerTalk" | "Japan-Guide Forum" | "other-non-reddit-forum";
  threadTitle: string;
  url: string;
  evidenceType: "first-hand-report" | "local-recommendation" | "repeated-consensus" | "caution";
  summary: string;
  postedAt?: string;
  researchedAt: string;
};

type FoodSpot = {
  id: string;
  locationId?: string;
  source: "google-maps-list" | "research-addition" | "lodging-meal" | "operational-fallback";
  name: string;
  cityOrArea: string;
  prefecture?: string;
  mealTypes: ("breakfast" | "lunch" | "dinner" | "cafe" | "snack" | "takeaway")[];
  specialty: string[];
  lat: number | null;
  lng: number | null;
  googleMapsUrl: string;
  forumEvidence: ForumEvidence[];
  operationalSourceUrl?: string;
  priceLevel?: 1 | 2 | 3 | 4;
  reservation: "required" | "recommended" | "not-needed" | "unknown";
  openingHoursNote?: string;
  verificationState: "list-origin" | "researched" | "needs-recheck" | "terminal-dependent";
  routeFit: "on-route" | "small-detour" | "destination-worthy" | "fallback-only";
  curationState: "anchor" | "backup" | "fallback" | "rejected-for-itinerary";
  exceptionReason?: "island-constraint" | "captive-site" | "lodging-meal" | "airport-logistics";
  rejectionReasons?: string[];
  verifiedAt?: string;
};

type Location = {
  id: string;
  source: "google-maps-list" | "seed" | "manual";
  sourceListId?: string;
  googlePlaceId?: string;
  name: string;
  aliases: string[];
  region: string;
  prefecture?: string;
  category: string;
  lat: number | null;
  lng: number | null;
  googleMapsUrl: string;
  openingHours?: unknown;
  visitDurationMin?: number;
  priority: "must" | "high" | "normal" | "optional";
  syncState: "seed" | "synced" | "changed" | "removed-upstream" | "needs-review";
  lastSyncedAt?: string;
};

type TransportSegment = {
  id: string;
  variantId: string;
  dayNumber: number;
  mode: "shinkansen" | "limited-express" | "regional-rail" | "metro" | "car" | "ferry" | "walk" | "airport";
  from: string;
  to: string;
  plannedStart?: string;
  plannedEnd?: string;
  durationMin?: number;
  reservationRequired: boolean;
  bookingState: "open" | "planned" | "booked" | "not-needed";
  notes: string[];
};

type UserProgress = {
  locationId: string;
  state: "planned" | "next" | "done" | "skipped";
  completedAt?: string;
  note?: string;
};
```

Verwende stabile IDs. Wenn ein Google Place ID vorhanden ist, ist es die bevorzugte Identität. Sonst verwende einen deterministischen Hash aus normalisiertem Namen und Koordinate. Vermeide Duplikate durch Alias- und Distanzvergleich.

## Google-Maps-Listen-Synchronisierung

Quelllink:

`https://maps.app.goo.gl/tidAQ3nTANt4kbm6A`

Wichtig: Erfinde keine angebliche offizielle Saved-Lists-API. Baue eine Adapterarchitektur:

```ts
interface LocationSourceAdapter {
  canHandle(config: SyncSourceConfig): boolean;
  fetchSnapshot(): Promise<ExternalLocation[]>;
  normalize(items: ExternalLocation[]): Promise<LocationCandidate[]>;
}
```

Implementiere:

1. `seed-json`: immer verfügbar, liest die 138 Orte aus `CLAUDE.md` beziehungsweise daraus erzeugten Seed-Daten.
2. `csv-kml-import`: Import per Datei oder URL. Unterstütze Google-Takeout-CSV/JSON sowie öffentliches Google-My-Maps-KML/CSV.
3. `public-shared-list`: experimenteller serverseitiger Adapter für den freigegebenen Listenlink. Isoliere ihn strikt, teste ihn mit Fixtures und kennzeichne ihn als potenziell instabil. Kein Browser-Scraping im Client, keine Cookies und kein Login-Automationshack.

Food-Spots aus der Ursprungsliste werden beim Sync als normale `Location` aktualisiert und über `locationId` referenziert. Recherchierte Food-Ergänzungen bleiben davon getrennt, bis der Nutzer sie bewusst in seine Google-Liste übernimmt. Ein Listen-Sync darf den täglichen Food-Anker nicht ungefragt ersetzen.

Wenn der experimentelle Adapter nicht zuverlässig oder rechtlich sauber funktioniert, darf die App nicht so tun, als sei sie synchron. Zeige stattdessen einen verständlichen Sync-Status und biete Import/Feed-Setup an. Dokumentiere als dauerhafte Empfehlung, die Liste zusätzlich als öffentliche Google-My-Maps-KML-Quelle oder als exportierbaren CSV-Feed zu pflegen, wenn echte automatische Aktualisierung unverzichtbar ist.

### Sync-Ablauf

- Manuelle Aktion `Jetzt synchronisieren`.
- Optional täglicher serverseitiger Cron.
- Snapshot laden, normalisieren und mit dem lokalen Bestand vergleichen.
- Neue Orte: anlegen, geocodieren, Kategorie schätzen und einer Review-Liste hinzufügen.
- Geänderte Orte: Diff anzeigen.
- Entfernte Orte: niemals sofort löschen; als `removed-upstream` markieren.
- Manuelle Notizen, Fortschritt, Prioritäten und gelockte Tageszuordnungen niemals überschreiben.
- Jede Synchronisierung erhält Protokoll, Zeitstempel, Quelle und Fehlerstatus.
- Sync muss idempotent sein.

### Places-Anreicherung

- Nutze bei konfiguriertem Schlüssel Google Places API (New) Text Search mit kleinem Field Mask und danach Place Details nur bei Bedarf.
- API-Aufrufe ausschließlich über eine Serverroute; Schlüssel nicht in Client-Bundles oder Git committen.
- Cache Ergebnisse und implementiere Kostenlimits.
- Koordinateneinträge werden direkt geparst; nicht als normaler Text Search behandelt.
- Bei mehrdeutigen Treffern nie blind den ersten Treffer übernehmen. Zeige Kandidaten mit Distanz, Adresse und Konfidenz.
- Ohne API-Key bleibt die App vollständig mit Seed-Koordinaten/ungeklärten Orten nutzbar; ungeklärte Orte werden sichtbar markiert.

## Automatische Tageszuordnung neuer naher Ziele

Implementiere einen Vorschlagsalgorithmus, keine ungeprüfte Vollautomatik.

1. Respektiere zuerst gelockte manuelle Zuordnungen.
2. Bestimme Region/Präfektur und reale Koordinate.
3. Ermittle Kandidatentage derselben Region oder entlang eines Transportkorridors.
4. Berechne Haversine-Distanz und, wenn verfügbar, reale Reisezeit.
5. Stadt-Schwellenwert initial 2,5 km; ländlich 20 km. Konfigurierbar machen.
6. Bewerte Öffnungszeit, Tageszeit, Besuchsdauer, Umweg, Tageslicht, Kategorie und bestehende Tageslast.
7. Maximalen sinnvollen Tagesumfang respektieren. Kein Tag darf durch einen neuen Listenort heimlich unrealistisch werden.
8. Gib pro Vorschlag `dayNumber`, `score`, `confidence` und verständliche Gründe aus.
9. Nutzer kann übernehmen, anderen Tag wählen, als optional markieren oder dauerhaft ignorieren.
10. Teshima und Nachi bleiben in Variante 3 ausgeschlossen, solange der Nutzer dies nicht bewusst ändert.

Nutze Turf.js für räumliche Grundlagen. Falls Routing-APIs nicht konfiguriert sind, arbeite mit klar gekennzeichneten Luftlinien-/Pufferwerten.

## Speicherung und Offlinebetrieb

- Die Reise muss als PWA installierbar sein.
- App-Shell, Seed-Daten, Tagespläne und zuletzt betrachtete Kartenregionen offline verfügbar machen.
- Fortschritt und Notizen zuerst lokal in IndexedDB speichern, beispielsweise mit Dexie.
- Optionaler Cloud-Sync darf als sauber getrennte Schnittstelle vorbereitet werden; kein Accountzwang für MVP.
- Konflikte zwischen Seed-/Upstream-Daten und lokalem Fortschritt deterministisch lösen.
- Google-Maps-Deep-Links müssen auch auf iOS/Android funktionieren.
- Offlinekarte nur implementieren, wenn Tile-Lizenz und Speicher sauber gelöst sind. Sonst eine reduzierte Natural-Earth-Karte als Offline-Fallback zeigen.

## Empfohlener Stack

- Aktuelle stabile Version von Next.js mit App Router und TypeScript.
- Tailwind CSS oder CSS Modules mit Design Tokens; keine riesige UI-Library.
- MapLibre GL JS plus Turf.js.
- Zod für Datenvalidierung.
- Dexie/IndexedDB für Offline-Fortschritt.
- Serverseitige Routen für Sync und Places-Anreicherung.
- Vitest für Logiktests, Playwright für Kernabläufe.
- ESLint, TypeScript strict und formatierter Code.
- Deployment-Vorbereitung für Vercel oder vergleichbare Plattform.

Wenn im bestehenden Repository bereits ein geeigneter Stack vorhanden ist, integriere dich dort und vermeide unnötige Migrationen.

## Komponenten

Baue mindestens:

- `TodayDashboard`
- `TripTimeline`
- `VariantSwitcher`
- `JapanOverviewMap`
- `DayMap`
- `LocationMarker`
- `LocationBottomSheet`
- `TransportCard`
- `TodayFoodPanel`
- `FoodSpotCard`
- `FoodMapLayer`
- `FoodVerificationBadge`
- `ForumEvidenceDrawer`
- `RejectedFoodCandidateNotice`
- `NearMeSuggestions`
- `DayAssignmentReview`
- `SyncStatusPanel`
- `LocationLibrary`
- `BookingChecklist`
- `OfflineStatus`

## Seed und Migration

- Extrahiere die 138 Orte aus `CLAUDE.md` in eine validierte, versionierte Seed-Datei im Repository.
- Extrahiere ausschließlich das Registry und die beiden 17-Tage-Pläne aus `Forum-curated food layer — authoritative` in eigene validierte Seed-Dateien. Ignoriere die archivierten First-pass-Tabellen vollständig. Die Food-Ergänzungen zählen ausdrücklich nicht zu den 138 Google-Maps-Ausgangsorten.
- Seed auch die expliziten Ablehnungen/Demotions als Sperr- und Erklärungsliste. Ein abgelehnter Kandidat darf erst nach einer bewussten Nutzerentscheidung wieder Anker werden.
- Erzeuge für jeden Ort einen anklickbaren Google-Maps-Suchlink, falls noch kein stabiler direkter Link vorhanden ist.
- Geocodiere nicht beim Build unkontrolliert. Lege einen expliziten Enrichment-Befehl an.
- Seed-Versionen dürfen lokale Userdaten nicht löschen.
- Füge einen Test hinzu, der exakt 138 initiale Orte erwartet und bei unbeabsichtigtem Verlust fehlschlägt.

## Tests und Abnahmekriterien

Die Arbeit ist erst fertig, wenn folgende Punkte erfüllt sind:

- App startet lokal mit einem dokumentierten Befehl.
- Mobile Ansichten für 390 x 844 und 430 x 932 sind visuell geprüft.
- Desktopansicht ist brauchbar, aber Mobile hat Priorität.
- Variante 3 ist Default; Variante 2 ist ohne Datenverlust umschaltbar.
- Der 17-Tage-Kalender stimmt exakt mit `CLAUDE.md` überein.
- Tokio hat 3, Kyoto 2 und Nara 2 Nächte.
- Variante 2 zeigt Teshima und Nachi als Osaka-Day-Trips.
- Variante 3 plant Teshima und Nachi nicht ein und markiert sie im Ortsbestand entsprechend.
- Alle 138 Seed-Orte sind vorhanden, suchbar, filterbar und aufrufbar.
- Alle 17 Tage beider Varianten zeigen mindestens einen Food-Anker und einen Backup beziehungsweise eine ehrlich beschriftete operative Notlösung.
- Die Food-Pläne entsprechen exakt den **authoritative** Tabellen in `CLAUDE.md`; die archivierte erste Fassung taucht nicht in den Seed-Daten auf. Listen-Spots und Recherche-Ergänzungen sind visuell unterscheidbar.
- Jeder reguläre Food-Anker besitzt mindestens einen Nicht-Reddit-Forenbeleg. Nur die vier expliziten Ausnahmearten dürfen ohne Qualitätsbeleg als operative Lösung erscheinen.
- Kein Food-Evidenz-Link enthält `reddit.com`; SEO-Listicles und generische Suchergebnisse sind nicht als Quellen gespeichert.
- Forenbeleg und aktuelle Betriebsquelle werden im UI getrennt dargestellt, jeweils mit Kurzbegründung und Recherche-/Prüfdatum.
- Hoto Fudo, Shima Kitchen am Donnerstag sowie Yokohama-Chinatown-Buffets erscheinen nicht als Anker. Convenience-Ketten erscheinen nur als ehrlich beschriftete Notlösung.
- `food-033` Ichirin bleibt als starker Forenfund sichtbar, ist aber wegen Dinner-only-Logik nicht in den Nachi-Tagesplan aufgenommen.
- Der Teshima-Tag warnt vor eingeschränkter Inselgastronomie und plant Proviant vor der Fähre; `Shima Kitchen` wird für den derzeit bekannten Donnerstagsschließtag nicht als Hauptoption gezeigt.
- Kinosaki, Yudanaka und Hakone zeigen die jeweilige Ryokan-Mahlzeit samt Halbpensions-/Check-in-Status.
- Der Abflugtag löst den Haneda-Food-Spot erst nach bestätigtem Terminal auf und behauptet nicht, T3 sei sicher.
- Shinkansen-, Bahn-, Fähren- und Mietwagensegmente erscheinen in Tages- und Gesamtansicht.
- Heute-Ansicht verwendet `Asia/Tokyo`.
- Fortschritt überlebt Reload und Offlinebetrieb.
- Neue Sync-Orte landen in der Review-Liste und werden nicht ungefragt festen Tagen zugeordnet.
- Keine geografischen Punkte werden für ein schöneres Layout verschoben.
- Keine API-Schlüssel oder persönlichen Daten im Repository.
- Keine erfundene Live-Synchronisierung bei fehlender Datenquelle.
- Tests für Datenschema, Tagesdatumsberechnung, Variantenwechsel, idempotenten Sync, Duplikaterkennung und Tagesvorschläge bestehen.
- Playwright testet mindestens: Heute öffnen, Ziel erledigen, Variante wechseln, Google-Maps-Link öffnen, Sync-Diff prüfen.
- Playwright testet zusätzlich: Food-Anker öffnen, Backup anzeigen, ungeprüfte Öffnungszeit erkennen und terminalabhängigen Haneda-Spot wechseln.
- `README.md` erklärt Setup, Umgebungsvariablen, Sync-Optionen, Offlinegrenzen und Deployment.

## Vorgehensweise

1. Repository und vorhandene Assets untersuchen.
2. Kurzen technischen Plan und die gewählten Annahmen festhalten.
3. Datenmodell und Seed zuerst implementieren.
4. Reise- und Heute-Ansicht bauen.
5. Kartenansichten und Transportvisualisierung ergänzen.
6. Offlinefortschritt implementieren.
7. Sync-Adapter und Review-Workflow bauen.
8. Responsive Design und Accessibility prüfen.
9. Tests ausführen und Fehler beheben.
10. Abschließend eine kompakte Übergabe schreiben: Was funktioniert, welche Umgebungsvariablen fehlen und wie die Google-Datenquelle für automatische Updates eingerichtet wird.

Stelle nur dann eine Rückfrage, wenn eine Entscheidung die Architektur grundsätzlich verändert oder eine notwendige Zugangsinformation fehlt. Für reversible Implementierungsdetails triff selbst eine begründete Entscheidung.
