/**
 * 17-Tage-Kalender beider Varianten, exakt nach CLAUDE.md.
 * Transport ist eine eigenständige Entität, kein Fließtext im Tag.
 */

export type TransportMode =
  | "shinkansen"
  | "limited-express"
  | "regional-rail"
  | "metro"
  | "car"
  | "ferry"
  | "walk"
  | "airport";

export type BookingState = "open" | "planned" | "booked" | "not-needed";

export interface TransportSegment {
  id: string;
  variantId: VariantId;
  day: number;
  mode: TransportMode;
  from: string;
  to: string;
  plannedStart?: string;
  durationMin?: number;
  reservationRequired: boolean;
  bookingState: BookingState;
  notes: string[];
  /** Segment hängt von der noch unbekannten HND-Landezeit ab */
  conditional?: boolean;
}

export interface DayPlan {
  /** Nummer des Bausteins (1..17), nicht der reale Reisetag. */
  day: number;
  title: string;
  subtitle: string;
  region: string;
  overnight: string | null;
  /** grobe Belastung 1 (ruhig) bis 5 (harter Fahrtag) */
  stress: 1 | 2 | 3 | 4 | 5;
  notes: string[];
}

/**
 * Ein Tagesbaustein, der gestrichen werden darf, ohne die verbindlichen
 * Naechte in Tokio (3), Kyoto (2) und Nara (2) zu verletzen.
 */
export interface FlexCandidate {
  /** Baustein-Nummer, die gestrichen wird */
  day: number;
  label: string;
  consequence: string;
  /**
   * Baustein, der die Orte des gestrichenen Tages uebernimmt.
   * `null` heisst: die Orte entfallen ehrlich und werden als nicht
   * eingeplant markiert, statt sie irgendwo hineinzuquetschen.
   */
  foldInto: number | null;
}

export type VariantId = "variant-2" | "variant-3";

export interface Variant {
  id: VariantId;
  name: string;
  subtitle: string;
  isRecommended: boolean;
  days: DayPlan[];
  segments: TransportSegment[];
}

/**
 * Reisedaten aus der Flugbuchung: Landung HND 20.10. 17:30,
 * Abflug HND 04.11. 14:20. Das ergibt 16 Reisetage und 15 Naechte.
 *
 * Die Bausteine unten beschreiben weiterhin 17 Tagesinhalte. Genau einer davon
 * wird in der Roadmap interaktiv gestrichen; erst daraus entsteht der reale
 * 16-Tage-Kalender (siehe `src/lib/plan.ts`).
 */
export const TRIP_DATES = [
  "2026-10-20","2026-10-21","2026-10-22","2026-10-23","2026-10-24","2026-10-25",
  "2026-10-26","2026-10-27","2026-10-28","2026-10-29","2026-10-30","2026-10-31",
  "2026-11-01","2026-11-02","2026-11-03","2026-11-04",
];

export const FLIGHTS = {
  outbound: {
    from: "Wien (VIE)", to: "Tokyo Haneda (HND)",
    departDate: "2026-10-19", departTime: "19:00",
    arriveDate: "2026-10-20", arriveTime: "17:30",
    durationMin: 930, stops: 1,
  },
  inbound: {
    from: "Tokyo Haneda (HND)", to: "Wien (VIE)",
    departDate: "2026-11-04", departTime: "14:20",
    arriveDate: "2026-11-05", arriveTime: "06:20",
    durationMin: 1440, stops: 1,
  },
} as const;

/** Sptester sinnvoller Aufbruch zum Flughafen am Abflugtag. */
export const AIRPORT_DEADLINE = "11:20";

type DayRow = [string, string, string, string | null, DayPlan["stress"], string[]];

function build(rows: DayRow[]): DayPlan[] {
  return rows.map((r, i) => ({
    day: i + 1,
    title: r[0],
    subtitle: r[1],
    region: r[2],
    overnight: r[3],
    stress: r[4],
    notes: r[5],
  }));
}

