/**
 * Kanonischer Seed: exakt 138 Orte in Original-Reihenfolge der geteilten
 * Google-Maps-Liste (siehe CLAUDE.md, "Location seed").
 *
 * Regeln:
 * - `name` bleibt exakt wie in der Quelle, inkl. japanischer Schrift und
 *   Koordinaten-Strings. Keine stille Umbenennung.
 * - Koordinaten-Namen werden geparst (precision: "exact"), nicht gesucht.
 * - `precision` dokumentiert die Herkunft der Koordinate:
 *     exact  = aus dem Namen geparst
 *     known  = bekannter, eindeutiger Ort
 *     area   = Stadtteil-/Gebiets-Mittelpunkt, Punkt ist bewusst grob
 *     null   = ungeklärt, wird in der UI sichtbar markiert
 * - `day2` / `day3` sind kuratierte Tageszuordnungen je Variante,
 *   `null` = in dieser Variante nicht eingeplant (bleibt aber auffindbar).
 */

export type SeedCategory =
  | "temple"
  | "nature"
  | "museum"
  | "food"
  | "view"
  | "shopping"
  | "transport"
  | "stay";

export type SeedPrecision = "exact" | "known" | "area" | null;

export interface SeedLocation {
  id: string;
  order: number;
  region: string;
  name: string;
  short?: string;
  category: SeedCategory;
  lat: number | null;
  lng: number | null;
  precision: SeedPrecision;
  /** Tageszuordnung Variante 2 (null = nicht eingeplant) */
  day2: number | null;
  /** Tageszuordnung Variante 3 (null = nicht eingeplant) */
  day3: number | null;
  priority: "must" | "high" | "normal" | "optional";
  /** typische Aufenthaltsdauer in Minuten */
  durationMin: number;
  /** Planungshinweis aus dem Seed. Getrennt von der Nutzernotiz. */
  hint?: string;
}

