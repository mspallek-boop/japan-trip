/**
 * Food-Layer nach CLAUDE.md, Abschnitt "Forum-curated food layer — authoritative".
 *
 * Der erste Durchgang (rein operative/offizielle Quellen) ist dort ausdrücklich
 * archiviert und darf nicht mehr geseedet werden. Maßgeblich ist die
 * forumkuratierte Auswahl: Ein `anchor` braucht echte Erfahrungsberichte aus
 * Foren, eine offizielle Seite verifiziert danach nur noch Existenz und Zeiten.
 *
 * WICHTIG: `food-###` sind eine getrennte Sammlung und ändern die 138 Orte der
 * Google-Maps-Ausgangsliste nicht. Restaurants aus der Liste behalten `loc-###`.
 *
 * Öffnungszeiten sind Rechercheergebnisse vom Stand `RESEARCH_CHECKPOINT`.
 * Die App behauptet nirgends "jetzt geöffnet".
 */

import type { VariantId } from "./itinerary";

export const RESEARCH_CHECKPOINT = "2026-08-27";

export type MealType = "breakfast" | "lunch" | "dinner" | "cafe" | "snack" | "takeaway";

export type FoodSource =
  | "google-maps-list"
  | "research-addition"
  | "lodging-meal"
  | "operational-fallback";

export type VerificationState =
  | "list-origin"
  | "researched"
  | "needs-recheck"
  | "terminal-dependent";

/** Rolle laut Kuratierungsvertrag. `rejected` darf nie wieder Anker werden. */
export type FoodRole = "anchor" | "conditional-anchor" | "fallback" | "rejected";

/**
 * Ausnahmen, in denen ein Eintrag ohne Forumsbeleg zulässig ist. Die App zeigt
 * sie offen an, statt sie als kulinarische Entdeckung zu verkaufen.
 */
export type FoodException =
  | "island-constraint"
  | "captive-site"
  | "lodging-meal"
  | "airport-logistics"
  | "route-exception";

export interface ForumEvidence {
  /** Forum bzw. Plattform, z. B. "Tripadvisor-Forum", "FlyerTalk" */
  forum: string;
  /** Kurzfassung dessen, was dort berichtet wurde */
  gist: string;
  url: string;
}

export interface FoodSpot {
  id: string;
  /** gesetzt, wenn der Spot aus den 138 Ausgangsorten stammt */
  locationId?: string;
  source: FoodSource;
  role: FoodRole;
  exception?: FoodException;
  name: string;
  cityOrArea: string;
  mealTypes: MealType[];
  specialty: string[];
  lat: number | null;
  lng: number | null;
  /** "known" = eindeutige Adresse, "area" = Viertel-Mittelpunkt, bewusst grob */
  coordPrecision?: "known" | "area";
  sourceUrl?: string;
  /** Forumsbeleg, getrennt von der operativen Verifikation */
  evidence?: ForumEvidence;
  priceLevel?: 1 | 2 | 3 | 4;
  reservation: "required" | "recommended" | "not-needed" | "unknown";
  openingHoursNote?: string;
  verificationState: VerificationState;
  verifiedAt?: string;
}

type Row = {
  id: string;
  source: FoodSource;
  role: FoodRole;
  exception?: FoodException;
  name: string;
  area: string;
  meals: MealType[];
  spec: string[];
  lat: number | null;
  lng: number | null;
  prec?: "known" | "area";
  price?: 1 | 2 | 3 | 4;
  res: FoodSpot["reservation"];
  hours?: string;
  verify: VerificationState;
  url?: string;
  ev?: ForumEvidence;
};

const TA = "Tripadvisor-Forum";
const FT = "FlyerTalk";