const V2_DAYS = build([
  ["Haneda nach Osaka mit Mietwagen","Landung 17:30, Wagen am Flughafen, dann nach Westen","Tokio / Osaka","Osaka",5,["Mietwagen direkt am HND übernehmen, damit Teshima und Nachi ohne Bahnbindung machbar sind.","Rund 500 km Nachtfahrt. Fahrerwechsel und Pausen einplanen.","Osaka zählt als erste Nacht."]],
  ["Osaka Stadt","Namba, Dotonbori, Umeda","Osaka","Osaka",2,["USJ würde den kompletten Tag ersetzen."]],
  ["Teshima Tagesausflug","Shinkansen, Regionalbahn, Fähre","Kagawa / Teshima","Osaka",5,["Fährzeiten sind der Engpass, nicht das Museum.","Rückfahrt am selben Abend fest einplanen."]],
  ["Nachi Tagesausflug","Kuroshio und Linienbus","Wakayama","Osaka",5,["Rund acht Stunden Transport, schwächstes Zeit-Wert-Verhältnis."]],
  ["Osaka nach Nara","Kurzer Transfer, erster ruhiger Kulturblock","Nara","Nara",2,[]],
  ["Nara","Kasuga-Taisha und Naramachi","Nara","Nara",1,[]],
  ["Nara nach Kyoto","Süden und Osten","Kyoto","Kyoto",2,[]],
  ["Kyoto Kernfavoriten","Higashiyama, Gion, Arashiyama","Kyoto","Kyoto",3,[]],
  ["Kyoto über Ine nach Kinosaki","Mietwagenblock 1 startet","Kyoto / Hyogo","Kinosaki",4,["Check-in-Deadline des Ryokan beachten."]],
  ["Kinosaki über Gifu nach Nagoya","Mietwagen, dann kurzer Shinkansen","Hyogo / Gifu / Aichi","Nagoya",4,["Mietwagen in Gifu-Hashima zurückgeben."]],
  ["Ghibli Park, dann Nagano","Linimo und Limited Express Shinano","Aichi / Nagano","Nagano",5,["Ghibli-Park-Zeitfenster kollidiert leicht mit der Weiterfahrt."]],
  ["Jigokudani zum Fuji","Mietwagenblock 2","Nagano / Yamanashi","Kawaguchiko",4,[]],
  ["Fuji nach Hakone","Fuji-Motive am Morgen","Yamanashi / Kanagawa","Hakone",3,[]],
  ["Hakone über Kamakura nach Tokio","Mietwagen zurück, dann Bahn","Kanagawa / Tokio","Tokio",4,["Mietwagen vor der Innenstadt zurückgeben."]],
  ["Tokio West","Shibuya, Kichijoji, Mitaka","Tokio","Tokio",2,[]],
  ["Tokio Ost","Asakusa, Ginza, Shinjuku","Tokio","Tokio",3,[]],
  ["Abflug Haneda","Flug 14:20, der Vormittag gehört noch euch","Tokio",null,2,["Spätestens 11:20 am Flughafen sein.","Ein letzter kurzer Stopp in Tokio passt noch, nichts Weitläufiges."]],
]);