/* prettier-ignore */
const RAW: Array<[
  string, string, string, SeedCategory, number | null, number | null,
  SeedPrecision, number | null, number | null, SeedLocation["priority"], number,
  (string | undefined)?, (string | undefined)?
]> = [
  ["loc-001","Kyoto","34°59'41.2\"N 135°47'03.7\"E (Fotospot)","view",34.99478,135.78436,"exact",8,6,"normal",20,"Fotospot Higashiyama","Fotospot"],
  ["loc-002","Yamanashi / Fuji","Arakurayama Sengen Park Observation Deck","view",35.50117,138.79694,"known",13,12,"high",60,"Aussicht auf Chureito Pagode & Fuji"],
  ["loc-003","Nagano","Jigokudani Yaen Kōen","nature",36.73285,138.46223,"known",12,10,"must",120,"Schneeaffen, Zustieg ca. 30 Min zu Fuß"],
  ["loc-004","Tokio","Uotoku Izakaya","food",35.69389,139.70333,"area",16,16,"normal",90],
  ["loc-005","Tokio","35°43'35.5\"N 139°41'44.0\"E","view",35.72653,139.69556,"exact",15,15,"normal",30],
  ["loc-006","Tokio","ルマ・いなりや","food",null,null,null,16,16,"normal",60,"Koordinate ungeklärt"],
  ["loc-007","Tokio","35°39'25.6\"N 139°44'44.6\"E","view",35.65711,139.74572,"exact",16,16,"normal",30],
  ["loc-008","Tokio","Tokyo International Forum","museum",35.67704,139.76340,"known",16,16,"high",45],
  ["loc-009","Tokio","Shinjuku Yataien","food",35.69361,139.70028,"area",16,16,"normal",90],
  ["loc-010","Tokio","Asakusa Culture Tourist Information Center","view",35.71083,139.79639,"known",16,16,"normal",30,"Kostenlose Dachterrasse"],
  ["loc-011","Kyoto","34°59'49.4\"N 135°46'51.7\"E","view",34.99706,135.78103,"exact",8,6,"normal",20],
  ["loc-012","Kyoto","34°59'42.4\"N 135°47'01.3\"E","view",34.99511,135.78369,"exact",8,6,"normal",20],
  ["loc-013","Kyoto","34°59'39.3\"N 135°47'07.8\"E","view",34.99425,135.78550,"exact",8,6,"normal",20],
  ["loc-014","Tokio","35°39'37.8\"N 139°42'05.5\"E","view",35.66050,139.70153,"exact",15,15,"normal",30],
  ["loc-015","Tokio","Shibuya Nonbei Yokocho","food",35.65972,139.70139,"known",15,15,"high",90,"Winzige Bars, abends"],
  ["loc-016","Tokio","Hachiko Statue","view",35.65908,139.70050,"known",15,15,"normal",15],
  ["loc-017","Tokio","Shibuya Hikarie","shopping",35.65917,139.70361,"known",15,15,"normal",60],
  ["loc-018","Tokio","35°39'25.0\"N 139°42'03.7\"E","view",35.65694,139.70103,"exact",15,15,"normal",20],
  ["loc-019","Tokio","Mag's Park Rooftop Shibuya Crossing","view",35.65944,139.69944,"known",15,15,"high",30,"Bester Blick auf die Kreuzung"],
  ["loc-020","Tokio","Shibuya Sky","view",35.65806,139.70222,"known",15,15,"must",90,"Ticket im Voraus buchen"],
  ["loc-021","Nara","Mizuya Chaya","food",34.68306,135.84167,"known",6,4,"normal",60],
  ["loc-022","Nara","春日大社 二之鳥居","temple",34.68167,135.84361,"known",6,4,"normal",20,"Zweites Torii Kasuga-Taisha"],
  ["loc-023","Nara","Kasuga-Taisha","temple",34.68139,135.84833,"known",6,4,"must",75],
  ["loc-024","Nara","34°40'52.9\"N 135°50'10.8\"E","view",34.68136,135.83633,"exact",6,4,"normal",20],
  ["loc-025","Nara","34°40'53.9\"N 135°50'07.7\"E","view",34.68164,135.83547,"exact",6,4,"normal",20],
  ["loc-026","Nara","34°40'46.4\"N 135°50'19.7\"E","view",34.67956,135.83881,"exact",6,4,"normal",20],
  ["loc-027","Nara","34°40'49.0\"N 135°50'16.5\"E","view",34.68028,135.83792,"exact",6,4,"normal",20],
  ["loc-028","Osaka","Sky Lobby","view",34.64583,135.51361,"area",2,2,"normal",45,"Abeno Harukas Umgebung"],
  ["loc-029","Kanagawa / Hakone","Sengokuhara Susuki Grass Fields","nature",35.26472,139.01528,"known",13,13,"high",45,"Pampasgras, Ende Oktober Hochsaison"],
  ["loc-030","Kanagawa / Hakone","Hakone-Schrein","temple",35.20472,139.02528,"known",13,13,"must",60],
  ["loc-031","Kanagawa / Hakone","35°11'59.5\"N 139°01'54.8\"E","view",35.19986,139.03189,"exact",13,13,"normal",20],
  ["loc-032","Kanagawa / Hakone","Heiwa-no-Torii (Hakone Shrine)","temple",35.20389,139.02611,"known",13,13,"must",45,"Torii im See, lange Fotoschlange"],
  ["loc-033","Yamanashi / Fuji","Oshino Hakkai","nature",35.46083,138.83417,"known",13,12,"high",75],
  ["loc-034","Yamanashi / Fuji","35°27'38.2\"N 138°49'58.9\"E","view",35.46061,138.83303,"exact",13,12,"normal",20],
  ["loc-035","Yamanashi / Fuji","北浜荘","stay",35.51389,138.75000,"area",13,12,"normal",30],
  ["loc-036","Yamanashi / Fuji","35°30'51.7\"N 138°44'06.7\"E","view",35.51436,138.73519,"exact",13,12,"normal",20],
  ["loc-037","Yamanashi / Fuji","Saiko Iyashi-no-Sato Nemba","museum",35.49722,138.65611,"known",13,12,"normal",90,"Rekonstruiertes Strohdachdorf"],
  ["loc-038","Yamanashi / Fuji","Saiko Nenba-hama","nature",35.49889,138.66111,"known",13,12,"normal",30],
  ["loc-039","Yamanashi / Fuji","Momiji Tunnel","nature",35.52028,138.71389,"known",13,12,"high",30,"Ahorntunnel, Laub Ende Okt/Anfang Nov"],
  ["loc-040","Yamanashi / Fuji","Lake Kawaguchi Maple Corridor","nature",35.51889,138.71667,"known",13,12,"high",45],
  ["loc-041","Yamanashi / Fuji","浅間日月神社","temple",35.51667,138.76667,"area",13,12,"normal",20],
  ["loc-042","Yamanashi / Fuji","Oishijitsugetsu Shrine","temple",35.52694,138.73472,"known",13,12,"normal",20],
  ["loc-043","Yamanashi / Fuji","Mount Fuji Distant Worship Site / Tenku no Torii","view",35.44139,138.85639,"known",13,12,"must",45,"Kawaguchi Asama, Torii vor dem Fuji"],
  ["loc-044","Shizuoka","Shiraito Falls Observation Deck","view",35.30167,138.59083,"known",13,12,"optional",30],
  ["loc-045","Shizuoka","Shiraito-Wasserfall","nature",35.30139,138.59139,"known",13,12,"optional",45],
  ["loc-046","Yamanashi / Fuji","Tatego-Hama Beach","nature",35.51944,138.77778,"known",13,12,"normal",30,"Klassischer Fuji-Spiegelblick"],
  ["loc-047","Yamanashi / Fuji","Pin bei Shimoyoshida 3-chōme-12","view",35.48889,138.79167,"area",13,12,"normal",20],
  ["loc-048","Aichi","Ghibli Park","museum",35.18000,137.07889,"known",11,9,"must",300,"Zeitfenster-Ticket, Lotterie Monate vorher"],
  ["loc-049","Kagawa / Teshima","Teshima Art Museum","museum",34.47278,134.09083,"known",3,null,"must",120,"Nur Variante 2, Fähre erforderlich"],
  ["loc-050","Gifu","Monet's Pond","nature",35.62500,136.89583,"known",10,8,"high",45,"Nemichi-Schrein, Seki"],
  ["loc-051","Tokio","TORAYA Akasaka Main Store","food",35.67500,139.73889,"known",16,16,"normal",60],
  ["loc-052","Tokio","Musashino Place","museum",35.70611,139.54389,"known",15,15,"normal",45,"Architektur, Musashisakai"],
  ["loc-053","Tokio","21_21 Design Sight","museum",35.66528,139.72806,"known",16,16,"high",90,"Tadao Ando, Tokyo Midtown"],
  ["loc-054","Tokio","Arimaston Bldg.","museum",35.64556,139.71083,"known",15,15,"normal",20,"Handgebautes Betonhaus, nur Außenansicht"],
  ["loc-055","Tokio","OAK BLDG II","museum",35.66500,139.71000,"area",16,16,"normal",20],
  ["loc-056","Tokio","Shizuoka Press & Broadcasting Centre","museum",35.67139,139.76639,"known",16,16,"normal",20,"Kenzo Tange, Metabolismus"],
  ["loc-057","Tokio","DIOR Matsuya Ginza Store","shopping",35.67222,139.76694,"known",16,16,"normal",30],
  ["loc-058","Tokio","Hermès Ginza","shopping",35.67083,139.76583,"known",16,16,"normal",30,"Renzo Piano Glasbaustein-Fassade"],
  ["loc-059","Tokio","ISABEL MARANT AOYAMA","shopping",35.66528,139.71222,"known",15,15,"normal",30],
  ["loc-060","Tokio","Nishi-Sando Public Toilets","museum",35.66944,139.69722,"known",15,15,"normal",10,"Tokyo Toilet Projekt"],
  ["loc-061","Tokio","Ebisu Park Toilets","museum",35.64694,139.71028,"known",15,15,"normal",10,"Tokyo Toilet, Shigeru Ban"],
  ["loc-062","Tokio","House of Kunio Maekawa","museum",35.68472,139.77861,"known",16,16,"high",45,"Edo-Tokyo Open Air Museum bzw. Ueno-Umgebung"],
  ["loc-063","Tokio","The National Art Center, Tokyo","museum",35.66528,139.72639,"known",16,16,"high",90,"Kisho Kurokawa"],
  ["loc-064","Tokio","Tokyo Metropolitan Government Building","view",35.68944,139.69194,"known",16,16,"high",60,"Kostenlose Aussichtsplattform"],
  ["loc-065","Tokio","Moriyama house","museum",35.72278,139.65833,"known",15,15,"normal",20,"SANAA, nur Außenansicht, Privatbesitz"],
  ["loc-066","Kyoto","Giōji Temple","temple",35.01722,135.66528,"known",8,6,"high",45,"Moosgarten Arashiyama"],
  ["loc-067","Tokio","Nittele Tower","museum",35.66528,139.75778,"known",16,16,"normal",20,"Ghibli-Uhr von Miyazaki"],
  ["loc-068","Tokio","Yatai Rāmen Shunya Chan","food",null,null,null,16,16,"normal",60,"Koordinate ungeklärt"],
  ["loc-069","Kanagawa","Yokohama Chinatown","food",35.44278,139.64528,"known",14,14,"high",90],
  ["loc-070","Tokio","Used camera BOX","shopping",null,null,null,15,15,"normal",45,"Koordinate ungeklärt"],
  ["loc-071","Yamanashi / Fuji","Hottarakashi Onsen","nature",35.72917,138.72917,"known",12,11,"must",90,"Onsen mit Blick auf Kofu-Becken und Fuji"],
  ["loc-072","Tokio","Hasunuma Onsen","nature",35.56667,139.71667,"area",16,16,"optional",60],
  ["loc-073","Kyoto","AEON MALL KYOTO","shopping",34.98472,135.75833,"known",8,6,"optional",60,"Beim Bahnhof Kyoto"],
  ["loc-074","Kanagawa","Kamakura","view",35.31944,139.55028,"known",14,14,"must",180,"Großer Buddha, Hase-dera, Strand"],
  ["loc-075","Kyoto / Ine","Ine Fishing Village","view",35.67278,135.28611,"known",9,7,"must",120,"Funaya-Bootshäuser, Bootstour"],
  ["loc-076","Kyoto","Men-ya Inoichi","food",34.99722,135.76528,"known",8,6,"high",60,"Ramen, oft lange Schlange"],
  ["loc-077","Kyoto","Men-ya Inoichi Hanare","food",35.00278,135.76389,"known",8,6,"normal",60],
  ["loc-078","Kyoto","Adashino Nenbutsuji Temple","temple",35.01944,135.66389,"known",8,6,"high",45,"Steinfiguren, Bambusweg"],
  ["loc-079","Kyoto","Nanzen-ji","temple",35.01167,135.79444,"known",7,5,"must",75,"Aquädukt Suirokaku"],
  ["loc-080","Kyoto","Daigo-ji","temple",34.95111,135.82000,"known",7,5,"high",120,"Weitläufig, Herbstlaub"],
  ["loc-081","Kyoto","Higashiyama-ku","view",34.99694,135.78167,"area",8,6,"high",120,"Historisches Viertel"],
  ["loc-082","Tokio","Kichijōji Petit Mura","shopping",35.70389,139.57917,"known",15,15,"normal",30,"Ghibli-artige Gasse"],
  ["loc-083","Kyoto","Tenjuan","temple",35.01083,135.79167,"known",7,5,"high",45,"Nebentempel Nanzen-ji, Herbstgarten"],
  ["loc-084","Tokio","椎名町駅北口（バス）","transport",35.72556,139.69028,"known",15,15,"normal",10,"Bushaltestelle Shiinamachi Nordausgang"],
  ["loc-085","Tokio","Sensō-ji Temple","temple",35.71472,139.79667,"known",16,16,"must",75],
  ["loc-086","Tokio","Tokyo City Flea Market","shopping",35.61667,139.75000,"area",16,16,"optional",90,"Nur an Markttagen"],
  ["loc-087","Tokio","Asakusa","view",35.71167,139.79694,"known",16,16,"must",120],
  ["loc-088","Tokio","Fish Market Tsukiji Outer Market","food",35.66500,139.77028,"known",16,16,"must",90,"Früh hingehen, viele Stände ab Mittag zu"],
  ["loc-089","Tokio","Shiseido Gallery","museum",35.66889,139.76361,"known",16,16,"normal",45],
  ["loc-090","Tokio","Kyu Asakura House","museum",35.65278,139.70694,"known",15,15,"high",45,"Traditionelles Holzhaus, Daikanyama"],
  ["loc-091","Tokio","Ginza Kagari - Soba","food",35.67139,139.76472,"known",16,16,"high",60,"Tori-Paitan-Ramen"],
  ["loc-092","Tokio","Kaiserpalast Tokio","nature",35.68528,139.75278,"known",16,16,"high",90],
  ["loc-093","Tokio","Ginza","shopping",35.67167,139.76500,"known",16,16,"must",120],
  ["loc-094","Tokio","Asakusa-Schrein","temple",35.71472,139.79778,"known",16,16,"normal",30],
  ["loc-095","Tokio","Shibuya","view",35.65861,139.70139,"known",15,15,"must",120],
  ["loc-096","Tokio","Shinjuku Golden-Gai","food",35.69417,139.70472,"known",16,16,"must",90,"Bars ab ca. 20 Uhr"],
  ["loc-097","Tokio","Fuglen Tokyo","food",35.66889,139.69444,"known",15,15,"high",45,"Kaffee, Tomigaya"],
  ["loc-098","Tokio","Ueno-Park","nature",35.71528,139.77389,"known",16,16,"high",90],
  ["loc-099","Tokio","Omoide Yokocho Memory Lane","food",35.69361,139.69972,"known",16,16,"must",75,"Yakitori-Gassen Shinjuku"],
  ["loc-100","Tokio","Shinjuku","view",35.69028,139.70056,"known",16,16,"must",120],
  ["loc-101","Tokio","Ghibli-Museum","museum",35.69611,139.57028,"known",15,15,"must",180,"Ticket-Lotterie, Monate vorher"],
  ["loc-102","Yamanashi / Fuji","Fuji-Honcho Main Street","view",35.22222,138.62222,"known",13,12,"high",30,"Fujinomiya, Fuji über der Straße"],
  ["loc-103","Yamanashi / Fuji","Yamanaka-See","nature",35.41667,138.86667,"known",13,12,"high",60],
  ["loc-104","Tokio","Inokashira-Park","nature",35.70000,139.57444,"known",15,15,"high",75,"Direkt am Ghibli-Museum"],
  ["loc-105","Yamanashi / Shizuoka","Fuji (Berggipfel)","nature",35.36056,138.72778,"known",null,null,"normal",0,"Nur Sichtmotiv, keine Besteigung geplant"],
  ["loc-106","Yamanashi / Fuji","Lawson Fujiyoshida Kamiyoshida","view",35.49472,138.79167,"known",13,12,"high",20,"Berühmtes Lawson-Fuji-Foto"],
  ["loc-107","Yamanashi / Fuji","Fujiyoshida Retro Shopping Street","view",35.48750,138.79028,"known",13,12,"high",45,"Honcho-dori"],
  ["loc-108","Yamanashi / Fuji","Chureito Pagoda","view",35.50056,138.79694,"known",13,12,"must",60,"398 Stufen"],
  ["loc-109","Yamanashi / Fuji","Honcho 2-chome Shopping District","view",35.48694,138.79139,"known",13,12,"normal",30],
  ["loc-110","Yamanashi / Fuji","Kawaguchi-See","nature",35.51667,138.75000,"known",13,12,"must",90],
  ["loc-111","Yamanashi / Fuji","Dekasan","food",null,null,null,13,12,"normal",60,"Koordinate ungeklärt"],
  ["loc-112","Osaka","Marugame Seimen Abeno Q's Mall","food",34.64583,135.51306,"known",2,2,"normal",45],
  ["loc-113","Gifu","Gifu","view",35.42333,136.76056,"known",10,8,"high",120,"Gifu-Burg, Nagara-Fluss"],
  ["loc-114","Wakayama","Wakayama","view",34.23056,135.17056,"known",4,null,"normal",90,"Nur Variante 2 auf dem Weg nach Nachi"],
  ["loc-115","Osaka","Namba Yasaka-Schrein","temple",34.65333,135.49639,"known",2,2,"high",30,"Riesiger Löwenkopf"],
  ["loc-116","Osaka","Namba","view",34.66583,135.50111,"known",2,2,"must",90],
  ["loc-117","Osaka","SAKImoto bakery 大阪初號本店","food",34.67361,135.50139,"known",2,2,"normal",30,"Luxus-Toastbrot"],
  ["loc-118","Osaka","Dotonbori","view",34.66889,135.50111,"known",2,2,"must",120],
  ["loc-119","Osaka","nöjd ICE CREAM","food",34.67222,135.49861,"known",2,2,"normal",20],
  ["loc-120","Osaka","一番手 お初天神店","food",34.70167,135.50000,"known",2,2,"normal",60,"Ohatsu Tenjin"],
  ["loc-121","Osaka","Universal Studios Japan","view",34.66556,135.43250,"known",2,2,"optional",600,"Ersetzt den kompletten Osaka-Stadttag"],
  ["loc-122","Osaka","Umeda Sky Building","view",34.70528,135.49028,"known",2,2,"must",90,"Floating Garden Observatory"],
  ["loc-123","Osaka","Kaiyūkan","museum",34.65472,135.42889,"known",2,2,"high",180,"Aquarium"],
  ["loc-124","Osaka","Umekita Park","nature",34.70333,135.49472,"known",2,2,"normal",45,"Neu eröffnet, Grand Green Osaka"],
  ["loc-125","Kyoto","Fushimi Inari-Taisha","temple",34.96714,135.77264,"known",7,5,"must",120,"Früh morgens oder abends"],
  ["loc-126","Kyoto","お好み焼き・焼きそば 二代目ぼん太","food",35.00417,135.76806,"area",8,6,"normal",60],
  ["loc-127","Kyoto","Mochi mochi","food",34.99722,135.77778,"area",8,6,"normal",20],
  ["loc-128","Kyoto","Kiyomizu-dera","temple",34.99472,135.78500,"known",7,5,"must",90],
  ["loc-129","Kyoto","Pizza Strada Kyoto","food",35.00278,135.76944,"known",8,6,"normal",75],
  ["loc-130","Kyoto","Kennin-ji","temple",35.00000,135.77389,"known",8,6,"high",60,"Ältester Zen-Tempel Kyotos"],
  ["loc-131","Kyoto","Yasaka","temple",35.00361,135.77861,"known",8,6,"must",45,"Yasaka-Schrein Gion"],
  ["loc-132","Kyoto","Gion Duck Rice","food",35.00333,135.77500,"area",8,6,"normal",60],
  ["loc-133","Kyoto","Hōkan-ji Temple (Yasaka Pagoda)","temple",34.99806,135.78000,"known",8,6,"must",30,"Das Postkartenmotiv"],
  ["loc-134","Hyogo","Kinosaki Onsen","stay",35.62500,134.81389,"known",9,7,"must",240,"Sieben Onsen, Yukata-Rundgang"],
  ["loc-135","Osaka","Katsuō-ji","temple",34.86111,135.48056,"known",null,null,"normal",120,"Review: nahe Osaka, noch keinem Tag zugeordnet"],
  ["loc-136","Kyoto","Nishiki-Markt","food",35.00500,135.76472,"known",8,6,"must",75],
  ["loc-137","Wakayama","Nachi-Wasserfall","nature",33.66917,135.89000,"known",4,null,"must",120,"Nur Variante 2, ca. 8 h Transport gesamt"],
  ["loc-138","Yamanashi / Fuji","Nishiura Street","view",35.51389,138.74167,"area",13,12,"normal",30],
];

export const SEED_LOCATIONS: SeedLocation[] = RAW.map((r, i) => ({
  id: r[0],
  order: i + 1,
  region: r[1],
  name: r[2],
  category: r[3],
  lat: r[4],
  lng: r[5],
  precision: r[6],
  day2: r[7],
  day3: r[8],
  priority: r[9],
  durationMin: r[10],
  hint: r[11],
  short: r[12],
}));

export const SEED_VERSION = 1;