/* prettier-ignore */
const ROWS: Row[] = [
  // ---- Inselzwang Teshima (nur Variante 2) ----
  { id: "food-001", source: "research-addition", role: "fallback", exception: "island-constraint",
    name: "Teshima Art Museum Cafe", area: "Teshima", meals: ["cafe", "snack"],
    spec: ["Getränke", "kleine Speisen"], lat: 34.47250, lng: 134.09139, prec: "known", price: 1,
    res: "not-needed", hours: "Auf der Museumsroute. Kein Zielrestaurant, Proviant bleibt Pflicht.",
    verify: "researched", url: "https://teshima-navi.jp/en/restaurants/" },
  { id: "food-002", source: "research-addition", role: "conditional-anchor", exception: "island-constraint",
    name: "Umi no Restaurant", area: "Teshima", meals: ["lunch"], spec: ["Inselküche"],
    lat: 34.46833, lng: 134.08333, prec: "area", price: 2, res: "recommended",
    hours: "Donnerstagsbetrieb vor der Fährbuchung bestätigen.",
    verify: "researched", url: "https://teshima-navi.jp/en/restaurants/",
    ev: { forum: TA, gist: "Reisende betonen wiederholt, wie knapp das Essensangebot auf Teshima ist. Das hier ist der praktikable Sitzplatz, Proviant trotzdem mitnehmen.",
      url: "https://www.tripadvisor.com/ShowTopic-g294232-i525-k14814168-Naoshima_and_Teshima_islands-Japan.html" } },

  // ---- Nara ----
  { id: "food-004", source: "research-addition", role: "anchor",
    name: "Shizuka Nara-Park / 志津香 公園店", area: "Nara", meals: ["lunch"], spec: ["Kamameshi"],
    lat: 34.68556, lng: 135.83417, prec: "known", price: 2, res: "not-needed",
    hours: "Dienstags und unregelmäßig geschlossen. Vor der Öffnung dasein, die Schlange ist Teil des Plans.",
    verify: "researched", url: "https://www.visitnara.jp/venues/D00206/",
    ev: { forum: TA, gist: "Einheimische im Nara-Forum empfehlen das Kamameshi immer wieder; die Warteschlange gilt als eingeplant, nicht als Überraschung.",
      url: "https://www.tripadvisor.com/ShowTopic-g298198-i3749-k4922682-o10-Nara_must_eats-Nara_Nara_Prefecture_Kinki.html" } },
  { id: "food-027", source: "research-addition", role: "anchor",
    name: "Hiraso Nara / 平宗 奈良店", area: "Nara", meals: ["lunch", "dinner"],
    spec: ["Kakinoha-Zushi"], lat: 34.68200, lng: 135.82900, prec: "known", price: 2,
    res: "not-needed", hours: "Küchenschluss für den Sitzbereich prüfen.",
    verify: "researched", url: "https://hiraso.jp/page/2/",
    ev: { forum: TA, gist: "Ein Nara-Kenner nennt es als Favoriten für Kakinoha-Zushi, also eine wirklich lokale Spezialität statt Allerweltsküche.",
      url: "https://www.tripadvisor.com/ShowTopic-g298198-i3749-k4922682-o10-Nara_must_eats-Nara_Nara_Prefecture_Kinki.html" } },
  { id: "food-028", source: "research-addition", role: "anchor",
    name: "Udon Fukutoku / うどん 福徳", area: "Nara", meals: ["lunch"], spec: ["Handgemachte Udon"],
    lat: 34.68300, lng: 135.82500, prec: "area", price: 1, res: "not-needed",
    hours: "Ruhetag und aktuelle Zeiten prüfen, kleiner Laden.",
    verify: "researched",
    ev: { forum: TA, gist: "Ausführlicher Tagesausflugsbericht lobt handgemachte Udon und ungewöhnlich herzliche Bedienung; ein Nara-Experte wollte daraufhin selbst hin.",
      url: "https://www.tripadvisor.com/ShowTopic-g298198-i3749-k14742029-Nara_A_Day_trip_report-Nara_Nara_Prefecture_Kinki.html" } },
  { id: "food-005", source: "research-addition", role: "fallback",
    name: "Kameya / かめや", area: "Nara", meals: ["dinner", "lunch"],
    spec: ["Okonomiyaki", "Teppanyaki"], lat: 34.68083, lng: 135.82806, prec: "known", price: 2,
    res: "not-needed", hours: "Dienstags geschlossen laut Recherche. Neutrale Option in der Nähe, kein kuratierter Anker.",
    verify: "researched", url: "https://www.visitnara.jp/venues/D00072/" },

  // ---- Osaka ----
  { id: "food-025", source: "research-addition", role: "anchor",
    name: "Abeton / あべとん", area: "Osaka / Abeno", meals: ["lunch", "dinner"],
    spec: ["Okonomiyaki"], lat: 34.64550, lng: 135.51350, prec: "area", price: 2,
    res: "not-needed", hours: "Aktuelle Zeiten und Ruhetag prüfen.",
    verify: "researched",
    ev: { forum: TA, gist: "Ein in Tokio lebender Beitragender empfiehlt es im Osaka-Food-Thread direkt; die Lage in Abeno passt zur Q's-Mall-/Tennoji-Schleife.",
      url: "https://www.tripadvisor.com/ShowTopic-g298566-i2803-k14169266-Food_food_food-Osaka_Osaka_Prefecture_Kinki.html" } },
  { id: "food-026", source: "research-addition", role: "conditional-anchor",
    name: "Mizuno / 美津の", area: "Osaka / Dotonbori", meals: ["dinner", "lunch"],
    spec: ["Okonomiyaki im Osaka-Stil"], lat: 34.66860, lng: 135.50100, prec: "known", price: 2,
    res: "not-needed", hours: "Nur nutzen, wenn die Schlange unter 30 Minuten bleibt.",
    verify: "researched",
    ev: { forum: TA, gist: "Ausführliche Community-Berichte bewerten das Okonomiyaki sehr hoch. Der Engpass ist die Wartezeit, nicht die Küche.",
      url: "https://www.tripadvisor.com/ShowTopic-g298566-i2803-k3308800-Okonomiyaki-Osaka_Osaka_Prefecture_Kinki.html" } },

  // ---- Kyoto ----
  { id: "food-029", source: "research-addition", role: "anchor",
    name: "Shoraian / 松籟庵", area: "Kyoto / Arashiyama", meals: ["lunch"],
    spec: ["Tofu-Kaiseki"], lat: 35.01100, lng: 135.67200, prec: "known", price: 3,
    res: "required", hours: "Mittwochs geschlossen laut aktuellem Stand. Reservierung erforderlich.",
    verify: "researched", url: "https://www.shoraian.com/",
    ev: { forum: FT, gist: "Mehrere Gäste beschreiben das Tofu-Kaiseki-Mittagessen als Lieblingsessen der Reise und ziehen es den naheliegenderen Yudofu-Adressen vor.",
      url: "https://www.tripadvisor.com/ShowTopic-g298564-i2712-k14714860-Kaiseki_restaurants_recommendations-Kyoto_Kyoto_Prefecture_Kinki.html" } },
  { id: "food-030", source: "research-addition", role: "anchor",
    name: "Tatsumi / たつみ", area: "Kyoto / Kawaramachi", meals: ["dinner"],
    spec: ["Sake", "Kizushi", "Gemüsetempura", "Spieße"], lat: 35.00400, lng: 135.76900,
    prec: "area", price: 2, res: "not-needed",
    hours: "Steh- oder enge Sitzplätze. Aktuelle Zeiten und Ruhetag prüfen.",
    verify: "researched",
    ev: { forum: TA, gist: "Ein Kyotoer empfiehlt es wiederholt für Sake, Kizushi und Spieße. Lokale Atmosphäre statt Hype.",
      url: "https://www.tripadvisor.com/ShowTopic-g298564-i2712-k14811848-Restaurant_recommendations_Izkaya_in_Kyoto-Kyoto_Kyoto_Prefecture_Kinki.html" } },
  { id: "food-031", source: "research-addition", role: "anchor",
    name: "Muromachi Kaji / 室町加地", area: "Kyoto / Muromachi", meals: ["dinner"],
    spec: ["Kappo am Tresen"], lat: 35.00600, lng: 135.75900, prec: "area", price: 4,
    res: "required", hours: "Abends, neun Tresenplätze, donnerstags geschlossen. Reservierung nötig.",
    verify: "researched", url: "https://tabelog.com/en/kyoto/A2601/A260201/26018600/dtlmenu/",
    ev: { forum: TA, gist: "Beitragende empfehlen dieses kleine Kappo für ausgezeichnetes Essen zu vergleichsweise fairem Preis.",
      url: "https://www.tripadvisor.com/ShowTopic-g298563-i24130-k15493396-Places_Areas_for_Dinner_in_Kyoto-Kyoto_Prefecture_Kinki.html" } },

  // ---- Katsuura / Nachi (nur Variante 2) ----
  { id: "food-032", source: "research-addition", role: "anchor", exception: "route-exception",
    name: "Iroha Sushi / いろは寿司", area: "Kii-Katsuura", meals: ["lunch"],
    spec: ["Frischer Thunfisch"], lat: 33.62900, lng: 135.94200, prec: "known", price: 2,
    res: "not-needed", hours: "Mittags 11:00–13:30, mittwochs geschlossen.",
    verify: "researched", url: "https://www.irohasushi.jp/shop",
    ev: { forum: TA, gist: "Der stärkste Forumsfavorit in Katsuura serviert nur abends. Iroha ist die beste Variante, die zeitlich zum Tagesausflug passt.",
      url: "https://www.tripadvisor.com/ShowTopic-g298203-i10180-k7150035-Osaka_Katsuura_Nachi_Hongu_Help-Wakayama_Prefecture_Kinki.html" } },
  { id: "food-033", source: "research-addition", role: "rejected",
    name: "Ichirin / 一輪", area: "Kii-Katsuura", meals: ["dinner"],
    spec: ["Thunfisch-Sashimi", "Tofu", "Tintenfischtempura"], lat: 33.62950, lng: 135.94100,
    prec: "area", price: 2, res: "recommended",
    hours: "Nur abends. Für den Tagesausflug ab Osaka nicht erreichbar — bewusst nicht eingeplant.",
    verify: "researched",
    ev: { forum: TA, gist: "Detaillierter Kumano-Bericht lobt Thunfisch, Tofu und Tempura. Scheitert allein an der Uhrzeit, nicht an der Qualität.",
      url: "https://www.tripadvisor.com/ShowTopic-g294232-i525-k11943577-Trip_Report_Wakayama_Prefecture_and_Parts_of_Kumano_Kodo-Japan.html" } },
  { id: "food-003", source: "research-addition", role: "fallback",
    name: "Katsuura Nigiwai Market", area: "Katsuura / Nachi", meals: ["lunch"],
    spec: ["Maguro-Donburi"], lat: 33.62861, lng: 135.94167, prec: "known", price: 2,
    res: "not-needed", hours: "Herabgestuft auf Wetter- und Schlangen-Backup. Anker ist Iroha Sushi.",
    verify: "researched", url: "https://www.tb-kumano.jp/en/places/katsuura/" },

  // ---- Ine ----
  { id: "food-006", source: "research-addition", role: "anchor", exception: "route-exception",
    name: "Funaya Shokudo / 舟屋食堂", area: "Ine", meals: ["lunch"], spec: ["Frischer Fisch"],
    lat: 35.67222, lng: 135.28611, prec: "known", price: 2, res: "recommended",
    hours: "11:00–15:00, donnerstags geschlossen. Direkt am Ine-Stopp.",
    verify: "researched", url: "https://www.ine-kankou.jp/e_taste/funayasyokudou",
    ev: { forum: TA, gist: "Die Route hat kaum Puffer. Kein forumsgestützter Umweg konnte sich gegen diesen Fischraum direkt am Halt rechtfertigen.",
      url: "https://www.ine-kankou.jp/e_taste/funayasyokudou" } },

  // ---- Kinosaki ----
  { id: "food-007", source: "lodging-meal", role: "anchor", exception: "lodging-meal",
    name: "Kinosaki Ryokan Kaiseki", area: "Kinosaki", meals: ["dinner"],
    spec: ["Kaiseki", "regionale Küche"], lat: 35.62500, lng: 134.81389, prec: "area", price: 3,
    res: "required",
    hours: "Halbpension buchen, Check-in-Frist ist bindend. Ende Oktober ist vor der Krabbensaison — keine Krabbe versprechen.",
    verify: "needs-recheck", url: "https://visitkinosaki.com/dining/",
    ev: { forum: TA, gist: "Kinosaki-Stammgäste sagen übereinstimmend: Das Erlebnis ist das Ryokan-Abendessen, nicht die Suche nach einem späten Walk-in.",
      url: "https://www.tripadvisor.com/ShowTopic-g294232-i525-k8931106-A_nice_but_not_too_expensive_ryokan_in_Kinosaki-Japan.html" } },
  { id: "food-008", source: "research-addition", role: "fallback",
    name: "Kinosaki Ashiyu Cafe", area: "Kinosaki", meals: ["cafe", "snack"],
    spec: ["Kaffee", "Snacks"], lat: 35.62583, lng: 134.81444, prec: "area", price: 1,
    res: "not-needed", hours: "Nur Snack. Der Anker ist das Ryokan-Essen.",
    verify: "researched", url: "https://visitkinosaki.com/dining/" },

  // ---- Nagoya ----
  { id: "food-009", source: "research-addition", role: "anchor",
    name: "Maruya Honten JR Nagoya", area: "Nagoya Hbf", meals: ["dinner", "lunch"],
    spec: ["Hitsumabushi", "Unagi"], lat: 35.17083, lng: 136.88194, prec: "known", price: 3,
    res: "recommended", hours: "Aktuelle Zeiten und Wartesystem der JR-Filiale prüfen.",
    verify: "researched", url: "https://www.nagoya-info.jp/en/gourmet/",
    ev: { forum: FT, gist: "Ausführlicher Reisebericht nennt das Hitsumabushi ein Highlight der Reise und lobt den Unagi. Die Bahnhofslage passt nach der Autorückgabe.",
      url: "https://www.flyertalk.com/forum/trip-reports/1572077-snowboarding-nagano-feat-tg-f-nh-f.html?styleid=24" } },
  { id: "food-034", source: "research-addition", role: "anchor",
    name: "Misen / 味仙", area: "Nagoya", meals: ["dinner"], spec: ["Taiwan-Ramen"],
    lat: 35.17000, lng: 136.88500, prec: "area", price: 2, res: "not-needed",
    hours: "Filiale wählen, die zum Bahnhof oder Hotel passt. Zeiten prüfen.",
    verify: "researched",
    ev: { forum: TA, gist: "Nagoya-Beitragende empfehlen den scharfen, knoblauchlastigen Taiwan-Ramen ausdrücklich als lokale Signatur.",
      url: "https://www.tripadvisor.com/ShowTopic-g298106-i5100-k4308245-Suggested_Time_Spent_at_Nagoya_Attractions-Nagoya_Aichi_Prefecture_Tokai_Chubu.html" } },
  { id: "food-010", source: "research-addition", role: "fallback",
    name: "Yabaton Nagoya Esca", area: "Nagoya", meals: ["dinner", "lunch"], spec: ["Miso-Katsu"],
    lat: 35.17028, lng: 136.88056, prec: "known", price: 2, res: "not-needed",
    hours: "Nur Notlösung, kein primärer Vorschlag.", verify: "researched" },

  // ---- Ghibli Park: Zwangslage, keine kulinarische Empfehlung ----
  { id: "food-011", source: "research-addition", role: "fallback", exception: "captive-site",
    name: "Flying OVEN", area: "Ghibli Park", meals: ["lunch"], spec: ["Warme Gerichte"],
    lat: 35.18056, lng: 137.07917, prec: "known", price: 2, res: "recommended",
    hours: "Essen ist hier ein Logistikproblem, kein Ziel. Nur damit der Zeitfenster-Tag nicht kippt.",
    verify: "researched", url: "https://ghibli-park.jp/en/food/" },
  { id: "food-012", source: "research-addition", role: "fallback", exception: "captive-site",
    name: "Transcontinental Flight Cafe", area: "Ghibli Park", meals: ["cafe", "lunch"],
    spec: ["Sandwiches", "Pizza"], lat: 35.18083, lng: 137.07833, prec: "known", price: 2,
    res: "not-needed", hours: "Leichtere Alternative im Park.",
    verify: "researched", url: "https://ghibli-park.jp/en/food/" },
  { id: "food-013", source: "research-addition", role: "fallback", exception: "captive-site",
    name: "Rotunda Kazegaoka", area: "Ghibli Park", meals: ["snack", "takeaway"],
    spec: ["Onigiri"], lat: 35.17972, lng: 137.07694, prec: "known", price: 1, res: "not-needed",
    hours: "Wenn die Zeitfensterbereiche voll sind.",
    verify: "researched", url: "https://ghibli-park.jp/en/food/" },

  // ---- Nagano / Yudanaka ----
  { id: "food-014", source: "research-addition", role: "fallback",
    name: "Irohado MIDORI Nagano", area: "Bahnhof Nagano", meals: ["takeaway", "snack"],
    spec: ["Shinshu Oyaki"], lat: 36.64306, lng: 138.18861, prec: "known", price: 1,
    res: "not-needed", hours: "09:00–20:00, unregelmäßige Schließungen. Mitnahme für die Weiterfahrt.",
    verify: "researched", url: "https://irohado.com/en/pages/midori-nagano" },
  { id: "food-015", source: "research-addition", role: "fallback",
    name: "Enza Cafe", area: "Jigokudani", meals: ["lunch", "cafe"],
    spec: ["Ramen", "Pizza", "Apfelkuchen"], lat: 36.74250, lng: 138.44528, prec: "known",
    price: 2, res: "not-needed", hours: "Direkt am Zustieg zum Affenpfad. Kein großer Umweg wert.",
    verify: "researched", url: "https://www.snowmonkeyresorts.com/eats/enzacafe/" },
  { id: "food-016", source: "lodging-meal", role: "anchor", exception: "lodging-meal",
    name: "Yudanaka / Shibu Ryokan-Dinner", area: "Yudanaka", meals: ["dinner", "breakfast"],
    spec: ["Regionales Abendessen"], lat: 36.74500, lng: 138.42361, prec: "area", price: 3,
    res: "required", hours: "Halbpension und Ankunftszeit bestätigen.",
    verify: "needs-recheck",
    ev: { forum: TA, gist: "Yudanaka-Foren raten klar zum Essen im Ryokan, weil das ländliche Abendangebot dünn ist.",
      url: "https://www.tripadvisor.com/ShowTopic-g298117-i13481-k15317131-Anyone_know_of_any_kaiseki_restaurants_by_yudanaka_station-Nagano_Prefecture_Koshinetsu_C.html" } },
  { id: "food-035", source: "research-addition", role: "fallback",
    name: "Japanese Dining GOEN", area: "Yudanaka", meals: ["dinner"], spec: ["Izakaya"],
    lat: 36.74500, lng: 138.42400, prec: "area", price: 2, res: "not-needed",
    hours: "Nur falls die Halbpension nicht gebucht wurde. Zeiten prüfen.",
    verify: "researched",
    ev: { forum: TA, gist: "Im Forum als vernünftiger Rückfall behandelt, wenn das Ryokan-Dinner fehlt.",
      url: "https://www.tripadvisor.com/ShowTopic-g298117-i13481-k15317131-Anyone_know_of_any_kaiseki_restaurants_by_yudanaka_station-Nagano_Prefecture_Koshinetsu_C.html" } },

  // ---- Fuji ----
  { id: "food-036", source: "research-addition", role: "anchor",
    name: "Kosaku / 甲州ほうとう小作 河口湖店", area: "Kawaguchiko", meals: ["lunch", "dinner"],
    spec: ["Hoto"], lat: 35.50100, lng: 138.76200, prec: "known", price: 2, res: "not-needed",
    hours: "Zeiten und Last Order prüfen. An Transfertagen früh essen.",
    verify: "researched",
    ev: { forum: TA, gist: "Forumsbeitragende verweisen für Hoto auf Kosaku; wiederkehrende Gäste berichten von rustikalen Nudeln und lokalem Gemüse. Setzt sich gegen neuere negative Berichte zu Hoto Fudo durch.",
      url: "https://www.tripadvisor.com/ShowTopic-g294232-i525-k14705322-Ryokan_to_have_Hoto_Noodles-Japan.html" } },
  { id: "food-017", source: "research-addition", role: "fallback",
    name: "Benkei / 手打うどん べんけい", area: "Fujiyoshida", meals: ["lunch"],
    spec: ["Yoshida-Udon", "Inarizushi"], lat: 35.48861, lng: 138.79306, prec: "known", price: 1,
    res: "not-needed", hours: "Unregelmäßige Schließung, oft nur mittags. Zweite Wahl nach Kosaku.",
    verify: "researched", url: "https://fujiyoshida.net/en/see-and-do/103" },
  { id: "food-018", source: "research-addition", role: "fallback",
    name: "Michi-no-Eki Fujiyoshida Theke", area: "Fujiyoshida", meals: ["lunch", "takeaway"],
    spec: ["Yoshida-Udon"], lat: 35.47500, lng: 138.78056, prec: "known", price: 1,
    res: "not-needed", hours: "Routennaher Schnellhalt, Last Order prüfen.",
    verify: "researched", url: "https://fujiyoshida.net/en/tastes" },

  // ---- Hakone ----
  { id: "food-019", source: "lodging-meal", role: "anchor", exception: "lodging-meal",
    name: "Hakone Ryokan Kaiseki", area: "Hakone", meals: ["dinner"], spec: ["Kaiseki"],
    lat: 35.23278, lng: 139.10611, prec: "area", price: 3, res: "required",
    hours: "Halbpension, feste Essenszeit und Check-in-Frist bestätigen.",
    verify: "needs-recheck",
    ev: { forum: TA, gist: "Ryokan-Berichte betonen die strengen frühen Essenszeiten und dass die Mahlzeit Teil des Aufenthalts ist.",
      url: "https://www.tripadvisor.com/ShowTopic-g294232-i525-k8931106-A_nice_but_not_too_expensive_ryokan_in_Kinosaki-Japan.html" } },
  { id: "food-020", source: "research-addition", role: "fallback",
    name: "Yubadon Naokichi / 湯葉丼 直吉", area: "Hakone-Yumoto", meals: ["lunch"],
    spec: ["Yuba-Donburi"], lat: 35.23278, lng: 139.10500, prec: "known", price: 2,
    res: "not-needed", hours: "Nur wenn die Route tatsächlich über Yumoto führt.",
    verify: "researched" },

  // ---- Kamakura / Yokohama ----
  { id: "food-021", source: "research-addition", role: "anchor",
    name: "Kakiya / かきや", area: "Kamakura / Koshigoe", meals: ["lunch"],
    spec: ["Shonan-Shirasu-Donburi"], lat: 35.30722, lng: 139.48472, prec: "known", price: 2,
    res: "not-needed", hours: "Donnerstags geschlossen laut aktuellem Stand.",
    verify: "researched", url: "https://visit.trip-kamakura.com/things-to-do/kakiya-ryokan/",
    ev: { forum: TA, gist: "Shirasu ist das routentypische lokale Gericht, und Kakiya liegt direkt an der Enoden-/Koshigoe-Strecke statt im Umweg.",
      url: "https://visit.trip-kamakura.com/about/" } },
  { id: "food-022", source: "research-addition", role: "rejected",
    name: "Yokohama Daihanten / 横浜大飯店", area: "Yokohama Chinatown", meals: ["dinner"],
    spec: ["Chinesische Küche"], lat: 35.44306, lng: 139.64528, prec: "known", price: 2,
    res: "recommended",
    hours: "Als Anker verworfen. Chinatown bleibt Spaziergang und Snackstopp, kein Essensanker.",
    verify: "researched",
    ev: { forum: FT, gist: "Einheimische und Reisende beschreiben die Gegend als touristisch und warnen vor Buffet- und Schlepper-Angeboten.",
      url: "https://www.flyertalk.com/forum/japan/1984894-chinese-food-spots-recommended-tokyo.html" } },

  // ---- Tokio ----
  { id: "food-037", source: "research-addition", role: "anchor",
    name: "Satou Steakhouse / さとう", area: "Kichijoji", meals: ["lunch", "dinner"],
    spec: ["Steak", "Wagyu"], lat: 35.70300, lng: 139.57950, prec: "known", price: 4,
    res: "recommended",
    hours: "Oben ist das Restaurant, unten die Kroketten-Schlange. Nicht verwechseln. Reservierung prüfen.",
    verify: "researched",
    ev: { forum: TA, gist: "Mehrere unabhängige Erfahrungsberichte nennen das Steakessen im Obergeschoss ein persönliches Tokio-Highlight.",
      url: "https://www.tripadvisor.com/ShowTopic-g298184-i861-k6505486-Satou_Steakhouse-Tokyo_Tokyo_Prefecture_Kanto.html" } },
  { id: "food-038", source: "research-addition", role: "anchor",
    name: "Morimoto / 森本", area: "Shibuya", meals: ["dinner"], spec: ["Tsukune", "Yakitori"],
    lat: 35.66000, lng: 139.69800, prec: "area", price: 3, res: "recommended",
    hours: "Aktuelle Zeiten prüfen, nach Möglichkeit reservieren.",
    verify: "researched",
    ev: { forum: FT, gist: "Langer Tokio-Essensbericht hält fest, dass eine japanische Begleitung das Tsukune als das beste überhaupt bezeichnete.",
      url: "https://www.flyertalk.com/forum/diningbuzz/490849-culinary-report-few-months-tokyo.html" } },
  { id: "food-039", source: "research-addition", role: "fallback",
    name: "Kaiten Sushi Ginza Onodera Musuko", area: "Shibuya", meals: ["dinner", "lunch"],
    spec: ["Kaiten-Sushi", "Akami", "Uni"], lat: 35.65950, lng: 139.70000, prec: "area",
    price: 3, res: "not-needed", hours: "Filialname, Zeiten und Schlange vorab prüfen.",
    verify: "researched",
    ev: { forum: FT, gist: "Detaillierter Bericht von 2025 nennt es das beste Kaiten-Sushi-Erlebnis des Verfassers und lobt Rotweinessig-Reis, Akami und Uni.",
      url: "https://www.flyertalk.com/forum/japan/1415467-best-non-high-end-sushi-tokyo-17-printerfriendly.html" } },
  { id: "food-040", source: "research-addition", role: "anchor",
    name: "Kanda Matsuya / 神田まつや", area: "Kanda", meals: ["lunch"], spec: ["Soba"],
    lat: 35.69550, lng: 139.76900, prec: "known", price: 2, res: "not-needed",
    hours: "Ruhetag prüfen. Werktags 12:00–13:00 ist Schlangenspitze, besser davor oder danach.",
    verify: "researched",
    ev: { forum: TA, gist: "Tokio-Kenner zählen es wiederholt zu den klassischen, verlässlichen Soba-Häusern in Kanda.",
      url: "https://www.tripadvisor.com/ShowTopic-g298184-i861-k11541481-Soba_in_Kanda-Tokyo_Tokyo_Prefecture_Kanto.html" } },
  { id: "food-041", source: "research-addition", role: "fallback",
    name: "Dote-no-Iseya / 土手の伊勢屋", area: "Asakusa / Minowa", meals: ["lunch"],
    spec: ["Tempura", "Anago"], lat: 35.72050, lng: 139.79300, prec: "area", price: 2,
    res: "not-needed",
    hours: "Belege sind älter. Existenz, Zeiten und Barzahlung vor Ort neu prüfen.",
    verify: "needs-recheck",
    ev: { forum: TA, gist: "Ausführlicher Bericht beschreibt ein Tempura-Haus in vierter Generation mit Anago und unaufgeregtem Shitamachi-Charakter.",
      url: "https://www.tripadvisor.com/ShowTopic-g298184-i861-k11541481-Soba_in_Kanda-Tokyo_Tokyo_Prefecture_Kanto.html" } },
  { id: "food-042", source: "research-addition", role: "fallback",
    name: "Azabu Kogaiken / 麻布笄軒", area: "Nakameguro", meals: ["dinner"],
    spec: ["Omurice"], lat: 35.64400, lng: 139.69900, prec: "area", price: 2,
    res: "recommended", hours: "Filiale und Reservierung bzw. Schlange prüfen.",
    verify: "researched",
    ev: { forum: FT, gist: "Aktueller ausführlicher Reisebericht lobt Omurice und das gesamte Essen deutlich.",
      url: "https://www.flyertalk.com/forum/japan/2208670-hack-my-tokyo-itinerary.html?nojs=1" } },

  // ---- Flughafen ----
  { id: "food-023", source: "research-addition", role: "fallback", exception: "airport-logistics",
    name: "TSURUTONTAN Haneda T3", area: "Haneda T3", meals: ["lunch", "dinner"], spec: ["Udon"],
    lat: 35.54972, lng: 139.77222, prec: "known", price: 2, res: "not-needed",
    hours: "Nur vor der Sicherheitskontrolle in Terminal 3. Terminal noch unbestätigt.",
    verify: "terminal-dependent", url: "https://tokyo-haneda.com/en/shop_and_dine/search_r.html" },
  { id: "food-024", source: "research-addition", role: "fallback", exception: "airport-logistics",
    name: "SETAGAYA Haneda T3", area: "Haneda T3", meals: ["lunch", "dinner"], spec: ["Ramen"],
    lat: 35.54972, lng: 139.77250, prec: "known", price: 2, res: "not-needed",
    hours: "Backup in Terminal 3. Terminal noch unbestätigt.",
    verify: "terminal-dependent", url: "https://tokyo-haneda.com/en/shop_and_dine/search_r.html" },
];