const V3_DAYS = build([
  ["Haneda nach Osaka","Landung 17:30, danach direkt Richtung Westen","Tokio / Osaka","Osaka",4,["Landung 17:30 laut Buchung. Der letzte praktikable Nozomi ist damit realistisch erreichbar.","Osaka zählt als erste Nacht."]],
  ["Osaka Stadt","Namba, Dotonbori, Umeda","Osaka","Osaka",2,["USJ würde den kompletten Tag ersetzen."]],
  ["Osaka nach Nara","Kurzer Transfer, erster ruhiger Kulturblock","Nara","Nara",2,[]],
  ["Nara","Kasuga-Taisha und Naramachi","Nara","Nara",1,[]],
  ["Nara nach Kyoto","Süden und Osten","Kyoto","Kyoto",2,[]],
  ["Kyoto Kernfavoriten","Higashiyama, Gion, Arashiyama","Kyoto","Kyoto",3,[]],
  ["Kyoto über Ine nach Kinosaki","Mietwagenblock 1 startet","Kyoto / Hyogo","Kinosaki",4,["Check-in-Deadline des Ryokan beachten."]],
  ["Kinosaki über Gifu nach Nagoya","Mietwagen, dann kurzer Shinkansen","Hyogo / Gifu / Aichi","Nagoya",4,["Mietwagen in Gifu-Hashima zurückgeben."]],
  ["Ghibli Park ohne Weiterfahrt","Ganzer Tag, keine Anschlusshetze","Aichi","Nagoya",1,["Der eigentliche Gewinn dieser Variante."]],
  ["Nagoya nach Jigokudani","Limited Express Shinano, dann Mietwagen","Aichi / Nagano","Yudanaka",4,[]],
  ["Yudanaka über Hottarakashi zum Fuji","Mietwagenblock 2","Nagano / Yamanashi","Kawaguchiko",4,[]],
  ["Fuji Wetterpuffer","Frei planbarer Fuji-Tag","Yamanashi","Kawaguchiko",2,["Zweite Chance auf klare Fuji-Sicht."]],
  ["Fuji nach Hakone","Kurzer Bogen über die Berge","Yamanashi / Kanagawa","Hakone",3,[]],
  ["Hakone über Kamakura nach Tokio","Mietwagen zurück, dann Bahn","Kanagawa / Tokio","Tokio",4,["Mietwagen vor der Innenstadt zurückgeben."]],
  ["Tokio West","Shibuya, Kichijoji, Mitaka","Tokio","Tokio",2,[]],
  ["Tokio Ost","Asakusa, Ginza, Shinjuku","Tokio","Tokio",3,[]],
  ["Abflug Haneda","Flug 14:20, der Vormittag gehört noch euch","Tokio",null,2,["Spätestens 11:20 am Flughafen sein.","Ein letzter kurzer Stopp in Tokio passt noch, nichts Weitläufiges."]],
]);

type SegRow = [number, TransportMode, string, string, number | undefined, boolean, BookingState, string[], boolean?];

function segs(variantId: VariantId, rows: SegRow[]): TransportSegment[] {
  return rows.map((r, i) => ({
    id: `${variantId}-seg-${String(i + 1).padStart(2, "0")}`,
    variantId,
    day: r[0],
    mode: r[1],
    from: r[2],
    to: r[3],
    durationMin: r[4],
    reservationRequired: r[5],
    bookingState: r[6],
    notes: r[7],
    conditional: r[8],
  }));
}

const COMMON_START: SegRow[] = [
  [1,"airport","Haneda (HND)","Shinagawa",35,false,"not-needed",["Keihin-Kyuko oder Tokyo Monorail.","Ab Landung 17:30, plus Immigration und Gepäck."],true],
  [1,"shinkansen","Shinagawa","Shin-Osaka",150,true,"open",["Rechnerisch ab Shinagawa gegen 19:20 - der letzte Nozomi ist erreichbar.","Fällt der Flug später an, greift Nachtbus oder Sicherheitsnacht am HND."],true],
  [1,"metro","Shin-Osaka","Hotel Osaka",20,false,"not-needed",[],true],
  [2,"metro","Osaka Hotel","Namba / Umeda",15,false,"not-needed",["Tagesticket prüfen."]],
];

/** Variante 2 fährt ab Tag 1 mit dem Mietwagen. */
const V2_START: SegRow[] = [
  [1,"car","Haneda (HND)","Mietwagenstation HND",20,true,"open",["Wagen direkt nach Immigration und Gepäck übernehmen.","Reservierung ist Pflicht, nachts sind die Schalter dünn besetzt."],true],
  [1,"car","Haneda (HND)","Shin-Osaka",420,false,"planned",["Rund 500 km über die Tomei- und Meishin-Autobahn.","ETC-Karte mitbuchen. Mindestens zwei Pausen einplanen."],true],
  [2,"car","Osaka Hotel","Namba / Umeda",25,false,"not-needed",["In der Innenstadt ist Parken teuer. Wagen möglichst stehen lassen."]],
];

const V2_SEGS = segs("variant-2", [
  ...V2_START,
  [3,"car","Osaka","Uno Port",150,false,"planned",["Mit dem Wagen direkt zum Fährhafen, die Fähre bestimmt den Takt."]],
  [3,"ferry","Uno Port","Teshima Ieura",40,false,"open",["Fahrplan prüfen, wenige Abfahrten."]],
  [3,"ferry","Teshima Ieura","Uno Port",40,false,"open",["Letzte Fähre ist der harte Endpunkt des Tages."]],
  [3,"car","Uno Port","Osaka",150,false,"planned",["Rückfahrt am selben Abend."]],
  [4,"car","Osaka","Kii-Katsuura",240,false,"planned",["Mit dem Wagen statt Kuroshio, dafür flexibel bei der Rückfahrt."]],
  [4,"car","Kii-Katsuura","Nachi-Wasserfall",25,false,"not-needed",["Bis zum Parkplatz an den Wasserfällen."]],
  [4,"car","Kii-Katsuura","Osaka",240,false,"planned",["Rückfahrt spät am Abend. Fahrerwechsel einplanen."]],
  [5,"car","Osaka","Nara",50,false,"planned",["Mit dem Wagen, Parkplatz am Hotel klären."]],
  [6,"walk","Nara Hotel","Nara-Park",20,false,"not-needed",["In Nara zu Fuß, den Wagen stehen lassen."]],
  [7,"car","Nara","Kyoto",60,false,"planned",[]],
  [8,"metro","Kyoto","Higashiyama / Arashiyama",30,false,"not-needed",["Bus ist tagsüber langsam."]],
  [9,"car","Kyoto","Ine",150,false,"planned",["Derselbe Wagen wie ab Tag 1."]],
  [9,"car","Ine","Kinosaki Onsen",120,false,"planned",["Ryokan-Check-in-Deadline."]],
  [10,"car","Kinosaki Onsen","Gifu (Monet's Pond)",180,false,"planned",[]],
  [10,"car","Gifu","Gifu-Hashima",40,false,"planned",["Mietwagen hier zurückgeben."]],
  [10,"shinkansen","Gifu-Hashima","Nagoya",12,false,"open",["Bewusst kurzer, garantierter Shinkansen-Baustein."]],
  [11,"regional-rail","Nagoya","Ghibli Park (Linimo)",60,false,"not-needed",["Higashiyama-Linie plus Linimo."]],
  [11,"limited-express","Nagoya","Nagano",180,true,"open",["Limited Express Shinano."]],
  [12,"car","Nagano","Jigokudani",50,false,"planned",["Mietwagenblock 2."]],
  [12,"car","Jigokudani","Kawaguchiko",240,false,"planned",["Langer Fahrtag."]],
  [13,"car","Kawaguchiko","Hakone",120,false,"planned",[]],
  [14,"car","Hakone","Kamakura",90,false,"planned",["Mietwagen in Kamakura oder Yokohama zurückgeben."]],
  [14,"regional-rail","Kamakura","Yokohama",30,false,"not-needed",[]],
  [14,"regional-rail","Yokohama","Tokio",30,false,"not-needed",[]],
  [15,"metro","Tokio Hotel","Shibuya / Mitaka",30,false,"not-needed",[]],
  [16,"metro","Tokio Hotel","Asakusa / Ginza",30,false,"not-needed",[]],
  [17,"airport","Tokio","Haneda (HND)",40,false,"not-needed",["Abflug 14:20, spätestens 11:20 am Flughafen.","Gepäck vorher im Hotel abgeben oder Coin-Locker nutzen."]],
  // Zusatzbausteine (siehe EXTRA_BLOCKS): nur aktiv, wenn ein Tag getauscht wurde.
  [201,"metro","Tokio Hotel","Innenstadt",30,false,"not-needed",[]],
  [202,"metro","Kyoto","Arashiyama / Fushimi",35,false,"not-needed",["Bus ist tagsüber langsam."]],
  [203,"metro","Osaka Hotel","Kaiyūkan / Tennōji",25,false,"not-needed",[]],
]);