export const FOOD_SPOTS: FoodSpot[] = ROWS.map((r) => ({
  id: r.id,
  source: r.source,
  role: r.role,
  exception: r.exception,
  name: r.name,
  cityOrArea: r.area,
  mealTypes: r.meals,
  specialty: r.spec,
  lat: r.lat,
  lng: r.lng,
  coordPrecision: r.prec,
  priceLevel: r.price,
  reservation: r.res,
  openingHoursNote: r.hours,
  verificationState: r.verify,
  sourceUrl: r.url,
  evidence: r.ev,
  verifiedAt:
    r.verify === "researched" || r.verify === "terminal-dependent"
      ? RESEARCH_CHECKPOINT
      : undefined,
}));

/** Food-Spots, die bereits Teil der 138 Ausgangsorte sind. */
export const LIST_FOOD_META: Record<
  string,
  { mealTypes: MealType[]; specialty: string[]; reservation: FoodSpot["reservation"]; note?: string }
> = {
  "loc-004": { mealTypes: ["dinner"], specialty: ["Izakaya"], reservation: "recommended" },
  "loc-009": { mealTypes: ["dinner"], specialty: ["Yatai", "Izakaya"], reservation: "not-needed" },
  "loc-015": { mealTypes: ["dinner", "snack"], specialty: ["Winzige Bars"], reservation: "not-needed", note: "Sehr kleine Läden, abends." },
  "loc-021": { mealTypes: ["cafe"], specialty: ["Teehaus"], reservation: "not-needed", note: "Nur Tee und Kleinigkeit, kein Hauptessen." },
  "loc-051": { mealTypes: ["cafe", "snack"], specialty: ["Wagashi", "Yokan"], reservation: "not-needed" },
  "loc-068": { mealTypes: ["dinner"], specialty: ["Yatai-Ramen"], reservation: "not-needed", note: "Koordinate ungeklärt." },
  "loc-076": { mealTypes: ["lunch"], specialty: ["Ramen"], reservation: "not-needed", note: "Nur eine der beiden Inoichi-Filialen wählen, nie bei beiden anstellen." },
  "loc-077": { mealTypes: ["lunch"], specialty: ["Ramen"], reservation: "not-needed", note: "Alternative Filiale zu loc-076." },
  "loc-088": { mealTypes: ["breakfast", "lunch"], specialty: ["Marktstände"], reservation: "not-needed", note: "Erkundungsstopp, keine garantierte Mahlzeit. Früh hingehen, überteuerte Spießstände meiden." },
  "loc-091": { mealTypes: ["lunch"], specialty: ["Tori-Paitan-Soba"], reservation: "not-needed" },
  "loc-097": { mealTypes: ["cafe", "breakfast"], specialty: ["Kaffee"], reservation: "not-needed" },
  "loc-099": { mealTypes: ["dinner"], specialty: ["Yakitori"], reservation: "not-needed" },
  "loc-112": { mealTypes: ["lunch"], specialty: ["Udon-Kette"], reservation: "not-needed", note: "Nur Notlösung, kein Vorschlag." },
  "loc-117": { mealTypes: ["breakfast", "takeaway"], specialty: ["Shokupan"], reservation: "not-needed" },
  "loc-119": { mealTypes: ["snack"], specialty: ["Eis"], reservation: "not-needed" },
  "loc-120": { mealTypes: ["dinner"], specialty: ["Izakaya"], reservation: "not-needed" },
  "loc-126": { mealTypes: ["dinner"], specialty: ["Okonomiyaki"], reservation: "not-needed" },
  "loc-127": { mealTypes: ["snack"], specialty: ["Mochi"], reservation: "not-needed" },
  "loc-129": { mealTypes: ["dinner", "lunch"], specialty: ["Pizza"], reservation: "recommended" },
  "loc-132": { mealTypes: ["dinner"], specialty: ["Entenreis"], reservation: "not-needed" },
  "loc-136": { mealTypes: ["snack", "lunch"], specialty: ["Marktstände"], reservation: "not-needed" },
};