const V3_SEGS = segs("variant-3", [
  ...COMMON_START,
  [3,"regional-rail","Osaka","Nara",45,false,"not-needed",["Kintetsu oder JR."]],
  [4,"walk","Nara Hotel","Nara-Park",20,false,"not-needed",[]],
  [5,"regional-rail","Nara","Kyoto",45,false,"not-needed",[]],
  [6,"metro","Kyoto","Higashiyama / Arashiyama",30,false,"not-needed",["Bus ist tagsüber langsam."]],
  [7,"car","Kyoto","Ine",150,false,"planned",["Mietwagenblock 1, Abholung in Kyoto."]],
  [7,"car","Ine","Kinosaki Onsen",120,false,"planned",["Ryokan-Check-in-Deadline."]],
  [8,"car","Kinosaki Onsen","Gifu (Monet's Pond)",180,false,"planned",[]],
  [8,"car","Gifu","Gifu-Hashima",40,false,"planned",["Mietwagen hier zurückgeben."]],
  [8,"shinkansen","Gifu-Hashima","Nagoya",12,false,"open",["Bewusst kurzer, garantierter Shinkansen-Baustein."]],
  [9,"regional-rail","Nagoya","Ghibli Park (Linimo)",60,false,"not-needed",["Higashiyama-Linie plus Linimo, ohne Weiterfahrtdruck."]],
  [9,"regional-rail","Ghibli Park","Nagoya",60,false,"not-needed",[]],
  [10,"limited-express","Nagoya","Nagano",180,true,"open",["Limited Express Shinano."]],
  [10,"car","Nagano","Yudanaka / Jigokudani",50,false,"planned",["Mietwagenblock 2 startet."]],
  [11,"car","Yudanaka","Hottarakashi Onsen",150,false,"planned",[]],
  [11,"car","Hottarakashi Onsen","Kawaguchiko",90,false,"planned",[]],
  [12,"car","Kawaguchiko","Fuji-Umland",60,false,"planned",["Wetterpuffer, Route bleibt offen."]],
  [13,"car","Kawaguchiko","Hakone",120,false,"planned",[]],
  [14,"car","Hakone","Kamakura",90,false,"planned",["Mietwagen in Kamakura oder Yokohama zurückgeben."]],
  [14,"regional-rail","Kamakura","Yokohama",30,false,"not-needed",[]],
  [14,"regional-rail","Yokohama","Tokio",30,false,"not-needed",[]],
  [15,"metro","Tokio Hotel","Shibuya / Mitaka",30,false,"not-needed",[]],
  [16,"metro","Tokio Hotel","Asakusa / Ginza",30,false,"not-needed",[]],
  [17,"airport","Tokio","Haneda (HND)",40,false,"not-needed",["Abflug 14:20, spätestens 11:20 am Flughafen.","Gepäck vorher im Hotel abgeben oder Coin-Locker nutzen."]],
  // Zusatzbausteine (siehe EXTRA_BLOCKS): nur aktiv, wenn ein Tag getauscht wurde.
  [101,"metro","Tokio Hotel","Innenstadt",30,false,"not-needed",[]],
  [102,"metro","Kyoto","Arashiyama / Fushimi",35,false,"not-needed",["Bus ist tagsüber langsam."]],
  [103,"metro","Osaka Hotel","Kaiyūkan / Tennōji",25,false,"not-needed",[]],
]);

export const VARIANTS: Record<VariantId, Variant> = {
  "variant-3": {
    id: "variant-3",
    // Anzeigename ist "Variante 1": das ist die Hauptroute. Die interne ID
    // bleibt "variant-3", sonst würden gespeicherte Nutzerdaten brechen.
    name: "Variante 1",
    subtitle: "Die Hauptroute. Ohne Teshima und Nachi, mehr Zeit vor Ort.",
    isRecommended: true,
    days: V3_DAYS,
    segments: V3_SEGS,
  },
  "variant-2": {
    id: "variant-2",
    name: "Variante 2",
    subtitle: "Mietwagen ab Tag 1, dafür Teshima und Nachi.",
    isRecommended: false,
    days: V2_DAYS,
    segments: V2_SEGS,
  },
};

export const DEFAULT_VARIANT: VariantId = "variant-3";
export const TRIP_START = TRIP_DATES[0];
export const TRIP_END = TRIP_DATES[TRIP_DATES.length - 1];
export const TRIP_TZ = "Asia/Tokyo";
export const TRIP_DAYS = TRIP_DATES.length;

/**
 * Streichbare Tagesbausteine je Variante. Der erste Eintrag ist die Vorauswahl.
 *
 * `CLAUDE.md` hat Tokio, Kyoto und Nara ursprünglich als unantastbar gesetzt.
 * Für **Nara** gilt das seit der Durchsicht der Liste nicht mehr: die sieben
 * Nara-Ziele liegen alle innerhalb von 1,2 km und ergeben zusammen keine vier
 * Stunden. Zwei Nächte für einen halben Tag Inhalt ist die teuerste Stelle der
 * ganzen Reise. Die Entscheidung bleibt trotzdem eine Auswahl in der App, keine
 * Vorgabe im Code — Tokio und Kyoto stehen weiterhin nicht zur Wahl.
 */
export const FLEX_CANDIDATES: Record<VariantId, FlexCandidate[]> = {
  "variant-3": [
    { day: 12, label: "Fuji-Wetterpuffer",
      consequence: "Kawaguchiko nur eine Nacht. Die Fuji-Ziele rücken auf den Ankunftstag und den Morgen vor Hakone.",
      foldInto: 11 },
    { day: 4, label: "Zweiter Nara-Tag",
      consequence: "Nara nur eine Nacht. Alle sieben Nara-Ziele liegen fußläufig beieinander und passen zusammen in den Nachmittag des Ankunftstags.",
      foldInto: 3 },
    { day: 9, label: "Ruhiger Ghibli-Tag",
      consequence: "Ghibli Park und Weiterfahrt wieder an einem Tag, Nagoya nur eine Nacht. Das Zeitfenster-Ticket wird zum Engpass.",
      foldInto: 10 },
    { day: 2, label: "Osaka-Stadttag",
      consequence: "Osaka nur eine Nacht, am Morgen danach direkt nach Nara. Dotonbori und Umeda fallen auf den Ankunftsabend.",
      foldInto: 3 },
  ],
  "variant-2": [
    { day: 4, label: "Nachi-Tagesausflug",
      consequence: "Rund acht Stunden Transport entfallen. Nachi-Wasserfall und Wakayama sind dann nicht eingeplant.",
      foldInto: null },
    { day: 6, label: "Zweiter Nara-Tag",
      consequence: "Nara nur eine Nacht. Die sieben Nara-Ziele liegen fußläufig beieinander und passen in den Ankunftsnachmittag.",
      foldInto: 5 },
    { day: 3, label: "Teshima-Tagesausflug",
      consequence: "Fähre und Teshima Art Museum entfallen. Damit verliert Variante 2 ihren eigentlichen Grund.",
      foldInto: null },
    { day: 2, label: "Osaka-Stadttag",
      consequence: "Osaka behält alle Nächte, verliert aber den freien Stadttag zwischen den Tagesausflügen.",
      foldInto: 5 },
  ],
};

/**
 * Zusätzliche Tagesbausteine — die Gegenrichtung zur Streichung.
 *
 * Ein Tag zu streichen bringt allein nichts: der Kalender rückt nur zusammen.
 * Erst wenn der gewonnene Tag woanders wieder auftaucht, ist es ein Tausch.
 * Diese Bausteine existieren nur, solange ein zweiter Tag gestrichen ist; sie
 * starten leer, und die Umbau-Vorschläge füllen sie mit dem Überhang des
 * Nachbartags.
 */
export interface ExtraBlock extends DayPlan {
  /** wird direkt hinter diesem Baustein eingefügt */
  after: number;
  label: string;
  /** was der Tag konkret bringt */
  gain: string;
}

function extra(
  day: number, after: number, label: string, gain: string,
  title: string, subtitle: string, region: string, overnight: string,
): ExtraBlock {
  return {
    day, after, label, gain, title, subtitle, region, overnight,
    stress: 2,
    notes: ["Startet leer. Zieh die Ziele hierher, die am Nachbartag nicht hineinpassen."],
  };
}