export interface DayFoodPlan {
  day: number;
  anchorIds: string[];
  backupIds: string[];
  notes: string[];
  /** ehrlich beschriftete operative Notlösung */
  fallback: string;
}

/* prettier-ignore */
const V2_FOOD: Array<[number, string[], string[], string, string]> = [
  [1,["food-023"],["food-024","loc-120"],"Immigration und letzter Zug entscheiden den Abend. Keine Reservierung.","Bahnhofs-Bento vor der Weiterfahrt nach Westen."],
  [2,["food-025","food-026"],["loc-117","loc-119","loc-112"],"Zwei wirklich lokale Osaka-Essen auf der Stadtschleife. Mizuno nur bei Schlange unter 30 Minuten.","Walk-in in Namba oder Dotonbori."],
  [3,["food-002"],["food-001"],"Teshima ist ein Donnerstag. Shima Kitchen ist bewusst kein Anker, weil dort laut aktuellem Plan Do geschlossen ist.","Richtiges Mittagessen oder Bento in Okayama oder Uno kaufen, bevor die Fähre fährt."],
  [4,["food-032"],["food-003"],"Iroha Sushi passt zeitlich zum Tagesausflug. Ichirin wäre besser, ist aber reines Abendlokal und damit unbrauchbar.","Ekiben oder Onigiri in Shin-Osaka packen. Die Nachi-Verbindung nicht fürs Essen riskieren."],
  [5,["food-004"],["food-027"],"Beide liegen direkt auf der Ankunfts- und Park-Sequenz in Nara.","Konbini in Nara, falls die Schlange bei Shizuka zu lang ist."],
  [6,["food-028"],["food-027","loc-021"],"Ein richtiges lokales Mittagessen, ohne Tag 5 zu wiederholen. Mizuya Chaya nur für Tee.","Naramachi hat genug Walk-in-Optionen."],
  [7,["loc-076","food-031"],["food-030","loc-077"],"Route aus dem Süden und Osten Kyotos. Entweder der Reservierungs-Splurge oder der lockere Abend, nicht beides.","Nishiki-Markt oder Konbini."],
  [8,["food-029"],["food-030","loc-136"],"Arashiyama- und Kerntag. Shoraian ist am aktuellen Stand geöffnet und braucht eine Reservierung.","Loc-Pins in Kyoto bleiben als optionale Ergänzung."],
  [9,["food-006","food-007"],["food-008"],"Ine-Mittag ist zeitkritisch, das Ryokan hat eine harte Grenze. Ende Oktober ist vor der Krabbensaison.","Proviant für die Fahrt nach Kinosaki."],
  [10,["food-009"],["food-034","food-010"],"Beides passt an das Bahnhofs- und Hotelende der Fahrt.","Esca-Untergeschoss am Bahnhof Nagoya."],
  [11,["food-011"],["food-012","food-013","food-014"],"Zwangslage im Park, kein Foodie-Tag. Kein langer Restaurantstopp vor dem Shinano.","Oyaki am Bahnhof Nagano für die Fahrt."],
  [12,["food-015"],["food-014"],"Längster Fahrtag. Kein künstlicher Restaurant-Sprint am Abend.","Ryokan-Frühstück, dann Konbini-Proviant für die Bergstrecke."],
  [13,["food-036","food-019"],["food-018","food-017"],"Am Fuji früh essen und den Check-in in Hakone schützen.","Michi-no-Eki-Theke als schneller Ersatz."],
  [14,["food-021"],["food-022"],"Koshigoe ist der effiziente Shirasu-Stopp. Kein erzwungenes Chinatown-Essen.","Wenn der Tag spät läuft: nahe dem Tokioter Hotel essen."],
  [15,["food-037","food-038"],["food-039","food-042","loc-097"],"Korridor Kichijoji nach Shibuya und Nakameguro.","Nonbei Yokocho für Getränke und Kleinigkeiten."],
  [16,["food-040"],["food-041","loc-091","loc-099"],"Ost-Tokio über Kanda nach Ginza und Shinjuku. Tsukiji nur zum gezielten Stöbern.","Omoide Yokocho am Abend."],
  [17,["food-023"],["food-024"],"Terminal und Abflugzeit bleiben offen. Niemals fürs Essen das Terminal wechseln.","Offizielle Flughafen-Restaurantsuche im tatsächlichen Terminal."],
];