export const EXTRA_BLOCKS: Record<VariantId, ExtraBlock[]> = {
  "variant-3": [
    extra(101, 15, "Dritter Tokio-Stadttag",
      "Tokio trägt mit Abstand die meisten Listenorte. Ein dritter Stadttag nimmt den Überhang auf, statt ihn zu streichen.",
      "Tokio Mitte", "Freier Stadttag für alles, was sonst hinten runterfällt", "Tokio", "Tokio"),
    extra(102, 6, "Dritter Kyoto-Tag",
      "Higashiyama, Arashiyama und Fushimi an einem Tag sind rechnerisch nicht zu schaffen. Ein dritter Tag entzerrt sie.",
      "Kyoto Extra", "Arashiyama und Fushimi ohne Hetze", "Kyoto", "Kyoto"),
    extra(103, 2, "Zweiter Osaka-Tag",
      "Osaka hat zwölf Ziele auf einem Tag, verteilt auf drei Viertel. Ein zweiter Tag macht daraus zwei ruhige.",
      "Osaka Extra", "Der zweite Teil der Stadt, ohne Zeitdruck", "Osaka", "Osaka"),
  ],
  "variant-2": [
    extra(201, 15, "Dritter Tokio-Stadttag",
      "Tokio trägt mit Abstand die meisten Listenorte. Ein dritter Stadttag nimmt den Überhang auf, statt ihn zu streichen.",
      "Tokio Mitte", "Freier Stadttag für alles, was sonst hinten runterfällt", "Tokio", "Tokio"),
    extra(202, 8, "Dritter Kyoto-Tag",
      "Higashiyama, Arashiyama und Fushimi an einem Tag sind rechnerisch nicht zu schaffen. Ein dritter Tag entzerrt sie.",
      "Kyoto Extra", "Arashiyama und Fushimi ohne Hetze", "Kyoto", "Kyoto"),
    extra(203, 2, "Zweiter Osaka-Tag",
      "Osaka hat zwölf Ziele auf einem Tag, verteilt auf drei Viertel. Ein zweiter Tag macht daraus zwei ruhige.",
      "Osaka Extra", "Der zweite Teil der Stadt, ohne Zeitdruck", "Osaka", "Osaka"),
  ],
};

export function extraBlock(variantId: VariantId, day: number): ExtraBlock | null {
  return EXTRA_BLOCKS[variantId].find((b) => b.day === day) ?? null;
}

/** Buchungsrisiken aus CLAUDE.md, absteigend sortiert. */
export const BOOKING_ITEMS: Array<{
  id: string;
  label: string;
  detail: string;
  variants: VariantId[];
}> = [
  { id: "bk-ghibli-park", label: "Ghibli Park", detail: "Zeitfenster-Ticket, Verlosung Monate im Voraus.", variants: ["variant-2", "variant-3"] },
  { id: "bk-ghibli-museum", label: "Ghibli-Museum", detail: "Separate Lotterie, Mitaka.", variants: ["variant-2", "variant-3"] },
  { id: "bk-teshima", label: "Teshima Art Museum + Fähre", detail: "Museumszeit und Fährfahrplan müssen zusammenpassen.", variants: ["variant-2"] },
  { id: "bk-kinosaki", label: "Kinosaki Ryokan mit Kaiseki", detail: "Check-in-Deadline, Abendessen fix.", variants: ["variant-2", "variant-3"] },
  { id: "bk-car", label: "Mietwagenblöcke + ETC", detail: "Zwei Einwegmieten, ETC-Karte mitbuchen.", variants: ["variant-2", "variant-3"] },
  { id: "bk-shinkansen", label: "Shinkansen-Reservierungen", detail: "Erst sinnvoll, wenn die HND-Landezeit feststeht.", variants: ["variant-2", "variant-3"] },
  { id: "bk-shibuya-sky", label: "Shibuya Sky", detail: "Sonnenuntergangs-Slot ist zuerst weg.", variants: ["variant-2", "variant-3"] },
  { id: "bk-usj", label: "USJ (optional)", detail: "Nur falls der Osaka-Stadttag getauscht wird.", variants: ["variant-2", "variant-3"] },
];