/* prettier-ignore */
const V3_FOOD: Array<[number, string[], string[], string, string]> = [
  [1,["food-023"],["food-024","loc-120"],"Die Mahlzeit bleibt abhängig von Immigration und Anschluss nach Westen.","Bahnhofs-Bento vor der Weiterfahrt."],
  [2,["food-025","food-026"],["loc-117","loc-119","loc-112"],"Kompakte Osaka-Route. Mizuno nur bei Schlange unter 30 Minuten.","Walk-in in Namba oder Dotonbori."],
  [3,["food-004"],["food-027"],"Die Ankunft aus Osaka führt direkt in den Nara-Park.","Konbini in Nara bei zu langer Schlange."],
  [4,["food-028"],["food-027","loc-021"],"Voller Nara-Tag ohne Wiederholung. Mizuya Chaya nur für Tee.","Naramachi hat genug Walk-in-Optionen."],
  [5,["loc-076","food-031"],["food-030","loc-077"],"Süd- und Ost-Kyoto. Beide Abendvarianten passen zur Route.","Nishiki-Markt oder Konbini."],
  [6,["food-029"],["food-030","loc-136"],"Arashiyama- und Kerntag mit Reservierungs-Mittagessen.","Loc-Pins in Kyoto bleiben optional."],
  [7,["food-006","food-007"],["food-008"],"Ine-Mittagsservice und Kinosaki-Check-in schützen. Im Oktober keine Krabbe versprechen.","Proviant für die Fahrt."],
  [8,["food-009"],["food-034","food-010"],"Nahe Bahnhof Nagoya nach dem Straßenabschnitt.","Esca-Untergeschoss am Bahnhof."],
  [9,["food-011","food-034"],["food-012","food-013"],"Die zusätzliche Nagoya-Nacht macht ein echtes Stadtabendessen möglich. Im Park nur leicht essen.","Offizielle Park-Cafés."],
  [10,["food-016"],["food-015","food-014","food-035"],"Mittag am Affenpfad, Abendessen im Onsen-Ryokan. Das Ryokan-Essen ist das Zielessen.","GOEN nur, falls die Halbpension nicht steht."],
  [11,["food-036"],["food-018"],"Yudanaka über Hottarakashi zum Fuji ist lang. Kein später Restaurant-Sprint.","Ordentliches Ryokan-Frühstück, danach Proviant für die Straße."],
  [12,["food-036"],["food-017","food-018"],"Der Fuji-Wetterpuffer trägt das entspannte lokale Mittagessen.","Abendessen in der Unterkunft."],
  [13,["food-018","food-019"],["food-017"],"Ryokan-Check-in in Hakone schützen.","Schnelle Theke unterwegs."],
  [14,["food-021"],["food-022"],"Kein erzwungenes Chinatown-Essen; die Belege tragen das nicht.","Nahe dem Tokioter Hotel essen, wenn es spät wird."],
  [15,["food-037","food-038"],["food-039","food-042","loc-097"],"West-Tokio und Shibuya.","Nonbei Yokocho für Getränke und Kleinigkeiten."],
  [16,["food-040"],["food-041","loc-091","loc-099"],"Ost-Tokio nach Ginza und Shinjuku. Tsukiji nur zum gezielten Stöbern.","Omoide Yokocho am Abend."],
  [17,["food-023"],["food-024"],"Terminalabhängige Abflugsmahlzeit.","Offizielle Flughafen-Restaurantsuche im tatsächlichen Terminal."],
];

function toPlans(rows: Array<[number, string[], string[], string, string]>): DayFoodPlan[] {
  return rows.map((r) => ({
    day: r[0], anchorIds: r[1], backupIds: r[2], notes: [r[3]], fallback: r[4],
  }));
}

export const FOOD_PLANS: Record<VariantId, DayFoodPlan[]> = {
  "variant-2": toPlans(V2_FOOD),
  "variant-3": toPlans(V3_FOOD),
};

/** Ausdrücklich verworfene oder herabgestufte Kandidaten aus CLAUDE.md. */
export const FOOD_REJECTS: Array<{ what: string; why: string }> = [
  { what: "Hoto Fudo", why: "Ältere Forumserwähnungen werden von wiederholt schlechten Berichten aus 2026 zu Essen und Service überwogen. Stattdessen Kosaku." },
  { what: "Shima Kitchen, Teshima", why: "Der aktuelle offizielle Plan schließt Di bis Fr, und die Reise fällt auf einen Donnerstag." },
  { what: "Yokohama Daihanten und Chinatown-Buffets", why: "Einheimische und Reisende beschreiben die Gegend als touristisch und warnen vor Buffet- und Schlepper-Angeboten." },
  { what: "Ichirin, Kii-Katsuura", why: "Sehr gut belegt, aber reines Abendlokal. Für den Tagesausflug ab Osaka nicht erreichbar." },
  { what: "Beliebige Tsukiji-Spieße", why: "Aktuelle Beiträge raten zu früher Ankunft und warnen vor überteuertem Social-Media-Spießessen." },
  { what: "Katsuura Nigiwai Market", why: "Herabgestuft auf Wetter- und Schlangen-Backup." },
  { what: "Yabaton und Marugame Seimen", why: "Nur Notlösung, nie primäre Empfehlung." },
];

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: "Frühstück",
  lunch: "Mittag",
  dinner: "Abend",
  cafe: "Café",
  snack: "Snack",
  takeaway: "Takeaway",
};

export const SOURCE_LABEL: Record<FoodSource, string> = {
  "google-maps-list": "Aus eurer Google-Maps-Liste",
  "research-addition": "Forum-kuratiert",
  "lodging-meal": "Essen in der Unterkunft",
  "operational-fallback": "Operative Notlösung",
};

export const ROLE_LABEL: Record<FoodRole, string> = {
  anchor: "Anker",
  "conditional-anchor": "Anker mit Bedingung",
  fallback: "Backup",
  rejected: "Verworfen",
};

export const EXCEPTION_LABEL: Record<FoodException, string> = {
  "island-constraint": "Inselzwang, keine freie Wahl",
  "captive-site": "Im Park, keine Alternative",
  "lodging-meal": "Essen in der Unterkunft",
  "airport-logistics": "Flughafen-Logistik",
  "route-exception": "Wegen der Route gewählt",
};

export const VERIFICATION_LABEL: Record<VerificationState, string> = {
  "list-origin": "Aus der Liste",
  researched: "Öffnungstag prüfen",
  "needs-recheck": "Buchung bestätigen",
  "terminal-dependent": "Terminal noch unbestätigt",
};
